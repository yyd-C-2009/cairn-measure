/*
 * Cairn Measure R2.1 · 标签与引用纯模块（r2-refs.mjs）
 * =====================================================
 * 负责：标签名/文档字段规范化、ref["名"] token 解析、文字引用绑定（按标签 ID）、
 * 自动编号、重命名/重绑/删除、反向引用（哪些对象引用了我）、组复制 ID 重映射，
 * 以及纯 DOM 渲染 helper（renderRefText / renderRefPreview）。
 *
 * 边界：
 *  - 纯 ES Module。模块顶层不访问 document/window；Node 直接 import 可工作。
 *  - 语义求值、计算依赖（表达式位置的 ref[...]）与循环检测由 MoonBit 内核负责；
 *    本模块只处理「文字引用」、标签元数据、编号、绑定和界面辅助。
 *  - 本模块不重写单元格的 result / errors；只有 renameLabel / rebindRef 会按契约
 *    改写 cells[*].source；bindSource 只写 refBindings（见各函数注释）。
 *  - 所有修改型函数都不修改入参 doc，返回新 doc（结构共享：只复制被改动的容器）；
 *    失败时 doc 原样返回。旧文档没有 labels/captions/refBindings 时按空处理。
 *
 * 关键语义（与 docs/R2.1-CONTRACT.md §2/§8 对齐）：
 *  - 标签名唯一；引用靠 refBindings.labelId 解析。绑定里 labelId 为非空字符串时
 *    严格按 ID 解析：ID 失效即失效（"标签已删除"），绝不按名字回退到新建的同名标签。
 *    labelId 为 null / 没有对应绑定时，才按当前名字查找标签（允许前向文字引用）。
 *  - 删除标签/单元格不清理引用；删除标签后旧绑定保留 stale id，重新绑定用 rebindRef。
 *  - 编号按当前 cells 顺序、每类独立从 1 起；移动行只改编号，标签 ID 不变。
 *
 * 导出总览（详见 devlog/R2.1-D.md）：
 *   名称/规范化  LABEL_KINDS validLabelName normalizeLabels normalizeCaptions
 *                normalizeRefBindings normalizeDocRefs
 *   token/绑定   parseRefTokens reconcileBindings bindCaption bindSource
 *   解析/编号    computeNumbering resolveRefText refStatusFor
 *   查询         labelById labelByName labelsForCell blockTextFor parseBlockKey suggestLabelName
 *   修改         addEditorLabel renameLabel deleteLabel rebindRef
 *   反链/复制    backlinks remapRefsForGroupCopy
 *   渲染         renderRefText refPreviewModel renderRefPreview
 */

export const LABEL_KINDS = ["row", "formula", "result", "table", "chart", "layer"];

const LABEL_KIND_SET = new Set(LABEL_KINDS);
const LABEL_NAME_RE = /^[\u3400-\u9fffA-Za-z0-9_-]+$/u;
const LABEL_NAME_HINT = "标签名只能包含中文、字母、数字、短横线和下划线，且不能为空";
const IDENT_BOUNDARY_RE = /[A-Za-z0-9_$\u3400-\u9fff]/;
const RUNTIME_CELL_KEYS = ["result", "errors", "stale", "_executedSource", "_r2Scatter", "detailsOpen"];

/* ========================= 小工具 ========================= */

function isObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function hasOwn(obj, key) {
  return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
}

/* 写用户可控的 key（labelId/cellId）时避免 __proto__ 之类的原型污染；own 数据属性。 */
function setOwn(obj, key, value) {
  Object.defineProperty(obj, key, { value: value, enumerable: true, writable: true, configurable: true });
}

function copyMap(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const key of Object.keys(raw)) setOwn(out, key, raw[key]);
  return out;
}

function cloneTarget(t) {
  const out = { cellId: t.cellId, kind: t.kind };
  if (t.kind === "layer" || typeof t.layerId === "string") out.layerId = typeof t.layerId === "string" ? t.layerId : "";
  return out;
}

function cloneLabel(l) {
  return { id: l.id, name: l.name, target: cloneTarget(l.target), origin: l.origin };
}

function numGet(numbering, id) {
  if (!numbering || typeof id !== "string") return undefined;
  if (typeof numbering.get === "function" && typeof numbering.has === "function") {
    return numbering.has(id) ? numbering.get(id) : undefined;
  }
  return hasOwn(numbering, id) ? numbering[id] : undefined;
}

function lineNumberAt(text, offset) {
  let line = 1;
  const end = Math.max(0, Math.min(text.length, offset));
  for (let i = 0; i < end; i++) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

/* 非重叠替换，按位置从右到左应用，保证其它文本逐字节保留。 */
function applyReplacements(text, reps) {
  if (!reps || !reps.length) return text;
  const sorted = reps.slice().sort((a, b) => b.start - a.start || b.end - a.end);
  let out = text;
  for (const r of sorted) out = out.slice(0, r.start) + r.text + out.slice(r.end);
  return out;
}

/* ========================= 名称校验 ========================= */

/**
 * 校验/裁剪标签名。
 * @returns {{ok:boolean, reason:string, name:string}} ok 时 name 为 trim 后的名字；
 *   失败时 name 为可用的裁剪结果（空/非法输入为 ""），reason 为中文说明。
 *   允许：CJK U+3400–U+9FFF、ASCII 字母数字、"-"、"_"；不允许空白（两端 trim 除外）、
 *   标点、emoji、代理对/全角字符。至少 1 个字符。
 */
export function validLabelName(name) {
  if (typeof name !== "string") return { ok: false, reason: LABEL_NAME_HINT, name: "" };
  const trimmed = name.trim();
  if (trimmed === "") return { ok: false, reason: "标签名不能为空", name: "" };
  if (!LABEL_NAME_RE.test(trimmed)) return { ok: false, reason: LABEL_NAME_HINT, name: trimmed };
  return { ok: true, reason: "", name: trimmed };
}

/* ========================= 文档字段规范化 ========================= */

/**
 * 规范化 labels：容错读取；非法/无法引用的条目忽略（不抛错）。
 * 返回值每项：{id, name, target:{cellId, kind, layerId?}, origin:"expr"|"editor"}。
 *  - id 非空且唯一；name trim 后非空且唯一（重复时保留先出现者，与 name 查找一致）。
 *    非法字符的名字（如含空格）【保留】，由 computeNumbering 记 "标签名不合法"；
 *    空名（无法被 ref 引用）丢弃。
 *  - target 缺失/字段不全时【保留】，缺的字符串字段补 ""，由 computeNumbering 报失效
 *    （"标签目标缺少 cellId" / "未知的标签对象类型" / "目标行已删除" /
 *    "图层标签缺少 layerId"）。特别地：kind==="layer" 缺 layerId 的标签不被丢弃
 *    （store 也可能保存这种形状）；target.cellId 指向已删除单元格时保留 orphan 标签。
 *  - 字符串 target.layerId 原样保留（无论 kind，便于"保留全部有效 target 字段"）。
 *  - origin: "expr" 保留，其余（缺失/未知/空）一律 "editor" —— 不强制 expr。
 *  - 不校验目标单元格是否存在、类型是否匹配（由 computeNumbering 报失效原因）。
 */
export function normalizeLabels(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  const seenIds = new Set();
  const seenNames = new Set();
  for (const item of raw) {
    if (!isObj(item)) continue;
    if (typeof item.id !== "string" || item.id === "") continue;
    if (seenIds.has(item.id)) continue;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (name === "") continue;
    const t = isObj(item.target) ? item.target : {};
    const target = {
      cellId: typeof t.cellId === "string" ? t.cellId : "",
      kind: typeof t.kind === "string" ? t.kind : "",
    };
    if (typeof t.layerId === "string") target.layerId = t.layerId;
    if (seenNames.has(name)) continue;
    seenIds.add(item.id);
    seenNames.add(name);
    out.push({ id: item.id, name: name, target: target, origin: item.origin === "expr" ? "expr" : "editor" });
  }
  return out;
}

/**
 * 规范化 captions：只保留 {cellId: string} 值；非字符串值/非对象忽略。
 * 保留空字符串 caption（绑定空文本）。不校验 cellId 是否仍存在。
 */
export function normalizeCaptions(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const key of Object.keys(raw)) {
    if (key === "") continue;
    if (typeof raw[key] !== "string") continue;
    setOwn(out, key, raw[key]);
  }
  return out;
}

function normalizeBindingList(raw) {
  const list = [];
  if (!Array.isArray(raw)) return list;
  for (const e of raw) {
    if (!isObj(e)) {
      // 保位：坏条目占位，避免后续 token 的绑定整体错位
      list.push({ name: "", labelId: null });
      continue;
    }
    const name = typeof e.name === "string" ? e.name.trim() : "";
    const labelId = typeof e.labelId === "string" && e.labelId !== "" ? e.labelId : null;
    list.push({ name: name, labelId: labelId });
  }
  return list;
}

/**
 * 规范化 refBindings：{blockKey: [{name, labelId}]}。
 *  - 每个 token 条目固定为 {name:string, labelId:string|null}（labelId 总是存在）。
 *  - name trim；labelId 非空字符串保留，缺失/空/非字符串 → null。
 *  - labelId 可以指向不存在的标签（失效引用是合法状态）。
 *  - 非数组块忽略；数组中的非对象条目变成 {name:"",labelId:null} 占位以保持位置对齐。
 *  - blockKey 任意非空字符串都保留（本模块只生成 caption:<cellId> / src:<cellId>）。
 */
export function normalizeRefBindings(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const key of Object.keys(raw)) {
    if (key === "") continue;
    if (!Array.isArray(raw[key])) continue;
    setOwn(out, key, normalizeBindingList(raw[key]));
  }
  return out;
}

/**
 * 防御性读取 doc 的三个 R2.1 字段，返回规范化副本（不改 doc）。
 * 只返回 {labels, captions, refBindings}；其余文档字段不由本函数处理。
 */
export function normalizeDocRefs(doc) {
  const d = isObj(doc) ? doc : {};
  return {
    labels: normalizeLabels(d.labels),
    captions: normalizeCaptions(d.captions),
    refBindings: normalizeRefBindings(d.refBindings),
  };
}

/* ========================= 查询 ========================= */

/** 按 id 查找标签，返回规范化标签副本或 null。 */
export function labelById(doc, id) {
  if (typeof id !== "string" || id === "") return null;
  const labels = normalizeLabels(isObj(doc) ? doc.labels : null);
  for (const l of labels) if (l.id === id) return cloneLabel(l);
  return null;
}

/**
 * 按名字查找标签（输入 trim 后精确匹配），返回规范化标签副本或 null。
 * 与 token 名字解析一致：即使标签名不合 validLabelName（来自损坏导入），也能按名字找到
 * （该标签在 computeNumbering 中会显示 "标签名不合法"）；空名返回 null。
 */
export function labelByName(doc, name) {
  if (typeof name !== "string") return null;
  const key = name.trim();
  if (key === "") return null;
  const labels = normalizeLabels(isObj(doc) ? doc.labels : null);
  for (const l of labels) if (l.name === key) return cloneLabel(l);
  return null;
}

/** 该单元格上的所有标签（按 labels 顺序），供详情面板展示。 */
export function labelsForCell(doc, cellId) {
  if (typeof cellId !== "string" || cellId === "") return [];
  return normalizeLabels(isObj(doc) ? doc.labels : null)
    .filter((l) => l.target.cellId === cellId)
    .map(cloneLabel);
}

/**
 * 给 base 生成一个当前文档内未占用的合法标签名（用于复制组或重名提示）。
 * 非法字符替换为 "_"；若仍被占用，追加 _2、_3…；不会返回空串。
 */
export function suggestLabelName(doc, base) {
  const labels = normalizeLabels(isObj(doc) ? doc.labels : null);
  const used = new Set(labels.map((l) => l.name));
  const v = validLabelName(base);
  if (v.ok && !used.has(v.name)) return v.name;
  let cleaned = (typeof base === "string" ? base : "").trim().replace(/[^\u3400-\u9fffA-Za-z0-9_-]+/gu, "_");
  cleaned = cleaned.replace(/^_+/, "").replace(/_+$/, "");
  if (cleaned === "") cleaned = "标签";
  if (!used.has(cleaned)) return cleaned;
  for (let n = 2; n < 100000; n++) {
    const cand = cleaned + "_" + n;
    if (!used.has(cand)) return cand;
  }
  return cleaned + "_" + Date.now();
}

/* ========================= ref["名"] token 解析 ========================= */

/**
 * 扫描文本中所有 ref["名"] / ref['名'] / ref[ "名" ] 出现（按出现顺序）。
 *  - 返回 [{index,start,end,name,nameStart,nameEnd,quote,raw}]；start/end/nameStart/nameEnd
 *    都是 JS 字符串（UTF-16）下标，end 指向 "]" 之后；name 为引号内 trim 后的名字，
 *    nameStart/nameEnd 指向 trim 后名字范围（重命名只改这一段，保留引号内空白与引号风格）。
 *  - "ref" 前一个字符若是 ASCII 字母/数字/_/./$ 则不算（避免 myref / xref / ref2 / obj.ref）；
 *    中文紧邻（如「见ref["x"]」）算引用，便于中文正文；ref 与 "[" 之间、括号内允许空白。
 *  - 不解析 ref 与 [ 之间换行；名字内不允许换行/引号。
 *  - 不对 label["…"] 的字符串参数做特殊避让：给定文本里凡是形如 ref["…"] 的出现都算
 *    （包括计算源码里的 ref[...] 与注释里的 ref[...]）。
 */
export function parseRefTokens(text) {
  const src = typeof text === "string" ? text : (text == null ? "" : String(text));
  const out = [];
  const n = src.length;
  let i = 0;
  while (i < n) {
    if (src.charCodeAt(i) !== 114 /* r */ || src.slice(i, i + 3) !== "ref") {
      i += 1;
      continue;
    }
    const prev = i > 0 ? src[i - 1] : "";
    if (prev && /[A-Za-z0-9_.$]/.test(prev)) {
      i += 1;
      continue;
    }
    let j = i + 3;
    while (j < n && (src[j] === " " || src[j] === "\t")) j += 1;
    if (src[j] !== "[") {
      i += 1;
      continue;
    }
    j += 1;
    while (j < n && /\s/.test(src[j])) j += 1;
    const quote = src[j];
    if (quote !== '"' && quote !== "'") {
      i += 1;
      continue;
    }
    j += 1;
    const contentStart = j;
    let k = j;
    while (k < n && src[k] !== quote && src[k] !== "\n" && src[k] !== "\r") k += 1;
    if (k >= n || src[k] !== quote) {
      i += 1;
      continue;
    }
    const contentEnd = k;
    let m = k + 1;
    while (m < n && /\s/.test(src[m])) m += 1;
    if (src[m] !== "]") {
      i += 1;
      continue;
    }
    const end = m + 1;
    let ns = contentStart;
    let ne = contentEnd;
    while (ns < ne && /\s/.test(src[ns])) ns += 1;
    while (ne > ns && /\s/.test(src[ne - 1])) ne -= 1;
    out.push({
      index: out.length,
      start: i,
      end: end,
      name: src.slice(ns, ne),
      nameStart: ns,
      nameEnd: ne,
      quote: quote,
      raw: src.slice(i, end),
    });
    i = end;
  }
  return out;
}

/* ========================= 绑定对齐 ========================= */

/**
 * 文本编辑后重新对齐绑定（纯函数）。返回与 token 一一对应的 [{name,labelId}]。
 * 规则（对每个 token 位置 i）：
 *  1. 旧绑定 i 的 name 与 token.name 相同（或旧 name 为空但带 labelId 的修复场景）且旧
 *     labelId 非空 → 保留旧 labelId（即使它已失效：绝不因同名标签新建而改绑）。
 *  2. 否则（无旧绑定 / 名字变了 / 旧 labelId 为 null）→ 按 name 查找当前标签：
 *     找到 → labelId=标签 id；找不到 → labelId=null（未绑定占位，之后可用 rebindRef）。
 *  3. 旧绑定比 token 多 → 丢弃多余；少 → 新 token 按名字绑定。
 * 注意：旧 labelId 为 null 且同名标签现在存在时，会升级为显式 id（前向引用一旦标签出现
 * 即可解析）；旧的非空失效 id 永远不会被同名新标签接管。
 */
export function reconcileBindings(text, oldBindings, labels) {
  const tokens = parseRefTokens(text);
  const old = normalizeBindingList(oldBindings);
  const normLabels = normalizeLabels(labels);
  const byName = new Map();
  for (const l of normLabels) if (!byName.has(l.name)) byName.set(l.name, l.id);
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const o = old[i];
    let labelId = null;
    if (o && o.labelId && (o.name === tok.name || o.name === "")) {
      labelId = o.labelId; // 保留显式/失效 id —— 绝不被同名新标签接管
    } else {
      const found = byName.get(tok.name);
      labelId = found === undefined ? null : found;
    }
    out.push({ name: tok.name, labelId: labelId });
  }
  return out;
}

function sameBindingList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!a[i] || !b[i]) return false;
    if (a[i].name !== b[i].name || (a[i].labelId || null) !== (b[i].labelId || null)) return false;
  }
  return true;
}

function copyBindingsMap(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const key of Object.keys(raw)) {
    if (!Array.isArray(raw[key])) continue;
    setOwn(out, key, normalizeBindingList(raw[key]));
  }
  return out;
}

/* 所有 refBindings 块里出现过的非空 labelId（含已删除标签的失效 id / 组外 id）。
 * 新标签 id 分配必须避开它们：否则旧引用会因 id 复用而被新标签“静默接管”。 */
function referencedLabelIds(rawRefBindings) {
  const set = new Set();
  const bindings = normalizeRefBindings(rawRefBindings);
  for (const key of Object.keys(bindings)) {
    for (const b of bindings[key]) if (b && typeof b.labelId === "string" && b.labelId !== "") set.add(b.labelId);
  }
  return set;
}

/* ========================= blockKey / 文本定位 ========================= */

/** "caption:<cellId>" | "src:<cellId>" → {kind:"caption"|"src", cellId, blockKey}；否则 null。 */
export function parseBlockKey(blockKey) {
  if (typeof blockKey !== "string") return null;
  const m = /^(caption|src):([\s\S]+)$/.exec(blockKey);
  if (!m) return null;
  return { kind: m[1], cellId: m[2], blockKey: blockKey };
}

/**
 * 读取 blockKey 对应的文本：caption:<id> → doc.captions[id]；src:<id> → doc.cells[].source。
 * 不存在时返回 null（存在但为空串则返回 ""）。
 */
export function blockTextFor(doc, blockKey) {
  const p = parseBlockKey(blockKey);
  if (!p) return null;
  const d = isObj(doc) ? doc : {};
  if (p.kind === "caption") {
    const caps = isObj(d.captions) ? d.captions : {};
    return hasOwn(caps, p.cellId) && typeof caps[p.cellId] === "string" ? caps[p.cellId] : null;
  }
  const cells = Array.isArray(d.cells) ? d.cells : [];
  for (const c of cells) {
    if (isObj(c) && c.id === p.cellId && typeof c.source === "string") return c.source;
  }
  return null;
}

/* ========================= 源文分析（注释/字符串/对象识别） ========================= */

/* 与 r2-interactions.maskSource / 核心 lexer 同规则：一行中第一个 # 到行尾是注释。
 * 返回等长、注释替换为空格的镜像（字符串保持原样，用于找 label["…"] 定义）。 */
function maskComments(source) {
  const s = typeof source === "string" ? source : (source == null ? "" : String(source));
  const lines = s.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].indexOf("#");
    if (h >= 0) lines[i] = lines[i].slice(0, h) + " ".repeat(lines[i].length - h);
  }
  return lines.join("\n");
}

/* 把引号字符串（'…' / "…"，含转义）整体替换为空格；换行保留，长度不变。 */
function maskStrings(code) {
  const s = typeof code === "string" ? code : (code == null ? "" : String(code));
  const out = s.split("");
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch !== "'" && ch !== '"') {
      i += 1;
      continue;
    }
    const q = ch;
    out[i] = " ";
    i += 1;
    while (i < s.length) {
      const c = s[i];
      if (c === "\n") {
        out[i] = "\n";
        i += 1;
        break;
      }
      if (c === "\\" && i + 1 < s.length && s[i + 1] !== "\n") {
        out[i] = " ";
        out[i + 1] = " ";
        i += 2;
        continue;
      }
      out[i] = " ";
      i += 1;
      if (c === q) break;
    }
  }
  return out.join("");
}

/* 该行 offset 是否在 # 注释里（与 maskComments 同规则）。 */
function isInComment(source, offset) {
  const s = typeof source === "string" ? source : "";
  if (offset < 0 || offset > s.length) return false;
  let lineStart = s.lastIndexOf("\n", Math.max(0, offset - 1)) + 1;
  let lineEnd = s.indexOf("\n", offset);
  if (lineEnd < 0) lineEnd = s.length;
  const hash = s.indexOf("#", lineStart);
  return hash >= 0 && hash < lineEnd && offset >= hash;
}

/* 括号深度 0 处是否有 :=（字符串/注释需已屏蔽）。 */
function hasTopLevelColonEq(code) {
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === "[" || c === "{" || c === "(") depth += 1;
    else if (c === "]" || c === "}" || c === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && c === ":" && code[i + 1] === "=") return true;
  }
  return false;
}

/* 若整个表达式是 label["名", <inner>] 包裹，返回 inner（clean 文本，字符串已屏蔽）；否则 null。 */
function unwrapLabelCall(clean) {
  const s = clean;
  const n = s.length;
  let i = 0;
  while (i < n && /\s/.test(s[i])) i += 1;
  if (s.slice(i, i + 5) !== "label") return null;
  if (i > 0 && IDENT_BOUNDARY_RE.test(s[i - 1])) return null;
  i += 5;
  while (i < n && /\s/.test(s[i])) i += 1;
  if (s[i] !== "[") return null;
  const open = i;
  let depth = 0;
  let close = -1;
  for (let j = open; j < n; j++) {
    const c = s[j];
    if (c === "[" || c === "{" || c === "(") depth += 1;
    else if (c === "]" || c === "}" || c === ")") {
      depth -= 1;
      if (depth === 0) {
        if (c !== "]") return null;
        close = j;
        break;
      }
      if (depth < 0) return null;
    }
  }
  if (close < 0) return null;
  for (let j = close + 1; j < n; j++) {
    if (!/[ \t\r\n;]/.test(s[j])) return null;
  }
  let d2 = 0;
  let comma = -1;
  for (let j = open + 1; j < close; j++) {
    const c = s[j];
    if (c === "[" || c === "{" || c === "(") d2 += 1;
    else if (c === "]" || c === "}" || c === ")") d2 -= 1;
    else if (c === "," && d2 === 0) {
      comma = j;
      break;
    }
  }
  if (comma < 0) return null;
  return s.slice(comma + 1, close);
}

/* 源码是否公式定义：顶层 :=，或外层 label["名", …] 包裹的内层顶层 :=（可多层）。 */
function isFormulaSource(source) {
  const clean = maskStrings(maskComments(source));
  let cur = clean;
  for (let depth = 0; depth < 8; depth += 1) {
    if (hasTopLevelColonEq(cur)) return true;
    const inner = unwrapLabelCall(cur);
    if (inner === null) break;
    cur = inner;
  }
  return false;
}

/* 表格/图形关键字（table/scatter/plot/curve 后接 "["）。clean 已屏蔽注释与字符串。 */
function keywordKindOf(clean) {
  const m = /(?<![A-Za-z0-9_$\u3400-\u9fff])(table|scatter|plot|curve)[ \t\r\n]*\[/.exec(clean);
  if (!m) return null;
  return m[1] === "table" ? "table" : "chart";
}

function resultKindChars(k) {
  return k === "scatter" || k === "chart" || k === "plot" || k === "curve";
}

/**
 * 识别一个 cell 是否为表格/图形/公式/有结果。
 * 优先 cell.result.kind：
 *  - table → 表格；scatter/chart/plot/curve 或带非空 chart_kind → 图形；formula → 公式。
 *  - 其它/缺失 → 源码回退：顶层 :=（或 label 包裹内的 :=）→ 公式；否则按首个
 *    table|scatter|plot|curve 关键字 → 表格/图形（label["名", …] 包裹也能识别）。
 * 注释（# 到行尾）与引号内字符串不参与识别。
 */
function classifyCell(cell) {
  const c = isObj(cell) ? cell : null;
  const r = c && isObj(c.result) ? c.result : null;
  const rk = r && typeof r.kind === "string" ? r.kind : "";
  const hasResult = !!r;
  let table = false;
  let chart = false;
  let formula = false;
  if (rk === "table") table = true;
  else if (resultKindChars(rk) || (r && typeof r.chart_kind === "string" && r.chart_kind !== "")) chart = true;
  else if (rk === "formula") formula = true;
  else {
    const src = c && typeof c.source === "string" ? c.source : "";
    if (src !== "") {
      if (isFormulaSource(src)) formula = true;
      else {
        const kk = keywordKindOf(maskStrings(maskComments(src)));
        if (kk === "table") table = true;
        else if (kk === "chart") chart = true;
      }
    }
  }
  return { table: table, chart: chart, formula: formula, hasResult: hasResult, resultKind: rk };
}

/* ========================= 编号 ========================= */

function layerNameFromValue(v) {
  if (typeof v === "string") {
    const t = v.trim();
    return t !== "" ? t : null;
  }
  if (isObj(v)) {
    for (const key of ["name", "label", "title"]) {
      if (typeof v[key] === "string" && v[key].trim() !== "") return v[key].trim();
    }
  }
  return null;
}

function layerNameFromContainer(container, layerId) {
  if (container == null) return null;
  if (container instanceof Map) return layerNameFromValue(container.get(layerId));
  if (Array.isArray(container)) {
    for (const item of container) {
      if (!isObj(item)) continue;
      if (item.id === layerId || item.layerId === layerId) {
        const nm = layerNameFromValue(item);
        if (nm != null) return nm;
      }
    }
    return null;
  }
  if (isObj(container) && hasOwn(container, layerId)) return layerNameFromValue(container[layerId]);
  return null;
}

/*
 * layerNames 入参兼容多种形状（供 page 传当前图表模型 / 覆盖名）：
 *  - function(cellId, layerId) → name
 *  - { [cellId]: { [layerId]: name | {name} } }
 *  - { [cellId]: [{id,name}...] }
 *  - { [cellId + ":" + layerId]: name }（也接受 "/"、"|" 分隔）
 *  - { [layerId]: name }（跨图有重名时仅作兜底，优先按 cellId 作用域查找）
 *  - [{cellId?, id|layerId, name}]（数组；无 cellId 的条目匹配任意图）
 */
function lookupLayerName(cellId, layerId, layerNames) {
  if (layerNames == null) return null;
  if (typeof layerNames === "function") {
    try {
      return layerNameFromValue(layerNames(cellId, layerId));
    } catch (e) {
      return null;
    }
  }
  if (layerNames instanceof Map) {
    if (layerNames.has(cellId)) {
      const nm = layerNameFromContainer(layerNames.get(cellId), layerId);
      if (nm != null) return nm;
    }
    for (const sep of [":", "/", "|"]) {
      const nm = layerNameFromValue(layerNames.get(cellId + sep + layerId));
      if (nm != null) return nm;
    }
    return layerNameFromValue(layerNames.get(layerId));
  }
  if (Array.isArray(layerNames)) {
    for (const item of layerNames) {
      if (!isObj(item)) continue;
      const id = item.id !== undefined ? item.id : item.layerId;
      if (id !== layerId) continue;
      if (item.cellId != null && item.cellId !== cellId && item.chartCellId !== cellId) continue;
      const nm = layerNameFromValue(item);
      if (nm != null) return nm;
    }
    return null;
  }
  if (isObj(layerNames)) {
    if (hasOwn(layerNames, cellId)) {
      const nm = layerNameFromContainer(layerNames[cellId], layerId);
      if (nm != null) return nm;
    }
    for (const sep of [":", "/", "|"]) {
      const k = cellId + sep + layerId;
      if (hasOwn(layerNames, k)) {
        const nm = layerNameFromValue(layerNames[k]);
        if (nm != null) return nm;
      }
    }
    return layerNameFromContainer(layerNames, layerId);
  }
  return null;
}

/*
 * 解析图层显示名。来源优先级：
 *  1. 显式 layerNames 参数（page 传入当前图表模型的 curves / 覆盖名）
 *  2. doc.settings.scatterUI[cellId].layers（name → expr → id）与 layerOverrides（改名）
 *  3. cell.result.curves（核心曲线；name → legend → expr → id）
 * layerOverrides[layerId].removed === true → 视为已删除（即使别处仍列着）。
 * layerOverrides 只存在于核心层（id 以 "<cellId>:" 开头）而结果尚未返回时，若 override
 * 存在且未 removed 也视为图层存在（名字取 override.name，否则 id 兜底），避免重跑期间闪失效。
 * 返回 null 表示图层不存在。
 */
function findLayerName(cellId, layerId, cell, scatterUI, layerNames) {
  if (typeof layerId !== "string" || layerId === "") return null;
  const ui = isObj(scatterUI[cellId]) ? scatterUI[cellId] : {};
  const overrides = isObj(ui.layerOverrides) ? ui.layerOverrides : {};
  const ov = isObj(overrides[layerId]) ? overrides[layerId] : null;
  if (ov && ov.removed === true) return null;
  const fromParam = lookupLayerName(cellId, layerId, layerNames);
  if (fromParam != null) return fromParam;
  const layers = Array.isArray(ui.layers) ? ui.layers : [];
  let uiLayer = null;
  for (const l of layers) {
    if (isObj(l) && l.id === layerId) {
      uiLayer = l;
      break;
    }
  }
  const result = isObj(cell) && isObj(cell.result) ? cell.result : null;
  const curves = result && Array.isArray(result.curves) ? result.curves : [];
  let curve = null;
  for (const c of curves) {
    if (isObj(c) && c.id === layerId) {
      curve = c;
      break;
    }
  }
  const ovName = ov && typeof ov.name === "string" ? ov.name.trim() : "";
  if (ovName !== "") return ovName;
  if (uiLayer) {
    for (const key of ["name", "expr"]) {
      if (typeof uiLayer[key] === "string" && uiLayer[key].trim() !== "") return uiLayer[key].trim();
    }
    return layerId;
  }
  if (curve) {
    for (const key of ["name", "legend", "expr"]) {
      if (typeof curve[key] === "string" && curve[key].trim() !== "") return curve[key].trim();
    }
    return layerId;
  }
  if (ov && layerId.startsWith(cellId + ":")) return layerId;
  return null;
}

/**
 * 计算所有标签的编号/有效性。纯函数；不修改 cells/doc。
 *
 * @param {Array} cells 当前 cells（按文档顺序）；若省略/null 则用 doc.cells。
 * @param {object} doc 文档（读 labels、settings.scatterUI、cells 结果）。
 * @param {object|function} [layerNames] 可选的图层名来源（形状见 devlog）。
 * @returns {Object<string, {valid, kind, number, text, cellId, layerId, reason, labelId, name, layerName?}>}
 *   普通对象（own 属性，以 labelId 为 key）；无效时 valid:false、number:null、text:""、reason 中文。
 *
 * 编号规则（每类独立从 1 起，按当前 cells 顺序）：
 *  - row：行 N，N = 该 cell 在 cells 数组中的 1-based 位置（含空行；重复 id 取首个）。
 *  - table：表 N，N = 第 N 个「表格单元格」。
 *  - chart：图 N，N = 第 N 个「图形单元格」（scatter/plot/curve 都是图）。
 *  - layer：图 <所属图编号> · <图层名>；number 为所属图编号，无独立号。
 *  - formula：公式 N，N = 第 N 个公式定义/公式结果行（源码顶层 := / label 包裹 := 或
 *    result.kind==="formula" 都算；出错的公式行仍占号）。
 *  - result：结果 N，N = 第 N 个有 result 的单元格（cell.result 为对象即算，含 stale）。
 * 失效原因：标签名不合法 / 未知的标签对象类型 / 标签目标缺少 cellId / 图层标签缺少 layerId /
 *   目标行已删除 / 目标尚未求值 / 目标不再是表格 / 目标不再是图形 / 目标不再是公式 / 图层已删除。
 *   target 字段不全的标签（normalizeLabels 保留）也在这里给出可读失效原因，不抛错。
 */
export function computeNumbering(cells, doc, layerNames) {
  const d = isObj(doc) ? doc : {};
  const cellArr = Array.isArray(cells) ? cells : (Array.isArray(d.cells) ? d.cells : []);
  const labels = normalizeLabels(d.labels);
  const settings = isObj(d.settings) ? d.settings : {};
  const scatterUI = isObj(settings.scatterUI) ? settings.scatterUI : {};
  const out = {};

  let tableN = 0;
  let chartN = 0;
  let formulaN = 0;
  let resultN = 0;
  const infoById = new Map();
  for (let i = 0; i < cellArr.length; i++) {
    const cell = cellArr[i];
    const cls = classifyCell(cell);
    if (cls.table) tableN += 1;
    if (cls.chart) chartN += 1;
    if (cls.formula) formulaN += 1;
    if (cls.hasResult) resultN += 1;
    const id = isObj(cell) && typeof cell.id === "string" && cell.id !== "" ? cell.id : null;
    if (id !== null && !infoById.has(id)) {
      infoById.set(id, {
        id: id,
        index: i + 1,
        cell: cell,
        cls: cls,
        tableNumber: cls.table ? tableN : null,
        chartNumber: cls.chart ? chartN : null,
        formulaNumber: cls.formula ? formulaN : null,
        resultNumber: cls.hasResult ? resultN : null,
      });
    }
  }

  for (const label of labels) {
    const t = label.target;
    const entry = {
      valid: false,
      kind: t.kind,
      number: null,
      text: "",
      cellId: t.cellId,
      layerId: t.kind === "layer" ? (typeof t.layerId === "string" ? t.layerId : "") : "",
      reason: "",
      labelId: label.id,
      name: label.name,
    };
    if (!validLabelName(label.name).ok) {
      entry.reason = "标签名不合法";
      setOwn(out, label.id, entry);
      continue;
    }
    if (!LABEL_KIND_SET.has(t.kind)) {
      entry.reason = "未知的标签对象类型";
      setOwn(out, label.id, entry);
      continue;
    }
    if (typeof t.cellId !== "string" || t.cellId === "") {
      entry.reason = "标签目标缺少 cellId";
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "layer" && (typeof t.layerId !== "string" || t.layerId === "")) {
      entry.reason = "图层标签缺少 layerId";
      setOwn(out, label.id, entry);
      continue;
    }
    const info = infoById.get(t.cellId) || null;
    if (!info) {
      entry.reason = "目标行已删除";
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "row") {
      entry.valid = true;
      entry.number = info.index;
      entry.text = "行 " + info.index;
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "result") {
      if (info.cls.hasResult) {
        entry.valid = true;
        entry.number = info.resultNumber;
        entry.text = "结果 " + info.resultNumber;
      } else {
        entry.reason = "目标尚未求值";
      }
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "formula") {
      if (info.cls.formula) {
        entry.valid = true;
        entry.number = info.formulaNumber;
        entry.text = "公式 " + info.formulaNumber;
      } else {
        entry.reason = info.cls.hasResult ? "目标不再是公式" : "目标尚未求值";
      }
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "table") {
      if (info.cls.table) {
        entry.valid = true;
        entry.number = info.tableNumber;
        entry.text = "表 " + info.tableNumber;
      } else {
        entry.reason = info.cls.hasResult ? "目标不再是表格" : "目标尚未求值";
      }
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "chart") {
      if (info.cls.chart) {
        entry.valid = true;
        entry.number = info.chartNumber;
        entry.text = "图 " + info.chartNumber;
      } else {
        entry.reason = info.cls.hasResult ? "目标不再是图形" : "目标尚未求值";
      }
      setOwn(out, label.id, entry);
      continue;
    }
    if (t.kind === "layer") {
      if (!info.cls.chart) {
        entry.reason = info.cls.hasResult ? "目标不再是图形" : "目标尚未求值";
        setOwn(out, label.id, entry);
        continue;
      }
      const layerName = findLayerName(t.cellId, t.layerId, info.cell, scatterUI, layerNames);
      if (layerName == null) {
        // 核心层 id 形如 "<cellId>:plot:<n>" / "<cellId>:curve:<n>"：run 之前 result.curves 还没有，
        // 若也没有 override/layerNames 提供它，应提示“目标尚未求值”而不是“图层已删除”。
        const coreLike = typeof t.layerId === "string" && t.layerId.startsWith(t.cellId + ":");
        entry.reason = coreLike && !info.cls.hasResult ? "目标尚未求值" : "图层已删除";
      } else {
        entry.valid = true;
        entry.number = info.chartNumber;
        entry.layerName = layerName;
        entry.text = "图 " + info.chartNumber + " · " + layerName;
      }
      setOwn(out, label.id, entry);
      continue;
    }
    entry.reason = "未知的标签对象类型";
    setOwn(out, label.id, entry);
  }
  return out;
}

/* ========================= 单 token 解析 ========================= */

function invalidDisplay(name) {
  return "失效引用:" + (name ? name : "?");
}

/**
 * 解析一个引用块里的全部 token 状态（供渲染 / 导出 / 悬停 / 重绑入口）。
 *
 * @param {object} doc
 * @param {string} blockKey "caption:<cellId>" 或 "src:<cellId>"（其它 key 也可，仅用于查绑定）
 * @param {string} [text] 文本；省略/null 时按 blockKey 从 doc 读取
 * @param {object} [opts] {numbering?, labels?, layerNames?}
 * @returns {Array} 每个 token：{index,start,end,name,nameStart,nameEnd,quote,raw,text,labelId,ok,
 *   display,kind,targetKind,number,cellId,layerId,labelName,labelOrigin,reason,bindingMode,blockKey}
 *
 * 绑定语义：先用 reconcileBindings(text, storedBindings, labels) 与当前文本对齐（名字改动
 * 才按名重绑；同名保留旧 id，包括失效 id）。然后：
 *  - 生效 labelId 非空 → 严格按该 id 找标签；找不到 → ok:false、"标签已删除"（不回退按名）。
 *  - labelId 为 null（未绑定）→ 无效 "未绑定标签"。
 *  - 标签存在 → 用 computeNumbering 的条目判定；无效原因沿用编号原因。
 * display：有效为编号文本（表 1 / 图 1 / 图 1 · 拟合 / 行 3 / 公式 1 / 结果 2），
 * 无效为 "失效引用:<名字>"。state.name 是 token 文本里的名字；state.labelName 是绑定标签
 * 的当前名字（一般相等）；bindingMode 为 "id"（显式绑定）/ "name"（按名解析）/
 * "stale"（绑定 id 失效）/ "none"（未绑定）。state.text 是 token 原文（ref["…"]）。
 */
export function resolveRefText(doc, blockKey, text, opts) {
  const o = isObj(opts) ? opts : {};
  const d = isObj(doc) ? doc : {};
  const refs = normalizeDocRefs(d);
  const labels = o.labels != null ? normalizeLabels(o.labels) : refs.labels;
  const key = typeof blockKey === "string" ? blockKey : "";
  const src = typeof text === "string" ? text : (blockTextFor(d, key) || "");
  const tokens = parseRefTokens(src);
  const stored = normalizeBindingList(refs.refBindings[key]);
  const bindings = reconcileBindings(src, stored, labels);
  const byId = new Map();
  for (const l of labels) byId.set(l.id, l);

  const numberingDoc = o.labels != null ? Object.assign({}, d, { labels: labels }) : d;
  let numbering = o.numbering && (isObj(o.numbering) || o.numbering instanceof Map) ? o.numbering : null;
  let computed = null;
  const getEntry = (id) => {
    if (numbering) {
      const e = numGet(numbering, id);
      if (e !== undefined) return e;
    }
    if (!computed) {
      const cells = Array.isArray(d.cells) ? d.cells : [];
      computed = computeNumbering(cells, numberingDoc, o.layerNames);
    }
    return numGet(computed, id);
  };

  const states = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const b = bindings[i];
    const storedB = stored[i] || null;
    const state = {
      index: i,
      start: tok.start,
      end: tok.end,
      name: tok.name,
      nameStart: tok.nameStart,
      nameEnd: tok.nameEnd,
      quote: tok.quote,
      raw: tok.raw,
      text: src.slice(tok.start, tok.end),
      blockKey: key,
      labelId: b ? b.labelId : null,
      ok: false,
      display: "",
      kind: null,
      targetKind: null,
      number: null,
      cellId: null,
      layerId: "",
      labelName: "",
      labelOrigin: "",
      reason: "",
      bindingMode: "none",
    };
    const labelId = b ? b.labelId : null;
    if (!labelId) {
      state.reason = "未绑定标签";
      state.display = invalidDisplay(tok.name);
      states.push(state);
      continue;
    }
    const label = byId.get(labelId);
    if (!label) {
      state.bindingMode = "stale";
      state.reason = "标签已删除";
      state.display = invalidDisplay(tok.name);
      states.push(state);
      continue;
    }
    const explicit = !!(storedB && storedB.labelId === labelId);
    state.bindingMode = explicit ? "id" : "name";
    state.labelName = label.name;
    state.labelOrigin = label.origin;
    state.kind = label.target.kind;
    state.targetKind = label.target.kind;
    state.cellId = label.target.cellId;
    state.layerId = label.target.kind === "layer" ? (label.target.layerId || "") : "";
    const entry = getEntry(label.id);
    if (entry && entry.valid) {
      state.ok = true;
      state.display = typeof entry.text === "string" ? entry.text : "";
      state.number = entry.number == null ? null : entry.number;
      state.cellId = entry.cellId || state.cellId;
      state.layerId = entry.layerId || state.layerId;
      state.reason = "";
    } else {
      state.ok = false;
      state.display = invalidDisplay(tok.name);
      state.reason = entry && entry.reason ? entry.reason : "目标无效";
    }
    states.push(state);
  }
  return states;
}

/**
 * 单个 token 的状态（供重绑入口/悬停）。blockKey 非法或块不存在/index 越界 → null。
 * opts 同 resolveRefText；opts.text 可覆盖文档里尚未保存的文本。
 */
export function refStatusFor(doc, blockKey, index, opts) {
  const o = isObj(opts) ? opts : {};
  const text = typeof o.text === "string" ? o.text : blockTextFor(doc, blockKey);
  if (text == null) return null;
  const states = resolveRefText(doc, blockKey, text, o);
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= states.length) return null;
  return states[i];
}

/* ========================= 绑定写入（纯函数） ========================= */

/**
 * 写入图注/表注：设置 doc.captions[cellId]=text 与 refBindings["caption:<cellId>"]。
 * 纯函数；返回 {ok, doc, cellId, blockKey, text, tokens, bindings, changed}。
 * 与旧绑定按 reconcileBindings 对齐（同名同位保留旧 labelId，含失效 id；改名按名重绑）。
 * 不要求 caption 的 cellId 当前存在于 doc.cells（允许先写注后建行/已删行保留）。
 * 失败（cellId 空/text 非字符串）：{ok:false, doc, error, errorCode}。
 */
export function bindCaption(doc, cellId, text) {
  const fail = (error, errorCode) => ({
    ok: false,
    doc: doc,
    error: error,
    errorCode: errorCode || "invalid_argument",
    cellId: typeof cellId === "string" ? cellId : "",
    blockKey: "",
    text: typeof text === "string" ? text : "",
    tokens: [],
    bindings: [],
    changed: false,
  });
  if (typeof cellId !== "string" || cellId === "") return fail("cellId 必须是非空字符串");
  if (typeof text !== "string") return fail("caption 必须是字符串");
  const d = isObj(doc) ? doc : {};
  const refs = normalizeDocRefs(d);
  const blockKey = "caption:" + cellId;
  const oldBindings = refs.refBindings[blockKey] || [];
  const oldText = hasOwn(refs.captions, cellId) ? refs.captions[cellId] : null;
  const tokens = parseRefTokens(text);
  const bindings = reconcileBindings(text, oldBindings, refs.labels);
  const changed = oldText !== text || !sameBindingList(oldBindings, bindings);
  const captions = copyMap(refs.captions);
  setOwn(captions, cellId, text);
  const refBindings = copyBindingsMap(refs.refBindings);
  setOwn(refBindings, blockKey, bindings);
  const nextDoc = Object.assign({}, d, { captions: captions, refBindings: refBindings });
  return { ok: true, doc: nextDoc, cellId: cellId, blockKey: blockKey, text: text, tokens: tokens, bindings: bindings, changed: changed };
}

/**
 * 写入源码块的引用绑定：refBindings["src:<cellId>"]，文本为传入的源码。
 * 纯函数；返回 {ok, doc, cellId, blockKey, text, tokens, bindings, changed, textChanged}。
 * 注意：本函数【不】修改 doc.cells[*].source（按契约只写 refBindings）；请在已更新
 * source 的 doc 上调用，或自行把 text 写回 cells。旧绑定按 reconcileBindings 对齐。
 */
export function bindSource(doc, cellId, text) {
  const fail = (error, errorCode) => ({
    ok: false,
    doc: doc,
    error: error,
    errorCode: errorCode || "invalid_argument",
    cellId: typeof cellId === "string" ? cellId : "",
    blockKey: "",
    text: typeof text === "string" ? text : "",
    tokens: [],
    bindings: [],
    changed: false,
    textChanged: false,
  });
  if (typeof cellId !== "string" || cellId === "") return fail("cellId 必须是非空字符串");
  if (typeof text !== "string") return fail("源码必须是字符串");
  const d = isObj(doc) ? doc : {};
  const refs = normalizeDocRefs(d);
  const blockKey = "src:" + cellId;
  const oldBindings = refs.refBindings[blockKey] || [];
  const oldText = blockTextFor(d, blockKey);
  const tokens = parseRefTokens(text);
  const bindings = reconcileBindings(text, oldBindings, refs.labels);
  const refBindings = copyBindingsMap(refs.refBindings);
  setOwn(refBindings, blockKey, bindings);
  const nextDoc = Object.assign({}, d, { refBindings: refBindings });
  return {
    ok: true,
    doc: nextDoc,
    cellId: cellId,
    blockKey: blockKey,
    text: text,
    tokens: tokens,
    bindings: bindings,
    changed: !sameBindingList(oldBindings, bindings),
    textChanged: oldText !== text,
  };
}

/* ========================= 标签增删改 ========================= */

function normalizeTargetInput(target) {
  if (!isObj(target)) return { ok: false, error: "标签目标必须是对象 {cellId, kind}" };
  if (typeof target.cellId !== "string" || target.cellId === "") return { ok: false, error: "标签目标缺少 cellId" };
  const kind = target.kind;
  if (!LABEL_KIND_SET.has(kind)) return { ok: false, error: "未知的标签对象类型: " + String(kind) };
  const out = { cellId: target.cellId, kind: kind };
  if (kind === "layer") {
    if (typeof target.layerId !== "string" || target.layerId === "") return { ok: false, error: "图层标签必须提供 layerId" };
    out.layerId = target.layerId;
  }
  return { ok: true, target: out };
}

function sameTarget(a, b) {
  if (!isObj(a) || !isObj(b)) return false;
  if (a.cellId !== b.cellId || a.kind !== b.kind) return false;
  if (a.kind === "layer") return (a.layerId || "") === (b.layerId || "");
  return true;
}

/**
 * 添加编辑器标签（origin:"editor"）。纯函数。
 * @param {object} doc
 * @param {string} name 新标签名（trim；重复名检查先于目标检查）
 * @param {{cellId:string, kind:string, layerId?:string}} target
 * @returns 成功 {ok:true, doc, label, changed:true}；
 *   失败 {ok:false, doc, error, errorCode, existing?, sameTarget?}：
 *   - 重名 → errorCode:"duplicate_name"、existing（已有标签）、sameTarget（是否同一对象）；
 *   - 非法名 → "invalid_name"；目标形状非法/layer 缺 layerId → "invalid_target"；
 *   - 目标单元格不在 doc.cells → "target_missing"（"目标行已删除"）。
 * 不校验目标类型是否当前匹配（由 computeNumbering 显示失效原因）；不修改 captions/refBindings。
 * 新 id 分配（ID 稳定删除语义的关键）：取 `lbl_<n>`，n 严格大于「现有 labels id、所有
 * refBindings 块中出现过的 labelId（含已删除标签的失效 id）」里 `lbl_<数字>` 的最大值，
 * 并保证不与其中任何 id 冲突。删除标签后旧引用仍保留失效 labelId → 绝不复用该 id，
 * 否则旧引用会被新建同名标签静默接管。已有同名但 target 相同也返回 ok:false。
 */
export function addEditorLabel(doc, name, target) {
  const d = isObj(doc) ? doc : {};
  const labels = normalizeLabels(d.labels);
  const v = validLabelName(name);
  if (!v.ok) return { ok: false, doc: doc, error: v.reason, errorCode: "invalid_name" };
  const existing = labels.find((l) => l.name === v.name) || null;
  if (existing) {
    return {
      ok: false,
      doc: doc,
      error: "已存在同名标签「" + v.name + "」",
      errorCode: "duplicate_name",
      existing: cloneLabel(existing),
      sameTarget: sameTarget(existing.target, target),
    };
  }
  const t = normalizeTargetInput(target);
  if (!t.ok) return { ok: false, doc: doc, error: t.error, errorCode: "invalid_target" };
  const cells = Array.isArray(d.cells) ? d.cells : [];
  const exists = cells.some((c) => isObj(c) && c.id === t.target.cellId);
  if (!exists) return { ok: false, doc: doc, error: "目标行已删除", errorCode: "target_missing" };
  /* 预留：现有标签 id + 所有 refBindings 里仍被引用的 labelId（包括已删除标签的失效 id，
   * 以及组外/历史 id）。新 id 单调递增，永不复用仍被引用的 id —— 这是“删除后新建同名标签
   * 不得静默接管旧引用”的最后一道保险（即使旧 label 条目已不存在）。 */
  const used = new Set(labels.map((l) => l.id));
  for (const id of referencedLabelIds(d.refBindings)) used.add(id);
  let maxN = 0;
  for (const id of used) {
    const m = /^lbl_(\d+)$/.exec(id);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxN) maxN = n;
    }
  }
  let nextN = maxN + 1;
  let id = "lbl_" + nextN;
  while (used.has(id)) {
    nextN += 1;
    id = "lbl_" + nextN;
  }
  const label = { id: id, name: v.name, target: t.target, origin: "editor" };
  const nextLabels = labels.map(cloneLabel).concat([cloneLabel(label)]);
  const nextDoc = Object.assign({}, d, { labels: nextLabels });
  return { ok: true, doc: nextDoc, label: cloneLabel(label), changed: true };
}

/* 在源码里找 label["名", …] 定义（忽略 # 注释）。返回 [{start,end,name,nameStart,nameEnd,quote}]。 */
function findLabelDefs(source) {
  const s = maskComments(source);
  const re = /(?<![A-Za-z0-9_$\u3400-\u9fff])label[ \t\r\n]*\[[ \t\r\n]*(["'])([^"'\r\n]*)\1[ \t\r\n]*,/g;
  const out = [];
  let m;
  while ((m = re.exec(s))) {
    const full = m[0];
    const qIdx = full.indexOf(m[1]);
    const nameStart = m.index + qIdx + 1;
    const nameEnd = nameStart + m[2].length;
    out.push({
      start: m.index,
      end: m.index + full.length,
      name: m[2],
      nameStart: nameStart,
      nameEnd: nameEnd,
      quote: m[1],
    });
  }
  return out;
}

/**
 * 重命名标签（按 id）。纯函数，不修改入参。
 *  - 更新 labels[id].name；拒绝非法名/与其它标签重名（同名标签自身 → ok:true、changed:false）。
 *  - 重写所有绑定块（captions[*] 与 cells[*].source）中「生效绑定 labelId === id」的
 *    ref token 名字段为 newName（保留引号风格、括号内空白、其余文本逐字节不变）。
 *    绑定按 reconcileBindings 与当前文本对齐后再判断（按名解析的引用也会跟随改名）。
 *    普通正文里的旧名字、其它标签的引用、失效绑定到别的标签的引用都不会改。
 *  - 若目标单元格源码含匹配 label["旧名", …] 定义（origin==="expr" 或存在该定义），重写
 *    该定义首个字符串为 newName（只改目标单元格；只改第一个匹配定义）。不新增/删除标签定义。
 *  - refBindings 中命中 token 的 name 同步为 newName。
 * @returns 成功 {ok:true, doc, label, changed, changedBlocks, changedSources, changedCaptions,
 *   definitionChanged, definitionCellId, oldName, newName}；
 *   失败 {ok:false, doc, error, errorCode, existing?}（doc 为入参）。
 *   changedBlocks 为 blockKey 数组（caption:<id> / src:<id>，先 captions 后 sources）；
 *   changedSources 为源码变化的 cellId 数组；changedCaptions 为 caption 变化的 cellId 数组。
 */
export function renameLabel(doc, labelId, newName) {
  const d = isObj(doc) ? doc : {};
  const fail = (error, errorCode, extra) => Object.assign(
    {
      ok: false,
      doc: doc,
      error: error,
      errorCode: errorCode,
      changed: false,
      changedBlocks: [],
      changedSources: [],
      changedCaptions: [],
      definitionChanged: false,
      definitionCellId: null,
    },
    extra || {}
  );
  const labels = normalizeLabels(d.labels);
  const idx = labels.findIndex((l) => l.id === labelId);
  if (idx < 0) return fail("标签不存在", "not_found");
  const label = labels[idx];
  const v = validLabelName(newName);
  if (!v.ok) return fail(v.reason, "invalid_name");
  const nextName = v.name;
  const oldName = label.name;
  if (nextName === oldName) {
    return {
      ok: true,
      doc: doc,
      label: cloneLabel(label),
      changed: false,
      changedBlocks: [],
      changedSources: [],
      changedCaptions: [],
      definitionChanged: false,
      definitionCellId: null,
      oldName: oldName,
      newName: nextName,
    };
  }
  const dup = labels.find((l) => l.id !== labelId && l.name === nextName);
  if (dup) return fail("已存在同名标签「" + nextName + "」", "duplicate_name", { existing: cloneLabel(dup) });

  const refs = normalizeDocRefs({ captions: d.captions, labels: labels, refBindings: d.refBindings });
  const nextLabels = labels.map((l) => (l.id === labelId
    ? { id: l.id, name: nextName, target: cloneTarget(l.target), origin: l.origin }
    : cloneLabel(l)));
  const nextCaptions = copyMap(refs.captions);
  const nextBindings = copyBindingsMap(refs.refBindings);
  const changedBlocks = [];
  const changedSources = [];
  const changedCaptions = [];
  let definitionChanged = false;
  let definitionCellId = null;

  /* 图注/表注：只改绑定到该标签的 token 名字段 */
  for (const cellId of Object.keys(refs.captions)) {
    const text = refs.captions[cellId];
    const blockKey = "caption:" + cellId;
    const oldB = refs.refBindings[blockKey] || [];
    const tokens = parseRefTokens(text);
    const eff = reconcileBindings(text, oldB, labels);
    const hits = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (eff[i] && eff[i].labelId === labelId) hits.push(i);
    }
    if (!hits.length) continue;
    const reps = hits.map((i) => ({ start: tokens[i].nameStart, end: tokens[i].nameEnd, text: nextName }));
    const newText = applyReplacements(text, reps);
    const newB = eff.map((b) => ({ name: b.name, labelId: b.labelId }));
    for (const i of hits) newB[i] = { name: nextName, labelId: labelId };
    setOwn(nextCaptions, cellId, newText);
    setOwn(nextBindings, blockKey, newB);
    changedCaptions.push(cellId);
    changedBlocks.push(blockKey);
  }

  /* 源码：改写绑定到该标签的 token（含注释里的文字引用与代码里的计算引用）+ 标签定义 */
  const cellsArr = Array.isArray(d.cells) ? d.cells : [];
  let nextCells = cellsArr;
  for (let ci = 0; ci < cellsArr.length; ci += 1) {
    const cell = cellsArr[ci];
    if (!isObj(cell) || typeof cell.source !== "string" || typeof cell.id !== "string" || cell.id === "") continue;
    const cellId = cell.id;
    const blockKey = "src:" + cellId;
    const text = cell.source;
    const oldB = refs.refBindings[blockKey] || [];
    const tokens = parseRefTokens(text);
    const eff = reconcileBindings(text, oldB, labels);
    const hits = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (eff[i] && eff[i].labelId === labelId) hits.push(i);
    }
    let matchDef = null;
    if (cellId === label.target.cellId) {
      const defs = findLabelDefs(text);
      for (const dd of defs) {
        if (dd.name === oldName) {
          matchDef = dd;
          break;
        }
      }
    }
    if (!hits.length && !matchDef) continue;
    const reps = hits.map((i) => ({ start: tokens[i].nameStart, end: tokens[i].nameEnd, text: nextName }));
    if (matchDef) reps.push({ start: matchDef.nameStart, end: matchDef.nameEnd, text: nextName });
    const newText = applyReplacements(text, reps);
    if (hits.length) {
      const newB = eff.map((b) => ({ name: b.name, labelId: b.labelId }));
      for (const i of hits) newB[i] = { name: nextName, labelId: labelId };
      setOwn(nextBindings, blockKey, newB);
    }
    if (nextCells === cellsArr) nextCells = cellsArr.slice();
    nextCells[ci] = Object.assign({}, cell, { source: newText });
    changedSources.push(cellId);
    changedBlocks.push(blockKey);
    if (matchDef) {
      definitionChanged = true;
      definitionCellId = cellId;
    }
  }

  const nextDoc = Object.assign({}, d, {
    labels: nextLabels.map(cloneLabel),
    captions: nextCaptions,
    refBindings: nextBindings,
  });
  if (nextCells !== cellsArr) nextDoc.cells = nextCells;
  const newLabel = nextLabels.find((l) => l.id === labelId);
  return {
    ok: true,
    doc: nextDoc,
    label: newLabel ? cloneLabel(newLabel) : null,
    changed: true,
    changedBlocks: changedBlocks,
    changedSources: changedSources,
    changedCaptions: changedCaptions,
    definitionChanged: definitionChanged,
    definitionCellId: definitionCellId,
    oldName: oldName,
    newName: nextName,
  };
}

/**
 * 删除标签条目（只改 labels）。纯函数。
 * captions / refBindings / cells 原样保留：旧引用保留失效的 labelId → 解析为
 * "标签已删除"；之后新建同名标签不会接管这些引用（id 不同）。用 rebindRef 重新绑定。
 * @returns {ok:true, doc, label, removed:true, changed:true}；
 *          未找到 {ok:false, doc, error:"标签不存在", errorCode:"not_found", removed:false}。
 */
export function deleteLabel(doc, labelId) {
  const d = isObj(doc) ? doc : {};
  const labels = normalizeLabels(d.labels);
  const idx = labels.findIndex((l) => l.id === labelId);
  if (idx < 0) {
    return { ok: false, doc: doc, error: "标签不存在", errorCode: "not_found", removed: false, changed: false };
  }
  const removed = labels[idx];
  const nextLabels = labels.slice(0, idx).concat(labels.slice(idx + 1)).map(cloneLabel);
  const nextDoc = Object.assign({}, d, { labels: nextLabels });
  return { ok: true, doc: nextDoc, label: cloneLabel(removed), removed: true, changed: true };
}

/* ========================= 重新绑定 ========================= */

/**
 * 把某引用块的第 tokenIndex 个 token 重新绑定到 labelId，并改写该 token 名字为标签当前名。
 * 纯函数。blockKey 为 caption:<cellId> 或 src:<cellId>；tokenIndex 为 0-based。
 *  - 同时更新 doc.refBindings[blockKey] 与对应文本（captions[cellId] 或 cells[].source）。
 *  - 目标标签当前名的名字段替换 token 的 nameStart..nameEnd；引号风格、空白、其它文本不变。
 *  - 其它 token 的绑定先按 reconcileBindings 对齐后保留（不会改它们）。
 *  - labelId 为非空字符串时必须是现有标签 id，否则 ok:false（不会绑到不存在的标签）。
 *  - labelId 为 null/""：清除该 token 的绑定（text 不变，name 保留）；此后解析按名字回退。
 * @returns 成功 {ok:true, doc, blockKey, cellId, tokenIndex, labelId, name, text, tokens, bindings, changed}；
 *          失败 {ok:false, doc, error, errorCode}。
 */
export function rebindRef(doc, blockKey, tokenIndex, labelId) {
  const d = isObj(doc) ? doc : {};
  const fail = (error, errorCode) => ({
    ok: false,
    doc: doc,
    error: error,
    errorCode: errorCode || "invalid_argument",
    blockKey: typeof blockKey === "string" ? blockKey : "",
    cellId: "",
    tokenIndex: tokenIndex,
  });
  const parsed = parseBlockKey(blockKey);
  if (!parsed) return fail("无效的引用块: " + String(blockKey));
  const text = blockTextFor(d, blockKey);
  if (text == null) return fail("引用块不存在（缺少图注或源码）", "block_missing");
  const refs = normalizeDocRefs(d);
  const tokens = parseRefTokens(text);
  const i = Number(tokenIndex);
  if (!Number.isInteger(i) || i < 0 || i >= tokens.length) return fail("引用序号超出范围", "bad_index");
  const eff = reconcileBindings(text, refs.refBindings[blockKey] || [], refs.labels);
  let targetLabel = null;
  const targetId = labelId == null || labelId === "" ? null : labelId;
  if (targetId !== null) {
    if (typeof targetId !== "string") return fail("labelId 必须是字符串或 null", "invalid_label_id");
    targetLabel = refs.labels.find((l) => l.id === targetId) || null;
    if (!targetLabel) return fail("标签已删除", "label_missing");
  }
  const tok = tokens[i];
  const nextName = targetLabel ? targetLabel.name : tok.name;
  let newText = text;
  if (nextName !== tok.name) newText = text.slice(0, tok.nameStart) + nextName + text.slice(tok.nameEnd);
  const newBindings = eff.map((b) => ({ name: b.name, labelId: b.labelId }));
  newBindings[i] = { name: nextName, labelId: targetLabel ? targetLabel.id : null };

  const nextBindingsAll = copyBindingsMap(refs.refBindings);
  setOwn(nextBindingsAll, blockKey, newBindings);
  let nextDoc;
  if (parsed.kind === "caption") {
    const captions = copyMap(refs.captions);
    setOwn(captions, parsed.cellId, newText);
    nextDoc = Object.assign({}, d, { captions: captions, refBindings: nextBindingsAll });
  } else {
    const cells = Array.isArray(d.cells) ? d.cells : [];
    let ci = -1;
    for (let k = 0; k < cells.length; k += 1) {
      if (isObj(cells[k]) && cells[k].id === parsed.cellId) {
        ci = k;
        break;
      }
    }
    if (ci < 0) return fail("源码所在单元格不存在", "block_missing");
    const nextCells = cells.slice();
    nextCells[ci] = Object.assign({}, cells[ci], { source: newText });
    nextDoc = Object.assign({}, d, { cells: nextCells, refBindings: nextBindingsAll });
  }
  return {
    ok: true,
    doc: nextDoc,
    blockKey: blockKey,
    cellId: parsed.cellId,
    tokenIndex: i,
    labelId: targetLabel ? targetLabel.id : null,
    name: nextName,
    text: newText,
    tokens: parseRefTokens(newText),
    bindings: newBindings,
    changed: newText !== text || !sameBindingList(refs.refBindings[blockKey] || [], newBindings),
  };
}

/* ========================= 反向引用 ========================= */

/**
 * 哪些对象引用了该标签：扫描全部 captions 与全部 cells[*].source，取生效绑定 labelId 命中的
 * 所有 ref token（与 resolveRefText 相同的 reconcile 对齐规则；按名解析的引用也算）。
 * 排序：先 captions（对象 key 顺序），后源码（cells 顺序）。
 * @returns [{blockKey, cellId, kind:"caption"|"source"|"comment", text(整块文本), index, name,
 *   ok, labelId, display, reason, raw, start, end, line}]
 * kind："caption"；源码中位于 # 行注释里的 token → "comment"；代码里的计算引用 → "source"。
 * labelId 已删除时仍返回旧绑定命中的 token，ok:false、reason "标签已删除"。
 */
export function backlinks(doc, labelId) {
  if (typeof labelId !== "string" || labelId === "") return [];
  const d = isObj(doc) ? doc : {};
  const refs = normalizeDocRefs(d);
  const labels = refs.labels;
  const cellsArr = Array.isArray(d.cells) ? d.cells : [];
  const numbering = computeNumbering(cellsArr, d);
  const entry = numGet(numbering, labelId);
  const labelExists = labels.some((l) => l.id === labelId);
  const out = [];
  const pushBlock = (blockKey, cellId, text, isCaption) => {
    const tokens = parseRefTokens(text);
    if (!tokens.length) return;
    const eff = reconcileBindings(text, refs.refBindings[blockKey] || [], labels);
    for (let i = 0; i < tokens.length; i += 1) {
      const b = eff[i];
      if (!b || b.labelId !== labelId) continue;
      const tok = tokens[i];
      const ok = !!(entry && entry.valid);
      const kind = isCaption ? "caption" : (isInComment(text, tok.start) ? "comment" : "source");
      let reason = "";
      if (!ok) reason = entry && entry.reason ? entry.reason : (labelExists ? "目标无效" : "标签已删除");
      out.push({
        blockKey: blockKey,
        cellId: cellId,
        kind: kind,
        text: text,
        index: i,
        name: tok.name,
        ok: ok,
        labelId: labelId,
        display: ok ? entry.text : invalidDisplay(tok.name),
        reason: reason,
        raw: tok.raw,
        start: tok.start,
        end: tok.end,
        line: lineNumberAt(text, tok.start),
      });
    }
  };
  for (const cellId of Object.keys(refs.captions)) {
    pushBlock("caption:" + cellId, cellId, refs.captions[cellId], true);
  }
  for (const cell of cellsArr) {
    if (!isObj(cell) || typeof cell.id !== "string" || cell.id === "" || typeof cell.source !== "string") continue;
    pushBlock("src:" + cell.id, cell.id, cell.source, false);
  }
  return out;
}

/* ========================= 复制组 ID 重映射 ========================= */

function parseRemapEntry(v) {
  if (typeof v === "string") return v !== "" ? { id: v, name: null, badName: null } : null;
  if (isObj(v)) {
    if (typeof v.id !== "string" || v.id === "") return null;
    let name = null;
    let badName = null;
    if (v.name != null) {
      const nv = validLabelName(v.name);
      if (!nv.ok) badName = String(v.name);
      else name = nv.name;
    }
    return { id: v.id, name: name, badName: badName };
  }
  return null;
}

/**
 * 组复制用：对「仅含被复制组」的快照文档做 ID 重映射与引用改写，返回新文档（纯函数）。
 *
 * 用法（page）：
 *   1. 取出被复制组的 cells（保留旧 id）、它们的 labels、captions、refBindings 块，组成 groupDoc；
 *      注意只放组内块（或整份快照也行，见下）。组外引用不用改。
 *   2. mapping: {旧 cellId: 新 cellId, 旧 labelId: 新 labelId | {id, name}}；也可含图层 id。
 *      - 映射里没有显式给出的、target 指向被复制 cell 的标签 → 自动生成新 labelId（lbl_<n>），
 *        名字不变（如需唯一名字请用 {id,name} 显式给出，或之后 renameLabel）。
 *      - 只映射 cellId 时：labels 复制新 id、captions/refBindings 的 cell 部分换新键、
 *        指向组内 label 的绑定换新 labelId；指向组外 label 的绑定保持旧 id（外部目标不变）。
 *   3. 把 result.doc 的 cells/labels/captions/refBindings 合并回完整文档（键用新 id，不冲突）。
 *
 * 行为：
 *  - cells：id 在 mapping 中的 cell → 新 id；source 中绑定到被映射标签的 token 名字按
 *    新名字改写（仅当映射给了新 name），标签定义 label["旧名", …] 也改为新名；剥离运行时字段
 *    （result/errors/stale/_executedSource/_r2Scatter/detailsOpen；opts.keepRuntime=true 可保留）。
 *    cell 不在 mapping 中的原样保留（不复制）。
 *  - labels：id 被映射/自动映射的 → 新 id/可选新名；target.cellId 若在 cell 映射中 → 新 id；
 *    target.layerId 若在 mapping 中 → 新值；未映射的标签原样保留（指向外部）。
 *  - captions / refBindings：仅 cell 被映射的块换新键并按上面改写绑定；其余块原样保留。
 *  - 只改写被复制块里的 token 名；未映射块（组外）文本与绑定完全不变 → 组外引用保留原目标。
 *  - 不修改 settings（scatterUI 的图层 id 由 page 自行复制/重命名，并把图层 id 映射一并传入）。
 *
 * 可选 opts（组复制合并回完整文档时推荐）：
 *  - reservedNames: 完整文档中已有的标签名（数组）。若被复制标签的旧名与之冲突，本地自动
 *    生成唯一新名（旧名 + _2/_3…，避开 reservedNames 与快照内其它标签名），并同步改写
 *    副本块里的 token 名、标签定义 label["旧名",…] 以及绑定 name —— 合并后不会因重名被去重。
 *  - reservedLabelIds: 完整文档中已有的标签 id。自动生成的 labelId 会避开它们（以及快照内
 *    旧 id）；显式映射的新 id 若与未映射的现有/保留 id 冲突则 ok:false。
 *  显式 {id,name} 映射的 name 不会被自动改写（调用方负责唯一性）。
 * @returns {ok:true, doc, cellMapping, labelMapping, nameMapping, changedBlocks, changedSources}
 *  或 {ok:false, doc, error, errorCode}。
 */
export function remapRefsForGroupCopy(doc, mapping, opts) {
  const d = isObj(doc) ? doc : {};
  const o = isObj(opts) ? opts : {};
  const fail = (error, errorCode) => ({
    ok: false,
    doc: doc,
    error: error,
    errorCode: errorCode || "invalid_mapping",
    cellMapping: {},
    labelMapping: {},
    nameMapping: {},
    changedBlocks: [],
    changedSources: [],
  });
  if (!isObj(mapping)) return fail("mapping 必须是对象");

  const refs = normalizeDocRefs(d);
  const labelsIn = refs.labels;
  const cellsIn = Array.isArray(d.cells) ? d.cells : [];
  const cellIdSet = new Set();
  for (const c of cellsIn) if (isObj(c) && typeof c.id === "string" && c.id !== "") cellIdSet.add(c.id);
  const labelIdSet = new Set(labelsIn.map((l) => l.id));
  /* 快照里所有绑定出现过的 labelId（含指向组外/已删标签的失效 id）。自动新 id 必须避开它们，
   * 否则组外引用（如 lbl_1）会被副本标签捕获。 */
  const bindingIdSet = referencedLabelIds(d.refBindings);
  const reservedIdSet = new Set();
  if (Array.isArray(o.reservedLabelIds)) {
    for (const x of o.reservedLabelIds) if (typeof x === "string" && x !== "") reservedIdSet.add(x);
  }
  const reservedNameSet = new Set();
  if (Array.isArray(o.reservedNames)) {
    for (const x of o.reservedNames) {
      if (typeof x !== "string") continue;
      const t = x.trim();
      if (t !== "") reservedNameSet.add(t);
    }
  }

  const parsed = new Map();
  for (const key of Object.keys(mapping)) {
    const e = parseRemapEntry(mapping[key]);
    if (!e) return fail("mapping[" + key + "] 非法，应为新 ID 字符串或 {id, name}");
    if (e.badName) return fail("mapping[" + key + "].name 不是合法标签名: " + e.badName);
    parsed.set(key, e);
  }

  const cellMapping = {};
  for (const key of Object.keys(mapping)) {
    if (cellIdSet.has(key) && parsed.get(key).id !== key) setOwn(cellMapping, key, parsed.get(key).id);
  }

  const labelRemap = new Map();
  for (const key of Object.keys(mapping)) {
    if (!labelIdSet.has(key)) continue;
    const e = parsed.get(key);
    labelRemap.set(key, { id: e.id, name: e.name });
  }
  const usedLabelIds = new Set(labelIdSet);
  for (const id of reservedIdSet) usedLabelIds.add(id);
  for (const id of bindingIdSet) usedLabelIds.add(id);
  for (const e of labelRemap.values()) usedLabelIds.add(e.id);
  const genLabelId = () => {
    let maxN = 0;
    for (const used of usedLabelIds) {
      const m = /^lbl_(\d+)$/.exec(used);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxN) maxN = n;
      }
    }
    let nextN = maxN + 1;
    let id = "lbl_" + nextN;
    while (usedLabelIds.has(id)) {
      nextN += 1;
      id = "lbl_" + nextN;
    }
    usedLabelIds.add(id);
    return id;
  };
  for (const lab of labelsIn) {
    if (labelRemap.has(lab.id)) continue;
    if (lab.target.cellId && hasOwn(cellMapping, lab.target.cellId)) {
      labelRemap.set(lab.id, { id: genLabelId(), name: null });
    }
  }
  /* 显式新 id 不得与未被重映射的旧标签冲突；两个标签不能得到同一新 id */
  const targetIds = new Map();
  for (const [oldId, e] of labelRemap) {
    if (e.id !== oldId) {
      const clashesExisting = labelIdSet.has(e.id) && !labelRemap.has(e.id);
      const clashesReserved = reservedIdSet.has(e.id) && !labelIdSet.has(e.id);
      const clashesBindingOnly = bindingIdSet.has(e.id) && !labelIdSet.has(e.id);
      if (clashesExisting || clashesReserved || clashesBindingOnly) return fail("映射后的标签 ID 与现有标签冲突: " + e.id);
      if (targetIds.has(e.id) && targetIds.get(e.id) !== oldId) return fail("多个标签映射到同一个新 ID: " + e.id);
      targetIds.set(e.id, oldId);
    }
  }

  /* 合并回完整文档时避免重名：被复制标签旧名若已被 reservedNames 占用，自动起唯一新名。
   * 该名字会进入 nameMapping，随后 token 名 / label 定义 / 绑定 name 一并改写。 */
  const labelNameByOldId = new Map(labelsIn.map((l) => [l.id, l.name]));
  if (reservedNameSet.size > 0) {
    const avoidNames = new Set(labelsIn.map((l) => l.name));
    for (const n of reservedNameSet) avoidNames.add(n);
    for (const e of labelRemap.values()) if (e.name != null) avoidNames.add(e.name);
    for (const [oldId, e] of labelRemap) {
      if (e.name != null) continue;
      const oldName = labelNameByOldId.get(oldId);
      if (oldName == null || !reservedNameSet.has(oldName)) continue;
      let base = oldName;
      if (!validLabelName(base).ok) {
        base = oldName.replace(/[^\u3400-\u9fffA-Za-z0-9_-]+/gu, "_").replace(/^_+|_+$/g, "");
        if (base === "") base = "标签";
      }
      let candidate = base;
      let k = 2;
      while (avoidNames.has(candidate)) {
        candidate = base + "_" + k;
        k += 1;
        if (k > 100000) break;
      }
      e.name = candidate;
      avoidNames.add(candidate);
    }
  }

  const nameMapping = {};
  for (const [oldId, e] of labelRemap) {
    const oldName = labelNameByOldId.get(oldId);
    const nm = e.name != null ? e.name : oldName;
    if (nm != null && nm !== oldName) setOwn(nameMapping, oldId, nm);
  }

  const newLabels = [];
  for (const lab of labelsIn) {
    const rm = labelRemap.get(lab.id);
    if (!rm) {
      newLabels.push(cloneLabel(lab));
      continue;
    }
    const t = cloneTarget(lab.target);
    if (hasOwn(cellMapping, t.cellId)) t.cellId = cellMapping[t.cellId];
    if (t.kind === "layer" && t.layerId && parsed.has(t.layerId)) {
      const le = parsed.get(t.layerId);
      if (le.id && le.id !== t.layerId) t.layerId = le.id;
    }
    newLabels.push({
      id: rm.id,
      name: rm.name != null ? rm.name : lab.name,
      target: t,
      origin: lab.origin,
    });
  }

  const newCaptions = {};
  const newBindings = {};
  const changedBlocks = [];
  const changedSources = [];
  const handledKeys = new Set();
  const keepRuntime = o.keepRuntime === true;

  const remapBlock = (oldKey, oldCellId, text, storedBindings, isCaption) => {
    const oldB = normalizeBindingList(storedBindings);
    const tokens = parseRefTokens(text);
    const eff = reconcileBindings(text, oldB, labelsIn);
    const reps = [];
    const nb = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      const b = eff[i] || { name: tok.name, labelId: null };
      let newLabelId = b.labelId || null;
      let newName = tok.name;
      if (b.labelId && labelRemap.has(b.labelId)) {
        newLabelId = labelRemap.get(b.labelId).id;
        if (hasOwn(nameMapping, b.labelId)) {
          const nn = nameMapping[b.labelId];
          if (nn !== tok.name) {
            reps.push({ start: tok.nameStart, end: tok.nameEnd, text: nn });
            newName = nn;
          }
        }
      }
      nb.push({ name: newName, labelId: newLabelId });
    }
    if (!isCaption) {
      const defs = findLabelDefs(text);
      const changes = [];
      for (const lab of labelsIn) {
        if (lab.target.cellId !== oldCellId) continue;
        if (!hasOwn(nameMapping, lab.id)) continue;
        changes.push({ oldName: lab.name, newName: nameMapping[lab.id] });
      }
      if (changes.length) {
        for (const dd of defs) {
          for (const ch of changes) {
            if (dd.name === ch.oldName && ch.newName !== ch.oldName) {
              reps.push({ start: dd.nameStart, end: dd.nameEnd, text: ch.newName });
              break;
            }
          }
        }
      }
    }
    const newText = reps.length ? applyReplacements(text, reps) : text;
    return { newText: newText, newBindings: nb };
  };

  /* captions */
  for (const oldCellId of Object.keys(refs.captions)) {
    const text = refs.captions[oldCellId];
    const oldKey = "caption:" + oldCellId;
    handledKeys.add(oldKey);
    if (hasOwn(cellMapping, oldCellId)) {
      const newCellId = cellMapping[oldCellId];
      const newKey = "caption:" + newCellId;
      const r = remapBlock(oldKey, oldCellId, text, refs.refBindings[oldKey] || [], true);
      setOwn(newCaptions, newCellId, r.newText);
      setOwn(newBindings, newKey, r.newBindings);
      changedBlocks.push(newKey);
    } else {
      setOwn(newCaptions, oldCellId, text);
      if (hasOwn(refs.refBindings, oldKey)) setOwn(newBindings, oldKey, normalizeBindingList(refs.refBindings[oldKey]));
    }
  }

  /* cells */
  const newCells = [];
  for (const cell of cellsIn) {
    if (!isObj(cell) || typeof cell.id !== "string" || cell.id === "" || !hasOwn(cellMapping, cell.id)) {
      newCells.push(cell);
      continue;
    }
    const oldCellId = cell.id;
    const newCellId = cellMapping[oldCellId];
    const oldKey = "src:" + oldCellId;
    const newKey = "src:" + newCellId;
    handledKeys.add(oldKey);
    const text = typeof cell.source === "string" ? cell.source : "";
    const r = remapBlock(oldKey, oldCellId, text, refs.refBindings[oldKey] || [], false);
    const copy = { id: newCellId, source: r.newText };
    for (const k of Object.keys(cell)) {
      if (k === "id" || k === "source") continue;
      if (!keepRuntime && RUNTIME_CELL_KEYS.indexOf(k) >= 0) continue;
      setOwn(copy, k, cell[k]);
    }
    newCells.push(copy);
    setOwn(newBindings, newKey, r.newBindings);
    changedSources.push(newCellId);
    changedBlocks.push(newKey);
  }

  /* 其它 refBindings 块：cell 被映射的换新键，其余原样（组外引用保持原目标） */
  const doneNewKeys = new Set(Object.keys(newBindings));
  for (const key of Object.keys(refs.refBindings)) {
    if (handledKeys.has(key)) continue;
    const p = parseBlockKey(key);
    if (p && hasOwn(cellMapping, p.cellId)) {
      const newKey = p.kind + ":" + cellMapping[p.cellId];
      if (!doneNewKeys.has(newKey)) {
        setOwn(newBindings, newKey, normalizeBindingList(refs.refBindings[key]));
        doneNewKeys.add(newKey);
      }
    } else {
      setOwn(newBindings, key, normalizeBindingList(refs.refBindings[key]));
    }
  }

  const labelMapping = {};
  for (const [oldId, e] of labelRemap) if (e.id !== oldId) setOwn(labelMapping, oldId, e.id);
  const nextDoc = Object.assign({}, d, {
    cells: newCells,
    labels: newLabels.map(cloneLabel),
    captions: newCaptions,
    refBindings: newBindings,
  });
  return {
    ok: true,
    doc: nextDoc,
    cellMapping: cellMapping,
    labelMapping: labelMapping,
    nameMapping: nameMapping,
    changedBlocks: changedBlocks,
    changedSources: changedSources,
  };
}

/* ========================= DOM 渲染 helper ========================= */

function getDocument(host) {
  if (host && host.ownerDocument) return host.ownerDocument;
  if (typeof globalThis !== "undefined" && globalThis.document) return globalThis.document;
  return null;
}

function clearHost(host) {
  if (typeof host.replaceChildren === "function") {
    try {
      host.replaceChildren();
      return;
    } catch (e) {
      /* 某些轻量 fake DOM 的 replaceChildren 不可用，退回 removeChild */
    }
  }
  if (typeof host.removeChild === "function") {
    while (host.firstChild) host.removeChild(host.firstChild);
    return;
  }
  host.textContent = "";
}

/**
 * 把文本 + ref token 渲染进 host：清空 host，按顺序追加文本节点与
 * <button type="button" class="r2-ref-chip ok|invalid">。
 *
 * @param {Element} host 目标容器（真实 DOM 或带 ownerDocument 的 fake 元素）。
 * @param {string} text 完整文本（caption / 源码注释 / 正文）。
 * @param {object} [opts]
 *   - resolve(token, index) → state：通常传 (tok,i)=>resolveRefText(doc,key,text)[i]；
 *     若未给 resolve 但给了 doc（+blockKey），内部调用 resolveRefText(doc, blockKey, text, opts)。
 *     两者都无 → 不生成 chip，按普通文本（原文）渲染。
 *   - onClick(state, index, event)、onHover(state, index, event)（mouseenter）、
 *     onLeave(state, index, event)（mouseleave）。state 即 resolve 返回的状态（含 token 字段）。
 *   - blockKey（供 state.blockKey 兜底）。
 * 所有用户文本只经 textContent / setAttribute，绝不拼 HTML。
 * chip 的 data 属性：data-ref-name（token 名字）、data-ref-label-id（生效/失效的绑定 id，
 * 无则 ""）、data-ref-kind（目标类型）、data-ref-target（目标 cellId）、data-ref-index
 * （0-based token 序号）、data-ref-ok（"1"/"0"）、data-ref-layer-id（仅图层引用）；
 * title 与 aria-label 给出可读悬停说明。
 * @returns {{tokens:Array, states:Array, chips:Array, nodes:Array}}
 */
export function renderRefText(host, text, opts) {
  if (!host) throw new TypeError("renderRefText 需要 host 元素");
  const doc = getDocument(host);
  if (!doc || typeof doc.createElement !== "function" || typeof doc.createTextNode !== "function") {
    throw new Error("renderRefText 需要 DOM 环境（document 不可用）");
  }
  const o = isObj(opts) ? opts : {};
  const src = typeof text === "string" ? text : (text == null ? "" : String(text));
  const tokens = parseRefTokens(src);
  let resolver = typeof o.resolve === "function" ? o.resolve : null;
  let preStates = null;
  if (!resolver && o.doc) {
    preStates = resolveRefText(o.doc, typeof o.blockKey === "string" ? o.blockKey : "", src, o);
    resolver = (tok, i) => preStates[i];
  }
  clearHost(host);
  const nodes = [];
  const chips = [];
  const states = [];
  const appendText = (s) => {
    if (s === "") return;
    const t = doc.createTextNode(s);
    host.appendChild(t);
    nodes.push(t);
  };
  if (!resolver) {
    appendText(src);
    for (let i = 0; i < tokens.length; i += 1) states.push(null);
    return { tokens: tokens, states: states, chips: chips, nodes: nodes };
  }
  let pos = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.start > pos) appendText(src.slice(pos, tok.start));
    let state = null;
    try {
      state = resolver(tok, i);
    } catch (e) {
      state = null;
    }
    if (!isObj(state)) {
      state = {
        ok: false,
        display: invalidDisplay(tok.name),
        reason: "引用解析失败",
        name: tok.name,
        labelId: null,
        kind: null,
        cellId: null,
        layerId: "",
      };
    }
    state = Object.assign({}, state, {
      index: i,
      start: tok.start,
      end: tok.end,
      name: state.name != null ? state.name : tok.name,
      raw: tok.raw,
      blockKey: state.blockKey !== undefined ? state.blockKey : (typeof o.blockKey === "string" ? o.blockKey : ""),
    });
    const ok = !!state.ok;
    const btn = doc.createElement("button");
    btn.setAttribute("type", "button");
    btn.className = "r2-ref-chip " + (ok ? "ok" : "invalid");
    btn.setAttribute("data-ref-name", tok.name);
    btn.setAttribute("data-ref-label-id", state.labelId != null ? String(state.labelId) : "");
    btn.setAttribute("data-ref-kind", state.kind != null ? String(state.kind) : "");
    btn.setAttribute("data-ref-target", state.cellId != null ? String(state.cellId) : "");
    btn.setAttribute("data-ref-index", String(i));
    btn.setAttribute("data-ref-ok", ok ? "1" : "0");
    if (state.layerId != null && state.layerId !== "") btn.setAttribute("data-ref-layer-id", String(state.layerId));
    btn.textContent = ok
      ? String(state.display || state.text || ("ref[\"" + tok.name + "\"]"))
      : String(state.display || invalidDisplay(tok.name));
    const labelName = state.labelName || state.name || tok.name;
    const tip = ok
      ? "引用 " + labelName + "（" + btn.textContent + "）"
      : "失效引用 " + (labelName || "?") + (state.reason ? "：" + String(state.reason) : "");
    btn.title = tip;
    btn.setAttribute("aria-label", tip);
    if (typeof o.onClick === "function") {
      const onClick = o.onClick;
      btn.addEventListener("click", function (ev) {
        onClick(state, i, ev);
      });
    }
    if (typeof o.onHover === "function") {
      const onHover = o.onHover;
      btn.addEventListener("mouseenter", function (ev) {
        onHover(state, i, ev);
      });
    }
    if (typeof o.onLeave === "function") {
      const onLeave = o.onLeave;
      btn.addEventListener("mouseleave", function (ev) {
        onLeave(state, i, ev);
      });
    }
    host.appendChild(btn);
    chips.push(btn);
    nodes.push(btn);
    states.push(state);
    pos = tok.end;
  }
  if (pos < src.length) appendText(src.slice(pos));
  return { tokens: tokens, states: states, chips: chips, nodes: nodes };
}

/**
 * 悬停预览的纯数据模型：{ok, title, kind, kindLabel, name, reason, display, cellId, layerId,
 * number, summary}。opts.summary 可传目标源文/图注摘要（纯字符串，由 page 提供）。
 */
export function refPreviewModel(state, opts) {
  const s = isObj(state) ? state : {};
  const o = isObj(opts) ? opts : {};
  const kindLabels = { row: "计算行", formula: "公式", result: "结果", table: "表格", chart: "图形", layer: "图层" };
  const ok = !!s.ok;
  const name = s.name != null ? String(s.name) : "";
  const labelName = s.labelName != null && s.labelName !== "" ? String(s.labelName) : name;
  return {
    ok: ok,
    title: ok ? String(s.display || "") : (s.display ? String(s.display) : invalidDisplay(name)),
    kind: s.kind || null,
    kindLabel: s.kind ? (kindLabels[s.kind] || "引用") : "引用",
    name: labelName,
    reason: ok ? "" : String(s.reason || ""),
    display: ok ? String(s.display || "") : "",
    cellId: s.cellId || null,
    layerId: s.layerId || "",
    number: s.number == null ? null : s.number,
    summary: o.summary != null ? String(o.summary) : "",
  };
}

/**
 * 悬停预览 DOM helper：清空 host，渲染一个 .r2-ref-preview 盒子（纯 textContent）。
 * opts.summary 追加目标源文/图注摘要。返回 refPreviewModel 的模型。
 */
export function renderRefPreview(host, state, opts) {
  if (!host) throw new TypeError("renderRefPreview 需要 host 元素");
  const doc = getDocument(host);
  if (!doc || typeof doc.createElement !== "function") throw new Error("renderRefPreview 需要 DOM 环境（document 不可用）");
  clearHost(host);
  const m = refPreviewModel(state, opts);
  const box = doc.createElement("div");
  box.className = "r2-ref-preview " + (m.ok ? "ok" : "invalid");
  box.setAttribute("data-ref-preview", "1");
  const add = (cls, text) => {
    const el = doc.createElement("div");
    el.className = "r2-ref-preview-" + cls;
    el.textContent = text;
    box.appendChild(el);
    return el;
  };
  add("title", m.title);
  if (m.ok) {
    add("kind", m.kindLabel + (m.kind === "layer" && m.name ? " · " + m.name : ""));
  } else {
    add("reason", m.reason + (m.name ? "（" + m.name + "）" : ""));
  }
  if (m.summary) add("summary", m.summary);
  host.appendChild(box);
  return m;
}

/* 供测试/诊断使用的小常量（非契约必需）。 */
export const __refsInternals = {
  LABEL_NAME_RE,
  maskComments,
  maskStrings,
  isFormulaSource,
  classifyCell,
  findLabelDefs,
  isInComment,
};
