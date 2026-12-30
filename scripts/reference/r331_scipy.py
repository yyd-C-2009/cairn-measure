#!/usr/bin/env python3
"""Generate independent R3.3.1 numerical reference fixtures with SciPy/NumPy.

No MoonBit output is used anywhere in this script.  Python is only a
development-time reference generator; the MoonBit and Node acceptance suites
consume the committed JSON fixtures without Python installed.
"""
from __future__ import annotations

import json
import math
import platform
import sys
from pathlib import Path

import numpy as np
import scipy
from scipy.optimize import least_squares
from scipy.special import voigt_profile, wofz

try:
    import mpmath as mp
    MPMATH_VERSION = mp.__version__
except Exception:  # pragma: no cover - optional high precision reference
    mp = None
    MPMATH_VERSION = None

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tests" / "fixtures" / "r331"
OUT.mkdir(parents=True, exist_ok=True)

SEED_ROOT = 331000
META = {
    "generator": "scripts/reference/r331_scipy.py",
    "python": platform.python_version(),
    "numpy": np.__version__,
    "scipy": scipy.__version__,
    "mpmath": MPMATH_VERSION,
    "seed": SEED_ROOT,
    "note": "References are computed independently with SciPy/NumPy/mpmath; no MoonBit output is used.",
}


def dump(name: str, obj) -> None:
    p = OUT / name
    p.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print("wrote", p, p.stat().st_size, "bytes")


# ---------------------------------------------------------------------------
# 1. Faddeeva w(z) reference grid (>= 10000 points)
# ---------------------------------------------------------------------------
def build_faddeeva() -> dict:
    xs = np.arange(601) / 100.0
    ys = [1e-9, 1e-4, 0.01, 0.1, 0.5, 1.0, 2.5, 10.0]
    groups, xarr, yarr = [], [], []

    def add(x, y, group):
        xarr.append(float(x))
        yarr.append(float(y))
        groups.append(group)

    # Mandatory independent-audit grid: 601 * 8 = 4808 points.
    for x in xs:
        for y in ys:
            add(x, y, "audit")

    # Real axis, including far field and exact boundaries.
    real_x = set(np.round(np.arange(-10.0, 10.0001, 0.02), 12).tolist())
    real_x.update([-1000.0, -500.0, -200.0, -100.0, -50.0, -25.0, -20.0, -15.0,
                   -12.0, -11.0, -10.0, -9.0, -8.0, -7.0, -6.0, -5.0, -4.0, -3.0,
                   -2.5, -2.0, -1.6, -1.5, -1.4, -1.0, -0.5, -0.1, 0.0, 0.1, 0.5,
                   1.0, 1.4, 1.5, 1.6, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0,
                   10.0, 11.0, 12.0, 15.0, 20.0, 25.0, 50.0, 100.0, 200.0, 500.0,
                   1000.0])
    for x in sorted(real_x):
        add(x, 0.0, "real_axis")

    # Negative real part with several positive imaginary parts.
    neg_x = np.round(np.arange(-6.0, 0.0001, 0.05), 12)
    neg_ys = [1e-14, 1e-12, 1e-10, 1e-8, 1e-6, 1e-4, 1e-2, 0.1, 1.0, 10.0, 100.0, 1000.0]
    for x in neg_x:
        for y in neg_ys:
            add(x, y, "negative_real")

    # Algorithm region boundaries |z| = 1.5 and |z| = 10 (including seams).
    seam_r = [1.5 * (1.0 - 1e-9), 1.5 - 1e-5, 1.5, 1.5 + 1e-5, 1.5 * (1.0 + 1e-9),
              10.0 * (1.0 - 1e-9), 10.0 - 1e-4, 10.0, 10.0 + 1e-4, 10.0 * (1.0 + 1e-9)]
    seam_y = [0.0, 1e-14, 1e-12, 1e-10, 1e-8, 1e-6, 1e-4, 1e-2, 0.1, 0.5, 1.0, 2.5, 5.0, 9.9]
    for r in seam_r:
        for y in seam_y:
            if y <= r:
                x = math.sqrt(max(0.0, r * r - y * y))
                add(x, y, "boundary")
    for bx in [1.4999, 1.5, 1.5001, -1.4999, -1.5, -1.5001,
               9.9999, 10.0, 10.0001, -9.9999, -10.0, -10.0001]:
        for by in seam_y[:8]:
            add(bx, by, "boundary")

    # Far field.
    far_x = [10.0, 11.0, 12.0, 15.0, 20.0, 25.0, 50.0, 100.0, 200.0, 500.0, 1000.0]
    cover_y = [0.0, 1e-14, 1e-12, 1e-10, 1e-8, 1e-6, 1e-4, 1e-2, 0.1, 1.0, 10.0, 100.0, 1000.0]
    for x in far_x:
        for y in cover_y:
            add(x, y, "far_field")
    for x in np.geomspace(10.0, 1000.0, 80):
        for y in [1e-12, 1e-8, 1e-4, 0.01, 1.0, 10.0]:
            add(float(x), y, "far_field")

    # Random logarithmic grid (fixed seed).
    rng = np.random.default_rng(SEED_ROOT + 1)
    for i in range(3500):
        x = float(10.0 ** rng.uniform(-3.0, 3.0))
        y = float(10.0 ** rng.uniform(-14.0, 3.0))
        if i % 5 == 0:
            x = -x
        add(x, y, "random_log")

    assert len(xarr) >= 10000, len(xarr)
    z = np.asarray(xarr) + 1j * np.asarray(yarr)
    w = wofz(z)
    return {
        "meta": dict(META, totalPoints=len(xarr), auditPoints=4808,
                     toleranceAbs=5e-14, toleranceRelWeight=5e-12,
                     relativeThreshold=1e-8,
                     definition="w(z)=exp(-z^2)*erfc(-i*z) via scipy.special.wofz"),
        "x": xarr,
        "y": yarr,
        "re": [float(v) for v in w.real],
        "im": [float(v) for v in w.imag],
        "group": groups,
    }


# ---------------------------------------------------------------------------
# 2. Voigt normalized shape, FWHM, area and derivatives
# ---------------------------------------------------------------------------
def mp_faddeeva(z):
    if mp is None:
        raise RuntimeError("mpmath required for high-precision derivative reference")
    z = mp.mpc(z)
    if abs(z) <= 30:
        return mp.exp(-z * z) * mp.erfc(-1j * z)
    # High-precision asymptotic expansion beyond |z|=30 (no cancellation).
    inv2z2 = mp.mpf(1) / (2 * z * z)
    term = mp.mpc(1)
    s = term
    for n in range(0, 400):
        nxt = term * (2 * n + 1) * inv2z2
        if abs(nxt) > abs(term):
            break
        term = nxt
        s += term
        if abs(term) <= abs(s) * mp.mpf('1e-55'):
            break
    return 1j / mp.sqrt(mp.pi) / z * s


def mp_voigt_derivs(dx, sigma, gamma):
    if mp is None:
        raise RuntimeError("mpmath required")
    mp.mp.dps = 55
    dx = mp.mpf(repr(float(dx)))
    sigma = mp.mpf(repr(float(sigma)))
    gamma = mp.mpf(repr(float(gamma)))
    sqrt2 = mp.sqrt(2)
    inv_ss = 1 / (sigma * sqrt2)
    z = mp.mpc(dx * inv_ss, gamma * inv_ss)
    z0 = mp.mpc(0, gamma * inv_ss)
    w = mp_faddeeva(z)
    w0 = mp_faddeeva(z0)
    wp = -2 * z * w + 2j / mp.sqrt(mp.pi)
    wp0 = -2 * z0 * w0 + 2j / mp.sqrt(mp.pi)
    g = mp.re(w)
    g0 = mp.re(w0)
    dg_dx = mp.re(wp) * inv_ss
    dg_dsigma = -(mp.re(wp) * mp.re(z) - mp.im(wp) * mp.im(z)) / sigma
    dg_dgamma = -mp.im(wp) * inv_ss
    dg0_dsigma = mp.im(wp0) * mp.im(z0) / sigma
    dg0_dgamma = -mp.im(wp0) * inv_ss
    shape = g / g0
    d_dx = dg_dx / g0
    d_dsigma = dg_dsigma / g0 - (g / (g0 * g0)) * dg0_dsigma
    d_dgamma = dg_dgamma / g0 - (g / (g0 * g0)) * dg0_dgamma
    return float(shape), float(d_dx), float(d_dsigma), float(d_dgamma)


def voigt_norm_ref(dx, sigma, gamma):
    return float(voigt_profile(dx, sigma, gamma) / voigt_profile(0.0, sigma, gamma))


def voigt_fwhm_ref(sigma, gamma):
    lo, hi = 0.0, 4.0 * (sigma + gamma) + 1e-12
    while voigt_profile(hi, sigma, gamma) / voigt_profile(0.0, sigma, gamma) > 0.5:
        hi *= 2.0
    for _ in range(160):
        mid = 0.5 * (lo + hi)
        if voigt_profile(mid, sigma, gamma) / voigt_profile(0.0, sigma, gamma) > 0.5:
            lo = mid
        else:
            hi = mid
    # half-width root -> full width at half maximum
    return lo + hi


def build_voigt() -> dict:
    ratios = [1e-8, 1e-6, 1e-4, 1e-2, 0.1, 1.0, 10.0, 100.0, 1e4, 1e6]
    tvals = [-6.0, -3.0, -1.0, -0.3, -0.05, 0.0, 0.05, 0.3, 1.0, 3.0, 6.0]
    cases = []
    specs = [(1.0, r, r) for r in ratios]
    # Scale-invariance checks at non-unit sigma.
    for r in [1e-4, 1.0, 1e4]:
        specs.append((0.7, r, 0.7 * r))
    for sigma, ratio, gamma in specs:
        width_scale = sigma + gamma
        xs = [t * width_scale for t in tvals]
        shapes = [voigt_norm_ref(x, sigma, gamma) for x in xs]
        d_dx, d_dsigma, d_dgamma = [], [], []
        shape_center = None
        for x in xs:
            sh, gx, gs, gg = mp_voigt_derivs(x, sigma, gamma)
            if shape_center is None and abs(x) < 1e-300:
                shape_center = sh
            d_dx.append(sigma * gx)      # dimensionless
            d_dsigma.append(sigma * gs)  # dimensionless
            d_dgamma.append(sigma * gg)  # dimensionless
        cases.append({
            "sigma": sigma,
            "gamma": gamma,
            "ratio": ratio,
            "xs": xs,
            "shape": shapes,
            "fwhm": voigt_fwhm_ref(sigma, gamma),
            "area": 1.0 / float(voigt_profile(0.0, sigma, gamma)),
            "center": 1.0,
            "d_dx_dimless": d_dx,
            "d_dsigma_dimless": d_dsigma,
            "d_dgamma_dimless": d_dgamma,
        })
    return {
        "meta": dict(META,
                     ratios=[1e-8, 1e-6, 1e-4, 1e-2, 0.1, 1.0, 10.0, 100.0, 1e4, 1e6],
                     derivativeDefinition="dimensionless: sigma*dshape/dx, sigma*dshape/dsigma, sigma*dshape/dgamma (sigma=1 for main ratio grid)"),
        "cases": cases,
    }


# ---------------------------------------------------------------------------
# 3. Peak-fit reference cases (SciPy least_squares)
# ---------------------------------------------------------------------------
MODEL_STRIDE = {"gaussian": 3, "lorentzian": 3, "voigt": 4}


def model_eval(p, x, model, npeaks, has_linear):
    p = np.asarray(p, dtype=float)
    x = np.asarray(x, dtype=float)
    if has_linear:
        val = np.full_like(x, p[0]) + p[1] * x
        off = 2
    else:
        val = np.zeros_like(x)
        off = 0
    stride = MODEL_STRIDE[model]
    for k in range(npeaks):
        b = off + k * stride
        c = p[b]
        h = p[b + 1]
        if model == "gaussian":
            s = p[b + 2]
            val = val + h * np.exp(-0.5 * ((x - c) / s) ** 2)
        elif model == "lorentzian":
            g = p[b + 2]
            val = val + h / (1.0 + ((x - c) / g) ** 2)
        else:
            s = p[b + 2]
            g = p[b + 3]
            sqrt2 = math.sqrt(2.0)
            z = ((x - c) + 1j * g) / (s * sqrt2)
            z0 = 1j * g / (s * sqrt2)
            g0 = np.real(wofz(z0))
            val = val + h * (np.real(wofz(z)) / g0)
    return val


def model_lower_bounds(model, npeaks, has_linear, xscale):
    npar = (2 if has_linear else 0) + npeaks * MODEL_STRIDE[model]
    lb = np.full(npar, -np.inf)
    ub = np.full(npar, np.inf)
    eps = 1e-8 * xscale + 1e-12
    off = 2 if has_linear else 0
    stride = MODEL_STRIDE[model]
    for k in range(npeaks):
        b = off + k * stride
        if model == "voigt":
            lb[b + 2] = eps
            lb[b + 3] = eps
        else:
            lb[b + 2] = eps
    return lb, ub


def fit_reference(case):
    x = np.asarray(case["x"], dtype=float)
    y = np.asarray(case["y"], dtype=float)
    model = case["model"]
    npeaks = case["peaks"]
    has_linear = case["baseline"] == "linear"
    init = np.asarray(case["init"], dtype=float)
    sigma_y = case.get("sigma_y")
    xscale = float(x[-1] - x[0]) if x[-1] > x[0] else 1.0
    lb, ub = model_lower_bounds(model, npeaks, has_linear, xscale)

    def residual(p):
        pred = model_eval(p, x, model, npeaks, has_linear)
        r = y - pred
        if sigma_y is not None:
            r = r / float(sigma_y)
        return r

    res = least_squares(
        residual, init, bounds=(lb, ub), method="trf",
        xtol=1e-13, ftol=1e-13, gtol=1e-13, max_nfev=4000, x_scale="jac",
    )
    p = res.x
    pred = model_eval(p, x, model, npeaks, has_linear)
    raw_res = y - pred
    rss = float(np.sum(raw_res ** 2))
    chi2 = float(np.sum(res.fun ** 2))
    m = len(x)
    npar = len(p)
    dof = m - npar
    # Rank via SVD of column-normalised residual Jacobian (same scale-free rule
    # as the kernel's 1e-10 relative pivot tolerance).
    J = np.asarray(res.jac, dtype=float)
    norms = np.linalg.norm(J, axis=0)
    Jn = np.zeros_like(J)
    for j in range(npar):
        if norms[j] > 0:
            Jn[:, j] = J[:, j] / norms[j]
    if np.all(Jn == 0):
        rank = 0
    else:
        sv = np.linalg.svd(Jn, compute_uv=False)
        rank = int(np.sum(sv > 1e-10 * sv[0]))
    bound_flags = [
        bool(np.isfinite(lb[j]) and p[j] <= lb[j] * (1.0 + 1e-7) + 1e-15)
        for j in range(npar)
    ]
    bound_active = any(bound_flags)
    cov = None
    if rank == npar and not bound_active and (sigma_y is not None or dof > 0):
        # Independent SVD covariance in original parameter coordinates.
        U, svals, Vt = np.linalg.svd(J, full_matrices=False)
        if np.all(svals > 0):
            cov0 = Vt.T @ np.diag(1.0 / (svals ** 2)) @ Vt
            factor = 1.0 if sigma_y is not None else rss / dof
            cov_arr = cov0 * factor
            if np.all(np.isfinite(cov_arr)):
                cov = [[float(v) for v in row] for row in cov_arr]
    return {
        "params": [float(v) for v in p],
        "chi2": chi2,
        "rss": rss,
        "dof": dof,
        "rank": rank,
        "cov": cov,
        "bound_active": bound_active,
        "bound_flags": bound_flags,
        "predicted": [float(v) for v in pred],
        "success": bool(res.success),
        "status": int(res.status),
        "nfev": int(res.nfev),
    }


def opts_from_case(case):
    parts = [
        f"model={case['model']}",
        f"peaks={case['peaks']}",
        f"baseline={case['baseline']}",
    ]
    off = 2 if case["baseline"] == "linear" else 0
    init_peaks = case["init"][off:]
    parts.append("init=" + ",".join(repr(float(v)) for v in init_peaks))
    if case["baseline"] == "linear":
        parts.append("init_baseline=" + ",".join(repr(float(v)) for v in case["init"][:2]))
    if case.get("sigma_y") is not None:
        parts.append("sigma_y=" + repr(float(case["sigma_y"])))
    parts.append("tol=1e-10")
    parts.append("max_iter=200")
    return "; ".join(parts)


def make_case(cid, category, model, npeaks, baseline, x, p_true, p0,
              sigma_y=None, noisy=False, noise_sigma=0.0, seed=None, ill=False):
    y = model_eval(p_true, x, model, npeaks, baseline == "linear")
    if noisy:
        rng = np.random.default_rng(seed)
        y = y + rng.normal(0.0, noise_sigma, len(x))
    case = {
        "id": cid,
        "category": category,
        "model": model,
        "peaks": npeaks,
        "baseline": baseline,
        "x": [float(v) for v in x],
        "y": [float(v) for v in y],
        "init": [float(v) for v in p0],
        "true_params": [float(v) for v in p_true],
        "sigma_y": float(sigma_y) if sigma_y is not None else None,
        "noisy": bool(noisy),
        "noise_sigma": float(noise_sigma) if noisy else 0.0,
        "seed": int(seed) if seed is not None else None,
        "ill_conditioned": bool(ill),
    }
    case["options"] = opts_from_case(case)
    return case


def random_case(idx, model, *, noisy, sigma_mode, ill=False):
    rng = np.random.default_rng(SEED_ROOT + 100 + idx)
    n = [61, 81, 101][idx % 3]
    x = np.linspace(-4.0, 4.0, n)
    has_linear = (idx % 2 == 0)
    npeaks = 1 if idx % 5 in (0, 1) else (2 if idx % 5 in (2, 3) else 3)
    stride = MODEL_STRIDE[model]
    p_true = []
    if has_linear:
        p_true += [float(rng.uniform(0.15, 0.45)), float(rng.uniform(-0.03, 0.03))]
    if ill:
        npeaks = 2
        model = "voigt" if model == "voigt" else model
        c = 0.0
        h = 1.4
        if model == "voigt":
            peak = [c, h, float(rng.uniform(0.3, 0.45)), float(rng.uniform(0.18, 0.28))]
        else:
            peak = [c, h, float(rng.uniform(0.35, 0.55))]
        for _ in range(2):
            p_true += peak
    else:
        centers = np.linspace(-1.8, 1.8, npeaks) + rng.uniform(-0.18, 0.18, npeaks)
        for k in range(npeaks):
            h = float(rng.uniform(0.7, 2.0))
            if model == "gaussian":
                p_true += [float(centers[k]), h, float(rng.uniform(0.25, 0.55))]
            elif model == "lorentzian":
                p_true += [float(centers[k]), h, float(rng.uniform(0.18, 0.45))]
            else:
                p_true += [float(centers[k]), h, float(rng.uniform(0.25, 0.5)),
                           float(rng.uniform(0.06, 0.30))]
    p_true = np.asarray(p_true, dtype=float)
    off = 2 if has_linear else 0
    p0 = p_true.copy()
    if has_linear:
        p0[0] += rng.uniform(-0.03, 0.03)
        p0[1] += rng.uniform(-0.005, 0.005)
    for k in range(npeaks):
        b = off + k * stride
        p0[b] += rng.uniform(-0.08, 0.08) * 0.5
        p0[b + 1] *= 1.0 + rng.uniform(-0.08, 0.08)
        if model == "voigt":
            p0[b + 2] *= 1.0 + rng.uniform(-0.08, 0.08)
            p0[b + 3] *= 1.0 + rng.uniform(-0.08, 0.08)
        else:
            p0[b + 2] *= 1.0 + rng.uniform(-0.08, 0.08)
    noise_sigma = float(rng.uniform(0.006, 0.025)) if noisy else 0.0
    sigma_y = noise_sigma if (noisy and sigma_mode == "absolute") else None
    if has_linear and not ill:
        baseline = "linear"
    else:
        baseline = "linear" if has_linear else "none"
    cat = "ill_conditioned" if ill else (
        ("noisy_absolute" if sigma_mode == "absolute" else "noisy_equal") if noisy else f"{model}_{npeaks}peak"
    )
    return make_case(f"r331-{idx:03d}", cat, model, npeaks, baseline, x, p_true, p0,
                     sigma_y=sigma_y, noisy=noisy, noise_sigma=noise_sigma,
                     seed=(SEED_ROOT + 100 + idx) if noisy else None, ill=ill)


def build_peakfit() -> dict:
    mandatory = []
    xm = np.arange(-50.0, 51.0) / 10.0
    for gamma in [0.0001, 0.01, 0.5]:
        peak0 = float(voigt_profile(0.0, 1.0, gamma))
        y = np.array([voigt_profile(v, 1.0, gamma) / peak0 for v in xm])
        true_p = [0.0, 1.0, 1.0, float(gamma)]
        inits = [("exact", [0.0, 1.0, 1.0, float(gamma)])]
        for pct in [5, 10, 20]:
            f = pct / 100.0
            inits.append((f"pct{pct}", [f * 1.0, 1.0 * (1 + f), 1.0 * (1 - f), gamma * (1 + f)]))
        for tag, p0 in inits:
            cid = f"mandatory-voigt-gamma{gamma:g}-{tag}"
            case = make_case(cid, "mandatory_voigt", "voigt", 1, "none", xm, true_p, p0,
                             sigma_y=None, noisy=False, seed=None, ill=False)
            case["mandatory"] = True
            case["mandatoryTolerance"] = {
                "center_abs": 1e-8,
                "height_rel": 1e-8,
                "sigma_rel": 1e-8,
                "gamma_rel": 1e-5,
                "max_abs_point_residual": 1e-9,
            }
            case["true_gamma"] = float(gamma)
            mandatory.append(case)

    extra = []
    idx = 0
    # Deterministic coverage: Gaussian/Lorentzian/Voigt single & multi-peak,
    # linear background, noise-free and noisy, equal and absolute weights.
    plans = []
    for i in range(15):
        plans.append(("gaussian", {"noisy": False, "sigma_mode": None}))
    for i in range(15):
        plans.append(("lorentzian", {"noisy": False, "sigma_mode": None}))
    for i in range(30):
        plans.append(("voigt", {"noisy": False, "sigma_mode": None}))
    for i in range(30):
        m = ["gaussian", "lorentzian", "voigt"][i % 3]
        plans.append((m, {"noisy": True, "sigma_mode": "equal"}))
    for i in range(25):
        m = ["gaussian", "lorentzian", "voigt"][i % 3]
        plans.append((m, {"noisy": True, "sigma_mode": "absolute"}))
    for i in range(5):
        m = ["gaussian", "voigt", "lorentzian", "voigt", "gaussian"][i]
        plans.append((m, {"noisy": False, "sigma_mode": None, "ill": True}))
    for model, kw in plans:
        case = random_case(idx, model, **kw)
        extra.append(case)
        idx += 1

    all_cases = mandatory + extra
    for case in extra:
        case["expected"] = fit_reference(case)
    for case in mandatory:
        case["expected"] = fit_reference(case)
    return {
        "meta": dict(META, totalCases=len(all_cases), mandatoryCases=len(mandatory),
                     extraCases=len(extra),
                     noisyCases=sum(1 for c in extra if c["noisy"])),
        "cases": all_cases,
    }


def main():
    dump("faddeeva.json", build_faddeeva())
    dump("voigt.json", build_voigt())
    dump("peakfit.json", build_peakfit())


if __name__ == "__main__":
    main()
