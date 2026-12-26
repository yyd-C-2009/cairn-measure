// A 负责:语句转 LaTeX。

///|
pub fn latex_of_source(
  cell : String,
  source : String,
) -> Result[String, Diagnostic] {
  let _ = source
  Err({
    code: "limit",
    cell,
    line: 1,
    col_start: 1,
    col_end: 1,
    message: "LaTeX 导出尚未实现(A)",
    hint: "",
  })
}
