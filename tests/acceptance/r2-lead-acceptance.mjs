// Cairn Measure R2 · 主代理独立验收
// 运行: node tests/acceptance/r2-lead-acceptance.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
// 真实 run / table_latex 请求同时走 native batch 与浏览器 web/js/kernel.js；不读内部状态。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const require = createRequire(import.meta.url);
require(path.join(root, "web", "js", "kernel.js"));
const kernel = globalThis.CairnMeasure;
if (!kernel) {
  console.error("web/js/kernel.js 未暴露 CairnMeasure；先运行 node scripts/build-kernel.mjs");
  process.exit(3);
}

let passed = 0;
let failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log("  PASS " + name);
  } else {
    failed += 1;
    failures.push(name);
    console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).slice(0, 600)));
  }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-9) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const n = (v) => v && v.kind === "int" ? Number(v.value) : v && (v.kind === "real" || v.kind === "measure") ? v.value : NaN;

function findBatch() {
  const cands = [
    process.env.CAIRN_BATCH_EXE,
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "release", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch"),
  ].filter(Boolean);
  return cands.find((p) => fs.existsSync(p)) ?? null;
}
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物；先运行 moon build --target native");
  process.exit(3);
}

function batchReq(req) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 120000,
  });
  try { return JSON.parse(r.stdout); }
  catch { return { parseError: String(r.stdout).slice(0, 240) + " :: " + String(r.stderr).slice(0, 300) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function runReq(req, name) {
  const b = batchReq(req), j = jsReq(req);
  ok(name + " · batch 与 JS 响应逐字节一致", eq(b, j), JSON.stringify(b).slice(0, 260) + " vs " + JSON.stringify(j).slice(0, 260));
  return b;
}
function cellsOf(sources) {
  return sources.map((source, i) => ({ id: "c" + i, source }));
}
function run(sources, name) {
  return runReq({ op: "run", language: "0.1", cells: cellsOf(sources) }, name);
}
function at(res, i) { return res.results && res.results[i]; }
function firstErr(res) { return res.errors && res.errors[0] || {}; }
function okRun(name, res) { ok(name + " · ok:true", res.ok === true, JSON.stringify(res.errors)); }
function errRun(name, res, code, contains) {
  ok(name + " · ok:false", res.ok === false, JSON.stringify(res).slice(0, 300));
  const e = firstErr(res);
  ok(name + " · code=" + code, e.code === code, JSON.stringify(e));
  if (contains) ok(name + " · 消息可操作", String(e.message || "").includes(contains), e.message);
  return e;
}

console.log("\n== R2 §1 单位消歧与隐式乘法 ==");
{
  let r = run(["x = 2", "x^5 4 x^4 x"], "原串");
  okRun("原串", r);
  ok("原串 x=2 → 4096 (int)", at(r, 1).kind === "int" && at(r, 1).value === "4096", JSON.stringify(at(r, 1)));
  r = run(["x^5 4 x^4 x"], "原串未定义 x");
  let e = firstErr(r);
  ok("原串未定义 x 报变量诊断", e.code === "undefined" && /x/.test(e.message || ""), JSON.stringify(e));
  r = run(["2*3^2", "2^3^2", "12/3*2", "2(3+4)", "(1+2)(3+4)", "x=3", "2x", "4 x"], "优先级与隐式乘法");
  okRun("优先级与隐式乘法", r);
  ok("幂高于乘法 2*3^2=18", n(at(r, 0)) === 18, JSON.stringify(at(r, 0)));
  ok("幂右结合 2^3^2=512", n(at(r, 1)) === 512, JSON.stringify(at(r, 1)));
  ok("显隐乘除同级左结合 12/3*2=8", n(at(r, 2)) === 8, JSON.stringify(at(r, 2)));
  ok("2(3+4)=14, (1+2)(3+4)=21", n(at(r, 3)) === 14 && n(at(r, 4)) === 21);
  ok("2x=6, 4 x=12", n(at(r, 6)) === 6 && n(at(r, 7)) === 12);
  r = run(["2 3"], "相邻数字缺运算符");
  e = firstErr(r);
  ok("相邻数值不拼接", e.code === "syntax" && String(e.message).includes("运算符"), JSON.stringify(e));
  r = run(["m = 3", "2 m", "2*m", "2 m^2", "2 @m", "2 @cm"], "同名 m 与单位");
  okRun("同名 m 与单位", r);
  ok("2 m 仍读作米", at(r, 1).kind === "measure" && at(r, 1).unit === "m" && at(r, 1).value === 2, JSON.stringify(at(r, 1)));
  ok("2*m 引用变量 m=3", n(at(r, 2)) === 6, JSON.stringify(at(r, 2)));
  ok("2 m^2 面积", at(r, 3).kind === "measure" && at(r, 3).unit === "m^2", JSON.stringify(at(r, 3)));
  ok("2 @m 显式米 / 2 @cm 显式厘米", at(r, 4).unit === "m" && at(r, 5).unit === "cm");
  r = run(["x1 = 3", "msample = 4", "2 x1", "2 msample"], "不拆名称");
  okRun("不拆名称", r);
  ok("x1/msample 按变量隐式乘法", n(at(r, 2)) === 6 && n(at(r, 3)) === 8);
}

console.log("\n== R2 §2 布尔、比较链、绝对值与数学函数 ==");
{
  let r = run(["false && nope", "true || nope", "true xor false", "!false", "1 != 2", "0 < 2 <= 3 < 4", "4 >= 3 == 3 > 1", "1 m > 90 cm"], "布尔/短路/链");
  okRun("布尔/短路/链", r);
  ok("false && 未定义 → false 且不求右侧", at(r, 0).kind === "bool" && at(r, 0).value === false);
  ok("true || 未定义 → true 且不求右侧", at(r, 1).kind === "bool" && at(r, 1).value === true);
  ok("xor/not/!= 正确", at(r, 2).value === true && at(r, 3).value === true && at(r, 4).value === true);
  ok("0<2<=3<4 与 4>=3==3>1", at(r, 5).value === true && at(r, 6).value === true);
  ok("带单位换算比较 1 m > 90 cm", at(r, 7).value === true);
  let e = firstErr(run(["1 > x < 2"], "比较链转向 1")); ok("拒绝 1>x<2 并建议 &&", e.code === "syntax" && /(转向|拆|&&)/.test(e.message + e.hint), JSON.stringify(e));
  e = firstErr(run(["1 < x == y > 2"], "比较链转向 2")); ok("拒绝 1<x==y>2 并建议 &&", e.code === "syntax" && /(转向|拆|&&)/.test(e.message + e.hint), JSON.stringify(e));
  e = firstErr(run(["1 m < 1 s"], "不兼容量纲比较")); ok("量纲不兼容比较报 dimension", e.code === "dimension", JSON.stringify(e));

  r = run(["||-3|| + ||-2||", "l|| -2 + ||-3|| r||", "||-2|| > 1 || ||0|| > 1", "false || true"], "绝对值四例");
  okRun("绝对值四例", r);
  ok("||-3||+||-2||=5", n(at(r, 0)) === 5); ok("l|| -2 + ||-3|| r||=1", n(at(r, 1)) === 1);
  ok("||-2||>1 || ||0||>1=true", at(r, 2).value === true); ok("false||true=true", at(r, 3).value === true);

  r = run(["min[{3,1,2}]", "max[{3,1,2}]", "min[1 m,90 cm]", "max[1 m,90 cm]", "abs[-3]", "abs[-3 m]",
    "ln[e]", "exp[0]", "sin[pi/2]", "cos[0]", "tan[pi/4]", "asin[1]", "acos[0]", "atan[1]", "sqrt[4]", "e^2", "1e-3"], "数学函数");
  okRun("数学函数", r);
  ok("min/max 数组", n(at(r, 0)) === 1 && n(at(r, 1)) === 3);
  ok("min/max 多参保留选中测量单位", at(r, 2).unit === "cm" && at(r, 2).value === 90 && at(r, 3).unit === "m" && at(r, 3).value === 1);
  ok("abs 保持整数/单位", at(r, 4).kind === "int" && at(r, 4).value === "3" && at(r, 5).unit === "m" && at(r, 5).value === 3);
  ok("ln[e]=1, exp[0]=1", near(n(at(r, 6)), 1) && near(n(at(r, 7)), 1));
  ok("sin(π/2)=1, cos0=1, tan(π/4)=1", near(n(at(r, 8)), 1) && near(n(at(r, 9)), 1) && near(n(at(r, 10)), 1));
  ok("asin1=π/2, acos0=π/2, atan1=π/4", near(n(at(r, 11)), Math.PI / 2) && near(n(at(r, 12)), Math.PI / 2) && near(n(at(r, 13)), Math.PI / 4));
  ok("sqrt4=2, e^2≈7.389, 1e-3=0.001", near(n(at(r, 14)), 2) && near(n(at(r, 15)), Math.E ** 2, 1e-12) && n(at(r, 16)) === 0.001);

  r = run(["ln[2 +/- 0.1]", "sin[1 +/- 0.1]", "exp[1 +/- 0.1]"], "一阶误差传播");
  okRun("一阶误差传播", r);
  ok("ln: σ=|1/2|·0.1=0.05 且保留源", near(at(r, 0).uncertainty, 0.05, 1e-12) && at(r, 0).sources && at(r, 0).sources.length === 1, JSON.stringify(at(r, 0)));
  ok("sin: σ=|cos1|·0.1", near(at(r, 1).uncertainty, Math.cos(1) * 0.1, 1e-12), JSON.stringify(at(r, 1)));
  ok("exp: σ=exp1·0.1", near(at(r, 2).uncertainty, Math.E * 0.1, 1e-12), JSON.stringify(at(r, 2)));
  e = firstErr(run(["ln[2 m]"], "ln量纲")); ok("ln 要求无量纲", e.code === "dimension");
  e = firstErr(run(["sin[2 m]"], "sin量纲")); ok("三角函数要求无量纲", e.code === "dimension");
  e = firstErr(run(["asin[2]"], "asin域")); ok("反函数定义域检查", e.code === "domain");
  e = firstErr(run(["tan[pi/2]"], "tan极点")); ok("tan 极点明确诊断", e.code === "domain");
  e = firstErr(run(["z = 0 +/- 0.1 m", "abs[z]"], "abs不可导")); ok("abs 在 0 不可导明确提示", e.code === "domain" && /不可导/.test(e.message), JSON.stringify(e));
  e = firstErr(run(["a=1 +/- 0.1 m", "b=1 +/- 0.2 m", "min[a,b]"], "极值并列")); ok("min 极值并列不同误差源明确诊断", e.code === "domain" && /并列/.test(e.message), JSON.stringify(e));
}

console.log("\n== R2 §3 预声明与保留名 ==");
{
  let r = run(["var x", "x"], "var 未赋值");
  ok("var x 输出 declaration", at(r, 0) && at(r, 0).kind === "declaration" && at(r, 0).assigned === false);
  let e = firstErr(r);
  ok("未赋值不等于零：读取报未赋值", e.code === "undefined" && /(未赋值|尚未赋值)/.test(e.message), JSON.stringify(e));
  r = run(["var d @m", "d = 3 cm", "d", "d = 2 s"], "var 持续量纲约束");
  ok("var d 声明输出", at(r, 0).kind === "declaration" && at(r, 0).unit === "m");
  ok("后赋值 3 cm 换算为 0.03 m", at(r, 2).kind === "measure" && at(r, 2).unit === "m" && near(at(r, 2).value, 0.03, 1e-12), JSON.stringify(at(r, 2)));
  e = firstErr(r); ok("声明后不可改量纲", e.code === "dimension", JSON.stringify(e));
  r = run(["index = 5", "origin = 2", "index + origin"], "index/origin 不保留");
  okRun("index/origin 不保留", r); ok("index+origin=7", n(at(r, 2)) === 7);
  for (const [i, word] of ["true", "false", "in", "xor", "and", "or", "not"].entries()) {
    e = firstErr(run([word + " = 2"], "保留字 " + word));
    ok("禁止以 " + word + " 作变量", e.code === "syntax", JSON.stringify(e));
  }
}

console.log("\n== R2 §4 数组、索引、谓词、迭代与拼接 ==");
{
  let r = run([
    "a = {1,2,3,4}", "b = {{1,2,3},{2,3,4}}", "a[1]", "b[2,3]", "b[2][3]",
    "small[x_] := 0 < x <= 3", "f = a[small]", "g = a[x -> 0 < x <= 3]",
    "bb = b[{u,v,w} -> u < 2 && w == 3]",
    "it = n in 1..4", "e1 = each[a[n]^2,it]", "e2 = each[v^2,v in a]", "a.len", "b.shape",
    "slice = a[1..3]", "old = a", "a.clear", "after = a.len", "oldlen = old.len", "h = each[n^2,n in 1..3]", "n",
  ], "数组/谓词/迭代示例");
  ok("数组/谓词/迭代示例 · 执行至不泄漏探针", r.results && r.results.length === 20 && r.errors && r.errors.length === 1, JSON.stringify(r).slice(0, 500));
  ok("a[1]=1, b[2,3]=4, b[2][3]=4", n(at(r, 2)) === 1 && n(at(r, 3)) === 4 && n(at(r, 4)) === 4);
  let f = at(r, 6);
  ok("a[x->0<x<=3]={1,2,3}、形状/长度/行键", at(r, 7).shape && eq(at(r, 7).shape, [3]) && eq(at(r, 7).rowKeys, ["1", "2", "3"]) && eq(at(r, 7).items.map((x) => Number(x.value)), [1, 2, 3]));
  ok("命名谓词 a[small] 与箭头一致", f && f.shape && eq(f.items.map((x) => Number(x.value)), [1, 2, 3]) && eq(f.rowKeys, ["1", "2", "3"]));
  let bb = at(r, 8);
  ok("矩阵筛选保留第一行及形状/行键", bb.shape && eq(bb.shape, [1, 3]) && eq(bb.rowKeys, ["1"]) && bb.items[0].items && eq(bb.items[0].items.map((x) => Number(x.value)), [1, 2, 3]));
  ok("each[a[n]^2,it] = 1,4,9,16", eq(at(r, 10).items.map((x) => Number(x.value)), [1, 4, 9, 16]));
  ok("同一迭代器可复用且 each[v^2,v in a] 同结果", eq(at(r, 11).items.map((x) => Number(x.value)), [1, 4, 9, 16]));
  ok("a.len=4, b.shape=[2,3]", n(at(r, 12)) === 4 && eq(at(r, 13).items.map((x) => Number(x.value)), [2, 3]));
  ok("区间 a[1..3] 保原键", at(r, 14).shape && eq(at(r, 14).shape, [3]) && eq(at(r, 14).rowKeys, ["1", "2", "3"]) && eq(at(r, 14).items.map((x) => Number(x.value)), [1, 2, 3]));
  ok("clear 后 a.len=0 且别名 old.len=4", n(at(r, 17)) === 0 && n(at(r, 18)) === 4 && at(r, 16).cleared === true);
  ok("each[n^2,n in 1..3] 局部绑定不泄漏", eq(at(r, 19).items.map((x) => Number(x.value)), [1, 4, 9]) && r.errors[0].code === "undefined");

  r = run(["lit = {1 m,20 cm}", "cat = {1 m}+{20 cm}"], "数组单位统一与拼接");
  okRun("数组单位统一与拼接", r);
  for (const [idx, label] of [[0, "字面量"], [1, "拼接"]]) {
    const a = at(r, idx);
    ok(label + "转换为 {1 m,0.2 m} 且行键新连续", a.shape && eq(a.shape, [2]) && eq(a.rowKeys, ["1", "2"]) && a.items[0].unit === "m" && a.items[1].unit === "m" && near(a.items[1].value, 0.2, 1e-12), JSON.stringify(a));
  }
  r = run(["a = {1,_,3}", "a.len"], "缺测保留位置");
  okRun("缺测保留位置", r); ok("_ 保留为 missing 且长度仍 3", at(r, 0).items[1].kind === "missing" && at(r, 0).length === 3 && n(at(r, 1)) === 3, JSON.stringify(at(r, 0)));
  let e = firstErr(run(["bad = {{1,2},{3}}"], "不齐嵌套行"));
  ok("不规则嵌套行报具体行", e.code !== undefined && /第 2 行/.test(e.message + e.hint), JSON.stringify(e));
  e = firstErr(run(["a={1,2}; a[3]"], "数组越界")); ok("普通表达式越界报错", !!e.code, JSON.stringify(e));
  e = firstErr(run(["bad = {1 m, 2 s}"], "不兼容量纲数组")); ok("数组兼容量纲检查", e.code === "dimension", JSON.stringify(e));
  r = run(["each[i^2,i,3]"], "旧版三参 each"); okRun("旧版三参 each", r); ok("旧三参 each 仍返回 [1,4,9]", eq(at(r, 0).items.map((x) => Number(x.value)), [1, 4, 9]));
}

console.log("\n== R2 §5 线性 solve、nsolve 与量纲推断 ==");
{
  let r = run(["s = solve[{2*x+y==5,x-y==1},{x,y}]", "s[x]", "s[y]"], "线性方程组唯一解");
  okRun("线性方程组唯一解", r);
  ok("s.status=unique 且 x≈2,y≈1", at(r, 0).kind === "solution" && at(r, 0).status === "unique" && near(n(at(r, 1)), 2, 1e-9) && near(n(at(r, 2)), 1, 1e-9), JSON.stringify(at(r, 0)));
  ok("s[x] 取对应分量", at(r, 1).kind === "real" && near(at(r, 1).value, 2, 1e-9));
  r = run(["solve[{x+y==2,2*x+2*y==4},{x,y}]"], "欠定");
  okRun("欠定", r); ok("欠定/无穷多解并标自由变量", at(r, 0).status === "underdetermined" && at(r, 0).freeVars.includes("y") && /(无穷多|自由)/.test(at(r, 0).message));
  r = run(["solve[{x+y==2,2*x+2*y==5},{x,y}]"], "无解");
  okRun("无解", r); ok("矛盾/无解", at(r, 0).status === "inconsistent" && /(无解|矛盾)/.test(at(r, 0).message));

  r = run(["nsolve[cos[x]==x,{x,0.7}]"], "nsolve cos"); okRun("nsolve cos", r);
  ok("cos[x]==x 实根≈0.7390851332", at(r, 0).kind === "real" && near(at(r, 0).value, 0.7390851332, 1e-8), JSON.stringify(at(r, 0)));
  r = run(["nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]"], "nsolve 耦合");
  okRun("nsolve 耦合", r);
  const sv = at(r, 0);
  ok("耦合局部解≈(2,1), kind=solution/status=nsolve", sv.kind === "solution" && sv.status === "nsolve" && near(sv.vars[0].value.value, 2, 1e-7) && near(sv.vars[1].value.value, 1, 1e-7), JSON.stringify(sv).slice(0, 500));
  ok("nsolve 返回逐式残差/迭代次数/收敛状态", typeof sv.residual === "number" && sv.residual <= 1e-8 && sv.iterations > 0 && /收敛|converged/.test(sv.message));

  r = run(["var t @s", "var d @m", "solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]", "nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]"], "带单位求解");
  okRun("带单位求解", r);
  const us = at(r, 2);
  ok("d=6 m、t=2 s（带单位）", us.vars[0].value.unit === "m" && near(us.vars[0].value.value, 6, 1e-9) && us.vars[1].value.unit === "s" && near(us.vars[1].value.value, 2, 1e-9), JSON.stringify(us));
  ok("单位非线性 nsolve t≈2 s", at(r, 3).kind === "measure" && at(r, 3).unit === "s" && near(at(r, 3).value, 2, 1e-8) && at(r, 3).uncertainty === 0);

  r = run(["t=5 s", "var d @m", "solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]", "t"], "未知量局部");
  okRun("未知量局部", r); ok("求解不覆盖外部 t=5 s", at(r, 3).kind === "measure" && at(r, 3).unit === "s" && at(r, 3).value === 5);
  let e = firstErr(run(["var t @s", "var d @m", "solve[{d==3 s,d+2 m==8 m},{d,t}]"], "量纲冲突先验"));
  ok("d==3 s 迭代前指出量纲冲突", e.code === "dimension" && e.cell === "c2", JSON.stringify(e));
  e = firstErr(run(["nsolve[x^2+1==0,{x,0.5}]"], "x²+1 无实根")); ok("nsolve x²+1==0 不伪报实根", e.code === "solve" && /(无实根|未收敛)/.test(e.message), JSON.stringify(e));
  r = run(["nsolve[cos[x]==x,{x,0.7},{1e-10,50,0,1}]"], "nsolve report"); okRun("nsolve report", r);
  ok("reportFlag 返回 iterations/residual/status", at(r, 0).kind === "solution" && at(r, 0).iterations > 0 && at(r, 0).residual <= 1e-10 && at(r, 0).vars[0].state === "approximate");
  r = run(["nsolve[cos[x]==x,{x,0.7},{1e-10,50,1,0}]"], "nsolve canceled"); okRun("nsolve canceled", r);
  ok("取消请求返回 canceled 状态而非伪根", at(r, 0).status === "canceled" && at(r, 0).vars.length === 0);
  r = run(["a=2 +/- 0.1 m", "nsolve[x==a,{x,2 m}]"], "测量中心值 nsolve"); okRun("测量中心值 nsolve", r);
  ok("带 ± 测量自动 VSolution 并标按中心值/不伪造不确定度", at(r, 1).kind === "solution" && /按测量中心值求解/.test(at(r, 1).message) && /不传播|不伪造/.test(at(r, 1).message) && at(r, 1).vars[0].value.uncertainty === 0, JSON.stringify(at(r, 1)).slice(0, 500));
  r = run(["a=2 +/- 0.1", "solve[{x==a},{x}]"], "测量中心值 solve"); okRun("测量中心值 solve", r);
  ok("线性 solve 读入 ± 同样自动标注", at(r, 1).kind === "solution" && /按测量中心值求解/.test(at(r, 1).message) && /不传播|不伪造/.test(at(r, 1).message) && (at(r, 1).vars[0].value.uncertainty === undefined || at(r, 1).vars[0].value.uncertainty === 0), JSON.stringify(at(r, 1)).slice(0, 500));
}

console.log("\n== R2 §6 表格环境与 LaTeX ==");
const TABLE = "table[\n  n in 1..12\n  x[n], x[n] < 100\n  y[n]\n  x[n]/10\n]";
const tableCells = [
  { id: "x", source: "x = {10,20,30,40,50,60,70,80,90,95,99,102}" },
  { id: "y", source: "y = {1,2,3,_,5,6,7,8,9,10,11,12}" },
  { id: "t", source: TABLE },
];
{
  const r = runReq({ op: "run", language: "0.1", cells: tableCells }, "表格样例");
  okRun("表格样例", r);
  const t = at(r, 2);
  ok("表格 kind=table 12 行 × 4 列", t.kind === "table" && t.rowCount === 12 && t.columns.length === 4 && eq(t.rowKeys, Array.from({ length: 12 }, (_, i) => String(i + 1))), JSON.stringify(t).slice(0, 300));
  const col = (id) => t.columns.find((c) => c.key === id);
  ok("第 4 行 y 缺测留空、第 5 行 y 仍为 5、不压缩", col("c2").cells[3].state === "missing" && col("c2").cells[3].value === undefined && col("c2").cells[4].state === "valid" && Number(col("c2").cells[4].value.value) === 5 && col("c2").cells[11].value.value === "12");
  ok("第 12 行 x[n] 约束为假 → unselected 且保留 102", col("c1").cells[11].state === "unselected" && Number(col("c1").cells[11].value.value) === 102);
  ok("第 1..11 行 x[n] valid；第 12 行 x[n]/10 仍有效 10.2", col("c1").cells.slice(0, 11).every((c) => c.state === "valid") && col("c3").cells[11].state === "valid" && near(col("c3").cells[11].value.value, 10.2));
  ok("有效/缺测/未选中三种独立状态并存", col("c1").cells[0].state === "valid" && col("c2").cells[3].state === "missing" && col("c1").cells[11].state === "unselected");

  const req = { op: "table_latex", language: "0.1", cells: tableCells, tableId: "t", options: {
    hidden: ["n"], titles: { c1: "位置 x[n]", c2: "响应 & y[n]" }, formats: { c3: "fixed:1" }, uncertaintyDigits: 2, notation: "fixed",
  } };
  const l = runReq(req, "表格 LaTeX");
  ok("LaTeX 导出 ok:true", l.ok === true && typeof l.latex === "string", JSON.stringify(l).slice(0, 300));
  const lines = String(l.latex || "").split(/\r?\n/);
  const body = lines.filter((s) => !s.startsWith("\\begin") && !s.startsWith("\\end") && !s.startsWith("\\hline"));
  ok("LaTeX 隐藏 n 后 3 列、表头 3 项", lines.some((s) => s === "\\begin{tabular}{rrr}") && lines.some((s) => s.includes("位置 x[n]") && s.includes("响应 \\& y[n]") && s.includes("x[n]/10")), lines.slice(0, 5).join("\n"));
  ok("LaTeX 每行（含表头）分隔符等量：可见列 3 → 2 个 &", body.length > 0 && body.every((s) => (s.match(/ & /g) || []).length === 2), JSON.stringify(body));
  const yMissing = body.find((s) => /^\$40\$/.test(s.trim()));
  const xUnsel = body.find((s) => /\$12\$/.test(s) && s.includes("10.2"));
  ok("缺测/未选中为空单元格：不输出 3/102/颜色命令/不删行", yMissing && yMissing.includes("&  &") && !yMissing.includes("$3$") && xUnsel && /^& \$12\$ & \$10\.2\$ \\\\$/.test(xUnsel.trim()) && !l.latex.includes("102") && !/\\color|\\cellcolor/.test(l.latex), JSON.stringify({ yMissing, xUnsel }).slice(0, 500));
  ok("LaTeX 保留 12 个数据行且不输出隐藏列", body.length === 13 && !lines.join("\n").includes("\\textbf{n}") && body.filter((s) => s.includes("$12$") || s.includes("$1$") || s.includes("$10$")).length >= 3);
  const l2 = runReq({ op: "table_latex", language: "0.1", cells: tableCells, tableId: "t", options: { hidden: ["n", "c1", "c2", "c3"] } }, "表格 LaTeX 全隐藏");
  ok("全部隐藏只返回注释，不泄露数据", l2.ok === true && /^%/.test(l2.latex) && !l2.latex.includes("$"), l2.latex);
}

console.log("\n== R2 §7 两种散点图入口 ==");
{
  const r = runReq({ op: "run", language: "0.1", cells: [...tableCells,
    { id: "manual", source: "scatter[{{1,2},{2,4},{3,9}}]" },
    { id: "f11", source: "scatter[x[n],y[n],n in 1..12]" },
    { id: "f10", source: "scatter[x[n],y[n],n in (1..12)[i -> x[i] < 100]]" },
    { id: "cos", source: "scatter[cos[t],sin[t],t in {0,1,2,3}]" },
  ] }, "散点公式与手动入口");
  okRun("散点公式与手动入口", r);
  const m = at(r, 3);
  ok("手动坐标初始化 3 点、mode=manual", m.kind === "scatter" && m.mode === "manual" && m.points.length === 3 && eq(m.points.map((p) => [n(p.x), n(p.y)]), [[1, 2], [2, 4], [3, 9]]));
  const f11 = at(r, 4), f10 = at(r, 5), cs = at(r, 6);
  ok("公式模式 scatter[x[n],y[n],n in 1..12] 得 11 点、跳过 1（y[4] 缺测）", f11.kind === "scatter" && f11.mode === "formula" && f11.points.length === 11 && f11.skippedCount === 1 && f11.skipped && f11.skipped.length === 1 && !f11.points.some((p) => p.key === "4" || p.key === 4), JSON.stringify({ len: f11.points.length, skipped: f11.skipped, count: f11.skippedCount }).slice(0, 500));
  ok("直接数组公式不继承表格显示约束：第12行仍参与，11 点", f11.points.some((p) => String(p.key) === "12") && n(f11.points.find((p) => String(p.key) === "12").x) === 102);
  ok("筛选选集第二幅 10 点、不分别过滤两轴", f10.points.length === 10 && f10.skippedCount === 1 && f10.points.some((p) => String(p.key) === "11") && !f10.points.some((p) => String(p.key) === "12" || String(p.key) === "4"), JSON.stringify({ len: f10.points.length, keys: f10.points.map((p) => p.key), skipped: f10.skipped }).slice(0, 500));
  ok("cos/sin 选集 4 点、保留弧度原值", cs.points.length === 4 && cs.skippedCount === 0 && near(n(cs.points[1].x), Math.cos(1), 1e-12) && near(n(cs.points[1].y), Math.sin(1), 1e-12), JSON.stringify(cs.points[1]));
  ok("自动轴名/范围/来源键", f11.xLabel === "x[n]" && f11.yLabel === "y[n]" && typeof f11.xMin === "number" && f11.xMax === 102 && f11.yMin === 1 && f11.yMax === 12 && f11.points.every((p) => p.key !== undefined && p.source !== undefined));
  ok("第一幅与第二幅按同一行 key 配对：两图共有键的坐标相同", f11.points.every((p) => { const q = f10.points.find((z) => String(z.key) === String(p.key)); return !q || (n(q.x) === n(p.x) && n(q.y) === n(p.y)); }));
  // 坐标对直接作为手动图输入时允许横纵轴量纲不同（不能依赖普通数组的列同质化）。
  let r2 = run(["scatter[{{1 m,2 s},{2 m,3 s}}]"], "横纵不同量纲允许"); okRun("散点横纵轴允许不同量纲", r2);
  ok("不同量纲坐标可初始化 2 点并记录 x/y 单位", at(r2, 0).kind === "scatter" && at(r2, 0).points.length === 2 && at(r2, 0).xUnit === "m" && at(r2, 0).yUnit === "s", JSON.stringify(at(r2, 0)).slice(0, 500));
  r2 = run(["scatter[{{1 m,2 m},{2 s,3 m}}]"], "散点不兼容横轴"); let e = firstErr(r2);
  ok("手动散点同轴量纲不兼容报错", r2.ok === false && (e.code === "dimension" || e.code === "params"), JSON.stringify(e));
}

console.log(`\n[r2-lead-acceptance] passed ${passed}, failed ${failed}`);
if (failed) { console.error("失败项: " + failures.join(" | ")); process.exit(1); }
process.exit(0);
