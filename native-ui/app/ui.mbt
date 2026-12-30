// Cairn Measure native-ui · 原生窗口界面树（native-gui 0.3.3 自绘控件）

///|
fn toolbar_node(ctx : AppCtx) -> @widget.Node {
  @ui.row(
    [
      @ui.col(
        [
          @ui.text_dyn(ctx.title_s.signal(), font_size=23.0, wrap=false),
          @ui.text_dyn(
            ctx.path_s.signal(),
            font_size=17.0,
            color="text_secondary",
            wrap=false,
            ellipsis=true,
            max_width=520.0,
          ),
        ],
        row_gap=2.0,
        grow=1.0,
      ),
      @ui.button("打开", font_size=18.0, on_click=fn() { action_open(ctx) }),
      @ui.button("保存", font_size=18.0, on_click=fn() { action_save(ctx) }),
      @ui.button("另存为", font_size=18.0, on_click=fn() { action_save_as(ctx) }),
      @ui.button("重载", font_size=18.0, on_click=fn() { action_reload(ctx) }),
      @ui.button("计算", font_size=18.0, on_click=fn() { run_now(ctx) }, variant=@ui.Soft),
      @ui.when_store_bool(
        ctx.computing_s,
        @ui.button("取消计算", font_size=18.0, on_click=fn() { stop_compute(ctx) }, variant=@ui.Danger),
      ),
    ],
    column_gap=8.0,
    padding=8.0,
    background_color="bg_panel",
    border_color="border",
  )
}

///|
fn banner_node(ctx : AppCtx) -> @widget.Node {
  @widget.bind_node(ctx.banner_s.signal(), fn(msg : String) -> @widget.Node {
    if msg == "" {
      @ui.col([], height=0.0)
    } else {
      @ui.view(
        [
          @ui.text(
            msg,
            font_size=19.0,
            color="danger",
            wrap=true,
            selectable=true,
            max_width=1080.0,
          ),
        ],
        padding=8.0,
        background_color="bg_panel",
        border_color="danger",
      )
    }
  })
}

///|
fn table_cell_text(j : @json.Json, digits : Int, notation : String) -> String {
  match j {
    @json.Json::Object(m) => {
      let state = get_string_or(m, "state", "")
      if state == "valid" {
        match m.get("value") {
          Some(v) => summarize_scalar(v, digits, notation)
          None => ""
        }
      } else if state == "missing" {
        "_"
      } else if state == "error" {
        "错误"
      } else {
        ""
      }
    }
    _ => ""
  }
}

///|
/// 数据表结果 → 原生表格控件（阶段 3「数据表」；大表最多显示前 200 行）。
fn build_table_node(ctx : AppCtx, raw : @json.Json) -> @widget.Node {
  match raw {
    @json.Json::Object(m) =>
      if get_string_or(m, "kind", "") == "table" {
        let (digits, notation) = display_options(ctx.doc)
        let cols_json : Array[@json.Json] = match json_get_array(m, "columns") {
          Some(a) => a
          None => []
        }
        let columns : Array[@ui.TableColumn] = []
        let col_cells : Array[Array[@json.Json]] = []
        for c in cols_json {
          match c {
            @json.Json::Object(cm) => {
              let name = get_string_or(cm, "name", "?")
              let unit = get_string_or(cm, "unit", "")
              let title = if unit != "" {
                name + " [" + unit + "]"
              } else {
                name
              }
              columns.push(@ui.TableColumn::make(title, 0.0))
              let cells : Array[@json.Json] = match json_get_array(cm, "cells") {
                Some(a) => a
                None => []
              }
              col_cells.push(cells)
            }
            _ => ()
          }
        }
        let row_count = match json_get_number(m, "rowCount") {
          Some(v) => v.round().to_int()
          None => 0
        }
        let keys : Array[@json.Json] = match json_get_array(m, "rowKeys") {
          Some(a) => a
          None => []
        }
        let total = if row_count > keys.length() {
          row_count
        } else {
          keys.length()
        }
        let shown = if total > 200 {
          200
        } else {
          total
        }
        let rows : Array[@ui.TableRow] = []
        for r = 0; r < shown; r = r + 1 {
          let cells : Array[String] = []
          for ci = 0; ci < col_cells.length(); ci = ci + 1 {
            let arr = col_cells[ci]
            if r < arr.length() {
              cells.push(table_cell_text(arr[r], digits, notation))
            } else {
              cells.push("")
            }
          }
          rows.push(@ui.TableRow::make(cells))
        }
        let rows_store = @base.Store::new(rows)
        let table_node = @ui.table(columns, rows_store, width=1020.0, row_height=36.0)
        let children : Array[@widget.Node] = [table_node]
        if total > shown {
          children.push(
            @ui.text(
              "表格仅显示前 " + shown.to_string() + " / " + total.to_string() + " 行",
              font_size=17.0,
              color="text_secondary",
              wrap=false,
            ),
          )
        }
        @ui.col(children, row_gap=4.0)
      } else {
        @ui.col([], height=0.0)
      }
    _ => @ui.col([], height=0.0)
  }
}

///|
/// 结果详情：图表（散点/曲线/误差棒/残差/光谱峰）+ 数据表 + 拟合面板。
fn build_detail_node(ctx : AppCtx, cell_id : String, raw : @json.Json) -> @widget.Node {
  let nodes : Array[@widget.Node] = []
  match raw {
    @json.Json::Object(m) => {
      let kind = get_string_or(m, "kind", "")
      if kind == "scatter" {
        nodes.push(build_chart_node(ctx, cell_id, raw))
      } else if kind == "table" {
        nodes.push(build_table_node(ctx, raw))
      }
    }
    _ => ()
  }
  nodes.push(build_fit_panel(ctx, raw))
  @ui.col(nodes, row_gap=8.0)
}

///|
/// 代码编辑器统一字号；高度换算与控件构造共用同一值，避免两处漂移。
let cell_code_font_size : Double = 21.0

///|
/// 与 native-gui code_editor 内部一致的等宽行高口径：
/// `max(line_height_font + 5, 14)`。
fn code_block_line_height(font_size : Double) -> Double {
  let font = @text.Font::new("Monospace", font_size)
  (@text.line_height_font(font).unwrap_or(18).to_double() + 5.0).max(14.0)
}

///|
/// 代码块内容高度 = 实际行数 × 行高 + 上下内边距（各 14）。
/// 行数直接按 `\n` 字节计数（空文本也算 1 行、尾随换行算下一空行，
/// 与 code_editor 的 split_code_lines 完全一致）；不设 max-height 上限。
fn code_block_height(text : String, font_size : Double) -> Double {
  let bytes = @utf8.encode(text)
  let mut lines = 1
  for i = 0; i < bytes.length(); i = i + 1 {
    if bytes[i].to_int() == 0x0a {
      lines = lines + 1
    }
  }
  code_block_line_height(font_size) * lines.to_double() + 28.0
}

///|
/// 内容驱动高度的代码编辑器。code_editor 是自绘叶子控件，Yoga 只能按
/// 显式高度为它排版视口；这里把视口高度实时设为它自己的内容高度
/// （与 code_editor 绘制期 `content_h = line_count * line_h + pad_top * 2`
/// 同式），视口与内容等高，因此：
/// - 多行完整展示，不出现内部纵向滚动条，滚轮交外层 scroll_view；
/// - 文本增删行时随 Store 同步更新高度并请求重排，无需刷新；
/// - 单元格与后续控件按正常文档流自动下移/上收。
fn auto_height_code_editor(
  store : @base.Store[String],
  lang : String,
  font_size : Double,
  focus_id : Int,
  on_change : (String) -> Unit,
  handle : (@widget.Widget) -> Unit,
) -> @widget.Node {
  let initial_h = code_block_height(store.get(), font_size)
  let editor = @ui.code_editor(
    store,
    lang=lang,
    font_size=font_size,
    line_numbers=true,
    height=initial_h,
    focus_id=focus_id,
    on_change=on_change,
    handle=handle,
  )
  {
    mount: fn(parent : @widget.Widget) -> @widget.Widget {
      let w = editor.mount_into(parent)
      let last_h : Ref[Double?] = Ref(None)
      let apply = fn(text : String) -> Unit {
        let h = code_block_height(text, font_size)
        match last_h.val {
          Some(prev) if prev == h => ()
          _ => {
            last_h.val = Some(h)
            w.node.set_height(@yoga.fixed(h))
            @widget.invalidate()
          }
        }
      }
      apply(store.get())
      let sid = store.subscribe_id(apply)
      let old_discard = w.on_discard
      w.on_discard = Some(fn(self : @widget.Widget) -> Unit {
        store.remove(sid)
        match old_discard {
          Some(f) => f(self)
          None => ()
        }
      })
      w
    },
  }
}

///|
fn build_cell_row(ctx : AppCtx, row : CellRow) -> @widget.Node {
  let editor = auto_height_code_editor(
    row.src, "moonbit", cell_code_font_size, row.focus_id,
    fn(s : String) { cell_edited(ctx, row.id, s) },
    fn(w : @widget.Widget) {
      w.role = "text_area"
      w.label = "单元格 " + row.id + " 源码"
    },
  )
  let locate_btn = @ui.when_store_bool(
    row.has_error,
    @ui.button(
      "定位错误",
      on_click=fn() { locate_error(ctx, row.id) },
      variant=@ui.Text,
    ),
  )
  let header = @ui.row(
    [
      @ui.text(row.id, font_size=17.0, color="text_secondary", wrap=false),
      locate_btn,
      @ui.col([], grow=1.0),
      @ui.text_dyn(row.status.signal(), font_size=17.0, color="text_secondary", wrap=false),
    ],
    column_gap=10.0,
  )
  let result_node = @ui.text_dyn(
    row.result.signal(),
    font_size=19.0,
    color="text_secondary",
    align=@text.TextAlign::End,
    wrap=true,
    selectable=true,
    handle=fn(w : @widget.Widget) {
      w.node.set_flex_basis(Fixed(0.0))
      w.node.set_flex_grow(2.0)
    },
  )
  // 源码 60 / 结果 40 固定分栏（对齐网页 .cell 两栏）：flex-basis 0 + grow
  // 分配，分栏比例与公式、结果长短无关。两个坑（探针 wbtest 实测）：
  // 1. 结果文本不能再用 @ui.col 包一层——容器在交叉尺寸未定时不把可用宽
  //    传给叶子 measure，长结果按单行测高、折行被裁成一行（h=26）；直接作为
  //    flex 子项才能在弹性定宽后按实际宽度折行（h=104）。
  // 2. 源码编辑器必须留在 @ui.col 里——code_editor 自身声明 width:100%，
  //    直接当 flex 子项时压过 flex-basis 抢占整行。
  let calculation = @ui.row(
    [@ui.col([editor], handle=fn(w : @widget.Widget) {
      w.node.set_flex_basis(Fixed(0.0))
      w.node.set_flex_grow(3.0)
    }), result_node],
    column_gap=16.0,
    align_items=FlexStart,
  )
  let error_node = @ui.when_store_bool(
    row.has_error,
    @ui.text_dyn(
      row.error.signal(),
      font_size=17.0,
      color="danger",
      wrap=true,
      selectable=true,
      max_width=1060.0,
    ),
  )
  let cell_id_for_detail = row.id
  let detail_node = @widget.bind_node(
    row.raw_s.signal(),
    fn(raw : @json.Json) -> @widget.Node { build_detail_node(ctx, cell_id_for_detail, raw) },
  )
  @ui.col(
    [header, calculation, detail_node, error_node],
    row_gap=6.0,
    padding=10.0,
    background_color="bg_panel",
    border_color="border",
  )
}

///|
fn cells_area_node(ctx : AppCtx) -> @widget.Node {
  let list_node = @widget.bind_node(
    ctx.rows.signal(),
    fn(items : Array[CellRow]) -> @widget.Node {
      let nodes : Array[@widget.Node] = []
      for r in items {
        nodes.push(build_cell_row(ctx, r))
      }
      if nodes.length() == 0 {
        nodes.push(
          @ui.text(
            "文档没有可编辑单元。使用 文件 → 新建 或打开一个 .cmeasure。",
            font_size=19.0,
            color="text_secondary",
            wrap=true,
          ),
        )
      }
      @ui.col(nodes, row_gap=10.0, padding=12.0)
    },
  )
  @ui.scroll_view([list_node], ctx.scroll_state, handle=fn(w) { w.node.set_flex_grow(1.0) })
}

///|
fn statusbar_node(ctx : AppCtx) -> @widget.Node {
  @ui.row(
    [
      @ui.text_dyn(
        ctx.status_s.signal(),
        font_size=17.0,
        color="text_secondary",
        wrap=false,
        ellipsis=true,
        max_width=620.0,
      ),
      @ui.when_store_bool(
        ctx.computing_s,
        @ui.text("● 计算中…", font_size=17.0, color="warning", wrap=false),
      ),
      @ui.text_dyn(ctx.kernel_s.signal(), font_size=17.0, color="text_secondary", wrap=false),
    ],
    column_gap=16.0,
    padding=6.0,
    background_color="bg_panel",
    border_color="border",
  )
}

///|
fn ui_tree(ctx : AppCtx) -> Array[@widget.Node] {
  [
    @ui.col(
      [
        toolbar_node(ctx),
        banner_node(ctx),
        cells_area_node(ctx),
        statusbar_node(ctx),
      ],
      row_gap=0.0,
      grow=1.0,

      background_color="bg_page",
    ),
    import_dialog_node(ctx),
  ]
}

///|
fn build_menu_bar(ctx : AppCtx) -> @shell.MenuBar {
  let bar = @shell.MenuBar::new()
  let file_menu = bar.add_menu("文件")
  let it = file_menu.add_item("新建")
  it.set_accelerator("CmdOrCtrl+N")
  it.set_on_click(fn() { action_new(ctx) })
  let it = file_menu.add_item("打开…")
  it.set_accelerator("CmdOrCtrl+O")
  it.set_on_click(fn() { action_open(ctx) })
  let it = file_menu.add_item("导入 CSV/TSV 数据…")
  it.set_on_click(fn() { action_import_data(ctx) })
  let _ = file_menu.add_separator()
  let it = file_menu.add_item("保存")
  it.set_accelerator("CmdOrCtrl+S")
  it.set_on_click(fn() { action_save(ctx) })
  let it = file_menu.add_item("另存为…")
  it.set_accelerator("CmdOrCtrl+Shift+S")
  it.set_on_click(fn() { action_save_as(ctx) })
  let it = file_menu.add_item("从磁盘重载")
  it.set_accelerator("CmdOrCtrl+R")
  it.set_on_click(fn() { action_reload(ctx) })
  let _ = file_menu.add_separator()
  let it = file_menu.add_item("退出")
  it.set_accelerator("CmdOrCtrl+Q")
  it.set_on_click(fn() { action_quit(ctx) })

  let edit_menu = bar.add_menu("编辑")
  let it = edit_menu.add_item("撤销")
  it.set_accelerator("CmdOrCtrl+Alt+Z")
  it.set_on_click(fn() { action_undo(ctx) })
  let it = edit_menu.add_item("重做")
  it.set_accelerator("CmdOrCtrl+Alt+Y")
  it.set_on_click(fn() { action_redo(ctx) })
  let _ = edit_menu.add_separator()
  let it = edit_menu.add_item("添加空白单元格")
  it.set_on_click(fn() { action_add_cell(ctx) })
  let _ = edit_menu.add_separator()
  let it = edit_menu.add_item("立即计算")
  it.set_accelerator("CmdOrCtrl+Enter")
  it.set_on_click(fn() { run_now(ctx) })
  let it = edit_menu.add_item("取消计算")
  it.set_on_click(fn() { stop_compute(ctx) })

  let view_menu = bar.add_menu("视图")
  let it = view_menu.add_item("浅色主题")
  it.set_on_click(fn() { @theme.theme_apply(@theme.default_theme()) })
  let it = view_menu.add_item("深色主题")
  it.set_on_click(fn() { @theme.theme_apply(@theme.dark_theme()) })

  let help_menu = bar.add_menu("帮助")
  let it = help_menu.add_item("关于 Cairn Measure 原生原型")
  it.set_on_click(fn() {
    let _ = @win.show_message_box(
      "关于 Cairn Measure",
      "Cairn Measure 原生桌面原型（Windows 优先）\n" +
      "语言/协议 0.1 · .cmeasure schema 1\n" +
      "计算复用现有 MoonBit 内核与 native batch JSON 接口。",
      @win.Information,
      @win.Ok,
    )
  })
  bar
}
