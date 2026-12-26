// D 负责:表格/散点核心求值与表格 LaTeX。A 只保留调用钩子。

///|
fn r2_eval_table(
  ctx : Ctx,
  node : TableNode,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (node, scope)
  Err(ctx_diag(ctx, "syntax", span, "table 尚未接入", ""))
}

///|
fn r2_eval_scatter(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (args, scope)
  Err(ctx_diag(ctx, "syntax", span, "scatter 尚未接入", ""))
}
