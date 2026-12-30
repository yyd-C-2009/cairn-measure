// R4.1 函数调用、约束执行、边界警告、in 成员语义与函数内省。

///|
/// 调用实参求值:普通表达式求值一次;字符串字面量在函数实参位置成为 VString;
/// 保留旧范围实参展开为序列的兼容行为。
fn r41_eval_call_arg(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(e) {
    EString(s, _) => Ok(VString(s))
    ERange(l, r, st, rsp) =>
      match expand_range(ctx, l, r, st, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => {
          let items : Array[Value] = []
          for i in idxs {
            items.push(VInt(i))
          }
          Ok(VSeq(items))
        }
      }
    other => eval_expr(ctx, other, scope)
  }
}

///|
/// 纯内置函数值调用:统一走既有 r2c_math_apply / minmax 原生实现。
fn r41_invoke_builtin_values(
  ctx : Ctx,
  id : CallableId,
  vals : Array[Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  let name = match r41_builtin_name_of_slot(id.slot) {
    Some(n) => n
    None =>
      return Err(
        ctx_diag(ctx, "undefined", span, "未知的内置函数句柄", ""),
      )
  }
  let extreme = ascii_eq_ci(name, "min") || ascii_eq_ci(name, "max")
  if extreme {
    if vals.length() < 1 {
      return Err(
        ctx_diag(ctx, "params", span, "\{name} 需要至少 1 个参数", ""),
      )
    }
    r2c_math_apply_values(ctx, name, vals, span)
  } else {
    if vals.length() != 1 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 需要 1 个参数,收到 \{vals.length()} 个",
          "",
        ),
      )
    }
    r2c_math_apply(ctx, name, vals[0], span)
  }
}

///|
/// 纯内置函数以表达式实参调用:先检查元数,再从左至右各求值一次。
fn r41_invoke_builtin_exprs(
  ctx : Ctx,
  id : CallableId,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let name = match r41_builtin_name_of_slot(id.slot) {
    Some(n) => n
    None =>
      return Err(ctx_diag(ctx, "undefined", span, "未知的内置函数句柄", ""))
  }
  let extreme = ascii_eq_ci(name, "min") || ascii_eq_ci(name, "max")
  if extreme {
    if args.length() < 1 {
      return Err(ctx_diag(ctx, "params", span, "\{name} 需要至少 1 个参数", ""))
    }
  } else if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{name} 需要 1 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  let vals : Array[Value] = []
  for a in args {
    match r41_eval_call_arg(ctx, a, scope) {
      Err(d) => return Err(d)
      Ok(v) => vals.push(v)
    }
  }
  r41_invoke_builtin_values(ctx, id, vals, span)
}

///|
fn r41_is_numeric_value(v : Value) -> Bool {
  match v {
    VInt(_) | VReal(_) | VMeasure(_) => true
    _ => false
  }
}

///|
/// 成员/谓词相等判定:缺测不等;字符串按内容;数值/测量量按既有比较语义。
fn r41_value_equal(
  ctx : Ctx,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Bool, Diagnostic] {
  match (a, b) {
    (VMissing, _) | (_, VMissing) => Ok(false)
    (VBool(x), VBool(y)) => Ok(x == y)
    (VString(x), VString(y)) => Ok(x == y)
    _ =>
      if r41_is_numeric_value(a) && r41_is_numeric_value(b) {
        compare_pair(ctx, "==", a, b, span)
      } else {
        Ok(false)
      }
  }
}

///|
/// in 右侧容器/谓词语义 -> Bool。
fn r41_membership_bool(
  ctx : Ctx,
  left : Value,
  right : Value,
  span : Span,
) -> Result[Bool, Diagnostic] {
  match right {
    VCallable(_) | VFormula(_) => {
      let rv = match r41_invoke_callable_values(ctx, right, [left], span) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match rv {
        VBool(b) => Ok(b)
        other =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "谓词必须返回 Bool,得到 \{describe_value_kind(other)}",
              "一元谓词用于 in 成员判断时必须返回布尔值",
            ),
          )
      }
    }
    VArray(a) => {
      for it in a.data {
        match r41_value_equal(ctx, left, it, span) {
          Err(d) => return Err(d)
          Ok(true) => return Ok(true)
          Ok(false) => ()
        }
      }
      Ok(false)
    }
    VSeq(items) => {
      for it in items {
        match r41_value_equal(ctx, left, it, span) {
          Err(d) => return Err(d)
          Ok(true) => return Ok(true)
          Ok(false) => ()
        }
      }
      Ok(false)
    }
    VDict(d) =>
      match left {
        VString(key) => {
          for e in d.entries {
            if e.0 == key {
              return Ok(true)
            }
          }
          Ok(false)
        }
        _ =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "字典成员判断需要字符串键",
              "示例:\"mass\" in d",
            ),
          )
      }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "in 右侧需要 List、Dict、区间或一元 Bool 谓词,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn r41_eval_member_operand(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(e) {
    EString(s, _) => Ok(VString(s))
    other => eval_expr(ctx, other, scope)
  }
}

///|
fn r41_eval_in_call(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 {
    return Err(ctx_diag(ctx, "syntax", span, "in 需要左值与右值", ""))
  }
  let left = match r41_eval_member_operand(ctx, args[0], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let right = match eval_expr(ctx, args[1], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  match r41_membership_bool(ctx, left, right, span) {
    Err(d) => Err(d)
    Ok(b) => Ok(VBool(b))
  }
}

///|
/// 运行时区间端点:有限规范值+量纲指纹,或无穷端点(-1/+1)。
priv enum R41RuntimeBound {
  R41RFinite(Double, String)
  R41RInf(Int32)
}

///|
fn r41_convert_dynamic_bound(
  ctx : Ctx,
  p : R41ParamPlan,
  v : Value,
  span : Span,
) -> Result[R41RuntimeBound, Diagnostic] {
  match v {
    VInt(i) => {
      let x = i.to_double()
      if p.has_unit {
        Ok(R41RFinite(x * p.unit_factor, p.unit_dim_key))
      } else {
        Ok(R41RFinite(x, ""))
      }
    }
    VReal(d) => {
      if p.has_unit {
        Ok(R41RFinite(d * p.unit_factor, p.unit_dim_key))
      } else {
        Ok(R41RFinite(d, ""))
      }
    }
    VMeasure(m) => {
      let dk = match unit_dim_key_ext(m.unit) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => k
      }
      if p.has_unit && dk != p.unit_dim_key {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "参数 \{p.name} 的区间端点量纲与声明单位 \{p.unit_text} 不一致",
            "请使用与声明单位相同量纲的端点",
          ),
        )
      }
      Ok(R41RFinite(m.center_canonical, dk))
    }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "参数 \{p.name} 的区间端点必须是数值或测量量,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn r41_eval_bound_runtime(
  ctx : Ctx,
  p : R41ParamPlan,
  bp : R41BoundPlan,
  scope : Map[String, Value],
) -> Result[R41RuntimeBound, Diagnostic] {
  match bp {
    R41BS(v, d) => Ok(R41RFinite(v, d))
    R41BNegInf => Ok(R41RInf(-1))
    R41BPosInf => Ok(R41RInf(1))
    R41BD(e, sp) =>
      match eval_expr(ctx, e, scope) {
        Err(d) => Err(d)
        Ok(v) => r41_convert_dynamic_bound(ctx, p, v, sp)
      }
  }
}

///|
fn r41_bound_display_value(
  p : R41ParamPlan,
  v : Double,
) -> Double {
  if p.has_unit && p.unit_factor > 0.0 {
    v / p.unit_factor
  } else {
    v
  }
}

///|
/// 测量量不确定度边界警告;不改变返回结果,不把未知状态当成零不确定度。
fn r41_emit_range_warning(
  ctx : Ctx,
  def : R41FuncDef,
  p : R41ParamPlan,
  rp : R41RangePlan,
  m : Measure,
  center : Double,
  lo_v : Double?,
  hi_v : Double?,
  range_dim : String,
) -> Unit {
  let key_base = "\{def.id.generation}:\{def.id.slot}:\{p.name}:\{rp.span.line}:\{rp.span.col_start}"
  let (cdisp, sdisp, us) = m_display(m)
  let unit_part = if us == "" {
    ""
  } else {
    " " + us
  }
  let range_unit = if p.has_unit {
    p.unit_text
  } else if range_dim == "" {
    "无量纲"
  } else {
    range_dim
  }
  let lo_txt = match lo_v {
    Some(v) => r41_bound_display_value(p, v).to_string()
    None => "-inf"
  }
  let hi_txt = match hi_v {
    Some(v) => r41_bound_display_value(p, v).to_string()
    None => "+inf"
  }
  match m.unc_state {
    UncExact | UncTracked => {
      let sigma = m.sigma_canonical
      let k = rp.sigma_k
      let mut left_hit = false
      let mut right_hit = false
      match lo_v {
        Some(lv) => if center - k * sigma <= lv { left_hit = true }
        None => ()
      }
      match hi_v {
        Some(hv) => if center + k * sigma >= hv { right_hit = true }
        None => ()
      }
      if left_hit || right_hit {
        let message = "不确定度边界警告:函数 \{def.name} 参数 \{p.name} 中心值 \{cdisp}\{unit_part} " +
          "不确定度 \{sdisp}\{unit_part}(k=\{k}) 触及边界 [\{lo_txt}, \{hi_txt}](\{range_unit})"
        let diag : Diagnostic = {
          code: "domain",
          cell: def.def_cell,
          line: rp.span.line,
          col_start: rp.span.col_start,
          col_end: rp.span.col_end,
          message,
          hint: "定义域合法性仅由中心值决定;警告不影响结果正常返回",
        }
        r41_warn(ctx, key_base + ":sigma", diag)
      }
    }
    s => {
      let reason = if m.unc_reason == "" { "" } else { "(" + m.unc_reason + ")" }
      let message = "不确定度边界不可检查警告:函数 \{def.name} 参数 \{p.name} 中心值 \{cdisp}\{unit_part} " +
        "不确定度状态为 \{b_unc_state_label(s)}\{reason};区间 [\{lo_txt}, \{hi_txt}](\{range_unit}) 未按零不确定度处理"
      let diag : Diagnostic = {
        code: "domain",
        cell: def.def_cell,
        line: rp.span.line,
        col_start: rp.span.col_start,
        col_end: rp.span.col_end,
        message,
        hint: "Unknown/Excluded/Invalid 状态不是零不确定度;结果仍正常返回并保留原状态",
      }
      r41_warn(ctx, key_base + ":unc-state:" + b_unc_state_label(s), diag)
    }
  }
}

///|
/// 原生区间约束检查:类型/量纲/中心值/不确定度边界警告。
fn r41_check_range_param(
  ctx : Ctx,
  def : R41FuncDef,
  p : R41ParamPlan,
  val : Value,
  scope : Map[String, Value],
  span : Span,
) -> Result[Unit, Diagnostic] {
  let rp = match p.range {
    Some(r) => r
    None => return Ok(())
  }
  let mut lo = match r41_eval_bound_runtime(ctx, p, rp.lo, scope) {
    Err(d) => return Err(d)
    Ok(b) => b
  }
  let mut hi = match r41_eval_bound_runtime(ctx, p, rp.hi, scope) {
    Err(d) => return Err(d)
    Ok(b) => b
  }
  match lo {
    R41RInf(s) =>
      if s > 0 {
        return Err(
          ctx_diag(ctx, "domain", span, "\{def.name} 参数 \{p.name} 的区间下界不能是 +inf", ""),
        )
      }
    _ => ()
  }
  match hi {
    R41RInf(s) =>
      if s < 0 {
        return Err(
          ctx_diag(ctx, "domain", span, "\{def.name} 参数 \{p.name} 的区间上界不能是 -inf", ""),
        )
      }
    _ => ()
  }
  let (center, arg_dim, is_measure) = match val {
    VInt(i) => (i.to_double(), "", false)
    VReal(d) => (d, "", false)
    VMeasure(m) => {
      let dk = match unit_dim_key_ext(m.unit) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => k
      }
      (m.center_canonical, dk, true)
    }
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "参数 \{p.name} 的区间约束需要数值或测量量,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  // 端点零值可兼容另一端的显式量纲;否则量纲必须一致。
  match (lo, hi) {
    (R41RFinite(lv, ld), R41RFinite(hv, hd)) =>
      if ld != hd {
        if ld == "" && lv == 0.0 {
          lo = R41RFinite(0.0, hd)
        } else if hd == "" && hv == 0.0 {
          hi = R41RFinite(0.0, ld)
        } else {
          return Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "\{def.name} 参数 \{p.name} 的区间端点量纲不一致",
              "请为端点提供兼容单位",
            ),
          )
        }
      }
    _ => ()
  }
  let mut lo_v : Double? = None
  let mut hi_v : Double? = None
  let mut range_dim = ""
  match lo {
    R41RFinite(v, d) => {
      if !d_finite(v) {
        return Err(
          ctx_diag(ctx, "domain", span, "\{def.name} 参数 \{p.name} 的区间端点不是有限实数", ""),
        )
      }
      lo_v = Some(v)
      range_dim = d
    }
    _ => ()
  }
  match hi {
    R41RFinite(v, d) => {
      if !d_finite(v) {
        return Err(
          ctx_diag(ctx, "domain", span, "\{def.name} 参数 \{p.name} 的区间端点不是有限实数", ""),
        )
      }
      if range_dim == "" {
        range_dim = d
      } else if d != "" && d != range_dim {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{def.name} 参数 \{p.name} 的区间端点量纲不一致",
            "",
          ),
        )
      }
      hi_v = Some(v)
    }
    _ => ()
  }
  if is_measure {
    if arg_dim != "" {
      if range_dim == "" {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{def.name} 参数 \{p.name} 有量纲输入需要明确的带量纲区间",
            "没有足够信息确定有量纲区间时不猜测物理量纲;请声明 Measure[单位] 或给端点加单位",
          ),
        )
      }
      if range_dim != arg_dim {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{def.name} 参数 \{p.name} 的量纲与区间不一致",
            "参数量纲为 \{arg_dim},区间量纲为 \{range_dim}",
          ),
        )
      }
    } else if range_dim != "" {
      return Err(
        ctx_diag(
          ctx,
          "dimension",
          span,
          "\{def.name} 参数 \{p.name} 的无量纲输入不匹配有量纲区间",
          "",
        ),
      )
    }
  } else if range_dim != "" {
    return Err(
      ctx_diag(
        ctx,
        "dimension",
        span,
        "\{def.name} 参数 \{p.name} 的普通标量不匹配有量纲区间",
        "请使用带单位的测量量或声明 Measure[单位] 参数",
      ),
    )
  }
  match (lo_v, hi_v) {
    (Some(lv), Some(hv)) => {
      if lv > hv {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{def.name} 参数 \{p.name} 的区间反向:下界 \{r41_bound_display_value(p, lv)} > 上界 \{r41_bound_display_value(p, hv)}",
            "区间应满足 下界 <= 上界",
          ),
        )
      }
      if lv == hv && (rp.lo_open || rp.hi_open) {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{def.name} 参数 \{p.name} 的区间为空:开区间端点重合",
            "至少一端必须闭合才能包含唯一值",
          ),
        )
      }
    }
    _ => ()
  }
  let lo_desc = match lo_v {
    Some(v) => r41_bound_display_value(p, v).to_string()
    None => "-inf"
  }
  let hi_desc = match hi_v {
    Some(v) => r41_bound_display_value(p, v).to_string()
    None => "+inf"
  }
  match lo_v {
    Some(lv) => {
      let ok = if rp.lo_open { center > lv } else { center >= lv }
      if !ok {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{def.name} 参数 \{p.name} 的中心值 \{r41_bound_display_value(p, center)} 越出区间 (\{lo_desc}, \{hi_desc})",
            "定义域合法性仅由中心值决定;函数体未执行",
          ),
        )
      }
    }
    None => ()
  }
  match hi_v {
    Some(hv) => {
      let ok = if rp.hi_open { center < hv } else { center <= hv }
      if !ok {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{def.name} 参数 \{p.name} 的中心值 \{r41_bound_display_value(p, center)} 越出区间 (\{lo_desc}, \{hi_desc})",
            "定义域合法性仅由中心值决定;函数体未执行",
          ),
        )
      }
    }
    None => ()
  }
  match val {
    VMeasure(m) =>
      r41_emit_range_warning(ctx, def, p, rp, m, center, lo_v, hi_v, range_dim)
    _ => ()
  }
  Ok(())
}

///|
fn r41_check_type(
  ctx : Ctx,
  p : R41ParamPlan,
  val : Value,
  span : Span,
) -> Result[Unit, Diagnostic] {
  let ok = match (p.type_desc, val) {
    (TDAny, _) => true
    (TDInt, VInt(_)) => true
    (TDReal, VReal(_)) => true
    (TDNumber, VInt(_)) | (TDNumber, VReal(_)) | (TDNumber, VMeasure(_)) => true
    (TDBool, VBool(_)) => true
    (TDString, VString(_)) => true
    (TDMeasure, VMeasure(_)) => true
    (TDList, VArray(_)) | (TDList, VSeq(_)) => true
    (TDDict, VDict(_)) => true
    (TDTable, VTable(_)) => true
    (TDChart, VChart(_)) => true
    (TDFunc, VCallable(_)) | (TDFunc, VFormula(_)) => true
    _ => false
  }
  if !ok && !p.has_unit {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "参数 \{p.name} 类型不符:需要 \{r41_type_name(p.type_desc)},得到 \{describe_value_kind(val)}",
        "类型注释是运行时契约,不会自动转换实参对象",
      ),
    )
  }
  if p.has_unit {
    match val {
      VMeasure(m) => {
        let dk = match unit_dim_key_ext(m.unit) {
          Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
          Ok(k) => k
        }
        if dk != p.unit_dim_key {
          return Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "参数 \{p.name} 量纲不符:需要 \{p.unit_text},得到 \{unit_display(m.unit)}",
              "量纲相同但显示单位不同的输入允许通过,且不修改原实参的显示单位与来源",
            ),
          )
        }
      }
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "参数 \{p.name} 需要量纲 \{p.unit_text} 的测量量,得到 \{describe_value_kind(val)}",
            "普通无量纲数值不能传入有量纲参数",
          ),
        )
    }
  }
  Ok(())
}

///|
fn r41_check_param_pred(
  ctx : Ctx,
  def : R41FuncDef,
  p : R41ParamPlan,
  val : Value,
  scope : Map[String, Value],
  span : Span,
) -> Result[Unit, Diagnostic] {
  let pe = match p.pred {
    Some(x) => x
    None => return Ok(())
  }
  let rv = match eval_expr(ctx, pe, scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let b = match rv {
    VBool(b) => b
    VCallable(_) | VFormula(_) | VArray(_) | VSeq(_) | VDict(_) =>
      match r41_membership_bool(ctx, val, rv, span) {
        Err(d) => return Err(d)
        Ok(b) => b
      }
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "参数 \{p.name} 的谓词必须返回 Bool,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  if !b {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "\{def.name} 参数 \{p.name} 不满足谓词约束",
        "谓词返回 false;函数体未执行",
      ),
    )
  }
  Ok(())
}

///|
fn r41_check_param(
  ctx : Ctx,
  def : R41FuncDef,
  p : R41ParamPlan,
  val : Value,
  scope : Map[String, Value],
  span : Span,
) -> Result[Unit, Diagnostic] {
  match r41_check_type(ctx, p, val, span) {
    Err(d) => return Err(d)
    Ok(_) => ()
  }
  if p.fast {
    return Ok(())
  }
  match p.range {
    Some(_) =>
      match r41_check_range_param(ctx, def, p, val, scope, span) {
        Err(d) => return Err(d)
        Ok(_) => ()
      }
    None => ()
  }
  match p.pred {
    Some(_) =>
      match r41_check_param_pred(ctx, def, p, val, scope, span) {
        Err(d) => return Err(d)
        Ok(_) => ()
      }
    None => ()
  }
  Ok(())
}

///|
fn r41_eval_user_body(
  ctx : Ctx,
  def : R41FuncDef,
  vals : Array[Value],
  scope : Map[String, Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  for i in 0..<def.params.length() {
    let p = def.params[i]
    match r41_check_param(ctx, def, p, vals[i], scope, span) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
  }
  match def.joint {
    Some(je) =>
      match eval_expr(ctx, je, scope) {
        Err(d) => return Err(d)
        Ok(VBool(b)) =>
          if !b {
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span,
                "\{def.name} 的联合定义域不满足",
                "联合定义域必须返回 true;函数体未执行",
              ),
            )
          }
        Ok(other) =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{def.name} 的联合定义域必须返回 Bool,得到 \{describe_value_kind(other)}",
              "",
            ),
          )
      }
    None => ()
  }
  eval_expr(ctx, def.body, scope)
}

///|
/// 用户函数值调用:参数已求值,不再求值实参;建立调用帧快照与递归/深度保护。
fn r41_invoke_user_values(
  ctx : Ctx,
  def : R41FuncDef,
  vals : Array[Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  if vals.length() != def.params.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{def.name} 需要 \{def.params.length()} 个参数,收到 \{vals.length()} 个",
        "",
      ),
    )
  }
  if ctx.call_ids.any(fn(c) {
    c.generation == def.id.generation && c.slot == def.id.slot
  }) {
    let b = StringBuilder()
    for i, nm in ctx.path {
      if i > 0 {
        b.write_string(" → ")
      }
      b.write_string(nm)
    }
    b.write_string(" → ")
    b.write_string(def.name)
    return Err(
      ctx_diag(ctx, "limit", span, "检测到递归调用:\{b.to_string()}", ""),
    )
  }
  if ctx.depth >= 64 {
    return Err(
      ctx_diag(ctx, "limit", span, "公式展开深度超过上限 64", ""),
    )
  }
  let scope : Map[String, Value] = Map([])
  for i in 0..<def.params.length() {
    scope[def.params[i].name] = vals[i]
  }
  for i, v in def.captures {
    scope["$r41c$\{i}"] = v
  }
  // 调用帧快照:动态依赖只观察调用开始时文档绑定值;不复制整个文档环境。
  if def.dynamic_names.length() > 0 {
    scope["$r41d$"] = VBool(true)
    for name in def.dynamic_names {
    match ctx.env.get(name) {
      Some(v) => scope["$r41d$\{name}"] = v
      None => ()
    }
  }
  }
  ctx.depth += 1
  ctx.path.push(def.name)
  ctx.call_ids.push(def.id)
  ctx.serial += 1
  ctx.pure_depth += 1
  let res = r41_eval_user_body(ctx, def, vals, scope, span)
  ctx.pure_depth -= 1
  ctx.depth -= 1
  let _ = ctx.path.pop()
  let _ = ctx.call_ids.pop()
  res
}

///|
/// 可调用值以已求值实参调用(VCallable 或旧 VFormula 明确分离)。
fn r41_invoke_callable_values(
  ctx : Ctx,
  callee : Value,
  vals : Array[Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  match callee {
    VCallable(id) =>
      if id.generation == 0 {
        r41_invoke_builtin_values(ctx, id, vals, span)
      } else {
        match r41_lookup_def(ctx, id, span) {
          Err(d) => Err(d)
          Ok(def) => r41_invoke_user_values(ctx, def, vals, span)
        }
      }
    VFormula(_) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "带回写的旧公式对象不是纯 Func,不能作为值调用",
          "回写公式只能作为顶层独立语句使用",
        ),
      )
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{describe_value_kind(other)} 不是可调用对象",
          "只有函数对象可以作为被调用值",
        ),
      )
  }
}

///|
/// 可调用值以表达式实参调用:先查元数,再从左至右每个实参求值一次。
fn r41_invoke_callable_exprs(
  ctx : Ctx,
  id : CallableId,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if id.generation == 0 {
    return r41_invoke_builtin_exprs(ctx, id, args, span, scope)
  }
  let def = match r41_lookup_def(ctx, id, span) {
    Err(d) => return Err(d)
    Ok(d) => d
  }
  if args.length() != def.params.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{def.name} 需要 \{def.params.length()} 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  let vals : Array[Value] = []
  for a in args {
    match r41_eval_call_arg(ctx, a, scope) {
      Err(d) => return Err(d)
      Ok(v) => vals.push(v)
    }
  }
  r41_invoke_user_values(ctx, def, vals, span)
}

///|
/// in 区间字面量端点求值(无声明单位上下文)。
fn r41_eval_interval_endpoint(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
  span : Span,
) -> Result[R41RuntimeBound, Diagnostic] {
  match strip_group(e) {
    EVar(n, _) if n == "$r41infp" => Ok(R41RInf(1))
    EVar(n, _) if n == "$r41infm" => Ok(R41RInf(-1))
    other => {
      let v = match r41_eval_member_operand(ctx, other, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match v {
        VInt(i) => Ok(R41RFinite(i.to_double(), ""))
        VReal(d) => Ok(R41RFinite(d, ""))
        VMeasure(m) => {
          let dk = match unit_dim_key_ext(m.unit) {
            Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
            Ok(k) => k
          }
          Ok(R41RFinite(m.center_canonical, dk))
        }
        other2 =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "区间端点必须是数值或测量量,得到 \{describe_value_kind(other2)}",
              "",
            ),
          )
      }
    }
  }
}

///|
/// 2 in [0,3] / 2 in (0,3] 的区间成员判断。
fn r41_eval_in_interval(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 4 {
    return Err(ctx_diag(ctx, "syntax", span, "区间成员判断参数不足", ""))
  }
  let flags = match args[3] {
    ELitInt(i, _, _) => i.to_int()
    _ => 0
  }
  let lo_open = (flags & 1) != 0
  let hi_open = (flags & 2) != 0
  let left = match r41_eval_member_operand(ctx, args[0], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let mut lo = match r41_eval_interval_endpoint(ctx, args[1], scope, span) {
    Err(d) => return Err(d)
    Ok(b) => b
  }
  let mut hi = match r41_eval_interval_endpoint(ctx, args[2], scope, span) {
    Err(d) => return Err(d)
    Ok(b) => b
  }
  match lo {
    R41RInf(s) =>
      if s > 0 {
        return Err(ctx_diag(ctx, "domain", span, "区间下界不能是 +inf", ""))
      }
    _ => ()
  }
  match hi {
    R41RInf(s) =>
      if s < 0 {
        return Err(ctx_diag(ctx, "domain", span, "区间上界不能是 -inf", ""))
      }
    _ => ()
  }
  let (center, arg_dim, is_measure) = match left {
    VInt(i) => (i.to_double(), "", false)
    VReal(d) => (d, "", false)
    VMeasure(m) => {
      let dk = match unit_dim_key_ext(m.unit) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => k
      }
      (m.center_canonical, dk, true)
    }
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "区间成员判断的左值必须是数值或测量量,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  match (lo, hi) {
    (R41RFinite(lv, ld), R41RFinite(hv, hd)) =>
      if ld != hd {
        if ld == "" && lv == 0.0 {
          lo = R41RFinite(0.0, hd)
        } else if hd == "" && hv == 0.0 {
          hi = R41RFinite(0.0, ld)
        } else {
          return Err(
            ctx_diag(ctx, "dimension", span, "区间两端量纲不一致", ""),
          )
        }
      }
    _ => ()
  }
  let mut lo_v : Double? = None
  let mut hi_v : Double? = None
  let mut range_dim = ""
  match lo {
    R41RFinite(v, d) => {
      if !d_finite(v) {
        return Err(ctx_diag(ctx, "domain", span, "区间端点不是有限实数", ""))
      }
      lo_v = Some(v)
      range_dim = d
    }
    _ => ()
  }
  match hi {
    R41RFinite(v, d) => {
      if !d_finite(v) {
        return Err(ctx_diag(ctx, "domain", span, "区间端点不是有限实数", ""))
      }
      if range_dim == "" {
        range_dim = d
      } else if d != "" && d != range_dim {
        return Err(ctx_diag(ctx, "dimension", span, "区间两端量纲不一致", ""))
      }
      hi_v = Some(v)
    }
    _ => ()
  }
  if is_measure {
    if arg_dim != "" {
      if range_dim == "" {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "有量纲输入需要明确的带量纲区间",
            "没有足够信息确定有量纲区间时不猜测物理量纲",
          ),
        )
      }
      if range_dim != arg_dim {
        return Err(
          ctx_diag(ctx, "dimension", span, "输入量纲与区间不一致", ""),
        )
      }
    } else if range_dim != "" {
      return Err(
        ctx_diag(ctx, "dimension", span, "无量纲输入不匹配有量纲区间", ""),
      )
    }
  } else if range_dim != "" {
    return Err(
      ctx_diag(ctx, "dimension", span, "普通标量不匹配有量纲区间", ""),
    )
  }
  match (lo_v, hi_v) {
    (Some(lv), Some(hv)) => {
      if lv > hv {
        return Err(ctx_diag(ctx, "domain", span, "区间反向:下界 > 上界", ""))
      }
      if lv == hv && (lo_open || hi_open) {
        return Err(ctx_diag(ctx, "domain", span, "区间为空:开区间端点重合", ""))
      }
    }
    _ => ()
  }
  let mut inside = true
  match lo_v {
    Some(lv) =>
      if lo_open {
        if !(center > lv) {
          inside = false
        }
      } else if !(center >= lv) {
        inside = false
      }
    None => ()
  }
  match hi_v {
    Some(hv) =>
      if hi_open {
        if !(center < hv) {
          inside = false
        }
      } else if !(center <= hv) {
        inside = false
      }
    None => ()
  }
  Ok(VBool(inside))
}

///|
fn r41_bound_text(b : R41BoundPlan) -> String {
  match b {
    R41BS(v, _) => v.to_string()
    R41BD(_, _) => "<dynamic>"
    R41BNegInf => "-inf"
    R41BPosInf => "+inf"
  }
}

///|
fn r41_range_text(p : R41ParamPlan, rp : R41RangePlan) -> String {
  let lb = if rp.lo_open { "(" } else { "[" }
  let rb = if rp.hi_open { ")" } else { "]" }
  let base = lb +
    r41_bound_text(rp.lo) +
    ", " +
    r41_bound_text(rp.hi) +
    rb
  if p.sigma_given {
    base + " @ " + rp.sigma_k.to_string() + "σ"
  } else {
    base
  }
}

///|
fn r41_param_dict(p : R41ParamPlan, builtin : Bool) -> Value {
  let entries : Array[(String, Value)] = []
  entries.push(("name", VString(p.name)))
  entries.push(("type", VString(r41_type_name(p.type_desc))))
  entries.push(("unit", VString(if p.has_unit { p.unit_text } else { "" })))
  let range_txt = match p.range {
    Some(rp) => r41_range_text(p, rp)
    None => ""
  }
  entries.push(("range", VString(range_txt)))
  entries.push(("predicate", VBool(p.pred is Some(_))))
  entries.push(("sigma", VReal(p.sigma_k)))
  entries.push(("constraint", VString(if builtin { "" } else { p.raw })))
  VDict({ entries })
}

///|
fn r41_builtin_param_plan(name : String) -> R41ParamPlan {
  {
    name: "x",
    type_desc: TDAny,
    unit_atoms: [],
    has_unit: false,
    unit_dim_key: "",
    unit_factor: 1.0,
    unit_text: "",
    range: None,
    pred: None,
    sigma_k: 1.0,
    sigma_given: false,
    span: { line: 1, col_start: 1, col_end: 1 },
    raw: "x",
    fast: true,
  }
}

///|
/// 函数最小内省接口:callable/arity/params(不执行函数体、不暴露 AST/句柄)。
fn r41_try_func_introspect(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic]? {
  let lname = name.to_lower()
  if lname != "callable" && lname != "arity" && lname != "params" {
    return None
  }
  if args.length() != 1 {
    return Some(
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 需要 1 个参数,收到 \{args.length()} 个",
          "",
        ),
      ),
    )
  }
  let v = match eval_expr(ctx, args[0], scope) {
    Err(d) => return Some(Err(d))
    Ok(v) => v
  }
  if lname == "callable" {
    return Some(
      Ok(
        VBool(
          match v {
            VCallable(_) => true
            _ => false
          },
        ),
      ),
    )
  }
  if lname == "arity" {
    match v {
      VCallable(id) =>
        if id.generation == 0 {
          let nm = match r41_builtin_name_of_slot(id.slot) {
            Some(n) => n
            None => ""
          }
          if ascii_eq_ci(nm, "min") || ascii_eq_ci(nm, "max") {
            return Some(Ok(VInt(-1L)))
          }
          return Some(Ok(VInt(1L)))
        } else {
          match r41_lookup_def(ctx, id, span) {
            Err(d) => return Some(Err(d))
            Ok(def) => return Some(Ok(VInt(def.params.length().to_int64())))
          }
        }
      VFormula(sig) => return Some(Ok(VInt(sig.params.length().to_int64())))
      other =>
        return Some(
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "arity 需要函数对象,得到 \{describe_value_kind(other)}",
              "",
            ),
          ),
        )
    }
  }
  // params
  match v {
    VCallable(id) => {
      let plans : Array[R41ParamPlan] = []
      if id.generation == 0 {
        let nm = match r41_builtin_name_of_slot(id.slot) {
          Some(n) => n
          None => ""
        }
        plans.push(r41_builtin_param_plan(nm))
      } else {
        match r41_lookup_def(ctx, id, span) {
          Err(d) => return Some(Err(d))
          Ok(def) =>
            for p in def.params {
              plans.push(p)
            }
        }
      }
      let items : Array[Value] = []
      let keys : Array[String] = []
      for p in plans {
        items.push(r41_param_dict(p, id.generation == 0))
        keys.push(p.name)
      }
      Some(
        Ok(
          VArray({
            data: items,
            shape: [items.length()],
            row_keys: keys,
            source: ctx.cell,
            cleared: false,
            proto: None,
          }),
        ),
      )
    }
    VFormula(sig) => {
      let items : Array[Value] = []
      let keys : Array[String] = []
      for pn in sig.params {
        let dummy = r41_builtin_param_plan(pn)
        items.push(r41_param_dict(dummy, true))
        keys.push(pn)
      }
      Some(
        Ok(
          VArray({
            data: items,
            shape: [items.length()],
            row_keys: keys,
            source: ctx.cell,
            cleared: false,
            proto: None,
          }),
        ),
      )
    }
    other =>
      Some(
        Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "params 需要函数对象,得到 \{describe_value_kind(other)}",
            "",
          ),
        ),
      )
  }
}
///|
/// 统一调用/索引分派:对已解析的基对象按实际 Value 分派。
/// VCallable -> 调用;VArray/VIter/VDict/VMissing -> 既有索引;
/// VSolution -> 旧解分量;VFormula -> 旧公式兼容路径;其余给出类型诊断。
fn r41_dispatch_call_value(
  ctx : Ctx,
  v : Value,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match v {
    VCallable(id) => r41_invoke_callable_exprs(ctx, id, args, span, scope)
    VArray(_) | VIter(_) | VDict(_) | VMissing =>
      r2_index_value(ctx, v, args, span, scope)
    VSolution(sol) => r2_solution_index(ctx, sol, args, span)
    VFormula(sig) => call_formula(ctx, sig.name, args, span, scope, false)
    VVar(info) =>
      Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "\{name} 已声明但尚未赋值,不能调用",
          "",
        ),
      )
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 不是可调用对象(\{describe_value_kind(other)})",
          "只有函数、数组、字典等可调用/可索引对象支持 [..] 后缀",
        ),
      )
  }
}
