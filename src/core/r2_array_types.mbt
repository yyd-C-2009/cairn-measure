// B 负责:数组、数列、迭代器共享数据。字段/构造器只由 B 修改;
// 其他模块通过 B 提供的函数消费,不要直接构造。

///|
/// 矩形数组。data 为嵌套行:一维时元素是标量,二维时元素是 VArray。
/// shape 始终记录完整形状(空数组首轴 0);row_keys 与首轴位置一一对应。
/// cleared=true 时 data 为空但 shape/proto 保留,用于 clear 后可撤销与类型恢复。
pub struct ArrayData {
  data : Array[Value]
  shape : Array[Int32]
  row_keys : Array[String]
  source : String
  cleared : Bool
  proto : Value?
}

///|
pub struct IterItem {
  value : Value
  key : String
  position : Int32
}

///|
/// 可复用迭代器:持有求值后的快照,每次 each 重新从位置 0 开始。
pub struct IterState {
  name : String
  items : Array[IterItem]
  source : String
}
