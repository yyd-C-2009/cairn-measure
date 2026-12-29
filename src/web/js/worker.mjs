/*
 * Cairn Measure 0.1 · 内核 Worker 壳(worker.mjs)
 * ------------------------------------------------
 * 职责:在模块 Worker 里加载真实内核 src/web/js/kernel.js(由 scripts/build-kernel.mjs 生成),
 *       为主线程提供 run/latex/convert 三种请求的同步执行;长任务取消时
 *       主线程直接 terminate 本 Worker(内核在响应前不提交状态,故无半成品)。
 * 协议(主线程 → 本 Worker):
 *       { seq, op: "run" | "latex" | "convert", payload: "<请求 JSON 字符串>" }
 * 协议(本 Worker → 主线程):
 *       启动期:{ type: "ready", version } 或 { type: "kernel-missing" }
 *       响应期:{ seq, ok: true, response: "<响应 JSON 字符串>" }
 *              | { seq, ok: false, error: "<错误文本>" }
 * 兼容:内核若以 window 全局暴露,则用 self.window = self 垫片承接。
 */

// 内核脚本可能引用 window;Worker 中以 self 顶替
self.window = self;

let kernel = null;
let loadError = "";

async function loadKernel() {
  // 先探测再 import:避免 kernel.js 尚未生成时在控制台留下 404 报错
  try {
    const url = new URL("kernel.js", import.meta.url);
    const probe = await fetch(url, { method: "GET" });
    if (!probe.ok) { loadError = "kernel.js 不存在(" + probe.status + ")"; return; }
    await import("./kernel.js");
  } catch (e) {
    loadError = String((e && e.message) || e);
    return;
  }
  // 内核可能挂在 window.CairnMeasure(已被垫片指向 self)或 globalThis 上
  kernel = (self.CairnMeasure && typeof self.CairnMeasure.runCells === "function")
    ? self.CairnMeasure
    : (globalThis.CairnMeasure && typeof globalThis.CairnMeasure.runCells === "function"
      ? globalThis.CairnMeasure : null);
}

function safeVersion() {
  try { return String(kernel.version()); } catch (e) { return ""; }
}

self.onmessage = function (ev) {
  const msg = ev.data || {};
  const seq = msg.seq;
  if (!kernel) {
    self.postMessage({ seq: seq, ok: false, error: "kernel-missing: " + (loadError || "内核未加载") });
    return;
  }
  try {
    let out;
    if (msg.op === "latex") out = kernel.latexCells(msg.payload);
    else if (msg.op === "convert") out = kernel.convertMeasure(msg.payload);
    else if (msg.op === "format") out = kernel.formatSource(msg.payload);
    else out = kernel.runCells(msg.payload);
    self.postMessage({ seq: seq, ok: true, response: String(out) });
  } catch (e) {
    self.postMessage({ seq: seq, ok: false, error: String((e && e.message) || e) });
  }
};

loadKernel().then(function () {
  if (kernel) self.postMessage({ type: "ready", version: safeVersion() });
  else self.postMessage({ type: "kernel-missing", detail: loadError });
}).catch(function (e) {
  self.postMessage({ type: "kernel-missing", detail: String((e && e.message) || e) });
});
