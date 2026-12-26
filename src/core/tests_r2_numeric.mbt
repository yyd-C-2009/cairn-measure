// R2-C: 扩展数学函数 / 量纲推断 / 线性方程组 / nsolve 的测试。
// A 的语法合入前，用直接构造 Expr AST 的方式直测 C 的钩子与纯算法;
// A 合入后另补 run_cells 端到端(见 devlog/R2-C.md §4)。

///|
fn r2c_test_span() -> Span {
  { line: 1, col_start: 1, col_end: 10 }
}

///|
/// 解析一个表达式实参(只用旧语法，A 合入前也可用)。
fn r2c_parse_arg(src : String) -> Result[Expr, Diagnostic] {
  parse_expr_source("t", src)
}

///|
/// 直调扩展数学钩子：fname + 参数字符串(每个用旧语法解析)。
fn r2c_math_src(
  fname : String,
  arg_srcs : Array[String],
) -> Result[Value, Diagnostic] {
  let ctx = t_ctx_for_test()
  let args : Array[Expr] = []
  for s in arg_srcs {
    match r2c_parse_arg(s) {
      Err(d) => return Err(d)
      Ok(e) => args.push(e)
    }
  }
  r2_eval_math(ctx, fname, args, r2c_test_span(), empty_scope())
}

///|
fn r2c_expect_math_err(
  fname : String,
  arg_srcs : Array[String],
) -> Diagnostic {
  match r2c_math_src(fname, arg_srcs) {
    Ok(_) => abort("期望报错，实际成功: \{fname}")
    Err(d) => d
  }
}

///|
fn r2c_expect_real(v : Value) -> Double {
  match v {
    VReal(d) => d
    _ => abort("期望 VReal")
  }
}

///|
fn r2c_expect_measure(v : Value) -> Measure {
  match v {
    VMeasure(m) => m
    _ => abort("期望 VMeasure")
  }
}

///|
fn r2c_close(a : Double, b : Double, tol : Double) -> Bool {
  (a - b).abs() <= tol
}

///|
test "R2C 数学: 新函数数值(sin/cos/tan/反三角/ln/exp/abs/e)" {
  // 精确点
  let d0 = match r2c_math_src("sin", ["0"]) {
    Ok(v) => v
    Err(_) => abort("sin[0]")
  }
  assert_true(r2c_expect_real(d0) == 0.0)
  let d1 = match r2c_math_src("cos", ["0"]) {
    Ok(v) => v
    Err(_) => abort("cos[0]")
  }
  assert_true(r2c_expect_real(d1) == 1.0)
  // tan(pi/4)=1, asin(0.5)=pi/6, acos(0)=pi/2, atan(1)=pi/4
  let cases : Array[(String, String, Double)] = [
    ("tan", "pi/4", 1.0),
    ("asin", "0.5", 3.141592653589793 / 6.0),
    ("acos", "0", 3.141592653589793 / 2.0),
    ("atan", "1", 3.141592653589793 / 4.0),
    ("ln", "exp[1]", 1.0),
    ("exp", "0", 1.0),
    ("exp", "1", 2.718281828459045),
    ("abs", "0-3.0", 3.0),
    ("sin", "pi/2", 1.0),
    ("cos", "pi", -1.0),
  ]
  for c in cases {
    let (f, a, want) = c
    match r2c_math_src(f, [a]) {
      Err(d) => abort("数学调用失败 \{f}[\{a}]: \{d.message}")
      Ok(v) => {
        let got = r2c_expect_real(v)
        if !r2c_close(got, want, 1.0e-12) {
          abort("\{f}[\{a}] = \{got},期望 \{want}")
        }
      }
    }
  }
  // e 常量数值：直接验证 C 侧的 d_e（EVar("e") 的接线由 A 负责；合入后补 run_cells）
  assert_true(d_e() == 2.718281828459045)
}

///|
test "R2C 数学: 定义域与非有限诊断" {
  // ln 非正
  let e1 = r2c_expect_math_err("ln", ["0"])
  assert_eq(e1.code, "domain")
  let e2 = r2c_expect_math_err("ln", ["0-2"])
  assert_eq(e2.code, "domain")
  // asin/acos 越界
  let e3 = r2c_expect_math_err("asin", ["1.5"])
  assert_eq(e3.code, "domain")
  let e4 = r2c_expect_math_err("acos", ["0-1.01"])
  assert_eq(e4.code, "domain")
  // 边界精确值(无不确定度)允许
  match r2c_math_src("asin", ["1"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 3.141592653589793 / 2.0, 1.0e-15))
    _ => abort("asin[1] 应可计算")
  }
  // tan 极点: cos(pi/2) 浮点非严格 0，按阈值判无定义
  let e5 = r2c_expect_math_err("tan", ["pi/2"])
  assert_eq(e5.code, "domain")
  // exp 溢出
  let e6 = r2c_expect_math_err("exp", ["1000"])
  assert_eq(e6.code, "domain")
  // 参数个数
  let e7 = r2c_expect_math_err("sin", [])
  assert_eq(e7.code, "params")
  // 量纲:带单位给 ln/exp/sin/tan/反三角 → dimension
  let e8 = r2c_expect_math_err("ln", ["2 m"])
  assert_eq(e8.code, "dimension")
  let e9 = r2c_expect_math_err("exp", ["2 m"])
  assert_eq(e9.code, "dimension")
  let e10 = r2c_expect_math_err("sin", ["2 m"])
  assert_eq(e10.code, "dimension")
  let e11 = r2c_expect_math_err("tan", ["2 m"])
  assert_eq(e11.code, "dimension")
  let e12 = r2c_expect_math_err("asin", ["2 m"])
  assert_eq(e12.code, "dimension")
  // 旧 sqrt 负数仍 domain
  let e13 = r2c_expect_math_err("sqrt", ["0-1"])
  assert_eq(e13.code, "domain")
}

// ---- 测量量的一阶传播 ----------------------------------------------------

///|
test "R2C 数学: abs 保留单位与源;0 处不可导明确报错" {
  // 2 ± 0.1 m → abs → 2 ± 0.1 m
  match r2c_math_src("abs", ["-(2 +/- 0.1 m)"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-12))
      assert_true(r2c_close(s, 0.1, 1.0e-12))
      assert_eq(u, "m")
      // 源仍保留(不是只存合成误差)
      assert_true(measure_sources(m).length() == 1)
    }
    Err(d) => abort("abs 测量失败: \{d.message}")
  }
  // abs 在 0 且带不确定度 → domain
  let e = r2c_expect_math_err("abs", ["0 +/- 0.1"])
  assert_eq(e.code, "domain")
  // 0 且无不确定度 → 0
  match r2c_math_src("abs", ["0"]) {
    Ok(VInt(x)) => assert_eq(x, 0L)
    _ => abort("abs[0] 应为整数 0")
  }
  // 整数 abs 保留 VInt；实数 abs 保留 VReal
  match r2c_math_src("abs", ["0-3"]) {
    Ok(VInt(x)) => assert_eq(x, 3L)
    _ => abort("abs[-3] 应为 VInt(3)")
  }
  match r2c_math_src("abs", ["0-3.5"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 3.5, 0.0))
    _ => abort("abs[-3.5] 应为 VReal(3.5)")
  }
}

///|
test "R2C 数学: 同源合并与链式一阶传播(ln/exp/tan/atan)" {
  // a = 2 +/- 0.1; ln[a] → sigma = 0.1/2 = 0.05
  match r2c_math_src("ln", ["2 +/- 0.1"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, s, _) = m_display(m)
      assert_true(r2c_close(c, @math.ln(2.0), 1.0e-13))
      assert_true(r2c_close(s, 0.05, 1.0e-13))
    }
    Err(d) => abort("ln 失败: \{d.message}")
  }
  // exp: 1 ± 0.1 → e ± e*0.1
  match r2c_math_src("exp", ["1 +/- 0.1"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, s, _) = m_display(m)
      assert_true(r2c_close(c, 2.718281828459045, 1.0e-12))
      assert_true(r2c_close(s, 2.718281828459045 * 0.1, 1.0e-12))
    }
    Err(d) => abort("exp 失败: \{d.message}")
  }
  // tan: 0.3 ± 0.01 → sec²(0.3)*0.01
  match r2c_math_src("tan", ["0.3 +/- 0.01"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, s, _) = m_display(m)
      assert_true(r2c_close(c, @math.tan(0.3), 1.0e-12))
      let want = 0.01 / (@math.cos(0.3) * @math.cos(0.3))
      assert_true(r2c_close(s, want, 1.0e-12))
    }
    Err(d) => abort("tan 失败: \{d.message}")
  }
  // atan: 1 ± 0.1 → pi/4 ± 0.05
  match r2c_math_src("atan", ["1 +/- 0.1"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, s, _) = m_display(m)
      assert_true(r2c_close(c, 3.141592653589793 / 4.0, 1.0e-13))
      assert_true(r2c_close(s, 0.05, 1.0e-13))
    }
    Err(d) => abort("atan 失败: \{d.message}")
  }
  // asin: 0.5 ± 0.01 → pi/6 ± 0.01/sqrt(1-0.25)
  match r2c_math_src("asin", ["0.5 +/- 0.01"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (_, s, _) = m_display(m)
      let want = 0.01 / (0.75).sqrt()
      assert_true(r2c_close(s, want, 1.0e-12))
    }
    Err(d) => abort("asin 失败: \{d.message}")
  }
}

///|
test "R2C 数学: 反三角边界与 tan 极点的误差传播诊断" {
  // asin 在 ±1 边界带误差 → 导数发散不可导
  let e1 = r2c_expect_math_err("asin", ["1 +/- 0.01"])
  assert_eq(e1.code, "domain")
  let e2 = r2c_expect_math_err("acos", ["-(1 +/- 0.01)"])
  assert_eq(e2.code, "domain")
  // 边界无反误差可算
  match r2c_math_src("acos", ["1"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 0.0, 1.0e-15))
    _ => abort("acos[1] 应为 0")
  }
  // tan 近极点带误差
  let e3 = r2c_expect_math_err("tan", ["pi/2 +/- 0.01"])
  assert_eq(e3.code, "domain")
}

///|
test "R2C 数学: min/max 数组与多参、单位换算、保留源、并列诊断" {
  // 单参数数组(直接构造 EArray,不依赖 A 的新语法)
  let ctx = t_ctx_for_test()
  let sp = r2c_test_span()
  let arr = EArray(
    [
      EMeasure(1.0, Some(0.1), "1", "0.1", [{ name: "m", power: 1 }], sp, 1),
      EMeasure(20.0, Some(0.2), "20", "0.2", [{ name: "cm", power: 1 }], sp, 2),
      EMeasure(3.0, Some(0.3), "3", "0.3", [{ name: "m", power: 1 }], sp, 3),
    ],
    sp,
  )
  match r2_eval_math(ctx, "min", [arr], sp, empty_scope()) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (_, _, u) = m_display(m)
      // 20 cm = 0.2 m 最小;保留原显示单位 cm 与源
      assert_eq(u, "cm")
      assert_true(measure_sources(m).length() == 1)
    }
    Err(d) => abort("min 数组失败: \{d.message}")
  }
  // 多参数同量纲
  match r2c_math_src("max", ["2 m", "300 cm", "1 m"]) {
    Ok(v) => {
      let m = r2c_expect_measure(v)
      let (c, _, u) = m_display(m)
      assert_true(r2c_close(c, 300.0, 1.0e-12))
      assert_eq(u, "cm")
    }
    Err(d) => abort("max 多参数失败: \{d.message}")
  }
  // 不同量纲 → dimension
  let e1 = r2c_expect_math_err("min", ["2 m", "3 s"])
  assert_eq(e1.code, "dimension")
  // 空数组 → params
  let e2 = match r2_eval_math(ctx, "min", [EArray([], sp)], sp, empty_scope()) {
    Ok(_) => abort("空数组应报错")
    Err(d) => d
  }
  assert_eq(e2.code, "params")
  // 并列同源(同一个变量两次)不报错
  let out = t_run_lines(["a = 2 +/- 0.1 m", "min[a, a]"])
  if out.errors.length() == 0 {
    // run_cells 可用时验证:同一源并列返回 a
    let m = r2c_expect_measure(out.results[1].value)
    let (_, s, _) = m_display(m)
    assert_true(r2c_close(s, 0.1, 1.0e-12))
  }
  // 并列不同源(两个独立 ± 测量,同中心) → domain 提示
  let e3 = r2c_expect_math_err("min", ["2 +/- 0.1 m", "200 +/- 30 cm"])
  assert_eq(e3.code, "domain")
  assert_true(e3.message.contains("并列"))
  // 两个无误差的同数并列 → 允许(无不确定度歧义)
  match r2c_math_src("min", ["2 m", "200 cm"]) {
    Ok(VMeasure(m)) => {
      let (_, _, u) = m_display(m)
      assert_eq(u, "m")
    }
    _ => abort("无误差并列应返回第一项")
  }
  // 标量/纯数 min/max 保留选中项
  match r2c_math_src("min", ["3", "2", "5"]) {
    Ok(VInt(i)) => assert_eq(i, 2L)
    _ => abort("min 纯整数应保留 VInt")
  }
  // 混合量纲:无量纲与长度不可比
  let e4 = r2c_expect_math_err("max", ["1", "2 m"])
  assert_eq(e4.code, "dimension")
}

///|
test "R2C 数学: 一维数组逐项广播保留形状" {
  let ctx = t_ctx_for_test()
  let sp = r2c_test_span()
  // 直接用 VArray 调用广播
  let va = VArray({
    data: [VInt(4L), VInt(9L)],
    shape: [2],
    row_keys: ["1", "2"],
    source: "t",
    cleared: false,
    proto: None,
  })
  match r2c_math_apply(ctx, "sqrt", va, sp) {
    Ok(VArray(a)) => {
      assert_eq(a.data.length(), 2)
      assert_eq(a.shape, [2])
      assert_eq(a.row_keys, ["1", "2"])
      match a.data[0] {
        VReal(x) => assert_true(r2c_close(x, 2.0, 1.0e-15))
        _ => abort("sqrt 数组元素应为 VReal")
      }
    }
    _ => abort("sqrt 数组广播失败")
  }
}

// ===========================================================================
// 求解测试的 AST 构造辅助（不依赖 A 的 {} / var / == 新语法）
// ===========================================================================

///|
fn r2c_v(name : String) -> Expr {
  EVar(name, r2c_test_span())
}

///|
fn r2c_n(d : Double) -> Expr {
  ELitReal(d, d.to_string(), r2c_test_span())
}

///|
fn r2c_i(i : Int64) -> Expr {
  ELitInt(i, i.to_string(), r2c_test_span())
}

///|
fn r2c_op(op : String, l : Expr, r : Expr) -> Expr {
  EBinop(op, l, r, r2c_test_span())
}

///|
fn r2c_eqn(l : Expr, r : Expr) -> Expr {
  EEq(l, r, r2c_test_span())
}

///|
fn r2c_arr(elems : Array[Expr]) -> Expr {
  EArray(elems, r2c_test_span())
}

///|
fn r2c_atom(name : String) -> Array[UnitAtom] {
  [{ name, power: 1 }]
}

///|
fn r2c_measure_lit(
  center : Double,
  sigma : Double?,
  atoms : Array[UnitAtom],
) -> Expr {
  EMeasure(center, sigma, center.to_string(), "", atoms, r2c_test_span(), 1)
}

///|
fn r2c_declare(
  ctx : Ctx,
  name : String,
  atoms : Array[UnitAtom],
  text : String,
) -> Unit {
  ctx.env[name] = VVar({ name, unit: atoms, unit_text: text, dim_key: "" })
}

///|
fn r2c_run_solve(
  ctx : Ctx,
  eqs : Array[Expr],
  vars : Array[String],
) -> Result[Value, Diagnostic] {
  let varr = r2c_arr(vars.map(fn(n) { r2c_v(n) }))
  r2_dispatch_solve(ctx, "solve", [r2c_arr(eqs), varr], r2c_test_span(), empty_scope())
}

///|
fn r2c_expect_solution(v : Value) -> SolutionData {
  match v {
    VSolution(sol) => sol
    _ => abort("期望 VSolution, 实际: " + value_debug(v))
  }
}

///|
fn r2c_find_var(sol : SolutionData, name : String) -> SolutionVar {
  for sv in sol.vars {
    if sv.name == name {
      return sv
    }
  }
  abort("解中找不到变量 \{name}")
}

///|
fn r2c_var_real(sol : SolutionData, name : String) -> Double {
  match r2c_find_var(sol, name).value {
    VReal(d) => d
    _ => abort("变量 \{name} 应为 VReal")
  }
}

///|
fn r2c_var_measure(sol : SolutionData, name : String) -> Measure {
  match r2c_find_var(sol, name).value {
    VMeasure(m) => m
    _ => abort("变量 \{name} 应为 VMeasure")
  }
}

///|
fn r2c_expect_solve_err(
  ctx : Ctx,
  eqs : Array[Expr],
  vars : Array[String],
) -> Diagnostic {
  match r2c_run_solve(ctx, eqs, vars) {
    Ok(_) => abort("期望求解报错")
    Err(d) => d
  }
}

// ---- 线性方程组 ------------------------------------------------------------

///|
test "R2C 线性: 2x+y=5, x-y=1 → x=2,y=1; 变量顺序无关" {
  let ctx = t_ctx_for_test()
  let eqs = [
    r2c_eqn(r2c_op("+", r2c_op("*", r2c_i(2L), r2c_v("x")), r2c_v("y")), r2c_i(5L)),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L)),
  ]
  let v = match r2c_run_solve(ctx, eqs, ["x", "y"]) {
    Err(d) => abort("线性求解失败: \{d.message}")
    Ok(v) => v
  }
  let sol = r2c_expect_solution(v)
  assert_eq(sol.kind, "unique")
  assert_eq(sol.free_vars.length(), 0)
  assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-12))
  assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-12))
  assert_eq(r2c_find_var(sol, "x").state, "unique")
  assert_eq(sol.iterations, 0)
  guard sol.residual is Some(r) else { abort("unique 解应带 residual") }
  assert_true(r < 1.0e-9)
  // 变量顺序 {y,x}
  let eqs2 = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(5L)),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L)),
  ]
  let v2 = match r2c_run_solve(ctx, eqs2, ["y", "x"]) {
    Err(d) => abort("线性求解失败2: \{d.message}")
    Ok(v) => v
  }
  let sol2 = r2c_expect_solution(v2)
  assert_true(r2c_close(r2c_var_real(sol2, "x"), 3.0, 1.0e-12))
  assert_true(r2c_close(r2c_var_real(sol2, "y"), 2.0, 1.0e-12))
  assert_eq(sol2.vars[0].name, "y")
  assert_eq(sol2.vars[1].name, "x")
}

///|
test "R2C 线性: 欠定相容 → 自由变量、特解、参数式" {
  let ctx = t_ctx_for_test()
  // x + y == 2; 2x + 2y == 4
  let eqs = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L)),
    r2c_eqn(
      r2c_op(
        "*",
        r2c_i(2L),
        r2c_op("+", r2c_v("x"), r2c_v("y")),
      ),
      r2c_i(4L),
    ),
  ]
  let sol = match r2c_run_solve(ctx, eqs, ["x", "y"]) {
    Err(d) => abort("欠定求解失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "underdetermined")
  assert_eq(sol.free_vars, ["y"])
  assert_eq(r2c_find_var(sol, "y").state, "free")
  assert_eq(r2c_find_var(sol, "x").state, "unique")
  // 特解（自由变量 y=0）：x=2
  assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-12))
  assert_true(r2c_close(r2c_var_real(sol, "y"), 0.0, 1.0e-12))
  assert_true(sol.message.contains("欠定"))
  assert_true(sol.message.contains("x = 2"))
  assert_true(sol.message.contains("y"))
  guard sol.residual is Some(r) else { abort("欠定解应带 residual") }
  assert_true(r < 1.0e-9)
}

///|
test "R2C 线性: 矛盾无解 → inconsistent" {
  let ctx = t_ctx_for_test()
  // x + y == 2; 2x + 2y == 5
  let eqs = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L)),
    r2c_eqn(
      r2c_op("*", r2c_i(2L), r2c_op("+", r2c_v("x"), r2c_v("y"))),
      r2c_i(5L),
    ),
  ]
  let sol = match r2c_run_solve(ctx, eqs, ["x", "y"]) {
    Err(d) => abort("矛盾应返回 VSolution 而非诊断: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "inconsistent")
  assert_eq(sol.vars.length(), 0)
  assert_eq(sol.free_vars.length(), 0)
  assert_true(sol.message.contains("无解"))
  guard sol.residual is Some(r) else { abort("矛盾应带不一致量") }
  assert_true(r > 0.01)
  // 0 == 1 单方程矛盾
  let sol2 = match r2c_run_solve(ctx, [r2c_eqn(r2c_i(0L), r2c_i(1L))], ["x"]) {
    Err(d) => abort("0==1 应返回 inconsistent: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol2.kind, "inconsistent")
}

///|
test "R2C 线性: 矩形超定相容唯一 / 超定矛盾 / 单方程两未知量" {
  let ctx = t_ctx_for_test()
  // 3 个方程 2 个未知量，相容：x=2,y=1
  let eqs = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(3L)),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L)),
    r2c_eqn(r2c_v("x"), r2c_i(2L)),
  ]
  let sol = match r2c_run_solve(ctx, eqs, ["x", "y"]) {
    Err(d) => abort("超定相容失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "unique")
  assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-12))
  assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-12))
  // 超定矛盾
  let eqs2 = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(3L)),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L)),
    r2c_eqn(r2c_v("x"), r2c_i(3L)),
  ]
  let sol2 = match r2c_run_solve(ctx, eqs2, ["x", "y"]) {
    Err(d) => abort("超定矛盾应返回 inconsistent: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol2.kind, "inconsistent")
  // 单方程两未知量 → 欠定
  let sol3 = match r2c_run_solve(ctx, [r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L))], ["x", "y"]) {
    Err(d) => abort("单方程欠定失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol3.kind, "underdetermined")
  assert_eq(sol3.free_vars, ["y"])
  // 0 == 0 恒等 → 全自由
  let sol4 = match r2c_run_solve(ctx, [r2c_eqn(r2c_i(0L), r2c_i(0L))], ["x", "y"]) {
    Err(d) => abort("0==0 欠定失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol4.kind, "underdetermined")
  assert_eq(sol4.free_vars, ["x", "y"])
}

///|
test "R2C 线性: 新单变量唯一解返回标量; 旧多项式回归" {
  let ctx = t_ctx_for_test()
  // 2x + 1 == 5 → 标量 2
  match r2c_run_solve(ctx, [r2c_eqn(r2c_op("+", r2c_op("*", r2c_i(2L), r2c_v("x")), r2c_i(1L)), r2c_i(5L))], ["x"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 2.0, 1.0e-12))
    Ok(VSolution(sol)) => abort("新单变量线性唯一解应为标量 VReal, 实际 VSolution: " + sol.kind + " / " + sol.message)
    Ok(v) => abort("新单变量线性唯一解应为标量 VReal, 实际: " + value_debug(v))
    Err(d) => abort("新单变量线性失败: \{d.message}")
  }
  // 新单变量 2 次多项式 → 走旧精确根路径: x^2 == 4 → [-2,2]
  let eq2 = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_i(4L))
  match r2c_run_solve(ctx, [eq2], ["x"]) {
    Ok(VSeq(items)) => {
      assert_eq(items.length(), 2)
      let a = match items[0] { VReal(x) => x; _ => abort("根应为 VReal") }
      let b = match items[1] { VReal(x) => x; _ => abort("根应为 VReal") }
      assert_true(r2c_close(a, -2.0, 1.0e-12))
      assert_true(r2c_close(b, 2.0, 1.0e-12))
    }
    Ok(_) => abort("x^2==4 应返回两个根的 VSeq")
    Err(d) => abort("x^2==4 失败: \{d.message}")
  }
  // 新单变量 x^5+x^3==2 → 精确根 1（走旧 Sturm 路径）
  let eq5 = r2c_eqn(
    r2c_op(
      "+",
      r2c_op("^", r2c_v("x"), r2c_i(5L)),
      r2c_op("^", r2c_v("x"), r2c_i(3L)),
    ),
    r2c_i(2L),
  )
  match r2c_run_solve(ctx, [eq5], ["x"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 1.0, 1.0e-9))
    _ => abort("x^5+x^3==2 应返回唯一实根标量 1")
  }
  // x^2 == -1 → 空序列（无实根）
  let eqn1 = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_i(-1L))
  match r2c_run_solve(ctx, [eqn1], ["x"]) {
    Ok(VSeq(items)) => assert_eq(items.length(), 0)
    _ => abort("x^2==-1 应返回空实根序列")
  }
  // 六次：保留旧次数诊断（新单变量多项式 > 5 不静默近似）
  let eq6 = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(6L)), r2c_i(1L))
  let d = r2c_expect_solve_err(ctx, [eq6], ["x"])
  assert_eq(d.code, "solve")
  assert_true(d.message.contains("一至五次"))
}

///|
test "R2C 线性: 非线性报 solve 并建议 nsolve; 重复未知量/保留名 params" {
  let ctx = t_ctx_for_test()
  // 单变量非线性：sin[x] == x
  let eq = r2c_eqn(ECall("sin", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  let d = r2c_expect_solve_err(ctx, [eq], ["x"])
  assert_eq(d.code, "solve")
  assert_true(d.message.contains("nsolve"))
  // 多变量非线性: x^2 + y == 3
  let eq2 = r2c_eqn(
    r2c_op("+", r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_v("y")),
    r2c_i(3L),
  )
  let d2 = r2c_expect_solve_err(ctx, [eq2], ["x", "y"])
  assert_eq(d2.code, "solve")
  assert_true(d2.message.contains("nsolve"))
  // 单变量带量纲的非线性（abs 含未知量）→ solve 诊断并建议 nsolve
  let eq3 = r2c_eqn(
    ECall("abs", [r2c_v("x")], r2c_test_span()),
    r2c_meas(2.0, None, r2c_atom("m")),
  )
  let d3 = r2c_expect_solve_err(ctx, [eq3], ["x"])
  assert_eq(d3.code, "solve")
  assert_true(d3.message.contains("nsolve"))
  // 重复未知量
  let d4 = r2c_expect_solve_err(
    ctx, [r2c_eqn(r2c_v("x"), r2c_i(1L))], ["x", "x"],
  )
  assert_eq(d4.code, "params")
  assert_true(d4.message.contains("重复"))
  // 保留名未知量（e）
  let d5 = r2c_expect_solve_err(
    ctx, [r2c_eqn(r2c_v("e"), r2c_i(1L))], ["e"],
  )
  assert_eq(d5.code, "params")
}

///|
test "R2C 量纲: 带单位线性系统 d=6 m, t=2 s（声明与自动推断两路）" {
  // 预声明 @m/@s
  let ctx = t_ctx_for_test()
  r2c_declare(ctx, "d", r2c_atom("m"), "m")
  r2c_declare(ctx, "t", r2c_atom("s"), "s")
  // d == (3 m/s) * t
  let eq1 = r2c_eqn(
    r2c_v("d"),
    r2c_op(
      "*",
      r2c_op(
        "/",
        r2c_measure_lit(3.0, None, r2c_atom("m")),
        r2c_measure_lit(1.0, None, r2c_atom("s")),
      ),
      r2c_v("t"),
    ),
  )
  // d + 2 m == 8 m
  let eq2 = r2c_eqn(
    r2c_op("+", r2c_v("d"), r2c_measure_lit(2.0, None, r2c_atom("m"))),
    r2c_measure_lit(8.0, None, r2c_atom("m")),
  )
  let sol = match r2c_run_solve(ctx, [eq1, eq2], ["d", "t"]) {
    Err(d) => abort("带单位求解失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "unique")
  let dm = r2c_var_measure(sol, "d")
  let (dc, dsig, du) = m_display(dm)
  assert_true(r2c_close(dc, 6.0, 1.0e-12))
  assert_true(dsig == 0.0) // 不伪造不确定度
  assert_eq(du, "m")
  let tm = r2c_var_measure(sol, "t")
  let (tc, tsig, tu) = m_display(tm)
  assert_true(r2c_close(tc, 2.0, 1.0e-12))
  assert_true(tsig == 0.0)
  assert_eq(tu, "s")
  // 不预声明：由方程推断 d=m, t=s，逐变量尺度不同也能解
  let ctx2 = t_ctx_for_test()
  let sol2 = match r2c_run_solve(ctx2, [eq1, eq2], ["d", "t"]) {
    Err(d) => abort("自动推断量纲求解失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol2.kind, "unique")
  let (dc2, _, du2) = m_display(r2c_var_measure(sol2, "d"))
  let (tc2, _, tu2) = m_display(r2c_var_measure(sol2, "t"))
  assert_true(r2c_close(dc2, 6.0, 1.0e-12))
  assert_true(r2c_close(tc2, 2.0, 1.0e-12))
  assert_eq(du2, "m")
  assert_eq(tu2, "s")
}

///|
test "R2C 量纲: d==3 s 与 @m 声明冲突，迭代前诊断" {
  let ctx = t_ctx_for_test()
  r2c_declare(ctx, "d", r2c_atom("m"), "m")
  r2c_declare(ctx, "t", r2c_atom("s"), "s")
  let eq = r2c_eqn(
    r2c_v("d"),
    r2c_measure_lit(3.0, None, r2c_atom("s")),
  )
  let d = r2c_expect_solve_err(ctx, [eq], ["d", "t"])
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("量纲"))
  assert_true(d.message.contains("m"))
  assert_true(d.message.contains("s"))
  // d 未声明时 d 可推断为 s，不冲突；但 t 无证据 → 要求补声明
  let ctx2 = t_ctx_for_test()
  let eq2 = r2c_eqn(
    r2c_v("d"),
    r2c_measure_lit(3.0, None, r2c_atom("s")),
  )
  let d2 = r2c_expect_solve_err(ctx2, [eq2], ["d", "t"])
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("t"))
  assert_true(d2.message.contains("var"))
}

///|
test "R2C 量纲: 证据不足提示声明; 纯数默认无量纲; 自由变量带单位与声明" {
  // 纯数欠定：默认无量纲
  let ctx = t_ctx_for_test()
  let sol = match r2c_run_solve(ctx, [r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L))], ["x", "y"]) {
    Err(d) => abort("纯数欠定失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "underdetermined")
  assert_true(r2c_find_var(sol, "x").value is VReal(_))
  // 带量纲证据但 t 无约束 → 要求声明
  let ctx2 = t_ctx_for_test()
  let eq = r2c_eqn(r2c_v("d"), r2c_measure_lit(3.0, None, r2c_atom("m")))
  let err = r2c_expect_solve_err(ctx2, [eq], ["d", "t"])
  assert_eq(err.code, "dimension")
  assert_true(err.message.contains("t"))
  // 补声明 t @s 后：欠定，t 为自由变量（0 s，state=free），通解/特解可见
  r2c_declare(ctx2, "t", r2c_atom("s"), "s")
  let sol2 = match r2c_run_solve(ctx2, [eq], ["d", "t"]) {
    Err(d) => abort("声明后欠定失败: \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol2.kind, "underdetermined")
  assert_eq(sol2.free_vars, ["t"])
  assert_eq(r2c_find_var(sol2, "t").state, "free")
  let (tc, _, tu) = m_display(r2c_var_measure(sol2, "t"))
  assert_true(tc == 0.0)
  assert_eq(tu, "s")
  let (dc, _, du) = m_display(r2c_var_measure(sol2, "d"))
  assert_true(r2c_close(dc, 3.0, 1.0e-12))
  assert_eq(du, "m")
  // 单位换算：声明 d @cm 时以 cm 显示
  let ctx3 = t_ctx_for_test()
  r2c_declare(ctx3, "d", r2c_atom("cm"), "cm")
  let eq3 = r2c_eqn(
    r2c_v("d"),
    r2c_measure_lit(3.0, None, r2c_atom("m")),
  )
  let sol3 = match r2c_run_solve(ctx3, [eq3], ["d"]) {
    Err(d) => abort("cm 换算失败: \{d.message}")
    Ok(v) => v
  }
  match sol3 {
    VMeasure(m) => {
      let (c, _, u) = m_display(m)
      assert_true(r2c_close(c, 300.0, 1.0e-9))
      assert_eq(u, "cm")
    }
    _ => abort("单变量带单位唯一解应为 VMeasure")
  }
}

///|
test "R2C 线性: 病态系统返回 ill-posed，不伪造精确解" {
  let ctx = t_ctx_for_test()
  // x + y == 2; x + (1+1e-12) y == 2 + 1e-12 （条件数约 1e12）
  let a = r2c_i(1L)
  let b = r2c_n(1.0e-12)
  let eq1 = r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L))
  let eq2 = r2c_eqn(
    r2c_op(
      "+",
      r2c_v("x"),
      r2c_op("*", r2c_op("+", r2c_i(1L), b), r2c_v("y")),
    ),
    r2c_op("+", r2c_i(2L), b),
  )
  let sol = match r2c_run_solve(ctx, [eq1, eq2], ["x", "y"]) {
    Err(d) => abort("病态应返回 VSolution(ill-posed): \{d.message}")
    Ok(v) => r2c_expect_solution(v)
  }
  assert_eq(sol.kind, "ill-posed")
  assert_eq(sol.vars.length(), 0)
  assert_true(sol.message.contains("病态"))
  assert_true(sol.message.contains("条件数"))
  let _ = a
}

// ===========================================================================
// nsolve 测试辅助
// ===========================================================================

///|
fn r2c_meas(center : Double, sigma : Double?, atoms : Array[UnitAtom]) -> Expr {
  EMeasure(center, sigma, center.to_string(), "", atoms, r2c_test_span(), 1)
}

///|
fn r2c_guess1(name : String, g : Expr) -> Expr {
  r2c_arr([r2c_v(name), g])
}

///|
fn r2c_guessN(names : Array[String], gs : Array[Expr]) -> Expr {
  let pairs : Array[Expr] = []
  for i in 0..<names.length() {
    pairs.push(r2c_arr([r2c_v(names[i]), gs[i]]))
  }
  r2c_arr(pairs)
}

///|
fn r2c_run_nsolve(
  ctx : Ctx,
  eqs : Array[Expr],
  guesses : Expr,
  opts : Array[Expr],
) -> Result[Value, Diagnostic] {
  let args : Array[Expr] = [r2c_arr(eqs), guesses]
  for o in opts {
    args.push(o)
  }
  r2_dispatch_solve(ctx, "nsolve", args, r2c_test_span(), empty_scope())
}

///|
fn r2c_expect_nsolve_err(
  ctx : Ctx,
  eqs : Array[Expr],
  guesses : Expr,
  opts : Array[Expr],
) -> Diagnostic {
  match r2c_run_nsolve(ctx, eqs, guesses, opts) {
    Ok(v) => abort("期望 nsolve 报错，实际: " + value_debug(v))
    Err(d) => d
  }
}

///|
test "R2C nsolve: cos[x]==x ≈ 0.7390851332（单变量标量）" {
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(ECall("cos", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), []) {
    Ok(VReal(x)) => {
      assert_true(r2c_close(x, 0.7390851332151607, 1.0e-9))
    }
    Ok(v) => abort("单变量 nsolve 应返回标量 VReal, 实际: " + value_debug(v))
    Err(d) => abort("nsolve cos[x]==x 失败: " + d.message)
  }
  // reportFlag=1：单变量也返回 VSolution，带逐式残差/迭代数/状态
  let opt = r2c_arr([r2c_n(1.0e-8), r2c_i(100L), r2c_i(0L), r2c_i(1L)])
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), [opt]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_eq(sol.vars.length(), 1)
      assert_eq(sol.vars[0].name, "x")
      assert_eq(sol.vars[0].state, "approximate")
      assert_true(sol.iterations > 0)
      guard sol.residual is Some(r) else { abort("nsolve 应带 residual") }
      assert_true(r <= 1.0e-8)
      assert_true(sol.message.contains("逐式残差"))
      assert_true(sol.message.contains("迭代"))
      assert_true(sol.message.contains("初值"))
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 0.7390851332151607, 1.0e-9))
        _ => abort("x 应为 VReal")
      }
    }
    Ok(v) => abort("reportFlag=1 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("reportFlag nsolve 失败: " + d.message)
  }
}

///|
test "R2C nsolve: 耦合非线性系统 x^2+y^2==5, x-y==1 → 局部解 (2,1)" {
  let ctx = t_ctx_for_test()
  let eq1 = r2c_eqn(
    r2c_op(
      "+",
      r2c_op("^", r2c_v("x"), r2c_i(2L)),
      r2c_op("^", r2c_v("y"), r2c_i(2L)),
    ),
    r2c_i(5L),
  )
  let eq2 = r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L))
  let guesses = r2c_guessN(["x", "y"], [r2c_n(2.2), r2c_n(1.1)])
  match r2c_run_nsolve(ctx, [eq1, eq2], guesses, []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_eq(sol.vars.length(), 2)
      assert_eq(r2c_find_var(sol, "x").state, "approximate")
      assert_eq(r2c_find_var(sol, "y").state, "approximate")
      assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-8))
      assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-8))
      assert_true(sol.iterations > 0)
      guard sol.residual is Some(r) else { abort("多变量 nsolve 应带 residual") }
      assert_true(r <= 1.0e-8)
      assert_true(sol.message.contains("逐式残差"))
      assert_true(sol.message.contains("局部"))
    }
    Ok(v) => abort("耦合 nsolve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("耦合 nsolve 失败: " + d.message)
  }
}

///|
test "R2C nsolve: 带量纲 (2 m/s^2)t^2==8 m, t0=1 s → 2 s（VMeasure, sigma=0）" {
  let ctx = t_ctx_for_test()
  let lhs = r2c_op(
    "*",
    r2c_meas(2.0, None, [{ name: "m", power: 1 }, { name: "s", power: -2 }]),
    r2c_op("^", r2c_v("t"), r2c_i(2L)),
  )
  let eq = r2c_eqn(lhs, r2c_meas(8.0, None, r2c_atom("m")))
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("t", r2c_meas(1.0, None, r2c_atom("s"))), []) {
    Ok(VMeasure(m)) => {
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-8))
      assert_true(s == 0.0) // 不伪造不确定度
      assert_eq(u, "s")
    }
    Ok(v) => abort("带量纲 nsolve 应返回 VMeasure, 实际: " + value_debug(v))
    Err(d) => abort("带量纲 nsolve 失败: " + d.message)
  }
  // 预声明 var t @s 且用 t^2==4 s^2 的等价形式
  let ctx2 = t_ctx_for_test()
  r2c_declare(ctx2, "t", r2c_atom("s"), "s")
  let eq2 = r2c_eqn(
    r2c_op("^", r2c_v("t"), r2c_i(2L)),
    r2c_meas(4.0, None, [{ name: "s", power: 2 }]),
  )
  match r2c_run_nsolve(ctx2, [eq2], r2c_guess1("t", r2c_meas(1.0, None, r2c_atom("s"))), []) {
    Ok(VMeasure(m)) => {
      let (c, _, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-8))
      assert_eq(u, "s")
    }
    Ok(v) => abort("声明后 nsolve 应返回 VMeasure, 实际: " + value_debug(v))
    Err(d) => abort("声明后 nsolve 失败: " + d.message)
  }
}

///|
test "R2C nsolve: 初值相关（局部解）与无实根不伪造" {
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_i(4L))
  // 初值 1 → +2；初值 -1 → -2
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(1.0)), []) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 2.0, 1.0e-9))
    _ => abort("x0=1 应得 +2")
  }
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(-1.0)), []) {
    Ok(VReal(x)) => assert_true(r2c_close(x, -2.0, 1.0e-9))
    _ => abort("x0=-1 应得 -2")
  }
  // x^2 + 1 == 0：无实根 → 明确报错，绝不伪报实根
  let eqn = r2c_eqn(
    r2c_op("+", r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_i(1L)),
    r2c_i(0L),
  )
  let d = r2c_expect_nsolve_err(ctx, [eqn], r2c_guess1("x", r2c_i(0L)), [])
  assert_eq(d.code, "solve")
  assert_true(d.message.contains("未收敛"))
  assert_true(d.message.contains("残差"))
  // 小于最大迭代次数时明确报未收敛
  let eqc = r2c_eqn(ECall("cos", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  let d2 = r2c_expect_nsolve_err(
    ctx, [eqc], r2c_guess1("x", r2c_n(0.7)),
    [r2c_arr([r2c_n(1.0e-12), r2c_i(1L)])],
  )
  assert_eq(d2.code, "solve")
  assert_true(d2.message.contains("未收敛"))
  // 容差更紧仍可收敛
  match r2c_run_nsolve(
    ctx, [eqc], r2c_guess1("x", r2c_n(0.7)),
    [r2c_arr([r2c_n(1.0e-13), r2c_i(100L)])],
  ) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 0.7390851332151607, 1.0e-11))
    Ok(v) => abort("紧容差应返回标量, 实际: " + value_debug(v))
    Err(d) => abort("紧容差 nsolve 失败: " + d.message)
  }
}

///|
test "R2C nsolve: 取消标志与 maxIter=0 → canceled 结果；配置校验" {
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(ECall("cos", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  let opt = r2c_arr([r2c_n(1.0e-8), r2c_i(100L), r2c_i(1L)])
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), [opt]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "canceled")
      assert_eq(sol.iterations, 0)
      assert_eq(sol.vars.length(), 0)
      assert_true(sol.message.contains("取消"))
      assert_true(sol.message.contains("Worker"))
    }
    Ok(v) => abort("cancelFlag=1 应返回 canceled VSolution, 实际: " + value_debug(v))
    Err(d) => abort("取消不应报错: " + d.message)
  }
  // maxIter=0 同样取消
  let opt2 = r2c_arr([r2c_n(1.0e-8), r2c_i(0L)])
  match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), [opt2]) {
    Ok(VSolution(sol)) => assert_eq(sol.kind, "canceled")
    _ => abort("maxIter=0 应返回 canceled")
  }
  // 非法 tol / maxIter
  let opt3 = r2c_arr([r2c_n(0.0), r2c_i(100L)])
  let d = r2c_expect_nsolve_err(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), [opt3])
  assert_eq(d.code, "params")
  let opt4 = r2c_arr([r2c_n(1.0e-8), r2c_n(2.5)])
  let d4 = r2c_expect_nsolve_err(ctx, [eq], r2c_guess1("x", r2c_n(0.7)), [opt4])
  assert_eq(d4.code, "params")
}

///|
test "R2C nsolve: 量纲冲突与初值单位不匹配在迭代前诊断" {
  // d==3 s，初值 1 m → d 被初值固定为 m，与 s 冲突
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(r2c_v("d"), r2c_meas(3.0, None, r2c_atom("s")))
  let d = r2c_expect_nsolve_err(ctx, [eq], r2c_guess1("d", r2c_meas(1.0, None, r2c_atom("m"))), [])
  assert_eq(d.code, "dimension")
  assert_true(d.message.contains("量纲"))
  // 方程推断 t 为 s，但初值是无量纲纯数 1 → 初值量纲不匹配
  let ctx2 = t_ctx_for_test()
  let eq2 = r2c_eqn(
    r2c_op(
      "*",
      r2c_meas(2.0, None, [{ name: "m", power: 1 }, { name: "s", power: -2 }]),
      r2c_op("^", r2c_v("t"), r2c_i(2L)),
    ),
    r2c_meas(8.0, None, r2c_atom("m")),
  )
  let d2 = r2c_expect_nsolve_err(ctx2, [eq2], r2c_guess1("t", r2c_i(1L)), [])
  assert_eq(d2.code, "dimension")
  assert_true(d2.message.contains("初值量纲"))
  assert_true(d2.message.contains("s"))
  // 初值带单位但方程本应无量纲
  let ctx3 = t_ctx_for_test()
  let eq3 = r2c_eqn(ECall("cos", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  let d3 = r2c_expect_nsolve_err(
    ctx3, [eq3], r2c_guess1("x", r2c_meas(1.0, None, r2c_atom("m"))), [],
  )
  assert_eq(d3.code, "dimension")
  // 欠定：方程数 < 未知数
  let ctx4 = t_ctx_for_test()
  let eq4 = r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(2L))
  let d4 = r2c_expect_nsolve_err(
    ctx4, [eq4], r2c_guessN(["x", "y"], [r2c_n(0.5), r2c_n(0.5)]), [],
  )
  assert_eq(d4.code, "solve")
  assert_true(d4.message.contains("欠定"))
}

///|
test "R2C nsolve: abs/ln 的域诊断; sqrt/ln 方程可求根" {
  let ctx = t_ctx_for_test()
  // abs 在 0 处不可导 → domain
  let eqa = r2c_eqn(
    ECall("abs", [r2c_v("x")], r2c_test_span()),
    r2c_i(1L),
  )
  let da = r2c_expect_nsolve_err(ctx, [eqa], r2c_guess1("x", r2c_i(0L)), [])
  assert_eq(da.code, "domain")
  assert_true(da.message.contains("不可导"))
  // ln[x] == -1 → x = e^{-1}
  let eql = r2c_eqn(
    ECall("ln", [r2c_v("x")], r2c_test_span()),
    r2c_i(-1L),
  )
  match r2c_run_nsolve(ctx, [eql], r2c_guess1("x", r2c_n(1.0)), []) {
    Ok(VReal(x)) => assert_true(r2c_close(x, @math.exp(-1.0), 1.0e-8))
    Ok(v) => abort("ln 方程应返回标量, 实际: " + value_debug(v))
    Err(d) => abort("ln 方程 nsolve 失败: " + d.message)
  }
}

///|
test "R2C nsolve: 用户纯公式; 超定相容; 已知测量按中心值" {
  // 公式 f[x] := cos[x] - x → nsolve[f[x]==0, {x,0.7}]
  let ctx = t_ctx_for_test()
  let body = r2c_op(
    "-",
    ECall("cos", [r2c_v("x")], r2c_test_span()),
    r2c_v("x"),
  )
  ctx.formulas["f"] = {
    name: "f",
    params: ["x"],
    outputs: [],
    body: SExpr(body),
  }
  let eqf = r2c_eqn(ECall("f", [r2c_v("x")], r2c_test_span()), r2c_i(0L))
  match r2c_run_nsolve(ctx, [eqf], r2c_guess1("x", r2c_n(0.7)), []) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 0.7390851332151607, 1.0e-8))
    Ok(v) => abort("公式 nsolve 应返回标量, 实际: " + value_debug(v))
    Err(d) => abort("公式 nsolve 失败: " + d.message)
  }
  // 超定相容：x+y==3, x-y==1, x==2 → (2,1)，逐式残差均小
  let ctx2 = t_ctx_for_test()
  let eqs = [
    r2c_eqn(r2c_op("+", r2c_v("x"), r2c_v("y")), r2c_i(3L)),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(1L)),
    r2c_eqn(r2c_v("x"), r2c_i(2L)),
  ]
  match r2c_run_nsolve(ctx2, eqs, r2c_guessN(["x", "y"], [r2c_n(1.5), r2c_n(1.5)]), []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-8))
      assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-8))
      guard sol.residual is Some(r) else { abort("应带 residual") }
      assert_true(r <= 1.0e-8)
    }
    Ok(v) => abort("超定 nsolve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("超定 nsolve 失败: " + d.message)
  }
  // 已知带 ± 测量值 a=2±0.1 求 x^2==a：按中心值，不伪造不确定度
  let ctx3 = t_ctx_for_test()
  let ma = match measure_make(2.0, 0.1, [], "t:a") {
    Ok(m) => m
    Err(_) => abort("measure_make 失败")
  }
  ctx3.env["a"] = VMeasure(ma)
  let eqm = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_v("a"))
  let opt = r2c_arr([r2c_n(1.0e-8), r2c_i(100L), r2c_i(0L), r2c_i(1L)])
  match r2c_run_nsolve(ctx3, [eqm], r2c_guess1("x", r2c_n(1.0)), [opt]) {
    Ok(VSolution(sol)) => {
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不传播"))
      assert_eq(sol.vars[0].state, "approximate")
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 2.0.sqrt(), 1.0e-8))
        _ => abort("按中心值求解的无量纲根应为 VReal（不附带不确定度）")
      }
    }
    Ok(v) => abort("测量中心值 reportFlag=1 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("测量中心值 nsolve 失败: " + d.message)
  }
  // 未带 reportFlag，但读入了非零 ± 测量值 → 自动返回 VSolution 以明确标注“按中心值求解”
  match r2c_run_nsolve(ctx3, [eqm], r2c_guess1("x", r2c_n(1.0)), []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_eq(sol.vars.length(), 1)
      assert_eq(sol.vars[0].state, "approximate")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不传播"))
      guard sol.residual is Some(r) else { abort("应带 residual") }
      assert_true(r <= 1.0e-8)
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 2.0.sqrt(), 1.0e-8))
        _ => abort("按中心值求解的无量纲根应为 VReal（不附带不确定度）")
      }
    }
    Ok(v) => abort("含 ± 测量值的单变量 nsolve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("测量中心值 nsolve 失败2: " + d.message)
  }
}

///|
test "R2C nsolve: 初值带 ± 不确定度 → 自动 VSolution 标注按中心值、不伪造 sigma" {
  // 带误差的无量纲初值：nsolve[cos[x]==x, {x, 0.7 +/- 0.01}]
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(ECall("cos", [r2c_v("x")], r2c_test_span()), r2c_v("x"))
  let g = r2c_arr([r2c_v("x"), r2c_meas(0.7, Some(0.01), [])])
  match r2c_run_nsolve(ctx, [eq], g, []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_eq(sol.vars[0].state, "approximate")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不传播"))
      assert_true(sol.message.contains("不伪造"))
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 0.7390851332151607, 1.0e-8))
        _ => abort("cos 根应为 VReal")
      }
    }
    Ok(v) => abort("初值带 ± 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("初值带 ± 的 nsolve 失败: " + d.message)
  }
  // 带误差的带单位初值：nsolve[(2 m/s^2)t^2==8 m, {t, 1 +/- 0.01 s}]
  let ctx2 = t_ctx_for_test()
  let eq2 = r2c_eqn(
    r2c_op(
      "*",
      r2c_meas(2.0, None, [{ name: "m", power: 1 }, { name: "s", power: -2 }]),
      r2c_op("^", r2c_v("t"), r2c_i(2L)),
    ),
    r2c_meas(8.0, None, r2c_atom("m")),
  )
  let g2 = r2c_arr([r2c_v("t"), r2c_meas(1.0, Some(0.01), r2c_atom("s"))])
  match r2c_run_nsolve(ctx2, [eq2], g2, []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "nsolve")
      assert_eq(sol.vars[0].state, "approximate")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不传播"))
      let m = match sol.vars[0].value {
        VMeasure(m) => m
        _ => abort("t 应为 VMeasure")
      }
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-8))
      assert_true(s == 0.0) // 不把初值的 ± 伪造成解的 sigma
      assert_eq(u, "s")
    }
    Ok(v) => abort("带 ± 单位初值应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("带 ± 单位初值 nsolve 失败: " + d.message)
  }
  // 方程中直接写 ± 测量字面量：nsolve[x^2 == 2 +/- 0.1, {x,1}]
  let ctx3 = t_ctx_for_test()
  let eq3 = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(2L)),
    r2c_meas(2.0, Some(0.1), []),
  )
  match r2c_run_nsolve(ctx3, [eq3], r2c_guess1("x", r2c_n(1.0)), []) {
    Ok(VSolution(sol)) => {
      assert_true(sol.message.contains("中心值"))
      assert_eq(sol.vars[0].state, "approximate")
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 2.0.sqrt(), 1.0e-8))
        _ => abort("根应为 VReal")
      }
    }
    Ok(v) => abort("方程含 ± 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("方程含 ± nsolve 失败: " + d.message)
  }
}

///|
test "R2C 线性: 新单变量带量纲 2–5 次多项式精确根 + 单位还原" {
  // x^2 == 4 m^2 → -2 m, 2 m（无声明 → 规范单位 m）
  let ctx = t_ctx_for_test()
  let eq = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(2L)),
    EMeasure(4.0, None, "4", "", [{ name: "m", power: 2 }], r2c_test_span(), 1),
  )
  match r2c_run_solve(ctx, [eq], ["x"]) {
    Ok(VSeq(items)) => {
      assert_eq(items.length(), 2)
      let r0 = match items[0] {
        VMeasure(m) => m
        _ => abort("单位根应为 VMeasure")
      }
      let r1 = match items[1] {
        VMeasure(m) => m
        _ => abort("单位根应为 VMeasure")
      }
      let (c0, s0, u0) = m_display(r0)
      let (c1, s1, u1) = m_display(r1)
      assert_true(r2c_close(c0, -2.0, 1.0e-12))
      assert_true(r2c_close(c1, 2.0, 1.0e-12))
      assert_true(s0 == 0.0)
      assert_true(s1 == 0.0)
      assert_eq(u0, "m")
      assert_eq(u1, "m")
    }
    Ok(v) => abort("x^2==4 m^2 应返回两个 VMeasure 根, 实际: " + value_debug(v))
    Err(d) => abort("带单位 x^2==4 m^2 失败: " + d.message)
  }
  // 声明 @cm → 显示为 ±200 cm
  let ctx2 = t_ctx_for_test()
  r2c_declare(ctx2, "x", r2c_atom("cm"), "cm")
  let eq2 = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(2L)),
    EMeasure(4.0, None, "4", "", [{ name: "m", power: 2 }], r2c_test_span(), 1),
  )
  match r2c_run_solve(ctx2, [eq2], ["x"]) {
    Ok(VSeq(items)) => {
      assert_eq(items.length(), 2)
      let r0 = match items[0] {
        VMeasure(m) => m
        _ => abort("根应为 VMeasure")
      }
      let (c0, _, u0) = m_display(r0)
      assert_true(r2c_close(c0, -200.0, 1.0e-9))
      assert_eq(u0, "cm")
    }
    _ => abort("声明 @cm 后应返回 VMeasure 根序列")
  }
  // x^3 == 8 m^3 → 2 m 单根
  let ctx3 = t_ctx_for_test()
  let eq3 = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(3L)),
    EMeasure(8.0, None, "8", "", [{ name: "m", power: 3 }], r2c_test_span(), 1),
  )
  match r2c_run_solve(ctx3, [eq3], ["x"]) {
    Ok(VMeasure(m)) => {
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-9))
      assert_true(s == 0.0)
      assert_eq(u, "m")
    }
    Ok(v) => abort("x^3==8 m^3 应返回单根 VMeasure, 实际: " + value_debug(v))
    Err(d) => abort("带单位立方失败: " + d.message)
  }
  // (x + 1 m)^2 == 0 → 重根 -1 m
  let ctx4 = t_ctx_for_test()
  let eq4 = r2c_eqn(
    r2c_op(
      "+",
      r2c_op(
        "+",
        r2c_op("^", r2c_v("x"), r2c_i(2L)),
        r2c_op("*", r2c_meas(2.0, None, r2c_atom("m")), r2c_v("x")),
      ),
      EMeasure(1.0, None, "1", "", [{ name: "m", power: 2 }], r2c_test_span(), 1),
    ),
    r2c_meas(0.0, None, [{ name: "m", power: 2 }]),
  )
  match r2c_run_solve(ctx4, [eq4], ["x"]) {
    Ok(VMeasure(m)) => {
      let (c, _, u) = m_display(m)
      assert_true(r2c_close(c, -1.0, 1.0e-8))
      assert_eq(u, "m")
    }
    Ok(v) => abort("重根应返回单根 VMeasure, 实际: " + value_debug(v))
    Err(d) => abort("带单位重根失败: " + d.message)
  }
  // x^2 == -4 m^2 → 无实根 → 空序列（旧多项式行为）
  let ctx5 = t_ctx_for_test()
  let eq5 = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(2L)),
    r2c_meas(-4.0, None, [{ name: "m", power: 2 }]),
  )
  match r2c_run_solve(ctx5, [eq5], ["x"]) {
    Ok(VSeq(items)) => assert_eq(items.length(), 0)
    Ok(v) => abort("无实根应为空序列, 实际: " + value_debug(v))
    Err(d) => abort("带单位无实根失败: " + d.message)
  }
  // 六次带单位：次数过高 → solve 诊断
  let ctx6 = t_ctx_for_test()
  let eq6 = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(6L)),
    r2c_meas(1.0, None, [{ name: "m", power: 6 }]),
  )
  let d6 = r2c_expect_solve_err(ctx6, [eq6], ["x"])
  assert_eq(d6.code, "solve")
  assert_true(d6.message.contains("一至五次"))
}

///|
fn r2c_make_m(center : Double, sigma : Double, atoms : Array[UnitAtom]) -> Measure {
  match measure_make(center, sigma, atoms, "t:m") {
    Ok(m) => m
    Err(s) => abort("measure_make 失败: " + s)
  }
}

///|
test "R2C solve: 单变量读入非零 ± 测量 → 自动 VSolution 按中心值；σ=0 普通仍标量" {
  // a = 2 ± 0.1（无量纲）；solve[{x==a},{x}] → VSolution(kind=unique, state=unique)
  let ctx = t_ctx_for_test()
  ctx.env["a"] = VMeasure(r2c_make_m(2.0, 0.1, []))
  let eqa = r2c_eqn(r2c_v("x"), r2c_v("a"))
  match r2c_run_solve(ctx, [eqa], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars.length(), 1)
      assert_eq(sol.vars[0].name, "x")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不传播"))
      assert_true(sol.message.contains("不伪造"))
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 2.0, 1.0e-12))
        _ => abort("线性单变量按中心值解应为 VReal")
      }
      guard sol.residual is Some(r) else { abort("应带 backward error") }
      assert_true(r < 1.0e-9)
    }
    Ok(v) => abort("含 ± 的单变量 solve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("含 ± 的单变量 solve 失败: " + d.message)
  }
  // b = 2 ± 0.1 m；solve[{x==b},{x}] → VSolution, value VMeasure 2 m, sigma=0
  let ctx2 = t_ctx_for_test()
  ctx2.env["b"] = VMeasure(r2c_make_m(2.0, 0.1, r2c_atom("m")))
  let eqb = r2c_eqn(r2c_v("x"), r2c_v("b"))
  match r2c_run_solve(ctx2, [eqb], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不伪造"))
      let m = match sol.vars[0].value {
        VMeasure(m) => m
        _ => abort("带单位根应为 VMeasure")
      }
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-12))
      assert_true(s == 0.0) // 不把输入的 ± 伪造成解的 sigma
      assert_eq(u, "m")
    }
    Ok(v) => abort("含 ± 单位单变量 solve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("含 ± 单位单变量 solve 失败: " + d.message)
  }
  // 带 ± 的无量纲多项式：a=2±0.1；solve[{x^2==a},{x}] → VSolution + VArray 根序列
  let eqp = r2c_eqn(r2c_op("^", r2c_v("x"), r2c_i(2L)), r2c_v("a"))
  match r2c_run_solve(ctx, [eqp], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars.length(), 1)
      assert_eq(sol.vars[0].name, "x")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      assert_true(sol.message.contains("不伪造"))
      match sol.vars[0].value {
        VArray(a) => {
          assert_eq(a.data.length(), 2)
          let r0 = match a.data[0] {
            VReal(x) => x
            _ => abort("根应为 VReal")
          }
          let r1 = match a.data[1] {
            VReal(x) => x
            _ => abort("根应为 VReal")
          }
          assert_true(r2c_close(r0, -2.0.sqrt(), 1.0e-10))
          assert_true(r2c_close(r1, 2.0.sqrt(), 1.0e-10))
        }
        _ => abort("多项式根序列应为 VArray")
      }
    }
    Ok(v) => abort("含 ± 多项式 solve 应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("含 ± 多项式 solve 失败: " + d.message)
  }
  // 带 ± 的带单位多项式：b=2±0.1 m；solve[{x^2==b*b},{x}] → VArray 的 ±2 m
  let eqpb = r2c_eqn(
    r2c_op("^", r2c_v("x"), r2c_i(2L)),
    r2c_op("*", r2c_v("b"), r2c_v("b")),
  )
  match r2c_run_solve(ctx2, [eqpb], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      match sol.vars[0].value {
        VArray(a) => {
          assert_eq(a.data.length(), 2)
          let m0 = match a.data[0] {
            VMeasure(m) => m
            _ => abort("根应为 VMeasure")
          }
          let m1 = match a.data[1] {
            VMeasure(m) => m
            _ => abort("根应为 VMeasure")
          }
          let (c0, s0, u0) = m_display(m0)
          let (c1, s1, u1) = m_display(m1)
          assert_true(r2c_close(c0, -2.0, 1.0e-8))
          assert_true(r2c_close(c1, 2.0, 1.0e-8))
          assert_true(s0 == 0.0)
          assert_true(s1 == 0.0)
          assert_eq(u0, "m")
          assert_eq(u1, "m")
        }
        _ => abort("带单位多项式根序列应为 VArray")
      }
    }
    Ok(v) => abort("含 ± 带单位多项式应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("含 ± 带单位多项式失败: " + d.message)
  }
  // 对照：σ=0 的普通测量字面量仍返回标量（不触发 VSolution）
  let ctx3 = t_ctx_for_test()
  ctx3.env["c"] = VMeasure(r2c_make_m(2.0, 0.0, r2c_atom("m")))
  match r2c_run_solve(ctx3, [r2c_eqn(r2c_v("x"), r2c_v("c"))], ["x"]) {
    Ok(VMeasure(m)) => {
      let (c, s, u) = m_display(m)
      assert_true(r2c_close(c, 2.0, 1.0e-12))
      assert_true(s == 0.0)
      assert_eq(u, "m")
    }
    Ok(v) => abort("σ=0 的单变量普通解应为标量 VMeasure, 实际: " + value_debug(v))
    Err(d) => abort("σ=0 单变量 solve 失败: " + d.message)
  }
  // 对照：纯数线性单变量仍标量
  match r2c_run_solve(ctx3, [r2c_eqn(r2c_v("x"), r2c_i(2L))], ["x"]) {
    Ok(VReal(x)) => assert_true(r2c_close(x, 2.0, 1.0e-12))
    Ok(v) => abort("纯数单变量应返回标量 VReal, 实际: " + value_debug(v))
    Err(d) => abort("纯数单变量失败: " + d.message)
  }
}

///|
test "R2C solve: 公式内引用带 ± 测量全局量 → 仍自动 VSolution（线性/多项式）" {
  // a = 2 ± 0.1；g[x_] := x - a；solve[{g[x]==0},{x}] → VSolution
  let ctx = t_ctx_for_test()
  ctx.env["a"] = VMeasure(r2c_make_m(2.0, 0.1, []))
  ctx.formulas["g"] = {
    name: "g",
    params: ["x"],
    outputs: [],
    body: SExpr(r2c_op("-", r2c_v("x"), r2c_v("a"))),
  }
  let eqlin = r2c_eqn(ECall("g", [r2c_v("x")], r2c_test_span()), r2c_i(0L))
  match r2c_run_solve(ctx, [eqlin], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      match sol.vars[0].value {
        VReal(x) => assert_true(r2c_close(x, 2.0, 1.0e-12))
        _ => abort("g[x]==0 线性应得 VReal 2")
      }
    }
    Ok(v) => abort("公式+±测量线性应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("公式+±测量线性失败: " + d.message)
  }
  // h[x_] := x^2 - a；solve[{h[x]==0},{x}] → VSolution + VArray 根 ±√2
  ctx.formulas["h"] = {
    name: "h",
    params: ["x"],
    outputs: [],
    body: SExpr(
      r2c_op(
        "-",
        r2c_op("^", r2c_v("x"), r2c_i(2L)),
        r2c_v("a"),
      ),
    ),
  }
  let eqpoly = r2c_eqn(ECall("h", [r2c_v("x")], r2c_test_span()), r2c_i(0L))
  match r2c_run_solve(ctx, [eqpoly], ["x"]) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.kind, "unique")
      assert_eq(sol.vars[0].state, "unique")
      assert_true(sol.message.contains("中心值"))
      match sol.vars[0].value {
        VArray(a) => {
          assert_eq(a.data.length(), 2)
          let r0 = match a.data[0] { VReal(x) => x; _ => abort("r0") }
          let r1 = match a.data[1] { VReal(x) => x; _ => abort("r1") }
          assert_true(r2c_close(r0, -2.0.sqrt(), 1.0e-10))
          assert_true(r2c_close(r1, 2.0.sqrt(), 1.0e-10))
        }
        _ => abort("公式+±测量多项式根序列应为 VArray")
      }
    }
    Ok(v) => abort("公式+±测量多项式应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("公式+±测量多项式失败: " + d.message)
  }
}

// ===========================================================================
// 端到端 run_cells 测试（依赖 A 的新语法 parser + B 的数组；A/B 合入前自动跳过）
// ===========================================================================

///|
/// 端到端测试前置：A 的新语法（`{}`/`var`）与 B 的数组求值/索引都已接入。
/// A 先合入、B 未合入时同样返回 false → 端到端测试跳过（第二次 merge 后应实际执行）。
fn r2c_e2e_available() -> Bool {
  let a = parse_cell_source("e2e", "p = {1, 2}")
  let b = parse_cell_source("e2e", "var q @m")
  let syntax_ok = match (a, b) {
    (Ok(Some(_)), Ok(Some(_))) => true
    _ => false
  }
  if !syntax_ok {
    return false
  }
  // B 的数组字面量求值与 1 起索引是否已可用（A-only 时是 stub，会报“尚未接入”）
  let out = run_cells([
    { id: "e2e_av0", source: "arr_av = {10, 20}" },
    { id: "e2e_av1", source: "arr_av[2]" },
  ])
  if out.errors.length() != 0 || out.results.length() != 2 {
    return false
  }
  match out.results[1].value {
    VInt(x) => x == 20L
    VReal(x) => x == 20.0
    _ => false
  }
}

///|
fn r2c_e2e_run(src : String) -> RunOutcome {
  run_cells([{ id: "e2e", source: src }])
}

///|
fn r2c_e2e_lines(lines : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i in 0..<lines.length() {
    cells.push({ id: "e2e" + i.to_string(), source: lines[i] })
  }
  run_cells(cells)
}

///|
fn r2c_e2e_ok(src : String) -> Value {
  let out = r2c_e2e_run(src)
  if out.errors.length() > 0 {
    let d = out.errors[0]
    abort("E2E 失败: " + src + " => [" + d.code + "] " + d.message)
  }
  out.results[0].value
}

///|
fn r2c_e2e_err(src : String) -> Diagnostic {
  let out = r2c_e2e_run(src)
  if out.errors.length() != 1 {
    abort(
      "E2E 期望恰好 1 个错误: " +
      src +
      " 实际 " +
      out.errors.length().to_string(),
    )
  }
  out.errors[0]
}

///|
test "R2C E2E 前置: A 语法与 B 数组/索引已合入（E2E 实际执行而非跳过）" {
  // A/B 已合入 main 后必须为 true；若为 false，下面的 8 个 E2E 测试块会静默跳过，
  // 本断言用于防止“把跳过当通过”。
  assert_true(r2c_e2e_available())
}

///|
test "R2C E2E 数学: 新函数/e/数组广播/并列" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    // abs 保留整数类型
    assert_eq(match r2c_e2e_ok("abs[-3]") { VInt(x) => x; _ => abort("abs") }, 3L)
    assert_true(
      r2c_close(
        match r2c_e2e_ok("||-3|| + ||-2||") {
          VInt(x) => x.to_double()
          VReal(x) => x
          _ => abort("bars")
        },
        5.0,
        1.0e-12,
      ),
    )
    assert_eq(match r2c_e2e_ok("min[{1,2,3}]") { VInt(i) => i; _ => abort("min") }, 1L)
    assert_eq(match r2c_e2e_ok("min[3, 2, 5]") { VInt(i) => i; _ => abort("min2") }, 2L)
    let mm = match r2c_e2e_ok("max[2 m, 300 cm]") { VMeasure(m) => m; _ => abort("max") }
    let (c, _, u) = m_display(mm)
    assert_true(r2c_close(c, 300.0, 1.0e-12))
    assert_eq(u, "cm")
    let ab = match r2c_e2e_ok("abs[2 +/- 0.1 m]") { VMeasure(m) => m; _ => abort("absm") }
    let (ac, asig, au) = m_display(ab)
    assert_true(r2c_close(ac, 2.0, 1.0e-12))
    assert_true(r2c_close(asig, 0.1, 1.0e-12))
    assert_eq(au, "m")
    assert_true(r2c_close(match r2c_e2e_ok("e") { VReal(x) => x; _ => abort("e") }, 2.718281828459045, 0.0))
    assert_true(
      r2c_close(
        match r2c_e2e_ok("e^2") { VReal(x) => x; _ => abort("e2") },
        2.718281828459045 * 2.718281828459045,
        1.0e-12,
      ),
    )
    assert_true(r2c_close(match r2c_e2e_ok("1e-3") { VReal(x) => x; _ => abort("1e-3") }, 0.001, 0.0))
    assert_true(r2c_close(match r2c_e2e_ok("ln[e]") { VReal(x) => x; _ => abort("lne") }, 1.0, 1.0e-12))
    assert_true(r2c_close(match r2c_e2e_ok("exp[1]") { VReal(x) => x; _ => abort("exp1") }, 2.718281828459045, 1.0e-12))
    assert_true(r2c_close(match r2c_e2e_ok("tan[pi/4]") { VReal(x) => x; _ => abort("tan") }, 1.0, 1.0e-12))
    let sq = match r2c_e2e_ok("sqrt[4 m^2]") { VMeasure(m) => m; _ => abort("sqrtm") }
    let (sc, _, su) = m_display(sq)
    assert_true(r2c_close(sc, 2.0, 1.0e-12))
    assert_eq(su, "m")
    // 并列不同源报错
    let tie = r2c_e2e_err("min[2 +/- 0.1 m, 2 +/- 0.2 m]")
    assert_eq(tie.code, "domain")
    assert_true(tie.message.contains("并列"))
    // 数组：B 统一单位后 min[a] 显示 m（0.3 m）；abs/sqrt 广播
    let out = r2c_e2e_lines(["a = {2 m, 30 cm}", "min[a]", "max[a]"])
    if out.errors.length() > 0 {
      abort("数组 min/max 失败: " + out.errors[0].message)
    }
    let mn = match out.results[1].value { VMeasure(m) => m; _ => abort("min[a]") }
    let (mc, msig, mu) = m_display(mn)
    assert_true(r2c_close(mc, 0.3, 1.0e-9))
    assert_true(msig == 0.0)
    assert_eq(mu, "m")
    let mx = match out.results[2].value { VMeasure(m) => m; _ => abort("max[a]") }
    let (xc, _, xu) = m_display(mx)
    assert_true(r2c_close(xc, 2.0, 1.0e-12))
    assert_eq(xu, "m")
    let out2 = r2c_e2e_lines(["a = {0-1, 2, 0-3}", "abs[a]"])
    if out2.errors.length() > 0 {
      abort("abs 数组广播失败: " + out2.errors[0].message)
    }
    match out2.results[1].value {
      VArray(a) => {
        assert_eq(a.data.length(), 3)
        assert_eq(a.shape, [3])
        // abs 保留整数（VInt）
        assert_eq(match a.data[0] { VInt(x) => x; _ => abort("abs0") }, 1L)
        assert_eq(match a.data[1] { VInt(x) => x; _ => abort("abs1") }, 2L)
        assert_eq(match a.data[2] { VInt(x) => x; _ => abort("abs2") }, 3L)
      }
      _ => abort("abs[a] 应返回 VArray")
    }
    let out3 = r2c_e2e_lines(["a = {1,4,9}", "sqrt[a]", "min[sqrt[a]]"])
    if out3.errors.length() > 0 {
      abort("sqrt 数组广播失败: " + out3.errors[0].message)
    }
    match out3.results[1].value {
      VArray(a) => assert_eq(a.data.length(), 3)
      _ => abort("sqrt[a] 应返回 VArray")
    }
    assert_true(
      r2c_close(
        match out3.results[2].value { VReal(x) => x; _ => abort("min sqrt") },
        1.0,
        1.0e-12,
      ),
    )
  }
}

///|
test "R2C E2E solve: 旧多项式/新线性/s[x] 索引" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let out = r2c_e2e_run("solve[t^2==4,t]")
    if out.errors.length() > 0 {
      abort("旧 solve 失败: " + out.errors[0].message)
    }
    match out.results[0].value {
      VSeq(items) => assert_eq(items.length(), 2)
      _ => abort("旧 solve 应返回序列")
    }
    assert_true(
      r2c_close(
        match r2c_e2e_ok("solve[t^5+t^3==2,t]") { VReal(x) => x; _ => abort("root") },
        1.0,
        1.0e-9,
      ),
    )
    let v = r2c_e2e_ok("solve[{2*x+y==5,x-y==1},{x,y}]")
    let sol = r2c_expect_solution(v)
    assert_eq(sol.kind, "unique")
    assert_eq(sol.vars.length(), 2)
    assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-12))
    assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-12))
    // s=solve[...]; s[x]; s[y]
    let out2 = r2c_e2e_lines([
      "s = solve[{2*x+y==5,x-y==1},{x,y}]",
      "s[x]",
      "s[y]",
    ])
    if out2.errors.length() > 0 {
      abort("solve+s[x] 失败: " + out2.errors[0].message)
    }
    assert_eq(out2.results.length(), 3)
    assert_true(r2c_close(match out2.results[1].value { VReal(x) => x; _ => abort("sx") }, 2.0, 1.0e-12))
    assert_true(r2c_close(match out2.results[2].value { VReal(y) => y; _ => abort("sy") }, 1.0, 1.0e-12))
  }
}

///|
test "R2C E2E solve: 欠定自由变量/矛盾/超定/多项式" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let v = r2c_e2e_ok("solve[{x+y==2,2*x+2*y==4},{x,y}]")
    let sol = r2c_expect_solution(v)
    assert_eq(sol.kind, "underdetermined")
    assert_eq(sol.free_vars, ["y"])
    let out = r2c_e2e_lines([
      "s = solve[{x+y==2,2*x+2*y==4},{x,y}]",
      "s[x]",
      "s[y]",
    ])
    if out.errors.length() > 0 {
      abort("欠定 s[x] 失败: " + out.errors[0].message)
    }
    // 特解（自由变量 y=0）：x=2、y=0
    assert_true(r2c_close(match out.results[1].value { VReal(x) => x; _ => abort("free x") }, 2.0, 1.0e-12))
    assert_true(r2c_close(match out.results[2].value { VReal(y) => y; _ => abort("free y") }, 0.0, 1.0e-12))
    let vi = r2c_e2e_ok("solve[{x+y==2,2*x+2*y==5},{x,y}]")
    let soli = r2c_expect_solution(vi)
    assert_eq(soli.kind, "inconsistent")
    assert_eq(soli.vars.length(), 0)
    assert_true(soli.message.contains("无解"))
    // 超定相容
    let vo = r2c_e2e_ok("solve[{x+y==3,x-y==1,x==2},{x,y}]")
    let solo = r2c_expect_solution(vo)
    assert_eq(solo.kind, "unique")
    assert_true(r2c_close(r2c_var_real(solo, "x"), 2.0, 1.0e-12))
    assert_true(r2c_close(r2c_var_real(solo, "y"), 1.0, 1.0e-12))
    // 新单变量纯数多项式 → 旧精确根
    match r2c_e2e_ok("solve[{x^2==4},{x}]") {
      VSeq(items) => {
        assert_eq(items.length(), 2)
        assert_true(r2c_close(match items[0] { VReal(x) => x; _ => abort("r0") }, -2.0, 1.0e-12))
        assert_true(r2c_close(match items[1] { VReal(x) => x; _ => abort("r1") }, 2.0, 1.0e-12))
      }
      _ => abort("x^2==4 应返回两个根")
    }
    let e = r2c_e2e_err("solve[{x^2==4},{x,y}]")
    assert_eq(e.code, "solve")
    assert_true(e.message.contains("nsolve"))
  }
}

///|
test "R2C E2E solve: 带单位声明/不覆盖外部/量纲冲突/带量纲多项式" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let out = r2c_e2e_lines([
      "var t @s",
      "var d @m",
      "solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]",
    ])
    if out.errors.length() > 0 {
      abort("带单位 solve 失败: " + out.errors[0].message)
    }
    let sol = r2c_expect_solution(out.results[2].value)
    assert_eq(sol.kind, "unique")
    let (dc, dsg, du) = m_display(r2c_var_measure(sol, "d"))
    let (tc, tsg, tu) = m_display(r2c_var_measure(sol, "t"))
    assert_true(r2c_close(dc, 6.0, 1.0e-12))
    assert_true(r2c_close(tc, 2.0, 1.0e-12))
    assert_true(dsg == 0.0)
    assert_true(tsg == 0.0)
    assert_eq(du, "m")
    assert_eq(tu, "s")
    // 声明后 s[d]/s[t] 索引
    let outi = r2c_e2e_lines([
      "var t @s",
      "var d @m",
      "s = solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]",
      "s[d]",
      "s[t]",
    ])
    if outi.errors.length() > 0 {
      abort("单位 s[d] 失败: " + outi.errors[0].message)
    }
    let (idc, idsg, idu) = m_display(match outi.results[3].value { VMeasure(m) => m; _ => abort("s[d]") })
    let (itc, itsg, itu) = m_display(match outi.results[4].value { VMeasure(m) => m; _ => abort("s[t]") })
    assert_true(r2c_close(idc, 6.0, 1.0e-12))
    assert_true(r2c_close(itc, 2.0, 1.0e-12))
    assert_true(idsg == 0.0)
    assert_true(itsg == 0.0)
    assert_eq(idu, "m")
    assert_eq(itu, "s")
    // 不覆盖外部同名变量
    let out2 = r2c_e2e_lines([
      "t = 5 s",
      "solve[{t==2 s},{t}]",
      "t",
    ])
    if out2.errors.length() > 0 {
      abort("solve 局部绑定失败: " + out2.errors[0].message)
    }
    let (c0, _, _) = m_display(match out2.results[0].value { VMeasure(m) => m; _ => abort("t0") })
    let (c1, _, _) = m_display(match out2.results[1].value { VMeasure(m) => m; _ => abort("t1") })
    let (c2, _, _) = m_display(match out2.results[2].value { VMeasure(m) => m; _ => abort("t2") })
    assert_true(r2c_close(c0, 5.0, 1.0e-12))
    assert_true(r2c_close(c1, 2.0, 1.0e-12))
    assert_true(r2c_close(c2, 5.0, 1.0e-12))
    // d==3 s 与 @m 声明冲突 → dimension
    let outc = r2c_e2e_lines([
      "var d @m",
      "var t @s",
      "solve[{d==3 s,d+2 m==8 m},{d,t}]",
    ])
    if outc.errors.length() != 1 {
      abort("期望 1 个量纲错误")
    }
    assert_eq(outc.errors[0].code, "dimension")
    assert_true(outc.errors[0].message.contains("量纲"))
    // 带量纲一元 2–5 次多项式
    match r2c_e2e_ok("solve[{x^2==4 m^2},{x}]") {
      VSeq(items) => {
        assert_eq(items.length(), 2)
        let r0 = match items[0] { VMeasure(m) => m; _ => abort("r0") }
        let (rc, rs, ru) = m_display(r0)
        assert_true(r2c_close(rc, -2.0, 1.0e-12))
        assert_true(rs == 0.0)
        assert_eq(ru, "m")
      }
      _ => abort("x^2==4 m^2 应返回序列")
    }
    let outcm = r2c_e2e_lines([
      "var x @cm",
      "solve[{x^2==4 m^2},{x}]",
    ])
    if outcm.errors.length() > 0 {
      abort("cm 单位多项式失败: " + outcm.errors[0].message)
    }
    match outcm.results[1].value {
      VSeq(items) => {
        assert_eq(items.length(), 2)
        let r0 = match items[0] { VMeasure(m) => m; _ => abort("r0cm") }
        let (rc, _, ru) = m_display(r0)
        assert_true(r2c_close(rc, -200.0, 1.0e-9))
        assert_eq(ru, "cm")
      }
      _ => abort("cm 根应为序列")
    }
  }
}

///|
test "R2C E2E solve: 单变量含 ± 自动 VSolution 与 s[x] 索引" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let out = r2c_e2e_lines([
      "a = 2 +/- 0.1",
      "s = solve[{x==a},{x}]",
      "s[x]",
    ])
    if out.errors.length() > 0 {
      abort("solve ± VSolution 失败: " + out.errors[0].message)
    }
    let sv = r2c_expect_solution(out.results[1].value)
    assert_eq(sv.kind, "unique")
    assert_eq(sv.vars[0].state, "unique")
    assert_true(sv.message.contains("中心值"))
    assert_true(sv.message.contains("不伪造"))
    assert_true(r2c_close(match out.results[2].value { VReal(x) => x; _ => abort("s[x] ±") }, 2.0, 1.0e-12))
    // 带单位 ±
    let outb = r2c_e2e_lines([
      "b = 2 +/- 0.1 m",
      "s = solve[{x==b},{x}]",
      "s[x]",
    ])
    if outb.errors.length() > 0 {
      abort("solve ±m VSolution 失败: " + outb.errors[0].message)
    }
    let sb = r2c_expect_solution(outb.results[1].value)
    assert_eq(sb.kind, "unique")
    assert_true(sb.message.contains("中心值"))
    let (bc, bsg, bu) = m_display(match outb.results[2].value { VMeasure(m) => m; _ => abort("s[x] ±m") })
    assert_true(r2c_close(bc, 2.0, 1.0e-12))
    assert_true(bsg == 0.0)
    assert_eq(bu, "m")
  }
}

///|
test "R2C E2E nsolve: cos/耦合/带量纲/索引/不覆盖外部/声明" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    assert_true(
      r2c_close(
        match r2c_e2e_ok("nsolve[cos[x]==x,{x,0.7}]") { VReal(v) => v; _ => abort("nsolve x") },
        0.7390851332151607,
        1.0e-8,
      ),
    )
    let v = r2c_e2e_ok("nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]")
    let sol = r2c_expect_solution(v)
    assert_eq(sol.kind, "nsolve")
    assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-8))
    assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-8))
    let out = r2c_e2e_lines([
      "s = nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]",
      "s[x]",
      "s[y]",
    ])
    if out.errors.length() > 0 {
      abort("nsolve s[x] 失败: " + out.errors[0].message)
    }
    assert_true(r2c_close(match out.results[1].value { VReal(v) => v; _ => abort("ns x") }, 2.0, 1.0e-8))
    assert_true(r2c_close(match out.results[2].value { VReal(v) => v; _ => abort("ns y") }, 1.0, 1.0e-8))
    let m = match r2c_e2e_ok("nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]") { VMeasure(m) => m; _ => abort("nsolve m") }
    let (mc, ms, mu) = m_display(m)
    assert_true(r2c_close(mc, 2.0, 1.0e-8))
    assert_true(ms == 0.0)
    assert_eq(mu, "s")
    // 声明 var t @s
    let outd = r2c_e2e_lines([
      "var t @s",
      "nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]",
    ])
    if outd.errors.length() > 0 {
      abort("声明 nsolve 失败: " + outd.errors[0].message)
    }
    let (dc, ds, du) = m_display(match outd.results[1].value { VMeasure(m) => m; _ => abort("ns") })
    assert_true(r2c_close(dc, 2.0, 1.0e-8))
    assert_true(ds == 0.0)
    assert_eq(du, "s")
    // 不覆盖外部同名 t
    let out3 = r2c_e2e_lines([
      "t = 5 s",
      "nsolve[t==2 s,{t,1 s}]",
      "t",
    ])
    if out3.errors.length() > 0 {
      abort("nsolve 局部绑定失败: " + out3.errors[0].message)
    }
    let (c0, _, _) = m_display(match out3.results[0].value { VMeasure(m) => m; _ => abort("t0") })
    let (c1, _, _) = m_display(match out3.results[1].value { VMeasure(m) => m; _ => abort("t1") })
    let (c2, _, _) = m_display(match out3.results[2].value { VMeasure(m) => m; _ => abort("t2") })
    assert_true(r2c_close(c0, 5.0, 1.0e-12))
    assert_true(r2c_close(c1, 2.0, 1.0e-8))
    assert_true(r2c_close(c2, 5.0, 1.0e-12))
  }
}

///|
test "R2C E2E nsolve: 配置/取消/公式/测量自动 VSolution/量纲错误" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let rv = r2c_e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-10,50,0,1}]")
    let sol = r2c_expect_solution(rv)
    assert_eq(sol.kind, "nsolve")
    assert_eq(sol.vars[0].state, "approximate")
    assert_true(sol.iterations > 0)
    guard sol.residual is Some(r) else { abort("residual") }
    assert_true(r <= 1.0e-8)
    assert_true(sol.message.contains("逐式残差"))
    let cv = r2c_e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-8,100,1}]")
    let cs = r2c_expect_solution(cv)
    assert_eq(cs.kind, "canceled")
    assert_eq(cs.iterations, 0)
    let cm = r2c_expect_solution(r2c_e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-8,0}]"))
    assert_eq(cm.kind, "canceled")
    let d = r2c_e2e_err("nsolve[x^2+1==0,{x,0}]")
    assert_eq(d.code, "solve")
    // 用户纯公式
    let out = r2c_e2e_lines([
      "f[x_] := cos[x] - x",
      "nsolve[f[x]==0,{x,0.7}]",
    ])
    if out.errors.length() > 0 {
      abort("公式 nsolve 失败: " + out.errors[0].message)
    }
    assert_true(
      r2c_close(
        match out.results[1].value { VReal(v) => v; _ => abort("f root") },
        0.7390851332151607,
        1.0e-8,
      ),
    )
    // 测量：方程内 a=2±0.1 → 自动 VSolution
    let out2 = r2c_e2e_lines([
      "a = 2 +/- 0.1",
      "s = nsolve[x^2==a,{x,1}]",
      "s[x]",
    ])
    if out2.errors.length() > 0 {
      abort("测量 nsolve 失败: " + out2.errors[0].message)
    }
    let ms = r2c_expect_solution(out2.results[1].value)
    assert_eq(ms.kind, "nsolve")
    assert_eq(ms.vars[0].state, "approximate")
    assert_true(ms.message.contains("中心值"))
    assert_true(ms.message.contains("不伪造"))
    assert_true(
      r2c_close(
        match out2.results[2].value { VReal(x) => x; _ => abort("ms x") },
        2.0.sqrt(),
        1.0e-8,
      ),
    )
    // 带 ± 单位初值 → 自动 VSolution，s[t] sigma=0
    let out3 = r2c_e2e_lines([
      "s = nsolve[(2 m/s^2)*t^2==8 m,{t,1 +/- 0.01 s}]",
      "s[t]",
    ])
    if out3.errors.length() > 0 {
      abort("nsolve ±初值失败: " + out3.errors[0].message)
    }
    let ns = r2c_expect_solution(out3.results[0].value)
    assert_eq(ns.kind, "nsolve")
    assert_true(ns.message.contains("中心值"))
    let (nc, nsigma, nu) = m_display(match out3.results[1].value { VMeasure(m) => m; _ => abort("s[t] ±") })
    assert_true(r2c_close(nc, 2.0, 1.0e-8))
    assert_true(nsigma == 0.0)
    assert_eq(nu, "s")
    // 量纲/初值诊断
    let outs = r2c_e2e_lines([
      "var d @m",
      "nsolve[d==3 s,{d,1 m}]",
    ])
    if outs.errors.length() != 1 {
      abort("期望 d==3 s 量纲错误")
    }
    assert_eq(outs.errors[0].code, "dimension")
    let e2 = r2c_e2e_err("nsolve[(2 m/s^2)*t^2==8 m,{t,1}]")
    assert_eq(e2.code, "dimension")
    assert_true(e2.message.contains("初值量纲"))
    // 未知量不写回 env：未声明的外部 y 仍未被定义
    let e3 = r2c_e2e_err("nsolve[cos[x]==y,{x,0.7}]")
    assert_eq(e3.code, "undefined")
  }
}

///|
test "R2C E2E 错误路径: 数学/量纲/域/参数" {
  if !r2c_e2e_available() {
    assert_true(true)
  } else {
    let e1 = r2c_e2e_err("ln[2 m]")
    assert_eq(e1.code, "dimension")
    let e2 = r2c_e2e_err("asin[2]")
    assert_eq(e2.code, "domain")
    let e3 = r2c_e2e_err("tan[pi/2]")
    assert_eq(e3.code, "domain")
    let e4 = r2c_e2e_err("abs[0 +/- 0.1]")
    assert_eq(e4.code, "domain")
    let e5 = r2c_e2e_err("min[{1 m, 2 s}]")
    assert_eq(e5.code, "dimension")
    let e8 = r2c_e2e_err("sqrt[0-1]")
    assert_eq(e8.code, "domain")
    let e9 = r2c_e2e_err("nsolve[cos[x]==y,{x,0.7}]")
    assert_eq(e9.code, "undefined")
  }
}

///|
test "R2C nsolve: 超越函数/立方/开方/三变量耦合与超定矛盾" {
  let ctx = t_ctx_for_test()
  let cases : Array[(Expr, Expr, String, Double, Double)] = [
    (
      ECall("sin", [r2c_v("x")], r2c_test_span()),
      r2c_n(0.5),
      "sin",
      0.5,
      3.141592653589793 / 6.0,
    ),
    (
      ECall("exp", [r2c_v("x")], r2c_test_span()),
      r2c_i(2L),
      "exp",
      0.0,
      @math.ln(2.0),
    ),
    (
      r2c_op("^", r2c_v("x"), r2c_i(3L)),
      r2c_i(8L),
      "x^3",
      1.0,
      2.0,
    ),
    (
      ECall("tan", [r2c_v("x")], r2c_test_span()),
      r2c_i(1L),
      "tan",
      0.7,
      3.141592653589793 / 4.0,
    ),
    (
      ECall("sqrt", [r2c_v("x")], r2c_test_span()),
      r2c_i(2L),
      "sqrt",
      1.0,
      4.0,
    ),
  ]
  for c in cases {
    let (lhs, rhs, label, x0, want) = c
    let eq = r2c_eqn(lhs, rhs)
    match r2c_run_nsolve(ctx, [eq], r2c_guess1("x", r2c_n(x0)), []) {
      Ok(VReal(x)) =>
        if !r2c_close(x, want, 1.0e-8) {
          abort("nsolve \{label}: x=\{x} 期望 \{want}")
        }
      Ok(v) => abort("nsolve \{label} 应返回标量, 实际: " + value_debug(v))
      Err(d) => abort("nsolve \{label} 失败: " + d.message)
    }
  }
  // 三变量耦合（线性但含分式/乘积形式仍走 nsolve）
  let ctx2 = t_ctx_for_test()
  let eqs = [
    r2c_eqn(
      r2c_op(
        "+",
        r2c_op("+", r2c_v("x"), r2c_v("y")),
        r2c_v("z"),
      ),
      r2c_i(6L),
    ),
    r2c_eqn(r2c_op("-", r2c_v("x"), r2c_v("y")), r2c_i(0L)),
    r2c_eqn(r2c_op("-", r2c_v("y"), r2c_v("z")), r2c_i(0L)),
  ]
  let guesses = r2c_guessN(
    ["x", "y", "z"],
    [r2c_n(1.5), r2c_n(1.5), r2c_n(1.5)],
  )
  match r2c_run_nsolve(ctx2, eqs, guesses, []) {
    Ok(VSolution(sol)) => {
      assert_eq(sol.vars.length(), 3)
      assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-8))
      assert_true(r2c_close(r2c_var_real(sol, "y"), 2.0, 1.0e-8))
      assert_true(r2c_close(r2c_var_real(sol, "z"), 2.0, 1.0e-8))
    }
    Ok(v) => abort("三变量应返回 VSolution, 实际: " + value_debug(v))
    Err(d) => abort("三变量 nsolve 失败: " + d.message)
  }
  // 超定矛盾：x==1, x==2 → 未收敛（不伪造最小二乘解）
  let ctx3 = t_ctx_for_test()
  let eqs2 = [
    r2c_eqn(r2c_v("x"), r2c_i(1L)),
    r2c_eqn(r2c_v("x"), r2c_i(2L)),
  ]
  let d = r2c_expect_nsolve_err(ctx3, eqs2, r2c_guess1("x", r2c_n(1.5)), [])
  assert_eq(d.code, "solve")
  assert_true(d.message.contains("未收敛"))
  // 初值/配置形状错误
  let eqx = r2c_eqn(r2c_v("x"), r2c_i(1L))
  let dbad = r2c_expect_nsolve_err(
    ctx3, [eqx], r2c_arr([r2c_v("x"), r2c_n(1.0), r2c_n(2.0)]), [],
  )
  assert_eq(dbad.code, "params")
  let dbad2 = r2c_expect_nsolve_err(
    ctx3, [eqx], r2c_guess1("x", r2c_n(1.0)), [r2c_arr([r2c_n(1.0e-8), r2c_i(10L), r2c_i(0L), r2c_i(0L), r2c_i(1L)])],
  )
  assert_eq(dbad2.code, "params")
}
