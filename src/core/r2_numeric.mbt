// C 负责:扩展数学函数、量纲推断、线性方程组与 nsolve 的入口。
// A 只保留调用钩子;具体实现和 tests_r2_numeric.mbt 由 C 完成。

///|
fn r2_eval_math(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if ascii_eq_ci(fname, "sqrt") ||
    ascii_eq_ci(fname, "sin") ||
    ascii_eq_ci(fname, "cos") {
    return eval_math_fn(ctx, ascii_lower_of(fname), args, span, scope)
  }
  Err(ctx_diag(ctx, "syntax", span, "\{fname} 尚未接入", ""))
}

///|
fn r2_dispatch_solve(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if ascii_eq_ci(fname, "solve") {
    eval_solve(ctx, args, span, scope)
  } else {
    Err(ctx_diag(ctx, "solve", span, "nsolve 尚未接入", ""))
  }
}
