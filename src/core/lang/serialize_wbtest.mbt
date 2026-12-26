// 数值测量量与 Value 的序列化/调试格式测试。
// 这些用例原先在 numeric 的 tests_num.mbt 中,因 value_to_json/value_debug/value_kind
// 属于 lang 包而迁到这里;measure 计算由 @numeric 提供。

///|
fn tn_atom(name : String, power : Int32) -> UnitAtom {
  { name, power, }
}

///|
fn tn_close(actual : Double, expected : Double, tol : Double) -> Unit raise {
  assert_true(
    actual.is_finite(),
    msg="实际值非有限:" + actual.to_string(),
  )
  assert_true(
    (actual - expected).abs() <= tol,
    msg="期望 " +
      expected.to_string() +
      ",实际 " +
      actual.to_string() +
      ",容差 " +
      tol.to_string(),
  )
}

///|
fn tn_close_rel(actual : Double, expected : Double, rel : Double) -> Unit raise {
  let s = if expected.abs() > 1.0 { expected.abs() } else { 1.0 }
  tn_close(actual, expected, rel * s)
}


///|
fn tn_obj(j : @json.Json) -> Map[String, @json.Json] raise {
  match j {
    @json.Json::Object(m) => m
    _ => {
      assert_true(false, msg="期望 JSON 对象")
      Map([])
    }
  }
}

///|
fn tn_num(j : @json.Json) -> Double raise {
  match j {
    @json.Json::Number(d, ..) => d
    _ => {
      assert_true(false, msg="期望 JSON 数字")
      0.0
    }
  }
}

///|
fn tn_str(j : @json.Json) -> String raise {
  match j {
    @json.Json::String(s) => s
    _ => {
      assert_true(false, msg="期望 JSON 字符串")
      ""
    }
  }
}

///|
fn tn_get(obj : Map[String, @json.Json], key : String) -> @json.Json raise {
  match obj.get(key) {
    Some(v) => v
    None => {
      assert_true(false, msg="缺少字段 " + key)
      @json.Json::null()
    }
  }
}

///|
test "数值: 球密度示例(一阶传播)" {
  guard measure_make(81.0, 0.3, [tn_atom("g", 1)], "m-lit") is Ok(mv)
  guard measure_make(2.0, 0.01, [tn_atom("cm", 1)], "r-lit") is Ok(rv)
  guard m_pow_int(rv, 3) is Ok(r3)
  guard measure_make_plain(4.0 * pi_value(), [], "") is Ok(fourpi)
  let denom = m_mul(fourpi, r3)
  guard measure_make_plain(3.0, [], "") is Ok(three)
  let num = m_mul(three, mv)
  guard m_div(num, denom) is Ok(rho)
  let (val, unc, unit_s) = m_display(rho)
  assert_true(unit_s == "g/cm^3")
  // 中心值:3·81/(4π·2^3) ≈ 2.417
  tn_close_rel(val, 3.0 * 81.0 / (4.0 * pi_value() * 8.0), 1.0e-12)
  // 独立按偏导计算期望的显示单位不确定度
  let m_can = 0.081
  let r_can = 0.02
  let d_m = 3.0 / (4.0 * pi_value() * r_can * r_can * r_can)
  let d_r = 9.0 * m_can / (4.0 * pi_value() * r_can * r_can * r_can * r_can)
  let sm = d_m * 0.0003
  let sr = d_r * 0.0001
  let sig_can = (sm * sm + sr * sr).sqrt()
  tn_close_rel(unc, sig_can / 1000.0, 1.0e-12)
  assert_true(
    val > 2.416 && val < 2.418,
    msg="中心值约 2.417,实际 " + val.to_string(),
  )
  assert_true(
    unc > 0.036 && unc < 0.038,
    msg="不确定度约 0.037,实际 " + unc.to_string(),
  )
  // 两个来源贡献的平方和 = 合成不确定度²(显示单位下)
  let srcl = measure_sources(rho)
  assert_true(srcl.length() == 2)
  let mut ss = 0.0
  for i in 0..<srcl.length() {
    ss = ss + srcl[i].1 * srcl[i].1
  }
  tn_close((ss.sqrt() - unc).abs(), 0.0, 1.0e-15)
  // value_debug 全精度格式
  let dbg = value_debug(VMeasure(rho))
  assert_true(dbg.has_prefix("("), msg=dbg)
  assert_true(dbg.has_suffix(" g/cm^3"), msg=dbg)
  assert_true(dbg.contains(" ± "), msg=dbg)
  // value_to_json 不做展示修约:数值就是 m_display 的完整 Double
  let obj = tn_obj(value_to_json(VMeasure(rho)))
  tn_close(tn_num(tn_get(obj, "value")), val, 0.0)
  tn_close(tn_num(tn_get(obj, "uncertainty")), unc, 0.0)
  assert_true(tn_str(tn_get(obj, "unit")) == "g/cm^3")
}

///|
test "数值: value_to_json 形状与 value_kind" {
  // int → Json::string(十进制串)
  match value_to_json(VInt(42L)) {
    @json.Json::String(s) => assert_true(s == "42")
    _ => assert_true(false, msg="int 应为 Json::string")
  }
  match value_to_json(VInt(-9223372036854775807L - 1L)) {
    @json.Json::String(s) => assert_true(s == "-9223372036854775808")
    _ => assert_true(false)
  }
  // real → Json::number
  match value_to_json(VReal(2.5)) {
    @json.Json::Number(d, ..) => tn_close(d, 2.5, 0.0)
    _ => assert_true(false, msg="real 应为 Json::number")
  }
  // measure payload:不做展示修约
  guard measure_make(
      0.123456789012345,
      0.000123456789012,
      [tn_atom("cm", 1)],
      "d:L1:n2",
    )
    is Ok(m)
  let mo = tn_obj(value_to_json(VMeasure(m)))
  tn_close(tn_num(tn_get(mo, "value")), 0.123456789012345, 0.0)
  tn_close(tn_num(tn_get(mo, "uncertainty")), 0.000123456789012, 0.0)
  assert_true(tn_str(tn_get(mo, "unit")) == "cm")
  assert_true(mo.get("kind") is None)
  match tn_get(mo, "sources") {
    @json.Json::Array(items) => {
      assert_true(items.length() == 1)
      let so = tn_obj(items[0])
      assert_true(tn_str(tn_get(so, "id")) == "d:L1:n2")
      tn_close(tn_num(tn_get(so, "contribution")), 0.000123456789012, 0.0)
    }
    _ => assert_true(false, msg="sources 应为数组")
  }
  // 零误差:无 sources 字段,单位仍保留
  guard measure_make_plain(2.0, [tn_atom("cm", 1)], "z") is Ok(z)
  let zo = tn_obj(value_to_json(VMeasure(z)))
  assert_true(zo.get("sources") is None)
  assert_true(tn_str(tn_get(zo, "unit")) == "cm")
  tn_close(tn_num(tn_get(zo, "uncertainty")), 0.0, 0.0)
  // sequence → {items:[带 kind 的完整对象]}
  let sig : FormulaSig = { name: "rho", params: ["m", "r"], outputs: [], }
  let seq = VSeq([VInt(1L), VReal(2.5), VMeasure(m), VFormula(sig)])
  let so = tn_obj(value_to_json(seq))
  assert_true(so.get("kind") is None)
  match tn_get(so, "items") {
    @json.Json::Array(items) => {
      assert_true(items.length() == 4)
      let i0 = tn_obj(items[0])
      assert_true(tn_str(tn_get(i0, "kind")) == "int")
      assert_true(tn_str(tn_get(i0, "value")) == "1")
      let i1 = tn_obj(items[1])
      assert_true(tn_str(tn_get(i1, "kind")) == "real")
      tn_close(tn_num(tn_get(i1, "value")), 2.5, 0.0)
      let i2 = tn_obj(items[2])
      assert_true(tn_str(tn_get(i2, "kind")) == "measure")
      assert_true(tn_str(tn_get(i2, "unit")) == "cm")
      let i3 = tn_obj(items[3])
      assert_true(tn_str(tn_get(i3, "kind")) == "formula")
      assert_true(tn_str(tn_get(i3, "signature")) == "rho[m, r]")
    }
    _ => assert_true(false, msg="items 应为数组")
  }
  // 嵌套 sequence
  let nested = VSeq([VSeq([VInt(7L)])])
  let no = tn_obj(value_to_json(nested))
  match tn_get(no, "items") {
    @json.Json::Array(items) => {
      let inner = tn_obj(items[0])
      assert_true(tn_str(tn_get(inner, "kind")) == "sequence")
      match tn_get(inner, "items") {
        @json.Json::Array(ii) => {
          let cell = tn_obj(ii[0])
          assert_true(tn_str(tn_get(cell, "kind")) == "int")
          assert_true(tn_str(tn_get(cell, "value")) == "7")
        }
        _ => assert_true(false)
      }
    }
    _ => assert_true(false)
  }
  // formula → {signature},payload 不含 kind
  let fo = tn_obj(value_to_json(VFormula(sig)))
  assert_true(tn_str(tn_get(fo, "signature")) == "rho[m, r]")
  assert_true(fo.get("kind") is None)
  // value_kind
  assert_true(value_kind(VInt(1L)) == "int")
  assert_true(value_kind(VReal(1.0)) == "real")
  assert_true(value_kind(VMeasure(m)) == "measure")
  assert_true(value_kind(VSeq([])) == "sequence")
  assert_true(value_kind(VFormula(sig)) == "formula")
}

///|
test "数值: value_debug 完整精度格式" {
  assert_true(value_debug(VInt(42L)) == "42")
  assert_true(value_debug(VReal(2.5)) == "2.5")
  assert_true(value_debug(VSeq([VInt(1L), VInt(2L)])) == "[1, 2]")
  let sig : FormulaSig = { name: "rho", params: ["m", "r"], outputs: [], }
  assert_true(value_debug(VFormula(sig)) == "rho[m, r]")
  guard measure_make(2.0, 0.1, [tn_atom("cm", 1)], "s") is Ok(m)
  let (c, s, u) = m_display(m)
  assert_true(
    value_debug(VMeasure(m)) ==
    "(" + c.to_string() + " ± " + s.to_string() + ") " + u,
  )
  // 无量纲测量量没有单位后缀
  guard measure_make_plain(2.0, [], "u") is Ok(um)
  let (uc, us, _) = m_display(um)
  assert_true(
    value_debug(VMeasure(um)) ==
    "(" + uc.to_string() + " ± " + us.to_string() + ")",
  )
}
