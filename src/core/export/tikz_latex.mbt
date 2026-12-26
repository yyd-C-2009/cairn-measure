// R2.1 导出核心(Agent B):figure export model → TikZ / snippet / standalone,
// report model → 整篇 LaTeX(ctexart+article)。协议封装见 r2_export_protocol.mbt。
//
// 设计要点(详见 devlog/R2.1-B.md 与 docs/R2.1-CONTRACT.md §7):
//   - 所有用户文本都经 rx_escape(r2_tex_escape + 控制字符归一化)转义,用户公式
//     永远不进 TeX;TikZ 只写经格式化/白名单化的数字、颜色、marker、线型。
//   - 坐标来自模型(已由 JS 预览模型给出),不重新采样;非有限/非法点跳过,
//     曲线在非法点处断开,每段一个 \addplot;图例只在每条曲线第一段写一次。
//   - 图/表 key 为 ASCII 安全键;显式 refs.key 胜出,否则由 labelId/cellId 的
//     FNV-1a-32 十六进制生成;文档内重复的 \label 会加后缀并记 warning。
//   - 引用:\ref 只指向本文件确实生成 \label 的图/表;未包含时仍写 \ref 并列入
//     unresolved(included:false),绝不编造编号;row/formula/result 用 \hyperref,
//     报告顶部为带 labelId/key 的这类目标生成 \phantomsection\label 锚点。
//   - caption 永远在 label 之前;中文(任一非 ASCII 字符)用 ctexart+XeLaTeX,
//     纯 ASCII 用 article+pdfLaTeX。hyperref 关闭 PDF bookmarks,避免用户文本
//     里的特殊字符在 PDF string 里产生 token 警告;目录与链接仍然可用。

// ======================= 基础小工具 =======================

///|
fn rx_err(code : String, message : String, hint : String) -> R2ExportError {
  { code: code, message: message, hint: hint }
}

///|
fn rx_finite(x : Double) -> Bool {
  x.is_finite() && !x.is_nan()
}

///|
fn rx_trim(s : String) -> String {
  s.trim().to_owned()
}

///|
/// 是否含任一非 ASCII 码元(UTF-16)。用于选择 ctexart/XeLaTeX 或 article/pdfLaTeX。
fn rx_has_non_ascii(s : String) -> Bool {
  let n = s.length()
  let mut i = 0
  while i < n {
    if s[i].to_int() > 0x7F {
      return true
    }
    i += 1
  }
  false
}

///|
fn rx_num_field(m : Map[String, @json.Json], key : String) -> Double? {
  match m.get(key) {
    Some(@json.Json::Number(d, ..)) => Some(d)
    _ => None
  }
}

///|
fn rx_json_str_or(m : Map[String, @json.Json], key : String, default : String) -> String {
  match m.get(key) {
    Some(@json.Json::String(s)) => s
    _ => default
  }
}

///|
/// 读取可选字符串字段:缺失 → "";类型不对 → 记 params 错误并返回 ""。
fn rx_read_str(
  m : Map[String, @json.Json],
  key : String,
  label : String,
  errs : Array[R2ExportError],
) -> String {
  match m.get(key) {
    None => ""
    Some(@json.Json::String(s)) => s
    Some(_) => {
      errs.push(
        rx_err(
          "params",
          label + " 必须是字符串",
          "字段 " + key + " 应为 JSON 字符串",
        ),
      )
      ""
    }
  }
}

///|
fn rx_read_bool(
  m : Map[String, @json.Json],
  key : String,
  default : Bool,
  label : String,
  errs : Array[R2ExportError],
) -> Bool {
  match m.get(key) {
    None => default
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    Some(_) => {
      errs.push(
        rx_err("params", label + " 必须是布尔值", "字段 " + key + " 应为 true/false"),
      )
      default
    }
  }
}

///|
/// 读取必填有限数值字段(缺失/非数值/NaN/Inf → params 错误)。
fn rx_req_num(
  m : Map[String, @json.Json],
  key : String,
  label : String,
  errs : Array[R2ExportError],
) -> Double {
  match m.get(key) {
    Some(@json.Json::Number(d, ..)) =>
      if rx_finite(d) {
        d
      } else {
        errs.push(
          rx_err(
            "params",
            label + " 必须是有限数值",
            "不能为 NaN/Inf;请传预览模型的轴限",
          ),
        )
        0.0
      }
    Some(_) => {
      errs.push(
        rx_err("params", label + " 必须是数值", "字段 " + key + " 应为 JSON number"),
      )
      0.0
    }
    None => {
      errs.push(
        rx_err(
          "params",
          "figure 缺少必填数值字段 " + key,
          "figure export model 需要有限的 xMin/xMax/yMin/yMax",
        ),
      )
      0.0
    }
  }
}

///|
/// 读取 warnings 字符串数组(非字符串项忽略)。
fn rx_read_warnings(m : Map[String, @json.Json], key : String) -> Array[String] {
  let out : Array[String] = []
  match m.get(key) {
    Some(@json.Json::Array(a)) =>
      for item in a {
        match item {
          @json.Json::String(s) => out.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

// ======================= 转义 / 数字 / 颜色 =======================

///|
/// 用户文本归一化:CR/LF/TAB → 空格,去掉其它 C0 控制字符(保留代理对)。
fn rx_normalize_text(s : String) -> String {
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
/// 用户文本 → LaTeX 文本模式安全内容。
/// 导出包保持独立(只依赖 @json),这里自带与表格导出相同的转义规则:
/// 反斜杠/大括号/$ & # ^ _ % ~ 及 < > |,先归一化换行与控制字符。
/// 输出中不含任何用户原始 TeX 命令。
fn rx_escape(s : String) -> String {
  let s = rx_normalize_text(s)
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
/// 纯 ASCII 字母的轴标签以数学斜体排(如 $t$);其它文本按文本模式转义,
/// 不把用户文本当公式。单位永远按文本转义,拼在 " / " 之后。
fn rx_axis_label(label : String, unit : String) -> String {
  if label.is_empty() && unit.is_empty() {
    return ""
  }
  let mut out = ""
  if !label.is_empty() {
    out = if rx_is_ascii_letters(label) {
      "$" + label + "$"
    } else {
      rx_escape(label)
    }
  }
  if !unit.is_empty() {
    let u = rx_escape(unit)
    out = if out.is_empty() {
      u
    } else {
      out + " / " + u
    }
  }
  out
}

///|
fn rx_is_ascii_letters(s : String) -> Bool {
  if s.is_empty() {
    return false
  }
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if !((u >= 0x41 && u <= 0x5A) || (u >= 0x61 && u <= 0x7A)) {
      return false
    }
    i += 1
  }
  true
}

///|
/// x 的十进制指数(仅用于有限非零值)。
fn rx_exp10(x : Double) -> Int {
  let mut ax = if x < 0.0 {
    -x
  } else {
    x
  }
  if ax == 0.0 {
    return 0
  }
  let mut e = 0
  while ax >= 10.0 {
    ax = ax / 10.0
    e += 1
  }
  while ax < 1.0 {
    ax = ax * 10.0
    e -= 1
  }
  e
}

///|
fn rx_pow10(n : Int) -> Double {
  let mut r = 1.0
  let mut k = 0
  let an = if n < 0 {
    -n
  } else {
    n
  }
  while k < an {
    r = r * 10.0
    k += 1
  }
  if n < 0 {
    1.0 / r
  } else {
    r
  }
}

///|
/// 非负数四舍五入到整数(用于 |x|<=1e12 的定点格式化,不溢出 Int64)。
fn rx_round_half(x : Double) -> Int64 {
  if x >= 0.0 {
    (x + 0.5).to_int64()
  } else {
    -((-x + 0.5).to_int64())
  }
}

///|
fn rx_trim_zeros(s : String) -> String {
  if !s.contains(".") {
    return s
  }
  let mut end = s.length()
  while end > 0 && s[end - 1].to_int() == 0x30 {
    end -= 1
  }
  if end > 0 && s[end - 1].to_int() == 0x2E {
    end -= 1
  }
  let out = s[0:end].to_owned()
  if out.is_empty() || out == "-" || out == "-0" {
    "0"
  } else {
    out
  }
}

///|
/// 非负有限数 → 固定 decimals 位小数(decimals 0..11,数值 < 1e12)。
fn rx_fixed_pos(a : Double, decimals : Int) -> String {
  if decimals <= 0 {
    return rx_round_half(a).to_string()
  }
  let scale = rx_pow10(decimals)
  let scaled = rx_round_half(a * scale)
  let digits = scaled.to_string()
  let mut ds = digits
  while ds.length() <= decimals {
    ds = "0" + ds
  }
  let cut = ds.length() - decimals
  ds[0:cut].to_owned() + "." + ds[cut:].to_owned()
}

///|
/// TikZ / axis 坐标数值格式化:
///   - 有限;最多 12 位有效数字;0 一律写 "0"(不出现 -0);非有限兜底 "0"
///     (正常情况下非有限点在解析阶段已跳过);
///   - 指数形式写 1e-5 / 1.23456789012e14(pgfmath 接受),小指数用定点。
fn rx_num(d : Double) -> String {
  if !rx_finite(d) || d == 0.0 {
    return "0"
  }
  let neg = d < 0.0
  let a = if neg {
    -d
  } else {
    d
  }
  let e = rx_exp10(a)
  let sign = if neg {
    "-"
  } else {
    ""
  }
  if e < -300 {
    // 亚正规/极小值在 12 位有效数字下按 0 处理,避免 10^324 溢出。
    return "0"
  }
  if e < -4 || e > 11 {
    let m = a / rx_pow10(e)
    let mut mm = rx_round_half(m * 100000000000.0).to_double() / 100000000000.0
    let mut ee = e
    if mm >= 10.0 {
      mm = mm / 10.0
      ee += 1
    }
    let ms = rx_trim_zeros(rx_fixed_pos(mm, 11))
    sign + ms + "e" + ee.to_string()
  } else {
    let out = rx_fixed_pos(a, 11 - e)
    sign + rx_trim_zeros(out)
  }
}

///|
fn rx_hex_nibble(u : Int) -> Int {
  if u >= 0x30 && u <= 0x39 {
    u - 0x30
  } else if u >= 0x41 && u <= 0x46 {
    u - 0x41 + 10
  } else if u >= 0x61 && u <= 0x66 {
    u - 0x61 + 10
  } else {
    -1
  }
}

///|
/// "#rrggbb" → (r,g,b);其它一律 None(不接受颜色名/任意 TeX)。
fn rx_color_channels(raw : String) -> (Int, Int, Int)? {
  if raw.length() != 7 || raw[0].to_int() != 0x23 {
    return None
  }
  let r1 = rx_hex_nibble(raw[1].to_int())
  let r2 = rx_hex_nibble(raw[2].to_int())
  let g1 = rx_hex_nibble(raw[3].to_int())
  let g2 = rx_hex_nibble(raw[4].to_int())
  let b1 = rx_hex_nibble(raw[5].to_int())
  let b2 = rx_hex_nibble(raw[6].to_int())
  if r1 < 0 || r2 < 0 || g1 < 0 || g2 < 0 || b1 < 0 || b2 < 0 {
    return None
  }
  Some((r1 * 16 + r2, g1 * 16 + g2, b1 * 16 + b2))
}

///|
/// 校验颜色;空串用 fallback;非法值回退 fallback 并记 warning(原始串只进
/// warning 的可读文本,不直接拼入 TeX 颜色参数)。
fn rx_parse_color(
  raw : String,
  fallback : String,
  label : String,
  warnings : Array[String],
) -> String {
  if raw.is_empty() {
    return fallback
  }
  match rx_color_channels(raw) {
    Some(_) => raw
    None => {
      warnings.push(
        label + " 颜色「" + raw + "」不是 #rrggbb,已回退为 " + fallback,
      )
      fallback
    }
  }
}

///|
/// 已校验的 "#rrggbb" → pgfplots/xcolor 的内联 RGB 参数
/// (rgb,255:red,R;green,G;blue,B)。非 hex 兜底黑色(理论上不会走到)。
fn rx_rgb_option(color : String) -> String {
  match rx_color_channels(color) {
    Some((r, g, b)) =>
      "rgb,255:red," +
      r.to_string() +
      ";green," +
      g.to_string() +
      ";blue," +
      b.to_string()
    None => "rgb,255:red,0;green,0;blue,0"
  }
}

///|
/// marker 白名单:o→*、*→asterisk、x→x、+→+、square→square*、
/// triangle→triangle*;其它 → *(并记 warning)。空 = 默认 o。
fn rx_marker_tikz(raw : String, warnings : Array[String]) -> String {
  if raw.is_empty() || raw == "o" {
    "*"
  } else if raw == "*" {
    "asterisk"
  } else if raw == "x" {
    "x"
  } else if raw == "+" {
    "+"
  } else if raw == "square" {
    "square*"
  } else if raw == "triangle" {
    "triangle*"
  } else {
    warnings.push("scatter.marker「" + raw + "」不在白名单,已回退为 *")
    "*"
  }
}

///|
/// 曲线线型白名单:solid|dashed|dotted;空 = solid;其它 → solid + warning。
fn rx_curve_style(raw : String, label : String, warnings : Array[String]) -> String {
  if raw.is_empty() || raw == "solid" {
    "solid"
  } else if raw == "dashed" || raw == "dotted" {
    raw
  } else {
    warnings.push(label + " 线型「" + raw + "」不在 solid|dashed|dotted 中,已回退为 solid")
    "solid"
  }
}

// ======================= ASCII 安全 key =======================

///|
/// key 白名单:^[A-Za-z0-9_:-]+$(非空)。
fn rx_key_valid(k : String) -> Bool {
  if k.is_empty() {
    return false
  }
  let n = k.length()
  let mut i = 0
  while i < n {
    let u = k[i].to_int()
    let ok = (u >= 0x41 && u <= 0x5A) ||
      (u >= 0x61 && u <= 0x7A) ||
      (u >= 0x30 && u <= 0x39) ||
      u == 0x5F ||
      u == 0x2D ||
      u == 0x3A
    if !ok {
      return false
    }
    i += 1
  }
  true
}

///|
/// FNV-1a 32 位(对 UTF-16LE 字节;MoonBit String 为 UTF-16)。仅用于稳定 key,
/// 不作安全哈希。用 Int64 运算后掩到 32 位,避免 Int 溢出差异。
fn rx_fnv1a(s : String) -> Int64 {
  let mut h : Int64 = 0x811c9dc5L
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    let lo = (u & 0xFF).to_int64()
    h = ((h ^ lo) * 0x01000193L) & 0xFFFFFFFFL
    let hi = ((u >> 8) & 0xFF).to_int64()
    h = ((h ^ hi) * 0x01000193L) & 0xFFFFFFFFL
    i += 1
  }
  h
}

///|
fn rx_hex8(h : Int64) -> String {
  let digits = "0123456789abcdef"
  let b = StringBuilder()
  let mut i = 7
  while i >= 0 {
    let d = ((h >> (i * 4)) & 0xF).to_int()
    b.write_string(digits[d:d + 1].to_owned())
    i -= 1
  }
  b.to_string()
}

///|
fn rx_hash_key(prefix : String, seed : String) -> String {
  prefix + rx_hex8(rx_fnv1a(seed))
}

///|
fn rx_prefix_for_kind(kind : String) -> String {
  match kind {
    "table" => "tab:"
    "chart" | "layer" => "fig:"
    "row" => "row:"
    "formula" => "form:"
    "result" => "res:"
    _ => "ref:"
  }
}

///|
/// 引用条目的 key:显式合法 key 优先;否则按 labelId → cellId → name 的
/// FNV-1a 十六进制生成(前缀由 kind 决定)。
fn rx_ref_key_for(info : R2ExportRef, name : String) -> String {
  if rx_key_valid(info.key) {
    return info.key
  }
  let seed = if !info.label_id.is_empty() {
    info.label_id
  } else if !info.cell_id.is_empty() {
    info.cell_id
  } else {
    name
  }
  rx_hash_key(rx_prefix_for_kind(info.kind), seed)
}

///|
/// figure/table 的 \label key 请求值:
///   模型/块上的显式 key(合法时)→ refs[labelName](kind 匹配)的 key →
///   refs 中 labelId 匹配项 → refs 中 cellId 匹配项 → labelId/cellId/labelName 哈希。
fn rx_requested_label_key(
  block_kind : String,
  explicit : String,
  label_id : String,
  cell_id : String,
  label_name : String,
  refs : Map[String, R2ExportRef],
  warnings : Array[String],
  what : String,
) -> String {
  let prefix = if block_kind == "table" {
    "tab:"
  } else {
    "fig:"
  }
  let ref_kind = if block_kind == "table" {
    "table"
  } else {
    "chart"
  }
  if !explicit.is_empty() {
    if rx_key_valid(explicit) {
      return explicit
    }
    warnings.push(
      what + " 的显式 key「" + explicit + "」不是 ^[A-Za-z0-9_:-]+$,已忽略并生成安全 key",
    )
  }
  if !label_name.is_empty() {
    match refs.get(label_name) {
      Some(info) =>
        if info.kind == ref_kind {
          if rx_key_valid(info.key) {
            return info.key
          }
          let seed = if !label_id.is_empty() {
            label_id
          } else if !cell_id.is_empty() {
            cell_id
          } else if !info.label_id.is_empty() {
            info.label_id
          } else if !info.cell_id.is_empty() {
            info.cell_id
          } else {
            label_name
          }
          return rx_hash_key(prefix, seed)
        }
      None => ()
    }
  }
  if !label_id.is_empty() {
    for _name, info in refs {
      if info.kind == ref_kind && info.label_id == label_id {
        if rx_key_valid(info.key) {
          return info.key
        }
        return rx_hash_key(prefix, label_id)
      }
    }
  }
  if !cell_id.is_empty() {
    for _name, info in refs {
      if info.kind == ref_kind && info.cell_id == cell_id {
        if rx_key_valid(info.key) {
          return info.key
        }
        return rx_hash_key(prefix, cell_id)
      }
    }
  }
  let seed = if !label_id.is_empty() {
    label_id
  } else if !cell_id.is_empty() {
    cell_id
  } else if !label_name.is_empty() {
    label_name
  } else if block_kind == "table" {
    "table"
  } else {
    "figure"
  }
  rx_hash_key(prefix, seed)
}

///|
/// 文档内 key 去重:首个请求者保留;后来者追加 _2、_3… 并记 warning。
fn rx_assign_key(
  requested : String,
  what : String,
  used : Map[String, Bool],
  warnings : Array[String],
) -> String {
  let taken = match used.get(requested) {
    Some(_) => true
    None => false
  }
  if !taken {
    used[requested] = true
    return requested
  }
  let mut n = 2
  let mut candidate = requested + "_" + n.to_string()
  let mut occupied = match used.get(candidate) {
    Some(_) => true
    None => false
  }
  while occupied {
    n += 1
    candidate = requested + "_" + n.to_string()
    occupied = match used.get(candidate) {
      Some(_) => true
      None => false
    }
  }
  warnings.push("重复的标签键「" + requested + "」(" + what + ")已改写为「" + candidate + "」")
  used[candidate] = true
  candidate
}

// ======================= 引用解析 =======================

///|
/// 解析 refs 对象:name → {kind,key,text,layerName?,labelId?,cellId?}。
/// 非对象项忽略并记 warning(随后引用缺失会走 unresolved,不编造编号)。
fn rx_parse_refs_json(
  j : @json.Json?,
  warnings : Array[String],
) -> Map[String, R2ExportRef] {
  let out : Map[String, R2ExportRef] = Map([])
  match j {
    Some(@json.Json::Object(o)) =>
      for name, v in o {
        match v {
          @json.Json::Object(r) => {
            let key = rx_json_str_or(r, "key", "")
            if !key.is_empty() && !rx_key_valid(key) {
              warnings.push(
                "refs[" +
                name +
                "].key「" +
                key +
                "」不是 ^[A-Za-z0-9_:-]+$,已忽略并生成安全 key",
              )
            }
            out[name] = {
              kind: rx_json_str_or(r, "kind", ""),
              key: key,
              text: rx_json_str_or(r, "text", ""),
              layer_name: rx_json_str_or(r, "layerName", ""),
              label_id: rx_json_str_or(r, "labelId", ""),
              cell_id: rx_json_str_or(r, "cellId", ""),
            }
          }
          _ => warnings.push("refs[" + name + "] 不是对象,已忽略")
        }
      }
    Some(_) => warnings.push("refs 不是对象,已忽略")
    None => ()
  }
  out
}

///|
fn rx_merge_refs(
  base : Map[String, R2ExportRef],
  extra : Map[String, R2ExportRef],
) -> Map[String, R2ExportRef] {
  let out : Map[String, R2ExportRef] = Map([])
  for k, v in base {
    out[k] = v
  }
  for k, v in extra {
    out[k] = v
  }
  out
}

///|
/// ref kind 是否指向某种 block 的 \label。figure 只匹配 chart(layer 的
/// key 是所属图的 key,不会作为图自身的标签名匹配);table 只匹配 table。
fn rx_ref_kind_matches(block_kind : String, ref_kind : String) -> Bool {
  if block_kind == "table" {
    ref_kind == "table"
  } else {
    ref_kind == "chart"
  }
}

///|
/// 在 ctx.labels 里找 ref 指向的 figure/table block(按 labelName 或 labelId
/// 或 cellId 匹配;kind 必须相容)。无 key 的 ref 靠它拿到 block 的最终 key。
fn rx_find_label(
  ctx : RxRenderCtx,
  name : String,
  info : R2ExportRef,
) -> RxLabel? {
  for label in ctx.labels {
    if rx_ref_kind_matches(label.kind, info.kind) {
      if !name.is_empty() && label.label_name == name {
        return Some(label)
      }
      if !info.label_id.is_empty() && label.label_id == info.label_id {
        return Some(label)
      }
      if !info.cell_id.is_empty() && label.cell_id == info.cell_id {
        return Some(label)
      }
    }
  }
  None
}

///|
/// 解析 table/chart/layer 引用的 key:
///   - 有合法显式 key:通常用它;若该 ref 按名称对应到本文档的 label 且显式
///     key 就是该 label 的请求 key(被去重改了名),跟随 label 的最终 key;
///   - 无 key:命中本文档 label 则用其最终 key,否则按 labelId/cellId/name 生成。
fn rx_resolve_label_ref(
  ctx : RxRenderCtx,
  name : String,
  info : R2ExportRef,
) -> String {
  let explicit = rx_key_valid(info.key)
  match rx_find_label(ctx, name, info) {
    Some(label) => {
      if explicit {
        if label.label_name == name || (!info.label_id.is_empty() && label.label_id == info.label_id) {
          if label.requested_key == info.key || label.key == info.key {
            return label.key
          }
        }
        info.key
      } else {
        label.key
      }
    }
    None => if explicit { info.key } else { rx_ref_key_for(info, name) }
  }
}

///|
/// 渲染一个已找到 refs 条目的引用,并在必要时追加 unresolved。
fn rx_emit_ref(
  name : String,
  info : R2ExportRef,
  ctx : RxRenderCtx,
  at : String,
) -> String {
  let kind = info.kind
  if kind == "table" || kind == "chart" || kind == "layer" {
    let key = rx_resolve_label_ref(ctx, name, info)
    let included = match ctx.emitted.get(key) {
      Some(_) => true
      None => false
    }
    if !included {
      ctx.unresolved.push({
        name: name,
        at: at,
        key: key,
        included: Some(false),
        reason: "引用的 " +
          kind +
          " 不在本文档生成的标签中(not included);仍输出 \\ref{" +
          key +
          "},由 LaTeX 报告未定义",
      })
    }
    if kind == "table" {
      "表~\\protect\\ref{" + key + "}"
    } else if kind == "chart" {
      "图~\\protect\\ref{" + key + "}"
    } else if !info.layer_name.is_empty() {
      "图~\\protect\\ref{" + key + "}（" + rx_escape(info.layer_name) + "）"
    } else if !info.text.is_empty() {
      "\\protect\\hyperref[" + key + "]{" + rx_escape(info.text) + "}"
    } else {
      "图~\\protect\\ref{" + key + "}"
    }
  } else if kind == "row" || kind == "formula" || kind == "result" {
    let mut key = ""
    let mut has_key = false
    match ctx.anchors.get(name) {
      Some(k) => {
        key = k
        has_key = true
      }
      None => {
        if rx_key_valid(info.key) {
          key = info.key
          has_key = true
        } else if !info.label_id.is_empty() {
          key = rx_hash_key(rx_prefix_for_kind(kind), info.label_id)
          has_key = true
        }
      }
    }
    if !has_key {
      ctx.unresolved.push({
        name: name,
        at: at,
        key: "",
        included: None,
        reason: "缺少合法 key 或 labelId,无法生成 " + kind + " 的 hyperref 锚点,不能编造编号/链接",
      })
      return "??"
    }
    if info.text.is_empty() {
      ctx.unresolved.push({
        name: name,
        at: at,
        key: key,
        included: None,
        reason: kind + " 引用缺少显示文本 text,不能编造超链接文字",
      })
      return "??"
    }
    if !ctx.is_report {
      let included = match ctx.emitted.get(key) {
        Some(_) => true
        None => false
      }
      if !included {
        ctx.unresolved.push({
          name: name,
          at: at,
          key: key,
          included: Some(false),
          reason: "引用的 " +
            kind +
            " 不在单图文档中(not included);仍输出 \\hyperref{" +
            key +
            "},由 LaTeX 报告未定义",
        })
      }
    }
    "\\protect\\hyperref[" + key + "]{" + rx_escape(info.text) + "}"
  } else {
    // 未知/缺 kind:只做 key+text 都合法的通用 hyperref;否则占位 ??。
    if !rx_key_valid(info.key) {
      ctx.unresolved.push({
        name: name,
        at: at,
        key: "",
        included: None,
        reason: "未知引用类型 kind「" +
          kind +
          "」且缺少合法 key,已输出 ??(未编造编号)",
      })
      return "??"
    }
    if info.text.is_empty() {
      ctx.unresolved.push({
        name: name,
        at: at,
        key: info.key,
        included: None,
        reason: "未知引用类型 kind「" + kind + "」且缺少 text,已输出 ??",
      })
      return "??"
    }
    "\\protect\\hyperref[" + info.key + "]{" + rx_escape(info.text) + "}"
  }
}

///|
fn rx_is_ref_boundary_prev(u : Int) -> Bool {
  !((u >= 0x41 && u <= 0x5A) ||
    (u >= 0x61 && u <= 0x7A) ||
    (u >= 0x30 && u <= 0x39) ||
    u == 0x5F)
}

///|
fn rx_skip_ws(text : String, start : Int, n : Int) -> Int {
  let mut i = start
  while i < n {
    let u = text[i].to_int()
    if u == 0x20 || u == 0x09 || u == 0x0A || u == 0x0D {
      i += 1
    } else {
      break
    }
  }
  i
}

///|
/// 尝试在 text[start:] 识别 ref["name"] / ref[ "name" ] / ref['name']。
/// 要求 "ref" 前为词边界(前一码元不是 ASCII 字母/数字/下划线)。成功返回
/// (name, 结束偏移);失败返回 None(按普通文本转义)。
fn rx_try_parse_ref(text : String, start : Int) -> (String, Int)? {
  let n = text.length()
  if start + 4 > n {
    return None
  }
  if text[start].to_int() != 0x72 ||
    text[start + 1].to_int() != 0x65 ||
    text[start + 2].to_int() != 0x66 {
    return None
  }
  if start > 0 && !rx_is_ref_boundary_prev(text[start - 1].to_int()) {
    return None
  }
  let mut i = rx_skip_ws(text, start + 3, n)
  if i >= n || text[i].to_int() != 0x5B {
    return None
  }
  i = rx_skip_ws(text, i + 1, n)
  if i >= n {
    return None
  }
  let q = text[i].to_int()
  if q != 0x22 && q != 0x27 {
    return None
  }
  let name_start = i + 1
  let mut j = name_start
  while j < n && text[j].to_int() != q {
    j += 1
  }
  if j >= n {
    return None
  }
  let name = text[name_start:j].to_owned()
  let mut k = rx_skip_ws(text, j + 1, n)
  if k >= n || text[k].to_int() != 0x5D {
    return None
  }
  k += 1
  Some((name, k))
}

///|
/// 渲染含 ref["名"] 的用户文本:普通片段转义,引用 token 替换为 \ref/\hyperref;
/// 找不到 refs 名称 → ?? + unresolved;永不把标签名/编号写死或编造。
fn rx_render_text(
  text : String,
  refs : Map[String, R2ExportRef],
  ctx : RxRenderCtx,
  at : String,
) -> String {
  let b = StringBuilder()
  let n = text.length()
  let mut i = 0
  let mut chunk = 0
  while i < n {
    if text[i].to_int() == 0x72 {
      match rx_try_parse_ref(text, i) {
        Some((name, end)) => {
          if i > chunk {
            b.write_string(rx_escape(text[chunk:i].to_owned()))
          }
          match refs.get(name) {
            Some(info) => b.write_string(rx_emit_ref(name, info, ctx, at))
            None => {
              ctx.unresolved.push({
                name: name,
                at: at,
                key: "",
                included: None,
                reason: "refs 中找不到该名称(ref not found),已输出 ??(未编造编号)",
              })
              b.write_string("??")
            }
          }
          i = end
          chunk = end
        }
        None => i += 1
      }
    } else {
      i += 1
    }
  }
  if chunk < n {
    b.write_string(rx_escape(text[chunk:n].to_owned()))
  }
  b.to_string()
}

// ======================= figure model 解析 =======================

///|
fn rx_point_of(item : @json.Json) -> R2ExportPoint? {
  match item {
    @json.Json::Object(p) => {
      let ox = rx_num_field(p, "x")
      let oy = rx_num_field(p, "y")
      match ox {
        Some(x) =>
          match oy {
            Some(y) =>
              if rx_finite(x) && rx_finite(y) {
                Some({ x: x, y: y })
              } else {
                None
              }
            None => None
          }
        None => None
      }
    }
    _ => None
  }
}

///|
fn rx_parse_scatter(
  m : Map[String, @json.Json],
  errs : Array[R2ExportError],
  warnings : Array[String],
) -> R2ExportScatter {
  let visible = rx_read_bool(m, "visible", true, "scatter.visible", errs)
  let legend = rx_read_str(m, "legend", "scatter.legend", errs)
  let color_raw = rx_read_str(m, "color", "scatter.color", errs)
  let marker_raw = rx_read_str(m, "marker", "scatter.marker", errs)
  let mut points : Array[R2ExportPoint] = []
  if visible {
    match m.get("points") {
      None => ()
      Some(@json.Json::Array(arr)) => {
        let mut bad = 0
        for item in arr {
          match rx_point_of(item) {
            Some(p) => points.push(p)
            None => bad += 1
          }
        }
        if bad > 0 {
          warnings.push(
            "scatter 含 " +
            bad.to_string() +
            " 个非有限或无效的点,已跳过(不写入坐标)",
          )
        }
      }
      Some(_) =>
        errs.push(
          rx_err(
            "params",
            "figure.scatter.points 必须是数组",
            "points 应为 [{x,y},…];可见散点才会输出",
          ),
        )
    }
  }
  if !visible {
    points = []
  }
  let color = if points.is_empty() {
    "#c0392b"
  } else {
    rx_parse_color(color_raw, "#c0392b", "scatter.color", warnings)
  }
  let marker = if points.is_empty() || marker_raw.is_empty() {
    "*"
  } else {
    rx_marker_tikz(marker_raw, warnings)
  }
  { visible: visible, legend: legend, color: color, marker: marker, points: points }
}

///|
/// 解析一条曲线的 segments:把非有限/非法点当作断点;每段只保留 >=2 点的
/// 连续有限折线。为 1 点或含坏点的段记可读 warning。
fn rx_parse_segments(
  j : @json.Json?,
  curve_idx : Int,
  name : String,
  errs : Array[R2ExportError],
  warnings : Array[String],
) -> Array[Array[R2ExportPoint]] {
  let out : Array[Array[R2ExportPoint]] = []
  match j {
    None => ()
    Some(@json.Json::Array(segs)) => {
      let mut si = 0
      for seg in segs {
        match seg {
          @json.Json::Array(items) => {
            let mut run : Array[R2ExportPoint] = []
            let mut bad = 0
            let mut valid = 0
            for item in items {
              match rx_point_of(item) {
                Some(p) => {
                  valid += 1
                  run.push(p)
                }
                None => {
                  bad += 1
                  if run.length() >= 2 {
                    out.push(run)
                  }
                  run = []
                }
              }
            }
            if run.length() >= 2 {
              out.push(run)
            }
            if bad > 0 {
              warnings.push(
                "曲线「" +
                name +
                "」段 " +
                si.to_string() +
                " 含 " +
                bad.to_string() +
                " 个非有限/无效坐标,已在该处断开并跳过(不跨断点连线)",
              )
            } else if valid > 0 && valid < 2 {
              warnings.push(
                "曲线「" +
                name +
                "」段 " +
                si.to_string() +
                " 只有 " +
                valid.to_string() +
                " 个有效点,不足 2 点已省略",
              )
            }
          }
          _ =>
            errs.push(
              rx_err(
                "params",
                "curves[" +
                curve_idx.to_string() +
                "].segments[" +
                si.to_string() +
                "] 必须是点数组",
                "segments 是 [[{x,y},…],…] 的数组的数组",
              ),
            )
        }
        si += 1
      }
    }
    Some(_) =>
      errs.push(
        rx_err(
          "params",
          "curves[" +
          curve_idx.to_string() +
          "].segments 必须是数组",
          "segments 是 [[{x,y},…],…] 的数组的数组",
        ),
      )
  }
  out
}

///|
/// 解析 curves:只保留 state==""|"ok" 且未 hidden/removed 且至少有一段合法
/// 折线的曲线(空曲线/暂停/无效/隐藏都不输出 addplot 与图例)。
fn rx_curve_palette() -> Array[String] {
  [
    "#1f6feb", "#d97706", "#059669", "#7c3aed", "#db2777", "#0891b2", "#65a30d",
    "#ea580c",
  ]
}

///|
/// 解析 curves:只保留 state==""|"ok" 且未 hidden/removed 且至少有一段合法
/// 折线的曲线(空曲线/暂停/无效/隐藏都不输出 addplot 与图例)。
fn rx_parse_curves(
  j : @json.Json?,
  errs : Array[R2ExportError],
  warnings : Array[String],
) -> Array[R2ExportCurve] {
  let out : Array[R2ExportCurve] = []
  let palette = rx_curve_palette()
  match j {
    None => ()
    Some(@json.Json::Array(arr)) => {
      let mut idx = 0
      for item in arr {
        let loc = "curves[" + idx.to_string() + "]"
        match item {
          @json.Json::Object(m) => {
            let state = rx_read_str(m, "state", loc + ".state", errs)
            let hidden = rx_read_bool(m, "hidden", false, loc + ".hidden", errs)
            let removed = rx_read_bool(m, "removed", false, loc + ".removed", errs)
            let drawable = (state.is_empty() || state == "ok") && !hidden && !removed
            if drawable {
              let name = rx_read_str(m, "name", loc + ".name", errs)
              let legend = match m.get("legend") {
                None => name
                Some(@json.Json::String(s)) => s
                Some(_) => {
                  errs.push(
                    rx_err(
                      "params",
                      loc + ".legend 必须是字符串",
                      "legend 缺省时使用 name;空串表示不输出图例",
                    ),
                  )
                  ""
                }
              }
              let color_raw = rx_read_str(m, "color", loc + ".color", errs)
              let fallback = palette[idx % palette.length()]
              let color = rx_parse_color(color_raw, fallback, loc + ".color", warnings)
              let style_raw = rx_read_str(m, "style", loc + ".style", errs)
              let style = rx_curve_style(style_raw, loc + ".style", warnings)
              let segments = rx_parse_segments(m.get("segments"), idx, name, errs, warnings)
              if segments.is_empty() {
                warnings.push("曲线「" + name + "」没有可绘制的有效点(空/不足 2 点),已省略且不输出图例")
              } else {
                out.push({
                  legend: legend,
                  color: color,
                  style: style,
                  segments: segments,
                })
              }
            }
          }
          _ =>
            errs.push(
              rx_err(
                "params",
                loc + " 必须是对象",
                "curves 应为图例/颜色/线型/segments 的对象数组",
              ),
            )
        }
        idx += 1
      }
    }
    Some(_) =>
      errs.push(
        rx_err("params", "figure.curves 必须是数组", "curves 应为对象数组;可省略或传 []"),
      )
  }
  out
}

///|
/// 解析 figure export model(见契约 §7)。inherited_refs 是外层 refs(report 全局
/// 或 figure_tikz 请求级 refs);模型自身 refs 优先。错误累积到 errs,不抛异常。
fn rx_parse_figure(
  m : Map[String, @json.Json],
  inherited_refs : Map[String, R2ExportRef],
  errs : Array[R2ExportError],
) -> R2ExportFigure {
  let warnings = rx_read_warnings(m, "warnings")
  let local_refs = rx_parse_refs_json(m.get("refs"), warnings)
  let refs = rx_merge_refs(inherited_refs, local_refs)
  let cell_id = rx_read_str(m, "cellId", "figure.cellId", errs)
  let label_id = rx_read_str(m, "labelId", "figure.labelId", errs)
  let label_name = rx_read_str(m, "labelName", "figure.labelName", errs)
  let title = rx_read_str(m, "title", "figure.title", errs)
  let caption = rx_read_str(m, "caption", "figure.caption", errs)
  let x_label = rx_read_str(m, "xLabel", "figure.xLabel", errs)
  let y_label = rx_read_str(m, "yLabel", "figure.yLabel", errs)
  let x_unit = rx_read_str(m, "xUnit", "figure.xUnit", errs)
  let y_unit = rx_read_str(m, "yUnit", "figure.yUnit", errs)
  let explicit_key = rx_read_str(m, "key", "figure.key", errs)
  let before = errs.length()
  let x_min = rx_req_num(m, "xMin", "figure.xMin", errs)
  let x_max = rx_req_num(m, "xMax", "figure.xMax", errs)
  let y_min = rx_req_num(m, "yMin", "figure.yMin", errs)
  let y_max = rx_req_num(m, "yMax", "figure.yMax", errs)
  if errs.length() == before {
    if !(x_min < x_max) {
      errs.push(
        rx_err(
          "params",
          "figure.xMin 必须严格小于 xMax(当前 " +
          rx_num(x_min) +
          " / " +
          rx_num(x_max) +
          ")",
          "请传预览模型实际视窗 [xLo,xHi];退化区间不导出",
        ),
      )
    }
    if !(y_min < y_max) {
      errs.push(
        rx_err(
          "params",
          "figure.yMin 必须严格小于 yMax(当前 " +
          rx_num(y_min) +
          " / " +
          rx_num(y_max) +
          ")",
          "请传预览模型实际视窗 [yLo,yHi];退化区间不导出",
        ),
      )
    }
  }
  let mut scatter : R2ExportScatter = {
    visible: true,
    legend: "",
    color: "#c0392b",
    marker: "*",
    points: [],
  }
  match m.get("scatter") {
    None => ()
    Some(@json.Json::Object(sm)) => {
      scatter = rx_parse_scatter(sm, errs, warnings)
    }
    Some(_) =>
      errs.push(
        rx_err(
          "params",
          "figure.scatter 必须是对象",
          "scatter 形如 {visible,legend,color,marker,points:[{x,y},…]}",
        ),
      )
  }
  let curves = rx_parse_curves(m.get("curves"), errs, warnings)
  {
    cell_id: cell_id,
    label_id: label_id,
    label_name: label_name,
    title: title,
    caption: caption,
    x_label: x_label,
    y_label: y_label,
    x_unit: x_unit,
    y_unit: y_unit,
    x_min: x_min,
    x_max: x_max,
    y_min: y_min,
    y_max: y_max,
    scatter: scatter,
    curves: curves,
    refs: refs,
    warnings: warnings,
    explicit_key: explicit_key,
  }
}

// ======================= TikZ 渲染 =======================

///|
/// 写 coordinates 点列:首点紧跟 "{" 之后,每 8 点换行(TeX 中换行即空白)以便
/// 大段曲线可读且不触发超长行。调用方负责 "coordinates {" 与 "};"。
fn rx_write_points(b : StringBuilder, pts : Array[R2ExportPoint]) -> Unit {
  let n = pts.length()
  let mut i = 0
  while i < n {
    if i > 0 {
      if i % 8 == 0 {
        b.write_string("\n")
      } else {
        b.write_string(" ")
      }
    }
    let p = pts[i]
    b.write_string("(" + rx_num(p.x) + "," + rx_num(p.y) + ")")
    i += 1
  }
}

///|
/// 绘图主体:\begin{tikzpicture}\begin{axis}[…]…\end{axis}\end{tikzpicture}。
/// 先散点(visible 且非空)后曲线;每条曲线每段一个 \addplot,图例仅在首段
/// 写一次;空图例不写 \addlegendentry。所有选项来自白名单/数值格式化。
fn rx_tikz_body(fig : R2ExportFigure) -> String {
  let b = StringBuilder()
  b.write_string("\\begin{tikzpicture}\n")
  b.write_string("\\begin{axis}[")
  b.write_string("xlabel={" + rx_axis_label(fig.x_label, fig.x_unit) + "}, ")
  b.write_string("ylabel={" + rx_axis_label(fig.y_label, fig.y_unit) + "}, ")
  b.write_string("xmin=" + rx_num(fig.x_min) + ", ")
  b.write_string("xmax=" + rx_num(fig.x_max) + ", ")
  b.write_string("ymin=" + rx_num(fig.y_min) + ", ")
  b.write_string("ymax=" + rx_num(fig.y_max) + ", ")
  b.write_string("legend pos=north west]\n")
  let sc = fig.scatter
  if sc.visible && sc.points.length() > 0 {
    let rgb = rx_rgb_option(sc.color)
    b.write_string(
      "\\addplot[only marks, mark=" +
      sc.marker +
      ", mark size=2.2pt, color={" +
      rgb +
      "}, draw={" +
      rgb +
      "}] coordinates {",
    )
    rx_write_points(b, sc.points)
    b.write_string("};\n")
    if !sc.legend.is_empty() {
      b.write_string("\\addlegendentry{" + rx_escape(sc.legend) + "}\n")
    }
  }
  for curve in fig.curves {
    let rgb = rx_rgb_option(curve.color)
    let mut first = true
    for seg in curve.segments {
      b.write_string(
        "\\addplot[no marks, color={" +
        rgb +
        "}, " +
        curve.style +
        ", line width=1.2pt] coordinates {",
      )
      rx_write_points(b, seg)
      b.write_string("};\n")
      if first && !curve.legend.is_empty() {
        b.write_string("\\addlegendentry{" + rx_escape(curve.legend) + "}\n")
      }
      first = false
    }
  }
  b.write_string("\\end{axis}\n")
  b.write_string("\\end{tikzpicture}")
  b.to_string()
}

///|
/// 片段:ASCII 导言依赖注释 + 绘图主体。注释本身不含用户文本,避免把 caption
/// 的引用/编号写进片段;需要编号时由调用方包 figure 环境(见注释)。
fn rx_snippet(tikz : String) -> String {
  let b = StringBuilder()
  b.write_string("% Cairn Measure R2.1 - TikZ snippet (generated by the MoonBit kernel)\n")
  b.write_string("% Preamble dependencies:\n")
  b.write_string("%   \\usepackage{amsmath,amssymb}\n")
  b.write_string("%   \\usepackage{pgfplots}\n")
  b.write_string("%   \\pgfplotsset{compat=1.18}\n")
  b.write_string("%   \\usepackage[bookmarks=false]{hyperref}  % only if the caption/body contains \\ref or \\hyperref\n")
  b.write_string("% Chinese / non-ASCII text: \\documentclass[UTF8]{ctexart}; compile with XeLaTeX.\n")
  b.write_string("% ASCII-only text: \\documentclass{article}; compile with pdfLaTeX.\n")
  b.write_string("% This is the drawing body only. For numbered captions wrap it in a figure\n")
  b.write_string("% environment and put \\caption before \\label.\n")
  b.write_string(tikz)
  b.write_string("\n")
  b.to_string()
}

///|
/// 导言(ASCII 注释头 + 文档类 + 最小依赖)。中文/非 ASCII → ctexart/XeLaTeX;
/// 否则 article/pdfLaTeX。pgfplots 仅有图时加载;array 仅有表时;booktabs 仅在
/// tabular 含 booktabs 宏时。hyperref 关闭 PDF bookmarks 以免用户文本触发
/// PDF string token 警告(超链接与目录不受影响)。
fn rx_preamble(
  chinese : Bool,
  for_report : Bool,
  has_figure : Bool,
  has_table : Bool,
  booktabs : Bool,
) -> String {
  let b = StringBuilder()
  b.write_string(
    "% Cairn Measure R2.1 - " +
    (if for_report { "report_latex" } else { "figure_tikz standalone" }) +
    " (generated by the MoonBit kernel; do not edit by hand)\n",
  )
  b.write_string("% !TeX program = " + (if chinese { "xelatex" } else { "pdflatex" }) + "\n")
  b.write_string(
    "% Engine: " +
    (if chinese {
      "XeLaTeX + ctexart (Chinese / non-ASCII text present; run twice or more for stable refs)"
    } else {
      "pdfLaTeX + article (ASCII only; run twice or more for stable refs)"
    }) +
    "\n",
  )
  if chinese {
    b.write_string("\\documentclass[UTF8]{ctexart}\n")
  } else {
    b.write_string("\\documentclass{article}\n")
  }
  b.write_string("\\usepackage{amsmath,amssymb}\n")
  if has_figure {
    b.write_string("\\usepackage{pgfplots}\n")
    b.write_string("\\pgfplotsset{compat=1.18}\n")
  }
  if has_table {
    b.write_string("\\usepackage{array}\n")
    if booktabs {
      b.write_string("\\usepackage{booktabs}\n")
    }
  }
  b.write_string("\\usepackage[bookmarks=false]{hyperref}\n")
  b.to_string()
}

///|
/// 单图导出:生成 tikz、snippet、standalone;caption 引用未包含的目标时仍写
/// \ref/\hyperref 并记 unresolved(included:false)。title 仅作 caption 空时的
/// 回退(不写 axis 标题,不与 caption 重复)。number 字段忽略(不手写编号)。
fn rx_export_figure(fig : R2ExportFigure) -> RxFigureOutput {
  let warnings : Array[String] = []
  for w in fig.warnings {
    warnings.push(w)
  }
  let what = if fig.label_name.is_empty() {
    "figure"
  } else {
    "图「" + fig.label_name + "」"
  }
  let requested = rx_requested_label_key(
    "figure",
    fig.explicit_key,
    fig.label_id,
    fig.cell_id,
    fig.label_name,
    fig.refs,
    warnings,
    what,
  )
  let used : Map[String, Bool] = Map([])
  let key = rx_assign_key(requested, what, used, warnings)
  let labels : Array[RxLabel] = [
    {
      kind: "figure",
      label_name: fig.label_name,
      label_id: fig.label_id,
      cell_id: fig.cell_id,
      requested_key: requested,
      key: key,
    },
  ]
  let emitted : Map[String, Bool] = Map([])
  emitted[key] = true
  let ctx : RxRenderCtx = {
    labels: labels,
    emitted: emitted,
    anchors: Map([]),
    is_report: false,
    unresolved: [],
  }
  let tikz = rx_tikz_body(fig)
  let caption_raw = if !fig.caption.is_empty() {
    fig.caption
  } else {
    fig.title
  }
  let caption_tex = rx_render_text(caption_raw, fig.refs, ctx, "caption")
  let snippet = rx_snippet(tikz)
  let env = "\\begin{figure}[htbp]\n\\centering\n" +
    tikz +
    "\n\\caption{" +
    caption_tex +
    "}\\label{" +
    key +
    "}\n\\end{figure}"
  let chinese = rx_has_non_ascii(env)
  let standalone = rx_preamble(chinese, false, true, false, false) +
    "\\begin{document}\n" +
    env +
    "\n\\end{document}\n"
  {
    tikz: tikz,
    snippet: snippet,
    standalone: standalone,
    warnings: warnings,
    unresolved: ctx.unresolved,
  }
}

// ======================= report 解析 =======================

///|
/// 校验 table block 的 tabular:允许前导整行注释/空行(core 的 table_latex 在
/// 有标题时会先写 "% 标题"),随后必须是以 \begin{tabular} 开头、以
/// \end{tabular} 结尾的表格环境;全部为注释/空白 → (false,true) 由调用方按
/// “无可见列/空表格”处理。返回 (valid, comment_only)。
fn rx_validate_tabular(tabular : String) -> (Bool, Bool) {
  let trimmed = rx_trim(tabular)
  if trimmed.is_empty() {
    return (false, true)
  }
  let lines = trimmed.split("\n").to_array()
  let mut first = -1
  let mut last = -1
  let mut i = 0
  for raw in lines {
    let line = raw.trim().to_owned()
    let is_comment = line.is_empty() || line.has_prefix("%")
    if !is_comment {
      if first < 0 {
        first = i
      }
      last = i
    }
    i += 1
  }
  if first < 0 {
    return (false, true)
  }
  let first_line = lines[first].trim().to_owned()
  let last_line = lines[last].trim().to_owned()
  (
    first_line.has_prefix("\\begin{tabular}") &&
    last_line.has_suffix("\\end{tabular}"),
    false,
  )
}

///|
fn rx_parse_table_block(
  bm : Map[String, @json.Json],
  inherited_refs : Map[String, R2ExportRef],
  errs : Array[R2ExportError],
  loc : String,
) -> R2ExportTable {
  let warnings = rx_read_warnings(bm, "warnings")
  let local_refs = rx_parse_refs_json(bm.get("refs"), warnings)
  let refs = rx_merge_refs(inherited_refs, local_refs)
  let caption = rx_read_str(bm, "caption", loc + ".caption", errs)
  let label_id = rx_read_str(bm, "labelId", loc + ".labelId", errs)
  let label_name = rx_read_str(bm, "labelName", loc + ".labelName", errs)
  let cell_id = rx_read_str(bm, "cellId", loc + ".cellId", errs)
  let explicit_key = rx_read_str(bm, "key", loc + ".key", errs)
  let mut tabular = ""
  let mut tabular_ok = false
  match bm.get("tabular") {
    None =>
      errs.push(
        rx_err(
          "params",
          "table block 缺少字符串字段 tabular",
          "tabular 应为 r2_table_latex 生成的 \\begin{tabular}…\\end{tabular}(可带前导注释行)",
        ),
      )
    Some(@json.Json::String(s)) => {
      tabular = s
      tabular_ok = true
    }
    Some(_) =>
      errs.push(
        rx_err(
          "params",
          loc + ".tabular 必须是字符串",
          "tabular 应为 r2_table_latex 生成的 tabular 环境;内容原样写入、不转义",
        ),
      )
  }
  if tabular_ok {
    if rx_trim(tabular).is_empty() {
      errs.push(
        rx_err(
          "params",
          loc + ".tabular 不能为空",
          "请传 r2_table_latex 的输出;所有列隐藏时它应是注释行而不是空串",
        ),
      )
    } else {
      let (ok, comment_only) = rx_validate_tabular(tabular)
      if !ok && comment_only {
        warnings.push(
          loc + ": tabular 不含 \\begin{tabular}…\\end{tabular}(可能所有列均已隐藏),将按带 caption 的空表格输出",
        )
      } else if !ok {
        errs.push(
          rx_err(
            "params",
            loc + ".tabular 不是合法的 tabular 环境",
            "tabular 必须是 r2_table_latex 的输出:可选前导 % 注释行 + \\begin{tabular}…\\end{tabular};本模块不解析/不转义其内部",
          ),
        )
      }
    }
  }
  {
    caption: caption,
    label_id: label_id,
    label_name: label_name,
    cell_id: cell_id,
    tabular: tabular,
    refs: refs,
    warnings: warnings,
    explicit_key: explicit_key,
  }
}

///|
/// 解析 report model。base_refs 是请求级可选 refs(report.refs 优先)。
/// 错误累积到 errs,不抛异常;未知 block type 是 params 错误。
fn rx_parse_report(
  m : Map[String, @json.Json],
  base_refs : Map[String, R2ExportRef],
  errs : Array[R2ExportError],
) -> R2ExportReport {
  let warnings = rx_read_warnings(m, "warnings")
  let local_refs = rx_parse_refs_json(m.get("refs"), warnings)
  let refs = rx_merge_refs(base_refs, local_refs)
  let title = rx_read_str(m, "title", "report.title", errs)
  let toc = rx_read_bool(m, "toc", false, "report.toc", errs)
  let blocks : Array[R2ExportBlock] = []
  match m.get("blocks") {
    None => ()
    Some(@json.Json::Array(arr)) => {
      let mut i = 0
      for item in arr {
        let loc = "report.blocks[" + i.to_string() + "]"
        match item {
          @json.Json::Object(bm) => {
            let t = match bm.get("type") {
              Some(@json.Json::String(s)) => s
              Some(_) => {
                errs.push(
                  rx_err("params", loc + ".type 必须是字符串", "支持 heading|paragraph|figure|table"),
                )
                ""
              }
              None => {
                errs.push(
                  rx_err(
                    "params",
                    loc + " 缺少字符串字段 type",
                    "支持 heading|paragraph|figure|table",
                  ),
                )
                ""
              }
            }
            if t == "heading" {
              let level = match bm.get("level") {
                None => 1
                Some(@json.Json::Number(d, ..)) =>
                  if rx_finite(d) &&
                    d >= 1.0 &&
                    d <= 3.0 &&
                    d == d.to_int().to_double() {
                    d.to_int()
                  } else {
                    errs.push(
                      rx_err(
                        "params",
                        loc + ".level 必须是 1、2 或 3",
                        "level 1→\\section,2→\\subsection,3→\\subsubsection;省略按 1",
                      ),
                    )
                    1
                  }
                Some(_) => {
                  errs.push(
                    rx_err(
                      "params",
                      loc + ".level 必须是 1、2 或 3",
                      "level 1→\\section,2→\\subsection,3→\\subsubsection;省略按 1",
                    ),
                  )
                  1
                }
              }
              let text = rx_read_str(bm, "text", loc + ".text", errs)
              blocks.push({
                kind: "heading",
                level: level,
                text: text,
                figure: None,
                table: None,
              })
            } else if t == "paragraph" {
              let text = rx_read_str(bm, "text", loc + ".text", errs)
              blocks.push({
                kind: "paragraph",
                level: 0,
                text: text,
                figure: None,
                table: None,
              })
            } else if t == "figure" {
              match bm.get("model") {
                Some(@json.Json::Object(fm)) => {
                  let fig = rx_parse_figure(fm, refs, errs)
                  blocks.push({
                    kind: "figure",
                    level: 0,
                    text: "",
                    figure: Some(fig),
                    table: None,
                  })
                }
                Some(_) =>
                  errs.push(
                    rx_err(
                      "params",
                      loc + ".model 必须是对象",
                      "figure block 的 model 与 figure_tikz 的 figure export model 相同",
                    ),
                  )
                None =>
                  errs.push(
                    rx_err(
                      "params",
                      loc + "(figure)缺少 model 对象",
                      "figure block 形如 {type:\"figure\",model:{…}}",
                    ),
                  )
              }
            } else if t == "table" {
              let tb = rx_parse_table_block(bm, refs, errs, loc)
              blocks.push({
                kind: "table",
                level: 0,
                text: "",
                figure: None,
                table: Some(tb),
              })
            } else if t != "" {
              errs.push(
                rx_err(
                  "params",
                  loc + ".type「" + t + "」不支持",
                  "只支持 heading|paragraph|figure|table;未知块不静默丢弃",
                ),
              )
            }
          }
          _ =>
            errs.push(
              rx_err(
                "params",
                loc + " 必须是对象",
                "block 应为 {type:\"heading\"|\"paragraph\"|\"figure\"|\"table\",…}",
              ),
            )
        }
        i += 1
      }
    }
    Some(_) =>
      errs.push(
        rx_err("params", "report.blocks 必须是数组", "blocks 按文档顺序排列;可为 [] 或省略"),
      )
  }
  { title: title, toc: toc, blocks: blocks, refs: refs, warnings: warnings }
}

// ======================= report 渲染 =======================

///|
/// 为 row/formula/result refs 分配 \phantomsection\label 锚点 key(report 顶部):
///   - 显式合法 key 优先;否则 labelId 的 FNV 哈希(前缀 row:/form:/res:);
///   - 两者皆无 → 不建锚点(渲染时 ?? + unresolved);
///   - 同一 labelId(或同一无 labelId 的 key)视为同一目标共享锚点;不同目标
///     撞 key 时加 _2… 并 warning;与图/表 \label 撞 key 时也改锚点(避免
///     multiply defined labels)。
fn rx_collect_anchors(
  refs : Map[String, R2ExportRef],
  anchors : Map[String, String],
  order : Array[String],
  used : Map[String, String],
  warnings : Array[String],
) -> Unit {
  for name, info in refs {
    let kind = info.kind
    if kind == "row" || kind == "formula" || kind == "result" {
      let base = if rx_key_valid(info.key) {
        info.key
      } else if !info.label_id.is_empty() {
        rx_hash_key(rx_prefix_for_kind(kind), info.label_id)
      } else {
        ""
      }
      if !base.is_empty() {
        let already = match anchors.get(name) {
          Some(_) => true
          None => false
        }
        if !already {
          let sig = if !info.label_id.is_empty() {
            "id:" + info.label_id
          } else if !info.cell_id.is_empty() {
            "cell:" + info.cell_id
          } else {
            "key:" + base
          }
          let mut key = base
          let mut n = 2
          let mut settled = false
          while !settled {
            match used.get(key) {
              Some(prev) =>
                if prev == sig {
                  settled = true
                } else {
                  key = base + "_" + n.to_string()
                  n += 1
                }
              None => {
                used[key] = sig
                order.push(key)
                settled = true
              }
            }
          }
          if key != base {
            warnings.push(
              "row/formula/result 锚点 key「" +
              base +
              "」与其他标签/锚点重复,已改写为「" +
              key +
              "」",
            )
          }
          anchors[name] = key
        }
      }
    }
  }
}

///|
fn rx_report_has_kind(report : R2ExportReport, kind : String) -> Bool {
  for block in report.blocks {
    if block.kind == kind {
      return true
    }
  }
  false
}

///|
fn rx_report_needs_booktabs(report : R2ExportReport) -> Bool {
  for block in report.blocks {
    match block.table {
      Some(t) => {
        let s = t.tabular
        if s.contains("\\toprule") ||
          s.contains("\\midrule") ||
          s.contains("\\bottomrule") ||
          s.contains("\\addlinespace") ||
          s.contains("\\cmidrule") {
          return true
        }
      }
      None => ()
    }
  }
  false
}

///|
/// 整篇 LaTeX 导出:
///   1) 为 figure/table block 分配去重后的 ASCII key;
///   2) 为 row/formula/result refs 分配并输出顶部 hyperref 锚点;
///   3) title → toc → blocks 按序渲染(heading→section/subsection/subsubsection,
///      paragraph 原文本,figure/table 环境;caption 永远紧邻且先于 label);
///   4) 依实际内容是否含非 ASCII 选 ctexart/XeLaTeX 或 article/pdfLaTeX。
fn rx_export_report(report : R2ExportReport) -> RxReportOutput {
  let warnings : Array[String] = []
  for w in report.warnings {
    warnings.push(w)
  }
  // 各 block 模型内的 warnings 依文档顺序汇入(随后才是 key 去重/锚点等警告)。
  for block in report.blocks {
    match block.figure {
      Some(fig) =>
        for w in fig.warnings {
          warnings.push(w)
        }
      None => ()
    }
    match block.table {
      Some(t) =>
        for w in t.warnings {
          warnings.push(w)
        }
      None => ()
    }
  }
  // 1) 图/表标签:按 block 顺序分配最终 key。
  let labels : Array[RxLabel] = []
  let used : Map[String, Bool] = Map([])
  let mut bi = 0
  for block in report.blocks {
    if block.kind == "figure" {
      match block.figure {
        Some(fig) => {
          let what = "figure[" + bi.to_string() + "]"
          let requested = rx_requested_label_key(
            "figure",
            fig.explicit_key,
            fig.label_id,
            fig.cell_id,
            fig.label_name,
            fig.refs,
            warnings,
            what,
          )
          let key = rx_assign_key(requested, what, used, warnings)
          labels.push({
            kind: "figure",
            label_name: fig.label_name,
            label_id: fig.label_id,
            cell_id: fig.cell_id,
            requested_key: requested,
            key: key,
          })
        }
        None => ()
      }
    } else if block.kind == "table" {
      match block.table {
        Some(t) => {
          let what = "table[" + bi.to_string() + "]"
          let requested = rx_requested_label_key(
            "table",
            t.explicit_key,
            t.label_id,
            t.cell_id,
            t.label_name,
            t.refs,
            warnings,
            what,
          )
          let key = rx_assign_key(requested, what, used, warnings)
          labels.push({
            kind: "table",
            label_name: t.label_name,
            label_id: t.label_id,
            cell_id: t.cell_id,
            requested_key: requested,
            key: key,
          })
        }
        None => ()
      }
    }
    bi += 1
  }
  let emitted : Map[String, Bool] = Map([])
  for label in labels {
    emitted[label.key] = true
  }
  // 2) row/formula/result 锚点(只用于报告的 \hyperref;单图文档不建锚点)。
  let anchors : Map[String, String] = Map([])
  let anchor_order : Array[String] = []
  let anchor_used : Map[String, String] = Map([])
  for label in labels {
    anchor_used[label.key] = "__label__"
  }
  rx_collect_anchors(report.refs, anchors, anchor_order, anchor_used, warnings)
  for block in report.blocks {
    match block.figure {
      Some(fig) => rx_collect_anchors(fig.refs, anchors, anchor_order, anchor_used, warnings)
      None => ()
    }
    match block.table {
      Some(t) => rx_collect_anchors(t.refs, anchors, anchor_order, anchor_used, warnings)
      None => ()
    }
  }
  let ctx : RxRenderCtx = {
    labels: labels,
    emitted: emitted,
    anchors: anchors,
    is_report: true,
    unresolved: [],
  }
  // 3) 正文。
  let b = StringBuilder()
  b.write_string("\\begin{document}\n")
  if anchor_order.length() > 0 {
    b.write_string("% hyperref anchors for row/formula/result targets\n")
    for k in anchor_order {
      b.write_string("\\phantomsection\\label{" + k + "}\n")
    }
  }
  let title_tex = rx_render_text(report.title, report.refs, ctx, "title")
  b.write_string("\\title{" + title_tex + "}\n")
  b.write_string("\\author{}\n")
  b.write_string("\\date{}\n")
  b.write_string("\\maketitle\n")
  if report.toc {
    b.write_string("\\tableofcontents\n")
  }
  let mut bi2 = 0
  let mut li = 0
  for block in report.blocks {
    let loc = bi2.to_string()
    if block.kind == "heading" {
      let t = rx_render_text(block.text, report.refs, ctx, "heading[" + loc + "]")
      let cmd = if block.level == 2 {
        "\\subsection"
      } else if block.level == 3 {
        "\\subsubsection"
      } else {
        "\\section"
      }
      b.write_string("\n" + cmd + "{" + t + "}\n")
    } else if block.kind == "paragraph" {
      let t = rx_render_text(block.text, report.refs, ctx, "paragraph[" + loc + "]")
      b.write_string("\n" + t + "\n")
    } else if block.kind == "figure" {
      match block.figure {
        Some(fig) => {
          let key = if li < ctx.labels.length() {
            ctx.labels[li].key
          } else {
            ""
          }
          li += 1
          let caption_raw = if !fig.caption.is_empty() {
            fig.caption
          } else {
            fig.title
          }
          let caption_tex = rx_render_text(
            caption_raw,
            fig.refs,
            ctx,
            "figure[" + loc + "].caption",
          )
          let tikz = rx_tikz_body(fig)
          b.write_string(
            "\n\\begin{figure}[htbp]\n\\centering\n" +
            tikz +
            "\n\\caption{" +
            caption_tex +
            "}\\label{" +
            key +
            "}\n\\end{figure}\n",
          )
        }
        None => ()
      }
    } else if block.kind == "table" {
      match block.table {
        Some(t) => {
          let key = if li < ctx.labels.length() {
            ctx.labels[li].key
          } else {
            ""
          }
          li += 1
          let caption_tex = rx_render_text(
            t.caption,
            t.refs,
            ctx,
            "table[" + loc + "].caption",
          )
          let tab = rx_trim(t.tabular)
          b.write_string(
            "\n\\begin{table}[htbp]\n\\centering\n\\caption{" +
            caption_tex +
            "}\\label{" +
            key +
            "}\n\\small\n" +
            tab +
            "\n\\end{table}\n",
          )
        }
        None => ()
      }
    }
    bi2 += 1
  }
  b.write_string("\n\\end{document}\n")
  let body = b.to_string()
  // 4) 文档类/导言:中文(任一非 ASCII)用 ctexart+XeLaTeX,否则 article+pdfLaTeX。
  //    body 已含所有渲染后的用户文本与 table tabular 原文,故检测覆盖全部内容。
  let chinese = rx_has_non_ascii(body)
  let has_figure = rx_report_has_kind(report, "figure")
  let has_table = rx_report_has_kind(report, "table")
  let booktabs = rx_report_needs_booktabs(report)
  let tex = rx_preamble(chinese, true, has_figure, has_table, booktabs) + body
  { tex: tex, warnings: warnings, unresolved: ctx.unresolved }
}
