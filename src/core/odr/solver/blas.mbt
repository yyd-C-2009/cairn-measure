///|
/// Local numeric primitives for the solver (stable norm, Givens rotations,
/// QR with column pivoting, triangular solves and condition estimates).
///
/// UPSTREAM: external/blas/dnrm2.f90:88-199 DNRM2 — kept (Blue three-accumulator algorithm)
/// UPSTREAM: external/blas/drotg.f90:91-151 DROTG — kept
/// UPSTREAM: src/linpack.f:396-613 DQRDC — kept (0-based index translation)
/// UPSTREAM: src/linpack.f:615-886 DQRSL — adapted (only the JOB=1000 QTY path is needed)
/// UPSTREAM: src/linpack.f:888-1066 DTRCO — adapted (upper-triangular JOB/=0 branch only)
/// UPSTREAM: src/linpack.f:9-262 DCHEX — adapted (only the JOB=2 left circular shift is used)
/// UPSTREAM: src/linpack.f:1068-1218 DTRSL — adapted (only the JOB=01 upper-triangular solve)
///
/// These live in `src/solver` for now because `src/core` (agent A) had not
/// published its primitives when this port was written; see the package
/// report. Every routine is package-private so the swap to `@core` calls is
/// mechanical.

///|
/// DSIGN transfer-of-sign (Fortran semantics: |a| carries the sign of b,
/// with b = 0 counting as positive).
fn fsign(a : Double, b : Double) -> Double {
  if b < 0.0 {
    -a.abs()
  } else {
    a.abs()
  }
}

///|
/// Fortran-style scalar helpers (the core library exposes these as Double
/// methods; the short names keep the ported Fortran expressions readable).
fn fsqrt(x : Double) -> Double {
  x.sqrt()
}

///|
fn fmin(a : Double, b : Double) -> Double {
  if a < b {
    a
  } else {
    b
  }
}

///|
fn fmax(a : Double, b : Double) -> Double {
  if a > b {
    a
  } else {
    b
  }
}

///|
fn imin(a : Int32, b : Int32) -> Int32 {
  if a < b {
    a
  } else {
    b
  }
}

///|
/// Fortran IEEE double constants used by the ported BLAS/LINPACK kernels.
/// 2.220446049250313e-16 is `epsilon(0.0_dp)`; 2^-1022/2^1023 are the safe
/// range bounds used by DROTG.
fn epsmac() -> Double {
  @math.pow(2.0, -52.0)
}

///|
/// Positive infinity (used for the `sum_square = inf` no-finite-point case
/// and never in the numerics).
fn positive_inf() -> Double {
  @math.pow(0.0, -1.0)
}

///|
/// Stable Euclidean norm of `x[start .. start+count-1]` (contiguous).
/// UPSTREAM: external/blas/dnrm2.f90:88-199 DNRM2 — kept
fn dnrm2(
  x : FixedArray[Double],
  start~ : Int32 = 0,
  count~ : Int32 = x.length(),
) -> Double {
  dnrm2_strided(x, start, 1, count)
}

///|
/// Euclidean norm matching the reference build's intrinsic `norm2`
/// (single-pass scaled sum of squares: scale = running max, sumsq updated
/// with (|x|/scale)^2; result scale*sqrt(sumsq)).
/// UPSTREAM: the Fortran sources compute all solver-level norms with the
/// standard intrinsic `norm2` (odrpack.f90:1019, 1490, 1530, 1900;
/// odrpack_core.f90:269, 535, 640, 645, 3382) - NOT with DNRM2, whose
/// vendored three-accumulator form (see `dnrm2` above, used only by the
/// LINPACK dqrdc lineage) rounds differently by 1 ulp on some mid-range
/// vectors. Reimplemented to match the reference libgfortran rounding:
/// agrees with gfortran 13.2 intrinsic norm2 on edge cases, 400 random
/// vectors spanning 1e-200..1e200 and integer checks; a rare <=3 ulp
/// residual remains on some mixed-magnitude vectors (libgfortran's exact
/// reduction order is not documented).
fn norm2(
  x : FixedArray[Double],
  start~ : Int32 = 0,
  count~ : Int32 = x.length(),
) -> Double {
  if count <= 0 {
    return 0.0
  }
  let mut scale = 0.0
  let mut sumsq = 1.0
  for i in 0..<count {
    let ax = x[start + i].abs()
    if ax != 0.0 {
      if scale < ax {
        // Keep the upstream association: sumsq*(sc/ax)**2, i.e.
        // sumsq*((sc/ax)*(sc/ax)) — not ((sumsq*r)*r).
        let r = scale / ax
        sumsq = 1.0 + sumsq * (r * r)
        scale = ax
      } else {
        let r = ax / scale
        sumsq = sumsq + r * r
      }
    }
  }
  scale * fsqrt(sumsq)
}

///|
/// Stable Euclidean norm with explicit stride (DNRM2 INCX /= 1 form).
/// UPSTREAM: external/blas/dnrm2.f90:88-199 DNRM2 — kept
fn dnrm2_strided(
  x : FixedArray[Double],
  start : Int32,
  stride : Int32,
  count : Int32,
) -> Double {
  let tsml : Double = @math.pow(2.0, -511.0)
  let tbig : Double = @math.pow(2.0, 486.0)
  let ssml : Double = @math.pow(2.0, 537.0)
  let sbig : Double = @math.pow(2.0, -538.0)
  let maxn : Double = @math.pow(2.0, 1024.0)
  if count <= 0 {
    return 0.0
  }
  let mut asml = 0.0
  let mut amed = 0.0
  let mut abig = 0.0
  let mut notbig = true
  let mut ix = start
  for _i in 0..<count {
    let ax = x[ix].abs()
    if ax > tbig {
      let s = ax * sbig
      abig = abig + s * s
      notbig = false
    } else if ax < tsml {
      if notbig {
        let s = ax * ssml
        asml = asml + s * s
      }
    } else {
      amed = amed + ax * ax
    }
    ix += stride
  }
  let mut scl = 1.0
  let mut sumsq = 0.0
  if abig > 0.0 {
    if amed > 0.0 || amed > maxn || amed.is_nan() {
      let s = amed * sbig
      abig = abig + s * s
    }
    scl = 1.0 / sbig
    sumsq = abig
  } else if asml > 0.0 {
    if amed > 0.0 || amed > maxn || amed.is_nan() {
      let am = fsqrt(amed)
      let asml2 = fsqrt(asml) / ssml
      let ymin = if asml2 > am { am } else { asml2 }
      let ymax = if asml2 > am { asml2 } else { am }
      scl = 1.0
      sumsq = ymax * ymax * (1.0 + ymin / ymax * (ymin / ymax))
    } else {
      scl = 1.0 / ssml
      sumsq = asml
    }
  } else {
    scl = 1.0
    sumsq = amed
  }
  scl * fsqrt(sumsq)
}

///|
/// Sum of absolute values (DASUM, contiguous segment).
fn dasum(
  x : FixedArray[Double],
  start~ : Int32 = 0,
  count~ : Int32 = x.length(),
) -> Double {
  let mut s = 0.0
  for i in 0..<count {
    s += x[start + i].abs()
  }
  s
}

///|
/// Plane rotation from DROTG: given (a, b) returns (r, z, c, s) such that
/// [c s; -s c] . [a; b] = [r; 0].
/// UPSTREAM: external/blas/drotg.f90:91-151 DROTG — kept
fn drotg(a : Double, b : Double) -> (Double, Double, Double, Double) {
  let safmin : Double = @math.pow(2.0, -1022.0)
  let safmax : Double = @math.pow(2.0, 1023.0)
  let anorm = a.abs()
  let bnorm = b.abs()
  if bnorm == 0.0 {
    (a, 0.0, 1.0, 0.0)
  } else if anorm == 0.0 {
    (b, 1.0, 0.0, 1.0)
  } else {
    let scl = fmin(safmax, fmax(safmin, fmax(anorm, bnorm)))
    let sigma = if anorm > bnorm { fsign(1.0, a) } else { fsign(1.0, b) }
    let r = sigma * (scl * fsqrt(a / scl * (a / scl) + b / scl * (b / scl)))
    let c = a / r
    let s = b / r
    let z = if anorm > bnorm { s } else if c != 0.0 { 1.0 / c } else { 1.0 }
    (r, z, c, s)
  }
}

///|
/// Apply a plane rotation to two segments of equal length:
/// x' = c*x + s*y, y' = c*y - s*x (DROT; x may carry a stride).
/// UPSTREAM: external/blas/drot.f DROT — kept (x-stride form needed by the
/// lcstep Givens elimination, which rotates a matrix ROW across columns
/// with INCX = leading dimension).
fn drot2(
  x : FixedArray[Double],
  xstart : Int32,
  y : FixedArray[Double],
  ystart : Int32,
  count : Int32,
  c~ : Double,
  s~ : Double,
  xstride~ : Int32 = 1,
) -> Unit {
  for i in 0..<count {
    let xv = x[xstart + i * xstride]
    let yv = y[ystart + i]
    x[xstart + i * xstride] = c * xv + s * yv
    y[ystart + i] = c * yv - s * xv
  }
}

///|
/// Back substitution T x = b for upper triangular T stored column-major in
/// `t` with leading dimension `ld`, using entries [0..n-1, 0..n-1].
/// Solves in place over `b[0..n-1]`; returns the 1-based index of the first
/// zero diagonal element (0 = nonsingular).
/// UPSTREAM: src/linpack.f:1068-1218 DTRSL (JOB=01) — kept
fn triu_solve(
  t : FixedArray[Double],
  ld : Int32,
  n : Int32,
  b : FixedArray[Double],
) -> Int32 {
  let mut info = 0
  for j in 0..<n {
    if t[j * ld + j] == 0.0 {
      info = j + 1
      break
    }
  }
  if info != 0 {
    return info
  }
  if n < 1 {
    return 0
  }
  b[n - 1] = b[n - 1] / t[(n - 1) * ld + n - 1]
  let mut jj = 2
  while jj <= n {
    let j = n - jj // 0-based column index being solved
    let temp = -b[j + 1]
    // DAXPY(J, TEMP, T(1,J+1), 1, B(1), 1): the J leading entries of
    // column j+1, i.e. 0-based rows 0..j (J = n - jj + 1 entries).
    for i in 0..<=j {
      b[i] = b[i] + temp * t[(j + 1) * ld + i]
    }
    b[j] = b[j] / t[j * ld + j]
    jj += 1
  }
  0
}

///|
/// QR factorization with optional column pivoting of the n x p column-major
/// matrix stored in `x` (leading dimension `ld`), via Householder
/// transformations. On exit the upper triangle holds R, `qraux` holds the
/// auxiliary data needed to apply Q, and (when `job != 0`) `jpvt` records
/// the permutation (0-based original column indices).
/// UPSTREAM: src/linpack.f:396-613 DQRDC — kept (0-based translation)
fn dqrdc(
  x : FixedArray[Double],
  ld : Int32,
  n : Int32,
  p : Int32,
  qraux : FixedArray[Double],
  jpvt : FixedArray[Int32],
  work : FixedArray[Double],
  job : Int32,
) -> Unit {
  let mut pl = 0
  let mut pu = -1
  if job != 0 {
    // Rearrange columns according to jpvt (>0 initial, <0 final, 0 free).
    for j in 0..<p {
      let swapj = jpvt[j] > 0
      let negj = jpvt[j] < 0
      jpvt[j] = if negj { -j } else { j }
      if swapj {
        if j != pl {
          swap_cols(x, ld, n, j, pl)
        }
        jpvt[j] = jpvt[pl]
        jpvt[pl] = j
        pl += 1
      }
    }
    pu = p - 1
    for jj in 0..<p {
      let j = p - 1 - jj
      if jpvt[j] < 0 {
        jpvt[j] = -jpvt[j]
        if j != pu {
          swap_cols(x, ld, n, pu, j)
          let jp = jpvt[pu]
          jpvt[pu] = jpvt[j]
          jpvt[j] = jp
        }
        pu -= 1
      }
    }
    // Compute the norms of the free columns.
    if pu >= pl {
      for j in pl..<=pu {
        qraux[j] = col_norm(x, ld, j, n)
        work[j] = qraux[j]
      }
    }
  }
  // Perform the Householder reduction.
  let lup = imin(n, p)
  for l in 0..<lup {
    if l >= pl && l < pu {
      // Locate the column of largest norm and bring it into the pivot place.
      let mut maxnrm = 0.0
      let mut maxj = l
      for j in l..<=pu {
        if qraux[j] > maxnrm {
          maxnrm = qraux[j]
          maxj = j
        }
      }
      if maxj != l {
        swap_cols(x, ld, n, l, maxj)
        qraux[maxj] = qraux[l]
        work[maxj] = work[l]
        let jp = jpvt[maxj]
        jpvt[maxj] = jpvt[l]
        jpvt[l] = jp
      }
    }
    qraux[l] = 0.0
    if l == n - 1 {
      continue
    }
    // Compute the Householder transformation for column L.
    let nrmxl = col_norm(x, ld, l, n - l, start=l)
    if nrmxl != 0.0 {
      let mut v = x[l * ld + l]
      if v != 0.0 {
        v = fsign(nrmxl, v)
      } else {
        v = nrmxl
      }
      // Scale the column so that its norm becomes 1.
      let inv = 1.0 / v
      for i in l..<n {
        x[l * ld + i] = x[l * ld + i] * inv
      }
      x[l * ld + l] = 1.0 + x[l * ld + l]
      // Apply the transformation to the remaining columns, updating norms.
      let lp1 = l + 1
      for j in lp1..<p {
        let mut dot = 0.0
        for i in l..<n {
          dot += x[l * ld + i] * x[j * ld + i]
        }
        let t = -dot / x[l * ld + l]
        for i in l..<n {
          x[j * ld + i] = x[j * ld + i] + t * x[l * ld + i]
        }
        if j >= pl && j <= pu && qraux[j] != 0.0 {
          // UPSTREAM: linpack.f dqrdc — (z)**2 is compiled to z*z; keep
          // plain multiplies (pow(x, 2.0) need not round identically).
          let mut tt = 1.0 -
            x[j * ld + l].abs() / qraux[j] * (x[j * ld + l].abs() / qraux[j])
          tt = fmax(tt, 0.0)
          let t2 = tt
          let ratio = qraux[j] / work[j]
          let tt2 = 1.0 + 0.05 * t2 * (ratio * ratio)
          if tt2 == 1.0 {
            qraux[j] = col_norm(x, ld, j, n - l, start=l)
            work[j] = qraux[j]
          } else {
            qraux[j] = qraux[j] * fsqrt(t2)
          }
        }
      }
      // Save the transformation.
      qraux[l] = x[l * ld + l]
      x[l * ld + l] = -v
    }
  }
}

///|
/// Swap two columns of a column-major matrix.
fn swap_cols(
  x : FixedArray[Double],
  ld : Int32,
  n : Int32,
  j1 : Int32,
  j2 : Int32,
) -> Unit {
  if j1 == j2 {
    return
  }
  for i in 0..<n {
    let a = x[j1 * ld + i]
    x[j1 * ld + i] = x[j2 * ld + i]
    x[j2 * ld + i] = a
  }
}

///|
/// Euclidean norm of rows [start, start+count) of column `col` of a
/// column-major matrix (uses the stable dnrm2 kernel).
fn col_norm(
  x : FixedArray[Double],
  ld : Int32,
  col : Int32,
  count : Int32,
  start~ : Int32 = 0,
) -> Double {
  dnrm2_strided(x, col * ld + start, 1, count)
}

///|
/// Apply Q^T to `y` in place using the factorization produced by `dqrdc`
/// (the DQRSL JOB=1000 path: only QTY is computed).
/// UPSTREAM: src/linpack.f:615-886 DQRSL — adapted (QTY only)
fn qr_qty(
  x : FixedArray[Double],
  ld : Int32,
  n : Int32,
  k : Int32,
  qraux : FixedArray[Double],
  y : FixedArray[Double],
) -> Unit {
  let ju = imin(k, n - 1)
  if ju == 0 {
    // Special action when n = 1: QTY(1) = Y(1) (already in place).
    return
  }
  for j in 0..<ju {
    if qraux[j] != 0.0 {
      let temp = x[j * ld + j]
      x[j * ld + j] = qraux[j]
      let mut dot = 0.0
      for i in j..<n {
        dot += x[j * ld + i] * y[i]
      }
      let t = -dot / x[j * ld + j]
      for i in j..<n {
        y[i] = y[i] + t * x[j * ld + i]
      }
      x[j * ld + j] = temp
    }
  }
}

///|
/// Estimate the reciprocal condition of the leading n x n upper-triangular
/// block of column-major `t` and produce an approximate null vector in `z`.
/// Returns rcond.
/// UPSTREAM: src/linpack.f:888-1066 DTRCO — adapted (upper-triangular branch)
fn dtrco_upper(
  t : FixedArray[Double],
  ld : Int32,
  n : Int32,
  z : FixedArray[Double],
) -> Double {
  // Compute the 1-norm of the upper triangle.
  let mut tnorm = 0.0
  for j in 0..<n {
    let mut s = 0.0
    for i in 0..<=j {
      s += t[j * ld + i].abs()
    }
    if s > tnorm {
      tnorm = s
    }
  }
  // Solve trans(T) Y = E with local growth choice.
  let mut ek = 1.0
  for j in 0..<n {
    z[j] = 0.0
  }
  for kk in 0..<n {
    let k = kk
    if z[k] != 0.0 {
      ek = if z[k] < 0.0 { ek.abs() } else { -ek.abs() }
    }
    if (ek - z[k]).abs() > t[k * ld + k].abs() {
      let s = t[k * ld + k].abs() / (ek - z[k]).abs()
      for j in 0..<n {
        z[j] = z[j] * s
      }
      ek = s * ek
    }
    let mut wk = ek - z[k]
    let mut wkm = -ek - z[k]
    let mut s = wk.abs()
    let mut sm = wkm.abs()
    if t[k * ld + k] != 0.0 {
      wk = wk / t[k * ld + k]
      wkm = wkm / t[k * ld + k]
    } else {
      wk = 1.0
      wkm = 1.0
    }
    if kk != n - 1 {
      for j in (k + 1)..<n {
        sm += (z[j] + wkm * t[k * ld + j]).abs()
        z[j] = z[j] + wk * t[k * ld + j]
        s += z[j].abs()
      }
      if s < sm {
        let w = wkm - wk
        wk = wkm
        for j in (k + 1)..<n {
          z[j] = z[j] + w * t[k * ld + j]
        }
      }
    }
    z[k] = wk
  }
  let s1 = 1.0 / dasum(z, count=n)
  for j in 0..<n {
    z[j] = z[j] * s1
  }
  let mut ynorm = 1.0
  // Solve T Z = Y.
  for kk in 0..<n {
    let k = n - 1 - kk
    if z[k].abs() > t[k * ld + k].abs() {
      let s = t[k * ld + k].abs() / z[k].abs()
      for j in 0..<n {
        z[j] = z[j] * s
      }
      ynorm = s * ynorm
    }
    if t[k * ld + k] != 0.0 {
      z[k] = z[k] / t[k * ld + k]
    } else {
      z[k] = 1.0
    }
    if kk != n - 1 {
      let w = -z[k]
      for i in 0..<(n - 1 - kk) {
        z[i] = z[i] + w * t[k * ld + i]
      }
    }
  }
  let s2 = 1.0 / dasum(z, count=n)
  for j in 0..<n {
    z[j] = z[j] * s2
  }
  ynorm = s2 * ynorm
  if tnorm != 0.0 {
    ynorm / tnorm
  } else {
    0.0
  }
}

///|
/// Left circular shift of columns [k, l] of the upper-triangular part of
/// column-major `r` (order p), re-triangularizing with plane rotations and
/// applying them to the one-column array `z`.
/// UPSTREAM: src/linpack.f:9-262 DCHEX — adapted (JOB=2 branch, NZ=1)
fn dchex_left(
  r : FixedArray[Double],
  ldr : Int32,
  p : Int32,
  k : Int32,
  l : Int32,
  z : FixedArray[Double],
  c : FixedArray[Double],
  s : FixedArray[Double],
) -> Unit {
  // 0-based translation of the 1-based LINPACK code with K, L given
  // 0-based: columns k..l are rotated so that column k moves to position l.
  // KM1 of the 1-based code equals the 0-based K.
  let km1 = k
  let lmk = l - k
  let lm1 = l - 1
  // Reorder the columns.
  for i in 0..<=k {
    s[lmk + i] = r[k * ldr + i]
  }
  for j in k..<=lm1 {
    for i in 0..<=j {
      r[j * ldr + i] = r[(j + 1) * ldr + i]
    }
    let jj = j - km1
    s[jj] = r[(j + 1) * ldr + (j + 1)]
  }
  for i in 0..<=k {
    r[l * ldr + i] = s[lmk + i]
  }
  for i in (k + 1)..<=l {
    r[l * ldr + i] = 0.0
  }
  // Reduction loop.
  for j in k..<p {
    if j != k {
      let iu = imin(j - 1, l - 1)
      for i in k..<=iu {
        let ii = i - km1
        let t = c[ii] * r[j * ldr + i] + s[ii] * r[j * ldr + i + 1]
        r[j * ldr + i + 1] = c[ii] * r[j * ldr + i + 1] - s[ii] * r[j * ldr + i]
        r[j * ldr + i] = t
      }
    }
    if j < l {
      let jj = j - k
      let t = s[jj]
      let (rr, _, cc, ss) = drotg(r[j * ldr + j], t)
      r[j * ldr + j] = rr
      c[jj] = cc
      s[jj] = ss
    }
  }
  // Apply the rotations to z.
  for i in k..<=lm1 {
    let ii = i - km1
    let t = c[ii] * z[i] + s[ii] * z[i + 1]
    z[i + 1] = c[ii] * z[i + 1] - s[ii] * z[i]
    z[i] = t
  }
}
