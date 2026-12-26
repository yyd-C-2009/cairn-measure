// B 负责:内置常量 pi 与 Value 的 JSON / 可读文本序列化。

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
/// 公式签名字符串,如 "rho[m, r]"。
fn b_formula_signature(sig : FormulaSig) -> String {
  sig.name + "[" + sig.params.join(", ") + "]"
}

///|
/// measure 的 payload(不含 kind):{value, uncertainty, unit, 可选 sources}。
/// value/uncertainty/unit 同一显示单位,不做展示修约;source 贡献也换算到显示单位。
fn b_measure_payload(m : Measure) -> Map[String, @json.Json] {
  let (center, sigma, unit) = m_display(m)
  let obj : Map[String, @json.Json] = Map([])
  obj["value"] = @json.Json::number(center)
  obj["uncertainty"] = @json.Json::number(sigma)
  obj["unit"] = @json.Json::string(unit)
  let srcs = measure_sources(m)
  if srcs.length() > 0 {
    let arr : Array[@json.Json] = []
    for i in 0..<srcs.length() {
      let so : Map[String, @json.Json] = Map([])
      so["id"] = @json.Json::string(srcs[i].0)
      so["contribution"] = @json.Json::number(srcs[i].1)
      arr.push(@json.Json::object(so))
    }
    obj["sources"] = @json.Json::array(arr)
  }
  obj
}

///|
/// CONTRACT 第 4 节 result 的 payload(不含 id / kind):
///   VInt → 十进制 Json::string;VReal → Json::number;
///   VMeasure → Object{value, uncertainty, unit, 可选 sources};
///   VSeq → Object{items: [带 kind 的对象]};VFormula → Object{signature}。
pub fn value_to_json(v : Value) -> @json.Json {
  match v {
    VInt(i) => @json.Json::string(i.to_string())
    VReal(d) => @json.Json::number(d)
    VMeasure(m) => @json.Json::object(b_measure_payload(m))
    VSeq(items) => {
      let arr : Array[@json.Json] = []
      for i in 0..<items.length() {
        arr.push(b_typed_json(items[i]))
      }
      let obj : Map[String, @json.Json] = Map([])
      obj["items"] = @json.Json::array(arr)
      @json.Json::object(obj)
    }
    VFormula(sig) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["signature"] = @json.Json::string(b_formula_signature(sig))
      @json.Json::object(obj)
    }
  }
}

///|
/// 带 kind 的完整结果对象(序列元素用):{"kind": kind, ...payload}。
fn b_typed_json(v : Value) -> @json.Json {
  match v {
    VInt(i) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("int")
      obj["value"] = @json.Json::string(i.to_string())
      @json.Json::object(obj)
    }
    VReal(d) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("real")
      obj["value"] = @json.Json::number(d)
      @json.Json::object(obj)
    }
    VMeasure(m) => {
      let obj = b_measure_payload(m)
      obj["kind"] = @json.Json::string("measure")
      @json.Json::object(obj)
    }
    VSeq(items) => {
      let arr : Array[@json.Json] = []
      for i in 0..<items.length() {
        arr.push(b_typed_json(items[i]))
      }
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("sequence")
      obj["items"] = @json.Json::array(arr)
      @json.Json::object(obj)
    }
    VFormula(sig) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("formula")
      obj["signature"] = @json.Json::string(b_formula_signature(sig))
      @json.Json::object(obj)
    }
  }
}

///|
/// 人类可读的完整精度文本:整数/实数为十进制;测量量如
/// "(2.417 ± 0.037) g/cm^3";序列如 "[1, 2]";公式为签名。
pub fn value_debug(v : Value) -> String {
  match v {
    VInt(i) => i.to_string()
    VReal(d) => d.to_string()
    VMeasure(m) => {
      let (c, s, u) = m_display(m)
      let base = "(" + c.to_string() + " ± " + s.to_string() + ")"
      if u == "" {
        base
      } else {
        base + " " + u
      }
    }
    VSeq(items) => {
      let parts : Array[String] = []
      for i in 0..<items.length() {
        parts.push(value_debug(items[i]))
      }
      "[" + parts.join(", ") + "]"
    }
    VFormula(sig) => b_formula_signature(sig)
  }
}
