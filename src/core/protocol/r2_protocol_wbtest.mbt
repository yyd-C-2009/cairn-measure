// 协议层端到端用例(原 lang 包测试):
//   - R2.1 run 协议的 labels / overlays 形状与响应字段(原 labels_wbtest.mbt)
//   - table_latex 协议端到端(原 tables_wbtest.mbt 中依赖 handle_request 的用例)
// lang 不能反向依赖 protocol,故这些只走协议 facade 的用例随 handle_request 放在 protocol 包。

///|
test "R2.1 协议:run 响应带 labels(仅非空时);可选 labels 参与标签表" {
  let plain = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}]}",
  )
  assert_true(plain.contains("\"ok\":true"))
  assert_true(!plain.contains("\"labels\""))
  let withResp = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"label[\\\"obs\\\", 2]\"}],\"labels\":[{\"name\":\"row-a\",\"cell\":\"c1\",\"kind\":\"row\"}]}",
  )
  assert_true(withResp.contains("\"ok\":true"))
  assert_true(withResp.contains("\"labels\""))
  assert_true(withResp.contains("\"name\":\"obs\""))
  assert_true(withResp.contains("\"name\":\"row-a\""))
  assert_true(withResp.contains("\"kind\":\"row\""))
}

///|
test "R2.1 协议:labels 形状错误给 file 诊断且不执行" {
  let bad = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"labels\":\"oops\"}",
  )
  assert_true(bad.contains("\"ok\":false"))
  assert_true(bad.contains("\"code\":\"file\""))
  assert_true(!bad.contains("\"results\":[{\"id\""))
  let bad2 = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"curveZoom\":{\"c1\":[1]}}",
  )
  assert_true(bad2.contains("\"ok\":false"))
}

///|
test "R2.1 协议:overlays 形状错误对非图 cell 无影响;空 overlays 保持旧响应" {
  let ok = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"overlays\":{\"c1\":[{\"id\":\"u_1\",\"name\":\"f\",\"expr\":\"t^2\",\"color\":\"#1f6feb\",\"style\":\"dashed\",\"hidden\":false}]}}",
  )
  assert_true(ok.contains("\"ok\":true"))
  let bad = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"overlays\":[]}",
  )
  assert_true(bad.contains("\"ok\":false"))
  assert_true(bad.contains("\"code\":\"file\""))
}

// ======================= 表格协议用例辅助 =======================

///|
/// 说明:A/B 合入 main 后已移除开发期 SKIP 守卫;本文件全部用例在正式集成分支真实执行。
/// (p_run/p_table_val/p_chart_val 等辅助函数见上)
///
fn p_run(cells : Array[(String, String)]) -> RunOutcome {
  let ins : Array[CellInput] = []
  for c in cells {
    ins.push({ id: c.0, source: c.1 })
  }
  run_cells(ins)
}

///|
fn p_table_val(v : Value) -> TableData raise {
  match v {
    VTable(t) => t
    _ => {
      fail("期望 VTable,得到 " + value_kind(v))
      { domain_name: "", columns: [], row_keys: [], source: "", title: "" }
    }
  }
}

///|
fn p_real_of(v : Value?) -> Double {
  match v {
    Some(VInt(i)) => i.to_double()
    Some(VReal(d)) => d
    Some(VMeasure(m)) => {
      let (c, _s, _u) = m_display(m)
      c
    }
    _ => 1.0e300
  }
}

///|
fn p_close(a : Double, b : Double) -> Bool {
  let d = if a > b { a - b } else { b - a }
  let m = if b < 0.0 { -b } else { b }
  d < 1.0e-9 * (m + 1.0)
}

///|
/// 统计一行里顶层 " & " 分隔符个数(& 若作为转义 \& 出现在表头文本中,不会被空格包住)。
fn p_sep_count(line : String) -> Int {
  let parts = line.split(" & ")
  parts.length() - 1
}

///|
fn p_json_object(s : String) -> Map[String, @json.Json] raise {
  let parsed = Ok(@json.parse(s)) catch { e => Err(e) }
  match parsed {
    Ok(@json.Json::Object(m)) => m
    _ => {
      fail("响应不是 JSON 对象: " + s)
      Map([])
    }
  }
}

///|
fn p_jstr(m : Map[String, @json.Json], key : String) -> String raise {
  match m.get(key) {
    Some(@json.Json::String(s)) => s
    _ => {
      fail("JSON 缺少字符串字段 " + key)
      ""
    }
  }
}

///|
fn p_jarr(m : Map[String, @json.Json], key : String) -> Array[@json.Json] raise {
  match m.get(key) {
    Some(@json.Json::Array(a)) => a
    _ => {
      fail("JSON 缺少数组字段 " + key)
      []
    }
  }
}

///|
test "r2 e2e: 真实内核 table 示例 12 行/缺测/未选中/隐藏列 LaTeX/协议 table_latex" {
  let xsrc = "x = {10,20,30,40,50,60,70,80,90,95,99,102}"
  let ysrc = "y = {1,2,3,_,5,6,7,8,9,10,11,12}"
  let tsrc = "table[\n  n in 1..12\n  x[n], x[n] < 100\n  y[n]\n  x[n]/10\n]"
  let out = p_run([("x", xsrc), ("y", ysrc), ("tbl", tsrc)])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 3)
  let t = p_table_val(out.results[2].value)
  assert_eq(t.row_keys.length(), 12)
  assert_eq(t.row_keys.join(","), "1,2,3,4,5,6,7,8,9,10,11,12")
  assert_eq(t.columns.length(), 4)
  assert_eq(t.columns[0].key, "n")
  assert_eq(t.columns[1].key, "c1")
  assert_eq(t.columns[1].name, "x[n]")
  assert_eq(t.columns[1].constraint, "x[n] < 100")
  assert_eq(t.columns[2].name, "y[n]")
  // 第 12 行:x[n] 约束 false → unselected 且保留 102;y[n] 正常 12
  assert_eq(display_state_key(t.columns[1].cells[11].state), "unselected")
  assert_eq(p_real_of(t.columns[1].cells[11].value), 102.0)
  assert_true(t.columns[1].cells[11].reason.contains("x[n] < 100"))
  assert_eq(display_state_key(t.columns[2].cells[11].state), "valid")
  assert_eq(p_real_of(t.columns[2].cells[11].value), 12.0)
  // 第 4 行 y[n] 缺测、第 5 行 y[n]=5
  assert_eq(display_state_key(t.columns[2].cells[3].state), "missing")
  assert_true(t.columns[2].cells[3].value is None)
  assert_eq(display_state_key(t.columns[2].cells[4].state), "valid")
  assert_eq(p_real_of(t.columns[2].cells[4].value), 5.0)
  // x[n]/10:第 4 行有效 4;该列没有约束 → 第 12 行仍有效 10.2(只有 x[n] 列带约束)
  assert_eq(display_state_key(t.columns[3].cells[3].state), "valid")
  assert_true(p_close(p_real_of(t.columns[3].cells[3].value), 4.0))
  assert_eq(display_state_key(t.columns[3].cells[11].state), "valid")
  assert_true(p_close(p_real_of(t.columns[3].cells[11].value), 10.2))
  // 所有列 12 格,缺测/未选中不删行、不压缩
  for col in t.columns {
    assert_eq(col.cells.length(), 12)
  }
  // ---- 默认 LaTeX ----
  let latex = r2_table_latex(t, r2_latex_options_default())
  assert_true(latex.contains("\\textbf{n} & \\textbf{x[n]} & \\textbf{y[n]} & \\textbf{x[n]/10}"))
  let mut row_lines = 0
  for line in latex.split("\n") {
    let raw = line.to_owned()
    let trimmed = raw.trim().to_owned()
    if trimmed.ends_with("\\\\") && !trimmed.starts_with("\\hline") {
      row_lines += 1
      assert_eq(p_sep_count(raw), 3)
    }
  }
  assert_eq(row_lines, 13) // 1 表头 + 12 数据
  assert_true(latex.contains("\n$4$ & $40$ &  & $4$ \\\\\n"))
  // 第 12 行:x[n] 未选中 → 空;y[n]=12;x[n]/10=10.2 有效(该列无约束)
  assert_true(latex.contains("\n$12$ &  & $12$ & $10.2$ \\\\\n"))
  assert_true(!latex.contains("102"))
  assert_true(!latex.contains("\\color"))
  // ---- 隐藏 n:3 列、仍 12 行、每行 2 个 & ----
  let opts = r2_latex_options_default()
  opts.hidden = ["n"]
  let hidden = r2_table_latex(t, opts)
  assert_true(!hidden.contains("\\textbf{n}"))
  let mut hidden_rows = 0
  for line in hidden.split("\n") {
    let raw = line.to_owned()
    let trimmed = raw.trim().to_owned()
    if trimmed.ends_with("\\\\") && !trimmed.starts_with("\\hline") {
      hidden_rows += 1
      assert_eq(p_sep_count(raw), 2)
    }
  }
  assert_eq(hidden_rows, 13)
  assert_true(hidden.contains("\n$40$ &  & $4$ \\\\\n"))
  assert_true(hidden.contains("\n & $12$ & $10.2$ \\\\\n"))
  assert_true(!hidden.contains("102"))
  // 自定义标题/格式/对齐
  let opts2 = r2_latex_options_default()
  opts2.titles = {"c1": "位置 & %", "c2": "纵坐标"}
  opts2.formats = {"c3": "fixed:1"}
  opts2.hidden = ["n"]
  let custom = r2_table_latex(t, opts2)
  assert_true(custom.contains("\\textbf{位置 \\& \\%}"))
  assert_true(custom.contains("\\textbf{纵坐标}"))
  assert_true(custom.contains("$4.0$"))
  // ---- 协议 table_latex(真实解析 + 重放 + 选项)----
  let req = "{\"op\":\"table_latex\",\"language\":\"0.1\",\"tableId\":\"tbl\",\"cells\":[" +
    "{\"id\":\"x\",\"source\":\"x = {10,20,30,40,50,60,70,80,90,95,99,102}\"}," +
    "{\"id\":\"y\",\"source\":\"y = {1,2,3,_,5,6,7,8,9,10,11,12}\"}," +
    "{\"id\":\"tbl\",\"source\":\"table[\\n  n in 1..12\\n  x[n], x[n] < 100\\n  y[n]\\n  x[n]/10\\n]\"}" +
    "],\"options\":{\"hidden\":[\"n\"],\"titles\":{\"c1\":\"位置\"},\"formats\":{\"c3\":\"fixed:1\"},\"uncertaintyDigits\":2,\"notation\":\"auto\"}}"
  let resp = p_json_object(handle_request(req))
  match resp.get("ok") {
    Some(@json.Json::True) => ()
    _ => fail("table_latex 应成功: " + req)
  }
  assert_eq(p_jstr(resp, "tableId"), "tbl")
  let pl = p_jstr(resp, "latex")
  assert_true(pl.contains("\\textbf{位置}"))
  assert_true(!pl.contains("\\textbf{n}"))
  assert_true(pl.contains("$4.0$"))
  assert_true(!pl.contains("102") && !pl.contains("\\color"))
  // 错误的 tableId → ok=false + file 诊断
  let bad = p_json_object(
    handle_request(
      "{\"op\":\"table_latex\",\"language\":\"0.1\",\"tableId\":\"nope\",\"cells\":[{\"id\":\"t\",\"source\":\"table[\\n  n in 1..2\\n  n\\n]\"}]}",
    ),
  )
  match bad.get("ok") {
    Some(@json.Json::False) => ()
    _ => fail("不存在的 tableId 应 ok=false")
  }
  assert_eq(p_jarr(bad, "errors").length(), 1)
}

///|
test "r2 protocol: table_latex 空 cells/未知表格返回明确错误" {
  let resp1 = handle_request(
    "{\"op\":\"table_latex\",\"language\":\"0.1\",\"cells\":[]}",
  )
  assert_true(resp1.contains("\"ok\":false"))
  assert_true(resp1.contains("没有表格"))
  // cells 形状错误
  let resp2 = handle_request(
    "{\"op\":\"table_latex\",\"language\":\"0.1\",\"cells\":\"x\"}",
  )
  assert_true(resp2.contains("\"ok\":false"))
  assert_true(resp2.contains("\"code\":\"file\""))
  // 不支持的 op 提示列出 table_latex
  let resp3 = handle_request("{\"op\":\"nope\"}")
  assert_true(resp3.contains("table_latex"))
}
