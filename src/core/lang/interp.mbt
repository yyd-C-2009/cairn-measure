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
  r21 : R21RunState // R2.1:标签/引用/图层选项的共享运行态
  doc_id : String // R4.0:内容寻址的文档身份(隔离源 ID)
  propagation : PropagationConfig // R4.0:本求值上下文启用的传播方法
  callables : R41FuncStore // R4.1:本次 run 共享的函数对象表
  call_ids : Array[CallableId] // R4.1:当前函数调用栈(按稳定身份检测环)
  mut pure_depth : Int32 // R4.1:纯函数/约束谓词执行深度
  mut loop_iters : Int32 // R4.2:当前顶层 for 求值已消耗的迭代预算(嵌套共享)
  mut for_depth : Int32 // R4.2:当前 for 嵌套深度(测量源轮次隔离)
  loop_vars : Array[String] // R4.2:活动循环变量(只读绑定)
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
/// 读取预声明的持续约束信息(供 C 的量纲推断使用)。
fn lookup_decl(ctx : Ctx, name : String) -> VarInfo? {
  match ctx.env.get("$decl$\{name}") {
    Some(VVar(info)) => Some(info)
    _ => None
  }
}

///|
/// 值的中文类型描述(诊断用)。
fn describe_value_kind(v : Value) -> String {
  match v {
    VInt(_) => "整数"
    VReal(_) => "实数"
    VMeasure(_) => "测量量"
    VSeq(_) => "序列"
    VFormula(_) => "公式"
    VBool(_) => "布尔值"
    VMissing => "缺测"
    VArray(_) => "数组"
    VIter(_) => "迭代器"
    VTable(_) => "表格"
    VChart(_) => "散点图"
    VSolution(_) => "解集"
    VVar(_) => "未赋值声明"
    VRef(_) => "引用句柄"
    VDict(_) => "字典"
    VString(_) => "字符串"
    VCallable(_) => "函数"
  }
}

///|
fn bool_operand_error(
  ctx : Ctx,
  span : Span,
  opname : String,
  v : Value,
) -> Diagnostic {
  ctx_diag(
    ctx,
    "params",
    span,
    "\{opname} 的操作数必须是布尔值,收到\{describe_value_kind(v)}",
    "条件必须是布尔值;数值比较写成 1 < 2 这样的链",
  )
}

///|
/// 值的量纲指纹:数值为 ""(无量纲),测量量按其显示单位。
fn value_dim_key_of(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[String, Diagnostic] {
  match v {
    VInt(_) | VReal(_) => Ok("")
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => Ok(k)
      }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "比较需要数值或测量量,收到\{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
/// 比较用的中心值(VInt/VReal 折成实数;测量量取规范中心)。
fn value_center_of(v : Value) -> Double {
  match v {
    VInt(i) => i.to_double()
    VReal(d) => d
    VMeasure(m) => m.center_canonical
    _ => 0.0
  }
}

///|
/// 显示单位标签(量纲诊断用)。
fn value_unit_label(v : Value) -> String {
  match v {
    VMeasure(m) => b_unit_label(m.unit)
    _ => "无量纲"
  }
}

///|
/// 单对比较:数值按规范中心比较(同量纲即自动换算);布尔只支持 ==/!=。
fn compare_pair(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Bool, Diagnostic] {
  // R2.2:任一直接操作数缺测时,所有比较(含 ==/!= 与双缺测)都为 false。
  // 必须先于量纲/类型检查,不能把缺测折成 0 或 false 再比较。
  if a is VMissing || b is VMissing {
    return Ok(false)
  }
  match (a, b) {
    (VBool(x), VBool(y)) =>
      if op == "==" {
        Ok(x == y)
      } else if op == "!=" {
        Ok(x != y)
      } else {
        Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "布尔值只能用 == 或 != 比较",
            "",
          ),
        )
      }
    (VBool(_), _) | (_, VBool(_)) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "比较需要数值或测量量,布尔值只能与布尔值比较",
          "",
        ),
      )
    _ => {
      let da = match value_dim_key_of(ctx, a, span) {
        Err(d) => return Err(d)
        Ok(k) => k
      }
      let db = match value_dim_key_of(ctx, b, span) {
        Err(d) => return Err(d)
        Ok(k) => k
      }
      if da != db {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "量纲不一致:无法比较 \{value_unit_label(a)} 与 \{value_unit_label(b)}",
            "先换算成相同单位,如 1 m 与 90 cm",
          ),
        )
      }
      let ca = value_center_of(a)
      let cb = value_center_of(b)
      Ok(match op {
        "<" => ca < cb
        "<=" => ca <= cb
        ">" => ca > cb
        ">=" => ca >= cb
        "==" => ca == cb
        "!=" => ca != cb
        _ => false
      })
    }
  }
}

///|
/// 比较链求值:操作数从左到右各求值一次,相邻对惰性短路(遇假即停,
/// 不再求值后续操作数)。各相邻量同量纲自动换算,不兼容报 dimension。
fn eval_compare_chain(
  ctx : Ctx,
  operands : Array[Expr],
  ops : Array[String],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let mut left = match eval_expr(ctx, operands[0], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  for i in 0..<ops.length() {
    let right = match eval_expr(ctx, operands[i + 1], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let ok = match compare_pair(ctx, ops[i], left, right, span) {
      Err(d) => return Err(d)
      Ok(b) => b
    }
    if !ok {
      return Ok(VBool(false))
    }
    left = right
  }
  Ok(VBool(true))
}

///|
/// 内核入口:每个 run 从空环境开始,按序执行;遇错停止,只保留此前结果。
pub fn run_cells(cells : Array[CellInput]) -> RunOutcome {
  run_cells_ext(cells, r2_run_options_default())
}

///|
/// R2.1 入口:带标签清单 / 图层覆盖 / 缩放窗口 / 采样选项。
/// 先按表达式位置 ref 构图检查计算依赖环;再按序执行;成功后登记表达式标签与 cell 值。
pub fn run_cells_ext(
  cells : Array[CellInput],
  options : RunOptions,
) -> RunOutcome {
  r40_run_cells_impl(cells, options, r40_default_eval_options())
}

///|
/// R4.0 入口:显式传入求值上下文(传播方法、文档身份、资源/可靠性配置)。
pub fn run_cells_with_eval_options(
  cells : Array[CellInput],
  options : RunOptions,
  eval_options : EvalOptions,
) -> RunOutcome {
  r40_run_cells_impl(cells, options, eval_options)
}

///|
/// 内部实现:所有 run 共用;每次调用构造独立环境与上下文,不共享可变全局。
fn r40_run_cells_impl(
  cells : Array[CellInput],
  options : RunOptions,
  eval_options : EvalOptions,
) -> RunOutcome {
  let env : Map[String, Value] = Map([])
  let formulas : Map[String, FormulaDef] = Map([])
  let callables = r41_new_func_store()
  let results : Array[CellResult] = []
  let errors : Array[Diagnostic] = []
  match r40_validate_propagation(eval_options.propagation) {
    Err(msg) => {
      let cell_id = if cells.length() > 0 {
        cells[0].id
      } else {
        ""
      }
      errors.push({
        code: "params",
        cell: cell_id,
        line: 1,
        col_start: 1,
        col_end: 1,
        message: msg,
        hint: "当前阶段仅支持 linear_covariance;Taylor/MonteCarlo/Interval/Affine 为预留方法",
      })
      return { results, errors, labels: [], warnings: [] }
    }
    Ok(_) => ()
  }
  let doc_id = if eval_options.doc_id != "" {
    eval_options.doc_id
  } else {
    r40_doc_fingerprint(cells, options)
  }
  let st : R21RunState = {
    labels: Map([]),
    order: [],
    cell_values: Map([]),
    options,
    cell_ids: cells.map(fn(c) { c.id }),
    static_labels: Map([]),
    r41_warnings: [],
  }
  r21_register_manifest(st, options.labels)
  // 先解析全部 cell(仅用于计算依赖环检查;求值仍按序,遇错停止)。
  let parsed : Array[Result[Stmt?, Diagnostic]] = []
  for cell in cells {
    parsed.push(parse_cell_source(cell.id, cell.source))
  }
  let mut has_parse_error = false
  for pr in parsed {
    if pr is Err(_) {
      has_parse_error = true
    }
  }
  if !has_parse_error {
    let label_cell : Map[String, String] = Map([])
    for info in options.labels {
      if !label_cell.contains(info.name) {
        label_cell[info.name] = info.cell_id
      }
    }
    for i, cell in cells {
      let stmt_opt : Stmt? = match parsed[i] {
        Ok(s) => s
        Err(_) => None
      }
      match stmt_opt {
        None => ()
        Some(stmt) => {
          let refs : Array[String] = []
          let labels : Array[String] = []
          r21_scan_stmt(stmt, refs, labels)
          for nm in labels {
            if !label_cell.contains(nm) {
              label_cell[nm] = cell.id
            }
          }
        }
      }
    }
    for nm, cid in label_cell {
      st.static_labels[nm] = cid
    }
    let parsed_stmts : Array[Stmt?] = []
    for pr in parsed {
      parsed_stmts.push(match pr {
        Ok(s) => s
        Err(_) => None
      })
    }
    match r21_check_cycles(cells, label_cell, parsed_stmts) {
      Some(d) => {
        errors.push(d)
        return { results, errors, labels: r21_collect_labels(st), warnings: r41_collect_warnings(st) }
      }
      None => ()
    }
  }
  for i, cell in cells {
    match parsed[i] {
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
          r21: st,
          doc_id,
          propagation: eval_options.propagation,
          callables,
          call_ids: [],
          pure_depth: 0,
          loop_iters: 0,
          for_depth: 0,
          loop_vars: [],
        }
        match exec_stmt(ctx, stmt) {
          Ok(v) => {
            st.cell_values[cell.id] = v
            // 表达式标签指向该 cell 的返回值:用最终结果(含 overlay 后的图)更新。
            for nm in st.order {
              match st.labels.get(nm) {
                Some(rt) =>
                  if rt.origin == "expr" && rt.info.cell_id == cell.id {
                    st.labels[nm] = {
                      info: rt.info,
                      value: Some(v),
                      origin: rt.origin,
                    }
                  }
                None => ()
              }
            }
            results.push({ id: cell.id, value: v })
          }
          Err(d) => {
            errors.push(d)
            break
          }
        }
      }
    }
  }
  {
    results,
    errors,
    labels: r21_collect_labels(st),
    warnings: r41_collect_warnings(st),
  }
}

///|
fn exec_stmt(ctx : Ctx, stmt : Stmt) -> Result[Value, Diagnostic] {
  match stmt {
    SAssign(name, e, _span) =>
      match eval_expr(ctx, e, empty_scope()) {
        Err(d) => Err(d)
        Ok(v) => {
          // 预声明的持续量纲约束:可换算,不可改量纲
          let stored : Value = match ctx.env.get("$decl$\{name}") {
            Some(VVar(info)) =>
              if info.unit.length() > 0 {
                match v {
                  VMeasure(m) => {
                    let dk = match unit_dim_key(m.unit) {
                      Err(s) =>
                        return Err(ctx_diag(ctx, "dimension", span_of(e), s, ""))
                      Ok(k) => k
                    }
                    if dk != info.dim_key {
                      return Err(
                        ctx_diag(
                          ctx,
                          "dimension",
                          span_of(e),
                          "\{name} 已声明为 \{info.unit_text},赋值量纲必须一致(收到 \{b_unit_label(m.unit)})",
                          "可换算单位(如 300 cm → 3 m),不能改变量纲",
                        ),
                      )
                    }
                    match r40_measure_convert(ctx, m, info.unit, span_of(e)) {
                      Ok(m2) => VMeasure(m2)
                      Err(s) =>
                        return Err(
                          ctx_diag(ctx, r40_measure_err_code(s), span_of(e), s, ""),
                        )
                    }
                  }
                  VInt(_) | VReal(_) =>
                    return Err(
                      ctx_diag(
                        ctx,
                        "dimension",
                        span_of(e),
                        "\{name} 已声明为 \{info.unit_text},赋值需要相同量纲",
                        "试试 3 \{info.unit_text}",
                      ),
                    )
                  other =>
                    return Err(
                      ctx_diag(
                        ctx,
                        "params",
                        span_of(e),
                        "\{name} 已声明为 \{info.unit_text},不能赋 \{describe_value_kind(other)}",
                        "",
                      ),
                    )
                }
              } else {
                v
              }
            _ => v
          }
          ctx.env[name] = stored
          // 变量与公式同namespace:后写覆盖同名公式
          let _ = ctx.formulas.remove(name)
          Ok(stored)
        }
      }
    SDef(dec) => {
      let name = dec.name
      let params : Array[String] = dec.params.map(fn(p) { p.name })
      let body = dec.body
      let span = dec.span
      if body is SExpr(_) {
        // R4.1 纯函数对象:声明只建立函数对象,不执行函数体。
        return r41_define_func(ctx, dec)
      }
      // 旧版回写公式保留兼容入口,与纯 Func 分离;不支持参数约束。
      for pd in dec.params {
        if !(pd.type_desc is TDAny) ||
          pd.has_unit ||
          pd.range is Some(_) ||
          pd.pred is Some(_) {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "带回写公式不支持参数类型/定义域约束",
              "请将回写公式保留为旧入口,纯计算函数使用表达式体",
            ),
          )
        }
      }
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
        SDef(_) => ()
        SDecl(_, _, _) => ()
        SFor(_) => ()
      }
      let def : FormulaDef = { name, params, outputs, body, }
      ctx.formulas[name] = def
      let _ = ctx.env.remove(name)
      Ok(VFormula(FormulaSig::{ name, params, outputs, }))
    }
    SDecl(name, unit, span) => {
      // var 预声明:未赋值以 VVar(info) 存入 env(读取必须报错,不等于零)。
      // 持续量纲约束另存于 "$decl$"+名称(用户名不可能含 $,无碰撞),
      // 供后续赋值校验与 C 的量纲推断读取(lookup_decl)。
      if ctx.env.get(name) is Some(_) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "名称 \{name} 已定义,不能重复声明",
            "如需换算请直接赋值",
          ),
        )
      }
      let atoms : Array[UnitAtom] = match unit {
        Some(a) => a
        None => []
      }
      let dk = match unit_dim_key(atoms) {
        Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
        Ok(k) => k
      }
      let info : VarInfo = {
        name,
        unit: atoms,
        unit_text: unit_display(atoms),
        dim_key: dk,
      }
      ctx.env[name] = VVar(info)
      ctx.env["$decl$\{name}"] = VVar(info)
      Ok(VVar(info))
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
    SFor(fs) => eval_for_stmt(ctx, fs)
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
        Some(VCallable(id)) =>
          if id.generation == ctx.callables.generation {
            match ctx.callables.entries.get(id.slot) {
              Some(def) => Some(def.legacy)
              None => None
            }
          } else {
            None
          }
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
    SDef(_) => Ok((VInt(0L), [])) // 解析层已禁止,不会到达
    SFor(fs) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          fs.span,
          "公式体不支持 for 语句",
          "for 是语句级控制流,函数仍然只承担纯计算",
        ),
      )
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
      // 测量量源标识:doc/内容前缀 + cellid:L<行>:n<节点序号>;公式内/迭代中追加调用路径
      let local_base = "\{ctx.cell}:L\{span.line}:n\{_node}"
      let base = r40_source_id(ctx.doc_id, local_base)
      let src = if ctx.depth > 0 ||
        ctx.indexes.length() > 0 ||
        ctx.for_depth > 0 {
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
        Some(s) => measure_make_ext(center, s, atoms, src)
        None => measure_make_ext(center, 0.0, atoms, src)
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
      // R4.1:函数调用帧的动态绑定快照(不污染调用者局部变量)
      if scope.contains("$r41d$") {
        match scope.get("$r41d$" + name) {
          Some(v) => return Ok(v)
          None => ()
        }
      }
      match ctx.env.get(name) {
        Some(VVar(info)) => {
          let _ = info
          return Err(
            ctx_diag(
              ctx,
              "undefined",
              span,
              "\{name} 已声明但尚未赋值",
              "未赋值不等于 0;先赋值,或作为 solve/nsolve 的未知量使用",
            ),
          )
        }
        Some(v) => return Ok(v)
        None => ()
      }
      match ctx.formulas.get(name) {
        Some(def) => {
          if ctx.pure_depth > 0 && def.outputs.length() > 0 {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "纯函数不能引用带回写的旧公式「\{name}」",
                "旧回写公式保留在顶层兼容入口,不能包装成纯 Func",
              ),
            )
          }
          return Ok(
            VFormula(FormulaSig::{
              name: def.name,
              params: def.params,
              outputs: def.outputs,
            }),
          )
        }
        None => ()
      }
      if ascii_eq_ci(name, "pi") {
        return Ok(VReal(pi_value()))
      }
      if ascii_eq_ci(name, "e") {
        // 欧拉常量(与 pi 同路径,忽略 ASCII 大小写);1e-3 词法不受影响
        return Ok(VReal(2.718281828459045))
      }
      if is_math_func_name(name) {
        match r41_builtin_callable_id(name) {
          Some(id) => return Ok(VCallable(id))
          None => ()
        }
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
      if op == "&&" {
        // R2.2:任一直接操作数缺测 → false;左侧 false 的短路仍屏蔽右侧无关错误。
        match eval_expr(ctx, l, scope) {
          Err(d) => Err(d)
          Ok(VMissing) => Ok(VBool(false))
          Ok(VBool(false)) => Ok(VBool(false))
          Ok(VBool(true)) =>
            match eval_expr(ctx, r, scope) {
              Err(d) => Err(d)
              Ok(VMissing) => Ok(VBool(false))
              Ok(VBool(b)) => Ok(VBool(b))
              Ok(other) =>
                Err(bool_operand_error(ctx, span, "&&/and", other))
            }
          Ok(other) => Err(bool_operand_error(ctx, span, "&&/and", other))
        }
      } else if op == "||" {
        // R2.2:true or _ 也必须为 false,因此左侧 true 时仍需探测右侧缺测;
        // 右侧若求值出错,保留旧短路的错误屏蔽(返回 true)。
        match eval_expr(ctx, l, scope) {
          Err(d) => Err(d)
          Ok(VMissing) => Ok(VBool(false))
          Ok(VBool(true)) =>
            match eval_expr(ctx, r, scope) {
              Ok(VMissing) => Ok(VBool(false))
              _ => Ok(VBool(true))
            }
          Ok(VBool(false)) =>
            match eval_expr(ctx, r, scope) {
              Err(d) => Err(d)
              Ok(VMissing) => Ok(VBool(false))
              Ok(VBool(b)) => Ok(VBool(b))
              Ok(other) =>
                Err(bool_operand_error(ctx, span, "||/or", other))
            }
          Ok(other) => Err(bool_operand_error(ctx, span, "||/or", other))
        }
      } else if op == "xor" {
        // 二元异或:两侧都求值;任一直接操作数缺测 → false。
        match eval_expr(ctx, l, scope) {
          Err(d) => Err(d)
          Ok(VMissing) => Ok(VBool(false))
          Ok(VBool(a)) =>
            match eval_expr(ctx, r, scope) {
              Err(d) => Err(d)
              Ok(VMissing) => Ok(VBool(false))
              Ok(VBool(b)) => Ok(VBool(a != b))
              Ok(other) => Err(bool_operand_error(ctx, span, "xor", other))
            }
          Ok(other) => Err(bool_operand_error(ctx, span, "xor", other))
        }
      } else {
        match eval_expr(ctx, l, scope) {
          Err(d) => Err(d)
          Ok(lv) =>
            match eval_expr(ctx, r, scope) {
              Err(d) => Err(d)
              Ok(rv) => binop_vals(ctx, op, lv, rv, span)
            }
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
    ENot(x, span) =>
      match eval_expr(ctx, x, scope) {
        Err(d) => Err(d)
        Ok(VBool(b)) => Ok(VBool(!b))
        Ok(other) => Err(bool_operand_error(ctx, span, "not/!", other))
      }
    ECompare(operands, ops, span) =>
      eval_compare_chain(ctx, operands, ops, span, scope)
    EArrow(_, _, span) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "箭头谓词只能用于数组筛选/迭代参数,不能单独求值",
          "如 a[x -> x > 0]",
        ),
      )
    EString(_, span) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "字符串字面量只能作为 label/ref 的名称参数,不能单独求值",
          "标签名写成 label[\"obs\", 表达式] 或 ref[\"obs\"];正文/图注里的 ref[\"obs\"] 是文字引用",
        ),
      )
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
  if name == "__dict__" {
    return r40_eval_dict_literal(ctx, args, span, scope)
  }
  if name == "__capture__" {
    if args.length() != 1 {
      return Err(ctx_diag(ctx, "syntax", span, "$ 冻结表达式需要一个操作数", ""))
    }
    return r41_eval_call_arg(ctx, args[0], scope)
  }
  if name == "__in__" {
    return r41_eval_in_call(ctx, args, span, scope)
  }
  if name == "__in_interval__" {
    return r41_eval_in_interval(ctx, args, span, scope)
  }
  // R4.1 统一分派:先解析局部参数/动态快照/文档环境中的实际 Value。
  let bound_value : Value? = match scope.get(name) {
    Some(v) => Some(v)
    None =>
      if scope.contains("$r41d$") {
        match scope.get("$r41d$" + name) {
          Some(v) => Some(v)
          None => ctx.env.get(name)
        }
      } else {
        ctx.env.get(name)
      }
  }
  match bound_value {
    Some(v) => return r41_dispatch_call_value(ctx, v, name, args, span, scope)
    None => ()
  }
  // R4.0 新增内省/字典接口不保留为硬关键字:若旧文档已有同名变量/公式绑定,
  // 优先沿用旧绑定(局部遮蔽),未绑定时才走内省/字典内置。
  let shadowed = scope.contains(name) ||
    ctx.env.contains(name) ||
    ctx.formulas.contains(name)
  if !shadowed {
    match r40_try_introspect_call(ctx, name, args, span, scope) {
      Some(r) => return r
      None => ()
    }
    match r41_try_func_introspect(ctx, name, args, span, scope) {
      Some(r) => return r
      None => ()
    }
  }
  if !shadowed && (ascii_eq_ci(name, "keys") || ascii_eq_ci(name, "values")) {
    if args.length() != 1 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 需要 1 个参数字典,收到 \{args.length()} 个",
          "示例:keys[d]",
        ),
      )
    }
    let dv = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    match dv {
      VDict(d) =>
        if ascii_eq_ci(name, "keys") {
          return Ok(r40_dict_keys_value(ctx, d, span))
        } else {
          return Ok(r40_dict_values_value(ctx, d, span))
        }
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{name} 需要字典,得到 \{describe_value_kind(other)}",
            "",
          ),
        )
    }
  }
  if ascii_eq_ci(name, "label") {
    return r2_eval_label(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "ref") {
    return r2_eval_ref(ctx, args, span)
  }
  if ascii_eq_ci(name, "plot") {
    let r = r2_eval_plot(ctx, args, span, scope)
    return match r {
      Ok(v) => Ok(r21_apply_overlays_for_cell(ctx, v))
      Err(d) => Err(d)
    }
  }
  if ascii_eq_ci(name, "dataset") {
    return r31_eval_dataset(ctx, args, span)
  }
  if ascii_eq_ci(name, "mask") {
    return r31_eval_mask(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "col") {
    return r31_eval_col(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "sortby") {
    return r31_eval_sortby(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "interp") {
    return r31_eval_interp(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "diff") {
    return r31_eval_diff(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "trapz") {
    return r31_eval_trapz(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "baseline") {
    return r33_eval_baseline(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "peaks") {
    return r33_eval_peaks(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "peakfit") {
    return r33_eval_peakfit(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "curve") {
    if args.length() != 2 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "curve 需要 2 个参数:目标图引用与纵轴表达式(多个表达式用花括号),收到 \{args.length()} 个",
          "示例:curve[ref[\"fit\"], {t^2, 1.01*t^2}];目标图必须横轴直接绑定当前参数",
        ),
      )
    }
    let av = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let target = match av {
      VRef(h) =>
        match r2_resolve_ref_value(ctx, h, span_of(args[0])) {
          Err(d) => return Err(d)
          Ok((v, _tc, _tk, _li)) => v
        }
      VChart(ch) => VChart(ch)
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[0]),
            "curve 的第一个参数必须是 ref[\"标签\"] 或图形对象,得到 \{describe_value_kind(other)}",
            "示例:label[\"fit\", scatter[t, y[t+1], t in 0..4]] 后写 curve[ref[\"fit\"], {t^2, 1.01*t^2}]",
          ),
        )
    }
    let ch = match target {
      VChart(ch) => ch
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[0]),
            "curve 的目标必须是图形对象,得到 \{describe_value_kind(other)};表格/行/公式不能叠加连续曲线",
            "ref 指向图形标签,例如 label[\"fit\", scatter[…]]",
          ),
        )
    }
    if !ch.can_curve {
      let why = if ch.curve_reason != "" {
        ch.curve_reason
      } else {
        "横轴不是当前迭代参数的直接绑定"
      }
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "目标图不能叠加连续曲线:\{why}",
          "只在横轴直接写迭代参数(可加括号,如 scatter[(t), y[t+1], it])时允许;x[t]、t^2、2*t、t+0、手动点集都不行;一般参数 scatter 仍可画散点",
        ),
      )
    }
    let exprs : Array[Expr] = match strip_group(args[1]) {
      EArray(items, _) => items
      other => [other]
    }
    if exprs.length() == 0 {
      return Err(
        ctx_diag(ctx, "params", span_of(args[1]), "curve 至少需要一个纵轴表达式", "示例:curve[ref[\"fit\"], {t^2, 1.01*t^2}]"),
      )
    }
    let r = r2_eval_curve_chart(ctx, ch, exprs, span, scope)
    return match r {
      Ok(v) => Ok(r21_apply_overlays_for_cell(ctx, v))
      Err(d) => Err(d)
    }
  }
  if ascii_eq_ci(name, "fitnl") {
    return fit_eval_fitnl(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "fitpred") {
    return fit_eval_fitpred(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "fit") {
    if args.length() != 2 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fit 需要 2 个参数:目标图引用与次数(1 或 2),收到 \{args.length()} 个",
          "示例:fit[ref[\"fit\"], 1] 或 fit[ref[\"fit\"], 2]",
        ),
      )
    }
    let av = match eval_expr(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let target = match av {
      VRef(h) =>
        match r2_resolve_ref_value(ctx, h, span_of(args[0])) {
          Err(d) => return Err(d)
          Ok((v, _tc, _tk, _li)) => v
        }
      VChart(ch) => VChart(ch)
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[0]),
            "fit 的第一个参数必须是 ref[\"标签\"] 或图形对象,得到 \{describe_value_kind(other)}",
            "示例:label[\"fit\", scatter[x[n], y[n], n in 1..4]] 后写 fit[ref[\"fit\"], 1]",
          ),
        )
    }
    let ch = match target {
      VChart(ch) => ch
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[0]),
            "fit 的目标必须是图形对象,得到 \{describe_value_kind(other)};表格/行/公式不能拟合",
            "ref 指向图形标签,例如 label[\"fit\", scatter[…]]",
          ),
        )
    }
    let degree = match eval_expr(ctx, args[1], scope) {
      Err(d) => return Err(d)
      Ok(VInt(i)) =>
        if i == 1L || i == 2L {
          i.to_int()
        } else {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span_of(args[1]),
              "fit 次数只能是 1(直线)或 2(二次多项式),收到 \{i}",
              "示例:fit[ref[\"fit\"], 1]",
            ),
          )
        }
      Ok(VReal(d)) =>
        if d == 1.0 || d == 2.0 {
          d.to_int()
        } else {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span_of(args[1]),
              "fit 次数只能是 1(直线)或 2(二次多项式)",
              "示例:fit[ref[\"fit\"], 1]",
            ),
          )
        }
      Ok(other) =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[1]),
            "fit 次数必须是整数 1 或 2,得到 \{describe_value_kind(other)}",
            "示例:fit[ref[\"fit\"], 2]",
          ),
        )
    }
    let r = r2_eval_fit_chart(ctx, ch, degree, span)
    return match r {
      Ok(v) => Ok(r21_apply_overlays_for_cell(ctx, v))
      Err(d) => Err(d)
    }
  }
  if ascii_eq_ci(name, "solve") || ascii_eq_ci(name, "nsolve") {
    return r2_dispatch_solve(ctx, name, args, span, scope)
  } else if ascii_eq_ci(name, "deming") {
    return eval_deming(ctx, args, span, scope)
  }
  if ascii_eq_ci(name, "each") {
    return eval_each(ctx, args, span, scope)
  }
  // 数学函数名只查 math_eval 的 MathOp 表（含 min/max），不再重复列名单。
  if is_math_func_name(name) {
    return r2_eval_math(ctx, name, args, span, scope)
  }
  if ascii_eq_ci(name, "scatter") {
    return match r2_eval_scatter(ctx, args, span, scope) {
      Ok(v) => Ok(r21_apply_overlays_for_cell(ctx, v))
      Err(d) => Err(d)
    }
  }
  if ascii_eq_ci(name, "pi") {
    return Err(
      ctx_diag(ctx, "params", span, "pi 是常量,不能作为函数调用", ""),
    )
  }
  if ascii_eq_ci(name, "e") {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "e 是常量,不能作为函数调用",
        "指数写 e^x",
      ),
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
  if args.length() == 2 {
    // R2 两参形式:each[表达式, 迭代器];迭代器来自 n in collection
    match eval_expr(ctx, args[1], scope) {
      Err(d) => return Err(d)
      Ok(VIter(it)) =>
        return r2_eval_each_iter(ctx, args[0], VIter(it), span, scope)
      Ok(other) =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[1]),
            "each 两参形式的第二个参数需要是迭代器(n in …)",
            "试试 each[a[n]^2, n in 1..4]",
          ),
        )
    }
  }
  if args.length() != 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "each 需要三个参数:表达式、索引名、次数(或两参:表达式、迭代器)",
        "试试 each[i^2, i, 10] 或 each[a[n]^2, n in 1..4]",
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
  match r2_try_array_neg(ctx, v, span) {
    Some(r) => return r
    None => ()
  }
  match v {
    VInt(i) =>
      if i == -9223372036854775808L {
        Err(ctx_diag(ctx, "domain", span, "整数溢出", ""))
      } else {
        Ok(VInt(-i))
      }
    VReal(d) => Ok(VReal(-d))
    VMeasure(m) =>
      match r40_measure_neg(ctx, m, span) {
        Err(s) => Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
        Ok(m2) =>
          if !b_measure_finite(m2) {
            Err(ctx_diag(ctx, "domain", span, "数值溢出:结果不是有限实数", ""))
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
  match r2_try_array_binop(ctx, op, a, b, span) {
    Some(r) => return r
    None => ()
  }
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
  // 第二轮:缺测传播;其余非数值类型(布尔、迭代器、解/声明等)不得被静默折算成 0。
  if a is VMissing || b is VMissing {
    return Ok(VMissing)
  }
  let a_numeric = a is VInt(_) || a is VReal(_) || a is VMeasure(_)
  let b_numeric = b is VInt(_) || b is VReal(_) || b is VMeasure(_)
  if !a_numeric || !b_numeric {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "运算符 \{op} 需要数值或测量量,收到 \{value_kind(a)} 与 \{value_kind(b)}",
        "",
      ),
    )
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
    match r40_measure_pow(ctx, m, n, span) {
      Err(s) => Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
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
      (Ok(x), Ok(y)) =>
        match r40_measure_binary(ctx, op, x, y, span) {
          Err(s) => Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
          Ok(m2) =>
            if !b_measure_finite(m2) {
              Err(ctx_diag(ctx, "domain", span, "数值溢出:结果不是有限实数", ""))
            } else {
              Ok(VMeasure(m2))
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
        "仅支持一至五次多项式(方程内不能用 \{canonical_call_name(name)})",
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
          "仅支持一至五次多项式(\{canonical_call_name(name)} 内含未知量)",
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
          SDef(_) =>
            Err(ctx_diag(ctx, "solve", span, "方程中出现非法结构", ""))
          SDecl(_, _, _) =>
            Err(ctx_diag(ctx, "solve", span, "方程中出现非法结构", ""))
          SFor(_) =>
            Err(ctx_diag(ctx, "solve", span, "方程中不能使用 for 语句", ""))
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

///|
/// R4.2:循环体内赋值沿用声明量纲约束,但只更新当前可见绑定;
/// 不存在的名称在当前轮局部环境新建,由调用方在轮次结束时清理。
fn loop_assign_stmt(
  ctx : Ctx,
  name : String,
  e : Expr,
  name_span : Span,
  created : Array[String],
) -> Result[Value, Diagnostic] {
  if ctx.loop_vars.contains(name) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        name_span,
        "不能修改循环变量 \{name}",
        "循环变量在循环体内只读;把累加结果写到循环外的变量",
      ),
    )
  }
  let v = match eval_expr(ctx, e, empty_scope()) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let stored : Value = match ctx.env.get("$decl$\{name}") {
    Some(VVar(info)) =>
      if info.unit.length() > 0 {
        match v {
          VMeasure(m) => {
            let dk = match unit_dim_key(m.unit) {
              Err(s) =>
                return Err(
                  ctx_diag(ctx, "dimension", span_of(e), s, ""),
                )
              Ok(k) => k
            }
            if dk != info.dim_key {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span_of(e),
                  "\{name} 已声明为 \{info.unit_text},赋值量纲必须一致(收到 \{b_unit_label(m.unit)})",
                  "可换算单位(如 300 cm → 3 m),不能改变量纲",
                ),
              )
            }
            match r40_measure_convert(ctx, m, info.unit, span_of(e)) {
              Ok(m2) => VMeasure(m2)
              Err(s) =>
                return Err(
                  ctx_diag(
                    ctx,
                    r40_measure_err_code(s),
                    span_of(e),
                    s,
                    "",
                  ),
                )
            }
          }
          VInt(_) | VReal(_) =>
            return Err(
              ctx_diag(
                ctx,
                "dimension",
                span_of(e),
                "\{name} 已声明为 \{info.unit_text},赋值需要相同量纲",
                "试试 3 \{info.unit_text}",
              ),
            )
          other =>
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(e),
                "\{name} 已声明为 \{info.unit_text},不能赋 \{describe_value_kind(other)}",
                "",
              ),
            )
        }
      } else {
        v
      }
    _ => v
  }
  let existed = ctx.env.contains(name)
  ctx.env[name] = stored
  if !existed {
    created.push(name)
  } else if !created.contains(name) {
    // 外层已有变量:与顶层赋值一致,后写覆盖同名公式
    let _ = ctx.formulas.remove(name)
  }
  Ok(stored)
}

///|
/// R4.2:循环体内 var 声明进入当前轮局部环境,并在轮次结束时清理。
fn loop_decl_stmt(
  ctx : Ctx,
  name : String,
  unit : Array[UnitAtom]?,
  span : Span,
  created : Array[String],
) -> Result[Value, Diagnostic] {
  if ctx.env.get(name) is Some(_) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "名称 \{name} 已定义,不能重复声明",
        "循环体内声明属于本轮局部作用域,不能与可见名称重名",
      ),
    )
  }
  let atoms : Array[UnitAtom] = match unit {
    Some(a) => a
    None => []
  }
  let dk = match unit_dim_key(atoms) {
    Err(s) => return Err(ctx_diag(ctx, "dimension", span, s, ""))
    Ok(k) => k
  }
  let info : VarInfo = {
    name,
    unit: atoms,
    unit_text: unit_display(atoms),
    dim_key: dk,
  }
  ctx.env[name] = VVar(info)
  ctx.env["$decl$\{name}"] = VVar(info)
  created.push(name)
  created.push("$decl$\{name}")
  Ok(VVar(info))
}

///|
/// R4.2:循环体语句执行。SExpr 只求表达式,不触发旧回写公式写入外部变量。
fn exec_for_body_stmt(
  ctx : Ctx,
  stmt : Stmt,
  created : Array[String],
) -> Result[Value, Diagnostic] {
  match stmt {
    SAssign(name, e, span) => loop_assign_stmt(ctx, name, e, span, created)
    SDecl(name, unit, span) => loop_decl_stmt(ctx, name, unit, span, created)
    SExpr(e) => eval_expr(ctx, e, empty_scope())
    SFor(fs) => eval_for_stmt(ctx, fs)
    SDef(dec) =>
      Err(
        ctx_diag(
          ctx,
          "syntax",
          dec.span,
          "定义只能出现在顶层",
          "循环体内只允许赋值、var 声明、表达式和嵌套 for",
        ),
      )
  }
}

///|
/// R4.2:for 迭代对象求值一次并快照:范围、VArray、VSeq、VIter。
/// 遍历顺序与输入序列一致;不引入新的数组类型。
fn for_iterable_values(
  ctx : Ctx,
  iterable : Expr,
) -> Result[Array[Value], Diagnostic] {
  let scope = empty_scope()
  match strip_group(iterable) {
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
    _ =>
      match eval_expr(ctx, iterable, scope) {
        Err(d) => Err(d)
        Ok(VArray(a)) => {
          let out : Array[Value] = []
          for v in a.data {
            out.push(v)
          }
          Ok(out)
        }
        Ok(VSeq(items)) => {
          let out : Array[Value] = []
          for v in items {
            out.push(v)
          }
          Ok(out)
        }
        Ok(VIter(it)) => {
          let out : Array[Value] = []
          for item in it.items {
            out.push(item.value)
          }
          Ok(out)
        }
        Ok(other) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span_of(iterable),
              "for 的迭代对象必须是范围或数组/序列,得到 \{describe_value_kind(other)}",
              "试试 for (i in 1..10) 或 for (v in a)",
            ),
          )
      }
  }
}

///|
fn for_budget_diag(ctx : Ctx, span : Span) -> Diagnostic {
  ctx_diag(
    ctx,
    "limit",
    span,
    "循环执行超过 10000 次迭代上限",
    "每个顶层 for 求值最多 10000 次迭代,嵌套循环共享同一预算",
  )
}

///|
/// R4.2 语句级 for:顶层求值建立 10000 次迭代预算,嵌套 for 共享同一预算。
/// 循环变量与每轮局部变量通过 env 绑定管理,退出/轮次结束恢复,不修改共享对象。
fn eval_for_stmt(ctx : Ctx, fs : ForStmt) -> Result[Value, Diagnostic] {
  let values = match for_iterable_values(ctx, fs.iterable) {
    Err(d) => return Err(d)
    Ok(a) => a
  }
  let top_level = ctx.for_depth == 0
  if top_level {
    ctx.loop_iters = 0
  }
  if values.length() > 10000 - ctx.loop_iters {
    return Err(for_budget_diag(ctx, fs.span))
  }
  let old_var = ctx.env.get(fs.variable)
  ctx.loop_vars.push(fs.variable)
  ctx.for_depth += 1
  let mut failed : Diagnostic? = None
  let mut last : Value = VMissing
  for v in values {
    if ctx.loop_iters >= 10000 {
      failed = Some(for_budget_diag(ctx, fs.span))
      break
    }
    ctx.loop_iters += 1
    ctx.env[fs.variable] = v
    ctx.serial += 1
    let created : Array[String] = []
    let mut body_res : Result[Value, Diagnostic] = Ok(VMissing)
    for st in fs.body {
      match exec_for_body_stmt(ctx, st, created) {
        Err(d) => {
          body_res = Err(d)
          break
        }
        Ok(x) => body_res = Ok(x)
      }
    }
    for k in created {
      let _ = ctx.env.remove(k)
    }
    match body_res {
      Err(d) => {
        failed = Some(d)
        break
      }
      Ok(x) => last = x
    }
  }
  match old_var {
    Some(v) => ctx.env[fs.variable] = v
    None => {
      let _ = ctx.env.remove(fs.variable)
    }
  }
  let _ = ctx.loop_vars.pop()
  ctx.for_depth -= 1
  match failed {
    Some(d) => Err(d)
    None => Ok(last)
  }
}
