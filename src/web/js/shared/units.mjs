/*
 * Cairn Measure · 共享单位换算与坐标轴数学(shared/units.mjs)
 * ----------------------------------------------------------
 * 纯函数,不访问 DOM,可在 Node 直接 import。
 *  - 单位串 → 规范单位倍率(常见单位;未知单位按 1),只用于绘图/轴范围换算;
 *  - typed value → 轴单位坐标;
 *  - 自动刻度:niceStep / fmtTick / axisTicks。
 * charts.mjs 继续 re-export 既有的公开名字(unitFactor / toAxisCoord / axisTicks),
 * 像素映射 dataToPixel / pixelToData 仍留在 charts.mjs。
 */

// Language 0.1 (numeric/units.mbt, including R4.1). Plot axes accept extra units.
export const LANGUAGE_UNITS = Object.freeze(["m", "cm", "mm", "kg", "g", "s", "ms", "km", "h"]);

const UNIT_BASE = {
  "": 1, "1": 1,
  m: 1, cm: 0.01, mm: 0.001, km: 1000, um: 1e-6, nm: 1e-9,
  g: 0.001, kg: 1, mg: 1e-6, t: 1000,
  s: 1, ms: 0.001, us: 1e-6, min: 60, h: 3600,
  A: 1, K: 1, mol: 1, cd: 1, N: 1, J: 1, W: 1, Pa: 1, Hz: 1, V: 1, C: 1, ohm: 1,
};

/** 单个单位因子(可带 ^n 幂)→ 倍率;未知/非法按 1。 */
export function atomFactor(tok) {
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

/** 单位比较用的规范化(去空白、小写);不改变显示文本。 */
export function normalizeUnit(u) {
  return String(u || "").replace(/\s+/g, "").replace(/\*/g, "*").toLowerCase();
}

/** 轴刻度标签:普通小数(至多 6 位,去尾零)或科学记数(<1e-4 / >=1e6)。 */
export function fmtTick(v) {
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

/** 选取“好看”的刻度步长(1/2/2.5/5/10 × 10^k)。 */
export function niceStep(span, target) {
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
