// Cairn Measure native-ui · 逻辑与交互白盒测试（不依赖显示器，离屏/无头运行）

///|
fn tcheck(cond : Bool, msg : String) -> Unit raise {
  if !cond {
    fail(msg)
  }
}

///|
test "doc: 未知字段与 cell 扩展字段往返保留" {
  let text = "{\"schema\":1,\"language\":\"0.1\",\"id\":\"t1\",\"title\":\"标题\",\"revision\":3,\"x_top\":{\"keep\":[1,2,\"值\"]},\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\",\"x_cell\":\"保留\",\"display\":{\"unit\":\"cm\"}}],\"settings\":{\"uncertaintyDigits\":2,\"notation\":\"auto\",\"x_setting\":true},\"labels\":[],\"captions\":{\"c1\":\"注\"},\"refBindings\":{},\"view\":{\"cell\":null,\"cursor\":0,\"scroll\":0}}"
  match parse_document(text, "t.cmeasure") {
    Err(msg) => fail("解析失败: " + msg)
    Ok(doc) => {
      let out = serialize_document(doc)
      let back = @json.parse(out) catch {
        e => {
          fail("回解析失败: " + e.to_string())
          return
        }
      }
      let orig = @json.parse(text) catch {
        e => {
          fail("原解析失败: " + e.to_string())
          return
        }
      }
      tcheck(back == orig, "往返 JSON 应与原文档语义相等")
      tcheck(doc.title == "标题", "标题保留")
      tcheck(doc.raw_top.contains("x_top"), "顶层未知字段保留")
      tcheck(doc.cells[0].fields.contains("x_cell"), "cell 未知字段保留")
    }
  }
}

///|
test "doc: 损坏文档返回错误而不崩溃" {
  let r1 = parse_document("{", "bad")
  tcheck(match r1 {
    Err(_) => true
    Ok(_) => false
  }, "非法 JSON 应失败")
  let r2 = parse_document("{\"schema\":2,\"language\":\"0.1\",\"cells\":[]}", "bad")
  tcheck(match r2 {
    Err(msg) => msg.contains("schema")
    Ok(_) => false
  }, "schema 应为 1")
  let r3 = parse_document("{\"schema\":1,\"language\":\"9\",\"cells\":[]}", "bad")
  tcheck(match r3 {
    Err(msg) => msg.contains("language")
    Ok(_) => false
  }, "language 校验")
  let r4 = parse_document("{\"schema\":1,\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x\"},{\"id\":\"a\",\"source\":\"y\"}]}", "bad")
  tcheck(match r4 {
    Err(msg) => msg.contains("重复")
    Ok(_) => false
  }, "重复 id 拒绝")
}

///|
test "format: 实数/测量显示口径" {
  tcheck(fmt_fixed(2.417, 3) == "2.417", "fmt_fixed 2.417: " + fmt_fixed(2.417, 3))
  tcheck(fmt_fixed(2.4, 3) == "2.400", "fmt_fixed 2.400: " + fmt_fixed(2.4, 3))
  let m = fmt_measure(2.417, 0.037, "g/cm^3", 2, "auto")
  tcheck(m == "(2.417 ± 0.037) g/cm^3", "测量显示: " + m)
  tcheck(fmt_real(2.0, "auto") == "2", "实数整数显示")
  tcheck(fmt_measure(3.0, 0.0, "m", 2, "auto") == "3 m", "无误差显示")
}

///|
test "compute: 过期响应按 gen 丢弃" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let resp = "{\"ok\":true,\"results\":[{\"id\":\"c1\",\"kind\":\"int\",\"value\":\"2\"}]}"
  ctx.gen = 5
  apply_response_text(ctx, 4, resp)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  tcheck(row.result.get() == "", "过期响应不得写入结果")
  tcheck(ctx.status_s.get().contains("过期"), "应提示丢弃过期响应: " + ctx.status_s.get())
  apply_response_text(ctx, 5, resp)
  tcheck(row.result.get() == "2", "当前代次响应应写入结果")
}

///|
test "compute: 语法错误定位与格式化" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let resp = "{\"ok\":false,\"results\":[],\"errors\":[{\"code\":\"syntax\",\"cell\":\"c1\",\"line\":1,\"col_start\":5,\"col_end\":8,\"message\":\"缺少右括号\",\"hint\":\"补上 )\"}]}"
  ctx.gen = 1
  apply_response_text(ctx, 1, resp)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  tcheck(row.has_error.get(), "应标记错误")
  tcheck(row.error.get().contains("[syntax]"), "错误码: " + row.error.get())
  tcheck(row.error.get().contains("第 1 行"), "行号: " + row.error.get())
  tcheck(row.error.get().contains("5–8 列"), "列号: " + row.error.get())
  tcheck(row.err_line.val == 1 && row.err_col.val == 5, "定位坐标记录")
  locate_error(ctx, "c1")
  tcheck(ctx.status_s.get().contains("第 1 行"), "定位状态: " + ctx.status_s.get())
}

///|
test "save: 写入失败保留 dirty 与原文件" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  row.src.set("x = 1")
  cell_edited(ctx, "c1", "x = 1")
  tcheck(ctx.doc.dirty, "编辑后应 dirty")
  let bad = "Z:/__cairn_no_such_dir__/out.cmeasure"
  match save_to_path_internal(ctx, bad) {
    Ok(_) => fail("写入不存在目录应失败")
    Err(msg) => {
      tcheck(msg.contains("写入文件失败"), "错误说明: " + msg)
      tcheck(ctx.doc.dirty, "失败后仍应 dirty")
      tcheck(ctx.banner_s.get().contains("保存失败"), "banner 应提示失败")
    }
  }
}

///|
test "undo/redo: 批次快照撤销重做并同步行 Store" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  row.src.set("x = 1")
  cell_edited(ctx, "c1", "x = 1")
  ctx.last_edit_cell = ""
  row.src.set("x = 2")
  cell_edited(ctx, "c1", "x = 2")
  tcheck(ctx.doc.cells[0].source == "x = 2", "当前应为 x = 2")
  action_undo(ctx)
  tcheck(ctx.doc.cells[0].source == "x = 1", "撤销后 x = 1，实际 " + ctx.doc.cells[0].source)
  tcheck(row.src.get() == "x = 1", "行 Store 同步撤销")
  action_undo(ctx)
  tcheck(ctx.doc.cells[0].source == "", "再次撤销回到空")
  action_redo(ctx)
  tcheck(ctx.doc.cells[0].source == "x = 1", "重做回到 x = 1")
  action_redo(ctx)
  tcheck(ctx.doc.cells[0].source == "x = 2", "再次重做回到 x = 2")
}

///|
test "theme: 浅色/深色切换" {
  @theme.theme_apply(@theme.dark_theme())
  tcheck(@theme.theme_is_dark(), "深色主题应生效")
  @theme.theme_apply(@theme.default_theme())
  tcheck(!@theme.theme_is_dark(), "浅色主题应生效")
}

///|
test "input: 中文文本、IME 预编辑与编辑历史" {
  let ed = @input.Editor::new()
  let _ = ed.insert_text("质量 m = 2.5 g")
  tcheck(ed.get_text() == "质量 m = 2.5 g", "中文文本插入: " + ed.get_text())
  ed.set_preedit("zhongwen")
  tcheck(ed.preedit_text() == "zhongwen" && ed.has_preedit(), "预编辑串应保留")
  ed.set_preedit("")
  tcheck(!ed.has_preedit(), "预编辑提交后清空")
  let _ = ed.insert_text("中文")
  tcheck(ed.get_text().contains("中文"), "IME 提交文本插入")
  tcheck(ed.undo(), "编辑器应支持撤销")
  tcheck(ed.redo(), "编辑器应支持重做")
  ed.select_all()
  let copied = ed.copy()
  tcheck(copied == ed.get_text(), "复制全文")
  ed.paste_text("替换")
  tcheck(ed.get_text() == "替换", "选区粘贴: " + ed.get_text())
}

///|
test "table: 数据表单元格与表头渲染辅助" {
  let raw_text = "{\"kind\":\"table\",\"rowCount\":2,\"rowKeys\":[\"0\",\"1\"],\"columns\":[{\"key\":\"t\",\"name\":\"t\",\"unit\":\"s\",\"cells\":[{\"state\":\"valid\",\"value\":{\"kind\":\"int\",\"value\":\"0\"}},{\"state\":\"valid\",\"value\":{\"kind\":\"int\",\"value\":\"1\"}}]},{\"key\":\"y\",\"name\":\"y\",\"unit\":\"m\",\"cells\":[{\"state\":\"missing\",\"reason\":\"缺测\"},{\"state\":\"valid\",\"value\":{\"kind\":\"real\",\"value\":2.5}}]}]}"
  let raw = @json.parse(raw_text) catch {
    _ => {
      fail("raw parse")
      return
    }
  }
  let ctx = new_app_ctx()
  let node = build_table_node(ctx, raw)
  let _ = node
  let cols = match raw {
    @json.Json::Object(m) => match json_get_array(m, "columns") {
      Some(a) => a
      None => []
    }
    _ => []
  }
  let cells = match cols[1] {
    @json.Json::Object(cm) => match json_get_array(cm, "cells") {
      Some(a) => a
      None => []
    }
    _ => []
  }
  tcheck(table_cell_text(cells[0], 2, "auto") == "_", "缺测单元显示 _")
  tcheck(table_cell_text(cells[1], 2, "auto") == "2.5", "有效单元显示 2.5")
}

///|
test "window: 无头挂载、快捷键回调与无障碍语义" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let app = @widget.WindowHost::test_headless(1180, 760)
  ctx.host = Some(app)
  app.mount(ui_tree(ctx))
  let fired = Ref(false)
  app.bind_combo("Ctrl+K", fn() { fired.val = true })
  app.test_pump_key(107, @base.MOD_CTRL)
  app.test_pump_key(107, @base.MOD_CTRL, press=false)
  tcheck(fired.val, "快捷键 Ctrl+K 应触发回调")
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  tcheck(app.focus_by_id(row.focus_id), "应能聚焦单元格编辑器")
  app.paint_frame()
  let a11y = @widget.a11y_last_frame()
  let mut saw_button = false
  let mut saw_editor = false
  for n in a11y {
    if n.role == "button" {
      saw_button = true
    }
    if n.role == "text_area" {
      saw_editor = true
    }
  }
  tcheck(a11y.length() > 0, "无头帧应生成无障碍节点")
  tcheck(saw_button, "应包含按钮语义")
  tcheck(saw_editor, "代码编辑器应暴露 text_area 语义")
}

///|
test "import: CSV 引号/逗号/转义/缺测/表头单位预览" {
  let csv = "time [s],signal,note\n0,5,\"baseline, start\"\n1,NA,\"decay, \"\"early\"\"\"\n2,3.5,ok\n"
  let p = parse_csv_preview(csv, "auto")
  tcheck(p.format == "csv", "format csv: " + p.format)
  tcheck(p.delimiter == ",", "delimiter comma")
  tcheck(p.has_header, "应识别表头")
  tcheck(p.headers.length() == 3, "列数 3")
  tcheck(p.header_names[0] == "time" && p.header_units[0] == "s", "表头单位拆分: " + p.header_names[0] + "/" + p.header_units[0])
  tcheck(p.total_rows == 3, "数据行数 3，实际 " + p.total_rows.to_string())
  tcheck(p.rows[0][2] == "baseline, start", "带逗号引号字段: " + p.rows[0][2])
  tcheck(p.rows[1][2] == "decay, \"early\"", "引号转义: " + p.rows[1][2])
  tcheck(p.numeric[0] && p.numeric[1] && !p.numeric[2], "列数值判定/非数值列忽略")
  tcheck(p.missing_counts[1] == 1, "NA 计入缺测: " + p.missing_counts[1].to_string())
}

///|
test "import: 预览确认写入数据集并添加 ds/scatter 单元格" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let csv = "time [s],signal,sigma\n0,5,0.05\n1,4,0.05\n2,3,0.05\n"
  tcheck(open_import_preview(ctx, csv, "sample.csv"), "应打开预览")
  tcheck(ctx.import_visible.get(), "预览对话框应为可见")
  match ctx.import_state {
    Some(st) => {
      st.name_s.set("sample")
      for c in st.cols {
        if trim_s(c.name_s.get()) == "sigma" {
          c.error_s.set("signal")
        }
      }
      import_confirm(ctx)
    }
    None => fail("缺少导入状态")
  }
  tcheck(!ctx.import_visible.get(), "确认后对话框关闭")
  let mut has_err = false
  let mut has_unit = false
  let mut has_dataset = false
  match ctx.doc.raw_top.get("settings") {
    Some(@json.Json::Object(sm)) =>
      match sm.get("datasets") {
        Some(@json.Json::Object(dm)) => {
          has_dataset = dm.contains("sample")
          match dm.get("sample") {
            Some(@json.Json::Object(spec)) =>
              match json_get_array(spec, "columns") {
                Some(cols) =>
                  for c in cols {
                    match c {
                      @json.Json::Object(cm) => {
                        if get_string_or(cm, "errorOf", "") == "signal" {
                          has_err = true
                        }
                        if get_string_or(cm, "name", "") == "time" && get_string_or(cm, "unit", "") == "s" {
                          has_unit = true
                        }
                      }
                      _ => ()
                    }
                  }
                None => ()
              }
            _ => ()
          }
        }
        _ => ()
      }
    _ => ()
  }
  tcheck(has_dataset && has_err && has_unit, "settings.datasets 应含 sample 及单位/误差列映射")
  let sources : Array[String] = []
  for c in ctx.doc.cells {
    sources.push(c.source)
  }
  let joined = sources.join(" | ")
  tcheck(joined.contains("dataset[\"sample\"]"), "应添加数据集单元格: " + joined)
  tcheck(joined.contains("scatter["), "应添加散点图单元格: " + joined)
  tcheck(ctx.doc.dirty, "导入后应 dirty")
  let mut got_table = false
  let mut got_chart = false
  for c in ctx.doc.cells {
    match ctx.rows_by_id.get(c.id) {
      Some(r) => {
        if r.result.get().contains("表格") {
          got_table = true
        }
        if r.result.get().contains("图表") {
          got_chart = true
        }
      }
      None => ()
    }
  }
  tcheck(got_table, "数据集结果应显示表格")
  tcheck(got_chart, "散点结果应显示图表")
}

///|
test "fit: 空标准误显示不可用而不是 0，并区分收敛与统计量可用性" {
  let fm_text = "{\"status\":\"ok\",\"message\":\"rank deficient\",\"covariance\":null,\"covarianceNote\":\"秩亏，统计量不可用\",\"params\":[{\"name\":\"A\",\"value\":1.5,\"se\":null},{\"name\":\"K\",\"value\":2.0}]}"
  let fm = @json.parse(fm_text) catch {
    _ => {
      fail("parse fm")
      return
    }
  }
  match fm {
    @json.Json::Object(m) => {
      let params : Array[@json.Json] = match json_get_array(m, "params") {
        Some(a) => a
        None => []
      }
      let (stats_ok, reason) = stats_status(m, se_available_any(params))
      tcheck(!stats_ok, "空 covariance 时统计量应不可用")
      tcheck(reason.contains("秩亏"), "原因说明: " + reason)
      match params[0] {
        @json.Json::Object(pm) => {
          let se = fit_se_text(pm, stats_ok, "auto")
          tcheck(se == "不可用", "se:null 应显示不可用，实际 " + se)
          tcheck(se != "0" && se != "0.0", "不得显示为零")
        }
        _ => fail("param0")
      }
      match params[1] {
        @json.Json::Object(pm) => {
          let se = fit_se_text(pm, stats_ok, "auto")
          tcheck(se == "不可用", "缺 se 字段应显示不可用: " + se)
        }
        _ => fail("param1")
      }
      let peak_json = @json.parse("{\"centerSe\":null}") catch { _ => @json.null }
      let peak_map : Map[String, @json.Json] = match peak_json {
        @json.Json::Object(m2) => m2
        _ => Map([])
      }
      let peak_se = jnum_text_or(peak_map, "centerSe", "auto", "不可用")
      tcheck(peak_se == "不可用", "光谱峰空 SE: " + peak_se)
    }
    _ => fail("fm object")
  }
}

///|
test "chart: zoom preserves nonzero center and rejects degenerate spans" {
  let z : ChartZoom = { key: "test", x0: -2.0, x1: 6.0, y0: 8.0, y1: 12.0 }
  scale_chart_centered(z, 0.5)
  tcheck(z.x0 == 0.0 && z.x1 == 4.0 && z.y0 == 9.0 && z.y1 == 11.0, "center")
  scale_chart_centered(z, 0.0)
  scale_chart_centered(z, 2.0)
  tcheck(z.x0 == -2.0 && z.x1 == 6.0 && z.y0 == 8.0 && z.y1 == 12.0, "round trip")
}

///|
/// 深度优先收集 (role, label, rect)：结果列布局断言用。
fn layout_collect(
  w : @widget.Widget,
  out : Array[@widget.Widget],
) -> Unit {
  out.push(w)
  for k in w.children() {
    layout_collect(k, out)
  }
}

///|
test "layout: 结果在源码右侧 60/40 分栏，长结果折行不被裁成一行" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  row.src.set("s = {1,2,3}")
  row.status.set("✓ 完成")
  row.result.set(
    "{1.111111, 2.222222, 3.333333, 4.444444, 5.555555, 6.666666, 7.777777, 8.888888, 9.999999, 0.123456, 9.876543, 2.468135, 3.579246, 1.357911, 2.468024, 1.111111, \u{2026}}",
  )
  let app = @widget.WindowHost::test_headless(1160, 400)
  ctx.host = Some(app)
  app.mount([@ui.col([build_cell_row(ctx, row)], grow=1.0)])
  app.paint_frame()
  let all : Array[@widget.Widget] = []
  layout_collect(app.root, all)
  let editor = Ref((0.0, 0.0, 0.0))
  let result = Ref((0.0, 0.0, 0.0))
  for w in all {
    if w.role == "text_area" {
      editor.val = (w.rect.x, w.rect.y, w.rect.w)
    }
    if w.label.has_prefix("{1.111111") {
      result.val = (w.rect.x, w.rect.y, w.rect.w)
    }
  }
  let (ex, _ey, ew) = editor.val
  let (rx, _ry, rw) = result.val
  tcheck(ew > 300.0, "编辑器应占约 60% 栏宽: \{ew}")
  tcheck(rx > ex + ew, "结果应在编辑器右侧（editor 右缘 \{ex + ew} < 结果 x \{rx}）")
  tcheck(rw > 300.0 && rw < ew, "结果栏应约占 40% 且窄于编辑器栏: \{rw}")
  let mut result_h = 0.0
  for w in all {
    if w.label.has_prefix("{1.111111") {
      result_h = w.rect.h
    }
  }
  tcheck(result_h > 60.0, "长结果应折成多行（高 \{result_h} > 60），不得按单行测高裁切")
}
///|
/// 生成 n 行代码文本（每行带不同缩进，用于验证换行/缩进不被高度逻辑改写）。
fn multiline_code_sample(n : Int) -> String {
  let sb = StringBuilder()
  for i in 0..<n {
    if i > 0 {
      sb.write_char('\n')
    }
    if i % 3 == 0 {
      sb.write_string("  ")
    } else if i % 3 == 1 {
      sb.write_string("    ")
    }
    sb.write_string("x" + (i + 1).to_string() + " = " + (i + 1).to_string())
  }
  sb.to_string()
}

///|
fn find_widget_with_role(
  root : @widget.Widget,
  role : String,
  label_prefix : String,
) -> @widget.Widget? {
  let all : Array[@widget.Widget] = []
  layout_collect(root, all)
  for w in all {
    if w.role == role && w.label.has_prefix(label_prefix) {
      return Some(w)
    }
  }
  None
}

///|
fn find_widget_with_label(root : @widget.Widget, label : String) -> @widget.Widget? {
  let all : Array[@widget.Widget] = []
  layout_collect(root, all)
  for w in all {
    if w.label == label {
      return Some(w)
    }
  }
  None
}

///|
test "code block: 行数决定内容高度，1/5/20/100 行线性增长且无上限" {
  let line_h = code_block_line_height(cell_code_font_size)
  tcheck(line_h > 14.0, "21px 等宽字体行高应大于最小行高: \{line_h}")
  let counts = [1, 5, 20, 100]
  let prev_h = Ref(0.0)
  for n in counts {
    let text = multiline_code_sample(n)
    let h = code_block_height(text, cell_code_font_size)
    let expected = line_h * n.to_double() + 28.0
    tcheck(
      (h - expected).abs() < 0.0001,
      "\{n} 行高度应与行数×行高+上下内边距一致: \{h} vs \{expected}",
    )
    tcheck(h > prev_h.val, "\{n} 行高度应大于更少行数")
    prev_h.val = h
  }
  tcheck(prev_h.val > 260.0 * 3.0, "100 行高度不得被旧上限 260 截断: \{prev_h.val}")
  tcheck(code_block_height("", cell_code_font_size) == line_h + 28.0, "空文本应按 1 行算高")
  tcheck(
    code_block_height("a\n", cell_code_font_size) == line_h * 2.0 + 28.0,
    "尾随换行应算下一空行",
  )
}

///|
test "code block: 渲染高度与内容一致、后续内容随高度下移且无内部纵向滚动" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  let app = @widget.WindowHost::test_headless(1160, 480)
  ctx.host = Some(app)
  app.mount([
    @ui.col([
      build_cell_row(ctx, row),
      @ui.text("__FOLLOW_CONTENT__", font_size=17.0, wrap=false),
    ], row_gap=0.0, grow=1.0),
  ])
  let counts = [1, 5, 20, 100]
  let heights : Array[Double] = []
  let follow_ys : Array[Double] = []
  for n in counts {
    let text = multiline_code_sample(n)
    row.src.set(text)
    app.paint_frame()
    match find_widget_with_role(app.root, "text_area", "单元格 c1") {
      Some(ew) => {
        let expected = code_block_height(text, cell_code_font_size)
        tcheck(
          (ew.rect.h - expected).abs() < 0.51,
          "\{n} 行编辑器渲染高度 \{ew.rect.h} 应等于内容高度 \{expected}",
        )
        let ev : @widget.ScrollEvent = {
          x: ew.rect.x + 20.0,
          y: ew.rect.y + 20.0,
          dx: 0.0,
          dy: -2.0,
          mods: 0,
        }
        let consumed = match ew.on_scroll {
          Some(f) => f(ev)
          None => false
        }
        tcheck(!consumed, "\{n} 行内容已完整显示，滚轮不应被编辑器内部纵向滚动消费")
        heights.push(ew.rect.h)
      }
      None => fail("未找到单元格 c1 编辑器")
    }
    match find_widget_with_label(app.root, "__FOLLOW_CONTENT__") {
      Some(mw) => follow_ys.push(mw.rect.y)
      None => fail("未找到后续内容")
    }
    tcheck(row.src.get() == text, "高度更新不得改写源码文本（保留换行与缩进）")
  }
  tcheck(
    heights[0] < heights[1] && heights[1] < heights[2] && heights[2] < heights[3],
    "编辑器渲染高度应随行数增加",
  )
  tcheck(heights[3] > 260.0, "100 行渲染高度不得停在 260 上限: \{heights[3]}")
  for i in 1..<4 {
    let dh = heights[i] - heights[i - 1]
    let dy = follow_ys[i] - follow_ys[i - 1]
    tcheck(
      (dh - dy).abs() < 0.51,
      "行数 \{counts[i - 1]}→\{counts[i]}：后续内容应同步下移 \{dh}，实际 \{dy}",
    )
  }
  // 删行：回到 1 行，高度与后续内容位置应自动回收
  let one = multiline_code_sample(1)
  row.src.set(one)
  app.paint_frame()
  match find_widget_with_role(app.root, "text_area", "单元格 c1") {
    Some(ew) =>
      tcheck(
        (ew.rect.h - heights[0]).abs() < 0.51,
        "删回 1 行后高度应缩回 \{heights[0]}，实际 \{ew.rect.h}",
      )
    None => fail("删行后未找到编辑器")
  }
  match find_widget_with_label(app.root, "__FOLLOW_CONTENT__") {
    Some(mw) =>
      tcheck((mw.rect.y - follow_ys[0]).abs() < 0.51, "删行后后续内容应上收回原位置")
    None => fail("删行后未找到后续内容")
  }
}

///|
test "code block: 连续编辑回车增行/退格删行实时更新高度" {
  let ctx = new_app_ctx()
  ctx.batch_checked = true
  ctx.batch_exe = ""
  rebuild_rows(ctx)
  let row = match ctx.rows_by_id.get("c1") {
    Some(r) => r
    None => {
      fail("缺行")
      return
    }
  }
  row.src.set("x = 1")
  let app = @widget.WindowHost::test_headless(1160, 480)
  ctx.host = Some(app)
  app.mount([@ui.col([build_cell_row(ctx, row)], grow=1.0)])
  app.paint_frame()
  tcheck(app.focus_by_id(row.focus_id), "应能聚焦编辑器")
  app.paint_frame()
  let line_h = code_block_line_height(cell_code_font_size)
  let h0 = match find_widget_with_role(app.root, "text_area", "单元格 c1") {
    Some(w) => w.rect.h
    None => {
      fail("缺编辑器")
      return
    }
  }
  tcheck((h0 - (line_h + 28.0)).abs() < 0.51, "初始 1 行高度: \{h0}")
  for _ in 0..<4 {
    app.test_pump_key(@base.KS_RETURN, 0)
    app.test_pump_key(@base.KS_RETURN, 0, press=false)
  }
  app.paint_frame()
  let grown_text = row.src.get()
  tcheck(
    grown_text.split("\n").to_array().length() == 5,
    "连续回车后应 5 行: \{grown_text}",
  )
  let h5 = match find_widget_with_role(app.root, "text_area", "单元格 c1") {
    Some(w) => w.rect.h
    None => {
      fail("缺编辑器")
      return
    }
  }
  tcheck(
    (h5 - (5.0 * line_h + 28.0)).abs() < 0.51,
    "回车增至 5 行后高度应实时更新: \{h5}",
  )
  tcheck(h5 > h0, "增行后高度应增加")
  for _ in 0..<4 {
    app.test_pump_key(@base.KS_BACKSPACE, 0)
    app.test_pump_key(@base.KS_BACKSPACE, 0, press=false)
  }
  app.paint_frame()
  tcheck(row.src.get() == "x = 1", "退格删行后文本恢复: \{row.src.get()}")
  let h_back = match find_widget_with_role(app.root, "text_area", "单元格 c1") {
    Some(w) => w.rect.h
    None => {
      fail("缺编辑器")
      return
    }
  }
  tcheck((h_back - h0).abs() < 0.51, "删行后高度应实时缩回: \{h_back} vs \{h0}")
}

///|
test "code block: 多单元格文档中前一代码块增高带动后续代码块下移" {
  let json = "{\"schema\":1,\"language\":\"0.1\",\"id\":\"t\",\"title\":\"t\",\"revision\":1,\"cells\":[{\"id\":\"c1\",\"source\":\"a = 1\"},{\"id\":\"c2\",\"source\":\"b = 2\"}]}"
  match parse_document(json, "t.cmeasure") {
    Err(m) => fail("文档解析失败: " + m)
    Ok(doc) => {
      let ctx = new_app_ctx()
      ctx.doc = doc
      ctx.batch_checked = true
      ctx.batch_exe = ""
      rebuild_rows(ctx)
      let app = @widget.WindowHost::test_headless(1180, 760)
      ctx.host = Some(app)
      app.mount(ui_tree(ctx))
      app.paint_frame()
      let editor_rect = fn(id : String) -> (Double, Double) {
        match find_widget_with_role(app.root, "text_area", "单元格 " + id + " 源码") {
          Some(w) => (w.rect.y, w.rect.h)
          None => (-1.0, -1.0)
        }
      }
      let (y1a, h1a) = editor_rect("c1")
      let (y2a, h2a) = editor_rect("c2")
      tcheck(y1a >= 0.0 && y2a >= 0.0, "应找到两个单元格编辑器")
      tcheck(y2a > y1a + h1a, "c2 应在 c1 下方且不重叠")
      match ctx.rows_by_id.get("c1") {
        Some(row1) => {
          row1.src.set(multiline_code_sample(20))
          app.paint_frame()
          let (y1b, h1b) = editor_rect("c1")
          let (y2b, h2b) = editor_rect("c2")
          let expected = code_block_height(multiline_code_sample(20), cell_code_font_size)
          tcheck((h1b - expected).abs() < 0.51, "c1 20 行高度应等于内容高度")
          tcheck((h2b - h2a).abs() < 0.51, "c2 单行高度不应变化")
          tcheck(
            (y2b - y2a - (h1b - h1a)).abs() < 0.51,
            "后续代码块应随前一代码块高度增加而下移 \{h1b - h1a}，实际 \{y2b - y2a}",
          )
          tcheck(y1b == y1a, "前一代码块顶部位置不变")
        }
        None => fail("缺 c1 行")
      }
    }
  }
}