// R3.1–R3.2 数据处理白盒测试(CSV/TSV、数据集、掩码、插值/微分/积分、同名拟合隔离)。

///|
fn r31_wb_opts(ds : Array[DatasetSpec]) -> RunOptions {
  let d = r2_run_options_default()
  {
    labels: d.labels,
    overlays: d.overlays,
    curve_zoom: d.curve_zoom,
    sampling: d.sampling,
    datasets: ds,
  }
}

///|
fn r31_wb_run(sources : Array[String], ds : Array[DatasetSpec]) -> RunOutcome {
  let cells : Array[CellInput] = []
  for i, s in sources {
    cells.push({ id: "c" + i.to_string(), source: s })
  }
  run_cells_ext(cells, r31_wb_opts(ds))
}

///|
fn r31_wb_spec(name : String, format : String, text : String, columns : Array[DatasetColumnSpec]) -> DatasetSpec {
  {
    name,
    format,
    text,
    delimiter: "",
    has_header: true,
    missing: [],
    columns,
  }
}

///|
fn r31_wb_ok(out : RunOutcome) -> Unit raise {
  if out.errors.length() > 0 {
    fail("运行失败:" + out.errors[0].message)
  }
}

///|
fn r31_wb_close(a : Double, b : Double, tol : Double) -> Unit raise {
  if !((a - b).abs() <= tol) {
    fail("期望 \{b},得到 \{a}(容差 \{tol})")
  }
}

///|
test "R3.1 CSV/TSV 引号/转义/内嵌换行/原始行号与预览缺测" {
  let text = "t,y,note\r\n0,1,\"a,b\"\r\n1,NA,\"line1\nline2\"\r\n2,3.5,\"say \"\"hi\"\"\"\r\n"
  let pv = match r31_preview_raw("csv", text, "", true, [], 20) {
    Ok(p) => p
    Err(_) => abort("预览解析失败")
  }
  assert_eq(pv.format, "csv")
  assert_eq(pv.delimiter, ",")
  assert_eq(pv.columns.length(), 3)
  assert_eq(pv.columns[0].kind, "number")
  assert_eq(pv.columns[1].missing, 1)
  assert_eq(pv.columns[2].kind, "text")
  // 原始行号:第 3 条记录内含换行,下一条记录起始物理行号为 5
  assert_eq(pv.rows.length(), 3)
  assert_eq(pv.rows[0].line, 2)
  assert_eq(pv.rows[1].line, 3)
  assert_eq(pv.rows[2].line, 5)
  assert_true(pv.rows[1].cells[1].missing)
  assert_eq(pv.rows[2].cells[2].raw, "say \"hi\"")
  let ds = r31_wb_spec("s", "csv", text, [])
  let t = match r31_build_dataset(ds) {
    Ok(t) => t
    Err(m) => abort("数据集构造失败:" + m)
  }
  assert_eq(t.row_keys, ["2", "3", "5"])
  assert_eq(t.columns[0].name, "row")
  assert_eq(t.columns.length(), 4)
  // 缺测保留 DSMissing,不压缩行
  assert_true(t.columns[2].cells[1].state is DSMissing)
  // 非数值文本按缺测保留并带原因
  assert_true(t.columns[3].cells[0].state is DSMissing)
  // TSV 自动识别
  let pv2 = match r31_preview_raw("auto", "a\tb\n1\t2\n3\t4\n", "", true, [], 5) {
    Ok(p) => p
    Err(_) => abort("TSV 解析失败")
  }
  assert_eq(pv2.format, "tsv")
  assert_eq(pv2.delimiter_name, "tab")
  assert_eq(pv2.columns.length(), 2)
}

///|
test "R3.1 列名/单位映射、重复表头去重与误差列合并" {
  let pv = match r31_preview_raw(
    "csv",
    "time [s],value [m],value [m],err\n0,1,2,0.1\n",
    "",
    true,
    [],
    5,
  ) {
    Ok(p) => p
    Err(_) => abort("预览失败")
  }
  assert_eq(pv.columns[0].header_name, "time")
  assert_eq(pv.columns[0].header_unit, "s")
  assert_eq(pv.columns[1].name, "value")
  assert_eq(pv.columns[2].name, "value_2")
  let cols = [
    { source: "time", name: "t", unit: "", error_of: "", ignore: false },
    { source: "value", name: "y", unit: "", error_of: "", ignore: false },
    { source: "value_2", name: "y2", unit: "", error_of: "", ignore: false },
    { source: "err", name: "yerr", unit: "", error_of: "y", ignore: false },
  ]
  let spec = r31_wb_spec("m", "csv", "time [s],value [m],value [m],err\n0,1,2,0.1\n1,2,3,0.2\n", cols)
  let out3 = r31_wb_run(
    [
      "ds = dataset[\"m\"]",
      "y = col[ds, \"y\"]",
      "y",
    ],
    [spec],
  )
  r31_wb_ok(out3)
  match li_val(out3, 2) {
    VArray(a) => {
      assert_eq(a.data.length(), 2)
      match a.data[0] {
        VMeasure(m) => {
          let (c, s, u) = m_display(m)
          r31_wb_close(c, 1.0, 1.0e-12)
          r31_wb_close(s, 0.1, 1.0e-12)
          assert_eq(u, "m")
        }
        other => fail("期望 VMeasure,得到 " + value_kind(other))
      }
    }
    other => fail("期望 VArray,得到 " + value_kind(other))
  }
}

///|
test "R3.1 掩码三值逻辑、排除、排序后行键保持与单位算子" {
  let text = "t [s],y [m]\n0,1\n1,2\n2,NA\n3,4\n4,5\n"
  let spec = r31_wb_spec("s", "csv", text, [])
  let out = r31_wb_run(
    [
      "ds = dataset[\"s\"]",
      "m = mask[ds, \"t >= 1 and t <= 3\"]",
      "ex = mask[ds, \"y > 4 or t < 1\", \"exclude\"]",
      "s = sortby[ds, \"y\", \"desc\"]",
      "sm = mask[s, \"row >= 5\"]",
      "t = col[m, \"t\"]",
      "tv = trapz[t, col[m, \"y\"]]",
      "dy = diff[t, col[m, \"y\"]]",
      "ip = interp[{0 s, 2 s, 2 s, 4 s}, {0 m, 4 m, 8 m, 16 m}, 3 s]",
    ],
    [spec],
  )
  r31_wb_ok(out)
  // mask keep:t=1,3 (t=2 y 缺测但条件为真仍保留;t=0/4 不满足)
  match li_val(out, 1) {
    VTable(t) => assert_eq(t.row_keys, ["3", "4", "5"])
    _ => fail("mask 应返回表")
  }
  // exclude 条件为真的行排除;缺测行保留(t=2)
  match li_val(out, 2) {
    VTable(t) => assert_eq(t.row_keys, ["3", "4", "5"])
    _ => fail("exclude 应返回表")
  }
  // sortby 后行键保留,再 mask row>=5 选到原行 5/6(按 y 降序 [6,5,4,3,2])
  match li_val(out, 4) {
    VTable(t) => assert_eq(t.row_keys, ["6", "5"])
    _ => fail("排序后掩码应返回表")
  }
  // trapz over t=1,3 y=2,4 → 0.5*(2+4)*2 = 6 m*s
  match li_val(out, 6) {
    VMeasure(m) => {
      let (c, _s, _u) = m_display(m)
      r31_wb_close(c, 6.0, 1.0e-9)
    }
    VReal(v) => r31_wb_close(v, 6.0, 1.0e-9)
    other => fail("trapz 应是数值/测量量,得到 " + value_kind(other))
  }
  // diff t=1,3 y=2,4 (仅 2 个不同点) → 1 m/s
  match li_val(out, 7) {
    VArray(a) => {
      assert_eq(a.data.length(), 3)
      match a.data[0] {
        VMeasure(m) => r31_wb_close(m.center_canonical, 1.0, 1.0e-9)
        VReal(v) => r31_wb_close(v, 1.0, 1.0e-9)
        other => fail("diff 元素类型 " + value_kind(other))
      }
      assert_true(a.data[1] is VMissing)
      match a.data[2] {
        VMeasure(m) => r31_wb_close(m.center_canonical, 1.0, 1.0e-9)
        VReal(v) => r31_wb_close(v, 1.0, 1.0e-9)
        other => fail("diff 元素类型 " + value_kind(other))
      }
    }
    _ => fail("diff 应返回数组")
  }
  // interp 重复 x=2 取均值 6;查询 3 → 11 m
  match li_val(out, 8) {
    VMeasure(m) => {
      let (c, _s, _u) = m_display(m)
      r31_wb_close(c, 11.0, 1.0e-9)
    }
    other => fail("interp 单位结果应为 VMeasure,得到 " + value_kind(other))
  }
}

///|
test "R3.1 非均匀微分/梯形积分/缺测与外推缺测" {
  let out = r31_wb_run(
    [
      "dy = diff[{0, 1, 3}, {0, 1, 9}]",
      "area = trapz[{0, 1, 3}, {0, 1, 9}]",
      "area2 = trapz[{0, 1, 2, 3}, {0, 1, _, 9}]",
      "iq = interp[{0, 2, 2, 4}, {0, 4, 8, 16}, {0, 2, 3, 5}]",
    ],
    [],
  )
  r31_wb_ok(out)
  match li_val(out, 0) {
    VArray(a) => {
      let vals : Array[Double] = []
      for v in a.data {
        vals.push(td_real_of(Some(v)))
      }
      r31_wb_close(vals[0], 0.0, 1.0e-9)
      r31_wb_close(vals[1], 2.0, 1.0e-9)
      r31_wb_close(vals[2], 6.0, 1.0e-9)
    }
    _ => fail("diff 应返回数组")
  }
  // trapz t^2 on {0,1,3}: 0.5 + 10 = 10.5(梯形法则)
  r31_wb_close(td_real_of(Some(li_val(out, 1))), 10.5, 1.0e-9)
  // 缺测点剔除后 (0,0),(1,1),(3,9): 0.5 + 10 = 10.5
  r31_wb_close(td_real_of(Some(li_val(out, 2))), 10.5, 1.0e-9)
  match li_val(out, 3) {
    VArray(a) => {
      assert_eq(a.data.length(), 4)
      r31_wb_close(td_real_of(Some(a.data[0])), 0.0, 1.0e-9)
      r31_wb_close(td_real_of(Some(a.data[1])), 6.0, 1.0e-9)
      r31_wb_close(td_real_of(Some(a.data[2])), 11.0, 1.0e-9)
      assert_true(a.data[3] is VMissing)
      assert_eq(a.row_keys, ["1", "2", "3", "4"])
    }
    _ => fail("interp 查询数组应返回数组")
  }
}

///|
test "R3.1 表格散点与同名拟合结果隔离" {
  let csv1 = "t,y,yerr\n0,4.0,0.1\n1,3.1,0.1\n2,2.5,0.1\n3,2.2,0.1\n4,2.05,0.1\n"
  let csv2 = "t,y,yerr\n0,8.0,0.1\n1,6.2,0.1\n2,5.0,0.1\n3,4.4,0.1\n4,4.1,0.1\n"
  let cols = [
    { source: "t", name: "t", unit: "", error_of: "", ignore: false },
    { source: "y", name: "y", unit: "", error_of: "", ignore: false },
    { source: "yerr", name: "yerr", unit: "", error_of: "y", ignore: false },
  ]
  let s1 = r31_wb_spec("d1", "csv", csv1, cols)
  let s2 = r31_wb_spec("d2", "csv", csv2, cols)
  let out = r31_wb_run(
    [
      "F[t] := A*exp[-k*t]+B",
      "d1 = dataset[\"d1\"]",
      "d2 = dataset[\"d2\"]",
      "t1 = col[d1, \"t\"]",
      "y1 = col[d1, \"y\"]",
      "t2 = col[d2, \"t\"]",
      "y2 = col[d2, \"y\"]",
      "r1 = fitnl[F, t1, y1, {2, 0.5, 2}, \"params=A,k,B; sigma_y=0.1\"]",
      "r2 = fitnl[F, t2, y2, {2, 0.5, 2}, \"params=A,k,B; sigma_y=0.1\"]",
      "r1.A",
      "r2.A",
      "fitpred[r1, 1.0]",
      "fitpred[r2, 1.0]",
      "ch = scatter[mask[d1, \"t <= 2\"], \"t\", \"y\"]",
      "ch2 = scatter[d1, \"t\", \"y\"]",
    ],
    [s1, s2],
  )
  r31_wb_ok(out)
  let a1 = td_real_of(Some(li_val(out, 9)))
  let a2 = td_real_of(Some(li_val(out, 10)))
  assert_true((a1 - a2).abs() > 1.0)
  let p1 = td_real_of(Some(li_val(out, 11)))
  let p2 = td_real_of(Some(li_val(out, 12)))
  assert_true((p1 - p2).abs() > 1.0)
  match li_val(out, 13) {
    VChart(c) => {
      assert_eq(c.chart_kind, "dataset")
      assert_eq(c.points.length(), 3)
      assert_eq(c.points[0].key, "2")
    }
    _ => fail("mask 后 scatter 应返回图")
  }
  match li_val(out, 14) {
    VChart(c) => {
      assert_eq(c.points.length(), 5)
      // 误差列合并到 y 的 VMeasure 上,误差棒数据保留
      match c.points[0].y {
        VMeasure(m) => r31_wb_close(m.sigma_canonical, 0.1, 1.0e-12)
        _ => fail("y 应为带误差 VMeasure")
      }
    }
    _ => fail("scatter 应返回图")
  }
}
