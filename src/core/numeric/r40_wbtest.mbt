// R4.0 不确定度状态与传播语义(数值层)。

///|
fn r40_atom_m() -> Array[UnitAtom] {
  [{ name: "m", power: 1 }]
}

///|
test "R4.0 不确定度状态区分与传播" {
  guard measure_make(3.0, 0.1, r40_atom_m(), "s-a") is Ok(a) else {
    fail("构造测量量失败")
  }
  match a.unc_state {
    UncTracked => ()
    _ => fail("带 ± 的测量量应为 Tracked")
  }
  guard measure_make_plain(3.0, r40_atom_m(), "s-b") is Ok(e) else {
    fail("构造精确测量量失败")
  }
  match e.unc_state {
    UncExact => ()
    _ => fail("无误差测量量应为 Exact")
  }
  guard measure_make_state(3.0, 0.1, r40_atom_m(), "s-u", UncUnknown, "外部资源未提供不确定度") is Ok(u) else {
    fail("构造 Unknown 失败")
  }
  match u.unc_state {
    UncUnknown => ()
    _ => fail("Unknown 状态丢失")
  }
  // 与已知量相加:中心值有效,状态 Unknown 保留,不静默变 Exact/Tracked
  guard m_add(u, a) is Ok(sum) else { fail("m_add 应保留有效中心值") }
  assert_true((sum.center_canonical - 6.0).abs() <= 1.0e-15)
  match sum.unc_state {
    UncUnknown => ()
    _ => fail("Unknown 传播应保持 Unknown")
  }
  assert_true(sum.unc_reason.contains("外部资源"), msg=sum.unc_reason)
  // 乘法/一元函数/单位换算同样保留状态
  let prod = m_mul(u, a)
  match prod.unc_state {
    UncUnknown => ()
    _ => fail("m_mul 应保持 Unknown")
  }
  guard measure_make_state(1.0, 0.1, [], "s-u2", UncUnknown, "r") is Ok(u2) else {
    fail("构造无量纲 Unknown 失败")
  }
  guard m_sin(u2) is Ok(sn) else {
    fail("m_sin Unknown")
  }
  match sn.unc_state {
    UncUnknown => ()
    _ => fail("m_sin 应保持 Unknown")
  }
  guard m_convert(u, [{ name: "cm", power: 1 }]) is Ok(cv) else {
    fail("m_convert")
  }
  match cv.unc_state {
    UncUnknown => ()
    _ => fail("m_convert 应保持 Unknown")
  }
  // Excluded / Invalid 状态也原样传递
  let ex = measure_with_state(a, UncExcluded, "monte_carlo 排除")
  guard m_add(ex, a) is Ok(se) else { fail("m_add excluded") }
  match se.unc_state {
    UncExcluded => ()
    _ => fail("Excluded 传播应保留")
  }
  let iv = measure_with_state(a, UncInvalid, "导数不存在")
  guard m_pow_int(iv, 2) is Ok(si) else { fail("m_pow_int invalid") }
  match si.unc_state {
    UncInvalid => ()
    _ => fail("Invalid 传播应保留")
  }
  // 内省辅助:val/unc 返回精确量,不再携带不确定度
  let ve = m_val_exact(a)
  assert_true(ve.center_canonical == a.center_canonical)
  assert_true(ve.sigma_canonical == 0.0)
  match ve.unc_state {
    UncExact => ()
    _ => fail("val 精确副本应为 Exact")
  }
  let ue = m_unc_exact(a)
  assert_true(ue.center_canonical == a.sigma_canonical)
  assert_true(ue.sigma_canonical == 0.0)
  guard m_exact_canonical(0.02, [{ name: "m", power: 2 }]) is Ok(covm) else {
    fail("m_exact_canonical")
  }
  assert_true(covm.sigma_canonical == 0.0)
  match covm.unc_state {
    UncExact => ()
    _ => fail("cov 精确量应为 Exact")
  }
  // 状态字符串稳定名可往返
  let labels = [UncExact, UncTracked, UncUnknown, UncExcluded, UncInvalid]
  for s in labels {
    let lbl = b_unc_state_label(s)
    match b_unc_state_of_label(lbl) {
      Some(s2) =>
        if b_unc_state_label(s2) != lbl {
          fail("状态字符串往返失败:" + lbl)
        }
      None => fail("状态字符串无法解析:" + lbl)
    }
  }
}
