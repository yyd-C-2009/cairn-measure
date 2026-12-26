// B 负责:数组/数列/迭代器测试。A 的 parser 尚未认识 {…}/->/[…]/. 等语法,
// 这里直接构造 Expr/Value/Ctx 调用钩子做单元验证;A 合入后由 lead 通知 rebase
// 补 run_cells 端到端回归。辅助函数以 b_ 前缀命名,避免与其他测试文件重名。

///|
fn b_span() -> Span {
  { line: 1, col_start: 1, col_end: 2 }
}

///|
fn b_ctx() -> Ctx {
  {
    env: Map([]),
    formulas: Map([]),
    cell: "b",
    serial: 0,
    indexes: [],
    depth: 0,
    path: [],
    r21: r21_empty_state(),
  }
}

///|
fn b_var(n : String) -> Expr {
  EVar(n, b_span())
}

///|
fn b_int(v : Int64) -> Expr {
  ELitInt(v, v.to_string(), b_span())
}

///|
fn b_add(l : Expr, r : Expr) -> Expr {
  EBinop("+", l, r, b_span())
}

///|
fn b_mul(l : Expr, r : Expr) -> Expr {
  EBinop("*", l, r, b_span())
}

///|
fn b_arrow(pat : Expr, body : Expr) -> Expr {
  EBinop("->", pat, body, b_span())
}

///|
fn b_cmp(ops : Array[String], es : Array[Expr]) -> Expr {
  ECompare(es, ops, b_span())
}

///|
fn b_and(l : Expr, r : Expr) -> Expr {
  EBinop("&&", l, r, b_span())
}

///|
fn b_missing() -> Expr {
  EMissing(b_span())
}

///|
fn b_arr(items : Array[Expr]) -> Expr {
  EArray(items, b_span())
}

///|
fn b_call(name : String, args : Array[Expr]) -> Expr {
  ECall(name, args, b_span())
}

///|
fn b_index(base : Expr, args : Array[Expr]) -> Expr {
  EIndex(base, args, b_span())
}

///|
fn b_range(l : Expr, r : Expr) -> Expr {
  ERange(l, r, None, b_span())
}

///|
fn b_range_step(l : Expr, r : Expr, st : Expr) -> Expr {
  ERange(l, r, Some(st), b_span())
}

///|
fn b_prop(base : Expr, p : String) -> Expr {
  EProperty(base, p, b_span())
}

///|
fn b_measure(center : Double, sigma : Double?, atoms : Array[UnitAtom]) -> Expr {
  EMeasure(center, sigma, "\{center}", "0.1", atoms, b_span(), 1)
}

///|
fn b_unit_m() -> Array[UnitAtom] {
  [UnitAtom::{ name: "m", power: 1 }]
}

///|
fn b_unit_cm() -> Array[UnitAtom] {
  [UnitAtom::{ name: "cm", power: 1 }]
}

///|
fn b_eval(ctx : Ctx, e : Expr) -> Result[Value, Diagnostic] {
  eval_expr(ctx, e, Map([]))
}

///|
fn b_eval_ok(ctx : Ctx, e : Expr) -> Value {
  match b_eval(ctx, e) {
    Ok(v) => v
    Err(d) => abort("求值失败:\{d.message}")
  }
}

///|
fn b_err(ctx : Ctx, e : Expr) -> Diagnostic {
  match b_eval(ctx, e) {
    Ok(_) => abort("期望错误")
    Err(d) => d
  }
}

///|
fn b_ints(v : Value) -> Array[Int64] {
  guard v is VArray(a) else { abort("期望数组") }
  let out : Array[Int64] = []
  for it in a.data {
    guard it is VInt(i) else { abort("期望整数元素") }
    out.push(i)
  }
  out
}

///|
fn b_keys(v : Value) -> Array[String] {
  guard v is VArray(a) else { abort("期望数组") }
  a.row_keys
}

///|
fn b_shape(v : Value) -> Array[Int32] {
  guard v is VArray(a) else { abort("期望数组") }
  a.shape
}

///|
fn b_json_obj(v : Value) -> Map[String, @json.Json] {
  guard value_to_json(v) is @json.Json::Object(m) else { abort("期望 JSON 对象") }
  m
}

///|
fn b_json_str(m : Map[String, @json.Json], key : String) -> String {
  guard m.get(key) is Some(@json.Json::String(s)) else {
    abort("缺少字符串字段 \{key}")
  }
  s
}

///|
fn b_json_num(m : Map[String, @json.Json], key : String) -> Double {
  guard m.get(key) is Some(@json.Json::Number(d, ..)) else {
    abort("缺少数值字段 \{key}")
  }
  d
}

///|
fn b_json_arr(m : Map[String, @json.Json], key : String) -> Array[@json.Json] {
  guard m.get(key) is Some(@json.Json::Array(a)) else {
    abort("缺少数组字段 \{key}")
  }
  a
}

// ========= 字面量与形状 =========

///|
test "数组:字面量、行键、形状与显示" {
  let ctx = b_ctx()
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_int(2), b_int(3)]))
  guard v is VArray(a) else { abort("期望 VArray") }
  assert_eq(b_ints(v), [1L, 2L, 3L])
  assert_eq(b_keys(v), ["1", "2", "3"])
  assert_eq(b_shape(v), [3])
  assert_eq(value_debug(v), "{1, 2, 3}")
  assert_eq(value_kind(v), "sequence")
  assert_true(r2_array_is_rect(a))
  assert_eq(a.source, "b")
}

///|
test "数组:二维形状与行子数组键" {
  let ctx = b_ctx()
  let inner1 = b_arr([b_int(1), b_int(2), b_int(3)])
  let inner2 = b_arr([b_int(4), b_int(5), b_int(6)])
  let v = b_eval_ok(ctx, b_arr([inner1, inner2]))
  assert_eq(b_shape(v), [2, 3])
  guard v is VArray(a) else { abort("期望 VArray") }
  assert_eq(a.row_keys, ["1", "2"])
  guard a.data[0] is VArray(row) else { abort("期望行子数组") }
  assert_eq(row.row_keys, ["1", "2", "3"])
  assert_eq(value_debug(v), "{{1, 2, 3}, {4, 5, 6}}")
}

///|
test "数组:不齐行报具体行、标量混行诊断" {
  let ctx = b_ctx()
  let d = b_err(ctx, b_arr([b_arr([b_int(1), b_int(2)]), b_arr([b_int(3)])]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("第 2 行"))
  let d2 = b_err(ctx, b_arr([b_arr([b_int(1), b_int(2)]), b_int(5)]))
  assert_eq(d2.code, "params")
  assert_true(d2.message.contains("第 2 行是标量"))
}

///|
test "数组:显式缺测保留位置" {
  let ctx = b_ctx()
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_missing(), b_int(3)]))
  guard v is VArray(a) else { abort("期望 VArray") }
  assert_true(a.data[1] is VMissing)
  assert_eq(a.data.length(), 3)
  assert_true(value_debug(v).contains("_"))
  // 缺测位置的普通数值访问返回缺测
  guard b_eval(ctx, b_call("x", [])) is Err(_) else { abort("x 未定义") }
  ctx.env["a"] = v
  guard b_eval(ctx, b_call("a", [b_int(2)])) is Ok(VMissing) else {
    abort("缺测访问应返回缺测")
  }
}

///|
test "数组:测量量统一到兼容单位、混排报量纲" {
  let ctx = b_ctx()
  let v = b_eval_ok(
    ctx,
    b_arr([b_measure(2.0, None, b_unit_m()), b_measure(30.0, None, b_unit_cm())]),
  )
  guard v is VArray(a) else { abort("期望 VArray") }
  guard a.data[0] is VMeasure(m0) else { abort("期望测量量") }
  guard a.data[1] is VMeasure(m1) else { abort("期望测量量") }
  let (c0, _, u0) = m_display(m0)
  let (c1, _, u1) = m_display(m1)
  assert_eq(c0, 2.0)
  assert_eq(u0, "m")
  assert_true((c1 - 0.3).abs() < 1.0e-12)
  assert_eq(u1, "m")
  // 纯数与测量量混排
  let d = b_err(ctx, b_arr([b_int(1), b_measure(2.0, None, b_unit_m())]))
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("量纲不一致"))
  // 量纲不同不能同列
  let s_atom = [UnitAtom::{ name: "s", power: 1 }]
  let d2 = b_err(
    ctx,
    b_arr([b_measure(1.0, None, b_unit_m()), b_measure(2.0, None, s_atom)]),
  )
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("量纲不一致"))
}

///|
test "数组:嵌套单位统一带行号诊断与空数组" {
  let ctx = b_ctx()
  let s_atom = [UnitAtom::{ name: "s", power: 1 }]
  let d = b_err(
    ctx,
    b_arr([
      b_arr([b_measure(1.0, None, b_unit_m())]),
      b_arr([b_measure(2.0, None, s_atom)]),
    ]),
  )
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("第 2 行"))
  // 空数组(变量名避开 A 的常量 e)
  let v = b_eval_ok(ctx, b_arr([]))
  assert_eq(b_shape(v), [0])
  assert_eq(value_debug(v), "{}")
  ctx.env["ea"] = v
  let d2 = b_err(ctx, b_call("ea", [b_int(1)]))
  assert_true(d2.message.contains("数组为空"))
}

// ========= 索引 =========

///|
fn b_setup_vec(ctx : Ctx) -> Unit {
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_int(2), b_int(3), b_int(4)]))
  ctx.env["a"] = v
}

///|
fn b_setup_mat(ctx : Ctx) -> Unit {
  let v = b_eval_ok(
    ctx,
    b_arr([
      b_arr([b_int(1), b_int(2), b_int(3)]),
      b_arr([b_int(4), b_int(5), b_int(6)]),
    ]),
  )
  ctx.env["b"] = v
}

///|
test "索引:1 起、越界与类型诊断" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  guard b_eval(ctx, b_call("a", [b_int(1)])) is Ok(VInt(1L)) else {
    abort("a[1] 应为 1")
  }
  guard b_eval(ctx, b_call("a", [b_int(4)])) is Ok(VInt(4L)) else {
    abort("a[4] 应为 4")
  }
  let d = b_err(ctx, b_call("a", [b_int(0)]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("超出范围"))
  let d2 = b_err(ctx, b_call("a", [b_int(5)]))
  assert_true(d2.message.contains("超出范围"))
  let d3 = b_err(ctx, b_call("a", [b_add(b_int(10), b_int(10))]))
  assert_true(d3.message.contains("超出范围"))
}

///|
test "索引:多下标逐轴、索引不足返回子数组、链式后缀" {
  let ctx = b_ctx()
  b_setup_mat(ctx)
  guard b_eval(ctx, b_call("b", [b_int(2), b_int(3)])) is Ok(VInt(6L)) else {
    abort("b[2,3] 应为 6")
  }
  guard b_eval(ctx, b_call("b", [b_int(1), b_int(2)])) is Ok(VInt(2L)) else {
    abort("b[1,2] 应为 2")
  }
  // 索引不足 → 子数组(整行)
  let row = b_eval_ok(ctx, b_call("b", [b_int(2)]))
  assert_eq(b_ints(row), [4L, 5L, 6L])
  assert_eq(b_keys(row), ["1", "2", "3"])
  assert_eq(b_shape(row), [3])
  // 链式后缀 b[2][3]
  guard b_eval(ctx, b_index(b_call("b", [b_int(2)]), [b_int(3)])) is Ok(VInt(6L)) else {
    abort("b[2][3] 应为 6")
  }
  // 链式 EIndex(EVar, [2], [3]) 形状
  guard b_eval(
      ctx,
      b_index(b_index(b_var("b"), [b_int(2)]), [b_int(3)]),
    )
    is Ok(VInt(6L)) else {
    abort("链式索引应为 6")
  }
  // 标量不能继续索引
  let d = b_err(ctx, b_index(b_call("b", [b_int(2), b_int(3)]), [b_int(1)]))
  assert_true(d.message.contains("不能继续索引"))
}

///|
test "索引:区间选取、步长与保留行键" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  let s = b_eval_ok(ctx, b_call("a", [b_range(b_int(1), b_int(2))]))
  assert_eq(b_ints(s), [1L, 2L])
  assert_eq(b_keys(s), ["1", "2"])
  let empty = b_eval_ok(ctx, b_call("a", [b_range(b_int(2), b_int(1))]))
  assert_eq(b_shape(empty), [0])
  let stepped = b_eval_ok(ctx, b_call("a", [b_range_step(b_int(1), b_int(4), b_int(2))]))
  assert_eq(b_ints(stepped), [1L, 3L])
  let d = b_err(ctx, b_call("a", [b_range(b_int(1), b_int(5))]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("超出范围"))
  // 区间结果继续索引
  guard b_eval(ctx, b_index(b_call("a", [b_range(b_int(1), b_int(2))]), [b_int(2)]))
    is Ok(VInt(2L)) else {
    abort("区间结果的索引")
  }
}

///|
test "索引:旧 VSeq 保留不可调用诊断" {
  let ctx = b_ctx()
  ctx.env["s"] = VSeq([VInt(1), VInt(2)])
  let d = b_err(ctx, b_call("s", [b_int(1)]))
  assert_eq(d.code, "params")
  assert_true(d.message.contains("不是公式,不能调用"))
  // 未定义名称
  let d2 = b_err(ctx, b_call("zz", [b_int(1)]))
  assert_eq(d2.code, "undefined")
  assert_true(d2.message.contains("未定义"))
}

// ========= 谓词 =========

///|
test "谓词:箭头筛选保持原顺序与行键" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  let pred = b_arrow(b_var("x"), b_cmp(["<", "<="], [b_int(0), b_var("x"), b_int(3)]))
  let r = b_eval_ok(ctx, b_call("a", [pred]))
  assert_eq(b_ints(r), [1L, 2L, 3L])
  assert_eq(b_keys(r), ["1", "2", "3"])
  // 筛选结果的键与原数组对齐:再筛选仍用原键
  let pred2 = b_arrow(b_var("x"), b_cmp([">"], [b_var("x"), b_int(1)]))
  let r2 = b_eval_ok(ctx, b_call("a", [pred2]))
  assert_eq(b_keys(r2), ["2", "3", "4"])
}

///|
test "谓词:命名公式 small[x_]" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  ctx.formulas["small"] = {
    name: "small",
    params: ["x"],
    outputs: [],
    body: SExpr(b_cmp(["<", "<="], [b_int(0), b_var("x"), b_int(3)])),
  }
  let r = b_eval_ok(ctx, b_call("a", [b_var("small")]))
  assert_eq(b_ints(r), [1L, 2L, 3L])
  assert_eq(b_keys(r), ["1", "2", "3"])
  // 形参数目不对的公式不能作谓词
  ctx.formulas["two"] = {
    name: "two",
    params: ["p", "q"],
    outputs: [],
    body: SExpr(b_bool_of(true)),
  }
  let d = b_err(ctx, b_call("a", [b_var("two")]))
  assert_true(d.message.contains("恰好一个形参"))
}

///|
fn b_bool_of(x : Bool) -> Expr {
  EBool(x, b_span())
}

///|
test "谓词:矩阵行解构 {u,v,w}" {
  let ctx = b_ctx()
  b_setup_mat(ctx)
  let pred = b_arrow(
    b_arr([b_var("u"), b_var("v"), b_var("w")]),
    b_and(b_cmp(["<"], [b_var("u"), b_int(2)]), b_cmp(["=="], [b_var("w"), b_int(3)])),
  )
  let r = b_eval_ok(ctx, b_call("b", [pred]))
  assert_eq(b_shape(r), [1, 3])
  assert_eq(b_keys(r), ["1"])
  guard r is VArray(ra) else { abort("期望数组") }
  guard ra.data[0] is VArray(row) else { abort("期望行") }
  assert_eq(b_ints(VArray(row)), [1L, 2L, 3L])
  // 解构长度不符
  let bad = b_arrow(b_arr([b_var("u"), b_var("v")]), b_bool_of(true))
  let d = b_err(ctx, b_call("b", [bad]))
  assert_true(d.message.contains("解构行长度"))
}

///|
test "谓词:缺测不参与筛选与非布尔诊断" {
  let ctx = b_ctx()
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_missing(), b_int(3)]))
  ctx.env["a"] = v
  let pred = b_arrow(b_var("x"), b_cmp([">"], [b_var("x"), b_int(1)]))
  let r = b_eval_ok(ctx, b_call("a", [pred]))
  assert_eq(b_ints(r), [3L])
  // 原键 "3" 保留
  assert_eq(b_keys(r), ["3"])
  // 非布尔结果
  let bad = b_arrow(b_var("x"), b_add(b_var("x"), b_int(1)))
  let d = b_err(ctx, b_call("a", [bad]))
  assert_true(d.message.contains("布尔"))
}

///|
test "谓词:范围物化后筛选 (1..4)[i -> …]" {
  let ctx = b_ctx()
  let pred = b_arrow(
    b_var("i"),
    b_cmp(["<=", "<="], [b_int(2), b_var("i"), b_int(3)]),
  )
  let r = b_eval_ok(ctx, b_index(b_range(b_int(1), b_int(4)), [pred]))
  assert_eq(b_ints(r), [2L, 3L])
  assert_eq(b_keys(r), ["2", "3"])
  guard b_eval(ctx, b_index(b_range(b_int(1), b_int(4)), [b_int(2)]))
    is Ok(VInt(2L)) else {
    abort("(1..4)[2] 应为 2")
  }
}

// ========= 属性 =========

///|
test "属性:len 与 shape" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  b_setup_mat(ctx)
  ctx.env["s"] = VSeq([VInt(1), VInt(2), VInt(3)])
  guard b_eval(ctx, b_prop(b_var("a"), "len")) is Ok(VInt(4L)) else {
    abort("a.len 应为 4")
  }
  let sh = b_eval_ok(ctx, b_prop(b_var("b"), "shape"))
  guard sh is VSeq(dims) else { abort("shape 应为序列") }
  assert_eq(dims.length(), 2)
  guard dims[0] is VInt(2L) else { abort("shape[0]") }
  guard dims[1] is VInt(3L) else { abort("shape[1]") }
  // 非裸名基:b[1].len
  guard b_eval(ctx, b_prop(b_call("b", [b_int(1)]), "len")) is Ok(VInt(3L)) else {
    abort("b[1].len 应为 3")
  }
  // 旧序列支持 len
  guard b_eval(ctx, b_prop(b_var("s"), "len")) is Ok(VInt(3L)) else {
    abort("s.len 应为 3")
  }
  // 未定义/公式/未知属性
  let d = b_err(ctx, b_prop(b_var("zz"), "len"))
  assert_eq(d.code, "undefined")
  ctx.formulas["f"] = {
    name: "f",
    params: [],
    outputs: [],
    body: SExpr(b_int(1)),
  }
  let d2 = b_err(ctx, b_prop(b_var("f"), "len"))
  assert_true(d2.message.contains("是公式"))
  let d3 = b_err(ctx, b_prop(b_var("a"), "foo"))
  assert_true(d3.message.contains("未知属性"))
  let d4 = b_err(ctx, b_prop(b_int(2), "len"))
  assert_true(d4.message.contains("没有属性"))
}

///|
test "属性:clear 清空首轴、保留原型、不影响别名" {
  let ctx = b_ctx()
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_int(2), b_int(3)]))
  ctx.env["a"] = v
  ctx.env["c"] = v // 别名指向同一数组值
  guard b_eval(ctx, b_prop(b_var("a"), "clear")) is Ok(_) else {
    abort("clear 应成功")
  }
  // a 已清空:首轴 0,cleared 标记,原型可恢复
  guard ctx.env.get("a") is Some(VArray(cleared)) else { abort("a 应已写回") }
  assert_true(cleared.cleared)
  assert_eq(cleared.data.length(), 0)
  assert_eq(cleared.shape, [0])
  let orig = match r2_array_restore(VArray(cleared)) {
    Some(VArray(o)) => o
    _ => abort("应能恢复原型")
  }
  assert_eq(orig.data.length(), 3)
  guard orig.data[1] is VInt(2L) else { abort("原型内容不变") }
  // 别名不受影响
  guard ctx.env.get("c") is Some(vc) else { abort("c 应保留") }
  guard r2_array_len(vc) is Some(n) else { abort("c 长度") }
  assert_eq(n, 3)
  guard b_eval(ctx, b_call("c", [b_int(2)])) is Ok(VInt(2L)) else {
    abort("c[2] 应为 2")
  }
  // 已清空数组再 clear 报错;再清空后访问越界
  let d = b_err(ctx, b_prop(b_var("a"), "clear"))
  assert_true(d.message.contains("已清空"))
  let d2 = b_err(ctx, b_call("a", [b_int(1)]))
  assert_true(d2.message.contains("数组为空"))
}

///|
test "属性:clear 仅限可写数组变量" {
  let ctx = b_ctx()
  let scope : Map[String, Value] = Map([])
  scope["loc"] = VInt(1)
  // 局部名不可 clear
  let d = b_err_at(ctx, b_prop(b_var("loc"), "clear"), scope)
  assert_true(d.message.contains("局部名"))
  // 非数组 env 值
  ctx.env["n"] = VInt(5)
  let d2 = b_err(ctx, b_prop(b_var("n"), "clear"))
  assert_true(d2.message.contains("只有数组支持"))
  // 非裸名基
  let d3 = b_err(ctx, b_prop(b_index(b_var("n"), []), "clear"))
  assert_true(d3.message.contains("可写变量"))
}

///|
fn b_err_at(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Diagnostic {
  match eval_expr(ctx, e, scope) {
    Ok(_) => abort("期望错误")
    Err(d) => d
  }
}

// ========= 拼接 / 广播 =========

///|
test "拼接:{1 m}+{20 cm} 换算且保留来源" {
  let ctx = b_ctx()
  let a = b_eval_ok(ctx, b_arr([b_measure(1.0, None, b_unit_m())]))
  let b = b_eval_ok(ctx, b_arr([b_measure(20.0, None, b_unit_cm())]))
  let r = match r2_try_array_binop(ctx, "+", a, b, b_span()) {
    Some(Ok(v)) => v
    _ => abort("拼接应成功")
  }
  guard r is VArray(ra) else { abort("期望数组") }
  assert_eq(ra.data.length(), 2)
  assert_eq(ra.row_keys, ["1", "2"])
  guard ra.data[0] is VMeasure(m0) else { abort("期望测量量") }
  guard ra.data[1] is VMeasure(m1) else { abort("期望测量量") }
  let (c0, _, u0) = m_display(m0)
  let (c1, _, u1) = m_display(m1)
  assert_eq(c0, 1.0)
  assert_eq(u0, "m")
  assert_true((c1 - 0.2).abs() < 1.0e-12)
  assert_eq(u1, "m")
  // 带误差来源的测量量拼接后来源保留
  let a2 = b_eval_ok(ctx, b_arr([b_measure(2.0, Some(0.1), b_unit_m())]))
  let b2 = b_eval_ok(ctx, b_arr([b_measure(30.0, Some(0.2), b_unit_cm())]))
  guard b2 is VArray(ba) else { abort("期望数组") }
  guard ba.data[0] is VMeasure(bm) else { abort("期望测量量") }
  let b_srcs = measure_sources(bm)
  let b_src = if b_srcs.length() > 0 {
    b_srcs[0].0
  } else {
    abort("b2 应有来源")
  }
  let r2 = match r2_try_array_binop(ctx, "+", a2, b2, b_span()) {
    Some(Ok(v)) => v
    _ => abort("拼接应成功")
  }
  guard r2 is VArray(ra2) else { abort("期望数组") }
  guard ra2.data[1] is VMeasure(m3) else { abort("期望测量量") }
  let srcs = measure_sources(m3)
  assert_eq(srcs.length(), 1)
  assert_eq(srcs[0].0, b_src)
}

///|
test "拼接:尾形状与维数检查、1D 自由拼接" {
  let ctx = b_ctx()
  let v12 = b_eval_ok(ctx, b_arr([b_int(1), b_int(2)]))
  let v123 = b_eval_ok(ctx, b_arr([b_int(1), b_int(2), b_int(3)]))
  let m1 = b_eval_ok(ctx, b_arr([b_arr([b_int(1), b_int(2)])]))
  let m2 = b_eval_ok(ctx, b_arr([b_arr([b_int(1), b_int(2), b_int(3)])]))
  // 一维拼接自由
  let r = match r2_try_array_binop(ctx, "+", v12, v123, b_span()) {
    Some(Ok(v)) => v
    _ => abort("1D 拼接应成功")
  }
  assert_eq(b_ints(r), [1L, 2L, 1L, 2L, 3L])
  // 二维尾形状不一致
  let d = match r2_try_array_binop(ctx, "+", m1, m2, b_span()) {
    Some(Err(di)) => di
    _ => abort("尾形状不一致应报错")
  }
  assert_true(d.message.contains("尾形状不一致"))
  // 维数不同
  let d2 = match r2_try_array_binop(ctx, "+", v12, m1, b_span()) {
    Some(Err(di)) => di
    _ => abort("维数不同应报错")
  }
  assert_true(d2.message.contains("维数不同"))
  // 量纲不兼容
  let lm = b_eval_ok(ctx, b_arr([b_measure(1.0, None, b_unit_m())]))
  let tm = b_eval_ok(
    ctx,
    b_arr([b_measure(1.0, None, [UnitAtom::{ name: "s", power: 1 }])]),
  )
  let d3 = match r2_try_array_binop(ctx, "+", lm, tm, b_span()) {
    Some(Err(di)) => di
    _ => abort("量纲不兼容应报错")
  }
  assert_eq(d3.code, "dimension")
}

///|
test "广播:标量逐项、交换侧、缺测传播与行键保留" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  let filtered = b_eval_ok(
    ctx,
    b_call(
      "a",
      [b_arrow(b_var("x"), b_cmp(["<="], [b_var("x"), b_int(2)]))],
    ),
  )
  assert_eq(b_keys(filtered), ["1", "2"])
  // 数组 + 标量
  let r = match r2_try_array_binop(ctx, "+", filtered, VInt(10), b_span()) {
    Some(Ok(v)) => v
    _ => abort("广播应成功")
  }
  assert_eq(b_ints(r), [11L, 12L])
  assert_eq(b_keys(r), ["1", "2"]) // 广播保留原行键
  // 标量在左:10 - {1,2} = {9,8}
  let r2 = match r2_try_array_binop(ctx, "-", filtered, VInt(1), b_span()) {
    Some(Ok(v)) => v
    _ => abort("广播应成功")
  }
  let d10 = match r2_try_array_binop(ctx, "-", VInt(10), filtered, b_span()) {
    Some(Ok(v)) => v
    _ => abort("交换广播应成功")
  }
  assert_eq(b_ints(r2), [0L, 1L])
  assert_eq(b_ints(d10), [9L, 8L])
  // 测量量标量:2 * {1 m, 2 m}
  let lm = b_eval_ok(
    ctx,
    b_arr([b_measure(1.0, None, b_unit_m()), b_measure(2.0, None, b_unit_m())]),
  )
  let r3 = match r2_try_array_binop(ctx, "*", VInt(2), lm, b_span()) {
    Some(Ok(v)) => v
    _ => abort("测量广播应成功")
  }
  guard r3 is VArray(ra3) else { abort("期望数组") }
  guard ra3.data[1] is VMeasure(m3) else { abort("期望测量量") }
  let (c3, _, u3) = m_display(m3)
  assert_eq(c3, 4.0)
  assert_eq(u3, "m")
  // 缺测元素传播
  let vm = b_eval_ok(ctx, b_arr([b_int(1), b_missing()]))
  let r4 = match r2_try_array_binop(ctx, "+", vm, VInt(1), b_span()) {
    Some(Ok(v)) => v
    _ => abort("缺测广播应成功")
  }
  guard r4 is VArray(ra4) else { abort("期望数组") }
  guard ra4.data[0] is VInt(2L) else { abort("首元素") }
  assert_true(ra4.data[1] is VMissing)
  // 缺测标量:整体缺测,形状保留
  let r5 = match r2_try_array_binop(ctx, "+", vm, VMissing, b_span()) {
    Some(Ok(v)) => v
    _ => abort("缺测标量广播应成功")
  }
  guard r5 is VArray(ra5) else { abort("期望数组") }
  assert_eq(b_shape(r5), [2])
  assert_true(ra5.data[0] is VMissing)
  // 非标量操作数报错;VSeq 不接管
  let seqv = VSeq([VInt(1)])
  guard r2_try_array_binop(ctx, "+", filtered, seqv, b_span()) is Some(Err(_)) else {
    abort("序列操作数应报错")
  }
  guard r2_try_array_binop(ctx, "+", seqv, seqv, b_span()) is None else {
    abort("VSeq 路径不应接管")
  }
  guard r2_try_array_binop(ctx, "+", VInt(1), VInt(2), b_span()) is None else {
    abort("标量路径不应接管")
  }
}

///|
test "广播:同形逐项运算与 VSeq 旧规则不变" {
  let ctx = b_ctx()
  let v12 = b_eval_ok(ctx, b_arr([b_int(1), b_int(2)]))
  let v34 = b_eval_ok(ctx, b_arr([b_int(30), b_int(40)]))
  let r = match r2_try_array_binop(ctx, "-", v34, v12, b_span()) {
    Some(Ok(v)) => v
    _ => abort("逐项运算应成功")
  }
  assert_eq(b_ints(r), [29L, 38L])
  // 形状不一致的逐项运算报错
  let v123 = b_eval_ok(ctx, b_arr([b_int(1), b_int(2), b_int(3)]))
  let d = match r2_try_array_binop(ctx, "-", v123, v12, b_span()) {
    Some(Err(di)) => di
    _ => abort("形状不一致应报错")
  }
  assert_true(d.message.contains("形状不一致"))
  // 旧 VSeq 逐项规则不变(不经 r2 钩子)
  guard binop_vals(ctx, "+", VSeq([VInt(1), VInt(2)]), VSeq([VInt(10), VInt(20)]), b_span())
    is Ok(VSeq(out)) else {
    abort("VSeq 逐项")
  }
  guard out[0] is VInt(11L) else { abort("VSeq[0]") }
  guard out[1] is VInt(22L) else { abort("VSeq[1]") }
  // 一元负号接线
  let neg = match r2_try_array_neg(ctx, v12, b_span()) {
    Some(Ok(v)) => v
    _ => abort("数组取负应成功")
  }
  assert_eq(b_ints(neg), [-1L, -2L])
  guard r2_try_array_neg(ctx, VSeq([VInt(1)]), b_span()) is None else {
    abort("VSeq 不接管取负")
  }
}

// ========= 迭代器 =========

///|
test "迭代器:范围快照、键/位置与复用" {
  let ctx = b_ctx()
  let scope : Map[String, Value] = Map([])
  guard r2_eval_iter(ctx, "n", b_range(b_int(1), b_int(4)), b_span(), scope)
    is Ok(VIter(it)) else {
    abort("期望迭代器")
  }
  assert_eq(it.name, "n")
  assert_eq(it.source, "1..4")
  assert_eq(it.items.length(), 4)
  guard it.items[0].value is VInt(1L) else { abort("首项值") }
  assert_eq(it.items[0].key, "1")
  assert_eq(it.items[0].position, 1)
  assert_eq(it.items[3].key, "4")
  // 快照可重复消费
  let r1 = r2_eval_each_iter(ctx, b_mul(b_var("n"), b_var("n")), VIter(it), b_span(), Map([]))
  let r2 = r2_eval_each_iter(ctx, b_mul(b_var("n"), b_var("n")), VIter(it), b_span(), Map([]))
  guard r1 is Ok(VSeq(v1)) else { abort("第一次 each") }
  guard r2 is Ok(VSeq(v2)) else { abort("第二次 each") }
  assert_eq(v1.length(), 4)
  assert_eq(v2.length(), 4)
  guard v1[2] is VInt(9L) else { abort("each 中间项") }
  // 迭代器整数索引
  ctx.env["it"] = VIter(it)
  guard b_eval(ctx, b_call("it", [b_int(2)])) is Ok(VInt(2L)) else {
    abort("it[2] 应为 2")
  }
  let d = b_err(ctx, b_call("it", [b_int(5)]))
  assert_true(d.message.contains("超出迭代器范围"))
  // .len/.shape
  guard b_eval(ctx, b_prop(b_var("it"), "len")) is Ok(VInt(4L)) else {
    abort("it.len")
  }
  // 重绑名 m in it
  guard r2_eval_iter(ctx, "m", b_var("it"), b_span(), Map([])) is Ok(VIter(it2)) else {
    abort("重绑名")
  }
  assert_eq(it2.name, "m")
  assert_eq(it2.items.length(), 4)
}

///|
test "迭代器:数组行键保留与旧序列迭代" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  let filtered = b_eval_ok(
    ctx,
    b_call("a", [b_arrow(b_var("x"), b_cmp([">="], [b_var("x"), b_int(3)]))]),
  )
  assert_eq(b_keys(filtered), ["3", "4"])
  ctx.env["f"] = filtered
  guard r2_eval_iter(ctx, "v", b_var("f"), b_span(), Map([])) is Ok(VIter(it)) else {
    abort("期望迭代器")
  }
  assert_eq(it.items[0].key, "3")
  assert_eq(it.items[0].position, 1)
  assert_eq(it.items[1].key, "4")
  assert_eq(it.items[1].position, 2)
  // 旧序列按位置键迭代
  ctx.env["s"] = VSeq([VInt(7), VInt(8)])
  guard r2_eval_iter(ctx, "x", b_var("s"), b_span(), Map([]))
    is Ok(VIter(it2)) else {
    abort("序列迭代器")
  }
  assert_eq(it2.items[0].key, "1")
  // 非集合诊断
  let d = match r2_eval_iter(ctx, "x", b_int(5), b_span(), Map([])) {
    Err(di) => di
    Ok(_) => abort("标量迭代应报错")
  }
  assert_true(d.message.contains("范围或集合"))
  // 保留名(当前基线保留内置名;R2 新保留名由 A 扩展)
  let d2 = match r2_eval_iter(ctx, "each", b_range(b_int(1), b_int(2)), b_span(), Map([])) {
    Err(di) => di
    Ok(_) => abort("保留名应报错")
  }
  assert_true(d2.message.contains("保留"))
}

///|
test "each:两参顺序求值、不泄漏、不消耗" {
  let ctx = b_ctx()
  b_setup_vec(ctx)
  let scope : Map[String, Value] = Map([])
  guard r2_eval_iter(ctx, "v", b_var("a"), b_span(), scope) is Ok(VIter(it)) else {
    abort("期望迭代器")
  }
  let body = b_mul(b_var("v"), b_var("v"))
  let r = r2_eval_each_iter(ctx, body, VIter(it), b_span(), scope)
  guard r is Ok(VSeq(vals)) else { abort("each 应成功") }
  assert_eq(vals.length(), 4)
  guard vals[0] is VInt(1L) else { abort("v1") }
  guard vals[3] is VInt(16L) else { abort("v4") }
  // 绑定不泄漏:scope 与 env 均无 v
  assert_true(scope.get("v") is None)
  assert_true(ctx.env.get("v") is None)
  // 迭代器未被消耗:再跑一遍结果相同
  guard r2_eval_each_iter(ctx, body, VIter(it), b_span(), scope) is Ok(VSeq(vals2)) else {
    abort("each 可复用")
  }
  guard vals2[3] is VInt(16L) else { abort("复用结果") }
  // 非迭代器
  let d = match r2_eval_each_iter(ctx, body, VInt(3), b_span(), Map([])) {
    Err(di) => di
    Ok(_) => abort("非迭代器应报错")
  }
  assert_true(d.message.contains("迭代器"))
}

///|
test "each:每轮测量源独立与错误定位" {
  let ctx = b_ctx()
  let scope : Map[String, Value] = Map([])
  guard r2_eval_iter(ctx, "i", b_range(b_int(1), b_int(2)), b_span(), scope)
    is Ok(VIter(it)) else {
    abort("期望迭代器")
  }
  let body = b_measure(2.0, Some(0.1), b_unit_m())
  guard r2_eval_each_iter(ctx, body, VIter(it), b_span(), Map([])) is Ok(VSeq(vals)) else {
    abort("each 应成功")
  }
  guard vals[0] is VMeasure(m0) else { abort("期望测量量") }
  guard vals[1] is VMeasure(m1) else { abort("期望测量量") }
  let s0 = measure_sources(m0)
  let s1 = measure_sources(m1)
  assert_eq(s0.length(), 1)
  assert_eq(s1.length(), 1)
  assert_true(s0[0].0 != s1[0].0)
  // 错误定位:第 1 项
  b_setup_vec(ctx)
  let bad_body = b_call("a", [b_int(9)])
  let d = match r2_eval_each_iter(ctx, bad_body, VIter(it), b_span(), Map([])) {
    Err(di) => di
    Ok(_) => abort("越界应报错")
  }
  assert_true(d.message.contains("超出范围"))
  assert_true(d.hint.contains("第 1 项"))
}

// ========= 解索引与辅助 =========

///|
test "解索引:s[x] 按变量名取分量" {
  let ctx = b_ctx()
  let sol : SolutionData = {
    kind: "unique",
    vars: [
      {
        name: "x",
        value: VInt(2),
        state: "ok",
      },
      {
        name: "y",
        value: VReal(1.5),
        state: "ok",
      },
    ],
    free_vars: [],
    residual: None,
    iterations: 1,
    message: "",
  }
  ctx.env["s"] = VSolution(sol)
  guard b_eval(ctx, b_call("s", [b_var("x")])) is Ok(VInt(2L)) else {
    abort("s[x] 应为 2")
  }
  guard b_eval(ctx, b_call("s", [b_var("y")])) is Ok(VReal(1.5)) else {
    abort("s[y] 应为 1.5")
  }
  let d = b_err(ctx, b_call("s", [b_var("z")]))
  assert_true(d.message.contains("解中没有变量 z"))
  assert_true(d.message.contains("x"))
}

///|
test "辅助:JSON 字段与迭代快照读取" {
  let ctx = b_ctx()
  let v = b_eval_ok(ctx, b_arr([b_int(1), b_missing(), b_int(3)]))
  let m = b_json_obj(v)
  assert_eq(b_json_num(m, "length"), 3.0)
  assert_eq(b_json_arr(m, "items").length(), 3)
  assert_eq(b_json_arr(m, "shape").length(), 1)
  assert_eq(b_json_arr(m, "rowKeys").length(), 3)
  let sh0 = b_json_arr(m, "shape")[0]
  guard sh0 is @json.Json::Number(d0, ..) else { abort("shape[0]") }
  assert_eq(d0, 3.0)
  guard r2_eval_iter(ctx, "n", b_range(b_int(1), b_int(3)), b_span(), Map([]))
    is Ok(VIter(it)) else {
    abort("期望迭代器")
  }
  let mi = b_json_obj(VIter(it))
  assert_eq(b_json_str(mi, "variable"), "n")
  assert_eq(b_json_str(mi, "source"), "1..3")
  guard r2_iter_items(VIter(it)) is Some(items) else { abort("快照读取") }
  assert_eq(items.length(), 3)
  assert_eq(items[2].position, 3)
  // r2_array_data / r2_iter_state 冻结入口
  guard r2_array_data(v) is Some(_) else { abort("r2_array_data") }
  guard r2_iter_state(VInt(1)) is None else { abort("非迭代器") }
}
