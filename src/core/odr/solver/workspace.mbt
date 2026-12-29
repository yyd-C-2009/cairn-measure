///|
/// Solver workspace: named access to the iteration state, mirroring the
/// upstream `workspace_t` (odrpack.f90:14-188) specialized to the MoonODR 0.1
/// contract q = 1 (single response), m = 1 (single covariate), explicit ODR
/// or OLS, per-point diagonal weights, no restart, no implicit penalty loop.
///
/// UPSTREAM: src/odrpack.f90:14-188 workspace_t — adapted (q=m=1 specialization)
/// UPSTREAM: src/odrpack.f90:2050-2188 init_workspace — kept (subset)
/// UPSTREAM: src/odrpack_core.f90:3909-3964 scale_beta — kept
/// UPSTREAM: src/odrpack_core.f90:3966-3989 scale_delta — kept (m=1)
/// UPSTREAM: src/odrpack_core.f90:3991-4020 select_row — kept
/// UPSTREAM: src/odrpack_core.f90:754-925 eta_fcn — adapted (q=1, full-sweep
///   evaluations so that the nfev sweep accounting matches upstream)
/// UPSTREAM: src/odrpack_core.f90:1274-1407 fctrw — adapted (diagonal weights)
/// UPSTREAM: src/odrpack_core.f90:927-1126 eval_jac — adapted (provider calls)
/// UPSTREAM: src/odrpack_core.f90:3601-3634 unpack_vec — kept
///
/// Weight handling (anti-double-weighting contract, see src/types/bridge.mbt):
/// `Problem.wx`/`Problem.wy` are inverse-variance weights (w = 1/sigma^2).
/// The solver applies the sqrt scaling exactly once, here:
///   we1[i] = sqrt(wy[i])          (epsilon weights, like upstream WE1)
///   wx[i] stays squared           (delta weights, like upstream WD)
/// Every residual/Jacobian scaling below uses we1/wx exactly as upstream
/// uses WE1/WD, so the math is bit-comparable with upstream.

///|
/// Mutable Double cell (passed where Fortran uses intent(inout) scalars).
priv struct DRef {
  mut val : Double
}

///|
/// Mutable Int cell (passed where Fortran uses intent(inout) integers).
priv struct IRef {
  mut val : Int32
}

///|
/// Solver workspace and problem dimensions.
priv struct Ws {
  // Dimensions
  n : Int32
  np : Int32
  npp : Int32
  isodr : Bool
  // Problem data (borrowed from Problem; never mutated)
  x : FixedArray[Double]
  y : FixedArray[Double]
  wx : FixedArray[Double]
  we1 : FixedArray[Double]
  model : @types.ModelFn
  jacb : (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit
  jacd : (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit
  xfree : FixedArray[Bool]
  bfree : FixedArray[Bool]
  lower : FixedArray[Double]
  upper : FixedArray[Double]
  // Packed (unfixed-parameter) state
  loweru : FixedArray[Double]
  upperu : FixedArray[Double]
  // Parameters: full and packed
  beta0 : FixedArray[Double]
  beta_full : FixedArray[Double]
  betac : FixedArray[Double]
  betan : FixedArray[Double]
  betas : FixedArray[Double]
  ssf : FixedArray[Double]
  ss : FixedArray[Double]
  // Steps for beta (full, free-subproblem scratch) and free indices
  s : FixedArray[Double]
  sfree : FixedArray[Double]
  free : FixedArray[Int32]
  // Corrections
  delta : FixedArray[Double]
  deltan : FixedArray[Double]
  deltas : FixedArray[Double]
  t : FixedArray[Double]
  tt : FixedArray[Double]
  bound : FixedArray[Int32]
  // Function values
  fnv : FixedArray[Double]
  fs : FixedArray[Double]
  f : FixedArray[Double]
  xplusd : FixedArray[Double]
  // Jacobians (raw kept for SolverOutcome, weighted compacted for the step)
  mut jacb_buf : FixedArray[Double]
  mut jacb_scratch : FixedArray[Double]
  fjacb : FixedArray[Double]
  fjacbfree : FixedArray[Double]
  mut jacd_buf : FixedArray[Double]
  mut jacd_scratch : FixedArray[Double]
  fjacd : FixedArray[Double]
  mut jac_at_final : Bool
  // QR work (column-major n x npp, leading dimension n)
  tfjacb : FixedArray[Double]
  qraux : FixedArray[Double]
  u : FixedArray[Double]
  jpvt : FixedArray[Int32]
  jpvtfree : FixedArray[Int32]
  // Scratch
  qrdc_work : FixedArray[Double]
  wrk1 : FixedArray[Double]
  wrk2 : FixedArray[Double]
  wrk3 : FixedArray[Double]
  g : FixedArray[Double]
  spath : FixedArray[Double]
  ratio : FixedArray[Double]
  ssfree : FixedArray[Double]
  fheld : FixedArray[Double]
  chex_c : FixedArray[Double]
  chex_s : FixedArray[Double]
  eta_beta : FixedArray[Double]
  eta_f : FixedArray[Double]
  // Trust-region / stopping state
  mut tau : Double
  mut alpha : Double
  mut irank : Int32
  mut rcond : Double
  mut eta : Double
  mut epsmac : Double
  mut sstol : Double
  mut partol : Double
  mut taufac : Double
  mut maxit : Int32
  mut pnorm : Double
  mut rnorms : Double
  mut actrs : Double
  mut prers : Double
  mut wss1 : Double
  mut wss2 : Double
  mut wss3 : Double
  // Counters
  mut niter : Int32
  mut nfev : Int32
  mut njev : Int32
  mut int2 : Int32
  mut istop : Int32
  // Diagnostics
  trace_on : Bool
  records : Array[@types.IterRecord]
  mut accepted : Int32
  mut rejected : Int32
  mut trials : Int32
  mut rank_computed : Bool
}

///|
/// UPSTREAM: src/odrpack_core.f90:3909-3964 scale_beta — kept
/// Select scaling values for beta per the ODRPACK95 reference guide.
fn scale_beta(
  beta : FixedArray[Double],
  out : FixedArray[Double],
  n : Int32,
) -> Unit {
  let mut bmax = beta[0].abs()
  for k in 1..<n {
    let a = beta[k].abs()
    if a > bmax {
      bmax = a
    }
  }
  if bmax == 0.0 {
    // All input values are zero.
    for k in 0..<n {
      out[k] = 1.0
    }
  } else {
    let mut bmin = bmax
    for k in 0..<n {
      if beta[k] != 0.0 {
        let a = beta[k].abs()
        if a < bmin {
          bmin = a
        }
      }
    }
    let bigdif = @math.log10(bmax) - @math.log10(bmin) >= 1.0
    for k in 0..<n {
      if beta[k] == 0.0 {
        out[k] = 10.0 / bmin
      } else if bigdif {
        out[k] = 1.0 / beta[k].abs()
      } else {
        out[k] = 1.0 / bmax
      }
    }
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:3966-3989 scale_delta — kept (m = 1)
fn scale_delta(
  x : FixedArray[Double],
  tt : FixedArray[Double],
  n : Int32,
) -> Unit {
  scale_beta(x, tt, n)
}

///|
/// UPSTREAM: src/odrpack_core.f90:3991-4020 select_row — kept
/// Select the first row of xplusd containing no zeros (row 1 as fallback).
fn select_row(xplusd : FixedArray[Double], n : Int32) -> Int32 {
  for i in 0..<n {
    if xplusd[i] != 0.0 {
      return i
    }
  }
  0
}

///|
/// Build the workspace from a prepared Problem and run the upstream
/// initialization (options resolution, scales, weights, packed state).
fn Ws::new(problem : @types.Problem) -> Ws {
  let n = problem.n.to_int()
  let np = problem.p.to_int()
  let mut npp = 0
  for k in 0..<np {
    if problem.bfree[k] {
      npp += 1
    }
  }
  // UPSTREAM: src/odrpack_core.f90:1410-1441 decode_options + job digit A:
  // OLS corresponds to every abscissa being fixed (delta forced to zero).
  let mut isodr = false
  for i in 0..<n {
    if problem.xfree[i] {
      isodr = true
    }
  }
  // UPSTREAM: src/odrpack_core.f90:1274-1407 fctrw — adapted: per-point
  // diagonal WE (inverse variances, validated positive by the model layer)
  // are factored by a plain square root; NNZW = n, so the upstream
  // "insufficient nonzero weights" error (30020) cannot occur.
  let we1 = FixedArray::make(n, 0.0)
  for i in 0..<n {
    we1[i] = fsqrt(problem.wy[i])
  }
  let opts = problem.opts
  let sz = if n > npp { n } else { npp }
  let ws = {
    n,
    np,
    npp,
    isodr,
    x: problem.x,
    y: problem.y,
    wx: problem.wx,
    we1,
    model: problem.model,
    jacb: problem.jacb,
    jacd: problem.jacd,
    xfree: problem.xfree,
    bfree: problem.bfree,
    lower: problem.lower,
    upper: problem.upper,
    loweru: FixedArray::make(npp, 0.0),
    upperu: FixedArray::make(npp, 0.0),
    beta0: FixedArray::make(np, 0.0),
    beta_full: FixedArray::make(np, 0.0),
    betac: FixedArray::make(npp, 0.0),
    betan: FixedArray::make(npp, 0.0),
    betas: FixedArray::make(npp, 0.0),
    ssf: FixedArray::make(np, 0.0),
    ss: FixedArray::make(npp, 0.0),
    s: FixedArray::make(npp, 0.0),
    sfree: FixedArray::make(npp, 0.0),
    free: FixedArray::make(npp, 0),
    delta: FixedArray::make(n, 0.0),
    deltan: FixedArray::make(n, 0.0),
    deltas: FixedArray::make(n, 0.0),
    t: FixedArray::make(n, 0.0),
    tt: FixedArray::make(n, 0.0),
    bound: FixedArray::make(npp, 0),
    fnv: FixedArray::make(n, 0.0),
    fs: FixedArray::make(n, 0.0),
    f: FixedArray::make(n, 0.0),
    xplusd: FixedArray::make(n, 0.0),
    jacb_buf: FixedArray::make(n * np, 0.0),
    jacb_scratch: FixedArray::make(n * np, 0.0),
    fjacb: FixedArray::make(n * npp, 0.0),
    fjacbfree: FixedArray::make(n * npp, 0.0),
    jacd_buf: FixedArray::make(n, 0.0),
    jacd_scratch: FixedArray::make(n, 0.0),
    fjacd: FixedArray::make(n, 0.0),
    jac_at_final: false,
    tfjacb: FixedArray::make(n * npp, 0.0),
    qraux: FixedArray::make(npp, 0.0),
    u: FixedArray::make(npp, 0.0),
    jpvt: FixedArray::make(np, 0),
    jpvtfree: FixedArray::make(npp, 0),
    qrdc_work: FixedArray::make(npp, 0.0),
    wrk1: FixedArray::make(n, 0.0),
    wrk2: FixedArray::make(sz, 0.0),
    wrk3: FixedArray::make(npp, 0.0),
    g: FixedArray::make(npp + n, 0.0),
    spath: FixedArray::make(npp, 0.0),
    ratio: FixedArray::make(npp, 0.0),
    ssfree: FixedArray::make(npp, 0.0),
    fheld: FixedArray::make(n, 0.0),
    chex_c: FixedArray::make(npp, 0.0),
    chex_s: FixedArray::make(npp, 0.0),
    eta_beta: FixedArray::make(np, 0.0),
    eta_f: FixedArray::make(n, 0.0),
    tau: 0.0,
    alpha: 0.0,
    irank: 0,
    rcond: 0.0,
    eta: 0.0,
    epsmac: epsmac(),
    sstol: 0.0,
    partol: 0.0,
    taufac: 1.0,
    maxit: 0,
    pnorm: 0.0,
    rnorms: 0.0,
    actrs: 0.0,
    prers: 0.0,
    wss1: 0.0,
    wss2: 0.0,
    wss3: 0.0,
    niter: 0,
    nfev: 0,
    njev: 0,
    int2: 0,
    istop: 0,
    trace_on: opts.trace,
    records: [],
    accepted: 0,
    rejected: 0,
    trials: 0,
    rank_computed: false,
  }
  ws.init_state(opts, problem)
  ws
}

///|
/// UPSTREAM: src/odrpack.f90:2050-2188 init_workspace — kept (subset),
/// plus the pack_vec calls from initialize (odrpack.f90:977-980).
fn Ws::init_state(
  self : Ws,
  opts : @types.Options,
  problem : @types.Problem,
) -> Unit {
  let n = self.n
  let np = self.np
  let npp = self.npp
  // Store value of machine precision.
  self.epsmac = epsmac()
  // UPSTREAM: src/odrpack.f90:2114-2119: parameter tolerance.
  match opts.partol {
    Some(v) => self.partol = fmin(v, 1.0)
    None => self.partol = @math.pow(self.epsmac, 2.0 / 3.0)
  }
  // UPSTREAM: src/odrpack.f90:2121-2127: sum-of-squares tolerance.
  match opts.sstol {
    Some(v) => self.sstol = fmin(v, 1.0)
    None => self.sstol = fsqrt(self.epsmac)
  }
  // UPSTREAM: src/odrpack.f90:2129-2134: trust-region diameter factor.
  self.taufac = if opts.taufac <= 0.0 { 1.0 } else { fmin(opts.taufac, 1.0) }
  // UPSTREAM: src/odrpack.f90:2136-2141: iteration limit.
  self.maxit = if opts.maxit < 0 { 50 } else { opts.maxit.to_int() }
  // Options.stpmin has no counterpart in ODRPACK95 v3.5.1 (grep of the
  // upstream tree returns nothing); it is deliberately not applied to the
  // numerics. Flagged in the package report.
  ignore(opts.stpmin)
  // Scaling for beta (SCLB is not exposed; always the upstream default).
  // UPSTREAM: src/odrpack.f90:2156-2160.
  scale_beta(problem.beta0, self.ssf, np)
  // Scaling for delta.
  // UPSTREAM: src/odrpack.f90:2162-2170.
  if self.isodr {
    scale_delta(problem.x, self.tt, n)
  }
  // Initialize delta.
  // UPSTREAM: src/odrpack.f90:2172-2181 — delta starts at zero unless the
  // caller supplied DELTA0 (upstream job digit D = 1, as the odrpack-python
  // binding does when delta0 is given); entries at fixed abscissae are
  // forced to zero.
  if self.isodr {
    match problem.delta0 {
      None => ()
      Some(d) =>
        for i in 0..<n {
          if problem.xfree[i] {
            self.delta[i] = d[i]
          }
        }
    }
  }
  // Store bounds and pack the unfixed ones. No parameter is held at a bound.
  // UPSTREAM: src/odrpack.f90:2183-2186 (ws%lower/upper/bound = 0) and
  // src/odrpack.f90:977-980 (pack_vec of beta and ssf).
  for k in 0..<np {
    self.beta0[k] = problem.beta0[k]
    self.beta_full[k] = problem.beta0[k]
  }
  let mut kfree = 0
  for k in 0..<np {
    if self.bfree[k] {
      self.loweru[kfree] = problem.lower[k]
      self.upperu[kfree] = problem.upper[k]
      self.ss[kfree] = self.ssf[k]
      self.betac[kfree] = problem.beta0[k]
      kfree += 1
    }
  }
  ignore(npp)
  // UPSTREAM: src/odrpack.f90:975: the trust region starts "closed".
  self.tau = -self.taufac
  self.alpha = 0.0
  self.irank = 0
  self.rcond = 0.0
  self.eta = 0.0
}

///|
/// UPSTREAM: src/odrpack_core.f90:3601-3634 unpack_vec — kept
/// Write the packed unfixed betas into the full parameter vector.
fn Ws::unpack_beta(self : Ws) -> Unit {
  let mut j = 0
  for k in 0..<self.np {
    if self.bfree[k] {
      self.beta_full[k] = self.betac[j]
      j += 1
    } else {
      self.beta_full[k] = self.beta0[k]
    }
  }
}

///|
/// Evaluate the model over every sample. Returns the upstream ISTOP value:
/// 0 when every value is finite, 1 when the model produced a non-finite
/// value (trial must be rejected / fit aborted).
fn Ws::model_sweep(
  self : Ws,
  beta : FixedArray[Double],
  xs : FixedArray[Double],
  out : FixedArray[Double],
) -> Int32 {
  for i in 0..<self.n {
    let v = (self.model)(xs[i], beta)
    if v.is_nan() || v.is_inf() {
      return 1
    }
    out[i] = v
  }
  0
}

///|
/// UPSTREAM: src/odrpack.f90:1205-1236 weight_residuals — kept (q = 1)
/// f = we1 * (fn - y): weighted epsilons at the predicted values in fnv.
fn Ws::weight_residuals(self : Ws) -> Unit {
  for i in 0..<self.n {
    self.f[i] = (self.fnv[i] - self.y[i]) * self.we1[i]
  }
}

///|
/// UPSTREAM: src/odrpack.f90:1873-1887 get_residuals — kept (q = 1)
/// Unweighted epsilons for the predicted values in `fval`, into `res`.
fn Ws::get_residuals(
  self : Ws,
  fval : FixedArray[Double],
  res : FixedArray[Double],
) -> Unit {
  for i in 0..<self.n {
    res[i] = fval[i] - self.y[i]
  }
}

///|
/// Evaluate the raw derivative providers at (beta, xs) and, on success,
/// refresh both the raw buffers (for SolverOutcome) and the weighted,
/// compacted fjacb/fjacd used by the structured step.
/// UPSTREAM: src/odrpack_core.f90:927-1126 eval_jac — adapted:
/// the analytic path is always taken (the model layer owns finite
/// differences); fixed beta columns are compacted out; fixed-abscissa
/// entries of fjacd are zeroed (set_ifix, odrpack.f90:1061-1065);
/// we1 = sqrt(wy) weighting is applied here exactly once
/// (odrpack.f90:1096-1124).
fn Ws::eval_jac(self : Ws) -> Int32 {
  (self.jacb)(self.beta_full, self.xplusd, self.jacb_scratch)
  let np = self.np
  let n = self.n
  let mut istop = 0
  for idx in 0..<(n * np) {
    if self.jacb_scratch[idx].is_nan() || self.jacb_scratch[idx].is_inf() {
      istop = 1
    }
  }
  if istop != 0 {
    return istop
  }
  // Compact the free columns and weight them (odrpack.f90:1103-1114).
  // FJACB is stored COLUMN-MAJOR with leading dimension n (the layout the
  // QR kernels and lcstep use): fjacb[j1 * n + i].
  let mut j1 = 0
  for j in 0..<np {
    if self.bfree[j] {
      for i in 0..<n {
        self.fjacb[j1 * n + i] = self.jacb_scratch[i * np + j] * self.we1[i]
      }
      j1 += 1
    }
  }
  if self.isodr {
    (self.jacd)(self.beta_full, self.xplusd, self.jacd_scratch)
    for i in 0..<n {
      if self.jacd_scratch[i].is_nan() || self.jacd_scratch[i].is_inf() {
        istop = 1
      }
    }
    if istop != 0 {
      return istop
    }
    // set_ifix (odrpack.f90:1061-1065) then weight (odrpack.f90:1117-1124).
    for i in 0..<n {
      self.fjacd[i] = if self.xfree[i] {
        self.jacd_scratch[i] * self.we1[i]
      } else {
        0.0
      }
    }
  }
  // Refresh the raw buffers used for SolverOutcome (swap scratch/buf).
  let tmpb = self.jacb_buf
  self.jacb_buf = self.jacb_scratch
  self.jacb_scratch = tmpb
  if self.isodr {
    let tmpd = self.jacd_buf
    self.jacd_buf = self.jacd_scratch
    self.jacd_scratch = tmpd
  }
  self.jac_at_final = true
  self.njev += 1
  0
}

///|
/// UPSTREAM: src/odrpack.f90:1850-1871 update_jacobian — kept
/// Evaluate the weighted Jacobian at the best point found so far.
/// Returns true when the model rejected the evaluation (fit must stop).
fn Ws::update_jac(self : Ws) -> Bool {
  self.unpack_beta()
  self.compute_xplusd(self.delta)
  self.istop = self.eval_jac()
  self.istop != 0
}

///|
/// UPSTREAM: src/odrpack.f90:1846: set_solution (xplusd = x + delta) — kept
fn Ws::compute_xplusd(self : Ws, delta : FixedArray[Double]) -> Unit {
  for i in 0..<self.n {
    self.xplusd[i] = self.x[i] + delta[i]
  }
}

///|
/// UPSTREAM: src/odrpack.f90:1840-1848 set_solution — kept
/// Set the values returned to the user for the best point: unweighted
/// epsilons in `f`, beta unpacked, xplusd refreshed.
fn Ws::set_solution(self : Ws) -> Unit {
  self.get_residuals(self.fs, self.f)
  self.unpack_beta()
  self.compute_xplusd(self.delta)
}

///|
/// UPSTREAM: src/odrpack_core.f90:754-925 eta_fcn — adapted (q = 1)
/// Estimate the relative noise in the model results (ETA) with five
/// model sweeps at beta perturbations, honoring the bounds. Only row
/// `nrow` of each sweep is used, exactly as upstream. Full sweeps (not
/// single rows) are evaluated so that the NFEV sweep accounting matches
/// upstream's four model calls.
/// Returns istop (0 ok, 1 model failure / bounds too tight for the
/// perturbations — upstream fatal 90010); sets self.eta.
fn Ws::eta_fcn(self : Ws, nrow : Int32) -> Int32 {
  let np = self.np
  let eps = self.epsmac
  let stp = 100.0 * eps
  let mut eta = eps
  // 5 points (rows) x np parameters; row index ji = 0..4 <-> j = ji - 2.
  let parpts = FixedArray::make(5 * np, 0.0)
  for k in 0..<np {
    parpts[2 * np + k] = self.beta_full[k]
    for ji in 0..<5 {
      let j = ji - 2
      if j != 0 {
        parpts[ji * np + k] = if self.bfree[k] {
          self.beta_full[k] + j.to_double() * stp * self.beta_full[k]
        } else {
          self.beta_full[k]
        }
      }
    }
  }
  // Adjust the points used in calculating FCN to uphold the boundary
  // constraints (upstream sbk logic: the row sbk*2 farthest along the sign
  // of beta is pinned, the remaining rows are shifted by the same amount).
  for k in 0..<np {
    let diff = parpts[4 * np + k] - parpts[0 * np + k]
    let sbk : Int32 = if diff < 0.0 { -1 } else { 1 }
    let skip_row = if sbk > 0 { 4 } else { 0 }
    let hi = (sbk * 2 + 2) * np + k
    let lo = (-sbk * 2 + 2) * np + k
    if parpts[hi] > self.upper[k] {
      let shift = self.upper[k] - parpts[hi]
      parpts[hi] = self.upper[k]
      for ji in 0..<5 {
        if ji != skip_row {
          parpts[ji * np + k] = parpts[ji * np + k] + shift
        }
      }
      if parpts[lo] < self.lower[k] {
        // Upstream info = 90010 (fatal input class).
        return 1
      }
    }
    if parpts[lo] < self.lower[k] {
      let shift = self.lower[k] - parpts[lo]
      parpts[lo] = self.lower[k]
      for ji in 0..<5 {
        if ji != skip_row {
          parpts[ji * np + k] = parpts[ji * np + k] + shift
        }
      }
      if parpts[hi] > self.upper[k] {
        return 1
      }
    }
  }
  // Evaluate FCN for all points in PARPTS (full sweeps; upstream
  // odrpack_core.f90:886-901).
  let wrk7 = FixedArray::make(5, 0.0)
  for ji in 0..<5 {
    let mut identical = true
    for k in 0..<np {
      if parpts[ji * np + k] != self.beta_full[k] {
        identical = false
      }
    }
    if identical {
      wrk7[ji] = self.fnv[nrow]
    } else {
      for k in 0..<np {
        self.eta_beta[k] = parpts[ji * np + k]
      }
      let istop = self.model_sweep(self.eta_beta, self.xplusd, self.eta_f)
      if istop != 0 {
        return 1
      }
      self.nfev += 1
      wrk7[ji] = self.eta_f[nrow]
    }
  }
  // Calculate ETA (and NETA, which the solver itself does not need because
  // finite differences are built by the model layer).
  let mut a = 0.0
  let mut b = 0.0
  for ji in 0..<5 {
    a += wrk7[ji]
    b += (ji - 2).to_double() * wrk7[ji]
  }
  a = 0.2 * a
  b = 0.1 * b
  let fac = if wrk7[2] != 0.0 && (wrk7[3] + wrk7[1]).abs() > 100.0 * eps {
    1.0 / wrk7[2].abs()
  } else {
    1.0
  }
  for ji in 0..<5 {
    let dev = (wrk7[ji] - (a + (ji - 2).to_double() * b)).abs() * fac
    if dev > eta {
      eta = dev
    }
  }
  self.eta = eta
  0
}
