// R2.1 共享类型:连续曲线图层、标签/引用、运行选项。
// 主代理维护;各模块只读使用,新增字段按 R2.1-CONTRACT §3 追加并同步全部构造处。

///|
/// 采样点(已换算到图表轴显示单位)。
pub struct CurvePoint {
  x : Double
  y : Double
}

///|
/// 连续曲线的一段(断点/极点/无效点之间不连线)。
pub struct CurveSegment {
  points : Array[CurvePoint]
}

///|
/// 一条连续函数曲线图层(内核采样结果)。
///   state   "ok" | "paused" | "invalid" | "empty"
///   reason  不可绘制/暂停/断线的可读原因(空串=无)
///   breaks  断线原因列表(如 "t≈0 附近疑似极点,已断线")
pub struct CurveData {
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
pub struct CurveSpec {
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
pub struct LabelInfo {
  name : String
  cell_id : String
  kind : String
  layer_id : String
}

///|
/// ref["名"] 的表达式句柄。不复制目标、不重算;resolved=false 表示当前求值点尚无目标。
pub struct RefHandle {
  name : String
  target_cell : String
  target_kind : String
  layer_id : String
  resolved : Bool
}

///|
/// 自适应采样配置:tolerance 为绝对+相对误差目标,max_samples 为每条曲线采样上限。
pub struct SamplingOptions {
  tolerance : Double
  max_samples : Int32
}

///|
/// run_cells_ext 的可选扩展。overlays: 图 cellId → UI 图层;curve_zoom: 图 cellId → 视窗
/// (横轴显示单位,只影响采样窗口/细化,不改变 domain_*);labels: 编辑器绑定清单(计算引用用)。
pub struct RunOptions {
  labels : Array[LabelInfo]
  overlays : Map[String, Array[CurveSpec]]
  curve_zoom : Map[String, (Double, Double)]
  sampling : SamplingOptions
}

///|
/// 默认运行选项:无清单/无图层/无缩放;容差 1e-9,每条曲线最多 4096 采样。
pub fn r2_run_options_default() -> RunOptions {
  {
    labels: [],
    overlays: Map([]),
    curve_zoom: Map([]),
    sampling: { tolerance: 0.000000001, max_samples: 4096 },
  }
}

///|
/// R2.1 默认曲线颜色(按层序循环)。
pub fn r2_curve_palette() -> Array[String] {
  [
    "#1f6feb", "#d97706", "#059669", "#7c3aed", "#db2777", "#0891b2", "#65a30d",
    "#ea580c",
  ]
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
