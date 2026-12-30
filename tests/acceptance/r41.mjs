// Cairn Measure R4.1 函数对象、捕获语义与定义域系统验收(协议 + native/JS 逐字节对照)
// 运行: node tests/acceptance/r41.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadKernel, findBatch, ROOT } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 900))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const n = (v) => v && (v.kind === "int" || v.kind === "real" || v.kind === "measure") ? Number(v.value) : NaN;

const kernel = loadKernel();
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物;先运行 moon build --target native");
  process.exit(3);
}
function batchReq(req) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8", maxBuffer: 128 * 1024 * 1024, timeout: 120000,
  });
  try { return JSON.parse(r.stdout); }
  catch { return { parseError: String(r.stdout).slice(0, 400) + " :: " + String(r.stderr).slice(0, 400) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function runBoth(req, name) {
  const j = jsReq(req);
  const b = batchReq(req);
  ok(name + " · JS/native 响应逐字节一致", eq(j, b), JSON.stringify(j).slice(0, 320) + " vs " + JSON.stringify(b).slice(0, 320));
  return j;
}
const cellsOf = (sources) => sources.map((source, i) => ({ id: "c" + i, source }));
function run(sources, name, extra) {
  return runBoth(Object.assign({ op: "run", language: "0.1", cells: cellsOf(sources) }, extra || {}), name);
}
const at = (res, i) => res.results && res.results[i];
const firstErr = (res) => (res.errors && res.errors[0]) || {};
function okRun(name, res) { ok(name + " · ok:true", res.ok === true, JSON.stringify(res.errors || res).slice(0, 500)); }
function errRun(name, res, code, contains) {
  ok(name + " · ok:false", res.ok === false, JSON.stringify(res).slice(0, 300));
  const e = firstErr(res);
  ok(name + " · code=" + code, e.code === code, e.code + " / " + e.message);
  if (contains) ok(name + " · 诊断含 " + contains, String(e.message || "").includes(contains), e.message);
  return e;
}

console.log("\n== A. 函数对象 ==");
{
  const r = run([
    "f[x] := x^2",
    "g[x,y] := x^2+y^2",
    "constant[] := 3",
    "f[3]",
    "g[3,4]",
    "constant[]",
    "h[y] := g[3,y]",
    "h[4]",
    "a = f",
    "f[x] := x^3",
    "a[2]",
    "f[2]",
    "apply[q,x] := q[x]",
    "apply[f,2]",
    "apply[Sin,0]",
    "id[x] := x",
    "id[a][2]",
    "fs = {a,Sin}",
    "fs[1][2]",
    "fs[2][0]",
    "d = {\"sq\": a}",
    "d[\"sq\"][2]",
    "d.sq[2]",
  ], "R41-A 基础对象");
  okRun("A 基础对象", r);
  ok("f[3]=9", n(at(r, 3)) === 9 && at(r, 3).kind === "int", JSON.stringify(at(r, 3)));
  ok("g[3,4]=25", n(at(r, 4)) === 25, JSON.stringify(at(r, 4)));
  ok("零参数 constant[]=3", n(at(r, 5)) === 3, JSON.stringify(at(r, 5)));
  ok("偏应用显式 h[y]=g[3,y] => h[4]=25", n(at(r, 7)) === 25, JSON.stringify(at(r, 7)));
  ok("别名 a 保持旧函数对象 a[2]=4", n(at(r, 10)) === 4, JSON.stringify(at(r, 10)));
  ok("同名重定义后 f[2]=8", n(at(r, 11)) === 8, JSON.stringify(at(r, 11)));
  ok("高阶 apply[f,2]=8", n(at(r, 13)) === 8, JSON.stringify(at(r, 13)));
  ok("内置 Sin 作为对象 apply[Sin,0]=0", near(n(at(r, 14)), 0, 1e-12), JSON.stringify(at(r, 14)));
  ok("链式调用 id[a][2]=4", n(at(r, 16)) === 4, JSON.stringify(at(r, 16)));
  ok("List 保存函数 fs[1][2]=4", n(at(r, 18)) === 4, JSON.stringify(at(r, 18)));
  ok("List 保存内置函数 fs[2][0]=0", near(n(at(r, 19)), 0, 1e-12), JSON.stringify(at(r, 19)));
  ok("Dict 保存函数 d['sq'][2]=4 与 d.sq[2]=4", n(at(r, 21)) === 4 && n(at(r, 22)) === 4, JSON.stringify([at(r, 21), at(r, 22)]));

  const arity1 = run(["f[x] := x^2", "f[3,4]"], "R41-A arity 多参");
  errRun("arity 多参", arity1, "params");
  const arity2 = run(["g[x,y] := x+y", "g[1]"], "R41-A arity 少参");
  errRun("arity 少参", arity2, "params");
  const nonfn = run(["z = 3", "z[1]"], "R41-A 非函数调用");
  errRun("非函数调用", nonfn, "params");
  const shadow = run([
    "cube[x] := x^3",
    "sq[x] := x^2",
    "use[sq] := sq[3]",
    "use[cube]",
  ], "R41-A 局部同名遮蔽");
  okRun("局部同名遮蔽", shadow);
  ok("局部参数遮蔽全局 sq,使用传入 cube => 27", n(at(shadow, 3)) === 27, JSON.stringify(at(shadow, 3)));
  const shadowErr = run([
    "sq[x] := x^2",
    "use[sq] := sq[3]",
    "use[4]",
  ], "R41-A 局部非函数遮蔽拒绝");
  errRun("局部非函数遮蔽拒绝", shadowErr, "params");
}

console.log("\n== A2. 内省接口 ==");
{
  const r = run([
    "f[x: Real in [0,1]] := x^2",
    "kind[f]",
    "callable[f]",
    "callable[3]",
    "arity[f]",
    "params[f]",
    "kind[f]",
    "kind[Sin]",
    "arity[Sin]",
    "callable[Sin]",
    "p = params[f]",
    "p[1][\"name\"]",
    "p[1][\"type\"]",
    "p[1][\"range\"]",
    "p[1][\"constraint\"]",
  ], "R41-A2 内省");
  okRun("A2 内省", r);
  ok("kind[f] 稳定名称", at(r, 1).kind === "string" && at(r, 1).value === "func", JSON.stringify(at(r, 1)));
  ok("callable[f]/callable[3]", at(r, 2).value === true && at(r, 3).value === false, JSON.stringify([at(r, 2), at(r, 3)]));
  ok("arity[f]=1", at(r, 4).value === "1", JSON.stringify(at(r, 4)));
  ok("kind[Sin]=func, arity[Sin]=1, callable[Sin]=true", at(r, 7).value === "func" && at(r, 8).value === "1" && at(r, 9).value === true, JSON.stringify([at(r, 7), at(r, 8), at(r, 9)]));
  ok("params 描述 name/type/range/constraint 且不含内部句柄", at(r, 11).value === "x" && at(r, 12).value === "Real" && String(at(r, 13).value).includes("[0") && String(at(r, 14).value).includes("Real") && !JSON.stringify(at(r, 5)).includes("generation") && !JSON.stringify(at(r, 5)).includes("slot"), JSON.stringify(at(r, 5)).slice(0, 500));
}

console.log("\n== B. 捕获与作用域 ==");
{
  const r = run([
    "a = 3",
    "f[x] := a*x",
    "a = 5",
    "f[2]",
    "a = 3",
    "g[x] := $a*x",
    "a = 5",
    "g[2]",
    "b = 4",
    "h[x] := $(a+b)*x",
    "a = 10",
    "b = 20",
    "h[2]",
    "sq[x] := x^2",
    "k[x] := sq[x]",
    "fz[x] := $sq[x]",
    "sq[x] := x^3",
    "k[2]",
    "fz[2]",
    "a = 2",
    "m[x] := a*x",
    "cap[x] := $m[x]",
    "a = 3",
    "cap[2]",
    "outer[y] := m[y]",
    "caller[y] := outer[2]",
    "a = 7",
    "caller[999]",
    "dynA[x] := a*x",
    "shadowA[a] := dynA[2]",
    "shadowA[100]",
  ], "R41-B 捕获与作用域");
  okRun("B 捕获与作用域", r);
  ok("动态依赖 a=5 => f[2]=10", n(at(r, 3)) === 10, JSON.stringify(at(r, 3)));
  ok("$a 冻结 3 => g[2]=10?不对,应 g[2]=10? 实际 $a=3 =>6", n(at(r, 7)) === 6, JSON.stringify(at(r, 7)));
  ok("$(a+b) 定义期求值=9,h[2]=18", n(at(r, 12)) === 18, JSON.stringify(at(r, 12)));
  ok("冻结函数对象 fz 保持旧 sq=x^2 => 4;动态 k 用新 sq=x^3 => 8", n(at(r, 17)) === 8 && n(at(r, 18)) === 4, JSON.stringify([at(r, 17), at(r, 18)]));
  ok("冻结函数不递归冻结内部动态 a => cap[2]=6", n(at(r, 23)) === 6, JSON.stringify(at(r, 23)));
  ok("调用者局部 a 不污染函数定义语境(动态 a=7) => caller=14", n(at(r, 27)) === 14, JSON.stringify(at(r, 27)));
  ok("调用者参数名与函数自由变量同名不污染 => shadowA[100]=2*a=14", n(at(r, 30)) === 14, JSON.stringify(at(r, 30)));

  const capParam = run(["f[x] := $(x^2)"], "R41-B 捕获形参拒绝");
  errRun("捕获尚未绑定形参拒绝", capParam, "params", "形参");

  const frozenRange = run([
    "R = 10",
    "f[x in [0,R]] := x",
    "g[x in [0,$R]] := x",
    "R = 20",
    "f[15]",
  ], "R41-B 动态/冻结区间端点");
  okRun("动态区间端点 R=20 允许 f[15]", frozenRange);
  ok("f[15]=15", n(at(frozenRange, 4)) === 15, JSON.stringify(at(frozenRange, 4)));
  const frozenRangeErr = run([
    "R = 10",
    "g[x in [0,$R]] := x",
    "R = 20",
    "g[15]",
  ], "R41-B 冻结区间端点拒绝");
  errRun("冻结区间端点 $R=10 拒绝 g[15]", frozenRangeErr, "domain");

  const prec = run([
    "a = 2",
    "f[x] := a*x",
    "g[x] := $f[x]",
    "h[x] := $(f[3])*x",
    "f[x] := 100*x",
    "g[2]",
    "h[2]",
  ], "R41-B $ 优先级");
  okRun("$ 优先级", prec);
  ok("$f[x]=($f)[x] 调用旧 f => 4", n(at(prec, 5)) === 4, JSON.stringify(at(prec, 5)));
  ok("$(f[x]) 立即求值冻结结果 6*2=12", n(at(prec, 6)) === 12, JSON.stringify(at(prec, 6)));

  const serial = run(["f[x] := x^2", "a = f", "a"], "R41-B 序列化不暴露内部句柄");
  okRun("序列化函数对象", serial);
  const sj = JSON.stringify(at(serial, 2));
  ok("函数对象序列化只含公开签名,不含 generation/slot/$r41", sj.includes("f[x]") && !sj.includes("generation") && !sj.includes("slot") && !sj.includes("$r41"), sj.slice(0, 400));
}

console.log("\n== C. 类型与定义域 ==");
{
  const r = run([
    "f[x: Real] := x^2",
    "f[2.5]",
    "id[x] := x",
    "id[7]",
    "nof[n: Int] := n+1",
    "nof[2]",
    "num[x: Number] := x*2",
    "num[3]",
    "num[1.5]",
    "num[2 m]",
    "speed[v: Measure[m/s]] := v",
    "s1 = speed[36 km/h]",
    "s1",
    "float[x: Real in (0,1]] := ln[x]",
    "float[1.0]",
    "half[x: Real in [-1,1)] := x",
    "half[-1.0]",
    "hh[v: Measure[m/s] in [0,100]] := v^2",
    "hh[36 km/h]",
    "pos[x in (0,+inf)] := sqrt[x]",
    "pos[4]",
  ], "R41-C 类型/单位/区间");
  okRun("C 类型/单位/区间", r);
  ok("Real 接受实数 f[2.5]=6.25", near(n(at(r, 1)), 6.25, 1e-12), JSON.stringify(at(r, 1)));
  ok("Int 保持整数 nof[2]=3", at(r, 5).kind === "int" && at(r, 5).value === "3", JSON.stringify(at(r, 5)));
  ok("Number 接受 int/real/measure", n(at(r, 7)) === 6 && near(n(at(r, 8)), 3, 1e-12) && at(r, 9).kind === "measure" && at(r, 9).unit === "m", JSON.stringify([at(r, 7), at(r, 8), at(r, 9)]));
  ok("Measure[m/s] 接受 36 km/h 且保留显示单位 36 km/h", at(r, 12).kind === "measure" && near(Number(at(r, 12).value), 36, 1e-12) && at(r, 12).unit === "km/h", JSON.stringify(at(r, 12)));
  ok("(0,1] g[1.0]=0", near(n(at(r, 14)), 0, 1e-12), JSON.stringify(at(r, 14)));
  ok("[-1,1) half[-1.0]=-1", n(at(r, 16)) === -1, JSON.stringify(at(r, 16)));
  ok("Measure[m/s] in [0,100] 对 36 km/h 通过且保留 km/h 显示平方 1296 km²/h²", near(n(at(r, 18)), 1296, 1e-6) && String(at(r, 18).unit).includes("km^2/h^2"), JSON.stringify(at(r, 18)));
  ok("(0,+inf) pos[4]=2", near(n(at(r, 20)), 2, 1e-12), JSON.stringify(at(r, 20)));

  const strict = run(["f[x: Real] := x^2", "f[3]"], "R41-C Int/Real 严格");
  errRun("Int 不满足 Real 严格区分", strict, "params");
  const dim = run(["speed[v: Measure[m/s]] := v", "speed[20 m]"], "R41-C 量纲不符");
  errRun("Measure[m/s] 拒绝 20 m", dim, "dimension");
  const plain = run(["speed[v: Measure[m/s]] := v", "speed[3]"], "R41-C 普通数传入量纲");
  errRun("Measure[m/s] 拒绝无量纲整数", plain, "dimension");
  const realNum = run(["f[x: Real in [0,1]] := x", "f[2.0]"], "R41-C 区间越界");
  errRun("区间中心值越界拒绝并阻止函数体", realNum, "domain");
  const openErr = run(["g[x in (0,1)] := x", "g[0]"], "R41-C 开边界拒绝");
  errRun("开区间边界拒绝", openErr, "domain");
  const rev = run(["f[x in [1,0]] := x"], "R41-C 反向区间");
  errRun("反向区间定义期诊断", rev, "domain");
  const empty = run(["f[x in (1,1)] := x"], "R41-C 空区间");
  errRun("空区间定义期诊断", empty, "domain");
  const infBad = run(["f[x in (+inf,1)] := x"], "R41-C 非法无穷端点");
  errRun("下界 +inf 诊断", infBad, "domain");
  const mixedDim = run(["f[v: Measure in [0 m, 100 s]] := v"], "R41-C 混合量纲端点");
  errRun("端度量纲不一致诊断", mixedDim, "dimension");
  const ambiguous = run(["f[v: Measure in [0,100]] := v", "f[1 m]"], "R41-C 无量纲区间缺信息");
  errRun("有量纲输入缺少区间单位诊断", ambiguous, "dimension");

  const dynamic = run([
    "R = 10",
    "f[x in [0,R]] := x",
    "f[5]",
  ], "R41-C 动态端点");
  okRun("动态端点合法调用", dynamic);
  ok("动态端点 f[5]=5", n(at(dynamic, 2)) === 5, JSON.stringify(at(dynamic, 2)));
  const dynBad = run(["R = -1", "f[x in [0,R]] := x", "f[1]"], "R41-C 动态端点反向");
  errRun("动态端点反向调用期拒绝", dynBad, "domain");

  const preds = run([
    "Positive[x] := x > 0",
    "f[x in Positive] := sqrt[x]",
    "f[4]",
    "Disk[x,y] := x^2+y^2 <= 1",
    "g[x: Real, y: Real; Disk[x,y]] := sqrt[1-x^2-y^2]",
    "g[0.0,1.0]",
    "h[x,y; x != 0 && y != 0] := 1/x + 1/y",
    "h[2,2]",
    "in1 = 2 in {1,2,3}",
    "in2 = 2 in [0,3]",
    "in3 = 2 in Positive",
    "d = {\"mass\": 1}",
    "in4 = \"mass\" in d",
    "in5 = 3 in [0,3)",
    "in6 = 2 in (0,3]",
  ], "R41-C 谓词/联合定义域/in");
  okRun("谓词/联合定义域/in", preds);
  ok("自定义谓词 f[4]=2", near(n(at(preds, 2)), 2, 1e-12), JSON.stringify(at(preds, 2)));
  ok("联合定义域 Disk g[0,1]=0", near(n(at(preds, 5)), 0, 1e-12), JSON.stringify(at(preds, 5)));
  ok("联合定义域 h[2,2]=1", near(n(at(preds, 7)), 1, 1e-12), JSON.stringify(at(preds, 7)));
  ok("in List/区间/谓词/Dict", at(preds, 8).value === true && at(preds, 9).value === true && at(preds, 10).value === true && at(preds, 12).value === true && at(preds, 13).value === false && at(preds, 14).value === true, JSON.stringify([at(preds, 8), at(preds, 9), at(preds, 10), at(preds, 12), at(preds, 13), at(preds, 14)]));

  const predFalse = run(["Positive[x] := x > 0", "f[x in Positive] := sqrt[x]", "f[-1]"], "R41-C 谓词 false");
  errRun("谓词返回 false 拒绝", predFalse, "domain");
  const predNonBool = run(["Bad[x] := x+1", "b[y in Bad] := y", "b[1]"], "R41-C 非 Bool 谓词");
  errRun("谓词返回非 Bool 报告类型错误", predNonBool, "params");
  const predErr = run(["P[x] := 1/x > 0", "f[x in P] := x", "f[0]"], "R41-C 谓词内部错误保留");
  errRun("谓词内部错误保留原始诊断", predErr, "domain");
  const jointFalse = run(["h[x,y; x != 0 && y != 0] := 1/x+1/y", "h[0,1]"], "R41-C 联合定义域 false");
  errRun("联合定义域返回 false 拒绝", jointFalse, "domain");
  const blocked = run(["Positive[x] := x > 0", "f[x in Positive] := 1/0", "f[-1]"], "R41-C 定义域拒绝不执行函数体");
  errRun("非法输入不执行函数体(非除零诊断)", blocked, "domain", "谓词");
  const nonBoolJoint = run(["h[x; x+1] := x", "h[1]"], "R41-C 联合定义域非 Bool");
  errRun("联合定义域非 Bool 类型错误", nonBoolJoint, "params");
}

console.log("\n== D. 不确定度边界与相关性 ==");
{
  const r = run([
    "sq[x] := x*x",
    "x = 3 ± 0.1 m",
    "q = sq[x]",
    "d = sq[x] - x*x",
    "g[a,b] := a*b",
    "same = g[x,x]",
    "mk[] := 3 ± 0.1 m",
    "n1 = mk[]",
    "n2 = mk[]",
    "nd = n1 - n2",
    "cap[] := $x",
    "c1 = cap[]",
    "c2 = cap[]",
    "cd = c1 - c2",
    "f[v: Measure[m/s] in [0,100] @ 2σ] := v^2",
    "w = 99.95 ± 0.05 m/s",
    "res = f[w]",
    "inside = f[50 ± 0.1 m/s]",
  ], "R41-D 传播/来源/警告");
  okRun("D 传播/来源/警告", r);
  ok("sq[x]=9 ± 0.6 m²", near(n(at(r, 2)), 9, 1e-12) && near(at(r, 2).uncertainty, 0.6, 1e-12) && at(r, 2).unit === "m^2", JSON.stringify(at(r, 2)));
  ok("sq[x]-x*x = 0 ± 0 m²", near(n(at(r, 3)), 0, 1e-12) && at(r, 3).uncertainty === 0, JSON.stringify(at(r, 3)));
  ok("同一测量两形参传参保持完全相关", near(n(at(r, 5)), 9, 1e-12) && near(at(r, 5).uncertainty, 0.6, 1e-12), JSON.stringify(at(r, 5)));
  ok("函数内部新测量事件每次独立来源", near(at(r, 9).uncertainty, Math.sqrt(0.02), 1e-12), JSON.stringify(at(r, 9)));
  ok("冻结测量保留来源(同源相减为 0)", at(r, 13).uncertainty === 0, JSON.stringify(at(r, 13)));
  ok("中心值合法且区间触界产生 warning 而非失败", r.ok === true && Array.isArray(r.warnings) && r.warnings.length === 1, JSON.stringify(r.warnings));
  const wm = r.warnings && r.warnings[0] && r.warnings[0].message || "";
  ok("警告含函数名/形参/中心值/不确定度/倍数/边界", wm.includes("f") && wm.includes("v") && wm.includes("99.95") && wm.includes("0.05") && wm.includes("2") && wm.includes("100"), wm);
  ok("警告不影响结果正常返回", near(n(at(r, 16)), 99.95 * 99.95, 1e-9) && at(r, 16).kind === "measure", JSON.stringify(at(r, 16)));
  ok("区间内无边界触碰不产生额外警告", at(r, 17).kind === "measure", JSON.stringify(at(r, 17)));

  const centerErr = run(["f[v: Measure[m/s] in [0,100]] := v^2", "f[101 m/s]"], "R41-D 中心值越界");
  errRun("中心值越界报错", centerErr, "domain");
  const lowErr = run(["f[v: Measure[m/s] in [0,100]] := v^2", "f[-1 m/s]"], "R41-D 中心值下界越界");
  errRun("中心值下界越界报错", lowErr, "domain");

  const defWarn = run([
    "f[v: Measure[m/s] in [0,100]] := v",
    "a = f[99.8 ± 0.3 m/s]",
    "b = f[0.2 ± 0.3 m/s]",
    "c = f[50 ± 0.1 m/s]",
    "r = each[f[99.96 ± 0.05 m/s], i, 3]",
    "d = f[100 ± 0 m/s]",
  ], "R41-D 默认 k=1/聚合");
  okRun("默认 k=1 与聚合", defWarn);
  ok("默认 k=1 触界与重复警告聚合为 1 条并含计数 6", defWarn.warnings && defWarn.warnings.length === 1 && String(defWarn.warnings[0].message).includes("6"), JSON.stringify(defWarn.warnings));

  const kmh = run([
    "x = 36 ± 1 km/h",
    "speed[v: Measure[m/s]] := v",
    "y = speed[x]",
    "a = y - x",
    "b = y + x",
    "cap[] := $x",
    "z = cap[]",
    "c = z - x",
  ], "R41-D 单位换算协方差与冻结来源");
  okRun("单位换算协方差", kmh);
  ok("36 km/h 通过 Measure[m/s] 保留显示单位与来源", at(kmh, 2).unit === "km/h" && near(Number(at(kmh, 2).value), 36, 1e-12), JSON.stringify(at(kmh, 2)));
  ok("同源换算副本相减为 0", at(kmh, 3).uncertainty === 0, JSON.stringify(at(kmh, 3)));
  ok("同源相加协方差保持 sigma=2 km/h(规范 0.5556 m/s)", near(at(kmh, 4).uncertainty, 2, 1e-9) && at(kmh, 4).unit === "km/h", JSON.stringify(at(kmh, 4)));
  ok("冻结测量保留完整来源,相减为 0", at(kmh, 7).uncertainty === 0, JSON.stringify(at(kmh, 7)));
}

console.log("\n== E. 安全性/递归/兼容性/多文档/示例 ==");
{
  const r = run([
    "f[x] := x^2",
    "h[x] := x + 1",
    "fwd[x] := later*x",
    "later = 4",
    "fwd[3]",
    "f[x] := h[x]",
    "h[x] := f[x]",
    "f[1]",
  ], "R41-E 间接递归");
  errRun("间接递归被 limit 拒绝", r, "limit");

  const aliasRec = run(["f[x] := g[x]", "g = f", "f[1]"], "R41-E 别名递归");
  errRun("函数别名形成的递归被拒绝", aliasRec, "limit");
  const directRec = run(["f[x] := f[x]", "f[1]"], "R41-E 直接递归");
  errRun("直接递归被拒绝", directRec, "limit");

  const pure = run(["a = {1,2}", "f[] := a.clear"], "R41-E 纯性 .clear");
  errRun("纯函数拒绝 .clear", pure, "params");
  const pureLabel = run(["f[x] := label[\"k\", x]"], "R41-E 纯性 label");
  errRun("纯函数拒绝副作用 label", pureLabel, "params");
  const pureFit = run(["f[x] := fitnl[x]"], "R41-E 纯性 fitnl");
  errRun("纯函数拒绝副作用 fitnl", pureFit, "params");
  const writeback = run(["w[x] := x = x+1", "g[y] := w[y]", "g[1]"], "R41-E 回写公式分离");
  errRun("纯函数不能调用旧回写公式", writeback, "params");

  const compat = run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s}",
    "kt = 0.4 s^-1",
    "y = 3*exp[-kt*t]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "r.A",
    "L[x] := 2*x+1",
    "p = plot[L[t], t in 0..2]",
    "s = solve[{L[z] == 7}, {z}]",
    "s",
  ], "R41-E 旧拟合/绘图/求解兼容");
  okRun("旧拟合/绘图/求解兼容", compat);
  ok("fitnl 仍可用新 Func 模型", near(n(at(compat, 5)), 3, 0.15), JSON.stringify(at(compat, 5)));
  ok("plot 仍可采样新 Func", at(compat, 7).kind === "scatter" && at(compat, 7).curves.length === 1, JSON.stringify(at(compat, 7)).slice(0, 300));
  ok("solve 仍可内联公式", near(n(at(compat, 9)), 3, 1e-9), JSON.stringify(at(compat, 9)));

  const docA = runBoth({ op: "run", language: "0.1", docId: "docA", cells: cellsOf(["f[x] := a*x", "a = 2", "f[3]"]) }, "R41-E docId=A");
  const docB = runBoth({ op: "run", language: "0.1", docId: "docB", cells: cellsOf(["f[x] := a*x", "a = 2", "f[3]"]) }, "R41-E docId=B");
  okRun("跨文档隔离 A", docA);
  okRun("跨文档隔离 B", docB);
  ok("两文档响应一致且源 ID 互不污染", eq(at(docA, 2), at(docB, 2)), JSON.stringify([at(docA, 2), at(docB, 2)]));

  const ex = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "r41-functions.cmeasure"), "utf8"));
  const exRes = runBoth({ op: "run", language: ex.language, cells: ex.cells, docId: ex.id }, "R41-E 示例 r41-functions.cmeasure");
  okRun("示例 r41-functions.cmeasure", exRes);
  ok("示例结果数正确", exRes.results && exRes.results.length === ex.cells.length, exRes.results && exRes.results.length);
  ok("示例包含函数警告且正常返回", Array.isArray(exRes.warnings) && exRes.warnings.length >= 1, JSON.stringify(exRes.warnings || []).slice(0, 300));
}

console.log(`\nR4.1 验收: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("失败项:\n - " + failures.join("\n - "));
  process.exit(1);
}
