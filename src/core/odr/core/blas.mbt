///|
/// Level-1 BLAS kernels used by the ODRPACK95 QR/conditioning ports.
///
/// The Reference BLAS implementations ship in
/// `external/blas/{ddot,dasum,daxpy,dcopy,dscal,dswap,dnrm2,drot,drotg}` and
/// are re-exported to the Fortran layer through the declarations in
/// `src/blas_interfaces.f90:1-99`. Ports below drop only the hand-unrolled
/// loops of the 1970s originals (a codegen concern, not a numerical one);
/// the operation order — and therefore the rounding — of every kernel is
/// preserved.

///|
/// UPSTREAM: external/blas/ddot.f:81-148 DDOT — kept
///
/// Inner product `ddot = x . y` over `n` elements with strides
/// `incx`/`incy` into buffer offsets `xoff`/`yoff`. Fortran returns 0 for
/// `n <= 0`; preserved.
pub fn ddot(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  y : FixedArray[Double],
  incy : Int32,
  xoff~ : Int32 = 0,
  yoff~ : Int32 = 0,
) -> Double {
  let mut dtemp = 0.0
  if n <= 0 {
    return dtemp
  }
  if incx == 1 && incy == 1 {
    for i in 0..<n {
      dtemp = dtemp + x[xoff + i] * y[yoff + i]
    }
  } else {
    let mut ix = if incx < 0 { (-n + 1) * incx } else { 0 }
    let mut iy = if incy < 0 { (-n + 1) * incy } else { 0 }
    for _i in 0..<n {
      dtemp = dtemp + x[xoff + ix] * y[yoff + iy]
      ix = ix + incx
      iy = iy + incy
    }
  }
  dtemp
}

///|
/// UPSTREAM: external/blas/dasum.f:70-132 DASUM — kept
///
/// Sum of magnitudes `sum |x_i|`. Upstream returns 0 when
/// `n <= 0` or `incx <= 0`; preserved.
pub fn dasum(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  xoff~ : Int32 = 0,
) -> Double {
  let mut dtemp = 0.0
  if n <= 0 || incx <= 0 {
    return dtemp
  }
  if incx == 1 {
    for i in 0..<n {
      dtemp = dtemp + x[xoff + i].abs()
    }
  } else {
    let nincx = n * incx
    let mut i = 0
    while i < nincx {
      dtemp = dtemp + x[xoff + i].abs()
      i = i + incx
    }
  }
  dtemp
}

///|
/// UPSTREAM: external/blas/daxpy.f:88-152 DAXPY — kept
///
/// `y += a * x` (elementwise, `n` elements). Upstream returns early for
/// `n <= 0` or `a == 0`; preserved (a NaN multiplier is NOT zero and still
/// propagates, as upstream).
pub fn daxpy(
  n : Int32,
  a : Double,
  x : FixedArray[Double],
  incx : Int32,
  y : FixedArray[Double],
  incy : Int32,
  xoff~ : Int32 = 0,
  yoff~ : Int32 = 0,
) -> Unit {
  if n <= 0 {
    return
  }
  if a == 0.0 {
    return
  }
  if incx == 1 && incy == 1 {
    for i in 0..<n {
      y[yoff + i] = y[yoff + i] + a * x[xoff + i]
    }
  } else {
    let mut ix = if incx < 0 { (-n + 1) * incx } else { 0 }
    let mut iy = if incy < 0 { (-n + 1) * incy } else { 0 }
    for _i in 0..<n {
      y[yoff + iy] = y[yoff + iy] + a * x[xoff + ix]
      ix = ix + incx
      iy = iy + incy
    }
  }
}

///|
/// UPSTREAM: external/blas/dcopy.f:81-146 DCOPY — kept
///
/// `y = x` (elementwise copy of `n` elements).
pub fn dcopy(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  y : FixedArray[Double],
  incy : Int32,
  xoff~ : Int32 = 0,
  yoff~ : Int32 = 0,
) -> Unit {
  if n <= 0 {
    return
  }
  if incx == 1 && incy == 1 {
    for i in 0..<n {
      y[yoff + i] = x[xoff + i]
    }
  } else {
    let mut ix = if incx < 0 { (-n + 1) * incx } else { 0 }
    let mut iy = if incy < 0 { (-n + 1) * incy } else { 0 }
    for _i in 0..<n {
      y[yoff + iy] = x[xoff + ix]
      ix = ix + incx
      iy = iy + incy
    }
  }
}

///|
/// UPSTREAM: external/blas/dscal.f:78-139 DSCAL — kept
///
/// `x = a * x`. Upstream returns early for `n <= 0`, `incx <= 0`, or
/// `a == 1`; preserved.
pub fn dscal(
  n : Int32,
  a : Double,
  x : FixedArray[Double],
  incx : Int32,
  xoff~ : Int32 = 0,
) -> Unit {
  if n <= 0 || incx <= 0 || a == 1.0 {
    return
  }
  if incx == 1 {
    for i in 0..<n {
      x[xoff + i] = a * x[xoff + i]
    }
  } else {
    let nincx = n * incx
    let mut i = 0
    while i < nincx {
      x[xoff + i] = a * x[xoff + i]
      i = i + incx
    }
  }
}

///|
/// UPSTREAM: external/blas/dswap.f:81-153 DSWAP — kept
///
/// Interchange `n` elements of `x` and `y` (in place).
pub fn dswap(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  y : FixedArray[Double],
  incy : Int32,
  xoff~ : Int32 = 0,
  yoff~ : Int32 = 0,
) -> Unit {
  if n <= 0 {
    return
  }
  if incx == 1 && incy == 1 {
    for i in 0..<n {
      let dtemp = x[xoff + i]
      x[xoff + i] = y[yoff + i]
      y[yoff + i] = dtemp
    }
  } else {
    let mut ix = if incx < 0 { (-n + 1) * incx } else { 0 }
    let mut iy = if incy < 0 { (-n + 1) * incy } else { 0 }
    for _i in 0..<n {
      let dtemp = x[xoff + ix]
      x[xoff + ix] = y[yoff + iy]
      y[yoff + iy] = dtemp
      ix = ix + incx
      iy = iy + incy
    }
  }
}

///|
/// UPSTREAM: external/blas/dnrm2.f90:88-199 DNRM2 — kept
///
/// Euclidean norm `sqrt(x . x)` via the three-accumulator safe-scaling
/// algorithm (Blue 1978; Anderson 2017, ACM TOMS Algorithm 978). Sums of
/// squares are split into `abig` (scaled down by `sbig = 2^-538`),
/// `asml` (scaled up by `ssml = 2^537`) and `amed` accumulators, so the
/// result neither overflows nor underflows for any finite input:
/// vectors scaled by 1e-160/1e200 return the correctly scaled norm where a
/// naive `sqrt(sum of squares)` loses precision, underflows to 0, or
/// overflows to inf.
///
/// Thresholds (IEEE binary64, radix=2, minexponent=-1021, maxexponent=1024,
/// digits=53, exactly as the Fortran parameter expressions evaluate):
/// `tsml = 2^-511`, `tbig = 2^486`, `ssml = 2^537`, `sbig = 2^-538`.
pub fn dnrm2(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  xoff~ : Int32 = 0,
) -> Double {
  let zero = 0.0
  let one = 1.0
  if n <= 0 {
    return zero
  }
  // Blue's scaling constants, bit-exact via exact power-of-two arithmetic.
  let tsml = pow2(-511)
  let tbig = pow2(486)
  let ssml = pow2(537)
  let sbig = pow2(-538)
  let max_n = 1.7976931348623157e308
  let mut scl = one
  let mut sumsq = zero
  let mut notbig = true
  let mut asml = zero
  let mut amed = zero
  let mut abig = zero
  let mut ix = if incx < 0 { -(n - 1) * incx } else { 0 }
  for _i in 0..<n {
    let ax = x[xoff + ix].abs()
    if ax > tbig {
      let scaled = ax * sbig
      abig = abig + scaled * scaled
      notbig = false
    } else if ax < tsml {
      if notbig {
        let scaled = ax * ssml
        asml = asml + scaled * scaled
      }
    } else {
      amed = amed + ax * ax
    }
    ix = ix + incx
  }
  // Combine abig and amed or amed and asml if more than one accumulator
  // was used. `amed > max_n || amed != amed` handles inf/NaN like upstream.
  if abig > zero {
    if amed > zero || amed > max_n || amed.is_nan() {
      abig = abig + amed * sbig * sbig
    }
    scl = one / sbig
    sumsq = abig
  } else if asml > zero {
    if amed > zero || amed > max_n || amed.is_nan() {
      amed = amed.sqrt()
      asml = asml.sqrt() / ssml
      let (ymin, ymax) = if asml > amed { (amed, asml) } else { (asml, amed) }
      scl = one
      sumsq = ymax * ymax * (one + ymin / ymax * (ymin / ymax))
    } else {
      scl = one / ssml
      sumsq = asml
    }
  } else {
    scl = one
    sumsq = amed
  }
  scl * sumsq.sqrt()
}

///|
/// UPSTREAM: external/blas/drot.f:91-143 DROT — kept
///
/// Apply the plane rotation `(c, s)` to the paired vectors `x`, `y`:
/// `x' = c*x + s*y`, `y' = c*y - s*x`, elementwise for `n` elements.
pub fn drot(
  n : Int32,
  x : FixedArray[Double],
  incx : Int32,
  y : FixedArray[Double],
  incy : Int32,
  c : Double,
  s : Double,
  xoff~ : Int32 = 0,
  yoff~ : Int32 = 0,
) -> Unit {
  if n <= 0 {
    return
  }
  if incx == 1 && incy == 1 {
    for i in 0..<n {
      let dtemp = c * x[xoff + i] + s * y[yoff + i]
      y[yoff + i] = c * y[yoff + i] - s * x[xoff + i]
      x[xoff + i] = dtemp
    }
  } else {
    let mut ix = if incx < 0 { (-n + 1) * incx } else { 0 }
    let mut iy = if incy < 0 { (-n + 1) * incy } else { 0 }
    for _i in 0..<n {
      let dtemp = c * x[xoff + ix] + s * y[yoff + iy]
      y[yoff + iy] = c * y[yoff + iy] - s * x[xoff + ix]
      x[xoff + ix] = dtemp
      ix = ix + incx
      iy = iy + incy
    }
  }
}

///|
/// Result of the modified Givens rotation constructed by `drotg`.
///
/// Upstream returns the values through in/out Fortran arguments
/// `(a, b, c, s)`; MoonBit has no by-reference scalars, so the caller
/// receives all four values and writes back what upstream aliased:
/// - `r` is the updated `a` (the rotated first component, also the norm
///   carrier for chained rotations),
/// - `z` is the updated `b` (the rotation reconstruction scalar:
///   `z = s` if `|a| > |b|`, `z = 1/c` if `|b| >= |a|` and `c != 0`,
///   `z = 1` if `c = 0`).
pub(all) struct Givens {
  /// Updated `a`: `r = sigma * sqrt(a^2 + b^2)` with `sigma = sign(a)` if
  /// `|a| > |b|` else `sign(b)`. For `b == 0`: `r = a` (unchanged input).
  r : Double
  /// Updated `b`: the reconstruction scalar `z` (see above); for `b == 0`
  /// it is `0`.
  z : Double
  /// Cosine of the rotation.
  c : Double
  /// Sine of the rotation.
  s : Double
}

///|
/// UPSTREAM: external/blas/drotg.f90:91-151 DROTG — kept
///
/// Construct the modified plane rotation
/// `[c s; -s c] * [a; b] = [r; 0]` with `c^2 + s^2 = 1`, using the
/// Reference-BLAS 2021 safe-scaling form: the magnitudes are rescaled by
/// `scl = min(safmax, max(safmin, |a|, |b|))` (with
/// `safmin = 2^-1022`, `safmax = 2^1023`) before squaring, so
/// `(1e300, 1e300)` and `(1e-300, 2e-300)` produce finite, correctly scaled
/// `(r, c, s)`. The exact-zero branches are preserved: `b == 0` gives
/// `(c, s) = (1, 0)` with `r = a`; `a == 0, b != 0` gives `(c, s) = (0, 1)`
/// with `r = b` and the reconstruction scalar `z = 1` (the LINPACK
/// "modified" convention that lets `c`/`s` be recovered from `z`).
///
/// Callers that upstream relied on Fortran aliasing for must write back
/// `r` (and `z`, if they consume it) themselves — see `dchex` and the
/// solver's Givens elimination for the pattern.
pub fn drotg(a : Double, b : Double) -> Givens {
  let zero = 0.0
  let one = 1.0
  let anorm = a.abs()
  let bnorm = b.abs()
  if bnorm == zero {
    // c = 1, s = 0, b = 0; a (hence r) unchanged.
    { r: a, z: zero, c: one, s: zero, }
  } else if anorm == zero {
    // c = 0, s = 1, a = b, b = 1: r = b, z = 1.
    { r: b, z: one, c: zero, s: one, }
  } else {
    let safmin = pow2(-1022)
    let safmax = pow2(1023)
    let scl = if anorm > bnorm {
      if anorm > safmax {
        safmax
      } else if anorm < safmin {
        safmin
      } else {
        anorm
      }
    } else if bnorm > safmax {
      safmax
    } else if bnorm < safmin {
      safmin
    } else {
      bnorm
    }
    // sigma = sign(one, a) if anorm > bnorm else sign(one, b); both are
    // nonzero in this branch.
    let ref_val = if anorm > bnorm { a } else { b }
    let sigma = fsign(one, ref_val)
    let r = sigma * (scl * (a / scl * (a / scl) + b / scl * (b / scl)).sqrt())
    let c = a / r
    let s = b / r
    let z = if anorm > bnorm { s } else if c != zero { one / c } else { one }
    { r, z, c, s, }
  }
}
