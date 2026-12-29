// R2.2 函数拟合白盒验收:OLS 直线/二次、x[n] 横轴、缺测成对跳过、单位量纲、
// 样本不足与重复横坐标秩亏诊断。

///|
fn fit_close(a : Double, b : Double, tol : Double) -> Bool {
  (a - b).abs() <= tol
}

///|
test "R2.2 拟合·直线 OLS 跳过缺测并保留行键配对" {
  let out = li_run([
    "x = {1, 2, 3, 4}",
    "y = {3, _, 7, 9}",
    "label[\"f\", scatter[x[i], y[i], i in 1..4]]",
    "fit[ref[\"f\"], 1]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  assert_eq(ch.chart_kind, "fit")
  guard ch.fit is Some(fi) else { abort("缺少 fit 元数据") }
  assert_eq(fi.degree, 1)
  assert_eq(fi.coefficients.length(), 2)
  assert_true(fit_close(fi.coefficients[0], 1.0, 1.0e-9))
  assert_true(fit_close(fi.coefficients[1], 2.0, 1.0e-9))
  assert_eq(fi.effective_points, 3)
  assert_eq(fi.skipped_points, 1)
  assert_true(fit_close(fi.residual_sum_squares, 0.0, 1.0e-18))
  assert_true(fit_close(fi.interval_lo, 1.0, 1.0e-12))
  assert_true(fit_close(fi.interval_hi, 4.0, 1.0e-12))
  // 不把 OLS 标成 ODR;拟合曲线进入 curves 与图例。
  assert_eq(ch.curves.length(), 1)
  assert_true(ch.curves[0].legend.contains("OLS"))
  assert_true(!ch.curves[0].legend.contains("ODR"))
  assert_true(ch.curves[0].segments[0].points.length() > 2)
  // x[i] 不是横轴直接绑定:不因此放宽原手写 curve 绑定规则。
  assert_eq(ch.can_curve, false)
}

///|
test "R2.2 拟合·二次多项式 y=x^2-2x+3" {
  let out = li_run([
    "x = {1, 2, 3, 4, 5}",
    "y = {2, 3, 6, 11, 18}",
    "label[\"q\", scatter[x[i], y[i], i in 1..5]]",
    "fit[ref[\"q\"], 2]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.fit is Some(fi) else { abort("缺少 fit 元数据") }
  assert_eq(fi.degree, 2)
  assert_eq(fi.coefficients.length(), 3)
  assert_true(fit_close(fi.coefficients[0], 3.0, 1.0e-8))
  assert_true(fit_close(fi.coefficients[1], -2.0, 1.0e-8))
  assert_true(fit_close(fi.coefficients[2], 1.0, 1.0e-8))
  assert_eq(fi.effective_points, 5)
  assert_true(fit_close(fi.residual_sum_squares, 0.0, 1.0e-16))
}

///|
test "R2.2 拟合·单位数据与系数量纲" {
  let out = li_run([
    "x = {1 cm, 2 cm, 3 cm}",
    "y = {2 m, 4 m, 6 m}",
    "label[\"u\", scatter[x[i], y[i], i in 1..3]]",
    "fit[ref[\"u\"], 1]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.fit is Some(fi) else { abort("缺少 fit 元数据") }
  assert_true(fit_close(fi.coefficients[0], 0.0, 1.0e-9))
  assert_true(fit_close(fi.coefficients[1], 2.0, 1.0e-9))
  assert_eq(fi.coefficient_units[0], "m")
  assert_eq(fi.coefficient_units[1], "m/cm")
  assert_eq(fi.x_unit, "cm")
  assert_eq(fi.y_unit, "m")
}

///|
test "R2.2 拟合·样本不足与重复横坐标秩亏各给单一诊断" {
  let poor = li_run([
    "label[\"one\", scatter[{{1, 2}}]]",
    "fit[ref[\"one\"], 1]",
  ])
  assert_eq(poor.errors.length(), 1)
  assert_true(poor.errors[0].message.contains("样本不足"))
  assert_eq(poor.results.length(), 1)

  let rank = li_run([
    "label[\"dup\", scatter[{{1, 1}, {1, 2}, {1, 3}}]]",
    "fit[ref[\"dup\"], 1]",
  ])
  assert_eq(rank.errors.length(), 1)
  assert_true(rank.errors[0].message.contains("秩亏"))
  assert_eq(rank.results.length(), 1)

  let quad = li_run([
    "label[\"two\", scatter[{{1, 1}, {2, 2}}]]",
    "fit[ref[\"two\"], 2]",
  ])
  assert_eq(quad.errors.length(), 1)
  assert_true(quad.errors[0].message.contains("样本不足"))
}
