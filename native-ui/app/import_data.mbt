// Cairn Measure native-ui · CSV/TSV 导入预览与数据集映射（阶段 3）
// 只在原生侧解析预览文本；实际数据集语义/掩码/单位换算仍由内核处理。

///|
struct CsvPreview {
  format : String
  delimiter : String
  has_header : Bool
  headers : Array[String]
  header_names : Array[String]
  header_units : Array[String]
  rows : Array[Array[String]]
  numeric : Array[Bool]
  missing_counts : Array[Int]
  samples : Array[String]
  total_rows : Int
}

///|
struct ImportColUI {
  source : String
  raw_header : String
  is_numeric : Bool
  name_s : @base.Store[String]
  unit_s : @base.Store[String]
  error_s : @base.Store[String]
}

///|
struct ImportState {
  text : String
  preview : CsvPreview
  name_s : @base.Store[String]
  cols : Array[ImportColUI]
}

///|
fn trim_s(s : String) -> String {
  s.trim().to_owned()
}

///|
fn chars_build(cs : Array[Char], from : Int, to : Int) -> String {
  let sb = StringBuilder()
  let hi = if to > cs.length() {
    cs.length()
  } else {
    to
  }
  let lo = if from < 0 {
    0
  } else {
    from
  }
  for i = lo; i < hi; i = i + 1 {
    sb.write_char(cs[i])
  }
  sb.to_string()
}

///|
fn ascii_digit(c : Char) -> Bool {
  c >= '0' && c <= '9'
}

///|
fn ascii_alpha(c : Char) -> Bool {
  (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
}

///|
fn sanitize_ident(name : String, fallback : String) -> String {
  let cs = name.to_array()
  let sb = StringBuilder()
  let mut started = false
  for c in cs {
    let code = c.to_int()
    if ascii_alpha(c) || ascii_digit(c) || c == '_' || code >= 128 {
      if !started && ascii_digit(c) {
        sb.write_char('c')
        sb.write_char('_')
      }
      sb.write_char(c)
      started = true
    } else if c == ' ' || c == '-' || c == '.' || c == '/' {
      if started {
        sb.write_char('_')
      }
    }
  }
  let out = trim_s(sb.to_string())
  if out == "" {
    fallback
  } else {
    out
  }
}

///|
fn is_missing_token(v : String) -> Bool {
  let t = trim_s(v)
  t == "" ||
  t == "NA" ||
  t == "N/A" ||
  t == "NaN" ||
  t == "nan" ||
  t == "null" ||
  t == "NULL" ||
  t == "—" ||
  t == "-"
}

///|
fn looks_numeric(v : String) -> Bool {
  let t = trim_s(v)
  if is_missing_token(t) {
    return false
  }
  let _ = @string.parse_double(t) catch { _ => return false }
  true
}

///|
fn detect_delimiter(chars : Array[Char]) -> Char {
  let mut c_comma = 0
  let mut c_tab = 0
  let mut c_semi = 0
  let mut in_q = false
  let mut i = 0
  while i < chars.length() {
    let c = chars[i]
    if c == '"' {
      in_q = !in_q
    } else if !in_q {
      if c == '\n' {
        break
      }
      if c == ',' {
        c_comma = c_comma + 1
      } else if c == '\t' {
        c_tab = c_tab + 1
      } else if c == ';' {
        c_semi = c_semi + 1
      }
    }
    i = i + 1
  }
  if c_tab > c_comma && c_tab >= c_semi {
    '\t'
  } else if c_semi > c_comma && c_semi > c_tab {
    ';'
  } else {
    ','
  }
}

///|
fn parse_records(chars : Array[Char], delim : Char) -> Array[Array[String]] {
  let rows : Array[Array[String]] = []
  let mut fields : Array[String] = []
  let mut sb = StringBuilder()
  let mut in_q = false
  let mut at_start = true
  let mut i = 0
  let n = chars.length()
  while i < n {
    let c = chars[i]
    if in_q {
      if c == '"' {
        if i + 1 < n && chars[i + 1] == '"' {
          sb.write_char('"')
          i = i + 2
        } else {
          in_q = false
          i = i + 1
        }
      } else {
        sb.write_char(c)
        i = i + 1
      }
    } else if c == '"' && at_start {
      in_q = true
      at_start = false
      i = i + 1
    } else if c == delim {
      fields.push(sb.to_string())
      sb = StringBuilder()
      at_start = true
      i = i + 1
    } else if c == '\n' {
      fields.push(sb.to_string())
      let rec = fields.copy()
      let blank = rec.length() == 1 && trim_s(rec[0]) == ""
      if !blank {
        rows.push(rec)
      }
      fields = []
      sb = StringBuilder()
      at_start = true
      i = i + 1
    } else if c == '\r' {
      i = i + 1
    } else {
      sb.write_char(c)
      at_start = false
      i = i + 1
    }
  }
  let tail = sb.to_string()
  if fields.length() > 0 || tail != "" {
    fields.push(tail)
    let blank = fields.length() == 1 && trim_s(fields[0]) == ""
    if !blank {
      rows.push(fields.copy())
    }
  }
  rows
}

///|
fn split_header_unit(raw : String) -> (String, String) {
  let t = trim_s(raw)
  let cs = t.to_array()
  let n = cs.length()
  if n >= 3 && cs[n - 1] == ']' {
    let mut k = n - 2
    while k >= 0 && cs[k] != '[' {
      k = k - 1
    }
    if k > 0 {
      let name = trim_s(chars_build(cs, 0, k))
      let unit = trim_s(chars_build(cs, k + 1, n - 1))
      if name != "" {
        return (name, unit)
      }
    }
  }
  if n >= 3 && cs[n - 1] == ')' {
    let mut k = n - 2
    while k >= 0 && cs[k] != '(' {
      k = k - 1
    }
    if k > 0 {
      let name = trim_s(chars_build(cs, 0, k))
      let unit = trim_s(chars_build(cs, k + 1, n - 1))
      if name != "" {
        return (name, unit)
      }
    }
  }
  (t, "")
}

///|
fn parse_csv_preview(text : String, _format_hint : String) -> CsvPreview {
  let cleaned = strip_bom(text)
  let chars = cleaned.to_array()
  let delim = detect_delimiter(chars)
  let records = parse_records(chars, delim)
  let format = if delim == '\t' {
    "tsv"
  } else {
    "csv"
  }
  let delim_str = delim.to_string()
  if records.length() == 0 {
    return {
      format,
      delimiter: delim_str,
      has_header: true,
      headers: [],
      header_names: [],
      header_units: [],
      rows: [],
      numeric: [],
      missing_counts: [],
      samples: [],
      total_rows: 0,
    }
  }
  // 首行含非数值单元格时视作表头
  let first = records[0]
  let mut header_like = false
  for v in first {
    if trim_s(v) != "" && !looks_numeric(v) {
      header_like = true
    }
  }
  let raw_headers : Array[String] = []
  let data_start = if header_like {
    1
  } else {
    0
  }
  let ncols = first.length()
  if header_like {
    for v in first {
      raw_headers.push(trim_s(v))
    }
  } else {
    for k = 0; k < ncols; k = k + 1 {
      raw_headers.push("col" + (k + 1).to_string())
    }
  }
  let data_rows : Array[Array[String]] = []
  for r = data_start; r < records.length(); r = r + 1 {
    data_rows.push(records[r])
  }
  let headers : Array[String] = []
  let header_names : Array[String] = []
  let header_units : Array[String] = []
  let seen : Map[String, Int] = Map([])
  for k = 0; k < raw_headers.length(); k = k + 1 {
    let raw = raw_headers[k]
    headers.push(raw)
    let (nm0, unit0) = split_header_unit(raw)
    let base = sanitize_ident(nm0, "col" + (k + 1).to_string())
    let count = match seen.get(base) {
      Some(c) => c + 1
      None => 1
    }
    seen[base] = count
    let nm = if count == 1 {
      base
    } else {
      base + "_" + count.to_string()
    }
    header_names.push(nm)
    header_units.push(unit0)
  }
  let numeric : Array[Bool] = []
  let missing_counts : Array[Int] = []
  let samples : Array[String] = []
  for k = 0; k < headers.length(); k = k + 1 {
    let mut any_num = false
    let mut miss = 0
    let mut sample = ""
    for row in data_rows {
      let v = if k < row.length() {
        row[k]
      } else {
        ""
      }
      if looks_numeric(v) {
        any_num = true
        if sample == "" {
          sample = trim_s(v)
        }
      } else {
        miss = miss + 1
      }
    }
    numeric.push(any_num)
    missing_counts.push(miss)
    samples.push(sample)
  }
  {
    format,
    delimiter: delim_str,
    has_header: header_like,
    headers,
    header_names,
    header_units,
    rows: data_rows,
    numeric,
    missing_counts,
    samples,
    total_rows: data_rows.length(),
  }
}

// ---------------- 原生导入预览 UI ----------------

///|
fn build_import_content(ctx : AppCtx) -> @widget.Node {
  match ctx.import_state {
    None => @ui.col([], height=0.0)
    Some(st) => {
      let prev = st.preview
      let children : Array[@widget.Node] = []
      let delim_text = if prev.delimiter == "\t" {
        "Tab"
      } else {
        prev.delimiter
      }
      children.push(
        @ui.text(
          "格式：" +
          prev.format +
          " · 分隔符：" +
          delim_text +
          " · " +
          prev.total_rows.to_string() +
          " 行 × " +
          prev.headers.length().to_string() +
          " 列（预览前 6 行）",
          font_size=17.0,
          color="text_secondary",
          wrap=true,
        ),
      )
      children.push(
        @ui.row(
          [
            @ui.text("数据集名称", font_size=19.0, wrap=false),
            @ui.input(st.name_s, width=240.0),
          ],
          column_gap=8.0,
        ),
      )
      children.push(
        @ui.text(
          "列映射：输出名留空=忽略；单位写入测量量；误差列填写目标输出列名（留空=无误差列）",
          font_size=17.0,
          color="text_secondary",
          wrap=true,
        ),
      )
      for c in st.cols {
        if c.is_numeric {
          children.push(
            @ui.row(
              [
                @ui.text(c.raw_header + " →", font_size=17.0, wrap=false, max_width=150.0, ellipsis=true),
                @ui.input(c.name_s, width=120.0, placeholder="列名"),
                @ui.input(c.unit_s, width=80.0, placeholder="单位"),
                @ui.input(c.error_s, width=130.0, placeholder="误差列"),
                @ui.text("数值列", font_size=11.0, color="text_secondary", wrap=false),
              ],
              column_gap=6.0,
            ),
          )
        } else {
          children.push(
            @ui.text(
              c.raw_header + "（非数值，将忽略）",
              font_size=17.0,
              color="text_secondary",
              wrap=false,
            ),
          )
        }
      }
      // 预览表：原始行号 + 各列
      let columns : Array[@ui.TableColumn] = [@ui.TableColumn::make("行", 50.0)]
      for h in prev.headers {
        columns.push(@ui.TableColumn::make(h, 0.0, sortable=false))
      }
      let rows : Array[@ui.TableRow] = []
      let n_show = if prev.rows.length() < 6 {
        prev.rows.length()
      } else {
        6
      }
      for r = 0; r < n_show; r = r + 1 {
        let cells : Array[String] = [(r + 1).to_string()]
        let row = prev.rows[r]
        for k = 0; k < prev.headers.length(); k = k + 1 {
          let v = if k < row.length() {
            row[k]
          } else {
            ""
          }
          cells.push(if is_missing_token(v) {
            "—"
          } else {
            trim_s(v)
          })
        }
        rows.push(@ui.TableRow::make(cells))
      }
      let rows_store = @base.Store::new(rows)
      children.push(@ui.table(columns, rows_store, width=900.0, row_height=26.0))
      @ui.scroll_view([@ui.col(children, row_gap=6.0, padding=4.0)], @ui.ScrollState::new(), height=430.0)
    }
  }
}

///|
fn import_dialog_node(ctx : AppCtx) -> @widget.Node {
  let content = @widget.bind_node(
    ctx.import_gen.signal(),
    fn(_rev : Int) -> @widget.Node { build_import_content(ctx) },
  )
  @ui.dialog(
    ctx.import_visible,
    "导入 CSV/TSV 数据预览",
    [content],
    confirm_text="导入",
    cancel_text="取消",
    on_confirm=fn() { import_confirm(ctx) },
    on_cancel=fn() {
      ctx.import_visible.set(false)
      ctx.status_s.set("已取消导入")
    },
    width=960.0,
  )
}

///|
fn open_import_preview(ctx : AppCtx, text : String, default_name : String) -> Bool {
  let prev = parse_csv_preview(text, "auto")
  if prev.headers.length() == 0 {
    ctx.banner_s.set("导入失败：文件为空或无法解析表头")
    return false
  }
  let name = sanitize_ident(default_name, "data")
  let cols : Array[ImportColUI] = []
  for k = 0; k < prev.headers.length(); k = k + 1 {
    cols.push({
      source: prev.headers[k],
      raw_header: prev.headers[k],
      is_numeric: prev.numeric[k],
      name_s: @base.Store::new(prev.header_names[k]),
      unit_s: @base.Store::new(prev.header_units[k]),
      error_s: @base.Store::new(""),
    })
  }
  ctx.import_state = Some({
    text: strip_bom(text),
    preview: prev,
    name_s: @base.Store::new(name),
    cols,
  })
  ctx.import_gen.set(ctx.import_gen.get() + 1)
  ctx.import_visible.set(true)
  ctx.status_s.set("已生成导入预览：" + prev.total_rows.to_string() + " 行")
  true
}

///|
fn path_stem(path : String) -> String {
  let norm = path.replace_all(old="\\", new="/")
  let parts = norm.split("/").to_array()
  let mut leaf = if parts.length() > 0 {
    parts[parts.length() - 1].to_string()
  } else {
    "data"
  }
  if leaf.contains(".") {
    let segs = leaf.split(".").to_array()
    leaf = segs[0].to_string()
  }
  leaf
}

///|
fn action_import_data(ctx : AppCtx) -> Unit {
  let dlg = @sys.FileDialog::new_open()
  dlg.set_filters("表格数据:.csv,.tsv,.txt|所有文件:*")
  let ok = dlg.run_for_window(parent_window_id(ctx))
  let result = if ok {
    dlg.get_result()
  } else {
    ""
  }
  dlg.destroy()
  if result != "" {
    match read_text_file(result) {
      Err(msg) => ctx.banner_s.set(msg)
      Ok(text) => {
        let _ = open_import_preview(ctx, text, path_stem(result))
      }
    }
  }
}

///|
/// 确认导入：写入 settings.datasets，记录 dirty；新数据集追加 ds 与 scatter 单元格。
fn import_confirm(ctx : AppCtx) -> Unit {
  match ctx.import_state {
    None => ctx.import_visible.set(false)
    Some(st) => {
      let prev = st.preview
      let name = {
        let n = trim_s(st.name_s.get())
        if n == "" {
          "data"
        } else {
          n
        }
      }
      // 记录导入前是否已有同名数据集（替换模式不新增单元格）
      let mut existed = false
      let settings_map : Map[String, @json.Json] = match ctx.doc.raw_top.get("settings") {
        Some(@json.Json::Object(sm)) => sm
        _ => {
          let sm : Map[String, @json.Json] = Map([])
          ctx.doc.raw_top["settings"] = @json.Json::object(sm)
          sm
        }
      }
      let datasets_map : Map[String, @json.Json] = match settings_map.get("datasets") {
        Some(@json.Json::Object(dm)) => dm
        _ => {
          let dm : Map[String, @json.Json] = Map([])
          settings_map["datasets"] = @json.Json::object(dm)
          dm
        }
      }
      if datasets_map.contains(name) {
        existed = true
      }
      let cols_json : Array[@json.Json] = []
      let chart_cols : Array[String] = []
      for c in st.cols {
        let cm : Map[String, @json.Json] = Map([])
        cm["source"] = @json.Json::string(c.source)
        if c.is_numeric {
          let nm = trim_s(c.name_s.get())
          let unit = trim_s(c.unit_s.get())
          let eo = trim_s(c.error_s.get())
          cm["name"] = @json.Json::string(nm)
          cm["unit"] = @json.Json::string(unit)
          cm["errorOf"] = @json.Json::string(eo)
          cm["ignore"] = @json.Json::boolean(nm == "")
          if nm != "" && eo == "" {
            chart_cols.push(nm)
          }
        } else {
          cm["name"] = @json.Json::string(c.source)
          cm["unit"] = @json.Json::string("")
          cm["errorOf"] = @json.Json::string("")
          cm["ignore"] = @json.Json::boolean(true)
        }
        cols_json.push(@json.Json::object(cm))
      }
      let spec : Map[String, @json.Json] = Map([])
      spec["format"] = @json.Json::string(prev.format)
      spec["delimiter"] = @json.Json::string(prev.delimiter)
      spec["hasHeader"] = @json.Json::boolean(true)
      spec["missing"] = @json.Json::array([])
      spec["columns"] = @json.Json::array(cols_json)
      spec["text"] = @json.Json::string(st.text)
      datasets_map[name] = @json.Json::object(spec)
      let mut added_msg = ""
      if !existed {
        sync_doc_from_rows(ctx)
        push_undo_point(ctx, "__import__")
        let mut seq = 1
        while doc_find_cell_index(ctx.doc, "c_ds_" + seq.to_string()) >= 0 {
          seq = seq + 1
        }
        let ds_var = "ds" + seq.to_string()
        let ds_id = "c_ds_" + seq.to_string()
        let ds_src = ds_var + " = dataset[\"" + name + "\"]"
        let f1 : Map[String, @json.Json] = Map([])
        f1["id"] = @json.Json::string(ds_id)
        f1["source"] = @json.Json::string(ds_src)
        ctx.doc.cells.push({ id: ds_id, source: ds_src, fields: f1 })
        if chart_cols.length() >= 2 {
          let ch_id = "c_chart_" + seq.to_string()
          let ch_var = "chart" + seq.to_string()
          let ch_src = ch_var +
            " = scatter[" +
            ds_var +
            ", \"" +
            chart_cols[0] +
            "\", \"" +
            chart_cols[1] +
            "\"]"
          let f2 : Map[String, @json.Json] = Map([])
          f2["id"] = @json.Json::string(ch_id)
          f2["source"] = @json.Json::string(ch_src)
          ctx.doc.cells.push({ id: ch_id, source: ch_src, fields: f2 })
        }
        rebuild_rows(ctx)
        added_msg = "，已添加数据集/散点单元格"
      }
      ctx.doc.dirty = true
      refresh_title(ctx)
      ctx.import_visible.set(false)
      ctx.import_state = None
      run_now(ctx)
      ctx.status_s.set("已导入数据集「" + name + "」" + added_msg)
    }
  }
}
