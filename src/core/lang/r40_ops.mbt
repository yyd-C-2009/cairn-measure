// R4.0 统一数值运算分派层。
//
// 解释器、数组广播、表格/数据处理函数都通过本文件分派到 numeric 包的 m_* 原语,
// 不在各调用点重复编写传播公式。默认后端为 LinearCovariance(来源贡献代数合并后
// 再求方差);求值上下文中启用了未实现后端时给出明确的 unsupported 诊断。

///|
/// 校验当前求值上下文启用的传播方法。本阶段仅 LinearCovariance 可实现。
#inline
fn r40_ctx_linear(ctx : Ctx) -> Bool {
  ctx.propagation.methods.length() == 1 &&
  ctx.propagation.methods[0] is PMLinearCovariance
}

///|
/// 校验当前求值上下文启用的传播方法。本阶段仅 LinearCovariance 可实现。
fn r40_check_ctx_propagation(ctx : Ctx, span : Span) -> Result[Unit, Diagnostic] {
  if r40_ctx_linear(ctx) {
    return Ok(())
  }
  for m in ctx.propagation.methods {
    match r40_check_propagation_method(m) {
      Ok(_) => ()
      Err(msg) =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            msg,
            "当前阶段仅支持 linear_covariance;Taylor/MonteCarlo/Interval/Affine 为预留方法",
          ),
        )
    }
  }
  Ok(())
}

///|
/// numeric 字符串错误 -> 既有诊断 code(量纲/单位 -> dimension,其余 domain)。
fn r40_measure_err_code(s : String) -> String {
  if s.contains("量纲") || s.contains("单位") {
    "dimension"
  } else {
    "domain"
  }
}

///|
/// 二元测量量运算统一派发:add/sub/mul/div。
#inline
fn r40_measure_binary(
  ctx : Ctx,
  op : String,
  a : Measure,
  b : Measure,
  span : Span,
) -> Result[Measure, String] {
  let _ = (ctx, span)
  match op {
    "+" => m_add(a, b)
    "-" => m_sub(a, b)
    "*" => Ok(m_mul(a, b))
    "/" => m_div(a, b)
    _ => Err("未知的运算符 \{op}")
  }
}

///|
/// 整数次幂统一派发(测量量只能作整数次幂底数)。
#inline
fn r40_measure_pow(
  ctx : Ctx,
  a : Measure,
  n : Int32,
  span : Span,
) -> Result[Measure, String] {
  let _ = (ctx, span)
  m_pow_int(a, n)
}

///|
/// 一元负号统一派发(保留来源贡献符号与状态)。
#inline
fn r40_measure_neg(ctx : Ctx, a : Measure, span : Span) -> Result[Measure, String] {
  let _ = (ctx, span)
  Ok(m_neg(a))
}

///|
/// 单位换算统一入口(显示单位改变,规范中心/来源不变)。
#inline
fn r40_measure_convert(
  ctx : Ctx,
  a : Measure,
  target : Array[UnitAtom],
  span : Span,
) -> Result[Measure, String] {
  let _ = (ctx, span)
  m_convert(a, target)
}

///|
/// 一元数学函数统一派发:sqrt/sin/cos/tan/asin/acos/atan/ln/exp/abs。
/// 复用 numeric 的 m_* 原语,不重复实现数学函数。
fn r40_math_measure(
  ctx : Ctx,
  fname : String,
  m : Measure,
  span : Span,
) -> Result[Value, Diagnostic] {
  let _ = (ctx, span)
  let r : Result[Measure, String] = match fname {
    "sqrt" => m_sqrt(m)
    "sin" => m_sin(m)
    "cos" => m_cos(m)
    "tan" => m_tan(m)
    "asin" => m_asin(m)
    "acos" => m_acos(m)
    "atan" => m_atan(m)
    "ln" => m_ln(m)
    "exp" => m_exp(m)
    "abs" => m_abs(m)
    _ => Err("未知的数学函数 \{fname}")
  }
  match r {
    Ok(m2) => Ok(VMeasure(m2))
    Err(s) =>
      Err(
        ctx_diag(
          ctx,
          r40_measure_err_code(s),
          span,
          s,
          if s.contains("定义域") {
            "检查参数定义域与不确定度；不可导点不会悄悄丢误差"
          } else {
            ""
          },
        ),
      )
  }
}
