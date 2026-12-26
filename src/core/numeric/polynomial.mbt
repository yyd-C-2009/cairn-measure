// B 负责:一至五次实多项式求根。
// 方法:把输入 Double 系数精确转换为同一个整数多项式(每个 Double 都是二进制有理数),
// 用精确整数 Sturm 序列隔离所有互异实根,再用二进有理数二分求精,
// 最后用 Double Horner 代回验证残差。绝不依赖单次牛顿迭代。
// 重根由 Sturm 计数天然只列一次;近重根按相对间隔阈值判为不可分辨。

///|
pub(all) enum SolveResult {
  SR(Array[Double])
  SRIdentity
  SRFail(String)
}

///|
/// 隔离阶段的处理步数上限(超过 → 迭代超限)。
pub let b_solver_max_iso_steps : Int32 = 20000

///|
/// 精化阶段的单根/总二分步数上限。
pub let b_solver_max_refine_steps : Int32 = 2000

///|
/// 近根不可分辨的相对间隔阈值:10^−12(放宽到根误差要求 10^−8 的万分之一以下)。
pub let b_solver_sep_scale : Int64 = 1000000000000L

///|
/// 精化目标:区间宽度 ≤ 10^−14 × max(1, |根|)。
pub let b_solver_refine_scale : Int64 = 100000000000000L

///|
/// 一个待处理的隔离区间:端点均为分子 / 2^shift。
/// vlo = V(lo), vhi = V(hi);区间 (lo, hi] 内的互异实根数为 vlo − vhi。
priv struct BInterval {
  lo : @bigint.BigInt
  hi : @bigint.BigInt
  shift : Int32
  vlo : Int32
  vhi : Int32
}

///|
/// 把一个 Double 精确分解为 符号·尾数·2^指数(:x = ±mant·2^e)。
pub fn b_double_decompose(x : Double) -> (Int64, Int64, Int32) {
  let bits = x.reinterpret_as_int64()
  let neg = (bits >> 63) & 1L
  let expf = ((bits >> 52) & 0x7ffL).to_int()
  let frac = bits & 0xfffffffffffffL
  let mut mant = frac
  let mut e = -1074
  if expf != 0 {
    mant = frac + (1L << 52)
    e = expf - 1075
  }
  let sgn = if neg == 1L { -1L } else { 1L }
  (sgn, mant, e)
}

///|
/// 把 Double 系数转成同一个整数多项式(公共分母 2^shift 乘掉,不影响根)。
/// 每个 Double 都是精确的二进制有理数,所以这一步不丢任何信息。
pub fn b_coeffs_to_bigint(coeffs : Array[Double]) -> Array[@bigint.BigInt] {
  let n = coeffs.length()
  let sgns : Array[Int64] = Array::make(n, 1L)
  let mants : Array[Int64] = Array::make(n, 0L)
  let exps : Array[Int32] = Array::make(n, 0)
  let mut min_e : Int32 = 0
  for i in 0..<n {
    let (s, m, e) = b_double_decompose(coeffs[i])
    sgns[i] = s
    mants[i] = m
    exps[i] = e
    if m != 0L && e < min_e {
      min_e = e
    }
  }
  let shift = -min_e
  let out : Array[@bigint.BigInt] = []
  for i in 0..<n {
    let m = mants[i]
    if m == 0L {
      out.push(@bigint.BigInt::from_int(0))
    } else {
      let v = @bigint.BigInt::from_int64(sgns[i] * m)
      let k = exps[i] + shift
      if k > 0 {
        out.push(v.shl(k))
      } else {
        out.push(v)
      }
    }
  }
  out
}

///|
/// 非负 BigInt 的最大公因数。
pub fn b_bigint_gcd(a : @bigint.BigInt, b : @bigint.BigInt) -> @bigint.BigInt {
  let mut x = a.abs()
  let mut y = b.abs()
  while !y.is_zero() {
    let (_, r) = x.div_rem(y)
    x = y
    y = r
  }
  x
}

///|
/// 去掉尾部(最高次)的零系数。
pub fn b_poly_trim(p : Array[@bigint.BigInt]) -> Array[@bigint.BigInt] {
  let mut n = p.length()
  while n > 0 && p[n - 1].is_zero() {
    n = n - 1
  }
  let out : Array[@bigint.BigInt] = []
  for i in 0..<n {
    out.push(p[i])
  }
  out
}

///|
/// 消去整系数多项式的正公因数(不改变符号,不改变根)。
pub fn b_poly_normalize(p : Array[@bigint.BigInt]) -> Array[@bigint.BigInt] {
  let trimmed = b_poly_trim(p)
  if trimmed.length() == 0 {
    return trimmed
  }
  let mut g = @bigint.BigInt::from_int(0)
  for i in 0..<trimmed.length() {
    g = b_bigint_gcd(g, trimmed[i])
  }
  if g.is_zero() || g.equal_int(1) {
    return trimmed
  }
  let out : Array[@bigint.BigInt] = []
  for i in 0..<trimmed.length() {
    out.push(trimmed[i].div(g))
  }
  out
}

///|
/// 形式导数。
pub fn b_poly_deriv(p : Array[@bigint.BigInt]) -> Array[@bigint.BigInt] {
  let n = p.length()
  let out : Array[@bigint.BigInt] = []
  for i in 1..<n {
    out.push(p[i].mul(@bigint.BigInt::from_int(i)))
  }
  b_poly_trim(out)
}

///|
/// 整系数伪余式:返回 (prem, steps),其中 prem = lc(b)^steps · rem(a, b)。
/// 循环每步做 r ← lc(b)·r − lc(r)·x^d·b,直到次数低于 deg b。
pub fn b_poly_pseudo_rem(
  a : Array[@bigint.BigInt],
  b : Array[@bigint.BigInt],
) -> (Array[@bigint.BigInt], Int32) {
  let n = b.length() - 1
  let lc = b[n]
  let mut r = a.copy()
  let mut steps = 0
  while r.length() > 0 && r.length() - 1 >= n {
    let d = r.length() - 1 - n
    let rlc = r[r.length() - 1]
    for i in 0..<r.length() {
      r[i] = r[i].mul(lc)
    }
    for i in 0..<b.length() {
      r[i + d] = r[i + d].sub(rlc.mul(b[i]))
    }
    r = b_poly_trim(r)
    steps = steps + 1
  }
  (r, steps)
}

///|
/// Sturm 序列:p0 = p,p1 = p',p_{i+1} = −rem(p_{i−1}, p_i)。
/// 这里用整系数伪余式并乘正标量(消去公因数),不改变符号变化数;
/// 遇到零余式即停(有重根时最后一项是 gcd)。
pub fn b_sturm_sequence(p : Array[@bigint.BigInt]) -> Array[Array[@bigint.BigInt]] {
  let seq : Array[Array[@bigint.BigInt]] = []
  seq.push(p)
  let d = b_poly_deriv(p)
  seq.push(b_poly_normalize(d))
  let mut i = 1
  while i < seq.length() {
    let b = seq[i]
    if b.length() <= 1 {
      break
    }
    let a = seq[i - 1]
    let (rem, steps) = b_poly_pseudo_rem(a, b)
    if rem.length() == 0 {
      break
    }
    // rem 与 prem 差 lc^k 倍;q=−rem 乘正标量后:
    // 若 lc^k<0 取 prem,否则取 −prem。
    let lc_neg = b[b.length() - 1].compare_int(0) < 0
    let odd = steps % 2 == 1
    let q : Array[@bigint.BigInt] = []
    if lc_neg && odd {
      for j in 0..<rem.length() {
        q.push(rem[j])
      }
    } else {
      for j in 0..<rem.length() {
        q.push(rem[j].neg())
      }
    }
    seq.push(b_poly_normalize(q))
    i = i + 1
  }
  seq
}

///|
/// 整系数多项式 q 在二进有理数 num/2^shift 处的符号(−1/0/1)。
/// 齐次化求值:符号(q(num/2^s)) = 符号(Σ q_i·num^i·2^{s(d−i)}),无除法。
pub fn b_poly_sign_dyadic(
  q : Array[@bigint.BigInt],
  num : @bigint.BigInt,
  shift : Int32,
) -> Int32 {
  let d = q.length() - 1
  if d < 0 {
    return 0
  }
  let base = @bigint.BigInt::from_int(1).shl(shift)
  let mut factor = base
  let mut acc = q[d]
  let mut i = d - 1
  while i >= 0 {
    acc = acc.mul(num).add(q[i].mul(factor))
    factor = factor.mul(base)
    i = i - 1
  }
  if acc.is_zero() {
    0
  } else if acc.compare_int(0) < 0 {
    -1
  } else {
    1
  }
}

///|
/// Sturm 符号变化数 V(x):忽略零项,数相邻非零符号的变号次数。
pub fn b_sign_variations(
  seq : Array[Array[@bigint.BigInt]],
  num : @bigint.BigInt,
  shift : Int32,
) -> Int32 {
  let mut prev = 0
  let mut v = 0
  for i in 0..<seq.length() {
    let s = b_poly_sign_dyadic(seq[i], num, shift)
    if s != 0 {
      if prev != 0 && s != prev {
        v = v + 1
      }
      prev = s
    }
  }
  v
}

///|
/// 二进有理数 num/2^shift 四舍五入为 Double(超过范围返回 ±Inf)。
pub fn b_dyadic_to_double(num : @bigint.BigInt, shift : Int32) -> Double {
  if num.is_zero() {
    return 0.0
  }
  let neg = num.compare_int(0) < 0
  let mag = num.abs()
  let bits = mag.bit_length()
  let mut value = 0.0
  if bits <= 53 {
    value = @math.scalbn(mag.to_uint64().to_double(), -shift)
  } else {
    let drop = bits - 54
    let top = mag.shr(drop).to_uint64()
    let sticky = mag.ctz() < drop
    let mut sig = top >> 1
    let mut exp = drop + 1
    if (top & 1UL) == 1UL && (sticky || (sig & 1UL) == 1UL) {
      sig = sig + 1UL
      if sig == 1UL << 53 {
        sig = sig >> 1
        exp = exp + 1
      }
    }
    value = @math.scalbn(sig.to_double(), exp - shift)
  }
  if neg {
    -value
  } else {
    value
  }
}

///|
/// 区间 (lo/2^shift, hi/2^shift] 的宽度是否 ≤ 1/factor × max(1, |端点|)。
/// 全部用整数精确比较:factor·(hi−lo) ≤ max(2^shift, |lo|, |hi|)。
pub fn b_interval_small_enough(
  lo : @bigint.BigInt,
  hi : @bigint.BigInt,
  shift : Int32,
  factor : Int64,
) -> Bool {
  let w = hi.sub(lo)
  let mut scale = @bigint.BigInt::from_int(1).shl(shift)
  let alo = lo.abs()
  let ahi = hi.abs()
  if alo.compare(scale) > 0 {
    scale = alo
  }
  if ahi.compare(scale) > 0 {
    scale = ahi
  }
  w.mul(@bigint.BigInt::from_int64(factor)).compare(scale) <= 0
}

///|
/// Double Horner 代回:返回 (p(x), Σ|c_i||x|^i)。
pub fn b_eval_abs_sum(coeffs : Array[Double], x : Double) -> (Double, Double) {
  let mut v = 0.0
  let mut s = 0.0
  let ax = x.abs()
  let mut i = coeffs.length() - 1
  while i >= 0 {
    v = v * x + coeffs[i]
    s = s * ax + coeffs[i].abs()
    i = i - 1
  }
  (v, s)
}

///|
/// 整系数多项式在整数点的精确求值(用来确认候选整数是否精确根)。
pub fn b_poly_eval_int(poly : Array[@bigint.BigInt], x : Int64) -> @bigint.BigInt {
  let bx = @bigint.BigInt::from_int64(x)
  let mut acc = @bigint.BigInt::from_int(0)
  let mut i = poly.length() - 1
  while i >= 0 {
    acc = acc.mul(bx).add(poly[i])
    i = i - 1
  }
  acc
}

///|
/// 实多项式求根。coeffs 升序:c0 + c1·x + … + cn·x^n。
/// 互异实根升序;重根只列一次;恒等式 → SRIdentity;非零常数 → SR([])。
pub fn solve_real_roots(coeffs : Array[Double]) -> SolveResult {
  // 1. 只接受有限系数。
  for i in 0..<coeffs.length() {
    if !coeffs[i].is_finite() {
      return SRFail(
        "系数必须是有限实数(第 " + (i + 1).to_string() + " 个不是)",
      )
    }
  }
  // 2. 实际次数(最高非零项;−0.0 视作 0)。
  let mut deg = coeffs.length() - 1
  while deg >= 0 && coeffs[deg] == 0.0 {
    deg = deg - 1
  }
  if deg < 0 {
    return SRIdentity
  }
  if deg == 0 {
    return SR([])
  }
  if deg > 5 {
    return SRFail(
      "仅支持一至五次多项式,当前为 " +
      (deg + 1).to_string() +
      " 次",
    )
  }
  let trimmed : Array[Double] = []
  for i in 0..<=deg {
    trimmed.push(coeffs[i])
  }
  // 3. 精确整数化(公共 2 的幂分母,不丢信息)。
  let int_coeffs = b_coeffs_to_bigint(trimmed)
  let poly = b_poly_normalize(int_coeffs)
  if poly.length() == 0 {
    return SRIdentity
  }
  for i in 0..<poly.length() {
    if poly[i].bit_length() > 200000 {
      return SRFail("系数尺度过大,数值病态,超出求解范围")
    }
  }
  // 4. Sturm 序列与根界。
  let seq = b_sturm_sequence(poly)
  let n = poly.length() - 1
  let lc_abs = poly[n].abs()
  let mut max_abs = lc_abs
  for i in 0..<n {
    let v = poly[i].abs()
    if v.compare(max_abs) > 0 {
      max_abs = v
    }
  }
  // Cauchy 界 |根| ≤ 1 + max|ci|/|cn| ≤ 1 + max_abs;再 +1 保证严格大于根。
  let bound = lc_abs.add(max_abs).add(@bigint.BigInt::from_int(1))
  let lo0 = bound.neg()
  let hi0 = bound
  let vlo0 = b_sign_variations(seq, lo0, 0)
  let vhi0 = b_sign_variations(seq, hi0, 0)
  let total = vlo0 - vhi0
  if total < 0 {
    return SRFail("求解内部错误:Sturm 计数为负")
  }
  if total == 0 {
    return SR([])
  }
  // 5. 区间隔离(栈式二分,左优先以得到升序)。
  let stack : Array[BInterval] = []
  stack.push({ lo: lo0, hi: hi0, shift: 0, vlo: vlo0, vhi: vhi0, })
  let isolated : Array[BInterval] = []
  let mut iso_guard = 0
  while stack.length() > 0 {
    let iv = match stack.pop() {
      Some(v) => v
      None => break
    }
    let cnt = iv.vlo - iv.vhi
    if cnt <= 0 {
      continue
    }
    if cnt == 1 {
      isolated.push(iv)
      continue
    }
    iso_guard = iso_guard + 1
    if iso_guard > b_solver_max_iso_steps {
      return SRFail(
        "求解迭代超限:无法在步数上限内隔离全部实根",
      )
    }
    if b_interval_small_enough(iv.lo, iv.hi, iv.shift, b_solver_sep_scale) {
      return SRFail(
        "存在无法区分的近根(相对间隔过小),无法可靠列出互异实根",
      )
    }
    let sum = iv.lo.add(iv.hi)
    let ns = iv.shift + 1
    let vmid = b_sign_variations(seq, sum, ns)
    let nlo = iv.lo.shl(1)
    let nhi = iv.hi.shl(1)
    // 先压右子区间,再压左子区间 → 先弹出左边,深度优先得到升序。
    if vmid - iv.vhi > 0 {
      stack.push({ lo: sum, hi: nhi, shift: ns, vlo: vmid, vhi: iv.vhi, })
    }
    if iv.vlo - vmid > 0 {
      stack.push({ lo: nlo, hi: sum, shift: ns, vlo: iv.vlo, vhi: vmid, })
    }
  }
  if isolated.length() != total {
    return SRFail(
      "求解内部错误:隔离出的实根数与 Sturm 计数不一致",
    )
  }
  // 6. 逐根二分精化到 10^−14 相对宽度,转 Double 并代回验证。
  let roots : Array[Double] = []
  let mut refine_guard = 0
  for idx in 0..<isolated.length() {
    let iv = isolated[idx]
    let mut lo = iv.lo
    let mut hi = iv.hi
    let mut shift = iv.shift
    let mut vlo = iv.vlo
    while !b_interval_small_enough(lo, hi, shift, b_solver_refine_scale) {
      refine_guard = refine_guard + 1
      if refine_guard > b_solver_max_refine_steps {
        return SRFail("求解迭代超限:根的精化步数超过上限")
      }
      let sum = lo.add(hi)
      let ns = shift + 1
      let vmid = b_sign_variations(seq, sum, ns)
      if vlo - vmid > 0 {
        // 根在 (lo, mid]
        hi = sum
        lo = lo.shl(1)
      } else {
        // 根在 (mid, hi]
        lo = sum
        hi = hi.shl(1)
        vlo = vmid
      }
      shift = ns
    }
    // 区间中点(二进有理数)四舍五入成 Double。
    let mid_num = lo.add(hi)
    let mut x = b_dyadic_to_double(mid_num, shift + 1)
    if !x.is_finite() {
      return SRFail(
        "根超出双精度可表示范围,无法返回有限实数",
      )
    }
    // 区间跨过 0 且常数项为 0:0 是精确根,取精确 0(如 x^2 → [0])。
    // 注意不能因为区间端点碰到 0 就把根当成 0:±1e−13 的近根例子会出错。
    if trimmed[0] == 0.0 && lo.compare_int(0) <= 0 && hi.compare_int(0) >= 0 {
      x = 0.0
    }
    // 只有候整数确实是整数多项式的精确根时才吸附到整数(如 x^5+x^3−2 → 1.0)。
    // 这样不会把 ±1e−13 这类小根误吸成 0。
    if x != 0.0 && x.abs() <= 9.0e15 {
      let rnd = x.round()
      let ax = x.abs()
      let scale = if ax > 1.0 { ax } else { 1.0 }
      if (x - rnd).abs() <= 1.0e-10 * scale {
        if b_poly_eval_int(poly, rnd.to_int64()).is_zero() {
          x = rnd
        }
      }
    }
    // 7. 代回残差检查:≤ 10^−9 × max(1, Σ|c_i||x|^i)。
    let (residual, abs_sum) = b_eval_abs_sum(trimmed, x)
    if !residual.is_finite() || !abs_sum.is_finite() {
      return SRFail("病态:代回验证时数值溢出,无法确认根")
    }
    let limit = 1.0e-9 * (if abs_sum > 1.0 { abs_sum } else { 1.0 })
    if residual.abs() > limit {
      return SRFail(
        "残差验证失败:多项式可能病态(残差 " +
        residual.to_string() +
        " 超过容限 " +
        limit.to_string() +
        ")",
      )
    }
    roots.push(x)
  }
  // 8. 升序并去重(隔离本应保证互异,去重是双保险)。
  roots.sort()
  let out : Array[Double] = []
  for i in 0..<roots.length() {
    if out.length() == 0 || out[out.length() - 1] != roots[i] {
      out.push(roots[i])
    }
  }
  SR(out)
}

// ===========================================================================
// R2-C 追加：线性方程组结构分析（行/列均衡 + RREF 部分主元）、条件数估计、
// Householder QR 最小二乘步（供 nsolve 的 LM 使用）。不显式求逆。
// 旧 solve_real_roots 及其辅助函数保持不动。
// ===========================================================================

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
