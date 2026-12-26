const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
/*
 * Cairn Measure · completion.mjs 行为冒烟(node + 最小 DOM 桩)
 * 覆盖:键入 so 提示 solve、Tab 接受、自动跟出形参提示、Esc 收起、
 *       页面公式 f[ 形参提示与输出槽、回车不拦截。
 */
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function magicNode() {
  const t = function () {};
  return new Proxy(t, {
    get(_t, k) {
      if (k === Symbol.toPrimitive) return () => "";
      if (k === "then") return undefined;
      if (k === "classList") return { add() {}, remove() {}, toggle() { return true; }, contains() { return false; } };
      if (k === "style") return new Proxy({}, { get: () => "", set: () => true });
      if (k === "dataset") return {};
      if (k === "offsetWidth" || k === "offsetHeight") return 100;
      if (k === "querySelectorAll") return () => [];
      if (k === "children" || k === "childNodes") return [];
      if (k === "length") return 0;
      if (k === Symbol.iterator) return function* () {};
      return (...a) => magicNode();
    },
    set() { return true; },
    apply() { return magicNode(); },
  });
}
const computedStyle = new Proxy({}, { get: (_t, k) => (k === "fontSize" ? "14px" : k === "lineHeight" ? "26px" : "0px") });
globalThis.document = new Proxy({}, {
  get(_t, k) {
    if (k === "readyState") return "complete";
    if (k === "body") return magicNode();
    return (...a) => magicNode();
  },
});
globalThis.window = new Proxy(globalThis, {
  get(_t, k) {
    if (k === "innerWidth") return 1280;
    if (k === "innerHeight") return 800;
    if (k === "getComputedStyle") return () => computedStyle;
    if (k in globalThis) return globalThis[k];
    if (k === Symbol.toPrimitive) return () => "";
    if (k === "then") return undefined;
    return (...a) => magicNode();
  },
  has() { return true; },
});

function makeTa(initial) {
  return {
    value: initial || "",
    selectionStart: (initial || "").length,
    selectionEnd: (initial || "").length,
    listeners: {},
    style: {},
    dataset: {},
    addEventListener(k, fn) { (this.listeners[k] = this.listeners[k] || []).push(fn); },
    setRangeText(text, s, e) {
      this.value = this.value.slice(0, s) + text + this.value.slice(e);
      this.selectionStart = this.selectionEnd = s + text.length;
    },
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
    getBoundingClientRect() { return { left: 0, top: 0 }; },
    getComputedStyle: undefined,
    clientWidth: 400, scrollLeft: 0, scrollTop: 0,
  };
}

let pass = 0, failN = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; console.log("FAIL", name, extra === undefined ? "" : JSON.stringify(extra)); }
}

(async () => {
  const { attachCompletion, collectFormulas } = await import(__CM_URL("web/js/completion.mjs"));
  const ta = makeTa("so");
  const popup = magicNode();
  let edited = 0;
  const ctl = attachCompletion(ta, {
    popup: popup,
    getFormulas: () => collectFormulas([{ id: "d", source: "f3[x_,y_] := y = Solve[t^5+t^3==x,t]" }]),
    onEdit: () => { edited++; },
  });
  ctl.handleInput();
  ok(ctl.isVisible(), "so → popup visible");
  ok(ta.value === "so", "input untouched");
  // Tab 接受 → solve[ 且形参提示出现
  const r1 = ctl.handleKeydown({ key: "Tab", preventDefault() {} });
  ok(r1 === "accepted", "tab accepted", r1);
  ok(ta.value === "solve[", "inserted solve[", ta.value);
  ok(edited === 1, "onEdit fired");
  await delay(10);
  ok(ctl.isVisible(), "param hint after accept");
  // Esc 收起
  const r2 = ctl.handleKeydown({ key: "Escape", preventDefault() {} });
  ok(r2 === "dismissed", "esc dismissed", r2);
  ok(!ctl.isVisible(), "hidden after esc");
  // 页面公式形参:f3[
  ta.value = "f3["; ta.selectionStart = 3; ta.selectionEnd = 3;
  ctl.handleInput();
  ok(ctl.isVisible(), "f3[ → params popup");
  // 回车不拦截(返回 null,由页面提交原文)
  const r3 = ctl.handleKeydown({ key: "Enter", preventDefault() {} });
  ok(r3 === null, "enter not intercepted", r3);
  // 无触发时隐藏
  ta.value = "m = 81 +/- 0.3 g"; ta.selectionStart = ta.value.length;
  ctl.handleInput();
  ok(!ctl.isVisible(), "no popup for plain text");
  // collectFormulas 输出槽
  const fs = collectFormulas([{ id: "d", source: "f3[x_,y_] := y = Solve[t^5+t^3==x,t]" }]);
  ok(fs.length === 1 && fs[0].params[1].output === true && fs[0].params[0].output === false, "output slot detection");

  console.log(`\n=== completion 冒烟:通过 ${pass},失败 ${failN} ===`);
  process.exit(failN === 0 ? 0 : 1);
})().catch((e) => { console.log("CRASH:", e && e.stack || e); process.exit(1); });
