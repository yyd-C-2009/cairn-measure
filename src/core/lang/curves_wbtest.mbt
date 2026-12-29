// R2.1 连续曲线:plot / curve / overlay / 自适应采样 / 参数域与单位 的测试(Agent A: core-figure)。
// 通过 run_cells / run_cells_ext 端到端驱动(不构造 Ctx 字面量);仅在直接验证
// 表格定义域列 DSUnselected 的域收集辅助时构造 R2Row。辅助函数统一以 fg_ 前缀命名。

// ======================= 测试辅助 =======================

///|
fn fg_srcs(items : Array[String]) -> Array[CellInput] {
  let out : Array[CellInput] = []
  for i, s in items {
    out.push({ id: "c" + (i + 1).to_string(), source: s })
  }
  out
}

///|
fn fg_run_srcs(items : Array[String]) -> RunOutcome {
  run_cells(fg_srcs(items))
}

///|
fn fg_run_opts(items : Array[String], options : RunOptions) -> RunOutcome {
  run_cells_ext(fg_srcs(items), options)
}

///|
fn fg_expect_ok(out : RunOutcome) -> Unit {
  if out.errors.length() > 0 {
    let d = out.errors[0]
    abort(
      "run 失败: " +
      d.code +
      " @" +
      d.cell +
      ":" +
      d.line.to_string() +
      ":" +
      d.col_start.to_string() +
      " " +
      d.message,
    )
  }
}

///|
fn fg_expect_err(out : RunOutcome) -> Diagnostic {
  if out.errors.length() == 0 {
    abort("期望 run 失败,实际成功")
  }
  out.errors[0]
}

///|
fn fg_chart_of(v : Value) -> ChartData {
  match v {
    VChart(c) => c
    _ => abort("期望 VChart,得到 " + value_kind(v))
  }
}

///|
fn fg_chart(out : RunOutcome, idx : Int) -> ChartData {
  fg_chart_of(out.results[idx].value)
}

///|
fn fg_d(v : Double?) -> Double {
  match v {
    Some(x) => x
    None => abort("期望 Some(Double),得到 None")
  }
}

///|
fn fg_close(a : Double, b : Double, eps : Double) -> Bool {
  d_abs(a - b) <= eps
}

///|
fn fg_opts(tol : Double, maxs : Int32) -> RunOptions {
  {
    labels: [],
    overlays: Map([]),
    curve_zoom: Map([]),
    sampling: { tolerance: tol, max_samples: maxs },
    datasets: [],
  }
}

///|
fn fg_opts_zoom(
  tol : Double,
  maxs : Int32,
  cell : String,
  lo : Double,
  hi : Double,
) -> RunOptions {
  let zm : Map[String, (Double, Double)] = Map([])
  zm[cell] = (lo, hi)
  {
    labels: [],
    overlays: Map([]),
    curve_zoom: zm,
    sampling: { tolerance: tol, max_samples: maxs },
    datasets: [],
  }
}

///|
fn fg_spec(
  id : String,
  name : String,
  expr : String,
  color : String,
  style : String,
  hidden : Bool,
) -> CurveSpec {
  { id, name, expr, color, style, hidden }
}

///|
fn fg_opts_overlay(
  tol : Double,
  maxs : Int32,
  cell : String,
  specs : Array[CurveSpec],
) -> RunOptions {
  let om : Map[String, Array[CurveSpec]] = Map([])
  om[cell] = specs
  {
    labels: [],
    overlays: om,
    curve_zoom: Map([]),
    sampling: { tolerance: tol, max_samples: maxs },
    datasets: [],
  }
}

///|
fn fg_curve_points(c : CurveData) -> Array[CurvePoint] {
  let out : Array[CurvePoint] = []
  for seg in c.segments {
    for p in seg.points {
      out.push(p)
    }
  }
  out
}

///|
fn fg_curve_count(c : CurveData) -> Int {
  let mut n = 0
  for seg in c.segments {
    n += seg.points.length()
  }
  n
}

///|
fn fg_no_bad_coords(c : CurveData) -> Bool {
  for seg in c.segments {
    for p in seg.points {
      if !d_finite(p.x) || !d_finite(p.y) {
        return false
      }
    }
  }
  true
}

///|
fn fg_curve_ok_shape(c : CurveData) -> Bool {
  if c.segments.length() == 0 {
    return false
  }
  for seg in c.segments {
    if seg.points.length() < 2 {
      return false
    }
  }
  fg_no_bad_coords(c)
}

///|
fn fg_xmin(c : CurveData) -> Double {
  let mut m = 1.0e300
  for seg in c.segments {
    for p in seg.points {
      if p.x < m {
        m = p.x
      }
    }
  }
  m
}

///|
fn fg_xmax(c : CurveData) -> Double {
  let mut m = -1.0e300
  for seg in c.segments {
    for p in seg.points {
      if p.x > m {
        m = p.x
      }
    }
  }
  m
}

///|
fn fg_ymin(c : CurveData) -> Double {
  let mut m = 1.0e300
  for seg in c.segments {
    for p in seg.points {
      if p.y < m {
        m = p.y
      }
    }
  }
  m
}

///|
fn fg_ymax(c : CurveData) -> Double {
  let mut m = -1.0e300
  for seg in c.segments {
    for p in seg.points {
      if p.y > m {
        m = p.y
      }
    }
  }
  m
}

///|
/// 曲线中 x 最接近 target 的点的 y;容差 1e-6 内找不到返回 None。
fn fg_y_near(c : CurveData, target : Double) -> Double? {
  let mut best : Double? = None
  let mut best_d = 1.0e300
  for seg in c.segments {
    for p in seg.points {
      let dd = d_abs(p.x - target)
      if dd < best_d {
        best_d = dd
        best = Some(p.y)
      }
    }
  }
  if best_d <= 0.000001 {
    best
  } else {
    None
  }
}

///|
fn fg_has_x(c : CurveData, target : Double) -> Bool {
  match fg_y_near(c, target) {
    Some(_) => true
    None => false
  }
}

///|
fn fg_count_between(c : CurveData, lo : Double, hi : Double) -> Int {
  let mut n = 0
  for seg in c.segments {
    for p in seg.points {
      if p.x > lo && p.x < hi {
        n += 1
      }
    }
  }
  n
}

///|
fn fg_has_break(c : CurveData, needle : String) -> Bool {
  for b in c.breaks {
    if b.contains(needle) {
      return true
    }
  }
  false
}

///|
fn fg_seg_span_zero(c : CurveData) -> Bool {
  for seg in c.segments {
    let mut has_neg = false
    let mut has_pos = false
    for p in seg.points {
      if p.x < 0.0 {
        has_neg = true
      }
      if p.x > 0.0 {
        has_pos = true
      }
      if p.x == 0.0 {
        has_neg = true
        has_pos = true
      }
    }
    if has_neg && has_pos {
      return true
    }
  }
  false
}

// ======================= 首次示例:scatter + curve =======================

///|
test "R2.1 首例: 4 个实测点 + 两条曲线覆盖 [0,4], t=3 存在" {
  let srcs : Array[String] = [
    "y = {0,1.1,3.9,_,16.2}",
    "it = t in 0..4",
    "label[\"obs\",table[\n  t in 0..4\n  y[t+1]\n]]",
    "label[\"fit\",scatter[t,y[t+1],it]]",
    "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
  ]
  let out = fg_run_opts(srcs, fg_opts(0.0001, 4096))
  fg_expect_ok(out)
  assert_eq(out.results.length(), 5)
  // 目标散点图:4 点,can_curve=true, domain 0..4。
  let fit = fg_chart(out, 3)
  assert_eq(fit.chart_kind, "scatter")
  assert_eq(fit.mode, "formula")
  assert_eq(fit.points.length(), 4)
  assert_eq(fit.skipped_count, 1)
  assert_true(fit.can_curve)
  assert_eq(fit.curve_reason, "")
  assert_eq(fit.x_param, "t")
  assert_eq(fit.domain_lo, Some(0.0))
  assert_eq(fit.domain_hi, Some(4.0))
  assert_eq(fit.domain_unit, "")
  assert_eq(fit.domain_text, "t in 0..4")
  assert_eq(fit.curves.length(), 0)
  assert_eq(fit.auto_x_min, None)
  assert_eq(fit.auto_y_max, None)
  // 派生曲线图。
  let ch = fg_chart(out, 4)
  assert_eq(ch.chart_kind, "curve")
  assert_eq(ch.mode, "formula")
  assert_true(ch.can_curve)
  assert_eq(ch.curve_reason, "")
  assert_eq(ch.points.length(), 4)
  assert_eq(ch.skipped_count, 1)
  assert_eq(ch.x_param, "t")
  assert_eq(ch.domain_lo, Some(0.0))
  assert_eq(ch.domain_hi, Some(4.0))
  assert_eq(ch.domain_unit, "")
  assert_eq(ch.domain_text, "t in 0..4")
  assert_eq(ch.x_unit, "")
  assert_eq(ch.y_unit, "")
  assert_eq(ch.x_min, Some(0.0))
  assert_eq(ch.x_max, Some(4.0))
  // 只含本次 curve[...] 的两条曲线;不复制目标 curves。
  assert_eq(ch.curves.length(), 2)
  let c0 = ch.curves[0]
  let c1 = ch.curves[1]
  assert_eq(c0.id, "c5:curve:0")
  assert_eq(c1.id, "c5:curve:1")
  assert_eq(c0.name, "t ^ 2")
  assert_eq(c1.name, "1.01 * t ^ 2")
  assert_eq(c0.expr, "t ^ 2")
  assert_eq(c1.expr, "1.01 * t ^ 2")
  assert_eq(c0.legend, "t ^ 2")
  assert_eq(c1.legend, "1.01 * t ^ 2")
  assert_eq(c0.color, "#1f6feb")
  assert_eq(c1.color, "#d97706")
  assert_eq(c0.style, "solid")
  assert_eq(c1.style, "solid")
  assert_false(c0.hidden)
  assert_false(c1.hidden)
  assert_eq(c0.state, "ok")
  assert_eq(c1.state, "ok")
  assert_eq(c0.param, "t")
  assert_eq(c1.param, "t")
  assert_eq(c0.domain_lo, Some(0.0))
  assert_eq(c0.domain_hi, Some(4.0))
  assert_eq(c0.domain_unit, "")
  assert_eq(c0.unit, "")
  assert_true(fg_curve_ok_shape(c0))
  assert_true(fg_curve_ok_shape(c1))
  assert_eq(c0.sample_count, fg_curve_count(c0).to_int())
  assert_eq(c1.sample_count, fg_curve_count(c1).to_int())
  assert_true(c0.sample_count > 4)
  assert_true(c1.sample_count > 4)
  // 覆盖完整 [0,4] 端点,且 t=3 无实测点但两条函数都存在。
  assert_true(fg_close(fg_xmin(c0), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(c0), 4.0, 0.000000001))
  assert_true(fg_close(fg_xmin(c1), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(c1), 4.0, 0.000000001))
  assert_true(fg_has_x(c0, 3.0))
  assert_true(fg_has_x(c1, 3.0))
  assert_true(fg_close(fg_d(fg_y_near(c0, 3.0)), 9.0, 0.00001))
  assert_true(fg_close(fg_d(fg_y_near(c1, 3.0)), 9.09, 0.00001))
  // 自动范围按完整域: x=0..4; y = 散点(含 16.2) ∪ 曲线(0..16.16) → 0..16.2。
  assert_eq(ch.auto_x_min, Some(0.0))
  assert_eq(ch.auto_x_max, Some(4.0))
  assert_true(fg_close(fg_d(ch.auto_y_min), 0.0, 0.0001))
  assert_true(fg_close(fg_d(ch.auto_y_max), 16.2, 0.001))
  assert_eq(ch.sampled_window_lo, None)
  assert_eq(ch.sampled_window_hi, None)
  // 同一次 run 中 label 目标图未被 curve 修改。
  assert_eq(fit.curves.length(), 0)
}

// ======================= plot 与自适应采样 =======================

///|
test "R2.1 plot: sin/cos 在 {0,0.3,1.4,3.14} 之外新增内部采样点" {
  let out = fg_run_srcs(["plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]"])
  fg_expect_ok(out)
  let ch = fg_chart(out, 0)
  assert_eq(ch.chart_kind, "plot")
  assert_eq(ch.mode, "plot")
  assert_true(ch.can_curve)
  assert_eq(ch.curve_reason, "")
  assert_eq(ch.x_param, "t")
  assert_eq(ch.points.length(), 0)
  assert_eq(ch.skipped_count, 0)
  assert_eq(ch.x_unit, "")
  assert_eq(ch.y_unit, "")
  assert_eq(ch.domain_lo, Some(0.0))
  assert_eq(ch.domain_hi, Some(3.14))
  assert_eq(ch.domain_unit, "")
  assert_eq(ch.domain_text, "t in 0..3.14")
  assert_eq(ch.curves.length(), 2)
  let c0 = ch.curves[0]
  let c1 = ch.curves[1]
  assert_eq(c0.id, "c1:plot:0")
  assert_eq(c1.id, "c1:plot:1")
  assert_eq(c0.name, "sin[t]")
  assert_eq(c1.name, "cos[t]")
  assert_eq(c0.expr, "sin[t]")
  assert_eq(c1.expr, "cos[t]")
  assert_eq(c0.legend, "sin[t]")
  assert_eq(c1.legend, "cos[t]")
  assert_eq(c0.color, "#1f6feb")
  assert_eq(c1.color, "#d97706")
  assert_eq(c0.state, "ok")
  assert_eq(c1.state, "ok")
  assert_eq(c0.param, "t")
  assert_eq(c0.domain_lo, Some(0.0))
  assert_eq(c0.domain_hi, Some(3.14))
  assert_true(fg_curve_ok_shape(c0))
  assert_true(fg_curve_ok_shape(c1))
  // 默认容差 1e-9 + 上限 4096:预算被用满并记录 warning;绝不超过上限。
  assert_true(c0.sample_count <= 4096)
  assert_true(c1.sample_count <= 4096)
  assert_eq(c0.sample_count, fg_curve_count(c0).to_int())
  assert_eq(c1.sample_count, fg_curve_count(c1).to_int())
  assert_true(fg_has_break(c0, "达到采样上限"))
  assert_true(c0.reason.contains("达到采样上限"))
  // 关键:0.3 与 1.4 之间有远超离散选集的内部采样点(至少 3 个)。
  assert_true(fg_count_between(c0, 0.3, 1.4) >= 3)
  assert_true(fg_count_between(c1, 0.3, 1.4) >= 3)
  // 端点覆盖完整域,所有坐标有限。
  assert_true(fg_close(fg_xmin(c0), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(c0), 3.14, 0.000000001))
  assert_true(fg_close(fg_xmin(c1), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(c1), 3.14, 0.000000001))
  // 数值近似: sin 在约 pi/2 处接近 1;cos 在 0 处为 1。
  assert_true(fg_close(fg_d(fg_y_near(c1, 0.0)), 1.0, 0.000001))
  let mut smax = -1.0e300
  for p in fg_curve_points(c0) {
    if p.y > smax {
      smax = p.y
    }
  }
  assert_true(smax > 0.999 && smax <= 1.0000001)
  // 自动范围完整域: x 0..3.14; y 并集约 [-1,1]。
  assert_eq(ch.auto_x_min, Some(0.0))
  assert_eq(ch.auto_x_max, Some(3.14))
  assert_true(fg_close(fg_d(ch.auto_y_min), -1.0, 0.01))
  assert_true(fg_close(fg_d(ch.auto_y_max), 1.0, 0.01))
  assert_eq(ch.sampled_window_lo, None)
  assert_eq(ch.sampled_window_hi, None)
}

///|
test "R2.1 采样: 容差/上限可配置,且结果确定" {
  // 大容差 → 点少;小容差 → 点多。
  let a = fg_run_opts(["plot[t^2,t in 0..4]"], fg_opts(0.01, 4096))
  let b = fg_run_opts(["plot[t^2,t in 0..4]"], fg_opts(0.000001, 4096))
  fg_expect_ok(a)
  fg_expect_ok(b)
  let ca = fg_chart(a, 0).curves[0]
  let cb = fg_chart(b, 0).curves[0]
  assert_eq(ca.state, "ok")
  assert_eq(cb.state, "ok")
  assert_true(ca.sample_count < cb.sample_count)
  assert_true(ca.sample_count <= 4096)
  assert_true(cb.sample_count <= 4096)
  // 小容差下 t^2 的线性插值误差受控(取端点 [0,4],中点为 2: 插值 ~8 vs 真值 4;
  // 细化后相邻点中点误差应在设定容差附近)。直接检查曲线的 x=2 精度合理。
  let y2 = fg_d(fg_y_near(cb, 2.0))
  assert_true(fg_close(y2, 4.0, 0.001))
  // max_samples 上限: 64 点以内,且记录 warning;端点仍在。
  let small = fg_run_opts(["plot[t^2,t in 0..4]"], fg_opts(0.000000001, 64))
  fg_expect_ok(small)
  let cs = fg_chart(small, 0).curves[0]
  assert_true(cs.sample_count <= 64)
  assert_eq(cs.sample_count, fg_curve_count(cs).to_int())
  assert_true(fg_has_break(cs, "达到采样上限 64"))
  assert_true(fg_close(fg_xmin(cs), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(cs), 4.0, 0.000000001))
  // 确定性: 同输入/域/容差 → 相同点、相同 breaks、相同计数。
  let d1 = fg_run_opts(["plot[{sin[t],cos[t]},t in 0..6]"], fg_opts(0.001, 4096))
  let d2 = fg_run_opts(["plot[{sin[t],cos[t]},t in 0..6]"], fg_opts(0.001, 4096))
  fg_expect_ok(d1)
  fg_expect_ok(d2)
  let ch1 = fg_chart(d1, 0)
  let ch2 = fg_chart(d2, 0)
  assert_eq(ch1.curves.length(), 2)
  for ci in 0..<2 {
    let p1 = fg_curve_points(ch1.curves[ci])
    let p2 = fg_curve_points(ch2.curves[ci])
    assert_eq(p1.length(), p2.length())
    assert_eq(ch1.curves[ci].breaks, ch2.curves[ci].breaks)
    for i in 0..<p1.length() {
      assert_eq(p1[i].x, p2[i].x)
      assert_eq(p1[i].y, p2[i].y)
    }
  }
  assert_eq(ch1.auto_y_min, ch2.auto_y_min)
  assert_eq(ch1.auto_y_max, ch2.auto_y_max)
  // 同一容差下再次运行结果逐点一致。
  let e1 = fg_run_opts(["plot[t^3 - 2*t, t in -2..3]"], fg_opts(0.0001, 512))
  let e2 = fg_run_opts(["plot[t^3 - 2*t, t in -2..3]"], fg_opts(0.0001, 512))
  fg_expect_ok(e1)
  fg_expect_ok(e2)
  let p1 = fg_curve_points(fg_chart(e1, 0).curves[0])
  let p2 = fg_curve_points(fg_chart(e2, 0).curves[0])
  assert_eq(p1.length(), p2.length())
  for i in 0..<p1.length() {
    assert_eq(p1[i].x, p2[i].x)
    assert_eq(p1[i].y, p2[i].y)
  }
}

// ======================= 1/t 跨零断线 =======================

///|
test "R2.1 1/t 跨零: 至少两段、无段跨 0、自动 y 范围可读、有断线原因" {
  let out = fg_run_opts(["plot[1/t,t in -1..1]"], fg_opts(0.0001, 4096))
  fg_expect_ok(out)
  let ch = fg_chart(out, 0)
  assert_eq(ch.curves.length(), 1)
  let c = ch.curves[0]
  assert_eq(c.state, "ok")
  assert_true(c.segments.length() >= 2)
  assert_false(fg_seg_span_zero(c))
  // 不输出 NaN/Inf,不输出 x=0 的坐标。
  assert_true(fg_no_bad_coords(c))
  for p in fg_curve_points(c) {
    assert_true(p.x != 0.0)
  }
  // 应有负半轴段与正半轴段。
  let mut has_neg = false
  let mut has_pos = false
  for p in fg_curve_points(c) {
    if p.x < 0.0 {
      has_neg = true
    }
    if p.x > 0.0 {
      has_pos = true
    }
  }
  assert_true(has_neg)
  assert_true(has_pos)
  // 断线原因:包含 t≈0 与断线;reason 也给出提示。
  assert_true(fg_has_break(c, "断线"))
  assert_true(fg_has_break(c, "t≈0"))
  assert_true(c.reason.contains("断线"))
  // 每段 ≥2 点;sample_count 与输出点数一致。
  for seg in c.segments {
    assert_true(seg.points.length() >= 2)
  }
  assert_eq(c.sample_count, fg_curve_count(c).to_int())
  // 自动 y 范围可读:不被 1/t 逼近 0 的极端值毁掉(约 ±16 量级,远小于 1e6)。
  assert_true(fg_d(ch.auto_y_min) < -5.0)
  assert_true(fg_d(ch.auto_y_max) > 5.0)
  assert_true(fg_d(ch.auto_y_min) > -100.0)
  assert_true(fg_d(ch.auto_y_max) < 100.0)
  // 自动 x 仍为完整域。
  assert_eq(ch.auto_x_min, Some(-1.0))
  assert_eq(ch.auto_x_max, Some(1.0))
  assert_eq(ch.domain_lo, Some(-1.0))
  assert_eq(ch.domain_hi, Some(1.0))
  // 断线处确实位于 0 附近: 最大负 x 与最小正 x 相距很小。
  let mut max_neg = -1.0e300
  let mut min_pos = 1.0e300
  for p in fg_curve_points(c) {
    if p.x < 0.0 && p.x > max_neg {
      max_neg = p.x
    }
    if p.x > 0.0 && p.x < min_pos {
      min_pos = p.x
    }
  }
  assert_true(max_neg > -0.2)
  assert_true(min_pos < 0.2)
}

// ======================= 横轴绑定身份 =======================

///|
test "R2.1 横轴绑定: 仅括号包裹的直接参数允许 curve" {
  // 允许: strip_group(xexpr) 是 EVar(迭代变量)。
  let ok = fg_run_opts(
    [
      "it = t in 0..4",
      "label[\"fit\",scatter[(t),t^2,it]]",
      "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
    ],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(ok)
  let fit = fg_chart(ok, 1)
  assert_true(fit.can_curve)
  assert_eq(fit.curve_reason, "")
  let ch = fg_chart(ok, 2)
  assert_eq(ch.chart_kind, "curve")
  assert_true(ch.can_curve)
  assert_eq(ch.curves.length(), 2)
  assert_eq(ch.curves[0].state, "ok")
  // 直接写 t 也允许。
  let ok2 = fg_run_opts(
    ["it = t in 0..4", "label[\"fit\",scatter[t,t^2,it]]", "curve[ref[\"fit\"],{t}]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(ok2)
  assert_true(fg_chart(ok2, 1).can_curve)
  assert_eq(fg_chart(ok2, 2).curves.length(), 1)
  // 拒绝: t^2 / x[t] / 2*t / t+0 / cos[t]。
  let cases : Array[(String, String, String)] = [
    ("t^2", "t ^ 2", "t^2"),
    ("xs[t+1]", "xs[t + 1]", "xs[t]"),
    ("2*t", "2 * t", "2 * t"),
    ("t+0", "t + 0", "t + 0"),
    ("cos[t]", "cos[t]", "cos[t]"),
  ]
  for item in cases {
    let (xexpr, label, _desc) = item
    let base : Array[String] = [
      "it = t in 0..4",
      "xs = {1,2,3,4,5}",
      "label[\"s\",scatter[" + xexpr + ",t,it]]",
    ]
    let r = fg_run_opts(base, fg_opts(0.0001, 4096))
    fg_expect_ok(r)
    let s = fg_chart(r, 2)
    assert_eq(s.chart_kind, "scatter")
    assert_false(s.can_curve)
    assert_true(s.curve_reason != "")
    assert_true(s.curve_reason.contains("t"))
    assert_true(s.curve_reason.contains(label) || label == "cos[t]")
    assert_eq(s.x_param, "t")
    assert_eq(s.domain_lo, Some(0.0))
    assert_eq(s.domain_hi, Some(4.0))
    assert_eq(s.domain_text, "t in 0..4")
    assert_eq(s.curves.length(), 0)
    // 文本入口 curve 必须拒绝,给 params 诊断,且错误位置在 curve 调用处。
    let with_curve = base.copy()
    with_curve.push("curve[ref[\"s\"],{t}]")
    let rc = fg_run_opts(with_curve, fg_opts(0.0001, 4096))
    let d = fg_expect_err(rc)
    assert_eq(d.code, "params")
    assert_eq(d.cell, "c4")
    assert_true(d.message.contains("不能叠加连续曲线"))
    // 一般参数散点仍可画: 有 5 个点。
    assert_eq(s.points.length(), 5)
  }
  // 手动点集: can_curve=false, 原因固定; curve 文本入口同样拒绝。
  let man = fg_run_opts(["label[\"m\",scatter[{{1,2},{2,4}}]]"], fg_opts(0.0001, 4096))
  fg_expect_ok(man)
  let m = fg_chart(man, 0)
  assert_eq(m.chart_kind, "scatter")
  assert_eq(m.mode, "manual")
  assert_false(m.can_curve)
  assert_eq(m.curve_reason, "手动点集没有参数域,不能叠加连续函数")
  assert_eq(m.x_param, "")
  assert_eq(m.points.length(), 2)
  let man2 = fg_run_opts(
    ["label[\"m\",scatter[{{1,2},{2,4}}]]", "curve[ref[\"m\"],{t}]"],
    fg_opts(0.0001, 4096),
  )
  let md = fg_expect_err(man2)
  assert_eq(md.code, "params")
  assert_eq(md.cell, "c2")
  assert_true(md.message.contains("手动点集没有参数域"))
}

// ======================= 参数域实际边界 =======================

///|
test "R2.1 参数域: 乱序/重复/倒序/筛选/选集变化 按实际值 min/max" {
  // 乱序 + 重复: {3,1,4,1} → [1,4];4 个点。
  let u = fg_run_opts(
    ["label[\"a\",scatter[t,t^2,t in {3,1,4,1}]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(u)
  let a = fg_chart(u, 0)
  assert_true(a.can_curve)
  assert_eq(a.points.length(), 4)
  assert_eq(a.domain_lo, Some(1.0))
  assert_eq(a.domain_hi, Some(4.0))
  assert_eq(a.domain_text, "t in 1..4")
  assert_eq(a.x_param, "t")
  // 倒序范围(负步长): 4..0..-1 → [0,4],5 个点。
  let rev = fg_run_opts(
    ["label[\"a\",scatter[t,t^2,t in 4..0..-1]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(rev)
  let rv = fg_chart(rev, 0)
  assert_true(rv.can_curve)
  assert_eq(rv.points.length(), 5)
  assert_eq(rv.domain_lo, Some(0.0))
  assert_eq(rv.domain_hi, Some(4.0))
  assert_eq(rv.domain_text, "t in 0..4")
  // 筛选结果按筛选后的实际值取界: i > 1 → {2,3,4} → [2,4]。
  let flt = fg_run_opts(
    ["label[\"a\",scatter[t,t^2,t in (0..4)[i -> i > 1]]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(flt)
  let fc = fg_chart(flt, 0)
  assert_true(fc.can_curve)
  assert_eq(fc.points.length(), 3)
  assert_eq(fc.domain_lo, Some(2.0))
  assert_eq(fc.domain_hi, Some(4.0))
  assert_eq(fc.domain_text, "t in 2..4")
  // 选集变化: 同一结构换 it,边界刷新。
  let s1 = fg_run_opts(
    ["it = t in {0,2,4}", "label[\"fit\",scatter[t,t^2,it]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(s1)
  assert_eq(fg_chart(s1, 1).domain_lo, Some(0.0))
  assert_eq(fg_chart(s1, 1).domain_hi, Some(4.0))
  let s2 = fg_run_opts(
    ["it = t in {1,3}", "label[\"fit\",scatter[t,t^2,it]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(s2)
  assert_eq(fg_chart(s2, 1).domain_lo, Some(1.0))
  assert_eq(fg_chart(s2, 1).domain_hi, Some(3.0))
  assert_eq(fg_chart(s2, 1).domain_text, "t in 1..3")
  // 单点域: scatter 本身有效(1 点), domain 两端相同; curve 报 domain。
  let single = fg_run_opts(
    ["it = t in {2}", "label[\"fit\",scatter[t,t^2,it]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(single)
  let sg = fg_chart(single, 1)
  assert_true(sg.can_curve)
  assert_eq(sg.points.length(), 1)
  assert_eq(sg.domain_lo, Some(2.0))
  assert_eq(sg.domain_hi, Some(2.0))
  assert_eq(sg.domain_text, "t in 2..2")
  let sgc = fg_run_opts(
    [
      "it = t in {2}",
      "label[\"fit\",scatter[t,t^2,it]]",
      "curve[ref[\"fit\"],{t^2}]",
    ],
    fg_opts(0.0001, 4096),
  );
  let sgd = fg_expect_err(sgc)
  assert_eq(sgd.code, "domain")
  assert_true(sgd.message.contains("单点"))
  // 空域: 范围方向为空 → domain 为空; scatter 可返回空图, curve/plot 报 domain。
  let empty = fg_run_opts(
    ["it = t in 4..0", "label[\"fit\",scatter[t,t^2,it]]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(empty)
  let em = fg_chart(empty, 1)
  assert_true(em.can_curve)
  assert_eq(em.points.length(), 0)
  assert_eq(em.domain_lo, None)
  assert_eq(em.domain_hi, None)
  assert_eq(em.domain_text, "")
  let emc = fg_run_opts(
    [
      "it = t in 4..0",
      "label[\"fit\",scatter[t,t^2,it]]",
      "curve[ref[\"fit\"],{t^2}]",
    ],
    fg_opts(0.0001, 4096),
  );
  let emd = fg_expect_err(emc)
  assert_eq(emd.code, "domain")
  assert_true(emd.message.contains("参数域为空"))
  let empl = fg_run_opts(["plot[t, t in 4..0]"], fg_opts(0.0001, 4096))
  let pld = fg_expect_err(empl)
  assert_eq(pld.code, "domain")
  assert_true(pld.message.contains("参数域为空"))
  // plot 单点域报 domain。
  let pls = fg_run_opts(["plot[t, t in {2}]"], fg_opts(0.0001, 4096))
  let psd = fg_expect_err(pls)
  assert_eq(psd.code, "domain")
  assert_true(psd.message.contains("单点"))
}

///|
test "R2.1 表格源: 纵轴缺测行不缩小 domain; 定义域列 DSUnselected 行排除" {
  // 表格数据源 scatter: 域列全部有效 → domain [0,4]; t=3 纵轴缺测被跳点但域仍含 4。
  let srcs : Array[String] = [
    "y = {0,1.1,3.9,_,16.2}",
    "obs = table[\n  t in 0..4\n  y[t+1]\n]",
    "label[\"fit\",scatter[t,y[t+1],t in obs]]",
    "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
  ]
  let out = fg_run_opts(srcs, fg_opts(0.0001, 4096))
  fg_expect_ok(out)
  let fit = fg_chart(out, 2)
  assert_true(fit.can_curve)
  assert_eq(fit.points.length(), 4)
  assert_eq(fit.skipped_count, 1)
  assert_eq(fit.domain_lo, Some(0.0))
  assert_eq(fit.domain_hi, Some(4.0))
  assert_eq(fit.domain_text, "t in 0..4")
  let ch = fg_chart(out, 3)
  assert_eq(ch.curves.length(), 2)
  assert_eq(ch.domain_lo, Some(0.0))
  assert_eq(ch.domain_hi, Some(4.0))
  assert_true(fg_has_x(ch.curves[0], 3.0))
  assert_true(fg_has_x(ch.curves[1], 3.0))
  // 直接验证辅助: 定义域列 DSUnselected 的行不计入域(其余行含缺测 y 都算)。
  let cells : Array[TableCell] = [
    { state: DSValid, value: Some(VInt(0L)), reason: "" },
    { state: DSUnselected, value: Some(VInt(2L)), reason: "未满足约束: t < 4" },
    { state: DSValid, value: Some(VInt(4L)), reason: "" },
  ]
  let dcol : TableColumn = {
    key: "t",
    name: "t",
    source: "t",
    constraint: "",
    unit: "",
    hidden: false,
    cells,
    title: "",
    format: "auto",
    align: "auto",
  }
  let tbl : TableData = {
    domain_name: "t",
    columns: [dcol],
    row_keys: ["0", "2", "4"],
    source: "",
    title: "",
  }
  let rows : Array[R2Row] = [
    { key: "0", value: VInt(0L), position: 0, row_index: 0, table: Some(tbl) },
    { key: "2", value: VInt(2L), position: 1, row_index: 1, table: Some(tbl) },
    { key: "4", value: VInt(4L), position: 2, row_index: 2, table: Some(tbl) },
  ]
  let dom = fg_domain_from_rows(rows, "t")
  assert_eq(dom.state, "ok")
  assert_eq(dom.lo, Some(0.0))
  assert_eq(dom.hi, Some(4.0))
  assert_eq(dom.unit, "")
}

// ======================= 单位 =======================

///|
test "R2.1 单位: 参数/纵轴换算、同量纲换算、量纲不合报 dimension" {
  // 参数带单位: t in {1 m, 2 m}; t^2 → m^2。
  let u = fg_run_opts(["plot[t^2,t in {1 m, 2 m}]"], fg_opts(0.001, 4096))
  fg_expect_ok(u)
  let ch = fg_chart(u, 0)
  assert_eq(ch.domain_lo, Some(1.0))
  assert_eq(ch.domain_hi, Some(2.0))
  assert_eq(ch.domain_unit, "m")
  assert_eq(ch.domain_text, "t in 1..2 m")
  assert_eq(ch.x_unit, "m")
  assert_eq(ch.y_unit, "m^2")
  assert_eq(ch.curves.length(), 1)
  let c = ch.curves[0]
  assert_eq(c.state, "ok")
  assert_eq(c.unit, "m^2")
  assert_eq(c.domain_unit, "m")
  assert_eq(c.param, "t")
  assert_true(fg_curve_ok_shape(c))
  assert_true(fg_close(fg_xmin(c), 1.0, 0.000000001))
  assert_true(fg_close(fg_xmax(c), 2.0, 0.000000001))
  assert_true(fg_close(fg_d(fg_y_near(c, 1.0)), 1.0, 0.00001))
  assert_true(fg_close(fg_d(fg_y_near(c, 2.0)), 4.0, 0.00001))
  assert_true(fg_close(fg_d(ch.auto_y_min), 1.0, 0.0001))
  assert_true(fg_close(fg_d(ch.auto_y_max), 4.0, 0.001))
  // 同量纲不同单位: 第一条曲线定 y_unit="m",第二条 cm 自动换算到 m。
  let conv = fg_run_opts(
    ["plot[{t * 1 m, t * 100 cm}, t in 0..2]"],
    fg_opts(0.001, 4096),
  )
  fg_expect_ok(conv)
  let cv = fg_chart(conv, 0)
  assert_eq(cv.y_unit, "m")
  assert_eq(cv.curves.length(), 2)
  assert_eq(cv.curves[0].state, "ok")
  assert_eq(cv.curves[1].state, "ok")
  assert_eq(cv.curves[0].unit, "m")
  assert_eq(cv.curves[1].unit, "m")
  // 第二条: 100 cm * t → 规范 1 m * t; x=2 时 y=2 m。
  assert_true(fg_close(fg_d(fg_y_near(cv.curves[1], 2.0)), 2.0, 0.00001))
  assert_true(fg_close(fg_d(fg_y_near(cv.curves[1], 1.0)), 1.0, 0.00001))
  assert_true(fg_close(fg_d(cv.auto_y_max), 2.0, 0.001))
  // 量纲不合: 无量纲曲线与 m 曲线同图 → dimension 诊断。
  let bad = fg_run_opts(
    ["plot[{t, t * 1 m}, t in 0..2]"],
    fg_opts(0.001, 4096),
  );
  let bd = fg_expect_err(bad)
  assert_eq(bd.code, "dimension")
  assert_true(bd.message.contains("量纲"))
  assert_true(bd.message.contains("不一致"))
  // 散点带单位 + curve 无量纲 → dimension;curve 用 cm 自动换算到 m。
  let badc = fg_run_opts(
    [
      "it = t in 0..2",
      "label[\"s\",scatter[t,t * 1 m,it]]",
      "curve[ref[\"s\"],{t}]",
    ],
    fg_opts(0.001, 4096),
  );
  let bcd = fg_expect_err(badc)
  assert_eq(bcd.code, "dimension")
  assert_eq(bcd.cell, "c3")
  assert_true(bcd.message.contains("量纲"))
  let goodc = fg_run_opts(
    [
      "it = t in 0..2",
      "label[\"s\",scatter[t,t * 1 m,it]]",
      "curve[ref[\"s\"],{t * 100 cm}]",
    ],
    fg_opts(0.001, 4096),
  )
  fg_expect_ok(goodc)
  let sfit = fg_chart(goodc, 1)
  assert_eq(sfit.y_unit, "m")
  assert_eq(sfit.x_unit, "")
  let gc = fg_chart(goodc, 2)
  assert_eq(gc.chart_kind, "curve")
  assert_eq(gc.y_unit, "m")
  assert_eq(gc.x_unit, "")
  assert_true(gc.can_curve)
  assert_eq(gc.curves.length(), 1)
  let gcc = gc.curves[0]
  assert_eq(gcc.state, "ok")
  assert_eq(gcc.unit, "m")
  assert_true(fg_close(fg_d(fg_y_near(gcc, 2.0)), 2.0, 0.00001))
  assert_true(fg_close(fg_d(fg_y_near(gcc, 1.0)), 1.0, 0.00001))
  assert_true(fg_close(fg_d(gc.auto_y_max), 2.0, 0.001))
  // 目标散点全缺测(空点): y_unit 空 → 由首条有效曲线定轴并写回。
  let writeback = fg_run_opts(
    [
      "y = {_,_,_}",
      "it = t in 0..2",
      "label[\"s\",scatter[t,y[t+1],it]]",
      "curve[ref[\"s\"],{t * 1 m}]",
    ],
    fg_opts(0.001, 4096),
  )
  fg_expect_ok(writeback)
  let wb0 = fg_chart(writeback, 2)
  assert_eq(wb0.points.length(), 0)
  assert_eq(wb0.y_unit, "")
  let wb = fg_chart(writeback, 3)
  assert_eq(wb.chart_kind, "curve")
  assert_eq(wb.y_unit, "m")
  assert_eq(wb.curves.length(), 1)
  assert_eq(wb.curves[0].state, "ok")
  assert_eq(wb.curves[0].unit, "m")
  assert_true(fg_close(fg_d(wb.auto_y_min), 0.0, 0.0001))
  assert_true(fg_close(fg_d(wb.auto_y_max), 2.0, 0.001))
  assert_eq(wb.auto_x_min, Some(0.0))
  assert_eq(wb.auto_x_max, Some(2.0))
}

// ======================= UI overlay =======================

///|
test "R2.1 overlay: 按 id 合并; 有效/无效/隐藏层与 auto 范围" {
  let specs : Array[CurveSpec] = [
    fg_spec("u_1", "拟合", "t^2", "", "dashed", false),
    fg_spec("u_2", "坏层", "t +", "", "dotted", false),
    fg_spec("u_3", "量纲层", "t * 1 m", "", "solid", false),
    fg_spec("u_4", "隐藏层", "100*t", "#123456", "dotted", true),
  ]
  let out = fg_run_opts(
    ["plot[{sin[t],cos[t]}, t in {0,0.3,1.4,3.14}]"],
    fg_opts_overlay(0.001, 4096, "c1", specs),
  )
  fg_expect_ok(out)
  let ch = fg_chart(out, 0)
  assert_eq(ch.curves.length(), 6)
  let u1 = ch.curves[2]
  let u2 = ch.curves[3]
  let u3 = ch.curves[4]
  let u4 = ch.curves[5]
  assert_eq(u1.id, "u_1")
  assert_eq(u1.name, "拟合")
  assert_eq(u1.expr, "t^2")
  assert_eq(u1.legend, "拟合")
  assert_eq(u1.state, "ok")
  assert_eq(u1.reason, "")
  assert_eq(u1.color, "#059669")
  assert_eq(u1.style, "dashed")
  assert_false(u1.hidden)
  assert_eq(u1.unit, "")
  assert_true(fg_curve_ok_shape(u1))
  assert_eq(u1.sample_count, fg_curve_count(u1).to_int())
  assert_eq(u1.param, "t")
  assert_eq(u1.domain_lo, Some(0.0))
  assert_eq(u1.domain_hi, Some(3.14))
  // 语法错误 → invalid,保留元数据,不抛错。
  assert_eq(u2.id, "u_2")
  assert_eq(u2.name, "坏层")
  assert_eq(u2.expr, "t +")
  assert_eq(u2.state, "invalid")
  assert_true(u2.reason.contains("语法"))
  assert_eq(u2.style, "dotted")
  assert_eq(u2.color, "#7c3aed")
  assert_eq(u2.segments.length(), 0)
  assert_eq(u2.sample_count, 0)
  assert_false(u2.hidden)
  // 量纲不合 → invalid。
  assert_eq(u3.id, "u_3")
  assert_eq(u3.state, "invalid")
  assert_true(u3.reason.contains("量纲"))
  assert_eq(u3.segments.length(), 0)
  // 隐藏层仍被采样(可再显示),但不进入 auto_y。
  assert_eq(u4.id, "u_4")
  assert_eq(u4.state, "ok")
  assert_true(u4.hidden)
  assert_eq(u4.color, "#123456")
  assert_eq(u4.style, "dotted")
  assert_eq(u4.legend, "隐藏层")
  assert_true(u4.sample_count > 0)
  assert_true(fg_curve_count(u4) > 0)
  // auto_x/y 按完整域 + 可见层: 隐藏的 100*t 不得把 auto_y_max 拉到 300+。
  assert_eq(ch.auto_x_min, Some(0.0))
  assert_eq(ch.auto_x_max, Some(3.14))
  assert_true(fg_close(fg_d(ch.auto_y_min), -1.0, 0.01))
  // t^2 在 3.14 → 9.8596;加 sin/cos 不改变上限。
  assert_true(fg_d(ch.auto_y_max) > 9.8)
  assert_true(fg_d(ch.auto_y_max) < 10.0)
  assert_eq(ch.sampled_window_lo, None)
  // 核心曲线元数据不受 overlay 影响。
  assert_eq(ch.curves[0].id, "c1:plot:0")
  assert_eq(ch.curves[1].id, "c1:plot:1")
  // 同一 id 再次 overlay: 覆盖不追加;auto_y 取最后一次有效结果。
  let specs2 : Array[CurveSpec] = [
    fg_spec("u_1", "第一版", "t^2", "", "dashed", false),
    fg_spec("u_1", "第二版", "2*t", "", "solid", false),
  ]
  let m = fg_run_opts(
    ["plot[t, t in 0..2]"],
    fg_opts_overlay(0.001, 4096, "c1", specs2),
  )
  fg_expect_ok(m)
  let mc = fg_chart(m, 0)
  assert_eq(mc.curves.length(), 2)
  assert_eq(mc.curves[1].id, "u_1")
  assert_eq(mc.curves[1].name, "第二版")
  assert_eq(mc.curves[1].expr, "2*t")
  assert_eq(mc.curves[1].color, "#d97706")
  assert_true(fg_close(fg_d(mc.auto_y_max), 4.0, 0.01))
  // overlay 也遵守 max_samples。
  let lim = fg_run_opts(
    ["plot[t, t in 0..2]"],
    fg_opts_overlay(0.000000001, 64, "c1", [fg_spec("u_1", "", "t^3", "", "", false)]),
  )
  fg_expect_ok(lim)
  let lc = fg_chart(lim, 0).curves[1]
  assert_eq(lc.name, "t^3")
  assert_true(lc.sample_count <= 64)
  assert_true(fg_has_break(lc, "达到采样上限 64"))
}

///|
test "R2.1 overlay: 手动/不可连续/域不合法 → paused 并保留元数据" {
  // 手动点集 → paused,原因固定。
  let specs : Array[CurveSpec] = [
    fg_spec("u_1", "拟合", "t^2", "", "dashed", false),
    fg_spec("u_2", "隐藏", "t", "#123456", "dotted", true),
  ]
  let man = fg_run_opts(
    ["label[\"m\",scatter[{{1,2},{2,4}}]]"],
    fg_opts_overlay(0.001, 4096, "c1", specs),
  )
  fg_expect_ok(man)
  let mc = fg_chart(man, 0)
  assert_eq(mc.chart_kind, "scatter")
  assert_eq(mc.mode, "manual")
  assert_eq(mc.points.length(), 2)
  assert_eq(mc.curves.length(), 2)
  let a = mc.curves[0]
  let b = mc.curves[1]
  assert_eq(a.id, "u_1")
  assert_eq(a.name, "拟合")
  assert_eq(a.expr, "t^2")
  assert_eq(a.state, "paused")
  assert_eq(a.reason, "手动点集没有参数域,不能叠加连续函数")
  assert_eq(a.color, "#1f6feb")
  assert_eq(a.style, "dashed")
  assert_false(a.hidden)
  assert_eq(a.segments.length(), 0)
  assert_eq(a.sample_count, 0)
  assert_eq(a.param, "")
  assert_eq(b.id, "u_2")
  assert_eq(b.state, "paused")
  assert_true(b.hidden)
  assert_eq(b.color, "#123456")
  assert_eq(b.style, "dotted")
  assert_eq(mc.auto_x_min, None)
  assert_eq(mc.auto_y_min, None)
  // 横轴非直接参数绑定 → paused,原因来自 curve_reason。
  let bad = fg_run_opts(
    ["it = t in 0..2", "label[\"s\",scatter[t^2,t,it]]"],
    fg_opts_overlay(0.001, 4096, "c2", [fg_spec("u_1", "", "t^3", "", "", false)]),
  )
  fg_expect_ok(bad)
  let bc = fg_chart(bad, 1)
  assert_false(bc.can_curve)
  assert_eq(bc.curves.length(), 1)
  assert_eq(bc.curves[0].state, "paused")
  assert_true(bc.curves[0].reason.contains("直接绑定"))
  assert_eq(bc.curves[0].expr, "t^3")
  assert_eq(bc.curves[0].segments.length(), 0)
  assert_eq(bc.auto_x_min, None)
  assert_eq(bc.auto_y_min, None)
  // 空域/单点域: 域不合法 → paused,保留原因;不抛错。
  let empty = fg_run_opts(
    ["it = t in 4..0", "label[\"s\",scatter[t,t^2,it]]"],
    fg_opts_overlay(0.001, 4096, "c2", [fg_spec("u_1", "", "t^2", "", "", false)]),
  )
  fg_expect_ok(empty)
  let ec = fg_chart(empty, 1)
  assert_eq(ec.curves.length(), 1)
  assert_eq(ec.curves[0].state, "paused")
  assert_true(ec.curves[0].reason.contains("参数域"))
  let single = fg_run_opts(
    ["it = t in {2}", "label[\"s\",scatter[t,t^2,it]]"],
    fg_opts_overlay(0.001, 4096, "c2", [fg_spec("u_1", "", "t^2", "", "", false)]),
  )
  fg_expect_ok(single)
  let sc = fg_chart(single, 1)
  assert_eq(sc.curves.length(), 1)
  assert_eq(sc.curves[0].state, "paused")
  assert_true(sc.curves[0].reason.contains("单点"))
  assert_eq(sc.domain_lo, Some(2.0))
  assert_eq(sc.domain_hi, Some(2.0))
}

///|
test "R2.1 overlay: 散点带单位时换算/量纲不合; 空散点由 overlay 定轴" {
  // 散点 y 为 m → overlay 用 cm 自动换算,无量纲层 invalid。
  let specs : Array[CurveSpec] = [
    fg_spec("u_1", "厘米", "t * 100 cm", "", "solid", false),
    fg_spec("u_2", "无量纲", "t", "", "solid", false),
  ]
  let out = fg_run_opts(
    ["it = t in 0..2", "label[\"s\",scatter[t,t * 1 m,it]]"],
    fg_opts_overlay(0.001, 4096, "c2", specs),
  )
  fg_expect_ok(out)
  let ch = fg_chart(out, 1)
  assert_eq(ch.y_unit, "m")
  assert_eq(ch.curves.length(), 2)
  let okc = ch.curves[0]
  let badc = ch.curves[1]
  assert_eq(okc.state, "ok")
  assert_eq(okc.unit, "m")
  assert_true(fg_close(fg_d(fg_y_near(okc, 2.0)), 2.0, 0.00001))
  assert_true(fg_close(fg_d(fg_y_near(okc, 1.0)), 1.0, 0.00001))
  assert_eq(badc.state, "invalid")
  assert_true(badc.reason.contains("量纲"))
  assert_eq(badc.segments.length(), 0)
  // auto_y 正常: 散点 0..2 m 与可见 overlay 0..2 m。
  assert_true(fg_close(fg_d(ch.auto_y_max), 2.0, 0.001))
  assert_true(fg_close(fg_d(ch.auto_y_min), 0.0, 0.0001))
  assert_eq(ch.auto_x_min, Some(0.0))
  assert_eq(ch.auto_x_max, Some(2.0))
  // 空散点: y_unit 空 → 首条有效 overlay 定轴并写回 m。
  let wb = fg_run_opts(
    [
      "y = {_,_,_}",
      "it = t in 0..2",
      "label[\"s\",scatter[t,y[t+1],it]]",
    ],
    fg_opts_overlay(
      0.001,
      4096,
      "c3",
      [fg_spec("u_1", "米", "t * 1 m", "", "solid", false)],
    ),
  )
  fg_expect_ok(wb)
  let wc = fg_chart(wb, 2)
  assert_eq(wc.points.length(), 0)
  assert_eq(wc.y_unit, "m")
  assert_eq(wc.curves.length(), 1)
  assert_eq(wc.curves[0].state, "ok")
  assert_eq(wc.curves[0].unit, "m")
  assert_true(fg_close(fg_d(wc.auto_y_max), 2.0, 0.001))
  assert_eq(wc.auto_x_min, Some(0.0))
  assert_eq(wc.auto_x_max, Some(2.0))
  assert_eq(wc.sampled_window_lo, None)
}

// ======================= 缩放窗口 =======================

///|
test "R2.1 zoom: 窗口细化不改 domain/auto, 窗口点更密且只输出窗口内" {
  let plain = fg_run_opts(["plot[t^2,t in 0..4]"], fg_opts(0.001, 4096))
  let zoomed = fg_run_opts(
    ["plot[t^2,t in 0..4]"],
    fg_opts_zoom(0.001, 4096, "c1", 0.5, 1.5),
  )
  fg_expect_ok(plain)
  fg_expect_ok(zoomed)
  let a = fg_chart(plain, 0)
  let b = fg_chart(zoomed, 0)
  let ca = a.curves[0]
  let cb = b.curves[0]
  assert_eq(ca.state, "ok")
  assert_eq(cb.state, "ok")
  // domain_* 不变(完整域)。
  assert_eq(b.domain_lo, Some(0.0))
  assert_eq(b.domain_hi, Some(4.0))
  assert_eq(b.domain_text, "t in 0..4")
  assert_eq(cb.domain_lo, Some(0.0))
  assert_eq(cb.domain_hi, Some(4.0))
  // sampled_window_* 记录有效窗口。
  assert_eq(a.sampled_window_lo, None)
  assert_eq(a.sampled_window_hi, None)
  assert_eq(b.sampled_window_lo, Some(0.5))
  assert_eq(b.sampled_window_hi, Some(1.5))
  // 输出点只在窗口内。
  assert_true(fg_xmin(cb) >= 0.5 - 0.000000001)
  assert_true(fg_xmax(cb) <= 1.5 + 0.000000001)
  assert_true(fg_close(fg_xmin(cb), 0.5, 0.000000001))
  assert_true(fg_close(fg_xmax(cb), 1.5, 0.000000001))
  assert_false(fg_has_x(cb, 3.0))
  // 窗口内点更密(更紧容差 tol/100)。
  let n_before = fg_count_between(ca, 0.5, 1.5)
  let n_after = fg_count_between(cb, 0.5, 1.5)
  assert_true(n_after > n_before)
  // auto_* 仍按完整域: y max=16,不是窗口内的 2.25。
  assert_eq(b.auto_x_min, Some(0.0))
  assert_eq(b.auto_x_max, Some(4.0))
  assert_true(fg_close(fg_d(b.auto_y_max), 16.0, 0.001))
  assert_true(fg_close(fg_d(b.auto_y_min), 0.0, 0.0001))
  assert_true(fg_close(fg_d(a.auto_y_max), fg_d(b.auto_y_max), 0.001))
  assert_true(fg_close(fg_d(a.auto_y_min), fg_d(b.auto_y_min), 0.0001))
  // curve 单元格同样受其 cellId 的 zoom 影响: 派生图 domain/auto 不变、曲线只给窗口。
  let csrc : Array[String] = [
    "it = t in 0..4",
    "label[\"fit\",scatter[t,t^2,it]]",
    "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
  ]
  let cz = fg_run_opts(csrc, fg_opts_zoom(0.001, 4096, "c3", 0.5, 1.5))
  fg_expect_ok(cz)
  let cc = fg_chart(cz, 2)
  assert_eq(cc.chart_kind, "curve")
  assert_eq(cc.domain_lo, Some(0.0))
  assert_eq(cc.domain_hi, Some(4.0))
  assert_eq(cc.sampled_window_lo, Some(0.5))
  assert_eq(cc.sampled_window_hi, Some(1.5))
  assert_eq(cc.curves.length(), 2)
  for c in cc.curves {
    assert_eq(c.state, "ok")
    assert_eq(c.domain_lo, Some(0.0))
    assert_eq(c.domain_hi, Some(4.0))
    assert_true(fg_xmin(c) >= 0.5 - 0.000000001)
    assert_true(fg_xmax(c) <= 1.5 + 0.000000001)
    assert_false(fg_has_x(c, 3.0))
  }
  // auto 完整域: 1.01*16=16.16。
  assert_true(fg_close(fg_d(cc.auto_y_max), 16.16, 0.001))
  assert_true(fg_close(fg_d(cc.auto_y_min), 0.0, 0.0001))
  assert_eq(cc.auto_x_min, Some(0.0))
  assert_eq(cc.auto_x_max, Some(4.0))
  // 与窗口无交/非法的 zoom 被忽略: 仍采样完整域。
  let nohit = fg_run_opts(
    ["plot[t^2,t in 0..4]"],
    fg_opts_zoom(0.001, 4096, "c1", 10.0, 20.0),
  )
  fg_expect_ok(nohit)
  let nh = fg_chart(nohit, 0)
  assert_eq(nh.sampled_window_lo, None)
  assert_eq(nh.sampled_window_hi, None)
  assert_true(fg_close(fg_xmin(nh.curves[0]), 0.0, 0.000000001))
  assert_true(fg_close(fg_xmax(nh.curves[0]), 4.0, 0.000000001))
  // 交集部分: zoom=[-5,1] 与域 [0,4] 的交集 [0,1]。
  let clip = fg_run_opts(
    ["plot[t^2,t in 0..4]"],
    fg_opts_zoom(0.001, 4096, "c1", -5.0, 1.0),
  )
  fg_expect_ok(clip)
  let cl = fg_chart(clip, 0)
  assert_eq(cl.sampled_window_lo, Some(0.0))
  assert_eq(cl.sampled_window_hi, Some(1.0))
  assert_true(fg_xmax(cl.curves[0]) <= 1.0 + 0.000000001)
  assert_eq(cl.domain_lo, Some(0.0))
  assert_eq(cl.domain_hi, Some(4.0))
  assert_true(fg_close(fg_d(cl.auto_y_max), 16.0, 0.001))
}

// ======================= 错误分类 =======================

///|
test "R2.1 错误分类: undefined/params/syntax 文本报错; domain 断线" {
  // 未定义名称 → undefined 诊断(文本入口)。
  let undef = fg_run_opts(["plot[zzz[t], t in 0..2]"], fg_opts(0.001, 4096))
  let ud = fg_expect_err(undef)
  assert_eq(ud.code, "undefined")
  assert_true(ud.message.contains("zzz"))
  // 非数值结果(比较 → 布尔) → params 诊断。
  let boolr = fg_run_opts(["plot[t > 0, t in 0..2]"], fg_opts(0.001, 4096))
  let bd = fg_expect_err(boolr)
  assert_eq(bd.code, "params")
  assert_true(bd.message.contains("单个数值或测量量"))
  // 缺测结果 → params。
  let miss = fg_run_opts(["plot[_, t in 0..2]"], fg_opts(0.001, 4096))
  let md = fg_expect_err(miss)
  assert_eq(md.code, "params")
  assert_true(md.message.contains("缺测"))
  // curve 非数值结果 → params。
  let cb = fg_run_opts(
    [
      "it = t in 0..2",
      "label[\"s\",scatter[t,t,it]]",
      "curve[ref[\"s\"],{t > 0}]",
    ],
    fg_opts(0.001, 4096),
  );
  let cbd = fg_expect_err(cb)
  assert_eq(cbd.code, "params")
  assert_eq(cbd.cell, "c3")
  // curve 未定义名称 → undefined。
  let cu = fg_run_opts(
    [
      "it = t in 0..2",
      "label[\"s\",scatter[t,t,it]]",
      "curve[ref[\"s\"],{qqq[t]}]",
    ],
    fg_opts(0.001, 4096),
  );
  let cud = fg_expect_err(cu)
  assert_eq(cud.code, "undefined")
  assert_true(cud.message.contains("qqq"))
  // 定义域错误: ln 在 t<=0 为 domain 错误 → 这些样本无效并断线,不使整图失败。
  let ln = fg_run_opts(["plot[ln[t], t in -1..1]"], fg_opts(0.001, 4096))
  fg_expect_ok(ln)
  let lc = fg_chart(ln, 0)
  assert_eq(lc.curves.length(), 1)
  let lnc = lc.curves[0]
  assert_eq(lnc.state, "ok")
  assert_true(fg_curve_ok_shape(lnc))
  assert_true(fg_no_bad_coords(lnc))
  assert_true(fg_has_break(lnc, "断线"))
  for p in fg_curve_points(lnc) {
    assert_true(p.x > 0.0)
    assert_true(d_finite(p.x) && d_finite(p.y))
  }
  assert_true(fg_close(fg_xmax(lnc), 1.0, 0.000000001))
  assert_true(fg_d(lc.auto_y_min) > -10.0)
  assert_true(fg_d(lc.auto_y_max) <= 0.0001)
  // 全区间都无效(ln 在负数域): 曲线为空、不输出坏坐标,但整图不失败。
  let empty = fg_run_opts(["plot[ln[t], t in -2..-1]"], fg_opts(0.001, 4096))
  fg_expect_ok(empty)
  let ec = fg_chart(empty, 0)
  assert_eq(ec.curves.length(), 1)
  let ecc = ec.curves[0]
  assert_eq(ecc.state, "empty")
  assert_eq(ecc.segments.length(), 0)
  assert_eq(ecc.sample_count, 0)
  assert_true(ecc.reason.contains("没有有效采样点"))
  assert_true(fg_has_break(ecc, "断线"))
  assert_eq(ec.auto_y_min, None)
  assert_eq(ec.auto_y_max, None)
  // 域错误在 mix 中: 1/(t-2) 在 [0,4] 包含奇点 → 至少两段,不跨 2。
  let pole = fg_run_opts(
    ["plot[1/(t-2), t in 0..4]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(pole)
  let pc = fg_chart(pole, 0).curves[0]
  assert_eq(pc.state, "ok")
  assert_true(pc.segments.length() >= 2)
  assert_true(fg_no_bad_coords(pc))
  // 不跨奇点 2: 每段只在 2 的一侧。
  for seg in pc.segments {
    let mut neg = false
    let mut pos = false
    for p in seg.points {
      if p.x < 2.0 {
        neg = true
      }
      if p.x > 2.0 {
        pos = true
      }
    }
    assert_false(neg && pos)
  }
  assert_true(pc.state == "ok")
}

///|
test "R2.1 curve 不继承目标既有 curves(含 UI overlay); plot/curve 可互相派生" {
  // 目标 fit 图带 UI overlay u_1(100*t);派生 curve 只含本次 {t^2, 1.01*t^2}。
  let specs : Array[CurveSpec] = [
    fg_spec("u_1", "目标层", "100*t", "", "solid", false),
  ]
  let out = fg_run_opts(
    [
      "it = t in 0..4",
      "label[\"fit\",scatter[t,t^2,it]]",
      "curve[ref[\"fit\"],{t^2,1.01*t^2}]",
    ],
    fg_opts_overlay(0.001, 4096, "c2", specs),
  )
  fg_expect_ok(out)
  let fit = fg_chart(out, 1)
  assert_eq(fit.chart_kind, "scatter")
  assert_eq(fit.curves.length(), 1)
  assert_eq(fit.curves[0].id, "u_1")
  assert_eq(fit.curves[0].state, "ok")
  assert_true(fg_close(fg_d(fit.auto_y_max), 400.0, 0.1))
  let ch = fg_chart(out, 2)
  assert_eq(ch.chart_kind, "curve")
  assert_eq(ch.mode, "formula")
  assert_eq(ch.curves.length(), 2)
  assert_eq(ch.curves[0].id, "c3:curve:0")
  assert_eq(ch.curves[1].id, "c3:curve:1")
  assert_eq(ch.curves[0].name, "t ^ 2")
  assert_eq(ch.curves[1].name, "1.01 * t ^ 2")
  assert_eq(ch.curves[0].color, "#1f6feb")
  assert_eq(ch.curves[1].color, "#d97706")
  // 不包含 u_1;auto_y 只含散点(0..16)与本次曲线(0..16.16),不含 100*t(400)。
  for c in ch.curves {
    assert_true(c.id != "u_1")
    assert_true(c.name != "目标层")
  }
  assert_true(fg_close(fg_d(ch.auto_y_max), 16.16, 0.01))
  assert_eq(ch.auto_x_min, Some(0.0))
  assert_eq(ch.auto_x_max, Some(4.0))
  // 已定义迭代器作为 plot 选集(EVar 路径)。
  let ev = fg_run_opts(
    ["it = t in {0,0.3,1.4,3.14}", "plot[sin[t],it]"],
    fg_opts(0.001, 4096),
  )
  fg_expect_ok(ev)
  let pc = fg_chart(ev, 1)
  assert_eq(pc.chart_kind, "plot")
  assert_eq(pc.mode, "plot")
  assert_eq(pc.x_param, "t")
  assert_eq(pc.domain_lo, Some(0.0))
  assert_eq(pc.domain_hi, Some(3.14))
  assert_eq(pc.domain_text, "t in 0..3.14")
  assert_eq(pc.curves.length(), 1)
  assert_eq(pc.curves[0].id, "c2:plot:0")
  assert_eq(pc.curves[0].name, "sin[t]")
  assert_eq(pc.curves[0].state, "ok")
  assert_true(fg_count_between(pc.curves[0], 0.3, 1.4) >= 3)
  // 从 plot 派生 curve:只含新表达式;auto_y 不含目标 plot 的 t^2 曲线。
  let cp = fg_run_opts(
    [
      "it = t in 0..2",
      "label[\"p\",plot[t^2,it]]",
      "curve[ref[\"p\"],{t}]",
    ],
    fg_opts(0.001, 4096),
  )
  fg_expect_ok(cp)
  let target = fg_chart(cp, 1)
  assert_eq(target.chart_kind, "plot")
  assert_eq(target.curves.length(), 1)
  assert_eq(target.curves[0].name, "t ^ 2")
  assert_true(fg_close(fg_d(target.auto_y_max), 4.0, 0.01))
  let derived = fg_chart(cp, 2)
  assert_eq(derived.chart_kind, "curve")
  assert_eq(derived.mode, "plot")
  assert_true(derived.can_curve)
  assert_eq(derived.domain_lo, Some(0.0))
  assert_eq(derived.domain_hi, Some(2.0))
  assert_eq(derived.x_unit, "")
  assert_eq(derived.y_unit, "")
  assert_eq(derived.curves.length(), 1)
  assert_eq(derived.curves[0].id, "c3:curve:0")
  assert_eq(derived.curves[0].name, "t")
  assert_eq(derived.curves[0].state, "ok")
  assert_true(fg_close(fg_d(derived.auto_y_max), 2.0, 0.01))
  assert_eq(derived.auto_x_min, Some(0.0))
  assert_eq(derived.auto_x_max, Some(2.0))
}

///|
test "R2.1 极小/极大参数域与 overlay+zoom 的完整域 auto" {
  // 极小域 [0, 1e-6]: 端点/内部采样正常,数值有限。
  let tiny = fg_run_opts(
    ["plot[t^2, t in {0, 0.000001}]"],
    fg_opts(0.000000001, 256),
  )
  fg_expect_ok(tiny)
  let tc = fg_chart(tiny, 0)
  assert_eq(tc.domain_lo, Some(0.0))
  assert_eq(tc.domain_hi, Some(0.000001))
  assert_eq(tc.curves.length(), 1)
  let tcc = tc.curves[0]
  assert_eq(tcc.state, "ok")
  assert_true(fg_no_bad_coords(tcc))
  assert_true(fg_curve_ok_shape(tcc))
  assert_true(fg_close(fg_xmin(tcc), 0.0, 0.000000000001))
  assert_true(fg_close(fg_xmax(tcc), 0.000001, 0.000000000001))
  assert_true(fg_close(fg_d(tc.auto_y_max), 0.000000000001, 0.000000000000001))
  assert_true(tcc.sample_count <= 256)
  // 极大域 [0, 1e6]: t^2 值到 1e12,有限且端点覆盖;受 max_samples 约束。
  let huge = fg_run_opts(
    ["plot[t^2, t in {0, 1000000}]"],
    fg_opts(0.0001, 4096),
  )
  fg_expect_ok(huge)
  let hc = fg_chart(huge, 0)
  let hcc = hc.curves[0]
  assert_eq(hcc.state, "ok")
  assert_true(fg_no_bad_coords(hcc))
  assert_true(fg_curve_ok_shape(hcc))
  assert_true(hcc.sample_count <= 4096)
  assert_eq(hcc.sample_count, fg_curve_count(hcc).to_int())
  assert_true(fg_close(fg_xmin(hcc), 0.0, 0.000001))
  assert_true(fg_close(fg_xmax(hcc), 1000000.0, 0.000001))
  assert_true(fg_close(fg_d(hc.auto_y_max), 1000000000000.0, 0.01))
  assert_true(d_finite(fg_d(hc.auto_y_min)))
  assert_true(d_finite(fg_d(hc.auto_y_max)))
  // overlay + zoom: 输出 segments 只在窗口内,auto_y 仍按完整域(散点 0..16,overlay 0..64)。
  let zsrc : Array[String] = [
    "it = t in 0..4",
    "label[\"fit\",scatter[t,t^2,it]]",
  ]
  let zm : Map[String, (Double, Double)] = Map([])
  zm["c2"] = (0.5, 1.5)
  let om : Map[String, Array[CurveSpec]] = Map([])
  om["c2"] = [fg_spec("u_1", "立方", "t^3", "", "solid", false)]
  let both : RunOptions = {
    labels: [],
    overlays: om,
    curve_zoom: zm,
    sampling: { tolerance: 0.001, max_samples: 4096 },
    datasets: [],
  }
  let zr = fg_run_opts(zsrc, both)
  fg_expect_ok(zr)
  let zc = fg_chart(zr, 1)
  assert_eq(zc.curves.length(), 1)
  let oc = zc.curves[0]
  assert_eq(oc.id, "u_1")
  assert_eq(oc.state, "ok")
  assert_true(fg_close(fg_xmin(oc), 0.5, 0.000000001))
  assert_true(fg_xmax(oc) <= 1.5 + 0.000000001)
  assert_eq(zc.sampled_window_lo, Some(0.5))
  assert_eq(zc.sampled_window_hi, Some(1.5))
  assert_eq(zc.domain_lo, Some(0.0))
  assert_eq(zc.domain_hi, Some(4.0))
  assert_eq(zc.auto_x_min, Some(0.0))
  assert_eq(zc.auto_x_max, Some(4.0))
  // auto_y: 散点 0..16 ∪ 完整域 overlay t^3 0..64 → 64(不是窗口内的 3.375)。
  assert_true(fg_close(fg_d(zc.auto_y_max), 64.0, 0.01))
  assert_true(fg_close(fg_d(zc.auto_y_min), 0.0, 0.0001))
}
