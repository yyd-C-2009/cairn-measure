///|
/// UPSTREAM: src/linpack.f:9-262 DCHEX — adapted (only the left circular
/// shift `job = 2` is ported; that is the only form with an upstream caller,
/// the rank-repair exchange in `lcstep`, src/odrpack_core.f90:3316)
///
/// Update the upper-triangular factor `R` (order `p`, leading dimension
/// `ldr`) under a left circular shift of columns `k..l` (`1 <= k < l <=
/// p`), computing an orthogonal `U` (product of Givens rotations in the
/// `(i, i+1)` planes) such that `U * R * E` is upper triangular again,
/// where `E` is the permutation that reorders the columns to
/// `1..k-1, k+1, ..., l, k, l+1..p`.
///
/// When `nz >= 1`, the `n x nz` column-major matrix `z` (leading dimension
/// `ldz`) is post-multiplied by the same `U` (`z := U * z`), matching the
/// upstream use in `lcstep` where the `Q^T f` vector must be permuted
/// alongside the factor (src/odrpack_core.f90:3316).
///
/// `c`/`s` (length >= p) receive the cosines/sines of the rotations; as
/// upstream, `s` doubles as scratch while the columns are reordered, and
/// each `s(j - k + 1)` is overwritten with its sine while `r(j, j)`
/// receives the accumulated `r` of the chained `drotg` sequence.
///
/// Adapted in argument order only: MoonBit optional labeled arguments
/// carry `z`/`ldz`/`nz` (upstream positions 6-8), so the common no-`Z`
/// call is `dchex(r, ldr, p, k, l, c, s, job)`. Any `job` other than `2`
/// leaves `r` untouched, exactly as upstream falls through both branches;
/// the upstream right-shift form (`job = 1`) has no caller anywhere in
/// ODRPACK95 and is deliberately not ported.
pub fn dchex(
  r : FixedArray[Double],
  ldr : Int32,
  p : Int32,
  k : Int32,
  l : Int32,
  c : FixedArray[Double],
  s : FixedArray[Double],
  job : Int32,
  z~ : FixedArray[Double]? = None,
  ldz~ : Int32 = 0,
  nz~ : Int32 = 0,
) -> Unit {
  let zero = 0.0
  if job != 2 {
    return
  }
  let km1 = k - 1
  let kp1 = k + 1
  let lmk = l - k
  let lm1 = l - 1
  // Left circular shift.
  // Reorder the columns: column k moves to position l, columns k+1..l
  // shift left; the subdiagonal entries of the shifted block are saved.
  for i in 1..<=k {
    let ii = lmk + i
    s[ii - 1] = r[moff(ldr, i, k)]
  }
  for j in k..<=lm1 {
    for i in 1..<=j {
      r[moff(ldr, i, j)] = r[moff(ldr, i, j + 1)]
    }
    let jj = j - km1
    s[jj - 1] = r[moff(ldr, j + 1, j + 1)]
  }
  for i in 1..<=k {
    let ii = lmk + i
    r[moff(ldr, i, l)] = s[ii - 1]
  }
  for i in kp1..<=l {
    r[moff(ldr, i, l)] = zero
  }
  // Reduction loop: construct (and apply to later columns) one rotation
  // per shifted column; each drotg writes its `r` back into r(j, j).
  for j in k..<=p {
    if j != k {
      let iu = if j - 1 < l - 1 { j - 1 } else { l - 1 }
      for i in k..<=iu {
        let ii = i - k + 1
        let t = c[ii - 1] * r[moff(ldr, i, j)] +
          s[ii - 1] * r[moff(ldr, i + 1, j)]
        r[moff(ldr, i + 1, j)] = c[ii - 1] * r[moff(ldr, i + 1, j)] -
          s[ii - 1] * r[moff(ldr, i, j)]
        r[moff(ldr, i, j)] = t
      }
    }
    if j < l {
      let jj = j - k + 1
      let t = s[jj - 1]
      let g = drotg(r[moff(ldr, j, j)], t)
      c[jj - 1] = g.c
      s[jj - 1] = g.s
      r[moff(ldr, j, j)] = g.r
    }
  }
  // Apply the rotations to z.
  if nz >= 1 {
    match z {
      Some(zbuf) =>
        for j in 1..<=nz {
          for i in k..<=lm1 {
            let ii = i - km1
            let t = c[ii - 1] * zbuf[moff(ldz, i, j)] +
              s[ii - 1] * zbuf[moff(ldz, i + 1, j)]
            zbuf[moff(ldz, i + 1, j)] = c[ii - 1] * zbuf[moff(ldz, i + 1, j)] -
              s[ii - 1] * zbuf[moff(ldz, i, j)]
            zbuf[moff(ldz, i, j)] = t
          }
        }
      None => ()
    }
  }
}
