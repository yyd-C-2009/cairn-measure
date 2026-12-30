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
    VBool(_) => "bool"
    VMissing => "missing"
    VArray(_) => "sequence"
    VIter(_) => "iterator"
    VTable(_) => "table"
    VChart(_) => "scatter"
    VSolution(_) => "solution"
    VVar(_) => "declaration"
    VRef(_) => "ref"
    VDict(_) => "dict"
    VString(_) => "string"
    VCallable(_) => "formula"
  }
}

///|
fn b_display_json(state : DisplayState, reason : String) -> @json.Json {
  let o : Map[String, @json.Json] = Map([])
  o["state"] = @json.Json::string(display_state_key(state))
  if reason != "" {
    o["reason"] = @json.Json::string(reason)
  }
  @json.Json::object(o)
}

///|
/// 公式签名字符串,如 "rho[m, r]"。
fn b_formula_signature(sig : FormulaSig) -> String {
  sig.name + "[" + sig.params.join(", ") + "]"
}

///|
fn b_callable_signature(id : CallableId) -> String {
  id.name + "[" + id.params.join(", ") + "]"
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
  match m.unc_state {
    UncExact | UncTracked => ()
    s => {
      obj["uncState"] = @json.Json::string(b_unc_state_label(s))
      if m.unc_reason != "" {
        obj["uncReason"] = @json.Json::string(m.unc_reason)
      }
    }
  }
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
/// R2.1 连续曲线图层 -> JSON(供 VChart.curves;采样点已在轴显示单位)。
fn b_curve_json(c : CurveData) -> @json.Json {
  let obj : Map[String, @json.Json] = Map([])
  obj["id"] = @json.Json::string(c.id)
  obj["name"] = @json.Json::string(c.name)
  obj["expr"] = @json.Json::string(c.expr)
  obj["color"] = @json.Json::string(c.color)
  obj["style"] = @json.Json::string(c.style)
  obj["hidden"] = @json.Json::boolean(c.hidden)
  obj["state"] = @json.Json::string(c.state)
  obj["reason"] = @json.Json::string(c.reason)
  obj["param"] = @json.Json::string(c.param)
  match c.domain_lo {
    Some(v) => obj["domainLo"] = @json.Json::number(v)
    None => obj["domainLo"] = @json.Json::null()
  }
  match c.domain_hi {
    Some(v) => obj["domainHi"] = @json.Json::number(v)
    None => obj["domainHi"] = @json.Json::null()
  }
  obj["domainUnit"] = @json.Json::string(c.domain_unit)
  obj["unit"] = @json.Json::string(c.unit)
  let segs : Array[@json.Json] = []
  for seg in c.segments {
    let pts : Array[@json.Json] = []
    for p in seg.points {
      let po : Map[String, @json.Json] = Map([])
      po["x"] = @json.Json::number(p.x)
      po["y"] = @json.Json::number(p.y)
      pts.push(@json.Json::object(po))
    }
    let so : Map[String, @json.Json] = Map([])
    so["points"] = @json.Json::array(pts)
    segs.push(@json.Json::object(so))
  }
  obj["segments"] = @json.Json::array(segs)
  obj["sampleCount"] = @json.Json::number(c.sample_count.to_double())
  let brk : Array[@json.Json] = []
  for b in c.breaks {
    brk.push(@json.Json::string(b))
  }
  obj["breaks"] = @json.Json::array(brk)
  obj["legend"] = @json.Json::string(c.legend)
  @json.Json::object(obj)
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
    VBool(b) => @json.Json::boolean(b)
    VCallable(id) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["signature"] = @json.Json::string(b_callable_signature(id))
      @json.Json::object(obj)
    }
    VString(s) => @json.Json::string(s)
    VDict(d) => @json.Json::object(b_dict_payload(d))
    VMissing => {
      let obj : Map[String, @json.Json] = Map([])
      obj["state"] = @json.Json::string("missing")
      @json.Json::object(obj)
    }
    VArray(a) => {
      let obj : Map[String, @json.Json] = Map([])
      let arr : Array[@json.Json] = []
      for item in a.data {
        arr.push(b_typed_json(item))
      }
      obj["items"] = @json.Json::array(arr)
      obj["length"] = @json.Json::number(a.data.length().to_double())
      let sh : Array[@json.Json] = []
      for d in a.shape {
        sh.push(@json.Json::number(d.to_double()))
      }
      obj["shape"] = @json.Json::array(sh)
      let keys : Array[@json.Json] = []
      for k in a.row_keys {
        keys.push(@json.Json::string(k))
      }
      obj["rowKeys"] = @json.Json::array(keys)
      obj["cleared"] = @json.Json::boolean(a.cleared)
      @json.Json::object(obj)
    }
    VIter(it) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["variable"] = @json.Json::string(it.name)
      obj["source"] = @json.Json::string(it.source)
      let items : Array[@json.Json] = []
      for item in it.items {
        let io : Map[String, @json.Json] = Map([])
        io["key"] = @json.Json::string(item.key)
        io["position"] = @json.Json::number(item.position.to_double())
        io["value"] = b_typed_json(item.value)
        items.push(@json.Json::object(io))
      }
      obj["items"] = @json.Json::array(items)
      @json.Json::object(obj)
    }
    VTable(t) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["domain"] = @json.Json::string(t.domain_name)
      obj["title"] = @json.Json::string(t.title)
      obj["source"] = @json.Json::string(t.source)
      let cols : Array[@json.Json] = []
      for col in t.columns {
        let co : Map[String, @json.Json] = Map([])
        co["key"] = @json.Json::string(col.key)
        co["name"] = @json.Json::string(col.name)
        co["source"] = @json.Json::string(col.source)
        co["constraint"] = @json.Json::string(col.constraint)
        co["unit"] = @json.Json::string(col.unit)
        co["hidden"] = @json.Json::boolean(col.hidden)
        co["title"] = @json.Json::string(col.title)
        co["format"] = @json.Json::string(col.format)
        co["align"] = @json.Json::string(col.align)
        let cells : Array[@json.Json] = []
        for cell in col.cells {
          let co2 : Map[String, @json.Json] = Map([])
          let state = if col.hidden { DSHidden } else { cell.state }
          co2["state"] = @json.Json::string(display_state_key(state))
          if cell.reason != "" {
            co2["reason"] = @json.Json::string(cell.reason)
          }
          match cell.value {
            Some(v) => co2["value"] = b_typed_json(v)
            None => ()
          }
          cells.push(@json.Json::object(co2))
        }
        co["cells"] = @json.Json::array(cells)
        cols.push(@json.Json::object(co))
      }
      obj["columns"] = @json.Json::array(cols)
      let keys : Array[@json.Json] = []
      for k in t.row_keys {
        keys.push(@json.Json::string(k))
      }
      obj["rowKeys"] = @json.Json::array(keys)
      obj["rowCount"] = @json.Json::number(t.row_keys.length().to_double())
      @json.Json::object(obj)
    }
    VChart(c) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["mode"] = @json.Json::string(c.mode)
      obj["title"] = @json.Json::string(c.title)
      obj["xLabel"] = @json.Json::string(c.x_label)
      obj["yLabel"] = @json.Json::string(c.y_label)
      obj["skippedCount"] = @json.Json::number(c.skipped_count.to_double())
      obj["skippedReason"] = @json.Json::string(c.skipped_reason)
      obj["xUnit"] = @json.Json::string(c.x_unit)
      obj["yUnit"] = @json.Json::string(c.y_unit)
      obj["xExpr"] = @json.Json::string(c.x_expr)
      obj["yExpr"] = @json.Json::string(c.y_expr)
      obj["selection"] = @json.Json::string(c.selection)
      obj["source"] = @json.Json::string(c.source)
      let sk : Array[@json.Json] = []
      for s in c.skipped {
        sk.push(@json.Json::string(s))
      }
      obj["skipped"] = @json.Json::array(sk)
      match c.x_min {
        Some(v) => obj["xMin"] = @json.Json::number(v)
        None => obj["xMin"] = @json.Json::null()
      }
      match c.x_max {
        Some(v) => obj["xMax"] = @json.Json::number(v)
        None => obj["xMax"] = @json.Json::null()
      }
      match c.y_min {
        Some(v) => obj["yMin"] = @json.Json::number(v)
        None => obj["yMin"] = @json.Json::null()
      }
      match c.y_max {
        Some(v) => obj["yMax"] = @json.Json::number(v)
        None => obj["yMax"] = @json.Json::null()
      }
      // ---- R2.1 追加图表模型字段(不删改旧字段) ----
      obj["chartKind"] = @json.Json::string(c.chart_kind)
      obj["xParam"] = @json.Json::string(c.x_param)
      match c.domain_lo {
        Some(v) => obj["domainLo"] = @json.Json::number(v)
        None => obj["domainLo"] = @json.Json::null()
      }
      match c.domain_hi {
        Some(v) => obj["domainHi"] = @json.Json::number(v)
        None => obj["domainHi"] = @json.Json::null()
      }
      obj["domainUnit"] = @json.Json::string(c.domain_unit)
      obj["domainText"] = @json.Json::string(c.domain_text)
      obj["canCurve"] = @json.Json::boolean(c.can_curve)
      obj["curveReason"] = @json.Json::string(c.curve_reason)
      let curves : Array[@json.Json] = []
      for cu in c.curves {
        curves.push(b_curve_json(cu))
      }
      obj["curves"] = @json.Json::array(curves)
      match c.auto_x_min {
        Some(v) => obj["autoXMin"] = @json.Json::number(v)
        None => obj["autoXMin"] = @json.Json::null()
      }
      match c.auto_x_max {
        Some(v) => obj["autoXMax"] = @json.Json::number(v)
        None => obj["autoXMax"] = @json.Json::null()
      }
      match c.auto_y_min {
        Some(v) => obj["autoYMin"] = @json.Json::number(v)
        None => obj["autoYMin"] = @json.Json::null()
      }
      match c.auto_y_max {
        Some(v) => obj["autoYMax"] = @json.Json::number(v)
        None => obj["autoYMax"] = @json.Json::null()
      }
      match c.sampled_window_lo {
        Some(v) => obj["sampledWindowLo"] = @json.Json::number(v)
        None => obj["sampledWindowLo"] = @json.Json::null()
      }
      match c.sampled_window_hi {
        Some(v) => obj["sampledWindowHi"] = @json.Json::number(v)
        None => obj["sampledWindowHi"] = @json.Json::null()
      }
      match c.fitnl {
        Some(fi) => obj["fitnl"] = b_fitnl_json(fi)
        None => obj["fitnl"] = @json.Json::null()
      }
      match c.spectrum {
        Some(si) => obj["spectrum"] = b_spectrum_json(si)
        None => obj["spectrum"] = @json.Json::null()
      }
      match c.fit {
        Some(fi) => {
          let fo : Map[String, @json.Json] = Map([])
          fo["degree"] = @json.Json::number(fi.degree.to_double())
          let coefs : Array[@json.Json] = []
          for x in fi.coefficients {
            coefs.push(@json.Json::number(x))
          }
          fo["coefficients"] = @json.Json::array(coefs)
          let units : Array[@json.Json] = []
          for u in fi.coefficient_units {
            units.push(@json.Json::string(u))
          }
          fo["coefficientUnits"] = @json.Json::array(units)
          fo["effectivePoints"] = @json.Json::number(fi.effective_points.to_double())
          fo["skippedPoints"] = @json.Json::number(fi.skipped_points.to_double())
          fo["residualSumSquares"] = @json.Json::number(fi.residual_sum_squares)
          fo["intervalLo"] = @json.Json::number(fi.interval_lo)
          fo["intervalHi"] = @json.Json::number(fi.interval_hi)
          fo["xUnit"] = @json.Json::string(fi.x_unit)
          fo["yUnit"] = @json.Json::string(fi.y_unit)
          obj["fit"] = @json.Json::object(fo)
        }
        None => obj["fit"] = @json.Json::null()
      }
      let pts : Array[@json.Json] = []
      for pt in c.points {
        let po : Map[String, @json.Json] = Map([])
        po["key"] = @json.Json::string(pt.key)
        po["x"] = b_typed_json(pt.x)
        po["y"] = b_typed_json(pt.y)
        po["source"] = @json.Json::string(pt.source)
        pts.push(@json.Json::object(po))
      }
      obj["points"] = @json.Json::array(pts)
      @json.Json::object(obj)
    }
    VSolution(sol) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["status"] = @json.Json::string(sol.kind)
      obj["message"] = @json.Json::string(sol.message)
      obj["iterations"] = @json.Json::number(sol.iterations.to_double())
      match sol.residual {
        Some(r) => obj["residual"] = @json.Json::number(r)
        None => ()
      }
      let frees : Array[@json.Json] = []
      for f in sol.free_vars {
        frees.push(@json.Json::string(f))
      }
      obj["freeVars"] = @json.Json::array(frees)
      let vars : Array[@json.Json] = []
      for item in sol.vars {
        let vo : Map[String, @json.Json] = Map([])
        vo["name"] = @json.Json::string(item.name)
        vo["state"] = @json.Json::string(item.state)
        vo["value"] = b_typed_json(item.value)
        vars.push(@json.Json::object(vo))
      }
      obj["vars"] = @json.Json::array(vars)
      @json.Json::object(obj)
    }
    VVar(info) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["name"] = @json.Json::string(info.name)
      obj["unit"] = @json.Json::string(info.unit_text)
      obj["assigned"] = @json.Json::boolean(false)
      obj["state"] = @json.Json::string("unassigned")
      @json.Json::object(obj)
    }
    VRef(h) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["name"] = @json.Json::string(h.name)
      obj["targetCell"] = @json.Json::string(h.target_cell)
      obj["targetKind"] = @json.Json::string(h.target_kind)
      obj["layerId"] = @json.Json::string(h.layer_id)
      obj["resolved"] = @json.Json::boolean(h.resolved)
      @json.Json::object(obj)
    }
  }
}

///|
fn b_with_kind(v : Value, kind : String) -> @json.Json {
  match value_to_json(v) {
    @json.Json::Object(m) => {
      let out : Map[String, @json.Json] = Map([])
      for k, x in m {
        out[k] = x
      }
      out["kind"] = @json.Json::string(kind)
      @json.Json::object(out)
    }
    _ => @json.Json::object(Map([]))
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
    VBool(b) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("bool")
      obj["value"] = @json.Json::boolean(b)
      @json.Json::object(obj)
    }
    VCallable(id) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("formula")
      obj["signature"] = @json.Json::string(b_callable_signature(id))
      @json.Json::object(obj)
    }
    VString(s) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("string")
      obj["value"] = @json.Json::string(s)
      @json.Json::object(obj)
    }
    VDict(d) => {
      let obj = b_dict_payload(d)
      obj["kind"] = @json.Json::string("dict")
      @json.Json::object(obj)
    }
    VMissing => b_with_kind(VMissing, "missing")
    VArray(a) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("sequence")
      let arr : Array[@json.Json] = []
      for item in a.data {
        arr.push(b_typed_json(item))
      }
      obj["items"] = @json.Json::array(arr)
      obj["length"] = @json.Json::number(a.data.length().to_double())
      let sh : Array[@json.Json] = []
      for d in a.shape {
        sh.push(@json.Json::number(d.to_double()))
      }
      obj["shape"] = @json.Json::array(sh)
      obj["cleared"] = @json.Json::boolean(a.cleared)
      @json.Json::object(obj)
    }
    VIter(it) => {
      let obj : Map[String, @json.Json] = Map([])
      obj["kind"] = @json.Json::string("iterator")
      obj["variable"] = @json.Json::string(it.name)
      obj["source"] = @json.Json::string(it.source)
      @json.Json::object(obj)
    }
    VTable(_) => b_with_kind(v, "table")
    VChart(_) => b_with_kind(v, "scatter")
    VSolution(_) => b_with_kind(v, "solution")
    VVar(_) => b_with_kind(v, "declaration")
    VRef(_) => b_with_kind(v, "ref")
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
    VBool(b) => if b { "true" } else { "false" }
    VMissing => "_"
    VArray(a) => {
      let parts : Array[String] = []
      for item in a.data {
        parts.push(value_debug(item))
      }
      "{" + parts.join(", ") + "}"
    }
    VIter(it) => it.name + " in " + it.source
    VTable(t) => "<table " + t.row_keys.length().to_string() + "×" +
      t.columns.length().to_string() + ">"
    VChart(c) => "<scatter " + c.points.length().to_string() + " points>"
    VSolution(sol) => "<solution " + sol.kind + ">"
    VVar(info) => {
      let unit_part = if info.unit_text == "" {
        ""
      } else {
        " @" + info.unit_text
      }
      "var " + info.name + unit_part
    }
    VRef(h) => "ref[\"" + h.name + "\"]"
  VString(s) => "\"" + s + "\""
    VCallable(id) => b_callable_signature(id)
  VDict(d) => {
    let parts : Array[String] = []
    for e in d.entries {
      parts.push("\"" + e.0 + "\": " + value_debug(e.1))
    }
    "{" + parts.join(", ") + "}"
  }
  }
}

///|
fn b_fitnl_doubles(a : Array[Double]) -> @json.Json {
  let arr : Array[@json.Json] = []
  for x in a {
    arr.push(@json.Json::number(x))
  }
  @json.Json::array(arr)
}

///|
fn b_fitnl_doubles_opt(a : Array[Double]?) -> @json.Json {
  match a {
    Some(v) => b_fitnl_doubles(v)
    None => @json.Json::null()
  }
}

///|
fn b_fitnl_num_opt(d : Double?) -> @json.Json {
  match d {
    Some(v) => @json.Json::number(v)
    None => @json.Json::null()
  }
}

///|
fn b_fitnl_json(fi : FitNlInfo) -> @json.Json {
  let obj : Map[String, @json.Json] = Map([])
  obj["modelName"] = @json.Json::string(fi.model_name)
  obj["modelFormula"] = @json.Json::string(fi.model_formula)
  obj["xParam"] = @json.Json::string(fi.x_param)
  obj["errorModel"] = @json.Json::string(fi.error_model)
  obj["weightMode"] = @json.Json::string(fi.weight_mode)
  obj["effectivePoints"] = @json.Json::number(
    fi.effective_points.to_double(),
  )
  obj["skippedPoints"] = @json.Json::number(fi.skipped_points.to_double())
  let skipped : Array[@json.Json] = []
  for s in fi.skipped {
    skipped.push(@json.Json::string(s))
  }
  obj["skipped"] = @json.Json::array(skipped)
  obj["groupCount"] = @json.Json::number(fi.group_count.to_double())
  let params : Array[@json.Json] = []
  for p in fi.params {
    let po : Map[String, @json.Json] = Map([])
    po["name"] = @json.Json::string(p.name)
    po["base"] = @json.Json::string(p.base)
    po["group"] = @json.Json::number(p.group.to_double())
    po["shared"] = @json.Json::boolean(p.shared)
    po["fixed"] = @json.Json::boolean(p.fixed)
    po["value"] = @json.Json::number(p.value)
    po["unit"] = @json.Json::string(p.unit)
    po["lower"] = b_fitnl_num_opt(p.lower)
    po["upper"] = b_fitnl_num_opt(p.upper)
    po["atBound"] = @json.Json::string(p.at_bound)
    po["se"] = b_fitnl_num_opt(p.se)
    params.push(@json.Json::object(po))
  }
  obj["params"] = @json.Json::array(params)
  obj["predicted"] = b_fitnl_doubles(fi.predicted)
  obj["residuals"] = b_fitnl_doubles(fi.residuals)
  obj["weightedResiduals"] = b_fitnl_doubles(fi.weighted_residuals)
  obj["xValues"] = b_fitnl_doubles(fi.x_values)
  obj["yValues"] = b_fitnl_doubles(fi.y_values)
  obj["xCorrected"] = b_fitnl_doubles_opt(fi.x_corrected)
  obj["residualX"] = b_fitnl_doubles(fi.residual_x)
  obj["residualY"] = b_fitnl_doubles(fi.residual_y)
  obj["dof"] = @json.Json::number(fi.dof.to_double())
  obj["chiSquare"] = @json.Json::number(fi.chi_square)
  obj["reducedChiSquare"] = b_fitnl_num_opt(fi.reduced_chi_square)
  obj["rss"] = @json.Json::number(fi.rss)
  match fi.covariance {
    Some(cov) => {
      let rows : Array[@json.Json] = []
      for row in cov {
        rows.push(b_fitnl_doubles(row))
      }
      obj["covariance"] = @json.Json::array(rows)
    }
    None => obj["covariance"] = @json.Json::null()
  }
  obj["covarianceNote"] = @json.Json::string(fi.covariance_note)
  obj["rank"] = @json.Json::number(fi.rank.to_double())
  obj["status"] = @json.Json::string(fi.status)
  obj["message"] = @json.Json::string(fi.message)
  obj["iterations"] = @json.Json::number(fi.iterations.to_double())
  obj["intervalLo"] = @json.Json::number(fi.interval_lo)
  obj["intervalHi"] = @json.Json::number(fi.interval_hi)
  obj["xUnit"] = @json.Json::string(fi.x_unit)
  obj["yUnit"] = @json.Json::string(fi.y_unit)
  @json.Json::object(obj)
}

///|
fn b_spectrum_json(si : SpectrumFitInfo) -> @json.Json {
  let obj : Map[String, @json.Json] = Map([])
  obj["model"] = @json.Json::string(si.model)
  obj["baseline"] = @json.Json::string(si.baseline)
  obj["weightMode"] = @json.Json::string(si.weight_mode)
  obj["effectivePoints"] = @json.Json::number(si.effective_points.to_double())
  obj["skippedPoints"] = @json.Json::number(si.skipped_points.to_double())
  let skipped : Array[@json.Json] = []
  for s in si.skipped {
    skipped.push(@json.Json::string(s))
  }
  obj["skipped"] = @json.Json::array(skipped)
  obj["dof"] = @json.Json::number(si.dof.to_double())
  obj["chiSquare"] = @json.Json::number(si.chi_square)
  obj["reducedChiSquare"] = b_fitnl_num_opt(si.reduced_chi_square)
  obj["rss"] = @json.Json::number(si.rss)
  obj["status"] = @json.Json::string(si.status)
  obj["message"] = @json.Json::string(si.message)
  obj["iterations"] = @json.Json::number(si.iterations.to_double())
  obj["rank"] = @json.Json::number(si.rank.to_double())
  match si.covariance {
    Some(cov) => {
      let rows : Array[@json.Json] = []
      for row in cov {
        rows.push(b_fitnl_doubles(row))
      }
      obj["covariance"] = @json.Json::array(rows)
    }
    None => obj["covariance"] = @json.Json::null()
  }
  obj["covarianceNote"] = @json.Json::string(si.covariance_note)
  obj["baselineB0"] = b_fitnl_num_opt(si.baseline_b0)
  obj["baselineB1"] = b_fitnl_num_opt(si.baseline_b1)
  obj["baselineB0Se"] = b_fitnl_num_opt(si.baseline_b0_se)
  obj["baselineB1Se"] = b_fitnl_num_opt(si.baseline_b1_se)
  obj["baselineValues"] = b_fitnl_doubles(si.baseline_values)
  let peaks : Array[@json.Json] = []
  for p in si.peaks {
    let po : Map[String, @json.Json] = Map([])
    po["index"] = @json.Json::number(p.index.to_double())
    po["center"] = @json.Json::number(p.center)
    po["height"] = @json.Json::number(p.height)
    po["sigma"] = b_fitnl_num_opt(p.sigma)
    po["gamma"] = b_fitnl_num_opt(p.gamma)
    po["fwhm"] = @json.Json::number(p.fwhm)
    po["area"] = @json.Json::number(p.area)
    po["centerSe"] = b_fitnl_num_opt(p.center_se)
    po["heightSe"] = b_fitnl_num_opt(p.height_se)
    po["sigmaSe"] = b_fitnl_num_opt(p.sigma_se)
    po["gammaSe"] = b_fitnl_num_opt(p.gamma_se)
    peaks.push(@json.Json::object(po))
  }
  obj["peaks"] = @json.Json::array(peaks)
  obj["predicted"] = b_fitnl_doubles(si.predicted)
  obj["residuals"] = b_fitnl_doubles(si.residuals)
  obj["xValues"] = b_fitnl_doubles(si.x_values)
  obj["yValues"] = b_fitnl_doubles(si.y_values)
  obj["residualX"] = b_fitnl_doubles(si.residual_x)
  obj["residualY"] = b_fitnl_doubles(si.residual_y)
  obj["xUnit"] = @json.Json::string(si.x_unit)
  obj["yUnit"] = @json.Json::string(si.y_unit)
  obj["areaUnit"] = @json.Json::string(si.area_unit)
  obj["intervalLo"] = @json.Json::number(si.interval_lo)
  obj["intervalHi"] = @json.Json::number(si.interval_hi)
  obj["functionEvaluations"] = @json.Json::number(si.function_evals.to_double())
  obj["optimizerConverged"] = @json.Json::boolean(si.optimizer_converged)
  @json.Json::object(obj)
}
///|
/// R4.0 Dict payload(不含 kind):{entries:[{key, value}], length}。
/// 遍历顺序为构造顺序;值用 b_typed_json 保留完整数据对象语义。
fn b_dict_payload(d : DictData) -> Map[String, @json.Json] {
  let obj : Map[String, @json.Json] = Map([])
  let entries : Array[@json.Json] = []
  for e in d.entries {
    let eo : Map[String, @json.Json] = Map([])
    eo["key"] = @json.Json::string(e.0)
    eo["value"] = b_typed_json(e.1)
    entries.push(@json.Json::object(eo))
  }
  obj["entries"] = @json.Json::array(entries)
  obj["length"] = @json.Json::number(d.entries.length().to_double())
  obj
}
