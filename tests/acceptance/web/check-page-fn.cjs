const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
/*
 * Cairn Measure · page.mjs 纯函数抽取测试(node 自检)
 * 直接从 page.mjs 源码按函数名抽取真实实现(非复制),验证显示修约/续行判定/
 * 诊断列换算/字面量替换等关键逻辑。
 */
const fs = require("fs"), vm = require("vm");
const SRC = fs.readFileSync(require("path").join(__CM_ROOT, "web", "js", "page.mjs"), "utf8");

function extractFn(name, src) {
  const key = "function " + name + "(";
  const i = src.indexOf(key);
  if (i < 0) throw new Error("not found: " + name);
  let d = 0, j = src.indexOf("{", i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === "{") d++;
    else if (src[k] === "}") { d--; if (d === 0) return src.slice(i, k + 1); }
  }
  throw new Error("unbalanced: " + name);
}

const names = ["roundTo", "fmtFixed", "sigRound", "trimExp", "needsSci", "fmtReal", "fmtMeasure",
  "lineColToIndex", "utf16ToCpOffset", "cpOffsetToUtf16", "splitTopLevelAssign",
  "shouldContinue", "normalizeUnit", "replaceMeasureLiteral", "texNum", "valueTex", "cpLength", "clampInt"];
const code = names.map((n) => extractFn(n, SRC)).join("\n");
const ctx = { Math, Number, String, Array, JSON, isFinite, parseFloat, parseInt };
vm.createContext(ctx);
vm.runInContext(code, ctx);

let pass = 0, failN = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { failN++; console.log("FAIL", name, extra === undefined ? "" : JSON.stringify(extra)); }
}
const F = (k) => new Function("return " + k)(undefined) || ((...a) => ctx); // 占位
function call(name, ...args) {
  return vm.runInContext("(" + name + ")(" + args.map((a) => JSON.stringify(a)).join(",") + ")", ctx);
}
function callRaw(expr) { return vm.runInContext(expr, ctx); }

// 1) 球密度显示(默认 2 位有效数字)
let r = call("fmtMeasure", 2.4174170, 0.0373513, "g/cm^3", { uncertaintyDigits: 2, notation: "auto" });
ok(r.display === "(2.417 ± 0.037) g/cm^3", "ball display", r);
// 2) 换算后 sci
r = call("fmtMeasure", 2417.4170, 37.3513, "kg/m^3", { uncertaintyDigits: 2, notation: "sci" });
ok(r.display === "(2.417 ± 0.037)×10^3 kg/m^3", "sci display", r);
ok(r.copy === "(2.417e+3 ± 0.037e+3) kg/m^3", "sci copy", r);
// 3) 大数修约(负小数档)
r = call("fmtMeasure", 2417, 1234, "m", { uncertaintyDigits: 2, notation: "plain" });
ok(r.display === "(2400 ± 1200) m", "coarse rounding", r);
// 4) 零误差
r = call("fmtMeasure", 2, 0, "cm", { uncertaintyDigits: 2, notation: "plain" });
ok(r.display === "2 cm", "zero sigma", r);
// 5) 进位修约 0.0999 → 0.10
r = callRaw('sigRound(0.0999, 2).text');
ok(r === "0.1" || r === "0.10", "carry rounding", r);
// 6) 实数格式
ok(call("fmtReal", 8, "plain") === "8", "int-ish real");
ok(call("fmtReal", 0.0012, "plain") === "0.0012", "small real", call("fmtReal", 0.0012, "plain"));
ok(/e/.test(call("fmtReal", 1.5e-9, "auto")), "auto sci small");
// 7) 续行判定
ok(call("shouldContinue", "m = 81 +/- 0.3 g") === false, "no continue 1");
ok(call("shouldContinue", "rho[m,r") === true, "unclosed bracket");
ok(call("shouldContinue", "a = ") === true, "trailing =");
ok(call("shouldContinue", "x = 3 # 注释") === false, "comment stripped");
ok(call("shouldContinue", "a = 1 +") === true, "trailing +");
ok(call("shouldContinue", "f[x_] :=") === true, "def head");
ok(call("shouldContinue", "b = 2 +/-") === true, "trailing pm");
ok(call("shouldContinue", "x = sq[1..") === true, "range cont");
// 8) 诊断列换算(码点)
ok(call("lineColToIndex", "ab\ncde", 2, 2) === 4, "lineCol basic");
ok(call("lineColToIndex", "a𐍈b\ncd", 1, 3) === 3, "lineCol surrogate", call("lineColToIndex", "a𐍈b\ncd", 1, 3));
ok(call("utf16ToCpOffset", "a𐍈b", 3) === 2, "utf16→cp");
ok(call("cpOffsetToUtf16", "a𐍈b", 2) === 3, "cp→utf16");
// 9) 顶层赋值切分(LaTeX 对齐)
ok(call("splitTopLevelAssign", "rho[m,r] := 3*m/(4*pi*r^3)").rel === ":=", "split def");
ok(call("splitTopLevelAssign", "m = 81 +/- 0.3 g").rel === "=", "split assign");
ok(call("splitTopLevelAssign", "a == b") === null, "no split on ==");
ok(call("splitTopLevelAssign", "rho[m,r]") === null, "no false split", call("splitTopLevelAssign", "rho[m,r]"));
// 10) 字面量替换(只替换对应行)
let rep = call("replaceMeasureLiteral", "m = 81 +/- 0.3 g\nr = 2 +/- 0.01 cm",
  [{ center: 2, sigma: 0.01, unit: "cm" }],
  { center: "4", sigma: "0.01", unit: "cm" });
ok(rep && rep.source === "m = 81 +/- 0.3 g\nr = 4 +/- 0.01 cm", "literal replace r line", rep);
rep = call("replaceMeasureLiteral", "d = 2.50 ± 0.03 cm",
  [{ center: 2.5, sigma: 0.03, unit: "cm" }],
  { center: "2.6", sigma: "", unit: "cm" });
ok(rep && rep.source === "d = 2.6 cm", "literal drop sigma keeps ±-style source", rep);
rep = call("replaceMeasureLiteral", "x = 5 + 3", [{ center: 2.5, sigma: 0, unit: "" }], { center: "9", sigma: "", unit: "" });
ok(rep === null, "no false replace", rep);
// 11) valueTex
ok(call("valueTex", { kind: "measure", value: 2.417417, uncertainty: 0.0373513, unit: "g/cm^3" }).indexOf("\\pm") > 0, "valueTex measure");
ok(call("valueTex", { kind: "formula", signature: "rho[m, r]" }) === "\\text{rho[m, r]}", "valueTex formula");

console.log(`\n=== page.mjs 纯函数测试:通过 ${pass},失败 ${failN} ===`);
process.exit(failN === 0 ? 0 : 1);
