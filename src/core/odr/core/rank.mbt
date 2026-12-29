///|
/// Rank and condition diagnostics matching the ODRPACK95 conventions.
///
/// Upstream makes every rank decision in `lcstep`
/// (src/odrpack_core.f90:3307-3322) from the pivoted QR factor of the
/// (scaled, transformed) parameter Jacobian `tfjacb`. The exact contract,
/// reproduced here:
///
/// 1. `dqrdc` factorizes the `n*q x kp` matrix (pivoted when the
///    Levenberg parameter alpha is zero, which is the MoonODR 0.1 path);
///    `dqrsl` with `job = 1000` applies `Q^T` to the residual vector.
/// 2. Starting from `kp = npp` (the number of estimable parameter
///    columns), loop: estimate `rcond` of the leading `kp x kp` upper
///    triangle with `dtrco` (upper, job = 1). While `rcond <= epsfcn`,
///    drop the column at `argmax |z|` (the approximate null vector)
///    using `dchex` (left circular shift, job = 2) applied to the factor
///    AND to the `Q^T f` vector, rotate `jpvt(imax..kp)` left by one,
///    and decrement `kp`. Stop at the first `rcond > epsfcn`.
/// 3. The reported rank pair is:
///    - `kp`: the number of retained columns (the numerical rank);
///    - `irank = npp - kp`: the rank DEFICIENCY — this is the upstream
///      `irank` reported by the solver (`ws%irank`,
///      src/odrpack_core.f90:3321) and printed as "rank deficiency" in
///      the reports (src/odrpack_reports.f90:1081); it maps to the
///      tens digit of the upstream `info` code (`rank_deficient` in
///      `@types.StopReason`).
///    - `rcond`: the LAST dtrco estimate, i.e. the reciprocal condition
///      of the retained `kp x kp` triangle (when `kp = 0` the loop never
///      recomputes it; upstream then reports `rcond = 1` for the
///      nothing-to-estimate fallback, src/odrpack_core.f90:566).
///
/// Tolerance convention (`epsfcn`, upstream "function's precision"):
/// upstream passes `ws%eta` (src/odrpack.f90:1437), initialized to
/// machine epsilon `epsmac = epsilon(zero) = 2.22e-16`
/// (src/odrpack.f90:2112) and possibly raised to `max(epsmac,
/// 10**(-ndigit))` or to the noise estimate from `eta_fcn`
/// (src/odrpack_core.f90:838-839: `eta = epsmac` baseline). The same
/// `epsfcn` also scales the gradient test
/// (`gradmax = sqrt(epsfcn)*norm2(f)`, src/odrpack_core.f90:640).
/// MoonODR callers should therefore pass `@core.epsmac()` for a
/// full-precision model and a larger value when the model is known to be
/// noisy; the routine never widens the tolerance internally.
///
/// After a drop loop with `kp < npp`, the back-substitution that finishes
/// the step is `dtrsl` on the retained triangle
/// (src/odrpack_core.f90:3327-3339), which the solver performs itself.

///|
/// Rank diagnostic returned by `qr_rank_drop`.
pub(all) struct RankInfo {
  /// Number of retained (numerically independent) columns after the drop
  /// loop; equals `npp - irank`.
  kp : Int32
  /// Rank DEFICIENCY in the upstream sense: `npp - kp` (upstream `irank`).
  irank : Int32
  /// Last `dtrco` reciprocal-condition estimate of the retained leading
  /// `kp x kp` triangle; `> epsfcn` unless `kp = 0` (then the loop never
  /// ran past the initial state and this is the pre-loop value below).
  rcond : Double
}

///|
/// UPSTREAM: src/odrpack_core.f90:3307-3322 lcstep rank-elimination loop —
/// kept (extracted verbatim from the upstream inline loop)
///
/// Repairs rank deficiency of a pivoted QR factor in place, exactly as the
/// upstream trust-region step does. Input: the factor in `x` (column-major,
/// `n` rows, leading dimension `ldx`; `dqrdc` output with the leading
/// `kp_in x kp_in` triangle holding R), its `qraux` (used as the rotation
/// cosine scratch, upstream passes `qraux` itself), `swork` (length >= p,
/// sine scratch, upstream `wrk3`), the pivot vector `jpvt` (length >=
/// kp_in, from `dqrdc`), and the tolerance `epsfcn` (see the module
/// documentation; callers typically pass `epsmac()`).
///
/// When `z` is given (an `n x nz` column-major matrix with leading
/// dimension `ldz`, upstream the `Q^T f` vector with `nz = 1`), the
/// exchange rotations are applied to it as well, keeping it consistent
/// with the permuted factor.
///
/// Mutates `x` (columns exchanged), `jpvt` (dropped columns moved to the
/// end, upstream `cshift`), `qraux`/`swork` (scratch) and `z` if present.
/// Returns the resulting `kp`, the deficiency `irank = kp_in - kp`, and
/// the last `rcond` estimate (initialized to 1.0 when `kp_in <= 0`,
/// matching the upstream nothing-to-estimate fallback).
pub fn qr_rank_drop(
  x : FixedArray[Double],
  ldx : Int32,
  kp_in : Int32,
  jpvt : FixedArray[Int32],
  qraux : FixedArray[Double],
  swork : FixedArray[Double],
  z~ : FixedArray[Double]? = None,
  ldz~ : Int32 = 0,
  nz~ : Int32 = 0,
  epsfcn~ : Double,
) -> RankInfo {
  let one = 1.0
  let mut kp = kp_in
  let mut rcond = one
  while kp >= 1 {
    let est = dtrco(x, ldx, kp)
    rcond = est.rcond
    // Upstream: `if (.not. rcond <= epsfcn) exit` — keep the factor as
    // soon as the retained triangle is numerically full rank.
    if !(rcond <= epsfcn) {
      break
    }
    // IMAX is the column to remove: first index of the largest component
    // of the approximate null vector (1-based, ties keep the earliest).
    let mut imax = 1
    let mut best = est.z[0].abs()
    for i in 1..<kp {
      let mag = est.z[i].abs()
      if mag > best {
        best = mag
        imax = i + 1
      }
    }
    if imax != kp {
      dchex(x, ldx, kp, imax, kp, qraux, swork, 2, z~, ldz~, nz~)
      // kpvt(imax:kp) = cshift(kpvt(imax:kp), 1): left circular shift.
      let first = jpvt[imax - 1]
      for i in imax..<kp {
        jpvt[i - 1] = jpvt[i]
      }
      jpvt[kp - 1] = first
    }
    kp = kp - 1
  }
  { kp, irank: kp_in - kp, rcond, }
}
