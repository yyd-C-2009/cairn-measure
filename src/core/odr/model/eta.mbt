///|
/// UPSTREAM: src/odrpack_core.f90:3991-4020 select_row — kept (m = 1)
/// First row of `xplusd` with no zeros, else the first row (0-based).
fn select_row(xplusd : FixedArray[Double]) -> Int32 {
  for i in 0..<xplusd.length() {
    if xplusd[i] != 0.0 {
      return i
    }
  }
  0
}

///|
/// UPSTREAM: src/odrpack_core.f90:754-925 eta_fcn — adapted (q = 1,
/// prepare-time: returns only the number of good digits `neta`; the noise
/// estimate `eta` itself is recomputed by the solver at solve time).
/// Runs the upstream five-point perturbation experiment around `beta` at
/// `xplusd`, honoring bounds and the free-parameter mask. Returns `None`
/// when the bounds are too tight for the perturbations (upstream fatal
/// info 90010) or the model fails.
fn eta_neta(
  model : @types.ModelFn,
  beta : FixedArray[Double],
  xplusd : FixedArray[Double],
  bfree : FixedArray[Bool],
  lower : FixedArray[Double],
  upper : FixedArray[Double],
  epsmac : Double,
) -> Int32? {
  let np = beta.length()
  let stp = 100.0 * epsmac
  let mut eta = epsmac
  // Points -2..2 per parameter (upstream parpts(-2:2, np)).
  let parpts = FixedArray::make(5 * np, 0.0)
  for k in 0..<np {
    parpts[2 * np + k] = beta[k]
    for ji in 0..<5 {
      let j = ji - 2
      if j != 0 {
        parpts[ji * np + k] = if bfree[k] {
          beta[k] + j.to_double() * stp * beta[k]
        } else {
          beta[k]
        }
      }
    }
  }
  // Adjust the points to uphold the boundary constraints (upstream 858-883).
  for k in 0..<np {
    let diff = parpts[4 * np + k] - parpts[0 * np + k]
    let sbk : Int32 = if diff > 0.0 { 1 } else if diff < 0.0 { -1 } else { 0 }
    if sbk == 0 {
      // parpts(+/-2) == beta(k); validated inside the bounds, nothing to do.
      continue
    }
    let hi = (sbk * 2 + 2) * np + k
    let lo = (-sbk * 2 + 2) * np + k
    if parpts[hi] > upper[k] {
      let shift = upper[k] - parpts[hi]
      parpts[hi] = upper[k]
      // Shift every point except the pinned one (upstream DO -sbk*2, sbk*1).
      for ji in 0..<5 {
        let j = ji - 2
        if j != sbk * 2 {
          parpts[ji * np + k] = parpts[ji * np + k] + shift
        }
      }
      if parpts[lo] < lower[k] {
        return None
      }
    }
    if parpts[lo] < lower[k] {
      let shift = lower[k] - parpts[lo]
      parpts[lo] = lower[k]
      for ji in 0..<5 {
        let j = ji - 2
        if j != -sbk * 2 {
          parpts[ji * np + k] = parpts[ji * np + k] + shift
        }
      }
      if parpts[hi] > upper[k] {
        return None
      }
    }
  }
  // Evaluate the model at the five parameter points, row nrow only
  // (upstream 885-901); full sweeps so failure semantics match.
  let nrow = select_row(xplusd)
  let wrk7 = FixedArray::make(5, 0.0)
  let trial_beta = FixedArray::make(np, 0.0)
  for ji in 0..<5 {
    let mut identical = true
    for k in 0..<np {
      if parpts[ji * np + k] != beta[k] {
        identical = false
        break
      }
    }
    if identical {
      wrk7[ji] = model(xplusd[nrow], beta)
    } else {
      for k in 0..<np {
        trial_beta[k] = parpts[ji * np + k]
      }
      let v = model(xplusd[nrow], trial_beta)
      if v.is_nan() || v.is_inf() {
        return None
      }
      wrk7[ji] = v
    }
  }
  // ETA/NETA computation (upstream 903-923).
  let mut a = 0.0
  let mut b = 0.0
  for ji in 0..<5 {
    a += wrk7[ji]
    b += (ji - 2).to_double() * wrk7[ji]
  }
  a = 0.2 * a
  b = 0.1 * b
  let fac = if wrk7[2] != 0.0 && (wrk7[3] + wrk7[1]).abs() > 100.0 * epsmac {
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
  Some((0.5 - @math.log10(eta)).max(2.0).to_int())
}
