// 共享文本/样式常量:LaTeX 转义与控制字符归一化、图表默认调色板。
// lang(tables/curves/types)与 export 共用这一份实现,避免两处转义规则/调色板漂移。

///|
/// 用户文本归一化:CR/LF/TAB → 空格,去掉其它 C0 控制字符(保留代理对)。
pub fn normalize_text(s : String) -> String {
  let b = StringBuilder()
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < n {
      b.write_string(s[i:i + 2].to_owned())
      i += 2
      continue
    }
    if u == 0x0A || u == 0x0D || u == 0x09 {
      b.write_string(" ")
    } else if u >= 0x20 && u != 0x7F {
      b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.to_string()
}

///|
/// 文本 → LaTeX 文本模式安全内容(不改变换行/控制字符;调用方可先 normalize_text)。
/// 覆盖 \ { } $ & # ^ _ % ~ 及 < > |;绝不输出用户原始 TeX 命令。
pub fn tex_escape(s : String) -> String {
  let b = StringBuilder()
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < n {
      b.write_string(s[i:i + 2].to_owned())
      i += 2
      continue
    }
    match u {
      0x5C => b.write_string("\\textbackslash{}") // backslash
      0x25 => b.write_string("\\%")
      0x26 => b.write_string("\\&")
      0x5F => b.write_string("\\_")
      0x23 => b.write_string("\\#")
      0x7B => b.write_string("\\{")
      0x7D => b.write_string("\\}")
      0x7E => b.write_string("\\textasciitilde{}")
      0x5E => b.write_string("\\textasciicircum{}")
      0x24 => b.write_string("\\$")
      0x3C => b.write_string("\\textless{}")
      0x3E => b.write_string("\\textgreater{}")
      0x7C => b.write_string("\\textbar{}")
      _ => b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.to_string()
}

///|
/// 连续函数图层的默认调色板(按层序循环;前端 charts.mjs 的 CURVE_PALETTE 与此保持一致)。
pub fn curve_palette() -> Array[String] {
  [
    "#1f6feb", "#d97706", "#059669", "#7c3aed", "#db2777", "#0891b2", "#65a30d",
    "#ea580c",
  ]
}
