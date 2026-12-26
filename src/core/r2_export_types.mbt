// R2.1 导出(Agent B):TikZ 片段 / 独立图 / 整篇 LaTeX 报告的解析模型。
//
// 本文件只定义数据结构;JSON 解析在 r2_export.mbt,协议封装在
// r2_export_protocol.mbt。唯一对外入口是
//   r2_handle_export_request(request_json : String) -> String?
// 请求/响应字段见 docs/R2.1-CONTRACT.md §7 与 devlog/R2.1-B.md。
//
// 安全约定:
//   - 这里的字符串全部是“原始用户/JS 文本”,渲染时必须经 rx_escape 转义;
//     唯一原样写入输出的是 table 的 tabular(它由内核 r2_table_latex 生成,
//     本模块只做外层 \begin{tabular}...\end{tabular} 形状校验)。
//   - key 只由 rx_key_word 生成/校验,白名单 ^[A-Za-z0-9_:-]+$;
//     中文标签名永远不进 key。
//   - 颜色/线型/marker 都在渲染前白名单化;不把任意字符串拼进 TikZ 选项。

///|
/// 导出请求的失败项。code 只取 "params"(模型内容不合法)或 "file"(请求形状/版本)。
priv struct R2ExportError {
  code : String
  message : String
  hint : String
}

///|
/// 一个已通过有限性检查的坐标点。
priv struct R2ExportPoint {
  x : Double
  y : Double
}

///|
/// 散点序列。points 只含有限坐标(非有限/缺字段的点在解析时跳过并记 warning)。
/// color 已校验为 "#rrggbb";marker 已白名单映射为 TikZ marker(如 "*"、"square*")。
priv struct R2ExportScatter {
  visible : Bool
  legend : String
  color : String
  marker : String
  points : Array[R2ExportPoint]
}

///|
/// 一条可绘制曲线(解析后只保留 state=="ok"、未 hidden/removed 且至少有一段
/// 合法折线的曲线)。segments 中每段已按非法/非有限点切开,且每段至少 2 点。
priv struct R2ExportCurve {
  legend : String
  color : String
  style : String
  segments : Array[Array[R2ExportPoint]]
}

///|
/// refs 表的一项(契约字段 + 可选 labelId/cellId 供 key 生成)。
/// kind ∈ table|chart|layer|row|formula|result(其他值按普通 hyperref 引用处理)。
priv struct R2ExportRef {
  kind : String
  key : String
  text : String
  layer_name : String
  label_id : String
  cell_id : String
}

///|
/// figure export model 的解析结果。
priv struct R2ExportFigure {
  cell_id : String
  label_id : String
  label_name : String
  title : String
  caption : String
  x_label : String
  y_label : String
  x_unit : String
  y_unit : String
  x_min : Double
  x_max : Double
  y_min : Double
  y_max : Double
  scatter : R2ExportScatter
  curves : Array[R2ExportCurve]
  refs : Map[String, R2ExportRef]
  warnings : Array[String]
  explicit_key : String
}

///|
/// report 中 table block 的解析结果。tabular 原样保留(不转义、不改写)。
priv struct R2ExportTable {
  caption : String
  label_id : String
  label_name : String
  cell_id : String
  tabular : String
  refs : Map[String, R2ExportRef]
  warnings : Array[String]
  explicit_key : String
}

///|
/// report block:kind = "heading" | "paragraph" | "figure" | "table"。
/// level 仅 heading 使用(1..3);text 仅 heading/paragraph 使用。
priv struct R2ExportBlock {
  kind : String
  level : Int
  text : String
  figure : R2ExportFigure?
  table : R2ExportTable?
}

///|
/// report model 的解析结果。
priv struct R2ExportReport {
  title : String
  toc : Bool
  blocks : Array[R2ExportBlock]
  refs : Map[String, R2ExportRef]
  warnings : Array[String]
}

///|
/// 失效/无法解析的引用。JSON: {name, where, reason[, key][, included]}。
///   - at(JSON "where"): "caption"(figure_tikz)、"title"、"heading[i]"、"paragraph[i]"、
///            "figure[i].caption"、"table[i].caption"。
///   - key: 已解析到 key 时给出。
///   - included=false: key 已知但该 key 不在本文档生成的 \label 集合内
///     (仍输出 \ref/\hyperref 让 LaTeX 自己报未定义,绝不编造编号)。
///   - reason: 可读原因(英文/中文混排,稳定用于测试)。
priv struct R2ExportUnresolved {
  name : String
  at : String
  key : String
  included : Bool?
  reason : String
}

///|
/// 一个已分配 key 的 \label 目标(figure/table block)。
/// requested_key 是去重前请求的 key;key 是去重后的最终 key。
priv struct RxLabel {
  kind : String
  label_name : String
  label_id : String
  cell_id : String
  requested_key : String
  key : String
}

///|
/// 文本渲染上下文(一次导出内共享;unresolved 数组被原地追加)。
/// emitted 是本文档实际生成 \label 的 key 集合;anchors 是 report 中为
/// row/formula/result refs 生成的 hyperref 锚点(name → key,单图文档为空)。
priv struct RxRenderCtx {
  labels : Array[RxLabel]
  emitted : Map[String, Bool]
  anchors : Map[String, String]
  is_report : Bool
  unresolved : Array[R2ExportUnresolved]
}

///|
/// figure_tikz 三个输出字段 + 诊断。
priv struct RxFigureOutput {
  tikz : String
  snippet : String
  standalone : String
  warnings : Array[String]
  unresolved : Array[R2ExportUnresolved]
}

///|
/// report_latex 输出 + 诊断。
priv struct RxReportOutput {
  tex : String
  warnings : Array[String]
  unresolved : Array[R2ExportUnresolved]
}
