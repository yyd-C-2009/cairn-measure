// A 负责:AST、词法、语法、解释器、公式展开、回写、范围遍历。
// 以下 stub 保证包可编译;A 用真实实现替换本文件与 lexer/parser/ast。

///|
pub fn run_cells(cells : Array[CellInput]) -> RunOutcome {
  let _ = cells
  {
    results: [],
    errors: [
      {
        code: "limit",
        cell: "-",
        line: 1,
        col_start: 1,
        col_end: 1,
        message: "内核尚未实现(A)",
        hint: "",
      },
    ],
  }
}
