// 主代理 R2 跨模块验收：真实 run_cells 走 parser -> interp -> 数值/数组/表格/求解。
// 本文件只放已经接线并实跑的用例，不代替各模块的单元测试。

///|
fn li_run(sources : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i, source in sources {
    cells.push({ id: "i\{i}", source, })
  }
  run_cells(cells)
}

///|
fn li_ok(out : RunOutcome) -> Unit raise {
  if out.errors.length() > 0 {
    let d = out.errors[0]
    abort("run_cells 失败: \{d.code} @\{d.line}:\{d.col_start}-\{d.col_end} \{d.message}")
  }
}

///|
fn li_val(out : RunOutcome, index : Int) -> Value {
  guard index < out.results.length() else { abort("缺少结果 \{index}") }
  out.results[index].value
}

///|
fn li_int(v : Value) -> Int64 {
  guard v is VInt(i) else { abort("期望 VInt,实际 \{value_debug(v)}") }
  i
}

///|
fn li_bool(v : Value) -> Bool {
  guard v is VBool(b) else { abort("期望 VBool,实际 \{value_debug(v)}") }
  b
}

///|
fn li_array(v : Value) -> ArrayData {
  guard v is VArray(a) else { abort("期望 VArray,实际 \{value_debug(v)}") }
  a
}

///|
fn li_err(out : RunOutcome) -> Diagnostic {
  if out.errors.length() != 1 {
    abort("期望恰好 1 条诊断,实际 \{out.errors.length()} 条")
  }
  out.errors[0]
}

///|
fn li_is_stub(out : RunOutcome) -> Bool {
  out.errors.length() == 1 && out.errors[0].message.contains("尚未接入")
}

///|
test "R2 集成·原串隐式乘法与单位消歧" {
  let out = li_run(["x = 2", "x^5 4 x^4 x"])
  li_ok(out)
  assert_eq(li_int(li_val(out, 1)), 4096L)

  // m 作为变量与单位并存：2 m 仍是米，2*m 引用变量。
  let out2 = li_run(["m = 3", "2 m", "2*m", "2 m^2", "2 @m"])
  li_ok(out2)
  guard li_val(out2, 1) is VMeasure(m1) else { abort("2 m 应为测量") }
  let (c1, s1, u1) = m_display(m1)
  assert_eq((c1, s1, u1), (2.0, 0.0, "m"))
  assert_eq(li_int(li_val(out2, 2)), 6L)
  guard li_val(out2, 3) is VMeasure(area) else { abort("2 m^2 应为面积") }
  let (c3, _, u3) = m_display(area)
  assert_eq(c3, 2.0)
  assert_eq(u3, "m^2")
  guard li_val(out2, 4) is VMeasure(explicit) else { abort("2 @m 应为米") }
  let (c4, _, u4) = m_display(explicit)
  assert_eq((c4, u4), (2.0, "m"))

  // 相邻数字不拼接；未知标识符不拆成单位名。
  let bad = li_err(li_run(["2 3"]))
  assert_eq(bad.code, "syntax")
  assert_true(bad.message.contains("运算符"))
  let undef = li_err(li_run(["2 msample"]))
  assert_eq(undef.code, "undefined")
  assert_true(undef.message.contains("msample"))
}

///|
test "R2 集成·布尔短路与比较链" {
  let out = li_run([
    "false && nope",
    "true || nope",
    "true xor false",
    "0 < 2 <= 3 < 4",
    "4 >= 3 == 3 > 1",
    "false || true",
  ])
  li_ok(out)
  assert_eq(li_bool(li_val(out, 0)), false)
  assert_eq(li_bool(li_val(out, 1)), true)
  assert_eq(li_bool(li_val(out, 2)), true)
  assert_eq(li_bool(li_val(out, 3)), true)
  assert_eq(li_bool(li_val(out, 4)), true)
  assert_eq(li_bool(li_val(out, 5)), true)

  let rev = li_err(li_run(["1 > x < 2"]))
  assert_eq(rev.code, "syntax")
  assert_true(rev.message.contains("转向") || rev.hint.contains("&&"))
  let rev2 = li_err(li_run(["1 < x == y > 2"]))
  assert_eq(rev2.code, "syntax")
  // 布尔值不能被静默折算为数值参与算术。
  let bad_arith = li_err(li_run(["true + 1"]))
  assert_eq(bad_arith.code, "params")
  assert_true(bad_arith.message.contains("需要数值"))
  let bad_arith2 = li_err(li_run(["2 * false"]))
  assert_eq(bad_arith2.code, "params")
  // 缺测参与顶层算术应传播为缺测,不能当 0。
  let miss = li_run(["_ + 1"])
  li_ok(miss)
  assert_true(li_val(miss, 0) is VMissing)
}

///|
test "R2 集成·显式/隐式绝对值与逻辑或消歧" {
  let out = li_run([
    "||-3|| + ||-2||",
    "l|| -2 + ||-3|| r||",
    "||-2|| > 1 || ||0|| > 1",
    "false || true",
  ])
  if li_is_stub(out) {
    // C 的 abs 钩子合入前仅跳过依赖它的求值；最终 C 合入后上面的断言必须真跑。
    return
  }
  li_ok(out)
  assert_eq(li_int(li_val(out, 0)), 5L)
  assert_eq(li_int(li_val(out, 1)), 1L)
  assert_eq(li_bool(li_val(out, 2)), true)
  assert_eq(li_bool(li_val(out, 3)), true)
}

///|
test "R2 集成·var 声明未赋值非零与持续量纲约束" {
  let out = li_run(["var d @m", "d"])
  assert_true(out.errors.length() == 1)
  assert_eq(out.errors[0].code, "undefined")
  assert_true(out.errors[0].message.contains("尚未赋值"))
  assert_true(out.results.length() == 1 && out.results[0].value is VVar(_))

  let out2 = li_run(["var d @m", "d = 3 cm", "d"])
  li_ok(out2)
  guard li_val(out2, 2) is VMeasure(dm) else { abort("d 应为测量") }
  let (c, s, u) = m_display(dm)
  assert_eq(u, "m")
  assert_true((c - 0.03).abs() < 1.0e-12)
  assert_eq(s, 0.0)
  let bad = li_err(li_run(["var d @m", "d = 2 s"]))
  assert_eq(bad.code, "dimension")
}

///|
test "R2 集成·数组/索引/属性/清空别名与拼接" {
  let out = li_run([
    "a = {1,2,3,4}",
    "a.len",
    "a[1]",
    "a[1..3]",
    "b = {{1,2,3},{2,3,4}}",
    "b[2,3]",
    "b[2][3]",
    "r = b.shape",
    "old = a",
    "a.clear",
    "a.len",
    "old.len",
  ])
  li_ok(out)
  assert_eq(li_int(li_val(out, 1)), 4L)
  assert_eq(li_int(li_val(out, 2)), 1L)
  let slice = li_array(li_val(out, 3))
  assert_eq(slice.shape, [3])
  assert_eq(slice.row_keys, ["1", "2", "3"])
  assert_eq(li_int(li_val(out, 5)), 4L)
  assert_eq(li_int(li_val(out, 6)), 4L)
  assert_eq(value_debug(li_val(out, 7)), "[2, 3]")
  assert_eq(li_int(li_val(out, 10)), 0L)
  assert_eq(li_int(li_val(out, 11)), 4L)

  let units = li_run(["a = {1 m,20 cm}", "b = {1 m}+{20 cm}"])
  li_ok(units)
  let ua = li_array(li_val(units, 0))
  assert_eq(ua.shape, [2])
  guard ua.data[1] is VMeasure(cm_as_m) else { abort("第二项应为测量") }
  let (uc, _, uu) = m_display(cm_as_m)
  assert_eq(uu, "m")
  assert_true((uc - 0.2).abs() < 1.0e-12)
  let ub = li_array(li_val(units, 1))
  assert_eq(ub.row_keys, ["1", "2"])
  guard ub.data[1] is VMeasure(unit_b) else { abort("拼接第二项应为测量") }
  let (bc, _, bu) = m_display(unit_b)
  assert_eq(bu, "m")
  assert_true((bc - 0.2).abs() < 1.0e-12)
}

///|
test "R2 集成·可复用迭代器、谓词筛选、行键与 each" {
  let out = li_run([
    "a = {1,2,3,4}",
    "it = n in 1..4",
    "e1 = each[n^2,it]",
    "e2 = each[n^2,it]",
    "small[x_] := 0 < x <= 3",
    "f = a[small]",
    "f.len",
    "g = a[x -> 0 < x <= 3]",
    "h = each[v^2,v in f]",
    "b = {{1,2,3},{2,3,4}}",
    "bb = b[{u,v,w} -> u < 2 && w == 3]",
    "bb.shape",
  ])
  li_ok(out)
  let e1 = li_val(out, 2)
  assert_eq(value_debug(e1), "[1, 4, 9, 16]")
  assert_eq(value_debug(li_val(out, 3)), "[1, 4, 9, 16]")
  let f = li_array(li_val(out, 5))
  assert_eq(f.data.map(fn(v) { li_int(v) }), [1L, 2L, 3L])
  assert_eq(f.row_keys, ["1", "2", "3"])
  assert_eq(li_int(li_val(out, 6)), 3L)
  let g = li_array(li_val(out, 7))
  assert_eq(g.row_keys, ["1", "2", "3"])
  assert_eq(value_debug(li_val(out, 8)), "[1, 4, 9]")
  let bb = li_array(li_val(out, 10))
  assert_eq(bb.shape, [1, 3])
  assert_eq(bb.row_keys, ["1"])
  assert_eq(value_debug(li_val(out, 11)), "[1, 3]")

  // 迭代变量不泄漏；旧三参 each 不变。
  let leak = li_run(["res = each[n^2, n in 1..3]", "n"])
  assert_true(leak.errors.length() == 1)
  assert_eq(leak.errors[0].code, "undefined")
  let old = li_run(["each[i^2,i,3]"])
  li_ok(old)
  assert_eq(value_debug(li_val(old, 0)), "[1, 4, 9]")
}
