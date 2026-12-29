///|
/// Triangular condition estimate (LINPACK DTRCO) and triangular solves
/// (LINPACK DTRSL), ported from ODRPACK95's `src/linpack.f`. Upstream the
/// solver uses them on the leading `kp x kp` upper triangle of the pivoted
/// QR factor to decide and repair rank deficiency in `lcstep`
/// (src/odrpack_core.f90:3311 and src/odrpack_core.f90:3330).

///|
/// Result of `dtrco`: the reciprocal-condition estimate and the
/// approximate null vector `z` (length `n`).
pub(all) struct CondEst {
  rcond : Double
  z : FixedArray[Double]
}

///|
/// UPSTREAM: src/linpack.f:888-1066 DTRCO — kept
///
/// Estimate the reciprocal condition number of the `n x n` triangular
/// matrix in `t` (leading dimension `ldt`; only the referenced triangle is
/// read: upper when `lower` is false — the upstream `job != 0` case used
/// everywhere in ODRPACK95 — lower when `lower` is true).
///
/// Returns `rcond`, an estimate of `1/(||T||_1 * ||T^-1||_1)`: relative
/// perturbations of size eps in `T`/`b` may perturb the solution by up to
/// `eps/rcond`. If `1 + rcond == 1`, `T` is singular to working precision;
/// `rcond = 0` on exact singularity or estimate underflow. `z` is an
/// approximate null vector with `||T z|| ~ rcond * ||T|| * ||z||` when `T`
/// is near-singular; the solver picks the drop column as
/// `argmax |z|` (upstream `maxloc(abs(u(1:kp)))`,
/// src/odrpack_core.f90:3314).
///
/// Upstream returns through the `RCOND`/`Z` arguments; adapted here to a
/// result struct (allocation: one length-`n` vector per call).
pub fn dtrco(
  t : FixedArray[Double],
  ldt : Int32,
  n : Int32,
  lower~ : Bool = false,
) -> CondEst {
  let zero = 0.0
  let one = 1.0
  let z : FixedArray[Double] = FixedArray::make(n, zero)
  // Compute the 1-norm of T (maximum absolute column sum of the triangle).
  let mut tnorm = zero
  for j in 1..<=n {
    let (l, i1) = if lower { (n + 1 - j, j) } else { (j, 1) }
    let colsum = dasum(l, t, 1, xoff=moff(ldt, i1, j))
    if colsum > tnorm {
      tnorm = colsum
    }
  }
  // Solve trans(T)*Y = E, growing E's components for maximum local growth;
  // rescale Y (=Z) whenever it threatens to overflow.
  let mut ek = one
  for kk in 1..<=n {
    let k = if lower { n + 1 - kk } else { kk }
    if z[k - 1] != zero {
      ek = fsign(ek, -z[k - 1])
    }
    if (ek - z[k - 1]).abs() > t[moff(ldt, k, k)].abs() {
      let sc = t[moff(ldt, k, k)].abs() / (ek - z[k - 1]).abs()
      dscal(n, sc, z, 1)
      ek = sc * ek
    }
    let mut wk = ek - z[k - 1]
    let mut wkm = -ek - z[k - 1]
    // S and SM capture the magnitudes BEFORE the division by T(K,K),
    // exactly as upstream; the growth comparison then mixes them with the
    // post-update column sums.
    let mut s = wk.abs()
    let mut sm = wkm.abs()
    if t[moff(ldt, k, k)] == zero {
      wk = one
      wkm = one
    } else {
      wk = wk / t[moff(ldt, k, k)]
      wkm = wkm / t[moff(ldt, k, k)]
    }
    if kk != n {
      let j1 = if lower { 1 } else { k + 1 }
      let j2 = if lower { k - 1 } else { n }
      for j in j1..<=j2 {
        sm = sm + (z[j - 1] + wkm * t[moff(ldt, k, j)]).abs()
        z[j - 1] = z[j - 1] + wk * t[moff(ldt, k, j)]
        s = s + z[j - 1].abs()
      }
      if s < sm {
        let w = wkm - wk
        wk = wkm
        for j in j1..<=j2 {
          z[j - 1] = z[j - 1] + w * t[moff(ldt, k, j)]
        }
      }
    }
    z[k - 1] = wk
  }
  let sc = one / dasum(n, z, 1)
  dscal(n, sc, z, 1)
  let mut ynorm = one
  // Solve T*Z = Y.
  for kk in 1..<=n {
    let k = if lower { kk } else { n + 1 - kk }
    let zk = z[k - 1].abs()
    let tkk = t[moff(ldt, k, k)].abs()
    if zk > tkk {
      let sc = tkk / zk
      dscal(n, sc, z, 1)
      ynorm = sc * ynorm
    }
    if t[moff(ldt, k, k)] != zero {
      z[k - 1] = z[k - 1] / t[moff(ldt, k, k)]
    }
    if t[moff(ldt, k, k)] == zero {
      z[k - 1] = one
    }
    if kk < n {
      let i1 = if lower { k + 1 } else { 1 }
      let w = -z[k - 1]
      daxpy(n - kk, w, t, 1, z, 1, xoff=moff(ldt, i1, k), yoff=i1 - 1)
    }
  }
  let sc = one / dasum(n, z, 1)
  dscal(n, sc, z, 1)
  ynorm = sc * ynorm
  let rcond = if tnorm != zero { ynorm / tnorm } else { zero }
  { rcond, z, }
}

///|
/// UPSTREAM: src/linpack.f:1068-1218 DTRSL — kept
///
/// Solve the triangular system `T * x = b` (when `trans` is false) or
/// `trans(T) * x = b` (when `trans` is true) in place: `b` is overwritten
/// with the solution. `t` (leading dimension `ldt`) is upper triangular
/// when `lower` is false, lower triangular otherwise; only the referenced
/// triangle is read (upstream `job` 00/01/10/11 map to
/// `lower`/`trans` combinations).
///
/// Returns `0` on success, else the 1-based index of the first zero
/// diagonal element of `T` (the system is exactly singular and `b` is
/// left unaltered in that case — upstream `INFO`).
pub fn dtrsl(
  t : FixedArray[Double],
  ldt : Int32,
  n : Int32,
  b : FixedArray[Double],
  lower~ : Bool = false,
  trans~ : Bool = false,
) -> Int32 {
  let zero = 0.0
  // Check for zero diagonal elements first; report the first one and
  // leave `b` unaltered.
  for info in 1..<=n {
    if t[moff(ldt, info, info)] == zero {
      return info
    }
  }
  if !trans && lower {
    // Solve T*X=B, T lower triangular.
    b[0] = b[0] / t[moff(ldt, 1, 1)]
    if n >= 2 {
      for j in 2..<=n {
        let temp = -b[j - 2]
        daxpy(n - j + 1, temp, t, 1, b, 1, xoff=moff(ldt, j, j - 1), yoff=j - 1)
        b[j - 1] = b[j - 1] / t[moff(ldt, j, j)]
      }
    }
  } else if !trans && !lower {
    // Solve T*X=B, T upper triangular.
    b[n - 1] = b[n - 1] / t[moff(ldt, n, n)]
    if n >= 2 {
      for jj in 2..<=n {
        let j = n - jj + 1
        let temp = -b[j]
        daxpy(j, temp, t, 1, b, 1, xoff=moff(ldt, 1, j + 1), yoff=0)
        b[j - 1] = b[j - 1] / t[moff(ldt, j, j)]
      }
    }
  } else if trans && lower {
    // Solve trans(T)*X=B, T lower triangular.
    b[n - 1] = b[n - 1] / t[moff(ldt, n, n)]
    if n >= 2 {
      for jj in 2..<=n {
        let j = n - jj + 1
        let dot = ddot(jj - 1, t, 1, b, 1, xoff=moff(ldt, j + 1, j), yoff=j)
        b[j - 1] = (b[j - 1] - dot) / t[moff(ldt, j, j)]
      }
    }
  } else {
    // Solve trans(T)*X=B, T upper triangular.
    b[0] = b[0] / t[moff(ldt, 1, 1)]
    if n >= 2 {
      for j in 2..<=n {
        let dot = ddot(j - 1, t, 1, b, 1, xoff=moff(ldt, 1, j), yoff=0)
        b[j - 1] = (b[j - 1] - dot) / t[moff(ldt, j, j)]
      }
    }
  }
  0
}
