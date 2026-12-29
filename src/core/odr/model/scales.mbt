///|
/// UPSTREAM: src/odrpack_core.f90:3909-3964 scale_beta — kept (0-based)
/// Select scaling values for `beta` according to the ODRPACK95 reference
/// guide. Identical logic is ported in `src/solver` (package-private);
/// this copy feeds the finite-difference step sizes in the model layer,
/// which must match the solver's scales exactly (both derive from the same
/// initial `beta0`).
pub fn scale_beta(beta : FixedArray[Double], ssf : FixedArray[Double]) -> Unit {
  let np = beta.length()
  let mut bmax = beta[0].abs()
  for k in 1..<np {
    let v = beta[k].abs()
    if v > bmax {
      bmax = v
    }
  }
  if bmax == 0.0 {
    // All input values of BETA are zero.
    for k in 0..<np {
      ssf[k] = 1.0
    }
  } else {
    let mut bmin = bmax
    for k in 0..<np {
      if beta[k] != 0.0 {
        let v = beta[k].abs()
        if v < bmin {
          bmin = v
        }
      }
    }
    let bigdif = @math.log10(bmax) - @math.log10(bmin) >= 1.0
    for k in 0..<np {
      if beta[k] == 0.0 {
        ssf[k] = 10.0 / bmin
      } else if bigdif {
        ssf[k] = 1.0 / beta[k].abs()
      } else {
        ssf[k] = 1.0 / bmax
      }
    }
  }
}

///|
/// UPSTREAM: src/odrpack_core.f90:3966-3989 scale_delta — kept (m = 1)
/// Scaling values for `delta` from the independent variable.
pub fn scale_delta(x : FixedArray[Double], tt : FixedArray[Double]) -> Unit {
  scale_beta(x, tt)
}
