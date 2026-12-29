// B 负责：线性方程组结构分析（行/列均衡 + RREF 部分主元）、条件数估计、
// Householder QR 最小二乘步（供 nsolve 的 LM 使用）。不显式求逆。

///|
/// 线性系统结构分析结果（规范化后的 RREF 与回代/条件估计所需数据）。
pub(all) struct R2LinearInfo {
  kind : String // "unique" | "underdetermined" | "inconsistent"
  x : Array[Double] // 特解（自由变量取 0；已还原到规范单位）；矛盾时全 0
  pivot_cols : Array[Int]
  pivot_rows : Array[Int] // 原始行号（用于条件数估计取满秩子矩阵）
  free_cols : Array[Int]
  rref : Array[Array[Double]] // 列均衡后的 RREF（K）
  rhs : Array[Double] // 列均衡后的 RREF 右端
  col_scale : Array[Double]
  row_scale : Array[Double]
  contradiction : Double // 矛盾行中 |b| 的最大值（行归一化后）
  backward_error : Double // 原方程代回的最大相对后向误差
  abs_residual : Double // 原方程行归一化后残差的最大绝对值
}

///|
/// 线性系统分析：输入 m×n 的 A（Array of rows）与 b（长度 m）。
/// 先按行最大模归一化，再按列最大模均衡；RREF 使用部分主元；秩容差相对均衡后矩阵。
/// 对 m>n 的相容超定系统：若 rank=n 则取满秩解并代回全部方程验证，不做最小二乘。
/// 对 m>n 的不相容系统：归入 inconsistent。
pub fn r2c_linear_analyze(
  a_in : Array[Array[Double]],
  b_in : Array[Double],
  m : Int,
  n : Int,
  rank_tol : Double,
) -> R2LinearInfo {
  // 行均衡
  let a : Array[Array[Double]] = []
  let b : Array[Double] = []
  let row_scale : Array[Double] = Array::make(m, 1.0)
  for i in 0..<m {
    let mut mx = d_abs(b_in[i])
    for j in 0..<n {
      let av = d_abs(a_in[i][j])
      if av > mx {
        mx = av
      }
    }
    let rs = if mx > 0.0 { mx } else { 1.0 }
    row_scale[i] = rs
    let row : Array[Double] = []
    for j in 0..<n {
      row.push(a_in[i][j] / rs)
    }
    a.push(row)
    b.push(b_in[i] / rs)
  }
  // 备份行归一化（未列均衡）的矩阵：代回验证与相对后向误差用。
  let a_row : Array[Array[Double]] = []
  for i in 0..<m {
    a_row.push(a[i].copy())
  }
  let b_row = b.copy()
  // 列均衡
  let col_scale : Array[Double] = Array::make(n, 1.0)
  for j in 0..<n {
    let mut mx = 0.0
    for i in 0..<m {
      let av = d_abs(a[i][j])
      if av > mx {
        mx = av
      }
    }
    let cs = if mx > 1.0e-300 { mx } else { 1.0 }
    col_scale[j] = cs
    for i in 0..<m {
      a[i][j] = a[i][j] / cs
    }
  }
  let row_ids : Array[Int] = []
  for i in 0..<m {
    row_ids.push(i)
  }
  let pivot_cols : Array[Int] = []
  let pivot_rows : Array[Int] = []
  let mut rank = 0
  for col in 0..<n {
    if rank >= m {
      break
    }
    let mut p = rank
    let mut pmax = d_abs(a[rank][col])
    for i in (rank + 1)..<m {
      let v = d_abs(a[i][col])
      if v > pmax {
        pmax = v
        p = i
      }
    }
    if !(pmax > rank_tol) {
      continue
    }
    if p != rank {
      let tr = a[rank]
      a[rank] = a[p]
      a[p] = tr
      let tb = b[rank]
      b[rank] = b[p]
      b[p] = tb
      let ti = row_ids[rank]
      row_ids[rank] = row_ids[p]
      row_ids[p] = ti
    }
    let piv = a[rank][col]
    for j in 0..<n {
      a[rank][j] = a[rank][j] / piv
    }
    b[rank] = b[rank] / piv
    a[rank][col] = 1.0
    for i in 0..<m {
      if i == rank {
        continue
      }
      let factor = a[i][col]
      if factor != 0.0 {
        for j in 0..<n {
          a[i][j] = a[i][j] - factor * a[rank][j]
        }
        b[i] = b[i] - factor * b[rank]
        a[i][col] = 0.0
      }
    }
    pivot_cols.push(col)
    pivot_rows.push(row_ids[rank])
    rank = rank + 1
  }
  // 自由列
  let is_pivot : Array[Bool] = Array::make(n, false)
  for j in pivot_cols {
    is_pivot[j] = true
  }
  let free_cols : Array[Int] = []
  for j in 0..<n {
    if !is_pivot[j] {
      free_cols.push(j)
    }
  }
  // 矛盾检测：消元后 A 部分为 0 的行，b 非零（行/列均衡后相对容差）。
  let mut contradiction = 0.0
  for i in rank..<m {
    let bv = d_abs(b[i])
    if bv > contradiction {
      contradiction = bv
    }
  }
  let x : Array[Double] = Array::make(n, 0.0)
  let mut kind = "unique"
  if contradiction > rank_tol {
    kind = "inconsistent"
  } else if free_cols.length() > 0 {
    kind = "underdetermined"
    for r in 0..<rank {
      let col = pivot_cols[r]
      x[col] = b[r] / col_scale[col]
    }
  } else {
    for r in 0..<rank {
      let col = pivot_cols[r]
      x[col] = b[r] / col_scale[col]
    }
  }
  // 代回验证（用原始行归一化矩阵，不列均衡），同时计算相对后向误差。
  let mut abs_res = 0.0
  let mut rel_res = 0.0
  if kind != "inconsistent" {
    for i in 0..<m {
      let mut sum = -b_row[i]
      let mut denom = d_abs(b_row[i])
      for j in 0..<n {
        let term = a_row[i][j] * x[j]
        sum = sum + term
        denom = denom + d_abs(term)
      }
      let ar = d_abs(sum)
      if ar > abs_res {
        abs_res = ar
      }
      let rel = if denom > 1.0e-300 { ar / denom } else { ar }
      if rel > rel_res {
        rel_res = rel
      }
    }
  }
  {
    kind,
    x,
    pivot_cols,
    pivot_rows,
    free_cols,
    rref: a,
    rhs: b,
    col_scale,
    row_scale,
    contradiction,
    backward_error: rel_res,
    abs_residual: abs_res,
  }
}

///|
/// 高斯消元（部分主元）解 A x = b，A 为 n×n。奇异返回 None。
pub fn r2c_gauss_solve_square(
  a_in : Array[Array[Double]],
  b_in : Array[Double],
  n : Int,
) -> Array[Double]? {
  let a : Array[Array[Double]] = []
  for i in 0..<n {
    a.push(a_in[i].copy())
  }
  let b = b_in.copy()
  for col in 0..<n {
    let mut p = col
    let mut pmax = d_abs(a[col][col])
    for i in (col + 1)..<n {
      let v = d_abs(a[i][col])
      if v > pmax {
        pmax = v
        p = i
      }
    }
    if !(pmax > 1.0e-300) {
      return None
    }
    if p != col {
      let tr = a[col]
      a[col] = a[p]
      a[p] = tr
      let tb = b[col]
      b[col] = b[p]
      b[p] = tb
    }
    let piv = a[col][col]
    for i in (col + 1)..<n {
      let factor = a[i][col] / piv
      if factor != 0.0 {
        for j in col..<n {
          a[i][j] = a[i][j] - factor * a[col][j]
        }
        b[i] = b[i] - factor * b[col]
      }
    }
  }
  let x : Array[Double] = Array::make(n, 0.0)
  let mut i = n - 1
  while i >= 0 {
    let mut sum = b[i]
    for j in (i + 1)..<n {
      sum = sum - a[i][j] * x[j]
    }
    if !(d_abs(a[i][i]) > 1.0e-300) {
      return None
    }
    let v = sum / a[i][i]
    if !d_finite(v) {
      return None
    }
    x[i] = v
    i = i - 1
  }
  Some(x)
}

///|
/// 1-范数条件数估计（Hager 的幂迭代式估计；LAPACK gecon 思路）。
/// k 为 n×n 均衡后的矩阵；返回 cond_1 的估计；若求解失败/非有限返回 1e300。
pub fn r2c_cond_estimate(k : Array[Array[Double]], n : Int) -> Double {
  if n == 0 {
    return 1.0
  }
  let mut norm_a = 0.0
  for j in 0..<n {
    let mut s = 0.0
    for i in 0..<n {
      s = s + d_abs(k[i][j])
    }
    if s > norm_a {
      norm_a = s
    }
  }
  // 小规模（n ≤ 12）精确求 ||K^{-1}||_1：逐单位向量求解并取最大列和。
  // 仅用于病态条件数诊断（不返回逆矩阵，求解本身仍用 RREF）。
  if n <= 12 {
    let mut ninv = 0.0
    for j in 0..<n {
      let e : Array[Double] = Array::make(n, 0.0)
      e[j] = 1.0
      let z = match r2c_gauss_solve_square(k, e, n) {
        Some(v) => v
        None => return 1.0e300
      }
      let mut s = 0.0
      for i in 0..<n {
        s = s + d_abs(z[i])
      }
      if !d_finite(s) {
        return 1.0e300
      }
      if s > ninv {
        ninv = s
      }
    }
    let c = norm_a * ninv
    return if !d_finite(c) { 1.0e300 } else { c }
  }
  let kt : Array[Array[Double]] = []
  for j in 0..<n {
    let row : Array[Double] = []
    for i in 0..<n {
      row.push(k[j][i])
    }
    kt.push(row)
  }
  // 大规模：Hager 幂迭代估计；用均匀与交替符号两种初值取最大，避免近奇异
  // 对称矩阵上均匀向量落在"大特征值"方向而低估。
  let starts : Array[Array[Double]] = []
  let uni : Array[Double] = Array::make(n, 1.0 / n.to_double())
  starts.push(uni)
  let alt : Array[Double] = []
  for i in 0..<n {
    alt.push(if i % 2 == 0 { 1.0 / n.to_double() } else { -1.0 / n.to_double() })
  }
  starts.push(alt)
  let mut norm_inv = 0.0
  for st0 in starts {
    let x = st0.copy()
    for _iter in 0..<10 {
      let y = match r2c_gauss_solve_square(k, x, n) {
        Some(v) => v
        None => return 1.0e300
      }
      let mut ny = 0.0
      for i in 0..<n {
        ny = ny + d_abs(y[i])
      }
      if !d_finite(ny) {
        return 1.0e300
      }
      if ny > norm_inv {
        norm_inv = ny
      }
      let sg : Array[Double] = []
      for i in 0..<n {
        sg.push(if y[i] >= 0.0 { 1.0 } else { -1.0 })
      }
      let z = match r2c_gauss_solve_square(kt, sg, n) {
        Some(v) => v
        None => return 1.0e300
      }
      let mut nz = 0.0
      let mut ztx = 0.0
      let mut same = true
      for i in 0..<n {
        nz = nz + d_abs(z[i])
        ztx = ztx + z[i] * x[i]
        if z[i] != x[i] {
          same = false
        }
      }
      if !d_finite(nz) || !d_finite(ztx) {
        return 1.0e300
      }
      if nz <= ztx + 1.0e-300 || same {
        break
      }
      for i in 0..<n {
        x[i] = z[i]
      }
    }
  }
  let c = norm_a * norm_inv
  if !d_finite(c) {
    1.0e300
  } else {
    c
  }
}

///|
/// Householder QR 求最小二乘 min ||A x − b||_2（A 为 m×n，要求 m ≥ n）。
/// 秩亏（对角元 ≤ 1e-300）返回 None。用于 nsolve 的 LM 阻尼步 A=[J; sqrt(λ)I]，
/// 不形成法方程、不显式求逆。D 仅用于诊断。
pub fn r2c_lstsq_qr(
  a_in : Array[Array[Double]],
  b_in : Array[Double],
  m : Int,
  n : Int,
) -> Array[Double]? {
  if m < n {
    return None
  }
  let r : Array[Array[Double]] = []
  for i in 0..<m {
    r.push(a_in[i].copy())
  }
  let y = b_in.copy()
  for k in 0..<n {
    let mut norm2 = 0.0
    for i in k..<m {
      norm2 = norm2 + r[i][k] * r[i][k]
    }
    let s = norm2.sqrt()
    if !d_finite(s) {
      return None
    }
    if s == 0.0 {
      return None
    }
    let alpha = if r[k][k] >= 0.0 { -s } else { s }
    let v : Array[Double] = Array::make(m, 0.0)
    v[k] = r[k][k] - alpha
    for i in (k + 1)..<m {
      v[i] = r[i][k]
    }
    let mut vn2 = 0.0
    for i in k..<m {
      vn2 = vn2 + v[i] * v[i]
    }
    if vn2 == 0.0 {
      continue
    }
    let beta = 2.0 / vn2
    for j in k..<n {
      let mut dot = 0.0
      for i in k..<m {
        dot = dot + v[i] * r[i][j]
      }
      let f = beta * dot
      for i in k..<m {
        r[i][j] = r[i][j] - f * v[i]
      }
    }
    let mut dot = 0.0
    for i in k..<m {
      dot = dot + v[i] * y[i]
    }
    let f = beta * dot
    for i in k..<m {
      y[i] = y[i] - f * v[i]
    }
    r[k][k] = alpha
    for i in (k + 1)..<m {
      r[i][k] = 0.0
    }
  }
  let x : Array[Double] = Array::make(n, 0.0)
  let mut i = n - 1
  while i >= 0 {
    if !(d_abs(r[i][i]) > 1.0e-300) {
      return None
    }
    let mut sum = y[i]
    for j in (i + 1)..<n {
      sum = sum - r[i][j] * x[j]
    }
    let v = sum / r[i][i]
    if !d_finite(v) {
      return None
    }
    x[i] = v
    i = i - 1
  }
  Some(x)
}

///|
/// 列主元 Householder QR(列均衡)用于拟合协方差与秩诊断。
/// 返回 (秩, 协方差?)：秩满且 m>=n 时协方差为 (AᵀA)⁻¹(原始列顺序)；
/// 秩亏、m<n 或数值失败时协方差为 None。不形成法方程，不显式求逆 A，
/// 只回代上三角 R 后按 R⁻¹R⁻ᵀ 计算。
pub fn r2c_qr_pivoted_cov(
  a_in : Array[Array[Double]],
  m : Int,
  n : Int,
) -> (Int, Array[Array[Double]]?) {
  if n == 0 {
    return (0, Some([]))
  }
  let r : Array[Array[Double]] = []
  for i in 0..<m {
    r.push(a_in[i].copy())
  }
  let scale : Array[Double] = Array::make(n, 1.0)
  for j in 0..<n {
    let mut s = 0.0
    for i in 0..<m {
      s = s + r[i][j] * r[i][j]
    }
    let nm = s.sqrt()
    if !d_finite(nm) {
      return (0, None)
    }
    if nm > 0.0 {
      scale[j] = 1.0 / nm
    } else {
      scale[j] = 0.0
    }
  }
  for j in 0..<n {
    for i in 0..<m {
      r[i][j] = r[i][j] * scale[j]
    }
  }
  let perm : Array[Int] = Array::make(n, 0)
  for j in 0..<n {
    perm[j] = j
  }
  let kk = if m < n { m } else { n }
  for k in 0..<kk {
    let mut p = k
    let mut maxn2 = 0.0
    for j in k..<n {
      let c = perm[j]
      let mut s = 0.0
      for i in k..<m {
        s = s + r[i][c] * r[i][c]
      }
      if s > maxn2 {
        maxn2 = s
        p = j
      }
    }
    if !(maxn2 > 0.0) {
      break
    }
    if p != k {
      let tp = perm[k]
      perm[k] = perm[p]
      perm[p] = tp
    }
    let c = perm[k]
    let mut norm2 = 0.0
    for i in k..<m {
      norm2 = norm2 + r[i][c] * r[i][c]
    }
    let s = norm2.sqrt()
    if !d_finite(s) || s == 0.0 {
      break
    }
    let alpha = if r[k][c] >= 0.0 { -s } else { s }
    let v : Array[Double] = Array::make(m, 0.0)
    v[k] = r[k][c] - alpha
    for i in (k + 1)..<m {
      v[i] = r[i][c]
    }
    let mut vn2 = 0.0
    for i in k..<m {
      vn2 = vn2 + v[i] * v[i]
    }
    if vn2 == 0.0 {
      continue
    }
    let beta = 2.0 / vn2
    for j in k..<n {
      let cj = perm[j]
      let mut dot = 0.0
      for i in k..<m {
        dot = dot + v[i] * r[i][cj]
      }
      let f = beta * dot
      for i in k..<m {
        r[i][cj] = r[i][cj] - f * v[i]
      }
    }
    r[k][c] = alpha
    for i in (k + 1)..<m {
      r[i][c] = 0.0
    }
  }
  let mut maxdiag = 0.0
  for k in 0..<kk {
    let d = d_abs(r[k][perm[k]])
    if d > maxdiag {
      maxdiag = d
    }
  }
  if !(maxdiag > 0.0) {
    return (0, None)
  }
  let tol = 1.0e-10 * maxdiag
  let mut rank = 0
  for k in 0..<kk {
    if d_abs(r[k][perm[k]]) > tol {
      rank = rank + 1
    }
  }
  if rank < n {
    return (rank, None)
  }
  // 上三角 R(按主元列顺序)的逆 R⁻¹
  let rinv : Array[Array[Double]] = []
  for i in 0..<n {
    rinv.push(Array::make(n, 0.0))
  }
  for j in 0..<n {
    let x : Array[Double] = Array::make(n, 0.0)
    let mut i = n - 1
    while i >= 0 {
      let mut sum = if i == j { 1.0 } else { 0.0 }
      for l in (i + 1)..<n {
        sum = sum - r[i][perm[l]] * x[l]
      }
      let diag = r[i][perm[i]]
      if !(d_abs(diag) > 1.0e-300) {
        return (rank, None)
      }
      let v = sum / diag
      if !d_finite(v) {
        return (rank, None)
      }
      x[i] = v
      i = i - 1
    }
    for i in 0..<n {
      rinv[i][j] = x[i]
    }
  }
  let covp : Array[Array[Double]] = []
  for i in 0..<n {
    covp.push(Array::make(n, 0.0))
  }
  for i in 0..<n {
    for j in 0..<n {
      let mut s = 0.0
      for k in 0..<n {
        s = s + rinv[i][k] * rinv[j][k]
      }
      covp[i][j] = s
    }
  }
  let cov : Array[Array[Double]] = []
  for i in 0..<n {
    cov.push(Array::make(n, 0.0))
  }
  for i in 0..<n {
    for j in 0..<n {
      let oi = perm[i]
      let oj = perm[j]
      let v = covp[i][j] * scale[oi] * scale[oj]
      if !d_finite(v) {
        return (rank, None)
      }
      cov[oi][oj] = v
    }
  }
  (rank, Some(cov))
}
