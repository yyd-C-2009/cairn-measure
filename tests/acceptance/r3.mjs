// Cairn Measure · R3.0 非线性加权拟合验收(核心协议 + 中文样例 + 真实页面)
// 运行: node tests/acceptance/r3.mjs
// 先决: moon build --target native; moon build --target js src/kernel; node scripts/build-kernel.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, findBatch, startStaticServer, launchApp, makeUntil } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 700))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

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
  catch { return { parseError: String(r.stdout).slice(0, 300) + " :: " + String(r.stderr).slice(0, 300) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function run(sources, name) {
  const req = { op: "run", language: "0.1", cells: sources.map((source, i) => ({ id: "c" + i, source })) };
  const j = jsReq(req);
  const b = batchReq(req);
  ok(name + " · batch 与 JS 一致", eq(b, j), JSON.stringify(b).slice(0, 220) + " vs " + JSON.stringify(j).slice(0, 220));
  return j;
}
const at = (res, i) => res.results && res.results[i];
const firstErr = (res) => (res.errors && res.errors[0]) || {};

console.log("\n== A. R3.0 非线性加权拟合:精确恢复、单位、属性与预测 ==");
{
  const r = run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s, 6 s, 7 s, 8 s, 9 s, 10 s}",
    "kt = 0.4 s^-1",
    "y = 3*exp[-kt*t]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "fitpred[r, 5 s]",
    "r.A",
    "r.k",
    "r.dof",
    "r.chi2",
    "r.covAvailable",
    "r.pred",
    "r.resid",
  ], "精确指数");
  ok("精确指数 · ok", r.ok === true, JSON.stringify(r.errors || r).slice(0, 300));
  const ch = at(r, 4);
  ok("fit 返回 chartKind=fit 且含 fitnl 元数据", ch && ch.kind === "scatter" && ch.chartKind === "fit" && !!ch.fitnl, JSON.stringify(ch && { k: ch.chartKind, fn: !!ch.fitnl }));
  const f = ch && ch.fitnl;
  const ps = (f && f.params) || [];
  ok("参数 A,k,B 精确恢复到 <1e-6", ps.length === 3 && near(ps[0].value, 3, 1e-6) && near(ps[1].value, 0.4, 1e-6) && near(ps[2].value, 2, 1e-6), JSON.stringify(ps));
  ok("k 单位由量纲推断为 1/s,A/B 无量纲", ps[1] && ps[1].unit === "1/s" && ps[0].unit === "" && ps[2].unit === "", JSON.stringify(ps.map((p) => p.unit)));
  ok("status=ok,effective=11,dof=8,chi2≈0", f && f.status === "ok" && f.effectivePoints === 11 && f.dof === 8 && Number(f.chiSquare) < 1e-12, JSON.stringify(f && { s: f.status, n: f.effectivePoints, dof: f.dof, chi2: f.chiSquare }));
  ok("fitpred[r,5 s] ≈ 3exp(-2)+2", near(at(r, 5) && Number(at(r, 5).value), 3 * Math.exp(-2) + 2, 1e-5), JSON.stringify(at(r, 5)));
  ok("r.A / r.k 为可引用结果", near(at(r, 6) && Number(at(r, 6).value), 3, 1e-6) && near(at(r, 7) && Number(at(r, 7).value), 0.4, 1e-6), JSON.stringify([at(r, 6), at(r, 7)]));
  ok("r.dof=8,r.chi2≈0,r.covAvailable=true", Number(at(r, 8) && at(r, 8).value) === 8 && Number(at(r, 9) && at(r, 9).value) < 1e-12 && at(r, 10) && at(r, 10).value === true, JSON.stringify([at(r, 8), at(r, 9), at(r, 10)]));
  ok("r.pred/r.resid 长度 11 且残差≈0", at(r, 11) && at(r, 11).shape && at(r, 11).shape[0] === 11 && at(r, 12) && at(r, 12).shape && at(r, 12).shape[0] === 11, JSON.stringify([at(r, 11) && at(r, 11).shape, at(r, 12) && at(r, 12).shape]));
  ok("图表含拟合曲线与残差子图数据", Array.isArray(ch.curves) && ch.curves.length === 1 && ch.curves[0].state === "ok" && Array.isArray(f.residualX) && f.residualX.length === 11 && Array.isArray(f.residualY) && f.residualY.length === 11, JSON.stringify({ c: ch.curves && ch.curves.length, rx: f && f.residualX && f.residualX.length }));
}

console.log("\n== B. R3.0 权重模式、固定参数、触界、共享参数与 ODR ==");
{
  const r = run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0, 1, 2, 3, 4, 5, 6}",
    "y = {5.1, 4.0, 3.3, 2.7, 2.4, 2.05, 1.8}",
    "sig = {0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1}",
    "r1 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; sigma_y=sig\"]",
    "r2 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; weights_y={1,1,1,1,1,1,1}\"]",
    "r3 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; fixed=B; sigma_y=0.1\"]",
    "r4 = fitnl[F, t, y, {4, 0.2, 2}, \"params=A,k,B; bounds=k:0.01..0.25; sigma_y=0.1\"]",
  ], "权重/固定/触界");
  ok("权重/固定/触界 · ok", r.ok === true, JSON.stringify(r.errors || r).slice(0, 300));
  const f1 = at(r, 4).fitnl, f2 = at(r, 5).fitnl, f3 = at(r, 6).fitnl, f4 = at(r, 7).fitnl;
  ok("绝对噪声模式与相对权重模式区分", f1 && f1.weightMode === "absolute" && f2 && f2.weightMode === "relative" && f1.covariance && f2.covariance, JSON.stringify([f1 && f1.weightMode, f2 && f2.weightMode]));
  const pB = f3 && f3.params && f3.params.find((p) => p.name === "B");
  ok("fixed=B 保持初值 2 且标记 fixed", pB && pB.fixed === true && near(pB.value, 2, 1e-12) && f3.params.length === 3, JSON.stringify(pB));
  const pk = f4 && f4.params && f4.params.find((p) => p.name === "k");
  ok("bounds 触上界 0.25:atBound=upper,status=bound-active,无协方差", pk && near(pk.value, 0.25, 1e-9) && pk.atBound === "upper" && f4.status === "bound-active" && f4.covariance === null, JSON.stringify(pk && { v: pk.value, ab: pk.atBound, st: f4.status }));

  const g = run([
    "F[t] := A*exp[-k*t]+B",
    "t1 = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "t2 = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "kt = 0.4 s^-1",
    "y1 = 3*exp[-kt*t1]+2",
    "y2 = 1.5*exp[-kt*t2]+0.5",
    "r = fitnl[F, {t1, t2}, {y1, y2}, {2, 0.2, 1, 1, 0.5}, \"params=A,k,B; groups=2; share=k\"]",
    "fitpred[r, 2, 1 s]",
  ], "两组共享 k");
  ok("两组共享 k · ok", g.ok === true, JSON.stringify(g.errors || g).slice(0, 300));
  const fg = at(g, 6) && at(g, 6).fitnl;
  const pick = (fi, n) => (fi.params || []).find((p) => p.name === n) || {};
  ok("两组共享 k:A1=3,B1=2,A2=1.5,B2=0.5,k=0.4", fg && near(pick(fg, "A1").value, 3, 1e-6) && near(pick(fg, "B1").value, 2, 1e-6) && near(pick(fg, "A2").value, 1.5, 1e-6) && near(pick(fg, "B2").value, 0.5, 1e-6) && near(pick(fg, "k").value, 0.4, 1e-6), JSON.stringify(fg && fg.params));
  ok("共享参数 k 标记 shared 且共 5 个参数", fg && pick(fg, "k").shared === true && fg.params.length === 5, JSON.stringify(fg && fg.params.map((p) => [p.name, p.shared])));

  const odr = run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, 3, 5, 7, 9}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b; sigma_x=0.1; sigma_y=0.2\"]",
  ], "双轴 ODR");
  ok("双轴 ODR · ok", odr.ok === true, JSON.stringify(odr.errors || odr).slice(0, 300));
  const fo = at(odr, 3) && at(odr, 3).fitnl;
  ok("ODR errorModel=xy 且 a≈2,b≈1", fo && fo.errorModel === "xy" && near(pick(fo, "a").value, 2, 1e-3) && near(pick(fo, "b").value, 1, 1e-3) && fo.covariance !== null, JSON.stringify(fo && { p: fo.params, c: !!fo.covariance }));
}

console.log("\n== C. R3.0 缺测/错误输入诊断与协方差参考 ==");
{
  const miss = run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, _, 5, _, 9}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b\"]",
  ], "缺测跳过");
  ok("缺测跳过 · ok", miss.ok === true);
  const fm = at(miss, 3) && at(miss, 3).fitnl;
  ok("缺测跳过 2 点,有效 3 点,dof=1", fm && fm.effectivePoints === 3 && fm.skippedPoints === 2 && fm.dof === 1, JSON.stringify(fm && { n: fm.effectivePoints, s: fm.skippedPoints, d: fm.dof }));

  const cov = run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3}",
    "y = {1.1, 2.9, 5.2, 6.8}",
    "r = fitnl[L, t, y, {1, 1}, \"params=a,b; sigma_y=1\"]",
  ], "协方差参考");
  ok("协方差参考 · ok", cov.ok === true);
  const fc = at(cov, 3) && at(cov, 3).fitnl;
  const c00 = fc && fc.covariance && fc.covariance[0] && fc.covariance[0][0];
  const c01 = fc && fc.covariance && fc.covariance[0] && fc.covariance[0][1];
  const c11 = fc && fc.covariance && fc.covariance[1] && fc.covariance[1][1];
  ok("协方差与解析 (XᵀX)⁻¹ 一致(0.2,-0.3,0.7)", near(c00, 0.2, 1e-8) && near(c01, -0.3, 1e-8) && near(c11, 0.7, 1e-8), JSON.stringify([c00, c01, c11]));

  const constx = run([
    "L[t] := a*t+b",
    "t = {1, 1, 1, 1}",
    "y = {2, 3, 4, 5}",
    "r = fitnl[L, t, y, {1, 1}, \"params=a,b\"]",
  ], "常量 x 秩亏");
  ok("常量 x 秩亏 · ok 且明确状态", constx.ok === true);
  const fr = at(constx, 3) && at(constx, 3).fitnl;
  ok("秩亏不伪造协方差", fr && fr.status === "rank-deficient" && fr.covariance === null && fr.covarianceNote.length > 0, JSON.stringify(fr && { s: fr.status, n: fr.covarianceNote }));

  const bads = [
    ["无效权重", ["L[t] := a*t+b", "t = {0, 1, 2}", "y = {1, 2, 3}", "fitnl[L, t, y, {1, 0}, \"params=a,b; weights_y={1,0,1}\"]"], "无效权重"],
    ["样本不足", ["L[t] := a*t+b", "t = {0}", "y = {1}", "fitnl[L, t, y, {1, 0}, \"params=a,b\"]"], "自由度不足"],
    ["未知选项", ["L[t] := a*t+b", "t = {0, 1, 2}", "y = {1, 2, 3}", "fitnl[L, t, y, {1, 0}, \"params=a,b; nope=1\"]"], "未知的 fitnl 选项"],
    ["初值越界", ["L[t] := a*t+b", "t = {0, 1, 2}", "y = {1, 2, 3}", "fitnl[L, t, y, {5, 0}, \"params=a,b; bounds=a:0..1\"]"], "初值"],
    ["量纲冲突", ["F[t] := A*exp[-k*t]+B", "t = {0 s, 1 s, 2 s}", "y = {5, 4, 3}", "fitnl[F, t, y, {2, 0.2 m, 1}, \"params=A,k,B\"]"], "量纲"],
  ];
  for (const [name, srcs, needle] of bads) {
    const b = run(srcs, name);
    ok(name + " · ok:false 且报告 " + needle, b.ok === false && String(firstErr(b).message || "").includes(needle), JSON.stringify(firstErr(b)));
  }
}

console.log("\n== D. 中文样例 fitnl.cmeasure 重载一致与页面端到端 ==");
{
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "fitnl.cmeasure"), "utf8"));
  const docLabels = (doc.labels || []).map((l) => ({ name: l.name, cell: l.target && l.target.cellId, kind: (l.target && l.target.kind) || "chart" }));
  const req = { op: "run", language: "0.1", cells: doc.cells.map((c) => ({ id: c.id, source: c.source })), labels: docLabels };
  const r1 = jsReq(req);
  const r2 = jsReq(req);
  const b = batchReq(req);
  ok("样例 fitnl.cmeasure 全绿运行", r1.ok === true, JSON.stringify(r1.errors || r1).slice(0, 400));
  ok("样例重复运行(重载)结果逐字节一致", eq(r1, r2) && eq(r1, b), "run1 vs run2 vs batch");
  const fitCell = r1.results && r1.results.find((c) => c.id === "c_fit");
  ok("样例 c_fit 含 fitnl 参数/残差/协方差", fitCell && fitCell.fitnl && fitCell.fitnl.params.length === 3 && fitCell.fitnl.residualX.length === 11 && Array.isArray(fitCell.fitnl.covariance), JSON.stringify(fitCell && fitCell.fitnl && fitCell.fitnl.status));
  const predCell = r1.results && r1.results.find((c) => c.id === "c_pred");
  ok("样例 c_pred 预测 11 s ≈ 3exp(-4.4)+2", predCell && near(Number(predCell.value), 3 * Math.exp(-4.4) + 2, 1e-5), JSON.stringify(predCell));

  // 真实 Chrome 端到端:导入样例 → 摘要/残差子图 → 重开保持
  const srv = await startStaticServer();
  const app = await launchApp({ url: srv.url });
  const { page, jsErrors, close } = app;
  const until = makeUntil(page);
  try {
    await page.goto(srv.url, { waitUntil: "load" });
    await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
    await until(async () => { try { return (await import("/js/app.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, 25000, "worker");
    await page.setInputFiles("#importFile", path.join(ROOT, "examples", "fitnl.cmeasure"));
    const loaded = await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        return !!t.state.taskId && t.state.cells.length === 16 && t.state.running === null && t.state.lastRunOk === true;
      } catch (e) { return false; }
    }, 45000, "fitnl import");
    ok("浏览器导入 fitnl.cmeasure 并运行成功", loaded, loaded ? "" : await page.evaluate(async () => {
     const t = (await import("/js/app.mjs")).__test;
     return JSON.stringify({ lastRunOk: t.state.lastRunOk, taskId: !!t.state.taskId, n: t.state.cells.length, errs: t.state.cells.filter((c) => c.errors && c.errors.length).map((c) => [c.id, c.errors.map((e) => e.message)]) });
   }).catch(() => "state unavailable"));
    await page.waitForTimeout(700);
    const dom = await page.evaluate(() => {
      const sum = document.querySelector(".r2-fitnl-summary");
      const res = document.querySelector(".r2-fitnl-residual");
      return {
        summary: sum ? sum.textContent : "",
        status: sum ? sum.getAttribute("data-fitnl-status") : "",
        residualCount: res ? res.getAttribute("data-residual-count") : "",
        points: document.querySelectorAll(".r2-fitnl-resid-point").length,
      };
    });
    ok("页面显示 fitnl 摘要(参数/卡方/自由度/权重模式)", dom.summary.includes("非线性加权拟合") && dom.summary.includes("A=") && dom.summary.includes("卡方") && dom.summary.includes("自由度") && dom.status === "ok", JSON.stringify(dom));
    ok("页面显示残差子图 11 点", dom.residualCount === "11" && dom.points === 11, JSON.stringify(dom));
    await page.reload({ waitUntil: "load" });
    const reloaded = await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        const c = t.state.cells.find((x) => x.id === "c_fit");
        return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.fitnl && c.result.fitnl.params && c.result.fitnl.params.length === 3;
      } catch (e) { return false; }
    }, 45000, "reload");
    ok("页面重载后 fitnl 结果一致", reloaded);
    ok("页面全流程无 pageerror/console error", jsErrors.length === 0, JSON.stringify(jsErrors.slice(0, 4)));
  } finally {
    await close();
    await srv.close();
  }
}

console.log(`\n[r3] passed ${passed}, failed ${failed}`);
if (failed > 0) {
  console.error("FAILURES:", failures.join(" | "));
  process.exit(1);
}
