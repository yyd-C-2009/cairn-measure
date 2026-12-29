///|
/// UPSTREAM: src/odrpack_core.f90:1443-1477 hstep — kept
/// Relative step size for finite-difference derivatives. `stp` is the
/// user-supplied relative-step override (upstream `stpb`/`stpd`); MoonODR
/// 0.1 exposes no step-override option, so an all-zero (absent) array
/// selects the upstream defaults: forward `10^(-|neta|/2 - 2)`, central
/// `10^(-|neta|/3)`.
fn hstep(itype : Int32, neta : Int32) -> Double {
  if itype == 0 {
    // Default forward finite-difference step size.
    @math.pow(10.0, -neta.abs().to_double() / 2.0 - 2.0)
  } else {
    // Default central finite-difference step size.
    @math.pow(10.0, -neta.abs().to_double() / 3.0)
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:1479-1503 typical_size — kept (beta case)
/// Typical size of the k-th unknown beta, used for step sizes. `scl` is
/// the beta scale array (upstream `ssf`); the upstream scalar-broadcast
/// conventions do not apply because MoonODR always builds per-element
/// scales.
fn typical_size_beta(betak : Double, ssfk : Double) -> Double {
  if betak != 0.0 {
    betak.abs()
  } else {
    1.0 / ssfk
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:1479-1503 typical_size — kept (x case)
/// Typical size of `xplusd_i` used for abscissa step sizes; `tti` is the
/// delta scale of point i.
fn typical_size_x(xplusdi : Double, tti : Double) -> Double {
  if xplusdi != 0.0 {
    xplusdi.abs()
  } else {
    1.0 / tti
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:665-688 derstep — kept
/// Step size for forward (itype = 0) and central (itype = 1) differences
/// with respect to the k-th parameter.
fn derstep(
  itype : Int32,
  betak : Double,
  ssfk : Double,
  neta : Int32,
) -> Double {
  let sgn = if betak < 0.0 { -1.0 } else { 1.0 }
  sgn * typical_size_beta(betak, ssfk) * hstep(itype, neta)
}

///|
/// Baseline model values at (beta, xs), recomputed inside the providers.
/// Upstream reuses the workspace's current `fn` buffer for the difference
/// quotient; the provider interface (bridge contract) carries no baseline,
/// so the model layer re-evaluates it (documented nfev divergence: the
/// extra sweep is not counted in `nfev`).
fn model_baseline(
  model : @types.ModelFn,
  beta : FixedArray[Double],
  xs : FixedArray[Double],
) -> FixedArray[Double] {
  let n = xs.length()
  FixedArray::makei(n, fn(i) { model(xs[i], beta) })
}

///|
/// Detect a non-finite value anywhere in `v` (provider failure signal).
fn any_nonfinite(v : FixedArray[Double]) -> Bool {
  for x in v {
    if x.is_nan() || x.is_inf() {
      return true
    }
  }
  false
}
