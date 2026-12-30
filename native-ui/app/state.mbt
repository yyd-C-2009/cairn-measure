// Cairn Measure native-ui · 应用状态与文档动作（打开/保存/重载/异步计算）
// 设计：
//  - 文档模型保留原始 JSON 字段；行编辑通过每格 Store[String] 驱动；
//  - 计算优先走外部 batch.exe --json（异步子进程，不阻塞 UI，按 gen 丢弃过期响应）；
//    找不到 batch.exe 时退化到进程内 @protocol.handle_request（同步，文档注明限制）；
//  - 写入采用临时文件原子替换，失败时保持原文件并保留 dirty 状态。

///|
struct CellRow {
  id : String
  key : String
  src : @base.Store[String]
  result : @base.Store[String]
  error : @base.Store[String]
  has_error : @base.Store[Bool]
  status : @base.Store[String]
  raw_s : @base.Store[@json.Json]
  focus_id : Int
  err_line : Ref[Int]
  err_col : Ref[Int]
}

///|
struct DocSnap {
  cells : Array[(String, String)]
}

///|
struct PendingJob {
  proc_id : Int64
  gen : Int
  req_path : String
  out_path : String
  started_ms : Int64
}

///|
struct AppCtx {
  mut host : @widget.WindowHost?
  mut doc : DocModel
  mut file_path : String
  mut saved_fp : String
  mut gen : Int
  mut epoch : Int
  mut debounce_timer : Int
  mut poll_timer : Int
  mut pending : PendingJob?
  mut batch_exe : String
  mut batch_checked : Bool
  mut next_focus_id : Int
  mut temp_counter : Int
  mut last_raw : Map[String, @json.Json]
  mut last_run_ms : Int64
  mut undo_stack : Array[DocSnap]
  mut redo_stack : Array[DocSnap]
  mut last_edit_ms : Int64
  mut last_edit_cell : String
  mut restoring : Bool
  mut chart_zooms : Map[String, ChartZoom]
  mut import_state : ImportState?
  import_visible : @base.Store[Bool]
  import_gen : @base.Store[Int]
  scroll_state : @ui.ScrollState
  rows : @base.ListStore[CellRow]
  mut rows_by_id : Map[String, CellRow]
  title_s : @base.Store[String]
  path_s : @base.Store[String]
  status_s : @base.Store[String]
  dirty_s : @base.Store[Bool]
  banner_s : @base.Store[String]
  computing_s : @base.Store[Bool]
  kernel_s : @base.Store[String]
}

///|
fn new_app_ctx() -> AppCtx {
  let doc = new_document()
  let rows : @base.ListStore[CellRow] = @base.ListStore::new()
  {
    host: None,
    doc,
    file_path: "",
    saved_fp: doc_sources_fingerprint(doc),
    gen: 0,
    epoch: 1,
    debounce_timer: 0,
    poll_timer: 0,
    pending: None,
    batch_exe: "",
    batch_checked: false,
    next_focus_id: 100,
    temp_counter: 0,
    last_raw: Map([]),
    last_run_ms: 0L,
    undo_stack: [],
    redo_stack: [],
    last_edit_ms: 0L,
    last_edit_cell: "",
    restoring: false,
    chart_zooms: Map([]),
    import_state: None,
    import_visible: @base.Store::new(false),
    import_gen: @base.Store::new(0),
    scroll_state: @ui.ScrollState::new(),
    rows,
    rows_by_id: Map([]),
    title_s: @base.Store::new("Cairn Measure"),
    path_s: @base.Store::new("（未保存）"),
    status_s: @base.Store::new("就绪"),
    dirty_s: @base.Store::new(false),
    banner_s: @base.Store::new(""),
    computing_s: @base.Store::new(false),
    kernel_s: @base.Store::new("内核：尚未计算"),
  }
}

///|
fn refresh_title(ctx : AppCtx) -> Unit {
  let mark = if ctx.doc.dirty {
    "● "
  } else {
    ""
  }
  let base_title = if ctx.doc.title == "" {
    "未命名文档"
  } else {
    ctx.doc.title
  }
  let t = mark + base_title + " — Cairn Measure"
  ctx.title_s.set(t)
  ctx.dirty_s.set(ctx.doc.dirty)
  let p = if ctx.file_path == "" {
    "（未保存）"
  } else {
    ctx.file_path
  }
  ctx.path_s.set(p)
  match ctx.host {
    Some(app) => app.window().set_title(t)
    None => ()
  }
}

///|
fn mark_dirty(ctx : AppCtx) -> Unit {
  if !ctx.doc.dirty {
    ctx.doc.dirty = true
    refresh_title(ctx)
  }
}

///|
fn make_row(ctx : AppCtx, cell : DocCell, epoch : Int) -> CellRow {
  ctx.next_focus_id = ctx.next_focus_id + 1
  let fid = ctx.next_focus_id
  {
    id: cell.id,
    key: epoch.to_string() + ":" + cell.id,
    src: @base.Store::new(cell.source),
    result: @base.Store::new(""),
    error: @base.Store::new(""),
    has_error: @base.Store::new(false),
    status: @base.Store::new("待计算"),
    raw_s: @base.Store::new(@json.null),
    focus_id: fid,
    err_line: Ref(0),
    err_col: Ref(0),
  }
}

///|
fn rebuild_rows(ctx : AppCtx) -> Unit {
  ctx.epoch = ctx.epoch + 1
  let epoch = ctx.epoch
  let new_rows : Array[CellRow] = []
  let map : Map[String, CellRow] = Map([])
  for c in ctx.doc.cells {
    let r = make_row(ctx, c, epoch)
    new_rows.push(r)
    map[c.id] = r
  }
  ctx.rows_by_id = map
  let n = ctx.rows.length()
  ctx.rows.splice(0, n, new_rows)
}

///|
/// 把行编辑器的当前文本同步回文档模型（计算/保存前保证一致）。
fn sync_doc_from_rows(ctx : AppCtx) -> Unit {
  for i = 0; i < ctx.doc.cells.length(); i = i + 1 {
    let c = ctx.doc.cells[i]
    match ctx.rows_by_id.get(c.id) {
      Some(r) => {
        let now = r.src.get()
        if now != ctx.doc.cells[i].source {
          ctx.doc.cells[i].source = now
        }
      }
      None => ()
    }
  }
}

///|
fn cell_edited(ctx : AppCtx, cell_id : String, text : String) -> Unit {
  if ctx.restoring {
    return
  }
  let idx = doc_find_cell_index(ctx.doc, cell_id)
  if idx >= 0 && ctx.doc.cells[idx].source != text {
    push_undo_point(ctx, cell_id)
    ctx.doc.cells[idx].source = text
    mark_dirty(ctx)
    schedule_run_debounced(ctx)
  }
}

///|
fn cancel_timer_if(ctx : AppCtx, id : Int) -> Unit {
  if id > 0 {
    match ctx.host {
      Some(app) => {
        let _ = app.cancel_timer(id)
      }
      None => ()
    }
  }
}

///|
fn schedule_run_debounced(ctx : AppCtx) -> Unit {
  ctx.gen = ctx.gen + 1
  cancel_timer_if(ctx, ctx.debounce_timer)
  ctx.debounce_timer = 0
  let g = ctx.gen
  match ctx.host {
    Some(app) => {
      ctx.debounce_timer = app.timer(260, fn() {
        ctx.debounce_timer = 0
        if ctx.gen == g {
          start_compute(ctx, g)
        }
      })
    }
    None => start_compute(ctx, g)
  }
}

///|
/// 立即运行（按钮/Ctrl+Enter/菜单）：取消 debounce，递增代次并取消旧计算。
fn run_now(ctx : AppCtx) -> Unit {
  cancel_timer_if(ctx, ctx.debounce_timer)
  ctx.debounce_timer = 0
  ctx.gen = ctx.gen + 1
  start_compute(ctx, ctx.gen)
}

///|
fn temp_path(ctx : AppCtx, tag : String) -> String {
  ctx.temp_counter = ctx.temp_counter + 1
  let dir = match @sys.sys_getenv("TEMP") {
    Some(d) => if d != "" {
      d
    } else {
      "."
    }
    None => "."
  }
  let sep = if dir.has_suffix("\\") || dir.has_suffix("/") {
    ""
  } else {
    "\\"
  }
  dir +
  sep +
  "cairn-ui-" +
  ctx.temp_counter.to_string() +
  "-" +
  tag +
  ".json"
}

///|
fn candidate_batch_paths() -> Array[String] {
  let out : Array[String] = []
  match @sys.sys_getenv("CAIRN_BATCH_EXE") {
    Some(p) =>
      if p != "" {
        out.push(p)
      }
    None => ()
  }
  let cwd = @sys.current_dir()
  for base in [cwd, cwd + "\\.."] {
    for profile in ["debug", "release"] {
      // 根仓库产物路径：命名空间改名（yyd-C-2009/cairn-measure）后源码目录仍为
      // src/batch，构建产物落 build\src\batch；随包分发时另有 exe_dir\batch.exe 探测
      out.push(base + "\\_build\\native\\" + profile + "\\build\\src\\batch\\batch.exe")
    }
  }
  let mut dir = @sys.exe_dir()
  for _ in 0..<10 {
    for profile in ["debug", "release"] {
      out.push(dir + "\\_build\\native\\" + profile + "\\build\\src\\batch\\batch.exe")
    }
    out.push(dir + "\\batch.exe")
    let norm = dir.replace_all(old="\\", new="/")
    let parts = norm.split("/").to_array()
    let n = parts.length()
    if n <= 2 {
      break
    }
    let sb = StringBuilder()
    for i = 0; i < n - 1; i = i + 1 {
      if i > 0 {
        sb.write_char('/')
      }
      sb.write_string(parts[i].to_string())
    }
    dir = sb.to_string()
  }
  out
}

///|
fn ensure_batch_exe(ctx : AppCtx) -> String {
  if ctx.batch_checked {
    return ctx.batch_exe
  }
  ctx.batch_checked = true
  for p in candidate_batch_paths() {
    if @sys.sys_path_exists(p) {
      ctx.batch_exe = p
      return p
    }
  }
  ctx.batch_exe = ""
  ""
}

///|
fn cleanup_pending_files(job : PendingJob) -> Unit {
  let _ = @sys.sys_remove_file(job.req_path)
  let _ = @sys.sys_remove_file(job.out_path)
}

///|
fn cancel_pending(ctx : AppCtx) -> Unit {
  match ctx.pending {
    Some(job) => {
      let _ = ffi_proc_cancel(job.proc_id)
      cleanup_pending_files(job)
      ctx.pending = None
    }
    None => ()
  }
  cancel_timer_if(ctx, ctx.poll_timer)
  ctx.poll_timer = 0
  ctx.computing_s.set(false)
}

///|
fn stop_compute(ctx : AppCtx) -> Unit {
  ctx.gen = ctx.gen + 1
  cancel_pending(ctx)
  cancel_timer_if(ctx, ctx.debounce_timer)
  ctx.debounce_timer = 0
  ctx.status_s.set("已取消计算")
}

///|
fn start_compute(ctx : AppCtx, gen : Int) -> Unit {
  sync_doc_from_rows(ctx)
  if ctx.pending is Some(_) {
    cancel_pending(ctx)
  }
  ctx.last_run_ms = @win.now_ms()
  let req = build_run_request(ctx.doc)
  let exe = ensure_batch_exe(ctx)
  let mut started_async = false
  if exe != "" {
    let req_path = temp_path(ctx, "req")
    let out_path = temp_path(ctx, "out")
    match write_text_file_atomic(req_path, req) {
      Ok(_) => {
        let args = "--json \"" + req_path + "\""
        let proc_id = ffi_proc_spawn(
          @utf8.encode(exe),
          @utf8.encode(args),
          @utf8.encode(out_path),
        )
        if proc_id > 0L {
          ctx.pending = Some({
            proc_id,
            gen,
            req_path,
            out_path,
            started_ms: ctx.last_run_ms,
          })
          ctx.computing_s.set(true)
          ctx.status_s.set("计算中（异步 batch）…")
          ctx.kernel_s.set("内核：原生 batch --json（异步，不阻塞界面）")
          started_async = true
          schedule_poll(ctx)
        } else {
          let _ = @sys.sys_remove_file(req_path)
          let _ = @sys.sys_remove_file(out_path)
        }
      }
      Err(msg) => ctx.banner_s.set(msg)
    }
  }
  if !started_async {
    // 退化路径：找不到 batch.exe 或启动失败时，进程内调用内核协议。
    ctx.computing_s.set(true)
    ctx.status_s.set("计算中（进程内）…")
    ctx.kernel_s.set("内核：进程内同步（未找到 batch.exe，已知限制）")
    let resp = @protocol.handle_request(req)
    ctx.computing_s.set(false)
    if gen == ctx.gen {
      apply_response_text(ctx, gen, resp)
    }
  }
}

///|
fn schedule_poll(ctx : AppCtx) -> Unit {
  match ctx.host {
    Some(app) => {
      ctx.poll_timer = app.timer(15, fn() { poll_pending(ctx) })
    }
    None => ()
  }
}

///|
fn poll_pending(ctx : AppCtx) -> Unit {
  ctx.poll_timer = 0
  match ctx.pending {
    Some(job) => {
      let exit_code = Ref(0)
      let state = ffi_proc_poll(job.proc_id, exit_code)
      if state == 0 {
        schedule_poll(ctx)
        return
      }
      let out_text = match read_text_file(job.out_path) {
        Ok(s) => s
        Err(_) => ""
      }
      cleanup_pending_files(job)
      ctx.pending = None
      ctx.computing_s.set(false)
      if state < 0 && out_text == "" {
        if job.gen == ctx.gen {
          ctx.banner_s.set("计算子进程异常退出（无响应输出）")
          ctx.status_s.set("计算失败")
        }
      } else if job.gen != ctx.gen {
        ctx.status_s.set("已丢弃过期响应")
      } else {
        if exit_code.val != 0 && out_text.trim().to_owned() == "" {
          ctx.banner_s.set("计算子进程无响应（退出码 " + exit_code.val.to_string() + "）")
          ctx.status_s.set("计算失败")
        } else {
          apply_response_text(ctx, job.gen, out_text)
        }
      }
    }
    None => ()
  }
}

///|
fn apply_response_text(ctx : AppCtx, gen : Int, text : String) -> Unit {
  if gen != ctx.gen {
    ctx.status_s.set("已丢弃过期响应")
    return
  }
  let (digits, notation) = display_options(ctx.doc)
  match parse_response(text, digits, notation) {
    Err(msg) => {
      ctx.banner_s.set(msg)
      ctx.status_s.set("响应解析失败")
    }
    Ok(out) => {
      ctx.last_raw = out.result_raw
      // 计算响应只清「计算相关」横幅：打开/保存失败等持久性提示不被一次
      // 成功的重算冲掉（验收 D 实测：响应落在保存失败与 dump 之间会清掉横幅）。
      let cur_banner = ctx.banner_s.get()
      if out.file_errors.length() > 0 {
        ctx.banner_s.set(out.file_errors.map(fn(e) { format_cell_error(e) }).join("\n"))
      } else if cur_banner == "" || cur_banner.has_prefix("计算") {
        ctx.banner_s.set("")
      }
      let mut n_ok = 0
      let mut n_err = 0
      for c in ctx.doc.cells {
        match ctx.rows_by_id.get(c.id) {
          Some(row) => {
            let res_text = match out.results.get(c.id) {
              Some(s) => s
              None => ""
            }
            let errs : Array[CellErrInfo] = match out.errors_by_cell.get(c.id) {
              Some(list) => list
              None => []
            }
            row.result.set(res_text)
            row.raw_s.set(
              match out.result_raw.get(c.id) {
                Some(raw) => raw
                None => @json.null
              },
            )
            if errs.length() > 0 {
              n_err = n_err + 1
              row.error.set(errs.map(fn(e) { format_cell_error(e) }).join("\n"))
              row.has_error.set(true)
              row.err_line.val = errs[0].line
              row.err_col.val = errs[0].c1
              row.status.set("✗ 错误")
            } else {
              row.error.set("")
              row.has_error.set(false)
              row.err_line.val = 0
              row.err_col.val = 0
              if res_text != "" {
                n_ok = n_ok + 1
                row.status.set("✓ 完成")
              } else {
                row.status.set("—")
              }
            }
          }
          None => ()
        }
      }
      let ms = @win.now_ms() - ctx.last_run_ms
      let err_part = if n_err > 0 {
        "，" + n_err.to_string() + " 项错误"
      } else {
        ""
      }
      ctx.status_s.set(
        "计算完成：" +
        n_ok.to_string() +
        " 项成功" +
        err_part +
        " · " +
        ms.to_string() +
        " ms",
      )
    }
  }
}

// ---------------- 文档动作 ----------------

///|
fn open_path_internal(ctx : AppCtx, path : String) -> Result[Unit, String] {
  match read_text_file(path) {
    Err(msg) => Err(msg)
    Ok(text) =>
      match parse_document(text, path) {
        Err(msg) => Err("无法打开 \"" + path + "\"：" + msg)
        Ok(doc) => {
          cancel_pending(ctx)
          cancel_timer_if(ctx, ctx.debounce_timer)
          ctx.debounce_timer = 0
          ctx.doc = doc
          ctx.file_path = path
          ctx.saved_fp = doc_sources_fingerprint(doc)
          ctx.undo_stack = []
          ctx.redo_stack = []
          ctx.chart_zooms = Map([])
          ctx.last_edit_cell = ""
          ctx.banner_s.set("")
          rebuild_rows(ctx)
          refresh_title(ctx)
          run_now(ctx)
          ctx.status_s.set("已打开 " + path)
          Ok(())
        }
      }
  }
}

///|
fn save_to_path_internal(ctx : AppCtx, path : String) -> Result[Unit, String] {
  sync_doc_from_rows(ctx)
  let text = serialize_document(ctx.doc)
  match write_text_file_atomic(path, text) {
    Err(msg) => {
      ctx.banner_s.set("保存失败：" + msg)
      ctx.status_s.set("保存失败（原文件保持不动，更改仍未保存）")
      Err(msg)
    }
    Ok(_) => {
      ctx.file_path = path
      ctx.saved_fp = doc_sources_fingerprint(ctx.doc)
      ctx.doc.dirty = false
      ctx.banner_s.set("")
      refresh_title(ctx)
      ctx.status_s.set("已保存到 " + path)
      Ok(())
    }
  }
}

///|
fn save_current_internal(ctx : AppCtx) -> Result[Unit, String] {
  if ctx.file_path != "" {
    save_to_path_internal(ctx, ctx.file_path)
  } else {
    match save_dialog_path(ctx) {
      Some(p) => save_to_path_internal(ctx, p)
      None => Err("已取消保存")
    }
  }
}

///|
fn confirm_unsaved(ctx : AppCtx) -> Bool {
  if !ctx.doc.dirty {
    return true
  }
  let r = @win.show_message_box(
    "未保存的更改",
    "「" + ctx.doc.title + "」有未保存的更改。是否先保存？",
    @win.Question,
    @win.YesNoCancel,
    default_index=0,
  )
  match r {
    @win.Yes =>
      match save_current_internal(ctx) {
        Ok(_) => true
        Err(_) => false
      }
    @win.No => true
    _ => false
  }
}

///|
fn parent_window_id(ctx : AppCtx) -> Int64 {
  match ctx.host {
    Some(app) => app.window().id
    None => 0L
  }
}

///|
fn save_dialog_path(ctx : AppCtx) -> String? {
  let dlg = @sys.FileDialog::new_save()
  dlg.set_filters("Cairn Measure 文档:.cmeasure|所有文件:*")
  let default_name = if ctx.doc.title != "" {
    ctx.doc.title
  } else {
    "document"
  }
  dlg.set_filename(default_name + ".cmeasure")
  let ok = dlg.run_for_window(parent_window_id(ctx))
  let result = if ok {
    dlg.get_result()
  } else {
    ""
  }
  dlg.destroy()
  if result == "" {
    None
  } else if !result.has_suffix(".cmeasure") {
    Some(result + ".cmeasure")
  } else {
    Some(result)
  }
}

///|
fn open_dialog_path(ctx : AppCtx) -> String? {
  let dlg = @sys.FileDialog::new_open()
  dlg.set_filters("Cairn Measure 文档:.cmeasure|所有文件:*")
  let ok = dlg.run_for_window(parent_window_id(ctx))
  let result = if ok {
    dlg.get_result()
  } else {
    ""
  }
  dlg.destroy()
  if result == "" {
    None
  } else {
    Some(result)
  }
}

///|
fn action_open(ctx : AppCtx) -> Unit {
  if !confirm_unsaved(ctx) {
    return
  }
  match open_dialog_path(ctx) {
    Some(p) =>
      match open_path_internal(ctx, p) {
        Ok(_) => ()
        Err(msg) => {
          ctx.banner_s.set(msg)
          let _ = @win.show_message_box("打开失败", msg, @win.Warning, @win.Ok)
        }
      }
    None => ()
  }
}

///|
fn action_save(ctx : AppCtx) -> Unit {
  let _ = save_current_internal(ctx)
}

///|
fn action_save_as(ctx : AppCtx) -> Unit {
  match save_dialog_path(ctx) {
    Some(p) => {
      let _ = save_to_path_internal(ctx, p)
    }
    None => ()
  }
}

///|
fn action_reload(ctx : AppCtx) -> Unit {
  if ctx.file_path == "" {
    ctx.status_s.set("当前文档尚未保存到文件，无法重载")
    return
  }
  if !confirm_unsaved(ctx) {
    return
  }
  match open_path_internal(ctx, ctx.file_path) {
    Ok(_) => ctx.status_s.set("已从磁盘重载 " + ctx.file_path)
    Err(msg) => ctx.banner_s.set(msg)
  }
}

///|
fn action_new(ctx : AppCtx) -> Unit {
  if !confirm_unsaved(ctx) {
    return
  }
  cancel_pending(ctx)
  let doc = new_document()
  ctx.doc = doc
  ctx.file_path = ""
  ctx.saved_fp = doc_sources_fingerprint(doc)
  ctx.undo_stack = []
  ctx.redo_stack = []
  ctx.chart_zooms = Map([])
  ctx.last_edit_cell = ""
  ctx.banner_s.set("")
  rebuild_rows(ctx)
  refresh_title(ctx)
  ctx.last_raw = Map([])
  ctx.status_s.set("已新建空白文档")
}

///|
fn action_quit(ctx : AppCtx) -> Unit {
  if !confirm_unsaved(ctx) {
    return
  }
  match ctx.host {
    Some(app) => app.quit()
    None => ()
  }
}

///|
/// 错误定位：聚焦单元格并把行列信息写入状态栏（UI 中“定位”按钮调用）。
fn locate_error(ctx : AppCtx, cell_id : String) -> Unit {
  match ctx.rows_by_id.get(cell_id) {
    Some(row) => {
      match ctx.host {
        Some(app) => {
          let _ = app.focus_by_id(row.focus_id)
        }
        None => ()
      }
      if row.err_line.val > 0 {
        ctx.status_s.set(
          "定位到单元格 " +
          cell_id +
          "：第 " +
          row.err_line.val.to_string() +
          " 行 " +
          row.err_col.val.to_string() +
          " 列",
        )
      } else {
        ctx.status_s.set("聚焦单元格 " + cell_id)
      }
    }
    None => ()
  }
}

// ---------------- 撤销 / 重做 / 添加单元格（阶段 3） ----------------

///|
fn snapshot_sources(doc : DocModel) -> Array[(String, String)] {
  let out : Array[(String, String)] = []
  for c in doc.cells {
    out.push((c.id, c.source))
  }
  out
}

///|
/// 在一次提交批次之前记下撤销点；同一单元格 700ms 内连续输入的改动合并为一批。
fn push_undo_point(ctx : AppCtx, cell_id : String) -> Unit {
  let now = @win.now_ms()
  let need = ctx.undo_stack.length() == 0 ||
    ctx.last_edit_cell != cell_id ||
    now - ctx.last_edit_ms > 700L
  if need {
    ctx.undo_stack.push({ cells: snapshot_sources(ctx.doc) })
    if ctx.undo_stack.length() > 50 {
      let _ = ctx.undo_stack.remove(0)
    }
    while ctx.redo_stack.length() > 0 {
      let _ = ctx.redo_stack.remove(ctx.redo_stack.length() - 1)
    }
  }
  ctx.last_edit_ms = now
  ctx.last_edit_cell = cell_id
}

///|
fn restore_snapshot(ctx : AppCtx, snap : DocSnap) -> Unit {
  ctx.restoring = true
  let m : Map[String, String] = Map([])
  for pair in snap.cells {
    m[pair.0] = pair.1
  }
  for i = 0; i < ctx.doc.cells.length(); i = i + 1 {
    let id = ctx.doc.cells[i].id
    match m.get(id) {
      Some(src) => {
        ctx.doc.cells[i].source = src
        match ctx.rows_by_id.get(id) {
          Some(row) => row.src.set(src)
          None => ()
        }
      }
      None => ()
    }
  }
  ctx.doc.dirty = doc_sources_fingerprint(ctx.doc) != ctx.saved_fp
  ctx.restoring = false
  ctx.last_edit_cell = ""
  refresh_title(ctx)
  schedule_run_debounced(ctx)
}

///|
fn action_undo(ctx : AppCtx) -> Unit {
  if ctx.undo_stack.length() == 0 {
    ctx.status_s.set("没有可撤销的更改")
    return
  }
  let cur : DocSnap = { cells: snapshot_sources(ctx.doc) }
  let prev = ctx.undo_stack[ctx.undo_stack.length() - 1]
  let _ = ctx.undo_stack.remove(ctx.undo_stack.length() - 1)
  ctx.redo_stack.push(cur)
  restore_snapshot(ctx, prev)
  ctx.status_s.set("已撤销上一批次")
}

///|
fn action_redo(ctx : AppCtx) -> Unit {
  if ctx.redo_stack.length() == 0 {
    ctx.status_s.set("没有可重做的更改")
    return
  }
  let cur : DocSnap = { cells: snapshot_sources(ctx.doc) }
  let next = ctx.redo_stack[ctx.redo_stack.length() - 1]
  let _ = ctx.redo_stack.remove(ctx.redo_stack.length() - 1)
  ctx.undo_stack.push(cur)
  restore_snapshot(ctx, next)
  ctx.status_s.set("已重做")
}

///|
fn action_add_cell(ctx : AppCtx) -> Unit {
  sync_doc_from_rows(ctx)
  push_undo_point(ctx, "__add__")
  let mut n = ctx.doc.cells.length() + 1
  let mut id = "c_" + n.to_string()
  while doc_find_cell_index(ctx.doc, id) >= 0 {
    n = n + 1
    id = "c_" + n.to_string()
  }
  let fields : Map[String, @json.Json] = Map([])
  fields["id"] = @json.Json::string(id)
  fields["source"] = @json.Json::string("")
  ctx.doc.cells.push({ id, source: "", fields })
  ctx.doc.dirty = true
  rebuild_rows(ctx)
  refresh_title(ctx)
  ctx.status_s.set("已添加单元格 " + id)
}
