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

// ---- 以下为 B 的辅助构造/读取函数(包内可见;D 表格/scatter 与 C 求解
// 通过这些入口消费 ArrayData/IterState,不要直接拼装字段) ----

///|
/// 首轴位置行键 "1".."n"(构造时按位置;筛选/索引/迭代保留原键,
/// 重复域值以 position 区分,key 恒为构造时的原始位置字符串)。
fn r2_pos_keys(n : Int32) -> Array[String] {
  let out : Array[String] = []
  let mut i : Int32 = 1
  while i <= n {
    out.push(i.to_string())
    i += 1
  }
  out
}

///|
fn r2_shape_copy(shape : Array[Int32]) -> Array[Int32] {
  let out : Array[Int32] = []
  for d in shape {
    out.push(d)
  }
  out
}

///|
fn r2_shape_eq(a : Array[Int32], b : Array[Int32]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i in 0..<a.length() {
    if a[i] != b[i] {
      return false
    }
  }
  true
}

///|
/// 形状显示文本:一维 "3",二维 "2×3"。
fn r2_shape_text(shape : Array[Int32]) -> String {
  let parts : Array[String] = []
  for d in shape {
    parts.push(d.to_string())
  }
  if parts.length() == 0 {
    "0"
  } else {
    parts.join("×")
  }
}

///|
/// 标准构造:行键 = 位置字符串,未清空,无原型。
fn r2_arraydata_make(
  data : Array[Value],
  shape : Array[Int32],
  source : String,
) -> ArrayData {
  let n : Int32 = if shape.length() > 0 { shape[0] } else { 0 }
  {
    data,
    shape,
    row_keys: r2_pos_keys(n),
    source,
    cleared: false,
    proto: None,
  }
}

///|
/// 首轴长度:VArray 取 shape[0];VSeq(旧序列)/VIter 快照取元素数;
/// 其他值返回 None。
fn r2_array_len(v : Value) -> Int32? {
  match v {
    VArray(a) =>
      if a.shape.length() > 0 {
        Some(a.shape[0])
      } else {
        Some(0)
      }
    VSeq(items) => Some(items.length())
    VIter(it) => Some(it.items.length())
    _ => None
  }
}

///|
/// 形状序列(VSeq/VIter 视作一维快照)。
fn r2_array_shape(v : Value) -> Array[Int32]? {
  match v {
    VArray(a) => Some(r2_shape_copy(a.shape))
    VSeq(items) => Some([items.length()])
    VIter(it) => Some([it.items.length()])
    _ => None
  }
}

///|
/// data/shape/row_keys 一致性校验(表格/scatter 消费前的防御)。
fn r2_array_is_rect(a : ArrayData) -> Bool {
  if a.shape.length() == 0 {
    return false
  }
  if a.data.length() != a.shape[0] || a.row_keys.length() != a.shape[0] {
    return false
  }
  if a.shape.length() == 1 {
    for it in a.data {
      if it is VArray(_) {
        return false
      }
    }
    return true
  }
  let mut tail : Array[Int32]? = None
  for it in a.data {
    guard it is VArray(row) else { return false }
    match tail {
      None => tail = Some(row.shape)
      Some(t) => if !r2_shape_eq(t, row.shape) { return false }
    }
  }
  true
}

///|
/// 迭代器快照项(供表格/scatter 复用;非迭代器返回 None)。
fn r2_iter_items(v : Value) -> Array[IterItem]? {
  match r2_iter_state(v) {
    Some(it) => Some(it.items)
    None => None
  }
}

///|
/// clear 的撤销依据:cleared 数组的原型;未清空或非数组返回 None。
fn r2_array_restore(v : Value) -> Value? {
  match v {
    VArray(a) => if a.cleared { a.proto } else { None }
    _ => None
  }
}

///|
/// 数组叶子元素总数(按 shape;超过上限提前返回防溢出)。
fn r2_leaf_count(shape : Array[Int32]) -> Int64 {
  let mut n : Int64 = 1L
  for d in shape {
    if d == 0 {
      return 0L
    }
    n = n * d.to_int64()
    if n > 1000000L {
      return n
    }
  }
  n
}
