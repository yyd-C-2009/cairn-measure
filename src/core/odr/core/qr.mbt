///|
/// QR factorization with column pivoting (LINPACK DQRDC) and its
/// apply/solve driver (LINPACK DQRSL), ported from ODRPACK95's
/// `src/linpack.f`. These are the kernels the upstream solver calls in
/// `lcstep` (src/odrpack_core.f90:3282-3287) to build the trust-region
/// step, and in `fctr_semidefinite` (src/odrpack_core.f90:1262).

///|
/// UPSTREAM: src/linpack.f:396-613 DQRDC — kept
///
/// Householder QR factorization `X * P = Q * R` of the `n x p` column-major
/// matrix `x` (buffer `x`, leading dimension `ldx`), with optional column
/// pivoting. Ported with the upstream 1-based arithmetic; buffer accesses
/// convert once via `moff`.
///
/// On entry:
/// - `x` holds the matrix (destroyed).
/// - `jpvt` (length `p`) controls pivoting when `job != 0`, using the
///   upstream three-class convention: `jpvt[j] > 0` marks an *initial*
///   column (moved to the front and frozen), `jpvt[j] < 0` a *final*
///   column (moved to the end and frozen), `jpvt[j] == 0` a *free* column.
///   When `job == 0` it is not referenced.
/// - `qraux` (length `p`) and `work` (length `p`) are caller-provided
///   buffers; `work` is not referenced when `job == 0`.
///
/// On return:
/// - Upper triangle (and diagonal) of `x` hold `R` of the factored matrix;
///   strictly-lower entries hold the Householder data.
/// - `qraux[j]` holds the auxiliary information `dqrsl` needs to recover Q.
/// - With pivoting, `jpvt[j]` is the 1-based index of the original column
///   that ended up in position `j`, so `A[:, jpvt] = Q * R`.
///
/// The per-step pivot choice is "strictly greater" (`qraux(j) > maxnrm`),
/// so ties keep the earliest column, exactly as upstream.
pub fn dqrdc(
  x : FixedArray[Double],
  ldx : Int32,
  n : Int32,
  p : Int32,
  qraux : FixedArray[Double],
  jpvt : FixedArray[Int32],
  work : FixedArray[Double],
  job : Int32,
) -> Unit {
  let zero = 0.0
  let one = 1.0
  let mut pl = 1
  let mut pu = 0
  if job != 0 {
    // Pivoting has been requested. Rearrange the columns according to
    // JPVT: initial columns to the front, final columns to the end.
    for j in 1..<=p {
      let swapj = jpvt[j - 1] > 0
      let negj = jpvt[j - 1] < 0
      jpvt[j - 1] = j
      if negj {
        jpvt[j - 1] = -j
      }
      if swapj {
        if j != pl {
          dswap(n, x, 1, x, 1, xoff=moff(ldx, 1, pl), yoff=moff(ldx, 1, j))
        }
        jpvt[j - 1] = jpvt[pl - 1]
        jpvt[pl - 1] = j
        pl = pl + 1
      }
    }
    pu = p
    for jj in 1..<=p {
      let j = p - jj + 1
      if jpvt[j - 1] < 0 {
        jpvt[j - 1] = -jpvt[j - 1]
        if j != pu {
          dswap(n, x, 1, x, 1, xoff=moff(ldx, 1, pu), yoff=moff(ldx, 1, j))
          let jp = jpvt[pu - 1]
          jpvt[pu - 1] = jpvt[j - 1]
          jpvt[j - 1] = jp
        }
        pu = pu - 1
      }
    }
  }
  // Compute the norms of the free columns.
  if pu >= pl {
    for j in pl..<=pu {
      let nrm = dnrm2(n, x, 1, xoff=moff(ldx, 1, j))
      qraux[j - 1] = nrm
      work[j - 1] = nrm
    }
  }
  // Perform the Householder reduction of x.
  let lup = if n < p { n } else { p }
  for l in 1..<=lup {
    if l >= pl && l < pu {
      // Locate the column of largest norm and bring it into the pivot
      // position (strict > keeps the earliest maximum, as upstream).
      let mut maxnrm = zero
      let mut maxj = l
      for j in l..<=pu {
        if qraux[j - 1] > maxnrm {
          maxnrm = qraux[j - 1]
          maxj = j
        }
      }
      if maxj != l {
        dswap(n, x, 1, x, 1, xoff=moff(ldx, 1, l), yoff=moff(ldx, 1, maxj))
        qraux[maxj - 1] = qraux[l - 1]
        work[maxj - 1] = work[l - 1]
        let jp = jpvt[maxj - 1]
        jpvt[maxj - 1] = jpvt[l - 1]
        jpvt[l - 1] = jp
      }
    }
    qraux[l - 1] = zero
    if l != n {
      // Compute the Householder transformation for column l.
      let nrmxl = dnrm2(n - l + 1, x, 1, xoff=moff(ldx, l, l))
      if nrmxl != zero {
        let xll = x[moff(ldx, l, l)]
        let nrmxl_signed = if xll != zero { fsign(nrmxl, xll) } else { nrmxl }
        dscal(n - l + 1, one / nrmxl_signed, x, 1, xoff=moff(ldx, l, l))
        x[moff(ldx, l, l)] = one + x[moff(ldx, l, l)]
        // Apply the transformation to the remaining columns, updating
        // the norms.
        let lp1 = l + 1
        if p >= lp1 {
          for j in lp1..<=p {
            let t = -ddot(
                n - l + 1,
                x,
                1,
                x,
                1,
                xoff=moff(ldx, l, l),
                yoff=moff(ldx, l, j),
              ) /
              x[moff(ldx, l, l)]
            daxpy(
              n - l + 1,
              t,
              x,
              1,
              x,
              1,
              xoff=moff(ldx, l, l),
              yoff=moff(ldx, l, j),
            )
            if j >= pl && j <= pu && qraux[j - 1] != zero {
              let xlj = x[moff(ldx, l, j)]
              let mut tt = one -
                xlj.abs() / qraux[j - 1] * (xlj.abs() / qraux[j - 1])
              tt = if tt > zero { tt } else { zero }
              let t2 = tt
              let tt2 = one +
                0.05 *
                t2 *
                (qraux[j - 1] / work[j - 1]) *
                (qraux[j - 1] / work[j - 1])
              if tt2 != one {
                qraux[j - 1] = qraux[j - 1] * t2.sqrt()
              } else {
                let nrm = dnrm2(n - l, x, 1, xoff=moff(ldx, l + 1, j))
                qraux[j - 1] = nrm
                work[j - 1] = nrm
              }
            }
          }
        }
        // Save the transformation.
        qraux[l - 1] = x[moff(ldx, l, l)]
        x[moff(ldx, l, l)] = -nrmxl_signed
      }
    }
  }
}

///|
/// UPSTREAM: src/linpack.f:615-886 DQRSL — kept
///
/// Apply the output of `dqrdc` to compute coordinate transformations,
/// projections, and least-squares solutions. For `k <= min(n, p)` let
/// `XK = (X(:, jpvt(1)), ..., X(:, jpvt(k)))`; `dqrdc` produced `Q` and
/// `R` with `XK = Q * (R; 0)`, encoded in `x`/`qraux`.
///
/// The `job` decimal expansion `ABCDE` selects the outputs (upstream
/// convention, 1-based digits):
/// - `A != 0`: `qy = Q * y`
/// - `B != 0` (i.e. any of B..E): `qty = Q^T * y`
/// - `C != 0`: `b = argmin ||y - XK b||` (back-substitution on R; on an
///   exactly singular leading triangle, returns `info = j` (1-based index
///   of the first zero diagonal element) and leaves `b` partially
///   updated)
/// - `D != 0`: `rsd = y - XK b` (also the projection of `y` onto the
///   orthogonal complement of the column space)
/// - `E != 0`: `xb = XK b` (projection onto the column space)
///
/// Array-aliasing rules of the upstream documentation carry over: e.g.
/// passing the same buffer for `y` and `qty` is allowed and is exactly how
/// the solver uses it (job = 1000 in `lcstep`). Buffers for non-requested
/// outputs are not referenced and may be dummies (length >= 2 like the
/// upstream `dum(2)` is safe for the vectors; `b` needs length `k` when C
/// is set).
///
/// Requires `k <= min(n, p)` (upstream precondition).
pub fn dqrsl(
  x : FixedArray[Double],
  ldx : Int32,
  n : Int32,
  k : Int32,
  qraux : FixedArray[Double],
  y : FixedArray[Double],
  qy : FixedArray[Double],
  qty : FixedArray[Double],
  b : FixedArray[Double],
  rsd : FixedArray[Double],
  xb : FixedArray[Double],
  job : Int32,
) -> Int32 {
  let zero = 0.0
  let mut info = 0
  let cqy = job / 10000 != 0
  let cqty = job % 10000 != 0
  let cb = job % 1000 / 100 != 0
  let cr = job % 100 / 10 != 0
  let cxb = job % 10 != 0
  let ju = if k < n - 1 { k } else { n - 1 }
  if ju == 0 {
    // Special action when n = 1 (or k = 0): nothing to reflect.
    if cqy {
      qy[0] = y[0]
    }
    if cqty {
      qty[0] = y[0]
    }
    if cxb {
      xb[0] = y[0]
    }
    if cb {
      if x[moff(ldx, 1, 1)] == zero {
        info = 1
      } else {
        b[0] = y[0] / x[moff(ldx, 1, 1)]
      }
    }
    if cr {
      rsd[0] = zero
    }
    return info
  }
  if cqy {
    dcopy(n, y, 1, qy, 1)
  }
  if cqty {
    dcopy(n, y, 1, qty, 1)
  }
  if cqy {
    // Compute qy = Q * y (reverse order of the Householder reflections).
    for jj in 1..<=ju {
      let j = ju - jj + 1
      if qraux[j - 1] != zero {
        let temp = x[moff(ldx, j, j)]
        x[moff(ldx, j, j)] = qraux[j - 1]
        let t = -ddot(n - j + 1, x, 1, qy, 1, xoff=moff(ldx, j, j), yoff=j - 1) /
          x[moff(ldx, j, j)]
        daxpy(n - j + 1, t, x, 1, qy, 1, xoff=moff(ldx, j, j), yoff=j - 1)
        x[moff(ldx, j, j)] = temp
      }
    }
  }
  if cqty {
    // Compute qty = Q^T * y (forward order of the Householder reflections).
    for j in 1..<=ju {
      if qraux[j - 1] != zero {
        let temp = x[moff(ldx, j, j)]
        x[moff(ldx, j, j)] = qraux[j - 1]
        let t = -ddot(n - j + 1, x, 1, qty, 1, xoff=moff(ldx, j, j), yoff=j - 1) /
          x[moff(ldx, j, j)]
        daxpy(n - j + 1, t, x, 1, qty, 1, xoff=moff(ldx, j, j), yoff=j - 1)
        x[moff(ldx, j, j)] = temp
      }
    }
  }
  // Set up to compute b, rsd, or xb.
  if cb {
    dcopy(k, qty, 1, b, 1)
  }
  let kp1 = k + 1
  if cxb {
    dcopy(k, qty, 1, xb, 1)
  }
  if cr && k < n {
    dcopy(n - k, qty, 1, rsd, 1, xoff=k, yoff=k)
  }
  if cxb && kp1 <= n {
    for i in kp1..<=n {
      xb[i - 1] = zero
    }
  }
  if cr {
    for i in 1..<=k {
      rsd[i - 1] = zero
    }
  }
  if cb {
    // Compute b: back-substitution on the leading k x k upper triangle.
    // Upstream control flow exits at the first zero diagonal element.
    for jj in 1..<=k {
      let j = k - jj + 1
      if x[moff(ldx, j, j)] == zero {
        info = j
        break
      }
      b[j - 1] = b[j - 1] / x[moff(ldx, j, j)]
      if j != 1 {
        let t = -b[j - 1]
        daxpy(j - 1, t, x, 1, b, 1, xoff=moff(ldx, 1, j), yoff=0)
      }
    }
  }
  if cr || cxb {
    // Compute rsd or xb: apply the remaining reflections in reverse order.
    for jj in 1..<=ju {
      let j = ju - jj + 1
      if qraux[j - 1] != zero {
        let temp = x[moff(ldx, j, j)]
        x[moff(ldx, j, j)] = qraux[j - 1]
        if cr {
          let t = -ddot(
              n - j + 1,
              x,
              1,
              rsd,
              1,
              xoff=moff(ldx, j, j),
              yoff=j - 1,
            ) /
            x[moff(ldx, j, j)]
          daxpy(n - j + 1, t, x, 1, rsd, 1, xoff=moff(ldx, j, j), yoff=j - 1)
        }
        if cxb {
          let t = -ddot(
              n - j + 1,
              x,
              1,
              xb,
              1,
              xoff=moff(ldx, j, j),
              yoff=j - 1,
            ) /
            x[moff(ldx, j, j)]
          daxpy(n - j + 1, t, x, 1, xb, 1, xoff=moff(ldx, j, j), yoff=j - 1)
        }
        x[moff(ldx, j, j)] = temp
      }
    }
  }
  info
}

///|
/// Convenience wrapper (reimplemented for ergonomics; composition of the
/// `dqrsl` port): `out = Q * y` for the `n x n` orthogonal factor encoded
/// by `x`/`qraux` after `dqrdc` with `k` processed columns. Allocates the
/// output vector; solver code should call `dqrsl` with workspace buffers
/// instead.
pub fn qr_apply_q(
  x : FixedArray[Double],
  ldx : Int32,
  n : Int32,
  k : Int32,
  qraux : FixedArray[Double],
  y : FixedArray[Double],
) -> FixedArray[Double] {
  let out : FixedArray[Double] = FixedArray::make(n, 0.0)
  let dum : FixedArray[Double] = FixedArray::make(2, 0.0)
  let bdum : FixedArray[Double] = FixedArray::make(
    if k > 0 {
      k
    } else {
      1
    },
    0.0,
  )
  ignore(dqrsl(x, ldx, n, k, qraux, y, out, dum, bdum, dum, dum, 10000))
  out
}

///|
/// Convenience wrapper (reimplemented for ergonomics; composition of the
/// `dqrsl` port): `out = Q^T * y`. Allocates the output vector.
pub fn qr_apply_qt(
  x : FixedArray[Double],
  ldx : Int32,
  n : Int32,
  k : Int32,
  qraux : FixedArray[Double],
  y : FixedArray[Double],
) -> FixedArray[Double] {
  let out : FixedArray[Double] = FixedArray::make(n, 0.0)
  let dum : FixedArray[Double] = FixedArray::make(2, 0.0)
  ignore(dqrsl(x, ldx, n, k, qraux, y, dum, out, dum, dum, dum, 1000))
  out
}

///|
/// Convenience wrapper (reimplemented for ergonomics; composition of the
/// `dqrsl` port): least-squares solve `min ||y - XK b||` returning
/// `(b, rsd, info)` with `b` of length `k` (components correspond to the
/// pivoted columns `jpvt(1..k)`) and `rsd` of length `n`. Allocates fresh
/// output vectors; solver code should call `dqrsl` with workspace buffers.
/// `info != 0` reports the first exactly-singular diagonal of R (1-based).
pub fn qr_lsq(
  x : FixedArray[Double],
  ldx : Int32,
  n : Int32,
  k : Int32,
  qraux : FixedArray[Double],
  y : FixedArray[Double],
) -> (FixedArray[Double], FixedArray[Double], Int32) {
  let b : FixedArray[Double] = FixedArray::make(k, 0.0)
  let rsd : FixedArray[Double] = FixedArray::make(n, 0.0)
  let qty : FixedArray[Double] = FixedArray::make(n, 0.0)
  let dum : FixedArray[Double] = FixedArray::make(2, 0.0)
  let info = dqrsl(x, ldx, n, k, qraux, y, dum, qty, b, rsd, dum, 110)
  (b, rsd, info)
}
