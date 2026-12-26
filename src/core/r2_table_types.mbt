// D 负责:表格 AST/结果与散点图结果的共享数据。字段/构造器只由 D 修改。
// 追加字段原则:保留 lead 冻结的原有字段名/顺序/语义,只在末尾追加并同步本模块
// 全部构造处与 builtin.mbt 的 JSON 输出。

///|
/// 表格源文中的一列定义(先表达式,后可选约束),行号/列号指向源文。
///   key       稳定列键(缺省时由 r2_eval_table 回退为 "c1","c2",...)
///   source    表达式源文(不含约束)
///   constraint 可选约束表达式源文(不含前导逗号)
///   line      该列在 cell 源文中的 1 起行号
///   col_start 表达式在源文该行的 1 起 Unicode 码点列号
pub struct TableColumnNode {
  key : String
  source : String
  constraint : String?
  line : Int32
  col_start : Int32
}

///|
/// table[首行定义域, 后续每行一列] 的结构化语法节点。
/// domain_text 是去括号后的首行文本(如 "n in 1..12"),domain_line 为其在 cell
/// 源文中的 1 起行号;columns 顺序即输入行顺序;raw 为完整 table[...] 源文。
pub struct TableNode {
  domain_text : String
  domain_line : Int32
  columns : Array[TableColumnNode]
  raw : String
}

///|
/// 一个表格单元的求值结果。state 只取 DSValid / DSMissing / DSUnselected;
/// hidden 是列级显示设置,由 TableColumn.hidden 表达,不写入单元格本身。
/// value 在 DSUnselected 时仍保留原值;DSMissing 时为 None。
pub struct TableCell {
  state : DisplayState
  value : Value?
  reason : String
}

///|
/// 表格的一列。第一列固定是定义域列(key=domain_name, source=domain_name),
/// 之后依次对应 table[...] 的每条输入行。
/// 追加字段:
///   title  自定义表头标题(空串=用 name)
///   format 显示/导出格式:"auto" | "fixed:N" | "sig:N" | "sci" | "plain"
///   align  对齐:"auto" | "left" | "right" | "center"
pub struct TableColumn {
  key : String
  name : String
  source : String
  constraint : String
  unit : String
  hidden : Bool
  cells : Array[TableCell]
  title : String
  format : String
  align : String
}

///|
/// 表格结果。columns[0] 是定义域列;row_keys 与每个 columns[*].cells 按位置一一
/// 对应(所有列等长,空位以 DSMissing 保留,绝不压缩)。source 为原始 table[...]
/// 源文,供界面重建/校验;title 为表格标题(空串=自动)。
pub struct TableData {
  domain_name : String
  columns : Array[TableColumn]
  row_keys : Array[String]
  source : String
  title : String
}

///|
/// 散点图的一个点。key 为行键(公式模式=选集行键,手动模式="p1","p2",...);
/// x/y 保留原始 Value(可能带单位/误差);source 为来源描述(手动模式="manual")。
pub struct ChartPoint {
  key : String
  x : Value
  y : Value
  source : String
}

///|
/// 散点图结果。mode = "formula" | "manual"。
/// 追加字段:
///   x_unit/y_unit  首有效点的显示单位(无量纲为 "")
///   x_expr/y_expr  公式模式的横/纵轴表达式源文(手动模式为空)
///   selection      选集源文(如 "n in 1..12");手动模式为空
///   source         选集或初始化的原始描述
///   skipped        被跳过的行逐条原因(如 "n=4：y 缺测")
///   x_min/x_max/y_min/y_max  按点中心值自动计算的轴范围(无点为 None)
pub struct ChartData {
  mode : String // "formula" | "manual"
  title : String
  x_label : String
  y_label : String
  points : Array[ChartPoint]
  skipped_count : Int32
  skipped_reason : String
  x_unit : String
  y_unit : String
  x_expr : String
  y_expr : String
  selection : String
  source : String
  skipped : Array[String]
  x_min : Double?
  x_max : Double?
  y_min : Double?
  y_max : Double?
  // ---- R2.1 追加(见 docs/R2.1-CONTRACT.md §3;旧构造处补默认值) ----
  chart_kind : String // "scatter" | "plot" | "curve"
  x_param : String
  domain_lo : Double?
  domain_hi : Double?
  domain_unit : String
  domain_text : String
  can_curve : Bool
  curve_reason : String
  curves : Array[CurveData]
  auto_x_min : Double?
  auto_x_max : Double?
  auto_y_min : Double?
  auto_y_max : Double?
  sampled_window_lo : Double?
  sampled_window_hi : Double?
}

///|
/// 表格 LaTeX 导出选项(全部是显示层覆盖,不改 TableData 的计算结果):
///   hidden             需要隐藏输出的列(key 或 name);隐藏列整列不输出
///   titles             key/name -> 自定义表头标题
///   formats            key/name -> 列格式("auto"|"fixed:N"|"sig:N"|"sci")
///   align              key/name -> 对齐("left"|"right"|"center",或 l/r/c)
///   uncertainty_digits 测量量误差有效位数(1..6,默认 2)
///   notation           实数/无误差测量记数法("auto"|"plain"|"sci")
///   title              表格标题(仅作为 LaTeX 注释首行,不影响 tabular)
pub struct TableLatexOptions {
  mut hidden : Array[String]
  mut titles : Map[String, String]
  mut formats : Map[String, String]
  mut align : Map[String, String]
  mut uncertainty_digits : Int32
  notation : String
  title : String
}

///|
/// 默认导出选项:不隐藏、无覆盖、误差 2 位有效数字、auto 记数法。
pub fn r2_latex_options_default() -> TableLatexOptions {
  {
    hidden: [],
    titles: Map([]),
    formats: Map([]),
    align: Map([]),
    uncertainty_digits: 2,
    notation: "auto",
    title: "",
  }
}
