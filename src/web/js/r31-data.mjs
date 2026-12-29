/*
 * Cairn Measure R3.1–R3.2 前端数据工具(纯函数,可在 Node 直接 import):
 *  - settings.datasets 规范化与 run 请求 datasets 构造;
 *  - 导入预览 → 数据集规格(列名/单位/误差列映射);
 *  - 可编辑 mask[...] 表达式的生成/解析/最小改写;
 *  - 框选/区间条件生成、图表散点选集到数据表的解析。
 */
import { findCallSpans, patchScatterSource } from "./r22-model.mjs";

const IDENT_RE = /^[A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*$/;

export function isIdent(s) {
  return typeof s === "string" && IDENT_RE.test(s);
}

function cleanStr(v) {
  return typeof v === "string" ? v : "";
}

/** 规范化 settings.datasets(白名单,保留原始文本与映射)。 */
export function normalizeDatasetsSettings(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const name of Object.keys(raw)) {
    const nm = String(name || "").trim();
    if (!nm) continue;
    const d = raw[name];
    if (!d || typeof d !== "object" || Array.isArray(d)) continue;
    const text = cleanStr(d.text);
    if (!text) continue;
    const format = ["csv", "tsv", "auto"].indexOf(d.format) >= 0 ? d.format : "auto";
    const delimiter = [",", "\t", ";", ""].indexOf(d.delimiter) >= 0 ? d.delimiter : "";
    const hasHeader = d.hasHeader !== false;
    const missing = Array.isArray(d.missing) ? d.missing.filter((x) => typeof x === "string") : [];
    const columns = [];
    if (Array.isArray(d.columns)) {
      for (const c of d.columns) {
        if (!c || typeof c !== "object") continue;
        columns.push({
          source: cleanStr(c.source),
          name: cleanStr(c.name),
          unit: cleanStr(c.unit),
          errorOf: cleanStr(c.errorOf || c.error_of || ""),
          ignore: c.ignore === true,
        });
      }
    }
    out[nm] = { format, text, delimiter, hasHeader, missing, columns };
  }
  return out;
}

/** 文档 settings.datasets → run 请求 datasets(无则返回 null)。 */
export function buildDatasetsPayload(settingsOrDatasets) {
  const src = settingsOrDatasets && settingsOrDatasets.datasets
    ? settingsOrDatasets.datasets
    : settingsOrDatasets;
  const ds = normalizeDatasetsSettings(src);
  const names = Object.keys(ds);
  if (!names.length) return null;
  const out = {};
  for (const name of names) {
    const d = ds[name];
    out[name] = {
      format: d.format,
      text: d.text,
      delimiter: d.delimiter,
      hasHeader: d.hasHeader,
      missing: d.missing.slice(),
      columns: d.columns.map((c) => ({
        source: c.source,
        name: c.name,
        unit: c.unit,
        errorOf: c.errorOf,
        ignore: c.ignore,
      })),
    };
  }
  return out;
}

/** 预览列 → 默认列映射(含表头单位建议;误差列默认不自动合并)。 */
export function defaultColumnMapping(preview) {
  const cols = (preview && Array.isArray(preview.columns)) ? preview.columns : [];
  return cols.map((c, i) => ({
    include: true,
    source: c.header || c.name || ("# " + (i + 1)).replace(/\s+/g, ""),
    sourceKey: c.name || ("col" + (i + 1)),
    name: c.name || ("c" + (i + 1)),
    unit: c.headerUnit || "",
    errorOf: "",
  }));
}

/** 由预览 + 当前映射 + 原始文本构造 DatasetSpec(与内核 DatasetSpec 字段一致)。 */
export function makeDatasetSpec(name, preview, mapping, rawText, missingTokens) {
  const cols = Array.isArray(mapping) ? mapping : [];
  const headerList = (preview && Array.isArray(preview.header)) ? preview.header : [];
  const headerCounts = new Map();
  for (const h of headerList) {
    const k = String(h == null ? "" : h).trim();
    headerCounts.set(k, (headerCounts.get(k) || 0) + 1);
  }
  const outCols = [];
  for (const m of cols) {
    if (!m || m.include === false) continue;
    let source = String(m.source || "").trim();
    if (!source) source = String(m.sourceKey || "").trim();
    // 重复原始表头无法唯一定位,改用预览去重列名(内核也按默认去重名匹配)
    if (source && (headerCounts.get(source) || 0) > 1 && m.sourceKey) source = String(m.sourceKey);
    outCols.push({
      source,
      name: String(m.name || "").trim(),
      unit: String(m.unit || "").trim(),
      errorOf: String(m.errorOf || "").trim(),
      ignore: false,
    });
  }
  const missing = Array.isArray(missingTokens)
    ? missingTokens.map((s) => String(s).trim()).filter((s) => s !== "")
    : [];
  return {
    format: (preview && preview.format) || "auto",
    text: String(rawText == null ? "" : rawText),
    delimiter: (preview && preview.delimiter) || "",
    hasHeader: true,
    missing,
    columns: outCols,
  };
}

/* ================= 条件/掩码表达式生成与解析 ================= */

/** 数值 → 条件中的紧凑数字(6 位有效数字,避免尾零)。 */
export function fmtCondNum(v) {
  const n = Number(v);
  if (!isFinite(n)) return "0";
  if (n === 0) return "0";
  if (Number.isInteger(n)) return String(n);
  const s = Number(n.toPrecision(6)).toString();
  return s;
}

export function escapeExprString(s) {
  return String(s == null ? "" : s)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "\\\"")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");
}

function quote(s) {
  return "\"" + escapeExprString(s) + "\"";
}

export function intervalCondition(field, lo, hi) {
  const a = Number(lo), b = Number(hi);
  const l = Math.min(a, b), h = Math.max(a, b);
  const f = String(field == null ? "" : field);
  return f + " >= " + fmtCondNum(l) + " and " + f + " <= " + fmtCondNum(h);
}

export function boxCondition(xField, yField, xLo, xHi, yLo, yHi) {
  return intervalCondition(xField, xLo, xHi) + " and " + intervalCondition(yField, yLo, yHi);
}

/** 图表框选/区间请求 → 条件字符串(字段必须是可作条件标识符的列名)。 */
export function maskConditionFromRequest(req) {
  if (!req || typeof req !== "object") return { ok: false, error: "空请求" };
  const xf = String(req.xField || "");
  const yf = String(req.yField || "");
  if (!isIdent(xf)) return { ok: false, error: "横轴列名不是合法条件标识符:" + xf };
  if (req.kind === "box") {
    if (!isIdent(yf)) return { ok: false, error: "纵轴列名不是合法条件标识符:" + yf };
    return { ok: true, cond: boxCondition(xf, yf, req.xLo, req.xHi, req.yLo, req.yHi) };
  }
  return { ok: true, cond: intervalCondition(xf, req.xLo, req.xHi) };
}

export function makeMaskSource(varName, baseVar, condition, mode) {
  const m = mode === "exclude" ? "exclude" : "keep";
  return String(varName) + " = mask[" + String(baseVar) + ", " + quote(condition) + ", " + quote(m) + "]";
}

function parseStringArg(text) {
  const t = String(text == null ? "" : text).trim();
  if (t.length >= 2 && t[0] === "\"" && t[t.length - 1] === "\"") {
    try { return JSON.parse(t); } catch (e) { return t.slice(1, -1).replace(/\\"/g, "\"").replace(/\\\\/g, "\\"); }
  }
  return t;
}

/** 解析 mask[base, "cond", "mode"] 调用(允许外层赋值/注释)。 */
export function parseMaskSource(source) {
  const src = String(source == null ? "" : source);
  const calls = findCallSpans(src, "mask");
  if (!calls.length) return null;
  const call = calls[0];
  if (!call.args || call.args.length < 2) return null;
  const baseVar = String(call.args[0].text || "").trim();
  const condition = parseStringArg(call.args[1].text);
  const mode = call.args.length >= 3 ? parseStringArg(call.args[2].text) : "keep";
  return { baseVar, condition, mode: mode === "exclude" ? "exclude" : "keep", call };
}

/** 最小改写真 DSL 中 mask[...] 的条件/模式(保留赋值/注释/缩进)。 */
export function patchMaskSource(source, newCondition, newMode) {
  const src = String(source == null ? "" : source);
  const info = parseMaskSource(src);
  if (!info) return { ok: false, error: "源码中没有 mask[...] 调用" };
  const call = info.call;
  let out = src;
  let changed = false;
  // 先改后面的参数,避免偏移
  if (typeof newMode === "string") {
    if (call.args.length >= 3) {
      const t = quote(newMode);
      if (call.args[2].text.trim() !== t) {
        out = out.slice(0, call.args[2].start) + t + out.slice(call.args[2].end);
        changed = true;
      }
    } else if (newMode === "exclude" || newMode !== info.mode) {
      const insertAt = call.close;
      out = out.slice(0, insertAt) + ", " + quote(newMode) + out.slice(insertAt);
      changed = true;
    }
  }
  if (typeof newCondition === "string" && newCondition !== info.condition) {
    const a = call.args[1];
    const t = quote(newCondition);
    if (out.slice(a.start, a.end).trim() !== t) {
      out = out.slice(0, a.start) + t + out.slice(a.end);
      changed = true;
    }
  }
  return { ok: true, source: out, changed };
}

/** 赋值的顶层变量名(仅普通赋值 name = ...;忽略公式 := 与 label 包装)。 */
export function assignedVarName(source) {
  const s = String(source == null ? "" : source);
  const code = s.replace(/#[^\n]*/g, "");
  const m = /^\s*([A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*)\s*=(?!=|:)\s*/.exec(code);
  if (!m) return "";
  if (code.slice(m.index + m[0].length - 2, m.index + m[0].length) === ":=") return "";
  return m[1];
}

/**
 * 解析 scatter 数据表来源:
 *  - 数据集形式 scatter[tableVar, "x", "y"] → {style:"table", tableVar, call, argStart, argEnd}
 *  - 公式形式 scatter[xExpr, yExpr, n in tableVar] → {style:"selection", iterVar, tableVar, selection}
 */
export function parseScatterSelectionVar(source) {
  const src = String(source == null ? "" : source);
  const calls = findCallSpans(src, "scatter");
  for (const call of calls) {
    if (!call.args || call.args.length < 3) continue;
    const sel = String(call.args[2].text || "").trim();
    const m = /^([A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*)\s+in\s+([A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*)$/.exec(sel);
    if (m) return { style: "selection", iterVar: m[1], tableVar: m[2], selection: sel, call };
    const first = String(call.args[0].text || "").trim();
    const a1 = String(call.args[1].text || "").trim();
    const a2 = String(call.args[2].text || "").trim();
    if (isIdent(first) && /^["']/.test(a1) && /^["']/.test(a2)) {
      return {
        style: "table", tableVar: first, call,
        argStart: call.args[0].start, argEnd: call.args[0].end,
      };
    }
  }
  return null;
}

/** 把图表源码的数据表换为新变量(数据集形式替换第 1 实参;公式形式替换选集表名)。 */
export function patchChartTableVar(source, target, newVar) {
  if (!target) return { ok: false, error: "缺少图表来源信息" };
  if (target.style === "selection") {
    return patchScatterSourceSafe(source, { selection: (target.iterVar || "n") + " in " + newVar });
  }
  const call = target.call || (parseScatterSelectionVar(source) || {}).call;
  if (!call) return { ok: false, error: "源码中没有 scatter[...] 调用" };
  const src = String(source == null ? "" : source);
  const out = src.slice(0, call.args[0].start) + String(newVar) + src.slice(call.args[0].end);
  return { ok: true, source: out, changed: out !== src };
}

function patchScatterSourceSafe(source, patch) {
  return patchScatterSource(source, patch);
}

/** 解析图表当前的数据表来源与已有掩码单元格。 */
export function resolveMaskTarget(cells, chartCell) {
  if (!chartCell) return { ok: false, reason: "缺少图表单元格" };
  const sel = parseScatterSelectionVar(chartCell.source);
  if (!sel) return { ok: false, reason: "图表源码需为 scatter[数据表, \"x\", \"y\"] 或 scatter[…, 变量 in 数据表] 才能生成掩码表达式" };
  const list = Array.isArray(cells) ? cells : [];
  const byVar = (name) => list.find((c) => c && assignedVarName(c.source) === name) || null;
  const targetCell = byVar(sel.tableVar);
  let maskCell = null;
  let maskInfo = null;
  if (targetCell) {
    const mi = parseMaskSource(targetCell.source);
    if (mi) {
      maskCell = targetCell;
      maskInfo = mi;
    } else if (!/(dataset|table)\s*\[/.test(targetCell.source)) {
      return { ok: false, reason: "图表数据来源不是数据集/表格,无法生成 mask 表达式" };
    }
  } else {
    return { ok: false, reason: "找不到图表引用的数据表单元格:" + sel.tableVar };
  }
  const baseVar = maskInfo ? maskInfo.baseVar : sel.tableVar;
  return {
    ok: true,
    style: sel.style,
    iterVar: sel.iterVar || "",
    selection: sel.selection || "",
    pair: sel,
    selectionVar: sel.tableVar,
    baseVar,
    targetCell,
    maskCell,
    maskInfo,
  };
}

/** 生成不冲突的掩码变量名 m1,m2,...。 */
export function nextMaskVarName(cells) {
  const used = new Set();
  for (const c of (Array.isArray(cells) ? cells : [])) {
    if (!c) continue;
    const v = assignedVarName(c.source);
    if (v) used.add(v);
  }
  let n = 1;
  while (used.has("m" + n)) n += 1;
  return "m" + n;
}

/** 生成不冲突的变量名(数据集/图表单元格)。 */
export function nextVarName(cells, base) {
  const used = new Set();
  for (const c of (Array.isArray(cells) ? cells : [])) {
    if (!c) continue;
    const v = assignedVarName(c.source);
    if (v) used.add(v);
  }
  let nm = String(base || "v").replace(/[^A-Za-z0-9_\u0080-\uFFFF]/g, "_");
  if (!/^[A-Za-z_\u0080-\uFFFF]/.test(nm)) nm = "d_" + nm;
  if (!used.has(nm)) return nm;
  let k = 2;
  while (used.has(nm + "_" + k)) k += 1;
  return nm + "_" + k;
}
