// B 负责:单位表、量纲、倍率。stub 保证编译。

///|
pub fn is_known_unit(name : String) -> Bool {
  let _ = name
  false
}

///|
pub fn nearest_units(name : String) -> Array[String] {
  let _ = name
  []
}

///|
pub fn unit_factor(atoms : Array[UnitAtom]) -> Result[Double, String] {
  let _ = atoms
  Err("单位倍率尚未实现(B)")
}

///|
pub fn unit_dim_key(atoms : Array[UnitAtom]) -> Result[String, String] {
  let _ = atoms
  Err("量纲指纹尚未实现(B)")
}

///|
pub fn unit_display(atoms : Array[UnitAtom]) -> String {
  let _ = atoms
  ""
}
