// B 负责:测量量算术与不确定度一阶传播。stub 保证编译。

///|
pub fn measure_make(
  center : Double,
  sigma : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Result[Measure, String] {
  let _ = (center, sigma, atoms, source)
  Err("测量量尚未实现(B)")
}

///|
pub fn measure_make_plain(
  center : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Result[Measure, String] {
  let _ = (center, atoms, source)
  Err("测量量尚未实现(B)")
}

///|
pub fn m_display(m : Measure) -> (Double, Double, String) {
  let _ = m
  (0.0, 0.0, "")
}

///|
pub fn measure_sources(m : Measure) -> Array[(String, Double)] {
  let _ = m
  []
}

///|
pub fn m_add(a : Measure, b : Measure) -> Result[Measure, String] {
  let _ = (a, b)
  Err("尚未实现(B)")
}

///|
pub fn m_sub(a : Measure, b : Measure) -> Result[Measure, String] {
  let _ = (a, b)
  Err("尚未实现(B)")
}

///|
pub fn m_neg(a : Measure) -> Measure {
  a
}

///|
pub fn m_mul(a : Measure, b : Measure) -> Measure {
  a
}

///|
pub fn m_div(a : Measure, b : Measure) -> Result[Measure, String] {
  let _ = (a, b)
  Err("尚未实现(B)")
}

///|
pub fn m_pow_int(a : Measure, n : Int32) -> Result[Measure, String] {
  let _ = (a, n)
  Err("尚未实现(B)")
}

///|
pub fn m_sqrt(a : Measure) -> Result[Measure, String] {
  let _ = a
  Err("尚未实现(B)")
}

///|
pub fn m_sin(a : Measure) -> Result[Measure, String] {
  let _ = a
  Err("尚未实现(B)")
}

///|
pub fn m_cos(a : Measure) -> Result[Measure, String] {
  let _ = a
  Err("尚未实现(B)")
}

///|
pub fn m_convert(
  m : Measure,
  target : Array[UnitAtom],
) -> Result[Measure, String] {
  let _ = (m, target)
  Err("尚未实现(B)")
}
