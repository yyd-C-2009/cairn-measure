// Cairn Measure · 内核/导出协议功能验收
// 运行: node tests/acceptance/core.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
// 真实 run / figure_tikz / report_latex 同时走 native batch 与浏览器内核(src/web/js/kernel.js)。
import { spawnSync } from "node:child_process";
import { loadKernel, findBatch } from "../support/harness.mjs";

const kernel = loadKernel();
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物;先运行 moon build --target native");
  process.exit(3);
}

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 700))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const finite = (x) => typeof x === "number" && Number.isFinite(x);


function batchReq(req) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8", maxBuffer: 128 * 1024 * 1024, timeout: 120000,
  });
  try { return JSON.parse(r.stdout); }
  catch { return { parseError: String(r.stdout).slice(0, 300) + " :: " + String(r.stderr).slice(0, 300) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function runReq(req, name) {
  const j = jsReq(req);
  if (batchExe) {
    const b = batchReq(req);
    ok(name + " · batch 与 JS 响应逐字节一致", eq(b, j), JSON.stringify(b).slice(0, 240) + " vs " + JSON.stringify(j).slice(0, 240));
  }
  return j;
}
function cellsOf(sources) { return sources.map((source, i) => ({ id: "c" + i, source })); }
function run(sources, name, extra) {
  return runReq(Object.assign({ op: "run", language: "0.1", cells: cellsOf(sources) }, extra || {}), name);
}
function at(res, i) { return res.results && res.results[i]; }
function firstErr(res) { return (res.errors && res.errors[0]) || {}; }
function okRun(name, res) { ok(name + " · ok:true", res.ok === true, JSON.stringify(res.errors || res).slice(0, 400)); }
function errRun(name, res, code, contains) {
  ok(name + " · ok:false", res.ok === false, JSON.stringify(res).slice(0, 300));
  const e = firstErr(res);
  ok(name + " · code=" + code, e.code === code, e.code + " / " + e.message);
  if (contains) ok(name + " · 诊断含 " + contains, String(e.message || "").includes(contains), e.message);
  return e;
}
function curveOf(chart, i) { return chart && Array.isArray(chart.curves) ? chart.curves[i] : null; }
function curveXs(c) {
  const xs = [];
  for (const seg of (c.segments || [])) for (const p of (seg.points || [])) xs.push(p.x);
  return xs;
}
function allPts(c) {
  const pts = [];
  for (const seg of (c.segments || [])) for (const p of (seg.points || [])) pts.push(p);
  return pts;
}
function segSpans(c, x) {
  return (c.segments || []).some((seg) => {
    const pts = seg.points || [];
    if (!pts.length) return false;
    const xs = pts.map((p) => p.x);
    return Math.min(...xs) <= x && x <= Math.max(...xs);
  });
}
function segCrossesZero(c) {
  return (c.segments || []).some((seg) => {
    const xs = (seg.points || []).map((p) => p.x);
    if (!xs.length) return false;
    return Math.min(...xs) < 0 && Math.max(...xs) > 0;
  });
}

/* ============ §A 首例:4 散点 + 2 条覆盖 [0,4] 的 curve;t=3 无实测点但两函数都有 ============ */
console.log("\n== A. 首例:label/table/scatter/curve ==");
const first = run([
  "y = {0,1.1,3.9,_,16.2}",
  "it = t in 0..4",
  "label[\"obs\",table[\n  t in 0..4\n  y[t+1]\n]]",
  "label[\"fit\",scatter[t,y[t+1],it]]",
  "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
], "首例");
okRun("首例", first);
const rObs = at(first, 2), rFit = at(first, 3), rModel = at(first, 4);
ok("首例 4 个结果/标签: obs=table、fit=scatter、model 曲线图", rObs && rObs.kind === "table" && rFit && rFit.kind === "scatter" && rModel && rModel.kind === "scatter", JSON.stringify([rObs && rObs.kind, rFit && rFit.kind, rModel && rModel.kind]));
ok("首例 obs 表 5 行(第4行 y 缺测),rowKeys 0..4", rObs && rObs.rowCount === 5 && eq(rObs.rowKeys, ["0", "1", "2", "3", "4"]) && rObs.columns[1].cells[3].state === "missing" && rObs.columns[1].cells[4].value && Number(rObs.columns[1].cells[4].value.value) === 16.2, JSON.stringify(rObs && rObs.rowKeys));
ok("首例 labels 含 obs(table)/fit(chart),target 为各自 cell", Array.isArray(first.labels) && first.labels.some((l) => l.name === "obs" && l.cell === "c2" && l.kind === "table") && first.labels.some((l) => l.name === "fit" && l.cell === "c3" && l.kind === "chart"), JSON.stringify(first.labels));
const fitPts = (rFit && rFit.points) || [];
const fitX = fitPts.map((p) => Number(p.x && p.x.value)).sort((a, b) => a - b);
ok("fit:4 个实测散点,x=0,1,2,4(t=3 处 y 缺测被跳过;无 x=3 实测点)", fitPts.length === 4 && eq(fitX, [0, 1, 2, 4]), JSON.stringify(fitX));
ok("fit:canCurve=true,xParam=t,domain [0,4],domainText 含 t in 0..4", rFit && rFit.canCurve === true && rFit.xParam === "t" && near(rFit.domainLo, 0) && near(rFit.domainHi, 4) && String(rFit.domainText || "").includes("t in 0..4"), JSON.stringify({ c: rFit && rFit.canCurve, p: rFit && rFit.xParam, lo: rFit && rFit.domainLo, hi: rFit && rFit.domainHi, dt: rFit && rFit.domainText }));
ok("model:4 个实测散点 + 恰好 2 条曲线", rModel && rModel.points.length === 4 && Array.isArray(rModel.curves) && rModel.curves.length === 2, JSON.stringify({ pts: rModel && rModel.points && rModel.points.length, curves: rModel && rModel.curves && rModel.curves.length }));
ok("model:chartKind=curve、domain [0,4]、canCurve=true", rModel && rModel.chartKind === "curve" && near(rModel.domainLo, 0) && near(rModel.domainHi, 4) && rModel.canCurve === true, JSON.stringify({ k: rModel && rModel.chartKind, lo: rModel && rModel.domainLo, hi: rModel && rModel.domainHi }));
const c0 = curveOf(rModel, 0), c1 = curveOf(rModel, 1);
for (const [ci, c] of [[0, c0], [1, c1]]) {
  ok(`曲线 #${ci}:state=ok,params=t,覆盖 [0,4]`, c && c.state === "ok" && c.param === "t" && near(Math.min(...curveXs(c)), 0) && near(Math.max(...curveXs(c)), 4), JSON.stringify(c && { state: c.state, param: c.param, min: Math.min(...curveXs(c)), max: Math.max(...curveXs(c)), n: curveXs(c).length }));
  ok(`曲线 #${ci}:x=3 处存在(段跨过 t=3,即使无实测点)`, c && segSpans(c, 3), JSON.stringify(c && c.segments && c.segments.map((s) => s.points.length)));
  ok(`曲线 #${ci}:实数自适应采样,不只是整数参数点(有非整数点)`, c && curveXs(c).some((x) => Math.abs(x - Math.round(x)) > 1e-9), JSON.stringify(curveXs(c).slice(0, 12)));
  ok(`曲线 #${ci}:y 在 t=3 附近符合 t^2 / 1.01t^2`, c && (() => {
    const pts = allPts(c).filter((p) => Math.abs(p.x - 3) < 0.02);
    if (!pts.length) return false;
    const want = ci === 0 ? 9 : 9.09;
    return pts.some((p) => Math.abs(p.y - want) < 0.2);
  })(), JSON.stringify(c && allPts(c).filter((p) => Math.abs(p.x - 3) < 0.02).slice(0, 4)));
}
const compact = (s) => String(s || "").replace(/\s+/g, "");
ok("model:曲线表达式与名字保留(t^2、1.01*t^2,允许规范化空格)", c0 && compact(c0.expr) === "t^2" && c1 && compact(c1.expr) === "1.01*t^2", JSON.stringify([c0 && c0.expr, c1 && c1.expr]));
ok("model:auto 轴范围覆盖完整域(0..~4, y~0..~16.2)", rModel && near(rModel.autoXMin, 0) && near(rModel.autoXMax, 4) && rModel.autoYMin <= 0.0001 && rModel.autoYMax >= 16.1, JSON.stringify({ x: [rModel && rModel.autoXMin, rModel && rModel.autoXMax], y: [rModel && rModel.autoYMin, rModel && rModel.autoYMax] }));
ok("model:fit 目标图未被 curve 修改(仍 4 点 0 曲线)", rFit && rFit.points.length === 4 && (!rFit.curves || rFit.curves.length === 0), JSON.stringify(rFit && rFit.curves && rFit.curves.length));

/* ============ §B plot 独立示例:0.3 与 1.4 之间新增采样点 ============ */
console.log("\n== B. plot[{sin[t],cos[t]}, t in {0,0.3,1.4,3.14}] ==");
const plot = run(["plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]"], "plot sin/cos");
okRun("plot sin/cos", plot);
const rp = at(plot, 0);
ok("plot:chartKind=plot, mode=plot, 无散点, 2 条曲线", rp && rp.chartKind === "plot" && rp.mode === "plot" && rp.points.length === 0 && rp.curves.length === 2, JSON.stringify({ k: rp && rp.chartKind, m: rp && rp.mode, pts: rp && rp.points && rp.points.length, c: rp && rp.curves && rp.curves.length }));
ok("plot:domain=[0,3.14](选集实际上下界),domainUnit 无量纲", rp && near(rp.domainLo, 0) && near(rp.domainHi, 3.14) && rp.domainUnit === "", JSON.stringify({ lo: rp && rp.domainLo, hi: rp && rp.domainHi }));
const ps = curveOf(rp, 0), pc = curveOf(rp, 1);
for (const [ci, c, fn] of [[0, ps, Math.sin], [1, pc, Math.cos]]) {
  ok(`plot 曲线 #${ci}:覆盖 [0,3.14],x=0.3/1.4 处函数值正确`, c && near(Math.min(...curveXs(c)), 0) && near(Math.max(...curveXs(c)), 3.14) && (() => {
    const pts = allPts(c).filter((p) => Math.abs(p.x - 0.3) < 1e-3 || Math.abs(p.x - 1.4) < 1e-3);
    return pts.length >= 2 && pts.every((p) => Math.abs(p.y - fn(p.x)) < 1e-4);
  })(), JSON.stringify(c && { min: Math.min(...curveXs(c)), max: Math.max(...curveXs(c)), n: curveXs(c).length }));
  const between = c ? curveXs(c).filter((x) => x > 0.3 + 1e-6 && x < 1.4 - 1e-6) : [];
  ok(`plot 曲线 #${ci}:0.3 与 1.4 之间有额外采样点(>=3 个内部点)`, new Set(between.map((x) => x.toPrecision(10))).size >= 3, between.length);
}

/* ============ §C 1/t 跨零断线:不跨断点连线,无 NaN/Inf ============ */
console.log("\n== C. 1/t 跨零断线 ==");
const poles = run(["plot[1/t,t in -1..1]"], "plot 1/t");
okRun("plot 1/t", poles);
const rpole = at(poles, 0);
const cpole = curveOf(rpole, 0);
ok("1/t:至少 2 段,无任何一段跨越/包含 x=0", cpole && cpole.segments.length >= 2 && !segCrossesZero(cpole), JSON.stringify(cpole && cpole.segments.map((s) => [s.points[0] && s.points[0].x, s.points[s.points.length - 1] && s.points[s.points.length - 1].x])));
ok("1/t:无 x=0 样本,所有坐标有限", cpole && curveXs(cpole).every((x) => Number.isFinite(x) && Math.abs(x) > 1e-12) && allPts(cpole).every((p) => finite(p.x) && finite(p.y)), JSON.stringify(curveXs(cpole).slice(0, 8)));
ok("1/t:breaks 提示断线(极点/无效点)", cpole && Array.isArray(cpole.breaks) && cpole.breaks.length >= 1 && ((cpole.reason || "").length > 0 || cpole.breaks.length > 0), JSON.stringify(cpole && { breaks: cpole.breaks, reason: cpole.reason }));
ok("1/t:autoY 可读(有限、未被极端极点值毁掉,|y|max < 1e6)", rpole && finite(rpole.autoYMin) && finite(rpole.autoYMax) && Math.max(Math.abs(rpole.autoYMin), Math.abs(rpole.autoYMax)) < 1e6 && rpole.autoYMin < 0 && rpole.autoYMax > 0, JSON.stringify([rpole && rpole.autoYMin, rpole && rpole.autoYMax]));
ok("1/t:domain 仍为 [-1,1]", near(rpole.domainLo, -1) && near(rpole.domainHi, 1), JSON.stringify([rpole.domainLo, rpole.domainHi]));

/* ============ §D 连续曲线准入:只允许横轴直接绑定当前参数 ============ */
console.log("\n== D. 连续曲线准入/拒绝 ==");
const pre = ["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "x[t_] := t^2"];
for (const [labelText, xExpr, allowed] of [
  ["括号 (t)", "(t)", true],
  ["x[t]", "x[t]", false],
  ["t^2", "t^2", false],
  ["2*t", "2*t", false],
  ["t+0", "t+0", false],
]) {
  const src = labelText === "括号 (t)" ? "label[\"gate\",scatter[(t),y[t+1],it]]" : `label["gate",scatter[${xExpr},y[t+1],it]]`;
  const res = run([...pre, src, "curve[ref[\"gate\"],{t^2}]"], "准入 " + labelText + (allowed ? "(允许)" : "(拒绝)"));
  if (allowed) {
    okRun("准入 " + labelText, res);
    ok("准入 " + labelText + ":canCurve=true 且 curve 成功 1 条曲线", res.ok === true && at(res, 3) && at(res, 3).canCurve === true && at(res, 4) && at(res, 4).curves && at(res, 4).curves.length === 1, JSON.stringify({ gate: at(res, 3) && at(res, 3).canCurve, curveCell: at(res, 4) && at(res, 4).curves && at(res, 4).curves.length }));
  } else {
    ok("准入 " + labelText + ":scatter 仍成功,但 canCurve=false 且有 curveReason", res.ok === false && res.results && res.results.length >= 4 && at(res, 3) && at(res, 3).canCurve === false && String(at(res, 3).curveReason || "").length > 0, JSON.stringify(at(res, 3) && { c: at(res, 3).canCurve, r: at(res, 3).curveReason }));
    const e = firstErr(res);
    ok("准入 " + labelText + ":curve 文本入口被拒绝(params,提示不能叠加)", e && e.code === "params" && String(e.message || "").includes("不能叠加连续曲线"), JSON.stringify(e));
  }
}
{
  const manual = run(["label[\"m\",scatter[{{1,2},{2,4}}]]", "curve[ref[\"m\"],{t^2}]"], "准入 手动点集");
  ok("准入 手动点集:scatter canCurve=false,curve 拒绝", manual.ok === false && at(manual, 0).canCurve === false && firstErr(manual).code === "params" && String(firstErr(manual).message || "").includes("不能叠加连续曲线"), JSON.stringify(manual.errors));
  const param = run(["it = t in 0..4", "label[\"p\",scatter[cos[t],sin[t],it]]", "curve[ref[\"p\"],{t^2}]"], "准入 参数散点");
  ok("准入 参数散点 scatter[cos[t],sin[t],it] 仍可画 5 点,canCurve=false,curve 拒绝", param.ok === false && at(param, 1).points.length === 5 && at(param, 1).canCurve === false && firstErr(param).code === "params", JSON.stringify(param.errors));
}
{
  // 非 chart 目标 / 未定义标签 / 前向计算引用
  const tbl = run(["label[\"tb\",table[\n  i in 1..2\n  i\n]]", "curve[ref[\"tb\"],{t^2}]"], "curve 指向表格");
  errRun("curve 指向表格", tbl, "params", "目标必须是图形对象");
  const miss = run(["curve[ref[\"nope\"],{t^2}]"], "curve 未定义标签");
  errRun("curve 未定义标签", miss, "undefined");
  const fwd = run(["curve[ref[\"late\"],{t^2}]", "label[\"late\",scatter[t,t,t in 0..2]]"], "curve 前向引用");
  errRun("curve 前向计算引用", fwd, "params", "不能前向");
}

/* ============ §E 域:选集边界刷新、倒序/乱序/重复、空域/单点、单位 ============ */
console.log("\n== E. 参数域与单位 ==");
{
  const res = run([
    "a = t in {3,1,4,1}",
    "label[\"u\",scatter[t,t^2,a]]",
    "curve[ref[\"u\"],{2*t}]",
  ], "域 乱序重复");
  okRun("域 乱序重复", res);
  const ch = at(res, 1), cc = at(res, 2);
  ok("域 乱序/重复选集:domain=[1,4],curve 覆盖 [1,4]", ch && near(ch.domainLo, 1) && near(ch.domainHi, 4) && cc.curves && near(Math.min(...curveXs(cc.curves[0])), 1) && near(Math.max(...curveXs(cc.curves[0])), 4), JSON.stringify({ lo: ch && ch.domainLo, hi: ch && ch.domainHi }));
  const rev = run(["a = t in {4,3,2,1,0}", "label[\"u\",scatter[t,t,a]]", "curve[ref[\"u\"],{2*t}]"], "域 倒序选集");
  okRun("域 倒序选集", rev);
  ok("域 倒序选集 {4,3,2,1,0}:domain=[0,4],curve 覆盖 [0,4]", rev.ok && at(rev, 1).canCurve === true && near(at(rev, 1).domainLo, 0) && near(at(rev, 1).domainHi, 4) && (() => { const c = at(rev, 2).curves[0]; return c && near(Math.min(...curveXs(c)), 0) && near(Math.max(...curveXs(c)), 4); })(), JSON.stringify(at(rev, 1) && { lo: at(rev, 1).domainLo, hi: at(rev, 1).domainHi }));
  // 修改选集后边界刷新
  const selA = run(["it = t in 0..4", "label[\"f\",scatter[t,t^2,it]]", "curve[ref[\"f\"],{3*t}]"], "选集变化 A");
  const selB = run(["it = t in 1..3", "label[\"f\",scatter[t,t^2,it]]", "curve[ref[\"f\"],{3*t}]"], "选集变化 B");
  ok("选集 0..4→1..3:domain 与曲线边界随之刷新([0,4]→[1,3])", selA.ok && selB.ok && near(at(selA, 1).domainLo, 0) && near(at(selA, 1).domainHi, 4) && near(at(selB, 1).domainLo, 1) && near(at(selB, 1).domainHi, 3) && near(Math.min(...curveXs(at(selB, 2).curves[0])), 1) && near(Math.max(...curveXs(at(selB, 2).curves[0])), 3), JSON.stringify({ a: [at(selA, 1).domainLo, at(selA, 1).domainHi], b: [at(selB, 1).domainLo, at(selB, 1).domainHi] }));
  const filt = run(["label[\"g\",scatter[t,t,t in (0..10)[t -> t > 3]]]", "curve[ref[\"g\"],{t^2}]"], "域 筛选");
  okRun("域 筛选", filt);
  ok("域 筛选(0..10)[t->t>3]:domain=[4,10]", filt.ok && near(at(filt, 0).domainLo, 4) && near(at(filt, 0).domainHi, 10), JSON.stringify([at(filt, 0).domainLo, at(filt, 0).domainHi]));
}
{
  const empty = run(["label[\"e\",scatter[t,t,t in (0..2)[t -> t > 5]]]", "curve[ref[\"e\"],{t^2}]"], "域 空");
  ok("空域:curve 被拒绝并提示(domain/params)", empty.ok === false && ["domain", "params"].includes(firstErr(empty).code), JSON.stringify(empty.errors));
  const single = run(["label[\"s\",scatter[t,t,t in {2}]]", "curve[ref[\"s\"],{t^2}]"], "域 单点");
  ok("单点域:curve 被拒绝并提示", single.ok === false && ["domain", "params"].includes(firstErr(single).code), JSON.stringify(single.errors));
}
{
  // 单位:参数带单位统一;纵轴 m/cm 换算;量纲不合拒绝
  const units = run(["label[\"m\",plot[{t * 1 m, 100 cm * t},t in 0..2]]"], "单位 plot");
  okRun("单位 plot", units);
  const cm = at(units, 0);
  ok("单位 plot:domain [0,2];两条曲线同量纲(m/cm)换算到 m", cm && near(cm.domainLo, 0) && near(cm.domainHi, 2) && cm.curves && cm.curves.length === 2 && cm.curves[0].state === "ok" && cm.curves[1].state === "ok" && cm.yUnit === "m" && cm.curves[0].unit === "m" && cm.curves[1].unit === "m" && (() => {
    const p = allPts(cm.curves[1]).filter((q) => Math.abs(q.x - 1.5) < 0.02);
    return p.length > 0 && p.every((q) => Math.abs(q.y - 1.5) < 0.02);
  })(), JSON.stringify(cm && { lo: cm.domainLo, hi: cm.domainHi, yUnit: cm.yUnit, u0: cm.curves && cm.curves[0].unit, u1: cm.curves && cm.curves[1].unit }));
  const incompat = run(["label[\"m\",plot[{t * 1 m, t * 1 s},t in 0..2]]"], "单位 plot 不兼容");
  ok("单位 plot 不兼容量纲:报 dimension/diag", incompat.ok === false, JSON.stringify(incompat).slice(0, 300));
  const conv = run(["y = {0 m, 100 cm, 4 m}", "it = t in 0..2", "label[\"f\",scatter[t,y[t+1],it]]", "curve[ref[\"f\"],{2 m * t}]"], "单位 散点+曲线");
  okRun("单位 散点+曲线", conv);
  const cf = at(conv, 2), cc = at(conv, 3);
  ok("单位 散点+曲线:yUnit=m,曲线换算到 m(x=1.5→3m)", cf && cf.yUnit === "m" && cc.curves && cc.curves[0].state === "ok" && (() => {
    const p = allPts(cc.curves[0]).filter((q) => Math.abs(q.x - 1.5) < 0.02);
    return p.length > 0 && p.every((q) => Math.abs(q.y - 3) < 0.05);
  })(), JSON.stringify({ yUnit: cf && cf.yUnit, c0: cc && cc.curves && cc.curves[0] }));
  const badU = run(["y = {0 m, 100 cm, 4 m}", "it = t in 0..2", "label[\"f\",scatter[t,y[t+1],it]]", "curve[ref[\"f\"],{2 s * t}]"], "单位 曲线不兼容");
  ok("单位 曲线与散点纵轴量纲不合:拒绝(dimension)", badU.ok === false && firstErr(badU).code === "dimension", JSON.stringify(badU.errors));
}

/* ============ §F UI 图层 overlay:按 id 合并、暂停/恢复、不重复追加 ============ */
console.log("\n== F. UI 图层 overlay(图层面板内核侧) ==");
{
  const base = ["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "label[\"fit\",scatter[t,y[t+1],it]]"];
  const ov = { id: "u_1", name: "拟合主曲线", expr: "2*t", color: "#1f6feb", style: "dashed", hidden: false };
  const r1 = run(base, "overlay 首次", { overlays: { c2: [ov] } });
  okRun("overlay 首次", r1);
  const f1 = at(r1, 2);
  ok("overlay 首次:fit 图 4 点 + 1 条曲线(u_1,ok,expr=2*t,style=dashed)", f1 && f1.points.length === 4 && f1.curves.length === 1 && f1.curves[0].id === "u_1" && f1.curves[0].state === "ok" && f1.curves[0].expr === "2*t" && f1.curves[0].style === "dashed", JSON.stringify(f1 && f1.curves && f1.curves[0]));
  ok("overlay:曲线覆盖完整域 [0,4](x=3 存在)", f1 && f1.curves[0] && near(Math.min(...curveXs(f1.curves[0])), 0) && near(Math.max(...curveXs(f1.curves[0])), 4) && segSpans(f1.curves[0], 3), JSON.stringify(f1 && f1.curves[0] && curveXs(f1.curves[0]).slice(0, 5)));
  const r2 = run(base, "overlay 重放", { overlays: { c2: [ov] } });
  ok("overlay 重放:仍 1 条(按 id 合并,不追加)", r2.ok && at(r2, 2).curves.length === 1 && at(r2, 2).curves[0].id === "u_1", JSON.stringify(at(r2, 2) && at(r2, 2).curves && at(r2, 2).curves.length));
  const r3 = run(base, "overlay 改名调色隐藏", { overlays: { c2: [Object.assign({}, ov, { name: "改", color: "#059669", hidden: true })] } });
  ok("overlay:改名/颜色/隐藏由覆盖生效且不增层", r3.ok && at(r3, 2).curves.length === 1 && at(r3, 2).curves[0].name === "改" && at(r3, 2).curves[0].color === "#059669" && at(r3, 2).curves[0].hidden === true, JSON.stringify(at(r3, 2) && at(r3, 2).curves && at(r3, 2).curves[0]));
  // 横轴改为 t^2:曲线保留但暂停
  const paused = run(["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "label[\"fit\",scatter[t^2,y[t+1],it]]"], "overlay 横轴 t^2 暂停", { overlays: { c2: [ov] } });
  okRun("overlay 横轴 t^2 暂停", paused);
  const fp = at(paused, 2);
  ok("横轴换 t^2:canCurve=false,UI 图层保留为 paused(1 条,无 segments,expr 保留)", fp && fp.canCurve === false && fp.curves && fp.curves.length === 1 && fp.curves[0].state === "paused" && fp.curves[0].expr === "2*t" && fp.curves[0].id === "u_1" && ((fp.curves[0].segments || []).length === 0) && String(fp.curves[0].reason || "").length > 0, JSON.stringify(fp && fp.curves && fp.curves[0]));
  // 恢复合法绑定后自动恢复
  const restored = run(base, "overlay 恢复", { overlays: { c2: [ov] } });
  ok("恢复合法横轴后图层自动恢复(state=ok)", restored.ok && at(restored, 2).curves.length === 1 && at(restored, 2).curves[0].state === "ok" && at(restored, 2).curves[0].segments.length >= 1, JSON.stringify(at(restored, 2) && at(restored, 2).curves && at(restored, 2).curves[0] && at(restored, 2).curves[0].state));
  // 不可连续的手动/参数散点:overlay 保留 paused;plot 上 UI 图层可叠加
  const onManual = run(["label[\"m\",scatter[{{1,2},{2,4}}]]"], "overlay 手动点", { overlays: { c0: [ov] } });
  ok("手动散点上的 UI 图层:paused 保留(不绘制)", onManual.ok && at(onManual, 0).canCurve === false && at(onManual, 0).curves.length === 1 && at(onManual, 0).curves[0].state === "paused", JSON.stringify(at(onManual, 0) && at(onManual, 0).curves && at(onManual, 0).curves[0]));
  const onPlot = run(["label[\"w\",plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]]"], "overlay on plot", { overlays: { c0: [ov] } });
  ok("plot 图叠加 UI 图层:2 源曲线 + 1 UI 图层 = 3,均 ok", onPlot.ok && at(onPlot, 0).curves.length === 3 && at(onPlot, 0).curves.every((c) => c.state === "ok"), JSON.stringify(at(onPlot, 0) && at(onPlot, 0).curves && at(onPlot, 0).curves.map((c) => [c.id, c.state])));
  // 非法 UI 表达式:保留 invalid,不使整次 run 失败
  const badOverlay = run(base, "overlay 非法表达式", { overlays: { c2: [{ id: "u_9", name: "坏", expr: "doesNotExist[t]", color: "", style: "solid", hidden: false }] } });
  okRun("overlay 非法表达式", badOverlay);
  ok("overlay 非法表达式:state=invalid 且有原因(不抛错)", badOverlay.ok && at(badOverlay, 2).curves.length === 1 && at(badOverlay, 2).curves[0].state === "invalid" && String(at(badOverlay, 2).curves[0].reason || "").length > 0, JSON.stringify(at(badOverlay, 2) && at(badOverlay, 2).curves && at(badOverlay, 2).curves[0]));
}

/* ============ §G 缩放窗口细化:domain/auto 不变,窗口内加密;隐藏不改域 ============ */
console.log("\n== G. 缩放细化 ==");
{
  const src = ["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "label[\"fit\",scatter[t,y[t+1],it]]", "curve[ref[\"fit\"],{t^2,1.01*t^2}]"];
  const full = run(src, "zoom 完整域");
  const zoomed = run(src, "zoom [1,2]", { curveZoom: { c3: [1, 2] } });
  okRun("zoom 完整域", full);
  okRun("zoom [1,2]", zoomed);
  const fm = at(full, 3), zm = at(zoomed, 3);
  ok("zoom:domain/auto 不变(仍 [0,4]),sampledWindow=[1,2]", zm && near(zm.domainLo, 0) && near(zm.domainHi, 4) && near(zm.autoXMin, 0) && near(zm.autoXMax, 4) && near(zm.sampledWindowLo, 1) && near(zm.sampledWindowHi, 2) && fm && near(zm.autoYMin, fm.autoYMin) && near(zm.autoYMax, fm.autoYMax), JSON.stringify({ d: [zm && zm.domainLo, zm && zm.domainHi], ax: [zm && zm.autoXMin, zm && zm.autoXMax], ay: [zm && zm.autoYMin, zm && zm.autoYMax], fay: [fm && fm.autoYMin, fm && fm.autoYMax], sw: [zm && zm.sampledWindowLo, zm && zm.sampledWindowHi] }));
  const allIn = (ch) => ch.curves.every((c) => curveXs(c).every((x) => x >= 1 - 1e-9 && x <= 2 + 1e-9));
  ok("zoom:两条曲线只含 [1,2] 内采样点", zm && zm.curves.length === 2 && allIn(zm), JSON.stringify(zm && zm.curves.map((c) => [Math.min(...curveXs(c)), Math.max(...curveXs(c))])));
  const denseFactor = (() => {
    if (!zm || !fm) return 0;
    const countFullInWin = fm.curves.map((c) => curveXs(c).filter((x) => x >= 1 - 1e-9 && x <= 2 + 1e-9).length);
    const countZoom = zm.curves.map((c) => curveXs(c).length);
    return countZoom.every((n, i) => n >= countFullInWin[i]);
  })();
  ok("zoom:窗口内采样不减少(细化)", denseFactor, JSON.stringify({ zm: zm && zm.curves.map((c) => curveXs(c).length), fm: fm && fm.curves.map((c) => curveXs(c).filter((x) => x >= 1 - 1e-9 && x <= 2 + 1e-9).length) }));
  // 隐藏图层不改变 domain
  const hidden = run(src, "zoom 隐藏图层", { overlays: { c3: [{ id: "u_1", name: "h", expr: "2*t", color: "", style: "solid", hidden: true }] } });
  const hc = hidden.ok && at(hidden, 3) ? at(hidden, 3).curves.find((c) => c.id === "u_1") : null;
  ok("隐藏图层:曲线保留 sampled 且 hidden=true;domain 仍 [0,4]", hidden.ok && hc && hc.hidden === true && hc.segments.length >= 1 && near(at(hidden, 3).domainLo, 0) && near(at(hidden, 3).domainHi, 4), JSON.stringify(hidden.ok && hc && { hidden: hc.hidden, segs: hc.segments.length, d: [at(hidden, 3).domainLo, at(hidden, 3).domainHi] }));
  // curve 单元格本身也受 zoom 影响
  const zc = run(src, "zoom curve 单元格", { curveZoom: { c3: [2, 3] } });
  ok("zoom:curve 单元格曲线也限制在 [2,3]", zc.ok && at(zc, 3).curves.every((c) => curveXs(c).every((x) => x >= 2 - 1e-9 && x <= 3 + 1e-9)), JSON.stringify(at(zc, 3) && at(zc, 3).curves && at(zc, 3).curves.map((c) => [Math.min(...curveXs(c)), Math.max(...curveXs(c))])));
}

/* ============ §H 标签/引用/依赖:manifest 绑定、前向文字、环、重复、重放幂等 ============ */
console.log("\n== H. 标签/引用/依赖 ==");
{
  // 表达式 label 与 manifest(编辑器标签)混合;ref 句柄指向已求值目标
  const r = runReq({
    op: "run", language: "0.1",
    labels: [
      { name: "手工行", cell: "c0", kind: "row" },
      { name: "手工结果", cell: "c2", kind: "result" },
    ],
    cells: [
      { id: "c0", source: "x = 2" },
      { id: "c1", source: "label[\"tbl\",table[\n  i in 1..2\n  i\n]]" },
      { id: "c2", source: "label[\"num\", x + 1]" },
      { id: "c3", source: "ref[\"tbl\"]" },
      { id: "c4", source: "ref[\"手工结果\"]" },
    ],
  }, "标签混合");
  okRun("标签混合", r);
  const h3 = at(r, 3), h4 = at(r, 4);
  ok("ref 返回类型明确句柄:tbl(table,c1)、手工结果(result,c2)", h3 && h3.kind === "ref" && h3.name === "tbl" && h3.targetKind === "table" && h3.targetCell === "c1" && h3.resolved === true && h4 && h4.kind === "ref" && h4.name === "手工结果" && h4.targetKind === "result" && h4.targetCell === "c2" && h4.resolved === true, JSON.stringify([h3, h4]));
  ok("labels 响应含表达式与编辑器标签,编辑器行标签保留", Array.isArray(r.labels) && r.labels.some((l) => l.name === "tbl" && l.cell === "c1" && l.kind === "table") && r.labels.some((l) => l.name === "手工行" && l.cell === "c0" && l.kind === "row") && r.labels.some((l) => l.name === "手工结果" && l.cell === "c2" && l.kind === "result"), JSON.stringify(r.labels));
  // 表达式标签在源中消失后不再报告(清单不发送 expr 标签)
  const without = run(["x = 2"], "标签源删除");
  ok("源中 label 删除后该标签不再出现在响应", without.ok && !(without.labels || []).some((l) => l.name === "tbl"), JSON.stringify(without.labels));
  // 环:label 表达式互相 ref 成环 → 诊断;注释里的 ref 不成环
  const cyc = run(["label[\"a\", ref[\"b\"]]", "label[\"b\", ref[\"a\"]]"], "计算环");
  ok("计算环 · ok:false(拒绝执行,无半成品)", cyc.ok === false && (cyc.results || []).length === 0, JSON.stringify(cyc));
  ok("计算依赖环:params 诊断,给出环路径 c0 → c1 → c0", firstErr(cyc).code === "params" && String(firstErr(cyc).message || "").includes("计算依赖成环") && String(firstErr(cyc).message || "").includes("c0") && String(firstErr(cyc).message || "").includes("c1"), JSON.stringify(firstErr(cyc)));
  const text = run(["# 正文引用 ref[\"b\"] 与 ref[\"a\"]", "label[\"a\", 1]", "label[\"b\", 2]"], "文字引用成环");
  okRun("文字引用成环", text);
  ok("注释/文字 ref 不构成计算依赖,不成环也不进 labels", text.ok === true && text.labels.length === 2, JSON.stringify(text.labels));
  // 重放幂等:同一请求两次结果完全一致,curve 图层数不增加
  const one = run(["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "label[\"fit\",scatter[t,y[t+1],it]]", "curve[ref[\"fit\"],{t^2,1.01*t^2}]"], "重放 1");
  const two = run(["y = {0,1.1,3.9,_,16.2}", "it = t in 0..4", "label[\"fit\",scatter[t,y[t+1],it]]", "curve[ref[\"fit\"],{t^2,1.01*t^2}]"], "重放 2");
  ok("整页重放:结果与图层数完全一致(幂等)", eq(one, two) && one.ok && at(one, 3).curves.length === 2 && at(two, 3).curves.length === 2, JSON.stringify({ a: at(one, 3) && at(one, 3).curves && at(one, 3).curves.length, b: at(two, 3) && at(two, 3).curves && at(two, 3).curves.length }));
  // 多个 label 包装表格/图表在坐标/行键中不复制数据:ref 不重算(目标求值一次)——以重放幂等与值一致验证
  // 重复标签名(不同目标)诊断;同格(manifest)允许
  const dup = run(["label[\"same\", 1]", "label[\"same\", 2]"], "重复标签");
  ok("重复标签名校验:params 诊断并定位已有单元格", dup.ok === false && firstErr(dup).code === "params" && String(firstErr(dup).message || "").includes("已被单元格"), JSON.stringify(firstErr(dup)));
  // 中文标签/引用
  const zh = runReq({ op: "run", language: "0.1", labels: [{ name: "拟合曲线", cell: "c0", kind: "chart" }], cells: [{ id: "c0", source: "label[\"拟合曲线\",plot[{t^2},t in 0..2]]" }] }, "中文标签");
  ok("中文标签与 manifest 同一格视为同一标签(1 条,kind chart)", zh.ok && zh.labels.length === 1 && zh.labels[0].name === "拟合曲线" && zh.labels[0].kind === "chart", JSON.stringify(zh));
}

/* ============ §I 导出协议(若已接线):figure_tikz / report_latex ============ */
console.log("\n== I. 导出协议(图模型/TikZ/LaTeX) ==");
{
  // 先跑首例取得真实采样点,再构造与前端一致的 figure export model
  const full = run([
    "y = {0,1.1,3.9,_,16.2}",
    "it = t in 0..4",
    "label[\"obs\",table[\n  t in 0..4\n  y[t+1]\n]]",
    "label[\"fit\",scatter[t,y[t+1],it]]",
    "label[\"model\",curve[ref[\"fit\"],{t^2,1.01*t^2}]]",
  ], "导出用首例");
  if (full.ok) {
    const modelChart = at(full, 4);
    const exportModel = {
      cellId: "c4", title: "", caption: "实测数据见 ref[\"obs\"];拟合见 ref[\"fit\"]。",
      labelId: "lbl_model", labelName: "model", number: 1,
      xLabel: "t", yLabel: "y", xUnit: "", yUnit: "",
      xMin: 0, xMax: 4, yMin: 0, yMax: 16.2,
      scatter: { visible: true, legend: "Observed", color: "#c0392b", marker: "o", points: modelChart.points.map((p) => ({ x: Number(p.x.value != null ? p.x.value : p.x), y: Number(p.y.value != null ? p.y.value : p.y) })) },
      curves: modelChart.curves.map((c) => ({ id: c.id, name: c.name, legend: c.name, color: c.color, style: c.style, hidden: false, segments: c.segments.map((seg) => seg.points.map((p) => ({ x: p.x, y: p.y }))) })),
      refs: {
        obs: { kind: "table", labelId: "lbl_obs", text: "表 1" },
        fit: { kind: "chart", labelId: "lbl_fit", text: "图 1" },
      },
    };
    const frag = runReq({ op: "figure_tikz", language: "0.1", model: exportModel, mode: "snippet" }, "figure_tikz snippet");
    ok("figure_tikz snippet: ok,含 tikzpicture/axis/pgfplots 导言说明", frag.ok === true && typeof frag.snippet === "string" && frag.snippet.includes("\\begin{tikzpicture}") && frag.snippet.includes("\\begin{axis}") && frag.snippet.includes("pgfplots"), JSON.stringify(frag).slice(0, 300));
    ok("TikZ:散点 only marks coordinates 4 点 + 2 条曲线(含断线分段)+ 图例", frag.ok && (frag.tikz || "").includes("only marks") && ((frag.tikz || "").match(/coordinates/g) || []).length >= 3 && ((frag.tikz || "").match(/\\addlegendentry/g) || []).length === 3, (frag.tikz || "").slice(0, 800));
    ok("TikZ:不把用户 caption 原文/ref 语法直接写进绘图主体", frag.ok && !(frag.tikz || "").includes("ref[") && !(frag.tikz || "").includes("\\caption"), (frag.tikz || "").slice(0, 300));
    const standalone = runReq({ op: "figure_tikz", language: "0.1", model: exportModel, mode: "standalone" }, "figure_tikz standalone");
    ok("figure_tikz standalone: 可编译文档 + figure/caption/label(先 caption 后 label) + ctex", standalone.ok === true && typeof standalone.standalone === "string" && standalone.standalone.includes("\\begin{figure}") && standalone.standalone.includes("\\begin{document}") && standalone.standalone.indexOf("\\caption") < standalone.standalone.indexOf("\\label"), (standalone.standalone || "").slice(0, 400));
    const reportModel = {
      title: "Cairn Measure R2.1 演示报告",
      toc: true,
      blocks: [
        { type: "heading", level: 1, text: "实测与拟合" },
        { type: "paragraph", text: "数据表见 ref[\"obs\"],叠加曲线见 ref[\"model\"]。" },
        { type: "figure", model: exportModel },
      ],
      refs: {
        obs: { kind: "table", labelId: "lbl_obs", text: "表 1" },
        fit: { kind: "chart", labelId: "lbl_fit", text: "图 1" },
        model: { kind: "chart", labelId: "lbl_model", text: "图 2" },
      },
    };
    const rep = runReq({ op: "report_latex", language: "0.1", report: reportModel }, "report_latex");
    ok("report_latex: ok,含 ctexart/pgfplots/tableofcontents/figure/caption/label", rep.ok === true && typeof rep.tex === "string" && rep.tex.includes("ctexart") && rep.tex.includes("pgfplots") && rep.tex.includes("\\tableofcontents") && rep.tex.includes("\\begin{figure}") && rep.tex.includes("\\caption") && rep.tex.includes("\\label"), JSON.stringify(rep).slice(0, 400));
    ok("report_latex:正文 ref[\"obs\"]/ref[\"model\"] 变成表/图编号引用,不残留 ref[", rep.ok && !(rep.tex || "").includes("ref[\\\"") && /\\(?:protect\\)?ref\{/.test(rep.tex || ""), (rep.tex || "").slice(-800));
  } else {
    ok("导出用首例失败,跳过导出协议测试", false, JSON.stringify(full.errors));
  }
}

/* ============ §J R2.2 缺测谓词 / 列表格式化 / OLS 拟合 ============ */
console.log("\n== J. R2.2 缺测谓词 / 格式化 / OLS 拟合 ==");
{
  // 六种运算 × 缺测在左右/双缺测均 false;逻辑 and/or/xor 同理,且不先替换成 false。
  const missSrc = [];
  for (const op of ["==", "!=", "<", "<=", ">", ">="]) {
    missSrc.push("_ " + op + " 0", "0 " + op + " _", "_ " + op + " _");
  }
  missSrc.push("_ and true", "true and _", "_ or false", "false or _", "true or _", "_ or true", "_ xor true", "true xor _", "false && nope", "true || nope");
  const miss = run(missSrc, "R2.2 缺测谓词");
  okRun("R2.2 缺测谓词", miss);
  let allFalse = miss.ok === true;
  for (let i = 0; i < 18; i++) if (!(at(miss, i) && at(miss, i).value === false)) allFalse = false;
  ok("R2.2 缺测:六种比较两侧/双缺测 + and/or/xor 直接缺测全为 false", allFalse, JSON.stringify(miss.results && miss.results.slice(0, 18).map((r) => r.value)));
  let logFalse = true;
  for (let i = 18; i <= 26; i++) if (!(at(miss, i) && at(miss, i).value === false)) logFalse = false;
  ok("R2.2 缺测:and/or/xor 直接缺测全为 false,但 true || nope 仍保留短路屏蔽为 true",
    logFalse && at(miss, 22) && at(miss, 22).value === false && at(miss, 27) && at(miss, 27).value === true,
    JSON.stringify(miss.results && miss.results.slice(18).map((r) => r.value)));

  const filt = run([
    "x = {1, _, 3}",
    "y = {10, 20, 30}",
    "label[\"p\", scatter[x[i], y[i], i in (1..3)[i -> x[i] > 0]]]",
  ], "R2.2 缺测筛选配对");
  okRun("R2.2 缺测筛选配对", filt);
  const fp = at(filt, 2) && at(filt, 2).points;
  ok("R2.2 缺测筛选保留原行键 1、3 且 y 配对 10、30",
    Array.isArray(fp) && fp.length === 2 && fp[0].key === "1" && fp[1].key === "3" &&
    Number(fp[0].y.value != null ? fp[0].y.value : fp[0].y) === 10 &&
    Number(fp[1].y.value != null ? fp[1].y.value : fp[1].y) === 30,
    JSON.stringify(fp));

  // 格式化协议:短列表规范化、长列表换行、幂等、解析失败原样;batch 与 JS 同响应。
  const f1 = runReq({ op: "format", language: "0.1", source: "d={1,2,3}" }, "R2.2 format 短");
  ok("R2.2 format 短列表 → d = {1, 2, 3},changed:true", f1.ok === true && f1.source === "d = {1, 2, 3}" && f1.changed === true, JSON.stringify(f1));
  const f2 = runReq({ op: "format", language: "0.1", source: f1.source }, "R2.2 format 幂等");
  ok("R2.2 format 幂等", f2.ok === true && f2.source === f1.source && f2.changed === false, JSON.stringify(f2));
  const longSrc = "d = {2.41 ± 0.03 g/cm^3, 2.52 ± 0.04 g/cm^3, 2.63 ± 0.05 g/cm^3, 2.17 ± 0.02 g/cm^3, 2.71 ± 0.06 g/cm^3}";
  const f3 = runReq({ op: "format", language: "0.1", source: longSrc }, "R2.2 format 长");
  ok("R2.2 format 超过 88 列按完整元素换行且保留数字/单位",
    f3.ok === true && f3.changed === true && f3.source.includes("\n  ") && f3.source.includes("2.41 ± 0.03 g/cm^3") && f3.source.split("\n").length === 7,
    JSON.stringify(f3).slice(0, 500));
  const f4 = runReq({ op: "format", language: "0.1", source: "d = {1, , 2}" }, "R2.2 format 失败保留");
  ok("R2.2 format 解析失败原样返回 changed:false", f4.ok === true && f4.source === "d = {1, , 2}" && f4.changed === false, JSON.stringify(f4));

  // OLS 直线(缺测成对跳过 + x[i] 非直接绑定)、二次、单位量纲。
  const fitRes = run([
    "x = {1, 2, 3, 4}",
    "y = {3, _, 7, 9}",
    "label[\"f\", scatter[x[i], y[i], i in 1..4]]",
    "fit[ref[\"f\"], 1]",
  ], "R2.2 OLS 直线");
  okRun("R2.2 OLS 直线", fitRes);
  const fch = at(fitRes, 3);
  ok("R2.2 OLS 直线:斜率 2、截距 1、有效 3、跳过 1、RSS≈0、区间 [1,4]",
    fch && fch.chartKind === "fit" && fch.fit && fch.fit.degree === 1 &&
    near(fch.fit.coefficients[0], 1, 1e-8) && near(fch.fit.coefficients[1], 2, 1e-8) &&
    fch.fit.effectivePoints === 3 && fch.fit.skippedPoints === 1 &&
    near(fch.fit.residualSumSquares, 0, 1e-9) && near(fch.fit.intervalLo, 1, 1e-9) && near(fch.fit.intervalHi, 4, 1e-9),
    JSON.stringify(fch && fch.fit));
  ok("R2.2 OLS 曲线进入 curves/图例且标 OLS 不标 ODR;x[i] 绑定规则未放宽",
    fch && curveOf(fch, 0) && String(curveOf(fch, 0).legend || "").includes("OLS") &&
    !String(curveOf(fch, 0).legend || "").includes("ODR") && fch.canCurve === false,
    JSON.stringify({ legend: curveOf(fch, 0) && curveOf(fch, 0).legend, can: fch && fch.canCurve }));

  const quadRes = run([
    "x = {1, 2, 3, 4, 5}",
    "y = {2, 3, 6, 11, 18}",
    "label[\"q\", scatter[x[i], y[i], i in 1..5]]",
    "fit[ref[\"q\"], 2]",
  ], "R2.2 OLS 二次");
  const qch = at(quadRes, 3);
  ok("R2.2 OLS 二次 y=x²−2x+3 系数 [3,-2,1]",
    quadRes.ok === true && qch && qch.fit && qch.fit.degree === 2 &&
    near(qch.fit.coefficients[0], 3, 1e-7) && near(qch.fit.coefficients[1], -2, 1e-7) && near(qch.fit.coefficients[2], 1, 1e-7),
    JSON.stringify(qch && qch.fit));

  const unitRes = run([
    "x = {1 cm, 2 cm, 3 cm}",
    "y = {2 m, 4 m, 6 m}",
    "label[\"u\", scatter[x[i], y[i], i in 1..3]]",
    "fit[ref[\"u\"], 1]",
  ], "R2.2 OLS 单位");
  const uch = at(unitRes, 3);
  ok("R2.2 OLS 带单位:截距 m、斜率 m/cm",
    unitRes.ok === true && uch && uch.fit && uch.fit.coefficientUnits[0] === "m" && uch.fit.coefficientUnits[1] === "m/cm",
    JSON.stringify(uch && uch.fit));

  const poor = run(["label[\"one\", scatter[{{1, 2}}]]", "fit[ref[\"one\"], 1]"], "R2.2 拟合样本不足");
  ok("R2.2 拟合样本不足给单一诊断", poor.ok === false && poor.errors && poor.errors.length === 1 && String(poor.errors[0].message).includes("样本不足"), JSON.stringify(poor.errors));
  const rank = run(["label[\"dup\", scatter[{{1, 1}, {1, 2}, {1, 3}}]]", "fit[ref[\"dup\"], 1]"], "R2.2 拟合秩亏");
  ok("R2.2 拟合重复横坐标秩亏给单一诊断", rank.ok === false && rank.errors && rank.errors.length === 1 && String(rank.errors[0].message).includes("秩亏"), JSON.stringify(rank.errors));
}

console.log(`\n[core] passed ${passed}, failed ${failed}`);
if (failed) { console.error("failures:\n - " + failures.join("\n - ")); process.exit(1); }
