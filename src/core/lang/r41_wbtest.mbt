// R4.1 函数对象、捕获、类型/定义域约束、in 与边界警告白盒测试。

///|
fn r41_cells(lines : Array[String]) -> Array[CellInput] {
  let cells : Array[CellInput] = []
  for i, s in lines {
    cells.push({ id: "c" + i.to_string(), source: s })
  }
  cells
}

///|
fn r41_run(lines : Array[String]) -> RunOutcome {
  run_cells(r41_cells(lines))
}

///|
fn r41_ok(out : RunOutcome, what : String) -> Unit raise {
  if out.errors.length() > 0 {
    let d = out.errors[0]
    fail(what + ": [" + d.code + "] " + d.message + " @" + d.cell)
  }
}

///|
fn r41_val(out : RunOutcome, i : Int32) -> Value {
  if i < 0 || i >= out.results.length() {
    abort("结果下标越界:" + i.to_string())
  }
  out.results[i].value
}

///|
fn r41_err(lines : Array[String], what : String) -> Diagnostic raise {
  let out = r41_run(lines)
  if out.errors.length() != 1 {
    fail(
      what +
      ": 期望 1 个错误,得到 " +
      out.errors.length().to_string() +
      (if out.errors.length() > 0 { " [" + out.errors[0].message + "]" } else { "" }),
    )
  }
  out.errors[0]
}

///|
fn r41_int(v : Value) -> Int64 raise {
  match v {
    VInt(i) => i
    VReal(d) =>
      if d == d.round() {
        d.to_int64()
      } else {
        fail("期望整数,得到实数 " + d.to_string())
        abort("unreachable")
      }
    _ => {
      fail("期望整数,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r41_real(v : Value) -> Double raise {
  match v {
    VInt(i) => i.to_double()
    VReal(d) => d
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
fn r41_bool(v : Value) -> Bool raise {
  match v {
    VBool(b) => b
    _ => {
      fail("期望布尔值,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
fn r41_meas(v : Value) -> Measure raise {
  match v {
    VMeasure(m) => m
    _ => {
      fail("期望测量量,得到 " + value_kind(v))
      abort("unreachable")
    }
  }
}

///|
test "R4.1-A 函数对象基础调用/别名/高阶/内置/容器/连续调用" {
  let out = r41_run([
    "f[x] := x^2",
    "g[x,y] := x^2+y^2",
    "constant[] := 3",
    "f[3]",
    "g[3,4]",
    "constant[]",
    "h[y] := g[3,y]",
    "h[4]",
    "a = f",
    "f[x] := x^3",
    "a[2]",
    "f[2]",
    "apply[q,x] := q[x]",
    "apply[f,2]",
    "apply[Sin,0]",
    "id[x] := x",
    "id[a][2]",
    "fs = {a,Sin}",
    "fs[1][2]",
    "fs[2][0]",
    "d = {\"sq\": a}",
    "d[\"sq\"][2]",
    "d.sq[2]",
  ])
  r41_ok(out, "A 基础")
  assert_eq(r41_int(r41_val(out, 3)), 9L)
  assert_eq(r41_int(r41_val(out, 4)), 25L)
  assert_eq(r41_int(r41_val(out, 5)), 3L)
  assert_eq(r41_int(r41_val(out, 7)), 25L)
  assert_eq(r41_int(r41_val(out, 10)), 4L)
  assert_eq(r41_int(r41_val(out, 11)), 8L)
  assert_eq(r41_int(r41_val(out, 13)), 8L)
  assert_true((r41_real(r41_val(out, 14)) - 0.0).abs() < 1.0e-12)
  assert_eq(r41_int(r41_val(out, 16)), 4L)
  assert_eq(r41_int(r41_val(out, 18)), 4L)
  assert_true((r41_real(r41_val(out, 19)) - 0.0).abs() < 1.0e-12)
  assert_eq(r41_int(r41_val(out, 21)), 4L)
  assert_eq(r41_int(r41_val(out, 22)), 4L)

  let e1 = r41_err(["f[x] := x^2", "f[3,4]"], "arity 多参")
  assert_eq(e1.code, "params")
  let e2 = r41_err(["g[x,y] := x+y", "g[1]"], "arity 少参")
  assert_eq(e2.code, "params")
  let e3 = r41_err(["z = 3", "z[1]"], "非函数调用")
  assert_eq(e3.code, "params")
}

///|
test "R4.1-A 内省 kind/callable/arity/params 与局部遮蔽" {
  let out = r41_run([
    "f[x: Real in [0,1]] := x^2",
    "k = kind[f]",
    "c = callable[f]",
    "c0 = callable[3]",
    "ar = arity[f]",
    "ps = params[f]",
    "pn = ps[1][\"name\"]",
    "pt = ps[1][\"type\"]",
    "pr = ps[1][\"range\"]",
    "ks = kind[Sin]",
    "as = arity[Sin]",
    "callable[Sin]",
    "cube[x] := x^3",
    "sq[x] := x^2",
    "use[sq] := sq[3]",
    "use[cube]",
  ])
  r41_ok(out, "A 内省")
  match r41_val(out, 1) {
    VString(s) => assert_eq(s, "func")
    _ => fail("kind[f] 应为字符串")
  }
  assert_eq(r41_bool(r41_val(out, 2)), true)
  assert_eq(r41_bool(r41_val(out, 3)), false)
  assert_eq(r41_int(r41_val(out, 4)), 1L)
  match r41_val(out, 6) {
    VString(s) => assert_eq(s, "x")
    _ => fail("params[1].name")
  }
  match r41_val(out, 7) {
    VString(s) => assert_eq(s, "Real")
    _ => fail("params[1].type")
  }
  match r41_val(out, 8) {
    VString(s) => assert_true(s.contains("[0"))
    _ => fail("params[1].range")
  }
  match r41_val(out, 9) {
    VString(s) => assert_eq(s, "func")
    _ => fail("kind[Sin]")
  }
  assert_eq(r41_int(r41_val(out, 10)), 1L)
  assert_eq(r41_bool(r41_val(out, 11)), true)
  // 局部同名参数 sq 遮蔽全局 sq;传入 cube 时执行 cube[3]=27
  assert_eq(r41_int(r41_val(out, 15)), 27L)
  let sh = r41_err([
    "sq[x] := x^2",
    "use[sq] := sq[3]",
    "use[4]",
  ], "局部遮蔽非函数")
  assert_eq(sh.code, "params")
}

///|
test "R4.1-B 动态依赖/$ 冻结/函数冻结/未绑定形参/调用者局部隔离" {
  let out = r41_run([
    "a = 3",
    "f[x] := a*x",
    "a = 5",
    "f[2]",
    "a = 3",
    "g[x] := $a*x",
    "a = 5",
    "g[2]",
    "a = 3",
    "b = 4",
    "h[x] := $(a+b)*x",
    "a = 10",
    "b = 20",
    "h[2]",
    "sq[x] := x^2",
    "k[x] := sq[x]",
    "fz[x] := $sq[x]",
    "sq[x] := x^3",
    "k[2]",
    "fz[2]",
    "a = 2",
    "m[x] := a*x",
    "cap[x] := $m[x]",
    "a = 3",
    "cap[2]",
    "outer[y] := m[y]",
    "caller[y] := outer[2]",
    "a = 7",
    "caller[999]",
  ])
  r41_ok(out, "B 捕获")
  assert_eq(r41_int(r41_val(out, 3)), 10L)
  assert_eq(r41_int(r41_val(out, 7)), 6L)
  assert_eq(r41_int(r41_val(out, 13)), 14L)
  // k 动态引用 sq -> 新定义 x^3 => 8;fz 冻结旧 sq => 4
  assert_eq(r41_int(r41_val(out, 18)), 8L)
  assert_eq(r41_int(r41_val(out, 19)), 4L)
  // cap 冻结旧 m 身份,但 m 内部 a 仍是动态 -> a=3 => 6
  assert_eq(r41_int(r41_val(out, 24)), 6L)
  // caller/outer 动态 a 读文档绑定 7,不受 caller 参数影响
  assert_eq(r41_int(r41_val(out, 28)), 14L)

  let e = r41_err(["f[x] := $(x^2)"], "捕获形参")
  assert_eq(e.code, "params")
  assert_true(e.message.contains("形参"))
}

///|
test "R4.1-C 类型/量纲/区间/谓词/联合定义域/in" {
  let out = r41_run([
    "f[x: Real] := x^2",
    "f[2.5]",
    "id[x] := x",
    "id[7]",
    "nof[n: Int] := n+1",
    "nof[2]",
    "num[x: Number] := x*2",
    "num[3]",
    "num[1.5]",
    "speed[v: Measure[m/s]] := v",
    "s1 = speed[36 km/h]",
    "s1",
    "energy[m: Measure[kg], v: Measure[m/s]] := 0.5*m*v^2",
  ])
  r41_ok(out, "C 类型/单位")
  assert_true((r41_real(r41_val(out, 1)) - 6.25).abs() < 1.0e-12)
  assert_eq(r41_int(r41_val(out, 3)), 7L)
  assert_eq(r41_int(r41_val(out, 5)), 3L)
  assert_eq(r41_int(r41_val(out, 7)), 6L)
  assert_true((r41_real(r41_val(out, 8)) - 3.0).abs() < 1.0e-12)
  match r41_val(out, 11) {
    VMeasure(m) => {
      let (c, _, u) = m_display(m)
      assert_true((c - 36.0).abs() < 1.0e-12)
      assert_eq(u, "km/h")
      assert_true((m.center_canonical - 10.0).abs() < 1.0e-12)
    }
    _ => fail("speed 返回值应为测量量")
  }
  let type_err = r41_err(["f[x: Real] := x^2", "f[3]"], "Int 不是 Real")
  assert_eq(type_err.code, "params")
  let dim_err = r41_err(["speed[v: Measure[m/s]] := v", "speed[20 m]"], "量纲不符")
  assert_eq(dim_err.code, "dimension")
  let plain_err = r41_err(["speed[v: Measure[m/s]] := v", "speed[3]"], "普通整数传入量纲")
  assert_eq(plain_err.code, "dimension")

  let ranges = r41_run([
    "f[x in [0,1]] := x^2",
    "f[0]",
    "f[1]",
    "g[x: Real in (0,1]] := ln[x]",
    "g[1.0]",
    "h[x: Real in [-1,1)] := x",
    "h[-1.0]",
    "hh[v: Measure[m/s] in [0,100]] := v^2",
    "hh[36 km/h]",
    "p[x in (0,+inf)] := sqrt[x]",
    "p[4]",
  ])
  r41_ok(ranges, "C 区间")
  assert_eq(r41_int(r41_val(ranges, 1)), 0L)
  assert_eq(r41_int(r41_val(ranges, 2)), 1L)
  assert_true((r41_real(r41_val(ranges, 4)) - 0.0).abs() < 1.0e-12)
  assert_eq(r41_int(r41_val(ranges, 6)), -1L)
  let hh = r41_meas(r41_val(ranges, 8))
  assert_true((hh.center_canonical - 100.0).abs() < 1.0e-9)
  assert_true((r41_real(r41_val(ranges, 10)) - 2.0).abs() < 1.0e-12)

  let rerr = r41_err(["f[x in [0,1]] := x^2", "f[2]"], "区间越界")
  assert_eq(rerr.code, "domain")
  let ropen = r41_err(["g[x in (0,1)] := x", "g[0]"], "开区间边界")
  assert_eq(ropen.code, "domain")
  let rev = r41_err(["f[x in [1,0]] := x"], "反向区间")
  assert_eq(rev.code, "domain")
  let emp = r41_err(["f[x in (1,1)] := x"], "空区间")
  assert_eq(emp.code, "domain")

  let acts = r41_run([
    "Positive[x] := x > 0",
    "f[x in Positive] := sqrt[x]",
    "f[4]",
    "Disk[x,y] := x^2+y^2 <= 1",
    "g[x: Real, y: Real; Disk[x,y]] := sqrt[1-x^2-y^2]",
    "g[0.0,1.0]",
    "h[x,y; x != 0 && y != 0] := 1/x + 1/y",
    "h[2,2]",
    "Bad[x] := x+1",
    "b[y in Bad] := y",
    "m1 = 2 in {1,2,3}",
    "m2 = 2 in [0,3]",
    "m3 = 2 in Positive",
    "d = {\"mass\": 1}",
    "m4 = \"mass\" in d",
    "m5 = 2 in [2,3]",
    "m6 = 1 in (1,3]",
    "f[-1]",
  ])
  // 最后一项是预期错误,因此改用分别运行
  let acts_ok = r41_run([
    "Positive[x] := x > 0",
    "f[x in Positive] := sqrt[x]",
    "f[4]",
    "Disk[x,y] := x^2+y^2 <= 1",
    "g[x: Real, y: Real; Disk[x,y]] := sqrt[1-x^2-y^2]",
    "g[0.0,1.0]",
    "h[x,y; x != 0 && y != 0] := 1/x + 1/y",
    "h[2,2]",
    "m1 = 2 in {1,2,3}",
    "m2 = 2 in [0,3]",
    "m3 = 2 in Positive",
    "d = {\"mass\": 1}",
    "m4 = \"mass\" in d",
    "m5 = 2 in [2,3]",
    "m6 = 1 in (1,3]",
  ])
  let _ = acts
  r41_ok(acts_ok, "C 谓词/in")
  assert_true((r41_real(r41_val(acts_ok, 2)) - 2.0).abs() < 1.0e-12)
  assert_true((r41_real(r41_val(acts_ok, 5)) - 0.0).abs() < 1.0e-12)
  assert_true((r41_real(r41_val(acts_ok, 7)) - 1.0).abs() < 1.0e-12)
  assert_eq(r41_bool(r41_val(acts_ok, 8)), true)
  assert_eq(r41_bool(r41_val(acts_ok, 9)), true)
  assert_eq(r41_bool(r41_val(acts_ok, 10)), true)
  assert_eq(r41_bool(r41_val(acts_ok, 12)), true)
  assert_eq(r41_bool(r41_val(acts_ok, 13)), true)
  assert_eq(r41_bool(r41_val(acts_ok, 14)), false)

  let pfalse = r41_err(["Positive[x] := x > 0", "f[x in Positive] := sqrt[x]", "f[-1]"], "谓词 false")
  assert_eq(pfalse.code, "domain")
  let ptype = r41_err(["Bad[x] := x+1", "b[y in Bad] := y", "b[1]"], "谓词非 Bool")
  assert_eq(ptype.code, "params")
  let jointf = r41_err(["h[x,y; x != 0] := 1/x", "h[0,1]"], "联合定义域 false")
  assert_eq(jointf.code, "domain")
}

///|
test "R4.1-D 不确定度边界警告与来源相关性" {
  let out = r41_run([
    "sq[x] := x*x",
    "x = 3 ± 0.1 m",
    "q = sq[x]",
    "d = sq[x] - x*x",
    "g[a,b] := a*b",
    "same = g[x,x]",
    "mk[] := 3 ± 0.1 m",
    "n1 = mk[]",
    "n2 = mk[]",
    "nd = n1 - n2",
    "mcap = 3 ± 0.1 m",
    "cap[] := $mcap",
    "c1 = cap[]",
    "c2 = cap[]",
    "cd = c1 - c2",
    "f[v: Measure[m/s] in [0,100] @ 2σ] := v^2",
    "w = 99.95 ± 0.05 m/s",
    "res = f[w]",
    "inside = f[50 ± 0.1 m/s]",
  ])
  r41_ok(out, "D 测量")
  let q = r41_meas(r41_val(out, 2))
  let (qc, qs, qu) = m_display(q)
  assert_true((qc - 9.0).abs() < 1.0e-12)
  assert_true((qs - 0.6).abs() < 1.0e-12)
  assert_eq(qu, "m^2")
  let d = r41_meas(r41_val(out, 3))
  assert_true(d.sigma_canonical == 0.0)
  let same = r41_meas(r41_val(out, 5))
  assert_true((same.sigma_canonical - 0.6).abs() < 1.0e-12)
  let nd = r41_meas(r41_val(out, 9))
  assert_true((nd.sigma_canonical - 0.14142135623730951).abs() < 1.0e-12)
  let cd = r41_meas(r41_val(out, 14))
  assert_true(cd.sigma_canonical == 0.0)
  let capv = r41_meas(r41_val(out, 12))
  assert_true((capv.sigma_canonical - 0.1).abs() < 1.0e-12)
  assert_eq(out.warnings.length(), 1)
  assert_true(out.warnings[0].message.contains("f"))
  assert_true(out.warnings[0].message.contains("v"))
  assert_true(out.warnings[0].message.contains("99.95"))
  assert_true(out.warnings[0].message.contains("0.05"))
  assert_true(out.warnings[0].message.contains("2"))
  let res = r41_meas(r41_val(out, 17))
  assert_true(res.sigma_canonical > 0.0)

  let err = r41_err([
    "f[v: Measure[m/s] in [0,100]] := v^2",
    "f[101 m/s]",
  ], "中心值越界")
  assert_eq(err.code, "domain")
  let lerr = r41_err([
    "f[v: Measure[m/s] in [0,100]] := v^2",
    "f[-1 m/s]",
  ], "中心值下界")
  assert_eq(lerr.code, "domain")
}

///|
test "R4.1-B 冻结区间端点与冻结测量对象" {
  let out = r41_run([
    "R = 10",
    "f[x in [0,R]] := x",
    "g[x in [0,$R]] := x",
    "R = 20",
    "f[15]",
    "m = 3 ± 0.1 m",
    "h[x] := $m",
    "u = h[0]",
    "s = sources[u]",
  ])
  r41_ok(out, "B 冻结区间")
  assert_eq(r41_int(r41_val(out, 4)), 15L)
  match r41_val(out, 8) {
    VArray(a) => assert_eq(a.data.length(), 1)
    _ => fail("sources[u] 应为来源列表")
  }
  let e = r41_err([
    "R = 10",
    "g[x in [0,$R]] := x",
    "R = 20",
    "g[15]",
  ], "冻结区间拒绝")
  assert_eq(e.code, "domain")
}
///|
test "R4.1-A 函数作为返回值/类型 Func/高阶与容器补充" {
  let out = r41_run([
    "cube[x] := x^3",
    "idf[f] := f",
    "idf[cube][2]",
    "apply[f: Func, x] := f[x]",
    "apply[cube,3]",
    "constant[] := 7",
    "constant[] + 1",
    "f[x] := x^2",
    "s = f",
    "s[5]",
    "lst = {1,2}",
    "sum[a: List] := a[1] + a[2]",
    "sum[lst]",
    "d = {\"k\": 4}",
    "pick[d: Dict] := d[\"k\"]",
    "pick[d]",
    "neg[x: Bool] := !x",
    "neg[true]",
    "hi[x: String] := x",
    "hi[\"ok\"]",
    "num[x: Number] := x*2",
    "num[3]",
    "num[1.5]",
    "num[2 m]",
  ])
  r41_ok(out, "A 补充")
  assert_eq(r41_int(r41_val(out, 2)), 8L)
  assert_eq(r41_int(r41_val(out, 4)), 27L)
  assert_eq(r41_int(r41_val(out, 6)), 8L)
  assert_eq(r41_int(r41_val(out, 9)), 25L)
  assert_eq(r41_int(r41_val(out, 12)), 3L)
  assert_eq(r41_int(r41_val(out, 15)), 4L)
  assert_eq(r41_bool(r41_val(out, 17)), false)
  match r41_val(out, 19) {
    VString(s) => assert_eq(s, "ok")
    _ => fail("String 参数返回字符串")
  }
  assert_eq(r41_int(r41_val(out, 21)), 6L)
  assert_true((r41_real(r41_val(out, 22)) - 3.0).abs() < 1.0e-12)
  let m = r41_meas(r41_val(out, 23))
  assert_true((m.center_canonical - 4.0).abs() < 1.0e-12)
  assert_eq(unit_display(m.unit), "m")
  // 字符串/类型错误
  let err = r41_err(["f[x: String] := x", "f[3]"], "String 类型")
  assert_eq(err.code, "params")
  let ferr = r41_err(["f[x: Func] := x[1]", "f[3]"], "Func 类型")
  assert_eq(ferr.code, "params")
  let nerr = r41_err(["f[x: Bool] := x", "f[1]"], "Bool 类型")
  assert_eq(nerr.code, "params")
  let nerr2 = r41_err(["f[x: Int] := x", "f[2.0]"], "Int 严格")
  assert_eq(nerr2.code, "params")
}

///|
test "R4.1-B 前向引用/立即求值优先级/局部变量与成员赋值/纯性/递归" {
  let out = r41_run([
    "f[x] := h[x]",
    "h[x] := x + 1",
    "f[2]",
    "fwd[x] := later*x",
    "later = 4",
    "fwd[3]",
    "sq[x] := x^2",
    "c = 3",
    "g[x] := $sq[x]",
    "imm[x] := $(sq[c])*x",
    "sq[x] := x^3",
    "g[2]",
    "imm[2]",
    "ok1 = 2 in {1,2,3}",
    "Positive[x] := x > 0",
    "y = 2",
    "ok2 = y in Positive",
  ])
  r41_ok(out, "B 补充")
  assert_eq(r41_int(r41_val(out, 2)), 3L)
  assert_eq(r41_int(r41_val(out, 5)), 12L)
  assert_eq(r41_int(r41_val(out, 11)), 4L)
  assert_eq(r41_int(r41_val(out, 12)), 18L)
  assert_eq(r41_bool(r41_val(out, 13)), true)
  assert_eq(r41_bool(r41_val(out, 16)), true)
}///|
test "R4.1-E 纯性/递归/回写公式兼容/序列化隐藏句柄" {
  let e1 = r41_err(["a = {1,2}", "f[] := a.clear"], "pure clear")
  assert_eq(e1.code, "params")
  let e2 = r41_err(["f[x] := label[\"k\", x]"], "pure label")
  assert_eq(e2.code, "params")
  let e3 = r41_err(["f[x] := fitnl[x]"], "pure fitnl")
  assert_eq(e3.code, "params")
  let e4 = r41_err(["f[x] := f[x]", "f[1]"], "直接递归")
  assert_eq(e4.code, "limit")
  let e5 = r41_err(["f[x] := g[x]", "g[x] := f[x]", "f[1]"], "间接递归")
  assert_eq(e5.code, "limit")
  let e6 = r41_err(["f[x] := g[x]", "g = f", "f[1]"], "别名递归")
  assert_eq(e6.code, "limit")
  let e7 = r41_err(["apply[f,x] := f[x]", "apply[3,1]"], "非可调用动态依赖")
  assert_eq(e7.code, "params")
  let e8 = r41_err([
    "w[x] := x = x+1",
    "g[y] := w[y]",
    "g[1]",
  ], "纯函数调用回写公式")
  assert_eq(e8.code, "params")

  let out = r41_run([
    "f[x] := x^2",
    "a = f",
    "f[3]",
  ])
  r41_ok(out, "序列化")
  assert_eq(value_kind(r41_val(out, 1)), "formula")
  let j = value_to_json(r41_val(out, 1)).stringify()
  assert_true(j.contains("f[x]"))
  assert_true(!j.contains("slot"))
  assert_true(!j.contains("generation"))
  assert_true(!j.contains("$r41"))
  let dbg = value_debug(r41_val(out, 1))
  assert_true(!dbg.contains("$r41"))
  assert_true(dbg.contains("f[x]"))
  // 连续同函数调用共享调用栈清理:重复成功调用
  let multi = r41_run(["sq[x] := x*x", "sq[2] + sq[3] + sq[4]"])
  r41_ok(multi, "连续调用")
  assert_eq(r41_int(r41_val(multi, 1)), 29L)
}

///|
test "R4.1-C 补充:动态区间/显式单位端点/谓词错误传播/in 边界" {
  let out = r41_run([
    "R = 100",
    "f[v: Measure[m/s] in [0,R]] := v",
    "f[50 m/s]",
    "g[v: Measure in [0 m, 100 m]] := v",
    "g[50 m]",
    "h[v: Measure] := v",
    "h[3 s]",
    "Positive[x] := x > 0",
    "pf[x in Positive] := 1/0",
    "m1 = 3 in [0,3)",
    "m2 = 2 in (0,3]",
    "m3 = 3 in [0,3]",
  ])
  r41_ok(out, "C 补充")
  let rv = r41_meas(r41_val(out, 2))
  assert_true((rv.center_canonical - 50.0).abs() < 1.0e-12)
  let gv = r41_meas(r41_val(out, 4))
  assert_true((gv.center_canonical - 50.0).abs() < 1.0e-12)
  let hv = r41_meas(r41_val(out, 6))
  assert_eq(unit_display(hv.unit), "s")
  assert_eq(r41_bool(r41_val(out, 9)), false)
  assert_eq(r41_bool(r41_val(out, 10)), true)
  assert_eq(r41_bool(r41_val(out, 11)), true)

  let bad_pred = r41_err(["Bad[x] := x+1", "b[y in Bad] := y", "b[1]"], "in 谓词非 Bool")
  assert_eq(bad_pred.code, "params")
  let err_prop = r41_err([
    "P[x] := 1/x > 0",
    "f[x in P] := x",
    "f[0]",
  ], "谓词内部错误保留")
  assert_eq(err_prop.code, "domain")
  let blocked = r41_err([
    "Positive[x] := x > 0",
    "f[x in Positive] := 1/0",
    "f[-1]",
  ], "谓词 false 阻止函数体")
  assert_eq(blocked.code, "domain")
  assert_true(blocked.message.contains("谓词") || blocked.message.contains("不满足"))
  let dyn_rev = r41_err([
    "R = 0",
    "f[x in [0,R]] := x",
    "f[1]",
  ], "动态区间反向")
  assert_eq(dyn_rev.code, "domain")
  let gdim = r41_err([
    "g[v: Measure in [0 m, 100 m]] := v",
    "g[50 s]",
  ], "端点量纲与输入不符")
  assert_eq(gdim.code, "dimension")
  let gplain = r41_err([
    "g[v: Measure in [0 m, 100 m]] := v",
    "g[5]",
  ], "Measure 类型拒绝普通数")
  assert_eq(gplain.code, "params")
}

///|
test "R4.1-D 补充:默认 sigma/边界触及/警告聚合" {
  let out = r41_run([
    "f[v: Measure[m/s] in [0,100]] := v",
    "a = f[99.8 ± 0.3 m/s]",
    "b = f[0.2 ± 0.3 m/s]",
    "c = f[50 ± 0.1 m/s]",
    "r = each[f[99.96 ± 0.05 m/s], i, 3]",
    "d = f[100 ± 0 m/s]",
  ])
  r41_ok(out, "D 补充")
  // a/b/r(3)/d 共 6 次警告,同函数/参数/位置/原因聚合成 1 条
  assert_eq(out.warnings.length(), 1)
  assert_true(out.warnings[0].message.contains("6"))
  assert_true(out.warnings[0].message.contains("f"))
  assert_true(out.warnings[0].message.contains("v"))
}

///|
test "R4.1-D 冻结测量完整对象与单位换算相关性" {
  let out = r41_run([
    "x = 36 ± 1 km/h",
    "speed[v: Measure[m/s]] := v",
    "y = speed[x]",
    "a = y - x",
    "b = y + x",
    "cap[] := $x",
    "z = cap[]",
    "c = z - x",
  ])
  r41_ok(out, "D 冻结来源")
  let y = r41_meas(r41_val(out, 2))
  assert_eq(unit_display(y.unit), "km/h")
  let a = r41_meas(r41_val(out, 3))
  assert_true(a.sigma_canonical == 0.0)
  let b = r41_meas(r41_val(out, 4))
  assert_true(b.sigma_canonical > 0.5 && b.sigma_canonical < 0.6)
  let c = r41_meas(r41_val(out, 7))
  assert_true(c.sigma_canonical == 0.0)
  // 冻结保留完整来源集合与状态
  match r41_val(out, 5) {
    VCallable(_) => ()
    _ => fail("cap 应为函数对象")
  }
  match r41_val(out, 6) {
    VMeasure(m) => {
      assert_eq(m.unc_state is UncTracked, true)
      assert_eq(measure_sources(m).length(), 1)
    }
    _ => fail("cap[] 应返回测量量")
  }
}///|
test "R4.1-D Unknown/Excluded/Invalid 不当作零不确定度" {
  let st = r21_empty_state()
  let fs = r41_new_func_store()
  let ctx : Ctx = {
    env: Map([]),
    formulas: Map([]),
    cell: "t",
    serial: 0,
    indexes: [],
    depth: 0,
    path: [],
    r21: st,
    doc_id: "doc",
    propagation: r40_propagation_default(),
    callables: fs,
    call_ids: [],
    pure_depth: 0,
    loop_iters: 0,
    for_depth: 0,
    loop_vars: [],
  }
  let span : Span = { line: 1, col_start: 1, col_end: 6 }
  let rp : R41RangePlan = {
    lo: R41BS(0.0, ""),
    hi: R41BS(1.0, ""),
    lo_open: false,
    hi_open: false,
    sigma_k: 1.0,
    span,
    raw: "[0,1]",
  }
  let p : R41ParamPlan = {
    name: "v",
    type_desc: TDAny,
    unit_atoms: [],
    has_unit: false,
    unit_dim_key: "",
    unit_factor: 1.0,
    unit_text: "",
    range: Some(rp),
    pred: None,
    sigma_k: 1.0,
    sigma_given: false,
    span,
    raw: "v in [0,1]",
    fast: false,
  }
  let dummy : Expr = ELitInt(0L, "0", span)
  let id : CallableId = {
    generation: ctx.callables.generation,
    slot: 0,
    name: "f",
    params: ["v"],
  }
  let legacy : FormulaDef = {
    name: "f",
    params: ["v"],
    outputs: [],
    body: SExpr(dummy),
  }
  let def : R41FuncDef = {
    id,
    name: "f",
    def_cell: "t",
    params: [p],
    body: dummy,
    joint: None,
    captures: [],
    dynamic_names: [],
    def_span: span,
    legacy,
  }
  let states : Array[UncState] = [UncUnknown, UncExcluded, UncInvalid]
  for s in states {
    let m = match measure_make_state(0.5, 0.1, [], "src", s, "原因") {
      Ok(m) => m
      Err(e) => {
        fail(e)
        abort("unreachable")
      }
    }
    match r41_check_range_param(ctx, def, p, VMeasure(m), Map([]), span) {
      Err(d) => fail("中心值合法时不应报错:" + d.message)
      Ok(_) => ()
    }
  }
  assert_eq(st.r41_warnings.length(), 3)
  let labels = ["unknown", "excluded", "invalid"]
  for i, lab in labels {
    assert_true(st.r41_warnings[i].diag.message.contains(lab))
    assert_true(st.r41_warnings[i].diag.message.contains("未按零不确定度处理"))
  }
}///|
test "R4.1-E 旧回写公式兼容入口保留" {
  let out = r41_run([
    "w[x_, y_] := y = x+1",
    "q = 0",
    "w[3, q]",
    "q",
  ])
  r41_ok(out, "旧回写兼容")
  assert_eq(r41_int(r41_val(out, 2)), 4L)
  assert_eq(r41_int(r41_val(out, 3)), 4L)
}