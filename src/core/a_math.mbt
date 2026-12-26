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
