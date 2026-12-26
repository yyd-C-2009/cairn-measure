/*
 * Cairn Measure 0.1 · 本地计算页主逻辑(page.mjs)
 * ------------------------------------------------
 * 职责(需求 §01/§06/§07,CONTRACT §5/§6):
 *  - 行模型:稳定 id 的 cell(可编辑源码 + 只读结果 + 可折叠详情);
 *  - 运行:每次变更把整页 cells 组装 {"op":"run","language":"0.1","cells":[…]},
 *          优先经 Worker 调真实 window.CairnMeasure,缺失时退回 mock(角落标注 MOCK);
 *  - 持久化:消费 web/js/store.mjs(CONTRACT §6);store 缺失时逐方法存在性降级,
 *            跳过持久化,页面功能不受影响;
 *  - 显示定制:误差 1–3 位有效数字、普通/科学记数、目标单位、紧凑/展开;
 *            修约纯前端,绝不触发重算。
 * 约束:纯原生 ES Module,无框架;不使用 console;内核响应一律防御性解析。
 */

import { attachCompletion, collectFormulas, offsetAtPoint, pointForOffset } from "./completion.mjs";
import {
  buildSymbolIndex,
  resolveAt,
  completeAt,
  analyzeUnitAmbiguities,
  rewriteAmbiguousUnit,
  lineDetailModel,
  summarizeResult,
  solutionSummary,
  solutionStatusLabel,
  solutionVarText,
  identifierAt,
  maskSource,
  lineAtOffset,
} from "./r2-interactions.mjs";
import {
  renderTable,
  normalizeTableUISettings,
  normalizeTableUI,
  buildTableLatexRequest,
} from "./r2-table.mjs";
import {
  renderScatter,
  normalizeScatterUISettings,
  normalizeScatterUI,
} from "./r2-scatter.mjs";

/* ================= 小工具 ================= */

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function debounce(fn, ms) {
  let t = null;
  const w = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  w.cancel = () => clearTimeout(t);
  return w;
}

function clampInt(v, lo, hi, dflt) {
  const n = Math.round(Number(v));
  if (!isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

/* 码点 ↔ UTF-16:诊断列按 Unicode 码点从 1 计,textarea 选择用 UTF-16 偏移 */
function cpLength(s) { let n = 0, i = 0; while (i < s.length) { const c = s.codePointAt(i); n++; i += c >= 0x10000 ? 2 : 1; } return n; }

function lineColToIndex(text, line, col) {
  const lines = String(text).split("\n");
  let idx = 0;
  const li = clampInt(line, 1, lines.length, 1);
  for (let i = 0; i < li - 1; i++) idx += lines[i].length + 1;
  const l = lines[li - 1];
  let cp = 1, pos = 0;
  while (pos < l.length && cp < col) { const c = l.codePointAt(pos); pos += c >= 0x10000 ? 2 : 1; cp++; }
  return idx + pos;
}

function utf16ToCpOffset(text, utf16Index) {
  return cpLength(String(text).slice(0, utf16Index));
}

function cpOffsetToUtf16(text, cpOffset) {
  let n = 0, i = 0;
  const s = String(text);
  while (i < s.length && n < cpOffset) { const c = s.codePointAt(i); i += c >= 0x10000 ? 2 : 1; n++; }
  return i;
}

async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    toast("已复制");
    return true;
  } catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      toast(ok ? "已复制" : "复制失败,请手动选择");
      return ok;
    } catch (e2) {
      toast("复制失败,请手动选择");
      return false;
    }
  }
}

function toast(msg) {
  const area = $("toastArea");
  if (!area) return;
  const t = el("div", "toast", msg);
  area.appendChild(t);
  setTimeout(() => { t.classList.add("gone"); }, 1800);
  setTimeout(() => { t.remove(); }, 2200);
}

function fmtClock(ts) {
  try { return new Date(ts).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }); }
  catch (e) { return ""; }
}

function truncate(s, n) {
  const str = String(s || "");
  return cpLength(str) <= n ? str : Array.from(str).slice(0, n).join("") + "…";
}

function normalizeUnit(u) {
  return String(u || "").replace(/\s+/g, "").replace(/\*/g, "*").toLowerCase();
}

/* ================= 数字格式化(仅显示修约,不改底层值) ================= */

function roundTo(x, d) {
  const f = Math.pow(10, d);
  return Math.round(x * f) / f;
}

function fmtFixed(v, d) {
  const r = roundTo(v, d);
  if (d <= 0) return String(Math.round(r));
  return r.toFixed(Math.min(d, 20));
}

/* 按有效数字修约;返回 {value, decimals, text},decimals 可为负(整数档) */
function sigRound(x, digits) {
  if (!isFinite(x)) return { value: x, decimals: 0, text: "—" };
  if (x === 0) return { value: 0, decimals: 0, text: "0" };
  const exp = Math.floor(Math.log10(Math.abs(x)));
  let decimals = digits - 1 - exp;
  let value = roundTo(x, decimals);
  const exp2 = value === 0 ? exp : Math.floor(Math.log10(Math.abs(value)));
  if (exp2 !== exp) { decimals = digits - 1 - exp2; value = roundTo(x, decimals); }
  return { value, decimals, text: fmtFixed(value, decimals) };
}

function trimExp(s) {
  // "2.41700000e+3" → "2.417e+3"
  const m = /^(-?[0-9.]+)e([+-][0-9]+)$/.exec(s);
  if (!m) return s;
  const mant = m[1].replace(/(\.[0-9]*?)0+$/, "$1").replace(/\.$/, "");
  const ex = String(parseInt(m[2], 10));
  return mant + "e" + (m[2][0] === "-" ? "-" : "+") + String(Math.abs(parseInt(m[2], 10)));
}

function needsSci(v) {
  return Math.abs(v) >= 1e7 || (v !== 0 && Math.abs(v) < 1e-6);
}

function fmtReal(v, notation) {
  if (typeof v !== "number" || !isFinite(v)) return "—";
  if (notation === "sci" || (notation === "auto" && needsSci(v))) return trimExp(v.toExponential(8));
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  let s = String(Number(v.toPrecision(12)));
  if (s.indexOf("e") >= 0) s = trimExp(s);
  return s;
}

/* 测量量显示文本;(中心 ± 误差) 单位;误差 N 位有效数字,中心对齐同末位 */
function fmtMeasure(value, uncertainty, unit, eff) {
  const unitText = unit ? " " + unit : "";
  const u = (typeof uncertainty === "number" && isFinite(uncertainty)) ? uncertainty : 0;
  if (!(typeof value === "number" && isFinite(value))) return { display: "—", copy: "—" };
  if (u > 0) {
    const ur = sigRound(u, eff.uncertaintyDigits);
    const cText = fmtFixed(value, Math.max(ur.decimals, -20));
    const sci = eff.notation === "sci" || (eff.notation === "auto" && needsSci(value));
    if (sci) {
      const k = value === 0 ? 0 : Math.floor(Math.log10(Math.abs(value)));
      const cm = value / Math.pow(10, k);
      const um = u / Math.pow(10, k);
      const ur2 = sigRound(um, eff.uncertaintyDigits);
      const cmText = fmtFixed(cm, Math.max(ur2.decimals, -20));
      return {
        display: "(" + cmText + " ± " + ur2.text + ")×10^" + k + unitText,
        copy: "(" + cmText + "e" + (k >= 0 ? "+" : "") + k + " ± " + ur2.text + "e" + (k >= 0 ? "+" : "") + k + ")" + unitText,
      };
    }
    return { display: "(" + cText + " ± " + ur.text + ")" + unitText, copy: "(" + cText + " ± " + ur.text + ")" + unitText };
  }
  return { display: fmtReal(value, eff.notation) + unitText, copy: fmtReal(value, eff.notation) + unitText };
}

/* 结果 → 纯文本复制格式(带单位的可读值) */
function resultCopyText(r) {
  if (!r || typeof r !== "object") return "";
  if (r.kind === "int") return String(r.value);
  if (r.kind === "real") return fmtReal(Number(r.value), "plain");
  if (r.kind === "measure") {
    const eff = effectiveDisplay(null);
    const f = fmtMeasure(Number(r.value), Number(r.uncertainty), String(r.unit || ""), { uncertaintyDigits: eff.uncertaintyDigits, notation: "plain" });
    return f.copy;
  }
  if (r.kind === "bool") return r.value ? "true" : "false";
  if (r.kind === "missing") return "_";
  if (r.kind === "declaration") {
    return "var " + String(r.name || "?") + (r.unit ? " @ " + r.unit : "") + (r.assigned ? "" : " (未赋值)");
  }
  if (r.kind === "iterator") {
    const n = Array.isArray(r.items) ? r.items.length : 0;
    return String(r.variable || "?") + " in " + String(r.source || "?") + " (" + n + " 项)";
  }
  if (r.kind === "solution") return solutionSummary(r).copy;
  if (r.kind === "sequence" && Array.isArray(r.items)) {
    // R2 新 kind 在序列/数组内也要干净显示(missing→_、bool→true/false、嵌套 solution 可读)
    const open = Array.isArray(r.shape) ? "{" : "[";
    const close = open === "{" ? "}" : "]";
    return open + r.items.map(resultCopyText).join(", ") + close;
  }
  if (r.kind === "formula") return String(r.signature || "");
  if (r.kind === "table") {
    const rows = Array.isArray(r.rowKeys) ? r.rowKeys.length : 0;
    const cols = Array.isArray(r.columns) ? r.columns.length : 0;
    return "表格 " + rows + " 行 × " + cols + " 列";
  }
  if (r.kind === "scatter") return "散点图 " + (Array.isArray(r.points) ? r.points.length : 0) + " 点";
  return JSON.stringify(r);
}

/* ================= 常量与状态 ================= */

const STORE_PROBE = "./store.mjs";
const LAST_KEY = "cm:ui:lastTask";
const PERSONAL_KEY = "cm:ui:settings";
const DEFAULT_SETTINGS = { uncertaintyDigits: 2, notation: "auto", targetUnit: "", view: "compact" };
const RUN_DEBOUNCE_MS = 350;   // 输入停顿后的预览运行
const DRAFT_DEBOUNCE_MS = 500; // 需求 §07:输入停止 500ms 存草稿
const LONG_RUN_MS = 1200;      // 超过后显示“取消”

const state = {
  cells: [],            // {id, source, display?, result?, stale?, errors?, detailsOpen?}
  taskId: null,
  revision: null,
  title: "未命名任务",
  titleIsAuto: true,
  projectSettings: {},  // 文档级设置(覆盖个人默认)
  personal: Object.assign({}, DEFAULT_SETTINGS),
  store: null,
  storeAvailable: false,
  lastStoreError: "",
  kernel: { mode: "boot", ready: null, worker: null, version: "", seq: 0, pending: new Map() },
  runGen: 0,
  running: null,        // {gen, explicit, startedAt}
  longTimer: null,
  cancelledGen: -1,
  lastRunOk: null,
  dirty: false,
  undoStack: [],
  redoStack: [],
  lastCommitted: null,
  commitOpts: null,
  draftTimer: null,
  runTimer: null,
  idCounter: 1,
  lastFocusedCell: null,
  pendingView: null,
  convertCache: new Map(), // key → {done, ok, measure?|error?}
  convertCells: new Map(), // key → Set(cellId)
  cellEls: new Map(),      // id → {root, source, result, errors, details, editor}
  // ---- R2-E 交互状态(仅会话态;注释/符号在 source 与内核结果中,无需另存) ----
  lastCaret: null,         // {cellId, start, end, line}:最近一次真实文本光标
  lastPointer: null,       // {x, y}:最近鼠标位置(F1 悬停优先)
  f1: null,                // {doc, cellId, offset, from, origin}:当前 F1 符号说明
  detailOrigins: new Map(),// cellId → {start,end}:Ctrl+D/详情打开前的计算行光标
};

/* ---------- 显示设置解析:行内 > 项目 > 个人 > 默认 ---------- */

function loadPersonal() {
  try {
    const raw = localStorage.getItem(PERSONAL_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === "object") state.personal = Object.assign({}, DEFAULT_SETTINGS, o);
    }
  } catch (e) { /* 个人设置为空时用默认 */ }
  state.personal.uncertaintyDigits = clampInt(state.personal.uncertaintyDigits, 1, 3, 2);
  if (["auto", "plain", "sci"].indexOf(state.personal.notation) < 0) state.personal.notation = "auto";
}

function savePersonal() {
  try { localStorage.setItem(PERSONAL_KEY, JSON.stringify(state.personal)); } catch (e) { /* 忽略配额错误 */ }
}

function effectiveDisplay(cell) {
  const d = (cell && cell.display) || {};
  const p = state.projectSettings || {};
  const s = state.personal || {};
  const digits = clampInt(
    d.uncertaintyDigits !== undefined ? d.uncertaintyDigits :
      (p.uncertaintyDigits !== undefined ? p.uncertaintyDigits : s.uncertaintyDigits),
    1, 3, 2);
  const notation = d.notation || p.notation || s.notation || "auto";
  const targetUnit = d.unit !== undefined ? d.unit : (p.targetUnit !== undefined ? p.targetUnit : (s.targetUnit || ""));
  const view = d.view || p.view || s.view || "compact";
  return { uncertaintyDigits: digits, notation, targetUnit: String(targetUnit || "").trim(), view };
}

/* ================= 内核层 ================= */

function safeVersionOf(k) {
  try { const v = k.version(); return typeof v === "string" ? v : ""; } catch (e) { return ""; }
}

function waitWorkerHello(w, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; w.removeEventListener("message", onMsg); resolve(v); } };
    const onMsg = (ev) => {
      const d = ev.data || {};
      if (d && (d.type === "ready" || d.type === "kernel-missing")) finish(d);
    };
    w.addEventListener("message", onMsg);
    setTimeout(() => finish(null), timeoutMs);
  });
}

function wireWorker(w) {
  w.onmessage = (ev) => {
    const d = ev.data || {};
    if (d && d.seq !== undefined && state.kernel.pending.has(d.seq)) {
      const resolve = state.kernel.pending.get(d.seq);
      state.kernel.pending.delete(d.seq);
      resolve(d.ok ? { ok: true, response: d.response } : { ok: false, error: d.error || "Worker 内错误" });
    }
  };
  w.onerror = () => {
    // Worker 崩溃:置空,下次运行时重建
    state.kernel.worker = null;
  };
}

/* 依次尝试:Worker 内真实内核 → 主线程真实内核 → 开发 mock;返回模式 */
async function ensureKernel() {
  try {
    const w = new Worker("js/worker.mjs", { type: "module" });
    const hello = await waitWorkerHello(w, 5000);
    if (hello && hello.type === "ready") {
      state.kernel.worker = w;
      state.kernel.version = hello.version || "";
      wireWorker(w);
      return "worker";
    }
    try { w.terminate(); } catch (e2) { /* 忽略 */ }
  } catch (e) { /* Worker 不可用(如 file:// 打开) */ }
  if (window.CairnMeasure && typeof window.CairnMeasure.runCells === "function") {
    state.kernel.version = safeVersionOf(window.CairnMeasure);
    return "direct";
  }
  try { await import("./kernel-mock.js"); } catch (e) { return "none"; }
  if (window.CairnMeasure && typeof window.CairnMeasure.runCells === "function") {
    state.kernel.version = safeVersionOf(window.CairnMeasure);
    return "mock";
  }
  return "none";
}

function applyKernelMode(mode) {
  state.kernel.mode = mode;
  const badge = $("mockBadge");
  if (mode === "mock" && badge) badge.classList.remove("hidden");
  if (mode === "none") {
    showBanner("kernel", el("div", "banner-err", "内核不可用:未找到 window.CairnMeasure,也无法加载 mock。请通过 http.server 托管 web/ 目录。"));
  }
  const about = $("menuAbout");
  if (about) about.textContent = "内核:" + mode + (state.kernel.version ? " · " + state.kernel.version : "");
}

function bootKernel() {
  state.kernel.ready = ensureKernel().then(applyKernelMode);
  return state.kernel.ready;
}

function rebuildWorkerAsync() {
  state.kernel.ready = ensureKernel().then((mode) => {
    if (mode === "worker" || mode === "direct" || mode === "mock") applyKernelMode(mode);
    return mode;
  });
}

function mockDelayMs() {
  try {
    if (localStorage.getItem("cm:mockSlow") === "1") return 8000; // 手工演练“取消”分支
    const d = parseInt(localStorage.getItem("cm:mockDelay") || "", 10);
    return isFinite(d) && d >= 0 ? d : 25;
  } catch (e) { return 25; }
}

/* 统一内核调用:payload 为对象,返回 {ok, response?} | {ok:false, error} */
async function kernelRequest(op, payloadObj) {
  if (state.kernel.ready) { try { await state.kernel.ready; } catch (e) { /* 继续尝试 */ } }
  const payload = JSON.stringify(payloadObj);
  if (state.kernel.mode === "worker" && state.kernel.worker) {
    const seq = ++state.kernel.seq;
    return new Promise((resolve) => {
      state.kernel.pending.set(seq, resolve);
      state.kernel.worker.postMessage({ seq: seq, op: op, payload: payload });
    });
  }
  if (state.kernel.mode === "direct" || state.kernel.mode === "mock") {
    const k = window.CairnMeasure;
    if (!k) return { ok: false, error: "kernel-missing" };
    const fn = op === "latex" ? k.latexCells : op === "convert" ? k.convertMeasure : k.runCells;
    if (typeof fn !== "function") return { ok: false, error: "kernel api 缺失:" + op };
    if (state.kernel.mode === "mock") {
      const delay = mockDelayMs();
      try {
        const out = await new Promise((resolve, reject) => {
          setTimeout(() => {
            try { resolve(fn.call(k, payload)); } catch (err) { reject(err); }
          }, delay);
        });
        return { ok: true, response: String(out) };
      } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    }
    try {
      const out = await Promise.resolve().then(() => fn.call(k, payload));
      return { ok: true, response: String(out) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  }
  return { ok: false, error: "kernel-unavailable" };
}

/* ================= 运行编排 ================= */

function scheduleRun(explicit) {
  if (explicit) {
    state.runTimer.cancel();
    performRun(true);
    return;
  }
  state.runTimer();
}

function currentRunPayload() {
  return {
    op: "run",
    language: "0.1",
    cells: state.cells
      .filter((c) => c.source.trim() !== "")
      .map((c) => ({ id: c.id, source: c.source })),
  };
}

async function performRun(explicit) {
  if (state.kernel.mode === "none") return;
  cancelPendingRunSilently();
  const gen = ++state.runGen;
  state.running = { gen: gen, explicit: !!explicit, startedAt: Date.now() };
  setRunStatus("运行中…", false);
  clearTimeout(state.longTimer);
  state.longTimer = setTimeout(() => {
    if (state.running && state.running.gen === gen) setRunStatus("运行中…", true);
  }, LONG_RUN_MS);
  const payload = currentRunPayload();
  let res;
  try { res = await kernelRequest("run", payload); }
  catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
  clearTimeout(state.longTimer);
  if (!state.running || state.running.gen !== gen) return; // 已被更新的请求或取消取代
  state.running = null;
  setRunStatus("", false);
  handleRunResponse(res, !!explicit, payload);
}

function cancelPendingRunSilently() {
  if (!state.running) return;
  state.runGen++; // 使旧代响应作废
  state.running = null;
  setRunStatus("", false);
}

function cancelRunByUser() {
  if (!state.running) return;
  const gen = state.running.gen;
  state.cancelledGen = gen;
  state.runGen++;
  state.running = null;
  clearTimeout(state.longTimer);
  setRunStatus("", false);
  if (state.kernel.mode === "worker" && state.kernel.worker) {
    try { state.kernel.worker.terminate(); } catch (e) { /* 忽略 */ }
    state.kernel.worker = null;
    state.kernel.pending.clear();
    state.kernel.mode = "boot";           // 重建期间不误判为可用
    rebuildWorkerAsync();                 // 重建 Worker,恢复后续运行能力
  }
  for (const c of state.cells) {
    if (c.source.trim() !== "" && !c.result) c.stale = true;
  }
  updateAllResults();
  const b = el("div", "banner-warn", "运行已取消(未产生半成品结果)。");
  const again = el("button", "btn", "重新运行");
  again.addEventListener("click", () => { hideBanner("cancelled"); performRun(false); });
  b.appendChild(again);
  showBanner("cancelled", b);
}

/* 防御性解析运行响应;失败 cell 标记旧值,禁止把旧值当新结果 */
function handleRunResponse(res, explicit, payload) {
  let data = null;
  if (res && typeof res.response === "string") {
    try { data = JSON.parse(res.response); } catch (e) { data = null; }
  }
  if (!data || typeof data !== "object" || (data.ok !== true && data.ok !== false)) {
    for (const c of state.cells) {
      if (c.source.trim() !== "" && c.result) c.stale = true; // 只标注原本有结果的行
    }
    const msg = "内核响应格式异常,已保留原显示" + (res && res.error ? "(" + res.error + ")" : "") + "。";
    const b = el("div", "banner-err", msg);
    showBanner("runfatal", b);
    updateAllResults();
    return;
  }
  hideBanner("runfatal");
  hideBanner("cancelled");
  const ok = data.ok === true;
  state.lastRunOk = ok;
  const results = Array.isArray(data.results) ? data.results : [];
  const errors = Array.isArray(data.errors) ? data.errors : [];
  const byId = new Map();
  for (const r of results) {
    if (r && typeof r === "object" && r.id !== undefined && r.id !== null) byId.set(String(r.id), r);
  }
  const errByCell = new Map();
  const stray = [];
  for (const e of errors) {
    if (!e || typeof e !== "object") continue;
    const id = e.cell !== undefined && e.cell !== null ? String(e.cell) : "";
    if (id && state.cells.some((c) => c.id === id)) {
      if (!errByCell.has(id)) errByCell.set(id, []);
      errByCell.get(id).push(e);
    } else stray.push(e);
  }
  // R2-E:记录每个结果对应的「被执行的源码」;源码被再次编辑但尚未重跑时,
  // 符号表据此只使用已成功执行的前缀(不把旧结果当新源码的当前值)。
  const payloadSrc = new Map();
  if (payload && Array.isArray(payload.cells)) {
    for (const p of payload.cells) if (p && p.id !== undefined) payloadSrc.set(String(p.id), String(p.source == null ? "" : p.source));
  }
  for (const c of state.cells) {
    const empty = c.source.trim() === "";
    const r = byId.get(c.id);
    c.errors = errByCell.get(c.id) || [];
    const hadOld = !!c.result; // 本次运行前是否已有显示结果
    if (r) { c.result = r; c.stale = false; c._executedSource = payloadSrc.has(c.id) ? payloadSrc.get(c.id) : c.source; }
    else if (empty) { c.result = null; c.stale = false; c._executedSource = undefined; }
    else if (ok) { c.result = null; c.stale = false; c._executedSource = undefined; } // 注释行等无输出
    else if (hadOld) { c.stale = true; c._executedSource = undefined; }               // 保留旧显示并标注“旧值”
    else { c.result = null; c.stale = false; c._executedSource = undefined; }         // 从未有结果(如出错行本身):只显示错误
  }
  if (stray.length) {
    const wrap = el("div", "banner-err");
    wrap.appendChild(el("span", "", "无法定位的诊断:"));
    for (const e of stray) {
      wrap.appendChild(el("div", "stray-err", "[" + (e.code || "?") + "] " + (e.message || "") + (e.cell ? " (cell " + e.cell + ")" : "")));
    }
    showBanner("stray", wrap);
  } else hideBanner("stray");
  updateAllResults();
  if (ok && explicit) {
    const opts = state.commitOpts || {};
    state.commitOpts = null;
    commitCurrent(opts);
  }
}

/* ================= 持久化(store.mjs 存在性降级) ================= */

async function tryLoadStore() {
  try {
    const url = new URL(STORE_PROBE, import.meta.url);
    const probe = await fetch(url, { method: "HEAD" });
    if (!probe.ok) return null;
  } catch (e) { return null; }
  try {
    const mod = await import(STORE_PROBE);
    return (mod && mod.store) ? mod.store : null;
  } catch (e) { return null; }
}

function storeCall(name) {
  const s = state.store;
  if (!s || typeof s[name] !== "function") return null;
  const args = Array.prototype.slice.call(arguments, 1);
  try { return s[name].apply(s, args); }
  catch (e) { state.lastStoreError = name + ": " + String((e && e.message) || e); return null; }
}

async function storeCallAsync(name) {
  const r = storeCall.apply(null, Array.prototype.slice.call(arguments));
  return await Promise.resolve(r);
}

function buildDoc() {
  return {
    cells: state.cells
      .filter((c) => c.source.trim() !== "")
      .map((c) => {
        const o = { id: c.id, source: c.source };
        if (c.display && Object.keys(c.display).length) o.display = Object.assign({}, c.display);
        return o;
      }),
    settings: cleanSettings(state.projectSettings),
    view: captureView(),
  };
}

function cleanSettings(s) {
  const out = {};
  if (!s || typeof s !== "object") return out;
  if (s.uncertaintyDigits !== undefined) out.uncertaintyDigits = clampInt(s.uncertaintyDigits, 1, 3, 2);
  if (s.notation && ["auto", "plain", "sci"].indexOf(s.notation) >= 0) out.notation = s.notation;
  if (s.targetUnit) out.targetUnit = String(s.targetUnit);
  if (s.view && ["compact", "expanded"].indexOf(s.view) >= 0) out.view = s.view;
  // R2-D: 表格列显示/标题/格式设置 与 散点公式/手动点/视图设置 随任务保存。
  // (store.mjs 的 validateSettings 只校验已知显示字段,未知的 tableUI/scatterUI 会被原样保留;
  //  这里做白名单规范化,避免把任意结构写进任务。E 若重构 cleanSettings 请保留此二键。)
  if (s.tableUI !== undefined) {
    const t = normalizeTableUISettings(s.tableUI);
    if (Object.keys(t).length) out.tableUI = t;
  }
  if (s.scatterUI !== undefined) {
    const sc = normalizeScatterUISettings(s.scatterUI);
    if (Object.keys(sc).length) out.scatterUI = sc;
  }
  return out;
}

/* ---------- R2-D 表格/散点 Doc 设置访问(存 doc.settings.tableUI / scatterUI) ---------- */

function tableUiOf(cellId) {
  const ps = state.projectSettings || (state.projectSettings = {});
  if (!ps.tableUI || typeof ps.tableUI !== "object") ps.tableUI = {};
  ps.tableUI[cellId] = normalizeTableUI(ps.tableUI[cellId]);
  return ps.tableUI[cellId];
}

function scatterUiOf(cellId) {
  const ps = state.projectSettings || (state.projectSettings = {});
  if (!ps.scatterUI || typeof ps.scatterUI !== "object") ps.scatterUI = {};
  ps.scatterUI[cellId] = normalizeScatterUI(ps.scatterUI[cellId]);
  return ps.scatterUI[cellId];
}

function captureView() {
  const ta = document.activeElement;
  let cellId = state.lastFocusedCell, cursor = 0;
  if (ta && ta.classList && ta.classList.contains("cell-source")) {
    const id = ta.getAttribute("data-cell-id");
    const c = state.cells.find((x) => x.id === id);
    if (c) { cellId = id; cursor = utf16ToCpOffset(ta.value, ta.selectionStart); }
  }
  if (cellId && !state.cells.some((c) => c.id === cellId)) cellId = null;
  return { cell: cellId, cursor: cursor, scroll: Math.max(0, Math.round(window.scrollY || 0)) };
}

function restorePendingView() {
  const v = state.pendingView;
  state.pendingView = null;
  if (!v || typeof v !== "object") { focusCell(state.cells[0], 0); return; }
  const c = v.cell ? state.cells.find((x) => x.id === v.cell) : null;
  const target = c || state.cells[0];
  if (target) {
    const objs = state.cellEls.get(target.id);
    if (objs) {
      const idx = c ? cpOffsetToUtf16(target.source, clampInt(v.cursor, 0, 1e9, 0)) : 0;
      objs.source.focus();
      try { objs.source.setSelectionRange(idx, idx); } catch (e) { /* 忽略 */ }
    }
  }
  const sc = Number(v.scroll);
  if (isFinite(sc) && sc > 0) window.scrollTo(0, sc);
}

function saveLastTask(id) {
  try { localStorage.setItem(LAST_KEY, id); } catch (e) { /* 忽略 */ }
}

async function createTaskIfNeeded() {
  if (state.taskId || !state.storeAvailable) return;
  // doc 带 title(D 的 store 支持),让最近列表立即显示有意义的标题
  const doc = Object.assign({}, buildDoc(), { title: state.title });
  const id = await storeCallAsync("createTask", doc);
  if (typeof id === "string" && id) {
    state.taskId = id;
    const loaded = await storeCallAsync("loadTask", id);
    state.revision = (loaded && loaded.revision !== undefined) ? loaded.revision : 1;
    state.lastCommitted = buildDoc();
    saveLastTask(id);
  } else {
    setSaveStatus("error", state.lastStoreError || "创建任务失败");
  }
}

/* 提交一个修订(仅在运行成功或纯显示/结构变更时) */
async function commitCurrent(opts) {
  opts = opts || {};
  state.dirty = false;
  if (!state.storeAvailable) return;
  setSaveStatus("saving");
  if (!state.taskId) await createTaskIfNeeded();
  if (!state.taskId) { setSaveStatus("error", state.lastStoreError || "保存失败"); return; }
  const doc = buildDoc();
  const r = await storeCallAsync("commitRevision", state.taskId, state.revision, doc);
  if (r && r.ok) {
    if (opts.history !== false && state.lastCommitted) pushUndo(state.lastCommitted);
    state.lastCommitted = doc;
    state.revision = (r.revision !== undefined) ? r.revision : state.revision;
    setSaveStatus("saved");
    autoTitle();
  } else if (r && r.conflict) {
    setSaveStatus("error", "保存冲突");
    showConflictBanner(r);
  } else {
    setSaveStatus("error", state.lastStoreError || "保存失败");
  }
}

function autoTitle() {
  if (!state.titleIsAuto) return;
  const first = state.cells.find((c) => {
    const t = c.source.replace(/#[^\n]*/g, "").trim();
    return t !== "";
  });
  if (!first) return;
  const t = truncate(first.source.replace(/#[^\n]*/g, "").trim(), 24);
  if (!t) return;
  state.title = t;
  state.titleIsAuto = false;
  refreshTitle();
  if (state.storeAvailable && state.taskId) storeCall("renameTask", state.taskId, t);
}

function refreshTitle() {
  const t = $("taskTitle");
  if (t) t.textContent = state.title;
}

/* 草稿:输入停 500ms 保存;独立记录,不覆盖最近成功修订 */
function scheduleDraft() {
  state.dirty = true;
  if (state.storeAvailable) setSaveStatus("saving");
  clearTimeout(state.draftTimer);
  state.draftTimer = setTimeout(saveDraftNow, DRAFT_DEBOUNCE_MS);
}

async function saveDraftNow() {
  if (!state.storeAvailable) return;
  if (!state.cells.some((c) => c.source.trim() !== "")) return;
  if (!state.taskId) await createTaskIfNeeded();
  if (!state.taskId) { setSaveStatus("error", state.lastStoreError || "保存失败"); return; }
  const d = { cells: buildDoc().cells, view: captureView(), savedAt: Date.now() };
  await storeCallAsync("saveDraft", state.taskId, d);
  setSaveStatus("saved", "草稿");
}

function setSaveStatus(kind, detail) {
  const box = $("saveStatus");
  if (!box) return;
  box.classList.remove("ok", "busy", "err", "off");
  const text = $("saveText");
  if (kind === "saving") { box.classList.add("busy"); text.textContent = "保存中…"; }
  else if (kind === "saved") { box.classList.add("ok"); state.lastSavedAt = Date.now(); text.textContent = "已保存" + (detail ? "(" + detail + ")" : "") + " " + fmtClock(state.lastSavedAt); }
  else if (kind === "error") { box.classList.add("err"); text.textContent = "保存失败" + (detail ? ":" + detail : ""); }
  else { box.classList.add("off"); text.textContent = "未持久化(存储未接入)"; }
}

function setRunStatus(text, cancellable) {
  const box = $("runStatus");
  if (!box) return;
  box.textContent = "";
  if (text) {
    box.appendChild(el("span", "run-text", text));
    if (cancellable) {
      const b = el("button", "btn btn-cancel", "取消");
      b.addEventListener("click", cancelRunByUser);
      box.appendChild(b);
    }
  }
}

/* ---------------- 任务生命周期 ---------------- */

function docCellsKey(cells) {
  return JSON.stringify((cells || []).map((c) => [c && c.id, c && c.source]));
}

/* 切换任务/撤销重做时收起会话态符号弹层与光标映射;注释/设置本身在 source/doc 中保留 */
function resetInteractionState() {
  if (state.f1) closeF1Popup({ restoreFocus: false });
  state.lastCaret = null;
  state.detailOrigins.clear();
}

/* 更换/重建 cell 对象时丢弃旧 DOM 与旧闭包:applyDocData / 撤销重做会创建新的 cell 对象,
 * 但 renderCells 会按 id 复用旧元素;旧元素的事件监听仍持有旧 cell 对象,
 * 导致编辑只改到已废弃对象、state.cells 不更新(撤销/重开/复制后输入丢失)。
 * 因此这些入口先清空 cellEls,让 renderCells 用新 cell 重新构建监听。 */
function clearCellEls() {
  for (const [, objs] of state.cellEls) {
    try { objs.root.remove(); } catch (e) { /* 忽略 */ }
  }
  state.cellEls.clear();
}

async function openTask(id) {
  const loaded = await storeCallAsync("loadTask", id);
  if (!loaded || !loaded.doc) { toast("任务读取失败"); return; }
  const doc = loaded.doc;
  resetInteractionState();
  state.taskId = id;
  state.revision = loaded.revision;
  state.cancelledGen = -1;
  state.titleIsAuto = false;
  const list = storeCall("listTasks") || [];
  const meta = list.find((t) => t && t.id === id);
  state.title = (doc && doc.title) || (meta && meta.title) || "未命名任务";
  refreshTitle();
  applyDocData(doc, { run: true, explicit: false });
  state.lastCommitted = buildDoc();
  state.undoStack = [];
  state.redoStack = [];
  saveLastTask(id);
  checkDraftAfterOpen(id);
}

function applyDocData(doc, opts) {
  opts = opts || {};
  resetInteractionState();
  clearCellEls();
  const cellsIn = Array.isArray(doc.cells) ? doc.cells : [];
  state.cells = []; // 先清空:makeCell 的 id 去重基于当前 cells,保留文档原 id
  state.cells = cellsIn
    .filter((c) => c && typeof c.source === "string")
    .map((c) => makeCell(c.source, c.id, c.display));
  if (!state.cells.length) state.cells = [makeCell("")];
  state.projectSettings = Object.assign({}, doc.settings || {});
  renderCells();
  updateAllResults();
  if (opts.run) scheduleRun(!!opts.explicit);
  if (doc.view) state.pendingView = doc.view;
  restorePendingView();
}

async function checkDraftAfterOpen(id) {
  const draft = await storeCallAsync("loadDraft", id);
  if (!draft || !Array.isArray(draft.cells) || !draft.cells.length) return;
  if (docCellsKey(draft.cells) === docCellsKey(buildDoc().cells)) {
    storeCall("clearDraft", id); // 草稿与已保存内容一致,静默清理
    return;
  }
  const b = el("div", "banner-warn");
  b.appendChild(el("span", "", "发现未提交的草稿" + (draft.savedAt ? "(保存于 " + fmtClock(draft.savedAt) + ")" : "") + ",最近成功修订未被覆盖。"));
  const restore = el("button", "btn", "恢复草稿");
  restore.addEventListener("click", () => {
    hideBanner("draft");
    applyDocData({ cells: draft.cells, view: draft.view || null }, { run: true, explicit: false });
    scheduleDraft();
  });
  const drop = el("button", "btn", "放弃");
  drop.addEventListener("click", () => {
    hideBanner("draft");
    storeCall("clearDraft", id);
    toast("已放弃草稿");
  });
  b.appendChild(restore);
  b.appendChild(drop);
  showBanner("draft", b);
}

function newTask() {
  if (state.storeAvailable && state.taskId) saveDraftNow();
  resetInteractionState();
  state.taskId = null;
  state.revision = null;
  state.title = "未命名任务";
  state.titleIsAuto = true;
  state.projectSettings = {};
  state.lastCommitted = null;
  state.undoStack = [];
  state.redoStack = [];
  state.lastRunOk = null;
  state.lastCommitted = null;
  state.cells = [makeCell("")];
  hideBanner("draft"); hideBanner("conflict"); hideBanner("cancelled"); hideBanner("stray"); hideBanner("runfatal");
  refreshTitle();
  renderCells();
  updateAllResults();
  focusCell(state.cells[0], 0);
  try { localStorage.removeItem(LAST_KEY); } catch (e) { /* 忽略 */ }
  toast("已新建空白任务");
}

function showConflictBanner(r) {
  const b = el("div", "banner-err");
  b.appendChild(el("span", "", "保存冲突:" + (r.message || "服务器上已有更新的修订") + (r.copyId ? "(你的内容已另存为副本 " + r.copyId + ")" : "")));
  const load = el("button", "btn", "载入已保存版本");
  load.addEventListener("click", async () => {
    hideBanner("conflict");
    const serverDoc = r.serverDoc && typeof r.serverDoc === "object" ? r.serverDoc : null;
    if (serverDoc) {
      if (r.serverRevision !== undefined) state.revision = r.serverRevision;
      applyDocData(serverDoc, { run: true, explicit: false });
      state.lastCommitted = buildDoc();
    } else {
      await openTask(state.taskId);
    }
  });
  const overwrite = el("button", "btn", "以当前内容覆盖");
  overwrite.addEventListener("click", () => {
    hideBanner("conflict");
    if (r.serverRevision !== undefined) state.revision = r.serverRevision;
    commitCurrent({});
  });
  b.appendChild(load);
  b.appendChild(overwrite);
  showBanner("conflict", b);
}

/* ---------------- 撤销 / 重做(按提交批次) ---------------- */

function docSnapshot() {
  return {
    cells: state.cells.map((c) => ({ id: c.id, source: c.source, display: c.display ? Object.assign({}, c.display) : undefined })),
    settings: JSON.parse(JSON.stringify(state.projectSettings || {})),
  };
}

function pushUndo(doc) {
  state.undoStack.push(doc);
  if (state.undoStack.length > 50) state.undoStack.shift();
  state.redoStack = [];
}

function applySnapshot(snap, redoDirection) {
  resetInteractionState();
  clearCellEls();
  state.cells = []; // 先清空:保证快照内 cell id 原样复用(撤销后 id 不漂移)
  state.cells = (snap.cells || []).map((c) => makeCell(c.source, c.id, c.display));
  state.projectSettings = Object.assign({}, snap.settings || {});
  if (!state.cells.length) state.cells = [makeCell("")];
  renderCells();
  updateAllResults();
  // 撤销/重做产生的提交不再重复入栈
  state.commitOpts = { history: false };
  scheduleRun(true);
  scheduleDraft();
}

function undo() {
  if (!state.undoStack.length) { toast("没有可撤销的提交"); return; }
  const cur = docSnapshot();
  const prev = state.undoStack.pop();
  state.redoStack.push(cur);
  applySnapshot(prev, false);
  toast("已撤销上一批次");
}

function redo() {
  if (!state.redoStack.length) { toast("没有可重做的提交"); return; }
  const cur = docSnapshot();
  const next = state.redoStack.pop();
  state.undoStack.push(cur);
  applySnapshot(next, true);
  toast("已重做");
}

/* ---------------- 导入 / 导出 / LaTeX ---------------- */

function sanitizeFilename(t) {
  return (String(t || "task").replace(/[\\/:*?"<>|#]+/g, "_").trim() || "task") + ".cmeasure";
}

async function exportTask() {
  if (!state.storeAvailable || !state.taskId) { toast("存储未接入,无法导出"); return; }
  const text = await storeCallAsync("exportTask", state.taskId);
  if (typeof text !== "string" || !text) { toast("导出失败" + (state.lastStoreError ? ":" + state.lastStoreError : "")); return; }
  const blob = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = sanitizeFilename(state.title);
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast("已导出 " + a.download);
}

function pickImportFile() {
  const input = $("importFile");
  if (!input) return;
  input.value = "";
  input.click();
}

async function onImportFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  let text = "";
  try { text = await file.text(); } catch (e) { toast("文件读取失败"); return; }
  if (!state.storeAvailable) { toast("存储未接入,无法导入"); return; }
  const res = await storeCallAsync("importCmeasure", text);
  if (res && res.ok) {
    toast("导入成功");
    let newId = null;
    const t = res.task;
    if (t && typeof t === "object") {
      if (typeof t.id === "string") newId = t.id;
      else if (t.doc && typeof t.doc.id === "string") newId = t.doc.id;
    }
    if (!newId) {
      const list = storeCall("listTasks") || [];
      newId = list.length ? list[0].id : null;
    }
    if (newId) await openTask(newId);
  } else {
    const b = el("div", "banner-err");
    b.appendChild(el("span", "", "导入失败(已打开的任务不受影响):"));
    const errs = (res && Array.isArray(res.errors)) ? res.errors : [];
    if (errs.length) {
      for (const e of errs.slice(0, 5)) {
        b.appendChild(el("div", "stray-err", "[" + ((e && e.code) || "?") + "] " + ((e && e.message) || JSON.stringify(e))));
      }
    } else {
      b.appendChild(el("div", "stray-err", "文件不是有效的 .cmeasure 任务"));
    }
    showBanner("import", b);
  }
}

/* 单行 LaTeX 复制 */
async function copyCellLatex(cell) {
  if (cell.source.trim() === "") { toast("空行没有公式"); return; }
  const res = await kernelRequest("latex", { op: "latex", language: "0.1", cells: [{ id: cell.id, source: cell.source }] });
  let data = null;
  try { data = JSON.parse(res.response); } catch (e) { data = null; }
  const arr = data && Array.isArray(data.latex) ? data.latex : [];
  const entry = arr.find((x) => x && x.id === cell.id);
  if (entry && typeof entry.latex === "string" && entry.latex) { copyText(entry.latex); return; }
  const err = entry && entry.error;
  toast("LaTeX 失败:" + (err && err.message ? err.message : (res && res.error) || "未知错误"));
}

/* 整页 LaTeX 导出(对齐片段,名称转义由内核负责) */
/* 结果 → LaTeX 片段中的数值文本(仅整页导出用;源码 LaTeX 由内核提供) */
function texNum(x) {
  let s = Number(x).toPrecision(6);
  if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

function valueTex(r) {
  if (!r || typeof r !== "object") return "";
  if (r.kind === "int") return String(r.value);
  if (r.kind === "real") return String(r.value);
  if (r.kind === "measure") {
    const unit = String(r.unit || "").replace(/\^(-?\d+)/g, "^{$1}");
    const u = Number(r.uncertainty);
    const base = u > 0
      ? "(" + texNum(r.value) + " \\pm " + texNum(u) + ")"
      : texNum(r.value);
    return unit ? base + "\\,\\mathrm{" + unit + "}" : base;
  }
  if (r.kind === "sequence" && Array.isArray(r.items)) return "\\left[" + r.items.map(valueTex).join(",\\ ") + "\\right]";
  if (r.kind === "formula") return "\\text{" + String(r.signature || "") + "}";
  return "";
}

async function copyPageLatex() {
  const cells = state.cells.filter((c) => c.source.trim() !== "");
  if (!cells.length) { toast("页面为空"); return; }
  const res = await kernelRequest("latex", {
    op: "latex", language: "0.1",
    cells: cells.map((c) => ({ id: c.id, source: c.source })),
  });
  let data = null;
  try { data = JSON.parse(res.response); } catch (e) { data = null; }
  const arr = data && Array.isArray(data.latex) ? data.latex : [];
  const rows = [];
  for (const c of cells) {
    const entry = arr.find((x) => x && x.id === c.id);
    if (!entry) { rows.push("% " + c.source); continue; }
    if (entry.error) {
      rows.push("% " + c.source.replace(/\n/g, " ") + "  ! " + (entry.error.code || "?") + ": " + (entry.error.message || ""));
      continue;
    }
    let latex = String(entry.latex || "");
    const src = c.source.replace(/#[^\n]*/g, "").trim();
    // 顶层 = / := 切分,排进 align 对齐
    const mTop = splitTopLevelAssign(src);
    if (mTop && latex) {
      rows.push(latex.includes(":=") ? latex.replace(":=", "& :=") : latex.replace("=", "& ="));
    } else if (c.result) {
      const vt = valueTex(c.result);
      rows.push(latex + (vt ? " & \\approx " + vt : ""));
    } else {
      rows.push(latex);
    }
  }
  const head = "% Cairn Measure · " + state.title + " · " + new Date().toISOString().slice(0, 10);
  const body = "\\[\n\\begin{aligned}\n  " + rows.join(" \\\\\n  ") + "\n\\end{aligned}\n\\]";
  copyText(head + "\n" + body);
}

/* 找顶层(括号深度 0)的 = 或 := ;返回 {rel, index} */
function splitTopLevelAssign(src) {
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
    else if (depth === 0 && ch === "=") {
      if (src[i + 1] === "=") { i++; continue; } // ==
      if (src[i - 1] === ":") return { rel: ":=", index: i - 1 };
      if (src[i - 1] === "=" || src[i - 1] === "<" || src[i - 1] === ">" || src[i - 1] === "!") continue;
      return { rel: "=", index: i };
    }
  }
  return null;
}

/* ================= cells 模型 ================= */

function makeCell(source, id, display) {
  let cid = id;
  if (typeof cid !== "string" || !cid || state.cells.some((c) => c.id === cid)) {
    cid = "c" + (state.idCounter++).toString(36) + Math.random().toString(36).slice(2, 5);
    while (state.cells.some((c) => c.id === cid)) cid = "c" + (state.idCounter++).toString(36) + Math.random().toString(36).slice(2, 5);
  }
  return { id: cid, source: String(source === undefined ? "" : source), display: display && typeof display === "object" ? Object.assign({}, display) : undefined, result: null, stale: false, errors: [], detailsOpen: false };
}

function insertCellAfter(anchor, source) {
  const idx = state.cells.findIndex((c) => c.id === anchor.id);
  const c = makeCell(source);
  state.cells.splice(idx + 1, 0, c);
  return c;
}

function removeCell(id) {
  const idx = state.cells.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const [c] = state.cells.splice(idx, 1);
  const objs = state.cellEls.get(id);
  if (objs) { objs.root.remove(); state.cellEls.delete(id); }
  if (state.f1 && state.f1.cellId === id) closeF1Popup({ restoreFocus: false });
  state.detailOrigins.delete(id);
  if (state.lastCaret && state.lastCaret.cellId === id) state.lastCaret = null;
  if (!state.cells.length) state.cells.push(makeCell(""));
  return c;
}

function moveCell(id, delta) {
  const idx = state.cells.findIndex((c) => c.id === id);
  const j = idx + delta;
  if (idx < 0 || j < 0 || j >= state.cells.length) return;
  if (state.f1) closeF1Popup({ restoreFocus: false });
  const [c] = state.cells.splice(idx, 1);
  state.cells.splice(j, 0, c);
  renderCells();
  scheduleRun(true);
  scheduleDraft();
}

/* 回车续行判定:括号未闭合,或(剥掉注释后的)行尾为二元运算符 */
function shouldContinue(text, caret) {
  const upto = caret === undefined ? text : text.slice(0, caret);
  const noComments = upto.replace(/#[^\n]*/g, "");
  let depth = 0;
  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
  }
  if (depth > 0) return true;
  const lines = noComments.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const t = lines[i].trim();
    if (t !== "") {
      return /([+\-*/^=±.]|\+\/-)$/.test(t);
    }
  }
  return false;
}

/* 粘贴多行 → 一个事务拆成多 cell(空行忽略;续行合并) */
function pasteTransaction(cell, ta, text) {
  const rawLines = text.split(/\r\n|\r|\n/);
  const parts = [];
  for (const raw of rawLines) {
    const line = raw.replace(/\s+$/, "");
    if (line.trim() === "") continue; // 空行忽略
    if (parts.length && shouldContinue(parts[parts.length - 1])) parts[parts.length - 1] += "\n" + line;
    else parts.push(line);
  }
  if (!parts.length) return;
  const start = ta.selectionStart, end = ta.selectionEnd;
  const before = ta.value.slice(0, start), after = ta.value.slice(end);
  ta.value = before + parts[0] + (parts.length === 1 ? after : "");
  cell.source = ta.value;
  let anchor = cell;
  if (parts.length > 1) {
    for (let k = 1; k < parts.length; k++) {
      anchor = insertCellAfter(anchor, parts[k] + (k === parts.length - 1 ? after : ""));
    }
  }
  renderCells();
  const lastObjs = state.cellEls.get(anchor.id);
  if (lastObjs) { autoResize(lastObjs.source); }
  focusCell(anchor, cpOffsetToUtf16(anchor.source, cpLength(anchor.source)));
  scheduleRun(true); // 一个事务
  scheduleDraft();
}

/* ================= DOM 构建 ================= */

function buildShell() {
  const bar = $("topbar");
  bar.textContent = "";
  const brand = el("div", "brand", "Cairn Measure");
  brand.title = "本地计算页 · 离线可用";
  bar.appendChild(brand);

  const title = el("span", "title", state.title);
  title.id = "taskTitle";
  title.tabIndex = 0;
  title.title = "点击重命名任务";
  title.addEventListener("click", () => startTitleEdit(title));
  title.addEventListener("keydown", (e) => { if (e.key === "Enter") startTitleEdit(title); });
  bar.appendChild(title);

  const save = el("div", "save-status off");
  save.id = "saveStatus";
  const dot = el("span", "dot");
  const st = el("span", "save-text", "—");
  st.id = "saveText";
  save.appendChild(dot);
  save.appendChild(st);
  bar.appendChild(save);

  const run = el("div", "run-status");
  run.id = "runStatus";
  bar.appendChild(run);

  const actions = el("div", "top-actions");
  const undoBtn = el("button", "icon-btn", "⟲");
  undoBtn.id = "btnUndo";
  undoBtn.title = "撤销上一提交批次(Ctrl+Z)";
  undoBtn.addEventListener("click", undo);
  const redoBtn = el("button", "icon-btn", "⟳");
  redoBtn.id = "btnRedo";
  redoBtn.title = "重做(Ctrl+Y)";
  redoBtn.addEventListener("click", redo);
  const insertBtn = el("button", "menu-btn", "插入 ▾");
  insertBtn.id = "btnInsert";
  insertBtn.title = "插入表格环境 / 散点图(R2)";
  insertBtn.addEventListener("click", () => openInsertMenu(insertBtn));
  const taskBtn = el("button", "menu-btn", "任务 ▾");
  taskBtn.id = "btnTasks";
  taskBtn.addEventListener("click", () => openTaskMenu(taskBtn));
  const dispBtn = el("button", "menu-btn", "显示 ▾");
  dispBtn.id = "btnDisplay";
  dispBtn.addEventListener("click", () => openDisplayMenu(dispBtn));
  // R2-E:始终可达的一键收起全部详情(F1 / Ctrl+D / 旧展开);只关面板,不动计算行/图表/草稿。
  const collapseBtn = el("button", "menu-btn collapse-btn", "收起全部详情");
  collapseBtn.id = "btnCollapseAll";
  collapseBtn.type = "button";
  collapseBtn.setAttribute("aria-label", "收起全部详情");
  collapseBtn.title = "收起全部详情(F1 / Ctrl+D / 各行展开):只关闭详情与符号弹层,不清空计算行、图表、草稿或撤销历史";
  collapseBtn.addEventListener("click", () => collapseAllDetails());
  actions.appendChild(undoBtn);
  actions.appendChild(redoBtn);
  actions.appendChild(insertBtn);
  actions.appendChild(taskBtn);
  actions.appendChild(dispBtn);
  actions.appendChild(collapseBtn);
  bar.appendChild(actions);

  const file = $("importFile");
  if (file) file.addEventListener("change", onImportFile);

  document.addEventListener("mousedown", (ev) => {
    const layer = $("menuLayer");
    if (layer && !layer.classList.contains("hidden") && !layer.contains(ev.target)) closeMenus();
  });
  document.addEventListener("mousemove", onPointerMove, { passive: true });
  document.addEventListener("mousedown", onDocMouseDown);
  document.addEventListener("keydown", globalKeydown);
  window.addEventListener("pagehide", () => { saveDraftNow(); });
  window.addEventListener("beforeunload", () => { saveDraftNow(); });
}

function startTitleEdit(titleEl) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = state.title;
  input.className = "title-input";
  input.maxLength = 60;
  titleEl.replaceWith(input);
  input.focus();
  input.select();
  let doneFlag = false;
  const finish = (save) => {
    if (doneFlag) return;
    doneFlag = true;
    const v = input.value.trim();
    if (save && v) {
      state.title = v;
      state.titleIsAuto = false;
      if (state.storeAvailable && state.taskId) storeCall("renameTask", state.taskId, v);
      scheduleDraft();
    }
    input.replaceWith(titleEl);
    refreshTitle();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    else if (e.key === "Escape") { e.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
}

/* ---------- cell 元素(一次构建,复用) ---------- */

function buildCellEls(cell) {
  const root = el("section", "cell");
  root.setAttribute("data-cell-id", cell.id);

  const main = el("div", "cell-main");

  const actions = el("div", "cell-actions");
  const bCopy = el("button", "mini-btn", "复制源码");
  bCopy.title = "复制源码原文";
  bCopy.addEventListener("click", () => copyText(cell.source));
  const bLatex = el("button", "mini-btn", "公式");
  bLatex.title = "复制本行 LaTeX";
  bLatex.addEventListener("click", () => copyCellLatex(cell));
  const bDetails = el("button", "mini-btn", "详情");
  bDetails.title = "展开 / 收起详情";
  bDetails.addEventListener("click", () => toggleDetails(cell));
  bDetails.setAttribute("aria-expanded", "false");
  const bUp = el("button", "mini-btn icon", "↑");
  bUp.title = "上移";
  bUp.addEventListener("click", () => moveCell(cell.id, -1));
  const bDown = el("button", "mini-btn icon", "↓");
  bDown.title = "下移";
  bDown.addEventListener("click", () => moveCell(cell.id, 1));
  const bDisp = el("button", "mini-btn icon", "⚙");
  bDisp.title = "本行显示设置";
  bDisp.addEventListener("click", (ev) => openCellDisplayPopover(ev.target, cell));
  const bDel = el("button", "mini-btn icon danger", "✕");
  bDel.title = "删除本行";
  bDel.addEventListener("click", () => {
    const idx = state.cells.findIndex((c) => c.id === cell.id);
    const next = state.cells[idx + 1] || state.cells[idx - 1];
    removeCell(cell.id);
    scheduleRun(true);
    scheduleDraft();
    if (next) focusCell(next, 0);
  });
  actions.appendChild(bCopy);
  actions.appendChild(bLatex);
  actions.appendChild(bDetails);
  actions.appendChild(bUp);
  actions.appendChild(bDown);
  actions.appendChild(bDisp);
  actions.appendChild(bDel);
  // 点击行内动作不抢焦点:避免 :focus-within 的插入条在 mousedown→mouseup 间改变布局
  // (也会把点击目标从按钮变成容器),同时让“详情/复制/公式”等不打断当前编辑光标。
  actions.addEventListener("mousedown", (ev) => ev.preventDefault());
  main.appendChild(actions);

  const ta = document.createElement("textarea");
  ta.className = "cell-source";
  ta.setAttribute("data-cell-id", cell.id);
  ta.spellcheck = false;
  ta.setAttribute("autocapitalize", "off");
  ta.setAttribute("autocomplete", "off");
  ta.setAttribute("autocorrect", "off");
  ta.placeholder = "输入语句,如 m = 81 +/- 0.3 g;回车提交,shift+回车换行";
  ta.value = cell.source;
  wireCellEvents(cell, ta);
  main.appendChild(ta);

  const insertBar = el("div", "insert-bar");
  const ins = (label, fn, title) => {
    const b = el("button", "insert-btn", label);
    b.title = title;
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", fn);
    insertBar.appendChild(b);
  };
  ins("±", () => insertAtCaret(cell, ta, "±"), "插入 ±(不确定度)");
  ins("^", () => insertAtCaret(cell, ta, "^"), "插入 ^(幂)");
  ins("[ ]", () => insertAtCaret(cell, ta, "[]", 1), "插入方括号(调用)");
  ins("↵ 提交", () => { submitCell(cell, ta); }, "提交本行(同回车)");
  main.appendChild(insertBar);

  const errors = el("div", "cell-errors");
  main.appendChild(errors);

  // R2-E:同名单位歧义预览说明 + 一键改写入口(不改变核心计算;2 m 仍为米)
  const ambiguity = el("div", "cell-ambiguity hidden");
  main.appendChild(ambiguity);

  const editorHost = el("div", "cell-editor-host");
  main.appendChild(editorHost);

  const details = el("div", "cell-details hidden");
  details.tabIndex = -1;
  details.setAttribute("role", "region");
  details.setAttribute("aria-label", "当前行详情");
  main.appendChild(details);

  const result = el("div", "cell-result");
  root.appendChild(main);
  root.appendChild(result);

  const objs = { root, main, source: ta, result, errors, ambiguity, details, editorHost, completion: null, cellDetailsBtn: bDetails };
  objs.completion = attachCompletion(ta, {
    popup: $("completionPopup"),
    getFormulas: () => collectFormulas(state.cells),
    getContext: (taNow, caret) => getCompletionContext(cell, taNow, caret),
    onEdit: () => { onSourceInput(cell, ta); },
  });
  autoResize(ta);
  return objs;
}

function wireCellEvents(cell, ta) {
  const markCaret = () => {
    state.lastCaret = {
      cellId: cell.id,
      start: ta.selectionStart,
      end: ta.selectionEnd,
      line: lineAtOffset(maskSource(ta.value), ta.selectionStart),
    };
    state.lastFocusedCell = cell.id;
  };
  ta.addEventListener("input", () => {
    markCaret();
    if (ta.dataset.composing === "1") { cell.source = ta.value; autoResize(ta); return; }
    onSourceInput(cell, ta);
  });
  ta.addEventListener("compositionstart", () => {
    ta.dataset.composing = "1";
    const objs = state.cellEls.get(cell.id);
    if (objs && objs.completion) objs.completion.hide();
  });
  ta.addEventListener("compositionend", () => {
    ta.dataset.composing = "0";
    onSourceInput(cell, ta);
    const objs = state.cellEls.get(cell.id);
    if (objs && objs.completion) objs.completion.handleInput();
  });
  ta.addEventListener("keydown", (e) => {
    // R2-E:输入法组合期间一律不拦截(确认键/Tab/Esc/方向键交给 IME 与浏览器);
    // 不提交当前格(否则中文确认回车会误把未完成输入提交)。
    if (e.isComposing || e.keyCode === 229 || ta.dataset.composing === "1") {
      const objs = state.cellEls.get(cell.id);
      if (objs && objs.completion) objs.completion.hide();
      return;
    }
    const objs = state.cellEls.get(cell.id);
    if (objs && objs.completion) {
      const r = objs.completion.handleKeydown(e);
      if (r === "accepted" || r === "dismissed" || r === "nav") {
        // Esc 只关当前补全弹层:标记后 globalKeydown 不再继续关详情/F1
        if (r === "dismissed") e.__cmCompletionClosed = true;
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitCell(cell, ta);
    }
  });
  ta.addEventListener("paste", (e) => {
    let text = "";
    try { text = e.clipboardData ? e.clipboardData.getData("text/plain") : ""; } catch (err) { text = ""; }
    if (text && text.indexOf("\n") >= 0) {
      e.preventDefault();
      pasteTransaction(cell, ta, text);
    }
  });
  ta.addEventListener("focus", () => { state.lastFocusedCell = cell.id; markCaret(); });
  ta.addEventListener("keyup", markCaret);
  ta.addEventListener("mouseup", markCaret);
  ta.addEventListener("select", markCaret);
  ta.addEventListener("click", markCaret);
}

function onSourceInput(cell, ta) {
  cell.source = ta.value;
  state.lastCaret = {
    cellId: cell.id,
    start: ta.selectionStart,
    end: ta.selectionEnd,
    line: lineAtOffset(maskSource(ta.value), ta.selectionStart),
  };
  if (state.f1) closeF1Popup({ restoreFocus: false });
  autoResize(ta);
  const objs = state.cellEls.get(cell.id);
  if (objs && objs.completion) objs.completion.handleInput();
  try { updateCellAmbiguity(cell, buildSymbolIndex(state.cells)); } catch (e) { /* 提示失败不影响输入 */ }
  scheduleRun(false); // 预览运行(去抖)
  scheduleDraft();
}

function autoResize(ta) {
  // 先置 0 再量 scrollHeight:避免默认 rows=2 把单行也撑成两行高。
  ta.style.height = "0px";
  ta.style.height = ta.scrollHeight + "px";
}

function insertAtCaret(cell, ta, text, caretBack) {
  const s = ta.selectionStart, e2 = ta.selectionEnd;
  ta.focus();
  ta.setRangeText(text, s, e2, "end");
  if (caretBack) {
    const pos = s + caretBack;
    ta.setSelectionRange(pos, pos);
  }
  onSourceInput(cell, ta);
}

function submitCell(cell, ta) {
  const objs = state.cellEls.get(cell.id);
  if (objs && objs.completion) objs.completion.hide();
  if (cell.source.trim() === "") {
    // 空行忽略:删除并聚焦相邻行
    const idx = state.cells.findIndex((c) => c.id === cell.id);
    const next = state.cells[idx + 1] || state.cells[idx - 1];
    removeCell(cell.id);
    if (next) focusCell(next, 0);
    scheduleDraft();
    return;
  }
  if (shouldContinue(cell.source, ta.selectionStart)) {
    // 续行:同一 cell 内换行
    ta.setRangeText("\n", ta.selectionStart, ta.selectionEnd, "end");
    onSourceInput(cell, ta);
    return;
  }
  const idx = state.cells.findIndex((c) => c.id === cell.id);
  let next = state.cells[idx + 1];
  if (!next || next.source.trim() !== "") next = insertCellAfter(cell, "");
  renderCells();
  focusCell(next, 0);
  scheduleRun(true); // 显式提交:成功后 commitRevision
  scheduleDraft();
}

function focusCell(cell, caretUtf16) {
  if (!cell) return;
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  objs.source.focus();
  const idx = caretUtf16 === undefined ? objs.source.value.length : caretUtf16;
  try { objs.source.setSelectionRange(idx, idx); } catch (e) { /* 忽略 */ }
  objs.root.scrollIntoView({ block: "nearest" });
}

/* ---------- 列表协调渲染(保留焦点) ---------- */

function renderCells() {
  const container = $("cells");
  // 清理不存在引用
  for (const [id, objs] of state.cellEls) {
    if (!state.cells.some((c) => c.id === id)) {
      objs.root.remove();
      state.cellEls.delete(id);
    }
  }
  // 焦点保护
  const active = document.activeElement;
  const activeIsSource = active && active.classList && active.classList.contains("cell-source");
  const activeId = activeIsSource ? active.getAttribute("data-cell-id") : null;
  const sel = activeIsSource ? { s: active.selectionStart, e: active.selectionEnd, d: active.selectionDirection } : null;
  // 顺序协调
  let ref = null;
  for (const c of state.cells) {
    let objs = state.cellEls.get(c.id);
    if (!objs) { objs = buildCellEls(c); state.cellEls.set(c.id, objs); }
    if (objs.source.value !== c.source && document.activeElement !== objs.source) objs.source.value = c.source;
    if (ref === null) {
      if (container.firstElementChild !== objs.root) container.insertBefore(objs.root, container.firstElementChild);
    } else if (ref.nextElementSibling !== objs.root) {
      container.insertBefore(objs.root, ref.nextElementSibling);
    }
    // 元素已挂到 DOM 后再量高度:buildCellEls 里首次 autoResize 时还未插入,
    // scrollHeight 为 0,会把 height 设成 0px(刷新恢复时无 input 事件再修正)。
    autoResize(objs.source);
    ref = objs.root;
  }
  // 恢复焦点
  if (activeId) {
    const objs = state.cellEls.get(activeId);
    if (objs && document.activeElement !== objs.source) {
      objs.source.focus();
      try { objs.source.setSelectionRange(sel.s, sel.e, sel.d); } catch (e) { /* 忽略 */ }
    }
  }
}

/* ---------- 结果渲染 ---------- */

function updateAllResults() {
  let symIndex = null;
  try { symIndex = buildSymbolIndex(state.cells); } catch (e) { symIndex = null; }
  for (const c of state.cells) {
    updateCellResult(c);
    updateCellErrors(c);
    if (c.detailsOpen) buildDetails(c);
    try { updateCellAmbiguity(c, symIndex || buildSymbolIndex(state.cells)); } catch (e) { /* 提示失败不影响计算 */ }
  }
}

function updateCellResult(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const box = objs.result;
  box.textContent = "";
  box.classList.remove("is-stale", "has-solution");
  const r = cell.result;
  const eff = effectiveDisplay(cell);
  box.classList.toggle("expanded", eff.view === "expanded");

  const actions = el("div", "result-actions");
  const mkBtn = (label, title, fn) => {
    const b = el("button", "mini-btn", label);
    b.title = title;
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", fn);
    return b;
  };

  if (cell.stale) {
    const badge = el("span", "stale-badge", "旧值");
    badge.title = "该行之后存在错误或尚未重跑,显示的不是新结果";
    box.appendChild(badge);
  }

  if (!r) {
    if (cell.source.trim() !== "" && state.lastRunOk === false && !cell.stale && cell.errors.length === 0) {
      box.appendChild(el("span", "muted", "—"));
    }
    box.appendChild(actions);
    return;
  }

  let valueSpan = null;
  if (r.kind === "measure") {
    const data = measureDisplayData(cell, r, eff);
    const f = fmtMeasure(data.value, data.uncertainty, data.unit, eff);
    valueSpan = el("span", "result-text measure", f.display);
    valueSpan.title = "点击复制;双击展开详情" + (data.converted ? "(已换算到 " + data.unit + ")" : "");
    valueSpan.addEventListener("click", () => copyText(f.copy));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
    if (data.convertNote) {
      const note = el("span", "conv-note", data.convertNote);
      box.appendChild(note);
    }
    actions.appendChild(mkBtn("✎", "就地修改中心值 / 误差 / 单位", () => openMeasureEditor(cell)));
  } else if (r.kind === "int") {
    valueSpan = el("span", "result-text int", String(r.value));
    valueSpan.title = "整数(防精度损失,十进制字符串)· 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "real") {
    valueSpan = el("span", "result-text real", fmtReal(Number(r.value), eff.notation));
    valueSpan.title = "实数 · 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "sequence") {
    const items = Array.isArray(r.items) ? r.items : [];
    const shown = eff.view === "expanded" ? items : items.slice(0, 8);
    // R2 新 kind(missing/bool/声明/解结构)在数组内也走 resultCopyText 的干净显示(missing → _)
    const open = Array.isArray(r.shape) ? "{" : "[";
    const close = open === "{" ? "}" : "]";
    const text = open + shown.map(resultCopyText).join(", ") + (items.length > shown.length ? ", … 共 " + items.length + " 项" : "") + close;
    valueSpan = el("span", "result-text seq", text);
    valueSpan.title = "数组/序列(" + items.length + " 项" + (Array.isArray(r.shape) && r.shape.length ? " · 形状 " + r.shape.join("×") : "") + ")· 点击复制全部";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "bool") {
    valueSpan = el("span", "result-text bool", r.value ? "true" : "false");
    valueSpan.title = "布尔值 · 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "missing") {
    valueSpan = el("span", "result-text missing", "_");
    valueSpan.title = "缺测(_):保留位置,不等于 0";
    valueSpan.addEventListener("click", () => copyText("_"));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "declaration") {
    const unitPart = r.unit ? " @ " + r.unit : "";
    valueSpan = el("span", "result-text declaration", "var " + String(r.name || "?") + unitPart + (r.assigned ? " · 已赋值" : " · 未赋值"));
    valueSpan.title = "预声明变量;未赋值不等于零(点击复制;双击展开详情)";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "iterator") {
    const n = Array.isArray(r.items) ? r.items.length : 0;
    valueSpan = el("span", "result-text iterator", String(r.variable || "?") + " in " + String(r.source || "?") + " · " + n + " 项");
    valueSpan.title = "迭代器(可复用;变量局部绑定,不泄漏)· 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "solution") {
    // 解结构:主摘要直接可见(status / 各分量名称=数值+单位 / 自由变量 / 残差·迭代 / 初值提示);
    // 完整 message 折叠在 <details> 内。
    valueSpan = buildSolutionSummaryEl(r);
    valueSpan.title = "解结构 · 双击展开详情";
    valueSpan.addEventListener("dblclick", (ev) => { if (!(ev.target && ev.target.closest && ev.target.closest("details"))) toggleDetails(cell); });
  } else if (r.kind === "formula") {
    valueSpan = el("span", "result-text formula", String(r.signature || "(公式)"));
    valueSpan.title = "公式定义(不执行)· 点击复制签名";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r)));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "table" || r.kind === "scatter") {
    // R2-D: 表格/散点由专用组件渲染(见下方 renderTableResult / renderScatterResult)
    valueSpan = null;
  } else {
    valueSpan = el("span", "result-text unknown", truncate(JSON.stringify(r), 80));
    valueSpan.title = "未知结果类型(防御性展示)";
  }
  if (valueSpan) box.appendChild(valueSpan);
  if (r.kind === "table") renderTableResult(box, cell, r, eff);
  else if (r.kind === "scatter") renderScatterResult(box, cell, r, eff);
  else if (r.kind === "solution") box.classList.add("has-solution");
  actions.appendChild(mkBtn("复制", "复制结果(带单位的可读值)", () => copyText(resultCopyText(r))));
  actions.appendChild(mkBtn("公式", "复制本行 LaTeX", () => copyCellLatex(cell)));
  const detBtn = mkBtn(cell.detailsOpen ? "收起" : "详情", "展开当前行注释 / 符号 / 值 / 量纲 / 形状与结果详情", () => toggleDetails(cell));
  detBtn.dataset.detailsToggle = "1";
  detBtn.setAttribute("aria-expanded", cell.detailsOpen ? "true" : "false");
  actions.appendChild(detBtn);
  box.appendChild(actions);
}

/* ---------- R2 新结果 kind 渲染:解结构摘要 ---------- */

function solutionHintText(r) {
  const status = String(r && r.status || "");
  const msg = String(r && r.message || "");
  const bits = [];
  if (status === "underdetermined") bits.push("欠定:无穷多解,自由变量可任取(下表给出一组特解)。");
  if (status === "inconsistent") bits.push("方程组矛盾,无解;请检查方程是否冲突或数据是否抄错。");
  if (/按测量中心值求解/.test(msg) || /按测量中心值/.test(msg)) bits.push("按测量中心值求解:不传播、不伪造解的误差。");
  if (status === "nsolve" || /初值相关/.test(msg) || /局部数值解/.test(msg)) bits.push("初值相关的局部数值解,不保证找到全部根或任意初值都收敛。");
  if (/病态/.test(msg) || status === "ill_conditioned") bits.push("病态/接近奇异:结果对数据扰动敏感,请谨慎解读。");
  if (/未收敛|不收敛/.test(msg) || status === "no_convergence") bits.push("数值迭代未收敛,请检查初值/方程或放宽条件。");
  if (status === "unique" && /代回|校验/.test(msg)) bits.push("已做量纲检查;结果已代回原式校验。");
  if (!bits.length && status === "unique") bits.push("唯一解(已做符号量纲检查)。");
  return bits.join(" ");
}

function buildSolutionSummaryEl(r) {
  const wrap = el("div", "result-text solution solution-summary");
  wrap.dataset.status = String(r.status || "");
  const s = solutionSummary(r);
  const head = el("div", "solution-head");
  head.appendChild(el("span", "solution-badge", s.statusLabel));
  if (r.status) head.appendChild(el("span", "solution-status-raw", "(" + r.status + ")"));
  wrap.appendChild(head);
  const vbox = el("div", "solution-vars");
  if (s.vars && s.vars.length) {
    for (const v of s.vars) {
      const row = el("div", "solution-var", solutionVarText(v));
      row.dataset.var = String(v && v.name != null ? v.name : "");
      row.dataset.state = String(v && v.state != null ? v.state : "");
      vbox.appendChild(row);
    }
  } else {
    vbox.appendChild(el("div", "solution-var none", s.statusLabel === "无解(矛盾)" ? "无解:没有满足全部方程的解" : "没有解分量"));
  }
  wrap.appendChild(vbox);
  if (s.freeVars && s.freeVars.length) {
    const fr = el("div", "solution-free", "自由变量: " + s.freeVars.join(", "));
    fr.dataset.freeVars = s.freeVars.join(",");
    wrap.appendChild(fr);
  }
  if (typeof r.iterations === "number" || typeof r.residual === "number") {
    const met = el("div", "solution-metrics");
    met.dataset.iterations = typeof r.iterations === "number" ? String(r.iterations) : "";
    met.dataset.residual = typeof r.residual === "number" ? String(r.residual) : "";
    const parts = [];
    if (typeof r.residual === "number") parts.push("残差 " + fmtReal(r.residual, "auto"));
    if (typeof r.iterations === "number") parts.push("迭代 " + r.iterations + " 次");
    met.textContent = parts.join(" · ");
    wrap.appendChild(met);
  }
  const hintText = solutionHintText(r);
  if (hintText) {
    const hint = el("div", "solution-hint", hintText);
    hint.setAttribute("role", "note");
    wrap.appendChild(hint);
  }
  const msg = String(r.message || "");
  if (msg) {
    const det = document.createElement("details");
    det.className = "solution-message";
    const sum = el("summary", "", "方程/求解说明与初值提示(展开)");
    det.appendChild(sum);
    const body = el("div", "solution-message-body", msg);
    det.appendChild(body);
    wrap.appendChild(det);
  }
  return wrap;
}

/* ================= R2-D 表格 / 散点渲染接线 ================= */

/** 当前所有成功表格结果([{cellId, data}]),供散点的表格数据源选择。 */
function currentTableResults() {
  const out = [];
  for (const c of state.cells) {
    if (c.result && c.result.kind === "table") out.push({ cellId: c.id, data: c.result });
  }
  return out;
}

function renderTableResult(box, cell, r, eff) {
  const ui = tableUiOf(cell.id);
  const host = el("div", "r2-host r2-host-table");
  box.appendChild(host);
  try {
    cell._r2Table = renderTable(host, {
      data: r,
      ui,
      cellId: cell.id,
      eff,
      requestLatex: async (uiNow) => {
        // 每次都把当前整页 cells 交给内核重放,再导出该 table 的 LaTeX;
        // options 带隐藏列/标题/格式/对齐/误差位数 → 核心纯函数 r2_table_latex 处理转义与等量单元格。
        const payload = buildTableLatexRequest(currentRunPayload().cells, cell.id, uiNow, r, eff);
        let res;
        try { res = await kernelRequest("table_latex", payload); } catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
        let data = null;
        try { data = JSON.parse(res.response); } catch (e) { data = null; }
        if (data && data.ok === true && typeof data.latex === "string") return { ok: true, latex: data.latex };
        const errs = data && Array.isArray(data.errors) ? data.errors : [];
        const msg = errs.length
          ? errs.map((e) => ((e && e.message) || "") + ((e && e.hint) ? "(" + e.hint + ")" : "")).join(";")
          : ((res && res.error) || "LaTeX 生成失败");
        return { ok: false, error: msg };
      },
      copyText,
      onToast: toast,
      onChange: () => { scheduleDraft(); commitCurrent({}); },
    });
  } catch (e) {
    host.appendChild(el("div", "r2-render-error", "表格渲染失败:" + String((e && e.message) || e)));
  }
}

function renderScatterResult(box, cell, r, eff) {
  const ui = scatterUiOf(cell.id);
  const host = el("div", "r2-host r2-host-scatter");
  box.appendChild(host);
  try {
    cell._r2Scatter = renderScatter(host, {
      data: r,
      ui,
      cellId: cell.id,
      eff,
      tableResults: currentTableResults(),
      onChange: () => { scheduleDraft(); commitCurrent({}); },
      onSourceChange: (source) => {
        // 界面字段与文本等价:应用公式即重写单元格源码,随后整页重放。
        cell.source = source;
        const objs = state.cellEls.get(cell.id);
        if (objs && objs.source) { objs.source.value = source; autoResize(objs.source); }
        scheduleDraft();
        scheduleRun(true);
      },
      copyText,
      toast,
    });
  } catch (e) {
    host.appendChild(el("div", "r2-render-error", "散点图渲染失败:" + String((e && e.message) || e)));
  }
}

/* "插入"菜单:R2 表格环境 / 两种散点入口(含表格数据源) */
const R2_TABLE_TEMPLATE = ["table[", "  n in 1..12", "  n", "  n^2", "]",].join("\n");
const R2_SCATTER_MANUAL_TEMPLATE = "scatter[{{1, 2}, {2, 4}, {3, 9}}]";
const R2_SCATTER_FORMULA_TEMPLATE = "scatter[cos[t], sin[t], t in {0, 1, 2, 3}]";

function insertNewCell(source, configure) {
  let target = state.cells.find((c) => c.source.trim() === "");
  if (!target) { target = makeCell(""); state.cells.push(target); }
  target.source = source;
  renderCells();
  const objs = state.cellEls.get(target.id);
  if (objs) { objs.source.value = source; autoResize(objs.source); }
  if (typeof configure === "function") configure(target);
  scheduleRun(true);
  scheduleDraft();
  return target;
}

function insertScatterTableSource() {
  const tables = currentTableResults();
  // 用 scatter[{}] 作空手动图初始化(A 的调用语法要求至少一个实参;{} 解析为空数组);
  // 实际数据由 scatterUI.mode="table" + 表格两列/所选行在前端计算。
  return insertNewCell("scatter[{}]", (cell) => {
    const ui = scatterUiOf(cell.id);
    ui.mode = "table";
    if (tables.length) ui.table = { tableId: tables[0].cellId, xCol: "", yCol: "", rows: null };
    scheduleDraft();
  });
}

function openInsertMenu(anchor) {
  const node = el("div", "menu-inner");
  const item = (label, hint, fn) => {
    const b = el("button", "menu-item", label);
    b.title = hint || "";
    b.addEventListener("click", () => { closeMenus(); fn(); });
    node.appendChild(b);
    return b;
  };
  node.appendChild(el("div", "menu-note", "插入 R2 表格环境 / 散点图"));
  item("插入表格 table[...]", "自动创建定义域 + 两列示例(可继续编辑)", () => insertNewCell(R2_TABLE_TEMPLATE));
  item("插入散点图(手动逐点)", "scatter[{{1,2},{2,4},{3,9}}]:可点击画布、拖动、粘贴坐标", () => insertNewCell(R2_SCATTER_MANUAL_TEMPLATE));
  item("插入散点图(公式模式)", "cos/sin 4 点示例;可改为 scatter[x[n], y[n], n in 1..12]", () => insertNewCell(R2_SCATTER_FORMULA_TEMPLATE));
  item("插入散点图(表格数据源)", "从现有 table 结果选两列 + 勾选行;缺测/未选中跳过(空手动图 scatter[{}] + 表格源设置)", insertScatterTableSource);
  openMenu(anchor, node);
  document.addEventListener("keydown", menuEscapeGuard, { once: true });
}

/* 目标单位换算(异步,经内核 convertMeasure;缓存,不触发重算) */
function measureDisplayData(cell, r, eff) {
  const value = Number(r.value);
  const uncertainty = Number(r.uncertainty) || 0;
  const unit = String(r.unit || "");
  const target = eff.targetUnit;
  const out = { value: value, uncertainty: uncertainty, unit: unit, converted: false, convertNote: "" };
  if (!target || normalizeUnit(target) === normalizeUnit(unit)) return out;
  const key = [value, uncertainty, unit, target].join("|");
  let entry = state.convertCache.get(key);
  if (!entry) {
    entry = { done: false, ok: false };
    state.convertCache.set(key, entry);
    if (state.convertCache.size > 300) state.convertCache.clear();
    const cellIds = new Set([cell.id]);
    state.convertCells.set(key, cellIds);
    kernelRequest("convert", { op: "convert", measure: { value: value, uncertainty: uncertainty, unit: unit }, target: target })
      .then((res) => {
        let data = null;
        try { data = JSON.parse(res.response); } catch (e) { data = null; }
        if (data && data.ok === true && data.measure && typeof data.measure.value === "number") {
          entry.done = true; entry.ok = true; entry.measure = data.measure;
        } else {
          entry.done = true; entry.ok = false;
          entry.error = (data && Array.isArray(data.errors) && data.errors[0] && data.errors[0].message) || (res && res.error) || "换算失败";
        }
        const ids = state.convertCells.get(key) || new Set();
        for (const id of ids) {
          const c = state.cells.find((x) => x.id === id);
          if (c) updateCellResult(c);
        }
      });
    return out; // 首次:先显示原单位,转换完成后就地刷新
  }
  if (!entry.done) {
    const ids = state.convertCells.get(key) || new Set();
    ids.add(cell.id);
    return out;
  }
  if (entry.ok) {
    out.value = entry.measure.value;
    out.uncertainty = Number(entry.measure.uncertainty) || 0;
    out.unit = String(entry.measure.unit || target);
    out.converted = true;
  } else {
    out.convertNote = "目标单位不可用:" + entry.error;
  }
  return out;
}

/* ---------- 错误显示与定位 ---------- */

function updateCellErrors(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const box = objs.errors;
  box.textContent = "";
  const errs = Array.isArray(cell.errors) ? cell.errors : [];
  for (const e of errs) {
    const row = el("div", "cell-error");
    const code = el("span", "err-code", String(e.code || "error"));
    row.appendChild(code);
    const locText = "第 " + (e.line || 1) + " 行" + (e.col_start ? " " + e.col_start + "–" + (e.col_end || e.col_start) + " 列" : "");
    const loc = el("button", "err-loc", locText);
    loc.title = "点击定位到行内位置";
    loc.addEventListener("click", () => locateError(cell, e));
    row.appendChild(loc);
    row.appendChild(el("span", "err-msg", String(e.message || "")));
    if (e.hint) row.appendChild(el("span", "err-hint", String(e.hint)));
    box.appendChild(row);
  }
  objs.root.classList.toggle("has-error", errs.length > 0);
}

function locateError(cell, e) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const ta = objs.source;
  const line = Number(e.line) || 1;
  const c1 = Number(e.col_start) || 1;
  const c2 = Math.max(Number(e.col_end) || c1, c1);
  const i1 = lineColToIndex(cell.source, line, c1);
  const i2 = lineColToIndex(cell.source, line, c2);
  ta.focus();
  try { ta.setSelectionRange(i1, Math.min(i2, i1 + 200)); } catch (err) { /* 忽略 */ }
  objs.root.scrollIntoView({ block: "nearest" });
}

/* ---------- 详情面板(R2-E:Ctrl+D 当前行详情 + 旧结果详情合一) ---------- */

function saveOriginForCell(cell, objs) {
  const ta = objs.source;
  let org;
  if (document.activeElement === ta) org = { start: ta.selectionStart, end: ta.selectionEnd };
  else if (state.lastCaret && state.lastCaret.cellId === cell.id) org = { start: state.lastCaret.start, end: state.lastCaret.end };
  else org = { start: ta.selectionStart, end: ta.selectionEnd };
  state.detailOrigins.set(cell.id, org);
}

function updateDetailsToggleButtons(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const btns = objs.result.querySelectorAll("[data-details-toggle]");
  btns.forEach((b) => {
    b.textContent = cell.detailsOpen ? "收起" : "详情";
    b.setAttribute("aria-expanded", cell.detailsOpen ? "true" : "false");
  });
  if (objs.cellDetailsBtn) objs.cellDetailsBtn.setAttribute("aria-expanded", cell.detailsOpen ? "true" : "false");
}

function restoreCellFocus(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const ta = objs.source;
  const origin = state.detailOrigins.get(cell.id);
  ta.focus();
  if (origin) {
    try {
      const s = Math.max(0, Math.min(ta.value.length, origin.start));
      const e = Math.max(s, Math.min(ta.value.length, origin.end));
      ta.setSelectionRange(s, e);
    } catch (e) { /* 忽略 */ }
  }
  state.lastCaret = { cellId: cell.id, start: ta.selectionStart, end: ta.selectionEnd, line: lineAtOffset(maskSource(ta.value), ta.selectionStart) };
  state.lastFocusedCell = cell.id;
}

function openCellDetails(cell, opts) {
  opts = opts || {};
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  if (opts.origin) state.detailOrigins.set(cell.id, { start: opts.origin.start, end: opts.origin.end });
  else if (!cell.detailsOpen) saveOriginForCell(cell, objs);
  const line = Math.max(1, Math.floor(Number(opts.line || cell.detailsLine) || 1));
  cell.detailsOpen = true;
  cell.detailsLine = line;
  objs.details.classList.remove("hidden");
  buildDetails(cell);
  updateDetailsToggleButtons(cell);
  if (opts.focus) {
    try { objs.details.focus({ preventScroll: true }); } catch (e) { try { objs.details.focus(); } catch (e2) { /* 忽略 */ } }
    try { objs.details.scrollIntoView({ block: "nearest" }); } catch (e3) { /* 忽略 */ }
  }
}

function closeCellDetails(cell, opts) {
  opts = opts || {};
  const objs = state.cellEls.get(cell.id);
  cell.detailsOpen = false;
  cell.detailsLine = null;
  if (!objs) return;
  objs.details.classList.add("hidden");
  updateDetailsToggleButtons(cell);
  if (opts.restoreFocus) restoreCellFocus(cell);
}

function toggleDetails(cell) {
  if (cell.detailsOpen) { closeCellDetails(cell, { restoreFocus: false }); return; }
  const line = state.lastCaret && state.lastCaret.cellId === cell.id ? state.lastCaret.line : undefined;
  openCellDetails(cell, { line, focus: false });
}

function effectiveDetailsLine(cell) {
  const mask = maskSource(cell.source);
  const n = mask.lines.length;
  if (cell.detailsLine && cell.detailsLine >= 1 && cell.detailsLine <= n) return cell.detailsLine;
  try {
    const idx = buildSymbolIndex(state.cells);
    const ci = idx.cells.findIndex((c) => c.id === cell.id);
    const a = idx.analyses[ci];
    if (a && a.topDef) return Math.min(a.topDef.line, n);
  } catch (e) { /* 忽略 */ }
  if (state.lastCaret && state.lastCaret.cellId === cell.id) return Math.min(state.lastCaret.line || 1, n);
  const ne = mask.lines.find((l) => l.raw.trim() !== "");
  return ne ? ne.index : 1;
}

function buildDetails(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const box = objs.details;
  box.textContent = "";
  const line = effectiveDetailsLine(cell);
  box.setAttribute("data-cell-id", cell.id);
  box.setAttribute("data-details-line", String(line));
  box.setAttribute("aria-label", "第 " + line + " 行详情");
  const r2 = el("div", "r2-line-details");
  try { buildR2LineDetails(r2, cell, line); } catch (e) {
    r2.appendChild(el("div", "det-note", "行详情生成失败:" + String((e && e.message) || e)));
  }
  box.appendChild(r2);
  const legacy = el("div", "legacy-details");
  buildLegacyDetails(legacy, cell);
  box.appendChild(legacy);
}

/* 符号卡片:注释/签名/值或未赋值/类型/量纲/形状/定义位置/解释/改写与跳转。
 * 全部用 textContent 写入 → 注释里的 HTML 只作为文本显示,不解析。 */
function appendSymbolCard(host, doc, opts) {
  opts = opts || {};
  const card = el("div", "r2-sym-card" + (opts.popup ? " sym-popup-card" : "") + (opts.compact ? " compact" : ""));
  card.dataset.symbol = doc.name || "";
  card.dataset.symbolKind = doc.kind || "";
  card.dataset.valueState = doc.valueState || "";
  card.dataset.unit = doc.unit || "";
  card.dataset.shape = doc.shape || "";
  card.dataset.defLine = doc.defLine ? String(doc.defLine) : "";
  card.dataset.defCellId = doc.defCellId || "";
  const head = el("div", "r2-sym-head");
  head.appendChild(el("span", "r2-sym-name", doc.name || "?"));
  head.appendChild(el("span", "r2-sym-kind", doc.kindLabel || doc.kind || ""));
  if (doc.stateLabel) head.appendChild(el("span", "r2-sym-state", doc.stateLabel));
  card.appendChild(head);
  if (doc.comment) {
    const cw = el("div", "r2-sym-comment");
    cw.appendChild(el("span", "r2-sym-label", "注释"));
    cw.appendChild(el("pre", "r2-comment-text", doc.comment));
    card.appendChild(cw);
  }
  const kv = (label, value, cls) => {
    if (value === undefined || value === null || value === "") return null;
    const row = el("div", "r2-sym-row" + (cls ? " " + cls : ""));
    row.appendChild(el("span", "r2-sym-label", label));
    row.appendChild(el("span", "r2-sym-val", String(value)));
    card.appendChild(row);
    return row;
  };
  if (doc.signature && !(doc.kind === "variable" && doc.signature === doc.name)) kv("签名", doc.signature, "sig");
  kv("类型", doc.typeLabel || "—");
  if (doc.valueText) kv(doc.kind === "unit" ? "说明" : "值/状态", doc.valueText + (doc.stateLabel ? " · " + doc.stateLabel : ""), "value");
  else if (doc.stateLabel) kv("状态", doc.stateLabel, "value");
  kv("量纲", doc.dim || "—");
  kv("形状", doc.shape || "—");
  if (doc.defLocation && doc.defLocation !== "—") kv("定义位置", doc.defLocation, "def");
  if (doc.declaration) kv("预声明", "var " + doc.name + (doc.declaration.unit ? " @" + doc.declaration.unit : "") + " · " + (doc.declaration.defLocation || ""));
  if (doc.ambiguity && doc.ambiguity.message) {
    const amb = el("div", "r2-sym-ambiguity", doc.ambiguity.message);
    amb.setAttribute("role", "note");
    card.appendChild(amb);
  }
  if (!opts.compact) {
    const shown = new Set();
    for (const n of (doc.notes || [])) {
      if (!n || shown.has(n)) continue;
      if (doc.ambiguity && n === doc.ambiguity.message) continue;
      if (doc.comment && n === doc.comment) continue;
      shown.add(n);
      card.appendChild(el("div", "r2-sym-note", n));
    }
  }
  if (doc.rewrite && typeof opts.onRewrite === "function") {
    const b = el("button", "btn r2-rewrite-btn", doc.rewrite.label || "改写为显式乘法");
    b.type = "button";
    b.dataset.action = "rewrite-unit";
    b.title = "一键把该处单位读取改写为对同名变量的显式引用(只改这一处;核心对 2 m 的读法不变)";
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); opts.onRewrite(doc.rewrite); });
    card.appendChild(b);
  }
  if (doc.defCellId && typeof opts.onJump === "function") {
    const b = el("button", "mini-btn r2-jump-btn", "跳到定义");
    b.type = "button";
    b.dataset.action = "jump-def";
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); opts.onJump(doc); });
    card.appendChild(b);
  }
  host.appendChild(card);
  return card;
}

function renderTableColumnInfo(host, col) {
  const box = el("div", "r2-table-col-info");
  box.dataset.colKey = col.key || "";
  box.dataset.isDomain = col.isDomain ? "1" : "0";
  box.appendChild(el("div", "det-sub", col.isDomain ? "表格定义域(首行)" : "表格列(第 " + col.index + " 列)"));
  const kv = (k, v) => { if (v) box.appendChild(el("div", "det-kv", k + ": " + v)); };
  kv("列键", col.key || "(定义域)");
  kv("源码", col.source || col.rawLine);
  if (col.constraint) kv("约束", col.constraint);
  if (col.unit) kv("单位", col.unit);
  if (col.doc) kv("注释", col.doc);
  host.appendChild(box);
}

function buildR2LineDetails(host, cell, line) {
  const index = buildSymbolIndex(state.cells);
  const model = lineDetailModel(index, cell.id, line);
  if (!model) { host.appendChild(el("div", "det-note", "无行详情。")); return; }
  host.appendChild(el("div", "det-title", "当前行详情 · 第 " + model.line + " 行" + (model.lineCount > 1 ? " / 共 " + model.lineCount + " 行" : "")));
  if (model.isEmpty) { host.appendChild(el("div", "det-note", "本行为空行。")); return; }
  host.appendChild(el("pre", "det-line-src", model.rawLine));
  const onRewrite = (rw) => applyRewriteSpan(cell, rw);
  const onJump = (doc) => jumpToDef(doc);
  if (model.isCommentOnly) {
    const text = model.commentBinding
      ? "本行是注释,绑定到第 " + model.commentBinding.line + " 行的 " + (model.commentBinding.target || "定义") + "。"
      : "本行是注释(未紧邻定义,不绑定任何定义)。";
    host.appendChild(el("div", "det-note", text));
    return;
  }
  if (model.tableColumn) renderTableColumnInfo(host, model.tableColumn);
  const defs = model.symbols.filter((s) => s.isDefinition);
  const refs = model.symbols.filter((s) => !s.isDefinition);
  if (defs.length) {
    host.appendChild(el("div", "det-sub", "本行定义"));
    for (const e of defs) appendSymbolCard(host, e.doc, { full: true, onRewrite, onJump });
  }
  if (refs.length) {
    host.appendChild(el("div", "det-sub", "本行涉及的名称"));
    for (const e of refs) appendSymbolCard(host, e.doc, { compact: true, onRewrite, onJump });
  }
  if (!defs.length && !refs.length && !model.tableColumn) host.appendChild(el("div", "det-note", "本行没有可解析的定义、引用或注释。"));
  if (!defs.length && model.commentsAbove && model.commentsAbove.length) {
    const txt = model.commentsAbove.map((c) => c.text).filter(Boolean).join(" / ");
    if (txt) host.appendChild(el("div", "det-note", "上方注释: " + txt));
  }
  if (model.inlineComment && model.inlineComment.text && !defs.length) {
    host.appendChild(el("div", "det-note", "行尾注释: " + model.inlineComment.text));
  }
}

function buildLegacyDetails(box, cell) {
  const r = cell.result;
  box.appendChild(el("div", "det-title", "结果详情"));

  if (!r) {
    box.appendChild(el("div", "det-note", cell.stale ? "该行当前为旧值(前面存在错误或未重跑)。" : "尚无结果。"));
    return;
  }

  if (r.kind === "measure") {
    const eff = effectiveDisplay(cell);
    box.appendChild(el("div", "det-note", "误差为一阶传播(±1σ);显示修约仅影响展示,不改变底层值。"));
    // 来源与误差贡献
    const sources = Array.isArray(r.sources) ? r.sources : [];
    if (sources.length) {
      box.appendChild(el("div", "det-sub", "测量来源与误差贡献(" + (r.unit || eff.targetUnit || "显示单位") + "):"));
      const maxC = Math.max.apply(null, sources.map((s) => Math.abs(Number(s.contribution) || 0)).concat([0]));
      for (const s of sources) {
        const c = Number(s.contribution) || 0;
        const row = el("div", "src-row");
        row.appendChild(el("span", "src-id", String(s.id || "?")));
        const barWrap = el("span", "src-bar-wrap");
        const bar = el("span", "src-bar");
        bar.style.width = (maxC > 0 ? Math.min(100, Math.abs(c) / maxC * 100) : 0) + "%";
        bar.classList.add(c < 0 ? "neg" : "pos");
        barWrap.appendChild(bar);
        row.appendChild(barWrap);
        row.appendChild(el("span", "src-val", fmtMeasure(c, 0, "", { uncertaintyDigits: 3, notation: "plain" }).display));
        row.title = "贡献 ci = (∂f/∂Xi)·u(Xi)";
        box.appendChild(row);
      }
    } else {
      box.appendChild(el("div", "det-note", "无独立测量来源(确定值)。"));
    }
    // 单位换算
    const conv = el("div", "conv-box");
    conv.appendChild(el("div", "det-sub", "单位换算:"));
    const input = el("input", "conv-input");
    input.placeholder = "目标单位,如 mm^3";
    input.value = effectiveDisplay(cell).targetUnit;
    const go = el("button", "btn", "换算");
    const list = el("div", "conv-list");
    const doConvert = () => {
      const t = input.value.trim();
      if (!t) { toast("请输入目标单位"); return; }
      if (!r.unit) { toast("当前结果无单位,无法换算"); return; }
      kernelRequest("convert", { op: "convert", measure: { value: Number(r.value), uncertainty: Number(r.uncertainty) || 0, unit: String(r.unit) }, target: t })
        .then((res) => {
          let data = null;
          try { data = JSON.parse(res.response); } catch (e) { data = null; }
          if (data && data.ok === true && data.measure) {
            const f = fmtMeasure(Number(data.measure.value), Number(data.measure.uncertainty), String(data.measure.unit || t), { uncertaintyDigits: 4, notation: "plain" });
            const row = el("div", "conv-row", "= " + f.display);
            const cp = el("button", "mini-btn", "复制");
            const text = f.display;
            cp.addEventListener("click", () => copyText(text));
            row.appendChild(cp);
            list.textContent = "";
            list.appendChild(row);
          } else {
            const msg = (data && Array.isArray(data.errors) && data.errors[0] && data.errors[0].message) || (res && res.error) || "换算失败";
            const row = el("div", "conv-row err", msg);
            list.textContent = "";
            list.appendChild(row);
          }
        });
    };
    go.addEventListener("click", doConvert);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doConvert(); } });
    conv.appendChild(input);
    conv.appendChild(go);
    conv.appendChild(list);
    box.appendChild(conv);
    // 就地改值入口
    const edit = el("button", "btn", "就地修改中心值 / 误差 / 单位");
    edit.addEventListener("click", () => openMeasureEditor(cell));
    box.appendChild(edit);
  } else if (r.kind === "sequence") {
    const items = Array.isArray(r.items) ? r.items : [];
    box.appendChild(el("div", "det-note", "共 " + items.length + " 项;逐项类型与数值:"));
    const listWrap = el("div", "seq-list");
    items.slice(0, 200).forEach((it, i) => {
      const row = el("div", "seq-item");
      row.appendChild(el("span", "seq-idx", String(i + 1)));
      row.appendChild(el("span", "seq-val", resultCopyText(it)));
      listWrap.appendChild(row);
    });
    if (items.length > 200) listWrap.appendChild(el("div", "det-note", "… 其余 " + (items.length - 200) + " 项省略"));
    box.appendChild(listWrap);
  } else if (r.kind === "formula") {
    box.appendChild(el("div", "det-note", "公式定义只保存语法树,调用时才展开。"));
    const sig = String(r.signature || "");
    box.appendChild(el("div", "det-kv", "签名:" + sig));
    const formulas = collectFormulas(state.cells);
    const f = formulas.find((x) => sig.startsWith(x.name + "["));
    if (f) {
      const pRow = el("div", "det-kv", "形参:");
      f.params.forEach((p, i) => {
        const slot = el("span", "cm-slot" + (p.output ? " out" : ""), p.name + (p.output ? " ↦输出" : "") + (i < f.params.length - 1 ? ", " : ""));
        pRow.appendChild(slot);
      });
      box.appendChild(pRow);
      const defCell = state.cells.find((c) => c.id === f.cellId);
      if (defCell) {
        const jump = el("button", "btn", "跳到定义(第 " + (state.cells.indexOf(defCell) + 1) + " 行)");
        jump.addEventListener("click", () => focusCell(defCell, 0));
        box.appendChild(jump);
      }
    }
  } else if (r.kind === "int") {
    box.appendChild(el("div", "det-note", "有符号 64 位整数,十进制字符串传输防止精度丢失。"));
    box.appendChild(el("div", "det-kv", "底层值:" + String(r.value)));
  } else if (r.kind === "real") {
    box.appendChild(el("div", "det-note", "双精度浮点实数;显示修约不改变底层值。"));
    box.appendChild(el("div", "det-kv", "底层值:" + String(r.value)));
  } else {
    box.appendChild(el("div", "det-kv", "原始响应:" + truncate(JSON.stringify(r), 200)));
  }
}

/* ---------- 测量值就地编辑 ---------- */

function openMeasureEditor(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs || !cell.result || cell.result.kind !== "measure") return;
  const r = cell.result;
  const eff = effectiveDisplay(cell);
  const data = measureDisplayData(cell, r, eff);
  objs.editorHost.textContent = "";
  const box = el("div", "measure-editor");
  box.appendChild(el("div", "det-title", "就地修改测量值(预览不改已提交状态)"));

  const mkField = (label, value, ph) => {
    const wrap = el("label", "me-field");
    wrap.appendChild(el("span", "me-label", label));
    const input = el("input", "me-input");
    input.type = "text";
    input.value = value;
    input.placeholder = ph || "";
    wrap.appendChild(input);
    box.appendChild(wrap);
    return input;
  };
  const centerInput = mkField("中心值", String(data.value));
  const sigmaInput = mkField("误差 ±", (Number(data.uncertainty) || 0) > 0 ? String(data.uncertainty) : "", "留空表示 0");
  const unitInput = mkField("单位", data.unit || "", "如 g/cm^3;留空为无量纲");

  const preview = el("div", "me-preview", "");
  box.appendChild(preview);
  const updatePreview = () => {
    const c = Number(centerInput.value);
    const u = sigmaInput.value.trim() === "" ? 0 : Number(sigmaInput.value);
    const unit = unitInput.value.trim();
    if (!isFinite(c) || !isFinite(u) || u < 0) {
      preview.textContent = "预览:数值无效";
      preview.classList.add("bad");
      return;
    }
    preview.classList.remove("bad");
    // 单位变更时尝试换算预览
    if (unit && normalizeUnit(unit) !== normalizeUnit(data.unit)) {
      preview.textContent = "预览:(" + c + (u > 0 ? " ± " + u : "") + ") " + unit + "(确认后由内核按新字面量重算)";
    } else {
      const f = fmtMeasure(c, u, unit || data.unit, eff);
      preview.textContent = "预览:" + f.display;
    }
  };
  centerInput.addEventListener("input", updatePreview);
  sigmaInput.addEventListener("input", updatePreview);
  unitInput.addEventListener("input", updatePreview);
  updatePreview();

  const actions = el("div", "me-actions");
  const ok = el("button", "btn primary", "确认替换字面量");
  const cancel = el("button", "btn", "取消");
  ok.addEventListener("click", () => {
    const cRaw = centerInput.value.trim();
    const uRaw = sigmaInput.value.trim();
    const uRawClean = uRaw === "" ? "" : uRaw;
    const unitRaw = unitInput.value.trim();
    const c = Number(cRaw), u = uRawClean === "" ? 0 : Number(uRawClean);
    if (!isFinite(c) || !isFinite(u) || u < 0) { toast("数值无效:中心值需为数字,误差需为非负数字"); return; }
    if (unitRaw && /[+\-]/.test(unitRaw) && !/^[a-zA-Z\u4e00-\u9fff]/.test(unitRaw)) { toast("单位格式看起来不对"); return; }
    // 同时尝试匹配“内核原值字面量”与“换算显示字面量”,避免目标单位换算后定位失败
    const rep = replaceMeasureLiteral(
      cell.source,
      [
        { center: Number(r.value), sigma: Number(r.uncertainty) || 0, unit: String(r.unit || "") },
        { center: data.value, sigma: Number(data.uncertainty) || 0, unit: data.unit || "" },
      ],
      { center: cRaw, sigma: uRawClean, unit: unitRaw }
    );
    if (!rep) { toast("未在源码中找到对应的测量字面量,请直接编辑源码"); return; }
    cell.source = rep.source;
    const ta = objs.source;
    ta.value = rep.source;
    autoResize(ta);
    closeEditor();
    scheduleRun(true);
    scheduleDraft();
    toast("已替换字面量,正在重算");
  });
  cancel.addEventListener("click", closeEditor);
  actions.appendChild(ok);
  actions.appendChild(cancel);
  box.appendChild(actions);
  objs.editorHost.appendChild(box);

  function closeEditor() {
    objs.editorHost.textContent = "";
  }
}

/* 在源码中定位测量字面量并替换;olds 为候选旧值数组;返回 {source} 或 null */
function replaceMeasureLiteral(source, olds, neu) {
  const NUM = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?`;
  const UNIT = String.raw`[ \t]+[A-Za-z_\u4e00-\u9fff][^\s#,()\[\]]*(?:[ \t]*[\^*/][ \t]*[A-Za-z_\u4e00-\u9fff][^\s#,()\[\]]*)*`;
  const re = new RegExp(
    "(-?" + NUM + ")((?:[ \\t]*(?:±|\\+/-)[ \\t]*" + NUM + "))?(" + UNIT + ")?",
    "g"
  );
  let best = null;
  let m;
  while ((m = re.exec(source)) !== null) {
    const center = parseFloat(m[1]);
    const sigma = m[2] ? parseFloat(m[2].replace(/^[ \t]*(?:±|\+\/-)[ \t]*/, "")) : 0;
    const unit = (m[3] || "").trim();
    let score = 0;
    for (const old of olds) {
      if (!old) continue;
      let s = 0;
      if (isFinite(center) && isFinite(old.center) && Math.abs(center - old.center) <= 1e-9 * Math.max(1, Math.abs(old.center))) s += 4;
      if (isFinite(sigma) && isFinite(old.sigma) && Math.abs(sigma - old.sigma) <= 1e-9 * Math.max(1, Math.abs(old.sigma))) s += 2;
      if (unit && old.unit && normalizeUnit(unit) === normalizeUnit(old.unit)) s += 3;
      if (!unit && !old.unit) s += 1;
      if (s > score) score = s;
    }
    if (score >= 4 && (!best || score > best.score)) best = { index: m.index, length: m[0].length, score: score, pmStyle: m[2] && m[2].indexOf("+/-") >= 0 ? "+/-" : "±" };
  }
  if (!best) return null;
  const pm = best.pmStyle === "+/-" ? "+/-" : "±";
  let literal = neu.center;
  if (neu.sigma !== "") literal += " " + pm + " " + neu.sigma;
  if (neu.unit) literal += " " + neu.unit;
  return { source: source.slice(0, best.index) + literal + source.slice(best.index + best.length) };
}

/* ---------- 单元格显示设置 popover(行内覆盖) ---------- */

function openCellDisplayPopover(anchor, cell) {
  const d = cell.display || {};
  const node = el("div", "pop");
  node.appendChild(el("div", "pop-title", "本行显示设置(覆盖项目设置)"));
  const mkSelect = (label, options, current) => {
    const wrap = el("label", "pop-row");
    wrap.appendChild(el("span", "pop-label", label));
    const sel = document.createElement("select");
    for (const o of options) {
      const opt = document.createElement("option");
      opt.value = o.v;
      opt.textContent = o.t;
      sel.appendChild(opt);
    }
    sel.value = current === undefined ? "" : String(current);
    wrap.appendChild(sel);
    node.appendChild(wrap);
    return sel;
  };
  const digitsSel = mkSelect("误差有效位数", [{ v: "", t: "默认" }, { v: "1", t: "1 位" }, { v: "2", t: "2 位" }, { v: "3", t: "3 位" }], d.uncertaintyDigits);
  const notationSel = mkSelect("记数法", [{ v: "", t: "默认" }, { v: "auto", t: "自动" }, { v: "plain", t: "普通" }, { v: "sci", t: "科学" }], d.notation);
  const viewSel = mkSelect("视图", [{ v: "", t: "默认" }, { v: "compact", t: "紧凑" }, { v: "expanded", t: "展开" }], d.view);
  const unitRow = el("label", "pop-row");
  unitRow.appendChild(el("span", "pop-label", "目标单位"));
  const unitInput = el("input", "pop-input");
  unitInput.placeholder = "默认";
  unitInput.value = d.unit || "";
  unitRow.appendChild(unitInput);
  node.appendChild(unitRow);

  const apply = el("button", "btn primary", "应用");
  const clear = el("button", "btn", "清除行内设置");
  apply.addEventListener("click", () => {
    const nd = {};
    if (digitsSel.value !== "") nd.uncertaintyDigits = parseInt(digitsSel.value, 10);
    if (notationSel.value !== "") nd.notation = notationSel.value;
    if (viewSel.value !== "") nd.view = viewSel.value;
    if (unitInput.value.trim() !== "") nd.unit = unitInput.value.trim();
    cell.display = Object.keys(nd).length ? nd : undefined;
    updateAllResults();
    scheduleDraft();
    commitCurrent({});
    closeMenus();
  });
  clear.addEventListener("click", () => {
    cell.display = undefined;
    updateAllResults();
    scheduleDraft();
    commitCurrent({});
    closeMenus();
  });
  const rowBtn = el("div", "pop-actions");
  rowBtn.appendChild(apply);
  rowBtn.appendChild(clear);
  node.appendChild(rowBtn);
  openMenu(anchor, node);
}

/* ================= 菜单系统 ================= */

function openMenu(anchor, node) {
  let layer = $("menuLayer");
  if (!layer) {
    layer = el("div", "menu hidden");
    layer.id = "menuLayer";
    document.body.appendChild(layer);
  }
  layer.textContent = "";
  layer.appendChild(node);
  layer.classList.remove("hidden");
  const rect = anchor.getBoundingClientRect();
  layer.style.top = rect.bottom + 6 + "px";
  layer.style.left = Math.min(rect.left, window.innerWidth - Math.max(240, layer.offsetWidth) - 8) + "px";
  const first = layer.querySelector("input, select, button");
  if (first) first.focus();
}

function closeMenus() {
  const layer = $("menuLayer");
  if (layer) layer.classList.add("hidden");
}

function menuEscapeGuard(e) {
  if (e.key === "Escape") closeMenus();
}

function openTaskMenu(anchor) {
  const node = el("div", "menu-inner");
  const item = (label, fn, cls) => {
    const b = el("button", "menu-item" + (cls ? " " + cls : ""), label);
    b.addEventListener("click", () => { closeMenus(); fn(); });
    node.appendChild(b);
    return b;
  };
  const sep = () => node.appendChild(el("div", "menu-sep"));
  item("新建空白任务", newTask);
  item("重命名", () => { const t = $("taskTitle"); if (t) startTitleEdit(t); });
  item("复制为新实验", async () => {
    if (!state.storeAvailable || !state.taskId) { toast("存储未接入,无法复制"); return; }
    if (state.lastRunOk !== false) saveDraftNow();
    const newId = await storeCallAsync("duplicateTask", state.taskId);
    if (typeof newId === "string" && newId) { toast("已创建副本"); await openTask(newId); }
    else toast("复制失败" + (state.lastStoreError ? ":" + state.lastStoreError : ""));
  });
  sep();
  // 最近任务列表
  const list = (state.storeAvailable && storeCall("listTasks")) || [];
  if (list.length) {
    node.appendChild(el("div", "menu-note", "最近任务"));
    for (const t of list.slice(0, 10)) {
      const label = (t.id === state.taskId ? "● " : "○ ") + truncate(t.title || t.id, 22) + (t.revision !== undefined ? " · rev " + t.revision : "") + (t.savedAt ? " · " + fmtClock(t.savedAt) : "");
      const b = item(label, () => {
        if (t.id === state.taskId) return;
        if (state.storeAvailable && state.taskId) saveDraftNow();
        openTask(t.id);
      });
      if (t.id === state.taskId) b.classList.add("current");
    }
    // 历史修订
    if (state.taskId) {
      const revs = storeCall("revisions", state.taskId) || [];
      if (revs.length) {
        sep();
        node.appendChild(el("div", "menu-note", "历史修订(恢复将产生新修订)"));
        for (const rv of revs.slice(0, 8)) {
          item("rev " + rv.revision + (rv.savedAt ? " · " + fmtClock(rv.savedAt) : ""), async () => {
            const r = await storeCallAsync("restoreRevision", state.taskId, rv.revision);
            if (r && r.ok) { toast("已恢复 rev " + rv.revision); await openTask(state.taskId); }
            else toast("恢复失败");
          });
        }
      }
    }
  }
  sep();
  item("导入 .cmeasure…", pickImportFile);
  item("导出 .cmeasure", exportTask);
  item("复制整页 LaTeX", copyPageLatex);
  sep();
  const about = el("div", "menu-note");
  about.id = "menuAbout";
  about.textContent = "内核:" + state.kernel.mode + (state.kernel.version ? " · " + state.kernel.version : "");
  node.appendChild(about);
  openMenu(anchor, node);
}

function openDisplayMenu(anchor) {
  const node = el("div", "menu-inner");
  node.appendChild(el("div", "menu-note", "个人默认值(项目设置与行内设置可覆盖;优先级:行内 > 项目 > 个人)"));
  const mkRadios = (label, name, options, current, onChange) => {
    const wrap = el("div", "menu-row");
    wrap.appendChild(el("span", "menu-label", label));
    const group = el("span", "radio-group");
    for (const o of options) {
      const lab = el("label", "radio");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = name;
      input.value = o.v;
      input.checked = String(current) === String(o.v);
      input.addEventListener("change", () => { if (input.checked) onChange(o.v); });
      lab.appendChild(input);
      lab.appendChild(document.createTextNode(o.t));
      group.appendChild(lab);
    }
    wrap.appendChild(group);
    node.appendChild(wrap);
  };
  mkRadios("误差位数", "cm-digits", [{ v: 1, t: "1" }, { v: 2, t: "2" }, { v: 3, t: "3" }], state.personal.uncertaintyDigits, (v) => {
    state.personal.uncertaintyDigits = clampInt(v, 1, 3, 2);
    savePersonal();
    updateAllResults(); // 只改显示,不重算
  });
  mkRadios("记数法", "cm-notation", [{ v: "auto", t: "自动" }, { v: "plain", t: "普通" }, { v: "sci", t: "科学" }], state.personal.notation, (v) => {
    state.personal.notation = v;
    savePersonal();
    updateAllResults();
  });
  mkRadios("视图", "cm-view", [{ v: "compact", t: "紧凑" }, { v: "expanded", t: "展开" }], state.personal.view, (v) => {
    state.personal.view = v;
    savePersonal();
    updateAllResults();
  });
  const unitRow = el("div", "menu-row");
  unitRow.appendChild(el("span", "menu-label", "目标单位"));
  const unitInput = el("input", "menu-input");
  unitInput.placeholder = "留空=内核单位";
  unitInput.value = state.personal.targetUnit || "";
  unitInput.addEventListener("change", () => {
    state.personal.targetUnit = unitInput.value.trim();
    savePersonal();
    updateAllResults();
  });
  unitRow.appendChild(unitInput);
  node.appendChild(unitRow);
  const projRow = el("div", "pop-actions");
  const asProject = el("button", "btn", "设为本项目设置");
  asProject.addEventListener("click", () => {
    // 保留表格/散点设置(R2-D),只覆盖显示默认值
    const prev = state.projectSettings || {};
    state.projectSettings = Object.assign({}, prev, {
      uncertaintyDigits: state.personal.uncertaintyDigits,
      notation: state.personal.notation,
      targetUnit: state.personal.targetUnit || "",
      view: state.personal.view,
    });
    updateAllResults();
    commitCurrent({});
    closeMenus();
    toast("已写入项目设置");
  });
  const clearProject = el("button", "btn", "清除本项目设置");
  clearProject.addEventListener("click", () => {
    // 清除显示默认值,但不丢表格/散点设置(R2-D)
    const prev = state.projectSettings || {};
    const kept = {};
    if (prev.tableUI !== undefined) kept.tableUI = prev.tableUI;
    if (prev.scatterUI !== undefined) kept.scatterUI = prev.scatterUI;
    state.projectSettings = kept;
    updateAllResults();
    commitCurrent({});
    closeMenus();
    toast("已清除项目设置");
  });
  projRow.appendChild(asProject);
  projRow.appendChild(clearProject);
  node.appendChild(projRow);
  openMenu(anchor, node);
  document.addEventListener("keydown", menuEscapeGuard, { once: true });
}

/* ================= 横幅 ================= */

function showBanner(id, node) {
  const area = $("bannerArea");
  if (!area) return;
  let b = area.querySelector('[data-banner="' + id + '"]');
  if (!b) {
    b = el("div", "banner");
    b.setAttribute("data-banner", id);
    const holder = el("div", "banner-body");
    const close = el("button", "banner-close", "✕");
    close.title = "关闭";
    close.addEventListener("click", () => { b.remove(); });
    b.appendChild(holder);
    b.appendChild(close);
    area.appendChild(b);
  }
  const holder = b.querySelector(".banner-body");
  holder.textContent = "";
  holder.appendChild(node);
}

function hideBanner(id) {
  const area = $("bannerArea");
  if (!area) return;
  const b = area.querySelector('[data-banner="' + id + '"]');
  if (b) b.remove();
}

/* ================= R2-E 上下文补全 / 同名单位歧义 / F1 / Ctrl+D / 收起全部 ================= */

function getCompletionContext(cell, ta, caret) {
  if (!cell || !ta) return null;
  // 注意:不在这里回写 cell.source —— onSourceInput 已同步;且 Node DOM 桩测试会用假 textarea
  // 调用 onSourceInput(真实 objs.source 的 value 桩为空),回写会把源码清空。
  let idx;
  try { idx = buildSymbolIndex(state.cells); } catch (e) { return null; }
  return completeAt(idx, cell.id, caret);
}

function updateCellAmbiguity(cell, index) {
  const objs = state.cellEls.get(cell.id);
  if (!objs || !objs.ambiguity) return;
  const box = objs.ambiguity;
  box.textContent = "";
  let amb = [];
  try { amb = analyzeUnitAmbiguities(index || buildSymbolIndex(state.cells), cell.id); } catch (e) { amb = []; }
  if (!amb.length) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  for (const a of amb) {
    const row = el("div", "unit-ambiguity-note");
    row.setAttribute("role", "note");
    row.setAttribute("data-ambiguous-unit", a.unitName);
    row.setAttribute("data-ambiguous-start", String(a.start));
    row.setAttribute("data-ambiguous-line", String(a.line || ""));
    row.appendChild(el("span", "unit-ambiguity-text", "同名提示:" + a.message));
    if (a.rewrite) {
      const b = el("button", "mini-btn unit-rewrite-btn", a.rewrite.label);
      b.type = "button";
      b.dataset.rewriteStart = String(a.rewrite.start);
      b.dataset.rewriteText = a.rewrite.newExpr || a.rewrite.text;
      b.setAttribute("aria-label", "将第 " + a.line + " 行第 " + a.col + " 列的单位 " + a.unitName + " 改写为变量 " + a.variableName + "(" + a.rewrite.label + ")");
      b.title = "一键改写为 " + a.rewrite.newExpr + ":显式引用同名变量 " + a.variableName + ";核心仍按 R2 规则把 2 m 读作单位";
      b.addEventListener("mousedown", (ev) => ev.preventDefault());
      b.addEventListener("click", (ev) => { ev.preventDefault(); applyAmbiguityRewrite(cell, a); });
      row.appendChild(b);
    }
    box.appendChild(row);
  }
}

/* 通用:按 rewrite span 改写当前 cell 源码(只改这一处)并触发重算 */
function applyRewriteSpan(cell, rewrite) {
  if (!cell || !rewrite) return false;
  const objs = state.cellEls.get(cell.id);
  if (!objs) return false;
  const src = cell.source;
  if (rewrite.start < 0 || rewrite.end > src.length || rewrite.start >= rewrite.end) return false;
  const newSrc = src.slice(0, rewrite.start) + rewrite.text + src.slice(rewrite.end);
  cell.source = newSrc;
  objs.source.value = newSrc;
  const pos = rewrite.start + rewrite.text.length;
  objs.source.focus();
  try { objs.source.setSelectionRange(pos, pos); } catch (e) { /* 忽略 */ }
  autoResize(objs.source);
  state.lastCaret = { cellId: cell.id, start: pos, end: pos, line: lineAtOffset(maskSource(newSrc), pos) };
  if (state.f1) closeF1Popup({ restoreFocus: false });
  onSourceInput(cell, objs.source);
  return true;
}

function applyAmbiguityRewrite(cell, amb) {
  if (!amb || !amb.rewrite) return;
  const ok = applyRewriteSpan(cell, amb.rewrite);
  if (ok) toast("已改写为 " + (amb.rewrite.newExpr || amb.rewrite.text) + "(引用变量 " + amb.variableName + "),正在重算");
  else toast("源码已变化,请重新查看同名提示");
}

function jumpToDef(doc) {
  if (!doc || !doc.defCellId) return;
  const c = state.cells.find((x) => x.id === doc.defCellId);
  if (!c) return;
  const objs = state.cellEls.get(c.id);
  if (!objs) return;
  if (state.f1) closeF1Popup({ restoreFocus: false });
  const off = typeof doc.defStart === "number" && doc.defStart >= 0 ? Math.min(doc.defStart, objs.source.value.length) : 0;
  focusCell(c, off);
  state.lastCaret = { cellId: c.id, start: off, end: off, line: lineAtOffset(maskSource(objs.source.value), off) };
}

/* ---------- F1 符号说明(非模态;不抢焦点;Esc 保留原光标) ---------- */

function ensureSymbolPopup() {
  let popup = $("symbolPopup");
  if (!popup) {
    popup = el("div", "symbol-popup hidden");
    popup.id = "symbolPopup";
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-modal", "false");
    popup.setAttribute("aria-label", "符号说明");
    popup.tabIndex = -1;
    document.body.appendChild(popup);
  }
  return popup;
}

function snapshotTextOrigin() {
  const a = document.activeElement;
  if (a && a.classList && a.classList.contains("cell-source")) {
    return { cellId: a.getAttribute("data-cell-id"), start: a.selectionStart, end: a.selectionEnd };
  }
  return null;
}

function restoreFocusTo(cell, origin) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const ta = objs.source;
  ta.focus();
  if (origin) {
    try {
      const s = Math.max(0, Math.min(ta.value.length, origin.start));
      const e = Math.max(s, Math.min(ta.value.length, origin.end));
      ta.setSelectionRange(s, e);
    } catch (e) { /* 忽略 */ }
  }
  state.lastCaret = { cellId: cell.id, start: ta.selectionStart, end: ta.selectionEnd, line: lineAtOffset(maskSource(ta.value), ta.selectionStart) };
  state.lastFocusedCell = cell.id;
}

/* 鼠标悬停目标(实时用 elementFromPoint 校验,滚动/离开后不会陈旧) */
function hoverTargetAtPointer() {
  if (!state.lastPointer) return null;
  const { x, y } = state.lastPointer;
  let elAt = null;
  try { elAt = document.elementFromPoint(x, y); } catch (e) { elAt = null; }
  if (!elAt || !elAt.classList || !elAt.classList.contains("cell-source")) return null;
  const cellId = elAt.getAttribute("data-cell-id");
  if (!cellId || !state.cells.some((c) => c.id === cellId)) return null;
  const off = offsetAtPoint(elAt, x, y);
  if (off === null || off === undefined) return null;
  let id = identifierAt(elAt.value, off, { endInclusive: false });
  if (!id && off > 0) id = identifierAt(elAt.value, off - 1, { endInclusive: false });
  if (!id) return null;
  // 注释里的词不是语义标识符:悬停不把注释文字当符号(F1 可用文本光标查看代码标识符)
  const hMask = maskSource(elAt.value);
  const hLine = hMask.lines[lineAtOffset(hMask, id.start) - 1];
  if (hLine && hLine.commentStart >= 0 && id.start >= hLine.commentStart) return null;
  return { cellId, offset: id.start, occurrence: id };
}

function caretTargetAtActive() {
  const ta = document.activeElement;
  if (!ta || !ta.classList || !ta.classList.contains("cell-source")) return null;
  const cellId = ta.getAttribute("data-cell-id");
  if (!cellId || !state.cells.some((c) => c.id === cellId)) return null;
  const id = identifierAt(ta.value, ta.selectionStart, { endInclusive: true });
  if (!id) return null;
  const cMask = maskSource(ta.value);
  const cLine = cMask.lines[lineAtOffset(cMask, id.start) - 1];
  if (cLine && cLine.commentStart >= 0 && id.start >= cLine.commentStart) return null;
  return { cellId, offset: id.start, occurrence: id };
}

function f1Target() {
  // 鼠标悬停目标优先于文本光标目标(R2 §3)
  const h = hoverTargetAtPointer();
  if (h) return Object.assign({ from: "hover" }, h);
  const c = caretTargetAtActive();
  if (c) return Object.assign({ from: "caret" }, c);
  return null;
}

function positionFloating(node, px, py) {
  const w = node.offsetWidth || 360;
  const h = node.offsetHeight || 220;
  let left = px + 14;
  let top = py + 16;
  if (left + w > window.innerWidth - 8) left = Math.max(8, px - w - 14);
  if (left < 8) left = 8;
  if (top + h > window.innerHeight - 8) top = Math.max(8, py - h - 12);
  node.style.left = left + "px";
  node.style.top = top + "px";
}

function openF1Popup(doc, target, idx) {
  const popup = ensureSymbolPopup();
  const origin = snapshotTextOrigin();
  state.f1 = { doc, cellId: target.cellId, offset: target.offset, from: target.from, origin };
  popup.textContent = "";
  popup.setAttribute("data-symbol", doc.name || "");
  popup.setAttribute("data-symbol-kind", doc.kind || "");
  popup.setAttribute("data-value-state", doc.valueState || "");
  popup.setAttribute("data-unit", doc.unit || "");
  popup.setAttribute("data-shape", doc.shape || "");
  popup.setAttribute("data-dim", doc.dim || "");
  popup.setAttribute("data-def-line", doc.defLine ? String(doc.defLine) : "");
  popup.setAttribute("data-def-cell-id", doc.defCellId || "");
  popup.setAttribute("data-source", target.from || "caret");
  popup.setAttribute("data-cell-id", target.cellId || "");
  popup.setAttribute("aria-label", "符号说明:" + (doc.name || ""));
  const cell = state.cells.find((c) => c.id === target.cellId);
  const onRewrite = (rw) => {
    if (!cell) return;
    const ok = applyRewriteSpan(cell, rw);
    if (ok) toast("已改写为 " + (rw.newExpr || rw.text) + ",正在重算");
  };
  appendSymbolCard(popup, doc, { popup: true, full: true, onRewrite, onJump: (d) => jumpToDef(d) });
  const foot = el("div", "sym-popup-foot");
  foot.appendChild(el("span", "sym-popup-hint", "F1 打开 · Esc 关闭并保留原光标"));
  const closeBtn = el("button", "mini-btn sym-close", "关闭");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "关闭符号说明");
  closeBtn.addEventListener("mousedown", (ev) => ev.preventDefault());
  closeBtn.addEventListener("click", (ev) => { ev.preventDefault(); closeF1Popup({ restoreFocus: true }); });
  foot.appendChild(closeBtn);
  popup.appendChild(foot);
  popup.classList.remove("hidden");
  void idx;
  let px = window.innerWidth / 2;
  let py = 80;
  if (target.from === "hover" && state.lastPointer) { px = state.lastPointer.x; py = state.lastPointer.y; }
  else {
    const a = document.activeElement;
    if (a && a.classList && a.classList.contains("cell-source")) {
      try { const pt = pointForOffset(a, target.offset); px = pt.x; py = pt.y; } catch (e) { /* 保留默认 */ }
    }
  }
  positionFloating(popup, px, py);
}

function showF1FromTarget(target) {
  let idx;
  try { idx = buildSymbolIndex(state.cells); } catch (e) { return false; }
  const doc = resolveAt(idx, { cellId: target.cellId, offset: target.offset, occurrence: target.occurrence });
  if (!doc) return false;
  openF1Popup(doc, target, idx);
  return true;
}

function closeF1Popup(opts) {
  opts = opts || {};
  const popup = $("symbolPopup");
  const was = state.f1;
  const active = document.activeElement;
  const activeInside = !!(popup && active && popup.contains(active));
  state.f1 = null;
  if (popup) { popup.classList.add("hidden"); popup.textContent = ""; }
  if (!was) return;
  if (opts.restoreFocus && activeInside) {
    const targetId = was.origin && was.origin.cellId ? was.origin.cellId : was.cellId;
    const c = state.cells.find((x) => x.id === targetId);
    if (c) restoreFocusTo(c, was.origin || null);
  }
}

/* ---------- 一键收起全部详情(含 F1 / Ctrl+D 面板 / 旧展开;不动计算行/图表/草稿/undo) ---------- */

function collapseAllDetails() {
  const active = document.activeElement;
  let restore = null;
  if (state.f1) {
    const popup = $("symbolPopup");
    if (popup && popup.contains(active) && state.f1.origin) restore = state.f1.origin;
    closeF1Popup({ restoreFocus: false });
  }
  let closed = 0;
  for (const c of state.cells) {
    if (!c.detailsOpen) continue;
    const objs = state.cellEls.get(c.id);
    if (objs && objs.details.contains(active)) {
      const org = state.detailOrigins.get(c.id);
      restore = { cellId: c.id, start: org ? org.start : objs.source.selectionStart, end: org ? org.end : objs.source.selectionEnd };
    }
    c.detailsOpen = false;
    c.detailsLine = null;
    if (objs) {
      objs.details.classList.add("hidden");
      updateDetailsToggleButtons(c);
    }
    closed++;
  }
  if (restore) {
    const c = state.cells.find((x) => x.id === restore.cellId);
    if (c) restoreFocusTo(c, restore);
  }
  if (closed > 0) toast("已收起全部详情");
}

/* ---------- Ctrl+D 当前行详情 ---------- */

function ctrlDTarget() {
  const a = document.activeElement;
  if (!a) return null;
  if (a.classList && a.classList.contains("cell-source")) {
    const id = a.getAttribute("data-cell-id");
    const cell = state.cells.find((x) => x.id === id);
    if (!cell || !state.cellEls.has(id)) return null;
    return { cellId: id, line: lineAtOffset(maskSource(a.value), a.selectionStart), from: "textarea" };
  }
  if (!a.closest) return null;
  const sec = a.closest("section.cell[data-cell-id]");
  if (!sec) return null;
  const id = sec.getAttribute("data-cell-id");
  const cell = state.cells.find((x) => x.id === id);
  if (!cell || !state.cellEls.has(id)) return null;
  // 仅工作区内的有效目标:详情面板 / 结果区 / 表图控件 / 编辑入口 / 歧义提示
  if (!a.closest(".cell-details, .cell-result, .cell-actions, .cell-editor-host, .cell-ambiguity, .r2-host, .measure-editor")) return null;
  let line = cell.detailsOpen && cell.detailsLine ? cell.detailsLine : null;
  if (!line && state.lastCaret && state.lastCaret.cellId === id) line = state.lastCaret.line;
  if (!line) line = effectiveDetailsLine(cell);
  return { cellId: id, line, from: "workspace" };
}

function openDetailsForCtrlD(cellId, line) {
  const cell = state.cells.find((x) => x.id === cellId);
  const objs = cell ? state.cellEls.get(cellId) : null;
  if (!cell || !objs) return;
  const a = document.activeElement;
  let origin;
  if (a && a.classList && a.classList.contains("cell-source")) origin = { start: a.selectionStart, end: a.selectionEnd };
  else if (state.lastCaret && state.lastCaret.cellId === cellId) origin = { start: state.lastCaret.start, end: state.lastCaret.end };
  else origin = { start: objs.source.selectionStart, end: objs.source.selectionEnd };
  const inThisDetails = !!(a && a.closest && a.closest(".cell-details") && a.closest(".cell-details").getAttribute("data-cell-id") === cellId);
  if (!inThisDetails || !state.detailOrigins.has(cellId)) state.detailOrigins.set(cellId, origin);
  const nLines = maskSource(cell.source).lines.length;
  const targetLine = Math.max(1, Math.min(nLines, Math.floor(Number(line) || 1)));
  if (cell.detailsOpen && cell.detailsLine === targetLine) {
    // 已打开 → 聚焦该面板(不重建、不收起)
    try { objs.details.focus({ preventScroll: true }); } catch (e) { try { objs.details.focus(); } catch (e2) { /* 忽略 */ } }
    try { objs.details.scrollIntoView({ block: "nearest" }); } catch (e3) { /* 忽略 */ }
    return;
  }
  openCellDetails(cell, { line: targetLine, focus: true, origin: state.detailOrigins.get(cellId) });
}

function onPointerMove(ev) {
  state.lastPointer = { x: ev.clientX, y: ev.clientY };
}

function onDocMouseDown(ev) {
  if (!state.f1) return;
  const popup = $("symbolPopup");
  if (popup && popup.contains(ev.target)) return;
  closeF1Popup({ restoreFocus: false });
}

/* Esc:只关当前最上层弹层/详情;Ctrl+D/F1 打开的来源行焦点与光标保留 */
function handleEscapeKey(e) {
  const menu = $("menuLayer");
  if (menu && !menu.classList.contains("hidden")) { closeMenus(); return; }
  if (state.f1) { e.preventDefault(); closeF1Popup({ restoreFocus: true }); return; }
  const active = document.activeElement;
  if (active && active.closest) {
    const detailsEl = active.closest(".cell-details");
    if (detailsEl) {
      const sec = detailsEl.closest("section.cell[data-cell-id]");
      const c = sec ? state.cells.find((x) => x.id === sec.getAttribute("data-cell-id")) : null;
      if (c) { e.preventDefault(); closeCellDetails(c, { restoreFocus: true }); }
      return;
    }
  }
  if (active && active.classList && active.classList.contains("cell-source")) {
    const id = active.getAttribute("data-cell-id");
    const c = state.cells.find((x) => x.id === id);
    if (c && c.detailsOpen) { e.preventDefault(); closeCellDetails(c, { restoreFocus: false }); }
    return;
  }
  if (active && active.closest) {
    const sec = active.closest("section.cell[data-cell-id]");
    if (sec) {
      const c = state.cells.find((x) => x.id === sec.getAttribute("data-cell-id"));
      if (c && c.detailsOpen) { e.preventDefault(); closeCellDetails(c, { restoreFocus: true }); }
    }
  }
}

/* ================= 全局键盘 ================= */

function globalKeydown(e) {
  const tag = (e.target && e.target.tagName) || "";
  const inField = tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";
  // 输入法组合期间不拦截任何快捷键/确认键
  if (e.isComposing || e.keyCode === 229 || (e.target && e.target.dataset && e.target.dataset.composing === "1")) return;
  // 补全弹层刚刚消费了 Esc(只关补全,不再关详情/F1)
  if (e.__cmCompletionClosed) return;
  // F1:光标在标识符内 / 鼠标悬停标识符 → 符号说明;preventDefault 防浏览器帮助
  if (e.key === "F1") {
    const target = f1Target();
    if (!target) return; // 无目标:不拦截浏览器默认帮助
    e.preventDefault();
    try { showF1FromTarget(target); } catch (err) { /* 防御性:不影响页面 */ }
    return;
  }
  // Ctrl+D:仅工作区内有有效目标时拦截浏览器收藏快捷键;否则完全不处理
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "d" || e.key === "D")) {
    const t = ctrlDTarget();
    if (!t) return;
    e.preventDefault();
    openDetailsForCtrlD(t.cellId, t.line);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
    if (!inField) { e.preventDefault(); undo(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y" || (e.shiftKey && (e.key === "z" || e.key === "Z")))) {
    if (!inField) { e.preventDefault(); redo(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
    e.preventDefault();
    saveDraftNow();
    toast("已保存草稿");
    return;
  }
  if (e.key === "Escape") { handleEscapeKey(e); return; }
}

/* ================= 启动 ================= */

async function boot() {
  buildShell();
  loadPersonal();
  state.runTimer = debounce(() => performRun(false), RUN_DEBOUNCE_MS);
  state.cells = [makeCell("")];
  // 先启动内核并等它就绪(或短暂降级),让首屏出现输入行时内核状态已确定;
  // 避免首屏短暂停留在 kernel.mode="boot" 造成“输入行已出现但内核未就绪”的竞态。
  const kernelP = bootKernel();
  await Promise.race([kernelP, new Promise((r) => setTimeout(r, 2500))]);
  renderCells();
  if (state.cells.length === 1 && state.cells[0].source === "") focusCell(state.cells[0], 0);
  const storeLoaded = await tryLoadStore();
  if (storeLoaded) {
    state.store = storeLoaded;
    state.storeAvailable = true;
  } else {
    state.storeAvailable = false;
    setSaveStatus("off");
  }
  if (state.storeAvailable) {
    let lastId = null;
    try { lastId = localStorage.getItem(LAST_KEY); } catch (e) { lastId = null; }
    if (lastId) {
      const loaded = await storeCallAsync("loadTask", lastId);
      if (loaded && loaded.doc) await openTask(lastId);
    }
  }
  if (!state.pendingView && state.cells.length === 1 && state.cells[0].source === "") {
    focusCell(state.cells[0], 0); // 打开即聚焦输入行
  }
  await kernelP;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}

/* 仅供自动化冒烟测试驱动内部逻辑;浏览器中不使用,无副作用 */
export const __test = {
  state,
  makeCell,
  renderCells,
  updateAllResults,
  performRun,
  onSourceInput,
  handleRunResponse,
  buildDoc,
  effectiveDisplay,
  fmtMeasure,
  commitCurrent,
  saveDraftNow,
  undo,
  redo,
  shouldContinue,
  replaceMeasureLiteral,
  openTask,
  newTask,
  resultCopyText,
  collapseAllDetails,
  openDetailsForCtrlD,
  toggleDetails,
  applyAmbiguityRewrite,
  applyRewriteSpan,
  updateCellAmbiguity,
  updateAllResults,
  f1Target,
  hoverTargetAtPointer,
  closeF1Popup,
  resetInteractionState,
};
