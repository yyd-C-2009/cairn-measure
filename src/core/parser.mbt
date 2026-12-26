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
  ascii_eq_ci(s, "solve") ||
  ascii_eq_ci(s, "each") ||
  ascii_eq_ci(s, "sqrt") ||
  ascii_eq_ci(s, "sin") ||
  ascii_eq_ci(s, "cos")
}

///|
/// 保留名分类(主代理裁决 2026-12-26):仅内置名 pi、solve、each、sqrt、
/// sin、cos(ASCII 大小写不敏感)保留不可定义;单位名(m cm mm kg g s ms)
/// 不是保留名,单位只在「数值后空格」上下文按单位解析,作为标识符
/// (赋值名、形参、自由变量、公式名)一律允许。
fn reserved_kind(s : String) -> String? {
  if is_builtin_func_name(s) {
    Some("内置")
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
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = { toks, pos: 0, cell, measure_node: 0, }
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
  match lex_source(cell, src) {
    Err(d) => Err(d)
    Ok(toks) => {
      let p : PSt = { toks, pos: 0, cell, measure_node: 0, }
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
/// 表达式入口(等式层)。allow_eq 仅在 solve 第一实参为 true。
fn parse_expr(p : PSt, allow_eq : Bool) -> Result[Expr, Diagnostic] {
  match parse_range(p) {
    Err(d) => Err(d)
    Ok(lv) => {
      let t = p_peek(p)
      if t.tok is TEqEq {
        if !allow_eq {
          return Err(
            p_diag_tok(
              p, "syntax", t, "== 只能出现在 solve 的第一参数中", "",
            ),
          )
        }
        let _ = p_next(p)
        match parse_range(p) {
          Err(d) => Err(d)
          Ok(r) =>
            Ok(
              EEq(lv, r, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
        }
      } else {
        Ok(lv)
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
        let op = if t.tok is TStar {
          "*"
        } else if t.tok is TSlash {
          "/"
        } else {
          return Ok(l)
        }
        let _ = p_next(p)
        match parse_unary(p) {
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
      let t = p_peek(p)
      if t.tok is TLBrk {
        Err(p_diag_tok(p, "syntax", t, "不支持连续调用或索引", ""))
      } else if t.tok is TLPar {
        Err(
          p_diag_tok(p, "syntax", t, "不支持隐式乘法,请写显式 *", ""),
        )
      } else {
        Ok(e)
      }
    }
  }
}

///|
fn parse_primary(p : PSt) -> Result[Expr, Diagnostic] {
  let t = p_next(p)
  match t.tok {
    TInt(v, txt) => after_number(p, t, v.to_double(), txt, true)
    TReal(v, txt) => after_number(p, t, v, txt, false)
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
      let t2 = p_peek(p)
      if t2.tok is TLBrk {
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
      // 数值后跟名称:必须是已知单位(需要空格)
      if umarker {
        return Err(
          p_diag_tok(p, "syntax", nt, "单位名不能带形参标记", ""),
        )
      }
      if !nt.gap {
        return Err(
          p_diag_tok(
            p, "syntax", nt, "数值与单位之间需要空格,试试 2 cm", "",
          ),
        )
      }
      if !is_known_unit(uname) {
        return Err(unknown_unit_diag(p, nt, uname))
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
    _ =>
      // 普通字面量(整数/实数)
      if is_int {
        match parse_int_text(center_text) {
          Some(iv) =>
            Ok(
              ELitInt(iv, center_text, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
          None =>
            // 理论不可达:整数路径已在词法层保证
            Ok(
              ELitReal(center, center_text, {
                line: t.line,
                col_start: t.col_start,
                col_end: t.col_end,
              }),
            )
        }
      } else {
        Ok(
          ELitReal(center, center_text, {
            line: t.line,
            col_start: t.col_start,
            col_end: t.col_end,
          }),
        )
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
/// 若下一个 token 是"空格 + 已知单位"则解析单位;否则不动并返回 None。
fn try_parse_unit(p : PSt) -> Result[Array[UnitAtom]?, Diagnostic] {
  let t = p_peek(p)
  match t.tok {
    TIdent(uname, umarker) => {
      if umarker {
        return Err(
          p_diag_tok(p, "syntax", t, "单位名不能带形参标记", ""),
        )
      }
      if !t.gap {
        return Err(
          p_diag_tok(
            p, "syntax", t, "数值与单位之间需要空格,试试 2 cm", "",
          ),
        )
      }
      if !is_known_unit(uname) {
        return Err(unknown_unit_diag(p, t, uname))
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
  let _ = p_next(p) // [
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
    let allow = is_solve && args.length() == 0
    match parse_expr(p, allow) {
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

///|
/// 单位表达式独立解析(convert 的目标单位复用)。错误以字符串返回。
pub fn parse_unit_atoms(text : String) -> Result[Array[UnitAtom], String] {
  match lex_source("-", text) {
    Err(d) => Err(d.message)
    Ok(toks) => {
      let p : PSt = { toks, pos: 0, cell: "-", measure_node: 0, }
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
