// B 负责:数组/迭代器实现与解释器钩子。A 的 eval_expr/eval_call 只调用这些入口;
// B 不需要修改 interp.mbt。测试放 tests_r2_arrays.mbt。

///|
fn r2_eval_array(
  ctx : Ctx,
  items : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (ctx, items, span, scope)
  Err(ctx_diag(ctx, "syntax", span, "数组求值尚未接入", ""))
}

///|
fn r2_eval_iter(
  ctx : Ctx,
  name : String,
  collection : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (ctx, name, collection, scope)
  Err(ctx_diag(ctx, "syntax", span, "迭代器求值尚未接入", ""))
}

///|
fn r2_eval_index(
  ctx : Ctx,
  base : Expr,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (ctx, base, args, scope)
  Err(ctx_diag(ctx, "syntax", span, "索引求值尚未接入", ""))
}

///|
/// 名称后接 [..] 的入口:由 B 判断是数组/表格/图形索引还是旧的误调用诊断。
fn r2_eval_name_index(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (args, scope)
  if ctx.env.get(name) is Some(_) {
    Err(ctx_diag(ctx, "params", span, "\{name} 不是公式,不能调用", ""))
  } else {
    Err(ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""))
  }
}

///|
fn r2_eval_property(
  ctx : Ctx,
  base : Expr,
  property : String,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (ctx, base, property, scope)
  Err(ctx_diag(ctx, "syntax", span, "属性求值尚未接入", ""))
}

///|
fn r2_eval_each_iter(
  ctx : Ctx,
  body : Expr,
  iter : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = (body, iter, scope)
  Err(ctx_diag(ctx, "syntax", span, "each 迭代器尚未接入", ""))
}

///|
fn r2_array_data(v : Value) -> ArrayData? {
  match v {
    VArray(a) => Some(a)
    _ => None
  }
}

///|
fn r2_iter_state(v : Value) -> IterState? {
  match v {
    VIter(it) => Some(it)
    _ => None
  }
}
