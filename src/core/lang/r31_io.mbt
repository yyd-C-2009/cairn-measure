// R3.1–R3.2 数据处理内核(一):CSV/TSV 解析、导入预览、请求数据集 -> VTable。
// 记录解析支持引号、"" 转义、内嵌分隔符/换行、CRLF/LF;BOM 忽略;
// 每条记录保留物理起始行号(1 起);空白行跳过但行号照常计数。
// 数值文本按 double 解析;缺测标记与空字段置缺测;非数值文本按缺测保留原因。

///|
fn r31_trim(s : String) -> String {
  s.trim().to_owned()
}

///|
fn r31_contains_str(arr : Array[String], s : String) -> Bool {
  for x in arr {
    if x == s {
      return true
    }
  }
  false
}

///|
fn r31_parse_double_text(s : String) -> Double? {
  let t = r31_trim(s)
  if t == "" {
    return None
  }
  match (@string.from_str(t) catch { _ => return None }) {
    d => {
      let d : Double = d
      if d.is_finite() {
        Some(d)
      } else {
        None
      }
    }
  }
}

///|
fn r31_default_missing() -> Array[String] {
  ["", "NA", "N/A", "NaN", "nan", "null", "NULL", "—", "-"]
}

///|
fn r31_missing_tokens(input : Array[String]) -> Array[String] {
  if input.length() == 0 {
    return r31_default_missing()
  }
  let out : Array[String] = []
  out.push("")
  for t in input {
    let tt = r31_trim(t)
    if !r31_contains_str(out, tt) {
      out.push(tt)
    }
  }
  out
}

///|
fn r31_is_missing_raw(raw : String, tokens : Array[String]) -> Bool {
  let t = r31_trim(raw)
  r31_contains_str(tokens, t)
}

// ======================= 导入预览类型(协议层序列化) =======================

///|
pub(all) struct R31PreviewCell {
  raw : String
  missing : Bool
  numeric : Bool
  text : Bool
}

///|
pub(all) struct R31PreviewRow {
  line : Int32
  cells : Array[R31PreviewCell]
}

///|
pub(all) struct R31PreviewColumn {
  index : Int32
  header : String
  header_name : String
  header_unit : String
  name : String
  kind : String
  non_missing : Int32
  missing : Int32
  numeric : Int32
  text : Int32
  samples : Array[String]
  min : Double?
  max : Double?
}

///|
pub(all) struct R31Preview {
  format : String
  delimiter_name : String
  delimiter : String
  header : Array[String]
  columns : Array[R31PreviewColumn]
  rows : Array[R31PreviewRow]
  total_records : Int32
  data_rows : Int32
  warnings : Array[String]
}

// ======================= 分隔文本解析 =======================

///|
priv struct R31Record {
  line : Int32
  fields : Array[String]
}

///|
fn r31_detect_delimiter(text : String) -> String {
  let n = text.length()
  let mut i = 0
  while i < n && (text[i].to_int() == 0x0A || text[i].to_int() == 0x0D) {
    i += 1
  }
  let mut commas = 0
  let mut tabs = 0
  let mut semis = 0
  let mut in_q = false
  while i < n {
    let c = text[i].to_int()
    if in_q {
      if c == 0x22 {
        if i + 1 < n && text[i + 1].to_int() == 0x22 {
          i += 2
          continue
        }
        in_q = false
      }
    } else if c == 0x22 {
      in_q = true
    } else if c == 0x0A || c == 0x0D {
      break
    } else if c == 0x2C {
      commas += 1
    } else if c == 0x09 {
      tabs += 1
    } else if c == 0x3B {
      semis += 1
    }
    i += 1
  }
  if tabs > commas && tabs >= semis && tabs > 0 {
    "\t"
  } else if semis > commas && semis > 0 {
    ";"
  } else {
    ","
  }
}

///|
fn r31_resolve_delimiter(
  format : String,
  text : String,
  delimiter : String,
) -> Result[(String, String), String] {
  let f = r31_trim(format).to_lower()
  let d0 = r31_trim(delimiter)
  if d0 != "" {
    let c = d0[0].to_int()
    if d0.length() != 1 || !(c == 0x2C || c == 0x09 || c == 0x3B) {
      return Err("delimiter 只能是 \",\"、\"\\t\" 或 \";\" 的单个字符")
    }
    let fmt = if c == 0x09 { "tsv" } else { "csv" }
    return Ok((fmt, d0))
  }
  if f == "csv" {
    return Ok(("csv", ","))
  }
  if f == "tsv" {
    return Ok(("tsv", "\t"))
  }
  if f != "" && f != "auto" {
    return Err("未知的导入格式「\{format}」;支持 csv、tsv 或 auto")
  }
  let d = r31_detect_delimiter(text)
  let fmt = if d == "\t" { "tsv" } else { "csv" }
  Ok((fmt, d))
}

///|
fn r31_parse_records(text : String, delim : String) -> Result[Array[R31Record], String] {
  let out : Array[R31Record] = []
  let n = text.length()
  let dcode = delim[0].to_int()
  let mut i = 0
  if n > 0 && text[0].to_int() == 0xFEFF {
    i = 1
  }
  let mut line = 1
  while i < n {
    let rec_line = line
    let fields : Array[String] = []
    let mut sb = StringBuilder()
    let mut in_quotes = false
    let mut have_any = false
    let mut field_started_quote = false
    let mut done = false
    while i < n && !done {
      let c = text[i].to_int()
      if in_quotes {
        if c == 0x22 {
          if i + 1 < n && text[i + 1].to_int() == 0x22 {
            sb.write_string("\"")
            i += 2
          } else {
            in_quotes = false
            i += 1
          }
        } else if c == 0x0D {
          if i + 1 < n && text[i + 1].to_int() == 0x0A {
            i += 2
          } else {
            i += 1
          }
          sb.write_string("\n")
          line += 1
        } else if c == 0x0A {
          sb.write_string("\n")
          line += 1
          i += 1
        } else {
          sb.write_string(text[i:i + 1].to_owned())
          i += 1
        }
      } else if c == 0x22 && sb.to_string().trim().is_empty() && !field_started_quote {
        sb = StringBuilder()
        in_quotes = true
        field_started_quote = true
        have_any = true
        i += 1
      } else if c == dcode {
        fields.push(sb.to_string())
        sb = StringBuilder()
        field_started_quote = false
        have_any = true
        i += 1
      } else if c == 0x0A || c == 0x0D {
        if c == 0x0D && i + 1 < n && text[i + 1].to_int() == 0x0A {
          i += 2
        } else {
          i += 1
        }
        line += 1
        done = true
      } else {
        sb.write_string(text[i:i + 1].to_owned())
        if c > 0x20 {
          have_any = true
        }
        i += 1
      }
    }
    if in_quotes {
      return Err("CSV/TSV 第 \{rec_line} 行存在未闭合的引号")
    }
    fields.push(sb.to_string())
    if have_any || fields.length() > 1 {
      out.push({ line: rec_line, fields })
    }
  }
  Ok(out)
}

///|
fn r31_split_header_unit(raw : String) -> (String, String) {
  let t = r31_trim(raw)
  if t.length() > 2 {
    let last = t[t.length() - 1].to_int()
    let close = if last == 0x5D {
      0x5B
    } else if last == 0x29 {
      0x28
    } else {
      -1
    }
    if close >= 0 {
      let mut k = t.length() - 2
      while k >= 0 {
        if t[k].to_int() == close {
          let base = r31_trim(t[:k].to_owned())
          let unit = r31_trim(t[k + 1:t.length() - 1].to_owned())
          if base != "" && unit != "" {
            return (base, unit)
          }
          break
        }
        k -= 1
      }
    }
  }
  (t, "")
}

///|
fn r31_sanitize_ident(raw : String, fallback : String) -> String {
  let b = StringBuilder()
  let t = r31_trim(raw)
  let mut i = 0
  while i < t.length() {
    let u = t[i].to_int()
    let keep = (u >= 0x30 && u <= 0x39) ||
      (u >= 0x41 && u <= 0x5A) ||
      (u >= 0x61 && u <= 0x7A) ||
      u == 0x5F ||
      u >= 0x80
    if keep {
      b.write_string(t[i:i + 1].to_owned())
    } else {
      b.write_string("_")
    }
    i += 1
  }
  let mut s = b.to_string()
  if s == "" || s == "_" {
    s = fallback
  }
  if s.length() > 0 && s[0].to_int() >= 0x30 && s[0].to_int() <= 0x39 {
    s = "c_" + s
  }
  s
}

///|
fn r31_parse_unit_opt(text : String) -> Array[UnitAtom] {
  let t = r31_trim(text)
  if t == "" {
    return []
  }
  match parse_unit_atoms(t) {
    Ok(a) => a
    Err(_) => []
  }
}

///|
fn r31_parse_unit_checked(text : String) -> Result[Array[UnitAtom], String] {
  let t = r31_trim(text)
  if t == "" {
    return Ok([])
  }
  parse_unit_atoms(t)
}

///|
pub fn r31_preview_raw(
  format : String,
  text : String,
  delimiter : String,
  has_header : Bool,
  missing_in : Array[String],
  max_rows : Int32,
) -> Result[R31Preview, String] {
  let (fmt, delim) = match r31_resolve_delimiter(format, text, delimiter) {
    Ok(x) => x
    Err(e) => return Err(e)
  }
  let recs = match r31_parse_records(text, delim) {
    Ok(r) => r
    Err(e) => return Err(e)
  }
  if recs.length() == 0 {
    return Err("CSV/TSV 内容为空(没有任何记录)")
  }
  let tokens = r31_missing_tokens(missing_in)
  let header_raw : Array[String] = []
  let data_recs : Array[R31Record] = []
  if has_header {
    for f in recs[0].fields {
      header_raw.push(r31_trim(f))
    }
    for i in 1..<recs.length() {
      data_recs.push(recs[i])
    }
  } else {
    for r in recs {
      data_recs.push(r)
    }
  }
  let mut max_fields = 0
  for r in data_recs {
    if r.fields.length() > max_fields {
      max_fields = r.fields.length()
    }
  }
  let mut ncols = if has_header {
    header_raw.length()
  } else {
    max_fields
  }
  if max_fields > ncols {
    ncols = max_fields
  }
  if ncols == 0 {
    ncols = 1
  }
  let header : Array[String] = []
  for j in 0..<ncols {
    if has_header && j < header_raw.length() {
      header.push(header_raw[j])
    } else {
      header.push("col" + (j + 1).to_string())
    }
  }
  let non_missing : Array[Int32] = Array::make(ncols, 0)
  let miss_cnt : Array[Int32] = Array::make(ncols, 0)
  let num_cnt : Array[Int32] = Array::make(ncols, 0)
  let txt_cnt : Array[Int32] = Array::make(ncols, 0)
  let mins : Array[Double] = Array::make(ncols, 0.0)
  let maxs : Array[Double] = Array::make(ncols, 0.0)
  let has_min : Array[Bool] = Array::make(ncols, false)
  let samples : Array[Array[String]] = []
  for _j in 0..<ncols {
    let s : Array[String] = []
    samples.push(s)
  }
  let warnings : Array[String] = []
  let preview_rows : Array[R31PreviewRow] = []
  let limit = if max_rows <= 0 {
    20
  } else if max_rows > 200 {
    200
  } else {
    max_rows
  }
  for rec in data_recs {
    let cells : Array[R31PreviewCell] = []
    if rec.fields.length() != ncols && warnings.length() < 20 {
      let tail = if rec.fields.length() < ncols {
        "(短行按缺测补齐)"
      } else {
        "(多余列已忽略)"
      }
      warnings.push(
        "第 \{rec.line} 行有 \{rec.fields.length()} 列,期望 \{ncols} 列" + tail,
      )
    }
    for j in 0..<ncols {
      let raw = if j < rec.fields.length() {
        r31_trim(rec.fields[j])
      } else {
        ""
      }
      let miss = j >= rec.fields.length() ||
        r31_is_missing_raw(raw, tokens)
      let num = if miss {
        None
      } else {
        r31_parse_double_text(raw)
      }
      let is_num = num is Some(_)
      let is_txt = !miss && !is_num
      if miss {
        miss_cnt[j] = miss_cnt[j] + 1
      } else {
        non_missing[j] = non_missing[j] + 1
        if samples[j].length() < 4 {
          samples[j].push(raw)
        }
        match num {
          Some(v) => {
            num_cnt[j] = num_cnt[j] + 1
            if !has_min[j] {
              mins[j] = v
              maxs[j] = v
              has_min[j] = true
            } else {
              if v < mins[j] {
                mins[j] = v
              }
              if v > maxs[j] {
                maxs[j] = v
              }
            }
          }
          None => txt_cnt[j] = txt_cnt[j] + 1
        }
      }
      cells.push({ raw, missing: miss, numeric: is_num, text: is_txt })
    }
    if preview_rows.length() < limit {
      preview_rows.push({ line: rec.line, cells })
    }
  }
  let columns : Array[R31PreviewColumn] = []
  let used : Array[String] = []
  for j in 0..<ncols {
    let (base, unit_hint) = r31_split_header_unit(header[j])
    let mut nm = r31_sanitize_ident(base, "c" + (j + 1).to_string())
    if r31_contains_str(used, nm) {
      let mut k = 2
      while r31_contains_str(used, nm + "_" + k.to_string()) {
        k += 1
      }
      nm = nm + "_" + k.to_string()
    }
    used.push(nm)
    let kind = if num_cnt[j] > 0 && txt_cnt[j] > 0 {
      "mixed"
    } else if num_cnt[j] > 0 {
      "number"
    } else if txt_cnt[j] > 0 {
      "text"
    } else {
      "empty"
    }
    let mn : Double? = if has_min[j] {
      Some(mins[j])
    } else {
      None
    }
    let mx : Double? = if has_min[j] {
      Some(maxs[j])
    } else {
      None
    }
    columns.push({
      index: j,
      header: header[j],
      header_name: base,
      header_unit: unit_hint,
      name: nm,
      kind,
      non_missing: non_missing[j],
      missing: miss_cnt[j],
      numeric: num_cnt[j],
      text: txt_cnt[j],
      samples: samples[j],
      min: mn,
      max: mx,
    })
  }
  let dname = if delim == "\t" {
    "tab"
  } else if delim == ";" {
    "semicolon"
  } else {
    "comma"
  }
  Ok({
    format: fmt,
    delimiter_name: dname,
    delimiter: delim,
    header,
    columns,
    rows: preview_rows,
    total_records: data_recs.length(),
    data_rows: data_recs.length(),
    warnings,
  })
}

// ======================= 数据集 -> VTable =======================

///|
priv struct R31OutCol {
  field_idx : Int32
  key : String
  name : String
  unit_atoms : Array[UnitAtom]
  unit_text : String
  title : String
  error_of : String
}

///|
fn r31_find_col_by_name(table : TableData, name : String) -> TableColumn? {
  for col in table.columns {
    if col.key == name || col.name == name || col.source == name {
      return Some(col)
    }
  }
  None
}

///|
fn r31_find_col_index(table : TableData, name : String) -> Int32 {
  for i, col in table.columns {
    if col.key == name || col.name == name || col.source == name {
      return i
    }
  }
  -1
}

///|
fn r31_find_header_idx(
  header : Array[String],
  ncols : Int32,
  source : String,
) -> Int32 {
  let s = r31_trim(source)
  if s == "" {
    return -1
  }
  if s.length() > 1 && s[0].to_int() == 0x23 {
    let num = r31_trim(s[1:].to_owned())
    match r31_parse_double_text(num) {
      Some(v) => {
        let idx = v.to_int() - 1
        if idx >= 0 && idx < ncols {
          return idx
        }
      }
      None => ()
    }
  }
  for j in 0..<ncols {
    if j < header.length() && r31_trim(header[j]) == s {
      return j
    }
  }
  for j in 0..<ncols {
    if j < header.length() {
      let (base, _u) = r31_split_header_unit(header[j])
      if r31_trim(base) == s {
        return j
      }
    }
  }
  -1
}

///|
fn r31_make_table_value_array(
  values : Array[Value],
  keys : Array[String],
  source : String,
) -> Value {
  let n = values.length()
  let ks : Array[String] = []
  if keys.length() == n {
    for k in keys {
      ks.push(k)
    }
  } else {
    for i in 0..<n {
      ks.push((i + 1).to_string())
    }
  }
  VArray(ArrayData::{
    data: values,
    shape: [n],
    row_keys: ks,
    source,
    cleared: false,
    proto: None,
  })
}

///|
fn r31_value_from_canonical(
  val : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Value {
  let folded = b_fold_if_dimensionless(b_normalize_atoms(atoms))
  if folded.length() == 0 {
    return VReal(val)
  }
  match unit_factor(folded) {
    Ok(f) =>
      if f > 0.0 && f.is_finite() {
        match measure_make_plain(val / f, folded, source) {
          Ok(m) => VMeasure(m)
          Err(_) => VReal(val)
        }
      } else {
        VReal(val)
      }
    Err(_) => VReal(val)
  }
}

///|
fn r31_build_dataset(spec : DatasetSpec) -> Result[TableData, String] {
  r31_build_dataset_doc(spec, "")
}

///|
/// R4.0 带文档身份的版本:CSV/数据集误差来源 ID = doc/数据位置,避免跨文档碰撞。
fn r31_build_dataset_doc(
  spec : DatasetSpec,
  doc_id : String,
) -> Result[TableData, String] {
  let delim = match r31_resolve_delimiter(spec.format, spec.text, spec.delimiter) {
    Ok(x) => x.1
    Err(e) => return Err(e)
  }
  let recs = match r31_parse_records(spec.text, delim) {
    Ok(r) => r
    Err(e) => return Err(e)
  }
  if recs.length() == 0 {
    return Err("数据集「\{spec.name}」为空(没有任何记录)")
  }
  let tokens = r31_missing_tokens(spec.missing)
  let header_raw : Array[String] = []
  let data_recs : Array[R31Record] = []
  if spec.has_header {
    for f in recs[0].fields {
      header_raw.push(r31_trim(f))
    }
    for i in 1..<recs.length() {
      data_recs.push(recs[i])
    }
  } else {
    for r in recs {
      data_recs.push(r)
    }
  }
  let mut max_fields = 0
  for r in data_recs {
    if r.fields.length() > max_fields {
      max_fields = r.fields.length()
    }
  }
  let mut ncols = if spec.has_header {
    header_raw.length()
  } else {
    max_fields
  }
  if max_fields > ncols {
    ncols = max_fields
  }
  if ncols == 0 {
    return Err("数据集「\{spec.name}」没有可用列")
  }
  let header : Array[String] = []
  for j in 0..<ncols {
    if spec.has_header && j < header_raw.length() {
      header.push(header_raw[j])
    } else {
      header.push("col" + (j + 1).to_string())
    }
  }
  let active : Array[R31OutCol] = []
  let used_names : Array[String] = ["row"]
  let default_names : Array[String] = []
  let used_def : Array[String] = ["row"]
  for j in 0..<ncols {
    let (base, _uh) = r31_split_header_unit(header[j])
    let mut nm = r31_sanitize_ident(base, "c" + (j + 1).to_string())
    if r31_contains_str(used_def, nm) {
      let mut k = 2
      while r31_contains_str(used_def, nm + "_" + k.to_string()) {
        k += 1
      }
      nm = nm + "_" + k.to_string()
    }
    used_def.push(nm)
    default_names.push(nm)
  }
  if spec.columns.length() == 0 {
    for j in 0..<ncols {
      let (base, unit_hint) = r31_split_header_unit(header[j])
      let mut nm = r31_sanitize_ident(base, "c" + (j + 1).to_string())
      if r31_contains_str(used_names, nm) {
        let mut k = 2
        while r31_contains_str(used_names, nm + "_" + k.to_string()) {
          k += 1
        }
        nm = nm + "_" + k.to_string()
      }
      used_names.push(nm)
      let uatoms = r31_parse_unit_opt(unit_hint)
      let utext = if uatoms.length() > 0 {
        r31_trim(unit_hint)
      } else {
        ""
      }
      let ttl = if header[j] != nm {
        header[j]
      } else {
        ""
      }
      active.push({
        field_idx: j,
        key: nm,
        name: nm,
        unit_atoms: uatoms,
        unit_text: utext,
        title: ttl,
        error_of: "",
      })
    }
  } else {
    for c in spec.columns {
      if c.ignore {
        continue
      }
      let mut idx = r31_find_header_idx(header, ncols, c.source)
      if idx < 0 {
        for j in 0..<ncols {
          if default_names[j] == c.source {
            idx = j
            break
          }
        }
      }
      if idx < 0 {
        return Err(
          "数据集「\{spec.name}」列映射引用了不存在的列「\{c.source}」",
        )
      }
      let (base, unit_hint) = r31_split_header_unit(header[idx])
      let raw_name = r31_trim(c.name)
      let base_name = if raw_name != "" {
        raw_name
      } else {
        r31_sanitize_ident(base, "c" + (idx + 1).to_string())
      }
      let mut nm = r31_sanitize_ident(base_name, "c" + (idx + 1).to_string())
      if r31_contains_str(used_names, nm) {
        let mut k = 2
        while r31_contains_str(used_names, nm + "_" + k.to_string()) {
          k += 1
        }
        nm = nm + "_" + k.to_string()
      }
      used_names.push(nm)
      let unit_text_in = r31_trim(c.unit)
      let hint_ok = r31_parse_unit_opt(unit_hint).length() > 0
      let unit_text = if unit_text_in != "" {
        unit_text_in
      } else if hint_ok {
        r31_trim(unit_hint)
      } else {
        ""
      }
      let atoms = match r31_parse_unit_checked(unit_text) {
        Ok(a) => a
        Err(e) => {
          return Err("数据集「\{spec.name}」列「\{nm}」单位无法解析:\{e}")
        }
      }
      let ut = if atoms.length() > 0 {
        unit_text
      } else {
        ""
      }
      let ttl = if header[idx] != nm {
        header[idx]
      } else {
        ""
      }
      active.push({
        field_idx: idx,
        key: nm,
        name: nm,
        unit_atoms: atoms,
        unit_text: ut,
        title: ttl,
        error_of: r31_trim(c.error_of),
      })
    }
  }
  if active.length() == 0 {
    return Err("数据集「\{spec.name}」没有可用数据列(全部被忽略)")
  }
  let err_target : Array[Int32] = []
  let err_source : Array[Int32] = []
  let drop : Array[Bool] = []
  for _c in active {
    drop.push(false)
  }
  for i, c in active {
    if c.error_of != "" {
      let mut target = -1
      for j, cc in active {
        if cc.name == c.error_of || cc.key == c.error_of {
          target = j
          break
        }
      }
      if target < 0 {
        return Err(
          "数据集「\{spec.name}」列「\{c.name}」的误差目标「\{c.error_of}」不存在",
        )
      }
      if target == i {
        return Err("数据集「\{spec.name}」列「\{c.name}」不能作为自身的误差列")
      }
      err_target.push(target)
      err_source.push(i)
      drop[i] = true
    }
  }
  let row_keys : Array[String] = []
  for r in data_recs {
    row_keys.push(r.line.to_string())
  }
  let src = "dataset[\"" + spec.name + "\"]"
  let columns : Array[TableColumn] = []
  let domain_cells : Array[TableCell] = []
  for r in data_recs {
    domain_cells.push({
      state: DSValid,
      value: Some(VInt(r.line.to_int64())),
      reason: "",
    })
  }
  columns.push({
    key: "row",
    name: "row",
    source: "row",
    constraint: "",
    unit: "",
    hidden: false,
    cells: domain_cells,
    title: "原始行号",
    format: "auto",
    align: "right",
  })
  for ci, c in active {
    if drop[ci] {
      continue
    }
    let mut err_ci = -1
    for k in 0..<err_target.length() {
      if err_target[k] == ci {
        err_ci = err_source[k]
        break
      }
    }
    let cells : Array[TableCell] = []
    for r in data_recs {
      if c.field_idx >= r.fields.length() {
        cells.push({
          state: DSMissing,
          value: None,
          reason: "缺测(该行列数不足)",
        })
        continue
      }
      let raw = r31_trim(r.fields[c.field_idx])
      if r31_is_missing_raw(raw, tokens) {
        cells.push({ state: DSMissing, value: None, reason: "缺测" })
        continue
      }
      let num = match r31_parse_double_text(raw) {
        Some(v) => v
        None => {
          cells.push({
            state: DSMissing,
            value: None,
            reason: "非数值文本「\{raw}」按缺测处理",
          })
          continue
        }
      }
      let mut sigma = 0.0
      let mut has_err = false
      if err_ci >= 0 {
        let ec = active[err_ci]
        let eraw = if ec.field_idx < r.fields.length() {
          r31_trim(r.fields[ec.field_idx])
        } else {
          ""
        }
        if ec.field_idx < r.fields.length() &&
          !r31_is_missing_raw(eraw, tokens) {
          match r31_parse_double_text(eraw) {
            Some(ev) => {
              if ev < 0.0 {
                return Err(
                  "数据集「\{spec.name}」第 \{r.line} 行误差列「\{ec.name}」为负值",
                )
              }
              let e_atoms = if ec.unit_atoms.length() > 0 {
                ec.unit_atoms
              } else {
                c.unit_atoms
              }
              let tk = match unit_dim_key(c.unit_atoms) {
                Ok(k) => k
                Err(e) => return Err(e)
              }
              let ek = match unit_dim_key(e_atoms) {
                Ok(k) => k
                Err(e) => return Err(e)
              }
              if tk != ek {
                return Err(
                  "数据集「\{spec.name}」列「\{ec.name}」与误差目标「\{c.name}」量纲不一致",
                )
              }
              let tf = match unit_factor(c.unit_atoms) {
                Ok(f) => f
                Err(e) => return Err(e)
              }
              let ef = match unit_factor(e_atoms) {
                Ok(f) => f
                Err(e) => return Err(e)
              }
              sigma = ev * ef / tf
              has_err = true
            }
            None =>
              return Err(
                "数据集「\{spec.name}」第 \{r.line} 行误差列「\{ec.name}」不是数值:\{eraw}",
              )
          }
        }
      }
      let val : Value = if c.unit_atoms.length() > 0 || (has_err && sigma > 0.0) {
        match measure_make(
          num,
          sigma,
          c.unit_atoms,
          r40_source_id(doc_id, "\{src}:\{r.line}:\{c.name}"),
        ) {
          Ok(m) => VMeasure(m)
          Err(e) => {
            return Err("数据集「\{spec.name}」数值转换失败:\{e}")
          }
        }
      } else {
        VReal(num)
      }
      cells.push({ state: DSValid, value: Some(val), reason: "" })
    }
    let unit_out = if c.unit_text != "" {
      c.unit_text
    } else {
      r2_column_unit(cells)
    }
    columns.push({
      key: c.key,
      name: c.name,
      source: c.name,
      constraint: "",
      unit: unit_out,
      hidden: false,
      cells,
      title: c.title,
      format: "auto",
      align: "right",
    })
  }
  Ok({
    domain_name: "row",
    columns,
    row_keys,
    source: src,
    title: "数据集 " + spec.name,
  })
}
