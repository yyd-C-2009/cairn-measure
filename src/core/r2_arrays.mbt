// B 负责:数组/迭代器实现与解释器钩子。A 的 eval_expr/eval_call 只调用这些入口;
// B 不需要修改 interp.mbt。测试放 tests_r2_arrays.mbt。
//
// 行键/位置约定(与 docs/R2-CONTRACT.md、D 的表格对齐):
//  - 字面量与范围: row_keys = "1".."n"(按原位置), position = 1..n。
//  - 筛选/区间切片/索引子数组: 保留原 row_keys(不重建), position 按新首轴重排。
//  - 拼接(+): 重新生成连续 "1".."n+m"; source = "concat"。
//  - clear: data=[], row_keys=[], shape[0]=0, 保留尾形/proto, cleared=true, source 保留。
//  - 两参 each: 结果 VArray 保留 item.key 作 row_keys(范围/字面量即 "1".."n")。
//  - 数组字面量保留各元素自身单位与混合类型;量纲/类型兼容在拼接与逐项运算中检查。
//  - 数组字面量内所有 VMeasure 元素统一到首个测量元素的显示单位(sigma/源保留;
//    不兼容量纲报 dimension;VMissing 不参与尺度选择);嵌套数组的每一行分别统一。
//  - 未显式清理的数组 cleared=false;cleared=true 只在 .clear 的结果上出现。

// ======================= 小工具 =======================

///|
/// 连续行键 "1".."n"(按原位置)。
fn r2_arr_keys(n : Int) -> Array[String] {
  let ks : Array[String] = []
  let mut i = 0
  while i < n {
    ks.push((i + 1).to_string())
    i += 1
  }
  ks
}

///|
fn r2_mk_array(
  data : Array[Value],
  shape : Array[Int32],
  row_keys : Array[String],
  source : String,
  cleared : Bool,
  proto : Value?,
) -> Value {
  VArray({
    data: data,
    shape: shape,
    row_keys: row_keys,
    source: source,
    cleared: cleared,
    proto: proto,
  })
}

///|
fn r2_mk_iter(name : String, items : Array[IterItem], source : String) -> Value {
  VIter({ name: name, items: items, source: source })
}

///|
fn r2_tail_from(shape : Array[Int32], start : Int) -> Array[Int32] {
  let out : Array[Int32] = []
  let mut i = start
  while i < shape.length() {
    out.push(shape[i])
    i += 1
  }
  out
}

///|
fn r2_shape_eq(a : Array[Int32], b : Array[Int32]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  let mut i = 0
  while i < a.length() {
    if a[i] != b[i] {
      return false
    }
    i += 1
  }
  true
}

///|
fn r2_shape_text(shape : Array[Int32]) -> String {
  if shape.length() == 0 {
    return "[]"
  }
  let parts : Array[String] = []
  for s in shape {
    parts.push(s.to_string())
  }
  "[" + parts.join(", ") + "]"
}

///|
/// 取第 i 个位置(0 起)的稳定行键:优先原 row_keys,缺失/空串时用位置 "i+1" 兜底。
fn r2_row_key(a : ArrayData, i : Int) -> String {
  if i >= 0 && i < a.row_keys.length() && a.row_keys[i] != "" {
    a.row_keys[i]
  } else {
    (i + 1).to_string()
  }
}

///|
/// proto:取首个非缺测元素;全缺测时退回首元素;空数组为 None。
/// (clear 恢复类型/单位/尾形时比首个缺测元素更有用。)
fn r2_first_non_missing(items : Array[Value]) -> Value? {
  for v in items {
    match v {
      VMissing => ()
      _ => return Some(v)
    }
  }
  if items.length() > 0 {
    Some(items[0])
  } else {
    None
  }
}

///|
/// 首轴长度(shape[0];空/clear 为 0)。
fn r2_array_len(a : ArrayData) -> Int32 {
  if a.shape.length() > 0 {
    a.shape[0]
  } else {
    a.data.length()
  }
}

///|
/// 供 D / 其他模块查询形状:仅 VArray 返回 Some(shape 的副本)。
fn r2_array_shape(v : Value) -> Array[Int32]? {
  match v {
    VArray(a) => Some(a.shape.copy())
    _ => None
  }
}

///|
/// 数组按行列结构是否自洽(形状、数据、行键一致,尾部逐行匹配)。
fn r2_shape_is(a : ArrayData, want : Array[Int32]) -> Bool {
  if !r2_shape_eq(a.shape, want) {
    return false
  }
  if a.shape.length() == 0 {
    return false
  }
  if a.shape[0] != a.data.length() {
    return false
  }
  if a.shape.length() == 1 {
    for v in a.data {
      match v {
        VArray(_) => return false
        _ => ()
      }
    }
    return true
  }
  let tail = r2_tail_from(want, 1)
  for v in a.data {
    match v {
      VArray(row) =>
        if !r2_shape_is(row, tail) {
          return false
        }
      _ => return false
    }
  }
  true
}

///|
fn r2_array_is_rect(a : ArrayData) -> Bool {
  if a.shape.length() == 0 {
    return false
  }
  if a.shape[0] != a.data.length() {
    return false
  }
  if a.row_keys.length() != a.data.length() {
    return false
  }
  r2_shape_is(a, a.shape.copy())
}

///|
/// 把任意受支持的集合值展开成稳定 IterItem 列表;范围/表达式集合不在其中
/// (需 ctx/scope,由 r2_eval_iter 处理)。VIter 已是快照,返回副本。
fn r2_array_iter_items(a : ArrayData) -> Array[IterItem] {
  let out : Array[IterItem] = []
  for i in 0..<a.data.length() {
    out.push({
      value: a.data[i],
      key: r2_row_key(a, i),
      position: i + 1,
    })
  }
  out
}

///|
fn r2_seq_iter_items(items : Array[Value]) -> Array[IterItem] {
  let out : Array[IterItem] = []
  for i in 0..<items.length() {
    out.push({
      value: items[i],
      key: (i + 1).to_string(),
      position: i + 1,
    })
  }
  out
}

///|
/// 表格作为迭代集合:行键取 row_keys,当前元素值取首列(定义域列)的原始值;
/// 首列缺失单元格显式成为 VMissing(由筛选/表格对齐决定如何处理)。
fn r2_table_iter_items(t : TableData) -> Array[IterItem] {
  let out : Array[IterItem] = []
  let n = if t.row_keys.length() > 0 {
    t.row_keys.length()
  } else if t.columns.length() > 0 {
    t.columns[0].cells.length()
  } else {
    0
  }
  for i in 0..<n {
    let key = if i < t.row_keys.length() && t.row_keys[i] != "" {
      t.row_keys[i]
    } else {
      (i + 1).to_string()
    }
    let value : Value = if t.columns.length() > 0 {
      let cells = t.columns[0].cells
      if i < cells.length() {
        match cells[i].value {
          Some(v) => v
          None => VMissing
        }
      } else {
        VMissing
      }
    } else {
      VInt((i + 1).to_int64())
    }
    out.push({ value: value, key: key, position: i + 1 })
  }
  out
}

///|
fn r2_iter_items(v : Value) -> Array[IterItem]? {
  match v {
    VIter(it) => Some(it.items.copy())
    VArray(a) => Some(r2_array_iter_items(a))
    VSeq(items) => Some(r2_seq_iter_items(items))
    VTable(t) => Some(r2_table_iter_items(t))
    _ => None
  }
}

///|
fn r2_array_data(v : Value) -> ArrayData? {
  match v {
    VArray(a) => Some(a)
    _ => None
  }
}

///|
fn r2_iter_state(v : Value) -> IterState? {
  match v {
    VIter(it) => Some(it)
    _ => None
  }
}

///|
fn r2_vseq_to_array(items : Array[Value]) -> ArrayData {
  let copy : Array[Value] = []
  for v in items {
    copy.push(v)
  }
  {
    data: copy,
    shape: [items.length()],
    row_keys: r2_arr_keys(items.length()),
    source: "seq",
    cleared: false,
    proto: r2_first_non_missing(items),
  }
}

// ======================= 字面量数组 =======================

///|
/// 一维数列的测量单位统一:首个 VMeasure 的显示单位作目标,其余 VMeasure 用
/// m_convert 换算(规范值/不确定度/源贡献不变);缺测与标量不参与尺度选择。
/// 不兼容量纲在对应元素 span 上给 dimension 诊断。
fn r2_unify_measure_values(
  ctx : Ctx,
  vals : Array[Value],
  items : Array[Expr],
  span : Span,
) -> Result[Array[Value], Diagnostic] {
  let mut target : Array[UnitAtom]? = None
  for v in vals {
    match v {
      VMeasure(m) => {
        target = Some(m.unit)
        break
      }
      _ => ()
    }
  }
  match target {
    None => Ok(vals)
    Some(unit) => {
      let out : Array[Value] = []
      for i in 0..<vals.length() {
        match vals[i] {
          VMeasure(m) =>
            match m_convert(m, unit) {
              Ok(m2) => out.push(VMeasure(m2))
              Err(s) => {
                let at = if i < items.length() {
                  span_of(items[i])
                } else {
                  span
                }
                return Err(
                  ctx_diag(
                    ctx,
                    "dimension",
                    at,
                    "数组元素量纲不一致: \{s}",
                    "同一数组(或同一行)的测量量必须量纲兼容;请先显式换算单位,或拆成不同数组",
                  ),
                )
              }
            }
          other => out.push(other)
        }
      }
      Ok(out)
    }
  }
}

///|
/// 已构造行数组的逐行/逐元素单位统一:
///  - 一维:所有 VMeasure 统一到首个测量(数据优先;空时 proto)的显示单位,proto 同步换算;
///  - 二维及以上:对其每一行分别递归(不跨行统一),与"嵌套每行分别统一"一致。
/// 返回新 ArrayData,不修改输入。
fn r2_unify_row(
  ctx : Ctx,
  row : ArrayData,
  span : Span,
) -> Result[ArrayData, Diagnostic] {
  if row.shape.length() <= 1 {
    let mut target : Array[UnitAtom]? = None
    for v in row.data {
      match v {
        VMeasure(m) => {
          target = Some(m.unit)
          break
        }
        _ => ()
      }
    }
    match target {
      Some(_) => ()
      None =>
        match row.proto {
          Some(VMeasure(m)) => target = Some(m.unit)
          _ => ()
        }
    }
    match target {
      None => Ok(row)
      Some(unit) => {
        let nd : Array[Value] = []
        for v in row.data {
          match v {
            VMeasure(m) =>
              match m_convert(m, unit) {
                Ok(m2) => nd.push(VMeasure(m2))
                Err(s) =>
                  return Err(
                    ctx_diag(
                      ctx,
                      "dimension",
                      span,
                      "数组元素量纲不一致: \{s}",
                      "同一行内的测量量必须量纲兼容;请先显式换算单位,或拆成不同数组",
                    ),
                  )
              }
            other => nd.push(other)
          }
        }
        let np : Value? = match row.proto {
          Some(VMeasure(m)) =>
            match m_convert(m, unit) {
              Ok(m2) => Some(VMeasure(m2))
              Err(s) =>
                return Err(
                  ctx_diag(
                    ctx,
                    "dimension",
                    span,
                    "数组元素量纲不一致: \{s}",
                    "同一行内的测量量必须量纲兼容;请先显式换算单位",
                  ),
                )
            }
          other => other
        }
        Ok({
          data: nd,
          shape: row.shape.copy(),
          row_keys: row.row_keys.copy(),
          source: row.source,
          cleared: row.cleared,
          proto: np,
        })
      }
    }
  } else {
    let nd : Array[Value] = []
    for e in row.data {
      match e {
        VArray(sub) =>
          match r2_unify_row(ctx, sub, span) {
            Ok(s) => nd.push(VArray(s))
            Err(d) => return Err(d)
          }
        other => nd.push(other)
      }
    }
    let np : Value? = match row.proto {
      Some(VArray(p)) =>
        match r2_unify_row(ctx, p, span) {
          Ok(s) => Some(VArray(s))
          Err(d) => return Err(d)
        }
      other => other
    }
    Ok({
      data: nd,
      shape: row.shape.copy(),
      row_keys: row.row_keys.copy(),
      source: row.source,
      cleared: row.cleared,
      proto: np,
    })
  }
}

///|
/// 求值花括号数组。递归求值各项并检查矩形:
///  - 全部标量/测量/缺测(或无项) → 一维 VArray;
///  - 全部为 VArray 行 → 逐行 shape 必须一致(不齐时定位到该子 EArray span);
///  - 标量与行混排 → params 诊断。
/// 单位:同一数列内所有 VMeasure 统一到首个测量元素的显示单位;嵌套数组每行分别统一。
fn r2_eval_array(
  ctx : Ctx,
  items : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let _ = span
  let vals : Array[Value] = []
  for it in items {
    match eval_expr(ctx, it, scope) {
      Err(d) => return Err(d)
      Ok(v) => vals.push(v)
    }
  }
  let n = vals.length()
  if n == 0 {
    return Ok(
      r2_mk_array([], [0], [], "literal", false, None),
    )
  }
  let first_is_row = vals[0] is VArray(_)
  let mut mixed = -1
  let mut i = 1
  while i < n {
    if (vals[i] is VArray(_)) != first_is_row {
      mixed = i
      break
    }
    i += 1
  }
  if mixed >= 0 {
    let what = if vals[mixed] is VArray(_) {
      "是数组行"
    } else {
      "不是数组行"
    }
    return Err(
      ctx_diag(
        ctx,
        "params",
        span_of(items[mixed]),
        "数组第 \{mixed + 1} 项\{what},不能与第 1 项混排",
        "嵌套数组的每一行都必须是花括号行,不能把标量与行混在同一个数组里",
      ),
    )
  }
  if first_is_row {
    let first : ArrayData = match vals[0] {
      VArray(a) => a
      _ => return Err(ctx_diag(ctx, "params", span, "数组行求值失败", ""))
    }
    let expected_shape = first.shape
    let expected_len = first.data.length()
    let mut j = 1
    while j < n {
      match vals[j] {
        VArray(row) => {
          let actual_len = row.data.length()
          if actual_len != expected_len {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(items[j]),
                "数组第 \{j + 1} 行长度不齐:预期 \{expected_len} 个元素,实际 \{actual_len} 个",
                "每一行必须与第 1 行等长;缺失请用 _ 占位",
              ),
            )
          }
          if !r2_shape_eq(row.shape, expected_shape) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(items[j]),
                "数组第 \{j + 1} 行形状不齐:预期 \{r2_shape_text(expected_shape)},实际 \{r2_shape_text(row.shape)}",
                "多维数组要求每一行形状一致;缺失请用 _ 占位",
              ),
            )
          }
        }
        _ => ()
      }
      j += 1
    }
    let shape : Array[Int32] = [n]
    for s in expected_shape {
      shape.push(s)
    }
    // 嵌套每行分别统一(子 EArray 行在自身求值时已统一;对非字面量行如表格列/切片再兜底)。
    let norm_vals : Array[Value] = []
    for i in 0..<n {
      match vals[i] {
        VArray(row) =>
          match r2_unify_row(ctx, row, span_of(items[i])) {
            Ok(row2) => norm_vals.push(VArray(row2))
            Err(d) => return Err(d)
          }
        other => norm_vals.push(other)
      }
    }
    let proto : Value? = if norm_vals.length() > 0 {
      Some(norm_vals[0])
    } else {
      None
    }
    return Ok(
      r2_mk_array(norm_vals, shape, r2_arr_keys(n), "literal", false, proto),
    )
  }
  let normed = match r2_unify_measure_values(ctx, vals, items, span) {
    Err(d) => return Err(d)
    Ok(nv) => nv
  }
  Ok(
    r2_mk_array(
      normed,
      [n],
      r2_arr_keys(n),
      "literal",
      false,
      r2_first_non_missing(normed),
    ),
  )
}

// ======================= 区间/范围数组 =======================

///|
/// ERange 作为数组/索引基座求值:展开成 VArray,键为数值文本("1".."n")。
fn r2_range_array(
  ctx : Ctx,
  lo_e : Expr,
  hi_e : Expr,
  st_e : Expr?,
  rspan : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match expand_range(ctx, lo_e, hi_e, st_e, rspan, scope) {
    Err(d) => Err(d)
    Ok(ids) => {
      let data : Array[Value] = []
      let keys : Array[String] = []
      for iv in ids {
        data.push(VInt(iv))
        keys.push(iv.to_string())
      }
      let n = data.length()
      Ok(
        r2_mk_array(data, [n], keys, "range", false, r2_first_non_missing(data)),
      )
    }
  }
}

// ======================= 索引 =======================

///|
/// 索引实参必须是 1 起整数;VInt 或整数值 VReal(不取整/不截断)可接受。
/// 缺测、布尔、测量、非整实数均给 domain 诊断。
fn r2_index_arg_int(
  ctx : Ctx,
  e : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Int64, Diagnostic] {
  let _ = span
  match eval_expr(ctx, e, scope) {
    Err(d) => Err(d)
    Ok(VInt(i)) => Ok(i)
    Ok(VReal(d)) =>
      if d.is_finite() && d_abs(d) <= 9007199254740992.0 &&
        d == d.to_int64().to_double() {
        Ok(d.to_int64())
      } else {
        Err(
          ctx_diag(
            ctx,
            "domain",
            span_of(e),
            "索引必须是整数,得到实数 \{d}",
            "位置索引从 1 起;请使用整数,不要用小数或截断后的值",
          ),
        )
      }
    Ok(VMissing) =>
      Err(
        ctx_diag(
          ctx,
          "domain",
          span_of(e),
          "缺测 _ 不能作为索引",
          "请先筛选缺测,或改用有效位置 / 原行键",
        ),
      )
    Ok(v) =>
      Err(
        ctx_diag(
          ctx,
          "domain",
          span_of(e),
          "索引必须是整数,得到 \{value_kind(v)}",
          "位置索引从 1 起;数组按行键对齐时请使用筛选/迭代而不是把下标当键",
        ),
      )
  }
}

///|
/// 校验 1 起位置并返回 0 起下标;越界用 domain 诊断。
fn r2_index_pos(
  ctx : Ctx,
  pos : Int64,
  len : Int,
  span : Span,
) -> Result[Int, Diagnostic] {
  if pos < 1L || pos > len.to_int64() {
    let hint = if len == 0 {
      "数组为空(或被 clear);没有可索引的位置"
    } else {
      "位置从 1 开始,有效范围 1..\{len};请检查下标或改用区间/筛选"
    }
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "索引越界:位置 \{pos} 超出长度 \{len}",
        hint,
      ),
    )
  }
  Ok(pos.to_int() - 1)
}

///|
/// 旧文案:名字存在但不是可索引/可调用目标。
fn r2_not_callable(ctx : Ctx, name : String, span : Span) -> Diagnostic {
  ctx_diag(ctx, "params", span, "\{name} 不是公式,不能调用", "")
}

///|
/// 区间切片:按 ids 保留原 row_keys,返回新 VArray(shape = [k] + 原尾形)。
fn r2_array_slice(
  ctx : Ctx,
  a : ArrayData,
  ids : Array[Int64],
  span : Span,
) -> Result[Value, Diagnostic] {
  let out_data : Array[Value] = []
  let out_keys : Array[String] = []
  let n = a.data.length()
  for pos in ids {
    let j = match r2_index_pos(ctx, pos, n, span) {
      Err(d) => return Err(d)
      Ok(j) => j
    }
    out_data.push(a.data[j])
    out_keys.push(r2_row_key(a, j))
  }
  let shape : Array[Int32] = [out_data.length()]
  for s in r2_tail_from(a.shape, 1) {
    shape.push(s)
  }
  let proto : Value? = match r2_first_non_missing(out_data) {
    Some(p) => Some(p)
    None => a.proto
  }
  Ok(r2_mk_array(out_data, shape, out_keys, a.source, false, proto))
}

///|
fn r2_seq_slice(
  ctx : Ctx,
  items : Array[Value],
  ids : Array[Int64],
  span : Span,
) -> Result[Value, Diagnostic] {
  let out : Array[Value] = []
  let keys : Array[String] = []
  for pos in ids {
    let j = match r2_index_pos(ctx, pos, items.length(), span) {
      Err(d) => return Err(d)
      Ok(j) => j
    }
    out.push(items[j])
    keys.push((j + 1).to_string())
  }
  Ok(
    r2_mk_array(
      out,
      [out.length()],
      keys,
      "seq",
      false,
      r2_first_non_missing(out),
    ),
  )
}

///|
fn r2_iter_slice(
  ctx : Ctx,
  it : IterState,
  ids : Array[Int64],
  span : Span,
) -> Result[Value, Diagnostic] {
  let out : Array[Value] = []
  let keys : Array[String] = []
  for pos in ids {
    let j = match r2_index_pos(ctx, pos, it.items.length(), span) {
      Err(d) => return Err(d)
      Ok(j) => j
    }
    out.push(it.items[j].value)
    keys.push(it.items[j].key)
  }
  Ok(
    r2_mk_array(
      out,
      [out.length()],
      keys,
      it.source,
      false,
      r2_first_non_missing(out),
    ),
  )
}

///|
/// 给逐项求值错误追加"第 k 项(行键 key)"提示,保留原 code/位置。
fn r2_item_error(d : Diagnostic, index0 : Int, key : String) -> Diagnostic {
  let suffix = "第 \{index0 + 1} 项(行键 \{key})"
  let hint = if d.hint.length() > 0 {
    d.hint + ";" + suffix
  } else {
    suffix
  }
  {
    code: d.code,
    cell: d.cell,
    line: d.line,
    col_start: d.col_start,
    col_end: d.col_end,
    message: d.message,
    hint: hint,
  }
}

///|
/// 谓词结果:true 保留,false / 缺测跳过,非 Bool 诊断。
priv enum R2Pred {
  R2PredTrue
  R2PredFalse
  R2PredSkip
}

///|
fn r2_pred_result(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[R2Pred, Diagnostic] {
  match v {
    VBool(true) => Ok(R2PredTrue)
    VBool(false) => Ok(R2PredFalse)
    VMissing => Ok(R2PredSkip)
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "筛选谓词必须返回 true 或 false,得到 \{value_kind(v)}",
          "试试 small[x_] := 0 < x <= 3 这类返回布尔的命名公式,或 a[x -> x > 2]",
        ),
      )
  }
}

///|
/// 判断某个实参是否是谓词(命名公式 EVar)。箭头 EArrow 由 A 的 AST 提供后在此接入。
/// 若同名变量在 scope 中有局部绑定,则它是索引/值而不是谓词。
fn r2_arg_is_predicate(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Bool {
  match strip_group(e) {
    EVar(name, _) => {
      if scope.get(name) is Some(_) {
        return false
      }
      match ctx.env.get(name) {
        Some(VFormula(_)) => resolve_formula(ctx, name) is Some(_)
        Some(_) => false
        None => resolve_formula(ctx, name) is Some(_)
      }
    }
    _ => false
  }
}

///|
/// 对单个候选执行谓词。命名公式:用唯一临时名绑定当前元素后调用公式;
/// 多参解构与箭头表达式在 A 合并后补充。
fn r2_eval_predicate(
  ctx : Ctx,
  pred : Expr,
  item : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[R2Pred, Diagnostic] {
  match strip_group(pred) {
    EVar(name, pspan) => {
      let tmp = "__r2_filter_item__"
      let s2 = scope.copy()
      s2[tmp] = item
      let call = ECall(name, [EVar(tmp, pspan)], pspan)
      match eval_expr(ctx, call, s2) {
        Err(d) => Err(d)
        Ok(v) => r2_pred_result(ctx, v, span_of(pred))
      }
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span_of(pred),
          "筛选条件需要命名谓词公式或箭头表达式",
          "例如 a[small] 或 a[x -> x > 2];公式 small[x_] := 0 < x <= 3",
        ),
      )
  }
}

///|
/// 候选缺测自动跳过,不调用谓词。
fn r2_filter_candidate(
  ctx : Ctx,
  pred : Expr,
  item : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[R2Pred, Diagnostic] {
  match item {
    VMissing => Ok(R2PredSkip)
    _ => r2_eval_predicate(ctx, pred, item, span, scope)
  }
}

///|
/// 过滤通用:按行键遍历 data,保留 true 的元素与原 row_keys,position 重排。
fn r2_filter_values(
  ctx : Ctx,
  data : Array[Value],
  keys : Array[String],
  tail : Array[Int32],
  source : String,
  fallback_proto : Value?,
  pred : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let out : Array[Value] = []
  let out_keys : Array[String] = []
  for i in 0..<data.length() {
    let key = if i < keys.length() && keys[i] != "" {
      keys[i]
    } else {
      (i + 1).to_string()
    }
    match r2_filter_candidate(ctx, pred, data[i], span, scope) {
      Err(d) => return Err(r2_item_error(d, i, key))
      Ok(R2PredTrue) => {
        out.push(data[i])
        out_keys.push(key)
      }
      Ok(_) => ()
    }
  }
  let shape : Array[Int32] = [out.length()]
  for s in tail {
    shape.push(s)
  }
  let proto : Value? = match r2_first_non_missing(out) {
    Some(p) => Some(p)
    None => fallback_proto
  }
  Ok(r2_mk_array(out, shape, out_keys, source, false, proto))
}

///|
/// 数组条件筛选:每个候选元素/行运行谓词;缺测不参与(自动跳过);
/// 结果保持原顺序与原 row_keys,不重排原键,position 由新首轴 1..k 表示。
fn r2_filter_array(
  ctx : Ctx,
  a : ArrayData,
  pred : Expr,
  scope : Map[String, Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  let keys : Array[String] = []
  for i in 0..<a.data.length() {
    keys.push(r2_row_key(a, i))
  }
  let tail = if a.shape.length() > 1 {
    r2_tail_from(a.shape, 1)
  } else {
    []
  }
  r2_filter_values(
    ctx,
    a.data,
    keys,
    tail,
    a.source,
    a.proto,
    pred,
    span,
    scope,
  )
}

///|
/// 表格列向量:按 row_keys 对齐,缺测单元格为 VMissing;普通/未选中/隐藏格保留原值。
fn r2_table_column_vector(t : TableData, ci : Int) -> ArrayData {
  let cells = t.columns[ci].cells
  let n = if t.row_keys.length() > cells.length() {
    t.row_keys.length()
  } else {
    cells.length()
  }
  let data : Array[Value] = []
  let keys : Array[String] = []
  for i in 0..<n {
    let key = if i < t.row_keys.length() && t.row_keys[i] != "" {
      t.row_keys[i]
    } else {
      (i + 1).to_string()
    }
    keys.push(key)
    if i < cells.length() {
      match cells[i].value {
        Some(v) => data.push(v)
        None => data.push(VMissing)
      }
    } else {
      data.push(VMissing)
    }
  }
  {
    data: data,
    shape: [n],
    row_keys: keys,
    source: "table",
    cleared: false,
    proto: r2_first_non_missing(data),
  }
}

///|
/// 表格索引:t[列名] / t[列位置] → 该列 VArray(保持表格 row_keys)。
fn r2_table_index(
  ctx : Ctx,
  t : TableData,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "表格索引只支持一个列名或列位置,收到 \{args.length()} 个下标",
        "试试 t[x] 或 t[1]",
      ),
    )
  }
  if t.columns.length() == 0 {
    return Err(ctx_diag(ctx, "params", span, "表格没有任何列,不能索引", ""))
  }
  let names : Array[String] = []
  for c in t.columns {
    names.push(c.name)
  }
  let available = if names.length() > 0 {
    "可用列:" + names.join(", ")
  } else {
    ""
  }
  match strip_group(args[0]) {
    EVar(cname, cspan) => {
      let mut ci = -1
      for i in 0..<t.columns.length() {
        if t.columns[i].key == cname || t.columns[i].name == cname {
          ci = i
          break
        }
      }
      if ci >= 0 {
        return Ok(VArray(r2_table_column_vector(t, ci)))
      }
      match r2_index_arg_int(ctx, args[0], span, scope) {
        Ok(pos) => {
          let j = match r2_index_pos(ctx, pos, t.columns.length(), cspan) {
            Err(d) => return Err(d)
            Ok(j) => j
          }
          Ok(VArray(r2_table_column_vector(t, j)))
        }
        Err(_) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              cspan,
              "表格没有列 \"\{cname}\"",
              available,
            ),
          )
      }
    }
    _ => {
      let pos = match r2_index_arg_int(ctx, args[0], span, scope) {
        Err(d) => return Err(d)
        Ok(p) => p
      }
      let j = match r2_index_pos(ctx, pos, t.columns.length(), span_of(args[0])) {
        Err(d) => return Err(d)
        Ok(j) => j
      }
      Ok(VArray(r2_table_column_vector(t, j)))
    }
  }
}

///|
/// 解 s[x]:实参必须是裸变量名(去分组),按 vars.name 查并返回 value。
fn r2_solution_index(
  ctx : Ctx,
  s : SolutionData,
  args : Array[Expr],
  span : Span,
) -> Result[Value, Diagnostic] {
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "解索引需要且仅需要一个变量名,例如 s[x]",
        "",
      ),
    )
  }
  let names : Array[String] = []
  for v in s.vars {
    names.push(v.name)
  }
  match strip_group(args[0]) {
    EVar(vn, vspan) => {
      for v in s.vars {
        if v.name == vn {
          return Ok(v.value)
        }
      }
      Err(
        ctx_diag(
          ctx,
          "params",
          vspan,
          "解中没有变量 \"\{vn}\"",
          if names.length() > 0 {
            "可用变量:" + names.join(", ")
          } else {
            "该解不包含任何变量"
          },
        ),
      )
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "解索引需要变量名,例如 s[x]",
          "",
        ),
      )
  }
}

///|
/// 对已求值的目标值做索引/筛选/区间选取/表格列/解分量。
/// err_name 非空表示目标来自变量名,标量目标沿用旧文案 "\{name} 不是公式,不能调用"。
fn r2_eval_index_on_value(
  ctx : Ctx,
  target : Value,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
  err_name : String,
) -> Result[Value, Diagnostic] {
  // 表格/解/图先走专用语义:EVar 实参分别是列名/解变量名,不是谓词。
  match target {
    VSolution(s) => return r2_solution_index(ctx, s, args, span)
    VTable(t) => return r2_table_index(ctx, t, args, span, scope)
    VChart(_) =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "图表不支持直接索引",
          "请在 scatter/表格数据源中选用行键,或对原始数组/列索引",
        ),
      )
    _ => ()
  }
  if args.length() == 0 {
    return Err(ctx_diag(ctx, "params", span, "索引缺少下标", "试试 a[1]"))
  }
  // 单下标:区间选取或条件筛选。
  if args.length() == 1 {
    let a0 = strip_group(args[0])
    match a0 {
      ERange(lo_e, hi_e, st_e, rsp) => {
        let ids = match expand_range(ctx, lo_e, hi_e, st_e, rsp, scope) {
          Err(d) => return Err(d)
          Ok(ids) => ids
        }
        match target {
          VArray(a) => return r2_array_slice(ctx, a, ids, span_of(args[0]))
          VSeq(items) => return r2_seq_slice(ctx, items, ids, span_of(args[0]))
          VIter(it) => return r2_iter_slice(ctx, it, ids, span_of(args[0]))
          _ => {
            if err_name != "" {
              return Err(r2_not_callable(ctx, err_name, span))
            }
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "只有数组、序列或迭代器支持区间下标,得到 \{value_kind(target)}",
                "区间选取写成 a[1..3]",
              ),
            )
          }
        }
      }
      _ => ()
    }
    if r2_arg_is_predicate(ctx, a0, scope) {
      match target {
        VArray(a) => return r2_filter_array(ctx, a, a0, scope, span_of(args[0]))
        VSeq(items) => {
          let keys = r2_arr_keys(items.length())
          return r2_filter_values(
            ctx,
            items,
            keys,
            [],
            "seq",
            r2_first_non_missing(items),
            a0,
            span_of(args[0]),
            scope,
          )
        }
        VIter(it) => {
          let data : Array[Value] = []
          let keys : Array[String] = []
          for item in it.items {
            data.push(item.value)
            keys.push(item.key)
          }
          return r2_filter_values(
            ctx,
            data,
            keys,
            [],
            it.source,
            None,
            a0,
            span_of(args[0]),
            scope,
          )
        }
        _ => {
          if err_name != "" {
            return Err(r2_not_callable(ctx, err_name, span))
          }
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "只有数组、序列或迭代器支持条件筛选,得到 \{value_kind(target)}",
              "筛选写成 a[small] 或 a[x -> x > 2]",
            ),
          )
        }
      }
    }
  } else {
    // 多下标:不支持把区间/谓词混在多下标里(单下标才做区间/筛选)。
    for e in args {
      let s = strip_group(e)
      match s {
        ERange(_, _, _, rsp) =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              rsp,
              "区间选取只支持单下标",
              "多维请逐轴给出整数,例如 b[1..2] 先取行;需要区间时拆开写",
            ),
          )
        _ =>
          if r2_arg_is_predicate(ctx, s, scope) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(e),
                "条件筛选只支持单下标,不能与其他下标混用",
                "先筛选行再逐轴索引,例如 a[small][2]",
              ),
            )
          }
      }
    }
  }
  // 逐轴整数下标(1 起);下标不足时自然返回子数组(如 2D 的 b[2])。
  let mut cur = target
  for k in 0..<args.length() {
    let pos = match r2_index_arg_int(ctx, args[k], span, scope) {
      Err(d) => return Err(d)
      Ok(p) => p
    }
    match cur {
      VArray(a) => {
        let j = match r2_index_pos(ctx, pos, a.data.length(), span_of(args[k])) {
          Err(d) => return Err(d)
          Ok(j) => j
        }
        cur = a.data[j]
      }
      VSeq(items) => {
        let j = match r2_index_pos(ctx, pos, items.length(), span_of(args[k])) {
          Err(d) => return Err(d)
          Ok(j) => j
        }
        cur = items[j]
      }
      VIter(it) => {
        let j = match r2_index_pos(ctx, pos, it.items.length(), span_of(args[k])) {
          Err(d) => return Err(d)
          Ok(j) => j
        }
        cur = it.items[j].value
      }
      _ => {
        if k == 0 {
          if err_name != "" {
            return Err(r2_not_callable(ctx, err_name, span))
          }
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "只有数组、序列、迭代器、表格或解可以索引,得到 \{value_kind(target)}",
              "数组位置从 1 起;普通标量不能加下标",
            ),
          )
        }
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(args[k]),
            "下标数超过维数:第 \{k + 1} 个下标无法应用,得到 \{value_kind(cur)}",
            "例如 2×3 数组最多两个下标 b[2,3]",
          ),
        )
      }
    }
  }
  Ok(cur)
}

///|
/// 在 scope / ctx.env / each 索引栈中查名字的值(不查公式表)。
fn r2_lookup_value(
  ctx : Ctx,
  name : String,
  scope : Map[String, Value],
) -> Value? {
  match scope.get(name) {
    Some(v) => return Some(v)
    None => ()
  }
  match ctx.env.get(name) {
    Some(v) => return Some(v)
    None => ()
  }
  let mut i = ctx.indexes.length() - 1
  while i >= 0 {
    let pair = ctx.indexes[i]
    if pair.0 == name {
      return Some(VInt(pair.1))
    }
    i -= 1
  }
  None
}

///|
/// 名称后接 [..] 的入口:由 B 判断是数组/表格/图形/解索引还是旧的误调用诊断。
fn r2_eval_name_index(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match r2_lookup_value(ctx, name, scope) {
    Some(target) => r2_eval_index_on_value(ctx, target, args, span, scope, name)
    None => Err(ctx_diag(ctx, "undefined", span, "未定义的名称 \{name}", ""))
  }
}

///|
/// 后缀索引 EIndex(base,args):支持变量、区间基座 (1..12)[...]、任意表达式结果。
/// 若 base 是裸变量名且指向公式,退回公式调用(兼容 A 把 f[..] 归为 EIndex 的解析)。
fn r2_eval_index(
  ctx : Ctx,
  base : Expr,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(base) {
    ERange(lo_e, hi_e, st_e, rsp) => {
      let target = match r2_range_array(ctx, lo_e, hi_e, st_e, rsp, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      r2_eval_index_on_value(ctx, target, args, span, scope, "")
    }
    EVar(name, nspan) => {
      match r2_lookup_value(ctx, name, scope) {
        Some(target) =>
          r2_eval_index_on_value(ctx, target, args, span, scope, name)
        None =>
          match resolve_formula(ctx, name) {
            Some(_def) => call_formula(ctx, name, args, span, scope, false)
            None =>
              if ascii_eq_ci(name, "pi") {
                Err(
                  ctx_diag(
                    ctx,
                    "params",
                    span,
                    "pi 是常量,不能作为函数调用",
                    "",
                  ),
                )
              } else {
                Err(ctx_diag(ctx, "undefined", nspan, "未定义的名称 \{name}", ""))
              }
          }
      }
    }
    _ =>
      match eval_expr(ctx, base, scope) {
        Err(d) => Err(d)
        Ok(v) => r2_eval_index_on_value(ctx, v, args, span, scope, "")
      }
  }
}

// ======================= 属性 =======================

///|
/// .len / .shape / .clear。
///  - .len: 首轴长度 VInt(空/clear 为 0);
///  - .shape: 完整形状 VArray(VInt),shape 自身为 [rank];
///  - .clear: 仅裸 EVar 指向 ctx.env 中可写 VArray;新建清空数组并写回,
///            shape=[0]+原尾形、row_keys=[]、cleared=true、proto 保留;
///            旧 ArrayData 不被修改,其他名字持有的旧副本不受影响。
fn r2_eval_property(
  ctx : Ctx,
  base : Expr,
  property : String,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let bare = strip_group(base)
  if property == "clear" {
    let name = match bare {
      EVar(n, _) => n
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            ".clear 只能作用于裸变量名形式的可写数组",
            "例如 a.clear;不能对临时表达式或索引结果 clear",
          ),
        )
    }
    // 局部/形参绑定遮蔽全局变量时,不允许 clear 穿透写回 env。
    if scope.get(name) is Some(_) {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{name} 在当前作用域是局部绑定,.clear 只能作用于全局可写数组变量",
          "请把数组作为参数传入并在外部对变量 clear",
        ),
      )
    }
    let old = match ctx.env.get(name) {
      Some(VArray(a)) => a
      Some(v) =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "只有数组变量可以 clear,\{name} 是 \{value_kind(v)}",
            "先赋值 a = {1,2,3} 再写 a.clear",
          ),
        )
      None =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{name} 不是已赋值的数组变量,不能 clear",
            "只有 ctx.env 中可写的数组变量支持 .clear",
          ),
        )
    }
    let shape : Array[Int32] = [0]
    for s in r2_tail_from(old.shape, 1) {
      shape.push(s)
    }
    let cleared = r2_mk_array([], shape, [], old.source, true, old.proto)
    ctx.env[name] = cleared
    return Ok(cleared)
  }
  // .len / .shape:先求值 base(裸变量会走 scope/env/索引栈)。
  let v = match eval_expr(ctx, base, scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  match v {
    VArray(a) =>
      if property == "len" {
        Ok(VInt(r2_array_len(a).to_int64()))
      } else if property == "shape" {
        let data : Array[Value] = []
        for s in a.shape {
          data.push(VInt(s.to_int64()))
        }
        let n = data.length()
        Ok(
          r2_mk_array(
            data,
            [n],
            r2_arr_keys(n),
            "shape",
            false,
            r2_first_non_missing(data),
          ),
        )
      } else {
        Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "数组没有属性 .\{property}",
            "数组支持 .len(首轴长度)、.shape(完整形状)、.clear(清空首轴并保留类型)",
          ),
        )
      }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{value_kind(other)} 没有数组属性 .\{property}",
          "只有数组支持 .len / .shape / .clear",
        ),
      )
  }
}

// ======================= 迭代器 =======================

///|
fn r2_is_reserved_iter_name(name : String) -> Bool {
  if name == "" {
    return true
  }
  match reserved_kind(name) {
    Some(_) => return true
    None => ()
  }
  let kws : Array[String] = [
    "true", "false", "in", "and", "or", "not", "xor", "each", "solve",
    "nsolve", "table", "scatter", "pi", "sqrt", "sin", "cos", "tan", "asin",
    "acos", "atan", "ln", "exp", "abs", "min", "max", "e", "else",
  ]
  for kw in kws {
    if ascii_eq_ci(name, kw) {
      return true
    }
  }
  false
}

///|
/// 已求值集合 → 可复用迭代器快照(不写 env、不修改来源)。
/// source 为来源类型字符串:range / seq / table / 数组原 source(e.g. literal/concat)。
fn r2_iter_from_value(
  name : String,
  v : Value,
  span : Span,
  ctx : Ctx,
) -> Result[Value, Diagnostic] {
  match v {
    VIter(it) => Ok(r2_mk_iter(name, it.items.copy(), it.source))
    VArray(a) => Ok(r2_mk_iter(name, r2_array_iter_items(a), a.source))
    VSeq(items) => Ok(r2_mk_iter(name, r2_seq_iter_items(items), "seq"))
    VTable(t) => Ok(r2_mk_iter(name, r2_table_iter_items(t), "table"))
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "迭代集合必须是范围、数组、序列、表格或迭代器,得到 \{value_kind(v)}",
          "试试 n in 1..4、n in a、n in a[small] 或 n in t",
        ),
      )
  }
}

///|
/// i in collection:求值集合为快照 VIter(可复用、不消耗)。
/// 集合为 ERange 时用 expand_range(支持步长),key=数值文本,value=VInt(i),position=1..n。
fn r2_eval_iter(
  ctx : Ctx,
  name : String,
  collection : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if r2_is_reserved_iter_name(name) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "迭代变量名不能是保留名:\{name}",
        "请换用 i、n、t 这类普通名称",
      ),
    )
  }
  match strip_group(collection) {
    ERange(lo_e, hi_e, st_e, rsp) => {
      let ids = match expand_range(ctx, lo_e, hi_e, st_e, rsp, scope) {
        Err(d) => return Err(d)
        Ok(ids) => ids
      }
      let items : Array[IterItem] = []
      for i in 0..<ids.length() {
        items.push({
          value: VInt(ids[i]),
          key: ids[i].to_string(),
          position: i + 1,
        })
      }
      Ok(r2_mk_iter(name, items, "range"))
    }
    _ => {
      let v = match eval_expr(ctx, collection, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      r2_iter_from_value(name, v, span_of(collection), ctx)
    }
  }
}

///|
/// 两参 each:iter 必须 VIter;逐项复制 scope 绑定 it.name → item.value,
/// 不写 ctx.env、不泄漏、不消耗迭代器(快照每次从位置 0 开始)。
/// 每轮 ctx.serial++ 保证体内新建测量源唯一;值仍为整数的迭代变量同时压入
/// ctx.indexes(兼容旧动态作用域公式的自由引用),结束时必定弹出。
/// 返回 VArray(VSeq 结果)保留 item.key 作 row_keys("1".."n" for range)。
fn r2_eval_each_iter(
  ctx : Ctx,
  body : Expr,
  iter : Value,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let it = match iter {
    VIter(it) => it
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "each 的第二个参数必须是迭代器,例如 n in 1..4 或 n in a,得到 \{value_kind(iter)}",
          "两参形式:each[表达式, n in 1..4];旧三参形式 each[表达式, i, 4] 仍可用",
        ),
      )
  }
  let values : Array[Value] = []
  let keys : Array[String] = []
  for i in 0..<it.items.length() {
    let item = it.items[i]
    let s2 = scope.copy()
    s2[it.name] = item.value
    let mut pushed = false
    match item.value {
      VInt(iv) => {
        ctx.indexes.push((it.name, iv))
        pushed = true
      }
      _ => ()
    }
    ctx.serial += 1
    let r = eval_expr(ctx, body, s2)
    if pushed {
      let _ = ctx.indexes.pop()
    }
    match r {
      Err(d) => {
        let key = if item.key != "" {
          item.key
        } else {
          (i + 1).to_string()
        }
        return Err(r2_item_error(d, i, key))
      }
      Ok(v) => {
        values.push(v)
        keys.push(if item.key != "" { item.key } else { (i + 1).to_string() })
      }
    }
  }
  let proto = r2_first_non_missing(values)
  Ok(r2_mk_array(values, [values.length()], keys, "each", false, proto))
}

// ======================= 拼接 / 广播 / 一元负号 =======================

///|
/// 数组元素可参与算术的标量类别(旧 VSeq 元素允许走 binop_vals 旧规则)。
fn r2_arith_operand_ok(v : Value) -> Bool {
  match v {
    VInt(_) | VReal(_) | VMeasure(_) | VMissing | VSeq(_) => true
    _ => false
  }
}

///|
/// 深度优先找首个 VMeasure(用于拼接时确定统一显示单位)。
fn r2_find_measure(v : Value) -> Measure? {
  match v {
    VMeasure(m) => Some(m)
    VArray(a) => {
      for e in a.data {
        match r2_find_measure(e) {
          Some(m) => return Some(m)
          None => ()
        }
      }
      None
    }
    _ => None
  }
}

///|
fn r2_pick_ref_unit(a : ArrayData, b : ArrayData) -> Array[UnitAtom]? {
  for e in a.data {
    match r2_find_measure(e) {
      Some(m) => return Some(m.unit)
      None => ()
    }
  }
  match a.proto {
    Some(p) =>
      match r2_find_measure(p) {
        Some(m) => return Some(m.unit)
        None => ()
      }
    None => ()
  }
  for e in b.data {
    match r2_find_measure(e) {
      Some(m) => return Some(m.unit)
      None => ()
    }
  }
  match b.proto {
    Some(p) =>
      match r2_find_measure(p) {
        Some(m) => return Some(m.unit)
        None => ()
      }
    None => ()
  }
  None
}

///|
/// 递归把 VMeasure 叶子换算到 target 显示单位(规范值/源贡献不变);
/// 量纲不兼容时给 dimension 诊断。返回新值,不修改输入数组。
fn r2_convert_measure_tree(
  ctx : Ctx,
  v : Value,
  target : Array[UnitAtom],
  span : Span,
) -> Result[Value, Diagnostic] {
  match v {
    VMeasure(m) =>
      match m_convert(m, target) {
        Ok(m2) => Ok(VMeasure(m2))
        Err(s) =>
          Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "数组元素量纲不一致: \{s}",
              "拼接要求两侧元素量纲兼容;请换算到同一量纲或统一单位",
            ),
          )
      }
    VArray(a) => {
      let nd : Array[Value] = []
      for e in a.data {
        match r2_convert_measure_tree(ctx, e, target, span) {
          Ok(x) => nd.push(x)
          Err(d) => return Err(d)
        }
      }
      let proto : Value? = match a.proto {
        Some(p) =>
          match r2_convert_measure_tree(ctx, p, target, span) {
            Ok(x) => Some(x)
            Err(d) => return Err(d)
          }
        None => None
      }
      Ok(
        r2_mk_array(
          nd,
          a.shape.copy(),
          a.row_keys.copy(),
          a.source,
          a.cleared,
          proto,
        ),
      )
    }
    _ => Ok(v)
  }
}

///|
/// 收集元素类型标签(忽略缺测通配);用于拼接时检查"元素类型兼容"。
fn r2_collect_tags(v : Value, out : Array[String]) -> Unit {
  match v {
    VMissing => ()
    VInt(_) | VReal(_) => out.push("number")
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Ok(k) => out.push("measure:" + k)
        Err(_) => out.push("measure:?")
      }
    VBool(_) => out.push("bool")
    VArray(a) => {
      for e in a.data {
        r2_collect_tags(e, out)
      }
    }
    VSeq(_) => out.push("sequence")
    _ => out.push("value:" + value_kind(v))
  }
}

///|
/// 拼接类型检查:所有非缺测叶子必须同类/同量纲(测量单位已统一换算);
/// 标量+测量 → dimension;number+bool 等 → params。
fn r2_concat_type_check(
  ctx : Ctx,
  left : ArrayData,
  right : ArrayData,
  span : Span,
) -> Result[Unit, Diagnostic] {
  let tags : Array[String] = []
  for e in left.data {
    r2_collect_tags(e, tags)
  }
  for e in right.data {
    r2_collect_tags(e, tags)
  }
  // 空数组/clear 时靠 proto 保留的类型参与兼容检查。
  match left.proto {
    Some(p) => r2_collect_tags(p, tags)
    None => ()
  }
  match right.proto {
    Some(p) => r2_collect_tags(p, tags)
    None => ()
  }
  if tags.length() == 0 {
    return Ok(())
  }
  let ref = tags[0]
  for t in tags {
    if t != ref {
      let involves_measure = ref.contains("measure:") || t.contains("measure:")
      let code = if involves_measure {
        "dimension"
      } else {
        "params"
      }
      let hint = if involves_measure {
        "带单位的测量元素只能与同量纲测量元素拼接;纯数与带单位量不能混合拼接"
      } else {
        "拼接要求对应元素类型兼容;缺测 _ 可放入任何位置"
      }
      return Err(
        ctx_diag(
          ctx,
          code,
          span,
          "数组拼接要求对应元素类型兼容:出现 \{ref} 与 \{t}",
          hint,
        ),
      )
    }
  }
  Ok(())
}

///|
/// 数组 `+` 沿首轴拼接:尾部形状必须一致;测量按左侧首个测量单位统一换算;
/// 新 row_keys 连续 "1".."n+m";source="concat";proto 取左(空时右)。
/// 空/clear 数组以 shape 尾形与 proto 恢复类型/尾形。
fn r2_array_concat(
  ctx : Ctx,
  a : ArrayData,
  b : ArrayData,
  span : Span,
) -> Result[Value, Diagnostic] {
  if a.shape.length() != b.shape.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "数组拼接要求尾部形状一致:左侧形状 \{r2_shape_text(a.shape)},右侧形状 \{r2_shape_text(b.shape)}",
        "空字面量 {} 没有尾部形状;请用同维数组,或使用保留尾形的 clear/筛选空结果",
      ),
    )
  }
  let ta = r2_tail_from(a.shape, 1)
  let tb = r2_tail_from(b.shape, 1)
  if !r2_shape_eq(ta, tb) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "数组拼接要求尾部形状一致:左侧尾部 \{r2_shape_text(ta)},右侧尾部 \{r2_shape_text(tb)}",
        "拼接只沿第一轴追加行;其余各轴长度必须相同",
      ),
    )
  }
  // 统一显示单位:取左侧首个测量(数据或 proto)的单位;左侧无测量时取右侧。
  let target = r2_pick_ref_unit(a, b)
  let la : ArrayData = match target {
    Some(unit) =>
      match r2_convert_measure_tree(ctx, VArray(a), unit, span) {
        Err(d) => return Err(d)
        Ok(VArray(x)) => x
        Ok(_) => a
      }
    None => a
  }
  let rb : ArrayData = match target {
    Some(unit) =>
      match r2_convert_measure_tree(ctx, VArray(b), unit, span) {
        Err(d) => return Err(d)
        Ok(VArray(x)) => x
        Ok(_) => b
      }
    None => b
  }
  match r2_concat_type_check(ctx, la, rb, span) {
    Err(d) => return Err(d)
    Ok(_) => ()
  }
  let out_data : Array[Value] = []
  for e in la.data {
    out_data.push(e)
  }
  for e in rb.data {
    out_data.push(e)
  }
  let n = out_data.length()
  let shape : Array[Int32] = [n]
  for s in ta {
    shape.push(s)
  }
  let proto : Value? = match r2_first_non_missing(out_data) {
    Some(p) => Some(p)
    None =>
      match la.proto {
        Some(p) => Some(p)
        None => rb.proto
      }
  }
  Ok(r2_mk_array(out_data, shape, r2_arr_keys(n), "concat", false, proto))
}

///|
/// 数组与非数组逐项运算后的包装:保留形状/row_keys/source;proto 取新首元素或原 proto。
fn r2_wrap_broadcast(
  a : ArrayData,
  out : Array[Value],
  span : Span,
) -> Result[Value, Diagnostic] {
  let _ = span
  let proto : Value? = match r2_first_non_missing(out) {
    Some(p) => Some(p)
    None => a.proto
  }
  Ok(
    r2_mk_array(
      out,
      a.shape.copy(),
      a.row_keys.copy(),
      a.source,
      false,
      proto,
    ),
  )
}

///|
/// 逐项运算:先递归处理嵌套数组,再落到标量。缺测吸收(返回 VMissing);
/// 布尔/公式/表格等非标量类型报 params;旧 VSeq 元素仍走 binop_vals。
fn r2_array_pair_op(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match r2_try_array_binop(ctx, op, a, b, span) {
    Some(r) => r
    None => {
      match (a, b) {
        (VMissing, _) | (_, VMissing) => Ok(VMissing)
        _ =>
          if !r2_arith_operand_ok(a) {
            Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "数组元素类型 \{value_kind(a)} 不能参与 \{op} 运算",
                "数组逐项运算只支持整数、实数、测量和缺测",
              ),
            )
          } else if !r2_arith_operand_ok(b) {
            Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "数组元素类型 \{value_kind(b)} 不能参与 \{op} 运算",
                "数组逐项运算只支持整数、实数、测量和缺测",
              ),
            )
          } else {
            binop_vals(ctx, op, a, b, span)
          }
      }
    }
  }
}

///|
/// 至少一侧 VArray 时返回 Some(Result),否则 None——旧 VSeq 逐项规则不变。
///  - `+` 两侧数组:沿首轴拼接;与标量:广播。
///  - 其余运算符:同形数组逐项;与标量广播;形状不符报 params。
///  - VSeq 与 VArray 混合时把 VSeq 视为一维数组(旧 VSeq-VSeq / VSeq-标量仍走旧规则)。
fn r2_try_array_binop(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic]? {
  let a_is_arr = a is VArray(_)
  let b_is_arr = b is VArray(_)
  if !a_is_arr && !b_is_arr {
    return None
  }
  let mut lv = a
  let mut rv = b
  match (a, b) {
    (VArray(_), VArray(_)) => ()
    (VArray(_), VSeq(items)) => rv = VArray(r2_vseq_to_array(items))
    (VSeq(items), VArray(_)) => lv = VArray(r2_vseq_to_array(items))
    (VArray(_), _) => ()
    (_, VArray(_)) => ()
    _ => return None
  }
  match (lv, rv) {
    (VArray(la), VArray(rb)) => {
      if op == "+" {
        return Some(r2_array_concat(ctx, la, rb, span))
      }
      if !r2_shape_eq(la.shape, rb.shape) {
        return Some(
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "数组形状不匹配: \{r2_shape_text(la.shape)} 与 \{r2_shape_text(rb.shape)} 不能逐项做 \{op} 运算",
              "只有 + 沿第一轴拼接;其余运算要求同形数组,或一侧为标量广播",
            ),
          ),
        )
      }
      let out : Array[Value] = []
      for i in 0..<la.data.length() {
        match r2_array_pair_op(ctx, op, la.data[i], rb.data[i], span) {
          Err(d) => return Some(Err(d))
          Ok(v) => out.push(v)
        }
      }
      Some(r2_wrap_broadcast(la, out, span))
    }
    (VArray(la), other) => {
      if !r2_arith_operand_ok(other) {
        return Some(
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "数组不能与 \{value_kind(other)} 做 \{op} 运算",
              "数组只支持与同形数组或标量(整数/实数/测量/缺测)运算",
            ),
          ),
        )
      }
      let out : Array[Value] = []
      for e in la.data {
        match r2_array_pair_op(ctx, op, e, other, span) {
          Err(d) => return Some(Err(d))
          Ok(v) => out.push(v)
        }
      }
      Some(r2_wrap_broadcast(la, out, span))
    }
    (other, VArray(rb)) => {
      if !r2_arith_operand_ok(other) {
        return Some(
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "数组不能与 \{value_kind(other)} 做 \{op} 运算",
              "数组只支持与同形数组或标量(整数/实数/测量/缺测)运算",
            ),
          ),
        )
      }
      let out : Array[Value] = []
      for e in rb.data {
        match r2_array_pair_op(ctx, op, other, e, span) {
          Err(d) => return Some(Err(d))
          Ok(v) => out.push(v)
        }
      }
      Some(r2_wrap_broadcast(rb, out, span))
    }
    _ => None
  }
}

///|
fn r2_neg_element(
  ctx : Ctx,
  e : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match r2_try_array_neg(ctx, e, span) {
    Some(r) => r
    None =>
      match e {
        VMissing => Ok(VMissing)
        VInt(_) | VReal(_) | VMeasure(_) | VSeq(_) => neg_vals(ctx, e, span)
        _ =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "数组元素类型 \{value_kind(e)} 不能取一元负号",
              "",
            ),
          )
      }
  }
}

///|
/// VArray 一元负号:逐项(嵌套递归);缺测保留;旧 VSeq 规则不变。
/// 仅 VArray 返回 Some,其他值返回 None。
fn r2_try_array_neg(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic]? {
  match v {
    VArray(a) => {
      let out : Array[Value] = []
      for e in a.data {
        match r2_neg_element(ctx, e, span) {
          Err(d) => return Some(Err(d))
          Ok(x) => out.push(x)
        }
      }
      let proto : Value? = match r2_first_non_missing(out) {
        Some(p) => Some(p)
        None => a.proto
      }
      Some(
        Ok(
          r2_mk_array(
            out,
            a.shape.copy(),
            a.row_keys.copy(),
            a.source,
            false,
            proto,
          ),
        ),
      )
    }
    _ => None
  }
}
