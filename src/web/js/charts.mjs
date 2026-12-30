/*
 * Cairn Measure R2 · 图表组件(charts.mjs)
 * --------------------------------------
 * R2 §7 两种散点入口 + 表格数据源:
 *  - 手动逐点:点击 SVG 画布落点(数据坐标)、坐标列表双向同步、精确数值编辑、
 *    拖动修正、删除、撤销、粘贴导入;缩放后点击/拖动仍换算到同一数据坐标。
 *    初始值可来自 `scatter[{{1,2},{2,4},{3,9}}]`(内核 VChart manual)。
 *  - 公式模式:横轴表达式 / 纵轴表达式 / 数据选集 三个字段与
 *    `scatter[xExpr, yExpr, 选集]` 文本等价;点来自内核(按同一 row key 成对求值,
 *    缺测/未选中跳过并显示原因)。
 *  - 表格数据源:选一个 table 结果、两列与所选行;任一所选列缺测或未选中即跳过
 *    该点并计数;源表格修改后 app 重跑 → 本组件用新 table 结果重算。
 *  - 自动轴名/单位/范围;可改标题与范围;缩放;导出 SVG/PNG;悬停显示来源行、
 *    行键、坐标及单位。
 *
 * 持久化(Doc 设置,由 app.mjs 存到 doc.settings.scatterUI):
 *   scatterUI = { [cellId]: {
 *     mode?: "manual"|"formula"|"table", title?: string,
 *     xMin?:number, xMax?:number, yMin?:number, yMax?:number, zoom?:number,
 *     points?: [{x:number,y:number}], manualSource?: string,
 *     table?: { tableId:string, xCol:string, yCol:string, rows:null|string[] }
 *   } }
 *
 * 纯函数(normalizeScatterUI / computeScatterModel / toAxisCoord ...)可在 Node 直接
 * import 测试;不在 import 时访问 document。
 * 单位换算/轴刻度原语来自 shared/units.mjs;unitFactor / toAxisCoord / axisTicks
 * 仍由本模块 re-export(保持既有公开 API)。SVG/PNG 下载共用 shared/io.mjs。
 */

import {
  CURVE_PALETTE,
  SCATTER_DEFAULT_LEGEND,
  SCATTER_DEFAULT_COLOR,
  SCATTER_DEFAULT_MARKER,
  sanitizeColor,
  sanitizeStyle,
  sanitizeMarker,
  buildFigureExportModel,
} from "./export-model.mjs";
import { axisTicks, fmtTick, toAxisCoord, unitFactor } from "./shared/units.mjs";
import { downloadBlob } from "./shared/io.mjs";
import { el } from "./shared/dom.mjs";
import { patchScatterSource } from "./r22-model.mjs";

// 公开 API 保持:原图表组件导出的单位/轴函数继续从 charts.mjs 可取。
export { unitFactor, toAxisCoord, axisTicks };

const SVG_NS = "http://www.w3.org/2000/svg";
const PAD = { l: 68, r: 26, t: 50, b: 58 };
const VBW = 720;
const VBH = 440;

export const SCATTER_VIEW_W = VBW;
export const SCATTER_VIEW_H = VBH;
export const SCATTER_PAD = PAD;

/* ========================= 坐标文本(typed value → 显示) ========================= */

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

/** 测量量误差换算到轴单位(无误差/非测量返回 null)。 */
function measureAxisError(raw, axisUnit) {
  if (!raw || typeof raw !== "object" || raw.kind !== "measure") return null;
  const u = Number(raw.uncertainty) || 0;
  if (!(u > 0) || !isFinite(u)) return null;
  const f = unitFactor(raw.unit);
  const af = unitFactor(axisUnit || "");
  const v = (u * f) / (af || 1);
  return isFinite(v) && v > 0 ? v : null;
}

/* ========================= UI 设置规范化 ========================= */

function finiteOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

/* ---- R2.1:连续曲线图层 UI 白名单 ---- */

const LAYER_ID_RE = /^[A-Za-z0-9_:-]+$/;

function cleanLayerColor(v) {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : "";
}

function cleanLayerStyle(v) {
  return v === "solid" || v === "dashed" || v === "dotted" ? v : "";
}

/** 单个 UI 图层白名单:{id,name,expr,color,style,hidden}。id 非法返回 null。 */
function normalizeCurveLayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || !LAYER_ID_RE.test(id)) return null;
  const expr = typeof raw.expr === "string" ? raw.expr : "";
  const name = typeof raw.name === "string" && raw.name.trim() !== "" ? raw.name : expr;
  return {
    id,
    name,
    expr,
    color: cleanLayerColor(raw.color),
    style: cleanLayerStyle(raw.style),
    hidden: raw.hidden === true,
  };
}

/** UI 图层数组规范化:去重(同 id 保留首个)、丢弃非法项。 */
function normalizeCurveLayers(raw) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const item of raw) {
    const layer = normalizeCurveLayer(item);
    if (!layer || seen.has(layer.id)) continue;
    seen.add(layer.id);
    out.push(layer);
  }
  return out;
}

/** 核心图层覆盖白名单:{name?,color?,style?,hidden?,removed?}(稀疏,只留出现的合法字段)。 */
function normalizeLayerOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const id of Object.keys(raw)) {
    if (!LAYER_ID_RE.test(id)) continue;
    const v = raw[id];
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    const o = {};
    if (typeof v.name === "string") {
      const nm = v.name.trim();
      if (nm !== "") o.name = nm;
    }
    const col = cleanLayerColor(v.color);
    if (col !== "") o.color = col;
    const st = cleanLayerStyle(v.style);
    if (st !== "") o.style = st;
    if (typeof v.hidden === "boolean") o.hidden = v.hidden;
    if (typeof v.removed === "boolean") o.removed = v.removed;
    if (Object.keys(o).length) out[id] = o;
  }
  return out;
}

export function normalizeScatterUI(raw) {
  const ui = { mode: "", title: "", xMin: null, xMax: null, yMin: null, yMax: null, zoom: 1, points: null, manualSource: "", table: null };
  if (!raw || typeof raw !== "object") return ui;
  if (raw.mode === "manual" || raw.mode === "formula" || raw.mode === "table" || raw.mode === "plot") ui.mode = raw.mode;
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
  // ---- R2.1 追加字段:只在输入里出现时才追加,保持旧 UI 对象的键集合不变
  //      (旧测试断言 normalizeScatterUI(旧形状) 的 Object.keys;新字段仍完整保留/规范化)。
  if (Array.isArray(raw.layers)) ui.layers = normalizeCurveLayers(raw.layers);
  if (raw.layerOverrides && typeof raw.layerOverrides === "object" && !Array.isArray(raw.layerOverrides)) {
    ui.layerOverrides = normalizeLayerOverrides(raw.layerOverrides);
  }
  if (typeof raw.legend === "string") ui.legend = raw.legend;
  if (typeof raw.scatterColor === "string") ui.scatterColor = cleanLayerColor(raw.scatterColor);
  if (typeof raw.scatterMarker === "string") ui.scatterMarker = sanitizeMarker(raw.scatterMarker, "");
  return ui;
}

export function normalizeScatterUISettings(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of Object.keys(raw)) {
    const ui = normalizeScatterUI(raw[id]);
    // 注意:只设了 xMax/yMax 或只缩放过的条目也必须保留(不能只判断 xMin/yMin)
    // R2.1:只有 layers / layerOverrides / legend / scatterColor / scatterMarker 的条目也保留。
    const hasCurveUI = (ui.layers && ui.layers.length > 0) ||
      (ui.layerOverrides && Object.keys(ui.layerOverrides).length > 0) ||
      !!ui.legend || !!ui.scatterColor || !!ui.scatterMarker;
    if (ui.mode || ui.title || ui.points || ui.table || ui.xMin !== null || ui.xMax !== null ||
      ui.yMin !== null || ui.yMax !== null || ui.zoom !== 1 || hasCurveUI) out[id] = ui;
  }
  return out;
}

export function scatterUIFor(settings, cellId) {
  const all = settings && typeof settings === "object" ? settings.scatterUI : null;
  const raw = all && typeof all === "object" ? all[cellId] : null;
  return normalizeScatterUI(raw);
}

/* ========================= 纯模型计算 ========================= */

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

/* ---- R2.1:CurveData 合并 / 参数域计算(纯函数辅助) ---- */

function strOf(v) {
  return typeof v === "string" ? v : "";
}

function pickField(obj, camel, snake) {
  if (!obj || typeof obj !== "object") return undefined;
  return obj[camel] !== undefined ? obj[camel] : obj[snake];
}

function finiteCoord(v) {
  if (typeof v === "number") return isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return isFinite(n) ? n : null;
  }
  return null;
}

function normalizeCurvePoint(p) {
  if (!p || typeof p !== "object") return null;
  const x = finiteCoord(p.x);
  const y = finiteCoord(p.y);
  if (x === null || y === null) return null;
  return { x, y };
}

/** 段:首尾过滤非有限点;少于 2 个有限点的段不可绘制,丢弃(绝不输出 NaN/Inf)。 */
function normalizeCurveSegments(rawSegs) {
  const out = [];
  if (!Array.isArray(rawSegs)) return out;
  for (const seg of rawSegs) {
    const pts = seg && typeof seg === "object" && Array.isArray(seg.points)
      ? seg.points
      : (Array.isArray(seg) ? seg : []);
    const cleaned = [];
    for (const p of pts) {
      const q = normalizeCurvePoint(p);
      if (q) cleaned.push(q);
    }
    if (cleaned.length >= 2) out.push({ points: cleaned });
  }
  return out;
}

/** 核心 CurveData → 模型曲线(未应用 UI 覆盖)。非法项返回 null。 */
function normalizeCoreCurve(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const id = strOf(raw.id).trim();
  if (!id) return null;
  const expr = strOf(raw.expr);
  const name = strOf(raw.name).trim() !== "" ? strOf(raw.name) : (expr || id);
  const legend = strOf(raw.legend).trim() !== "" ? strOf(raw.legend) : name;
  const segments = normalizeCurveSegments(raw.segments);
  let state = strOf(raw.state);
  if (state !== "ok" && state !== "paused" && state !== "invalid" && state !== "empty") {
    state = segments.length ? "ok" : "empty";
  }
  const dloRaw = pickField(raw, "domainLo", "domain_lo");
  const dhiRaw = pickField(raw, "domainHi", "domain_hi");
  const dlo = finiteOrNull(dloRaw);
  const dhi = finiteOrNull(dhiRaw);
  const breaks = Array.isArray(raw.breaks)
    ? raw.breaks.map((b) => String(b)).filter((s) => s.trim() !== "")
    : [];
  let sampleCount = Number(pickField(raw, "sampleCount", "sample_count"));
  if (!isFinite(sampleCount)) sampleCount = segments.reduce((n, s) => n + s.points.length, 0);
  return {
    id,
    name,
    legend,
    expr,
    color: sanitizeColor(raw.color, CURVE_PALETTE[index % CURVE_PALETTE.length]),
    style: sanitizeStyle(raw.style, "solid"),
    hidden: raw.hidden === true,
    removed: false,
    state,
    reason: strOf(raw.reason),
    param: strOf(raw.param),
    domainLo: dlo,
    domainHi: dhi,
    domainUnit: strOf(pickField(raw, "domainUnit", "domain_unit")),
    unit: strOf(raw.unit),
    segments,
    core: true,
    breaks,
    sampleCount,
  };
}

/** 参数域:优先 data.domain*;缺失边界时回退到核心曲线 domainLo/Hi 的并集。 */
function buildDomain(d, coreCurves, xParam, chartKind) {
  let lo = finiteOrNull(pickField(d, "domainLo", "domain_lo"));
  let hi = finiteOrNull(pickField(d, "domainHi", "domain_hi"));
  let param = strOf(pickField(d, "xParam", "x_param"));
  if (!param && coreCurves.length && coreCurves[0].param) param = coreCurves[0].param;
  const rawUnit = pickField(d, "domainUnit", "domain_unit");
  let unit = strOf(rawUnit);
  // "" 是合法无量纲域单位;只有字段缺失(null/undefined)时才回退曲线域单位。
  if ((rawUnit === undefined || rawUnit === null) && coreCurves.length && coreCurves[0].domainUnit) unit = coreCurves[0].domainUnit;
  let text = strOf(pickField(d, "domainText", "domain_text"));
  if (lo === null || hi === null) {
    let flo = Infinity;
    let fhi = -Infinity;
    for (const c of coreCurves) {
      if (c.domainLo !== null && c.domainHi !== null && isFinite(c.domainLo) && isFinite(c.domainHi)) {
        if (c.domainLo < flo) flo = c.domainLo;
        if (c.domainHi > fhi) fhi = c.domainHi;
      }
    }
    if (isFinite(flo) && isFinite(fhi)) {
      if (lo === null) lo = flo;
      if (hi === null) hi = fhi;
    }
  }
  const hasAny = lo !== null || hi !== null || param !== "" || text !== "" ||
    chartKind === "plot" || chartKind === "curve" || chartKind === "fit";
  if (!hasAny) return null;
  let valid = false;
  let reason = "";
  if (lo === null || hi === null) {
    valid = false;
    reason = "缺少完整的参数域上下界（需要有限实数边界）";
  } else if (!(hi > lo)) {
    valid = false;
    reason = lo === hi
      ? ("参数域只有一个点（" + (param || "参数") + "=" + lo + "），不能形成连续曲线")
      : "参数域边界无效：上界必须大于下界";
  } else {
    valid = true;
  }
  if (!text && valid) {
    text = (param || "参数") + " in " + Number(lo.toPrecision(10)) + ".." + Number(hi.toPrecision(10)) +
      (unit ? " " + unit : "");
  }
  return { lo, hi, unit, param, text, valid, reason };
}

/**
 * 自动范围单轴:有内核 auto 字段则采用(须成对且上下界合法;单边则只覆盖该边),
 * 否则用回退范围(旧算法:点 ∪ 域 ∪ 可见曲线);lo==hi 时像旧逻辑一样 ±1 展开。
 */
function resolveAutoBounds(fLo, fHi, aLo, aHi) {
  let lo = fLo;
  let hi = fHi;
  if (aLo !== null && aHi !== null) {
    if (aHi >= aLo) { lo = aLo; hi = aHi; }
  } else if (aLo !== null) {
    if (hi === null || aLo < hi) lo = aLo;
  } else if (aHi !== null) {
    if (lo === null || aHi > lo) hi = aHi;
  }
  if (lo !== null && hi !== null && lo === hi) { lo -= 1; hi += 1; }
  return [lo, hi];
}

const NO_CURVE_MANUAL_REASON = "当前为手动点集模式：手动点集没有参数域，不能叠加连续函数；切回公式模式后自动恢复。";
const NO_CURVE_TABLE_REASON = "当前为表格数据源模式：表格点集没有参数域，不能叠加连续函数；切回公式模式后自动恢复。";
const NO_CURVE_DEFAULT_REASON = "横轴必须直接绑定当前迭代参数，且需要有效的参数域，才能叠加连续函数。";

function hasCurveKernelFields(d) {
  if (!d || typeof d !== "object") return false;
  return ["chartKind", "chart_kind", "curves", "canCurve", "can_curve", "curveReason", "curve_reason",
    "xParam", "x_param", "domainLo", "domain_lo", "domainText", "domain_text"].some((k) => k in d);
}

/**
 * 由内核 ChartData + scatterUI + 表格结果计算统一绘图模型(纯函数,不修改入参)。
 * tableResults: [{cellId, data: VTable}]
 */
export function computeScatterModel(data, rawUI, tableResults) {
  const ui = normalizeScatterUI(rawUI);
  const tables = Array.isArray(tableResults) ? tableResults : [];
  const d = data && typeof data === "object" ? data : { mode: "manual", points: [], skipped: [] };
  // R2.1:chartKind 由内核给出("scatter"|"plot"|"curve";旧数据缺省 scatter)。
  let chartKind = "scatter";
  const rawKind = pickField(d, "chartKind", "chart_kind");
  if (rawKind === "plot" || rawKind === "curve" || rawKind === "fit" || rawKind === "scatter" || rawKind === "dataset") chartKind = rawKind;
  else if (d.mode === "plot") chartKind = "plot";
  let mode;
  if (chartKind === "plot") mode = "plot";
  else if (chartKind === "fit") mode = "formula";
  else if (chartKind === "dataset") mode = "dataset";
  else if (ui.mode === "manual" || ui.mode === "table" || ui.mode === "formula") mode = ui.mode;
  else if (d.mode === "formula" || d.mode === "curve" || chartKind === "curve") mode = "formula";
  else mode = "manual";
  const model = {
    mode,
    chartKind,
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
    // ---- R2.1 追加(旧字段全部保留) ----
    curves: [],
    legendEntries: [],
    domain: null,
    canCurve: false,
    curveReason: "",
    layersPaused: [],
    warnings: [],
    xParam: "",
    sampledWindow: null,
    curveUI: false,
    cellId: "",
    scatterLegend: SCATTER_DEFAULT_LEGEND,
    scatterColor: SCATTER_DEFAULT_COLOR,
    scatterMarker: SCATTER_DEFAULT_MARKER,
  };

  if (mode === "plot") {
    // plot[...]:无散点、无公式三字段;横轴=迭代参数,曲线由内核给出。
    model.points = [];
    const xp = strOf(pickField(d, "xParam", "x_param"));
    model.xParam = xp;
    model.xUnit = strOf(d.xUnit) || strOf(pickField(d, "domainUnit", "domain_unit"));
    model.yUnit = strOf(d.yUnit);
    model.xLabel = strOf(d.xLabel) || xp || "t";
    model.yLabel = strOf(d.yLabel) || "y";
    const names = [];
    for (const c of Array.isArray(d.curves) ? d.curves : []) {
      if (!c || typeof c !== "object") continue;
      const nm = strOf(c.name) || strOf(c.legend) || strOf(c.expr);
      if (nm && names.indexOf(nm) < 0) names.push(nm);
    }
    model.autoTitle = strOf(d.title) || names.join(", ") || "函数图";
    model.skipped = [];
    model.skippedCount = 0;
    model.skippedReason = "";
  } else if (mode === "table") {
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
  } else if (mode === "dataset") {
    // R3.1 数据集散点:scatter[表, "x列", "y列"];点来自内核表列(含原始值与误差)
    model.xLabel = strOf(d.xLabel) || strOf(d.xExpr) || "x";
    model.yLabel = strOf(d.yLabel) || strOf(d.yExpr) || "y";
    model.xUnit = strOf(d.xUnit) || "";
    model.yUnit = strOf(d.yUnit) || "";
    model.xParam = strOf(pickField(d, "xParam", "x_param"));
    model.autoTitle = strOf(d.title) || (model.yLabel + " 对 " + model.xLabel);
    const pts = [];
    for (const p of Array.isArray(d.points) ? d.points : []) {
      if (!p || typeof p !== "object") continue;
      const x = toAxisCoord(p.x, model.xUnit);
      const y = toAxisCoord(p.y, model.yUnit);
      if (!isFinite(x) || !isFinite(y)) continue;
      pts.push({ key: String(p.key), x, y, xRaw: p.x, yRaw: p.y, source: p.source || String(p.key) });
    }
    model.points = pts;
    model.skipped = Array.isArray(d.skipped) ? d.skipped.slice() : [];
    model.skippedCount = Number.isFinite(Number(d.skippedCount)) ? Number(d.skippedCount) : model.skipped.length;
    model.skippedReason = d.skippedReason || model.skipped.join(";");
  } else if (mode === "formula") {
    // 内核 VChart JSON 用 camelCase(xExpr/yExpr);兼容内部/测试的 snake_case
    const dx = d.xExpr || d.x_expr || "";
    const dy = d.yExpr || d.y_expr || "";
    const xp = strOf(pickField(d, "xParam", "x_param"));
    model.xParam = xp;
    model.xLabel = dx || d.xLabel || (chartKind === "curve" ? (xp || "x") : "x");
    model.yLabel = dy || d.yLabel || "y";
    model.xUnit = d.xUnit || "";
    model.yUnit = d.yUnit || "";
    const yName = dy || d.yLabel || "";
    const xName = dx || d.xLabel || xp || "";
    model.autoTitle = d.title || (yName && xName ? yName + " 对 " + xName : (chartKind === "curve" ? "函数图" : "散点图"));
    if (d.mode !== "formula" && d.mode !== "curve" && chartKind !== "curve" && chartKind !== "fit") {
      model.error = "当前单元格不是公式散点。请把源码写成 scatter[横轴表达式, 纵轴表达式, 变量 in 选集],或切换数据来源。";
    } else {
      const pts = [];
      for (const p of Array.isArray(d.points) ? d.points : []) {
        if (!p || typeof p !== "object") continue;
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
        if (!p || typeof p !== "object") continue;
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

  // ---- R2.1:散点样式 / 曲线合并 / 参数域 / 图例 / 警告 ----
  model.fit = d.fit && typeof d.fit === "object" ? d.fit : null;
  model.fitnl = d.fitnl && typeof d.fitnl === "object" ? d.fitnl : null;
  model.spectrum = d.spectrum && typeof d.spectrum === "object" ? d.spectrum : null;
  model.scatterLegend = typeof ui.legend === "string" && ui.legend.trim() !== "" ? ui.legend.trim() : SCATTER_DEFAULT_LEGEND;
  model.scatterColor = sanitizeColor(ui.scatterColor, SCATTER_DEFAULT_COLOR);
  model.scatterMarker = sanitizeMarker(ui.scatterMarker, SCATTER_DEFAULT_MARKER);

  const uiLayers = Array.isArray(ui.layers) ? ui.layers : [];
  const uiLayerIds = new Set(uiLayers.map((l) => l.id));
  const overrides = ui.layerOverrides && typeof ui.layerOverrides === "object" ? ui.layerOverrides : {};
  const rawCore = Array.isArray(d.curves) ? d.curves : [];
  const coreOrder = [];
  const coreSeen = new Set();
  const uiOnlyMode = chartKind !== "plot" && (mode === "manual" || mode === "table");
  for (let i = 0; i < rawCore.length; i++) {
    const c = normalizeCoreCurve(rawCore[i], coreOrder.length);
    if (!c) continue;
    // 已被移除的 UI 图层:内核重跑前排仍可能返回旧 u_* 采样;ui.layers 已无该项 → 过期,忽略。
    if (/^u_\d+$/.test(c.id) && !uiLayerIds.has(c.id)) continue;
    // 手动/表格模式不发送 overlays:即使旧结果里还有 u_* 采样,也立即显示为暂停(等重跑后内核不再返回)。
    if (uiOnlyMode && /^u_\d+$/.test(c.id)) continue;
    if (coreSeen.has(c.id)) continue;
    coreSeen.add(c.id);
    coreOrder.push(c);
  }
  const xParamRaw = strOf(pickField(d, "xParam", "x_param"));
  if (!model.xParam) model.xParam = xParamRaw;
  const domainUnitRaw = strOf(pickField(d, "domainUnit", "domain_unit")) ||
    (coreOrder.length ? coreOrder[0].domainUnit : "");
  const rawDomain = buildDomain(d, coreOrder, xParamRaw, chartKind);
  // manual/table 由前端数据源决定,当前没有参数域;切回 formula 自动恢复 data.domain。
  const domain = mode === "manual" || mode === "table" ? null : rawDomain;

  const curves = [];
  for (let i = 0; i < coreOrder.length; i++) {
    const c = coreOrder[i];
    const ul = uiLayerIds.has(c.id) ? uiLayers.find((l) => l.id === c.id) : null;
    // UI 图层当前设置是 u_* 图层的即时真相(隐藏/改名/调色/线型在重跑前立刻生效)。
    if (ul) {
      if (ul.name && ul.name.trim() !== "") { c.name = ul.name; c.legend = ul.name; }
      if (ul.expr) c.expr = ul.expr;
      if (ul.color) c.color = ul.color;
      if (ul.style) c.style = ul.style;
      c.hidden = ul.hidden === true;
    }
    if (!c.param) c.param = xParamRaw;
    if (!c.domainUnit) c.domainUnit = domainUnitRaw;
    if (!c.unit) c.unit = strOf(d.yUnit);
    // 覆盖(核心 text 图层的主编辑入口;u_* 图层若也有覆盖同样生效,但以 ui.layers 为即时真相)。
    const ov = overrides[c.id];
    if (ov && typeof ov === "object") {
      if (typeof ov.name === "string" && ov.name !== "") { c.name = ov.name; c.legend = ov.name; }
      if (ov.color) c.color = ov.color;
      if (ov.style) c.style = ov.style;
      if (typeof ov.hidden === "boolean") c.hidden = ov.hidden;
      if (ov.removed === true) c.removed = true;
    }
    curves.push(c);
  }

  // ---- canCurve / curveReason:data.canCurve 且 UI 模式为 formula(或 plot);manual/table false ----
  const rawCan = d.canCurve === true || d.can_curve === true;
  const baseCanCurve = chartKind === "plot" ? (d.canCurve !== false && d.can_curve !== false) : rawCan;
  let canCurve = baseCanCurve;
  let curveReason = strOf(pickField(d, "curveReason", "curve_reason"));
  if (chartKind !== "plot" && mode === "manual") {
    canCurve = false;
    curveReason = NO_CURVE_MANUAL_REASON;
  } else if (chartKind !== "plot" && mode === "table") {
    canCurve = false;
    curveReason = NO_CURVE_TABLE_REASON;
  } else if (!baseCanCurve) {
    canCurve = false;
    if (!curveReason) curveReason = chartKind === "curve" ? "该图继承的图形不能叠加连续函数。" : NO_CURVE_DEFAULT_REASON;
  }

  function pausedReason() {
    if (mode === "manual" && chartKind !== "plot") return NO_CURVE_MANUAL_REASON;
    if (mode === "table" && chartKind !== "plot") return NO_CURVE_TABLE_REASON;
    if (!baseCanCurve) return curveReason || NO_CURVE_DEFAULT_REASON;
    return "该 UI 图层尚未被内核采样（可能尚未运行，或内核未接收 overlays）；请重新运行。";
  }

  const layersPaused = [];
  for (const ul of uiLayers) {
    if (coreSeen.has(ul.id)) continue;
    const nm = ul.name && ul.name.trim() !== "" ? ul.name : (ul.expr || ul.id);
    const color = ul.color || CURVE_PALETTE[curves.length % CURVE_PALETTE.length];
    const style = ul.style || "solid";
    const reason = pausedReason();
    layersPaused.push({ id: ul.id, name: nm, expr: ul.expr, color, style, hidden: ul.hidden === true, reason });
    curves.push({
      id: ul.id, name: nm, legend: nm, expr: ul.expr, color, style, hidden: ul.hidden === true, removed: false,
      state: "paused", reason, param: xParamRaw,
      domainLo: domain ? domain.lo : null, domainHi: domain ? domain.hi : null,
      domainUnit: domain ? domain.unit : domainUnitRaw, unit: strOf(d.yUnit),
      segments: [], core: false, breaks: [], sampleCount: 0,
    });
  }

  model.curves = curves;
  model.layersPaused = layersPaused;
  model.domain = domain;
  model.canCurve = canCurve;
  model.curveReason = curveReason;
  model.curveUI = (chartKind === "plot" || chartKind === "curve" || hasCurveKernelFields(d) ||
    curves.length > 0 || layersPaused.length > 0) &&
    (chartKind === "plot" || chartKind === "curve" || mode === "formula" || layersPaused.length > 0 ||
      curves.some((c) => c.core));

  const swLo = finiteOrNull(pickField(d, "sampledWindowLo", "sampled_window_lo"));
  const swHi = finiteOrNull(pickField(d, "sampledWindowHi", "sampled_window_hi"));
  model.sampledWindow = swLo !== null && swHi !== null && swHi > swLo ? { lo: swLo, hi: swHi } : null;

  // 图例:散点(有点且非 plot)+ 可见、未移除、state ok 且有可绘制段的曲线;隐藏/暂停/无效/空不入图例。
  const legendEntries = [];
  if (model.points.length > 0 && chartKind !== "plot") {
    legendEntries.push({
      kind: "scatter", id: "scatter", label: model.scatterLegend, color: model.scatterColor,
      style: "solid", marker: model.scatterMarker, hidden: false,
    });
  }
  for (const c of curves) {
    if (c.hidden || c.removed || c.state !== "ok" || !c.segments.length) continue;
    legendEntries.push({
      kind: "curve", id: c.id, label: c.legend || c.name, color: c.color, style: c.style, marker: "", hidden: false,
    });
  }
  model.legendEntries = legendEntries;

  // 警告:参数域问题 + canCurve 原因 + 暂停/无效/空曲线 + 断线提示(旧 scatter 数据无新字段 → 无警告)。
  const warnings = [];
  if (domain && !domain.valid) warnings.push("参数域无效：" + domain.reason);
  if (!canCurve && curveReason && model.curveUI) warnings.push("无法叠加连续函数：" + curveReason);
  for (const c of curves) {
    const nm = c.name || c.id;
    if (c.state === "paused") warnings.push((c.core ? "曲线「" : "图层「") + nm + "」已暂停" + (c.reason ? "：" + c.reason : ""));
    else if (c.state === "invalid") warnings.push("曲线「" + nm + "」无效" + (c.reason ? "：" + c.reason : ""));
    else if (c.state === "empty") warnings.push("曲线「" + nm + "」没有可绘制点" + (c.reason ? "：" + c.reason : ""));
    if (c.state === "ok" && c.breaks.length) warnings.push("曲线「" + nm + "」：" + c.breaks.join("；"));
  }
  model.warnings = warnings;

  // ---- 自动范围(旧算法 + 内核 auto_* + 曲线/参数域) ----
  const xr = rangeOf(model.points, "x");
  const yr = rangeOf(model.points, "y");
  let fxLo = xr ? xr.lo : null;
  let fxHi = xr ? xr.hi : null;
  let fyLo = yr ? yr.lo : null;
  let fyHi = yr ? yr.hi : null;
  // 仅 plot/curve 图或确有核心采样曲线时,fallback 才并入域/曲线;paused UI 图层不撑大自动范围。
  const hasCurveFeature = chartKind === "plot" || chartKind === "curve" || coreOrder.length > 0;
  if (hasCurveFeature) {
    // 横轴包含完整参数域(即使曲线暂时隐藏);不因 zoom 窗口缩小。
    if (domain && domain.lo !== null && domain.hi !== null && isFinite(domain.lo) && isFinite(domain.hi)) {
      fxLo = fxLo === null ? domain.lo : Math.min(fxLo, domain.lo);
      fxHi = fxHi === null ? domain.hi : Math.max(fxHi, domain.hi);
    }
    for (const c of curves) {
      if (c.hidden || c.removed || c.state !== "ok" || !c.segments.length) continue;
      for (const seg of c.segments) {
        for (const p of seg.points) {
          if (fxLo === null || p.x < fxLo) fxLo = p.x;
          if (fxHi === null || p.x > fxHi) fxHi = p.x;
          if (fyLo === null || p.y < fyLo) fyLo = p.y;
          if (fyHi === null || p.y > fyHi) fyHi = p.y;
        }
      }
    }
  }
  const aXLo = finiteOrNull(pickField(d, "autoXMin", "auto_x_min"));
  const aXHi = finiteOrNull(pickField(d, "autoXMax", "auto_x_max"));
  const aYLo = finiteOrNull(pickField(d, "autoYMin", "auto_y_min"));
  const aYHi = finiteOrNull(pickField(d, "autoYMax", "auto_y_max"));
  const ax = resolveAutoBounds(fxLo, fxHi, aXLo, aXHi);
  const ay = resolveAutoBounds(fyLo, fyHi, aYLo, aYHi);
  model.auto = { xMin: ax[0], xMax: ax[1], yMin: ay[0], yMax: ay[1] };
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

const undoStacks = new Map();
let clipSeq = 0;

function pushUndo(cellId, points) {
  if (!undoStacks.has(cellId)) undoStacks.set(cellId, []);
  const st = undoStacks.get(cellId);
  st.push(points.map((p) => ({ x: p.x, y: p.y })));
  if (st.length > 30) st.shift();
}

/**
 * 渲染散点图组件。
 * @param {HTMLElement} host
 * @param {object} opts {data, ui, cellId, tableResults, eff, onChange, onSourceChange, toast,
 *   onLayerChange?, onZoomRefine?, onCopyTikz?, onDownloadTex?, onExportLatex?,
 *   caption?, labelId?, labelName?, number?, refs?}
 * @returns {{getModel:Function, getSvg:Function, refresh:Function, getExportModel:Function, setMeta:Function}}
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
  const onLayerChange = typeof o.onLayerChange === "function" ? o.onLayerChange : () => {};
  const onZoomRefine = typeof o.onZoomRefine === "function" ? o.onZoomRefine : null;
  const onSeriesSelect = typeof o.onSeriesSelect === "function" ? o.onSeriesSelect : () => {};
  // 导出元数据:页面可在渲染后通过 handle.setMeta({caption,labelId,labelName,number,refs}) 更新。
  const meta = {
    cellId,
    caption: o.caption,
    labelId: o.labelId,
    labelName: o.labelName,
    number: o.number,
    refs: o.refs,
    warnings: o.warnings,
  };
  let model = null;
  let selectedIndex = -1;
  let selectedSeriesId = null;
  let dragging = false;
  let hoverCurves = [];
  let boxMode = false;
  let boxDrag = null;

  function persist() { onChange(ui); }

  /** R2.2 手动点变化 → 最小改写真实 DSL 中 scatter[...] 的点集(保留 label 包装/注释)。 */
  function syncManualPointsToSource() {
    if (typeof o.onSourceChange !== "function" || !model || model.mode !== "manual") return;
    const pts = livePoints().map((p) => ({ x: Number(p.x), y: Number(p.y) })).filter((p) => isFinite(p.x) && isFinite(p.y));
    const base = String(o.source || data.source || "");
    const patched = patchScatterSource(base, { points: pts });
    if (patched && patched.ok && patched.changed) {
      try { onSourceChange(patched.source); } catch (e) { /* 忽略 */ }
    }
  }

  /** 当前预览模型 → figure export model(每次都取最新 model 与 meta)。 */
  function buildExportModelNow(extra) {
    const mm = Object.assign({}, meta, extra && typeof extra === "object" ? extra : {});
    return buildFigureExportModel(model, mm);
  }

  /** 图层/覆盖变更:persist → onLayerChange → rebuild。 */
  function commitLayerChange(change) {
    persist();
    try { onLayerChange(ui, change || {}); } catch (e) { /* 页面回调异常不影响预览 */ }
    build();
  }

  /** 用户主动改 zoom / 轴范围:persist → rebuild → (有曲线/canCurve 时)通知页面细化采样。 */
  function applyUserZoomChange() {
    persist();
    build();
    if (!onZoomRefine || !model) return;
    const hasOkCore = model.curves.some((c) => c.core && c.state === "ok" && !c.hidden && !c.removed && c.segments.length > 0);
    if (!(model.canCurve || hasOkCore)) return;
    const lo = model.xLo;
    const hi = model.xHi;
    if (!(isFinite(lo) && isFinite(hi) && hi > lo)) return;
    try { onZoomRefine(ui, { lo, hi }); } catch (e) { /* 页面回调异常不影响预览 */ }
  }

  /** 导出回调调用:传入 figure export model;可 async;失败 toast。 */
  async function invokeExport(kind) {
    const fn = kind === "tikz" ? o.onCopyTikz : (kind === "tex" ? o.onDownloadTex : o.onExportLatex);
    if (typeof fn !== "function") return;
    try {
      const res = await fn(buildExportModelNow());
      if (res === false || (res && typeof res === "object" && res.ok === false)) {
        toast("导出失败:" + ((res && res.error) || "未知错误"));
      }
    } catch (e) {
      toast("导出失败:" + String((e && e.message) || e));
    }
  }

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
    m.cellId = cellId;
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

  /* ---------- R2.1:曲线面板 / 图例 / 悬停辅助 ---------- */

  function fmtCurveNum(v) {
    if (!isFinite(v)) return "—";
    if (v === 0) return "0";
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) return fmtTick(v);
    return String(Number(v.toPrecision(7)));
  }

  function findCurveInModel(id) {
    if (!model) return null;
    for (const c of model.curves || []) if (c.id === id) return c;
    return null;
  }

  function firstCurvePoint(curve) {
    if (!curve || !Array.isArray(curve.segments)) return null;
    for (const seg of curve.segments) {
      if (seg && Array.isArray(seg.points) && seg.points.length) return seg.points[0];
    }
    return null;
  }

  /** 曲线上某采样点的悬停信息:函数名 · 参数 t=… · 值 … unit · 图例。 */
  function curveInfo(curve, pt) {
    const name = curve.name || curve.legend || curve.id;
    const param = curve.param || (model && model.xParam) || "t";
    const parts = ["函数名：" + name];
    if (pt && isFinite(pt.x)) {
      const pu = curve.domainUnit || (model && model.xUnit) || "";
      parts.push("参数 " + param + "=" + fmtCurveNum(pt.x) + (pu ? " " + pu : ""));
    } else {
      const dom = curve.domainLo !== null && curve.domainLo !== undefined && curve.domainHi !== null && curve.domainHi !== undefined
        ? fmtCurveNum(curve.domainLo) + ".." + fmtCurveNum(curve.domainHi) + ((curve.domainUnit || "") ? " " + curve.domainUnit : "")
        : "—";
      parts.push("参数 " + param + " ∈ " + dom);
    }
    if (pt && isFinite(pt.y)) {
      const yu = curve.unit || (model && model.yUnit) || "";
      parts.push("值 " + fmtCurveNum(pt.y) + (yu ? " " + yu : ""));
    }
    parts.push("图例：" + (curve.legend || name));
    return parts.join(" · ");
  }

  function legendInfo(ent) {
    if (ent.kind === "scatter") {
      return "散点图例：" + ent.label + " · 颜色 " + ent.color + " · 标记 " + (ent.marker || "o");
    }
    return "曲线图例：" + ent.label;
  }

  function uiLayersNow() {
    if (!Array.isArray(ui.layers)) ui.layers = [];
    return ui.layers;
  }

  function uiOverridesNow() {
    if (!ui.layerOverrides || typeof ui.layerOverrides !== "object" || Array.isArray(ui.layerOverrides)) ui.layerOverrides = {};
    return ui.layerOverrides;
  }

  function uiLayerIndex(id) {
    const arr = uiLayersNow();
    for (let i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return i;
    return -1;
  }

  /** 下一个稳定 UI 图层 id:对现有 ui.layers / layerOverrides / 当前核心曲线 id 取 u_<n> 的最大 n + 1。 */
  function nextUiLayerId() {
    let max = 0;
    const scan = (id) => {
      const mt = /^u_(\d+)$/.exec(String(id));
      if (mt) max = Math.max(max, parseInt(mt[1], 10));
    };
    for (const l of uiLayersNow()) scan(l.id);
    for (const k of Object.keys(uiOverridesNow())) scan(k);
    for (const c of (model && model.curves) || []) scan(c.id);
    return "u_" + (max + 1);
  }

  function nextLayerColor() {
    const coreCount = ((model && model.curves) || []).filter((c) => c.core).length;
    return CURVE_PALETTE[(coreCount + uiLayersNow().length) % CURVE_PALETTE.length];
  }

  function buildCurveWarnArea(m) {
    if (!m.warnings || !m.warnings.length) return null;
    const box = el("div", "r2-curve-warn");
    box.setAttribute("role", "status");
    box.setAttribute("data-warn-count", String(m.warnings.length));
    for (const w of m.warnings) box.appendChild(el("div", "r2-curve-warn-item", w));
    return box;
  }

  /** R2.1 曲线面板:曲线列表 + “添加函数” + 域/采样窗口提示 + 散点图例/颜色/标记 + 禁用原因。 */
  function buildCurvePanel(m) {
    if (!m.curveUI && m.curves.length === 0 && !m.fitnl && !m.spectrum) return null;
    const panel = el("div", "r2-curve-panel");
    panel.setAttribute("data-can-curve", m.canCurve ? "1" : "0");
    panel.setAttribute("data-curve-count", String(m.curves.length));
    const head = el("div", "r2-curve-heading");
    const h = document.createElement("h3");
    h.className = "r2-curve-title";
    h.textContent = "连续函数图层";
    head.appendChild(h);
    if (m.domain) {
      const domainText = m.domain.valid
        ? "参数域:" + (m.domain.text || ((m.domain.param || "参数") + " in " + fmtCurveNum(m.domain.lo) + ".." + fmtCurveNum(m.domain.hi) + (m.domain.unit ? " " + m.domain.unit : "")))
        : "参数域无效:" + m.domain.reason;
      const dEl = el("span", "r2-curve-domain", domainText);
      dEl.setAttribute("data-domain-valid", m.domain.valid ? "1" : "0");
      head.appendChild(dEl);
    }
   // ---- R2.2 OLS 拟合结果与操作(等价代码 fit[ref["标签"], 次数]) ----
   if (m.fitnl) {
    const f = m.fitnl;
    const ps = Array.isArray(f.params) ? f.params : [];
    const terms = ps.map((p) => {
      let s = String(p.name || p.base || "?") + "=" + fmtCurveNum(Number(p.value));
      if (p.unit) s += " " + p.unit;
      if (p.fixed) s += " [固定]";
      else if (p.se !== null && p.se !== undefined) s += " ± " + fmtCurveNum(Number(p.se));
      if (p.atBound) s += " [触界:" + String(p.atBound) + "]";
      return s;
    });
    const wm = String(f.weightMode || "");
    const wmText = wm === "absolute" ? "已知绝对噪声" : (wm === "relative" ? "相对权重" : (wm === "equal" ? "等权(相对)" : wm));
    const em = f.errorModel === "xy" ? "双轴 ODR" : "仅 y 误差";
    const parts = [
      "非线性加权拟合(" + em + " · " + wmText + "): " + terms.join(", "),
      "有效点 " + String(f.effectivePoints == null ? "?" : f.effectivePoints) +
        " · 跳过 " + String(f.skippedPoints == null ? "0" : f.skippedPoints) +
        " · 自由度 " + String(f.dof == null ? "?" : f.dof) +
        " · 卡方=" + fmtCurveNum(Number(f.chiSquare)) +
        (f.reducedChiSquare !== null && f.reducedChiSquare !== undefined ? " · 约化卡方=" + fmtCurveNum(Number(f.reducedChiSquare)) : ""),
    ];
    if (f.covarianceNote) parts.push(String(f.covarianceNote));
    if (f.message) parts.push(String(f.message));
    if (f.status && f.status !== "ok") parts.push("状态:" + String(f.status));
    const fbox = el("div", "r2-fitnl-summary", parts.join(" · "));
    fbox.dataset.fitnlStatus = String(f.status || "");
    fbox.dataset.fitnlWeight = wm;
    fbox.dataset.fitnlDof = String(f.dof == null ? "" : f.dof);
    fbox.dataset.fitnlChi2 = String(f.chiSquare == null ? "" : f.chiSquare);
    panel.appendChild(fbox);
  }
  if (m.spectrum) {
    const s = m.spectrum;
    const peaks = Array.isArray(s.peaks) ? s.peaks : [];
    const modelText = s.model === "voigt" ? "Voigt" : (s.model === "lorentzian" ? "Lorentzian" : "Gaussian");
    const terms = peaks.map((p, i) => {
      let t = "峰" + (i + 1) + ": x=" + fmtCurveNum(Number(p.center)) + " H=" + fmtCurveNum(Number(p.height));
      if (p.sigma !== null && p.sigma !== undefined) t += " σ=" + fmtCurveNum(Number(p.sigma));
      if (p.gamma !== null && p.gamma !== undefined) t += " γ=" + fmtCurveNum(Number(p.gamma));
      t += " FWHM=" + fmtCurveNum(Number(p.fwhm)) + " 面积=" + fmtCurveNum(Number(p.area));
      return t;
    });
    const baseText = String(s.baseline || "none");
    const parts = [
      "光谱多峰拟合(" + modelText + " · 背景=" + baseText + " · " + (s.weightMode === "absolute" ? "已知绝对噪声" : "等权") + "): " + terms.join("; "),
      "有效点 " + String(s.effectivePoints == null ? "?" : s.effectivePoints) +
        " · 自由度 " + String(s.dof == null ? "?" : s.dof) +
        " · 卡方=" + fmtCurveNum(Number(s.chiSquare)) +
        (s.reducedChiSquare !== null && s.reducedChiSquare !== undefined ? " · 约化卡方=" + fmtCurveNum(Number(s.reducedChiSquare)) : ""),
    ];
    if (s.baselineB0 !== null && s.baselineB0 !== undefined) {
      parts.push("线性背景 b0=" + fmtCurveNum(Number(s.baselineB0)) + " b1=" + fmtCurveNum(Number(s.baselineB1)));
    }
    if (s.covarianceNote) parts.push(String(s.covarianceNote));
    if (s.message) parts.push(String(s.message));
    if (s.status && s.status !== "ok") parts.push("状态:" + String(s.status));
    const sbox = el("div", "r2-spectrum-summary", parts.join(" · "));
    sbox.dataset.spectrumModel = String(s.model || "");
    sbox.dataset.spectrumBaseline = baseText;
    sbox.dataset.spectrumStatus = String(s.status || "");
    sbox.dataset.spectrumPeaks = String(peaks.length);
    sbox.dataset.spectrumDof = String(s.dof == null ? "" : s.dof);
    sbox.dataset.spectrumChi2 = String(s.chiSquare == null ? "" : s.chiSquare);
    panel.appendChild(sbox);
  }
  if (m.fit) {
     const f = m.fit;
     const coef = Array.isArray(f.coefficients) ? f.coefficients : [];
     const units = Array.isArray(f.coefficientUnits) ? f.coefficientUnits : [];
     const terms = coef.map((v, i) => "c" + i + "=" + fmtCurveNum(Number(v)) + (units[i] ? " " + units[i] : ""));
     const degText = Number(f.degree) === 1 ? "直线" : "二次多项式";
     const fbox = el("div", "r2-fit-summary",
       "OLS " + degText + " 拟合: " + terms.join(", ") +
       " · 有效点 " + String(f.effectivePoints == null ? "?" : f.effectivePoints) +
       " · 跳过 " + String(f.skippedPoints == null ? "?" : f.skippedPoints) +
       " · RSS=" + fmtCurveNum(Number(f.residualSumSquares)) +
       " · 区间 [" + fmtCurveNum(Number(f.intervalLo)) + ", " + fmtCurveNum(Number(f.intervalHi)) + "]" +
       (f.xUnit ? " · x 单位 " + f.xUnit : "") + (f.yUnit ? " · y 单位 " + f.yUnit : ""));
     fbox.dataset.fitDegree = String(f.degree == null ? "" : f.degree);
     fbox.dataset.fitEffective = String(f.effectivePoints == null ? "" : f.effectivePoints);
     fbox.dataset.fitSkipped = String(f.skippedPoints == null ? "" : f.skippedPoints);
     panel.appendChild(fbox);
   }
   if (m.chartKind !== "fit" && m.points.length > 0 && typeof o.onAddFit === "function") {
     const fw = el("div", "r2-fit-add");
     fw.appendChild(el("span", "r2-field-label", "OLS 拟合"));
     const degSel = document.createElement("select");
     degSel.className = "r2-fit-degree";
     degSel.setAttribute("aria-label", "拟合次数");
     const o1 = document.createElement("option"); o1.value = "1"; o1.textContent = "直线(1 次)"; degSel.appendChild(o1);
     const o2 = document.createElement("option"); o2.value = "2"; o2.textContent = "二次多项式"; degSel.appendChild(o2);
     fw.appendChild(degSel);
     const fitBtn = document.createElement("button");
     fitBtn.type = "button";
     fitBtn.className = "mini-btn primary r2-fit-run";
     fitBtn.textContent = "拟合";
     const labelName = String(o.fitLabelName || "");
     if (!labelName) {
       fitBtn.disabled = true;
       fitBtn.title = "先给图形添加标签,才能生成 fit[ref[\"标签\"], 次数] 代码单元格";
     } else {
       fitBtn.title = "新增等价代码 fit[ref[\"" + labelName + "\"], n] 并重算(OLS,不标 ODR)";
       fitBtn.addEventListener("click", () => o.onAddFit(parseInt(degSel.value, 10) || 1));
     }
     fw.appendChild(fitBtn);
     if (!labelName) fw.appendChild(el("span", "r2-fit-hint", "先添加图形标签后拟合"));
     panel.appendChild(fw);
   }
    panel.appendChild(head);
    if (m.sampledWindow) {
      // 只作信息展示:采样窗口不改变 domain,也不参与自动范围。
      panel.appendChild(el("div", "r2-curve-sampled-window",
        "当前细化采样窗口:" + fmtCurveNum(m.sampledWindow.lo) + ".." + fmtCurveNum(m.sampledWindow.hi) +
        "(仅影响采样密度,不改变定义域)"));
    }

    // ---- 添加函数 ----
    const addWrap = el("div", "r2-curve-add");
    const ta = document.createElement("textarea");
    ta.className = "r2-curve-add-expr";
    ta.rows = 1;
    ta.spellcheck = false;
    ta.setAttribute("aria-label", "添加函数表达式");
    ta.placeholder = "纵轴表达式,一行一个,例如 t^2";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "mini-btn primary r2-curve-add-btn";
    addBtn.textContent = "添加函数";
    addBtn.setAttribute("aria-label", "添加函数");
    const whyText = m.curveReason || "当前无法叠加连续函数";
    if (!m.canCurve) {
      ta.disabled = true;
      addBtn.disabled = true;
      addBtn.title = whyText;
      ta.title = whyText;
    }
    const addFromInput = () => {
      if (!m.canCurve) return;
      const exprs = String(ta.value || "").split(/\r\n|\r|\n/).map((s) => s.trim()).filter((s) => s !== "");
      if (!exprs.length) { toast("请输入纵轴表达式(一行一个)"); return; }
      const arr = uiLayersNow();
      const added = [];
      for (const expr of exprs) {
        const id = nextUiLayerId();
        const layer = { id, name: expr, expr, color: nextLayerColor(), style: "solid", hidden: false };
        arr.push(layer);
        added.push(layer);
      }
      commitLayerChange({ kind: "add", id: added[added.length - 1].id, ids: added.map((l) => l.id), core: false });
    };
    addBtn.addEventListener("click", addFromInput);
    ta.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        addFromInput();
      }
    });
    addWrap.appendChild(ta);
    addWrap.appendChild(addBtn);
    panel.appendChild(addWrap);

    // ---- 散点图例/颜色/标记(仅在有点时;写入 ui.legend / scatterColor / scatterMarker) ----
    if (m.points.length > 0 && m.chartKind !== "plot") {
      const srow = el("div", "r2-scatter-style");
      const addField = (labelText, node) => {
        const w = el("label", "r2-scatter-style-field");
        w.appendChild(el("span", "r2-field-label", labelText));
        w.appendChild(node);
        srow.appendChild(w);
      };
      const legendIn = document.createElement("input");
      legendIn.type = "text";
      legendIn.className = "r2-scatter-legend";
      legendIn.value = ui.legend || "";
      legendIn.placeholder = m.scatterLegend || "Observed";
      legendIn.setAttribute("aria-label", "散点图例");
      legendIn.addEventListener("change", () => { ui.legend = legendIn.value.trim(); persist(); build(); });
      addField("散点图例", legendIn);
      const colorIn = document.createElement("input");
      colorIn.type = "color";
      colorIn.className = "r2-scatter-color";
      colorIn.value = m.scatterColor || SCATTER_DEFAULT_COLOR;
      colorIn.setAttribute("aria-label", "散点颜色");
      colorIn.addEventListener("change", () => { ui.scatterColor = colorIn.value; persist(); build(); });
      addField("散点颜色", colorIn);
      const markerSel = document.createElement("select");
      markerSel.className = "r2-scatter-marker";
      markerSel.setAttribute("aria-label", "散点标记");
      for (const mk of [["o", "圆点(o)"], ["*", "星号(*)"], ["x", "叉(x)"], ["+", "加号(+)"], ["square", "方块(square)"], ["triangle", "三角(triangle)"]]) {
        const op = document.createElement("option");
        op.value = mk[0];
        op.textContent = mk[1];
        markerSel.appendChild(op);
      }
      markerSel.value = m.scatterMarker || SCATTER_DEFAULT_MARKER;
      markerSel.addEventListener("change", () => { ui.scatterMarker = markerSel.value; persist(); build(); });
      addField("散点标记", markerSel);
      panel.appendChild(srow);
    }

    // ---- 曲线行 ----
    const list = el("div", "r2-curve-list");
    list.setAttribute("role", "list");
    if (!m.curves.length) {
      list.appendChild(el("div", "r2-curve-empty", m.canCurve ? "还没有曲线:输入纵轴表达式,点击“添加函数”。" : "当前没有曲线。"));
    }
    for (const c of m.curves) {
      const uiIdx = uiLayerIndex(c.id);
      const isUi = uiIdx >= 0;
      const coreOwned = c.core && !isUi;
      const row = el("div", "r2-curve-row" + (c.removed ? " removed" : "") + (c.hidden ? " hidden" : "") + (c.state !== "ok" ? " " + c.state : ""));
      row.setAttribute("data-layer-id", c.id);
      row.setAttribute("data-layer-core", coreOwned ? "1" : "0");
      row.setAttribute("data-layer-state", c.state);
      row.setAttribute("data-layer-hidden", c.hidden ? "1" : "0");
      if (c.removed) row.setAttribute("data-layer-removed", "1");
      row.setAttribute("role", "listitem");
      const main = el("div", "r2-curve-row-main");

      // 名称
      const nameIn = document.createElement("input");
      nameIn.type = "text";
      nameIn.className = "r2-curve-name";
      nameIn.value = c.name || "";
      nameIn.setAttribute("aria-label", "曲线名称");
      nameIn.setAttribute("data-layer-id", c.id);
      nameIn.title = "图层名称 / 图例名(留空恢复默认)";
      nameIn.addEventListener("change", () => {
        const nm = nameIn.value.trim();
        if (isUi) {
          const arr = uiLayersNow();
          const cur = arr[uiIdx];
          if (!cur) return;
          cur.name = nm || cur.expr || cur.id;
          commitLayerChange({ kind: "rename", id: c.id, core: false });
        } else {
          const ovs = uiOverridesNow();
          const ov = Object.assign({}, ovs[c.id] || {});
          if (nm === "") delete ov.name; else ov.name = nm;
          if (Object.keys(ov).length) ovs[c.id] = ov; else delete ovs[c.id];
          commitLayerChange({ kind: "rename", id: c.id, core: true });
        }
      });
      main.appendChild(nameIn);

      // 颜色
      const colorIn = document.createElement("input");
      colorIn.type = "color";
      colorIn.className = "r2-curve-color";
      colorIn.value = /^#[0-9a-fA-F]{6}$/.test(c.color || "") ? c.color : CURVE_PALETTE[0];
      colorIn.setAttribute("aria-label", "曲线颜色");
      colorIn.setAttribute("data-layer-id", c.id);
      colorIn.addEventListener("change", () => {
        const val = colorIn.value;
        if (isUi) {
          const arr = uiLayersNow();
          if (arr[uiIdx]) arr[uiIdx].color = val;
          commitLayerChange({ kind: "color", id: c.id, core: false });
        } else {
          const ovs = uiOverridesNow();
          ovs[c.id] = Object.assign({}, ovs[c.id] || {}, { color: val });
          commitLayerChange({ kind: "color", id: c.id, core: true });
        }
      });
      main.appendChild(colorIn);

      // 线型
      const styleSel = document.createElement("select");
      styleSel.className = "r2-curve-style";
      styleSel.setAttribute("aria-label", "线型");
      styleSel.setAttribute("data-layer-id", c.id);
      for (const st of [["solid", "实线"], ["dashed", "虚线"], ["dotted", "点线"]]) {
        const op = document.createElement("option");
        op.value = st[0];
        op.textContent = st[1];
        styleSel.appendChild(op);
      }
      styleSel.value = c.style || "solid";
      styleSel.addEventListener("change", () => {
        const val = styleSel.value;
        if (isUi) {
          const arr = uiLayersNow();
          if (arr[uiIdx]) arr[uiIdx].style = val;
          commitLayerChange({ kind: "style", id: c.id, core: false });
        } else {
          const ovs = uiOverridesNow();
          ovs[c.id] = Object.assign({}, ovs[c.id] || {}, { style: val });
          commitLayerChange({ kind: "style", id: c.id, core: true });
        }
      });
      main.appendChild(styleSel);

      // 隐藏
      const hideLab = el("label", "r2-curve-hide");
      const hideCb = document.createElement("input");
      hideCb.type = "checkbox";
      hideCb.className = "r2-curve-hidden";
      hideCb.checked = c.hidden === true;
      hideCb.setAttribute("aria-label", "隐藏曲线");
      hideCb.setAttribute("data-layer-id", c.id);
      hideCb.addEventListener("change", () => {
        if (isUi) {
          const arr = uiLayersNow();
          if (arr[uiIdx]) arr[uiIdx].hidden = hideCb.checked;
          commitLayerChange({ kind: "hidden", id: c.id, core: false });
        } else {
          const ovs = uiOverridesNow();
          ovs[c.id] = Object.assign({}, ovs[c.id] || {}, { hidden: hideCb.checked });
          commitLayerChange({ kind: "hidden", id: c.id, core: true });
        }
      });
      hideLab.appendChild(hideCb);
      hideLab.appendChild(el("span", "r2-curve-hide-text", "隐藏"));
      main.appendChild(hideLab);

      // 移除 / 恢复
      if (c.removed) {
        main.appendChild(el("span", "r2-curve-removed-tag", "已移除"));
        const restoreBtn = document.createElement("button");
        restoreBtn.type = "button";
        restoreBtn.className = "mini-btn r2-curve-restore";
        restoreBtn.textContent = "恢复";
        restoreBtn.setAttribute("aria-label", "恢复曲线");
        restoreBtn.setAttribute("data-layer-id", c.id);
        restoreBtn.addEventListener("click", () => {
          const ovs = uiOverridesNow();
          const ov = Object.assign({}, ovs[c.id] || {});
          delete ov.removed;
          if (Object.keys(ov).length) ovs[c.id] = ov; else delete ovs[c.id];
          commitLayerChange({ kind: "restore", id: c.id, core: true });
        });
        main.appendChild(restoreBtn);
      } else {
        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "mini-btn r2-curve-remove";
        removeBtn.textContent = "移除";
        removeBtn.setAttribute("aria-label", "移除曲线");
        removeBtn.setAttribute("data-layer-id", c.id);
        removeBtn.addEventListener("click", () => {
          if (isUi) {
            const arr = uiLayersNow();
            if (uiIdx >= 0 && uiIdx < arr.length) arr.splice(uiIdx, 1);
            commitLayerChange({ kind: "remove", id: c.id, core: false });
          } else {
            const ovs = uiOverridesNow();
            ovs[c.id] = Object.assign({}, ovs[c.id] || {}, { removed: true });
            commitLayerChange({ kind: "remove", id: c.id, core: true });
          }
        });
        main.appendChild(removeBtn);
      }
      row.appendChild(main);

      // 状态/原因/断线提示
      if (c.state === "paused" || c.state === "invalid" || c.state === "empty") {
        const label = c.state === "paused" ? "已暂停" : (c.state === "invalid" ? "无效" : "没有可绘制点");
        const reason = c.reason || (c.state === "paused" ? "当前模式/绑定不兼容" : "");
        const rEl = el("div", "r2-curve-reason", label + (reason ? ":" + reason : ""));
        rEl.setAttribute("role", "note");
        row.appendChild(rEl);
      } else if (c.removed) {
        const rEl = el("div", "r2-curve-reason", "已移除(不参与预览/图例/导出);点击“恢复”可重新显示。");
        rEl.setAttribute("role", "note");
        row.appendChild(rEl);
      } else if (c.hidden) {
        row.appendChild(el("div", "r2-curve-reason", "已隐藏(不参与预览/图例/导出)。"));
      }
      if (c.breaks && c.breaks.length) {
        const bEl = el("div", "r2-curve-breaks", "断线提示:" + c.breaks.join("；"));
        bEl.setAttribute("role", "note");
        row.appendChild(bEl);
      }
      list.appendChild(row);
    }
    panel.appendChild(list);
    return panel;
  }

  function buildFitnlResidualPlot(m) {
    const f = m.fitnl;
    const xs = Array.isArray(f.residualX) ? f.residualX.map(Number) : [];
    const ys = Array.isArray(f.residualY) ? f.residualY.map(Number) : [];
    const n = Math.min(xs.length, ys.length);
    const wrap = el("div", "r2-fitnl-residual");
    wrap.setAttribute("data-residual-count", String(n));
    wrap.appendChild(el("div", "r2-fitnl-residual-title",
      "残差子图(观测 − 拟合)" + (m.yUnit ? " · 单位 " + m.yUnit : "")));
    if (!n) return wrap;
    let xmin = xs[0], xmax = xs[0];
    let ymin = 0, ymax = 0;
    for (let i = 0; i < n; i++) {
      if (isFinite(xs[i])) { if (xs[i] < xmin) xmin = xs[i]; if (xs[i] > xmax) xmax = xs[i]; }
      if (isFinite(ys[i])) { if (ys[i] < ymin) ymin = ys[i]; if (ys[i] > ymax) ymax = ys[i]; }
    }
    if (ymin > 0) ymin = 0;
    if (ymax < 0) ymax = 0;
    if (ymax === ymin) { ymax += 1; ymin -= 1; }
    const w = 700, h = 180, pl = 56, pr = 16, pt = 12, pb = 30;
    const pw = w - pl - pr, ph = h - pt - pb;
    const sx = (x) => pl + (xmax === xmin ? 0.5 : (x - xmin) / (xmax - xmin)) * pw;
    const sy = (y) => pt + (1 - (y - ymin) / (ymax - ymin)) * ph;
    const svg = svgEl("svg", {
      class: "r2-fitnl-residual-svg",
      viewBox: "0 0 " + w + " " + h,
      width: w,
      height: h,
      role: "img",
      "aria-label": "拟合残差子图,共 " + n + " 点",
    });
    svg.appendChild(svgEl("rect", { x: pl, y: pt, width: pw, height: ph, fill: "#fbfcfe", stroke: "#c9d3df", "stroke-width": 1 }));
    const y0 = sy(0);
    svg.appendChild(svgEl("line", { x1: pl, y1: y0, x2: pl + pw, y2: y0, stroke: "#94a3b8", "stroke-width": 1, "stroke-dasharray": "4 3" }));
    svg.appendChild(svgEl("text", { x: pl - 4, y: pt + 9, "text-anchor": "end", "font-size": "10", fill: "#64748b" }, fmtCurveNum(ymax)));
    svg.appendChild(svgEl("text", { x: pl - 4, y: pt + ph, "text-anchor": "end", "font-size": "10", fill: "#64748b" }, fmtCurveNum(ymin)));
    svg.appendChild(svgEl("text", { x: pl, y: h - 8, "font-size": "10", fill: "#64748b" }, fmtCurveNum(xmin)));
    svg.appendChild(svgEl("text", { x: pl + pw, y: h - 8, "text-anchor": "end", "font-size": "10", fill: "#64748b" }, fmtCurveNum(xmax)));
    for (let i = 0; i < n; i++) {
      if (!isFinite(xs[i]) || !isFinite(ys[i])) continue;
      svg.appendChild(svgEl("circle", { cx: sx(xs[i]), cy: sy(ys[i]), r: 3, fill: "#dc2626", class: "r2-fitnl-resid-point" }));
    }
    // R3.1 残差子图游标:最近残差点读数 + 十字线
    const rV = svgEl("line", { class: "r2-residual-cursor-x", x1: 0, y1: pt, x2: 0, y2: pt + ph, stroke: "#64748b", "stroke-width": 1, "stroke-dasharray": "3 3", "pointer-events": "none", visibility: "hidden" });
    const rH = svgEl("line", { class: "r2-residual-cursor-y", x1: pl, y1: 0, x2: pl + pw, y2: 0, stroke: "#64748b", "stroke-width": 1, "stroke-dasharray": "3 3", "pointer-events": "none", visibility: "hidden" });
    svg.appendChild(rV);
    svg.appendChild(rH);
    const rRead = el("div", "r2-residual-readout", "残差游标:移入残差图查看");
    rRead.setAttribute("data-residual-cursor", "0");
    const hideRes = () => {
      rV.setAttribute("visibility", "hidden");
      rH.setAttribute("visibility", "hidden");
      rRead.setAttribute("data-residual-cursor", "0");
      rRead.textContent = "残差游标:移入残差图查看";
    };
    const moveRes = (ev) => {
      const rc = svg.getBoundingClientRect();
      if (!rc.width || !rc.height) return;
      const mx = ((ev.clientX - rc.left) / rc.width) * w;
      const my = ((ev.clientY - rc.top) / rc.height) * h;
      if (mx < pl - 1 || mx > pl + pw + 1 || my < pt - 1 || my > pt + ph + 1) { hideRes(); return; }
      let best = -1, bestD = Infinity;
      for (let i = 0; i < n; i++) {
        if (!isFinite(xs[i]) || !isFinite(ys[i])) continue;
        const d = Math.hypot(sx(xs[i]) - mx, sy(ys[i]) - my);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best < 0) { hideRes(); return; }
      const cx = sx(xs[best]), cy = sy(ys[best]);
      rV.setAttribute("x1", cx); rV.setAttribute("x2", cx); rV.setAttribute("visibility", "visible");
      rH.setAttribute("y1", cy); rH.setAttribute("y2", cy); rH.setAttribute("visibility", "visible");
      rRead.textContent = "残差游标 · 点 #" + (best + 1) + " · x=" + fmtCurveNum(xs[best]) +
        (m.xUnit ? " " + m.xUnit : "") + " · 残差=" + fmtCurveNum(ys[best]) + (m.yUnit ? " " + m.yUnit : "");
      rRead.setAttribute("data-residual-cursor", "1");
      rRead.setAttribute("data-residual-index", String(best + 1));
      rRead.setAttribute("data-residual-x", String(xs[best]));
      rRead.setAttribute("data-residual-y", String(ys[best]));
    };
    svg.addEventListener("mousemove", moveRes);
    svg.addEventListener("pointermove", moveRes);
    svg.addEventListener("mouseleave", hideRes);
    svg.addEventListener("pointerleave", hideRes);
    wrap.appendChild(svg);
    wrap.appendChild(rRead);
    return wrap;
  }

  function build() {
    model = compute();
    selectedIndex = -1;
    host.textContent = "";
    const root = el("div", "r2-scatter-root");
    root.setAttribute("data-r2-scatter", cellId);
    root.setAttribute("data-mode", model.mode);
    root.setAttribute("data-chart-kind", model.chartKind);
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", model.chartKind === "plot" ? "函数图结果" : "散点图结果");

    // ---------- 顶栏:数据来源 / 标题 / 视图范围 / 导出 ----------
    const bar = el("div", "r2-scatter-bar");
    // plot[...] 图没有手动/表格/公式数据来源切换:只保留标题/视图/导出。
    if (model.chartKind !== "plot" && model.chartKind !== "fit" && model.chartKind !== "dataset") {
      const srcWrap = el("label", "r2-scatter-field");
      srcWrap.appendChild(el("span", "r2-field-label", "数据来源"));
      const srcSel = document.createElement("select");
      srcSel.setAttribute("aria-label", "散点数据来源");
      srcSel.className = "r2-scatter-mode";
      const modeOpts = [
        { v: "formula", t: model.chartKind === "curve" ? "公式 / 曲线(curve[...])" : "公式 / 数组(scatter[...])" },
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
    }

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
        applyUserZoomChange();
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
    viewBar.appendChild(mkBtn("放大", "放大图表", () => { ui.zoom = Math.min(100, (Number(ui.zoom) || 1) * 1.5); applyUserZoomChange(); }));
    viewBar.appendChild(mkBtn("缩小", "缩小图表", () => { ui.zoom = Math.max(0.1, (Number(ui.zoom) || 1) / 1.5); applyUserZoomChange(); }));
    viewBar.appendChild(mkBtn("重置缩放", "重置缩放", () => { ui.zoom = 1; applyUserZoomChange(); }));
    viewBar.appendChild(mkBtn("导出 SVG", "导出 SVG", () => exportImage("svg")));
    viewBar.appendChild(mkBtn("导出 PNG", "导出 PNG", () => exportImage("png")));
    // R2.1 导出:TikZ / .tex / 整篇 LaTeX(仅当 app 提供对应回调时显示)。
    if (typeof o.onCopyTikz === "function") {
      viewBar.appendChild(mkBtn("复制 TikZ", "复制 TikZ", () => { invokeExport("tikz"); }, "r2-export-btn r2-export-tikz"));
    }
    if (typeof o.onDownloadTex === "function") {
      viewBar.appendChild(mkBtn("下载 .tex", "下载 .tex", () => { invokeExport("tex"); }, "r2-export-btn r2-export-tex"));
    }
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
      if (model.chartKind === "curve" || model.chartKind === "fit") {
        // curve[...] 单元格的源文不是 scatter[...],不能用三字段重写;表达式在源码/曲线面板编辑。
        apply.disabled = true;
        apply.title = model.chartKind === "fit" ? "fit[...] 拟合图由目标散点与 OLS 结果生成;请编辑源码中的 fit[ref[\"标签\"], 次数]。" : "curve[...] 图继承目标参数与散点;请直接编辑源码,或在下方“添加函数”叠加图层。";
      } else {
        apply.title = "用这三个字段重写单元格源码 scatter[横轴, 纵轴, 选集] 并重算";
        apply.addEventListener("click", () => {
          const x = xIn.value.trim(), y = yIn.value.trim(), s = sIn.value.trim();
          if (!x || !y || !s) { toast("公式模式需要横轴表达式、纵轴表达式与数据选集"); return; }
          onSourceChange("scatter[" + x + ", " + y + ", " + s + "]");
        });
      }
      fields.appendChild(apply);
      const hintText = model.chartKind === "fit"
        ? "fit[ref[\"标签\"], 次数] 从目标图实际散点做 OLS 拟合(不声称 ODR);即使横轴为 x[n] 也可拟合。"
        : (model.chartKind === "curve"
          ? "curve[...] 图继承目标的参数域、单位与散点;要改横/纵表达式请编辑源码,叠加连续函数用下方“添加函数”。"
          : "文本等价:scatter[横轴表达式, 纵轴表达式, 变量 in 选集];按同一行键成对求值,缺测/未选中整点跳过。");
      const hint = el("div", "r2-scatter-hint", hintText);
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
        syncManualPointsToSource();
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
        syncManualPointsToSource();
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
        syncManualPointsToSource();
        build();
      }));
      root.appendChild(ctr);
      const hint = el("div", "r2-scatter-hint", "点击画布落点(按当前视图的数据坐标),拖动点修正,列表可精确编辑;缩放后数据坐标不变。");
      root.appendChild(hint);
    } else if (model.mode === "table") {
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

  // ---------- R3.1 数据集掩码 / 框选排除(生成可编辑 mask[...] 表达式) ----------
  const canMask = typeof o.onMaskRequest === "function" &&
    (model.chartKind === "dataset" || (model.chartKind === "scatter" && model.mode === "formula"));
  if (canMask) {
    root.setAttribute("data-mask-capable", "1");
    const mbar = el("div", "r2-mask-bar");
    mbar.appendChild(el("span", "r2-field-label", "区间 / 框选掩码"));
    const loIn = document.createElement("input");
    loIn.type = "number"; loIn.step = "any"; loIn.className = "r2-mask-lo";
    loIn.setAttribute("aria-label", "掩码区间下界");
    loIn.value = isFinite(model.xLo) ? String(Number(model.xLo.toPrecision(6))) : "";
    const hiIn = document.createElement("input");
    hiIn.type = "number"; hiIn.step = "any"; hiIn.className = "r2-mask-hi";
    hiIn.setAttribute("aria-label", "掩码区间上界");
    hiIn.value = isFinite(model.xHi) ? String(Number(model.xHi.toPrecision(6))) : "";
    mbar.appendChild(loIn);
    mbar.appendChild(el("span", "r2-mask-sep", ".."));
    mbar.appendChild(hiIn);
    const askInterval = (mode) => {
      const lo = Number(loIn.value), hi = Number(hiIn.value);
      if (!isFinite(lo) || !isFinite(hi)) { toast("区间上下界必须是有限数字"); return; }
      try {
        o.onMaskRequest({
          kind: "interval", mode,
          xField: model.xLabel, yField: model.yLabel,
          xLo: lo, xHi: hi,
        });
      } catch (e) { toast("生成掩码失败:" + String((e && e.message) || e)); }
    };
    mbar.appendChild(mkBtn("区间选择", "按横轴区间保留并生成 mask 表达式", () => askInterval("keep"), "r2-mask-interval"));
    mbar.appendChild(mkBtn("区间排除", "按横轴区间排除并生成 mask 表达式", () => askInterval("exclude"), "r2-mask-exclude-interval"));
    const boxBtn = mkBtn("框选排除", "拖拽框选矩形,排除框内数据点并生成 mask 表达式", () => {
      boxMode = !boxMode;
      boxBtn.classList.toggle("active", boxMode);
      boxBtn.setAttribute("aria-pressed", boxMode ? "true" : "false");
      if (boxMode) toast("框选模式:在图上拖拽矩形排除框内数据点");
    }, "r2-mask-box");
    boxBtn.setAttribute("aria-pressed", "false");
    mbar.appendChild(boxBtn);
    if (typeof o.onMaskUndo === "function") {
      mbar.appendChild(mkBtn("撤销掩码", "撤销该图最近一次生成的掩码", () => {
        try { o.onMaskUndo(); } catch (e) { toast("撤销掩码失败:" + String((e && e.message) || e)); }
      }, "r2-mask-undo"));
    }
    mbar.appendChild(el("span", "r2-mask-hint", "生成后可编辑对应 mask[...] 单元格;改表达式同步刷新图形"));
    root.appendChild(mbar);
  }

  if (model.error) {
    const ebox = el("div", "r2-scatter-error");
      ebox.setAttribute("role", "status");
      ebox.textContent = model.error;
      root.appendChild(ebox);
    }

    // ---------- R2.1 曲线面板 + 警告 ----------
    const curvePanel = buildCurvePanel(model);
    if (curvePanel) root.appendChild(curvePanel);

    // ---------- SVG 图 ----------
    const plotHost = el("div", "r2-plot-host");
    const svg = buildSvg(model);
    plotHost.appendChild(svg);
    root.appendChild(plotHost);
    wireCursor(svg, model, root);
    wireBoxSelect(svg);
   if (model.fitnl) root.appendChild(buildFitnlResidualPlot(model));
  if (model.spectrum) root.appendChild(buildFitnlResidualPlot({ fitnl: model.spectrum, yUnit: model.yUnit }));

    // ---------- 悬停信息 ----------
    const info = el("div", "r2-scatter-info");
    info.setAttribute("role", "status");
    info.setAttribute("aria-live", "polite");
    const hasDrawableCurve = model.curves.some((c) => !c.hidden && !c.removed && c.state === "ok" && c.segments.length > 0);
    const hintText = hasDrawableCurve
      ? (model.points.length > 0 ? "悬停或聚焦数据点或曲线查看来源、坐标与函数值。" : "悬停或聚焦曲线查看函数名、参数与值。")
      : "悬停或聚焦数据点查看来源行、行键、坐标与单位。";
    info.textContent = hintText;

    // ---------- R2.1 图例(预览内;散点 + 可见曲线) ----------
    const legendEntries = Array.isArray(model.legendEntries) ? model.legendEntries : [];
    if (legendEntries.length) {
      const legend = el("div", "r2-legend");
      legend.setAttribute("role", "list");
      legend.setAttribute("aria-label", "图例");
      legend.setAttribute("data-legend-count", String(legendEntries.length));
      for (const ent of legendEntries) {
        const item = el("div", "r2-legend-item");
        item.setAttribute("role", "listitem");
        item.setAttribute("data-legend-kind", ent.kind);
        if (ent.kind === "curve") item.setAttribute("data-layer-id", ent.id);
        item.setAttribute("tabindex", "0");
        item.setAttribute("data-color", ent.color);
        item.setAttribute("data-style", ent.style || "");
        item.setAttribute("data-marker", ent.marker || "");
        item.setAttribute("data-series-id", String(ent.id));
        item.classList.toggle("selected", selectedSeriesId === ent.id);
        item.addEventListener("click", () => {
          selectedSeriesId = selectedSeriesId === ent.id ? null : ent.id;
          build();
          try { onSeriesSelect(selectedSeriesId); } catch (e) { /* 忽略 */ }
        });
        const sw = el("span", "r2-legend-swatch " + ent.kind);
        sw.setAttribute("data-color", ent.color);
        sw.setAttribute("data-style", ent.style || "");
        sw.setAttribute("data-marker", ent.marker || "");
        if (ent.kind === "curve") {
          sw.style.borderTopWidth = "3px";
          sw.style.borderTopStyle = ent.style || "solid";
          sw.style.borderTopColor = ent.color;
        } else {
          sw.style.backgroundColor = ent.color;
          sw.textContent = ent.marker === "o" || !ent.marker ? "" : (ent.marker === "*" ? "✱" : (ent.marker === "x" ? "×" : (ent.marker === "+" ? "+" : (ent.marker === "square" ? "□" : "△"))));
        }
        item.appendChild(sw);
        item.appendChild(el("span", "r2-legend-label", ent.label));
        const curve = ent.kind === "curve" ? findCurveInModel(ent.id) : null;
        item.addEventListener("focus", () => {
          if (curve) info.textContent = curveInfo(curve, firstCurvePoint(curve));
          else info.textContent = legendInfo(ent);
        });
        item.addEventListener("blur", () => { info.textContent = hintText; });
        legend.appendChild(item);
      }
      root.appendChild(legend);
    }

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
            syncManualPointsToSource();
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
          syncManualPointsToSource();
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
      c.addEventListener("pointerleave", () => { info.textContent = hintText; });
      c.addEventListener("focus", () => { info.textContent = pointInfo(p); });
      c.addEventListener("blur", () => { info.textContent = hintText; });
      c.addEventListener("pointerdown", (ev) => {
        if (model.mode !== "manual") return;
        ev.preventDefault();
        ev.stopPropagation();
        selectedIndex = idx;
        circles.forEach((cc, j) => cc.classList.toggle("selected", j === idx));
        startDrag(idx, ev);
      });
    });

    // R2.1 曲线悬停:在 SVG 上 mousemove/pointermove,找最近曲线采样点(阈值约 15 viewBox px)。
    function nearestCurvePoint(mx, my) {
      let best = null;
      let bestD = 15 * 15;
      for (const hc of hoverCurves) {
        for (const seg of hc.segments) {
          for (const pt of seg) {
            const dx = pt.px - mx;
            const dy = pt.py - my;
            const d = dx * dx + dy * dy;
            if (d <= bestD) { bestD = d; best = { curve: hc.curve, pt }; }
          }
        }
      }
      return best;
    }
    const onSvgMove = (ev) => {
      if (dragging || !hoverCurves.length) return;
      const t = ev.target;
      if (t && t.closest && t.closest("circle.r2-point")) return; // 点自身 hover 信息优先
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const mx = ((ev.clientX - rect.left) / rect.width) * VBW;
      const my = ((ev.clientY - rect.top) / rect.height) * VBH;
      if (mx < PAD.l - 2 || mx > VBW - PAD.r + 2 || my < PAD.t - 2 || my > VBH - PAD.b + 2) {
        info.textContent = hintText;
        return;
      }
      // 离散点足够近时让位给点的信息(点 pointerenter 已写入)。
      for (const p of model.points) {
        const pos = dataToPixel(model, p.x, p.y);
        if (Math.hypot(pos.px - mx, pos.py - my) <= 9) { info.textContent = hintText; return; }
      }
      const hit = nearestCurvePoint(mx, my);
      if (hit) { info.textContent = curveInfo(hit.curve, hit.pt); return; }
      info.textContent = hintText;
    };
    svg.addEventListener("mousemove", onSvgMove);
    svg.addEventListener("pointermove", onSvgMove);
    svg.addEventListener("mouseleave", () => { if (!dragging) info.textContent = hintText; });
    svg.addEventListener("pointerleave", () => { if (!dragging) info.textContent = hintText; });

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
      syncManualPointsToSource();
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
        syncManualPointsToSource();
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
        syncManualPointsToSource();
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

    return svg;
  }

  /* ---------- SVG 构建(纯 DOM,内联样式保证导出独立可读) ---------- */

  /** R3.1 主图游标:十字线 + 最近点读数(data-cursor-*) */
  function wireCursor(svg, m, rootEl) {
    const readout = el("div", "r2-cursor-readout", "游标:移入图内查看坐标");
    readout.setAttribute("data-cursor-active", "0");
    rootEl.appendChild(readout);
    const vline = svgEl("line", { class: "r2-cursor-x", x1: 0, y1: PAD.t, x2: 0, y2: VBH - PAD.b, stroke: "#94a3b8", "stroke-width": 1, "stroke-dasharray": "3 3", "pointer-events": "none", visibility: "hidden" });
    const hline = svgEl("line", { class: "r2-cursor-y", x1: PAD.l, y1: 0, x2: VBW - PAD.r, y2: 0, stroke: "#94a3b8", "stroke-width": 1, "stroke-dasharray": "3 3", "pointer-events": "none", visibility: "hidden" });
    svg.appendChild(vline);
    svg.appendChild(hline);
    const hide = () => {
      vline.setAttribute("visibility", "hidden");
      hline.setAttribute("visibility", "hidden");
      readout.setAttribute("data-cursor-active", "0");
      svg.removeAttribute("data-cursor-x");
      svg.removeAttribute("data-cursor-y");
      readout.textContent = "游标:移入图内查看坐标";
    };
    const move = (ev) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const vx = ((ev.clientX - rect.left) / rect.width) * VBW;
      const vy = ((ev.clientY - rect.top) / rect.height) * VBH;
      if (vx < PAD.l - 1 || vx > VBW - PAD.r + 1 || vy < PAD.t - 1 || vy > VBH - PAD.b + 1) { hide(); return; }
      const d = pixelToData(m, vx, vy);
      vline.setAttribute("x1", vx); vline.setAttribute("x2", vx); vline.setAttribute("visibility", "visible");
      hline.setAttribute("y1", vy); hline.setAttribute("y2", vy); hline.setAttribute("visibility", "visible");
      let near = null, best = Infinity;
      for (const p of m.points) {
        const pos = dataToPixel(m, p.x, p.y);
        const dist = Math.hypot(pos.px - vx, pos.py - vy);
        if (dist < best) { best = dist; near = p; }
      }
      const xsTxt = "x=" + fmtCurveNum(d.x) + (m.xUnit ? " " + m.xUnit : "");
      const ysTxt = "y=" + fmtCurveNum(d.y) + (m.yUnit ? " " + m.yUnit : "");
      let txt = "游标 · " + xsTxt + " · " + ysTxt;
      if (near && best <= 14) {
        txt += " · 最近点行键 " + near.key + " (" + fmtCurveNum(near.x) + ", " + fmtCurveNum(near.y) + ")";
        readout.setAttribute("data-cursor-key", String(near.key));
      } else {
        readout.removeAttribute("data-cursor-key");
      }
      readout.textContent = txt;
      readout.setAttribute("data-cursor-active", "1");
      readout.setAttribute("data-cursor-x", String(d.x));
      readout.setAttribute("data-cursor-y", String(d.y));
      svg.setAttribute("data-cursor-x", String(d.x));
      svg.setAttribute("data-cursor-y", String(d.y));
    };
    svg.addEventListener("mousemove", move);
    svg.addEventListener("pointermove", move);
    svg.addEventListener("mouseleave", hide);
    svg.addEventListener("pointerleave", hide);
  }

  /** R3.1 框选排除:拖拽矩形,松开后回调 onMaskRequest 生成可编辑 mask 表达式 */
  function wireBoxSelect(svg) {
    svg.addEventListener("pointerdown", (ev) => {
      if (!boxMode || boxDrag) return;
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const vx = ((ev.clientX - rect.left) / rect.width) * VBW;
      const vy = ((ev.clientY - rect.top) / rect.height) * VBH;
      if (vx < PAD.l || vx > VBW - PAD.r || vy < PAD.t || vy > VBH - PAD.b) return;
      ev.preventDefault();
      ev.stopPropagation();
      const start = {
        x: Math.min(Math.max(vx, PAD.l), VBW - PAD.r),
        y: Math.min(Math.max(vy, PAD.t), VBH - PAD.b),
      };
      const r = svgEl("rect", {
        class: "r2-brush-rect", x: start.x, y: start.y, width: 0, height: 0,
        fill: "rgba(31,111,235,0.12)", stroke: "#1f6feb", "stroke-width": 1,
        "stroke-dasharray": "4 3", "pointer-events": "none",
      });
      svg.appendChild(r);
      boxDrag = { start, rect: r, end: null };
      const move = (e) => {
        if (!boxDrag) return;
        const rc = svg.getBoundingClientRect();
        if (!rc.width || !rc.height) return;
        const cx = Math.min(Math.max(((e.clientX - rc.left) / rc.width) * VBW, PAD.l), VBW - PAD.r);
        const cy = Math.min(Math.max(((e.clientY - rc.top) / rc.height) * VBH, PAD.t), VBH - PAD.b);
        const x = Math.min(start.x, cx), y = Math.min(start.y, cy);
        const w = Math.abs(cx - start.x), h = Math.abs(cy - start.y);
        r.setAttribute("x", String(x));
        r.setAttribute("y", String(y));
        r.setAttribute("width", String(w));
        r.setAttribute("height", String(h));
        boxDrag.end = { x: cx, y: cy };
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        const bd = boxDrag;
        boxDrag = null;
        if (!bd) return;
        try { bd.rect.remove(); } catch (e) { /* 忽略 */ }
        const end = bd.end;
        if (!end) return;
        const pxW = Math.abs(end.x - bd.start.x), pxH = Math.abs(end.y - bd.start.y);
        if (pxW < 5 || pxH < 5) return;
        const a = pixelToData(model, bd.start.x, bd.start.y);
        const b = pixelToData(model, end.x, end.y);
        const xLo = Math.min(a.x, b.x), xHi = Math.max(a.x, b.x);
        const yLo = Math.min(a.y, b.y), yHi = Math.max(a.y, b.y);
        if (!(xHi > xLo) || !(yHi > yLo)) return;
        boxMode = false;
        const r0 = svg.closest && svg.closest(".r2-scatter-root");
        const btn = r0 && r0.querySelector(".r2-mask-box");
        if (btn) {
          btn.classList.remove("active");
          btn.setAttribute("aria-pressed", "false");
        }
        try {
          o.onMaskRequest({
            kind: "box", mode: "exclude",
            xField: model.xLabel, yField: model.yLabel,
            xLo, xHi, yLo, yHi,
          });
        } catch (e) { toast("生成掩码失败:" + String((e && e.message) || e)); }
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    });
  }

  function buildSvg(m) {
    const drawnCurves = (m.curves || []).filter((c) =>
      c && !c.hidden && !c.removed && c.state === "ok" && Array.isArray(c.segments) && c.segments.length > 0);
    const isPlot = m.chartKind === "plot";
    const aria = isPlot
      ? "函数图:" + m.title + ",共 " + drawnCurves.length + " 条曲线"
      : ("散点图:" + m.title + ",共 " + m.points.length + " 点" + (m.skippedCount ? ",跳过 " + m.skippedCount + " 点" : "") +
        (drawnCurves.length ? ",共 " + drawnCurves.length + " 条曲线" : ""));
    const svg = svgEl("svg", {
      class: "r2-scatter-svg",
      viewBox: "0 0 " + VBW + " " + VBH,
      width: VBW,
      height: VBH,
      role: "img",
      tabindex: "0",
      "aria-label": aria,
      "data-point-count": m.points.length,
      "data-skipped-count": m.skippedCount,
      "data-curve-count": drawnCurves.length,
      "data-chart-kind": m.chartKind || "scatter",
    });
    const pw = VBW - PAD.l - PAD.r;
    const ph = VBH - PAD.t - PAD.b;
    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: VBW, height: VBH, fill: "#ffffff" }));
    svg.appendChild(svgEl("rect", {
      x: PAD.l, y: PAD.t, width: pw, height: ph,
      fill: "#fbfcfe", stroke: "#c9d3df", "stroke-width": 1, class: "r2-plot-bg",
    }));
    // 曲线裁剪到绘图区(clipPath);导出 SVG 时随 <defs> 一起克隆。
    const clipId = "r2-plot-clip-" + (++clipSeq);
    const defs = svgEl("defs");
    const clip = svgEl("clipPath", { id: clipId });
    clip.appendChild(svgEl("rect", { x: PAD.l, y: PAD.t, width: pw, height: ph }));
    defs.appendChild(clip);
    svg.appendChild(defs);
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
    // R2.1 连续曲线:每段独立 <path>,不跨段;隐藏/移除/暂停/无效/空段不画;裁剪到绘图区。
    hoverCurves = [];
    if (drawnCurves.length) {
      const gc = svgEl("g", { class: "r2-curves", "clip-path": "url(#" + clipId + ")" });
      for (const c of drawnCurves) {
        const segPix = [];
        for (let si = 0; si < c.segments.length; si++) {
          const pts = Array.isArray(c.segments[si] && c.segments[si].points) ? c.segments[si].points : [];
          if (!pts.length) continue;
          const pix = [];
          let d = "";
          for (let i = 0; i < pts.length; i++) {
            const q = pts[i];
            const pos = dataToPixel(m, q.x, q.y);
            pix.push({ px: pos.px, py: pos.py, x: q.x, y: q.y });
            d += (i === 0 ? "M " : " L ") + pos.px.toFixed(2) + " " + pos.py.toFixed(2);
          }
          segPix.push(pix);
          const style = c.style === "dashed" || c.style === "dotted" ? c.style : "solid";
          const dash = style === "dashed" ? "7 5" : (style === "dotted" ? "1.5 4" : null);
          const attrs = {
            d,
            fill: "none",
            stroke: c.color,
            "stroke-width": 2,
            "stroke-linecap": style === "dotted" ? "round" : "butt",
            "stroke-linejoin": "round",
            class: "r2-curve",
            "data-layer-id": c.id,
            "data-segment-index": si,
            "data-style": style,
            "data-color": c.color,
            "pointer-events": "none",
          };
          if (dash) attrs["stroke-dasharray"] = dash;
          gc.appendChild(svgEl("path", attrs));
        }
        if (segPix.length) hoverCurves.push({ curve: c, segments: segPix });
      }
      svg.appendChild(gc);
    }
    // R3.1 误差棒(y/x 测量量不确定度换算到轴单位)
    const errG = svgEl("g", { class: "r2-errorbars" });
    let errBarCount = 0;
    // 点
    const g = svgEl("g", { class: "r2-points" });
    for (let i = 0; i < m.points.length; i++) {
      const p = m.points[i];
      const pos = dataToPixel(m, p.x, p.y);
      const yErr = measureAxisError(p.yRaw, m.yUnit);
      if (yErr !== null) {
        const pa = dataToPixel(m, p.x, p.y + yErr);
        const pb = dataToPixel(m, p.x, p.y - yErr);
        errG.appendChild(svgEl("line", { class: "r2-errorbar r2-errorbar-y", "data-key": p.key, x1: pa.px, y1: pa.py, x2: pb.px, y2: pb.py, stroke: "#c0392b", "stroke-width": 1.2, opacity: 0.9, "pointer-events": "none" }));
        errG.appendChild(svgEl("line", { class: "r2-errorbar-cap", x1: pa.px - 4, y1: pa.py, x2: pa.px + 4, y2: pa.py, stroke: "#c0392b", "stroke-width": 1.2, "pointer-events": "none" }));
        errG.appendChild(svgEl("line", { class: "r2-errorbar-cap", x1: pb.px - 4, y1: pb.py, x2: pb.px + 4, y2: pb.py, stroke: "#c0392b", "stroke-width": 1.2, "pointer-events": "none" }));
        errBarCount += 1;
      }
      const xErr = measureAxisError(p.xRaw, m.xUnit);
      if (xErr !== null) {
        const pa = dataToPixel(m, p.x + xErr, p.y);
        const pb = dataToPixel(m, p.x - xErr, p.y);
        errG.appendChild(svgEl("line", { class: "r2-errorbar r2-errorbar-x", "data-key": p.key, x1: pa.px, y1: pa.py, x2: pb.px, y2: pb.py, stroke: "#c0392b", "stroke-width": 1.2, opacity: 0.9, "pointer-events": "none" }));
        errG.appendChild(svgEl("line", { class: "r2-errorbar-cap", x1: pa.px, y1: pa.py - 4, x2: pa.px, y2: pa.py + 4, stroke: "#c0392b", "stroke-width": 1.2, "pointer-events": "none" }));
        errG.appendChild(svgEl("line", { class: "r2-errorbar-cap", x1: pb.px, y1: pb.py - 4, x2: pb.px, y2: pb.py + 4, stroke: "#c0392b", "stroke-width": 1.2, "pointer-events": "none" }));
        errBarCount += 1;
      }
      const inView = pos.px >= PAD.l - 1 && pos.px <= PAD.l + pw + 1 && pos.py >= PAD.t - 1 && pos.py <= PAD.t + ph + 1;
      const c = svgEl("circle", {
        class: "r2-point" + (inView ? "" : " out-of-view"),
        cx: pos.px, cy: pos.py, r: 5.5,
        fill: m.scatterColor || "#c0392b", stroke: "#ffffff", "stroke-width": 1.5,
        tabindex: "0",
        "data-key": p.key,
        "data-point-index": i,
        "data-x": p.x, "data-y": p.y,
        "data-marker": m.scatterMarker || "o",
        "aria-label": "数据点 " + (i + 1) + ",行键 " + p.key + ",坐标 (" + p.x + ", " + p.y + ")",
      });
      const tip = "行键 " + p.key + " · 来源 " + (m.mode === "dataset" ? "数据集 " + m.xLabel + "/" + m.yLabel : (m.mode === "table" ? "表格 " + (m.table ? m.table.tableId : "") : (m.mode === "formula" ? (data.selection || "公式") : "手动"))) +
        " · (" + (p.xRaw ? coordText(p.xRaw) : p.x + (m.xUnit ? " " + m.xUnit : "")) + ", " + (p.yRaw ? coordText(p.yRaw) : p.y + (m.yUnit ? " " + m.yUnit : "")) + ")";
      c.appendChild(svgEl("title", null, tip));
      g.appendChild(c);
    }
    svg.appendChild(errG);
    svg.appendChild(g);
    svg.setAttribute("data-errorbar-count", String(errBarCount));
    if (!m.points.length && !drawnCurves.length) {
      const emptyText = isPlot
        ? "当前没有可绘制的连续曲线"
        : (m.mode === "manual" ? "点击画布添加数据点,或粘贴坐标" : "当前选集没有可用数据点");
      svg.appendChild(svgEl("text", {
        x: PAD.l + pw / 2, y: PAD.t + ph / 2, "font-size": 13, fill: "#7a8a9a", "text-anchor": "middle", class: "r2-empty-plot",
      }, emptyText));
    }
    return svg;
  }

  function setSeriesStyle(id, patch) {
    if (!id || !patch || typeof patch !== "object") return;
    if (id === "scatter") {
      if (typeof patch.legend === "string") ui.legend = patch.legend.trim();
      if (typeof patch.color === "string") ui.scatterColor = sanitizeColor(patch.color, SCATTER_DEFAULT_COLOR);
      if (typeof patch.marker === "string") ui.scatterMarker = sanitizeMarker(patch.marker, SCATTER_DEFAULT_MARKER);
      persist();
      build();
      return;
    }
    const c = (model && Array.isArray(model.curves)) ? model.curves.find((x) => x.id === id) : null;
    if (!c) return;
    const isUi = /^u_\d+$/.test(id);
    if (isUi) {
      const arr = uiLayersNow();
      const row = arr.find((l) => l && l.id === id);
      if (!row) return;
      if (typeof patch.color === "string") row.color = sanitizeColor(patch.color, row.color || CURVE_PALETTE[0]);
      if (typeof patch.style === "string") row.style = sanitizeStyle(patch.style, "solid");
      if (typeof patch.hidden === "boolean") row.hidden = patch.hidden;
      commitLayerChange({ kind: "style", id, core: false });
    } else {
      const ovs = uiOverridesNow();
      const ov = Object.assign({}, ovs[id] || {});
      if (typeof patch.color === "string") ov.color = sanitizeColor(patch.color, c.color || CURVE_PALETTE[0]);
      if (typeof patch.style === "string") ov.style = sanitizeStyle(patch.style, "solid");
      if (typeof patch.hidden === "boolean") ov.hidden = patch.hidden;
      if (Object.keys(ov).length) ovs[id] = ov; else delete ovs[id];
      commitLayerChange({ kind: "style", id, core: true });
    }
  }

  build();
  return {
    getModel: () => model,
    getSelectedSeriesId: () => selectedSeriesId,
    selectSeries: (id) => { selectedSeriesId = id || null; build(); },
    setTitle: (v) => { ui.title = String(v == null ? "" : v).trim(); persist(); build(); },
    setRange: (key, val) => {
      if (["xMin", "xMax", "yMin", "yMax"].indexOf(key) < 0) return;
      const raw = val == null ? "" : String(val).trim();
      ui[key] = raw === "" ? null : (isFinite(Number(raw)) ? Number(raw) : null);
      applyUserZoomChange();
    },
    zoomBy: (factor) => { ui.zoom = Math.max(0.1, Math.min(100, (Number(ui.zoom) || 1) * Number(factor || 1))); applyUserZoomChange(); },
    zoomReset: () => { ui.zoom = 1; applyUserZoomChange(); },
    setMode: (mode) => {
      if (mode === "formula") { ui.mode = "formula"; persist(); build(); return true; }
      if (mode === "manual") {
        ui.mode = "manual";
        if (!Array.isArray(ui.points)) { ui.points = []; pushUndo(cellId, []); ui.manualSource = data.mode === "manual" ? (data.source || "") : ""; }
        persist(); build(); return true;
      }
      return false;
    },
    setSeriesStyle,
    getSvg: () => host.querySelector("svg.r2-scatter-svg"),
    refresh: () => { build(); },
    /** 当前 figure export model(§7);extra 可临时覆盖 meta(如 {caption})。 */
    getExportModel: (extra) => buildExportModelNow(extra),
    /** 页面在图注/标签/编号变化后更新导出元数据;返回新的 export model。 */
    setMeta: (patch) => {
      if (patch && typeof patch === "object") Object.assign(meta, patch);
      return buildExportModelNow();
    },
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
    buildFigureExportModel,
  };
}
