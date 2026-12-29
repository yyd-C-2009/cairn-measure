// R3.0 通用非线性加权拟合白盒测试。

///|
fn fitnl_close(a : Double, b : Double, tol : Double) -> Bool {
  (a - b).abs() <= tol
}

///|
test "R3.0 拟合·精确指数恢复参数与可引用结果" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s, 6 s, 7 s, 8 s, 9 s, 10 s}",
    "kt = 0.4 s^-1",
    "y = 3*exp[-kt*t]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "A",
    "k",
    "B",
    "r.dof",
    "r.chi2",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 4))
  assert_eq(ch.chart_kind, "fit")
  guard ch.fitnl is Some(fi) else { abort("缺少 fitnl 元数据") }
  assert_eq(fi.params.length(), 3)
  assert_true(fitnl_close(fi.params[0].value, 3.0, 1.0e-6))
  assert_true(fitnl_close(fi.params[1].value, 0.4, 1.0e-6))
  assert_true(fitnl_close(fi.params[2].value, 2.0, 1.0e-6))
  assert_eq(fi.params[1].unit, "1/s")
  assert_eq(fi.status, "ok")
  assert_eq(fi.effective_points, 11)
  assert_true(fitnl_close(td_real_of(Some(li_val(out, 5))), 3.0, 1.0e-6))
  assert_true(fitnl_close(td_real_of(Some(li_val(out, 6))), 0.4, 1.0e-6))
  assert_true(fitnl_close(td_real_of(Some(li_val(out, 7))), 2.0, 1.0e-6))
  assert_eq(fi.dof, 8)
  assert_true(fi.chi_square < 1.0e-12)
}

///|
fn fitnl_param(fi : FitNlInfo, name : String) -> FitParamInfo raise {
  for p in fi.params {
    if p.name == name {
      return p
    }
  }
  fail("找不到参数 " + name)
}

///|
fn fitnl_err_message(out : RunOutcome) -> String {
  if out.errors.length() > 0 {
    out.errors[0].message
  } else {
    ""
  }
}

///|
test "R3.0 拟合·带噪、权重模式与固定参数" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0, 1, 2, 3, 4, 5, 6}",
    "y = {5.1, 4.0, 3.3, 2.7, 2.4, 2.05, 1.8}",
    "sig = {0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1}",
    "r1 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; sigma_y=sig\"]",
    "r2 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; weights_y={1,1,1,1,1,1,1}\"]",
    "r3 = fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; fixed=B; sigma_y=0.1\"]",
  ])
  li_ok(out)
  let c1 = td_chart_val(li_val(out, 4))
  guard c1.fitnl is Some(f1) else { abort("r1 缺 fitnl") }
  assert_eq(f1.weight_mode, "absolute")
  assert_eq(f1.error_model, "y")
  assert_eq(f1.effective_points, 7)
  assert_eq(f1.dof, 4)
  // 已知绝对噪声:协方差来自 (JᵀWJ)⁻¹,不按残差方差缩放
  match f1.covariance {
    Some(cov) => {
      assert_true(fitnl_close(cov[0][0], f1.params[0].se.unwrap() * f1.params[0].se.unwrap(), 1.0e-12))
      assert_true(cov[1][1] > 0.0)
    }
    None => abort("r1 应有绝对噪声协方差")
  }
  let c2 = td_chart_val(li_val(out, 5))
  guard c2.fitnl is Some(f2) else { abort("r2 缺 fitnl") }
  assert_eq(f2.weight_mode, "relative")
  match f2.covariance {
    Some(cov) => assert_true(cov[1][1] > 0.0)
    None => abort("r2 应有相对权重协方差")
  }
  let c3 = td_chart_val(li_val(out, 6))
  guard c3.fitnl is Some(f3) else { abort("r3 缺 fitnl") }
  let pb = fitnl_param(f3, "B")
  assert_eq(pb.fixed, true)
  assert_true(fitnl_close(pb.value, 2.0, 1.0e-12))
  assert_true(fitnl_param(f3, "A").value > 0.0)
  assert_true(fitnl_param(f3, "k").value > 0.0)
  assert_true(f3.covariance is Some(_))
}

///|
test "R3.0 拟合·上下界触界与常量 x 秩亏" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0, 1, 2, 3, 4, 5, 6}",
    "y = {5, 4, 3.3, 2.7, 2.4, 2.1, 1.9}",
    "r = fitnl[F, t, y, {4, 0.2, 2}, \"params=A,k,B; bounds=k:0.01..0.25; sigma_y=0.1\"]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.fitnl is Some(fi) else { abort("缺 fitnl") }
  let pk = fitnl_param(fi, "k")
  assert_true(fitnl_close(pk.value, 0.25, 1.0e-9))
  assert_eq(pk.at_bound, "upper")
  assert_eq(fi.status, "bound-active")
  assert_true(fi.covariance is None)

  let rank = li_run([
    "L[t] := a*t+b",
    "t = {1, 1, 1, 1}",
    "y = {2, 3, 4, 5}",
    "r = fitnl[L, t, y, {1, 1}, \"params=a,b\"]",
  ])
  li_ok(rank)
  let rc = td_chart_val(li_val(rank, 3))
  guard rc.fitnl is Some(rf) else { abort("秩亏缺 fitnl") }
  assert_eq(rf.status, "rank-deficient")
  assert_true(rf.covariance is None)
  assert_eq(rf.rank < 2, true)
  let bad_cov = li_run([
    "L[t] := a*t+b",
    "t = {1, 1, 1, 1}",
    "y = {2, 3, 4, 5}",
    "r = fitnl[L, t, y, {1, 1}, \"params=a,b\"]",
    "r.cov",
  ])
  assert_eq(bad_cov.errors.length(), 1)
  assert_true(bad_cov.errors[0].message.contains("不可辨识"))
}

///|
test "R3.0 拟合·缺测跳过、样本不足与无效权重诊断" {
  let out = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, _, 5, _, 9}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b\"]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.fitnl is Some(fi) else { abort("缺 fitnl") }
  assert_eq(fi.effective_points, 3)
  assert_eq(fi.skipped_points, 2)
  assert_eq(fi.skipped.length(), 2)
  assert_true(fitnl_close(fitnl_param(fi, "a").value, 2.0, 1.0e-9))
  assert_true(fitnl_close(fitnl_param(fi, "b").value, 1.0, 1.0e-9))
  assert_eq(fi.dof, 1)

  let no_dof = li_run([
    "L[t] := a*t+b",
    "t = {0}",
    "y = {1}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b\"]",
  ])
  assert_true(no_dof.errors.length() == 1)
  assert_true(no_dof.errors[0].message.contains("自由度不足"))
  let zero_dof = li_run([
    "L[t] := a*t+b",
    "t = {0, 1}",
    "y = {1, 3}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b\"]",
  ])
  li_ok(zero_dof)
  let zc = td_chart_val(li_val(zero_dof, 3))
  guard zc.fitnl is Some(zf) else { abort("dof0 缺 fitnl") }
  assert_eq(zf.status, "dof-zero")
  assert_true(zf.covariance is None)
  assert_true(fitnl_close(fitnl_param(zf, "a").value, 2.0, 1.0e-8))
  assert_true(fitnl_close(fitnl_param(zf, "b").value, 1.0, 1.0e-8))

  let zero_w = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b; weights_y={1,0,1}\"]",
  ])
  assert_true(zero_w.errors.length() == 1)
  assert_true(zero_w.errors[0].message.contains("无效权重"))

  let wrong_len = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b; weights_y={1,2}\"]",
  ])
  assert_true(wrong_len.errors.length() == 1)
  assert_true(wrong_len.errors[0].message.contains("无效权重"))
}

///|
test "R3.0 拟合·两组共享 k 与 fitpred" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t1 = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "t2 = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "kt = 0.4 s^-1",
    "y1 = 3*exp[-kt*t1]+2",
    "y2 = 1.5*exp[-kt*t2]+0.5",
    "r = fitnl[F, {t1, t2}, {y1, y2}, {2, 0.2, 1, 1, 0.5}, \"params=A,k,B; groups=2; share=k\"]",
    "fitpred[r, 1, 1 s]",
    "fitpred[r, 2, 1 s]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 6))
  guard ch.fitnl is Some(fi) else { abort("缺 fitnl") }
  assert_eq(fi.group_count, 2)
  assert_eq(fi.params.length(), 5)
  assert_true(fitnl_close(fitnl_param(fi, "A1").value, 3.0, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "k").value, 0.4, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "B1").value, 2.0, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "A2").value, 1.5, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "B2").value, 0.5, 1.0e-6))
  assert_eq(fitnl_param(fi, "k").shared, true)
  let p1 = td_real_of(Some(li_val(out, 7)))
  let p2 = td_real_of(Some(li_val(out, 8)))
  assert_true(
    fitnl_close(p1, 3.0 * d_exp(-0.4) + 2.0, 1.0e-5),
  )
  assert_true(
    fitnl_close(p2, 1.5 * d_exp(-0.4) + 0.5, 1.0e-5),
  )
  // 图表有两条按组曲线
  assert_eq(ch.curves.length(), 2)
  assert_eq(ch.curves[0].state, "ok")
}

///|
test "R3.0 拟合·单位换算与量纲互逆验证" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 ms, 1000 ms, 2000 ms, 3000 ms, 4000 ms, 5000 ms}",
    "kt = 0.4 s^-1",
    "ts = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s}",
    "amp = 300 cm",
    "base = 200 cm",
    "y = amp*exp[-kt*ts]+base",
    "r = fitnl[F, t, y, {2, 0.2 s^-1, 1}, \"params=A,k,B\"]",
    "r.k",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 7))
  guard ch.fitnl is Some(fi) else { abort("缺 fitnl") }
  assert_eq(fi.params[0].unit, "m")
  assert_eq(fi.params[1].unit, "1/s")
  assert_true(fitnl_close(fitnl_param(fi, "A").value, 3.0, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "k").value, 0.4, 1.0e-6))
  assert_true(fitnl_close(fitnl_param(fi, "B").value, 2.0, 1.0e-6))
  assert_eq(ch.x_unit, "ms")
  assert_eq(ch.y_unit, "cm")
  // 曲线按轴显示单位(cm)采样: t=0 时约 500 cm
  guard ch.curves[0].segments.length() > 0 else { abort("无曲线") }
  let p0 = ch.curves[0].segments[0].points[0]
  assert_true(fitnl_close(p0.x, 0.0, 1.0e-9))
  assert_true(fitnl_close(p0.y, 500.0, 1.0))

  let bad = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s}",
    "y = {5, 4, 3.2, 2.6}",
    "fitnl[F, t, y, {2, 0.2 m, 1}, \"params=A,k,B\"]",
  ])
  assert_eq(bad.errors.length(), 1)
  assert_eq(bad.errors[0].code, "dimension")
}

///|
test "R3.0 拟合·协方差与独立解析参考" {
  // 线性模型 y = a*t + b,绝对噪声 sigma=1 与相对/等权两种协方差
  let out = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3}",
    "y = {1.1, 2.9, 5.2, 6.8}",
    "r1 = fitnl[L, t, y, {1, 1}, \"params=a,b; sigma_y=1\"]",
    "r2 = fitnl[L, t, y, {1, 1}, \"params=a,b\"]",
    "r1.cov",
    "r2.se",
  ])
  li_ok(out)
  let c1 = td_chart_val(li_val(out, 3))
  guard c1.fitnl is Some(f1) else { abort("缺 r1") }
  let c2 = td_chart_val(li_val(out, 4))
  guard c2.fitnl is Some(f2) else { abort("缺 r2") }
  // 解析 (XᵀX)^-1, X=[t,1], n=4, Σt=6, Σt²=14, det=20
  let cov_ref = [[0.2, -0.3], [-0.3, 0.7]]
  match f1.covariance {
    Some(cov) => {
      for i in 0..<2 {
        for j in 0..<2 {
          assert_true(fitnl_close(cov[i][j], cov_ref[i][j], 1.0e-8))
        }
      }
    }
    None => abort("f1 缺协方差")
  }
  // 相对/等权: cov = (chi2/dof) * (XᵀX)^-1
  let s2 = f2.chi_square / f2.dof.to_double()
  match f2.covariance {
    Some(cov) =>
      for i in 0..<2 {
        for j in 0..<2 {
          assert_true(
            fitnl_close(cov[i][j], s2 * cov_ref[i][j], 1.0e-8),
          )
        }
      }
    None => abort("f2 缺协方差")
  }
  // .se 与 .cov 对角一致
  match li_val(out, 6) {
    VArray(a) => {
      assert_eq(a.shape.length(), 1)
      guard a.data[0] is VReal(s0) else { abort("se[0]") }
      match f2.covariance {
        Some(cov) =>
          assert_true(fitnl_close(s0 * s0, cov[0][0], 1.0e-10))
        None => abort("缺 cov")
      }
    }
    _ => abort("r2.se 应为数组")
  }
}

///|
test "R3.0 拟合·双轴误差 ODR 与诊断" {
  let out = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, 3, 5, 7, 9}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b; sigma_x=0.1; sigma_y=0.2\"]",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.fitnl is Some(fi) else { abort("缺 fitnl") }
  assert_eq(fi.error_model, "xy")
  assert_eq(fi.weight_mode, "absolute")
  assert_true(fitnl_close(fitnl_param(fi, "a").value, 2.0, 1.0e-3))
  assert_true(fitnl_close(fitnl_param(fi, "b").value, 1.0, 1.0e-3))
  assert_eq(fi.status, "ok")
  assert_true(fi.covariance is Some(_))

  let rel = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, 3, 5, 7, 9}",
    "r = fitnl[L, t, y, {1, 0}, \"params=a,b; weights_x=1; weights_y=4\"]",
  ])
  li_ok(rel)
  let rc = td_chart_val(li_val(rel, 3))
  guard rc.fitnl is Some(rf) else { abort("缺 rel fitnl") }
  assert_eq(rf.error_model, "xy")
  assert_eq(rf.weight_mode, "relative")
  assert_true(fitnl_close(fitnl_param(rf, "a").value, 2.0, 1.0e-4))
  assert_true(fitnl_close(fitnl_param(rf, "b").value, 1.0, 1.0e-4))

  let mixed = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2, 3, 4}",
    "y = {1, 3, 5, 7, 9}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b; sigma_x=0.1; weights_y={1,1,1,1,1}\"]",
  ])
  assert_true(mixed.errors.length() == 1)
  assert_true(mixed.errors[0].message.contains("不能混用"))
}

///|
test "R3.0 拟合·预测、属性与错误输入" {
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "kt = 0.4 s^-1",
    "ts = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "y = 3*exp[-kt*ts]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "fitpred[r, 5 s]",
    "r.pred",
    "r.resid",
    "r.A",
    "r.covAvailable",
    "r.dof",
    "r.chi2",
  ])
  li_ok(out)
  let p5 = td_real_of(Some(li_val(out, 6)))
  assert_true(fitnl_close(p5, 3.0 * d_exp(-2.0) + 2.0, 1.0e-5))
  match li_val(out, 7) {
    VArray(a) => assert_eq(a.data.length(), 5)
    _ => abort("r.pred 应为数组")
  }
  match li_val(out, 8) {
    VArray(a) => assert_eq(a.data.length(), 5)
    _ => abort("r.resid 应为数组")
  }
  assert_true(fitnl_close(td_real_of(Some(li_val(out, 9))), 3.0, 1.0e-6))
  assert_true(
    match li_val(out, 10) {
      VBool(true) => true
      _ => false
    },
  )
  assert_true(
    match li_val(out, 11) {
      VInt(i) => i == 2L
      _ => false
    },
  )

  // 错误输入: 未知选项、缺 params、非法 sigma、初值越界、错误 arity
  let e1 = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b; nope=1\"]",
  ])
  assert_true(e1.errors.length() == 1)
  assert_true(e1.errors[0].message.contains("未知的 fitnl 选项"))
  let e2 = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[F, t, y, {1, 1, 1}]",
  ])
  assert_true(e2.errors.length() == 1)
  assert_true(e2.errors[0].message.contains("params"))
  let e3 = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[L, t, y, {1, 0}, \"params=a,b; sigma_y=-1\"]",
  ])
  assert_true(e3.errors.length() == 1)
  assert_true(e3.errors[0].message.contains("无效权重"))
  let e4 = li_run([
    "L[t] := a*t+b",
    "t = {0, 1, 2}",
    "y = {1, 2, 3}",
    "fitnl[L, t, y, {5, 0}, \"params=a,b; bounds=a:0..1\"]",
  ])
  assert_true(e4.errors.length() == 1)
  assert_true(e4.errors[0].message.contains("初值"))
  let e5 = li_run(["L[t] := a*t+b", "fitnl[L]"])
  assert_eq(e5.errors.length(), 1)
}

///|
test "R3.0 拟合·未收敛与模型公式兼容预测" {
  let nc = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0, 1, 2, 3, 4, 5, 6}",
    "y = {5.1, 4.0, 3.3, 2.7, 2.4, 2.05, 1.8}",
    "fitnl[F, t, y, {4, 0.5, 2}, \"params=A,k,B; max_iter=1\"]",
  ])
  assert_eq(nc.errors.length(), 1)
  assert_eq(nc.errors[0].code, "solve")
  assert_true(nc.errors[0].message.contains("未收敛"))

  // 拟合写回 A,k,B 后,原单形参公式 F[5 s] 可直接预测
  let out = li_run([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s}",
    "kt = 0.4 s^-1",
    "y = 3*exp[-kt*t]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "F[5 s]",
  ])
  li_ok(out)
  assert_true(
    fitnl_close(
      td_real_of(Some(li_val(out, 5))),
      3.0 * d_exp(-2.0) + 2.0,
      1.0e-5,
    ),
  )
}
