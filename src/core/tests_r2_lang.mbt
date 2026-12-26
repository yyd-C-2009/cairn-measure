// A 负责:R2 语言核心测试(§1 隐式乘法/单位消歧、§2 布尔/比较链/绝对值、
// §3 预声明/保留名/续行,以及新节点 LaTeX 与 table/数组/迭代的解析形状)。
// B/C/D 未实现的钩子路径(消息含"尚未接入")按跳过处理,集成期跑真值。

///|
fn r_run1(src : String) -> RunOutcome {
  run_cells([{ id: "t", source: src, }])
}

///|
fn r_run_lines(lines : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c\{i}", source: s, })
  }
  run_cells(cells)
}

///|
fn r_one_err(out : RunOutcome) -> Diagnostic {
  if out.errors.length() != 1 {
    abort("期望恰好一个错误,得到 \{out.errors.length()}")
  }
  out.errors[0]
}

///|
fn r_int(v : Value) -> Int64 {
  guard v is VInt(i) else { abort("期望整数,得到 \{value_debug(v)}") }
  i
}

///|
fn r_real(v : Value) -> Double {
  guard v is VReal(d) else { abort("期望实数") }
  d
}

///|
fn r_bool(v : Value) -> Bool {
  guard v is VBool(b) else { abort("期望布尔值") }
  b
}

///|
fn r_is_stub(out : RunOutcome) -> Bool {
  out.errors.length() == 1 && out.errors[0].message.contains("尚未接入")
}

///|
test "R2§1 原串:x^5 4 x^4 x 等价 x^5*4*x^4*x,x=2 时 4096" {
  // 未定义 x:变量诊断(不再当单位/多余内容);求值从左到右,首个 x 报错
  let d = r_one_err(r_run1("x^5 4 x^4 x"))
  assert_eq(d.code, "undefined")
  assert_eq(d.message, "未定义的名称 x")
  assert_eq(d.col_start, 1)
  // x=2 → 4096
  let out = r_run_lines(["x = 2", "x^5 4 x^4 x"])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_int(out.results[1].value), 4096L)
  // 跨行同样成立(空格/换行不结束语句)
  let out2 = r_run_lines(["x = 2", "x^5\n4 x^4\nx"])
  assert_eq(out2.errors.length(), 0)
  assert_eq(r_int(out2.results[1].value), 4096L)
}

///|
test "R2§1 隐式乘法与优先级" {
  let out = r_run_lines(["x = 3", "2x", "4 x", "x x", "2 (3+4)", "(1+2)(3+4)"])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_int(out.results[1].value), 6L)
  assert_eq(r_int(out.results[2].value), 12L)
  assert_eq(r_int(out.results[3].value), 9L)
  assert_eq(r_int(out.results[4].value), 14L)
  assert_eq(r_int(out.results[5].value), 21L)
  // 隐式乘法与显式乘除同级、从左到右:6 / 2 x = (6/2)*x = 9(除法得实数)
  let out2 = r_run_lines(["x = 3", "6 / 2 x"])
  assert_eq(r_real(out2.results[1].value), 9.0)
  // 幂右结合且优先于乘法:2^3^2 = 512;x^5 4 = x^5 * 4
  assert_eq(r_int(r_run1("2^3^2").results[0].value), 512L)
  // 公式调用后接相邻因子
  let out3 = r_run_lines(["f[x_] := x*10", "f[3] 2"])
  assert_eq(out3.errors.length(), 0)
  assert_eq(r_int(out3.results[1].value), 60L)
}

///|
test "R2§1 相邻数值字面量不拼接,报缺运算符" {
  let d1 = r_one_err(r_run1("2 3"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("运算符"))
  assert_eq(d1.col_start, 3)
  let d2 = r_one_err(r_run1("1 2 3"))
  assert_eq(d2.code, "syntax")
  let d3 = r_one_err(r_run1("2.5 3"))
  assert_eq(d3.code, "syntax")
}

///|
test "R2§1 单位读法:2 m 米、2*m 变量、2 m^2 面积、2 @m 显式米" {
  if !is_known_unit("m") {
    assert_true(true)
  } else {
    // 2 m:数量写法保留米
    let out = r_run1("2 m")
    assert_eq(out.errors.length(), 0)
    guard out.results[0].value is VMeasure(m1) else { abort("期望测量量") }
    assert_eq(unit_display(m1.unit), "m")
    // 2*m:强制引用变量(未定义时报变量诊断,不是单位)
    let d = r_one_err(r_run1("2*m"))
    assert_eq(d.code, "undefined")
    assert_eq(d.message, "未定义的名称 m")
    // 同名绑定存在时 2 m 仍是单位、2*m 仍是变量
    let out2 = r_run_lines(["m = 7", "2 m", "2*m"])
    assert_eq(out2.errors.length(), 0)
    guard out2.results[1].value is VMeasure(m2) else { abort("2 m 应是单位") }
    assert_eq(unit_display(m2.unit), "m")
    assert_eq(r_int(out2.results[2].value), 14L)
    // 2 m^2:面积
    let out3 = r_run1("2 m^2")
    assert_eq(out3.errors.length(), 0)
    guard out3.results[0].value is VMeasure(m3) else { abort("期望面积") }
    guard unit_dim_key(m3.unit) is Ok(k3) else { abort("dim") }
    assert_eq(k3, "m^2")
    // 2 @m:显式米
    let out4 = r_run1("2 @m")
    assert_eq(out4.errors.length(), 0)
    guard out4.results[0].value is VMeasure(m4) else { abort("期望测量量") }
    assert_eq(unit_display(m4.unit), "m")
    // 2 @cm:显式厘米
    let out5 = r_run1("2 @cm")
    guard out5.results[0].value is VMeasure(m5) else { abort("期望测量量") }
    assert_eq(unit_display(m5.unit), "cm")
    // 组合单位与 @:2 @m/s
    let out6 = r_run1("2 @m/s")
    guard out6.results[0].value is VMeasure(m6) else { abort("期望测量量") }
    assert_eq(unit_display(m6.unit), "m/s")
  }
}

///|
test "R2§1 不拆 x/x1/msample;单位只在合法后缀位置" {
  let d1 = r_one_err(r_run1("x1"))
  assert_eq(d1.message, "未定义的名称 x1")
  let d2 = r_one_err(r_run1("2 msample"))
  assert_eq(d2.message, "未定义的名称 msample")
  // 已定义时不拆名
  let out = r_run_lines(["msample = 4", "2 msample", "x1 = 5", "2x1"])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_int(out.results[1].value), 8L)
  assert_eq(r_int(out.results[3].value), 10L)
  // 2ms 按无空格旧规则仍要空格(ms 是已知单位)
  let d3 = r_one_err(r_run1("2ms"))
  assert_eq(d3.code, "syntax")
  assert_true(d3.message.contains("空格"))
}

///|
test "R2§2 布尔值与逻辑运算" {
  assert_true(r_bool(r_run1("true").results[0].value))
  assert_eq(r_bool(r_run1("false").results[0].value), false)
  assert_eq(r_bool(r_run1("1 < 2").results[0].value), true)
  assert_eq(r_bool(r_run1("2 == 2").results[0].value), true)
  assert_eq(r_bool(r_run1("1 != 2").results[0].value), true)
  assert_eq(r_bool(r_run1("not true").results[0].value), false)
  assert_eq(r_bool(r_run1("!false").results[0].value), true)
  assert_eq(r_bool(r_run1("true && false").results[0].value), false)
  assert_eq(r_bool(r_run1("true and false").results[0].value), false)
  assert_eq(r_bool(r_run1("true || false").results[0].value), true)
  assert_eq(r_bool(r_run1("false or true").results[0].value), true)
  assert_eq(r_bool(r_run1("true xor true").results[0].value), false)
  assert_eq(r_bool(r_run1("true xor false").results[0].value), true)
  // 优先级:not > and > xor > or
  assert_eq(r_bool(r_run1("true || false && false").results[0].value), true)
  assert_eq(r_bool(r_run1("not true || true").results[0].value), true)
  // 优先级 not > and > xor > or:(false && true) xor true = true
  assert_eq(r_bool(r_run1("false && true xor true").results[0].value), true)
}

///|
test "R2§2 && 与 || 短路:未定义支不求值" {
  assert_eq(r_bool(r_run1("false && undefined_name").results[0].value), false)
  assert_eq(r_bool(r_run1("true || undefined_name").results[0].value), true)
  // xor 不短路:右侧除零必须报错
  let d = r_one_err(r_run1("false xor 1/0"))
  assert_eq(d.code, "domain")
  assert_eq(d.message, "除零")
  // 左侧类型错误(条件必须返回布尔值)
  let d2 = r_one_err(r_run1("1 && true"))
  assert_eq(d2.code, "params")
  let d3 = r_one_err(r_run1("not 1"))
  assert_eq(d3.code, "params")
}

///|
test "R2§2 比较链:全升/全降/穿插 ==,中间只出现一次" {
  let out = r_run_lines(["a = 1", "b = 5", "0 < a <= 3 < b", "0 < a <= 3 < 2"])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_bool(out.results[2].value), true)
  assert_eq(r_bool(out.results[3].value), false)
  assert_eq(r_bool(r_run1("5 > 4 >= 3").results[0].value), true)
  assert_eq(r_bool(r_run1("1 == 1 < 5").results[0].value), true)
  assert_eq(r_bool(r_run1("1 < 1 == 1").results[0].value), false)
  // 单个比较与 != 独立二元
  assert_eq(r_bool(r_run1("3 >= 3").results[0].value), true)
  assert_eq(r_bool(r_run1("1 != 2").results[0].value), true)
}

///|
test "R2§2 比较链拒绝方向反转,定位转向处并建议拆 &&" {
  // 1 > x < 2:< 是转向处(第 7 列)
  let d = r_one_err(r_run1("1 > x < 2"))
  assert_eq(d.code, "syntax")
  assert_true(d.message.contains("方向"))
  assert_true(d.hint.contains("&&"))
  assert_eq(d.col_start, 7)
  // 1 < x == y > 2:== 不重置方向,> 是转向处(第 12 列)
  let d2 = r_one_err(r_run1("1 < x == y > 2"))
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("方向"))
  assert_eq(d2.col_start, 12)
  // != 不能进链
  let d3 = r_one_err(r_run1("1 != 2 < 3"))
  assert_eq(d3.code, "syntax")
  assert_true(d3.message.contains("!="))
}

///|
test "R2§2 比较链惰性求值:遇假即停,后续操作数不再求值" {
  // 5 < 1 为假 → zz 不求值,无未定义错误
  let out = r_run1("5 < 1 <= zz")
  assert_eq(out.errors.length(), 0)
  assert_eq(r_bool(out.results[0].value), false)
  // 前段为真 → zz 被求值,报未定义
  let d = r_one_err(r_run1("1 < 2 <= zz"))
  assert_eq(d.code, "undefined")
}

///|
test "R2§2 比较的量纲换算与不兼容" {
  if !is_known_unit("cm") {
    assert_true(true)
  } else {
    assert_eq(r_bool(r_run1("1 m < 90 cm").results[0].value), false)
    assert_eq(r_bool(r_run1("1 m > 90 cm").results[0].value), true)
    assert_eq(r_bool(r_run1("2 m == 200 cm").results[0].value), true)
    let d = r_one_err(r_run1("1 m < 1 s"))
    assert_eq(d.code, "dimension")
    assert_true(d.message.contains("量纲"))
    // 测量量与裸数比较:量纲不一致
    let d2 = r_one_err(r_run1("2 m < 1"))
    assert_eq(d2.code, "dimension")
  }
}

///|
test "R2§2 绝对值:abs[x] 与 ||x|| 四条规范示例(abs 求值待 C,stub 则跳过)" {
  let out = r_run_lines(["abs[-3] + abs[-2]", "||-3|| + ||-2||"])
  if r_is_stub(out) {
    // abs 走 C 的 r2_eval_math 钩子;未接入时只验证解析层
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    assert_eq(r_int(out.results[0].value), 5L)
    assert_eq(r_int(out.results[1].value), 5L)
    assert_eq(r_int(r_run1("l|| -2 + ||-3|| r||").results[0].value), 1L)
    let out2 = r_run1("||-2|| > 1 || ||0|| > 1")
    assert_eq(out2.errors.length(), 0)
    assert_eq(r_bool(out2.results[0].value), true)
    assert_eq(r_bool(r_run1("false || true").results[0].value), true)
    let out3 = r_run_lines(["x = -4", "abs[x]", "||-2||^2", "2*||-3||", "||2*||-3||||"])
    assert_eq(out3.errors.length(), 0)
    assert_eq(r_int(out3.results[1].value), 4L)
    assert_eq(r_int(out3.results[2].value), 4L)
    assert_eq(r_int(out3.results[3].value), 6L)
    assert_eq(r_int(out3.results[4].value), 6L)
  }
  // 解析层(不依赖 C):abs 嵌套与 bars 的 AST 形状
  guard latex_of_source("c", "l|| -2 + ||-3|| r||") is Ok(ls) else {
    abort("l|| r|| 解析失败")
  }
  assert_true(ls.contains("\\left|"))
}

///|
test "R2§2 绝对值消歧:未闭合/孤立 r||/逻辑或误用给出提示" {
  let d = r_one_err(r_run1("||-2 + 1"))
  assert_eq(d.code, "syntax")
  assert_true(d.message.contains("绝对值"))
  assert_true(d.hint.contains("or"))
  let d2 = r_one_err(r_run1("1 r|| 2"))
  assert_eq(d2.code, "syntax")
  assert_true(d2.message.contains("r||"))
  // 逻辑或作用于数值:eval 期布尔严格
  let d3 = r_one_err(r_run1("1 || 2"))
  assert_eq(d3.code, "params")
}

///|
test "R2§3 var 预声明:未赋值非零、输出 VVar" {
  let out = r_run_lines(["var x", "x"])
  assert_eq(out.errors.length(), 1)
  assert_eq(out.errors[0].code, "undefined")
  assert_true(out.errors[0].message.contains("已声明但尚未赋值"))
  // 声明语句输出 var x(未赋值)
  let out2 = r_run1("var x")
  assert_eq(out2.errors.length(), 0)
  assert_true(out2.results[0].value is VVar(_))
  assert_true(value_debug(out2.results[0].value).contains("var x"))
  // 后赋值
  let out3 = r_run_lines(["var x", "x = 5", "x"])
  assert_eq(out3.errors.length(), 0)
  assert_eq(r_int(out3.results[2].value), 5L)
  // 重复声明
  let d = r_one_err(r_run_lines(["var x", "var x"]))
  assert_eq(d.code, "params")
}

///|
test "R2§3 var d @m:量纲持续约束,可换算不可改量纲" {
  if !is_known_unit("cm") {
    assert_true(true)
  } else {
    let out = r_run_lines(["var d @m", "d = 3 cm", "d"])
    assert_eq(out.errors.length(), 0)
    guard out.results[2].value is VMeasure(m) else { abort("期望测量量") }
    // 3 cm 换算到声明单位 m
    let (c, _s, u) = m_display(m)
    assert_eq(c, 0.03)
    assert_eq(u, "m")
    // 改量纲 → 拒绝
    let d1 = r_one_err(r_run_lines(["var d @m", "d = 2 s"]))
    assert_eq(d1.code, "dimension")
    assert_true(d1.message.contains("量纲"))
    // 裸数赋给带量纲声明 → 拒绝
    let d2 = r_one_err(r_run_lines(["var d @m", "d = 5"]))
    assert_eq(d2.code, "dimension")
    // 已赋值后约束仍持续
    let d3 = r_one_err(r_run_lines(["var d @m", "d = 1 m", "d = 2 s"]))
    assert_eq(d3.code, "dimension")
    // var t @s 解析并赋值
    let out2 = r_run_lines(["var t @s", "t = 2 s", "t"])
    assert_eq(out2.errors.length(), 0)
    guard out2.results[2].value is VMeasure(mt) else { abort("期望测量量") }
    assert_eq(unit_display(mt.unit), "s")
  }
}

///|
test "R2§3 保留字与内置名禁用;index/origin 不受影响" {
  for name in ["true", "false", "in", "and", "or", "xor", "not"] {
    let d = r_one_err(r_run1("\{name} = 1"))
    assert_eq(d.code, "syntax")
    assert_true(d.message.contains("保留"))
  }
  // var 关键字
  let d = r_one_err(r_run1("var = 1"))
  assert_eq(d.code, "syntax")
  // 内置名不可定义
  let d2 = r_one_err(r_run1("min = 3"))
  assert_eq(d2.code, "syntax")
  let d3 = r_one_err(r_run1("e = 5"))
  assert_eq(d3.code, "syntax")
  // 形参/公式名同样受限
  let d4 = r_one_err(r_run1("f[and_] := 1"))
  assert_eq(d4.code, "syntax")
  let d5 = r_one_err(r_run1("min[x_] := x"))
  assert_eq(d5.code, "syntax")
  // index/origin 不受影响
  let out = r_run_lines(["index = 5", "origin = 2", "index + origin"])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_int(out.results[2].value), 7L)
}

///|
test "R2§2 e 常量与 1e-3 词法互不干扰" {
  let v = r_real(r_run1("e^2").results[0].value)
  assert_true(v - 7.3890560989306495 < 1.0e-9)
  assert_eq(r_real(r_run1("1e-3").results[0].value), 0.001)
  let v2 = r_real(r_run1("2e").results[0].value)
  assert_true(v2 - 5.43656365691809 < 1.0e-9)
  let d = r_one_err(r_run1("e[2]"))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("常量"))
}

///|
test "R2§2 换行自动续行:括号/绝对值未闭合、行尾运算符、注释不参与配对" {
  let out = r_run_lines([
    "a = (1 +\n 2)",
    "b = 2 *\n 3",
    "d = 1 + # 行尾注释\n 2",
    "f = 1 +\n\n 2",
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(r_int(out.results[0].value), 3L)
  assert_eq(r_int(out.results[1].value), 6L)
  assert_eq(r_int(out.results[2].value), 3L)
  assert_eq(r_int(out.results[3].value), 3L)
  // 绝对值跨行(解析层;求值待 C)
  guard latex_of_source("c", "g = ||-2 +\n 3||") is Ok(gs) else {
    abort("abs 续行解析失败")
  }
  assert_true(gs.contains("\\left|"))
  // 完整顶层表达式才提交:一个单元格两条语句仍拒绝
  let out2 = r_run1("a = 1\nb = 2")
  assert_eq(out2.errors.length(), 1)
}

///|
test "R2§4 数组/索引/迭代/箭头解析形状(B 钩子未实现则跳过求值)" {
  // 解析层不崩:LaTeX 形状
  guard latex_of_source("c", "a = {1,2,3}") is Ok(s1) else { abort("数组") }
  assert_true(s1.contains("1, 2, 3"))
  guard latex_of_source("c", "b[2,3]") is Ok(s2) else { abort("索引") }
  assert_true(s2.contains("b[2, 3]"))
  guard latex_of_source("c", "b[2][3]") is Ok(s3) else { abort("链式索引") }
  assert_true(s3.contains("b[2][3]"))
  guard latex_of_source("c", "a[x -> 0 < x <= 3]") is Ok(s4) else { abort("箭头") }
  assert_true(s4.contains("\\mapsto"))
  guard latex_of_source("c", "b[{u,v,w} -> u < 2]") is Ok(s5) else { abort("解构") }
  assert_true(s5.contains("(u, v, w)"))
  guard latex_of_source("c", "it = n in 1..4") is Ok(s6) else { abort("迭代") }
  assert_true(s6.contains("\\in"))
  guard latex_of_source("c", "a.len") is Ok(s7) else { abort("属性") }
  assert_true(s7.contains(".") && s7.contains("len"))
  guard latex_of_source("c", "_") is Ok(s8) else { abort("缺测") }
  assert_true(s8.length() > 0)
  // 求值走 B 钩子:未实现时报"尚未接入"
  let out = r_run1("{1,2,3}")
  if r_is_stub(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
  }
  let out2 = r_run1("n in 1..4")
  if r_is_stub(out2) {
    assert_true(true)
  } else {
    assert_eq(out2.errors.length(), 0)
  }
}

///|
test "R2§4 each 两参形式:迭代器交给 B 钩子,旧三参保留" {
  // 迭代器变量是 n,体须引用 n(集成修正:B 实现后暴露;原体 i^2 引用未绑定名)
  let out = r_run1("each[n^2, n in 1..3]")
  if r_is_stub(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
  }
  // 非迭代器第二参 → params
  let d = r_one_err(r_run1("each[i^2, 5]"))
  assert_eq(d.code, "params")
  // 旧三参形式不变
  let out2 = r_run1("each[i^2, i, 3]")
  assert_eq(out2.errors.length(), 0)
  let arr : Array[Int64] = []
  guard out2.results[0].value is VSeq(items) else { abort("期望序列") }
  for it in items {
    guard it is VInt(k) else { abort("期望整数") }
    arr.push(k)
  }
  assert_eq(arr, [1L, 4L, 9L])
}

///|
test "R2§6 table[...] 行切分与源文切片(D 消费,求值未实现则跳过)" {
  let src = "table[\n  n in 1..12\n  x[n], x[n] < 100\n  y[n]\n  x[n]/10\n]"
  guard latex_of_source("c", src) is Ok(s) else { abort("table 解析失败") }
  assert_true(s.contains("table"))
  // 结构化切片
  match parse_cell_source("c", src) {
    Ok(Some(SExpr(ETable(node, _)))) => {
      assert_eq(node.domain_text, "n in 1..12")
      assert_eq(node.domain_line, 2)
      assert_eq(node.columns.length(), 3)
      assert_eq(node.columns[0].key, "c1")
      assert_eq(node.columns[0].source, "x[n]")
      guard node.columns[0].constraint is Some(cons) else { abort("约束") }
      assert_eq(cons, "x[n] < 100")
      assert_eq(node.columns[1].source, "y[n]")
      assert_eq(node.columns[1].line, 4)
      assert_eq(node.columns[1].col_start, 3)
      assert_eq(node.columns[2].source, "x[n]/10")
      assert_eq(node.columns[2].constraint is None, true)
    }
    _ => abort("期望 ETable")
  }
  // R2-D 已实装 table 求值:补上 x/y 数组上下文后应得到 12 行 VTable(而非 stub)。
  let out = r_run_lines([
    "x = {10,20,30,40,50,60,70,80,90,95,99,102}",
    "y = {1,2,3,_,5,6,7,8,9,10,11,12}",
    src,
  ])
  if r_is_stub(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results.length(), 3)
    guard out.results[2].value is VTable(t) else { abort("期望 VTable") }
    assert_eq(t.row_keys.length(), 12)
    assert_eq(t.columns.length(), 4)
  }
}

///|
test "R2§6/§7 table 首行缺域与 scatter 参数原样传递" {
  let d = r_one_err(r_run1("table[\n]"))
  assert_eq(d.code, "syntax")
  assert_true(d.message.contains("定义域"))
  // scatter 的公式模式参数(含 EIter 第三参)原样进钩子;
  // R2-D 已实装 scatter 求值:补上 x/y 数组上下文后 y[4]=_ 使 12 行中跳过 1 行 → 11 点。
  let out = r_run_lines([
    "x = {10,20,30,40,50,60,70,80,90,95,99,102}",
    "y = {1,2,3,_,5,6,7,8,9,10,11,12}",
    "scatter[x[n],y[n],n in 1..12]",
  ])
  if r_is_stub(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results.length(), 3)
    guard out.results[2].value is VChart(c) else { abort("期望 VChart") }
    assert_eq(c.points.length(), 11)
    assert_eq(c.skipped_count, 1)
  }
}

///|
test "R2§1 数值+名称读法分析接口(供预览/补全共享)" {
  guard analyze_number_names("t", "2 m + 3x + 4 @cm") is Ok(reads) else {
    abort("分析失败")
  }
  assert_eq(reads.length(), 3)
  assert_eq(reads[0].name, "m")
  assert_eq(reads[0].read_as, "unit")
  assert_eq(reads[0].unit_text, "m")
  assert_eq(reads[0].dim_key, "m^1")
  assert_eq(reads[1].name, "x")
  assert_eq(reads[1].read_as, "variable")
  assert_eq(reads[2].name, "cm")
  assert_eq(reads[2].read_as, "explicit_unit")
  assert_eq(reads[2].dim_key, "m^1")
  // 位置:3*x 的 x 在第 8 列
  assert_eq(reads[1].col_start, 8)
}

///|
test "R2 新语法 LaTeX 输出" {
  guard latex_of_source("c", "x^5 4 x^4 x") is Ok(s1) else { abort("隐式乘") }
  assert_true(s1.contains("\\cdot"))
  guard latex_of_source("c", "true && false") is Ok(s2) else { abort("and") }
  assert_true(s2.contains("\\land"))
  guard latex_of_source("c", "true || false") is Ok(s3) else { abort("or") }
  assert_true(s3.contains("\\lor"))
  guard latex_of_source("c", "a xor b") is Ok(s4) else { abort("xor") }
  assert_true(s4.contains("\\oplus"))
  guard latex_of_source("c", "not a") is Ok(s5) else { abort("not") }
  assert_true(s5.contains("\\neg"))
  guard latex_of_source("c", "0 < a <= 3") is Ok(s6) else { abort("链") }
  assert_true(s6.contains("\\lt"))
  assert_true(s6.contains("\\leq"))
  guard latex_of_source("c", "||-2||") is Ok(s7) else { abort("abs") }
  assert_true(s7.contains("\\left|"))
  assert_true(s7.contains("\\right|"))
  guard latex_of_source("c", "1 != 2") is Ok(s8) else { abort("neq") }
  assert_true(s8.contains("\\neq"))
  if is_known_unit("m") {
    guard latex_of_source("c", "var d @m") is Ok(s9) else { abort("var") }
    assert_true(s9.contains("\\text{var}"))
    assert_true(s9.contains("\\mathrm{m}"))
    guard latex_of_source("c", "2 @m") is Ok(s10) else { abort("@单位") }
    assert_true(s10.contains("\\mathrm{m}"))
  }
}

///|
test "R2§5 solve 旧行为保持;多方程数组交给 C 钩子" {
  let out = r_run1("solve[t^2==4, t]")
  if r_is_stub(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    guard out.results[0].value is VSeq(roots) else { abort("期望序列") }
    assert_eq(roots.length(), 2)
  }
  // nsolve 转发 C;未实现时是 solve stub
  let out2 = r_run1("nsolve[cos[x]==x, {x, 0.7}]")
  if r_is_stub(out2) {
    assert_true(true)
  } else {
    assert_eq(out2.errors.length(), 0)
  }
  // 方程数组解析为 EEq 元素;C 未实现系统求解时为 stub/params
  let out3 = r_run1("solve[{x + y == 2, x - y == 0}, {x, y}]")
  if out3.errors.length() == 1 {
    assert_true(
      r_is_stub(out3) || out3.errors[0].code == "params" ||
      out3.errors[0].code == "solve",
    )
  } else {
    assert_eq(out3.errors.length(), 0)
  }
}
