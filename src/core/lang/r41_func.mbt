// R4.1 函数对象系统:稳定 CallableId、定义期捕获/依赖分析、约束计划与纯性规则。
//
// 设计约束:
//   - 复用既有 Value/Measure/Ctx/AST/parser/interp/Diagnostic 与 r40_ops 数值层;
//     不建立第二套解释器,不把副作用旧公式包装成纯 Func。
//   - 每次文档求值拥有独立函数表与绑定环境;CallableId 仅在本次求值代次有效。
//   - 定义期完成参数槽号/类型/单位量纲指纹/常量端点换算/捕获/自由变量分析;
//     调用期不再解析源码、不重新扫描 AST、不复制整个文档环境。

///|
/// 一次 run 内的函数对象表;state[0] 为下一个槽号。函数体保持不可变。
priv struct R41FuncStore {
  generation : Int32
  entries : Map[Int32, R41FuncDef]
  state : Array[Int32]
}

///|
/// R4.1 区间端点计划:静态规范值(+量纲指纹) / 调用期动态表达式 / 无穷端点。
priv enum R41BoundPlan {
  R41BS(Double, String)
  R41BD(Expr, Span)
  R41BNegInf
  R41BPosInf
}

///|
priv struct R41RangePlan {
  lo : R41BoundPlan
  hi : R41BoundPlan
  lo_open : Bool
  hi_open : Bool
  sigma_k : Double
  span : Span
  raw : String
}

///|
priv struct R41ParamPlan {
  name : String
  type_desc : TypeDesc
  unit_atoms : Array[UnitAtom]
  has_unit : Bool
  unit_dim_key : String
  unit_factor : Double
  unit_text : String
  range : R41RangePlan?
  pred : Expr?
  sigma_k : Double
  sigma_given : Bool
  span : Span
  raw : String
  fast : Bool
}

///|
priv struct R41FuncDef {
  id : CallableId
  name : String
  def_cell : String
  params : Array[R41ParamPlan]
  body : Expr
  joint : Expr?
  captures : Array[Value]
  dynamic_names : Array[String]
  def_span : Span
  legacy : FormulaDef
}

///|
/// 警告聚合记录:按函数/参数/位置/原因合并并保留计数。
priv struct R41WarningRec {
  key : String
  diag : Diagnostic
  mut count : Int32
}

///|
/// 生成代次计数器(仅用于失效判定,不进入公开协议/序列化输出)。
let r41_generation_cell : Array[Int32] = [0]

///|
fn r41_new_func_store() -> R41FuncStore {
  r41_generation_cell[0] = r41_generation_cell[0] + 1
  {
    generation: r41_generation_cell[0],
    entries: Map([]),
    state: [0],
  }
}

///|
fn r41_type_name(td : TypeDesc) -> String {
  match td {
    TDAny => "Any"
    TDInt => "Int"
    TDReal => "Real"
    TDNumber => "Number"
    TDBool => "Bool"
    TDString => "String"
    TDMeasure => "Measure"
    TDList => "List"
    TDDict => "Dict"
    TDTable => "Table"
    TDChart => "Chart"
    TDFunc => "Func"
  }
}

///|
fn r41_add_dyn(dyns : Array[String], name : String) -> Unit {
  if name == "" || name.starts_with("$r41") {
    return
  }
  if is_math_func_name(name) || ascii_eq_ci(name, "pi") || ascii_eq_ci(name, "e") {
    return
  }
  if name.starts_with("__") {
    return
  }
  if !dyns.contains(name) {
    dyns.push(name)
  }
}

///|
/// 表达式是否引用给定形参名(用于 $ 捕获禁止引用尚未绑定形参)。
fn r41_expr_refs_formal(e : Expr, names : Array[String]) -> Bool {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EMeasure(_, _, _, _, _, _, _) |
    EBool(_, _) | EMissing(_) | EString(_, _) | ETable(_, _) => false
    EVar(n, _) => names.contains(n)
    ECall(n, args, _) =>
      names.contains(n) ||
      args.any(fn(a) { r41_expr_refs_formal(a, names) })
    EBinop(_, l, r, _) =>
      r41_expr_refs_formal(l, names) || r41_expr_refs_formal(r, names)
    ENeg(x, _) | ENot(x, _) | EGroup(x, _) | EProperty(x, _, _) =>
      r41_expr_refs_formal(x, names)
    ERange(l, r, st, _) =>
      r41_expr_refs_formal(l, names) ||
      r41_expr_refs_formal(r, names) ||
      (match st {
        Some(s) => r41_expr_refs_formal(s, names)
        None => false
      })
    EEq(l, r, _) =>
      r41_expr_refs_formal(l, names) || r41_expr_refs_formal(r, names)
    ECompare(ops, _, _) => ops.any(fn(x) { r41_expr_refs_formal(x, names) })
    EIter(_, coll, _) => r41_expr_refs_formal(coll, names)
    EArray(items, _) => items.any(fn(x) { r41_expr_refs_formal(x, names) })
    EIndex(base, args, _) =>
      r41_expr_refs_formal(base, names) ||
      args.any(fn(x) { r41_expr_refs_formal(x, names) })
    EArrow(_, body, _) => r41_expr_refs_formal(body, names)
  }
}

///|
/// 纯计算静态审查:禁止修改绑定/原地修改/外部写入类旧特殊操作。
fn r41_check_pure_expr(ctx : Ctx, e : Expr) -> Result[Unit, Diagnostic] {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EMeasure(_, _, _, _, _, _, _) |
    EVar(_, _) | EBool(_, _) | EMissing(_) | EString(_, _) | ETable(_, _) =>
      Ok(())
    ECall(name, args, span) => {
      if ascii_eq_ci(name, "label") || ascii_eq_ci(name, "fitnl") {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "纯函数不能调用具有副作用的操作「\{name}」",
            "Func 只能读取对象、计算并返回新值;旧回写/标签写入保留在顶层兼容入口",
          ),
        )
      }
      for a in args {
        match r41_check_pure_expr(ctx, a) {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
      }
      Ok(())
    }
    EBinop(_, l, r, _) =>
      match r41_check_pure_expr(ctx, l) {
        Err(d) => Err(d)
        Ok(_) => r41_check_pure_expr(ctx, r)
      }
    ENeg(x, _) | ENot(x, _) | EGroup(x, _) => r41_check_pure_expr(ctx, x)
    EProperty(x, prop, span) => {
      if prop == "clear" {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "纯函数不能使用 .clear 修改对象",
            "Func 不允许原地修改捕获对象或传入的 List/Dict/Table/Measure",
          ),
        )
      }
      r41_check_pure_expr(ctx, x)
    }
    ERange(l, r, st, _) =>
      match r41_check_pure_expr(ctx, l) {
        Err(d) => Err(d)
        Ok(_) =>
          match r41_check_pure_expr(ctx, r) {
            Err(d) => Err(d)
            Ok(_) =>
              match st {
                Some(s) => r41_check_pure_expr(ctx, s)
                None => Ok(())
              }
          }
      }
    EEq(l, r, _) =>
      match r41_check_pure_expr(ctx, l) {
        Err(d) => Err(d)
        Ok(_) => r41_check_pure_expr(ctx, r)
      }
    ECompare(ops, _, _) => {
      for x in ops {
        match r41_check_pure_expr(ctx, x) {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
      }
      Ok(())
    }
    EIter(_, coll, _) => r41_check_pure_expr(ctx, coll)
    EArray(items, _) => {
      for x in items {
        match r41_check_pure_expr(ctx, x) {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
      }
      Ok(())
    }
    EIndex(base, args, _) =>
      match r41_check_pure_expr(ctx, base) {
        Err(d) => Err(d)
        Ok(_) => {
          for a in args {
            match r41_check_pure_expr(ctx, a) {
              Err(d) => return Err(d)
              Ok(_) => ()
            }
          }
          Ok(())
        }
      }
    EArrow(_, body, _) => r41_check_pure_expr(ctx, body)
  }
}

///|
/// 定义期 AST 变换:
///   1) 所有 __capture__($expr) 在定义期求值一次并替换为捕获槽变量;
///   2) 收集除形参/捕获槽外的自由变量与调用名(动态依赖)。
fn r41_transform_expr(
  ctx : Ctx,
  e : Expr,
  params : Array[String],
  captures : Array[Value],
  dyns : Array[String],
) -> Result[Expr, Diagnostic] {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EMeasure(_, _, _, _, _, _, _) |
    EBool(_, _) | EMissing(_) | EString(_, _) | ETable(_, _) =>
      Ok(e)
    EVar(n, span) => {
      if !params.contains(n) && !n.starts_with("$r41c$") {
        r41_add_dyn(dyns, n)
      }
      Ok(EVar(n, span))
    }
    ECall(name, args, span) => {
      if name == "__capture__" {
        if args.length() != 1 {
          return Err(
            ctx_diag(ctx, "syntax", span, "$ 冻结表达式需要一个操作数", ""),
          )
        }
        let inner = args[0]
        if r41_expr_refs_formal(inner, params) {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "冻结表达式不能引用尚未绑定的当前函数形参(\{params.join(", ")})",
              "形参只在调用时才有值;请移除 $ 或改为普通动态引用",
            ),
          )
        }
        ctx.pure_depth += 1
        let rv = eval_expr(ctx, inner, empty_scope())
        ctx.pure_depth -= 1
        match rv {
          Err(d) => return Err(d)
          Ok(v) => {
            captures.push(v)
            let idx = captures.length() - 1
            Ok(EVar("$r41c$\{idx}", span))
          }
        }
      } else {
        if !params.contains(name) {
          r41_add_dyn(dyns, name)
        }
        let out_args : Array[Expr] = []
        for a in args {
          match r41_transform_expr(ctx, a, params, captures, dyns) {
            Err(d) => return Err(d)
            Ok(x) => out_args.push(x)
          }
        }
        Ok(ECall(name, out_args, span))
      }
    }
    EBinop(op, l, r, span) =>
      match r41_transform_expr(ctx, l, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(l2) =>
          match r41_transform_expr(ctx, r, params, captures, dyns) {
            Err(d) => Err(d)
            Ok(r2) => Ok(EBinop(op, l2, r2, span))
          }
      }
    ENeg(x, span) =>
      match r41_transform_expr(ctx, x, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(x2) => Ok(ENeg(x2, span))
      }
    EGroup(x, span) =>
      match r41_transform_expr(ctx, x, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(x2) => Ok(EGroup(x2, span))
      }
    ENot(x, span) =>
      match r41_transform_expr(ctx, x, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(x2) => Ok(ENot(x2, span))
      }
    EProperty(x, prop, span) =>
      match r41_transform_expr(ctx, x, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(x2) => Ok(EProperty(x2, prop, span))
      }
    ERange(l, r, st, span) =>
      match r41_transform_expr(ctx, l, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(l2) =>
          match r41_transform_expr(ctx, r, params, captures, dyns) {
            Err(d) => Err(d)
            Ok(r2) =>
              match st {
                None => Ok(ERange(l2, r2, None, span))
                Some(stx) =>
                  match r41_transform_expr(ctx, stx, params, captures, dyns) {
                    Err(d) => Err(d)
                    Ok(st2) => Ok(ERange(l2, r2, Some(st2), span))
                  }
              }
          }
      }
    EEq(l, r, span) =>
      match r41_transform_expr(ctx, l, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(l2) =>
          match r41_transform_expr(ctx, r, params, captures, dyns) {
            Err(d) => Err(d)
            Ok(r2) => Ok(EEq(l2, r2, span))
          }
      }
    ECompare(ops, cmps, span) => {
      let out : Array[Expr] = []
      for x in ops {
        match r41_transform_expr(ctx, x, params, captures, dyns) {
          Err(d) => return Err(d)
          Ok(x2) => out.push(x2)
        }
      }
      Ok(ECompare(out, cmps, span))
    }
    EIter(name, coll, span) =>
      match r41_transform_expr(ctx, coll, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(c2) => Ok(EIter(name, c2, span))
      }
    EArray(items, span) => {
      let out : Array[Expr] = []
      for x in items {
        match r41_transform_expr(ctx, x, params, captures, dyns) {
          Err(d) => return Err(d)
          Ok(x2) => out.push(x2)
        }
      }
      Ok(EArray(out, span))
    }
    EIndex(base, args, span) =>
      match r41_transform_expr(ctx, base, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(b2) => {
          let out : Array[Expr] = []
          for a in args {
            match r41_transform_expr(ctx, a, params, captures, dyns) {
              Err(d) => return Err(d)
              Ok(x) => out.push(x)
            }
          }
          Ok(EIndex(b2, out, span))
        }
      }
    EArrow(names, body, span) =>
      match r41_transform_expr(ctx, body, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(b2) => Ok(EArrow(names, b2, span))
      }
  }
}

///|
fn r41_expr_precomputable(e : Expr) -> Bool {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EMeasure(_, _, _, _, _, _, _) |
    EBool(_, _) | EString(_, _) => true
    EVar(n, _) => n.starts_with("$r41c$")
    EGroup(x, _) | ENeg(x, _) => r41_expr_precomputable(x)
    EBinop(op, l, r, _) =>
      (op == "+" || op == "-" || op == "*" || op == "/" || op == "^") &&
      r41_expr_precomputable(l) &&
      r41_expr_precomputable(r)
    ECall(name, args, _) =>
      is_math_func_name(name) &&
      !ascii_eq_ci(name, "min") &&
      !ascii_eq_ci(name, "max") &&
      args.all(fn(a) { r41_expr_precomputable(a) })
    _ => false
  }
}

///|
fn r41_make_scope_from_captures(captures : Array[Value]) -> Map[String, Value] {
  let scope : Map[String, Value] = Map([])
  for i, v in captures {
    scope["$r41c$\{i}"] = v
  }
  scope
}

///|
/// 静态端点值 -> 规范值 + 量纲指纹(有单位约束时按声明单位换算/校验)。
fn r41_static_bound_from_value(
  ctx : Ctx,
  has_unit : Bool,
  unit_dim : String,
  unit_factor : Double,
  unit_text : String,
  v : Value,
  span : Span,
  pname : String,
) -> Result[(Double, String), Diagnostic] {
  match v {
    VInt(i) => {
      let x = i.to_double()
      if has_unit {
        Ok((x * unit_factor, unit_dim))
      } else {
        Ok((x, ""))
      }
    }
    VReal(d) => {
      if has_unit {
        Ok((d * unit_factor, unit_dim))
      } else {
        Ok((d, ""))
      }
    }
    VMeasure(m) => {
      let dk = match unit_dim_key_ext(m.unit) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => k
      }
      if has_unit && dk != unit_dim {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "参数 \{pname} 的区间端点量纲与声明单位 \{unit_text} 不一致",
            "请使用与声明单位相同量纲的端点",
          ),
        )
      }
      Ok((m.center_canonical, dk))
    }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "参数 \{pname} 的区间端点必须是数值或测量量,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn r41_make_bound_plan(
  ctx : Ctx,
  pname : String,
  has_unit : Bool,
  unit_dim : String,
  unit_factor : Double,
  unit_text : String,
  b : BoundDecl,
  is_lo : Bool,
  params : Array[String],
  captures : Array[Value],
  dyns : Array[String],
) -> Result[R41BoundPlan, Diagnostic] {
  match b {
    BoundInf(sign, sp) => {
      if is_lo && sign > 0 {
        return Err(
          ctx_diag(ctx, "domain", sp, "参数 \{pname} 的区间下界不能是 +inf", ""),
        )
      }
      if !is_lo && sign < 0 {
        return Err(
          ctx_diag(ctx, "domain", sp, "参数 \{pname} 的区间上界不能是 -inf", ""),
        )
      }
      if sign > 0 {
        Ok(R41BPosInf)
      } else {
        Ok(R41BNegInf)
      }
    }
    BoundExpr(e, sp) =>
      match r41_transform_expr(ctx, e, params, captures, dyns) {
        Err(d) => Err(d)
        Ok(et) =>
          if r41_expr_precomputable(et) {
            let scope = r41_make_scope_from_captures(captures)
            ctx.pure_depth += 1
            let rv = eval_expr(ctx, et, scope)
            ctx.pure_depth -= 1
            match rv {
              Err(d) => Err(d)
              Ok(v) =>
                match r41_static_bound_from_value(
                  ctx, has_unit, unit_dim, unit_factor, unit_text, v, sp, pname,
                ) {
                  Err(d) => Err(d)
                  Ok((num, dk)) => {
                    if !d_finite(num) {
                      return Err(
                        ctx_diag(
                          ctx,
                          "domain",
                          sp,
                          "参数 \{pname} 的区间端点不是有限实数",
                          "",
                        ),
                      )
                    }
                    Ok(R41BS(num, dk))
                  }
                }
            }
          } else {
            Ok(R41BD(et, sp))
          }
      }
  }
}

///|
/// 静态端点规范化/检查:端点量纲兼容、NaN/反向/空区间诊断。
fn r41_normalize_static_range(
  ctx : Ctx,
  fname : String,
  pname : String,
  lo : R41BoundPlan,
  hi : R41BoundPlan,
  lo_open : Bool,
  hi_open : Bool,
  sp : Span,
) -> Result[(R41BoundPlan, R41BoundPlan), Diagnostic] {
  match (lo, hi) {
    (R41BS(v1, d1), R41BS(v2, d2)) => {
      let mut l = lo
      let mut h = hi
      let lv = v1
      let hv = v2
      let mut ld = d1
      let mut hd = d2
      if ld != hd {
        if ld == "" && lv == 0.0 {
          ld = hd
          l = R41BS(0.0, hd)
        } else if hd == "" && hv == 0.0 {
          hd = ld
          h = R41BS(0.0, ld)
        } else {
          return Err(
            ctx_diag(
              ctx,
              "dimension",
              sp,
              "\{fname} 参数 \{pname} 的区间两端量纲不一致",
              "没有足够信息确定有量纲区间时不猜测物理量纲;请为端点提供兼容单位",
            ),
          )
        }
      }
      let _ = (ld, hd)
      if !d_finite(lv) || !d_finite(hv) {
        return Err(
          ctx_diag(ctx, "domain", sp, "\{fname} 参数 \{pname} 的区间端点不是有限实数", ""),
        )
      }
      if lv > hv {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            sp,
            "\{fname} 参数 \{pname} 的区间反向:下界 \{lv} > 上界 \{hv}",
            "区间应满足 下界 <= 上界",
          ),
        )
      }
      if lv == hv && (lo_open || hi_open) {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            sp,
            "\{fname} 参数 \{pname} 的区间为空:开区间端点重合(\{lv})",
            "至少一端必须闭合才能包含唯一值",
          ),
        )
      }
      Ok((l, h))
    }
    _ => Ok((lo, hi))
  }
}

///|
/// 定义函数对象:返回绑定值 VCallable(id),同时保留旧 FormulaDef 以兼容
/// solve/fitnl/谓词筛选等既有路径。
fn r41_define_func(ctx : Ctx, dec : FuncDecl) -> Result[Value, Diagnostic] {
  let body_expr = match dec.body {
    SExpr(e) => e
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          dec.span,
          "函数定义体必须是纯表达式(带回写体保留旧公式入口)",
          "",
        ),
      )
  }
  // 纯性静态审查:函数体、联合定义域、谓词与区间端点都不得调用副作用操作。
  match r41_check_pure_expr(ctx, body_expr) {
    Err(d) => return Err(d)
    Ok(_) => ()
  }
  match dec.joint_domain {
    Some(je) =>
      match r41_check_pure_expr(ctx, je) {
        Err(d) => return Err(d)
        Ok(_) => ()
      }
    None => ()
  }
  for p in dec.params {
    match p.pred {
      Some(pe) =>
        match r41_check_pure_expr(ctx, pe) {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
      None => ()
    }
    match p.range {
      Some(rd) => {
        match rd.lo {
          BoundExpr(le, _) =>
            match r41_check_pure_expr(ctx, le) {
              Err(d) => return Err(d)
              Ok(_) => ()
            }
          _ => ()
        }
        match rd.hi {
          BoundExpr(he, _) =>
            match r41_check_pure_expr(ctx, he) {
              Err(d) => return Err(d)
              Ok(_) => ()
            }
          _ => ()
        }
      }
      None => ()
    }
  }
  let param_names : Array[String] = []
  for p in dec.params {
    param_names.push(p.name)
  }
  let captures : Array[Value] = []
  let dyns : Array[String] = []
  let body_t = match r41_transform_expr(
    ctx, body_expr, param_names, captures, dyns,
  ) {
    Err(d) => return Err(d)
    Ok(e) => e
  }
  let joint_t : Expr? = match dec.joint_domain {
    None => None
    Some(je) =>
      match r41_transform_expr(ctx, je, param_names, captures, dyns) {
        Err(d) => return Err(d)
        Ok(e) => Some(e)
      }
  }
  let param_plans : Array[R41ParamPlan] = []
  for pdecl in dec.params {
    let mut unit_dim = ""
    let mut unit_factor = 1.0
    let mut unit_text = ""
    if pdecl.has_unit {
      unit_dim = match unit_dim_key_ext(pdecl.unit_atoms) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", pdecl.span, s, ""))
        Ok(k) => k
      }
      unit_factor = match unit_factor_ext(pdecl.unit_atoms) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", pdecl.span, s, ""))
        Ok(f) => f
      }
      unit_text = unit_display(pdecl.unit_atoms)
    }
    let pred_t : Expr? = match pdecl.pred {
      None => None
      Some(pe) =>
        match r41_transform_expr(ctx, pe, param_names, captures, dyns) {
          Err(d) => return Err(d)
          Ok(e) => Some(e)
        }
    }
    let range_plan : R41RangePlan? = match pdecl.range {
      None => None
      Some(rd) => {
        let lo0 = match r41_make_bound_plan(
          ctx,
          pdecl.name,
          pdecl.has_unit,
          unit_dim,
          unit_factor,
          unit_text,
          rd.lo,
          true,
          param_names,
          captures,
          dyns,
        ) {
          Err(d) => return Err(d)
          Ok(b) => b
        }
        let hi0 = match r41_make_bound_plan(
          ctx,
          pdecl.name,
          pdecl.has_unit,
          unit_dim,
          unit_factor,
          unit_text,
          rd.hi,
          false,
          param_names,
          captures,
          dyns,
        ) {
          Err(d) => return Err(d)
          Ok(b) => b
        }
        let (lo, hi) = match r41_normalize_static_range(
          ctx,
          dec.name,
          pdecl.name,
          lo0,
          hi0,
          rd.lo_open,
          rd.hi_open,
          rd.span,
        ) {
          Err(d) => return Err(d)
          Ok(pair) => pair
        }
        Some({
          lo,
          hi,
          lo_open: rd.lo_open,
          hi_open: rd.hi_open,
          sigma_k: pdecl.sigma_k,
          span: rd.span,
          raw: rd.raw,
        })
      }
    }
    let fast = pdecl.type_desc is TDAny &&
      !pdecl.has_unit &&
      range_plan is None &&
      pred_t is None
    param_plans.push({
      name: pdecl.name,
      type_desc: pdecl.type_desc,
      unit_atoms: pdecl.unit_atoms,
      has_unit: pdecl.has_unit,
      unit_dim_key: unit_dim,
      unit_factor,
      unit_text,
      range: range_plan,
      pred: pred_t,
      sigma_k: pdecl.sigma_k,
      sigma_given: pdecl.sigma_given,
      span: pdecl.span,
      raw: pdecl.raw,
      fast,
    })
  }
  let legacy : FormulaDef = {
    name: dec.name,
    params: param_names,
    outputs: [],
    body: SExpr(body_expr),
  }
  let slot = ctx.callables.state[0]
  ctx.callables.state[0] = slot + 1
  let id : CallableId = {
    generation: ctx.callables.generation,
    slot,
    name: dec.name,
    params: param_names,
  }
  let def : R41FuncDef = {
    id,
    name: dec.name,
    def_cell: ctx.cell,
    params: param_plans,
    body: body_t,
    joint: joint_t,
    captures,
    dynamic_names: dyns,
    def_span: dec.span,
    legacy,
  }
  ctx.callables.entries[slot] = def
  // 兼容路径:旧公式表与变量绑定同时更新;旧 CallableId 对象保持不变。
  ctx.formulas[dec.name] = legacy
  ctx.env[dec.name] = VCallable(id)
  Ok(VCallable(id))
}

///|
/// 内置纯数学函数作为稳定 CallableId(generation=0)。
fn r41_builtin_slot_of_name(name : String) -> Int32? {
  for i in 0..<math_op_table.length() {
    if ascii_eq_ci(name, math_op_table[i].0) {
      return Some(i)
    }
  }
  None
}

///|
fn r41_builtin_name_of_slot(slot : Int32) -> String? {
  if slot >= 0 && slot < math_op_table.length() {
    Some(math_op_table[slot].0)
  } else {
    None
  }
}

///|
fn r41_builtin_callable_id(name : String) -> CallableId? {
  match r41_builtin_slot_of_name(name) {
    Some(slot) =>
      Some({
        generation: 0,
        slot,
        name: math_op_table[slot].0,
        params: ["x"],
      })
    None => None
  }
}

///|
/// 查找当前求值代次的函数定义;跨代/失效句柄给出定位诊断。
fn r41_lookup_def(ctx : Ctx, id : CallableId, span : Span) -> Result[R41FuncDef, Diagnostic] {
  if id.generation != ctx.callables.generation {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "函数句柄已失效:来自其他文档求值代次",
        "文档求值相互隔离;请使用当前文档中定义的函数",
      ),
    )
  }
  match ctx.callables.entries.get(id.slot) {
    Some(def) => Ok(def)
    None =>
      Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "找不到函数对象「\{id.name}」的定义",
          "函数句柄已失效;请重新定义或从当前文档中重新获取",
        ),
      )
  }
}

///|
/// 警告聚合入口:同一函数/参数/位置/原因合并并计数。
fn r41_warn(ctx : Ctx, key : String, diag : Diagnostic) -> Unit {
  for rec in ctx.r21.r41_warnings {
    if rec.key == key {
      rec.count += 1
      return
    }
  }
  ctx.r21.r41_warnings.push({ key, diag, count: 1 })
}

///|
fn r41_collect_warnings(st : R21RunState) -> Array[Diagnostic] {
  let out : Array[Diagnostic] = []
  for rec in st.r41_warnings {
    let d = rec.diag
    if rec.count > 1 {
      out.push({
        code: d.code,
        cell: d.cell,
        line: d.line,
        col_start: d.col_start,
        col_end: d.col_end,
        message: d.message + "（共 \{rec.count} 次）",
        hint: d.hint,
      })
    } else {
      out.push(d)
    }
  }
  out
}
