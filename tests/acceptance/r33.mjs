// Cairn Measure R3.3 光谱分析验收(核心协议 + 数值对照 + 中文样例 + 真实 Chrome 页面)
// 运行: node tests/acceptance/r33.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, findBatch, startStaticServer, launchApp, makeUntil } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 800))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const num = (v) => Number(Number(v).toFixed(10));
const arr = (vals) => "{" + vals.map((v) => (typeof v === "number" ? num(v) : v)).join(", ") + "}";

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
  catch { return { parseError: String(r.stdout).slice(0, 200) + " :: " + String(r.stderr).slice(0, 200) }; }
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

// 合成数据: x 0..10 步长 0.1, 斜背景 0.6+0.08x, 双高斯(2.0/2.5/0.22) 与 (5.0/1.4/0.3)
const XN = 101;
const xsPlain = [], ySlope = [], yWeak = [], yClose = [], xClose = [];
for (let i = 0; i < XN; i++) {
  const x = i * 0.1;
  const u1 = (x - 2.0) / 0.22, u2 = (x - 5.0) / 0.3;
  const p1 = 2.5 * Math.exp(-0.5 * u1 * u1);
  const p2 = 1.4 * Math.exp(-0.5 * u2 * u2);
  const base = 0.6 + 0.08 * x;
  xsPlain.push(x);
  ySlope.push(base + p1 + p2);
  // 弱峰: 平背景上加 0.04 小峰
  const u3 = (x - 3.2) / 0.25;
  yWeak.push(0.5 + p1 + p2 + 0.04 * Math.exp(-0.5 * u3 * u3));
  // 重叠/不可分辨: 中心距 0.25, 半宽 0.3
  const c1 = (x - 2.0) / 0.3, c2 = (x - 2.25) / 0.3;
  xClose.push(x);
  yClose.push(base + 2.0 * Math.exp(-0.5 * c1 * c1) + 2.0 * Math.exp(-0.5 * c2 * c2));
}

console.log("\n== A. 许可核查记录与背景扣除/寻峰 ==");
{
  const srcTxt = fs.readFileSync(path.join(ROOT, "SOURCES.md"), "utf8");
  ok("SOURCES.md 记录 MoonSpectralPrep 功能与 MIT 许可、未复制源码", srcTxt.includes("MoonSpectralPrep") && srcTxt.includes("MIT") && srcTxt.includes("未复制或依赖"), "SOURCES.md 缺少记录");

  const r = run([
    "x = " + arr(xsPlain),
    "y = " + arr(ySlope),
    "bgL = baseline[x, y, \"method=linear\"]",
    "bgA = baseline[x, y, \"method=asls; lambda=1e5; p=0.001\"]",
    "bgS = baseline[x, y, \"method=snip; iterations=20\"]",
    "pk = peaks[x, y, \"min_snr=0; noise=0.01\"]",
    "ym = " + arr(ySlope.map((v, i) => (i === 0 ? "_" : v))),
    "bgm = baseline[x, ym, \"method=linear\"]",
  ], "baseline/peaks");
  ok("baseline/peaks 运行成功", r.ok === true, JSON.stringify(r.errors || r).slice(0, 400));
  const bgL = at(r, 2).items.map((t) => Number(t.value));
  const bgA = at(r, 3).items.map((t) => Number(t.value));
  const bgS = at(r, 4).items.map((t) => Number(t.value));
  ok("稳健线性背景 101 点,截距/斜率接近 0.6/0.08", bgL.length === 101 && near(bgL[0], 0.6, 2e-3) && near(bgL[100], 1.4, 2e-3), JSON.stringify([bgL[0], bgL[100]]));
  let maxA = 0, snipOk = true;
  for (let i = 0; i < XN; i++) {
    const truth = 0.6 + 0.08 * xsPlain[i];
    maxA = Math.max(maxA, Math.abs(bgA[i] - truth));
    if (!(bgS[i] <= ySlope[i] + 1e-9) || !Number.isFinite(bgS[i])) snipOk = false;
  }
  ok("AsLS 背景与真实斜线最大偏差 < 0.08", bgA.length === 101 && maxA < 0.08, maxA);
  ok("SNIP 背景不超过原值且有限", bgS.length === 101 && snipOk, JSON.stringify(bgS.slice(0, 3)));
  const bgm = at(r, 7).items;
  ok("baseline 保留缺测位置(第 1 点缺失 -> kind=missing)", bgm[0].kind === "missing" && bgm.length === 101 && bgm[1].kind === "measure" || bgm[1].kind === "real", JSON.stringify(bgm.slice(0, 2)));

  const table = at(r, 5);
  const cols = (table.columns || []).map((c) => c.name);
  ok("peaks 返回表格且列含 x/height/prominence/snr/width_half_prom/base_level", table.kind === "table" && ["peak", "index", "x", "height", "prominence", "snr", "left", "right", "width_half_prom", "base_level"].every((n) => cols.includes(n)), JSON.stringify(cols));
  const rows = table.rowKeys || [];
  ok("带斜背景双峰识别为 2 个峰", rows.length === 2, JSON.stringify(rows));
  const colVals = (name) => {
    const c = table.columns.find((x) => x.name === name);
    return c.cells.map((cell) => Number(cell.value && cell.value.value));
  };
  const px = colVals("x"), pw = colVals("width_half_prom"), pp = colVals("prominence");
  ok("双峰峰位接近 2.0 与 5.0", near(px[0], 2.0, 2e-3) && near(px[1], 5.0, 2e-3), JSON.stringify(px));
  ok("半突出度宽为测量量(约 0.52 / 0.71，受斜背景/重叠影响)", pw.length === 2 && pw[0] > 0.4 && pw[0] < 0.7 && pw[1] > 0.55 && pw[1] < 0.95, JSON.stringify(pw));
  ok("突出度均为正", pp.every((v) => v > 1.0), JSON.stringify(pp));

  // 弱峰阈值与不可分辨
  const r2 = run([
    "x = " + arr(xsPlain),
    "yw = " + arr(yWeak),
    "pk_all = peaks[x, yw, \"min_snr=0; noise=0.1; min_prominence=0\"]",
    "pk_sig = peaks[x, yw, \"min_snr=3; noise=0.1\"]",
    "x2 = " + arr(xsPlain),
    "yc = " + arr(yClose),
    "pk_close = peaks[x2, yc, \"min_snr=0; noise=0.01\"]",
    "fit_force = peakfit[x2, yc, \"model=gaussian; peaks=2; baseline=linear; init=1.9,1.9,0.3,2.35,1.9,0.3\"]",
  ], "弱峰/不可分辨");
  ok("弱峰/不可分辨测试运行成功", r2.ok === true && at(r2, 2).kind === "table" && at(r2, 7).kind === "scatter", JSON.stringify(r2.errors || []).slice(0, 300));
  const allRows = at(r2, 2).rowKeys.length;
  const sigRows = at(r2, 3).rowKeys.length;
  ok("弱峰: min_snr=0 检出 3 峰, min_snr=3(noise=0.1) 阈值过滤掉弱峰只剩 2 峰", allRows === 3 && sigRows === 2, JSON.stringify([allRows, sigRows]));
  ok("不可分辨双峰寻峰合并为 1 峰", at(r2, 6).rowKeys.length === 1, JSON.stringify(at(r2, 6).rowKeys));
  const force = at(r2, 7).spectrum;
  ok("强制 2 峰拟合给出分辨提示(中心距 < 平均 FWHM)且不低报", force && String(force.message || "").includes("分辨提示"), JSON.stringify(force && force.message));
  const ra = run([
    "x = " + arr(xsPlain),
    "yc = " + arr(yClose),
    "fit_auto = peakfit[x, yc, \"model=gaussian; peaks=2; baseline=linear\"]",
  ], "不可分辨自动初始化拒绝");
  ok("不可分辨双峰自动初始化明确拒绝(只找到 1 个峰)", ra.ok === false && String(firstErr(ra).message || "").includes("自动初始化"), JSON.stringify(firstErr(ra)));
}

console.log("\n== B. Gaussian/Lorentzian 多峰联合拟合、面积与 FWHM ==");
{
  const r = run([
    "x = " + arr(xsPlain),
    "y = " + arr(ySlope),
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=1.9,2.4,0.22,4.9,1.35,0.3\"]",
    "r.chi2", "r.dof", "r.converged", "r.centers", "r.fwhm", "r.areas", "r.cov", "r.baselineb0", "r.baselineb1",
  ], "Gaussian 斜背景双峰");
  ok("Gaussian 双峰拟合运行成功", r.ok === true, JSON.stringify(r.errors || r).slice(0, 400));
  const ch = at(r, 2);
  const sp = ch && ch.spectrum;
  ok("返回 chartKind=fit 且含 spectrum 元数据", ch.chartKind === "fit" && ch.fitnl === null && !!sp, JSON.stringify(ch && { k: ch.chartKind, fn: ch.fitnl, sp: !!sp }));
  ok("Gaussian 模型/背景/权重/状态正确", sp.model === "gaussian" && sp.baseline === "linear" && sp.weightMode === "equal" && sp.status === "ok" && sp.effectivePoints === 101 && sp.dof === 93, JSON.stringify({ m: sp.model, b: sp.baseline, s: sp.status, n: sp.effectivePoints, d: sp.dof }));
  ok("参数恢复: 中心 2.0/5.0, 峰高 2.5/1.4, 背景 0.6+0.08x", near(sp.peaks[0].center, 2.0, 1e-4) && near(sp.peaks[1].center, 5.0, 1e-4) && near(sp.peaks[0].height, 2.5, 1e-4) && near(sp.peaks[1].height, 1.4, 1e-4) && near(sp.baselineB0, 0.6, 1e-4) && near(sp.baselineB1, 0.08, 1e-4), JSON.stringify({ p: sp.peaks, b0: sp.baselineB0, b1: sp.baselineB1 }));
  const fg = 2 * Math.sqrt(2 * Math.log(2));
  const area0 = 2.5 * 0.22 * Math.sqrt(2 * Math.PI);
  const area1 = 1.4 * 0.3 * Math.sqrt(2 * Math.PI);
  ok("Gaussian FWHM 与面积公式一致", near(sp.peaks[0].fwhm, fg * 0.22, 2e-4) && near(sp.peaks[1].fwhm, fg * 0.3, 2e-4) && near(sp.peaks[0].area, area0, 1e-3) && near(sp.peaks[1].area, area1, 1e-3), JSON.stringify(sp.peaks.map((p) => [p.fwhm, p.area])));
  ok("chi2≈0、协方差与 SE 可用", Number(sp.chiSquare) < 1e-5 && Array.isArray(sp.covariance) && sp.covariance.length === 8 && sp.peaks[0].centerSe > 0 && sp.covarianceNote === "", JSON.stringify({ c: sp.chiSquare, n: sp.covariance && sp.covariance.length, se: sp.peaks[0].centerSe }));
  ok("图表含 4 条曲线(总拟合/2 峰/背景)、101 点与残差子图数据", ch.curves.length === 4 && ch.curves.filter((c) => c.state === "ok").length === 4 && ch.points.length === 101 && sp.residualX.length === 101 && sp.residualY.length === 101 && sp.baselineValues.length === 101, JSON.stringify({ c: ch.curves.length, pts: ch.points.length }));
  ok("属性访问 r.chi2/dof/converged/centers/fwhm/areas/cov/baselineb0/baselineb1", near(Number(at(r, 3).value), 0, 1e-5) && Number(at(r, 4).value) === 93 && at(r, 5).value === true && Array.isArray(at(r, 6).items) && at(r, 6).items.length === 2 && Array.isArray(at(r, 7).items) && at(r, 7).items.length === 2 && Array.isArray(at(r, 8).items) && at(r, 8).items.length === 2 && at(r, 9).shape && eq(at(r, 9).shape, [8, 8]) && near(Number(at(r, 10).value), 0.6, 1e-4) && near(Number(at(r, 11).value), 0.08, 1e-4), JSON.stringify([at(r, 3), at(r, 4), at(r, 5), at(r, 6), at(r, 7), at(r, 8), at(r, 9) && at(r, 9).shape, at(r, 10), at(r, 11)]).slice(0, 600));

  // Lorentzian 单峰 + 斜背景
  const xl = [], yl = [];
  for (let i = 0; i < 61; i++) {
    const x = -3 + i * 0.1, u = (x - 0.5) / 0.4;
    xl.push(x);
    yl.push(0.2 - 0.05 * x + 1.8 / (1 + u * u));
  }
  const rl = run([
    "x = " + arr(xl),
    "y = " + arr(yl),
    "r = peakfit[x, y, \"model=lorentzian; peaks=1; baseline=linear\"]",
  ], "Lorentzian 自动初值");
  ok("Lorentzian 自动初值拟合成功", rl.ok === true, JSON.stringify(rl.errors || rl).slice(0, 400));
  const sl = at(rl, 2).spectrum;
  ok("Lorentzian 参数/FWHM/面积正确(中心 0.5, FWHM 0.8, 面积 1.8π·0.4)", sl && sl.status === "ok" && near(sl.peaks[0].center, 0.5, 2e-4) && near(sl.peaks[0].fwhm, 0.8, 1e-3) && near(sl.peaks[0].area, 1.8 * Math.PI * 0.4, 2e-3) && near(sl.baselineB0, 0.2, 1e-4) && near(sl.baselineB1, -0.05, 1e-4), JSON.stringify(sl && { p: sl.peaks[0], b0: sl.baselineB0, b1: sl.baselineB1 }));
}

console.log("\n== C. Voigt 真峰形、单位、缺测与错误诊断 ==");
{
  // 独立 JS 数值卷积生成真 Voigt 峰形(与内核实现独立)
  function voigtConv(x, sigma, gamma) {
    const a = 8 * sigma, n = 800, h = (2 * a) / n;
    let sum = 0;
    for (let i = 0; i <= n; i++) {
      const t = -a + i * h;
      const w = i === 0 || i === n ? 1 : (i % 2 ? 4 : 2);
      const g = Math.exp(-0.5 * (t / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
      const u = x - t;
      const l = gamma / (Math.PI * (u * u + gamma * gamma));
      sum += w * g * l;
    }
    return sum * h / 3;
  }
  const sigV = 0.3, gamV = 0.25, hV = 2.0, cV = 0.2, b0 = 0.4, b1 = 0.03;
  const peak0 = voigtConv(0, sigV, gamV);
  const xv = [], yv = [];
  for (let i = 0; i < 51; i++) {
    const x = -3 + i * 0.12;
    xv.push(x);
    yv.push(b0 + b1 * x + hV * voigtConv(x - cV, sigV, gamV) / peak0);
  }
  const rv = run([
    "x = " + arr(xv),
    "y = " + arr(yv),
    "r = peakfit[x, y, \"model=voigt; peaks=1; baseline=linear; init=0.15,2.1,0.3,0.22\"]",
  ], "Voigt 真峰形");
  ok("Voigt 真峰形拟合成功", rv.ok === true, JSON.stringify(rv.errors || rv).slice(0, 400));
  const sv = at(rv, 2).spectrum;
  ok("Voigt 恢复 center/height/sigma/gamma 与线性背景", sv && sv.status === "ok" && near(sv.peaks[0].center, cV, 2e-4) && near(sv.peaks[0].height, hV, 2e-4) && near(sv.peaks[0].sigma, sigV, 2e-4) && near(sv.peaks[0].gamma, gamV, 2e-4) && near(sv.baselineB0, b0, 2e-4) && near(sv.baselineB1, b1, 2e-4), JSON.stringify(sv && { p: sv.peaks[0], b0: sv.baselineB0, b1: sv.baselineB1 }));
  const fwhmOL = 0.5346 * (2 * gamV) + Math.sqrt(0.2166 * (2 * gamV) ** 2 + (2.354820045 * sigV) ** 2);
  ok("Voigt 真 FWHM 与独立 Olivero 近似一致(<1%)", sv && Math.abs(sv.peaks[0].fwhm - fwhmOL) / fwhmOL < 0.01, JSON.stringify([sv && sv.peaks[0].fwhm, fwhmOL]));
  ok("Voigt 面积与独立卷积峰高/面积一致", sv && near(sv.peaks[0].area, hV / peak0, 2e-3), JSON.stringify([sv && sv.peaks[0].area, hV / peak0]));

  // 单位与缺测
  const xu = [], xmiss = [], ymiss = [];
  for (let i = 0; i < 41; i++) {
    const x = i * 0.05, u = (x - 1.0) / 0.25;
    const y = 0.3 + 2.0 * Math.exp(-0.5 * u * u);
    xu.push(num(x) + " s");
    xmiss.push(num(x));
    if (i === 7) { ymiss.push("_"); } else { ymiss.push(y); }
  }
  const ru = run([
    "x = " + arr([...Array(41).fill(0).map((_, i) => num(i * 0.05))]),
    "y = " + arr(Array.from({ length: 41 }, (_, i) => 0.3 + 2.0 * Math.exp(-0.5 * ((i * 0.05 - 1.0) / 0.25) ** 2))),
    "xu = " + "{" + xu.join(", ") + "}",
    "rl = peakfit[xu, y, \"model=gaussian; peaks=1; baseline=linear\"]",
    "rl.fwhm",
    "rl.areas",
    "rm = peakfit[x, {" + ymiss.join(", ") + "}, \"model=gaussian; peaks=1; baseline=linear\"]",
  ], "单位/缺测");
  ok("单位/缺测运行成功", ru.ok === true, JSON.stringify(ru.errors || ru).slice(0, 400));
  const sru = at(ru, 3).spectrum;
  // x 以 s 表示时 0..2 s, 峰在 1 s, sigma 0.25 s
  ok("单位保留: xUnit=s, areaUnit=s, 中心 1 s, FWHM 0.5887 s", sru && sru.xUnit === "s" && sru.areaUnit === "s" && near(sru.peaks[0].center, 1.0, 1e-3) && near(sru.peaks[0].fwhm, 2.3548200450309493 * 0.25, 1e-3), JSON.stringify(sru && { u: sru.xUnit, au: sru.areaUnit, p: sru.peaks[0] }));
  const fwCell = at(ru, 4);
  ok("r.fwhm 属性返回带单位测量量数组", fwCell && fwCell.items && fwCell.items[0] && fwCell.items[0].kind === "measure" && fwCell.items[0].unit === "s" && near(Number(fwCell.items[0].value), 0.5887050112577373, 1e-3), JSON.stringify(fwCell && fwCell.items && fwCell.items[0]));
  const srm = at(ru, 6).spectrum;
  ok("缺测成对跳过: 有效 40 点, 跳过 1 点", srm && srm.effectivePoints === 40 && srm.skippedPoints === 1, JSON.stringify(srm && { n: srm.effectivePoints, s: srm.skippedPoints }));

  // 错误诊断
  const bads = [
    ["未知模型", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peakfit[x, y, \"model=foo; peaks=1\"]"], "未知的 peakfit 模型"],
    ["缺 peaks", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peakfit[x, y, \"model=gaussian\"]"], "peaks"],
    ["init 数量不符", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peakfit[x, y, \"model=gaussian; peaks=2; init=1,2,0.3\"]"], "init 需要 6 个数值"],
    ["自由度不足", ["x = {0,1,2,3,4,5}", "y = {1,2,3,2,1,0}", "peakfit[x, y, \"model=voigt; peaks=2; init=1,1,0.3,0.2,3,1,0.3,0.2\"]"], "自由度不足"],
    ["未知 baseline", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peakfit[x, y, \"model=gaussian; peaks=1; baseline=magic\"]"], "未知的 peakfit 背景"],
    ["无效 sigma_y", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peakfit[x, y, \"model=gaussian; peaks=1; sigma_y=-1\"]"], "sigma_y"],
    ["常量 x", ["x = {1,1,1,1,1,1,1,1}", "y = {1,2,3,4,5,4,3,2}", "peakfit[x, y, \"model=gaussian; peaks=1\"]"], "退化"],
    ["无效权重/噪声", ["x = {0,1,2,3,4,5,6,7,8,9}", "y = {1,2,3,4,5,4,3,2,1,0}", "peaks[x, y, \"noise=-0.1\"]"], "noise"],
  ];
  for (const [name, srcs, needle] of bads) {
    const b = run(srcs, name);
    ok(name + " · 明确报错含「" + needle + "」", b.ok === false && String(firstErr(b).message || "").includes(needle), JSON.stringify(firstErr(b)));
  }
}

console.log("\n== D. 中文样例 r33-spectra.cmeasure 重载一致与真实 Chrome 页面 ==");
{
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "r33-spectra.cmeasure"), "utf8"));
  const docLabels = (doc.labels || []).map((l) => ({ name: l.name, cell: l.target && l.target.cellId, kind: (l.target && l.target.kind) || "chart" }));
  const datasets = {};
  for (const [name, ds] of Object.entries((doc.settings && doc.settings.datasets) || {})) {
    datasets[name] = {
      format: ds.format || "auto", text: ds.text || "", delimiter: ds.delimiter || "",
      hasHeader: ds.hasHeader !== false, missing: ds.missing || [], columns: ds.columns || [],
    };
  }
  const req = {
    op: "run", language: "0.1",
    cells: doc.cells.map((c) => ({ id: c.id, source: c.source })),
    labels: docLabels,
    datasets,
  };
  const r1 = jsReq(req);
  const r2 = jsReq(req);
  const b = batchReq(req);
  ok("样例 r33-spectra.cmeasure 全绿运行", r1.ok === true, JSON.stringify(r1.errors || r1).slice(0, 500));
  ok("样例重复运行(重载)与原生 batch 逐字节一致", eq(r1, r2) && eq(r1, b), "run1 vs run2 vs batch");
  const fitCell = r1.results && r1.results.find((c) => c.id === "c_fit");
  const sp = fitCell && fitCell.spectrum;
  ok("样例 c_fit 含双高斯峰/斜背景/残差/协方差", sp && sp.model === "gaussian" && sp.baseline === "linear" && sp.status === "ok" && sp.peaks.length === 2 && sp.residualX.length === 61 && Array.isArray(sp.covariance), JSON.stringify(sp && { s: sp.status, n: sp.peaks.length }));
  ok("样例拟合恢复峰位约 1.8 与 3.2、背景约 0.4+0.15x", sp && near(sp.peaks[0].center, 1.8, 2e-3) && near(sp.peaks[1].center, 3.2, 2e-3) && near(sp.baselineB0, 0.4, 2e-3) && near(sp.baselineB1, 0.15, 2e-3), JSON.stringify(sp && { p: sp.peaks, b0: sp.baselineB0, b1: sp.baselineB1 }));
  const pkCell = r1.results && r1.results.find((c) => c.id === "c_pk");
  ok("样例寻峰表检出 2 个峰且含 width_half_prom 列", pkCell && pkCell.rowKeys && pkCell.rowKeys.length === 2 && pkCell.columns.some((c) => c.name === "width_half_prom"), JSON.stringify(pkCell && pkCell.rowKeys));

  const srv = await startStaticServer();
  const app = await launchApp({ url: srv.url });
  const { page, jsErrors, close } = app;
  const until = makeUntil(page);
  try {
    await page.goto(srv.url, { waitUntil: "load" });
    await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
    await until(async () => { try { return (await import("/js/app.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, 25000, "worker");
    await page.setInputFiles("#importFile", path.join(ROOT, "examples", "r33-spectra.cmeasure"));
    const loaded = await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        return !!t.state.taskId && t.state.cells.length === 11 && t.state.running === null && t.state.lastRunOk === true;
      } catch (e) { return false; }
    }, 45000, "r33-spectra import");
    ok("浏览器导入 r33-spectra.cmeasure 并运行成功", loaded, loaded ? "" : await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      return JSON.stringify({ lastRunOk: t.state.lastRunOk, n: t.state.cells.length, errs: t.state.cells.filter((c) => c.errors && c.errors.length).map((c) => [c.id, c.errors.map((e) => e.message)]) });
    }).catch(() => "state unavailable"));
    await page.waitForTimeout(900);
    const dom = await page.evaluate(() => {
      const sum = document.querySelector(".r2-spectrum-summary");
      const res = document.querySelector(".r2-fitnl-residual");
      const chart = document.querySelector('.r2-scatter-root[data-r2-scatter="c_fit"]');
      const tables = Array.from(document.querySelectorAll(".r2-table-root"));
      const pkTable = tables.find((tb) => tb.querySelector('th[data-col-key="width_half_prom"]'));
      return {
        summary: sum ? sum.textContent : "",
        model: sum ? sum.getAttribute("data-spectrum-model") : "",
        status: sum ? sum.getAttribute("data-spectrum-status") : "",
        baseline: sum ? sum.getAttribute("data-spectrum-baseline") : "",
        peaks: sum ? sum.getAttribute("data-spectrum-peaks") : "",
        residualCount: res ? res.getAttribute("data-residual-count") : "",
        residPoints: document.querySelectorAll(".r2-fitnl-resid-point").length,
        curveCount: chart ? chart.querySelectorAll(".r2-curve-row").length : 0,
        pkRows: pkTable ? pkTable.querySelectorAll("tbody tr").length : 0,
        pkHasWidth: !!pkTable,
      };
    });
    ok("页面显示光谱拟合摘要(model=gaussian/背景=linear/峰数2/FWHM/面积/卡方)", dom.summary.includes("光谱多峰拟合") && dom.summary.includes("Gaussian") && dom.summary.includes("背景=linear") && dom.summary.includes("FWHM") && dom.summary.includes("面积") && dom.summary.includes("卡方") && dom.model === "gaussian" && dom.status === "ok" && dom.baseline === "linear" && dom.peaks === "2", JSON.stringify(dom).slice(0, 500));
    ok("页面显示残差子图 61 点", dom.residualCount === "61" && dom.residPoints === 61, JSON.stringify({ c: dom.residualCount, p: dom.residPoints }));
    ok("页面图表包含 4 条曲线(总拟合/2 峰/背景)", dom.curveCount === 4, dom.curveCount);
    ok("页面渲染寻峰结果表 2 行且含半突出度宽列", dom.pkRows === 2 && dom.pkHasWidth, JSON.stringify({ rows: dom.pkRows, hasWidth: dom.pkHasWidth }));

    const beforeReload = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.spectrum;
      return JSON.stringify({ peaks: f.peaks.map((p) => [p.center, p.fwhm, p.area]), chi2: f.chiSquare });
    });
    await page.reload({ waitUntil: "load" });
    const reloaded = await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        const c = t.state.cells.find((x) => x.id === "c_fit");
        return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.spectrum && c.result.spectrum.peaks.length === 2;
      } catch (e) { return false; }
    }, 45000, "reload");
    const afterReload = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.spectrum;
      return JSON.stringify({ peaks: f.peaks.map((p) => [p.center, p.fwhm, p.area]), chi2: f.chiSquare });
    });
    ok("页面重载后光谱拟合结果一致", reloaded && beforeReload === afterReload, beforeReload.slice(0, 220) + " vs " + afterReload.slice(0, 220));
    ok("页面全流程无 pageerror/console error", jsErrors.length === 0, JSON.stringify(jsErrors.slice(0, 4)));
  } finally {
    await close();
    await srv.close();
  }
}

console.log(`\n[r33] passed ${passed}, failed ${failed}`);
if (failed > 0) {
  console.error("FAILURES:", failures.join(" | "));
  process.exit(1);
}
