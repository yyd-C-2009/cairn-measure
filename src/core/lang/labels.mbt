// R2.1 标签与引用运行时(主代理维护)。
//  - label["名", expr]:原样返回值、只求值一次、登记标签(表达式标签)。
//  - ref["名"]:返回 VRef 句柄;不复制、不重算;计算引用须目标已求值。
//  - 运行前只按表达式位置的 ref 构图检查计算依赖环(文字引用不在此列)。
//  - 标签运行态挂在 Ctx.r21;run_cells_ext 构造并在各 cell 间共享。

///|
priv struct R21LabelRuntime {
  info : LabelInfo
  value : Value?
  origin : String // "expr" | "editor"
}

///|
/// 一次 run 共享的 R2.1 状态(映射/数组为引用语义,复制 Ctx 后仍共享)。
priv struct R21RunState {
  labels : Map[String, R21LabelRuntime]
  order : Array[String]
  cell_values : Map[String, Value]
  options : RunOptions
  cell_ids : Array[String]
  static_labels : Map[String, String] // 名字→目标 cell(含后文 label 定义;仅用于前向诊断)
  r41_warnings : Array[R41WarningRec] // R4.1:不确定度边界警告(聚合计数)
}

///|
fn r21_empty_state() -> R21RunState {
  {
    labels: Map([]),
    order: [],
    cell_values: Map([]),
    options: r2_run_options_default(),
    cell_ids: [],
    static_labels: Map([]),
    r41_warnings: [],
  }
}

///|
fn r21_is_label_name_char(cp : Int) -> Bool {
  (cp >= 0x30 && cp <= 0x39) ||
  (cp >= 0x41 && cp <= 0x5A) ||
  (cp >= 0x61 && cp <= 0x7A) ||
  cp == 0x2D ||
  cp == 0x5F ||
  (cp >= 0x3400 && cp <= 0x4DBF) ||
  (cp >= 0x4E00 && cp <= 0x9FFF) ||
  (cp >= 0xF900 && cp <= 0xFAFF)
}

///|
/// 标签名:中文/ASCII 字母/数字/短横线/下划线;非空,长度有上限。
fn r2_valid_label_name(name : String) -> Bool {
  if name.is_empty() || name.length() > 128 {
    return false
  }
  for i in 0..<name.length() {
    if !r21_is_label_name_char(name[i].to_int()) {
      return false
    }
  }
  true
}

///|
fn r2_label_kind_of_value(v : Value) -> String {
  match v {
    VTable(_) => "table"
    VChart(_) => "chart"
    VFormula(_) => "formula"
    _ => "result"
  }
}

///|
/// 取当前 run 的扩展选项(供 plot/curve/overlay 采样使用)。
fn r2_current_options(ctx : Ctx) -> RunOptions {
  ctx.r21.options
}

///|
/// 从 "class" (如 label/ref 调用名) 匹配 ASCII 大小写不敏感。
fn r21_is_call(name : String, want : String) -> Bool {
  ascii_eq_ci(name, want)
}

///|
fn r21_scan_expr(
  e : Expr,
  refs : Array[String],
  labels : Array[String],
) -> Unit {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EMeasure(_, _, _, _, _, _, _) |
    EVar(_, _) | EBool(_, _) | EMissing(_) | EString(_, _) | ETable(_, _) => ()
    ECall(name, args, _) => {
      let mut start = 0
      if r21_is_call(name, "ref") {
        if args.length() >= 1 {
          match strip_group(args[0]) {
            EString(s, _) => refs.push(s)
            _ => ()
          }
        }
      } else if r21_is_call(name, "label") {
        if args.length() >= 1 {
          match strip_group(args[0]) {
            EString(s, _) => {
              labels.push(s)
              start = 1
            }
            _ => ()
          }
        }
      }
      for i in start..<args.length() {
        r21_scan_expr(args[i], refs, labels)
      }
    }
    EBinop(_, l, r, _) => {
      r21_scan_expr(l, refs, labels)
      r21_scan_expr(r, refs, labels)
    }
    ENeg(x, _) | ENot(x, _) | EGroup(x, _) => {
      r21_scan_expr(x, refs, labels)
    }
    EIndex(base, args, _) => {
      r21_scan_expr(base, refs, labels)
      for a in args {
        r21_scan_expr(a, refs, labels)
      }
    }
    EProperty(x, _, _) => r21_scan_expr(x, refs, labels)
    ERange(l, r, st, _) => {
      r21_scan_expr(l, refs, labels)
      r21_scan_expr(r, refs, labels)
      match st {
        Some(s) => r21_scan_expr(s, refs, labels)
        None => ()
      }
    }
    EEq(l, r, _) => {
      r21_scan_expr(l, refs, labels)
      r21_scan_expr(r, refs, labels)
    }
    ECompare(operands, _, _) => {
      for x in operands {
        r21_scan_expr(x, refs, labels)
      }
    }
    EIter(_, coll, _) => r21_scan_expr(coll, refs, labels)
    EArray(items, _) => {
      for x in items {
        r21_scan_expr(x, refs, labels)
      }
    }
    EArrow(_, body, _) => r21_scan_expr(body, refs, labels)
  }
}

///|
fn r21_scan_stmt(stmt : Stmt, refs : Array[String], labels : Array[String]) -> Unit {
  match stmt {
    SAssign(_, e, _) => r21_scan_expr(e, refs, labels)
    SDef(dec) => r21_scan_stmt(dec.body, refs, labels)
    SDecl(_, _, _) => ()
    SExpr(e) => r21_scan_expr(e, refs, labels)
    SFor(fs) => {
      r21_scan_expr(fs.iterable, refs, labels)
      for st in fs.body {
        r21_scan_stmt(st, refs, labels)
      }
    }
  }
}

///|
/// 计算依赖环 DFS:color 0=未访 1=访问中 2=完成;找到环写入 cycle 并返回 true。
fn r21_cycle_dfs(
  cid : String,
  edges : Map[String, Array[String]],
  color : Map[String, Int],
  path : Array[String],
  cycle : Array[String],
) -> Bool {
  color[cid] = 1
  path.push(cid)
  let nexts = match edges.get(cid) {
    Some(a) => a
    None => []
  }
  for nxt in nexts {
    let c = match color.get(nxt) {
      Some(x) => x
      None => 0
    }
    if c == 1 {
      // 回溯 path 中从 nxt 开始的环
      let mut start = 0
      for i in 0..<path.length() {
        if path[i] == nxt {
          start = i
          break
        }
      }
      for i in start..<path.length() {
        cycle.push(path[i])
      }
      cycle.push(nxt)
      return true
    }
    if c == 0 {
      if r21_cycle_dfs(nxt, edges, color, path, cycle) {
        return true
      }
    }
  }
  let _ = path.pop()
  color[cid] = 2
  false
}

///|
/// 运行前计算依赖检查:只统计表达式里的 ref["名"](注释/字符串/图注不算)。
/// 返回 Some(诊断) 表示成环;诊断定位到环上第一个 cell。
fn r21_check_cycles(
  cells : Array[CellInput],
  label_cell : Map[String, String],
  parsed : Array[Stmt?],
) -> Diagnostic? {
  let edges : Map[String, Array[String]] = Map([])
  let order : Array[String] = []
  for c in cells {
    order.push(c.id)
    edges[c.id] = []
  }
  for i, c in cells {
    let stmt = parsed[i]
    match stmt {
      None => ()
      Some(st) => {
        let refs : Array[String] = []
        let labels : Array[String] = []
        r21_scan_stmt(st, refs, labels)
        let out : Array[String] = []
        for nm in refs {
          match label_cell.get(nm) {
            Some(tc) => {
              if !out.contains(tc) {
                out.push(tc)
              }
            }
            None => ()
          }
        }
        edges[c.id] = out
      }
    }
  }
  let color : Map[String, Int] = Map([])
  for cid in order {
    let c = match color.get(cid) {
      Some(x) => x
      None => 0
    }
    if c == 0 {
      let path : Array[String] = []
      let cycle : Array[String] = []
      if r21_cycle_dfs(cid, edges, color, path, cycle) {
        let text = cycle.join(" → ")
        let where_id = if cycle.length() > 0 { cycle[0] } else { cid }
        let line = 1
        let col = 1
        return Some(
          {
            code: "params",
            cell: where_id,
            line,
            col_start: col,
            col_end: col + 1,
            message: "计算依赖成环:\{text};不能求值",
            hint: "文字引用(注释/图注/表注)可前向、可互引;表达式里的 ref[...] 必须形成无环的计算依赖",
          },
        )
      }
    }
  }
  None
}

///|
/// label["名", expr]:只求值一次,原样返回 expr 的值;登记标签。
fn r2_eval_label(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "label 需要 2 个参数:标签名和表达式,如 label[\"obs\", table[…]],收到 \{args.length()} 个",
        "label 保留原返回值,只求值一次",
      ),
    )
  }
  let name = match strip_group(args[0]) {
    EString(s, _) => s
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "label 的第一个参数必须是带双引号的标签名,如 label[\"obs\", …]",
          "标签名支持中文、字母、数字、短横线和下划线;不是变量名",
        ),
      )
  }
  if !r2_valid_label_name(name) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span_of(args[0]),
        "标签名「\{name}」不合法:只支持中文、字母、数字、短横线 - 和下划线 _,且不能为空",
        "示例:label[\"obs\", …] 或 label[\"fit-2\", …]",
      ),
    )
  }
  // 重名检查:同一目标单元格(含编辑器已登记的同名绑定)视为同一标签;不同目标 → 诊断。
  match ctx.r21.labels.get(name) {
    Some(rt) =>
      if rt.info.cell_id != ctx.cell {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[0]),
            "标签名「\{name}」已被单元格 \{rt.info.cell_id} 使用;标签名在项目内必须唯一",
            "换一个标签名;重复添加标签时编辑器会定位已有对象,不会新建",
          ),
        )
      }
    None => ()
  }
  // 只求值一次;任何失败不登记标签。
  let v = match eval_expr(ctx, args[1], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let kind = r2_label_kind_of_value(v)
  let info : LabelInfo = {
    name,
    cell_id: ctx.cell,
    kind,
    layer_id: "",
  }
  let existed = ctx.r21.labels.get(name) is Some(_)
  let existing_order = ctx.r21.labels.get(name)
  let _ = existing_order
  let origin = match ctx.r21.labels.get(name) {
    Some(rt) => rt.origin
    None => "expr"
  }
  ctx.r21.labels[name] = { info, value: Some(v), origin }
  if !existed {
    ctx.r21.order.push(name)
  }
  Ok(v)
}

///|
/// ref["名"]:返回句柄。不复制目标、不重算、不把编号当数值。
fn r2_eval_ref(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
) -> Result[Value, Diagnostic] {
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "ref 需要 1 个参数:标签名,如 ref[\"fit\"],收到 \{args.length()} 个",
        "文字引用写在注释/图注/表注/正文里,如 曲线见 ref[\"fit\"];表达式位置作对象句柄",
      ),
    )
  }
  let name = match strip_group(args[0]) {
    EString(s, _) => s
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "ref 的参数必须是带双引号的标签名,如 ref[\"fit\"]",
          "ref 按标签名解析,不是变量名,也不接受编号或算式",
        ),
      )
  }
  match ctx.r21.labels.get(name) {
    Some(rt) => {
      let cell = rt.info.cell_id
      let have_value = rt.value is Some(_) || ctx.r21.cell_values.get(cell) is Some(_)
      let resolved = if have_value {
        true
      } else {
        // 编辑器标签:目标单元格已存在但可能尚未执行(计算引用不能前向)
        false
      }
      Ok(
        VRef({
          name,
          target_cell: cell,
          target_kind: rt.info.kind,
          layer_id: rt.info.layer_id,
          resolved,
        }),
      )
    }
    None => {
      // 标签可能在后文以 label[...] 定义:仍返回指向其单元格的未解析句柄,
      // 便于 curve 等给出"计算引用不能前向"的准确诊断(文字引用不经过这里)。
      let tc = match ctx.r21.static_labels.get(name) {
        Some(c) => c
        None => ""
      }
      Ok(
        VRef({
          name,
          target_cell: tc,
          target_kind: "",
          layer_id: "",
          resolved: false,
        }),
      )
    }
  }
}

///|
/// 解析 ref 句柄目标值(供 curve 等使用);失败给出可读诊断。
/// 返回 (目标值, 目标单元格 id, 目标 kind, layer_id)。
fn r2_resolve_ref_value(
  ctx : Ctx,
  h : RefHandle,
  span : Span,
) -> Result[(Value, String, String, String), Diagnostic] {
  match ctx.r21.labels.get(h.name) {
    None =>
      match ctx.r21.static_labels.get(h.name) {
        Some(tc) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "标签「\{h.name}」指向的单元格 \{tc} 尚未求值;计算引用不能前向",
              "把目标定义写在引用之前;注释/图注/表注中的文字引用可以前向、可以互引",
            ),
          )
        None =>
          Err(
            ctx_diag(
              ctx,
              "undefined",
              span,
              "找不到标签「\{h.name}」:ref 只能引用已定义标签,不能把编号当数值",
              "先给目标对象添加标签,例如 label[\"fit\", scatter[…]] 或在详情里添加;文字引用可前向",
            ),
          )
      }
    Some(rt) => {
      let value : Value? = match rt.value {
        Some(v) => Some(v)
        None =>
          match ctx.r21.cell_values.get(rt.info.cell_id) {
            Some(v) => Some(v)
            None => None
          }
      }
      match value {
        None =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "标签「\{h.name}」指向的单元格 \{rt.info.cell_id} 尚未求值;计算引用不能前向",
              "把目标定义写在引用之前;注释/图注/表注中的文字引用可以前向、可以互引",
            ),
          )
        Some(v) => Ok((v, rt.info.cell_id, rt.info.kind, rt.info.layer_id))
      }
    }
  }
}

///|
/// 收集运行结果的标签清单(manifest + 表达式标签;顺序=首次登记顺序)。
fn r21_collect_labels(st : R21RunState) -> Array[LabelInfo] {
  let out : Array[LabelInfo] = []
  for nm in st.order {
    match st.labels.get(nm) {
      Some(rt) => out.push(rt.info)
      None => ()
    }
  }
  out
}

///|
/// 预登记编辑器标签清单(origin="editor";同名不同目标由协议/前端保证唯一)。
fn r21_register_manifest(st : R21RunState, labels : Array[LabelInfo]) -> Unit {
  for info in labels {
    match st.labels.get(info.name) {
      Some(_) => ()
      None => {
        st.labels[info.name] = { info, value: None, origin: "editor" }
        st.order.push(info.name)
      }
    }
  }
}

///|
/// 对当前 cell 的图形结果应用 UI 图层(overlays[cellId]);非图原样返回。
fn r21_apply_overlays_for_cell(ctx : Ctx, v : Value) -> Value {
  match v {
    VChart(ch) =>
      match ctx.r21.options.overlays.get(ctx.cell) {
        Some(specs) =>
          if specs.length() > 0 {
            VChart(r2_apply_chart_overlays(ctx, ch, specs))
          } else {
            VChart(ch)
          }
        None => VChart(ch)
      }
    other => other
  }
}
