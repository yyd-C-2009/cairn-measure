// B 负责:单位表、量纲指纹、倍率换算与显示。
// 规范单位:长度 m、质量 kg、时间 s;单位名按大小写精确匹配。

///|
/// 已知单位名(精确大小写),按单位表顺序。
pub let b_unit_names : Array[String] = ["m", "cm", "mm", "kg", "g", "s", "ms"]

///|
/// (显示名, 到规范单位的倍率, 量纲基名)。1 cm = 0.01 m,1 g = 0.001 kg。
pub let b_unit_defs : Array[(String, Double, String)] = [
  ("m", 1.0, "m"),
  ("cm", 0.01, "m"),
  ("mm", 0.001, "m"),
  ("kg", 1.0, "kg"),
  ("g", 0.001, "kg"),
  ("s", 1.0, "s"),
  ("ms", 0.001, "s"),
]

///|
/// 查表:返回 (倍率, 量纲基名);未知单位返回 None。
pub fn b_unit_lookup(name : String) -> (Double, String)? {
  for i in 0..<b_unit_defs.length() {
    let (n, f, d) = b_unit_defs[i]
    if n == name {
      return Some((f, d))
    }
  }
  None
}

///|
pub fn is_known_unit(name : String) -> Bool {
  match b_unit_lookup(name) {
    Some(_) => true
    None => false
  }
}

///|
/// 两个字符串的 Levenshtein 编辑距离(按 Unicode 码点)。
pub fn b_levenshtein(a : String, b : String) -> Int32 {
  let ca = a.to_array()
  let cb = b.to_array()
  let n = ca.length()
  let m = cb.length()
  if n == 0 {
    return m
  }
  if m == 0 {
    return n
  }
  let mut prev : Array[Int32] = Array::make(m + 1, 0)
  for j in 0..<=m {
    prev[j] = j
  }
  for i in 1..<=n {
    let cur : Array[Int32] = Array::make(m + 1, 0)
    cur[0] = i
    for j in 1..<=m {
      let cost : Int32 = if ca[i - 1] == cb[j - 1] { 0 } else { 1 }
      let v1 = prev[j] + 1
      let v2 = cur[j - 1] + 1
      let v3 = prev[j - 1] + cost
      let mn = if v1 < v2 { v1 } else { v2 }
      cur[j] = if mn < v3 { mn } else { v3 }
    }
    prev = cur
  }
  prev[m]
}

///|
/// 最近候选:按编辑距离升序;距离相同则短名优先,再按字典序。最多 3 个。
pub fn nearest_units(name : String) -> Array[String] {
  let scored : Array[(Int32, String)] = []
  for i in 0..<b_unit_names.length() {
    let u = b_unit_names[i]
    scored.push((b_levenshtein(name, u), u))
  }
  scored.sort_by(fn(x, y) -> Int32 {
    if x.0 != y.0 {
      return x.0.compare(y.0)
    }
    if x.1.length() != y.1.length() {
      return x.1.length().compare(y.1.length())
    }
    x.1.compare(y.1)
  })
  let out : Array[String] = []
  for i in 0..<scored.length() {
    if out.length() >= 3 {
      break
    }
    out.push(scored[i].1)
  }
  out
}

///|
/// 未知单位时的提示后缀,例如 ",最近的候选:m、cm、kg"。
pub fn b_nearest_hint(name : String) -> String {
  let c = nearest_units(name)
  if c.length() == 0 {
    return ""
  }
  let mut s = ",最近的候选:"
  for i in 0..<c.length() {
    if i > 0 {
      s = s + "、"
    }
    s = s + c[i]
  }
  s
}

///|
/// base 的整数次幂;负指数取倒数。结果非有限或下溢为 0 时返回 None。
pub fn b_pow_double_checked(base : Double, exp : Int32) -> Double? {
  if exp == 0 {
    return Some(1.0)
  }
  let neg = exp < 0
  let mut k : Int64 = if neg { -exp.to_int64() } else { exp.to_int64() }
  let mut result = 1.0
  let mut b = base
  while k > 0L {
    if (k & 1L) == 1L {
      result = result * b
      if !result.is_finite() {
        return None
      }
    }
    k = k >> 1
    if k > 0L {
      b = b * b
      if !b.is_finite() {
        return None
      }
    }
  }
  if neg {
    if result == 0.0 {
      return None
    }
    result = 1.0 / result
    if !result.is_finite() {
      return None
    }
  }
  Some(result)
}

///|
/// R4.1 扩展单位:语言层允许 km/h 等常用单位,同时保持历史 numeric API
/// (is_known_unit/unit_factor/unit_dim_key/measure_make)对未知单位的既有行为,
/// 由现有数值测试锁定。
pub let b_r41_unit_defs : Array[(String, Double, String)] = [
  ("km", 1000.0, "m"),
  ("h", 3600.0, "s"),
]

///|
pub fn b_unit_lookup_ext(name : String) -> (Double, String)? {
  match b_unit_lookup(name) {
    Some(v) => Some(v)
    None => {
      for i in 0..<b_r41_unit_defs.length() {
        let (n, f, d) = b_r41_unit_defs[i]
        if n == name {
          return Some((f, d))
        }
      }
      None
    }
  }
}

///|
pub fn is_known_unit_ext(name : String) -> Bool {
  b_unit_lookup_ext(name) is Some(_)
}

///|
pub fn unit_factor_ext(atoms : Array[UnitAtom]) -> Result[Double, String] {
  let mut f = 1.0
  for i in 0..<atoms.length() {
    let a = atoms[i]
    match b_unit_lookup_ext(a.name) {
      Some((fac, _)) =>
        if a.power != 0 {
          match b_pow_double_checked(fac, a.power) {
            Some(v) => f = f * v
            None =>
              return Err(
                "单位 " +
                a.name +
                "^" +
                a.power.to_string() +
                " 的换算倍率超出范围",
              )
          }
        }
      None => return Err("未知的单位 " + a.name + b_nearest_hint(a.name))
    }
    if !f.is_finite() {
      return Err("单位换算倍率不是有限实数")
    }
  }
  if !(f > 0.0) || !f.is_finite() {
    return Err("单位换算倍率不是有限正数")
  }
  Ok(f)
}

///|
pub fn b_unit_dim_vector_ext(
  atoms : Array[UnitAtom],
) -> Result[(Int64, Int64, Int64), String] {
  let mut dm = 0L
  let mut dk = 0L
  let mut ds = 0L
  for i in 0..<atoms.length() {
    let a = atoms[i]
    match b_unit_lookup_ext(a.name) {
      Some((_, base)) => {
        let p = a.power.to_int64()
        if base == "m" {
          dm = dm + p
        } else if base == "kg" {
          dk = dk + p
        } else {
          ds = ds + p
        }
      }
      None => return Err("未知的单位 " + a.name + b_nearest_hint(a.name))
    }
  }
  Ok((dm, dk, ds))
}

///|
pub fn unit_dim_key_ext(atoms : Array[UnitAtom]) -> Result[String, String] {
  match b_unit_dim_vector_ext(atoms) {
    Err(e) => Err(e)
    Ok((dm, dk, ds)) => {
      let parts : Array[String] = []
      if dm != 0L {
        parts.push("m^" + dm.to_string())
      }
      if dk != 0L {
        parts.push("kg^" + dk.to_string())
      }
      if ds != 0L {
        parts.push("s^" + ds.to_string())
      }
      Ok(parts.join(" "))
    }
  }
}

///|
pub fn unit_factor(atoms : Array[UnitAtom]) -> Result[Double, String] {
  let mut f = 1.0
  for i in 0..<atoms.length() {
    let a = atoms[i]
    match b_unit_lookup(a.name) {
      Some((fac, _)) =>
        if a.power != 0 {
          match b_pow_double_checked(fac, a.power) {
            Some(v) => f = f * v
            None =>
              return Err(
                "单位 " +
                a.name +
                "^" +
                a.power.to_string() +
                " 的换算倍率超出范围",
              )
          }
        }
      None => return Err("未知的单位 " + a.name + b_nearest_hint(a.name))
    }
    if !f.is_finite() {
      return Err("单位换算倍率不是有限实数")
    }
  }
  if !(f > 0.0) || !f.is_finite() {
    return Err("单位换算倍率不是有限正数")
  }
  Ok(f)
}

///|
/// 量纲指数向量 (m, kg, s);同名单位(以及同量纲的不同单位)的指数相加。
pub fn b_unit_dim_vector(
  atoms : Array[UnitAtom],
) -> Result[(Int64, Int64, Int64), String] {
  let mut dm = 0L
  let mut dk = 0L
  let mut ds = 0L
  for i in 0..<atoms.length() {
    let a = atoms[i]
    match b_unit_lookup(a.name) {
      Some((_, base)) => {
        let p = a.power.to_int64()
        if base == "m" {
          dm = dm + p
        } else if base == "kg" {
          dk = dk + p
        } else {
          ds = ds + p
        }
      }
      None => return Err("未知的单位 " + a.name + b_nearest_hint(a.name))
    }
  }
  Ok((dm, dk, ds))
}

///|
/// 量纲指纹,固定按 m、kg、s 顺序,省略零指数,如 "m^1 s^-2"。
/// 同名原子合并;不同名但同量纲的原子(如 cm 与 m)也合并到同一基名。
pub fn unit_dim_key(atoms : Array[UnitAtom]) -> Result[String, String] {
  match b_unit_dim_vector(atoms) {
    Err(e) => Err(e)
    Ok((dm, dk, ds)) => {
      let parts : Array[String] = []
      if dm != 0L {
        parts.push("m^" + dm.to_string())
      }
      if dk != 0L {
        parts.push("kg^" + dk.to_string())
      }
      if ds != 0L {
        parts.push("s^" + ds.to_string())
      }
      Ok(parts.join(" "))
    }
  }
}

///|
/// 显示单位:同名原子幂合并、零幂去掉、幂 1 省略;
/// 负幂写成分母(如 "g/cm^3"、"m/s^2"、"1/s")。量纲为空时返回 ""。
pub fn unit_display(atoms : Array[UnitAtom]) -> String {
  let names : Array[String] = []
  let powers : Array[Int64] = []
  for i in 0..<atoms.length() {
    let a = atoms[i]
    let mut idx = -1
    for j in 0..<names.length() {
      if names[j] == a.name {
        idx = j
        break
      }
    }
    if idx >= 0 {
      powers[idx] = powers[idx] + a.power.to_int64()
    } else {
      names.push(a.name)
      powers.push(a.power.to_int64())
    }
  }
  let pos : Array[String] = []
  let neg : Array[String] = []
  for i in 0..<names.length() {
    let p = powers[i]
    if p > 0L {
      pos.push(if p == 1L { names[i] } else { names[i] + "^" + p.to_string() })
    } else if p < 0L {
      let q = -p
      neg.push(if q == 1L { names[i] } else { names[i] + "^" + q.to_string() })
    }
  }
  if pos.length() == 0 && neg.length() == 0 {
    return ""
  }
  let mut s = if pos.length() == 0 { "1" } else { pos.join("*") }
  for i in 0..<neg.length() {
    s = s + "/" + neg[i]
  }
  s
}
