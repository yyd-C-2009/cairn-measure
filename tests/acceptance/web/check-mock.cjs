const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
// Cairn Measure · kernel-mock.js 的 node 自测(vm 加载,浏览器无关)
const fs = require("fs"), vm = require("vm");
const MOCK = require("path").join(__CM_ROOT, "web", "js", "kernel-mock.js");
vm.runInThisContext(fs.readFileSync(MOCK, "utf8"), { filename: "kernel-mock.js" });
const K = globalThis.CairnMeasure;
let pass = 0, failN = 0;
const failures = [];
function run(cells) {
  return JSON.parse(K.runCells(JSON.stringify({ op: "run", language: "0.1", cells })));
}
function ids(arr) { return Object.fromEntries((arr || []).map(r => [r.id, r])); }
function assert(cond, name, extra) {
  if (cond) { pass++; }
  else { failN++; failures.push({ name, extra: extra === undefined ? null : extra }); console.log("FAIL", name, extra === undefined ? "" : JSON.stringify(extra)); }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol); }

// 01 球密度示例
{
  const r = run([
    { id: "m", source: "m = 81 +/- 0.3 g" },
    { id: "r", source: "r = 2 +/- 0.01 cm" },
    { id: "d", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
    { id: "e", source: "rho[m,r]" },
  ]);
  assert(r.ok === true, "ball ok", r);
  const R = ids(r.results);
  assert(R.m.kind === "measure" && near(R.m.value, 81, 1e-9) && near(R.m.uncertainty, 0.3, 1e-9) && R.m.unit === "g", "ball m measure", R.m);
  assert(R.d.kind === "formula" && /rho\[m,\s*r\]/.test(R.d.signature), "ball formula signature", R.d);
  assert(R.e.kind === "measure" && near(R.e.value, 2.4174, 1e-3) && near(R.e.uncertainty, 0.0374, 1e-3) && R.e.unit === "g/cm^3", "ball density", R.e);
  assert(Array.isArray(R.e.sources) && R.e.sources.length === 2, "ball sources", R.e.sources);
}
// 02 int / real
{
  const r = run([{ id: "a", source: "x = 2" }, { id: "b", source: "x^3" }, { id: "c", source: "b = 3.0" }, { id: "d", source: "c2 = 1.2e-3" }]);
  const R = ids(r.results);
  assert(R.a.kind === "int" && R.a.value === "2", "int kind", R.a);
  assert(R.b.kind === "int" && R.b.value === "8", "int pow", R.b);
  assert(R.c.kind === "real" && R.c.value === 3, "real kind", R.c);
  assert(R.d.kind === "real" && near(R.d.value, 0.0012), "real sci", R.d);
}
// 03 sequence / each / 范围
{
  const r = run([
    { id: "s1", source: "sq[i] := i^2" },
    { id: "s2", source: "sq[1..4]" },
    { id: "s3", source: "each[i^2,i,0]" },
    { id: "s4", source: "sq[5..1..-2]" },
  ]);
  const R = ids(r.results);
  assert(R.s2.kind === "sequence" && JSON.stringify(R.s2.items) === JSON.stringify([{kind:"int",value:"1"},{kind:"int",value:"4"},{kind:"int",value:"9"},{kind:"int",value:"16"}]), "sq range", R.s2);
  assert(R.s3.kind === "sequence" && R.s3.items.length === 0, "each zero", R.s3);
  assert(R.s4.kind === "sequence" && R.s4.items.length === 3 && R.s4.items[2].value === "1", "sq step -2", R.s4);
}
// 04 solve 三例
{
  const r = run([
    { id: "q1", source: "solve[t^2==4,t]" },
    { id: "q2", source: "solve[t^2==0,t]" },
    { id: "q3", source: "solve[t^2==-1,t]" },
    { id: "q4", source: "solve[t^2==t,t]" },
  ]);
  const R = ids(r.results);
  assert(R.q1.kind === "sequence" && R.q1.items.length === 2 && near(R.q1.items[0].value, -2) && near(R.q1.items[1].value, 2), "solve two roots", R.q1);
  assert(R.q2.kind === "real" && near(R.q2.value, 0), "solve single root scalar", R.q2);
  assert(R.q3.kind === "sequence" && R.q3.items.length === 0, "solve no real root", R.q3);
  assert(R.q4.kind === "sequence" && R.q4.items.length === 2, "solve roots {0,1}", R.q4);
}
// 05 输出位置 params 诊断(契约 §3 精确消息与列号)
{
  const r = run([
    { id: "y", source: "y = 9" },
    { id: "f", source: "f[x_,y_] := y = Solve[t^5+t^3==x,t]" },
    { id: "c", source: "f[2,3]" },
  ]);
  assert(r.ok === false, "params err ok=false", r);
  const e = (r.errors || [])[0];
  assert(e && e.code === "params" && e.cell === "c" && e.col_start === 5 && e.col_end === 6, "params err col", e);
  assert(e && e.message === "输出位置需要变量名,试试 f[2,y]", "params err message", e && e.message);
  const R = ids(r.results);
  assert(R.y && R.y.value === "9", "y kept 9", R.y);
}
// 06 自由变量在调用点取值
{
  const r = run([
    { id: "a", source: "k = 2" },
    { id: "b", source: "f2[x_] := k*x" },
    { id: "c", source: "a2 = f2[3]" },
    { id: "d", source: "k = 4" },
    { id: "e", source: "a2" },
    { id: "g", source: "f2[3]" },
  ]);
  const R = ids(r.results);
  assert(R.c.value === "6", "call k=2 -> 6", R.c);
  assert(R.e.value === "6", "stored a stays 6", R.e);
  assert(R.g.value === "12", "recall k=4 -> 12", R.g);
}
// 07 回写 + 局部未知量避捕获
{
  const r = run([
    { id: "a", source: "t = 2" },
    { id: "b", source: "f3[x_,y_] := y = Solve[t^5+t^3==x,t]" },
    { id: "c", source: "f3[2,answer]" },
    { id: "d", source: "answer" },
    { id: "e", source: "t" },
  ]);
  const R = ids(r.results);
  assert(r.ok === true, "writeback ok", r);
  assert(R.c && near(Number(R.c.value), 1, 1e-6), "writeback result 1", R.c);
  assert(R.d && near(Number(R.d.value), 1, 1e-6), "answer=1", R.d);
  assert(R.e && near(Number(R.e.value), 2), "outer t untouched", R.e);
}
// 08 量纲错误 / 除零
{
  const r = run([{ id: "a", source: "1 m + 2 s" }]);
  assert(r.ok === false && r.errors[0].code === "dim", "dim error", r.errors);
  const r2 = run([{ id: "a", source: "x = 1/0" }]);
  assert(r2.ok === false && r2.errors[0].code === "domain" && /除零/.test(r2.errors[0].message), "div zero", r2.errors);
}
// 09 同源测量 b=a:误差相消
{
  const r = run([
    { id: "a", source: "a = 2 +/- 0.1 m" },
    { id: "b", source: "b = a" },
    { id: "c", source: "a-b" },
    { id: "d", source: "a+b" },
  ]);
  const R = ids(r.results);
  assert(R.c.kind === "measure" && near(R.c.uncertainty, 0, 1e-12) && near(R.c.value, 0), "same-source sub", R.c);
  assert(R.d.kind === "measure" && near(R.d.uncertainty, 0.2, 1e-9), "same-source add", R.d);
}
// 10 独立测量相减误差 ~0.141421
{
  const r = run([
    { id: "a", source: "a = 2 +/- 0.1 m" },
    { id: "b", source: "b = 2 +/- 0.1 m" },
    { id: "c", source: "a-b" },
  ]);
  const R = ids(r.results);
  assert(near(R.c.uncertainty, 0.141421, 1e-4), "independent sub", R.c);
}
// 11 单位换算 op
{
  const res = JSON.parse(K.convertMeasure(JSON.stringify({ op: "convert", measure: { value: 2.4174, uncertainty: 0.0374, unit: "g/cm^3" }, target: "kg/m^3" })));
  assert(res.ok === true && near(res.measure.value, 2417.4, 0.1) && res.measure.unit === "kg/m^3", "convert g/cm^3 -> kg/m^3", res);
  const bad = JSON.parse(K.convertMeasure(JSON.stringify({ op: "convert", measure: { value: 1, uncertainty: 0, unit: "m" }, target: "s" })));
  assert(bad.ok === false && bad.errors[0].code === "dim", "convert dim mismatch", bad);
}
// 12 latex op
{
  const res = JSON.parse(K.latexCells(JSON.stringify({ op: "latex", language: "0.1", cells: [
    { id: "m", source: "m = 81 +/- 0.3 g" },
    { id: "d", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
    { id: "bad", source: "x = = 3" },
  ] })));
  assert(res.ok === true, "latex ok", res);
  const L = Object.fromEntries(res.latex.map(x => [x.id, x]));
  assert(/\\pm/.test(L.m.latex) && /\\mathrm\{g\}/.test(L.m.latex), "latex measure", L.m && L.m.latex);
  assert(L.bad && L.bad.error && L.bad.error.code, "latex per-cell error", L.bad);
}
// 13 语法错误与注释/空行
{
  const r = run([
    { id: "a", source: "x = 3   # 整数" },
    { id: "blank", source: "" },
    { id: "cmt", source: "# 仅注释" },
    { id: "bad", source: "x = = 3" },
  ]);
  assert(r.ok === false, "syntax error ok=false", r);
  assert((r.results || []).some(x => x.id === "a" && x.value === "3"), "comment line value", r.results);
  const e = r.errors[0];
  assert(e.code === "syntax" && e.cell === "bad", "syntax diag", e);
}
// 14 语言版本
{
  const res = JSON.parse(K.runCells(JSON.stringify({ op: "run", language: "0.2", cells: [{ id: "a", source: "1" }] })));
  assert(res.ok === false && res.errors[0].code === "file", "language file error", res);
}
// 15 未知单位候选
{
  const r = run([{ id: "a", source: "d = 2 +/- 0.1 centim" }]);
  assert(r.ok === false && r.errors[0].code === "undefined" && /最近的候选/.test(r.errors[0].message), "unknown unit candidates", r.errors);
}
// 16 步长为零
{
  const r = run([{ id: "a", source: "sq2[i] := i^2" }, { id: "b", source: "sq2[1..3..0]" }]);
  assert(r.ok === false && r.errors[0].code === "domain" && /步长不能为零/.test(r.errors[0].message), "zero step", r.errors);
}
// 17 完整错误前的成功项保留
{
  const r = run([{ id: "a", source: "x = 2" }, { id: "b", source: "1/0" }, { id: "c", source: "x^3" }]);
  assert(r.ok === false && (r.results || []).some(x => x.id === "a") && !(r.results || []).some(x => x.id === "c"), "partial results kept", r);
}
// 18 version
assert(typeof K.version() === "string" && /0\.1/.test(K.version()), "version", K.version());

console.log(`\n=== mock 自测:通过 ${pass},失败 ${failN} ===`);
if (failures.length) { console.log(JSON.stringify(failures, null, 2)); process.exit(1); }
