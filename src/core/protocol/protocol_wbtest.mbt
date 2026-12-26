// D 负责:JSON 协议层测试(CONTRACT.md 第 4 节)。
// 说明:
//   - 协议级校验(畸形 JSON / language / 请求形状 / 未知 op)任何时期都必须通过;
//   - 语义级断言(run / latex / convert 的成功与失败形状)依赖 A/B 的内核实现。
//     内核仍是 stub 时(诊断消息含"尚未实现")打印 SKIP 并跳过该语义断言;
//     集成完成后这些分支不再走 SKIP,必须全部真实通过。
//   - 所有辅助函数以 d_ 前缀命名,避免与同包其他测试文件重名。

///|
fn d_parse_json(s : String) -> @json.Json? {
  let r = Ok(@json.parse(s)) catch { e => Err(e) }
  match r {
    Ok(j) => Some(j)
    Err(_) => None
  }
}

///|
fn d_field(j : @json.Json, key : String) -> @json.Json? {
  match j {
    @json.Json::Object(m) => m.get(key)
    _ => None
  }
}

///|
fn d_str(j : @json.Json, key : String) -> String? {
  match d_field(j, key) {
    Some(@json.Json::String(s)) => Some(s)
    _ => None
  }
}

///|
fn d_num(j : @json.Json, key : String) -> Double? {
  match d_field(j, key) {
    Some(@json.Json::Number(d, ..)) => Some(d)
    _ => None
  }
}

///|
fn d_is_ok(j : @json.Json) -> Bool {
  match d_field(j, "ok") {
    Some(@json.Json::True) => true
    _ => false
  }
}

///|
fn d_arr(j : @json.Json, key : String) -> Array[@json.Json]? {
  match d_field(j, key) {
    Some(@json.Json::Array(a)) => Some(a)
    _ => None
  }
}

///|
fn d_str_eq(j : @json.Json, key : String, want : String) -> Bool {
  match d_str(j, key) {
    Some(s) => s == want
    None => false
  }
}

///|
/// 诊断对象是否七个字段齐全(类型正确)。
fn d_diag_shape_ok(e : @json.Json) -> Bool {
  d_str(e, "code") is Some(_) &&
  d_str(e, "cell") is Some(_) &&
  d_num(e, "line") is Some(_) &&
  d_num(e, "col_start") is Some(_) &&
  d_num(e, "col_end") is Some(_) &&
  d_str(e, "message") is Some(_) &&
  d_str(e, "hint") is Some(_)
}

///|
/// 诊断 code 是否属于 8 个协议 code 之一。
fn d_code_valid(e : @json.Json) -> Bool {
  match d_str(e, "code") {
    Some(c) => valid_diag_code(c)
    None => false
  }
}

///|
/// 是否命中 stub 诊断(消息含 "尚未实现")。
fn d_errs_stub(errs : Array[@json.Json]) -> Bool {
  let mut hit = false
  for e in errs {
    match d_str(e, "message") {
      Some(m) => if m.contains("尚未实现") { hit = true }
      None => ()
    }
  }
  hit
}

///|
fn d_errors(j : @json.Json) -> Array[@json.Json]? {
  d_arr(j, "errors")
}

///|
test "协议:畸形 JSON 一律 ok=false + code=file" {
  for
    bad in [
      "{", "", "not-json", "{\"op\":\"run\",", "\"just-a-string\"", "null",
    ] {
    let resp = handle_request(bad)
    guard d_parse_json(resp) is Some(j) else {
      fail("协议层必须始终返回合法 JSON,收到: " + resp)
    }
    assert_true(!d_is_ok(j))
    guard d_errors(j) is Some(errs) else { fail("缺少 errors: " + resp) }
    assert_true(errs.length() >= 1)
    assert_true(d_str_eq(errs[0], "code", "file"))
    assert_true(d_diag_shape_ok(errs[0]))
  }
}

///|
test "协议:language 不为 0.1 时整体 file 失败" {
  let reqs = [
    "{\"op\":\"run\",\"language\":\"0.2\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"}]}",
    "{\"op\":\"run\",\"language\":\"0.1.0\",\"cells\":[]}", "{\"op\":\"run\",\"cells\":[]}",
    "{\"op\":\"latex\",\"language\":\"0.2\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"}]}",
    "{\"op\":\"latex\",\"cells\":[]}", "{\"op\":\"convert\",\"language\":\"0.2\",\"measure\":{\"value\":1,\"uncertainty\":0,\"unit\":\"m\"},\"target\":\"cm\"}",
  ]
  for req in reqs {
    let resp = handle_request(req)
    guard d_parse_json(resp) is Some(j) else {
      fail("响应不是合法 JSON: " + resp)
    }
    assert_true(!d_is_ok(j))
    guard d_errors(j) is Some(errs) else { fail("缺少 errors: " + resp) }
    assert_true(errs.length() >= 1)
    assert_true(d_str_eq(errs[0], "code", "file"))
  }
}

///|
test "协议:请求形状校验(未知 op / cells 非数组 / 缺字段)" {
  let reqs = [
    "{\"op\":\"nope\",\"language\":\"0.1\"}", "{\"language\":\"0.1\",\"cells\":[]}",
    "{\"op\":\"run\",\"language\":\"0.1\"}", "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":\"oops\"}",
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"\",\"source\":\"x\"}]}",
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\"}]}", "{\"op\":\"convert\",\"measure\":null,\"target\":\"m\"}",
    "{\"op\":\"convert\",\"measure\":{\"value\":1,\"uncertainty\":0,\"unit\":\"m\"}}",
  ]
  for req in reqs {
    let resp = handle_request(req)
    guard d_parse_json(resp) is Some(j) else {
      fail("响应不是合法 JSON: " + resp)
    }
    assert_true(!d_is_ok(j))
    guard d_errors(j) is Some(errs) else { fail("缺少 errors: " + resp) }
    assert_true(errs.length() >= 1)
    assert_true(d_str_eq(errs[0], "code", "file"))
    assert_true(d_diag_shape_ok(errs[0]))
  }
}

///|
/// 结果对象的基本形状:有 id,kind 在五类之中。
fn d_result_base_ok(r : @json.Json) -> Bool {
  let id_ok = match d_str(r, "id") {
    Some(s) => !s.is_empty()
    None => false
  }
  let kind_ok = match d_str(r, "kind") {
    Some(k) =>
      k == "int" ||
      k == "real" ||
      k == "measure" ||
      k == "sequence" ||
      k == "formula"
    None => false
  }
  id_ok && kind_ok
}

///|
/// 按 kind 校验结果对象的专有字段形状(类型层面,不做数值断言)。
fn d_result_kind_shape_ok(r : @json.Json) -> Bool {
  match d_str(r, "kind") {
    Some("int") => d_str(r, "value") is Some(_)
    Some("real") => d_num(r, "value") is Some(_)
    Some("measure") =>
      d_num(r, "value") is Some(_) &&
      d_num(r, "uncertainty") is Some(_) &&
      d_str(r, "unit") is Some(_)
    Some("sequence") => d_arr(r, "items") is Some(_)
    Some("formula") => d_str(r, "signature") is Some(_)
    Some(_) => false
    None => false
  }
}

///|
test "协议:run 成功响应形状(请求从空环境开始,整数用字符串)" {
  let req = "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"},{\"id\":\"b\",\"source\":\"x^3\"}]}"
  let resp = handle_request(req)
  guard d_parse_json(resp) is Some(j) else {
    fail("响应不是合法 JSON: " + resp)
  }
  guard d_arr(j, "results") is Some(rs) else {
    fail("成功响应缺少 results: " + resp)
  }
  if d_is_ok(j) {
    assert_eq(rs.length(), 2)
    for r in rs {
      assert_true(d_result_base_ok(r))
      assert_true(d_result_kind_shape_ok(r))
    }
    assert_true(d_str_eq(rs[0], "id", "a"))
    assert_true(d_str_eq(rs[0], "kind", "int"))
    assert_true(d_str_eq(rs[0], "value", "2"))
    assert_true(d_str_eq(rs[1], "id", "b"))
    assert_true(d_str_eq(rs[1], "kind", "int"))
    assert_true(d_str_eq(rs[1], "value", "8"))
  } else {
    guard d_errors(j) is Some(errs) else {
      fail("失败响应缺少 errors: " + resp)
    }
    assert_true(d_errs_stub(errs))
    println("SKIP(protocol): run 成功形状 — 内核尚未实现")
  }
}

///|
test "协议:run 四行球密度 → measure 数值/单位/公式签名" {
  let req = "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"1\",\"source\":\"m = 81 +/- 0.3 g\"},{\"id\":\"2\",\"source\":\"r = 2 +/- 0.01 cm\"},{\"id\":\"3\",\"source\":\"rho[m,r] := 3*m/(4*pi*r^3)\"},{\"id\":\"4\",\"source\":\"rho[m,r]\"}]}"
  let resp = handle_request(req)
  guard d_parse_json(resp) is Some(j) else {
    fail("响应不是合法 JSON: " + resp)
  }
  if d_is_ok(j) {
    guard d_arr(j, "results") is Some(rs) else { fail("缺少 results") }
    assert_eq(rs.length(), 4)
    for r in rs {
      assert_true(d_result_base_ok(r))
      assert_true(d_result_kind_shape_ok(r))
    }
    // 第 3 行是公式定义:应返回 kind=formula 与 signature 字段
    assert_true(d_str_eq(rs[2], "kind", "formula"))
    match d_str(rs[2], "signature") {
      Some(sig) => {
        assert_true(sig.contains("rho"))
        assert_true(sig.contains("m"))
        assert_true(sig.contains("r"))
      }
      None => fail("formula 结果缺 signature")
    }
    // 第 4 行:约 2.417 ± 0.037 g/cm^3,不做展示修约
    assert_true(d_str_eq(rs[3], "kind", "measure"))
    match (d_num(rs[3], "value"), d_num(rs[3], "uncertainty")) {
      (Some(v), Some(u)) => {
        assert_true((v - 2.417).abs() < 0.002)
        assert_true((u - 0.037).abs() < 0.002)
      }
      _ => fail("measure 结果缺 value/uncertainty")
    }
    assert_true(d_str_eq(rs[3], "unit", "g/cm^3"))
  } else {
    guard d_errors(j) is Some(errs) else {
      fail("失败响应缺少 errors: " + resp)
    }
    assert_true(d_errs_stub(errs))
    println("SKIP(protocol): 球密度 measure 数值 — 内核尚未实现")
  }
}

///|
test "协议:run 失败 → ok=false、results 只含出错前成功项、errors 带定位" {
  let req = "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"},{\"id\":\"b\",\"source\":\"y = zz + 1\"},{\"id\":\"c\",\"source\":\"x + 1\"}]}"
  let resp = handle_request(req)
  guard d_parse_json(resp) is Some(j) else {
    fail("响应不是合法 JSON: " + resp)
  }
  guard d_errors(j) is Some(errs) else {
    fail("失败响应缺少 errors: " + resp)
  }
  if d_is_ok(j) {
    fail("未定义名称应当导致 run 失败: " + resp)
  } else if d_errs_stub(errs) {
    println("SKIP(protocol): run 失败形状 — 内核尚未实现")
  } else {
    guard d_arr(j, "results") is Some(rs) else {
      fail("失败响应缺少 results: " + resp)
    }
    assert_true(errs.length() >= 1)
    for e in errs {
      assert_true(d_diag_shape_ok(e))
      assert_true(d_code_valid(e))
      match d_str(e, "message") {
        Some(m) => assert_true(!m.is_empty())
        None => fail("诊断缺少 message")
      }
    }
    // 定位字段:行从 1、列从 1 左闭右开
    match
      (
        d_num(errs[0], "line"),
        d_num(errs[0], "col_start"),
        d_num(errs[0], "col_end"),
      ) {
      (Some(line), Some(cs), Some(ce)) => {
        assert_true(line >= 1.0)
        assert_true(cs >= 1.0)
        assert_true(ce >= cs)
      }
      _ => fail("诊断缺少数值定位字段")
    }
    // 出错格是 b;c 尚未执行,不得出现;results 只有 a 的 int 2
    assert_true(d_str_eq(errs[0], "cell", "b"))
    assert_eq(rs.length(), 1)
    assert_true(d_str_eq(rs[0], "id", "a"))
    assert_true(d_str_eq(rs[0], "kind", "int"))
    assert_true(d_str_eq(rs[0], "value", "2"))
  }
}

///|
test "协议:latex 逐格独立,单格失败不影响整体 ok" {
  let req = "{\"op\":\"latex\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"},{\"id\":\"b\",\"source\":\"y = 2 +\"}]}"
  let resp = handle_request(req)
  guard d_parse_json(resp) is Some(j) else {
    fail("响应不是合法 JSON: " + resp)
  }
  assert_true(d_is_ok(j))
  guard d_arr(j, "latex") is Some(items) else {
    fail("缺少 latex 数组: " + resp)
  }
  assert_eq(items.length(), 2)
  assert_true(d_str_eq(items[0], "id", "a"))
  assert_true(d_str_eq(items[1], "id", "b"))
  let mut item_count = 0
  for it in items {
    item_count = item_count + 1
    let has_latex = d_str(it, "latex") is Some(_)
    let has_error = d_field(it, "error") is Some(_)
    assert_true(has_latex || has_error)
    if has_error {
      match d_field(it, "error") {
        Some(e) => assert_true(d_diag_shape_ok(e))
        None => ()
      }
    }
  }
  assert_eq(item_count, 2)
  // 若已实现,正常格应有 latex,i 格应带 error;若 stub 则两者均为 error。
  let mut stub_hits = 0
  for it in items {
    match d_field(it, "error") {
      Some(e) =>
        match d_str(e, "message") {
          Some(m) => if m.contains("尚未实现") { stub_hits = stub_hits + 1 }
          None => ()
        }
      None => ()
    }
  }
  if stub_hits > 0 {
    println("SKIP(protocol): latex 语义 — 内核尚未实现")
  } else {
    let a_latex = d_str(items[0], "latex") is Some(_)
    let b_error = d_field(items[1], "error") is Some(_)
    assert_true(a_latex)
    assert_true(b_error)
  }
}

///|
test "协议:convert 成功与失败形状" {
  let req = "{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"mm\"}"
  let resp = handle_request(req)
  guard d_parse_json(resp) is Some(j) else {
    fail("响应不是合法 JSON: " + resp)
  }
  if d_is_ok(j) {
    guard d_field(j, "measure") is Some(m) else {
      fail("缺少 measure: " + resp)
    }
    match (d_num(m, "value"), d_num(m, "uncertainty"), d_str(m, "unit")) {
      (Some(v), Some(u), Some(unit)) => {
        assert_true((v - 20.0).abs() < 1.0e-9)
        assert_true((u - 0.3).abs() < 1.0e-9)
        assert_eq(unit, "mm")
      }
      _ => fail("convert 的 measure 缺 value/uncertainty/unit")
    }
  } else {
    guard d_errors(j) is Some(errs) else {
      fail("失败响应缺少 errors: " + resp)
    }
    assert_true(d_errs_stub(errs))
    println("SKIP(protocol): convert 数值 — 内核尚未实现")
  }
  // 量纲不一致:必须 ok=false 且 errors 是诊断数组(与内核实现无关的形状约束)
  let bad = "{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"kg\"}"
  let bad_resp = handle_request(bad)
  guard d_parse_json(bad_resp) is Some(bj) else {
    fail("响应不是合法 JSON: " + bad_resp)
  }
  assert_true(!d_is_ok(bj))
  guard d_errors(bj) is Some(berrs) else {
    fail("convert 失败响应缺少 errors")
  }
  assert_true(berrs.length() >= 1)
  for e in berrs {
    assert_true(d_diag_shape_ok(e))
  }
}
