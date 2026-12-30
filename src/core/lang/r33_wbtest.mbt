// R3.3 光谱分析白盒测试：Voigt/Faddeeva、背景、寻峰与多峰联合拟合。

///|
fn r33_close(a : Double, b : Double, tol : Double) -> Bool {
  (a - b).abs() <= tol
}

///|
test "R3.3 Voigt/Faddeeva 极限与面积因子" {
  let w = r33_faddeeva(r33c_make(0.0, 1.0))
  assert_true(r33_close(w.re, 0.427583576155807, 1.0e-8))
  assert_true(r33_close(w.im, 0.0, 1.0e-10))
  let s0 = r33_voigt_shape(0.0, 1.0, 1.0e-9)
  assert_true(r33_close(s0.shape, 1.0, 1.0e-8))
  let fg = r33_voigt_fwhm(1.0, 1.0e-9)
  assert_true(r33_close(fg, 2.3548200450309493, 1.0e-5))
  let afg = r33_voigt_area_factor(1.0, 1.0e-9)
  assert_true(r33_close(afg, d_sqrt(6.283185307179586), 1.0e-5))
  let fl = r33_voigt_fwhm(1.0e-6, 1.0)
  assert_true(r33_close(fl, 2.0, 1.0e-4))
  let afl = r33_voigt_area_factor(1.0e-6, 1.0)
  assert_true(r33_close(afl, 3.141592653589793, 1.0e-4))
  let g = r33_voigt_shape(0.7, 0.4, 1.0e-9)
  let expect = d_exp(-0.5 * (0.7 / 0.4) * (0.7 / 0.4))
  assert_true(r33_close(g.shape, expect, 1.0e-7))
}

///|
test "R3.3 背景:稳健线性与 AsLS/SNIP" {
  let n = 101
  let xs : Array[Double] = []
  let ys : Array[Double] = []
  for i in 0..<n {
    let x = i.to_double() * 0.1
    let p1 = 2.0 * d_exp(-0.5 * ((x - 2.5) / 0.35) * ((x - 2.5) / 0.35))
    let p2 = 1.2 * d_exp(-0.5 * ((x - 5.5) / 0.5) * ((x - 5.5) / 0.5))
    xs.push(x)
    ys.push(0.8 + 0.15 * x + p1 + p2)
  }
  match r33_linear_baseline(xs, ys, 0.001, 30, 1.0e-10) {
    Ok((_z, b0, b1)) => {
      assert_true(r33_close(b0, 0.8, 5.0e-3))
      assert_true(r33_close(b1, 0.15, 5.0e-3))
    }
    Err(e) => abort("线性背景失败:" + e)
  }
  match r33_asls(xs, ys, 1.0e5, 0.001, 30, 1.0e-6) {
    Ok(bg) => {
      let mut max_err = 0.0
      for i in 0..<n {
        let err = (bg[i] - (0.8 + 0.15 * xs[i])).abs()
        if err > max_err {
          max_err = err
        }
      }
      assert_true(max_err < 0.03)
    }
    Err(e) => abort("asls 失败:" + e)
  }
  match r33_snip(ys, 20) {
    Ok(bg) => {
      for i in 20..<(n - 20) {
        assert_true(bg[i] <= ys[i] + 1.0e-9)
      }
    }
    Err(e) => abort("snip 失败:" + e)
  }
}

///|
test "R3.3 Gaussian/Lorentzian/Voigt 多峰联合拟合" {
  let n = 201
  let xs : Array[Double] = []
  let yg : Array[Double] = []
  let yl : Array[Double] = []
  let yv : Array[Double] = []
  let two_pi = 6.283185307179586
  for i in 0..<n {
    let x = -5.0 + i.to_double() * 0.05
    xs.push(x)
    let u1 = (x + 1.0) / 0.35
    let u2 = (x - 1.2) / 0.5
    yg.push(0.5 + 0.1 * x + 3.0 * d_exp(-0.5 * u1 * u1) + 1.5 * d_exp(-0.5 * u2 * u2))
    let v1 = (x - 0.4) / 0.6
    yl.push(0.3 - 0.05 * x + 2.2 / (1.0 + v1 * v1))
    let sv = 0.35
    let gv = 0.25
    let vv = r33_voigt_shape(x - 0.2, sv, gv)
    yv.push(0.4 + 0.02 * x + 2.0 * vv.shape)
  }
  let spec_g = r33_model_spec("gaussian", 2, true)
  let p0g = [0.4, 0.08, -0.9, 2.8, 0.4, 1.0, 1.4, 0.6]
  let rg = r33_solve_lm(spec_g, p0g, xs, yg, 10.0, 5.0, None, 1.0e-12, 200)
  assert_eq(rg.status, "ok")
  assert_true(r33_close(rg.params[0], 0.5, 1.0e-6))
  assert_true(r33_close(rg.params[1], 0.1, 1.0e-6))
  assert_true(r33_close(rg.params[2], -1.0, 1.0e-6))
  assert_true(r33_close(rg.params[3], 3.0, 1.0e-6))
  assert_true(r33_close(rg.params[4], 0.35, 1.0e-6))
  assert_true(r33_close(rg.params[5], 1.2, 1.0e-6))
  assert_true(r33_close(rg.params[6], 1.5, 1.0e-6))
  assert_true(r33_close(rg.params[7], 0.5, 1.0e-6))
  assert_true(rg.covariance is Some(_))
  let spec_l = r33_model_spec("lorentzian", 1, true)
  let p0l = [0.2, -0.04, 0.5, 2.0, 0.5]
  let rl = r33_solve_lm(spec_l, p0l, xs, yl, 10.0, 5.0, None, 1.0e-12, 200)
  assert_eq(rl.status, "ok")
  assert_true(r33_close(rl.params[2], 0.4, 1.0e-6))
  assert_true(r33_close(rl.params[3], 2.2, 1.0e-6))
  assert_true(r33_close(rl.params[4], 0.6, 1.0e-6))
  let fwhm_l = 2.0 * rl.params[4]
  let area_l = rl.params[3] * 3.141592653589793 * rl.params[4]
  assert_true(r33_close(fwhm_l, 1.2, 1.0e-6))
  assert_true(r33_close(area_l, 2.2 * 3.141592653589793 * 0.6, 1.0e-5))
  let spec_v = r33_model_spec("voigt", 1, true)
  let p0v = [0.45, 0.01, 0.1, 2.1, 0.5, 0.15]
  let rv = r33_solve_lm(spec_v, p0v, xs, yv, 10.0, 5.0, None, 1.0e-12, 300)
  assert_eq(rv.status, "ok")
  assert_true(r33_close(rv.params[2], 0.2, 1.0e-5))
  assert_true(r33_close(rv.params[3], 2.0, 1.0e-5))
  assert_true(r33_close(rv.params[4], 0.35, 1.0e-5))
  assert_true(r33_close(rv.params[5], 0.25, 1.0e-5))
  let fwhm_v = r33_voigt_fwhm(rv.params[4], rv.params[5])
  let area_v = rv.params[3] * r33_voigt_area_factor(rv.params[4], rv.params[5])
  assert_true(fwhm_v > 0.7 && fwhm_v < 1.5)
  let two_pi_sqrt = d_sqrt(two_pi)
  assert_true(area_v > 2.0 * 0.35 * two_pi_sqrt * 0.8)
}

///|
test "R3.3 寻峰:突出度、半突出度宽与弱峰/不可分辨" {
  let n = 201
  let xs : Array[Double] = []
  let ys : Array[Double] = []
  let ys_weak : Array[Double] = []
  let ys_close : Array[Double] = []
  for i in 0..<n {
    let x = i.to_double() * 0.1
    let p1 = 2.5 * d_exp(-0.5 * ((x - 5.0) / 0.4) * ((x - 5.0) / 0.4))
    let p2 = 1.5 * d_exp(-0.5 * ((x - 12.0) / 0.6) * ((x - 12.0) / 0.6))
    let base = 0.7 + 0.08 * x
    xs.push(x)
    ys.push(base + p1 + p2)
    ys_weak.push(base + p1 + p2 + 0.04 * d_exp(-0.5 * ((x - 8.5) / 0.3) * ((x - 8.5) / 0.3)))
    let c1 = 5.0
    let c2 = 5.6
    let q1 = 2.5 * d_exp(-0.5 * ((x - c1) / 0.4) * ((x - c1) / 0.4))
    let q2 = 2.5 * d_exp(-0.5 * ((x - c2) / 0.4) * ((x - c2) / 0.4))
    ys_close.push(base + q1 + q2)
  }
  let found = r33_find_peaks_core(xs, ys, 0.0, 0.0, Some(0.0))
  assert_eq(found.length(), 2)
  assert_true(r33_close(found[0].x, 5.0, 1.0e-6))
  assert_true(r33_close(found[0].width_half_prom, 2.354820045 * 0.4, 0.03))
  assert_true(r33_close(found[1].x, 12.0, 1.0e-6))
  assert_true(found[0].prominence > found[1].prominence)
  let y_weak_corr : Array[Double] = []
  for i in 0..<n {
    y_weak_corr.push(ys_weak[i] - (0.7 + 0.08 * xs[i]))
  }
  let found_weak = r33_find_peaks_core(xs, y_weak_corr, 0.0, 0.0, Some(0.0))
  assert_eq(found_weak.length(), 3)
  let close_peaks = r33_find_peaks_core(xs, ys_close, 0.0, 0.0, Some(0.0))
  assert_eq(close_peaks.length(), 1)
}

// ======================= 语言层集成测试 =======================

///|
fn r33_src_gauss_double(with_unit : Bool) -> Array[String] {
  let n = 81
  let xv : Array[String] = []
  let yv : Array[String] = []
  for i in 0..<n {
    let x = i.to_double() * 0.05
    let u1 = (x - 0.8) / 0.25
    let u2 = (x - 2.1) / 0.4
    let y = 0.4 + 0.12 * x + 2.5 * d_exp(-0.5 * u1 * u1) +
      1.2 * d_exp(-0.5 * u2 * u2)
    if with_unit {
      xv.push(x.to_string() + " s")
    } else {
      xv.push(x.to_string())
    }
    yv.push(y.to_string())
  }
  [
    "x = {" + xv.join(", ") + "}",
    "y = {" + yv.join(", ") + "}",
  ]
}

///|
test "R3.3 语言集成:baseline/peaks 与表格列" {
  let base = r33_src_gauss_double(false)
  let out = li_run([
    base[0],
    base[1],
    "bg = baseline[x, y, \"method=linear\"]",
    "bg2 = baseline[x, y, \"method=asls; lambda=1e5\"]",
    "pk = peaks[x, y, \"min_snr=0; noise=0.01\"]",
    "bg[1]",
  ])
  li_ok(out)
  match li_val(out, 2) {
    VArray(a) => assert_eq(a.data.length(), 81)
    _ => abort("baseline 未返回数组")
  }
  let table = match li_val(out, 4) {
    VTable(t) => t
    _ => abort("peaks 未返回表格")
  }
  assert_eq(table.domain_name, "peak")
  assert_eq(table.columns.length(), 10)
  assert_eq(table.row_keys.length(), 2)
  let col_x = table.columns[2]
  assert_eq(col_x.name, "x")
  assert_true(
    td_real_of(col_x.cells[0].value) > 0.7 &&
    td_real_of(col_x.cells[0].value) < 0.9,
  )
  assert_true(
    td_real_of(col_x.cells[1].value) > 2.0 &&
    td_real_of(col_x.cells[1].value) < 2.2,
  )
  let col_w = table.columns[8]
  assert_eq(col_w.name, "width_half_prom")
  assert_true(
    td_real_of(col_w.cells[0].value) > 0.5 &&
    td_real_of(col_w.cells[0].value) < 0.7,
  )
  assert_true(td_real_of(Some(li_val(out, 5))).is_finite())
}

///|
test "R3.3 语言集成:peakfit Gaussian 斜背景双峰与属性" {
  let base = r33_src_gauss_double(false)
  let out = li_run([
    base[0],
    base[1],
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=0.75,2.4,0.25,2.05,1.1,0.42\"]",
    "r.chi2",
    "r.dof",
    "r.converged",
    "r.centers",
    "r.fwhm",
    "r.areas",
    "r.cov",
    "r.baseline",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 2))
  assert_eq(ch.chart_kind, "fit")
  guard ch.spectrum is Some(info) else { abort("缺少 spectrum 元数据") }
  assert_eq(info.model, "gaussian")
  assert_eq(info.baseline, "linear")
  assert_eq(info.status, "ok")
  assert_eq(info.peaks.length(), 2)
  assert_true(r33_close(info.peaks[0].center, 0.8, 2.0e-4))
  assert_true(r33_close(info.peaks[0].height, 2.5, 2.0e-4))
  assert_true(
    r33_close(info.peaks[0].fwhm, 2.3548200450309493 * 0.25, 5.0e-4),
  )
  assert_true(
    r33_close(
      info.peaks[0].area, 2.5 * 0.25 * 6.283185307179586.sqrt(), 2.0e-3,
    ),
  )
  assert_true(r33_close(info.peaks[1].center, 2.1, 2.0e-4))
  assert_true(
    r33_close(info.peaks[1].fwhm, 2.3548200450309493 * 0.4, 5.0e-4),
  )
  assert_true(r33_close(info.baseline_b0.unwrap(), 0.4, 1.0e-4))
  assert_true(r33_close(info.baseline_b1.unwrap(), 0.12, 1.0e-4))
  assert_true(info.chi_square < 1.0e-6)
  assert_true(info.covariance is Some(_))
  assert_eq(info.dof, 73)
  assert_eq(ch.curves.length(), 4)
  assert_eq(ch.points.length(), 81)
  assert_eq(info.residual_x.length(), 81)
  assert_true(td_real_of(Some(li_val(out, 3))) < 1.0e-6)
  assert_true(li_val(out, 4) is VInt(73L))
  assert_true(li_val(out, 5) is VBool(true))
  match li_val(out, 6) {
    VArray(a) => {
      assert_eq(a.data.length(), 2)
      assert_true(r33_close(td_real_of(Some(a.data[0])), 0.8, 2.0e-4))
    }
    _ => abort("r.centers 应为数组")
  }
  match li_val(out, 7) {
    VArray(a) => assert_eq(a.data.length(), 2)
    _ => abort("r.fwhm 应为数组")
  }
  match li_val(out, 8) {
    VArray(a) => assert_eq(a.data.length(), 2)
    _ => abort("r.areas 应为数组")
  }
  match li_val(out, 9) {
    VArray(a) => assert_eq(a.shape, [8, 8])
    _ => abort("r.cov 应为 8x8 数组")
  }
  match li_val(out, 10) {
    VArray(a) => assert_eq(a.data.length(), 81)
    _ => abort("r.baseline 应为数组")
  }
}

///|
test "R3.3 语言集成:Lorentzian/Voigt 拟合、单位与错误诊断" {
  let base = r33_src_gauss_double(true)
  let out = li_run([
    base[0],
    base[1],
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=0.75,2.4,0.25,2.05,1.1,0.42\"]",
    "r.fwhm",
    "r.areas",
  ])
  li_ok(out)
  let ch = td_chart_val(li_val(out, 2))
  guard ch.spectrum is Some(info) else { abort("缺 spectrum") }
  assert_eq(info.x_unit, "s")
  assert_eq(info.area_unit, "s")
  assert_true(r33_close(info.peaks[0].fwhm, 2.3548200450309493 * 0.25, 1.0e-3))
  match li_val(out, 3) {
    VArray(a) =>
      match a.data[0] {
        VMeasure(m) => {
          let (c, _s, u) = m_display(m)
          assert_eq(u, "s")
          assert_true(r33_close(c, 0.5887050112577373, 1.0e-3))
        }
        other => abort("r.fwhm 元素应为带单位测量量:" + value_kind(other))
      }
    _ => abort("r.fwhm 应为数组")
  }
  let n = 61
  let xv : Array[String] = []
  let yv : Array[String] = []
  for i in 0..<n {
    let x = -3.0 + i.to_double() * 0.1
    let v1 = (x - 0.5) / 0.4
    xv.push(x.to_string())
    yv.push((0.2 + 1.8 / (1.0 + v1 * v1)).to_string())
  }
  let o2 = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yv.join(", ") + "}",
    "r = peakfit[x, y, \"model=lorentzian; peaks=1; baseline=linear\"]",
  ])
  li_ok(o2)
  let c2 = td_chart_val(li_val(o2, 2))
  guard c2.spectrum is Some(i2) else { abort("缺 spectrum") }
  assert_eq(i2.model, "lorentzian")
  assert_eq(i2.status, "ok")
  assert_true(r33_close(i2.peaks[0].center, 0.5, 1.0e-4))
  assert_true(r33_close(i2.peaks[0].fwhm, 0.8, 1.0e-3))
  assert_true(
    r33_close(i2.peaks[0].area, 1.8 * 3.141592653589793 * 0.4, 2.0e-3),
  )
  let err1 = li_run([
    "x = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9}",
    "y = {0.1, 0.2, 0.6, 1.8, 3, 1.8, 0.6, 0.2, 0.1, 0.1}",
    "peakfit[x, y, \"model=gaussian; peaks=2\"]",
  ])
  assert_true(err1.errors.length() > 0)
  assert_true(err1.errors[0].message.contains("自动初始化"))
  let err2 = li_run([
    "x = {0, 1, 2, 3}",
    "y = {1, 2, 3, 2}",
    "peakfit[x, y, \"model=gaussian; peaks=2; init=1,2,0.3,2,1,0.4\"]",
  ])
  assert_true(err2.errors.length() > 0)
  assert_true(
    err2.errors[0].message.contains("自由度不足") ||
    err2.errors[0].message.contains("少于"),
  )
  let err3 = li_run([
    "x = {0, 1, 2, 3}",
    "y = {1, 2, 3, 2}",
    "peakfit[x, y, \"model=foo; peaks=1\"]",
  ])
  assert_true(err3.errors.length() > 0)
  assert_true(err3.errors[0].message.contains("未知的 peakfit 模型"))
}

///|
test "R3.3 重叠峰联合拟合与不可分辨情形" {
  // 带斜背景、部分重叠双峰：峰值寻峰的半突出度宽受重叠影响，应与模型 FWHM 区分
  let n = 101
  let xv : Array[String] = []
  let yv : Array[String] = []
  let yc : Array[String] = []
  for i in 0..<n {
    let x = i.to_double() * 0.1
    let u1 = (x - 3.0) / 0.25
    let u2 = (x - 3.7) / 0.3
    let p1 = 2.2 * d_exp(-0.5 * u1 * u1)
    let p2 = 1.4 * d_exp(-0.5 * u2 * u2)
    let base = 0.5 + 0.08 * x
    xv.push(x.to_string())
    yv.push((base + p1 + p2).to_string())
    // 不可分辨:中心距 0.25 远小于半宽
    let a1 = (x - 3.0) / 0.3
    let a2 = (x - 3.25) / 0.3
    yc.push(
      (
        0.5 + 0.08 * x + 2.0 * d_exp(-0.5 * a1 * a1) +
        2.0 * d_exp(-0.5 * a2 * a2)
      ).to_string(),
    )
  }
  let out = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yv.join(", ") + "}",
    "pk = peaks[x, y, \"min_snr=0; noise=0.001\"]",
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=2.95,2.1,0.25,3.75,1.3,0.3\"]",
    "r.fwhm",
  ])
  li_ok(out)
  let table = match li_val(out, 2) {
    VTable(t) => t
    _ => abort("peaks 未返回表")
  }
  assert_eq(table.row_keys.length(), 2)
  let ch = td_chart_val(li_val(out, 3))
  guard ch.spectrum is Some(info) else { abort("缺 spectrum") }
  assert_eq(info.status, "ok")
  assert_true(r33_close(info.peaks[0].center, 3.0, 1.0e-3))
  assert_true(r33_close(info.peaks[1].center, 3.7, 1.0e-3))
  assert_true(r33_close(info.baseline_b0.unwrap(), 0.5, 1.0e-3))
  assert_true(r33_close(info.baseline_b1.unwrap(), 0.08, 1.0e-3))
  // 寻峰半高宽(受重叠/斜背景影响)与模型 FWHM 不是同一量
  let w_prom = td_real_of(table.columns[8].cells[0].value)
  assert_true((w_prom - info.peaks[0].fwhm).abs() > 0.01)
  // 不可分辨两峰:寻峰只剩 1 个；无噪声精确合成数据上强制双峰仍可数学分解，
  // 但自动初始化因只找到 1 个峰而拒绝，需人工 init 才能强制分解。
  let oc = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yc.join(", ") + "}",
    "pk = peaks[x, y, \"min_snr=0; noise=0.001\"]",
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=2.9,1.9,0.3,3.35,1.9,0.3\"]",
  ])
  li_ok(oc)
  match li_val(oc, 2) {
    VTable(t) => assert_eq(t.row_keys.length(), 1)
    _ => abort("peaks 应返回表")
  }
  let cc = td_chart_val(li_val(oc, 3))
  guard cc.spectrum is Some(_ic) else { abort("缺 spectrum") }
  let oa = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yc.join(", ") + "}",
    "peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear\"]",
  ])
  assert_true(oa.errors.length() > 0)
  assert_true(oa.errors[0].message.contains("自动初始化"))
  // 带确定性微噪声时，强制双峰应暴露不可分辨/不稳定
  let yn : Array[String] = []
  for i in 0..<n {
    let x = i.to_double() * 0.1
    let a1 = (x - 3.0) / 0.3
    let a2 = (x - 3.25) / 0.3
    let base = 0.5 + 0.08 * x + 2.0 * d_exp(-0.5 * a1 * a1) +
      2.0 * d_exp(-0.5 * a2 * a2)
    let nz = (((i * 37 + 11) % 13).to_double() - 6.0) * 0.002
    yn.push((base + nz).to_string())
  }
  let on = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yn.join(", ") + "}",
    "r = peakfit[x, y, \"model=gaussian; peaks=2; baseline=linear; init=2.9,1.9,0.3,3.35,1.9,0.3\"]",
  ])
  li_ok(on)
  let cn = td_chart_val(li_val(on, 2))
  guard cn.spectrum is Some(inn) else { abort("缺 spectrum") }
  assert_true(inn.message.contains("分辨提示"))
  assert_true(inn.status == "ok" || inn.covariance is None)
}
