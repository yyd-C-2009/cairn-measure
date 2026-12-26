/*
 * Cairn Measure · 共享数值格式化(shared/format.mjs)
 * --------------------------------------------------
 * 纯函数,不访问 DOM,可在 Node 直接 import。页面显示与表格显示共用同一批
 * 低层修约原语:roundTo / fmtFixed / sigRound / trimExp / needsSci /
 * fmtRealPlain / formatSci。
 *
 * 精度契约:
 *  - 这里只做显示修约,不改变内核返回的原始值;
 *  - 两个调用方的既有显示行为必须保持不变:
 *      · 页面测量量(fmtMeasure)与实数(fmtReal)沿用原 page.mjs 的修约;
 *      · 表格列格式(formatRealValue / formatMeasureValue)沿用原 r2-table.mjs 的
 *        小数位夹取 [0, 12];
 *    因此 fmtFixed / sigRound 暴露可选的小数位夹取选项,由 table-view 显式传入,
 *    而不是各写一份实现。
 */

/** 取整并夹到 [lo, hi];非有限值回落 dflt。 */
export function clampInt(v, lo, hi, dflt) {
  const n = Math.round(Number(v));
  if (!isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

/** 按 10^d 四舍五入(d 可为负 → 十位/百位档)。 */
export function roundTo(x, d) {
  const f = Math.pow(10, d);
  return Math.round(x * f) / f;
}

/**
 * 固定小数位显示。
 * opts.minDecimals / opts.maxDecimals 可先夹取小数位(表格视图用 {0, 12});
 * 省略时与原 page.mjs 一致:d 可为负,toFixed 上限 20 位。
 */
export function fmtFixed(v, d, opts) {
  let dd = d;
  if (opts) {
    if (typeof opts.minDecimals === "number") dd = Math.max(opts.minDecimals, dd);
    if (typeof opts.maxDecimals === "number") dd = Math.min(opts.maxDecimals, dd);
  }
  const r = roundTo(v, dd);
  if (dd <= 0) return String(Math.round(r));
  return r.toFixed(Math.min(dd, 20));
}

/**
 * 按有效数字修约;返回 {value, decimals, text},decimals 可为负(整数档)。
 * fmtOpts 透传给 fmtFixed(表格视图传 {minDecimals:0,maxDecimals:12})。
 */
export function sigRound(x, digits, fmtOpts) {
  if (!isFinite(x)) return { value: x, decimals: 0, text: "—" };
  if (x === 0) return { value: 0, decimals: 0, text: "0" };
  const exp = Math.floor(Math.log10(Math.abs(x)));
  let decimals = digits - 1 - exp;
  let value = roundTo(x, decimals);
  const exp2 = value === 0 ? exp : Math.floor(Math.log10(Math.abs(value)));
  if (exp2 !== exp) { decimals = digits - 1 - exp2; value = roundTo(x, decimals); }
  return { value, decimals, text: fmtFixed(value, decimals, fmtOpts) };
}

/** 去掉小数尾零("2.4100" → "2.41");空/负号结果归一为 "0"。 */
export function trimMantissa(s) {
  if (s.indexOf(".") < 0) return s;
  const r = s.replace(/(\.[0-9]*?)0+$/, "$1").replace(/\.$/, "");
  return r === "" || r === "-" ? "0" : r;
}

/** "2.41700000e+3" → "2.417e+3"(页面实数/测量量显示用 e 记数)。 */
export function trimExp(s) {
  const m = /^(-?[0-9.]+)e([+-][0-9]+)$/.exec(s);
  if (!m) return s;
  const mant = m[1].replace(/(\.[0-9]*?)0+$/, "$1").replace(/\.$/, "");
  return mant + "e" + (m[2][0] === "-" ? "-" : "+") + String(Math.abs(parseInt(m[2], 10)));
}

/** 数值是否进入科学记数(auto 模式阈值:>=1e7 或 <1e-6)。 */
export function needsSci(v) {
  return Math.abs(v) >= 1e7 || (v !== 0 && Math.abs(v) < 1e-6);
}

/** 页面实数显示:auto/plain/sci;整数原样,其余用 12 位有效数字收敛。 */
export function fmtReal(v, notation) {
  if (typeof v !== "number" || !isFinite(v)) return "—";
  if (notation === "sci" || (notation === "auto" && needsSci(v))) return trimExp(v.toExponential(8));
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  let s = String(Number(v.toPrecision(12)));
  if (s.indexOf("e") >= 0) s = trimExp(s);
  return s;
}

/**
 * 页面测量量显示文本 {display, copy}:
 * display "(c ± u) 单位" / "(c ± u)×10^k 单位";copy 用 e 记数。
 * 误差 N 位有效数字,中心对齐同末位;无误差时退回 fmtReal。
 */
export function fmtMeasure(value, uncertainty, unit, eff) {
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

/* ---------------- 表格/科学记数显示(原 r2-table.mjs 的公开行为) ---------------- */

/** 科学记数显示(普通文本,如 2.417×10^0);仅显示用。 */
export function formatSci(v, digits) {
  const n = Number(v);
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  const s = n.toExponential(Math.max(1, Math.min(12, digits)) - 1);
  const m = /^(-?[0-9.]+)e([+-]?[0-9]+)$/.exec(s);
  if (!m) return s;
  return trimMantissa(m[1]) + "×10^" + String(parseInt(m[2], 10));
}

/** 表格“自动”实数显示:大/小数走 formatSci,其余保留至多 12 位小数并去尾零。 */
export function fmtRealPlain(v) {
  if (!isFinite(v)) return "—";
  const e = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(v)));
  if (v !== 0 && (e < -6 || e >= 7)) return formatSci(v, 6);
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  const dec = Math.min(Math.max(9 - e, 0), 12);
  return trimMantissa(fmtFixed(v, dec, { minDecimals: 0, maxDecimals: 12 }));
}
