const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
/*
 * Cairn Measure · page.mjs 端到端冒烟测试(node + DOM 桩)
 * 覆盖:模块加载与 boot、键入四行球密度示例、mock 内核整页运行、结果渲染路径、
 *       错误诊断与旧值标记、防御性响应、显示修约入口、buildDoc 形状。
 * DOM 桩:魔法 Proxy(所有元素操作为无副作用空操作)。
 */
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function nodeFn() {
  const f = function () { return magicNode(); };
  return f;
}
function magicNode() {
  const t = function () {};
  return new Proxy(t, {
    get(_t, k) {
      if (k === Symbol.toPrimitive) return () => "";
      if (k === "then") return undefined;
      if (k === "classList") return { add() {}, remove() {}, toggle() { return true; }, contains() { return false; } };
      if (k === "style") return new Proxy({}, { get: () => "", set: () => true });
      if (k === "dataset") return {};
      if (k === "firstElementChild" || k === "nextElementSibling" || k === "previousElementSibling") return null;
      if (k === "children" || k === "childNodes") return [];
      if (k === "length") return 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === "value" || k === "textContent" || k === "innerHTML") return "";
      return nodeFn();
    },
    set() { return true; },
    apply() { return magicNode(); },
    construct() { return magicNode(); },
    has() { return false; },
  });
}

const computedStyle = new Proxy({}, { get: (_t, k) => (k === "fontSize" ? "14px" : k === "lineHeight" ? "26px" : "0px") });

globalThis.document = new Proxy({}, {
  get(_t, k) {
    if (k === "readyState") return "complete";
    if (k === "activeElement") return null;
    if (k === "body") return magicNode();
    if (k === "head") return magicNode();
    return nodeFn(); // getElementById / createElement / addEventListener / querySelector…
  },
  set() { return true; },
});
globalThis.window = new Proxy(globalThis, {
  get(_t, k) {
    if (k === "innerWidth") return 1280;
    if (k === "innerHeight") return 800;
    if (k === "getComputedStyle") return () => computedStyle;
    if (k === "localStorage") return globalThis.localStorageShim;
    if (k === "scrollY") return 0;
    if (k === "CairnMeasure") return globalThis.CairnMeasure;
    if (k in globalThis) return globalThis[k];
    if (k === Symbol.toPrimitive) return () => "";
    if (k === "then") return undefined;
    return nodeFn(); // addEventListener 等浏览器方法 → 空操作
  },
  has() { return true; },
});
globalThis.localStorageShim = (() => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
})();
globalThis.localStorage = globalThis.localStorageShim;

// 让 page.mjs 的 store 探测在 node 下成功(浏览器里走真实 HTTP HEAD)
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const s = String(url);
  if (s.endsWith("store.mjs") && opts && opts.method === "HEAD") return { ok: true, status: 200 };
  return realFetch(url, opts);
};

let pass = 0, failN = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; console.log("FAIL", name, extra === undefined ? "" : JSON.stringify(extra)); }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 1e-6 : tol); }

(async () => {
  try {
    const mod = await import(__CM_URL("web/js/page.mjs"));
    const T = mod.__test;
    ok(!!T && !!T.state, "module + __test export");
    await delay(400); // 等 boot 完成(worker 缺失→主线程检查→mock)

    ok(T.state.kernel.mode === "mock", "kernel fallback to mock", T.state.kernel.mode);
    ok(T.state.cells.length === 1 && T.state.cells[0].source === "", "boot: one empty cell");

    // 模拟键入四行球密度示例
    const fakeTa = (v) => ({ value: v, selectionStart: v.length, selectionEnd: v.length, style: {}, setRangeText() {} });
    const lines = ["m = 81 +/- 0.3 g", "r = 2 +/- 0.01 cm", "rho[m,r] := 3*m/(4*pi*r^3)", "rho[m,r]"];
    T.onSourceInput(T.state.cells[0], fakeTa(lines[0]));
    for (let i = 1; i < lines.length; i++) {
      T.state.cells.push(T.makeCell(lines[i]));
    }
    T.renderCells();
    await T.performRun(false);
    await delay(50);
    const results = T.state.cells.map((c) => c.result);
    ok(results[0] && results[0].kind === "measure" && near(results[0].value, 81), "run: m measure", results[0]);
    ok(results[1] && results[1].kind === "measure" && results[1].unit === "cm", "run: r measure", results[1]);
    ok(results[2] && results[2].kind === "formula" && /rho\[m, r\]/.test(results[2].signature || ""), "run: formula", results[2]);
    ok(results[3] && results[3].kind === "measure" && near(results[3].value, 2.417417, 1e-3) && near(results[3].uncertainty, 0.0373513, 1e-3), "run: density", results[3]);
    ok(T.state.lastRunOk === true, "lastRunOk");

    // 显示修约(默认 2 位)
    const eff = T.effectiveDisplay(T.state.cells[3]);
    ok(eff.uncertaintyDigits === 2 && eff.notation === "auto", "effective display defaults", eff);

    // 错误诊断:先让全部行成功,再引入除零 → 出错行与后续行保留旧显示并标注旧值
    T.state.cells.push(T.makeCell("k = 3"));
    T.state.cells.push(T.makeCell("rho[m,r]"));
    T.renderCells();
    await T.performRun(false);
    await delay(50);
    ok(T.state.lastRunOk === true, "six-line run ok");
    ok(T.state.cells[4].result && T.state.cells[4].result.kind === "int", "k=3 int result", T.state.cells[4].result);
    ok(T.state.cells[5].result && T.state.cells[5].result.kind === "measure", "call again has result");

    T.state.cells[4].source = "1/0";
    T.renderCells();
    await T.performRun(false);
    await delay(50);
    ok(T.state.lastRunOk === false, "run fails after div0");
    const errCell = T.state.cells[4];
    ok(errCell.errors.length === 1 && errCell.errors[0].code === "domain" && /除零/.test(errCell.errors[0].message), "div0 diag", errCell.errors);
    ok(errCell.stale === true && !!errCell.result, "error cell keeps old value + stale");
    ok(T.state.cells[5].stale === true && !!T.state.cells[5].result, "cells after error stale");

    // 防御性:内核响应不是 JSON → 曾有结果的行全部标旧值,无结果行不冒充新结果
    T.handleRunResponse({ ok: true, response: "not-json" }, false);
    ok(T.state.cells.filter((c) => c.source.trim() !== "" && c.result).every((c) => c.stale), "defensive stale on bad response");

    // 恢复正常
    T.state.cells[4].source = "k = 3";
    T.renderCells();
    await T.performRun(false);
    await delay(50);
    ok(T.state.lastRunOk === true, "recovered after fix");
    ok(T.state.cells.every((c) => !c.stale), "stale cleared after ok run");

    // buildDoc 形状(CONTRACT §6)
    const doc = T.buildDoc();
    ok(Array.isArray(doc.cells) && doc.cells.length === 6 && doc.cells.every((c) => c.id && typeof c.source === "string"), "buildDoc cells", doc.cells && doc.cells.length);
    ok(doc.view && typeof doc.view === "object", "buildDoc view");
    ok(typeof doc.settings === "object", "buildDoc settings");

    // shouldContinue / 字面量替换冒烟(真实实现)
    ok(T.shouldContinue("a = 1 +") === true && T.shouldContinue("a = 1") === false, "shouldContinue");
    const rep = T.replaceMeasureLiteral("r = 2 +/- 0.01 cm", [{ center: 2, sigma: 0.01, unit: "cm" }], { center: "4", sigma: "0.01", unit: "cm" });
    ok(rep && rep.source === "r = 4 +/- 0.01 cm", "replaceMeasureLiteral", rep);

    // ===== 持久化(真实 store.mjs + localStorage 内存替身)=====
    await T.performRun(true); // 显式提交 → 建任务 + commitRevision
    await delay(150);
    ok(typeof T.state.taskId === "string" && T.state.taskId, "task created on explicit commit", T.state.taskId);
    ok(T.state.storeAvailable === true, "store.mjs loaded");
    const { store } = await import(__CM_URL("web/js/store.mjs"));
    const loaded = store.loadTask(T.state.taskId);
    ok(loaded && loaded.revision >= 1 && loaded.doc.cells.length === 6, "store holds committed doc", loaded && loaded.doc.cells.length);
    ok(Array.isArray(store.listTasks()) && store.listTasks().length >= 1, "listTasks");

    // 草稿:独立记录,不覆盖修订
    T.state.cells[0].source = "m = 82 +/- 0.3 g";
    await T.saveDraftNow();
    const draft = store.loadDraft(T.state.taskId);
    ok(draft && draft.cells[0] && draft.cells[0].source === "m = 82 +/- 0.3 g", "draft saved separately", draft && draft.cells[0]);
    const revBeforeDraft = store.loadTask(T.state.taskId).revision;
    ok(store.loadTask(T.state.taskId).revision === revBeforeDraft, "draft did not touch revision");
    store.clearDraft(T.state.taskId);

    // 乐观并发:外部先推进修订 → 页面提交返回冲突(内容被存为副本),页面不崩
    const cur = store.loadTask(T.state.taskId);
    const bump = store.commitRevision(T.state.taskId, cur.revision, { cells: cur.doc.cells, settings: {} });
    ok(bump.ok === true, "external commit bumps revision");
    await T.performRun(true);
    await delay(150);
    ok(store.loadTask(T.state.taskId).revision === bump.revision, "conflict kept server revision", store.loadTask(T.state.taskId).revision);
    // 重新对齐 base 后提交成功
    T.state.revision = store.loadTask(T.state.taskId).revision;
    await T.performRun(true);
    await delay(150);
    ok(store.loadTask(T.state.taskId).revision === T.state.revision, "commit ok after realign", { stored: store.loadTask(T.state.taskId).revision, state: T.state.revision });

    // 导出 → 导入(副本,新 id)
    const text = store.exportTask(T.state.taskId);
    ok(typeof text === "string" && text.indexOf("\"schema\"") >= 0, "export text");
    const imp = store.importCmeasure(text);
    ok(imp && imp.ok === true && typeof imp.task.id === "string" && imp.task.id !== T.state.taskId, "import as copy", imp && imp.errors);
    await T.openTask(imp.task.id);
    await delay(100);
    ok(T.state.taskId === imp.task.id && T.state.cells.length >= 6, "openTask switched to imported copy", T.state.cells.length);

    // 撤销:按提交批次;新开任务的撤销栈为空(跨会话历史走"历史修订"菜单),
    // 先产生一次本会话提交,再撤销/重做
    const revBeforeUndo = store.loadTask(T.state.taskId).revision;
    await T.performRun(true);
    await delay(150);
    T.undo();
    await delay(600);
    ok(store.loadTask(T.state.taskId).revision > revBeforeUndo, "undo produced new revision", store.loadTask(T.state.taskId).revision);
    T.redo();
    await delay(600);
    ok(store.loadTask(T.state.taskId).revision > revBeforeUndo + 1, "redo produced new revision");

    console.log(`\n=== 端到端冒烟:通过 ${pass},失败 ${failN} ===`);
    process.exit(failN === 0 ? 0 : 1);
  } catch (e) {
    console.log("SMOKE CRASH:", e && e.stack || e);
    process.exit(1);
  }
})();
