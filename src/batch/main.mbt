// D 负责:Cairn Measure 0.1 批量入口(src/batch)。
//
// 用法(详见 docs/README-batch.md):
//   batch --text <file|->   UTF-8 多行文本,每行一个 cell(id=行号十进制),
//                           输出逐行:成功 "id: value_debug",
//                           失败 "id: [code] message (列 col_start-col_end)"
//   batch --json <file|->   整份 JSON 请求(或 stdin),调用 handle_request,
//                           原样输出响应 JSON
//
// 退出码:0 无诊断;1 有诊断(--json 为 ok=false);2 用法错误或读取失败。
// 本文件是 CLI/参数分派与输出;输入/文件 I/O 辅助见 io.mbt。
// 求值走 @lang,JSON 协议走 @protocol。

///|
fn batch_usage() -> String {
  "用法:\n  batch --text <file|->   每行一个 cell(id=行号十进制),输出逐行结果或诊断\n  batch --json <file|->   整份 JSON 协议请求,原样输出响应 JSON\n  batch --batch <file|->  JSON 数组(每项一份 run 请求),逐项隔离运行并输出批响应\n  <file> 写 - 表示从标准输入读取\n退出码:0 无诊断;1 有诊断;2 用法错误或读取失败"
}

///|
fn error_line(e : @lang.Diagnostic) -> String {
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
/// --text:调用一次 run_cells(同一解释器、从上到下),输出逐行结果与诊断。
fn text_mode(text : String) -> Int32 {
  let outcome = @lang.run_cells(build_text_cells(text))
  for r in outcome.results {
    println(r.id + ": " + @lang.value_debug(r.value))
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
  let resp = @protocol.handle_request(text)
  println(resp)
  if @protocol.response_is_ok(resp) {
    0
  } else {
    1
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
  if mode != "--text" && mode != "--json" && mode != "--batch" {
    eprintln(batch_usage())
    return 2
  }
  match batch_read_input(path) {
    Ok(raw) => {
      let text = strip_bom(raw)
      if mode == "--text" {
        text_mode(text)
      } else if mode == "--batch" {
        let resp = @protocol.handle_batch_array(text)
        println(resp)
        if @protocol.response_is_ok(resp) {
          0
        } else {
          1
        }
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
