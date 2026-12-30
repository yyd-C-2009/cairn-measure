// 共享类型骨架 — 主代理维护。子代理只能按 CONTRACT.md / api.md 扩展,
// 不得改动既有字段与函数签名。

///|
/// 公式签名:name 为公式名,params 为形参名(按序),outputs 为输出形参名。
pub(all) struct FormulaSig {
  name : String
  params : Array[String]
  outputs : Array[String]
}

///|
/// R4.1 函数对象稳定身份:generation 区分文档求值代次,slot 为本次求值的槽号;
/// name/params 仅用于公开签名展示,不暴露 AST/环境/指针。generation=0 表示内置纯函数。
pub(all) struct CallableId {
  generation : Int32
  slot : Int32
  name : String
  params : Array[String]
}

///|
pub(all) enum Value {
  VInt(Int64)
  VReal(Double)
  VMeasure(Measure)
  VSeq(Array[Value])
  VFormula(FormulaSig)
  // ---- 第二轮共享扩展(lead 定义;各负责人只能通过本文件公共构造器创建) ----
  VBool(Bool)
  VMissing
  VArray(ArrayData)
  VIter(IterState)
  VTable(TableData)
  VChart(ChartData)
  VSolution(SolutionData)
  VVar(VarInfo)
  // ---- R2.1 追加:ref["名"] 的表达式句柄(见 types.mbt) ----
  VRef(RefHandle)
  // ---- R4.0 数据对象:Dict 与 String 基础值 ----
  VDict(DictData)
  VString(String)
  // ---- R4.1 函数对象 ----
  VCallable(CallableId)
}

///|
/// R4.0 Dict 键值容器:entries 按构造顺序保存唯一的字符串键。
/// 值保留完整 Value(含测量量单位与来源);结构不可变,不含宿主引用或循环。
pub(all) struct DictData {
  entries : Array[(String, Value)]
}

///|
/// 表格与通用输出的显示状态。Hidden 只影响显示,不改变原始计算值。
pub(all) enum DisplayState {
  DSValid
  DSMissing
  DSUnselected
  DSHidden
}

///|
/// 作用域内预声明变量的元数据。未赋值时 env 中保存 VVar(info),读取它必须报错。
pub(all) struct VarInfo {
  name : String
  unit : Array[UnitAtom]
  unit_text : String
  dim_key : String
}

///|
/// 协议/页面共用的状态名(稳定字符串,前端镜像)。
pub fn display_state_key(s : DisplayState) -> String {
  match s {
    DSValid => "valid"
    DSMissing => "missing"
    DSUnselected => "unselected"
    DSHidden => "hidden"
  }
}

///|
pub(all) struct CellInput {
  id : String
  source : String
}

///|
pub(all) struct CellResult {
  id : String
  value : Value
}

///|
/// run_cells 的结果:errors 非空时表示执行失败,状态不得提交。
pub(all) struct RunOutcome {
  results : Array[CellResult]
  errors : Array[Diagnostic]
  labels : Array[LabelInfo] // R2.1:本次 run 登记的标签(manifest + 表达式标签)
  warnings : Array[Diagnostic] // R4.1:不确定度边界等非致命警告(聚合并计数)
}

// ======================= 诊断 =======================

// 统一诊断结构 — 主代理维护骨架,A 负责生成与定位。

///|
/// 统一诊断。col 按 Unicode 码点从 1 计,区间左闭右开。
/// code 取值(全集,共 8 个):
///   "syntax" | "undefined" | "params" | "dimension" | "domain" | "limit" | "solve" | "file"
pub(all) struct Diagnostic {
  code : String
  cell : String
  line : Int32
  col_start : Int32
  col_end : Int32
  message : String
  hint : String
}

///|
pub fn valid_diag_code(code : String) -> Bool {
  code
  is ("syntax"
  | "undefined"
  | "params"
  | "dimension"
  | "domain"
  | "limit"
  | "solve"
  | "file")
}

// ======================= 数组 / 迭代器 =======================

// B 负责:数组、数列、迭代器共享数据。字段/构造器只由 B 修改;
// 其他模块通过 B 提供的函数消费,不要直接构造。

///|
/// 矩形数组。data 为嵌套行:一维时元素是标量,二维时元素是 VArray。
/// shape 始终记录完整形状(空数组首轴 0);row_keys 与首轴位置一一对应。
/// cleared=true 时 data 为空但 shape/proto 保留,用于 clear 后可撤销与类型恢复。
pub(all) struct ArrayData {
  data : Array[Value]
  shape : Array[Int32]
  row_keys : Array[String]
  source : String
  cleared : Bool
  proto : Value?
}

///|
pub(all) struct IterItem {
  value : Value
  key : String
  position : Int32
}

///|
/// 可复用迭代器:持有求值后的快照,每次 each 重新从位置 0 开始。
pub(all) struct IterState {
  name : String
  items : Array[IterItem]
  source : String
}


// ======================= 表格 / 散点图 =======================

// D 负责:表格 AST/结果与散点图结果的共享数据。字段/构造器只由 D 修改。
// 追加字段原则:保留 lead 冻结的原有字段名/顺序/语义,只在末尾追加并同步本模块
// 全部构造处与 serialize.mbt 的 JSON 输出。

///|
/// 表格源文中的一列定义(先表达式,后可选约束),行号/列号指向源文。
///   key       稳定列键(缺省时由 r2_eval_table 回退为 "c1","c2",...)
///   source    表达式源文(不含约束)
///   constraint 可选约束表达式源文(不含前导逗号)
///   line      该列在 cell 源文中的 1 起行号
///   col_start 表达式在源文该行的 1 起 Unicode 码点列号
pub(all) struct TableColumnNode {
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
pub(all) struct TableNode {
  domain_text : String
  domain_line : Int32
  columns : Array[TableColumnNode]
  raw : String
}

///|
/// 一个表格单元的求值结果。state 只取 DSValid / DSMissing / DSUnselected;
/// hidden 是列级显示设置,由 TableColumn.hidden 表达,不写入单元格本身。
/// value 在 DSUnselected 时仍保留原值;DSMissing 时为 None。
pub(all) struct TableCell {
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
pub(all) struct TableColumn {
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
pub(all) struct TableData {
  domain_name : String
  columns : Array[TableColumn]
  row_keys : Array[String]
  source : String
  title : String
}

///|
/// 散点图的一个点。key 为行键(公式模式=选集行键,手动模式="p1","p2",...);
/// x/y 保留原始 Value(可能带单位/误差);source 为来源描述(手动模式="manual")。
pub(all) struct ChartPoint {
  key : String
  x : Value
  y : Value
  source : String
}

///|
/// R2.2 OLS 拟合结果元数据(与 ChartData.fit 一同序列化)。
/// coefficients 为 [c0, c1, ...](y = c0 + c1*x + c2*x^2),单位为轴显示单位。
pub(all) struct FitInfo {
  degree : Int32
  coefficients : Array[Double]
  coefficient_units : Array[String]
  effective_points : Int32
  skipped_points : Int32
  residual_sum_squares : Double
  interval_lo : Double
  interval_hi : Double
  x_unit : String
  y_unit : String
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
pub(all) struct ChartData {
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
  fit : FitInfo? // R2.2:OLS 拟合元数据(非拟合图为 None)
  fitnl : FitNlInfo? // R3.0:非线性加权拟合 / 双轴 ODR 元数据
  spectrum : SpectrumFitInfo? // R3.3:光谱背景/多峰拟合元数据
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
pub(all) struct TableLatexOptions {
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

// ======================= 曲线 / 标签 / 引用 / 运行选项 =======================

// R2.1 共享类型:连续曲线图层、标签/引用、运行选项。
// 主代理维护;各模块只读使用,新增字段按 R2.1-CONTRACT §3 追加并同步全部构造处。

///|
/// 采样点(已换算到图表轴显示单位)。
pub(all) struct CurvePoint {
  x : Double
  y : Double
}

///|
/// 连续曲线的一段(断点/极点/无效点之间不连线)。
pub(all) struct CurveSegment {
  points : Array[CurvePoint]
}

///|
/// 一条连续函数曲线图层(内核采样结果)。
///   state   "ok" | "paused" | "invalid" | "empty"
///   reason  不可绘制/暂停/断线的可读原因(空串=无)
///   breaks  断线原因列表(如 "t≈0 附近疑似极点,已断线")
pub(all) struct CurveData {
  id : String
  name : String
  expr : String
  color : String
  style : String
  hidden : Bool
  state : String
  reason : String
  param : String
  domain_lo : Double?
  domain_hi : Double?
  domain_unit : String
  unit : String
  segments : Array[CurveSegment]
  sample_count : Int32
  breaks : Array[String]
  legend : String
}

///|
/// 前端 UI 图层(图形面板“添加函数”/curve_zoom 覆盖)。由 protocol 解析 run.overlays。
pub(all) struct CurveSpec {
  id : String
  name : String
  expr : String
  color : String
  style : String
  hidden : Bool
}

///|
/// 标签登记:name 唯一;target 为 cell_id + kind(row|formula|result|table|chart|layer)
/// + layer_id(仅 layer 非空)。表达式标签与编辑器标签同表;origin 在协议层区分。
pub(all) struct LabelInfo {
  name : String
  cell_id : String
  kind : String
  layer_id : String
}

///|
/// ref["名"] 的表达式句柄。不复制目标、不重算;resolved=false 表示当前求值点尚无目标。
pub(all) struct RefHandle {
  name : String
  target_cell : String
  target_kind : String
  layer_id : String
  resolved : Bool
}

///|
/// 自适应采样配置:tolerance 为绝对+相对误差目标,max_samples 为每条曲线采样上限。
pub(all) struct SamplingOptions {
  tolerance : Double
  max_samples : Int32
}

///|
/// R3.1 数据集列映射:source 对应原始表头(或 "#序号");name 输出列名(也作表达式列标识);
/// unit 显示单位串;error_of 表示该列是另一输出列的 1σ 误差列;ignore 跳过该列。
pub(all) struct DatasetColumnSpec {
  source : String
  name : String
  unit : String
  error_of : String
  ignore : Bool
}

///|
/// R3.1 请求内提供的数据集(原始 CSV/TSV 文本 + 列映射)。由 app 随 run 请求发送,
/// 文档保存到 settings.datasets 以保证重载一致;批处理/模板换数据只需替换 text。
pub(all) struct DatasetSpec {
  name : String
  format : String // "csv" | "tsv" | "auto"
  text : String
  delimiter : String // "" 自动;"," / "\t" / ";"
  has_header : Bool
  missing : Array[String]
  columns : Array[DatasetColumnSpec]
}

///|
/// run_cells_ext 的可选扩展。overlays: 图 cellId → UI 图层;curve_zoom: 图 cellId → 视窗
/// (横轴显示单位,只影响采样窗口/细化,不改变 domain_*);labels: 编辑器绑定清单(计算引用用)。
pub(all) struct RunOptions {
  labels : Array[LabelInfo]
  overlays : Map[String, Array[CurveSpec]]
  curve_zoom : Map[String, (Double, Double)]
  sampling : SamplingOptions
  datasets : Array[DatasetSpec]
}

///|
/// 默认运行选项:无清单/无图层/无缩放;容差 1e-9,每条曲线最多 4096 采样。
pub fn r2_run_options_default() -> RunOptions {
  {
    labels: [],
    overlays: Map([]),
    curve_zoom: Map([]),
    sampling: { tolerance: 0.000000001, max_samples: 4096 },
    datasets: [],
  }
}

///|
/// R2.1 默认曲线颜色(按层序循环)。
pub fn r2_curve_palette() -> Array[String] {
  @text.curve_palette()
}

///|
/// 每条曲线默认采样上限(供调用方构造 SamplingOptions)。
pub fn r2_sampling_max_samples() -> Int32 {
  4096
}

///|
/// 默认采样容差。
pub fn r2_sampling_tolerance() -> Double {
  0.000000001
}

// ======================= 方程组 / nsolve 解 =======================

// C 负责:线性方程组/nsolve 的结构化解。

///|
pub(all) struct SolutionVar {
  name : String
  value : Value
  state : String // "unique" | "free" | "approximate"
}

///|
pub(all) struct SolutionData {
  kind : String // "unique" | "underdetermined" | "inconsistent" | "ill-posed" | "nsolve"
  vars : Array[SolutionVar]
  free_vars : Array[String]
  residual : Double?
  iterations : Int32
  message : String
}

///|
/// R3.0 非线性加权拟合的单个参数(可带组/共享/固定/上下界)。
/// value、lower、upper、se 均以规范单位存储;unit 为显示单位串。
pub(all) struct FitParamInfo {
  name : String
  base : String
  group : Int32
  shared : Bool
  fixed : Bool
  value : Double
  unit : String
  unit_atoms : Array[UnitAtom]
  lower : Double?
  upper : Double?
  at_bound : String
  se : Double?
}

///|
/// R3.0 非线性加权最小二乘 / 双轴 ODR 结果元数据(与 ChartData.fitnl 一同序列化)。
/// 数组使用规范单位;residual_x/residual_y 为残差子图坐标(轴显示单位)。
pub(all) struct FitNlInfo {
  model_name : String
  model_formula : String
  x_param : String
  error_model : String // "y" | "xy"
  weight_mode : String // "absolute" | "relative" | "equal"
  effective_points : Int32
  skipped_points : Int32
  skipped : Array[String]
  group_count : Int32
  params : Array[FitParamInfo]
  predicted : Array[Double]
  residuals : Array[Double]
  weighted_residuals : Array[Double]
  x_values : Array[Double]
  y_values : Array[Double]
  x_corrected : Array[Double]?
  residual_x : Array[Double]
  residual_y : Array[Double]
  x_atoms : Array[UnitAtom]
  y_atoms : Array[UnitAtom]
  dof : Int32
  chi_square : Double
  reduced_chi_square : Double?
  rss : Double
  covariance : Array[Array[Double]]?
  covariance_note : String
  rank : Int32
  status : String
  message : String
  iterations : Int32
  interval_lo : Double
  interval_hi : Double
  x_unit : String
  y_unit : String
}

///|
/// R3.3 光谱多峰拟合中的单个峰(数值按图表轴显示单位；面积=y·x 显示单位)。
pub(all) struct SpectrumPeakInfo {
  index : Int32
  center : Double
  height : Double
  sigma : Double?
  gamma : Double?
  fwhm : Double
  area : Double
  center_se : Double?
  height_se : Double?
  sigma_se : Double?
  gamma_se : Double?
}

///|
/// R3.3 光谱拟合/背景结果元数据(与 ChartData.spectrum 一同序列化)。
/// 除 x_atoms/y_atoms 外，数值均以图表轴显示单位保存；area_unit 为面积显示单位。
pub(all) struct SpectrumFitInfo {
  model : String // "gaussian" | "lorentzian" | "voigt"
  baseline : String // "none" | "linear" | "asls" | "snip"
  weight_mode : String // "equal" | "absolute"
  effective_points : Int32
  skipped_points : Int32
  skipped : Array[String]
  dof : Int32
  chi_square : Double
  reduced_chi_square : Double?
  rss : Double
  status : String
  message : String
  iterations : Int32
  rank : Int32
  covariance : Array[Array[Double]]?
  covariance_note : String
  baseline_b0 : Double?
  baseline_b1 : Double?
  baseline_b0_se : Double?
  baseline_b1_se : Double?
  baseline_values : Array[Double]
  peaks : Array[SpectrumPeakInfo]
  predicted : Array[Double]
  residuals : Array[Double]
  x_values : Array[Double]
  y_values : Array[Double]
  residual_x : Array[Double]
  residual_y : Array[Double]
  x_atoms : Array[UnitAtom]
  y_atoms : Array[UnitAtom]
  x_unit : String
  y_unit : String
  area_unit : String
  interval_lo : Double
  interval_hi : Double
  function_evals : Int32
  optimizer_converged : Bool
}
