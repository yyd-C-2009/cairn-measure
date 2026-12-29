///|
/// Internal derivative plan shared by the provider closures: scales,
/// good-digits estimate, diff mode, masks, bounds, optional analytic
/// hooks, and a shared baseline cache (exact-keyed) so the beta- and
/// x-Jacobian providers evaluate the baseline sweep once per Jacobian
/// evaluation instead of twice.
priv struct DerivPlan {
  model : @types.ModelFn
  n : Int32
  p : Int32
  ssf : FixedArray[Double]
  tt : FixedArray[Double]
  neta : Int32
  central : Bool
  bfree : FixedArray[Bool]
  xfree : FixedArray[Bool]
  lower : FixedArray[Double]
  upper : FixedArray[Double]
  jac_beta : @types.JacBetaFn?
  jac_x : @types.JacXFn?
  mut cache_valid : Bool
  cache_beta : FixedArray[Double]
  cache_xs : FixedArray[Double]
  cache_fn : FixedArray[Double]
  row : FixedArray[Double]
}

///|
/// Return the baseline model values at (beta, xs), using the shared cache
/// when the key matches exactly (bitwise comparison of the cached beta and
/// xs buffers; O(n) compare against an O(n) model sweep).
fn DerivPlan::baseline(
  self : DerivPlan,
  beta : FixedArray[Double],
  xs : FixedArray[Double],
) -> FixedArray[Double] {
  let mut same = self.cache_valid &&
    self.cache_beta.length() == beta.length() &&
    self.cache_xs.length() == xs.length()
  if same {
    for k in 0..<self.p {
      if self.cache_beta[k] != beta[k] {
        same = false
        break
      }
    }
  }
  if same {
    for i in 0..<self.n {
      if self.cache_xs[i] != xs[i] {
        same = false
        break
      }
    }
  }
  if !same {
    for i in 0..<self.n {
      self.cache_fn[i] = (self.model)(xs[i], beta)
    }
    for k in 0..<self.p {
      self.cache_beta[k] = beta[k]
    }
    for i in 0..<self.n {
      self.cache_xs[i] = xs[i]
    }
    self.cache_valid = true
  }
  self.cache_fn
}

///|
/// UPSTREAM: src/odrpack_core.f90:2158-2333 jac_fwdiff and 1946-2156
/// jac_cdiff — adapted to the MoonODR provider interface (q = m = 1; the
/// baseline `fn` is rebuilt by `DerivPlan::baseline` instead of reusing the
/// workspace buffer; fixed-parameter columns are zeroed like upstream's
/// ifixb(k) == 0 branch; a bounds-too-tight situation (upstream fatal
/// info 60001) marks the whole output non-finite, which the solver reports
/// through the model-rejection stop path).
fn DerivPlan::jacb_fd(
  self : DerivPlan,
  beta : FixedArray[Double],
  xs : FixedArray[Double],
  out : FixedArray[Double],
) -> Unit {
  let p = self.p
  let n = self.n
  let fn0 = self.baseline(beta, xs)
  // Work on a copy so the solver's beta buffer is never mutated.
  let beta_work = FixedArray::make(p, 0.0)
  for k in 0..<p {
    beta_work[k] = beta[k]
  }
  for k in 0..<p {
    if !self.bfree[k] {
      // Fixed parameter (upstream ifixb(k) == 0): zero column.
      for i in 0..<n {
        out[i * p + k] = 0.0
      }
      continue
    }
    let betak = beta_work[k]
    let ssfk = self.ssf[k]
    if self.central {
      // ---- central differences (upstream 2039-2098) ----
      let mut wrk3 = betak + derstep(1, betak, ssfk, self.neta) - betak
      beta_work[k] = betak + wrk3
      if beta_work[k] > self.upper[k] {
        beta_work[k] = self.upper[k]
      } else if beta_work[k] < self.lower[k] {
        beta_work[k] = self.lower[k]
      }
      if beta_work[k] - 2.0 * wrk3 < self.lower[k] {
        beta_work[k] = self.lower[k] + 2.0 * wrk3
      } else if beta_work[k] - 2.0 * wrk3 > self.upper[k] {
        beta_work[k] = self.upper[k] + 2.0 * wrk3
      }
      if beta_work[k] > self.upper[k] || beta_work[k] < self.lower[k] {
        // Upstream info = 60001: bounds too tight for the difference.
        for idx in 0..<(n * p) {
          out[idx] = 0.0 / 0.0
        }
        return
      }
      let f_plus = if beta_work[k] == betak {
        fn0
      } else {
        let f = FixedArray::make(n, 0.0)
        for i in 0..<n {
          f[i] = (self.model)(xs[i], beta_work)
        }
        f
      }
      let betap = beta_work[k]
      beta_work[k] = betap - 2.0 * wrk3
      if beta_work[k] > self.upper[k] || beta_work[k] < self.lower[k] {
        // The steps fit between the bounds - the point is outside only
        // because of rounding (upstream 2078-2082).
        beta_work[k] = if beta_work[k] > self.upper[k] {
          self.upper[k]
        } else {
          self.lower[k]
        }
        wrk3 = (betap - beta_work[k]) / 2.0
      }
      let f_minus = if beta_work[k] == betak {
        fn0
      } else {
        let f = FixedArray::make(n, 0.0)
        for i in 0..<n {
          f[i] = (self.model)(xs[i], beta_work)
        }
        f
      }
      let denom = 2.0 * wrk3
      for i in 0..<n {
        out[i * p + k] = (f_plus[i] - f_minus[i]) / denom
      }
      beta_work[k] = betak
    } else {
      // ---- forward differences (upstream 2249-2284) ----
      let mut step = derstep(0, betak, ssfk, self.neta)
      let mut wrk3 = betak + step - betak
      beta_work[k] = betak + wrk3
      if beta_work[k] > self.upper[k] {
        step = -step
        wrk3 = betak + step - betak
        beta_work[k] = betak + wrk3
      }
      if beta_work[k] < self.lower[k] {
        step = -step
        wrk3 = betak + step - betak
        beta_work[k] = betak + wrk3
        if beta_work[k] > self.upper[k] {
          // Upstream info = 60001.
          for idx in 0..<(n * p) {
            out[idx] = 0.0 / 0.0
          }
          return
        }
      }
      for i in 0..<n {
        out[i * p + k] = ((self.model)(xs[i], beta_work) - fn0[i]) / wrk3
      }
      beta_work[k] = betak
    }
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:2101-2154 (central) and 2287-2331
/// (forward) jac_*diff x-part — adapted (m = 1, per-point masks, batched
/// sweeps exactly like upstream: one model sweep per side).
fn DerivPlan::jacd_fd(
  self : DerivPlan,
  beta : FixedArray[Double],
  xs : FixedArray[Double],
  out : FixedArray[Double],
) -> Unit {
  let n = self.n
  // All abscissae fixed: zero column (upstream all(ifixx(:, j) == 0)).
  let mut all_fixed = true
  for i in 0..<n {
    if self.xfree[i] {
      all_fixed = false
      break
    }
  }
  if all_fixed {
    for i in 0..<n {
      out[i] = 0.0
    }
    return
  }
  let fn0 = self.baseline(beta, xs)
  // Step for every free point (upstream 2107-2114 / 2294-2301). The
  // multiplication order matters: upstream computes
  //   sign(1, x) * typj * hstep
  // left-associatively — (sign*typj) first, then * hstep — and then forms
  // the ACTUAL representable increment fl(fl(x + step) - x). Keep the same
  // order or the FD abscissa step differs by 1 ulp and the derivative
  // rounding-noise term shifts the iterates.
  let stp = FixedArray::make(n, 0.0)
  for i in 0..<n {
    let typj = typical_size_x(xs[i], self.tt[i])
    let hi = if xs[i] < 0.0 { -1.0 } else { 1.0 }
    let mode = if self.central { 1 } else { 0 }
    let step = hi * typj * hstep(mode, self.neta)
    stp[i] = xs[i] + step - xs[i]
  }
  // f at xplusd + stp (one sweep).
  let f_plus = FixedArray::make(n, 0.0)
  for i in 0..<n {
    f_plus[i] = (self.model)(xs[i] + stp[i], beta)
  }
  if self.central {
    // f at xplusd - stp (one sweep; upstream 2125-2133).
    let f_minus = FixedArray::make(n, 0.0)
    for i in 0..<n {
      f_minus[i] = (self.model)(xs[i] - stp[i], beta)
    }
    for i in 0..<n {
      out[i] = if self.xfree[i] {
        (f_plus[i] - f_minus[i]) / (2.0 * stp[i])
      } else {
        0.0
      }
    }
  } else {
    for i in 0..<n {
      out[i] = if self.xfree[i] { (f_plus[i] - fn0[i]) / stp[i] } else { 0.0 }
    }
  }
}

///|
/// Build the Problem.jacb provider: analytic dispatch when
/// `options.jac_beta` is set, upstream-semantics finite differences
/// otherwise (row-major n*p output, raw derivatives).
fn DerivPlan::build_jacb(
  self : DerivPlan,
) -> (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit {
  match self.jac_beta {
    Some(jb) =>
      fn(beta, xs, out) {
        let n = self.n
        let p = self.p
        for i in 0..<n {
          jb(xs[i], beta, self.row)
          for k in 0..<p {
            out[i * p + k] = self.row[k]
          }
        }
      }
    None => fn(beta, xs, out) { self.jacb_fd(beta, xs, out) }
  }
}

///|
/// Build the Problem.jacd provider: analytic dispatch when
/// `options.jac_x` is set, upstream-semantics finite differences
/// otherwise (length-n output, raw derivatives).
fn DerivPlan::build_jacd(
  self : DerivPlan,
) -> (FixedArray[Double], FixedArray[Double], FixedArray[Double]) -> Unit {
  match self.jac_x {
    Some(jx) =>
      fn(beta, xs, out) {
        for i in 0..<self.n {
          out[i] = jx(xs[i], beta)
        }
      }
    None => fn(beta, xs, out) { self.jacd_fd(beta, xs, out) }
  }
}
