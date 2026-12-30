// 保留的白盒测试共用小工具(从被精简的旧测试文件中抽出,仅测试编译)。

///|
fn r2c_atom(name : String) -> Array[UnitAtom] {
  [{ name, power: 1 }]
}

///|
fn r2c_e2e_run(src : String) -> RunOutcome {
  run_cells([{ id: "e2e", source: src }])
}

///|
/// 旧端到端测试的前置判断(语法/数组/索引已合入即 true;保留给 trig 白盒测试)。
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
fn td_real_of(v : Value?) -> Double {
  match v {
    Some(VInt(i)) => i.to_double()
    Some(VReal(d)) => d
    Some(VMeasure(m)) => {
      let (c, _s, _u) = m_display(m)
      c
    }
    _ => 1.0e300
  }
}

///|
fn td_chart_val(v : Value) -> ChartData raise {
  match v {
    VChart(c) => c
    _ => {
      fail("期望 VChart,得到 " + value_kind(v))
      {
        mode: "",
        title: "",
        x_label: "",
        y_label: "",
        points: [],
        skipped_count: 0,
        skipped_reason: "",
        x_unit: "",
        y_unit: "",
        x_expr: "",
        y_expr: "",
        selection: "",
        source: "",
        skipped: [],
        x_min: None,
        x_max: None,
        y_min: None,
        y_max: None,
        chart_kind: "scatter",
        x_param: "",
        domain_lo: None,
        domain_hi: None,
        domain_unit: "",
        domain_text: "",
        can_curve: false,
        curve_reason: "",
        curves: [],
        auto_x_min: None,
        auto_x_max: None,
        auto_y_min: None,
        auto_y_max: None,
        sampled_window_lo: None,
        sampled_window_hi: None,
        fit: None,
        fitnl: None,
        spectrum: None,
      }
    }
  }
}
