// A 负责:词法分析。列按 Unicode 码点从 1 计(MoonBit 字符串是 UTF-16,
// 这里按码元扫描并自行合并代理对,一个码点计一列)。
// ±(U+00B1)与 +/-(三个码元,中间无空格)都是一个词;.. 是一个词;
// 注释 # 到行尾;标识符以字母或汉字开头,后接字母/汉字/数字/内部下划线,
// 恰一个尾随下划线是形参标记(x_ → 名称 x + 标记),x__ 非法。
// R2 新增:&& || ! != < <= > >= -> @ . { } _ 与显式绝对值标记 l|| r||;
// 数值后的 e/E 只有在后跟(可选正负号的)数字时才是指数,否则结束数值交给
// 标识符(2e → 2*e)。u_start/u_end 记录码元偏移,供 table 源文切片。

///|
priv enum Tok {
  TInt(Int64, String) // 值、原文
  TReal(Double, String) // 值、原文
  TString(String) // R2.1 字符串字面量:仅用于 label["名", …] / ref["名"] 的标签名
  TIdent(String, Bool) // 名称(形参标记已剥离)、是否形参标记
  TPlus
  TMinus
  TStar
  TSlash
  TCaret
  TLPar
  TRPar
  TLBrk
  TRBrk
  TBraceL // {
  TBraceR // }
  TComma
  TDot // .
  TDotDot // ..
  TEqEq
  TEq
  TColonEq
  TColon // R4.0:单冒号(仅字典字面量 "key": value)
  TPm // ± 或 +/-
  TLess // <
  TLessEq // <=
  TGreater // >
  TGreaterEq // >=
  TBang // !
  TBangEq // !=
  TAmpAmp // &&
  TBarBar // ||
  TAbsOpen // l||
  TAbsClose // r||
  TArrow // ->
  TAt // @
  TDollar // R4.1 立即求值/冻结 $
  TSemicolon // R4.1 联合定义域分隔 ;
  TMissing // _
  TEof
}

///|
priv struct Token {
  tok : Tok
  line : Int32
  col_start : Int32
  col_end : Int32
  gap : Bool // 与上一个 token 之间隔有空白或注释
  u_start : Int32 // 码元起点(源文切片用)
  u_end : Int32 // 码元终点
}

///|
priv struct LexSt {
  src : String
  len : Int32
  mut pos : Int32 // 码元下标
  mut line : Int32
  mut col : Int32 // 码点列
}

///|
/// 10 的幂表:1.0e0..1e22 在双精度下都精确,用于数字字面量按位缩放。
let tens_power : Array[Double] = [
  1.0e0, 1.0e1, 1.0e2, 1.0e3, 1.0e4, 1.0e5, 1.0e6, 1.0e7, 1.0e8, 1.0e9, 1.0e10, 1.0e11,
  1.0e12, 1.0e13, 1.0e14, 1.0e15, 1.0e16, 1.0e17, 1.0e18, 1.0e19, 1.0e20, 1.0e21,
  1.0e22,
]

///|
fn scale10(m : Double, e : Int32) -> Double {
  // m × 10^e;分块乘 1.0e22(精确)以减少累计误差;结果可能为 Inf/0
  let mut v = m
  let mut k = e
  while k >= 22 {
    v = v * 1.0e22
    k -= 22
  }
  while k <= -22 {
    v = v / 1.0e22
    k += 22
  }
  if k >= 0 {
    v * tens_power[k]
  } else {
    v / tens_power[0 - k]
  }
}

///|
fn lex_unit_at(st : LexSt, i : Int32) -> Int32 {
  // 下标 i 处的码元;越界返回 -1
  if i < 0 || i >= st.len {
    -1
  } else {
    st.src[i].to_int()
  }
}

///|
fn lex_cp_width(cp : Int32) -> Int32 {
  if cp > 0xFFFF {
    2
  } else {
    1
  }
}

///|
fn lex_peek_cp(st : LexSt) -> Int32 {
  // 位置 pos 处的完整码点(合并代理对);结尾返回 -1
  let u = lex_unit_at(st, st.pos)
  if u < 0 {
    return -1
  }
  if u >= 0xD800 && u <= 0xDBFF {
    let v = lex_unit_at(st, st.pos + 1)
    if v >= 0xDC00 && v <= 0xDFFF {
      return 0x10000 + ((u - 0xD800) << 10) + (v - 0xDC00)
    }
  }
  u
}

///|
fn lex_next_cp(st : LexSt) -> Int32 {
  // 消费一个码点(1 或 2 个码元),列加 1
  let cp = lex_peek_cp(st)
  if cp >= 0 {
    st.pos += lex_cp_width(cp)
    st.col += 1
  }
  cp
}

///|
fn cp_is_digit(cp : Int32) -> Bool {
  cp >= 0x30 && cp <= 0x39
}

///|
fn cp_is_ascii_letter(cp : Int32) -> Bool {
  (cp >= 0x41 && cp <= 0x5A) || (cp >= 0x61 && cp <= 0x7A)
}

///|
fn cp_is_space(cp : Int32) -> Bool {
  cp == 0x20 ||
  cp == 0x09 ||
  cp == 0x0A ||
  cp == 0x0D ||
  cp == 0x0B ||
  cp == 0x0C ||
  cp == 0xA0 ||
  cp == 0x3000 // 空白字符
}

///|
fn cp_is_symbol_blacklisted(cp : Int32) -> Bool {
  // 常见全角标点与数学符号不作为标识符字符,给出"非法字符"更友好
  match cp {
    0xB1
    // ±(单独处理)
    | 0xD7
    // ×
    | 0xF7
    // ÷
    | 0x2013
    | 0x2014
    // 破折号
    | 0x2018
    | 0x2019
    | 0x201C
    | 0x201D
    // 引号
    | 0x2026
    // …
    | 0x3001
    | 0x3002
    // 顿号句号
    | 0xFF01
    | 0xFF08
    | 0xFF09
    | 0xFF0A
    | 0xFF0B
    | 0xFF0C
    | 0xFF0D
    | 0xFF0F
    | 0xFF1A
    | 0xFF1B
    | 0xFF1D
    | 0xFF1F
    | 0xFF5E => true
    _ => false
  }
}

///|
fn cp_is_ident_start(cp : Int32) -> Bool {
  cp_is_ascii_letter(cp) ||
  (cp >= 0x80 && !cp_is_symbol_blacklisted(cp) && !cp_is_space(cp))
}

///|
fn cp_is_ident_cont(cp : Int32) -> Bool {
  cp_is_ident_start(cp) || cp_is_digit(cp) || cp == 0x5F
}

///|
fn lex_diag(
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
fn lex_source(cell : String, src : String) -> Result[Array[Token], Diagnostic] {
  let st : LexSt = { src, len: src.length(), pos: 0, line: 1, col: 1, }
  let toks : Array[Token] = []
  while true {
    // 跳过空白与注释,记录 gap
    let mut gap = false
    while true {
      let cp = lex_peek_cp(st)
      if cp < 0 {
        break
      }
      if cp_is_space(cp) {
        if cp == 0x0A {
          st.pos += 1
          st.line += 1
          st.col = 1
        } else {
          let _ = lex_next_cp(st)
        }
        gap = true
        continue
      }
      if cp == 0x23 {
        // '#' 注释到行尾(不消费换行,交给空白处理)
        gap = true
        while true {
          let u = lex_unit_at(st, st.pos)
          if u < 0 || u == 0x0A {
            break
          }
          st.pos += 1
        }
        continue
      }
      break
    }
    let tl = st.line
    let tc = st.col
    let us = st.pos
    let cp = lex_peek_cp(st)
    if cp < 0 {
      toks.push({
        tok: TEof,
        line: tl,
        col_start: tc,
        col_end: tc,
        gap,
        u_start: us,
        u_end: us,
      })
      break
    }
    if cp_is_digit(cp) {
      match lex_number(st, cell) {
        Err(d) => return Err(d)
        Ok(tk) =>
          toks.push({
            tok: tk,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
      }
      continue
    }
    if cp_is_ident_start(cp) {
      match lex_ident(st, cell, tl, tc, gap, us) {
        Err(d) => return Err(d)
        Ok(tk) => toks.push(tk)
      }
      continue
    }
    if cp == 0x22 {
      // R2.1 字符串字面量(双引号;支持 \" \\ \n \t \r 转义)
      match lex_string(st, cell, tl, tc) {
        Err(d) => return Err(d)
        Ok(s) =>
          toks.push({
            tok: TString(s),
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
      }
      continue
    }
    // 符号
    match cp {
      0x2B =>
        // '+' 或 '+/-'
        if lex_unit_at(st, st.pos + 1) == 0x2F &&
          lex_unit_at(st, st.pos + 2) == 0x2D {
          st.pos += 3
          st.col += 3
          toks.push({
            tok: TPm,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TPlus,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      0x2D => {
        // '-' 或 '->'
        if lex_unit_at(st, st.pos + 1) == 0x3E {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TArrow,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TMinus,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      }
      0x2A => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TStar,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x2F => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TSlash,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x5E => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TCaret,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x28 => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TLPar,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x29 => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TRPar,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x5B => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TLBrk,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x5D => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TRBrk,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x7B => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TBraceL,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x7D => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TBraceR,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x2C => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TComma,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x2E =>
        // '.' 或 '..'
        if lex_unit_at(st, st.pos + 1) == 0x2E {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TDotDot,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TDot,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      0x3C => {
        // '<' 或 '<='
        if lex_unit_at(st, st.pos + 1) == 0x3D {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TLessEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TLess,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      }
      0x3E => {
        // '>' 或 '>='
        if lex_unit_at(st, st.pos + 1) == 0x3D {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TGreaterEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TGreater,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      }
      0x21 => {
        // '!' 或 '!='(!= 优先于 !)
        if lex_unit_at(st, st.pos + 1) == 0x3D {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TBangEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TBang,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      }
      0x26 => {
        // '&&';单个 & 非法
        if lex_unit_at(st, st.pos + 1) == 0x26 {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TAmpAmp,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          return Err(
            lex_diag(
              cell,
              "syntax",
              tl,
              tc,
              tc + 1,
              "非法字符 &(逻辑与写作 &&,或用 and)",
              "",
            ),
          )
        }
      }
      0x7C => {
        // '||';单个 | 非法(绝对值用 ||...|| 或 l||...r||)
        if lex_unit_at(st, st.pos + 1) == 0x7C {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TBarBar,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          return Err(
            lex_diag(
              cell,
              "syntax",
              tl,
              tc,
              tc + 1,
              "非法字符 |(逻辑或写作 ||,绝对值写作 ||x||)",
              "",
            ),
          )
        }
      }
      0x24 => {
        // R4.1 立即求值/冻结 $
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TDollar,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x3B => {
        // R4.1 联合定义域分隔 ;
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TSemicolon,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x40 => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TAt,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x3D =>
        // '=' 或 '=='
        if lex_unit_at(st, st.pos + 1) == 0x3D {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TEqEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      0x3A =>
        // ':=' 或 R4.0 单冒号(字典键分隔)
        if lex_unit_at(st, st.pos + 1) == 0x3D {
          st.pos += 2
          st.col += 2
          toks.push({
            tok: TColonEq,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        } else {
          st.pos += 1
          st.col += 1
          toks.push({
            tok: TColon,
            line: tl,
            col_start: tc,
            col_end: st.col,
            gap,
            u_start: us,
            u_end: st.pos,
          })
        }
      0xB1 => {
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TPm,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      0x5F => {
        // '_' 单独出现是显式缺测;后跟名称字符仍是"下划线开头"错误
        let nxt = lex_unit_at(st, st.pos + 1)
        if cp_is_ident_cont(nxt) {
          return Err(
            lex_diag(
              cell,
              "syntax",
              tl,
              tc,
              tc + 1,
              "下划线不能作为名称开头;形参要写成 name_,缺测写作 _",
              "",
            ),
          )
        }
        st.pos += 1
        st.col += 1
        toks.push({
          tok: TMissing,
          line: tl,
          col_start: tc,
          col_end: st.col,
          gap,
          u_start: us,
          u_end: st.pos,
        })
      }
      _ => {
        let w = lex_cp_width(cp)
        let shown = st.src[st.pos:st.pos + w]
        return Err(
          lex_diag(cell, "syntax", tl, tc, tc + w, "非法字符:\{shown}", ""),
        )
      }
    }
  }
  Ok(toks)
}

///|
/// R2.1 字符串字面量:双引号包裹;标签名/引用名不允许跨行。
/// 支持 \" \\ \n \t \r;其它转义报语法错误。列按码点计。
fn lex_string(
  st : LexSt,
  cell : String,
  tl : Int32,
  tc : Int32,
) -> Result[String, Diagnostic] {
  // 调用时 st.pos 指向开引号
  st.pos += 1
  st.col += 1
  let b = StringBuilder()
  while true {
    let cp = lex_peek_cp(st)
    if cp < 0 {
      return Err(
        lex_diag(
          cell,
          "syntax",
          tl,
          tc,
          st.col,
          "字符串缺少结束引号",
          "标签名写在双引号里,如 label[\"obs\", 表达式] 或 ref[\"obs\"]",
        ),
      )
    }
    if cp == 0x22 {
      st.pos += 1
      st.col += 1
      return Ok(b.to_string())
    }
    if cp == 0x0A || cp == 0x0D {
      return Err(
        lex_diag(
          cell,
          "syntax",
          tl,
          tc,
          st.col,
          "字符串不能跨行",
          "标签名不能包含换行;请把名称写在一行内",
        ),
      )
    }
    if cp == 0x5C {
      // 反斜杠转义
      st.pos += 1
      st.col += 1
      let esc = lex_peek_cp(st)
      if esc < 0 {
        return Err(
          lex_diag(
            cell,
            "syntax",
            tl,
            tc,
            st.col,
            "字符串缺少结束引号",
            "",
          ),
        )
      }
      let ch = match esc {
        0x22 => "\""
        0x5C => "\\"
        0x6E => "\n"
        0x74 => "\t"
        0x72 => "\r"
        _ =>
          return Err(
            lex_diag(
              cell,
              "syntax",
              tl,
              tc,
              st.col + 1,
              "不支持的字符串转义:\"\\" +
              st.src[st.pos:st.pos + lex_cp_width(esc)].to_owned() +
              "\"",
              "可用转义:\\\" \\\\ \\n \\t \\r;标签名通常不需要转义",
            ),
          )
      }
      b.write_string(ch)
      st.pos += lex_cp_width(esc)
      st.col += 1
      continue
    }
    let w = lex_cp_width(cp)
    b.write_string(st.src[st.pos:st.pos + w].to_owned())
    st.pos += w
    st.col += 1
  }
  Ok("")
}

///|
fn lex_number(st : LexSt, cell : String) -> Result[Tok, Diagnostic] {
  // 已知当前位置是数字。整数部分;之后可能是 .小数 或 e/E 指数。
  // mant_i 精确累计整数位(供 ≤15 位的实数与整数路径),mant_d 供长数字。
  // R2:e/E 只有在后跟(可选正负号的)数字时才是指数,否则结束数值,
  // 让 e 成为普通标识符(2e → 2*e)。
  let start = st.pos
  let mut mant_i : Int64 = 0L
  let mut mant_d : Double = 0.0
  let mut ndig = 0
  let mut int_ovf = false
  while true {
    let cp = lex_peek_cp(st)
    if !cp_is_digit(cp) {
      break
    }
    let d = (cp - 0x30).to_int64()
    ndig += 1
    if !int_ovf {
      if mant_i > (9223372036854775807L - d) / 10L {
        int_ovf = true
      } else {
        mant_i = mant_i * 10L + d
      }
    }
    mant_d = mant_d * 10.0 + d.to_double()
    let _ = lex_next_cp(st)
  }
  let mut has_frac = false
  let mut frac_len = 0
  if lex_peek_cp(st) == 0x2E {
    // '.':后跟数字 → 小数;后跟 '.' → 停下交给 '..';否则报错
    let nxt = lex_unit_at(st, st.pos + 1)
    if nxt == 0x2E {
      // 整数结束
    } else if nxt >= 0x30 && nxt <= 0x39 {
      has_frac = true
      st.pos += 1
      st.col += 1
      while true {
        let cp = lex_peek_cp(st)
        if !cp_is_digit(cp) {
          break
        }
        let d = (cp - 0x30).to_int64()
        ndig += 1
        frac_len += 1
        if !int_ovf {
          if mant_i > (9223372036854775807L - d) / 10L {
            int_ovf = true
          } else {
            mant_i = mant_i * 10L + d
          }
        }
        mant_d = mant_d * 10.0 + d.to_double()
        let _ = lex_next_cp(st)
      }
    } else {
      return Err(
        lex_diag(
          cell,
          "syntax",
          st.line,
          st.col,
          st.col + 1,
          "小数点后需要数字",
          "",
        ),
      )
    }
  }
  // 指数
  let mut exp_val : Int32 = 0
  let mut has_exp = false
  let ecp = lex_peek_cp(st)
  if ecp == 0x65 || ecp == 0x45 {
    // 'e' / 'E'
    let mut k = 1
    let mut sign = 1
    let u1 = lex_unit_at(st, st.pos + 1)
    if u1 == 0x2B || u1 == 0x2D {
      k = 2
      if u1 == 0x2D {
        sign = -1
      }
    }
    let d1 = lex_unit_at(st, st.pos + k)
    if d1 >= 0x30 && d1 <= 0x39 {
      has_exp = true
      st.pos += k
      st.col += k
      let mut ev : Int32 = 0
      while true {
        let cp = lex_peek_cp(st)
        if !cp_is_digit(cp) {
          break
        }
        if ev < 1000000 {
          ev = ev * 10 + (cp - 0x30)
        }
        let _ = lex_next_cp(st)
      }
      exp_val = sign * ev
    }
    // 否则不消费 e:交给标识符(2e → 2*e,不破坏 1e-3)
  }
  let text = st.src[start:st.pos].to_owned()
  if !has_frac && !has_exp {
    if int_ovf {
      return Err(
        lex_diag(
          cell,
          "domain",
          st.line,
          st.col - text.length(),
          st.col,
          "整数字面量超出 64 位整数范围",
          "",
        ),
      )
    }
    return Ok(TInt(mant_i, text))
  }
  // 实数:≤15 位有效数字用精确整数转换,否则用双精度累计值
  let m = if ndig <= 15 && !int_ovf { mant_i.to_double() } else { mant_d }
  let v = scale10(m, exp_val - frac_len)
  if v.is_nan() || v.is_inf() {
    return Err(
      lex_diag(
        cell,
        "domain",
        st.line,
        st.col - text.length(),
        st.col,
        "实数字面量超出范围",
        "",
      ),
    )
  }
  Ok(TReal(v, text))
}

///|
fn lex_ident(
  st : LexSt,
  cell : String,
  tl : Int32,
  tc : Int32,
  gap : Bool,
  us : Int32,
) -> Result[Token, Diagnostic] {
  let start = st.pos
  while true {
    let cp = lex_peek_cp(st)
    if cp < 0 {
      break
    }
    if cp_is_ident_cont(cp) {
      let _ = lex_next_cp(st)
    } else {
      break
    }
  }
  let text = st.src[start:st.pos].to_owned()
  // 数尾随下划线(码元)
  let mut end = st.pos
  while end > start && st.src[end - 1].to_int() == 0x5F {
    end -= 1
  }
  let trail = st.pos - end
  if trail == 0 {
    // R2:显式绝对值标记 l|| / r||(标识符恰为 l/r 且紧邻 ||,无空格)
    if (text == "l" || text == "r") &&
      lex_unit_at(st, st.pos) == 0x7C &&
      lex_unit_at(st, st.pos + 1) == 0x7C {
      let open = text == "l"
      st.pos += 2
      st.col += 2
      return Ok({
        tok: if open { TAbsOpen } else { TAbsClose },
        line: tl,
        col_start: tc,
        col_end: st.col,
        gap,
        u_start: us,
        u_end: st.pos,
      })
    }
    Ok({
      tok: TIdent(text, false),
      line: tl,
      col_start: tc,
      col_end: st.col,
      gap,
      u_start: us,
      u_end: st.pos,
    })
  } else if trail == 1 {
    Ok({
      tok: TIdent(st.src[start:end].to_owned(), true),
      line: tl,
      col_start: tc,
      col_end: st.col,
      gap,
      u_start: us,
      u_end: st.pos,
    })
  } else {
    Err(
      lex_diag(
        cell,
        "syntax",
        tl,
        tc,
        st.col,
        "形参标记只能有一个尾随下划线:x__ 非法,试试 x_",
        "",
      ),
    )
  }
}
