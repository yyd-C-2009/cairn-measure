///|
/// Fit options. All fields have upstream-backed defaults via
/// `Options::default_options()`; construct with
/// `{ ..Options::default_options(), maxit: 100 }`.
///
/// Field semantics follow ODRPACK95 v3.5.1 (`odrpack.f90`); see the per-field
/// notes for the upstream name. Defaults shown are upstream defaults; `None`
/// tolerances defer to the upstream-computed default values in the solver.
pub(all) struct Options {
  /// Sum-of-squares convergence stopping tolerance (upstream `sstol`).
  /// Relative change of the weighted sum of squares; must be > 0 when set.
  sstol : Double?
  /// Parameter convergence stopping tolerance (upstream `partol`).
  /// Relative change of the scaled parameters; must be > 0 when set.
  partol : Double?
  /// Maximum number of iterations (upstream `maxit`, default 50).
  maxit : Int32
  /// Initial trust-region radius factor (upstream `taufac`), in `(0, 1]`,
  /// default 1.0 (upstream odrpack.f90:2130-2134: taufac <= 0 means 1.0,
  /// the binding default; verified against odrpack 0.10.0).
  taufac : Double
  /// Minimum step size (upstream `stpmin`), >= 0, default 0.
  stpmin : Double
  /// Finite-difference mode for derivatives not supplied analytically.
  diff_mode : DiffMode
  /// Analytic df/dbeta (upstream `fjacb` user hook). When set, used directly;
  /// otherwise finite differences are used per `diff_mode`.
  jac_beta : JacBetaFn?
  /// Analytic df/dx (upstream `fjacd` user hook). When set, used directly;
  /// otherwise finite differences are used per `diff_mode`.
  jac_x : JacXFn?
  /// Initial correction vector delta (length n, upstream `delta0` via the
  /// binding API). Must be finite; components for fixed x are ignored.
  delta0 : VecSpec?
  /// Parameter fixation mask, length p: `true` = parameter held at its
  /// initial value (upstream `ifixb`, where 0 means fixed).
  fix_beta : FixedArray[Bool]?
  /// Abscissa fixation mask, length n: `true` = `x_i` fixed, `delta_i = 0`
  /// (upstream `ifixx`, where 0 means fixed).
  fix_x : FixedArray[Bool]?
  /// Lower bounds on the parameters (upstream `lbeta`).
  lower_beta : BoundsSpec?
  /// Upper bounds on the parameters (upstream `ubeta`).
  upper_beta : BoundsSpec?
  /// Inverse-variance weights on x (upstream `wd`, length n or scalar).
  /// Mutually exclusive with `sigma_x`.
  weight_x : WeightSpec?
  /// Inverse-variance weights on y (upstream `we`, length n or scalar).
  /// Mutually exclusive with `sigma_y`.
  weight_y : WeightSpec?
  /// Positive standard uncertainties on x; converted to `1/sigma^2`.
  /// Mutually exclusive with `weight_x`.
  sigma_x : WeightSpec?
  /// Positive standard uncertainties on y; converted to `1/sigma^2`.
  /// Mutually exclusive with `weight_y`.
  sigma_y : WeightSpec?
  /// Collect a per-iteration diagnostic trace (see `FitResult.trace`).
  /// Off by default; enabled tracing must not change numerical behavior.
  trace : Bool
}

///|
/// Upstream-backed default options.
pub fn Options::default_options() -> Options {
  {
    sstol: None,
    partol: None,
    maxit: 50,
    taufac: 1.0,
    stpmin: 0.0,
    diff_mode: Forward,
    jac_beta: None,
    jac_x: None,
    delta0: None,
    fix_beta: None,
    fix_x: None,
    lower_beta: None,
    upper_beta: None,
    weight_x: None,
    weight_y: None,
    sigma_x: None,
    sigma_y: None,
    trace: false,
  }
}
