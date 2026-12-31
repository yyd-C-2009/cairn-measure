/*
 * Cairn Measure R2 · 补全引擎(completion.mjs)
 * ------------------------------------------------
 * 行为约定(R2 §3,兼容首轮):
 *  - 键入前缀补全:变量/预声明/公式/局部名/数组索引/解分量/属性/合法单位/内置函数/保留字;
 *    上下文由 analysis.mjs 的共享分析函数给出(ctx.getContext),本文件只负责
 *    DOM 弹层、键盘/鼠标接受与光标坐标。
 *  - 仍保留旧接口(getFormulas)作为独立降级:so → solve、f[ 形参提示、输出槽高亮。
 *  - 接受补全只替换光标前当前不完整前缀(setRangeText(prefixStart, caret)),不覆盖
 *    用户已输入的完整表达式;已输入完整名称/完整单位时不弹层。
 *  - 可选待填项只出现在提示中,绝不写入源码。
 *  - Tab 或鼠标点击接受(mousedown preventDefault 保持焦点);Esc 收起;回车不拦截。
 *  - 中文输入法 composition 期间不弹、不拦截(Tab/Enter/Esc/方向键全让路)。
 */
import { BUILTIN_DOCS, BUILTIN_NAMES, KEYWORD_DOCS, KEYWORD_NAMES } from "./analysis.mjs";

/* 旧接口兼容:BUILTINS / builtinNames 仍导出(含 R2 新内置名)。 */
export const BUILTINS = {};
for (const k of BUILTIN_NAMES) {
  const b = BUILTIN_DOCS[k];
  BUILTINS[k] = {
    params: b.params || null, desc: b.desc, func: !!b.func,
    insert: b.insert, aliases: Array.isArray(b.aliases) ? b.aliases.slice() : [],
    title: b.title || "", catalogId: b.catalogId || "",
  };
}
export const builtinNames = Object.keys(BUILTINS);

const IDENT_HEAD_RE = /^\s*([\p{L}][\p{L}\p{N}_]*)\s*\[([^\]]*)\]\s*:=/u;

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* 从页面 cells 收集公式定义:name、形参(带输出标记)、定义所在 cell。
 * 旧详情页/旧降级补全使用;R2 共享分析见 analysis.buildSymbolIndex。 */
export function collectFormulas(cells) {
  const out = [];
  if (!Array.isArray(cells)) return out;
  for (const c of cells) {
    const raw = String((c && c.source) || "");
    const src = raw.replace(/#[^\n]*/g, ""); // 注释不参与签名解析
    const m = IDENT_HEAD_RE.exec(src);
    if (!m) continue;
    const name = m[1];
    if (name.toLowerCase() in BUILTINS) continue;
    const params = m[2].split(",").map((s) => s.trim()).filter(Boolean).map((rawP) => ({
      name: rawP.replace(/_$/, ""),
      output: false,
    }));
    const body = src.slice(m.index + m[0].length);
    for (const p of params) {
      // 形参在体内被赋值 → 输出槽(排除 == 比较)
      const re = new RegExp("(^|[^A-Za-z0-9_\\u4e00-\\u9fff])" + escapeRe(p.name) + "\\s*=(?!=)", "m");
      if (re.test(body)) p.output = true;
    }
    out.push({ name, params, cellId: c.id || "" });
  }
  return out;
}

/* ---------------- 光标/鼠标坐标测量(镜像 div 法) ---------------- */

let mirror = null;

function ensureMirror(ta) {
  if (!mirror) {
    mirror = document.createElement("div");
    mirror.setAttribute("aria-hidden", "true");
    mirror.style.position = "absolute";
    mirror.style.left = "-9999px";
    mirror.style.top = "0";
    mirror.style.visibility = "hidden";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.wordWrap = "break-word";
    document.body.appendChild(mirror);
  }
  const cs = window.getComputedStyle(ta);
  const props = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing",
    "lineHeight", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
    "boxSizing", "textIndent"];
  for (const p of props) mirror.style[p] = cs[p];
  mirror.style.width = ta.clientWidth + "px";
  return mirror;
}

/* 光标在 pos(UTF-16 偏移)处相对视口的坐标(行底中心),用于弹层定位 */
export function measureCaretAt(ta, pos) {
  const mir = ensureMirror(ta);
  const p = Math.max(0, Math.min(ta.value.length, pos));
  mir.textContent = "";
  mir.appendChild(document.createTextNode(ta.value.slice(0, p)));
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mir.appendChild(marker);
  mir.appendChild(document.createTextNode(ta.value.slice(p) || "."));
  const rect = ta.getBoundingClientRect();
  const cs = window.getComputedStyle(ta);
  const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
  const padT = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
  return {
    left: rect.left + padL + marker.offsetLeft - ta.scrollLeft,
    top: rect.top + padT + marker.offsetTop - ta.scrollTop,
    lineHeight: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4 || 24,
    viewportH: window.innerHeight,
  };
}

/* 向后兼容的旧导出(当前 selectionStart) */
export function measureCaret(ta) {
  return measureCaretAt(ta, ta.selectionStart);
}

/* 给定 UTF-16 偏移返回该字符左边缘的视口坐标(供悬停测试/定位使用;不换行近似) */
export function pointForOffset(ta, pos) {
  const p = Math.max(0, Math.min(ta.value.length, pos));
  const rect = ta.getBoundingClientRect();
  const cs = window.getComputedStyle(ta);
  const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
  const padT = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
  const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4 || 24;
  const before = ta.value.slice(0, p);
  const lines = before.split("\n");
  const lineText = lines[lines.length - 1];
  let width = 0;
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    width = ctx.measureText(lineText).width;
  } catch (e) {
    width = lineText.length * (parseFloat(cs.fontSize) || 14.5) * 0.6;
  }
  return {
    x: rect.left + padL + width - ta.scrollLeft,
    y: rect.top + padT + (lines.length - 1) * lineH + lineH * 0.5 - ta.scrollTop,
    lineHeight: lineH,
  };
}

/* 鼠标坐标 → textarea 内 UTF-16 偏移(Chrome caretPositionFromPoint;带镜像降级) */
export function offsetAtPoint(ta, clientX, clientY) {
  try {
    if (document.caretPositionFromPoint) {
      const cp = document.caretPositionFromPoint(clientX, clientY);
      if (cp && cp.offsetNode === ta) {
        return Math.max(0, Math.min(ta.value.length, cp.offset));
      }
    }
  } catch (e) { /* 降级 */ }
  try {
    if (document.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(clientX, clientY);
      if (range && range.startContainer === ta) return Math.max(0, Math.min(ta.value.length, range.startOffset));
    }
  } catch (e2) { /* 降级 */ }
  // 镜像法降级(按等宽字估算,支持多行)
  try {
    const rect = ta.getBoundingClientRect();
    const cs = window.getComputedStyle(ta);
    const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    const padT = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
    const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4 || 24;
    const y = clientY - rect.top - padT + ta.scrollTop;
    const li = Math.max(0, Math.min(ta.value.split("\n").length - 1, Math.floor(y / lineH)));
    const lines = ta.value.split("\n");
    let base = 0;
    for (let i = 0; i < li; i++) base += lines[i].length + 1;
    const x = clientX - rect.left - padL + ta.scrollLeft;
    const cw = (parseFloat(cs.fontSize) || 14.5) * 0.6;
    const ci = Math.max(0, Math.min(lines[li].length, Math.round(x / cw)));
    return base + ci;
  } catch (e3) {
    return null;
  }
}

/* ---------------- 补全控制器 ---------------- */

export function attachCompletion(ta, ctx) {
  const state = {
    kind: null,        // "items" | "params" | "name" | null
    mode: "name",      // "name" | "unit" | "property" | "index"
    items: [],         // [{name, insert?, sig, desc?, params?}]
    active: 0,
    prefixStart: 0,
    prefix: "",
  };
  const popup = ctx.popup;

  function visible() { return state.kind !== null && state.items.length > 0 && !popup.classList.contains("hidden"); }

  function hide() {
    state.kind = null;
    state.mode = "name";
    state.items = [];
    popup.classList.add("hidden");
    popup.textContent = "";
    if (popup.__owner === api) popup.__owner = null;
  }

  function showParams(info) {
    state.kind = "params";
    state.mode = "params";
    state.items = [{
      name: info.name,
      sig: info.sig || (info.name + "[" + (info.params || []).join(", ") + "]"),
      params: info.params || [],
      outputs: info.outputs || [],
      desc: info.desc || "形参提示",
    }];
    state.active = 0;
    render();
    position();
  }

  /* 触发判定:每次输入/光标移动后调用 */
  function handleInput() {
    if (ta.dataset.composing === "1") { hide(); return; }
    if (typeof ctx.getContext === "function") {
      let res = null;
      try { res = ctx.getContext(ta, ta.selectionStart); } catch (e) { res = null; }
      if (!res) { hide(); return; }
      if (res.kind === "params") { showParams(res.info || {}); return; }
      if (res.kind === "items" && Array.isArray(res.items) && res.items.length) {
        state.kind = "items";
        state.mode = res.mode || "name";
        state.prefix = res.prefix || "";
        state.prefixStart = typeof res.prefixStart === "number" ? res.prefixStart : ta.selectionStart;
        state.active = 0;
        state.items = res.items.slice(0, 40);
        render();
        position();
        return;
      }
      hide();
      return;
    }

    /* ---- 旧降级路径(外部测试/无上下文提供者时) ---- */
    const text = ta.value;
    const caret = ta.selectionStart;
    const call = findOpenCall(text, caret);
    if (call) {
      const info = lookupCallable(call.name);
      if (info && info.params) { showParams(info); return; }
    }
    const before = text.slice(0, caret);
    const m = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(before);
    if (m && m[1].length >= 1 && !/^[0-9.]/.test(m[1])) {
      const prefix = m[1];
      const lower = prefix.toLowerCase();
      const names = builtinNames.filter((n) => {
        const b = BUILTINS[n];
        const byName = n.toLowerCase().startsWith(lower) && n.toLowerCase() !== lower;
        const byAlias = (b.aliases || []).some((a) => String(a).toLowerCase().startsWith(lower));
        return byName || byAlias;
      });
      if (names.length) {
        state.kind = "name";
        state.mode = "name";
        state.prefix = prefix;
        state.prefixStart = caret - prefix.length;
        state.active = 0;
        state.items = names.map((n) => {
          const b = BUILTINS[n];
          return {
            name: n,
            insert: b.insert !== undefined ? b.insert : (n + (b.func ? "[" : "")),
            desc: b.desc, sig: b.params ? n + "[" + b.params.join(", ") + "]" : n,
            aliases: b.aliases || [], title: b.title || "", catalogId: b.catalogId || "",
          };
        });
        render();
        position();
        return;
      }
    }
    hide();
  }

  function lookupCallable(name) {
    const lower = name.toLowerCase();
    if (lower in BUILTINS) { const b = BUILTINS[lower]; return { name: lower, params: b.params, builtin: true, desc: b.desc }; }
    const aliasHit = builtinNames.find((n) => (BUILTINS[n].aliases || []).some((a) => String(a).toLowerCase() === lower));
    if (aliasHit) { const b = BUILTINS[aliasHit]; return { name: aliasHit, params: b.params, builtin: true, desc: b.desc }; }
    const formulas = ctx.getFormulas ? ctx.getFormulas() : [];
    const f = formulas.find((x) => x.name === name);
    if (f) return { name: f.name, params: f.params.map((p) => p.name), outputs: f.params.map((p) => p.output), builtin: false, desc: "页面定义的公式" };
    return null;
  }

  /* 光标是否在未闭合的 name[ … ] 内;返回 {name, bracketPos}(旧降级路径) */
  function findOpenCall(text, caret) {
    const upto = text.slice(0, caret);
    let depth = 0;
    for (let i = upto.length - 1; i >= 0; i--) {
      const ch = upto[i];
      if (ch === "]") depth++;
      else if (ch === "[") {
        if (depth === 0) {
          const m = /([A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*)$/.exec(upto.slice(0, i));
          if (!m) return null;
          return { name: m[1], bracketPos: i };
        }
        depth--;
      } else if (ch === "\n" && depth === 0) {
        return null;
      } else if (ch === "#") {
        return null;
      }
    }
    return null;
  }

  /* 渲染弹层内容(全部只读节点,可聚焦性为零,不抢焦点) */
  function render() {
    popup.textContent = "";
    popup.classList.remove("hidden");
    popup.__owner = api;
    if (state.kind === "items" || state.kind === "name") {
      for (let i = 0; i < state.items.length; i++) {
        const it = state.items[i];
        const row = document.createElement("div");
        row.className = "cm-item" + (i === state.active ? " active" : "");
        row.dataset.index = String(i);
        row.dataset.kind = it.kind || state.mode || "name";
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", i === state.active ? "true" : "false");
        const nm = document.createElement("span");
        nm.className = "cm-name";
        nm.textContent = it.name;
        const sg = document.createElement("span");
        sg.className = "cm-sig";
        sg.textContent = it.sig || "";
        row.appendChild(nm);
        row.appendChild(sg);
        if (Array.isArray(it.aliases) && it.aliases.length) {
          const al = document.createElement("span");
          al.className = "cm-alias";
          al.textContent = "别名:" + it.aliases.join("、");
          row.appendChild(al);
        }
        if (it.desc) {
          const ds = document.createElement("span");
          ds.className = "cm-desc";
          ds.textContent = it.desc;
          row.appendChild(ds);
        }
        row.title = (it.name || "") + (it.desc ? " — " + it.desc : "") + " · Tab / 点击接受,Esc 取消";
        row.addEventListener("mousedown", (ev) => { ev.preventDefault(); accept(); });
        popup.appendChild(row);
      }
      if (state.mode === "unit") {
        const foot = document.createElement("div");
        foot.className = "cm-foot";
        foot.textContent = "单位补全:2 m 与 2 @m 都读作单位;要引用同名变量请写 2*m";
        popup.appendChild(foot);
      }
    } else {
      const it = state.items[0];
      const head = document.createElement("div");
      head.className = "cm-head";
      head.textContent = (it.desc ? it.desc + " · " : "") + "形参(Tab 关闭)";
      popup.appendChild(head);
      const row = document.createElement("div");
      row.className = "cm-item params";
      (it.params || []).forEach((p, idx) => {
        const slot = document.createElement("span");
        slot.className = "cm-slot" + (it.outputs && it.outputs[idx] ? " out" : "");
        slot.textContent = p + (it.outputs && it.outputs[idx] ? " ↦输出" : "");
        row.appendChild(slot);
      });
      popup.appendChild(row);
      const foot = document.createElement("div");
      foot.className = "cm-foot";
      foot.textContent = "待填项仅作提示,不会写入源码";
      popup.appendChild(foot);
    }
  }

  function position() {
    const m = measureCaretAt(ta, ta.selectionStart);
    const pw = popup.offsetWidth || 300;
    const ph = popup.offsetHeight || 80;
    let left = m.left;
    let top = m.top + m.lineHeight + 4;
    if (top + ph > m.viewportH - 8) top = Math.max(8, m.top - ph - 4);
    const maxLeft = window.innerWidth - pw - 8;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    if (left < 8) left = 8;
    popup.style.left = left + "px";
    popup.style.top = top + "px";
  }

  function moveActive(delta) {
    if (state.kind !== "items" && state.kind !== "name") return;
    state.active = (state.active + delta + state.items.length) % state.items.length;
    const rows = popup.querySelectorAll(".cm-item");
    rows.forEach((r, i) => {
      r.classList.toggle("active", i === state.active);
      try { r.setAttribute("aria-selected", i === state.active ? "true" : "false"); } catch (e) { /* stub */ }
    });
  }

  /* Tab / 点击接受:只替换当前不完整前缀;形参提示只关闭 */
  function accept() {
    if (!visible()) return false;
    if (state.kind === "items" || state.kind === "name") {
      const it = state.items[state.active];
      if (!it) return false;
      const end = Math.max(ta.selectionStart, state.prefixStart);
      const bmeta = BUILTINS[it.name];
      const insert = it.insert !== undefined
        ? it.insert
        : (bmeta && bmeta.insert !== undefined ? bmeta.insert : (it.name + (bmeta && bmeta.func ? "[" : "")));
      // 只替换 [prefixStart, caret) 当前前缀;光标后已有内容原样保留
      ta.setRangeText(insert, state.prefixStart, Math.min(end, ta.value.length), "end");
      hide();
      if (ctx.onEdit) ctx.onEdit();
      if (insert.endsWith("[")) handleInput(); // 紧接着显示形参提示
      return true;
    }
    hide();
    return true;
  }

  /* 键盘:返回 "accepted" | "dismissed" | "nav" | null(页面据此决定是否继续处理) */
  function handleKeydown(e) {
    // 输入法组合期间的任何键都不拦截(Enter/Tab/Esc 交给 IME 与页面提交逻辑)
    if (e && (e.isComposing || e.keyCode === 229 || ta.dataset.composing === "1")) return null;
    if (!visible()) return null;
    if (e.key === "Tab") { e.preventDefault(); return accept() ? "accepted" : null; }
    if (e.key === "Escape") { hide(); return "dismissed"; }
    if (state.kind !== "params" && e.key === "ArrowDown") { e.preventDefault(); moveActive(1); return "nav"; }
    if (state.kind !== "params" && e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); return "nav"; }
    if (e.key === "Enter") { hide(); return null; } // 回车默认提交原文,弹层让路
    return null;
  }

  ta.addEventListener("blur", () => { hide(); });
  ta.addEventListener("click", () => handleInput());
  ta.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(e.key)) handleInput();
  });
  // 输入法组合:期间不弹层;页面仍负责把组合文本写入 source 与提交
  ta.addEventListener("compositionstart", () => { ta.dataset.composing = "1"; hide(); });
  ta.addEventListener("compositionend", () => { ta.dataset.composing = "0"; });
  window.addEventListener("resize", () => { if (visible()) position(); });

  const api = { handleInput, handleKeydown, hide, isVisible: visible, accept };
  return api;
}
