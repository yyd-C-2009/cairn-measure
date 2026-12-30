// R2.2 函数拟合:从实际散点做普通最小二乘(OLS),至少支持直线与二次多项式。
// 稳定 Householder QR 复用 numeric.r2c_lstsq_qr;按原行键成对数据直接使用
// 图表 points(散点求值阶段已过滤缺测),不要求横轴是“当前迭代参数”的直接绑定。
// 结果以派生 VChart(chart_kind="fit")返回,拟合曲线进入 curves 参与预览/图例/导出。

///|
fn fit_nonfinite_err(ctx : Ctx, span : Span, message : String) -> Diagnostic {
  ctx_diag(
    ctx,
    "domain",
    span,
    message,
    "请检查散点数据是否含 NaN/∞ 或溢出;修正后重新拟合",
  )
}

///|
fn fit_rank_err(ctx : Ctx, span : Span, detail : String) -> Diagnostic {
  ctx_diag(
    ctx,
    "params",
    span,
    "拟合秩亏:\{detail}",
    "提高多项式次数时至少需要相应数量的不同横坐标;重复横坐标请降低次数或补充数据",
  )
}

///|
fn fit_distinct_count(xs : Array[Double]) -> Int32 {
  let distinct : Array[Double] = []
  for x in xs {
    let mut seen = false
    for d in distinct {
      let ad = d_abs(d)
      let ax = d_abs(x)
      let scale = if ad > ax { if ad > 1.0 { ad } else { 1.0 } } else { if ax > 1.0 { ax } else { 1.0 } }
      if d_abs(x - d) <= 1.0e-12 * scale {
        seen = true
        break
      }
    }
    if !seen {
      distinct.push(x)
    }
  }
  distinct.length()
}

///|
fn fit_coeff_unit(y_unit : String, x_unit : String, power : Int32) -> String {
  let atoms : Array[UnitAtom] = []
  for a in fg_atoms_from_unit(y_unit) {
    atoms.push(a)
  }
  if power > 0 {
    for a in fg_atoms_from_unit(x_unit) {
      atoms.push({ name: a.name, power: -a.power * power })
    }
  }
  unit_display(atoms)
}

///|
fn fit_poly_text(coeffs : Array[Double]) -> String {
  let parts : Array[String] = []
  for i, c in coeffs {
    let term = if i == 0 {
      r2_real_auto(c)
    } else if i == 1 {
      r2_real_auto(c) + "*x"
    } else {
      r2_real_auto(c) + "*x^" + i.to_string()
    }
    parts.push(term)
  }
  "y = " + parts.join(" + ")
}

///|
/// 从目标图的实际散点拟合 degree=1(直线)或 degree=2(二次多项式)。
fn r2_eval_fit_chart(
  ctx : Ctx,
  target : ChartData,
  degree : Int32,
  span : Span,
) -> Result[Value, Diagnostic] {
  if degree != 1 && degree != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fit 只支持 1(直线)或 2(二次多项式),收到 \{degree}",
        "示例:fit[ref[\"fit\"], 1] 或 fit[ref[\"fit\"], 2]",
      ),
    )
  }
  let n = degree + 1
  let pts = target.points
  let m = pts.length()
  if m < n {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "样本不足:\{degree} 次多项式至少需要 \{n} 个有效点,当前只有 \{m} 个",
        "缺测点已按原行键成对跳过;请补充有效数据或降低拟合次数",
      ),
    )
  }
  let x_factor = r2_unit_factor_of(pts[0].x)
  let y_factor = r2_unit_factor_of(pts[0].y)
  let xs : Array[Double] = []
  let ys : Array[Double] = []
  for p in pts {
    let x = r2_axis_value(p.x, x_factor)
    let y = r2_axis_value(p.y, y_factor)
    if !d_finite(x) || !d_finite(y) {
      return Err(fit_nonfinite_err(ctx, span, "拟合数据含非有限坐标"))
    }
    xs.push(x)
    ys.push(y)
  }
  if fit_distinct_count(xs) < n {
    return Err(
      fit_rank_err(
        ctx,
        span,
        "不同横坐标数量少于 \{n},设计矩阵不满秩",
      ),
    )
  }
  let a : Array[Array[Double]] = []
  for i in 0..<m {
    let row = Array::make(n, 0.0)
    let mut power = 1.0
    for j in 0..<n {
      row[j] = power
      power = power * xs[i]
      if !d_finite(power) {
        return Err(fit_nonfinite_err(ctx, span, "拟合设计矩阵出现非有限值"))
      }
    }
    a.push(row)
  }
  let coeffs = match r2c_lstsq_qr(a, ys, m, n) {
    Some(c) => c
    None =>
      return Err(
        fit_rank_err(ctx, span, "QR 分解发现设计矩阵秩亏或数值失败"),
      )
  }
  for c in coeffs {
    if !d_finite(c) {
      return Err(fit_nonfinite_err(ctx, span, "拟合系数不是有限实数"))
    }
  }
  let mut rss = 0.0
  let mut x_lo = xs[0]
  let mut x_hi = xs[0]
  let y_min = ys[0]
  let y_max = ys[0]
  for i in 0..<m {
    let x = xs[i]
    let y = ys[i]
    if x < x_lo { x_lo = x }
    if x > x_hi { x_hi = x }
    let mut pred = 0.0
    let mut power = 1.0
    for c in coeffs {
      pred = pred + c * power
      power = power * x
    }
    if !d_finite(pred) {
      return Err(fit_nonfinite_err(ctx, span, "拟合值出现非有限值"))
    }
    let r = y - pred
    rss = rss + r * r
    if !d_finite(rss) {
      return Err(fit_nonfinite_err(ctx, span, "残差平方和不是有限值"))
    }
  }
  // 在数据域 [x_min, x_max] 等距采样 129 点绘制拟合曲线。
  let sample_n = 129
  let seg_pts : Array[CurvePoint] = []
  let mut fit_y_min = 0.0
  let mut fit_y_max = 0.0
  let mut have_fit_y = false
  for k in 0..<sample_n {
    let t = k.to_double() / (sample_n - 1).to_double()
    let x = x_lo + (x_hi - x_lo) * t
    let mut y = 0.0
    let mut power = 1.0
    for c in coeffs {
      y = y + c * power
      power = power * x
    }
    if !d_finite(y) {
      return Err(fit_nonfinite_err(ctx, span, "拟合曲线采样出现非有限值"))
    }
    seg_pts.push({ x, y })
    if !have_fit_y {
      fit_y_min = y
      fit_y_max = y
      have_fit_y = true
    } else {
      if y < fit_y_min { fit_y_min = y }
      if y > fit_y_max { fit_y_max = y }
    }
  }
  let mut auto_y_min = y_min
  let mut auto_y_max = y_max
  if have_fit_y {
    if fit_y_min < auto_y_min { auto_y_min = fit_y_min }
    if fit_y_max > auto_y_max { auto_y_max = fit_y_max }
  }
  let units : Array[String] = []
  for i in 0..<n {
    units.push(fit_coeff_unit(target.y_unit, target.x_unit, i))
  }
  let info : FitInfo = {
    degree,
    coefficients: coeffs,
    coefficient_units: units,
    effective_points: m,
    skipped_points: target.skipped_count,
    residual_sum_squares: rss,
    interval_lo: x_lo,
    interval_hi: x_hi,
    x_unit: target.x_unit,
    y_unit: target.y_unit,
  }
  let legend = if degree == 1 {
    "OLS 直线拟合 (n=\{m})"
  } else {
    "OLS 二次拟合 (n=\{m})"
  }
  let curve = fg_curve_data(
    ctx.cell + ":fit:0",
    if degree == 1 { "OLS 直线拟合" } else { "OLS 二次拟合" },
    fit_poly_text(coeffs),
    fg_palette_color(0),
    "solid",
    false,
    "ok",
    "",
    "x",
    Some(x_lo),
    Some(x_hi),
    target.x_unit,
    target.y_unit,
    [{ points: seg_pts }],
    sample_n,
    [],
    legend,
  )
  Ok(
    VChart({
      mode: target.mode,
      title: target.title,
      x_label: target.x_label,
      y_label: target.y_label,
      points: target.points,
      skipped_count: target.skipped_count,
      skipped_reason: target.skipped_reason,
      x_unit: target.x_unit,
      y_unit: target.y_unit,
      x_expr: target.x_expr,
      y_expr: target.y_expr,
      selection: target.selection,
      source: target.source,
      skipped: target.skipped,
      x_min: target.x_min,
      x_max: target.x_max,
      y_min: target.y_min,
      y_max: target.y_max,
      chart_kind: "fit",
      x_param: target.x_param,
      domain_lo: Some(x_lo),
      domain_hi: Some(x_hi),
      domain_unit: target.x_unit,
      domain_text: "x in " + r2_real_auto(x_lo) + ".." + r2_real_auto(x_hi) + (if target.x_unit != "" { " " + target.x_unit } else { "" }),
      can_curve: false,
      curve_reason: "fit 拟合图按实际散点横坐标域绘制 OLS 曲线;手写连续函数绑定规则保持不变",
      curves: [curve],
      auto_x_min: Some(x_lo),
      auto_x_max: Some(x_hi),
      auto_y_min: Some(auto_y_min),
      auto_y_max: Some(auto_y_max),
      sampled_window_lo: None,
      sampled_window_hi: None,
      fit: Some(info),
      fitnl: None,
      spectrum: None,
    }),
  )
}
