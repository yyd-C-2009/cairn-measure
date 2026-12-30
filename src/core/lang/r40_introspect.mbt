// R4.0 数据对象内省接口:kind/val/unit/unc/rel/cov/corr/sources。
//
// 语义:
//   kind[x]  公开类型名(与协议 value_kind 一致:measure/sequence/dict/table/scatter...)
//   val[x]   去除不确定度、保留原单位的中心值(普通整数/实数原样返回)
//   unit[x]  显示单位字符串(无量纲/普通数为 "")
//   unc[x]   标准不确定度,保留物理单位且不再附带新不确定度
//   rel[x]   u(x)/|x|,无量纲
//   cov[x,y] 同源贡献内积,单位为 x 与 y 单位之积
//   corr[x,y] cov/(u(x)u(y)),无量纲
//   sources[x] 用户可检查的来源描述列表(每个元素是 {id, contribution} 字典)

///|
fn r40_require_known_unc(
  ctx : Ctx,
  m : Measure,
  span : Span,
  what : String,
) -> Result[Unit, Diagnostic] {
  match m.unc_state {
    UncExact | UncTracked => Ok(())
    s =>
      Err(
        ctx_diag(
          ctx,
          "domain",
          span,
          "\{what}:不确定度状态为 \{b_unc_state_label(s)}" +
          (if m.unc_reason != "" {
              "(" + m.unc_reason + ")"
            } else {
              ""
            }),
          "该状态不是精确零不确定度;未知/排除/无效状态不会被静默当作 0",
        ),
      )
  }
}

///|
/// 数值对象 -> (规范中心, sources, 显示单位, 状态, sigma)。
fn r40_numeric_parts(
  ctx : Ctx,
  v : Value,
  span : Span,
  what : String,
) -> Result[(Double, Map[String, Double], Array[UnitAtom], UncState, String, Double), Diagnostic] {
  match v {
    VInt(i) => Ok((i.to_double(), Map([]), [], UncExact, "", 0.0))
    VReal(d) => Ok((d, Map([]), [], UncExact, "", 0.0))
    VMeasure(m) =>
      Ok((
        m.center_canonical,
        m.sources,
        m.unit.copy(),
        m.unc_state,
        m.unc_reason,
        m.sigma_canonical,
      ))
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what} 需要数值或测量量,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
/// 同源贡献内积(规范单位);按键排序保证 JS/native 求和顺序一致。
fn r40_cov_canonical(
  sx : Map[String, Double],
  sy : Map[String, Double],
) -> Double {
  let keys : Array[String] = []
  for (k, _) in sx {
    if sy.contains(k) {
      keys.push(k)
    }
  }
  keys.sort()
  let mut sum = 0.0
  for k in keys {
    match (sx.get(k), sy.get(k)) {
      (Some(a), Some(b)) => sum = sum + a * b
      _ => ()
    }
  }
  sum
}

///|
fn r40_introspect_eval(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let lname = name.to_lower()
  if lname == "kind" {
    if args.length() != 1 {
      return Err(
        ctx_diag(ctx, "params", span, "kind 需要 1 个参数,收到 \{args.length()} 个", "示例:kind[x]"),
      )
    }
    let v = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let k = match v {
      VCallable(_) => "func"
      VFormula(_) => "formula"
      _ => value_kind(v)
    }
    return Ok(VString(k))
  }
  if lname == "val" || lname == "unit" || lname == "unc" || lname == "rel" || lname == "sources" {
    if args.length() != 1 {
      return Err(
        ctx_diag(ctx, "params", span, "\{name} 需要 1 个参数,收到 \{args.length()} 个", ""),
      )
    }
    let v = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    if v is VMissing {
      return Ok(VMissing)
    }
    if lname == "val" {
      match v {
        VMeasure(m) => return Ok(VMeasure(m_val_exact(m)))
        VInt(_) | VReal(_) => return Ok(v)
        other =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "val 需要数值或测量量,得到 \{describe_value_kind(other)}",
              "",
            ),
          )
      }
    }
    if lname == "unit" {
      match v {
        VMeasure(m) => return Ok(VString(unit_display(m.unit)))
        VInt(_) | VReal(_) => return Ok(VString(""))
        other =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "unit 需要数值或测量量,得到 \{describe_value_kind(other)}",
              "",
            ),
          )
      }
    }
    if lname == "unc" {
      match v {
        VMeasure(m) => {
          match r40_require_known_unc(ctx, m, span, "unc") {
            Err(d) => return Err(d)
            Ok(_) => ()
          }
          return Ok(VMeasure(m_unc_exact(m)))
        }
        VInt(_) => return Ok(VInt(0L))
        VReal(_) => return Ok(VReal(0.0))
        other =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "unc 需要数值或测量量,得到 \{describe_value_kind(other)}",
              "",
            ),
          )
      }
    }
    if lname == "rel" {
      match v {
        VMeasure(m) => {
          match r40_require_known_unc(ctx, m, span, "rel") {
            Err(d) => return Err(d)
            Ok(_) => ()
          }
          if m.center_canonical == 0.0 {
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span,
                "相对不确定度无定义:中心值为 0",
                "rel[x]=u(x)/|x|;请检查零值测量量",
              ),
            )
          }
          return Ok(VReal(m.sigma_canonical / d_abs(m.center_canonical)))
        }
        VInt(i) =>
          if i == 0L {
            return Err(
              ctx_diag(ctx, "domain", span, "相对不确定度无定义:中心值为 0", ""),
            )
          } else {
            return Ok(VReal(0.0))
          }
        VReal(d) =>
          if d == 0.0 {
            return Err(
              ctx_diag(ctx, "domain", span, "相对不确定度无定义:中心值为 0", ""),
            )
          } else {
            return Ok(VReal(0.0))
          }
        other =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "rel 需要数值或测量量,得到 \{describe_value_kind(other)}",
              "",
            ),
          )
      }
    }
    // sources[x]
    match v {
      VInt(_) | VReal(_) => {
        let items : Array[Value] = []
        return Ok(VArray(r2_arraydata_make(items, [0], ctx.cell)))
      }
      VMeasure(m) => {
        match r40_require_known_unc(ctx, m, span, "sources") {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
        let keys : Array[String] = []
        for (k, c) in m.sources {
          if c != 0.0 {
            keys.push(k)
          }
        }
        keys.sort()
        let items : Array[Value] = []
        for k in keys {
          match m.sources.get(k) {
            Some(c) =>
              match m_exact_canonical(c, m.unit) {
                Err(e) => return Err(ctx_diag(ctx, "domain", span, e, ""))
                Ok(cm) => {
                  let entries : Array[(String, Value)] = [
                    ("id", VString(k)),
                    ("contribution", VMeasure(cm)),
                  ]
                  items.push(VDict({ entries }))
                }
              }
            None => ()
          }
        }
        return Ok(VArray(r2_arraydata_make(items, [items.length()], ctx.cell)))
      }
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "sources 需要数值或测量量,得到 \{describe_value_kind(other)}",
            "",
          ),
        )
    }
  }
  if lname == "cov" || lname == "corr" {
    if args.length() != 2 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 需要 2 个参数:\{name}[x,y],收到 \{args.length()} 个",
          "示例:cov[a,b] 或 corr[a,b]",
        ),
      )
    }
    let vx = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let vy = match eval_expr(ctx, args[1], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    if vx is VMissing || vy is VMissing {
      return Ok(VMissing)
    }
    let (cx, sx, ux, stx, rsx, sigx) = match r40_numeric_parts(ctx, vx, span_of(args[0]), "\{name} 的第 1 个参数") {
      Err(d) => return Err(d)
      Ok(p) => p
    }
    let (cy, sy, uy, sty, rsy, sigy) = match r40_numeric_parts(ctx, vy, span_of(args[1]), "\{name} 的第 2 个参数") {
      Err(d) => return Err(d)
      Ok(p) => p
    }
    let _ = (cx, cy)
    let mcx : Measure = {
      center_canonical: 0.0,
      sigma_canonical: sigx,
      unit: ux,
      sources: sx,
      unc_state: stx,
      unc_reason: rsx,
    }
    let mcy : Measure = {
      center_canonical: 0.0,
      sigma_canonical: sigy,
      unit: uy,
      sources: sy,
      unc_state: sty,
      unc_reason: rsy,
    }
    match r40_require_known_unc(ctx, mcx, span, name) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    match r40_require_known_unc(ctx, mcy, span, name) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    let cv = r40_cov_canonical(sx, sy)
    if lname == "cov" {
      let atoms = b_fold_if_dimensionless(b_combine_atoms(ux, uy, 1))
      match m_exact_canonical(cv, atoms) {
        Err(e) => return Err(ctx_diag(ctx, "domain", span, e, ""))
        Ok(m) => return Ok(VMeasure(m))
      }
    }
    if sigx == 0.0 || sigy == 0.0 {
      return Err(
        ctx_diag(
          ctx,
          "domain",
          span,
          "相关系数无定义:至少一个量的标准不确定度为 0",
          "零方差对象没有可定义的相关系数;请先确认不确定度非零",
        ),
      )
    }
    let denom = sigx * sigy
    if !(denom.is_finite() && denom > 0.0) {
      return Err(
        ctx_diag(
          ctx,
          "domain",
          span,
          "相关系数无定义:不确定度乘积不是有限正数",
          "",
        ),
      )
    }
    return Ok(VReal(cv / denom))
  }
  Err(ctx_diag(ctx, "params", span, "未知的内省接口 \{name}", ""))
}

///|
/// eval_call 的内省入口:返回 Some 表示已处理。
fn r40_try_introspect_call(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic]? {
  let lname = name.to_lower()
  if lname == "kind" ||
    lname == "val" ||
    lname == "unit" ||
    lname == "unc" ||
    lname == "rel" ||
    lname == "cov" ||
    lname == "corr" ||
    lname == "sources" {
    Some(r40_introspect_eval(ctx, name, args, span, scope))
  } else {
    None
  }
}
