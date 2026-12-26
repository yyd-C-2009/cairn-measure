// 数值层标量原语：checked Int64 运算、整数幂、标量初等函数与三角投影。
//
// 标量初等函数只有下面这一套实现（所有生产调用方统一从这里取用）：
//   - d_exp / d_ln / d_sqrt / d_asin / d_acos / d_atan 是 core @math 的薄封装
//     （精度由平台 libm / JS Math 保证）；d_abs / d_finite 为标量辅助；
//   - d_pow 是实数幂的唯一实现（整数指数快速路径 + d_exp/d_ln）；
//   - sin/cos/tan 统一为 trig_sin / trig_cos / trig_tan：在归约区间
//     [-π/4, π/4] 上由积分内积 <f,g> = ∫_{-1}^{1} f(u) g(u) du 定义的
//     Legendre 正交投影多项式逼近（不是泰勒展开）；系数由
//     scripts/derive-trig-projection.py 以 80 位精度投影/换基后舍入为 double，
//     归约用 4 段 24 位 Cody-Waite π/2 拆分。|x| ≤ ~2e9 时误差 ~1e-16
//     （1-2 ulp），更大的有限输入归约精度逐渐受限；详见 devlog/R2.1-trig.md。
// 测量量的一元函数传播（m_*）在 measure.mbt。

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

// ===========================================================================
// 标量初等函数（Double）：每项只有一份实现。
// ===========================================================================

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
/// 自然常数 e（需求：e ≈ 2.718281828459045）。
pub fn d_e() -> Double {
  2.718281828459045
}

///|
/// 实平方根；负数由调用方按定义域错误先行拒绝（此处返回 NaN）。
pub fn d_sqrt(x : Double) -> Double {
  x.sqrt()
}

///|
/// exp(x)：统一走 core @math（平台 libm / JS Math）。
pub fn d_exp(x : Double) -> Double {
  @math.exp(x)
}

///|
/// ln(x)，x > 0：统一走 core @math（平台 libm / JS Math）。
pub fn d_ln(x : Double) -> Double {
  @math.ln(x)
}

///|
/// asin(x)：统一走 core @math；定义域由调用方检查。
pub fn d_asin(x : Double) -> Double {
  @math.asin(x)
}

///|
/// acos(x)：统一走 core @math；定义域由调用方检查。
pub fn d_acos(x : Double) -> Double {
  @math.acos(x)
}

///|
/// atan(x)：统一走 core @math。
pub fn d_atan(x : Double) -> Double {
  @math.atan(x)
}

///|
/// 实数幂的唯一实现：0 的负幂按除零处理；负底数只支持整数值指数。
/// 整数指数用反复平方（误差更小）；其余走 d_exp(b·d_ln(a))。
pub fn d_pow(a : Double, b : Double) -> Result[Double, String] {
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
//   但两者都逼近 sin/cos 到 1e-16 量级。trig_wbtest.mbt 用积分数值求积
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

/// tan 的极点判定阈值：|cos(x)| 低于此值视为 π/2 + kπ 处无定义。
pub let trig_tan_pole_eps : Double = 1.0e-12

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
/// |cos(x)| ≤ trig_tan_pole_eps 判定。
pub fn trig_tan(x : Double) -> Double {
  trig_sin(x) / trig_cos(x)
}
