const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
// 真实内核 kernel.js 与页面协议的对接验证(node,vm 加载 IIFE 脚本)
const fs = require("fs"), vm = require("vm");
const SRC = fs.readFileSync(require("path").join(__CM_ROOT, "web", "js", "kernel.js"), "utf8");
vm.runInThisContext(SRC, { filename: "kernel.js" });
const K = globalThis.CairnMeasure;
if (!K) { console.log("FAIL: globalThis.CairnMeasure 未暴露"); process.exit(1); }
let pass = 0, failN = 0;
function ok(c, n, e) { if (c) pass++; else { failN++; console.log("FAIL", n, e === undefined ? "" : JSON.stringify(e)); } }
function run(cells) { return JSON.parse(K.runCells(JSON.stringify({ op: "run", language: "0.1", cells }))); }

ok(typeof K.version() === "string" && K.version().length > 0, "version", K.version());
console.log("kernel version:", K.version());

// 01 球密度示例(验收 01)
const ball = run([
  { id: "m", source: "m = 81 +/- 0.3 g" },
  { id: "r", source: "r = 2 +/- 0.01 cm" },
  { id: "d", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
  { id: "e", source: "rho[m,r]" },
]);
ok(ball.ok === true, "ball ok", ball);
const byId = Object.fromEntries((ball.results || []).map((r) => [r.id, r]));
ok(byId.e && byId.e.kind === "measure" && Math.abs(byId.e.value - 2.4174) < 0.001 && Math.abs(byId.e.uncertainty - 0.037) < 0.001, "ball density ≈ 2.417 ± 0.037", byId.e);
ok(byId.d && byId.d.kind === "formula" && typeof byId.d.signature === "string", "formula signature", byId.d);
ok(byId.m && byId.m.kind === "measure" && byId.m.unit === "g", "measure unit g", byId.m);
console.log("density:", JSON.stringify(byId.e));

// 02 五种 kind
const kinds = run([
  { id: "a", source: "x = 2" },
  { id: "b", source: "y = 2.5" },
  { id: "c", source: "z = 1.2e-3 m" },
  { id: "d", source: "s = each[i^2, i, 3]" },
  { id: "f", source: "fd[x_] := x*2" },
]);
const K2 = Object.fromEntries((kinds.results || []).map((r) => [r.id, r.kind]));
ok(K2.a === "int" && K2.b === "real" && K2.c === "measure" && K2.d === "sequence" && K2.f === "formula", "five kinds", K2);

// 03 错误诊断(f[2,3] params 列 5–6,验收 04)
const err = run([
  { id: "y", source: "y = 9" },
  { id: "f", source: "f[x_,y_] := y = Solve[t^5+t^3==x,t]" },
  { id: "c", source: "f[2,3]" },
]);
ok(err.ok === false && err.errors && err.errors.length === 1, "params error", err.errors);
const E = (err.errors || [])[0] || {};
ok(E.code === "params" && E.cell === "c" && E.col_start === 5 && E.col_end === 6, "params col 5-6", E);
ok((err.results || []).some((r) => r.id === "y"), "partial results kept");

// 04 latex op(页面"公式"复制)
const lx = K.latexCells(JSON.stringify({ op: "latex", language: "0.1", cells: [
  { id: "m", source: "m = 81 +/- 0.3 g" },
  { id: "e", source: "rho[m,r]" },
] }));
const LX = JSON.parse(lx);
ok(LX.ok === true && Array.isArray(LX.latex) && LX.latex.length === 2, "latex ok", lx.slice(0, 200));
ok(LX.latex[0] && typeof LX.latex[0].latex === "string" && LX.latex[0].latex.length > 0, "latex content", LX.latex[0]);
console.log("latex sample:", JSON.stringify(LX.latex[0]));

// 05 convert op(页面单位换算)
const cv = JSON.parse(K.convertMeasure(JSON.stringify({ op: "convert", measure: { value: 2.4174, uncertainty: 0.0374, unit: "g/cm^3" }, target: "kg/m^3" })));
ok(cv.ok === true && cv.measure && Math.abs(cv.measure.value - 2417.4) < 0.1, "convert g/cm^3→kg/m^3", cv);
const cvBad = JSON.parse(K.convertMeasure(JSON.stringify({ op: "convert", measure: { value: 1, uncertainty: 0, unit: "m" }, target: "s" })));
ok(cvBad.ok === false, "convert dim mismatch rejected", cvBad);

// 06 language 防线
const bad = JSON.parse(K.runCells(JSON.stringify({ op: "run", language: "0.2", cells: [] })));
ok(bad.ok === false && bad.errors[0].code === "file", "language file error", bad);

// 07 空行/注释行无输出(页面"无输出"分支)
const blank = run([{ id: "a", source: "x = 1" }, { id: "b", source: "" }, { id: "c", source: "# 注释" }]);
ok(blank.ok === true && (blank.results || []).length === 1 && blank.results[0].id === "a", "blank/comment no result", blank);

console.log(`\n=== 真实内核对接:通过 ${pass},失败 ${failN} ===`);
process.exit(failN === 0 ? 0 : 1);
