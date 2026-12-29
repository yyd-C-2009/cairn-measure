///|
/// Solver entry point and the ported ODRPACK95 driver chain
/// `odr` -> `odrdrive` -> `initialize` -> `odrsolve` -> `finalize`
/// specialized to the MoonODR 0.1 contract (q = 1, m = 1, explicit ODR or
/// OLS, per-point diagonal weights, no restart, no implicit penalty loop,
/// no reports). Contract-fixed signature (src/solver/CONTRACT.mbt):
///
/// `pub fn solve(problem : @types.Problem) -> @types.SolverOutcome`
///
/// Never raises: every upstream fatal class that can still occur here
/// (model rejection at the initial point, model/derivative rejection later,
/// numerical error) is encoded into `SolverOutcome` per src/types/bridge.mbt.
///
/// UPSTREAM: src/odrpack.f90:192-558 odr — reimplemented (option decoding
///   and input validation live in the model layer; weight assembly from
///   Problem.wx/wy with the sqrt scaling applied once, see workspace.mbt)
/// UPSTREAM: src/odrpack.f90:560-834 odrdrive — kept (explicit branch only;
///   no implicit penalty loop, no restart)
/// UPSTREAM: src/odrpack.f90:836-1140 initialize — kept (subset: no sclb/
///   scld/stpb/stpd overrides, no derivative checking, no bound-room check
///   for finite-difference steps — the model layer owns finite differences)
/// UPSTREAM: src/odrpack.f90:1238-1919 odrsolve — kept
/// UPSTREAM: src/odrpack.f90:1758-1838 finalize — kept (info encoding)
/// UPSTREAM: src/odrpack_core.f90:109-335 trust_region — kept
/// UPSTREAM: src/odrpack_core.f90:337-663 trust_region_bounded — kept
/// UPSTREAM: src/odrpack_core.f90:690-752 esubi — kept (m = 1)
/// UPSTREAM: src/odrpack_core.f90:3076-3387 lcstep — adapted (q = m = 1:
///   OMEGA and E are per-point scalars, WRK4/VEVTR collapse to square roots)
/// UPSTREAM: src/odrpack_core.f90:1128-1197 fctr — adapted (1x1 case)
/// UPSTREAM: src/odrpack_core.f90:4022-4066 solve_trl — adapted (1x1 case)
/// UPSTREAM: src/odrpack_core.f90:3506-3520 vcv_beta — adapted: only the
///   rank/rcond part (lcstep with forvcv) is computed here; the covariance
///   matrix itself belongs to the model layer's statistics.

///|
/// Solve a prepared ODR/OLS problem. Never raises; see `SolverOutcome` for
/// the failure-encoding rules.
pub fn solve(problem : @types.Problem) -> @types.SolverOutcome {
  // Defensive guard against a contract violation by the caller (the model
  // layer validates these): degrade to a no-finite outcome instead of
  // trapping on an empty array access.
  if problem.n < 1 ||
    problem.p < 1 ||
    problem.x.length() < problem.n.to_int() ||
    problem.y.length() < problem.n.to_int() ||
    problem.beta0.length() < problem.p.to_int() {
    return degenerate_outcome(problem)
  }
  let ws = Ws::new(problem)
  ws.run(problem)
}

///|
/// Outcome for a Problem that violates its own contract (n, p < 1).
fn degenerate_outcome(problem : @types.Problem) -> @types.SolverOutcome {
  let mut n = problem.n.to_int()
  let mut np = problem.p.to_int()
  if n < 0 {
    n = 0
  }
  if np < 0 {
    np = 0
  }
  {
    has_finite: false,
    beta: FixedArray::make(np, 0.0),
    delta: FixedArray::make(n, 0.0),
    eps: FixedArray::make(n, 0.0),
    xplusd: FixedArray::make(n, 0.0),
    yest: FixedArray::make(n, 0.0),
    sum_square: positive_inf(),
    sum_square_delta: positive_inf(),
    sum_square_eps: positive_inf(),
    niter: 0,
    nfev: 0,
    njev: 0,
    stop: {
      condition: IterationLimit,
      rank_deficient: false,
      model_rejected: true,
      derivatives_questionable: false,
      numerical_error: false,
    },
    jacb_final: None,
    jacd_final: None,
    rank: None,
    vcv_r: None,
    vcv_jpvt: None,
    vcv_kp: None,
    trace: if problem.opts.trace {
      Some([])
    } else {
      None
    },
  }
}

///|
/// Copy a FixedArray (contract: returned arrays are owned by the caller and
/// never shared with the workspace).
fn copy_f(a : FixedArray[Double]) -> FixedArray[Double] {
  let out = FixedArray::make(a.length(), 0.0)
  for i in 0..<a.length() {
    out[i] = a[i]
  }
  out
}

///|
/// Copy a FixedArray of Int32 (same ownership contract as `copy_f`).
fn copy_i(a : FixedArray[Int32]) -> FixedArray[Int32] {
  let out = FixedArray::make(a.length(), 0)
  for i in 0..<a.length() {
    out[i] = a[i]
  }
  out
}

///|
/// Unpack the packed unfixed betas from `src` into the full parameter
/// vector. UPSTREAM: src/odrpack_core.f90:3601-3634 unpack_vec — kept
fn Ws::unpack_from(self : Ws, src : FixedArray[Double]) -> Unit {
  let mut j = 0
  for k in 0..<self.np {
    if self.bfree[k] {
      self.beta_full[k] = src[j]
      j += 1
    } else {
      self.beta_full[k] = self.beta0[k]
    }
  }
}

///|
/// Norm of the scaled estimated parameters (betac, delta).
/// UPSTREAM: src/odrpack.f90:1889-1905 scaled_norm — kept
fn Ws::scaled_point_norm(self : Ws) -> Double {
  let npp = self.npp
  for k in 0..<npp {
    self.g[k] = self.ss[k] * self.betac[k]
  }
  let mut count = npp
  if self.isodr {
    for i in 0..<self.n {
      self.g[npp + i] = self.tt[i] * self.delta[i]
    }
    count = npp + self.n
  }
  norm2(self.g, count~)
}

///|
/// Norm of the scaled step (s, t).
/// UPSTREAM: src/odrpack.f90:1889-1905 scaled_norm — kept
fn Ws::scaled_step_norm(self : Ws) -> Double {
  let npp = self.npp
  for k in 0..<npp {
    self.g[k] = self.ss[k] * self.s[k]
  }
  let mut count = npp
  if self.isodr {
    for i in 0..<self.n {
      self.g[npp + i] = self.tt[i] * self.t[i]
    }
    count = npp + self.n
  }
  norm2(self.g, count~)
}

///|
/// UPSTREAM: src/odrpack_core.f90:690-752 esubi — kept (m = 1)
/// E = WD_i + ALPHA*TT_i^2 for point i (1x1 version of the m x m matrix).
fn esubi1(
  wx : FixedArray[Double],
  tt : FixedArray[Double],
  alpha : Double,
  i : Int32,
) -> Double {
  // UPSTREAM: src/odrpack_core.f90:749 — e = d + alpha*t**2, i.e.
  // alpha*(t*t); keep the upstream association.
  wx[i] + alpha * (tt[i] * tt[i])
}

///|
/// UPSTREAM: src/odrpack_core.f90:1128-1197 fctr — adapted (1 x 1 case)
/// Factor a 1x1 positive definite matrix: returns the Cholesky factor
/// sqrt(e), or a negative value when the factorization fails (upstream
/// info /= 0; oksemi = .false. rejects e <= 0).
fn fctr1(e : Double) -> Double {
  if !(e > 0.0) {
    -1.0
  } else {
    fsqrt(e)
  }
}

///|
/// UPSTREAM: src/odrpack.f90:560-834 odrdrive + 836-1140 initialize — kept
/// Run the fit on the prepared problem.
fn Ws::run(self : Ws, problem : @types.Problem) -> @types.SolverOutcome {
  // initialize (odrpack.f90:994-1008): evaluate the model at the starting
  // point; a rejection here is upstream fatal info = 52000.
  self.unpack_beta()
  self.compute_xplusd(self.delta)
  let istop = self.model_sweep(self.beta_full, self.xplusd, self.fnv)
  if istop == 0 {
    self.nfev += 1
  }
  if istop != 0 {
    return self.no_finite_outcome(problem)
  }
  // weight_residuals (odrpack.f90:1004): f = we1 * (fn - y).
  self.weight_residuals()
  // Norm of the initial estimates (odrpack.f90:1010-1022).
  self.pnorm = self.scaled_point_norm()
  // Sum of squares of the weighted EPSILONS and weighted DELTAS
  // (odrpack.f90:1024-1033).
  let mut s3 = 0.0
  for i in 0..<self.n {
    s3 += self.f[i] * self.f[i]
  }
  let mut s2 = 0.0
  if self.isodr {
    for i in 0..<self.n {
      self.g[self.npp + i] = self.wx[i] * self.delta[i]
    }
    for i in 0..<self.n {
      s2 += self.delta[i] * self.g[self.npp + i]
    }
  }
  self.wss3 = s3
  self.wss2 = s2
  self.wss1 = s3 + s2
  // Select first row of X + DELTA that contains no zeros
  // (odrpack.f90:1035-1037).
  let nrow = select_row(self.xplusd, self.n)
  // Set number of good digits in function results (odrpack.f90:1039-1064):
  // MoonODR 0.1 has no ndigit option, so the eta_fcn path is always taken.
  // An eta failure is upstream fatal (info = 53000, or 90010 when the
  // perturbation points do not fit between the bounds).
  let istop2 = self.eta_fcn(nrow)
  if istop2 != 0 {
    return self.no_finite_outcome(problem)
  }
  // odrdrive (explicit branch) -> odrsolve.
  self.odrsolve(problem)
}

///|
/// Outcome for an upstream-fatal initialization failure (info 52000/53000):
/// no usable finite state exists, so `has_finite = false` and the facade
/// maps this to `FitError::ModelFailure`.
fn Ws::no_finite_outcome(
  self : Ws,
  problem : @types.Problem,
) -> @types.SolverOutcome {
  let n = self.n
  ignore(problem)
  {
    has_finite: false,
    beta: copy_f(self.beta_full),
    delta: copy_f(self.delta),
    eps: FixedArray::make(n, 0.0),
    xplusd: copy_f(self.xplusd),
    yest: copy_f(self.fnv),
    sum_square: positive_inf(),
    sum_square_delta: positive_inf(),
    sum_square_eps: positive_inf(),
    niter: 0,
    nfev: self.nfev,
    njev: self.njev,
    stop: {
      condition: IterationLimit,
      rank_deficient: false,
      model_rejected: true,
      derivatives_questionable: false,
      numerical_error: false,
    },
    jacb_final: None,
    jacd_final: None,
    rank: None,
    vcv_r: None,
    vcv_jpvt: None,
    vcv_kp: None,
    trace: if self.trace_on {
      Some(self.records)
    } else {
      None
    },
  }
}

///|
/// UPSTREAM: src/odrpack.f90:1238-1919 odrsolve — kept
/// Iteratively compute the least squares solution.
fn Ws::odrsolve(self : Ws, problem : @types.Problem) -> @types.SolverOutcome {
  let n = self.n
  let np = self.np
  let npp = self.npp
  ignore(problem)
  // ws%fs = ws%fn (odrpack.f90:1378): predicted values at the best point.
  for i in 0..<n {
    self.fs[i] = self.fnv[i]
  }
  let mut stopped = false
  let mut intdbl = false
  let mut info = 0
  let mut rnorm = fsqrt(self.wss1)
  if rnorm == 0.0 {
    // Initial estimates are exact solution (odrpack.f90:1393-1398).
    info = 1
    self.istop = 0
  } else if self.niter >= self.maxit {
    // Number of iterations already equals maximum permitted
    // (odrpack.f90:1399-1404).
    info = 4
    self.istop = 0
  } else {
    // Initialize the pivoting in case the computations are stopped before
    // the first step (odrpack.f90:1407-1409).
    for k in 0..<np {
      self.jpvt[k] = k
    }
    // Iterate until convergence, or until the computations are stopped
    // (odrpack.f90:1411-1661).
    let mut exit_iters = false
    while !exit_iters {
      self.niter += 1
      self.rnorms = rnorm
      let mut looped = 0
      // Evaluate jacobian using best estimate of function (FS)
      // (odrpack.f90:1418-1421 / 1850-1871 update_jacobian).
      if self.update_jac() {
        info = 51000
        stopped = true
        break
      }
      // Compute new steps while the last one failed, or could be doubled
      // (odrpack.f90:1423-1654 steps loop).
      let mut exit_steps = false
      while !exit_steps {
        // Defensive cap (odrpack.f90:1427-1430): stop when a single iteration
        // needs more than 100 internal trials — upstream-class 6 numerical
        // trouble, not a user-facing stop condition.
        if looped > 100 {
          info = 60000
          stopped = true
          exit_iters = true
          break
        }
        looped += 1
        self.trials += 1
        let nlms : IRef = { val: 0, }
        let shifted : IRef = { val: 0, }
        let istopc = self.trust_region_bounded(
          self.f,
          self.fjacb,
          self.fjacd,
          self.delta,
          self.betac,
          self.ss,
          self.s,
          self.t,
          nlms,
          self.bound,
          shifted,
        )
        if istopc != 0 {
          info = istopc
          stopped = true
          exit_iters = true
          break
        }
        // Compute BETAN = BETAC + S, DELTAN = DELTA + T
        // (odrpack.f90:1452-1455).
        for k in 0..<npp {
          self.betan[k] = self.betac[k] + self.s[k]
        }
        if self.isodr {
          for i in 0..<n {
            self.deltan[i] = self.delta[i] + self.t[i]
          }
        }
        // Make sure that rounding errors do not move parameters off their
        // bounds (odrpack.f90:1457-1464).
        for i in 0..<npp {
          if self.bound[i] == 2 {
            self.betan[i] = self.loweru[i]
          } else if self.bound[i] != 0 {
            self.betan[i] = self.upperu[i]
          }
        }
        // Compute norm of scaled steps S and T (TSNORM)
        // (odrpack.f90:1466-1467).
        let tsnorm = self.scaled_step_norm()
        // Compute scaled predicted reduction (odrpack.f90:1469-1501).
        for i in 0..<n {
          let mut v = 0.0
          for k in 0..<npp {
            v += self.fjacb[k * n + i] * self.s[k]
          }
          if self.isodr {
            v += self.fjacd[i] * self.t[i]
          }
          self.wrk2[i] = v
        }
        let shiftedv = shifted.val == 1
        let mut cross = 0.0
        if shiftedv {
          for i in 0..<n {
            cross += self.wrk2[i] * self.f[i]
          }
        }
        let mut temp = 0.0
        if self.isodr {
          // weighted_sumsq(t) (odrpack.f90:1483-1486, 1907-1917).
          for i in 0..<n {
            self.g[npp + i] = self.wx[i] * self.t[i]
          }
          for i in 0..<n {
            temp += self.t[i] * self.g[npp + i]
          }
          if shiftedv {
            for i in 0..<n {
              cross += self.delta[i] * self.g[npp + i]
            }
          }
        }
        let mut temp1 = 0.0
        if self.isodr {
          let mut s2 = 0.0
          for i in 0..<n {
            s2 += self.wrk2[i] * self.wrk2[i]
          }
          temp1 = fsqrt(s2 + temp) / rnorm
        } else {
          temp1 = norm2(self.wrk2, count=n) / rnorm
        }
        let temp2 = fsqrt(self.alpha) * tsnorm / rnorm
        let mut prered = temp1 * temp1 + temp2 * temp2 / 0.5
        let mut dirder = -(temp1 * temp1 + temp2 * temp2)
        // The expressions above do not hold if the step moves parameters
        // onto a bound (odrpack.f90:1497-1501).
        if shiftedv {
          dirder = fmin(cross / (rnorm * rnorm), 0.0)
          prered = fmax(-(2.0 * dirder + temp1 * temp1), 0.0)
        }
        // Evaluate predicted values at new point (odrpack.f90:1503-1511).
        self.unpack_from(self.betan)
        for i in 0..<n {
          self.xplusd[i] = self.x[i] + self.deltan[i]
        }
        self.istop = self.model_sweep(self.beta_full, self.xplusd, self.fnv)
        if self.istop == 0 {
          self.nfev += 1
        }
        // (Upstream istop < 0 — user stop inside FCN — cannot be expressed
        // by the MoonODR ModelFn contract; non-finite results give istop=1.)
        let mut rnormn = 0.0
        if self.istop > 0 {
          // Set norm to indicate step should be rejected
          // (odrpack.f90:1518-1521).
          rnormn = rnorm / (0.1 * 0.75)
        } else {
          // Compute norm of new weighted EPSILONS and weighted DELTAS
          // (odrpack.f90:1522-1532).
          for i in 0..<n {
            self.wrk2[i] = (self.fnv[i] - self.y[i]) * self.we1[i]
          }
          if self.isodr {
            for i in 0..<n {
              self.g[npp + i] = self.wx[i] * self.deltan[i]
            }
            let mut t2 = 0.0
            for i in 0..<n {
              t2 += self.deltan[i] * self.g[npp + i]
            }
            let mut s2 = 0.0
            for i in 0..<n {
              s2 += self.wrk2[i] * self.wrk2[i]
            }
            rnormn = fsqrt(s2 + t2)
          } else {
            rnormn = norm2(self.wrk2, count=n)
          }
        }
        // Compute scaled actual reduction (odrpack.f90:1534-1548).
        let mut actred = 0.0
        if 0.1 * rnormn < rnorm {
          actred = 1.0 - rnormn / rnorm * (rnormn / rnorm)
          // If the step is too small to change the solution, there is no
          // reduction. Otherwise, rounding errors (x87, FMA) could be
          // mistaken for progress.
          let mut same = true
          for k in 0..<npp {
            if self.betan[k] != self.betac[k] {
              same = false
            }
          }
          if same && self.isodr {
            for i in 0..<n {
              if self.deltan[i] != self.delta[i] {
                same = false
              }
            }
          }
          if same {
            actred = 0.0
          }
        } else {
          actred = -1.0
        }
        // Compute ratio of actual reduction to predicted reduction
        // (odrpack.f90:1550-1555).
        let mut ratio = if prered == 0.0 { 0.0 } else { actred / prered }
        // Check on lack of reduction in internal doubling case
        // (odrpack.f90:1557-1569).
        if intdbl && (ratio < 0.0001 || rnormn > self.rnorms) {
          self.istop = 0
          self.tau = self.tau * 0.5
          // UPSTREAM: odrpack.f90:1560 — rollback restores alpha by DIVIDING by p5 (the port wrongly multiplied).
          self.alpha = self.alpha / 0.5
          for k in 0..<npp {
            self.betan[k] = self.betas[k]
          }
          for i in 0..<n {
            self.deltan[i] = self.deltas[i]
          }
          for i in 0..<n {
            self.fnv[i] = self.fs[i]
          }
          actred = self.actrs
          prered = self.prers
          rnormn = self.rnorms
          ratio = 0.5
        }
        // Update step bound (odrpack.f90:1571-1602).
        intdbl = false
        if ratio < 0.25 {
          let mut t = if actred >= 0.0 {
            0.5
          } else {
            0.5 * dirder / (dirder + 0.5 * actred)
          }
          if 0.1 * rnormn >= rnorm || t < 0.1 {
            t = 0.1
          }
          self.tau = t * fmin(self.tau, tsnorm / 0.1)
          self.alpha = self.alpha / t
        } else if self.alpha == 0.0 {
          self.tau = tsnorm / 0.5
        } else if ratio >= 0.75 && nlms.val <= 11 {
          // Step qualifies for internal doubling: save information for the
          // current point.
          intdbl = true
          self.tau = tsnorm / 0.5
          self.alpha = self.alpha * 0.5
          for k in 0..<npp {
            self.betas[k] = self.betan[k]
          }
          for i in 0..<n {
            self.deltas[i] = self.deltan[i]
          }
          for i in 0..<n {
            self.fs[i] = self.fnv[i]
          }
          self.actrs = actred
          self.prers = prered
          self.rnorms = rnormn
        }
        // If internal doubling, skip convergence checks
        // (odrpack.f90:1604-1608).
        if intdbl && self.tau > 0.0 {
          self.int2 += 1
          continue
        }
        // Check acceptance (odrpack.f90:1610-1623).
        let mut lstep = false
        if ratio >= 0.0001 {
          for i in 0..<n {
            self.fs[i] = self.fnv[i]
          }
          for i in 0..<n {
            self.f[i] = (self.fs[i] - self.y[i]) * self.we1[i]
          }
          for k in 0..<npp {
            self.betac[k] = self.betan[k]
          }
          if self.isodr {
            for i in 0..<n {
              self.delta[i] = self.deltan[i]
            }
          }
          rnorm = rnormn
          self.pnorm = self.scaled_point_norm()
          lstep = true
          self.accepted += 1
          self.jac_at_final = false
        } else {
          self.rejected += 1
        }
        // Test convergence (odrpack.f90:1625-1635).
        let cnvss = rnorm == 0.0 ||
          (
            actred.abs() <= self.sstol &&
            prered <= self.sstol &&
            0.5 * ratio <= 1.0
          )
        let cnvpar = self.tau <= self.partol * self.pnorm
        info = 0
        if cnvss {
          info = 1
        }
        if cnvpar {
          info = 2
        }
        if cnvss && cnvpar {
          info = 3
        }
        // Iteration report analog: per-accepted-iteration trace (also on
        // the final, possibly rejected, iteration). Tracing never changes
        // the numerics.
        if self.trace_on && (info != 0 || lstep) {
          self.records.push({
            iter: self.niter,
            sum_square: rnorm * rnorm,
            snorm: Some(tsnorm),
          })
        }
        // Check if finished (odrpack.f90:1650-1652).
        if info != 0 {
          exit_iters = true
          break
        }
        if lstep {
          exit_steps = true
          break
        }
      }
      if !exit_iters && self.niter >= self.maxit {
        // (odrpack.f90:1656-1659)
        info = 4
        break
      }
    }
  }
  // Final solution and covariance-rank part (odrpack.f90:1665-1704).
  if !stopped {
    self.set_solution()
    // opt%redoj is true for the MoonODR 0.1 defaults: re-evaluate the
    // Jacobian at the final solution.
    if self.update_jac() {
      info = 51000
      stopped = true
    } else {
      let istopc = self.final_rank()
      if istopc != 0 {
        info = istopc
      } else {
        self.rank_computed = true
      }
    }
  }
  // Computations were stopped - return the best point found so far
  // (odrpack.f90:1706-1714).
  if stopped {
    if intdbl {
      for k in 0..<npp {
        self.betac[k] = self.betas[k]
      }
      if self.isodr {
        for i in 0..<n {
          self.delta[i] = self.deltas[i]
        }
      }
      self.jac_at_final = false
    }
    self.set_solution()
  }
  // Diagnostic counters (accepted / rejected steps, internal trials,
  // internal doublings): intentionally not surfaced through the contract;
  // read here so the dead-code analysis keeps them, and verified by the
  // whitebox tests.
  ignore(self.accepted)
  ignore(self.rejected)
  ignore(self.trials)
  ignore(self.int2)
  self.finalize(info)
}

///|
/// UPSTREAM: src/odrpack_core.f90:3506-3520 vcv_beta — adapted
/// Rank and reciprocal-condition of the final weighted Jacobian via
/// lcstep with forvcv = true and alpha = 0. Returns istopc.
fn Ws::final_rank(self : Ws) -> Int32 {
  let phi : DRef = { val: 0.0, }
  let ir : IRef = { val: self.irank, }
  let rc : DRef = { val: self.rcond, }
  let istopc = self.lcstep(
    self.f,
    self.fjacb,
    self.npp,
    self.fjacd,
    self.delta,
    self.ss,
    self.jpvt,
    0.0,
    self.eta,
    self.s,
    self.t,
    phi,
    ir,
    rc,
    true,
  )
  self.irank = ir.val
  self.rcond = rc.val
  istopc
}

///|
/// UPSTREAM: src/odrpack.f90:1758-1838 finalize — kept
/// Recompute the sums of squares for the returned point and encode the
/// questionable-result flags into the stop reason.
fn Ws::finalize(self : Ws, info : Int32) -> @types.SolverOutcome {
  let n = self.n
  let npp = self.npp
  // Compute weighted sums of squares for return to user
  // (odrpack.f90:1803-1811): f holds the unweighted epsilons of the best
  // point at this point (set_solution).
  let mut s3 = 0.0
  for i in 0..<n {
    let v = self.we1[i] * self.f[i]
    s3 += v * v
  }
  let mut s2 = 0.0
  if self.isodr {
    for i in 0..<n {
      self.g[npp + i] = self.wx[i] * self.delta[i]
    }
    for i in 0..<n {
      s2 += self.delta[i] * self.g[npp + i]
    }
  }
  self.wss3 = s3
  self.wss2 = s2
  self.wss1 = s2 + s3
  // Encode existence of questionable results into info
  // (odrpack.f90:1813-1829). Upstream: msgb/msgd (derivatives questionable,
  // info + 1000) can only be set by check_jac, which MoonODR 0.1 does not
  // port (the model layer owns derivative construction), so that flag is
  // always false here. The tens-digit encodings +10 (not full rank) and
  // +20 (zero rank) both map to `rank_deficient`.
  let mut rank_def = false
  let mut model_rej = false
  let mut num_err = false
  if info <= 9 || info == 60000 {
    if self.istop != 0 {
      model_rej = true
    }
    if self.rank_computed && self.irank >= 1 {
      rank_def = true
    }
  }
  // Fatal classes that can still occur at solver level: info 5xxxx (model
  // rejection) and 6xxxx (numerical error). Upstream has no output channel
  // for these in the non-fatal info range; they map onto the StopReason
  // flags with the "no genuine convergence" condition.
  if info >= 10000 && info / 10000 == 5 {
    model_rej = true
  }
  if info >= 10000 && info / 10000 == 6 {
    num_err = true
  }
  // Stopping condition = last digit of info (1..4); the 5xxxx/6xxxx classes
  // carry no condition digit and map to IterationLimit (success = false).
  let condition : @types.StopCondition = match info % 10 {
    1 => SumSquares
    2 => Parameters
    3 => SumSquaresAndParameters
    _ => IterationLimit
  }
  {
    has_finite: true,
    beta: copy_f(self.beta_full),
    delta: copy_f(self.delta),
    eps: copy_f(self.f),
    xplusd: copy_f(self.xplusd),
    yest: copy_f(self.fs),
    sum_square: self.wss1,
    sum_square_delta: self.wss2,
    sum_square_eps: self.wss3,
    niter: self.niter,
    nfev: self.nfev,
    njev: self.njev,
    stop: {
      condition,
      rank_deficient: rank_def,
      model_rejected: model_rej,
      derivatives_questionable: false,
      numerical_error: num_err,
    },
    jacb_final: if self.jac_at_final {
      Some(copy_f(self.jacb_buf))
    } else {
      None
    },
    jacd_final: if self.isodr && self.jac_at_final {
      Some(copy_f(self.jacd_buf))
    } else {
      None
    },
    rank: if self.rank_computed {
      Some(self.npp - self.irank)
    } else {
      None
    },
    // Covariance factorization inputs (upstream vcv_beta path: wrk6 holds
    // the same R factor in its upper triangle after lcstep(forvcv)).
    // UPSTREAM: src/odrpack_core.f90:3506-3521 vcv_beta — adapted
    vcv_r: if self.rank_computed {
      let kp = self.npp - self.irank
      let r = FixedArray::make(kp * kp, 0.0)
      for j in 0..<kp {
        for i in 0..<(j + 1) {
          r[j * kp + i] = self.tfjacb[j * self.n + i]
        }
      }
      Some(r)
    } else {
      None
    },
    vcv_jpvt: if self.rank_computed {
      Some(copy_i(self.jpvt))
    } else {
      None
    },
    vcv_kp: if self.rank_computed {
      Some(self.npp - self.irank)
    } else {
      None
    },
    trace: if self.trace_on {
      Some(self.records)
    } else {
      None
    },
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:109-335 trust_region — kept
/// Compute the Levenberg-Marquardt parameter and the steps s and t using
/// the trust-region Levenberg-Marquardt algorithm. `taur` is the (possibly
/// still uninitialized, negative) trust-region diameter; `self.alpha` is
/// updated in place. Returns istopc (0 = ok).
fn Ws::trust_region(
  self : Ws,
  f : FixedArray[Double],
  fjacb : FixedArray[Double],
  ncols : Int32,
  fjacd : FixedArray[Double],
  delta : FixedArray[Double],
  ss : FixedArray[Double],
  kpvt : FixedArray[Int32],
  taur : DRef,
  epsfcn : Double,
  s_out : FixedArray[Double],
  t_out : FixedArray[Double],
  nlms : IRef,
  irank : IRef,
  rcond : DRef,
) -> Int32 {
  let n = self.n
  let isodr = self.isodr
  // Compute full Gauss-Newton step (ALPHA = 0)
  let mut alpha1 = 0.0
  let phi1 : DRef = { val: 0.0, }
  let mut istopc = self.lcstep(
    f, fjacb, ncols, fjacd, delta, ss, kpvt, 0.0, epsfcn, s_out, t_out, phi1, irank,
    rcond, false,
  )
  if istopc != 0 {
    return istopc
  }
  // Initialize TAU if necessary
  if taur.val < 0.0 {
    taur.val = taur.val.abs() * phi1.val
  }
  // Check if full Gauss-Newton step is optimal
  if phi1.val - taur.val <= 0.1 * taur.val {
    nlms.val = 1
    self.alpha = 0.0
    return 0
  }
  // Full Gauss-Newton step is outside trust region - find locally
  // constrained optimal step
  let mut phi1v = phi1.val - taur.val
  // Initialize upper and lower bounds for ALPHA
  let mut bot = 0.0
  // GRADIENT: wrk(k) = sum_i fjacb(i,k)*f(i), scaled by 1/ss
  // (odrpack.f90:251-257; the tfjacb refill there is a copy — read fjacb
  // directly).
  for k in 0..<ncols {
    let mut d = 0.0
    for i in 0..<n {
      d += fjacb[k * n + i] * f[i]
    }
    self.g[k] = d
  }
  for k in 0..<ncols {
    self.g[k] = self.g[k] / ss[k]
  }
  let mut top = 0.0
  if isodr {
    // scale_mat(wd, delta) then += fjacd*f, then scale by 1/tt
    // (odrpack.f90:259-269).
    for i in 0..<n {
      self.g[ncols + i] = self.wx[i] * delta[i] + fjacd[i] * f[i]
    }
    for i in 0..<n {
      self.g[ncols + i] = self.g[ncols + i] / self.tt[i]
    }
    top = norm2(self.g, count=ncols + n) / taur.val
  } else {
    top = norm2(self.g, count=ncols) / taur.val
  }
  let mut alpha2 = self.alpha
  if alpha2 > top || alpha2 == 0.0 {
    alpha2 = 0.001 * top
  }
  // Main loop (odrpack.f90:280-330)
  let phi2 : DRef = { val: 0.0, }
  let mut i = 1
  while i <= 10 {
    // Compute locally constrained steps S and T and PHI(ALPHA)
    istopc = self.lcstep(
      f, fjacb, ncols, fjacd, delta, ss, kpvt, alpha2, epsfcn, s_out, t_out, phi2,
      irank, rcond, false,
    )
    if istopc != 0 {
      self.alpha = alpha2
      return istopc
    }
    phi2.val -= taur.val
    // Check whether current step is optimal
    if phi2.val.abs() <= 0.1 * taur.val || (alpha2 == bot && phi2.val < 0.0) {
      nlms.val = i + 1
      self.alpha = alpha2
      return 0
    }
    // Current step is not optimal: update bounds for ALPHA and compute a
    // new ALPHA
    if phi1v - phi2.val == 0.0 {
      nlms.val = 12
      self.alpha = alpha2
      return 0
    }
    let sa = phi2.val * (alpha1 - alpha2) / (phi1v - phi2.val)
    if phi2.val < 0.0 {
      top = fmin(top, alpha2)
    } else {
      bot = fmax(bot, alpha2)
    }
    if phi1v * phi2.val > 0.0 {
      bot = fmax(bot, alpha2 - sa)
    } else {
      top = fmin(top, alpha2 - sa)
    }
    let mut alphan = alpha2 - sa * (phi1v + taur.val) / taur.val
    if alphan >= top || alphan <= bot {
      alphan = fmax(0.001 * top, fsqrt(top * bot))
    }
    // Get ready for next iteration
    alpha1 = alpha2
    alpha2 = alphan
    phi1v = phi2.val
    i += 1
  }
  // Set NLMS to indicate an optimal step could not be found in 10 tries
  nlms.val = 12
  self.alpha = alpha2
  0
}

///|
/// UPSTREAM: src/odrpack_core.f90:337-663 trust_region_bounded — kept
/// Compute the Levenberg-Marquardt steps subject to the bounds
/// lower <= betac + s <= upper with an active-set method on top of
/// trust_region. `self.alpha`, `self.tau`, `self.irank`, `self.rcond` and
/// `self.jpvt` are updated; `bound` and `shifted` are outputs.
fn Ws::trust_region_bounded(
  self : Ws,
  f : FixedArray[Double],
  fjacb : FixedArray[Double],
  fjacd : FixedArray[Double],
  delta : FixedArray[Double],
  betac : FixedArray[Double],
  ss : FixedArray[Double],
  s_out : FixedArray[Double],
  t_out : FixedArray[Double],
  nlms : IRef,
  bound : FixedArray[Int32],
  shifted : IRef,
) -> Int32 {
  let n = self.n
  let np = self.np
  let npp = self.npp
  let mut nrel = 0
  for k in 0..<npp {
    self.spath[k] = 0.0
  }
  let mut taur = self.tau
  // ss(1) > 0 always holds for the upstream default scaling (scale_beta);
  // the uniform-scale fallback for a user-supplied nonpositive sclb is not
  // reachable in MoonODR 0.1.
  let scl = ss
  let mut snorm = 0.0
  // Hold the parameters which are on a bound and would improve the model by
  // crossing it (odrpack.f90:486-496).
  for k in 0..<npp {
    if self.loweru[k] == self.upperu[k] {
      bound[k] = 3
    } else {
      let mut gk = 0.0
      for i in 0..<n {
        gk += fjacb[k * n + i] * f[i]
      }
      if betac[k] <= self.loweru[k] {
        bound[k] = if gk > 0.0 { 2 } else { 0 }
      } else if betac[k] >= self.upperu[k] {
        bound[k] = if gk < 0.0 { 1 } else { 0 }
      } else {
        bound[k] = 0
      }
    }
  }
  // Main loop - each pass holds at least one parameter more, or releases
  // one (odrpack.f90:498-658).
  while true {
    let mut nfree = 0
    for k in 0..<npp {
      if bound[k] == 0 {
        self.free[nfree] = k
        nfree += 1
      }
    }
    if nfree == npp {
      taur = self.tau
      snorm = 0.0
      let ir : IRef = { val: 0, }
      let rc : DRef = { val: 0.0, }
      let tr_taur : DRef = { val: taur, }
      let istopc = self.trust_region(
        f,
        fjacb,
        npp,
        fjacd,
        delta,
        ss,
        self.jpvt,
        tr_taur,
        self.eta,
        s_out,
        t_out,
        nlms,
        ir,
        rc,
      )
      if istopc != 0 {
        return istopc
      }
      taur = tr_taur.val
      self.irank = ir.val
      self.rcond = rc.val
    } else {
      // Set up the problem for the free parameters (odrpack.f90:524-547).
      for k in 0..<npp {
        s_out[k] = 0.0
      }
      for i in 0..<n {
        self.fheld[i] = f[i]
      }
      for k in 0..<npp {
        if bound[k] != 0 && self.spath[k] != 0.0 {
          s_out[k] = self.spath[k]
          for i in 0..<n {
            self.fheld[i] = self.fheld[i] + fjacb[k * n + i] * s_out[k]
          }
        }
      }
      for k in 0..<npp {
        self.g[k] = scl[k] * s_out[k]
      }
      snorm = norm2(self.g, count=npp)
      for ki in 0..<nfree {
        let c = self.free[ki]
        self.ssfree[ki] = scl[c]
        for i in 0..<n {
          self.fjacbfree[ki * n + i] = fjacb[c * n + i]
        }
      }
      // A negative TAU is yet to be initialized by TRUST_REGION
      // (odrpack.f90:542-547).
      if self.tau > 0.0 {
        // UPSTREAM: src/odrpack_core.f90:544 — the floor is p1**2, i.e.
        // 0.1_dp**2 = 0.010000000000000002 (one ulp above the 0.01 literal).
        taur = self.tau *
          fsqrt(fmax(1.0 - snorm / self.tau * (snorm / self.tau), 0.1 * 0.1))
      } else {
        taur = self.tau
      }
      let rank : IRef = { val: 0, }
      let rc : DRef = { val: 0.0, }
      if nfree >= 1 || self.isodr {
        let tr_taur : DRef = { val: taur, }
        let istopc = self.trust_region(
          self.fheld,
          self.fjacbfree,
          nfree,
          fjacd,
          delta,
          self.ssfree,
          self.jpvtfree,
          tr_taur,
          self.eta,
          self.sfree,
          t_out,
          nlms,
          rank,
          rc,
        )
        if istopc != 0 {
          return istopc
        }
        taur = tr_taur.val
        for ki in 0..<nfree {
          s_out[self.free[ki]] = self.sfree[ki]
        }
      } else {
        // There is nothing left to estimate (odrpack.f90:561-568).
        self.alpha = 0.0
        taur = 0.0
        nlms.val = 1
        rc.val = 1.0
        rank.val = 0
      }
      self.rcond = rc.val
      // Express the pivoting in terms of all parameters, with the dropped
      // ones at the end (odrpack.f90:570-589).
      let rankv = rank.val
      self.irank = rankv
      let mut i = 0
      for k in 0..<(nfree - rankv) {
        self.jpvt[i] = self.free[self.jpvtfree[k]]
        i += 1
      }
      for k in 0..<npp {
        if bound[k] != 0 {
          self.jpvt[i] = k
          i += 1
        }
      }
      for k in (nfree - rankv)..<nfree {
        self.jpvt[i] = self.free[self.jpvtfree[k]]
        i += 1
      }
      for k in npp..<np {
        self.jpvt[k] = k
      }
    }
    // Find the first bounds reached when moving from the previous step to
    // the new one (odrpack.f90:593-602).
    for k in 0..<npp {
      self.ratio[k] = 2.0
    }
    for k in 0..<npp {
      if bound[k] != 0 {
        continue
      }
      if betac[k] + s_out[k] < self.loweru[k] {
        self.ratio[k] = (self.loweru[k] - betac[k] - self.spath[k]) /
          (s_out[k] - self.spath[k])
      } else if betac[k] + s_out[k] > self.upperu[k] {
        self.ratio[k] = (self.upperu[k] - betac[k] - self.spath[k]) /
          (s_out[k] - self.spath[k])
      }
    }
    let mut any_le = false
    for k in 0..<npp {
      if self.ratio[k] <= 1.0 {
        any_le = true
      }
    }
    if any_le {
      // Move until there, and hold the parameters that reached a bound. The
      // first one is always held (odrpack.f90:604-622).
      let mut kmin = 0
      let mut minv = self.ratio[0]
      for k in 1..<npp {
        if self.ratio[k] < minv {
          minv = self.ratio[k]
          kmin = k
        }
      }
      let theta = minv
      for k in 0..<npp {
        if bound[k] != 0 {
          continue
        }
        if self.ratio[k] > theta && k != kmin {
          self.spath[k] = self.spath[k] + theta * (s_out[k] - self.spath[k])
        } else if betac[k] + s_out[k] < self.loweru[k] {
          bound[k] = 2
          self.spath[k] = self.loweru[k] - betac[k]
        } else {
          bound[k] = 1
          self.spath[k] = self.upperu[k] - betac[k]
        }
      }
    } else {
      // The step is feasible - release the parameter with the largest slope
      // away from its bound (odrpack.f90:624-656).
      if nfree == npp || nrel >= 2 * npp {
        break
      }
      for i in 0..<n {
        // UPSTREAM: src/odrpack_core.f90:630-637 — the fjacb*s dot product
        // is formed FIRST and then added to f (not folded into a running
        // sum starting at f).
        let mut dot = 0.0
        for k in 0..<npp {
          dot += fjacb[k * n + i] * s_out[k]
        }
        let mut v = f[i] + dot
        if self.isodr {
          v = v + fjacd[i] * t_out[i]
        }
        self.wrk2[i] = v
      }
      // UPSTREAM: odrpack_core.f90:639 uses krel = 0 as "no candidate" with
      // 1-based columns; this port is 0-based, so column 0 would collide with
      // the sentinel. Use -1 here and test krel < 0.
      let mut krel = -1
      let mut gradmax = fsqrt(self.eta) * norm2(f)
      for k in 0..<npp {
        if bound[k] == 0 || bound[k] == 3 {
          continue
        }
        let mut gsum = 0.0
        for i in 0..<n {
          gsum += fjacb[k * n + i] * self.wrk2[i]
        }
        // UPSTREAM: src/odrpack_core.f90:643 — alpha2*scl(k)**2*s(k), i.e.
        // (alpha*(scl*scl))*s.
        let grad = gsum + self.alpha * (scl[k] * scl[k]) * s_out[k]
        let gradv = if bound[k] == 2 { -grad } else { grad }
        let nk = norm2(fjacb, start=k * n, count=n)
        if gradv > gradmax * nk {
          gradmax = gradv / nk
          krel = k
        }
      }
      if krel < 0 {
        break
      }
      nrel += 1
      bound[krel] = 0
      for k in 0..<npp {
        self.spath[k] = s_out[k]
      }
    }
  }
  if self.tau < 0.0 {
    self.tau = @math.hypot(taur, snorm)
  }
  shifted.val = if snorm > 0.0 { 1 } else { 0 }
  0
}

///|
/// UPSTREAM: src/odrpack_core.f90:3076-3387 lcstep — adapted (q = m = 1)
/// Compute the locally constrained steps s and t, and phi(alpha), for a
/// problem with `ncols` free parameter columns (the full npp, or the free
/// subset in the bounded active-set method). `kpvt` is this call's pivot
/// buffer (self.jpvt for the full problem, self.jpvtfree for the free
/// subproblem). Returns istopc (0 = ok).
fn Ws::lcstep(
  self : Ws,
  f : FixedArray[Double],
  fjacb : FixedArray[Double],
  ncols : Int32,
  fjacd : FixedArray[Double],
  delta : FixedArray[Double],
  ss : FixedArray[Double],
  kpvt : FixedArray[Int32],
  alpha : Double,
  epsfcn : Double,
  s_out : FixedArray[Double],
  t_out : FixedArray[Double],
  phi : DRef,
  irank : IRef,
  rcond : DRef,
  forvcv : Bool,
) -> Int32 {
  let n = self.n
  let isodr = self.isodr
  if ncols < 1 {
    irank.val = 0
    rcond.val = 1.0
  }
  // Set up KPVT if ALPHA = 0 (odrpack.f90:3195-3203).
  let mut kp = ncols
  if alpha == 0.0 {
    for k in 0..<ncols {
      kpvt[k] = k
    }
  } else {
    kp = ncols - irank.val
  }
  // UPSTREAM: src/odrpack_core.f90:3274-3277 — immediately before the QR,
  // ALPHA = 0 means a pivoted factorization with ALL columns free
  // (kpvt = 0; LINPACK treats jpvt > 0 as "initial column", which would
  // disable norm-based pivoting). The pivot-order kpvt above is consumed
  // by the OMEGA/scaling phase (tfjacb below indexes fjacb through it) and
  // only THEN overwritten, exactly like upstream.
  let qrdc_pivoted = alpha == 0.0
  let tfjacb = self.tfjacb
  let wrk2 = self.wrk2
  if isodr {
    // T = WD * DELTA = D*G2 (odrpack.f90:3211-3213)
    for i in 0..<n {
      t_out[i] = self.wx[i] * delta[i]
    }
    for i in 0..<n {
      // Compute E = (D**2 + ALPHA*TT**2) and factor it (1x1 fctr)
      // (odrpack.f90:3215-3223).
      let e = esubi1(self.wx, self.tt, alpha, i)
      let r_ee = fctr1(e)
      if r_ee < 0.0 {
        return 60000
      }
      // OMEGA, such that trans(OMEGA)*OMEGA = 1 + FJACD^2/E
      // (odrpack.f90:3224-3235: VEVTR computes ve = FJACD/r_ee with ONE
      // solve and then dot(ve,ve); fctr factors 1 + that. Dividing by
      // e = r_ee*r_ee instead rounds differently.)
      let ve = fjacd[i] / r_ee
      let om2 = 1.0 + ve * ve
      let r_om = fctr1(om2)
      if r_om < 0.0 {
        return 60000
      }
      // WRK1 = trans(FJACD)*inv(trans(OMEGA)*OMEGA): upstream performs TWO
      // 1x1 triangular solves (odrpack.f90:3240-3241), i.e. one division by
      // r_om per solve — (fjacd/r_om)/r_om, not fjacd/(r_om*r_om).
      self.wrk1[i] = fjacd[i] / r_om / r_om
      // WRK5 = inv(E)*D*G2: two solves (odrpack.f90:3246-3247).
      let wrk5 = t_out[i] / r_ee / r_ee
      // TFJACB = inv(trans(OMEGA))*FJACB, scaled by 1/ss
      // (odrpack.f90:3249-3254).
      for k in 0..<kp {
        let c = kpvt[k]
        tfjacb[k * n + i] = fjacb[c * n + i] / r_om
        tfjacb[k * n + i] = tfjacb[k * n + i] / ss[c]
      }
      // WRK2 = inv(trans(OMEGA))*(V*inv(E)*D**2*G2 - G1)
      // (odrpack.f90:3256-3262; one 1x1 solve).
      wrk2[i] = (fjacd[i] * wrk5 - f[i]) / r_om
    }
  } else {
    // OLS: no OMEGA/E machinery (odrpack.f90:3266-3271).
    for k in 0..<kp {
      let c = kpvt[k]
      for i in 0..<n {
        tfjacb[k * n + i] = fjacb[c * n + i] / ss[c]
      }
    }
    for i in 0..<n {
      wrk2[i] = -f[i]
    }
  }
  // Compute S: QR factorization (with column pivoting if ALPHA = 0) of the
  // n x kp matrix TFJACB (odrpack.f90:3273-3283).
  if qrdc_pivoted {
    for k in 0..<ncols {
      kpvt[k] = 0
    }
  }
  let ipvt = if qrdc_pivoted { 1 } else { 0 }
  dqrdc(tfjacb, n, n, kp, self.qraux, kpvt, self.qrdc_work, ipvt)
  qr_qty(tfjacb, n, n, kp, self.qraux, wrk2)
  // Eliminate alpha part using Givens rotations (odrpack.f90:3289-3305).
  if alpha != 0.0 {
    for i in 0..<ncols {
      s_out[i] = 0.0
    }
    let sqrta = fsqrt(alpha)
    for k1 in 0..<kp {
      for k in 0..<kp {
        self.wrk3[k] = 0.0
      }
      self.wrk3[k1] = sqrta
      for k2 in k1..<kp {
        let (r, _, co, si) = drotg(tfjacb[k2 * n + k2], self.wrk3[k2])
        tfjacb[k2 * n + k2] = r
        if k2 + 1 < kp {
          // drot over rows k2..kp-1 of column k2+1 against wrk3[k2+1..]
          drot2(
            tfjacb,
            (k2 + 1) * n + k2,
            self.wrk3,
            k2 + 1,
            kp - k2 - 1,
            c=co,
            s=si,
            // UPSTREAM: linpack-era drot with INCX = n*q - the rotation walks
            // across the parameter columns of fixed row k2 (stride n).
            xstride=n,
          )
        }
        let c1 = kpvt[k1]
        let temp = co * wrk2[k2] + si * s_out[c1]
        s_out[c1] = -si * wrk2[k2] + co * s_out[c1]
        wrk2[k2] = temp
      }
    }
  }
  // Compute solution - eliminate variables if necessary
  // (odrpack.f90:3307-3322).
  if ncols >= 1 && alpha == 0.0 {
    while kp >= 1 {
      // Estimate RCOND - U will contain approx null vector
      rcond.val = dtrco_upper(tfjacb, n, kp, self.u)
      if !(rcond.val <= epsfcn) {
        break
      }
      // IMAX is the column to remove - use DCHEX and fix KPVT
      let mut imax = 0
      let mut maxv = self.u[0].abs()
      for k in 1..<kp {
        let a = self.u[k].abs()
        if a > maxv {
          maxv = a
          imax = k
        }
      }
      if imax != kp - 1 {
        dchex_left(tfjacb, n, kp, imax, kp - 1, wrk2, self.chex_c, self.chex_s)
        // KPVT(IMAX:KP) = CSHIFT(KPVT(IMAX:KP), 1)
        let first = kpvt[imax]
        for k in imax..<(kp - 1) {
          kpvt[k] = kpvt[k + 1]
        }
        kpvt[kp - 1] = first
      }
      kp = kp - 1
    }
    irank.val = ncols - kp
  }
  if forvcv {
    return 0
  }
  // Backsolve and unscramble (odrpack.f90:3326-3339).
  if ncols >= 1 {
    for i in kp..<ncols {
      wrk2[i] = 0.0
    }
    if kp >= 1 {
      let inf = triu_solve(tfjacb, n, kp, wrk2)
      if inf != 0 {
        return 60000
      }
    }
    for i in 0..<ncols {
      let c = kpvt[i]
      s_out[c] = wrk2[i] / ss[c]
    }
  }
  if isodr {
    // NOTE: T and WRK1 have been initialized above, where
    //   T    = WD * DELTA = D*G2
    //   WRK1 = trans(FJACD)*(I-FJACD*inv(P)*trans(FJACD))
    // (odrpack.f90:3341-3374).
    for i in 0..<n {
      let e = esubi1(self.wx, self.tt, alpha, i)
      let r_ee = fctr1(e)
      if r_ee < 0.0 {
        return 60000
      }
      // WRK5 = inv(E)*D*G2
      // Two solves (odrpack.f90:3356-3358).
      let wrk5 = t_out[i] / r_ee / r_ee
      // WRK2 = G1 + FJACB*S - FJACD*WRK5
      let mut dot = 0.0
      for k in 0..<ncols {
        dot += fjacb[k * n + i] * s_out[k]
      }
      wrk2[i] = f[i] + dot - fjacd[i] * wrk5
      // T(I) = -(WRK1*WRK2 + T(I)), solved against E with two solves
      // (odrpack.f90:3366-3372).
      t_out[i] = -(self.wrk1[i] * wrk2[i] + t_out[i])
      t_out[i] = t_out[i] / r_ee / r_ee
    }
  }
  // Compute PHI(ALPHA) from scaled S and T (odrpack.f90:3378-3385).
  let mut count = ncols
  for k in 0..<ncols {
    self.g[k] = ss[k] * s_out[k]
  }
  if isodr {
    for i in 0..<n {
      self.g[ncols + i] = self.tt[i] * t_out[i]
    }
    count = ncols + n
  }
  phi.val = norm2(self.g, count~)
  0
}
