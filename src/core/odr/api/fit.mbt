///|
/// Copy a fixed buffer into a fresh owned array (contract: returned arrays
/// never share storage with the solver workspace).
fn to_owned(a : FixedArray[Double]) -> Array[Double] {
  let out : Array[Double] = []
  for i in 0..<a.length() {
    out.push(a[i])
  }
  out
}

///|
/// Fit an explicit single-covariate weighted ODR/OLS model.
///
/// MoonODR 0.1 public entry point. Pipeline: validate and prepare
/// (`@model.prepare_problem`), solve (`@solver.solve`, never raises),
/// statistics (`@model.statistics`), convert to `FitResult`. Semantics
/// follow ODRPACK95 v3.5.1 explicit ODR with per-point inverse-variance
/// weights; see `src/types` for the full data contract.
pub fn fit(
  model : @types.ModelFn,
  x : Array[Double],
  y : Array[Double],
  beta0 : Array[Double],
  options~ : @types.Options = @types.Options::default_options(),
) -> Result[@types.FitResult, @types.FitError] {
  let problem = match @model.prepare_problem(model, x, y, beta0, options) {
    Ok(problem) => problem
    Err(e) => return Err(e)
  }
  let outcome = @solver.solve(problem)
  if !outcome.has_finite {
    return Err(
      ModelFailure(
        "model produced no finite evaluation (even the initial point was rejected)",
      ),
    )
  }
  let stats = @model.statistics(problem, outcome)
  let stop = outcome.stop
  Ok({
    beta: to_owned(outcome.beta),
    delta: to_owned(outcome.delta),
    eps: to_owned(outcome.eps),
    xplusd: to_owned(outcome.xplusd),
    yest: to_owned(outcome.yest),
    sum_square: outcome.sum_square,
    sum_square_delta: outcome.sum_square_delta,
    sum_square_eps: outcome.sum_square_eps,
    niter: outcome.niter,
    nfev: outcome.nfev,
    njev: outcome.njev,
    stop,
    info: stop.to_info(),
    // Binding convention (odr.py:603): success = info < 4. Questionable
    // results (rank deficiency, model rejection, numerical error) raise
    // the info code above 4 and therefore count as not-success, while
    // the usable solution and diagnostics are still returned.
    success: stop.to_info() < 4,
    rank: stats.rank,
    res_var: stats.res_var,
    cov_beta: match stats.cov_beta {
      Some(v) => Some(to_owned(v))
      None => None
    },
    sd_beta: match stats.sd_beta {
      Some(v) => Some(to_owned(v))
      None => None
    },
    stats_note: stats.note,
    trace: outcome.trace,
  })
}
