// A 负责:环境与执行。= 求值一次并保存;:= 保存语法树在调用处展开
// (按语法节点绑定值,保留分组);自由变量读调用点之前最近的绑定(动态
// 环境);每个输入实参从左至右求值一次;输出形参 = 公式体赋值左侧的形参;
// 只允许给输出形参赋值;solve 第二参为局部未知量(求值期遮蔽,不改调用者);
// 递归环报完整调用路径;展开深度上限 64;单次提交上限 10000 项(运行前检查);
// 测量量源标识 = "cellid:L<行>:n<节点序号>",公式内/迭代中追加调用路径与序号。

///|
priv struct Ctx {
  env : Map[String, Value] // 用户变量(区分大小写)
  formulas : Map[String, FormulaDef] // 公式定义表
  cell : String
  mut serial : Int32 // 调用/迭代序号(测量源唯一性)
  indexes : Array[(String, Int64)] // each 索引栈
  mut depth : Int32 // 公式展开深度
  path : Array[String] // 当前公式调用路径(递归检测)
}

///|
fn ctx_diag(
  ctx : Ctx,
  code : String,
  span : Span,
  message : String,
  hint : String,
) -> Diagnostic {
  {
    code,
    cell: ctx.cell,
    line: span.line,
    col_start: span.col_start,
    col_end: span.col_end,
    message,
    hint,
  }
}

///|
fn empty_scope() -> Map[String, Value] {
  Map([])
}

///|
/// 内核入口:每个 run 从空环境开始,按序执行;遇错停止,只保留此前结果。
pub fn run_cells(cells : Array[CellInput]) -> RunOutcome {
  let env : Map[String, Value] = Map([])
  let formulas : Map[String, FormulaDef] = Map([])
  let results : Array[CellResult] = []
  let errors : Array[Diagnostic] = []
  for cell in cells {
    match parse_cell_source(cell.id, cell.source) {
      Err(d) => {
        errors.push(d)
        break
      }
      Ok(None) => continue
      Ok(Some(stmt)) => {
        let ctx : Ctx = {
          env,
          formulas,
          cell: cell.id,
          serial: 0,
          indexes: [],
          depth: 0,
          path: [],
        }
        match exec_stmt(ctx, stmt) {
          Ok(v) => results.push({ id: cell.id, value: v, })
          Err(d) => {
            errors.push(d)
            break
          }
        }
      }
    }
  }
  { results, errors, }
}

///|
fn exec_stmt(ctx : Ctx, stmt : Stmt) -> Result[Value, Diagnostic] {
  match stmt {
    SAssign(name, e, _span) =>
      match eval_expr(ctx, e, empty_scope()) {
        Err(d) => Err(d)
        Ok(v) => {
          ctx.env[name] = v
          // 变量与公式同namespace:后写覆盖同名公式
          let _ = ctx.formulas.remove(name)
          Ok(v)
        }
      }
    SDef(name, params, body, span) => {
      // 定义时校验形参与左值
      let outputs : Array[String] = []
      match body {
        SAssign(ln, _, lspan) => {
          if !params.contains(ln) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                lspan,
                "公式体内只能给形参赋值:\{ln} 不是 \{name} 的形参",
                "",
              ),
            )
          }
          let _ = span
          outputs.push(ln)
        }
        SExpr(_) => ()
        SDef(_, _, _, _) => ()
        SDecl(_, _, _) => ()
      }
      let def : FormulaDef = { name, params, outputs, body, }
      ctx.formulas[name] = def
      let _ = ctx.env.remove(name)
      Ok(VFormula(FormulaSig::{ name, params, outputs, }))
    }
    SDecl(name, unit, span) => {
      let _ = (name, unit)
      Err(ctx_diag(ctx, "syntax", span, "var 声明尚未接入", ""))
    }
    SExpr(e) => {
      // 顶层带回写调用:独立语句才允许;语句级没有局部作用域
      let top = strip_group(e)
      match top {
        ECall(name, args, span) =>
          match resolve_formula(ctx, name) {
            Some(def) =>
              if def.outputs.length() > 0 {
                call_formula(ctx, name, args, span, empty_scope(), true)
              } else {
                eval_expr(ctx, e, empty_scope())
              }
            None => eval_expr(ctx, e, empty_scope())
          }
        _ => eval_expr(ctx, e, empty_scope())
      }
    }
  }
}

///|
/// 解析公式名:定义表优先,其次变量中的公式值(别名)。
fn resolve_formula(ctx : Ctx, name : String) -> FormulaDef? {
  match ctx.formulas.get(name) {
    Some(d) => Some(d)
    None =>
      match ctx.env.get(name) {
        Some(VFormula(sig)) => ctx.formulas.get(sig.name)
        _ => None
      }
  }
}

///|
/// 求值公式体:返回(值, 待写入[(形参名, 值)]);不直接改环境,
/// 由调用方在全部成功后统一提交(任何失败不写入部分结果)。
fn eval_body_stmt(
  ctx : Ctx,
  stmt : Stmt,
  scope : Map[String, Value],
) -> Result[(Value, Array[(String, Value)]), Diagnostic] {
  match stmt {
    SAssign(name, e, _span) =>
      match eval_expr(ctx, e, scope) {
        Err(d) => Err(d)
        Ok(v) => {
          let writes : Array[(String, Value)] = [(name, v)]
          Ok((v, writes))
        }
      }
    SExpr(e) =>
      match eval_expr(ctx, e, scope) {
        Err(d) => Err(d)
        Ok(v) => Ok((v, []))
      }
    SDecl(_, _, _) => Ok((VInt(0L), [])) // 解析层已禁止,不会到达
    SDef(_, _, _, _) => Ok((VInt(0L), [])) // 解析层已禁止,不会到达
  }
}

///|
fn eval_expr(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match e {
    ELitInt(v, _, _) => Ok(VInt(v))
    ELitReal(v, _, _) =>
      if !d_finite(v) {
        Err(ctx_diag(ctx, "domain", span_of(e), "结果非有限", ""))
      } else {
        Ok(VReal(v))
      }
    EMeasure(center, sigma, _ct, _st, atoms, span, _node) => {
      // 测量量源标识:cellid:L<行>:n<节点序号>;公式内/迭代中追加调用路径
      let base = "\{ctx.cell}:L\{span.line}:n\{_node}"
      let src = if ctx.depth > 0 || ctx.indexes.length() > 0 {
        let b = StringBuilder()
        b.write_string(base)
        for nm in ctx.path {
          b.write_string(">")
          b.write_string(nm)
        }
        b.write_string("@")
        b.write_string(ctx.serial.to_string())
        b.to_string()
      } else {
        base
      }
      let r = match sigma {
        Some(s) => measure_make(center, s, atoms, src)
        None => measure_make_plain(center, atoms, src)
      }
      match r {
        Ok(m) => Ok(VMeasure(m))
        Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
      }
    }
    EVar(name, span) => {
      match scope.get(name) {
        Some(v) => return Ok(v)
        None => ()
      }
      // each 索引(从栈顶向栈底找)
      let mut i = ctx.indexes.length() - 1
      while i >= 0 {
        let pair = ctx.indexes[i]
        if pair.0 == name {
          return Ok(VInt(pair.1))
        }
        i -= 1
      }
      match ctx.env.get(name) {
        Some(v) => return Ok(v)
        None => ()
      }
      match ctx.formulas.get(name) {
        Some(def) =>
          return Ok(
            VFormula(FormulaSig::{
              name: def.name,
              params: def.params,
              outputs: def.outputs,
            }),
          )
        None => ()
      }
      if ascii_eq_ci(name, "pi") {
        return Ok(VReal(pi_value()))
      }
      match reserved_kind(name) {
        Some(kind) =>
          Err(
            ctx_diag(
              ctx,
              "undefined",
              span,
              "\{name} 是保留的\{kind}名,不能作为变量使用",
              "",
            ),
          )
        None =>
          Err(
            ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""),
          )
      }
    }
    EBinop(op, l, r, span) =>
      match eval_expr(ctx, l, scope) {
        Err(d) => Err(d)
        Ok(lv) =>
          match eval_expr(ctx, r, scope) {
            Err(d) => Err(d)
            Ok(rv) => binop_vals(ctx, op, lv, rv, span)
          }
      }
    ENeg(x, span) =>
      match eval_expr(ctx, x, scope) {
        Err(d) => Err(d)
        Ok(v) => neg_vals(ctx, v, span)
      }
    EGroup(x, _) => eval_expr(ctx, x, scope)
    EBool(b, _) => Ok(VBool(b))
    EMissing(_) => Ok(VMissing)
    EArray(items, span) => r2_eval_array(ctx, items, span, scope)
    EIter(name, collection, span) =>
      r2_eval_iter(ctx, name, collection, span, scope)
    EIndex(base, args, span) => r2_eval_index(ctx, base, args, span, scope)
    EProperty(base, property, span) =>
      r2_eval_property(ctx, base, property, span, scope)
    ETable(node, span) => r2_eval_table(ctx, node, span, scope)
    ECompare(_, _, span) =>
      Err(ctx_diag(ctx, "syntax", span, "比较链尚未接入", ""))
    ENot(_, span) =>
      Err(ctx_diag(ctx, "syntax", span, "逻辑非尚未接入", ""))
    ERange(_, _, _, span) =>
      Err(
        ctx_diag(
          ctx, "params", span, "范围只能用于调用实参或 each 的次数",
          "",
        ),
      )
    EEq(_, _, span) =>
      Err(
        ctx_diag(
          ctx, "params", span, "方程(==)只能出现在 solve 的第一参数中",
          "",
        ),
      )
    ECall(name, args, span) => eval_call(ctx, name, args, span, scope)
  }
}

///|
fn eval_call(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if ascii_eq_ci(name, "solve") || ascii_eq_ci(name, "nsolve") {
    return r2_dispatch_solve(ctx, name, args, span, scope)
  }
  if ascii_eq_ci(name, "each") {
    return eval_each(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "sqrt") ||
    ascii_eq_ci(name, "sin") ||
    ascii_eq_ci(name, "cos") ||
    ascii_eq_ci(name, "tan") ||
    ascii_eq_ci(name, "asin") ||
    ascii_eq_ci(name, "acos") ||
    ascii_eq_ci(name, "atan") ||
    ascii_eq_ci(name, "ln") ||
    ascii_eq_ci(name, "exp") ||
    ascii_eq_ci(name, "abs") ||
    ascii_eq_ci(name, "min") ||
    ascii_eq_ci(name, "max") {
    return r2_eval_math(ctx, ascii_lower_of(name), args, span, scope)
  }
  if ascii_eq_ci(name, "scatter") {
    return r2_eval_scatter(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "pi") {
    return Err(
      ctx_diag(ctx, "params", span, "pi 是常量,不能作为函数调用", ""),
    )
  }
  match resolve_formula(ctx, name) {
    Some(def) => {
      let _ = def
      // 表达式位置不允许带回写调用
      call_formula(ctx, name, args, span, scope, false)
    }
    None => r2_eval_name_index(ctx, name, args, span, scope)
  }
}

///|
fn ascii_lower_of(name : String) -> String {
  // 内置函数规范名(ASCII 大小写不敏感)
  for canonical in [
    "sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "ln", "exp",
    "abs", "min", "max", "solve", "nsolve", "each", "scatter", "table",
  ] {
    if ascii_eq_ci(name, canonical) {
      return canonical
    }
  }
  name
}

///|
fn eval_math_fn(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{fname} 需要 1 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  let a = args[0]
  // 范围实参:展开后逐项
  let v = match strip_group(a) {
    ERange(l, r, s, rsp) =>
      match expand_range(ctx, l, r, s, rsp, scope) {
        Err(d) => return Err(d)
        Ok(idxs) => VSeq(idxs.map(fn(i) { VInt(i) }))
      }
    _ =>
      match eval_expr(ctx, a, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
  }
  math_apply(ctx, fname, v, span)
}

///|
fn math_apply(
  ctx : Ctx,
  fname : String,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match v {
    VSeq(items) => {
      let out : Array[Value] = []
      for it in items {
        match math_apply(ctx, fname, it, span) {
          Err(d) => return Err(d)
          Ok(x) => out.push(x)
        }
      }
      Ok(VSeq(out))
    }
    VMeasure(m) => {
      let r = if fname == "sqrt" {
        m_sqrt(m)
      } else if fname == "sin" {
        m_sin(m)
      } else {
        m_cos(m)
      }
      match r {
        Ok(m2) => Ok(VMeasure(m2))
        Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
      }
    }
    VInt(i) => {
      let d = i.to_double()
      math_real(ctx, fname, d, span)
    }
    VReal(d) => math_real(ctx, fname, d, span)
    VFormula(_) =>
      Err(ctx_diag(ctx, "params", span, "公式名不能参与运算", ""))
    _ => Err(ctx_diag(ctx, "params", span, "该值尚未支持此数学函数", ""))
  }
}

///|
fn math_real(
  ctx : Ctx,
  fname : String,
  d : Double,
  span : Span,
) -> Result[Value, Diagnostic] {
  if fname == "sqrt" {
    if d < 0.0 {
      return Err(
        ctx_diag(
          ctx, "domain", span, "sqrt 的参数不能为负", "试试 sqrt(4)",
        ),
      )
    }
    let r = d.sqrt()
    if !d_finite(r) {
      return Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
    }
    Ok(VReal(r))
  } else if fname == "sin" {
    let r = trig_sin(d)
    if !d_finite(r) {
      return Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
    }
    Ok(VReal(r))
  } else {
    let r = trig_cos(d)
    if !d_finite(r) {
      return Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
    }
    Ok(VReal(r))
  }
}

///|
/// 公式调用:校验数目/输出位置 → 输入从左至右求值一次 → 序列配对广播
/// → 逐项展开;回写调用全部成功后才提交。
fn call_formula(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
  writeback : Bool,
) -> Result[Value, Diagnostic] {
  let def = match resolve_formula(ctx, name) {
    Some(d) => d
    None =>
      return Err(
        ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""),
      )
  }
  if args.length() != def.params.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{name} 需要 \{def.params.length()} 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  if def.outputs.length() > 0 && !writeback {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "带回写的公式调用只能作为独立语句",
        "试试单独一行:\{name}[…]",
      ),
    )
  }
  // 输出位置必须是裸变量名(禁止字面量、表达式、内置名、公式名)
  let out_slots : Array[String] = []
  for pi in 0..<def.params.length() {
    if def.outputs.contains(def.params[pi]) {
      let a = args[pi]
      let bare = strip_group(a)
      match bare {
        EVar(vn, _) => {
          if reserved_kind(vn) is Some(_) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(a),
                "输出位置需要变量名,\{suggest_call(name, args, pi, def.outputs[out_slots.length()])}",
                "",
              ),
            )
          }
          if resolve_formula(ctx, vn) is Some(_) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(a),
                "输出位置需要变量名,\{suggest_call(name, args, pi, def.outputs[out_slots.length()])}",
                "",
              ),
            )
          }
          out_slots.push(vn)
        }
        _ => {
          let fix = if out_slots.length() < def.outputs.length() {
            def.outputs[out_slots.length()]
          } else {
            "?"
          }
          return Err(
            ctx_diag(
              ctx,
              "params",
              span_of(a),
              "输出位置需要变量名,\{suggest_call(name, args, pi, fix)}",
              "",
            ),
          )
        }
      }
    }
  }
  // 输入实参从左至右求值一次
  let in_vals : Array[Value?] = []
  for pi in 0..<def.params.length() {
    if def.outputs.contains(def.params[pi]) {
      in_vals.push(None)
    } else {
      let a = args[pi]
      let v = match strip_group(a) {
        ERange(l, r, s, rsp) =>
          match expand_range(ctx, l, r, s, rsp, scope) {
            Err(d) => return Err(d)
            Ok(idxs) => {
              let items : Array[Value] = []
              for i in idxs {
                items.push(VInt(i))
              }
              VSeq(items)
            }
          }
        _ =>
          match eval_expr(ctx, a, scope) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
      }
      in_vals.push(Some(v))
    }
  }
  // 序列配对:等长逐项,标量广播;长度不符报 params
  let mut seq_len : Int32 = 1
  let mut has_seq = false
  let mut first_len = 0
  for pi in 0..<def.params.length() {
    match in_vals[pi] {
      Some(VSeq(items)) =>
        if !has_seq {
          has_seq = true
          first_len = items.length()
          seq_len = items.length()
        } else if items.length() != first_len {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "序列长度不匹配:长度 \{first_len} 与 \{items.length()} 不能逐项配对",
              "",
            ),
          )
        }
      _ => ()
    }
  }
  if seq_len > 10000 {
    return Err(
      ctx_diag(ctx, "limit", span, "遍历展开超过 10000 项上限", ""),
    )
  }
  // 递归环与深度
  if ctx.path.contains(name) {
    let b = StringBuilder()
    for i, nm in ctx.path {
      if i > 0 {
        b.write_string(" → ")
      }
      b.write_string(nm)
    }
    b.write_string(" → ")
    b.write_string(name)
    return Err(
      ctx_diag(ctx, "limit", span, "检测到递归调用:\{b.to_string()}", ""),
    )
  }
  if ctx.depth >= 64 {
    return Err(
      ctx_diag(ctx, "limit", span, "公式展开深度超过上限 64", ""),
    )
  }
  ctx.depth += 1
  ctx.path.push(name)
  // 逐项求值
  let item_vals : Array[Value] = []
  let item_writes : Array[Array[(String, Value)]] = []
  let mut item = 0
  let mut failed : Diagnostic? = None
  while item < seq_len {
    match broadcast_item(ctx, def, args, in_vals, has_seq, item) {
      Err(d) => {
        failed = Some(d)
        item = seq_len
      }
      Ok((v, ws)) => {
        ctx.serial += 1
        item_vals.push(v)
        item_writes.push(ws)
        item += 1
      }
    }
  }
  ctx.depth -= 1
  let _ = ctx.path.pop()
  match failed {
    Some(d) =>
      // 任一项失败:不提交;多项时标注项号(从 1 开始)
      if seq_len > 1 {
        let real = item_writes.length() + 1
        let hint = if d.hint.length() > 0 {
          "\{d.hint};第 \{real} 项"
        } else {
          "第 \{real} 项"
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
    None => {
      // 全部成功:回写调用统一提交
      if writeback {
        // 按输出槽收集(每项体只写一个形参)
        for wi in 0..<item_writes.length() {
          let ws = item_writes[wi]
          for pair in ws {
            let pname = pair.0
            let v = pair.1
            // 形参名 → 调用实参槽
            let mut slot = ""
            let mut found = false
            for oi in 0..<def.outputs.length() {
              if def.outputs[oi] == pname && oi < out_slots.length() {
                slot = out_slots[oi]
                found = true
              }
            }
            let _ = found
            if slot.length() > 0 {
              // 多项写同一槽:收集成序列
              let merged : Bool = item_writes.length() > 1
              if merged {
                // 延后收集:直接在环境上累积
                match ctx.env.get(slot) {
                  Some(VSeq(prev)) => {
                    let arr : Array[Value] = []
                    for x in prev {
                      arr.push(x)
                    }
                    arr.push(v)
                    ctx.env[slot] = VSeq(arr)
                  }
                  _ => ctx.env[slot] = VSeq([v])
                }
              } else {
                ctx.env[slot] = v
              }
            }
          }
        }
      }
      let result = if item_vals.length() == 1 {
        item_vals[0]
      } else {
        VSeq(item_vals)
      }
      Ok(result)
    }
  }
}

///|
/// 展开第 item 项:输入形参绑定(标量直接用,序列取第 item 项),
/// 输出形参不绑定(读操作穿透到调用点环境)。
fn broadcast_item(
  ctx : Ctx,
  def : FormulaDef,
  _args : Array[Expr],
  in_vals : Array[Value?],
  has_seq : Bool,
  item : Int32,
) -> Result[(Value, Array[(String, Value)]), Diagnostic] {
  let scope : Map[String, Value] = Map([])
  for pi in 0..<def.params.length() {
    if def.outputs.contains(def.params[pi]) {
      continue
    }
    match in_vals[pi] {
      Some(VSeq(items)) =>
        if has_seq && item < items.length() {
          scope[def.params[pi]] = items[item]
        }
      Some(v) => scope[def.params[pi]] = v
      None => ()
    }
  }
  eval_body_stmt(ctx, def.body, scope)
}

///|
fn eval_each(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 3 {
    return Err(
      ctx_diag(
        ctx, "params", span, "each 需要三个参数:表达式、索引名、次数",
        "试试 each[i^2, i, 10]",
      ),
    )
  }
  let idx_expr = strip_group(args[1])
  let iname = match idx_expr {
    EVar(n, _) => {
      if reserved_kind(n) is Some(_) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[1]),
            "each 的索引名不能是保留名:\{n}",
            "",
          ),
        )
      }
      n
    }
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[1]),
          "each 的第二个参数需要是索引名",
          "试试 each[i^2, i, 10]",
        ),
      )
  }
  // 次数:整数或范围
  let idxs : Array[Int64] = match strip_group(args[2]) {
    ERange(l, r, s, rsp) =>
      match expand_range(ctx, l, r, s, rsp, scope) {
        Err(d) => return Err(d)
        Ok(a) => a
      }
    _ =>
      match eval_expr(ctx, args[2], scope) {
        Err(d) => return Err(d)
        Ok(VInt(n)) => {
          if n < 0L {
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span_of(args[2]),
                "遍历次数不能为负数",
                "",
              ),
            )
          }
          if n > 10000L {
            return Err(
              ctx_diag(
                ctx,
                "limit",
                span_of(args[2]),
                "遍历展开超过 10000 项上限",
                "",
              ),
            )
          }
          // each 的索引从 1 开始:each[i^2, i, 4] → i = 1,2,3,4
          let arr : Array[Int64] = []
          let mut k : Int64 = 1L
          while k <= n {
            arr.push(k)
            k += 1L
          }
          arr
        }
        Ok(_) =>
          return Err(
            ctx_diag(
              ctx,
              "domain",
              span_of(args[2]),
              "each 的次数必须是整数或范围",
              "",
            ),
          )
      }
  }
  let values : Array[Value] = []
  let mut k = 0
  let mut failed : Diagnostic? = None
  let mut failed_item = 0
  for iv in idxs {
    ctx.indexes.push((iname, iv))
    ctx.serial += 1
    let r = eval_expr(ctx, args[0], scope)
    let _ = ctx.indexes.pop()
    match r {
      Ok(v) => values.push(v)
      Err(d) => {
        failed = Some(d)
        failed_item = k + 1
        break
      }
    }
    k += 1
  }
  match failed {
    Some(d) =>
      if idxs.length() > 1 {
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
    None => Ok(VSeq(values))
  }
}

///|
fn expand_range(
  ctx : Ctx,
  lo_e : Expr,
  hi_e : Expr,
  st_e : Expr?,
  span : Span,
  scope : Map[String, Value],
) -> Result[Array[Int64], Diagnostic] {
  let lo = match eval_expr(ctx, lo_e, scope) {
    Err(d) => return Err(d)
    Ok(VInt(i)) => i
    Ok(_) =>
      return Err(
        ctx_diag(
          ctx,
          "domain",
          span_of(lo_e),
          "范围边界必须是整数",
          "",
        ),
      )
  }
  let hi = match eval_expr(ctx, hi_e, scope) {
    Err(d) => return Err(d)
    Ok(VInt(i)) => i
    Ok(_) =>
      return Err(
        ctx_diag(
          ctx,
          "domain",
          span_of(hi_e),
          "范围边界必须是整数",
          "",
        ),
      )
  }
  let step = match st_e {
    None => 1L
    Some(se) =>
      match eval_expr(ctx, se, scope) {
        Err(d) => return Err(d)
        Ok(VInt(i)) => i
        Ok(_) =>
          return Err(
            ctx_diag(
              ctx,
              "domain",
              span_of(se),
              "范围步长必须是整数",
              "",
            ),
          )
      }
  }
  if step == 0L {
    let zspan = match st_e {
      Some(se) => span_of(se)
      None => span
    }
    return Err(ctx_diag(ctx, "domain", zspan, "步长不能为零", ""))
  }
  // 方向不符 → 空序列
  if (hi > lo && step < 0L) || (hi < lo && step > 0L) {
    return Ok([])
  }
  // 项数(双精度估算,方向一致时 diff/step > 0)
  let q = (hi.to_double() - lo.to_double()) / step.to_double()
  if q > 10000.0 {
    return Err(
      ctx_diag(ctx, "limit", span, "范围展开超过 10000 项上限", ""),
    )
  }
  let count = q.to_int64() + 1L
  let arr : Array[Int64] = []
  let mut k : Int64 = 0L
  while k < count {
    // count ≥ 2 时 |k*step| ≤ |hi-lo|,不会溢出;count == 1 时只有 k=0
    arr.push(lo + k * step)
    k += 1L
  }
  Ok(arr)
}

///|
fn neg_vals(ctx : Ctx, v : Value, span : Span) -> Result[Value, Diagnostic] {
  match v {
    VInt(i) =>
      if i == -9223372036854775808L {
        Err(ctx_diag(ctx, "domain", span, "整数溢出", ""))
      } else {
        Ok(VInt(-i))
      }
    VReal(d) => Ok(VReal(-d))
    VMeasure(m) => {
      let m2 = m_neg(m)
      // m_neg 无 Result:翻转中心值可能溢出为非有限
      if !b_measure_finite(m2) {
        Err(
          ctx_diag(
            ctx, "domain", span, "数值溢出:结果不是有限实数", "",
          ),
        )
      } else {
        Ok(VMeasure(m2))
      }
    }
    VSeq(items) => {
      let out : Array[Value] = []
      for it in items {
        match neg_vals(ctx, it, span) {
          Err(d) => return Err(d)
          Ok(x) => out.push(x)
        }
      }
      Ok(VSeq(out))
    }
    VFormula(_) =>
      Err(ctx_diag(ctx, "params", span, "公式名不能参与运算", ""))
    _ => Err(ctx_diag(ctx, "params", span, "该值尚未支持一元负号", ""))
  }
}

///|
fn binop_vals(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match (a, b) {
    (VSeq(x), VSeq(y)) => {
      if x.length() != y.length() {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "序列长度不匹配:长度 \{x.length()} 与 \{y.length()} 不能逐项配对",
            "",
          ),
        )
      }
      let out : Array[Value] = []
      for i in 0..<x.length() {
        match binop_vals(ctx, op, x[i], y[i], span) {
          Err(d) => return Err(d)
          Ok(v) => out.push(v)
        }
      }
      Ok(VSeq(out))
    }
    (VSeq(x), _) => {
      let out : Array[Value] = []
      for i in 0..<x.length() {
        match binop_vals(ctx, op, x[i], b, span) {
          Err(d) => return Err(d)
          Ok(v) => out.push(v)
        }
      }
      Ok(VSeq(out))
    }
    (_, VSeq(y)) => {
      let out : Array[Value] = []
      for i in 0..<y.length() {
        match binop_vals(ctx, op, a, y[i], span) {
          Err(d) => return Err(d)
          Ok(v) => out.push(v)
        }
      }
      Ok(VSeq(out))
    }
    _ => scalar_binop(ctx, op, a, b, span)
  }
}

///|
fn scalar_as_measure(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[Measure, Diagnostic] {
  let d = match v {
    VInt(i) => i.to_double()
    VReal(d) => d
    _ => 0.0
  }
  match measure_make_plain(d, [], "") {
    Ok(m) => Ok(m)
    Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
  }
}

///|
fn scalar_binop(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  if a is VFormula(_) || b is VFormula(_) {
    return Err(ctx_diag(ctx, "params", span, "公式名不能参与运算", ""))
  }
  // 测量量参与:走 B 的测量算术(纯数折算成无量纲测量)
  let a_meas = a is VMeasure(_)
  let b_meas = b is VMeasure(_)
  if a_meas || b_meas {
    return measure_binop(ctx, op, a, b, span)
  }
  // 纯数值
  match (a, b) {
    (VInt(x), VInt(y)) =>
      match op {
        "+" =>
          if i64_add_ovf(x, y) {
            Err(ctx_diag(ctx, "domain", span, "整数溢出", ""))
          } else {
            Ok(VInt(x + y))
          }
        "-" =>
          if i64_sub_ovf(x, y) {
            Err(ctx_diag(ctx, "domain", span, "整数溢出", ""))
          } else {
            Ok(VInt(x - y))
          }
        "*" =>
          if i64_mul_ovf(x, y) {
            Err(ctx_diag(ctx, "domain", span, "整数溢出", ""))
          } else {
            Ok(VInt(x * y))
          }
        "/" => {
          if y == 0L {
            return Err(ctx_diag(ctx, "domain", span, "除零", ""))
          }
          let r = x.to_double() / y.to_double()
          if !d_finite(r) {
            Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
          } else {
            Ok(VReal(r))
          }
        }
        "^" =>
          if y >= 0L {
            match i64_pow(x, y) {
              Err(s) => Err(ctx_diag(ctx, "domain", span, s, ""))
              Ok(v) => Ok(VInt(v))
            }
          } else if x == 0L {
            Err(ctx_diag(ctx, "domain", span, "除零", "零不能取负幂"))
          } else {
            match d_pow(x.to_double(), y.to_double()) {
              Err(s) => Err(ctx_diag(ctx, "domain", span, s, ""))
              Ok(r) =>
                if !d_finite(r) {
                  Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
                } else {
                  Ok(VReal(r))
                }
            }
          }
        _ => Err(ctx_diag(ctx, "params", span, "未知的运算符 \{op}", ""))
      }
    _ => {
      // 任一实数参与 → 双精度
      let x = match a {
        VInt(i) => i.to_double()
        VReal(d) => d
        _ => 0.0
      }
      let y = match b {
        VInt(i) => i.to_double()
        VReal(d) => d
        _ => 0.0
      }
      real_binop(ctx, op, x, y, span)
    }
  }
}

///|
fn real_binop(
  ctx : Ctx,
  op : String,
  x : Double,
  y : Double,
  span : Span,
) -> Result[Value, Diagnostic] {
  match op {
    "+" => {
      let r = x + y
      if !d_finite(r) {
        Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
      } else {
        Ok(VReal(r))
      }
    }
    "-" => {
      let r = x - y
      if !d_finite(r) {
        Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
      } else {
        Ok(VReal(r))
      }
    }
    "*" => {
      let r = x * y
      if !d_finite(r) {
        Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
      } else {
        Ok(VReal(r))
      }
    }
    "/" => {
      if y == 0.0 {
        return Err(ctx_diag(ctx, "domain", span, "除零", ""))
      }
      let r = x / y
      if !d_finite(r) {
        Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
      } else {
        Ok(VReal(r))
      }
    }
    "^" =>
      match d_pow(x, y) {
        Err(s) => Err(ctx_diag(ctx, "domain", span, s, ""))
        Ok(r) =>
          if !d_finite(r) {
            Err(ctx_diag(ctx, "domain", span, "结果非有限", ""))
          } else {
            Ok(VReal(r))
          }
      }
    _ => Err(ctx_diag(ctx, "params", span, "未知的运算符 \{op}", ""))
  }
}

///|
fn measure_binop(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  // 幂:测量量 ^ 整数
  if op == "^" {
    let m = match a {
      VMeasure(m) => m
      _ =>
        return Err(
          ctx_diag(
            ctx, "domain", span, "测量量只能作为整数次幂的底数", "",
          ),
        )
    }
    let n : Int32 = match b {
      VInt(i) => i.to_int()
      VReal(d) =>
        if d_abs(d) <= 1.0e15 && d == d.to_int64().to_double() {
          d.to_int64().to_int()
        } else {
          return Err(
            ctx_diag(
              ctx, "domain", span, "测量量只支持整数次幂", "试试 m^2",
            ),
          )
        }
      _ =>
        return Err(
          ctx_diag(
            ctx, "domain", span, "测量量只支持整数次幂", "试试 m^2",
          ),
        )
    }
    match m_pow_int(m, n) {
      Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
      Ok(m2) => Ok(VMeasure(m2))
    }
  } else {
    // 其余运算:把纯数折算成无量纲测量量
    let ma = match a {
      VMeasure(m) => Ok(m)
      VInt(_) | VReal(_) => scalar_as_measure(ctx, a, span)
      _ =>
        Err(
          ctx_diag(
            ctx, "params", span, "这个运算不支持该类型的值", "",
          ),
        )
    }
    let mb = match b {
      VMeasure(m) => Ok(m)
      VInt(_) | VReal(_) => scalar_as_measure(ctx, b, span)
      _ =>
        Err(
          ctx_diag(
            ctx, "params", span, "这个运算不支持该类型的值", "",
          ),
        )
    }
    match (ma, mb) {
      (Err(d), _) => Err(d)
      (_, Err(d)) => Err(d)
      (Ok(x), Ok(y)) => {
        let r = match op {
          "+" => m_add(x, y)
          "-" => m_sub(x, y)
          "*" => Ok(m_mul(x, y))
          "/" => m_div(x, y)
          _ => Err("未知的运算符 \{op}")
        }
        match r {
          Err(s) => {
            let code = if s.contains("量纲") || s.contains("单位") {
              "dimension"
            } else {
              "domain"
            }
            Err(ctx_diag(ctx, code, span, s, ""))
          }
          Ok(m2) =>
            // m_mul 无 Result:乘法溢出可能产生非有限的中心值/误差
            if !b_measure_finite(m2) {
              Err(
                ctx_diag(
                  ctx, "domain", span, "数值溢出:结果不是有限实数", "",
                ),
              )
            } else {
              Ok(VMeasure(m2))
            }
        }
      }
    }
  }
}

///|
/// solve[方程, 未知量]:提取多项式系数(允许未知量两侧出现)后调用 B。
fn eval_solve(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 {
    return Err(
      ctx_diag(
        ctx, "params", span, "solve 需要两个参数:方程与未知量", "试试 solve[t^2==4, t]",
      ),
    )
  }
  let eq = strip_group(args[0])
  let (lhs, rhs) = match eq {
    EEq(l, r, _) => (l, r)
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "solve 的第一参数需要是用 == 连接的方程",
          "试试 solve[t^2==4, t]",
        ),
      )
  }
  let un = strip_group(args[1])
  let uname = match un {
    EVar(n, _) => {
      if reserved_kind(n) is Some(_) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[1]),
            "solve 的未知量不能是保留名:\{n}",
            "",
          ),
        )
      }
      n
    }
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[1]),
          "solve 的第二参数需要是未知量名",
          "试试 solve[t^2==4, t]",
        ),
      )
  }
  let pc : PolyC = { ctx, scope, pscope: Map([]), unknown: uname, }
  let lp = match eval_poly(pc, lhs) {
    Err(d) => return Err(d)
    Ok(p) => p
  }
  let rp = match eval_poly(pc, rhs) {
    Err(d) => return Err(d)
    Ok(p) => p
  }
  let coef = poly_sub(lp, rp)
  let mut coef_bad = false
  for c in coef {
    if !d_finite(c) {
      coef_bad = true
    }
  }
  if coef_bad {
    return Err(
      ctx_diag(ctx, "solve", span_of(eq), "多项式系数非有限", ""),
    )
  }
  let c2 = poly_trim(coef)
  let deg = c2.length() - 1
  if deg > 5 {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span_of(eq),
        "仅支持一至五次多项式,当前为 \{deg} 次",
        "",
      ),
    )
  }
  let coeffs : Array[Double] = if c2.length() == 0 { [0.0] } else { c2 }
  match solve_real_roots(coeffs) {
    SR(roots) => {
      let sorted = sort_doubles(roots)
      if sorted.length() == 0 {
        Ok(VSeq([]))
      } else if sorted.length() == 1 {
        Ok(VReal(sorted[0]))
      } else {
        let items : Array[Value] = []
        for r in sorted {
          items.push(VReal(r))
        }
        Ok(VSeq(items))
      }
    }
    SRIdentity =>
      Err(
        ctx_diag(
          ctx,
          "solve",
          span_of(eq),
          "解不唯一",
          "这是一个恒等式",
        ),
      )
    SRFail(msg) => Err(ctx_diag(ctx, "solve", span_of(eq), msg, ""))
  }
}

///|
/// 多项式求值环境:unknown 遮蔽一切;pscope 是公式形参展开出的多项式;
/// scope/ctx.env 提供自由变量的数值。
priv struct PolyC {
  ctx : Ctx
  scope : Map[String, Value]
  pscope : Map[String, Array[Double]]
  unknown : String
}

///|
fn eval_poly(pc : PolyC, e : Expr) -> Result[Array[Double], Diagnostic] {
  let ctx = pc.ctx
  match e {
    ELitInt(v, _, span) => {
      let d = v.to_double()
      if !d_finite(d) {
        Err(
          ctx_diag(
            ctx, "solve", span, "方程中的数值无法精确表示", "",
          ),
        )
      } else {
        Ok([d])
      }
    }
    ELitReal(v, _, span) =>
      if !d_finite(v) {
        Err(ctx_diag(ctx, "solve", span, "方程中出现非有限数值", ""))
      } else {
        Ok([v])
      }
    EMeasure(_, _, _, _, _, span, _) =>
      Err(
        ctx_diag(
          ctx, "solve", span, "方程中出现测量量,仅支持数值多项式",
          "",
        ),
      )
    EVar(name, span) => {
      if name == pc.unknown {
        return Ok([0.0, 1.0])
      }
      match pc.pscope.get(name) {
        Some(p) => return Ok(p)
        None => ()
      }
      let v = match pc.scope.get(name) {
        Some(v) => Some(v)
        None => ctx.env.get(name)
      }
      match v {
        Some(VInt(i)) => Ok([i.to_double()])
        Some(VReal(d)) =>
          if !d_finite(d) {
            Err(
              ctx_diag(ctx, "solve", span, "方程中出现非有限数值", ""),
            )
          } else {
            Ok([d])
          }
        Some(_) =>
          Err(
            ctx_diag(
              ctx,
              "solve",
              span,
              "方程中出现非数值项:\{name}",
              "",
            ),
          )
        None => {
          // 可能是 each 索引或未定义
          let mut found : Int64? = None
          let mut i = ctx.indexes.length() - 1
          while i >= 0 {
            let pair = ctx.indexes[i]
            if pair.0 == name {
              found = Some(pair.1)
              i = -1
            } else {
              i -= 1
            }
          }
          match found {
            Some(i) => Ok([i.to_double()])
            None =>
              Err(
                ctx_diag(
                  ctx,
                  "undefined",
                  span,
                  "未定义的名称 \{name}",
                  "",
                ),
              )
          }
        }
      }
    }
    ENeg(x, _) =>
      match eval_poly(pc, x) {
        Err(d) => Err(d)
        Ok(p) => Ok(poly_neg(p))
      }
    EGroup(x, _) => eval_poly(pc, x)
    EBinop(op, l, r, span) =>
      match op {
        "+" =>
          match eval_poly(pc, l) {
            Err(d) => Err(d)
            Ok(lp) =>
              match eval_poly(pc, r) {
                Err(d) => Err(d)
                Ok(rp) => Ok(poly_add(lp, rp))
              }
          }
        "-" =>
          match eval_poly(pc, l) {
            Err(d) => Err(d)
            Ok(lp) =>
              match eval_poly(pc, r) {
                Err(d) => Err(d)
                Ok(rp) => Ok(poly_sub(lp, rp))
              }
          }
        "*" =>
          match eval_poly(pc, l) {
            Err(d) => Err(d)
            Ok(lp) =>
              match eval_poly(pc, r) {
                Err(d) => Err(d)
                Ok(rp) =>
                  match poly_mul(lp, rp) {
                    Err(s) => Err(ctx_diag(ctx, "solve", span, s, ""))
                    Ok(p) => Ok(p)
                  }
              }
          }
        "/" =>
          Err(
            ctx_diag(
              ctx, "solve", span, "仅支持一至五次多项式(不支持除法)",
              "",
            ),
          )
        "^" =>
          match eval_poly(pc, l) {
            Err(d) => Err(d)
            Ok(lp) =>
              match poly_exponent(pc, r) {
                Err(d) => Err(d)
                Ok(n) =>
                  match poly_pow(lp, n) {
                    Err(s) => Err(ctx_diag(ctx, "solve", span, s, ""))
                    Ok(p) => Ok(p)
                  }
              }
          }
        _ => Err(ctx_diag(ctx, "solve", span, "未知的运算符 \{op}", ""))
      }
    EEq(_, _, span) =>
      Err(ctx_diag(ctx, "solve", span, "方程中不能嵌套方程", ""))
    ERange(_, _, _, span) =>
      Err(
        ctx_diag(
          ctx, "solve", span, "仅支持一至五次多项式(不能使用范围)",
          "",
        ),
      )
    ECall(name, args, span) => poly_call(pc, name, args, span)
    _ =>
      Err(
        ctx_diag(
          ctx, "solve", span_of(e), "仅支持一至五次多项式(不支持的表达式)", "",
        ),
      )
  }
}

///|
fn poly_exponent(pc : PolyC, e : Expr) -> Result[Int64, Diagnostic] {
  let ctx = pc.ctx
  let s = strip_group(e)
  match s {
    ELitInt(v, _, _) =>
      if v < 0L {
        Err(
          ctx_diag(
            ctx,
            "solve",
            span_of(e),
            "仅支持一至五次多项式(负幂)",
            "",
          ),
        )
      } else {
        Ok(v)
      }
    ELitReal(d, _, _) =>
      if d == d.to_int64().to_double() && d >= 0.0 {
        Ok(d.to_int64())
      } else {
        Err(
          ctx_diag(
            ctx,
            "solve",
            span_of(e),
            "仅支持一至五次多项式(指数必须是非负整数)",
            "",
          ),
        )
      }
    _ =>
      if poly_contains_unknown(s, pc.unknown) {
        Err(
          ctx_diag(
            ctx,
            "solve",
            span_of(e),
            "仅支持一至五次多项式(指数含未知量)",
            "",
          ),
        )
      } else {
        match eval_expr(ctx, s, pc.scope) {
          Err(d) => Err(d)
          Ok(VInt(i)) =>
            if i < 0L {
              Err(
                ctx_diag(
                  ctx,
                  "solve",
                  span_of(e),
                  "仅支持一至五次多项式(负幂)",
                  "",
                ),
              )
            } else {
              Ok(i)
            }
          Ok(VReal(d)) =>
            if d == d.to_int64().to_double() && d >= 0.0 {
              Ok(d.to_int64())
            } else {
              Err(
                ctx_diag(
                  ctx,
                  "solve",
                  span_of(e),
                  "幂指数必须是整数",
                  "",
                ),
              )
            }
          Ok(_) =>
            Err(
              ctx_diag(ctx, "solve", span_of(e), "幂指数必须是整数", ""),
            )
        }
      }
  }
}

///|
fn poly_contains_unknown(e : Expr, unknown : String) -> Bool {
  match e {
    ELitInt(_, _, _) => false
    ELitReal(_, _, _) => false
    EMeasure(_, _, _, _, _, _, _) => false
    EVar(n, _) => n == unknown
    EBinop(_, l, r, _) =>
      poly_contains_unknown(l, unknown) || poly_contains_unknown(r, unknown)
    ENeg(x, _) => poly_contains_unknown(x, unknown)
    ERange(l, r, s, _) => {
      let a = poly_contains_unknown(l, unknown)
      let b2 = poly_contains_unknown(r, unknown)
      let c = match s {
        Some(se) => poly_contains_unknown(se, unknown)
        None => false
      }
      a || b2 || c
    }
    EEq(l, r, _) =>
      poly_contains_unknown(l, unknown) || poly_contains_unknown(r, unknown)
    EGroup(x, _) => poly_contains_unknown(x, unknown)
    ECall(_, args, _) => {
      let mut f = false
      for a in args {
        if poly_contains_unknown(a, unknown) {
          f = true
        }
      }
      f
    }
    _ => false
  }
}

///|
/// 方程内的公式调用:纯公式按多项式展开(形参绑定实参多项式)。
fn poly_call(
  pc : PolyC,
  name : String,
  args : Array[Expr],
  span : Span,
) -> Result[Array[Double], Diagnostic] {
  let ctx = pc.ctx
  if ascii_eq_ci(name, "pi") {
    return Ok([pi_value()])
  }
  if ascii_eq_ci(name, "solve") || ascii_eq_ci(name, "each") {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span,
        "仅支持一至五次多项式(方程内不能用 \{ascii_lower_of2(name)})",
        "",
      ),
    )
  }
  if ascii_eq_ci(name, "sqrt") ||
    ascii_eq_ci(name, "sin") ||
    ascii_eq_ci(name, "cos") {
    if poly_contains_unknown(args[0], pc.unknown) {
      return Err(
        ctx_diag(
          ctx,
          "solve",
          span,
          "仅支持一至五次多项式(\{ascii_lower_of2(name)} 内含未知量)",
          "",
        ),
      )
    }
    // 数值常数:走普通求值
    match eval_expr(ctx, strip_group_list(args)[0], pc.scope) {
      Err(d) => Err(d)
      Ok(VInt(i)) => Ok([i.to_double()])
      Ok(VReal(d)) =>
        if !d_finite(d) {
          Err(
            ctx_diag(ctx, "solve", span, "方程中出现非有限数值", ""),
          )
        } else {
          Ok([d])
        }
      Ok(_) =>
        Err(ctx_diag(ctx, "solve", span, "方程中出现非数值项", ""))
    }
  } else {
    match resolve_formula(ctx, name) {
      Some(def) => {
        if def.outputs.length() > 0 {
          return Err(
            ctx_diag(
              ctx, "solve", span, "方程中不能使用带回写的公式", "",
            ),
          )
        }
        if args.length() != def.params.length() {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{name} 需要 \{def.params.length()} 个参数,收到 \{args.length()} 个",
              "",
            ),
          )
        }
        // 递归与深度保护
        if ctx.path.contains(name) {
          let b = StringBuilder()
          for i, nm in ctx.path {
            if i > 0 {
              b.write_string(" → ")
            }
            b.write_string(nm)
          }
          b.write_string(" → ")
          b.write_string(name)
          return Err(
            ctx_diag(
              ctx,
              "limit",
              span,
              "检测到递归调用:\{b.to_string()}",
              "",
            ),
          )
        }
        if ctx.depth >= 64 {
          return Err(
            ctx_diag(
              ctx, "limit", span, "公式展开深度超过上限 64", "",
            ),
          )
        }
        // 实参求多项式
        let argpolys : Array[Array[Double]] = []
        for a in args {
          match eval_poly(pc, a) {
            Err(d) => return Err(d)
            Ok(p) => argpolys.push(p)
          }
        }
        ctx.depth += 1
        ctx.path.push(name)
        ctx.serial += 1
        // 复制 pscope 并绑定形参
        let ps2 : Map[String, Array[Double]] = Map([])
        for k, v in pc.pscope {
          ps2[k] = v
        }
        for pi in 0..<def.params.length() {
          ps2[def.params[pi]] = argpolys[pi]
        }
        let pc2 : PolyC = {
          ctx,
          scope: pc.scope,
          pscope: ps2,
          unknown: pc.unknown,
        }
        let r = match def.body {
          SExpr(be) => eval_poly(pc2, be)
          SAssign(_, _, _) =>
            Err(
              ctx_diag(
                ctx, "solve", span, "方程中不能使用带回写的公式", "",
              ),
            )
          SDef(_, _, _, _) =>
            Err(ctx_diag(ctx, "solve", span, "方程中出现非法结构", ""))
          SDecl(_, _, _) =>
            Err(ctx_diag(ctx, "solve", span, "方程中出现非法结构", ""))
        }
        ctx.depth -= 1
        let _ = ctx.path.pop()
        r
      }
      None =>
        // 普通变量或未定义
        match ctx.env.get(name) {
          Some(_) =>
            Err(
              ctx_diag(
                ctx,
                "solve",
                span,
                "\{name} 不是公式,不能调用",
                "",
              ),
            )
          None =>
            Err(
              ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""),
            )
        }
    }
  }
}

///|
fn ascii_lower_of2(name : String) -> String {
  if ascii_eq_ci(name, "solve") {
    "solve"
  } else if ascii_eq_ci(name, "each") {
    "each"
  } else if ascii_eq_ci(name, "sqrt") {
    "sqrt"
  } else if ascii_eq_ci(name, "sin") {
    "sin"
  } else if ascii_eq_ci(name, "cos") {
    "cos"
  } else {
    name
  }
}

///|
fn strip_group_list(args : Array[Expr]) -> Array[Expr] {
  let out : Array[Expr] = []
  for a in args {
    out.push(strip_group(a))
  }
  out
}

///|
fn poly_add(a : Array[Double], b : Array[Double]) -> Array[Double] {
  let n = if a.length() > b.length() { a.length() } else { b.length() }
  let out : Array[Double] = []
  for i in 0..<n {
    let x = if i < a.length() { a[i] } else { 0.0 }
    let y = if i < b.length() { b[i] } else { 0.0 }
    out.push(x + y)
  }
  out
}

///|
fn poly_sub(a : Array[Double], b : Array[Double]) -> Array[Double] {
  let n = if a.length() > b.length() { a.length() } else { b.length() }
  let out : Array[Double] = []
  for i in 0..<n {
    let x = if i < a.length() { a[i] } else { 0.0 }
    let y = if i < b.length() { b[i] } else { 0.0 }
    out.push(x - y)
  }
  out
}

///|
fn poly_mul(
  a : Array[Double],
  b : Array[Double],
) -> Result[Array[Double], String] {
  let deg = a.length() + b.length() - 2
  if deg > 40 {
    return Err("多项式次数过高")
  }
  let out : Array[Double] = []
  for _i in 0..<(a.length() + b.length() - 1) {
    out.push(0.0)
  }
  for i in 0..<a.length() {
    for j in 0..<b.length() {
      out[i + j] += a[i] * b[j]
    }
  }
  for c in out {
    if !d_finite(c) {
      return Err("多项式系数非有限")
    }
  }
  Ok(out)
}

///|
fn poly_pow(a : Array[Double], n : Int64) -> Result[Array[Double], String] {
  if n == 0L {
    return Ok([1.0])
  }
  let mut result : Array[Double] = [1.0]
  let mut base = a
  let mut k = n
  while k > 0L {
    if k % 2L == 1L {
      match poly_mul(result, base) {
        Err(s) => return Err(s)
        Ok(r) => result = r
      }
    }
    k = k / 2L
    if k > 0L {
      match poly_mul(base, base) {
        Err(s) => return Err(s)
        Ok(r) => base = r
      }
    }
  }
  Ok(result)
}

///|
fn poly_neg(a : Array[Double]) -> Array[Double] {
  let out : Array[Double] = []
  for c in a {
    out.push(-c)
  }
  out
}

///|
fn poly_trim(a : Array[Double]) -> Array[Double] {
  let mut n = a.length()
  while n > 0 && a[n - 1] == 0.0 {
    n -= 1
  }
  let out : Array[Double] = []
  for i in 0..<n {
    out.push(a[i])
  }
  out
}

///|
fn sort_doubles(a : Array[Double]) -> Array[Double] {
  let out : Array[Double] = []
  for x in a {
    out.push(x)
  }
  // 插入排序(互异实根,数量很小)
  for i in 1..<out.length() {
    let key = out[i]
    let mut j = i - 1
    while j >= 0 && out[j] > key {
      out[j + 1] = out[j]
      j -= 1
    }
    out[j + 1] = key
  }
  out
}
