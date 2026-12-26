// D 负责:R2 §6 表格 / §7 散点 / LaTeX / 协议 JSON 的单元测试。
// 说明:
//  - 需要 B(数组/索引/迭代器)或 A(ETable/EIter 解析)的端到端用例在 tests_r2_d_e2e.mbt
//    或 web 行为测试中;这里先用内部 AST 构造直接驱动 r2_eval_table / r2_eval_scatter,
//    使得表格求值、LaTeX、散点核心在 A/B 合入前就能独立回归。
//  - 所有辅助函数以 td_ 前缀命名,避免与同包其他测试重名。

// ======================= 测试辅助 =======================

///|
fn td_span(line : Int32, c1 : Int32, c2 : Int32) -> Span {
  { line, col_start: c1, col_end: c2 }
}

///|
fn td_s() -> Span {
  { line: 1, col_start: 1, col_end: 2 }
}

///|
fn td_ctx(cell : String) -> Ctx {
  { env: Map([]), formulas: Map([]), cell, serial: 0, indexes: [], depth: 0, path: [] }
}

///|
fn td_expr(src : String) -> Expr {
  match parse_expr_source("td", src) {
    Ok(e) => e
    Err(_) => EMissing(td_s())
  }
}

///|
fn td_col(
  key : String,
  source : String,
  constraint : String?,
  line : Int32,
  col_start : Int32,
) -> TableColumnNode {
  { key, source, constraint, line, col_start }
}

///|
fn td_table_of(r : Result[Value, Diagnostic]) -> TableData raise {
  match r {
    Ok(VTable(t)) => t
    Ok(_) => {
      fail("期望 VTable,得到其它值")
      { domain_name: "", columns: [], row_keys: [], source: "", title: "" }
    }
    Err(d) => {
      fail("期望表格求值成功,实际报错: " + d.code + ": " + d.message)
      { domain_name: "", columns: [], row_keys: [], source: "", title: "" }
    }
  }
}

///|
fn td_diag_of(r : Result[Value, Diagnostic]) -> Diagnostic raise {
  match r {
    Err(d) => d
    Ok(_) => {
      fail("期望求值失败,实际成功")
      { code: "", cell: "", line: 0, col_start: 0, col_end: 0, message: "", hint: "" }
    }
  }
}

///|
fn td_real_of(v : Value?) -> Double {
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
fn td_num_of(r : Result[Value, Diagnostic]) -> Double {
  match r {
    Ok(VInt(i)) => i.to_double()
    Ok(VReal(d)) => d
    Ok(VMeasure(m)) => {
      let (c, _s, _u) = m_display(m)
      c
    }
    _ => 1.0e300
  }
}

///|
fn td_close(a : Double, b : Double) -> Bool {
  let d = if a > b { a - b } else { b - a }
  let m = if b < 0.0 { -b } else { b }
  d < 1.0e-9 * (m + 1.0)
}

///|
fn td_chart_of(r : Result[Value, Diagnostic]) -> ChartData raise {
  match r {
    Ok(VChart(c)) => c
    Ok(_) => {
      fail("期望 VChart,得到其它值")
      {
        mode: "",
        title: "",
        x_label: "",
        y_label: "",
        points: [],
        skipped_count: 0,
        skipped_reason: "",
        x_unit: "",
        y_unit: "",
        x_expr: "",
        y_expr: "",
        selection: "",
        source: "",
        skipped: [],
        x_min: None,
        x_max: None,
        y_min: None,
        y_max: None,
      }
    }
    Err(d) => {
      fail("期望散点求值成功,实际报错: " + d.message)
      {
        mode: "",
        title: "",
        x_label: "",
        y_label: "",
        points: [],
        skipped_count: 0,
        skipped_reason: "",
        x_unit: "",
        y_unit: "",
        x_expr: "",
        y_expr: "",
        selection: "",
        source: "",
        skipped: [],
        x_min: None,
        x_max: None,
        y_min: None,
        y_max: None,
      }
    }
  }
}

///|
fn td_pair(a : Expr, b : Expr) -> Expr {
  EArray([a, b], td_s())
}

///|
fn td_pairs(items : Array[Expr]) -> Expr {
  EArray(items, td_s())
}

///|
fn td_int(i : Int64) -> Expr {
  ELitInt(i, i.to_string(), td_s())
}

///|
fn td_bool(b : Bool) -> Expr {
  EBool(b, td_s())
}

///|
/// 开发期守卫:A 的布尔/比较语法是否已接入(parse `n < 4` → ECompare)。
/// A 合入后恒为 true,这些用例会真实执行;保留守卫只为在 A 之前单独回归 D 的核心。
fn td_a_syntax_ready() -> Bool {
  match parse_expr_source("td", "n < 4") {
    Ok(ECompare(_, _, _)) => true
    _ => false
  }
}

///|
/// 开发期守卫:B 的数组求值钩子是否已接入(EArray → VArray)。
fn td_b_arrays_ready() -> Bool {
  match r2_eval_array(td_ctx("probe"), [td_int(1L), td_int(2L)], td_s(), Map([])) {
    Ok(VArray(_)) => true
    _ => false
  }
}

///|
fn td_run(cells : Array[(String, String)]) -> RunOutcome {
  let ins : Array[CellInput] = []
  for c in cells {
    ins.push({ id: c.0, source: c.1 })
  }
  run_cells(ins)
}

///|
fn td_table_val(v : Value) -> TableData raise {
  match v {
    VTable(t) => t
    _ => {
      fail("期望 VTable,得到 " + value_kind(v))
      { domain_name: "", columns: [], row_keys: [], source: "", title: "" }
    }
  }
}

///|
fn td_chart_val(v : Value) -> ChartData raise {
  match v {
    VChart(c) => c
    _ => {
      fail("期望 VChart,得到 " + value_kind(v))
      {
        mode: "",
        title: "",
        x_label: "",
        y_label: "",
        points: [],
        skipped_count: 0,
        skipped_reason: "",
        x_unit: "",
        y_unit: "",
        x_expr: "",
        y_expr: "",
        selection: "",
        source: "",
        skipped: [],
        x_min: None,
        x_max: None,
        y_min: None,
        y_max: None,
      }
    }
  }
}

///|
/// 统计一行里顶层 " & " 分隔符个数(& 若作为转义 \& 出现在表头文本中,不会被空格包住)。
fn td_sep_count(line : String) -> Int {
  let parts = line.split(" & ")
  parts.length() - 1
}

///|
fn td_measure(src : String) -> Value {
  match parse_expr_source("td", src) {
    Err(_) => VMissing
    Ok(e) =>
      match eval_expr(td_ctx("td"), e, Map([])) {
        Ok(v) => v
        Err(_) => VMissing
      }
  }
}

///|
fn td_cell_ok(v : Value) -> TableCell {
  { state: DSValid, value: Some(v), reason: "" }
}

///|
fn td_cell_missing() -> TableCell {
  { state: DSMissing, value: None, reason: "缺测(_)" }
}

///|
fn td_cell_unselected(v : Value) -> TableCell {
  { state: DSUnselected, value: Some(v), reason: "未满足约束" }
}

///|
fn td_manual_table() -> TableData {
  let m1 = td_measure("2.417 +/- 0.037 g/cm^3")
  let m2 = td_measure("3.111 +/- 0.024 g/cm^3")
  let m3 = td_measure("9.999 +/- 0.111 g/cm^3")
  let title_special = "位置 & % _ # { } ~ ^ \\"
  {
    domain_name: "n",
    row_keys: ["1", "2", "3", "4"],
    source: "table[...]",
    title: "",
    columns: [
      {
        key: "n",
        name: "n",
        source: "n",
        constraint: "",
        unit: "",
        hidden: false,
        cells: [
          td_cell_ok(VInt(1L)),
          td_cell_ok(VInt(2L)),
          td_cell_ok(VInt(3L)),
          td_cell_ok(VInt(4L)),
        ],
        title: "",
        format: "auto",
        align: "auto",
      },
      {
        key: "c1",
        name: "x[n]",
        source: "x[n]",
        constraint: "x[n] < 100",
        unit: "",
        hidden: false,
        cells: [
          td_cell_ok(VInt(10L)),
          td_cell_ok(VInt(20L)),
          td_cell_ok(VInt(30L)),
          td_cell_unselected(VInt(102L)),
        ],
        title: title_special,
        format: "auto",
        align: "auto",
      },
      {
        key: "c2",
        name: "y[n]",
        source: "y[n]",
        constraint: "",
        unit: "g/cm^3",
        hidden: false,
        cells: [
          td_cell_ok(m1),
          td_cell_missing(),
          td_cell_ok(m2),
          td_cell_unselected(m3),
        ],
        title: "",
        format: "auto",
        align: "auto",
      },
      {
        key: "h",
        name: "隐藏列",
        source: "n*1000",
        constraint: "",
        unit: "",
        hidden: true,
        cells: [
          td_cell_ok(VInt(1000L)),
          td_cell_ok(VInt(2000L)),
          td_cell_ok(VInt(3000L)),
          td_cell_ok(VInt(4000L)),
        ],
        title: "",
        format: "auto",
        align: "auto",
      },
    ],
  }
}

// ======================= 表格核心 =======================

///|
test "r2 table: 范围定义域与逐列求值(无约束)" {
  let ctx = td_ctx("t0")
  let node : TableNode = {
    domain_text: "n in 1..5",
    domain_line: 1,
    columns: [
      td_col("c1", "n*n", None, 2, 3),
      td_col("c2", "n", None, 3, 3),
      td_col("c3", "7", None, 4, 3),
    ],
    raw: "raw",
  }
  let t = td_table_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(t.domain_name, "n")
  assert_eq(t.row_keys.join(","), "1,2,3,4,5")
  assert_eq(t.columns.length(), 4)
  assert_eq(t.columns[1].name, "n*n")
  assert_eq(t.columns[1].key, "c1")
  assert_eq(td_real_of(t.columns[1].cells[0].value), 1.0)
  assert_eq(td_real_of(t.columns[1].cells[4].value), 25.0)
  for i in 0..<5 {
    assert_eq(display_state_key(t.columns[1].cells[i].state), "valid")
    assert_eq(td_real_of(t.columns[3].cells[i].value), 7.0)
  }
  assert_eq(t.columns[1].align, "right")
  assert_eq(t.columns[0].align, "right")
  let js = value_to_json(VTable(t)).stringify()
  assert_true(js.contains("\"domain\":\"n\""))
  assert_true(js.contains("\"rowKeys\":[\"1\",\"2\",\"3\",\"4\",\"5\"]"))
  assert_true(js.contains("\"format\":\"auto\""))
  assert_true(js.contains("\"align\":\"right\""))
  assert_true(js.contains("\"state\":\"valid\""))
}

///|
test "r2 table: 约束状态/未选中保留原值/广播" {
  if !td_a_syntax_ready() {
    println("SKIP(r2-d): 约束用例等待 A 的比较/布尔语法合入")
    return
  }
  let ctx = td_ctx("t1")
  let node : TableNode = {
    domain_text: "n in 1..5",
    domain_line: 1,
    columns: [
      td_col("c1", "n*n", Some("n < 4"), 2, 3),
      td_col("c2", "n", None, 3, 3),
      td_col("c3", "7", None, 4, 3),
    ],
    raw: "raw",
  }
  let t = td_table_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(t.domain_name, "n")
  assert_eq(t.row_keys.join(","), "1,2,3,4,5")
  // 定义域列 + 3 个输入列
  assert_eq(t.columns.length(), 4)
  assert_eq(t.columns[0].key, "n")
  assert_eq(t.columns[0].cells.length(), 5)
  assert_eq(td_real_of(t.columns[0].cells[0].value), 1.0)
  assert_eq(td_real_of(t.columns[0].cells[4].value), 5.0)
  // n*n
  assert_eq(t.columns[1].name, "n*n")
  assert_eq(t.columns[1].constraint, "n < 4")
  assert_eq(t.columns[1].key, "c1")
  assert_eq(td_real_of(t.columns[1].cells[0].value), 1.0)
  assert_eq(td_real_of(t.columns[1].cells[3].value), 16.0)
  assert_eq(td_real_of(t.columns[1].cells[4].value), 25.0)
  // 约束 false 的行:保留原值、unselected、reason 非空
  assert_eq(display_state_key(t.columns[1].cells[0].state), "valid")
  assert_eq(display_state_key(t.columns[1].cells[2].state), "valid")
  assert_eq(display_state_key(t.columns[1].cells[3].state), "unselected")
  assert_eq(display_state_key(t.columns[1].cells[4].state), "unselected")
  assert_eq(td_real_of(t.columns[1].cells[4].value), 25.0)
  assert_true(t.columns[1].cells[4].reason.contains("未满足约束"))
  assert_true(t.columns[1].cells[4].reason.contains("n < 4"))
  // 广播常量列
  for i in 0..<5 {
    assert_eq(td_real_of(t.columns[3].cells[i].value), 7.0)
    assert_eq(display_state_key(t.columns[3].cells[i].state), "valid")
  }
  // 自动对齐:数值列 right
  assert_eq(t.columns[1].align, "right")
  assert_eq(t.columns[0].align, "right")
  // JSON 形状保留旧字段 + 追加字段
  let js = value_to_json(VTable(t)).stringify()
  assert_true(js.contains("\"domain\":\"n\""))
  assert_true(js.contains("\"rowKeys\":[\"1\",\"2\",\"3\",\"4\",\"5\"]"))
  assert_true(js.contains("\"format\":\"auto\""))
  assert_true(js.contains("\"align\":\"right\""))
  assert_true(js.contains("\"state\":\"unselected\""))
  assert_true(js.contains("\"state\":\"valid\""))
}

///|
test "r2 table: 非序数域/重复域值按位置区分但保留原值" {
  if !td_a_syntax_ready() || !td_b_arrays_ready() {
    println("SKIP(r2-d): 花括号非序数域用例等待 A/B(数组字面量求值)合入")
    return
  }
  // {1,1,2}:重复值 key 追加 #位置,绑定值仍是原值
  let ctx = td_ctx("t2")
  let dup : TableNode = {
    domain_text: "t in {1,1,2}",
    domain_line: 1,
    columns: [td_col("c1", "t*10", None, 2, 3)],
    raw: "",
  }
  let t = td_table_of(r2_eval_table(ctx, dup, td_s(), Map([])))
  assert_eq(t.row_keys.join(","), "1#1,1#2,2")
  assert_eq(td_real_of(t.columns[0].cells[0].value), 1.0)
  assert_eq(td_real_of(t.columns[0].cells[1].value), 1.0)
  assert_eq(td_real_of(t.columns[0].cells[2].value), 2.0)
  assert_eq(td_real_of(t.columns[1].cells[0].value), 10.0)
  assert_eq(td_real_of(t.columns[1].cells[1].value), 10.0)
  assert_eq(td_real_of(t.columns[1].cells[2].value), 20.0)
  // 非序数实数域:按当前值驱动公式,不把实数当数组下标
  let real : TableNode = {
    domain_text: "t in {0.1,0.2,0.5}",
    domain_line: 1,
    columns: [td_col("c1", "t*2", None, 2, 3)],
    raw: "",
  }
  let t2 = td_table_of(r2_eval_table(ctx, real, td_s(), Map([])))
  assert_eq(t2.row_keys.join(","), "0.1,0.2,0.5")
  assert_eq(t2.columns.length(), 2)
  assert_true(td_close(td_real_of(t2.columns[1].cells[0].value), 0.2))
  assert_true(td_close(td_real_of(t2.columns[1].cells[1].value), 0.4))
  assert_true(td_close(td_real_of(t2.columns[1].cells[2].value), 1.0))
  // key 稳定:再次求值得到相同 row_keys
  let t3 = td_table_of(r2_eval_table(ctx, real, td_s(), Map([])))
  assert_eq(t3.row_keys.join(","), t2.row_keys.join(","))
}

///|
test "r2 table: 显式缺测/短列尾留白不压缩;缺测优先于约束未选中" {
  if !td_a_syntax_ready() {
    println("SKIP(r2-d): 短列+约束用例等待 A 的比较/布尔语法合入")
    return
  }
  let ctx = td_ctx("t3")
  let node : TableNode = {
    domain_text: "n in 1..5",
    domain_line: 1,
    columns: [
      td_col("c1", "_", None, 2, 3),
      td_col("c2", "each[i*10, i, 3]", None, 3, 3),
      td_col("c3", "each[i*10, i, 3]", Some("n < 3"), 4, 3),
      td_col("c4", "5", None, 5, 3),
    ],
    raw: "",
  }
  let t = td_table_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(t.row_keys.length(), 5)
  // 显式 _ 列:全 missing,无 value
  for i in 0..<5 {
    assert_eq(display_state_key(t.columns[1].cells[i].state), "missing")
    assert_true(t.columns[1].cells[i].value is None)
    assert_eq(display_state_key(t.columns[4].cells[i].state), "valid")
    assert_eq(td_real_of(t.columns[4].cells[i].value), 5.0)
  }
  // 短列(3 项)按位置对齐前 3 行;第 4、5 行留白,不压缩
  assert_eq(td_real_of(t.columns[2].cells[0].value), 10.0)
  assert_eq(td_real_of(t.columns[2].cells[2].value), 30.0)
  assert_eq(display_state_key(t.columns[2].cells[2].state), "valid")
  assert_eq(display_state_key(t.columns[2].cells[3].state), "missing")
  assert_eq(display_state_key(t.columns[2].cells[4].state), "missing")
  assert_true(t.columns[2].cells[4].value is None)
  assert_true(t.columns[2].cells[4].reason.contains("短列尾"))
  // 短列 + 约束:第 3 行 unselected(保留 30),第 4/5 行仍是 missing(不因约束 false 变成未选中)
  assert_eq(display_state_key(t.columns[3].cells[0].state), "valid")
  assert_eq(td_real_of(t.columns[3].cells[0].value), 10.0)
  assert_eq(display_state_key(t.columns[3].cells[1].state), "valid")
  assert_eq(display_state_key(t.columns[3].cells[2].state), "unselected")
  assert_eq(td_real_of(t.columns[3].cells[2].value), 30.0)
  assert_eq(display_state_key(t.columns[3].cells[3].state), "missing")
  assert_eq(display_state_key(t.columns[3].cells[4].state), "missing")
  // 整列长度不变
  for col in t.columns {
    assert_eq(col.cells.length(), 5)
  }
}

///|
test "r2 table: 列向量按原行键对齐,筛选空位留白不压缩" {
  // 直接构造 B 的 ArrayData 形状:行键 1,3,4(模拟按原键筛选/子数组)
  let ctx = td_ctx("t4")
  ctx.env["v"] = VArray({
    data: [VInt(10L), VInt(30L), VInt(40L)],
    shape: [3],
    row_keys: ["1", "3", "4"],
    source: "v",
    cleared: false,
    proto: None,
  })
  let node : TableNode = {
    domain_text: "n in 1..4",
    domain_line: 1,
    columns: [td_col("c1", "v", None, 2, 3)],
    raw: "",
  }
  let t = td_table_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(t.row_keys.join(","), "1,2,3,4")
  assert_eq(display_state_key(t.columns[1].cells[0].state), "valid")
  assert_eq(td_real_of(t.columns[1].cells[0].value), 10.0)
  assert_eq(display_state_key(t.columns[1].cells[1].state), "missing")
  assert_eq(display_state_key(t.columns[1].cells[2].state), "valid")
  assert_eq(td_real_of(t.columns[1].cells[2].value), 30.0)
  assert_eq(display_state_key(t.columns[1].cells[3].state), "valid")
  assert_eq(td_real_of(t.columns[1].cells[3].value), 40.0)
  // 未匹配的行键保留缺测,不把第 3 个元素压到第 2 行
  assert_eq(t.columns[1].cells.length(), 4)
}

///|
test "r2 table: 独立遍历与表格行键无交集必须报错定位列" {
  let ctx = td_ctx("t5")
  ctx.env["w"] = VArray({
    data: [VInt(5L), VInt(6L)],
    shape: [2],
    row_keys: ["a", "b"],
    source: "w",
    cleared: false,
    proto: None,
  })
  let node : TableNode = {
    domain_text: "n in 1..3",
    domain_line: 1,
    columns: [td_col("c1", "w", None, 3, 3)],
    raw: "",
  }
  let d = td_diag_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("独立遍历无法对齐"))
  assert_true(d.message.contains("w"))
  assert_eq(d.line, 3)
  assert_eq(d.col_start, 3)
  assert_true(d.hint.contains("行键"))
}

///|
test "r2 table: 约束不是 Bool 报错并带行列" {
  if !td_a_syntax_ready() {
    println("SKIP(r2-d): 约束非 Bool 用例等待 A 的比较/布尔语法合入")
    return
  }
  let ctx = td_ctx("t6")
  let node : TableNode = {
    domain_text: "n in 1..3",
    domain_line: 1,
    columns: [td_col("c1", "n", Some("n + 1"), 2, 3)],
    raw: "",
  }
  let d = td_diag_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("约束必须返回 true 或 false"))
  assert_true(d.message.contains("表格第 1 行"))
  assert_true(d.message.contains("n=1"))
  assert_eq(d.line, 2)
  assert_eq(d.col_start, 3)
}

///|
test "r2 table: 拼错变量/除零/量纲错误定位到行列且不吞" {
  // 拼错变量:逐行求值,错误应指向列所在行与列
  let ctx = td_ctx("t7")
  let node : TableNode = {
    domain_text: "n in 1..3",
    domain_line: 1,
    columns: [
      td_col("c1", "n", None, 2, 3),
      td_col("c2", "z[n]", None, 3, 3),
    ],
    raw: "",
  }
  let d = td_diag_of(r2_eval_table(ctx, node, td_s(), Map([])))
  assert_eq(d.code, "undefined")
  assert_true(d.message.contains("表格第 1 行"))
  assert_true(d.message.contains("n=1"))
  assert_true(d.message.contains("z[n]"))
  assert_true(d.message.contains("未定义"))
  assert_eq(d.line, 3)
  assert_eq(d.col_start, 3)
  assert_eq(d.cell, "t7")
  // 除零:第 2 行 (n=1) 触发
  let ctx2 = td_ctx("t8")
  let node2 : TableNode = {
    domain_text: "n in 0..2",
    domain_line: 1,
    columns: [td_col("c1", "1/n", None, 2, 3)],
    raw: "",
  }
  let d2 = td_diag_of(r2_eval_table(ctx2, node2, td_s(), Map([])))
  assert_eq(d2.code, "domain")
  assert_true(d2.message.contains("第 1 行"))
  assert_true(d2.message.contains("n=0"))
  assert_true(d2.message.contains("除零"))
  assert_eq(d2.line, 2)
  // 量纲错误:整体求值的列,同样定位列
  let ctx3 = td_ctx("t9")
  let node3 : TableNode = {
    domain_text: "n in 1..2",
    domain_line: 1,
    columns: [td_col("c1", "1 m + 2 s", None, 4, 5)],
    raw: "",
  }
  let d3 = td_diag_of(r2_eval_table(ctx3, node3, td_s(), Map([])))
  assert_eq(d3.code, "dimension")
  assert_true(d3.message.contains("c1") || d3.message.contains("1 m + 2 s"))
  assert_true(d3.message.contains("量纲"))
  // 列源文从第 5 列开始;"1 m + 2 s" 里的 '+' 偏移 5 → 单元格第 9 列
  assert_eq(d3.line, 4)
  assert_eq(d3.col_start, 9)
  // 约束里拼错变量(A 的比较/布尔语法合入后可用)
  if td_a_syntax_ready() {
    let ctx4 = td_ctx("t10")
    let node4 : TableNode = {
      domain_text: "n in 1..2",
      domain_line: 1,
      columns: [td_col("c1", "n", Some("zz < 2"), 2, 3)],
      raw: "",
    }
    let d4 = td_diag_of(r2_eval_table(ctx4, node4, td_s(), Map([])))
    assert_eq(d4.code, "undefined")
    // 约束不引用域变量 → 整体求值一次,错误是列级(所有行同错):定位到约束所在列行
    assert_true(d4.message.contains("列「n」"))
    assert_true(d4.message.contains("约束"))
    assert_true(d4.message.contains("zz"))
    assert_eq(d4.line, 2)
  }
}

///|
test "r2 table: 首行定义域语法/集合类型错误" {
  let ctx = td_ctx("t11")
  let bad1 : TableNode = {
    domain_text: "1..12",
    domain_line: 2,
    columns: [td_col("c1", "n", None, 3, 3)],
    raw: "",
  }
  let d1 = td_diag_of(r2_eval_table(ctx, bad1, td_s(), Map([])))
  assert_eq(d1.code, "syntax")
  assert_eq(d1.line, 2)
  assert_true(d1.message.contains("首行"))
  let bad2 : TableNode = {
    domain_text: "n in 5",
    domain_line: 1,
    columns: [td_col("c1", "n", None, 2, 3)],
    raw: "",
  }
  let d2 = td_diag_of(r2_eval_table(ctx, bad2, td_s(), Map([])))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("定义域"))
  // 空的输入列列表:仅定义域列也是合法表格
  let ok : TableNode = {
    domain_text: "n in 1..2",
    domain_line: 1,
    columns: [],
    raw: "",
  }
  let t = td_table_of(r2_eval_table(ctx, ok, td_s(), Map([])))
  assert_eq(t.columns.length(), 1)
  assert_eq(t.row_keys.join(","), "1,2")
}

// ======================= 表格 LaTeX =======================

///|
test "r2 table latex: 自动表头/单位/误差/精度/对齐/转义" {
  let t = td_manual_table()
  let latex = r2_table_latex(t, r2_latex_options_default())
  // 基本环境与列对齐(n/x、y 都是数值 → r)
  assert_true(latex.starts_with("\\begin{tabular}{rrr}\n"))
  assert_true(latex.ends_with("\\end{tabular}"))
  // 隐藏列整列不输出
  assert_true(!latex.contains("隐藏列"))
  assert_true(!latex.contains("1000"))
  assert_true(!latex.contains("4000"))
  // 表头:自动列名 + 转义(位置 & % _ # { } ~ ^ \)
  assert_true(latex.contains("\\textbf{n}"))
  assert_true(latex.contains("\\textbf{位置 \\& \\% \\_ \\# \\{ \\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{}}"))
  // 单位进表头 + 测量值单位
  assert_true(latex.contains("\\textbf{y[n]} (\\(\\mathrm{g/cm^{3}}\\))"))
  assert_true(latex.contains("$(2.417 \\pm 0.037)\\,\\mathrm{g/cm^{3}}$"))
  assert_true(latex.contains("$(3.111 \\pm 0.024)\\,\\mathrm{g/cm^{3}}$"))
  // 缺测/未选中:空单元格,不输出数值、不输出颜色命令、不删行
  assert_true(!latex.contains("102"))
  assert_true(!latex.contains("9.999"))
  assert_true(!latex.contains("\\color"))
  assert_true(!latex.contains("\\textcolor"))
  let lines = latex.split("\n")
  let mut row_lines = 0
  for line in lines {
    let trimmed = line.trim().to_owned()
    if trimmed.ends_with("\\\\") && !trimmed.starts_with("\\begin") &&
      !trimmed.starts_with("\\end") && !trimmed.starts_with("\\hline") {
      row_lines += 1
      // 可见列 3 → 每行恰有 2 个 " & " 分隔符(表头转义的 \& 不算;首格为空时行以 " & " 开头)
      assert_eq(td_sep_count(line.to_owned()), 2)
    }
  }
  // 1 行表头 + 4 行数据,缺测/未选中行仍在
  assert_eq(row_lines, 5)
  // 缺测行 / 未选中行仍在,且对应位置为空
  assert_true(latex.contains("\n$2$ & $20$ &  \\\\\n"))
  assert_true(latex.contains("\n$4$ &  &  \\\\\n"))
  // 行键顺序不变
  assert_true(latex.contains("\n$1$ & $10$ & $(2.417"))
  assert_true(latex.contains("\n$3$ & $30$ & $(3.111"))
}

///|
test "r2 table latex: 隐藏列/自定义标题/格式/对齐/误差位数选项" {
  let t = td_manual_table()
  let opts = r2_latex_options_default()
  opts.hidden = ["n"]
  opts.titles = {"c1": "位置 x", "c2": "密度"}
  opts.formats = {"c2": "fixed:2"}
  opts.align = {"c2": "center"}
  opts.uncertainty_digits = 1
  let latex = r2_table_latex(t, opts)
  // 隐藏 n 后仍有 4 行数据 + 表头;列数 2 → 每行 1 个分隔符
  assert_true(!latex.contains("\\textbf{n}"))
  assert_true(latex.contains("\\textbf{位置 x}"))
  assert_true(latex.contains("\\textbf{密度} (\\(\\mathrm{g/cm^{3}}\\))"))
  // 对齐:n 已隐藏;c1 自动 r, c2 center→c
  assert_true(latex.starts_with("\\begin{tabular}{rc}\n"))
  let lines = latex.split("\n")
  let mut row_lines = 0
  for line in lines {
    let trimmed = line.trim().to_owned()
    if trimmed.ends_with("\\\\") && !trimmed.starts_with("\\begin") &&
      !trimmed.starts_with("\\end") && !trimmed.starts_with("\\hline") {
      row_lines += 1
      assert_eq(td_sep_count(line.to_owned()), 1)
    }
  }
  assert_eq(row_lines, 5)
  // fixed:2 覆盖测量量显示:中心与误差均 2 位小数
  assert_true(latex.contains("$(2.42 \\pm 0.04)\\,\\mathrm{g/cm^{3}}$"))
  // 标题里没有 n 列;数值 102/9.999 仍不输出
  assert_true(!latex.contains("102"))
  assert_true(!latex.contains("9.999"))
  // 原始 TableData 未被修改(导出选项只是显示层覆盖)
  assert_eq(t.columns[0].hidden, false)
  assert_eq(t.columns[1].title, "位置 & % _ # { } ~ ^ \\")
  // 再导出默认选项不应继承上次覆盖
  let plain = r2_table_latex(t, r2_latex_options_default())
  assert_true(plain.starts_with("\\begin{tabular}{rrr}\n"))
  // 列自带的自定义标题仍在;上次选项的 "位置 x" 不残留、不隐藏 n
  assert_true(plain.contains("\\textbf{位置 \\&"))
  assert_true(!plain.contains("位置 x"))
  assert_true(plain.contains("\\textbf{n}"))
}

///|
test "r2 table latex: 每种列格式与全部隐藏" {
  let t = td_manual_table()
  let opts = r2_latex_options_default()
  opts.formats = {"c1": "fixed:0", "c2": "sci", "n": "sig:2"}
  opts.uncertainty_digits = 2
  let latex = r2_table_latex(t, opts)
  // c1=10/20/30 → fixed:0 整数
  assert_true(latex.contains("\n$1$ & $10$ & "))
  // c2 测量量 sci:2.417±0.037 → 2.42 x 10^0? mantissa (2.42 \pm 0.04) \times 10^{0}
  assert_true(latex.contains("\\times 10^{0}"))
  // sig:2 对整数 n 无影响(仍是 1..4)
  assert_true(latex.contains("\\textbf{n}"))
  // 全部隐藏 → 仅注释,无 tabular,不输出任何数据
  let all = r2_latex_options_default()
  all.hidden = ["n", "x[n]", "y[n]", "隐藏列"]
  let empty = r2_table_latex(t, all)
  assert_true(empty.contains("所有列均已隐藏"))
  assert_true(!empty.contains("\\begin{tabular}"))
  assert_true(!empty.contains("&"))
  assert_true(!empty.contains("102"))
}

///|
test "r2 table latex: 真实求值表格导出(隐藏 n 仍保留全部行与缺测空位)" {
  if !td_a_syntax_ready() {
    println("SKIP(r2-d): 真实表格约束导出用例等待 A 的比较/布尔语法合入")
    return
  }
  let ctx = td_ctx("t12")
  let node : TableNode = {
    domain_text: "n in 1..5",
    domain_line: 1,
    columns: [
      td_col("c1", "n*10", Some("n < 5"), 2, 3),
      td_col("c2", "_", None, 3, 3),
      td_col("c3", "each[i, i, 3]", None, 4, 3),
    ],
    raw: "",
  }
  let t = td_table_of(r2_eval_table(ctx, node, td_s(), Map([])))
  let opts = r2_latex_options_default()
  opts.hidden = ["n"]
  let latex = r2_table_latex(t, opts)
  assert_true(!latex.contains("\\textbf{n}"))
  let lines = latex.split("\n")
  let mut data_lines = 0
  for line in lines {
    let trimmed = line.trim().to_owned()
    if trimmed.ends_with("\\\\") && !trimmed.starts_with("\\textbf") {
      data_lines += 1
      // 可见列: n*10, _, each(i) → 2 个分隔符
      assert_eq(td_sep_count(line.to_owned()), 2)
    }
  }
  assert_eq(data_lines, 5)
  // 第 5 行 n*10 约束 false → 空;c2 全缺测 → 空;c3 短列第 4/5 行空
  assert_true(latex.contains("\n &  &  \\\\\n"))
  // 第 1..3 行:c1 有效, c2 空, c3 有效
  assert_true(latex.contains("\n$10$ &  & $1$ \\\\\n"))
  assert_true(latex.contains("\n$30$ &  & $3$ \\\\\n"))
  // 第 4 行 c1 有效(40), c3 短列尾空
  assert_true(latex.contains("\n$40$ &  &  \\\\\n"))
  // 不可见数值 50 不输出(第 5 行 c1=50 未选中)
  assert_true(!latex.contains("50"))
}

// ======================= 散点图核心 =======================

///|
test "r2 scatter: 手动点初始化与自动范围/键" {
  let ctx = td_ctx("s1")
  let arg = td_pairs([
    td_pair(td_int(1L), td_int(2L)),
    td_pair(td_int(2L), td_int(4L)),
    td_pair(td_int(3L), td_int(9L)),
  ])
  let c = td_chart_of(r2_eval_scatter(ctx, [arg], td_s(), Map([])))
  assert_eq(c.mode, "manual")
  assert_eq(c.points.length(), 3)
  assert_eq(c.points[0].key, "p1")
  assert_eq(c.points[2].key, "p3")
  assert_eq(td_real_of(Some(c.points[0].x)), 1.0)
  assert_eq(td_real_of(Some(c.points[0].y)), 2.0)
  assert_eq(td_real_of(Some(c.points[2].x)), 3.0)
  assert_eq(td_real_of(Some(c.points[2].y)), 9.0)
  assert_eq(c.points[0].source, "manual")
  assert_eq(c.skipped_count, 0)
  assert_eq(c.x_min, Some(1.0))
  assert_eq(c.x_max, Some(3.0))
  assert_eq(c.y_min, Some(2.0))
  assert_eq(c.y_max, Some(9.0))
  // 空手动图(scatter[] / 空数组)
  let c0 = td_chart_of(r2_eval_scatter(ctx, [], td_s(), Map([])))
  assert_eq(c0.mode, "manual")
  assert_eq(c0.points.length(), 0)
  assert_true(c0.x_min is None)
  // JSON 新字段
  let js = value_to_json(VChart(c)).stringify()
  assert_true(js.contains("\"mode\":\"manual\""))
  assert_true(js.contains("\"xMin\":1"))
  assert_true(js.contains("\"yMax\":9"))
  assert_true(js.contains("\"xUnit\":\"\""))
  assert_true(js.contains("\"skipped\":[]"))
  assert_true(js.contains("\"kind\":\"measure\"") || js.contains("\"kind\":\"int\""))
}

///|
test "r2 scatter: 手动点横纵不同量纲允许、同轴统一量纲可换算" {
  let ctx = td_ctx("s2")
  let arg = td_pairs([
    td_pair(td_expr("1 m"), td_expr("2 s")),
    td_pair(td_expr("300 cm"), td_expr("4000 ms")),
  ])
  let c = td_chart_of(r2_eval_scatter(ctx, [arg], td_s(), Map([])))
  assert_eq(c.points.length(), 2)
  assert_eq(c.x_unit, "m")
  assert_eq(c.y_unit, "s")
  assert_true(td_close(c.x_max.unwrap_or(0.0), 3.0))
  assert_true(td_close(c.y_max.unwrap_or(0.0), 4.0))
  assert_true(td_close(c.x_min.unwrap_or(0.0), 1.0))
  assert_true(td_close(c.y_min.unwrap_or(0.0), 2.0))
}

///|
test "r2 scatter: 同轴量纲不兼容/非法坐标/缺测点/参数个数错误" {
  // 横轴:首个点 m,第二个点 s → 量纲不一致
  let ctx = td_ctx("s3")
  let arg = td_pairs([
    td_pair(td_expr("1 m"), td_expr("2 s")),
    td_pair(td_expr("3 s"), td_expr("4 m")),
  ])
  let d = td_diag_of(r2_eval_scatter(ctx, [arg], td_s(), Map([])))
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("横轴量纲不一致"))
  // 纵轴不兼容
  let arg2 = td_pairs([
    td_pair(td_expr("1 m"), td_expr("2 s")),
    td_pair(td_expr("3 m"), td_expr("4 m")),
  ])
  let d2 = td_diag_of(r2_eval_scatter(ctx, [arg2], td_s(), Map([])))
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("纵轴量纲不一致"))
  // 非法坐标:布尔不能作坐标
  let arg3 = td_pairs([td_pair(td_bool(true), td_int(2L))])
  let d3 = td_diag_of(r2_eval_scatter(ctx, [arg3], td_s(), Map([])))
  assert_eq(d3.code, "params")
  assert_true(d3.message.contains("横轴坐标必须是数值或测量量"))
  // 手动点缺测 → 报错(手动点不自动跳过)
  let arg4 = td_pairs([td_pair(EMissing(td_s()), td_int(2L))])
  let d4 = td_diag_of(r2_eval_scatter(ctx, [arg4], td_s(), Map([])))
  assert_eq(d4.code, "domain")
  assert_true(d4.message.contains("含缺测"))
  // 坐标对元素数不对
  let arg5 = EArray([EArray([td_int(1L)], td_s())], td_s())
  let d5 = td_diag_of(r2_eval_scatter(ctx, [arg5], td_s(), Map([])))
  assert_eq(d5.code, "params")
  assert_true(d5.message.contains("恰好有 2 个坐标"))
  // 参数个数错误(2 个)
  let d6 = td_diag_of(r2_eval_scatter(ctx, [td_int(1L), td_int(2L)], td_s(), Map([])))
  assert_eq(d6.code, "params")
  assert_true(d6.message.contains("1 个参数") || d6.message.contains("3 个参数"))
}

///|
test "r2 scatter 公式模式: 范围选集按同一行键成对求值" {
  let ctx = td_ctx("s4")
  let xexpr = EVar("n", td_s())
  let yexpr = EBinop("*", EVar("n", td_s()), EVar("n", td_s()), td_s())
  let sel = EIter("n", ERange(td_int(1L), td_int(5L), None, td_s()), td_s())
  let c = td_chart_of(r2_eval_scatter(ctx, [xexpr, yexpr, sel], td_s(), Map([])))
  assert_eq(c.mode, "formula")
  assert_eq(c.points.length(), 5)
  assert_eq(c.skipped_count, 0)
  assert_eq(c.x_label, "n")
  assert_eq(c.y_label, "n * n")
  assert_eq(c.x_expr, "n")
  assert_eq(c.y_expr, "n * n")
  assert_eq(c.selection, "n in 1..5")
  assert_eq(c.points[0].key, "1")
  assert_eq(c.points[4].key, "5")
  assert_eq(td_real_of(Some(c.points[0].x)), 1.0)
  assert_eq(td_real_of(Some(c.points[0].y)), 1.0)
  assert_eq(td_real_of(Some(c.points[4].x)), 5.0)
  assert_eq(td_real_of(Some(c.points[4].y)), 25.0)
  assert_eq(c.x_min, Some(1.0))
  assert_eq(c.x_max, Some(5.0))
  assert_eq(c.y_min, Some(1.0))
  assert_eq(c.y_max, Some(25.0))
  assert_true(c.title.contains("n * n"))
}

///|
test "r2 scatter 公式模式: 花括号非序数选集(cos/sin 4 点)" {
  let ctx = td_ctx("s5")
  let xexpr = ECall("cos", [EVar("t", td_s())], td_s())
  let yexpr = ECall("sin", [EVar("t", td_s())], td_s())
  let coll = EArray([
    ELitReal(0.0, "0", td_s()),
    ELitReal(1.0, "1", td_s()),
    ELitReal(2.0, "2", td_s()),
    ELitReal(3.0, "3", td_s()),
  ], td_s())
  let sel = EIter("t", coll, td_s())
  let c = td_chart_of(r2_eval_scatter(ctx, [xexpr, yexpr, sel], td_s(), Map([])))
  assert_eq(c.points.length(), 4)
  assert_eq(c.points[0].key, "0")
  assert_eq(c.points[3].key, "3")
  assert_true(td_close(td_real_of(Some(c.points[0].x)), 1.0))
  assert_true(td_close(td_real_of(Some(c.points[0].y)), 0.0))
  assert_true(td_close(td_real_of(Some(c.points[1].x)), @math.cos(1.0)))
  assert_true(td_close(td_real_of(Some(c.points[1].y)), @math.sin(1.0)))
  assert_eq(c.skipped_count, 0)
}

///|
test "r2 scatter 公式模式: 选集表达式错误/坐标类型错误/轴量纲不一致" {
  // 选集不是 `n in ...`
  let ctx = td_ctx("s6")
  let d0 = td_diag_of(
    r2_eval_scatter(ctx, [td_int(1L), td_int(2L), td_int(3L)], td_s(), Map([])),
  )
  assert_eq(d0.code, "params")
  assert_true(d0.message.contains("选集必须写成"))
  // 纵轴拼错变量:错误带数据点与行键信息,保留原 code
  let xexpr = EVar("n", td_s())
  let yexpr = EVar("zzz", td_s())
  let sel = EIter("n", ERange(td_int(1L), td_int(2L), None, td_s()), td_s())
  let d1 = td_diag_of(r2_eval_scatter(ctx, [xexpr, yexpr, sel], td_s(), Map([])))
  assert_eq(d1.code, "undefined")
  assert_true(d1.message.contains("散点第 1 个数据点"))
  assert_true(d1.message.contains("n=1"))
  assert_true(d1.message.contains("纵轴"))
  assert_true(d1.message.contains("zzz"))
  // 纵轴不是数值:布尔
  let d2 = td_diag_of(
    r2_eval_scatter(ctx, [EVar("n", td_s()), td_bool(true), sel], td_s(), Map([])),
  )
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("纵轴坐标必须是数值或测量量"))
  assert_true(d2.message.contains("n=1"))
  // 横轴逐行量纲不一致:第 1 行无量纲,第 2 行 @m
  let coll2 = EArray([td_int(1L), td_expr("2 m")], td_s())
  let sel2 = EIter("t", coll2, td_s())
  let d3 = td_diag_of(
    r2_eval_scatter(ctx, [EVar("t", td_s()), EVar("t", td_s()), sel2], td_s(), Map([])),
  )
  assert_eq(d3.code, "dimension")
  assert_true(d3.message.contains("横轴量纲不一致"))
  assert_true(d3.message.contains("t=2"))
}

///|
test "r2 scatter 公式模式: 已定义迭代器作为选集(VVar/VIter 路径)" {
  // 不用 EIter:选集是已定义迭代器的变量名 → 用 VIter 的 name/items
  let ctx = td_ctx("s7")
  let items : Array[IterItem] = [
    { value: VInt(2L), key: "k2", position: 1 },
    { value: VInt(4L), key: "k4", position: 2 },
  ]
  ctx.env["it"] = VIter({ name: "q", items, source: "q in 1..2" })
  let xexpr = EVar("q", td_s())
  let yexpr = EBinop("*", EVar("q", td_s()), EVar("q", td_s()), td_s())
  let c = td_chart_of(
    r2_eval_scatter(ctx, [xexpr, yexpr, EVar("it", td_s())], td_s(), Map([])),
  )
  assert_eq(c.points.length(), 2)
  assert_eq(c.points[0].key, "k2")
  assert_eq(c.points[1].key, "k4")
  assert_eq(td_real_of(Some(c.points[0].x)), 2.0)
  assert_eq(td_real_of(Some(c.points[1].y)), 16.0)
}

// ======================= 真实内核端到端(A/B 合入后执行) =======================

///|
fn td_json_object(s : String) -> Map[String, @json.Json] raise {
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
fn td_jstr(m : Map[String, @json.Json], key : String) -> String raise {
  match m.get(key) {
    Some(@json.Json::String(s)) => s
    _ => {
      fail("JSON 缺少字符串字段 " + key)
      ""
    }
  }
}

///|
fn td_jarr(m : Map[String, @json.Json], key : String) -> Array[@json.Json] raise {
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
  if !td_a_syntax_ready() || !td_b_arrays_ready() {
    println("SKIP(r2-d): 真实内核 table 端到端等待 A/B 合入")
    return
  }
  let xsrc = "x = {10,20,30,40,50,60,70,80,90,95,99,102}"
  let ysrc = "y = {1,2,3,_,5,6,7,8,9,10,11,12}"
  let tsrc = "table[\n  n in 1..12\n  x[n], x[n] < 100\n  y[n]\n  x[n]/10\n]"
  let out = td_run([("x", xsrc), ("y", ysrc), ("tbl", tsrc)])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 3)
  let t = td_table_val(out.results[2].value)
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
  assert_eq(td_real_of(t.columns[1].cells[11].value), 102.0)
  assert_true(t.columns[1].cells[11].reason.contains("x[n] < 100"))
  assert_eq(display_state_key(t.columns[2].cells[11].state), "valid")
  assert_eq(td_real_of(t.columns[2].cells[11].value), 12.0)
  // 第 4 行 y[n] 缺测、第 5 行 y[n]=5
  assert_eq(display_state_key(t.columns[2].cells[3].state), "missing")
  assert_true(t.columns[2].cells[3].value is None)
  assert_eq(display_state_key(t.columns[2].cells[4].state), "valid")
  assert_eq(td_real_of(t.columns[2].cells[4].value), 5.0)
  // x[n]/10:第 4 行有效 4;该列没有约束 → 第 12 行仍有效 10.2(只有 x[n] 列带约束)
  assert_eq(display_state_key(t.columns[3].cells[3].state), "valid")
  assert_true(td_close(td_real_of(t.columns[3].cells[3].value), 4.0))
  assert_eq(display_state_key(t.columns[3].cells[11].state), "valid")
  assert_true(td_close(td_real_of(t.columns[3].cells[11].value), 10.2))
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
      assert_eq(td_sep_count(raw), 3)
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
      assert_eq(td_sep_count(raw), 2)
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
  let resp = td_json_object(handle_request(req))
  match resp.get("ok") {
    Some(@json.Json::True) => ()
    _ => fail("table_latex 应成功: " + req)
  }
  assert_eq(td_jstr(resp, "tableId"), "tbl")
  let pl = td_jstr(resp, "latex")
  assert_true(pl.contains("\\textbf{位置}"))
  assert_true(!pl.contains("\\textbf{n}"))
  assert_true(pl.contains("$4.0$"))
  assert_true(!pl.contains("102") && !pl.contains("\\color"))
  // 错误的 tableId → ok=false + file 诊断
  let bad = td_json_object(
    handle_request(
      "{\"op\":\"table_latex\",\"language\":\"0.1\",\"tableId\":\"nope\",\"cells\":[{\"id\":\"t\",\"source\":\"table[\\n  n in 1..2\\n  n\\n]\"}]}",
    ),
  )
  match bad.get("ok") {
    Some(@json.Json::False) => ()
    _ => fail("不存在的 tableId 应 ok=false")
  }
  assert_eq(td_jarr(bad, "errors").length(), 1)
}

///|
test "r2 e2e: 真实内核 scatter 示例 11/10/4 点、按同一行键跳过缺测、手动画布初始化" {
  if !td_a_syntax_ready() || !td_b_arrays_ready() {
    println("SKIP(r2-d): 真实内核 scatter 端到端等待 A/B 合入")
    return
  }
  let out = td_run([
    ("x", "x = {10,20,30,40,50,60,70,80,90,95,99,102}"),
    ("y", "y = {1,2,3,_,5,6,7,8,9,10,11,12}"),
    ("s1", "scatter[x[n], y[n], n in 1..12]"),
    ("s2", "scatter[x[n], y[n], n in (1..12)[i -> x[i] < 100]]"),
    ("s4", "scatter[cos[t], sin[t], t in {0, 1, 2, 3}]"),
    ("sm", "scatter[{{1, 2}, {2, 4}, {3, 9}}]"),
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 6)
  // 第一幅:11 点;y[4] 缺测按同一行键跳过;直接引用原数组不继承表格 x[n]<100 的未选中
  let c1 = td_chart_val(out.results[2].value)
  assert_eq(c1.mode, "formula")
  assert_eq(c1.points.length(), 11)
  assert_eq(c1.skipped_count, 1)
  assert_true(c1.skipped_reason.contains("n=4"))
  assert_true(c1.skipped_reason.contains("y 缺测"))
  assert_eq(c1.points.map(fn(p) { p.key }).join(","), "1,2,3,5,6,7,8,9,10,11,12")
  // 第 12 行仍成对存在(102, 12) → 未受表格显示设置影响
  assert_eq(c1.points[10].key, "12")
  assert_eq(td_real_of(Some(c1.points[10].x)), 102.0)
  assert_eq(td_real_of(Some(c1.points[10].y)), 12.0)
  assert_eq(c1.x_expr, "x[n]")
  assert_eq(c1.y_expr, "y[n]")
  assert_eq(c1.selection, "n in 1..12")
  // 第二幅:筛选选集 → 10 点(x 筛选不重新配对 y);缺测 y[4] 同一行键跳过
  let c2 = td_chart_val(out.results[3].value)
  assert_eq(c2.points.length(), 10)
  assert_eq(c2.skipped_count, 1)
  assert_true(c2.skipped_reason.contains("n=4"))
  assert_eq(c2.points.map(fn(p) { p.key }).join(","), "1,2,3,5,6,7,8,9,10,11")
  // 第三幅:cos/sin 4 点
  let c4 = td_chart_val(out.results[4].value)
  assert_eq(c4.points.length(), 4)
  assert_eq(c4.skipped_count, 0)
  assert_eq(c4.points.map(fn(p) { p.key }).join(","), "0,1,2,3")
  assert_true(td_close(td_real_of(Some(c4.points[0].x)), 1.0))
  assert_true(td_close(td_real_of(Some(c4.points[1].x)), @math.cos(1.0)))
  assert_true(td_close(td_real_of(Some(c4.points[1].y)), @math.sin(1.0)))
  // 手动初始化 3 点
  let cm = td_chart_val(out.results[5].value)
  assert_eq(cm.mode, "manual")
  assert_eq(cm.points.length(), 3)
  assert_eq(cm.points[0].key, "p1")
  assert_eq(td_real_of(Some(cm.points[2].y)), 9.0)
  // JSON 形状:New fields
  let cj = value_to_json(VChart(c1)).stringify()
  assert_true(cj.contains("\"skippedCount\":1"))
  assert_true(cj.contains("\"xExpr\":\"x[n]\""))
  assert_true(cj.contains("\"selection\":\"n in 1..12\""))
  assert_true(cj.contains("\"xMin\":10"))
}

///|
test "r2 e2e: 表格数据源 scatter(x in t)跳过缺测/未选中;数组原键筛选" {
  if !td_a_syntax_ready() || !td_b_arrays_ready() {
    println("SKIP(r2-d): 真实内核表格数据源 scatter 端到端等待 A/B 合入")
    return
  }
  let tsrc = "table[\n  n in 1..12\n  x[n], x[n] < 100\n  y[n]\n]"
  let out = td_run([
    ("x", "x = {10,20,30,40,50,60,70,80,90,95,99,102}"),
    ("y", "y = {1,2,3,_,5,6,7,8,9,10,11,12}"),
    ("tbl", "t = " + tsrc),
    ("st", "scatter[x[n], y[n], n in t]"),
  ])
  assert_eq(out.errors.length(), 0)
  let c = td_chart_val(out.results[3].value)
  assert_eq(c.mode, "formula")
  assert_eq(c.points.length(), 10)
  assert_eq(c.skipped_count, 2)
  assert_eq(c.points.map(fn(p) { p.key }).join(","), "1,2,3,5,6,7,8,9,10,11")
  // 第 4 行 y 缺测跳过;第 12 行 x 未选中跳过
  assert_true(c.skipped_reason.contains("n=4"))
  assert_true(c.skipped_reason.contains("y[n]"))
  assert_true(c.skipped_reason.contains("缺测"))
  assert_true(c.skipped_reason.contains("n=12"))
  assert_true(c.skipped_reason.contains("x[n]"))
  assert_true(c.skipped_reason.contains("未选中"))
  // 数组列向量按原行键对齐:短列尾留白、不压缩
  let out2 = td_run([
    ("a", "a = {1,2,3}"),
    ("t", "table[\n  t in 1..5\n  a\n]"),
  ])
  assert_eq(out2.errors.length(), 0)
  let t2 = td_table_val(out2.results[1].value)
  assert_eq(t2.row_keys.join(","), "1,2,3,4,5")
  assert_eq(display_state_key(t2.columns[1].cells[2].state), "valid")
  assert_eq(td_real_of(t2.columns[1].cells[2].value), 3.0)
  assert_eq(display_state_key(t2.columns[1].cells[3].state), "missing")
  assert_eq(display_state_key(t2.columns[1].cells[4].state), "missing")
  // 独立遍历与表格行键零交集 → 报错定位列(不按位置压缩拼接)
  let out3 = td_run([
    ("a", "a = {1,2,3}"),
    ("t", "table[\n  t in {10,20}\n  a\n]"),
  ])
  assert_eq(out3.errors.length(), 1)
  assert_eq(out3.results.length(), 1)
  let d = out3.errors[0]
  assert_eq(d.code, "params")
  assert_true(d.message.contains("独立遍历无法对齐"))
  assert_true(d.message.contains("a"))
  assert_eq(d.line, 3)
}

///|
test "r2 e2e: 已定义迭代器作定义域(n in it / table[it …])与表内约束错误定位" {
  if !td_a_syntax_ready() || !td_b_arrays_ready() {
    println("SKIP(r2-d): 真实内核迭代器定义域端到端等待 A/B 合入")
    return
  }
  let out = td_run([
    ("it", "it = n in 1..4"),
    ("t1", "table[\n  n in it\n  n*10\n]"),
    ("t2", "table[\n  it\n  n*10\n]"),
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 3)
  let t1 = td_table_val(out.results[1].value)
  assert_eq(t1.row_keys.join(","), "1,2,3,4")
  assert_eq(td_real_of(t1.columns[1].cells[0].value), 10.0)
  assert_eq(td_real_of(t1.columns[1].cells[3].value), 40.0)
  let t2 = td_table_val(out.results[2].value)
  assert_eq(t2.domain_name, "n")
  assert_eq(t2.row_keys.join(","), "1,2,3,4")
  assert_eq(td_real_of(t2.columns[1].cells[2].value), 30.0)
  // 约束非 Bool 的真实端到端:line 指向约束所在列行
  let out2 = td_run([("t", "table[\n  n in 1..3\n  n, n + 1\n]")])
  assert_eq(out2.errors.length(), 1)
  let d = out2.errors[0]
  assert_eq(d.code, "params")
  assert_true(d.message.contains("约束必须返回 true 或 false"))
  assert_true(d.message.contains("n=1"))
  assert_eq(d.line, 3)
}

// ======================= 协议/JSON 层 =======================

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
