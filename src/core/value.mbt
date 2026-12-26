// 共享类型骨架 — 主代理维护。子代理只能按 CONTRACT.md / api.md 扩展,
// 不得改动既有字段与函数签名。

///|
/// 单位原子:精确大小写的单位名(如 "m"、"cm"、"kg")与整数次幂。
pub struct UnitAtom {
  name : String
  power : Int32
}

///|
/// 测量量内部表示:一律以规范单位 (m, kg, s) 存储。
/// unit 是显示单位组合(用户书写或约去后的形式)。
/// sources:源标识 -> 该源在规范单位下的贡献 c_i。
pub struct Measure {
  center_canonical : Double
  sigma_canonical : Double
  unit : Array[UnitAtom]
  sources : Map[String, Double]
}

///|
/// 公式签名:name 为公式名,params 为形参名(按序),outputs 为输出形参名。
pub struct FormulaSig {
  name : String
  params : Array[String]
  outputs : Array[String]
}

///|
pub enum Value {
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
  // ---- R2.1 追加:ref["名"] 的表达式句柄(见 r2_figure_types.mbt) ----
  VRef(RefHandle)
}

///|
/// 表格与通用输出的显示状态。Hidden 只影响显示,不改变原始计算值。
pub enum DisplayState {
  DSValid
  DSMissing
  DSUnselected
  DSHidden
}

///|
/// 作用域内预声明变量的元数据。未赋值时 env 中保存 VVar(info),读取它必须报错。
pub struct VarInfo {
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
pub struct CellInput {
  id : String
  source : String
}

///|
pub struct CellResult {
  id : String
  value : Value
}

///|
/// run_cells 的结果:errors 非空时表示执行失败,状态不得提交。
pub struct RunOutcome {
  results : Array[CellResult]
  errors : Array[Diagnostic]
  labels : Array[LabelInfo] // R2.1:本次 run 登记的标签(manifest + 表达式标签)
}
