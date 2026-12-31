/*
 * Cairn Measure R2 · 交互分析纯模块(analysis.mjs)
 * ===============================================
 * R2 §3 的共享分析层:注释绑定、符号/文档表、作用域解析(F1)、前缀补全、
 * 同名单位歧义说明、Ctrl+D 行详情模型。
 *
 * 与核心的共享边界(重要,勿误读):
 *  - 语义求值/量纲检查/数值计算全部由 MoonBit 内核完成;本模块不重算任何数值。
 *  - 符号表只做「源码 → 定义/注释/局部作用域」的静态结构分析,并读取真实
 *    内核 run 结果(src/web/js/kernel.js → worker)里的 value/kind/signature/
 *    shape/unit/status 等字段作为值、量纲、形状和状态。
 *  - 单位后缀读法按 R2-A 记录在 devlog/R2-A.md 的规则做静态识别(仅用于 F1 /
 *    歧义提示与改写建议;绝不替代核心解析)。核心 analyze_number_names 暂无
 *    handle_request RPC,因此未直接调用;单位名/内置名与 src/core/units.mbt、
 *    parser.mbt 的保留名表保持一致(见测试 r2-e-modules.mjs 的同步断言)。
 *  - 本模块纯 ES Module,无 DOM 访问,可在 Node 中直接 import 做可重放测试。
 *
 * 公开入口(供 app.mjs / completion.mjs / 测试):
 *   maskSource(source) → {masked, lines, src}
 *   identifierAt(text, offset, opts)
 *   scanUnitReads(source, mask?)
 *   buildSymbolIndex(cells, opts?) → index
 *   resolveAt(index, {cellId, offset, forceName?}) → doc | null
 *   completeAt(index, cellId, offset) → {kind, prefixStart, prefix, items[], ...} | null
 *   analyzeUnitAmbiguities(index, cellId) → [{...rewrite}]
 *   lineDetailModel(index, cellId, line) → model
 *   summarizeResult(result) → {valueText, typeLabel, dim, shape, ...}
 */

/* ================= 单位 / 内置 / 关键字 文档(单一来源: config/language-catalog.json) ================= */

import {
  CATALOG_ITEMS,
  CATALOG_CATEGORIES,
  CATALOG_DIAGNOSTICS,
  CATALOG_OK,
  catalogItemById,
  catalogCategoryLabel,
} from "./catalog.mjs";

const CATALOG_LIST = Array.isArray(CATALOG_ITEMS) ? CATALOG_ITEMS : [];

function catalogKindLabel(it) {
  if (it.kindLabel) return it.kindLabel;
  switch (it.kind) {
    case "function": return "内置函数";
    case "constant": return "内置常量";
    case "keyword": return "保留字";
    case "syntax": return "语法";
    case "type": return "类型";
    case "attribute": return "属性";
    case "option": return "选项";
    case "unit": return "单位";
    default: return it.kind || "";
  }
}

function catalogTypeLabel(it) {
  if (it.typeLabel) return it.typeLabel;
  const c = catalogCategoryLabel(it.category);
  return c || it.kind || "";
}

function catalogSignature(it) {
  return (it.signatures || []).join(" / ");
}

function catalogParams(it) {
  const list = Array.isArray(it.params) ? it.params : [];
  if (it.name === "table" || it.name === "scatter") return null;
  return list.length ? list.map((p) => p.name) : null;
}

function builtinDocFromItem(it) {
  const doc = {
    name: it.name,
    kindLabel: catalogKindLabel(it),
    typeLabel: catalogTypeLabel(it),
    signature: catalogSignature(it),
    signatures: (it.signatures || []).slice(),
    params: catalogParams(it),
    paramsInfo: (it.params || []).slice(),
    func: it.kind === "function",
    desc: it.summary,
    aliases: (it.aliases || []).slice(),
    keywords: (it.keywords || []).slice(),
    title: it.title || "",
    insert: it.insert !== undefined ? it.insert : (it.kind === "function" ? it.name + "[" : it.name),
    catalogId: it.id,
    catalogKind: it.kind,
    shadowable: !!it.shadowable,
    limits: (it.limits || []).slice(),
    options: (it.options || []).slice(),
    resultAttributes: (it.resultAttributes || []).slice(),
    related: (it.related || []).slice(),
    examples: (it.examples || []).slice(),
  };
  return doc;
}

function keywordDocFromItem(it) {
  return {
    name: it.name,
    kindLabel: catalogKindLabel(it),
    typeLabel: catalogTypeLabel(it),
    signature: catalogSignature(it),
    signatures: (it.signatures || []).slice(),
    desc: it.summary,
    aliases: (it.aliases || []).slice(),
    keywords: (it.keywords || []).slice(),
    title: it.title || "",
    insert: it.insert !== undefined ? it.insert : it.name,
    catalogId: it.id,
    catalogKind: it.kind,
    limits: (it.limits || []).slice(),
    related: (it.related || []).slice(),
    examples: (it.examples || []).slice(),
  };
}

/* 单位来自目录 kind="unit";保留原有 7 个基础单位顺序并追加 R4.1 语言层扩展单位 km/h。 */
const UNIT_ITEMS = CATALOG_LIST.filter((it) => it.kind === "unit" && it.unit);
export const UNITS = UNIT_ITEMS.map((it) => ({
  name: it.name, factor: it.unit.factor, base: it.unit.base, label: it.unit.label,
  desc: it.summary, aliases: (it.aliases || []).slice(), title: it.title || "",
  catalogId: it.id,
}));
export const UNIT_NAMES = UNITS.map((u) => u.name);
const UNIT_BY_NAME = new Map(UNITS.map((u) => [u.name, u]));
const UNIT_ITEM_BY_NAME = new Map(UNIT_ITEMS.map((it) => [it.name, it]));

/* 内置/关键字与 parser.mbt 的 is_builtin_func_name / is_r2_keyword 对齐;
 * 内省名(kind/val/unit/.../keys/values)在 catalog 中标记 shadowable,可被同名用户绑定遮蔽。 */
const BUILTIN_ITEMS = CATALOG_LIST.filter((it) => it.kind === "function" || it.kind === "constant");
export const BUILTIN_DOCS = {};
for (const it of BUILTIN_ITEMS) BUILTIN_DOCS[it.name.toLowerCase()] = builtinDocFromItem(it);
export const BUILTIN_NAMES = Object.keys(BUILTIN_DOCS);

const KEYWORD_ITEMS = CATALOG_LIST.filter((it) => it.kind === "keyword");
export const KEYWORD_DOCS = {};
for (const it of KEYWORD_ITEMS) KEYWORD_DOCS[it.name] = keywordDocFromItem(it);
export const KEYWORD_NAMES = Object.keys(KEYWORD_DOCS);

const ATTRIBUTE_ITEMS = CATALOG_LIST.filter((it) => it.kind === "attribute");
function catalogAttributeItems(receiverKinds, nonBare) {
  const wanted = new Set(receiverKinds || []);
  const out = [];
  for (const it of ATTRIBUTE_ITEMS) {
    const applies = Array.isArray(it.appliesTo) && it.appliesTo.length ? it.appliesTo : ["any"];
    if (!applies.some((x) => wanted.has(x) || wanted.has("any"))) continue;
    if (it.id === "attr.clear" && nonBare) continue;
    const nm = String(it.name || "").replace(/^\./, "");
    if (!nm) continue;
    out.push({
      name: nm,
      insert: nm,
      kind: "property",
      kindLabel: catalogKindLabel(it),
      sig: "." + nm,
      desc: it.summary,
      aliases: (it.aliases || []).slice(),
      catalogId: it.id,
    });
  }
  return out;
}

export { CATALOG_DIAGNOSTICS, CATALOG_OK };

/* ================= 标识符与文本扫描工具 ================= */

const IDENT_SRC = "[\\p{L}][\\p{L}\\p{N}_]*";
const IDENT_GLOBAL_RE = new RegExp(IDENT_SRC, "gu");
const IDENT_U_RE = new RegExp(IDENT_SRC, "u");
const CP_RE = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g;

export function cpLength(s) {
  let n = 0;
  const str = String(s == null ? "" : s);
  for (let i = 0; i < str.length; i++) {
    const c = str.codePointAt(i);
    n++;
    if (c >= 0x10000) i++;
  }
  return n;
}

export function isIdentStartChar(ch) {
  return !!ch && /[\p{L}]/u.test(ch);
}
export function isIdentContChar(ch) {
  return !!ch && /[\p{L}\p{N}_]/u.test(ch);
}
export function identAtStart(text, i) {
  const re = new RegExp(IDENT_SRC, "uy");
  re.lastIndex = i;
  const m = re.exec(text);
  return m ? { name: m[0], start: i, end: i + m[0].length } : null;
}

/* 光标/悬停位置的标识符。光标在标识符末尾也算(便于 F1);悬停需 offset 在字符内。 */
export function identifierAt(text, offset, opts) {
  const s = String(text == null ? "" : text);
  const endInclusive = !opts || opts.endInclusive !== false;
  if (typeof offset !== "number" || !isFinite(offset)) return null;
  let p = Math.max(0, Math.min(s.length, Math.floor(offset)));
  let start = p;
  while (start > 0 && isIdentContChar(s[start - 1])) start--;
  const id = identAtStart(s, start);
  if (!id) return null;
  if (p < id.start || p > id.end) return null;
  if (!endInclusive && p === id.end) return null;
  if (!endInclusive && p < id.start) return null;
  return id;
}

/* 不含注释的等长镜像 + 逐行注释记录。注释 # 到行尾(核心 lexer 同规则)。 */
export function maskSource(source) {
  const src = String(source == null ? "" : source);
  const rawLines = src.split("\n");
  const lines = [];
  const maskedParts = [];
  let offset = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const hash = raw.indexOf("#");
    const code = hash >= 0 ? raw.slice(0, hash) : raw;
    let comment = null;
    let commentText = null;
    if (hash >= 0) {
      comment = raw.slice(hash);
      commentText = raw.slice(hash + 1).replace(/^[ \t]?/, "").replace(/[ \t]+$/, "");
    }
    lines.push({
      index: i + 1,
      start: offset,
      end: offset + raw.length,
      raw,
      code,
      comment,
      commentText,
      commentStart: hash >= 0 ? offset + hash : -1,
      codeBlank: code.trim() === "",
      blank: raw.trim() === "",
    });
    maskedParts.push(code + (hash >= 0 ? " ".repeat(raw.length - hash) : ""));
    offset += raw.length + 1;
  }
  return { src, lines, masked: maskedParts.join("\n") };
}

export function lineIndexAtOffset(mask, offset) {
  const lines = mask.lines;
  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines[mid].start <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function locationOf(mask, offset) {
  const li = lineIndexAtOffset(mask, offset);
  const line = mask.lines[li] || mask.lines[0];
  return { line: li + 1, col: cpLength(mask.src.slice(line.start, Math.max(line.start, offset))) + 1 };
}

export function lineAtOffset(mask, offset) {
  return lineIndexAtOffset(mask, offset) + 1;
}

export function commentAtOffset(mask, offset) {
  const li = lineIndexAtOffset(mask, offset);
  const line = mask.lines[li];
  if (line && line.commentStart >= 0 && offset >= line.commentStart) return line;
  return null;
}

/* ================= 单位读法静态识别(仅提示用) ================= */

function isMeasurementPrefix(masked, numStart) {
  const pre = masked.slice(Math.max(0, numStart - 12), numStart).replace(/[ \t]+$/, "");
  return pre.endsWith("±") || pre.endsWith("+/-");
}

/*
 * 识别「数值 + 空格 + 单位后缀」与「数值 + @单位后缀」。
 * 返回原子列表: {name,start,end,first,kind,chainStart,chainEnd,numStart,numEnd,
 *               isMeasurement, rewrite:{start,end,text}|null}
 * 仅用于 F1/歧义预览/改写按钮;核心计算始终由 Moonbit 内核决定。
 */
export function scanUnitReads(source, maskArg) {
  const mask = maskArg || maskSource(source);
  const masked = mask.masked;
  const out = [];
  const numRe = /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/g;
  let m;
  while ((m = numRe.exec(masked)) !== null) {
    const numStart = m.index;
    const numEnd = numStart + m[0].length;
    const before = numStart > 0 ? masked[numStart - 1] : "";
    if (before && isIdentContChar(before)) continue;
    let k = numEnd;
    let sawSpace = false;
    while (k < masked.length && (masked[k] === " " || masked[k] === "\t")) { k++; sawSpace = true; }
    let explicit = false;
    if (masked[k] === "@") { explicit = true; k++; }
    else if (!sawSpace) continue;
    const atoms = [];
    let i = k;
    let first = true;
    let chainEnd = k;
    let valid = false;
    for (;;) {
      let j = i;
      while (j < masked.length && (masked[j] === " " || masked[j] === "\t")) j++;
      const id = identAtStart(masked, j);
      if (!id || !UNIT_BY_NAME.has(id.name)) break;
      let t = id.end;
      let u = t;
      while (u < masked.length && (masked[u] === " " || masked[u] === "\t")) u++;
      if (masked[u] === "^") {
        let v = u + 1;
        if (masked[v] === "+" || masked[v] === "-") v++;
        const d0 = v;
        while (v < masked.length && masked[v] >= "0" && masked[v] <= "9") v++;
        if (v > d0) t = v;
      }
      atoms.push({ name: id.name, start: id.start, end: id.end, first: first });
      chainEnd = t;
      valid = true;
      let w = t;
      while (w < masked.length && (masked[w] === " " || masked[w] === "\t")) w++;
      if (masked[w] === "*" || masked[w] === "/") { i = w + 1; first = false; continue; }
      break;
    }
    if (!valid) continue;
    const measurement = !explicit && isMeasurementPrefix(masked, numStart);
    for (const a of atoms) {
      a.numStart = numStart;
      a.numEnd = numEnd;
      a.chainStart = k;
      a.chainEnd = chainEnd;
      a.kind = explicit ? "explicit" : "implicit";
      a.isMeasurement = measurement;
      a.rewrite = (!explicit && a.first && !measurement)
        ? { start: numEnd, end: a.end, text: "*" + a.name }
        : null;
      out.push(a);
    }
  }
  return out;
}

/* 单位 → 规范量纲键(与核心 unit_dim_key 同风格:"m^1 kg^1 s^-2";无量纲 "无量纲")。 */
export function dimensionOfUnit(unit) {
  const s = String(unit == null ? "" : unit).trim();
  if (!s) return "无量纲";
  const dims = { m: 0, kg: 0, s: 0 };
  let start = 0;
  let sign = 1;
  if (s.startsWith("1/")) { start = 2; sign = -1; }
  const re = /([*/]?)([A-Za-z]+)(?:\^(-?\d+))?/g;
  re.lastIndex = start;
  let m;
  let cur = sign;
  while ((m = re.exec(s)) !== null) {
    if (m[1] === "*") cur = sign;
    else if (m[1] === "/") cur = -sign;
    else cur = sign;
    const u = UNIT_BY_NAME.get(m[2]);
    if (!u) continue;
    const p = (m[3] ? parseInt(m[3], 10) : 1) * cur;
    dims[u.base] += p;
  }
  const parts = [];
  for (const k of ["m", "kg", "s"]) if (dims[k] !== 0) parts.push(k + "^" + dims[k]);
  return parts.length ? parts.join(" ") : "无量纲";
}

/* ================= 数值格式化(仅展示,不重算) ================= */

function fmtNum(v) {
  const n = Number(v);
  if (!isFinite(n)) return String(v);
  if (Number.isInteger(n)) return String(n);
  const s = Number(n.toPrecision(10)).toString();
  return s;
}

function fmtMetric(v) {
  const n = Number(v);
  if (!isFinite(n)) return String(v);
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1e-4 && a < 1e5) return fmtNum(n);
  return n.toExponential(3).replace(/e([+-])(\d+)$/, "×10^$1$2");
}

function measureValueText(v) {
  const val = v && v.value !== undefined ? v.value : v;
  const u = Number(v && v.uncertainty) || 0;
  const unit = v && v.unit ? " " + v.unit : "";
  return u > 0 ? "(" + fmtNum(val) + " ± " + fmtNum(u) + ")" + unit : fmtNum(val) + unit;
}

function scalarValueText(v) {
  if (v === null || v === undefined || typeof v !== "object") return String(v);
  switch (v.kind) {
    case "int": return String(v.value);
    case "real": return fmtNum(v.value);
    case "measure": return measureValueText(v);
    case "bool": return v.value ? "true" : "false";
    case "missing": return "缺测 (_)";
    default: return v.kind || "值";
  }
}

export function solutionStatusLabel(status) {
  switch (String(status || "")) {
    case "unique": return "唯一解";
    case "nsolve": return "数值解(局部近似)";
    case "underdetermined": return "无穷多解(欠定)";
    case "inconsistent": return "无解(矛盾)";
    case "ill_conditioned": return "病态(需谨慎)";
    case "singular": return "奇异/病态";
    case "no_convergence": return "未收敛";
    default: return status ? String(status) : "解结构";
  }
}

export function solutionVarText(v) {
  if (!v || typeof v !== "object") return "";
  const name = String(v.name || "?");
  if (v.state === "free") {
    const base = v.value ? scalarValueText(v.value) : "—";
    return name + " = 自由变量(特解取 " + base + ")";
  }
  if (!v.value) return name + " = —";
  const sym = v.state === "unique" ? " = " : " ≈ ";
  return name + sym + scalarValueText(v.value) + (v.state && v.state !== "unique" && v.state !== "approximate" ? " [" + v.state + "]" : "");
}

export function solutionSummary(r) {
  const vars = Array.isArray(r && r.vars) ? r.vars : [];
  const freeVars = Array.isArray(r && r.freeVars) ? r.freeVars : [];
  const status = String((r && r.status) || "");
  const statusLabel = solutionStatusLabel(status);
  const varTexts = vars.map(solutionVarText);
  let main = varTexts.join("; ");
  if (!main) main = statusLabel;
  let copy = statusLabel + ": " + main;
  if (freeVars.length) copy += "; 自由变量: " + freeVars.join(", ");
  if (typeof r.residual === "number") copy += "; 残差 " + fmtMetric(r.residual);
  if (typeof r.iterations === "number") copy += "; 迭代 " + r.iterations + " 次";
  return {
    status,
    statusLabel,
    vars,
    varTexts,
    freeVars,
    main,
    copy,
    message: String((r && r.message) || ""),
    residual: typeof (r && r.residual) === "number" ? r.residual : null,
    iterations: typeof (r && r.iterations) === "number" ? r.iterations : null,
  };
}

function commonMeasureUnit(items) {
  let unit = null;
  for (const it of items || []) {
    if (it && it.kind === "measure") {
      if (unit === null) unit = String(it.unit || "");
      else if (unit !== String(it.unit || "")) return "";
    }
  }
  return unit === null ? "" : unit;
}

/* 内核 value JSON → 展示摘要。F1/详情/补全/复制共用,不改变数值。 */
export function summarizeResult(r) {
  if (!r || typeof r !== "object") {
    return { valueKind: "unknown", typeLabel: "值", valueText: "", dim: "—", shape: "—", state: "unknown", notes: [] };
  }
  const kind = String(r.kind || "unknown");
  switch (kind) {
    case "int":
      return { valueKind: kind, typeLabel: "整数", valueText: String(r.value), dim: "无量纲", shape: "标量", state: "assigned", notes: ["64 位整数,十进制字符串传输。"] };
    case "real":
      return { valueKind: kind, typeLabel: "实数", valueText: fmtNum(r.value), dim: "无量纲", shape: "标量", state: "assigned", notes: ["双精度浮点实数;显示修约不改底层值。"] };
    case "measure": {
      const unit = String(r.unit || "");
      return {
        valueKind: kind, typeLabel: "测量量", valueText: measureValueText(r),
        dim: dimensionOfUnit(unit), shape: "标量", state: "assigned", unit: unit,
        notes: ["一阶误差传播;原始中心值与带符号误差贡献保留在结果中。"],
      };
    }
    case "bool":
      return { valueKind: kind, typeLabel: "布尔值", valueText: r.value ? "true" : "false", dim: "—", shape: "标量", state: "assigned", notes: [] };
    case "missing":
      return { valueKind: kind, typeLabel: "缺测", valueText: "缺测 (_)", dim: "—", shape: "标量", state: "missing", notes: ["显式缺测 _,保留位置,不等于 0。"] };
    case "sequence": {
      const items = Array.isArray(r.items) ? r.items : [];
      const shapeArr = Array.isArray(r.shape) && r.shape.length ? r.shape : [items.length];
      const shape = shapeArr.join("×");
      const unit = commonMeasureUnit(items);
      const parts = items.slice(0, 6).map(scalarValueText);
      const preview = "{" + parts.join(", ") + (items.length > 6 ? ", …" : "") + "}";
      return {
        valueKind: kind, typeLabel: shapeArr.length > 1 ? "数组" : "数列", valueText: preview,
        dim: unit ? dimensionOfUnit(unit) : "无量纲", shape: shape, state: "assigned", unit: unit,
        notes: ["长度 " + items.length + ";形状 " + shape + (r.cleared ? ";已清空(可撤销)" : "") + ";行键 " + (Array.isArray(r.rowKeys) ? r.rowKeys.length : 0) + " 个。"],
      };
    }
    case "iterator": {
      const items = Array.isArray(r.items) ? r.items : [];
      return {
        valueKind: kind, typeLabel: "迭代器", valueText: r.variable + " in " + r.source + " · " + items.length + " 项",
        dim: "随元素", shape: items.length + " 项", state: "assigned",
        notes: ["迭代变量 " + r.variable + " 只在迭代体内局部绑定,不泄漏、可复用。"],
      };
    }
    case "solution": {
      const s = solutionSummary(r);
      return {
        valueKind: kind, typeLabel: "解结构", valueText: s.copy, dim: "各分量(见每个变量)", shape: r.vars && r.vars.length ? r.vars.length + " 个分量" : "无分量",
        state: "solution", status: s.status, statusLabel: s.statusLabel, solution: s,
        notes: [s.statusLabel].concat(s.message ? [s.message] : []),
      };
    }
    case "table": {
      const rows = Array.isArray(r.rowKeys) ? r.rowKeys.length : 0;
      const cols = Array.isArray(r.columns) ? r.columns.length : 0;
      return {
        valueKind: kind, typeLabel: "表格", valueText: rows + " 行 × " + cols + " 列", dim: "各列(见表格)",
        shape: rows + "×" + cols, state: "assigned",
        notes: ["定义域 " + (r.domain || "?") + ";列键 " + (Array.isArray(r.columns) ? r.columns.map((c) => c.key).join(", ") : "") + "。"],
      };
    }
    case "scatter": {
      const n = Array.isArray(r.points) ? r.points.length : 0;
      return {
        valueKind: kind, typeLabel: "散点图", valueText: n + " 个点" + (r.mode ? "(" + r.mode + ")" : ""),
        dim: "横轴 " + (r.xUnit || "无量纲") + " / 纵轴 " + (r.yUnit || "无量纲"), shape: n + " 点", state: "assigned",
        notes: ["跳过 " + (Number(r.skippedCount) || 0) + " 个点" + (r.skippedReason ? ":" + r.skippedReason : "") + "。"],
      };
    }
    case "formula":
      return { valueKind: kind, typeLabel: "公式", valueText: String(r.signature || ""), dim: "依调用实参", shape: "函数", state: "formula", notes: ["公式定义只保存语法树,调用时展开。"] };
    case "declaration":
      return {
        valueKind: kind, typeLabel: "预声明变量", valueText: "var " + r.name + (r.unit ? " @ " + r.unit : "") + (r.assigned ? " · 已赋值" : " · 未赋值"),
        dim: r.unit ? dimensionOfUnit(r.unit) : "未声明", shape: "标量", state: r.assigned ? "assigned" : "unassigned", unit: r.unit || "",
        notes: ["未赋值不等于零;读取会提示「已声明但尚未赋值」。"],
      };
    default:
      return { valueKind: kind, typeLabel: "值(" + kind + ")", valueText: JSON.stringify(r).slice(0, 120), dim: "—", shape: "—", state: "unknown", notes: [] };
  }
}

/* ================= 定义 / 注释 / 局部作用域扫描 ================= */

function commentBlockAbove(lines, lineIdx0) {
  const out = [];
  let i = lineIdx0 - 1;
  while (i >= 0) {
    const l = lines[i];
    if (l.commentText !== null && l.codeBlank) {
      out.unshift({ text: l.commentText, line: l.index, kind: "leading", start: l.commentStart, end: l.start + l.raw.length });
      i--;
    } else break;
  }
  return out;
}

function inlineCommentOfLine(lines, lineIdx0) {
  const l = lines[lineIdx0];
  if (!l || l.commentText === null || l.commentText === "") return null;
  return { text: l.commentText, line: l.index, kind: "inline", start: l.commentStart, end: l.start + l.raw.length };
}

function bindComments(mask, startLineIdx0, endLineIdx0) {
  const leading = commentBlockAbove(mask.lines, startLineIdx0);
  const inline = inlineCommentOfLine(mask.lines, startLineIdx0);
  const endInline = endLineIdx0 !== startLineIdx0 ? inlineCommentOfLine(mask.lines, endLineIdx0) : null;
  const seen = new Set();
  const comments = [];
  for (const c of [].concat(leading, inline || [], endInline || [])) {
    if (!c) continue;
    const key = c.line + "|" + c.kind;
    if (seen.has(key)) continue;
    seen.add(key);
    comments.push(c);
  }
  const doc = comments.map((c) => c.text).filter((t) => t !== "").join("\n");
  return { comments, doc };
}

function findMatching(text, openIndex) {
  const open = text[openIndex];
  if (open !== "[" && open !== "(" && open !== "{") return -1;
  const closeFor = { "[": "]", "(": ")", "{": "}" };
  const stack = [closeFor[open]];
  for (let i = openIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "[" || ch === "(" || ch === "{") stack.push(closeFor[ch]);
    else if (ch === "]" || ch === ")" || ch === "}") {
      if (stack[stack.length - 1] === ch) stack.pop();
      else return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

function splitTopLevel(masked, start, end) {
  const parts = [];
  let depth = 0;
  let s = start;
  for (let i = start; i < end; i++) {
    const ch = masked[i];
    if (ch === "[" || ch === "(" || ch === "{") depth++;
    else if (ch === "]" || ch === ")" || ch === "}") depth--;
    else if (ch === "," && depth === 0) {
      parts.push({ start: s, end: i, text: masked.slice(s, i) });
      s = i + 1;
    }
  }
  parts.push({ start: s, end, text: masked.slice(s, end) });
  return parts;
}

function trimRange(masked, start, end) {
  let a = start;
  let b = end;
  while (a < b && /\s/.test(masked[a])) a++;
  while (b > a && /\s/.test(masked[b - 1])) b--;
  return { start: a, end: b };
}

function wholeIdentRange(masked, start, end) {
  const t = trimRange(masked, start, end);
  if (t.start >= t.end) return null;
  const id = identAtStart(masked, t.start);
  if (!id || id.end !== t.end) return null;
  return id;
}

function scanTopDef(mask) {
  const masked = mask.masked;
  const first = masked.search(/\S/);
  if (first < 0) return null;
  const rest = masked.slice(first);
  const maskToLine = (offset) => lineIndexAtOffset(mask, offset);
  const makeComments = (startPos, endPos) => {
    const sLine = maskToLine(startPos);
    const eLine = maskToLine(Math.max(startPos, endPos - 1));
    return bindComments(mask, sLine, eLine);
  };

  // var 声明
  let m = /^var[ \t]+/u.exec(rest);
  if (m) {
    const ns = first + m[0].length;
    const id = identAtStart(masked, ns);
    if (id) {
      let k = id.end;
      while (k < masked.length && (masked[k] === " " || masked[k] === "\t")) k++;
      let unitDecl = "";
      let unitStart = -1;
      if (masked[k] === "@") {
        unitStart = k + 1;
        let e = k + 1;
        while (e < masked.length && !/\s/.test(masked[e])) e++;
        unitDecl = masked.slice(k + 1, e).replace(/\s+/g, "");
      }
      const endPos = masked.length;
      const c = makeComments(first, endPos);
      return {
        kind: "declaration", name: id.name, nameStart: id.start, nameEnd: id.end,
        start: first, end: endPos, line: maskToLine(id.start) + 1, endLine: maskToLine(endPos - 1) + 1,
        unitDecl, unitStart, bodyStart: id.end, bodyEnd: endPos,
        comments: c.comments, doc: c.doc, isVar: true,
      };
    }
  }

  // 公式定义 name[params] := body
  m = /^([\p{L}][\p{L}\p{N}_]*)[ \t]*\[([^\]]*)\][ \t]*:=/u.exec(rest);
  if (m) {
    const name = m[1];
    const ns = first;
    const ne = first + name.length;
    const bracket = masked.indexOf("[", ne);
    const closeBracket = masked.indexOf("]", bracket + 1);
    const bodyStart = first + m[0].length;
    const paramsText = m[2];
    const paramBase = bracket + 1;
    const params = [];
    const pre = new RegExp(IDENT_SRC, "gu");
    let pm;
    while ((pm = pre.exec(paramsText)) !== null) {
      const ps = paramBase + pm.index;
      const pe = ps + pm[0].length;
      params.push({ name: pm[0].replace(/_$/, ""), raw: pm[0], start: ps, end: pe, output: false });
    }
    // 输出形参:形参名在体内出现为赋值左侧(param = 非 ==)
    const bodyMasked = masked.slice(bodyStart);
    for (const p of params) {
      const re = new RegExp("(?<![\\p{L}\\p{N}_])" + escapeRe(p.name) + "[ \\t]*=(?!=)", "u");
      if (re.test(bodyMasked)) p.output = true;
    }
    const endPos = masked.length;
    const c = makeComments(first, endPos);
    return {
      kind: "formula", name, nameStart: ns, nameEnd: ne, params,
      start: first, end: endPos, line: maskToLine(ns) + 1, endLine: maskToLine(endPos - 1) + 1,
      bodyStart, bodyEnd: endPos, closeBracket,
      comments: c.comments, doc: c.doc,
    };
  }

  // 表 / 散点环境
  m = /^(table|scatter)[ \t]*\[/iu.exec(rest);
  if (m) {
    const rawName = m[1];
    const name = rawName.toLowerCase();
    const ns = first;
    const ne = first + rawName.length;
    const openBracket = first + m[0].length - 1;
    const close = findMatching(masked, openBracket);
    const closePos = close >= 0 ? close : masked.length;
    const endPos = close >= 0 ? close + 1 : masked.length;
    const c = makeComments(first, endPos);
    return {
      kind: name, name: name, rawName, nameStart: ns, nameEnd: ne,
      start: first, end: endPos, line: maskToLine(ns) + 1, endLine: maskToLine(Math.max(ns, endPos - 1)) + 1,
      openBracket, closeBracket: closePos, contentStart: openBracket + 1, contentEnd: Math.max(openBracket + 1, closePos),
      comments: c.comments, doc: c.doc,
    };
  }

  // 变量赋值 name = expr  (不匹配 ==、:=)
  m = /^([\p{L}][\p{L}\p{N}_]*)[ \t]*=(?!=)/u.exec(rest);
  if (m) {
    const name = m[1];
    const endPos = masked.length;
    const c = makeComments(first, endPos);
    return {
      kind: "variable", name, nameStart: first, nameEnd: first + name.length,
      start: first, end: endPos, line: maskToLine(first) + 1, endLine: maskToLine(endPos - 1) + 1,
      bodyStart: first + m[0].length, bodyEnd: endPos,
      comments: c.comments, doc: c.doc,
    };
  }
  return null;
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function firstNonSpace(masked, start, end) {
  let i = start;
  while (i < end && /\s/.test(masked[i])) i++;
  return i;
}

/* `x in collection` 模式 */
function parseInPattern(masked, start, end) {
  const s = firstNonSpace(masked, start, end);
  const id = identAtStart(masked, s);
  if (!id || id.end > end) return null;
  let k = id.end;
  while (k < end && (masked[k] === " " || masked[k] === "\t")) k++;
  if (masked.slice(k, k + 2) !== "in") return null;
  if (k + 2 < end && isIdentContChar(masked[k + 2])) return null;
  return { name: id.name, nameStart: id.start, nameEnd: id.end, inPos: k };
}

/* solve/nsolve 未知量列表 → [{name, nameStart, nameEnd, initText}] */
function parseUnknownSpec(masked, start, end) {
  const out = [];
  const t = trimRange(masked, start, end);
  if (masked[t.start] === "{") {
    const close = findMatching(masked, t.start);
    const innerStart = t.start + 1;
    const innerEnd = close >= 0 ? close : t.end;
    const parts = splitTopLevel(masked, innerStart, innerEnd);
    for (const part of parts) {
      const p = trimRange(masked, part.start, part.end);
      if (p.start >= p.end) continue;
      if (masked[p.start] === "{") {
        const c2 = findMatching(masked, p.start);
        const i2s = p.start + 1;
        const i2e = c2 >= 0 ? c2 : p.end;
        const ip = splitTopLevel(masked, i2s, i2e);
        if (!ip.length) continue;
        const id = wholeIdentRange(masked, ip[0].start, ip[0].end);
        if (id) out.push({ name: id.name, nameStart: id.start, nameEnd: id.end, initText: ip.slice(1).map((x) => masked.slice(x.start, x.end).trim()).join(", ") });
      } else {
        const id = wholeIdentRange(masked, p.start, p.end);
        if (id) out.push({ name: id.name, nameStart: id.start, nameEnd: id.end, initText: "" });
      }
    }
  } else {
    const id = wholeIdentRange(masked, t.start, t.end);
    if (id) out.push({ name: id.name, nameStart: id.start, nameEnd: id.end, initText: "" });
  }
  return out;
}

function findTopLevelInBinders(masked, start, end) {
  const out = [];
  let depth = 0;
  for (let i = start; i < end; i++) {
    const ch = masked[i];
    if (ch === "[" || ch === "(" || ch === "{") { depth++; continue; }
    if (ch === "]" || ch === ")" || ch === "}") { depth--; continue; }
    if (depth !== 0) continue;
    if (i > start && isIdentContChar(masked[i - 1])) continue;
    if (!isIdentStartChar(ch)) continue;
    const id = identAtStart(masked, i);
    if (!id || id.end > end) continue;
    let k = id.end;
    while (k < end && (masked[k] === " " || masked[k] === "\t")) k++;
    if (masked.slice(k, k + 2) === "in" && !isIdentContChar(masked[k + 2] || "")) {
      out.push({ name: id.name, nameStart: id.start, nameEnd: id.end, inPos: k });
    }
    i = id.end - 1;
  }
  return out;
}

/* 扫描整条源码里的调用 name[...] (masked 已去注释)。 */
function scanCalls(masked) {
  const calls = [];
  const re = new RegExp(IDENT_SRC, "gu");
  let m;
  while ((m = re.exec(masked)) !== null) {
    let k = m.index + m[0].length;
    while (k < masked.length && (masked[k] === " " || masked[k] === "\t")) k++;
    if (masked[k] !== "[") continue;
    const close = findMatching(masked, k);
    calls.push({ name: m[0], lower: m[0].toLowerCase(), nameStart: m.index, nameEnd: m.index + m[0].length, open: k, close: close >= 0 ? close : masked.length, closed: close >= 0 });
  }
  return calls;
}

function arrowLhs(masked, arrowStart) {
  let j = arrowStart - 1;
  while (j >= 0 && (masked[j] === " " || masked[j] === "\t")) j--;
  if (j < 0) return null;
  if (masked[j] === "}") {
    const eq = identAtStart(masked, 0); // noop, keeps parser shape simple
    void eq;
    let depth = 0;
    let open = -1;
    for (let i = j; i >= 0; i--) {
      if (masked[i] === "}") depth++;
      else if (masked[i] === "{") { depth--; if (depth === 0) { open = i; break; } }
    }
    if (open < 0) return null;
    const names = [];
    const re = new RegExp(IDENT_SRC, "gu");
    let m;
    const inner = masked.slice(open + 1, j);
    while ((m = re.exec(inner)) !== null) names.push({ name: m[0], start: open + 1 + m.index, end: open + 1 + m.index + m[0].length });
    return names.length ? { names, start: open } : null;
  }
  if (!isIdentContChar(masked[j])) return null;
  let s = j;
  while (s > 0 && isIdentContChar(masked[s - 1])) s--;
  const id = identAtStart(masked, s);
  if (!id || id.end - 1 !== j) return null;
  return { names: [{ name: id.name, start: id.start, end: id.end }], start: id.start };
}

function arrowBodyEnd(masked, arrowEnd) {
  let depth = 0;
  for (let i = arrowEnd; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === "[" || ch === "(" || ch === "{") depth++;
    else if (ch === "]" || ch === ")" || ch === "}") {
      if (depth === 0) return i;
      depth--;
    } else if (ch === "," && depth === 0) return i;
  }
  return masked.length;
}

function makeScope(masked, name, nameStart, nameEnd, start, end, kind, extra) {
  return Object.assign({ name, nameStart, nameEnd, start, end, kind, priority: 1 }, extra || {});
}

/* 扫描一格的局部作用域。动态迭代器(cell 内引用外部迭代器名)记录在 dynamicSpecs。 */
function scanScopes(mask, topDef) {
  const masked = mask.masked;
  const scopes = [];
  const dynamicSpecs = [];
  const handledIn = new Set();

  if (topDef && topDef.kind === "formula") {
    for (const p of topDef.params) {
      scopes.push(makeScope(masked, p.name, p.start, p.end, p.start, topDef.bodyEnd, "formula-param", {
        output: !!p.output, def: topDef, priority: 2,
      }));
    }
  }

  const calls = scanCalls(masked);
  for (const call of calls) {
    const args = splitTopLevel(masked, call.open + 1, call.close);
    if (call.lower === "each" && args.length >= 2) {
      const body = args[0];
      if (args.length >= 3) {
        const id = wholeIdentRange(masked, args[1].start, args[1].end);
        if (id) {
          scopes.push(makeScope(masked, id.name, id.start, id.end, args[0].start, args[0].end, "each-index", { priority: 2, origin: "each 旧三参数索引" }));
        }
      } else {
        const iter = args[1];
        const pat = parseInPattern(masked, iter.start, iter.end);
        if (pat) {
          handledIn.add(pat.inPos);
          scopes.push(makeScope(masked, pat.name, pat.nameStart, pat.nameEnd, iter.start, iter.end, "each-var", { priority: 2, origin: "each 迭代器" }));
          scopes.push(makeScope(masked, pat.name, pat.nameStart, pat.nameEnd, body.start, body.end, "each-var", { priority: 2, origin: "each 迭代器" }));
        } else {
          const id = wholeIdentRange(masked, iter.start, iter.end);
          if (id) dynamicSpecs.push({ iterName: id.name, fromPos: id.start, start: body.start, end: body.end, kind: "each-iterator", origin: "each 迭代器" });
        }
      }
    } else if ((call.lower === "solve" || call.lower === "nsolve") && args.length >= 2) {
      const spec = args[args.length - 1];
      const unknowns = parseUnknownSpec(masked, spec.start, spec.end);
      for (const u of unknowns) {
        scopes.push(makeScope(masked, u.name, u.nameStart, u.nameEnd, call.open + 1, call.close, "solve-unknown", {
          priority: 2, initText: u.initText, callName: call.lower, callStart: call.open, callEnd: call.close,
        }));
      }
    } else if (call.lower === "table" || call.lower === "scatter") {
      const contentStart = call.open + 1;
      const contentEnd = call.close;
      const kind = call.lower === "table" ? "table-domain" : "scatter-var";
      const binders = findTopLevelInBinders(masked, contentStart, contentEnd);
      for (const b of binders) {
        handledIn.add(b.inPos);
        scopes.push(makeScope(masked, b.name, b.nameStart, b.nameEnd, contentStart, contentEnd, kind, { priority: 2, origin: call.lower === "table" ? "表格定义域" : "散点选集" }));
      }
      if (call.lower === "table") {
        // 首行可为已定义迭代器名(无 `in`)
        const contentLines = mask.lines.filter((l) => l.start >= contentStart && l.end <= contentEnd && !l.codeBlank);
        if (contentLines.length) {
          const l0 = contentLines[0];
          const id = wholeIdentRange(masked, l0.start, l0.end);
          if (id && !masked.slice(id.end, l0.end).includes("in")) {
            dynamicSpecs.push({ iterName: id.name, fromPos: id.start, start: contentStart, end: contentEnd, kind: "table-domain-iterator", origin: "表格域引用的迭代器" });
          }
        }
      } else {
        // scatter 的选集参数可以是已定义迭代器名
        for (let ai = 2; ai < args.length; ai++) {
          const id = wholeIdentRange(masked, args[ai].start, args[ai].end);
          if (id) dynamicSpecs.push({ iterName: id.name, fromPos: id.start, start: contentStart, end: contentEnd, kind: "scatter-iterator", origin: "散点选集迭代器" });
        }
      }
    }
  }

  // 箭头局部变量: x -> body / {u,v,w} -> body
  let from = 0;
  let arrowPos;
  while ((arrowPos = masked.indexOf("->", from)) >= 0) {
    const arrowEnd = arrowPos + 2;
    const lhs = arrowLhs(masked, arrowPos);
    if (lhs) {
      const end = arrowBodyEnd(masked, arrowEnd);
      for (const n of lhs.names) {
        scopes.push(makeScope(masked, n.name, n.start, n.end, lhs.start, end, "arrow-local", { priority: 2, origin: "箭头局部变量" }));
      }
    }
    from = arrowEnd;
  }

  // R4.2 for (变量 in ...) { 语句 }: 循环变量在循环体内局部只读,退出后不可见
  const forHeadRe = /(?<![\p{L}\p{N}_])for[ \t]*\(/gu;
  let fh;
  while ((fh = forHeadRe.exec(masked)) !== null) {
    const openParen = fh.index + fh[0].length - 1;
    const closeParen = findMatching(masked, openParen);
    if (closeParen < 0) continue;
    const header = masked.slice(openParen + 1, closeParen);
    const hm = /^\s*([\p{L}][\p{L}\p{N}_]*)\s+in\b/u.exec(header);
    if (!hm) continue;
    const name = hm[1];
    if (Object.prototype.hasOwnProperty.call(KEYWORD_DOCS, name)) continue;
    let b = closeParen + 1;
    while (b < masked.length && /\s/.test(masked[b])) b++;
    if (masked[b] !== "{") continue;
    const closeBrace = findMatching(masked, b);
    const bodyEnd = closeBrace >= 0 ? closeBrace : masked.length;
    const nameStart = openParen + 1 + hm[0].indexOf(name);
    scopes.push(makeScope(masked, name, nameStart, nameStart + name.length, b + 1, bodyEnd, "iter-local", {
      priority: 2, origin: "for 循环变量:只在循环体内局部绑定且只读,退出后不可见。",
    }));
  }

  // 其余 `x in collection` 迭代表达式(迭代器 RHS / 顶层表达式)
  const inRe = /(?<![\p{L}\p{N}_])([\p{L}][\p{L}\p{N}_]*)[ \t]+in\b/gu;
  let im;
  while ((im = inRe.exec(masked)) !== null) {
    const inPos = im.index + im[0].length - 2;
    if (handledIn.has(inPos)) continue;
    const name = im[1];
    if (Object.prototype.hasOwnProperty.call(KEYWORD_DOCS, name)) continue;
    // 计算所在括号范围的结束位置
    let depth = 0;
    let end = masked.length;
    for (let i = 0; i < im.index; i++) {
      const ch = masked[i];
      if (ch === "[" || ch === "(" || ch === "{") depth++;
      else if (ch === "]" || ch === ")" || ch === "}") depth = Math.max(0, depth - 1);
    }
    depth = 0;
    for (let i = im.index; i < masked.length; i++) {
      const ch = masked[i];
      if (ch === "[" || ch === "(" || ch === "{") depth++;
      else if (ch === "]" || ch === ")" || ch === "}") {
        if (depth === 0) { end = i; break; }
        depth--;
      } else if (ch === "," && depth === 0) { end = i; break; }
    }
    scopes.push(makeScope(masked, name, im.index, im.index + name.length, im.index, end, "iter-local", { priority: 2, origin: "迭代表达式", inPos }));
  }

  return { scopes, dynamicSpecs };
}

/* ================= 表格列模型 ================= */

function tableColumnModels(analysis, result) {
  const { topDef, mask } = analysis;
  if (!topDef || topDef.kind !== "table") return [];
  const contentStart = topDef.contentStart;
  const contentEnd = topDef.contentEnd;
  const contentLines = mask.lines.filter((l) => l.start >= contentStart && l.end <= contentEnd && !l.codeBlank);
  const cols = result && result.kind === "table" && Array.isArray(result.columns) ? result.columns : null;
  const out = [];
  for (let i = 0; i < contentLines.length; i++) {
    const l = contentLines[i];
    const col = cols && cols[i] ? cols[i] : null;
    const leading = commentBlockAbove(mask.lines, l.index - 1);
    const inline = inlineCommentOfLine(mask.lines, l.index - 1);
    const comments = [].concat(leading, inline || []);
    let name = col ? String(col.name || col.source || "") : "";
    let constraint = col ? String(col.constraint || "") : "";
    let source = col ? String(col.source || "") : l.code.trim();
    if (!col) {
      const parts = splitTopLevel(mask.masked, l.start, l.end);
      source = mask.masked.slice(parts[0].start, parts[0].end).trim();
      constraint = parts.length > 1 ? mask.masked.slice(parts[1].start, parts[1].end).trim() : "";
    }
    out.push({
      index: i, isDomain: i === 0, line: l.index, rawLine: l.raw.trim(),
      key: col ? String(col.key || "") : (i === 0 ? "" : "c" + i),
      source, constraint, name: name || source,
      unit: col ? String(col.unit || "") : "",
      comments, doc: comments.map((c) => c.text).filter(Boolean).join("\n"),
    });
  }
  return out;
}

/* ================= 单个 cell 的分析 ================= */

function analyzeCell(cell, cellIndex) {
  const source = String(cell && cell.source != null ? cell.source : "");
  const mask = maskSource(source);
  const topDef = scanTopDef(mask);
  const scopesInfo = scanScopes(mask, topDef);
  const unitReads = scanUnitReads(source, mask);
  return {
    cellId: String(cell && cell.id != null ? cell.id : "c" + cellIndex),
    cellIndex,
    source, mask, topDef,
    scopes: scopesInfo.scopes,
    dynamicSpecs: scopesInfo.dynamicSpecs,
    unitReads,
    tableColumns: [],
  };
}

/* ================= 符号索引 / 作用域 ================= */

function isCellExecuted(cell) {
  if (!cell || typeof cell !== "object") return false;
  if (typeof cell.executed === "boolean") return cell.executed;
  if (!cell.result || cell.stale) return false;
  if (cell._executedSource !== undefined && cell._executedSource !== cell.source) return false;
  return true;
}

function latestDefBefore(index, name, cut) {
  for (let i = index.executedDefs.length - 1; i >= 0; i--) {
    const d = index.executedDefs[i];
    // table/scatter 的顶层定义是「环境/图形定义」,不是可引用的名称绑定;
    // 同名 `table`/`scatter` 在其它位置仍应解析为内置(补全也走内置插入 table[ / scatter[)。
    if (d.kind === "table" || d.kind === "scatter") continue;
    if (d.cellIndex < cut && d.name === name) return d;
  }
  return null;
}

function latestDeclarationBefore(index, name, cut) {
  for (let i = index.executedDefs.length - 1; i >= 0; i--) {
    const d = index.executedDefs[i];
    if (d.cellIndex < cut && d.name === name && d.kind === "declaration") return d;
  }
  return null;
}

function latestExecutedDefAny(index, name) {
  for (let i = index.executedDefs.length - 1; i >= 0; i--) {
    if (index.executedDefs[i].name === name) return index.executedDefs[i];
  }
  return null;
}

function defResult(index, def) {
  const cell = index.cells[def.cellIndex];
  if (!cell || !def.executed) return null;
  if (!cell.result || cell.stale) return null;
  if (cell._executedSource !== undefined && cell._executedSource !== cell.source) return null;
  return cell.result;
}

function defSignature(def, result) {
  if (def.kind === "formula") {
    if (result && result.kind === "formula" && result.signature) return String(result.signature);
    return def.name + "[" + (def.params || []).map((p) => p.name + (p.output ? " ↦输出" : "")).join(", ") + "]";
  }
  if (def.kind === "declaration") return "var " + def.name + (def.unitDecl ? " @" + def.unitDecl : "");
  return def.name;
}

function defLocationText(index, def) {
  return "第 " + (def.cellIndex + 1) + " 行输入 · 源码第 " + def.line + " 行" + (def.col ? "第 " + def.col + " 列" : "");
}

function defLocationFields(index, def) {
  const loc = locationOf(index.analyses[def.cellIndex].mask, def.nameStart);
  return {
    defCellId: index.cells[def.cellIndex].id,
    defCellIndex: def.cellIndex,
    defLine: def.line,
    defCol: loc.col,
    defStart: def.nameStart,
    defEnd: def.nameEnd,
    defLocation: "第 " + (def.cellIndex + 1) + " 行输入" + (def.line > 1 ? " · 源码第 " + def.line + " 行" : "") + " · 第 " + loc.col + " 列",
  };
}

function baseDoc() {
  return {
    ok: true, name: "", kind: "undefined", kindLabel: "—", signature: "", params: null, outputs: null,
    comment: "", comments: [], valueText: "", valueState: "undefined", stateLabel: "",
    typeLabel: "—", valueKind: "", dim: "—", unit: "", shape: "—",
    defLocation: "—", defCellId: "", defCellIndex: -1, defLine: 0, defCol: 0, defStart: -1, defEnd: -1,
    declaration: null, notes: [], ambiguity: null, rewrite: null, solution: null, line: 0, col: 0,
  };
}

function unitAmbiguityForUnitRead(index, analysis, atom, occ, bindingDoc) {
  if (!bindingDoc || !isVariableBindingDoc(bindingDoc)) return null;
  const src = analysis.source;
  const line = locationOf(analysis.mask, atom.start).line;
  const col = locationOf(analysis.mask, atom.start).col;
  if (atom.kind === "explicit") {
    return {
      kind: "unit-explicit",
      variableName: occ.name, unitName: atom.name,
      message: "已用 @" + atom.name + " 显式指定单位「" + (UNIT_BY_NAME.get(atom.name) || {}).label + "」;变量 " + occ.name + " 仍可用 " + occ.name + " 或 2*" + occ.name + " 引用。",
      rewrite: null,
    };
  }
  if (!atom.rewrite) return null;
  const u = UNIT_BY_NAME.get(atom.name) || { label: atom.name };
  const suffix = src.slice(atom.rewrite.end, atom.chainEnd);
  const newExpr = src.slice(atom.numStart, atom.rewrite.start) + atom.rewrite.text + suffix;
  const message = newExpr ? ("`" + src.slice(atom.numStart, atom.chainEnd).replace(/\s+/g, " ").trim() + "` 读作单位「" + u.label + "」(" + atom.name + "),不是变量 " + occ.name + "。显式 @" + atom.name + " 仍表示单位;要引用变量 " + occ.name + " 请写 `" + newExpr + "`。")
    : ("此处按单位「" + u.label + "」读取,不是变量 " + occ.name + "。");
  return {
    kind: "unit-read",
    variableName: occ.name, unitName: atom.name,
    message,
    rewrite: { start: atom.rewrite.start, end: atom.rewrite.end, text: atom.rewrite.text, label: "改写为 " + newExpr, newExpr },
    line, col,
  };
}

function nameReadUnitNote(name) {
  const u = UNIT_BY_NAME.get(name);
  if (!u) return "";
  return "同名单位 " + name + "(" + u.label + "):裸写 `2 " + name + "` 仍读作单位;要引用变量 " + name + " 请显式相乘(如 `2*" + name + "`)或单独写 `" + name + "`。";
}

function isVariableBindingDoc(doc) {
  if (!doc) return false;
  switch (doc.kind) {
    case "variable": case "declaration": case "formula-param": case "each-var": case "each-index":
    case "each-iterator": case "iter-local": case "arrow-local": case "solve-unknown":
    case "table-domain": case "table-domain-iterator": case "scatter-var": case "scatter-iterator":
    case "solution-component":
      return true;
    default:
      return false;
  }
}

function describeTopDef(index, def, opts) {
  opts = opts || {};
  const doc = baseDoc();
  const mask = index.analyses[def.cellIndex].mask;
  const loc = locationOf(mask, def.nameStart);
  const locFields = defLocationFields(index, def);
  Object.assign(doc, locFields, { name: def.name, line: loc.line, col: loc.col, comments: def.comments, comment: def.doc });
  const result = defResult(index, def);
  const executed = !!def.executed;
  const cell = index.cells[def.cellIndex];
  const errs = cell && Array.isArray(cell.errors) ? cell.errors : [];

  if (def.kind === "formula") {
    doc.kind = "formula"; doc.kindLabel = "公式";
    doc.signature = defSignature(def, result);
    doc.params = (def.params || []).map((p) => ({ name: p.name, output: !!p.output }));
    doc.outputs = (def.params || []).filter((p) => p.output).map((p) => p.name);
    doc.typeLabel = "公式"; doc.valueKind = result ? "formula" : ""; doc.valueText = doc.signature;
    doc.valueState = executed ? "formula" : (errs.length ? "error" : "pending");
    doc.stateLabel = executed ? "公式定义(调用时展开)" : (errs.length ? "定义未生效(运行出错)" : "尚未执行");
    doc.dim = "依调用实参"; doc.shape = "函数";
    if (def.params && def.params.length) {
      doc.notes.push("形参: " + def.params.map((p) => p.name + (p.output ? " ↦输出" : "")).join(", "));
      if (doc.outputs.length) doc.notes.push("输出形参 " + doc.outputs.join(", ") + " 在调用时写回调用方变量;输入实参只求值一次。");
    } else {
      doc.notes.push("无参数公式。");
    }
    doc.notes.push("公式在调用点展开;量纲与定义域由核心在调用时检查。");
    return doc;
  }

  if (def.kind === "declaration") {
    doc.kind = "declaration"; doc.kindLabel = "预声明变量";
    doc.signature = "var " + def.name + (def.unitDecl ? " @" + def.unitDecl : "");
    doc.typeLabel = "预声明变量"; doc.dim = def.unitDecl ? dimensionOfUnit(def.unitDecl) : "未声明"; doc.unit = def.unitDecl || "";
    doc.shape = "标量";
    const cur = latestExecutedDefAny(index, def.name);
    const latestDeclared = latestDeclarationBefore(index, def.name, index.prefixEnd + 1);
    const declUnit = (latestDeclared && latestDeclared.unitDecl) || def.unitDecl || "";
    doc.unit = declUnit;
    if (cur && cur.cellIndex !== def.cellIndex && cur.kind !== "declaration") {
      const curDoc = describeTopDef(index, cur, { noDeclaration: true });
      doc.valueState = curDoc.valueState === "pending" || curDoc.valueState === "error" ? "unassigned" : "assigned";
      doc.valueText = doc.valueState === "assigned" ? curDoc.valueText : "未赋值";
      doc.stateLabel = doc.valueState === "assigned" ? "当前作用域已赋值" : "未赋值(已声明)";
      doc.valueKind = curDoc.valueKind;
      doc.typeLabel = curDoc.typeLabel || "预声明变量";
      doc.dim = curDoc.dim || doc.dim;
      doc.shape = curDoc.shape || "标量";
      doc.notes.push("后续赋值见 " + defLocationText(index, cur) + "。");
    } else {
      doc.valueState = executed ? "unassigned" : (errs.length ? "error" : "pending");
      doc.valueText = executed ? "未赋值" : (errs.length ? "未赋值(运行出错)" : "尚未执行");
      doc.stateLabel = executed ? "未赋值(已声明)" : (errs.length ? "声明未生效" : "尚未执行");
      doc.valueKind = executed && result ? "declaration" : "";
      doc.notes.push("未赋值不等于零;可后赋值或作未知量。");
    }
    if (declUnit) doc.notes.push("量纲声明持续约束后续赋值:可换算,不可改变量纲。");
    return doc;
  }

  // variable / table / scatter
  if (def.kind === "table" || def.kind === "scatter") {
    doc.kind = def.kind;
    doc.kindLabel = def.kind === "table" ? "表格定义" : "散点图定义";
    doc.typeLabel = def.kind === "table" ? "表格" : "散点图";
    const bd = Object.prototype.hasOwnProperty.call(BUILTIN_DOCS, def.kind) ? BUILTIN_DOCS[def.kind] : null;
    doc.signature = bd ? bd.signature : (def.kind === "table" ? "table[…]" : "scatter[…]");
    doc.notes.push(bd ? bd.desc : "功能目录暂不可用:无法读取 " + def.kind + " 文档;编辑与计算仍可用。");
    if (bd) {
      doc.aliases = (bd.aliases || []).slice();
      doc.keywords = (bd.keywords || []).slice();
      doc.title = bd.title || "";
      doc.catalogId = bd.catalogId || "";
      doc.catalogKind = bd.catalogKind || "";
      doc.limits = (bd.limits || []).slice();
    }
    const sum = result ? summarizeResult(result) : null;
    doc.valueKind = result ? result.kind : "";
    doc.valueState = executed && result ? "assigned" : (errs.length ? "error" : "pending");
    doc.valueText = sum ? sum.valueText : (errs.length ? "未生成(运行出错)" : "尚未执行");
    doc.stateLabel = executed && result ? "已生成" : (errs.length ? "未生成(运行出错)" : "尚未执行");
    doc.dim = sum ? sum.dim : "—"; doc.shape = sum ? sum.shape : "—";
    if (sum) doc.notes = doc.notes.concat(sum.notes || []);
    return doc;
  }

  doc.kind = "variable"; doc.kindLabel = "变量";
  doc.signature = def.name;
  const decl = opts.noDeclaration ? null : latestDeclarationBefore(index, def.name, def.cellIndex + 1);
  if (decl) {
    const declDoc = describeTopDef(index, decl, {});
    doc.declaration = { cellId: declDoc.defCellId, cellIndex: declDoc.defCellIndex, line: declDoc.defLine, unit: decl.unitDecl || "", defLocation: declDoc.defLocation, comment: declDoc.comment };
    doc.unit = decl.unitDecl || "";
    if (decl.comments && decl.comments.length) {
      // 声明处注释 + 赋值处注释(跨 cell 的 line/kind 可能相同,不能用 line+kind 去重)
      doc.comments = decl.comments.concat(def.comments || []);
      doc.comment = doc.comments.map((c) => c.text).filter((t) => t !== "").join("\n");
    }
    doc.signature = def.name + (decl.unitDecl ? " @" + decl.unitDecl : "");
  }
  if (result) {
    const sum = summarizeResult(result);
    doc.valueKind = sum.valueKind;
    doc.valueText = sum.valueText;
    doc.valueState = "assigned";
    doc.stateLabel = sum.state === "solution" ? (sum.statusLabel || "已求解") : "已赋值";
    doc.typeLabel = sum.typeLabel;
    doc.dim = sum.dim;
    doc.shape = sum.shape;
    doc.unit = sum.unit !== undefined ? sum.unit : doc.unit;
    doc.solution = sum.solution || null;
    doc.notes = doc.notes.concat(sum.notes || []);
    if (decl) doc.notes.push("声明单位约束: " + decl.unitDecl + ";赋值时可换算但不可改变量纲。");
  } else {
    doc.valueKind = "";
    doc.valueState = errs.length ? "error" : "pending";
    doc.stateLabel = errs.length ? "赋值未生效(运行出错)" : "尚未执行";
    doc.valueText = errs.length ? "未赋值(运行出错)" : "尚未执行";
    doc.typeLabel = decl ? "预声明变量" : "变量";
    doc.dim = decl && decl.unitDecl ? dimensionOfUnit(decl.unitDecl) : "—";
    doc.shape = "—";
  }
  if (result && result.kind === "iterator") {
    doc.typeLabel = "迭代器";
    if (result.variable) doc.notes.push("迭代变量 " + result.variable + " 在迭代体内局部绑定,不泄漏。");
  }
  if (decl && decl.doc && def.doc && decl.doc !== def.doc) {
    doc.notes.push("预声明处注释: " + decl.doc.replace(/\n/g, " / "));
  }
  if (UNIT_BY_NAME.has(def.name)) doc.notes.push(nameReadUnitNote(def.name));
  return doc;
}

/* 局部作用域 → doc */
function describeLocal(index, analysis, scope, occ) {
  const doc = baseDoc();
  const mask = analysis.mask;
  const loc = locationOf(mask, scope.nameStart);
  const defLine = loc.line;
  doc.name = scope.name;
  doc.line = loc.line; doc.col = loc.col;
  doc.defCellId = index.cells[analysis.cellIndex].id;
  doc.defCellIndex = analysis.cellIndex;
  doc.defLine = defLine; doc.defCol = loc.col; doc.defStart = scope.nameStart; doc.defEnd = scope.nameEnd;
  doc.defLocation = "第 " + (analysis.cellIndex + 1) + " 行输入 · 源码第 " + defLine + " 行 · 第 " + loc.col + " 列";
  doc.valueState = "local"; doc.shape = "标量";
  doc.dim = "—"; doc.typeLabel = "局部名";

  switch (scope.kind) {
    case "formula-param": {
      doc.kind = "formula-param"; doc.kindLabel = scope.output ? "公式形参(输出)" : "公式形参";
      doc.typeLabel = "公式形参"; doc.signature = scope.def ? scope.def.name + "[" + scope.def.params.map((p) => p.name + (p.output ? " ↦输出" : "")).join(", ") + "]" : scope.name;
      doc.valueState = "local"; doc.valueText = scope.output ? "输出形参(调用时写回调用方变量)" : "调用时绑定实参";
      doc.stateLabel = scope.output ? "输出形参" : "形参(局部)";
      doc.notes.push("仅在公式 " + (scope.def ? scope.def.name : "?") + " 的体内绑定;调用时读取实参,输出形参写回调用方变量。");
      doc.rewrite = null;
      break;
    }
    case "each-var":
    case "each-index":
    case "each-iterator":
    case "iter-local": {
      doc.kind = "iter-local"; doc.kindLabel = "迭代局部变量"; doc.typeLabel = "迭代变量";
      doc.valueText = "迭代时局部绑定"; doc.stateLabel = "局部迭代变量";
      doc.signature = scope.name + " in …";
      doc.notes.push(scope.origin || "迭代变量只在迭代体内局部绑定;不泄漏、不消耗下一次运行。");
      break;
    }
    case "table-domain":
    case "table-domain-iterator": {
      doc.kind = "table-domain"; doc.kindLabel = "表格定义域变量"; doc.typeLabel = "迭代变量";
      doc.valueText = "按表格定义域逐行绑定"; doc.stateLabel = "局部迭代变量";
      doc.signature = scope.name + " in …";
      doc.notes.push(scope.origin || "表格定义域变量:只在 table 环境内局部绑定,优先级高于同名全局变量。");
      if (scope.kind === "table-domain-iterator") doc.notes.push("由已定义迭代器提供,迭代变量只在表格内绑定。");
      break;
    }
    case "scatter-var":
    case "scatter-iterator": {
      doc.kind = "scatter-var"; doc.kindLabel = "散点选集变量"; doc.typeLabel = "迭代变量";
      doc.valueText = "按选集逐行绑定"; doc.stateLabel = "局部迭代变量";
      doc.signature = scope.name + " in …";
      doc.notes.push(scope.origin || "散点选集变量:横纵轴表达式按同一行键成对求值,变量局部绑定。");
      break;
    }
    case "arrow-local": {
      doc.kind = "arrow-local"; doc.kindLabel = "箭头局部变量"; doc.typeLabel = "局部变量";
      doc.valueText = "筛选/映射时局部绑定"; doc.stateLabel = "局部迭代变量";
      doc.signature = scope.name + " -> …";
      doc.notes.push(scope.origin || "箭头 -> 的局部变量;解构 {u,v,w} -> … 也在此局部绑定。");
      break;
    }
    case "solve-unknown": {
      doc.kind = "solve-unknown"; doc.kindLabel = "求解未知量"; doc.typeLabel = "未知量";
      doc.valueText = "由 " + (scope.callName || "solve") + " 求解(局部绑定)"; doc.stateLabel = "求解未知量(局部)";
      doc.signature = "未知量 " + scope.name + (scope.callName === "solve" ? "(线性/多项式)" : "(数值初值)");
      doc.notes.push("求解表达式中的未知量局部绑定,不覆盖外部同名变量。");
      if (scope.initText) doc.notes.push("初值: " + scope.initText + "。");
      // 声明信息(若有 var x @m 预声明)
      const decl = latestDeclarationBefore(index, scope.name, index.prefixEnd + 1);
      if (decl) {
        const declDoc = describeTopDef(index, decl, {});
        doc.declaration = { cellId: declDoc.defCellId, cellIndex: declDoc.defCellIndex, line: declDoc.defLine, unit: decl.unitDecl || "", defLocation: declDoc.defLocation, comment: declDoc.comment };
        if (decl.unitDecl) {
          doc.unit = decl.unitDecl;
          doc.dim = dimensionOfUnit(decl.unitDecl);
          doc.notes.push("沿用预声明 `var " + decl.name + " @" + decl.unitDecl + "` 的量纲约束。");
        }
        if (decl.comments && decl.comments.length) {
          doc.comments = decl.comments.slice();
          doc.comment = decl.comments.map((c) => c.text).filter((t) => t !== "").join("\n");
          doc.notes.push("注释来自预声明 " + declDoc.defLocation + "。");
        }
      } else {
        doc.dim = "未声明(由求解器/方程推断)";
        doc.notes.push("未找到 var 预声明时,量纲由方程推断;证据不足会提示补声明。");
      }
      break;
    }
    default:
      doc.kind = "local"; doc.kindLabel = "局部变量"; doc.typeLabel = "局部变量";
      doc.valueText = "局部绑定"; doc.stateLabel = "局部";
  }
  return doc;
}

/* 名称(不做单位读法判定)解析:局部 → 解分量 → 已执行全局 → 内置/关键字。
 * 用于歧义说明、名字读法、补全说明等。 */
function resolveNameDoc(index, analysis, cell, occ, opts) {
  opts = opts || {};
  const name = occ.name;
  const cellIndex = analysis.cellIndex;
  const cut = Math.min(cellIndex, index.prefixEnd);

  // 1) 局部作用域(含动态迭代器变量)
  let best = null;
  for (const sc of analysis.scopes) {
    if (sc.name !== name) continue;
    if (occ.start < sc.start || occ.start > sc.end) continue;
    if (!best || (sc.end - sc.start) < (best.end - best.start) || ((sc.end - sc.start) === (best.end - best.start) && sc.start > best.start)) best = sc;
  }
  if (best) return describeLocal(index, analysis, best, occ);

  // 2) 解结构分量 s[x] (在全局变量之前;局部名优先)
  const comp = solutionComponentAt(index, analysis, cell, occ, cut);
  if (comp) return comp;

  // 3) 已执行全局定义(定义位置之前的 cell)
  const def = latestDefBefore(index, name, cut);
  if (def) return describeTopDef(index, def, { at: occ.start });

  // 4) 内置名/关键字(内置 ASCII 大小写不敏感;关键字精确)
  const low = name.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(BUILTIN_DOCS, low)) return describeBuiltin(low, occ, analysis);
  if (Object.prototype.hasOwnProperty.call(KEYWORD_DOCS, name)) return describeKeyword(name, occ, analysis);

  // 5) 未定义(若恰是单位名,提示可作单位)
  const d = baseDoc();
  d.name = name; d.line = locationOf(analysis.mask, occ.start).line; d.col = locationOf(analysis.mask, occ.start).col;
  d.kind = "undefined"; d.kindLabel = "未定义名称";
  d.valueState = "undefined"; d.stateLabel = "未定义"; d.typeLabel = "—"; d.dim = "—"; d.shape = "—";
  d.notes.push("当前作用域(已成功执行前缀与局部绑定)中未找到该名称的定义或内置。");
  if (UNIT_BY_NAME.has(name)) d.notes.push("同名单位 " + name + "(" + UNIT_BY_NAME.get(name).label + "):数值后缀 `2 " + name + "` 或 `2 @" + name + "` 可表示单位。");
  return d;
}

function describeBuiltin(low, occ, analysis) {
  const b = BUILTIN_DOCS[low];
  const d = baseDoc();
  const loc = locationOf(analysis.mask, occ.start);
  d.name = b.name; d.kind = "builtin"; d.kindLabel = b.kindLabel;
  d.signature = b.signature; d.signatures = (b.signatures || []).slice();
  d.params = b.params ? b.params.map((p) => ({ name: p })) : null;
  d.paramsInfo = (b.paramsInfo || []).slice();
  d.typeLabel = b.typeLabel; d.valueState = "builtin"; d.stateLabel = b.kindLabel;
  d.valueText = "—"; d.dim = b.name === "pi" || b.name === "e" ? "无量纲" : "见签名"; d.shape = b.name === "pi" || b.name === "e" ? "标量" : "函数";
  d.comment = ""; d.notes = [b.desc];
  d.aliases = (b.aliases || []).slice(); d.keywords = (b.keywords || []).slice();
  d.title = b.title || ""; d.catalogId = b.catalogId || ""; d.catalogKind = b.catalogKind || "";
  d.limits = (b.limits || []).slice(); d.options = (b.options || []).slice();
  d.resultAttributes = (b.resultAttributes || []).slice(); d.related = (b.related || []).slice();
  d.examples = (b.examples || []).slice(); d.insert = b.insert || b.name;
  if (b.shadowable) d.notes.push("内省内置名(ASCII 大小写不敏感);若当前作用域已定义同名变量/公式则优先使用用户绑定,否则调用内置内省。");
  else if (b.name === "pi" || b.name === "e") d.notes.push("内置常量(ASCII 大小写不敏感)。");
  else d.notes.push("内置名(ASCII 大小写不敏感),不能用作变量/形参/公式/迭代名。");
  d.line = loc.line; d.col = loc.col;
  d.defLocation = "内置(非用户定义)";
  return d;
}

function describeKeyword(name, occ, analysis) {
  const k = KEYWORD_DOCS[name];
  const d = baseDoc();
  const loc = locationOf(analysis.mask, occ.start);
  d.name = k.name; d.kind = "keyword"; d.kindLabel = k.kindLabel;
  d.signature = k.signature; d.signatures = (k.signatures || []).slice();
  d.typeLabel = k.typeLabel; d.valueState = "keyword"; d.stateLabel = k.kindLabel;
  d.valueText = "—"; d.dim = name === "true" || name === "false" ? "—" : "—"; d.shape = name === "true" || name === "false" ? "标量" : "—";
  d.notes = [k.desc];
  d.aliases = (k.aliases || []).slice(); d.keywords = (k.keywords || []).slice();
  d.title = k.title || ""; d.catalogId = k.catalogId || ""; d.catalogKind = k.catalogKind || "";
  d.limits = (k.limits || []).slice(); d.related = (k.related || []).slice();
  d.examples = (k.examples || []).slice(); d.insert = k.insert || k.name;
  d.line = loc.line; d.col = loc.col; d.defLocation = "保留字(非用户定义)";
  return d;
}

function describeUnit(name, analysis, atom, bindingDoc) {
  const u = UNIT_BY_NAME.get(name);
  const d = baseDoc();
  const loc = locationOf(analysis.mask, atom.start);
  d.name = name; d.kind = "unit"; d.kindLabel = "单位";
  d.signature = "2 " + name + " / 2 @" + name;
  d.typeLabel = "单位"; d.dim = dimensionOfUnit(name); d.unit = name; d.shape = "标量";
  d.valueState = "unit"; d.stateLabel = "单位"; d.valueText = "单位「" + u.label + "」";
  d.comment = u.desc;
  const uItem = UNIT_ITEM_BY_NAME.get(name);
  if (uItem) {
    d.aliases = (uItem.aliases || []).slice(); d.keywords = (uItem.keywords || []).slice();
    d.title = uItem.title || ""; d.catalogId = uItem.id || ""; d.catalogKind = "unit";
    d.limits = (uItem.limits || []).slice();
  }
  d.notes = ["单位名按大小写精确匹配;只出现在数值后缀或 @ 显式单位位置时读作单位。"];
  if (atom.kind === "explicit") d.notes.push("本处是 @ 显式单位,强制读作单位「" + u.label + "」,不会当作变量。");
  else d.notes.push("本处是数值后缀单位(`2 " + name + "` 形式),按核心规则读作单位「" + u.label + "」。");
  d.line = loc.line; d.col = loc.col; d.defLocation = "单位注册表(非用户定义)";
  const amb = unitAmbiguityForUnitRead(null, analysis, atom, { name }, bindingDoc);
  if (amb) {
    d.ambiguity = amb;
    d.rewrite = amb.rewrite || null;
    d.notes.push(amb.message);
    if (bindingDoc) d.notes.push("同名" + bindingDoc.kindLabel + " " + name + " 位于 " + (bindingDoc.defLocation || "当前作用域") + "。");
  }
  return d;
}

function solutionComponentAt(index, analysis, cell, occ, cut) {
  const masked = analysis.mask.masked;
  // 形如 s[x]: 光标 x 前(可隔空格)是 '[',再往前是接收者标识符
  let j = occ.start - 1;
  while (j >= 0 && (masked[j] === " " || masked[j] === "\t")) j--;
  if (masked[j] !== "[") return null;
  let k = j - 1;
  while (k >= 0 && (masked[k] === " " || masked[k] === "\t")) k--;
  if (k < 0 || !isIdentContChar(masked[k])) return null;
  let s = k;
  while (s > 0 && isIdentContChar(masked[s - 1])) s--;
  const rid = identAtStart(masked, s);
  if (!rid || rid.end - 1 !== k) return null;
  const open = j;
  const close = findMatching(masked, open);
  const inner = trimRange(masked, open + 1, close >= 0 ? close : masked.length);
  // 只处理单参数索引(允许前后空格)
  if (inner.start !== occ.start || inner.end !== occ.end) return null;
  // 解析接收者
  const rOcc = { name: rid.name, start: rid.start, end: rid.end };
  let recv = null;
  // 局部接收者?
  let best = null;
  for (const sc of analysis.scopes) {
    if (sc.name !== rid.name) continue;
    if (rid.start < sc.start || rid.start > sc.end) continue;
    if (!best || (sc.end - sc.start) < (best.end - best.start)) best = sc;
  }
  if (best) {
    if (best.kind !== "formula-param") return null;
    return null;
  }
  const def = latestDefBefore(index, rid.name, cut);
  if (!def || def.kind === "formula" || def.kind === "declaration") return null;
  const result = defResult(index, def);
  if (!result || result.kind !== "solution") return null;
  recv = describeTopDef(index, def, {});
  void rOcc;
  const vars = Array.isArray(result.vars) ? result.vars : [];
  const v = vars.find((x) => x && x.name === occ.name);
  if (!v) return null;
  const d = baseDoc();
  const loc = locationOf(analysis.mask, occ.start);
  const sum = summarizeResult(v.value || {});
  d.name = occ.name; d.kind = "solution-component"; d.kindLabel = "解结构分量";
  d.signature = def.name + "[" + occ.name + "]";
  d.typeLabel = sum.typeLabel || "解分量"; d.valueKind = sum.valueKind;
  d.valueText = solutionVarText(v);
  d.valueState = v.state === "free" ? "free" : "assigned";
  d.stateLabel = v.state === "free" ? "自由变量" : (v.state === "approximate" ? "数值近似(局部解)" : (v.state === "unique" ? "唯一解分量" : String(v.state || "解分量")));
  d.dim = sum.dim; d.shape = "标量"; d.unit = sum.unit || "";
  d.comment = recv.comment; d.comments = recv.comments || [];
  d.defCellId = recv.defCellId; d.defCellIndex = recv.defCellIndex; d.defLine = recv.defLine; d.defCol = recv.defCol;
  d.defStart = recv.defStart; d.defEnd = recv.defEnd;
  d.defLocation = recv.defLocation + "(解结构 " + def.name + " 的定义)";
  d.line = loc.line; d.col = loc.col;
  d.notes.push("由 " + recv.signature + " 求得的解结构分量;状态 " + (v.state || "?") + "。");
  if (recv.comment) d.notes.push("注释来自解结构 " + def.name + " 的定义。");
  return d;
}

/*
 * 位置解析入口(F1 / 悬停优先由页面决定)。opts:
 *   cellId, offset: 光标/悬停所在 cell 与 UTF-16 偏移
 *   forceName: true 时忽略单位读法,按名称解析(用于歧义/同名解释)
 * 返回 doc(含 target/from 信息) 或 null(没有标识符)。
 */
export function resolveAt(index, opts) {
  const cellId = String(opts.cellId || "");
  const ci = index.cells.findIndex((c) => String(c.id) === cellId);
  if (ci < 0) return null;
  const analysis = index.analyses[ci];
  const cell = index.cells[ci];
  const source = analysis.source;
  let occ = opts.occurrence || null;
  if (!occ) {
    const id = identifierAt(source, opts.offset, { endInclusive: opts.endInclusive !== false });
    if (!id) return null;
    occ = id;
  }
  // 形参尾随下划线是标记(x_ → 名称 x);F1 仍应解析到形参 x
  if (occ.name && occ.name.length > 1 && occ.name.endsWith("_")) {
    occ = Object.assign({}, occ, { name: occ.name.slice(0, -1), displayName: occ.name });
  }
  const forceName = !!opts.forceName;
  const cut = Math.min(ci, index.prefixEnd);
  let doc = null;

  // 1) 定义自身的名称:直接给出该定义(即使尚未执行/出错,也显示 pending/error)
  const td = analysis.topDef;
  if (td && td.nameStart === occ.start && td.nameEnd === occ.end) {
    doc = describeTopDef(index, td, {});
  }

  // 2) 单位读法(数值后缀 / @ 显式单位)优先级高于名称读法
  if (!doc && !forceName) {
    const atom = analysis.unitReads.find((a) => a.start <= occ.start && occ.start < a.end && occ.end <= a.end)
      || analysis.unitReads.find((a) => a.start === occ.start && a.end === occ.end);
    if (atom) {
      let bindingDoc = null;
      try { bindingDoc = resolveNameDoc(index, analysis, cell, occ, { forceName: true, forAmbiguity: true }); } catch (e) { bindingDoc = null; }
      if (bindingDoc && !isVariableBindingDoc(bindingDoc)) bindingDoc = null;
      doc = describeUnit(atom.name, analysis, atom, bindingDoc);
    }
  }

  // 3) 名称解析(局部 → 解分量 → 全局 → 内置/关键字 → 未定义)
  if (!doc) {
    doc = resolveNameDoc(index, analysis, cell, occ, {});
    if (doc && doc.kind === "undefined" && UNIT_BY_NAME.has(occ.name)) {
      const u = UNIT_BY_NAME.get(occ.name);
      doc.notes.push("此处按名称读取,当前未定义;若要表示单位" + u.label + ",写 `2 " + occ.name + "` 或 `2 @" + occ.name + "`。");
    }
    // 名称读法且同名单位存在:补一句解释
    if (doc && isVariableBindingDoc(doc) && UNIT_BY_NAME.has(occ.name) && doc.kind !== "unit") {
      const note = nameReadUnitNote(occ.name);
      if (note && !doc.notes.includes(note)) doc.notes.unshift(note);
    }
  }

  if (!doc) return null;
  if (doc.kind === "undefined" && (!doc.name || doc.name !== occ.name)) doc.name = occ.name;
  doc.target = { cellId, start: occ.start, end: occ.end, name: occ.name, source, line: doc.line || locationOf(analysis.mask, occ.start).line, col: doc.col || locationOf(analysis.mask, occ.start).col };
  if (!doc.line || !doc.col) {
    const loc = locationOf(analysis.mask, occ.start);
    doc.line = loc.line; doc.col = loc.col;
  }
  if (doc.kind === "builtin" || doc.kind === "keyword" || doc.kind === "unit" || doc.kind === "undefined") {
    // 这些非用户定义名:def 字段保持空/默认;返回位置供 F1 定位
    doc.defStart = occ.start; doc.defEnd = occ.end;
  }
  return doc;
}

/* ================= 同名单位歧义(预览提示 + 一键改写) ================= */

export function analyzeUnitAmbiguities(index, cellId) {
  const ci = index.cells.findIndex((c) => String(c.id) === String(cellId));
  if (ci < 0) return [];
  const analysis = index.analyses[ci];
  const cell = index.cells[ci];
  const out = [];
  for (const atom of analysis.unitReads) {
    if (!atom.first || atom.kind !== "implicit" || atom.isMeasurement || !atom.rewrite) continue;
    const occ = { name: atom.name, start: atom.start, end: atom.end };
    let bindingDoc = null;
    try { bindingDoc = resolveNameDoc(index, analysis, cell, occ, { forceName: true, forAmbiguity: true }); } catch (e) { bindingDoc = null; }
    if (!bindingDoc || !isVariableBindingDoc(bindingDoc)) continue;
    const amb = unitAmbiguityForUnitRead(index, analysis, atom, occ, bindingDoc);
    if (!amb || !amb.rewrite) continue;
    const loc = locationOf(analysis.mask, atom.start);
    out.push(Object.assign({}, amb, {
      cellId, start: atom.start, end: atom.end, numStart: atom.numStart, numEnd: atom.numEnd,
      chainEnd: atom.chainEnd, line: loc.line, col: loc.col,
      unitLabel: (UNIT_BY_NAME.get(atom.name) || {}).label || atom.name,
      bindingKind: bindingDoc.kind, bindingValue: bindingDoc.valueText || "", bindingState: bindingDoc.valueState || "",
      snippet: analysis.source.slice(atom.numStart, atom.chainEnd).trim(),
    }));
  }
  return out;
}

/* 把歧义单位原子改写为对同名变量的显式引用(如 2 m → 2*m)。返回新源码或 null。 */
export function rewriteAmbiguousUnit(source, ambiguity) {
  const src = String(source == null ? "" : source);
  if (!ambiguity || !ambiguity.rewrite) return null;
  const r = ambiguity.rewrite;
  if (r.start < 0 || r.end > src.length || r.start >= r.end) return null;
  return src.slice(0, r.start) + r.text + src.slice(r.end);
}

/* ================= 作用域内的可见名称(补全用) ================= */

function staticScopesAt(analysis, pos) {
  return analysis.scopes.filter((sc) => pos >= sc.start && pos <= sc.end);
}

/* 当前光标位置可见的局部名(按优先级:内层/更小范围在前) */
function localsAt(index, analysis, pos) {
  const list = staticScopesAt(analysis, pos).slice();
  list.sort((a, b) => (a.end - a.start) - (b.end - b.start) || b.start - a.start || (a.priority || 1) - (b.priority || 1));
  return list;
}

/* 所有已执行前缀里的最新绑定(按名称去重,最近定义的在前)。 */
function activeBindings(index, cut) {
  const seen = new Map();
  for (const d of index.executedDefs) {
    if (d.cellIndex >= cut) continue;
    if (d.kind === "table" || d.kind === "scatter") continue;
    seen.set(d.name, d);
  }
  return seen;
}

function completionItemFromDoc(doc, sourceKind) {
  const item = {
    name: doc.name, insert: doc.name, kind: doc.kind, kindLabel: doc.kindLabel || "",
    sig: doc.signature || "", desc: "", detail: doc, source: sourceKind || doc.kind,
  };
  if (doc.aliases && doc.aliases.length) item.aliases = doc.aliases.slice();
  const parts = [];
  if (doc.kind === "formula") {
    parts.push(doc.signature || doc.name);
    if (doc.comment) parts.push(firstLine(doc.comment));
  } else if (doc.kind === "builtin" || doc.kind === "keyword") {
    parts.push(doc.signature || "");
    parts.push(doc.notes[0] || "");
  } else if (doc.kind === "unit") {
    parts.push("单位「" + (UNIT_BY_NAME.get(doc.name) || {}).label + "」 " + doc.dim);
  } else if (isVariableBindingDoc(doc)) {
    parts.push(doc.typeLabel + (doc.valueText ? " · " + truncateText(doc.valueText, 36) : ""));
    parts.push(doc.stateLabel || "");
    if (doc.comment) parts.push(firstLine(doc.comment));
  } else {
    parts.push(doc.valueText || doc.typeLabel || "");
  }
  item.desc = parts.filter(Boolean).join(" · ");
  item.sig = doc.kind === "formula" ? (doc.signature || "") : (doc.typeLabel || doc.kindLabel || "");
  return item;
}

function firstLine(s) {
  const t = String(s || "").split("\n").find((x) => x.trim() !== "");
  return t ? t.trim() : "";
}

function truncateText(s, n) {
  const str = String(s == null ? "" : s);
  return cpLength(str) <= n ? str : Array.from(str).slice(0, n).join("") + "…";
}

function unitCompletionItem(name, index, analysis, cell, pos) {
  const u = UNIT_BY_NAME.get(name);
  const doc = describeUnit(name, analysis, { name, start: pos, end: pos + name.length, kind: "implicit", rewrite: { start: pos, end: pos + name.length, text: "*" + name } }, null);
  // 同名变量解释(在光标位置按名称解析)
  let bindingDoc = null;
  try {
    const occ = { name, start: pos, end: pos + name.length };
    bindingDoc = resolveNameDoc(index, analysis, cell, occ, { forceName: true, forAmbiguity: true });
  } catch (e) { bindingDoc = null; }
  if (bindingDoc && isVariableBindingDoc(bindingDoc)) {
    doc.notes.push("同名" + bindingDoc.kindLabel + " " + name + " 在当前作用域;用 `@" + name + "` 明确表示单位,引用变量请写 `2*" + name + "` 或 `" + name + "`。");
  }
  const item = completionItemFromDoc(doc, "unit");
  item.desc = "单位「" + u.label + "」 · " + doc.dim + (bindingDoc && isVariableBindingDoc(bindingDoc) ? " · 同名变量 " + name + " 存在:2 " + name + " 仍读作单位" : "");
  item.sig = "单位";
  return item;
}

/* 计算给定位置/前缀的补全上下文。
 * 返回: null | {kind:"params", info:{...}} |
 *       {kind:"items", prefixStart, prefix, items:[{name,insert,kind,sig,desc,detail?}]}
 */
export function completeAt(index, cellId, offset) {
  const ci = index.cells.findIndex((c) => String(c.id) === String(cellId));
  if (ci < 0) return null;
  const cell = index.cells[ci];
  const analysis = index.analyses[ci];
  const mask = analysis.mask;
  const source = analysis.source;
  const masked = mask.masked;
  const pos = Math.max(0, Math.min(source.length, Math.floor(offset)));
  if (pos > 0 && commentAtOffset(mask, pos - 1)) return null;
  if (pos < source.length && commentAtOffset(mask, pos)) return null;

  // ---- 前缀(仅当前不完整标识符) ----
  let p = pos;
  while (p > 0 && isIdentContChar(masked[p - 1])) p--;
  let prefix = masked.slice(p, pos);
  if (prefix && !isIdentStartChar(prefix[0])) return null; // 2a / 1 等不是名称补全
  if (pos < masked.length && isIdentContChar(masked[pos])) return null; // 光标在标识符中间,不替换半个词
  const prefixStart = p;
  const cut = Math.min(ci, index.prefixEnd);
  const loc = locationOf(mask, pos);

  // 找出光标所在的未闭合方括号调用(括号栈)
  const stack = [];
  for (let i = 0; i < pos; i++) {
    const ch = masked[i];
    if (ch === "[" || ch === "(" || ch === "{") stack.push({ ch, pos: i });
    else if (ch === "]" || ch === ")" || ch === "}") {
      const top = stack[stack.length - 1];
      if (top && ((top.ch === "[" && ch === "]") || (top.ch === "(" && ch === ")") || (top.ch === "{" && ch === "}"))) stack.pop();
    }
  }
  const bracket = stack.length ? stack[stack.length - 1] : null;

  // ---- 1) 属性补全 a.len / a.shape / a.clear ----
  if (prefixStart > 0 && masked[prefixStart - 1] === ".") {
    const dot = prefixStart - 1;
    let e = dot - 1;
    while (e >= 0 && (masked[e] === " " || masked[e] === "\t")) e--;
    let receiver = null;
    let baseName = null;
    let nonBare = false;
    if (e >= 0 && isIdentContChar(masked[e])) {
      let s = e;
      while (s > 0 && isIdentContChar(masked[s - 1])) s--;
      const id = identAtStart(masked, s);
      if (id && id.end - 1 === e) {
        receiver = id;
        baseName = id.name;
      }
    } else if (e >= 0 && masked[e] === "]") {
      nonBare = true;
      let depth = 0;
      let open = -1;
      for (let i = e; i >= 0; i--) {
        if (masked[i] === "]") depth++;
        else if (masked[i] === "[") { depth--; if (depth === 0) { open = i; break; } }
      }
      if (open > 0) {
        let k = open - 1;
        while (k >= 0 && (masked[k] === " " || masked[k] === "\t")) k--;
        let s = k;
        while (s > 0 && isIdentContChar(masked[s - 1])) s--;
        const id = identAtStart(masked, s);
        if (id && id.end - 1 === k) { receiver = id; baseName = id.name; }
      }
    }
    let props = null;
    let propKind = "unknown";
    let recDoc = null;
    if (receiver) {
      try { recDoc = resolveNameDoc(index, analysis, cell, { name: receiver.name, start: receiver.start, end: receiver.end }, { forceName: true }); } catch (err) { recDoc = null; }
      const vk = recDoc ? recDoc.valueKind : "";
      if (vk === "sequence") {
        propKind = "array";
        props = catalogAttributeItems(["sequence", "array", "any"], nonBare);
      } else if (vk === "dict") {
        propKind = "dict";
        props = catalogAttributeItems(["dict", "any"], nonBare);
      } else if (vk === "solution") {
        propKind = "solution";
      } else if (vk === "table" || vk === "scatter" || vk === "formula" || vk === "iterator" || vk === "declaration" || vk === "measure" || vk === "int" || vk === "real" || vk === "bool" || vk === "missing") {
        propKind = vk;
      }
    }
    if (!props) {
      if (propKind === "solution") return null; // 解结构:核心无 . 属性;用 s[x] 索引(见方括号补全)
      if (propKind === "table" || propKind === "scatter" || propKind === "formula" || propKind === "iterator") return null;
      // 未解析/未知接收者:给出目录中的数组/字典通用属性(不另维护手写列表)
      props = catalogAttributeItems(["sequence", "array", "dict", "any"], nonBare);
    }
    if (props.length && recDoc && recDoc.shape && propKind === "array") {
      props = props.map((x) => x.name === "len" || x.name === "shape" ? Object.assign({}, x, { desc: x.desc + "(当前形状 " + recDoc.shape + ")" }) : x);
    }
    if (!props.length) return null;
    if (prefix && props.some((x) => x.name === prefix)) return null;
    const items = props.filter((x) => !prefix || x.name.startsWith(prefix));
    if (!items.length) return null;
    return { kind: "items", mode: "property", prefixStart, prefix, items, line: loc.line };
  }

  // ---- 2) 单位补全(显式 @ / 数值后缀 / 单位链操作符后) ----
  const unitCtx = unitContextAt(masked, prefixStart);
  if (unitCtx) {
    if (prefix && UNIT_BY_NAME.has(prefix)) return null; // 已输入完整单位:不弹层、不覆盖
    if (!prefix) {
      const prevCh = unitCtx.lastSignificant || "";
      if (!unitCtx.explicit && prevCh !== "*" && prevCh !== "/") return null; // 数值后仅空格不主动弹层
    }
    const rawUnits = UNIT_NAMES.filter((n) => n.startsWith(prefix));
    if (!rawUnits.length) return null;
    const items = rawUnits.map((n) => unitCompletionItem(n, index, analysis, cell, Math.max(0, prefixStart)));
    return { kind: "items", mode: "unit", prefixStart, prefix, items, line: loc.line };
  }

  // ---- 3) 方括号上下文:公式参数提示 / 解分量 / 数组索引 / 一般名称 ----
  if (bracket && bracket.ch === "[") {
    // 当前实参起始位置(同一方括号层最后一个逗号之后)
    let argStart = bracket.pos + 1;
    {
      let depth = 0;
      for (let i = bracket.pos + 1; i < pos; i++) {
        const ch = masked[i];
        if (ch === "[" || ch === "(" || ch === "{") depth++;
        else if (ch === "]" || ch === ")" || ch === "}") depth--;
        else if (ch === "," && depth === 0) argStart = i + 1;
      }
    }
    const argText = masked.slice(argStart, pos);
    const argEmpty = argText.trim() === "";
    // 被调用者名称(紧邻 [ 之前的标识符)
    let k = bracket.pos - 1;
    while (k >= 0 && (masked[k] === " " || masked[k] === "\t")) k--;
    let callee = null;
    if (k >= 0 && isIdentContChar(masked[k])) {
      let s = k;
      while (s > 0 && isIdentContChar(masked[s - 1])) s--;
      const id = identAtStart(masked, s);
      if (id && id.end - 1 === k) callee = id;
    }
    if (callee) {
      const low = callee.name.toLowerCase();
      // 3a) 公式 / 内置函数参数提示:仅当当前实参为空(或在 [ 之后尚未输入实参)
      const isFormula = index.executedDefs.some((d) => d.name === callee.name && d.kind === "formula" && d.cellIndex < cut);
      const bDoc = Object.prototype.hasOwnProperty.call(BUILTIN_DOCS, low) ? BUILTIN_DOCS[low] : null;
      if (argEmpty && !prefix) {
        if (isFormula) {
          const fdef = latestDefBefore(index, callee.name, cut);
          return { kind: "params", info: { name: callee.name, sig: callee.name + "[" + fdef.params.map((p) => p.name).join(", ") + "]", params: fdef.params.map((p) => p.name), outputs: fdef.params.map((p) => !!p.output), desc: "页面定义的公式" } };
        }
        if (bDoc && bDoc.params && bDoc.params.length) {
          return { kind: "params", info: { name: bDoc.name, sig: bDoc.name + "[" + bDoc.params.join(", ") + "]", params: bDoc.params.slice(), outputs: bDoc.params.map(() => false), desc: bDoc.desc } };
        }
        if (bDoc && (bDoc.name === "table" || bDoc.name === "scatter")) return null;
      }
      // 3b) 解结构分量 s[x]
      let calleeDoc = null;
      try { calleeDoc = resolveNameDoc(index, analysis, cell, { name: callee.name, start: callee.start, end: callee.end }, { forceName: true }); } catch (e2) { calleeDoc = null; }
      if (calleeDoc && calleeDoc.kind === "variable" && calleeDoc.valueKind === "solution" && calleeDoc.solution) {
        const vars = calleeDoc.solution.vars || [];
        if (prefix && vars.some((v) => v.name === prefix)) return null;
        const items = vars.filter((v) => !prefix || String(v.name).startsWith(prefix)).map((v) => ({
          name: String(v.name), insert: String(v.name), kind: "solution-component", kindLabel: "解分量",
          sig: callee.name + "[" + v.name + "]", desc: "解分量 " + solutionVarText(v),
        }));
        if (items.length) return { kind: "items", mode: "index", prefixStart, prefix, items, line: loc.line };
        return null;
      }
      // 3c) 数组索引 / 选集:局部迭代变量、谓词公式、标量全局变量
      if (calleeDoc && calleeDoc.kind === "variable" && calleeDoc.valueKind === "sequence") {
        const items = indexCandidates(index, analysis, cell, pos, prefix, cut);
        if (prefix && items.some((it) => it.name === prefix)) return null;
        const filtered = items.filter((it) => !prefix || it.name.startsWith(prefix));
        if (filtered.length) return { kind: "items", mode: "index", prefixStart, prefix, items: filtered, line: loc.line };
        return null;
      }
      // 3d) 公式实参内有前缀:按一般名称补全(下面继续)
      if (argEmpty && bDoc && (bDoc.name === "table" || bDoc.name === "scatter")) return null;
    }
    if (!prefix) return null; // 其他方括号内不空弹
  }

  // ---- 4) 一般名称补全 ----
  if (!prefix) return null;

  const items = [];
  const seen = new Set();
  const pushItem = (item, dedupeKey) => {
    if (!item || !item.name) return;
    const key = dedupeKey || ("n:" + item.name);
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 4a) 局部名(优先)
  const shadowedBuiltinNames = new Set();
  const locals = localsAt(index, analysis, pos);
  for (const sc of locals) {
    let doc;
    try { doc = describeLocal(index, analysis, sc, { name: sc.name, start: sc.nameStart, end: sc.nameEnd }); } catch (e) { doc = null; }
    if (!doc) continue;
    shadowedBuiltinNames.add(doc.name);
    const it = completionItemFromDoc(doc, "local");
    if (!it.desc) it.desc = doc.kindLabel || "局部名";
    pushItem(it, "l:" + doc.name);
  }

  // 4b) 已执行全局绑定(最新)
  const bindings = activeBindings(index, cut);
  const globals = [];
  for (const [name, def] of bindings) {
    if (seen.has("l:" + name)) continue;
    let doc;
    try { doc = describeTopDef(index, def, {}); } catch (e) { doc = null; }
    if (!doc) continue;
    globals.push(doc);
  }
  globals.sort((a, b) => a.name.localeCompare(b.name));
  for (const doc of globals) {
    shadowedBuiltinNames.add(doc.name);
    if (doc.kind === "formula") {
      if (!doc.name.startsWith(prefix)) continue;
      pushItem(completionItemFromDoc(doc, "formula"), "g:" + doc.name);
    } else {
      if (!doc.name.startsWith(prefix)) continue;
      const it = completionItemFromDoc(doc, "variable");
      if (UNIT_BY_NAME.has(doc.name)) it.desc += (it.desc ? " · " : "") + "同名单位 " + doc.name + ":2 " + doc.name + " 读作单位,引用变量写 2*" + doc.name;
      pushItem(it, "g:" + doc.name);
    }
  }

  // 4c) 内置名(ASCII 大小写不敏感)与关键字(精确);别名搜索来自同一目录
  const lowPrefix = prefix.toLowerCase();
  for (const bname of BUILTIN_NAMES) {
    if (shadowedBuiltinNames.has(bname)) continue;
    const b = BUILTIN_DOCS[bname];
    const matchName = bname.startsWith(lowPrefix);
    const aliases = Array.isArray(b.aliases) ? b.aliases : [];
    const matchAlias = aliases.some((a) => String(a).toLowerCase().startsWith(lowPrefix));
    if (!matchName && !matchAlias) continue;
    if (bname === lowPrefix) continue; // 已输入完整内置名:不弹层
    pushItem({
      name: b.name,
      insert: b.insert !== undefined ? b.insert : (b.func ? b.name + "[" : b.name),
      kind: "builtin", kindLabel: b.kindLabel, title: b.title || "",
      sig: b.params ? b.name + "[" + b.params.join(", ") + "]" : b.name,
      desc: b.desc, aliases: aliases.slice(), catalogId: b.catalogId || "",
      matchedAlias: !matchName && matchAlias,
    }, "b:" + b.name);
  }
  for (const kname of KEYWORD_NAMES) {
    const k = KEYWORD_DOCS[kname];
    const matchName = kname.startsWith(prefix);
    const aliases = Array.isArray(k.aliases) ? k.aliases : [];
    const matchAlias = aliases.some((a) => String(a).toLowerCase().startsWith(lowPrefix));
    if (!matchName && !matchAlias) continue;
    if (kname === prefix) continue;
    pushItem({
      name: k.name,
      insert: k.insert !== undefined ? k.insert : kname,
      kind: "keyword", kindLabel: k.kindLabel, sig: k.signature, desc: k.desc,
      title: k.title || "", aliases: aliases.slice(), catalogId: k.catalogId || "",
      matchedAlias: !matchName && matchAlias,
    }, "k:" + k.name);
  }

  // 若前缀本身是完整名称(局部/全局/内置/关键字),不弹层、不覆盖已输入表达式
  if (seen.has("l:" + prefix) || seen.has("g:" + prefix)) return null;
  if (BUILTIN_NAMES.includes(lowPrefix)) return null;
  if (KEYWORD_NAMES.includes(prefix)) return null;

  if (!items.length) return null;
  return { kind: "items", mode: "name", prefixStart, prefix, items, line: loc.line };
}

/* 方括号内的索引/选集候选(局部优先 → 谓词公式 → 标量全局变量) */
function indexCandidates(index, analysis, cell, pos, prefix, cut) {
  const out = [];
  const seen = new Set();
  for (const sc of localsAt(index, analysis, pos)) {
    if (seen.has(sc.name)) continue;
    let doc;
    try { doc = describeLocal(index, analysis, sc, { name: sc.name, start: sc.nameStart, end: sc.nameEnd }); } catch (e) { doc = null; }
    if (!doc) continue;
    const it = completionItemFromDoc(doc, "local");
    it.kind = "index";
    it.kindLabel = "局部索引/迭代变量";
    it.desc = "局部名 · " + (doc.stateLabel || doc.kindLabel || "") + " · " + doc.name;
    seen.add(sc.name);
    out.push(it);
  }
  const bindings = activeBindings(index, cut);
  const formulas = [];
  const scalars = [];
  for (const [name, def] of bindings) {
    if (seen.has(name)) continue;
    if (def.kind === "formula") {
      let doc; try { doc = describeTopDef(index, def, {}); } catch (e) { doc = null; }
      if (doc) formulas.push(completionItemFromDoc(doc, "formula"));
      continue;
    }
    let doc; try { doc = describeTopDef(index, def, {}); } catch (e) { doc = null; }
    if (!doc) continue;
    if (["int", "real", "measure", "bool"].includes(doc.valueKind)) scalars.push(completionItemFromDoc(doc, "variable"));
  }
  formulas.sort((a, b) => a.name.localeCompare(b.name));
  scalars.sort((a, b) => a.name.localeCompare(b.name));
  for (const it of formulas) {
    if (seen.has(it.name)) continue;
    it.kind = "index";
    it.kindLabel = "筛选谓词";
    it.desc = "谓词/公式 · " + (it.desc || it.sig || "");
    seen.add(it.name); out.push(it);
  }
  for (const it of scalars) {
    if (seen.has(it.name)) continue;
    it.kind = "index";
    it.kindLabel = "索引变量";
    it.desc = "索引/标量 · " + (it.desc || it.sig || "");
    seen.add(it.name); out.push(it);
  }
  return out;
}

/* 单位上下文:返回 {explicit:boolean, lastSignificant} 或 null。
 * prefixStart 是当前不完整前缀起点(可能为空,如 2 @|、2 m/|)。 */
function unitContextAt(masked, prefixStart) {
  const before = masked.slice(0, prefixStart);
  const explicitRe = /@[ \t]*$/;
  if (explicitRe.test(before)) {
    const prev = before.replace(/@[ \t]*$/, "").trimEnd().slice(-1);
    return { explicit: true, lastSignificant: prev };
  }
  // 找同段最近的数值字面量
  const numRe = /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/g;
  let last = null;
  let m;
  while ((m = numRe.exec(before)) !== null) {
    const pre = m.index > 0 ? before[m.index - 1] : "";
    if (pre && isIdentContChar(pre)) continue;
    last = m;
  }
  if (!last) return null;
  let k = last.index + last[0].length;
  let sawSpace = false;
  while (k < prefixStart && (masked[k] === " " || masked[k] === "\t")) { k++; sawSpace = true; }
  if (!sawSpace) return null;
  if (k === prefixStart) {
    return { explicit: false, lastSignificant: before.slice(last.index, last.index + last[0].length).slice(-1), atFirstUnit: true };
  }
  // 解析单位链,直到 prefixStart
  let first = true;
  let lastSignificant = "";
  while (k < prefixStart) {
    const id = identAtStart(masked, k);
    if (!id || !UNIT_BY_NAME.has(id.name)) return null;
    k = id.end;
    lastSignificant = masked[k - 1];
    while (k < prefixStart && (masked[k] === " " || masked[k] === "\t")) k++;
    if (k < prefixStart && masked[k] === "^") {
      k++;
      if (masked[k] === "+" || masked[k] === "-") k++;
      const d0 = k;
      while (k < prefixStart && masked[k] >= "0" && masked[k] <= "9") k++;
      if (k === d0) return null;
      while (k < prefixStart && (masked[k] === " " || masked[k] === "\t")) k++;
    }
    if (k === prefixStart) return { explicit: false, lastSignificant, atFirstUnit: first };
    if (masked[k] === "*" || masked[k] === "/") {
      lastSignificant = masked[k];
      k++;
      while (k < prefixStart && (masked[k] === " " || masked[k] === "\t")) k++;
      if (k === prefixStart) return { explicit: false, lastSignificant, atFirstUnit: first };
      first = false;
      continue;
    }
    return null;
  }
  return null;
}

/* ================= Ctrl+D 当前行详情模型 ================= */

function scanIdentifiersOnLine(line, source) {
  const out = [];
  const re = new RegExp(IDENT_SRC, "gu");
  let m;
  const text = source.slice(line.start, line.end);
  while ((m = re.exec(text)) !== null) {
    out.push({ name: m[0], start: line.start + m.index, end: line.start + m.index + m[0].length });
  }
  return out;
}

function tableColumnForLine(index, ci, lineNo) {
  const a = index.analyses[ci];
  if (!a.topDef || a.topDef.kind !== "table") return null;
  const cell = index.cells[ci];
  const res = cell && cell.result && !cell.stale && cell._executedSource === undefined || (cell && cell.result && cell._executedSource === cell.source) ? cell.result : null;
  const cols = a.tableColumns && a.tableColumns.length ? a.tableColumns : tableColumnModels(a, res && res.kind === "table" ? res : null);
  return cols.find((c) => c.line === lineNo) || null;
}

/* Ctrl+D 面板用:一行的源码/注释/定义与引用符号/表格列信息。 */
export function lineDetailModel(index, cellId, lineNo) {
  const ci = index.cells.findIndex((c) => String(c.id) === String(cellId));
  if (ci < 0) return null;
  const analysis = index.analyses[ci];
  const cell = index.cells[ci];
  const mask = analysis.mask;
  const line = Math.max(1, Math.min(mask.lines.length, Math.floor(Number(lineNo) || 1)));
  const L = mask.lines[line - 1];
  const td = analysis.topDef;
  const symbols = [];
  const seen = new Set();
  const addEntry = (doc, occ, isDefinition) => {
    if (!doc) return;
    const key = [doc.name, doc.kind, doc.valueKind || "", doc.valueState || "", doc.defCellId || "", doc.defLine || 0, isDefinition ? "d" : "r", doc.signature || ""].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    symbols.push({ doc, start: occ.start, end: occ.end, isDefinition: !!isDefinition });
  };
  if (!L.codeBlank) {
    for (const occ of scanIdentifiersOnLine(L, analysis.source)) {
      if (commentAtOffset(mask, occ.start)) continue;
      let doc = null;
      try { doc = resolveAt(index, { cellId, offset: occ.start, occurrence: occ }); } catch (e) { doc = null; }
      if (!doc) continue;
      const isDef = !!td && td.nameStart === occ.start && td.nameEnd === occ.end;
      addEntry(doc, occ, isDef);
    }
    // 表格/散点定义行(如 table[ 开始或 ] 结束)也给出定义文档
    if (td && (td.kind === "table" || td.kind === "scatter") && (td.line === line || td.endLine === line)) {
      try {
        const d = describeTopDef(index, td, {});
        addEntry(d, { start: td.nameStart, end: td.nameEnd }, true);
      } catch (e2) { /* ignore */ }
    }
  }
  const commentsAbove = commentBlockAbove(mask.lines, line - 1);
  const inlineComment = inlineCommentOfLine(mask.lines, line - 1);
  let commentBinding = null;
  if (L.codeBlank && L.commentText !== null) {
    // 找到本行所在的整段连续独立注释,再看它向下紧邻的代码行
    let first = line - 1;
    while (first > 0 && mask.lines[first - 1].codeBlank && mask.lines[first - 1].commentText !== null) first--;
    let li = line; // 从本行之后找注释块结束
    while (li < mask.lines.length && mask.lines[li].codeBlank && mask.lines[li].commentText !== null) li++;
    if (li < mask.lines.length && !mask.lines[li].codeBlank) {
      const nl = mask.lines[li];
      let targetName = "";
      const df = td && td.line === nl.index ? td : null;
      const col = tableColumnForLine(index, ci, nl.index);
      if (df) targetName = df.kind === "formula" ? "公式 " + df.name : (df.kind === "table" || df.kind === "scatter") ? df.kind : "变量 " + df.name;
      else if (col) targetName = (col.isDomain ? "表格定义域 " : "表格列 ") + col.source;
      commentBinding = { line: nl.index, target: targetName, text: nl.raw.trim() };
    }
  }
  const col = tableColumnForLine(index, ci, line);
  return {
    cellId, cellIndex: ci, line, lineCount: mask.lines.length,
    rawLine: L.raw, codeText: L.code.trim(), commentText: L.commentText || "",
    isCommentOnly: L.codeBlank && L.commentText !== null,
    isEmpty: L.raw.trim() === "",
    symbols, commentsAbove, inlineComment, commentBinding,
    tableColumn: col,
    topDefKind: td ? td.kind : "",
  };
}

/* ================= 供页面/测试的辅助导出 ================= */

export const __internals = {
  scanTopDef, scanScopes, tableColumnModels, parseUnknownSpec, findTopLevelInBinders,
  unitContextAt, activeBindings, latestDefBefore, latestExecutedDefAny, defResult,
  isCellExecuted, describeTopDef, resolveNameDoc, isVariableBindingDoc,
  solutionComponentAt, fmtNum, fmtMetric, measureValueText, scalarValueText,
  UNITS, UNIT_BY_NAME,
};

/* ================= buildSymbolIndex ================= */

export function buildSymbolIndex(cells, opts) {
  const list = Array.isArray(cells) ? cells : [];
  const analyses = list.map((c, i) => analyzeCell(c, i));
  let prefixEnd = 0;
  for (let i = 0; i < list.length; i++) {
    if (analyses[i].mask.masked.trim() === "") {
      if (prefixEnd === i) prefixEnd = i + 1;
      continue;
    }
    if (isCellExecuted(list[i])) {
      if (prefixEnd === i) prefixEnd = i + 1;
    } else break;
  }

  const executedDefs = [];
  for (let i = 0; i < analyses.length; i++) {
    const td = analyses[i].topDef;
    if (td) {
      td.cellIndex = i;
      td.cellId = String(list[i] && list[i].id != null ? list[i].id : "c" + i);
      td.executed = i < prefixEnd;
      td.defStart = td.nameStart;
      td.defEnd = td.nameEnd;
    }
  }
  for (let i = 0; i < analyses.length; i++) {
    if (i >= prefixEnd) break;
    const td = analyses[i].topDef;
    if (td) executedDefs.push(td);
  }

  const index = {
    cells: list, analyses, prefixEnd, executedDefs,
    runOk: !!(opts && opts.runOk),
    _date: Date.now(),
  };

  // 动态迭代器变量:如 each[f[n], it] / table 首行 it 的 n
  for (let i = 0; i < analyses.length; i++) {
    const a = analyses[i];
    if (!a.dynamicSpecs.length) continue;
    const cell = list[i];
    const cut = Math.min(i, prefixEnd);
    for (const spec of a.dynamicSpecs) {
      let itDef = latestDefBefore(index, spec.iterName, cut);
      if (!itDef) continue;
      const result = defResult(index, itDef);
      if (!result || result.kind !== "iterator" || !result.variable) continue;
      const vname = String(result.variable);
      a.scopes.push(makeScope(a.mask.masked, vname, spec.fromPos, spec.fromPos + spec.iterName.length, spec.start, spec.end, spec.kind, {
        priority: 3, origin: spec.origin || "迭代器变量", iteratorName: spec.iterName,
      }));
      void cell;
    }
  }

  // 表格列模型(带真实 TableData 时按列对应;否则仍可按源码行展示)
  for (let i = 0; i < analyses.length; i++) {
    const a = analyses[i];
    if (!a.topDef || a.topDef.kind !== "table") continue;
    const cell = list[i];
    let res = null;
    if (cell && cell.result && cell.result.kind === "table" && !cell.stale && (cell._executedSource === undefined || cell._executedSource === cell.source)) res = cell.result;
    a.tableColumns = tableColumnModels(a, res);
  }

  return index;
}
