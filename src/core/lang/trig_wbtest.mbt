// R2.1: sin/cos 的正交投影多项式逼近（积分内积 / Legendre 最小二乘）测试。
//
// 目标：
//   (a) 精度：在归约区间 / 稠密网格 / 象限点 / 边界 / 大参数上与 @math 基准对比；
//   (b) 精确特殊值 sin(0)=0、cos(0)=1 与象限恒等式；
//   (c) 投影合法性：用独立的 8 点 Gauss-Legendre 复合求积验证硬编码的
//       Legendre 系数 c_n 就是积分内积投影，并用 Legendre 反变换检查生产
//       单项式系数；同时证明高次项与泰勒系数不同（不是泰勒展开）；
//   (d) 测量量路径 m_sin/m_cos/r2c_m_tan 与 tan 极点；
//   (e) run_cells 端到端 sin/cos/tan、误差传播、nsolve、scatter。
//
// 生产实现见 primitives.mbt；系数由 scripts/derive-trig-projection.py 生成。

// ---------------------------------------------------------------------------
// 独立参考：高精度（mpmath 80 位）积分内积投影得到的 Legendre 系数 c_n。
// 由 scripts/derive-trig-projection.py 输出后舍入为 double：
//   c_n = (2n+1)/2 * ∫_{-1}^{1} f(u) P_n(u) du,  f(u)=sin(a u) / cos(a u),
//   a = π/4。sin 仅奇 n 非零（下标 j 对应 n=2j+1），cos 仅偶 n（n=2j）。
// ---------------------------------------------------------------------------
let tt_sin_legendre_hp : Array[Double] = [
  0.7380060610332193, -0.031206757935104475, 0.00030881443982114215,
  -1.3395981141139257e-06, 3.2517592320891543e-09, -5.039035623067216e-12,
  5.415009605685239e-15, -4.271472324612746e-18,
]

let tt_cos_legendre_hp : Array[Double] = [
  0.9003163161571061, -0.19671092502310422, 0.003523439351988062,
  -2.2119440635610464e-05, 7.027561037799961e-08, -1.3458921532517231e-10,
  1.7222922596838045e-13, -1.5762446397566655e-16,
]

// 8 点 Gauss-Legendre 节点/权重（[-1,1]，正半轴）。
let tt_gl8_x : Array[Double] = [
  0.1834346424956498, 0.5255324099163290, 0.7966664774136267,
  0.9602898564975363,
]

let tt_gl8_w : Array[Double] = [
  0.3626837833783620, 0.3137066458778873, 0.2223810344533745,
  0.1012285362903763,
]

///| 标准三项递推的 Legendre 多项式 P_n(u)。
fn tt_legendre(n : Int, u : Double) -> Double {
  if n == 0 {
    return 1.0
  }
  if n == 1 {
    return u
  }
  let mut p0 = 1.0
  let mut p1 = u
  let mut k = 1
  while k < n {
    let kd = k.to_double()
    let p2 = ((2.0 * kd + 1.0) * u * p1 - kd * p0) / (kd + 1.0)
    p0 = p1
    p1 = p2
    k += 1
  }
  p1
}

///| 独立求积：∫_{-1}^{1} sin(a u) P_n(u) du 的 (2n+1)/2 倍（a=π/4）。
/// 16 个面板 × 8 点 Gauss-Legendre；被积函数是 sin(a u)·P_n(u)（解析、光滑），
/// 该求积在 double 下误差 ~1e-16（与 mpmath 80 位结果对照）。
fn tt_quad_inner_sin(n : Int, panels : Int) -> Double {
  let a = pi_value() / 4.0
  let h = 2.0 / panels.to_double()
  let half = h / 2.0
  let mut total = 0.0
  for p in 0..<panels {
    let c = -1.0 + (p.to_double() + 0.5) * h
    for j in 0..<4 {
      let xi = tt_gl8_x[j]
      let wi = tt_gl8_w[j]
      let u1 = c - half * xi
      let u2 = c + half * xi
      total += wi * (
        @math.sin(a * u1) * tt_legendre(n, u1) +
        @math.sin(a * u2) * tt_legendre(n, u2)
      )
    }
  }
  (2.0 * n.to_double() + 1.0) / 2.0 * total * half
}

///| 独立求积：∫_{-1}^{1} cos(a u) P_n(u) du 的 (2n+1)/2 倍。
fn tt_quad_inner_cos(n : Int, panels : Int) -> Double {
  let a = pi_value() / 4.0
  let h = 2.0 / panels.to_double()
  let half = h / 2.0
  let mut total = 0.0
  for p in 0..<panels {
    let c = -1.0 + (p.to_double() + 0.5) * h
    for j in 0..<4 {
      let xi = tt_gl8_x[j]
      let wi = tt_gl8_w[j]
      let u1 = c - half * xi
      let u2 = c + half * xi
      total += wi * (
        @math.cos(a * u1) * tt_legendre(n, u1) +
        @math.cos(a * u2) * tt_legendre(n, u2)
      )
    }
  }
  (2.0 * n.to_double() + 1.0) / 2.0 * total * half
}

///| 生产 sin 系数（r 的 0..15 次项，偶数项补 0）用于反变换校验。
fn tt_sin_r_coeffs() -> Array[Double] {
  let c : Array[Double] = []
  for _ in 0..<16 {
    c.push(0.0)
  }
  for j in 0..<8 {
    c[2 * j + 1] = @numeric.trig_sin_proj[j]
  }
  c
}

///| 生产 cos 系数（r 的 0..15 次项，奇数项补 0）。
fn tt_cos_r_coeffs() -> Array[Double] {
  let c : Array[Double] = []
  for _ in 0..<16 {
    c.push(0.0)
  }
  for j in 0..<8 {
    c[2 * j] = @numeric.trig_cos_proj[j]
  }
  c
}

///| 15 阶泰勒多项式 sin 的 r 单项式系数（-1)^m/k!, k=2m+1，用于对照。
fn tt_sin_taylor_r_coeffs() -> Array[Double] {
  let c : Array[Double] = []
  for _ in 0..<16 {
    c.push(0.0)
  }
  for j in 0..<8 {
    let k = 2 * j + 1
    let mut fact = 1.0
    for m in 2..<(k + 1) {
      fact = fact * m.to_double()
    }
    c[k] = (if j % 2 == 0 { 1.0 } else { -1.0 }) / fact
  }
  c
}

///| 15 阶泰勒多项式 cos 的 r 单项式系数（-1)^m/k!, k=2m。
fn tt_cos_taylor_r_coeffs() -> Array[Double] {
  let c : Array[Double] = []
  for _ in 0..<16 {
    c.push(0.0)
  }
  for j in 0..<8 {
    let k = 2 * j
    let mut fact = 1.0
    for m in 2..<(k + 1) {
      fact = fact * m.to_double()
    }
    c[k] = (if j % 2 == 0 { 1.0 } else { -1.0 }) / fact
  }
  c
}

///| 把 r 单项式系数（0..15 次）换成归约区间 u = r/a 上的 Legendre 系数：
/// 先 r→u（a^k），再按 P_n 的单项式表从最高次项向低次项消元。
/// 该反变换只做四则运算，double 下相对误差 ~1e-15；若系数是泰勒而非
/// 投影，n≥9 的 Legendre 系数会明显对不上（见测试里的反例校验）。
fn tt_r_monomial_to_legendre(rcoef : Array[Double]) -> Array[Double] {
  let a = pi_value() / 4.0
  // r-monomial -> u-monomial: b_k * a^k
  let umono : Array[Double] = []
  let mut pow = 1.0
  for k in 0..<16 {
    umono.push(if k < rcoef.length() { rcoef[k] * pow } else { 0.0 })
    pow = pow * a
  }
  // Legendre 单项式表 P[n][k]：三项递推 (n+1)P_{n+1}=(2n+1)uP_n−nP_{n-1}
  let pcoef : Array[Array[Double]] = [[1.0], [0.0, 1.0]]
  for n in 1..<15 {
    let cur : Array[Double] = []
    for _ in 0..<(n + 2) {
      cur.push(0.0)
    }
    for k in 0..<(n + 1) {
      cur[k + 1] = cur[k + 1] + (2.0 * n.to_double() + 1.0) * pcoef[n][k]
    }
    for k in 0..<n {
      cur[k] = cur[k] - n.to_double() * pcoef[n - 1][k]
    }
    for k in 0..<(n + 2) {
      cur[k] = cur[k] / (n.to_double() + 1.0)
    }
    pcoef.push(cur)
  }
  // 从最高次项向下消元：u^n 的系数 = c_n·lead(P_n) + 低阶 P 的贡献
  let rem : Array[Double] = []
  for k in 0..<16 {
    rem.push(umono[k])
  }
  let out : Array[Double] = []
  for _ in 0..<16 {
    out.push(0.0)
  }
  let mut n = 15
  while n >= 0 {
    let cn = rem[n] / pcoef[n][n]
    out[n] = cn
    for k in 0..<(n + 1) {
      rem[k] = rem[k] - cn * pcoef[n][k]
    }
    n -= 1
  }
  out
}

///| 取 Value 的实数（VReal/VInt 都接受），用于端到端结果检查。
fn tt_real_of(v : Value) -> Double {
  match v {
    VReal(d) => d
    VInt(i) => i.to_double()
    _ => abort("期望实数，实际: " + value_debug(v))
  }
}

// ===========================================================================
// (a) 精度：稠密网格、关键点、大参数
// ===========================================================================
test "R2.1 三角: 投影多项式精度(vs @math, 稠密网格/关键点/大参数)" {
  // 1) [-20, 20] 上 16001 个等距点：误差应为 1-2 ulp（< 2e-15）。
  let n = 16000
  let mut max_s = 0.0
  let mut max_c = 0.0
  for i in 0..<(n + 1) {
    let x = -20.0 + 40.0 * i.to_double() / n.to_double()
    let es = (trig_sin(x) - @math.sin(x)).abs()
    let ec = (trig_cos(x) - @math.cos(x)).abs()
    if es > max_s {
      max_s = es
    }
    if ec > max_c {
      max_c = ec
    }
  }
  assert_true(
    max_s < 2.0e-15,
    msg="sin 稠密网格最大误差 " + max_s.to_string() + " 应 < 2e-15",
  )
  assert_true(
    max_c < 2.0e-15,
    msg="cos 稠密网格最大误差 " + max_c.to_string() + " 应 < 2e-15",
  )

  // 2) 关键点：0、±π/4、±π/2、±π、2π、象限边界、稍大参数。
  let pi = pi_value()
  let keys : Array[Double] = [
    0.0, 1.0, -1.0, pi / 4.0, -pi / 4.0, pi / 2.0, -pi / 2.0, 3.0 * pi / 4.0,
    -3.0 * pi / 4.0, pi, -pi, 2.0 * pi, -2.0 * pi, 5.0 * pi / 4.0,
    7.0 * pi / 3.0, 10.0, -10.0, 19.999, -19.999, 1.0e6, 1.23456789e8,
    -1.23456789e8, 1.0e9, 2.0e9, -2.0e9, 123456789.123, -987654321.5,
  ]
  let mut key_s = 0.0
  let mut key_c = 0.0
  for x in keys {
    let es = (trig_sin(x) - @math.sin(x)).abs()
    let ec = (trig_cos(x) - @math.cos(x)).abs()
    if es > key_s {
      key_s = es
    }
    if ec > key_c {
      key_c = ec
    }
  }
  assert_true(
    key_s < 5.0e-15,
    msg="sin 关键点最大误差 " + key_s.to_string() + " 应 < 5e-15",
  )
  assert_true(
    key_c < 5.0e-15,
    msg="cos 关键点最大误差 " + key_c.to_string() + " 应 < 5e-15",
  )

  // 3) 大参数：确定性地在 [-2e9, 2e9] 取 300 个点（含 π/4 边界附近的
  //    倍数）；4 段 24 位 Cody-Waite 归约在该范围内仍 ~1e-16。
  let lim = 2.0e9
  let mut big_s = 0.0
  let mut big_c = 0.0
  for i in 0..<300 {
    let j = (i * 7919 + 13) % 2000001 - 1000000
    let x = j.to_double() * (lim / 1000000.0)
    let es = (trig_sin(x) - @math.sin(x)).abs()
    let ec = (trig_cos(x) - @math.cos(x)).abs()
    if es > big_s {
      big_s = es
    }
    if ec > big_c {
      big_c = ec
    }
  }
  assert_true(
    big_s < 5.0e-15,
    msg="sin 大参数最大误差 " + big_s.to_string() + " 应 < 5e-15",
  )
  assert_true(
    big_c < 5.0e-15,
    msg="cos 大参数最大误差 " + big_c.to_string() + " 应 < 5e-15",
  )

  // 4) 归约边界：|x| 到 ~2e9 精度保持；|x|=1e15 仍返回有限值（归约误差
  //    已很大，不再要求精度）；|x| 超过 1e18 的保护上限返回 NaN 由调用方报域错。
  assert_true(trig_sin(1.0e15).is_finite(), msg="|x|=1e15 应返回有限值")
  assert_true(trig_cos(1.0e15).is_finite(), msg="|x|=1e15 应返回有限值")
  assert_true(trig_sin(1.0e19).is_nan(), msg="|x|>1e18 应返回 NaN")
  assert_true(trig_cos(-1.0e19).is_nan(), msg="|x|>1e18 应返回 NaN")
}

// ===========================================================================
// (b) 精确特殊值、象限恒等式、归约边界连续、非有限输入
// ===========================================================================
test "R2.1 三角: 精确值、象限恒等式与归约边界连续" {
  // 精确值：sin(0)=0（奇多项式无常数项）、cos(0)=1（常数项字面量 1.0）。
  assert_true(trig_sin(0.0) == 0.0, msg="sin(0) 应精确为 0")
  assert_true(trig_cos(0.0) == 1.0, msg="cos(0) 应精确为 1")
  assert_true(trig_sin(-0.0) == 0.0, msg="sin(-0) 应为 0")
  assert_true(trig_cos(-0.0) == 1.0, msg="cos(-0) 应为 1")
  assert_true(trig_tan(0.0) == 0.0, msg="tan(0) 应精确为 0")

  let pi = pi_value()
  let half_pi = pi / 2.0
  // sin(π/2)=1、cos(π)=-1、sin(π)≈0（浮点 π 不自带误差，与 libm 一致）。
  assert_true(
    (trig_sin(half_pi) - 1.0).abs() <= 1.0e-15,
    msg="sin(π/2)≈1，实际 " + trig_sin(half_pi).to_string(),
  )
  assert_true(
    (trig_sin(-half_pi) + 1.0).abs() <= 1.0e-15,
    msg="sin(-π/2)≈-1",
  )
  assert_true(
    (trig_cos(pi) + 1.0).abs() <= 1.0e-15,
    msg="cos(π)≈-1，实际 " + trig_cos(pi).to_string(),
  )
  assert_true(
    trig_sin(pi).abs() <= 1.0e-15,
    msg="sin(π)≈0，实际 " + trig_sin(pi).to_string(),
  )
  assert_true(trig_cos(half_pi).abs() <= 1.0e-15, msg="cos(π/2)≈0")
  assert_true(
    (trig_tan(pi / 4.0) - 1.0).abs() <= 2.0e-15,
    msg="tan(π/4)≈1，实际 " + trig_tan(pi / 4.0).to_string(),
  )
  assert_true(
    (trig_tan(-pi / 4.0) + 1.0).abs() <= 2.0e-15,
    msg="tan(-π/4)≈-1",
  )

  // k·(π/2)（k=-16..16）的象限值：所有 |误差| < 5e-15。
  for k in -16..<17 {
    let x = k.to_double() * half_pi
    let es = (trig_sin(x) - @math.sin(x)).abs()
    let ec = (trig_cos(x) - @math.cos(x)).abs()
    assert_true(
      es <= 5.0e-15,
      msg="sin(kπ/2) k=" + k.to_string() + " 误差 " + es.to_string(),
    )
    assert_true(
      ec <= 5.0e-15,
      msg="cos(kπ/2) k=" + k.to_string() + " 误差 " + ec.to_string(),
    )
  }

  // 象限恒等式与奇偶性/周期性（|x| ≤ 20）。
  let xs : Array[Double] = [
    -19.7, -12.3, -7.5, -3.3, -1.2, -0.5, -0.01, 0.0, 0.2, 0.7, 1.0, 1.4, 2.2,
    3.9, 8.1, 15.5, 19.9,
  ]
  let two_pi = 2.0 * pi
  let mut id_err = 0.0
  for x in xs {
    let errors : Array[Double] = [
      (trig_sin(x + half_pi) - trig_cos(x)).abs(),
      (trig_cos(x + half_pi) + trig_sin(x)).abs(),
      (trig_sin(-x) + trig_sin(x)).abs(),
      (trig_cos(-x) - trig_cos(x)).abs(),
      (trig_sin(pi - x) - trig_sin(x)).abs(),
      (trig_cos(pi - x) + trig_cos(x)).abs(),
      (trig_sin(x + two_pi) - trig_sin(x)).abs(),
      (trig_cos(x + two_pi) - trig_cos(x)).abs(),
    ]
    for e in errors {
      if e > id_err {
        id_err = e
      }
    }
  }
  assert_true(
    id_err < 5.0e-15,
    msg="象限/奇偶/周期恒等式最大误差 " + id_err.to_string(),
  )

  // 归约边界连续性：b = k·(π/2) 两侧 b±δ 与 @math 的误差及左右跳变。
  let deltas : Array[Double] = [
    1.0e-16, 1.0e-15, 1.0e-14, 1.0e-12, 1.0e-9, 1.0e-6,
  ]
  let mut bd_err = 0.0
  for k in -8..<9 {
    let b = k.to_double() * half_pi
    for d in deltas {
      let xm = b - d
      let xp = b + d
      let e1 = (trig_sin(xm) - @math.sin(xm)).abs()
      let e2 = (trig_sin(xp) - @math.sin(xp)).abs()
      let e3 = (trig_cos(xm) - @math.cos(xm)).abs()
      let e4 = (trig_cos(xp) - @math.cos(xp)).abs()
      if e1 > bd_err {
        bd_err = e1
      }
      if e2 > bd_err {
        bd_err = e2
      }
      if e3 > bd_err {
        bd_err = e3
      }
      if e4 > bd_err {
        bd_err = e4
      }
      // 左右函数值跳变 ≤ 2δ + 归约常数误差（~5e-15），无间断。
      let js = (trig_sin(xp) - trig_sin(xm)).abs()
      let jc = (trig_cos(xp) - trig_cos(xm)).abs()
      assert_true(
        js <= 2.0 * d + 5.0e-15,
        msg="sin 在 b=" + b.to_string() + " δ=" + d.to_string() + " 跳变 " + js.to_string(),
      )
      assert_true(
        jc <= 2.0 * d + 5.0e-15,
        msg="cos 在 b=" + b.to_string() + " δ=" + d.to_string() + " 跳变 " + jc.to_string(),
      )
    }
  }
  // ±π/4（区间边界）附近同样连续、精确。
  for b in [pi / 4.0, -pi / 4.0, 3.0 * pi / 4.0, -3.0 * pi / 4.0] {
    for d in deltas {
      let xm = b - d
      let xp = b + d
      let e1 = (trig_sin(xm) - @math.sin(xm)).abs()
      let e2 = (trig_sin(xp) - @math.sin(xp)).abs()
      let e3 = (trig_cos(xm) - @math.cos(xm)).abs()
      let e4 = (trig_cos(xp) - @math.cos(xp)).abs()
      if e1 > bd_err {
        bd_err = e1
      }
      if e2 > bd_err {
        bd_err = e2
      }
      if e3 > bd_err {
        bd_err = e3
      }
      if e4 > bd_err {
        bd_err = e4
      }
    }
  }
  assert_true(
    bd_err < 5.0e-15,
    msg="归约/区间边界附近最大误差 " + bd_err.to_string(),
  )

  // 非有限输入：不崩溃，NaN 由数学层转成域错误。
  let inf = 1.0e308 * 10.0
  assert_true(inf.is_inf(), msg="构造 +Inf 失败")
  assert_true(trig_sin(inf).is_nan(), msg="sin(Inf) 应为 NaN")
  assert_true(trig_cos(inf).is_nan(), msg="cos(Inf) 应为 NaN")
  let nan = inf - inf
  assert_true(trig_sin(nan).is_nan(), msg="sin(NaN) 应为 NaN")
  assert_true(trig_tan(nan).is_nan(), msg="tan(NaN) 应为 NaN")
}

// ===========================================================================
// (c) 投影合法性：积分内积 + Legendre 反变换；证明不是泰勒
// ===========================================================================
test "R2.1 三角: 积分内积投影系数验证(非泰勒)" {
  // 1) 独立复合 Gauss-Legendre 求积计算 c_n = (2n+1)/2 ∫ f P_n du，
  //    与 mpmath 80 位结果（舍入到 double）对照，验证硬编码系数确实来自
  //    积分内积投影。采用 16 面板 × 8 点求积。
  let panels = 16
  for j in 0..<8 {
    let n_sin = 2 * j + 1
    let cq_s = tt_quad_inner_sin(n_sin, panels)
    let cq_c = tt_quad_inner_cos(2 * j, panels)
    let ds = (cq_s - tt_sin_legendre_hp[j]).abs()
    let dc = (cq_c - tt_cos_legendre_hp[j]).abs()
    assert_true(
      ds <= 8.0e-15,
      msg="sin 的 c_" + n_sin.to_string() + " 积分求积与高精度值差 " + ds.to_string(),
    )
    assert_true(
      dc <= 8.0e-15,
      msg="cos 的 c_" + (2 * j).to_string() + " 积分求积与高精度值差 " + dc.to_string(),
    )
  }

  // 2) 把生产单项式系数（r 基）反变换回 Legendre 系数，应与投影系数 c_n
  //    一致（相对 1e-11；实际反变换误差 ~1e-15）。若换成 15 阶泰勒系数，
  //    n≥9 处会明显对不上（见下方 4）。
  let ls = tt_r_monomial_to_legendre(tt_sin_r_coeffs())
  let lc = tt_r_monomial_to_legendre(tt_cos_r_coeffs())
  for j in 0..<8 {
    let ns = 2 * j + 1
    let nc = 2 * j
    let es = (ls[ns] - tt_sin_legendre_hp[j]).abs()
    let ec = (lc[nc] - tt_cos_legendre_hp[j]).abs()
    let tol_s = 1.0e-11 * tt_sin_legendre_hp[j].abs() + 1.0e-24
    let tol_c = 1.0e-11 * tt_cos_legendre_hp[j].abs() + 1.0e-24
    assert_true(
      es <= tol_s,
      msg="sin 系数反变换到 Legendre c_" + ns.to_string() + " 偏差 " + es.to_string(),
    )
    assert_true(
      ec <= tol_c,
      msg="cos 系数反变换到 Legendre c_" + nc.to_string() + " 偏差 " + ec.to_string(),
    )
  }

  // 3) 高次单项式系数就是投影值，且明显不同于泰勒系数：
  //    sin 的 r^15：投影 -7.576005723380719e-13 vs -1/15! = -7.647163731819816e-13
  //    cos 的 r^14：投影 -1.1357152632599607e-11 vs 1/14! = 1.1470745597729725e-11
  assert_true(
    (@numeric.trig_sin_proj[7] - (-7.576005723380719e-13)).abs() <= 1.0e-24,
    msg="sin 的 r^15 投影系数应为 -7.576005723380719e-13",
  )
  let sin_t15 = -1.0 / 1307674368000.0 // 15!
  let sin_diff = (@numeric.trig_sin_proj[7] - sin_t15).abs()
  assert_true(
    sin_diff > 1.0e-15,
    msg="sin 的 r^15 系数应明显不同于泰勒 -1/15!，差 " + sin_diff.to_string(),
  )
  assert_true(
    (@numeric.trig_cos_proj[7] - (-1.1357152632599607e-11)).abs() <= 1.0e-24,
    msg="cos 的 r^14 投影系数应为 -1.1357152632599607e-11",
  )
  let cos_t14 = 1.0 / 87178291200.0 // 14!
  let cos_diff = (@numeric.trig_cos_proj[7] - cos_t14).abs()
  assert_true(
    cos_diff > 1.0e-14,
    msg="cos 的 r^14 系数应明显不同于泰勒 1/14!，差 " + cos_diff.to_string(),
  )
  // r^13 / r^12 也已是投影值（低次项舍入后与泰勒一致，属正常）。
  assert_true(
    (@numeric.trig_sin_proj[6] - 1.0 / 6227020800.0).abs() > 1.0e-15,
    msg="sin 的 r^13 系数应与 1/13! 有可观测差异",
  )
  assert_true(
    (@numeric.trig_cos_proj[6] - 1.0 / 479001600.0).abs() > 1.0e-14,
    msg="cos 的 r^12 系数应与 1/12! 有可观测差异",
  )

  // 4) 反例校验：把系数换成 15 阶泰勒多项式，同一 Legendre 反变换在
  //    n=9/11/15 处明显偏离投影系数——说明第 2 步的校验确实能区分
  //    “积分投影”与“泰勒展开”。
  let lts = tt_r_monomial_to_legendre(tt_sin_taylor_r_coeffs())
  let ltc = tt_r_monomial_to_legendre(tt_cos_taylor_r_coeffs())
  let t9 = (lts[9] - tt_sin_legendre_hp[4]).abs()
  let t11 = (lts[11] - tt_sin_legendre_hp[5]).abs()
  let t15 = (lts[15] - tt_sin_legendre_hp[7]).abs()
  let tc8 = (ltc[8] - tt_cos_legendre_hp[4]).abs()
  let tc10 = (ltc[10] - tt_cos_legendre_hp[5]).abs()
  let tc14 = (ltc[14] - tt_cos_legendre_hp[7]).abs()
  assert_true(
    t9 > 1.0e-19,
    msg="泰勒 sin 在 Legendre n=9 处应偏离投影，差 " + t9.to_string(),
  )
  assert_true(
    t11 > 1.0e-19,
    msg="泰勒 sin 在 Legendre n=11 处应偏离投影，差 " + t11.to_string(),
  )
  assert_true(
    t15 > 1.0e-21,
    msg="泰勒 sin 在 Legendre n=15 处应偏离投影，差 " + t15.to_string(),
  )
  assert_true(
    tc8 > 1.0e-17,
    msg="泰勒 cos 在 Legendre n=8 处应偏离投影，差 " + tc8.to_string(),
  )
  assert_true(
    tc10 > 1.0e-18,
    msg="泰勒 cos 在 Legendre n=10 处应偏离投影，差 " + tc10.to_string(),
  )
  assert_true(
    tc14 > 1.0e-20,
    msg="泰勒 cos 在 Legendre n=14 处应偏离投影，差 " + tc14.to_string(),
  )
}

// ===========================================================================
// (d) 测量量路径：m_sin / m_cos / r2c_m_tan
// ===========================================================================
test "R2.1 三角: 测量量传播 m_sin/m_cos/r2c_m_tan 与 tan 极点" {
  // sin(0 ± 0.1)：中心精确 0，σ = |cos 0|·0.1 = 0.1 精确，保留源。
  guard measure_make(0.0, 0.1, [], "a") is Ok(a)
  guard m_sin(a) is Ok(sa)
  assert_true(sa.center_canonical == 0.0, msg="m_sin(0) 中心应精确 0")
  assert_true(sa.sigma_canonical == 0.1, msg="m_sin(0±0.1) σ 应精确 0.1")
  assert_eq(sa.sources.length(), 1)
  guard m_cos(a) is Ok(ca)
  assert_true(ca.center_canonical == 1.0, msg="m_cos(0) 中心应精确 1")
  assert_true(ca.sigma_canonical == 0.0, msg="m_cos(0±0.1) σ 应为 0")

  // sin(0.3 ± 0.01)：中心≈sin(0.3)，σ≈|cos(0.3)|·0.01。
  guard measure_make(0.3, 0.01, [], "b") is Ok(b)
  guard m_sin(b) is Ok(sb)
  assert_eq(sb.center_canonical, trig_sin(0.3))
  assert_eq(sb.sigma_canonical, 0.01 * trig_cos(0.3).abs())
  assert_true(
    (sb.center_canonical - @math.sin(0.3)).abs() <= 1.0e-15,
    msg="m_sin(0.3) 中心误差",
  )
  assert_true(
    (sb.sigma_canonical - 0.01 * @math.cos(0.3).abs()).abs() <= 1.0e-15,
    msg="m_sin(0.3) σ 误差",
  )
  guard m_cos(b) is Ok(cb)
  assert_eq(cb.center_canonical, trig_cos(0.3))
  assert_eq(cb.sigma_canonical, 0.01 * trig_sin(0.3).abs())
  assert_true(
    (cb.center_canonical - @math.cos(0.3)).abs() <= 1.0e-15,
    msg="m_cos(0.3) 中心误差",
  )
  assert_true(
    (cb.sigma_canonical - 0.01 * @math.sin(0.3).abs()).abs() <= 1.0e-15,
    msg="m_cos(0.3) σ 误差",
  )

  // cos(π/2 ± 0.1)：中心≈0，σ≈|sin(π/2)|·0.1 = 0.1。
  guard measure_make(pi_value() / 2.0, 0.1, [], "c") is Ok(c)
  guard m_cos(c) is Ok(cc)
  assert_true(
    cc.center_canonical.abs() <= 2.0e-16,
    msg="m_cos(π/2) 中心应≈0，实际 " + cc.center_canonical.to_string(),
  )
  assert_true(
    (cc.sigma_canonical - 0.1).abs() <= 1.0e-15,
    msg="m_cos(π/2±0.1) σ 应≈0.1，实际 " + cc.sigma_canonical.to_string(),
  )

  // tan(π/4 ± 0.1)：中心≈1，σ≈sec²(π/4)·0.1 = 0.2。
  guard measure_make(pi_value() / 4.0, 0.1, [], "t") is Ok(tq)
  guard r2c_m_tan(tq) is Ok(tanv)
  assert_true(
    (tanv.center_canonical - 1.0).abs() <= 1.0e-15,
    msg="m_tan(π/4) 应≈1，实际 " + tanv.center_canonical.to_string(),
  )
  assert_true(
    (tanv.sigma_canonical - 0.2).abs() <= 1.0e-15,
    msg="m_tan(π/4±0.1) σ 应≈0.2，实际 " + tanv.sigma_canonical.to_string(),
  )
  assert_eq(tanv.sources.length(), 1)

  // tan 极点：π/2 处（精确或带误差）都应明确报极点错误，不返回数值。
  guard measure_make(pi_value() / 2.0, 0.01, [], "p") is Ok(p)
  match r2c_m_tan(p) {
    Ok(_) => assert_true(false, msg="tan(π/2±0.01) 应报极点错误")
    Err(e) => assert_true(e.contains("tan") && e.contains("无定义"), msg="应提示 tan 极点，实际: " + e)
  }
  guard measure_make(pi_value() / 2.0, 0.0, [], "p0") is Ok(p0)
  match r2c_m_tan(p0) {
    Ok(_) => assert_true(false, msg="tan(π/2) 应报极点错误")
    Err(e) => assert_true(e.contains("tan") && e.contains("无定义"), msg="应提示 tan 极点，实际: " + e)
  }
  // 3π/2 也是极点（象限 3 的 cos 由 -sin(r) 给出，r≈0）。
  guard measure_make(3.0 * pi_value() / 2.0, 0.0, [], "p3") is Ok(p3)
  match r2c_m_tan(p3) {
    Ok(_) => assert_true(false, msg="tan(3π/2) 应报极点错误")
    Err(e) => assert_true(e.contains("tan") && e.contains("无定义"), msg="应提示 tan 极点，实际: " + e)
  }

  // 有量纲参数：m_sin/m_cos/r2c_m_tan 都报量纲错误。
  guard measure_make(1.0, 0.1, r2c_atom("m"), "d") is Ok(dm)
  match m_sin(dm) {
    Err(e) => assert_true(e.contains("量纲"), msg="m_sin 量纲错误: " + e)
    Ok(_) => assert_true(false, msg="m_sin 有量纲应报错")
  }
  match m_cos(dm) {
    Err(e) => assert_true(e.contains("量纲"), msg="m_cos 量纲错误: " + e)
    Ok(_) => assert_true(false, msg="m_cos 有量纲应报错")
  }
  match r2c_m_tan(dm) {
    Err(e) => assert_true(e.contains("量纲"), msg="r2c_m_tan 量纲错误: " + e)
    Ok(_) => assert_true(false, msg="r2c_m_tan 有量纲应报错")
  }
}

// ===========================================================================
// (e) 端到端：run_cells 的 sin/cos/tan、误差传播、nsolve、scatter
// ===========================================================================
test "R2.1 三角: run_cells 路径 sin/cos/tan、误差传播、nsolve 与 scatter" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    // 数值：与投影实现一致，并与 @math 基准在 1e-15 内。
    let s = tt_real_of(r2c_e2e_ok("sin[pi/2]"))
    assert_true((s - 1.0).abs() <= 1.0e-15, msg="sin[pi/2] 应≈1，实际 " + s.to_string())
    let c = tt_real_of(r2c_e2e_ok("cos[pi]"))
    assert_true((c + 1.0).abs() <= 1.0e-15, msg="cos[pi] 应≈-1，实际 " + c.to_string())
    let t = tt_real_of(r2c_e2e_ok("tan[pi/4]"))
    assert_true((t - 1.0).abs() <= 2.0e-15, msg="tan[pi/4] 应≈1，实际 " + t.to_string())
    let s1 = tt_real_of(r2c_e2e_ok("sin[1]"))
    assert_true(
      (s1 - @math.sin(1.0)).abs() <= 1.0e-15,
      msg="sin[1] 误差 " + (s1 - @math.sin(1.0)).abs().to_string(),
    )
    let c1 = tt_real_of(r2c_e2e_ok("cos[1]"))
    assert_true(
      (c1 - @math.cos(1.0)).abs() <= 1.0e-15,
      msg="cos[1] 误差 " + (c1 - @math.cos(1.0)).abs().to_string(),
    )
    // 负角/象限：sin[-pi/2]、cos[2*pi]、tan[-pi/4]。
    assert_true(
      (tt_real_of(r2c_e2e_ok("sin[-pi/2]")) + 1.0).abs() <= 1.0e-15,
      msg="sin[-pi/2] 应≈-1",
    )
    assert_true(
      (tt_real_of(r2c_e2e_ok("cos[2*pi]")) - 1.0).abs() <= 1.0e-15,
      msg="cos[2*pi] 应≈1",
    )
    assert_true(
      (tt_real_of(r2c_e2e_ok("tan[-pi/4]")) + 1.0).abs() <= 2.0e-15,
      msg="tan[-pi/4] 应≈-1",
    )

    // 一阶误差传播：sin[1 ± 0.1] → σ=|cos 1|·0.1；cos[1 ± 0.1] → |sin 1|·0.1；
    // tan[0.3 ± 0.01] → sec²(0.3)·0.01。
    match r2c_e2e_ok("sin[1 +/- 0.1]") {
      VMeasure(m) => {
        assert_true(
          (m.center_canonical - @math.sin(1.0)).abs() <= 1.0e-15,
          msg="sin[1±0.1] 中心误差",
        )
        assert_true(
          (m.sigma_canonical - 0.1 * @math.cos(1.0).abs()).abs() <= 1.0e-15,
          msg="sin[1±0.1] σ 误差 " + m.sigma_canonical.to_string(),
        )
        assert_true(m.sources.length() == 1, msg="sin[1±0.1] 应保留 1 个误差源")
      }
      v => abort("sin[1 +/- 0.1] 应返回测量值，实际: " + value_debug(v))
    }
    match r2c_e2e_ok("cos[1 +/- 0.1]") {
      VMeasure(m) => {
        assert_true(
          (m.center_canonical - @math.cos(1.0)).abs() <= 1.0e-15,
          msg="cos[1±0.1] 中心误差",
        )
        assert_true(
          (m.sigma_canonical - 0.1 * @math.sin(1.0).abs()).abs() <= 1.0e-15,
          msg="cos[1±0.1] σ 误差 " + m.sigma_canonical.to_string(),
        )
      }
      v => abort("cos[1 +/- 0.1] 应返回测量值，实际: " + value_debug(v))
    }
    match r2c_e2e_ok("tan[0.3 +/- 0.01]") {
      VMeasure(m) => {
        let want = 0.01 / (@math.cos(0.3) * @math.cos(0.3))
        assert_true(
          (m.center_canonical - @math.tan(0.3)).abs() <= 1.0e-15,
          msg="tan[0.3±0.01] 中心误差",
        )
        assert_true(
          (m.sigma_canonical - want).abs() <= 2.0e-15,
          msg="tan[0.3±0.01] σ 误差 " + m.sigma_canonical.to_string(),
        )
      }
      v => abort("tan[0.3 +/- 0.01] 应返回测量值，实际: " + value_debug(v))
    }

    // 定义域/量纲错误：tan 极点、sin 有量纲、超范围大参数（归约保护触发
    // 非有限结果 → domain）。
    let e_tan = r2c_e2e_err("tan[pi/2]")
    assert_eq(e_tan.code, "domain")
    assert_true(e_tan.message.contains("tan"), msg="tan 极点消息: " + e_tan.message)
    let e_dim = r2c_e2e_err("sin[2 m]")
    assert_eq(e_dim.code, "dimension")
    let e_dim2 = r2c_e2e_err("cos[2 m]")
    assert_eq(e_dim2.code, "dimension")
    let e_big = r2c_e2e_err("sin[1e19]")
    assert_eq(e_big.code, "domain")

    // 常数折叠路径（幂指数里的 sin/cos/tan 走同一投影实现）：2^1 = 2。
    let p1 = tt_real_of(r2c_e2e_ok("2^sin[pi/2]"))
    let p2 = tt_real_of(r2c_e2e_ok("2^cos[0]"))
    let p3 = tt_real_of(r2c_e2e_ok("2^tan[pi/4]"))
    assert_true((p1 - 2.0).abs() <= 1.0e-12, msg="2^sin[pi/2] 应≈2")
    assert_true((p2 - 2.0).abs() <= 1.0e-12, msg="2^cos[0] 应≈2")
    assert_true((p3 - 2.0).abs() <= 1.0e-12, msg="2^tan[pi/4] 应≈2")

    // nsolve 走同一投影 cos：cos[x]==x 的根 0.7390851332151607。
    let root = tt_real_of(r2c_e2e_ok("nsolve[cos[x]==x,{x,0.7}]"))
    assert_true(
      (root - 0.7390851332151607).abs() <= 1.0e-9,
      msg="nsolve cos[x]==x 根 " + root.to_string(),
    )

    // scatter 曲线数据：cos/sin 投影实现与 @math 在 1e-15 内（acceptance 要求 1e-12）。
    let ch = td_chart_val(r2c_e2e_ok("scatter[cos[t],sin[t],t in {0,1,2,3}]"))
    assert_eq(ch.points.length(), 4)
    let px = td_real_of(Some(ch.points[1].x))
    let py = td_real_of(Some(ch.points[1].y))
    assert_true(
      (px - @math.cos(1.0)).abs() <= 1.0e-15,
      msg="scatter cos(1) 误差 " + (px - @math.cos(1.0)).abs().to_string(),
    )
    assert_true(
      (py - @math.sin(1.0)).abs() <= 1.0e-15,
      msg="scatter sin(1) 误差 " + (py - @math.sin(1.0)).abs().to_string(),
    )
  }
}
