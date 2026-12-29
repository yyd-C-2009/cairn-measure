///|
/// Positive infinity (bounds sentinel; never used in arithmetic).
fn pos_inf() -> Double {
  @math.pow(0.0, -1.0)
}

///|
/// Machine epsilon (upstream epsmac, odrpack_kinds/blas convention
/// 2.22e-16); agent A's core exposes the same value.
fn epsmac() -> Double {
  @core.epsmac()
}

///|
/// Resolve a scalar-or-vector spec into a length-`n` buffer.
fn resolve_vec(
  spec : @types.VecSpec?,
  n : Int32,
  fill : Double,
) -> FixedArray[Double] {
  let out = FixedArray::make(n, fill)
  match spec {
    None => ()
    Some(Scalar(v)) =>
      for i in 0..<n {
        out[i] = v
      }
    Some(Vec(a)) =>
      for i in 0..<n {
        out[i] = a[i]
      }
  }
  out
}

///|
/// Validate and convert one weight/sigma specification into an
/// inverse-variance weight buffer. `kind` names the option for messages;
/// `sigma_mode` selects the 1/sigma^2 conversion.
fn resolve_weights(
  spec : @types.VecSpec?,
  n : Int32,
  kind : String,
  sigma_mode : Bool,
) -> Result[FixedArray[Double], @types.FitError] {
  let w = match spec {
    None => FixedArray::make(n, 1.0)
    Some(Scalar(v)) => FixedArray::make(n, v)
    Some(Vec(a)) => {
      if a.length() != n {
        return Err(
          LengthMismatch("\{kind} has length \{a.length()} but n = \{n}"),
        )
      }
      let out = FixedArray::make(n, 0.0)
      for i in 0..<n {
        out[i] = a[i]
      }
      out
    }
  }
  if sigma_mode {
    // Convenience path: positive standard uncertainties -> 1/sigma^2.
    for i in 0..<n {
      let s = w[i]
      if s.is_nan() || s.is_inf() || s <= 0.0 {
        return Err(
          InvalidWeights(
            "\{kind}[\{i}] must be a positive finite sigma, got \{s}",
          ),
        )
      }
      let inv = 1.0 / (s * s)
      if inv.is_inf() || inv <= 0.0 {
        return Err(
          InvalidWeights(
            "\{kind}[\{i}] = \{s} is too small (inverse variance overflows)",
          ),
        )
      }
      w[i] = inv
    }
  } else {
    for i in 0..<n {
      let v = w[i]
      if v.is_nan() || v.is_inf() || v <= 0.0 {
        return Err(
          InvalidWeights(
            "\{kind}[\{i}] must be a positive finite weight, got \{v}",
          ),
        )
      }
    }
  }
  Ok(w)
}

///|
/// Build a validated, solver-ready problem (bridge contract; called by
/// `@api.fit`). Validation order: data presence and lengths, finiteness,
/// option ranges, weight/sigma exclusivity and positivity, masks, bounds,
/// initial feasibility — every failure maps to the `FitError` taxonomy of
/// spec 6C. Weights resolve to inverse variance w = 1/sigma^2 (raw w is
/// handed to the solver; sqrt scaling happens exactly once there).
pub fn prepare_problem(
  model : @types.ModelFn,
  x : Array[Double],
  y : Array[Double],
  beta0 : Array[Double],
  options : @types.Options,
) -> Result[@types.Problem, @types.FitError] {
  let n = x.length()
  let p = beta0.length()
  // --- data presence and lengths ---
  if n == 0 || y.length() == 0 {
    return Err(EmptyData)
  }
  if y.length() != n {
    return Err(
      LengthMismatch("x has length \{n} but y has length \{y.length()}"),
    )
  }
  if p == 0 {
    return Err(LengthMismatch("beta0 is empty"))
  }
  // --- finiteness of inputs ---
  for i in 0..<n {
    if x[i].is_nan() || x[i].is_inf() {
      return Err(NonFiniteInput("x[\{i}] = \{x[i]}"))
    }
    if y[i].is_nan() || y[i].is_inf() {
      return Err(NonFiniteInput("y[\{i}] = \{y[i]}"))
    }
  }
  for k in 0..<p {
    if beta0[k].is_nan() || beta0[k].is_inf() {
      return Err(NonFiniteInput("beta0[\{k}] = \{beta0[k]}"))
    }
  }
  // --- option ranges (upstream check_inputs conventions) ---
  if options.maxit < 1 {
    return Err(InvalidOption("maxit must be >= 1, got \{options.maxit}"))
  }
  if options.taufac.is_nan() || options.taufac <= 0.0 || options.taufac > 1.0 {
    return Err(InvalidOption("taufac must be in (0, 1], got \{options.taufac}"))
  }
  if options.stpmin.is_nan() || options.stpmin < 0.0 {
    return Err(InvalidOption("stpmin must be >= 0, got \{options.stpmin}"))
  }
  match options.sstol {
    Some(v) =>
      if v.is_nan() || v.is_inf() || v <= 0.0 {
        return Err(
          InvalidOption("sstol must be a positive finite tolerance, got \{v}"),
        )
      }
    None => ()
  }
  match options.partol {
    Some(v) =>
      if v.is_nan() || v.is_inf() || v <= 0.0 {
        return Err(
          InvalidOption("partol must be a positive finite tolerance, got \{v}"),
        )
      }
    None => ()
  }
  // --- weight / sigma exclusivity and positivity ---
  if options.weight_x is Some(_) && options.sigma_x is Some(_) {
    return Err(InvalidOption("weight_x and sigma_x are mutually exclusive"))
  }
  if options.weight_y is Some(_) && options.sigma_y is Some(_) {
    return Err(InvalidOption("weight_y and sigma_y are mutually exclusive"))
  }
  let wx = match resolve_weights(options.weight_x, n, "weight_x", false) {
    Ok(w) => w
    Err(e) => return Err(e)
  }
  let wy = match resolve_weights(options.weight_y, n, "weight_y", false) {
    Ok(w) => w
    Err(e) => return Err(e)
  }
  if options.sigma_x is Some(_) {
    match resolve_weights(options.sigma_x, n, "sigma_x", true) {
      Ok(w) =>
        for i in 0..<n {
          wx[i] = w[i]
        }
      Err(e) => return Err(e)
    }
  }
  if options.sigma_y is Some(_) {
    match resolve_weights(options.sigma_y, n, "sigma_y", true) {
      Ok(w) =>
        for i in 0..<n {
          wy[i] = w[i]
        }
      Err(e) => return Err(e)
    }
  }
  // --- fixation masks ---
  let bfree = match options.fix_beta {
    None => FixedArray::make(p, true)
    Some(m) => {
      if m.length() != p {
        return Err(
          InvalidMask("fix_beta has length \{m.length()} but p = \{p}"),
        )
      }
      let f = FixedArray::make(p, true)
      for k in 0..<p {
        f[k] = !m[k]
      }
      f
    }
  }
  let xfree = match options.fix_x {
    None => FixedArray::make(n, true)
    Some(m) => {
      if m.length() != n {
        return Err(InvalidMask("fix_x has length \{m.length()} but n = \{n}"))
      }
      let f = FixedArray::make(n, true)
      for i in 0..<n {
        f[i] = !m[i]
      }
      f
    }
  }
  // --- bounds ---
  let lower = match options.lower_beta {
    None => FixedArray::make(p, -pos_inf())
    Some(_) => {
      let b = resolve_vec(options.lower_beta, p, -pos_inf())
      for k in 0..<p {
        if b[k].is_nan() || b[k].is_inf() {
          return Err(
            InvalidBounds("lower_beta[\{k}] must be finite, got \{b[k]}"),
          )
        }
      }
      b
    }
  }
  let upper = match options.upper_beta {
    None => FixedArray::make(p, pos_inf())
    Some(_) => {
      let b = resolve_vec(options.upper_beta, p, pos_inf())
      for k in 0..<p {
        if b[k].is_nan() || b[k].is_inf() {
          return Err(
            InvalidBounds("upper_beta[\{k}] must be finite, got \{b[k]}"),
          )
        }
      }
      b
    }
  }
  for k in 0..<p {
    if lower[k] >= upper[k] {
      return Err(
        InvalidBounds(
          "lower_beta[\{k}] = \{lower[k]} >= upper_beta[\{k}] = \{upper[k]}",
        ),
      )
    }
    if beta0[k] < lower[k] || beta0[k] > upper[k] {
      return Err(
        InfeasibleBeta0(
          "beta0[\{k}] = \{beta0[k]} outside [\{lower[k]}, \{upper[k]}]",
        ),
      )
    }
  }
  // --- initial delta ---
  let delta0 : FixedArray[Double]? = match options.delta0 {
    None => None
    Some(Scalar(v)) => {
      if v.is_nan() || v.is_inf() {
        return Err(NonFiniteInput("delta0 = \{v}"))
      }
      Some(FixedArray::make(n, v))
    }
    Some(Vec(a)) => {
      if a.length() != n {
        return Err(
          LengthMismatch("delta0 has length \{a.length()} but n = \{n}"),
        )
      }
      for i in 0..<n {
        if a[i].is_nan() || a[i].is_inf() {
          return Err(NonFiniteInput("delta0[\{i}] = \{a[i]}"))
        }
      }
      let d = FixedArray::make(n, 0.0)
      for i in 0..<n {
        d[i] = a[i]
      }
      Some(d)
    }
  }
  // --- copies for the problem (inputs are never aliased) ---
  let xf = FixedArray::make(n, 0.0)
  let yf = FixedArray::make(n, 0.0)
  let bf = FixedArray::make(p, 0.0)
  for i in 0..<n {
    xf[i] = x[i]
    yf[i] = y[i]
  }
  for k in 0..<p {
    bf[k] = beta0[k]
  }
  // --- derivative plan: scales, good digits, providers ---
  let ssf = FixedArray::make(p, 0.0)
  scale_beta(bf, ssf)
  let tt = FixedArray::make(n, 0.0)
  scale_delta(xf, tt)
  // xplusd at the initial point for the eta experiment (delta0 masked at
  // fixed abscissae, exactly like the solver's initialization).
  let xplusd0 = FixedArray::make(n, 0.0)
  for i in 0..<n {
    let d = match delta0 {
      Some(d) => if xfree[i] { d[i] } else { 0.0 }
      None => 0.0
    }
    xplusd0[i] = xf[i] + d
  }
  let neta = match eta_neta(model, bf, xplusd0, bfree, lower, upper, epsmac()) {
    Some(v) => v
    None =>
      // Upstream info 90010 class: bounds too tight for derivative
      // calculations (stop_message_sub digits(2) == 2, class 9).
      return Err(InvalidBounds("bounds too tight for derivative calculations"))
  }
  let plan : DerivPlan = {
    model,
    n,
    p,
    ssf,
    tt,
    neta,
    central: options.diff_mode is Central,
    bfree,
    xfree,
    lower,
    upper,
    jac_beta: options.jac_beta,
    jac_x: options.jac_x,
    cache_valid: false,
    cache_beta: FixedArray::make(p, 0.0),
    cache_xs: FixedArray::make(n, 0.0),
    cache_fn: FixedArray::make(n, 0.0),
    row: FixedArray::make(p, 0.0),
  }
  Ok({
    n,
    p,
    beta0: bf,
    x: xf,
    y: yf,
    wx,
    wy,
    model,
    jacb: plan.build_jacb(),
    jacd: plan.build_jacd(),
    xfree,
    bfree,
    lower,
    upper,
    delta0,
    opts: options,
  })
}
