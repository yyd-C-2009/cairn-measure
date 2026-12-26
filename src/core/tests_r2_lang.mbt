// A2 负责:R2 语言核心测试(§1 单位/隐式乘法、§2 布尔/比较链/绝对值、
// §3 预声明、数组/迭代/箭头/table AST 语法、LaTeX 新节点)。
// B/C/D 钩子在本分支仍为 7afbad8 占位时,依赖它们的运行值用
// r2l_stub_only 显式跳过(绝不把跳过写成通过);解析形状/纯语言主链在本分支真测。

///|
fn r2l_run1(src : String) -> RunOutcome {
  run_cells([{ id: "t", source: src, }])
}

///|
fn r2l_run_lines(lines : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c" + i.to_string(), source: s, })
  }
  run_cells(cells)
}

///|
fn r2l_one_err(out : RunOutcome) -> Diagnostic {
  if out.errors.length() != 1 {
    abort("期望恰好一个错误,实际 " + out.errors.length().to_string())
  }
  out.errors[0]
}

///|
fn r2l_ok(out : RunOutcome) -> Unit {
  if out.errors.length() != 0 {
    abort("不应有错误:" + out.errors[0].message)
  }
}

///|
fn r2l_false(b : Bool) -> Unit {
  if b {
    abort("期望 false")
  }
}

///|
fn r2l_stub_only(out : RunOutcome) -> Bool {
  out.errors.length() == 1 && out.errors[0].message.contains("尚未接入")
}

///|
fn r2l_int(v : Value) -> Int64 {
  match v {
    VInt(i) => i
    _ => abort("期望整数,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_real(v : Value) -> Double {
  match v {
    VReal(d) => d
    _ => abort("期望实数,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_bool(v : Value) -> Bool {
  match v {
    VBool(b) => b
    _ => abort("期望布尔,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_center(v : Value) -> Double {
  match v {
    VMeasure(m) => {
      let (c, _s, _u) = m_display(m)
      c
    }
    _ => abort("期望测量量,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_unit(v : Value) -> String {
  match v {
    VMeasure(m) => {
      let (_c, _s, u) = m_display(m)
      u
    }
    _ => abort("期望测量量,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_sigma(v : Value) -> Double {
  match v {
    VMeasure(m) => {
      let (_c, s, _u) = m_display(m)
      s
    }
    _ => abort("期望测量量,得到 kind=" + value_kind(v))
  }
}

///|
fn r2l_parse_ok(src : String) -> Expr {
  match parse_expr_source("t", src) {
    Ok(e) => e
    Err(d) => abort("解析失败:" + d.message + " @" + d.col_start.to_string())
  }
}

///|
fn r2l_parse_err(src : String) -> Diagnostic {
  match parse_expr_source("t", src) {
    Ok(_) => abort("期望解析失败:" + src)
    Err(d) => d
  }
}

///|
fn r2l_src(src : String) -> String {
  expr_to_src(r2l_parse_ok(src))
}

///|
fn r2l_approx(a : Double, b : Double) -> Bool {
  d_abs(a - b) <= 1.0e-9 * (if d_abs(b) > 1.0 { d_abs(b) } else { 1.0 })
}

///|
fn r2l_all_bools(out : RunOutcome, expected : Array[Bool]) -> Unit {
  r2l_ok(out)
  if out.results.length() != expected.length() {
    abort("结果数量不符")
  }
  for i in 0..<expected.length() {
    if r2l_bool(out.results[i].value) != expected[i] {
      abort("布尔结果不符:第 " + i.to_string() + " 项")
    }
  }
}

///|
/// B 的 each 可能返回 VSeq 或 VArray;统一抽出数值元素用于跨合入断言。
fn r2l_numeric_items(v : Value) -> Array[Double]? {
  let items : Array[Value] = match v {
    VSeq(xs) => xs
    VArray(a) => a.data
    _ => return None
  }
  let out : Array[Double] = []
  for it in items {
    match it {
      VInt(i) => out.push(i.to_double())
      VReal(d) => out.push(d)
      _ => return None
    }
  }
  Some(out)
}

///|
test "R2-A 隐式乘法:x^5 4 x^4 x = 4096;未定义 x 仍变量诊断" {
  let out = r2l_run_lines(["x = 2", "x^5 4 x^4 x"])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[1].value), 4096L)
  // 未定义 x:报未定义变量,不是把 x 当单位。
  let d = r2l_one_err(r2l_run1("x^5 4 x^4 x"))
  assert_eq(d.code, "undefined")
  assert_eq(d.line, 1)
  assert_eq(d.col_start, 1)
  assert_true(d.message.contains("未定义的名称 x"))
  r2l_false(d.message.contains("未知的单位"))
  // 对照:显式乘法同值
  let out2 = r2l_run_lines(["x = 2", "x^5*4*x^4*x"])
  assert_eq(r2l_int(out2.results[1].value), 4096L)
}

///|
test "R2-A 隐式乘法:幂右结合、乘法同级左结合、括号相邻、无非预期拼接" {
  let out = r2l_run_lines([
    "x = 2", "2 x^3", "2^3 x", "8 / 2 x", "x^2 3", "x 2", "(1+2)(3+4)",
    "2(3)", "(2)(3)", "2x", "2(x+1)",
  ])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[1].value), 16L)
  assert_eq(r2l_int(out.results[2].value), 16L)
  assert_true(r2l_approx(r2l_real(out.results[3].value), 8.0))
  assert_eq(r2l_int(out.results[4].value), 12L)
  assert_eq(r2l_int(out.results[5].value), 4L)
  assert_eq(r2l_int(out.results[6].value), 21L)
  assert_eq(r2l_int(out.results[7].value), 6L)
  assert_eq(r2l_int(out.results[8].value), 6L)
  assert_eq(r2l_int(out.results[9].value), 4L)
  assert_eq(r2l_int(out.results[10].value), 6L)
  // 2 x^2 = 2*(x^2),不是 (2x)^2
  let out2 = r2l_run_lines(["x = 3", "2 x^2", "x^5 4 x^4 x"])
  r2l_ok(out2)
  assert_eq(r2l_int(out2.results[1].value), 18L)
  // 幂优先于隐式乘:2^3 4 = 8*4
  let out3 = r2l_run1("2^3 4")
  r2l_ok(out3)
  assert_eq(r2l_int(out3.results[0].value), 32L)
  // 相邻两个数值字面量不拼接
  for src in ["2 3", "2 3.5", "12 34"] {
    let d = r2l_one_err(r2l_run1(src))
    assert_eq(d.code, "syntax")
    assert_true(d.message.contains("缺运算符"))
    // 旧测试还要求这句里有"一个语句"字样(兼容旧断言)
    assert_true(d.message.contains("一个语句"))
  }
}

///|
test "R2-A 单位消歧:2 m 仍米、2*m 变量、@ 显式单位、相同量纲换算" {
  let out = r2l_run_lines([
    "m = 3", "x = 2", "2 m", "2*m", "2 m x", "2 m^2 x", "2 m^2", "2 @m",
    "2@m", "2 @m^2", "2 cm", "2 kg", "2 ms", "m",
  ])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[0].value), 3L)
  // 2 m:即使 m 已绑定为变量,明确数量写法仍是米
  assert_true(r2l_approx(r2l_center(out.results[2].value), 2.0))
  assert_eq(r2l_unit(out.results[2].value), "m")
  assert_eq(r2l_int(out.results[3].value), 6L)
  // 测量字面量后接相邻因子仍是隐式乘法
  assert_true(r2l_approx(r2l_center(out.results[4].value), 4.0))
  assert_eq(r2l_unit(out.results[4].value), "m")
  assert_true(r2l_approx(r2l_center(out.results[5].value), 4.0))
  assert_eq(r2l_unit(out.results[5].value), "m^2")
  assert_true(r2l_approx(r2l_center(out.results[6].value), 2.0))
  assert_eq(r2l_unit(out.results[6].value), "m^2")
  // 显式 @ 单位(可带空格,也可紧邻);2 m^2 是面积
  assert_true(r2l_approx(r2l_center(out.results[7].value), 2.0))
  assert_eq(r2l_unit(out.results[7].value), "m")
  assert_true(r2l_approx(r2l_center(out.results[8].value), 2.0))
  assert_eq(r2l_unit(out.results[8].value), "m")
  assert_true(r2l_approx(r2l_center(out.results[9].value), 2.0))
  assert_eq(r2l_unit(out.results[9].value), "m^2")
  assert_eq(r2l_unit(out.results[10].value), "cm")
  assert_eq(r2l_unit(out.results[11].value), "kg")
  assert_eq(r2l_unit(out.results[12].value), "ms")
  // 变量 m 本身仍是 3
  assert_eq(r2l_int(out.results[13].value), 3L)
  // 单位名后接标识符也是隐式乘法:2 m s = (2 m) * s
  let out2 = r2l_run_lines(["s = 5", "2 m s", "2 s", "2 m + 3 m", "200 cm + 1 m"])
  r2l_ok(out2)
  assert_true(r2l_approx(r2l_center(out2.results[1].value), 10.0))
  assert_eq(r2l_unit(out2.results[1].value), "m")
  // 2 s 仍是时间单位,不受 s 变量影响
  assert_true(r2l_approx(r2l_center(out2.results[2].value), 2.0))
  assert_eq(r2l_unit(out2.results[2].value), "s")
  assert_true(r2l_approx(r2l_center(out2.results[3].value), 5.0))
  assert_eq(r2l_unit(out2.results[3].value), "m")
  // 200 cm + 1 m:同量纲换算,结果显示单位取左 200 cm → 300 cm
  assert_true(r2l_approx(r2l_center(out2.results[4].value), 300.0))
  assert_eq(r2l_unit(out2.results[4].value), "cm")
  // 复合单位
  let out3 = r2l_run_lines(["2 m/s", "2 m * 3", "2 m / 2 s"])
  r2l_ok(out3)
  assert_eq(r2l_unit(out3.results[0].value), "m/s")
  assert_true(r2l_approx(r2l_center(out3.results[1].value), 6.0))
  assert_eq(r2l_unit(out3.results[1].value), "m")
  assert_eq(r2l_unit(out3.results[2].value), "m/s")
  assert_true(r2l_approx(r2l_center(out3.results[2].value), 1.0))
}

///|
test "R2-A 单位诊断:2cm/2m 仍提示空格;未知 @ 单位;x1/msample 不拆" {
  let d1 = r2l_one_err(r2l_run1("2cm"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("空格"))
  let d2 = r2l_one_err(r2l_run1("2m"))
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("空格"))
  let d3 = r2l_one_err(r2l_run1("2 @xx"))
  assert_eq(d3.code, "undefined")
  assert_true(d3.message.contains("未知的单位 xx"))
  let d4 = r2l_one_err(r2l_run1("2 @"))
  assert_eq(d4.code, "syntax")
  // 相邻未知名称是变量乘法:未定义变量,不是未知单位
  let d5 = r2l_one_err(r2l_run1("2 x"))
  assert_eq(d5.code, "undefined")
  assert_true(d5.message.contains("未定义的名称 x"))
  r2l_false(d5.message.contains("未知的单位"))
  let d6 = r2l_one_err(r2l_run1("4 x"))
  assert_eq(d6.code, "undefined")
  assert_true(d6.message.contains("未定义的名称 x"))
  // 标识符不拆单位前缀:x1、msample 都是整名
  let out = r2l_run_lines(["x1 = 5", "msample = 7", "2 x1", "2 msample", "x1 + msample"])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[2].value), 10L)
  assert_eq(r2l_int(out.results[3].value), 14L)
  assert_eq(r2l_int(out.results[4].value), 12L)
  // 2x 紧邻也是变量乘
  let out2 = r2l_run_lines(["x = 3", "2x", "4x"])
  r2l_ok(out2)
  assert_eq(r2l_int(out2.results[1].value), 6L)
  assert_eq(r2l_int(out2.results[2].value), 12L)
}

///|
test "R2-A 布尔常量与逻辑运算:优先级、and/or/xor/not、&&/||/!/!= 词法" {
  let out = r2l_run_lines([
    "true", "false", "True", "FALSE", "true && false", "true and false",
    "false or true", "false || true", "true xor true", "false xor true",
    "not false", "!false", "!!true", "not true or true",
    "true || false && false", "false and true xor true",
    "true xor true and false", "not false and false",
  ])
  r2l_ok(out)
  let expected = [
    true, false, true, false, false, false, true, true, false, true, true,
    true, true, true, true, true, true, false,
  ]
  r2l_all_bools(out, expected)
  // 与比较链的优先级:比较紧于 not,not 紧于 and,xor 紧于 or
  let out2 = r2l_run_lines([
    "not 1 < 2", "not 1 > 2", "1 < 2 && 3 > 2", "1 + 1 == 2",
    "2 * 3 > 5", "true == true", "true != false", "false != false",
  ])
  r2l_ok(out2)
  let expected2 = [false, true, true, true, true, true, true, false]
  r2l_all_bools(out2, expected2)
  // != 优先于 !;== 是条件相等;= 仍是赋值
  let out3 = r2l_run_lines(["x = 2", "x == 2", "x = 3", "x == 2", "!(x == 2)"])
  r2l_ok(out3)
  assert_eq(r2l_int(out3.results[0].value), 2L)
  assert_true(r2l_bool(out3.results[1].value))
  assert_eq(r2l_int(out3.results[2].value), 3L)
  r2l_false(r2l_bool(out3.results[3].value))
  assert_true(r2l_bool(out3.results[4].value))
  // 1 != 2 是独立二元比较;1!=2 紧邻也能正确分词
  let out4 = r2l_run_lines(["1 != 2", "1!=1", "!true", "!(1 == 2)"])
  r2l_ok(out4)
  assert_true(r2l_bool(out4.results[0].value))
  r2l_false(r2l_bool(out4.results[1].value))
  r2l_false(r2l_bool(out4.results[2].value))
  assert_true(r2l_bool(out4.results[3].value))
}

///|
test "R2-A 短路:false && 未定义不求值;true || 未定义不求值;xor 不求短路" {
  let out = r2l_run_lines([
    "false && q", "true || q", "false && (1/0 > 0)", "true || (1/0 > 0)",
  ])
  r2l_ok(out)
  r2l_false(r2l_bool(out.results[0].value))
  assert_true(r2l_bool(out.results[1].value))
  r2l_false(r2l_bool(out.results[2].value))
  assert_true(r2l_bool(out.results[3].value))
  // 需要求值的一侧仍报错
  let d1 = r2l_one_err(r2l_run1("false || q"))
  assert_eq(d1.code, "undefined")
  let d2 = r2l_one_err(r2l_run1("true && q"))
  assert_eq(d2.code, "undefined")
  let d3 = r2l_one_err(r2l_run1("false xor q"))
  assert_eq(d3.code, "undefined")
  // 比较链从左到右,首个为假即短路(不再求值后面的 q)
  let out2 = r2l_run1("1 < 2 == 3 < q")
  r2l_ok(out2)
  r2l_false(r2l_bool(out2.results[0].value))
  let out3 = r2l_run1("3 > 2 == 2 > 1")
  r2l_ok(out3)
  assert_true(r2l_bool(out3.results[0].value))
}

///|
test "R2-A 条件必须 Bool:逻辑操作数非布尔报 params" {
  for src in ["1 && true", "true && 1", "1 || false", "!1", "not 2", "true and 1", "1 or false", "1 xor 2", "true xor 2"] {
    let d = r2l_one_err(r2l_run1(src))
    assert_eq(d.code, "params")
    assert_true(d.message.contains("true 或 false"))
  }
  // 布尔不能比大小;数值与布尔不能混比
  let d1 = r2l_one_err(r2l_run1("true < false"))
  assert_eq(d1.code, "params")
  assert_true(d1.message.contains("只能比较相等"))
  let d2 = r2l_one_err(r2l_run1("1 == true"))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("不支持比较"))
}

///|
test "R2-A 比较链:全升/全降/穿插 ==、中间项一次求值、布尔相等" {
  let out = r2l_run_lines([
    "a = 1", "b = 4", "0 < a <= 3 < b", "4 >= a > 0",
  ])
  r2l_ok(out)
  if out.results.length() != 4 {
    abort("结果数量不符:" + out.results.length().to_string())
  }
  assert_true(r2l_bool(out.results[2].value))
  assert_true(r2l_bool(out.results[3].value))
  let out2 = r2l_run_lines([
    "a = 2", "b = 2", "1 < a == b <= 3", "3 > a == b >= 2",
    "0 < a == 2 <= b", "1 == a == b", "1 == 1 == 1", "1 == 2 == 3",
    "0 < a < 3", "0 < a <= 2", "0 < a < 2", "1 < 2 == 2 < 3",
    "1 < 2 == 3 < 4",
  ])
  r2l_ok(out2)
  let expected = [
    true, true, true, false, true, false, true, true, false, true, false,
  ]
  // 结果从 results[2] 起对应 expected[0]
  if out2.results.length() != 13 {
    abort("结果数量不符:" + out2.results.length().to_string())
  }
  for i in 0..<expected.length() {
    if r2l_bool(out2.results[i + 2].value) != expected[i] {
      abort("比较链结果不符:第 " + (i + 2).to_string() + " 项")
    }
  }
  // 中间项是公式调用:只应被生成一次;此处只做可观察的正确值断言,
  // 求值次数由 ECompare 的单次循环结构保证(见 devlog 边界说明)。
  let out3 = r2l_run_lines(["f[x_] := x", "a = 2", "0 < f[a] <= 3"])
  r2l_ok(out3)
  assert_true(r2l_bool(out3.results[2].value))
}

///|
test "R2-A 比较链拒绝转向并定位;!= 仅独立二元" {
  let d1 = r2l_one_err(r2l_run1("1 > x < 2"))
  assert_eq(d1.code, "syntax")
  assert_eq(d1.line, 1)
  assert_eq(d1.col_start, 7)
  assert_eq(d1.col_end, 8)
  assert_true(d1.message.contains("方向"))
  assert_true(d1.hint.contains("&&"))
  let d2 = r2l_one_err(r2l_run1("1 < x == y > 2"))
  assert_eq(d2.code, "syntax")
  assert_eq(d2.col_start, 12)
  assert_eq(d2.col_end, 13)
  assert_true(d2.message.contains("方向"))
  assert_true(d2.hint.contains("&&"))
  let d3 = r2l_one_err(r2l_run1("1 <= x >= 2"))
  assert_eq(d3.col_start, 8)
  assert_eq(d3.col_end, 10)
  let d4 = r2l_one_err(r2l_run1("0 < x != 2"))
  assert_eq(d4.code, "syntax")
  assert_eq(d4.col_start, 7)
  assert_eq(d4.col_end, 9)
  assert_true(d4.message.contains("!="))
  assert_true(d4.message.contains("独立"))
  assert_true(d4.hint.contains("&&"))
  let d5 = r2l_one_err(r2l_run1("x != 2 != 3"))
  assert_eq(d5.code, "syntax")
  assert_eq(d5.col_start, 3)
  assert_eq(d5.col_end, 5)
  assert_true(d5.message.contains("独立"))
  // 独立 != 在 && 条件中可用
  let out = r2l_run_lines(["x = 1", "x != 2", "x != 2 and x < 3", "x == 2"])
  r2l_ok(out)
  assert_true(r2l_bool(out.results[1].value))
  assert_true(r2l_bool(out.results[2].value))
  r2l_false(r2l_bool(out.results[3].value))
}

///|
test "R2-A 数值/测量比较:可换算兼容;量纲不兼容报 dimension" {
  let o1 = r2l_run_lines([
    "1 m < 200 cm", "100 cm == 1 m", "1 m <= 100 cm", "1 m > 99 cm",
    "1 m == 100 cm", "2 == 2.0", "2 < 2.5", "1 kg > 500 g", "1 s == 1000 ms",
    "1 s < 1000 ms",
  ])
  r2l_ok(o1)
  let ex = [true, true, true, true, true, true, true, true, true, false]
  for i in 0..<ex.length() {
    if r2l_bool(o1.results[i].value) != ex[i] {
      abort("数值/测量比较不符:第 " + i.to_string() + " 项")
    }
  }
  // 量纲不兼容
  let d1 = r2l_one_err(r2l_run1("1 m < 2 s"))
  assert_eq(d1.code, "dimension")
  assert_true(d1.message.contains("量纲不兼容"))
  assert_true(d1.message.contains("m"))
  assert_true(d1.message.contains("s"))
  let d2 = r2l_one_err(r2l_run1("1 m == 1 s"))
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("不能比较"))
  let d3 = r2l_one_err(r2l_run1("1 m < 2"))
  assert_eq(d3.code, "dimension")
  assert_true(d3.message.contains("无量纲"))
  let d4 = r2l_one_err(r2l_run1("2 < 1 m"))
  assert_eq(d4.code, "dimension")
  // 无量纲测量与纯数可比较
  let o2 = r2l_run_lines(["1 m / 1 m == 1", "1 m / 1 m < 2"])
  r2l_ok(o2)
  assert_true(r2l_bool(o2.results[0].value))
  assert_true(r2l_bool(o2.results[1].value))
}

///|
fn r2l_num(v : Value) -> Double {
  match v {
    VInt(i) => i.to_double()
    VReal(d) => d
    _ => abort("期望数值,得到 kind=" + value_kind(v))
  }
}

///|
test "R2-A 保留名:布尔/关键字/新旧内置名不可定义;index/origin 与近似词可用" {
  let names : Array[String] = [
    "true", "false", "in", "xor", "and", "or", "not", "pi", "e", "solve",
    "nsolve", "each", "scatter", "table", "sqrt", "sin", "cos", "tan", "asin",
    "acos", "atan", "ln", "exp", "abs", "min", "max",
  ]
  for name in names {
    let d = r2l_one_err(r2l_run1(name + " = 1"))
    assert_eq(d.code, "syntax")
    assert_true(d.message.contains("保留"))
  }
  for name in ["TRUE", "And", "Not", "TAN", "Solve"] {
    let d = r2l_one_err(r2l_run1(name + " = 1"))
    assert_eq(d.code, "syntax")
    assert_true(d.message.contains("保留"))
  }
  // 形参、var 声明名同样不可用保留名
  for name in names {
    let d = r2l_one_err(r2l_run1("f[" + name + "_] := " + name))
    assert_eq(d.code, "syntax")
    assert_true(d.message.contains("保留"))
    let d2 = r2l_one_err(r2l_run1("var " + name + " @m"))
    assert_eq(d2.code, "syntax")
    assert_true(d2.message.contains("保留"))
  }
  // 公式名(除 table 有专门语法路径外)
  for name in names {
    if name != "table" {
      let d = r2l_one_err(r2l_run1(name + "[x_] := x"))
      assert_eq(d.code, "syntax")
      assert_true(d.message.contains("保留"))
    }
  }
  let dt = r2l_one_err(r2l_run1("table[x_] := x"))
  assert_eq(dt.code, "syntax")
  // 迭代名:非关键字内置名 → params 保留名;逻辑关键字 → syntax
  let di1 = r2l_one_err(r2l_run1("each[i, tan, 2]"))
  assert_eq(di1.code, "params")
  assert_true(di1.message.contains("保留名"))
  let di2 = r2l_one_err(r2l_run1("each[i, not, 2]"))
  assert_eq(di2.code, "syntax")
  let di3 = r2l_one_err(r2l_run1("each[i, true, 2]"))
  assert_eq(di3.code, "params")
  // index/origin 及含关键字的整词可用(整词匹配,不做前缀拆分)
  let out = r2l_run_lines([
    "index = 3", "origin = 4", "index + origin", "android = 1",
    "orders = 2", "notable = 3", "inbox = 4", "truex = 5",
    "android + orders + notable + inbox + truex",
  ])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[2].value), 7L)
  assert_eq(r2l_int(out.results[8].value), 15L)
  let out2 = r2l_run_lines(["f[index_, origin_] := index + origin", "f[2, 3]"])
  r2l_ok(out2)
  assert_eq(r2l_int(out2.results[1].value), 5L)
  // e 常量不能调用
  let de = r2l_one_err(r2l_run1("e[1]"))
  assert_eq(de.code, "params")
  assert_true(de.message.contains("常量"))
}

///|
test "R2-A e 常量与科学计数:1e-3 不被当成 e 变量" {
  let out = r2l_run_lines(["e", "e^2", "1e-3", "1e3", "x = 1", "e^x", "2 e"])
  r2l_ok(out)
  assert_true(r2l_approx(r2l_num(out.results[0].value), 2.718281828459045))
  assert_true(r2l_approx(r2l_num(out.results[1].value), 7.38905609893065))
  assert_true(r2l_approx(r2l_num(out.results[2].value), 0.001))
  assert_true(r2l_approx(r2l_num(out.results[3].value), 1000.0))
  assert_true(r2l_approx(r2l_num(out.results[5].value), 2.718281828459045))
  // 2 e 是隐式乘法 2*e,不是科学计数(2e 后无数码)
  assert_true(r2l_approx(r2l_num(out.results[6].value), 5.43656365691809))
  // 2e 同样:词法仅在 e/E 后紧跟数字(可带符号)时组成指数
  let out2 = r2l_run1("2e")
  r2l_ok(out2)
  assert_true(r2l_approx(r2l_num(out2.results[0].value), 5.43656365691809))
}

///|
test "R2-A 预声明 var:VVar 元数据、未赋值不是零、持续约束与单位换算" {
  let out = r2l_run_lines(["var x", "var d @m", "var t @s", "var v @m/s"])
  r2l_ok(out)
  match out.results[0].value {
    VVar(info) => {
      assert_eq(info.name, "x")
      assert_eq(info.unit.length(), 0)
      assert_eq(info.unit_text, "")
      assert_eq(info.dim_key, "")
    }
    _ => abort("var x 应返回 VVar")
  }
  match out.results[1].value {
    VVar(info) => {
      assert_eq(info.name, "d")
      assert_eq(info.unit.length(), 1)
      assert_eq(info.unit[0].name, "m")
      assert_eq(info.unit[0].power, 1)
      assert_eq(info.unit_text, "m")
      assert_eq(info.dim_key, "m^1")
    }
    _ => abort("var d @m 应返回 VVar")
  }
  match out.results[2].value {
    VVar(info) => {
      assert_eq(info.unit_text, "s")
      assert_eq(info.dim_key, "s^1")
    }
    _ => abort("var t @s 应返回 VVar")
  }
  match out.results[3].value {
    VVar(info) => {
      assert_eq(info.unit_text, "m/s")
      assert_eq(info.dim_key, "m^1 s^-1")
    }
    _ => abort("var v @m/s 应返回 VVar")
  }
  // 未赋值读取:报「未赋值,不是 0」,不能返回 0。
  let d1 = r2l_one_err(r2l_run_lines(["var x", "x"]))
  assert_eq(d1.code, "undefined")
  assert_true(d1.message.contains("未赋值"))
  assert_true(d1.message.contains("不是 0"))
  let d2 = r2l_one_err(r2l_run_lines(["var d @m", "d + 2 m"]))
  assert_eq(d2.code, "undefined")
  assert_true(d2.message.contains("未赋值"))
  let d3 = r2l_one_err(r2l_run_lines(["var t @s", "t"]))
  assert_eq(d3.code, "undefined")
  assert_true(d3.message.contains("未赋值"))
  // 普通赋值无须声明;无量纲声明接受纯数并持续存在
  let o1 = r2l_run_lines(["var x", "x = 5", "x", "x = 2.5", "x"])
  r2l_ok(o1)
  assert_eq(r2l_int(o1.results[1].value), 5L)
  assert_eq(r2l_int(o1.results[2].value), 5L)
  assert_true(r2l_approx(r2l_real(o1.results[3].value), 2.5))
  assert_true(r2l_approx(r2l_real(o1.results[4].value), 2.5))
  let o2 = r2l_run_lines(["y = 2", "y = 3 m", "y"])
  r2l_ok(o2)
  assert_true(r2l_approx(r2l_center(o2.results[2].value), 3.0))
  // 有单位声明:可换算,存储/显示换算到声明单位
  let o3 = r2l_run_lines(["var d @m", "d = 200 cm", "d", "d = 3 m", "d"])
  r2l_ok(o3)
  assert_eq(r2l_unit(o3.results[1].value), "m")
  assert_true(r2l_approx(r2l_center(o3.results[1].value), 2.0))
  assert_true(r2l_approx(r2l_center(o3.results[2].value), 2.0))
  assert_eq(r2l_unit(o3.results[2].value), "m")
  assert_true(r2l_approx(r2l_center(o3.results[3].value), 3.0))
  assert_true(r2l_approx(r2l_center(o3.results[4].value), 3.0))
  let o4 = r2l_run_lines(["var d @cm", "d = 1 m", "d"])
  r2l_ok(o4)
  assert_eq(r2l_unit(o4.results[1].value), "cm")
  assert_true(r2l_approx(r2l_center(o4.results[1].value), 100.0))
  let o5 = r2l_run_lines(["var d @m", "d = 2 m", "d + 3 m"])
  r2l_ok(o5)
  assert_true(r2l_approx(r2l_center(o5.results[2].value), 5.0))
  assert_eq(r2l_unit(o5.results[2].value), "m")
  // 无量纲声明可接无量纲测量量(1 m / 1 m),之后仍按声明约束
  let o6 = r2l_run_lines(["var x", "x = 2 m / 1 m", "x + 1"])
  r2l_ok(o6)
  assert_true(r2l_approx(r2l_center(o6.results[2].value), 3.0))
  // 赋值后声明仍持续:第二次赋不兼容量纲要报错且不提交
  let o7 = r2l_run_lines(["var d @m", "d = 2 m", "d = 3 s"])
  assert_eq(o7.errors.length(), 1)
  assert_eq(o7.results.length(), 2)
  assert_eq(o7.errors[0].code, "dimension")
  assert_true(o7.errors[0].message.contains("声明量纲"))
  // 无量纲声明不能赋带量纲值;有单位声明不能赋纯数
  let o8 = r2l_run_lines(["var x", "x = 2 m"])
  assert_eq(o8.errors.length(), 1)
  assert_eq(o8.errors[0].code, "dimension")
  assert_true(o8.errors[0].message.contains("声明量纲"))
  let o9 = r2l_run_lines(["var d @m", "d = 3"])
  assert_eq(o9.errors.length(), 1)
  let d9 = o9.errors[0]
  assert_eq(d9.code, "dimension")
  assert_true(d9.message.contains("不能赋无量纲数值"))
  assert_eq(d9.col_start, 5)
  // 有单位声明在换算后仍保持原量纲约束:300 cm 成功但仍是 m 声明
  let o10 = r2l_run_lines(["var d @m", "d = 300 cm", "d = 4 s"])
  assert_eq(o10.errors.length(), 1)
  assert_eq(o10.errors[0].code, "dimension")
  // bool/数组等不能赋给数值预声明
  let o11 = r2l_run_lines(["var x", "x = true"])
  assert_eq(o11.errors.length(), 1)
  assert_eq(o11.errors[0].code, "params")
  assert_true(o11.errors[0].message.contains("数值预声明"))
}

///|
test "R2-A var 诊断与边界:保留名/形参标记/未知单位/公式体内禁止" {
  let d1 = r2l_one_err(r2l_run1("var pi @m"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("保留"))
  let d2 = r2l_one_err(r2l_run1("var x_ @m"))
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("形参标记"))
  let d3 = r2l_one_err(r2l_run1("var d @xx"))
  assert_eq(d3.code, "undefined")
  assert_true(d3.message.contains("未知的单位 xx"))
  let d4 = r2l_one_err(r2l_run1("var d @"))
  assert_eq(d4.code, "syntax")
  assert_true(d4.message.contains("单位名"))
  let d5 = r2l_one_err(r2l_run1("f[y_] := var x"))
  assert_eq(d5.code, "syntax")
  assert_true(d5.message.contains("顶层"))
  // 重复声明:回到未赋值 VVar(覆盖旧值)
  let o = r2l_run_lines(["x = 5", "var x", "x"])
  assert_eq(o.errors.length(), 1)
  assert_eq(o.errors[0].code, "undefined")
  assert_true(o.errors[0].message.contains("未赋值"))
}

///|
test "R2-A 数组/花括号 AST:嵌套、单位、缺测 _、空/尾逗号诊断" {
  match r2l_parse_ok("{1,2,3}") {
    EArray(items, _) => {
      assert_eq(items.length(), 3)
      match items[2] {
        ELitInt(3L, _, _) => assert_true(true)
        _ => abort("第三个元素应为 3")
      }
    }
    _ => abort("{1,2,3} 应为 EArray")
  }
  match r2l_parse_ok("{{1,2,3},{2,3,4}}") {
    EArray(rows, _) => {
      assert_eq(rows.length(), 2)
      match rows[0] {
        EArray(r0, _) => assert_eq(r0.length(), 3)
        _ => abort("嵌套行应为 EArray")
      }
      match rows[1] {
        EArray(r1, _) => assert_eq(r1.length(), 3)
        _ => abort("嵌套行应为 EArray")
      }
    }
    _ => abort("嵌套花括号应为 EArray 嵌套")
  }
  match r2l_parse_ok("{1 m, 20 cm}") {
    EArray(items, _) => {
      assert_eq(items.length(), 2)
      match items[0] {
        EMeasure(_, _, _, _, atoms, _, _) => {
          assert_eq(atoms.length(), 1)
          assert_eq(atoms[0].name, "m")
        }
        _ => abort("首元素应为测量量")
      }
    }
    _ => abort("{1 m, 20 cm} 应为 EArray")
  }
  match r2l_parse_ok("{1, _, 3}") {
    EArray(items, _) => {
      assert_eq(items.length(), 3)
      match items[1] {
        EMissing(_) => assert_true(true)
        _ => abort("中间元素应为 EMissing")
      }
    }
    _ => abort("{1, _, 3} 应为 EArray")
  }
  // `_` 顶层是 VMissing;旧 `_x` 仍是非法名称开头
  let out = r2l_run1("_")
  r2l_ok(out)
  assert_true(out.results[0].value is VMissing)
  let d = r2l_one_err(r2l_run1("_x = 1"))
  assert_eq(d.code, "syntax")
  assert_true(d.message.contains("下划线"))
  // 缺测不参与比较(由 B/D 在筛选/表格层处理)
  let dm = r2l_one_err(r2l_run1("1 < _"))
  assert_eq(dm.code, "params")
  assert_true(dm.message.contains("缺测"))
  // 空数组与多余逗号:合理 syntax 诊断,不崩溃
  let d1 = r2l_one_err(r2l_run1("{}"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("空数组"))
  let d2 = r2l_one_err(r2l_run1("{1,2,}"))
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("多余"))
  let d3 = r2l_one_err(r2l_run1("{,1}"))
  assert_eq(d3.code, "syntax")
  assert_true(d3.message.contains("空项"))
  let d4 = r2l_one_err(r2l_run1("{1,,2}"))
  assert_eq(d4.code, "syntax")
  let d5 = r2l_one_err(r2l_run1("{1,2"))
  assert_eq(d5.code, "syntax")
  assert_true(d5.message.contains("缺少"))
  let d6 = r2l_one_err(r2l_run1("{1 2}"))
  assert_eq(d6.code, "syntax")
  assert_true(d6.message.contains("缺运算符"))
}

///|
test "R2-A 后缀索引链与属性 AST:b[2][3]、b[2,3]、.len/.shape/.clear" {
  match r2l_parse_ok("a[1]") {
    ECall("a", args, _) => assert_eq(args.length(), 1)
    _ => abort("a[1] 首后缀仍应为 ECall")
  }
  match r2l_parse_ok("b[2,3]") {
    ECall("b", args, _) => assert_eq(args.length(), 2)
    _ => abort("b[2,3] 应为多实参 ECall")
  }
  match r2l_parse_ok("b[2][3]") {
    EIndex(ECall("b", a1, _), a2, _) => {
      assert_eq(a1.length(), 1)
      assert_eq(a2.length(), 1)
    }
    _ => abort("b[2][3] 应为 EIndex(ECall(b,[2]),[3])")
  }
  match r2l_parse_ok("b[2,3][1][2]") {
    EIndex(EIndex(ECall("b", a0, _), a1, _), a2, _) => {
      assert_eq(a0.length(), 2)
      assert_eq(a1.length(), 1)
      assert_eq(a2.length(), 1)
    }
    _ => abort("多后缀应为连续 EIndex 链")
  }
  match r2l_parse_ok("a.len") {
    EProperty(EVar("a", _), "len", _) => assert_true(true)
    _ => abort("a.len 应为 EProperty")
  }
  match r2l_parse_ok("a.shape") {
    EProperty(EVar("a", _), "shape", _) => assert_true(true)
    _ => abort("a.shape 应为 EProperty")
  }
  match r2l_parse_ok("a.clear") {
    EProperty(EVar("a", _), "clear", _) => assert_true(true)
    _ => abort("a.clear 应为 EProperty")
  }
  match r2l_parse_ok("a.shape[1]") {
    EIndex(EProperty(EVar("a", _), "shape", _), args, _) =>
      assert_eq(args.length(), 1)
    _ => abort("a.shape[1] 应为 EIndex(EProperty(...))")
  }
  match r2l_parse_ok("b[1].len.clear") {
    EProperty(EProperty(ECall("b", args, _), "len", _), "clear", _) =>
      assert_eq(args.length(), 1)
    _ => abort("属性链应可连续访问")
  }
  // 谓词实参在索引/调用里低优先级解析
  match r2l_parse_ok("a[x -> x > 2]") {
    ECall("a", args, _) => {
      assert_eq(args.length(), 1)
      match args[0] {
        EBinop("->", _, _, _) => assert_true(true)
        _ => abort("a[...] 内应为箭头谓词")
      }
    }
    _ => abort("a[x -> ...] 应为 ECall")
  }
  // 属性名错误
  let d2 = r2l_parse_err("a.foo")
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("未知的属性"))
  let d3 = r2l_parse_err("a.")
  assert_eq(d3.code, "syntax")
  // 索引参数边界:空/尾逗号
  let d4 = r2l_one_err(r2l_run1("a[]"))
  assert_eq(d4.code, "params")
  let d5 = r2l_parse_err("a[1,]")
  assert_eq(d5.code, "syntax")
  assert_true(d5.message.contains("多余"))
}

///|
test "R2-A 迭代器/箭头/谓词 AST 形状:EIter、EBinop(->,..)、each 两参" {
  match r2l_parse_ok("n in 1..4") {
    EIter("n", ERange(_, _, _, _), _) => assert_true(true)
    _ => abort("n in 1..4 应为 EIter(n, ERange)")
  }
  match r2l_parse_ok("x in a") {
    EIter("x", EVar("a", _), _) => assert_true(true)
    _ => abort("x in a 应为 EIter")
  }
  match r2l_parse_ok("x -> 0 < x <= 3") {
    EBinop("->", EVar("x", _), cond, _) =>
      match cond {
        ECompare(ops, cmps, _) => {
          assert_eq(ops.length(), 3)
          assert_eq(cmps.length(), 2)
          assert_eq(cmps[0], "<")
          assert_eq(cmps[1], "<=")
        }
        _ => abort("箭头右侧应为比较链")
      }
    _ => abort("x -> ... 应为 EBinop(->)")
  }
  match r2l_parse_ok("{u,v,w} -> u < 2 && w == 3") {
    EBinop("->", lhs, cond, _) => {
      match lhs {
        EArray(items, _) => assert_eq(items.length(), 3)
        _ => abort("解构左侧应为 EArray")
      }
      match cond {
        EBinop("&&", l, r, _) => {
          match l {
            ECompare(_, _, _) => assert_true(true)
            _ => abort("&& 左侧应为比较")
          }
          match r {
            ECompare(_, _, _) => assert_true(true)
            _ => abort("&& 右侧应为 == 比较")
          }
        }
        _ => abort("箭头右侧应为 && 条件")
      }
    }
    _ => abort("解构谓词应为 EBinop(->)")
  }
  match r2l_parse_ok("a[x -> 0 < x <= 3]") {
    ECall("a", args, _) => {
      assert_eq(args.length(), 1)
      match args[0] {
        EBinop("->", _, _, _) => assert_true(true)
        _ => abort("a[...] 参数应为箭头")
      }
    }
    _ => abort("a[x -> ...] 应为 ECall")
  }
  match r2l_parse_ok("a[small]") {
    ECall("a", args, _) => {
      assert_eq(args.length(), 1)
      match args[0] {
        EVar("small", _) => assert_true(true)
        _ => abort("命名谓词应为 EVar")
      }
    }
    _ => abort("a[small] 应为 ECall")
  }
  match r2l_parse_ok("(1..12)[i -> x[i] < 100]") {
    EIndex(EGroup(ERange(_, _, _, _), _), args, _) => {
      assert_eq(args.length(), 1)
      match args[0] {
        EBinop("->", EVar("i", _), cond, _) =>
          match cond {
            ECompare(ops2, _, _) => {
              assert_eq(ops2.length(), 2)
              match ops2[0] {
                ECall("x", xs, _) => assert_eq(xs.length(), 1)
                _ => abort("x[i] 应为 ECall")
              }
            }
            _ => abort("右侧应为比较")
          }
        _ => abort("索引实参应为箭头")
      }
    }
    _ => abort("(1..12)[...] 应为 EIndex")
  }
  match r2l_parse_ok("a[x -> x < 1 or x > 3]") {
    ECall("a", args, _) =>
      match args[0] {
        EBinop("->", _, EBinop("||", _, _, _), _) => assert_true(true)
        _ => abort("箭头右侧应为 or/||")
      }
    _ => abort("a[...] 应为 ECall")
  }
  match r2l_parse_ok("each[v^2, v in a]") {
    ECall("each", args, _) => {
      assert_eq(args.length(), 2)
      match args[1] {
        EIter("v", EVar("a", _), _) => assert_true(true)
        _ => abort("each 第二参应为 EIter")
      }
    }
    _ => abort("each[...] 应为 ECall")
  }
  match r2l_parse_ok("each[f[n], n in 1..4]") {
    ECall("each", args, _) => {
      assert_eq(args.length(), 2)
      match args[0] {
        ECall("f", fa, _) => assert_eq(fa.length(), 1)
        _ => abort("each 第一参应为调用")
      }
      match args[1] {
        EIter("n", ERange(_, _, _, _), _) => assert_true(true)
        _ => abort("each 第二参应为 EIter")
      }
    }
    _ => abort("each[...] 应为 ECall")
  }
  match r2l_parse_ok("each[f[n], it]") {
    ECall("each", args, _) => {
      assert_eq(args.length(), 2)
      match args[1] {
        EVar("it", _) => assert_true(true)
        _ => abort("each 第二参可为已定义迭代器变量")
      }
    }
    _ => abort("each[...] 应为 ECall")
  }
  // `in` 不当作比较运算符;箭头最低优先级
  match r2l_parse_ok("a[x -> x > 1 && x < 5]") {
    ECall("a", args, _) =>
      match args[0] {
        EBinop("->", _, EBinop("&&", _, _, _), _) => assert_true(true)
        _ => abort("&& 应被箭头包裹")
      }
    _ => abort("a[...] 应为 ECall")
  }
}

///|
test "R2-A each 两参:调用 B 迭代钩子(B 占位时显式跳过),三参旧语义保留" {
  let o = r2l_run1("each[i^2, i, 3]")
  r2l_ok(o)
  match r2l_numeric_items(o.results[0].value) {
    Some(xs) => {
      assert_eq(xs.length(), 3)
      assert_true(r2l_approx(xs[0], 1.0))
      assert_true(r2l_approx(xs[1], 4.0))
      assert_true(r2l_approx(xs[2], 9.0))
    }
    None => abort("三参 each 应返回数值序列")
  }
  // 两参 each[表达式, v in a]
  let o2 = r2l_run1("each[v^2, v in {1,2,3}]")
  if r2l_stub_only(o2) {
    // B 的 r2_eval_iter/r2_eval_each_iter 尚未合入:显式跳过运行值。
    assert_true(true)
  } else {
    r2l_ok(o2)
    match r2l_numeric_items(o2.results[0].value) {
      Some(xs) => {
        assert_eq(xs.length(), 3)
        assert_true(r2l_approx(xs[0], 1.0))
        assert_true(r2l_approx(xs[1], 4.0))
        assert_true(r2l_approx(xs[2], 9.0))
      }
      None => abort("两参 each 应返回数值序列/数组")
    }
  }
  // 已定义迭代器变量
  let o3 = r2l_run_lines(["it = n in 1..3", "each[n^2, it]"])
  if r2l_stub_only(o3) {
    assert_true(true)
  } else {
    r2l_ok(o3)
    match r2l_numeric_items(o3.results[1].value) {
      Some(xs) => {
        assert_eq(xs.length(), 3)
        assert_true(r2l_approx(xs[0], 1.0))
        assert_true(r2l_approx(xs[2], 9.0))
      }
      None => abort("each[n^2, it] 应返回数值序列/数组")
    }
  }
  // 参数个数/类型
  let d1 = r2l_one_err(r2l_run1("each[i^2]"))
  assert_eq(d1.code, "params")
  let d2 = r2l_one_err(r2l_run1("each[i^2, i]"))
  assert_eq(d2.code, "params")
  let d3 = r2l_one_err(r2l_run1("each[i^2, 5]"))
  assert_eq(d3.code, "params")
  let d4 = r2l_one_err(r2l_run1("each[i^2, 5, 2, 3]"))
  assert_eq(d4.code, "params")
}

///|
test "R2-A 绝对值 || 与逻辑 || 消歧:最长合法配对/显式 l||/r||,解析形状" {
  assert_eq(r2l_src("||-3|| + ||-2||"), "abs[-3] + abs[-2]")
  assert_eq(r2l_src("l|| -2 + ||-3|| r||"), "abs[(-2) + abs[-3]]")
  assert_eq(
    r2l_src("||-2|| > 1 || ||0|| > 1"),
    "(abs[-2] > 1) || (abs[0] > 1)",
  )
  assert_eq(r2l_src("false || true"), "false || true")
  assert_eq(r2l_src("l|| -2 r|| + 1"), "abs[-2] + 1")
  assert_eq(r2l_src("a[||-2||, 3]"), "a[abs[-2],3]")
  assert_eq(r2l_src("||-2|| ^ 2"), "abs[-2] ^ 2")
  assert_eq(r2l_src("2 * ||-3||"), "2 * abs[-3]")
  assert_eq(
    r2l_src("||-2|| > 1 and ||0|| < 1"),
    "(abs[-2] > 1) && (abs[0] < 1)",
  )
  assert_eq(r2l_src("||-2||"), "abs[-2]")
  // 逻辑或与绝对值相邻:false || ||...||
  assert_eq(
    r2l_src("false || ||-2|| > 1"),
    "false || (abs[-2] > 1)",
  )
  // 未闭合/显式缺闭/孤 r||/跨参数边界:给明确诊断与消歧提示
  let d1 = r2l_parse_err("||")
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("未闭合") || d1.message.contains("歧义"))
  assert_true(d1.hint.contains("l||"))
  assert_true(d1.hint.contains("or"))
  let d2 = r2l_parse_err("||-2")
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("未闭合") || d2.message.contains("歧义"))
  let d3 = r2l_parse_err("r|| 3")
  assert_eq(d3.code, "syntax")
  assert_true(d3.message.contains("r||"))
  let d4 = r2l_parse_err("l|| 3")
  assert_eq(d4.code, "syntax")
  assert_true(d4.message.contains("r||"))
  let d5 = r2l_parse_err("l|| 3 ||")
  assert_eq(d5.code, "syntax")
  assert_true(d5.message.contains("r||"))
  // 不能跨参数边界:参数内未闭合 || 不应吞掉后面的逗号/实参
  let d6 = r2l_parse_err("a[||x, y]")
  assert_eq(d6.code, "syntax")
  assert_true(d6.message.contains("未闭合") || d6.message.contains("歧义"))
  // 显式 l|| 的 r|| 不会被隐式 || 吞掉
  let d7 = r2l_parse_err("l|| -2 + ||-3 r||")
  assert_eq(d7.code, "syntax")
  assert_true(d7.message.contains("未闭合") || d7.message.contains("歧义"))
}

///|
test "R2-A 绝对值运行值:C 的 abs 钩子(占位时显式跳过):5/1/true/3" {
  // 先探测 abs 是否已由 C 接入;占位时只跳过依赖 C 的运行值。
  let probe = r2l_run1("abs[-3]")
  if r2l_stub_only(probe) {
    // C 的 r2_eval_math 尚未合入本分支:运行值待 lead 合入后真测。
    assert_true(true)
  } else {
    r2l_ok(probe)
    assert_true(r2l_approx(r2l_num(probe.results[0].value), 3.0))
    let om = r2l_run1("abs[-2 m]")
    r2l_ok(om)
    assert_true(r2l_approx(r2l_center(om.results[0].value), 2.0))
    assert_eq(r2l_unit(om.results[0].value), "m")
    let out = r2l_run_lines([
      "||-3|| + ||-2||", "l|| -2 + ||-3|| r||",
      "||-2|| > 1 || ||0|| > 1", "l|| -2 r|| + 1", "||-2 m||",
      "false || true",
    ])
    r2l_ok(out)
    assert_true(r2l_approx(r2l_num(out.results[0].value), 5.0))
    assert_true(r2l_approx(r2l_num(out.results[1].value), 1.0))
    assert_true(r2l_bool(out.results[2].value))
    assert_true(r2l_approx(r2l_num(out.results[3].value), 3.0))
    assert_true(r2l_approx(r2l_center(out.results[4].value), 2.0))
    assert_eq(r2l_unit(out.results[4].value), "m")
    assert_true(r2l_bool(out.results[5].value))
  }
}

///|
test "R2-A table 源文结构化:首行定义域、逐行列/约束、行号列号、raw、注释与空行" {
  let src = [
    "table[", "  n in 1..12", "  x[n], x[n] < 100", "  y[n]", "  x[n]/10", "]",
    "  # tail comment",
  ].join("\n")
  let raw_expected = [
    "table[", "  n in 1..12", "  x[n], x[n] < 100", "  y[n]", "  x[n]/10", "]",
  ].join("\n")
  let e = r2l_parse_ok(src)
  match e {
    ETable(node, _) => {
      assert_eq(node.domain_text, "n in 1..12")
      assert_eq(node.domain_line, 2)
      assert_eq(node.columns.length(), 3)
      assert_eq(node.raw, raw_expected)
      assert_eq(node.columns[0].key, "c1")
      assert_eq(node.columns[0].source, "x[n]")
      assert_eq(node.columns[0].constraint, Some("x[n] < 100"))
      assert_eq(node.columns[0].line, 3)
      assert_eq(node.columns[0].col_start, 3)
      assert_eq(node.columns[1].key, "c2")
      assert_eq(node.columns[1].source, "y[n]")
      assert_eq(node.columns[1].constraint, None)
      assert_eq(node.columns[1].line, 4)
      assert_eq(node.columns[1].col_start, 3)
      assert_eq(node.columns[2].key, "c3")
      assert_eq(node.columns[2].source, "x[n]/10")
      assert_eq(node.columns[2].constraint, None)
      assert_eq(node.columns[2].line, 5)
    }
    _ => abort("table[...] 应解析为 ETable")
  }
  // parse_cell_source(顶层 run_cells 路径)同样得到 ETable
  match parse_cell_source("c", src) {
    Ok(Some(SExpr(ETable(node, _)))) => assert_eq(node.columns.length(), 3)
    _ => abort("parse_cell_source 应返回 SExpr(ETable)")
  }
  // 赋值右侧完整 table:name = table[...];首行逗号可选;空行/注释忽略;列内嵌套逗号按最外层分
  let src2 = [
    "t = table[", "  n in 1..3,", "  x[n], x[n] < 3", "", "  # a comment",
    "  y[n]  # trailing", "  max[x[n], 3] < 100, x[n] > 0", "]",
  ].join("\n")
  match parse_cell_source("c", src2) {
    Ok(Some(SAssign("t", ETable(node, _), _))) => {
      assert_eq(node.domain_text, "n in 1..3")
      assert_eq(node.domain_line, 2)
      assert_eq(node.columns.length(), 3)
      assert_eq(node.columns[0].source, "x[n]")
      assert_eq(node.columns[0].constraint, Some("x[n] < 3"))
      assert_eq(node.columns[0].line, 3)
      assert_eq(node.columns[1].source, "y[n]")
      assert_eq(node.columns[1].constraint, None)
      assert_eq(node.columns[1].line, 6)
      assert_eq(node.columns[2].source, "max[x[n], 3] < 100")
      assert_eq(node.columns[2].constraint, Some("x[n] > 0"))
      assert_eq(node.columns[2].line, 7)
      assert_eq(node.columns[2].col_start, 3)
    }
    _ => abort("t = table[...] 应解析为 SAssign(ETable)")
  }
  // 集合内含逗号(花括号/调用)不被当作列分隔;注释中的 ] 不提前闭合
  let src3 = [
    "table[", "  t in {0.1,0.2,0.5}", "  f[t], t > 0.2  # ] not close",
    "  g[t]", "]", "  # done",
  ].join("\n")
  match r2l_parse_ok(src3) {
    ETable(node, _) => {
      assert_eq(node.domain_text, "t in {0.1,0.2,0.5}")
      assert_eq(node.domain_line, 2)
      assert_eq(node.columns.length(), 2)
      assert_eq(node.columns[0].source, "f[t]")
      assert_eq(node.columns[0].constraint, Some("t > 0.2"))
      assert_eq(node.columns[0].line, 3)
      assert_eq(node.columns[0].col_start, 3)
      assert_eq(node.columns[1].source, "g[t]")
    }
    _ => abort("table 含注释/集合逗号应正确解析")
  }
  // 最外层换行才分列;括号/方括号内换行属于同一列表达式
  let src4 = [
    "table[", "  n in 1..2", "  max[", "    x[n],", "    3", "  ]", "]",
  ].join("\n")
  match r2l_parse_ok(src4) {
    ETable(node, _) => {
      assert_eq(node.columns.length(), 1)
      assert_eq(node.columns[0].line, 3)
      assert_eq(node.columns[0].col_start, 3)
      assert_true(node.columns[0].source.contains("max["))
      assert_true(node.columns[0].source.contains("x[n]"))
      assert_true(node.columns[0].constraint == None)
    }
    _ => abort("括号内换行应保持为同一列表达式")
  }
}

///|
test "R2-A table 诊断与边界:缺少定义域/缺少 ]/多余内容/嵌套非法" {
  let d1 = r2l_parse_err("table[]")
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("首行") || d1.message.contains("定义域"))
  let d2 = r2l_parse_err("table[\n\n]")
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("首行") || d2.message.contains("定义域"))
  let d3 = r2l_parse_err("table[\n  n in 1..2\n  x[n]")
  assert_eq(d3.code, "syntax")
  assert_true(d3.message.contains("]"))
  let d4 = r2l_parse_err("table[\n n in 1..2\n x[n]\n] extra")
  assert_eq(d4.code, "syntax")
  assert_true(d4.message.contains("多余"))
  let d5 = r2l_one_err(r2l_run1("1 + table[\n n in 1..2\n x[n]\n]"))
  assert_eq(d5.code, "syntax")
  assert_true(d5.message.contains("独立语句"))
  // 赋值右侧 table 后多余内容
  let d7 = r2l_parse_err("t = table[\n n in 1..2\n x[n]\n] + 1")
  assert_eq(d7.code, "syntax")
  assert_true(d7.message.contains("多余"))
  // 空 table 的 run_cells 也走 D 钩子(本分支占位时显式跳过;合入后不应为解析错误)
  let o = r2l_run1("table[\n  n in 1..2\n  x[n]\n]")
  if !r2l_stub_only(o) {
    // D 已接入时,这里 x 未定义应给 D 的列定位错误,而不是语法错误。
    assert_eq(o.errors.length(), 1)
    assert_true(o.errors[0].code != "syntax" || o.errors[0].message.contains("表格"))
  }
}

///|
fn r2l_latex(src : String) -> String {
  match latex_of_source("c", src) {
    Ok(s) => s
    Err(d) => abort("LaTeX 失败:" + d.message + " @" + d.col_start.to_string())
  }
}

///|
test "R2-A LaTeX 新节点:Bool/比较/逻辑/绝对值/集合/索引/属性/var/table 占位" {
  assert_eq(r2l_latex("a = true"), "a = \\text{true}")
  assert_eq(r2l_latex("a = false"), "a = \\text{false}")
  assert_eq(r2l_latex("a = true && false"), "a = \\text{true} \\land \\text{false}")
  let s_cmp = r2l_latex("0 < x <= 3")
  assert_true(s_cmp.contains("0 < x"))
  assert_true(s_cmp.contains("\\le"))
  assert_true(s_cmp.contains("3"))
  assert_eq(r2l_latex("x == 3"), "x = 3")
  let s_ne = r2l_latex("a != b")
  assert_true(s_ne.contains("\\ne"))
  assert_eq(r2l_latex("a and b"), "a \\land b")
  assert_eq(r2l_latex("a or b"), "a \\lor b")
  assert_eq(r2l_latex("a xor b"), "a \\oplus b")
  assert_eq(r2l_latex("not a"), "\\neg a")
  let s_not = r2l_latex("not (a == b)")
  assert_true(s_not.contains("\\neg"))
  assert_true(s_not.contains("a = b"))
  let s_to = r2l_latex("a = x -> x > 1")
  assert_true(s_to.contains("\\to"))
  assert_true(s_to.contains("x > 1"))
  // 绝对值条:abs[x] 与 ||x|| 都排版为 \left| ... \right|
  assert_eq(
    r2l_latex("||-3|| + ||-2||"),
    "\\left|-3\\right| + \\left|-2\\right|",
  )
  assert_eq(
    r2l_latex("l|| -2 + ||-3|| r||"),
    "\\left|-2 + \\left|-3\\right|\\right|",
  )
  // 花括号数组/嵌套
  assert_eq(r2l_latex("a = {1, 2}"), "a = \\{1, 2\\}")
  assert_eq(
    r2l_latex("a = {{1,2},{2,3}}"),
    "a = \\{\\{1, 2\\}, \\{2, 3\\}\\}",
  )
  // 索引链/属性
  assert_eq(r2l_latex("a = b[1][2]"), "a = b[1][2]")
  assert_eq(r2l_latex("a = b.len"), "a = b.\\text{len}")
  assert_eq(r2l_latex("a = b.shape[1]"), "a = b.\\text{shape}[1]")
  assert_eq(r2l_latex("a = b[2,3]"), "a = b[2, 3]")
  // 迭代器
  let s_iter = r2l_latex("n in 1..4")
  assert_true(s_iter.contains("\\in"))
  assert_true(s_iter.contains("1..4"))
  // var 预声明
  let s_var = r2l_latex("var d @m")
  assert_true(s_var.contains("\\text{var}"))
  assert_true(s_var.contains("\\mathrm{m}"))
  assert_true(s_var.contains("d"))
  let s_var2 = r2l_latex("var x")
  assert_true(s_var2.contains("\\text{var}"))
  assert_true(s_var2.contains("x"))
  // table 占位(由 D 的表格 LaTeX 负责实际排版)
  let ts = ["table[", "  n in 1..2", "  x[n]", "]"].join("\n")
  assert_eq(r2l_latex(ts), "\\text{[table]}")
  // 旧行为回归:赋值/测量/公式照排不变
  assert_eq(r2l_latex("x = 2"), "x = 2")
  let s_meas = r2l_latex("d = 2.50 ± 0.03 cm")
  assert_true(s_meas.contains("\\pm"))
  assert_true(s_meas.contains("\\mathrm{cm}"))
  let s_eq = r2l_latex("1 m == 100 cm")
  assert_true(s_eq.contains("\\mathrm{m}"))
  assert_true(s_eq.contains("="))
  assert_true(s_eq.contains("\\mathrm{cm}"))
  // solve 首参旧方程仍是 EEq → "="
  let s_solve = r2l_latex("solve[x^2==4, x]")
  assert_true(s_solve.contains("\\text{solve}"))
  assert_true(s_solve.contains("x^{2} = 4"))
  // 缺测
  let s_miss = r2l_latex("a = {1, _}")
  assert_true(s_miss.contains("\\{"))
  assert_true(s_miss.contains("\\_"))
}

///|
test "R2-A 自动续行:括号/数组/绝对值未闭合、行尾运算符/箭头;顶层换行结束语句" {
  // 行尾运算符/定义符可续行
  let out = r2l_run_lines([
    "x = 1 +\n  2", "x", "y = 2 *\n  (3 + 4)", "y", "f[t_] :=\n  t^2",
    "f[5]", "z = 1\n", "a = (1 +\n 2)", "a",
  ])
  r2l_ok(out)
  assert_eq(r2l_int(out.results[1].value), 3L)
  assert_eq(r2l_int(out.results[3].value), 14L)
  assert_eq(r2l_int(out.results[5].value), 25L)
  assert_eq(r2l_int(out.results[6].value), 1L)
  // lead 提醒的真实续行:赋值右侧跨行括号
  assert_eq(r2l_int(out.results[7].value), 3L)
  assert_eq(r2l_int(out.results[8].value), 3L)
  // 括号/数组未闭合:括号内换行不结束语句(注释里的 ) 不参与配对)
  let o2 = r2l_run_lines(["(1 + 2\n) * 3", "(1 + 2 # 注释里的 )\n)"])
  r2l_ok(o2)
  assert_eq(r2l_int(o2.results[0].value), 9L)
  assert_eq(r2l_int(o2.results[1].value), 3L)
  // 多行数组:AST 层验证(运行值由 B 的数组钩子负责)
  match r2l_parse_ok("{1,\n 2,\n 3}") {
    EArray(items, _) => assert_eq(items.length(), 3)
    _ => abort("多行数组应解析为 EArray")
  }
}

///|
test "R2-A 自动续行:箭头与绝对值;顶层非续行换行报语法错误并定位" {
  // 行尾箭头
  assert_eq(r2l_src("x ->\n x > 1"), "x -> (x > 1)")
  // 未闭合的绝对值可跨行(隐式 || 与显式 l||/r||)
  assert_eq(r2l_src("||-2 +\n 3||"), "abs[(-2) + 3]")
  assert_eq(r2l_src("||-2\n+ 3||"), "abs[(-2) + 3]")
  assert_eq(r2l_src("l|| -2\n+ 3 r||"), "abs[(-2) + 3]")
  // 顶层换行即语句结束:换行后还有内容 → 定位到第二行开头
  let d1 = r2l_one_err(r2l_run1("a = 1\nb = 2"))
  assert_eq(d1.code, "syntax")
  assert_eq(d1.line, 2)
  assert_eq(d1.col_start, 1)
  assert_true(d1.message.contains("换行后还有内容"))
  let d2 = r2l_one_err(r2l_run1("a = 1\n+ 2"))
  assert_eq(d2.code, "syntax")
  assert_eq(d2.line, 2)
  assert_eq(d2.col_start, 1)
  assert_true(d2.message.contains("换行"))
  let d3 = r2l_one_err(r2l_run1("x = 2\ny = 3"))
  assert_eq(d3.code, "syntax")
  assert_eq(d3.line, 2)
}

///|
fn r2l_ctx_with_f() -> Ctx {
  let ctx = t_ctx_for_test()
  let sp : Span = { line: 1, col_start: 1, col_end: 2 }
  let def : FormulaDef = {
    name: "f",
    params: ["x"],
    outputs: [],
    body: SExpr(EVar("x", sp)),
  }
  ctx.formulas["f"] = def
  ctx
}

///|
fn r2l_eval_src(ctx : Ctx, src : String) -> Result[Value, Diagnostic] {
  match parse_expr_source("t", src) {
    Err(d) => Err(d)
    Ok(e) => eval_expr(ctx, e, empty_scope())
  }
}

///|
test "R2-A 比较链中间项只求值一次:直接以公式调用计数 ctx.serial" {
  // f[2] 每次求值让 call_formula 的 ctx.serial += 1;因此链结束后 serial 即求值次数。
  let ctx = r2l_ctx_with_f()
  match r2l_eval_src(ctx, "1 < f[2] < 3") {
    Ok(VBool(true)) => assert_true(true)
    _ => abort("1 < f[2] < 3 应为 true")
  }
  assert_eq(ctx.serial, 1)
  // 两个不同的中间项各求一次(不是把整个中间表达式求两次)
  let ctx2 = r2l_ctx_with_f()
  match r2l_eval_src(ctx2, "0 < f[1] <= f[2] < 4") {
    Ok(VBool(true)) => assert_true(true)
    _ => abort("0 < f[1] <= f[2] < 4 应为 true")
  }
  assert_eq(ctx2.serial, 2)
  // 穿插 == 的同向链:中间项也只一次
  let ctx3 = r2l_ctx_with_f()
  match r2l_eval_src(ctx3, "1 < f[2] == 2 < 3") {
    Ok(VBool(true)) => assert_true(true)
    _ => abort("1 < f[2] == 2 < 3 应为 true")
  }
  assert_eq(ctx3.serial, 1)
  // 首次比较为假即短路:中间项求值一次后不再继续,后面的项也不求值
  let ctx4 = r2l_ctx_with_f()
  match r2l_eval_src(ctx4, "0 < f[0] <= 3") {
    Ok(VBool(false)) => assert_true(true)
    _ => abort("0 < f[0] <= 3 应为 false")
  }
  assert_eq(ctx4.serial, 1)
  let ctx5 = r2l_ctx_with_f()
  match r2l_eval_src(ctx5, "3 < f[1] < 5") {
    Ok(VBool(false)) => assert_true(true)
    _ => abort("3 < f[1] < 5 应为 false")
  }
  assert_eq(ctx5.serial, 1)
  // 对照:显式两次求值才计 2
  let ctx6 = r2l_ctx_with_f()
  match r2l_eval_src(ctx6, "f[2] + f[2]") {
    Ok(VInt(4L)) => assert_true(true)
    _ => abort("f[2] + f[2] 应为 4")
  }
  assert_eq(ctx6.serial, 2)
}

///|
test "R2-A solve/nsolve 方程参数 AST:旧单方程仍 EEq;新数组元素 ECompare(==)" {
  match r2l_parse_ok("solve[t^2==4, t]") {
    ECall("solve", args, _) => {
      assert_eq(args.length(), 2)
      match args[0] {
        EEq(_, _, _) => assert_true(true)
        _ => abort("旧单方程 solve 第一参应保持 EEq")
      }
      match args[1] {
        EVar("t", _) => assert_true(true)
        _ => abort("solve 未知量应为 EVar")
      }
    }
    _ => abort("solve[...] 应为 ECall")
  }
  match r2l_parse_ok("solve[{2*x+y==5, x-y==1}, {x,y}]") {
    ECall("solve", args, _) => {
      assert_eq(args.length(), 2)
      match args[0] {
        EArray(eqs, _) => {
          assert_eq(eqs.length(), 2)
          for eq in eqs {
            match eq {
              ECompare(ops, cmps, _) => {
                assert_eq(ops.length(), 2)
                assert_eq(cmps.length(), 1)
                assert_eq(cmps[0], "==")
              }
              _ => abort("方程数组元素应为单 == 的 ECompare")
            }
          }
        }
        _ => abort("solve 第一参应为 EArray")
      }
      match args[1] {
        EArray(vars, _) => assert_eq(vars.length(), 2)
        _ => abort("solve 未知量列表应为 EArray")
      }
    }
    _ => abort("solve[...] 应为 ECall")
  }
  match r2l_parse_ok("nsolve[cos[x]==x, {x, 0.7}]") {
    ECall("nsolve", args, _) => {
      assert_eq(args.length(), 2)
      match args[0] {
        ECompare(ops, cmps, _) => {
          assert_eq(ops.length(), 2)
          assert_eq(cmps[0], "==")
          match ops[0] {
            ECall("cos", ca, _) => assert_eq(ca.length(), 1)
            _ => abort("nsolve 左侧应为 cos[x]")
          }
        }
        _ => abort("nsolve 方程应为 ECompare(==)")
      }
      match args[1] {
        EArray(vars, _) => assert_eq(vars.length(), 2)
        _ => abort("nsolve 初值列表应为 EArray")
      }
    }
    _ => abort("nsolve[...] 应为 ECall")
  }
  // 旧 solve 单方程(非 ==)仍在求值阶段报 params,消息含 ==
  let d = r2l_one_err(r2l_run1("solve[t+1, t]"))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("=="))
}
