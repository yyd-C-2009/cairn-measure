// R4.2 for 语句级控制流白盒测试:作用域、嵌套、预算、诊断、测量传播与兼容性。

///|
fn r42_cells(lines : Array[String]) -> Array[CellInput] {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c" + i.to_string(), source: s })
  }
  cells
}

///|
fn r42_run(lines : Array[String]) -> RunOutcome {
  run_cells(r42_cells(lines))
}

///|
fn r42_ok(out : RunOutcome, what : String) -> Unit raise {
  if out.errors.length() > 0 {
    let d = out.errors[0]
    fail(what + ": [" + d.code + "] " + d.message + " @" + d.cell)
  }
}

///|
fn r42_val(out : RunOutcome, i : Int32) -> Value {
  if i < 0 || i >= out.results.length() {
    abort("结果下标越界:" + i.to_string())
  }
  out.results[i].value
}

///|
fn r42_int(v : Value) -> Int64 raise {
  match v {
    VInt(i) => i
    VReal(d) =>
      if d == d.round() {
        d.to_int64()
      } else {
        fail("期望整数,得到实数 " + d.to_string())
        abort("unreachable")
      }
    _ => {
      fail("期望整数,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r42_meas(v : Value) -> Measure raise {
  match v {
    VMeasure(m) => m
    _ => {
      fail("期望测量量,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r42_err(lines : Array[String], what : String) -> Diagnostic raise {
  let out = r42_run(lines)
  if out.errors.length() != 1 {
    fail(
      what +
      ": 期望 1 个错误,得到 " +
      out.errors.length().to_string() +
      (if out.errors.length() > 0 { " [" + out.errors[0].message + "]" } else { "" }),
    )
  }
  out.errors[0]
}

///|
test "R4.2 基础累加、平方和、步长范围与数组遍历" {
  let out = r42_run([
    "s = 0",
    "for (i in 1..10) {\n  s = s + i\n}",
    "s",
    "q = 0",
    "for (i in 1..10) {\n  q = q + i^2\n}",
    "q",
    "o = 0",
    "for (i in 1..10..2) {\n  o = o + i\n}",
    "o",
    "xs = {1, 2, 3, 4}",
    "a = 0",
    "for (v in xs) {\n  a = a + v\n}",
    "a",
  ])
  r42_ok(out, "基础")
  assert_eq(r42_int(r42_val(out, 2)), 55L)
  assert_eq(r42_int(r42_val(out, 5)), 385L)
  assert_eq(r42_int(r42_val(out, 8)), 25L)
  assert_eq(r42_int(r42_val(out, 12)), 10L)
  // for 语句本身返回循环体最后一次语句值
  assert_eq(r42_int(r42_val(out, 1)), 55L)
}

///|
test "R4.2 空序列、单元素序列与外层累加器保留" {
  let out = r42_run([
    "s = 7",
    "for (i in 1..0) {\n  s = s + i\n}",
    "s",
    "t = 0",
    "for (i in 5..5) {\n  t = t + i\n}",
    "t",
  ])
  r42_ok(out, "空序列/单元素")
  assert_eq(r42_int(r42_val(out, 2)), 7L)
  assert_eq(r42_int(r42_val(out, 5)), 5L)
}

///|
test "R4.2 循环变量与循环体局部变量退出作用域" {
  let out = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  s = s + i\n}",
    "i",
  ])
  assert_true(out.errors.length() == 1)
  assert_eq(out.errors[0].code, "undefined")
  assert_true(out.results.length() == 2)
  assert_eq(r42_int(r42_val(out, 1)), 6L)

  let out2 = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  u = i * 2\n  s = s + u\n}",
    "u",
  ])
  assert_true(out2.errors.length() == 1)
  assert_eq(out2.errors[0].code, "undefined")

  // var 声明在循环体内也是每轮局部,退出后不可见
  let out3 = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  var t\n  t = i^2\n  s = s + t\n}",
    "s",
    "t",
  ])
  assert_eq(out3.errors.length(), 1)
  assert_eq(out3.errors[0].code, "undefined")
  assert_eq(r42_int(r42_val(out3, 2)), 14L)
}

///|
test "R4.2 嵌套循环、同名遮蔽与循环变量只读" {
  let out = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  for (j in 1..4) {\n    s = s + i*j\n  }\n}",
    "s",
  ])
  r42_ok(out, "嵌套")
  assert_eq(r42_int(r42_val(out, 2)), 60L)

  // 内外循环变量同名:内层遮蔽后恢复外层绑定
  let out2 = r42_run([
    "s = 0",
    "q = 0",
    "for (i in 1..2) {\n  s = s + i\n  for (i in 10..10) {\n    q = q + i\n  }\n  s = s + i*100\n}",
    "s",
    "q",
  ])
  r42_ok(out2, "同名遮蔽")
  assert_eq(r42_int(r42_val(out2, 3)), 303L)
  assert_eq(r42_int(r42_val(out2, 4)), 20L)

  // 外层循环体局部变量在内层循环中可被更新,并在外层轮次结束后清理
  let out3 = r42_run([
    "s = 0",
    "for (i in 1..2) {\n  u = 0\n  for (j in 1..3) {\n    u = u + j\n  }\n  s = s + u\n}",
    "s",
  ])
  r42_ok(out3, "嵌套作用域链")
  assert_eq(r42_int(r42_val(out3, 2)), 12L)

  let d = r42_err(
    ["s = 0", "for (i in 1..3) {\n  i = i + 1\n}"],
    "修改循环变量",
  )
  assert_eq(d.code, "params")
  assert_true(d.message.contains("循环变量"))
  assert_eq(d.line, 2)
}

///|
test "R4.2 单行分号、多行续行与 10000 次边界" {
  let out = r42_run([
    "s = 0",
    "t = 0",
    "for (i in 1..3) { s = s + i; t = t + 1 }",
    "s",
    "t",
  ])
  r42_ok(out, "单行分号")
  assert_eq(r42_int(r42_val(out, 3)), 6L)
  assert_eq(r42_int(r42_val(out, 4)), 3L)

  let out2 = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  s = s +\n    i\n}",
    "s",
  ])
  r42_ok(out2, "多行续行")
  assert_eq(r42_int(r42_val(out2, 2)), 6L)

  let out3 = r42_run([
    "s = 0",
    "for (i in 1..10000) {\n  s = s + 1\n}",
    "s",
  ])
  r42_ok(out3, "10000 边界")
  assert_eq(r42_int(r42_val(out3, 2)), 10000L)
}

///|
test "R4.2 迭代预算超限与嵌套共享预算" {
  let d = r42_err(
    ["s = 0", "for (i in 1..10001) {\n  s = s + 1\n}"],
    "范围超预算",
  )
  assert_eq(d.code, "limit")

  let d2 = r42_err(
    ["s = 0", "for (i in 1..101) {\n  for (j in 1..101) {\n    s = s + 1\n  }\n}"],
    "嵌套共享预算",
  )
  assert_eq(d2.code, "limit")

  // 顺序顶层循环各自拥有预算(不因前一个循环消耗而误杀)
  let out = r42_run([
    "s = 0",
    "for (i in 1..6000) {\n  s = s + 1\n}",
    "for (i in 1..6000) {\n  s = s + 1\n}",
    "s",
  ])
  r42_ok(out, "顺序循环预算")
  assert_eq(r42_int(r42_val(out, 3)), 12000L)
}

///|
test "R4.2 循环体错误立即停止并保留位置、不提交该单元" {
  let out = r42_run([
    "s = 0",
    "for (i in 1..3) {\n  s = s + nope\n}",
    "s",
  ])
  assert_eq(out.errors.length(), 1)
  assert_eq(out.errors[0].code, "undefined")
  assert_eq(out.errors[0].line, 2)
  assert_eq(out.errors[0].col_start, 11)
  assert_eq(out.errors[0].col_end, 15)
  // 出错单元不产生结果,后续单元不继续执行
  assert_eq(out.results.length(), 1)
  assert_eq(out.results[0].id, "c0")
}

///|
test "R4.2 带单位测量量遍历累加与同源/独立源传播" {
  let out = r42_run([
    "xs = {1 ± 0.1 m, 2 ± 0.1 m, 3 ± 0.1 m}",
    "s = 0 ± 0 m",
    "for (v in xs) {\n  s = s + v\n}",
    "s",
  ])
  r42_ok(out, "测量数组累加")
  let m = r42_meas(r42_val(out, 3))
  let (center, _, _) = m_display(m)
  assert_true((center - 6.0).abs() < 1.0e-12)
  assert_eq(unit_display(m.unit), "m")
  assert_true((m.sigma_canonical - 0.17320508075688773).abs() < 1.0e-12)

  // 同一测量变量反复相加:同源误差线性累加(相关)
  let out2 = r42_run([
    "a = 3 ± 0.2 m",
    "s = 0 ± 0 m",
    "for (i in 1..4) {\n  s = s + a\n}",
    "s",
  ])
  r42_ok(out2, "同源传播")
  let m2 = r42_meas(r42_val(out2, 3))
  let (c2, _, _) = m_display(m2)
  assert_true((c2 - 12.0).abs() < 1.0e-12)
  assert_true((m2.sigma_canonical - 0.8).abs() < 1.0e-12)
  assert_eq(measure_sources(m2).length(), 1)

  // 循环体内每次新建测量字面量:每轮来源独立,误差按平方和增长
  let out3 = r42_run([
    "s = 0 ± 0 m",
    "for (i in 1..4) {\n  s = s + (1 ± 0.1 m)\n}",
    "s",
  ])
  r42_ok(out3, "独立源传播")
  let m3 = r42_meas(r42_val(out3, 2))
  let (c3, _, _) = m_display(m3)
  assert_true((c3 - 4.0).abs() < 1.0e-12)
  assert_true((m3.sigma_canonical - 0.2).abs() < 1.0e-12)
  assert_eq(measure_sources(m3).length(), 4)
}

///|
test "R4.2 与 each、函数、$ 冻结捕获、Dict 数据处理兼容" {
  let out = r42_run([
    "sq[x] := x^2",
    "k = 2",
    "frozen[x] := $k*x",
    "k = 5",
    "xs = {1, 2, 3, 4}",
    "d = {\"a\": 2, \"b\": 3}",
    "s = 0",
    "for (i in 1..3) {\n  s = s + sq[i] + xs[i] + d[\"a\"]\n}",
    "s",
    "fr = 0",
    "for (i in 1..3) {\n  fr = fr + frozen[i]\n}",
    "fr",
    "ev = 0",
    "for (v in each[i^2, i in 1..4]) {\n  ev = ev + v\n}",
    "ev",
  ])
  r42_ok(out, "兼容")
  // (1+1+2)+(4+2+2)+(9+3+2)=26
  assert_eq(r42_int(r42_val(out, 8)), 26L)
  // $k 冻结为 2:2*(1+2+3)=12,不受 k 后改为 5 影响
  assert_eq(r42_int(r42_val(out, 11)), 12L)
  // each 结果作为可迭代序列:1+4+9+16=30
  assert_eq(r42_int(r42_val(out, 14)), 30L)

  let d = r42_err(
    ["for (i in 1..2) {\n  s = 1\n}", "s"],
    "循环内局部赋值不外泄",
  )
  assert_eq(d.code, "undefined")
}
