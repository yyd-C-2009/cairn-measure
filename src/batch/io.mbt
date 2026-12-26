// D 负责:Cairn Measure 0.1 批量入口(src/batch)的输入与文件 I/O 辅助。
//
// 这里只放输入侧逻辑:
//   - batch_read_input:读取 --text / --json 的实参(- 表示标准输入)
//   - strip_bom:去掉 UTF-8 BOM
//   - build_text_cells:把多行文本切成 cells(id=行号十进制)
// 文件读取用 moonbitlang/core/async 的 fs / stdio(原生目标)。

///|
/// 把 UTF-8 多行文本切成 cells:每行一个 cell,id 为 1 起的行号十进制。
/// 空行忽略(但行号照常计数);去掉 CRLF 的行尾 \r。
fn build_text_cells(text : String) -> Array[@lang.CellInput] {
  let lines = text.split("\n").to_array()
  let cells : Array[@lang.CellInput] = []
  let mut i = 0
  for raw in lines {
    i = i + 1
    let line = raw.to_owned().trim_end(chars="\r").to_owned()
    if !line.trim().is_empty() {
      cells.push(@protocol.make_cell_input(i.to_string(), line))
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
