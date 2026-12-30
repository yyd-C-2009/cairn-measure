// Cairn Measure R3.3.1 数值可靠性验收(独立 SciPy 参考 + 真值恢复 + 协方差有效性)
// 运行: node tests/acceptance/r331.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
// 说明: 参考数据由 scripts/reference/r331_scipy.py 预生成；本验收不需要 Python。
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, findBatch } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else {
    failed++; failures.push(name);
    console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 1200)));
  }
}
function aggFails(list) { return { count: list.length, first: list.slice(0, 8) }; }

const kernel = loadKernel();
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物;先运行 moon build --target native");
  process.exit(3);
}
function batchRequest(req) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024, timeout: 300000,
  });
  try { return JSON.parse(r.stdout); }
  catch {
    return { parseError: String(r.stdout).slice(0, 300) + " :: " + String(r.stderr).slice(0, 300) };
  }
}
function jsRequest(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function probeFor(target, req) {
  return target === "js" ? jsRequest(req) : batchRequest(req);
}
function fixtures(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "r331", name), "utf8"));
}

const fad = fixtures("faddeeva.json");
const voi = fixtures("voigt.json");
const pfit = fixtures("peakfit.json");

function finiteVector(a, n) {
  return Array.isArray(a) && a.length === n && Array.from(a).every(Number.isFinite);
}
function validW(r, n) {
  return finiteVector(r?.re, n) && finiteVector(r?.im, n);
}
function validVoigt(rows, cases) {
  return Array.isArray(rows) && rows.length === cases.length && cases.every((c, i) => {
    const r = rows[i], n = c.xs.length;
    return r && [r.center, r.fwhm, r.area, c.center, c.fwhm, c.area, c.sigma].every(Number.isFinite)
      && c.fwhm > 0 && c.area > 0 && c.sigma > 0
      && [c.xs, c.shape, c.d_dx_dimless, c.d_dsigma_dimless, c.d_dgamma_dimless,
          r.shapes, r.dx, r.dsigma, r.dgamma].every(a => finiteVector(a, n));
  });
}
const vc = voi.cases[0];
const vr0 = { shapes: vc.shape, dx: vc.d_dx_dimless, dsigma: vc.d_dsigma_dimless,
  dgamma: vc.d_dgamma_dimless, center: vc.center, area: vc.area, fwhm: vc.fwhm };
ok("拒绝非有限值及缺失元素", [NaN, Infinity, -Infinity, null, undefined, "0"].every(v =>
  !validW({re:[v], im:[0]}, 1) && !validVoigt([{...vr0, area:v}], [vc])
  && !validVoigt([{...vr0, dx:[v,...vr0.dx.slice(1)]}], [vc])) && !finiteVector(Array(1),1));
ok("拒绝数组长度及组数异常", validVoigt([vr0],[vc]) && !validVoigt([], [vc])
  && !validVoigt([{...vr0, shapes:vc.shape.slice(1)}],[vc])
  && !validW({re:[0],im:[]},1) && !validW({re:[0,1],im:[0]},1));
for (const target of ["js","native"]) {
  const x = [6.825], y = [1e-16];
  for (const h of [1e-16,1e-14,1e-12,1e-7,1.000001e-7]) {
    for (let i=0; i<=4000; i++) {
      x.push(6+i/1000, -6-i/1000);
      y.push(h,h);
    }
  }
  const r = probeFor(target,{op:"r331_probe",kind:"faddeeva",x,y});
  // mpmath, 60 decimal digits, exp(-z*z)*erfc(-i*z)
  ok(target+" 近实轴正性与反例相对精度", r?.ok && validW(r,x.length)
    && r.re.every(v=>v>0) && Math.abs(r.re[0]/1.2583748541949022e-18-1)<1e-11, r?.re?.[0]);
}

function checkCovMatrix(cov) {
  const n = cov.length;
  let maxSym = 0, minDiag = Infinity, maxAbs = 0;
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(cov[i]) || cov[i].length !== n) return { ok: false, why: "shape" };
    for (let j = 0; j < n; j++) {
      const v = cov[i][j];
      if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false, why: "non-finite" };
      maxAbs = Math.max(maxAbs, Math.abs(v));
      maxSym = Math.max(maxSym, Math.abs(v - cov[j][i]));
    }
    minDiag = Math.min(minDiag, cov[i][i]);
  }
  if (maxSym > 1e-10 * (1 + maxAbs)) return { ok: false, why: "asymmetric", maxSym };
  if (minDiag < 0) return { ok: false, why: "negative-diagonal", minDiag };
  // Cholesky PSD check with relative tolerance.
  const L = Array.from({ length: n }, () => new Array(n).fill(0));
  const tol = 1e-10 * Math.max(1, maxAbs);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = cov[i][j];
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
      if (i === j) {
        if (sum < -tol) return { ok: false, why: "not-psd", pivot: sum };
        L[i][j] = sum > 0 ? Math.sqrt(sum) : 0;
      } else {
        L[i][j] = L[j][j] > 0 ? sum / L[j][j] : 0;
      }
    }
  }
  return { ok: true, maxSym, minDiag, maxAbs };
}

// ---------------------------------------------------------------------------
console.log("\n== A. Faddeeva 精度(独立 SciPy 参考 11625 点) ==");
{
  ok("Faddeeva 夹具版本与规模记录", fad.meta && fad.meta.totalPoints >= 10000 && fad.meta.auditPoints === 4808 && !!fad.meta.scipy && !!fad.meta.numpy && !!fad.meta.python,
    JSON.stringify(fad.meta));
  const checkTarget = (target) => {
    const pr = probeFor(target, { op: "r331_probe", kind: "faddeeva", x: fad.x, y: fad.y });
    ok(`${target} Faddeeva 探针运行成功`, pr && pr.ok === true, JSON.stringify(pr && (pr.error || pr.errors || pr.parseError) || "").slice(0, 500));
    const valid = validW(pr, fad.x.length) && validW(fad, fad.x.length) && finiteVector(fad.y, fad.x.length) && finiteVector(fad.x, fad.x.length);
    ok(target+" Faddeeva 数组长度及有限性", valid);
    if (!pr?.ok || !valid) return null;
    const stats = {
      re: { maxAbs: 0, maxRel: 0, worstAbs: null, worstRel: null },
      im: { maxAbs: 0, maxRel: 0, worstAbs: null, worstRel: null },
    };
    const regionFails = { 1: 0, 2: 0, 3: 0 };
    const groupFails = {};
    let fails = 0, relFails = 0, failPoints = 0;
    for (let i = 0; i < fad.x.length; i++) {
      const x = fad.x[i], y = fad.y[i];
      const az = Math.hypot(x, y);
      const reg = az <= 1.5 ? 1 : (az < 10 ? 2 : 3);
      for (const [v, vr, which] of [[pr.re[i], fad.re[i], "re"], [pr.im[i], fad.im[i], "im"]]) {
        const ae = Math.abs(v - vr);
        const tol = 5e-14 + 5e-12 * Math.abs(vr);
        const st = stats[which];
        if (ae > st.maxAbs) { st.maxAbs = ae; st.worstAbs = { x, y, v, ref: vr, absErr: ae, region: reg }; }
        if (ae > tol) { fails++; regionFails[reg]++; groupFails[fad.group[i]] = (groupFails[fad.group[i]] || 0) + 1; }
        if (Math.abs(vr) >= 1e-8) {
          const rel = ae / Math.abs(vr);
          if (rel > st.maxRel) { st.maxRel = rel; st.worstRel = { x, y, v, ref: vr, relErr: rel, absErr: ae, region: reg }; }
          if (rel > 1e-8) { relFails++; failPoints++; }
        }
      }
    }
    const d = pr.diag || {};
    console.log(`  [${target}] 点数=${fad.x.length} 失败=${fails} 相对失败=${relFails} ` +
      `Re(maxAbs=${stats.re.maxAbs.toExponential(3)}, maxRel=${stats.re.maxRel.toExponential(3)}) ` +
      `Im(maxAbs=${stats.im.maxAbs.toExponential(3)}, maxRel=${stats.im.maxRel.toExponential(3)}) ` +
      `worstAbs=${JSON.stringify(stats.re.worstAbs.absErr >= stats.im.worstAbs.absErr ? stats.re.worstAbs : stats.im.worstAbs)} ` +
      `worstRel=${JSON.stringify(stats.re.worstRel && stats.im.worstRel && (stats.re.worstRel.relErr >= stats.im.worstRel.relErr ? stats.re.worstRel : stats.im.worstRel))} ` +
      `区域失败=${JSON.stringify(regionFails)} 分组失败=${JSON.stringify(groupFails)} diag=${JSON.stringify(d)}`);
    ok(`${target} Faddeeva 全网格绝对/相对精度全部通过`, fails === 0 && relFails === 0, JSON.stringify({ fails, relFails, regionFails, groupFails, stats }));
    ok(`${target} Faddeeva 区域 A/B/C 内部分段诊断(全部收敛、无截断失败)`, d.unconverged === 0, JSON.stringify(d));
    return { fails, relFails };
  };
  checkTarget("js");
  checkTarget("native");

  // 内部 Fourier 积分交叉验证只在区域 B 有意义。
  const sel = [];
  for (let i = 0; i < fad.x.length; i++) {
    const az = Math.hypot(fad.x[i], fad.y[i]);
    if (az > 1.5 && az < 10) sel.push(i);
  }
  const ipr = probeFor("js", {
    op: "r331_probe", kind: "faddeeva", engine: "integral",
    x: sel.map(i => fad.x[i]), y: sel.map(i => fad.y[i]),
  });
  ok("Faddeeva 内部 Fourier 积分探针运行成功", ipr && ipr.ok === true, JSON.stringify(ipr && (ipr.error || ipr.parseError)));
  ok("积分输出长度及有限性", validW(ipr,sel.length));
  if (ipr?.ok && validW(ipr,sel.length)) {
    let fails = 0, relFails = 0, maxAbs = 0, maxRel = 0, worst = null;
    for (let k = 0; k < sel.length; k++) {
      const i = sel[k];
      for (const [v, vr] of [[ipr.re[k], fad.re[i]], [ipr.im[k], fad.im[i]]]) {
        const ae = Math.abs(v - vr);
        const tol = 5e-14 + 5e-12 * Math.abs(vr);
        if (ae > maxAbs) { maxAbs = ae; worst = { x: fad.x[i], y: fad.y[i], v, ref: vr, absErr: ae }; }
        if (ae > tol) fails++;
        if (Math.abs(vr) >= 1e-8) {
          const rel = ae / Math.abs(vr);
          if (rel > maxRel) maxRel = rel;
          if (rel > 1e-8) relFails++;
        }
      }
    }
    console.log(`  [integral 32x16] 区域B点数=${sel.length} 失败=${fails} 相对失败=${relFails} maxAbs=${maxAbs.toExponential(3)} maxRel=${maxRel.toExponential(3)} worst=${JSON.stringify(worst)}`);
    ok("Faddeeva 内部 Fourier 积分(32 区间x16 点 GL)区域 B 精度通过", fails === 0 && relFails === 0, JSON.stringify({ fails, relFails, maxAbs, maxRel, worst }));
  }
}

// ---------------------------------------------------------------------------
console.log("\n== B. Voigt 峰形、FWHM、面积、归一化与无量纲解析导数 ==");
{
  const requiredRatios = [1e-8, 1e-6, 1e-4, 1e-2, 0.1, 1, 10, 100, 1e4, 1e6];
  const gotRatios = new Set(voi.cases.filter(c => c.sigma === 1).map(c => c.ratio));
  ok("Voigt 夹具覆盖 γ/σ ∈ {1e-8,...,1e6}", requiredRatios.every(r => gotRatios.has(r)), JSON.stringify([...gotRatios]));
  for (const target of ["js", "native"]) {
    const req = { op: "r331_probe", kind: "voigt", cases: voi.cases.map(c => ({ sigma: c.sigma, gamma: c.gamma, xs: c.xs })) };
    const pr = probeFor(target, req);
    ok(`${target} Voigt 探针运行成功`, pr && pr.ok === true, JSON.stringify(pr && (pr.error || pr.parseError)));
    const valid = validVoigt(pr?.results, voi.cases);
    ok(target+" Voigt 数组长度及有限性", valid);
    if (!pr?.ok || !valid) continue;
    let fails = 0;
    let maxShape = 0, maxFwhmRel = 0, maxAreaRel = 0, maxCenter = 0, maxDerAbs = 0, maxDerRatio = 0;
    let worst = {};
    const perRatio = [];
    for (let ci = 0; ci < voi.cases.length; ci++) {
      const c = voi.cases[ci], r = pr.results[ci];
      let cMaxShape = 0, cMaxFwhm = 0, cMaxArea = 0, cMaxDer = 0;
      if (!r) { fails++; continue; }
      for (let i = 0; i < c.xs.length; i++) {
        const de = Math.abs(r.shapes[i] - c.shape[i]);
        cMaxShape = Math.max(cMaxShape, de); maxShape = Math.max(maxShape, de);
        if (de > 1e-10) { fails++; if (!worst.shape) worst.shape = { ratio: c.ratio, sigma: c.sigma, x: c.xs[i], got: r.shapes[i], ref: c.shape[i], err: de }; }
        for (const [arr, refArr, nm] of [[r.dx, c.d_dx_dimless, "dx"], [r.dsigma, c.d_dsigma_dimless, "dsigma"], [r.dgamma, c.d_dgamma_dimless, "dgamma"]]) {
          const v = arr[i] * c.sigma;
          const vr = refArr[i];
          const ae = Math.abs(v - vr);
          const tol = 1e-8 + 1e-6 * Math.abs(vr);
          cMaxDer = Math.max(cMaxDer, ae); maxDerAbs = Math.max(maxDerAbs, ae);
          maxDerRatio = Math.max(maxDerRatio, ae / tol);
          if (!Number.isFinite(ae) || ae > tol) { fails++; if (!worst.deriv) worst.deriv = { ratio: c.ratio, sigma: c.sigma, nm, x: c.xs[i], got: v, ref: vr, err: ae, tol }; }
        }
      }
      const fwr = Math.abs(r.fwhm - c.fwhm) / Math.abs(c.fwhm);
      const ar = Math.abs(r.area - c.area) / Math.abs(c.area);
      const ce = Math.abs(r.center - c.center);
      cMaxFwhm = fwr; cMaxArea = ar;
      maxFwhmRel = Math.max(maxFwhmRel, fwr);
      maxAreaRel = Math.max(maxAreaRel, ar);
      maxCenter = Math.max(maxCenter, ce);
      if (fwr > 1e-8) { fails++; if (!worst.fwhm) worst.fwhm = { ratio: c.ratio, sigma: c.sigma, got: r.fwhm, ref: c.fwhm, rel: fwr }; }
      if (ar > 1e-8) { fails++; if (!worst.area) worst.area = { ratio: c.ratio, sigma: c.sigma, got: r.area, ref: c.area, rel: ar }; }
      if (ce > 1e-13) { fails++; if (!worst.center) worst.center = { ratio: c.ratio, sigma: c.sigma, got: r.center, err: ce }; }
      if (c.ratio) perRatio.push({ r: c.ratio, s: c.sigma, shape: cMaxShape, fwhm: cMaxFwhm, area: cMaxArea, der: cMaxDer });
    }
    console.log(`  [${target}] Voigt cases=${voi.cases.length} 失败=${fails} maxShapeAbs=${maxShape.toExponential(3)} ` +
      `maxFwhmRel=${maxFwhmRel.toExponential(3)} maxAreaRel=${maxAreaRel.toExponential(3)} maxCenter=${maxCenter.toExponential(3)} ` +
      `maxDerAbs=${maxDerAbs.toExponential(3)} maxDerTolRatio=${maxDerRatio.toExponential(3)} worst=${JSON.stringify(worst)}`);
    for (const row of perRatio) {
      console.log(`    ratio=${row.r} sigma=${row.s} shape=${row.shape.toExponential(2)} fwhm=${row.fwhm.toExponential(2)} area=${row.area.toExponential(2)} deriv=${row.der.toExponential(2)}`);
    }
    ok(`${target} Voigt 归一化峰形/ FWHM / 面积 / 中心归一化 / 解析导数全部通过`, fails === 0, JSON.stringify({ fails, maxShape, maxFwhmRel, maxAreaRel, maxCenter, maxDerAbs, maxDerRatio, worst }));
  }
}

// ---------------------------------------------------------------------------
console.log("\n== C. 实际拟合恢复(强制 Voigt 回归 + 120 组固定种子 SciPy 对照) ==");
const peakfitResults = { js: new Map(), native: new Map() };
{
  const cellsFor = (c) => {
    const x = "{" + c.x.map(v => v.toPrecision(17)).join(", ") + "}";
    const y = "{" + c.y.map(v => v.toPrecision(17)).join(", ") + "}";
    return [
      { id: "x", source: "x = " + x },
      { id: "y", source: "y = " + y },
      { id: "r", source: `r = peakfit[x, y, "${c.options}"]` },
    ];
  };
  const runAll = (target) => {
    const cases = pfit.cases;
    for (let i = 0; i < cases.length; i += 30) {
      const chunk = cases.slice(i, i + 30);
      const req = {
        op: "run_batch", language: "0.1",
        items: chunk.map(c => ({ id: c.id, cells: cellsFor(c) })),
      };
      const res = target === "js" ? jsRequest(req) : batchRequest(req);
      if (!res || !res.items) {
        ok(`${target} peakfit run_batch(${i})`, false, JSON.stringify(res).slice(0, 500));
        continue;
      }
      for (let k = 0; k < chunk.length; k++) {
        const item = res.items[k];
        const sp = item && item.ok && item.results && item.results[2] && item.results[2].spectrum;
        peakfitResults[target].set(chunk[k].id, { item, sp, case: chunk[k] });
      }
    }
  };
  const checkTarget = (target) => {
    runAll(target);
    const map = peakfitResults[target];

    // Mandatory gamma regression + perturbed initial values.
    const mand = pfit.cases.filter(c => c.mandatory);
    const mandFails = [];
    const rows = [];
    for (const c of mand) {
      const got = map.get(c.id);
      const sp = got && got.sp;
      if (!sp) { mandFails.push([c.id, "missing", got && got.item && got.item.errors]); continue; }
      const tr = c.true_params;
      const p = sp.peaks && sp.peaks[0];
      const errs = p ? {
        centerAbs: Math.abs(p.center - tr[0]),
        heightRel: Math.abs(p.height - tr[1]) / Math.abs(tr[1]),
        sigmaRel: Math.abs(p.sigma - tr[2]) / Math.abs(tr[2]),
        gammaRel: Math.abs(p.gamma - tr[3]) / Math.abs(tr[3]),
      } : null;
      let maxRes = 0;
      for (let i = 0; i < c.y.length; i++) maxRes = Math.max(maxRes, Math.abs(c.y[i] - sp.predicted[i]));
      const tol = c.mandatoryTolerance;
      const pass = !!errs && sp.status === "ok" && sp.optimizerConverged === true &&
        errs.centerAbs <= tol.center_abs && errs.heightRel <= tol.height_rel &&
        errs.sigmaRel <= tol.sigma_rel && errs.gammaRel <= tol.gamma_rel &&
        maxRes <= tol.max_abs_point_residual &&
        Array.isArray(sp.covariance) && sp.covariance.length === 4;
      if (!pass) mandFails.push([c.id, sp.status, sp.optimizerConverged, errs, maxRes]);
      rows.push({ id: c.id, pass, status: sp.status, iters: sp.iterations, fevals: sp.functionEvaluations, errs, maxRes });
      console.log(`  [${target}] ${c.id} ${pass ? "PASS" : "FAIL"} status=${sp.status} iters=${sp.iterations} fevals=${sp.functionEvaluations} ` +
        `centerAbs=${errs ? errs.centerAbs.toExponential(2) : "?"} heightRel=${errs ? errs.heightRel.toExponential(2) : "?"} ` +
        `sigmaRel=${errs ? errs.sigmaRel.toExponential(2) : "?"} gammaRel=${errs ? errs.gammaRel.toExponential(2) : "?"} maxRes=${maxRes.toExponential(2)}`);
    }
    ok(`${target} 强制 Voigt γ=0.0001/0.01/0.5 精确与 5%/10%/20% 初值 12 组恢复全部达标`, mandFails.length === 0, JSON.stringify(aggFails(mandFails)));

    // Extra fixed-seed cases vs SciPy least_squares reference.
    const extras = pfit.cases.filter(c => !c.mandatory);
    let objFails = 0, predFails = 0, paramFails = 0, rankFails = 0, covAvailFails = 0, covValueFails = 0, covValidityFails = 0, illFails = 0;
    let maxObj = 0, maxPredNorm = 0, maxParamNorm = 0, maxCovAbs = 0, maxCovRel = 0;
    let covCompared = 0, covValidChecked = 0, illCount = 0, boundCount = 0;
    const bad = [];
    for (const c of extras) {
      const got = map.get(c.id);
      const sp = got && got.sp;
      const ex = c.expected;
      if (!sp) { objFails++; bad.push([c.id, "missing spectrum", got && got.item && got.item.errors]); continue; }
      const chiDiff = Math.abs(sp.chiSquare - ex.chi2);
      const chiNorm = chiDiff / (1 + Math.abs(ex.chi2));
      maxObj = Math.max(maxObj, chiNorm);
      if (chiNorm > 1e-8) { objFails++; bad.push([c.id, "chi2", sp.chiSquare, ex.chi2, chiDiff]); }
      let maxPred = 0, maxY = 0;
      for (let i = 0; i < ex.predicted.length; i++) {
        maxPred = Math.max(maxPred, Math.abs(sp.predicted[i] - ex.predicted[i]));
        maxY = Math.max(maxY, Math.abs(c.y[i]));
      }
      const predNorm = maxPred / (1 + maxY);
      maxPredNorm = Math.max(maxPredNorm, predNorm);
      if (predNorm > 1e-5) { predFails++; bad.push([c.id, "predicted", maxPred, predNorm]); }

      const kp = [];
      if (c.baseline === "linear") kp.push(sp.baselineB0, sp.baselineB1);
      for (const p of sp.peaks) {
        if (c.model === "voigt") kp.push(p.center, p.height, p.sigma, p.gamma);
        else kp.push(p.center, p.height, c.model === "gaussian" ? p.sigma : p.gamma);
      }
      const npar = (c.baseline === "linear" ? 2 : 0) + c.peaks * (c.model === "voigt" ? 4 : 3);
      let paramNorm = 0;
      if (!c.ill_conditioned) {
        for (let j = 0; j < kp.length; j++) paramNorm = Math.max(paramNorm, Math.abs(kp[j] - ex.params[j]) / (1 + Math.abs(ex.params[j])));
        maxParamNorm = Math.max(maxParamNorm, paramNorm);
        if (paramNorm > 1e-4) { paramFails++; bad.push([c.id, "params", paramNorm, kp, ex.params]); }
        if (sp.rank !== ex.rank) { rankFails++; bad.push([c.id, "rank", sp.rank, ex.rank]); }
        const exCov = !!ex.cov, gotCov = !!sp.covariance;
        if (exCov !== gotCov) { covAvailFails++; bad.push([c.id, "cov-availability", gotCov, exCov, sp.status, sp.covarianceNote]); }
        if (sp.covariance) {
          const vv = checkCovMatrix(sp.covariance);
          covValidChecked++;
          if (!vv.ok) { covValidityFails++; bad.push([c.id, "cov-validity", vv]); }
          if (ex.cov) {
            covCompared++;
            let maxCD = 0, maxC = 0;
            for (let i = 0; i < ex.cov.length; i++) for (let j = 0; j < ex.cov.length; j++) {
              maxCD = Math.max(maxCD, Math.abs(sp.covariance[i][j] - ex.cov[i][j]));
              maxC = Math.max(maxC, Math.abs(ex.cov[i][j]));
            }
            const covTol = 1e-10 + 1e-6 * maxC;
            maxCovAbs = Math.max(maxCovAbs, maxCD);
            if (maxC > 1e-12) maxCovRel = Math.max(maxCovRel, maxCD / maxC);
            if (maxCD > covTol) { covValueFails++; bad.push([c.id, "cov-value", maxCD, maxC, covTol]); }
          }
        }
        if (ex.bound_active) {
          boundCount++;
          if (sp.status !== "bound-active" || sp.covariance !== null) {
            bad.push([c.id, "bound-status", sp.status, !!sp.covariance]);
          }
        }
      } else {
        illCount++;
        const nonIdent = sp.rank < npar && sp.covariance === null;
        if (!nonIdent) { illFails++; bad.push([c.id, "ill-conditioned-not-reported", sp.rank, npar, sp.status, !!sp.covariance]); }
        console.log(`  [${target}] 病态不可辨识 ${c.id} status=${sp.status} rank(kernel=${sp.rank}, scipy=${ex.rank}) npar=${npar} cov=${sp.covariance ? "some" : "null"} note=${JSON.stringify(sp.covarianceNote)} (参数不可辨识，仅比较目标函数/预测曲线)`);
      }
    }
    console.log(`  [${target}] extra=${extras.length} maxObjNorm=${maxObj.toExponential(3)} maxPredNorm=${maxPredNorm.toExponential(3)} ` +
      `maxParamNorm=${maxParamNorm.toExponential(3)} maxCovAbs=${maxCovAbs.toExponential(3)} maxCovRel=${maxCovRel.toExponential(3)} ` +
      `covCompared=${covCompared} covValidChecked=${covValidChecked} bound=${boundCount} ill=${illCount}`);
    ok(`${target} 额外拟合 objective(χ²) 与 SciPy 对照全部通过`, objFails === 0, JSON.stringify({ objFails, maxObj, bad }));
    ok(`${target} 额外拟合预测曲线与 SciPy 对照全部通过`, predFails === 0, JSON.stringify({ predFails, maxPredNorm, bad }));
    ok(`${target} 额外拟合参数恢复(非病态)与 SciPy 对照全部通过`, paramFails === 0, JSON.stringify({ paramFails, maxParamNorm, bad }));
    ok(`${target} 额外拟合有效秩与协方差可用性/数值与 SciPy SVD 对照全部通过`,
      rankFails === 0 && covAvailFails === 0 && covValueFails === 0, JSON.stringify({ rankFails, covAvailFails, covValueFails, maxCovAbs, maxCovRel, bad }));
    ok(`${target} 报告的有效协方差对称/对角非负/半正定`, covValidityFails === 0, JSON.stringify({ covValidChecked, covValidityFails }));
    ok(`${target} 病态重复峰问题单独报告参数不可辨识且不伪造协方差`, illFails === 0, JSON.stringify({ illCount, illFails, bad }));
    ok(`${target} 触界参数场景状态 bound-active 且协方差不可用`, boundCount >= 1 && !bad.some(x => x[1] === "bound-status"), JSON.stringify({ boundCount, bad }));
  };
  checkTarget("js");
  checkTarget("native");
}

// ---------------------------------------------------------------------------
console.log("\n== D. 协方差有效性与状态分离 ==");
{
  const arr = (a) => "{" + a.map(v => Number(v).toPrecision(17)).join(", ") + "}";
  const xs = [], ys = [];
  for (let i = 0; i <= 100; i++) {
    const x = -5 + 0.1 * i;
    xs.push(x);
    ys.push(2 * Math.exp(-0.5 * x * x));
  }
  const gx = [], gy = [];
  for (let i = 0; i < 61; i++) {
    const x = -3 + 0.1 * i;
    gx.push(x);
    gy.push(0.2 + 2.0 * Math.exp(-0.5 * ((x - 0.4) / 0.5) ** 2));
  }
  const x3 = [-1, 0, 1], y3 = [0.6065306597126334, 1, 0.6065306597126334];

  // Find the bound-active fixture case.
  const boundCase = pfit.cases.find(c => c.id === "r331-089");
  const boundCells = boundCase ? [
    "x = " + arr(boundCase.x),
    "y = " + arr(boundCase.y),
    `r = peakfit[x, y, "${boundCase.options}"]`,
  ] : null;

  const runScenario = (target, name, cells, check) => {
    const req = { op: "run", language: "0.1", cells: cells.map((s, i) => ({ id: "c" + i, source: s })) };
    const res = target === "js" ? jsRequest(req) : batchRequest(req);
    return check(res, name, target);
  };

  for (const target of ["js", "native"]) {
    const statuses = new Set();
    const failures = [];
    const requireNoCov = (sp, label, opt = {}) => {
      if (!sp) { failures.push([label, "missing spectrum"]); return; }
      statuses.add(sp.status);
      if (opt.optimizerConverged !== undefined && sp.optimizerConverged !== opt.optimizerConverged) {
        failures.push([label, "optimizerConverged", sp.optimizerConverged]);
      }
      if (sp.covariance !== null) failures.push([label, "covariance not null"]);
      for (const p of sp.peaks || []) {
        if (p.centerSe !== null || p.heightSe !== null || p.sigmaSe !== null || p.gammaSe !== null) {
          failures.push([label, "peak SE not null"]);
        }
      }
      if (sp.baselineB0Se !== null || sp.baselineB1Se !== null) failures.push([label, "baseline SE not null"]);
      if (!(sp.covarianceNote || "").length) failures.push([label, "empty covarianceNote"]);
      if (!sp.predicted || !sp.residuals) failures.push([label, "diagnostic payload missing"]);
      if (opt.finiteChi && !Number.isFinite(sp.chiSquare)) failures.push([label, "chiSquare not finite"]);
      if (opt.residualsFinite && (!sp.residuals.every(Number.isFinite) || !sp.predicted.every(Number.isFinite))) {
        failures.push([label, "residual/predicted not finite"]);
      }
    };

    // 1) Normal converged full-rank covariance available + `.cov` accessible.
    runScenario(target, "normal", [
      "x = " + arr(gx), "y = " + arr(gy),
      'r = peakfit[x, y, "model=gaussian; peaks=1; baseline=linear; init=0.4,1.9,0.5"]',
      "r.cov", "r.converged", "r.covavailable", "r.hascov",
    ], (res, name) => {
      if (!res.ok) { failures.push(["normal-run", res.errors]); return; }
      const sp = res.results[2].spectrum;
      statuses.add(sp.status);
      if (sp.status !== "ok" || !sp.optimizerConverged || !sp.covariance) failures.push(["normal", sp.status, !!sp.covariance]);
      const vv = sp.covariance ? checkCovMatrix(sp.covariance) : { ok: false };
      if (!vv.ok) failures.push(["normal-cov-invalid", vv]);
      const covRes = res.results[3];
      if (!covRes || !Array.isArray(covRes.shape) || JSON.stringify(covRes.shape) !== JSON.stringify([5, 5])) failures.push(["normal-cov-prop", covRes && covRes.kind, covRes && covRes.shape]);
      if (!(res.results[4].value === true && res.results[5].value === true && res.results[6].value === true)) failures.push(["normal-flags", res.results.slice(4).map(x => x.value)]);
    });

    // 2) max_iter=1 not converged -> strict suppression + .cov diagnostic.
    runScenario(target, "notconv", [
      "x = " + arr(xs), "y = " + arr(ys),
      'r = peakfit[x, y, "model=gaussian; peaks=1; baseline=none; init=0.6,1.6,0.8; max_iter=1"]',
      "r.converged", "r.covavailable", "r.hascov", "r.cov",
    ], (res, name) => {
      const sp = res.results && res.results[2] && res.results[2].spectrum;
      requireNoCov(sp, "notconv", { optimizerConverged: false, finiteChi: true, residualsFinite: true });
      if (sp && sp.status !== "not-converged") failures.push(["notconv-status", sp.status]);
      if (sp && Math.abs(sp.peaks[0].height - 1.5928945469) > 1e-6) failures.push(["notconv-param", sp.peaks[0].height]);
      if (sp && sp.predicted.length !== 101) failures.push(["notconv-pred-len", sp.predicted.length]);
      if (res.ok !== false || !res.errors || !String(res.errors[0].message).includes("没有可用协方差")) failures.push(["notconv-cov-error", res.errors]);
      if (res.results && res.results[3] && res.results[3].value !== false) failures.push(["notconv-converged-prop", res.results[3].value]);
      if (res.results && res.results[4] && res.results[4].value !== false) failures.push(["notconv-covavail-prop", res.results[4].value]);
      if (res.results && res.results[5] && res.results[5].value !== false) failures.push(["notconv-hascov-prop", res.results[5].value]);
    });

    // 3) Two coincident identical peaks -> rank deficient, covariance unavailable.
    runScenario(target, "coincident", [
      "x = " + arr(xs), "y = " + arr(ys),
      'r = peakfit[x, y, "model=gaussian; peaks=2; baseline=none; init=0,0.5,1,0,0.5,1"]',
      "r.cov",
    ], (res) => {
      const sp = res.results && res.results[2] && res.results[2].spectrum;
      requireNoCov(sp, "coincident", { optimizerConverged: true, finiteChi: true, residualsFinite: true });
      if (sp && sp.status !== "rank-deficient") failures.push(["coincident-status", sp.status]);
      if (sp && !sp.covarianceNote.includes("秩亏")) failures.push(["coincident-note", sp.covarianceNote]);
      if (res.ok !== false || !res.errors || !String(res.errors[0].message).includes("没有可用协方差")) failures.push(["coincident-cov-error", res.errors]);
    });

    // 4) Bound-active parameter (fixture r331-089) -> covariance unavailable.
    runScenario(target, "bound", [...boundCells, "r.cov"], (res) => {
      const sp = res.results && res.results[2] && res.results[2].spectrum;
      requireNoCov(sp, "bound", { optimizerConverged: true, finiteChi: true, residualsFinite: true });
      if (sp && sp.status !== "bound-active") failures.push(["bound-status", sp.status]);
      if (sp && !sp.covarianceNote.includes("触界")) failures.push(["bound-note", sp.covarianceNote]);
      if (res.ok !== false || !res.errors || !String(res.errors[0].message).includes("没有可用协方差")) failures.push(["bound-cov-error", res.errors]);
    });

    // 5) Relative/equal weight dof=0 -> no-dof, covariance unavailable.
    runScenario(target, "nodof", [
      "x = " + arr(x3), "y = " + arr(y3),
      'r = peakfit[x, y, "model=gaussian; peaks=1; baseline=none; init=0,1,1"]',
      "r.cov",
    ], (res) => {
      const sp = res.results && res.results[2] && res.results[2].spectrum;
      requireNoCov(sp, "nodof", { optimizerConverged: true, finiteChi: true, residualsFinite: true });
      if (sp && sp.status !== "no-dof") failures.push(["nodof-status", sp.status]);
      if (sp && !sp.covarianceNote.includes("自由度")) failures.push(["nodof-note", sp.covarianceNote]);
    });

    // 6) Absolute weight dof=0, full rank, converged -> covariance allowed.
    runScenario(target, "absdof0", [
      "x = " + arr(x3), "y = " + arr(y3),
      'r = peakfit[x, y, "model=gaussian; peaks=1; baseline=none; init=0,1,1; sigma_y=0.1"]',
      "r.cov", "r.covavailable",
    ], (res) => {
      if (!res.ok) { failures.push(["absdof0-run", res.errors]); return; }
      const sp = res.results[2].spectrum;
      statuses.add(sp.status);
      if (sp.status !== "ok" || !sp.optimizerConverged || !sp.covariance) failures.push(["absdof0", sp.status, !!sp.covariance]);
      if (!sp.peaks.every(p => typeof p.centerSe === "number" && Number.isFinite(p.centerSe))) failures.push(["absdof0-se", sp.peaks]);
      if (sp.covariance && JSON.stringify(res.results[3].shape) !== JSON.stringify([3, 3])) failures.push(["absdof0-cov-shape", res.results[3].shape]);
      if (sp.covariance && !checkCovMatrix(sp.covariance).ok) failures.push(["absdof0-cov-invalid"]);
      if (!(res.results[4].value === true)) failures.push(["absdof0-covavail"]);
    });

    // 7) Numerical failure (non-finite/sigma_y underflow) -> covariance unavailable.
    runScenario(target, "numerical", [
      "x = " + arr(xs), "y = " + arr(ys),
      'r = peakfit[x, y, "model=gaussian; peaks=1; baseline=none; init=0.5,1.5,1.2; sigma_y=1e-300"]',
      "r.converged", "r.covavailable", "r.hascov", "r.cov",
    ], (res) => {
      const sp = res.results && res.results[2] && res.results[2].spectrum;
      requireNoCov(sp, "numerical", { optimizerConverged: false, finiteChi: false, residualsFinite: true });
      if (sp && sp.status !== "numerical-failure") failures.push(["numerical-status", sp.status]);
      if (sp && !Number.isFinite(Number(sp.rss))) failures.push(["numerical-rss", sp.rss]);
      if (res.results && res.results[3] && res.results[3].value !== false) failures.push(["numerical-converged-prop", res.results[3].value]);
      if (res.results && res.results[4] && res.results[4].value !== false) failures.push(["numerical-covavail-prop", res.results[4].value]);
      if (res.results && res.results[5] && res.results[5].value !== false) failures.push(["numerical-hascov-prop", res.results[5].value]);
      if (res.ok !== false || !res.errors || !String(res.errors[0].message).includes("没有可用协方差")) failures.push(["numerical-cov-error", res.errors]);
    });

    for (const reqStatus of ["not-converged", "rank-deficient", "bound-active", "no-dof", "numerical-failure"]) {
      if (!statuses.has(reqStatus)) failures.push(["missing-status", reqStatus]);
    }
    console.log(`  [${target}] covariance scenarios statuses=${JSON.stringify([...statuses])} failures=${failures.length}`);
    ok(`${target} 协方差有效性 7 类场景与全部状态覆盖`, failures.length === 0, JSON.stringify(aggFails(failures)));
  }
}

console.log(`\nR3.3.1 验收汇总: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("失败项: " + failures.join(", "));
  process.exit(1);
}
