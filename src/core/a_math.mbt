// A 的私有数值辅助:.checked Int64 运算、整数幂、双精度幂/sin/cos。
// 说明:为避免改动共享的 moon.pkg 引入 @math 依赖,这里自带泰勒级数实现
// (常规范围内误差 < 1.0e-15;超大参数的三角函数归约精度有限,已在 devlog 注明)。

///|
fn i64_add_ovf(a : Int64, b : Int64) -> Bool {
  let mx = 9223372036854775807L
  let mn = -9223372036854775808L
  (b > 0L && a > mx - b) || (b < 0L && a < mn - b)
}

///|
fn i64_sub_ovf(a : Int64, b : Int64) -> Bool {
  let mx = 9223372036854775807L
  let mn = -9223372036854775808L
  (b < 0L && a > mx + b) || (b > 0L && a < mn + b)
}

///|
fn i64_mul_ovf(a : Int64, b : Int64) -> Bool {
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
fn i64_pow(base : Int64, n : Int64) -> Result[Int64, String] {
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
fn d_finite(d : Double) -> Bool {
  d.is_finite() && !d.is_nan()
}

///|
fn d_abs(d : Double) -> Double {
  if d < 0.0 {
    -d
  } else {
    d
  }
}

///|
fn d_exp(x : Double) -> Double {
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
fn d_ln(x : Double) -> Double {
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
fn d_pow(a : Double, b : Double) -> Result[Double, String] {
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

///|
fn trig_sin(x : Double) -> Double {
  // 归约到 [-π, π] 后泰勒展开
  let pi = 3.141592653589793
  let two_pi = 6.283185307179586
  let mut r = x
  if d_abs(r) > two_pi {
    let k = (r / two_pi).to_int64()
    r = r - k.to_double() * two_pi
  }
  if r > pi {
    r = r - two_pi
  } else if r < -pi {
    r = r + two_pi
  }
  let r2 = r * r
  let mut term = r
  let mut s = 0.0
  let mut n = 1
  while n <= 40 {
    s += term
    term = -term * r2 / ((n + 1).to_double() * (n + 2).to_double())
    if d_abs(term) < 1.0e-18 && n > 5 {
      break
    }
    n += 2
  }
  s
}

///|
fn trig_cos(x : Double) -> Double {
  let pi = 3.141592653589793
  let two_pi = 6.283185307179586
  let mut r = x
  if d_abs(r) > two_pi {
    let k = (r / two_pi).to_int64()
    r = r - k.to_double() * two_pi
  }
  if r > pi {
    r = r - two_pi
  } else if r < -pi {
    r = r + two_pi
  }
  let r2 = r * r
  let mut term = 1.0
  let mut s = 0.0
  let mut n = 0
  while n <= 40 {
    s += term
    term = -term * r2 / ((n + 1).to_double() * (n + 2).to_double())
    if d_abs(term) < 1.0e-18 && n > 5 {
      break
    }
    n += 2
  }
  s
}

// ===========================================================================
// R2-C 扩展：双精度初等函数（用 core 的 @math 实现，精度由平台 libm/JS Math 保证）
// 与测量量的一阶误差传播（沿用 m_* 的 sources 结构）。
// 旧的 d_exp/d_ln/trig_sin/trig_cos 保持不动，保证旧数值行为不回归。
// ===========================================================================

///|
/// 自然常数 e（需求：e ≈ 2.718281828459045）。
fn d_e() -> Double {
  2.718281828459045
}

///|
fn d_tan(x : Double) -> Double {
  @math.tan(x)
}

///|
fn d_asin(x : Double) -> Double {
  @math.asin(x)
}

///|
fn d_acos(x : Double) -> Double {
  @math.acos(x)
}

///|
fn d_atan(x : Double) -> Double {
  @math.atan(x)
}

///|
/// tan 的极点判定阈值：|cos(x)| 低于此值视为 π/2 + kπ 处无定义。
let r2c_tan_pole_eps : Double = 1.0e-12

///|
/// 先做量纲检查（量纲错误优先于定义域错误，诊断更准确）。
fn r2c_measure_require_dimless(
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
fn r2c_m_unary_dimless(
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
fn r2c_m_abs(m : Measure) -> Result[Measure, String] {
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
fn r2c_m_ln(m : Measure) -> Result[Measure, String] {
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
fn r2c_m_exp(m : Measure) -> Result[Measure, String] {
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
fn r2c_m_tan(m : Measure) -> Result[Measure, String] {
  match r2c_measure_require_dimless(m, "tan") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let c = @math.cos(x)
  let s = @math.sin(x)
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
fn r2c_m_asin(m : Measure) -> Result[Measure, String] {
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
fn r2c_m_acos(m : Measure) -> Result[Measure, String] {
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
fn r2c_m_atan(m : Measure) -> Result[Measure, String] {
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
fn r2c_sources_fingerprint(m : Measure) -> String {
  let keys : Array[String] = []
  for (k, v) in m.sources {
    if v != 0.0 {
      keys.push(k)
    }
  }
  keys.sort()
  keys.join("|")
}
