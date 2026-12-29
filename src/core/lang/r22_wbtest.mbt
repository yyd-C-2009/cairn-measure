// R2.2 缺测谓词:六种比较与逻辑运算(and/or/xor)对缺测直接操作数一律 false,
// 并保留非缺测错误与既有短路错误屏蔽。

///|
test "R2.2 缺测·比较运算符两侧与双缺测全部为 false" {
  let ops = ["==", "!=", "<", "<=", ">", ">="]
  for op in ops {
    let out = li_run(["_ \{op} 0", "0 \{op} _", "_ \{op} _"])
    li_ok(out)
    assert_eq(li_bool(li_val(out, 0)), false)
    assert_eq(li_bool(li_val(out, 1)), false)
    assert_eq(li_bool(li_val(out, 2)), false)
  }
  let direct = li_run(["_ != 0", "_ == _", "2.41 ± 0.03 g/cm^3 > _"])
  li_ok(direct)
  assert_eq(li_bool(li_val(direct, 0)), false)
  assert_eq(li_bool(li_val(direct, 1)), false)
  assert_eq(li_bool(li_val(direct, 2)), false)
}

///|
test "R2.2 缺测·逻辑运算含短路右侧缺测均为 false" {
  let out = li_run([
    "_ and true",
    "true and _",
    "false and _",
    "_ and false",
    "_ or false",
    "false or _",
    "true or _",
    "_ or true",
    "_ xor true",
    "true xor _",
    "false xor false",
    "true xor false",
  ])
  li_ok(out)
  for i in 0..<10 {
    assert_eq(li_bool(li_val(out, i)), false)
  }
  assert_eq(li_bool(li_val(out, 10)), false)
  assert_eq(li_bool(li_val(out, 11)), true)
  // 保留既有短路对无关错误的屏蔽。
  let masked = li_run(["false && nope", "true || nope", "false && (1 / 0)"])
  li_ok(masked)
  assert_eq(li_bool(li_val(masked, 0)), false)
  assert_eq(li_bool(li_val(masked, 1)), true)
  assert_eq(li_bool(li_val(masked, 2)), false)
}

///|
test "R2.2 缺测·绑定、索引与比较链" {
  let out = li_run([
    "x = {1, _, 3}",
    "x[2] != 0",
    "x[2] == x[2]",
    "x[1] < x[2] < x[3]",
    "m = x[2]",
    "m or true",
    "m and true",
  ])
  li_ok(out)
  assert_eq(li_bool(li_val(out, 1)), false)
  assert_eq(li_bool(li_val(out, 2)), false)
  assert_eq(li_bool(li_val(out, 3)), false)
  assert_true(li_val(out, 4) is VMissing)
  assert_eq(li_bool(li_val(out, 5)), false)
  assert_eq(li_bool(li_val(out, 6)), false)

  let chain = li_run(["1 < _ < 3", "1 < 2 < _", "_ < 2 < 3", "0 < 1 < 2"])
  li_ok(chain)
  assert_eq(li_bool(li_val(chain, 0)), false)
  assert_eq(li_bool(li_val(chain, 1)), false)
  assert_eq(li_bool(li_val(chain, 2)), false)
  assert_eq(li_bool(li_val(chain, 3)), true)
}

///|
test "R2.2 缺测·筛选保留原行键且配对不错位" {
  let out = li_run([
    "x = {1, _, 3}",
    "y = {10, 20, 30}",
    "label[\"p\", scatter[x[i], y[i], i in (1..3)[i -> x[i] > 0]]]",
  ])
  li_ok(out)
  guard li_val(out, 2) is VChart(ch) else { abort("期望 VChart") }
  assert_eq(ch.points.length(), 2)
  assert_eq(ch.points[0].key, "1")
  assert_eq(ch.points[1].key, "3")
  assert_eq(li_int(ch.points[0].y), 10L)
  assert_eq(li_int(ch.points[1].y), 30L)
  // 筛选阶段已排除缺测行,散点不再把它计为跳过点。
  assert_eq(ch.skipped_count, 0)
}

///|
test "R2.2 缺测·算术仍传播且真实错误不变" {
  let arith = li_run(["_ + 1", "_ * 2", "2 - _"])
  li_ok(arith)
  for i in 0..<3 {
    assert_true(li_val(arith, i) is VMissing)
  }
  let dim = li_err(li_run(["1 m < 2 s"]))
  assert_eq(dim.code, "dimension")
  let typ = li_err(li_run(["true < false"]))
  assert_eq(typ.code, "params")
  let undef = li_err(li_run(["nope != 0"]))
  assert_eq(undef.code, "undefined")
}
