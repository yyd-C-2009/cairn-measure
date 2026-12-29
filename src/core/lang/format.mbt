// R2.2 列表赋值格式化:仅处理合法的 `name = {…}` 列表赋值。
// 定位与切分使用词法 token 的嵌套深度(注释/字符串已由 lexer 跳过),
// 并用 parse_cell_source 的 SAssign/EArray AST 校验合法性;绝不按逗号 split 源码。
// 短列表规范为 `name = {1, 2, 3}`;超过 88 列按完整元素换行、缩进两空格、
// 闭括号对齐并递归嵌套列表。数字原文/单位/字符串/注释均来自原切片。

///|
priv struct FmtElem {
  raw : String
}

///|
fn fmt_has_comment(s : String) -> Bool {
  let mut in_str = false
  let mut esc = false
  for i in 0..<s.length() {
    let c = s[i].to_int()
    if in_str {
      if esc {
        esc = false
      } else if c == 0x5C {
        esc = true
      } else if c == 0x22 {
        in_str = false
      }
    } else if c == 0x22 {
      in_str = true
    } else if c == 0x23 {
      return true
    }
  }
  false
}

///|
fn fmt_last_line_len(s : String) -> Int32 {
  let mut start = 0
  for i in 0..<s.length() {
    if s[i].to_int() == 0x0A {
      start = i + 1
    }
  }
  s.length() - start
}

///|
fn fmt_trim_right(s : String) -> String {
  let mut n = s.length()
  while n > 0 {
    let c = s[n - 1].to_int()
    if c == 0x20 || c == 0x09 || c == 0x0A || c == 0x0D {
      n -= 1
    } else {
      break
    }
  }
  s[:n].to_owned()
}

///|
fn fmt_indent_multiline(s : String, indent : String) -> String {
  if !s.contains("\n") {
    return s
  }
  let parts = s.split("\n")
  let out : Array[String] = []
  let mut first = true
  for p in parts {
    if first {
      out.push(p.to_owned())
      first = false
    } else {
      out.push(indent + p.trim().to_owned())
    }
  }
  out.join("\n")
}

///|
fn fmt_trailing_comment_pos(s : String) -> Int32 {
  let mut start = 0
  for i in 0..<s.length() {
    if s[i].to_int() == 0x0A {
      start = i + 1
    }
  }
  let mut in_str = false
  let mut esc = false
  for i in start..<s.length() {
    let c = s[i].to_int()
    if in_str {
      if esc {
        esc = false
      } else if c == 0x5C {
        esc = true
      } else if c == 0x22 {
        in_str = false
      }
    } else if c == 0x22 {
      in_str = true
    } else if c == 0x23 {
      return i
    }
  }
  -1
}

///|
fn fmt_append_comma(s : String) -> String {
  let pos = fmt_trailing_comment_pos(s)
  if pos >= 0 {
    let code = fmt_trim_right(s[:pos].to_owned())
    if code == "" {
      return s
    }
    return code + ", " + s[pos:].to_owned()
  }
  s + ","
}

///|
fn fmt_find_matching_brace(tokens : Array[Token], open_idx : Int32) -> Int32 {
  let mut depth = 0
  for i in open_idx..<tokens.length() {
    match tokens[i].tok {
      TBraceL => depth += 1
      TBraceR => {
        depth -= 1
        if depth == 0 {
          return i
        }
      }
      _ => ()
    }
  }
  -1
}

///|
fn fmt_group_from_tokens(
  src : String,
  tokens : Array[Token],
  open_idx : Int32,
  close_idx : Int32,
  base_col : Int32,
  indent : String,
) -> String {
  let elems : Array[FmtElem] = []
  let mut depth = 0
  let mut seg_start = tokens[open_idx].u_end
  for i in (open_idx + 1)..<close_idx {
    match tokens[i].tok {
      TBraceL | TLPar | TLBrk => depth += 1
      TBraceR | TRPar | TRBrk => depth -= 1
      TComma =>
        if depth == 0 {
          elems.push({ raw: src[seg_start:tokens[i].u_start].to_owned() })
          seg_start = tokens[i].u_end
        }
      _ => ()
    }
  }
  let last_raw = src[seg_start:tokens[close_idx].u_start].to_owned()
  if last_raw.trim() != "" || elems.length() > 0 {
    elems.push({ raw: last_raw })
  }
  if elems.length() == 0 {
    // 空列表若带注释,保留原文避免丢注释;否则规范为 {}。
    if fmt_has_comment(src[tokens[open_idx].u_start:tokens[close_idx].u_end].to_owned()) {
      return src[tokens[open_idx].u_start:tokens[close_idx].u_end].to_owned()
    }
    return "{}"
  }
  let elem_indent = indent + "  "
  let elem_base = indent.length() + 2
  // 先尝试单行短列表:任一元素含注释或换行时不压缩,避免破坏注释位置。
  let mut has_comment_or_nl = false
  for e in elems {
    if fmt_has_comment(e.raw) || e.raw.contains("\n") {
      has_comment_or_nl = true
    }
  }
  let compact_parts : Array[String] = []
  let mut compact_ok = !has_comment_or_nl
  for e in elems {
    let t = e.raw.trim().to_owned()
    if t == "" || t.contains("\n") {
      compact_ok = false
    }
    let formatted = fmt_format_element(t, base_col + 1, indent)
    if formatted.contains("\n") {
      compact_ok = false
    }
    compact_parts.push(formatted)
  }
  if compact_ok {
    let sb = StringBuilder()
    sb.write_string("{")
    for i, p in compact_parts {
      if i > 0 {
        sb.write_string(", ")
      }
      sb.write_string(p)
    }
    sb.write_string("}")
    let short = sb.to_string()
    if base_col + short.length() <= 88 {
      return short
    }
  }
  // 长列表:每个完整元素一行,两个空格缩进,闭括号与组起始行缩进对齐。
  let out = StringBuilder()
  out.write_string("{\n")
  for i, e in elems {
    let t = e.raw.trim().to_owned()
    let one = fmt_format_element(t, elem_base, elem_indent)
    out.write_string(elem_indent)
    if i + 1 < elems.length() {
      out.write_string(fmt_append_comma(one))
    } else {
      out.write_string(one)
    }
    out.write_string("\n")
  }
  out.write_string(indent)
  out.write_string("}")
  out.to_string()
}

///|
fn fmt_format_element(raw : String, base_col : Int32, indent : String) -> String {
  let t = raw.trim().to_owned()
  if t == "" {
    return t
  }
  if !fmt_has_comment(t) &&
    t.length() >= 2 &&
    t[0] == '{' &&
    t[t.length() - 1] == '}' {
    match lex_source("format", t) {
      Ok(tokens) =>
        if tokens.length() >= 2 && tokens[0].tok is TBraceL {
          let close = fmt_find_matching_brace(tokens, 0)
          if close == tokens.length() - 2 && tokens[close + 1].tok is TEof {
            return fmt_group_from_tokens(t, tokens, 0, close, base_col, indent)
          }
        }
      Err(_) => ()
    }
  }
  fmt_indent_multiline(t, indent)
}

///|
/// 供协议/界面调用:返回 (格式化后源码, 是否发生变化)。
/// 解析失败、非列表赋值或不认识的形状一律原样返回。
pub fn r2_format_cell_source(src : String) -> (String, Bool) {
  let (name, item_count) = match parse_cell_source("format", src) {
    Ok(Some(SAssign(n, expr, _))) =>
      match strip_group(expr) {
        EArray(items, _) => (n, items.length())
        _ => return (src, false)
      }
    _ => return (src, false)
  }
  let tokens = match lex_source("format", src) {
    Ok(t) => t
    Err(_) => return (src, false)
  }
  if tokens.length() < 4 {
    return (src, false)
  }
  match tokens[0].tok {
    TIdent(lhs, false) =>
      if lhs != name || !(tokens[1].tok is TEq) || !(tokens[2].tok is TBraceL) {
        return (src, false)
      }
    _ => return (src, false)
  }
  let close = fmt_find_matching_brace(tokens, 2)
  if close < 0 || close + 1 >= tokens.length() || !(tokens[close + 1].tok is TEof) {
    return (src, false)
  }
  // 校验 token 顶层元素数量与 AST EArray 项数一致,防止形状漂移。
  let mut comma_count = 0
  let mut depth = 0
  for i in 3..<close {
    match tokens[i].tok {
      TBraceL | TLPar | TLBrk => depth += 1
      TBraceR | TRPar | TRBrk => depth -= 1
      TComma =>
        if depth == 0 {
          comma_count += 1
        }
      _ => ()
    }
  }
  if item_count == 0 {
    if comma_count != 0 {
      return (src, false)
    }
  } else if comma_count + 1 != item_count {
    return (src, false)
  }
  let prefix = src[:tokens[0].u_start].to_owned()
  let tail = src[tokens[close].u_end:].to_owned()
  let base_col = fmt_last_line_len(prefix) + name.length() + 3
  let group = fmt_group_from_tokens(src, tokens, 2, close, base_col, "")
  let result = prefix + name + " = " + group + tail
  (result, result != src)
}
