// R2.2 列表赋格式化:token/AST 定位、短列表规范化、88 列换行、嵌套递归、
// 注释/数字精度/字符串保留、解析失败原样返回与幂等。

///|
test "R2.2 格式化·短列表与幂等" {
  let (a, ca) = r2_format_cell_source("d={1,2,3}")
  assert_eq(a, "d = {1, 2, 3}")
  assert_true(ca)
  let (b, cb) = r2_format_cell_source(a)
  assert_eq(b, a)
  assert_eq(cb, false)

  let (c, _) = r2_format_cell_source("d = { 2.4100 ± 0.03 g/cm^3 , 2.52 ± 0.04 g/cm^3 }")
  assert_eq(c, "d = {2.4100 ± 0.03 g/cm^3, 2.52 ± 0.04 g/cm^3}")
}

///|
test "R2.2 格式化·超过 88 列按完整元素换行且幂等" {
  let src = "d = {2.41 ± 0.03 g/cm^3, 2.52 ± 0.04 g/cm^3, 2.63 ± 0.05 g/cm^3, 2.17 ± 0.02 g/cm^3, 2.71 ± 0.06 g/cm^3}"
  let (out, changed) = r2_format_cell_source(src)
  assert_true(changed)
  assert_true(out.contains("\n  "))
  let lines = out.split("\n").collect()
  assert_eq(lines[0].to_owned(), "d = {")
  assert_eq(lines[lines.length() - 1].to_owned(), "}")
  assert_true(lines[1].to_owned().has_prefix("  2.41 ± 0.03 g/cm^3,"))
  assert_true(lines[2].to_owned().has_prefix("  2.52 ± 0.04 g/cm^3,"))
  let (again, changed2) = r2_format_cell_source(out)
  assert_eq(again, out)
  assert_eq(changed2, false)
  // 格式化后仍可解析并求值(语义不改)。
  let orig = r2c_e2e_run(src)
  let fmt = r2c_e2e_run(out)
  assert_eq(orig.errors.length(), 0)
  assert_eq(fmt.errors.length(), 0)
  assert_eq(value_debug(orig.results[0].value), value_debug(fmt.results[0].value))
}

///|
test "R2.2 格式化·嵌套递归与闭括号对齐" {
  let src = "matrix = {{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30}, {2, 3}}"
  let (out, changed) = r2_format_cell_source(src)
  assert_true(changed)
  let lines = out.split("\n").collect()
  assert_eq(lines[0].to_owned(), "matrix = {")
  assert_true(lines[1].to_owned().has_prefix("  {"))
  assert_true(out.contains("\n  },") || out.contains("\n  }\n"))
  assert_true(out.contains("\n    "))
  let (again, _) = r2_format_cell_source(out)
  assert_eq(again, out)
  let parsed = parse_cell_source("fmt", out)
  assert_true(parsed is Ok(Some(_)))
}

///|
test "R2.2 格式化·注释字符串保留与括号内逗号不误切" {
  let src = "d = {1, # 第一项注释\nlabel[\"a,b\", 2], 3}"
  let (out, changed) = r2_format_cell_source(src)
  assert_true(changed)
  assert_true(out.contains("# 第一项注释"))
  assert_true(out.contains("\"a,b\""))
  let (again, c2) = r2_format_cell_source(out)
  assert_eq(again, out)
  assert_eq(c2, false)
}

///|
test "R2.2 格式化·解析失败/非列表赋值原样保留" {
  let bad = "d = {1, , 2}"
  let (a, ca) = r2_format_cell_source(bad)
  assert_eq(a, bad)
  assert_eq(ca, false)
  let scalar = "d = 1 + 2"
  let (b, cb) = r2_format_cell_source(scalar)
  assert_eq(b, scalar)
  assert_eq(cb, false)
  let call = "label[\"x\", scatter[{{1,2},{2,4}}]]"
  let (c, cc) = r2_format_cell_source(call)
  assert_eq(c, call)
  assert_eq(cc, false)
}
