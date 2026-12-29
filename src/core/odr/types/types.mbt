///|
/// MoonODR 0.1 public data contract.
///
/// This package is the single source of truth for every type shared between
/// the numeric layers (`core`, `model`, `solver`) and the public facade
/// (`api`). Owned by the lead agent; changes require lead review.
///
/// Upstream reference: ODRPACK95 v3.5.1
/// (https://github.com/HugoMVale/odrpack95/tree/v3.5.1,
/// commit 68dbeffff4275bd7b9053c504a7d53bf4f9a5cb9).

///|
/// Scalar model callback: returns `y = f(x, beta)` for one sample.
///
/// Contract (fixed for MoonODR 0.1):
/// - First argument: the independent variable `x` (single covariate, explicit
///   model).
/// - Second argument: the working parameter vector `beta` (length `p`). The
///   solver owns this buffer; the callback must not retain it between calls or
///   write into it.
/// - The callback must be deterministic in `(x, beta)` and must not mutate
///   solver state through captured references.
/// - A NaN/Inf return value is reported as a model failure (the solver maps it
///   to the upstream `istop` rejection path, see `StopReason.model_rejected`).
pub type ModelFn = (Double, FixedArray[Double]) -> Double

///|
/// Analytic partial derivatives of the model with respect to the parameters.
///
/// Writes `df/dbeta_j` evaluated at `(x, beta)` into `jac_row[j]` for
/// `j = 0..p-1`. `jac_row` is a buffer owned by the solver (length `p`,
/// reused between calls); the callback must fill every element of it and must
/// not retain it.
pub type JacBetaFn = (Double, FixedArray[Double], FixedArray[Double]) -> Unit

///|
/// Analytic partial derivative of the model with respect to the independent
/// variable: returns `df/dx` evaluated at `(x, beta)`.
pub type JacXFn = (Double, FixedArray[Double]) -> Double

///|
/// Scalar-or-vector specification. `Scalar(v)` broadcasts `v` to every sample
/// or parameter; `Vec(a)` uses the array element-wise, and its length must
/// match exactly (validated by the facade, see `FitError`).
pub(all) enum VecSpec {
  Scalar(Double)
  Vec(FixedArray[Double])
}

///|
/// Weight specification for inverse-variance weights `w = 1/sigma^2`.
/// Absent (`None` in `Options`) means uniform weight 1 for every point.
pub type WeightSpec = VecSpec

///|
/// Parameter bound specification. `lower_beta`/`upper_beta` absent (`None`)
/// means that side is unbounded.
pub type BoundsSpec = VecSpec

///|
/// Finite-difference mode for derivatives that are not supplied analytically.
/// Mirrors the upstream forward/central difference paths (`jac_fwdiff`,
/// `jac_cdiff` in `odrpack_core.f90`).
pub(all) enum DiffMode {
  Forward
  Central
}

///|
/// Why the iteration loop stopped. Upstream `info` low-order digit (see
/// `stop_message_sub` in `odrpack_reports.f90`): 1 = sum of squares
/// convergence, 2 = parameter convergence, 3 = both, 4 = iteration limit.
pub(all) enum StopCondition {
  SumSquares
  Parameters
  SumSquaresAndParameters
  IterationLimit
}

///|
/// Structured stop reason for the non-fatal upstream `info` range
/// `0 < info < 100000`. Fatal upstream classes (dimension errors, invalid
/// weights, infeasible bounds, ...) are raised as `FitError` instead of being
/// reported here.
pub(all) struct StopReason {
  condition : StopCondition
  /// Upstream "problem is not full rank at the solution" questionable flag
  /// (info tens digit). A rank-deficient solution may still be usable; see
  /// `FitResult.stats_note`.
  rank_deficient : Bool
  /// Upstream `istop != 0` at the last function call (info hundreds digit):
  /// the user model/derivative rejected the final trial point.
  model_rejected : Bool
  /// Upstream "user-supplied derivatives possibly not correct" questionable
  /// flag (info thousands digit).
  derivatives_questionable : Bool
  /// Upstream info class 6: numerical error, possibly caused by a poor choice
  /// of scale/weights or discontinuous derivatives (info ten-thousands digit).
  numerical_error : Bool
}

///|
/// Map the structured stop reason back to the upstream integer `info` code
/// (low-order digits: 1 condition, 10 rank flag, 100 istop flag,
/// 1000 derivative flag, 60000 numerical-error class).
pub fn StopReason::to_info(self : StopReason) -> Int32 {
  let cond = match self.condition {
    SumSquares => 1
    Parameters => 2
    SumSquaresAndParameters => 3
    IterationLimit => 4
  }
  let mut info = cond
  if self.rank_deficient {
    info = info + 10
  }
  if self.model_rejected {
    info = info + 100
  }
  if self.derivatives_questionable {
    info = info + 1000
  }
  if self.numerical_error {
    info = info + 60000
  }
  info
}

///|
/// Stop message equivalent to upstream `stop_message(info)` (thread-safe
/// variant). Kept close to the upstream wording.
pub fn StopReason::message(self : StopReason) -> String {
  let cond = match self.condition {
    SumSquares => "Sum of squares convergence."
    Parameters => "Parameter convergence."
    SumSquaresAndParameters => "Sum of squares and parameter convergence."
    IterationLimit => "Iteration limit reached."
  }
  let mut causes = ""
  if self.derivatives_questionable {
    causes = causes + "user-supplied derivatives possibly not correct"
  }
  if self.model_rejected {
    if causes != "" {
      causes = causes + "; "
    }
    causes = causes + "`istop != 0` at last function call"
  }
  if self.rank_deficient {
    if causes != "" {
      causes = causes + "; "
    }
    causes = causes + "problem is not full rank at solution"
  }
  if self.numerical_error {
    if causes != "" {
      causes = causes + "; "
    }
    causes = causes +
      "numerical error, possibly caused by incorrectly specified user input, and more commonly by a poor choice of scale or weights, or a discontinuity in the derivatives"
  }
  if causes != "" {
    "Questionable results detected: " + causes + ". " + cond
  } else {
    cond
  }
}
