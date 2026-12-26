// B 负责:数组/数列/迭代器实现与解释器钩子。A 的 eval_expr/eval_call 只调用
// 这些入口;B 不需要修改 interp.mbt。测试放 tests_r2_arrays.mbt。
//
// 语义要点(R2 §4 / R2-CONTRACT §4-B):
//   - {…} 构造 VArray(ArrayData);VSeq 仍是第一轮序列,旧逐项规则不变。
//   - 首轴 row_keys = 构造时位置字符串 "1".."n";筛选/索引/迭代保留原键,
//     position 表示当前位置;`+` 沿首轴拼接产生新连续位置(键重排)。
//   - 索引从 1 起;整位置/多下标逐轴;索引不足返回子数组;普通表达式越界报错;
//     裸范围区间选取;谓词(命名公式或 模式 -> 条件)保持原顺序与原行键,
//     缺测元素不参与筛选。
//   - .len/.shape 只读;.clear 仅可写变量(env 名),新建 ArrayData 写回,
//     原型存 proto 作撤销依据;其他名字引用的旧数组不受影响。
//   - 迭代器 VIter 为可复用快照;each[体, 迭代器] 顺序求值,绑定仅存于每轮
//     局部 scope,不泄漏;每轮 serial 唯一保持测量源独立;旧 each 三参数不变。
//   - r2_try_array_binop / r2_try_array_neg 供 lead 在 interp 接线:
//     仅当至少一侧是 VArray 才接管;VSeq 路径一律返回 None(旧文件结果不变)。
//   - 谓词模式:A 将解析为 EArrow(names, body, span);A 合入前兼容
//     EBinop("->", 模式, 体) 与裸公式名,两者绑定语义一致。

///|
/// 索引实参中的谓词形状:命名公式,或 参数名列表 + 条件体。
priv enum R2Pred {
  PNamed(String)
  PNames(Array[String], Expr)
}

// ========= 数组字面量 =========

///|
fn r2_eval_array(
  ctx : Ctx,
  items : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  // 元素求值:裸范围展开为多项;显式 _ → VMissing(保留位置)
  let elems : Array[Value] = []
  for e in items {
    match r2_array_elem(ctx, e, scope) {
      Err(d) => return Err(d)
      Ok(vs) =>
        for v in vs {
          elems.push(v)
        }
    }
  }
  if elems.length() > 10000 {
    return Err(ctx_diag(ctx, "limit", span, "数组元素总数超过 10000 项上限", ""))
  }
  match r2_rectify(ctx, elems, span) {
    Err(d) => Err(d)
    Ok((data, shape)) => {
      if r2_leaf_count(shape) > 10000L {
        return Err(ctx_diag(ctx, "limit", span, "数组元素总数超过 10000 项上限", ""))
      }
      match r2_unify_level(ctx, data, span, "") {
        Err(d) => Err(d)
        Ok(data2) => Ok(VArray(r2_arraydata_make(data2, shape, ctx.cell)))
      }
    }
  }
}

///|
/// 数组元素求值:裸范围展开为多项(其余恰一个)。
fn r2_array_elem(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Array[Value], Diagnostic] {
  match strip_group(e) {
    ERange(l, r, st, rsp) =>
      match expand_range(ctx, l, r, st, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => {
          let out : Array[Value] = []
          for i in idxs {
            out.push(VInt(i))
          }
          Ok(out)
        }
      }
    EMissing(_) => Ok([VMissing])
    _ =>
      match eval_expr(ctx, e, scope) {
        Err(d) => Err(d)
        Ok(v) => Ok([v])
      }
  }
}

///|
/// 矩形化:嵌套时所有行必须是同形子数组;不齐行报出具体行号。
/// 返回 (数据, 形状)。
fn r2_rectify(
  ctx : Ctx,
  elems : Array[Value],
  span : Span,
) -> Result[(Array[Value], Array[Int32]), Diagnostic] {
  let n = elems.length()
  let mut has_row = false
  for e in elems {
    if e is VArray(_) {
      has_row = true
    }
  }
  if !has_row {
    let shape : Array[Int32] = [n]
    return Ok((elems, shape))
  }
  let mut tail : Array[Int32] = []
  let mut tail_ready = false
  for i, e in elems {
    guard e is VArray(row) else {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "第 \{i + 1} 行是标量,与嵌套行形状不一致",
          "嵌套数组的每行都需是 {…} 子数组",
        ),
      )
    }
    if !tail_ready {
      tail = r2_shape_copy(row.shape)
      tail_ready = true
    } else if !r2_shape_eq(tail, row.shape) {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "第 \{i + 1} 行形状与第 1 行不一致:\{r2_shape_text(row.shape)} 与 \{r2_shape_text(tail)}",
          "",
        ),
      )
    }
  }
  let shape : Array[Int32] = [n]
  for d in tail {
    shape.push(d)
  }
  Ok((elems, shape))
}

///|
/// 数组是同质集合:整棵子树(含嵌套行)的测量量必须同量纲,目标显示单位取
/// 第一个测量量;纯数与非无量纲测量量混排报错;缺测保留。诊断带行号。
priv struct R2DimScan {
  mut key : String?
  mut unit : Array[UnitAtom]
  mut has_plain : Bool
}

///|
fn r2_scan_dims(
  ctx : Ctx,
  vals : Array[Value],
  span : Span,
  loc : String,
  st : R2DimScan,
) -> Result[Unit, Diagnostic] {
  for v in vals {
    match v {
      VMeasure(m) => {
        let k = match unit_dim_key(m.unit) {
          Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
          Ok(k) => k
        }
        match st.key {
          None => {
            st.key = Some(k)
            st.unit = m.unit
          }
          Some(prev) =>
            if prev != k {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "\{loc}数组元素的量纲不一致:\{b_unit_label(st.unit)} 与 \{b_unit_label(m.unit)} 不能同列",
                  "",
                ),
              )
            }
        }
      }
      VInt(_) | VReal(_) => st.has_plain = true
      VArray(_) => {
        // 矩形化保证:从此处起元素皆为行;行号进入诊断前缀
        return r2_scan_rows(ctx, vals, span, loc, st)
      }
      _ => ()
    }
  }
  Ok(())
}

///|
/// 嵌套行扫描:行号进入诊断前缀。
fn r2_scan_rows(
  ctx : Ctx,
  vals : Array[Value],
  span : Span,
  loc : String,
  st : R2DimScan,
) -> Result[Unit, Diagnostic] {
  for i, v in vals {
    match v {
      VArray(row) => {
        let loc2 = "\{loc}第 \{i + 1} 行"
        match r2_scan_dims(ctx, row.data, span, loc2, st) {
          Err(d) => return Err(d)
          Ok(_) => ()
        }
      }
      _ => ()
    }
  }
  Ok(())
}

///|
fn r2_unify_level(
  ctx : Ctx,
  vals : Array[Value],
  span : Span,
  loc : String,
) -> Result[Array[Value], Diagnostic] {
  let st : R2DimScan = { key: None, unit: [], has_plain: false }
  match r2_scan_dims(ctx, vals, span, loc, st) {
    Err(d) => Err(d)
    Ok(_) => {
      // 纯数只能与无量纲测量量共存
      let bad_plain = match st.key {
        Some(k) => k != "" && st.has_plain
        None => false
      }
      if bad_plain {
        let label = match st.key {
          Some(_) => b_unit_label(st.unit)
          None => ""
        }
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{loc}数组元素的量纲不一致:纯数与 \{label} 不能同列",
            "",
          ),
        )
      }
      Ok(r2_apply_units(ctx, vals, st.unit, span))
    }
  }
}

///|
/// 按目标显示单位重写测量量(量纲已由扫描保证一致);嵌套行递归。
fn r2_apply_units(
  ctx : Ctx,
  vals : Array[Value],
  target : Array[UnitAtom],
  span : Span,
) -> Array[Value] {
  let out : Array[Value] = []
  for v in vals {
    match v {
      VMeasure(m) =>
        match m_convert(m, target) {
          Err(_) => out.push(v) // 扫描已保证量纲一致;防御性保留原值
          Ok(m2) => out.push(VMeasure(m2))
        }
      VArray(row) =>
        out.push(
          VArray({
            data: r2_apply_units(ctx, row.data, target, span),
            shape: row.shape,
            row_keys: row.row_keys,
            source: row.source,
            cleared: row.cleared,
            proto: row.proto,
          }),
        )
      other => out.push(other)
    }
  }
  out
}

// ========= 谓词 =========

///|
/// 识别索引实参是否为谓词:
///   - EBinop("->", 模式, 体)(A 合入 EArrow 后直接给参数名列表)
///   - 裸名且解析为公式(命名谓词 a[small])
/// 其余返回 None,按普通索引处理。
fn r2_parse_pred(ctx : Ctx, arg : Expr) -> R2Pred? {
  match strip_group(arg) {
    // A 的箭头谓词:x -> body / {u,v,w} -> body(params 已展平)
    EArrow(names, body, _) => Some(PNames(names, body))
    EBinop(op, pat, body, _) if op == "->" =>
      match r2_pattern_names(ctx, pat, span_of(arg)) {
        Err(_) => None // 模式不合法:交回普通索引路径给出诊断
        Ok(names) => Some(PNames(names, body))
      }
    EVar(n, _) =>
      if resolve_formula(ctx, n) is Some(_) {
        Some(PNamed(n))
      } else {
        None
      }
    _ => None
  }
}

///|
/// 从模式表达式提取参数名:x → ["x"];{u,v,w} → ["u","v","w"];
/// 模式中的 _ 为占位(空名,不绑定)。
fn r2_pattern_names(
  ctx : Ctx,
  pat : Expr,
  span : Span,
) -> Result[Array[String], Diagnostic] {
  match strip_group(pat) {
    EVar(n, _) => {
      if reserved_kind(n) is Some(_) {
        return Err(
          ctx_diag(ctx, "params", span, "谓词变量不能是保留名:\{n}", ""),
        )
      }
      Ok([n])
    }
    EArray(items, _) => {
      let names : Array[String] = []
      for it in items {
        match strip_group(it) {
          EVar(n, _) => {
            if reserved_kind(n) is Some(_) {
              return Err(
                ctx_diag(ctx, "params", span, "谓词变量不能是保留名:\{n}", ""),
              )
            }
            names.push(n)
          }
          EMissing(_) => names.push("")
          _ =>
            return Err(
              ctx_diag(ctx, "params", span, "解构模式需要变量名,如 {u,v,w}", ""),
            )
        }
      }
      Ok(names)
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "谓词模式需要变量名或 {u,v,w} 行解构",
          "",
        ),
      )
  }
}

///|
/// 谓词判定:当前元素是否保留。缺测元素在筛选处已跳过,不会到达。
fn r2_pred_keep(
  ctx : Ctx,
  p : R2Pred,
  item : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[Bool, Diagnostic] {
  match p {
    PNamed(name) => {
      guard resolve_formula(ctx, name) is Some(def) else {
        return Err(ctx_diag(ctx, "undefined", span, "未定义的公式 \{name}", ""))
      }
      if def.params.length() != 1 {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "谓词公式需要恰好一个形参:\{name} 有 \{def.params.length()} 个",
            "",
          ),
        )
      }
      if def.outputs.length() > 0 {
        return Err(
          ctx_diag(ctx, "params", span, "谓词公式不能带回写:\{name}", ""),
        )
      }
      if ctx.depth >= 64 {
        return Err(ctx_diag(ctx, "limit", span, "公式展开深度超过上限 64", ""))
      }
      let s : Map[String, Value] = Map([])
      s[def.params[0]] = item
      ctx.depth += 1
      let r = match def.body {
        SExpr(body) => r2_pred_expr(ctx, body, s)
        SAssign(_, _, _) | SDef(_, _, _, _) | SDecl(_, _, _) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "谓词公式体应为条件表达式:\{name}",
              "",
            ),
          )
      }
      ctx.depth -= 1
      match r {
        Err(d) => Err(d)
        Ok(v) => r2_pred_bool(ctx, v, span)
      }
    }
    PNames(names, body) => {
      let s = scope.copy()
      match r2_bind_names(ctx, names, item, span, s) {
        Err(d) => Err(d)
        Ok(_) =>
          match r2_pred_expr(ctx, body, s) {
            Err(d) => Err(d)
            Ok(v) => r2_pred_bool(ctx, v, span)
          }
      }
    }
  }
}

///|
/// 绑定谓词参数:单参绑当前元素;多参解构当前一维 VArray 行
/// (长度不符报具体诊断);空名占位不绑定。
fn r2_bind_names(
  ctx : Ctx,
  names : Array[String],
  item : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[Unit, Diagnostic] {
  for n in names {
    if n != "" && reserved_kind(n) is Some(_) {
      return Err(
        ctx_diag(ctx, "params", span, "谓词变量不能是保留名:\{n}", ""),
      )
    }
  }
  if names.length() == 1 {
    let n = names[0]
    if n != "" {
      scope[n] = item
    }
    return Ok(())
  }
  guard item is VArray(row) else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "行解构需要子数组元素,得到 \{value_kind(item)}",
        "",
      ),
    )
  }
  if row.shape.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "行解构需要一维子数组,得到形状 \{r2_shape_text(row.shape)}",
        "",
      ),
    )
  }
  if row.data.length() != names.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "解构行长度 \{row.data.length()} 与模式 \{names.length()} 不一致",
        "",
      ),
    )
  }
  for i, n in names {
    if n != "" {
      scope[n] = row.data[i]
    }
  }
  Ok(())
}

///|
fn r2_pred_bool(ctx : Ctx, v : Value, span : Span) -> Result[Bool, Diagnostic] {
  match v {
    VBool(b) => Ok(b)
    VMissing =>
      Err(ctx_diag(ctx, "params", span, "谓词结果为缺测,条件必须是布尔值", ""))
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "谓词必须返回布尔值,得到 \{value_kind(v)}",
          "",
        ),
      )
  }
}

///|
/// 谓词条件求值:比较链与逻辑运算就地实现(可换算量纲比较,&&/|| 短路);
/// 其余表达式交给通用求值,结果必须是布尔。A 的 EArrow/ECompare 语义
/// 以参数名列表 + 条件体传入,此处覆盖常见形状并保持健壮。
fn r2_pred_expr(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(e) {
    EBool(b, _) => Ok(VBool(b))
    ECompare(operands, ops, span) =>
      match r2_compare_chain(ctx, operands, ops, span, scope) {
        Err(d) => Err(d)
        Ok(b) => Ok(VBool(b))
      }
    EEq(l, r, span) => r2_compare_binop(ctx, l, r, "==", span, scope)
    ENot(x, span) =>
      match r2_pred_expr(ctx, x, scope) {
        Err(d) => Err(d)
        Ok(v) =>
          match r2_pred_bool(ctx, v, span) {
            Err(d) => Err(d)
            Ok(b) => Ok(VBool(!b))
          }
      }
    EBinop(op, l, r, span) => {
      if op == "&&" || op == "and" {
        r2_pred_and(ctx, l, r, span, scope)
      } else if op == "||" || op == "or" {
        r2_pred_or(ctx, l, r, span, scope)
      } else if op == "xor" {
        r2_pred_xor2(ctx, l, r, span, scope)
      } else if op == "<" ||
        op == "<=" ||
        op == ">" ||
        op == ">=" ||
        op == "==" ||
        op == "!=" {
        // 兼容简单比较被编码为二元节点
        r2_compare_binop(ctx, l, r, op, span, scope)
      } else {
        r2_pred_general(ctx, e, scope, span)
      }
    }
    ECall(name, args, span) => {
      if args.length() == 1 && ascii_eq_ci(name, "not") {
        match r2_pred_expr(ctx, args[0], scope) {
          Err(d) => Err(d)
          Ok(v) =>
            match r2_pred_bool(ctx, v, span) {
              Err(d) => Err(d)
              Ok(b) => Ok(VBool(!b))
            }
        }
      } else if args.length() == 2 &&
        (ascii_eq_ci(name, "xor") || ascii_eq_ci(name, "and") || ascii_eq_ci(name, "or")) {
        let l = args[0]
        let r = args[1]
        if ascii_eq_ci(name, "xor") {
          r2_pred_xor2(ctx, l, r, span, scope)
        } else if ascii_eq_ci(name, "and") {
          r2_pred_and(ctx, l, r, span, scope)
        } else {
          r2_pred_or(ctx, l, r, span, scope)
        }
      } else {
        r2_pred_general(ctx, e, scope, span)
      }
    }
    _ => r2_pred_general(ctx, e, scope, span_of(e))
  }
}

///|
fn r2_pred_general(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  match eval_expr(ctx, e, scope) {
    Err(d) => Err(d)
    Ok(v) =>
      match v {
        VBool(_) => Ok(v)
        VMissing =>
          Err(ctx_diag(ctx, "params", span, "条件结果为缺测,条件必须是布尔值", ""))
        _ =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "条件必须是布尔值,得到 \{value_kind(v)}",
              "",
            ),
          )
      }
  }
}

///|
fn r2_pred_and(
  ctx : Ctx,
  l : Expr,
  r : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match r2_pred_expr(ctx, l, scope) {
    Err(d) => Err(d)
    Ok(lv) =>
      match r2_pred_bool(ctx, lv, span_of(l)) {
        Err(d) => Err(d)
        Ok(false) => Ok(VBool(false)) // 短路
        Ok(true) =>
          match r2_pred_expr(ctx, r, scope) {
            Err(d) => Err(d)
            Ok(rv) =>
              match r2_pred_bool(ctx, rv, span_of(r)) {
                Err(d) => Err(d)
                Ok(b) => Ok(VBool(b))
              }
          }
      }
  }
}

///|
fn r2_pred_or(
  ctx : Ctx,
  l : Expr,
  r : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match r2_pred_expr(ctx, l, scope) {
    Err(d) => Err(d)
    Ok(lv) =>
      match r2_pred_bool(ctx, lv, span_of(l)) {
        Err(d) => Err(d)
        Ok(true) => Ok(VBool(true)) // 短路
        Ok(false) =>
          match r2_pred_expr(ctx, r, scope) {
            Err(d) => Err(d)
            Ok(rv) =>
              match r2_pred_bool(ctx, rv, span_of(r)) {
                Err(d) => Err(d)
                Ok(b) => Ok(VBool(b))
              }
          }
      }
  }
}

///|
fn r2_pred_xor2(
  ctx : Ctx,
  l : Expr,
  r : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match r2_pred_expr(ctx, l, scope) {
    Err(d) => Err(d)
    Ok(lv) =>
      match r2_pred_bool(ctx, lv, span_of(l)) {
        Err(d) => Err(d)
        Ok(lb) =>
          match r2_pred_expr(ctx, r, scope) {
            Err(d) => Err(d)
            Ok(rv) =>
              match r2_pred_bool(ctx, rv, span_of(r)) {
                Err(d) => Err(d)
                Ok(rb) => Ok(VBool(lb != rb))
              }
          }
      }
  }
}

///|
/// 比较链:相邻关系合取;每个操作数只求值一次;量纲需一致(同量纲的
/// 不同单位已折算到规范单位)。方向规则由解析层负责。
fn r2_compare_chain(
  ctx : Ctx,
  operands : Array[Expr],
  ops : Array[String],
  span : Span,
  scope : Map[String, Value],
) -> Result[Bool, Diagnostic] {
  if operands.length() < 2 || ops.length() != operands.length() - 1 {
    return Err(ctx_diag(ctx, "syntax", span, "比较链形状不正确", ""))
  }
  for op in ops {
    if !(op == "<" ||
      op == "<=" ||
      op == ">" ||
      op == ">=" ||
      op == "==" ||
      op == "!=") {
      return Err(ctx_diag(ctx, "syntax", span, "未知的比较符 \{op}", ""))
    }
  }
  let vals : Array[Value] = []
  for op_e in operands {
    match eval_expr(ctx, op_e, scope) {
      Err(d) => return Err(d)
      Ok(v) => vals.push(v)
    }
  }
  for k in 0..<ops.length() {
    match r2_values_compare(ctx, vals[k], vals[k + 1], span) {
      Err(d) => return Err(d)
      Ok(c) => {
        let ok = match ops[k] {
          "<" => c < 0
          "<=" => c <= 0
          ">" => c > 0
          ">=" => c >= 0
          "==" => c == 0
          _ => c != 0
        }
        if !ok {
          return Ok(false)
        }
      }
    }
  }
  Ok(true)
}

///|
fn r2_compare_binop(
  ctx : Ctx,
  l : Expr,
  r : Expr,
  op : String,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match eval_expr(ctx, l, scope) {
    Err(d) => Err(d)
    Ok(lv) =>
      match eval_expr(ctx, r, scope) {
        Err(d) => Err(d)
        Ok(rv) =>
          match r2_values_compare(ctx, lv, rv, span) {
            Err(d) => Err(d)
            Ok(c) => {
              let b = match op {
                "<" => c < 0
                "<=" => c <= 0
                ">" => c > 0
                ">=" => c >= 0
                "==" => c == 0
                _ => c != 0
              }
              Ok(VBool(b))
            }
          }
      }
  }
}

///|
/// 数值/测量比较:-1/0/1;量纲需一致;缺测与布尔不能比较。
fn r2_values_compare(
  ctx : Ctx,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Int32, Diagnostic] {
  let ma = match r2_as_measure(ctx, a, span) {
    Err(d) => return Err(d)
    Ok(m) => m
  }
  let mb = match r2_as_measure(ctx, b, span) {
    Err(d) => return Err(d)
    Ok(m) => m
  }
  let ka = match unit_dim_key(ma.unit) {
    Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
    Ok(k) => k
  }
  let kb = match unit_dim_key(mb.unit) {
    Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
    Ok(k) => k
  }
  if ka != kb {
    return Err(
      ctx_diag(
        ctx,
        "dimension",
        span,
        "量纲不一致:\{b_unit_label(ma.unit)} 与 \{b_unit_label(mb.unit)} 不能比较",
        "",
      ),
    )
  }
  if ma.center_canonical < mb.center_canonical {
    Ok(-1)
  } else if ma.center_canonical == mb.center_canonical {
    Ok(0)
  } else {
    Ok(1)
  }
}

///|
fn r2_as_measure(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[Measure, Diagnostic] {
  match v {
    VMeasure(m) => Ok(m)
    VInt(i) =>
      match measure_make_plain(i.to_double(), [], "") {
        Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
        Ok(m) => Ok(m)
      }
    VReal(d) =>
      match measure_make_plain(d, [], "") {
        Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
        Ok(m) => Ok(m)
      }
    VMissing => Err(ctx_diag(ctx, "params", span, "缺测不能参与比较", ""))
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "比较需要数值或测量量,得到 \{value_kind(v)}",
          "",
        ),
      )
  }
}

// ========= 索引 =========

///|
/// 名称后接 [..] 的入口:数组/迭代器/解的索引;旧语义(非公式不能调用)
/// 对其余已定义名称保持不变。
fn r2_eval_name_index(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let v : Value? = match scope.get(name) {
    Some(v) => Some(v)
    None => ctx.env.get(name)
  }
  match v {
    None => Err(ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""))
    Some(VArray(_)) | Some(VIter(_)) =>
      match v {
        Some(av) => r2_index_value(ctx, av, args, span, scope)
        None => Err(ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""))
      }
    Some(VSolution(sol)) => r2_solution_index(ctx, sol, args, span)
    Some(_) =>
      // 旧语义保留:非公式的已定义名称不能"调用"
      Err(ctx_diag(ctx, "params", span, "\{name} 不是公式,不能调用", ""))
  }
}

///|
/// s[x]:按变量名取解分量(C 保证 vars 带 name/value/state)。
fn r2_solution_index(
  ctx : Ctx,
  sol : SolutionData,
  args : Array[Expr],
  span : Span,
) -> Result[Value, Diagnostic] {
  if args.length() != 1 {
    return Err(
      ctx_diag(ctx, "params", span, "解索引需要一个变量名,如 s[x]", ""),
    )
  }
  let n = match strip_group(args[0]) {
    EVar(n, _) => n
    _ =>
      return Err(
        ctx_diag(ctx, "params", span_of(args[0]), "解索引需要变量名,如 s[x]", ""),
      )
  }
  for item in sol.vars {
    if item.name == n {
      return Ok(item.value)
    }
  }
  let names : Array[String] = []
  for item in sol.vars {
    names.push(item.name)
  }
  let avail = names.join(", ")
  Err(
    ctx_diag(
      ctx,
      "params",
      span,
      "解中没有变量 \{n},可用:\{avail}",
      "",
    ),
  )
}

///|
/// 后缀/链式索引 b[2][3]、(1..12)[i -> …]、{1,2,3}[2]。
fn r2_eval_index(
  ctx : Ctx,
  base : Expr,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  // 裸范围作基:物化为数组(行键 = 位置字符串)
  match strip_group(base) {
    ERange(l, r, st, rsp) => {
      let src = expr_to_src(base)
      let av = match r2_range_array(ctx, l, r, st, rsp, src, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      return r2_index_value(ctx, av, args, span, scope)
    }
    _ => ()
  }
  match eval_expr(ctx, base, scope) {
    Err(d) => Err(d)
    Ok(v) =>
      match v {
        VArray(_) | VIter(_) | VMissing => r2_index_value(ctx, v, args, span, scope)
        _ =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{value_kind(v)} 值不能继续索引",
              "",
            ),
          )
      }
  }
}

///|
/// 范围物化为一维数组(元素 VInt;行键 = 位置字符串)。
fn r2_range_array(
  ctx : Ctx,
  l : Expr,
  r : Expr,
  st : Expr?,
  rsp : Span,
  src : String,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match expand_range(ctx, l, r, st, rsp, scope) {
    Err(d) => Err(d)
    Ok(idxs) => {
      let data : Array[Value] = []
      for i in idxs {
        data.push(VInt(i))
      }
      let shape : Array[Int32] = [data.length()]
      Ok(VArray(r2_arraydata_make(data, shape, src)))
    }
  }
}

///|
/// 逐轴索引:每个实参消耗一轴;实参用尽后剩余轴保持(子数组);
/// 缺测位置在链式访问中传播缺测。
fn r2_index_value(
  ctx : Ctx,
  v : Value,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let mut cur = v
  for i, arg in args {
    match cur {
      VMissing => return Ok(VMissing)
      VArray(_) | VIter(_) =>
        match r2_index_axis(ctx, cur, arg, span, scope) {
          Err(d) => return Err(d)
          Ok(next) => cur = next
        }
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "第 \{i + 1} 个索引前已是标量(\{value_kind(cur)}),不能继续索引",
            "",
          ),
        )
    }
  }
  Ok(cur)
}

///|
fn r2_index_axis(
  ctx : Ctx,
  cur : Value,
  arg : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match cur {
    VArray(a) => r2_array_index_axis(ctx, a, arg, span, scope)
    VIter(it) => r2_iter_index_axis(ctx, it, arg, span, scope)
    _ =>
      Err(ctx_diag(ctx, "params", span, "该值不支持索引", ""))
  }
}

///|
/// 迭代器快照的整数位置索引(选集请先物化数组或用 each)。
fn r2_iter_index_axis(
  ctx : Ctx,
  it : IterState,
  arg : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match eval_expr(ctx, arg, scope) {
    Err(d) => Err(d)
    Ok(VInt(i)) => {
      let n = it.items.length()
      if i < 1L || i > n.to_int64() {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "索引 \{i} 超出迭代器范围 1..\{n}",
            "",
          ),
        )
      }
      let k = (i - 1L).to_int()
      Ok(it.items[k].value)
    }
    Ok(_) =>
      Err(ctx_diag(ctx, "params", span, "迭代器索引需要整数位置", ""))
  }
}

///|
/// 数组单轴索引:谓词筛选 / 裸范围区间 / 整数位置。
fn r2_array_index_axis(
  ctx : Ctx,
  a : ArrayData,
  arg : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match r2_parse_pred(ctx, arg) {
    Some(p) => return r2_array_filter(ctx, a, p, span, scope)
    None => ()
  }
  match strip_group(arg) {
    ERange(l, r, st, rsp) =>
      return match expand_range(ctx, l, r, st, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => r2_array_take(ctx, a, idxs, span)
      }
    _ => ()
  }
  match eval_expr(ctx, arg, scope) {
    Err(d) => Err(d)
    Ok(VInt(i)) => {
      let n = a.shape[0]
      if n == 0 {
        return Err(ctx_diag(ctx, "params", span, "数组为空,无法索引", ""))
      }
      if i < 1L || i > n.to_int64() {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "索引 \{i} 超出范围 1..\{n}",
            "",
          ),
        )
      }
      Ok(a.data[(i - 1L).to_int()])
    }
    Ok(VMissing) => Err(ctx_diag(ctx, "params", span, "缺测不能作为索引", ""))
    Ok(_) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "索引必须是整数位置、区间或谓词",
          "",
        ),
      )
  }
}

///|
/// 位置列表选取(区间展开):越界报错;键保留原行键,位置重排。
fn r2_array_take(
  ctx : Ctx,
  a : ArrayData,
  idxs : Array[Int64],
  span : Span,
) -> Result[Value, Diagnostic] {
  let n = a.shape[0].to_int64()
  for i in idxs {
    if i < 1L || i > n {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "区间索引 \{i} 超出范围 1..\{a.shape[0]}",
          "",
        ),
      )
    }
  }
  let data : Array[Value] = []
  let keys : Array[String] = []
  for i in idxs {
    let k = (i - 1L).to_int()
    data.push(a.data[k])
    keys.push(a.row_keys[k])
  }
  let shape : Array[Int32] = [data.length()]
  for k in 1..<a.shape.length() {
    shape.push(a.shape[k])
  }
  Ok(
    VArray({
      data,
      shape,
      row_keys: keys,
      source: a.source,
      cleared: false,
      proto: None,
    }),
  )
}

///|
/// 谓词筛选:保持原顺序与原行键;缺测元素不参与筛选(不调用谓词)。
fn r2_array_filter(
  ctx : Ctx,
  a : ArrayData,
  p : R2Pred,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let data : Array[Value] = []
  let keys : Array[String] = []
  for i in 0..<a.data.length() {
    let item = a.data[i]
    if item is VMissing {
      continue
    }
    match r2_pred_keep(ctx, p, item, span, scope) {
      Err(d) => return Err(d)
      Ok(true) => {
        data.push(item)
        keys.push(a.row_keys[i])
      }
      Ok(false) => ()
    }
  }
  let shape : Array[Int32] = [data.length()]
  for k in 1..<a.shape.length() {
    shape.push(a.shape[k])
  }
  Ok(
    VArray({
      data,
      shape,
      row_keys: keys,
      source: a.source,
      cleared: false,
      proto: None,
    }),
  )
}

// ========= 属性 =========

///|
/// .len / .shape 只读;.clear 仅可写变量(env 名,通过 AST base EVar 识别)。
fn r2_eval_property(
  ctx : Ctx,
  base : Expr,
  property : String,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(base) {
    EVar(name, _) => {
      // 局部名(迭代/形参)优先:只读属性可用,clear 拒绝
      match scope.get(name) {
        Some(v) =>
          match property {
            "len" => r2_prop_len(ctx, v, name, span)
            "shape" => r2_prop_shape(ctx, v, name, span)
            "clear" =>
              Err(
                ctx_diag(
                  ctx,
                  "params",
                  span,
                  ".clear 只能作用于可写变量:\{name} 是局部名",
                  "",
                ),
              )
            _ => r2_prop_unknown(ctx, property, span)
          }
        None =>
          match ctx.env.get(name) {
            Some(v) => r2_property_on(ctx, name, v, property, span)
            None => {
              if ctx.formulas.get(name) is Some(_) {
                Err(
                  ctx_diag(
                    ctx,
                    "params",
                    span,
                    "\{name} 是公式,没有属性 .\{property}",
                    "",
                  ),
                )
              } else {
                Err(ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""))
              }
            }
          }
      }
    }
    _ =>
      // 非裸名基(如 b[1].len):只读属性可用;clear 拒绝
      match property {
        "clear" =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              ".clear 只能作用于可写变量",
              "先把数组赋给变量,如 a = {…} 后写 a.clear",
            ),
          )
        "len" | "shape" =>
          match eval_expr(ctx, base, scope) {
            Err(d) => Err(d)
            Ok(v) => r2_property_read(ctx, v, property, span)
          }
        _ => r2_prop_unknown(ctx, property, span)
      }
  }
}

///|
fn r2_property_on(
  ctx : Ctx,
  name : String,
  v : Value,
  property : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  match property {
    "len" => r2_prop_len(ctx, v, name, span)
    "shape" => r2_prop_shape(ctx, v, name, span)
    "clear" => r2_prop_clear(ctx, name, v, span)
    _ => r2_prop_unknown(ctx, property, span)
  }
}

///|
fn r2_property_read(
  ctx : Ctx,
  v : Value,
  property : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  match property {
    "len" => r2_prop_len(ctx, v, "该值", span)
    "shape" => r2_prop_shape(ctx, v, "该值", span)
    _ => r2_prop_unknown(ctx, property, span)
  }
}

///|
fn r2_prop_len(
  ctx : Ctx,
  v : Value,
  name : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  match r2_array_len(v) {
    None =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name}(\{value_kind(v)})没有属性 .len",
          "",
        ),
      )
    Some(n) => Ok(VInt(n.to_int64()))
  }
}

///|
fn r2_prop_shape(
  ctx : Ctx,
  v : Value,
  name : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  match r2_array_shape(v) {
    None =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name}(\{value_kind(v)})没有属性 .shape",
          "",
        ),
      )
    Some(shape) => {
      let items : Array[Value] = []
      for d in shape {
        items.push(VInt(d.to_int64()))
      }
      Ok(VSeq(items))
    }
  }
}

///|
fn r2_prop_unknown(ctx : Ctx, property : String, span : Span) -> Result[Value, Diagnostic] {
  Err(
    ctx_diag(
      ctx,
      "params",
      span,
      "未知属性 .\{property}(支持 .len/.shape/.clear)",
      "",
    ),
  )
}

///|
/// .clear:清空可写变量数组的首轴;保留元素类型/单位/尾形状(原型存 proto);
/// 新建 ArrayData 写回 env,其他名字引用的旧数组不受影响。
fn r2_prop_clear(
  ctx : Ctx,
  name : String,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  guard v is VArray(a) else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "只有数组支持 .clear:\{name} 是 \{value_kind(v)}",
        "",
      ),
    )
  }
  if a.cleared {
    return Err(
      ctx_diag(ctx, "params", span, "数组 \{name} 已清空", "重新赋值可恢复内容"),
    )
  }
  let shape : Array[Int32] = [0]
  for k in 1..<a.shape.length() {
    shape.push(a.shape[k])
  }
  let cleared : ArrayData = {
    data: [],
    shape,
    row_keys: [],
    source: a.source,
    cleared: true,
    proto: Some(VArray(a)),
  }
  let out = VArray(cleared)
  ctx.env[name] = out
  Ok(out)
}

// ========= 迭代器 =========

///|
/// n in collection → VIter(可复用快照):范围或集合(数组/旧序列);
/// 迭代已有迭代器时重建绑定名(body 引用名与书写一致)。
fn r2_eval_iter(
  ctx : Ctx,
  name : String,
  collection : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if reserved_kind(name) is Some(kind) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{name} 是保留的\{kind}名,不能作迭代变量",
        "",
      ),
    )
  }
  match strip_group(collection) {
    ERange(l, r, st, rsp) =>
      match expand_range(ctx, l, r, st, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => {
          let items : Array[IterItem] = []
          let mut pos : Int32 = 1
          for i in idxs {
            items.push({ value: VInt(i), key: pos.to_string(), position: pos })
            pos += 1
          }
          Ok(VIter({ name, items, source: expr_to_src(strip_group(collection)) }))
        }
      }
    _ =>
      match eval_expr(ctx, collection, scope) {
        Err(d) => Err(d)
        Ok(VArray(a)) => {
          let items : Array[IterItem] = []
          for i in 0..<a.data.length() {
            items.push({
              value: a.data[i],
              key: a.row_keys[i],
              position: i + 1,
            })
          }
          Ok(VIter({ name, items, source: expr_to_src(strip_group(collection)) }))
        }
        Ok(VSeq(seq)) => {
          let items : Array[IterItem] = []
          for i, v in seq {
            items.push({ value: v, key: (i + 1).to_string(), position: i + 1 })
          }
          Ok(VIter({ name, items, source: expr_to_src(strip_group(collection)) }))
        }
        Ok(VIter(prev)) => Ok(VIter({ name, items: prev.items, source: prev.source }))
        Ok(other) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "in 后面需要范围或集合,得到 \{value_kind(other)}",
              "试试 n in 1..4 或 v in a",
            ),
          )
      }
  }
}

///|
/// each[体, 迭代器]:顺序求值;绑定仅存于每轮复制的局部 scope,不泄漏、
/// 不写 env;迭代器是快照,不消耗,可重复使用;每轮 serial 唯一保持
/// 测量源独立。旧 each 三参数形式不受影响。
fn r2_eval_each_iter(
  ctx : Ctx,
  body : Expr,
  iter : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  guard iter is VIter(it) else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "each 的第二参需要迭代器(n in …)",
        "试试 each[v^2, v in a]",
      ),
    )
  }
  if it.items.length() > 10000 {
    return Err(ctx_diag(ctx, "limit", span, "遍历展开超过 10000 项上限", ""))
  }
  let values : Array[Value] = []
  let mut failed : Diagnostic? = None
  let mut failed_item = 0
  for idx, item in it.items {
    let s = scope.copy()
    s[it.name] = item.value
    // 占位索引:让测量源带轮次后缀(唯一);空名不会被任何标识符读到
    ctx.indexes.push(("", item.position.to_int64()))
    ctx.serial += 1
    let r = eval_expr(ctx, body, s)
    let _ = ctx.indexes.pop()
    match r {
      Ok(v) => values.push(v)
      Err(d) => {
        failed = Some(d)
        failed_item = idx + 1
        break
      }
    }
  }
  match failed {
    None => Ok(VSeq(values))
    Some(d) => {
      if it.items.length() > 1 {
        let hint = if d.hint.length() > 0 {
          "\{d.hint};第 \{failed_item} 项"
        } else {
          "第 \{failed_item} 项"
        }
        Err({
          code: d.code,
          cell: d.cell,
          line: d.line,
          col_start: d.col_start,
          col_end: d.col_end,
          message: d.message,
          hint,
        })
      } else {
        Err(d)
      }
    }
  }
}

// ========= 数组二元运算接线(供 lead 在 interp 接入) =========

///|
/// 接线点:在 binop_vals 顶部插入
///   match r2_try_array_binop(ctx, op, a, b, span) { Some(r) => return r; None => () }
/// 仅当至少一侧是 VArray 才接管;VSeq/VSeq 等旧路径一律 None,旧逐项规则不变。
/// 语义:VArray+VArray 仅 "+" 沿首轴拼接(尾形状一致、元素量纲兼容自动换算、
/// 保留测量误差来源);其余运算同形逐项;VArray 与标量广播逐项;VMissing 传播。
fn r2_try_array_binop(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic]? {
  match (a, b) {
    (VArray(x), VArray(y)) =>
      if op == "+" {
        Some(r2_array_concat(ctx, x, y, span))
      } else {
        Some(r2_array_zip(ctx, op, x, y, span))
      }
    (VArray(x), _) => Some(r2_array_bcast(ctx, op, x, b, false, span))
    (_, VArray(y)) => Some(r2_array_bcast(ctx, op, y, a, true, span))
    _ => None
  }
}

///|
/// 沿首轴拼接:尾形状一致;对应元素量纲兼容自动换算(目标单位取左侧);
/// 拼接新建连续位置(行键重排 1..n+m);测量误差来源保留。
fn r2_array_concat(
  ctx : Ctx,
  x : ArrayData,
  y : ArrayData,
  span : Span,
) -> Result[Value, Diagnostic] {
  if x.shape.length() != y.shape.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "数组维数不同:\{r2_shape_text(x.shape)} 与 \{r2_shape_text(y.shape)} 不能拼接",
        "",
      ),
    )
  }
  for k in 1..<x.shape.length() {
    if x.shape[k] != y.shape[k] {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "数组尾形状不一致:\{r2_shape_text(x.shape)} 与 \{r2_shape_text(y.shape)} 拼接要求除首轴外形状相同",
          "",
        ),
      )
    }
  }
  let ydata : Array[Value] = []
  for i in 0..<y.data.length() {
    // 换算目标:左侧对应位置元素(一维时逐位,超出取首元素)
    let tmpl : Value = if x.data.length() == 0 {
      VMissing
    } else if i < x.data.length() {
      x.data[i]
    } else {
      x.data[0]
    }
    match r2_convert_like(ctx, tmpl, y.data[i], span) {
      Err(d) => return Err(d)
      Ok(v) => ydata.push(v)
    }
  }
  let data : Array[Value] = []
  for v in x.data {
    data.push(v)
  }
  for v in ydata {
    data.push(v)
  }
  let shape : Array[Int32] = [data.length()]
  for k in 1..<x.shape.length() {
    shape.push(x.shape[k])
  }
  Ok(VArray(r2_arraydata_make(data, shape, x.source)))
}

///|
/// 把 v 中与模板对应位置的测量量换算到模板的显示单位(递归);
/// 纯数模板只接受纯数或无量纲测量量;缺测原样保留。
fn r2_convert_like(
  ctx : Ctx,
  tmpl : Value,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match tmpl {
    VMissing => Ok(v)
    VArray(rx) => {
      guard v is VArray(ry) else {
        return Err(
          ctx_diag(ctx, "params", span, "拼接位置形状不一致:子数组与标量", ""),
        )
      }
      if !r2_shape_eq(rx.shape, ry.shape) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "拼接位置形状不一致:\{r2_shape_text(rx.shape)} 与 \{r2_shape_text(ry.shape)}",
            "",
          ),
        )
      }
      let out : Array[Value] = []
      for i in 0..<ry.data.length() {
        match r2_convert_like(ctx, rx.data[i], ry.data[i], span) {
          Err(d) => return Err(d)
          Ok(c) => out.push(c)
        }
      }
      Ok(
        VArray({
          data: out,
          shape: rx.shape,
          row_keys: rx.row_keys,
          source: rx.source,
          cleared: false,
          proto: None,
        }),
      )
    }
    VMeasure(tm) =>
      match v {
        VMissing => Ok(VMissing)
        VMeasure(vm) =>
          match m_convert(vm, tm.unit) {
            Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
            Ok(m2) => Ok(VMeasure(m2))
          }
        VInt(_) | VReal(_) =>
          Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "量纲不一致:拼接位置需要 \{b_unit_label(tm.unit)},得到纯数",
              "",
            ),
          )
        _ =>
          Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "量纲不一致:拼接位置需要 \{b_unit_label(tm.unit)}",
              "",
            ),
          )
      }
    _ =>
      // 纯数模板:接受纯数;测量量须可折算为无量纲;缺测保留
      match v {
        VMissing => Ok(VMissing)
        VMeasure(vm) =>
          match m_convert(vm, []) {
            Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
            Ok(m2) => Ok(VMeasure(m2))
          }
        VArray(_) =>
          Err(ctx_diag(ctx, "params", span, "拼接位置形状不一致:标量与子数组", ""))
        _ => Ok(v)
      }
  }
}

///|
/// 同形数组逐项运算(非 "+" 运算);形状必须一致;行键取左侧。
fn r2_array_zip(
  ctx : Ctx,
  op : String,
  x : ArrayData,
  y : ArrayData,
  span : Span,
) -> Result[Value, Diagnostic] {
  if !r2_shape_eq(x.shape, y.shape) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "数组形状不一致:\{r2_shape_text(x.shape)} 与 \{r2_shape_text(y.shape)} 不能逐项运算",
        "",
      ),
    )
  }
  match r2_zip_data(ctx, op, x.data, y.data, span) {
    Err(d) => Err(d)
    Ok(data) =>
      Ok(
        VArray({
          data,
          shape: x.shape,
          row_keys: x.row_keys,
          source: x.source,
          cleared: false,
          proto: None,
        }),
      )
  }
}

///|
fn r2_zip_data(
  ctx : Ctx,
  op : String,
  xs : Array[Value],
  ys : Array[Value],
  span : Span,
) -> Result[Array[Value], Diagnostic] {
  let out : Array[Value] = []
  for i in 0..<xs.length() {
    let xv = xs[i]
    let yv = ys[i]
    let missing = xv is VMissing || yv is VMissing
    if missing {
      out.push(VMissing)
    } else {
      match (xv, yv) {
        (VArray(rx), VArray(ry)) =>
          match r2_zip_data(ctx, op, rx.data, ry.data, span) {
            Err(d) => return Err(d)
            Ok(rd) =>
              out.push(
                VArray({
                  data: rd,
                  shape: rx.shape,
                  row_keys: rx.row_keys,
                  source: rx.source,
                  cleared: false,
                  proto: None,
                }),
              )
          }
        _ =>
          match binop_vals(ctx, op, xv, yv, span) {
            Err(d) => return Err(d)
            Ok(v) => out.push(v)
          }
      }
    }
  }
  Ok(out)
}

///|
/// 数组与标量广播:元素逐项运算;缺测标量 → 全缺测(形状保留);
/// 形状/行键保留;swapped=true 表示标量在运算符左侧。
fn r2_array_bcast(
  ctx : Ctx,
  op : String,
  arr : ArrayData,
  scalar : Value,
  swapped : Bool,
  span : Span,
) -> Result[Value, Diagnostic] {
  if scalar is VMissing {
    return Ok(
      VArray({
        data: r2_missing_like(arr.data),
        shape: arr.shape,
        row_keys: arr.row_keys,
        source: arr.source,
        cleared: arr.cleared,
        proto: None,
      }),
    )
  }
  match scalar {
    VInt(_) | VReal(_) | VMeasure(_) => ()
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "数组运算只支持标量广播,得到 \{value_kind(scalar)}",
          "",
        ),
      )
  }
  match r2_bcast_data(ctx, op, arr.data, scalar, swapped, span) {
    Err(d) => Err(d)
    Ok(data) =>
      Ok(
        VArray({
          data,
          shape: arr.shape,
          row_keys: arr.row_keys,
          source: arr.source,
          cleared: arr.cleared,
          proto: None,
        }),
      )
  }
}

///|
fn r2_bcast_data(
  ctx : Ctx,
  op : String,
  items : Array[Value],
  scalar : Value,
  swapped : Bool,
  span : Span,
) -> Result[Array[Value], Diagnostic] {
  let out : Array[Value] = []
  for it in items {
    match it {
      VMissing => out.push(VMissing)
      VArray(row) =>
        match r2_bcast_data(ctx, op, row.data, scalar, swapped, span) {
          Err(d) => return Err(d)
          Ok(rd) =>
            out.push(
              VArray({
                data: rd,
                shape: row.shape,
                row_keys: row.row_keys,
                source: row.source,
                cleared: row.cleared,
                proto: None,
              }),
            )
        }
      _ => {
        let pair = if swapped { (scalar, it) } else { (it, scalar) }
        match binop_vals(ctx, op, pair.0, pair.1, span) {
          Err(d) => return Err(d)
          Ok(v) => out.push(v)
        }
      }
    }
  }
  Ok(out)
}

///|
/// 缺测标量广播:形状与嵌套行结构保留,叶子全部置缺测。
fn r2_missing_like(items : Array[Value]) -> Array[Value] {
  let out : Array[Value] = []
  for it in items {
    match it {
      VArray(row) =>
        out.push(
          VArray({
            data: r2_missing_like(row.data),
            shape: row.shape,
            row_keys: row.row_keys,
            source: row.source,
            cleared: row.cleared,
            proto: None,
          }),
        )
      _ => out.push(VMissing)
    }
  }
  out
}

///|
/// 接线点:在 neg_vals 顶部插入
///   match r2_try_array_neg(ctx, v, span) { Some(r) => return r; None => () }
/// VArray 逐元素取负(缺测保留);其余值返回 None 走旧路径。
fn r2_try_array_neg(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic]? {
  match v {
    VArray(a) =>
      match r2_neg_data(ctx, a.data, span) {
        Err(d) => Some(Err(d))
        Ok(data) =>
          Some(
            Ok(
              VArray({
                data,
                shape: a.shape,
                row_keys: a.row_keys,
                source: a.source,
                cleared: a.cleared,
                proto: None,
              }),
            ),
          )
      }
    _ => None
  }
}

///|
fn r2_neg_data(
  ctx : Ctx,
  items : Array[Value],
  span : Span,
) -> Result[Array[Value], Diagnostic] {
  let out : Array[Value] = []
  for it in items {
    match it {
      VMissing => out.push(VMissing)
      VArray(row) =>
        match r2_neg_data(ctx, row.data, span) {
          Err(d) => return Err(d)
          Ok(rd) =>
            out.push(
              VArray({
                data: rd,
                shape: row.shape,
                row_keys: row.row_keys,
                source: row.source,
                cleared: row.cleared,
                proto: None,
              }),
            )
        }
      _ =>
        match neg_vals(ctx, it, span) {
          Err(d) => return Err(d)
          Ok(v) => out.push(v)
        }
    }
  }
  Ok(out)
}

// ========= 冻结的读取入口(保持不变) =========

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

// ======================= 数组数据辅助构造/读取(原 r2_array_types) =======================

// ---- 以下为 B 的辅助构造/读取函数(包内可见;D 表格/scatter 与 C 求解
// 通过这些入口消费 ArrayData/IterState,不要直接拼装字段) ----

///|
/// 首轴位置行键 "1".."n"(构造时按位置;筛选/索引/迭代保留原键,
/// 重复域值以 position 区分,key 恒为构造时的原始位置字符串)。
fn r2_pos_keys(n : Int32) -> Array[String] {
  let out : Array[String] = []
  let mut i : Int32 = 1
  while i <= n {
    out.push(i.to_string())
    i += 1
  }
  out
}

///|
fn r2_shape_copy(shape : Array[Int32]) -> Array[Int32] {
  let out : Array[Int32] = []
  for d in shape {
    out.push(d)
  }
  out
}

///|
fn r2_shape_eq(a : Array[Int32], b : Array[Int32]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i in 0..<a.length() {
    if a[i] != b[i] {
      return false
    }
  }
  true
}

///|
/// 形状显示文本:一维 "3",二维 "2×3"。
fn r2_shape_text(shape : Array[Int32]) -> String {
  let parts : Array[String] = []
  for d in shape {
    parts.push(d.to_string())
  }
  if parts.length() == 0 {
    "0"
  } else {
    parts.join("×")
  }
}

///|
/// 标准构造:行键 = 位置字符串,未清空,无原型。
fn r2_arraydata_make(
  data : Array[Value],
  shape : Array[Int32],
  source : String,
) -> ArrayData {
  let n : Int32 = if shape.length() > 0 { shape[0] } else { 0 }
  {
    data,
    shape,
    row_keys: r2_pos_keys(n),
    source,
    cleared: false,
    proto: None,
  }
}

///|
/// 首轴长度:VArray 取 shape[0];VSeq(旧序列)/VIter 快照取元素数;
/// 其他值返回 None。
fn r2_array_len(v : Value) -> Int32? {
  match v {
    VArray(a) =>
      if a.shape.length() > 0 {
        Some(a.shape[0])
      } else {
        Some(0)
      }
    VSeq(items) => Some(items.length())
    VIter(it) => Some(it.items.length())
    _ => None
  }
}

///|
/// 形状序列(VSeq/VIter 视作一维快照)。
fn r2_array_shape(v : Value) -> Array[Int32]? {
  match v {
    VArray(a) => Some(r2_shape_copy(a.shape))
    VSeq(items) => Some([items.length()])
    VIter(it) => Some([it.items.length()])
    _ => None
  }
}

///|
/// data/shape/row_keys 一致性校验(表格/scatter 消费前的防御)。
fn r2_array_is_rect(a : ArrayData) -> Bool {
  if a.shape.length() == 0 {
    return false
  }
  if a.data.length() != a.shape[0] || a.row_keys.length() != a.shape[0] {
    return false
  }
  if a.shape.length() == 1 {
    for it in a.data {
      if it is VArray(_) {
        return false
      }
    }
    return true
  }
  let mut tail : Array[Int32]? = None
  for it in a.data {
    guard it is VArray(row) else { return false }
    match tail {
      None => tail = Some(row.shape)
      Some(t) => if !r2_shape_eq(t, row.shape) { return false }
    }
  }
  true
}

///|
/// 迭代器快照项(供表格/scatter 复用;非迭代器返回 None)。
fn r2_iter_items(v : Value) -> Array[IterItem]? {
  match r2_iter_state(v) {
    Some(it) => Some(it.items)
    None => None
  }
}

///|
/// clear 的撤销依据:cleared 数组的原型;未清空或非数组返回 None。
fn r2_array_restore(v : Value) -> Value? {
  match v {
    VArray(a) => if a.cleared { a.proto } else { None }
    _ => None
  }
}

///|
/// 数组叶子元素总数(按 shape;超过上限提前返回防溢出)。
fn r2_leaf_count(shape : Array[Int32]) -> Int64 {
  let mut n : Int64 = 1L
  for d in shape {
    if d == 0 {
      return 0L
    }
    n = n * d.to_int64()
    if n > 1000000L {
      return n
    }
  }
  n
}
