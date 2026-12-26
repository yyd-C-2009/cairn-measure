// D 负责:表格 AST/结果与散点图结果的共享数据。字段/构造器只由 D 修改。

///|
/// 表格源文中的一列定义(先表达式,后可选约束),行号/列号指向源文。
pub struct TableColumnNode {
  key : String
  source : String
  constraint : String?
  line : Int32
  col_start : Int32
}

///|
/// table[首行定义域, 后续每行一列] 的结构化语法节点。
pub struct TableNode {
  domain_text : String
  domain_line : Int32
  columns : Array[TableColumnNode]
  raw : String
}

///|
pub struct TableCell {
  state : DisplayState
  value : Value?
  reason : String
}

///|
pub struct TableColumn {
  key : String
  name : String
  source : String
  constraint : String
  unit : String
  hidden : Bool
  cells : Array[TableCell]
}

///|
pub struct TableData {
  domain_name : String
  columns : Array[TableColumn]
  row_keys : Array[String]
}

///|
pub struct ChartPoint {
  key : String
  x : Value
  y : Value
  source : String
}

///|
pub struct ChartData {
  mode : String // "formula" | "manual"
  title : String
  x_label : String
  y_label : String
  points : Array[ChartPoint]
  skipped_count : Int32
  skipped_reason : String
}
