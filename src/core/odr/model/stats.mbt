///|
/// Statistics bundle produced by `statistics` (bridge contract; converted
/// into `FitResult` fields by the facade).
pub(all) struct Stats {
  /// Effective rank of the final Jacobian (the RANK, not the deficiency).
  rank : Int32?
  /// Residual variance rss/idf (upstream `rvar`); `None` when the
  /// Jacobian was not evaluated at the final point.
  res_var : Double?
  /// Covariance of the estimated parameters, p x p row-major, NOT scaled
  /// by the residual variance (upstream `vcv` semantics, verified at
  /// odrpack_core.f90:3398-3399); `None` when unavailable.
  cov_beta : FixedArray[Double]?
  /// Standard deviations sqrt(res_var * diag(vcov)) (upstream `sd`
  /// semantics: the residual variance IS included here); `None` when
  /// unavailable.
  sd_beta : FixedArray[Double]?
  /// Explanation when statistics are qualified or unavailable.
  note : String?
}

///|
/// Compute parameter statistics from a finished solve (bridge contract;
/// called by `@api.fit`).
///
/// UPSTREAM: src/odrpack_core.f90:3506-3567 vcv_beta — adapted: the
/// structured QR (lcstep forvcv) is reused from the solver via
/// `SolverOutcome.vcv_r/vcv_jpvt/vcv_kp`; this function performs the
/// upstream tail: dpodi inversion of trans(R)*R, the idf/rvar computation,
/// the pivot-ordered scatter into full-length arrays, `sd = sqrt(rvar*sd)`
/// (residual variance included), and the 1/ssf unscaling.
pub fn statistics(
  problem : @types.Problem,
  outcome : @types.SolverOutcome,
) -> Stats {
  let p = problem.p
  let n = problem.n
  let rank = outcome.rank
  let mut note : String? = None
  let base : Stats = {
    rank,
    res_var: None,
    cov_beta: None,
    sd_beta: None,
    note,
  }
  // Statistics require the final factorization (odrpack.f90:1665-1704
  // redoj path: jacobian + forvcv QR at the returned point).
  let r_in = match outcome.vcv_r {
    Some(r) => r
    None =>
      return {
        ..base,
        note: Some(
          "jacobian was not evaluated at the final point (model rejected it); statistics unavailable",
        ),
      }
  }
  let jpvt = match outcome.vcv_jpvt {
    Some(v) => v
    None =>
      return {
        ..base,
        note: Some("final QR pivot order unavailable; statistics unavailable"),
      }
  }
  let kp = match outcome.vcv_kp {
    Some(v) => v
    None =>
      return {
        ..base,
        note: Some("final QR rank unavailable; statistics unavailable"),
      }
  }
  let jacb_final = match outcome.jacb_final {
    Some(v) => v
    None =>
      return {
        ..base,
        note: Some("final jacobian unavailable; statistics unavailable"),
      }
  }
  // OLS <=> every abscissa fixed (same rule as the solver's job decoding).
  let mut isodr = false
  for i in 0..<n {
    if problem.xfree[i] {
      isodr = true
    }
  }
  // Compact copy of the kp x kp upper triangle for dpodi (column-major,
  // leading dimension kp).
  let r = FixedArray::make(kp * kp, 0.0)
  for j in 0..<kp {
    for i in 0..<(j + 1) {
      r[j * kp + i] = r_in[j * kp + i]
    }
  }
  if kp > 0 {
    // Invert trans(R)*R into the upper half (upstream dpodi job=1).
    @core.dpodi(r, kp, kp)
  }
  // Degrees of freedom: rows with nonzero weighted derivatives
  // (odrpack_core.f90:3524-3531). Weighting by sqrt(wy) > 0 preserves
  // zeroness, so raw derivatives decide.
  let mut idf = 0
  for i in 0..<n {
    let mut rownz = false
    for k in 0..<p {
      if problem.bfree[k] && jacb_final[i * p + k] != 0.0 {
        rownz = true
        break
      }
    }
    if !rownz && isodr {
      match outcome.jacd_final {
        Some(jd) => if problem.xfree[i] && jd[i] != 0.0 { rownz = true }
        None => ()
      }
    }
    if rownz {
      idf += 1
    }
  }
  let rss = outcome.sum_square
  let rvar = if idf > kp {
    idf = idf - kp
    rss / idf.to_double()
  } else {
    idf = 0
    rss
  }
  // Scatter the retained columns back to full parameter order via the
  // pivot vector (upstream 3541-3553). Free-param list in compaction order.
  let free_list : Array[Int32] = []
  for k in 0..<p {
    if problem.bfree[k] {
      free_list.push(k)
    }
  }
  let vcv = FixedArray::make(p * p, 0.0)
  let sd = FixedArray::make(p, 0.0)
  for j in 0..<kp {
    let l = free_list[jpvt[j]]
    sd[l] = r[j * kp + j]
    for i in 0..<(j + 1) {
      let k = free_list[jpvt[i]]
      let v = r[j * kp + i]
      vcv[k * p + l] = v
      vcv[l * p + k] = v
    }
  }
  // sd = sqrt(rvar * diag) (upstream 3554): residual variance included.
  for k in 0..<p {
    sd[k] = (rvar * sd[k]).sqrt()
  }
  // Unscale by the beta scales (upstream 3557-3561; ssf(1) > 0 always
  // holds for the upstream default scaling). Recomputed from beta0 —
  // identical port to the solver's scales.
  let ssf = FixedArray::make(p, 0.0)
  scale_beta(problem.beta0, ssf)
  for k in 0..<p {
    sd[k] = sd[k] / ssf[k]
  }
  for l in 0..<p {
    for k in 0..<p {
      vcv[k * p + l] = vcv[k * p + l] / (ssf[k] * ssf[l])
    }
  }
  // Qualifications (spec: active bounds and rank deficiency must be
  // reported, never hidden).
  let notes : Array[String] = []
  if outcome.stop.rank_deficient {
    notes.push(
      "problem is not full rank at the solution; covariance is based on the \{kp} retained directions",
    )
  }
  if idf == 0 {
    notes.push(
      "degrees of freedom exhausted (idf <= rank); residual variance is the raw rss",
    )
  }
  for k in 0..<p {
    if problem.bfree[k] &&
      (
        outcome.beta[k] == problem.lower[k] ||
        outcome.beta[k] == problem.upper[k]
      ) {
      notes.push(
        "parameter \{k} sits exactly at an active bound; statistics are conditional on the active set",
      )
      break
    }
  }
  note = match notes.length() {
    0 => None
    _ => {
      let mut s = ""
      for i, part in notes {
        if i > 0 {
          s = s + "; "
        }
        s = s + part
      }
      Some(s)
    }
  }
  { rank, res_var: Some(rvar), cov_beta: Some(vcv), sd_beta: Some(sd), note, }
}
