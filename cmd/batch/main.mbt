// D 负责:Cairn Measure 0.1 批量入口(cmd/batch)。
//
// 用法(详见项目根 README-batch.md):
//   batch --text <file|->   UTF-8 多行文本,每行一个 cell(id=行号十进制),
//                           输出逐行:成功 "id: value_debug",
//                           失败 "id: [code] message (列 col_start-col_end)"
//   batch --json <file|->   整份 JSON 请求(或 stdin),调用 handle_request,
//                           原样输出响应 JSON
//
// 退出码:0 无诊断;1 有诊断(--json 为 ok=false);2 用法错误或读取失败。
// 文件读取用 moonbitlang/core/async 的 fs / stdio(原生目标)。

///|
fn batch_usage() -> String {
  "用法:\n  batch --text <file|->   每行一个 cell(id=行号十进制),输出逐行结果或诊断\n  batch --json <file|->   整份 JSON 协议请求,原样输出响应 JSON\n  <file> 写 - 表示从标准输入读取\n退出码:0 无诊断;1 有诊断;2 用法错误或读取失败"
}

///|
fn error_line(e : @core.Diagnostic) -> String {
  let id = if e.cell.is_empty() { "-" } else { e.cell }
  id +
  ": [" +
  e.code +
  "] " +
  e.message +
  " (列 " +
  e.col_start.to_string() +
  "-" +
  e.col_end.to_string() +
  ")"
}

///|
/// 把 UTF-8 多行文本切成 cells:每行一个 cell,id 为 1 起的行号十进制。
/// 空行忽略(但行号照常计数);去掉 CRLF 的行尾 \r。
fn build_text_cells(text : String) -> Array[@core.CellInput] {
  let lines = text.split("\n").to_array()
  let cells : Array[@core.CellInput] = []
  let mut i = 0
  for raw in lines {
    i = i + 1
    let line = raw.to_owned().trim_end(chars="\r").to_owned()
    if !line.trim().is_empty() {
      cells.push(@core.make_cell_input(i.to_string(), line))
    }
  }
  cells
}

///|
/// 去掉 UTF-8 BOM(Windows 记事本等工具可能写入)。只影响开头,不改动正文。
fn strip_bom(text : String) -> String {
  text.trim_start(chars="\u{FEFF}").to_owned()
}

///|
/// --text:调用一次 run_cells(同一解释器、从上到下),输出逐行结果与诊断。
fn text_mode(text : String) -> Int32 {
  let outcome = @core.run_cells(build_text_cells(text))
  for r in outcome.results {
    println(r.id + ": " + @core.value_debug(r.value))
  }
  for e in outcome.errors {
    println(error_line(e))
  }
  if outcome.errors.length() > 0 {
    1
  } else {
    0
  }
}

///|
/// --json:输入必须是完整协议请求;响应原样输出。
fn json_mode(text : String) -> Int32 {
  let resp = @core.handle_request(text)
  println(resp)
  if @core.response_is_ok(resp) {
    0
  } else {
    1
  }
}

///|
/// 读取 --text / --json 的实参:- 表示标准输入,其余按路径读 UTF-8 文本。
async fn batch_read_input(path : String) -> Result[String, String] {
  if path == "-" {
    let r = Ok(@stdio.stdin.text.read_all()) catch { e => Err(e) }
    match r {
      Ok(s) => Ok(s)
      Err(_) => Err("读取标准输入失败")
    }
  } else {
    let r = Ok(@fs.read_text(path)) catch { e => Err(e) }
    match r {
      Ok(s) => Ok(s)
      Err(_) => Err("读取文件失败: " + path)
    }
  }
}

///|
async fn batch_main() -> Int32 {
  let args = @env.args()
  if args.length() == 2 && (args[1] == "--help" || args[1] == "-h") {
    println(batch_usage())
    return 0
  }
  if args.length() != 3 {
    eprintln(batch_usage())
    return 2
  }
  let mode = args[1]
  let path = args[2]
  if mode != "--text" && mode != "--json" {
    eprintln(batch_usage())
    return 2
  }
  match batch_read_input(path) {
    Ok(raw) => {
      let text = strip_bom(raw)
      if mode == "--text" {
        text_mode(text)
      } else {
        json_mode(text)
      }
    }
    Err(msg) => {
      eprintln(msg)
      2
    }
  }
}

///|
async fn main {
  let code = batch_main() catch { _ => 2 }
  if code != 0 {
    @env.exit(code)
  }
}
