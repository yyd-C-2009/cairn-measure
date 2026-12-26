/*
 * Cairn Measure 0.1 · 补全引擎(completion.mjs)
 * ------------------------------------------------
 * 行为约定(需求 §06):
 *  - 键入 so 提示 solve(内置名忽略 ASCII 大小写);
 *  - 键入 f[ 显示该公式的形参,并突出输出槽(签名来自 formula 结果与页面定义);
 *  - 可选待填项只出现在提示中,绝不写入源码;
 *  - 点击或 Tab 接受,Esc 收起,回车默认提交原文(本引擎从不拦截回车);
 *  - 提示不抢焦点、不遮挡正在编辑的行(点击用 mousedown+preventDefault 保持焦点)。
 * 页面接入:
 *   const ctl = attachCompletion(textarea, { popup, getFormulas, onEdit });
 *   textarea 事件里调用 ctl.handleInput() 与 ctl.handleKeydown(e)。
 */

/* 内置名签名(输出槽:none;solve/each 等均为纯函数) */
export const BUILTINS = {
  solve: { params: ["方程", "未知量"], desc: "一至五次单变量实多项式求实根", func: true },
  each: { params: ["表达式", "索引", "次数"], desc: "按次数或范围遍历表达式", func: true },
  sqrt: { params: ["x"], desc: "平方根(量纲指数须为偶数)", func: true },
  sin: { params: ["x"], desc: "正弦(仅收无量纲弧度)", func: true },
  cos: { params: ["x"], desc: "余弦(仅收无量纲弧度)", func: true },
  pi: { params: null, desc: "圆周率 π", func: false },
};
export const builtinNames = Object.keys(BUILTINS);

const IDENT_RE = /[A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*/;

/* 从页面 cells 收集公式定义:name、形参(带输出标记)、定义所在 cell。
 * 输出形参 = 公式体内出现在赋值左侧的形参(页面侧粗略推断,真实签名以内核为准)。 */
export function collectFormulas(cells) {
  const out = [];
  if (!Array.isArray(cells)) return out;
  const headRe = /^\s*([A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*)\s*\[([^\]]*)\]\s*:=/;
  for (const c of cells) {
    const src = String((c && c.source) || "");
    const m = headRe.exec(src);
    if (!m) continue;
    const name = m[1];
    if (name.toLowerCase() in BUILTINS) continue;
    const params = m[2].split(",").map((s) => s.trim()).filter(Boolean).map((raw) => ({
      name: raw.replace(/_$/, ""),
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

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* ---------------- 光标坐标测量(镜像 div 法) ---------------- */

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

/* 返回光标相对视口的坐标(行底中心),用于弹层定位 */
export function measureCaret(ta) {
  const mir = ensureMirror(ta);
  const pos = ta.selectionStart;
  mir.textContent = "";
  mir.appendChild(document.createTextNode(ta.value.slice(0, pos)));
  const marker = document.createElement("span");
  marker.textContent = "\u200b"; // 零宽标记,量其位置
  mir.appendChild(marker);
  mir.appendChild(document.createTextNode(ta.value.slice(pos) || "."));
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

/* ---------------- 补全控制器 ---------------- */

export function attachCompletion(ta, ctx) {
  const state = {
    kind: null,        // "name" | "params" | null
    items: [],         // [{name, desc, params?}]
    active: 0,
    prefixStart: 0,    // 名称补全的替换起点(UTF-16)
    prefix: "",
  };
  const popup = ctx.popup;

  function visible() { return state.kind !== null && !popup.classList.contains("hidden"); }

  function hide() {
    state.kind = null;
    state.items = [];
    popup.classList.add("hidden");
    popup.textContent = "";
    if (popup.__owner === api) popup.__owner = null;
  }

  /* 触发判定:每次输入/光标移动后调用 */
  function handleInput() {
    if (ta.dataset.composing === "1") { hide(); return; }
    const text = ta.value;
    const caret = ta.selectionStart;
    // 1) f[ 形参提示:光标位于未闭合的 name[...] 内
    const call = findOpenCall(text, caret);
    if (call) {
      const info = lookupCallable(call.name);
      if (info && info.params) { showParams(info, call); return; }
    }
    // 2) 内置名前缀补全
    const before = text.slice(0, caret);
    const m = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(before); // 内置名仅 ASCII;中文用户名不做内置补全
    if (m && m[1].length >= 1 && !/^[0-9.]/.test(m[1])) {
      const prefix = m[1];
      const lower = prefix.toLowerCase();
      const names = builtinNames.filter((n) => n.toLowerCase().startsWith(lower) && n.toLowerCase() !== lower);
      if (names.length) {
        // 避免在形参位置误弹:形参提示优先,已在上面处理
        state.kind = "name";
        state.prefix = prefix;
        state.prefixStart = caret - prefix.length;
        state.active = 0;
        state.items = names.map((n) => {
          const b = BUILTINS[n];
          return { name: n, desc: b.desc, sig: b.params ? n + "[" + b.params.join(", ") + "]" : n };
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
    const formulas = ctx.getFormulas ? ctx.getFormulas() : [];
    const f = formulas.find((x) => x.name === name); // 用户名区分大小写
    if (f) return { name: f.name, params: f.params.map((p) => p.name), outputs: f.params.map((p) => p.output), builtin: false, desc: "页面定义的公式" };
    return null;
  }

  function showParams(info, call) {
    state.kind = "params";
    state.items = [{
      name: info.name,
      sig: info.name + "[" + info.params.join(", ") + "]",
      params: info.params,
      outputs: info.outputs || [],
      desc: info.desc,
    }];
    state.active = 0;
    render();
    position();
  }

  /* 光标是否在未闭合的 name[ … ] 内;返回 {name, bracketPos} */
  function findOpenCall(text, caret) {
    const upto = text.slice(0, caret);
    let depth = 0;
    for (let i = upto.length - 1; i >= 0; i--) {
      const ch = upto[i];
      if (ch === "]") depth++;
      else if (ch === "[") {
        if (depth === 0) {
          const m = /([A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*)$/.exec(upto.slice(0, i));
          if (!m) return null; // 标识符正则已排除数字开头(如 "2[" 不是调用)
          return { name: m[1], bracketPos: i };
        }
        depth--;
      } else if (ch === "\n" && depth === 0) {
        return null; // 深度为 0 时跨语句停止
      } else if (ch === "#" ) {
        return null; // 注释内不提示
      }
    }
    return null;
  }

  /* 渲染弹层内容(全部只读节点,可聚焦性为零,不抢焦点) */
  function render() {
    popup.textContent = "";
    popup.classList.remove("hidden");
    popup.__owner = api;
    if (state.kind === "name") {
      for (let i = 0; i < state.items.length; i++) {
        const it = state.items[i];
        const row = document.createElement("div");
        row.className = "cm-item" + (i === state.active ? " active" : "");
        row.dataset.index = String(i);
        const nm = document.createElement("span");
        nm.className = "cm-name";
        nm.textContent = it.name;
        const sg = document.createElement("span");
        sg.className = "cm-sig";
        sg.textContent = it.sig;
        row.appendChild(nm); row.appendChild(sg);
        row.addEventListener("mousedown", (ev) => { ev.preventDefault(); accept(); });
        popup.appendChild(row);
      }
    } else {
      const it = state.items[0];
      const head = document.createElement("div");
      head.className = "cm-head";
      head.textContent = it.desc + " · 形参(Tab 关闭)";
      popup.appendChild(head);
      const row = document.createElement("div");
      row.className = "cm-item params";
      it.params.forEach((p, idx) => {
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
    const m = measureCaret(ta);
    const pw = popup.offsetWidth || 300;
    const ph = popup.offsetHeight || 80;
    let left = m.left;
    let top = m.top + m.lineHeight + 4;
    if (top + ph > m.viewportH - 8) top = Math.max(8, m.top - ph - 4); // 下方放不下 → 移到光标上方,不遮挡编辑行
    const maxLeft = window.innerWidth - pw - 8;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    if (left < 8) left = 8;
    popup.style.left = left + "px";
    popup.style.top = top + "px";
  }

  function moveActive(delta) {
    if (state.kind !== "name") return;
    state.active = (state.active + delta + state.items.length) % state.items.length;
    const rows = popup.querySelectorAll(".cm-item");
    rows.forEach((r, i) => r.classList.toggle("active", i === state.active));
  }

  /* Tab / 点击接受:名称补全写入源码;形参提示只关闭 */
  function accept() {
    if (!visible()) return false;
    if (state.kind === "name") {
      const it = state.items[state.active];
      const end = ta.selectionStart;
      const insert = it.name + (BUILTINS[it.name] && BUILTINS[it.name].func ? "[" : "");
      ta.setRangeText(insert, state.prefixStart, end, "end");
      hide();
      if (ctx.onEdit) ctx.onEdit();
      if (insert.endsWith("[")) handleInput(); // 紧接着显示形参提示
    } else {
      hide();
    }
    return true;
  }

  /* 键盘:返回 "accepted" | "dismissed" | "nav" | null(页面据此决定是否继续处理) */
  function handleKeydown(e) {
    if (!visible()) return null;
    if (e.key === "Tab") { e.preventDefault(); return accept() ? "accepted" : null; }
    if (e.key === "Escape") { hide(); return "dismissed"; }
    if (state.kind === "name" && e.key === "ArrowDown") { e.preventDefault(); moveActive(1); return "nav"; }
    if (state.kind === "name" && e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); return "nav"; }
    if (e.key === "Enter") { hide(); return null; } // 回车默认提交原文,弹层让路
    return null;
  }

  ta.addEventListener("blur", () => { hide(); });
  ta.addEventListener("click", () => handleInput());
  ta.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(e.key)) handleInput();
  });
  window.addEventListener("resize", () => { if (visible()) position(); });

  const api = { handleInput, handleKeydown, hide, isVisible: visible, accept };
  return api;
}
