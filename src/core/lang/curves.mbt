// R2.1 连续曲线:plot / curve / UI overlay 的采样与图表数值模型(Agent A: core-figure)。
// 设计要点见 docs/R2.1-CONTRACT.md §4–§5:
//  - 区间内按实数自适应采样(初始 32 段均匀网格 + 最坏优先二分),不是只取迭代器离散值;
//  - 无效样本/疑似极点断线,不跨断点连线,不输出 NaN/Inf;
//  - 单位:采样参数按参数域显示单位绑定;纵轴取首个有效值的单位,同量纲自动换算;
//  - 采样选项(容差/上限/缩放窗口)来自 r2_current_options(ctx);缩放只影响输出 segments,
//    domain_* 与 auto_* 始终按完整参数域计算。
// 说明:curve 派生图按主代理裁决只继承目标的参数/定义域/单位/散点与旧标量字段,
// 不复制目标的 curves(含 UI overlay 曲线);curves 只含本次 curve[...] 的表达式。

// ======================= 小工具 =======================

///|
fn fg_min_d(a : Double, b : Double) -> Double {
  if a < b {
    a
  } else {
    b
  }
}

///|
fn fg_max_d(a : Double, b : Double) -> Double {
  if a > b {
    a
  } else {
    b
  }
}

///|
fn fg_sign_flip(a : Double, b : Double) -> Bool {
  (a < 0.0 && b > 0.0) || (a > 0.0 && b < 0.0)
}

///|
/// 合法颜色:#rrggbb(6 位十六进制,大小写均可)。
fn fg_valid_color(s : String) -> Bool {
  if s.length() != 7 {
    return false
  }
  if s[0].to_int() != 0x23 {
    return false
  }
  for i in 1..<7 {
    let c = s[i].to_int()
    if !((c >= 0x30 && c <= 0x39) ||
      (c >= 0x41 && c <= 0x46) ||
      (c >= 0x61 && c <= 0x66)) {
      return false
    }
  }
  true
}

///|
fn fg_valid_style(s : String) -> Bool {
  s == "solid" || s == "dashed" || s == "dotted"
}

///|
fn fg_palette_color(idx : Int) -> String {
  let p = r2_curve_palette()
  if p.length() == 0 {
    return "#1f6feb"
  }
  let n = p.length()
  let mut i = idx % n
  if i < 0 {
    i = i + n
  }
  p[i]
}

///|
/// 把单位显示串(如 "m"、"cm"、"m/s^2"、"1/s")解析回单位原子。
/// unit_display 对纯负幂写成 "1/s",parse_unit_atoms 不接受前导 1,这里单独处理。
fn fg_atoms_from_unit(unit : String) -> Array[UnitAtom] {
  let u = r2_trim(unit)
  if u == "" || u == "1" {
    return []
  }
  if u.length() >= 2 && u[0].to_int() == 0x31 && u[1].to_int() == 0x2F {
    let rest = u[2:].to_owned()
    match parse_unit_atoms(rest) {
      Ok(a) => {
        let out : Array[UnitAtom] = []
        for x in a {
          out.push({ name: x.name, power: -x.power })
        }
        out
      }
      Err(_) => []
    }
  } else {
    match parse_unit_atoms(u) {
      Ok(a) => a
      Err(_) => []
    }
  }
}

///|
fn fg_unit_factor_from_text(unit : String) -> Double {
  let atoms = fg_atoms_from_unit(unit)
  match unit_factor(atoms) {
    Ok(f) =>
      if f > 0.0 && f.is_finite() {
        f
      } else {
        1.0
      }
    Err(_) => 1.0
  }
}

///|
fn fg_unit_dim_from_text(unit : String) -> String {
  let atoms = fg_atoms_from_unit(unit)
  match unit_dim_key(atoms) {
    Ok(k) => k
    Err(_) => ""
  }
}

///|
/// 仅把有限值并入范围累加器(绝不把 NaN/Inf 写进 auto_* / 坐标)。
fn fg_range_add_finite(r : R2Range, v : Double) -> Unit {
  if d_finite(v) {
    r2_range_add(r, v)
  }
}

///|
fn fg_add_opt_range(r : R2Range, v : Double?) -> Unit {
  match v {
    Some(x) => fg_range_add_finite(r, x)
    None => ()
  }
}

// ======================= 参数域 =======================

///|
/// 一次采样的参数域(lo/hi 处于 domain_unit 显示坐标;尚未换算到横轴单位)。
///   state: "ok" | "empty" | "single" | "nonfinite" | "invalid"
priv struct FgDomain {
  param : String
  lo : Double?
  hi : Double?
  unit : String
  atoms : Array[UnitAtom]
  factor : Double
  dim : String
  state : String
  code : String
  reason : String
}

///|
/// 从选集行收集实际参数值域:
///  - 表格行:定义域列 DSUnselected 的行不算入域(其余行,含纵轴缺测,都算);
///  - 数组/范围/筛选结果:r2_collect_rows 已执行筛选,按实际值 min/max;
///  - 倒序/乱序/重复值均可;单位先统一到首个有效参数值的显示单位。
///  - 不修改行/点,仅计算 domain_*。
fn fg_domain_from_rows(rows : Array[R2Row], param : String) -> FgDomain {
  let range = r2_range_new()
  let mut have = false
  let mut unit = ""
  let mut atoms : Array[UnitAtom] = []
  let mut factor = 1.0
  let mut first_dim = ""
  let mut bad_code = ""
  let mut bad_reason = ""
  let mut nonfinite = false
  for row in rows {
    let mut skip = false
    match row.table {
      Some(t) =>
        if row.row_index >= 0 && t.columns.length() > 0 {
          let dc = t.columns[0]
          if row.row_index < dc.cells.length() {
            match dc.cells[row.row_index].state {
              DSUnselected => skip = true
              _ => ()
            }
          }
        }
      None => ()
    }
    if skip {
      continue
    }
    let v = row.value
    let is_num = match v {
      VInt(_) | VReal(_) | VMeasure(_) => true
      _ => false
    }
    if !is_num {
      if bad_code == "" {
        bad_code = "params"
        bad_reason = "参数值必须是数值或测量量,得到 \{describe_value_kind(v)}(行键 \{row.key})"
      }
      continue
    }
    let dim = match r2_dim_of(v) {
      Some(k) => k
      None => {
        if bad_code == "" {
          bad_code = "dimension"
          bad_reason = "参数值的量纲无法识别(行键 \{row.key})"
        }
        continue
      }
    }
    if !have {
      have = true
      first_dim = dim
      match v {
        VMeasure(m) => {
          unit = r2_unit_of(v)
          atoms = m.unit.copy()
          factor = r2_unit_factor_of(v)
        }
        _ => {
          unit = ""
          atoms = []
          factor = 1.0
        }
      }
    } else if dim != first_dim {
      if bad_code == "" {
        bad_code = "dimension"
        bad_reason = "参数域量纲不一致:首个参数值为 \{r2_dim_label(first_dim)},而 \{param}=\{row.key} 为 \{r2_dim_label(dim)}"
      }
      continue
    }
    if bad_code != "" {
      continue
    }
    let converted = r2_axis_value(v, factor)
    if !d_finite(converted) {
      nonfinite = true
    } else {
      r2_range_add(range, converted)
    }
  }
  let mut state = "ok"
  let mut code = ""
  let mut reason = ""
  let mut lo : Double? = None
  let mut hi : Double? = None
  if bad_code != "" {
    state = "invalid"
    code = bad_code
    reason = bad_reason
  } else if !have {
    state = "empty"
    code = "domain"
    reason = "参数域为空:选集没有可用数值"
  } else if nonfinite {
    state = "nonfinite"
    code = "domain"
    reason = "参数域边界非有限,无法采样"
  } else {
    match (r2_range_min(range), r2_range_max(range)) {
      (Some(a), Some(b)) =>
        if a == b {
          state = "single"
          code = "domain"
          reason = "参数域只有单点 \{param}=\{r2_real_auto(a)},不能构成连续区间"
          lo = Some(a)
          hi = Some(b)
        } else if a > b {
          state = "nonfinite"
          code = "domain"
          reason = "参数域边界顺序异常,无法采样"
        } else {
          state = "ok"
          lo = Some(a)
          hi = Some(b)
        }
      _ => {
        state = "empty"
        code = "domain"
        reason = "参数域为空:选集没有可用数值"
      }
    }
  }
  {
    param,
    lo,
    hi,
    unit,
    atoms,
    factor,
    dim: first_dim,
    state,
    code,
    reason,
  }
}

///|
/// 参数域显示文本,如 "t in 0..4"、"t in 1..2 m";lo/hi 处于给定轴显示单位。
fn fg_domain_text(param : String, lo : Double, hi : Double, unit : String) -> String {
  let base = param + " in " + r2_real_auto(lo) + ".." + r2_real_auto(hi)
  if unit != "" {
    base + " " + unit
  } else {
    base
  }
}

///|
/// 文本入口的域错误(plot/curve 共用)。
fn fg_domain_diag(
  ctx : Ctx,
  span : Span,
  dom : FgDomain,
  what : String,
) -> Diagnostic {
  let code = if dom.code != "" { dom.code } else { "domain" }
  ctx_diag(
    ctx,
    code,
    span,
    "\{what} 不能绘制连续曲线:\{dom.reason}",
    "连续曲线需要有限、非空且至少含两个不同值的参数区间;空域/单点域/无穷边界/量纲不合都不能采样",
  )
}

///|
/// 由 curve_zoom 计算与参数域的交集(原始参数坐标,domain_unit 显示值)。
/// 窗口非有限/倒置/与域无交 → None(忽略 zoom,按完整域采样)。
fn fg_zoom_for(
  options : RunOptions,
  cell : String,
  raw_lo : Double,
  raw_hi : Double,
  x_scale : Double,
) -> (Double, Double)? {
  match options.curve_zoom.get(cell) {
    Some(pair) => {
      let (zlo, zhi) = pair
      if d_finite(zlo) &&
        d_finite(zhi) &&
        zhi > zlo &&
        d_finite(x_scale) &&
        x_scale > 0.0 {
        let a = zlo / x_scale
        let b = zhi / x_scale
        let lo = fg_max_d(raw_lo, a)
        let hi = fg_min_d(raw_hi, b)
        if d_finite(lo) && d_finite(hi) && hi > lo {
          Some((lo, hi))
        } else {
          None
        }
      } else {
        None
      }
    }
    None => None
  }
}

// ======================= 选集 / 表达式列表 =======================

///|
/// 解析 plot 的选集:`变量 in 集合` 或已定义迭代器;返回(迭代变量名, 行)。
fn fg_resolve_iter(
  ctx : Ctx,
  sel : Expr,
  scope : Map[String, Value],
  what : String,
) -> Result[(String, Array[R2Row]), Diagnostic] {
  let core = strip_group(sel)
  let sspan = span_of(sel)
  match core {
    EIter(name, coll, _) => {
      if !r2_is_ident(name) {
        return Err(
          ctx_diag(
            ctx,
            "syntax",
            sspan,
            "\{what} 选集的迭代变量名不合法:「\{name}」",
            "示例:plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]",
          ),
        )
      }
      let coll_expr = strip_group(coll)
      let rows = match r2_collect_rows(ctx, coll_expr, scope, what + " 选集") {
        Err(d) => return Err(d)
        Ok(rs) => rs
      }
      Ok((name, rows))
    }
    EVar(vn, _) => {
      let _ = vn
      let v = match eval_expr(ctx, core, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match v {
        VIter(it) => {
          if it.name == "" {
            return Err(
              ctx_diag(
                ctx,
                "params",
                sspan,
                "\{what} 的迭代器缺少迭代变量名",
                "先写 it = t in 0..4,再写 plot[f[t], it]",
              ),
            )
          }
          let rows = match r2_rows_from_collection(ctx, v, sspan, what + " 选集") {
            Err(d) => return Err(d)
            Ok(rs) => rs
          }
          Ok((it.name, rows))
        }
        _ =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              sspan,
              "\{what} 的选集必须写成 `变量 in 集合`(如 `t in 0..4`)或已定义的迭代器,得到 \{value_kind(v)}",
              "示例:plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]",
            ),
          )
      }
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          sspan,
          "\{what} 的选集必须写成 `变量 in 集合`,例如 `t in 0..4`、`t in {0, 0.3, 1.4, 3.14}`",
          "选集支持范围、数组、迭代器、筛选结果或表格",
        ),
      )
  }
}

// ======================= 单点求值与纵轴 =======================

///|
/// 图表的纵轴状态:首次有效值决定 unit/dim/factor;之后同量纲换算,异量纲报错。
priv struct FgAxis {
  mut decided : Bool
  mut unit : String
  mut dim : String
  mut factor : Double
}

///|
priv enum FgOne {
  FgOk(Double) // 已换算到图纵轴显示单位的 y
  FgInvalid(String) // 该样本无效(domain/limit/非有限),断线;detail 为原因
  FgFatal(Diagnostic) // 文本入口需报错的表达式错误/量纲不合/非数值结果
}

///|
/// 把原值换算到纵轴:首次有效值定轴;同量纲不同单位按 axis.factor 换算。
fn fg_apply_value(
  ctx : Ctx,
  expr : Expr,
  expr_text : String,
  canonical : Double,
  unit : String,
  dim : String,
  factor : Double,
  axis : FgAxis,
) -> FgOne {
  if !axis.decided {
    axis.decided = true
    axis.unit = unit
    axis.dim = dim
    axis.factor = factor
  } else if axis.dim != dim {
    return FgFatal(
      ctx_diag(
        ctx,
        "dimension",
        span_of(expr),
        "曲线「\{expr_text}」纵轴量纲 \{r2_dim_label(dim)} 与图纵轴 \{r2_dim_label(axis.dim)} 不一致",
        "同一图上的曲线与散点必须使用同一量纲;同量纲不同单位会自动换算到图纵轴单位",
      ),
    )
  }
  let f = if axis.factor > 0.0 && axis.factor.is_finite() {
    axis.factor
  } else {
    1.0
  }
  let y = canonical / f
  if !d_finite(y) {
    return FgInvalid("结果非有限")
  }
  FgOk(y)
}

///|
/// 在参数值 t(domain_unit 显示坐标)处求一个纵轴表达式。
fn fg_eval_at(
  ctx : Ctx,
  expr : Expr,
  expr_text : String,
  param : String,
  param_atoms : Array[UnitAtom],
  scope : Map[String, Value],
  t : Double,
  axis : FgAxis,
) -> FgOne {
  let pv : Value = if param_atoms.length() == 0 {
    VReal(t)
  } else {
    match measure_make_plain(t, param_atoms, "r21:curve") {
      Ok(m) => VMeasure(m)
      Err(_) => return FgInvalid("参数值换算失败")
    }
  }
  let sc = r2_scope_with(scope, param, pv)
  let v = match eval_expr(ctx, expr, sc) {
    Err(d) =>
      if d.code == "domain" || d.code == "limit" {
        return FgInvalid(d.message)
      } else {
        return FgFatal(r2_prefix_diag(d, "曲线「\{expr_text}」: ", ""))
      }
    Ok(v) => v
  }
  match v {
    VInt(i) => fg_apply_value(ctx, expr, expr_text, i.to_double(), "", "", 1.0, axis)
    VReal(d) =>
      if !d_finite(d) {
        FgInvalid("结果非有限")
      } else {
        fg_apply_value(ctx, expr, expr_text, d, "", "", 1.0, axis)
      }
    VMeasure(m) => {
      let dim = match r2_dim_of(v) {
        Some(k) => k
        None =>
          return FgFatal(
            ctx_diag(
              ctx,
              "dimension",
              span_of(expr),
              "曲线「\{expr_text}」纵轴量纲无法识别",
              "",
            ),
          )
      }
      let unit = r2_unit_of(v)
      let factor = r2_unit_factor_of(v)
      let disp = r2_axis_value(v, factor)
      if !d_finite(disp) {
        return FgInvalid("结果非有限")
      }
      fg_apply_value(
        ctx,
        expr,
        expr_text,
        m.center_canonical,
        unit,
        dim,
        factor,
        axis,
      )
    }
    other =>
      FgFatal(
        ctx_diag(
          ctx,
          "params",
          span_of(expr),
          "曲线「\{expr_text}」纵轴必须是单个数值或测量量,得到 \{describe_value_kind(other)}",
          "连续曲线的每个参数值只能对应一个可绘实数或测量中心值;不能返回数组、表格、布尔、缺测、公式或解集",
        ),
      )
  }
}

// ======================= 自适应采样 =======================

///|
/// 一个参数采样点:t 为 domain_unit 显示坐标,x 已换算到横轴显示单位,y 已换算到纵轴显示单位。
priv struct FgSample {
  t : Double
  x : Double
  y : Double
  ok : Bool
  pole : Bool
  detail : String
}

///|
/// 待细化区间:样本下标 li/ri 与优先级 sev(线性插值误差 / 允许误差;>1 需细化)。
priv struct FgInterval {
  li : Int
  ri : Int
  sev : Double
}

///|
priv struct FgRangeResult {
  segments : Array[CurveSegment]
  breaks : Array[String]
  y_min : Double?
  y_max : Double?
  sample_count : Int32
  valid_count : Int32
}

///|
fn fg_sample_of(
  t : Double,
  x_scale : Double,
  y : Double,
  ok : Bool,
  pole : Bool,
  detail : String,
) -> FgSample {
  let x = t * x_scale
  if d_finite(x) {
    { t, x, y, ok, pole, detail }
  } else {
    {
      t,
      x: t,
      y,
      ok: false,
      pole,
      detail: if detail == "" {
        "横坐标超出可表示范围"
      } else {
        detail
      },
    }
  }
}

///|
fn fg_mark_pole(s : FgSample) -> FgSample {
  { t: s.t, x: s.x, y: s.y, ok: false, pole: true, detail: "" }
}

///|
/// 中点明确时的误差严重度:mid 是区间 [t0,t1] 在 t 上的中点,ym 为其真实值。
/// 线性插值 = (y0+y1)/2;允许误差 = tol × (1 + max(|y0|,|y1|,|ym|))。
/// inf/NaN 误差视为需要继续细化(1e300)。
fn fg_severity(y0 : Double, y1 : Double, ym : Double, tol : Double) -> Double {
  let interp = y0 * 0.5 + y1 * 0.5
  let err = d_abs(ym - interp)
  let scale = fg_max_d(fg_max_d(d_abs(y0), d_abs(y1)), d_abs(ym))
  let allowed = tol * (1.0 + scale)
  if err.is_nan() {
    return 1.0e300
  }
  if allowed > 0.0 && allowed.is_finite() {
    let sev = err / allowed
    if sev.is_nan() || !sev.is_finite() {
      1.0e300
    } else {
      sev
    }
  } else if err > 0.0 || !err.is_finite() {
    1.0e300
  } else {
    0.0
  }
}

///|
fn fg_break_pole(param : String, x : Double) -> String {
  "在 \{param}≈\{r2_real_auto(x)} 附近疑似极点,已断线"
}

///|
fn fg_break_invalid(param : String, x : Double, detail : String) -> String {
  "在 \{param}≈\{r2_real_auto(x)} 附近疑似极点/无效点（\{detail}）,已断线"
}

///|
fn fg_break_budget(budget : Int) -> String {
  "达到采样上限 \{budget},已停止细化"
}

///|
/// 在一个区间 [raw_lo, raw_hi] 上自适应采样单个表达式。
///  - 初始 32 段均匀网格(预算不足时减少段数,至少含端点);
///  - 每个可行区间先求中点,线性插值误差超过 tol 的区间按"最坏优先"继续二分;
///  - 无效样本/非有限/疑似极点断线;断点邻域极端值截断;
///  - 达到 max_samples 后停止细化并记录 warning break(绝不超出预算);
///  - 返回按 x 排序后的 segments、breaks、y 范围与输出采样数。
fn fg_sample_range(
  ctx : Ctx,
  expr : Expr,
  expr_text : String,
  param : String,
  param_atoms : Array[UnitAtom],
  scope : Map[String, Value],
  raw_lo : Double,
  raw_hi : Double,
  x_scale : Double,
  axis : FgAxis,
  tol : Double,
  max_samples : Int32,
) -> Result[FgRangeResult, Diagnostic] {
  let budget : Int = if max_samples < 2 { 2 } else { max_samples.to_int() }
  let mut nseg = 32
  if budget - 1 < nseg {
    nseg = budget - 1
  }
  if nseg < 1 {
    nseg = 1
  }
  let samples : Array[FgSample] = []
  let mut evaluated = 0
  for i in 0..<=nseg {
    let t = if i == 0 {
      raw_lo
    } else if i == nseg {
      raw_hi
    } else {
      let frac = i.to_double() / nseg.to_double()
      raw_lo * (1.0 - frac) + raw_hi * frac
    }
    let one = fg_eval_at(ctx, expr, expr_text, param, param_atoms, scope, t, axis)
    evaluated += 1
    match one {
      FgFatal(d) => return Err(d)
      FgInvalid(detail) =>
        samples.push(fg_sample_of(t, x_scale, 0.0, false, false, detail))
      FgOk(y) => samples.push(fg_sample_of(t, x_scale, y, true, false, ""))
    }
  }
  let n0 = nseg + 1
  // 稳健尺度 = 有效初始样本 |y| 的中位数;用于极点/极端值阈值。
  let abs_vals : Array[Double] = []
  for i in 0..<n0 {
    if samples[i].ok {
      abs_vals.push(d_abs(samples[i].y))
    }
  }
  abs_vals.sort_by(fn(a, b) -> Int32 {
    if a < b {
      -1
    } else if a > b {
      1
    } else {
      0
    }
  })
  let scale = if abs_vals.length() > 0 {
    abs_vals[abs_vals.length() / 2]
  } else {
    0.0
  }
  let bulk = if scale > 0.000000000001 { scale } else { 0.000000000001 }
  let big = fg_max_d(1000000.0, 100000.0 * scale)
  let trim_limit = 20.0 * bulk
  let pole_pairs : Array[(Double, Double)] = []
  let pending : Array[FgInterval] = []
  // 初始网格:跨符号突变的区间视为疑似极点,不细化、断线;其余可行区间先求中点。
  for i in 0..<nseg {
    if samples[i].ok && samples[i + 1].ok {
      let y0 = samples[i].y
      let y1 = samples[i + 1].y
      let jump = d_abs(y1 - y0)
      if fg_sign_flip(y0, y1) && jump > 20.0 * bulk {
        pole_pairs.push((samples[i].t, samples[i + 1].t))
      } else {
        let mid = samples[i].t * 0.5 + samples[i + 1].t * 0.5
        if mid > samples[i].t && mid < samples[i + 1].t {
          pending.push({ li: i, ri: i + 1, sev: 1.0e300 })
        }
      }
    }
  }
  let mut budget_hit = false
  while pending.length() > 0 {
    if evaluated >= budget {
      budget_hit = true
      break
    }
    // 最坏优先;并列取靠前,保证确定性。
    let mut pick = 0
    for j in 1..<pending.length() {
      if pending[j].sev > pending[pick].sev {
        pick = j
      }
    }
    let itv = pending[pick]
    pending[pick] = pending[pending.length() - 1]
    let _ = pending.pop()
    let s0 = samples[itv.li]
    let s1 = samples[itv.ri]
    let mid = s0.t * 0.5 + s1.t * 0.5
    if !(mid > s0.t && mid < s1.t) {
      continue
    }
    let one = fg_eval_at(ctx, expr, expr_text, param, param_atoms, scope, mid, axis)
    evaluated += 1
    match one {
      FgFatal(d) => return Err(d)
      FgInvalid(detail) =>
        samples.push(fg_sample_of(mid, x_scale, 0.0, false, false, detail))
      FgOk(ym) => {
        let y0 = s0.y
        let y1 = s1.y
        let aym = d_abs(ym)
        let base = fg_max_d(fg_max_d(d_abs(y0), d_abs(y1)), bulk)
        let is_pole = aym > big &&
          (fg_sign_flip(y0, ym) || fg_sign_flip(y1, ym) || aym > 8.0 * base)
        if is_pole {
          samples.push(fg_sample_of(mid, x_scale, 0.0, false, true, ""))
        } else {
          let ni = samples.length()
          samples.push(fg_sample_of(mid, x_scale, ym, true, false, ""))
          let sev = fg_severity(y0, y1, ym, tol)
          if sev > 1.0 {
            // 子区间按父区间误差 / 4 估计优先级;弹出入队后仍以真实中点误差判定是否继续。
            let child_sev = sev * 0.25
            pending.push({ li: itv.li, ri: ni, sev: child_sev })
            pending.push({ li: ni, ri: itv.ri, sev: child_sev })
          }
        }
      }
    }
  }
  // 排序 + 断点邻域极端值截断(避免极点附近少量样本毁掉自动范围)。
  let ordered = samples.copy()
  ordered.sort_by(fn(a, b) -> Int32 {
    if a.t < b.t {
      -1
    } else if a.t > b.t {
      1
    } else {
      0
    }
  })
  let mut rounds = 0
  while rounds < 8 {
    let mut changed = false
    for i in 0..<ordered.length() {
      if ordered[i].ok && d_abs(ordered[i].y) > trim_limit {
        let mut touches = (i > 0 && !ordered[i - 1].ok) ||
          (i + 1 < ordered.length() && !ordered[i + 1].ok)
        if !touches {
          for pp in pole_pairs {
            if pp.0 == ordered[i].t || pp.1 == ordered[i].t {
              touches = true
              break
            }
          }
        }
        if touches {
          ordered[i] = fg_mark_pole(ordered[i])
          changed = true
        }
      }
    }
    if !changed {
      break
    }
    rounds += 1
  }
  // 分段:无效点/极点区间处断开;每段至少 2 点。
  let segs : Array[CurveSegment] = []
  let mut cur : Array[CurvePoint] = []
  let mut prev_t = 0.0
  let mut have_prev = false
  for s in ordered {
    if !s.ok {
      if cur.length() >= 2 {
        segs.push({ points: cur })
      }
      cur = []
      have_prev = false
      continue
    }
    if cur.length() > 0 && have_prev {
      let mut blocked = false
      for pp in pole_pairs {
        if pp.0 == prev_t && pp.1 == s.t {
          blocked = true
          break
        }
      }
      if blocked {
        if cur.length() >= 2 {
          segs.push({ points: cur })
        }
        cur = []
      }
    }
    cur.push({ x: s.x, y: s.y })
    prev_t = s.t
    have_prev = true
  }
  if cur.length() >= 2 {
    segs.push({ points: cur })
  }
  // 断线原因(按 x 排序、去重);达到采样上限时追加 warning。
  let bpts : Array[(Double, String)] = []
  let mut valid_count = 0
  for s in ordered {
    if s.ok {
      valid_count += 1
    } else {
      let msg = if s.pole {
        fg_break_pole(param, s.x)
      } else {
        fg_break_invalid(param, s.x, s.detail)
      }
      bpts.push((s.x, msg))
    }
  }
  for pp in pole_pairs {
    let mt = pp.0 * 0.5 + pp.1 * 0.5
    let mx = mt * x_scale
    if d_finite(mx) {
      bpts.push((mx, fg_break_pole(param, mx)))
    }
  }
  bpts.sort_by(fn(a, b) -> Int32 {
    if a.0 < b.0 {
      -1
    } else if a.0 > b.0 {
      1
    } else {
      0
    }
  })
  let breaks : Array[String] = []
  for p in bpts {
    if !breaks.contains(p.1) {
      breaks.push(p.1)
    }
  }
  if budget_hit {
    let msg = fg_break_budget(budget)
    if !breaks.contains(msg) {
      breaks.push(msg)
    }
  }
  let mut sample_count = 0
  let mut ymin : Double? = None
  let mut ymax : Double? = None
  for seg in segs {
    for p in seg.points {
      sample_count += 1
      match ymin {
        None => ymin = Some(p.y)
        Some(v) =>
          if p.y < v {
            ymin = Some(p.y)
          }
      }
      match ymax {
        None => ymax = Some(p.y)
        Some(v) =>
          if p.y > v {
            ymax = Some(p.y)
          }
      }
    }
  }
  Ok({
    segments: segs,
    breaks,
    y_min: ymin,
    y_max: ymax,
    sample_count,
    valid_count,
  })
}

///|
/// 采样容差:非有限/负值回退默认;允许 0(只接受精确线性,直到预算上限)。
fn fg_sampling_tol(options : SamplingOptions) -> Double {
  let t = options.tolerance
  if t.is_finite() && t >= 0.0 {
    t
  } else {
    r2_sampling_tolerance()
  }
}

// ======================= 单曲线采样计划(含缩放窗口) =======================

///|
/// 一条曲线(expr)的完整采样结果:输出 segments 用窗口/全完整域;full_y 始终来自完整域。
priv struct FgCurveOutcome {
  state : String
  reason : String
  segments : Array[CurveSegment]
  sample_count : Int32
  breaks : Array[String]
  full_y_min : Double?
  full_y_max : Double?
}

///|
/// 输出窗口为空时的原因文本。
fn fg_empty_reason(scope_word : String, valid_count : Int32) -> String {
  if valid_count == 0 {
    "\{scope_word}内没有有效采样点(求值均为除零/定义域外或非有限)"
  } else {
    "\{scope_word}内没有至少两个连续的有效采样点,无法成线(断点过密或采样上限过小)"
  }
}

///|
fn fg_outcome_ok(
  res : FgRangeResult,
  full_y_min : Double?,
  full_y_max : Double?,
) -> FgCurveOutcome {
  if res.segments.length() > 0 {
    let reason = if res.breaks.length() > 0 {
      res.breaks.join("；")
    } else {
      ""
    }
    {
      state: "ok",
      reason,
      segments: res.segments,
      sample_count: res.sample_count,
      breaks: res.breaks,
      full_y_min,
      full_y_max,
    }
  } else {
    {
      state: "empty",
      reason: fg_empty_reason("参数域", res.valid_count),
      segments: [],
      sample_count: 0,
      breaks: res.breaks,
      full_y_min,
      full_y_max,
    }
  }
}

///|
/// 对一条纵轴表达式执行完整域采样;若有效 zoom 窗口存在:
///  - 完整域按正常容差采样(用于 auto_y、错误分类、定纵轴单位);
///  - 窗口内按 tol/100 细化,输出 segments/breaks/sample_count 仅取窗口;
///  - 窗口内无有效点 → state "empty"(auto 仍按完整域);domain_* 不变。
fn fg_sample_plan(
  ctx : Ctx,
  expr : Expr,
  expr_text : String,
  param : String,
  param_atoms : Array[UnitAtom],
  scope : Map[String, Value],
  raw_lo : Double,
  raw_hi : Double,
  x_scale : Double,
  axis : FgAxis,
  options : RunOptions,
  zoom : (Double, Double)?,
) -> Result[FgCurveOutcome, Diagnostic] {
  let tol0 = fg_sampling_tol(options.sampling)
  let budget = options.sampling.max_samples
  match zoom {
    Some(pair) => {
      let (wlo, whi) = pair
      let full = match fg_sample_range(
        ctx, expr, expr_text, param, param_atoms, scope, raw_lo, raw_hi,
        x_scale, axis, tol0, budget,
      ) {
        Err(d) => return Err(d)
        Ok(r) => r
      }
      let full_lo = full.y_min
      let full_hi = full.y_max
      if full.segments.length() == 0 {
        return Ok(
          {
            state: "empty",
            reason: fg_empty_reason("参数域", full.valid_count),
            segments: [],
            sample_count: 0,
            breaks: full.breaks,
            full_y_min: full_lo,
            full_y_max: full_hi,
          },
        )
      }
      let tolz = if tol0 > 0.0 { tol0 / 100.0 } else { 0.0 }
      let win = match fg_sample_range(
        ctx, expr, expr_text, param, param_atoms, scope, wlo, whi, x_scale,
        axis, tolz, budget,
      ) {
        Err(d) => return Err(d)
        Ok(r) => r
      }
      let breaks = win.breaks.copy()
      for b in full.breaks {
        if b.contains("达到采样上限") && !breaks.contains(b) {
          breaks.push(b)
        }
      }
      if win.segments.length() > 0 {
        Ok(
          {
            state: "ok",
            reason: if breaks.length() > 0 { breaks.join("；") } else { "" },
            segments: win.segments,
            sample_count: win.sample_count,
            breaks,
            full_y_min: full_lo,
            full_y_max: full_hi,
          },
        )
      } else {
        Ok(
          {
            state: "empty",
            reason: fg_empty_reason("缩放窗口", win.valid_count),
            segments: [],
            sample_count: 0,
            breaks,
            full_y_min: full_lo,
            full_y_max: full_hi,
          },
        )
      }
    }
    None => {
      let res = match fg_sample_range(
        ctx, expr, expr_text, param, param_atoms, scope, raw_lo, raw_hi,
        x_scale, axis, tol0, budget,
      ) {
        Err(d) => return Err(d)
        Ok(r) => r
      }
      let ymn = res.y_min
      let ymx = res.y_max
      Ok(fg_outcome_ok(res, ymn, ymx))
    }
  }
}

// ======================= 图表采样上下文 =======================

///|
/// 从目标图提取 curve/overlay 采样所需的一切:参数、域、横纵轴单位、点与缩放窗口。
///   can_sample=false 时 code/pause_reason 给出文本诊断或 overlay paused 原因。
priv struct FgChartCtx {
  can_sample : Bool
  code : String
  pause_reason : String
  param : String
  param_atoms : Array[UnitAtom]
  domain_unit : String
  domain_factor : Double
  raw_lo : Double
  raw_hi : Double
  x_unit : String
  x_factor : Double
  x_scale : Double
  y_unit : String
  y_dim : String
  y_factor : Double
  y_decided : Bool
  zoom : (Double, Double)?
  zoom_x : (Double, Double)?
}

///|
fn fg_pause_ctx(
  chart : ChartData,
  code : String,
  reason : String,
) -> FgChartCtx {
  {
    can_sample: false,
    code,
    pause_reason: reason,
    param: chart.x_param,
    param_atoms: [],
    domain_unit: chart.domain_unit,
    domain_factor: 1.0,
    raw_lo: 0.0,
    raw_hi: 1.0,
    x_unit: chart.x_unit,
    x_factor: 1.0,
    x_scale: 1.0,
    y_unit: chart.y_unit,
    y_dim: "",
    y_factor: 1.0,
    y_decided: false,
    zoom: None,
    zoom_x: None,
  }
}

///|
/// 目标图是否具备连续采样条件;域边界在横轴显示单位,采样在 domain_unit 坐标。
fn fg_chart_ctx(
  chart : ChartData,
  options : RunOptions,
  cell : String,
) -> FgChartCtx {
  if !chart.can_curve {
    let why = if chart.curve_reason != "" {
      chart.curve_reason
    } else {
      "横轴不是当前迭代参数的直接绑定,不能叠加连续函数"
    }
    return fg_pause_ctx(chart, "params", why)
  }
  let param = chart.x_param
  let (lo, hi) = match (chart.domain_lo, chart.domain_hi) {
    (Some(a), Some(b)) => (a, b)
    _ =>
      return fg_pause_ctx(
        chart,
        "domain",
        "目标图没有参数域(参数域为空),不能叠加连续函数",
      )
  }
  if !d_finite(lo) || !d_finite(hi) {
    return fg_pause_ctx(chart, "domain", "参数域边界非有限,不能叠加连续函数")
  }
  if lo == hi {
    return fg_pause_ctx(
      chart,
      "domain",
      "参数域只有单点 \{param}=\{r2_real_auto(lo)},不能叠加连续函数",
    )
  }
  if lo > hi {
    return fg_pause_ctx(chart, "domain", "参数域上下界颠倒,不能叠加连续函数")
  }
  let domain_unit = chart.domain_unit
  let atoms = fg_atoms_from_unit(domain_unit)
  let mut df = match unit_factor(atoms) {
    Ok(f) => f
    Err(_) => 1.0
  }
  if !(df > 0.0) || !df.is_finite() {
    df = 1.0
  }
  let points = chart.points
  let mut x_unit = ""
  let mut x_factor = 1.0
  let mut x_scale = 1.0
  let mut raw_lo = lo
  let mut raw_hi = hi
  if points.length() > 0 {
    x_unit = chart.x_unit
    x_factor = r2_unit_factor_of(points[0].x)
    if !(x_factor > 0.0) || !x_factor.is_finite() {
      x_factor = 1.0
    }
    x_scale = df / x_factor
    if !(x_scale > 0.0) || !x_scale.is_finite() {
      return fg_pause_ctx(chart, "dimension", "横轴单位无法换算,不能叠加连续函数")
    }
    raw_lo = lo / x_scale
    raw_hi = hi / x_scale
    if !d_finite(raw_lo) || !d_finite(raw_hi) || !(raw_hi > raw_lo) {
      return fg_pause_ctx(
        chart,
        "domain",
        "参数域边界无法换算到参数单位,不能叠加连续函数",
      )
    }
  } else {
    x_unit = domain_unit
    x_factor = df
    x_scale = 1.0
    raw_lo = lo
    raw_hi = hi
  }
  // 纵轴:散点存在 → 首点单位已定;plot/curve 无散点 → 由 y_unit 文本定轴;
  // 空散点且无曲线 → 未定,由首条有效曲线决定并写回 y_unit。
  let mut y_decided = false
  let mut y_unit = ""
  let mut y_dim = ""
  let mut y_factor = 1.0
  if points.length() > 0 {
    y_decided = true
    y_unit = chart.y_unit
    y_dim = match r2_dim_of(points[0].y) {
      Some(k) => k
      None => ""
    }
    y_factor = r2_unit_factor_of(points[0].y)
  } else if chart.chart_kind != "scatter" ||
    chart.y_unit != "" ||
    chart.curves.length() > 0 {
    y_decided = true
    y_unit = chart.y_unit
    y_dim = fg_unit_dim_from_text(y_unit)
    y_factor = fg_unit_factor_from_text(y_unit)
  }
  if !(y_factor > 0.0) || !y_factor.is_finite() {
    y_factor = 1.0
  }
  let zoom = fg_zoom_for(options, cell, raw_lo, raw_hi, x_scale)
  let zoom_x = match zoom {
    Some(pair) => {
      let (a, b) = pair
      Some((a * x_scale, b * x_scale))
    }
    None => None
  }
  {
    can_sample: true,
    code: "",
    pause_reason: "",
    param,
    param_atoms: atoms,
    domain_unit,
    domain_factor: df,
    raw_lo,
    raw_hi,
    x_unit,
    x_factor,
    x_scale,
    y_unit,
    y_dim,
    y_factor,
    y_decided,
    zoom,
    zoom_x,
  }
}

///|
fn fg_curve_data(
  id : String,
  name : String,
  expr : String,
  color : String,
  style : String,
  hidden : Bool,
  state : String,
  reason : String,
  param : String,
  domain_lo : Double?,
  domain_hi : Double?,
  domain_unit : String,
  unit : String,
  segments : Array[CurveSegment],
  sample_count : Int32,
  breaks : Array[String],
  legend : String,
) -> CurveData {
  {
    id,
    name,
    expr,
    color,
    style,
    hidden,
    state,
    reason,
    param,
    domain_lo,
    domain_hi,
    domain_unit,
    unit,
    segments,
    sample_count,
    breaks,
    legend,
  }
}

///|
fn fg_chart_with(
  chart : ChartData,
  curves : Array[CurveData],
  auto_x_min : Double?,
  auto_x_max : Double?,
  auto_y_min : Double?,
  auto_y_max : Double?,
  x_unit : String,
  y_unit : String,
  sampled_window_lo : Double?,
  sampled_window_hi : Double?,
) -> ChartData {
  {
    mode: chart.mode,
    title: chart.title,
    x_label: chart.x_label,
    y_label: chart.y_label,
    points: chart.points,
    skipped_count: chart.skipped_count,
    skipped_reason: chart.skipped_reason,
    x_unit,
    y_unit,
    x_expr: chart.x_expr,
    y_expr: chart.y_expr,
    selection: chart.selection,
    source: chart.source,
    skipped: chart.skipped,
    x_min: chart.x_min,
    x_max: chart.x_max,
    y_min: chart.y_min,
    y_max: chart.y_max,
    chart_kind: chart.chart_kind,
    x_param: chart.x_param,
    domain_lo: chart.domain_lo,
    domain_hi: chart.domain_hi,
    domain_unit: chart.domain_unit,
    domain_text: chart.domain_text,
    can_curve: chart.can_curve,
    curve_reason: chart.curve_reason,
    curves,
    auto_x_min,
    auto_x_max,
    auto_y_min,
    auto_y_max,
    sampled_window_lo,
    sampled_window_hi,
   fit: chart.fit,
   fitnl: chart.fitnl,
   spectrum: chart.spectrum,
  }
}

// ======================= plot =======================

///|
/// `plot[exprs, it]`:横轴直接是迭代参数本身,无散点。
/// 返回 VChart{chart_kind:"plot", mode:"plot", can_curve:true, curves:[…]}。
fn r2_eval_plot(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "plot 需要 2 个参数:纵轴表达式(一个或用花括号括起的多个)与选集,收到 \{args.length()} 个",
        "示例:plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}] 或 plot[t^2, t in 0..4]",
      ),
    )
  }
  let exprs : Array[Expr] = match strip_group(args[0]) {
    EArray(items, _) => items
    other => [other]
  }
  if exprs.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span_of(args[0]),
        "plot 至少需要一个纵轴表达式",
        "多个表达式写成 {e1, e2, …}",
      ),
    )
  }
  let resolved = match fg_resolve_iter(ctx, args[1], scope, "plot") {
    Err(d) => return Err(d)
    Ok(r) => r
  }
  let (var_name, rows) = resolved
  let dom = fg_domain_from_rows(rows, var_name)
  if dom.state != "ok" {
    return Err(fg_domain_diag(ctx, span_of(args[1]), dom, "plot"))
  }
  let raw_lo = match dom.lo {
    Some(v) => v
    None => return Err(fg_domain_diag(ctx, span_of(args[1]), dom, "plot"))
  }
  let raw_hi = match dom.hi {
    Some(v) => v
    None => return Err(fg_domain_diag(ctx, span_of(args[1]), dom, "plot"))
  }
  let options = r2_current_options(ctx)
  let zoom = fg_zoom_for(options, ctx.cell, raw_lo, raw_hi, 1.0)
  let axis : FgAxis = { decided: false, unit: "", dim: "", factor: 1.0 }
  let xs = r2_range_new()
  fg_range_add_finite(xs, raw_lo)
  fg_range_add_finite(xs, raw_hi)
  let ys = r2_range_new()
  let outcomes : Array[FgCurveOutcome] = []
  let texts : Array[String] = []
  for expr in exprs {
    let text = r2_expr_text(expr)
    let o = match fg_sample_plan(
      ctx, expr, text, var_name, dom.atoms, scope, raw_lo, raw_hi, 1.0, axis,
      options, zoom,
    ) {
      Err(d) => return Err(d)
      Ok(o) => o
    }
    texts.push(text)
    outcomes.push(o)
    fg_add_opt_range(ys, o.full_y_min)
    fg_add_opt_range(ys, o.full_y_max)
  }
  let y_unit = if axis.decided { axis.unit } else { "" }
  let curves : Array[CurveData] = []
  for i, o in outcomes {
    let text = texts[i]
    let color = fg_palette_color(i)
    curves.push(
      fg_curve_data(
        ctx.cell + ":plot:" + i.to_string(),
        text,
        text,
        color,
        "solid",
        false,
        o.state,
        o.reason,
        var_name,
        dom.lo,
        dom.hi,
        dom.unit,
        y_unit,
        o.segments,
        o.sample_count,
        o.breaks,
        text,
      ),
    )
  }
  let sel_text = r2_expr_text(args[1])
  let domain_text = fg_domain_text(var_name, raw_lo, raw_hi, dom.unit)
  let win_lo = match zoom {
    Some(pair) => Some(pair.0)
    None => None
  }
  let win_hi = match zoom {
    Some(pair) => Some(pair.1)
    None => None
  }
  Ok(
    VChart({
      mode: "plot",
      title: "",
      x_label: var_name,
      y_label: "y",
      points: [],
      skipped_count: 0,
      skipped_reason: "",
      x_unit: dom.unit,
      y_unit,
      x_expr: var_name,
      y_expr: r2_join_exprs(exprs),
      selection: sel_text,
      source: sel_text,
      skipped: [],
      x_min: None,
      x_max: None,
      y_min: None,
      y_max: None,
      chart_kind: "plot",
      x_param: var_name,
      domain_lo: dom.lo,
      domain_hi: dom.hi,
      domain_unit: dom.unit,
      domain_text,
      can_curve: true,
      curve_reason: "",
      curves,
      auto_x_min: r2_range_min(xs),
      auto_x_max: r2_range_max(xs),
      auto_y_min: r2_range_min(ys),
      auto_y_max: r2_range_max(ys),
      sampled_window_lo: win_lo,
      sampled_window_hi: win_hi,
      fit: None,
      fitnl: None,
      spectrum: None,
    }),
  )
}

// ======================= curve =======================

///|
/// `curve[target, exprs]`:派生新图(chart_kind="curve"),不修改目标图。
/// 只继承目标的参数/定义域/单位/散点/旧标量字段;curves 只含本次 exprs。
/// 目标须 can_curve;域空/单点/非有限 → domain 诊断;量纲不合/非数值 → dimension/params。
fn r2_eval_curve_chart(
  ctx : Ctx,
  target : ChartData,
  exprs : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let items : Array[Expr] = if exprs.length() == 1 {
    match strip_group(exprs[0]) {
      EArray(xs, _) => xs
      _ => exprs
    }
  } else {
    exprs
  }
  if items.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "curve 至少需要一个纵轴表达式",
        "示例:curve[ref[\"fit\"], {t^2, 1.01*t^2}]",
      ),
    )
  }
  if !target.can_curve {
    let why = if target.curve_reason != "" {
      target.curve_reason
    } else {
      "横轴不是当前迭代参数的直接绑定"
    }
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "目标图不能叠加连续曲线:\{why}",
        "只在横轴直接写迭代参数(可加括号,如 scatter[(t), y[t+1], it])时允许;x[t]、t^2、2*t、t+0、手动点集都不行",
      ),
    )
  }
  let options = r2_current_options(ctx)
  let cctx = fg_chart_ctx(target, options, ctx.cell)
  if !cctx.can_sample {
    let code = if cctx.code != "" { cctx.code } else { "domain" }
    return Err(
      ctx_diag(
        ctx,
        code,
        span,
        "curve 目标图不能叠加连续曲线:\{cctx.pause_reason}",
        "curve 继承目标图的参数域;目标图必须横轴直接绑定参数、参数域有限且至少含两个不同值",
      ),
    )
  }
  let axis : FgAxis = {
    decided: cctx.y_decided,
    unit: cctx.y_unit,
    dim: cctx.y_dim,
    factor: cctx.y_factor,
  }
  let outcomes : Array[FgCurveOutcome] = []
  let texts : Array[String] = []
  for expr in items {
    let text = r2_expr_text(expr)
    let o = match fg_sample_plan(
      ctx, expr, text, cctx.param, cctx.param_atoms, scope, cctx.raw_lo,
      cctx.raw_hi, cctx.x_scale, axis, options, cctx.zoom,
    ) {
      Err(d) => return Err(d)
      Ok(o) => o
    }
    texts.push(text)
    outcomes.push(o)
  }
  let y_unit = if axis.decided { axis.unit } else { target.y_unit }
  let x_unit = if target.points.length() > 0 {
    target.x_unit
  } else if target.domain_unit != "" {
    target.domain_unit
  } else {
    target.x_unit
  }
  let curves : Array[CurveData] = []
  for i, o in outcomes {
    let text = texts[i]
    let color = fg_palette_color(i)
    curves.push(
      fg_curve_data(
        ctx.cell + ":curve:" + i.to_string(),
        text,
        text,
        color,
        "solid",
        false,
        o.state,
        o.reason,
        cctx.param,
        target.domain_lo,
        target.domain_hi,
        target.domain_unit,
        y_unit,
        o.segments,
        o.sample_count,
        o.breaks,
        text,
      ),
    )
  }
  // auto_*:派生图只含目标散点 + 本次曲线(不继承目标 curves)。
  let xs = r2_range_new()
  let ys = r2_range_new()
  fg_add_opt_range(xs, target.domain_lo)
  fg_add_opt_range(xs, target.domain_hi)
  if target.points.length() > 0 {
    let xf = cctx.x_factor
    let yf = cctx.y_factor
    for p in target.points {
      fg_range_add_finite(xs, r2_axis_value(p.x, xf))
      fg_range_add_finite(ys, r2_axis_value(p.y, yf))
    }
  }
  for o in outcomes {
    fg_add_opt_range(ys, o.full_y_min)
    fg_add_opt_range(ys, o.full_y_max)
  }
  let win_lo = match cctx.zoom_x {
    Some(pair) => Some(pair.0)
    None => None
  }
  let win_hi = match cctx.zoom_x {
    Some(pair) => Some(pair.1)
    None => None
  }
  Ok(
    VChart({
      mode: target.mode,
      title: target.title,
      x_label: target.x_label,
      y_label: target.y_label,
      points: target.points,
      skipped_count: target.skipped_count,
      skipped_reason: target.skipped_reason,
      x_unit,
      y_unit,
      x_expr: target.x_expr,
      y_expr: target.y_expr,
      selection: target.selection,
      source: target.source,
      skipped: target.skipped,
      x_min: target.x_min,
      x_max: target.x_max,
      y_min: target.y_min,
      y_max: target.y_max,
      chart_kind: "curve",
      x_param: cctx.param,
      domain_lo: target.domain_lo,
      domain_hi: target.domain_hi,
      domain_unit: target.domain_unit,
      domain_text: target.domain_text,
      can_curve: true,
      curve_reason: "",
      curves,
      auto_x_min: r2_range_min(xs),
      auto_x_max: r2_range_max(xs),
      auto_y_min: r2_range_min(ys),
      auto_y_max: r2_range_max(ys),
      sampled_window_lo: win_lo,
      sampled_window_hi: win_hi,
      fit: None,
      fitnl: None,
      spectrum: None,
    }),
  )
}

// ======================= UI overlay 图层 =======================

///|
fn fg_find_curve(curves : Array[CurveData], id : String) -> Int {
  let mut idx = -1
  for j, c in curves {
    if c.id == id {
      idx = j
      break
    }
  }
  idx
}

///|
fn fg_merge_curve(curves : Array[CurveData], c : CurveData) -> Array[CurveData] {
  let out : Array[CurveData] = []
  let mut placed = false
  for x in curves {
    if x.id == c.id {
      if !placed {
        out.push(c)
        placed = true
      }
    } else {
      out.push(x)
    }
  }
  if !placed {
    out.push(c)
  }
  out
}

///|
fn fg_spec_name(spec : CurveSpec, ex : CurveData?) -> String {
  if r2_trim(spec.name) != "" {
    spec.name
  } else if r2_trim(spec.expr) != "" {
    r2_trim(spec.expr)
  } else {
    match ex {
      Some(c) => c.name
      None => ""
    }
  }
}

///|
fn fg_spec_color(spec : CurveSpec, ex : CurveData?, idx : Int) -> String {
  if fg_valid_color(spec.color) {
    spec.color
  } else {
    match ex {
      Some(c) =>
        if fg_valid_color(c.color) {
          c.color
        } else {
          fg_palette_color(idx)
        }
      None => fg_palette_color(idx)
    }
  }
}

///|
fn fg_spec_style(spec : CurveSpec, ex : CurveData?) -> String {
  if fg_valid_style(spec.style) {
    spec.style
  } else {
    match ex {
      Some(c) =>
        if fg_valid_style(c.style) {
          c.style
        } else {
          "solid"
        }
      None => "solid"
    }
  }
}

///|
/// 把 UI 图层合并进图表的 curves(按 id 覆盖,不追加重复层),绝不抛错:
///  - can_curve=false / 域空/单点/非有限 → state "paused",保留 expr/name/id/color/style/hidden;
///  - 语法错误/未定义/非数值/量纲不合/采样期致命错误 → state "invalid";
///  - 域内全无效 → state "empty";可达 → state "ok" + segments;
///  - 与散点/首条曲线同量纲自动换算;图 y_unit 为空且无散点 → 首条有效曲线定轴并写回;
///  - auto_*:有曲线后给出完整域 x=域∪散点、y=散点∪非隐藏曲线(忽略 zoom 窗口);
///  - zoom 有效时仅输出窗口内 segments 并记录 sampled_window_*;domain_* 不变。
fn r2_apply_chart_overlays(
  ctx : Ctx,
  chart : ChartData,
  specs : Array[CurveSpec],
) -> ChartData {
  if specs.length() == 0 {
    return chart
  }
  let options = r2_current_options(ctx)
  let cctx = fg_chart_ctx(chart, options, ctx.cell)
  let base_n = chart.curves.length()
  if !cctx.can_sample {
    let mut out = chart.curves.copy()
    for i, spec in specs {
      let ex_idx = fg_find_curve(out, spec.id)
      let ex : CurveData? = if ex_idx >= 0 { Some(out[ex_idx]) } else { None }
      let name = fg_spec_name(spec, ex)
      let color = fg_spec_color(spec, ex, base_n + i)
      let style = fg_spec_style(spec, ex)
      let cd = fg_curve_data(
        spec.id,
        name,
        spec.expr,
        color,
        style,
        spec.hidden,
        "paused",
        cctx.pause_reason,
        chart.x_param,
        chart.domain_lo,
        chart.domain_hi,
        chart.domain_unit,
        chart.y_unit,
        [],
        0,
        [],
        name,
      )
      out = fg_merge_curve(out, cd)
    }
    return fg_chart_with(
      chart,
      out,
      chart.auto_x_min,
      chart.auto_x_max,
      chart.auto_y_min,
      chart.auto_y_max,
      chart.x_unit,
      chart.y_unit,
      chart.sampled_window_lo,
      chart.sampled_window_hi,
    )
  }
  let axis : FgAxis = {
    decided: cctx.y_decided,
    unit: cctx.y_unit,
    dim: cctx.y_dim,
    factor: cctx.y_factor,
  }
  let mut out = chart.curves.copy()
  let ov_ids : Array[String] = []
  let ov_ok : Map[String, Bool] = Map([])
  let ov_range : Map[String, (Double, Double)] = Map([])
  for i, spec in specs {
    if !ov_ids.contains(spec.id) {
      ov_ids.push(spec.id)
    }
    let ex_idx = fg_find_curve(out, spec.id)
    let ex : CurveData? = if ex_idx >= 0 { Some(out[ex_idx]) } else { None }
    let name = fg_spec_name(spec, ex)
    let color = fg_spec_color(spec, ex, base_n + i)
    let style = fg_spec_style(spec, ex)
    let expr_trim = r2_trim(spec.expr)
    let mut cd : CurveData? = None
    if expr_trim == "" {
      cd = Some(
        fg_curve_data(
          spec.id, name, spec.expr, color, style, spec.hidden, "invalid",
          "函数表达式为空", cctx.param, chart.domain_lo, chart.domain_hi,
          chart.domain_unit, cctx.y_unit, [], 0, [], name,
        ),
      )
      ov_ok[spec.id] = false
      let _ = ov_range.remove(spec.id)
    } else {
      match parse_expr_source(ctx.cell, expr_trim) {
        Err(d) => {
          cd = Some(
            fg_curve_data(
              spec.id, name, spec.expr, color, style, spec.hidden, "invalid",
              "表达式语法错误:\{d.message}", cctx.param, chart.domain_lo,
              chart.domain_hi, chart.domain_unit, cctx.y_unit, [], 0, [],
              name,
            ),
          )
          ov_ok[spec.id] = false
          let _ = ov_range.remove(spec.id)
        }
        Ok(expr) => {
          let snap : FgAxis = {
            decided: axis.decided,
            unit: axis.unit,
            dim: axis.dim,
            factor: axis.factor,
          }
          match fg_sample_plan(
            ctx, expr, expr_trim, cctx.param, cctx.param_atoms, empty_scope(),
            cctx.raw_lo, cctx.raw_hi, cctx.x_scale, axis, options, cctx.zoom,
          ) {
            Err(d) => {
              // 采样期致命错误(undefined/params/syntax/solve/量纲不合):invalid,不抛错。
              axis.decided = snap.decided
              axis.unit = snap.unit
              axis.dim = snap.dim
              axis.factor = snap.factor
              let u = if axis.decided { axis.unit } else { cctx.y_unit }
              cd = Some(
                fg_curve_data(
                  spec.id, name, spec.expr, color, style, spec.hidden,
                  "invalid", d.message, cctx.param, chart.domain_lo,
                  chart.domain_hi, chart.domain_unit, u, [], 0, [], name,
                ),
              )
              ov_ok[spec.id] = false
              let _ = ov_range.remove(spec.id)
            }
            Ok(o) => {
              let u = if axis.decided { axis.unit } else { cctx.y_unit }
              cd = Some(
                fg_curve_data(
                  spec.id, name, spec.expr, color, style, spec.hidden, o.state,
                  o.reason, cctx.param, chart.domain_lo, chart.domain_hi,
                  chart.domain_unit, u, o.segments, o.sample_count, o.breaks,
                  name,
                ),
              )
              if o.state == "ok" && !spec.hidden {
                match (o.full_y_min, o.full_y_max) {
                  (Some(a), Some(b)) => {
                    ov_ok[spec.id] = true
                    ov_range[spec.id] = (a, b)
                  }
                  _ => {
                    ov_ok[spec.id] = false
                    let _ = ov_range.remove(spec.id)
                  }
                }
              } else {
                ov_ok[spec.id] = false
                let _ = ov_range.remove(spec.id)
              }
            }
          }
        }
      }
    }
    match cd {
      Some(c) => out = fg_merge_curve(out, c)
      None => ()
    }
  }
  // auto_*:完整域上的 x/y 范围(不因 zoom 窗口缩小)。
  let xs = r2_range_new()
  let ys = r2_range_new()
  fg_add_opt_range(xs, chart.domain_lo)
  fg_add_opt_range(xs, chart.domain_hi)
  fg_add_opt_range(xs, chart.auto_x_min)
  fg_add_opt_range(xs, chart.auto_x_max)
  fg_add_opt_range(ys, chart.auto_y_min)
  fg_add_opt_range(ys, chart.auto_y_max)
  if chart.points.length() > 0 {
    for p in chart.points {
      fg_range_add_finite(xs, r2_axis_value(p.x, cctx.x_factor))
      fg_range_add_finite(ys, r2_axis_value(p.y, cctx.y_factor))
    }
  }
  for c in out {
    if ov_ids.contains(c.id) && c.state == "ok" && !c.hidden {
      match ov_range.get(c.id) {
        Some(pair) => {
          let (a, b) = pair
          fg_range_add_finite(ys, a)
          fg_range_add_finite(ys, b)
        }
        None => ()
      }
    }
  }
  let new_y_unit = if !cctx.y_decided && axis.decided {
    axis.unit
  } else {
    cctx.y_unit
  }
  let new_x_unit = if chart.points.length() == 0 {
    cctx.x_unit
  } else {
    chart.x_unit
  }
  let mut swlo = chart.sampled_window_lo
  let mut swhi = chart.sampled_window_hi
  match cctx.zoom_x {
    Some(pair) => {
      swlo = Some(pair.0)
      swhi = Some(pair.1)
    }
    None => ()
  }
  fg_chart_with(
    chart,
    out,
    r2_range_min(xs),
    r2_range_max(xs),
    r2_range_min(ys),
    r2_range_max(ys),
    new_x_unit,
    new_y_unit,
    swlo,
    swhi,
  )
}

// ======================= scatter 辅助(tables.mbt 调用) =======================

///|
/// scatter 横轴是否直接绑定迭代参数(去括号后恰为同名 EVar)。
fn fg_scatter_can_curve(xexpr : Expr, var_name : String) -> Bool {
  match strip_group(xexpr) {
    EVar(n, _) => n == var_name
    _ => false
  }
}

///|
/// can_curve=false 时给界面的可读原因(文本入口的 curve 拒绝也复用它)。
fn fg_scatter_curve_reason(xexpr : Expr, var_name : String) -> String {
  let xt = r2_expr_text(xexpr)
  match strip_group(xexpr) {
    EVar(n, _) =>
      if n == var_name {
        ""
      } else {
        "横轴变量 \{n} 不是迭代参数 \{var_name},不能叠加连续曲线;横轴必须直接写 \{var_name}"
      }
    EIndex(_, _, _) =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定(不能写索引/调用),不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
    ECall(_, _, _) =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定(不能写函数调用),不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
    EBinop(_, _, _, _) =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定(不能写运算),不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
    ENeg(_, _) =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定(不能写负号运算),不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
    EGroup(_, _) =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定,不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
    _ =>
      "横轴 \{xt} 不是对迭代参数 \{var_name} 的直接绑定,不能叠加连续曲线;只有横轴直接写 \{var_name}(可加括号)时才允许"
  }
}

