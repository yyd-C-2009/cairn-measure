///|
/// MoonODR `core` — numerical linear-algebra foundation ported from
/// ODRPACK95 v3.5.1 (commit 68dbeffff4275bd7b9053c504a7d53bf4f9a5cb9).
///
/// All routines are Double-only, allocation-light, and FFI-free. Matrices are
/// **flat `FixedArray[Double]` buffers in Fortran (column-major) order**,
/// exactly as the ported LINPACK/BLAS algorithms expect:
///
/// - The element in row `i`, column `j` (1-based, as printed in the upstream
///   sources) lives at buffer index `(i - 1) + (j - 1) * ld`, where `ld` is
///   the leading dimension and `ld >= nrows`.
/// - Every public routine takes the buffer, its leading dimension, and the
///   working shape (`n` rows, `p` columns) separately, mirroring the upstream
///   calling convention (`X, LDX, N, P`). Callers own all buffers; nothing is
///   allocated inside the ported kernels except where documented.
/// - Vector routines take a stride (`incx`) and a 0-based buffer offset
///   (`xoff~`), so a matrix column `j` is the vector starting at buffer
///   index `(j - 1) * ld` with stride 1.
///
/// Index convention inside the ports: loops and scalars keep the upstream
/// 1-based arithmetic and convert once at buffer access, so the code can be
/// diffed line-by-line against the Fortran. Returned codes (`info`, `jpvt`)
/// keep the upstream 1-based semantics.
///
/// Numerical conventions that the solver (and statistics) layers rely on are
/// documented in `rank.mbt` (rank/rcond tolerance contract).

///|
/// Machine epsilon for IEEE-754 binary64 (`epsilon(1.0_dp)` upstream,
/// 2^-52). Upstream workspace initialization: `ws%epsmac = epsilon(zero)`
/// (src/odrpack.f90:2112).
pub fn epsmac() -> Double {
  2.220446049250313e-16
}

///|
/// UPSTREAM: (helper, no direct upstream source) — reimplemented
///
/// Exact power of two, `2.0^k`, for the small integer exponents used by the
/// scaling constants of `dnrm2`/`drotg` (|k| <= 1023). Repeated
/// multiplication/division by 2 is exact in binary64, which keeps the
/// Blue/Anderson thresholds bit-exact on every target (native and JS) without
/// relying on `pow` rounding.
fn pow2(k : Int32) -> Double {
  let mut r = 1.0
  if k >= 0 {
    for _i in 0..<k {
      r = r * 2.0
    }
  } else {
    for _i in 0..<-k {
      r = r / 2.0
    }
  }
  r
}

///|
/// Fortran `SIGN(A, B)`: `|A|` carrying the sign of `B`. The ported routines
/// only call it with `B != 0`, where `B < 0 ? -|A| : |A|` is exact.
fn fsign(a : Double, b : Double) -> Double {
  if b < 0.0 {
    -a.abs()
  } else {
    a.abs()
  }
}

///|
/// 0-based buffer offset of the 1-based Fortran element `(i, j)` of a
/// column-major matrix with leading dimension `ld`. Private helper shared by
/// the ports to keep the 1-based upstream arithmetic intact.
fn moff(ld : Int32, i : Int32, j : Int32) -> Int32 {
  i - 1 + (j - 1) * ld
}
