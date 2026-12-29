///|
/// Internal bridge contract between the model layer (preparation) and the
/// solver (iteration). Not part of the user-facing API surface.
///
/// Layer responsibilities fixed by the lead (anti-double-weighting rule):
/// - The MODEL layer validates and converts all user inputs into fixed
///   buffers, resolves weight/sigma specifications into inverse-variance
///   weight arrays `wx`/`wy` (w = 1/sigma^2), and builds the derivative
///   providers (analytic when given, finite differences otherwise).
/// - The SOLVER applies `sqrt(w)` scaling to residuals and corrections
///   exactly once and owns masking of fixed quantities, the trust region,
///   and bounds.
/// - Derivative providers return RAW (unweighted) derivatives; the solver
///   applies all scaling.
pub(all) struct Problem {
  /// Number of samples, >= 1.
  n : Int32
  /// Number of parameters, >= 1.
  p : Int32
  /// Initial parameter estimates, length p, finite. Used for scale_beta
  /// defaults, fixed-parameter values, and result backfill.
  beta0 : FixedArray[Double]
  /// Abscissae, length n, finite.
  x : FixedArray[Double]
  /// Responses, length n, finite.
  y : FixedArray[Double]
  /// Inverse-variance weights on x, length n, finite and > 0.
  wx : FixedArray[Double]
  /// Inverse-variance weights on y, length n, finite and > 0.
  wy : FixedArray[Double]
  /// Model callback (never None after preparation).
  model : ModelFn
  /// Parameter-Jacobian provider: `jacb(beta, xs, out)` fills
  /// `out[i * p + j] = df/dbeta_j` at `(xs[i], beta)` (row-major, length
  /// n*p). Raw derivatives, no weight scaling.
  jacb : (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit
  /// Abscissa-Jacobian provider: `jacd(beta, xs, out)` fills
  /// `out[i] = df/dx` at `(xs[i], beta)` (length n). Raw derivatives.
  jacd : (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit
  /// Free-x mask, length n: `true` = `x_i` may move.
  xfree : FixedArray[Bool]
  /// Free-parameter mask, length p: `true` = parameter may move.
  bfree : FixedArray[Bool]
  /// Lower parameter bounds, length p (`-inf` = unbounded).
  lower : FixedArray[Double]
  /// Upper parameter bounds, length p (`+inf` = unbounded).
  upper : FixedArray[Double]
  /// Initial correction delta, length n, or `None` for zeros. Components at
  /// fixed x are ignored (forced to zero by the solver).
  delta0 : FixedArray[Double]?
  /// Solver tunables; the solver reads `sstol`, `partol`, `maxit`, `taufac`,
  /// `stpmin`, `diff_mode`, `trace` from here.
  opts : Options
}

///|
/// Raw solver outcome handed to the statistics/facade layer. Users never see
/// this type directly; `api` converts it into `FitResult`.
///
/// Contract: `solver.solve` never raises. Fatal upstream classes cannot
/// occur (the model layer validated inputs); model rejection is encoded via
/// `stop.model_rejected`. If no finite evaluation was ever possible, the
/// solver returns an outcome with `has_finite = false` and the facade maps
/// it to `FitError::ModelFailure`.
pub(all) struct SolverOutcome {
  /// True when at least one finite (beta, delta, S) state exists. When
  /// false, `beta` holds the initial values, `delta` the initial
  /// corrections, and `sum_square` is `inf`.
  has_finite : Bool
  /// Final parameters, length p (fixed entries equal their initial values).
  beta : FixedArray[Double]
  /// Final corrections, length n (zero at fixed x).
  delta : FixedArray[Double]
  /// Final raw residuals `f(x + delta, beta) - y`, length n.
  eps : FixedArray[Double]
  /// Final corrected abscissae `x + delta`, length n.
  xplusd : FixedArray[Double]
  /// Final fitted values `f(x + delta, beta)`, length n.
  yest : FixedArray[Double]
  /// Weighted sum of squares S = sum(w_x delta^2 + w_y eps^2).
  sum_square : Double
  /// sum(w_x delta^2).
  sum_square_delta : Double
  /// sum(w_y eps^2).
  sum_square_eps : Double
  niter : Int32
  nfev : Int32
  njev : Int32
  stop : StopReason
  /// Final raw parameter Jacobian at the solution, row-major n*p; `None` only
  /// when the model rejected the final point and no finite point exists.
  jacb_final : FixedArray[Double]?
  /// Final raw abscissa Jacobian at the solution, length n.
  jacd_final : FixedArray[Double]?
  /// Effective rank of the final Jacobian (the RANK, not the deficiency);
  /// `None` when not computed.
  rank : Int32?
  /// Upper triangle (column-major, leading dimension `vcv_kp`) of the R
  /// factor of the final weighted, scaled, compacted parameter Jacobian
  /// (lcstep with forvcv = true, alpha = 0), for covariance computation.
  /// `None` when the Jacobian was not evaluated at the final point.
  vcv_r : FixedArray[Double]?
  /// Final QR pivot order over the compacted free-parameter columns
  /// (0-based into the free list), length = number of free parameters.
  /// `None` when not computed.
  vcv_jpvt : FixedArray[Int32]?
  /// Retained column count (rank) of the final factorization; `None` when
  /// not computed.
  vcv_kp : Int32?
  /// Per-iteration trace when requested.
  trace : Array[IterRecord]?
}
