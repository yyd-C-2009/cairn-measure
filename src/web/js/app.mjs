import { displayMath } from "./display-math.mjs";
/*
 * Cairn Measure 0.1 · 本地计算页主逻辑(app.mjs)
 * ----------------------------------------------
 * 职责(需求 §01/§06/§07,CONTRACT §5/§6):
 *  - 行模型:稳定 id 的 cell(可编辑源码 + 只读结果 + 可折叠详情);
 *  - 运行:每次变更把整页 cells 组装 {"op":"run","language":"0.1","cells":[…]},
 *          经 Worker 调真实 window.CairnMeasure;Worker 不可用时退回主线程直调;
 *          仅此两条路径,内核缺失时显示错误横幅(不再有 mock 内核);
 *  - 持久化:消费 src/web/js/store.mjs(CONTRACT §6);store 缺失时逐方法存在性降级,
 *            跳过持久化,页面功能不受影响;
 *  - 显示定制:误差 1–3 位有效数字、普通/科学记数、目标单位、紧凑/展开;
 *            修约纯前端,绝不触发重算(共享原语见 shared/format.mjs)。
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
} from "./analysis.mjs";
import {
  renderTable,
  normalizeTableUISettings,
  normalizeTableUI,
  buildTableLatexRequest,
} from "./table-view.mjs";
import {
  renderScatter,
  normalizeScatterUISettings,
  normalizeScatterUI,
} from "./charts.mjs";
// R2.1 标签 / 引用 / 图注:纯逻辑与 DOM 渲染统一由 refs 提供(app 不重复实现引用规则)。
import * as R from "./refs.mjs";
import { clampInt, fmtReal, fmtMeasure } from "./shared/format.mjs";
import { normalizeUnit } from "./shared/units.mjs";
import { copyText, downloadText, safeFilename } from "./shared/io.mjs";
import { el } from "./shared/dom.mjs";
import {
  CATALOG_ITEMS,
  CATALOG_CATEGORIES,
  CATALOG_DIAGNOSTICS,
  CATALOG_OK,
  CATALOG_VERSION,
  catalogItemById,
  catalogCategoryLabel,
  catalogItemsByCategory,
  searchCatalog,
  catalogSummary,
} from "./catalog.mjs";
import {
  DOC_MODEL_VERSION,
  upgradeDocModel,
  patchScatterSource,
  patchTableColumnSource,
  addTableColumnSource,
  deleteTableColumnSource,
  patchTableDomainSource,
  addTableRowSource,
  deleteTableRowSource,
  tableColumnRange,
  findFitCellLabel,
} from "./r22-model.mjs";
import * as R31 from "./r31-data.mjs";
import { openImportDialog } from "./r31-ui.mjs";

/* ================= 小工具 ================= */

const $ = (id) => document.getElementById(id);

function debounce(fn, ms) {
  let t = null;
  const w = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  w.cancel = () => clearTimeout(t);
  return w;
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

const STORE_URL = "./store.mjs?v=r5-store2";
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
  // ---- R2.1 标签 / 引用 / 图注 / 连续曲线会话态 ----
  projectLabels: [],       // [{id,name,target:{cellId,kind,layerId?},origin:"expr"|"editor"}]
  projectCaptions: {},     // {cellId: "表注/图注文本,可含 ref[\"名\"]"}
  refBindings: {},         // {"caption:<cellId>"/"src:<cellId>": [{name,labelId}]}
  refOrigin: null,         // 点击引用前 {blockKey, cellId, scrollY, index}
  curveZoom: {},           // chartCellId → [lo, hi](轴单位;仅 zoom 细化请求用)
  // ---- R3.1 数据导入/掩码会话态 ----
  importForceDataset: "",  // 从“替换数据”菜单进入时强制数据集名
  maskHistory: [],         // 掩码撤销栈 [{chartId, chartSource, maskId, maskSource, created}]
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

/* 依次尝试:Worker 内真实内核 → 主线程真实内核;都没有则返回 "none"(不加载 mock) */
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
  return "none";
}

function applyKernelMode(mode) {
  state.kernel.mode = mode;
  if (mode === "none") {
    showBanner("kernel", el("div", "banner-err", "内核不可用:未找到 window.CairnMeasure。请先运行 node scripts/build-kernel.mjs,并通过 HTTP 服务托管 src/web/ 目录(不要直接用 file:// 打开)。"));
  }
  const about = $("menuAbout");
  if (about) about.textContent = "内核:" + mode + (state.kernel.version ? " · " + state.kernel.version : "");
}

function bootKernel() {
  state.kernel.ready = ensureKernel().then(applyKernelMode);
  return state.kernel.ready;
}

function rebuildWorkerAsync() {
  return bootKernel();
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
  if (state.kernel.mode === "direct") {
    const k = window.CairnMeasure;
    if (!k) return { ok: false, error: "kernel-missing" };
    const fn = op === "latex" ? k.latexCells : op === "convert" ? k.convertMeasure : op === "format" ? k.formatSource : k.runCells;
    if (typeof fn !== "function") return { ok: false, error: "kernel api 缺失:" + op };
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

/* ================= R2.2 列表赋值布局 / 焦点域格式化 ================= */

/** 仅用于界面布局分类:合法列表赋值行隐藏重复行内结果;真正格式化由内核 token/AST 完成。 */
function isListAssignmentSource(source) {
  const raw = String(source == null ? "" : source);
  // 去掉行注释(保留字符串内的 #),再匹配顶层 `name = {…}`。
  let noComment = "";
  let inStr = false, esc = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      noComment += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "\"") inStr = false;
    } else if (ch === "\"") {
      inStr = true;
      noComment += ch;
    } else if (ch === "#") {
      while (i < raw.length && raw[i] !== "\n") i++;
      if (i < raw.length) noComment += "\n";
    } else {
      noComment += ch;
    }
  }
  const s = noComment.trim();
  if (!s.endsWith("}")) return false;
  const m = /^([A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*)\s*=\s*\{/.exec(s);
  if (!m) return false;
  // 通过括号配对确认首尾是同一个列表字面量(不按逗号切分)。
  let depth = 0, str = false, escd = false;
  for (let i = m[1].length; i < s.length; i++) {
    const ch = s[i];
    if (str) {
      if (escd) escd = false;
      else if (ch === "\\") escd = true;
      else if (ch === "\"") str = false;
    } else if (ch === "\"") str = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i === s.length - 1;
    }
  }
  return false;
}

function cellFocusDomainContains(root, node) {
  if (!root || !node) return false;
  if (root.contains(node)) return true;
  const pop = $("completionPopup");
  return !!(pop && (pop === node || pop.contains(node)));
}

async function commitFormattedSource(beforeSnapshot) {
  // 格式化是一次纯源码提交:保留格式化前快照,一次撤销即可恢复原文。
  state.dirty = false;
  if (state.storeAvailable) {
    if (!state.taskId) await createTaskIfNeeded();
    if (state.taskId) {
      setSaveStatus("saving");
      const doc = buildDoc();
      const r = await storeCallAsync("commitRevision", state.taskId, state.revision, doc);
      if (r && r.ok) {
        pushUndo(beforeSnapshot);
        state.lastCommitted = doc;
        state.revision = (r.revision !== undefined) ? r.revision : state.revision;
        setSaveStatus("saved");
        autoTitle();
        return { ok: true };
      }
      if (r && r.conflict) {
        setSaveStatus("error", "保存冲突");
        showConflictBanner(r);
        return { ok: false };
      }
    }
  }
  pushUndo(beforeSnapshot);
  state.lastCommitted = buildDoc();
  return { ok: true };
}

async function formatCellIfEligible(cell) {
  if (!cell) return { changed: false };
  if (cell._formatPromise) return cell._formatPromise;
  const objs = state.cellEls.get(cell.id);
  if (objs && objs.source && objs.source.dataset.composing === "1") return { changed: false };
  if (!isListAssignmentSource(cell.source)) return { changed: false };
  const oldSource = cell.source;
  const run = (async () => {
    let res;
    try {
      res = await kernelRequest("format", { op: "format", language: "0.1", source: oldSource });
    } catch (e) { return { changed: false }; }
    if (!res || !res.ok || typeof res.response !== "string") return { changed: false };
    let data = null;
    try { data = JSON.parse(res.response); } catch (e) { data = null; }
    if (!data || data.ok !== true || data.changed !== true) return { changed: false };
    const formatted = String(data.source == null ? "" : data.source);
    if (!formatted || formatted === oldSource) return { changed: false };
    // 异步等待期间用户又编辑或进入 IME:绝不覆盖。
    if (cell.source !== oldSource) return { changed: false };
    const nowObjs = state.cellEls.get(cell.id);
    if (nowObjs && nowObjs.source && nowObjs.source.dataset.composing === "1") return { changed: false };
    const before = docSnapshot();
    cell.source = formatted;
    try { syncSourceRefs(cell); } catch (e) { /* 忽略 */ }
    if (nowObjs && nowObjs.source) {
      nowObjs.source.value = formatted;
      autoResize(nowObjs.source);
    }
    if (nowObjs) nowObjs.root.classList.toggle("is-list-assignment", isListAssignmentSource(formatted));
    await commitFormattedSource(before);
    scheduleRun(false);
    scheduleDraft();
    return { changed: true };
  })();
  cell._formatPromise = run;
  try { return await run; } finally { cell._formatPromise = null; }
}

async function formatActiveCellBeforeLeave() {
  let cell = null;
  const active = document.activeElement;
  if (active && active.classList && active.classList.contains("cell-source")) {
    cell = state.cells.find((c) => c.id === active.getAttribute("data-cell-id"));
  }
  if (!cell && state.lastFocusedCell) cell = state.cells.find((c) => c.id === state.lastFocusedCell);
  if (!cell) return;
  const objs = state.cellEls.get(cell.id);
  if (objs && objs.source && objs.source.dataset.composing === "1") return;
  await formatCellIfEligible(cell);
}

/** R2.2 唯一执行命令按活动单元 ID 分发;核心整页重放保证计算/表格/图形/求解同入口。 */
function resolveActiveCellForCommand() {
  const a = document.activeElement;
  if (a && a.classList && a.classList.contains("cell-source")) {
    const id = a.getAttribute("data-cell-id");
    const c = state.cells.find((x) => x.id === id);
    if (c) return c;
  }
  if (a && a.closest) {
    const sec = a.closest("section.cell[data-cell-id]");
    if (sec) {
      const id = sec.getAttribute("data-cell-id");
      const c = state.cells.find((x) => x.id === id);
      if (c) return c;
    }
  }
  if (state.lastFocusedCell) {
    const c = state.cells.find((x) => x.id === state.lastFocusedCell);
    if (c) return c;
  }
  return null;
}

function syncCellEditorValue(cell) {
  if (!cell) return;
  const objs = state.cellEls.get(cell.id);
  if (objs && objs.source && typeof objs.source.value === "string" && objs.source.value !== cell.source) {
    cell.source = objs.source.value;
    try { syncSourceRefs(cell); } catch (e) { /* 忽略 */ }
  }
}

/** 顶栏运行按钮、Ctrl/Cmd+Enter 与各编辑入口共用的唯一执行命令。 */
function executeCellById(cellId) {
  let cell = cellId ? state.cells.find((c) => c.id === cellId) : null;
  if (!cell) cell = resolveActiveCellForCommand();
  if (cell) syncCellEditorValue(cell);
  state.lastExecutedCellId = cell ? cell.id : null;
  state.runTimer.cancel();
  performRun(true);
  return cell ? cell.id : null;
}

function executeActiveCell() {
  return executeCellById(null);
}

function currentRunPayload() {
  const payload = {
    op: "run",
    language: "0.1",
    // R2.1:预览/导出的采样预算(仅追加字段;旧内核忽略)。容忍度收紧、上限 4096 避免平滑曲线触顶。
    sampling: { tolerance: 0.000001, maxSamples: 4096 },
    cells: state.cells
      .filter((c) => c.source.trim() !== "")
      .map((c) => ({ id: c.id, source: c.source })),
  };
  // R2.1:标签清单(仅 target.cellId 仍存在的;层标签带 layerId)
  try {
    const live = new Set(state.cells.map((c) => c.id));
    const labels = [];
    for (const l of (state.projectLabels || [])) {
      if (!l || !l.target || !live.has(l.target.cellId)) continue;
      // 只发送「编辑器绑定」标签(origin 非 expr)。表达式标签由内核从源文重新发现并报告,
      // 若把 expr 条目也当清单发送,源中已删的 label[...] 会被当作编辑器清单继续注册而永不消失。
      if ((l.origin || "") === "expr") continue;
      const item = { name: String(l.name || ""), cell: String(l.target.cellId), kind: String(l.target.kind || "result") };
      if (l.target.layerId) item.layerId = String(l.target.layerId);
      labels.push(item);
    }
    if (labels.length) payload.labels = labels;
  } catch (e) { /* 标签清单异常不影响运行 */ }
  // R2.1:图形 UI 图层 → overlays。仅曲线可用的模式(formula / plot / curve)发送;
  // manual/table 模式由 C 标为 paused,不发(避免内核在不可连续图上报错/追加图层)。
  try {
    const overlays = {};
    const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
    for (const cell of state.cells) {
      if (cell.source.trim() === "") continue;
      const ui = sui[cell.id];
      if (!ui || !Array.isArray(ui.layers) || !ui.layers.length) continue;
      const mode = ui.mode || "formula";
      if (mode === "manual" || mode === "table") continue;
      if (!isChartCell(cell)) continue;
      const layers = [];
      for (const l of ui.layers) {
        if (!l || !l.id) continue;
        layers.push({
          id: String(l.id),
          name: String(l.name == null ? (l.expr || l.id) : l.name),
          expr: String(l.expr == null ? "" : l.expr),
          color: String(l.color || ""),
          style: String(l.style || ""),
          hidden: !!l.hidden,
        });
      }
      if (layers.length) overlays[cell.id] = layers;
    }
    if (Object.keys(overlays).length) payload.overlays = overlays;
  } catch (e) { /* overlays 构建失败不影响运行 */ }
  // R2.1:缩放细化窗口(轴单位);清理已删除单元格/非法范围
  try {
    const live = new Set(state.cells.map((c) => c.id));
    const cz = {};
    for (const id of Object.keys(state.curveZoom || {})) {
      if (!live.has(id)) { delete state.curveZoom[id]; continue; }
      const r = state.curveZoom[id];
      if (Array.isArray(r) && r.length === 2 && isFinite(Number(r[0])) && isFinite(Number(r[1])) && Number(r[0]) < Number(r[1])) {
        cz[id] = [Number(r[0]), Number(r[1])];
      }
    }
    if (Object.keys(cz).length) payload.curveZoom = cz;
  } catch (e) { /* curveZoom 构建失败不影响运行 */ }
  // R3.1:文档 settings.datasets → 请求 datasets(CSV/TSV 原文 + 列映射)
  try {
    const ds = R31.buildDatasetsPayload(state.projectSettings || {});
    if (ds) payload.datasets = ds;
  } catch (e) { /* datasets 构建失败不影响旧运行 */ }
  return payload;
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
    else if (hadOld) {
      // R2.2:拟合单元报错(样本不足/秩亏/非有限)时不保留误导性旧曲线;
      // 普通单元仍保留旧值并显式标注“旧值”。
      const wasFit = !!(c.result && (c.result.fit || c.result.chartKind === "fit")) ||
        /^\s*fit\s*\[/.test(String(c._executedSource || ""));
      if (wasFit && c.errors.length > 0) { c.result = null; c.stale = false; }
      else c.stale = true;
      c._executedSource = undefined;
    }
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
  // R2.1:成功运行后按内核报告的标签表对账表达式标签(编辑器/manifest 标签保持不动)。
  let refsChanged = false;
  if (ok && Array.isArray(data.labels)) {
    try { refsChanged = reconcileExprLabels(data.labels, payload); } catch (e) { refsChanged = false; }
  }
  updateAllResults();
  if (refsChanged) scheduleDraft();
  if (ok && explicit) {
    const opts = state.commitOpts || {};
    state.commitOpts = null;
    commitCurrent(opts);
  }
}

/* ================= 持久化(store.mjs 存在性降级) ================= */

async function tryLoadStore(retry = false) {
  try {
    const { store } = await import(retry ? STORE_URL + "&retry=" + Date.now() : STORE_URL);
    if (!store || typeof store.importCmeasure !== "function") throw Error("缺少 importCmeasure 接口");
    return store;
  } catch (error) {
    state.lastStoreError = String(error.message || error);
    console.warn("存储模块加载失败", error);
    return null;
  }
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
  const doc = {
    cells: state.cells
      .filter((c) => c.source.trim() !== "")
      .map((c) => {
        const o = { id: c.id, source: c.source };
        if (c.display && Object.keys(c.display).length) o.display = Object.assign({}, c.display);
        return o;
      }),
    settings: cleanSettings(state.projectSettings),
  };
  // R2.1:标签/图注/引用绑定只在非空时写入(旧文件/旧任务不出现空字段);深拷贝避免快照别名。
  try {
    const labels = cloneJson(state.projectLabels || []) || [];
    if (labels.length) doc.labels = labels;
    const captions = cloneJson(state.projectCaptions || {}) || {};
    if (Object.keys(captions).length) doc.captions = captions;
    const rb = cloneJson(state.refBindings || {}) || {};
    if (Object.keys(rb).length) doc.refBindings = rb;
  } catch (e) { /* 引用字段序列化异常不阻塞旧字段 */ }
  doc.view = captureView();
  return doc;
}

function cleanSettings(s) {
  const out = {};
  out.docModelVersion = DOC_MODEL_VERSION;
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
  // R3.1:数据集(CSV/TSV 原文 + 列名/单位映射)随文档保存,重载/导出/模板换数据一致
  if (s.datasets !== undefined) {
    const ds = R31.normalizeDatasetsSettings(s.datasets);
    if (Object.keys(ds).length) out.datasets = ds;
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
  const docNow = buildDoc();
  const d = { cells: docNow.cells, view: captureView(), savedAt: Date.now() };
  // R2.1:草稿也保存标签/图注/绑定(store 不认识时会忽略额外字段;旧草稿无这些字段照常恢复)
  if (docNow.labels) d.labels = docNow.labels;
  if (docNow.captions) d.captions = docNow.captions;
  if (docNow.refBindings) d.refBindings = docNow.refBindings;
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
  else { box.classList.add("off"); text.textContent = "存储加载失败（导入时重试）"; }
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
  // R2.1:引用回跳/高亮是会话态;切换任务或撤销重做时清掉
  state.refOrigin = null;
  try { showRefBack(false); clearRefHighlights(); } catch (e) { /* 启动早期 DOM 可能未就绪 */ }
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
  await formatActiveCellBeforeLeave();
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
  doc = upgradeDocModel(doc || {});
  const cellsIn = Array.isArray(doc.cells) ? doc.cells : [];
  state.cells = []; // 先清空:makeCell 的 id 去重基于当前 cells,保留文档原 id
  state.cells = cellsIn
    .filter((c) => c && typeof c.source === "string")
    .map((c) => makeCell(c.source, c.id, c.display));
  if (!state.cells.length) state.cells = [makeCell("")];
  state.projectSettings = Object.assign({}, doc.settings || {});
// R2.1:标签/图注/引用绑定经 refs 防御性规范化;curveZoom 仅会话态,重开/切任务清空。
  applyRefsFromDoc(doc);
  // 绑定对齐:失效的显式 labelId 保留(不被同名新标签接管);null 占位按名升级为显式 id。
  try { reconcileAllRefBindings(); } catch (e) { /* 忽略 */ }
  state.curveZoom = {};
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
    applyDocData({
      cells: draft.cells,
      view: draft.view || null,
      labels: draft.labels,
      captions: draft.captions,
      refBindings: draft.refBindings,
    }, { run: true, explicit: false });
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

async function newTask() {
  await formatActiveCellBeforeLeave();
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
  state.projectLabels = [];
  state.projectCaptions = {};
  state.refBindings = {};
  state.curveZoom = {};
  state.refOrigin = null;
  state.maskHistory = [];
  state.importForceDataset = "";
  try { closeLabelsManager(); } catch (e) { /* 忽略 */ }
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
    labels: cloneJson(state.projectLabels || []) || [],
    captions: cloneJson(state.projectCaptions || {}) || {},
    refBindings: cloneJson(state.refBindings || {}) || {},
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
  snap = snap || {};
  state.cells = []; // 先清空:保证快照内 cell id 原样复用(撤销后 id 不漂移)
  state.cells = (snap.cells || []).map((c) => makeCell(c.source, c.id, c.display));
  state.projectSettings = Object.assign({}, snap.settings || {});
  applyRefsFromDoc(snap);
  try { reconcileAllRefBindings(); } catch (e) { /* 忽略 */ }
  state.curveZoom = {};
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

async function exportTask() {
  if (!state.storeAvailable || !state.taskId) { toast("存储未接入,无法导出"); return; }
  const text = await storeCallAsync("exportTask", state.taskId);
  if (typeof text !== "string" || !text) { toast("导出失败" + (state.lastStoreError ? ":" + state.lastStoreError : "")); return; }
  const fname = safeFilename(state.title, { fallback: "task" }) + ".cmeasure";
  try { downloadText(fname, text, "application/json"); }
  catch (e) { toast("下载失败:" + String((e && e.message) || e)); return; }
  toast("已导出 " + fname);
}

function pickImportFile() {
  const input = $("importFile");
  if (!input) return;
  input.value = "";
  input.click();
}

/* ================= R3.1 CSV/TSV 数据导入与模板换数据 ================= */

function pickDataImportFile() {
  const input = $("importDataFile");
  if (!input) { toast("缺少数据文件选择器"); return; }
  input.value = "";
  input.click();
}

function safeLabelName(name) {
  let s = String(name || "data").trim();
  s = s.replace(/[^A-Za-z0-9_\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF-]/g, "-");
  if (!s) s = "data";
  return s.slice(0, 24) + "-chart";
}

function insertCellsAfterLastNonEmpty(newCells) {
  if (!newCells.length) return;
  // 保留末尾空白输入行,把新单元格插到它前面
  let at = state.cells.length;
  while (at > 0 && (!state.cells[at - 1] || state.cells[at - 1].source.trim() === "")) at -= 1;
  state.cells.splice(at, 0, ...newCells);
}

function currentDatasetNames() {
  try {
    return Object.keys(R31.normalizeDatasetsSettings(state.projectSettings && state.projectSettings.datasets));
  } catch (e) { return []; }
}

async function onImportDataFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  let text = "";
  try { text = await file.text(); } catch (e) { toast("数据文件读取失败"); return; }
  const force = state.importForceDataset || "";
  state.importForceDataset = "";
  const existingNames = currentDatasetNames();
  try {
    await openImportDialog({
      kernelRequest,
      text,
      fileName: file.name || "data.csv",
      existingNames,
      datasets: R31.normalizeDatasetsSettings(state.projectSettings && state.projectSettings.datasets),
      forceName: force,
      toast,
      onConfirm: (payload) => confirmDataImport(payload),
    });
  } catch (e) {
    toast("导入对话框失败:" + String((e && e.message) || e));
  }
}

async function confirmDataImport(payload) {
  const name = String(payload && payload.name || "").trim();
  if (!name) return { ok: false, error: "数据集名称不能为空" };
  const spec = payload.spec;
  const preview = payload.preview;
  const mapping = Array.isArray(payload.mapping) ? payload.mapping : [];
  const isReplace = !!payload.isReplace;
  const cur = state.projectSettings || (state.projectSettings = {});
  const datasets = R31.normalizeDatasetsSettings(cur.datasets);
  const snap = docSnapshot();
  datasets[name] = R31.normalizeDatasetsSettings({ [name]: spec })[name];
  cur.datasets = datasets;
  const added = [];
  if (!isReplace) {
    const dsVar = R31.nextVarName(state.cells, "ds_" + name);
    const dsCell = makeCell(dsVar + " = dataset[" + JSON.stringify(name) + "]");
    added.push(dsCell);
    if (payload.createChart && preview && Array.isArray(preview.columns)) {
      const cols = [];
      for (let i = 0; i < preview.columns.length; i++) {
        const m = mapping[i];
        if (!m || m.include === false) continue;
        const pc = preview.columns[i] || {};
        const isNum = pc.kind === "number" || pc.kind === "mixed";
        const isErrCol = !!m.errorOf;
        if (isNum && !isErrCol) cols.push({ name: String(m.name || pc.name || "").trim(), sourceName: pc.name });
      }
      if (cols.length >= 2) {
        const chartVar = R31.nextVarName(state.cells.concat(added), "chart_" + name);
        const chartSrc = chartVar + " = scatter[" + dsVar + ", " +
          JSON.stringify(cols[0].name) + ", " + JSON.stringify(cols[1].name) + "]";
        added.push(makeCell(chartSrc));
      }
    }
    if (added.length) insertCellsAfterLastNonEmpty(added);
  }
  pushUndo(snap);
  renderCells();
  updateAllResults();
  scheduleRun(true);
  scheduleDraft();
  toast(isReplace ? ("已替换数据集 " + name + " 并自动重算") : ("已创建数据集 " + name));
  return { ok: true };
}

/* ================= R3.1 掩码表达式生成 / 同步 / 撤销 ================= */

function applyMaskRequest(chartCell, req) {
  if (!chartCell) return { ok: false, error: "缺少图表单元格" };
  const target = R31.resolveMaskTarget(state.cells, chartCell);
  if (!target.ok) {
    toast(target.reason || "无法解析图表的数据表来源");
    return { ok: false, error: target.reason };
  }
  const condRes = R31.maskConditionFromRequest(req);
  if (!condRes.ok) {
    toast(condRes.error || "无法生成掩码条件");
    return { ok: false, error: condRes.error };
  }
  const cond = condRes.cond;
  const mode = req.mode === "exclude" ? "exclude" : "keep";
  const maskCell = target.maskCell;
  const chartIdx = state.cells.indexOf(chartCell);
  if (maskCell && target.maskInfo) {
    const info = target.maskInfo;
    if (info.mode === mode) {
      const newCond = mode === "exclude"
        ? "(" + info.condition + ") or (" + cond + ")"
        : cond;
      const patched = R31.patchMaskSource(maskCell.source, newCond, mode);
      if (!patched.ok) { toast(patched.error || "掩码源码改写失败"); return patched; }
      if (!patched.changed) return { ok: true, changed: false };
      state.maskHistory.push({
        chartId: chartCell.id,
        chartSource: chartCell.source,
        maskId: maskCell.id,
        maskSource: maskCell.source,
        created: false,
      });
      if (state.maskHistory.length > 50) state.maskHistory.shift();
      applyCellSourceEdit(maskCell, patched.source);
      toast("已更新可编辑掩码表达式:" + maskCell.id);
      return { ok: true, changed: true };
    }
    // 模式不同:链式新建 mask[上游掩码变量, 条件, 模式]
  }
  const newVar = R31.nextMaskVarName(state.cells);
  const baseVar = target.selectionVar;
  const maskSource = R31.makeMaskSource(newVar, baseVar, cond, mode);
  const newCell = makeCell(maskSource);
  const iter = target.iterVar || "n";
  const oldChartSource = chartCell.source;
  const patchedChart = R31.patchChartTableVar(oldChartSource, target.pair, newVar);
  if (!patchedChart.ok) {
    toast(patchedChart.error || "改写图表源码失败");
    return patchedChart;
  }
  const snap = docSnapshot();
  pushUndo(snap);
  const insertAt = chartIdx >= 0 ? chartIdx : state.cells.length;
  state.cells.splice(insertAt, 0, newCell);
  chartCell.source = patchedChart.source;
  try { syncSourceRefs(chartCell); } catch (e) { /* 忽略 */ }
  state.maskHistory.push({
    chartId: chartCell.id,
    chartSource: oldChartSource,
    maskId: newCell.id,
    maskSource: null,
    created: true,
  });
  if (state.maskHistory.length > 50) state.maskHistory.shift();
  renderCells();
  updateAllResults();
  scheduleRun(true);
  scheduleDraft();
  toast("已生成可编辑掩码表达式:" + newCell.id);
  return { ok: true, changed: true, maskCellId: newCell.id };
}

function undoMaskForChart(chartCell) {
  const chartId = chartCell && chartCell.id;
  let idx = -1;
  for (let i = state.maskHistory.length - 1; i >= 0; i--) {
    if (state.maskHistory[i] && state.maskHistory[i].chartId === chartId) { idx = i; break; }
  }
  if (idx < 0) { toast("没有可撤销的掩码"); return false; }
  const h = state.maskHistory[idx];
  const snap = docSnapshot();
  pushUndo(snap);
  state.maskHistory.splice(idx, 1);
  const chartNow = state.cells.find((c) => c.id === chartId) || chartCell;
  if (h.created) {
    const mi = state.cells.findIndex((c) => c.id === h.maskId);
    if (mi >= 0) state.cells.splice(mi, 1);
    if (chartNow) chartNow.source = h.chartSource;
  } else {
    const mc = state.cells.find((c) => c.id === h.maskId);
    if (mc && typeof h.maskSource === "string") mc.source = h.maskSource;
    if (chartNow) chartNow.source = h.chartSource;
  }
  if (chartNow) { try { syncSourceRefs(chartNow); } catch (e) { /* 忽略 */ } }
  renderCells();
  updateAllResults();
  scheduleRun(true);
  scheduleDraft();
  toast("已撤销掩码");
  return true;
}

async function onImportFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  let text = "";
  try { text = await file.text(); } catch (e) { toast("文件读取失败"); return; }
  if (!state.storeAvailable) {
    const store = await tryLoadStore(true);
    if (!store) { toast("存储模块加载失败，请按 Ctrl+F5 刷新：" + state.lastStoreError); return; }
    state.store = store;
    state.storeAvailable = true;
  }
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
    if (entry && typeof entry.latex === "string" && entry.latex) { copyText(entry.latex, toast); return; }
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
    copyText(head + "\n" + body, toast);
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
  // R2.1:单元格删除后仅清会话态缩放窗口;标签/图注/refBindings 一律保留(标签变 orphan、引用变失效,可重绑)
  if (state.curveZoom) delete state.curveZoom[id];
  if (state.refOrigin && state.refOrigin.cellId === id) { state.refOrigin = null; try { showRefBack(false); } catch (e) { /* 忽略 */ } }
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
  syncSourceRefs(cell);
  let anchor = cell;
  if (parts.length > 1) {
    for (let k = 1; k < parts.length; k++) {
      anchor = insertCellAfter(anchor, parts[k] + (k === parts.length - 1 ? after : ""));
      syncSourceRefs(anchor);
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

  // R2.2 顶栏运行按钮与 Ctrl/Cmd+Enter 同一唯一执行命令。
  const runBtn = el("button", "menu-btn primary", "运行");
  runBtn.id = "btnRun";
  runBtn.type = "button";
  runBtn.title = "运行当前活动单元(Ctrl+Enter / macOS Cmd+Enter);先提交当前编辑再执行一次";
  runBtn.addEventListener("click", () => executeActiveCell());
  bar.appendChild(runBtn);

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
  // R2.1:标签管理入口(全部标签/引用/失效重绑;孤立标签即使目标行已删也可在此处理)
  const labelsBtn = el("button", "menu-btn", "标签");
  labelsBtn.id = "btnLabels";
  labelsBtn.type = "button";
  labelsBtn.title = "标签管理:全部标签、引用与失效对象重绑";
  labelsBtn.addEventListener("click", openLabelsManager);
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
  actions.appendChild(labelsBtn);
  actions.appendChild(dispBtn);
  actions.appendChild(collapseBtn);
  bar.appendChild(actions);

  // R2.1:点击引用后出现的「返回来源」浮动按钮(仅 refOrigin 存在时显示)
  try { ensureRefBackButton(); } catch (e) { /* DOM 未就绪时懒创建 */ }

  const file = $("importFile");
  if (file) file.addEventListener("change", onImportFile);
  const dataFile = $("importDataFile");
  if (dataFile) dataFile.addEventListener("change", onImportDataFile);

  document.addEventListener("mousedown", (ev) => {
    const layer = $("menuLayer");
    if (layer && !layer.classList.contains("hidden") && !layer.contains(ev.target)) closeMenus();
  });
  document.addEventListener("mousemove", onPointerMove, { passive: true });
  document.addEventListener("mousedown", onDocMouseDown);
  document.addEventListener("keydown", globalKeydown);
  document.addEventListener("focusin", () => {
    const a = document.activeElement;
    if (!a) return;
    if (a.closest && a.closest("#contextbar")) return;
    let id = null;
    if (a.classList && a.classList.contains("cell-source")) id = a.getAttribute("data-cell-id");
    else if (a.closest) { const sec = a.closest("section.cell[data-cell-id]"); if (sec) id = sec.getAttribute("data-cell-id"); }
    if (id) state.lastFocusedCell = id;
    try { refreshContextBar(); } catch (e) { /* 忽略 */ }
  });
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
  bCopy.addEventListener("click", () => copyText(cell.source, toast));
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
  // R2.2:焦点真正离开“编辑器 + 补全弹层 + 本行工具”焦点域时才格式化列表赋值。
  // 监听挂在已组装的 root 上(renderCells 之前也能拿到真实节点)。
  root.addEventListener("focusout", (ev) => {
    if (cellFocusDomainContains(root, ev.relatedTarget)) return;
    setTimeout(() => {
      const a = document.activeElement;
      if (cellFocusDomainContains(root, a)) return;
      if (ta.dataset.composing === "1" || ev.isComposing) return;
      formatCellIfEligible(cell).catch(() => {});
    }, 0);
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
  // R2.2:焦点真正离开“编辑器 + 补全弹层 + 本行工具”焦点域时才格式化列表赋值。
  const rootForFocus = state.cellEls.get(cell.id) && state.cellEls.get(cell.id).root;
  if (rootForFocus) {
    rootForFocus.addEventListener("focusout", (ev) => {
      if (cellFocusDomainContains(rootForFocus, ev.relatedTarget)) return;
      setTimeout(() => {
        const a = document.activeElement;
        if (cellFocusDomainContains(rootForFocus, a)) return;
        if (ta.dataset.composing === "1" || ev.isComposing) return;
        formatCellIfEligible(cell).catch(() => {});
      }, 0);
    });
  }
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
    if (e.key === "Enter" && !e.shiftKey && (e.ctrlKey || e.metaKey)) {
      if (e.repeat) { e.preventDefault(); return; }
      e.preventDefault();
      e.stopPropagation();
      if (ta.dataset.composing === "1") return;
      syncCellEditorValue(cell);
      executeCellById(cell.id);
      return;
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
  const objsClass = state.cellEls.get(cell.id);
  if (objsClass) objsClass.root.classList.toggle("is-list-assignment", isListAssignmentSource(cell.source));
  // R2.1:按源码中全部 ref["…"] 出现顺序同步 refBindings["src:<id>"](保留同位置/同名绑定)。
  syncSourceRefs(cell);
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

// Results can change the source column width after the worker returns.
// Observe width only and batch measurements to avoid a layout per row.
const sourceWidths = new WeakMap();
const sourceResize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(entries => {
  const changed = [];
  for (const { target, contentRect } of entries) {
    if (!target.isConnected || sourceWidths.get(target) === contentRect.width) continue;
    sourceWidths.set(target, contentRect.width);
    if (contentRect.width > 0) changed.push(target);
  }
  for (const ta of changed) ta.style.height = "0px";
  const heights = changed.map(ta => ta.scrollHeight);
  changed.forEach((ta, i) => { ta.style.height = heights[i] + "px"; });
});

function autoResize(ta) {
  if (ta.classList.contains("cell-source") && !sourceWidths.has(ta)) sourceResize?.observe(ta);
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
  // R2.1:标签按钮(失效计数)与已打开的标签管理弹层随编号/失效状态刷新
  try { refreshLabelsButton(); } catch (e) { /* 忽略 */ }
  try { refreshLabelsManager(); } catch (e) { /* 忽略 */ }
  try { refreshContextBar(); } catch (e) { /* 忽略 */ }
}

function updateCellResult(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const box = objs.result;
  objs.root.classList.toggle("is-list-assignment", isListAssignmentSource(cell.source));
  box.textContent = "";
  box.classList.remove("is-stale", "has-solution");
  // R2.1:图注/表注输入框若正被编辑,重建结果区后恢复焦点与光标(运行响应/标签变化可能到达)。
  const activeBefore = document.activeElement;
  let captionFocus = null;
  if (activeBefore && activeBefore.classList && activeBefore.classList.contains("r2-caption-input") && box.contains(activeBefore)) {
    captionFocus = { cellId: activeBefore.getAttribute("data-cell-id"), start: activeBefore.selectionStart, end: activeBefore.selectionEnd };
  }
  // R2.1:纯注释/正文单元格(无代码)显示为正文;含 ref 的注释行显示可点击引用块。
  let prose = null;
  try { prose = commentProseInfo(cell); } catch (e) { prose = null; }
  const isProse = !!(prose && prose.pure);
  objs.root.classList.toggle("r2-prose-cell", isProse);
  box.classList.remove("r2-prose");
  delete box.dataset.prose;
  let proseRendered = false;
  if (isProse) {
    box.classList.add("r2-prose");
    box.dataset.prose = "1";
    try { renderCommentRefsBlock(box, cell, prose); proseRendered = true; } catch (e) { /* 引用块失败不阻塞正文 */ }
  }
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
    if (prose && !proseRendered) { try { renderCommentRefsBlock(box, cell, prose); } catch (e) { /* 忽略 */ } }
    restoreCaptionFocusIn(box, captionFocus);
    return;
  }

  let valueSpan = null;
  if (r.kind === "measure") {
    const data = measureDisplayData(cell, r, eff);
    const f = fmtMeasure(data.value, data.uncertainty, data.unit, eff);
    valueSpan = el("span", "result-text measure", f.display);
    valueSpan.title = "点击复制;双击展开详情" + (data.converted ? "(已换算到 " + data.unit + ")" : "");
    valueSpan.addEventListener("click", () => copyText(f.copy, toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
    if (data.convertNote) {
      const note = el("span", "conv-note", data.convertNote);
      box.appendChild(note);
    }
    actions.appendChild(mkBtn("✎", "就地修改中心值 / 误差 / 单位", () => openMeasureEditor(cell)));
  } else if (r.kind === "int") {
    valueSpan = el("span", "result-text int", String(r.value));
    valueSpan.title = "整数(防精度损失,十进制字符串)· 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "real") {
    valueSpan = el("span", "result-text real", fmtReal(Number(r.value), eff.notation));
    valueSpan.title = "实数 · 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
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
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "bool") {
    valueSpan = el("span", "result-text bool", r.value ? "true" : "false");
    valueSpan.title = "布尔值 · 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "missing") {
    valueSpan = el("span", "result-text missing", "_");
    valueSpan.title = "缺测(_):保留位置,不等于 0";
    valueSpan.addEventListener("click", () => copyText("_", toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "declaration") {
    const unitPart = r.unit ? " @ " + r.unit : "";
    valueSpan = el("span", "result-text declaration", "var " + String(r.name || "?") + unitPart + (r.assigned ? " · 已赋值" : " · 未赋值"));
    valueSpan.title = "预声明变量;未赋值不等于零(点击复制;双击展开详情)";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
    valueSpan.addEventListener("dblclick", () => toggleDetails(cell));
  } else if (r.kind === "iterator") {
    const n = Array.isArray(r.items) ? r.items.length : 0;
    valueSpan = el("span", "result-text iterator", String(r.variable || "?") + " in " + String(r.source || "?") + " · " + n + " 项");
    valueSpan.title = "迭代器(可复用;变量局部绑定,不泄漏)· 点击复制";
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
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
    valueSpan.addEventListener("click", () => copyText(resultCopyText(r), toast));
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
  if (prose && !proseRendered) { try { renderCommentRefsBlock(box, cell, prose); } catch (e) { /* 忽略 */ } }
  actions.appendChild(mkBtn("复制", "复制结果(带单位的可读值)", () => copyText(resultCopyText(r), toast)));
  actions.appendChild(mkBtn("公式", "复制本行 LaTeX", () => copyCellLatex(cell)));
  if (r.kind === "table" || r.kind === "scatter" || (state.projectLabels || []).some((l) => l && l.target && l.target.cellId === cell.id)) {
    const groupBtn = mkBtn("复制组", "复制本行对象组(行+图层+标签+图注):组内引用跟随副本,组外引用保留原目标", () => copyGroupForCell(cell.id));
    groupBtn.classList.add("r2-copy-group");
    groupBtn.setAttribute("data-cell-id", cell.id);
    actions.appendChild(groupBtn);
  }
  if ((r.kind === "table" || r.kind === "scatter") && !hasCaptionEntry(cell.id)) {
    const capBtn = mkBtn(r.kind === "table" ? "加表注" : "加图注", r.kind === "table" ? "为表格添加表注(可写 ref[\"标签名\"])" : "为图形添加图注(可写 ref[\"标签名\"])", () => startCaptionEditing(cell));
    capBtn.classList.add("r2-caption-add");
    capBtn.setAttribute("data-caption-kind", r.kind === "table" ? "table" : "chart");
    actions.appendChild(capBtn);
  }
  const detBtn = mkBtn(cell.detailsOpen ? "收起" : "详情", "展开当前行注释 / 符号 / 值 / 量纲 / 形状与结果详情", () => toggleDetails(cell));
  detBtn.dataset.detailsToggle = "1";
  detBtn.setAttribute("aria-expanded", cell.detailsOpen ? "true" : "false");
  actions.appendChild(detBtn);
  box.appendChild(actions);
  restoreCaptionFocusIn(box, captionFocus);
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

/** 直接编辑/最小 DSL 改写统一入口:先更新源码并重跑;非法草稿保留源码与诊断,旧结果标旧值。 */
function applyCellSourceEdit(cell, newSource) {
  if (!cell || typeof newSource !== "string" || newSource === cell.source) return false;
  cell.source = newSource;
  try { syncSourceRefs(cell); } catch (e) { /* 忽略 */ }
  const objs = state.cellEls.get(cell.id);
  if (objs) {
    if (objs.source) { objs.source.value = newSource; try { autoResize(objs.source); } catch (e) { /* 忽略 */ } }
    objs.root.classList.toggle("is-list-assignment", isListAssignmentSource(newSource));
  }
  scheduleRun(true);
  scheduleDraft();
  return true;
}

function locateTableColumnSource(cell, colIndex) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const range = tableColumnRange(cell.source, colIndex);
  if (!range) { toast("无法在源文中定位该列表达式"); return; }
  const ta = objs.source;
  try { ta.focus(); ta.setSelectionRange(range.start, range.end); } catch (e) { /* 忽略 */ }
  ta.scrollIntoView({ block: "nearest" });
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
      onEditColumn: (colIndex, newExpr) => {
        const p = colIndex === 0
          ? patchTableDomainSource(cell.source, newExpr)
          : patchTableColumnSource(cell.source, colIndex, newExpr);
        if (!p.ok) { toast(p.error || "表格源码改写失败"); return; }
        if (p.changed) applyCellSourceEdit(cell, p.source);
      },
      onLocateColumn: (colIndex) => locateTableColumnSource(cell, colIndex),
      onAddColumn: () => {
        const p = addTableColumnSource(cell.source, "0");
        if (!p.ok) { toast(p.error || "新增列失败"); return; }
        applyCellSourceEdit(cell, p.source);
      },
      onDeleteColumn: (colIndex) => {
        const p = deleteTableColumnSource(cell.source, colIndex);
        if (!p.ok) { toast(p.error || "删除列失败"); return; }
        applyCellSourceEdit(cell, p.source);
      },
      onAddRow: () => {
        const p = addTableRowSource(cell.source, r);
        if (!p.ok) { toast(p.error || "新增行失败"); return; }
        applyCellSourceEdit(cell, p.source);
      },
      onDeleteRow: (rowKey) => {
        const p = deleteTableRowSource(cell.source, r, rowKey);
        if (!p.ok) { toast(p.error || "删除行失败"); return; }
        applyCellSourceEdit(cell, p.source);
      },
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
      onToast: toast,
      onChange: () => { scheduleDraft(); commitCurrent({}); },
    });
  } catch (e) {
    host.appendChild(el("div", "r2-render-error", "表格渲染失败:" + String((e && e.message) || e)));
  }
  // R2.1:表注(可含 ref["名"];即时预览由 refs 渲染为可点击 chip)。
  // 无注的旧任务不渲染输入区(保持旧页面几何);用结果动作条「加表注」创建。
  if (hasCaptionEntry(cell.id)) {
    try { buildCaptionWidget(box, cell, "table"); } catch (e) { /* 表注失败不阻塞表格 */ }
  }
}

function addFitCellForChart(cell, degree) {
  const lab = findFitCellLabel(state.projectLabels || [], cell.id);
  if (!lab) { toast("先给图形添加标签,再运行 OLS 拟合"); return null; }
  const deg = Number(degree) === 2 ? 2 : 1;
  const source = "fit[ref[" + JSON.stringify(String(lab.name)) + "], " + deg + "]";
  const nc = insertCellAfter(cell, source);
  renderCells();
  focusCell(nc, nc.source.length);
  scheduleRun(true);
  scheduleDraft();
  toast("已新增等价代码单元格:" + source);
  return nc;
}

function renderScatterResult(box, cell, r, eff) {
  const ui = scatterUiOf(cell.id);
  const host = el("div", "r2-host r2-host-scatter");
  box.appendChild(host);
  const fitLabel = findFitCellLabel(state.projectLabels || [], cell.id);
  try {
    let maskOk = false;
    try { maskOk = R31.resolveMaskTarget(state.cells, cell).ok === true; } catch (e) { maskOk = false; }
    cell._r2Scatter = renderScatter(host, {
      data: r,
      ui,
      cellId: cell.id,
      eff,
      source: cell.source,
      fitLabelName: fitLabel ? fitLabel.name : "",
      tableResults: currentTableResults(),
      onChange: () => { scheduleDraft(); commitCurrent({}); },
      onAddFit: (degree) => addFitCellForChart(cell, degree),
      onSeriesSelect: () => { try { refreshContextBar(); } catch (e) { /* 忽略 */ } },
      // R2.1:图层增删/恢复/改名等 → 先持久化 ui;新增/移除 UI 图层后需要内核重新采样 overlays。
      // 注:C 在 onLayerChange 之前已调用 onChange(持久化+提交),这里不重复 commit。
      onLayerChange: (uiNow, change) => {
        const k = change && change.kind;
        if (k === "add" || k === "remove" || k === "restore" || k === "expr") scheduleRun(false);
      },
      // R2.1:用户缩放/改轴范围 → 记录细化窗口并重跑(重置/回到完整自动范围时删除)。
      onZoomRefine: (uiNow, range) => handleZoomRefine(cell, uiNow, range),
// R2.1:导出回调收到的已是 C 的 buildFigureExportModel 输出;app 只补当前 caption/标签/编号/refs。
      onCopyTikz: (model) => { return exportFigureTikz(cell, model, "snippet"); },
      onDownloadTex: (model) => { return exportFigureTikz(cell, model, "standalone"); },
      onExportLatex: (mode) => { return exportWholeLatex(mode === "download" ? "download" : "copy"); },
      onSourceChange: (source) => {
        // 界面字段与文本等价:应用公式/手动点即最小改写单元格源码,随后整页重放。
        applyCellSourceEdit(cell, source);
      },
      onMaskRequest: maskOk ? ((req) => applyMaskRequest(cell, req)) : undefined,
      onMaskUndo: maskOk ? (() => undoMaskForChart(cell)) : undefined,
      toast,
    });
  } catch (e) {
    host.appendChild(el("div", "r2-render-error", "散点图渲染失败:" + String((e && e.message) || e)));
  }
  // R2.1:图注(即使图渲染失败也允许填写/预览;可含 ref["名"])。无注的旧任务不渲染输入区。
  if (hasCaptionEntry(cell.id)) {
    try { buildCaptionWidget(box, cell, "chart"); } catch (e) { /* 图注失败不阻塞图形 */ }
  }
}

/* ================= R2.2 上下文工具与状态区 ================= */

function cellKindLabel(cell) {
  const r = cell && cell.result;
  if (r && r.kind === "table") return "表格";
  if (r && r.kind === "scatter") {
    let m = null;
    try { m = cell._r2Scatter && cell._r2Scatter.getModel ? cell._r2Scatter.getModel() : null; } catch (e) { m = null; }
    if (m && m.chartKind === "fit") return "OLS 拟合图";
    if (m && m.chartKind === "dataset") return "数据集散点图";
    if (m && m.chartKind === "plot") return "连续曲线图";
    if (m && m.chartKind === "curve") return "派生曲线图";
    return "图形";
  }
  if (r && r.kind === "solution") return "求解";
  if (r && (r.kind === "measure" || r.kind === "int" || r.kind === "real" || r.kind === "sequence" || r.kind === "bool" || r.kind === "missing")) return "计算";
  if (r && r.kind === "formula") return "公式";
  return "单元";
}

function collectCellNotices(cell) {
  const out = [];
  const seen = new Set();
  const add = (code, reason) => {
    const text = String(reason == null ? "" : reason).trim();
    if (!text) return;
    const key = String(cell.id) + "|" + String(code || "") + "|" + text;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ code: String(code || ""), reason: text, key });
  };
  for (const e of (cell.errors || [])) add(e && e.code, e && e.message);
  try {
    const m = cell._r2Scatter && cell._r2Scatter.getModel ? cell._r2Scatter.getModel() : null;
    if (m && Array.isArray(m.warnings)) {
      for (const w of m.warnings) add("chart-warning", w);
    }
  } catch (e) { /* 忽略 */ }
  return out;
}

function refreshContextBar(force) {
  const bar = $("contextbar");
  if (!bar) return;
  const active = document.activeElement;
  if (!force && active && bar.contains(active)) return;
  const cell = resolveActiveCellForCommand();
  bar.textContent = "";
  bar.classList.remove("show-secondary");
  if (!cell) {
    bar.appendChild(el("span", "context-note", "选择计算行 / 表格 / 图形查看上下文工具与状态"));
    return;
  }
  const mkGroup = (cls) => {
    const g = el("div", "context-group" + (cls ? " " + cls : ""));
    bar.appendChild(g);
    return g;
  };
  const gid = mkGroup("");
  gid.appendChild(el("span", "context-object", "行 " + cell.id));
  gid.appendChild(el("span", "context-label", cellKindLabel(cell)));
  const runBtn = el("button", "mini-btn primary", "运行");
  runBtn.type = "button";
  runBtn.title = "运行当前活动对象(Ctrl/Cmd+Enter)";
  runBtn.addEventListener("click", () => executeCellById(cell.id));
  gid.appendChild(runBtn);

  // 统一告警区:按对象 ID + 诊断码 + 原因去重;原因消失即因每次重建而清除。
  const notices = collectCellNotices(cell);
  if (notices.length) {
    const gn = mkGroup("context-notices");
    for (const n of notices) {
      const chip = el("span", "context-notice", (n.code ? "[" + n.code + "] " : "") + n.reason);
      chip.title = n.reason;
      chip.setAttribute("data-notice-key", n.key);
      gn.appendChild(chip);
    }
  } else {
    const gh = mkGroup("context-help");
    gh.appendChild(el("span", "context-note", "告警/帮助:无告警"));
  }

  const r = cell.result;
  if (r && r.kind === "table") {
    const gt = mkGroup("");
    const rows = Array.isArray(r.rowKeys) ? r.rowKeys.length : 0;
    const cols = Array.isArray(r.columns) ? r.columns.length : 0;
    gt.appendChild(el("span", "context-label", rows + " 行 × " + cols + " 列"));
    const addRow = el("button", "mini-btn", "＋行");
    addRow.type = "button";
    addRow.title = "新增一行(改写 table 定义域)";
    addRow.addEventListener("click", () => {
      const p = addTableRowSource(cell.source, r);
      if (!p.ok) { toast(p.error || "新增行失败"); return; }
      applyCellSourceEdit(cell, p.source);
    });
    gt.appendChild(addRow);
    const addCol = el("button", "mini-btn", "＋列");
    addCol.type = "button";
    addCol.title = "新增一列(table 末尾追加表达式 0)";
    addCol.addEventListener("click", () => {
      const p = addTableColumnSource(cell.source, "0");
      if (!p.ok) { toast(p.error || "新增列失败"); return; }
      applyCellSourceEdit(cell, p.source);
    });
    gt.appendChild(addCol);
  } else if (r && r.kind === "scatter" && cell._r2Scatter) {
    const chart = cell._r2Scatter;
    let m = null;
    try { m = chart.getModel(); } catch (e) { m = null; }
    if (m) {
      if (m.chartKind === "scatter") {
        const gm = mkGroup("");
        gm.appendChild(el("span", "context-label", "数据源"));
        const modeSel = document.createElement("select");
        modeSel.className = "context-select";
        modeSel.setAttribute("aria-label", "数据源模式");
        const opts = [["formula", "公式/数组"], ["manual", "手动坐标"]];
        if (m.mode === "table") opts.push(["table", "表格 " + (m.table ? m.table.tableId : "")]);
        for (const [v, t] of opts) {
          const op = document.createElement("option");
          op.value = v; op.textContent = t; modeSel.appendChild(op);
        }
        modeSel.value = m.mode;
        modeSel.addEventListener("change", () => {
          if (modeSel.value === "table") { refreshContextBar(true); return; }
          chart.setMode(modeSel.value);
          refreshContextBar(true);
        });
        gm.appendChild(modeSel);
        if (m.mode === "formula") {
          gm.appendChild(el("span", "context-label", "选集"));
          const selIn = document.createElement("input");
          selIn.type = "text";
          selIn.className = "context-input wide";
          selIn.value = String(r.selection || "");
          selIn.placeholder = "n in 1..12";
          selIn.setAttribute("aria-label", "数据选集");
          selIn.addEventListener("change", () => {
            const patched = patchScatterSource(cell.source, { selection: selIn.value.trim() });
            if (!patched.ok) { toast(patched.error || "选集改写失败"); return; }
            applyCellSourceEdit(cell, patched.source);
          });
          gm.appendChild(selIn);
        }
      }
      const gt = mkGroup("context-secondary");
      gt.appendChild(el("span", "context-label", "标题"));
      const titleIn = document.createElement("input");
      titleIn.type = "text";
      titleIn.className = "context-input wide";
      titleIn.value = String((((state.projectSettings && state.projectSettings.scatterUI && state.projectSettings.scatterUI[cell.id]) || {}).title) || "");
      titleIn.placeholder = String(m.autoTitle || "自动标题");
      titleIn.setAttribute("aria-label", "图表标题");
      titleIn.addEventListener("change", () => { chart.setTitle(titleIn.value); refreshContextBar(true); });
      gt.appendChild(titleIn);
      const gs = mkGroup("context-secondary");
      const ui = (state.projectSettings && state.projectSettings.scatterUI && state.projectSettings.scatterUI[cell.id]) || {};
      for (const [key, label] of [["xMin", "x最小"], ["xMax", "x最大"], ["yMin", "y最小"], ["yMax", "y最大"]]) {
        const w = el("label", "context-group");
        w.appendChild(el("span", "context-label", label));
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = "any";
        inp.className = "context-input";
        inp.value = ui[key] == null ? "" : String(ui[key]);
        inp.placeholder = "自动";
        inp.setAttribute("aria-label", "轴范围 " + label);
        inp.addEventListener("change", () => { chart.setRange(key, inp.value); refreshContextBar(true); });
        w.appendChild(inp);
        gs.appendChild(w);
      }
      for (const [txt, fn, title] of [["＋", () => chart.zoomBy(1.5), "放大"], ["－", () => chart.zoomBy(1 / 1.5), "缩小"], ["重置", () => chart.zoomReset(), "重置缩放"]]) {
        const b = el("button", "mini-btn", txt);
        b.type = "button"; b.title = title;
        b.addEventListener("click", () => { fn(); refreshContextBar(true); });
        gs.appendChild(b);
      }
      const seriesSel = document.createElement("select");
      seriesSel.className = "context-select";
      seriesSel.setAttribute("aria-label", "选择系列");
      const scatterOpt = document.createElement("option");
      scatterOpt.value = "scatter"; scatterOpt.textContent = "散点/" + (m.scatterLegend || "数据"); seriesSel.appendChild(scatterOpt);
      for (const c of (m.curves || [])) {
        const op = document.createElement("option");
        op.value = c.id; op.textContent = c.legend || c.name || c.id;
        seriesSel.appendChild(op);
      }
      let selectedId = "scatter";
      try { selectedId = chart.getSelectedSeriesId() || "scatter"; } catch (e) { selectedId = "scatter"; }
      seriesSel.value = selectedId;
      seriesSel.addEventListener("change", () => { chart.selectSeries(seriesSel.value); refreshContextBar(true); });
      gs.appendChild(seriesSel);
      const curCurve = (m.curves || []).find((c) => c.id === selectedId) || null;
      const colorIn = document.createElement("input");
      colorIn.type = "color";
      colorIn.className = "context-color";
      colorIn.setAttribute("aria-label", "系列颜色");
      colorIn.value = selectedId === "scatter" ? (m.scatterColor || "#c0392b") : ((curCurve && curCurve.color) || "#1f6feb");
      colorIn.addEventListener("change", () => { chart.setSeriesStyle(selectedId, { color: colorIn.value }); refreshContextBar(true); });
      gs.appendChild(colorIn);
      if (selectedId !== "scatter") {
        const stSel = document.createElement("select");
        stSel.className = "context-select";
        stSel.setAttribute("aria-label", "系列线型");
        for (const [v, t] of [["solid", "实线"], ["dashed", "虚线"], ["dotted", "点线"]]) {
          const op = document.createElement("option"); op.value = v; op.textContent = t; stSel.appendChild(op);
        }
        stSel.value = (curCurve && curCurve.style) || "solid";
        stSel.addEventListener("change", () => { chart.setSeriesStyle(selectedId, { style: stSel.value }); refreshContextBar(true); });
        gs.appendChild(stSel);
      }
      if (m.chartKind !== "fit" && m.points.length > 0) {
        const fitWrap = el("span", "context-group");
        fitWrap.appendChild(el("span", "context-label", "OLS 拟合"));
        const degSel = document.createElement("select");
        degSel.className = "context-select";
        degSel.setAttribute("aria-label", "拟合次数");
        for (const [v, t] of [["1", "直线"], ["2", "二次"]]) {
          const op = document.createElement("option"); op.value = v; op.textContent = t; degSel.appendChild(op);
        }
        fitWrap.appendChild(degSel);
        const fb = el("button", "mini-btn r2-context-fit", "拟合");
        fb.type = "button";
        const lab = findFitCellLabel(state.projectLabels || [], cell.id);
        if (!lab) { fb.disabled = true; fb.title = "先给图形添加标签,才能生成 fit[ref[\"标签\"], 次数]"; }
        else {
          fb.title = "生成 fit[ref[\"" + lab.name + "\"], n] 单元格并重算(OLS,不标 ODR)";
          fb.addEventListener("click", () => { addFitCellForChart(cell, parseInt(degSel.value, 10) || 1); refreshContextBar(true); });
        }
        fitWrap.appendChild(fb);
        gs.appendChild(fitWrap);
      }
      if (m.fit) {
        const gf = mkGroup("context-secondary");
        gf.appendChild(el("span", "context-note",
          "OLS 有效点 " + String(m.fit.effectivePoints) + " · 跳过 " + String(m.fit.skippedPoints) +
          " · RSS=" + String(m.fit.residualSumSquares)));
      }
    }
  } else if (r && r.kind === "solution") {
    const gs = mkGroup("context-help");
    gs.appendChild(el("span", "context-note", "求解状态:" + String(r.status || "") + " · " + truncate(String(r.message || ""), 90)));
  }

  const more = el("button", "mini-btn context-more", "更多");
  more.type = "button";
  more.title = "窄屏展开/折叠次要上下文工具";
  more.addEventListener("click", () => bar.classList.toggle("show-secondary"));
  bar.appendChild(more);
}

/* "插入"菜单:R2 表格环境 / 两种散点入口(含表格数据源) */
const R2_TABLE_TEMPLATE = ["table[", "  n in 1..12", "  n", "  n^2", "]",].join("\n");
const R2_SCATTER_MANUAL_TEMPLATE = "scatter[{{1, 2}, {2, 4}, {3, 9}}]";
const R2_SCATTER_FORMULA_TEMPLATE = "scatter[cos[t], sin[t], t in {0, 1, 2, 3}]";
const R2_PLOT_TEMPLATE = "plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]";

function insertNewCell(source, configure) {
  let target = state.cells.find((c) => c.source.trim() === "");
  if (!target) { target = makeCell(""); state.cells.push(target); }
  target.source = source;
  syncSourceRefs(target);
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
  item("插入 plot 连续曲线", "plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]:自适应采样,区间内求值", () => insertNewCell(R2_PLOT_TEMPLATE));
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

/* ---------- 外部 JSON 功能目录(可搜索/分组折叠/安全 textContent 渲染) ---------- */

const catalogPanelStates = new Map();

function catalogStateForCell(cellId) {
  let st = catalogPanelStates.get(cellId);
  if (!st || typeof st !== "object") { st = { query: "", selectedId: "", open: {} }; catalogPanelStates.set(cellId, st); }
  if (typeof st.query !== "string") st.query = "";
  if (typeof st.selectedId !== "string") st.selectedId = "";
  if (!st.open || typeof st.open !== "object") st.open = {};
  return st;
}

function catalogExampleText(ex) {
  const setup = Array.isArray(ex && ex.setup) ? ex.setup : [];
  const lines = setup.concat([ex && ex.code]).filter((x) => typeof x === "string" && x !== "");
  return lines.join("\n");
}

function catalogItemLabel(id) {
  const it = catalogItemById(id);
  if (!it) return String(id);
  return it.name + (it.title ? " · " + it.title : "");
}

function showCatalogDiagnosticsIfAny() {
  const errs = (Array.isArray(CATALOG_DIAGNOSTICS) ? CATALOG_DIAGNOSTICS : []).filter((d) => d && d.level === "error");
  if (!errs.length) return;
  const box = el("div", "banner-err");
  box.setAttribute("data-catalog-diagnostic", "1");
  box.appendChild(el("div", "", "功能目录配置诊断（编辑与计算仍可用）:"));
  for (const d of errs.slice(0, 8)) {
    box.appendChild(el("div", "stray-err", "[" + String(d.code || "catalog") + "] " + String(d.message || "")));
  }
  if (errs.length > 8) box.appendChild(el("div", "stray-err", "… 另有 " + (errs.length - 8) + " 条诊断"));
  showBanner("catalog", box);
}

function buildCatalogSection(host, cell) {
  const st = catalogStateForCell(cell.id);
  const panel = el("section", "catalog-panel");
  panel.setAttribute("data-catalog-panel", "1");
  panel.setAttribute("data-catalog-version", String(CATALOG_VERSION || 0));
  panel.setAttribute("data-catalog-ok", CATALOG_OK ? "1" : "0");
  panel.setAttribute("aria-label", "功能目录");
  panel.dataset.selectedId = st.selectedId || "";

  const head = el("div", "catalog-head");
  head.appendChild(el("div", "det-title", "功能目录"));
  const meta = el("div", "catalog-meta", "共 " + CATALOG_ITEMS.length + " 项 · " + CATALOG_CATEGORIES.length + " 个分类");
  meta.setAttribute("data-catalog-meta", "1");
  head.appendChild(meta);
  panel.appendChild(head);

  const errs = (Array.isArray(CATALOG_DIAGNOSTICS) ? CATALOG_DIAGNOSTICS : []).filter((d) => d && d.level === "error");
  if (errs.length) {
    const diag = el("div", "catalog-diagnostics");
    diag.setAttribute("role", "alert");
    diag.setAttribute("data-catalog-diagnostic", "1");
    diag.appendChild(el("div", "catalog-diag-title", "功能目录配置诊断："));
    for (const d of errs.slice(0, 10)) {
      diag.appendChild(el("div", "catalog-diag-item", "[" + String(d.code || "catalog") + "] " + String(d.message || "")));
    }
    if (errs.length > 10) diag.appendChild(el("div", "catalog-diag-item", "… 另有 " + (errs.length - 10) + " 条诊断"));
    panel.appendChild(diag);
  }

  const search = document.createElement("input");
  search.type = "search";
  search.className = "catalog-search";
  search.placeholder = "搜索函数名、别名或中文关键词";
  search.setAttribute("aria-label", "搜索功能目录");
  search.setAttribute("data-catalog-search", "1");
  search.value = st.query;
  panel.appendChild(search);

  const noMatch = el("div", "catalog-empty hidden", "没有匹配的功能项。");
  noMatch.setAttribute("role", "status");
  panel.appendChild(noMatch);

  const groupsWrap = el("div", "catalog-groups");
  const groups = [];
  for (const cat of CATALOG_CATEGORIES) {
    const all = catalogItemsByCategory(cat.id);
    if (!all.length) continue;
    const details = document.createElement("details");
    details.className = "catalog-group";
    details.setAttribute("data-category", cat.id);
    details.open = !!st.open[cat.id];
    const summary = document.createElement("summary");
    summary.className = "catalog-group-summary";
    summary.appendChild(el("span", "catalog-group-label", cat.label));
    const count = el("span", "catalog-group-count", "(" + all.length + ")");
    summary.appendChild(count);
    details.appendChild(summary);
    const itemWrap = el("div", "catalog-items");
    itemWrap.setAttribute("role", "listbox");
    itemWrap.setAttribute("aria-label", cat.label);
    const buttons = [];
    for (const it of all) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "catalog-item";
      b.setAttribute("data-catalog-id", it.id);
      b.setAttribute("data-category", it.category);
      b.setAttribute("data-kind", it.kind);
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", st.selectedId === it.id ? "true" : "false");
      b.appendChild(el("span", "catalog-item-name", it.name));
      if (it.title) b.appendChild(el("span", "catalog-item-title", it.title));
      const kl = it.kindLabel || it.kind || "";
      if (kl) b.appendChild(el("span", "catalog-item-kind", kl));
      if (Array.isArray(it.aliases) && it.aliases.length) b.appendChild(el("span", "catalog-item-alias", it.aliases.join("、")));
      b.title = it.name + (it.title ? " · " + it.title : "") + (it.summary ? " — " + it.summary : "");
      buttons.push({ el: b, item: it });
      itemWrap.appendChild(b);
    }
    details.appendChild(itemWrap);
    details.addEventListener("toggle", () => { if (!st.query.trim()) st.open[cat.id] = details.open; });
    groupsWrap.appendChild(details);
    groups.push({ cat, details, summary, count, buttons });
  }
  panel.appendChild(groupsWrap);

  const detailBox = el("div", "catalog-detail");
  detailBox.setAttribute("data-catalog-detail", "1");
  detailBox.setAttribute("aria-live", "polite");
  panel.appendChild(detailBox);

  function visibleButtons() {
    const out = [];
    for (const g of groups) {
      if (g.details.hidden || !g.details.open) continue;
      for (const b of g.buttons) if (!b.el.hidden) out.push(b.el);
    }
    return out;
  }

  function highlightSelected() {
    for (const g of groups) {
      for (const b of g.buttons) b.el.setAttribute("aria-selected", b.item.id === st.selectedId ? "true" : "false");
    }
    panel.dataset.selectedId = st.selectedId || "";
  }

  function ensureGroupOpen(categoryId) {
    const g = groups.find((x) => x.cat.id === categoryId);
    if (!g) return;
    g.details.hidden = false;
    g.details.open = true;
    st.open[categoryId] = true;
  }

  function addBlock(titleText) {
    const block = el("div", "catalog-block");
    if (titleText) block.appendChild(el("div", "catalog-block-title", titleText));
    return block;
  }

  function renderDetail() {
    detailBox.textContent = "";
    const it = catalogItemById(st.selectedId);
    if (!it) {
      detailBox.appendChild(el("div", "catalog-hint", "选择一项查看签名、示例与限制。"));
      return;
    }
    detailBox.dataset.selectedId = it.id;
    const dhead = el("div", "catalog-detail-head");
    dhead.appendChild(el("span", "catalog-detail-name", it.name));
    if (it.title) dhead.appendChild(el("span", "catalog-detail-title", it.title));
    dhead.appendChild(el("span", "catalog-detail-kind", it.kindLabel || it.kind || ""));
    dhead.appendChild(el("span", "catalog-detail-category", catalogCategoryLabel(it.category)));
    detailBox.appendChild(dhead);
    detailBox.appendChild(el("div", "catalog-detail-summary", it.summary));
    if (Array.isArray(it.aliases) && it.aliases.length) {
      detailBox.appendChild(el("div", "catalog-detail-meta", "别名：" + it.aliases.join("、")));
    }
    if (Array.isArray(it.keywords) && it.keywords.length) {
      detailBox.appendChild(el("div", "catalog-detail-meta", "关键词：" + it.keywords.join("、")));
    }

    const sigBlock = addBlock("签名");
    const sigs = Array.isArray(it.signatures) && it.signatures.length ? it.signatures : [it.name];
    for (const s of sigs) sigBlock.appendChild(el("pre", "catalog-signature", s));
    if (it.insert !== undefined && it.insert !== null && it.insert !== "") {
      const tplRow = el("div", "catalog-template-row");
      tplRow.appendChild(el("span", "catalog-template-label", "插入模板："));
      tplRow.appendChild(el("code", "catalog-template-code", String(it.insert)));
      const cpTpl = el("button", "mini-btn catalog-copy-btn", "复制模板");
      cpTpl.type = "button";
      cpTpl.setAttribute("data-copy-key", it.id + ":insert");
      cpTpl.setAttribute("aria-label", "复制模板 " + it.name);
      cpTpl.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); copyText(String(it.insert), toast); });
      tplRow.appendChild(cpTpl);
      sigBlock.appendChild(tplRow);
    }
    detailBox.appendChild(sigBlock);

    if (Array.isArray(it.params) && it.params.length) {
      const pBlock = addBlock("参数");
      for (const p of it.params) {
        const row = el("div", "catalog-param");
        const ph = el("div", "catalog-param-head");
        ph.appendChild(el("span", "catalog-param-name", p.name));
        if (p.type) ph.appendChild(el("span", "catalog-param-type", p.type));
        ph.appendChild(el("span", "catalog-param-required" + (p.required ? " is-required" : ""), p.required ? "必选" : "可选"));
        row.appendChild(ph);
        if (p.description) row.appendChild(el("div", "catalog-param-desc", p.description));
        pBlock.appendChild(row);
      }
      detailBox.appendChild(pBlock);
    }

    const retBlock = addBlock("返回值");
    retBlock.appendChild(el("div", "catalog-return", it.returns || "—"));
    detailBox.appendChild(retBlock);

    if (Array.isArray(it.options) && it.options.length) {
      const oBlock = addBlock("选项");
      for (const o of it.options) {
        const row = el("div", "catalog-option");
        const oh = el("div", "catalog-option-head");
        oh.appendChild(el("span", "catalog-option-name", o.name));
        if (o.signature) oh.appendChild(el("span", "catalog-option-sig", o.signature));
        if (o.default !== undefined) oh.appendChild(el("span", "catalog-option-default", "默认 " + o.default));
        if (o.required === true) oh.appendChild(el("span", "catalog-param-required is-required", "必填"));
        row.appendChild(oh);
        if (o.description) row.appendChild(el("div", "catalog-option-desc", o.description));
        oBlock.appendChild(row);
      }
      detailBox.appendChild(oBlock);
    }

    if (Array.isArray(it.limits) && it.limits.length) {
      const lBlock = addBlock("限制");
      const ul = el("ul", "catalog-limits");
      for (const lim of it.limits) ul.appendChild(el("li", "", lim));
      lBlock.appendChild(ul);
      detailBox.appendChild(lBlock);
    }

    const exs = Array.isArray(it.examples) ? it.examples : [];
    if (exs.length) {
      const eBlock = addBlock("示例");
      exs.forEach((ex, idx) => {
        const wrap = el("div", "catalog-example");
        if (ex.title) wrap.appendChild(el("div", "catalog-example-title", ex.title));
        const fullText = catalogExampleText(ex);
        wrap.appendChild(el("pre", "catalog-code", fullText));
        if (ex.result) wrap.appendChild(el("div", "catalog-example-result", "结果：" + ex.result));
        if (ex.note) wrap.appendChild(el("div", "catalog-example-note", ex.note));
        const cp = el("button", "mini-btn catalog-copy-btn", "复制示例");
        cp.type = "button";
        cp.setAttribute("data-copy-key", it.id + ":ex:" + String(idx));
        cp.setAttribute("aria-label", "复制示例 " + it.name + " #" + String(idx + 1));
        cp.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); copyText(fullText, toast); });
        wrap.appendChild(cp);
        eBlock.appendChild(wrap);
      });
      detailBox.appendChild(eBlock);
    }

    if (Array.isArray(it.resultAttributes) && it.resultAttributes.length) {
      const rBlock = addBlock("结果属性");
      for (const r of it.resultAttributes) {
        const row = el("div", "catalog-result-attr");
        row.appendChild(el("span", "catalog-result-attr-name", r.name));
        if (r.type) row.appendChild(el("span", "catalog-result-attr-type", r.type));
        if (r.description) row.appendChild(el("span", "catalog-result-attr-desc", r.description));
        rBlock.appendChild(row);
      }
      detailBox.appendChild(rBlock);
    }

    const refIds = [];
    for (const id of [].concat(it.dependencies || [], it.related || [])) {
      if (typeof id === "string" && id && id !== it.id && !refIds.includes(id) && catalogItemById(id)) refIds.push(id);
    }
    if (refIds.length) {
      const rBlock = addBlock("依赖与相关");
      const links = el("div", "catalog-ref-links");
      for (const id of refIds) {
        const b = el("button", "mini-btn catalog-related-btn", catalogItemLabel(id));
        b.type = "button";
        b.setAttribute("data-target-id", id);
        b.addEventListener("click", (ev) => {
          ev.preventDefault();
          const target = catalogItemById(id);
          if (!target) return;
          ensureGroupOpen(target.category);
          selectItem(id);
        });
        links.appendChild(b);
      }
      rBlock.appendChild(links);
      detailBox.appendChild(rBlock);
    }
  }

  function selectItem(id) {
    if (!catalogItemById(id)) return;
    st.selectedId = id;
    highlightSelected();
    renderDetail();
  }

  function applyFilter() {
    st.query = search.value || "";
    const q = st.query.trim();
    const matched = q ? searchCatalog(q) : null;
    const ids = matched ? new Set(matched.map((it) => it.id)) : null;
    let visibleCount = 0;
    for (const g of groups) {
      let c = 0;
      for (const b of g.buttons) {
        const show = !ids || ids.has(b.item.id);
        b.el.hidden = !show;
        if (show) c++;
      }
      visibleCount += c;
      g.details.hidden = !!ids && c === 0;
      if (ids) g.details.open = c > 0;
      else g.details.open = !!st.open[g.cat.id];
      g.count.textContent = ids ? "(" + c + "/" + g.buttons.length + ")" : "(" + g.buttons.length + ")";
    }
    if (q) meta.textContent = "匹配 " + visibleCount + " / " + CATALOG_ITEMS.length + " 项";
    else meta.textContent = "共 " + CATALOG_ITEMS.length + " 项 · " + CATALOG_CATEGORIES.length + " 个分类";
    noMatch.classList.toggle("hidden", !(q && visibleCount === 0));
  }

  search.addEventListener("input", () => { applyFilter(); });
  search.addEventListener("keydown", (ev) => {
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key === "ArrowDown") {
      let vis = visibleButtons();
      if (!vis.length) {
        const g = groups.find((x) => !x.details.hidden);
        if (g) { g.details.open = true; vis = visibleButtons(); }
      }
      if (vis.length) { ev.preventDefault(); vis[0].focus(); }
    } else if (ev.key === "Enter") {
      const vis = visibleButtons();
      if (vis.length) {
        ev.preventDefault();
        const first = vis[0];
        selectItem(first.getAttribute("data-catalog-id"));
        first.focus();
      }
    }
  });
  panel.addEventListener("keydown", (ev) => {
    const t = ev.target;
    if (!t || !t.classList || !t.classList.contains("catalog-item")) return;
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp" && ev.key !== "Home" && ev.key !== "End") return;
    const vis = visibleButtons();
    if (!vis.length) return;
    const idx = vis.indexOf(t);
    if (idx < 0) return;
    let next = idx;
    if (ev.key === "ArrowDown") next = Math.min(vis.length - 1, idx + 1);
    else if (ev.key === "ArrowUp") next = Math.max(0, idx - 1);
    else if (ev.key === "Home") next = 0;
    else if (ev.key === "End") next = vis.length - 1;
    ev.preventDefault();
    vis[next].focus();
  });
  for (const g of groups) {
    for (const b of g.buttons) {
      b.el.addEventListener("click", () => selectItem(b.item.id));
    }
  }

  applyFilter();
  renderDetail();
  host.appendChild(panel);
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
  try { ta.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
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

function detailAnchorFor(cell, opts) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return null;
  let el = opts && opts.anchor;
  if (el && el.currentTarget) el = el.currentTarget;
  if (!el && state.lastPointer) {
    try {
      const at = document.elementFromPoint(state.lastPointer.x, state.lastPointer.y);
      if (at && objs.root.contains(at)) el = at;
    } catch (e) { /* 忽略 */ }
  }
  if (!el && document.activeElement && objs.root.contains(document.activeElement)) el = document.activeElement;
  if (!el || !el.getBoundingClientRect) el = objs.source;
  if (!el || !el.getBoundingClientRect) return null;
  return { el: el, top: el.getBoundingClientRect().top, scrollY: window.scrollY };
}

function scheduleDetailAnchorCompensation(anchor) {
  if (!anchor) return;
  let ownScrollY = anchor.scrollY;
  let first = true;
  const apply = () => {
    if (!anchor.el || !anchor.el.isConnected) return;
    // 首次补偿允许纠正 preventScroll 聚焦/布局造成的偏移;
    // 之后若用户滚动或显式跳转改变了滚动位置,不再干预。
    if (!first && Math.abs(window.scrollY - ownScrollY) > 2) return;
    const delta = anchor.el.getBoundingClientRect().top - anchor.top;
    if (Math.abs(delta) > 0.5) {
      window.scrollBy(0, delta);
      ownScrollY = window.scrollY;
    }
    first = false;
  };
  requestAnimationFrame(() => { requestAnimationFrame(apply); });
  setTimeout(apply, 80);
}

function openCellDetails(cell, opts) {
  opts = opts || {};
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  if (opts.origin) state.detailOrigins.set(cell.id, { start: opts.origin.start, end: opts.origin.end });
  else if (!cell.detailsOpen) saveOriginForCell(cell, objs);
  // 记录展开前 viewport 锚点(触发按钮/源码行/鼠标命中元素),布局后只补偿该偏移。
  const anchor = opts.skipAnchor ? null : detailAnchorFor(cell, opts);
  const line = Math.max(1, Math.floor(Number(opts.line || cell.detailsLine) || 1));
  cell.detailsOpen = true;
  cell.detailsLine = line;
  objs.details.classList.remove("hidden");
  buildDetails(cell);
  updateDetailsToggleButtons(cell);
  if (opts.focus) {
    // preventScroll 聚焦:焦点不触发隐式滚动。
    try { objs.details.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }
  scheduleDetailAnchorCompensation(anchor);
}

function closeCellDetails(cell, opts) {
  opts = opts || {};
  const objs = state.cellEls.get(cell.id);
  cell.detailsOpen = false;
  cell.detailsLine = null;
  if (!objs) return;
  objs.details.classList.add("hidden");
  updateDetailsToggleButtons(cell);
  // 收起不做锚点纠正:文档变短时只允许浏览器在滚动边界自然夹限。
  if (opts.restoreFocus) restoreCellFocus(cell);
}

function toggleDetails(cell, anchor) {
  if (cell.detailsOpen) { closeCellDetails(cell, { restoreFocus: false }); return; }
  const line = state.lastCaret && state.lastCaret.cellId === cell.id ? state.lastCaret.line : undefined;
  let opts = {};
  if (anchor && anchor.nodeType === 1) opts.anchor = anchor;
  else if (anchor && typeof anchor === "object") opts = Object.assign({}, anchor);
  openCellDetails(cell, Object.assign(opts, { line, focus: false }));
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

function captureCatalogFocus(box) {
  const a = document.activeElement;
  if (!a || !box.contains(a)) return null;
  if (a.getAttribute && a.getAttribute("data-catalog-search") === "1") {
    return { type: "search", start: a.selectionStart, end: a.selectionEnd };
  }
  if (a.classList && a.classList.contains("catalog-item")) {
    return { type: "item", id: a.getAttribute("data-catalog-id") || "" };
  }
  if (a.classList && a.classList.contains("catalog-copy-btn")) {
    return { type: "copy", key: a.getAttribute("data-copy-key") || "" };
  }
  if (a.classList && a.classList.contains("catalog-related-btn")) {
    return { type: "related", id: a.getAttribute("data-target-id") || "" };
  }
  return null;
}

function restoreCatalogFocus(box, info) {
  if (!info) return;
  let target = null;
  if (info.type === "search") {
    target = box.querySelector(".catalog-search");
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
      try { target.setSelectionRange(info.start || 0, info.end || 0); } catch (e) { /* 忽略 */ }
      return;
    }
  } else if (info.type === "item" || info.type === "related") {
    const list = box.querySelectorAll(".catalog-item, .catalog-related-btn");
    for (const b of list) {
      const id = b.getAttribute(info.type === "item" ? "data-catalog-id" : "data-target-id");
      if (id === info.id) { target = b; break; }
    }
  } else if (info.type === "copy") {
    for (const b of box.querySelectorAll(".catalog-copy-btn")) {
      if (b.getAttribute("data-copy-key") === info.key) { target = b; break; }
    }
  }
  if (target) { try { target.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
}

function buildDetails(cell) {
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const box = objs.details;
  const catalogFocus = captureCatalogFocus(box);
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
  // R2.1:每行详情始终追加「标签与引用」(即使无结果/纯注释行也可给行等对象加标签)
  try { buildRefsSection(box, cell); } catch (e) {
    box.appendChild(el("div", "det-note r2-refs-error", "标签与引用区域生成失败:" + String((e && e.message) || e)));
  }
  // 外部 JSON 配置驱动的完整功能目录(可搜索、分组折叠、可复制示例);保留当前行结果与上下文
  try { buildCatalogSection(box, cell); } catch (e) {
    box.appendChild(el("div", "det-note r2-catalog-error", "功能目录区域生成失败:" + String((e && e.message) || e)));
  }
  restoreCatalogFocus(box, catalogFocus);
}

/* 符号卡片:注释/签名/值或未赋值/类型/量纲/形状/定义位置/解释/改写与跳转。
 * 全部用 textContent 写入 → 注释里的 HTML 只作为文本显示,不解析。 */
function appendSymbolCard(host, doc, opts) {
  opts = opts || {};
  let stateLabel = doc.stateLabel;
  let valueText = doc.valueText;
  // R2.2 详情中“尚未执行”只显示一次(跨同一详情面板的符号卡片去重)。
  if (valueText === "尚未执行" || stateLabel === "尚未执行") {
    if (opts.pendingSeen) {
      if (opts.pendingSeen.shown) {
        if (valueText === "尚未执行") valueText = "";
        if (stateLabel === "尚未执行") stateLabel = "";
      } else {
        opts.pendingSeen.shown = true;
      }
    }
    if (stateLabel && valueText && stateLabel === valueText) stateLabel = "";
  }
  const card = el("div", "r2-sym-card" + (opts.popup ? " sym-popup-card" : "") + (opts.compact ? " compact" : ""));
  card.dataset.symbol = doc.name || "";
  card.dataset.symbolKind = doc.kind || "";
  card.dataset.valueState = doc.valueState || "";
  card.dataset.unit = doc.unit || "";
  card.dataset.shape = doc.shape || "";
  card.dataset.defLine = doc.defLine ? String(doc.defLine) : "";
  card.dataset.defCellId = doc.defCellId || "";
  if (Array.isArray(doc.aliases) && doc.aliases.length) card.dataset.aliases = doc.aliases.join(",");
  if (doc.catalogId) card.dataset.catalogId = doc.catalogId;
  const head = el("div", "r2-sym-head");
  head.appendChild(el("span", "r2-sym-name", doc.name || "?"));
  if (doc.title) head.appendChild(el("span", "r2-sym-title", doc.title));
  head.appendChild(el("span", "r2-sym-kind", doc.kindLabel || doc.kind || ""));
  if (stateLabel) head.appendChild(el("span", "r2-sym-state", stateLabel));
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
  if (Array.isArray(doc.aliases) && doc.aliases.length) kv("别名", doc.aliases.join("、"), "alias");
  if (doc.signature && !(doc.kind === "variable" && doc.signature === doc.name)) kv("签名", doc.signature, "sig");
  kv("类型", doc.typeLabel || "—");
  if (valueText) kv(doc.kind === "unit" ? "说明" : "值/状态", valueText + (stateLabel ? " · " + stateLabel : ""), "value");
  else if (stateLabel) kv("状态", stateLabel, "value");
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
  const pendingSeen = { shown: false };
  if (defs.length) {
    host.appendChild(el("div", "det-sub", "本行定义"));
    for (const e of defs) appendSymbolCard(host, e.doc, { full: true, onRewrite, onJump, pendingSeen });
  }
  if (refs.length) {
    host.appendChild(el("div", "det-sub", "本行涉及的名称"));
    for (const e of refs) appendSymbolCard(host, e.doc, { compact: true, onRewrite, onJump, pendingSeen });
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
  cp.addEventListener("click", () => copyText(text, toast));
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
 } else if (r.kind === "scatter") {
   // R2.2:散点详情列出有效/跳过点(长列表用于详情锚点验收);拟合图标明 OLS 与系数/量纲/RSS。
   const pts = Array.isArray(r.points) ? r.points : [];
   const skipped = Array.isArray(r.skipped) ? r.skipped : [];
   box.appendChild(el("div", "det-note",
     "散点图 · 有效点 " + pts.length + " · 跳过 " + skipped.length +
     (r.xUnit || r.yUnit ? " · 单位 x=" + (r.xUnit || "无量纲") + " / y=" + (r.yUnit || "无量纲") : "")));
   if (r.fit && typeof r.fit === "object") {
     const f = r.fit;
     const units = Array.isArray(f.coefficientUnits) ? f.coefficientUnits : [];
     const terms = (Array.isArray(f.coefficients) ? f.coefficients : []).map((c, i) =>
       "c" + i + "=" + fmtReal(Number(c), "auto") + (units[i] ? " " + units[i] : ""));
     box.appendChild(el("div", "det-kv",
       "OLS " + (Number(f.degree) === 1 ? "直线" : "二次") + " 拟合: " + terms.join(", ") +
       " · 有效 " + String(f.effectivePoints) + " · 跳过 " + String(f.skippedPoints) +
       " · RSS=" + fmtReal(Number(f.residualSumSquares), "auto") +
       " · 区间 [" + fmtReal(Number(f.intervalLo), "auto") + ", " + fmtReal(Number(f.intervalHi), "auto") + "]"));
   }
   if (skipped.length) {
     box.appendChild(el("div", "det-sub", "跳过点(" + skipped.length + "):"));
     const listWrap = el("div", "seq-list");
     skipped.slice(0, 200).forEach((s, i) => {
       const row = el("div", "seq-item");
       row.appendChild(el("span", "seq-idx", String(i + 1)));
       row.appendChild(el("span", "seq-val", String(s)));
       listWrap.appendChild(row);
     });
     if (skipped.length > 200) listWrap.appendChild(el("div", "det-note", "… 其余 " + (skipped.length - 200) + " 项省略"));
     box.appendChild(listWrap);
   }
 } else if (r.kind === "table") {
   const rows = Array.isArray(r.rowKeys) ? r.rowKeys.length : 0;
   const cols = Array.isArray(r.columns) ? r.columns.length : 0;
   box.appendChild(el("div", "det-note", "表格 · " + rows + " 行 × " + cols + " 列(含定义域列);双击单元格可编辑对应列源表达式。"));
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
    syncSourceRefs(cell);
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
    await formatActiveCellBeforeLeave();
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
      const b = item(label, async () => {
        if (t.id === state.taskId) return;
        await formatActiveCellBeforeLeave();
        if (state.storeAvailable && state.taskId) saveDraftNow();
        await openTask(t.id);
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
            await formatActiveCellBeforeLeave();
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
  item("导入 CSV/TSV 数据…", () => { state.importForceDataset = ""; pickDataImportFile(); });
  try {
    const dsNames = Object.keys(R31.normalizeDatasetsSettings(state.projectSettings && state.projectSettings.datasets));
    for (const dn of dsNames.slice(0, 4)) {
      item("替换数据 " + dn + "…", () => { state.importForceDataset = dn; pickDataImportFile(); });
    }
  } catch (e) { /* 数据集菜单失败不影响任务菜单 */ }
  item("导出 .cmeasure", exportTask);
  item("复制整页 LaTeX", copyPageLatex);
  // R2.1:整篇 LaTeX 报告(全部图/表 + 正文注释块 + 正确 refs;经内核 report_latex 生成)
  const copyReport = item("复制整篇 LaTeX", () => exportWholeLatex("copy"));
  copyReport.id = "r21-export-report-copy";
  copyReport.classList.add("r21-export-report");
  const dlReport = item("下载整篇 LaTeX(.tex)", () => exportWholeLatex("download"));
  dlReport.id = "r21-export-report-download";
  dlReport.classList.add("r21-export-report");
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
  // R2.1:源码/注释里 ref["前缀 的标签名补全(直接读 textarea 全文,含注释;完整 ref 优先于普通补全)。
  // 接受时只替换前缀:若引号后已有 "], 则只插入名称;否则补全为 名"]。
  try {
    const value = String(ta.value == null ? "" : ta.value);
    const pos = Math.max(0, Math.min(value.length, typeof caret === "number" ? caret : ta.selectionStart));
    const before = value.slice(0, pos);
    const m = /ref\s*\[\s*(["'])([^"'\]\n]*)$/.exec(before);
    const labels = (state.projectLabels || []).filter((l) => l && l.name);
    if (m && labels.length) {
      const quote = m[1] === "'" ? "'" : '"';
      const prefix = m[2];
      const prefixStart = pos - prefix.length;
      const after = value.slice(pos);
      const hasClose = new RegExp("^\\s*" + (quote === "'" ? "'" : '\\"') + "\\s*\\]").test(after);
      // 失效标签也列出(带说明),有效标签优先
      let num = new Map();
      try { num = computeRefNumbering(); } catch (e) { num = new Map(); }
      const low = prefix.toLowerCase();
      const rows = labels
        .filter((l) => String(l.name).toLowerCase().startsWith(low))
        .map((l) => {
          const info = num.get(String(l.id));
          const text = (info && info.valid) ? (info.text || "") : "失效";
          return { l, info, text };
        })
        .sort((a, b) => ((a.info && a.info.valid ? 0 : 1) - (b.info && b.info.valid ? 0 : 1)))
        .slice(0, 40);
      if (rows.length) {
        return {
          kind: "items",
          mode: "name",
          prefix: prefix,
          prefixStart: prefixStart,
          items: rows.map((r) => ({
            name: r.l.name,
            insert: r.l.name + (hasClose ? "" : quote + "]"),
            sig: "ref[\"" + r.l.name + "\"]",
            desc: "标签引用 · " + (r.text || "失效") + " · " + (LABEL_KIND_TEXT[r.l.target && r.l.target.kind] || "对象"),
            kind: "ref",
          })),
        };
      }
    }
  } catch (e) { /* 引用补全失败时退回普通补全 */ }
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
    // 同一目标再按 Ctrl/Cmd+D:开关语义 → 收起并保留来源行焦点/选区。
    closeCellDetails(cell, { restoreFocus: true });
    return;
  }
  const anchor = (a && objs.root.contains(a)) ? a : objs.source;
  openCellDetails(cell, {
    line: targetLine,
    focus: true,
    origin: state.detailOrigins.get(cellId),
    anchor,
  });
}

function onPointerMove(ev) {
  state.lastPointer = { x: ev.clientX, y: ev.clientY };
}

function onDocMouseDown(ev) {
  const t = ev && ev.target;
  if (t && t.closest) {
    const sec = t.closest("section.cell[data-cell-id]");
    if (sec) {
      state.lastFocusedCell = sec.getAttribute("data-cell-id");
      setTimeout(() => { try { refreshContextBar(true); } catch (e) { /* 忽略 */ } }, 0);
    }
  }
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
  // R2.1:标签管理弹层打开时,Esc 优先关闭它
  const labelsDlg = $("labelsDialog");
  if (labelsDlg && !labelsDlg.classList.contains("hidden")) {
    if (e.key === "Escape") { e.preventDefault(); closeLabelsManager(); return; }
  }
  // R2.2 Ctrl/Cmd+Enter:与顶栏运行按钮同一执行入口;无目标时不拦截浏览器行为。
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === "Enter") {
    const cell = resolveActiveCellForCommand();
    if (!cell) return;
    if (e.repeat) { e.preventDefault(); return; }
    e.preventDefault();
    e.stopPropagation();
    syncCellEditorValue(cell);
    executeCellById(cell.id);
    return;
  }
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

/* ================= R2.1 标签 / 引用 / 图注 / 曲线细化 / 整篇导出 ================= */

const LABEL_KIND_TEXT = { row: "行", formula: "公式", result: "结果", table: "表格", chart: "图形", layer: "图层" };

function cloneJson(v) {
  try { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
}

function docFromResult(out, doc) {
  if (!out || typeof out !== "object") return doc;
  if (out.doc && typeof out.doc === "object") return out.doc;
  if (Array.isArray(out.labels) || out.refBindings || out.captions) return out;
  if (out.result && typeof out.result === "object" && (Array.isArray(out.result.labels) || out.result.refBindings)) return out.result;
  return doc;
}

/* ---------- 文档视图:app 会话态 ↔ refs 纯函数使用的 doc 形状 ---------- */

function applyRefsFromDoc(doc) {
  let labels = [], captions = {}, refBindings = {};
  try {
    const n = (typeof R.normalizeDocRefs === "function") ? R.normalizeDocRefs(doc || {}) : null;
    if (n && typeof n === "object") {
      labels = cloneJson(n.labels) || [];
      captions = cloneJson(n.captions) || {};
      refBindings = cloneJson(n.refBindings) || {};
    }
  } catch (e) { labels = []; captions = {}; refBindings = {}; }
  state.projectLabels = Array.isArray(labels) ? labels : [];
  state.projectCaptions = (captions && typeof captions === "object" && !Array.isArray(captions)) ? captions : {};
  state.refBindings = (refBindings && typeof refBindings === "object" && !Array.isArray(refBindings)) ? refBindings : {};
}

function makeRefDoc() {
  return {
    schema: 1, language: "0.1",
    id: state.taskId || undefined,
    title: state.title || "",
    cells: state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result || null })),
    settings: state.projectSettings || {},
    labels: cloneJson(state.projectLabels || []) || [],
    captions: cloneJson(state.projectCaptions || {}) || {},
    refBindings: cloneJson(state.refBindings || {}) || {},
  };
}

/* 把 refs 操作返回(或就地修改)的 doc 写回 state;返回哪些 cell 源码被改写。 */
function adoptRefDoc(doc) {
  if (!doc || typeof doc !== "object") return { sourceChanged: [] };
  let labels = doc.labels, captions = doc.captions, refBindings = doc.refBindings;
  if (typeof R.normalizeDocRefs === "function") {
    try {
      const n = R.normalizeDocRefs(doc);
      if (n && typeof n === "object") {
        if (n.labels !== undefined) labels = n.labels;
        if (n.captions !== undefined) captions = n.captions;
        if (n.refBindings !== undefined) refBindings = n.refBindings;
      }
    } catch (e) { /* 保留原始值 */ }
  }
  if (Array.isArray(labels)) state.projectLabels = cloneJson(labels) || [];
  if (captions && typeof captions === "object" && !Array.isArray(captions)) state.projectCaptions = Object.assign({}, cloneJson(captions) || {});
  if (refBindings && typeof refBindings === "object" && !Array.isArray(refBindings)) state.refBindings = Object.assign({}, cloneJson(refBindings) || {});
  const changed = [];
  if (Array.isArray(doc.cells)) {
    for (const dc of doc.cells) {
      if (!dc || dc.id === undefined || dc.id === null) continue;
      const c = state.cells.find((x) => x.id === String(dc.id));
      if (c && typeof dc.source === "string" && dc.source !== c.source) { c.source = dc.source; changed.push(c.id); }
    }
  }
  return { sourceChanged: changed };
}

function cssEsc(v) {
  try { if (typeof CSS !== "undefined" && CSS.escape) return CSS.escape(String(v)); } catch (e) { /* 降级 */ }
  return String(v).replace(/(["\\])/g, "\\$1");
}

/* 文本被改写(标签重命名/重新绑定)后,按公共前后缀把光标位置映射到新文本 */
function remapSelection(oldText, newText, start, end) {
  const a = String(oldText == null ? "" : oldText), b = String(newText == null ? "" : newText);
  let p = 0;
  const m = Math.min(a.length, b.length);
  while (p < m && a[p] === b[p]) p++;
  let sfx = 0;
  while (sfx < m - p && a[a.length - 1 - sfx] === b[b.length - 1 - sfx]) sfx++;
  const aMidEnd = a.length - sfx, bMidEnd = b.length - sfx;
  const map = (pos) => {
    const x = Math.max(0, Math.min(a.length, Number(pos) || 0));
    if (x <= p) return x;
    if (x >= aMidEnd) return Math.max(0, Math.min(b.length, x + (bMidEnd - aMidEnd)));
    return bMidEnd;
  };
  return [map(start), map(end)];
}

function refreshSourceDom(cellId, oldSource) {
  const c = state.cells.find((x) => x.id === cellId);
  if (!c) return;
  const objs = state.cellEls.get(cellId);
  if (!objs || !objs.source) return;
  const ta = objs.source;
  if (ta.value === c.source) return;
  const focused = document.activeElement === ta;
  let s = ta.selectionStart, e = ta.selectionEnd;
  if (focused && typeof oldSource === "string") {
    try { const r = remapSelection(oldSource, c.source, s, e); s = r[0]; e = r[1]; } catch (err) { /* 忽略 */ }
  }
  ta.value = c.source;
  if (focused) {
    try { ta.setSelectionRange(Math.max(0, Math.min(s, c.source.length)), Math.max(0, Math.min(e, c.source.length))); } catch (err) { /* 忽略 */ }
  }
  try { autoResize(ta); } catch (err) { /* 忽略 */ }
  if (state.lastCaret && state.lastCaret.cellId === cellId) {
    state.lastCaret = { cellId: cellId, start: ta.selectionStart, end: ta.selectionEnd, line: lineAtOffset(maskSource(ta.value), ta.selectionStart) };
  }
}

/* 源码编辑时按 ref token 出现顺序同步 refBindings["src:<cellId>"] */
function syncSourceRefs(cell) {
  if (!cell || typeof R.bindSource !== "function") return;
  try {
    const doc = makeRefDoc();
    const out = R.bindSource(doc, cell.id, cell.source);
    const nv = docFromResult(out, doc);
    if (nv && nv.refBindings && typeof nv.refBindings === "object") state.refBindings = Object.assign({}, cloneJson(nv.refBindings) || {});
  } catch (e) { /* 引用绑定失败不影响输入/计算 */ }
}

/* 所有被 refBindings 引用的 labelId(含已失效的旧 id):新标签 id 绝不复用这些,避免旧引用被静默接管。 */
function collectBindingLabelIds(bindings) {
  const out = new Set();
  const rb = bindings && typeof bindings === "object" ? bindings : {};
  for (const k of Object.keys(rb)) {
    const arr = rb[k];
    if (!Array.isArray(arr)) continue;
    for (const b of arr) { if (b && b.labelId != null && b.labelId !== "") out.add(String(b.labelId)); }
  }
  return out;
}

/* 把全部图注/源码块里的 refBindings 按当前标签表对齐:
 *  - 旧的非空 labelId(含失效)原样保留 → 删除后新建同名绝不接管;
 *  - 旧的 null 占位(前向文字引用)在标签出现后升级为显式 id;
 *  - 普通文本不动。 */
function reconcileAllRefBindings() {
  if (typeof R.reconcileBindings !== "function") return false;
  try {
    const labels = state.projectLabels || [];
    const old = state.refBindings || {};
    const next = {};
    const doBlock = (key, text) => {
      const oldB = Array.isArray(old[key]) ? old[key] : [];
      let nb = oldB;
      try { nb = R.reconcileBindings(String(text == null ? "" : text), oldB, labels) || []; } catch (e) { nb = oldB; }
      if (nb.length || oldB.length) next[key] = nb;
    };
    for (const cellId of Object.keys(state.projectCaptions || {})) {
      doBlock("caption:" + cellId, state.projectCaptions[cellId]);
    }
    for (const c of state.cells) doBlock("src:" + c.id, c.source);
    for (const k of Object.keys(old)) {
      if (Object.prototype.hasOwnProperty.call(next, k)) continue;
      if (k.indexOf("src:") === 0 || k.indexOf("caption:") === 0) continue;
      next[k] = cloneJson(old[k]);
    }
    const before = JSON.stringify(old);
    const after = JSON.stringify(next);
    if (before !== after) { state.refBindings = next; return true; }
  } catch (e) { /* 绑定对齐失败不阻塞 */ }
  return false;
}

/* ---------- 引用解析/导航/回跳 ---------- */

function refTokensOf(text) {
  try { return (typeof R.parseRefTokens === "function" ? R.parseRefTokens(text) : []) || []; } catch (e) { return []; }
}

function blockCellIdOf(blockKey) {
  const k = String(blockKey || "");
  if (k.indexOf("caption:") === 0) return k.slice(8);
  if (k.indexOf("src:") === 0) return k.slice(4);
  return "";
}

function captionTextOf(cellId) {
  const v = state.projectCaptions ? state.projectCaptions[cellId] : "";
  return typeof v === "string" ? v : "";
}

/* 图注/表注输入区:已有注(含空串)→ 显示;无注的旧任务不增加任何布局高度(旧 R2 页面几何保持不变),
 * 通过结果动作条上的「加图注/加表注」按需创建。 */
function hasCaptionEntry(cellId) {
  return !!(state.projectCaptions && Object.prototype.hasOwnProperty.call(state.projectCaptions, cellId));
}

function startCaptionEditing(cell) {
  if (!cell) return;
  if (!hasCaptionEntry(cell.id)) {
    state.projectCaptions[cell.id] = "";
    setCaptionBinding(cell);
  }
  try { updateAllResults(); } catch (e) { /* 忽略 */ }
  const objs = state.cellEls.get(cell.id);
  let inp = null;
  try { inp = objs ? objs.result.querySelector('.r2-caption-input[data-cell-id="' + cssEsc(cell.id) + '"]') : null; } catch (e2) { inp = null; }
  if (inp) {
    try { inp.scrollIntoView({ block: "nearest" }); } catch (e3) { /* 忽略 */ }
    try { inp.focus(); } catch (e4) { /* 忽略 */ }
  }
  scheduleDraft();
}

function blockTextOf(blockKey) {
  const k = String(blockKey || "");
  if (k.indexOf("caption:") === 0) return captionTextOf(k.slice(8));
  if (k.indexOf("src:") === 0) {
    const c = state.cells.find((x) => x.id === k.slice(4));
    return c ? c.source : "";
  }
  return "";
}

function resolveTokensFor(blockKey, textOverride) {
  const text = textOverride !== undefined ? textOverride : blockTextOf(blockKey);
  if (typeof R.resolveRefText !== "function") return [];
  try {
    const arr = R.resolveRefText(makeRefDoc(), blockKey, text);
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function fallbackResolved(name, reason) {
  const nm = name || "?";
  return { name: nm, labelId: "", ok: false, display: "失效引用:" + nm, kind: "", cellId: "", layerId: "", reason: reason || "无法解析引用" };
}

function normResolved(it, fallbackName) {
  if (!it || typeof it !== "object") return fallbackResolved(fallbackName);
  const name = it.name || fallbackName || "?";
  const display = it.display != null ? it.display : (it.text != null ? it.text : ("引用:" + name));
  return Object.assign({}, it, {
    name: name,
    display: String(display),
    ok: !!it.ok,
    reason: it.reason != null ? String(it.reason) : "",
  });
}

function resolveFor(blockKey, index, textOverride) {
  const arr = resolveTokensFor(blockKey, textOverride);
  const i = Number(index);
  if (Number.isFinite(i) && i >= 0 && arr[i] !== undefined) return normResolved(arr[i], "");
  let name = "";
  try { const toks = refTokensOf(textOverride !== undefined ? textOverride : blockTextOf(blockKey)); if (toks[i]) name = toks[i].name; } catch (e) { /* 忽略 */ }
  return fallbackResolved(name, "引用未绑定到任何标签");
}

function refHoverTitle(it) {
  const name = it && (it.labelName || it.name) ? (it.labelName || it.name) : "?";
  if (!it || !it.ok) return "失效引用:" + name + (it && it.reason ? " — " + it.reason : "") + " · 点击重新绑定";
  const kind = (it.kind || "").toLowerCase();
  let s = (it.display || name) + " · 标签「" + name + "」";
  if (kind === "layer") {
    const ly = chartLayersFor(it.cellId).find((x) => x.id === it.layerId);
    if (ly) s += " · 图层 " + (ly.name || ly.id);
  }
  const target = state.cells.find((c) => c.id === it.cellId);
  if (target) {
    const src = String(target.source || "").replace(/\s+/g, " ").trim();
    if (src) s += " · 源文: " + truncate(src, 56);
    const cap = captionTextOf(target.id);
    if (cap) s += " · 注: " + truncate(cap.replace(/\s+/g, " "), 46);
  }
  return s + " · 点击跳转";
}

function ensureRefBackButton() {
  let b = $("btnRefBack");
  if (!b) {
    b = el("button", "r2-ref-back hidden", "↩ 返回来源");
    b.id = "btnRefBack";
    b.type = "button";
    b.title = "返回点击引用前的滚动位置与输入焦点";
    b.setAttribute("aria-label", "返回来源");
    b.addEventListener("mousedown", (ev) => { ev.preventDefault(); });
    b.addEventListener("click", () => { backToRefOrigin(); });
    document.body.appendChild(b);
  }
  return b;
}

function showRefBack(show) {
  const b = ensureRefBackButton();
  b.classList.toggle("hidden", !show);
}

function clearRefHighlights() {
  try {
    document.querySelectorAll(".r2-ref-highlight").forEach((n) => { n.classList.remove("r2-ref-highlight"); n.removeAttribute("data-ref-highlight"); });
    document.querySelectorAll("[data-ref-highlight]").forEach((n) => { if (!n.classList.contains("r2-ref-highlight")) n.removeAttribute("data-ref-highlight"); });
    document.querySelectorAll(".r2-ref-target").forEach((n) => n.classList.remove("r2-ref-target"));
    document.querySelectorAll(".r2-ref-target-layer").forEach((n) => n.classList.remove("r2-ref-target-layer"));
  } catch (e) { /* 忽略 */ }
}

let refHighlightTimer = null;
function setRefHighlightTimer(fn, ms) {
  clearTimeout(refHighlightTimer);
  refHighlightTimer = setTimeout(() => {
    refHighlightTimer = null;
    try { fn(); } catch (e) { /* 忽略 */ }
  }, ms || 2400);
}

function navigateRef(blockKey, index, ev) {
  const originCellId = blockCellIdOf(blockKey);
  const token = normResolved(resolveFor(blockKey, index), "");
  const anchor = ev && (ev.currentTarget || ev.target) ? (ev.currentTarget || ev.target) : null;
  if (!token.ok) {
    toast("引用失效:" + token.name + (token.reason ? "(" + token.reason + ")" : ""));
    openRebindPopover(anchor, blockKey, index);
    return;
  }
  const target = state.cells.find((c) => c.id === token.cellId);
  if (!target) {
    toast("目标已不存在:" + (token.display || token.name));
    openRebindPopover(anchor, blockKey, index);
    return;
  }
  const objs = state.cellEls.get(target.id);
  if (!objs) { toast("目标尚未显示,请稍后重试"); return; }
  state.refOrigin = { blockKey: blockKey, cellId: originCellId, scrollY: Math.max(0, window.scrollY || 0), index: Number(index) || 0 };
  showRefBack(true);
  clearRefHighlights();
  try { objs.root.scrollIntoView({ block: "center" }); } catch (e) { try { objs.root.scrollIntoView(); } catch (e2) { /* 忽略 */ } }
  objs.root.classList.add("r2-ref-highlight");
  objs.root.setAttribute("data-ref-highlight", "1");
  const kind = String(token.kind || "").toLowerCase();
  if (kind === "table" || kind === "chart" || kind === "layer") {
    const host = objs.result.querySelector(".r2-host") || objs.result;
    try { host.classList.add("r2-ref-target"); host.setAttribute("data-ref-highlight", "1"); } catch (e3) { /* 忽略 */ }
  }
  if (kind === "layer") {
    const applyLayer = () => {
      let hit = false;
      objs.result.querySelectorAll("[data-layer-id]").forEach((le) => {
        if (le.getAttribute("data-layer-id") === token.layerId) { le.classList.add("r2-ref-target-layer"); hit = true; }
      });
      try { const row = Array.from(objs.details.querySelectorAll("[data-layer-id]")).find((x) => x.getAttribute("data-layer-id") === token.layerId); if (row) row.classList.add("r2-ref-target-layer"); } catch (e4) { /* 忽略 */ }
      return hit;
    };
    if (!applyLayer()) {
      // 结果区可能尚未重建(例如刚切换):稍后再试一次
      setTimeout(() => { try { applyLayer(); } catch (e5) { /* 忽略 */ } }, 80);
    }
  }
  setRefHighlightTimer(() => { clearRefHighlights(); }, 2800);
}

function backToRefOrigin() {
  const o = state.refOrigin;
  clearRefHighlights();
  state.refOrigin = null;
  showRefBack(false);
  if (!o) return;
  try { window.scrollTo(0, Math.max(0, Number(o.scrollY) || 0)); } catch (e) { /* 忽略 */ }
  const cell = state.cells.find((c) => c.id === o.cellId);
  if (!cell) return;
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  const key = String(o.blockKey || "");
  if (key.indexOf("caption:") === 0) {
    let inp = null;
    try { inp = objs.result.querySelector('.r2-caption-input[data-cell-id="' + cssEsc(cell.id) + '"]'); } catch (e2) { inp = null; }
    if (inp) {
      try { inp.focus({ preventScroll: true }); } catch (e3) { try { inp.focus(); } catch (e4) { /* 忽略 */ } }
      try { const t = refTokensOf(inp.value)[Number(o.index) || 0]; if (t) inp.setSelectionRange(t.start, t.end); } catch (e5) { /* 忽略 */ }
      return;
    }
  }
  if (key.indexOf("src:") === 0) {
    try { objs.source.focus({ preventScroll: true }); } catch (e6) { try { objs.source.focus(); } catch (e7) { /* 忽略 */ } }
    try {
      const t = refTokensOf(cell.source)[Number(o.index) || 0];
      if (t) objs.source.setSelectionRange(t.start, t.end);
      else { const pos = objs.source.value.length; objs.source.setSelectionRange(pos, pos); }
    } catch (e8) { /* 忽略 */ }
    state.lastCaret = { cellId: cell.id, start: objs.source.selectionStart, end: objs.source.selectionEnd, line: lineAtOffset(maskSource(objs.source.value), objs.source.selectionStart) };
    state.lastFocusedCell = cell.id;
    return;
  }
  try { objs.source.focus({ preventScroll: true }); } catch (e9) { /* 忽略 */ }
}

/* 重新绑定失效引用:点失效 chip / 引用失效提示时弹出标签选择 */
function openRebindPopover(anchor, blockKey, index) {
  if (!anchor || typeof anchor.getBoundingClientRect !== "function") anchor = document.body;
  const token = normResolved(resolveFor(blockKey, index), "");
  const node = el("div", "pop r2-rebind-pop");
  node.setAttribute("data-rebind-block", blockKey);
  node.setAttribute("data-rebind-index", String(index));
  node.appendChild(el("div", "pop-title", "重新绑定引用" + (token.name ? "「" + token.name + "」" : "")));
  node.appendChild(el("div", "r2-rebind-reason", "失效原因:" + (token.reason || "目标不存在")));
  const labels = (state.projectLabels || []).slice();
  if (!labels.length) {
    node.appendChild(el("div", "det-note", "尚无标签;请先在行详情「标签与引用」中添加标签。"));
  }
  const oldKind = token.kind || ((labels.find((l) => l.id === token.labelId || l.name === token.name) || {}).target || {}).kind || "";
  let num = new Map();
  try { num = computeRefNumbering(); } catch (e) { num = new Map(); }
  labels.sort((a, b) => {
    const ra = a.target && a.target.kind === oldKind ? 0 : 1;
    const rb = b.target && b.target.kind === oldKind ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return 0;
  });
  const sel = document.createElement("select");
  sel.className = "r2-rebind-select";
  sel.setAttribute("aria-label", "可重新绑定的标签");
  if (!labels.length) { const op = document.createElement("option"); op.value = ""; op.textContent = "(尚无标签)"; sel.appendChild(op); }
  for (const l of labels) {
    const info = num.get(String(l.id));
    const op = document.createElement("option");
    op.value = l.id;
    op.textContent = l.name + " — " + (info && info.valid ? info.text : "失效") + " · " + (LABEL_KIND_TEXT[(l.target || {}).kind] || "对象");
    if (l.id === token.labelId) op.selected = true;
    sel.appendChild(op);
  }
  node.appendChild(sel);
  const actions = el("div", "pop-actions");
  const okBtn = el("button", "btn primary r2-rebind-ok", "重新绑定");
  okBtn.type = "button";
  okBtn.disabled = !labels.length;
  okBtn.addEventListener("click", () => {
    const labelId = sel.value;
    if (!labelId) { toast("没有可绑定的标签"); return; }
    closeMenus();
    applyRefRebind(blockKey, index, labelId);
  });
  const cancel = el("button", "btn", "取消");
  cancel.type = "button";
  cancel.addEventListener("click", () => closeMenus());
  actions.appendChild(okBtn);
  actions.appendChild(cancel);
  node.appendChild(actions);
  openMenu(anchor, node);
}

function applyRefRebind(blockKey, index, labelId) {
  const oldSources = new Map(state.cells.map((c) => [c.id, c.source]));
  let doc;
  try { doc = makeRefDoc(); } catch (e) { toast("内部状态错误"); return { ok: false }; }
  let out;
  try { out = R.rebindRef(doc, blockKey, index, labelId); }
  catch (e) { toast("重新绑定失败:" + String((e && e.message) || e)); return { ok: false }; }
  if (out && out.ok === false) {
    toast("重新绑定失败" + (out.error || out.reason ? ":" + (out.error || out.reason) : ""));
    return { ok: false, error: String(out.error || out.reason || "") };
  }
  const nv = docFromResult(out, doc);
  let adopted = { sourceChanged: [] };
  try { adopted = adoptRefDoc(nv); } catch (e) { adopted = { sourceChanged: [] }; }
  const changedIds = adopted.sourceChanged.slice();
  for (const id of changedIds) refreshSourceDom(id, oldSources.get(id));
  refreshAfterRefsChanged({ sourceChanged: changedIds }, { run: changedIds.length > 0 });
  // src 块重绑后把焦点/光标放回源文对应 token(保留编辑位置)
  if (String(blockKey).indexOf("src:") === 0) {
    const cell = state.cells.find((c) => c.id === blockCellIdOf(blockKey));
    const objs = cell ? state.cellEls.get(cell.id) : null;
    if (objs) {
      try {
        objs.source.focus({ preventScroll: true });
        const t = refTokensOf(cell.source)[Number(index) || 0];
        if (t) objs.source.setSelectionRange(t.start, t.end);
        state.lastCaret = { cellId: cell.id, start: objs.source.selectionStart, end: objs.source.selectionEnd, line: lineAtOffset(maskSource(objs.source.value), objs.source.selectionStart) };
      } catch (e2) { /* 忽略 */ }
    }
  }
  toast("已重新绑定引用");
  return { ok: true };
}

/* refs 操作后统一刷新:结果区(含 chip/编号/图注)、详情、标签管理、草稿;需要时重跑或提交。 */
function refreshAfterRefsChanged(adopted, opts) {
  opts = opts || {};
  const changed = (adopted && Array.isArray(adopted.sourceChanged)) ? adopted.sourceChanged : [];
  try { updateAllResults(); } catch (e) { /* 忽略 */ }
  try { closeMenus(); } catch (e) { /* 忽略 */ }
  scheduleDraft();
  if (changed.length || opts.run) scheduleRun(true);
  else if (opts.commit !== false) commitCurrent({});
}

/* ---------- 对象类型识别 / 编号 / 图层 ---------- */

function maskedCodeOf(source) {
  try { return maskSource(source || "").masked; } catch (e) { return String(source || "").replace(/#[^\n]*/g, ""); }
}

function sourceLooksLikeChart(source) {
  const code = maskedCodeOf(source).trim();
  return /^(?:[A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*\s*=\s*)?(label\s*\[[^\]]*,\s*)?(scatter|plot|curve|fit)\s*\[/.test(code);
}

function sourceLooksLikeTable(source) {
  const code = maskedCodeOf(source).trim();
  return /^(label\s*\[[^\]]*,\s*)?table\s*\[/.test(code);
}

function sourceHasTopLevelDefinition(source) {
  const code = maskedCodeOf(source);
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === "[" || ch === "(" || ch === "{") depth++;
    else if (ch === "]" || ch === ")" || ch === "}") depth--;
    else if (depth === 0 && ch === ":" && code[i + 1] === "=") return true;
  }
  return false;
}

function isChartCell(cell) {
  if (!cell) return false;
  if (cell.result && cell.result.kind === "scatter") return true;
  return sourceLooksLikeChart(cell.source);
}

function isTableCell(cell) {
  if (!cell) return false;
  if (cell.result && cell.result.kind === "table") return true;
  return sourceLooksLikeTable(cell.source);
}

function isFormulaCell(cell) {
  if (!cell) return false;
  if (cell.result && cell.result.kind === "formula") return true;
  return sourceHasTopLevelDefinition(cell.source);
}

/* 某个图形单元格当前的图层(核心层/覆盖/UI 层),供图层标签与重绑选择 */
function chartLayersFor(cellId) {
  const out = [];
  const seen = new Set();
  const cell = state.cells.find((c) => c.id === cellId);
  const r = cell && cell.result;
  const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
  const ui = sui[cellId] || {};
  const overrides = (ui && ui.layerOverrides && typeof ui.layerOverrides === "object") ? ui.layerOverrides : {};
  const add = (id, name, extra) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(Object.assign({ id: id, name: String(name == null ? id : name) }, extra || {}));
  };
  const resultCurves = (r && Array.isArray(r.curves)) ? r.curves : [];
  for (const cv of resultCurves) {
    if (!cv || !cv.id) continue;
    const ov = overrides[cv.id] || {};
    add(String(cv.id), ov.name || cv.name || cv.legend || cv.expr || cv.id, {
      core: true,
      state: cv.state || "ok",
      removed: !!ov.removed,
      hidden: !!(ov.hidden !== undefined ? ov.hidden : cv.hidden),
    });
  }
  for (const k of Object.keys(overrides)) {
    if (seen.has(k)) continue;
    const ov = overrides[k] || {};
    add(String(k), ov.name || k, { core: true, state: "override", removed: !!ov.removed, hidden: !!ov.hidden });
  }
  if (ui && Array.isArray(ui.layers)) {
    for (const l of ui.layers) {
      if (!l || !l.id) continue;
      add(String(l.id), l.name || l.expr || l.id, { ui: true, state: l.hidden ? "hidden" : "ok", hidden: !!l.hidden });
    }
  }
  return out;
}

function layerNameOfTarget(t) {
  if (!t || t.kind !== "layer") return "";
  const layers = chartLayersFor(t.cellId);
  const ly = layers.find((x) => x.id === t.layerId);
  return ly ? (ly.name || ly.id || "") : String(t.layerId || "");
}

function computeRefNumbering() {
  const out = new Map();
  if (typeof R.computeNumbering !== "function") return out;
  let m = null;
  try { m = R.computeNumbering(state.cells, makeRefDoc()); } catch (e) { return out; }
  if (m instanceof Map || (m && typeof m.forEach === "function" && typeof m.get === "function" && !Array.isArray(m))) {
    m.forEach((v, k) => { out.set(String(k), v); });
  } else if (m && typeof m === "object") {
    for (const k of Object.keys(m)) { if (m[k] && typeof m[k] === "object") out.set(k, m[k]); }
  }
  return out;
}

function numberingInfoOf(labelId) {
  try { return computeRefNumbering().get(String(labelId)) || null; } catch (e) { return null; }
}

function ordinalOfChartCell(cell) {
  let n = 0;
  for (const c of state.cells) {
    if (isChartCell(c)) { n++; if (c.id === (cell && cell.id)) return n; }
  }
  return 1;
}

function ordinalOfTableCell(cell) {
  let n = 0;
  for (const c of state.cells) {
    if (isTableCell(c)) { n++; if (c.id === (cell && cell.id)) return n; }
  }
  return 1;
}

function firstLabelFor(cellId, kind) {
  return (state.projectLabels || []).find((l) => l && l.target && l.target.cellId === cellId && l.target.kind === kind) || null;
}

function labelKindOptionsFor(cell) {
  const out = [{ kind: "row", label: "行" }, { kind: "result", label: "结果" }];
  if (isFormulaCell(cell)) out.push({ kind: "formula", label: "公式" });
  if (isTableCell(cell)) out.push({ kind: "table", label: "表格" });
  if (isChartCell(cell)) out.push({ kind: "chart", label: "图形" });
  if (chartLayersFor(cell.id).length) out.push({ kind: "layer", label: "图层" });
  return out;
}

function refreshLabelsButton() {
  const b = $("btnLabels");
  if (!b) return;
  let orphan = 0;
  try {
    const num = computeRefNumbering();
    for (const l of (state.projectLabels || [])) {
      const info = num.get(String(l.id));
      if (!info || !info.valid) orphan++;
    }
  } catch (e) { orphan = 0; }
  b.textContent = orphan ? "标签(" + orphan + " 失效)" : "标签";
  b.classList.toggle("has-orphans", orphan > 0);
  b.setAttribute("data-orphan-count", String(orphan));
  b.setAttribute("data-label-total", String((state.projectLabels || []).length));
  b.title = orphan ? ("有 " + orphan + " 个失效标签,点击管理/重绑") : "查看全部标签、引用与失效对象";
}

/* ---------- 图注 / 表注 ---------- */

function attachChipDecorations(host, blockKey, resolvedList, indexMap) {
  let chips = [];
  try { chips = Array.from(host.querySelectorAll(".r2-ref-chip")); } catch (e) { chips = []; }
  chips.forEach((chip, i) => {
    const idx = indexMap ? indexMap[i] : i;
    let ri = (idx === undefined || idx === null) ? i : Number(idx);
    if (!isFinite(ri) || ri < 0) ri = i;
    const it = normResolved(resolvedList ? resolvedList[ri] : null, (chip.textContent || "").replace(/^失效引用[:：]/, ""));
    chip.setAttribute("data-ref-block", blockKey);
    chip.setAttribute("data-ref-index", String(ri === undefined || ri === null ? i : ri));
    chip.setAttribute("data-ref-ok", it.ok ? "1" : "0");
    chip.setAttribute("data-ref-name", it.name || "");
    chip.classList.toggle("r2-ref-invalid", !it.ok);
    try { chip.title = refHoverTitle(it); } catch (e) { /* 忽略 */ }
    // 避免 mousedown 抢焦点导致其他行 :focus-within 插入条收起、布局在 mousedown→mouseup 间跳动(点击落空)。
    if (!chip.__r21NoFocus) {
      chip.__r21NoFocus = true;
      chip.addEventListener("mousedown", (ev) => { ev.preventDefault(); });
    }
  });
}

function renderCaptionPreview(previewEl, cell) {
  if (!previewEl) return;
  const text = captionTextOf(cell.id);
  const blockKey = "caption:" + cell.id;
  previewEl.textContent = "";
  delete previewEl.dataset.empty;
  if (!text) { previewEl.dataset.empty = "1"; return; }
  const resolved = resolveTokensFor(blockKey, text);
  try {
    R.renderRefText(previewEl, text, {
      resolve: (token, index) => normResolved(resolved[index], token && token.name),
      onClick: (token, index, ev) => { navigateRef(blockKey, index, ev); },
    });
  } catch (e) {
    previewEl.textContent = text;
  }
  attachChipDecorations(previewEl, blockKey, resolved, null);
}

/* 输入框光标前是否是未完成的 ref["前缀(用于图注/表注补全) */
function captionRefCompletion(value, caret) {
  const v = String(value == null ? "" : value);
  const pos = Math.max(0, Math.min(v.length, typeof caret === "number" && isFinite(caret) ? caret : v.length));
  const before = v.slice(0, pos);
  const m = /ref\s*\[\s*(["'])([^"'\]\n]*)$/.exec(before);
  if (!m) return null;
  const quote = m[1] === "'" ? "'" : '"';
  const prefix = m[2];
  const after = v.slice(pos);
  const hasClose = new RegExp("^\\s*" + (quote === "'" ? "'" : '\\"') + "\\s*\\]").test(after);
  return { quote: quote, prefix: prefix, prefixStart: pos - prefix.length, hasClose: hasClose };
}

function setCaptionBinding(cell) {
  if (!cell || typeof R.bindCaption !== "function") return;
  try {
    const doc = makeRefDoc();
    const out = R.bindCaption(doc, cell.id, captionTextOf(cell.id));
    const nv = docFromResult(out, doc);
    if (nv && nv.captions && typeof nv.captions === "object") state.projectCaptions = Object.assign({}, cloneJson(nv.captions) || {});
    if (nv && nv.refBindings && typeof nv.refBindings === "object") state.refBindings = Object.assign({}, cloneJson(nv.refBindings) || {});
  } catch (e) { /* 绑定失败仍保留文本 */ }
}

function refreshScatterMeta(cell) {
  try {
    const h = cell && cell._r2Scatter;
    if (h && typeof h.setMeta === "function") h.setMeta(figureMetaFor(cell));
  } catch (e) { /* C 未提供 setMeta 时无影响 */ }
}

function buildCaptionWidget(box, cell, kind) {
  const isTable = kind === "table";
  const wrap = el("div", "r2-caption r2-caption-" + kind);
  wrap.setAttribute("data-cell-id", cell.id);
  wrap.setAttribute("data-caption-kind", kind);
  const lab = el("label", "r2-caption-label", isTable ? "表注" : "图注");
  const inputId = "cap_" + cell.id;
  try { lab.setAttribute("for", inputId); } catch (e) { /* 忽略 */ }
  const ta = document.createElement("textarea");
  ta.className = "r2-caption-input";
  ta.id = inputId;
  ta.rows = 2;
  ta.setAttribute("data-cell-id", cell.id);
  ta.setAttribute("aria-label", isTable ? "表注" : "图注");
  ta.placeholder = "输入" + (isTable ? "表注" : "图注") + "，可写 ref[\"名称\"]";
  ta.spellcheck = false;
  ta.value = captionTextOf(cell.id);
  const preview = el("div", "r2-caption-preview");
  preview.setAttribute("data-cell-id", cell.id);
  preview.setAttribute("aria-live", "polite");
  const sugg = el("div", "r2-caption-suggestions hidden");
  sugg.setAttribute("role", "listbox");
  sugg.setAttribute("aria-label", "标签补全");
  wrap.appendChild(lab);
  wrap.appendChild(ta);
  wrap.appendChild(preview);
  wrap.appendChild(sugg);
  box.appendChild(wrap);

  const st = { open: false, items: [], active: 0, prefixStart: 0, prefix: "", quote: '"', hasClose: false };

  function hideSugg() {
    st.open = false;
    sugg.classList.add("hidden");
    sugg.textContent = "";
  }

  function renderSugg() {
    sugg.textContent = "";
    if (!st.open || !st.items.length) { suggestHide(); return; }
    sugg.classList.remove("hidden");
    for (let i = 0; i < st.items.length; i++) {
      const l = st.items[i];
      const info = numberingInfoOf(l.id);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "r2-caption-suggestion" + (i === st.active ? " active" : "");
      b.setAttribute("role", "option");
      b.setAttribute("data-label-name", l.name);
      b.textContent = l.name + " — " + (info && info.valid ? info.text : "失效");
      b.addEventListener("mousedown", (ev) => { ev.preventDefault(); acceptSuggestion(i); });
      sugg.appendChild(b);
    }
  }

  function suggestHide() { hideSugg(); }

  function updateSuggestions() {
    if (ta.dataset.composing === "1") { hideSugg(); return; }
    const ctx = captionRefCompletion(ta.value, ta.selectionStart);
    if (!ctx) { hideSugg(); return; }
    const low = ctx.prefix.toLowerCase();
    const labels = (state.projectLabels || []).filter((l) => l && l.name && String(l.name).toLowerCase().startsWith(low));
    if (!labels.length) { hideSugg(); return; }
    let num = new Map();
    try { num = computeRefNumbering(); } catch (e) { num = new Map(); }
    labels.sort((a, b) => ((num.get(String(a.id)) || {}).valid ? 0 : 1) - ((num.get(String(b.id)) || {}).valid ? 0 : 1));
    st.open = true;
    st.items = labels.slice(0, 12);
    st.active = 0;
    st.prefixStart = ctx.prefixStart;
    st.prefix = ctx.prefix;
    st.quote = ctx.quote;
    st.hasClose = ctx.hasClose;
    renderSugg();
  }

  function acceptSuggestion(i) {
    const item = st.items[i];
    if (!item) return;
    const insert = item.name + (st.hasClose ? "" : st.quote + "]");
    const caret = ta.selectionStart;
    ta.setRangeText(insert, Math.min(st.prefixStart, caret), caret, "end");
    hideSugg();
    state.projectCaptions[cell.id] = ta.value;
    setCaptionBinding(cell);
    renderCaptionPreview(preview, cell);
    refreshScatterMeta(cell);
    scheduleDraft();
    commitCurrent({});
  }

  ta.addEventListener("input", () => {
    state.projectCaptions[cell.id] = ta.value;
    setCaptionBinding(cell);
    renderCaptionPreview(preview, cell);
    refreshScatterMeta(cell);
    updateSuggestions();
    scheduleDraft();
  });
  ta.addEventListener("change", () => { commitCurrent({}); });
  ta.addEventListener("blur", () => { hideSugg(); });
  ta.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229 || ta.dataset.composing === "1") return;
    if (!st.open) return;
    if (e.key === "Tab") { e.preventDefault(); acceptSuggestion(st.active); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); st.active = (st.active + 1) % st.items.length; renderSugg(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); st.active = (st.active - 1 + st.items.length) % st.items.length; renderSugg(); return; }
    if (e.key === "Escape") { e.preventDefault(); hideSugg(); e.__cmCompletionClosed = true; return; }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); acceptSuggestion(st.active); return; }
  });
  ta.addEventListener("compositionstart", () => { ta.dataset.composing = "1"; hideSugg(); });
  ta.addEventListener("compositionend", () => { ta.dataset.composing = "0"; updateSuggestions(); });
  renderCaptionPreview(preview, cell);
  return { root: wrap, input: ta, preview: preview };
}

function restoreCaptionFocusIn(box, info) {
  if (!info) return;
  let inp = null;
  try { inp = box.querySelector('.r2-caption-input[data-cell-id="' + cssEsc(info.cellId) + '"]'); } catch (e) { inp = null; }
  if (!inp) return;
  try { inp.focus({ preventScroll: true }); } catch (e) { try { inp.focus(); } catch (e2) { /* 忽略 */ } }
  try {
    const s = Math.max(0, Math.min(inp.value.length, Number(info.start) || 0));
    const en = Math.max(s, Math.min(inp.value.length, Number(info.end) || s));
    inp.setSelectionRange(s, en);
  } catch (e3) { /* 忽略 */ }
}

/* ---------- 注释 / 正文引用块 ---------- */

function buildCommentExcerpt(mask, linesArr) {
  const parts = [];
  let base = 0;
  for (const l of linesArr) {
    const raw = String(l.raw || "");
    const hash = raw.indexOf("#");
    if (hash < 0) continue;
    let txt = raw.slice(hash + 1);
    const lm = /^[ \t]?/.exec(txt);
    const lead = lm ? lm[0].length : 0;
    txt = txt.replace(/^[ \t]?/, "").replace(/[ \t]+$/, "");
    const srcBase = (Number(l.start) || 0) + hash + 1 + lead;
    parts.push({ text: txt, base: base, srcBase: srcBase });
    base += txt.length + 1;
  }
  return { text: parts.map((p) => p.text).join("\n"), parts: parts };
}

function commentProseInfo(cell) {
  if (!cell) return null;
  let mask;
  try { mask = maskSource(cell.source || ""); } catch (e) { return null; }
  const nonBlank = mask.lines.filter((l) => !l.blank);
  if (!nonBlank.length) return null;
  const pure = nonBlank.every((l) => l.codeBlank);
  if (pure) {
    const ex = buildCommentExcerpt(mask, mask.lines.filter((l) => l.commentText !== null && !l.blank));
    return { pure: true, excerpt: ex };
  }
  const segs = [];
  for (const l of mask.lines) {
    if (l.commentText === null || l.blank) continue;
    if (refTokensOf(l.commentText).length) segs.push(l);
  }
  if (!segs.length) return null;
  return { pure: false, excerpt: buildCommentExcerpt(mask, segs) };
}

/* ---------- 表达式标签对账(成功 run 后;编辑器标签保留不动) ---------- */

function makeExprLabelId(used) {
  let n = 1;
  while (used.has("lbl_" + n)) n++;
  return "lbl_" + n;
}

function reconcileExprLabels(reported, payload) {
  if (!Array.isArray(reported)) return false;
  const before = JSON.stringify(state.projectLabels || []);
  const prev = (state.projectLabels || []).filter((l) => l && l.target && l.id).map((l) => cloneJson(l));
  // 新 expr 标签 id 也要避开「仍被 refBindings 引用的失效旧 id」,否则源里删了再同名重建会接管旧引用。
  const usedIds = new Set(prev.map((l) => String(l.id)).concat(Array.from(collectBindingLabelIds(state.refBindings))));
  const liveCellIds = new Set(state.cells.map((c) => c.id));
  // 本次 run 请求里作为 manifest 发送的编辑器标签:内核也会把它们原样放回 data.labels。
  // 这些名字不属于「表达式标签对账」:既不因未出现而删除,也不因出现而改成 expr 或被新建覆盖。
  const manifestNames = new Set();
  if (payload && Array.isArray(payload.labels)) {
    for (const m of payload.labels) { if (m && m.name) manifestNames.add(String(m.name)); }
  }
  // 规范化内核报告(兼容 cell/cellId/cell_id 与 layerId/layer_id);目标行不存在的报告忽略(不新建)
  const norm = [];
  for (const r of reported) {
    if (!r || typeof r !== "object") continue;
    const name = String(r.name == null ? "" : r.name).trim();
    let cellId = r.cell != null ? r.cell : (r.cellId != null ? r.cellId : (r.cell_id != null ? r.cell_id : ""));
    cellId = String(cellId == null ? "" : cellId);
    const kind = String(r.kind || "result");
    const layerId = r.layerId != null ? String(r.layerId) : (r.layer_id != null ? String(r.layer_id) : "");
    if (!name || !cellId || !liveCellIds.has(cellId)) continue;
    norm.push({ name: name, cellId: cellId, kind: kind, layerId: layerId });
  }
  const reportedByName = new Map();
  // 只把「不在 manifest 中」的报告当作源文表达式标签(manifest 标签由编辑器维护,保持 origin/target 不动)
  for (const r of norm) {
    if (manifestNames.has(r.name)) continue;
    if (!reportedByName.has(r.name)) reportedByName.set(r.name, r);
  }
  const prevByName = new Map();
  for (const l of prev) prevByName.set(l.name, l);
  const assigned = new Map();
  // 1) 按原顺序复用已有标签(同目标单元格 → 复用 id;expr 标签同步 target/kind,origin→expr)
  for (const l of prev) {
    const r = reportedByName.get(l.name);
    if (!r) continue;
    if (manifestNames.has(l.name) || (l.origin || "") !== "expr") continue; // 编辑器/manifest 标签不翻转
    const tCell = l.target && l.target.cellId;
    if (tCell === r.cellId) {
      const target = { cellId: r.cellId, kind: r.kind || ((l.target && l.target.kind) || "result") };
      if (r.layerId) target.layerId = r.layerId;
      else if (r.kind === "layer" && l.target && l.target.layerId) target.layerId = l.target.layerId;
      assigned.set(l.id, Object.assign({}, l, { target: target, origin: "expr" }));
    } else if ((l.origin || "") === "expr") {
      const target = { cellId: r.cellId, kind: r.kind || "result" };
      if (r.layerId) target.layerId = r.layerId;
      assigned.set(l.id, Object.assign({}, l, { target: target, origin: "expr" }));
    }
    // 编辑器标签与报告同名但目标不同:保留编辑器标签(不创建重名)
  }
  const final = [];
  const keptNames = new Set();
  for (const l of prev) {
    if (assigned.has(l.id)) { final.push(assigned.get(l.id)); keptNames.add(l.name); continue; }
    if ((l.origin || "") === "expr" && !manifestNames.has(l.name) && !reportedByName.has(l.name)) {
      // 源中已删的 expr 标签 → 删除条目(引用随 labelId 失效)
      continue;
    }
    final.push(l);
    keptNames.add(l.name);
  }
  // 2) 源中新出现的表达式标签:创建 origin:"expr"(id 取首个未用 lbl_<n>)
  for (const r of norm) {
    if (reportedByName.get(r.name) !== r) continue;
    if (manifestNames.has(r.name)) continue;
    if (prevByName.has(r.name) || keptNames.has(r.name)) continue;
    const id = makeExprLabelId(usedIds);
    usedIds.add(id);
    const target = { cellId: r.cellId, kind: r.kind || "result" };
    if (r.layerId) target.layerId = r.layerId;
    final.push({ id: id, name: r.name, target: target, origin: "expr" });
    keptNames.add(r.name);
  }
  state.projectLabels = final;
  const changed = before !== JSON.stringify(state.projectLabels);
  if (changed) reconcileAllRefBindings();
  return changed;
}

/* ---------- 复制组:行 + 图层(+override) + 标签 + 图注/正文引用 ----------
 * 组内标签换新 id/唯一新名,组内引用跟随副本;组外标签 id 保持不变(仍指原对象)。
 * 纯映射由 refs.remapRefsForGroupCopy 完成;页面复制 settings/UI 图层并重映射 layerId。 */
function nextFreeUiLayerId() {
  let maxN = 0;
  const see = (v) => { const m = /^u_(\d+)$/.exec(String(v == null ? "" : v)); if (m) maxN = Math.max(maxN, parseInt(m[1], 10)); };
  const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
  for (const cid of Object.keys(sui)) {
    const ui = sui[cid] || {};
    for (const l of (Array.isArray(ui.layers) ? ui.layers : [])) see(l && l.id);
    for (const k of Object.keys(ui.layerOverrides || {})) see(k);
  }
  for (const l of (state.projectLabels || [])) if (l && l.target && l.target.layerId) see(l.target.layerId);
  return () => "u_" + (++maxN);
}

function freshGroupLabelIdFactory() {
  const used = new Set((state.projectLabels || []).map((l) => String(l && l.id)));
  for (const arr of Object.values(state.refBindings || {})) {
    if (!Array.isArray(arr)) continue;
    for (const b of arr) if (b && b.labelId) used.add(String(b.labelId));
  }
  let n = 1;
  while (used.has("lbl_" + n)) n++;
  return () => {
    while (used.has("lbl_" + n)) n++;
    const id = "lbl_" + n;
    used.add(id);
    n++;
    return id;
  };
}

function freshGroupLabelName(base, usedNames) {
  let clean = String(base == null ? "标签" : base).trim().replace(/[^\u3400-\u9fffA-Za-z0-9_-]+/gu, "_").replace(/^_+|_+$/g, "");
  if (!clean) clean = "标签";
  let cand = clean + "_副本";
  if (!usedNames.has(cand)) { usedNames.add(cand); return cand; }
  let k = 2;
  while (usedNames.has(cand + "_" + k)) k++;
  cand = cand + "_" + k;
  usedNames.add(cand);
  return cand;
}

function copyGroupForCell(cellId) {
  try {
    const idx = state.cells.findIndex((c) => c.id === cellId);
    const cell = idx >= 0 ? state.cells[idx] : null;
    if (!cell) { toast("复制组失败:找不到当前行"); return { ok: false }; }
    const oldId = cell.id;
    const groupLabels = (state.projectLabels || []).filter((l) => l && l.target && l.target.cellId === oldId).map((l) => cloneJson(l));
    const groupCaptions = {};
    if (state.projectCaptions && typeof state.projectCaptions[oldId] === "string" && state.projectCaptions[oldId] !== "") groupCaptions[oldId] = state.projectCaptions[oldId];
    const groupBindings = {};
    for (const [k, arr] of Object.entries(state.refBindings || {})) {
      if (k === "caption:" + oldId || k === "src:" + oldId) groupBindings[k] = cloneJson(arr) || [];
    }
    // 若源文有 label["名", …] 定义但当前 projectLabels 尚未登记(例如刚输入未成功运行),复制会造成重名;
    // 先拒绝并提示,用户运行成功后再复制。
    const defs = [];
    try {
      const re = /label\s*\[\s*(["'])([^"'\n]*)\1\s*,/g;
      const mask = maskedCodeOf(cell.source);
      let m;
      while ((m = re.exec(mask))) defs.push(m[2]);
    } catch (e) { /* 忽略 */ }
    for (const nm of defs) {
      if (!groupLabels.some((l) => l.name === nm)) {
        toast("复制组:源文标签「" + nm + "」尚未登记;请先成功运行一次再复制");
        return { ok: false, error: "untracked_label" };
      }
    }
    // UI 设置/图层映射
    const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
    const oldUI = (sui[oldId] && typeof sui[oldId] === "object") ? cloneJson(sui[oldId]) : null;
    const nextLayerId = nextFreeUiLayerId();
    const layerMap = {};
    const layerNames = new Map();
    if (oldUI && Array.isArray(oldUI.layers)) {
      for (const ly of oldUI.layers) {
        if (!ly || !ly.id) continue;
        layerMap[String(ly.id)] = nextLayerId();
        layerNames.set(String(ly.id), ly.name || ly.expr || ly.id);
      }
    }
    if (oldUI && oldUI.layerOverrides && typeof oldUI.layerOverrides === "object") {
      for (const k of Object.keys(oldUI.layerOverrides)) {
        if (k.startsWith(oldId + ":")) layerMap[k] = null; // 核心层 id 前缀随 cellId 改;稍后填
      }
    }
    // 标签:新 id + 唯一新名
    const usedNames = new Set((state.projectLabels || []).map((l) => l && l.name).filter(Boolean));
    const nextLabelId = freshGroupLabelIdFactory();
    const labelMap = {};
    for (const l of groupLabels) labelMap[l.id] = { id: nextLabelId(), name: freshGroupLabelName(l.name, usedNames) };
    const nc = makeCell(cell.source);
    const newId = nc.id;
    // mapping: cell + labels + layers(UI + 核心 `<oldId>:curve:n` → `<newId>:curve:n`)
    const mapping = {};
    mapping[oldId] = newId;
    for (const [oldLid, v] of Object.entries(labelMap)) mapping[oldLid] = v;
    for (const k of Object.keys(layerMap)) {
      if (layerMap[k] == null) layerMap[k] = k.startsWith(oldId + ":") ? newId + k.slice(oldId.length) : k;
      mapping[k] = layerMap[k];
    }
    let newUI = null;
    if (oldUI) {
      newUI = cloneJson(oldUI);
      if (Array.isArray(newUI.layers)) for (const ly of newUI.layers) if (ly && ly.id && layerMap[String(ly.id)]) ly.id = layerMap[String(ly.id)];
      if (newUI.layerOverrides && typeof newUI.layerOverrides === "object") {
        const nov = {};
        for (const [k, v] of Object.entries(newUI.layerOverrides)) nov[layerMap[k] || k] = cloneJson(v);
        newUI.layerOverrides = nov;
      }
    }
    const snapshot = { cells: [{ id: oldId, source: cell.source }], labels: groupLabels, captions: groupCaptions, refBindings: groupBindings };
    let out;
    try {
      out = R.remapRefsForGroupCopy(snapshot, mapping, {
        reservedNames: Array.from(usedNames),
        reservedLabelIds: Array.from(new Set((state.projectLabels || []).map((l) => String(l.id)).concat(Array.from(collectBindingLabelIds(state.refBindings || {}))))),
      });
    } catch (e) { toast("复制组失败:" + String((e && e.message) || e)); return { ok: false }; }
    if (!out || out.ok === false) {
      toast("复制组失败:" + ((out && (out.error || out.errorCode)) || "映射失败"));
      return { ok: false };
    }
    const gdoc = docFromResult(out, snapshot);
    const gc = Array.isArray(gdoc.cells) ? gdoc.cells.find((c) => c.id === newId) : null;
    if (!gc) { toast("复制组失败:映射结果缺少新单元格"); return { ok: false }; }
    nc.source = String(gc.source);
    // 先写 settings(render/run 之前)再插入 cell
    state.projectSettings = state.projectSettings || {};
    if (newUI) {
      if (!state.projectSettings.scatterUI) state.projectSettings.scatterUI = {};
      state.projectSettings.scatterUI[newId] = newUI;
    }
    const oldTableUI = state.projectSettings.tableUI && state.projectSettings.tableUI[oldId];
    if (oldTableUI && typeof oldTableUI === "object") {
      if (!state.projectSettings.tableUI) state.projectSettings.tableUI = {};
      state.projectSettings.tableUI[newId] = cloneJson(oldTableUI);
    }
    state.cells.splice(idx + 1, 0, nc);
    const newLabels = Array.isArray(gdoc.labels) ? (cloneJson(gdoc.labels) || []) : [];
    state.projectLabels = (state.projectLabels || []).concat(newLabels);
    state.projectCaptions = state.projectCaptions || {};
    for (const [k, v] of Object.entries(gdoc.captions || {})) state.projectCaptions[k] = v;
    state.refBindings = state.refBindings || {};
    for (const [k, v] of Object.entries(gdoc.refBindings || {})) state.refBindings[k] = cloneJson(v) || [];
    renderCells();
    updateAllResults();
    scheduleDraft();
    scheduleRun(true);
    toast("已复制组为副本:组内引用跟随副本,组外引用保留原目标");
    return { ok: true, newCellId: newId, labels: newLabels };
  } catch (e) {
    toast("复制组失败:" + String((e && e.message) || e));
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* ---------- 标签增删改 / 重绑 ---------- */

function checkLabelName(name) {
  const raw = name == null ? "" : String(name);
  if (typeof R.validLabelName === "function") {
    try {
      const r = R.validLabelName(raw);
      if (typeof r === "boolean") return { ok: r, reason: r ? "" : "标签名不符合规则", name: raw.trim() };
      if (r && typeof r === "object") {
        return { ok: !!r.ok, reason: r.reason || (r.ok ? "" : "标签名不符合规则"), name: (r.name !== undefined ? String(r.name) : raw.trim()) };
      }
    } catch (e) { return { ok: false, reason: String((e && e.message) || e), name: raw.trim() }; }
  }
  const nm = raw.trim();
  return { ok: /^[\u3400-\u9fffA-Za-z0-9_-]+$/.test(nm), reason: "标签名只能包含中文、字母、数字、-、_", name: nm };
}

function locateLabelTarget(label) {
  if (!label || !label.target) return;
  const t = label.target;
  const cell = state.cells.find((c) => c.id === t.cellId);
  if (!cell) { toast("已有标签的目标行已删除"); return; }
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  clearRefHighlights();
  try { objs.root.scrollIntoView({ block: "center" }); } catch (e) { /* 忽略 */ }
  objs.root.classList.add("r2-ref-highlight");
  objs.root.setAttribute("data-ref-highlight", "1");
  if (t.kind === "layer") {
    try {
      objs.result.querySelectorAll("[data-layer-id]").forEach((le) => { if (le.getAttribute("data-layer-id") === t.layerId) le.classList.add("r2-ref-target-layer"); });
    } catch (e2) { /* 忽略 */ }
  }
  setRefHighlightTimer(() => { clearRefHighlights(); }, 2400);
}

function performAddLabel(nameRaw, target) {
  const v = checkLabelName(nameRaw);
  const name = v.name !== undefined ? v.name : String(nameRaw == null ? "" : nameRaw).trim();
  if (!v.ok) { toast("标签名无效:" + (v.reason || "不符合命名规则")); return { ok: false, error: v.reason || "标签名无效" }; }
  if (!target || !target.cellId) return { ok: false, error: "缺少目标对象" };
  let doc;
  try { doc = makeRefDoc(); } catch (e) { return { ok: false, error: "内部状态错误" }; }
  const reservedBefore = new Set(Array.from(collectBindingLabelIds(state.refBindings)).concat((state.projectLabels || []).map((l) => String(l.id))));
  let out;
  try { out = R.addEditorLabel(doc, name, target); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  if (out && out.existing) {
    toast("标签名已存在，已定位已有对象");
    try { locateLabelTarget(out.existing); } catch (e2) { /* 忽略 */ }
    return { ok: false, existing: out.existing, error: "标签名已存在" };
  }
  if (!out || out.ok === false) {
    const msg = (out && (out.error || out.reason || out.message)) || "添加失败";
    toast("添加标签失败:" + msg);
    return { ok: false, error: msg };
  }
  const nv = docFromResult(out, doc);
  try { adoptRefDoc(nv); } catch (e3) { /* 忽略 */ }
  const label = (out && out.label) || (state.projectLabels.find((l) => l.name === name) || null);
    // 安全网(refs addEditorLabel 目前取首个未用 lbl_<n>):若它复用了仍被失效绑定引用的旧 id,
  // 把新标签改到全新 id,旧引用保持失效;随后对齐绑定(前向引用 null 占位升级为显式 id)。
  if (label && reservedBefore.has(String(label.id))) {
    const usedNow = new Set(Array.from(reservedBefore).concat(Array.from(collectBindingLabelIds(state.refBindings))).concat((state.projectLabels || []).map((l) => String(l.id))));
    let n = 1;
    while (usedNow.has("lbl_" + n)) n++;
    const fresh = "lbl_" + n;
    state.projectLabels = state.projectLabels.map((l) => (l.id === label.id ? Object.assign({}, l, { id: fresh }) : l));
    label.id = fresh;
  }
  try { reconcileAllRefBindings(); } catch (e5) { /* 忽略 */ }
  try { updateAllResults(); } catch (e4) { /* 忽略 */ }
  scheduleDraft();
  commitCurrent({});
  toast("已添加标签「" + name + "」" + (label ? "(" + ((numberingInfoOf(label.id) || {}).text || "待求值") + ")" : ""));
  return { ok: true, label: label };
}

function applyLabelRename(labelId, newNameRaw) {
  const raw = String(newNameRaw == null ? "" : newNameRaw).trim();
  if (!raw) return { ok: false, error: "标签名不能为空" };
  const oldSources = new Map(state.cells.map((c) => [c.id, c.source]));
  let doc;
  try { doc = makeRefDoc(); } catch (e) { return { ok: false, error: "内部状态错误" }; }
  let out;
  try { out = R.renameLabel(doc, labelId, raw); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  if (!out || out.ok === false) {
    const msg = (out && (out.error || out.reason || out.message)) || "重命名失败";
    toast("重命名失败:" + msg);
    return { ok: false, error: msg };
  }
  const nv = docFromResult(out, doc);
  let adopted = { sourceChanged: [] };
  try { adopted = adoptRefDoc(nv); } catch (e2) { adopted = { sourceChanged: [] }; }
  let changedIds = Array.isArray(out.changedSources) ? out.changedSources.slice() : adopted.sourceChanged.slice();
  if (!changedIds.length && out.definitionChanged && out.definitionCellId) changedIds.push(out.definitionCellId);
  for (const id of changedIds) refreshSourceDom(id, oldSources.get(id));
    // 重命名只改「绑定到该标签的 ref token」与表达式标签定义;普通文本不动(由 refs 保证)。
  try { updateAllResults(); } catch (e3) { /* 忽略 */ }
  scheduleDraft();
  const blockChanged = !!(out.changedBlocks && out.changedBlocks.length);
  if (changedIds.length) scheduleRun(true);
  else if (out.changed !== false && (blockChanged || (out.oldName && out.oldName !== raw))) commitCurrent({});
  return { ok: true, changed: out.changed !== false, changedBlocks: (out && out.changedBlocks) || [], sourceChanged: changedIds, oldName: (out && out.oldName) || "", newName: raw };
}

/* 在源码中定位 `label["名称", 表达式]` 包裹的起止(注释不计;字符串内括号忽略)。
 * 返回 {start,end,inner};找不到 → null。用于删除表达式标签时把源文还原为裸表达式,
 * 否则下一次 run 内核会从源文重新登记该标签(删了又回来)。 */
function findLabelDefSpan(source, name) {
  const src = String(source == null ? "" : source);
  const masked = maskedCodeOf(src);
  const target = String(name == null ? "" : name);
  const re = /label\s*\[\s*(["'])([^"'\n]*)\1\s*,/g;
  let m;
  while ((m = re.exec(masked))) {
    if (m[2] !== target) continue;
    const open = masked.indexOf("[", m.index);
    if (open < 0) continue;
    let depth = 0, i = open;
    for (; i < masked.length; i++) {
      const ch = masked[i];
      if (ch === '"' || ch === "'") {
        const q = ch;
        i++;
        while (i < masked.length && masked[i] !== q) { if (masked[i] === "\\") i++; i++; }
        continue;
      }
      if (ch === "[") depth++;
      else if (ch === "]") { depth--; if (depth === 0) break; }
    }
    if (i >= masked.length || depth !== 0) continue;
    const innerStart = m.index + m[0].length;
    const inner = src.slice(innerStart, i).trim();
    if (!inner) continue;
    return { start: m.index, end: i + 1, inner: inner };
  }
  return null;
}

function performLabelDelete(labelId) {
  const lab = (state.projectLabels || []).find((l) => l.id === labelId) || null;
  let exprRun = false;
  if (lab && (lab.origin || "") === "expr") {
    // 表达式标签由源码 label[...] 登记:删除时一并把源文还原为裸表达式,否则下次 run 又会登记回来。
    const cell = state.cells.find((c) => c.id === ((lab.target || {}).cellId));
    const span = cell ? findLabelDefSpan(cell.source, lab.name) : null;
    if (!span) {
      toast("无法在源文定位该表达式标签的 label[...] 定义;请直接从源码删除 label 包裹");
      return false;
    }
    const oldSource = cell.source;
    cell.source = cell.source.slice(0, span.start) + span.inner + cell.source.slice(span.end);
    refreshSourceDom(cell.id, oldSource);
    syncSourceRefs(cell);
    exprRun = true;
  }
  let doc;
  try { doc = makeRefDoc(); } catch (e) { return false; }
  let out;
  try { out = R.deleteLabel(doc, labelId); } catch (e) { toast("删除标签失败:" + String((e && e.message) || e)); return false; }
  if (out && out.ok === false) { toast("删除标签失败:" + (out.error || "")); return false; }
  const nv = docFromResult(out, doc);
  try { adoptRefDoc(nv); } catch (e2) { /* 忽略 */ }
  try { updateAllResults(); } catch (e3) { /* 忽略 */ }
  scheduleDraft();
  if (exprRun) scheduleRun(true);
  else commitCurrent({});
  toast(exprRun
    ? "已删除表达式标签并移除源文 label[...] 包裹；引用现为失效，可重新绑定"
    : "已删除标签；相关引用现为失效，可重新绑定");
  return true;
}

/* 目标失效标签的「重新绑定目标对象」控件(标签 id/name 不变,引用按 id 自动恢复有效) */
function buildOrphanRebindControls(label) {
  const box = el("div", "r2-label-rebind");
  box.appendChild(el("span", "r2-label-rebind-label", "重新绑定到:"));
  const sel = document.createElement("select");
  sel.className = "r2-orphan-target";
  sel.setAttribute("aria-label", "重新绑定目标对象");
  const appendOpt = (value, text) => {
    const op = document.createElement("option");
    op.value = value;
    op.textContent = text;
    sel.appendChild(op);
    return op;
  };
  for (const c of state.cells) {
    if (c.source.trim() === "") continue;
    const idx = state.cells.indexOf(c) + 1;
    for (const o of labelKindOptionsFor(c)) {
      if (o.kind === "layer") continue;
      appendOpt(c.id + "\u0001" + o.kind, "第 " + idx + " 行 · " + o.label + " · " + truncate(c.source.replace(/\s+/g, " ").trim(), 24));
    }
  }
  for (const c of state.cells) {
    const idx = state.cells.indexOf(c) + 1;
    for (const ly of chartLayersFor(c.id)) {
      appendOpt(c.id + "\u0001layer\u0001" + ly.id, "第 " + idx + " 行 · 图层 " + (ly.name || ly.id) + (ly.removed ? " (已移除)" : ""));
    }
  }
  if (label.target) {
    const want = label.target.kind === "layer"
      ? label.target.cellId + "\u0001layer\u0001" + (label.target.layerId || "")
      : label.target.cellId + "\u0001" + label.target.kind;
    let found = false;
    for (const op of Array.from(sel.options)) { if (op.value === want) { found = true; break; } }
    if (found) sel.value = want;
  }
  box.appendChild(sel);
  const btn = el("button", "mini-btn primary r2-label-rebind-btn", "重新绑定");
  btn.type = "button";
  btn.addEventListener("click", () => {
    const v = sel.value;
    if (!v) { toast("没有可绑定的目标对象"); return; }
    const parts = v.split("\u0001");
    const cellId = parts[0] || "";
    const kind = parts[1] || "result";
    const target = { cellId: cellId, kind: kind };
    if (kind === "layer") target.layerId = parts[2] || "";
    const idx = state.projectLabels.findIndex((x) => x.id === label.id);
    if (idx < 0) { toast("标签已不存在"); return; }
    const next = state.projectLabels.slice();
    next[idx] = Object.assign({}, next[idx], { target: target });
    state.projectLabels = next;
    try { updateAllResults(); } catch (e) { /* 忽略 */ }
    scheduleDraft();
    commitCurrent({});
    toast("已重新绑定标签「" + label.name + "」");
  });
  box.appendChild(btn);
  return box;
}

function backlinkText(b) {
  const kind = b.kind === "caption" ? "图注/表注" : (b.kind === "comment" ? "注释" : "源文");
  let t = String(b.text != null ? b.text : "").replace(/\s+/g, " ").trim();
  if (!t) t = "ref[\"" + (b.name || "?") + "\"]";
  return kind + " · " + truncate(t, 48);
}

function jumpToRefBlock(blockKey, cellId, index) {
  const id = cellId || blockCellIdOf(blockKey);
  const cell = state.cells.find((c) => c.id === id);
  if (!cell) { toast("引用所在的行已删除"); return; }
  const objs = state.cellEls.get(cell.id);
  if (!objs) return;
  clearRefHighlights();
  try { objs.root.scrollIntoView({ block: "center" }); } catch (e) { /* 忽略 */ }
  objs.root.classList.add("r2-ref-highlight");
  objs.root.setAttribute("data-ref-highlight", "1");
  setRefHighlightTimer(() => { clearRefHighlights(); }, 2600);
  const k = String(blockKey || "");
  const idx = Number(index) || 0;
  if (k.indexOf("caption:") === 0) {
    let inp = null;
    try { inp = objs.result.querySelector('.r2-caption-input[data-cell-id="' + cssEsc(cell.id) + '"]'); } catch (e2) { inp = null; }
    if (inp) {
      try { inp.focus({ preventScroll: true }); } catch (e3) { try { inp.focus(); } catch (e4) { /* 忽略 */ } }
      try { const t = refTokensOf(inp.value)[idx]; if (t) inp.setSelectionRange(t.start, t.end); } catch (e5) { /* 忽略 */ }
      return;
    }
    try { objs.source.focus({ preventScroll: true }); } catch (e6) { /* 忽略 */ }
    return;
  }
  try { objs.source.focus({ preventScroll: true }); } catch (e7) { try { objs.source.focus(); } catch (e8) { /* 忽略 */ } }
  try {
    const t = refTokensOf(cell.source)[idx];
    if (t) objs.source.setSelectionRange(t.start, t.end);
    else objs.source.setSelectionRange(0, 0);
  } catch (e9) { /* 忽略 */ }
  state.lastCaret = { cellId: cell.id, start: objs.source.selectionStart, end: objs.source.selectionEnd, line: lineAtOffset(maskSource(objs.source.value), objs.source.selectionStart) };
  state.lastFocusedCell = cell.id;
}

function startInlineRename(row, label) {
  if (!row || row.querySelector(".r2-label-rename-box")) return;
  const hideSel = [".r2-label-chip", ".r2-label-name-text", ".r2-label-actions"];
  for (const s of hideSel) { const n = row.querySelector(s); if (n) n.classList.add("hidden"); }
  const box = el("span", "r2-label-rename-box");
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "r2-label-rename-input";
  inp.value = label.name || "";
  inp.setAttribute("aria-label", "重命名标签");
  inp.spellcheck = false;
  const save = el("button", "mini-btn primary r2-label-rename-save", "保存");
  save.type = "button";
  const cancel = el("button", "mini-btn r2-label-rename-cancel", "取消");
  cancel.type = "button";
  const err = el("span", "r2-label-rename-error");
  err.setAttribute("aria-live", "polite");
  box.appendChild(inp);
  box.appendChild(save);
  box.appendChild(cancel);
  box.appendChild(err);
  row.appendChild(box);
  try { inp.focus(); inp.select(); } catch (e) { /* 忽略 */ }
  const close = () => {
    box.remove();
    for (const s of hideSel) { const n = row.querySelector(s); if (n) n.classList.remove("hidden"); }
  };
  const doSave = () => {
    const v = inp.value.trim();
    if (!v) { err.textContent = "标签名不能为空"; toast("标签名不能为空"); try { inp.focus(); } catch (e) { /* 忽略 */ } return; }
    if (v === label.name) { close(); return; }
    const chk = checkLabelName(v);
    if (!chk.ok) { err.textContent = chk.reason || "标签名不符合规则"; toast("标签名无效:" + (chk.reason || "不符合规则")); try { inp.focus(); } catch (e) { /* 忽略 */ } return; }
    const r = applyLabelRename(label.id, chk.name !== undefined ? chk.name : v);
    if (r && r.ok) toast("已重命名标签，引用与源文已更新");
    else { err.textContent = (r && r.error) || "重命名失败"; try { inp.focus(); } catch (e) { /* 忽略 */ } }
  };
  save.addEventListener("click", doSave);
  cancel.addEventListener("click", close);
  inp.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") { e.preventDefault(); doSave(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.__cmCompletionClosed = true; close(); }
  });
}

function buildLabelRow(l, num, opts) {
  opts = opts || {};
  const info = num.get(String(l.id)) || null;
  const valid = !!(info && info.valid);
  const row = el("div", "r2-label-row" + (valid ? "" : " invalid"));
  row.setAttribute("data-label-id", l.id);
  row.setAttribute("data-label-name", l.name || "");
  row.setAttribute("data-label-kind", (l.target && l.target.kind) || "");
  row.setAttribute("data-label-valid", valid ? "1" : "0");
  row.setAttribute("data-label-origin", l.origin || "editor");
  const chip = el("button", "r2-label-chip", valid ? (info.text || l.name) : ("失效 · " + l.name));
  chip.type = "button";
  chip.title = valid ? "定位并高亮标签目标" : "标签目标失效;可重新绑定或删除";
  chip.setAttribute("data-label-id", l.id);
  chip.addEventListener("click", () => locateLabelTarget(l));
  row.appendChild(chip);
  row.appendChild(el("span", "r2-label-name-text", l.name || ""));
  row.appendChild(el("span", "r2-label-origin", (l.origin || "") === "expr" ? "表达式" : "编辑器"));
  if (l.target && l.target.kind === "layer") {
    row.appendChild(el("span", "r2-label-target-note", "图层 " + (layerNameOfTarget(l.target) || l.target.layerId || "?")));
  }
  if (!valid) row.appendChild(el("span", "r2-label-invalid-reason", (info && info.reason) || "目标失效"));
  const acts = el("span", "r2-label-actions");
  const ren = el("button", "mini-btn r2-label-rename", "重命名");
  ren.type = "button";
  ren.addEventListener("click", () => startInlineRename(row, l));
  const del = el("button", "mini-btn danger r2-label-delete", "删除");
  del.type = "button";
  del.addEventListener("click", () => { performLabelDelete(l.id); });
  acts.appendChild(ren);
  acts.appendChild(del);
  row.appendChild(acts);

  let bl = [];
  try { bl = R.backlinks(makeRefDoc(), l.id) || []; } catch (e) { bl = []; }
  const blBox = el("div", "r2-label-backlinks");
  blBox.setAttribute("data-backlink-count", String(bl.length));
  blBox.appendChild(el("span", "r2-backlink-label", "被引用 " + bl.length + " 处"));
  for (const b of bl) {
    const btn = el("button", "mini-btn r2-backlink-item", backlinkText(b));
    btn.type = "button";
    btn.setAttribute("data-backlink-block", b.blockKey || "");
    btn.setAttribute("data-backlink-cell", b.cellId || "");
    btn.setAttribute("data-backlink-index", String(b.index == null ? 0 : b.index));
    btn.title = "跳到引用所在位置";
    btn.addEventListener("click", () => jumpToRefBlock(b.blockKey, b.cellId, b.index));
    blBox.appendChild(btn);
  }
  row.appendChild(blBox);
  if (!valid) row.appendChild(buildOrphanRebindControls(l));
  return row;
}

/* 每行详情的「标签与引用」区域:当前对象的标签、添加表单、图层标签、失效重绑、被引用列表 */
function buildRefsSection(host, cell) {
  const sec = el("div", "r2-refs-section");
  sec.setAttribute("data-cell-id", cell.id);
  // 详情内的按钮/标签 chip 不抢焦点(输入框/下拉/文本域除外):避免其他行插入条收起造成点击落空。
  sec.addEventListener("mousedown", (ev) => {
    const t = ev.target;
    if (t && t.closest && t.closest("input, textarea, select")) return;
    ev.preventDefault();
  });
  sec.appendChild(el("div", "det-title", "标签与引用"));
  const num = computeRefNumbering();
  const all = state.projectLabels || [];
  const mine = all.filter((l) => l && l.target && l.target.cellId === cell.id);
  const listBox = el("div", "r2-label-list");
  if (!mine.length) listBox.appendChild(el("div", "det-note r2-label-none", "本行尚无标签。在下方输入名称并选择对象类型后添加;正文/图注/表注/注释中可写 ref[\"标签名\"]。"));
  for (const l of mine) {
    try { listBox.appendChild(buildLabelRow(l, num, { inDetails: true })); } catch (e) { listBox.appendChild(el("div", "det-note", "标签行生成失败:" + String((e && e.message) || e))); }
  }
  sec.appendChild(listBox);

  // ---- 添加标签表单 ----
  const form = el("div", "r2-label-add");
  const nameIn = document.createElement("input");
  nameIn.type = "text";
  nameIn.className = "r2-label-name";
  nameIn.placeholder = "标签名(中文/字母/数字/-/_)";
  nameIn.setAttribute("aria-label", "新标签名");
  nameIn.spellcheck = false;
  const kindSel = document.createElement("select");
  kindSel.className = "r2-label-kind";
  kindSel.setAttribute("aria-label", "标签对象类型");
  const kindOpts = labelKindOptionsFor(cell);
  for (const o of kindOpts) {
    const op = document.createElement("option");
    op.value = o.kind;
    op.textContent = o.label;
    kindSel.appendChild(op);
  }
  // 默认:有结果→结果,否则→行(按契约);表格/图形/公式/图层可改选对应类型
  kindSel.value = cell.result ? "result" : "row";
  const layers = chartLayersFor(cell.id);
  const layerSel = document.createElement("select");
  layerSel.className = "r2-label-layer";
  layerSel.setAttribute("aria-label", "标签图层");
  for (const ly of layers) {
    const op = document.createElement("option");
    op.value = ly.id;
    op.textContent = (ly.name || ly.id) + " · " + ly.id + (ly.removed ? " (已移除)" : "");
    layerSel.appendChild(op);
  }
  const syncLayerVis = () => {
    const isLayer = kindSel.value === "layer";
    layerSel.classList.toggle("hidden", !isLayer);
    layerSel.disabled = !isLayer;
  };
  kindSel.addEventListener("change", syncLayerVis);
  syncLayerVis();
  const addBtn = el("button", "btn primary r2-label-add-btn", "添加标签");
  addBtn.type = "button";
  const msg = el("div", "r2-label-add-msg");
  msg.setAttribute("aria-live", "polite");
  const fail = (text) => { msg.textContent = text || ""; msg.classList.toggle("bad", !!text); };
  const doAdd = () => {
    const v = checkLabelName(nameIn.value);
    if (!v.ok) { fail(v.reason || "标签名无效"); toast("标签名无效:" + (v.reason || "不符合命名规则")); try { nameIn.focus(); } catch (e) { /* 忽略 */ } return; }
    const name = v.name !== undefined ? v.name : nameIn.value.trim();
    const kind = kindSel.value || "result";
    let r;
    if (kind === "layer") {
      if (!layerSel.value) { fail("没有可绑定的图层"); return; }
      r = performAddLabel(name, { cellId: cell.id, kind: "layer", layerId: layerSel.value });
    } else {
      r = performAddLabel(name, { cellId: cell.id, kind: kind });
    }
    if (!r.ok) { fail(r.existing ? "标签名已存在，已定位已有对象" : (r.error || "添加失败")); return; }
    fail("");
  };
  addBtn.addEventListener("click", doAdd);
  nameIn.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") { e.preventDefault(); doAdd(); }
  });
  form.appendChild(nameIn);
  form.appendChild(kindSel);
  form.appendChild(layerSel);
  form.appendChild(addBtn);
  sec.appendChild(form);
  sec.appendChild(msg);

  // ---- 图层快捷标签:每个图层一行「添加标签」(名称留空则用图层名) ----
  if (layers.length) {
    const lw = el("div", "r2-layer-label-list");
    lw.appendChild(el("div", "det-sub", "图层标签(点击为图层添加标签;名称取上方输入框,留空用图层名)"));
    for (const ly of layers) {
      const row = el("div", "r2-layer-label-row");
      row.setAttribute("data-layer-id", ly.id);
      row.classList.toggle("removed", !!ly.removed);
      row.appendChild(el("span", "r2-layer-name", (ly.name || ly.id) + " · " + ly.id + (ly.removed ? " (已移除)" : (ly.state === "paused" ? " (暂停)" : ""))));
      const b = el("button", "mini-btn r2-layer-label-add", "添加标签");
      b.type = "button";
      b.title = "为这个图层添加标签;引用显示为「图 N · 图层名」";
      b.addEventListener("click", () => {
        const nm = nameIn.value.trim() || (ly.name || ly.id);
        const r = performAddLabel(nm, { cellId: cell.id, kind: "layer", layerId: ly.id });
        if (!r.ok) fail(r.existing ? "标签名已存在，已定位已有对象" : (r.error || "添加失败"));
        else fail("");
      });
      row.appendChild(b);
      lw.appendChild(row);
    }
    sec.appendChild(lw);
  }
  host.appendChild(sec);
}

/* ---------- 标签管理弹层(顶栏「标签」;孤立/失效标签也可在此重绑或删除) ---------- */

function ensureLabelsDialog() {
  let dlg = $("labelsDialog");
  if (dlg) return dlg;
  dlg = el("div", "r2-modal-backdrop hidden");
  dlg.id = "labelsDialog";
  dlg.setAttribute("role", "dialog");
  dlg.setAttribute("aria-modal", "true");
  dlg.setAttribute("aria-label", "标签管理");
  const panel = el("div", "r2-modal");
  panel.addEventListener("mousedown", (ev) => {
    const t = ev.target;
    if (t && t.closest && t.closest("input, textarea, select, button")) return;
    ev.preventDefault();
  });
  const head = el("div", "r2-modal-head");
  head.appendChild(el("div", "r2-modal-title", "标签管理"));
  const close = el("button", "mini-btn primary r2-modal-close", "关闭");
  close.id = "btnLabelsClose";
  close.type = "button";
  close.addEventListener("click", closeLabelsManager);
  head.appendChild(close);
  panel.appendChild(head);
  const body = el("div", "r2-modal-body");
  body.id = "labelsManagerBody";
  panel.appendChild(body);
  dlg.appendChild(panel);
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) closeLabelsManager(); });
  document.body.appendChild(dlg);
  return dlg;
}

function openLabelsManager() {
  const dlg = ensureLabelsDialog();
  dlg.classList.remove("hidden");
  try { renderLabelsManager(); } catch (e) { /* 忽略 */ }
}

function closeLabelsManager() {
  const d = $("labelsDialog");
  if (d) d.classList.add("hidden");
}

function refreshLabelsManager() {
  const d = $("labelsDialog");
  if (d && !d.classList.contains("hidden")) renderLabelsManager();
}

function renderLabelsManager() {
  const dlg = $("labelsDialog");
  if (!dlg || dlg.classList.contains("hidden")) return;
  const body = $("labelsManagerBody");
  if (!body) return;
  body.textContent = "";
  const num = computeRefNumbering();
  const labels = (state.projectLabels || []).slice();
  const valid = labels.filter((l) => (num.get(String(l.id)) || {}).valid);
  const invalid = labels.filter((l) => !(num.get(String(l.id)) || {}).valid);
  body.appendChild(el("div", "r2-modal-note", "共 " + labels.length + " 个标签（有效 " + valid.length + "，失效 " + invalid.length + "）。引用按标签 ID 绑定:删除标签或目标后引用失效;新建同名标签不会接管旧引用。"));
  if (!labels.length) {
    body.appendChild(el("div", "det-note r2-labels-empty", "尚无标签。展开任意行详情的「标签与引用」即可添加。"));
    return;
  }
  const group = (title, arr, cls) => {
    if (!arr.length) return;
    body.appendChild(el("div", "det-sub r2-modal-group-title", title));
    const list = el("div", "r2-label-manager-list " + (cls || ""));
    for (const l of arr) {
      try { list.appendChild(buildLabelRow(l, num, { inManager: true })); } catch (e) { list.appendChild(el("div", "det-note", "标签行生成失败:" + String((e && e.message) || e))); }
    }
    body.appendChild(list);
  };
  group("有效标签", valid, "valid");
  group("失效标签（请重新绑定或删除）", invalid, "orphan");
}

/* ---------- 注释/正文引用块渲染 ---------- */

function mapExcerptTokens(excerpt, cellSource) {
  const exToks = refTokensOf(excerpt.text);
  const allToks = refTokensOf(cellSource);
  const byStart = new Map();
  allToks.forEach((t, i) => { if (!byStart.has(t.start)) byStart.set(t.start, i); });
  return exToks.map((t) => {
    let abs = null;
    for (const p of excerpt.parts) {
      if (t.start >= p.base && t.start < p.base + p.text.length + 1) { abs = p.srcBase + (t.start - p.base); break; }
    }
    let idx;
    if (abs !== null) idx = byStart.get(abs);
    if (idx === undefined || idx === null) {
      for (let i = 0; i < allToks.length; i++) { if (allToks[i].name === t.name) { idx = i; break; } }
    }
    return typeof idx === "number" ? idx : -1;
  });
}

function renderCommentRefsBlock(box, cell, info) {
  const blockKey = "src:" + cell.id;
  const wrap = el("div", "r2-comment-refs" + (info.pure ? " r2-prose" : ""));
  wrap.setAttribute("data-cell-id", cell.id);
  wrap.setAttribute("data-ref-block", blockKey);
  if (info.pure) { wrap.setAttribute("data-prose", "1"); wrap.classList.add("r2-prose"); }
  else wrap.appendChild(el("span", "r2-comment-refs-label", "注释引用"));
  const textHost = el("div", "r2-comment-refs-text");
  wrap.appendChild(textHost);
  const math = info.pure && displayMath(cell.source);
  if (math) {
    textHost.append(math);
    box.appendChild(wrap);
    return;
  }
  const mapping = mapExcerptTokens(info.excerpt, cell.source);
  const allResolved = resolveTokensFor(blockKey, cell.source);
  const fullIdx = (i) => { const m = mapping[i]; return (typeof m === "number" && m >= 0) ? m : i; };
  try {
    R.renderRefText(textHost, info.excerpt.text, {
      resolve: (token, index) => normResolved(allResolved[fullIdx(index)], token && token.name),
      onClick: (token, index, ev) => { navigateRef(blockKey, fullIdx(index), ev); },
    });
  } catch (e) {
    textHost.textContent = info.excerpt.text;
  }
  attachChipDecorations(textHost, blockKey, allResolved, mapping);
  box.appendChild(wrap);
}

/* ---------- 图表导出模型 / TikZ / 整篇报告 ---------- */

function figureMetaFor(cell) {
  const refs = buildRefsMap();
  let num = new Map();
  try { num = computeRefNumbering(); } catch (e) { num = new Map(); }
  const labels = (state.projectLabels || []).filter((l) => l && l.target && l.target.cellId === cell.id);
  let chartLabel = null;
  for (const l of labels) {
    if (l.target.kind === "chart" && ((num.get(String(l.id)) || {}).valid)) { chartLabel = l; break; }
  }
  const ord = ordinalOfChartCell(cell);
  return {
    caption: captionTextOf(cell.id),
    labelId: chartLabel ? chartLabel.id : "",
    labelName: chartLabel ? chartLabel.name : "",
    number: chartLabel ? ((num.get(String(chartLabel.id)) || {}).number || ord) : ord,
    refs: refs,
  };
}

/* name → {kind,labelId,text,layerName?};只含当前有效标签(失效 → 不写入,内核输出 ?? + unresolved)。 */
function buildRefsMap() {
  const out = {};
  let num = new Map();
  try { num = computeRefNumbering(); } catch (e) { return out; }
  for (const l of (state.projectLabels || [])) {
    if (!l || !l.name || !l.target) continue;
    const info = num.get(String(l.id));
    if (!info || !info.valid) continue;
    const t = l.target;
    const entry = { kind: t.kind || info.kind || "result", labelId: l.id, text: info.text || l.name };
    if (t.kind === "layer") {
      const ln = info.layerName || layerNameOfTarget(t);
      if (ln) entry.layerName = ln;
    }
    out[l.name] = entry;
  }
  return out;
}

function enrichFigureModel(cell, rawModel) {
  let m = {};
  if (rawModel && typeof rawModel === "object") {
    try { m = JSON.parse(JSON.stringify(rawModel)); } catch (e) { m = Object.assign({}, rawModel); }
  }
  const meta = figureMetaFor(cell);
  m.cellId = cell.id;
  if (!m.title) {
    const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
    m.title = (sui[cell.id] && sui[cell.id].title) || "";
  }
  m.caption = meta.caption;
  m.labelId = meta.labelId || cell.id;
  m.labelName = meta.labelName;
  m.number = meta.number;
  m.refs = meta.refs;
  return m;
}

function currentFigureModel(cell, passed) {
  let m = (passed && typeof passed === "object") ? passed : null;
  const h = cell && cell._r2Scatter;
  if (h && typeof h.getExportModel === "function") {
    try { const em = h.getExportModel(); if (em && typeof em === "object") m = em; } catch (e) { /* 用传入的模型 */ }
  }
  return enrichFigureModel(cell, m);
}

/* 文件名:去掉 .cmeasure 后缀/非法字符,合并空白并限长(报告与单图共用)。 */
function plainFilename(base, ext) {
  return safeFilename(base, { fallback: "cairn-measure", stripCmeasure: true, collapseWhitespace: true, maxLength: 60 }) + ext;
}

function reportFilename() { return plainFilename(state.title || "cairn-measure", ".tex"); }

function figureFilename(cell) {
  const sui = (state.projectSettings && state.projectSettings.scatterUI) || {};
  const t = (sui[cell.id] && sui[cell.id].title) || (cell && cell.id) || "figure";
  return plainFilename(t, ".tex");
}

/* 单图 TikZ:复制片段(snippet) / 下载独立 .tex(standalone);经内核 figure_tikz 生成。 */
async function exportFigureTikz(cell, model, mode) {
  const m = currentFigureModel(cell, model);
  if (!m || (!m.scatter && !(Array.isArray(m.curves) && m.curves.length))) { toast("图形尚未就绪,无法导出 TikZ"); return { ok: false, error: "图形尚未就绪" }; }
  const req = { op: "figure_tikz", language: "0.1", model: m, mode: mode === "standalone" ? "standalone" : "snippet" };
  let res;
  try { res = await kernelRequest("figure_tikz", req); } catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
  let data = null;
  try { data = JSON.parse(res.response); } catch (e) { data = null; }
  if (!data || data.ok !== true) {
    const errs = data && Array.isArray(data.errors) ? data.errors : [];
    const msg = errs.length ? errs.map((e) => (e && e.message) || "").filter(Boolean).join(";") : ((data && (data.error || data.message)) || (res && res.error) || "内核未返回 TikZ");
    toast("TikZ 导出失败:" + msg);
    return { ok: false, error: msg };
  }
  const warnings = Array.isArray(data.warnings) ? data.warnings : [];
  const unresolved = Array.isArray(data.unresolved) ? data.unresolved : [];
  if (mode === "standalone") {
    const tex = data.standalone || data.tex || data.snippet || data.tikz || "";
    if (!tex) { toast("TikZ 导出失败:内核未返回独立文件"); return { ok: false, error: "内核未返回独立文件" }; }
    const fname = figureFilename(cell);
    try { downloadText(fname, tex, "application/x-tex;charset=utf-8"); }
    catch (e) { toast("下载失败:" + String((e && e.message) || e)); return { ok: false, error: "下载失败" }; }
    state.lastFigureExport = { cellId: cell.id, mode: "standalone", tex: tex, filename: fname, warnings: warnings, unresolved: unresolved };
    toast("已下载 " + fname + (warnings.length || unresolved.length ? "(" + (warnings.length + unresolved.length) + " 条提示)" : ""));
    return { ok: true, tex: tex, filename: fname, warnings: warnings, unresolved: unresolved };
  }
  const snippet = data.snippet || data.tikz || "";
  if (!snippet) { toast("TikZ 导出失败:内核未返回片段"); return { ok: false, error: "内核未返回片段" }; }
  state.lastFigureExport = { cellId: cell.id, mode: "snippet", snippet: snippet, warnings: warnings, unresolved: unresolved };
  await copyText(snippet, toast);
  if (warnings.length || unresolved.length) toast("TikZ 已复制(" + (warnings.length + unresolved.length) + " 条提示)");
  return { ok: true, snippet: snippet, warnings: warnings, unresolved: unresolved };
}

/* 整篇报告模型:按文档顺序输出全部表格/图形 + 纯注释正文块 + 全局 refs。
 * 表格 tabular 与最终 .tex 由内核(table_latex / report_latex)生成;app 只给模型。 */
async function buildReportModel() {
  const refs = buildRefsMap();
  const blocks = [];
  const warnings = [];
  let num = new Map();
  try { num = computeRefNumbering(); } catch (e) { num = new Map(); }
  for (const cell of state.cells) {
    if (cell.source.trim() === "") continue;
    let prose = null;
    try { prose = commentProseInfo(cell); } catch (e) { prose = null; }
    if (prose && prose.pure) {
      const txt = prose.excerpt.text;
      if (txt.trim() !== "") blocks.push({ type: "paragraph", text: txt });
      continue;
    }
    const r = cell.result;
    if (r && r.kind === "table") {
      let tabular = "";
      try {
        const uiRaw = (state.projectSettings && state.projectSettings.tableUI) || {};
        const ui = normalizeTableUI(uiRaw[cell.id]);
        const payload = buildTableLatexRequest(currentRunPayload().cells, cell.id, ui, r, effectiveDisplay(cell));
        const res = await kernelRequest("table_latex", payload);
        let data = null;
        try { data = JSON.parse(res.response); } catch (e) { data = null; }
        if (data && data.ok === true && typeof data.latex === "string") tabular = data.latex;
        else {
          const errs = data && Array.isArray(data.errors) ? data.errors : [];
          warnings.push("表格 " + cell.id + " 的 LaTeX 生成失败" + (errs.length ? ":" + errs.map((x) => (x && x.message) || "").join(";") : ""));
        }
      } catch (e) { warnings.push("表格 " + cell.id + " 的 LaTeX 生成失败:" + String((e && e.message) || e)); }
      if (!tabular) continue;
      const lab = firstLabelFor(cell.id, "table");
      const info = lab ? num.get(String(lab.id)) : null;
      blocks.push({
        type: "table",
        caption: captionTextOf(cell.id),
        labelId: (lab && lab.id) || cell.id,
        labelName: lab ? lab.name : "",
        number: (info && info.number) ? info.number : ordinalOfTableCell(cell),
        tabular: tabular,
        refs: refs,
      });
      continue;
    }
    if (r && r.kind === "scatter") {
      let model = null;
      try { model = currentFigureModel(cell, null); } catch (e) { model = null; }
      if (model && (model.scatter || (Array.isArray(model.curves) && model.curves.length))) {
        blocks.push({ type: "figure", model: model });
      } else {
        warnings.push("图形 " + cell.id + " 尚无导出模型,已跳过");
      }
      continue;
    }
  }
  return { report: { title: state.title || "Cairn Measure", toc: true, blocks: blocks, refs: refs }, warnings: warnings };
}

/* 整篇 LaTeX:mode="copy" 复制到剪贴板 / "download" 下载 .tex;经内核 report_latex。 */
async function exportWholeLatex(mode) {
  mode = mode === "download" ? "download" : "copy";
  if (!state.cells.some((c) => c.source.trim() !== "")) { toast("页面为空"); return { ok: false, error: "页面为空" }; }
  let built;
  try { built = await buildReportModel(); } catch (e) { toast("整篇 LaTeX 构建失败:" + String((e && e.message) || e)); return { ok: false, error: String((e && e.message) || e) }; }
  const report = built.report || built;
  const preWarnings = Array.isArray(built.warnings) ? built.warnings : [];
  if (!report.blocks || !report.blocks.length) { toast("没有可导出的表格、图形或正文块" + (preWarnings.length ? "(" + preWarnings[0] + ")" : "")); return { ok: false, error: "没有可导出的块" }; }
  let res;
  try { res = await kernelRequest("report_latex", { op: "report_latex", language: "0.1", report: report }); }
  catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
  let data = null;
  try { data = JSON.parse(res.response); } catch (e) { data = null; }
  if (!data || data.ok !== true || typeof data.tex !== "string") {
    const errs = data && Array.isArray(data.errors) ? data.errors : [];
    const msg = errs.length ? errs.map((e) => (e && e.message) || "").filter(Boolean).join(";") : ((data && (data.error || data.message)) || (res && res.error) || "内核未返回 LaTeX");
    toast("整篇 LaTeX 导出失败:" + msg);
    return { ok: false, error: msg };
  }
  const warnings = (Array.isArray(data.warnings) ? data.warnings : []).concat(preWarnings);
  const unresolved = Array.isArray(data.unresolved) ? data.unresolved : [];
  state.lastReport = { tex: data.tex, warnings: warnings, unresolved: unresolved, at: Date.now() };
  if (mode === "download") {
    const fname = reportFilename();
    try { downloadText(fname, data.tex, "application/x-tex;charset=utf-8"); }
    catch (e) { toast("下载失败:" + String((e && e.message) || e)); return { ok: false, error: "下载失败" }; }
    toast("已下载整篇 LaTeX:" + fname + ((warnings.length || unresolved.length) ? "(" + (warnings.length + unresolved.length) + " 条提示)" : ""));
    return { ok: true, tex: data.tex, filename: fname, warnings: warnings, unresolved: unresolved };
  }
  await copyText(data.tex, toast);
  if (warnings.length || unresolved.length) toast("整篇 LaTeX 已复制(" + (warnings.length + unresolved.length) + " 条提示)");
  return { ok: true, tex: data.tex, warnings: warnings, unresolved: unresolved };
}

/* 用户缩放/改轴范围 → 记录曲线细化窗口(轴单位)并重跑;回到完整自动范围(zoom=1 且视窗=auto)时删除。 */
function handleZoomRefine(cell, uiNow, range) {
  if (!cell) return;
  const lo = Number(range && range.lo), hi = Number(range && range.hi);
  const r = cell.result || {};
  const pick = (a, b) => (typeof a === "number" && isFinite(a)) ? a : ((typeof b === "number" && isFinite(b)) ? b : null);
  const autoLo = pick(r.autoXMin, r.auto_x_min);
  const autoHi = pick(r.autoXMax, r.auto_x_max);
  const zoom = (uiNow && typeof uiNow.zoom === "number" && isFinite(uiNow.zoom)) ? uiNow.zoom : 1;
  const prev = state.curveZoom[cell.id];
  let changed = false;
  if (!isFinite(lo) || !isFinite(hi) || lo >= hi) {
    if (prev !== undefined) { delete state.curveZoom[cell.id]; changed = true; }
  } else {
    const span = autoLo !== null && autoHi !== null ? Math.abs(autoHi - autoLo) : 0;
    const full = zoom === 1 && autoLo !== null && autoHi !== null && Math.abs(lo - autoLo) <= 1e-9 * Math.max(1, span) && Math.abs(hi - autoHi) <= 1e-9 * Math.max(1, span);
    if (full) {
      if (prev !== undefined) { delete state.curveZoom[cell.id]; changed = true; }
    } else if (!prev || Math.abs(prev[0] - lo) > 1e-12 || Math.abs(prev[1] - hi) > 1e-12) {
      state.curveZoom[cell.id] = [lo, hi];
      changed = true;
    }
  }
  if (!changed) return;
  scheduleRun(false);
}

/* ================= 启动 ================= */

async function boot() {
  buildShell();
  try { showCatalogDiagnosticsIfAny(); } catch (e) { /* 目录诊断失败不影响编辑/计算 */ }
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
  // ---- R2.1 标签/引用/图注/导出(供浏览器验收与调试驱动) ----
  applyDocData,
  currentRunPayload,
  reconcileExprLabels,
  makeRefDoc,
  computeRefNumbering,
  resolveTokensFor,
  buildRefsMap,
  buildReportModel,
  exportWholeLatex,
  exportFigureTikz,
  handleZoomRefine,
  performAddLabel,
  applyLabelRename,
  performLabelDelete,
  applyRefRebind,
  navigateRef,
  backToRefOrigin,
  openLabelsManager,
  closeLabelsManager,
  refreshLabelsManager,
  commentProseInfo,
  chartLayersFor,
  // ---- 外部功能目录(供验收/调试) ----
  catalogSummary,
  catalogItemById,
  searchCatalog,
  catalogItems: CATALOG_ITEMS,
  catalogCategories: CATALOG_CATEGORIES,
  catalogDiagnostics: CATALOG_DIAGNOSTICS,
  catalogOk: CATALOG_OK,
  catalogVersion: CATALOG_VERSION,
};
