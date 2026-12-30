// A 负责:语法分析。优先级从紧到松:
// 后缀(调用/索引/属性) > 幂(右结合) > 前缀正负 > 乘除与隐式乘 > 加减 > 范围
// > 比较链(含条件相等 ==)> 逻辑非(not/!)> in > and/&& > xor > or/|| > 箭头(->)。
// 隐式乘法:相邻因子相乘,空格不结束语句;相邻数值字面量报缺运算符。
// 单位:数值后空格 + 完整匹配的注册表单位,或显式 2 @m;其余名称一律变量。
// 绝对值:||x|| 与 l||…r||;需要操作数的位置 || 开绝对值,待闭时同层最长合法
// 配对贪婪优先(有界试探,防指数回溯),无待闭时 || 为逻辑或。
// solve/nsolve 第一参数(含其内 {…} 数组元素)中 == 构造 EEq;其余位置 ==
// 是条件相等,进入比较链 ECompare。

///|
priv struct PSt {
  toks : Array[Token]
  mut pos : Int32
  cell : String
  src : String
  mut measure_node : Int32 // 测量字面量节点序号(测量源标识用,重放稳定)
  mut eq_ctx : Bool // solve/nsolve 方程上下文(第一参数及其数组元素)
  mut abs_pending : Int32 // 待闭绝对值层数
  mut abs_skip : Int32 // 指定闭符的 token 下标;-1 = 未指定
  mut abs_tries : Int32 // 绝对值配对试探预算(防指数回溯)
}

///|
fn p_peek(p : PSt) -> Token {
  p.toks[p.pos]
}

///|
fn p_peek2(p : PSt) -> Token {
  let n = p.toks.length()
  p.toks[if p.pos + 1 < n { p.pos + 1 } else { n - 1 }]
}

///|
fn p_next(p : PSt) -> Token {
  let t = p.toks[p.pos]
  if p.pos + 1 < p.toks.length() {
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
fn tok_span(t : Token) -> Span {
  { line: t.line, col_start: t.col_start, col_end: t.col_end }
}

///|
fn span_join(a : Token, b : Token) -> Span {
  { line: a.line, col_start: a.col_start, col_end: b.col_end }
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
/// R2 保留字(按完整词、区分大小写):true/false/in/and/or/xor/not/var。
fn is_r2_keyword(s : String) -> Bool {
  s == "true" ||
  s == "false" ||
  s == "in" ||
  s == "and" ||
  s == "or" ||
  s == "xor" ||
  s == "not" ||
  s == "var"
}

///|
/// 契约保留的内置名(忽略 ASCII 大小写):数学函数名统一由 math_eval 的
/// MathOp 表判定；其余为 pi/e 与求解/绘图内置入口。
/// index/origin 不是保留名。
fn is_builtin_func_name(s : String) -> Bool {
  ascii_eq_ci(s, "pi") ||
  ascii_eq_ci(s, "e") ||
  ascii_eq_ci(s, "solve") ||
  ascii_eq_ci(s, "deming") ||
  ascii_eq_ci(s, "nsolve") ||
  ascii_eq_ci(s, "each") ||
  ascii_eq_ci(s, "table") ||
  ascii_eq_ci(s, "scatter") ||
  is_math_func_name(s) ||
  // R2.1:标签/引用/连续曲线内置入口
  ascii_eq_ci(s, "label") ||
  ascii_eq_ci(s, "ref") ||
  ascii_eq_ci(s, "plot") ||
  ascii_eq_ci(s, "curve") ||
  ascii_eq_ci(s, "fitnl") ||
  ascii_eq_ci(s, "fitpred") ||
  // R3.1–R3.2:数据集/掩码/列提取/排序/插值/微分/积分
  ascii_eq_ci(s, "dataset") ||
  ascii_eq_ci(s, "mask") ||
  ascii_eq_ci(s, "col") ||
  ascii_eq_ci(s, "sortby") ||
  ascii_eq_ci(s, "interp") ||
  ascii_eq_ci(s, "diff") ||
  ascii_eq_ci(s, "trapz") ||
  // R3.3:光谱背景/寻峰/多峰拟合
  ascii_eq_ci(s, "baseline") ||
  ascii_eq_ci(s, "peaks") ||
  ascii_eq_ci(s, "peakfit")
}

///|
/// 保留名分类:内置名 / 保留字;单位名不是保留名。
fn reserved_kind(s : String) -> String? {
  if is_builtin_func_name(s) {
    Some("内置")
  } else if is_r2_keyword(s) {
    Some("保留字")
  } else {
    None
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
          "\{name} 是保留的\{kind},请换一个名称",
          "",
        ),
      )
    None => None
  }
}

///|
/// 解析一个单元格(一个语句)。空/纯注释返回 None。
fn parse_cell_source(cell : String, src : String) -> Result[Stmt?, Diagnostic] {
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = {
        toks,
        pos: 0,
        cell,
        src,
        measure_node: 0,
        eq_ctx: false,
        abs_pending: 0,
        abs_skip: -1,
        abs_tries: 48,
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
          } else if t.tok is TAbsClose {
            Err(
              p_diag_tok(
                p,
                "syntax",
                t,
                "r|| 没有匹配的绝对值开符;开绝对值用 || 或 l||",
                "",
              ),
            )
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
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = {
        toks,
        pos: 0,
        cell,
        src,
        measure_node: 0,
        eq_ctx: false,
        abs_pending: 0,
        abs_skip: -1,
        abs_tries: 48,
      }
      match parse_expr(p) {
        Err(d) => Err(d)
        Ok(e) => {
          let t = p_peek(p)
          if t.tok is TEof {
            Ok(e)
          } else {
            Err(p_diag_tok(p, "syntax", t, "表达式后有多余的内容", ""))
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
      if !marker && name == "var" {
        match t2.tok {
          TIdent(_, _) => return parse_decl(p)
          _ => ()
        }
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
          match parse_expr(p) {
            Err(d) => Err(d)
            Ok(e) => Ok(SAssign(name, e, tok_span(t)))
          }
        }
        TColonEq =>
          Err(p_diag_tok(p, "syntax", t2, "定义需要参数表:试试 f[x_] := …", ""))
        TLBrk => if stmt_is_def(p) { parse_def(p) } else { parse_expr_stmt(p) }
        _ => parse_expr_stmt(p)
      }
    }
    _ => parse_expr_stmt(p)
  }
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
  match parse_expr(p) {
    Err(d) => Err(d)
    Ok(e) => Ok(SExpr(e))
  }
}

///|
/// var 声明:var x / var d @m / var t @s。声明不带初值。
fn parse_decl(p : PSt) -> Result[Stmt, Diagnostic] {
  let vt = p_next(p) // var
  let _ = vt
  let nt = p_next(p)
  let name = match nt.tok {
    TIdent(n, marker) => {
      if marker {
        return Err(p_diag_tok(p, "syntax", nt, "声明名不能带形参标记", ""))
      }
      match reserved_def_error(p, nt, n) {
        Some(d) => return Err(d)
        None => ()
      }
      n
    }
    _ =>
      return Err(
        p_diag_tok(p, "syntax", nt, "var 后需要变量名,如 var x、var d @m", ""),
      )
  }
  let mut atoms : Array[UnitAtom]? = None
  let t = p_peek(p)
  if t.tok is TAt {
    match parse_at_unit(p) {
      Err(d) => return Err(d)
      Ok(a) => atoms = Some(a)
    }
  }
  let t2 = p_peek(p)
  if t2.tok is TEq {
    return Err(
      p_diag_tok(p, "syntax", t2, "var 声明不带初值;先声明再单独赋值", ""),
    )
  }
  Ok(SDecl(name, atoms, tok_span(nt)))
}

///|
fn parse_def(p : PSt) -> Result[Stmt, Diagnostic] {
  let nt = p_next(p) // 名称
  let name = match nt.tok {
    TIdent(n, marker) => {
      if marker {
        return Err(p_diag_tok(p, "syntax", nt, "公式名不能带形参标记", ""))
      }
      match reserved_def_error(p, nt, n) {
        Some(d) => return Err(d)
        None => ()
      }
      n
    }
    _ => return Err(p_diag_tok(p, "syntax", nt, "这里需要一个公式名", ""))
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
      TRBrk => return Err(p_diag_tok(p, "syntax", t, "参数表中缺少参数", ""))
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
      p_diag_tok(p, "syntax", t2, "实参之间用 , 分隔,参数表用 ] 结束", ""),
    )
  }
  let ce = p_next(p)
  if !(ce.tok is TColonEq) {
    return Err(p_diag_tok(p, "syntax", ce, "定义缺少 :=", ""))
  }
  // 体:赋值或表达式
  let bt = p_peek(p)
  let bt2 = p_peek2(p)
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
      _ => return Err(p_diag_tok(p, "syntax", name_tok, "这里需要一个变量名", ""))
    }
    let _ = p_next(p) // =
    match parse_expr(p) {
      Err(d) => return Err(d)
      Ok(e) => SAssign(lhs, e, tok_span(name_tok))
    }
  } else if bt.tok is TIdent(_, _) && bt2.tok is TColonEq {
    return Err(p_diag_tok(p, "syntax", bt, "定义只能出现在顶层", ""))
  } else if bt.tok is TIdent(_, _) && bt2.tok is TLBrk && stmt_is_def(p) {
    return Err(p_diag_tok(p, "syntax", bt, "定义只能出现在顶层", ""))
  } else {
    match parse_expr(p) {
      Err(d) => return Err(d)
      Ok(e) => SExpr(e)
    }
  }
  Ok(SDef(name, params, body, tok_span(nt)))
}

///|
/// 表达式入口(箭头层,最松)。
fn parse_expr(p : PSt) -> Result[Expr, Diagnostic] {
  parse_arrow(p)
}

///|
/// 箭头谓词:x -> body 或 {u,v,w} -> body;右结合,优先级最松。
fn parse_arrow(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_orlvl(p) {
    Err(d) => Err(d)
    Ok(l) => {
      let t = p_peek(p)
      if !(t.tok is TArrow) {
        return Ok(l)
      }
      let _ = p_next(p)
      match parse_arrow(p) {
        Err(d) => Err(d)
        Ok(body) => {
          let lspan = span_of(l)
          let params : Array[String] = match strip_group(l) {
            EVar(n, _) => [n]
            EArray(items, _) => {
              let ps : Array[String] = []
              for it in items {
                match strip_group(it) {
                  EVar(n, _) => ps.push(n)
                  _ =>
                    return Err(
                      p_diag(
                        p,
                        "syntax",
                        lspan.line,
                        lspan.col_start,
                        lspan.col_end,
                        "箭头左侧需要是变量名或 {u,v,w} 解构模式",
                        "",
                      ),
                    )
                }
              }
              if ps.length() == 0 {
                return Err(
                  p_diag(
                    p,
                    "syntax",
                    lspan.line,
                    lspan.col_start,
                    lspan.col_end,
                    "箭头左侧需要是变量名或 {u,v,w} 解构模式",
                    "",
                  ),
                )
              }
              ps
            }
            _ =>
              return Err(
                p_diag(
                  p,
                  "syntax",
                  lspan.line,
                  lspan.col_start,
                  lspan.col_end,
                  "箭头左侧需要是变量名或 {u,v,w} 解构模式",
                  "",
                ),
              )
          }
          for n in params {
            match reserved_kind(n) {
              Some(_) =>
                return Err(
                  p_diag(
                    p,
                    "syntax",
                    lspan.line,
                    lspan.col_start,
                    lspan.col_end,
                    "谓词参数不能是保留名:\{n}",
                    "",
                  ),
                )
              None => ()
            }
          }
          for i in 0..<params.length() {
            for j in 0..<i {
              if params[i] == params[j] {
                return Err(
                  p_diag(
                    p,
                    "params",
                    lspan.line,
                    lspan.col_start,
                    lspan.col_end,
                    "谓词参数重名:\{params[i]}",
                    "",
                  ),
                )
              }
            }
          }
          let bspan = span_of(body)
          Ok(
            EArrow(
              params,
              body,
              { line: lspan.line, col_start: lspan.col_start, col_end: bspan.col_end },
            ),
          )
        }
      }
    }
  }
}

///|
fn parse_orlvl(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_xorlvl(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        let mut is_or = false
        let mut is_bar = false
        match t.tok {
          TBarBar => {
            is_or = true
            is_bar = true
          }
          TIdent(n, m) => if !m && n == "or" { is_or = true }
          _ => ()
        }
        if !is_or {
          return Ok(l)
        }
        // 待闭绝对值时 || 是闭符候选,留给绝对值包装层
        if is_bar && p.abs_pending > 0 {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_xorlvl(p) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("||", l, r, tok_span(t))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_xorlvl(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_andlvl(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        let mut is_xor = false
        match t.tok {
          TIdent(n, m) => if !m && n == "xor" { is_xor = true }
          _ => ()
        }
        if !is_xor {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_andlvl(p) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("xor", l, r, tok_span(t))
        }
      }
      Ok(l)
    }
  }
}

///|
fn parse_andlvl(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_inlvl(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        let mut is_and = false
        match t.tok {
          TAmpAmp => is_and = true
          TIdent(n, m) => if !m && n == "and" { is_and = true }
          _ => ()
        }
        if !is_and {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_inlvl(p) {
          Err(d) => return Err(d)
          Ok(r) => l = EBinop("&&", l, r, tok_span(t))
        }
      }
      Ok(l)
    }
  }
}

///|
/// i in collection:可复用迭代器;左侧必须是裸变量名。
fn parse_inlvl(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_notlvl(p) {
    Err(d) => Err(d)
    Ok(l) => {
      let t = p_peek(p)
      let mut is_in = false
      match t.tok {
        TIdent(n, m) => if !m && n == "in" { is_in = true }
        _ => ()
      }
      if !is_in {
        return Ok(l)
      }
      let lspan = span_of(l)
      let name = match strip_group(l) {
        EVar(n, _) => {
          match reserved_kind(n) {
            Some(_) =>
              return Err(
                p_diag(
                  p,
                  "syntax",
                  lspan.line,
                  lspan.col_start,
                  lspan.col_end,
                  "迭代名不能是保留名:\{n}",
                  "",
                ),
              )
            None => ()
          }
          n
        }
        _ =>
          return Err(
            p_diag(
              p,
              "syntax",
              lspan.line,
              lspan.col_start,
              lspan.col_end,
              "in 左侧需要是迭代变量名,如 n in 1..12",
              "",
            ),
          )
      }
      let _ = p_next(p)
      match parse_notlvl(p) {
        Err(d) => Err(d)
        Ok(r) =>
          Ok(
            EIter(
              name,
              r,
              {
                line: lspan.line,
                col_start: lspan.col_start,
                col_end: span_of(r).col_end,
              },
            ),
          )
      }
    }
  }
}

///|
fn parse_notlvl(p : PSt) -> Result[Expr, Diagnostic] {
  let t = p_peek(p)
  let mut is_not = false
  match t.tok {
    TBang => is_not = true
    TIdent(n, m) => if !m && n == "not" { is_not = true }
    _ => ()
  }
  if !is_not {
    return parse_compare(p)
  }
  let _ = p_next(p)
  match parse_notlvl(p) {
    Err(d) => Err(d)
    Ok(e) => Ok(ENot(e, tok_span(t)))
  }
}

///|
/// 比较链:< <= > >= == !=。全升/全降/穿插 == 的同向链合法;方向反转
/// 在转向处报错并建议拆 &&;!= 仅允许独立二元。中间操作数只出现一次。
/// solve/nsolve 方程上下文中保持旧语义:range + 至多一个 == 构造 EEq。
fn parse_compare(p : PSt) -> Result[Expr, Diagnostic] {
  if p.eq_ctx {
    match parse_range(p) {
      Err(d) => Err(d)
      Ok(l) => {
        let t = p_peek(p)
        if t.tok is TEqEq {
          let _ = p_next(p)
          match parse_range(p) {
            Err(d) => Err(d)
            Ok(r) => Ok(EEq(l, r, tok_span(t)))
          }
        } else {
          Ok(l)
        }
      }
    }
  } else {
    match parse_range(p) {
      Err(d) => Err(d)
      Ok(first) => {
        let operands : Array[Expr] = [first]
        let ops : Array[String] = []
        let op_toks : Array[Token] = []
        while true {
          let t = p_peek(p)
          let op : String = match t.tok {
            TLess => "<"
            TLessEq => "<="
            TGreater => ">"
            TGreaterEq => ">="
            TEqEq => "=="
            TBangEq => "!="
            _ => ""
          }
          if op == "" {
            break
          }
          let _ = p_next(p)
          match parse_range(p) {
            Err(d) => return Err(d)
            Ok(r) => {
              operands.push(r)
              ops.push(op)
              op_toks.push(t)
            }
          }
        }
        if ops.length() == 0 {
          return Ok(first)
        }
        // 链校验
        let mut dir = 0
        let mut ne_idx = -1
        for i in 0..<ops.length() {
          let op = ops[i]
          if op == "<" || op == "<=" {
            if dir == 0 {
              dir = 1
            } else if dir == -1 {
              return Err(direction_error(p, op_toks[i], op))
            }
          } else if op == ">" || op == ">=" {
            if dir == 0 {
              dir = -1
            } else if dir == 1 {
              return Err(direction_error(p, op_toks[i], op))
            }
          } else if op == "!=" {
            ne_idx = i
          }
        }
        if ne_idx >= 0 && ops.length() > 1 {
          return Err(
            p_diag_tok(
              p,
              "syntax",
              op_toks[ne_idx],
              "!= 只能单独作为二元比较",
              "把链拆成两个条件用 && 连接",
            ),
          )
        }
        let fspan = span_of(operands[0])
        let lspan = span_of(operands[operands.length() - 1])
        Ok(
          ECompare(
            operands,
            ops,
            {
              line: fspan.line,
              col_start: fspan.col_start,
              col_end: lspan.col_end,
            },
          ),
        )
      }
    }
  }
}

///|
fn direction_error(p : PSt, t : Token, op : String) -> Diagnostic {
  p_diag_tok(
    p,
    "syntax",
    t,
    "比较链在 \{op} 处改变方向",
    "把链拆成多个条件用 && 连接,如 a > 1 && x < 2",
  )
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
              Ok(s) => Ok(ERange(l, r, Some(s), tok_span(t)))
            }
          } else {
            Ok(ERange(l, r, None, tok_span(t)))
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
          Ok(r) => l = EBinop(op, l, r, tok_span(t))
        }
      }
      Ok(l)
    }
  }
}

///|
/// 数值字面量(用于"相邻数值不拼接"判定)。
fn lit_is_number(e : Expr) -> Bool {
  match strip_group(e) {
    ELitInt(_, _, _) => true
    ELitReal(_, _, _) => true
    _ => false
  }
}

///|
/// 隐式乘法右因子的起始 token。
fn mul_factor_start(t : Token) -> Bool {
  match t.tok {
    TInt(_, _) => true
    TReal(_, _) => true
    TIdent(n, _) => !is_r2_keyword(n)
    TLPar => true
    TBraceL => true
    _ => false
  }
}

///|
/// 乘除与隐式乘法,同级左结合。待闭绝对值中的 || 在此分派:指定闭符冒泡,
/// 其余作为嵌套绝对值因子(最长配对路径)。
fn parse_mul(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_unary(p) {
    Err(d) => Err(d)
    Ok(l0) => {
      let mut l = l0
      while true {
        let t = p_peek(p)
        let op : String = if t.tok is TStar {
          "*"
        } else if t.tok is TSlash {
          "/"
        } else {
          ""
        }
        if op != "" {
          let _ = p_next(p)
          match parse_unary(p) {
            Err(d) => return Err(d)
            Ok(r) => l = EBinop(op, l, r, tok_span(t))
          }
          continue
        }
        if t.tok is TBarBar && p.abs_pending > 0 {
          if p.pos == p.abs_skip {
            // 指定闭符:冒泡到绝对值包装层
            break
          }
          // 嵌套绝对值作为隐式乘法因子(最长配对)
          let _ = p_next(p)
          match parse_abs_body_after_open(p, t) {
            Err(d) => return Err(d)
            Ok(r) => l = EBinop("*", l, r, tok_span(t))
          }
          continue
        }
        if t.tok is TAbsOpen {
          // l|| 显式开符:隐式乘法因子
          let _ = p_next(p)
          match parse_abs_body_after_open(p, t) {
            Err(d) => return Err(d)
            Ok(r) => l = EBinop("*", l, r, tok_span(t))
          }
          continue
        }
        if t.tok is TAbsClose && p.abs_pending > 0 {
          // r|| 显式闭符:冒泡到最近的绝对值包装层
          break
        }
        if mul_factor_start(t) {
          if lit_is_number(l) && (t.tok is TInt || t.tok is TReal) {
            // 相邻数值字面量不拼接
            return Err(
              p_diag_tok(
                p,
                "syntax",
                t,
                "相邻的两个数值之间缺少运算符,试试 2*3",
                "",
              ),
            )
          }
          match parse_unary(p) {
            Err(d) => return Err(d)
            Ok(r) => l = EBinop("*", l, r, tok_span(t))
          }
          continue
        }
        break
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
      Ok(e) => Ok(ENeg(e, tok_span(t)))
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
          Ok(exp) => Ok(EBinop("^", base, exp, tok_span(t)))
        }
      } else {
        Ok(base)
      }
    }
  }
}

///|
/// 后缀:索引 b[2,3] / b[2][3] 与属性 .len/.shape/.clear。
fn parse_postfix(p : PSt) -> Result[Expr, Diagnostic] {
  match parse_primary(p) {
    Err(d) => Err(d)
    Ok(e0) => {
      let mut e = e0
      while true {
        let t = p_peek(p)
        if t.tok is TLBrk {
          let _ = p_next(p)
          let args : Array[Expr] = []
          if p_peek(p).tok is TRBrk {
            return Err(p_diag_tok(p, "syntax", t, "索引缺少下标,如 a[1]", ""))
          }
          while true {
            match parse_expr(p) {
              Err(d) => return Err(d)
              Ok(a) => args.push(a)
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
            if t2.tok is TEof {
              return Err(p_diag_tok(p, "syntax", t2, "索引缺少 ]", ""))
            }
            return Err(
              p_diag_tok(
                p,
                "syntax",
                t2,
                "索引下标之间用 , 分隔,用 ] 结束",
                "",
              ),
            )
          }
          let last = p.toks[p.pos - 1]
          e = EIndex(e, args, span_join(t, last))
          continue
        }
        if t.tok is TDot {
          let _ = p_next(p)
          let nt = p_next(p)
          let prop = match nt.tok {
            TIdent(pn, m) => {
              if m {
                return Err(
                  p_diag_tok(p, "syntax", nt, "属性名不能带形参标记", ""),
                )
              }
              pn
            }
            _ =>
              return Err(
                p_diag_tok(p, "syntax", nt, "属性名需要是名称,如 .len", ""),
              )
          }
          e = EProperty(e, prop, span_join(t, nt))
          continue
        }
        break
      }
      Ok(e)
    }
  }
}

///|
fn parse_primary(p : PSt) -> Result[Expr, Diagnostic] {
  let t = p_next(p)
  match t.tok {
    TInt(v, txt) => after_number(p, t, v.to_double(), txt, true)
    TReal(v, txt) => after_number(p, t, v, txt, false)
    TString(s) => Ok(EString(s, tok_span(t)))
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
      if name == "true" {
        return Ok(EBool(true, tok_span(t)))
      }
      if name == "false" {
        return Ok(EBool(false, tok_span(t)))
      }
      if is_r2_keyword(name) {
        return Err(
          p_diag_tok(p, "syntax", t, "\{name} 是保留字,不能作为表达式", ""),
        )
      }
      let t2 = p_peek(p)
      if t2.tok is TLBrk {
        parse_call(p, name, t)
      } else {
        Ok(EVar(name, tok_span(t)))
      }
    }
    TLBrk => Err(p_diag_tok(p, "syntax", t, "这里需要一个表达式", ""))
    TLPar =>
      match parse_expr(p) {
        Err(d) => Err(d)
        Ok(e) => {
          let c = p_peek(p)
          if !(c.tok is TRPar) {
            Err(p_diag_tok(p, "syntax", c, "缺少右括号 )", ""))
          } else {
            let _ = p_next(p)
            Ok(EGroup(e, tok_span(t)))
          }
        }
      }
    TBraceL => parse_array_lit(p, t)
    TMissing => Ok(EMissing(tok_span(t)))
    TBarBar => parse_abs_body_after_open(p, t)
    TAbsOpen => parse_abs_body_after_open(p, t)
    TAbsClose =>
      Err(
        p_diag_tok(
          p,
          "syntax",
          t,
          "r|| 没有匹配的绝对值开符;开绝对值用 || 或 l||",
          "",
        ),
      )
    TAt =>
      Err(p_diag_tok(p, "syntax", t, "@ 只能用于单位,如 2 @m 或 var d @m", ""))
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
/// 花括号数组字面量 {1,2,3} / {{1,2},{3,4}};嵌套花括号仍为 EArray。
///|
/// R4.0 字典字面量主体:键为字符串字面量或裸标识符,值任意表达式。
/// 返回内部 ECall("__dict__", [EString(k), v, ...]) 供 eval_call 求值。
fn parse_dict_lit(p : PSt, t_open : Token) -> Result[Expr, Diagnostic] {
  let args : Array[Expr] = []
  let seen : Array[String] = []
  let mut closed = false
  while !closed {
    let kt = p_next(p)
    let key = match kt.tok {
      TString(s) => s
      TIdent(n, false) => n
      _ =>
        return Err(
          p_diag_tok(p, "syntax", kt, "字典键需要字符串或名称", ""),
        )
    }
    let ct = p_peek(p)
    if !(ct.tok is TColon) {
      return Err(p_diag_tok(p, "syntax", ct, "字典键后需要 :", ""))
    }
    let _ = p_next(p)
    if seen.contains(key) {
      return Err(
        p_diag_tok(
          p, "params", kt, "字典键重复「\{key}」", "每个键只能出现一次",
        ),
      )
    }
    seen.push(key)
    let v = match parse_expr(p) {
      Err(d) => return Err(d)
      Ok(e) => e
    }
    args.push(EString(key, tok_span(kt)))
    args.push(v)
    let t2 = p_peek(p)
    if t2.tok is TComma {
      let _ = p_next(p)
      if p_peek(p).tok is TBraceR {
        return Err(p_diag_tok(p, "syntax", t2, "字典末尾不能有逗号", ""))
      }
      continue
    }
    if t2.tok is TBraceR {
      let _ = p_next(p)
      closed = true
      continue
    }
    if t2.tok is TEof {
      return Err(p_diag_tok(p, "syntax", t2, "字典缺少 }", ""))
    }
    return Err(
      p_diag_tok(p, "syntax", t2, "字典条目之间用 , 分隔,用 } 结束", ""),
    )
  }
  let last = p.toks[p.pos - 1]
  Ok(ECall("__dict__", args, span_join(t_open, last)))
}

///|
fn parse_array_lit(p : PSt, t_open : Token) -> Result[Expr, Diagnostic] {
  // R4.0 字典字面量:{"k": v, ...} 或 {k: v, ...};空字典 {:};{} 仍为空列表。
  let t0 = p_peek(p)
  if t0.tok is TColon {
    let _ = p_next(p)
    let close = p_peek(p)
    if close.tok is TBraceR {
      let _ = p_next(p)
      return Ok(ECall("__dict__", [], span_join(t_open, close)))
    }
    return Err(p_diag_tok(p, "syntax", t0, "空字典写作 {:}", ""))
  }
  let is_dict = match (p_peek(p).tok, p_peek2(p).tok) {
    (TString(_), TColon) => true
    (TIdent(_, false), TColon) => true
    _ => false
  }
  if is_dict {
    return parse_dict_lit(p, t_open)
  }
  if p_peek(p).tok is TBraceR {
    let c = p_next(p)
    return Ok(EArray([], span_join(t_open, c)))
  }
  let items : Array[Expr] = []
  let mut closed = false
  while !closed {
    match parse_expr(p) {
      Err(d) => return Err(d)
      Ok(e) => items.push(e)
    }
    let t2 = p_peek(p)
    if t2.tok is TComma {
      let _ = p_next(p)
      if p_peek(p).tok is TBraceR {
        return Err(p_diag_tok(p, "syntax", t2, "数组末尾不能有逗号", ""))
      }
      continue
    }
    if t2.tok is TBraceR {
      let _ = p_next(p)
      closed = true
      continue
    }
    if t2.tok is TEof {
      return Err(p_diag_tok(p, "syntax", t2, "数组缺少 }", ""))
    }
    return Err(
      p_diag_tok(p, "syntax", t2, "数组元素之间用 , 分隔,用 } 结束", ""),
    )
  }
  let last = p.toks[p.pos - 1]
  Ok(EArray(items, span_join(t_open, last)))
}

///|
/// 数值之后:± 误差 / @单位 / 空格+单位 / 普通字面量。is_int 标记整数字面量。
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
              return Err(p_diag_tok(p, "syntax", nt2, "± 后需要一个非负数值", ""))
          }
        }
        TMinus =>
          return Err(
            p_diag_tok(
              p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm",
            ),
          )
        _ => return Err(p_diag_tok(p, "syntax", et, "± 后需要一个非负数值", ""))
      }
      if sigma < 0.0 {
        return Err(
          p_diag_tok(p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm"),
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
          tok_span(t),
          p.measure_node,
        ),
      )
    }
    TAt => {
      // 显式单位:2 @m
      match parse_at_unit(p) {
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
              tok_span(t),
              p.measure_node,
            ),
          )
        }
      }
    }
    _ =>
      match try_unit_gap(p) {
        Err(d) => Err(d)
        Ok(Some(atoms)) => {
          p.measure_node += 1
          Ok(
            EMeasure(
              center,
              None,
              center_text,
              "",
              atoms,
              tok_span(t),
              p.measure_node,
            ),
          )
        }
        Ok(None) =>
          // 普通字面量(整数/实数);相邻因子由乘法层接手
          if is_int {
            match parse_int_text(center_text) {
              Some(iv) => Ok(ELitInt(iv, center_text, tok_span(t)))
              None =>
                // 理论不可达:整数路径已在词法层保证
                Ok(ELitReal(center, center_text, tok_span(t)))
            }
          } else {
            Ok(ELitReal(center, center_text, tok_span(t)))
          }
      }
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
/// 显式单位 @un:单位名必须紧跟 @ 且完整匹配注册表。
fn parse_at_unit(p : PSt) -> Result[Array[UnitAtom], Diagnostic] {
  let _ = p_next(p) // @
  let ut = p_peek(p)
  match ut.tok {
    TIdent(un, um) => {
      if um {
        return Err(p_diag_tok(p, "syntax", ut, "单位名不能带形参标记", ""))
      }
      if ut.gap {
        return Err(p_diag_tok(p, "syntax", ut, "单位名要紧跟 @,如 @m", ""))
      }
      if !is_known_unit(un) {
        return Err(unknown_unit_diag(p, ut, un))
      }
      parse_unit_tail(p, un, ut)
    }
    _ => Err(p_diag_tok(p, "syntax", ut, "@ 后需要单位名,如 2 @m", ""))
  }
}

///|
/// 数值后的"空格 + 已知单位"后缀;非单位名返回 None(交给隐式乘法)。
fn try_unit_gap(p : PSt) -> Result[Array[UnitAtom]?, Diagnostic] {
  let t = p_peek(p)
  match t.tok {
    TIdent(uname, umarker) => {
      if umarker {
        return Err(p_diag_tok(p, "syntax", t, "单位名不能带形参标记", ""))
      }
      if !t.gap {
        if is_known_unit(uname) {
          return Err(
            p_diag_tok(p, "syntax", t, "数值与单位之间需要空格,试试 2 cm", ""),
          )
        }
        return Ok(None)
      }
      if !is_known_unit(uname) {
        return Ok(None)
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
/// ± 之后的单位:@un 或 空格+un。
fn try_parse_unit(p : PSt) -> Result[Array[UnitAtom]?, Diagnostic] {
  let t = p_peek(p)
  if t.tok is TAt {
    match parse_at_unit(p) {
      Err(d) => Err(d)
      Ok(atoms) => Ok(Some(atoms))
    }
  } else {
    try_unit_gap(p)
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
        return Err(p_diag_tok(p, "syntax", nt, "单位内部不能有空格", ""))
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
  let _ = p_next(p) // [
  if ascii_eq_ci(name, "table") {
    return parse_table_call(p, name_tok)
  }
  let is_solve = ascii_eq_ci(name, "solve") || ascii_eq_ci(name, "nsolve")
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
    p.eq_ctx = is_solve && args.length() == 0
    let r = parse_expr(p)
    p.eq_ctx = false
    match r {
      Err(d) => return Err(d)
      Ok(e) => args.push(e)
    }
    let t = p_peek(p)
    if t.tok is TComma {
      let _ = p_next(p)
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
      p_diag_tok(p, "syntax", t, "这里应该用 , 分隔实参或用 ] 结束", ""),
    )
  }
  Ok(ECall(name, args, tok_span(name_tok)))
}

///|
/// 源文切片(码元区间,去首尾空白)。
fn p_slice_trim(p : PSt, u1 : Int32, u2 : Int32) -> String {
  let len = p.src.length()
  let mut a = if u1 < 0 { 0 } else { u1 }
  let mut b = if u2 > len { len } else { u2 }
  while a < b && cp_is_space(p.src[a].to_int()) {
    a += 1
  }
  while b > a && cp_is_space(p.src[b - 1].to_int()) {
    b -= 1
  }
  p.src[a:b].to_owned()
}

///|
/// 把一行 token 按"最外层逗号"切成 (表达式, 约束) 两段。
fn table_split_row(row : Array[Token]) -> (Array[Token], Array[Token]) {
  let exprs : Array[Token] = []
  let cons : Array[Token] = []
  let mut depth = 0
  let mut in_cons = false
  for t in row {
    if !in_cons && t.tok is TComma && depth == 0 {
      in_cons = true
      continue
    }
    if in_cons {
      cons.push(t)
    } else {
      exprs.push(t)
    }
    if t.tok is TLPar || t.tok is TLBrk || t.tok is TBraceL {
      depth += 1
    } else if t.tok is TRPar || t.tok is TRBrk || t.tok is TBraceR {
      depth -= 1
    }
  }
  (exprs, cons)
}

///|
/// table[ 首行定义域;后续每行一列(表达式[, 约束]) ]:
/// 行按源文换行分隔(括号未闭合的行自动续行);A 只做行切分与源文切片,
/// 表达式与约束的求值由 D 消费 TableNode 完成。
fn parse_table_call(p : PSt, name_tok : Token) -> Result[Expr, Diagnostic] {
  let n = p.toks.length()
  let rows : Array[Array[Token]] = []
  let mut cur : Array[Token] = []
  let mut depth = 0
  let mut close_pos = -1
  let mut i = p.pos
  while i < n {
    let t = p.toks[i]
    if t.tok is TRBrk && depth == 0 {
      close_pos = i
      break
    }
    if t.tok is TEof {
      break
    }
    cur.push(t)
    if t.tok is TLPar || t.tok is TLBrk || t.tok is TBraceL {
      depth += 1
    } else if t.tok is TRPar || t.tok is TRBrk || t.tok is TBraceR {
      depth -= 1
    }
    let nxt_line = if i + 1 < n { p.toks[i + 1].line } else { -1 }
    if depth <= 0 && nxt_line > 0 && nxt_line != t.line {
      rows.push(cur)
      cur = []
      depth = 0
    }
    i += 1
  }
  if cur.length() > 0 {
    rows.push(cur)
  }
  if close_pos < 0 {
    return Err(p_diag_tok(p, "syntax", p_peek(p), "table 缺少 ]", ""))
  }
  let close_tok = p.toks[close_pos]
  p.pos = close_pos + 1
  if rows.length() == 0 {
    return Err(
      p_diag(
        p,
        "syntax",
        name_tok.line,
        name_tok.col_start,
        close_tok.col_end,
        "table 需要首行定义域,如 table[n in 1..12 …]",
        "",
      ),
    )
  }
  let drow = rows[0]
  let domain_text = p_slice_trim(p, drow[0].u_start, drow[drow.length() - 1].u_end)
  let domain_line = drow[0].line
  let columns : Array[TableColumnNode] = []
  for ri in 1..<rows.length() {
    let row = rows[ri]
    let (exprs, cons) = table_split_row(row)
    if exprs.length() == 0 {
      return Err(
        p_diag_tok(p, "syntax", row[0], "table 列表达式不能为空", ""),
      )
    }
    let source = p_slice_trim(p, exprs[0].u_start, exprs[exprs.length() - 1].u_end)
    let constraint : String? = if cons.length() > 0 {
      Some(p_slice_trim(p, cons[0].u_start, cons[cons.length() - 1].u_end))
    } else {
      None
    }
    columns.push({
      key: "c\{ri}",
      source,
      constraint,
      line: row[0].line,
      col_start: row[0].col_start,
    })
  }
  let raw = p_slice_trim(p, name_tok.u_start, close_tok.u_end)
  Ok(
    ETable(
      { domain_text, domain_line, columns, raw },
      span_join(name_tok, close_tok),
    ),
  )
}

///|
/// 绝对值配对:从开符之后按同层深度扫描候选闭符(|| 或 r||)下标。
/// 不越过括号/参数边界;上限 32 个,防病态输入。
fn scan_abs_closers(p : PSt, open_pos : Int32) -> Array[Int32] {
  let out : Array[Int32] = []
  let n = p.toks.length()
  let mut i = open_pos + 1
  let mut depth = 0
  while i < n {
    let t = p.toks[i]
    if t.tok is TLPar || t.tok is TLBrk || t.tok is TBraceL {
      depth += 1
    } else if t.tok is TRPar || t.tok is TRBrk || t.tok is TBraceR {
      if depth == 0 {
        return out
      }
      depth -= 1
    } else if t.tok is TComma && depth == 0 {
      return out
    } else if t.tok is TBarBar || t.tok is TAbsClose {
      if depth == 0 {
        out.push(i)
        if out.length() >= 32 {
          return out
        }
      }
    } else if t.tok is TEof {
      return out
    }
    i += 1
  }
  out
}

///|
/// 绝对值主体:开符已消费。同层候选闭符从最长到最短尝试(有界试探),
/// 要求内部表达式恰好停在指定闭符;显式 r|| 可提前闭合最近的绝对值。
/// 成功产生 ECall("abs", [inner]),与 abs[x] 同形。
fn parse_abs_body_after_open(
  p : PSt,
  open_tok : Token,
) -> Result[Expr, Diagnostic] {
  let open_pos = p.pos - 1
  p.abs_pending += 1
  let saved_skip = p.abs_skip
  let cands = scan_abs_closers(p, open_pos)
  let mut k_idx = cands.length()
  while k_idx > 0 {
    k_idx -= 1
    // 预算耗尽只试最短配对
    if p.abs_tries <= 0 && k_idx > 0 {
      continue
    }
    p.abs_tries -= 1
    let k = cands[k_idx]
    let sp = p.pos
    let ss = p.abs_skip
    let sm = p.measure_node
    p.abs_skip = k
    let r = parse_expr(p)
    match r {
      Ok(inner) =>
        if p.pos == k {
          let ct = p.toks[k]
          if ct.tok is TBarBar || ct.tok is TAbsClose {
            p.pos = k + 1
            p.abs_pending -= 1
            p.abs_skip = saved_skip
            return Ok(ECall("abs", [inner], span_join(open_tok, ct)))
          }
        }
      Err(_) => ()
    }
    // 恢复现场,尝试更短的配对
    p.pos = sp
    p.abs_skip = ss
    p.measure_node = sm
  }
  p.abs_pending -= 1
  p.abs_skip = saved_skip
  Err(
    p_diag_tok(
      p,
      "syntax",
      open_tok,
      "绝对值 || 未正确闭合",
      "在表达式末尾用 || 闭合;显式标记用 l|| 与 r||;逻辑或请写 or",
    ),
  )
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
        src: text,
        measure_node: 0,
        eq_ctx: false,
        abs_pending: 0,
        abs_skip: -1,
        abs_tries: 8,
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
    EString(s, _) => "\"" + s + "\""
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
      let mut s = atom_src(operands[0])
      for i in 0..<ops.length() {
        s = "\{s} \{ops[i]} \{atom_src(operands[i + 1])}"
      }
      s
    }
    ENot(x, _) => "not \{atom_src(x)}"
    EIter(n, c, _) => "\{n} in \{atom_src(c)}"
    EArray(items, _) => "{\{join_str(items.map(expr_to_src), ",")}}"
    EIndex(base, args, _) =>
      "\{atom_src(base)}[\{join_str(args.map(expr_to_src), ",")}]"
    EProperty(base, prop, _) => "\{atom_src(base)}.\{prop}"
    EArrow(params, body, _) =>
      "\{join_str(params, ",")} -> \{atom_src(body)}"
    ETable(_, _) => "table[...]"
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
    EArrow(_, _, _) => "(\{expr_to_src(e)})"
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

///|
/// 数值与名称组合读法的结构化解释(预览/补全/表格共享同一解析结果)。
/// read_as: "unit"(数量写法,数值 空格 单位)| "variable"(隐式乘法引用变量)
/// | "explicit_unit"(@m 显式单位)。read_as=variable 时 unit_text/dim_key 为空。
pub(all) struct NameRead {
  name : String
  read_as : String
  unit_text : String
  dim_key : String
  line : Int32
  col_start : Int32
  col_end : Int32
}

///|
/// 静态分析源文中每个「数值 + 名称」相邻位置的读法。
/// UI 存在同名绑定时可据此给出解释与一键改写(如 2 m → 2*m);本接口
/// 不读环境,绑定冲突由调用方结合自身作用域判断。
pub fn analyze_number_names(
  cell : String,
  src : String,
) -> Result[Array[NameRead], Diagnostic] {
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let out : Array[NameRead] = []
      let n = toks.length()
      let mut i = 0
      while i < n {
        let t = toks[i]
        let mut is_num = false
        match t.tok {
          TInt(_, _) => is_num = true
          TReal(_, _) => is_num = true
          _ => ()
        }
        if is_num && i + 1 < n {
          let nt = toks[i + 1]
          match nt.tok {
            TIdent(nm, marker) => {
              if !marker && is_known_unit(nm) {
                let atoms = [UnitAtom::{ name: nm, power: 1, }]
                let dk = match unit_dim_key(atoms) {
                  Ok(k) => k
                  Err(_) => ""
                }
                out.push({
                  name: nm,
                  read_as: "unit",
                  unit_text: unit_display(atoms),
                  dim_key: dk,
                  line: nt.line,
                  col_start: nt.col_start,
                  col_end: nt.col_end,
                })
              } else {
                out.push({
                  name: nm,
                  read_as: "variable",
                  unit_text: "",
                  dim_key: "",
                  line: nt.line,
                  col_start: nt.col_start,
                  col_end: nt.col_end,
                })
              }
            }
            TAt => {
              // 显式单位 @un
              if i + 2 < n {
                let ut = toks[i + 2]
                match ut.tok {
                  TIdent(un, m2) => {
                    if !m2 && is_known_unit(un) {
                      let atoms = [UnitAtom::{ name: un, power: 1, }]
                      let dk = match unit_dim_key(atoms) {
                        Ok(k) => k
                        Err(_) => ""
                      }
                      out.push({
                        name: un,
                        read_as: "explicit_unit",
                        unit_text: unit_display(atoms),
                        dim_key: dk,
                        line: ut.line,
                        col_start: ut.col_start,
                        col_end: ut.col_end,
                      })
                    }
                  }
                  _ => ()
                }
              }
            }
            _ => ()
          }
        }
        i += 1
      }
      Ok(out)
    }
  }
}
