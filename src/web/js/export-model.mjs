/*
 * Cairn Measure R2.1 · 图形导出模型(export-model.mjs)
 * ---------------------------------------------------
 * 纯函数模块,可在 Node 直接 import(不访问 document / window)。
 *
 * 负责把预览模型 `computeScatterModel(...)` 转换成内核导出用的
 * `figure export model`(见 docs/R2.1-CONTRACT.md §7):
 *
 *   { cellId, title, caption?, labelName?, labelId?, number?,
 *     xLabel, yLabel, xUnit, yUnit, xMin, xMax, yMin, yMax,
 *     scatter: { visible, legend, color, marker, points:[{x,y}] },
 *     curves:  [{ id, name, legend, color, style, hidden:false,
 *                 segments:[[{x,y},...], ...] }],
 *     refs?, warnings? }
 *
 * 约定:
 *  - 预览、SVG/PNG、TikZ/LaTeX 使用同一模型点:这里只读取 model.points /
 *    model.curves(轴单位坐标,已过滤非有限值),不重新采样、不读原始 typed value。
 *  - 隐藏 / removed / state!=="ok" / 没有可绘制段的曲线不进入导出;散点图例默认
 *    `Observed`、颜色 `#c0392b`、marker `o`。
 *  - xMin/xMax/yMin/yMax 取 model.xLo/xHi/yLo/yHi(含 UI 显式范围与 zoom 的预览轴限)。
 *  - 本模块只做白名单/序列化,不做 TeX 转义(由内核 r2_export.mbt 负责)。
 */

export const CURVE_PALETTE = [
  "#1f6feb", "#d97706", "#059669", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#ea580c",
];

export const CURVE_STYLES = ["solid", "dashed", "dotted"];

export const SCATTER_DEFAULT_LEGEND = "Observed";
export const SCATTER_DEFAULT_COLOR = "#c0392b";
export const SCATTER_DEFAULT_MARKER = "o";
export const SCATTER_MARKERS = ["o", "*", "x", "+", "square", "triangle"];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** 是否合法 `#rrggbb`。 */
export function isValidHexColor(v) {
  return typeof v === "string" && HEX_COLOR_RE.test(v);
}

/** 颜色白名单:合法 `#rrggbb` 原样保留,否则返回 fallback(默认空串)。 */
export function sanitizeColor(v, fallback) {
  if (isValidHexColor(v)) return v;
  return fallback === undefined ? "" : fallback;
}

/** 线型白名单:solid / dashed / dotted;其它返回 fallback(默认 "solid")。 */
export function sanitizeStyle(v, fallback) {
  if (v === "solid" || v === "dashed" || v === "dotted") return v;
  return fallback === undefined ? "solid" : fallback;
}

/** 散点 marker 白名单(与 TikZ 导出映射一致);其它返回 fallback(默认 "o")。 */
export function sanitizeMarker(v, fallback) {
  if (typeof v === "string" && SCATTER_MARKERS.indexOf(v) >= 0) return v;
  return fallback === undefined ? SCATTER_DEFAULT_MARKER : fallback;
}

function finiteNum(v) {
  const n = Number(v);
  return isFinite(n) ? n : null;
}

function asString(v) {
  return typeof v === "string" ? v : "";
}

/** 导出一条曲线的一个段:只留有限点;少于 2 个有限点的段不可绘制,丢弃。 */
function exportSegment(seg) {
  const pts = seg && typeof seg === "object" && Array.isArray(seg.points) ? seg.points : (Array.isArray(seg) ? seg : []);
  const out = [];
  for (const p of pts) {
    if (!p || typeof p !== "object") continue;
    const x = finiteNum(p.x);
    const y = finiteNum(p.y);
    if (x === null || y === null) continue;
    out.push({ x, y });
  }
  return out.length >= 2 ? out : null;
}

function curveIsExportable(c) {
  if (!c || typeof c !== "object") return false;
  if (c.hidden === true || c.removed === true) return false;
  if (c.state !== "ok") return false;
  const segs = Array.isArray(c.segments) ? c.segments : [];
  for (const s of segs) {
    if (exportSegment(s)) return true;
  }
  return false;
}

function exportCurve(c, index) {
  const segments = [];
  for (const s of Array.isArray(c.segments) ? c.segments : []) {
    const seg = exportSegment(s);
    if (seg) segments.push(seg);
  }
  const id = asString(c.id);
  const expr = asString(c.expr);
  const name = asString(c.name) || expr || id;
  const legend = asString(c.legend) || name;
  return {
    id,
    name,
    legend,
    color: sanitizeColor(c.color, CURVE_PALETTE[index % CURVE_PALETTE.length]),
    style: sanitizeStyle(c.style, "solid"),
    hidden: false,
    segments,
  };
}

/**
 * 预览模型 → figure export model(纯函数;不修改入参)。
 *
 * opts:
 *   cellId?: string, caption?: string, labelName?: string, labelId?: string,
 *   number?: number, refs?: object, warnings?: string[]
 *   (meta 也可由调用方通过 handle.setMeta 追加;此处只读当前 opts)
 *
 * caption 为空/仅空白时不写入;labelName/labelId 为空不写入;number 非有限不写入。
 * warnings = opts.warnings ∪ model.warnings(去重、只留非空字符串)。
 * refs 仅在传入对象时写入(含空对象,由页面决定何时带)。
 */
export function buildFigureExportModel(model, opts) {
  const m = model && typeof model === "object" ? model : {};
  const o = opts && typeof opts === "object" ? opts : {};

  const out = {};
  out.cellId = asString(o.cellId) || asString(m.cellId);
  out.title = asString(m.title);
  if (typeof o.caption === "string" && o.caption.trim() !== "") out.caption = o.caption;
  if (typeof o.labelName === "string" && o.labelName.trim() !== "") out.labelName = o.labelName;
  if (typeof o.labelId === "string" && o.labelId.trim() !== "") out.labelId = o.labelId;
  const num = finiteNum(o.number);
  if (num !== null) out.number = num;
  out.xLabel = asString(m.xLabel);
  out.yLabel = asString(m.yLabel);
  out.xUnit = asString(m.xUnit);
  out.yUnit = asString(m.yUnit);
  out.xMin = finiteNum(m.xLo) === null ? 0 : finiteNum(m.xLo);
  out.xMax = finiteNum(m.xHi) === null ? 1 : finiteNum(m.xHi);
  out.yMin = finiteNum(m.yLo) === null ? 0 : finiteNum(m.yLo);
  out.yMax = finiteNum(m.yHi) === null ? 1 : finiteNum(m.yHi);

  // ---- 散点:使用轴单位下的 model.points(不是 xRaw/yRaw) ----
  const points = [];
  for (const p of Array.isArray(m.points) ? m.points : []) {
    if (!p || typeof p !== "object") continue;
    const x = finiteNum(p.x);
    const y = finiteNum(p.y);
    if (x === null || y === null) continue;
    points.push({ x, y });
  }
  const scatterVisible = m.chartKind !== "plot" && points.length > 0;
  out.scatter = {
    visible: scatterVisible,
    legend: asString(m.scatterLegend) || SCATTER_DEFAULT_LEGEND,
    color: sanitizeColor(m.scatterColor, SCATTER_DEFAULT_COLOR),
    marker: sanitizeMarker(m.scatterMarker, SCATTER_DEFAULT_MARKER),
    points,
  };

  // ---- 曲线:仅可见、未移除、state ok、至少一段有 >=2 个有限点 ----
  const curves = [];
  const src = Array.isArray(m.curves) ? m.curves : [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (!curveIsExportable(c)) continue;
    curves.push(exportCurve(c, i));
  }
  out.curves = curves;

  if (o.refs && typeof o.refs === "object" && !Array.isArray(o.refs)) out.refs = o.refs;

  // ---- warnings:模型警告 + 调用方补充(去重、保持顺序) ----
  const seen = new Set();
  const warnings = [];
  const pushWarn = (w) => {
    if (typeof w !== "string") return;
    const s = w.trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    warnings.push(s);
  };
  for (const w of Array.isArray(m.warnings) ? m.warnings : []) pushWarn(w);
  for (const w of Array.isArray(o.warnings) ? o.warnings : []) pushWarn(w);
  if (warnings.length) out.warnings = warnings;

  return out;
}

/** 只返回可导出曲线(供页面构造 report_latex blocks 时复用/调试)。 */
export function exportableCurves(model) {
  const out = [];
  const src = model && Array.isArray(model.curves) ? model.curves : [];
  for (let i = 0; i < src.length; i++) {
    if (curveIsExportable(src[i])) out.push(exportCurve(src[i], i));
  }
  return out;
}
