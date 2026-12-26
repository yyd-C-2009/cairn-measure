// R2.1 标签/引用/计算环/字符串与 run 扩展协议(lead)。
// 连续曲线/plot/curve 的采样与导出在各自模块测试中;这里只测语言层与协议骨架。

///|
fn r21_run_lines(lines : Array[String]) -> RunOutcome {
  let cells : Array[CellInput] = []
  let mut i = 0
  for s in lines {
    cells.push({ id: "c" + (i + 1).to_string(), source: s })
    i += 1
  }
  run_cells(cells)
}

///|
fn r21_one_err(out : RunOutcome) -> Diagnostic raise {
  match out.errors {
    [d, ..] => d
    _ => {
      fail("期望有诊断,实际 errors 为空")
      { code: "", cell: "", line: 1, col_start: 1, col_end: 1, message: "", hint: "" }
    }
  }
}

///|
fn r21_val(out : RunOutcome, idx : Int) -> Value raise {
  if idx < 0 || idx >= out.results.length() {
    fail("缺少结果 #" + idx.to_string())
    VInt(0L)
  } else {
    out.results[idx].value
  }
}

///|
test "R2.1 label 原样返回值、只登记不改变 kind" {
  let out = run_cells([
    { id: "c1", source: "x = 2" },
    { id: "c2", source: "label[\"obs\", x + 1]" },
    { id: "c3", source: "label[\"twice\", 2 * pi]" },
  ])
  assert_eq(out.errors.length(), 0)
  assert_true(r21_val(out, 1) is VInt(3L))
  assert_eq(value_kind(r21_val(out, 1)), "int")
  assert_eq(value_kind(r21_val(out, 2)), "real")
  assert_eq(out.labels.length(), 2)
  assert_eq(out.labels[0].name, "obs")
  assert_eq(out.labels[0].cell_id, "c2")
  assert_eq(out.labels[0].kind, "result")
  assert_eq(out.labels[1].name, "twice")
  assert_eq(out.labels[1].cell_id, "c3")
}

///|
test "R2.1 label 可包表格/图形并报告 kind;标签与变量名互不干扰" {
  let out = run_cells([
    { id: "c1", source: "obs = 7" },
    { id: "c2", source: "label[\"obs\", table[\n  i in 1..2\n  i\n]]" },
    { id: "c3", source: "label[\"fit-1\", scatter[{{1, 2}, {2, 4}}]]" },
    { id: "c4", source: "obs" },
  ])
  assert_eq(out.errors.length(), 0)
  assert_eq(out.labels[0].name, "obs")
  assert_eq(out.labels[0].kind, "table")
  assert_eq(out.labels[0].cell_id, "c2")
  assert_eq(out.labels[1].name, "fit-1")
  assert_eq(out.labels[1].kind, "chart")
  assert_true(r21_val(out, 3) is VInt(7L))
}

///|
test "R2.1 标签名支持中文/字母/数字/-/_;非法名给 params" {
  let ok = run_cells([
    { id: "c1", source: "label[\"实验-1_a\", 1]" },
    { id: "c2", source: "label[\"拟合曲线2\", 2]" },
  ])
  assert_eq(ok.errors.length(), 0)
  let bad = r21_run_lines(["label[\"a b\", 1]"])
  let d = r21_one_err(bad)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("不合法"))
  let bad2 = r21_run_lines(["label[\"\", 1]"])
  assert_eq(r21_one_err(bad2).code, "params")
  let bad3 = r21_run_lines(["label[foo, 1]"])
  assert_eq(r21_one_err(bad3).code, "params")
  assert_true(r21_one_err(bad3).message.contains("双引号"))
}

///|
test "R2.1 同名标签:不同目标诊断;同格(编辑器已登记)视为同一标签" {
  let dup = r21_run_lines(["label[\"a\", 1]", "label[\"a\", 2]"])
  let d = r21_one_err(dup)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("已被单元格 c1 使用"))
  // 清单里已有同名 expr 标签(同一格)→ 视为更新,不报重名
  let opts : RunOptions = {
    labels: [{ name: "a", cell_id: "c1", kind: "result", layer_id: "" }],
    overlays: Map([]),
    curve_zoom: Map([]),
    sampling: r2_run_options_default().sampling,
  }
  let out = run_cells_ext([{ id: "c1", source: "label[\"a\", 2]" }], opts)
  assert_eq(out.errors.length(), 0)
  assert_eq(out.labels.length(), 1)
  assert_eq(out.labels[0].name, "a")
  assert_eq(out.labels[0].kind, "result")
}

///|
test "R2.1 reserved: label/ref/plot/curve 不能作变量、形参、迭代名" {
  for src in ["label = 1", "ref = 1", "plot = 1", "curve = 1", "f[label_] := label"] {
    let out = r21_run_lines([src])
    assert_true(out.errors.length() > 0)
    let d = r21_one_err(out)
    assert_true(d.code == "syntax" || d.code == "params")
  }
}

///|
test "R2.1 ref 返回句柄:类型明确、不复制/不重算、指向 manifest 标签" {
  let opts : RunOptions = {
    labels: [{ name: "tbl", cell_id: "c2", kind: "table", layer_id: "" }],
    overlays: Map([]),
    curve_zoom: Map([]),
    sampling: r2_run_options_default().sampling,
  }
  let out = run_cells_ext([
    { id: "c1", source: "x = 2" },
    { id: "c2", source: "table[\n  i in 1..2\n  i\n]" },
    { id: "c3", source: "ref[\"tbl\"]" },
    { id: "c4", source: "ref[\"nope\"]" },
  ], opts)
  assert_eq(out.errors.length(), 0)
  assert_eq(value_kind(r21_val(out, 2)), "ref")
  match r21_val(out, 2) {
    VRef(h) => {
      assert_eq(h.name, "tbl")
      assert_eq(h.target_cell, "c2")
      assert_eq(h.target_kind, "table")
      assert_true(h.resolved)
    }
    _ => fail("期望 VRef")
  }
  match r21_val(out, 3) {
    VRef(h) => {
      assert_true(!h.resolved)
      assert_eq(h.target_cell, "")
    }
    _ => fail("期望 VRef")
  }
  assert_eq(out.labels.length(), 1)
  assert_eq(out.labels[0].name, "tbl")
}

///|
test "R2.1 ref 参数必须是字符串字面量;ref 不把编号当数值" {
  let bad = r21_run_lines(["x = 1", "ref[x]"])
  assert_eq(r21_one_err(bad).code, "params")
  let bad2 = r21_run_lines(["ref[\"1\"]", "1 + ref[\"1\"]"])
  // 字符串是名称,不是编号;未知标签只给未解析句柄,算术加句柄报 params
  assert_true(bad2.errors.length() > 0)
  assert_eq(r21_one_err(bad2).code, "params")
}

///|
test "R2.1 计算依赖:表达式 ref 成环报 params;注释里的 ref 不构成计算依赖" {
  let cyc = r21_run_lines([
    "label[\"a\", ref[\"b\"]]",
    "label[\"b\", ref[\"a\"]]",
  ])
  let d = r21_one_err(cyc)
  assert_eq(d.code, "params")
  assert_true(d.message.contains("计算依赖成环"))
  assert_true(d.message.contains("c1"))
  assert_true(d.message.contains("c2"))
  assert_eq(cyc.results.length(), 0)
  // 注释/文字里的 ref 不参与求值,也不成环
  let text = r21_run_lines([
    "# 图注:见表 ref[\"b\"] 与 ref[\"a\"]",
    "label[\"a\", 1]",
    "label[\"b\", 2]",
  ])
  assert_eq(text.errors.length(), 0)
  assert_eq(text.labels.length(), 2)
}

///|
test "R2.1 计算引用不能前向:ref 指向后文 label 仍可成环检测/给准确诊断" {
  // 前向计算引用(非环)由使用方诊断:这里 ref 本身返回未解析句柄,但知道目标格
  let out = r21_run_lines([
    "r = ref[\"b\"]",
    "label[\"b\", 3]",
  ])
  assert_eq(out.errors.length(), 0)
  match r21_val(out, 0) {
    VRef(h) => {
      assert_eq(h.name, "b")
      assert_eq(h.target_cell, "c2")
      assert_true(!h.resolved)
    }
    _ => fail("期望 VRef")
  }
}

///|
test "R2.1 字符串字面量:转义、不能跨行、不能独立求值" {
  // 转义在词法层生效;名称含 \ 或 " 时随后被名称规则拒绝(params,而非 syntax)
  let out = r21_run_lines(["label[\"a\\\\b\", 1]"])
  assert_eq(r21_one_err(out).code, "params")
  let out2 = r21_run_lines(["label[\"a\\\"b\", 1]"])
  assert_eq(r21_one_err(out2).code, "params")
  // ref 名同样经转义;未命中的句柄保留解析后的名称
  let refOut = r21_run_lines(["r = ref[\"a\\\\b\"]", "q = ref[\"a\\\"b\"]"])
  assert_eq(refOut.errors.length(), 0)
  match r21_val(refOut, 0) {
    VRef(h) => assert_eq(h.name, "a\\b")
    _ => fail("期望 VRef")
  }
  match r21_val(refOut, 1) {
    VRef(h) => assert_eq(h.name, "a\"b")
    _ => fail("期望 VRef")
  }
  let bad = r21_run_lines(["label[\"a\nb\", 1]"])
  let d = r21_one_err(bad)
  assert_eq(d.code, "syntax")
  let bad2 = r21_run_lines(["\"abc\""])
  // 直接以字符串作语句:EString 不可求值(如尚未被 eval_expr 识别会走到未知字符)
  assert_true(bad2.errors.length() > 0)
  let bad3 = r21_run_lines(["label[\"abc, 1]"])
  assert_eq(r21_one_err(bad3).code, "syntax")
}

///|
test "R2.1 label 的表达式只求值一次(测量源保持不变)" {
  let direct = r21_run_lines(["m = 2 +/- 0.1 cm"])
  let wrapped = r21_run_lines(["m = label[\"mm\", 2 +/- 0.1 cm]"])
  assert_eq(wrapped.errors.length(), 0)
  match (r21_val(direct, 0), r21_val(wrapped, 0)) {
    (VMeasure(a), VMeasure(b)) => {
      assert_eq(a.center_canonical, b.center_canonical)
      assert_eq(a.sigma_canonical, b.sigma_canonical)
      assert_eq(a.sources.length(), b.sources.length())
    }
    _ => fail("期望测量量")
  }
}

///|
test "R2.1 协议:run 响应带 labels(仅非空时);可选 labels 参与标签表" {
  let plain = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}]}",
  )
  assert_true(plain.contains("\"ok\":true"))
  assert_true(!plain.contains("\"labels\""))
  let withResp = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"label[\\\"obs\\\", 2]\"}],\"labels\":[{\"name\":\"row-a\",\"cell\":\"c1\",\"kind\":\"row\"}]}",
  )
  assert_true(withResp.contains("\"ok\":true"))
  assert_true(withResp.contains("\"labels\""))
  assert_true(withResp.contains("\"name\":\"obs\""))
  assert_true(withResp.contains("\"name\":\"row-a\""))
  assert_true(withResp.contains("\"kind\":\"row\""))
}

///|
test "R2.1 协议:labels 形状错误给 file 诊断且不执行" {
  let bad = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"labels\":\"oops\"}",
  )
  assert_true(bad.contains("\"ok\":false"))
  assert_true(bad.contains("\"code\":\"file\""))
  assert_true(!bad.contains("\"results\":[{\"id\""))
  let bad2 = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"curveZoom\":{\"c1\":[1]}}",
  )
  assert_true(bad2.contains("\"ok\":false"))
}

///|
test "R2.1 协议:overlays 形状错误对非图 cell 无影响;空 overlays 保持旧响应" {
  let ok = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"overlays\":{\"c1\":[{\"id\":\"u_1\",\"name\":\"f\",\"expr\":\"t^2\",\"color\":\"#1f6feb\",\"style\":\"dashed\",\"hidden\":false}]}}",
  )
  assert_true(ok.contains("\"ok\":true"))
  let bad = handle_request(
    "{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"c1\",\"source\":\"x = 2\"}],\"overlays\":[]}",
  )
  assert_true(bad.contains("\"ok\":false"))
  assert_true(bad.contains("\"code\":\"file\""))
}

///|
test "R2.1 字符串列/诊断列按码点;" {
  let out = r21_run_lines(["label[\"中文名\", 1]", "label[\"中文名\", 2]"])
  let d = r21_one_err(out)
  assert_eq(d.code, "params")
  assert_eq(d.cell, "c2")
  assert_true(d.message.contains("中文名"))
}
