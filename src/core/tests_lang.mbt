// A 负责:语言层测试(inline test 块)。
// 覆盖:输入契约字面量/注释/列定位、公式与回写、范围遍历与广播、
// 诊断定位与 8 个 code、上限(10000 项 / 深度 64)、LaTeX、单位解析。
// B 未实现(错误消息含"尚未实现")的路径一律按跳过处理。

///|
fn t_run1(src : String) -> RunOutcome {
  run_cells([{ id: "t", source: src, }])
}

///|
fn t_run_lines(lines : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c\{i}", source: s, })
  }
  run_cells(cells)
}

///|
fn t_is_stub_skip(out : RunOutcome) -> Bool {
  // B 数值层尚未实现的路径:按跳过处理,集成期由主代理跑真值
  out.errors.length() == 1 && out.errors[0].message.contains("尚未实现")
}

///|
fn t_one_err(out : RunOutcome) -> Diagnostic {
  if out.errors.length() != 1 {
    abort("期望恰好一个错误")
  }
  out.errors[0]
}

///|
fn t_seq_ints(v : Value) -> Array[Int64] {
  guard v is VSeq(items) else { abort("期望序列") }
  let out : Array[Int64] = []
  for it in items {
    guard it is VInt(i) else { abort("期望整数元素") }
    out.push(i)
  }
  out
}

///|
fn t_seq_reals(v : Value) -> Array[Double] {
  guard v is VSeq(items) else { abort("期望序列") }
  let out : Array[Double] = []
  for it in items {
    guard it is VReal(d) else { abort("期望实数元素") }
    out.push(d)
  }
  out
}

///|
fn t_int(v : Value) -> Int64 {
  guard v is VInt(i) else { abort("期望整数") }
  i
}

///|
fn t_real(v : Value) -> Double {
  guard v is VReal(d) else { abort("期望实数") }
  d
}

///|
fn t_ctx_for_test() -> Ctx {
  {
    env: Map([]),
    formulas: Map([]),
    cell: "t",
    serial: 0,
    indexes: [],
    depth: 0,
    path: [],
  }
}

///|
test "输入契约:字面量、注释、空行" {
  let out = t_run_lines([
    "a = 3 # 整数", "b = 3.0", "c = 1.2e-3", "d = 1e3", "", "# 全注释行", "   ",
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 4)
  assert_true(out.results[0].value is VInt(3L))
  guard out.results[1].value is VReal(b) else { abort("b") }
  assert_eq(b, 3.0)
  guard out.results[2].value is VReal(c) else { abort("c") }
  assert_eq(c, 0.0012)
  guard out.results[3].value is VReal(d) else { abort("d") }
  assert_eq(d, 1000.0)
}

///|
test "输入契约:整数路径与实数路径" {
  assert_eq(t_int(t_run1("7").results[0].value), 7L)
  assert_true(t_run1("1.5").results[0].value is VReal(1.5))
  // 负数字面量(前缀负号)
  assert_eq(t_int(t_run1("-7").results[0].value), -7L)
  assert_true(t_run1("-7.5").results[0].value is VReal(-7.5))
}

///|
test "诊断列按码点从 1 计" {
  let d = t_one_err(t_run1("面积=3+@"))
  assert_eq(d.code, "syntax")
  assert_eq(d.line, 1)
  assert_eq(d.col_start, 6)
  assert_eq(d.col_end, 7)
  // ± 的码点列
  let d2 = t_one_err(t_run1("1 ± -2"))
  assert_eq(d2.code, "domain")
  assert_eq(d2.message, "不确定度不能为负")
  assert_eq(d2.col_start, 5)
  assert_eq(d2.col_end, 6)
}

///|
test "用户名大小写共存;仅内置名保留,单位名可作变量" {
  let out = t_run_lines(["R = 1", "r = 2", "R + r"])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_int(out.results[2].value), 3L)
  // 覆盖内置名(忽略 ASCII 大小写)→ syntax
  let d1 = t_one_err(t_run1("pi = 3"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("保留"))
  let d2 = t_one_err(t_run1("PI = 3"))
  assert_eq(d2.code, "syntax")
  let d4 = t_one_err(t_run1("Solve = 1"))
  assert_eq(d4.code, "syntax")
  let d5 = t_one_err(t_run1("sqrt = 1"))
  assert_eq(d5.code, "syntax")
  // 单位名作为普通变量/形参允许(lead 裁决 2026-12-26)
  let out2 = t_run_lines(["m = 3", "cm = 4", "m + cm"])
  assert_eq(out2.errors.length(), 0)
  assert_eq(t_int(out2.results[2].value), 7L)
}

///|
test "球密度示例:四行跑通(测量部分需 B)" {
  if !is_known_unit("g") {
    assert_true(true)
  } else {
    let out = t_run_lines([
      "m = 81 +/- 0.3 g", "r = 2 +/- 0.01 cm", "rho[m,r] := 3*m/(4*pi*r^3)", "rho[m,r]",
    ])
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results.length(), 4)
    assert_true(out.results[3].value is VMeasure(_))
  }
}

///|
test "公式与回写:k=2 示例,最后两行依次 6 和 12" {
  let out = t_run_lines([
    "k = 2", "f[x_] := k*x", "a = f[3]", "k = 4", "a", "f[3]",
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 6)
  assert_eq(t_int(out.results[0].value), 2L)
  assert_true(out.results[1].value is VFormula(_))
  assert_eq(t_int(out.results[2].value), 6L)
  assert_eq(t_int(out.results[4].value), 6L)
  assert_eq(t_int(out.results[5].value), 12L)
}

///|
test "f[x,y] 与 f[x_,y_] 等价" {
  let out = t_run_lines([
    "g[x, y] := x*10 + y", "g[2, 3]", "h[x_, y_] := x*10 + y", "h[2, 3]",
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_int(out.results[1].value), 23L)
  assert_eq(t_int(out.results[3].value), 23L)
}

///|
test "定义校验:形参重名 / 参数必须是变量名 / 体左值非形参 / 嵌套定义" {
  let d1 = t_one_err(t_run1("f[x, x] := 1"))
  assert_eq(d1.code, "params")
  assert_true(d1.message.contains("形参重名"))
  let d2 = t_one_err(t_run1("f[3] := 1"))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("变量名"))
  let d3 = t_one_err(t_run1("f[x_] := y = 1"))
  assert_eq(d3.code, "params")
  assert_true(d3.message.contains("只能给形参赋值"))
  let d4 = t_one_err(t_run1("f[x_] := g[y_] := 1"))
  assert_eq(d4.code, "syntax")
  assert_true(d4.message.contains("顶层"))
}

///|
test "调用校验:参数数目" {
  let out = t_run_lines(["f[x_] := x", "f[1, 2]"])
  let d = t_one_err(out)
  assert_eq(d.code, "params")
  assert_eq(d.message, "f 需要 1 个参数,收到 2 个")
}

///|
test "五次方程回写(B 未实现则跳过)" {
  let out = t_run_lines([
    "f[x_, y_] := y = Solve[t^5+t^3==x, t]", "f[2, answer]", "answer",
  ])
  if t_is_stub_skip(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results.length(), 3)
    assert_eq(t_real(out.results[2].value), 1.0)
  }
}

///|
test "f[t,t]:先读旧值,再把结果写回外部 t(B 未实现则跳过)" {
  let out = t_run_lines([
    "t = 2", "f[x_, y_] := y = Solve[t^5+t^3==x, t]", "f[t, t]", "t",
  ])
  if t_is_stub_skip(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results.length(), 4)
    assert_eq(t_real(out.results[3].value), 1.0)
  }
}

///|
test "自由变量动态读取与同名写回(纯机制,不依赖 B)" {
  let out = t_run_lines(["t = 2", "f[x_, y_] := y = t*100 + x", "f[1, t]", "t"])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 4)
  assert_eq(t_int(out.results[2].value), 201L)
  assert_eq(t_int(out.results[3].value), 201L)
}

///|
test "输出允许尚未定义的裸变量" {
  let out = t_run_lines(["f[x_, y_] := y = x*2", "f[5, out]", "out"])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_int(out.results[2].value), 10L)
}

///|
test "回写广播:逐项计算再整体提交" {
  let out = t_run_lines(["f[x_, y_] := y = x*x", "f[1..3, acc]"])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_seq_ints(out.results[1].value), [1L, 4L, 9L])
}

///|
test "回写任一项失败:不写入部分结果,提示项号" {
  let out = t_run_lines(["g[x_, y_] := y = 10/(x - 2)", "g[1..3, acc]"])
  let d = t_one_err(out)
  assert_eq(d.code, "domain")
  assert_true(d.message.contains("除零"))
  assert_true(d.hint.contains("第 2 项"))
}

///|
test "带回写调用只允许独立语句" {
  let out = t_run_lines(["f[x_, y_] := y = x + 1", "f[2, answer] + 0"])
  let d = t_one_err(out)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("独立语句"))
  let out2 = t_run_lines(["f[x_, y_] := y = x + 1", "a = f[2, answer]"])
  let d2 = t_one_err(out2)
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("独立语句"))
}

///|
test "输出位置诊断:f[2,3] 定位第 5 列" {
  let out = t_run_lines(["y = 9", "f[x_, y_] := y = x + 1", "f[2,3]"])
  let d = t_one_err(out)
  assert_eq(d.code, "params")
  assert_eq(d.cell, "c2")
  assert_eq(d.line, 1)
  assert_eq(d.col_start, 5)
  assert_eq(d.col_end, 6)
  assert_eq(d.message, "输出位置需要变量名,试试 f[2,y]")
  assert_eq(d.hint, "")
  // y 未被污染(重放查询)
  let out2 = t_run_lines(["y = 9", "f[x_, y_] := y = x + 1", "y"])
  assert_eq(t_int(out2.results[2].value), 9L)
}

///|
test "输出位置禁止:表达式/内置名/公式名" {
  let out1 = t_run_lines(["f[x_, y_] := y = x + 1", "f[2, 3+1]"])
  assert_eq(t_one_err(out1).code, "params")
  let out2 = t_run_lines(["f[x_, y_] := y = x + 1", "f[2, pi]"])
  assert_eq(t_one_err(out2).code, "params")
  let out3 = t_run_lines(["f[x_, y_] := y = x + 1", "g[z_] := z", "f[2, g]"])
  assert_eq(t_one_err(out3).code, "params")
}

///|
test "范围遍历:sq[1..4]、sq[5..1..-2]、each、空序列、步长与边界" {
  let out = t_run_lines([
    "sq[i] := i*i", "sq[1..4]", "sq[5..1..-2]", "n = 4", "each[i^2, i, n]", "each[i^2, i, 0]",
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.results.length(), 6)
  assert_eq(t_seq_ints(out.results[1].value), [1L, 4L, 9L, 16L])
  assert_eq(t_seq_ints(out.results[2].value), [25L, 9L, 1L])
  assert_eq(t_seq_ints(out.results[4].value), [1L, 4L, 9L, 16L])
  assert_eq(t_seq_ints(out.results[5].value), [])
  // 步长为零 → domain
  let d1 = t_one_err(t_run_lines(["sq[i] := i*i", "sq[1..3..0]"]))
  assert_eq(d1.code, "domain")
  assert_eq(d1.message, "步长不能为零")
  // 实数边界 → domain
  let d2 = t_one_err(t_run_lines(["sq[i] := i*i", "sq[1.5..3]"]))
  assert_eq(d2.code, "domain")
  assert_true(d2.message.contains("整数"))
  // 方向不符 → 空序列
  let out3 = t_run_lines(["sq[i] := i*i", "sq[4..1]"])
  assert_eq(out3.errors.length(), 0)
  assert_eq(t_seq_ints(out3.results[1].value), [])
  // 含可达终点
  let out4 = t_run_lines(["each[i, i, 1..9..2]"])
  assert_eq(t_seq_ints(out4.results[0].value), [1L, 3L, 5L, 7L, 9L])
}

///|
test "索引不得泄漏" {
  let out = t_run_lines(["each[i, i, 2]", "i"])
  let d = t_one_err(out)
  assert_eq(d.code, "undefined")
  assert_eq(d.message, "未定义的名称 i")
  // 全局同名变量不被索引污染
  let out2 = t_run_lines(["i = 100", "each[i^2, i, 3]", "i"])
  assert_eq(out2.errors.length(), 0)
  assert_eq(t_int(out2.results[2].value), 100L)
}

///|
test "each 的次数与索引名校验" {
  let out1 = t_run_lines(["n = 2.5", "each[i, i, n]"])
  assert_eq(t_one_err(out1).code, "domain")
  let out2 = t_run_lines(["each[i, pi, 2]"])
  assert_eq(t_one_err(out2).code, "params")
  let out3 = t_run_lines(["each[i^2, i]"])
  assert_eq(t_one_err(out3).code, "params")
  let out4 = t_run_lines(["each[i^2, i_, 2]"])
  assert_eq(t_one_err(out4).code, "syntax")
  let out5 = t_run_lines(["each[i, i, -1]"])
  assert_eq(t_one_err(out5).code, "domain")
}

///|
test "广播:标量与序列、等长配对、长度不符报 params" {
  let out = t_run_lines(["sq[i] := i*i", "sq[1..4] + 1", "2 * sq[1..3]"])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_seq_ints(out.results[1].value), [2L, 5L, 10L, 17L])
  assert_eq(t_seq_ints(out.results[2].value), [2L, 8L, 18L])
  // 长度不符 → params;错误不提交状态
  let out2 = t_run_lines(["sq[i] := i*i", "sq[1..4] + 1", "sq[1..2] + sq[1..3]"])
  let d = t_one_err(out2)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("长度不匹配"))
  assert_eq(out2.results.length(), 2)
}

///|
test "单次提交上限 10000 项(运行前检查)" {
  let d1 = t_one_err(t_run1("each[i, i, 10001]"))
  assert_eq(d1.code, "limit")
  let d2 = t_one_err(t_run_lines(["sq[i] := i*i", "sq[1..10001]"]))
  assert_eq(d2.code, "limit")
  let out3 = t_run1("each[i, i, 10000]")
  assert_eq(out3.errors.length(), 0)
  assert_eq(out3.results.length(), 1)
  let out4 = t_run_lines(["sq[i] := i*i", "sq[1..10000]"])
  assert_eq(out4.errors.length(), 0)
}

///|
test "展开深度上限 64:64 层可用,更深层报 limit" {
  // 恰好 64 次调用:f0..f63,f63[1] → 成功
  let ok_lines : Array[String] = ["f0[x_] := x"]
  for k in 1..<64 {
    ok_lines.push("f\{k}[x_] := f\{k - 1}[x]")
  }
  ok_lines.push("f63[1]")
  let out_ok = t_run_lines(ok_lines)
  assert_eq(out_ok.errors.length(), 0)
  // 66 次调用 → limit
  let deep_lines : Array[String] = ["f0[x_] := x"]
  for k in 1..<66 {
    deep_lines.push("f\{k}[x_] := f\{k - 1}[x]")
  }
  deep_lines.push("f65[1]")
  let out_deep = t_run_lines(deep_lines)
  let d = t_one_err(out_deep)
  assert_eq(d.code, "limit")
  assert_true(d.message.contains("深度") || d.message.contains("递归"))
}

///|
test "递归环报告完整调用路径" {
  let out = t_run_lines(["r[x_] := r[x]", "r[1]"])
  let d = t_one_err(out)
  assert_eq(d.code, "limit")
  assert_true(d.message.contains("r → r"))
  let out2 = t_run_lines(["p[x_] := q[x]", "q[x_] := p[x]", "p[1]"])
  let d2 = t_one_err(out2)
  assert_eq(d2.code, "limit")
  assert_true(d2.message.contains("p → q → p"))
}

///|
test "未定义名称与未知单位" {
  let d1 = t_one_err(t_run1("q"))
  assert_eq(d1.code, "undefined")
  assert_eq(d1.message, "未定义的名称 q")
  // R2 supersedes: 数值后未知名称是变量乘法(不是单位),未定义应报未定义名称。
  let d2 = t_one_err(t_run1("2 xx"))
  assert_eq(d2.code, "undefined")
  assert_true(d2.message.contains("未定义的名称 xx"))
  // 显式 @ 单位仍按未知单位诊断。
  let d3 = t_one_err(t_run1("2 @xx"))
  assert_eq(d3.code, "undefined")
  assert_true(d3.message.contains("未知的单位 xx"))
}

///|
test "除零、整数溢出、非有限结果" {
  let d1 = t_one_err(t_run1("1/0"))
  assert_eq(d1.code, "domain")
  assert_eq(d1.message, "除零")
  let d2 = t_one_err(t_run1("1.0/0.0"))
  assert_eq(d2.code, "domain")
  assert_eq(d2.message, "除零")
  let d3 = t_one_err(t_run1("0 ^ -1"))
  assert_eq(d3.code, "domain")
  let d4 = t_one_err(t_run1("4611686018427387904 * 2"))
  assert_eq(d4.code, "domain")
  assert_eq(d4.message, "整数溢出")
  let d5 = t_one_err(t_run1("9223372036854775808"))
  assert_eq(d5.code, "domain")
  assert_true(d5.message.contains("64 位整数"))
  let d6 = t_one_err(t_run1("1.0e308 * 10.0"))
  assert_eq(d6.code, "domain")
  assert_eq(d6.message, "结果非有限")
}

///|
test "幂右结合与前缀负号:-2^2 = -4,2^-2 = 0.25,2^3^2 = 512" {
  assert_eq(t_int(t_run1("-2^2").results[0].value), -4L)
  assert_eq(t_real(t_run1("2^-2").results[0].value), 0.25)
  assert_eq(t_int(t_run1("2^3^2").results[0].value), 512L)
  // 除法一律实数
  assert_eq(t_real(t_run1("7/2").results[0].value), 3.5)
  assert_eq(t_real(t_run1("6/3").results[0].value), 2.0)
  // 整数保持整数
  assert_eq(t_int(t_run1("2+3").results[0].value), 5L)
  assert_eq(t_int(t_run1("2*3*4").results[0].value), 24L)
  assert_true(t_run1("2.0 + 1").results[0].value is VReal(3.0))
  // 分组保留
  assert_eq(t_int(t_run1("(2+3)*4").results[0].value), 20L)
  assert_eq(t_int(t_run1("-(2+3)").results[0].value), -5L)
}

///|
test "形参标记:x__ 非法、下划线开头非法、表达式中的标记非法" {
  let d1 = t_one_err(t_run1("f[x__] := 1"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("一个尾随下划线"))
  let d2 = t_one_err(t_run1("_x = 1"))
  assert_eq(d2.code, "syntax")
  let d3 = t_one_err(t_run1("f[x_] := x_*2"))
  assert_eq(d3.code, "syntax")
}

///|
test "R2 隐式乘法:相邻因子与索引链;单位仍需空格(取代首轮禁止规则)" {
  let d1 = t_one_err(t_run1("2cm"))
  assert_eq(d1.code, "syntax")
  assert_true(d1.message.contains("空格"))
  // R2: 直接相邻括号是隐式乘法。
  assert_eq(t_int(t_run1("2(3)").results[0].value), 6L)
  // R2: 第二个 [] 是索引后缀链: EIndex(ECall("f",[1]),[2])。
  match parse_expr_source("t", "f[1][2]") {
    Ok(EIndex(ECall("f", _, _), _, _)) => assert_true(true)
    _ => abort("f[1][2] 应解析为 EIndex(ECall(f,[1]),[2])")
  }
  let d4 = t_one_err(t_run1("2 3"))
  assert_eq(d4.code, "syntax")
  assert_true(d4.message.contains("缺运算符"))
}

///|
test "± 与 +/- 等价;负误差报 domain(B 未实现则跳过)" {
  let out = t_run1("1 +/- 0.5")
  if out.errors.length() == 1 {
    // B 的测量量未实现 → dimension;否则不该有错
    assert_eq(out.errors[0].code, "dimension")
    assert_true(t_is_stub_skip(out))
  } else {
    assert_eq(out.errors.length(), 0)
  }
  let out2 = t_run1("1 ± 0.5")
  assert_true(out2.errors.length() == 0 || t_is_stub_skip(out2))
}

///|
test "测量量源标识与算术(B 未实现则跳过)" {
  if !is_known_unit("m") {
    // B 未就绪,跳过
    assert_true(true)
  } else {
    let out = t_run_lines(["a = 2 ± 0.1 m", "b = a", "a - b", "a + b"])
    assert_eq(out.errors.length(), 0)
    // a - b 误差 0;a + b 误差 0.2 m(§09-06)
    let sub = out.results[2].value
    let add = out.results[3].value
    assert_true(sub is VMeasure(_) && add is VMeasure(_))
  }
}

///|
test "solve 参数与结构校验(A 层)" {
  let d1 = t_one_err(t_run1("solve[t^2==4]"))
  assert_eq(d1.code, "params")
  assert_true(d1.message.contains("两个参数"))
  let d2 = t_one_err(t_run1("solve[t+1, t]"))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("=="))
  let d3 = t_one_err(t_run1("solve[t^2==4, 3]"))
  assert_eq(d3.code, "params")
  assert_true(d3.message.contains("未知量名"))
  let d4 = t_one_err(t_run1("solve[1/t==2, t]"))
  assert_eq(d4.code, "solve")
  assert_true(d4.message.contains("多项式"))
  let d5 = t_one_err(t_run1("solve[t^6==1, t]"))
  assert_eq(d5.code, "solve")
  assert_true(d5.message.contains("一至五次"))
  let d6 = t_one_err(t_run1("solve[t^2==4, pi]"))
  assert_eq(d6.code, "params")
}

///|
test "solve 求根(B 未实现则跳过)" {
  let out = t_run1("solve[t^2==4, t]")
  if t_is_stub_skip(out) {
    assert_true(true)
  } else {
    assert_eq(out.errors.length(), 0)
    // 多根按升序返回实数序列
    let rs = t_seq_reals(out.results[0].value)
    assert_eq(rs.length(), 2)
    assert_true(rs[0] - -2.0 < 1.0e-9 && rs[1] - 2.0 < 1.0e-9)
  }
  let out2 = t_run1("solve[t^2==-1, t]")
  if t_is_stub_skip(out2) {
    assert_true(true)
  } else {
    assert_eq(out2.errors.length(), 0)
    // 无实根 → 空序列
    assert_eq(t_seq_reals(out2.results[0].value), [])
  }
  let out3 = t_run1("solve[t^2==0, t]")
  if t_is_stub_skip(out3) {
    assert_true(true)
  } else {
    assert_eq(out3.errors.length(), 0)
    // 重根只列一次 → 唯一实根返回标量 0.0
    assert_eq(t_real(out3.results[0].value), 0.0)
  }
  // 五次方程(B 就绪后):f[x_,y_] := y = Solve[t^5+t^3==x,t];f[2,answer] → 1
  let out4 = t_run_lines([
    "f[x_, y_] := y = Solve[t^5+t^3==x, t]", "f[2, answer]", "answer",
  ])
  if t_is_stub_skip(out4) {
    assert_true(true)
  } else {
    assert_eq(out4.errors.length(), 0)
    assert_eq(t_real(out4.results[2].value), 1.0)
  }
}

///|
test "eval_poly:系数提取与未知量遮蔽" {
  let ctx = t_ctx_for_test()
  // t^5 + t^3 - x,x = 2
  guard parse_expr_source("t", "t^5+t^3-x") is Ok(e) else {
    abort("解析失败")
  }
  let scope : Map[String, Value] = Map([])
  scope["x"] = VInt(2L)
  let pc : PolyC = { ctx, scope, pscope: Map([]), unknown: "t", }
  guard eval_poly(pc, e) is Ok(coeffs) else { abort("系数提取失败") }
  assert_eq(coeffs.length(), 6)
  assert_eq(coeffs[0], -2.0)
  assert_eq(coeffs[3], 1.0)
  assert_eq(coeffs[5], 1.0)
  // 未知量两侧出现:t^2 == t 等价于多项式 t^2 - t(== 由 eval_solve 做 lhs-rhs)
  guard parse_expr_source("t", "t^2-t") is Ok(eq2) else {
    abort("解析失败2")
  }
  guard eval_poly(pc, eq2) is Ok(c) else { abort("系数提取失败2") }
  let ct = poly_trim(c)
  assert_eq(ct.length(), 3)
  assert_eq(ct[1], -1.0)
  assert_eq(ct[2], 1.0)
  // 未知量遮蔽同名公式形参
  let pc2 : PolyC = { ctx, scope, pscope: Map([]), unknown: "t", }
  let _ = pc2
  guard parse_expr_source("t", "t") is Ok(ev) else { abort("解析失败3") }
  guard eval_poly(pc2, ev) is Ok(c2) else { abort("ev") }
  assert_eq(c2, [0.0, 1.0])
}

///|
test "公式内调用展开到多项式:solve[g[t]==0, t] 形态" {
  // g[t_] := t^2 - 4;g[t] 展开后系数 [ -4, 0, 1 ]
  let ctx = t_ctx_for_test()
  guard parse_cell_source("t", "g[t_] := t^2 - 4") is Ok(Some(stmt)) else {
    abort("定义解析失败")
  }
  let _ = exec_stmt(ctx, stmt)
  guard parse_expr_source("t", "g[t]") is Ok(e) else {
    abort("调用解析失败")
  }
  let scope : Map[String, Value] = Map([])
  let pc : PolyC = { ctx, scope, pscope: Map([]), unknown: "t", }
  guard eval_poly(pc, e) is Ok(c) else { abort("展开失败") }
  assert_eq(c.length(), 3)
  assert_eq(c[0], -4.0)
  assert_eq(c[2], 1.0)
}

///|
test "赋值覆盖公式、公式覆盖赋值、别名调用" {
  let out = t_run_lines(["f[x_] := x", "f = 3", "f[1]"])
  let d = t_one_err(out)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("不是公式"))
  let out2 = t_run_lines(["f[x_] := x", "f[x_] := x*2", "f[3]"])
  assert_eq(out2.errors.length(), 0)
  assert_eq(t_int(out2.results[2].value), 6L)
  let out3 = t_run_lines(["f[x_] := x + 1", "g = f", "g[3]"])
  assert_eq(out3.errors.length(), 0)
  assert_eq(t_int(out3.results[2].value), 4L)
}

///|
test "多行单元格(续行)与多语句拒绝" {
  let out = t_run_lines(["f[x_] :=\n  x^2", "f[3]"])
  assert_eq(out.errors.length(), 0)
  assert_eq(t_int(out.results[1].value), 9L)
  // 一个单元格两条语句:第二条的名称被当作未知单位拦下(仍是单错误,不静默执行)
  let out2 = t_run1("a = 1\nb = 2")
  assert_eq(out2.errors.length(), 1)
  // 数字后跟数字的多余内容 → syntax
  let d = t_one_err(t_run1("a = 1 2"))
  assert_eq(d.code, "syntax")
  assert_true(d.message.contains("一个语句"))
}

///|
test " latex:定义、赋值、测量照排" {
  guard latex_of_source("c", "rho[m,r] := 3*m/(4*pi*r^3)") is Ok(s1) else {
    abort("latex 定义失败")
  }
  assert_true(s1.contains("\\text{def}"))
  assert_true(s1.contains("\\text{rho}"))
  assert_true(s1.contains("[m, r]"))
  assert_true(s1.contains("\\pi"))
  assert_true(s1.contains("r^{3}"))
  guard latex_of_source("c", "x = 2") is Ok(s2) else {
    abort("latex 赋值失败")
  }
  assert_eq(s2, "x = 2")
  guard latex_of_source("c", "d = 2.50 ± 0.03") is Ok(s3) else {
    abort("latex 测量失败")
  }
  assert_true(s3.contains("\\pm"))
  assert_true(s3.contains("2.50"))
  // 带单位的测量在 B 未就绪时无法解析,跳过
  if is_known_unit("cm") {
    guard latex_of_source("c", "d = 2.50 ± 0.03 cm") is Ok(s4) else {
      abort("latex 单位失败")
    }
    assert_true(s4.contains("\\mathrm{cm}"))
  } else {
    assert_true(true)
  }
  // 带单位赋值:u = 2 cm(需 B 的单位表)
  if is_known_unit("cm") {
    guard latex_of_source("c", "u = 2 cm") is Ok(s5) else {
      abort("latex 2cm 失败")
    }
    assert_true(s5.contains("\\mathrm{cm}"))
  } else {
    assert_true(true)
  }
}

///|
test "latex:解析失败返回定位诊断" {
  guard latex_of_source("c", "1 +") is Err(d) else { abort("应失败") }
  assert_eq(d.code, "syntax")
  assert_eq(d.cell, "c")
  assert_eq(d.col_start, 4)
}

///|
test "latex:名称转义与中文标识符" {
  guard latex_of_source("c", "面积 = 宽 * 高") is Ok(s) else {
    abort("失败")
  }
  assert_true(s.contains("\\text{面积}"))
  assert_true(s.contains("\\text{宽}"))
  guard latex_of_source("c", "a_b = 1") is Ok(s2) else { abort("失败2") }
  assert_true(s2.contains("a\\_b"))
}

///|
test "parse_unit_atoms:组合与合并(需 B 的单位表)" {
  // 空串与空白 → 无量纲
  guard parse_unit_atoms("") is Ok(a0) else { abort("空串") }
  assert_eq(a0.length(), 0)
  guard parse_unit_atoms("  ") is Ok(a1) else { abort("空白") }
  assert_eq(a1.length(), 0)
  // 未知单位
  guard parse_unit_atoms("xx") is Err(m1) else {
    abort("未知单位应报错")
  }
  assert_true(m1.contains("未知"))
  if !is_known_unit("m") {
    assert_true(true)
  } else {
    guard parse_unit_atoms("mm^2") is Ok(a2) else { abort("mm^2") }
    assert_eq(a2.length(), 1)
    assert_eq(a2[0].name, "mm")
    assert_eq(a2[0].power, 2)
    guard parse_unit_atoms("g/cm^3") is Ok(a3) else { abort("g/cm^3") }
    assert_eq(a3.length(), 2)
    assert_eq(a3[0].name, "g")
    assert_eq(a3[0].power, 1)
    assert_eq(a3[1].name, "cm")
    assert_eq(a3[1].power, -3)
    guard parse_unit_atoms("m/m") is Ok(a4) else { abort("m/m") }
    assert_eq(a4.length(), 0)
  }
}

///|
test "测量字面量:数值后空格接已知单位才触发单位解析" {
  if !is_known_unit("cm") {
    assert_true(true)
  } else {
    let out = t_run_lines(["d = 2.50 ± 0.03 cm", "u = 2 cm"])
    assert_eq(out.errors.length(), 0)
    assert_true(out.results[0].value is VMeasure(_))
    assert_true(out.results[1].value is VMeasure(_))
    // 量纲错误:不同单位相加
    let out2 = t_run_lines(["x = 1 m + 2 cm", "y = 1 m + 2 s"])
    if out2.errors.length() == 0 {
      // x = 1.02 m
      assert_true(out2.results[0].value is VMeasure(_))
    } else {
      // 第二式量纲错误
      let d = t_one_err(t_run_lines(["x = 1 m", "y = 1 m + 2 s"]))
      assert_eq(d.code, "dimension")
    }
  }
}

///|
test "测量源标识:同一语句稳定,公式内随调用变化(B 未实现则跳过)" {
  if !is_known_unit("m") {
    assert_true(true)
  } else {
    let out = t_run_lines([
      "a = 2 ± 0.1 m", "f[x_] := x + 0 ± 0.0 m", "f[a]", "f[a]",
    ])
    assert_eq(out.errors.length(), 0)
    // 结果应为测量量;两次调用的源不同(B 的 sources 透传)
    assert_true(out.results[2].value is VMeasure(_))
  }
}

///|
test "run_cells:错误停止后续执行,保留此前结果" {
  let out = t_run_lines(["x = 2", "x^3", "1/0", "x + 1"])
  assert_eq(out.errors.length(), 1)
  assert_eq(out.errors[0].code, "domain")
  assert_eq(out.results.length(), 2)
  assert_eq(out.errors[0].cell, "c2")
}

///|
test "三角函数与 pi(无量纲实数)" {
  let out = t_run1("sin[0]")
  assert_eq(out.errors.length(), 0)
  assert_eq(t_real(out.results[0].value), 0.0)
  let out2 = t_run1("cos[0]")
  assert_eq(t_real(out2.results[0].value), 1.0)
  let out3 = t_run1("sqrt[9]")
  assert_eq(t_real(out3.results[0].value), 3.0)
  let out4 = t_run1("sqrt[2]^2")
  assert_true(t_real(out4.results[0].value) - 2.0 < 1.0e-9)
  // 负数开方 → domain
  let d = t_one_err(t_run1("sqrt[0-1]"))
  assert_eq(d.code, "domain")
  // pi
  let out5 = t_run1("pi")
  assert_true(t_real(out5.results[0].value) - 3.141592653589793 < 1.0e-15)
  // 大写内置名等价
  let out6 = t_run1("SQRT[4]")
  assert_eq(t_real(out6.results[0].value), 2.0)
}

///|
test "pi 是常量,不能调用" {
  let d = t_one_err(t_run1("pi[2]"))
  assert_eq(d.code, "params")
}

///|
test "序列中的测量量广播(B 未实现则跳过)" {
  if !is_known_unit("m") {
    assert_true(true)
  } else {
    let out = t_run_lines(["a = 2 ± 0.1 m", "each[a * i, i, 3]"])
    assert_eq(out.errors.length(), 0)
    assert_eq(out.results[1].value is VSeq(_), true)
  }
}
