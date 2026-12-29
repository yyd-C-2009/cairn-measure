///|
/// One per-iteration diagnostic record (only collected when
/// `Options.trace` is set). Optional fields are filled only when the
/// corresponding quantity is defined at that iteration; tracing must never
/// change numerical behavior.
pub(all) struct IterRecord {
  /// Iteration index, 1-based like upstream reports.
  iter : Int32
  /// Weighted sum of squares at the accepted point of this iteration.
  sum_square : Double
  /// Euclidean norm of the correction step delta, if computed.
  snorm : Double?
}

///|
/// Result of a successful or stopped fit. All arrays are freshly allocated
/// per result and never shared with the solver workspace of a subsequent
/// call (contract: returned arrays are owned by the caller).
///
/// Array-valued public fields use `Array[Double]` for ergonomic access;
/// internal computation uses fixed buffers and copies out exactly once.
pub(all) struct FitResult {
  /// Final parameter estimates, length p. Fixed parameters keep their
  /// initial values.
  beta : Array[Double]
  /// Final corrections delta_i, length n (zero for fixed x points).
  delta : Array[Double]
  /// Weighted-space residuals eps_i = f(x_i + delta_i, beta) - y_i, length n.
  eps : Array[Double]
  /// Corrected abscissae x_i + delta_i, length n.
  xplusd : Array[Double]
  /// Fitted values f(x_i + delta_i, beta), length n.
  yest : Array[Double]
  /// Weighted sum of squares S = sum_i (w_x_i delta_i^2 + w_y_i eps_i^2).
  sum_square : Double
  /// Correction contribution sum_i w_x_i delta_i^2.
  sum_square_delta : Double
  /// Residual contribution sum_i w_y_i eps_i^2.
  sum_square_eps : Double
  /// Number of outer iterations performed.
  niter : Int32
  /// Number of model sweeps (each sweep = n scalar callback invocations,
  /// including sweeps spent inside finite-difference derivative building is
  /// NOT counted here; those are counted in `njev`'s sweep-equivalents).
  /// Call counting semantics: sweeps, matching upstream `nfev`.
  nfev : Int32
  /// Number of Jacobian sweeps (fjacb/fjacd evaluations, upstream `njEv`).
  njev : Int32
  /// Structured stop reason (distinguishable from errors and from success).
  stop : StopReason
  /// Raw upstream `info` code (mapped; see `StopReason::to_info`).
  info : Int32
  /// True only for genuine convergence without questionable flags,
  /// mirroring the binding convention `success = info < 4` (odr.py:603).
  /// Rank-deficient, model-rejected and numerical-error stops return a
  /// usable solution with `success = false` plus diagnostics; fatal input
  /// classes raise `FitError` instead.
  success : Bool
  /// Effective rank of the final Jacobian used for statistics, when computed;
  /// `None` when statistics were not computed. This is the RANK, not the
  /// deficiency; deficiency is p - rank when present.
  rank : Int32?
  /// Residual variance S / df, with df = n_effective - p_free, when available.
  res_var : Double?
  /// Covariance matrix of the parameters, p x p, row-major flattened
  /// (cov_beta[i * p + j]), when available. Verified against upstream
  /// vcv_beta (odrpack_core.f90:3398-3399): the covariance does NOT include
  /// the residual-variance factor; multiply by `res_var` for the scaled
  /// covariance. `sd_beta` DOES include it (sd = sqrt(res_var * diag)).
  cov_beta : Array[Double]?
  /// Parameter standard deviations, length p (diagonal of `cov_beta`),
  /// when available.
  sd_beta : Array[Double]?
  /// When statistics are unavailable or qualified (rank deficiency, active
  /// bounds, df <= 0), a human-readable explanation; `None` otherwise.
  stats_note : String?
  /// Per-iteration trace when `Options.trace` was set; `None` otherwise.
  trace : Array[IterRecord]?
}

///|
/// Input/configuration/model errors raised by the facade before or during a
/// fit. Distinguishable from stop conditions: reaching the iteration limit is
/// a `StopReason` (with `success = false`), not an error.
pub(all) enum FitError {
  /// No data points (n = 0).
  EmptyData
  /// An array has the wrong length; detail names the arrays and lengths.
  LengthMismatch(String)
  /// Weights/sigmas contain non-positive or non-finite values.
  InvalidWeights(String)
  /// x, y, beta0 or delta0 contain non-finite values.
  NonFiniteInput(String)
  /// Contradictory bounds (lower > upper somewhere).
  InvalidBounds(String)
  /// Initial beta outside the bounds.
  InfeasibleBeta0(String)
  /// Option value out of range or mutually exclusive options both set.
  InvalidOption(String)
  /// Fixation mask has the wrong length.
  InvalidMask(String)
  /// The user model or derivative callback failed during iteration
  /// (non-finite value or out-of-domain evaluation at a reported location).
  /// The final accepted finite point is still returned in the last-ok trace
  /// when available.
  ModelFailure(String)
}

///|
/// Human-readable message for an error, stable for tests.
pub fn FitError::message(self : FitError) -> String {
  match self {
    EmptyData => "no data points (n = 0)"
    LengthMismatch(detail) => "length mismatch: " + detail
    InvalidWeights(detail) => "invalid weights: " + detail
    NonFiniteInput(detail) => "non-finite input: " + detail
    InvalidBounds(detail) => "invalid bounds: " + detail
    InfeasibleBeta0(detail) => "initial beta outside bounds: " + detail
    InvalidOption(detail) => "invalid option: " + detail
    InvalidMask(detail) => "invalid fixation mask: " + detail
    ModelFailure(detail) => "user model failed: " + detail
  }
}
