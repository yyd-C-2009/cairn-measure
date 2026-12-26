// A 的私有数值辅助:.checked Int64 运算、整数幂、双精度幂/sin/cos。
// 说明:R2.1 起 sin/cos 改为在归约区间 [-π/4, π/4] 上由积分内积
// <f,g> = ∫_{-1}^{1} f(u) g(u) du 定义的 Legendre 正交投影多项式逼近
// (不是泰勒展开):系数由 scripts/derive-trig-projection.py 以 80 位精度
// 投影/换基后舍入为 double,归约用 4 段 24 位 Cody-Waite π/2 拆分。
// |x| ≤ ~2e9 时误差 ~1e-16(1-2 ulp),更大的有限输入归约精度逐渐受限;
// 详见 devlog/R2.1-trig.md。exp/ln 仍为自实现级数。

///|
pub fn i64_add_ovf(a : Int64, b : Int64) -> Bool {
  let mx = 9223372036854775807L
  let mn = -9223372036854775808L
  (b > 0L && a > mx - b) || (b < 0L && a < mn - b)
}

///|
pub fn i64_sub_ovf(a : Int64, b : Int64) -> Bool {
  let mx = 9223372036854775807L
  let mn = -9223372036854775808L
  (b < 0L && a > mx + b) || (b > 0L && a < mn + b)
}

///|
pub fn i64_mul_ovf(a : Int64, b : Int64) -> Bool {
  if a == 0L || b == 0L {
    return false
  }
  let mn = -9223372036854775808L
  let mx = 9223372036854775807L
  if a == mn || b == mn {
    // min*x:仅 x == 1 不溢出(min*(-1) 溢出,已含在上式)
    if a == mn && b == mn {
      return true
    }
    return !(a == 1L || b == 1L)
  }
  let aa = if a < 0L { -a } else { a }
  let bb = if b < 0L { -b } else { b }
  let same = (a < 0L) == (b < 0L)
  if same {
    // 积为正,上界 mx
    aa > mx / bb
  } else {
    // 积为负,下界 -2^63:允许恰好等于 INT64_MIN
    let q = mx / bb
    let r = mx % bb
    let lim = if r == bb - 1L { q + 1L } else { q }
    aa > lim
  }
}

///|
pub fn i64_pow(base : Int64, n : Int64) -> Result[Int64, String] {
  // n ≥ 0;0^0 = 1;溢出报"整数溢出"
  if n < 0L {
    return Err("整数幂指数不能为负")
  }
  let mut result = 1L
  let mut b = base
  let mut k = n
  while k > 0L {
    if k % 2L == 1L {
      if i64_mul_ovf(result, b) {
        return Err("整数溢出")
      }
      result = result * b
    }
    k = k / 2L
    if k > 0L {
      if i64_mul_ovf(b, b) {
        return Err("整数溢出")
      }
      b = b * b
    }
  }
  Ok(result)
}

///|
pub fn d_finite(d : Double) -> Bool {
  d.is_finite() && !d.is_nan()
}

///|
pub fn d_abs(d : Double) -> Double {
  if d < 0.0 {
    -d
  } else {
    d
  }
}

///|
pub fn d_exp(x : Double) -> Double {
  // exp(x):按 ln2 分解 + 泰勒级数;x 过大直接返回 Inf,过小返回 0
  let ln2 = 0.6931471805599453
  if x > 709.0 {
    return 1.7976931348623157e308 * 2.0 // Inf
  }
  if x < -745.0 {
    return 0.0
  }
  let kf = x / ln2
  let ki = kf.to_int64()
  let r = x - ki.to_double() * ln2
  // exp(r),|r| ≤ ln2/2 附近,收敛很快
  let mut term = 1.0
  let mut sum = 1.0
  let mut n = 1
  while n <= 30 {
    term = term * r / n.to_double()
    sum += term
    if d_abs(term) < 1.0e-18 {
      break
    }
    n += 1
  }
  // 乘 2^ki(分步,|ki| ≤ ~1023)
  let mut e = sum
  let mut kk = ki
  while kk > 0L {
    e = e * 2.0
    kk -= 1L
  }
  while kk < 0L {
    e = e / 2.0
    kk += 1L
  }
  e
}

///|
pub fn d_ln(x : Double) -> Double {
  // ln(x),x > 0;归一到 [1,2) 后用 atanh 级数
  let ln2 = 0.6931471805599453
  let mut m = x
  let mut k : Int64 = 0L
  while m >= 2.0 {
    m = m / 2.0
    k += 1L
  }
  while m < 1.0 {
    m = m * 2.0
    k -= 1L
  }
  let z = (m - 1.0) / (m + 1.0)
  let z2 = z * z
  let mut term = z
  let mut sum = 0.0
  let mut n = 1
  while n <= 60 {
    sum += term / n.to_double()
    term *= z2
    if d_abs(term) < 1.0e-18 {
      break
    }
    n += 2
  }
  2.0 * sum + k.to_double() * ln2
}

///|
pub fn d_pow(a : Double, b : Double) -> Result[Double, String] {
  // 实数幂;0 的负幂按除零处理;负底数只支持整数值指数
  if a == 0.0 {
    if b > 0.0 {
      return Ok(0.0)
    }
    if b == 0.0 {
      return Ok(1.0)
    }
    return Err("除零")
  }
  if b == 0.0 {
    return Ok(1.0)
  }
  if a > 0.0 {
    // 整数值指数用反复平方,误差更小;|b| 大时退回 exp/ln
    let bi = if d_abs(b) <= 1.0e15 { b.to_int64() } else { 0L }
    if bi.to_double() == b && d_abs(b) <= 1024.0 {
      let mut result = 1.0
      let mut base = a
      let mut k = if bi < 0L { -bi } else { bi }
      while k > 0L {
        if k % 2L == 1L {
          result = result * base
        }
        k = k / 2L
        if k > 0L {
          base = base * base
        }
      }
      if bi < 0L {
        result = 1.0 / result
      }
      return Ok(result)
    }
    Ok(d_exp(b * d_ln(a)))
  } else {
    // a < 0
    let bi = b.to_int64()
    if bi.to_double() == b && d_abs(b) <= 1024.0 {
      match d_pow(-a, b) {
        Err(s) => Err(s)
        Ok(v) =>
          // 奇次幂取负
          if bi % 2L != 0L {
            Ok(-v)
          } else {
            Ok(v)
          }
      }
    } else {
      Err("负数不能开非整数次幂")
    }
  }
}

// ===========================================================================
// R2.1：sin/cos 的正交投影多项式（积分内积 / Legendre 最小二乘逼近）
//
//   在归约区间 r ∈ [-π/4, π/4] 上取 u = r/a, a = π/4 ∈ [-1, 1]，
//   以积分内积 <f,g> = ∫_{-1}^{1} f(u) g(u) du 定义投影：
//       p(u) = Σ_{n=0}^{15} c_n P_n(u),  c_n = (2n+1)/2 ∫_{-1}^{1} f(u) P_n(u) du
//   f(u)=sin(a u)（奇函数，仅奇 n 非零）或 cos(a u)（偶函数，仅偶 n 非零）。
//   把 P_n 展开成 u 的单项式、再用 r = a u 换成 r 的单项式，得到下面的
//   硬编码系数。系数用 mpmath 80 位精度算好再舍入为 double；截断误差：
//   sin ~2.6e-21、cos ~1.1e-19，远小于 double 舍入。推导与复现脚本见
//   scripts/derive-trig-projection.py。
//
//   这不等于泰勒系数：高次项由投影公式决定（例如 r^15 的系数是
//   -7.576005723380719e-13，而 -1/15! = -7.647163731819816e-13），
//   但两者都逼近 sin/cos 到 1e-16 量级。tests_r2_trig.mbt 用积分数值求积
//   与 Legendre 反变换验证“系数就是该投影”，并显式对比泰勒系数。
// ===========================================================================

/// 归约区间上 sin(r) 的投影多项式系数（r 的 1,3,5,...,15 次项）：
///   sin(r) ≈ r * (c0 + c1 r² + c2 r⁴ + ... + c7 r¹⁴)
/// 低次项舍入后与泰勒一致；高次项是投影系数（如 c7 = -7.576005723380719e-13）。
pub let trig_sin_proj : Array[Double] = [
  1.0, -0.16666666666666666, 0.008333333333333312, -0.00019841269841246965,
  2.75573192111056e-06, -2.505210428341498e-08, 1.6058301565481514e-10,
  -7.576005723380719e-13,
]

/// 归约区间上 cos(r) 的投影多项式系数（r 的 0,2,4,...,14 次项）：
///   cos(r) ≈ c0 + c1 r² + c2 r⁴ + ... + c7 r¹⁴
pub let trig_cos_proj : Array[Double] = [
  1.0, -0.5, 0.0416666666666665, -0.0013888888888865924,
  2.480158728629206e-05, -2.755731371124772e-07, 2.087565932900484e-09,
  -1.1357152632599607e-11,
]

/// sin(r), |r| ≤ π/4：对 r² 做 Horner，最后乘 r（奇多项式，无常数项）。
pub fn trig_sin_poly(r : Double) -> Double {
  let r2 = r * r
  let mut acc = 0.0
  let mut i = trig_sin_proj.length() - 1
  while i >= 0 {
    acc = acc * r2 + trig_sin_proj[i]
    i -= 1
  }
  r * acc
}

/// cos(r), |r| ≤ π/4：对 r² 做 Horner（偶多项式；常数项字面量恰为 1.0）。
pub fn trig_cos_poly(r : Double) -> Double {
  let r2 = r * r
  let mut acc = 0.0
  let mut i = trig_cos_proj.length() - 1
  while i >= 0 {
    acc = acc * r2 + trig_cos_proj[i]
    i -= 1
  }
  acc
}

/// Cody-Waite 拆分：π/2 = c0 + c1 + c2 + c3 + 1.27e-29。
/// 每段 ≤ 24 位有效位；|x| ≲ 2e9（k ≲ 1.3e9）时 k·c_i 在 double 中精确
/// （c0 = 6588397·2^-22，k·c0 在 k < 2^53/6588397 ≈ 1.37e9 内精确），
/// 逐项相减可精确到 ~1e-16。|x| 更大时 k·c_i 的舍入使归约误差逐渐增大。
pub let trig_pio2_c0 : Double = 1.570796251296997
pub let trig_pio2_c1 : Double = 7.549789415861596e-08
pub let trig_pio2_c2 : Double = 5.390302529957765e-15
pub let trig_pio2_c3 : Double = 3.282003415807913e-22

/// 2/π 的最近 double，用于把 x 归约到最近的 k·(π/2)。
pub let trig_two_over_pi : Double = 0.6366197723675814

/// 归约上限：超过此值的有限输入返回 NaN r（数学层报域错误），避免 k 超出
/// Int64；|x| ≳ 2e15 起归约误差已很大（见 devlog/R2.1-trig.md）。
pub let trig_reduce_limit : Double = 1.0e18

/// 把 x 归约为 x = k·(π/2) + r，|r| ≤ π/4（k 取最近整数；恰在平局时取靠零
/// 一侧，r=±π/4 仍在投影区间内）。非有限或 |x| 过大时 r 返回 NaN。
pub fn trig_reduce(x : Double) -> (Int64, Double) {
  if !d_finite(x) {
    return (0L, x - x)
  }
  if d_abs(x) > trig_reduce_limit {
    // 有限但超过保护上限：显式返回 NaN（不能用 x - x，那对有限 x 是 0）。
    let inf = 1.0e308 * 10.0
    return (0L, inf - inf)
  }
  let kf = x * trig_two_over_pi
  // to_int64 向零截断，再按小数部分四舍五入到最近整数。
  let mut k = kf.to_int64()
  let frac = kf - k.to_double()
  if frac > 0.5 {
    k += 1L
  } else if frac < -0.5 {
    k -= 1L
  }
  let kd = k.to_double()
  // 4 段 Cody-Waite：|x| ≤ ~2e9 时各乘积精确，相减精确（Sterbenz）。
  let mut r = x - kd * trig_pio2_c0
  r = r - kd * trig_pio2_c1
  r = r - kd * trig_pio2_c2
  r = r - kd * trig_pio2_c3
  (k, r)
}

/// k mod 4 的非负余数（MoonBit 的 % 对负数保留被除数符号）。
pub fn trig_quadrant(k : Int64) -> Int {
  let q = k % 4L
  if q < 0L {
    let qq = q + 4L
    qq.to_int()
  } else {
    q.to_int()
  }
}

/// sin(x)：象限归约后用积分内积投影多项式求值（无 @math.sin 调用）。
/// 特殊值：sin(0) = 0 精确（奇多项式无常数项）；sin(±π/2) = ±1（来自
/// cos(r) 的常数项 1.0）；sin(π) 舍入为 ~1.2246e-16（与 libm 一致）。
pub fn trig_sin(x : Double) -> Double {
  let (k, r) = trig_reduce(x)
  let q = trig_quadrant(k)
  if q == 0 {
    trig_sin_poly(r)
  } else if q == 1 {
    trig_cos_poly(r)
  } else if q == 2 {
    -trig_sin_poly(r)
  } else {
    -trig_cos_poly(r)
  }
}

/// cos(x)：象限归约后用积分内积投影多项式求值。
/// 特殊值：cos(0) = 1 精确（常数项字面量 1.0）；cos(π) = -1 精确。
pub fn trig_cos(x : Double) -> Double {
  let (k, r) = trig_reduce(x)
  let q = trig_quadrant(k)
  if q == 0 {
    trig_cos_poly(r)
  } else if q == 1 {
    -trig_sin_poly(r)
  } else if q == 2 {
    -trig_cos_poly(r)
  } else {
    trig_sin_poly(r)
  }
}

/// tan(x) = sin(x)/cos(x)，与 sin/cos 同一投影实现；极点由调用方按
/// |cos(x)| ≤ r2c_tan_pole_eps 判定。
pub fn trig_tan(x : Double) -> Double {
  trig_sin(x) / trig_cos(x)
}

// ===========================================================================
// R2-C 扩展：双精度初等函数（exp/ln/反三角用 core 的 @math 实现，精度由
// 平台 libm/JS Math 保证）；sin/cos/tan 在 R2.1 中统一改为上面的正交投影
// 实现。与测量量的一阶误差传播（沿用 m_* 的 sources 结构）。
// ===========================================================================

///|
/// 自然常数 e（需求：e ≈ 2.718281828459045）。
pub fn d_e() -> Double {
  2.718281828459045
}

///|
pub fn d_tan(x : Double) -> Double {
  trig_tan(x)
}

///|
pub fn d_asin(x : Double) -> Double {
  @math.asin(x)
}

///|
pub fn d_acos(x : Double) -> Double {
  @math.acos(x)
}

///|
pub fn d_atan(x : Double) -> Double {
  @math.atan(x)
}

///|
/// tan 的极点判定阈值：|cos(x)| 低于此值视为 π/2 + kπ 处无定义。
pub let r2c_tan_pole_eps : Double = 1.0e-12

///|
/// 先做量纲检查（量纲错误优先于定义域错误，诊断更准确）。
pub fn r2c_measure_require_dimless(
  m : Measure,
  fname : String,
) -> Result[Unit, String] {
  let (dm, dk, ds) = match b_unit_dim_vector(m.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err(
      "量纲错误:\{fname} 只接受无量纲数(弧度/纯数);当前量纲为 " +
      b_unit_label(m.unit),
    )
  }
  Ok(())
}

///|
/// 通用"无量纲一元函数"测量量传播：center=f(μ)，导数 deriv=f'(μ)，
/// 源的规范贡献逐项乘 deriv（同源贡献已按 key 合并后再整体缩放），
/// 结果无量纲；中心/导数/合成误差非有限一律拒绝。
pub fn r2c_m_unary_dimless(
  m : Measure,
  fname : String,
  center : Double,
  deriv : Double,
) -> Result[Measure, String] {
  let (dm, dk, ds) = match b_unit_dim_vector(m.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err(
      "量纲错误:\{fname} 只接受无量纲数(弧度/纯数);当前量纲为 " +
      b_unit_label(m.unit),
    )
  }
  if !d_finite(center) {
    return Err("数值溢出:\{fname} 的结果不是有限实数")
  }
  if !d_finite(deriv) {
    return Err(
      "定义域错误:\{fname} 在中心值处导数不是有限实数,无法传播不确定度",
    )
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in m.sources {
    let c = v * deriv
    if !d_finite(c) {
      return Err(
        "数值溢出:\{fname} 的误差传播结果不是有限实数(导数为 " +
        deriv.to_string() +
        ")",
      )
    }
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !d_finite(sigma) {
    return Err("数值溢出:\{fname} 的不确定度不是有限实数")
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: [],
    sources: src,
  })
}

///|
/// abs：保留单位与源；中心 |x|，源贡献乘 sign(x)。
/// x=0 且存在不确定度时不可导，明确报错（不悄悄丢误差）；x=0 且无不确定度时取 0。
pub fn r2c_m_abs(m : Measure) -> Result[Measure, String] {
  let x = m.center_canonical
  if x == 0.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:abs 在 0 处不可导,无法传播不确定度;请检查测量值或改用非零区间",
      )
    }
    let empty : Map[String, Double] = Map([])
    return Ok({
      center_canonical: 0.0,
      sigma_canonical: 0.0,
      unit: m.unit.copy(),
      sources: empty,
    })
  }
  let sign = if x > 0.0 { 1.0 } else { -1.0 }
  let center = if x > 0.0 { x } else { -x }
  let src : Map[String, Double] = Map([])
  for (k, v) in m.sources {
    let c = v * sign
    if !d_finite(c) {
      return Err("数值溢出:abs 的误差传播结果不是有限实数")
    }
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !d_finite(sigma) {
    return Err("数值溢出:abs 的不确定度不是有限实数")
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: m.unit.copy(),
    sources: src,
  })
}

///|
/// ln：要求正无量纲；导数 1/x；结果无量纲。
pub fn r2c_m_ln(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "ln") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x <= 0.0 {
    return Err("定义域错误:ln 的参数必须为正数")
  }
  let center = @math.ln(x)
  let deriv = 1.0 / x
  r2c_m_unary_dimless(m, "ln", center, deriv)
}

///|
/// exp：要求无量纲；导数 exp(x)；结果无量纲。
pub fn r2c_m_exp(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "exp") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let center = @math.exp(x)
  if !d_finite(center) {
    return Err("数值溢出:exp 的结果不是有限实数")
  }
  r2c_m_unary_dimless(m, "exp", center, center)
}

///|
/// tan：无量纲；cos(x) 近 0 视为极点（无定义/导数发散）明确报错。
pub fn r2c_m_tan(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "tan") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let c = trig_cos(x)
  let s = trig_sin(x)
  if d_abs(c) <= r2c_tan_pole_eps {
    return Err(
      "定义域错误:tan 在 π/2 + kπ 处无定义(或不可导),无法传播不确定度",
    )
  }
  let deriv = 1.0 / (c * c)
  r2c_m_unary_dimless(m, "tan", s / c, deriv)
}

///|
/// asin：定义域 [-1,1]；边界 ±1 处导数发散，存在不确定度时明确报错；
/// 无不确定度（精确值）时允许取边界值。
pub fn r2c_m_asin(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "asin") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x < -1.0 || x > 1.0 {
    return Err("定义域错误:asin 的参数必须在 [-1,1] 内")
  }
  let center = @math.asin(x)
  if d_abs(x) == 1.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:asin 在 ±1 边界处导数发散,无法传播不确定度;请检查测量值",
      )
    }
    let empty : Map[String, Double] = Map([])
    return Ok({
      center_canonical: center,
      sigma_canonical: 0.0,
      unit: [],
      sources: empty,
    })
  }
  let deriv = 1.0 / (1.0 - x * x).sqrt()
  r2c_m_unary_dimless(m, "asin", center, deriv)
}

///|
/// acos：定义域 [-1,1]；边界奇异性同 asin；导数 -1/sqrt(1-x^2)。
pub fn r2c_m_acos(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "acos") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x < -1.0 || x > 1.0 {
    return Err("定义域错误:acos 的参数必须在 [-1,1] 内")
  }
  let center = @math.acos(x)
  if d_abs(x) == 1.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:acos 在 ±1 边界处导数发散,无法传播不确定度;请检查测量值",
      )
    }
    let empty : Map[String, Double] = Map([])
    return Ok({
      center_canonical: center,
      sigma_canonical: 0.0,
      unit: [],
      sources: empty,
    })
  }
  let deriv = -1.0 / (1.0 - x * x).sqrt()
  r2c_m_unary_dimless(m, "acos", center, deriv)
}

///|
/// atan：全实数定义；导数 1/(1+x²)；结果无量纲弧度。
pub fn r2c_m_atan(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "atan") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let center = @math.atan(x)
  let deriv = 1.0 / (1.0 + x * x)
  r2c_m_unary_dimless(m, "atan", center, deriv)
}

///|
/// 极值并列时，两组测量量的"误差来源指纹"是否不同（用于 min/max 的明确提示）。
/// 只比较非零贡献的源键；没有不确定度的测量量视为无误差来源（两零误差项并列无需报错）。
pub fn r2c_sources_fingerprint(m : Measure) -> String {
  let keys : Array[String] = []
  for (k, v) in m.sources {
    if v != 0.0 {
      keys.push(k)
    }
  }
  keys.sort()
  keys.join("|")
}
