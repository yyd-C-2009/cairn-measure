// A 负责:语法分析。优先级从紧到松:
// 调用与测量字面量 > 幂(右结合)> 前缀正负 > 乘除 > 加减 > 范围 > 等式(==)
// > 赋值 > 定义。== 仅允许出现在 solve 的第一实参。测量字面量:数值后
// 空格 + 已知单位才触发(调用 B 的 is_known_unit),复合单位内部无空格。

///|
priv struct PSt {
  toks : Array[Token]
  mut pos : Int32
  cell : String
  mut measure_node : Int32 // 测量字面量节点序号(测量源标识用,重放稳定)
  mut limit : Int32 // 可读 token 上界(不含);绝对值子表达式回溯时临时收窄
  mut abs_budget : Int32 // 绝对值配对尝试预算,防止复杂输入指数回溯
}

///|
fn p_tok_at(p : PSt, i : Int32) -> Token {
  if i >= p.limit {
    let base_idx = if p.limit < p.toks.length() {
      p.limit
    } else {
      p.toks.length() - 1
    }
    let base = p.toks[base_idx]
    {
      tok: TEof,
      line: base.line,
      col_start: base.col_start,
      col_end: base.col_start,
      gap: false,
    }
  } else {
    p.toks[i]
  }
}

///|
fn p_peek(p : PSt) -> Token {
  p_tok_at(p, p.pos)
}

///|
fn p_peek2(p : PSt) -> Token {
  p_tok_at(p, p.pos + 1)
}

///|
fn p_next(p : PSt) -> Token {
  let t = p_peek(p)
  if p.pos + 1 < p.toks.length() && p.pos < p.limit {
    p.pos += 1
  }
  t
}

///|
fn p_diag(
  p : PSt,
  code : String,
  line : Int32,
  c1 : Int32,
  c2 : Int32,
  message : String,
  hint : String,
) -> Diagnostic {
  { code, cell: p.cell, line, col_start: c1, col_end: c2, message, hint, }
}

///|
fn p_diag_tok(
  p : PSt,
  code : String,
  t : Token,
  message : String,
  hint : String,
) -> Diagnostic {
  p_diag(p, code, t.line, t.col_start, t.col_end, message, hint)
}

///|
fn span_from_tok(t : Token) -> Span {
  { line: t.line, col_start: t.col_start, col_end: t.col_end }
}

///|
/// 覆盖两个节点的位置;跨行时退化为左节点所在行。
fn span_cover(a : Span, b : Span) -> Span {
  if a.line == b.line {
    {
      line: a.line,
      col_start: a.col_start,
      col_end: if b.col_end > a.col_end { b.col_end } else { a.col_end },
    }
  } else {
    a
  }
}

///|
fn span_cover_tok(a : Span, t : Token) -> Span {
  span_cover(a, span_from_tok(t))
}

///|
/// ASCII 大小写不敏感相等(内置名匹配)。
fn ascii_eq_ci(a : String, b : String) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i in 0..<a.length() {
    let x = a[i].to_int()
    let y = b[i].to_int()
    let xl = if x >= 0x41 && x <= 0x5A { x + 32 } else { x }
    let yl = if y >= 0x41 && y <= 0x5A { y + 32 } else { y }
    if xl != yl {
      return false
    }
  }
  true
}

///|
/// 契约保留的内置名(忽略 ASCII 大小写)。
fn is_builtin_func_name(s : String) -> Bool {
  ascii_eq_ci(s, "pi") ||
  ascii_eq_ci(s, "e") ||
  ascii_eq_ci(s, "solve") ||
  ascii_eq_ci(s, "nsolve") ||
  ascii_eq_ci(s, "each") ||
  ascii_eq_ci(s, "scatter") ||
  ascii_eq_ci(s, "table") ||
  ascii_eq_ci(s, "sqrt") ||
  ascii_eq_ci(s, "sin") ||
  ascii_eq_ci(s, "cos") ||
  ascii_eq_ci(s, "tan") ||
  ascii_eq_ci(s, "asin") ||
  ascii_eq_ci(s, "acos") ||
  ascii_eq_ci(s, "atan") ||
  ascii_eq_ci(s, "ln") ||
  ascii_eq_ci(s, "exp") ||
  ascii_eq_ci(s, "abs") ||
  ascii_eq_ci(s, "min") ||
  ascii_eq_ci(s, "max")
}

///|
/// 保留名分类(R2 §2/§1):内置名(pi/solve/each/sqrt/sin/cos 与新增
/// tan/asin/acos/atan/ln/exp/abs/min/max/nsolve/scatter/table/e)、
/// 布尔常量 true/false 与关键字 in/xor/and/or/not 均保留不可定义
/// (ASCII 大小写不敏感)。单位名(m cm mm kg g s ms)不是保留名;index/origin
/// 也不保留。单位只在「数值后空格」或 `@` 后按单位解析。
fn reserved_kind(s : String) -> String? {
  if ascii_eq_ci(s, "true") || ascii_eq_ci(s, "false") {
    Some("常量")
  } else if ascii_eq_ci(s, "in") ||
    ascii_eq_ci(s, "and") ||
    ascii_eq_ci(s, "or") ||
    ascii_eq_ci(s, "xor") ||
    ascii_eq_ci(s, "not") {
    Some("关键字")
  } else if is_builtin_func_name(s) {
    Some("内置")
  } else {
    None
  }
}

///|
fn is_logic_keyword(s : String) -> Bool {
  ascii_eq_ci(s, "in") ||
  ascii_eq_ci(s, "and") ||
  ascii_eq_ci(s, "or") ||
  ascii_eq_ci(s, "xor") ||
  ascii_eq_ci(s, "not")
}

///|
fn is_bool_literal(s : String) -> Bool {
  ascii_eq_ci(s, "true") || ascii_eq_ci(s, "false")
}

///|
fn p_is_kw(t : Token, kw : String) -> Bool {
  match t.tok {
    TIdent(name, false) => ascii_eq_ci(name, kw)
    _ => false
  }
}

///|
/// 定义/参数等位置禁止使用保留名;返回错误诊断。
fn reserved_def_error(p : PSt, t : Token, name : String) -> Diagnostic? {
  match reserved_kind(name) {
    Some(kind) =>
      Some(
        p_diag_tok(
          p,
          "syntax",
          t,
          "\{name} 是保留的\{kind}名,请换一个名称",
          "",
        ),
      )
    None => None
  }
}

///|
/// 解析一个单元格(一个语句)。空/纯注释返回 None。
fn parse_cell_source(cell : String, src : String) -> Result[Stmt?, Diagnostic] {
  // table[...] 需要保留换行与源文位置,在词法分析前按原始字符串扫描。
  match parse_table_stmt_raw(cell, src) {
    Some(Err(d)) => return Err(d)
    Some(Ok(s)) => return Ok(Some(s))
    None => ()
  }
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = {
        toks,
        pos: 0,
        cell,
        measure_node: 0,
        limit: toks.length(),
        abs_budget: 2048,
      }
      if p_peek(p).tok is TEof {
        return Ok(None)
      }
      match parse_stmt(p) {
        Err(d) => Err(d)
        Ok(s) => {
          let t = p_peek(p)
          if t.tok is TEof {
            Ok(Some(s))
          } else {
            Err(
              p_diag_tok(
                p, "syntax", t, "这里有多余的内容(一个单元格只能包含一个语句)",
                "",
              ),
            )
          }
        }
      }
    }
  }
}

///|
/// 仅解析表达式(测试与内部复用)。
fn parse_expr_source(cell : String, src : String) -> Result[Expr, Diagnostic] {
  match parse_table_expr_raw(cell, src) {
    Some(r) => return r
    None => ()
  }
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = {
        toks,
        pos: 0,
        cell,
        measure_node: 0,
        limit: toks.length(),
        abs_budget: 2048,
      }
      match parse_expr(p, false) {
        Err(d) => Err(d)
        Ok(e) => {
          let t = p_peek(p)
          if t.tok is TEof {
            Ok(e)
          } else {
            Err(
              p_diag_tok(p, "syntax", t, "表达式后有多余的内容", ""),
            )
          }
        }
      }
    }
  }
}

///|
fn parse_stmt(p : PSt) -> Result[Stmt, Diagnostic] {
  let t = p_peek(p)
  match t.tok {
    TIdent(name, marker) => {
      let t2 = p_peek2(p)
      if !marker &&
        ascii_eq_ci(name, "var") &&
        (t2.tok is TIdent(_, _)) {
        // 预声明:var x / var d @m / var t @s
        return parse_decl(p)
      }
      match t2.tok {
        TEq => {
          // 赋值
          if marker {
            return Err(
              p_diag_tok(
                p,
                "syntax",
                t,
                "赋值目标不能带形参标记,试试 \{name}",
                "",
              ),
            )
          }
          match reserved_def_error(p, t, name) {
            Some(d) => return Err(d)
            None => ()
          }
          let _ = p_next(p)
          let _ = p_next(p)
          match parse_expr(p, false) {
            Err(d) => Err(d)
            Ok(e) =>
              Ok(
                SAssign(name, e, {
                  line: t.line,
                  col_start: t.col_start,
                  col_end: t.col_end,
                }),
              )
          }
        }
        TColonEq =>
          Err(
            p_diag_tok(
              p, "syntax", t2, "定义需要参数表:试试 f[x_] := …", "",
            ),
          )
        TLBrk => if stmt_is_def(p) { parse_def(p) } else { parse_expr_stmt(p) }
        _ => parse_expr_stmt(p)
      }
    }
    _ => parse_expr_stmt(p)
  }
}

///|
/// 预声明:`var x`、`var d @m`。声明名同样受保留名限制。
fn parse_decl(p : PSt) -> Result[Stmt, Diagnostic] {
  let vt = p_next(p) // var
  let nt = p_next(p)
  let name = match nt.tok {
    TIdent(n, marker) => {
      if marker {
        return Err(
          p_diag_tok(
            p, "syntax", nt, "声明名不能带形参标记,试试 \{n}", "",
          ),
        )
      }
      match reserved_def_error(p, nt, n) {
        Some(d) => return Err(d)
        None => ()
      }
      n
    }
    _ => return Err(p_diag_tok(p, "syntax", nt, "var 后需要一个变量名", ""))
  }
  let mut units : Array[UnitAtom]? = None
  let at = p_peek(p)
  if at.tok is TAt {
    let _ = p_next(p)
    let ut = p_peek(p)
    let uname = match ut.tok {
      TIdent(un, um) => {
        if um {
          return Err(
            p_diag_tok(p, "syntax", ut, "单位名不能带形参标记", ""),
          )
        }
        if !is_known_unit(un) {
          return Err(unknown_unit_diag(p, ut, un))
        }
        un
      }
      _ =>
        return Err(
          p_diag_tok(
            p, "syntax", ut, "@ 后需要单位名,如 var d @m", "",
          ),
        )
    }
    match parse_unit_tail(p, uname, ut) {
      Err(d) => return Err(d)
      Ok(atoms) => units = Some(atoms)
    }
  }
  let end_span = {
    let last = if p.pos > 0 { p.toks[p.pos - 1] } else { nt }
    last
  }
  Ok(
    SDecl(name, units, {
      line: vt.line,
      col_start: vt.col_start,
      col_end: end_span.col_end,
    }),
  )
}

///|
/// 前看:从当前位置的 [ 起找到配对的 ],其后是否紧跟 :=。
fn stmt_is_def(p : PSt) -> Bool {
  let n = p.toks.length()
  let mut i = p.pos + 1 // 指向 [
  let mut depth = 0
  while i < n {
    let t = p.toks[i]
    let open = t.tok is TLBrk
    let close = t.tok is TRBrk
    if open {
      depth += 1
    } else if close {
      depth -= 1
      if depth == 0 {
        if i + 1 < n {
          return p.toks[i + 1].tok is TColonEq
        }
        return false
      }
    } else if t.tok is TEof {
      return false
    }
    i += 1
  }
  false
}

///|
fn parse_expr_stmt(p : PSt) -> Result[Stmt, Diagnostic] {
  match parse_expr(p, false) {
    Err(d) => Err(d)
    Ok(e) => Ok(SExpr(e))
  }
}

///|
fn parse_def(p : PSt) -> Result[Stmt, Diagnostic] {
  let nt = p_next(p) // 名称
  let name = match nt.tok {
    TIdent(n, marker) => {
      if marker {
        return Err(
          p_diag_tok(p, "syntax", nt, "公式名不能带形参标记", ""),
        )
      }
      match reserved_def_error(p, nt, n) {
        Some(d) => return Err(d)
        None => ()
      }
      n
    }
    _ =>
      return Err(p_diag_tok(p, "syntax", nt, "这里需要一个公式名", ""))
  }
  let lb = p_next(p) // [
  if !(lb.tok is TLBrk) {
    return Err(p_diag_tok(p, "syntax", lb, "定义缺少参数表 [", ""))
  }
  let params : Array[String] = []
  while true {
    let t = p_peek(p)
    match t.tok {
      TIdent(pn, pmarker) => {
        match reserved_def_error(p, t, pn) {
          Some(d) => return Err(d)
          None => ()
        }
        if params.contains(pn) {
          return Err(p_diag_tok(p, "params", t, "形参重名:\{pn}", ""))
        }
        let _ = pmarker
        let _ = p_next(p)
        params.push(pn)
      }
      TRBrk =>
        return Err(p_diag_tok(p, "syntax", t, "参数表中缺少参数", ""))
      TEof => return Err(p_diag_tok(p, "syntax", t, "定义缺少 ]", ""))
      _ =>
        return Err(
          p_diag_tok(
            p, "params", t, "公式的参数必须是变量名,试试 f[x, y]", "",
          ),
        )
    }
    let t2 = p_peek(p)
    if t2.tok is TComma {
      let _ = p_next(p)
      continue
    }
    if t2.tok is TRBrk {
      let _ = p_next(p)
      break
    }
    return Err(
      p_diag_tok(
        p, "syntax", t2, "实参之间用 , 分隔,参数表用 ] 结束", "",
      ),
    )
  }
  let ce = p_next(p)
  if !(ce.tok is TColonEq) {
    return Err(p_diag_tok(p, "syntax", ce, "定义缺少 :=", ""))
  }
  // 体:赋值或表达式
  let bt = p_peek(p)
  let bt2 = p_peek2(p)
  if bt.tok is TIdent(bn, false) &&
    ascii_eq_ci(bn, "var") &&
    (bt2.tok is TIdent(_, _)) {
    return Err(
      p_diag_tok(p, "syntax", bt, "var 预声明只能出现在顶层,不能在公式体内使用", ""),
    )
  }
  let body : Stmt = if bt.tok is TIdent(_, _) && bt2.tok is TEq {
    let name_tok = p_next(p)
    let lhs = match name_tok.tok {
      TIdent(n, marker) => {
        if marker {
          return Err(
            p_diag_tok(
              p,
              "syntax",
              name_tok,
              "赋值目标不能带形参标记,试试 \{n}",
              "",
            ),
          )
        }
        match reserved_def_error(p, name_tok, n) {
          Some(d) => return Err(d)
          None => ()
        }
        n
      }
      _ =>
        return Err(
          p_diag_tok(p, "syntax", name_tok, "这里需要一个变量名", ""),
        )
    }
    let _ = p_next(p) // =
    match parse_expr(p, false) {
      Err(d) => return Err(d)
      Ok(e) =>
        SAssign(lhs, e, {
          line: name_tok.line,
          col_start: name_tok.col_start,
          col_end: name_tok.col_end,
        })
    }
  } else if bt.tok is TIdent(_, _) && bt2.tok is TColonEq {
    return Err(p_diag_tok(p, "syntax", bt, "定义只能出现在顶层", ""))
  } else if bt.tok is TIdent(_, _) && bt2.tok is TLBrk && stmt_is_def(p) {
    return Err(p_diag_tok(p, "syntax", bt, "定义只能出现在顶层", ""))
  } else {
    match parse_expr(p, false) {
      Err(d) => return Err(d)
      Ok(e) => SExpr(e)
    }
  }
  Ok(
    SDef(name, params, body, {
      line: nt.line,
      col_start: nt.col_start,
      col_end: nt.col_end,
    }),
  )
}

///|
/// 表达式入口(箭头层,最低优先级)。
/// allow_eq 仅在 solve 第一实参为 true:此时单个 `==` 生成旧 EEq 方程,
/// 其余 `==` 作为条件相等进入 ECompare。
fn parse_expr(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  parse_arrow(p, allow_eq)
}

///|
/// 箭头层:条件 `x -> 0 < x <= 3`、解构 `{u,v} -> ...`。
/// 低优先级解析为 EBinop("->", lhs, cond, span),不新增 AST 变体。
fn parse_arrow(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_or(p, allow_eq) {
    Err(d) => Err(d)
    Ok(l) => {
      let t = p_peek(p)
      if t.tok is TArrow {
        let _ = p_next(p)
        match parse_arrow(p, false) {
          Err(d) => Err(d)
          Ok(r) =>
            Ok(
              EBinop("->", l, r, span_cover(span_of(l), span_of(r))),
            )
        }
      } else {
        Ok(l)
      }
    }
  }
}

///|
fn parse_or(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_xor(p, allow_eq) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        if !(t.tok is TOrOr || p_is_kw(t, "or")) {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_xor(p, allow_eq) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("||", l, r, span_from_tok(t))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_xor(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_and(p, allow_eq) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        if !p_is_kw(t, "xor") {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_and(p, allow_eq) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("xor", l, r, span_from_tok(t))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_and(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_not(p, allow_eq) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        if !(t.tok is TAndAnd || p_is_kw(t, "and")) {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_not(p, allow_eq) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("&&", l, r, span_from_tok(t))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_not(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  let t = p_peek(p)
  if t.tok is TBang || p_is_kw(t, "not") {
    let _ = p_next(p)
    match parse_not(p, allow_eq) {
      Err(d) => Err(d)
      Ok(x) => Ok(ENot(x, span_cover(span_from_tok(t), span_of(x))))
    }
  } else {
    parse_cmp(p, allow_eq)
  }
}

///|
fn cmp_op_of(t : Token) -> String? {
  match t.tok {
    TLt => Some("<")
    TGt => Some(">")
    TLe => Some("<=")
    TGe => Some(">=")
    TEqEq => Some("==")
    TNe => Some("!=")
    _ => None
  }
}

///|
fn cmp_dir(op : String) -> Int32 {
  if op == "<" || op == "<=" {
    1
  } else if op == ">" || op == ">=" {
    -1
  } else {
    0
  }
}

///|
/// 比较层:`in` 迭代器与比较链。允许全升/全降/穿插 == 的同向链;
/// 拒绝转向与链中的 !=;中间项只生成一次,求值时也只求一次。
fn parse_cmp(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_range(p) {
    Err(d) => Err(d)
    Ok(lhs) => {
      let t0 = p_peek(p)
      if p_is_kw(t0, "in") {
        let _ = p_next(p)
        match parse_range(p) {
          Err(d) => Err(d)
          Ok(coll) => {
            let bare = strip_group(lhs)
            match bare {
              EVar(name, _) =>
                Ok(
                  EIter(
                    name,
                    coll,
                    span_cover(span_of(lhs), span_of(coll)),
                  ),
                )
              _ =>
                Err(
                  p_diag_tok(
                    p,
                    "syntax",
                    t0,
                    "in 左侧需要迭代变量名,如 v in a 或 n in 1..4",
                    "",
                  ),
                )
            }
          }
        }
      } else {
        let operands : Array[Expr] = [lhs]
        let ops : Array[String] = []
        let optoks : Array[Token] = []
        let mut done = false
        while !done {
          let t = p_peek(p)
          match cmp_op_of(t) {
            None => done = true
            Some(op) => {
              let _ = p_next(p)
              match parse_range(p) {
                Err(d) => return Err(d)
                Ok(r) => {
                  ops.push(op)
                  optoks.push(t)
                  operands.push(r)
                }
              }
            }
          }
        }
        if ops.length() == 0 {
          return Ok(lhs)
        }
        // != 仅允许独立二元比较
        for i in 0..<ops.length() {
          if ops[i] == "!=" && ops.length() > 1 {
            let near = if i > 0 { ops[i - 1] } else { ops[i + 1] }
            let hint = if i + 1 < ops.length() {
              "拆成两个条件并用 && 连接,例如 x != 3 && x < 5"
            } else {
              "拆成两个条件并用 && 连接,例如 x < 5 && x != 3"
            }
            return Err(
              p_diag_tok(
                p,
                "syntax",
                optoks[i],
                "!= 只能作为独立的二元比较,不能与 \{near} 组成比较链",
                hint,
              ),
            )
          }
        }
        // 方向一致:== 不重置方向;发生转向时定位到转向处的运算符。
        let mut dir : Int32 = 0
        let mut dir_op = ""
        for i in 0..<ops.length() {
          let d = cmp_dir(ops[i])
          if d != 0 {
            if dir == 0 {
              dir = d
              dir_op = ops[i]
            } else if dir != d {
              let lhs_src = expr_to_src(operands[0])
              let hint = "在转向处拆成两个条件,用 && 连接,例如 \{lhs_src} \{dir_op} x && x \{ops[i]} …"
              return Err(
                p_diag_tok(
                  p,
                  "syntax",
                  optoks[i],
                  "比较链方向不一致:不能从 \{dir_op} 转向 \{ops[i]}",
                  hint,
                ),
              )
            }
          }
        }
        if allow_eq && ops.length() == 1 && ops[0] == "==" {
          return Ok(EEq(operands[0], operands[1], span_from_tok(optoks[0])))
        }
        let last = operands[operands.length() - 1]
        Ok(
          ECompare(
            operands,
            ops,
            span_cover(span_of(lhs), span_of(last)),
          ),
        )
      }
    }
  }
}

///|
fn parse_range(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_add(p) {
    Err(d) => Err(d)
    Ok(l) => {
      let t = p_peek(p)
      if !(t.tok is TDotDot) {
        return Ok(l)
      }
      let _ = p_next(p)
      match parse_add(p) {
        Err(d) => Err(d)
        Ok(r) => {
          let t2 = p_peek(p)
          if t2.tok is TDotDot {
            let _ = p_next(p)
            match parse_add(p) {
              Err(d) => Err(d)
              Ok(s) =>
                Ok(
                  ERange(l, r, Some(s), {
                    line: t.line,
                    col_start: t.col_start,
                    col_end: t.col_end,
                  }),
                )
            }
          } else {
            Ok(
              ERange(l, r, None, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
          }
        }
      }
    }
  }
}

///|
fn parse_add(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_mul(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        let op = if t.tok is TPlus {
          "+"
        } else if t.tok is TMinus {
          "-"
        } else {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_mul(p) {
          Err(d) => return Err(d)
          Ok(r) =>
            l = EBinop(op, l, r, {
              line: t.line,
              col_start: t.col_start,
              col_end: t.col_end,
            })
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_mul(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_unary(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        if t.tok is TStar || t.tok is TSlash {
          let op = if t.tok is TStar { "*" } else { "/" }
          let _ = p_next(p)
          match parse_unary(p) {
            Err(d) => return Err(d)
            Ok(r) =>
              l = EBinop(op, l, r, span_from_tok(t))
          }
          continue
        }
        // 隐式乘法:与显式 * / 同级、左结合。
        // 右端因子可以是标识符/调用、括号、花括号、显式绝对值开符或数值
        // (但相邻两个裸数值字面量不拼接,报缺运算符)。
        let rhs_is_number = t.tok is TInt || t.tok is TReal
        let l_is_number = l is ELitInt(_, _, _) || l is ELitReal(_, _, _)
        if rhs_is_number && l_is_number {
          let msg = "缺运算符:相邻数值字面量不能拼接;一个语句只能包含一个表达式,试试 2 * 3 或分行"
          return Err(p_diag_tok(p, "syntax", t, msg, ""))
        }
        let starts = rhs_is_number ||
          t.tok is TLPar ||
          t.tok is TLBrace ||
          t.tok is TLAbs ||
          (match t.tok {
            TIdent(name, _) => !is_logic_keyword(name)
            _ => false
          })
        if !starts {
          return Ok(l)
        }
        match parse_unary(p) {
          Err(d) => return Err(d)
          Ok(r) =>
            l = EBinop("*", l, r, span_cover(span_of(l), span_of(r)))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_unary(p : PSt) -> Result[Expr, Diagnostic] {
  let t = p_peek(p)
  if t.tok is TMinus {
    let _ = p_next(p)
    match parse_unary(p) {
      Err(d) => Err(d)
      Ok(e) =>
        Ok(
          ENeg(e, { line: t.line, col_start: t.col_start, col_end: t.col_end, }),
        )
    }
  } else if t.tok is TPlus {
    // 前缀正号不产生节点
    let _ = p_next(p)
    parse_unary(p)
  } else {
    parse_pow(p)
  }
}

///|
fn parse_pow(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_postfix(p) {
    Err(d) => Err(d)
    Ok(base) => {
      let t = p_peek(p)
      if t.tok is TCaret {
        let _ = p_next(p)
        // 幂右结合:指数走前缀层
        match parse_unary(p) {
          Err(d) => Err(d)
          Ok(exp) =>
            Ok(
              EBinop("^", base, exp, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
        }
      } else {
        Ok(base)
      }
    }
  }
}

///|
fn parse_postfix(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_primary(p) {
    Err(d) => Err(d)
    Ok(e) => {
      let mut cur = e
      while true {
        let t = p_peek(p)
        if t.tok is TLBrk {
          let _ = p_next(p)
          match parse_bracket_args(p, t, false) {
            Err(d) => return Err(d)
            Ok((args, close)) =>
              cur = EIndex(
                cur,
                args,
                span_cover(span_of(cur), span_from_tok(close)),
              )
          }
          continue
        }
        if t.tok is TDot {
          let _ = p_next(p)
          let pt = p_next(p)
          let prop = match pt.tok {
            TIdent(pn, pm) => {
              if pm {
                return Err(
                  p_diag_tok(p, "syntax", pt, "属性名不能带形参标记", ""),
                )
              }
              if pn != "len" && pn != "shape" && pn != "clear" {
                return Err(
                  p_diag_tok(
                    p,
                    "syntax",
                    pt,
                    "未知的属性 .\{pn};支持 .len、.shape、.clear",
                    "",
                  ),
                )
              }
              pn
            }
            _ =>
              return Err(
                p_diag_tok(
                  p, "syntax", pt, "属性需要 .len、.shape 或 .clear", "",
                ),
              )
          }
          cur = EProperty(cur, prop, span_cover(span_of(cur), span_from_tok(pt)))
          continue
        }
        return Ok(cur)
      }
      Ok(cur)
    }
  }
}

///|
/// `[` 已消费,解析逗号分隔的实参直到 `]`。返回实参与右括号 token。
fn parse_bracket_args(
  p : PSt,
  open_tok : Token,
  is_call : Bool,
) -> Result[(Array[Expr], Token), Diagnostic] {
  let args : Array[Expr] = []
  if p_peek(p).tok is TRBrk {
    let rb = p_next(p)
    let msg = if is_call { "调用至少需要一个实参" } else { "索引至少需要一个下标" }
    return Err(
      p_diag(
        p,
        "params",
        open_tok.line,
        open_tok.col_start,
        rb.col_end,
        msg,
        "",
      ),
    )
  }
  while true {
    let t0 = p_peek(p)
    if t0.tok is TComma {
      return Err(
        p_diag_tok(p, "syntax", t0, "实参之间不能有空项或多余额外逗号", ""),
      )
    }
    match parse_expr(p, false) {
      Err(d) => return Err(d)
      Ok(e) => args.push(e)
    }
    let t = p_peek(p)
    if t.tok is TComma {
      let _ = p_next(p)
      let tn = p_peek(p)
      if tn.tok is TRBrk {
        return Err(
          p_diag_tok(p, "syntax", tn, "实参末尾不能有多余的逗号", ""),
        )
      }
      continue
    }
    if t.tok is TRBrk {
      let _ = p_next(p)
      return Ok((args, t))
    }
    if t.tok is TEof {
      return Err(p_diag_tok(p, "syntax", t, "调用或索引缺少 ]", ""))
    }
    return Err(
      p_diag_tok(
        p, "syntax", t, "这里应该用 , 分隔实参或用 ] 结束", "",
      ),
    )
  }
  Ok((args, open_tok))
}

///|
fn parse_array_literal(
  p : PSt,
  open_tok : Token,
) -> Result[Expr, Diagnostic] {
  let items : Array[Expr] = []
  while true {
    let t = p_peek(p)
    match t.tok {
      TRBrace =>
        if items.length() == 0 {
          return Err(
            p_diag_tok(
              p,
              "syntax",
              t,
              "空数组 {} 没有元素;数列/数组至少写一个元素",
              "试试 {1, 2} 或 {1 m, 20 cm}",
            ),
          )
        } else {
          let _ = p_next(p)
          return Ok(
            EArray(items, span_cover(span_from_tok(open_tok), span_from_tok(t))),
          )
        }
      TComma =>
        return Err(
          p_diag_tok(
            p, "syntax", t, "数组元素之间不能有空项(开头或连续逗号)", "",
          ),
        )
      TEof =>
        return Err(
          p_diag_tok(p, "syntax", t, "数组缺少右花括号 }", ""),
        )
      _ => ()
    }
    match parse_expr(p, false) {
      Err(d) => return Err(d)
      Ok(e) => items.push(e)
    }
    let t2 = p_peek(p)
    if t2.tok is TComma {
      let c = p_next(p)
      let tn = p_peek(p)
      if tn.tok is TRBrace {
        return Err(
          p_diag_tok(
            p,
            "syntax",
            c,
            "数组末尾不能有多余的逗号",
            "删掉 } 前的逗号",
          ),
        )
      }
      if tn.tok is TEof {
        return Err(p_diag_tok(p, "syntax", tn, "数组缺少右花括号 }", ""))
      }
      continue
    }
    if t2.tok is TRBrace {
      let _ = p_next(p)
      return Ok(
        EArray(items, span_cover(span_from_tok(open_tok), span_from_tok(t2))),
      )
    }
    if t2.tok is TEof {
      return Err(p_diag_tok(p, "syntax", t2, "数组缺少右花括号 }", ""))
    }
    return Err(
      p_diag_tok(
        p, "syntax", t2, "数组元素之间用 , 分隔,用 } 结束", "",
      ),
    )
  }
  Ok(EArray(items, span_from_tok(open_tok)))
}

///|
/// 找到显式 l|| 对应的 r||(同层;嵌套 l||/r|| 计数),找不到返回 -1。
fn find_explicit_abs_close(
  p : PSt,
  open_idx : Int32,
  limit : Int32,
) -> Int32 {
  let mut depth = 0
  let mut nest = 0
  let mut j = open_idx + 1
  while j < limit {
    match p.toks[j].tok {
      TLPar | TLBrk | TLBrace => depth += 1
      TRPar | TRBrk | TRBrace =>
        if depth == 0 {
          return -1
        } else {
          depth -= 1
        }
      TLAbs => if depth == 0 { nest += 1 }
      TRAbs =>
        if depth == 0 {
          if nest == 0 {
            return j
          } else {
            nest -= 1
          }
        }
      TComma | TArrow => if depth == 0 { return -1 }
      TEof => return -1
      _ => ()
    }
    j += 1
  }
  -1
}

///|
/// 收集同层 `||` 候选闭符位置(不跨括号层、逗号、箭头或右括号边界)。
fn abs_close_candidates(
  p : PSt,
  from : Int32,
  limit : Int32,
) -> Array[Int32] {
  let out : Array[Int32] = []
  let mut depth = 0
  let mut j = from
  while j < limit {
    match p.toks[j].tok {
      TLPar | TLBrk | TLBrace => depth += 1
      TRPar | TRBrk | TRBrace =>
        if depth == 0 {
          break
        } else {
          depth -= 1
        }
      TOrOr => if depth == 0 { out.push(j) }
      TComma | TArrow => if depth == 0 { break }
      TEof => break
      _ => ()
    }
    j += 1
  }
  out
}

///|
fn abs_continuation_ok(t : Token) -> Bool {
  match t.tok {
    TEof
    | TRPar
    | TRBrk
    | TRBrace
    | TComma
    | TArrow
    | TPlus
    | TMinus
    | TStar
    | TSlash
    | TCaret
    | TLt
    | TGt
    | TLe
    | TGe
    | TEqEq
    | TNe
    | TOrOr
    | TAndAnd
    | TLAbs
    | TRAbs
    | TDot
    | TLPar
    | TLBrace
    | TLBrk
    | TInt(_, _)
    | TReal(_, _) => true
    TIdent(name, _) => !ascii_eq_ci(name, "in")
    _ => false
  }
}

///|
fn abs_hint() -> String {
  "显式写法为 l|| … r||;逻辑或写作 or;也可加括号或空格区分"
}

///|
/// `||...||` 条件开绝对值:已完成操作数且无待闭绝对值时由 parse_or 当逻辑或;
/// 操作数位置由 parse_primary 走到这里。按最长合法配对尝试,内部限数值表达式,
/// 不跨参数边界;带尝试预算,避免指数回溯。
fn parse_abs_implicit(
  p : PSt,
  open_tok : Token,
) -> Result[Expr, Diagnostic] {
  let outer_limit = p.limit
  let cands = abs_close_candidates(p, p.pos, outer_limit)
  if cands.length() == 0 {
    return Err(
      p_diag_tok(
        p,
        "syntax",
        open_tok,
        "绝对值 || 未闭合,或配对存在歧义",
        abs_hint(),
      ),
    )
  }
  let mut chosen_idx = -1
  let mut chosen_expr : Expr? = None
  let mut i = cands.length() - 1
  while i >= 0 {
    if p.abs_budget <= 0 {
      break
    }
    p.abs_budget -= 1
    let j = cands[i]
    let saved_pos = p.pos
    let saved_mn = p.measure_node
    p.limit = j
    let r = parse_range(p)
    let inner_ok = r is Ok && p.pos == j
    p.limit = outer_limit
    if inner_ok {
      let next_tok = if j + 1 < p.toks.length() {
        p.toks[j + 1]
      } else {
        p.toks[p.toks.length() - 1]
      }
      if abs_continuation_ok(next_tok) {
        chosen_idx = j
        match r {
          Ok(e) => chosen_expr = Some(e)
          Err(_) => ()
        }
        break
      }
    }
    p.measure_node = saved_mn
    p.pos = saved_pos
    i -= 1
  }
  p.limit = outer_limit
  match chosen_expr {
    Some(inner) => {
      let closing = p.toks[chosen_idx]
      p.pos = chosen_idx + 1
      Ok(
        ECall(
          "abs",
          [inner],
          span_cover(span_from_tok(open_tok), span_from_tok(closing)),
        ),
      )
    }
    None =>
      Err(
        p_diag_tok(
          p,
          "syntax",
          open_tok,
          "绝对值 || 的配对有歧义或未闭合",
          abs_hint(),
        ),
      )
  }
}

///|
/// 显式 `l|| … r||`:只与 r|| 配对;内部限数值表达式。
fn parse_abs_explicit(
  p : PSt,
  open_tok : Token,
) -> Result[Expr, Diagnostic] {
  let open_idx = p.pos - 1
  let outer_limit = p.limit
  let close_idx = find_explicit_abs_close(p, open_idx, outer_limit)
  if close_idx < 0 {
    return Err(
      p_diag_tok(
        p,
        "syntax",
        open_tok,
        "显式绝对值 l|| 缺少对应的 r||",
        "写成 l|| 表达式 r||;逻辑或用 or",
      ),
    )
  }
  if close_idx == p.pos {
    let close_tok = p.toks[close_idx]
    return Err(
      p_diag(
        p,
        "syntax",
        open_tok.line,
        open_tok.col_start,
        close_tok.col_end,
        "l|| 与 r|| 之间需要数值表达式",
        "",
      ),
    )
  }
  p.limit = close_idx
  let r = parse_range(p)
  let consumed_all = p.pos == close_idx
  p.limit = outer_limit
  match r {
    Err(d) => Err(d)
    Ok(inner) =>
      if !consumed_all {
        let t = p_peek(p)
        Err(
          p_diag_tok(
            p,
            "syntax",
            t,
            "l|| … r|| 内只能是完整的数值表达式,这里有多余内容",
            "检查是否漏写运算符或用 r|| 结束绝对值",
          ),
        )
      } else {
        let closing = p.toks[close_idx]
        p.pos = close_idx + 1
        Ok(
          ECall(
            "abs",
            [inner],
            span_cover(span_from_tok(open_tok), span_from_tok(closing)),
          ),
        )
      }
  }
}

///|
fn parse_primary(p : PSt) -> Result[Expr, Diagnostic] {
  let t = p_next(p)
  match t.tok {
    TInt(v, txt) => after_number(p, t, v.to_double(), txt, true)
    TReal(v, txt) => after_number(p, t, v, txt, false)
    TLBrace => parse_array_literal(p, t)
    TOrOr => parse_abs_implicit(p, t)
    TLAbs => parse_abs_explicit(p, t)
    TMissing => Ok(EMissing(span_from_tok(t)))
    TRAbs =>
      Err(
        p_diag_tok(
          p,
          "syntax",
          t,
          "r|| 没有对应的 l|| 开符",
          "用 l|| 打开显式绝对值;或用 or 表示逻辑或",
        ),
      )
    TIdent(name, marker) => {
      if marker {
        return Err(
          p_diag_tok(
            p,
            "syntax",
            t,
            "形参标记 _ 只能用于参数声明,试试 \{name}",
            "",
          ),
        )
      }
      if is_bool_literal(name) {
        return Ok(EBool(ascii_eq_ci(name, "true"), span_from_tok(t)))
      }
      if is_logic_keyword(name) {
        return Err(
          p_diag_tok(
            p,
            "syntax",
            t,
            "\{name} 是逻辑关键字,这里需要一个表达式",
            "and/or/xor/not/in 不能作为变量名;逻辑运算请写在两个条件之间",
          ),
        )
      }
      let t2 = p_peek(p)
      if t2.tok is TLBrk {
        if ascii_eq_ci(name, "table") {
          return Err(
            p_diag_tok(
              p,
              "syntax",
              t,
              "table[...] 只能作为独立语句或赋值右侧的完整表达式",
              "首行写定义域(如 n in 1..12),后续每行一列;不能嵌在其它表达式中",
            ),
          )
        }
        parse_call(p, name, t)
      } else {
        Ok(
          EVar(name, {
            line: t.line,
            col_start: t.col_start,
            col_end: t.col_end,
          }),
        )
      }
    }
    TLPar =>
      match parse_expr(p, false) {
        Err(d) => Err(d)
        Ok(e) => {
          let c = p_peek(p)
          if !(c.tok is TRPar) {
            Err(p_diag_tok(p, "syntax", c, "缺少右括号 )", ""))
          } else {
            let _ = p_next(p)
            Ok(
              EGroup(e, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
          }
        }
      }
    TPm =>
      Err(
        p_diag_tok(
          p, "syntax", t, "± 需要跟在数值后面,如 2 ± 0.1 cm", "",
        ),
      )
    TEof => Err(p_diag_tok(p, "syntax", t, "这里需要一个表达式", ""))
    _ => Err(p_diag_tok(p, "syntax", t, "这里需要一个表达式", ""))
  }
}

///|
/// 数值之后:± 误差 / 单位 / 普通字面量。is_int 标记整数字面量。
fn after_number(
  p : PSt,
  t : Token,
  center : Double,
  center_text : String,
  is_int : Bool,
) -> Result[Expr, Diagnostic] {
  let nt = p_peek(p)
  match nt.tok {
    TPm => {
      let _ = p_next(p)
      let et = p_next(p)
      let sigma : Double = match et.tok {
        TInt(v, txt) => {
          let _ = txt
          v.to_double()
        }
        TReal(v, txt) => {
          let _ = txt
          v
        }
        TPlus => {
          // 允许显式正号
          let nt2 = p_next(p)
          match nt2.tok {
            TInt(v, _) => v.to_double()
            TReal(v, _) => v
            _ =>
              return Err(
                p_diag_tok(
                  p, "syntax", nt2, "± 后需要一个非负数值", "",
                ),
              )
          }
        }
        TMinus =>
          return Err(
            p_diag_tok(
              p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm",
            ),
          )
        _ =>
          return Err(
            p_diag_tok(p, "syntax", et, "± 后需要一个非负数值", ""),
          )
      }
      if sigma < 0.0 {
        return Err(
          p_diag_tok(
            p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm",
          ),
        )
      }
      // 单位可选
      let atoms : Array[UnitAtom] = match try_parse_unit(p) {
        Err(d) => return Err(d)
        Ok(Some(a)) => a
        Ok(None) => []
      }
      p.measure_node += 1
      Ok(
        EMeasure(
          center,
          Some(sigma),
          center_text,
          sigma_text_of(et),
          atoms,
          { line: t.line, col_start: t.col_start, col_end: t.col_end, },
          p.measure_node,
        ),
      )
    }
    TIdent(uname, umarker) => {
      // 数值后跟名称:仅「空格 + 注册表完整单位」才按单位解析。
      // 其它名称留给乘除层做隐式乘法(2 x = 2 * x;x 未定义时报未定义)。
      if umarker {
        return Err(
          p_diag_tok(p, "syntax", nt, "单位名或变量名不能带形参标记", ""),
        )
      }
      if !is_known_unit(uname) {
        return Ok(plain_number_expr(t, center, center_text, is_int))
      }
      if !nt.gap {
        // 兼容旧行为:2cm 仍提示需要空格;要变量乘写 2 * cm 或 2 cm(变量另用 *),
        // 明确单位写法为 2 @cm。
        return Err(
          p_diag_tok(
            p,
            "syntax",
            nt,
            "数值与单位之间需要空格,试试 2 cm 或 2 @\{uname};若要作变量相乘请写 2 * \{uname}",
            "",
          ),
        )
      }
      match parse_unit_tail(p, uname, nt) {
        Err(d) => Err(d)
        Ok(atoms) => {
          p.measure_node += 1
          Ok(
            EMeasure(
              center,
              None,
              center_text,
              "",
              atoms,
              { line: t.line, col_start: t.col_start, col_end: t.col_end, },
              p.measure_node,
            ),
          )
        }
      }
    }
    TAt => {
      // 显式单位:2 @m / 2 @m^2(2±0.1 @m 由 try_parse_unit 处理)
      let _ = p_next(p) // @
      let ut = p_peek(p)
      let uname = match ut.tok {
        TIdent(un, um) => {
          if um {
            return Err(
              p_diag_tok(p, "syntax", ut, "单位名不能带形参标记", ""),
            )
          }
          if !is_known_unit(un) {
            return Err(unknown_unit_diag(p, ut, un))
          }
          un
        }
        _ =>
          return Err(
            p_diag_tok(
              p, "syntax", ut, "@ 后需要单位名,如 2 @m", "",
            ),
          )
      }
      match parse_unit_tail(p, uname, ut) {
        Err(d) => Err(d)
        Ok(atoms) => {
          p.measure_node += 1
          Ok(
            EMeasure(
              center,
              None,
              center_text,
              "",
              atoms,
              { line: t.line, col_start: t.col_start, col_end: t.col_end, },
              p.measure_node,
            ),
          )
        }
      }
    }
    _ => Ok(plain_number_expr(t, center, center_text, is_int))
  }
}

///|
/// 普通整/实数字面量节点(整数路径保持 VInt)。
fn plain_number_expr(
  t : Token,
  center : Double,
  center_text : String,
  is_int : Bool,
) -> Expr {
  let sp = span_from_tok(t)
  if is_int {
    match parse_int_text(center_text) {
      Some(iv) => ELitInt(iv, center_text, sp)
      None => ELitReal(center, center_text, sp)
    }
  } else {
    ELitReal(center, center_text, sp)
  }
}

///|
fn sigma_text_of(t : Token) -> String {
  // 误差原文:数值 token 的原文
  match t.tok {
    TInt(_, txt) => txt
    TReal(_, txt) => txt
    _ => ""
  }
}

///|
fn parse_int_text(s : String) -> Int64? {
  // 词法层已保证纯数字且未溢出
  let mut v : Int64 = 0L
  for i in 0..<s.length() {
    let d = (s[i].to_int() - 0x30).to_int64()
    v = v * 10L + d
  }
  Some(v)
}

///|
fn unknown_unit_diag(p : PSt, t : Token, name : String) -> Diagnostic {
  let cands = nearest_units(name)
  let message = if cands.length() > 0 {
    "未知的单位 \{name},最近的候选:\{join_str(cands, "、")}"
  } else {
    "未知的单位 \{name}"
  }
  p_diag_tok(p, "undefined", t, message, "")
}

///|
fn join_str(arr : Array[String], sep : String) -> String {
  let b = StringBuilder()
  for i, s in arr {
    if i > 0 {
      b.write_string(sep)
    }
    b.write_string(s)
  }
  b.to_string()
}

///|
/// 若下一个 token 是"空格 + 已知单位"或"@ + 已知单位"则解析单位;
/// 否则不动并返回 None(留给隐式乘法/外层)。
fn try_parse_unit(p : PSt) -> Result[Array[UnitAtom]?, Diagnostic] {
  let t = p_peek(p)
  match t.tok {
    TAt => {
      let _ = p_next(p)
      let ut = p_peek(p)
      let uname = match ut.tok {
        TIdent(un, um) => {
          if um {
            return Err(
              p_diag_tok(p, "syntax", ut, "单位名不能带形参标记", ""),
            )
          }
          if !is_known_unit(un) {
            return Err(unknown_unit_diag(p, ut, un))
          }
          un
        }
        _ =>
          return Err(
            p_diag_tok(
              p, "syntax", ut, "@ 后需要单位名,如 2 @m", "",
            ),
          )
      }
      match parse_unit_tail(p, uname, ut) {
        Err(d) => Err(d)
        Ok(atoms) => Ok(Some(atoms))
      }
    }
    TIdent(uname, umarker) => {
      if umarker {
        return Err(
          p_diag_tok(p, "syntax", t, "单位名不能带形参标记", ""),
        )
      }
      if !is_known_unit(uname) {
        return Ok(None)
      }
      if !t.gap {
        return Err(
          p_diag_tok(
            p, "syntax", t, "数值与单位之间需要空格,试试 2 cm", "",
          ),
        )
      }
      match parse_unit_tail(p, uname, t) {
        Err(d) => Err(d)
        Ok(atoms) => Ok(Some(atoms))
      }
    }
    _ => Ok(None)
  }
}

///|
/// 解析单位组合:第一原子已确认为已知单位 uname;之后
/// (无空格的)*/ + 已知单位 继续;^ 幂无空格。重复原子合并,幂 0 丢弃。
fn parse_unit_tail(
  p : PSt,
  first_name : String,
  first_tok : Token,
) -> Result[Array[UnitAtom], Diagnostic] {
  let _ = first_tok
  let _ = p_next(p) // 第一原子名称
  match parse_unit_power_opt(p) {
    Err(d) => Err(d)
    Ok(pw) => {
      let atoms : Array[UnitAtom] = [UnitAtom::{ name: first_name, power: pw, }]
      let mut done = false
      while !done {
        let t = p_peek(p)
        let is_op = t.tok is TStar || t.tok is TSlash
        if !is_op || t.gap {
          done = true
        } else {
          let t2 = p_peek2(p)
          match t2.tok {
            TIdent(un, um) =>
              // 延迟校验:只有无空格的已知单位才继续单位组合;未知则交给算术层
              if um || t2.gap || !is_known_unit(un) {
                done = true
              } else {
                let neg = t.tok is TSlash
                let _ = p_next(p) // 运算符
                let _ = p_next(p) // 单位名
                match parse_unit_power_opt(p) {
                  Err(d) => return Err(d)
                  Ok(pw) => {
                    let signed = if neg { 0 - pw } else { pw }
                    atoms.push(UnitAtom::{ name: un, power: signed, })
                  }
                }
              }
            _ => done = true
          }
        }
      }
      Ok(merge_atoms(atoms))
    }
  }
}

///|
fn parse_unit_power_opt(p : PSt) -> Result[Int32, Diagnostic] {
  let t = p_peek(p)
  if !(t.tok is TCaret) {
    return Ok(1)
  }
  if t.gap {
    return Err(p_diag_tok(p, "syntax", t, "单位内部不能有空格", ""))
  }
  let _ = p_next(p) // ^
  let st = p_peek(p)
  let mut sign = 1
  if st.tok is TMinus || st.tok is TPlus {
    if st.gap {
      return Err(p_diag_tok(p, "syntax", st, "单位内部不能有空格", ""))
    }
    if st.tok is TMinus {
      sign = -1
    }
    let _ = p_next(p)
  }
  let nt = p_peek(p)
  match nt.tok {
    TInt(v, _) => {
      if nt.gap {
        return Err(
          p_diag_tok(p, "syntax", nt, "单位内部不能有空格", ""),
        )
      }
      let _ = p_next(p)
      let absv = if v < 0L { -v } else { v }
      if absv > 1000000L {
        return Err(p_diag_tok(p, "domain", nt, "单位的指数过大", ""))
      }
      Ok(sign * v.to_int())
    }
    _ => Err(p_diag_tok(p, "syntax", t, "^ 后需要整数指数,如 cm^3", ""))
  }
}

///|
fn merge_atoms(atoms : Array[UnitAtom]) -> Array[UnitAtom] {
  // 合并同名原子,丢弃幂 0
  let out : Array[UnitAtom] = []
  for a in atoms {
    let mut found = false
    for i in 0..<out.length() {
      if out[i].name == a.name {
        out[i] = UnitAtom::{ name: a.name, power: out[i].power + a.power, }
        found = true
        break
      }
    }
    if !found {
      out.push(UnitAtom::{ name: a.name, power: a.power, })
    }
  }
  let res : Array[UnitAtom] = []
  for a in out {
    if a.power != 0 {
      res.push(a)
    }
  }
  res
}

///|
fn parse_call(
  p : PSt,
  name : String,
  name_tok : Token,
) -> Result[Expr, Diagnostic] {
  let _open_tok = p_next(p) // [
  let is_solve = ascii_eq_ci(name, "solve")
  let args : Array[Expr] = []
  if p_peek(p).tok is TRBrk {
    let rb = p_next(p)
    let _ = rb
    return Err(
      p_diag(
        p,
        "params",
        name_tok.line,
        name_tok.col_start,
        rb.col_end,
        "调用至少需要一个实参",
        "",
      ),
    )
  }
  while true {
    let t0 = p_peek(p)
    if t0.tok is TComma {
      return Err(
        p_diag_tok(p, "syntax", t0, "实参之间不能有空项或多余额外逗号", ""),
      )
    }
    let allow = is_solve && args.length() == 0
    match parse_expr(p, allow) {
      Err(d) => return Err(d)
      Ok(e) => args.push(e)
    }
    let t = p_peek(p)
    if t.tok is TComma {
      let _ = p_next(p)
      let tn = p_peek(p)
      if tn.tok is TRBrk {
        return Err(
          p_diag_tok(p, "syntax", tn, "实参末尾不能有多余的逗号", ""),
        )
      }
      continue
    }
    if t.tok is TRBrk {
      let _ = p_next(p)
      break
    }
    if t.tok is TEof {
      return Err(p_diag_tok(p, "syntax", t, "调用缺少 ]", ""))
    }
    return Err(
      p_diag_tok(
        p, "syntax", t, "这里应该用 , 分隔实参或用 ] 结束", "",
      ),
    )
  }
  Ok(
    ECall(name, args, {
      line: name_tok.line,
      col_start: name_tok.col_start,
      col_end: name_tok.col_end,
    }),
  )
}

// ===========================================================================
// table[...] 原始源文扫描与结构化 TableNode(A 负责语法;求值由 D 的 r2_eval_table)
// 词法会丢弃换行,所以 table 在 parse_cell_source/parse_expr_source 入口先按
// 原始字符串扫描;其余语法仍走正常 lexer/parser。
// ===========================================================================

///|
fn p_make_diag(
  cell : String,
  code : String,
  line : Int32,
  c1 : Int32,
  c2 : Int32,
  message : String,
  hint : String,
) -> Diagnostic {
  { code, cell, line, col_start: c1, col_end: c2, message, hint, }
}

///|
fn p_advance_cp(src : String, i : Int32) -> Int32 {
  if i >= src.length() {
    i
  } else {
    let u = src[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < src.length() {
      i + 2
    } else {
      i + 1
    }
  }
}

///|
fn p_line_col_at(src : String, idx : Int32) -> (Int32, Int32) {
  let mut i = 0
  let mut line = 1
  let mut col = 1
  while i < idx && i < src.length() {
    let u = src[i].to_int()
    if u == 0x0A {
      line += 1
      col = 1
      i += 1
    } else {
      i = p_advance_cp(src, i)
      col += 1
    }
  }
  (line, col)
}

///|
fn p_skip_ws_comments(src : String, start : Int32) -> Int32 {
  let n = src.length()
  let mut i = start
  while i < n {
    let u = src[i].to_int()
    if u == 0x23 {
      i += 1
      while i < n && src[i].to_int() != 0x0A {
        i += 1
      }
      continue
    }
    if cp_is_space(u) {
      i += 1
      continue
    }
    break
  }
  i
}

///|
fn p_ci_word_at(src : String, idx : Int32, word : String) -> Bool {
  if idx + word.length() > src.length() {
    return false
  }
  for j in 0..<word.length() {
    let a = src[idx + j].to_int()
    let b = word[j].to_int()
    let al = if a >= 0x41 && a <= 0x5A { a + 32 } else { a }
    if al != b {
      return false
    }
  }
  let after = idx + word.length()
  if after < src.length() && cp_is_ident_cont(src[after].to_int()) {
    return false
  }
  true
}

///|
fn p_trim(s : String) -> String {
  let n = s.length()
  let mut a = 0
  while a < n && cp_is_space(s[a].to_int()) {
    a += 1
  }
  let mut b = n
  while b > a && cp_is_space(s[b - 1].to_int()) {
    b -= 1
  }
  if a == 0 && b == n {
    s
  } else {
    s[a:b].to_owned()
  }
}

///|
/// 去掉两端空白、首尾多余逗号与包裹方括号(仅用于首行 domain_text)。
fn p_domain_clean(s : String) -> String {
  let mut cur = p_trim(s)
  let mut changed = true
  while changed && cur.length() > 0 {
    changed = false
    while cur.length() > 0 && cur[0].to_int() == 0x2C {
      cur = p_trim(cur[1:].to_owned())
      changed = true
    }
    while cur.length() > 0 && cur[cur.length() - 1].to_int() == 0x2C {
      cur = p_trim(cur[0:cur.length() - 1].to_owned())
      changed = true
    }
  }
  if cur.length() >= 2 &&
    cur[0].to_int() == 0x5B &&
    cur[cur.length() - 1].to_int() == 0x5D {
    cur = p_trim(cur[1:cur.length() - 1].to_owned())
  }
  cur
}

///|
/// 扫描 table[ ... ] 区域并生成 ETable;返回 (表达式, 闭括号后一位的下标)。
fn build_table_expr(
  cell : String,
  src : String,
  tidx : Int32,
) -> Result[(Expr, Int32), Diagnostic] {
  let n = src.length()
  let (table_line, table_col) = p_line_col_at(src, tidx)
  let mut i = tidx + 5
  while i < n && cp_is_space(src[i].to_int()) {
    i += 1
  }
  if i >= n || src[i].to_int() != 0x5B {
    let (l, c) = p_line_col_at(src, i)
    return Err(
      p_make_diag(
        cell,
        "syntax",
        l,
        c,
        c + 1,
        "table 后需要 [ 开始表格环境",
        "写法:table[ 首行定义域, 然后每行一列 ]",
      ),
    )
  }
  let open_idx = i
  let (open_line, open_col) = p_line_col_at(src, open_idx)
  let mut depth = 1
  let mut j = open_idx + 1
  let mut close_idx = -1
  while j < n {
    let u = src[j].to_int()
    if u == 0x23 {
      j += 1
      while j < n && src[j].to_int() != 0x0A {
        j += 1
      }
      continue
    }
    if u == 0x5B {
      depth += 1
    } else if u == 0x5D {
      depth -= 1
      if depth == 0 {
        close_idx = j
        break
      }
    }
    j += 1
  }
  if close_idx < 0 {
    return Err(
      p_make_diag(
        cell,
        "syntax",
        open_line,
        open_col,
        open_col + 1,
        "table 缺少闭合的 ]",
        "table[...] 必须以 ] 结束",
      ),
    )
  }
  let inner = src[open_idx + 1:close_idx].to_owned()
  let inner_len = inner.length()
  // 按最外层换行切分:深度 0 的换行结束一行/一个列定义;括号内换行保留在表达式中。
  let segments : Array[(String, Int32, Int32)] = []
  let mut builder = StringBuilder()
  let mut seg_line = open_line
  let mut seg_col = open_col + 1
  let mut gl = open_line
  let mut gc = open_col + 1
  let mut d2 = 0
  let mut k = 0
  while k < inner_len {
    let u = inner[k].to_int()
    if u == 0x23 {
      // 注释不进入源文;也不参与括号配对。
      let mut c = k + 1
      while c < inner_len && inner[c].to_int() != 0x0A {
        c = p_advance_cp(inner, c)
        gc += 1
      }
      k = c
      continue
    }
    if u == 0x0A {
      if d2 == 0 {
        segments.push((builder.to_string(), seg_line, seg_col))
        builder = StringBuilder()
        gl += 1
        gc = 1
        seg_line = gl
        seg_col = gc
      } else {
        builder.write_string("\n")
        gl += 1
        gc = 1
      }
      k += 1
      continue
    }
    if u == 0x28 || u == 0x5B || u == 0x7B {
      d2 += 1
    } else if u == 0x29 || u == 0x5D || u == 0x7D {
      if d2 > 0 {
        d2 -= 1
      }
    }
    let w = p_advance_cp(inner, k) - k
    builder.write_string(inner[k:k + w].to_owned())
    k += w
    gc += 1
  }
  segments.push((builder.to_string(), seg_line, seg_col))
  let mut domain_text = ""
  let mut domain_line : Int32 = table_line
  let mut have_domain = false
  let columns : Array[TableColumnNode] = []
  for seg in segments {
    let (raw, sline, scol) = seg
    // 找首个/末个非空白字符,并计算其在源文中的行列。
    let mut a = 0
    let mut lc = sline
    let mut cc = scol
    while a < raw.length() {
      let u = raw[a].to_int()
      if u == 0x0A {
        lc += 1
        cc = 1
        a += 1
      } else if cp_is_space(u) {
        a += 1
        cc += 1
      } else {
        break
      }
    }
    let mut b = raw.length()
    while b > a && cp_is_space(raw[b - 1].to_int()) {
      b -= 1
    }
    if a >= b {
      continue
    }
    let content = raw[a:b].to_owned()
    if !have_domain {
      let dt = p_domain_clean(content)
      if dt.length() == 0 {
        continue
      }
      domain_text = dt
      domain_line = lc
      have_domain = true
      continue
    }
    // 后续每行:expr 或 expr, constraint(第一个最外层逗号分隔)。
    let mut dep = 0
    let mut comma = -1
    let mut q = 0
    while q < content.length() {
      let u = content[q].to_int()
      if u == 0x28 || u == 0x5B || u == 0x7B {
        dep += 1
      } else if u == 0x29 || u == 0x5D || u == 0x7D {
        if dep > 0 {
          dep -= 1
        }
      } else if u == 0x2C && dep == 0 {
        comma = q
        break
      }
      q += 1
    }
    let expr_raw = if comma >= 0 {
      content[0:comma].to_owned()
    } else {
      content
    }
    let expr_text = p_trim(expr_raw)
    let constraint : String? = if comma >= 0 {
      let ct = p_trim(content[comma + 1:].to_owned())
      if ct == "" {
        None
      } else {
        Some(ct)
      }
    } else {
      None
    }
    columns.push({
      key: "c" + (columns.length() + 1).to_string(),
      source: expr_text,
      constraint,
      line: lc,
      col_start: cc,
    })
  }
  if !have_domain {
    return Err(
      p_make_diag(
        cell,
        "syntax",
        open_line,
        open_col,
        open_col + 1,
        "table 首行需要定义域,如 n in 1..12",
        "第一行写 `变量 in 集合`;后续每行一列;空行会被忽略",
      ),
    )
  }
  let raw_full = src[tidx:close_idx + 1].to_owned()
  let node : TableNode = {
    domain_text,
    domain_line,
    columns,
    raw: raw_full,
  }
  let (end_line, end_col) = p_line_col_at(src, close_idx + 1)
  let span : Span = if end_line == table_line {
    { line: table_line, col_start: table_col, col_end: end_col }
  } else {
    { line: table_line, col_start: table_col, col_end: table_col + 5 }
  }
  Ok((ETable(node, span), close_idx + 1))
}

///|
fn p_check_table_tail(
  cell : String,
  src : String,
  end_idx : Int32,
  for_expr : Bool,
) -> Result[Unit, Diagnostic] {
  let rest = p_skip_ws_comments(src, end_idx)
  if rest < src.length() {
    let (l, c) = p_line_col_at(src, rest)
    let msg = if for_expr {
      "table 表达式后有多余的内容"
    } else {
      "table 表达式后有多余的内容(一个单元格只能包含一个语句)"
    }
    Err(p_make_diag(cell, "syntax", l, c, c + 1, msg, ""))
  } else {
    Ok(())
  }
}

///|
/// 顶层 `table[...]` 或 `name = table[...]`;不是这种形态返回 None(交回正常解析)。
fn parse_table_stmt_raw(
  cell : String,
  src : String,
) -> Result[Stmt, Diagnostic]? {
  let n = src.length()
  let a = p_skip_ws_comments(src, 0)
  if a >= n {
    return None
  }
  if p_ci_word_at(src, a, "table") {
    let mut i = a + 5
    while i < n && cp_is_space(src[i].to_int()) {
      i += 1
    }
    if i < n && src[i].to_int() == 0x5B {
      match build_table_expr(cell, src, a) {
        Err(d) => return Some(Err(d))
        Ok((expr, end_idx)) =>
          match p_check_table_tail(cell, src, end_idx, false) {
            Err(d) => return Some(Err(d))
            Ok(_) => return Some(Ok(SExpr(expr)))
          }
      }
    }
    return None
  }
  // name = table[...] 形态
  if !cp_is_ident_start(src[a].to_int()) {
    return None
  }
  let mut e = a
  while e < n && cp_is_ident_cont(src[e].to_int()) {
    e += 1
  }
  let raw_name = src[a:e].to_owned()
  let mut ne = e
  while ne > a && src[ne - 1].to_int() == 0x5F {
    ne -= 1
  }
  let marker = ne != e
  let name = src[a:ne].to_owned()
  let mut i = e
  while i < n && cp_is_space(src[i].to_int()) {
    i += 1
  }
  if i + 1 >= n || src[i].to_int() != 0x3D || src[i + 1].to_int() == 0x3D {
    return None
  }
  let (name_line, name_col) = p_line_col_at(src, a)
  if marker {
    return Some(
      Err(
        p_make_diag(
          cell,
          "syntax",
          name_line,
          name_col,
          name_col + raw_name.length(),
          "赋值目标不能带形参标记,试试 \{name}",
          "",
        ),
      ),
    )
  }
  match reserved_kind(name) {
    Some(kind) =>
      return Some(
        Err(
          p_make_diag(
            cell,
            "syntax",
            name_line,
            name_col,
            name_col + name.length(),
            "\{name} 是保留的\{kind}名,请换一个名称",
            "",
          ),
        ),
      )
    None => ()
  }
  i += 1 // '='
  while i < n && cp_is_space(src[i].to_int()) {
    i += 1
  }
  if !p_ci_word_at(src, i, "table") {
    return None
  }
  let mut j = i + 5
  while j < n && cp_is_space(src[j].to_int()) {
    j += 1
  }
  if j >= n || src[j].to_int() != 0x5B {
    return None
  }
  match build_table_expr(cell, src, i) {
    Err(d) => Some(Err(d))
    Ok((expr, end_idx)) =>
      match p_check_table_tail(cell, src, end_idx, false) {
        Err(d) => Some(Err(d))
        Ok(_) =>
          Some(
            Ok(
              SAssign(name, expr, {
                line: name_line,
                col_start: name_col,
                col_end: name_col + name.length(),
              }),
            ),
          )
      }
  }
}

///|
/// `parse_expr_source` 入口的 table 形态(整段源文只能是一个 table)。
fn parse_table_expr_raw(
  cell : String,
  src : String,
) -> Result[Expr, Diagnostic]? {
  let n = src.length()
  let a = p_skip_ws_comments(src, 0)
  if a >= n || !p_ci_word_at(src, a, "table") {
    return None
  }
  let mut i = a + 5
  while i < n && cp_is_space(src[i].to_int()) {
    i += 1
  }
  if i >= n || src[i].to_int() != 0x5B {
    return None
  }
  match build_table_expr(cell, src, a) {
    Err(d) => Some(Err(d))
    Ok((expr, end_idx)) =>
      match p_check_table_tail(cell, src, end_idx, true) {
        Err(d) => Some(Err(d))
        Ok(_) => Some(Ok(expr))
      }
  }
}

///|
/// 单位表达式独立解析(convert 的目标单位复用)。错误以字符串返回。
pub fn parse_unit_atoms(text : String) -> Result[Array[UnitAtom], String] {
  match lex_source("-", text) {
    Err(d) => Err(d.message)
    Ok(toks) => {
      let p : PSt = {
        toks,
        pos: 0,
        cell: "-",
        measure_node: 0,
        limit: toks.length(),
        abs_budget: 2048,
      }
      // 允许前后空白
      if p_peek(p).tok is TEof {
        return Ok([])
      }
      match p_peek(p).tok {
        TIdent(n, m) => {
          if m {
            return Err("单位名不能带形参标记")
          }
          if !is_known_unit(n) {
            return Err(unknown_unit_msg(n))
          }
          match parse_unit_tail(p, n, p_peek(p)) {
            Err(d) => Err(d.message)
            Ok(atoms) => {
              let t = p_peek(p)
              if t.tok is TEof {
                Ok(atoms)
              } else {
                Err("单位表达式有多余的内容,如 g/cm^3")
              }
            }
          }
        }
        _ => Err("单位需要从单位名开始,如 g/cm^3")
      }
    }
  }
}

///|
fn unknown_unit_msg(name : String) -> String {
  let cands = nearest_units(name)
  if cands.length() > 0 {
    "未知的单位 \{name},最近的候选:\{join_str(cands, "、")}"
  } else {
    "未知的单位 \{name}"
  }
}

///|
/// 把表达式还原成近似源码(错误建议用,如 "试试 f[2,y]")。
fn expr_to_src(e : Expr) -> String {
  match e {
    ELitInt(_, t, _) => t
    ELitReal(_, t, _) => t
    EMeasure(_, sig, ct, st, atoms, _, _) => {
      let mut s = ct
      match sig {
        Some(_) => s = "\{s} ± \{st}"
        None => ()
      }
      if atoms.length() > 0 {
        let ud = unit_display(atoms)
        if ud.length() > 0 {
          s = "\{s} \{ud}"
        }
      }
      s
    }
    EVar(n, _) => n
    ECall(n, args, _) => "\{n}[\{join_str(args.map(expr_to_src), ",")}]"
    EBinop(op, l, r, _) => "\{atom_src(l)} \{op} \{atom_src(r)}"
    ENeg(x, _) => "-\{atom_src(x)}"
    ERange(l, r, s, _) => {
      let base = "\{atom_src(l)}..\{atom_src(r)}"
      match s {
        Some(se) => "\{base}..\{atom_src(se)}"
        None => base
      }
    }
    EEq(l, r, _) => "\{atom_src(l)} == \{atom_src(r)}"
    EGroup(x, _) => "(\{expr_to_src(x)})"
    EBool(b, _) => if b { "true" } else { "false" }
    EMissing(_) => "_"
    ECompare(operands, ops, _) => {
      if operands.length() == 0 {
        "?"
      } else {
        let b = StringBuilder()
        b.write_string(atom_src(operands[0]))
        for i in 0..<ops.length() {
          if i + 1 < operands.length() {
            b.write_string(" ")
            b.write_string(ops[i])
            b.write_string(" ")
            b.write_string(atom_src(operands[i + 1]))
          }
        }
        b.to_string()
      }
    }
    ENot(x, _) => "!\{atom_src(x)}"
    EIter(name, coll, _) => "\{name} in \{atom_src(coll)}"
    EArray(items, _) => "{" + join_str(items.map(expr_to_src), ",") + "}"
    EIndex(base, args, _) =>
      "\{atom_src(base)}[\{join_str(args.map(expr_to_src), ",")}]"
    EProperty(base, prop, _) => "\{atom_src(base)}.\{prop}"
    ETable(_, _) => "table[...]"
    _ => "?"
  }
}

///|
fn atom_src(e : Expr) -> String {
  match e {
    EBinop(_, _, _, _) => "(\{expr_to_src(e)})"
    ENeg(_, _) => "(\{expr_to_src(e)})"
    EEq(_, _, _) => "(\{expr_to_src(e)})"
    ERange(_, _, _, _) => "(\{expr_to_src(e)})"
    ECompare(_, _, _) => "(\{expr_to_src(e)})"
    ENot(_, _) => "(\{expr_to_src(e)})"
    _ => expr_to_src(e)
  }
}

///|
/// 生成输出位置错误的建议文本,如 "试试 f[2,y]"。
fn suggest_call(
  call_name : String,
  args : Array[Expr],
  bad_index : Int32,
  fix : String,
) -> String {
  let parts : Array[String] = []
  for i in 0..<args.length() {
    if i == bad_index {
      parts.push(fix)
    } else {
      parts.push(expr_to_src(args[i]))
    }
  }
  "试试 \{call_name}[\{join_str(parts, ",")}]"
}
