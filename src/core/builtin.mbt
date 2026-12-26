// B 负责:内置函数与值序列化。stub 保证编译。

///|
pub fn pi_value() -> Double {
  3.141592653589793
}

///|
pub fn value_kind(v : Value) -> String {
  match v {
    VInt(_) => "int"
    VReal(_) => "real"
    VMeasure(_) => "measure"
    VSeq(_) => "sequence"
    VFormula(_) => "formula"
  }
}

///|
pub fn value_to_json(v : Value) -> @json.Json {
  let _ = v
  @json.Json::null()
}

///|
pub fn value_debug(v : Value) -> String {
  let _ = v
  ""
}
