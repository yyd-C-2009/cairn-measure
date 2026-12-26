/*
 * Cairn Measure R2 · 散点图组件(r2-scatter.mjs)
 * -------------------------------------------
 * R2 §7 两种散点入口 + 表格数据源:
 *  - 手动逐点:点击 SVG 画布落点(数据坐标)、坐标列表双向同步、精确数值编辑、
 *    拖动修正、删除、撤销、粘贴导入;缩放后点击/拖动仍换算到同一数据坐标。
 *    初始值可来自 `scatter[{{1,2},{2,4},{3,9}}]`(内核 VChart manual)。
 *  - 公式模式:横轴表达式 / 纵轴表达式 / 数据选集 三个字段与
 *    `scatter[xExpr, yExpr, 选集]` 文本等价;点来自内核(按同一 row key 成对求值,
 *    缺测/未选中跳过并显示原因)。
 *  - 表格数据源:选一个 table 结果、两列与所选行;任一所选列缺测或未选中即跳过
 *    该点并计数;源表格修改后 page 重跑 → 本组件用新 table 结果重算。
 *  - 自动轴名/单位/范围;可改标题与范围;缩放;导出 SVG/PNG;悬停显示来源行、
 *    行键、坐标及单位。
 *
 * 持久化(Doc 设置,由 page.mjs 存到 doc.settings.scatterUI):
 *   scatterUI = { [cellId]: {
 *     mode?: "manual"|"formula"|"table", title?: string,
 *     xMin?:number, xMax?:number, yMin?:number, yMax?:number, zoom?:number,
 *     points?: [{x:number,y:number}], manualSource?: string,
 *     table?: { tableId:string, xCol:string, yCol:string, rows:null|string[] }
 *   } }
 *
 * 纯函数(normalizeScatterUI / computeScatterModel / toAxisCoord ...)可在 Node 直接
 * import 测试;不在 import 时访问 document。
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const PAD = { l: 68, r: 26, t: 50, b: 58 };
const VBW = 720;
const VBH = 440;

export const SCATTER_VIEW_W = VBW;
export const SCATTER_VIEW_H = VBH;
export const SCATTER_PAD = PAD;

/* ========================= 单位换算(绘图坐标用) ========================= */

const UNIT_BASE = {
  "": 1, "1": 1,
  m: 1, cm: 0.01, mm: 0.001, km: 1000, um: 1e-6, nm: 1e-9,
  g: 0.001, kg: 1, mg: 1e-6, t: 1000,
  s: 1, ms: 0.001, us: 1e-6, min: 60, h: 3600,
  A: 1, K: 1, mol: 1, cd: 1, N: 1, J: 1, W: 1, Pa: 1, Hz: 1, V: 1, C: 1, ohm: 1,
};

function atomFactor(tok) {
  const m = /^([A-Za-z]+)(?:\^(-?\d+))?$/.exec(String(tok).trim());
  if (!m) return 1;
  const base = UNIT_BASE[m[1]];
  if (base === undefined) return 1;
  return Math.pow(base, m[2] ? Number(m[2]) : 1);
}

/** 单位串 → 规范单位倍率(仅支持常见单位;未知单位按 1)。只用于绘图/轴范围换算。 */
export function unitFactor(unit) {
  if (unit === undefined || unit === null) return 1;
  const s = String(unit).trim();
  if (s === "" || s === "1") return 1;
  const parts = s.split("/");
  let num = 1;
  let den = 1;
  for (const f of parts[0].split("*")) num *= atomFactor(f);
  for (let i = 1; i < parts.length; i++) {
    for (const f of parts[i].split("*")) den *= atomFactor(f);
  }
  if (!isFinite(num) || !isFinite(den) || den === 0) return 1;
  return num / den;
}

/** 内核 typed value(int/real/measure)→ 轴单位下的数值;非数值返回 NaN。 */
export function toAxisCoord(raw, axisUnit) {
  if (!raw || typeof raw !== "object") return NaN;
  if (raw.kind === "int" || raw.kind === "real") {
    const v = Number(raw.value);
    return isFinite(v) ? v : NaN;
  }
  if (raw.kind === "measure") {
    const v = Number(raw.value);
    if (!isFinite(v)) return NaN;
    const f = unitFactor(raw.unit);
    const af = unitFactor(axisUnit || "");
    return (v * f) / (af || 1);
  }
  return NaN;
}

/** typed value → 可读坐标文本(带单位与可选误差);用于悬停/列表。 */
export function coordText(raw) {
  if (!raw || typeof raw !== "object") return "—";
  if (raw.kind === "int") return String(raw.value);
  if (raw.kind === "real") return String(Number(raw.value));
  if (raw.kind === "measure") {
    const u = Number(raw.uncertainty) || 0;
    const unit = raw.unit ? " " + raw.unit : "";
    return u > 0 ? "(" + raw.value + " ± " + u + ")" + unit : String(raw.value) + unit;
  }
  if (raw.kind === "bool") return raw.value ? "true" : "false";
  return "—";
}

/* ========================= UI 设置规范化 ========================= */

function finiteOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

export function normalizeScatterUI(raw) {
  const ui = { mode: "", title: "", xMin: null, xMax: null, yMin: null, yMax: null, zoom: 1, points: null, manualSource: "", table: null };
  if (!raw || typeof raw !== "object") return ui;
  if (raw.mode === "manual" || raw.mode === "formula" || raw.mode === "table") ui.mode = raw.mode;
  if (typeof raw.title === "string") ui.title = raw.title;
  ui.xMin = finiteOrNull(raw.xMin);
  ui.xMax = finiteOrNull(raw.xMax);
  ui.yMin = finiteOrNull(raw.yMin);
  ui.yMax = finiteOrNull(raw.yMax);
  const z = Number(raw.zoom);
  ui.zoom = isFinite(z) && z >= 0.1 && z <= 100 ? z : 1;
  if (Array.isArray(raw.points)) {
    const pts = [];
    for (const p of raw.points) {
      if (!p || typeof p !== "object") continue;
      const x = Number(p.x);
      const y = Number(p.y);
      if (isFinite(x) && isFinite(y)) pts.push({ x, y });
    }
    ui.points = pts;
  }
  if (typeof raw.manualSource === "string") ui.manualSource = raw.manualSource;
  if (raw.table && typeof raw.table === "object") {
    const t = raw.table;
    const cfg = {
      tableId: typeof t.tableId === "string" ? t.tableId : "",
      xCol: typeof t.xCol === "string" ? t.xCol : "",
      yCol: typeof t.yCol === "string" ? t.yCol : "",
      rows: Array.isArray(t.rows) ? t.rows.map((k) => String(k)) : null,
    };
    if (cfg.tableId) ui.table = cfg;
  }
  return ui;
}

export function normalizeScatterUISettings(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of Object.keys(raw)) {
    const ui = normalizeScatterUI(raw[id]);
    // 注意:只设了 xMax/yMax 或只缩放过的条目也必须保留(不能只判断 xMin/yMin)
    if (ui.mode || ui.title || ui.points || ui.table || ui.xMin !== null || ui.xMax !== null ||
      ui.yMin !== null || ui.yMax !== null || ui.zoom !== 1) out[id] = ui;
  }
  return out;
}

export function scatterUIFor(settings, cellId) {
  const all = settings && typeof settings === "object" ? settings.scatterUI : null;
  const raw = all && typeof all === "object" ? all[cellId] : null;
  return normalizeScatterUI(raw);
}

/* ========================= 纯模型计算 ========================= */

function fmtTick(v) {
  if (!isFinite(v)) return "";
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) {
    const s = v.toExponential(4);
    const m = /^(-?[0-9.]+)e([+-]?[0-9]+)$/.exec(s);
    if (m) return m[1].replace(/(\.[0-9]*?)0+$/, "$1").replace(/\.$/, "") + "e" + String(parseInt(m[2], 10));
  }
  const s = v.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" ? "0" : s;
}

function niceStep(span, target) {
  const raw = span / Math.max(1, target || 5);
  if (!isFinite(raw) || raw <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  let n;
  if (m <= 1) n = 1;
  else if (m <= 2) n = 2;
  else if (m <= 2.5) n = 2.5;
  else if (m <= 5) n = 5;
  else n = 10;
  return n * p;
}

/** 生成轴刻度(纯函数):返回 [{value,label}]。 */
export function axisTicks(lo, hi, target) {
  const out = [];
  if (!isFinite(lo) || !isFinite(hi) || hi <= lo) return [{ value: lo, label: fmtTick(lo) }];
  const step = niceStep(hi - lo, target || 5);
  const start = Math.ceil(lo / step - 1e-9) * step;
  for (let v = start, i = 0; v <= hi + step * 1e-9 && i < 24; v += step, i++) {
    const r = Math.round(v / step) * step;
    out.push({ value: r, label: fmtTick(r) });
  }
  return out;
}

function defaultScatterTitle(mode, xLabel, yLabel, data) {
  if (mode === "manual") return data && data.title ? data.title : "手动散点图";
  if (yLabel && xLabel) return yLabel + " 对 " + xLabel;
  return (data && data.title) || "散点图";
}

/** 行键:内核 JSON 用 camelCase `rowKeys`;兼容 snake_case `row_keys`(测试/旧数据)。 */
function rowKeysOf(tableData) {
  if (!tableData || typeof tableData !== "object") return [];
  if (Array.isArray(tableData.rowKeys)) return tableData.rowKeys;
  if (Array.isArray(tableData.row_keys)) return tableData.row_keys;
  return [];
}

function pickDefaultColumns(cols) {
  const list = Array.isArray(cols) ? cols : [];
  if (!list.length) return { xCol: "", yCol: "" };
  // 第一列是定义域列;默认取前两个非定义域列作 x/y(只有一个输入列时两轴同列)
  const nonDomain = list.length > 1 ? list.slice(1) : list;
  if (nonDomain.length >= 2) return { xCol: nonDomain[0].key, yCol: nonDomain[1].key };
  return { xCol: nonDomain[0].key, yCol: nonDomain[0].key };
}

/**
 * 由表格数据 + 配置生成散点点与跳过原因(纯函数)。
 * 行配置 rows=null 表示全部行;任一所选列状态非 valid(缺测/未选中)即跳过该点。
 * hidden 只是显示设置,不影响这里(隐藏列仍可作数据源)。
 * @returns {{points:Array, skipped:string[], xUnit:string, yUnit:string, xLabel:string, yLabel:string, totalRows:number, selectedRows:number, error:string}}
 */
export function extractTablePoints(tableData, tableCfg) {
  const out = { points: [], skipped: [], xUnit: "", yUnit: "", xLabel: "", yLabel: "", xKey: "", yKey: "", totalRows: 0, selectedRows: 0, error: "" };
  const cols = tableData && Array.isArray(tableData.columns) ? tableData.columns : [];
  const keys = rowKeysOf(tableData);
  out.totalRows = keys.length;
  if (!cols.length) { out.error = "表格没有列"; return out; }
  const cfg = tableCfg || {};
  let xCol = cols.find((c) => c.key === cfg.xCol);
  let yCol = cols.find((c) => c.key === cfg.yCol);
  if (!xCol || !yCol) {
    const d = pickDefaultColumns(cols);
    if (!xCol) xCol = cols.find((c) => c.key === d.xCol) || cols[0];
    if (!yCol) yCol = cols.find((c) => c.key === d.yCol) || cols[0];
  }
  out.xKey = xCol.key;
  out.yKey = yCol.key;
  out.xLabel = xCol.name || xCol.key;
  out.yLabel = yCol.name || yCol.key;
  out.xUnit = xCol.unit || "";
  out.yUnit = yCol.unit || "";
  const rowSet = Array.isArray(cfg.rows) ? new Set(cfg.rows.map(String)) : null;
  for (let i = 0; i < keys.length; i++) {
    const key = String(keys[i]);
    if (rowSet && !rowSet.has(key)) continue;
    out.selectedRows += 1;
    const xc = xCol.cells && xCol.cells[i] ? xCol.cells[i] : { state: "missing", reason: "该行无此列单元格" };
    const yc = yCol.cells && yCol.cells[i] ? yCol.cells[i] : { state: "missing", reason: "该行无此列单元格" };
    const reasons = [];
    if (xc.state === "missing" || !xc.value) reasons.push("列「" + (xCol.name || xCol.key) + "」缺测");
    else if (xc.state !== "valid") reasons.push("列「" + (xCol.name || xCol.key) + "」未选中(" + (xc.reason || "约束不满足") + ")");
    if (yc.state === "missing" || !yc.value) reasons.push("列「" + (yCol.name || yCol.key) + "」缺测");
    else if (yc.state !== "valid") reasons.push("列「" + (yCol.name || yCol.key) + "」未选中(" + (yc.reason || "约束不满足") + ")");
    if (reasons.length) {
      out.skipped.push("行 " + key + ":" + reasons.join(";"));
      continue;
    }
    out.points.push({ key, xRaw: xc.value, yRaw: yc.value, source: "table" });
  }
  // 坐标换算到首个有效点的显示单位
  const xf = out.xUnit ? unitFactor(out.xUnit) : 1;
  const yf = out.yUnit ? unitFactor(out.yUnit) : 1;
  for (const p of out.points) {
    p.x = toAxisCoord(p.xRaw, out.xUnit) * (xf || 1);
    p.y = toAxisCoord(p.yRaw, out.yUnit) * (yf || 1);
  }
  return out;
}

function rangeOf(points, axis) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    const v = p[axis];
    if (isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!isFinite(lo) || !isFinite(hi)) return null;
  return { lo, hi };
}

/**
 * 由内核 ChartData + scatterUI + 表格结果计算统一绘图模型(纯函数,不修改入参)。
 * tableResults: [{cellId, data: VTable}]
 */
export function computeScatterModel(data, rawUI, tableResults) {
  const ui = normalizeScatterUI(rawUI);
  const tables = Array.isArray(tableResults) ? tableResults : [];
  const d = data && typeof data === "object" ? data : { mode: "manual", points: [], skipped: [] };
  const mode = ui.mode || (d.mode === "formula" || d.mode === "manual" ? d.mode : "manual");
  const model = {
    mode,
    title: "",
    autoTitle: "",
    xLabel: "x",
    yLabel: "y",
    xUnit: "",
    yUnit: "",
    points: [],
    skipped: [],
    skippedCount: 0,
    skippedReason: "",
    xLo: 0,
    xHi: 1,
    yLo: 0,
    yHi: 1,
    auto: { xMin: null, xMax: null, yMin: null, yMax: null },
    zoom: ui.zoom,
    table: null,
    tableData: null,
    tableColumns: [],
    totalRows: 0,
    selectedRows: 0,
    error: "",
    rangeError: "",
    manualPoints: ui.points ? ui.points.map((p) => ({ x: p.x, y: p.y })) : null,
    manualReset: false,
  };

  if (mode === "table") {
    let cfg = ui.table;
    let found = null;
    if (cfg && cfg.tableId) found = tables.find((t) => t.cellId === cfg.tableId);
    if (!found && tables.length) {
      // 表格被删/未配置:回退到第一个表格结果,并给出默认两列(由调用方写回 ui)
      found = tables[0];
      const cols = (found.data && found.data.columns) || [];
      const def = pickDefaultColumns(cols);
      cfg = { tableId: found.cellId, xCol: def.xCol, yCol: def.yCol, rows: null };
    }
    if (!found) {
      model.error = "没有可用的表格结果。请先写一个 table[...] 单元格,或将数据来源切换为公式/手动。";
      model.title = ui.title || "表格散点图";
    } else {
      const cols = (found.data && found.data.columns) || [];
      const cfg2 = cfg || { tableId: found.cellId, xCol: "", yCol: "", rows: null };
      const ext = extractTablePoints(found.data, cfg2);
      // 用 extractTablePoints 解析出的真实列键(默认两列/无效配置回退后),避免把列名当列键
      model.table = {
        tableId: found.cellId,
        xCol: ext.xKey || cfg2.xCol || (cols[0] && cols[0].key) || "",
        yCol: ext.yKey || cfg2.yCol || (cols[0] && cols[0].key) || "",
        rows: Array.isArray(cfg2.rows) ? cfg2.rows.slice() : null,
      };
      model.tableData = found.data;
      model.tableColumns = cols;
      model.xLabel = ext.xLabel || "x";
      model.yLabel = ext.yLabel || "y";
      model.xUnit = ext.xUnit || "";
      model.yUnit = ext.yUnit || "";
      model.points = ext.points;
      model.skipped = ext.skipped;
      model.skippedCount = ext.skipped.length;
      model.skippedReason = ext.skipped.join(";");
      model.totalRows = ext.totalRows;
      model.selectedRows = ext.selectedRows;
      model.error = ext.error || "";
      model.autoTitle = model.yLabel + " 对 " + model.xLabel + "(表格 " + found.cellId + ")";
    }
  } else if (mode === "formula") {
    // 内核 VChart JSON 用 camelCase(xExpr/yExpr);兼容内部/测试的 snake_case
    const dx = d.xExpr || d.x_expr || "";
    const dy = d.yExpr || d.y_expr || "";
    model.xLabel = dx || d.xLabel || "x";
    model.yLabel = dy || d.yLabel || "y";
    model.xUnit = d.xUnit || "";
    model.yUnit = d.yUnit || "";
    model.autoTitle = d.title || ((dy || d.yLabel || "") + " 对 " + (dx || d.xLabel || ""));
    if (d.mode !== "formula") {
      model.error = "当前单元格不是公式散点。请把源码写成 scatter[横轴表达式, 纵轴表达式, 变量 in 选集],或切换数据来源。";
    } else {
      const pts = [];
      for (const p of Array.isArray(d.points) ? d.points : []) {
        const x = toAxisCoord(p.x, model.xUnit);
        const y = toAxisCoord(p.y, model.yUnit);
        if (!isFinite(x) || !isFinite(y)) continue;
        pts.push({ key: String(p.key), x, y, xRaw: p.x, yRaw: p.y, source: p.source || String(p.key) });
      }
      model.points = pts;
      model.skipped = Array.isArray(d.skipped) ? d.skipped.slice() : [];
      model.skippedCount = Number.isFinite(Number(d.skippedCount)) ? Number(d.skippedCount) : model.skipped.length;
      model.skippedReason = d.skippedReason || model.skipped.join(";");
    }
  } else {
    // manual
    let pts = null;
    if (ui.points) {
      pts = ui.points.map((p) => ({ x: p.x, y: p.y }));
    } else if (d.mode === "manual" && Array.isArray(d.points)) {
      // 从 scatter[{{...}}] 初始化;坐标换算到首个点的轴单位
      model.xUnit = d.xUnit || "";
      model.yUnit = d.yUnit || "";
      const xf = model.xUnit ? unitFactor(model.xUnit) : 1;
      const yf = model.yUnit ? unitFactor(model.yUnit) : 1;
      pts = [];
      for (const p of d.points) {
        const x = toAxisCoord(p.x, model.xUnit);
        const y = toAxisCoord(p.y, model.yUnit);
        if (isFinite(x) && isFinite(y)) pts.push({ x: Number((x * (xf || 1)).toPrecision(12)), y: Number((y * (yf || 1)).toPrecision(12)) });
      }
      model.manualReset = true;
      model.manualSourceFromData = d.source || "";
    } else {
      pts = [];
    }
    model.manualPoints = pts;
    model.xLabel = d.x_label || "x";
    model.yLabel = d.y_label || "y";
    if (model.points.length === 0 && ui.points && d.mode === "manual") {
      model.xUnit = d.xUnit || "";
      model.yUnit = d.yUnit || "";
    }
    model.xUnit = model.xUnit || (d.xUnit || "");
    model.yUnit = model.yUnit || (d.yUnit || "");
    model.autoTitle = d.title || "手动散点图";
    const arr = [];
    for (let i = 0; i < pts.length; i++) {
      arr.push({ key: "p" + (i + 1), x: pts[i].x, y: pts[i].y, xRaw: null, yRaw: null, source: "manual" });
    }
    model.points = arr;
  }

  // ---- 自动范围 ----
  const xr = rangeOf(model.points, "x");
  const yr = rangeOf(model.points, "y");
  model.auto = {
    xMin: xr ? xr.lo : null,
    xMax: xr ? xr.hi : null,
    yMin: yr ? yr.lo : null,
    yMax: yr ? yr.hi : null,
  };
  if (xr && xr.lo === xr.hi) { model.auto.xMin = xr.lo - 1; model.auto.xMax = xr.hi + 1; }
  if (yr && yr.lo === yr.hi) { model.auto.yMin = yr.lo - 1; model.auto.yMax = yr.hi + 1; }
  // ---- 自定义范围 + 缩放 ----
  let x0 = ui.xMin !== null ? ui.xMin : (model.auto.xMin !== null ? model.auto.xMin : 0);
  let x1 = ui.xMax !== null ? ui.xMax : (model.auto.xMax !== null ? model.auto.xMax : 1);
  let y0 = ui.yMin !== null ? ui.yMin : (model.auto.yMin !== null ? model.auto.yMin : 0);
  let y1 = ui.yMax !== null ? ui.yMax : (model.auto.yMax !== null ? model.auto.yMax : 1);
  if (!(x1 > x0)) {
    model.rangeError = "横轴范围无效:最小值必须小于最大值;已回退到自动范围。";
    x0 = model.auto.xMin !== null ? model.auto.xMin : 0;
    x1 = model.auto.xMax !== null ? model.auto.xMax : 1;
    if (!(x1 > x0)) { x0 -= 1; x1 += 1; }
  }
  if (!(y1 > y0)) {
    model.rangeError = (model.rangeError ? model.rangeError + " " : "") + "纵轴范围无效:最小值必须小于最大值;已回退到自动范围。";
    y0 = model.auto.yMin !== null ? model.auto.yMin : 0;
    y1 = model.auto.yMax !== null ? model.auto.yMax : 1;
    if (!(y1 > y0)) { y0 -= 1; y1 += 1; }
  }
  const z = isFinite(ui.zoom) && ui.zoom >= 0.1 && ui.zoom <= 100 ? ui.zoom : 1;
  model.zoom = z;
  if (z !== 1) {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hx = (x1 - x0) / 2 / z;
    const hy = (y1 - y0) / 2 / z;
    x0 = cx - hx; x1 = cx + hx; y0 = cy - hy; y1 = cy + hy;
  }
  model.xLo = x0; model.xHi = x1; model.yLo = y0; model.yHi = y1;
  model.title = ui.title && ui.title.trim() ? ui.title.trim() : model.autoTitle;
  model.titleIsCustom = !!(ui.title && ui.title.trim());
  return model;
}

/** 数据坐标 ↔ SVG viewBox 像素坐标(纯函数,供点击/拖动/测试共用)。 */
export function dataToPixel(model, x, y) {
  const pw = VBW - PAD.l - PAD.r;
  const ph = VBH - PAD.t - PAD.b;
  return {
    px: PAD.l + ((x - model.xLo) / (model.xHi - model.xLo)) * pw,
    py: PAD.t + ((model.yHi - y) / (model.yHi - model.yLo)) * ph,
  };
}

export function pixelToData(model, px, py) {
  const pw = VBW - PAD.l - PAD.r;
  const ph = VBH - PAD.t - PAD.b;
  return {
    x: model.xLo + ((px - PAD.l) / pw) * (model.xHi - model.xLo),
    y: model.yHi - ((py - PAD.t) / ph) * (model.yHi - model.yLo),
  };
}

/** 画布点击/拖动换算的取整:4 位小数(精确值可在坐标列表继续编辑)。 */
export function roundCoord(v) {
  return Math.round(v * 1e4) / 1e4;
}

/** 解析粘贴的坐标文本:每行 `x, y`、`(x, y)` 或空白分隔;返回 {points, errors}。 */
export function parsePastedCoords(text) {
  const points = [];
  const errors = [];
  const lines = String(text === undefined || text === null ? "" : text).split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (line === "" || line.startsWith("#")) continue;
    line = line.replace(/^[\[(（]\s*/, "").replace(/\s*[\])）]$/, "");
    const parts = line.split(/[,，;；\t ]+/).filter((s) => s !== "");
    if (parts.length < 2) { errors.push("第 " + (i + 1) + " 行:需要 x 与 y 两个数"); continue; }
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (!isFinite(x) || !isFinite(y)) { errors.push("第 " + (i + 1) + " 行:坐标不是有限数字"); continue; }
    points.push({ x, y });
  }
  return { points, errors };
}

/* ========================= DOM 渲染 ========================= */

function svgEl(tag, attrs, text) {
  const n = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const k of Object.keys(attrs)) {
      if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, String(attrs[k]));
    }
  }
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

const undoStacks = new Map();

function pushUndo(cellId, points) {
  if (!undoStacks.has(cellId)) undoStacks.set(cellId, []);
  const st = undoStacks.get(cellId);
  st.push(points.map((p) => ({ x: p.x, y: p.y })));
  if (st.length > 30) st.shift();
}

/**
 * 渲染散点图组件。
 * @param {HTMLElement} host
 * @param {object} opts {data, ui, cellId, tableResults, eff, onChange, onSourceChange, copyText, toast}
 * @returns {{getModel:Function, getSvg:Function}}
 */
export function renderScatter(host, opts) {
  const o = opts || {};
  const data = o.data || { mode: "manual", points: [], skipped: [] };
  const ui = o.ui && typeof o.ui === "object" ? o.ui : normalizeScatterUI(null);
  const cellId = String(o.cellId || "");
  const tables = Array.isArray(o.tableResults) ? o.tableResults : [];
  const eff = o.eff || { uncertaintyDigits: 2, notation: "auto" };
  const onChange = typeof o.onChange === "function" ? o.onChange : () => {};
  const onSourceChange = typeof o.onSourceChange === "function" ? o.onSourceChange : () => {};
  const toast = typeof o.toast === "function" ? o.toast : () => {};
  let model = null;
  let selectedIndex = -1;
  let dragging = false;

  function persist() { onChange(ui); }

  function initManualFromDataIfNeeded(m) {
    // 手动模式:source 源文变了(用户编辑了源码)→ 用新结果重置点;否则用持久化的点
    if (m.mode !== "manual") return;
    if (ui.mode === "manual" && data.mode !== "manual") return; // 从其它模式切到手动:沿用已有 ui.points
    if (data.mode !== "manual") return;
    const src = data.source || "";
    if (!ui.points || ui.manualSource !== src) {
      if (m.manualReset && Array.isArray(m.manualPoints)) {
        ui.points = m.manualPoints.map((p) => ({ x: p.x, y: p.y }));
        ui.manualSource = src;
        persist();
      }
    }
  }

  function ensureTableConfig(m) {
    if (m.mode !== "table" || !m.table) return;
    const cur = ui.table;
    const cols = m.tableColumns || [];
    const want = m.table;
    if (!cur || cur.tableId !== want.tableId || cur.xCol !== want.xCol || cur.yCol !== want.yCol) {
      ui.table = { tableId: want.tableId, xCol: want.xCol, yCol: want.yCol, rows: cur && Array.isArray(cur.rows) ? cur.rows : null };
      persist();
    }
  }

  function compute() {
    const raw = ui.points ? ui.points : null;
    // normalizeScatterUI 会拷贝 points;这里直接用 ui 原始字段
    const m = computeScatterModel(data, ui, tables);
    initManualFromDataIfNeeded(m);
    ensureTableConfig(m);
    return m;
  }

  function livePoints() {
    // 当前手动点(来自 ui.points;没有时取 model.manualPoints)
    if (Array.isArray(ui.points)) return ui.points;
    if (model && Array.isArray(model.manualPoints)) return model.manualPoints;
    return [];
  }

  function build() {
    model = compute();
    selectedIndex = -1;
    host.textContent = "";
    const root = el("div", "r2-scatter-root");
    root.setAttribute("data-r2-scatter", cellId);
    root.setAttribute("data-mode", model.mode);
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", "散点图结果");

    // ---------- 顶栏:数据来源 / 标题 / 视图范围 / 导出 ----------
    const bar = el("div", "r2-scatter-bar");
    const srcWrap = el("label", "r2-scatter-field");
    srcWrap.appendChild(el("span", "r2-field-label", "数据来源"));
    const srcSel = document.createElement("select");
    srcSel.setAttribute("aria-label", "散点数据来源");
    srcSel.className = "r2-scatter-mode";
    const modeOpts = [
      { v: "formula", t: "公式 / 数组(scatter[...])" },
      { v: "manual", t: "手动坐标" },
    ];
    for (const t of tables) modeOpts.push({ v: "table:" + t.cellId, t: "表格 " + t.cellId });
    for (const mo of modeOpts) {
      const op = document.createElement("option");
      op.value = mo.v;
      op.textContent = mo.t;
      srcSel.appendChild(op);
    }
    srcSel.value = model.mode === "table" ? "table:" + (model.table ? model.table.tableId : "") : model.mode;
    if (!modeOpts.some((x) => x.v === srcSel.value)) srcSel.value = "manual";
    srcSel.addEventListener("change", () => {
      const v = srcSel.value;
      if (v === "formula") { ui.mode = "formula"; }
      else if (v === "manual") {
        ui.mode = "manual";
        if (!Array.isArray(ui.points)) {
          // 从当前公式/表格点转成手动点?保持空白,由用户点击/粘贴
          ui.points = [];
          pushUndo(cellId, []);
          ui.manualSource = data.mode === "manual" ? (data.source || "") : "";
        }
      } else if (v.startsWith("table:")) {
        const tid = v.slice(6);
        const found = tables.find((t) => t.cellId === tid);
        const cols = (found && found.data && found.data.columns) || [];
        const def = pickDefaultColumns(cols);
        ui.mode = "table";
        ui.table = { tableId: tid, xCol: def.xCol, yCol: def.yCol, rows: null };
      }
      persist();
      build();
    });
    srcWrap.appendChild(srcSel);
    bar.appendChild(srcWrap);

    const titleWrap = el("label", "r2-scatter-field");
    titleWrap.appendChild(el("span", "r2-field-label", "标题"));
    const titleIn = document.createElement("input");
    titleIn.type = "text";
    titleIn.className = "r2-scatter-title";
    titleIn.setAttribute("aria-label", "图表标题");
    titleIn.value = ui.title || "";
    titleIn.placeholder = model.autoTitle || "自动标题";
    titleIn.title = "自定义图表标题(留空=自动)";
    titleIn.addEventListener("change", () => { ui.title = titleIn.value.trim(); persist(); build(); });
    titleWrap.appendChild(titleIn);
    bar.appendChild(titleWrap);
    root.appendChild(bar);

    // ---------- 视图范围 + 缩放 + 导出 ----------
    const viewBar = el("div", "r2-scatter-viewbar");
    const mkRange = (label, aria, key) => {
      const w = el("label", "r2-range-field");
      w.appendChild(el("span", "r2-field-label", label));
      const inp = document.createElement("input");
      inp.type = "number";
      inp.step = "any";
      inp.className = "r2-range-input";
      inp.setAttribute("aria-label", aria);
      inp.value = ui[key] === null || ui[key] === undefined ? "" : String(ui[key]);
      inp.placeholder = "自动";
      inp.addEventListener("change", () => {
        const v = inp.value.trim();
        ui[key] = v === "" ? null : (isFinite(Number(v)) ? Number(v) : null);
        persist();
        build();
      });
      w.appendChild(inp);
      return w;
    };
    viewBar.appendChild(mkRange("横轴最小", "横轴范围最小", "xMin"));
    viewBar.appendChild(mkRange("横轴最大", "横轴范围最大", "xMax"));
    viewBar.appendChild(mkRange("纵轴最小", "纵轴范围最小", "yMin"));
    viewBar.appendChild(mkRange("纵轴最大", "纵轴范围最大", "yMax"));
    const mkBtn = (label, aria, fn, cls) => {
      const b = el("button", "mini-btn" + (cls ? " " + cls : ""), label);
      b.type = "button";
      if (aria) b.setAttribute("aria-label", aria);
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", fn);
      return b;
    };
    viewBar.appendChild(mkBtn("放大", "放大图表", () => { ui.zoom = Math.min(100, (Number(ui.zoom) || 1) * 1.5); persist(); build(); }));
    viewBar.appendChild(mkBtn("缩小", "缩小图表", () => { ui.zoom = Math.max(0.1, (Number(ui.zoom) || 1) / 1.5); persist(); build(); }));
    viewBar.appendChild(mkBtn("重置缩放", "重置缩放", () => { ui.zoom = 1; persist(); build(); }));
    viewBar.appendChild(mkBtn("导出 SVG", "导出 SVG", () => exportImage("svg")));
    viewBar.appendChild(mkBtn("导出 PNG", "导出 PNG", () => exportImage("png")));
    root.appendChild(viewBar);
    if (model.rangeError) {
      const warn = el("div", "r2-scatter-warn", model.rangeError);
      warn.setAttribute("role", "status");
      root.appendChild(warn);
    }

    // ---------- 模式专属控件 ----------
    if (model.mode === "formula") {
      const fields = el("div", "r2-formula-fields");
      const mkField = (label, aria, val, cls) => {
        const w = el("label", "r2-formula-field");
        w.appendChild(el("span", "r2-field-label", label));
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "r2-formula-input " + (cls || "");
        inp.setAttribute("aria-label", aria);
        inp.value = val || "";
        inp.spellcheck = false;
        w.appendChild(inp);
        fields.appendChild(w);
        return inp;
      };
      const xIn = mkField("横轴表达式", "横轴表达式", data.xExpr || data.x_expr || "", "r2-formula-x");
      const yIn = mkField("纵轴表达式", "纵轴表达式", data.yExpr || data.y_expr || "", "r2-formula-y");
      const sIn = mkField("数据选集", "数据选集", data.selection || "", "r2-formula-selection");
      sIn.placeholder = "例如 n in 1..12 或 (1..12)[i -> x[i] < 100]";
      const apply = el("button", "mini-btn primary", "应用公式");
      apply.type = "button";
      apply.setAttribute("aria-label", "应用公式");
      apply.title = "用这三个字段重写单元格源码 scatter[横轴, 纵轴, 选集] 并重算";
      apply.addEventListener("click", () => {
        const x = xIn.value.trim(), y = yIn.value.trim(), s = sIn.value.trim();
        if (!x || !y || !s) { toast("公式模式需要横轴表达式、纵轴表达式与数据选集"); return; }
        onSourceChange("scatter[" + x + ", " + y + ", " + s + "]");
      });
      fields.appendChild(apply);
      const hint = el("div", "r2-scatter-hint", "文本等价:scatter[横轴表达式, 纵轴表达式, 变量 in 选集];按同一行键成对求值,缺测/未选中整点跳过。");
      root.appendChild(fields);
      root.appendChild(hint);
    } else if (model.mode === "manual") {
      const ctr = el("div", "r2-manual-controls");
      const ta = document.createElement("textarea");
      ta.className = "r2-paste-input";
      ta.setAttribute("aria-label", "粘贴坐标");
      ta.rows = 1;
      ta.placeholder = "粘贴坐标:每行 x, y(或 (x, y));导入后追加到下方列表";
      ctr.appendChild(ta);
      ctr.appendChild(mkBtn("导入坐标", "导入坐标", () => {
        const parsed = parsePastedCoords(ta.value);
        if (parsed.errors.length) { toast("坐标解析失败:" + parsed.errors[0]); return; }
        if (!parsed.points.length) { toast("没有可导入的坐标"); return; }
        const cur = livePoints().map((p) => ({ x: p.x, y: p.y }));
        pushUndo(cellId, cur);
        ui.points = cur.concat(parsed.points);
        if (data.mode === "manual") ui.manualSource = data.source || "";
        if (ui.mode !== "manual") ui.mode = "manual";
        persist();
        build();
      }));
      ctr.appendChild(mkBtn("撤销", "撤销上一步", () => {
        const st = undoStacks.get(cellId) || [];
        if (!st.length) { toast("没有可撤销的散点编辑"); return; }
        const prev = st.pop();
        if (data.mode === "manual") ui.manualSource = data.source || "";
        ui.points = prev.map((p) => ({ x: p.x, y: p.y }));
        if (ui.mode !== "manual") ui.mode = "manual";
        persist();
        build();
        toast("已撤销上一步散点编辑");
      }));
      ctr.appendChild(mkBtn("清空点", "清空所有点", () => {
        const cur = livePoints();
        if (!cur.length) return;
        pushUndo(cellId, cur);
        ui.points = [];
        if (data.mode === "manual") ui.manualSource = data.source || "";
        if (ui.mode !== "manual") ui.mode = "manual";
        persist();
        build();
      }));
      root.appendChild(ctr);
      const hint = el("div", "r2-scatter-hint", "点击画布落点(按当前视图的数据坐标),拖动点修正,列表可精确编辑;缩放后数据坐标不变。");
      root.appendChild(hint);
    } else {
      // table source controls
      if (model.tableData) {
        const ctr = el("div", "r2-table-source");
        const mkSel = (label, aria, options, current) => {
          const w = el("label", "r2-formula-field");
          w.appendChild(el("span", "r2-field-label", label));
          const s = document.createElement("select");
          s.setAttribute("aria-label", aria);
          for (const op of options) {
            const o2 = document.createElement("option");
            o2.value = op.v;
            o2.textContent = op.t;
            s.appendChild(o2);
          }
          s.value = current;
          w.appendChild(s);
          ctr.appendChild(w);
          return s;
        };
        const tSel = mkSel("表格", "散点表格", tables.filter((t) => t.data && Array.isArray(t.data.columns) && t.data.columns.length).map((t) => ({ v: t.cellId, t: t.cellId })), model.table ? model.table.tableId : "");
        tSel.addEventListener("change", () => {
          const found = tables.find((t) => t.cellId === tSel.value);
          const cols = (found && found.data && found.data.columns) || [];
          const def = pickDefaultColumns(cols);
          ui.mode = "table";
          ui.table = { tableId: tSel.value, xCol: def.xCol, yCol: def.yCol, rows: null };
          persist();
          build();
        });
        const colOpts = (model.tableColumns || []).map((c) => ({ v: c.key, t: (c.name || c.key) + (c.unit ? " (" + c.unit + ")" : "") }));
        const xSel = mkSel("横轴列", "横轴列", colOpts, model.table ? model.table.xCol : "");
        xSel.addEventListener("change", () => {
          ui.mode = "table";
          ui.table = Object.assign({}, ui.table || model.table, { xCol: xSel.value, rows: Array.isArray(ui.table && ui.table.rows) ? ui.table.rows.slice() : null });
          persist();
          build();
        });
        const ySel = mkSel("纵轴列", "纵轴列", colOpts, model.table ? model.table.yCol : "");
        ySel.addEventListener("change", () => {
          ui.mode = "table";
          ui.table = Object.assign({}, ui.table || model.table, { yCol: ySel.value, rows: Array.isArray(ui.table && ui.table.rows) ? ui.table.rows.slice() : null });
          persist();
          build();
        });
        const rowKeys = rowKeysOf(model.tableData);
        const cfgRows = ui.table && Array.isArray(ui.table.rows) ? new Set(ui.table.rows) : null;
        const picker = el("div", "r2-row-picker");
        picker.setAttribute("role", "group");
        picker.setAttribute("aria-label", "表格所选行");
        for (const key of rowKeys) {
          const lab = el("label", "r2-row-check");
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = !cfgRows || cfgRows.has(String(key));
          cb.setAttribute("data-row-key", String(key));
          cb.setAttribute("aria-label", "行 " + key);
          cb.addEventListener("change", () => {
            const cur = Array.isArray(ui.table && ui.table.rows) ? new Set(ui.table.rows) : new Set(rowKeys.map(String));
            if (cb.checked) cur.add(String(key)); else cur.delete(String(key));
            ui.mode = "table";
            ui.table = Object.assign({}, ui.table || model.table, { rows: Array.from(cur) });
            persist();
            build();
          });
          lab.appendChild(cb);
          lab.appendChild(el("span", "r2-row-key", String(key)));
          picker.appendChild(lab);
        }
        ctr.appendChild(picker);
        const rowBtns = el("div", "r2-row-btns");
        rowBtns.appendChild(mkBtn("全选行", "全选行", () => {
          ui.mode = "table";
          ui.table = Object.assign({}, ui.table || model.table, { rows: null });
          persist();
          build();
        }));
        rowBtns.appendChild(mkBtn("清空所选行", "清空所选行", () => {
          ui.mode = "table";
          ui.table = Object.assign({}, ui.table || model.table, { rows: [] });
          persist();
          build();
        }));
        rowBtns.appendChild(el("span", "r2-row-info", "所选行 " + model.selectedRows + " / " + model.totalRows));
        ctr.appendChild(rowBtns);
        ctr.appendChild(el("div", "r2-scatter-hint", "表格数据源:任一所用列缺测或未选中即跳过该点并计数;隐藏列仍可参与计算(隐藏只影响输出)。"));
        root.appendChild(ctr);
      }
    }

    if (model.error) {
      const ebox = el("div", "r2-scatter-error");
      ebox.setAttribute("role", "status");
      ebox.textContent = model.error;
      root.appendChild(ebox);
    }

    // ---------- SVG 图 ----------
    const plotHost = el("div", "r2-plot-host");
    const svg = buildSvg(model);
    plotHost.appendChild(svg);
    root.appendChild(plotHost);

    // ---------- 悬停信息 ----------
    const info = el("div", "r2-scatter-info");
    info.setAttribute("role", "status");
    info.setAttribute("aria-live", "polite");
    info.textContent = "悬停或聚焦数据点查看来源行、行键、坐标与单位。";
    root.appendChild(info);

    // ---------- 跳过信息 ----------
    const skip = el("div", "r2-scatter-skipped" + (model.skippedCount > 0 ? " has-skip" : ""));
    skip.setAttribute("role", "status");
    skip.setAttribute("data-skipped-count", String(model.skippedCount));
    if (model.skippedCount > 0) {
      skip.textContent = "跳过 " + model.skippedCount + " 个点:" + (model.skipped.length ? model.skipped.join(";") : (model.skippedReason || "缺测或未选中"));
    } else {
      skip.textContent = "未跳过数据点(点数 " + model.points.length + ")";
    }
    root.appendChild(skip);

    // ---------- 手动坐标列表 ----------
    if (model.mode === "manual") {
      const pts = livePoints();
      const wrap = el("div", "r2-points-wrap");
      wrap.appendChild(el("div", "r2-points-title", "坐标列表(点 " + pts.length + " 个;与画布双向同步)"));
      const list = el("div", "r2-points-list");
      for (let i = 0; i < pts.length; i++) {
        const row = el("div", "r2-point-row");
        row.setAttribute("data-point-index", String(i + 1));
        row.appendChild(el("span", "r2-point-idx", "#" + (i + 1)));
        const mkNum = (axis, label) => {
          const inp = document.createElement("input");
          inp.type = "number";
          inp.step = "any";
          inp.className = "r2-point-input";
          inp.value = String(pts[i][axis]);
          inp.setAttribute("aria-label", "点 " + (i + 1) + " " + label + "坐标");
          inp.setAttribute("data-axis", axis);
          inp.addEventListener("change", () => {
            const v = Number(inp.value);
            if (inp.value.trim() === "" || !isFinite(v)) { inp.classList.add("invalid"); toast("坐标必须是有限数字"); return; }
            const cur = livePoints().map((p) => ({ x: p.x, y: p.y }));
            pushUndo(cellId, cur);
            if (ui.mode !== "manual") ui.mode = "manual";
            if (!Array.isArray(ui.points)) ui.points = cur;
            if (data.mode === "manual") ui.manualSource = data.source || "";
            ui.points[i][axis] = v;
            persist();
            build();
          });
          return inp;
        };
        row.appendChild(mkNum("x", "横"));
        row.appendChild(mkNum("y", "纵"));
        const del = mkBtn("删除", "删除点 " + (i + 1), () => {
          const cur = livePoints().map((p) => ({ x: p.x, y: p.y }));
          pushUndo(cellId, cur);
          ui.points = cur.filter((_p, j) => j !== i);
          if (ui.mode !== "manual") ui.mode = "manual";
          if (data.mode === "manual") ui.manualSource = data.source || "";
          persist();
          build();
        }, "r2-point-del");
        row.appendChild(del);
        list.appendChild(row);
      }
      if (!pts.length) list.appendChild(el("div", "r2-points-empty", "还没有点:点击画布、粘贴坐标,或在上方编辑源码为 scatter[{{1,2},{2,4},{3,9}}]。"));
      wrap.appendChild(list);
      root.appendChild(wrap);
    }

    host.appendChild(root);

    /* ---------- 事件与导出 ---------- */

    function pointInfo(p) {
      const parts = [];
      const src = model.mode === "table"
        ? "表格 " + (model.table ? model.table.tableId : "") + " · 行键 " + p.key
        : (model.mode === "formula" ? "选集 " + (data.selection || "") + " · 行键 " + p.key : "手动点 #" + p.key.replace(/^p/, ""));
      parts.push("来源:" + src);
      if (p.xRaw || p.yRaw) {
        parts.push("坐标:(" + coordText(p.xRaw) + ", " + coordText(p.yRaw) + ")");
      } else {
        parts.push("坐标:(" + p.x + (model.xUnit ? " " + model.xUnit : "") + ", " + p.y + (model.yUnit ? " " + model.yUnit : "") + ")");
      }
      if (model.xUnit || model.yUnit) parts.push("轴单位:x " + (model.xUnit || "无量纲") + ", y " + (model.yUnit || "无量纲"));
      parts.push("轴:" + model.xLabel + " / " + model.yLabel);
      return parts.join(" · ");
    }

    const circles = svg.querySelectorAll("circle.r2-point");
    circles.forEach((c, idx) => {
      const p = model.points[idx];
      if (!p) return;
      c.addEventListener("pointerenter", () => { info.textContent = pointInfo(p); });
      c.addEventListener("pointerleave", () => { info.textContent = "悬停或聚焦数据点查看来源行、行键、坐标与单位。"; });
      c.addEventListener("focus", () => { info.textContent = pointInfo(p); });
      c.addEventListener("blur", () => { info.textContent = "悬停或聚焦数据点查看来源行、行键、坐标与单位。"; });
      c.addEventListener("pointerdown", (ev) => {
        if (model.mode !== "manual") return;
        ev.preventDefault();
        ev.stopPropagation();
        selectedIndex = idx;
        circles.forEach((cc, j) => cc.classList.toggle("selected", j === idx));
        startDrag(idx, ev);
      });
    });

    // 点击画布落点(仅手动模式;点本身/控件不触发)
    svg.addEventListener("click", (ev) => {
      if (model.mode !== "manual") return;
      const t = ev.target;
      if (t && t.closest && t.closest("circle.r2-point")) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const vx = ((ev.clientX - rect.left) / rect.width) * VBW;
      const vy = ((ev.clientY - rect.top) / rect.height) * VBH;
      if (vx < PAD.l || vx > VBW - PAD.r || vy < PAD.t || vy > VBH - PAD.b) return;
      const d = pixelToData(model, vx, vy);
      const cur = livePoints().map((p) => ({ x: p.x, y: p.y }));
      pushUndo(cellId, cur);
      if (ui.mode !== "manual") ui.mode = "manual";
      if (!Array.isArray(ui.points)) ui.points = cur;
      if (data.mode === "manual") ui.manualSource = data.source || "";
      ui.points.push({ x: roundCoord(d.x), y: roundCoord(d.y) });
      persist();
      build();
    });

    svg.addEventListener("keydown", (ev) => {
      if (model.mode !== "manual") return;
      if ((ev.key === "Delete" || ev.key === "Backspace") && selectedIndex >= 0 && selectedIndex < livePoints().length) {
        ev.preventDefault();
        const cur = livePoints().map((p) => ({ x: p.x, y: p.y }));
        pushUndo(cellId, cur);
        ui.points = cur.filter((_p, j) => j !== selectedIndex);
        if (ui.mode !== "manual") ui.mode = "manual";
        if (data.mode === "manual") ui.manualSource = data.source || "";
        persist();
        build();
      }
    });

    function startDrag(idx, ev) {
      if (model.mode !== "manual") return;
      const pts = livePoints().map((p) => ({ x: p.x, y: p.y }));
      if (idx < 0 || idx >= pts.length) return;
      pushUndo(cellId, pts);
      dragging = true;
      const startPts = pts.map((p) => ({ x: p.x, y: p.y }));
      const svgRect = svg.getBoundingClientRect();
      const consume = (e) => {
        if (!dragging) return;
        const vx = ((e.clientX - svgRect.left) / svgRect.width) * VBW;
        const vy = ((e.clientY - svgRect.top) / svgRect.height) * VBH;
        const d = pixelToData(model, vx, vy);
        const nx = roundCoord(d.x);
        const ny = roundCoord(d.y);
        startPts[idx] = { x: nx, y: ny };
        // 实时更新圆点与坐标输入(不重建 DOM,保持拖动流畅)
        const c = circles[idx];
        if (c) {
          const pos = dataToPixel(model, nx, ny);
          c.setAttribute("cx", String(pos.px));
          c.setAttribute("cy", String(pos.py));
        }
        const row = root.querySelector('.r2-point-row[data-point-index="' + (idx + 1) + '"]');
        if (row) {
          const ix = row.querySelector('input[data-axis="x"]');
          const iy = row.querySelector('input[data-axis="y"]');
          if (ix) ix.value = String(nx);
          if (iy) iy.value = String(ny);
        }
        const p = model.points[idx];
        if (p) { p.x = nx; p.y = ny; }
        info.textContent = pointInfo({ key: "p" + (idx + 1), x: nx, y: ny, xRaw: null, yRaw: null, source: "manual" });
      };
      const finish = () => {
        if (!dragging) return;
        dragging = false;
        window.removeEventListener("pointermove", consume);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        if (ui.mode !== "manual") ui.mode = "manual";
        ui.points = startPts;
        if (data.mode === "manual") ui.manualSource = data.source || "";
        persist();
        build();
      };
      window.addEventListener("pointermove", consume);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    }

    function exportImage(kind) {
      const svgNow = svg;
      if (!svgNow) return;
      try {
        const clone = svgNow.cloneNode(true);
        clone.setAttribute("xmlns", SVG_NS);
        clone.setAttribute("width", String(VBW));
        clone.setAttribute("height", String(VBH));
        // 选中/悬停类不导出
        clone.querySelectorAll(".selected").forEach((n) => n.classList.remove("selected"));
        const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
        if (kind === "svg") {
          const blob = new Blob([text], { type: "image/svg+xml;charset=utf-8" });
          downloadBlob(blob, "scatter-" + (cellId || "chart") + ".svg");
          toast("已导出 SVG");
          return;
        }
        const blob = new Blob([text], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          try {
            const scale = 2;
            const canvas = document.createElement("canvas");
            canvas.width = VBW * scale;
            canvas.height = VBH * scale;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            canvas.toBlob((png) => {
              if (!png) { toast("PNG 导出失败"); return; }
              downloadBlob(png, "scatter-" + (cellId || "chart") + ".png");
              toast("已导出 PNG");
            }, "image/png");
          } catch (e) { URL.revokeObjectURL(url); toast("PNG 导出失败:" + String((e && e.message) || e)); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); toast("PNG 导出失败:SVG 无法载入"); };
        img.src = url;
      } catch (e) { toast("导出失败:" + String((e && e.message) || e)); }
    }

    function downloadBlob(blob, filename) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    return svg;
  }

  /* ---------- SVG 构建(纯 DOM,内联样式保证导出独立可读) ---------- */

  function buildSvg(m) {
    const svg = svgEl("svg", {
      class: "r2-scatter-svg",
      viewBox: "0 0 " + VBW + " " + VBH,
      width: VBW,
      height: VBH,
      role: "img",
      tabindex: "0",
      "aria-label": "散点图:" + m.title + ",共 " + m.points.length + " 点" + (m.skippedCount ? ",跳过 " + m.skippedCount + " 点" : ""),
      "data-point-count": m.points.length,
      "data-skipped-count": m.skippedCount,
    });
    const pw = VBW - PAD.l - PAD.r;
    const ph = VBH - PAD.t - PAD.b;
    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: VBW, height: VBH, fill: "#ffffff" }));
    svg.appendChild(svgEl("rect", {
      x: PAD.l, y: PAD.t, width: pw, height: ph,
      fill: "#fbfcfe", stroke: "#c9d3df", "stroke-width": 1, class: "r2-plot-bg",
    }));
    // 标题
    svg.appendChild(svgEl("text", {
      x: PAD.l, y: 26, "font-size": 17, "font-weight": 600, fill: "#1b2b3a", class: "r2-chart-title",
    }, m.title));
    // 网格与刻度
    const xt = axisTicks(m.xLo, m.xHi, 5);
    const yt = axisTicks(m.yLo, m.yHi, 5);
    for (const t of xt) {
      const x = PAD.l + ((t.value - m.xLo) / (m.xHi - m.xLo)) * pw;
      if (x < PAD.l - 0.5 || x > PAD.l + pw + 0.5) continue;
      svg.appendChild(svgEl("line", { x1: x, y1: PAD.t, x2: x, y2: PAD.t + ph, stroke: "#e6ebf2", "stroke-width": 1 }));
      svg.appendChild(svgEl("line", { x1: x, y1: PAD.t + ph, x2: x, y2: PAD.t + ph + 5, stroke: "#7a8a9a", "stroke-width": 1 }));
      svg.appendChild(svgEl("text", {
        x: x, y: PAD.t + ph + 19, "font-size": 11, fill: "#5b6b7b", "text-anchor": "middle", class: "r2-tick",
      }, t.label));
    }
    for (const t of yt) {
      const y = PAD.t + ((m.yHi - t.value) / (m.yHi - m.yLo)) * ph;
      if (y < PAD.t - 0.5 || y > PAD.t + ph + 0.5) continue;
      svg.appendChild(svgEl("line", { x1: PAD.l, y1: y, x2: PAD.l + pw, y2: y, stroke: "#e6ebf2", "stroke-width": 1 }));
      svg.appendChild(svgEl("line", { x1: PAD.l - 5, y1: y, x2: PAD.l, y2: y, stroke: "#7a8a9a", "stroke-width": 1 }));
      svg.appendChild(svgEl("text", {
        x: PAD.l - 8, y: y + 4, "font-size": 11, fill: "#5b6b7b", "text-anchor": "end", class: "r2-tick",
      }, t.label));
    }
    svg.appendChild(svgEl("line", { x1: PAD.l, y1: PAD.t + ph, x2: PAD.l + pw, y2: PAD.t + ph, stroke: "#7a8a9a", "stroke-width": 1.2 }));
    svg.appendChild(svgEl("line", { x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: PAD.t + ph, stroke: "#7a8a9a", "stroke-width": 1.2 }));
    // 轴名 + 单位(自动)
    const xAxisText = m.xLabel + (m.xUnit ? " / " + m.xUnit : "");
    const yAxisText = m.yLabel + (m.yUnit ? " / " + m.yUnit : "");
    svg.appendChild(svgEl("text", {
      x: PAD.l + pw / 2, y: VBH - 16, "font-size": 13, fill: "#1b2b3a", "text-anchor": "middle", class: "r2-axis-label r2-axis-x",
    }, xAxisText));
    svg.appendChild(svgEl("text", {
      x: 18, y: PAD.t + ph / 2, "font-size": 13, fill: "#1b2b3a", "text-anchor": "middle",
      transform: "rotate(-90 18 " + (PAD.t + ph / 2) + ")", class: "r2-axis-label r2-axis-y",
    }, yAxisText));
    // 点
    const g = svgEl("g", { class: "r2-points" });
    for (let i = 0; i < m.points.length; i++) {
      const p = m.points[i];
      const pos = dataToPixel(m, p.x, p.y);
      const inView = pos.px >= PAD.l - 1 && pos.px <= PAD.l + pw + 1 && pos.py >= PAD.t - 1 && pos.py <= PAD.t + ph + 1;
      const c = svgEl("circle", {
        class: "r2-point" + (inView ? "" : " out-of-view"),
        cx: pos.px, cy: pos.py, r: 5.5,
        fill: "#c0392b", stroke: "#ffffff", "stroke-width": 1.5,
        tabindex: "0",
        "data-key": p.key,
        "data-point-index": i,
        "data-x": p.x, "data-y": p.y,
        "aria-label": "数据点 " + (i + 1) + ",行键 " + p.key + ",坐标 (" + p.x + ", " + p.y + ")",
      });
      const tip = "行键 " + p.key + " · 来源 " + (m.mode === "table" ? "表格 " + (m.table ? m.table.tableId : "") : (m.mode === "formula" ? (data.selection || "公式") : "手动")) +
        " · (" + (p.xRaw ? coordText(p.xRaw) : p.x + (m.xUnit ? " " + m.xUnit : "")) + ", " + (p.yRaw ? coordText(p.yRaw) : p.y + (m.yUnit ? " " + m.yUnit : "")) + ")";
      c.appendChild(svgEl("title", null, tip));
      g.appendChild(c);
    }
    svg.appendChild(g);
    if (!m.points.length) {
      svg.appendChild(svgEl("text", {
        x: PAD.l + pw / 2, y: PAD.t + ph / 2, "font-size": 13, fill: "#7a8a9a", "text-anchor": "middle", class: "r2-empty-plot",
      }, m.mode === "manual" ? "点击画布添加数据点,或粘贴坐标" : "当前选集没有可用数据点"));
    }
    return svg;
  }

  build();
  return {
    getModel: () => model,
    getSvg: () => host.querySelector("svg.r2-scatter-svg"),
    refresh: () => { build(); },
  };
}

// 供浏览器全局调试(无副作用;Node 下无 window 时跳过)
if (typeof window !== "undefined") {
  window.CairnR2Scatter = {
    renderScatter,
    computeScatterModel,
    extractTablePoints,
    parsePastedCoords,
    toAxisCoord,
    dataToPixel,
    pixelToData,
    axisTicks,
  };
}
