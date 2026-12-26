// R2.1 连续曲线/plot/curve 占位(lead 基线)。本文件由 core-figure 的实现整体替换。
// 主代理接线后,若本占位仍在会给出明确"尚未实现"诊断;基线旧测试不触发。

///|
fn r2_eval_plot(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (args, scope)
  Err(ctx_diag(ctx, "params", span, "plot 连续曲线尚未实现", ""))
}

///|
fn r2_eval_curve_chart(
  ctx : Ctx,
  target : ChartData,
  exprs : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (target, exprs, scope)
  Err(ctx_diag(ctx, "params", span, "curve 连续曲线尚未实现", ""))
}

///|
fn r2_apply_chart_overlays(
  ctx : Ctx,
  chart : ChartData,
  specs : Array[CurveSpec],
) -> ChartData {
  let _ = (ctx, specs)
  chart
}
