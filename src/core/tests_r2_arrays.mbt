// B 负责:数组/迭代器单元测试(直接构造 Expr/ArrayData/Ctx,不依赖 parser)。
// 端到端 run_cells 回归在 A 的 parser/interp 合入后另行补充。

// ======================= 测试辅助 =======================

///|
fn b2_span() -> Span {
  { line: 1, col_start: 1, col_end: 2 }
}

///|
fn b2_sp(line : Int32, c1 : Int32, c2 : Int32) -> Span {
  { line: line, col_start: c1, col_end: c2 }
}

///|
fn b2_ctx() -> Ctx {
  let env : Map[String, Value] = Map([])
  let formulas : Map[String, FormulaDef] = Map([])
  {
    env: env,
    formulas: formulas,
    cell: "t",
    serial: 0,
    indexes: [],
    depth: 0,
    path: [],
  }
}

///|
fn b2_scope() -> Map[String, Value] {
  Map([])
}

///|
fn b2_i(v : Int64) -> Expr {
  ELitInt(v, v.to_string(), b2_span())
}

///|
fn b2_i_at(v : Int64, sp : Span) -> Expr {
  ELitInt(v, v.to_string(), sp)
}

///|
fn b2_bool(b : Bool) -> Expr {
  EBool(b, b2_span())
}

///|
fn b2_missing() -> Expr {
  EMissing(b2_span())
}

///|
fn b2_var(name : String) -> Expr {
  EVar(name, b2_span())
}

///|
fn b2_arr_e(items : Array[Expr]) -> Expr {
  EArray(items, b2_span())
}

///|
fn b2_arr_e_at(items : Array[Expr], sp : Span) -> Expr {
  EArray(items, sp)
}

///|
/// 测量字面量(中心值,可选误差,单位原子名)。
fn b2_meas_expr(center : Double, sigma : Double?, unit : String, node : Int32) -> Expr {
  let atoms : Array[UnitAtom] = [{ name: unit, power: 1 }]
  EMeasure(center, sigma, center.to_string(), "", atoms, b2_span(), node)
}

///|
fn b2_ok(r : Result[Value, Diagnostic]) -> Value {
  match r {
    Ok(v) => v
    Err(d) => abort("期望成功,得到 " + d.code + ": " + d.message)
  }
}

///|
fn b2_fail(r : Result[Value, Diagnostic]) -> Diagnostic {
  match r {
    Ok(_) => abort("期望失败,实际成功")
    Err(d) => d
  }
}

///|
fn b2_some(r : Result[Value, Diagnostic]?) -> Result[Value, Diagnostic] {
  match r {
    Some(x) => x
    None => abort("期望 Some,实际 None")
  }
}

///|
fn b2_some_fail(r : Result[Value, Diagnostic]?) -> Diagnostic {
  b2_fail(b2_some(r))
}

///|
fn b2_arr(v : Value) -> ArrayData {
  guard v is VArray(a) else { abort("期望 VArray,得到 " + value_kind(v)) }
  a
}

///|
fn b2_int(v : Value) -> Int64 {
  guard v is VInt(i) else { abort("期望 VInt,得到 " + value_kind(v)) }
  i
}

///|
fn b2_real(v : Value) -> Double {
  guard v is VReal(d) else { abort("期望 VReal,得到 " + value_kind(v)) }
  d
}

///|
fn b2_meas(v : Value) -> Measure {
  guard v is VMeasure(m) else { abort("期望 VMeasure,得到 " + value_kind(v)) }
  m
}

///|
fn b2_near(a : Double, b : Double, tol : Double) -> Bool {
  d_abs(a - b) <= tol
}

///|
fn b2_get(ctx : Ctx, name : String) -> Value {
  match ctx.env.get(name) {
    Some(v) => v
    None => abort("env 缺少 " + name)
  }
}

///|
fn b2_def(ctx : Ctx, name : String, param : String, body : Expr) -> Unit {
  ctx.formulas[name] = {
    name: name,
    params: [param],
    outputs: [],
    body: SExpr(body),
  }
}

///|
fn b2_eval_items(ctx : Ctx, items : Array[Expr]) -> Result[Value, Diagnostic] {
  r2_eval_array(ctx, items, b2_span(), b2_scope())
}

///|
fn b2_eval_lit(ctx : Ctx, items : Array[Expr]) -> Value {
  b2_ok(b2_eval_items(ctx, items))
}

///|
fn b2_int_vals(v : Value) -> Array[Int64] {
  let a = b2_arr(v)
  let out : Array[Int64] = []
  for e in a.data {
    out.push(b2_int(e))
  }
  out
}

///|
fn b2_proto_int(v : Value?) -> Int64 {
  match v {
    Some(VInt(i)) => i
    _ => abort("proto 不是整数")
  }
}

///|
fn b2_proto_arr(v : Value?) -> ArrayData {
  match v {
    Some(VArray(a)) => a
    _ => abort("proto 不是数组")
  }
}

///|
fn b2_join_ints(vals : Array[Int64]) -> String {
  let ss : Array[String] = []
  for v in vals {
    ss.push(v.to_string())
  }
  ss.join(",")
}

///|
fn b2_idx(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
) -> Result[Value, Diagnostic] {
  r2_eval_name_index(ctx, name, args, b2_span(), b2_scope())
}

///|
fn b2_idx_at(
  ctx : Ctx,
  name : String,
  args : Array[Expr],
  sp : Span,
) -> Result[Value, Diagnostic] {
  r2_eval_name_index(ctx, name, args, sp, b2_scope())
}

// ======================= 字面量数组 =======================

///|
test "r2 数组:一维字面量 shape/keys/source/proto" {
  let ctx = b2_ctx()
  let a = b2_arr(b2_eval_lit(ctx, [b2_i(10), b2_i(20), b2_i(30)]))
  assert_eq(a.data.length(), 3)
  assert_true(r2_shape_eq(a.shape, [3]))
  assert_eq(a.row_keys.join(","), "1,2,3")
  assert_eq(a.source, "literal")
  assert_true(!a.cleared)
  assert_eq(b2_proto_int(a.proto), 10L)
  assert_eq(b2_int(a.data[0]), 10L)
  assert_eq(b2_int(a.data[2]), 30L)
  assert_true(r2_array_is_rect(a))
  assert_eq(r2_array_len(a), 3)
}

///|
test "r2 数组:空字面量与缺测保留位置" {
  let ctx = b2_ctx()
  let e = b2_arr(b2_eval_lit(ctx, []))
  assert_eq(e.data.length(), 0)
  assert_true(r2_shape_eq(e.shape, [0]))
  assert_eq(e.row_keys.length(), 0)
  assert_true(e.proto is None)
  assert_true(r2_array_is_rect(e))
  let a = b2_arr(b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(3)]))
  assert_eq(a.data.length(), 3)
  assert_true(r2_shape_eq(a.shape, [3]))
  assert_eq(a.row_keys.join(","), "1,2,3")
  assert_true(a.data[1] is VMissing)
  assert_eq(b2_int(a.data[0]), 1L)
  assert_eq(b2_int(a.data[2]), 3L)
  assert_eq(b2_proto_int(a.proto), 1L)
  // 首个缺测时 proto 取首个非缺测元素(便于 clear 恢复类型)。
  let b = b2_arr(b2_eval_lit(ctx, [b2_missing(), b2_i(7)]))
  assert_true(b.data[0] is VMissing)
  assert_eq(b2_proto_int(b.proto), 7L)
}

///|
test "r2 数组:字面量允许标量与测量混排,测量统一到首个测量单位" {
  let ctx = b2_ctx()
  let a = b2_arr(
    b2_eval_lit(ctx, [
      b2_i(1),
      b2_meas_expr(1.0, None, "m", 1),
      b2_meas_expr(20.0, None, "cm", 2),
      b2_missing(),
    ]),
  )
  assert_eq(a.data.length(), 4)
  assert_eq(b2_int(a.data[0]), 1L)
  let (c1, _, u1) = m_display(b2_meas(a.data[1]))
  assert_true(b2_near(c1, 1.0, 1.0e-12))
  assert_eq(u1, "m")
  // 领先的标量/缺测不参与尺度选择:首个测量 1 m 作目标,20 cm → 0.2 m。
  let (c2, _, u2) = m_display(b2_meas(a.data[2]))
  assert_true(b2_near(c2, 0.2, 1.0e-12))
  assert_eq(u2, "m")
  assert_true(a.data[3] is VMissing)
  // proto 为首个非缺测元素(标量 1);测量尺度不影响其他元素。
  assert_eq(b2_proto_int(a.proto), 1L)
}

///|
test "r2 数组:字面量测量统一保留 sigma 与测量源" {
  let ctx = b2_ctx()
  let a = b2_arr(
    b2_eval_lit(ctx, [
      b2_meas_expr(1.0, Some(0.1), "m", 1),
      b2_meas_expr(20.0, Some(2.0), "cm", 2),
      b2_missing(),
      b2_meas_expr(3000.0, None, "mm", 3),
    ]),
  )
  assert_eq(a.data.length(), 4)
  assert_true(a.data[2] is VMissing)
  let (c0, s0, u0) = m_display(b2_meas(a.data[0]))
  assert_true(b2_near(c0, 1.0, 1.0e-12))
  assert_true(b2_near(s0, 0.1, 1.0e-12))
  assert_eq(u0, "m")
  // 20 cm ± 2 cm → 0.2 m ± 0.02 m,源 id/贡献保留。
  let (c1, s1, u1) = m_display(b2_meas(a.data[1]))
  assert_true(b2_near(c1, 0.2, 1.0e-12))
  assert_true(b2_near(s1, 0.02, 1.0e-12))
  assert_eq(u1, "m")
  let src1 = measure_sources(b2_meas(a.data[1]))
  assert_eq(src1.length(), 1)
  assert_eq(src1[0].0, "t:L1:n2")
  assert_true(b2_near(src1[0].1, 0.02, 1.0e-12))
  // 3000 mm → 3 m;无误差则无源。
  let (c3, _, u3) = m_display(b2_meas(a.data[3]))
  assert_true(b2_near(c3, 3.0, 1.0e-12))
  assert_eq(u3, "m")
  assert_eq(measure_sources(b2_meas(a.data[3])).length(), 0)
  // 首个测量之前的缺测不参与尺度选择。
  let b = b2_arr(
    b2_eval_lit(ctx, [
      b2_missing(),
      b2_meas_expr(20.0, None, "cm", 4),
      b2_meas_expr(1.0, None, "m", 5),
    ]),
  )
  let (bc0, _, bu0) = m_display(b2_meas(b.data[1]))
  assert_true(b2_near(bc0, 20.0, 1.0e-12))
  assert_eq(bu0, "cm")
  let (bc1, _, bu1) = m_display(b2_meas(b.data[2]))
  assert_true(b2_near(bc1, 100.0, 1.0e-12))
  assert_eq(bu1, "cm")
}

///|
test "r2 数组:字面量不兼容量纲给 dimension 诊断并定位到元素 span" {
  let ctx = b2_ctx()
  let m_at2 = EMeasure(
    1.0,
    None,
    "1",
    "",
    [{ name: "m", power: 1 }],
    b2_sp(2, 1, 5),
    1,
  )
  let s_at = EMeasure(
    2.0,
    None,
    "2",
    "",
    [{ name: "s", power: 1 }],
    b2_sp(3, 4, 9),
    2,
  )
  let d = b2_fail(b2_eval_items(ctx, [m_at2, s_at]))
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("量纲不一致"))
  assert_true(d.message.contains("无法从 s 换算到 m"))
  assert_eq(d.line, 3)
  assert_true(d.col_start == 4 && d.col_end == 9)
  // 首个测量之前的缺测不参与尺度选择:2 s 作目标,1 m 不兼容 → 定位到第三项。
  let m3 = EMeasure(
    1.0,
    None,
    "1",
    "",
    [{ name: "m", power: 1 }],
    b2_sp(5, 7, 11),
    3,
  )
  let d2 = b2_fail(
    b2_eval_items(ctx, [b2_missing(), s_at, m3]),
  )
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("无法从 m 换算到 s"))
  assert_eq(d2.line, 5)
  assert_true(d2.col_start == 7 && d2.col_end == 11)
}

///|
test "r2 数组:嵌套数组每一行分别统一单位,行间可不同" {
  let ctx = b2_ctx()
  let a = b2_arr(
    b2_eval_lit(ctx, [
      b2_arr_e([
        b2_meas_expr(1.0, None, "m", 1),
        b2_meas_expr(20.0, None, "cm", 2),
      ]),
      b2_arr_e([
        b2_meas_expr(30.0, None, "cm", 3),
        b2_meas_expr(2.0, None, "m", 4),
      ]),
    ]),
  )
  assert_true(r2_shape_eq(a.shape, [2, 2]))
  let r0 = b2_arr(a.data[0])
  let r1 = b2_arr(a.data[1])
  let (c00, _, u00) = m_display(b2_meas(r0.data[0]))
  assert_true(b2_near(c00, 1.0, 1.0e-12))
  assert_eq(u00, "m")
  let (c01, _, u01) = m_display(b2_meas(r0.data[1]))
  assert_true(b2_near(c01, 0.2, 1.0e-12))
  assert_eq(u01, "m")
  // 第二行以 30 cm 为首个测量 → 单位 cm:2 m → 200 cm。
  let (c10, _, u10) = m_display(b2_meas(r1.data[0]))
  assert_true(b2_near(c10, 30.0, 1.0e-12))
  assert_eq(u10, "cm")
  let (c11, _, u11) = m_display(b2_meas(r1.data[1]))
  assert_true(b2_near(c11, 200.0, 1.0e-12))
  assert_eq(u11, "cm")
  // 三维:最内层每行分别统一。
  let c = b2_arr(
    b2_eval_lit(ctx, [
      b2_arr_e([
        b2_arr_e([
          b2_meas_expr(1.0, None, "m", 5),
          b2_meas_expr(20.0, None, "cm", 6),
        ]),
      ]),
      b2_arr_e([
        b2_arr_e([
          b2_meas_expr(30.0, None, "cm", 7),
          b2_meas_expr(2.0, None, "m", 8),
        ]),
      ]),
    ]),
  )
  assert_true(r2_shape_eq(c.shape, [2, 1, 2]))
  let cr0 = b2_arr(b2_arr(c.data[0]).data[0])
  let cr1 = b2_arr(b2_arr(c.data[1]).data[0])
  let (x0, _, xu0) = m_display(b2_meas(cr0.data[1]))
  assert_true(b2_near(x0, 0.2, 1.0e-12))
  assert_eq(xu0, "m")
  let (x1, _, xu1) = m_display(b2_meas(cr1.data[1]))
  assert_true(b2_near(x1, 200.0, 1.0e-12))
  assert_eq(xu1, "cm")
  // 同一行内量纲不兼容 → 定位到该行内元素。
  let d = b2_fail(
    b2_eval_items(ctx, [
      b2_arr_e([
        b2_meas_expr(1.0, None, "m", 9),
        EMeasure(
          2.0,
          None,
          "2",
          "",
          [{ name: "s", power: 1 }],
          b2_sp(9, 7, 12),
          10,
        ),
      ]),
    ]),
  )
  assert_eq(d.code, "dimension")
  assert_eq(d.line, 9)
  assert_true(d.col_start == 7 && d.col_end == 12)
}

///|
test "r2 数组:非字面量行(表格列)在数组构造时按行统一" {
  let ctx = b2_ctx()
  let xs : Array[TableCell] = [
    {
      state: DSValid,
      value: Some(
        VMeasure(
          match measure_make(1.0, 0.1, [{ name: "m", power: 1 }], "t:L1:n1") {
            Ok(m) => m
            Err(_) => abort("measure_make")
          },
        ),
      ),
      reason: "",
    },
    {
      state: DSValid,
      value: Some(
        VMeasure(
          match measure_make(20.0, 2.0, [{ name: "cm", power: 1 }], "t:L1:n2") {
            Ok(m) => m
            Err(_) => abort("measure_make")
          },
        ),
      ),
      reason: "",
    },
  ]
  let cols : Array[TableColumn] = [
    { key: "c1", name: "x", source: "x", constraint: "", unit: "", hidden: false, cells: xs },
  ]
  let tt : TableData = { domain_name: "n", columns: cols, row_keys: ["r1", "r2"] }
  ctx.env["t"] = VTable(tt)
  // 表格列本身保留各格单位(不主动改表);作为数组行构造时统一到首个测量 m。
  let col = b2_arr(b2_ok(b2_idx(ctx, "t", [b2_var("x")])))
  let (cc0, _, cu0) = m_display(b2_meas(col.data[0]))
  let (cc1, _, cu1) = m_display(b2_meas(col.data[1]))
  assert_true(b2_near(cc0, 1.0, 1.0e-12))
  assert_eq(cu0, "m")
  assert_true(b2_near(cc1, 20.0, 1.0e-12))
  assert_eq(cu1, "cm")
  // {t[x]} → 1×2 嵌套行,构造时按行统一成 m。
  let arr = b2_arr(
    b2_eval_lit(ctx, [ECall("t", [b2_var("x")], b2_span())]),
  )
  assert_true(r2_shape_eq(arr.shape, [1, 2]))
  let row = b2_arr(arr.data[0])
  assert_eq(row.source, "table")
  let (rc0, rs0, ru0) = m_display(b2_meas(row.data[0]))
  assert_true(b2_near(rc0, 1.0, 1.0e-12))
  assert_true(b2_near(rs0, 0.1, 1.0e-12))
  assert_eq(ru0, "m")
  let (rc1, rs1, ru1) = m_display(b2_meas(row.data[1]))
  assert_true(b2_near(rc1, 0.2, 1.0e-12))
  assert_true(b2_near(rs1, 0.02, 1.0e-12))
  assert_eq(ru1, "m")
  assert_eq(measure_sources(b2_meas(row.data[1]))[0].0, "t:L1:n2")
}

///|
test "r2 数组:二维矩形 shape/行键/行 shape" {
  let ctx = b2_ctx()
  let b = b2_arr(
    b2_eval_lit(ctx, [
      b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
      b2_arr_e([b2_i(2), b2_i(3), b2_i(4)]),
    ]),
  )
  assert_true(r2_shape_eq(b.shape, [2, 3]))
  assert_eq(b.row_keys.join(","), "1,2")
  assert_eq(b.data.length(), 2)
  assert_true(r2_array_is_rect(b))
  let row0 = b2_arr(b.data[0])
  let row1 = b2_arr(b.data[1])
  assert_true(r2_shape_eq(row0.shape, [3]))
  assert_eq(row0.row_keys.join(","), "1,2,3")
  assert_eq(b2_int(row1.data[2]), 4L)
  let p = b2_proto_arr(b.proto)
  assert_true(r2_shape_eq(p.shape, [3]))
  assert_eq(b2_int(p.data[0]), 1L)
  // 三维嵌套
  let c = b2_arr(
    b2_eval_lit(ctx, [
      b2_arr_e([b2_arr_e([b2_i(1), b2_i(2)])]),
      b2_arr_e([b2_arr_e([b2_i(3), b2_i(4)])]),
    ]),
  )
  assert_true(r2_shape_eq(c.shape, [2, 1, 2]))
  assert_true(r2_array_is_rect(c))
}

///|
test "r2 数组:嵌套行长度不齐定位到子 EArray span" {
  let ctx = b2_ctx()
  let row1 = b2_arr_e_at([b2_i(1), b2_i(2), b2_i(3)], b2_sp(1, 1, 9))
  let row2 = b2_arr_e_at([b2_i(2), b2_i(3)], b2_sp(5, 10, 16))
  let d = b2_fail(b2_eval_items(ctx, [row1, row2]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("第 2 行"))
  assert_true(d.message.contains("预期 3 个元素"))
  assert_true(d.message.contains("实际 2 个"))
  assert_eq(d.line, 5)
  assert_true(d.col_start == 10 && d.col_end == 16)
  // 三维:首行长度相同但尾部形状不齐 → 形状不齐,同样定位到子行 span。
  let g1 = b2_arr_e([b2_arr_e([b2_i(1), b2_i(2)])])
  let g2 = b2_arr_e_at(
    [b2_arr_e([b2_i(3), b2_i(4), b2_i(5)])],
    b2_sp(7, 3, 20),
  )
  let d2 = b2_fail(b2_eval_items(ctx, [g1, g2]))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("第 2 行形状不齐"))
  assert_true(d2.message.contains("预期 [1, 2]"))
  assert_true(d2.message.contains("实际 [1, 3]"))
  assert_eq(d2.line, 7)
  assert_true(d2.col_start == 3 && d2.col_end == 20)
}

///|
test "r2 数组:标量与行混排被拒绝并定位" {
  let ctx = b2_ctx()
  let d = b2_fail(
    b2_eval_items(ctx, [
      b2_arr_e([b2_i(1), b2_i(2)]),
      b2_i_at(9, b2_sp(4, 2, 3)),
    ]),
  )
  assert_eq(d.code, "params")
  assert_true(d.message.contains("第 2 项"))
  assert_eq(d.line, 4)
  let d2 = b2_fail(
    b2_eval_items(ctx, [
      b2_i(1),
      b2_arr_e_at([b2_i(2), b2_i(3)], b2_sp(6, 4, 10)),
    ]),
  )
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("第 2 项"))
  assert_eq(d2.line, 6)
}

///|
test "r2 数组:空行与矩形空行" {
  let ctx = b2_ctx()
  // {{}, {}} → shape [2, 0], 仍矩形。
  let a = b2_arr(
    b2_eval_lit(ctx, [b2_arr_e([]), b2_arr_e([])]),
  )
  assert_true(r2_shape_eq(a.shape, [2, 0]))
  assert_true(r2_array_is_rect(a))
  // {{}, {1}} → 第 2 行长度不齐。
  let d = b2_fail(
    b2_eval_items(ctx, [b2_arr_e([]), b2_arr_e([b2_i(1)])]),
  )
  assert_eq(d.code, "params")
  assert_true(d.message.contains("第 2 行长度不齐"))
  assert_true(d.message.contains("预期 0 个元素"))
  assert_true(d.message.contains("实际 1 个"))
}

// ======================= 索引 =======================

///|
test "r2 索引:1 起整数位置与旧文案" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(10), b2_i(20), b2_i(30)])
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "a", [b2_i(1)]))), 10L)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "a", [b2_i(2)]))), 20L)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "a", [b2_i(3)]))), 30L)
  // 越界/0/负数 → domain,定位到下标表达式。
  let call_sp = b2_sp(2, 1, 6)
  let idx_sp = b2_sp(3, 4, 5)
  let d0 = b2_fail(b2_idx_at(ctx, "a", [b2_i_at(0, idx_sp)], call_sp))
  assert_eq(d0.code, "domain")
  assert_eq(d0.line, 3)
  assert_true(d0.col_start == 4 && d0.col_end == 5)
  assert_true(d0.message.contains("位置 0"))
  let d4 = b2_fail(b2_idx_at(ctx, "a", [b2_i_at(4, idx_sp)], call_sp))
  assert_eq(d4.code, "domain")
  assert_true(d4.message.contains("位置 4"))
  assert_true(d4.message.contains("长度 3"))
  let dneg = b2_fail(b2_idx(ctx, "a", [b2_i(-1)]))
  assert_eq(dneg.code, "domain")
  // 负数位置不做从尾端计数。
  // 整数值 VReal 可用;非整/缺测/布尔不可用。
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "a", [ELitReal(2.0, "2.0", b2_span())]))), 20L)
  let dr = b2_fail(b2_idx(ctx, "a", [ELitReal(2.5, "2.5", b2_span())]))
  assert_eq(dr.code, "domain")
  assert_true(dr.message.contains("索引必须是整数"))
  let dm = b2_fail(b2_idx(ctx, "a", [b2_missing()]))
  assert_eq(dm.code, "domain")
  assert_true(dm.message.contains("缺测"))
  let db = b2_fail(b2_idx(ctx, "a", [b2_bool(true)]))
  assert_eq(db.code, "domain")
  // 旧文案:env 有但非数组 → "a 不是公式,不能调用";不存在 → 未定义的名称。
  ctx.env["x"] = VInt(5L)
  let dx = b2_fail(b2_idx(ctx, "x", [b2_i(1)]))
  assert_eq(dx.code, "params")
  assert_eq(dx.message, "x 不是公式,不能调用")
  let du = b2_fail(b2_idx(ctx, "nosuch", [b2_i(1)]))
  assert_eq(du.code, "undefined")
  assert_eq(du.message, "未定义的名称 nosuch")
}

///|
test "r2 索引:VSeq 与 VIter 按位置" {
  let ctx = b2_ctx()
  ctx.env["s"] = VSeq([VInt(7L), VInt(8L), VInt(9L)])
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "s", [b2_i(2)]))), 8L)
  let ds = b2_fail(b2_idx(ctx, "s", [b2_i(4)]))
  assert_eq(ds.code, "domain")
  let items : Array[IterItem] = [
    { value: VInt(100L), key: "k1", position: 1 },
    { value: VInt(200L), key: "k2", position: 2 },
  ]
  ctx.env["it"] = VIter({ name: "i", items: items, source: "literal" })
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "it", [b2_i(2)]))), 200L)
  let di = b2_fail(b2_idx(ctx, "it", [b2_i(3)]))
  assert_eq(di.code, "domain")
}

///|
test "r2 索引:多下标逐轴、下标不足返回子数组" {
  let ctx = b2_ctx()
  ctx.env["b"] = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
    b2_arr_e([b2_i(4), b2_i(5), b2_i(6)]),
  ])
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "b", [b2_i(2), b2_i(3)]))), 6L)
  let row = b2_arr(b2_ok(b2_idx(ctx, "b", [b2_i(2)])))
  assert_true(r2_shape_eq(row.shape, [3]))
  assert_eq(row.row_keys.join(","), "1,2,3")
  assert_eq(b2_int(row.data[0]), 4L)
  assert_eq(b2_int(row.data[2]), 6L)
  // 链式 b[2][3]:EIndex(EIndex(EVar b,[2]),[3])
  let chained = EIndex(
    EIndex(b2_var("b"), [b2_i(2)], b2_span()),
    [b2_i(3)],
    b2_span(),
  )
  assert_eq(b2_int(b2_ok(eval_expr(ctx, chained, b2_scope()))), 6L)
  // 下标数超过维数 → params,定位到多余下标。
  let extra_sp = b2_sp(8, 5, 6)
  let d = b2_fail(b2_idx(ctx, "b", [b2_i(2), b2_i(3), b2_i_at(1, extra_sp)]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("下标数超过维数"))
  assert_eq(d.line, 8)
  // 一维数组多下标 → 同样报超出维数。
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_i(2)])
  let d2 = b2_fail(b2_idx(ctx, "a", [b2_i(1), b2_i(1)]))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("下标数超过维数"))
  // 非数组标量加多下标:旧文案优先。
  ctx.env["x"] = VInt(5L)
  let d3 = b2_fail(b2_idx(ctx, "x", [b2_i(1), b2_i(2)]))
  assert_eq(d3.code, "params")
  assert_eq(d3.message, "x 不是公式,不能调用")
}

///|
test "r2 索引:区间选取保留原 row_keys 与尾形" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [
    b2_i(10),
    b2_i(20),
    b2_i(30),
    b2_i(40),
    b2_i(50),
  ])
  let r = b2_arr(
    b2_ok(b2_idx(ctx, "a", [ERange(b2_i(2), b2_i(4), None, b2_span())])),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(r))), "20,30,40")
  assert_true(r2_shape_eq(r.shape, [3]))
  assert_eq(r.row_keys.join(","), "2,3,4")
  assert_eq(r.source, "literal")
  assert_true(!r.cleared)
  assert_eq(b2_proto_int(r.proto), 20L)
  // 带步长 1..5 step 2 → 位置 1,3,5。
  let r2 = b2_arr(
    b2_ok(
      b2_idx(ctx, "a", [
        ERange(b2_i(1), b2_i(5), Some(b2_i(2)), b2_span()),
      ]),
    ),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(r2))), "10,30,50")
  assert_eq(r2.row_keys.join(","), "1,3,5")
  // 越界区间 → domain。
  let d = b2_fail(b2_idx(ctx, "a", [ERange(b2_i(3), b2_i(6), None, b2_span())]))
  assert_eq(d.code, "domain")
  assert_true(d.message.contains("位置 6"))
  // 2D 区间:选行保留行的原 row_keys 与 shape 尾形。
  ctx.env["b"] = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
    b2_arr_e([b2_i(4), b2_i(5), b2_i(6)]),
    b2_arr_e([b2_i(7), b2_i(8), b2_i(9)]),
  ])
  let sb = b2_arr(
    b2_ok(b2_idx(ctx, "b", [ERange(b2_i(2), b2_i(3), None, b2_span())])),
  )
  assert_true(r2_shape_eq(sb.shape, [2, 3]))
  assert_eq(sb.row_keys.join(","), "2,3")
  assert_eq(b2_int(b2_arr(sb.data[0]).data[0]), 4L)
  assert_eq(b2_int(b2_arr(sb.data[1]).data[2]), 9L)
  assert_true(r2_array_is_rect(sb))
}

///|
test "r2 索引:区间基座 (1..12) 与范围取值" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(10), b2_i(20), b2_i(30)])
  // (1..5)[4] → 4
  let base = EGroup(ERange(b2_i(1), b2_i(5), None, b2_span()), b2_span())
  let four = b2_ok(
    r2_eval_index(ctx, base, [b2_i(4)], b2_span(), b2_scope()),
  )
  assert_eq(b2_int(four), 4L)
  // (1..5)[2..3] → VArray {2,3}, 保留原 keys。
  let two3 = b2_arr(
    b2_ok(
      r2_eval_index(
        ctx,
        base,
        [ERange(b2_i(2), b2_i(3), None, b2_span())],
        b2_span(),
        b2_scope(),
      ),
    ),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(two3))), "2,3")
  assert_eq(two3.row_keys.join(","), "2,3")
  assert_true(two3.source == "range")
  // 直接对范围表达式做 EIndex(不包 EGroup)。
  let rng = ERange(b2_i(1), b2_i(4), None, b2_span())
  let whole = b2_arr(
    b2_ok(r2_eval_index(ctx, rng, [ERange(b2_i(4), b2_i(1), Some(b2_i(-1)), b2_span())], b2_span(), b2_scope())),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(whole))), "4,3,2,1")
  assert_eq(whole.row_keys.join(","), "4,3,2,1")
  // 带步长的范围基座 (1..7 step 2)[2] → 3。
  let rng2 = ERange(b2_i(1), b2_i(7), Some(b2_i(2)), b2_span())
  assert_eq(b2_int(b2_ok(r2_eval_index(ctx, rng2, [b2_i(2)], b2_span(), b2_scope()))), 3L)
  // 范围基座越界 → domain。
  let d = b2_fail(r2_eval_index(ctx, rng, [b2_i(9)], b2_span(), b2_scope()))
  assert_eq(d.code, "domain")
}

// ======================= 谓词筛选 =======================

///|
test "r2 筛选:命名谓词 true/false/缺测跳过与键保留" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(3), b2_missing(), b2_i(5)])
  b2_def(ctx, "keep", "x", b2_bool(true))
  b2_def(ctx, "drop", "x", b2_bool(false))
  b2_def(ctx, "echo", "x", b2_missing())
  let a = b2_arr(b2_get(ctx, "a"))
  let kept = b2_arr(
    b2_ok(r2_filter_array(ctx, a, b2_var("keep"), b2_scope(), b2_span())),
  )
  // 缺测自动跳过;保留原 row_keys(不是重新编号成 1,2,3)。
  assert_eq(b2_join_ints(b2_int_vals(VArray(kept))), "1,3,5")
  assert_eq(kept.row_keys.join(","), "1,3,5")
  assert_true(r2_shape_eq(kept.shape, [3]))
  assert_eq(kept.source, "literal")
  assert_true(!kept.cleared)
  // 位置索引按新首轴:kept[1] 是原来的第 1 项,kept[2] 是原来的第 3 项。
  ctx.env["kept"] = VArray(kept)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "kept", [b2_i(2)]))), 3L)
  // 全 false → 空数组但保留 tail/proto 与 source。
  let dropped = b2_arr(
    b2_ok(r2_filter_array(ctx, a, b2_var("drop"), b2_scope(), b2_span())),
  )
  assert_eq(dropped.data.length(), 0)
  assert_true(r2_shape_eq(dropped.shape, [0]))
  assert_eq(dropped.row_keys.length(), 0)
  assert_eq(b2_proto_int(dropped.proto), 1L)
  assert_eq(dropped.source, "literal")
  // 谓词返回缺测 → 跳过。
  let echoed = b2_arr(
    b2_ok(r2_filter_array(ctx, a, b2_var("echo"), b2_scope(), b2_span())),
  )
  assert_eq(echoed.data.length(), 0)
  // 全缺测数组:全部跳过,不调用谓词,也不报非 Bool 错。
  ctx.env["m"] = b2_eval_lit(ctx, [b2_missing(), b2_missing()])
  b2_def(ctx, "num", "x", EBinop("+", b2_var("x"), b2_i(1), b2_span()))
  let mm = b2_arr(b2_get(ctx, "m"))
  let mr = b2_arr(
    b2_ok(r2_filter_array(ctx, mm, b2_var("num"), b2_scope(), b2_span())),
  )
  assert_eq(mr.data.length(), 0)
}

///|
test "r2 筛选:经名称索引钩子与 EIndex 钩子都能触发" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(3)])
  b2_def(ctx, "keep", "x", b2_bool(true))
  let via_name = b2_arr(
    b2_ok(b2_idx(ctx, "a", [b2_var("keep")])),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(via_name))), "1,3")
  assert_eq(via_name.row_keys.join(","), "1,3")
  let via_eindex = b2_arr(
    b2_ok(
      r2_eval_index(
        ctx,
        b2_var("a"),
        [b2_var("keep")],
        b2_span(),
        b2_scope(),
      ),
    ),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(via_eindex))), "1,3")
  assert_eq(via_eindex.row_keys.join(","), "1,3")
  // 范围筛选同样保留原位置键。
  let rng = ERange(b2_i(1), b2_i(5), None, b2_span())
  let rr = b2_arr(
    b2_ok(r2_eval_index(ctx, rng, [b2_var("keep")], b2_span(), b2_scope())),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(rr))), "1,2,3,4,5")
  assert_eq(rr.row_keys.join(","), "1,2,3,4,5")
  assert_true(rr.source == "range")
}

///|
test "r2 筛选:非 Bool 返回诊断并定位项/行键" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_i(2), b2_i(3)])
  b2_def(ctx, "num", "x", EBinop("+", b2_var("x"), b2_i(1), b2_span()))
  let a = b2_arr(b2_get(ctx, "a"))
  let d = b2_fail(r2_filter_array(ctx, a, b2_var("num"), b2_scope(), b2_span()))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("筛选谓词必须返回 true 或 false"))
  assert_true(d.message.contains("得到 int"))
  assert_true(d.hint.contains("第 1 项(行键 1)"))
}

///|
test "r2 筛选:谓词求值错误带项/行键且缺测候选先跳过" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_missing(), b2_i(2), b2_i(3)])
  // boom[x_] := 1/0 → 对首个非缺测候选报除零。
  b2_def(
    ctx,
    "boom",
    "x",
    EBinop("/", b2_i(1), b2_i(0), b2_span()),
  )
  let a = b2_arr(b2_get(ctx, "a"))
  let d = b2_fail(r2_filter_array(ctx, a, b2_var("boom"), b2_scope(), b2_span()))
  assert_eq(d.code, "domain")
  assert_true(d.message.contains("除零"))
  assert_true(d.hint.contains("第 2 项(行键 2)"))
}

///|
test "r2 筛选:二维数组按行筛选保留行对象与原键" {
  let ctx = b2_ctx()
  // 手工构造行键非连续的二维数组,验证筛选后保留原键与行对象。
  let r0 = r2_mk_array(
    [VInt(1L), VInt(2L)],
    [2],
    ["1", "2"],
    "literal",
    false,
    Some(VInt(1L)),
  )
  let r1 = r2_mk_array(
    [VInt(3L), VInt(4L)],
    [2],
    ["1", "2"],
    "literal",
    false,
    Some(VInt(3L)),
  )
  let r2v = r2_mk_array(
    [VInt(5L), VInt(6L)],
    [2],
    ["1", "2"],
    "literal",
    false,
    Some(VInt(5L)),
  )
  let b = b2_arr(
    r2_mk_array(
      [r0, r1, r2v],
      [3, 2],
      ["10", "20", "30"],
      "literal",
      false,
      Some(r0),
    ),
  )
  ctx.env["b"] = VArray(b)
  // 通过返回 true 的命名谓词,验证整行作为元素保留、行键不重建。
  b2_def(ctx, "keeprow", "row", b2_bool(true))
  let out = b2_arr(
    b2_ok(r2_filter_array(ctx, b, b2_var("keeprow"), b2_scope(), b2_span())),
  )
  assert_true(r2_shape_eq(out.shape, [3, 2]))
  assert_eq(out.row_keys.join(","), "10,20,30")
  assert_true(r2_array_is_rect(out))
  assert_eq(b2_int(b2_arr(out.data[1]).data[0]), 3L)
}

// ======================= 属性 =======================

///|
test "r2 属性:.len 与 .shape" {
  let ctx = b2_ctx()
  ctx.env["b"] = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
    b2_arr_e([b2_i(4), b2_i(5), b2_i(6)]),
  ])
  let len = b2_ok(
    r2_eval_property(ctx, b2_var("b"), "len", b2_span(), b2_scope()),
  )
  assert_eq(b2_int(len), 2L)
  let sh = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("b"), "shape", b2_span(), b2_scope())),
  )
  assert_true(r2_shape_eq(sh.shape, [2]))
  assert_eq(b2_join_ints(b2_int_vals(VArray(sh))), "2,3")
  assert_eq(sh.row_keys.join(","), "1,2")
  assert_eq(sh.source, "shape")
  // 一维 shape 是 {3}。
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_i(2), b2_i(3)])
  let sha = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("a"), "shape", b2_span(), b2_scope())),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(sha))), "3")
  // 非 EVar 基座也可读 .len(对索引得到的行数组取长度)。
  let row_len = b2_ok(
    r2_eval_property(
      ctx,
      EIndex(b2_var("b"), [b2_i(1)], b2_span()),
      "len",
      b2_span(),
      b2_scope(),
    ),
  )
  assert_eq(b2_int(row_len), 3L)
  // 非数组 / 未知属性 → params。
  ctx.env["x"] = VInt(5L)
  let dx = b2_fail(
    r2_eval_property(ctx, b2_var("x"), "len", b2_span(), b2_scope()),
  )
  assert_eq(dx.code, "params")
  assert_true(dx.message.contains("没有数组属性 .len"))
  let da = b2_fail(
    r2_eval_property(ctx, b2_var("a"), "foo", b2_span(), b2_scope()),
  )
  assert_eq(da.code, "params")
  assert_true(da.message.contains("数组没有属性 .foo"))
}

///|
test "r2 属性:.clear 保留尾形/proto、写回 env 且旧副本不变" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
    b2_arr_e([b2_i(4), b2_i(5), b2_i(6)]),
  ])
  // 别名 b 与 a 指向同一个旧 ArrayData。
  ctx.env["b"] = b2_get(ctx, "a")
  let old = b2_arr(b2_get(ctx, "a"))
  let cleared = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("a"), "clear", b2_span(), b2_scope())),
  )
  assert_true(cleared.cleared)
  assert_eq(cleared.data.length(), 0)
  assert_eq(cleared.row_keys.length(), 0)
  assert_true(r2_shape_eq(cleared.shape, [0, 3]))
  assert_eq(cleared.source, "literal")
  assert_true(cleared.proto is Some(VArray(_)))
  // env 中 a 已指向新的清空数组;b 仍是原数组,旧 ArrayData 未被修改。
  let cur = b2_arr(b2_get(ctx, "a"))
  assert_true(cur.cleared)
  assert_true(r2_shape_eq(cur.shape, [0, 3]))
  assert_true(r2_shape_eq(old.shape, [2, 3]))
  assert_eq(old.data.length(), 2)
  assert_eq(b2_int(b2_arr(old.data[1]).data[2]), 6L)
  let bval = b2_arr(b2_get(ctx, "b"))
  assert_eq(b2_int(b2_arr(bval.data[0]).data[0]), 1L)
  assert_eq(bval.data.length(), 2)
  // clear 后 .len=0, .shape=[0,3];继续 clear 仍保留尾形。
  assert_eq(b2_int(b2_ok(r2_eval_property(ctx, b2_var("a"), "len", b2_span(), b2_scope()))), 0L)
  let sh = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("a"), "shape", b2_span(), b2_scope())),
  )
  assert_eq(b2_join_ints(b2_int_vals(VArray(sh))), "0,3")
  let cleared2 = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("a"), "clear", b2_span(), b2_scope())),
  )
  assert_true(r2_shape_eq(cleared2.shape, [0, 3]))
  // 用 clear 保留的尾形 + proto 与旧数据拼接,可恢复同形数组(clear 可撤销依据之一)。
  let restored = b2_arr(
    b2_ok(
      b2_some(
        r2_try_array_binop(
          ctx,
          "+",
          VArray(cleared2),
          VArray(old),
          b2_span(),
        ),
      ),
    ),
  )
  assert_true(r2_shape_eq(restored.shape, [2, 3]))
  assert_eq(restored.row_keys.join(","), "1,2")
  assert_eq(b2_int(b2_arr(restored.data[1]).data[2]), 6L)
  assert_true(!restored.cleared)
  assert_eq(restored.source, "concat")
}

///|
test "r2 属性:.clear 对测量数组保留单位与类型,并可拼接恢复" {
  let ctx = b2_ctx()
  ctx.env["m"] = b2_eval_lit(ctx, [
    b2_meas_expr(1.0, Some(0.1), "m", 1),
    b2_meas_expr(2.0, Some(0.2), "m", 2),
  ])
  let cleared = b2_arr(
    b2_ok(r2_eval_property(ctx, b2_var("m"), "clear", b2_span(), b2_scope())),
  )
  assert_true(cleared.cleared)
  assert_true(r2_shape_eq(cleared.shape, [0]))
  let proto_m = match cleared.proto {
    Some(v) => b2_meas(v)
    None => abort("clear 应保留 proto")
  }
  let (_, _, u) = m_display(proto_m)
  assert_eq(u, "m")
  // clear 后与新的测量数组拼接:目标单位取 proto 的 m。
  let add = b2_eval_lit(ctx, [
    b2_meas_expr(300.0, None, "cm", 3),
    b2_meas_expr(4.0, None, "m", 4),
  ])
  let r = b2_arr(
    b2_ok(
      b2_some(
        r2_try_array_binop(ctx, "+", VArray(cleared), add, b2_span()),
      ),
    ),
  )
  assert_eq(r.data.length(), 2)
  assert_true(r2_shape_eq(r.shape, [2]))
  let (c0, _, u0) = m_display(b2_meas(r.data[0]))
  assert_true(b2_near(c0, 3.0, 1.0e-12))
  assert_eq(u0, "m")
  let (c1, _, u1) = m_display(b2_meas(r.data[1]))
  assert_true(b2_near(c1, 4.0, 1.0e-12))
  assert_eq(u1, "m")
}

///|
test "r2 属性:.clear 拒绝非裸变量、局部绑定、非数组与未知变量" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_i(2)])
  ctx.env["x"] = VInt(5L)
  // 非裸 EVar(索引结果)不可 clear。
  let d1 = b2_fail(
    r2_eval_property(
      ctx,
      EIndex(b2_var("a"), [b2_i(1)], b2_span()),
      "clear",
      b2_span(),
      b2_scope(),
    ),
  )
  assert_eq(d1.code, "params")
  assert_true(d1.message.contains(".clear 只能作用于裸变量名"))
  // 局部/形参绑定遮蔽全局变量时不可穿透 clear。
  let scope : Map[String, Value] = Map([])
  scope["a"] = VArray(b2_arr(b2_get(ctx, "a")))
  let d2 = b2_fail(
    r2_eval_property(ctx, b2_var("a"), "clear", b2_span(), scope),
  )
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("局部绑定"))
  let a_after = b2_arr(b2_get(ctx, "a"))
  assert_eq(a_after.data.length(), 2)
  assert_true(!a_after.cleared)
  // 非数组成员不可 clear。
  let d3 = b2_fail(
    r2_eval_property(ctx, b2_var("x"), "clear", b2_span(), b2_scope()),
  )
  assert_eq(d3.code, "params")
  assert_true(d3.message.contains("只有数组变量可以 clear"))
  // 未赋值的名字不可 clear。
  let d4 = b2_fail(
    r2_eval_property(ctx, b2_var("nope"), "clear", b2_span(), b2_scope()),
  )
  assert_eq(d4.code, "params")
  assert_true(d4.message.contains("不是已赋值的数组变量"))
  // 只在 scope 中绑定的数组(不在 env)不可 clear。
  let scope2 : Map[String, Value] = Map([])
  scope2["local"] = r2_mk_array([VInt(1L)], [1], ["1"], "literal", false, Some(VInt(1L)))
  let d5 = b2_fail(
    r2_eval_property(ctx, b2_var("local"), "clear", b2_span(), scope2),
  )
  assert_eq(d5.code, "params")
  assert_true(ctx.env.get("local") is None)
}

// ======================= 迭代器与 each =======================

///|
test "r2 迭代:范围求值、步长、可复用快照且不写 env" {
  let ctx = b2_ctx()
  let it = r2_eval_iter(
    ctx,
    "n",
    ERange(b2_i(1), b2_i(4), None, b2_span()),
    b2_span(),
    b2_scope(),
  )
  let state = match it {
    Ok(VIter(s)) => s
    Ok(_) => abort("期望 VIter")
    Err(d) => abort(d.message)
  }
  assert_eq(state.name, "n")
  assert_eq(state.source, "range")
  assert_eq(state.items.length(), 4)
  assert_eq(b2_int(state.items[0].value), 1L)
  assert_eq(b2_int(state.items[3].value), 4L)
  assert_eq(state.items[0].key, "1")
  assert_eq(state.items[3].key, "4")
  assert_eq(state.items[0].position, 1)
  assert_eq(state.items[3].position, 4)
  assert_true(ctx.env.get("n") is None)
  // 带步长 1..7 step 2 → 1,3,5,7;键为数值文本。
  let step = match r2_eval_iter(
    ctx,
    "k",
    ERange(b2_i(1), b2_i(7), Some(b2_i(2)), b2_span()),
    b2_span(),
    b2_scope(),
  ) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(step.items.length(), 4)
  assert_eq(b2_int(step.items[1].value), 3L)
  assert_eq(step.items[1].key, "3")
  // 负步长 5..1 step -1。
  let neg = match r2_eval_iter(
    ctx,
    "k",
    ERange(b2_i(5), b2_i(1), Some(b2_i(-1)), b2_span()),
    b2_span(),
    b2_scope(),
  ) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(b2_int(neg.items[0].value), 5L)
  assert_eq(b2_int(neg.items[4].value), 1L)
  assert_eq(neg.items[0].key, "5")
}

///|
test "r2 迭代:数组成员、筛选键保留、VSeq、VIter 复制" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(10), b2_i(20), b2_i(30)])
  let it = match r2_eval_iter(ctx, "v", b2_var("a"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(it.source, "literal")
  assert_eq(it.items.length(), 3)
  assert_eq(b2_int(it.items[0].value), 10L)
  assert_eq(it.items[0].key, "1")
  assert_eq(it.items[2].key, "3")
  // 筛选结果保留原键:data [10,30], keys ["2","4"]。
  let filtered = r2_mk_array(
    [VInt(10L), VInt(30L)],
    [2],
    ["2", "4"],
    "literal",
    false,
    Some(VInt(10L)),
  )
  ctx.env["f"] = filtered
  let fit = match r2_eval_iter(ctx, "v", b2_var("f"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(fit.items[0].key, "2")
  assert_eq(fit.items[1].key, "4")
  assert_eq(b2_int(fit.items[0].value), 10L)
  assert_eq(fit.items[0].position, 1)
  assert_eq(fit.items[1].position, 2)
  // VSeq → keys "1"..,source "seq"。
  ctx.env["s"] = VSeq([VInt(7L), VInt(8L)])
  let sit = match r2_eval_iter(ctx, "v", b2_var("s"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(sit.source, "seq")
  assert_eq(sit.items[0].key, "1")
  assert_eq(sit.items[1].key, "2")
  // 已有 VIter 再迭代:复制快照,源/键保留,改 name。
  let items : Array[IterItem] = [
    { value: VInt(100L), key: "k1", position: 1 },
    { value: VInt(200L), key: "k2", position: 2 },
  ]
  ctx.env["it"] = VIter({ name: "i", items: items, source: "custom" })
  let cit = match r2_eval_iter(ctx, "j", b2_var("it"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(cit.name, "j")
  assert_eq(cit.source, "custom")
  assert_eq(cit.items.length(), 2)
  assert_eq(cit.items[1].key, "k2")
}

///|
test "r2 迭代:保留名/非法变量名与非法集合诊断" {
  let ctx = b2_ctx()
  let r = ERange(b2_i(1), b2_i(3), None, b2_span())
  for bad in ["in", "true", "false", "each", "pi", "and", "not", "xor", "table", ""] {
    let d = b2_fail(r2_eval_iter(ctx, bad, r, b2_span(), b2_scope()))
    assert_eq(d.code, "params")
    assert_true(d.message.contains("保留名"))
  }
  let d2 = b2_fail(r2_eval_iter(ctx, "n", b2_i(3), b2_span(), b2_scope()))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("迭代集合必须是范围、数组、序列、表格或迭代器"))
  assert_true(d2.message.contains("得到 int"))
}

///|
test "r2 each:两参 each[a[n]^2, n in 1..4] 返回 VArray 且可复用" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_i(2), b2_i(3), b2_i(4)])
  let it = b2_ok(
    r2_eval_iter(
      ctx,
      "n",
      ERange(b2_i(1), b2_i(4), None, b2_span()),
      b2_span(),
      b2_scope(),
    ),
  )
  let body = EBinop(
    "^",
    EIndex(b2_var("a"), [b2_var("n")], b2_span()),
    b2_i(2),
    b2_span(),
  )
  let scope = b2_scope()
  let r1 = b2_arr(b2_ok(r2_eval_each_iter(ctx, body, it, b2_span(), scope)))
  assert_eq(b2_join_ints(b2_int_vals(VArray(r1))), "1,4,9,16")
  assert_true(r2_shape_eq(r1.shape, [4]))
  assert_eq(r1.row_keys.join(","), "1,2,3,4")
  assert_eq(r1.source, "each")
  assert_true(!r1.cleared)
  assert_eq(b2_proto_int(r1.proto), 1L)
  assert_eq(ctx.serial, 4)
  // 结果可被 .len/.shape/索引使用。
  ctx.env["r"] = VArray(r1)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "r", [b2_i(3)]))), 9L)
  assert_eq(b2_int(b2_ok(r2_eval_property(ctx, b2_var("r"), "len", b2_span(), b2_scope()))), 4L)
  // 迭代器不消耗:再次 each 结果相同,item 快照不变。
  let r2v = b2_arr(b2_ok(r2_eval_each_iter(ctx, body, it, b2_span(), scope)))
  assert_eq(b2_join_ints(b2_int_vals(VArray(r2v))), "1,4,9,16")
  let st = match it {
    VIter(s) => s
    _ => abort("期望 VIter")
  }
  assert_eq(st.items.length(), 4)
  assert_eq(b2_int(st.items[0].value), 1L)
  // 局部绑定不泄漏、不写 env、scope 不被污染、索引栈清空。
  assert_true(ctx.env.get("n") is None)
  assert_eq(scope.length(), 0)
  assert_eq(ctx.indexes.length(), 0)
  let d = b2_fail(eval_expr(ctx, b2_var("n"), b2_scope()))
  assert_eq(d.code, "undefined")
  assert_eq(ctx.serial, 8)
}

///|
test "r2 each:数组/筛选迭代保留原行键,position 重排" {
  let ctx = b2_ctx()
  let data = r2_mk_array(
    [VInt(10L), VInt(30L)],
    [2],
    ["2", "4"],
    "literal",
    false,
    Some(VInt(10L)),
  )
  ctx.env["f"] = data
  let it = b2_ok(r2_eval_iter(ctx, "v", b2_var("f"), b2_span(), b2_scope()))
  let body = EBinop("*", b2_var("v"), b2_i(2), b2_span())
  let out = b2_arr(b2_ok(r2_eval_each_iter(ctx, body, it, b2_span(), b2_scope())))
  assert_eq(b2_join_ints(b2_int_vals(VArray(out))), "20,60")
  assert_eq(out.row_keys.join(","), "2,4")
  assert_true(r2_shape_eq(out.shape, [2]))
  // 位置索引按新首轴;原行键保留作对齐。
  ctx.env["out"] = VArray(out)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "out", [b2_i(1)]))), 20L)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "out", [b2_i(2)]))), 60L)
}

///|
test "r2 each:缺测原样传播、保留位置,且不跳过" {
  let ctx = b2_ctx()
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(3)])
  let it = b2_ok(r2_eval_iter(ctx, "v", b2_var("a"), b2_span(), b2_scope()))
  let out = b2_arr(b2_ok(r2_eval_each_iter(ctx, b2_var("v"), it, b2_span(), b2_scope())))
  assert_eq(out.data.length(), 3)
  assert_true(out.data[1] is VMissing)
  assert_eq(b2_int(out.data[0]), 1L)
  assert_eq(b2_int(out.data[2]), 3L)
  assert_eq(out.row_keys.join(","), "1,2,3")
  assert_eq(b2_proto_int(out.proto), 1L)
}

///|
test "r2 each:每轮 serial 递增使测量源独立" {
  let ctx = b2_ctx()
  let it = b2_ok(
    r2_eval_iter(
      ctx,
      "n",
      ERange(b2_i(1), b2_i(3), None, b2_span()),
      b2_span(),
      b2_scope(),
    ),
  )
  // 体内直接新建带误差的测量量:源 id 含节点号与 serial。
  let body = EMeasure(
    1.0,
    Some(0.1),
    "1",
    "0.1",
    [{ name: "m", power: 1 }],
    b2_sp(2, 1, 5),
    7,
  )
  let out = b2_arr(b2_ok(r2_eval_each_iter(ctx, body, it, b2_span(), b2_scope())))
  assert_eq(out.data.length(), 3)
  let ids : Array[String] = []
  for e in out.data {
    let srcs = measure_sources(b2_meas(e))
    assert_eq(srcs.length(), 1)
    ids.push(srcs[0].0)
  }
  assert_eq(ids[0], "t:L2:n7@1")
  assert_eq(ids[1], "t:L2:n7@2")
  assert_eq(ids[2], "t:L2:n7@3")
  assert_eq(ctx.serial, 3)
  assert_eq(ctx.indexes.length(), 0)
}

///|
test "r2 each:体内错误带项/行键且清理索引栈" {
  let ctx = b2_ctx()
  let it = b2_ok(
    r2_eval_iter(
      ctx,
      "n",
      ERange(b2_i(1), b2_i(3), None, b2_span()),
      b2_span(),
      b2_scope(),
    ),
  )
  // n=2 时 a[n] 越界(a 长度 1)。
  ctx.env["a"] = b2_eval_lit(ctx, [b2_i(5)])
  let body = EIndex(b2_var("a"), [b2_var("n")], b2_span())
  let d = b2_fail(r2_eval_each_iter(ctx, body, it, b2_span(), b2_scope()))
  assert_eq(d.code, "domain")
  assert_true(d.message.contains("位置 2"))
  assert_true(d.hint.contains("第 2 项(行键 2)"))
  // 出错后索引栈必须已弹出,serial 已递增到出错轮次。
  assert_eq(ctx.indexes.length(), 0)
  assert_eq(ctx.serial, 2)
  // 非迭代器实参。
  let d2 = b2_fail(r2_eval_each_iter(ctx, b2_var("n"), VInt(1L), b2_span(), b2_scope()))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("必须是迭代器"))
}

///|
test "r2 each:旧三参 VSeq 结果与 r2 两参互不干扰" {
  let ctx = b2_ctx()
  // 旧 eval_each 三参仍返回 VSeq;r2_try_array_binop 不对其生效(None)。
  let old = b2_ok(
    eval_each(
      ctx,
      [EBinop("^", b2_var("i"), b2_i(2), b2_span()), b2_var("i"), b2_i(3)],
      b2_span(),
      b2_scope(),
    ),
  )
  guard old is VSeq(items) else { abort("旧 each 应返回 VSeq") }
  assert_eq(items.length(), 3)
  assert_eq(b2_int(items[0]), 1L)
  assert_eq(b2_int(items[2]), 9L)
  // 旧 VSeq+VSeq / VSeq+标量 / 一元负号都不被本模块接管(返回 None)。
  assert_true(r2_try_array_binop(ctx, "+", old, old, b2_span()) is None)
  assert_true(
    r2_try_array_binop(ctx, "+", old, VInt(1L), b2_span()) is None,
  )
  assert_true(r2_try_array_neg(ctx, old, b2_span()) is None)
}

// ======================= 拼接 =======================

///|
test "r2 拼接:{1 m}+{20 cm} 沿首轴拼接并统一到 m" {
  let ctx = b2_ctx()
  let left = b2_eval_lit(ctx, [b2_meas_expr(1.0, Some(0.1), "m", 1)])
  let right = b2_eval_lit(ctx, [b2_meas_expr(20.0, Some(2.0), "cm", 2)])
  let r = b2_arr(
    b2_ok(b2_some(r2_try_array_binop(ctx, "+", left, right, b2_span()))),
  )
  assert_eq(r.data.length(), 2)
  assert_true(r2_shape_eq(r.shape, [2]))
  assert_eq(r.row_keys.join(","), "1,2")
  assert_eq(r.source, "concat")
  assert_true(!r.cleared)
  let (c0, s0, u0) = m_display(b2_meas(r.data[0]))
  assert_true(b2_near(c0, 1.0, 1.0e-12))
  assert_true(b2_near(s0, 0.1, 1.0e-12))
  assert_eq(u0, "m")
  let (c1, s1, u1) = m_display(b2_meas(r.data[1]))
  assert_true(b2_near(c1, 0.2, 1.0e-12))
  assert_true(b2_near(s1, 0.02, 1.0e-12))
  assert_eq(u1, "m")
  // 测量源保留并换算到显示单位。
  let src0 = measure_sources(b2_meas(r.data[0]))
  let src1 = measure_sources(b2_meas(r.data[1]))
  assert_eq(src0.length(), 1)
  assert_eq(src1.length(), 1)
  assert_eq(src0[0].0, "t:L1:n1")
  assert_eq(src1[0].0, "t:L1:n2")
  assert_true(b2_near(src1[0].1, 0.02, 1.0e-12))
  assert_true(r2_array_is_rect(r))
}

///|
test "r2 拼接:不齐尾形、量纲不兼容、类型不兼容诊断" {
  let ctx = b2_ctx()
  // 尾部形状不一致:{{1,2}} + {{3,4,5}}
  let l2 = b2_eval_lit(ctx, [b2_arr_e([b2_i(1), b2_i(2)])])
  let r2v = b2_eval_lit(ctx, [b2_arr_e([b2_i(3), b2_i(4), b2_i(5)])])
  let d = b2_some_fail(r2_try_array_binop(ctx, "+", l2, r2v, b2_span()))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("尾部形状一致"))
  assert_true(d.message.contains("左侧尾部 [2]"))
  assert_true(d.message.contains("右侧尾部 [3]"))
  // 秩不一致:一维空数组 + 二维。
  let e1 = b2_eval_lit(ctx, [])
  let m2 = b2_eval_lit(ctx, [b2_arr_e([b2_i(1), b2_i(2)])])
  let dr = b2_some_fail(r2_try_array_binop(ctx, "+", e1, m2, b2_span()))
  assert_eq(dr.code, "params")
  assert_true(dr.message.contains("尾部形状一致"))
  // 量纲不兼容:{1 m}+{2 s}
  let mm = b2_eval_lit(ctx, [b2_meas_expr(1.0, None, "m", 1)])
  let ss = b2_eval_lit(ctx, [b2_meas_expr(2.0, None, "s", 2)])
  let dd = b2_some_fail(r2_try_array_binop(ctx, "+", mm, ss, b2_span()))
  assert_eq(dd.code, "dimension")
  assert_true(dd.message.contains("量纲"))
  // 纯数与带单位混合:{1}+{2 m} → dimension
  let num = b2_eval_lit(ctx, [b2_i(1)])
  let dm = b2_some_fail(r2_try_array_binop(ctx, "+", num, mm, b2_span()))
  assert_eq(dm.code, "dimension")
  assert_true(dm.message.contains("类型兼容"))
  // bool 与 number:{true}+{1} → params
  let bl = b2_eval_lit(ctx, [b2_bool(true)])
  let db = b2_some_fail(r2_try_array_binop(ctx, "+", bl, num, b2_span()))
  assert_eq(db.code, "params")
  assert_true(db.message.contains("类型兼容"))
  // 1D bool 数组自身可拼接;bool+bool 类型兼容。
  let bb = b2_eval_lit(ctx, [b2_bool(false)])
  let ok = b2_arr(
    b2_ok(b2_some(r2_try_array_binop(ctx, "+", bl, bb, b2_span()))),
  )
  assert_eq(ok.data.length(), 2)
  assert_true(ok.data[0] is VBool(true))
}

///|
test "r2 拼接:缺测占位、空数组与 2D 行拼接" {
  let ctx = b2_ctx()
  // {1 m, _} + {20 cm} → 缺测保留位置,右元素换算为 0.2 m。
  let left = b2_eval_lit(ctx, [b2_meas_expr(1.0, None, "m", 1), b2_missing()])
  let right = b2_eval_lit(ctx, [b2_meas_expr(20.0, None, "cm", 2)])
  let r = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", left, right, b2_span()))))
  assert_eq(r.data.length(), 3)
  assert_true(r.data[1] is VMissing)
  assert_eq(r.row_keys.join(","), "1,2,3")
  let (c2, _, u2) = m_display(b2_meas(r.data[2]))
  assert_true(b2_near(c2, 0.2, 1.0e-12))
  assert_eq(u2, "m")
  // 空字面量 + {1,2} → 用右侧数据与 proto;keys 重新连续。
  let empty = b2_eval_lit(ctx, [])
  let nums = b2_eval_lit(ctx, [b2_i(1), b2_i(2)])
  let er = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", empty, nums, b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(er))), "1,2")
  assert_eq(er.row_keys.join(","), "1,2")
  assert_eq(er.source, "concat")
  assert_eq(b2_proto_int(er.proto), 1L)
  // 2D + 2D 沿首轴追加行(不是逐项相加)。
  let m = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2)]),
    b2_arr_e([b2_i(3), b2_i(4)]),
  ])
  let n = b2_eval_lit(ctx, [b2_arr_e([b2_i(5), b2_i(6)])])
  let mn = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", m, n, b2_span()))))
  assert_true(r2_shape_eq(mn.shape, [3, 2]))
  assert_eq(mn.row_keys.join(","), "1,2,3")
  assert_eq(b2_int(b2_arr(mn.data[2]).data[0]), 5L)
  assert_eq(b2_int(b2_arr(mn.data[2]).data[1]), 6L)
  assert_eq(b2_int(b2_arr(mn.data[0]).data[0]), 1L)
  // 2D 测量行拼接:两行都换算到左侧首测量单位 m。
  let ml = b2_eval_lit(ctx, [
    b2_arr_e([b2_meas_expr(1.0, None, "m", 1), b2_meas_expr(2.0, None, "m", 2)]),
  ])
  let mr = b2_eval_lit(ctx, [
    b2_arr_e([b2_meas_expr(30.0, None, "cm", 3), b2_meas_expr(400.0, None, "cm", 4)]),
  ])
  let mm = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", ml, mr, b2_span()))))
  assert_true(r2_shape_eq(mm.shape, [2, 2]))
  let row1 = b2_arr(mm.data[1])
  let (c0, _, u0) = m_display(b2_meas(row1.data[0]))
  assert_true(b2_near(c0, 0.3, 1.0e-12))
  assert_eq(u0, "m")
  let (c1, _, u1) = m_display(b2_meas(row1.data[1]))
  assert_true(b2_near(c1, 4.0, 1.0e-12))
  assert_eq(u1, "m")
}

// ======================= 广播 / 逐项运算 / 负号 =======================

///|
test "r2 运算:数组与标量广播 +,-,*,/,^" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [b2_i(1), b2_i(2), b2_i(3)])
  let plus = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", a, VInt(10L), b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(plus))), "11,12,13")
  assert_eq(plus.row_keys.join(","), "1,2,3")
  assert_true(r2_shape_eq(plus.shape, [3]))
  assert_eq(plus.source, "literal")
  assert_true(!plus.cleared)
  assert_eq(b2_proto_int(plus.proto), 11L)
  let minus = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "-", VInt(10L), a, b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(minus))), "9,8,7")
  let times = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "*", a, VInt(2L), b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(times))), "2,4,6")
  let div = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "/", a, VInt(2L), b2_span()))))
  assert_true(b2_near(b2_real(div.data[0]), 0.5, 1.0e-12))
  assert_true(b2_near(b2_real(div.data[1]), 1.0, 1.0e-12))
  assert_true(b2_near(b2_real(div.data[2]), 1.5, 1.0e-12))
  let pow = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "^", a, VInt(2L), b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(pow))), "1,4,9")
  // 非数组一侧不触发本钩子(旧 VSeq 逐项规则保留)。
  assert_true(r2_try_array_binop(ctx, "+", VInt(1L), VInt(2L), b2_span()) is None)
  assert_true(
    r2_try_array_binop(
      ctx,
      "+",
      VSeq([VInt(1L), VInt(2L)]),
      VSeq([VInt(3L), VInt(4L)]),
      b2_span(),
    ) is None,
  )
  assert_true(r2_try_array_binop(ctx, "+", VInt(1L), VSeq([VInt(2L)]), b2_span()) is None)
}

///|
test "r2 运算:缺测传播保留形状;整数/实数/布尔类型兼容" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(3)])
  let t = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "*", a, VInt(2L), b2_span()))))
  assert_eq(t.data.length(), 3)
  assert_eq(b2_int(t.data[0]), 2L)
  assert_true(t.data[1] is VMissing)
  assert_eq(b2_int(t.data[2]), 6L)
  assert_true(r2_shape_eq(t.shape, [3]))
  assert_eq(t.row_keys.join(","), "1,2,3")
  // 缺测标量广播 → 全缺测但保留形状/键。
  let allm = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", a, VMissing, b2_span()))))
  assert_eq(allm.data.length(), 3)
  assert_true(allm.data[0] is VMissing)
  assert_true(allm.data[2] is VMissing)
  assert_true(r2_shape_eq(allm.shape, [3]))
  // 数组元素布尔 → params(不静默当 0)。
  let bl = b2_eval_lit(ctx, [b2_bool(true)])
  let d = b2_some_fail(r2_try_array_binop(ctx, "+", bl, VInt(1L), b2_span()))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("不能参与"))
  // 数组 + 布尔标量 → params。
  let d2 = b2_some_fail(r2_try_array_binop(ctx, "+", a, VBool(true), b2_span()))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("数组不能与 bool"))
  // 实数数组 + 整数 → 实数结果。
  let re = b2_eval_lit(ctx, [ELitReal(1.5, "1.5", b2_span()), ELitReal(2.5, "2.5", b2_span())])
  let rr = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", re, VInt(1L), b2_span()))))
  assert_true(b2_near(b2_real(rr.data[0]), 2.5, 1.0e-12))
  assert_true(b2_near(b2_real(rr.data[1]), 3.5, 1.0e-12))
}

///|
test "r2 运算:同形数组逐项与形状不匹配诊断" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [b2_i(1), b2_i(2), b2_i(3)])
  let b = b2_eval_lit(ctx, [b2_i(10), b2_i(20), b2_i(30)])
  let diff = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "-", a, b, b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(diff))), "-9,-18,-27")
  assert_true(r2_shape_eq(diff.shape, [3]))
  let prod = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "*", a, b, b2_span()))))
  assert_eq(b2_join_ints(b2_int_vals(VArray(prod))), "10,40,90")
  // 形状不匹配(长度 3 vs 2)→ params;但 + 会先走拼接(因此这里用 -)。
  let c = b2_eval_lit(ctx, [b2_i(1), b2_i(2)])
  let d = b2_some_fail(r2_try_array_binop(ctx, "-", a, c, b2_span()))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("数组形状不匹配"))
  assert_true(d.message.contains("[3]"))
  assert_true(d.message.contains("[2]"))
  // 2D 同形逐项:{{1,2},{3,4}} * {{10,20},{30,40}}
  let m = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2)]),
    b2_arr_e([b2_i(3), b2_i(4)]),
  ])
  let n = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(10), b2_i(20)]),
    b2_arr_e([b2_i(30), b2_i(40)]),
  ])
  let p = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "*", m, n, b2_span()))))
  assert_true(r2_shape_eq(p.shape, [2, 2]))
  assert_true(r2_array_is_rect(p))
  let p1 = b2_arr(p.data[1])
  assert_eq(b2_int(p1.data[0]), 90L)
  assert_eq(b2_int(p1.data[1]), 160L)
  // 2D + 标量广播:{{1,2},{3,4}} + 5 → {{6,7},{8,9}}。
  let bcast = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "+", m, VInt(5L), b2_span()))))
  assert_true(r2_shape_eq(bcast.shape, [2, 2]))
  assert_eq(b2_int(b2_arr(bcast.data[1]).data[1]), 9L)
  // 2D 形状不匹配:[[2,2]] - [[2,3]]
  let w = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2), b2_i(3)]),
    b2_arr_e([b2_i(4), b2_i(5), b2_i(6)]),
  ])
  let d2 = b2_some_fail(r2_try_array_binop(ctx, "-", m, w, b2_span()))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("[2, 2]"))
  assert_true(d2.message.contains("[2, 3]"))
}

///|
test "r2 运算:测量数组广播保留单位/源,并支持与兼容数组逐项" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [
    b2_meas_expr(1.0, Some(0.1), "m", 1),
    b2_meas_expr(2.0, Some(0.2), "m", 2),
  ])
  let doubled = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "*", a, VInt(2L), b2_span()))))
  assert_eq(doubled.data.length(), 2)
  let (c0, s0, u0) = m_display(b2_meas(doubled.data[0]))
  assert_true(b2_near(c0, 2.0, 1.0e-12))
  assert_true(b2_near(s0, 0.2, 1.0e-12))
  assert_eq(u0, "m")
  assert_eq(measure_sources(b2_meas(doubled.data[0]))[0].0, "t:L1:n1")
  let (c1, _, u1) = m_display(b2_meas(doubled.data[1]))
  assert_true(b2_near(c1, 4.0, 1.0e-12))
  assert_eq(u1, "m")
  // 与标量 2 (无单位) 相加 → 量纲不兼容(dimension)。
  let d = b2_some_fail(r2_try_array_binop(ctx, "+", a, VInt(2L), b2_span()))
  assert_eq(d.code, "dimension")
  // 同形测量数组相减:m - cm 自动换算到左侧单位。
  let b = b2_eval_lit(ctx, [
    b2_meas_expr(20.0, None, "cm", 3),
    b2_meas_expr(300.0, None, "cm", 4),
  ])
  let diff = b2_arr(b2_ok(b2_some(r2_try_array_binop(ctx, "-", a, b, b2_span()))))
  let (d0, _, du0) = m_display(b2_meas(diff.data[0]))
  assert_true(b2_near(d0, 0.8, 1.0e-12))
  assert_eq(du0, "m")
  let (d1, _, du1) = m_display(b2_meas(diff.data[1]))
  assert_true(b2_near(d1, -1.0, 1.0e-12))
  assert_eq(du1, "m")
}

///|
test "r2 运算:一元负号逐项/嵌套/缺测,旧 VSeq 返回 None" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [b2_i(1), b2_missing(), b2_i(-3)])
  let neg = b2_arr(b2_ok(b2_some(r2_try_array_neg(ctx, a, b2_span()))))
  assert_eq(b2_int(neg.data[0]), -1L)
  assert_true(neg.data[1] is VMissing)
  assert_eq(b2_int(neg.data[2]), 3L)
  assert_true(r2_shape_eq(neg.shape, [3]))
  assert_eq(neg.row_keys.join(","), "1,2,3")
  assert_eq(neg.source, "literal")
  // 2D 嵌套取负。
  let m = b2_eval_lit(ctx, [
    b2_arr_e([b2_i(1), b2_i(2)]),
    b2_arr_e([b2_i(3), b2_i(4)]),
  ])
  let nm = b2_arr(b2_ok(b2_some(r2_try_array_neg(ctx, m, b2_span()))))
  assert_true(r2_shape_eq(nm.shape, [2, 2]))
  assert_eq(b2_int(b2_arr(nm.data[0]).data[0]), -1L)
  assert_eq(b2_int(b2_arr(nm.data[1]).data[1]), -4L)
  // 测量取负保留单位与源。
  let mm = b2_eval_lit(ctx, [b2_meas_expr(2.0, Some(0.1), "m", 1)])
  let nmm = b2_arr(b2_ok(b2_some(r2_try_array_neg(ctx, mm, b2_span()))))
  let (c, s, u) = m_display(b2_meas(nmm.data[0]))
  assert_true(b2_near(c, -2.0, 1.0e-12))
  assert_true(b2_near(s, 0.1, 1.0e-12))
  assert_eq(u, "m")
  assert_eq(measure_sources(b2_meas(nmm.data[0]))[0].0, "t:L1:n1")
  // 旧 VSeq:本钩子返回 None,旧 neg_vals 仍可逐项。
  assert_true(r2_try_array_neg(ctx, VSeq([VInt(1L)]), b2_span()) is None)
  let old = b2_ok(neg_vals(ctx, VSeq([VInt(2L), VInt(3L)]), b2_span()))
  guard old is VSeq(items) else { abort("旧 neg_vals 应保持 VSeq") }
  assert_eq(b2_int(items[0]), -2L)
  assert_eq(b2_int(items[1]), -3L)
  // 布尔元素 → params。
  let bl = b2_eval_lit(ctx, [b2_bool(true)])
  let d = b2_some_fail(r2_try_array_neg(ctx, bl, b2_span()))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("不能取一元负号"))
  // 非数组 → None。
  assert_true(r2_try_array_neg(ctx, VInt(3L), b2_span()) is None)
}

// ======================= 解索引 / 表格索引 / 辅助 =======================

///|
test "r2 解索引:VSolution 裸变量名取分量" {
  let ctx = b2_ctx()
  let vars : Array[SolutionVar] = [
    { name: "x", value: VInt(2L), state: "unique" },
    { name: "y", value: VReal(1.0), state: "unique" },
  ]
  let sol : SolutionData = {
    kind: "unique",
    vars: vars,
    free_vars: [],
    residual: None,
    iterations: 0,
    message: "",
  }
  ctx.env["s"] = VSolution(sol)
  assert_eq(b2_int(b2_ok(b2_idx(ctx, "s", [b2_var("x")]))), 2L)
  assert_true(b2_near(b2_real(b2_ok(b2_idx(ctx, "s", [b2_var("y")]))), 1.0, 1.0e-12))
  // 插值变量名错误 → params。
  let d = b2_fail(b2_idx(ctx, "s", [b2_var("z")]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("解中没有变量 \"z\""))
  // 非裸变量名 / 多下标 → params。
  let d2 = b2_fail(b2_idx(ctx, "s", [b2_i(1)]))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("需要变量名"))
  let d3 = b2_fail(b2_idx(ctx, "s", [b2_var("x"), b2_var("y")]))
  assert_eq(d3.code, "params")
}

///|
fn b2_cell(v : Value?) -> TableCell {
  match v {
    Some(x) => { state: DSValid, value: Some(x), reason: "" }
    None => { state: DSMissing, value: None, reason: "缺测" }
  }
}

///|
fn b2_table() -> TableData {
  let xs : Array[TableCell] = [
    b2_cell(Some(VInt(10L))),
    b2_cell(Some(VInt(20L))),
    b2_cell(Some(VInt(30L))),
  ]
  let ys : Array[TableCell] = [
    b2_cell(Some(VInt(1L))),
    b2_cell(None),
    b2_cell(Some(VInt(3L))),
  ]
  // 第三列带"未选中但保留原值"的单元格:索引应取回原值。
  let zs : Array[TableCell] = [
    { state: DSUnselected, value: Some(VInt(7L)), reason: "未满足约束" },
    { state: DSHidden, value: Some(VInt(8L)), reason: "隐藏只影响显示" },
    b2_cell(Some(VInt(9L))),
  ]
  let cols : Array[TableColumn] = [
    { key: "c1", name: "x", source: "x", constraint: "", unit: "", hidden: false, cells: xs },
    { key: "c2", name: "y", source: "y", constraint: "", unit: "", hidden: false, cells: ys },
    { key: "c3", name: "z", source: "z", constraint: "", unit: "", hidden: false, cells: zs },
  ]
  let keys : Array[String] = ["r1", "r2", "r3"]
  { domain_name: "n", columns: cols, row_keys: keys }
}

///|
test "r2 表格索引:按列名/列位置取列向量,保留 row_keys/原值与缺测" {
  let ctx = b2_ctx()
  ctx.env["t"] = VTable(b2_table())
  let x = b2_arr(b2_ok(b2_idx(ctx, "t", [b2_var("x")])))
  assert_eq(b2_join_ints(b2_int_vals(VArray(x))), "10,20,30")
  assert_eq(x.row_keys.join(","), "r1,r2,r3")
  assert_true(r2_shape_eq(x.shape, [3]))
  assert_eq(x.source, "table")
  let y = b2_arr(b2_ok(b2_idx(ctx, "t", [b2_var("y")])))
  assert_eq(y.data.length(), 3)
  assert_eq(b2_int(y.data[0]), 1L)
  assert_true(y.data[1] is VMissing)
  assert_eq(b2_int(y.data[2]), 3L)
  assert_eq(y.row_keys.join(","), "r1,r2,r3")
  // 列位置 1 起:2 → y。
  let by_pos = b2_arr(b2_ok(b2_idx(ctx, "t", [b2_i(2)])))
  assert_true(by_pos.data[1] is VMissing)
  // 未选中/隐藏格保留原值。
  let z = b2_arr(b2_ok(b2_idx(ctx, "t", [b2_var("z")])))
  assert_eq(b2_int(z.data[0]), 7L)
  assert_eq(b2_int(z.data[1]), 8L)
  assert_eq(b2_int(z.data[2]), 9L)
  // 未知列名/列位置越界/多下标 → params。
  let d = b2_fail(b2_idx(ctx, "t", [b2_var("nope")]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("表格没有列 \"nope\""))
  let d2 = b2_fail(b2_idx(ctx, "t", [b2_i(4)]))
  assert_eq(d2.code, "domain")
  let d3 = b2_fail(b2_idx(ctx, "t", [b2_i(1), b2_i(2)]))
  assert_eq(d3.code, "params")
  assert_true(d3.message.contains("只支持一个列名或列位置"))
}

///|
test "r2 表格迭代:行键稳定、当前值取首列,each 保留行键" {
  let ctx = b2_ctx()
  ctx.env["t"] = VTable(b2_table())
  let it = match r2_eval_iter(ctx, "n", b2_var("t"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_eq(it.name, "n")
  assert_eq(it.source, "table")
  assert_eq(it.items.length(), 3)
  assert_eq(it.items[0].key, "r1")
  assert_eq(it.items[2].key, "r3")
  assert_eq(b2_int(it.items[0].value), 10L)
  assert_eq(it.items[0].position, 1)
  assert_eq(it.items[2].position, 3)
  let out = b2_arr(b2_ok(r2_eval_each_iter(ctx, b2_var("n"), VIter(it), b2_span(), b2_scope())))
  assert_eq(b2_join_ints(b2_int_vals(VArray(out))), "10,20,30")
  assert_eq(out.row_keys.join(","), "r1,r2,r3")
  // 表中缺测首列值成为 VMissing(不伪装成位置)。
  let ys : Array[TableCell] = [
    b2_cell(Some(VInt(1L))),
    b2_cell(None),
    b2_cell(Some(VInt(3L))),
  ]
  let xs2 : Array[TableCell] = [
    b2_cell(Some(VInt(10L))),
    b2_cell(None),
    b2_cell(Some(VInt(30L))),
  ]
  let cols : Array[TableColumn] = [
    { key: "c1", name: "x", source: "x", constraint: "", unit: "", hidden: false, cells: xs2 },
    { key: "c2", name: "y", source: "y", constraint: "", unit: "", hidden: false, cells: ys },
  ]
  let tt : TableData = { domain_name: "n", columns: cols, row_keys: ["r1", "r2", "r3"] }
  ctx.env["tt"] = VTable(tt)
  let it2 = match r2_eval_iter(ctx, "n", b2_var("tt"), b2_span(), b2_scope()) {
    Ok(VIter(s)) => s
    _ => abort("期望 VIter")
  }
  assert_true(it2.items[1].value is VMissing)
  assert_eq(it2.items[1].key, "r2")
}

///|
test "r2 辅助:r2_iter_items / r2_array_shape / r2_array_is_rect" {
  let ctx = b2_ctx()
  let a = b2_eval_lit(ctx, [b2_i(1), b2_i(2)])
  let items = match r2_iter_items(a) {
    Some(it) => it
    None => abort("数组应有迭代项")
  }
  assert_eq(items.length(), 2)
  assert_eq(items[1].key, "2")
  assert_eq(b2_int(items[1].value), 2L)
  assert_true(r2_iter_items(VInt(1L)) is None)
  let sh = match r2_array_shape(a) {
    Some(s) => s
    None => abort("数组应有形状")
  }
  assert_true(r2_shape_eq(sh, [2]))
  // 返回副本:改副本不影响原数组。
  sh[0] = 99
  assert_eq(b2_arr(a).shape[0], 2)
  assert_true(r2_array_shape(VInt(1L)) is None)
  // 形状/数据不自洽 → is_rect false。
  let bad = r2_mk_array([VInt(1L)], [2, 2], ["1", "2"], "literal", false, Some(VInt(1L)))
  assert_true(!r2_array_is_rect(b2_arr(bad)))
  let badkeys = r2_mk_array([VInt(1L), VInt(2L)], [2], ["1"], "literal", false, Some(VInt(1L)))
  assert_true(!r2_array_is_rect(b2_arr(badkeys)))
  let cleared = r2_mk_array([], [0, 3], [], "literal", true, None)
  assert_true(r2_array_is_rect(b2_arr(cleared)))
}
