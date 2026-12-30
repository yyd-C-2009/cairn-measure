// B 负责:测量量算术与不确定度一阶传播。
// 测量量的一元数学函数统一命名 m_*（全部在本文件；标量值取自 primitives.mbt
// 的 d_*/trig_* 原语，一阶传播共用 m_unary_dimless）。
// 内部一律以规范单位 (m, kg, s) 存 center_canonical / sigma_canonical;
// unit 是显示单位组合;sources 记录 源 id -> 规范单位下的贡献 c_i。
// 一阶传播:u(f) = sqrt(Σ c_i²);同源贡献先代数合并。

///|
/// 单位原子:精确大小写的单位名(如 "m"、"cm"、"kg")与整数次幂。
pub(all) struct UnitAtom {
  name : String
  power : Int32
}

///|
/// R4.0 不确定度传播状态。
///   UncExact     明确的精确数值(无不确定度,无误差来源)
///   UncTracked   已知误差来源,可以由来源贡献计算不确定度
///   UncUnknown   已知存在不确定度,但当前无法确定其大小/来源
///   UncExcluded  对当前传播方法明确排除不确定度
///   UncInvalid   传播结果无效(定义域/不可导/方法不适用);中心值仍可能有效
/// 这些状态不等价于 sigma=0 或 NaN;普通标量/测量量的旧行为默认 Exact/Tracked。
#derive(Eq)
pub(all) enum UncState {
  UncExact
  UncTracked
  UncUnknown
  UncExcluded
  UncInvalid
}

///|
/// 状态稳定字符串名(序列化/内省共用)。
pub fn b_unc_state_label(s : UncState) -> String {
  match s {
    UncExact => "exact"
    UncTracked => "tracked"
    UncUnknown => "unknown"
    UncExcluded => "excluded"
    UncInvalid => "invalid"
  }
}

///|
/// 由稳定字符串恢复状态。
pub fn b_unc_state_of_label(s : String) -> UncState? {
  if s == "exact" {
    Some(UncExact)
  } else if s == "tracked" {
    Some(UncTracked)
  } else if s == "unknown" {
    Some(UncUnknown)
  } else if s == "excluded" {
    Some(UncExcluded)
  } else if s == "invalid" {
    Some(UncInvalid)
  } else {
    None
  }
}

///|
/// 测量量内部表示:一律以规范单位 (m, kg, s) 存储。
/// unit 是显示单位组合(用户书写或约去后的形式)。
/// sources:源标识 -> 该源在规范单位下的贡献 c_i。
/// unc_state/unc_reason 记录传播有效性;sigma_canonical 仅对 Exact/Tracked 完整可信。
pub(all) struct Measure {
  center_canonical : Double
  sigma_canonical : Double
  unit : Array[UnitAtom]
  sources : Map[String, Double]
  unc_state : UncState
  unc_reason : String
}

///|
/// 由分量构造 Measure(内部统一入口,避免遗漏状态字段)。
#inline
fn b_measure_new(
  center : Double,
  sigma : Double,
  unit : Array[UnitAtom],
  sources : Map[String, Double],
  state : UncState,
  reason : String,
) -> Measure {
  {
    center_canonical: center,
    sigma_canonical: sigma,
    unit,
    sources,
    unc_state: state,
    unc_reason: reason,
  }
}

///|
/// 状态优先级:Invalid > Unknown > Excluded > Tracked > Exact。
pub fn b_state_rank(s : UncState) -> Int {
  match s {
    UncExact => 0
    UncTracked => 1
    UncExcluded => 2
    UncUnknown => 3
    UncInvalid => 4
  }
}

///|
/// 合并两个参量的传播状态;原因取优先级更高者(同级取左侧非空)。
pub fn b_combine_unc_state(
  sa : UncState,
  ra : String,
  sb : UncState,
  rb : String,
) -> (UncState, String) {
  let ka = b_state_rank(sa)
  let kb = b_state_rank(sb)
  if ka > kb {
    (sa, ra)
  } else if kb > ka {
    (sb, rb)
  } else if ra != "" {
    (sa, ra)
  } else {
    (sb, rb)
  }
}

///|
/// 结果状态定稿:Exact/Tracked 依据是否存在有效源/非零 sigma 判定;
/// Unknown/Excluded/Invalid 原样保留(不因 sigma=0 被误标为精确)。
pub fn b_refine_state(state : UncState, reason : String, sigma : Double) -> (UncState, String) {
  match state {
    UncExact | UncTracked =>
      if sigma > 0.0 {
        (UncTracked, reason)
      } else {
        (UncExact, reason)
      }
    _ => (state, reason)
  }
}

///|
/// 二元结果状态快速路径:双方均为 Exact/Tracked 时只按 sigma 判定,
/// 不进入 Unknown/Excluded/Invalid 的通用合并分支(常见热路径)。
#inline
fn b_state_pair(a : Measure, b : Measure, sigma : Double) -> (UncState, String) {
  match (a.unc_state, b.unc_state) {
    (UncExact | UncTracked, UncExact | UncTracked) =>
      if sigma > 0.0 {
        (UncTracked, "")
      } else {
        (UncExact, "")
      }
    _ => {
      let (s0, r0) = b_combine_unc_state(
        a.unc_state,
        a.unc_reason,
        b.unc_state,
        b.unc_reason,
      )
      b_refine_state(s0, r0, sigma)
    }
  }
}

///|
/// 一元结果状态快速路径。
#inline
fn b_state_single(m : Measure, sigma : Double) -> (UncState, String) {
  match m.unc_state {
    UncExact | UncTracked =>
      if sigma > 0.0 {
        (UncTracked, "")
      } else {
        (UncExact, "")
      }
    _ => b_refine_state(m.unc_state, m.unc_reason, sigma)
  }
}

///|
/// 覆盖状态(用于显式构造 Unknown/Excluded/Invalid 测试与未来后端)。
pub fn measure_with_state(
  m : Measure,
  state : UncState,
  reason : String,
) -> Measure {
  {
    center_canonical: m.center_canonical,
    sigma_canonical: m.sigma_canonical,
    unit: m.unit.copy(),
    sources: m.sources.copy(),
    unc_state: state,
    unc_reason: reason,
  }
}

///|
/// 显式构造带状态的测量量(source 仅在 sigma>0 时登记为误差源)。
pub fn measure_make_state(
  center : Double,
  sigma : Double,
  atoms : Array[UnitAtom],
  source : String,
  state : UncState,
  reason : String,
) -> Result[Measure, String] {
  match measure_make(center, sigma, atoms, source) {
    Err(e) => Err(e)
    Ok(m) => Ok(measure_with_state(m, state, reason))
  }
}

///|
/// 显示用单位标签:无量纲时写 "无量纲"。
pub fn b_unit_label(atoms : Array[UnitAtom]) -> String {
  let s = unit_display(atoms)
  if s == "" {
    "无量纲"
  } else {
    s
  }
}

///|
/// 无量纲的结果一律折算成倍率 1:unit 置空,显示值 = 规范值。
/// 例:1 m / 2 cm = 50(而不是 0.5 m/cm)。
pub fn b_fold_if_dimensionless(atoms : Array[UnitAtom]) -> Array[UnitAtom] {
  match b_unit_dim_vector_ext(atoms) {
    Ok((dm, dk, ds)) =>
      if dm == 0L && dk == 0L && ds == 0L {
        []
      } else {
        atoms
      }
    Err(_) => atoms
  }
}

///|
/// 同名原子幂相加、去掉零幂;不改变倍率与量纲。
pub fn b_normalize_atoms(atoms : Array[UnitAtom]) -> Array[UnitAtom] {
  let names : Array[String] = []
  let powers : Array[Int64] = []
  for i in 0..<atoms.length() {
    let a = atoms[i]
    let mut idx = -1
    for j in 0..<names.length() {
      if names[j] == a.name {
        idx = j
        break
      }
    }
    if idx >= 0 {
      powers[idx] = powers[idx] + a.power.to_int64()
    } else {
      names.push(a.name)
      powers.push(a.power.to_int64())
    }
  }
  let out : Array[UnitAtom] = []
  for i in 0..<names.length() {
    let p = powers[i]
    if p != 0L {
      out.push({ name: names[i], power: p.to_int(), })
    }
  }
  out
}

///|
/// 合并 a 与 sign·b 的显示单位原子(同名相反幂相消)。
pub fn b_combine_atoms(
  a : Array[UnitAtom],
  b : Array[UnitAtom],
  sign : Int32,
) -> Array[UnitAtom] {
  let list : Array[UnitAtom] = []
  for i in 0..<a.length() {
    list.push(a[i])
  }
  let s64 = sign.to_int64()
  for i in 0..<b.length() {
    let at = b[i]
    list.push({ name: at.name, power: (at.power.to_int64() * s64).to_int(), })
  }
  b_normalize_atoms(list)
}

///|
/// 由各源贡献计算合成标准不确定度。先除以最大贡献再求平方和,避免中途溢出。
pub fn b_sources_sigma(sources : Map[String, Double]) -> Double {
  let mut mx = 0.0
  for (_, v) in sources {
    let av = v.abs()
    if av > mx {
      mx = av
    }
  }
  if mx == 0.0 {
    return 0.0
  }
  let mut s = 0.0
  for (_, v) in sources {
    let t = v / mx
    s = s + t * t
  }
  mx * s.sqrt()
}

///|
/// 删去贡献恰为 0 的源(同源相消后)。
pub fn b_drop_zero_sources(sources : Map[String, Double]) -> Unit {
  let keys : Array[String] = []
  for (k, v) in sources {
    if v == 0.0 {
      keys.push(k)
    }
  }
  for i in 0..<keys.length() {
    sources.remove(keys[i])
  }
}

///|
/// 供同包解释器检查无 Result 的运算(m_mul / m_neg)是否产生了非有限值。
pub fn b_measure_finite(m : Measure) -> Bool {
  m.center_canonical.is_finite() && m.sigma_canonical.is_finite()
}

///|
pub fn measure_make(
  center : Double,
  sigma : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Result[Measure, String] {
  if !center.is_finite() {
    return Err("数值溢出:测量中心值不是有限实数")
  }
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  if sigma < 0.0 {
    return Err("不确定度不能为负")
  }
  let factor = match unit_factor(atoms) {
    Err(e) => return Err(e)
    Ok(f) => f
  }
  match unit_dim_key(atoms) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  // 输入是显示单位下的数值:乘倍率换成规范单位后存储。
  let center_canonical = center * factor
  let sigma_canonical = sigma * factor
  if !center_canonical.is_finite() {
    return Err(
      "数值溢出:换算到规范单位后中心值不是有限实数",
    )
  }
  if !sigma_canonical.is_finite() {
    return Err(
      "数值溢出:换算到规范单位后不确定度不是有限实数",
    )
  }
  let src : Map[String, Double] = Map([])
  if sigma_canonical > 0.0 {
    src[source] = sigma_canonical
  }
  let state = if sigma_canonical > 0.0 {
    UncTracked
  } else {
    UncExact
  }
  Ok({
    center_canonical,
    sigma_canonical,
    unit: b_fold_if_dimensionless(b_normalize_atoms(atoms)),
    sources: src,
    unc_state: state,
    unc_reason: "",
  })
}

///|
pub fn measure_make_plain(
  center : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Result[Measure, String] {
  measure_make(center, 0.0, atoms, source)
}

///|
/// R4.1 语言层测量构造:接受扩展单位(km/h),保持既有 measure_make 的历史 API 行为。
pub fn measure_make_ext(
  center : Double,
  sigma : Double,
  atoms : Array[UnitAtom],
  source : String,
) -> Result[Measure, String] {
  if !center.is_finite() {
    return Err("数值溢出:测量中心值不是有限实数")
  }
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  if sigma < 0.0 {
    return Err("不确定度不能为负")
  }
  let factor = match unit_factor_ext(atoms) {
    Err(e) => return Err(e)
    Ok(f) => f
  }
  match unit_dim_key_ext(atoms) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let center_canonical = center * factor
  let sigma_canonical = sigma * factor
  if !center_canonical.is_finite() {
    return Err("数值溢出:换算到规范单位后中心值不是有限实数")
  }
  if !sigma_canonical.is_finite() {
    return Err("数值溢出:换算到规范单位后不确定度不是有限实数")
  }
  let src : Map[String, Double] = Map([])
  if sigma_canonical > 0.0 {
    src[source] = sigma_canonical
  }
  let state = if sigma_canonical > 0.0 {
    UncTracked
  } else {
    UncExact
  }
  Ok({
    center_canonical,
    sigma_canonical,
    unit: b_fold_if_dimensionless(b_normalize_atoms(atoms)),
    sources: src,
    unc_state: state,
    unc_reason: "",
  })
}

///|
/// 显示单位下的 (中心, 不确定度, 单位串)。
pub fn m_display(m : Measure) -> (Double, Double, String) {
  let us = unit_display(m.unit)
  match unit_factor_ext(m.unit) {
    Ok(f) =>
      if f > 0.0 && f.is_finite() {
        (m.center_canonical / f, m.sigma_canonical / f, us)
      } else {
        (m.center_canonical, m.sigma_canonical, us)
      }
    Err(_) => (m.center_canonical, m.sigma_canonical, us)
  }
}

///|
/// 各源在显示单位下的贡献(除以显示倍率),按源 id 排序;零贡献不列出。
pub fn measure_sources(m : Measure) -> Array[(String, Double)] {
  let f = match unit_factor_ext(m.unit) {
    Ok(f) => f
    Err(_) => 1.0
  }
  let entries = m.sources.to_array()
  entries.sort_by(fn(a, b) -> Int32 { a.0.compare(b.0) })
  let out : Array[(String, Double)] = []
  for i in 0..<entries.length() {
    let (id, c) = entries[i]
    if c != 0.0 {
      out.push((id, c / f))
    }
  }
  out
}

///|
/// 加减共用:同量纲;结果单位取左侧 a;同源贡献代数合并(和/差)。
pub fn b_add_sub(
  a : Measure,
  b : Measure,
  sign : Double,
) -> Result[Measure, String] {
  let da = match unit_dim_key_ext(a.unit) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  let db = match unit_dim_key_ext(b.unit) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  if da != db {
    return Err(
      "量纲不一致:" +
      b_unit_label(a.unit) +
      " 与 " +
      b_unit_label(b.unit) +
      " 不能相加减",
    )
  }
  let center = a.center_canonical + sign * b.center_canonical
  if !center.is_finite() {
    return Err("数值溢出:加减结果不是有限实数")
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    src[k] = v
  }
  for (k, v) in b.sources {
    let add = sign * v
    match src.get(k) {
      Some(old) => src[k] = old + add
      None => src[k] = add
    }
  }
  b_drop_zero_sources(src)
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  let ap = a.unc_state == UncExact || a.unc_state == UncTracked
  let bp = b.unc_state == UncExact || b.unc_state == UncTracked
  if ap && bp {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    let (s0, r0) = b_combine_unc_state(
      a.unc_state,
      a.unc_reason,
      b.unc_state,
      b.unc_reason,
    )
    state = s0
    reason = r0
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: b_fold_if_dimensionless(a.unit.copy()),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
pub fn m_add(a : Measure, b : Measure) -> Result[Measure, String] {
  b_add_sub(a, b, 1.0)
}

///|
pub fn m_sub(a : Measure, b : Measure) -> Result[Measure, String] {
  b_add_sub(a, b, -1.0)
}

///|
pub fn m_neg(a : Measure) -> Measure {
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    src[k] = -v
  }
  {
    center_canonical: -a.center_canonical,
    sigma_canonical: a.sigma_canonical,
    unit: b_fold_if_dimensionless(a.unit.copy()),
    sources: src,
    unc_state: a.unc_state,
    unc_reason: a.unc_reason,
  }
}

///|
/// 乘法一阶传播:∂(fg)/∂x = g·∂f/∂x + f·∂g/∂x;
/// 同一源在两因子中都有贡献时按上式代数相加。
pub fn m_mul(a : Measure, b : Measure) -> Measure {
  let a0 = a.center_canonical
  let b0 = b.center_canonical
  let center = a0 * b0
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    src[k] = v * b0
  }
  for (k, v) in b.sources {
    let add = v * a0
    match src.get(k) {
      Some(old) => src[k] = old + add
      None => src[k] = add
    }
  }
  b_drop_zero_sources(src)
  let sigma = b_sources_sigma(src)
  let mut state = UncExact
  let mut reason = ""
  let ap = a.unc_state == UncExact || a.unc_state == UncTracked
  let bp = b.unc_state == UncExact || b.unc_state == UncTracked
  if ap && bp {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    let (s0, r0) = b_combine_unc_state(
      a.unc_state,
      a.unc_reason,
      b.unc_state,
      b.unc_reason,
    )
    state = s0
    reason = r0
  }
  {
    center_canonical: center,
    sigma_canonical: sigma,
    unit: b_fold_if_dimensionless(b_combine_atoms(a.unit, b.unit, 1)),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  }
}

///|
/// 除法一阶传播:∂(f/g)/∂x = (∂f/∂x)/g − f·(∂g/∂x)/g²。除数中心为 0 报"除零"。
pub fn m_div(a : Measure, b : Measure) -> Result[Measure, String] {
  let b0 = b.center_canonical
  if b0 == 0.0 {
    return Err("除零")
  }
  let a0 = a.center_canonical
  let center = a0 / b0
  if !center.is_finite() {
    return Err("数值溢出:除法结果不是有限实数")
  }
  let inv = 1.0 / b0
  if !inv.is_finite() {
    return Err("数值溢出:除数的倒数不是有限实数")
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    src[k] = v * inv
  }
  let coef_b = -a0 * inv * inv
  for (k, v) in b.sources {
    let add = v * coef_b
    match src.get(k) {
      Some(old) => src[k] = old + add
      None => src[k] = add
    }
  }
  b_drop_zero_sources(src)
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  let ap = a.unc_state == UncExact || a.unc_state == UncTracked
  let bp = b.unc_state == UncExact || b.unc_state == UncTracked
  if ap && bp {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    let (s0, r0) = b_combine_unc_state(
      a.unc_state,
      a.unc_reason,
      b.unc_state,
      b.unc_reason,
    )
    state = s0
    reason = r0
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: b_fold_if_dimensionless(b_combine_atoms(a.unit, b.unit, -1)),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// 整数次幂:n=0 → 无量纲 1;n<0 且中心为 0 → "除零"。
/// 一阶传播 c' = n·a0^(n−1)·c(用 n·center/a0 求导数因子,避免重复求幂)。
pub fn m_pow_int(a : Measure, n : Int32) -> Result[Measure, String] {
  if n == 0 {
    let empty : Map[String, Double] = Map([])
    return Ok({
      center_canonical: 1.0,
      sigma_canonical: 0.0,
      unit: [],
      sources: empty,
      unc_state: UncExact,
      unc_reason: "",
    })
  }
  let a0 = a.center_canonical
  if n < 0 && a0 == 0.0 {
    return Err("除零")
  }
  let center = match b_pow_double_checked(a0, n) {
    Some(v) => v
    None => return Err("数值溢出:幂运算结果不是有限实数")
  }
  if !center.is_finite() {
    return Err("数值溢出:幂运算结果不是有限实数")
  }
  let deriv : Double = if a0 == 0.0 {
    if n == 1 {
      1.0
    } else {
      0.0
    }
  } else {
    n.to_double() * center / a0
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    let c = v * deriv
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let unit : Array[UnitAtom] = []
  for i in 0..<a.unit.length() {
    let at = a.unit[i]
    let p64 = at.power.to_int64() * n.to_int64()
    if p64 > 2147483647L || p64 < -2147483647L {
      return Err(
        "单位指数溢出:" + b_unit_label(a.unit) + "^" + n.to_string(),
      )
    }
    if p64 != 0L {
      unit.push({ name: at.name, power: p64.to_int(), })
    }
  }
  let mut state = UncExact
  let mut reason = ""
  if a.unc_state == UncExact || a.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = a.unc_state
    reason = a.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: b_fold_if_dimensionless(unit),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// 平方根的结果显示单位:若显示原子的幂全为偶,直接减半(cm^2 → cm);
/// 否则(如 m*cm,量纲为 m^2 但显示原子幂非全偶)退到规范量纲的一半(m)。
pub fn b_sqrt_unit(
  atoms : Array[UnitAtom],
  dm : Int64,
  dk : Int64,
  ds : Int64,
) -> Result[Array[UnitAtom], String] {
  let mut all_even = true
  for i in 0..<atoms.length() {
    if atoms[i].power % 2 != 0 {
      all_even = false
      break
    }
  }
  if all_even {
    let out : Array[UnitAtom] = []
    for i in 0..<atoms.length() {
      let p = atoms[i].power / 2
      if p != 0 {
        out.push({ name: atoms[i].name, power: p, })
      }
    }
    return Ok(b_normalize_atoms(out))
  }
  let hm = dm / 2L
  let hk = dk / 2L
  let hs = ds / 2L
  if hm > 2147483647L ||
    hm < -2147483647L ||
    hk > 2147483647L ||
    hk < -2147483647L ||
    hs > 2147483647L ||
    hs < -2147483647L {
    return Err("单位指数溢出:平方根的量纲超出表示范围")
  }
  let out : Array[UnitAtom] = []
  if hm != 0L {
    out.push({ name: "m", power: hm.to_int(), })
  }
  if hk != 0L {
    out.push({ name: "kg", power: hk.to_int(), })
  }
  if hs != 0L {
    out.push({ name: "s", power: hs.to_int(), })
  }
  Ok(out)
}

///|
/// 平方根:要求量纲指数全为偶数;中心为负报错;中心为 0 且需传播时报错。
pub fn m_sqrt(a : Measure) -> Result[Measure, String] {
  let (dm, dk, ds) = match b_unit_dim_vector_ext(a.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm % 2L != 0L || dk % 2L != 0L || ds % 2L != 0L {
    return Err("量纲错误:平方根要求各量纲指数均为偶数")
  }
  let a0 = a.center_canonical
  if a0 < 0.0 {
    return Err("定义域错误:负数不能开平方")
  }
  let mut center = d_sqrt(a0)
  if center == 0.0 {
    center = 0.0
  }
  let src : Map[String, Double] = Map([])
  if a0 == 0.0 {
    if a.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:在 0 处开方不可导,无法传播不确定度",
      )
    }
  } else {
    let deriv = 0.5 / center
    if !deriv.is_finite() {
      return Err("数值溢出:平方根导数不是有限实数")
    }
    for (k, v) in a.sources {
      let c = v * deriv
      if c != 0.0 {
        src[k] = c
      }
    }
  }
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let unit = match b_sqrt_unit(a.unit, dm, dk, ds) {
    Err(e) => return Err(e)
    Ok(u) => u
  }
  let mut state = UncExact
  let mut reason = ""
  if a.unc_state == UncExact || a.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = a.unc_state
    reason = a.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: b_fold_if_dimensionless(unit),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// sin:只收无量纲(弧度);导数 cos(x);结果无量纲。
pub fn m_sin(a : Measure) -> Result[Measure, String] {
  let (dm, dk, ds) = match b_unit_dim_vector_ext(a.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err("量纲错误:sin 只接受无量纲数(弧度)")
  }
  let x = a.center_canonical
  // R2.1：sin/cos 统一走 primitives.mbt 的 trig_sin/trig_cos（积分内积正交投影，非泰勒）。
  let center = trig_sin(x)
  let deriv = trig_cos(x)
  if !center.is_finite() || !deriv.is_finite() {
    return Err("数值溢出:sin 的结果不是有限实数")
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    let c = v * deriv
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  if a.unc_state == UncExact || a.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = a.unc_state
    reason = a.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: [],
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// cos:只收无量纲(弧度);导数 −sin(x);结果无量纲。
pub fn m_cos(a : Measure) -> Result[Measure, String] {
  let (dm, dk, ds) = match b_unit_dim_vector_ext(a.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err("量纲错误:cos 只接受无量纲数(弧度)")
  }
  let x = a.center_canonical
  // R2.1：sin/cos 统一走 primitives.mbt 的 trig_sin/trig_cos（积分内积正交投影，非泰勒）。
  let center = trig_cos(x)
  let deriv = -trig_sin(x)
  if !center.is_finite() || !deriv.is_finite() {
    return Err("数值溢出:cos 的结果不是有限实数")
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in a.sources {
    let c = v * deriv
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !sigma.is_finite() {
    return Err("数值溢出:不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  if a.unc_state == UncExact || a.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = a.unc_state
    reason = a.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: [],
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// 换显示单位到 target:量纲必须一致;规范中心/不确定度/源贡献不变,
/// 只是显示倍率改变(仍按规范单位存储)。
pub fn m_convert(
  m : Measure,
  target : Array[UnitAtom],
) -> Result[Measure, String] {
  let src_key = match unit_dim_key_ext(m.unit) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  let dst_key = match unit_dim_key_ext(target) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  if src_key != dst_key {
    return Err(
      "量纲不一致:无法从 " +
      b_unit_label(m.unit) +
      " 换算到 " +
      b_unit_label(target),
    )
  }
  match unit_factor_ext(target) {
    Err(e) => return Err(e)
    Ok(f) =>
      if !f.is_finite() || !(f > 0.0) {
        return Err("单位换算倍率无效")
      }
  }
  Ok({
    center_canonical: m.center_canonical,
    sigma_canonical: m.sigma_canonical,
    unit: b_fold_if_dimensionless(b_normalize_atoms(target)),
    sources: m.sources,
    unc_state: m.unc_state,
    unc_reason: m.unc_reason,
  })
}

// ===========================================================================
// 测量量的一元数学函数（唯一实现；统一命名 m_*）。
// 全部在 measure.mbt 中：m_sqrt / m_sin / m_cos 在上方，其余通用一元函数在下方。
// 标量值/导数统一取自 primitives.mbt 的 d_* / trig_* 原语。
// ===========================================================================

///|
/// 无量纲一元函数的前置量纲检查（量纲错误优先于定义域错误，诊断更准确）。
fn m_require_dimless(m : Measure, fname : String) -> Result[Unit, String] {
  let (dm, dk, ds) = match b_unit_dim_vector_ext(m.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err(
      "量纲错误:\{fname} 只接受无量纲数(弧度/纯数);当前量纲为 " +
      b_unit_label(m.unit),
    )
  }
  Ok(())
}

///|
/// 通用"无量纲一元函数"测量量传播：center=f(μ)，导数 deriv=f'(μ)，
/// 源的规范贡献逐项乘 deriv（同源贡献已按 key 合并后再整体缩放），
/// 结果无量纲；中心/导数/合成误差非有限一律拒绝。
fn m_unary_dimless(
  m : Measure,
  fname : String,
  center : Double,
  deriv : Double,
) -> Result[Measure, String] {
  let (dm, dk, ds) = match b_unit_dim_vector_ext(m.unit) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if dm != 0L || dk != 0L || ds != 0L {
    return Err(
      "量纲错误:\{fname} 只接受无量纲数(弧度/纯数);当前量纲为 " +
      b_unit_label(m.unit),
    )
  }
  if !d_finite(center) {
    return Err("数值溢出:\{fname} 的结果不是有限实数")
  }
  if !d_finite(deriv) {
    return Err(
      "定义域错误:\{fname} 在中心值处导数不是有限实数,无法传播不确定度",
    )
  }
  let src : Map[String, Double] = Map([])
  for (k, v) in m.sources {
    let c = v * deriv
    if !d_finite(c) {
      return Err(
        "数值溢出:\{fname} 的误差传播结果不是有限实数(导数为 " +
        deriv.to_string() +
        ")",
      )
    }
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !d_finite(sigma) {
    return Err("数值溢出:\{fname} 的不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  if m.unc_state == UncExact || m.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = m.unc_state
    reason = m.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: [],
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// abs：保留单位与源；中心 |x|，源贡献乘 sign(x)。
/// x=0 且存在不确定度时不可导，明确报错（不悄悄丢误差）；x=0 且无不确定度时取 0。
pub fn m_abs(m : Measure) -> Result[Measure, String] {
  let x = m.center_canonical
  if x == 0.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:abs 在 0 处不可导,无法传播不确定度;请检查测量值或改用非零区间",
      )
    }
    let empty : Map[String, Double] = Map([])
    let (state0, reason0) = b_state_single(m, 0.0)
    return Ok({
      center_canonical: 0.0,
      sigma_canonical: 0.0,
      unit: m.unit.copy(),
      sources: empty,
      unc_state: state0,
      unc_reason: reason0,
    })
  }
  let sign = if x > 0.0 { 1.0 } else { -1.0 }
  let center = d_abs(x)
  let src : Map[String, Double] = Map([])
  for (k, v) in m.sources {
    let c = v * sign
    if !d_finite(c) {
      return Err("数值溢出:abs 的误差传播结果不是有限实数")
    }
    if c != 0.0 {
      src[k] = c
    }
  }
  let sigma = b_sources_sigma(src)
  if !d_finite(sigma) {
    return Err("数值溢出:abs 的不确定度不是有限实数")
  }
  let mut state = UncExact
  let mut reason = ""
  if m.unc_state == UncExact || m.unc_state == UncTracked {
    if sigma > 0.0 {
      state = UncTracked
    }
  } else {
    state = m.unc_state
    reason = m.unc_reason
  }
  Ok({
    center_canonical: center,
    sigma_canonical: sigma,
    unit: m.unit.copy(),
    sources: src,
    unc_state: state,
    unc_reason: reason,
  })
}

///|
/// ln：要求正无量纲；导数 1/x；结果无量纲。
pub fn m_ln(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "ln") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x <= 0.0 {
    return Err("定义域错误:ln 的参数必须为正数")
  }
  let center = d_ln(x)
  let deriv = 1.0 / x
  m_unary_dimless(m, "ln", center, deriv)
}

///|
/// exp：要求无量纲；导数 exp(x)；结果无量纲。
pub fn m_exp(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "exp") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let center = d_exp(x)
  if !d_finite(center) {
    return Err("数值溢出:exp 的结果不是有限实数")
  }
  m_unary_dimless(m, "exp", center, center)
}

///|
/// tan：无量纲；cos(x) 近 0 视为极点（无定义/导数发散）明确报错。
pub fn m_tan(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "tan") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let c = trig_cos(x)
  let s = trig_sin(x)
  if d_abs(c) <= trig_tan_pole_eps {
    return Err(
      "定义域错误:tan 在 π/2 + kπ 处无定义(或不可导),无法传播不确定度",
    )
  }
  let deriv = 1.0 / (c * c)
  m_unary_dimless(m, "tan", s / c, deriv)
}

///|
/// asin：定义域 [-1,1]；边界 ±1 处导数发散，存在不确定度时明确报错；
/// 无不确定度（精确值）时允许取边界值。
pub fn m_asin(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "asin") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x < -1.0 || x > 1.0 {
    return Err("定义域错误:asin 的参数必须在 [-1,1] 内")
  }
  let center = d_asin(x)
  if d_abs(x) == 1.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:asin 在 ±1 边界处导数发散,无法传播不确定度;请检查测量值",
      )
    }
    let empty : Map[String, Double] = Map([])
    let (state, reason) = b_state_single(m, 0.0)
    return Ok(b_measure_new(center, 0.0, [], empty, state, reason))
  }
  let deriv = 1.0 / d_sqrt(1.0 - x * x)
  m_unary_dimless(m, "asin", center, deriv)
}

///|
/// acos：定义域 [-1,1]；边界奇异性同 asin；导数 -1/sqrt(1-x^2)。
pub fn m_acos(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "acos") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  if x < -1.0 || x > 1.0 {
    return Err("定义域错误:acos 的参数必须在 [-1,1] 内")
  }
  let center = d_acos(x)
  if d_abs(x) == 1.0 {
    if m.sigma_canonical > 0.0 {
      return Err(
        "定义域错误:acos 在 ±1 边界处导数发散,无法传播不确定度;请检查测量值",
      )
    }
    let empty : Map[String, Double] = Map([])
    let (state, reason) = b_state_single(m, 0.0)
    return Ok(b_measure_new(center, 0.0, [], empty, state, reason))
  }
  let deriv = -1.0 / d_sqrt(1.0 - x * x)
  m_unary_dimless(m, "acos", center, deriv)
}

///|
/// atan：全实数定义；导数 1/(1+x²)；结果无量纲弧度。
pub fn m_atan(m : Measure) -> Result[Measure, String] {
  match m_require_dimless(m, "atan") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  let x = m.center_canonical
  let center = d_atan(x)
  let deriv = 1.0 / (1.0 + x * x)
  m_unary_dimless(m, "atan", center, deriv)
}

///|
/// 极值并列时，两组测量量的"误差来源指纹"是否不同（用于 min/max 的明确提示）。
/// 只比较非零贡献的源键；没有不确定度的测量量视为无误差来源（两零误差项并列无需报错）。
pub fn m_sources_fingerprint(m : Measure) -> String {
  let keys : Array[String] = []
  for (k, v) in m.sources {
    if v != 0.0 {
      keys.push(k)
    }
  }
  keys.sort()
  keys.join("|")
}
///|
/// 去除不确定度的精确副本:保留显示单位,中心值不变,sigma=0/无来源/Exact。
/// 供内省 val[x] 使用,不产生新误差源。
pub fn m_val_exact(m : Measure) -> Measure {
  b_measure_new(
    m.center_canonical,
    0.0,
    m.unit.copy(),
    Map([]),
    UncExact,
    "",
  )
}

///|
/// 标准不确定度作为独立精确量(保留物理单位,不再附带新的不确定度)。
pub fn m_unc_exact(m : Measure) -> Measure {
  b_measure_new(
    m.sigma_canonical,
    0.0,
    m.unit.copy(),
    Map([]),
    UncExact,
    "",
  )
}

///|
/// 由规范单位中心值 + 显示单位构造精确量(用于 cov/来源贡献等内省结果)。
pub fn m_exact_canonical(
  center_canonical : Double,
  atoms : Array[UnitAtom],
) -> Result[Measure, String] {
  if !center_canonical.is_finite() {
    return Err("数值溢出:结果不是有限实数")
  }
  let folded = b_fold_if_dimensionless(b_normalize_atoms(atoms))
  match unit_factor_ext(folded) {
    Err(e) => Err(e)
    Ok(f) =>
      if !(f.is_finite() && f > 0.0) {
        Err("单位换算倍率无效")
      } else {
        Ok(
          b_measure_new(
            center_canonical,
            0.0,
            folded,
            Map([]),
            UncExact,
            "",
          ),
        )
      }
  }
}
///|
/// 由规范中心值、显示单位与来源贡献表直接构造测量量(用于梯形积分等
/// 线性组合的 O(n) 累加;不复制中间 Map,不丢来源协方差)。
pub fn m_make_canonical(
  center_canonical : Double,
  atoms : Array[UnitAtom],
  sources : Map[String, Double],
) -> Result[Measure, String] {
  if !center_canonical.is_finite() {
    return Err("数值溢出:结果不是有限实数")
  }
  let folded = b_fold_if_dimensionless(b_normalize_atoms(atoms))
  match unit_factor_ext(folded) {
    Err(e) => Err(e)
    Ok(f) =>
      if !(f.is_finite() && f > 0.0) {
        Err("单位换算倍率无效")
      } else {
        b_drop_zero_sources(sources)
        let sigma = b_sources_sigma(sources)
        if !sigma.is_finite() {
          return Err("数值溢出:不确定度不是有限实数")
        }
        let (state, reason) = if sigma > 0.0 {
          (UncTracked, "")
        } else {
          (UncExact, "")
        }
        Ok(b_measure_new(center_canonical, sigma, folded, sources, state, reason))
      }
  }
}
