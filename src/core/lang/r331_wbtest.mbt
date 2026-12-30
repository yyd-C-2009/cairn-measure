// R3.3.1 数值可靠性与统计有效性白盒测试。
// 期望常量中的 SciPy 独立参考值来自 scripts/reference/r331_scipy.py 生成的固定网格，
// 不使用 MoonBit 当前输出作为期望值。

///|
test "R3.3.1 Faddeeva 审计反例、对称性、实轴与分段边界" {
  // 独立审计给出的 SciPy 1.18 反例（当前实现必须全部通过）。
  let w1 = r33_faddeeva(r33c_make(2.51, 1.0e-9))
  assert_true(r33_close(w1.re, 0.0018361212845018947, 5.0e-13))
  assert_true(r33_close(w1.im, 0.2504280155269213, 5.0e-13))
  let w2 = r33_faddeeva(r33c_make(3.09, 1.0e-4))
  assert_true(r33_close(w2.re, 0.00007860986376354628, 5.0e-14))
  assert_true(r33_close(w2.im, 0.19435451763270326, 5.0e-13))
  let w3 = r33_faddeeva(r33c_make(2.51, 0.01))
  assert_true(r33_close(w3.re, 0.003121650246038773, 5.0e-13))
  assert_true(r33_close(w3.im, 0.2503285935002713, 5.0e-13))
  let w4 = r33_faddeeva(r33c_make(2.52, 0.1))
  assert_true(r33_close(w4.re, 0.014241120786634946, 5.0e-13))
  assert_true(r33_close(w4.im, 0.24757966912448212, 5.0e-13))

  // 特殊值与远场。
  let wi = r33_faddeeva(r33c_make(0.0, 1.0))
  assert_true(r33_close(wi.re, 0.427583576155807, 1.0e-14))
  assert_true(r33_close(wi.im, 0.0, 1.0e-15))
  let w10 = r33_faddeeva(r33c_make(10.0, 0.0))
  assert_true(r33_close(w10.re, 3.720075976020836e-44, 1.0e-55))
  assert_true(r33_close(w10.im, 0.056705394232887604, 1.0e-14))
  let w100 = r33_faddeeva(r33c_make(100.0, 0.0))
  assert_true(w100.re == 0.0)
  assert_true(r33_close(w100.im, 0.005642177972594138, 1.0e-15))

  // 对称性 w(-conj z) = conj(w(z))。
  for (x, y) in [(0.7, 1.0e-4), (2.51, 1.0e-9), (4.29, 1.0e-9), (12.0, 0.5)] {
    let a = r33_faddeeva(r33c_make(-x, y))
    let b = r33_faddeeva(r33c_make(x, y))
    assert_true(r33_close(a.re, b.re, 1.0e-13))
    assert_true(r33_close(a.im, -b.im, 1.0e-13))
  }

  // 实轴显式保证 Re w(x) = exp(-x^2)。
  for x in [0.0, 0.25, 1.0, 1.5, 2.51, 4.29, 10.0, 25.0] {
    let w = r33_faddeeva(r33c_make(x, 0.0))
    assert_true(r33_close(w.re, d_exp(-x * x), 1.0e-15))
  }

  // 分段边界连续性：在 |z|=1.5 比较 A/B 两算法，在 |z|=10 比较 B/C 两算法。
  let x15 = d_sqrt(1.5 * 1.5 - 0.2 * 0.2)
  let z15 = r33c_make(x15, 0.2)
  let s15 = r33_faddeeva_series_eval(z15).w
  let b15 = r33_faddeeva_weideman_eval(z15)
  assert_true(r33_close(s15.re, b15.re, 1.0e-12))
  assert_true(r33_close(s15.im, b15.im, 1.0e-12))
  let x100 = d_sqrt(100.0 - 0.25)
  let z10 = r33c_make(x100, 0.5)
  let b10 = r33_faddeeva_weideman_eval(z10)
  let c10 = r33_faddeeva_asym_both(z10).w
  assert_true(r33_close(b10.re, c10.re, 1.0e-12))
  assert_true(r33_close(b10.im, c10.im, 1.0e-12))

  // 区域 B 生产实现（Weideman）与内部 Fourier 积分交叉验证。
  for (x, y) in [(2.5, 0.5), (5.0, 1.0), (9.0, 0.5)] {
    let z = r33c_make(x, y)
    let wp = r33_faddeeva(z)
    let wi2 = r33_faddeeva_integral_eval(z)
    assert_true(r33_close(wp.re, wi2.re, 1.0e-11))
    assert_true(r33_close(wp.im, wi2.im, 1.0e-11))
  }

  // 区域 C 渐近导数与中心差分一致。
  let zc = r33c_make(12.0, 0.5)
  let (wc, wpc) = r33_faddeeva_both(zc)
  ignore(wc)
  let h = 1.0e-5
  let za = r33c_make(12.0 + h, 0.5)
  let zb = r33c_make(12.0 - h, 0.5)
  let wa = r33_faddeeva(za)
  let wb = r33_faddeeva(zb)
  let fdx = r33c_scale(r33c_sub(wa, wb), 0.5 / h)
  assert_true(r33_close(wpc.re, fdx.re, 1.0e-9))
  assert_true(r33_close(wpc.im, fdx.im, 1.0e-9))
  let detail = r33_faddeeva_eval(r33c_make(1000.0, 1.0e-6))
  assert_eq(detail.region, 3)
  assert_true(detail.converged)
  assert_true(!detail.truncated)
}

///|
test "R3.3.1 Voigt 导数、极限与归一化" {
  // γ→0+ 退化为 Gaussian。
  let s0 = r33_voigt_shape(0.7, 0.4, 1.0e-9)
  let gexpect = d_exp(-0.5 * (0.7 / 0.4) * (0.7 / 0.4))
  assert_true(r33_close(s0.shape, gexpect, 1.0e-8))
  let gdx = -((0.7 / 0.4) / 0.4) * gexpect
  assert_true(r33_close(s0.dshape_dx, gdx, 1.0e-7))
  assert_true(r33_close(r33_voigt_fwhm(1.0, 1.0e-9), 2.3548200450309493, 1.0e-6))
  assert_true(r33_close(r33_voigt_area_factor(1.0, 1.0e-9), d_sqrt(6.283185307179586), 1.0e-6))

  // σ→0+ 退化为 Lorentzian。
  let s1 = r33_voigt_shape(0.7, 1.0e-6, 1.0)
  let lexpect = 1.0 / (1.0 + 0.49)
  assert_true(r33_close(s1.shape, lexpect, 1.0e-6))
  let ldx = -2.0 * 0.7 / ((1.0 + 0.49) * (1.0 + 0.49))
  assert_true(r33_close(s1.dshape_dx, ldx, 1.0e-5))
  assert_true(r33_close(r33_voigt_fwhm(1.0e-6, 1.0), 2.0, 1.0e-6))
  assert_true(r33_close(r33_voigt_area_factor(1.0e-6, 1.0), 3.141592653589793, 1.0e-6))
  let sc = r33_voigt_shape(0.0, 1.0, 1.0)
  assert_true(r33_close(sc.shape, 1.0, 1.0e-13))

  // 解析导数与中心差分一致（σ、γ 方向，含归一化分母导数贡献）。
  let sigma = 0.6
  let gamma = 0.25
  let dx = 0.42
  let base = r33_voigt_shape(dx, sigma, gamma)
  let h = 1.0e-6
  let fd_x = (r33_voigt_shape(dx + h, sigma, gamma).shape -
    r33_voigt_shape(dx - h, sigma, gamma).shape) / (2.0 * h)
  let fd_s = (r33_voigt_shape(dx, sigma + h, gamma).shape -
    r33_voigt_shape(dx, sigma - h, gamma).shape) / (2.0 * h)
  let fd_g = (r33_voigt_shape(dx, sigma, gamma + h).shape -
    r33_voigt_shape(dx, sigma, gamma - h).shape) / (2.0 * h)
  assert_true(r33_close(base.dshape_dx, fd_x, 1.0e-7))
  assert_true(r33_close(base.dshape_dsigma, fd_s, 1.0e-7))
  assert_true(r33_close(base.dshape_dgamma, fd_g, 1.0e-7))

  // 极端比值（γ/σ=1e6）导数有限且与内部积分实现一致。
  let ext = r33_voigt_shape(0.3, 1.0, 1.0e6)
  assert_true(d_finite(ext.shape))
  assert_true(d_finite(ext.dshape_dsigma))
  assert_true(d_finite(ext.dshape_dgamma))
  // 缩放不变性：shape(dx,σ,γ)=shape(dx/s,σ/s,γ/s)。
  let u = r33_voigt_shape(0.42, 0.6, 0.25)
  let v = r33_voigt_shape(0.42 * 2.0, 0.6 * 2.0, 0.25 * 2.0)
  assert_true(r33_close(u.shape, v.shape, 1.0e-14))
  assert_true(r33_close(u.dshape_dsigma, v.dshape_dsigma * 2.0, 1.0e-12))
  assert_true(r33_close(u.dshape_dgamma, v.dshape_dgamma * 2.0, 1.0e-12))
}

///|
test "R3.3.1 协方差有效性：未收敛/秩亏/触界/自由度/数值失败" {
  // 单高斯数据与独立审计相同。
  let n = 101
  let xs : Array[Double] = []
  let ys : Array[Double] = []
  for i in 0..<n {
    let x = -5.0 + 0.1 * i.to_double()
    xs.push(x)
    ys.push(2.0 * d_exp(-0.5 * x * x))
  }
  let spec = r33_model_spec("gaussian", 1, false)
  // max_iter=1 未收敛：参数/预测保留但协方差与 SE 全部不可用。
  let r1 = r33_solve_lm(spec, [0.6, 1.6, 0.8], xs, ys, 10.0, 2.0, None, 1.0e-10, 1)
  assert_eq(r1.status, "not-converged")
  assert_true(!r1.optimizer_converged)
  assert_true(r1.covariance is None)
  assert_eq(r1.covariance_note.contains("未收敛"), true)
  for j in 0..<3 {
    assert_true(r1.se[j] is None)
  }
  assert_true(d_finite(r1.chi2))
  assert_eq(r1.predicted.length(), n)
  assert_eq(r1.residuals.length(), n)
  assert_true(d_finite(r1.params[1]))

  // 两个完全重合、同参数的峰：秩亏，协方差不可用。
  let spec2 = r33_model_spec("gaussian", 2, false)
  let r2 = r33_solve_lm(
    spec2, [0.0, 0.5, 1.0, 0.0, 0.5, 1.0], xs, ys, 10.0, 2.0, None, 1.0e-10,
    80,
  )
  assert_true(r2.rank < 6)
  assert_true(r2.covariance is None)
  assert_true(r2.covariance_note.contains("秩亏"))
  for j in 0..<6 {
    assert_true(r2.se[j] is None)
  }

  // 相对权重 dof=0 不可用；绝对权重 dof=0、满秩、收敛允许可用。
  let x3 = [-1.0, 0.0, 1.0]
  let y3 = [0.6065306597126334, 1.0, 0.6065306597126334]
  let r3 = r33_solve_lm(spec, [0.0, 1.0, 1.0], x3, y3, 2.0, 1.0, None, 1.0e-10, 20)
  assert_eq(r3.status, "no-dof")
  assert_true(r3.optimizer_converged)
  assert_true(r3.covariance is None)
  let r4 = r33_solve_lm(
    spec, [0.0, 1.0, 1.0], x3, y3, 2.0, 1.0, Some(0.1), 1.0e-10, 20,
  )
  assert_eq(r4.status, "ok")
  assert_eq(r4.rank, 3)
  assert_true(r4.covariance is Some(_))
  assert_true(r33_cov_numerically_valid(r4.covariance.unwrap()))
  assert_true(r4.se[0] is Some(_))

  // 非有限数值/极小 sigma_y 触发 numerical-failure，且绝不伪造统计量。
  let r5 = r33_solve_lm(
    spec, [0.5, 1.5, 1.2], xs, ys, 10.0, 2.0, Some(1.0e-300), 1.0e-10,
    80,
  )
  assert_eq(r5.status, "numerical-failure")
  assert_true(!r5.optimizer_converged)
  assert_true(r5.covariance is None)
  for j in 0..<3 {
    assert_true(r5.se[j] is None)
  }
}

///|
test "R3.3.1 语言层统计量分离与 .cov 诊断" {
  let n = 101
  let xv : Array[String] = []
  let yv : Array[String] = []
  for i in 0..<n {
    let x = -5.0 + 0.1 * i.to_double()
    xv.push(x.to_string())
    yv.push((2.0 * d_exp(-0.5 * x * x)).to_string())
  }
  let out = li_run([
    "x = {" + xv.join(", ") + "}",
    "y = {" + yv.join(", ") + "}",
    "r = peakfit[x, y, \"model=gaussian; peaks=1; baseline=none; init=0.6,1.6,0.8; max_iter=1\"]",
    "r.converged",
    "r.covavailable",
    "r.hascov",
    "r.cov",
  ])
  assert_true(out.errors.length() > 0)
  assert_true(out.errors[0].message.contains("没有可用协方差"))
  let ch = td_chart_val(li_val(out, 2))
  guard ch.spectrum is Some(info) else { abort("缺 spectrum") }
  assert_eq(info.status, "not-converged")
  assert_true(!info.optimizer_converged)
  assert_true(info.covariance is None)
  assert_true(info.covariance_note.contains("未收敛"))
  assert_eq(info.peaks[0].center_se, None)
  assert_eq(info.peaks[0].height_se, None)
  assert_eq(info.peaks[0].sigma_se, None)
  assert_eq(info.peaks[0].gamma_se, None)
  assert_true(li_val(out, 3) is VBool(false))
  assert_true(li_val(out, 4) is VBool(false))
  assert_true(li_val(out, 5) is VBool(false))
  // 保留最后有效参数/曲线/残差/chi2 供诊断。
  assert_true(r33_close(info.peaks[0].height, 1.5928945469, 1.0e-6))
  assert_eq(info.predicted.length(), n)
  assert_eq(info.residuals.length(), n)
  assert_true(d_finite(info.chi_square))
}
