// R4.0 数据对象体系白盒测试:单位/状态/来源/Dict/内省/积分插值/序列化/后端拒绝。

///|
fn r40_cells(lines : Array[String]) -> Array[CellInput] {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c" + i.to_string(), source: s })
  }
  cells
}

///|
fn r40_run(lines : Array[String]) -> RunOutcome {
  run_cells(r40_cells(lines))
}

///|
fn r40_ok(out : RunOutcome, what : String) -> Unit raise {
  if out.errors.length() > 0 {
    let d = out.errors[0]
    fail(what + ": [" + d.code + "] " + d.message + " @" + d.cell)
  }
}

///|
fn r40_val(out : RunOutcome, i : Int32) -> Value {
  if i < 0 || i >= out.results.length() {
    abort("结果下标越界:" + i.to_string())
  }
  out.results[i].value
}

///|
fn r40_err1(lines : Array[String], what : String) -> Diagnostic raise {
  let out = r40_run(lines)
  if out.errors.length() != 1 {
    fail(what + ": 期望 1 个错误,得到 " + out.errors.length().to_string())
  }
  out.errors[0]
}

///|
fn r40_close(a : Double, b : Double, tol : Double) -> Unit raise {
  if a.is_nan() || !((a - b).abs() <= tol) {
    fail("期望 " + b.to_string() + ",得到 " + a.to_string() + ",容差 " + tol.to_string())
  }
}

///|
fn r40_meas(v : Value) -> Measure raise {
  match v {
    VMeasure(m) => m
    _ => {
      fail("期望测量量,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r40_real(v : Value) -> Double raise {
  match v {
    VReal(d) => d
    VInt(i) => i.to_double()
    VMeasure(m) => {
      let (c, _, _) = m_display(m)
      c
    }
    _ => {
      fail("期望数值,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r40_disp_m(v : Value) -> (Double, Double, String) raise {
  let m = r40_meas(v)
  m_display(m)
}

///|
test "R4.0 A 精确数值、单位与错误诊断" {
  let out = r40_run([
    "a = 1 m + 20 cm",
    "b = 2 m * 3 m",
    "c = 6 m / 2 s",
    "i = 2 + 3",
    "f = 2.5 + 1.5",
  ])
  r40_ok(out, "A 基础单位")
  let (ca, sa, ua) = r40_disp_m(r40_val(out, 0))
  r40_close(ca, 1.2, 1.0e-12)
  r40_close(sa, 0.0, 0.0)
  assert_eq(ua, "m")
  let (cb, _, ub) = r40_disp_m(r40_val(out, 1))
  r40_close(cb, 6.0, 1.0e-12)
  assert_eq(ub, "m^2")
  let (cc, _, uc_) = r40_disp_m(r40_val(out, 2))
  r40_close(cc, 3.0, 1.0e-12)
  assert_eq(uc_, "m/s")
  match r40_val(out, 3) {
    VInt(x) => assert_eq(x, 5L)
    other => fail("整数运算应保持 VInt:" + value_kind(other))
  }
  match r40_val(out, 4) {
    VReal(x) => r40_close(x, 4.0, 0.0)
    other => fail("实数运算应为 VReal:" + value_kind(other))
  }
  let d1 = r40_err1(["1 m + 1 s"], "A 异量纲加法")
  assert_eq(d1.code, "dimension")
  let d2 = r40_err1(["ln[1 m]"], "A ln 带量纲")
  assert_eq(d2.code, "dimension")
}

///|
test "R4.0 B/C/D/E 来源身份、协方差与重复引用" {
  let out = r40_run([
    "a = 3 ± 0.1 m",
    "b = 3 ± 0.1 m",
    "c = a",
    "x = a - a",
    "y = a - c",
    "z = a - b",
    "s = a + a",
    "p = a * a",
    "q = a / a",
    "two = 2*a",
    "neg = -a",
  ])
  r40_ok(out, "B/C/D/E 来源")
  let (cx, sx, ux) = r40_disp_m(r40_val(out, 3))
  r40_close(cx, 0.0, 1.0e-15)
  r40_close(sx, 0.0, 0.0)
  assert_eq(ux, "m")
  let (cy, sy, _) = r40_disp_m(r40_val(out, 4))
  r40_close(cy, 0.0, 1.0e-15)
  r40_close(sy, 0.0, 0.0)
  let (cz, sz, _) = r40_disp_m(r40_val(out, 5))
  r40_close(cz, 0.0, 1.0e-15)
  r40_close(sz, (0.02 : Double).sqrt(), 1.0e-15)
  let (cs, ss, _) = r40_disp_m(r40_val(out, 6))
  r40_close(cs, 6.0, 1.0e-15)
  r40_close(ss, 0.2, 1.0e-15)
  let (cp, sp, up) = r40_disp_m(r40_val(out, 7))
  r40_close(cp, 9.0, 1.0e-15)
  r40_close(sp, 0.6, 1.0e-15)
  assert_eq(up, "m^2")
  let (cq, sq, uq) = r40_disp_m(r40_val(out, 8))
  r40_close(cq, 1.0, 1.0e-15)
  r40_close(sq, 0.0, 0.0)
  assert_eq(uq, "")
  // 内省:cov/corr/unc
  let out2 = r40_run([
    "a = 3 ± 0.1 m",
    "b = 2*a",
    "c = -a",
    "ua = unc[a]",
    "ub = unc[b]",
    "covab = cov[a,b]",
    "corr1 = corr[a,b]",
    "corrm = corr[a,c]",
    "rela = rel[a]",
    "la = val[a]",
    "unita = unit[a]",
    "ka = kind[a]",
    "ks = sources[a]",
  ])
  r40_ok(out2, "E 内省")
  let (uca, _, uua) = r40_disp_m(r40_val(out2, 3))
  r40_close(uca, 0.1, 1.0e-15)
  assert_eq(uua, "m")
  let (ucb, _, _) = r40_disp_m(r40_val(out2, 4))
  r40_close(ucb, 0.2, 1.0e-15)
  let (ccov, scov, ucov) = r40_disp_m(r40_val(out2, 5))
  r40_close(ccov, 0.02, 1.0e-15)
  r40_close(scov, 0.0, 0.0)
  assert_eq(ucov, "m^2")
  r40_close(r40_real(r40_val(out2, 6)), 1.0, 1.0e-12)
  r40_close(r40_real(r40_val(out2, 7)), -1.0, 1.0e-12)
  r40_close(r40_real(r40_val(out2, 8)), 0.1 / 3.0, 1.0e-15)
  let (cl, sl, ult) = r40_disp_m(r40_val(out2, 9))
  r40_close(cl, 3.0, 0.0)
  r40_close(sl, 0.0, 0.0)
  assert_eq(ult, "m")
  match r40_val(out2, 10) {
    VString(s) => assert_eq(s, "m")
    _ => fail("unit[a] 应为字符串")
  }
  match r40_val(out2, 11) {
    VString(s) => assert_eq(s, "measure")
    _ => fail("kind[a] 应为字符串 measure")
  }
  match r40_val(out2, 12) {
    VArray(arr) => {
      assert_eq(arr.data.length(), 1)
      match arr.data[0] {
        VDict(d) => {
          assert_eq(d.entries.length(), 2)
          match d.entries[0].1 {
            VString(id) => assert_true(id.length() > 0, msg="来源 id 非空")
            _ => fail("来源 id 应为字符串")
          }
          match d.entries[1].1 {
            VMeasure(cm) => {
              let (cv, _, uv) = m_display(cm)
              r40_close(cv, 0.1, 1.0e-15)
              assert_eq(uv, "m")
            }
            _ => fail("contribution 应为测量量")
          }
        }
        _ => fail("sources 元素应为字典")
      }
    }
    _ => fail("sources[a] 应为数组")
  }
}

///|
test "R4.0 F 数组/字典/表格来源保留与广播" {
  let out = r40_run([
    "x = 3 ± 0.1",
    "xs = {x, x, x}",
    "bd = x * {1, 2, 3}",
    "diffSame = bd[1] / 1 - bd[2] / 2",
    "ys = {3 ± 0.1, 3 ± 0.1, 3 ± 0.1}",
    "diffInd = ys[1] - ys[2]",
    "a = 3 ± 0.1 m",
    "arr = {a, a}",
    "arrDiff = arr[1] - arr[2]",
    "m = 3 ± 0.1 m",
    "d = {\"mass\": m, \"time\": 2 ± 0.05 s, \"missing\": _}",
    "dm = d[\"mass\"]",
    "dp = d.mass",
    "dmm = d.missing",
    "dv = values[d]",
    "dk = keys[d]",
    "dlen = d.len",
    "canc = d[\"mass\"] - d[\"mass\"]",
    "v2 = dv[1] - d[\"mass\"]",
  ])
  r40_ok(out, "F 容器")
  let (_, sds, _) = r40_disp_m(r40_val(out, 3))
  r40_close(sds, 0.0, 0.0)
  let (_, sdi, _) = r40_disp_m(r40_val(out, 5))
  r40_close(sdi, (0.02 : Double).sqrt(), 1.0e-15)
  let (_, sad, _) = r40_disp_m(r40_val(out, 8))
  r40_close(sad, 0.0, 0.0)
  let (cm, sm, um) = r40_disp_m(r40_val(out, 9))
  r40_close(cm, 3.0, 0.0)
  r40_close(sm, 0.1, 1.0e-15)
  assert_eq(um, "m")
  let (cp, sp, _) = r40_disp_m(r40_val(out, 11))
  r40_close(cp, 3.0, 0.0)
  r40_close(sp, 0.1, 1.0e-15)
  let (cp2, sp2, _) = r40_disp_m(r40_val(out, 12))
  r40_close(cp2, 3.0, 0.0)
  r40_close(sp2, 0.1, 1.0e-15)
  assert_true(r40_val(out, 13) is VMissing, msg="存在的缺测值返回 VMissing")
  match r40_val(out, 14) {
    VArray(v) => assert_eq(v.data.length(), 3)
    _ => fail("values[d] 应返回数组")
  }
  match r40_val(out, 15) {
    VArray(v) => {
      assert_eq(v.data.length(), 3)
      match v.data[0] {
        VString(s) => assert_eq(s, "mass")
        _ => fail("keys 元素应为 VString")
      }
      match v.data[2] {
        VString(s) => assert_eq(s, "missing")
        _ => fail("keys 顺序应稳定")
      }
    }
    _ => fail("keys[d] 应返回数组")
  }
  match r40_val(out, 16) {
    VInt(n) => assert_eq(n, 3L)
    _ => fail("d.len 应为整数 3")
  }
  let (_, sc, _) = r40_disp_m(r40_val(out, 17))
  r40_close(sc, 0.0, 0.0)
  let (_, sv, _) = r40_disp_m(r40_val(out, 18))
  r40_close(sv, 0.0, 0.0)
  // 重复键与缺失键
  let dup = r40_err1(["d = {\"a\": 1, \"a\": 2}"], "F 重复键")
  assert_true(dup.message.contains("重复"), msg=dup.message)
  let miss = r40_err1(["d = {\"a\": 2}", "d[\"b\"]"], "F 缺失键")
  assert_eq(miss.code, "undefined")
}

///|
test "R4.0 F2 表格列提取/排序/掩码/切片保留来源与行键" {
  let csv = "t [s],y [m],ye [m]\n0,1,0.1\n1,2,0.2\n2,3,0.3\n"
  let cols = [
    { source: "t", name: "t", unit: "", error_of: "", ignore: false },
    { source: "y", name: "y", unit: "", error_of: "", ignore: false },
    { source: "ye", name: "ye", unit: "", error_of: "y", ignore: false },
  ]
  let spec = {
    name: "d",
    format: "csv",
    text: csv,
    delimiter: "",
    has_header: true,
    missing: [],
    columns: cols,
  }
  let def = r2_run_options_default()
  let opts : RunOptions = {
    labels: def.labels,
    overlays: def.overlays,
    curve_zoom: def.curve_zoom,
    sampling: def.sampling,
    datasets: [spec],
  }
  let out = run_cells_ext(
    r40_cells([
      "ds = dataset[\"d\"]",
      "ys = col[ds, \"y\"]",
      "ts = col[ds, \"t\"]",
      "u1 = unc[ys[1]]",
      "area = trapz[ts, ys]",
      "m = mask[ds, \"t >= 1 and t <= 2\"]",
      "ym = col[m, \"y\"]",
      "srt = sortby[ds, \"y\", \"desc\"]",
      "ysort = col[srt, \"y\"]",
      "chkMask = ym[1] - ys[2]",
      "chkSort = ysort[1] - ys[3]",
      "slice = ys[2..3]",
      "chkSlice = slice[1] - ys[2]",
    ]),
    opts,
  )
  r40_ok(out, "F2 表格来源")
  let (cu, _, uu) = r40_disp_m(r40_val(out, 3))
  r40_close(cu, 0.1, 1.0e-15)
  assert_eq(uu, "m")
  let (ca, sa, ua) = r40_disp_m(r40_val(out, 4))
  r40_close(ca, 4.0, 1.0e-12)
  r40_close(sa, (0.065 : Double).sqrt(), 1.0e-12)
  assert_true(ua == "m*s" || ua == "s*m", msg=ua)
  let (_, sMask, _) = r40_disp_m(r40_val(out, 9))
  r40_close(sMask, 0.0, 0.0)
  let (_, sSort, _) = r40_disp_m(r40_val(out, 10))
  r40_close(sSort, 0.0, 0.0)
  let (_, sSlice, _) = r40_disp_m(r40_val(out, 12))
  r40_close(sSlice, 0.0, 0.0)
  // 行键保留
  match r40_val(out, 7) {
    VTable(t) => assert_eq(t.row_keys, ["4", "3", "2"])
    _ => fail("sortby 应返回表")
  }
  match r40_val(out, 5) {
    VTable(t) => assert_eq(t.row_keys, ["3", "4"])
    _ => fail("mask 应返回表")
  }
}

///|
test "R4.0 F3 空字典、字符串值与动态键" {
  let out = r40_run([
    "ed = {:}",
    "elen = ed.len",
    "eks = keys[ed]",
    "d2 = {\"k\": \"hello\"}",
    "sv = d2.k",
    "kk = keys[d2][1]",
    "dv = d2[kk]",
    "dk = kind[sv]",
  ])
  r40_ok(out, "F3")
  match r40_val(out, 1) {
    VInt(n) => assert_eq(n, 0L)
    _ => fail("空字典 len")
  }
  match r40_val(out, 2) {
    VArray(a) => assert_eq(a.data.length(), 0)
    _ => fail("空字典 keys")
  }
  match r40_val(out, 4) {
    VString(s) => assert_eq(s, "hello")
    _ => fail("字符串字典值")
  }
  match r40_val(out, 5) {
    VString(s) => assert_eq(s, "k")
    _ => fail("keys 字符串")
  }
  match r40_val(out, 6) {
    VString(s) => assert_eq(s, "hello")
    _ => fail("VString 动态键索引")
  }
  match r40_val(out, 7) {
    VString(s) => assert_eq(s, "string")
    _ => fail("kind string")
  }
}

///|
test "R4.0 G 缺测与内省特殊值" {
  let out = r40_run([
    "k = kind[_]",
    "v = val[_]",
    "u = unit[_]",
    "n = unc[_]",
    "r = rel[_]",
    "s = sources[_]",
    "c = cov[_, 1]",
  ])
  r40_ok(out, "G 缺测")
  match r40_val(out, 0) {
    VString(s) => assert_eq(s, "missing")
    _ => fail("kind[_]")
  }
  for i in 1..<7 {
    assert_true(r40_val(out, i) is VMissing, msg="缺测内省应传播 missing")
  }
  let rzero = r40_err1(["x = 0 ± 0.1", "rel[x]"], "rel[0±]")
  assert_eq(rzero.code, "domain")
  let cz = r40_err1(["a = 1 ± 0.1", "b = 2 ± 0.2", "corr[a, a*0 + 1]"], "零方差 corr")
  assert_eq(cz.code, "domain")
  let rz0 = r40_err1(["rel[0]"], "rel[0]")
  assert_eq(rz0.code, "domain")
}

///|
test "R4.0 H 梯形积分、插值与微分的完整传播" {
  let out = r40_run([
    "x = {0, 1, 2}",
    "y = {1 ± 0.1, 3 ± 0.1, 5 ± 0.1}",
    "area = trapz[x, y]",
    "ip = interp[x, y, 1.5]",
    "q2 = interp[x, y, 1.5 ± 0.2]",
    "a = 2 ± 0.1",
    "ys = {a, a, a}",
    "shared = trapz[x, ys]",
    "xs = {0 ± 0.01, 1 ± 0.01, 2 ± 0.01}",
    "xArea = trapz[xs, y]",
    "dy = diff[{0, 1, 3}, {0 ± 0.1, 1 ± 0.1, 9 ± 0.1}]",
  ])
  r40_ok(out, "H")
  let (ca, sa, ua) = r40_disp_m(r40_val(out, 2))
  // 6 与 sqrt(0.015)
  // 注意 y 无量纲但带误差,宽度 x 无量纲
  r40_close(ca, 6.0, 1.0e-12)
  r40_close(sa, 0.1224744871391589, 1.0e-12)
  assert_eq(ua, "")
  let (ci, si, _) = r40_disp_m(r40_val(out, 3))
  r40_close(ci, 4.0, 1.0e-12)
  r40_close(si, 0.0707106781186548, 1.0e-12)
  // q 不确定度: slope=2 -> 2*0.2=0.4; y 方差 0.005 => sqrt(0.165)
  let (cq, sq, _) = r40_disp_m(r40_val(out, 4))
  r40_close(cq, 4.0, 1.0e-12)
  r40_close(sq, (0.165 : Double).sqrt(), 1.0e-12)
  // 共享来源 a:两段各贡献 a,总 2a -> 中心4,sigma 0.2
  let (csh, ssh, _) = r40_disp_m(r40_val(out, 7))
  r40_close(csh, 4.0, 1.0e-12)
  r40_close(ssh, 0.2, 1.0e-12)
  // x 有不确定度时仍应有限且大于仅 y 的误差
  let (_, sxarea, uxarea) = r40_disp_m(r40_val(out, 9))
  assert_true(sxarea > 0.0, msg="x 不确定度应传播到积分结果")
  assert_eq(uxarea, "")
  match r40_val(out, 10) {
    VArray(v) => {
      assert_eq(v.data.length(), 3)
      let m0 = r40_meas(v.data[0])
      assert_true(m0.sigma_canonical > 0.0, msg="diff 保留 y 不确定度")
    }
    _ => fail("diff 应返回数组")
  }
  // 单位结果
  let out2 = r40_run([
    "area = trapz[{0 s, 1 s, 2 s}, {1 ± 0.1 m, 3 ± 0.1 m, 5 ± 0.1 m}]",
    "ip = interp[{0 s, 2 s}, {0 ± 0.1 m, 4 ± 0.1 m}, 1 s]",
    "dy = diff[{0 s, 1 s, 3 s}, {0 ± 0.1 m, 1 ± 0.1 m, 9 ± 0.1 m}]",
  ])
  r40_ok(out2, "H 单位")
  let (_, sa2, ua2) = r40_disp_m(r40_val(out2, 0))
  r40_close(sa2, 0.1224744871391589, 1.0e-12)
  assert_true(ua2 == "s*m" || ua2 == "m*s", msg="trapz 单位应为 m*s,得到 " + ua2)
  let (c2, s2, u2) = r40_disp_m(r40_val(out2, 1))
  r40_close(c2, 2.0, 1.0e-12)
  r40_close(s2, 0.0707106781186548, 1.0e-12)
  assert_eq(u2, "m")
  match r40_val(out2, 2) {
    VArray(arr) => {
      let m = r40_meas(arr.data[0])
      let (_, _, uu) = m_display(m)
      assert_eq(uu, "m/s")
    }
    _ => fail("diff 单位数组")
  }
}

///|
test "R4.0 I 内省接口通用语义" {
  let out = r40_run([
    "k1 = kind[2]",
    "k2 = kind[2.5]",
    "k3 = kind[true]",
    "k4 = kind[{1,2}]",
    "u1 = unit[2]",
    "u2 = unc[2]",
    "u3 = unc[2.5]",
    "r1 = rel[3 ± 0.1 m]",
    "li = kind[1 m]",
  ])
  r40_ok(out, "I")
  match r40_val(out, 0) {
    VString(s) => assert_eq(s, "int")
    _ => fail("kind int")
  }
  match r40_val(out, 1) {
    VString(s) => assert_eq(s, "real")
    _ => fail("kind real")
  }
  match r40_val(out, 2) {
    VString(s) => assert_eq(s, "bool")
    _ => fail("kind bool")
  }
  match r40_val(out, 3) {
    VString(s) => assert_eq(s, "sequence")
    _ => fail("kind list")
  }
  match r40_val(out, 4) {
    VString(s) => assert_eq(s, "")
    _ => fail("unit plain")
  }
  match r40_val(out, 5) {
    VInt(i) => assert_eq(i, 0L)
    _ => fail("unc[int] 0")
  }
  match r40_val(out, 6) {
    VReal(d) => r40_close(d, 0.0, 0.0)
    _ => fail("unc[real] 0")
  }
  r40_close(r40_real(r40_val(out, 7)), 0.1 / 3.0, 1.0e-15)
  match r40_val(out, 8) {
    VString(s) => assert_eq(s, "measure")
    _ => fail("kind measure")
  }
  let out2 = r40_run([
    "a = 3 ± 0.1 m",
    "b = 100 cm + 0 cm",
    "c = 2*a + b",
    "x = unc[a]",
    "y = cov[a, c]",
  ])
  r40_ok(out2, "I 不同单位")
  let (cx, _, ux) = r40_disp_m(r40_val(out2, 3))
  r40_close(cx, 0.1, 1.0e-15)
  assert_eq(ux, "m")
  let (cy, _, uy) = r40_disp_m(r40_val(out2, 4))
  r40_close(cy, 0.02, 1.0e-15)
  assert_eq(uy, "m^2")
}

///|
test "R4.0 J 特殊值与定义域" {
  let e1 = r40_err1(["1/0"], "除以零")
  assert_eq(e1.code, "domain")
  let e2 = r40_err1(["sqrt[0 ± 0.1]"], "零点开方带误差")
  assert_eq(e2.code, "domain")
  let e3 = r40_err1(["abs[0 ± 0.1]"], "零点绝对值")
  assert_eq(e3.code, "domain")
  let e4 = r40_err1(["ln[-1]"], "ln 负数")
  assert_eq(e4.code, "domain")
  let e5 = r40_err1(["(-1)^0.5"], "负数非整数幂")
  assert_eq(e5.code, "domain")
  let e6 = r40_err1(["exp[1000]"], "exp 溢出")
  assert_eq(e6.code, "domain")
  let e7 = r40_err1(["tan[1.5707963267948966]"], "tan 极点")
  assert_eq(e7.code, "domain")
  let ok = r40_run(["a = sqrt[0 ± 0]", "b = abs[0 ± 0]"])
  r40_ok(ok, "J 精确零点")
  match r40_val(ok, 0) {
    VMeasure(m) => r40_close(m.sigma_canonical, 0.0, 0.0)
    _ => fail("sqrt[0±0] 应为测量量")
  }
}

///|
test "R4.0 K/L 跨文档来源隔离、重算与序列化" {
  let cellsA = r40_cells(["a = 3 ± 0.1 m"])
  let cellsB = [
    { id: "c0", source: "a = 3 ± 0.1 m" },
    { id: "extra", source: "q = 1" },
  ]
  let outA = run_cells(cellsA)
  let outA2 = run_cells(cellsA)
  let outB = run_cells(cellsB)
  r40_ok(outA, "K A")
  r40_ok(outA2, "K A2")
  r40_ok(outB, "K B")
  let mA = r40_meas(r40_val(outA, 0))
  let mA2 = r40_meas(r40_val(outA2, 0))
  let mB = r40_meas(r40_val(outB, 0))
  let sa = measure_sources(mA)
  let sa2 = measure_sources(mA2)
  let sb = measure_sources(mB)
  assert_eq(sa.length(), 1)
  assert_eq(sa.length(), sa2.length())
  assert_eq(sa[0].0, sa2[0].0)
  assert_true(sa[0].0 != sb[0].0, msg="不同文档源 ID 不得碰撞")
  // 重算不累计历史来源
  r40_close(mA.sigma_canonical, mA2.sigma_canonical, 0.0)
  // 序列化:状态字段不破坏旧默认;来源 id 保留
  let j = value_to_json(VMeasure(mA)).stringify()
  assert_true(j.contains("uncertainty"), msg=j)
  assert_true(j.contains(sa[0].0), msg="JSON 应保留来源 id")
  // Dict 序列化
  let dout = r40_run(["d = {\"a\": 1 ± 0.1, \"s\": \"hi\"}"])
  r40_ok(dout, "L dict")
  let dj = value_to_json(r40_val(dout, 0)).stringify()
  assert_true(dj.contains("\"entries\""), msg=dj)
  assert_true(dj.contains("hi"), msg=dj)
}

///|
test "R4.0 M 未实现传播后端明确拒绝" {
  let def = r40_default_eval_options()
  let cfg : PropagationConfig = {
    methods: [PMTaylor],
    max_sources: def.propagation.max_sources,
    sample_count: def.propagation.sample_count,
    budget: def.propagation.budget,
    taylor_order: def.propagation.taylor_order,
  }
  let opts : EvalOptions = {
    doc_id: "",
    propagation: cfg,
    reliability_limit: def.reliability_limit,
    max_operations: def.max_operations,
  }
  let out = run_cells_with_eval_options(
    r40_cells(["a = 1 ± 0.1"]),
    r2_run_options_default(),
    opts,
  )
  assert_eq(out.errors.length(), 1)
  let msg = out.errors[0].message
  assert_true(
    msg.contains("unsupported") && msg.contains("taylor"),
    msg="应明确拒绝未实现后端:" + msg,
  )
  // 多个后端中只要含未实现也明确拒绝
  let cfg2 : PropagationConfig = {
    methods: [PMLinearCovariance, PMMonteCarlo],
    max_sources: def.propagation.max_sources,
    sample_count: def.propagation.sample_count,
    budget: def.propagation.budget,
    taylor_order: def.propagation.taylor_order,
  }
  let out2 = run_cells_with_eval_options(
    r40_cells(["a = 1 ± 0.1"]),
    r2_run_options_default(),
    { doc_id: "", propagation: cfg2, reliability_limit: def.reliability_limit, max_operations: def.max_operations },
  )
  assert_eq(out2.errors.length(), 1)
  assert_true(out2.errors[0].message.contains("monte_carlo"), msg=out2.errors[0].message)
}

///|
test "R4.0 随机表达式:来源贡献与中心有限差分一致" {
  // 可微函数使用中心有限差分(仅测试参考,不参与正式传播算法)。
  let dx = 1.0e-6
  // f(x,y) = x^2 + 3*y + sin(x*y)
  let f = fn(x : Double, y : Double) -> Double {
    x * x + 3.0 * y + trig_sin(x * y)
  }
  let x0 = 0.7
  let y0 = 1.2
  let out = r40_run([
    "x = 0.7 ± 0.03",
    "y = 1.2 ± 0.05",
    "r = x^2 + 3*y + sin[x*y]",
  ])
  r40_ok(out, "随机表达式")
  let rm = r40_meas(r40_val(out, 2))
  let xm = r40_meas(r40_val(out, 0))
  let ym = r40_meas(r40_val(out, 1))
  let kx = measure_sources(xm)[0].0
  let ky = measure_sources(ym)[0].0
  let dfdx = (f(x0 + dx, y0) - f(x0 - dx, y0)) / (2.0 * dx)
  let dfdy = (f(x0, y0 + dx) - f(x0, y0 - dx)) / (2.0 * dx)
  let sx = measure_sources(rm)
  let mut cx = 0.0
  let mut cy = 0.0
  for e in sx {
    if e.0 == kx {
      cx = e.1
    }
    if e.0 == ky {
      cy = e.1
    }
  }
  // 源贡献为导数 * 原始 sigma(无量纲,显示单位=规范单位)
  r40_close(cx, dfdx * 0.03, 1.0e-6)
  r40_close(cy, dfdy * 0.05, 1.0e-6)
  // 中心值也匹配
  r40_close(rm.center_canonical, f(x0, y0), 1.0e-10)
}

///|
test "R4.0 随机表达式多例:有限差分参考(可微函数)" {
  let dx = 1.0e-6
  let f1 = fn(x : Double, y : Double) -> Double {
    x * x * y + 2.0 * x / (1.0 + y) - 3.0 * y
  }
  let f2 = fn(x : Double, y : Double) -> Double {
    trig_sin(x) * d_exp(y / 2.0) + d_ln(1.0 + x * y) - d_sqrt(1.0 + y)
  }
  let mut seed : Int64 = 48271L
  for trial in 0..<6 {
    seed = (seed * 16807L) % 2147483647L
    let x0 = 0.5 + (seed % 997L).to_double() / 997.0
    seed = (seed * 16807L) % 2147483647L
    let y0 = 0.6 + (seed % 991L).to_double() / 991.0
    let use_f1 = trial % 2 == 0
    let expr = if use_f1 {
      "x^2*y + 2*x/(1+y) - 3*y"
    } else {
      "sin[x]*exp[y/2] + ln[1+x*y] - sqrt[1+y]"
    }
    let srcs = [
      "x = \{x0} ± 0.01",
      "y = \{y0} ± 0.02",
      "r = \{expr}",
    ]
    let out = r40_run(srcs)
    r40_ok(out, "随机 trial " + trial.to_string())
    let xm = r40_meas(r40_val(out, 0))
    let ym = r40_meas(r40_val(out, 1))
    let rm = r40_meas(r40_val(out, 2))
    let kx = measure_sources(xm)[0].0
    let ky = measure_sources(ym)[0].0
    let dfdx = if use_f1 {
      (f1(x0 + dx, y0) - f1(x0 - dx, y0)) / (2.0 * dx)
    } else {
      (f2(x0 + dx, y0) - f2(x0 - dx, y0)) / (2.0 * dx)
    }
    let dfdy = if use_f1 {
      (f1(x0, y0 + dx) - f1(x0, y0 - dx)) / (2.0 * dx)
    } else {
      (f2(x0, y0 + dx) - f2(x0, y0 - dx)) / (2.0 * dx)
    }
    let fv = if use_f1 { f1(x0, y0) } else { f2(x0, y0) }
    r40_close(rm.center_canonical, fv, 1.0e-8)
    let mut cx = 0.0
    let mut cy = 0.0
    for e in measure_sources(rm) {
      if e.0 == kx {
        cx = e.1
      }
      if e.0 == ky {
        cy = e.1
      }
    }
    r40_close(cx, dfdx * 0.01, 1.0e-5)
    r40_close(cy, dfdy * 0.02, 1.0e-5)
  }
}

///|
test "R4.0 代数恒等式:中心值与一阶来源贡献" {
  let out = r40_run([
    "x = 2.3 ± 0.1",
    "y = 1.7 ± 0.2",
    "i1 = x - x",
    "i2 = x / x",
    "i3 = (x + y) - y",
    "i4 = (x * y) / y",
    "i5 = sin[x]^2 + cos[x]^2",
    "i6 = (x + y) - y - x",
    "i7 = (x * y) / y - x",
  ])
  r40_ok(out, "恒等式")
  let check_zero = fn(idx : Int32, label : String) -> Unit raise {
    let m = r40_meas(r40_val(out, idx))
    if m.sigma_canonical.abs() > 1.0e-10 {
      fail(label + " sigma 应≈0,得到 " + m.sigma_canonical.to_string())
    }
  }
  let m1 = r40_meas(r40_val(out, 2))
  r40_close(m1.center_canonical, 0.0, 1.0e-15)
  check_zero(2, "x-x")
  let m2 = r40_meas(r40_val(out, 3))
  r40_close(m2.center_canonical, 1.0, 1.0e-15)
  check_zero(3, "x/x")
  let m3 = r40_meas(r40_val(out, 4))
  r40_close(m3.center_canonical, 2.3, 1.0e-12)
  r40_close(m3.sigma_canonical, 0.1, 1.0e-12)
  let m4 = r40_meas(r40_val(out, 5))
  r40_close(m4.center_canonical, 2.3, 1.0e-12)
  r40_close(m4.sigma_canonical, 0.1, 1.0e-12)
  let m5 = r40_meas(r40_val(out, 6))
  r40_close(m5.center_canonical, 1.0, 1.0e-8)
  assert_true(m5.sigma_canonical.abs() < 1.0e-8, msg="sin^2+cos^2 一阶贡献应≈0")
  check_zero(7, "(x+y)-y-x")
  check_zero(8, "(x*y)/y-x")
}
