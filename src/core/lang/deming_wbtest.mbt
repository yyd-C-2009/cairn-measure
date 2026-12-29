///|
test "deming DSL and anisotropic errors" {
  for
    item in [
      ("deming[{0,1,2},{1,3,5},1,1]", 2.0, 1.0),
      ("deming[{0,1,2},{5,3,1},2,1]", -2.0, 5.0),
      ("deming[{0,1,2},{3,3,3},1,1]", 0.0, 3.0),
      (
        "deming[{-1,0,1},{0,0,2},1,2]",
        (d_sqrt(13.0) - 2.0) * 2.0 / 3.0,
        2.0 / 3.0,
      ),
    ] {
    let out = fg_run_srcs([item.0])
    fg_expect_ok(out)
    guard out.results[0].value is VArray(a) else { abort("array") }
    guard a.data[0] is VReal(k) else { abort("slope") }
    guard a.data[1] is VReal(b) else { abort("intercept") }
    assert_true(d_abs(k - item.1) < 1.0e-10)
    assert_true(d_abs(b - item.2) < 1.0e-10)
  }
}

///|
test "deming rejects undefined fits and malformed inputs" {
  for
    expr in [
      "deming[{1,1},{2,3},1,1]", "deming[{1,1},{2,2},1,1]", "deming[{1,2},{2},1,1]",
      "deming[{1,2},{1,2},0,1]", "deming[{1,0,-1,0},{0,1,0,-1},1,1]", "deming[1,2,3,4]",
      "deming[1]",
    ] {
    assert_true(fg_run_srcs([expr]).errors.length() > 0)
  }
}
