///|
/// UPSTREAM: src/linpack.f:264-394 DPODI — adapted (inverse-only: the
/// upstream determinant branch, `job >= 10`, has no caller anywhere in
/// ODRPACK95 — the only call site is `vcv_beta`,
/// src/odrpack_core.f90:3521, with `job = 1`)
///
/// Invert the `n x n` symmetric positive definite matrix `A = trans(R) * R`
/// from the output of `dqrdc` (or of a Cholesky factorization): on return
/// the upper half of `a` (leading dimension `lda`) holds the upper half of
/// `inv(A)`; elements below the diagonal are unchanged. ODRPACK95 calls
/// this in `vcv_beta` on the retained-rank leading triangle of the pivoted
/// QR factor (src/odrpack_core.f90:3521, `kp = npp - irank`) to build the
/// parameter covariance matrix `inv(trans(X)*X)`; MoonODR's statistics
/// layer uses it the same way.
///
/// A division by zero occurs if the input factor contains a zero on the
/// diagonal — callers must pass a numerically nonsingular retained
/// triangle (the solver's rank-repair loop guarantees this upstream, and
/// must here as well).
pub fn dpodi(a : FixedArray[Double], lda : Int32, n : Int32) -> Unit {
  let one = 1.0
  // Compute inv(R) in place, column by column.
  for k in 1..<=n {
    a[moff(lda, k, k)] = one / a[moff(lda, k, k)]
    let t = -a[moff(lda, k, k)]
    dscal(k - 1, t, a, 1, xoff=moff(lda, 1, k))
    let kp1 = k + 1
    if n >= kp1 {
      for j in kp1..<=n {
        let t = a[moff(lda, k, j)]
        a[moff(lda, k, j)] = 0.0
        daxpy(k, t, a, 1, a, 1, xoff=moff(lda, 1, k), yoff=moff(lda, 1, j))
      }
    }
  }
  // Form inv(R) * trans(inv(R)) into the upper half.
  for j in 1..<=n {
    let jm1 = j - 1
    if jm1 >= 1 {
      for k in 1..<=jm1 {
        let t = a[moff(lda, k, j)]
        daxpy(k, t, a, 1, a, 1, xoff=moff(lda, 1, j), yoff=moff(lda, 1, k))
      }
    }
    let t = a[moff(lda, j, j)]
    dscal(j, t, a, 1, xoff=moff(lda, 1, j))
  }
}
