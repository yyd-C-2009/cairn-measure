/*
 * Cairn Measure R2.2 共享带版本文档模型与最小 DSL 源码改写。
 * - DOC_MODEL_VERSION=2:在 schema 1 文档上追加 docModelVersion,保留 settings 中
 *   DSL 未承载的样式/元数据(tableUI/scatterUI 等);旧 schema 1 导入自动升级。
 * - 调用定位基于字符扫描(跳过字符串/注释、匹配括号深度),不按逗号直接 split。
 * - 图形/表格直接编辑只改写对应参数片段,保留 label 包装、注释与其他参数。
 */

export const DOC_MODEL_VERSION = 2;

export function upgradeDocModel(doc) {
  const out = Object.assign({}, doc || {});
  const s = (out.settings && typeof out.settings === "object") ? Object.assign({}, out.settings) : {};
  const from = Number(s.docModelVersion) || 1;
  s.docModelVersion = DOC_MODEL_VERSION;
  out.settings = s;
  out.modelVersion = DOC_MODEL_VERSION;
  out.migratedFrom = from < DOC_MODEL_VERSION ? from : (out.migratedFrom || null);
  return out;
}

export function docModelVersionOf(doc) {
  const s = doc && doc.settings && typeof doc.settings === "object" ? doc.settings : {};
  return Number(s.docModelVersion) || 1;
}

/** 扫描源代码,返回所有名为 callName 的调用与其顶层参数区间(跳过字符串/注释)。 */
export function findCallSpans(source, callName) {
  const src = String(source == null ? "" : source);
  const out = [];
  const n = src.length;
  let i = 0;
  function skipString(j) {
    const q = src[j];
    j++;
    while (j < n) {
      if (src[j] === "\\") { j += 2; continue; }
      if (src[j] === q) return j + 1;
      j++;
    }
    return j;
  }
  function skipComment(j) {
    while (j < n && src[j] !== "\n") j++;
    return j;
  }
  function matchClose(openPos, openCh, closeCh) {
    let depth = 0;
    let j = openPos;
    while (j < n) {
      const ch = src[j];
      if (ch === "\"" || ch === "'") { j = skipString(j); continue; }
      if (ch === "#") { j = skipComment(j); continue; }
      if (ch === openCh) depth++;
      else if (ch === closeCh) {
        depth--;
        if (depth === 0) return j;
      }
      j++;
    }
    return -1;
  }
  function splitArgs(openPos, closePos) {
    const args = [];
    let depth = 0;
    let start = openPos + 1;
    let j = openPos + 1;
    while (j < closePos) {
      const ch = src[j];
      if (ch === "\"" || ch === "'") { j = skipString(j); continue; }
      if (ch === "#") { j = skipComment(j); continue; }
      if (ch === "{" || ch === "[" || ch === "(") depth++;
      else if (ch === "}" || ch === "]" || ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        args.push({ start, end: j, text: src.slice(start, j) });
        start = j + 1;
      }
      j++;
    }
    if (src.slice(start, closePos).trim() !== "" || args.length) {
      args.push({ start, end: closePos, text: src.slice(start, closePos) });
    }
    return args;
  }
  while (i < n) {
    const ch = src[i];
    if (ch === "\"" || ch === "'") { i = skipString(i); continue; }
    if (ch === "#") { i = skipComment(i); continue; }
    if (/[A-Za-z_\u0080-\uFFFF]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_\u0080-\uFFFF]/.test(src[j])) j++;
      const word = src.slice(i, j);
      if (word === callName) {
        let k = j;
        while (k < n && /\s/.test(src[k])) k++;
        if (src[k] === "[") {
          const close = matchClose(k, "[", "]");
          if (close >= 0) {
            out.push({ start: i, end: j, open: k, close, args: splitArgs(k, close) });
            // 继续扫描内部(允许 label 包装内的 scatter/table 同时命中)
            i = j;
            continue;
          }
        }
      }
      i = j;
      continue;
    }
    i++;
  }
  return out;
}

export function patchScatterSource(source, patch) {
  const src = String(source == null ? "" : source);
  const calls = findCallSpans(src, "scatter");
  if (!calls.length) return { ok: false, error: "源码中没有 scatter[...] 调用" };
  // 优先选择最外层(参数最多/位于 label 包装内仍命中;取最后一个顶层 scatter)
  const call = calls.find((c) => c.args.length >= 3) || calls[calls.length - 1];
  if (patch && Array.isArray(patch.points)) {
    const rows = patch.points.map((p) => {
      const x = Number(p.x), y = Number(p.y);
      if (!isFinite(x) || !isFinite(y)) return null;
      return "{" + trimNum(x) + ", " + trimNum(y) + "}";
    }).filter(Boolean);
    const literal = "{{" + rows.join(", ") + "}}";
    if (!call.args.length) return { ok: false, error: "scatter 参数为空" };
    const a0 = call.args[0];
    const out = src.slice(0, a0.start) + literal + src.slice(a0.end);
    return { ok: true, source: out, changed: out !== src };
  }
  // 公式模式:仅替换变化的参数,其他参数/包装/注释原样保留。
  let out = src;
  let changed = false;
  const values = [patch && patch.xExpr, patch && patch.yExpr, patch && patch.selection];
  const count = Math.max(call.args.length, 3);
  const edits = [];
  for (let k = 0; k < 3; k++) {
    const val = values[k];
    if (typeof val !== "string") continue;
    const oldArg = call.args[k];
    if (!oldArg) {
      return { ok: false, error: "scatter 缺少第 " + (k + 1) + " 个公式/选集参数" };
    }
    if (oldArg.text.trim() === val.trim()) continue;
    edits.push({ start: oldArg.start, end: oldArg.end, text: val });
  }
  if (!edits.length) return { ok: true, source: src, changed: false };
  edits.sort((a, b) => b.start - a.start);
  for (const e of edits) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    changed = true;
  }
  return { ok: true, source: out, changed };
}

function trimNum(v) {
  const n = Number(v);
  if (Number.isInteger(n)) return String(n);
  return String(n);
}

function findTableCall(source) {
  const calls = findCallSpans(source, "table");
  return calls.length ? calls[0] : null;
}

function scanCommentStart(text) {
  let inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "\"") inStr = false;
    } else if (ch === "\"") inStr = true;
    else if (ch === "#") return i;
  }
  return -1;
}

function scanTopComma(text) {
  let depth = 0, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "\"") inStr = false;
    } else if (ch === "\"") inStr = true;
    else if (ch === "#") break;
    else if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "," && depth === 0) return i;
  }
  return -1;
}

/** 表格列按源文换行分隔(与 parse_table_call 一致),不是逗号分隔。 */
function findTableRows(source, call) {
  const src = String(source == null ? "" : source);
  const raw = [];
  let lineStart = call.open + 1;
  let depth = 0, inStr = false, esc = false;
  let i = lineStart;
  const pushLine = (end, lineBreak) => {
    let a = lineStart, b = end;
    while (a < b && /\s/.test(src[a])) a++;
    while (b > a && /\s/.test(src[b - 1])) b--;
    if (b > a) {
      const text = src.slice(a, b);
      if (!text.startsWith("#")) {
        const cpos = scanCommentStart(text);
        let codeEndAbs = cpos >= 0 ? a + cpos : b;
        while (codeEndAbs > a && /\s/.test(src[codeEndAbs - 1])) codeEndAbs--;
        const code = src.slice(a, codeEndAbs);
        const comma = scanTopComma(code);
        let exprEnd = comma >= 0 ? a + comma : codeEndAbs;
        while (exprEnd > a && /\s/.test(src[exprEnd - 1])) exprEnd--;
        raw.push({
          start: a,
          end: b,
          lineStart,
          lineBreak,
          text,
          codeEnd: codeEndAbs,
          exprEnd,
        });
      }
    }
    lineStart = lineBreak + 1;
  };
  while (i < call.close) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "\"") inStr = false;
      i++;
      continue;
    }
    if (ch === "\"") { inStr = true; i++; continue; }
    if (ch === "#") {
      while (i < call.close && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "\n" && depth === 0) {
      pushLine(i, i);
      i++;
      continue;
    }
    i++;
  }
  if (lineStart < call.close) pushLine(call.close, call.close);
  return raw;
}

function replaceSpan(src, start, end, text) {
  return src.slice(0, start) + text + src.slice(end);
}

/** 修改表格某列表达式(0=定义域,1..=输入列),只替换该行表达式片段。 */
export function patchTableColumnSource(source, columnIndex, newExpr) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  const idx = Number(columnIndex);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  const rows = findTableRows(src, call);
  if (!Number.isInteger(idx) || idx < 0 || idx >= rows.length) {
    return { ok: false, error: "表格列序号超出范围" };
  }
  if (idx === 0) return patchTableDomainSource(src, newExpr);
  if (typeof newExpr !== "string" || newExpr.trim() === "") return { ok: false, error: "列表达式不能为空" };
  const row = rows[idx];
  const out = replaceSpan(src, row.start, row.exprEnd, newExpr.trim());
  return { ok: true, source: out, changed: out !== src };
}

/** 在 table[...] 末尾追加一列表达式(新行;保留原缩进)。 */
export function addTableColumnSource(source, newExpr) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  if (typeof newExpr !== "string" || newExpr.trim() === "") return { ok: false, error: "列表达式不能为空" };
  const rows = findTableRows(src, call);
  if (!rows.length) return { ok: false, error: "table 缺少定义域" };
  const last = rows[rows.length - 1];
  const indent = src.slice(last.lineStart, last.start).match(/^[ \t]*/)[0] || "  ";
  const atNewline = last.lineBreak < src.length && src[last.lineBreak] === "\n";
  const insert = "\n" + indent + newExpr.trim() + (atNewline ? "" : "\n");
  const out = replaceSpan(src, last.lineBreak, last.lineBreak, insert);
  return { ok: true, source: out, changed: out !== src };
}

/** 删除某输入列(1..);移除其整行,保持其他行不变。 */
export function deleteTableColumnSource(source, columnIndex) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  const idx = Number(columnIndex);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  const rows = findTableRows(src, call);
  if (!Number.isInteger(idx) || idx < 1 || idx >= rows.length) {
    return { ok: false, error: "只能删除已有输入列" };
  }
  const row = rows[idx];
  const removeEnd = (row.lineBreak < src.length && src[row.lineBreak] === "\n") ? row.lineBreak + 1 : row.lineBreak;
  const out = src.slice(0, row.lineStart) + src.slice(removeEnd);
  return { ok: true, source: out, changed: out !== src };
}

/** 改写表格定义域行;现有列表达式保持不变。 */
export function patchTableDomainSource(source, newDomain) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  if (typeof newDomain !== "string" || newDomain.trim() === "") return { ok: false, error: "定义域不能为空" };
  const rows = findTableRows(src, call);
  if (!rows.length) return { ok: false, error: "table 缺少定义域" };
  const out = replaceSpan(src, rows[0].start, rows[0].exprEnd, newDomain.trim());
  return { ok: true, source: out, changed: out !== src };
}

function parseDomainName(domainText) {
  const m = /^\s*([A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF]*)\s+in\s+([\s\S]+)$/.exec(String(domainText || ""));
  if (!m) return null;
  return { name: m[1], collection: m[2].trim() };
}

/** 增行:把定义域改为显式集合(保留原定义域变量名与全部现有键,追加新键)。 */
export function addTableRowSource(source, data) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  const rows = findTableRows(src, call);
  if (!rows.length) return { ok: false, error: "table 缺少定义域" };
  const dom = parseDomainName(rows[0].text);
  if (!dom) return { ok: false, error: "定义域不是 `变量 in 集合` 形状" };
  const keys = Array.isArray(data && data.rowKeys) ? data.rowKeys.slice() : [];
  let max = 0;
  let allNum = keys.length > 0;
  for (const k of keys) {
    const n = Number(k);
    if (!isFinite(n)) { allNum = false; break; }
    if (n > max) max = n;
  }
  const next = allNum ? String(max + 1) : ("新行" + (keys.length + 1));
  const vals = keys.concat([next]);
  const newDomain = dom.name + " in {" + vals.join(", ") + "}";
  const out = patchTableDomainSource(src, newDomain);
  return out.ok ? { ok: true, source: out.source, changed: out.changed, newKey: next } : out;
}

/** 删行:从定义域显式键集合移除该行键(其余行键与配对保持)。 */
export function deleteTableRowSource(source, data, rowKey) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  if (!call) return { ok: false, error: "源码中没有 table[...] 调用" };
  const rows = findTableRows(src, call);
  if (!rows.length) return { ok: false, error: "table 缺少定义域" };
  const dom = parseDomainName(rows[0].text);
  if (!dom) return { ok: false, error: "定义域不是 `变量 in 集合` 形状" };
  const keys = Array.isArray(data && data.rowKeys) ? data.rowKeys.slice() : [];
  const idx = keys.findIndex((k) => String(k) === String(rowKey));
  if (idx < 0) return { ok: false, error: "找不到要删除的行键 " + rowKey };
  if (keys.length <= 1) return { ok: false, error: "至少保留一行" };
  keys.splice(idx, 1);
  const newDomain = dom.name + " in {" + keys.join(", ") + "}";
  const out = patchTableDomainSource(src, newDomain);
  return out.ok ? { ok: true, source: out.source, changed: out.changed } : out;
}

/** 找到表格某列表达式在源码中的字符区间(供公式派生值定位源表达式)。 */
export function tableColumnRange(source, columnIndex) {
  const src = String(source == null ? "" : source);
  const call = findTableCall(src);
  const idx = Number(columnIndex);
  if (!call || !Number.isInteger(idx)) return null;
  const rows = findTableRows(src, call);
  if (idx < 0 || idx >= rows.length) return null;
  const r = rows[idx];
  return { start: r.start, end: r.exprEnd };
}

export function findFitCellLabel(labels, cellId) {
  const list = Array.isArray(labels) ? labels : [];
  for (const l of list) {
    if (l && l.name && l.target && l.target.cellId === cellId && (l.target.kind === "chart" || l.kind === "chart")) {
      return l;
    }
  }
  return null;
}
