// B 的数值与测量测试:单位、一阶传播、求解器、JSON 序列化。
// 所有断言均为数值检查(不依赖展示修约)。

///|
fn tn_atom(name : String, power : Int32) -> UnitAtom {
  { name, power, }
}

///|
fn tn_close(actual : Double, expected : Double, tol : Double) -> Unit raise {
  assert_true(
    actual.is_finite(),
    msg="实际值非有限:" + actual.to_string(),
  )
  assert_true(
    (actual - expected).abs() <= tol,
    msg="期望 " +
      expected.to_string() +
      ",实际 " +
      actual.to_string() +
      ",容差 " +
      tol.to_string(),
  )
}

///|
fn tn_close_rel(actual : Double, expected : Double, rel : Double) -> Unit raise {
  let s = if expected.abs() > 1.0 { expected.abs() } else { 1.0 }
  tn_close(actual, expected, rel * s)
}

///|
fn tn_has_str(arr : Array[String], s : String) -> Bool {
  for i in 0..<arr.length() {
    if arr[i] == s {
      return true
    }
  }
  false
}

///|
test "数值: 单位表与倍率" {
  assert_true(is_known_unit("m"))
  assert_true(is_known_unit("cm"))
  assert_true(is_known_unit("mm"))
  assert_true(is_known_unit("kg"))
  assert_true(is_known_unit("g"))
  assert_true(is_known_unit("s"))
  assert_true(is_known_unit("ms"))
  // 单位按大小写精确匹配
  assert_true(!is_known_unit("M"))
  assert_true(!is_known_unit("CM"))
  assert_true(!is_known_unit("Kg"))
  assert_true(!is_known_unit("km"))
  assert_true(!is_known_unit(""))
  // 倍率:显示值 × factor = 规范值
  let cases : Array[(Array[UnitAtom], Double)] = [
    ([tn_atom("m", 1)], 1.0),
    ([tn_atom("cm", 1)], 0.01),
    ([tn_atom("mm", 1)], 0.001),
    ([tn_atom("kg", 1)], 1.0),
    ([tn_atom("g", 1)], 0.001),
    ([tn_atom("s", 1)], 1.0),
    ([tn_atom("ms", 1)], 0.001),
    ([tn_atom("g", 1), tn_atom("cm", -3)], 1000.0),
    ([tn_atom("kg", 1), tn_atom("m", -3)], 1.0),
    ([tn_atom("cm", 2)], 0.0001),
    ([tn_atom("ms", -1)], 1000.0),
  ]
  for (atoms, want) in cases {
    guard unit_factor(atoms) is Ok(got)
    tn_close(got, want, 1.0e-12 * (if want > 1.0 { want } else { 1.0 }))
  }
  // 未知单位给出中文错误消息
  match unit_factor([tn_atom("km", 1)]) {
    Err(e) => {
      assert_true(e.contains("未知的单位"), msg=e)
      assert_true(e.contains("km"), msg=e)
    }
    Ok(_) => assert_true(false, msg="未知单位应报错")
  }
  // 最近候选:≤3 个,明显拼写错误要命中正确单位
  let c = nearest_units("cmm")
  assert_true(c.length() <= 3 && c.length() > 0)
  assert_true(
    tn_has_str(c, "cm") || tn_has_str(c, "mm"),
    msg="候选应包含 cm 或 mm",
  )
  assert_true(nearest_units("m")[0] == "m")
  assert_true(nearest_units("cm")[0] == "cm")
  assert_true(nearest_units("zzz").length() <= 3)
}

///|
test "数值: 量纲指纹与显示单位" {
  // 基本量纲
  guard unit_dim_key([]) is Ok(k0)
  assert_true(k0 == "")
  guard unit_dim_key([tn_atom("m", 1)]) is Ok(k1)
  assert_true(k1 == "m^1")
  guard unit_dim_key([tn_atom("m", 1), tn_atom("s", -2)]) is Ok(k2)
  assert_true(k2 == "m^1 s^-2")
  // 同名原子合并
  guard unit_dim_key([tn_atom("m", 1), tn_atom("m", 2)]) is Ok(k3)
  assert_true(k3 == "m^3")
  // g/cm^3 是 kg^1 m^-3
  guard unit_dim_key([tn_atom("g", 1), tn_atom("cm", -3)]) is Ok(k4)
  assert_true(k4 == "m^-3 kg^1")
  // 不同名但同量纲的原子(cm 与 m)合并到同一基名
  guard unit_dim_key([tn_atom("m", 1), tn_atom("cm", -1)]) is Ok(k5)
  assert_true(k5 == "")
  guard unit_dim_key([tn_atom("kg", 1)]) is Ok(k6)
  assert_true(k6 == "kg^1")
  guard unit_dim_key([tn_atom("m", -2), tn_atom("kg", -1), tn_atom("s", 2)])
    is Ok(k7)
  assert_true(k7 == "m^-2 kg^-1 s^2")
  // 未知单位
  match unit_dim_key([tn_atom("km", 1)]) {
    Err(e) => assert_true(e.contains("未知的单位"), msg=e)
    Ok(_) => assert_true(false, msg="未知单位应报错")
  }
  // 显示:幂 1 省略,负幂进分母,同名合并,零幂去掉
  assert_true(unit_display([tn_atom("g", 1), tn_atom("cm", -3)]) == "g/cm^3")
  assert_true(unit_display([tn_atom("m", 1), tn_atom("s", -2)]) == "m/s^2")
  assert_true(unit_display([tn_atom("s", -1)]) == "1/s")
  assert_true(unit_display([tn_atom("m", 1)]) == "m")
  assert_true(unit_display([tn_atom("m", 1), tn_atom("m", 2)]) == "m^3")
  assert_true(unit_display([tn_atom("m", 1), tn_atom("m", -1)]) == "")
  assert_true(unit_display([]) == "")
  assert_true(unit_display([tn_atom("m", 0)]) == "")
  assert_true(
    unit_display([tn_atom("kg", 1), tn_atom("m", -1), tn_atom("s", -2)]) ==
    "kg/m/s^2",
  )
}

///|
test "数值: 测量构造、规范单位与显示" {
  // 2 ± 0.1 cm:规范单位下是 0.02 ± 0.001 m
  guard measure_make(2.0, 0.1, [tn_atom("cm", 1)], "s1") is Ok(m)
  tn_close(m.center_canonical, 0.02, 1.0e-15)
  tn_close(m.sigma_canonical, 0.001, 1.0e-15)
  let (c, s, u) = m_display(m)
  tn_close(c, 2.0, 1.0e-15)
  tn_close(s, 0.1, 1.0e-15)
  assert_true(u == "cm")
  // 源的贡献在显示单位下:0.1 cm
  let srcs = measure_sources(m)
  assert_true(srcs.length() == 1)
  assert_true(srcs[0].0 == "s1")
  tn_close(srcs[0].1, 0.1, 1.0e-15)
  // 零不确定度不消除量纲
  guard measure_make_plain(2.0, [tn_atom("cm", 1)], "s2") is Ok(p)
  let (pc, ps, pu) = m_display(p)
  tn_close(pc, 2.0, 0.0)
  tn_close(ps, 0.0, 0.0)
  assert_true(pu == "cm")
  assert_true(measure_sources(p).length() == 0)
  // g/cm^3: 1 ± 0.1 g/cm^3 = 1000 ± 100 kg/m^3 规范值
  guard measure_make(1.0, 0.1, [tn_atom("g", 1), tn_atom("cm", -3)], "rho")
    is Ok(d)
  tn_close(d.center_canonical, 1000.0, 1.0e-9)
  tn_close(d.sigma_canonical, 100.0, 1.0e-9)
  let (dc, ds, du) = m_display(d)
  tn_close(dc, 1.0, 1.0e-12)
  tn_close(ds, 0.1, 1.0e-12)
  assert_true(du == "g/cm^3")
  tn_close(measure_sources(d)[0].1, 0.1, 1.0e-12)
  // 非有限与负误差被拒绝
  match measure_make(0.0 / 0.0, 0.1, [], "bad") {
    Err(_) => ()
    Ok(_) => assert_true(false, msg="NaN 中心应报错")
  }
  match measure_make(1.0, -0.1, [], "bad") {
    Err(e) => assert_true(e.contains("不能为负"), msg=e)
    Ok(_) => assert_true(false, msg="负不确定度应报错")
  }
  match measure_make(1.0, 0.1, [tn_atom("km", 1)], "bad") {
    Err(e) => assert_true(e.contains("未知的单位"), msg=e)
    Ok(_) => assert_true(false, msg="未知单位应报错")
  }
}

///|
test "数值: 验收 06 同源加减(同源代数合并)" {
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "row-a") is Ok(a)
  let b = a
  guard m_sub(a, b) is Ok(diff)
  let (dc, ds, du) = m_display(diff)
  tn_close(dc, 0.0, 1.0e-15)
  tn_close(ds, 0.0, 1.0e-15)
  assert_true(du == "m")
  assert_true(measure_sources(diff).length() == 0)
  guard m_add(a, b) is Ok(sum)
  let (sc, ss, su) = m_display(sum)
  tn_close(sc, 4.0, 1.0e-15)
  tn_close(ss, 0.2, 1.0e-15)
  assert_true(su == "m")
  let ssr = measure_sources(sum)
  assert_true(ssr.length() == 1)
  assert_true(ssr[0].0 == "row-a")
  tn_close(ssr[0].1, 0.2, 1.0e-15)
}

///|
test "数值: 验收 07 独立源加减(平方和开根)" {
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "L-a") is Ok(a)
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "L-b") is Ok(b)
  guard m_sub(a, b) is Ok(diff)
  let (dc, ds, du) = m_display(diff)
  tn_close(dc, 0.0, 1.0e-15)
  tn_close(ds, 0.14142135623730951, 1.0e-14)
  assert_true(du == "m")
  // sqrt(0.01 + 0.01) = sqrt(0.02)
  tn_close(ds * ds, 0.02, 1.0e-14)
  let sr = measure_sources(diff)
  assert_true(sr.length() == 2)
  tn_close(sr[0].1, 0.1, 1.0e-15)
  tn_close(sr[1].1, -0.1, 1.0e-15)
  guard m_add(a, b) is Ok(sum)
  let (mc, ms, _) = m_display(sum)
  tn_close(mc, 4.0, 1.0e-15)
  tn_close(ms, 0.14142135623730951, 1.0e-14)
}

///|
test "数值: 验收 08 异单位相加减与量纲错误" {
  guard measure_make(1.0, 0.0, [tn_atom("m", 1)], "a") is Ok(one_m)
  guard measure_make(2.0, 0.0, [tn_atom("cm", 1)], "b") is Ok(two_cm)
  guard m_add(one_m, two_cm) is Ok(r)
  let (c, _, u) = m_display(r)
  tn_close(c, 1.02, 1.0e-15)
  assert_true(u == "m")
  // 结果单位取左侧单位
  guard m_add(two_cm, one_m) is Ok(r2)
  let (c2, _, u2) = m_display(r2)
  tn_close(c2, 102.0, 1.0e-12)
  assert_true(u2 == "cm")
  // 1 m + 2 s → 量纲错误
  guard measure_make(2.0, 0.0, [tn_atom("s", 1)], "c") is Ok(two_s)
  match m_add(one_m, two_s) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="异量纲相加应报错")
  }
  match m_sub(one_m, two_s) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="异量纲相减应报错")
  }
}

///|
test "数值: 乘除链式法则传播" {
  // 2 ± 0.1 m 乘 3 ± 0.2 s → 6 ± 0.5 m*s
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "a") is Ok(a)
  guard measure_make(3.0, 0.2, [tn_atom("s", 1)], "b") is Ok(b)
  let prod = m_mul(a, b)
  let (pc, ps, pu) = m_display(prod)
  tn_close(pc, 6.0, 1.0e-15)
  tn_close(ps, 0.5, 1.0e-15)
  assert_true(pu == "m*s")
  let psrc = measure_sources(prod)
  assert_true(psrc.length() == 2)
  tn_close(psrc[0].1, 0.3, 1.0e-15)
  tn_close(psrc[1].1, 0.4, 1.0e-15)
  // 6 ± 0.3 m 除以 2 ± 0.1 s → 3 ± 0.212132... m/s
  guard measure_make(6.0, 0.3, [tn_atom("m", 1)], "c") is Ok(c)
  guard measure_make(2.0, 0.1, [tn_atom("s", 1)], "d") is Ok(d)
  guard m_div(c, d) is Ok(q)
  let (qc, qs, qu) = m_display(q)
  tn_close(qc, 3.0, 1.0e-15)
  tn_close(qs, 0.21213203435596427, 1.0e-13)
  assert_true(qu == "m/s")
  // 除零
  guard measure_make_plain(0.0, [tn_atom("s", 1)], "z") is Ok(zero_s)
  match m_div(c, zero_s) {
    Err(e) => assert_true(e == "除零", msg=e)
    Ok(_) => assert_true(false, msg="除零应报错")
  }
  // 单位约去与无量纲折算倍率:1 m / 2 cm = 50
  guard measure_make_plain(1.0, [tn_atom("m", 1)], "e") is Ok(one_m)
  guard measure_make_plain(2.0, [tn_atom("cm", 1)], "f") is Ok(two_cm)
  guard m_div(one_m, two_cm) is Ok(ratio)
  let (rc, rs, ru) = m_display(ratio)
  tn_close(rc, 50.0, 1.0e-12)
  tn_close(rs, 0.0, 0.0)
  assert_true(ru == "")
  // 同源相乘仍按链式法则相加: a*a 的贡献 = 2·a0·c
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "self") is Ok(self)
  let sq = m_mul(self, self)
  let (sqc, sqs, squ) = m_display(sq)
  tn_close(sqc, 4.0, 1.0e-15)
  tn_close(sqs, 0.4, 1.0e-15)
  assert_true(squ == "m^2")
  // 单位抵消:m * 1/m → 无量纲
  guard measure_make(3.0, 0.2, [tn_atom("m", -1)], "inv") is Ok(inv)
  let canceled = m_mul(a, inv)
  let (cc, cs, cu) = m_display(canceled)
  tn_close(cc, 6.0, 1.0e-15)
  tn_close(cs, 0.5, 1.0e-15)
  assert_true(cu == "")
  // 取负
  let neg = m_neg(a)
  let (nc, ns, nu) = m_display(neg)
  tn_close(nc, -2.0, 0.0)
  tn_close(ns, 0.1, 0.0)
  assert_true(nu == "m")
  tn_close(measure_sources(neg)[0].1, -0.1, 0.0)
}

///|
test "数值: 整数幂与 0 次幂" {
  guard measure_make(2.0, 0.1, [tn_atom("m", 1)], "a") is Ok(a)
  // 平方:4 ± 0.4 m^2
  guard m_pow_int(a, 2) is Ok(sq)
  let (sc, ss, su) = m_display(sq)
  tn_close(sc, 4.0, 1.0e-15)
  tn_close(ss, 0.4, 1.0e-15)
  assert_true(su == "m^2")
  // 立方:8 ± 1.2 m^3
  guard m_pow_int(a, 3) is Ok(cu)
  let (cc, cs, cu_s) = m_display(cu)
  tn_close(cc, 8.0, 1.0e-15)
  tn_close(cs, 1.2, 1.0e-15)
  assert_true(cu_s == "m^3")
  // 负幂:0.5 ± 0.025 1/m
  guard m_pow_int(a, -1) is Ok(inv)
  let (ic, inv_s, iu) = m_display(inv)
  tn_close(ic, 0.5, 1.0e-15)
  tn_close(inv_s, 0.025, 1.0e-15)
  assert_true(iu == "1/m")
  // 0 次幂:无量纲 1,零误差,清空源
  guard m_pow_int(a, 0) is Ok(one)
  let (oc, os, ou) = m_display(one)
  tn_close(oc, 1.0, 0.0)
  tn_close(os, 0.0, 0.0)
  assert_true(ou == "")
  assert_true(measure_sources(one).length() == 0)
  // 0 的负幂 → 除零
  guard measure_make_plain(0.0, [tn_atom("m", 1)], "z") is Ok(z)
  match m_pow_int(z, -2) {
    Err(e) => assert_true(e == "除零", msg=e)
    Ok(_) => assert_true(false, msg="0 的负幂应报错")
  }
  // 0 的正幂保持 0
  guard m_pow_int(z, 2) is Ok(z2)
  let (zc, zs, zu) = m_display(z2)
  tn_close(zc, 0.0, 0.0)
  tn_close(zs, 0.0, 0.0)
  assert_true(zu == "m^2")
  // 普通量(零误差)取幂仍保留量纲
  guard measure_make_plain(2.0, [tn_atom("m", 1)], "p") is Ok(plain2)
  guard m_pow_int(plain2, 2) is Ok(plain_sq)
  let (_, _, psu) = m_display(plain_sq)
  assert_true(psu == "m^2")
}

///|
test "数值: 平方根" {
  // sqrt(4 ± 0.4 cm^2) = 2 ± 0.1 cm
  guard measure_make(4.0, 0.4, [tn_atom("cm", 2)], "q") is Ok(q)
  guard m_sqrt(q) is Ok(r)
  let (c, s, u) = m_display(r)
  tn_close(c, 2.0, 1.0e-15)
  tn_close(s, 0.1, 1.0e-15)
  assert_true(u == "cm")
  // 零误差也保持单位:sqrt(9 m^2) = 3 m
  guard measure_make_plain(9.0, [tn_atom("m", 2)], "p") is Ok(p)
  guard m_sqrt(p) is Ok(rp)
  let (pc, ps, pu) = m_display(rp)
  tn_close(pc, 3.0, 0.0)
  tn_close(ps, 0.0, 0.0)
  assert_true(pu == "m")
  // 奇数指数 → 量纲错误
  guard measure_make_plain(2.0, [tn_atom("m", 1)], "odd") is Ok(odd)
  match m_sqrt(odd) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="奇次量纲开方应报错")
  }
  // 负数 → 定义域错误
  guard measure_make_plain(-1.0, [tn_atom("m", 2)], "neg") is Ok(neg)
  match m_sqrt(neg) {
    Err(e) => assert_true(e.contains("定义域"), msg=e)
    Ok(_) => assert_true(false, msg="负数开方应报错")
  }
  // 0 ± 0.1 m^2:在 0 处不可导,需要传播 → 报错
  guard measure_make(0.0, 0.1, [tn_atom("m", 2)], "zero_sig") is Ok(zs)
  match m_sqrt(zs) {
    Err(e) => assert_true(e.contains("定义域"), msg=e)
    Ok(_) => assert_true(false, msg="0 处有误差传播应报错")
  }
  // 0 ± 0 m^2 → 0 m
  guard measure_make_plain(0.0, [tn_atom("m", 2)], "zero") is Ok(z)
  guard m_sqrt(z) is Ok(rz)
  let (zc, zs2, zu) = m_display(rz)
  tn_close(zc, 0.0, 0.0)
  tn_close(zs2, 0.0, 0.0)
  assert_true(zu == "m")
  // 量纲为平方但显示原子幂不全是偶(m*cm):退到规范量纲的一半(m)
  guard measure_make_plain(1.0, [tn_atom("m", 1), tn_atom("cm", 1)], "mix")
    is Ok(mix)
  guard m_sqrt(mix) is Ok(rmix)
  let (mxc, _, mxu) = m_display(rmix)
  // sqrt(1 m·cm) = sqrt(0.01 m^2) = 0.1 m
  tn_close(mxc, 0.1, 1.0e-15)
  assert_true(mxu == "m")
}

///|
test "数值: sin / cos(仅无量纲弧度)" {
  guard measure_make(0.0, 0.1, [], "a") is Ok(a)
  guard m_sin(a) is Ok(sin0)
  let (s0c, s0s, s0u) = m_display(sin0)
  tn_close(s0c, 0.0, 0.0)
  tn_close(s0s, 0.1, 1.0e-15)
  assert_true(s0u == "")
  guard m_cos(a) is Ok(cos0)
  let (c0c, c0s, c0u) = m_display(cos0)
  tn_close(c0c, 1.0, 0.0)
  tn_close(c0s, 0.0, 0.0)
  assert_true(c0u == "")
  // 导数符号:sin'(0.3)=cos(0.3),cos'(0.3)=−sin(0.3)
  guard measure_make(0.3, 0.01, [], "b") is Ok(b)
  guard m_sin(b) is Ok(sb)
  let (_, sbs, _) = m_display(sb)
  tn_close_rel(sbs, 0.01 * @math.cos(0.3).abs(), 1.0e-12)
  guard m_cos(b) is Ok(cb)
  let (_, cbs, _) = m_display(cb)
  tn_close_rel(cbs, 0.01 * @math.sin(0.3).abs(), 1.0e-12)
  // π/2 附近:sin ≈ 1
  guard measure_make(pi_value() / 2.0, 0.01, [], "c") is Ok(c)
  guard m_sin(c) is Ok(sc)
  let (scc, _, _) = m_display(sc)
  tn_close_rel(scc, 1.0, 1.0e-15)
  // 有量纲 → 报错
  guard measure_make(1.0, 0.1, [tn_atom("m", 1)], "d") is Ok(d)
  match m_sin(d) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="sin 有量纲应报错")
  }
  match m_cos(d) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="cos 有量纲应报错")
  }
}

///|
test "数值: 单位换算 g/cm^3 ↔ kg/m^3" {
  guard measure_make(1.0, 0.1, [tn_atom("g", 1), tn_atom("cm", -3)], "rho")
    is Ok(rho)
  let target = [tn_atom("kg", 1), tn_atom("m", -3)]
  guard m_convert(rho, target) is Ok(converted)
  let (c, s, u) = m_display(converted)
  assert_true(u == "kg/m^3")
  tn_close(c, 1000.0, 1.0e-9)
  tn_close(s, 100.0, 1.0e-9)
  guard m_convert(converted, [tn_atom("g", 1), tn_atom("cm", -3)]) is Ok(back)
  let (bc, bs, bu) = m_display(back)
  assert_true(bu == "g/cm^3")
  tn_close(bc, 1.0, 1.0e-12)
  tn_close(bs, 0.1, 1.0e-12)
  // 量纲不一致 → 报错
  match m_convert(rho, [tn_atom("m", 1)]) {
    Err(e) => assert_true(e.contains("量纲"), msg=e)
    Ok(_) => assert_true(false, msg="异量纲换算应报错")
  }
  // 换算不改变底层规范值
  tn_close(converted.center_canonical, rho.center_canonical, 0.0)
  tn_close(converted.sigma_canonical, rho.sigma_canonical, 0.0)
}

///|
test "数值: 球密度示例(一阶传播)" {
  guard measure_make(81.0, 0.3, [tn_atom("g", 1)], "m-lit") is Ok(mv)
  guard measure_make(2.0, 0.01, [tn_atom("cm", 1)], "r-lit") is Ok(rv)
  guard m_pow_int(rv, 3) is Ok(r3)
  guard measure_make_plain(4.0 * pi_value(), [], "") is Ok(fourpi)
  let denom = m_mul(fourpi, r3)
  guard measure_make_plain(3.0, [], "") is Ok(three)
  let num = m_mul(three, mv)
  guard m_div(num, denom) is Ok(rho)
  let (val, unc, unit_s) = m_display(rho)
  assert_true(unit_s == "g/cm^3")
  // 中心值:3·81/(4π·2^3) ≈ 2.417
  tn_close_rel(val, 3.0 * 81.0 / (4.0 * pi_value() * 8.0), 1.0e-12)
  // 独立按偏导计算期望的显示单位不确定度
  let m_can = 0.081
  let r_can = 0.02
  let d_m = 3.0 / (4.0 * pi_value() * r_can * r_can * r_can)
  let d_r = 9.0 * m_can / (4.0 * pi_value() * r_can * r_can * r_can * r_can)
  let sm = d_m * 0.0003
  let sr = d_r * 0.0001
  let sig_can = (sm * sm + sr * sr).sqrt()
  tn_close_rel(unc, sig_can / 1000.0, 1.0e-12)
  assert_true(
    val > 2.416 && val < 2.418,
    msg="中心值约 2.417,实际 " + val.to_string(),
  )
  assert_true(
    unc > 0.036 && unc < 0.038,
    msg="不确定度约 0.037,实际 " + unc.to_string(),
  )
  // 两个来源贡献的平方和 = 合成不确定度²(显示单位下)
  let srcl = measure_sources(rho)
  assert_true(srcl.length() == 2)
  let mut ss = 0.0
  for i in 0..<srcl.length() {
    ss = ss + srcl[i].1 * srcl[i].1
  }
  tn_close((ss.sqrt() - unc).abs(), 0.0, 1.0e-15)
  // value_debug 全精度格式
  let dbg = value_debug(VMeasure(rho))
  assert_true(dbg.has_prefix("("), msg=dbg)
  assert_true(dbg.has_suffix(" g/cm^3"), msg=dbg)
  assert_true(dbg.contains(" ± "), msg=dbg)
  // value_to_json 不做展示修约:数值就是 m_display 的完整 Double
  let obj = tn_obj(value_to_json(VMeasure(rho)))
  tn_close(tn_num(tn_get(obj, "value")), val, 0.0)
  tn_close(tn_num(tn_get(obj, "uncertainty")), unc, 0.0)
  assert_true(tn_str(tn_get(obj, "unit")) == "g/cm^3")
}

///|
fn tn_residual_ok(coeffs : Array[Double], x : Double) -> Bool {
  let mut v = 0.0
  let mut s = 0.0
  let ax = x.abs()
  let mut i = coeffs.length() - 1
  while i >= 0 {
    v = v * x + coeffs[i]
    s = s * ax + coeffs[i].abs()
    i = i - 1
  }
  let lim = 1.0e-9 * (if s > 1.0 { s } else { 1.0 })
  v.abs() <= lim
}

///|
fn tn_expect_roots(
  coeffs : Array[Double],
  expected : Array[Double],
  rel : Double,
) -> Unit raise {
  match solve_real_roots(coeffs) {
    SR(roots) => {
      assert_true(
        roots.length() == expected.length(),
        msg="根数不符:期望 " +
          expected.length().to_string() +
          ",实际 " +
          roots.length().to_string(),
      )
      for i in 0..<roots.length() {
        let e = expected[i]
        let scale = if e.abs() > 1.0 { e.abs() } else { 1.0 }
        assert_true(
          (roots[i] - e).abs() <= rel * scale,
          msg="第 " +
            (i + 1).to_string() +
            " 个根期望 " +
            e.to_string() +
            ",实际 " +
            roots[i].to_string(),
        )
        assert_true(
          tn_residual_ok(coeffs, roots[i]),
          msg="第 " +
            (i + 1).to_string() +
            " 个根代回残差超限,x=" +
            roots[i].to_string(),
        )
      }
      for i in 1..<roots.length() {
        assert_true(
          roots[i - 1] < roots[i],
          msg="根应按严格升序且去重:" +
            roots[i - 1].to_string() +
            " / " +
            roots[i].to_string(),
        )
      }
    }
    SRIdentity => assert_true(false, msg="期望实根列表,得到恒等式")
    SRFail(e) =>
      assert_true(false, msg="期望实根列表,得到求解失败: " + e)
  }
}

///|
fn tn_expect_empty(coeffs : Array[Double]) -> Unit raise {
  match solve_real_roots(coeffs) {
    SR(r) =>
      assert_true(
        r.length() == 0,
        msg="期望无实根,实际 " + r.length().to_string() + " 个",
      )
    SRIdentity => assert_true(false, msg="期望 SR([]),得到恒等式")
    SRFail(e) =>
      assert_true(false, msg="期望 SR([]),得到求解失败: " + e)
  }
}

///|
fn tn_fail_contains(coeffs : Array[Double], word : String) -> Unit raise {
  match solve_real_roots(coeffs) {
    SRFail(msg) =>
      assert_true(
        msg.contains(word),
        msg="诊断应包含 \"" + word + "\",实际: " + msg,
      )
    _ => assert_true(false, msg="期望 SRFail,实际不是 SRFail")
  }
}

///|
fn tn_poly_from_roots(roots : Array[Double]) -> Array[Double] {
  let mut poly : Array[Double] = [1.0]
  for i in 0..<roots.length() {
    let r = roots[i]
    let next : Array[Double] = Array::make(poly.length() + 1, 0.0)
    for j in 0..<poly.length() {
      next[j] = next[j] - r * poly[j]
      next[j + 1] = next[j + 1] + poly[j]
    }
    poly = next
  }
  poly
}

///|
test "数值: 求解器基础(验收集 09)" {
  // t^2 − 4 → [−2, 2]
  tn_expect_roots([-4.0, 0.0, 1.0], [-2.0, 2.0], 1.0e-10)
  // t^2 → [0](重根只列一次)
  tn_expect_roots([0.0, 0.0, 1.0], [0.0], 1.0e-10)
  // t^2 + 1 → []
  tn_expect_empty([1.0, 0.0, 1.0])
  // 恒等式 → SRIdentity
  match solve_real_roots([0.0, 0.0, 0.0]) {
    SRIdentity => ()
    _ => assert_true(false, msg="全零系数应为 SRIdentity")
  }
  match solve_real_roots([]) {
    SRIdentity => ()
    _ => assert_true(false, msg="空系数数组应为 SRIdentity")
  }
  // 非零常数 → SR([])
  tn_expect_empty([5.0])
  tn_expect_empty([-3.0])
  // 一次方程 2x − 6 = 0 → [3]
  tn_expect_roots([-6.0, 2.0], [3.0], 1.0e-10)
  // 高次项为 0 时按实际次数
  tn_expect_roots([-4.0, 0.0, 1.0, 0.0, 0.0], [-2.0, 2.0], 1.0e-10)
  // 五次:x^5 + x^3 − 2 → [1]
  tn_expect_roots([-2.0, 0.0, 0.0, 1.0, 0.0, 1.0], [1.0], 1.0e-10)
  // x^4 − 1 → [−1, 1]
  tn_expect_roots([-1.0, 0.0, 0.0, 0.0, 1.0], [-1.0, 1.0], 1.0e-10)
  // (x^2−2)(x^2−3) → [−√3, −√2, √2, √3]
  let r2 = 2.0.sqrt()
  let r3 = 3.0.sqrt()
  tn_expect_roots([6.0, 0.0, -5.0, 0.0, 1.0], [-r3, -r2, r2, r3], 1.0e-10)
  // x^4 + 1 无实根
  tn_expect_empty([1.0, 0.0, 0.0, 0.0, 1.0])
}

///|
test "数值: 求解器重根/近重根/病态" {
  // (x−1)^2:重根只列一次
  tn_expect_roots([1.0, -2.0, 1.0], [1.0], 1.0e-10)
  // (x−10)^2(病态重根例子):只列一次 10
  tn_expect_roots([100.0, -20.0, 1.0], [10.0], 1.0e-10)
  // (x−1)^3
  tn_expect_roots([-1.0, 3.0, -3.0, 1.0], [1.0], 1.0e-10)
  // (x−1)^2 (x−2) → [1, 2]
  tn_expect_roots([-2.0, 5.0, -4.0, 1.0], [1.0, 2.0], 1.0e-10)
  // x^3 → [0]
  tn_expect_roots([0.0, 0.0, 0.0, 1.0], [0.0], 1.0e-10)
  // 近重根:(x−1)^2 + 1e−12 → 无实根
  tn_expect_empty([1.0 + 1.0e-12, -2.0, 1.0])
  // 近重根:(x−1)^2 − 1e−12 → 两个相距约 2e−6 的实根
  let c0 = 1.0 - 1.0e-12
  let delta = (1.0 - c0).sqrt()
  tn_expect_roots([c0, -2.0, 1.0], [1.0 - delta, 1.0 + delta], 1.0e-9)
  // 近重根:(x−10)^2 − 1e−12 → 两个相距约 2e−6 的实根
  let c100 = 100.0 - 1.0e-12
  let delta10 = (100.0 - c100).sqrt()
  tn_expect_roots([c100, -20.0, 1.0], [10.0 - delta10, 10.0 + delta10], 1.0e-9)
  // Wilkinson 五次:(x−1)(x−2)(x−3)(x−4)(x−5)
  tn_expect_roots(
    [-120.0, 274.0, -225.0, 85.0, -15.0, 1.0],
    [1.0, 2.0, 3.0, 4.0, 5.0],
    1.0e-8,
  )
  // 已知复根的因子不影响实根:(x−2)(x^2+1) = x^3 − 2x^2 + x − 2
  tn_expect_roots([-2.0, 1.0, -2.0, 1.0], [2.0], 1.0e-10)
}

///|
fn tn_lcg(seed : Int64) -> Int64 {
  (seed * 1103515245L + 12345L) & 0x3FFFFFFFL
}

///|
test "数值: 求解器随机多项式与已知根对照" {
  let pool : Array[Double] = [
    -3.0, -2.5, -2.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0,
  ]
  let mut seed : Int64 = 20261226L
  for round in 0..<48 {
    seed = tn_lcg(seed)
    let deg = (seed % 5L).to_int() + 1
    let roots : Array[Double] = []
    let used : Array[Bool] = Array::make(pool.length(), false)
    let mut tries = 0
    while roots.length() < deg && tries < 200 {
      tries = tries + 1
      seed = tn_lcg(seed)
      let idx = (seed % 13L).to_int()
      if !used[idx] {
        used[idx] = true
        // 有些轮次整体缩放根,验证根不因缩放而改变位置关系
        let scale : Double = if round % 3 == 0 {
          1.0
        } else if round % 3 == 1 {
          -2.5
        } else {
          0.25
        }
        roots.push(pool[idx] * scale)
      }
    }
    roots.sort()
    let mut coeffs = tn_poly_from_roots(roots)
    // 约一半轮次乘上无实根因子 (x^2 + 1),次数不超过 5
    if deg <= 3 && round % 2 == 0 {
      let next : Array[Double] = Array::make(coeffs.length() + 2, 0.0)
      for j in 0..<coeffs.length() {
        next[j] = next[j] + coeffs[j]
        next[j + 2] = next[j + 2] + coeffs[j]
      }
      coeffs = next
    }
    // 随机乘一个非零整数倍,根不变
    let factor : Double = if round % 4 == 0 {
      1.0
    } else if round % 4 == 1 {
      3.0
    } else if round % 4 == 2 {
      -0.5
    } else {
      2.0
    }
    for i in 0..<coeffs.length() {
      coeffs[i] = coeffs[i] * factor
    }
    tn_expect_roots(coeffs, roots, 1.0e-8)
  }
}

///|
test "数值: 求解器诊断(次数边界、非有限、近根)" {
  // 次数 > 5 → SRFail,说明支持边界
  tn_fail_contains([1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "一至五次")
  tn_fail_contains([0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "一至五次")
  // 非有限系数 → SRFail
  tn_fail_contains([0.0 / 0.0, 1.0], "有限")
  tn_fail_contains([1.0, 1.0 / 0.0], "有限")
  // 极小间隔的近重根:x^2 − 1e−26 → ±1e−13(间隔 2e−13 < 10^−12 阈值)
  // 必须成功(可分辨)或明确诊断 SRFail,二者都不允许静默给出错误根。
  match solve_real_roots([-1.0e-26, 0.0, 1.0]) {
    SR(roots) => {
      assert_true(roots.length() == 2, msg="应给出两个近根或 SRFail")
      for i in 0..<roots.length() {
        let want = if i == 0 { -1.0e-13 } else { 1.0e-13 }
        // 绝对误差按 1e-8×max(1,|根|) = 1e-8
        assert_true((roots[i] - want).abs() <= 1.0e-8, msg="近根误差过大")
        assert_true(tn_residual_ok([-1.0e-26, 0.0, 1.0], roots[i]))
      }
    }
    SRIdentity => assert_true(false, msg="近重根不应判为恒等式")
    SRFail(msg) => assert_true(msg.contains("近根"), msg~)
  }
}

///|
fn tn_obj(j : @json.Json) -> Map[String, @json.Json] raise {
  match j {
    @json.Json::Object(m) => m
    _ => {
      assert_true(false, msg="期望 JSON 对象")
      Map([])
    }
  }
}

///|
fn tn_num(j : @json.Json) -> Double raise {
  match j {
    @json.Json::Number(d, ..) => d
    _ => {
      assert_true(false, msg="期望 JSON 数字")
      0.0
    }
  }
}

///|
fn tn_str(j : @json.Json) -> String raise {
  match j {
    @json.Json::String(s) => s
    _ => {
      assert_true(false, msg="期望 JSON 字符串")
      ""
    }
  }
}

///|
fn tn_get(obj : Map[String, @json.Json], key : String) -> @json.Json raise {
  match obj.get(key) {
    Some(v) => v
    None => {
      assert_true(false, msg="缺少字段 " + key)
      @json.Json::null()
    }
  }
}

///|
test "数值: value_to_json 形状与 value_kind" {
  // int → Json::string(十进制串)
  match value_to_json(VInt(42L)) {
    @json.Json::String(s) => assert_true(s == "42")
    _ => assert_true(false, msg="int 应为 Json::string")
  }
  match value_to_json(VInt(-9223372036854775807L - 1L)) {
    @json.Json::String(s) => assert_true(s == "-9223372036854775808")
    _ => assert_true(false)
  }
  // real → Json::number
  match value_to_json(VReal(2.5)) {
    @json.Json::Number(d, ..) => tn_close(d, 2.5, 0.0)
    _ => assert_true(false, msg="real 应为 Json::number")
  }
  // measure payload:不做展示修约
  guard measure_make(
      0.123456789012345,
      0.000123456789012,
      [tn_atom("cm", 1)],
      "d:L1:n2",
    )
    is Ok(m)
  let mo = tn_obj(value_to_json(VMeasure(m)))
  tn_close(tn_num(tn_get(mo, "value")), 0.123456789012345, 0.0)
  tn_close(tn_num(tn_get(mo, "uncertainty")), 0.000123456789012, 0.0)
  assert_true(tn_str(tn_get(mo, "unit")) == "cm")
  assert_true(mo.get("kind") is None)
  match tn_get(mo, "sources") {
    @json.Json::Array(items) => {
      assert_true(items.length() == 1)
      let so = tn_obj(items[0])
      assert_true(tn_str(tn_get(so, "id")) == "d:L1:n2")
      tn_close(tn_num(tn_get(so, "contribution")), 0.000123456789012, 0.0)
    }
    _ => assert_true(false, msg="sources 应为数组")
  }
  // 零误差:无 sources 字段,单位仍保留
  guard measure_make_plain(2.0, [tn_atom("cm", 1)], "z") is Ok(z)
  let zo = tn_obj(value_to_json(VMeasure(z)))
  assert_true(zo.get("sources") is None)
  assert_true(tn_str(tn_get(zo, "unit")) == "cm")
  tn_close(tn_num(tn_get(zo, "uncertainty")), 0.0, 0.0)
  // sequence → {items:[带 kind 的完整对象]}
  let sig : FormulaSig = { name: "rho", params: ["m", "r"], outputs: [], }
  let seq = VSeq([VInt(1L), VReal(2.5), VMeasure(m), VFormula(sig)])
  let so = tn_obj(value_to_json(seq))
  assert_true(so.get("kind") is None)
  match tn_get(so, "items") {
    @json.Json::Array(items) => {
      assert_true(items.length() == 4)
      let i0 = tn_obj(items[0])
      assert_true(tn_str(tn_get(i0, "kind")) == "int")
      assert_true(tn_str(tn_get(i0, "value")) == "1")
      let i1 = tn_obj(items[1])
      assert_true(tn_str(tn_get(i1, "kind")) == "real")
      tn_close(tn_num(tn_get(i1, "value")), 2.5, 0.0)
      let i2 = tn_obj(items[2])
      assert_true(tn_str(tn_get(i2, "kind")) == "measure")
      assert_true(tn_str(tn_get(i2, "unit")) == "cm")
      let i3 = tn_obj(items[3])
      assert_true(tn_str(tn_get(i3, "kind")) == "formula")
      assert_true(tn_str(tn_get(i3, "signature")) == "rho[m, r]")
    }
    _ => assert_true(false, msg="items 应为数组")
  }
  // 嵌套 sequence
  let nested = VSeq([VSeq([VInt(7L)])])
  let no = tn_obj(value_to_json(nested))
  match tn_get(no, "items") {
    @json.Json::Array(items) => {
      let inner = tn_obj(items[0])
      assert_true(tn_str(tn_get(inner, "kind")) == "sequence")
      match tn_get(inner, "items") {
        @json.Json::Array(ii) => {
          let cell = tn_obj(ii[0])
          assert_true(tn_str(tn_get(cell, "kind")) == "int")
          assert_true(tn_str(tn_get(cell, "value")) == "7")
        }
        _ => assert_true(false)
      }
    }
    _ => assert_true(false)
  }
  // formula → {signature},payload 不含 kind
  let fo = tn_obj(value_to_json(VFormula(sig)))
  assert_true(tn_str(tn_get(fo, "signature")) == "rho[m, r]")
  assert_true(fo.get("kind") is None)
  // value_kind
  assert_true(value_kind(VInt(1L)) == "int")
  assert_true(value_kind(VReal(1.0)) == "real")
  assert_true(value_kind(VMeasure(m)) == "measure")
  assert_true(value_kind(VSeq([])) == "sequence")
  assert_true(value_kind(VFormula(sig)) == "formula")
}

///|
test "数值: value_debug 完整精度格式" {
  assert_true(value_debug(VInt(42L)) == "42")
  assert_true(value_debug(VReal(2.5)) == "2.5")
  assert_true(value_debug(VSeq([VInt(1L), VInt(2L)])) == "[1, 2]")
  let sig : FormulaSig = { name: "rho", params: ["m", "r"], outputs: [], }
  assert_true(value_debug(VFormula(sig)) == "rho[m, r]")
  guard measure_make(2.0, 0.1, [tn_atom("cm", 1)], "s") is Ok(m)
  let (c, s, u) = m_display(m)
  assert_true(
    value_debug(VMeasure(m)) ==
    "(" + c.to_string() + " ± " + s.to_string() + ") " + u,
  )
  // 无量纲测量量没有单位后缀
  guard measure_make_plain(2.0, [], "u") is Ok(um)
  let (uc, us, _) = m_display(um)
  assert_true(
    value_debug(VMeasure(um)) ==
    "(" + uc.to_string() + " ± " + us.to_string() + ")",
  )
}

///|
test "数值: 求解器整数根精确返回" {
  // t^2 → 精确的 [0.0](零根吸附只在常数项为 0 时发生)
  match solve_real_roots([0.0, 0.0, 1.0]) {
    SR(r) =>
      assert_true(r.length() == 1 && r[0] == 0.0, msg="t^2 应给精确 0.0")
    _ => assert_true(false, msg="t^2 应为 SR([0.0])")
  }
  // 五次 x^5 + x^3 − 2 → 精确的 [1.0](候选整数经整数多项式精确检验)
  match solve_real_roots([-2.0, 0.0, 0.0, 1.0, 0.0, 1.0]) {
    SR(r) =>
      assert_true(
        r.length() == 1 && r[0] == 1.0,
        msg="五次例应给精确 1.0",
      )
    _ => assert_true(false, msg="五次例应为 SR([1.0])")
  }
  // x → 0
  match solve_real_roots([0.0, 1.0]) {
    SR(r) =>
      assert_true(
        r.length() == 1 && r[0] == 0.0,
        msg="x 的根应为精确 0.0",
      )
    _ => assert_true(false, msg="x 应为 SR([0.0])")
  }
  // x^2 + x + 1 无实根
  tn_expect_empty([1.0, 1.0, 1.0])
}
