// Cairn Measure native-ui · 入口（原生窗口 + 菜单 + 自动化验证钩子）
// 常规用法：
//   app.exe [文档.cmeasure]
// 自动化/验证用法（供实机验证脚本调用，不影响普通启动）：
//   app.exe --open <in.cmeasure> [--set <cellId> <新源码>]... [--save-as <out.cmeasure>]
//           [--reload] [--screenshot <shot.png>] [--dump <summary.json>] [--quit-ms <n>]

///|
fn pump_menus(ctx : AppCtx) -> Unit {
  let _ = @shell.dispatch_menu_command()
  match ctx.host {
    Some(app) =>
      if app.is_running() {
        let _ = app.timer(40, fn() { pump_menus(ctx) })
      }
    None => ()
  }
}

///|
fn capture_png(ctx : AppCtx, path : String) -> Bool {
  match ctx.host {
    Some(app) => ffi_capture_window(app.window().native_handle(), @utf8.encode(path)) == 1
    None => false
  }
}

///|
fn dump_summary(ctx : AppCtx, path : String) -> Result[Unit, String] {
  sync_doc_from_rows(ctx)
  let cells : Array[@json.Json] = []
  for c in ctx.doc.cells {
    let cm : Map[String, @json.Json] = Map([])
    cm["id"] = @json.Json::string(c.id)
    cm["source"] = @json.Json::string(c.source)
    match ctx.rows_by_id.get(c.id) {
      Some(r) => {
        cm["result"] = @json.Json::string(r.result.get())
        cm["error"] = @json.Json::string(r.error.get())
        cm["status"] = @json.Json::string(r.status.get())
      }
      None => ()
    }
    cells.push(@json.Json::object(cm))
  }
  let root : Map[String, @json.Json] = Map([])
  root["path"] = @json.Json::string(ctx.file_path)
  root["title"] = @json.Json::string(ctx.doc.title)
  root["dirty"] = @json.Json::boolean(ctx.doc.dirty)
  root["banner"] = @json.Json::string(ctx.banner_s.get())
  root["status"] = @json.Json::string(ctx.status_s.get())
  root["kernel"] = @json.Json::string(ctx.batch_exe)
  let dpi = match ctx.host {
    Some(app) => ffi_window_dpi(app.window().native_handle())
    None => 0
  }
  root["dpi"] = @json.Json::number(dpi.to_double())
  root["cells"] = @json.Json::array(cells)
  write_text_file_atomic(path, @json.Json::object(root).stringify())
}

///|
fn dump_raw_results(ctx : AppCtx, path : String) -> Result[Unit, String] {
  write_text_file_atomic(path, @json.Json::object(ctx.last_raw).stringify())
}

///|
fn set_row_source(ctx : AppCtx, cell_id : String, source : String) -> Bool {
  match ctx.rows_by_id.get(cell_id) {
    Some(row) => {
      row.src.set(source)
      cell_edited(ctx, cell_id, source)
      true
    }
    None => false
  }
}

///|
fn main {
  let _ = ffi_com_init()
  let ctx = new_app_ctx()
  let args = @env.args()[1:]
  let mut initial_open = ""
  let mut auto_save_as = ""
  let mut shot_path = ""
  let mut dump_path = ""
  let mut dump_raw_path = ""
  let mut do_reload = false
  let mut quit_ms = 0
  let mut scroll_px = 0
  let mut import_path = ""
  let mut cancel_ms = 0
  let mut rerun_ms = 0
  let mut import_apply = false
  let import_errors : Array[String] = []
  let edits : Array[(String, String)] = []
  let late_edits : Array[(Int, String, String)] = []
  let mut i = 0
  while i < args.length() {
    let a = args[i]
    if a == "--open" && i + 1 < args.length() {
      initial_open = args[i + 1]
      i = i + 2
    } else if a == "--save-as" && i + 1 < args.length() {
      auto_save_as = args[i + 1]
      i = i + 2
    } else if a == "--screenshot" && i + 1 < args.length() {
      shot_path = args[i + 1]
      i = i + 2
    } else if a == "--dump" && i + 1 < args.length() {
      dump_path = args[i + 1]
      i = i + 2
    } else if a == "--dump-raw" && i + 1 < args.length() {
      dump_raw_path = args[i + 1]
      i = i + 2
    } else if a == "--set-later" && i + 3 < args.length() {
      let ms = @string.parse_int(args[i + 1]) catch { _ => 0 }
      late_edits.push((ms, args[i + 2], args[i + 3]))
      i = i + 4
    } else if a == "--quit-ms" && i + 1 < args.length() {
      quit_ms = @string.parse_int(args[i + 1]) catch { _ => 0 }
      i = i + 2
    } else if a == "--set" && i + 2 < args.length() {
      edits.push((args[i + 1], args[i + 2]))
      i = i + 3
    } else if a == "--cancel-ms" && i + 1 < args.length() {
      cancel_ms = @string.parse_int(args[i + 1]) catch { _ => 0 }
      i = i + 2
    } else if a == "--rerun-ms" && i + 1 < args.length() {
      rerun_ms = @string.parse_int(args[i + 1]) catch { _ => 0 }
      i = i + 2
    } else if a == "--import" && i + 1 < args.length() {
      import_path = args[i + 1]
      i = i + 2
    } else if a == "--import-apply" {
      import_apply = true
      i = i + 1
    } else if a == "--import-error" && i + 1 < args.length() {
      import_errors.push(args[i + 1])
      i = i + 2
    } else if a == "--scroll" && i + 1 < args.length() {
      scroll_px = @string.parse_int(args[i + 1]) catch { _ => 0 }
      i = i + 2
    } else if a == "--reload" {
      do_reload = true
      i = i + 1
    } else if a == "--help" || a == "-h" {
      println(
        "用法: app.exe [--open] [文档.cmeasure]\n" +
        "自动化: --open <in> [--set <cellId> <源码>]... [--save-as <out>] [--reload] [--screenshot <png>] [--dump <json>] [--quit-ms <ms>]",
      )
      return
    } else if !a.has_prefix("--") && initial_open == "" {
      initial_open = a
      i = i + 1
    } else {
      i = i + 1
    }
  }
  // Opening a document alone is interactive and must not schedule auto-quit.
  let auto_mode = auto_save_as != "" ||
    shot_path != "" ||
    dump_path != "" ||
    dump_raw_path != "" ||
    do_reload ||
    quit_ms > 0 ||
    edits.length() > 0 ||
    late_edits.length() > 0 ||
    scroll_px > 0 || import_path != "" || cancel_ms > 0 || rerun_ms > 0

  let app = match
    @ui.mount_window(
      ui_tree(ctx),
      title="Cairn Measure",
      width=1180,
      height=760,
    ) {
    None => {
      println("无法创建原生窗口（无显示服务）")
      return
    }
    Some(a) => a
  }
  ctx.host = Some(app)
  refresh_title(ctx)
  let bar = build_menu_bar(ctx)
  let _ = bar.apply_to(app.window())
  if quit_ms == 0 { app.window().set_maximized(true) }
  pump_menus(ctx)

  app.bind_combo("CmdOrCtrl+O", fn() { action_open(ctx) })
  app.bind_combo("CmdOrCtrl+S", fn() { action_save(ctx) })
  app.bind_combo("CmdOrCtrl+Shift+S", fn() { action_save_as(ctx) })
  app.bind_combo("CmdOrCtrl+R", fn() { action_reload(ctx) })
  app.bind_combo("CmdOrCtrl+N", fn() { action_new(ctx) })
  app.bind_combo("CmdOrCtrl+Enter", fn() { run_now(ctx) })
  app.bind_combo("CmdOrCtrl+Q", fn() { action_quit(ctx) })
  app.bind_combo("CmdOrCtrl+Alt+Z", fn() { action_undo(ctx) })
  app.bind_combo("CmdOrCtrl+Alt+Y", fn() { action_redo(ctx) })
  app.bind_combo("Escape", fn() { stop_compute(ctx) })

  if initial_open != "" {
    match open_path_internal(ctx, initial_open) {
      Ok(_) => ()
      Err(msg) => {
        ctx.banner_s.set(msg)
        if !auto_mode {
          let _ = @win.show_message_box("打开失败", msg, @win.Warning, @win.Ok)
        }
      }
    }
  }

  if edits.length() > 0 {
    let _ = app.timer(180, fn() {
      for pair in edits {
        let ok = set_row_source(ctx, pair.0, pair.1)
        if !ok {
          ctx.banner_s.set("自动化编辑失败：找不到单元格 " + pair.0)
        }
      }
    })
  }
  for item in late_edits {
    let delay = item.0
    let cid = item.1
    let csrc = item.2
    let _ = app.timer(delay, fn() {
      let _ = set_row_source(ctx, cid, csrc)
    })
  }
  if auto_save_as != "" {
    let _ = app.timer(1100, fn() {
      match save_to_path_internal(ctx, auto_save_as) {
        Ok(_) => println("AUTO_SAVE_OK " + auto_save_as)
        Err(msg) => println("AUTO_SAVE_ERR " + msg)
      }
    })
  }
  if do_reload {
    let _ = app.timer(1400, fn() {
      match open_path_internal(ctx, ctx.file_path) {
        Ok(_) => println("AUTO_RELOAD_OK " + ctx.file_path)
        Err(msg) => println("AUTO_RELOAD_ERR " + msg)
      }
    })
  }
  if cancel_ms > 0 {
    let _ = app.timer(cancel_ms, fn() { stop_compute(ctx) })
  }
  if rerun_ms > 0 {
    let _ = app.timer(rerun_ms, fn() { run_now(ctx) })
  }
  if import_path != "" {
    let _ = app.timer(120, fn() {
      match read_text_file(import_path) {
        Err(msg) => ctx.banner_s.set(msg)
        Ok(text) => {
          let _ = open_import_preview(ctx, text, path_stem(import_path))
          if import_apply {
            let _ = app.timer(220, fn() {
              for spec in import_errors {
                let parts = spec.split("=").to_array()
                if parts.length() >= 2 {
                  let left = parts[0].to_string()
                  let right = parts[1].to_string()
                  match ctx.import_state {
                    Some(st) =>
                      for c in st.cols {
                        if trim_s(c.name_s.get()) == left {
                          c.error_s.set(right)
                        }
                      }
                    None => ()
                  }
                }
              }
              import_confirm(ctx)
              println("AUTO_IMPORT_OK")
            })
          }
        }
      }
    })
  }
  if scroll_px > 0 {
    let _ = app.timer(1600, fn() { ctx.scroll_state.set_offset(scroll_px.to_double()) })
  }
  if shot_path != "" {
    let _ = app.timer(1900, fn() {
      let ok = capture_png(ctx, shot_path)
      let tag = if ok {
        "OK "
      } else {
        "FAIL "
      }
      println("AUTO_SHOT " + tag + shot_path)
    })
  }
  if dump_path != "" {
    let _ = app.timer(if auto_save_as != "" && quit_ms >= 4500 { quit_ms - 400 } else { 2100 }, fn() {
      match dump_summary(ctx, dump_path) {
        Ok(_) => println("AUTO_DUMP_OK " + dump_path)
        Err(msg) => println("AUTO_DUMP_ERR " + msg)
      }
    })
  }
  if dump_raw_path != "" {
    let _ = app.timer(2050, fn() {
      match dump_raw_results(ctx, dump_raw_path) {
        Ok(_) => println("AUTO_RAW_OK " + dump_raw_path)
        Err(msg) => println("AUTO_RAW_ERR " + msg)
      }
    })
  }
  if quit_ms <= 0 && auto_mode {
    quit_ms = 2500
  }
  if quit_ms > 0 {
    let _ = app.timer(quit_ms, fn() { app.quit() })
  }

  app.run()

  if !auto_mode && ctx.doc.dirty {
    let r = @win.show_message_box(
      "未保存的更改",
      "窗口已关闭，但「" + ctx.doc.title + "」有未保存的更改。是否保存？",
      @win.Question,
      @win.YesNoCancel,
      default_index=0,
    )
    match r {
      @win.Yes => {
        let _ = save_current_internal(ctx)
      }
      _ => ()
    }
  }
  cancel_pending(ctx)
  println("Cairn Measure native-ui exited")
}
