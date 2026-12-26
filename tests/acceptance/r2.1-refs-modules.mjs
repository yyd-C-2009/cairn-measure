// R2.1 标签/引用前端纯模块单元测试（Node，无浏览器）：web/js/r2-refs.mjs
// 运行：node tests/acceptance/r2.1-refs-modules.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const refs = await import("file://" + path.join(root, "web", "js", "r2-refs.mjs").replace(/\\/g, "/"));

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log("  PASS " + name);
  } else {
    failed += 1;
    console.error("  FAIL " + name + (detail === undefined ? "" : " — " + detail));
  }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const eqv = (name, actual, expected) => ok(name, eq(actual, expected), "got " + JSON.stringify(actual) + " expected " + JSON.stringify(expected));
const clone = (x) => JSON.parse(JSON.stringify(x));
function section(t) { console.log("\n== " + t + " =="); }
const T = (id, source, result, extra) => Object.assign({ id, source }, result ? { result } : {}, extra || {});

/* ========================= 名称校验 ========================= */

section("validLabelName / LABEL_KINDS");
eqv("LABEL_KINDS 与契约一致", refs.LABEL_KINDS, ["row", "formula", "result", "table", "chart", "layer"]);
for (const n of ["obs", "拟合", "表1", "a-b_c", "A1", "x", "-", "_", "123", "标签_2", "拟合-2026", "a1_B-2"]) {
  ok("合法标签名: " + n, refs.validLabelName(n).ok === true && refs.validLabelName(n).reason === "");
}
for (const n of ["", "   ", "a b", " fit x ", "a.b", "a/b", "a:b", "a+b", "a!b", "a,b", "a[b]", "a\"b", "a'b", "📈", "α", "Ａ", "é", "a\tb", "标\n签"]) {
  const v = refs.validLabelName(n);
  ok("拒绝非法标签名: " + JSON.stringify(n), v.ok === false && typeof v.reason === "string" && v.reason.length > 0);
}
ok("非字符串名拒绝（null）", refs.validLabelName(null).ok === false);
ok("非字符串名拒绝（undefined）", refs.validLabelName(undefined).ok === false);
ok("非字符串名拒绝（数字）", refs.validLabelName(123).ok === false);
ok("非字符串名拒绝（对象）", refs.validLabelName({}).ok === false);
{
  const a = refs.validLabelName("  fit  ");
  ok("首尾空白 trim 后可接受且 name 为 trim 结果", a.ok === true && a.name === "fit", JSON.stringify(a));
  const b = refs.validLabelName("\u3400");
  ok("CJK 扩展起点 U+3400 可接受", b.ok === true && b.name === "\u3400");
  const c = refs.validLabelName("\u9fff");
  ok("CJK 终点 U+9FFF 可接受", c.ok === true && c.name === "\u9fff");
  const d = refs.validLabelName("\ua000");
  ok("CJK 范围之外拒绝", d.ok === false);
  const e = refs.validLabelName("a\u3000b");
  ok("全角空格（非首尾）拒绝", e.ok === false);
  const f = refs.validLabelName("\u3000fit\u3000");
  ok("全角空白在首尾也 trim", f.ok === true && f.name === "fit", JSON.stringify(f));
}

/* ========================= 规范化 ========================= */

section("normalizeLabels");
{
  const raw = [
    null,
    "x",
    { id: "l1", name: " obs ", target: { cellId: "c1", kind: "table", extra: 1 }, origin: "expr", junk: 2 },
    { id: "l2", name: "r1", target: { cellId: "c1", kind: "row" } },
    { id: "l3", name: "lay", target: { cellId: "c2", kind: "layer", layerId: "u_1" } },
    { id: "l4", name: "orphan", target: { cellId: "cGONE", kind: "chart" }, origin: "editor" },
    { id: "l5", name: "bad name", target: { cellId: "c1", kind: "row" } },
    { id: "l6", name: "badkind", target: { cellId: "c1", kind: "bogus" } },
    { id: "l7", name: "layernolayer", target: { cellId: "c2", kind: "layer" } },
    { id: "l8", name: "layermissing", target: { cellId: "c2", kind: "layer", layerId: "" } },
    { id: "l9", name: "nojunk", target: { cellId: "c1", kind: "row", layerId: "u_9" } },
    { id: "l1", name: "dupId", target: { cellId: "c1", kind: "row" } },
    { id: "l10", name: "obs", target: { cellId: "c1", kind: "row" } },
    { id: "", name: "emptyid", target: { cellId: "c1", kind: "row" } },
    { id: "l11", name: "nocell", target: { cellId: "", kind: "row" } },
    { id: "l12", name: "notarget", target: null },
    { id: "l13", name: "wizard", target: { cellId: "c1", kind: "row" }, origin: "wizard" },
    { id: "l14", name: "\u3400x", target: { cellId: "c1", kind: "result" }, origin: "" },
  ];
  const before = clone(raw);
  const out = refs.normalizeLabels(raw);
  eqv("规范化后的标签", out, [
    { id: "l1", name: "obs", target: { cellId: "c1", kind: "table" }, origin: "expr" },
    { id: "l2", name: "r1", target: { cellId: "c1", kind: "row" }, origin: "editor" },
    { id: "l3", name: "lay", target: { cellId: "c2", kind: "layer", layerId: "u_1" }, origin: "editor" },
    { id: "l4", name: "orphan", target: { cellId: "cGONE", kind: "chart" }, origin: "editor" },
    // 目标字段不全/未知 kind/非法名：保留（不丢数据），由 computeNumbering 标失效
    { id: "l5", name: "bad name", target: { cellId: "c1", kind: "row" }, origin: "editor" },
    { id: "l6", name: "badkind", target: { cellId: "c1", kind: "bogus" }, origin: "editor" },
    { id: "l7", name: "layernolayer", target: { cellId: "c2", kind: "layer" }, origin: "editor" },
    { id: "l8", name: "layermissing", target: { cellId: "c2", kind: "layer", layerId: "" }, origin: "editor" },
    { id: "l9", name: "nojunk", target: { cellId: "c1", kind: "row", layerId: "u_9" }, origin: "editor" },
    { id: "l11", name: "nocell", target: { cellId: "", kind: "row" }, origin: "editor" },
    { id: "l12", name: "notarget", target: { cellId: "", kind: "" }, origin: "editor" },
    { id: "l13", name: "wizard", target: { cellId: "c1", kind: "row" }, origin: "editor" },
    { id: "l14", name: "\u3400x", target: { cellId: "c1", kind: "result" }, origin: "editor" },
  ]);
  ok("normalizeLabels 不修改入参", eq(raw, before));
  eqv("非法 labels 形状 → []", refs.normalizeLabels(null), []);
  eqv("labels 为对象 → []", refs.normalizeLabels({ id: "x" }), []);
  eqv("空数组 → []", refs.normalizeLabels([]), []);
  eqv("空名标签被忽略（无法被引用）", refs.normalizeLabels([{ id: "e", name: "   ", target: { cellId: "c1", kind: "row" } }]), []);
  eqv("非对象条目被忽略", refs.normalizeLabels([null, "x", 5]), []);
  ok("孤立标签（目标单元格不存在）保留", out.some((l) => l.id === "l4"));
  ok("非法字符名标签保留（由编号标 标签名不合法）", out.some((l) => l.id === "l5" && l.name === "bad name"));
  ok("未知 kind 标签保留（由编号标 未知的标签对象类型）", out.some((l) => l.id === "l6" && l.target.kind === "bogus"));
  ok("layer 缺 layerId 标签保留（不丢数据）", out.some((l) => l.id === "l7") && out.find((l) => l.id === "l7").target.layerId === undefined);
  ok("layer 空 layerId 保留", out.some((l) => l.id === "l8") && out.find((l) => l.id === "l8").target.layerId === "");
  ok("字符串 layerId 原样保留（不因 kind 非 layer 丢弃）", out.find((l) => l.id === "l9").target.layerId === "u_9");
  ok("部分 target 字段保留并补空串", (() => {
    const a = out.find((l) => l.id === "l11");
    const b = out.find((l) => l.id === "l12");
    return a && a.target.cellId === "" && a.target.kind === "row" && b && b.target.cellId === "" && b.target.kind === "";
  })());
  ok("重复 id 保留先出现者", out.filter((l) => l.id === "l1").length === 1 && out.find((l) => l.id === "l1").name === "obs");
  ok("重复 name 保留先出现者", out.filter((l) => l.name === "obs").length === 1 && out.find((l) => l.name === "obs").id === "l1");
  ok("未知 origin 归为 editor", out.find((l) => l.id === "l13").origin === "editor");
  ok("空 origin 归为 editor", out.find((l) => l.id === "l14").origin === "editor");
  ok("origin:'expr' 保留（不强制改）", out.find((l) => l.id === "l1").origin === "expr");
}

section("normalizeCaptions / normalizeRefBindings / normalizeDocRefs");
{
  const raw = { c1: "见图 ref[\"fit\"]", c2: "", c3: 5, c4: null, c5: { x: 1 }, "": "emptykey" };
  const before = clone(raw);
  eqv("captions 只保留字符串值", refs.normalizeCaptions(raw), { c1: "见图 ref[\"fit\"]", c2: "" });
  ok("normalizeCaptions 不修改入参", eq(raw, before));
  eqv("captions 非对象 → {}", refs.normalizeCaptions(null), {});
  eqv("captions 数组 → {}", refs.normalizeCaptions(["a"]), {});

  const rb = {
    "caption:c1": [{ name: " fit ", labelId: "lbl_fit" }, { name: "obs", labelId: null }, { name: "x" }, null, "bad", { labelId: "lbl_q", extra: 1 }],
    "src:c2": [{ name: "fit", labelId: "" }, { name: "fit", labelId: "lbl_gone" }],
    "caption:c3": [],
    "caption:c4": "not-an-array",
    "caption:c5": null,
    "": [{ name: "a", labelId: "lbl_a" }],
  };
  const rbBefore = clone(rb);
  const out = refs.normalizeRefBindings(rb);
  eqv("captions 规范化绑定", out["caption:c1"], [
    { name: "fit", labelId: "lbl_fit" },
    { name: "obs", labelId: null },
    { name: "x", labelId: null },
    { name: "", labelId: null },
    { name: "", labelId: null },
    { name: "", labelId: "lbl_q" },
  ]);
  eqv("空 labelId 归 null", out["src:c2"], [{ name: "fit", labelId: null }, { name: "fit", labelId: "lbl_gone" }]);
  eqv("空数组保留", out["caption:c3"], []);
  ok("非数组块忽略", out["caption:c4"] === undefined && out["caption:c5"] === undefined);
  ok("空 key 忽略", out[""] === undefined);
  ok("失效 labelId 保留", out["src:c2"][1].labelId === "lbl_gone");
  ok("normalizeRefBindings 不修改入参", eq(rb, rbBefore));
  eqv("refBindings 非对象 → {}", refs.normalizeRefBindings(null), {});
  eqv("refBindings 数组 → {}", refs.normalizeRefBindings([]), {});

  const doc = {
    schema: 1,
    title: "t",
    cells: [{ id: "c1", source: "x = 1" }],
    settings: { tableUI: { keep: true } },
    labels: [{ id: "l1", name: "obs", target: { cellId: "c1", kind: "row" } }],
    captions: { c1: "见 ref[\"obs\"]" },
    refBindings: { "caption:c1": [{ name: "obs", labelId: "l1" }] },
    view: { scroll: 1 },
  };
  const docBefore = clone(doc);
  const nr = refs.normalizeDocRefs(doc);
  eqv("normalizeDocRefs 只返回三个字段", Object.keys(nr), ["labels", "captions", "refBindings"]);
  eqv("normalizeDocRefs labels", nr.labels.length, 1);
  eqv("normalizeDocRefs captions", nr.captions, { c1: "见 ref[\"obs\"]" });
  eqv("normalizeDocRefs bindings", nr.refBindings, { "caption:c1": [{ name: "obs", labelId: "l1" }] });
  ok("normalizeDocRefs 不修改入参", eq(doc, docBefore));
  nr.labels.push({ id: "x" });
  nr.captions.c1 = "changed";
  nr.refBindings["caption:c1"].push({ name: "y", labelId: null });
  ok("normalizeDocRefs 返回副本（labels/captions/bindings 与 doc 隔离）", eq(doc, docBefore));
  eqv("normalizeDocRefs(null) → 空三件套", refs.normalizeDocRefs(null), { labels: [], captions: {}, refBindings: {} });
  eqv("normalizeDocRefs({}) → 空三件套", refs.normalizeDocRefs({}), { labels: [], captions: {}, refBindings: {} });
}

/* ========================= token 解析 ========================= */

section("parseRefTokens");
{
  const text = '见ref["fit"]，另 ref[ \'obs\' ]；ref ["spaced"]。myref["no1"] xref["no2"] sub_ref["no3"] ref2["no4"] obj.ref["no5"] refx["no6"]';
  const toks = refs.parseRefTokens(text);
  eqv("token 名字序列", toks.map((t) => t.name), ["fit", "obs", "spaced"]);
  eqv("token 下标连续", toks.map((t) => t.index), [0, 1, 2]);
  ok("token start/end/raw 与原文一致", toks.every((t) => text.slice(t.start, t.end) === t.raw && t.raw.startsWith("ref")));
  ok("中文紧邻 ref 被识别", toks[0].start === text.indexOf('ref["fit"]'));
  eqv("单引号 token", toks[1].raw, "ref[ 'obs' ]");
  eqv("ref 与 [ 之间有空格也可识别", toks[2].raw, 'ref ["spaced"]');
  ok("不匹配 myref", !toks.some((t) => t.name === "no1"));
  ok("不匹配 xref", !toks.some((t) => t.name === "no2"));
  ok("不匹配 sub_ref", !toks.some((t) => t.name === "no3"));
  ok("不匹配 ref2", !toks.some((t) => t.name === "no4"));
  ok("不匹配 obj.ref", !toks.some((t) => t.name === "no5"));
  ok("不匹配 refx", !toks.some((t) => t.name === "no6"));

  const inner = refs.parseRefTokens('ref[" fit "]');
  ok("名字 trim 且 nameStart/nameEnd 指向 trim 后内容", inner.length === 1 && inner[0].name === "fit" && 'ref[" fit "]'.slice(inner[0].nameStart, inner[0].nameEnd) === "fit");
  ok("nameStart/nameEnd 在引号内", inner[0].nameStart === 6 && inner[0].nameEnd === 9, JSON.stringify(inner[0]));
  ok("quote 字段记录引号风格", inner[0].quote === '"' && refs.parseRefTokens("ref['a']")[0].quote === "'");

  const multi = refs.parseRefTokens("ref[\"a\"]ref['b'] ref[\"a-b_c\"] ref[\"中文\"]");
  eqv("连续/多形态 token 名字", multi.map((t) => t.name), ["a", "b", "a-b_c", "中文"]);
  ok("相邻 token 的 raw 不重叠", multi[0].end === multi[1].start);

  eqv("不闭合引号不匹配", refs.parseRefTokens('ref["oops]'), []);
  eqv("未加引号不匹配", refs.parseRefTokens("ref[x]"), []);
  eqv("引号不配对不匹配", refs.parseRefTokens("ref['a\"]"), []);
  eqv("缺右括号不匹配", refs.parseRefTokens('ref["a"'), []);
  eqv("ref 与 [ 之间有换行不匹配", refs.parseRefTokens('ref\n["a"]'), []);
  eqv("空名字也构成 token", refs.parseRefTokens('ref[""]').map((t) => t.name), [""]);
  eqv("空名字带空白", refs.parseRefTokens('ref[   ""   ]').map((t) => t.name), [""]);
  eqv("空文本 → []", refs.parseRefTokens(""), []);
  eqv("null → []", refs.parseRefTokens(null), []);
  ok("label 包装内的 ref 也算（不做字符串避让）", refs.parseRefTokens('label["x", ref["fit"]]').map((t) => t.name).join() === "fit");
  ok("计算源码里的 ref 也算", refs.parseRefTokens('curve[ref["fit"], {t^2}]').length === 1);
  ok("注释里的 ref 也算", refs.parseRefTokens('# 见 ref["fit"]').length === 1);
  eqv("出现在引号文本里的 ref[...] 也照样匹配（不做字符串避让）", refs.parseRefTokens('x = "pre ref["inner"] post" 与 \'单引号 ref["two"]\'').map((t) => t.name), ["inner", "two"]);
  ok("tokens 不共享状态（多次调用一致）", eq(refs.parseRefTokens('ref["a"] ref["b"]'), refs.parseRefTokens('ref["a"] ref["b"]')));
}

/* ========================= 绑定对齐 ========================= */

section("reconcileBindings");
{
  const labels = [
    { id: "lbl_obs", name: "obs", target: { cellId: "c1", kind: "table" } },
    { id: "lbl_fit", name: "fit", target: { cellId: "c2", kind: "chart" } },
    { id: "lbl_model", name: "model", target: { cellId: "c2", kind: "chart" } },
  ];
  const old = [{ name: "fit", labelId: "lbl_old" }];
  eqv("同名同位保留旧 labelId（即使旧 id 失效、存在同名新标签）", refs.reconcileBindings('ref["fit"]', old, labels), [{ name: "fit", labelId: "lbl_old" }]);
  eqv(
    "名字改变 → 按新名字查找当前标签",
    refs.reconcileBindings('ref["model"]', old, labels),
    [{ name: "model", labelId: "lbl_model" }]
  );
  eqv(
    "名字改变但无同名标签 → labelId null",
    refs.reconcileBindings('ref["nope"]', old, labels),
    [{ name: "nope", labelId: null }]
  );
  eqv(
    "位置 0 旧名不同 → 按名重绑；没有旧绑定的新 token 按名绑定",
    refs.reconcileBindings('ref["obs"] A ref["fit"]', [{ name: "fit", labelId: "lbl_old_fit" }], labels),
    [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_fit" }]
  );
  eqv(
    "同位同名保留旧 id（前面插入不同名 token 时，旧绑定留在原位置）",
    refs.reconcileBindings('新 ref["fit"] A ref["obs"]', [{ name: "fit", labelId: "lbl_old_fit" }], labels),
    [{ name: "fit", labelId: "lbl_old_fit" }, { name: "obs", labelId: "lbl_obs" }]
  );
  eqv(
    "交换顺序：按名字重绑",
    refs.reconcileBindings('ref["fit"] ref["obs"]', [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_fit" }], labels),
    [{ name: "fit", labelId: "lbl_fit" }, { name: "obs", labelId: "lbl_obs" }]
  );
  eqv(
    "两个同名 token 各自保留原 id（按位置）",
    refs.reconcileBindings('ref["fit"] ref["fit"]', [{ name: "fit", labelId: "lbl_a" }, { name: "fit", labelId: "lbl_b" }], labels),
    [{ name: "fit", labelId: "lbl_a" }, { name: "fit", labelId: "lbl_b" }]
  );
  eqv(
    "旧绑定 labelId=null → 同名标签出现后升级为显式 id（前向引用）",
    refs.reconcileBindings('ref["fit"]', [{ name: "fit", labelId: null }], labels),
    [{ name: "fit", labelId: "lbl_fit" }]
  );
  eqv(
    "旧绑定 labelId=null 且无同名标签 → 仍 null",
    refs.reconcileBindings('ref["later"]', [{ name: "later", labelId: null }], labels),
    [{ name: "later", labelId: null }]
  );
  eqv(
    "旧绑定多于 token：多余丢弃",
    refs.reconcileBindings('ref["fit"]', [{ name: "fit", labelId: "lbl_fit" }, { name: "obs", labelId: "lbl_obs" }], labels),
    [{ name: "fit", labelId: "lbl_fit" }]
  );
  eqv(
    "token 多于旧绑定：新 token 按名绑定",
    refs.reconcileBindings('ref["fit"] ref["model"]', [{ name: "fit", labelId: "lbl_fit" }], labels),
    [{ name: "fit", labelId: "lbl_fit" }, { name: "model", labelId: "lbl_model" }]
  );
  eqv(
    "旧绑定缺 name 但有 labelId 的修复场景：保留 id",
    refs.reconcileBindings('ref["fit"]', [{ labelId: "lbl_keep" }], labels),
    [{ name: "fit", labelId: "lbl_keep" }]
  );
  eqv("raw labels 入参也可", refs.reconcileBindings('ref["obs"]', [], labels.map((l) => Object.assign({}, l, { origin: "expr" }))), [{ name: "obs", labelId: "lbl_obs" }]);
  ok("旧绑定数组不被修改", (() => {
    const o = [{ name: "fit", labelId: "lbl_old" }];
    refs.reconcileBindings('ref["model"]', o, labels);
    return eq(o, [{ name: "fit", labelId: "lbl_old" }]);
  })());
  eqv("null 文本 → []", refs.reconcileBindings(null, old, labels), []);
  eqv("空标签表 → 全部 null", refs.reconcileBindings('ref["fit"]', [], []), [{ name: "fit", labelId: null }]);
}

/* ========================= 编号 fixtures ========================= */

const mainCells = [
  { id: "c1", source: "y = {0,1.1,3.9,_,16.2}" },
  { id: "c2", source: "it = t in 0..4" },
  {
    id: "c3",
    source: 'label["obs",table[\n  t in 0..4\n  y[t+1]\n]]',
    result: { kind: "table", rowKeys: ["1", "2", "3", "4"], columns: [] },
  },
  {
    id: "c4",
    source: 'label["fit",scatter[t,y[t+1],it]]',
    result: {
      kind: "scatter",
      chart_kind: "scatter",
      curves: [{ id: "c4:plot:0", name: "sin(t)" }, { id: "c4:plot:1", name: "cos(t)" }],
    },
  },
  {
    id: "c5",
    source: 'curve[ref["fit"],{t^2,1.01*t^2}]',
    result: {
      kind: "scatter",
      chart_kind: "curve",
      curves: [{ id: "c5:curve:0", name: "t^2", expr: "t^2" }, { id: "c5:curve:1", name: "t^3", expr: "t^3" }],
    },
  },
  {
    id: "c6",
    source: "plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]",
    result: { kind: "scatter", chart_kind: "plot", curves: [] },
  },
  { id: "c7", source: "f[x_] := x^2", result: { kind: "formula", signature: "f[x_] = x^2" } },
  { id: "c8", source: "f[2]", result: { kind: "int", value: "4" } },
  { id: "c9", source: "" },
];
const mainLabels = [
  { id: "lbl_obs", name: "obs", target: { cellId: "c3", kind: "table" }, origin: "expr" },
  { id: "lbl_fit", name: "fit", target: { cellId: "c4", kind: "chart" }, origin: "expr" },
  { id: "lbl_trace", name: "trace", target: { cellId: "c5", kind: "chart" } },
  { id: "lbl_wave", name: "wave", target: { cellId: "c6", kind: "chart" } },
  { id: "lbl_fx", name: "fx", target: { cellId: "c7", kind: "formula" } },
  { id: "lbl_val", name: "val", target: { cellId: "c8", kind: "result" } },
  { id: "lbl_res3", name: "res3", target: { cellId: "c3", kind: "result" } },
  { id: "lbl_r3", name: "r3", target: { cellId: "c3", kind: "row" } },
  { id: "lbl_r9", name: "r9", target: { cellId: "c9", kind: "row" } },
  { id: "lbl_fitU", name: "fitU", target: { cellId: "c4", kind: "layer", layerId: "u_1" } },
  { id: "lbl_fitU2", name: "fitU2", target: { cellId: "c4", kind: "layer", layerId: "u_2" } },
  { id: "lbl_core0", name: "core0", target: { cellId: "c4", kind: "layer", layerId: "c4:plot:0" } },
  { id: "lbl_core1", name: "core1", target: { cellId: "c4", kind: "layer", layerId: "c4:plot:1" } },
  { id: "lbl_c5l", name: "c5l", target: { cellId: "c5", kind: "layer", layerId: "c5:curve:0" } },
  { id: "lbl_removedL", name: "removedL", target: { cellId: "c5", kind: "layer", layerId: "c5:curve:1" } },
  { id: "lbl_missingL", name: "missingL", target: { cellId: "c4", kind: "layer", layerId: "u_9" } },
  { id: "lbl_onTableL", name: "onTableL", target: { cellId: "c3", kind: "layer", layerId: "u_1" } },
  { id: "lbl_deletedL", name: "deletedL", target: { cellId: "cX", kind: "layer", layerId: "u_1" } },
  { id: "lbl_badTable", name: "badTable", target: { cellId: "c8", kind: "table" } },
  { id: "lbl_badChart", name: "badChart", target: { cellId: "c8", kind: "chart" } },
  { id: "lbl_badFormula", name: "badFormula", target: { cellId: "c8", kind: "formula" } },
  { id: "lbl_res9", name: "res9", target: { cellId: "c9", kind: "result" } },
  { id: "lbl_orphan", name: "orphan", target: { cellId: "cX", kind: "row" } },
];
const mainSettings = {
  tableUI: { keep: true },
  scatterUI: {
    c4: {
      layers: [
        { id: "u_1", name: "拟合", expr: "a*t^2", color: "#1f6feb", style: "solid", hidden: false },
        { id: "u_2", name: "", expr: "b*t" },
      ],
      layerOverrides: { "c4:plot:0": { name: "实测拟合" } },
    },
    c5: {
      layerOverrides: { "c5:curve:0": { name: "二次模型" }, "c5:curve:1": { removed: true, name: "已移除" } },
    },
  },
};
const mainDoc = { cells: mainCells, labels: mainLabels, settings: mainSettings };

/* ========================= 编号 ========================= */

section("computeNumbering：主 fixture（有结果）");
{
  const before = clone(mainDoc);
  const n = refs.computeNumbering(mainCells, mainDoc);
  const get = (id) => n[id];
  ok("返回普通对象，key 为全部合法 labelId", Object.keys(n).length === mainLabels.length && !(n instanceof Map));
  const val = (id) => (n[id] && n[id].valid ? n[id].text : "!" + (n[id] ? n[id].reason : "MISSING"));
  eqv("table → 表 1", val("lbl_obs"), "表 1");
  eqv("chart → 图 1", val("lbl_fit"), "图 1");
  eqv("第二张图（curve）→ 图 2", val("lbl_trace"), "图 2");
  eqv("第三张图（plot）→ 图 3", val("lbl_wave"), "图 3");
  eqv("formula → 公式 1", val("lbl_fx"), "公式 1");
  eqv("result 按有结果行计数（c3=1,c4=2,c5=3,c6=4,c7=5,c8=6）", val("lbl_val"), "结果 6");
  eqv("c3 的结果 → 结果 1", val("lbl_res3"), "结果 1");
  eqv("row → 行 3", val("lbl_r3"), "行 3");
  eqv("空行也占行号 → 行 9", val("lbl_r9"), "行 9");
  eqv("UI 图层 → 图 1 · 拟合", val("lbl_fitU"), "图 1 · 拟合");
  eqv("UI 图层名空 → 用 expr → 图 1 · b*t", val("lbl_fitU2"), "图 1 · b*t");
  eqv("核心层 + layerOverrides 改名 → 图 1 · 实测拟合", val("lbl_core0"), "图 1 · 实测拟合");
  eqv("核心层默认名来自 result.curves → 图 1 · cos(t)", val("lbl_core1"), "图 1 · cos(t)");
  eqv("第二张图的图层：所属图编号 → 图 2 · 二次模型", val("lbl_c5l"), "图 2 · 二次模型");
  eqv("removed 覆盖 → 失效", val("lbl_removedL"), "!图层已删除");
  eqv("不存在的图层 → 失效", val("lbl_missingL"), "!图层已删除");
  eqv("图层标签指向表格 → 失效", val("lbl_onTableL"), "!目标不再是图形");
  eqv("图层标签目标行删除 → 失效", val("lbl_deletedL"), "!目标行已删除");
  eqv("表格标签指向 int 结果 → 目标不再是表格", val("lbl_badTable"), "!目标不再是表格");
  eqv("图形标签指向 int 结果 → 目标不再是图形", val("lbl_badChart"), "!目标不再是图形");
  eqv("公式标签指向 int 结果 → 目标不再是公式", val("lbl_badFormula"), "!目标不再是公式");
  eqv("结果标签指向无结果行 → 目标尚未求值", val("lbl_res9"), "!目标尚未求值");
  eqv("孤立行标签 → 目标行已删除", val("lbl_orphan"), "!目标行已删除");

  const u = get("lbl_fitU");
  eqv("layer 条目的 number = 所属图编号，layerName 单独给出", [u.number, u.layerName, u.kind, u.cellId, u.layerId, u.labelId, u.name, u.reason], [1, "拟合", "layer", "c4", "u_1", "lbl_fitU", "fitU", ""]);
  eqv("table 条目形状", [get("lbl_obs").valid, get("lbl_obs").kind, get("lbl_obs").number, get("lbl_obs").text, get("lbl_obs").cellId, get("lbl_obs").layerId, get("lbl_obs").reason], [true, "table", 1, "表 1", "c3", "", ""]);
  eqv("无效条目：number=null、text=\"\"、reason 可读", [get("lbl_removedL").valid, get("lbl_removedL").number, get("lbl_removedL").text, get("lbl_removedL").kind, get("lbl_removedL").layerId], [false, null, "", "layer", "c5:curve:1"]);
  ok("computeNumbering 不修改 cells/doc", eq(mainDoc, before) && eq(mainCells, before.cells));
}

section("computeNumbering：重排只改编号，ID 不变");
{
  const order = ["c5", "c3", "c6", "c4", "c8", "c1", "c2", "c7", "c9"];
  const byId = new Map(mainCells.map((c) => [c.id, c]));
  const reordered = order.map((id) => byId.get(id));
  const n = refs.computeNumbering(reordered, mainDoc);
  const val = (id) => (n[id] && n[id].valid ? n[id].text : "!" + (n[id] ? n[id].reason : "MISSING"));
  eqv("重排后 chart 编号：c5=图1,c6=图2,c4=图3", [val("lbl_trace"), val("lbl_wave"), val("lbl_fit"), val("lbl_fitU")], ["图 1", "图 2", "图 3", "图 3 · 拟合"]);
  eqv("重排后 table 仍为表 1（c3）", val("lbl_obs"), "表 1");
  eqv("重排后 row 编号改变：c3 → 行 2；c9 仍行 9", [val("lbl_r3"), val("lbl_r9")], ["行 2", "行 9"]);
  eqv("重排后 formula 公式 1（c7）", val("lbl_fx"), "公式 1");
  eqv("重排后 result 按新顺序：c8 是第 5 个有结果行（c5,c3,c6,c4,c8,c7）", val("lbl_val"), "结果 5");
  eqv("c3 结果为第 2 个", val("lbl_res3"), "结果 2");
  eqv("标签 ID（key）集合不变", Object.keys(n).sort(), mainLabels.map((l) => l.id).sort());
  eqv("labels 中 id/name/target 不变（重排不改标签）", mainLabels.map((l) => [l.id, l.name, l.target.cellId]), before_labels(mainLabels));
  function before_labels(ls) { return ls.map((l) => [l.id, l.name, l.target.cellId]); }
}

section("computeNumbering：多表多图独立计数 & 结果计数");
{
  const cells = [
    T("t1", 'label["ta", table[t in 0..1\n t]]', { kind: "table" }),
    T("g1", 'label["ca", scatter[t,t^2,t in 0..1]]', { kind: "scatter" }),
    T("t2", "table[t in 0..2\n t]", { kind: "table" }),
    T("g2", "plot[{sin[t]},t in 0..3]", { kind: "scatter" }),
    T("g3", "curve[ref[\"ca\"],{t^3}]", { kind: "scatter" }),
    T("t3", "table[t in 0..0\n t]", { kind: "table" }),
  ];
  const labels = [
    { id: "lta", name: "ta", target: { cellId: "t1", kind: "table" } },
    { id: "ltb", name: "tb", target: { cellId: "t2", kind: "table" } },
    { id: "ltc", name: "tc", target: { cellId: "t3", kind: "table" } },
    { id: "lca", name: "ca", target: { cellId: "g1", kind: "chart" } },
    { id: "lcb", name: "cb", target: { cellId: "g2", kind: "chart" } },
    { id: "lcc", name: "cc", target: { cellId: "g3", kind: "chart" } },
  ];
  const n = refs.computeNumbering(cells, { labels });
  eqv("表 1/2/3 按顺序", [n.lta.text, n.ltb.text, n.ltc.text], ["表 1", "表 2", "表 3"]);
  eqv("图 1/2/3 按顺序", [n.lca.text, n.lcb.text, n.lcc.text], ["图 1", "图 2", "图 3"]);
  const onlyTables = cells.slice(0, 3);
  const n2 = refs.computeNumbering(onlyTables, { labels });
  ok("缺少后续单元格时目标删除", n2.lta.valid && n2.ltb.valid && !n2.ltc.valid && n2.ltc.reason === "目标行已删除", JSON.stringify([n2.lta.valid, n2.ltb.valid, n2.ltc.valid, n2.ltc.reason]));
  eqv("无 labels → {}", refs.computeNumbering(cells, {}), {});
  eqv("cells 省略时用 doc.cells", (() => {
    const nx = refs.computeNumbering(null, { cells: cells, labels: labels });
    return [nx.lta.text, nx.lcc.text];
  })(), ["表 1", "图 3"]);
}

section("computeNumbering：run 前源码回退（前向引用/前向编号）");
{
  const cells = [
    { id: "a1", source: 'label["obs",table[\n  t in 0..4\n  y[t+1]\n]]' },
    { id: "a2", source: 'label["fit",scatter[t,y[t+1],it]]' },
    { id: "a3", source: "plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]" },
    { id: "a4", source: 'curve[ref["fit"],{t^2}]' },
    { id: "a5", source: "f[x_] := x^2" },
    { id: "a6", source: "# table[x]\n# f[x_] := x^2\n# plot[t]" },
    { id: "a7", source: "y = {0,1,2}" },
    { id: "a8", source: 'label["labf", f[x_] := x^2]' },
    { id: "a9", source: "x = 1 + 2" },
    { id: "a10", source: "" },
    { id: "a11", source: 'y = label["lobs2", table[t in 0..1\n t]]' },
  ];
  const labels = [
    { id: "lobs", name: "obs", target: { cellId: "a1", kind: "table" } },
    { id: "lfit", name: "fit", target: { cellId: "a2", kind: "chart" } },
    { id: "lp", name: "p", target: { cellId: "a3", kind: "chart" } },
    { id: "lc", name: "c", target: { cellId: "a4", kind: "chart" } },
    { id: "lf", name: "f", target: { cellId: "a5", kind: "formula" } },
    { id: "lf2", name: "f2", target: { cellId: "a8", kind: "formula" } },
    { id: "lobs2", name: "obs2", target: { cellId: "a11", kind: "table" } },
    { id: "lwT", name: "wT", target: { cellId: "a7", kind: "table" } },
    { id: "lwC", name: "wC", target: { cellId: "a7", kind: "chart" } },
    { id: "lwF", name: "wF", target: { cellId: "a7", kind: "formula" } },
    { id: "lrW", name: "rW", target: { cellId: "a7", kind: "result" } },
    { id: "lcmtT", name: "cmtT", target: { cellId: "a6", kind: "table" } },
    { id: "lcmtF", name: "cmtF", target: { cellId: "a6", kind: "formula" } },
    { id: "lpy", name: "py", target: { cellId: "a9", kind: "chart" } },
    { id: "lrow8", name: "row8", target: { cellId: "a8", kind: "row" } },
    { id: "lrow10", name: "row10", target: { cellId: "a10", kind: "row" } },
  ];
  const doc = { cells, labels };
  const n = refs.computeNumbering(cells, doc);
  const val = (id) => (n[id] && n[id].valid ? n[id].text : "!" + (n[id] ? n[id].reason : "MISSING"));
  eqv("未 run 时 label[..,table] → 表 1", val("lobs"), "表 1");
  eqv("未 run 时 label[..,scatter] → 图 1", val("lfit"), "图 1");
  eqv("未 run 时 plot → 图 2", val("lp"), "图 2");
  eqv("未 run 时 curve → 图 3", val("lc"), "图 3");
  eqv("未 run 时 := 公式 → 公式 1", val("lf"), "公式 1");
  eqv("未 run 时 label[.., f[x_] := …] → 公式 2", val("lf2"), "公式 2");
  eqv("赋值包裹的 label[..,table] 也识别 → 表 2", val("lobs2"), "表 2");
  eqv("纯注释单元格的 table/plot/:= 不算表格/图形/公式", [val("lcmtT"), val("lcmtF"), val("lpy")], ["!目标尚未求值", "!目标尚未求值", "!目标尚未求值"]);
  eqv("无 result 的普通行：table/chart/formula → 目标尚未求值", [val("lwT"), val("lwC"), val("lwF"), val("lrW")], ["!目标尚未求值", "!目标尚未求值", "!目标尚未求值", "!目标尚未求值"]);
  eqv("run 前 row 仍可编号（含空行/尾行）", [val("lrow8"), val("lrow10")], ["行 8", "行 10"]);
  ok("run 前 table 计数只数真正的表格：a1=1, a11=2", n.lobs.valid && n.lobs2.valid && n.lobs.number === 1 && n.lobs2.number === 2);
  ok("run 前 chart 计数：a2=1,a3=2,a4=3", n.lfit.number === 1 && n.lp.number === 2 && n.lc.number === 3);
}

section("computeNumbering：result.kind 优先 & 失效原因");
{
  const cells = [
    T("b1", "x = 1", { kind: "int", value: "1" }),
    T("b2", 'label["p", scatter[t,t,t in 0..1]]', { kind: "table", rowKeys: [], columns: [] }),
    T("b3", "y = 1", { kind: "scatter", chart_kind: "plot", points: [] }),
    T("b4", "z = 1", { kind: "scatter", chart_kind: "curve", curves: [] }),
    T("b5", "w = 1", { kind: "chart", chart_kind: "scatter" }),
    T("b6", "g[x_] := x", { kind: "formula" }),
    T("b7", "table[t in 0..1\n t]", { kind: "int", value: "1" }),
    T("b8", "f[x_] := x^2", { kind: "int", value: "1" }),
  ];
  const labels = [
    { id: "t1", name: "t1", target: { cellId: "b1", kind: "table" } },
    { id: "c1", name: "c1", target: { cellId: "b1", kind: "chart" } },
    { id: "f1", name: "f1", target: { cellId: "b1", kind: "formula" } },
    { id: "r1", name: "r1", target: { cellId: "b1", kind: "row" } },
    { id: "res1", name: "res1", target: { cellId: "b1", kind: "result" } },
    { id: "t2", name: "t2", target: { cellId: "b2", kind: "table" } },
    { id: "c2", name: "c2", target: { cellId: "b2", kind: "chart" } },
    { id: "c3", name: "c3", target: { cellId: "b3", kind: "chart" } },
    { id: "c4", name: "c4", target: { cellId: "b4", kind: "chart" } },
    { id: "c5", name: "c5", target: { cellId: "b5", kind: "chart" } },
    { id: "f6", name: "f6", target: { cellId: "b6", kind: "formula" } },
    { id: "t7", name: "t7", target: { cellId: "b7", kind: "table" } },
    { id: "f8", name: "f8", target: { cellId: "b8", kind: "formula" } },
  ];
  const n = refs.computeNumbering(cells, { labels });
  const val = (id) => (n[id] && n[id].valid ? n[id].text : "!" + (n[id] ? n[id].reason : "MISSING"));
  eqv("int 结果行：表格/图形/公式标签失效，row/result 有效", [val("t1"), val("c1"), val("f1"), val("r1"), val("res1")], ["!目标不再是表格", "!目标不再是图形", "!目标不再是公式", "行 1", "结果 1"]);
  eqv("result.kind=table 优先于源码 scatter → 表格有效、图形失效", [val("t2"), val("c2")], ["表 1", "!目标不再是图形"]);
  eqv("result.kind=scatter + chart_kind=plot/curve → 图形（b2 是表格不占图号）", [val("c3"), val("c4")], ["图 1", "图 2"]);
  eqv("result.kind=chart → 图形", val("c5"), "图 3");
  eqv("result.kind=formula → 公式", val("f6"), "公式 1");
  eqv("result.kind=int 时回退源码：table[...] → 表 2", val("t7"), "表 2");
  eqv("result.kind=int 时回退源码：:= → 公式 2", val("f8"), "公式 2");
}

section("computeNumbering：公式识别（:= / label 包裹 / 注释 / 字符串）");
{
  const cells = [
    { id: "f1", source: "f[x_] := x^2" },
    { id: "f2", source: 'g[x_] := label["g", x^2]' },
    { id: "f3", source: 'label["h", h[x_] := x^3]' },
    { id: "f4", source: "# f[x_] := x^2" },
    { id: "f5", source: "x = 2" },
    { id: "f6", source: 'label["k", k[x_] := x^2]' },
    { id: "f7", source: "p = 1 # f[x_] := x" },
    { id: "f8", source: 'label["q", table[t in 0..1\n t]]' },
  ];
  const labels = cells.map((c, i) => ({ id: "lf" + (i + 1), name: "lf" + (i + 1), target: { cellId: c.id, kind: "formula" } }));
  const n = refs.computeNumbering(cells, { labels });
  const val = (i) => (n["lf" + i].valid ? n["lf" + i].text : "!" + n["lf" + i].reason);
  eqv("f1 顶层 := → 公式 1", val(1), "公式 1");
  eqv("f2 顶层 := 但右侧是 label(...) → 公式 2", val(2), "公式 2");
  eqv("f3 label 包裹 := → 公式 3", val(3), "公式 3");
  eqv("f4 纯注释 := 不算公式", val(4), "!目标尚未求值");
  eqv("f5 普通赋值不算公式", val(5), "!目标尚未求值");
  eqv("f6 label 包裹 :=（另一种命名）→ 公式 4", val(6), "公式 4");
  eqv("f7 行尾注释里的 := 不算公式", val(7), "!目标尚未求值");
  eqv("f8 label 包裹 table 不是公式", val(8), "!目标尚未求值");
  const run = cells.map((c, i) => (i === 4 ? T(c.id, c.source, { kind: "int", value: "2" }) : c));
  const nr = refs.computeNumbering(run, { labels });
  eqv("f5 有 int 结果后：目标不再是公式（仍不占公式号）", nr.lf5.reason, "目标不再是公式");
  eqv("公式号不受 f5 结果影响：f6 仍是公式 4", nr.lf6.text, "公式 4");
}

section("computeNumbering：保留的部分/损坏标签形状 → 可读失效原因（不丢弃、不崩溃）");
{
  const cells = [T("ch", 'label["a", scatter[t,t,t in 0..1]]', { kind: "scatter" })];
  const labels = [
    { id: "badName", name: "bad name", target: { cellId: "ch", kind: "row" } },
    { id: "badKind", name: "bk", target: { cellId: "ch", kind: "bogus" } },
    { id: "noCell", name: "nc", target: { cellId: "", kind: "row" } },
    { id: "noTarget", name: "nt", target: null },
    { id: "layerNoId", name: "lni", target: { cellId: "ch", kind: "layer" } },
    { id: "layerEmptyId", name: "lei", target: { cellId: "ch", kind: "layer", layerId: "" } },
    { id: "layerDeletedCell", name: "ldc", target: { cellId: "gone", kind: "layer", layerId: "u_1" } },
    { id: "okRow", name: "okRow", target: { cellId: "ch", kind: "row" } },
  ];
  const n = refs.computeNumbering(cells, { cells, labels });
  const r = (id) => (n[id] ? (n[id].valid ? n[id].text : "!" + n[id].reason) : "MISSING");
  eqv("非法名字 → 标签名不合法", r("badName"), "!标签名不合法");
  eqv("未知 kind → 未知的标签对象类型", r("badKind"), "!未知的标签对象类型");
  eqv("缺 cellId → 标签目标缺少 cellId", r("noCell"), "!标签目标缺少 cellId");
  eqv("target 缺失 → 未知的标签对象类型（kind 为空）", r("noTarget"), "!未知的标签对象类型");
  eqv("layer 缺 layerId → 图层标签缺少 layerId（保留标签，不丢）", r("layerNoId"), "!图层标签缺少 layerId");
  eqv("layer 空 layerId → 图层标签缺少 layerId", r("layerEmptyId"), "!图层标签缺少 layerId");
  eqv("layer 目标行删除 → 目标行已删除", r("layerDeletedCell"), "!目标行已删除");
  eqv("同一批里的正常标签不受影响", r("okRow"), "行 1");
  ok("部分 target 标签仍出现在编号对象中（不丢）", ["badName", "badKind", "noCell", "noTarget", "layerNoId", "layerEmptyId", "layerDeletedCell"].every((id) => Object.prototype.hasOwnProperty.call(n, id)));
  // 通过绑定引用这些标签：失效原因是编号原因，而不是“标签已删除”
  const cap = 'ref["lni"] ref["bk"] ref["bad name"]';
  const doc = { cells, labels, captions: { x: cap } };
  const states = refs.resolveRefText(doc, "caption:x", cap);
  eqv("layer 缺 layerId 的引用原因", [states[0].ok, states[0].reason, states[0].labelId, states[0].kind, states[0].cellId], [false, "图层标签缺少 layerId", "layerNoId", "layer", "ch"]);
  eqv("未知 kind 的引用原因", [states[1].ok, states[1].reason, states[1].labelId], [false, "未知的标签对象类型", "badKind"]);
  eqv("非法名标签仍能被同名 token 找到并报原因", [states[2].ok, states[2].reason, states[2].labelId, states[2].labelName, states[2].display], [false, "标签名不合法", "badName", "bad name", "失效引用:bad name"]);
  eqv("反向引用能显示缺失 layerId 的标签（ok:false）", refs.backlinks(doc, "layerNoId").map((x) => [x.name, x.ok, x.reason]), [["lni", false, "图层标签缺少 layerId"]]);
  // 这些标签不应被 addEditorLabel 视为可复用名 / 重命名可修复
  const fixed = refs.renameLabel(doc, "badName", "good");
  ok("非法名标签可经 renameLabel 修复（改 labels，不丢）", fixed.ok === true && fixed.doc.labels.find((l) => l.id === "badName").name === "good" && fixed.changedCaptions.length === 1 && fixed.doc.captions.x === 'ref["lni"] ref["bk"] ref["good"]');
  ok("rename 后可正常解析", refs.resolveRefText(fixed.doc, "caption:x", fixed.doc.captions.x)[2].ok === true && refs.resolveRefText(fixed.doc, "caption:x", fixed.doc.captions.x)[2].display === "行 1");
}

section("computeNumbering：图层名来源（layerNames 入参 / 缺失 / 移除）");
{
  const cells = [
    T("ch1", 'label["a", scatter[t,t,t in 0..1]]', { kind: "scatter", curves: [{ id: "ch1:plot:0", name: "sin(t)" }] }),
    T("ch2", "plot[{cos[t]},t in 0..1]", { kind: "scatter", curves: [] }),
  ];
  const labels = [
    { id: "l1", name: "ua", target: { cellId: "ch1", kind: "layer", layerId: "u_1" } },
    { id: "l2", name: "l2", target: { cellId: "ch1", kind: "layer", layerId: "ch1:plot:0" } },
    { id: "l3", name: "l3", target: { cellId: "ch2", kind: "layer", layerId: "u_1" } },
  ];
  const doc = {
    cells,
    labels,
    settings: {
      scatterUI: {
        ch1: { layers: [{ id: "u_1", name: "", expr: "x^2" }] },
        ch2: { layers: [{ id: "u_1", name: "余弦", expr: "cos(t)" }] },
      },
    },
  };
  const base = refs.computeNumbering(cells, doc);
  eqv("同名 u_1 在不同图各自取本图图层名", [base.l1.text, base.l3.text], ["图 1 · x^2", "图 2 · 余弦"]);
  const viaFlat = refs.computeNumbering(cells, doc, { u_1: "平铺名" });
  eqv("layerNames 平铺 {layerId:name}", [viaFlat.l1.text, viaFlat.l3.text], ["图 1 · 平铺名", "图 2 · 平铺名"]);
  const viaScoped = refs.computeNumbering(cells, doc, { ch1: { u_1: "作用域名" } });
  eqv("layerNames 按 cellId 作用域对象优先", [viaScoped.l1.text, viaScoped.l3.text], ["图 1 · 作用域名", "图 2 · 余弦"]);
  const viaScopedArr = refs.computeNumbering(cells, doc, { ch1: [{ id: "u_1", name: "数组作用域名" }] });
  eqv("layerNames {cellId:[{id,name}]}", viaScopedArr.l1.text, "图 1 · 数组作用域名");
  const viaComposite = refs.computeNumbering(cells, doc, { "ch1:u_1": "复合键名" });
  eqv("layerNames {cellId+':'+layerId:name}", viaComposite.l1.text, "图 1 · 复合键名");
  const viaFn = refs.computeNumbering(cells, doc, (cid, lid) => cid + "/" + lid);
  eqv("layerNames 函数", viaFn.l1.text, "图 1 · ch1/u_1");
  const viaList = refs.computeNumbering(cells, doc, [{ cellId: "ch1", id: "u_1", name: "列表名" }, { id: "ch1:plot:0", name: "核心列表名" }]);
  eqv("layerNames 数组 [{cellId,id,name}]", [viaList.l1.text, viaList.l2.text], ["图 1 · 列表名", "图 1 · 核心列表名"]);
  ok("layerNames 未命中时回退 doc 设置", (() => {
    const x = refs.computeNumbering(cells, doc, { ch1: { u_9: "nope" } });
    return x.l1.text === "图 1 · x^2";
  })());
  ok("函数抛错不崩溃（回退 doc 设置）", (() => {
    const x = refs.computeNumbering(cells, doc, () => { throw new Error("boom"); });
    return x.l1.text === "图 1 · x^2";
  })());

  const removedDoc = clone(doc);
  removedDoc.settings.scatterUI.ch1.layerOverrides = { u_1: { removed: true, name: "删了" }, "ch1:plot:0": { removed: true, name: "核心删了" } };
  const rn = refs.computeNumbering(cells, removedDoc, { ch1: { u_1: "试图复活", "ch1:plot:0": "试图复活" } });
  eqv("layerOverrides.removed 优先于 layerNames/其它来源 → 图层已删除", [rn.l1.reason, rn.l2.reason, rn.l1.valid, rn.l2.valid], ["图层已删除", "图层已删除", false, false]);

  const noLayer = refs.computeNumbering(cells, { cells, labels: [labels[0]], settings: {} });
  eqv("无任何图层来源 → 图层已删除", [noLayer.l1.valid, noLayer.l1.reason], [false, "图层已删除"]);
  const coreOnly = refs.computeNumbering(cells, { cells, labels: [labels[1]], settings: {} });
  eqv("核心层名可来自 result.curves", coreOnly.l2.text, "图 1 · sin(t)");
  const nonChart = refs.computeNumbering([T("t", "table[t in 0..1\n t]", { kind: "table" })], { cells: [], labels: [{ id: "ll", name: "ll", target: { cellId: "t", kind: "layer", layerId: "u_1" } }] });
  eqv("图层标签目标不是图形 → 目标不再是图形", nonChart.ll.reason, "目标不再是图形");

  // 核心层在 run 前没有 result.curves：没有 override/layerNames → 目标尚未求值（不是图层已删除）
  {
    const preCells = [
      { id: "p1", source: "scatter[t,t,t in 0..1]" },
      { id: "p2", source: "plot[{t},t in 0..1]", result: { kind: "scatter", curves: [{ id: "p2:curve:0", name: "t" }] } },
    ];
    const preLabels = [
      { id: "preCore", name: "preCore", target: { cellId: "p1", kind: "layer", layerId: "p1:plot:0" } },
      { id: "preUi", name: "preUi", target: { cellId: "p1", kind: "layer", layerId: "u_1" } },
      { id: "missCore", name: "missCore", target: { cellId: "p2", kind: "layer", layerId: "p2:curve:9" } },
      { id: "missUi", name: "missUi", target: { cellId: "p1", kind: "layer", layerId: "u_9" } },
    ];
    const preDoc = { cells: preCells, labels: preLabels, settings: { scatterUI: { p1: { layers: [{ id: "u_1", name: "UI 层", expr: "x" }] } } } };
    const pn = refs.computeNumbering(preCells, preDoc);
    eqv("run 前：核心层无 override → 目标尚未求值", [pn.preCore.valid, pn.preCore.reason], [false, "目标尚未求值"]);
    eqv("run 前：UI 层来自 settings.layers → 有效", [pn.preUi.valid, pn.preUi.text], [true, "图 1 · UI 层"]);
    eqv("已 run 但核心层 id 不存在 → 图层已删除", [pn.missCore.valid, pn.missCore.reason], [false, "图层已删除"]);
    eqv("UI 层 id 不存在 → 图层已删除", [pn.missUi.valid, pn.missUi.reason], [false, "图层已删除"]);
    const ovDoc = clone(preDoc);
    ovDoc.settings.scatterUI.p1.layerOverrides = { "p1:plot:0": { name: "核心覆盖名" } };
    eqv("run 前核心层有 override.name → 仍可显示（override-only）", refs.computeNumbering(preCells, ovDoc).preCore.text, "图 1 · 核心覆盖名");
    const ln = refs.computeNumbering(preCells, preDoc, { p1: { "p1:plot:0": "外部模型名" } });
    eqv("run 前核心层由 layerNames 提供 → 有效", ln.preCore.text, "图 1 · 外部模型名");
    eqv("layerId 缺失时条目 layerId 归一为 \"\"", refs.computeNumbering([{ id: "z", source: "scatter[t,t,t in 0..1]" }], { labels: [{ id: "lz", name: "lz", target: { cellId: "z", kind: "layer" } }] }).lz.layerId, "");
  }
}

/* ========================= 解析 / 渲染状态 ========================= */

section("resolveRefText：主 fixture 的 caption 互引、图层、失效");
{
  const doc = mainDoc;
  const text = '表 ref["obs"]、图 ref["fit"]、图层 ref["fitU"]、核心层 ref["core0"]、失效 ref["removedL"]、不存在 ref["nope"]。';
  const states = refs.resolveRefText(doc, "caption:any", text);
  const by = (i) => states[i];
  eqv("token 数", states.length, 6);
  eqv("table 显示 表 1", [by(0).ok, by(0).display, by(0).kind, by(0).cellId, by(0).number, by(0).labelId], [true, "表 1", "table", "c3", 1, "lbl_obs"]);
  eqv("chart 显示 图 1", [by(1).ok, by(1).display, by(1).kind, by(1).cellId, by(1).labelId], [true, "图 1", "chart", "c4", "lbl_fit"]);
  eqv("layer 显示 图 1 · 拟合", [by(2).ok, by(2).display, by(2).kind, by(2).layerId, by(2).cellId, by(2).labelId], [true, "图 1 · 拟合", "layer", "u_1", "c4", "lbl_fitU"]);
  eqv("核心层 override 名称", [by(3).ok, by(3).display], [true, "图 1 · 实测拟合"]);
  eqv("removed 图层 → 失效显示", [by(4).ok, by(4).display, by(4).reason, by(4).kind, by(4).labelName], [false, "失效引用:removedL", "图层已删除", "layer", "removedL"]);
  eqv("未知名字 → 未绑定", [by(5).ok, by(5).display, by(5).reason, by(5).labelId, by(5).bindingMode], [false, "失效引用:nope", "未绑定标签", null, "none"]);
  ok("state 带 index/start/end/name 且 raw/text 为 token 原文", states.every((s, i) => s.index === i && text.slice(s.start, s.end) === s.text && s.raw === s.text && s.name === ["obs", "fit", "fitU", "core0", "removedL", "nope"][i]));
  ok("state 含 blockKey", states.every((s) => s.blockKey === "caption:any"));
  ok("有效绑定 bindingMode=name（未显式绑定、按名解析）", states.slice(0, 4).every((s) => s.bindingMode === "name"));
  ok("opts.numbering 可传入复用", (() => {
    const n = refs.computeNumbering(mainCells, doc);
    const s2 = refs.resolveRefText(doc, "caption:x", 'ref["fit"]', { numbering: n });
    return s2[0].ok && s2[0].display === "图 1";
  })());
  eqv("text 省略时从 doc 读取 caption", refs.resolveRefText({ cells: [], captions: { c1: '见 ref["x"]' } }, "caption:c1").length, 1);
  eqv("doc 为 null 不崩溃", refs.resolveRefText(null, "caption:x", 'ref["x"]')[0].ok, false);
}

const BIND = 'ref["fit"]'; // 仅用于说明，不是测试

/* ========================= 绑定写入 ========================= */

section("bindCaption / bindSource：写入、对齐、纯函数");
{
  const base = {
    cells: [
      T("b1", 'label["obs", table[t in 0..1\n t]]', { kind: "table" }),
      T("b2", 'label["fit", scatter[t,t,t in 0..1]]', { kind: "scatter" }),
      T("b3", 'curve[ref["fit"], {t^2}]', { kind: "scatter" }),
    ],
    labels: [
      { id: "lbl_obs", name: "obs", target: { cellId: "b1", kind: "table" }, origin: "expr" },
      { id: "lbl_fit", name: "fit", target: { cellId: "b2", kind: "chart" }, origin: "expr" },
    ],
    settings: { keep: 1 },
  };
  const before = clone(base);

  // bindCaption
  const t1 = '数据见 ref["obs"]，曲线见 ref["fit"]，再引 ref["obs"]。';
  const r1 = refs.bindCaption(base, "b2", t1);
  ok("bindCaption 成功", r1.ok === true && r1.changed === true && r1.cellId === "b2" && r1.blockKey === "caption:b2");
  eqv("bindCaption 写 captions", r1.doc.captions, { b2: t1 });
  eqv("bindCaption 写 refBindings（3 个，按顺序绑定到 id）", r1.doc.refBindings["caption:b2"], [
    { name: "obs", labelId: "lbl_obs" },
    { name: "fit", labelId: "lbl_fit" },
    { name: "obs", labelId: "lbl_obs" },
  ]);
  eqv("bindCaption 返回 tokens", r1.tokens.map((t) => t.name), ["obs", "fit", "obs"]);
  eqv("bindCaption 返回 bindings", r1.bindings, r1.doc.refBindings["caption:b2"]);
  ok("bindCaption 不修改入参", eq(base, before));
  ok("bindCaption 保留其它 doc 字段与默认 labels", r1.doc.settings.keep === 1 && r1.doc.labels.length === 2 && r1.doc.cells === base.cells);
  eqv("bindCaption 不写 cells/source", r1.doc.cells, base.cells);
  ok("重新 bind 相同文本 changed=false 且绑定不变", (() => {
    const r = refs.bindCaption(r1.doc, "b2", t1);
    return r.ok && r.changed === false && eq(r.bindings, r1.bindings);
  })());

  // 改文本：保留同位置同名旧 id；新增 token 按名绑定
  const t2 = '新 ref["fit"] 前插；曲线见 ref["obs"]；ref["unknown"]。';
  const r2 = refs.bindCaption(r1.doc, "b2", t2);
  eqv("编辑文本后 token 绑定按位置+名字对齐", r2.bindings, [
    { name: "fit", labelId: "lbl_fit" },
    { name: "obs", labelId: "lbl_obs" },
    { name: "unknown", labelId: null },
  ]);
  eqv("未知名字绑定 null（占位），之后可重绑", r2.bindings[2].labelId, null);
  ok("绑定修改不改旧 doc", eq(r1.doc.captions.b2, t1));

  // 旧绑定失效 id 不被同名新标签接管（reconcile 保留）
  const staleDoc = {
    cells: base.cells,
    labels: base.labels,
    captions: { b3: 'ref["obs"]' },
    refBindings: { "caption:b3": [{ name: "obs", labelId: "lbl_gone" }] },
  };
  const rs = refs.bindCaption(staleDoc, "b3", 'ref["obs"]');
  eqv("同一位置同名旧失效 id 在重新 bind 时保留（不接管）", rs.bindings, [{ name: "obs", labelId: "lbl_gone" }]);
  const rnull = refs.bindCaption({
    cells: base.cells,
    labels: base.labels,
    captions: { b3: 'ref["fit"]' },
    refBindings: { "caption:b3": [{ name: "fit", labelId: null }] },
  }, "b3", 'ref["fit"]');
  eqv("旧 null 绑定 → 当前同名标签存在时升级为 id", rnull.bindings, [{ name: "fit", labelId: "lbl_fit" }]);

  // 其它块保留
  const multi = refs.bindSource(r1.doc, "b3", 'curve[ref["fit"], {t^2}]').doc;
  const multi2 = refs.bindCaption(multi, "b1", '表注 ref["obs"]').doc;
  ok("bindCaption/bindSource 保留其它块", multi2.refBindings["caption:b2"].length === 3 && multi2.refBindings["src:b3"].length === 1 && multi2.refBindings["caption:b1"].length === 1);

  // bindSource：只写 refBindings，不写 cells
  const srcText = 'curve[ref["fit"], {t^2}]  # 注释里 ref["obs"] 和 ref["fit"]';
  const sb = refs.bindSource(base, "b3", srcText);
  ok("bindSource 成功，textChanged=true（doc.source 尚未更新）", sb.ok === true && sb.changed === true && sb.textChanged === true && sb.blockKey === "src:b3");
  eqv("bindSource 匹配全部出现（代码+注释）", sb.bindings, [
    { name: "fit", labelId: "lbl_fit" },
    { name: "obs", labelId: "lbl_obs" },
    { name: "fit", labelId: "lbl_fit" },
  ]);
  eqv("bindSource 不修改 cells[*].source", sb.doc.cells, base.cells);
  ok("bindSource 不修改入参", eq(base, before));
  const withSrc = clone(base);
  withSrc.cells[2].source = srcText;
  const sb2 = refs.bindSource(withSrc, "b3", srcText);
  ok("doc.source 已更新后 textChanged=false", sb2.textChanged === false);
  const src2 = 'ref["fit"] ref["nope"] # ref["fit"]';
  const sb3 = refs.bindSource({ b3: withSrc.cells[2] }.b3 ? withSrc : withSrc, "b3", src2);
  eqv("源码中间插入/删除 token：同位置同名保留，其余按名", sb3.bindings, [
    { name: "fit", labelId: "lbl_fit" },
    { name: "nope", labelId: null },
    { name: "fit", labelId: "lbl_fit" },
  ]);
  // 失效旧绑定保留
  const staleSrc = {
    cells: base.cells,
    labels: base.labels,
    refBindings: { "src:b3": [{ name: "fit", labelId: "lbl_gone" }] },
  };
  eqv("bindSource 旧失效 id 保留", refs.bindSource(staleSrc, "b3", 'ref["fit"]').bindings, [{ name: "fit", labelId: "lbl_gone" }]);

  // 空文本、错误入参
  const empty = refs.bindCaption(base, "b2", "");
  ok("bindCaption 空文本成功", empty.ok === true && empty.doc.captions.b2 === "" && eq(empty.bindings, []) && empty.changed === true);
  ok("bindCaption 再次空文本 changed=false", refs.bindCaption(empty.doc, "b2", "").changed === false);
  ok("bindCaption 空 cellId → ok:false", (() => { const r = refs.bindCaption(base, "", "x"); return r.ok === false && typeof r.error === "string"; })());
  ok("bindCaption 非字符串 text → ok:false", refs.bindCaption(base, "b2", 5).ok === false);
  ok("bindSource 空 cellId → ok:false", refs.bindSource(base, "", "x").ok === false);
  ok("bindSource 非字符串 text → ok:false", refs.bindSource(base, "b2", null).ok === false);
  ok("bindCaption 对未知单元格 id 仍可写（前置引用/已删行保留）", (() => {
    const r = refs.bindCaption(base, "ghost", 'ref["fit"]');
    return r.ok === true && r.doc.captions.ghost === 'ref["fit"]';
  })());
  ok("bindSource 对未知单元格 id 仍可写 refBindings", refs.bindSource(base, "ghost", 'ref["fit"]').doc.refBindings["src:ghost"].length === 1);
}

/* ========================= 反链 ========================= */

section("backlinks：caption / 源码注释 / 计算引用 / 失效");
{
  const cells = [
    T("b1", 'label["obs", table[t in 0..1\n t]]', { kind: "table" }),
    T("b2", 'label["fit", scatter[t,t,t in 0..1]]', { kind: "scatter" }),
    T("b3", 'x = 1  # 行尾注释 ref["fit"]\ny = ref["obs"] + 1', { kind: "int", value: "1" }),
    T("b4", '# 纯注释 ref["fit"]\nz = 2', { kind: "int", value: "2" }),
  ];
  const labels = [
    { id: "lbl_obs", name: "obs", target: { cellId: "b1", kind: "table" }, origin: "expr" },
    { id: "lbl_fit", name: "fit", target: { cellId: "b2", kind: "chart" }, origin: "expr" },
  ];
  let doc = { cells, labels };
  doc = refs.bindSource(doc, "b3", cells[2].source).doc;
  doc = refs.bindSource(doc, "b4", cells[3].source).doc;
  doc = refs.bindCaption(doc, "b1", '表注：ref["fit"]').doc;
  doc = refs.bindCaption(doc, "b2", '图注：ref["obs"]，再 ref["fit"]').doc;

  const bl = refs.backlinks(doc, "lbl_fit");
  eqv("反链顺序与块（captions 先、再 cells 顺序）", bl.map((x) => [x.blockKey, x.kind, x.index, x.name]), [
    ["caption:b1", "caption", 0, "fit"],
    ["caption:b2", "caption", 1, "fit"],
    ["src:b3", "comment", 0, "fit"],
    ["src:b4", "comment", 0, "fit"],
  ]);
  ok("反链全部 ok，display 图 1", bl.every((x) => x.ok === true && x.display === "图 1" && x.labelId === "lbl_fit"));
  eqv("反链 text 为整块文本", [bl[0].text, bl[2].text], ['表注：ref["fit"]', cells[2].source]);
  eqv("反链 line：注释/代码的行号", [bl[2].line, bl[3].line], [1, 1]);
  eqv("反链 raw/start/end", [bl[0].raw, doc.captions.b1.slice(bl[0].start, bl[0].end)], ['ref["fit"]', 'ref["fit"]']);
  eqv("obs 反链（caption + 代码计算引用）", refs.backlinks(doc, "lbl_obs").map((x) => [x.blockKey, x.kind, x.index, x.display]), [
    ["caption:b2", "caption", 0, "表 1"],
    ["src:b3", "source", 1, "表 1"],
  ]);
  eqv("无引用标签 → []", refs.backlinks(doc, "lbl_none"), []);
  eqv("不存在的标签 → []", refs.backlinks(doc, "lbl_missing"), []);
  ok("源码中 ref 在 label 定义/普通文本里不误计", (() => {
    const d = {
      cells: [{ id: "q", source: 'label["fit", scatter[t,t,t in 0..1]] # 普通 fit 字样' }],
      labels: [{ id: "lf", name: "fit", target: { cellId: "q", kind: "chart" } }],
    };
    return refs.backlinks(d, "lf").length === 0;
  })());
  ok("未显式绑定、名字命中的代码 ref 也计入反链", (() => {
    const d = {
      cells: [{ id: "q", source: 'curve[ref["fit"], {t^2}]' }],
      labels: [{ id: "lf", name: "fit", target: { cellId: "q", kind: "chart" } }],
    };
    const x = refs.backlinks(d, "lf");
    return x.length === 1 && x[0].kind === "source" && x[0].ok === true && x[0].display === "图 1";
  })());
  ok("backlinks 对删除的标签也返回旧绑定命中项", (() => {
    const d = refs.deleteLabel(doc, "lbl_fit").doc;
    const b2 = refs.backlinks(d, "lbl_fit");
    return b2.length === 4 && b2.every((x) => x.ok === false && x.reason === "标签已删除" && x.display === "失效引用:fit");
  })());
}

/* ========================= 增删改：删除 → 失效 → 同名不接管 → 重绑 ========================= */

section("addEditorLabel / deleteLabel / rebindRef：ID 稳定删除语义");
{
  const cell1Source = 'label["obs", table[t in 0..3\n y[t+1]]]';
  const cell2Source = 'label["fit", scatter[t,y[t+1],it]]';
  const cell3Source = 'curve[ref["fit"], {t^2}]\n# 另见 ref["fit"] 与普通 fit';
  const cell5Source = '# 纯注释 ref["fit"] 与普通 fit';
  let doc = {
    cells: [
      T("c1", cell1Source, { kind: "table" }),
      T("c2", cell2Source, { kind: "scatter" }),
      T("c3", cell3Source, { kind: "scatter" }),
      T("c5", cell5Source),
    ],
    labels: [
      { id: "lbl_obs", name: "obs", target: { cellId: "c1", kind: "table" }, origin: "expr" },
      { id: "lbl_fit", name: "fit", target: { cellId: "c2", kind: "chart" }, origin: "expr" },
    ],
  };
  doc = refs.bindCaption(doc, "c1", '见表 ref["obs"] 与图 ref["fit"]').doc;
  doc = refs.bindCaption(doc, "c2", '见 ref["fit"]').doc;
  doc = refs.bindSource(doc, "c3", cell3Source).doc;
  doc = refs.bindSource(doc, "c5", cell5Source).doc;
  const beforeDelete = clone(doc);
  const bl0 = refs.backlinks(doc, "lbl_fit");
  eqv("删除前反链：caption c1/c2、src c3 计算+注释、src c5 注释", bl0.map((x) => [x.blockKey, x.kind, x.index]), [
    ["caption:c1", "caption", 1],
    ["caption:c2", "caption", 0],
    ["src:c3", "source", 0],
    ["src:c3", "comment", 1],
    ["src:c5", "comment", 0],
  ]);
  ok("删除前反链全部 ok", bl0.every((x) => x.ok && x.display === "图 1"));

  // deleteLabel
  const dres = refs.deleteLabel(doc, "lbl_fit");
  ok("deleteLabel 成功", dres.ok === true && dres.removed === true && dres.label.id === "lbl_fit" && dres.changed === true);
  eqv("deleteLabel 只删 labels", dres.doc.labels.map((l) => l.id), ["lbl_obs"]);
  ok("deleteLabel 保留 captions/refBindings/cells 原样", eq(dres.doc.captions, doc.captions) && eq(dres.doc.refBindings, doc.refBindings) && eq(dres.doc.cells, doc.cells));
  ok("deleteLabel 不修改入参", eq(doc, beforeDelete));
  ok("deleteLabel 不存在的 id → ok:false、doc 原样", (() => {
    const r = refs.deleteLabel(doc, "lbl_nope");
    return r.ok === false && r.doc === doc && r.errorCode === "not_found";
  })());

  const docD = dres.doc;
  const st = refs.resolveRefText(docD, "caption:c1", docD.captions.c1);
  eqv("删除后旧引用：obs 仍有效", [st[0].ok, st[0].display], [true, "表 1"]);
  eqv("删除后旧引用：fit 失效（保留 stale labelId）", [st[1].ok, st[1].display, st[1].reason, st[1].labelId, st[1].bindingMode, st[1].kind, st[1].cellId], [false, "失效引用:fit", "标签已删除", "lbl_fit", "stale", null, null]);
  eqv("refStatusFor 返回同一状态", [refs.refStatusFor(docD, "caption:c1", 1).reason, refs.refStatusFor(docD, "caption:c1", 1).display], ["标签已删除", "失效引用:fit"]);
  eqv("refStatusFor 越界/坏块 → null", [refs.refStatusFor(docD, "caption:c1", 5), refs.refStatusFor(docD, "caption:c1", -1), refs.refStatusFor(docD, "caption:nope", 0), refs.refStatusFor(docD, "bogus", 0)], [null, null, null, null]);
  eqv("refStatusFor opts.text 覆盖文本", (() => {
    const s = refs.refStatusFor(docD, "caption:c1", 0, { text: 'new ref["obs"]' });
    return [s.display, s.ok, s.index];
  })(), ["表 1", true, 0]);
  eqv("删除后反链 → 5 项全部失效", refs.backlinks(docD, "lbl_fit").map((x) => [x.ok, x.reason, x.display]).every((a) => a[0] === false && a[1] === "标签已删除" && a[2] === "失效引用:fit"), true);
  eqv("删除后反链仍为 5 项", refs.backlinks(docD, "lbl_fit").length, 5);

  // 新建同名标签：新 id，不接管旧引用
  const add = refs.addEditorLabel(docD, "fit", { cellId: "c1", kind: "table" });
  ok("同名新标签可添加（旧标签已删除）", add.ok === true && add.label.id === "lbl_1" && add.label.name === "fit" && add.label.origin === "editor" && add.label.target.cellId === "c1" && add.label.target.kind === "table");
  ok("新 id 复用最小未用 lbl_<n>", add.label.id === "lbl_1");
  ok("addEditorLabel 不修改入参", eq(docD, dres.doc) && eq(docD.labels.map((l) => l.id), ["lbl_obs"]));
  let docN = add.doc;
  eqv("添加后 labels", docN.labels.map((l) => [l.id, l.name, l.target.cellId, l.target.kind]), [["lbl_obs", "obs", "c1", "table"], ["lbl_1", "fit", "c1", "table"]]);
  const stN = refs.resolveRefText(docN, "caption:c1", docN.captions.c1);
  eqv("新建同名标签不接管旧引用（仍指向旧 lbl_fit → 失效）", [stN[1].ok, stN[1].labelId, stN[1].reason, stN[1].display], [false, "lbl_fit", "标签已删除", "失效引用:fit"]);
  eqv("新标签此时还没有反链", refs.backlinks(docN, "lbl_1"), []);
  eqv("旧失效 id 仍有反链 5 项", refs.backlinks(docN, "lbl_fit").length, 5);

  // 重新 bind 相同文本也不会接管
  const rebindText = refs.bindCaption(docN, "c1", docN.captions.c1);
  eqv("重新 bindCaption 旧文本仍保留失效 lbl_fit", [rebindText.bindings[1].labelId, refs.resolveRefText(rebindText.doc, "caption:c1", rebindText.doc.captions.c1)[1].ok], ["lbl_fit", false]);
  const rebindSrc = refs.bindSource(docN, "c3", docN.cells.find((c) => c.id === "c3").source);
  eqv("重新 bindSource 旧文本仍保留失效 lbl_fit", rebindSrc.bindings.map((b) => b.labelId), ["lbl_fit", "lbl_fit"]);

  // 新 token 才按名字绑定到新标签
  docN = Object.assign({}, docN, { cells: docN.cells.concat([{ id: "c4", source: 'curve[ref["fit"], {t}]' }]) });
  docN = refs.bindSource(docN, "c4", 'curve[ref["fit"], {t}]').doc;
  docN = refs.bindCaption(docN, "c4", '新引用 ref["fit"]').doc;
  eqv("新 token（源码）绑定到新标签", docN.refBindings["src:c4"], [{ name: "fit", labelId: "lbl_1" }]);
  eqv("新 token（图注）绑定到新标签", docN.refBindings["caption:c4"], [{ name: "fit", labelId: "lbl_1" }]);
  eqv("新引用合法 → 表 1", refs.resolveRefText(docN, "caption:c4", docN.captions.c4)[0].display, "表 1");
  eqv("新标签反链只含新块", refs.backlinks(docN, "lbl_1").map((x) => [x.blockKey, x.ok, x.display]), [["caption:c4", true, "表 1"], ["src:c4", true, "表 1"]]);

  // 重绑：caption:c1 第 1 个 token → 新标签（同名，文本不变）
  const beforeRb1 = clone(docN);
  const rb1 = refs.rebindRef(docN, "caption:c1", 1, "lbl_1");
  ok("rebindRef 成功", rb1.ok === true && rb1.tokenIndex === 1 && rb1.labelId === "lbl_1" && rb1.name === "fit" && rb1.cellId === "c1");
  eqv("重绑后 caption 文本逐字不变（新名同为 fit）", rb1.doc.captions.c1, docN.captions.c1);
  eqv("重绑后绑定更新（其余 token 保留）", rb1.doc.refBindings["caption:c1"], [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_1" }]);
  eqv("重绑后旧引用恢复有效", (() => {
    const s = refs.resolveRefText(rb1.doc, "caption:c1", rb1.doc.captions.c1);
    return [s[0].ok, s[0].display, s[1].ok, s[1].display, s[1].labelId, s[1].bindingMode];
  })(), [true, "表 1", true, "表 1", "lbl_1", "id"]);
  eqv("重绑后旧标签反链减少一项", refs.backlinks(rb1.doc, "lbl_fit").map((x) => x.blockKey), ["caption:c2", "src:c3", "src:c3", "src:c5"]);
  eqv("重绑后新标签反链增加", refs.backlinks(rb1.doc, "lbl_1").map((x) => [x.blockKey, x.index]), [["caption:c1", 1], ["caption:c4", 0], ["src:c4", 0]]);
  ok("rebindRef 不修改入参", eq(docN, beforeRb1) && eq(docN.refBindings["caption:c1"], [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_fit" }]));

  // 重绑到不同名字：caption c2 → obs，token 文本应改写
  const rb2 = refs.rebindRef(rb1.doc, "caption:c2", 0, "lbl_obs");
  ok("重绑 caption 到不同名标签", rb2.ok === true && rb2.name === "obs" && rb2.text === '见 ref["obs"]');
  eqv("caption 文本只改该 token 的名字", rb2.doc.captions.c2, '见 ref["obs"]');
  eqv("重绑后 caption:c2 绑定", rb2.doc.refBindings["caption:c2"], [{ name: "obs", labelId: "lbl_obs" }]);
  eqv("重绑后 caption:c2 有效显示 表 1", refs.resolveRefText(rb2.doc, "caption:c2", rb2.doc.captions.c2)[0].display, "表 1");
  eqv("旧标签反链再减少 caption:c2", refs.backlinks(rb2.doc, "lbl_fit").map((x) => [x.blockKey, x.index]), [["src:c3", 0], ["src:c3", 1], ["src:c5", 0]]);
  eqv("obs 反链包含 caption:c2", refs.backlinks(rb2.doc, "lbl_obs").map((x) => [x.blockKey, x.index, x.ok]), [["caption:c1", 0, true], ["caption:c2", 0, true]]);

  // 重绑源码里的计算引用 → 改名字，保留其余文本
  const oldSrc3 = rb2.doc.cells.find((c) => c.id === "c3").source;
  const rb3 = refs.rebindRef(rb2.doc, "src:c3", 0, "lbl_obs");
  ok("重绑源码计算引用成功", rb3.ok === true && rb3.name === "obs" && rb3.cellId === "c3");
  eqv("源码 token 改名，其余文本逐字保留", rb3.doc.cells.find((c) => c.id === "c3").source, 'curve[ref["obs"], {t^2}]\n# 另见 ref["fit"] 与普通 fit');
  ok("源码普通文本里的 fit 未被改写", rb3.text.includes("与普通 fit") && rb3.text.includes("ref[\"fit\"]"));
  eqv("源码绑定更新，注释 token 仍是旧失效 id", rb3.doc.refBindings["src:c3"], [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_fit" }]);
  eqv("源码两个 token 状态", refs.resolveRefText(rb3.doc, "src:c3", rb3.text).map((s) => [s.name, s.ok, s.display, s.kind]), [["obs", true, "表 1", "table"], ["fit", false, "失效引用:fit", null]]);
  eqv("反链：lbl_obs 加入源码计算引用", refs.backlinks(rb3.doc, "lbl_obs").map((x) => [x.blockKey, x.kind, x.index]), [["caption:c1", "caption", 0], ["caption:c2", "caption", 0], ["src:c3", "source", 0]]);
  eqv("反链：lbl_fit 只剩源码注释引用", refs.backlinks(rb3.doc, "lbl_fit").map((x) => [x.blockKey, x.kind, x.index]), [["src:c3", "comment", 1], ["src:c5", "comment", 0]]);

  // 重绑源码注释 token → 新标签（同名，文本不变）
  const rb4 = refs.rebindRef(rb3.doc, "src:c3", 1, "lbl_1");
  ok("重绑源码注释 token 成功", rb4.ok === true && rb4.text === rb3.text);
  eqv("源码注释 token 绑定新标签", rb4.doc.refBindings["src:c3"], [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_1" }]);
  eqv("lbl_fit 只剩 c5 注释反链", refs.backlinks(rb4.doc, "lbl_fit").map((x) => [x.blockKey, x.kind, x.index]), [["src:c5", "comment", 0]]);
  eqv("lbl_1 反链（含源码注释；源码按 cells 顺序 c3 在 c4 前）", refs.backlinks(rb4.doc, "lbl_1").map((x) => [x.blockKey, x.kind, x.index]), [["caption:c1", "caption", 1], ["caption:c4", "caption", 0], ["src:c3", "comment", 1], ["src:c4", "source", 0]]);
  eqv("重绑后源码注释显示 表 1", refs.resolveRefText(rb4.doc, "src:c3", rb4.text)[1].display, "表 1");

  // labelId=null：解除绑定（文本不变）；之后按名字回退
  const rb5 = refs.rebindRef(rb4.doc, "caption:c4", 0, null);
  ok("rebindRef(labelId=null) 成功且文本不变", rb5.ok === true && rb5.labelId === null && rb5.text === docN.captions.c4);
  eqv("null 绑定写入", rb5.doc.refBindings["caption:c4"], [{ name: "fit", labelId: null }]);
  eqv("null 绑定 + 同名标签存在 → 按名解析（name 模式）", (() => {
    const s = refs.resolveRefText(rb5.doc, "caption:c4", rb5.doc.captions.c4)[0];
    return [s.ok, s.display, s.bindingMode, s.labelId];
  })(), [true, "表 1", "name", "lbl_1"]);
  // 再删除 lbl_1 → null 绑定保持 null → 未绑定标签
  const rb6 = refs.deleteLabel(rb5.doc, "lbl_1").doc;
  eqv("null 绑定 + 无同名标签 → 未绑定标签", (() => {
    const s = refs.resolveRefText(rb6, "caption:c4", rb6.captions.c4)[0];
    return [s.ok, s.display, s.reason, s.labelId, s.bindingMode];
  })(), [false, "失效引用:fit", "未绑定标签", null, "none"]);
  eqv("删除新标签后：旧 stale 引用反链仍在（caption c1、src c4、src c3）", refs.backlinks(rb6, "lbl_1").map((x) => [x.blockKey, x.ok]).every((a) => a[1] === false), true);

  // 失败路径
  ok("rebindRef 索引越界 → ok:false", (() => { const r = refs.rebindRef(rb1.doc, "caption:c1", 99, "lbl_1"); return r.ok === false && r.errorCode === "bad_index"; })());
  ok("rebindRef 目标标签不存在 → ok:false", (() => { const r = refs.rebindRef(rb1.doc, "caption:c1", 1, "lbl_nope"); return r.ok === false && r.errorCode === "label_missing"; })());
  ok("rebindRef 无效 blockKey → ok:false", refs.rebindRef(rb1.doc, "bogus", 0, "lbl_1").ok === false);
  ok("rebindRef 块缺失 → ok:false", refs.rebindRef(rb1.doc, "caption:no-such", 0, "lbl_1").ok === false);
  ok("rebindRef 源码单元格缺失 → ok:false", refs.rebindRef(rb1.doc, "src:no-such", 0, "lbl_1").ok === false);
  ok("rebindRef 非整数索引 → ok:false", refs.rebindRef(rb1.doc, "caption:c1", "x", "lbl_1").ok === false);
  ok("rebindRef 失败不改 doc", (() => {
    const r = refs.rebindRef(rb1.doc, "caption:c1", 1, "lbl_nope");
    return r.doc === rb1.doc && eq(rb1.doc.refBindings["caption:c1"], [{ name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_1" }]);
  })());
  // 重绑到同名标签自身 no-op 文本
  ok("rebindRef 到同一标签：文本不变、ok:true", (() => {
    const r = refs.rebindRef(rb1.doc, "caption:c1", 1, "lbl_1");
    return r.ok === true && r.text === rb1.doc.captions.c1 && eq(r.bindings, rb1.doc.refBindings["caption:c1"]);
  })());
}

section("addEditorLabel：校验与重复定位");
{
  const cells = [T("c1", 'table[t in 0..1\n t]', { kind: "table" }), T("c2", "scatter[t,t,t in 0..1]", { kind: "scatter" })];
  const doc = {
    cells,
    labels: [
      { id: "lbl_a", name: "obs", target: { cellId: "c1", kind: "table" }, origin: "expr" },
      { id: "lbl_b", name: "fit", target: { cellId: "c2", kind: "chart" }, origin: "editor" },
    ],
  };
  const before = clone(doc);
  const add1 = refs.addEditorLabel(doc, " 拟合 ", { cellId: "c2", kind: "chart" });
  ok("添加：名字 trim、id 递增、origin editor", add1.ok === true && add1.label.id === "lbl_1" && add1.label.name === "拟合" && add1.label.origin === "editor" && add1.label.target.kind === "chart" && add1.label.target.cellId === "c2");
  ok("添加不修改入参", eq(doc, before));
  ok("添加后新 doc 的 labels 包含新标签", add1.doc.labels.length === 3 && add1.doc.labels[2].id === "lbl_1");
  ok("再次添加使用下一个未用 id", refs.addEditorLabel(add1.doc, "第二", { cellId: "c1", kind: "row" }).label.id === "lbl_2");
  const addRow = refs.addEditorLabel(doc, "row1", { cellId: "c1", kind: "row" });
  ok("row 标签无需 layerId", addRow.ok === true && addRow.label.target.kind === "row");
  const dupSame = refs.addEditorLabel(doc, "obs", { cellId: "c1", kind: "table" });
  ok("重名（同目标）→ ok:false、existing、sameTarget=true、doc 原样", dupSame.ok === false && dupSame.errorCode === "duplicate_name" && dupSame.existing.id === "lbl_a" && dupSame.sameTarget === true && dupSame.doc === doc && dupSame.existing.name === "obs");
  const dupDiff = refs.addEditorLabel(doc, "obs", { cellId: "c2", kind: "chart" });
  ok("重名（不同目标）→ ok:false、existing、sameTarget=false", dupDiff.ok === false && dupDiff.errorCode === "duplicate_name" && dupDiff.existing.id === "lbl_a" && dupDiff.sameTarget === false);
  ok("重名检查先于目标校验", refs.addEditorLabel(doc, "obs", { cellId: "nope", kind: "row" }).errorCode === "duplicate_name");
  ok("非法名 → ok:false invalid_name", (() => { const r = refs.addEditorLabel(doc, "bad name", { cellId: "c1", kind: "row" }); return r.ok === false && r.errorCode === "invalid_name" && typeof r.error === "string"; })());
  ok("layer 缺 layerId → invalid_target", (() => { const r = refs.addEditorLabel(doc, "L", { cellId: "c2", kind: "layer" }); return r.ok === false && r.errorCode === "invalid_target"; })());
  const addLayer = refs.addEditorLabel(doc, "L", { cellId: "c2", kind: "layer", layerId: "u_1" });
  ok("layer 带 layerId 可添加", addLayer.ok === true && addLayer.label.target.layerId === "u_1");
  ok("未知 kind → invalid_target", refs.addEditorLabel(doc, "K", { cellId: "c1", kind: "bogus" }).errorCode === "invalid_target");
  ok("目标单元格不存在 → target_missing", (() => { const r = refs.addEditorLabel(doc, "Ghost", { cellId: "cX", kind: "row" }); return r.ok === false && r.errorCode === "target_missing" && r.error === "目标行已删除"; })());
  ok("target 非对象 → invalid_target", refs.addEditorLabel(doc, "T", null).errorCode === "invalid_target");
  ok("既有标签 id 占用 lbl_1 时取下一个", (() => {
    const d2 = clone(doc);
    d2.labels.push({ id: "lbl_1", name: "used", target: { cellId: "c1", kind: "row" } });
    return refs.addEditorLabel(d2, "fresh", { cellId: "c1", kind: "row" }).label.id === "lbl_2";
  })());
}

section("ID 分配：删除的标签 id 仍被 refBindings 引用时绝不复用（page-ui repro）");
{
  // 复现：lbl_1 被图注引用 → 删除 lbl_1（绑定保留 lbl_1，引用失效）→
  // 新建同名标签指向另一个对象。旧实现分配 lbl_1 会让旧引用静默变成有效 → 必须避免。
  let doc = {
    cells: [
      T("c_tbl", 'label["表标签", table[t in 0..1\n t]]', { kind: "table" }),
      T("c_chart", 'label["图标签", scatter[t,t,t in 0..1]]', { kind: "scatter" }),
    ],
    labels: [{ id: "lbl_1", name: "表标签", target: { cellId: "c_tbl", kind: "table" }, origin: "expr" }],
  };
  doc = refs.bindCaption(doc, "c_tbl", '表注：见 ref["表标签"]').doc;
  doc = refs.bindCaption(doc, "c_chart", '图注：也见 ref["表标签"]').doc;
  eqv("基线：两个图注都绑定 lbl_1", doc.refBindings["caption:c_tbl"], [{ name: "表标签", labelId: "lbl_1" }]);
  eqv("基线：第二个图注也绑定 lbl_1", doc.refBindings["caption:c_chart"], [{ name: "表标签", labelId: "lbl_1" }]);
  ok("基线：引用有效且显示 表 1", refs.resolveRefText(doc, "caption:c_tbl", doc.captions.c_tbl)[0].display === "表 1");

  const del = refs.deleteLabel(doc, "lbl_1");
  ok("删除 lbl_1 成功且 labels 为空", del.ok === true && del.doc.labels.length === 0);
  ok("删除后旧引用失效", refs.resolveRefText(del.doc, "caption:c_tbl", del.doc.captions.c_tbl).every((s) => s.ok === false && s.reason === "标签已删除" && s.labelId === "lbl_1"));

  const add = refs.addEditorLabel(del.doc, "表标签", { cellId: "c_chart", kind: "chart" });
  ok("删除后新建同名标签成功", add.ok === true && add.label.name === "表标签" && add.label.target.cellId === "c_chart");
  ok("新标签 id 不得复用仍被引用的 lbl_1", add.label.id !== "lbl_1", "got " + add.label.id);
  eqv("新 id 单调大于已有/绑定里的最大 lbl_<n> → lbl_2", add.label.id, "lbl_2");
  eqv("旧绑定保留 lbl_1（未被改写）", [add.doc.refBindings["caption:c_tbl"][0].labelId, add.doc.refBindings["caption:c_chart"][0].labelId], ["lbl_1", "lbl_1"]);
  const sTbl = refs.resolveRefText(add.doc, "caption:c_tbl", add.doc.captions.c_tbl);
  const sChart = refs.resolveRefText(add.doc, "caption:c_chart", add.doc.captions.c_chart);
  eqv("旧引用仍失效（不静默指向新对象）", [sTbl[0].ok, sTbl[0].labelId, sTbl[0].reason, sChart[0].ok, sChart[0].labelId, sChart[0].reason], [false, "lbl_1", "标签已删除", false, "lbl_1", "标签已删除"]);
  eqv("新标签此时没有反链（旧引用不被接管）", refs.backlinks(add.doc, add.label.id), []);
  eqv("旧失效 id 仍能看到两处反链", refs.backlinks(add.doc, "lbl_1").map((x) => [x.blockKey, x.ok]), [["caption:c_tbl", false], ["caption:c_chart", false]]);

  // 新出现的 token 才绑定到新标签：旧 token 保持 stale，新 token 得到 lbl_2（显示图 1）
  const doc2 = refs.bindCaption(add.doc, "c_chart", '图注：也见 ref["表标签"]，新增引用 ref["表标签"]。').doc;
  eqv("编辑后：位置 0 旧绑定保留 lbl_1；新增 token 按名绑定 lbl_2", doc2.refBindings["caption:c_chart"], [{ name: "表标签", labelId: "lbl_1" }, { name: "表标签", labelId: "lbl_2" }]);
  eqv("旧 token 仍失效、新 token 有效", (() => {
    const s = refs.resolveRefText(doc2, "caption:c_chart", doc2.captions.c_chart);
    return [[s[0].ok, s[0].reason, s[0].labelId], [s[1].ok, s[1].labelId, s[1].display]];
  })(), [[false, "标签已删除", "lbl_1"], [true, "lbl_2", "图 1"]]);
  eqv("新标签反链只含新 token", refs.backlinks(doc2, "lbl_2").map((x) => [x.blockKey, x.index, x.ok]), [["caption:c_chart", 1, true]]);

  // rebind 旧 token → 新标签：恢复有效，且其它图注绑定不受影响
  const rb = refs.rebindRef(doc2, "caption:c_tbl", 0, "lbl_2");
  ok("把旧失效 token rebind 到新标签成功", rb.ok === true && rb.doc.refBindings["caption:c_tbl"][0].labelId === "lbl_2");
  eqv("rebind 不改其它块绑定（caption:c_chart 仍为原序列）", rb.doc.refBindings["caption:c_chart"], [{ name: "表标签", labelId: "lbl_1" }, { name: "表标签", labelId: "lbl_2" }]);
  ok("rebind 后旧图注显示新标签的图 1", refs.resolveRefText(rb.doc, "caption:c_tbl", rb.doc.captions.c_tbl)[0].display === "图 1");

  // 只有 stale 绑定、没有任何 labels 时也不得复用
  const bare = {
    cells: [T("c1", "x = 1", { kind: "int" })],
    refBindings: { "caption:c1": [{ name: "ghost", labelId: "lbl_1" }] },
  };
  const a2 = refs.addEditorLabel(bare, "ghost", { cellId: "c1", kind: "row" });
  eqv("无 labels 但 stale 绑定 lbl_1 → 新标签取 lbl_2", [a2.ok, a2.label.id], [true, "lbl_2"]);
  eqv("bare 场景下旧 stale token 不指新标签", (() => {
    const d2 = refs.bindCaption(bare, "c1", 'x ref["ghost"]').doc;
    const s = refs.resolveRefText(d2, "caption:c1", d2.captions.c1);
    return [s[0].ok, s[0].labelId, s[0].reason];
  })(), [false, "lbl_1", "标签已删除"]);

  // 单调递增：现有 id 最大值 lbl_5 → 新 id lbl_6
  const d5 = {
    cells: [T("c1", "table[t in 0..1\n t]", { kind: "table" }), T("c2", "x = 1", { kind: "int" })],
    labels: [{ id: "lbl_5", name: "a", target: { cellId: "c1", kind: "table" } }],
  };
  eqv("已有 lbl_5 → 新 id lbl_6（不复用较小空号）", refs.addEditorLabel(d5, "b", { cellId: "c2", kind: "row" }).label.id, "lbl_6");

  // remap 的自动 id 分配同样避开绑定里的外部 id lbl_1；合并外部标签后 ext 指向外部而非副本
  const snap = {
    cells: [
      T("a", 'label["ta", table[t in 0..1\n t]]', { kind: "table" }),
      T("b", 'label["fb", scatter[t,t,t in 0..1]]', { kind: "scatter" }),
    ],
    labels: [
      { id: "lbl_ta", name: "ta", target: { cellId: "a", kind: "table" }, origin: "expr" },
      { id: "lbl_fb", name: "fb", target: { cellId: "b", kind: "chart" }, origin: "expr" },
    ],
    captions: { a: '副本注：ref["ta"] 与外部 ref["ext"]' },
    refBindings: { "caption:a": [{ name: "ta", labelId: "lbl_ta" }, { name: "ext", labelId: "lbl_1" }] },
  };
  // 完整文档有外部标签 lbl_1（ext→x1）与原标签 lbl_ta/lbl_fb
  const fullDoc = {
    cells: snap.cells.concat([{ id: "x1", source: 'label["ext", table[t in 0..1\n t]]', result: { kind: "table" } }]),
    labels: [
      { id: "lbl_ta", name: "ta", target: { cellId: "a", kind: "table" }, origin: "expr" },
      { id: "lbl_fb", name: "fb", target: { cellId: "b", kind: "chart" }, origin: "expr" },
      { id: "lbl_1", name: "ext", target: { cellId: "x1", kind: "table" }, origin: "expr" },
    ],
  };
  const rr = refs.remapRefsForGroupCopy(snap, { a: "a2", b: "b2" }, {
    reservedNames: fullDoc.labels.map((l) => l.name),
    reservedLabelIds: fullDoc.labels.map((l) => l.id),
  });
  ok("remap 成功", rr.ok === true);
  ok("remap 自动新 id 避开绑定里的外部 lbl_1", ![rr.labelMapping.lbl_ta, rr.labelMapping.lbl_fb].includes("lbl_1") && ![rr.labelMapping.lbl_ta, rr.labelMapping.lbl_fb].includes("lbl_ta") && ![rr.labelMapping.lbl_ta, rr.labelMapping.lbl_fb].includes("lbl_fb"), JSON.stringify(rr.labelMapping));
  eqv("remap 自动新 id 从 lbl_2 起（lbl_1 被绑定占用）", rr.labelMapping, { lbl_ta: "lbl_2", lbl_fb: "lbl_3" });
  eqv("副本绑定：组内 ta→ta_2/lbl_2，外部 ext 仍 lbl_1", rr.doc.refBindings["caption:a2"], [{ name: "ta_2", labelId: "lbl_2" }, { name: "ext", labelId: "lbl_1" }]);
  eqv("副本注文本同步改名为 ta_2", rr.doc.captions.a2, '副本注：ref["ta_2"] 与外部 ref["ext"]');
  // 合并
  const merged = {
    cells: fullDoc.cells.concat(clone(rr.doc.cells)),
    labels: fullDoc.labels.concat(clone(rr.doc.labels)),
    captions: Object.assign({}, snap.captions, clone(rr.doc.captions)),
    refBindings: Object.assign({}, snap.refBindings, clone(rr.doc.refBindings)),
  };
  ok("合并后标签 id 唯一（副本没有占用 lbl_1）", new Set(merged.labels.map((l) => l.id)).size === merged.labels.length, JSON.stringify(merged.labels.map((l) => [l.id, l.name])));
  ok("合并后标签名唯一（reservedNames 自动改名）", new Set(merged.labels.map((l) => l.name)).size === merged.labels.length, JSON.stringify(merged.labels.map((l) => l.name)));
  // 编号：表 a=1, x1(ext)=2, a2=3；图 b=1, b2=2
  eqv("合并后副本注：组内 ta_2→副本表 3，外部 ext→外部表 2（不是副本）", refs.resolveRefText(merged, "caption:a2", merged.captions.a2).map((s) => [s.name, s.ok, s.display, s.labelId]), [["ta_2", true, "表 3", "lbl_2"], ["ext", true, "表 2", "lbl_1"]]);
  eqv("合并后原注仍指向原标签/外部", refs.resolveRefText(merged, "caption:a", merged.captions.a).map((s) => [s.name, s.ok, s.display]), [["ta", true, "表 1"], ["ext", true, "表 2"]]);
  ok("remap 显式映射到绑定占用 id lbl_1 → 冲突失败", (() => {
    const bad = refs.remapRefsForGroupCopy(snap, { a: "a2", b: "b2", lbl_ta: "lbl_1" });
    return bad.ok === false && /冲突/.test(bad.error || "");
  })());
}

/* ========================= 重命名 ========================= */

section("renameLabel：只改引用与标签定义，不改普通文本");
{
  const CAP_C1 = '表注：数据见 ref["fit"]，也见 ref["obs"] 与 ref["fit"] 两次；普通 fit 文本。';
  const CAP_C2 = "图注：见 ref[ \"fit\" ] 和 ref['obs']；fit 不提。";
  const CAP_C5 = '正文引用 ref["ed"] 与 ref["fit"]。';
  const SRC_C3 = 'curve[ref["fit"], {t^2, 1.01*t^2}]  # 拟合曲线见 ref["fit"]；普通文字 fit 与 fit2 不变';
  const SRC_C5 = '# 正文：fit 不是 token，ref["obs"]、ref["fit"] 与 ref["ed"] 是。\nz = 1';
  const SRC_C6 = '# ref["fit2"] ref["fitx"] 普通 fit\nw = 2';
  const CAP_C7 = '旧引用 ref["fit"] 与 ref["orphan"] 不动';
  const cells = [
    T("c1", 'label["obs", table[t in 0..4\n  y[t+1]]]', { kind: "table" }),
    T("c2", 'label["fit", scatter[t,y[t+1],it]]', { kind: "scatter" }),
    T("c3", SRC_C3, { kind: "scatter" }),
    T("c4", "g[x_] := x^2", { kind: "formula" }),
    T("c5", SRC_C5, { kind: "int", value: "1" }),
    T("c6", SRC_C6, { kind: "int", value: "2" }),
    T("c7", "x = 7", { kind: "int", value: "7" }),
  ];
  const labels = [
    { id: "lbl_obs", name: "obs", target: { cellId: "c1", kind: "table" }, origin: "expr" },
    { id: "lbl_fit", name: "fit", target: { cellId: "c2", kind: "chart" }, origin: "expr" },
    { id: "lbl_ed", name: "ed", target: { cellId: "c5", kind: "result" }, origin: "editor" },
    { id: "lbl_fit2", name: "fit2", target: { cellId: "c6", kind: "row" }, origin: "editor" },
    { id: "lbl_orphan", name: "orphan", target: { cellId: "cX", kind: "row" }, origin: "editor" },
  ];
  let doc = {
    cells,
    labels,
    captions: { c7: CAP_C7 },
    refBindings: { "caption:c7": [{ name: "fit", labelId: "lbl_gone" }, { name: "orphan", labelId: "lbl_orphan" }] },
  };
  doc = refs.bindCaption(doc, "c1", CAP_C1).doc;
  doc = refs.bindCaption(doc, "c2", CAP_C2).doc;
  doc = refs.bindCaption(doc, "c5", CAP_C5).doc;
  doc = refs.bindSource(doc, "c3", SRC_C3).doc;
  doc = refs.bindSource(doc, "c5", SRC_C5).doc;
  doc = refs.bindSource(doc, "c6", SRC_C6).doc;
  const before = clone(doc);

  // 基线：绑定正确
  eqv("基线 c1 caption 绑定", doc.refBindings["caption:c1"], [{ name: "fit", labelId: "lbl_fit" }, { name: "obs", labelId: "lbl_obs" }, { name: "fit", labelId: "lbl_fit" }]);
  eqv("基线 c7 旧失效 fit 绑定保留", doc.refBindings["caption:c7"][0], { name: "fit", labelId: "lbl_gone" });

  const r1 = refs.renameLabel(doc, "lbl_fit", "  model  ");
  ok("renameLabel 成功（新名 trim）", r1.ok === true && r1.changed === true && r1.newName === "model" && r1.oldName === "fit" && r1.label.id === "lbl_fit" && r1.label.name === "model");
  ok("renameLabel 不修改入参", eq(doc, before));
  ok("rename 后标签 ID 不变、target/origin 不变", (() => {
    const l = r1.doc.labels.find((x) => x.id === "lbl_fit");
    return l.target.cellId === "c2" && l.target.kind === "chart" && l.origin === "expr";
  })());
  eqv("其它标签原样", r1.doc.labels.filter((l) => l.id !== "lbl_fit"), labels.filter((l) => l.id !== "lbl_fit"));
  eqv("changedCaptions", r1.changedCaptions, ["c1", "c2", "c5"]);
  eqv("changedSources", r1.changedSources, ["c2", "c3", "c5"]);
  eqv("changedBlocks（captions 先、sources 后）", r1.changedBlocks, ["caption:c1", "caption:c2", "caption:c5", "src:c2", "src:c3", "src:c5"]);
  ok("definitionChanged/definitionCellId", r1.definitionChanged === true && r1.definitionCellId === "c2");

  // 图注/表注：只改绑定到 lbl_fit 的 token 名字，保留空白/引号，普通 fit 不动
  eqv("c1 表注：两个 fit ref 都改，obs 与普通文本不变", r1.doc.captions.c1, '表注：数据见 ref["model"]，也见 ref["obs"] 与 ref["model"] 两次；普通 fit 文本。');
  eqv("c2 图注：保留引号内空白与单引号 token", r1.doc.captions.c2, "图注：见 ref[ \"model\" ] 和 ref['obs']；fit 不提。");
  eqv("c5 图注：ed 不动、fit 改", r1.doc.captions.c5, '正文引用 ref["ed"] 与 ref["model"]。');
  eqv("c7 旧失效 fit 绑定不改（不碰普通旧文本）", r1.doc.captions.c7, CAP_C7);
  eqv("未变化的 c7 绑定原样", r1.doc.refBindings["caption:c7"], [{ name: "fit", labelId: "lbl_gone" }, { name: "orphan", labelId: "lbl_orphan" }]);

  // 源码：代码计算引用、注释文字引用、label 定义
  const srcOf = (d, id) => d.cells.find((c) => c.id === id).source;
  eqv("c2 源码 label 定义首个字符串改名", srcOf(r1.doc, "c2"), 'label["model", scatter[t,y[t+1],it]]');
  eqv("c3 源码计算引用 + 注释引用改名；普通 fit/fit2 不变", srcOf(r1.doc, "c3"), 'curve[ref["model"], {t^2, 1.01*t^2}]  # 拟合曲线见 ref["model"]；普通文字 fit 与 fit2 不变');
  eqv("c5 源码注释内 fit 改、obs/ed 与普通 fit 不动", srcOf(r1.doc, "c5"), '# 正文：fit 不是 token，ref["obs"]、ref["model"] 与 ref["ed"] 是。\nz = 1');
  eqv("c6 源码中的 fit2/fitx 不受前缀影响", srcOf(r1.doc, "c6"), SRC_C6);
  eqv("c1 源码未变（obs 定义不涉及 fit）", srcOf(r1.doc, "c1"), 'label["obs", table[t in 0..4\n  y[t+1]]]');
  eqv("c4 源码未变", srcOf(r1.doc, "c4"), "g[x_] := x^2");

  // 绑定同步
  eqv("c1 caption 绑定 name 同步", r1.doc.refBindings["caption:c1"], [{ name: "model", labelId: "lbl_fit" }, { name: "obs", labelId: "lbl_obs" }, { name: "model", labelId: "lbl_fit" }]);
  eqv("c2 caption 绑定 name 同步", r1.doc.refBindings["caption:c2"], [{ name: "model", labelId: "lbl_fit" }, { name: "obs", labelId: "lbl_obs" }]);
  eqv("c5 caption 绑定 ed 保留、fit→model", r1.doc.refBindings["caption:c5"], [{ name: "ed", labelId: "lbl_ed" }, { name: "model", labelId: "lbl_fit" }]);
  eqv("c3 源码绑定同步（2 个 token）", r1.doc.refBindings["src:c3"], [{ name: "model", labelId: "lbl_fit" }, { name: "model", labelId: "lbl_fit" }]);
  eqv("c5 源码绑定：obs/model/ed", r1.doc.refBindings["src:c5"], [{ name: "obs", labelId: "lbl_obs" }, { name: "model", labelId: "lbl_fit" }, { name: "ed", labelId: "lbl_ed" }]);
  eqv("c6 源码绑定未变", r1.doc.refBindings["src:c6"], [{ name: "fit2", labelId: "lbl_fit2" }, { name: "fitx", labelId: null }]);
  ok("c2 只有标签定义、没有 ref：不产生 src:c2 绑定", r1.doc.refBindings["src:c2"] === undefined);

  // 改名后解析
  eqv("改名后 c1 caption 解析", refs.resolveRefText(r1.doc, "caption:c1", r1.doc.captions.c1).map((s) => [s.name, s.ok, s.display, s.labelId]), [
    ["model", true, "图 1", "lbl_fit"],
    ["obs", true, "表 1", "lbl_obs"],
    ["model", true, "图 1", "lbl_fit"],
  ]);
  eqv("改名后 c3 源码两个 token 有效", refs.resolveRefText(r1.doc, "src:c3", r1.doc.captions ? srcOf(r1.doc, "c3") : "").map((s) => [s.ok, s.display]), [[true, "图 1"], [true, "图 1"]]);
  eqv("改名后 c7 旧失效引用仍失效、orphan 仍目标缺失", refs.resolveRefText(r1.doc, "caption:c7", r1.doc.captions.c7).map((s) => [s.ok, s.reason]), [[false, "标签已删除"], [false, "目标行已删除"]]);
  eqv("改名后 c6 fit2 有效、fitx 未绑定", refs.resolveRefText(r1.doc, "src:c6", srcOf(r1.doc, "c6")).map((s) => [s.name, s.ok, s.display]), [["fit2", true, "行 6"], ["fitx", false, "失效引用:fitx"]]);
  ok("改名后 token 数/绑定数保持对齐", r1.doc.captions.c1.length > 0 && refs.parseRefTokens(r1.doc.captions.c1).length === 3 && r1.doc.refBindings["caption:c1"].length === 3);
  eqv("反链 ed 仍有 c5 caption/src", refs.backlinks(r1.doc, "lbl_ed").map((x) => [x.blockKey, x.index]), [["caption:c5", 0], ["src:c5", 2]]);
  eqv("反链 orphan 仍有 c7", refs.backlinks(r1.doc, "lbl_orphan").map((x) => [x.blockKey, x.index]), [["caption:c7", 1]]);
  eqv("反链 fit 改后仍指向原 id（c7 stale 不计）", refs.backlinks(r1.doc, "lbl_fit").map((x) => [x.blockKey, x.index]), [["caption:c1", 0], ["caption:c1", 2], ["caption:c2", 0], ["caption:c5", 1], ["src:c3", 0], ["src:c3", 1], ["src:c5", 1]]);

  // 失败路径（在改名后的 doc 上）
  {
    const fail1 = refs.renameLabel(r1.doc, "lbl_fit", "obs");
    ok("重命名为已存在名字 → ok:false、existing、doc 原样", fail1.ok === false && fail1.errorCode === "duplicate_name" && fail1.existing.id === "lbl_obs" && fail1.doc === r1.doc && fail1.changed === false);
    const fail2 = refs.renameLabel(r1.doc, "lbl_fit", "bad name");
    ok("重命名为非法名 → ok:false invalid_name", fail2.ok === false && fail2.errorCode === "invalid_name" && fail2.doc === r1.doc && fail2.changedBlocks.length === 0);
    const fail3 = refs.renameLabel(r1.doc, "lbl_nope", "whatever");
    ok("重命名不存在的标签 → ok:false not_found", fail3.ok === false && fail3.errorCode === "not_found" && fail3.doc === r1.doc);
    const same = refs.renameLabel(r1.doc, "lbl_fit", " model ");
    ok("重命名为同名（trim 后相同）→ ok:true、changed:false、无块变化", same.ok === true && same.changed === false && same.doc === r1.doc && eq(same.changedBlocks, []));
  }

  // 再改 obs → observations（expr 定义 + 图注/源码/注释）
  const r2 = refs.renameLabel(r1.doc, "lbl_obs", "observations");
  ok("第二次改名成功", r2.ok === true && r2.changed === true && r2.newName === "observations");
  eqv("obs 定义改写", srcOf(r2.doc, "c1"), 'label["observations", table[t in 0..4\n  y[t+1]]]');
  eqv("c1 表注 obs 改名（model 不变、普通 fit 不变）", r2.doc.captions.c1, '表注：数据见 ref["model"]，也见 ref["observations"] 与 ref["model"] 两次；普通 fit 文本。');
  eqv("c2 图注 obs 改名（保留单引号）", r2.doc.captions.c2, "图注：见 ref[ \"model\" ] 和 ref['observations']；fit 不提。");
  eqv("c5 源码注释 obs 改名（model/ed 不变）", srcOf(r2.doc, "c5"), '# 正文：fit 不是 token，ref["observations"]、ref["model"] 与 ref["ed"] 是。\nz = 1');
  eqv("changedSources：c1（定义）与 c5（源码注释中的 obs token）", r2.changedSources, ["c1", "c5"]);
  eqv("changedCaptions c1,c2", r2.changedCaptions, ["c1", "c2"]);
  eqv("changedBlocks 含定义所在 src:c1", r2.changedBlocks, ["caption:c1", "caption:c2", "src:c1", "src:c5"]);
  ok("definitionChanged/definitionCellId → c1", r2.definitionChanged === true && r2.definitionCellId === "c1");
  eqv("obs 源码绑定保留 id 更新 name", r2.doc.refBindings["src:c5"], [{ name: "observations", labelId: "lbl_obs" }, { name: "model", labelId: "lbl_fit" }, { name: "ed", labelId: "lbl_ed" }]);
  eqv("改名后解析 c2 caption：model 图1、observations 表1", refs.resolveRefText(r2.doc, "caption:c2", r2.doc.captions.c2).map((s) => [s.name, s.ok, s.display]), [["model", true, "图 1"], ["observations", true, "表 1"]]);

  // 编辑器标签改名：不碰任何 label 定义/普通文本
  const r3 = refs.renameLabel(r2.doc, "lbl_ed", "editor2");
  ok("编辑器标签改名成功", r3.ok === true && r3.definitionChanged === false);
  eqv("ed→editor2 只改 c5 图注/源码", [r3.changedSources, r3.changedCaptions, r3.changedBlocks], [["c5"], ["c5"], ["caption:c5", "src:c5"]]);
  eqv("c5 caption ed 改名", r3.doc.captions.c5, '正文引用 ref["editor2"] 与 ref["model"]。');
  eqv("c5 源码 ed 改名", srcOf(r3.doc, "c5"), '# 正文：fit 不是 token，ref["observations"]、ref["model"] 与 ref["editor2"] 是。\nz = 1');
  eqv("c1/c2 定义不因编辑器标签改名而变", [srcOf(r3.doc, "c1"), srcOf(r3.doc, "c2")], ['label["observations", table[t in 0..4\n  y[t+1]]]', 'label["model", scatter[t,y[t+1],it]]']);
  eqv("改名后 orphan 只改 caption c7 的 token（stale fit 不动）", (() => {
    const r4 = refs.renameLabel(r3.doc, "lbl_orphan", "ghost");
    return [r4.ok, r4.changedSources, r4.changedCaptions, r4.changedBlocks, r4.doc.captions.c7, r4.definitionChanged, refs.resolveRefText(r4.doc, "caption:c7", r4.doc.captions.c7).map((s) => [s.name, s.ok, s.reason])];
  })(), [true, [], ["c7"], ["caption:c7"], '旧引用 ref["fit"] 与 ref["ghost"] 不动', false, [["fit", false, "标签已删除"], ["ghost", false, "目标行已删除"]]]);
}

section("renameLabel：定义识别边界（origin/目标单元/注释/其它单元）");
{
  // origin 为 editor 但目标源码里存在匹配定义 → 仍改写定义
  const d1 = {
    cells: [T("q1", 'label["foo", table[t in 0..2\n t]]', { kind: "table" })],
    labels: [{ id: "lbl_foo", name: "foo", target: { cellId: "q1", kind: "table" }, origin: "editor" }],
  };
  const r1 = refs.renameLabel(d1, "lbl_foo", "bar");
  ok("origin=editor 但目标源码有 label[\"foo\",…] → 仍改写定义", r1.ok === true && r1.doc.cells[0].source.startsWith('label["bar", table[') && r1.definitionChanged === true && r1.definitionCellId === "q1");
  // 注释里的 label["foo", …] 不算定义，不改
  const d2 = {
    cells: [T("q1", '# label["foo", table[\n t in 0..2\n t]]', { kind: "table" })],
    labels: [{ id: "lbl_foo", name: "foo", target: { cellId: "q1", kind: "table" }, origin: "expr" }],
  };
  const r2 = refs.renameLabel(d2, "lbl_foo", "bar");
  ok("注释里的 label 定义不改写", r2.ok === true && r2.doc.cells[0].source === d2.cells[0].source && r2.definitionChanged === false && eq(r2.changedBlocks, []));
  // 目标源码里没有匹配定义 → 不改别处同名定义
  const d3 = {
    cells: [
      T("q1", "x = 1", { kind: "int", value: "1" }),
      T("q2", 'label["foo", table[t in 0..2\n t]]', { kind: "table" }),
    ],
    labels: [{ id: "lbl_foo", name: "foo", target: { cellId: "q1", kind: "table" }, origin: "expr" }],
  };
  const r3 = refs.renameLabel(d3, "lbl_foo", "bar");
  ok("只改目标单元格的定义；其它单元格同名定义不动", r3.ok === true && r3.doc.cells[0].source === "x = 1" && r3.doc.cells[1].source === d3.cells[1].source && r3.definitionChanged === false && eq(r3.changedBlocks, []));
  // 定义中名字含转义/邻近文本：只替换 name 区域
  const d4 = {
    cells: [T("q1", 'label["foo" ,table[t in 0..2\n t]]\n# foo', { kind: "table" })],
    labels: [{ id: "lbl_foo", name: "foo", target: { cellId: "q1", kind: "table" }, origin: "expr" }],
  };
  const r4 = refs.renameLabel(d4, "lbl_foo", "bar");
  eqv("定义中引号内名字替换、空格/注释保留", r4.doc.cells[0].source, 'label["bar" ,table[t in 0..2\n t]]\n# foo');
  // 只有已绑定 token 被改：未绑定且名字不同的 token 与普通文本保持
  const d5 = {
    cells: [
      T("q1", 'label["obs", table[t in 0..1\n t]]', { kind: "table" }),
      T("q2", '# ref["fit"] 与普通 fit 与 ref[\'fit2\']', { kind: "int", value: "1" }),
    ],
    labels: [
      { id: "lbl_obs", name: "obs", target: { cellId: "q1", kind: "table" }, origin: "expr" },
      { id: "lbl_fit", name: "fit", target: { cellId: "q1", kind: "table" } },
    ],
  };
  const r5 = refs.renameLabel(d5, "lbl_fit", "model");
  eqv("源码注释 token 改名，普通 fit/fit2 不变", r5.doc.cells[1].source, '# ref["model"] 与普通 fit 与 ref[\'fit2\']');
  ok("改名后 token 绑定数组同步 name", eq(r5.doc.refBindings["src:q2"], [{ name: "model", labelId: "lbl_fit" }, { name: "fit2", labelId: null }]));
  // 一条 caption 里同一标签多次出现全部改，且相邻其它标签不受影响
  let d6 = {
    cells: [T("q1", 'label["a", table[t in 0..1\n t]]', { kind: "table" }), T("q2", 'label["b", scatter[t,t,t in 0..1]]', { kind: "scatter" })],
    labels: [
      { id: "la", name: "a", target: { cellId: "q1", kind: "table" }, origin: "expr" },
      { id: "lb", name: "b", target: { cellId: "q2", kind: "chart" }, origin: "expr" },
    ],
  };
  d6 = refs.bindCaption(d6, "q1", 'A ref["a"] B ref["b"] C ref["a"] D').doc;
  const r6 = refs.renameLabel(d6, "la", "alpha");
  eqv("同一 captions 多处+相邻标签全部正确", r6.doc.captions.q1, 'A ref["alpha"] B ref["b"] C ref["alpha"] D');
  eqv("绑定序列", r6.doc.refBindings["caption:q1"], [{ name: "alpha", labelId: "la" }, { name: "b", labelId: "lb" }, { name: "alpha", labelId: "la" }]);
}

/* ========================= 标签查询/辅助 ========================= */

section("labelById / labelByName / labelsForCell / suggestLabelName / block helpers");
{
  const doc = {
    cells: [{ id: "c1", source: "x = 1" }, { id: "c2", source: "y = 2" }, { id: "c:3", source: "z = 3" }],
    labels: [
      { id: "lbl_obs", name: "obs", target: { cellId: "c1", kind: "row" }, origin: "expr" },
      { id: "lbl_fit", name: "fit", target: { cellId: "c2", kind: "chart" }, origin: "editor" },
      { id: "lbl_r2", name: "r2", target: { cellId: "c2", kind: "row" }, origin: "editor" },
      { id: "lbl_dup", name: "obs", target: { cellId: "c2", kind: "row" }, origin: "editor" },
    ],
    captions: { c1: '见 ref["fit"]', c2: "" },
    refBindings: { "caption:c1": [{ name: "fit", labelId: "lbl_fit" }] },
  };
  ok("labelById 找到并返回规范化副本", (() => {
    const l = refs.labelById(doc, "lbl_obs");
    return l && l.id === "lbl_obs" && l.name === "obs" && l.origin === "expr" && l.target.cellId === "c1";
  })());
  ok("labelById 未知/空 → null", refs.labelById(doc, "nope") === null && refs.labelById(doc, "") === null && refs.labelById(null, "x") === null);
  ok("labelByName trim 查找", (() => {
    const l = refs.labelByName(doc, "  fit ");
    return l && l.id === "lbl_fit";
  })());
  ok("labelByName 重名取第一个", refs.labelByName(doc, "obs").id === "lbl_obs");
  ok("labelByName 非法/未知 → null", refs.labelByName(doc, "bad name") === null && refs.labelByName(doc, "zzz") === null);
  eqv("labelsForCell 返回该单元格全部标签（重名标签在规范化时已丢弃 lbl_dup）", refs.labelsForCell(doc, "c2").map((l) => l.id), ["lbl_fit", "lbl_r2"]);
  eqv("labelsForCell 未知 → []", refs.labelsForCell(doc, "nope"), []);
  ok("labelById 返回副本（修改不影响 doc）", (() => {
    const l = refs.labelById(doc, "lbl_obs");
    l.name = "hacked";
    return refs.labelById(doc, "lbl_obs").name === "obs";
  })());
  // suggestLabelName
  ok("suggestLabelName 未占用时原样返回", refs.suggestLabelName(doc, "new") === "new");
  ok("suggestLabelName 占用时加 _2", refs.suggestLabelName(doc, "fit") === "fit_2");
  ok("suggestLabelName 占用 _2 时加 _3", refs.suggestLabelName({ labels: [{ id: "a", name: "fit", target: { cellId: "c", kind: "row" } }, { id: "b", name: "fit_2", target: { cellId: "c", kind: "row" } }] }, "fit") === "fit_3");
  ok("suggestLabelName 非法字符清理", refs.suggestLabelName(doc, "a b") === "a_b");
  ok("suggestLabelName 空/emoji → 标签", refs.suggestLabelName(doc, "📈") === "标签" && refs.suggestLabelName(doc, "") === "标签");
  ok("suggestLabelName 结果始终合法且唯一", (() => {
    const n = refs.suggestLabelName(doc, "a b");
    return refs.validLabelName(n).ok && !doc.labels.some((l) => l.name === n);
  })());
  // block helpers
  eqv("parseBlockKey caption", refs.parseBlockKey("caption:c1"), { kind: "caption", cellId: "c1", blockKey: "caption:c1" });
  eqv("parseBlockKey src（cellId 可含冒号）", refs.parseBlockKey("src:c:3"), { kind: "src", cellId: "c:3", blockKey: "src:c:3" });
  ok("parseBlockKey 非法 → null", refs.parseBlockKey("bogus") === null && refs.parseBlockKey("caption:") === null && refs.parseBlockKey(null) === null);
  eqv("blockTextFor caption", refs.blockTextFor(doc, "caption:c1"), '见 ref["fit"]');
  eqv("blockTextFor 空 caption 返回空串（存在）", refs.blockTextFor(doc, "caption:c2"), "");
  eqv("blockTextFor 缺失 caption → null", refs.blockTextFor(doc, "caption:nope"), null);
  eqv("blockTextFor src", refs.blockTextFor(doc, "src:c:3"), "z = 3");
  eqv("blockTextFor 缺失 src → null", refs.blockTextFor(doc, "src:nope"), null);
}

/* ========================= 复制组重映射 ========================= */

section("remapRefsForGroupCopy：组内引用跟随副本、组外保持原目标");
{
  const makeFull = () => {
    let full = {
      cells: [
        T("g1", 'label["tab", table[t in 0..2\n t]]', { kind: "table" }),
        T("g2", 'label["fig", scatter[t,t^2,t in 0..2]]', { kind: "scatter" }),
        T("g3", 'curve[ref["fig"], {2*t}] # 见 ref["fig"] 与外部 ref["ext"]', { kind: "scatter" }),
        T("x1", 'label["ext", table[t in 0..1\n t]]', { kind: "table" }),
      ],
      labels: [
        { id: "lbl_tab", name: "tab", target: { cellId: "g1", kind: "table" }, origin: "expr" },
        { id: "lbl_fig", name: "fig", target: { cellId: "g2", kind: "chart" }, origin: "expr" },
        { id: "lbl_ext", name: "ext", target: { cellId: "x1", kind: "table" }, origin: "expr" },
      ],
    };
    full = refs.bindCaption(full, "g1", '表注：见 ref["fig"] 与 ref["tab"] 及外部 ref["ext"]').doc;
    full = refs.bindCaption(full, "g2", '图注：见 ref["tab"]').doc;
    full = refs.bindSource(full, "g3", full.cells.find((c) => c.id === "g3").source).doc;
    return full;
  };
  const full = makeFull();
  const snapshot = () => {
    const f = makeFull();
    return {
      cells: clone(f.cells.slice(0, 3)),
      labels: clone(f.labels.filter((l) => l.id !== "lbl_ext")),
      captions: { g1: f.captions.g1, g2: f.captions.g2 },
      refBindings: {
        "caption:g1": clone(f.refBindings["caption:g1"]),
        "caption:g2": clone(f.refBindings["caption:g2"]),
        "src:g3": clone(f.refBindings["src:g3"]),
      },
    };
  };
  const snap = snapshot();
  const snapBefore = clone(snap);

  // 仅给 cell 映射：自动生成标签 id、保留名字与 token 文本
  const r = refs.remapRefsForGroupCopy(snap, { g1: "g1b", g2: "g2b", g3: "g3b" });
  ok("remap 成功", r.ok === true && r.changedBlocks.length > 0);
  eqv("cellMapping", r.cellMapping, { g1: "g1b", g2: "g2b", g3: "g3b" });
  ok("自动分配新 labelId（不与旧 id 冲突）", r.labelMapping.lbl_tab !== "lbl_tab" && r.labelMapping.lbl_fig !== "lbl_fig" && r.labelMapping.lbl_tab !== r.labelMapping.lbl_fig, JSON.stringify(r.labelMapping));
  const newTabId = r.labelMapping.lbl_tab;
  const newFigId = r.labelMapping.lbl_fig;
  eqv("labels：新 id、target 指向副本 cell、名字不变", r.doc.labels.map((l) => [l.id, l.name, l.target.cellId, l.target.kind]), [[newTabId, "tab", "g1b", "table"], [newFigId, "fig", "g2b", "chart"]]);
  ok("nameMapping 为空（未改名）", eq(r.nameMapping, {}));
  eqv("cells 新 id；运行时 result 被剥离", r.doc.cells.map((c) => c.id), ["g1b", "g2b", "g3b"]);
  ok("副本 cell 无 result/stale 等运行时字段", r.doc.cells.every((c) => !("result" in c) && !("stale" in c) && !("errors" in c)));
  eqv("captions 键重映射、文本不变", Object.keys(r.doc.captions), ["g1b", "g2b"]);
  eqv("caption 文本不变", [r.doc.captions.g1b, r.doc.captions.g2b], [snap.captions.g1, snap.captions.g2]);
  eqv("caption:g1b 绑定：组内→新 id、组外 ext 保留旧 id", r.doc.refBindings["caption:g1b"], [{ name: "fig", labelId: newFigId }, { name: "tab", labelId: newTabId }, { name: "ext", labelId: "lbl_ext" }]);
  eqv("caption:g2b 绑定", r.doc.refBindings["caption:g2b"], [{ name: "tab", labelId: newTabId }]);
  eqv("src:g3b 绑定：两个 fig → 新 id、ext 保留", r.doc.refBindings["src:g3b"], [{ name: "fig", labelId: newFigId }, { name: "fig", labelId: newFigId }, { name: "ext", labelId: "lbl_ext" }]);
  eqv("源码文本不变（未改名）", r.doc.cells[2].source, snap.cells[2].source);
  ok("旧 snapshot 不被修改", eq(snap, snapBefore));
  ok("旧键不从结果中泄漏", !("caption:g1" in r.doc.captions) && !("caption:g1" in r.doc.refBindings) && !("src:g3" in r.doc.refBindings));

  // 未改名时：副本快照自身能解析组内引用；外部 label id 在快照里不存在（合并回完整文档后才可解析）。
  // 注意：同名标签不能直接与原文档合并（normalizeLabels 按 name 去重）——要合并须同时给新名字，见下。
  const rval = (blockKey, text) => refs.resolveRefText(r.doc, blockKey, text).map((s) => [s.name, s.ok, s.display]);
  eqv("副本快照自身：fig→副本图 1、tab→副本表 1、ext 在快照外（未合并）→标签已删除", rval("caption:g1b", r.doc.captions.g1b), [["fig", true, "图 1"], ["tab", true, "表 1"], ["ext", false, "失效引用:ext"]]);
  eqv("副本源码：fig→副本图 1（快照内两张图：g2b=1,g3b=2）", rval("src:g3b", r.doc.cells.find((c) => c.id === "g3b").source), [["fig", true, "图 1"], ["fig", true, "图 1"], ["ext", false, "失效引用:ext"]]);
  eqv("副本标签反链只含副本块", refs.backlinks(r.doc, newFigId).map((x) => x.blockKey), ["caption:g1b", "src:g3b", "src:g3b"]);
  eqv("未改名副本与原文档合并时同名标签被规范化去重（提醒：复制组必须提供唯一新名）", refs.normalizeLabels(full.labels.concat(clone(r.doc.labels))).map((l) => l.name), ["tab", "fig", "ext"]);

  // 显式标签映射 + 新名字：token 名字、label 定义一起改；外部引用不受影响
  const r2 = refs.remapRefsForGroupCopy(snap, {
    g1: "g1b", g2: "g2b", g3: "g3b",
    lbl_tab: { id: "lbl_tab2", name: "tab_2" },
    lbl_fig: { id: "lbl_fig2", name: "fig_2" },
  });
  ok("显式映射 + 改名成功", r2.ok === true);
  eqv("labelMapping", r2.labelMapping, { lbl_tab: "lbl_tab2", lbl_fig: "lbl_fig2" });
  eqv("nameMapping", r2.nameMapping, { lbl_tab: "tab_2", lbl_fig: "fig_2" });
  eqv("labels 新 id/名/target", r2.doc.labels.map((l) => [l.id, l.name, l.target.cellId]), [["lbl_tab2", "tab_2", "g1b"], ["lbl_fig2", "fig_2", "g2b"]]);
  eqv("副本表注：组内 token 改名、外部 ext 不动", r2.doc.captions.g1b, '表注：见 ref["fig_2"] 与 ref["tab_2"] 及外部 ref["ext"]');
  eqv("副本图注改名", r2.doc.captions.g2b, '图注：见 ref["tab_2"]');
  eqv("副本源码：计算 ref、注释 ref 改名；外部 ext 与普通文本不动", r2.doc.cells.find((c) => c.id === "g3b").source, 'curve[ref["fig_2"], {2*t}] # 见 ref["fig_2"] 与外部 ref["ext"]');
  eqv("副本 label 定义改名（g1 tab→tab_2，g2 fig→fig_2）", [r2.doc.cells.find((c) => c.id === "g1b").source, r2.doc.cells.find((c) => c.id === "g2b").source], ['label["tab_2", table[t in 0..2\n t]]', 'label["fig_2", scatter[t,t^2,t in 0..2]]']);
  eqv("改名的绑定 name 同步", r2.doc.refBindings["caption:g1b"], [{ name: "fig_2", labelId: "lbl_fig2" }, { name: "tab_2", labelId: "lbl_tab2" }, { name: "ext", labelId: "lbl_ext" }]);
  eqv("未改名外部 ext 绑定保持", r2.doc.refBindings["src:g3b"][2], { name: "ext", labelId: "lbl_ext" });
  // 合并后按名字解析也能分辨：原 tab vs 副本 tab_2
  const merged2 = {
    cells: full.cells.concat(clone(r2.doc.cells)),
    labels: full.labels.concat(clone(r2.doc.labels)),
    captions: Object.assign({}, full.captions, clone(r2.doc.captions)),
    refBindings: Object.assign({}, full.refBindings, clone(r2.doc.refBindings)),
  };
  // 合并后的编号：表 g1=1, x1(ext)=2, g1b=3；图 g2=1, g3=2, g2b=3, g3b=4
  eqv("改名后合并：副本表注解析到副本编号（fig_2→图3、tab_2→表3、ext→外部表2）", refs.resolveRefText(merged2, "caption:g1b", merged2.captions.g1b).map((s) => s.display), ["图 3", "表 3", "表 2"]);
  eqv("改名后合并：原表注仍是原编号（图1/表1/外部表2）", refs.resolveRefText(merged2, "caption:g1", merged2.captions.g1).map((s) => s.display), ["图 1", "表 1", "表 2"]);
  eqv("改名后合并：副本源码 fig_2→副本图 3、ext→外部表 2", refs.resolveRefText(merged2, "src:g3b", merged2.cells.find((c) => c.id === "g3b").source).map((s) => [s.name, s.ok, s.display]), [["fig_2", true, "图 3"], ["fig_2", true, "图 3"], ["ext", true, "表 2"]]);
  eqv("改名后合并：原源码仍是原图 1/表 2", refs.resolveRefText(merged2, "src:g3", merged2.cells.find((c) => c.id === "g3").source).map((s) => [s.name, s.ok, s.display]), [["fig", true, "图 1"], ["fig", true, "图 1"], ["ext", true, "表 2"]]);
  eqv("改名后合并：副本标签反链只含副本块", refs.backlinks(merged2, "lbl_fig2").map((x) => x.blockKey), ["caption:g1b", "src:g3b", "src:g3b"]);
  eqv("改名后合并：原标签反链只含原块", refs.backlinks(merged2, "lbl_fig").map((x) => x.blockKey), ["caption:g1", "src:g3", "src:g3"]);
  ok("改名后合并：标签名全局唯一", new Set(merged2.labels.map((l) => l.name)).size === merged2.labels.length);

  // 只给 cell 映射 + reservedNames/reservedLabelIds：自动生成唯一名与不冲突的新 id，可直接合并
  const r4 = refs.remapRefsForGroupCopy(snap, { g1: "g1b", g2: "g2b", g3: "g3b" }, {
    reservedNames: full.labels.map((l) => l.name),
    reservedLabelIds: full.labels.map((l) => l.id),
  });
  ok("reserved 选项：成功", r4.ok === true);
  ok("自动新 id 避开 reservedLabelIds / 旧 id", !["lbl_tab", "lbl_fig", "lbl_ext"].includes(r4.labelMapping.lbl_tab) && !["lbl_tab", "lbl_fig", "lbl_ext", r4.labelMapping.lbl_tab].includes(r4.labelMapping.lbl_fig), JSON.stringify(r4.labelMapping));
  eqv("自动唯一名 nameMapping", r4.nameMapping, { lbl_tab: "tab_2", lbl_fig: "fig_2" });
  eqv("新标签名/目标", r4.doc.labels.map((l) => [l.name, l.target.cellId]), [["tab_2", "g1b"], ["fig_2", "g2b"]]);
  eqv("自动改名后 token/定义同步（表注）", r4.doc.captions.g1b, '表注：见 ref["fig_2"] 与 ref["tab_2"] 及外部 ref["ext"]');
  eqv("自动改名后源码同步", r4.doc.cells.find((c) => c.id === "g3b").source, 'curve[ref["fig_2"], {2*t}] # 见 ref["fig_2"] 与外部 ref["ext"]');
  eqv("自动改名后标签定义同步", [r4.doc.cells.find((c) => c.id === "g1b").source, r4.doc.cells.find((c) => c.id === "g2b").source], ['label["tab_2", table[t in 0..2\n t]]', 'label["fig_2", scatter[t,t^2,t in 0..2]]']);
  const merged4 = {
    cells: full.cells.concat(clone(r4.doc.cells)),
    labels: full.labels.concat(clone(r4.doc.labels)),
    captions: Object.assign({}, full.captions, clone(r4.doc.captions)),
    refBindings: Object.assign({}, full.refBindings, clone(r4.doc.refBindings)),
  };
  ok("reserved 选项：合并后标签 id/name 均唯一", (() => {
    const ids = merged4.labels.map((l) => l.id);
    const names = merged4.labels.map((l) => l.name);
    return new Set(ids).size === ids.length && new Set(names).size === names.length;
  })());
  eqv("reserved 选项：合并后副本表注 → 副本图3/副本表3/外部表2", refs.resolveRefText(merged4, "caption:g1b", merged4.captions.g1b).map((s) => [s.ok, s.display]), [[true, "图 3"], [true, "表 3"], [true, "表 2"]]);
  eqv("reserved 选项：合并后原表注不变（图1/表1/表2）", refs.resolveRefText(merged4, "caption:g1", merged4.captions.g1).map((s) => s.display), ["图 1", "表 1", "表 2"]);
  eqv("reserved 选项：合并后副本源码 fig_2→图3、ext→表2", refs.resolveRefText(merged4, "src:g3b", merged4.cells.find((c) => c.id === "g3b").source).map((s) => s.display), ["图 3", "图 3", "表 2"]);
  eqv("reserved 选项：副本反链只含副本块", refs.backlinks(merged4, r4.labelMapping.lbl_fig).map((x) => x.blockKey), ["caption:g1b", "src:g3b", "src:g3b"]);
  ok("reserved 选项：自动新 id 与 reserved 冲突不会产生", (() => {
    const bad = refs.remapRefsForGroupCopy(snap, { lbl_tab: "lbl_ext" }, { reservedLabelIds: ["lbl_ext"] });
    return bad.ok === false && /冲突/.test(bad.error || "");
  })());

  // 错误路径
  ok("mapping 非对象 → ok:false", refs.remapRefsForGroupCopy(snap, null).ok === false);
  ok("mapping 值非法 → ok:false", refs.remapRefsForGroupCopy(snap, { g1: 5 }).ok === false);
  ok("mapping 中非法新名 → ok:false", refs.remapRefsForGroupCopy(snap, { lbl_tab: { id: "lbl_x", name: "bad name" } }).ok === false);
  ok("新 labelId 与现有未映射标签冲突 → ok:false", (() => {
    const bad = refs.remapRefsForGroupCopy(snap, { lbl_tab: "lbl_fig" });
    return bad.ok === false && /冲突/.test(bad.error || "");
  })());
  ok("两个标签映射到同一新 id → ok:false", (() => {
    const bad = refs.remapRefsForGroupCopy(snap, { lbl_tab: "lbl_same", lbl_fig: "lbl_same" });
    return bad.ok === false && /同一个新 ID/.test(bad.error || "");
  })());
  ok("失败时 doc 原样", refs.remapRefsForGroupCopy(snap, null).doc === snap);

  // keepRuntime 选项
  const r3 = refs.remapRefsForGroupCopy(snap, { g1: "g1b", g2: "g2b", g3: "g3b" }, { keepRuntime: true });
  ok("opts.keepRuntime 保留 result", r3.ok === true && r3.doc.cells[0].result && r3.doc.cells[0].result.kind === "table");
}

section("remapRefsForGroupCopy：图层 id 映射（target.layerId）；settings 由 page 处理");
{
  const doc = {
    cells: [T("ch", 'label["a", scatter[t,t,t in 0..1]]', { kind: "scatter" })],
    labels: [{ id: "lbl_L", name: "L", target: { cellId: "ch", kind: "layer", layerId: "u_1" } }],
    settings: { scatterUI: { ch: { layers: [{ id: "u_1", name: "拟合", expr: "a*t" }] } } },
  };
  const r = refs.remapRefsForGroupCopy(doc, { ch: "ch2", u_1: "u_9" });
  ok("layer 标签 target.cellId/layerId 随映射", r.ok === true && r.doc.labels[0].target.cellId === "ch2" && r.doc.labels[0].target.layerId === "u_9");
  eqv("cell id 已映射", r.doc.cells[0].id, "ch2");
  ok("settings 未被本函数改写（page 需自行重命名 layers/layerOverrides 并传入映射）", eq(r.doc.settings, doc.settings));
}

/* ========================= DOM helper（最小 fake DOM） ========================= */

class FakeText {
  constructor(data) {
    this.nodeType = 3;
    this.data = data;
    this.textContent = data;
    this.parentNode = null;
  }
}
class FakeElement {
  constructor(tag, ownerDocument) {
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.childNodes = [];
    this.parentNode = null;
    this._attrs = {};
    this._listeners = {};
    this.className = "";
    this.title = "";
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  setAttribute(k, v) {
    this._attrs[k] = String(v);
    if (k === "class") this.className = String(v);
    if (k === "title") this.title = String(v);
  }
  getAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null;
  }
  appendChild(n) {
    this.childNodes.push(n);
    n.parentNode = this;
    return n;
  }
  removeChild(n) {
    const i = this.childNodes.indexOf(n);
    if (i >= 0) this.childNodes.splice(i, 1);
    n.parentNode = null;
    return n;
  }
  addEventListener(type, fn) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(fn);
  }
  dispatch(type, ev) {
    for (const fn of this._listeners[type] || []) fn(ev || { type: type });
  }
  get textContent() {
    return this.childNodes.map((n) => (n.textContent == null ? "" : n.textContent)).join("");
  }
  set textContent(v) {
    this.childNodes = [];
    if (v !== "" && v != null) this.childNodes.push(new FakeText(String(v)));
  }
}
class FakeDocument {
  createElement(tag) {
    return new FakeElement(tag, this);
  }
  createTextNode(t) {
    return new FakeText(String(t));
  }
}

section("renderRefText / renderRefPreview：最小 fake DOM");
{
  const fd = new FakeDocument();
  const host = fd.createElement("div");
  const doc = {
    cells: [
      T("c1", 'label["obs", table[t in 0..1\n t]]', { kind: "table" }),
      T("c2", 'label["fit", scatter[t,t,t in 0..1]]', { kind: "scatter" }),
    ],
    labels: [
      { id: "lbl_obs", name: "obs", target: { cellId: "c1", kind: "table" }, origin: "expr" },
      { id: "lbl_fit", name: "fit", target: { cellId: "c2", kind: "chart" }, origin: "expr" },
    ],
  };
  const text = '数据 <b>见</b> ref["fit"]，另见 ref["obs"] 与 ref["nope"]。';
  const resolved = refs.resolveRefText(doc, "caption:c1", text);
  const events = [];
  const r = refs.renderRefText(host, text, {
    resolve: (tok, i) => resolved[i],
    blockKey: "caption:c1",
    onClick: (state, i, ev) => events.push({ type: "click", state: state, i: i, ev: ev }),
    onHover: (state, i, ev) => events.push({ type: "hover", state: state, i: i, ev: ev }),
    onLeave: (state, i, ev) => events.push({ type: "leave", state: state, i: i, ev: ev }),
  });
  eqv("返回 tokens 数", r.tokens.length, 3);
  eqv("返回 chips 数", r.chips.length, 3);
  ok("chips 都是 BUTTON 且 type=button", r.chips.every((b) => b.tagName === "BUTTON" && b.getAttribute("type") === "button"), r.chips.map((b) => b.tagName).join());
  eqv("chip class：前两个 ok、第三个 invalid", r.chips.map((b) => b.className), ["r2-ref-chip ok", "r2-ref-chip ok", "r2-ref-chip invalid"]);
  eqv("chip 文本：图 1 / 表 1 / 失效引用:nope", r.chips.map((b) => b.textContent), ["图 1", "表 1", "失效引用:nope"]);
  eqv("host 文本：原文本片段 + chip 文本（HTML 不解析）", host.textContent, '数据 <b>见</b> 图 1，另见 表 1 与 失效引用:nope。');
  ok("没有把 <b> 解析成元素（全部是文本节点/按钮）", host.childNodes.every((n) => n.nodeType === 3 || n.tagName === "BUTTON"));
  ok("文本节点含字面 <b>", host.childNodes[0].nodeType === 3 && host.childNodes[0].data.includes("<b>"));
  eqv("chip0 data 属性", [r.chips[0].getAttribute("data-ref-name"), r.chips[0].getAttribute("data-ref-label-id"), r.chips[0].getAttribute("data-ref-kind"), r.chips[0].getAttribute("data-ref-target"), r.chips[0].getAttribute("data-ref-index"), r.chips[0].getAttribute("data-ref-ok")], ["fit", "lbl_fit", "chart", "c2", "0", "1"]);
  eqv("chip1 data 属性", [r.chips[1].getAttribute("data-ref-name"), r.chips[1].getAttribute("data-ref-label-id"), r.chips[1].getAttribute("data-ref-kind"), r.chips[1].getAttribute("data-ref-target"), r.chips[1].getAttribute("data-ref-index")], ["obs", "lbl_obs", "table", "c1", "1"]);
  eqv("invalid chip data-ref-label-id 为空", [r.chips[2].getAttribute("data-ref-label-id"), r.chips[2].getAttribute("data-ref-kind"), r.chips[2].getAttribute("data-ref-target"), r.chips[2].getAttribute("data-ref-index")], ["", "", "", "2"]);
  ok("chip title 含编号/失效原因", r.chips[0].title.includes("图 1") && r.chips[1].title.includes("表 1") && r.chips[2].title.includes("失效引用") && r.chips[2].title.includes("未绑定标签"), r.chips[2].title);
  ok("chip aria-label 已设置", r.chips.every((b) => b.getAttribute("aria-label") === b.title));
  ok("host 被清空后重渲染（旧节点不在）", host.childNodes.length === 7, "nodes=" + host.childNodes.length); // 文本 + chip 交替：4 文本? 见下
  // 回调：第一参数为 state（含 token 字段）
  const ev0 = { type: "click" };
  r.chips[0].dispatch("click", ev0);
  r.chips[1].dispatch("mouseenter", { type: "mouseenter" });
  r.chips[1].dispatch("mouseleave", { type: "mouseleave" });
  ok("onClick(state,index,event)", events.length === 3 && events[0].type === "click" && events[0].i === 0 && events[0].ev === ev0);
  ok("onClick state 是解析状态（含 index/name/display/ok/token 字段）", events[0].state.index === 0 && events[0].state.name === "fit" && events[0].state.display === "图 1" && events[0].state.ok === true && events[0].state.start === resolved[0].start && events[0].state.end === resolved[0].end && events[0].state.blockKey === "caption:c1");
  ok("onHover(state,index,event)", events[1].type === "hover" && events[1].i === 1 && events[1].state.name === "obs");
  ok("onLeave(state,index,event)", events[2].type === "leave" && events[2].i === 1 && events[2].state.name === "obs");

  // 重渲染清空 host
  const r0 = refs.renderRefText(host, "只有普通文本", {});
  ok("重渲染清空旧内容", host.childNodes.length === 1 && host.textContent === "只有普通文本" && r0.chips.length === 0 && r0.tokens.length === 0);
  // 没有 resolver/doc：纯文本、无 chip
  const plain = fd.createElement("div");
  const rp = refs.renderRefText(plain, '见 ref["fit"] 文本', {});
  ok("无 resolver 且无 doc → 纯文本（不生成 chip）", rp.chips.length === 0 && rp.tokens.length === 1 && plain.textContent === '见 ref["fit"] 文本' && plain.childNodes.length === 1 && plain.childNodes[0].nodeType === 3);
  // 传 doc+blockKey：内部 resolve
  const viaDoc = fd.createElement("div");
  let bdoc = refs.bindCaption(doc, "c1", '表注 ref["fit"] 与 ref["obs"]').doc;
  const rd = refs.renderRefText(viaDoc, bdoc.captions.c1, { doc: bdoc, blockKey: "caption:c1" });
  ok("opts.doc+blockKey 自动解析并生成 chip", rd.chips.length === 2 && rd.chips[0].textContent === "图 1" && rd.chips[1].textContent === "表 1" && rd.states[0].display === "图 1");
  ok("opts.doc 时 state.blockKey 为 caption:c1", rd.states[0].blockKey === "caption:c1");
  // resolver 抛错 → 失效 chip，不崩溃
  const badHost = fd.createElement("div");
  const rb = refs.renderRefText(badHost, '前 ref["fit"] 后', { resolve: () => { throw new Error("boom"); } });
  ok("resolver 抛错 → invalid chip 且不崩溃", rb.chips.length === 1 && rb.chips[0].className === "r2-ref-chip invalid" && rb.chips[0].textContent === "失效引用:fit" && badHost.textContent === "前 失效引用:fit 后");
  // resolver 返回 null → 失效
  const nullHost = fd.createElement("div");
  const rn = refs.renderRefText(nullHost, 'ref["x"]', { resolve: () => null });
  ok("resolver 返回 null → invalid chip", rn.chips.length === 1 && rn.chips[0].className === "r2-ref-chip invalid" && rn.chips[0].textContent === "失效引用:x");
  // 删除标签后渲染：invalid 显示与 stale data id
  const deleted = refs.deleteLabel(bdoc, "lbl_fit").doc;
  const delHost = fd.createElement("div");
  const rdel = refs.renderRefText(delHost, deleted.captions.c1, { doc: deleted, blockKey: "caption:c1" });
  ok("删除标签后渲染：invalid chip 仍带 stale labelId 和 data-ref-index", rdel.chips[0].className === "r2-ref-chip invalid" && rdel.chips[0].textContent === "失效引用:fit" && rdel.chips[0].getAttribute("data-ref-label-id") === "lbl_fit" && rdel.chips[0].getAttribute("data-ref-index") === "0" && rdel.chips[1].className === "r2-ref-chip ok");
  // 空文本
  const emptyHost = fd.createElement("div");
  refs.renderRefText(emptyHost, "", { resolve: () => null });
  ok("空文本 → host 清空、无节点", emptyHost.childNodes.length === 0 && emptyHost.textContent === "");
  // 无 token 的文本
  const noTok = fd.createElement("div");
  const rnt = refs.renderRefText(noTok, "普通 <i>文本</i>", { resolve: () => null });
  ok("无 token 文本 → 单个文本节点", rnt.chips.length === 0 && noTok.childNodes.length === 1 && noTok.childNodes[0].nodeType === 3 && noTok.textContent === "普通 <i>文本</i>");
  // 缺 host / 无 DOM 环境
  ok("host 缺失 → 抛错", (() => { try { refs.renderRefText(null, "x", {}); return false; } catch (e) { return true; } })());
  ok("无 DOM 环境 → 抛错（Node 中不访问 document）", (() => { try { refs.renderRefText({}, "x", {}); return false; } catch (e) { return /DOM/.test(String(e.message)); } })());
  // 源码注释/计算 ref 渲染（data-ref-kind）
  const srcDoc = { ...bdoc, cells: bdoc.cells.concat([{ id: "s1", source: 'curve[ref["fit"], {t}] # ref["obs"]' }]) };
  const srcRendered = fd.createElement("div");
  const rs = refs.renderRefText(srcRendered, srcDoc.cells.find((c) => c.id === "s1").source, { doc: srcDoc, blockKey: "src:s1" });
  ok("源码渲染：计算 ref 与注释 ref 都是 chip", rs.chips.length === 2 && rs.chips[0].textContent === "图 1" && rs.chips[1].textContent === "表 1" && srcRendered.textContent === 'curve[图 1, {t}] # 表 1');
  ok("源码 chip data-ref-target 对应目标 cell", rs.chips[0].getAttribute("data-ref-target") === "c2" && rs.chips[1].getAttribute("data-ref-target") === "c1");

  // refPreviewModel / renderRefPreview
  const pm = refs.refPreviewModel(resolved[0], { summary: "fit 源文摘要" });
  eqv("refPreviewModel 有效", [pm.ok, pm.title, pm.kind, pm.kindLabel, pm.name, pm.reason, pm.summary, pm.cellId, pm.number], [true, "图 1", "chart", "图形", "fit", "", "fit 源文摘要", "c2", 1]);
  const pmInv = refs.refPreviewModel(resolved[2], {});
  eqv("refPreviewModel 失效", [pmInv.ok, pmInv.title, pmInv.reason, pmInv.kind], [false, "失效引用:nope", "未绑定标签", null]);
  const pvHost = fd.createElement("div");
  const pm2 = refs.renderRefPreview(pvHost, resolved[0], { summary: "摘要 <script>alert(1)</script>" });
  ok("renderRefPreview 渲染 .r2-ref-preview 盒子（textContent）", pvHost.childNodes.length === 1 && pvHost.childNodes[0].className === "r2-ref-preview ok" && pvHost.childNodes[0].getAttribute("data-ref-preview") === "1");
  ok("预览内容含标题/类型/摘要且不解析 HTML", pvHost.textContent.includes("图 1") && pvHost.textContent.includes("图形") && pvHost.textContent.includes("<script>alert(1)</script>") && pvHost.childNodes[0].childNodes.every((n) => n.tagName === "DIV" || n.nodeType === 3));
  eqv("renderRefPreview 返回模型", pm2.title, "图 1");
  const pvInvHost = fd.createElement("div");
  refs.renderRefPreview(pvInvHost, resolved[2], {});
  ok("失效预览显示原因", pvInvHost.childNodes[0].className === "r2-ref-preview invalid" && pvInvHost.textContent.includes("未绑定标签"));
}

/* ========================= 汇总 ========================= */

console.log("\n========================================");
console.log("r2.1-refs-modules: " + passed + " passed, " + failed + " failed");
if (failed > 0) {
  console.error("FAILED");
  process.exit(1);
}
console.log("ALL PASS");
