/*
 * Cairn Measure R2 · 表格组件(table-view.mjs)
 * -------------------------------------------
 * 负责 R2 §6 表格结果的界面层与 LaTeX 导出入口:
 *  - renderTable(host, opts):把内核 VTable JSON 渲染为可见表格;
 *      · 每列显示/隐藏、自定义标题、列格式(自动/小数/有效数字/科学);
 *      · 四态:valid / missing / unselected / hidden(隐藏列整列不渲染,行数不变);
 *      · 缺测显示 "—"、未选中保留原值并加 "⊘" 符号与 title 提示(不只靠颜色);
 *      · 一键预览 / 复制 / 下载 UTF-8 LaTeX tabular。
 *  - LaTeX 文本由 MoonBit 核心纯函数 r2_table_latex 生成(协议 op `table_latex`),
 *    前端只传隐藏列/标题/格式/对齐/显示精度选项,保证隐藏列不输出、缺测与未选中
 *    输出空单元格、每行 & 数量一致。
 *  - 纯函数(normalizeTableUI / formatCellValue / buildTableLatexOptions ...)可在
 *    Node 直接 import 做单元测试;本模块不在 import 时访问 document。
 *  - 数值修约/科学记数/clampInt 等低层原语来自 shared/format.mjs;
 *    formatRealValue / formatMeasureValue / formatSci 等公开 API 与行为保持不变。
 *
 * Doc 设置(由 app.mjs 存到 doc.settings.tableUI):
 *   tableUI = { [cellId]: { columns: { [colKey]: { hidden?:true, title?:string,
 *                                                  format?:string, align?:string } } } }
 * 列键用内核 TableData.columns[i].key(定义域列为域变量名,输入列 c1,c2...)。
 */

import { clampInt, fmtFixed, sigRound, needsSci, formatSci, fmtRealPlain } from "./shared/format.mjs";
import { copyText, downloadText, safeFilename } from "./shared/io.mjs";
import { el } from "./shared/dom.mjs";

// 表格显示沿用原表格组件的精度夹取 [0, 12];页面显示仍用 format.mjs 的默认精度。
const TABLE_FIXED = { minDecimals: 0, maxDecimals: 12 };

export const TABLE_STATE_LABELS = {
  valid: "有效",
  missing: "缺测",
  unselected: "未选中",
  hidden: "已隐藏",
};

export const TABLE_STATE_SYMBOLS = {
  valid: "✓",
  missing: "—",
  unselected: "⊘",
  hidden: "◌",
};

export const COLUMN_FORMATS = [
  { value: "auto", label: "自动" },
  { value: "fixed:0", label: "小数 0 位" },
  { value: "fixed:1", label: "小数 1 位" },
  { value: "fixed:2", label: "小数 2 位" },
  { value: "fixed:3", label: "小数 3 位" },
  { value: "sig:3", label: "3 位有效数字" },
  { value: "sig:4", label: "4 位有效数字" },
  { value: "sci", label: "科学记数" },
];

export { formatSci };


/* ========================= 设置规范化 ========================= */

export function normalizeTableUI(raw) {
  const ui = { title: "", columns: {} };
  if (!raw || typeof raw !== "object") return ui;
  if (typeof raw.title === "string") ui.title = raw.title;
  const cols = raw.columns;
  if (cols && typeof cols === "object") {
    for (const key of Object.keys(cols)) {
      const v = cols[key];
      if (!v || typeof v !== "object") continue;
      const c = {};
      if (v.hidden === true) c.hidden = true;
      if (typeof v.title === "string" && v.title.trim() !== "") c.title = v.title;
      if (typeof v.format === "string" && v.format !== "" && v.format !== "auto") c.format = v.format;
      if (typeof v.align === "string" && v.align !== "" && v.align !== "auto") c.align = v.align;
      if (Object.keys(c).length) ui.columns[key] = c;
    }
  }
  return ui;
}

/** 把 doc.settings.tableUI 规范化为 { [cellId]: ui }(只保留已知字段)。 */
export function normalizeTableUISettings(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of Object.keys(raw)) {
    const ui = normalizeTableUI(raw[id]);
    if (ui.title !== "" || Object.keys(ui.columns).length) out[id] = ui;
  }
  return out;
}

/** 取某单元格的表格 UI(总是返回可安全修改的新规范化对象)。 */
export function tableUIFor(settings, cellId) {
  const all = settings && typeof settings === "object" ? settings.tableUI : null;
  const raw = all && typeof all === "object" ? all[cellId] : null;
  return normalizeTableUI(raw);
}

export function columnUI(ui, col) {
  const c = (ui && ui.columns && ui.columns[col.key]) || {};
  return {
    hidden: c.hidden === true,
    title: typeof c.title === "string" ? c.title : "",
    format: typeof c.format === "string" && c.format !== "" ? c.format : "auto",
    align: typeof c.align === "string" && c.align !== "" ? c.align : "auto",
  };
}

/** 表头显示名:自定义标题 > 列自带 title > 源文列名 > 列键。 */
export function displayColumnTitle(ui, col) {
  const cu = columnUI(ui, col);
  return cu.title || (col.title && col.title.trim()) || col.name || col.key;
}

/** 可见列(隐藏列整列不输出/不渲染,行键仍保留)。 */
export function visibleTableColumns(data, ui) {
  const out = [];
  const cols = (data && Array.isArray(data.columns)) ? data.columns : [];
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    const cu = columnUI(ui, col);
    if (!cu.hidden && col.hidden !== true) out.push({ col, index: i, ui: cu });
  }
  return out;
}

export function hiddenColumnCount(data, ui) {
  const cols = (data && Array.isArray(data.columns)) ? data.columns : [];
  let n = 0;
  for (const col of cols) if (columnUI(ui, col).hidden || col.hidden === true) n += 1;
  return n;
}

/* ========================= 数值格式化(仅显示) ========================= */
/* 低层原语在 shared/format.mjs(roundTo / fmtFixed / sigRound / formatSci / fmtRealPlain);
 * 这里只保留表格列格式的公开 API,并以 TABLE_FIXED 保留原 [0, 12] 小数位夹取。 */

function fmtSig(v, digits) {
  return sigRound(v, Math.max(1, Math.min(12, digits)), TABLE_FIXED).text;
}

export function formatRealValue(v, format, eff) {
  const n = Number(v);
  if (!isFinite(n)) return "—";
  const notation = (eff && eff.notation) || "auto";
  const f = format || "auto";
  if (f.startsWith("fixed:")) return fmtFixed(n, clampInt(f.slice(6), 0, 12, 2), TABLE_FIXED);
  if (f.startsWith("sig:")) return fmtSig(n, clampInt(f.slice(4), 1, 12, 3));
  if (f === "sci") return formatSci(n, 6);
  if (notation === "sci" || (notation === "auto" && needsSci(n))) return formatSci(n, 6);
  return fmtRealPlain(n);
}

function unitSuffix(unit) {
  return unit ? " " + unit : "";
}

/** 测量量显示文本:(c ± u) 单位;auto 时按误差有效数字对齐中心末位。 */
export function formatMeasureValue(value, uncertainty, unit, format, eff) {
  const c = Number(value);
  const u = isFinite(Number(uncertainty)) ? Number(uncertainty) : 0;
  if (!isFinite(c)) return "—";
  const notation = (eff && eff.notation) || "auto";
  const f = format || "auto";
  const unitText = unitSuffix(unit || "");
  const digits = clampInt(eff && eff.uncertaintyDigits, 1, 3, 2);
  if (f.startsWith("fixed:")) {
    const d = clampInt(f.slice(6), 0, 12, 2);
    return "(" + fmtFixed(c, d, TABLE_FIXED) + " ± " + fmtFixed(u, d, TABLE_FIXED) + ")" + unitText;
  }
  if (f.startsWith("sig:")) {
    const n = clampInt(f.slice(4), 1, 12, 3);
    const e = u > 0 ? Math.floor(Math.log10(u)) : 0;
    const dec = n - 1 - e;
    return "(" + fmtFixed(c, Math.max(dec, 0), TABLE_FIXED) + " ± " + fmtFixed(u, Math.max(dec, 0), TABLE_FIXED) + ")" + unitText;
  }
  if (f === "sci" || notation === "sci" || (notation === "auto" && needsSci(c))) {
    const k = c === 0 ? 0 : Math.floor(Math.log10(Math.abs(c)));
    const cm = c / Math.pow(10, k);
    const um = u / Math.pow(10, k);
    const ur = sigRound(um, digits, TABLE_FIXED);
    const cmText = fmtFixed(cm, Math.max(ur.decimals, -20), TABLE_FIXED);
    const unitBit = unit ? " " + unit : "";
    return "(" + cmText + " ± " + ur.text + ")×10^" + k + unitBit;
  }
  if (u > 0) {
    const ur = sigRound(u, digits, TABLE_FIXED);
    const cText = fmtFixed(c, Math.max(ur.decimals, -20), TABLE_FIXED);
    return "(" + cText + " ± " + ur.text + ")" + unitText;
  }
  return fmtRealPlain(c) + unitText;
}

/** 单元格 value(内核 b_typed_json 形状)→ 显示文本;不改变底层值。 */
export function formatCellValue(value, format, eff) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return String(value);
  switch (value.kind) {
    case "int":
      return String(value.value);
    case "real":
      return formatRealValue(value.value, format, eff);
    case "measure":
      return formatMeasureValue(value.value, value.uncertainty, value.unit, format, eff);
    case "bool":
      return value.value ? "true" : "false";
    default:
      return "—";
  }
}

/** 单元格状态:内核 hidden 列 → hidden;否则取 cell.state,未知按 missing。 */
export function cellStateOf(col, cell) {
  if (col && col.hidden === true) return "hidden";
  const s = cell && typeof cell.state === "string" ? cell.state : "missing";
  return (s === "valid" || s === "missing" || s === "unselected" || s === "hidden") ? s : "missing";
}

/**
 * 表格单元格 → {state,text,valueText,title,aria}。
 *  - missing:文本 "—",不输出数值;
 *  - unselected:保留原值文本并加 "⊘" 符号;title 带原因,不只靠颜色;
 *  - valid:格式化文本。
 */
export function formatTableCell(cell, col, ui, eff) {
  const cu = columnUI(ui, col);
  const state = cellStateOf(col, cell);
  if (state === "missing") {
    return {
      state,
      text: TABLE_STATE_SYMBOLS.missing,
      valueText: "",
      title: (cell && cell.reason) || "缺测(显式 _ 或空位)",
      aria: "缺测",
    };
  }
  if (state === "unselected") {
    const vt = formatCellValue(cell && cell.value, cu.format, eff);
    return {
      state,
      text: vt + " " + TABLE_STATE_SYMBOLS.unselected,
      valueText: vt,
      title: "未选中:" + ((cell && cell.reason) || "约束不满足") + "(原值保留,导出为空单元格)",
      aria: "未选中:" + vt,
    };
  }
  if (state === "hidden") {
    return { state, text: "", valueText: "", title: "已隐藏", aria: "已隐藏" };
  }
  const vt = formatCellValue(cell && cell.value, cu.format, eff);
  return {
    state: "valid",
    text: vt,
    valueText: vt,
    title: (cell && cell.reason) || "",
    aria: vt,
  };
}

/* ========================= LaTeX 选项 / 请求 ========================= */

/** 把表格显示设置转成核心 `table_latex` 的 options(隐藏列整列不输出)。 */
export function buildTableLatexOptions(ui, data, eff) {
  const out = {
    hidden: [],
    titles: {},
    formats: {},
    align: {},
    uncertaintyDigits: clampInt(eff && eff.uncertaintyDigits, 1, 3, 2),
    notation: eff && eff.notation === "sci" ? "sci" : (eff && eff.notation === "plain" ? "plain" : "auto"),
  };
  const cols = (data && Array.isArray(data.columns)) ? data.columns : [];
  for (const col of cols) {
    const cu = columnUI(ui, col);
    if (cu.hidden || col.hidden === true) out.hidden.push(col.key);
    if (cu.title) out.titles[col.key] = cu.title;
    if (cu.format && cu.format !== "auto") out.formats[col.key] = cu.format;
    if (cu.align && cu.align !== "auto") out.align[col.key] = cu.align;
  }
  return out;
}

/** 组装 table_latex 协议请求(由 app 通过 kernelRequest 发送)。 */
export function buildTableLatexRequest(cells, cellId, ui, data, eff) {
  return {
    op: "table_latex",
    language: "0.1",
    cells: cells.map((c) => ({ id: c.id, source: c.source })),
    tableId: cellId,
    options: buildTableLatexOptions(ui, data, eff),
  };
}

/* ========================= DOM 渲染 ========================= */

/**
 * 把表格渲染进 host。
 * @param {HTMLElement} host 结果容器(.cell-result 内由 app 创建)
 * @param {object} opts
 *   data: VTable JSON; ui: 该 cell 的 TableUI; cellId; eff: effectiveDisplay;
 *   requestLatex: async (ui) => {ok, latex?, error?};
 *   copyText?: async (text, toast?) => bool(旧调用方兼容;默认直接用 shared/io.mjs 的 copyText);
 *   onChange: (ui) => void; onToast?: (msg)=>void
 * @returns {{setData:Function, getLatex:Function}}
 */
export function renderTable(host, opts) {
  const o = opts || {};
  const data = o.data || { columns: [], row_keys: [], rowKeys: [] };
  const ui = o.ui && typeof o.ui === "object" ? o.ui : normalizeTableUI(null);
  if (!ui.columns) ui.columns = {};
  const eff = o.eff || { uncertaintyDigits: 2, notation: "auto" };
  const toast = typeof o.onToast === "function" ? o.onToast : () => {};
  const requestLatex = typeof o.requestLatex === "function" ? o.requestLatex : async () => ({ ok: false, error: "LaTeX 预览不可用" });
  const onChange = typeof o.onChange === "function" ? o.onChange : () => {};
  // R2.2 表格直接编辑回调(由 app 生成最小 DSL 源码变更并重跑内核)。
  const onEditColumn = typeof o.onEditColumn === "function" ? o.onEditColumn : null;
  const onLocateColumn = typeof o.onLocateColumn === "function" ? o.onLocateColumn : null;
  const onAddColumn = typeof o.onAddColumn === "function" ? o.onAddColumn : null;
  const onDeleteColumn = typeof o.onDeleteColumn === "function" ? o.onDeleteColumn : null;
  const onAddRow = typeof o.onAddRow === "function" ? o.onAddRow : null;
  const onDeleteRow = typeof o.onDeleteRow === "function" ? o.onDeleteRow : null;
  const rowKeys = Array.isArray(data.rowKeys) ? data.rowKeys : (Array.isArray(data.row_keys) ? data.row_keys : []);

  host.textContent = "";
  const root = el("div", "r2-table-root");
  root.setAttribute("data-r2-table", String(o.cellId || ""));
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "表格结果");

  const head = el("div", "r2-table-head");
  const caption = el("span", "r2-table-caption");
  const legend = el("span", "r2-table-legend", "✓ 有效 · — 缺测 · ⊘ 未选中 · 隐藏列不输出");
  head.appendChild(caption);
  head.appendChild(legend);
  root.appendChild(head);

  // ---- 列设置(显示开关/标题/格式) ----
  const controls = el("div", "r2-table-controls");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "表格列设置");
  const cols = Array.isArray(data.columns) ? data.columns : [];
  for (const col of cols) {
    const cu = columnUI(ui, col);
    const chip = el("div", "r2-col-chip" + (cu.hidden ? " is-hidden" : ""));
    chip.setAttribute("data-col-key", col.key);
    const name = col.name || col.key;
    const lab = el("label", "r2-col-chip-label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "r2-col-toggle";
    cb.checked = !cu.hidden;
    cb.setAttribute("data-col-key", col.key);
    cb.setAttribute("aria-label", "显示列 " + name);
    cb.title = "显示/隐藏该列(只影响显示与导出,不影响计算和行键)";
    cb.addEventListener("mousedown", (e) => e.preventDefault());
    cb.addEventListener("change", () => {
      if (cb.checked) delete ui.columns[col.key]?.hidden;
      else {
        ui.columns[col.key] = Object.assign({}, ui.columns[col.key] || {}, { hidden: true });
      }
      if (ui.columns[col.key] && Object.keys(ui.columns[col.key]).length === 0) delete ui.columns[col.key];
      chip.classList.toggle("is-hidden", !cb.checked);
      onChange(ui);
      refreshBody();
      markLatexStale();
    });
    lab.appendChild(cb);
    lab.appendChild(el("span", "r2-col-chip-name", name));
    chip.appendChild(lab);

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "r2-col-title";
    titleInput.value = cu.title;
    titleInput.placeholder = "自定义标题";
    titleInput.setAttribute("data-col-key", col.key);
    titleInput.setAttribute("aria-label", "列 " + name + " 标题");
    titleInput.title = "自定义表头标题(留空=使用列名 " + name + ")";
    titleInput.addEventListener("change", () => {
      const v = titleInput.value.trim();
      const cur = Object.assign({}, ui.columns[col.key] || {});
      if (v === "") delete cur.title; else cur.title = v;
      if (Object.keys(cur).length) ui.columns[col.key] = cur; else delete ui.columns[col.key];
      onChange(ui);
      refreshBody();
      markLatexStale();
    });
    chip.appendChild(titleInput);

    const fmtSel = document.createElement("select");
    fmtSel.className = "r2-col-format";
    fmtSel.setAttribute("data-col-key", col.key);
    fmtSel.setAttribute("aria-label", "列 " + name + " 格式");
    fmtSel.title = "该列显示/导出格式";
    for (const f of COLUMN_FORMATS) {
      const opt = document.createElement("option");
      opt.value = f.value;
      opt.textContent = f.label;
      fmtSel.appendChild(opt);
    }
    const curFmt = cu.format || "auto";
    fmtSel.value = COLUMN_FORMATS.some((f) => f.value === curFmt) ? curFmt : "auto";
    fmtSel.addEventListener("change", () => {
      const cur = Object.assign({}, ui.columns[col.key] || {});
      if (fmtSel.value === "auto") delete cur.format; else cur.format = fmtSel.value;
      if (Object.keys(cur).length) ui.columns[col.key] = cur; else delete ui.columns[col.key];
      onChange(ui);
      refreshBody();
      markLatexStale();
    });
    chip.appendChild(fmtSel);
    controls.appendChild(chip);
  }
  root.appendChild(controls);

  const bodyHost = el("div", "r2-table-body");
  root.appendChild(bodyHost);

  // ---- LaTeX 工具条 ----
  const tools = el("div", "r2-table-tools");
  const mkBtn = (label, cls, fn, title) => {
    const b = el("button", "mini-btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    if (title) b.title = title;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", fn);
    tools.appendChild(b);
    return b;
  };
  if (onAddColumn) mkBtn("＋列", "r2-add-col", () => onAddColumn(), "新增计算列(写入 table[...] 源码)");
  if (onAddRow) mkBtn("＋行", "r2-add-row", () => onAddRow(), "新增一行(扩展 table 定义域并重算)");
  let latexText = "";
  let latexStale = true;
  let latexError = "";
  let lastRequest = 0;

  const previewWrap = el("div", "r2-latex-wrap hidden");
  const preview = el("pre", "r2-latex-preview");
  preview.setAttribute("aria-label", "LaTeX 预览");
  preview.setAttribute("tabindex", "0");
  preview.textContent = "";
  const previewNote = el("div", "r2-latex-note", "UTF-8 LaTeX tabular · 自动表头/单位/误差/精度/转义 · 隐藏列不输出");
  previewWrap.appendChild(preview);
  previewWrap.appendChild(previewNote);

  const btnPreview = mkBtn("预览 LaTeX", "", () => {
    const showing = !previewWrap.classList.contains("hidden");
    if (showing) {
      previewWrap.classList.add("hidden");
      btnPreview.textContent = "预览 LaTeX";
      return;
    }
    previewWrap.classList.remove("hidden");
    btnPreview.textContent = "收起 LaTeX";
    ensureLatex(true);
  }, "显示/收起由内核生成的 LaTeX tabular");
  const btnCopy = mkBtn("复制 LaTeX", "", async () => {
    const r = await ensureLatex(true);
    if (!r.ok) { toast("LaTeX 生成失败:" + r.error); return; }
    previewWrap.classList.remove("hidden");
    btnPreview.textContent = "收起 LaTeX";
    if (typeof o.copyText === "function") await o.copyText(r.latex, toast);
    else await copyText(r.latex, toast);
  }, "复制 UTF-8 LaTeX tabular(隐藏列与空单元格按规则处理)");
  const btnDownload = mkBtn("下载 .tex", "", async () => {
    const r = await ensureLatex(true);
    if (!r.ok) { toast("LaTeX 生成失败:" + r.error); return; }
    try {
      const fname = latexFilename();
      downloadText(fname, r.latex + "\n", "text/plain;charset=utf-8");
      toast("已下载 " + fname);
    } catch (e) { toast("下载失败:" + String((e && e.message) || e)); }
  }, "下载 UTF-8 .tex 文件");
  root.appendChild(tools);
  root.appendChild(previewWrap);
  host.appendChild(root);

  function latexFilename() {
    return safeFilename((data && data.title) || o.cellId || "table", { fallback: "table" }) + ".tex";
  }

  function markLatexStale() {
    latexStale = true;
    if (!previewWrap.classList.contains("hidden")) ensureLatex(true);
  }

  async function ensureLatex(force) {
    if (!force && !latexStale && latexText) return { ok: true, latex: latexText };
    const my = ++lastRequest;
    preview.textContent = "生成中…";
    let r;
    try { r = await requestLatex(ui); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (my !== lastRequest) return { ok: false, error: "已被新的请求取代" };
    if (r && r.ok && typeof r.latex === "string") {
      latexText = r.latex;
      latexStale = false;
      latexError = "";
      preview.textContent = latexText;
      preview.setAttribute("data-latex-ok", "1");
      return { ok: true, latex: latexText };
    }
    latexError = (r && r.error) || "未知错误";
    latexText = "";
    preview.textContent = "LaTeX 生成失败:" + latexError;
    preview.setAttribute("data-latex-ok", "0");
    return { ok: false, error: latexError };
  }

  function refreshBody() {
    bodyHost.textContent = "";
    const visible = visibleTableColumns(data, ui);
    const hiddenN = hiddenColumnCount(data, ui);
    caption.textContent = "表格 · " + rowKeys.length + " 行 × " + visible.length + " 列" +
      (hiddenN > 0 ? "(隐藏 " + hiddenN + " 列)" : "");
    const table = el("table", "r2-table");
    table.setAttribute("data-cell-id", String(o.cellId || ""));
    table.setAttribute("data-row-count", String(rowKeys.length));
    table.setAttribute("data-visible-cols", String(visible.length));
    table.setAttribute("aria-label", "数据表格(" + rowKeys.length + " 行、" + visible.length + " 列)");
   function beginColumnEdit(hostEl, colIndex, initial, restore) {
     if (!onEditColumn || hostEl.querySelector(".r2-inline-edit")) return;
     const inp = document.createElement("input");
     inp.type = "text";
     inp.className = "r2-inline-edit";
     inp.value = initial || "";
     inp.spellcheck = false;
     inp.setAttribute("aria-label", "编辑列源表达式");
     inp.title = "编辑该列源表达式(整列公式);Enter 应用,Esc 取消";
     let done = false;
     const finish = (apply) => {
       if (done) return;
       done = true;
       const v = inp.value.trim();
       if (apply && v && v !== String(initial || "").trim()) {
         onEditColumn(colIndex, v);
       } else if (typeof restore === "function") {
         restore();
       }
     };
     inp.addEventListener("keydown", (ev) => {
       ev.stopPropagation();
       if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
       else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
     });
     inp.addEventListener("blur", () => finish(true));
     inp.addEventListener("click", (ev) => ev.stopPropagation());
     hostEl.textContent = "";
     hostEl.appendChild(inp);
     try { inp.focus(); inp.select(); } catch (e) { /* 忽略 */ }
   }

    const thead = document.createElement("thead");
    const trh = document.createElement("tr");
    for (const item of visible) {
      const col = item.col;
      const colIndex = item.index;
      const th = document.createElement("th");
      th.scope = "col";
      th.setAttribute("data-col-key", col.key);
      th.setAttribute("data-col-index", String(colIndex));
      th.className = "r2-th align-" + alignOf(item.ui, col);
      const titleSpan = el("span", "r2-th-title", displayColumnTitle(ui, col));
      titleSpan.contentEditable = "true";
      titleSpan.spellcheck = false;
      titleSpan.title = "直接编辑表头显示标题(样式元数据,不改 DSL 计算)";
      titleSpan.addEventListener("focus", () => { titleSpan.dataset.oldTitle = titleSpan.textContent || ""; });
      titleSpan.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") { ev.preventDefault(); titleSpan.blur(); }
        else if (ev.key === "Escape") { ev.preventDefault(); titleSpan.textContent = titleSpan.dataset.oldTitle || ""; titleSpan.blur(); }
      });
      titleSpan.addEventListener("blur", () => {
        const v = String(titleSpan.textContent || "").trim();
        const cur = Object.assign({}, ui.columns[col.key] || {});
        if (v === "" || v === (col.name || col.key)) delete cur.title; else cur.title = v;
        if (Object.keys(cur).length) ui.columns[col.key] = cur; else delete ui.columns[col.key];
        onChange(ui);
        markLatexStale();
        refreshBody();
      });
      th.appendChild(titleSpan);
      if (col.unit) th.appendChild(el("span", "r2-th-unit", " (" + col.unit + ")"));
      if (onEditColumn && colIndex > 0) {
        const fx = document.createElement("button");
        fx.type = "button";
        fx.className = "mini-btn r2-th-expr-btn";
        fx.textContent = "ƒx";
        fx.title = "编辑列源表达式(写入真实 DSL;不把公式静默转静态值)";
        fx.addEventListener("mousedown", (ev) => ev.preventDefault());
        fx.addEventListener("click", (ev) => {
          ev.stopPropagation();
          beginColumnEdit(th, colIndex, col.source || col.name || "0", () => refreshBody());
        });
        th.appendChild(fx);
      }
      if (onDeleteColumn && colIndex > 0) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "mini-btn r2-th-del-col";
        del.textContent = "✕";
        del.title = "删除该列(移除 table[...] 中对应列表达式并重算)";
        del.addEventListener("mousedown", (ev) => ev.preventDefault());
        del.addEventListener("click", (ev) => { ev.stopPropagation(); onDeleteColumn(colIndex); });
        th.appendChild(del);
      }
      th.title = "列 " + (col.name || col.key) + (col.source ? ",源文 " + col.source : "") +
        (col.constraint ? ",约束 " + col.constraint : "");
      trh.appendChild(th);
    }
    if (onDeleteRow) {
      const thAct = document.createElement("th");
      thAct.className = "r2-th-actions";
      thAct.textContent = "行";
      trh.appendChild(thAct);
    }
    thead.appendChild(trh);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    const cellsByCol = visible.map((it) => it.col.cells || []);
    for (let r = 0; r < rowKeys.length; r++) {
      const tr = document.createElement("tr");
      tr.setAttribute("data-row-key", rowKeys[r]);
      tr.setAttribute("data-row-index", String(r + 1));
      for (let k = 0; k < visible.length; k++) {
        const item = visible[k];
        const col = item.col;
        const colIndex = item.index;
        const cell = cellsByCol[k][r] || { state: "missing", reason: "该行无此列单元格" };
        const fmt = formatTableCell(cell, col, ui, eff);
        const td = document.createElement("td");
        td.setAttribute("data-col-key", col.key);
        td.setAttribute("data-col-index", String(colIndex));
        td.setAttribute("data-state", fmt.state);
        td.className = "r2-cell state-" + fmt.state + " align-" + alignOf(item.ui, col);
        td.textContent = fmt.text;
        if (fmt.title) td.title = fmt.title;
        td.setAttribute("aria-label", "行 " + rowKeys[r] + "、" + displayColumnTitle(ui, col) + ":" + fmt.aria);
        if (onEditColumn && colIndex > 0) {
          td.title = (fmt.title ? fmt.title + " · " : "") + "双击编辑该列源表达式(整列公式);Ctrl/⌘+点击定位源表达式";
          td.addEventListener("dblclick", (ev) => {
            ev.preventDefault();
            beginColumnEdit(td, colIndex, col.source || col.name || "0", () => refreshBody());
          });
        }
        if (onLocateColumn) {
          td.addEventListener("click", (ev) => {
            if (ev.ctrlKey || ev.metaKey) {
              ev.preventDefault();
              onLocateColumn(colIndex);
            }
          });
        }
        tr.appendChild(td);
      }
      if (onDeleteRow) {
        const tdAct = document.createElement("td");
        tdAct.className = "r2-cell r2-row-actions";
        const del = document.createElement("button");
        del.type = "button";
        del.className = "mini-btn r2-row-del";
        del.textContent = "✕";
        del.title = "删除该行(从 table 定义域移除行键并保持配对)";
        del.addEventListener("mousedown", (ev) => ev.preventDefault());
        del.addEventListener("click", () => onDeleteRow(rowKeys[r]));
        tdAct.appendChild(del);
        tr.appendChild(tdAct);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    bodyHost.appendChild(table);
    const foot = el("div", "r2-table-foot");
    foot.textContent = rowKeys.length + " 行(缺测/未选中不删行、不压缩;隐藏列不影响行键)" +
      (hiddenN > 0 ? " · 已隐藏 " + hiddenN + " 列(整列不输出)" : "");
    bodyHost.appendChild(foot);
  }

  function alignOf(cu, col) {
    const a = cu && cu.align && cu.align !== "auto" ? cu.align : (col.align && col.align !== "auto" ? col.align : "");
    if (a === "center" || a === "c") return "center";
    if (a === "left" || a === "l") return "left";
    if (a === "right" || a === "r") return "right";
    return "right";
  }

  refreshBody();
  return {
    getData: () => data,
    getLatex: () => latexText,
    refresh: refreshBody,
    ensureLatex,
  };
}

/* ========================= Node 单测辅助 ========================= */

/** 把单元格状态汇总成计数(供测试/摘要)。 */
export function tableStateCounts(data, ui) {
  const counts = { valid: 0, missing: 0, unselected: 0, hidden: 0 };
  const cols = (data && Array.isArray(data.columns)) ? data.columns : [];
  for (const col of cols) {
    const cu = columnUI(ui, col);
    const cells = Array.isArray(col.cells) ? col.cells : [];
    for (const cell of cells) {
      const s = cu.hidden || col.hidden === true ? "hidden" : cellStateOf(col, cell);
      counts[s] += 1;
    }
  }
  return counts;
}

// 供浏览器全局调试(无副作用;Node 下无 window 时跳过)
if (typeof window !== "undefined") {
  window.CairnR2Table = {
    renderTable,
    normalizeTableUI,
    tableUIFor,
    buildTableLatexOptions,
    buildTableLatexRequest,
  };
}
