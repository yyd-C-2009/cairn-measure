// Cairn Measure native-ui · 文件与异步子进程 FFI 封装（Windows 优先，其他平台退化）

///|
extern "c" fn ffi_com_init() -> Int = "cairn_com_init"

///|
#borrow(path, ok)
extern "c" fn ffi_read_file(path : Bytes, ok : Ref[Int]) -> Bytes = "cairn_read_file"

///|
#borrow(path, data, ok)
extern "c" fn ffi_write_file_atomic(
  path : Bytes,
  data : Bytes,
  len : Int,
  ok : Ref[Int],
) -> Int = "cairn_write_file_atomic"

///|
#borrow(exe, args, out_path)
extern "c" fn ffi_proc_spawn(exe : Bytes, args : Bytes, out_path : Bytes) -> Int64 = "cairn_proc_spawn"

///|
#borrow(exit_code)
extern "c" fn ffi_proc_poll(id : Int64, exit_code : Ref[Int]) -> Int = "cairn_proc_poll"

///|
extern "c" fn ffi_proc_cancel(id : Int64) -> Int = "cairn_proc_cancel"

///|
#borrow(path)
extern "c" fn ffi_capture_window(hwnd : Int64, path : Bytes) -> Int = "cairn_capture_window"

///|
extern "c" fn ffi_window_dpi(hwnd : Int64) -> Int = "cairn_window_dpi"

///|
fn strip_bom(s : String) -> String {
  s.trim_start(chars="\u{FEFF}").to_string()
}

///|
/// 读取 UTF-8 文本文件；失败返回 Err(说明)。
fn read_text_file(path : String) -> Result[String, String] {
  let ok = Ref(0)
  let raw = ffi_read_file(@utf8.encode(path), ok)
  if ok.val == 1 {
    Ok(strip_bom(@utf8.decode_lossy(raw)))
  } else {
    Err("读取文件失败: " + path)
  }
}

///|
/// 原子写入 UTF-8 文本：临时文件 + 替换；失败不破坏目标文件。
fn write_text_file_atomic(path : String, text : String) -> Result[Unit, String] {
  let data = @utf8.encode(text)
  let ok = Ref(0)
  let rc = ffi_write_file_atomic(@utf8.encode(path), data, data.length(), ok)
  if rc == 0 && ok.val == 1 {
    Ok(())
  } else {
    Err("写入文件失败（可能无权限或路径不可写）: " + path)
  }
}
