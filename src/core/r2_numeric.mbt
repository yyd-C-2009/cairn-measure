// C 负责:扩展数学函数、量纲推断、线性方程组与 nsolve 的入口与算法。
// 旧 sqrt/sin/cos 的数值/测量语义保持;新函数沿用同一套一阶误差传播。
// 所有求解先做符号量纲检查,再计算;未知量只在求解器局部绑定,不写回 env。

// ===========================================================================
// 一、扩展数学函数
// ===========================================================================

///|
/// 数学函数名规范化为小写（A 传入时已是规范名，这里兜底兼容直接调用）。
fn r2c_math_canonical(name : String) -> String {
  for c in [
    "sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "ln", "exp",
    "abs", "min", "max",
  ] {
    if ascii_eq_ci(name, c) {
      return c
    }
  }
  name
}

///|
/// 把 m_* 的字符串错误映射为既有诊断 code：
/// 量纲类 → dimension；定义域/除零/溢出/非有限 → domain；其余按 domain。
fn r2c_math_err_code(s : String) -> String {
  if s.contains("量纲") || s.contains("单位") {
    "dimension"
  } else {
    "domain"
  }
}

///|
/// 数学函数实参求值：旧行为支持范围实参展开为 VSeq（如 sqrt[1..4]）。
fn r2c_eval_math_arg(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  match strip_group(e) {
    ERange(l, r, s, rsp) =>
      match expand_range(ctx, l, r, s, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => Ok(VSeq(idxs.map(fn(i) { VInt(i) })))
      }
    _ => eval_expr(ctx, e, scope)
  }
}

///|
/// 数学函数对单个实数求值（sqrt/sin/cos 走 @math，旧测试容差内一致）。
fn r2c_math_real(
  ctx : Ctx,
  fname : String,
  d : Double,
  span : Span,
) -> Result[Value, Diagnostic] {
  if !d_finite(d) {
    return Err(ctx_diag(ctx, "domain", span, "参数不是有限实数", ""))
  }
  match fname {
    "sqrt" => {
      if d < 0.0 {
        return Err(
          ctx_diag(
            ctx, "domain", span, "sqrt 的参数不能为负", "试试 sqrt(4)",
          ),
        )
      }
      let r = d.sqrt()
      if !d_finite(r) {
        return Err(ctx_diag(ctx, "domain", span, "sqrt 结果非有限", ""))
      }
      Ok(VReal(r))
    }
    "sin" => {
      let r = @math.sin(d)
      if !d_finite(r) {
        return Err(ctx_diag(ctx, "domain", span, "sin 结果非有限", ""))
      }
      Ok(VReal(r))
    }
    "cos" => {
      let r = @math.cos(d)
      if !d_finite(r) {
        return Err(ctx_diag(ctx, "domain", span, "cos 结果非有限", ""))
      }
      Ok(VReal(r))
    }
    "tan" => {
      let c = @math.cos(d)
      if d_abs(c) <= r2c_tan_pole_eps {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "tan 在 π/2 + kπ 处无定义",
            "请避开极点（如改用 sin/cos 或调整参数）",
          ),
        )
      }
      let r = @math.tan(d)
      if !d_finite(r) {
        return Err(ctx_diag(ctx, "domain", span, "tan 结果非有限", ""))
      }
      Ok(VReal(r))
    }
    "asin" => {
      if d < -1.0 || d > 1.0 {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "asin 的参数必须在 [-1,1] 内",
            "反三角函数的定义域为 [-1,1]",
          ),
        )
      }
      Ok(VReal(@math.asin(d)))
    }
    "acos" => {
      if d < -1.0 || d > 1.0 {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "acos 的参数必须在 [-1,1] 内",
            "反三角函数的定义域为 [-1,1]",
          ),
        )
      }
      Ok(VReal(@math.acos(d)))
    }
    "atan" => Ok(VReal(@math.atan(d)))
    "ln" => {
      if d <= 0.0 {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "ln 的参数必须为正数",
            "ln 的定义域为 (0, +∞)",
          ),
        )
      }
      let r = @math.ln(d)
      if !d_finite(r) {
        return Err(ctx_diag(ctx, "domain", span, "ln 结果非有限", ""))
      }
      Ok(VReal(r))
    }
    "exp" => {
      let r = @math.exp(d)
      if !d_finite(r) {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "exp 的结果不是有限实数（溢出）",
            "请减小参数；exp 超过约 709.78 会溢出",
          ),
        )
      }
      Ok(VReal(r))
    }
    "abs" => Ok(VReal(d.abs()))
    _ =>
      Err(
        ctx_diag(ctx, "params", span, "未知的数学函数 \{fname}", ""),
      )
  }
}

///|
/// 数学函数对单个测量量求值。
fn r2c_math_measure(
  ctx : Ctx,
  fname : String,
  m : Measure,
  span : Span,
) -> Result[Value, Diagnostic] {
  let r : Result[Measure, String] = match fname {
    "sqrt" => m_sqrt(m)
    "sin" => m_sin(m)
    "cos" => m_cos(m)
    "tan" => r2c_m_tan(m)
    "asin" => r2c_m_asin(m)
    "acos" => r2c_m_acos(m)
    "atan" => r2c_m_atan(m)
    "ln" => r2c_m_ln(m)
    "exp" => r2c_m_exp(m)
    "abs" => r2c_m_abs(m)
    _ => Err("未知的数学函数 \{fname}")
  }
  match r {
    Ok(m2) => Ok(VMeasure(m2))
    Err(s) =>
      Err(
        ctx_diag(
          ctx,
          r2c_math_err_code(s),
          span,
          s,
          if s.contains("定义域") {
            "检查参数定义域与不确定度；不可导点不会悄悄丢误差"
          } else {
            ""
          },
        ),
      )
  }
}

///|
/// 对单值应用数学函数；VSeq 保持旧逐项广播，VArray 逐项广播并保留形状/行键。
fn r2c_math_apply(
  ctx : Ctx,
  fname : String,
  v : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  match v {
    VSeq(items) => {
      let out : Array[Value] = []
      for it in items {
        match r2c_math_apply(ctx, fname, it, span) {
          Err(d) => return Err(d)
          Ok(x) => out.push(x)
        }
      }
      Ok(VSeq(out))
    }
    VArray(a) => {
      let out : Array[Value] = []
      for it in a.data {
        match r2c_math_apply(ctx, fname, it, span) {
          Err(d) => return Err(d)
          Ok(x) => out.push(x)
        }
      }
      Ok(
        VArray({
          data: out,
          shape: a.shape.copy(),
          row_keys: a.row_keys.copy(),
          source: a.source,
          cleared: a.cleared,
          proto: a.proto,
        }),
      )
    }
    VMeasure(m) => r2c_math_measure(ctx, fname, m, span)
    VInt(i) => r2c_math_real(ctx, fname, i.to_double(), span)
    VReal(d) => r2c_math_real(ctx, fname, d, span)
    VFormula(_) =>
      Err(ctx_diag(ctx, "params", span, "公式名不能参与运算", ""))
    VVar(info) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "变量 \{info.name} 已声明但尚未赋值,不能参与运算",
          "",
        ),
      )
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "该值不能作为 \{fname} 的参数（需要数值或测量量）",
          "",
        ),
      )
  }
}

///|
/// 比较两个数值的大小（用于 min/max）；NaN 已在前面排除。
fn r2c_num_less(a : Double, b : Double) -> Bool {
  a < b
}

///|
/// 极值并列判定：相对容差 1e-12（绝对为 0 时仅完全相等算并列）。
fn r2c_near_equal(a : Double, b : Double) -> Bool {
  let mx = if d_abs(a) > d_abs(b) { d_abs(a) } else { d_abs(b) }
  d_abs(a - b) <= 1.0e-12 * mx
}

///|
/// 极值并列时：两项的"误差信息"是否不同（不同源/一组有误差一组无误差）。
/// 两边都没有不确定度 → 不构成歧义，直接取第一项。
fn r2c_extreme_sources_differ(a : Value, b : Value) -> Bool {
  match (a, b) {
    (VMeasure(ma), VMeasure(mb)) => {
      if ma.sigma_canonical == 0.0 && mb.sigma_canonical == 0.0 {
        false
      } else {
        r2c_sources_fingerprint(ma) != r2c_sources_fingerprint(mb) ||
        ma.sigma_canonical != mb.sigma_canonical
      }
    }
    (VMeasure(ma), _) => ma.sigma_canonical > 0.0
    (_, VMeasure(mb)) => mb.sigma_canonical > 0.0
    _ => false
  }
}

///|
/// min/max 的元素校验与"数值 key + 量纲"提取。
fn r2c_extreme_item(
  ctx : Ctx,
  v : Value,
  span : Span,
  fname : String,
) -> Result[(Double, (Int64, Int64, Int64)), Diagnostic] {
  match v {
    VInt(i) => Ok((i.to_double(), (0L, 0L, 0L)))
    VReal(d) =>
      if !d_finite(d) {
        Err(ctx_diag(ctx, "domain", span, "\{fname} 的参数不是有限实数", ""))
      } else {
        Ok((d, (0L, 0L, 0L)))
      }
    VMeasure(m) => {
      if !d_finite(m.center_canonical) {
        return Err(
          ctx_diag(ctx, "domain", span, "\{fname} 的参数不是有限实数", ""),
        )
      }
      match b_unit_dim_vector(m.unit) {
        Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
        Ok(dm) => Ok((m.center_canonical, dm))
      }
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{fname} 的元素必须是数值或测量量",
          "",
        ),
      )
  }
}

///|
/// min/max：接受一个非空一维数列/数组，或多个同量纲标量；返回被选中的原始项
/// （保留其测量源与显示单位）。并列且误差来源不同时报明确诊断。
fn r2c_eval_minmax(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{fname} 需要至少 1 个参数（非空一维数列/数组或多个同量纲参数）",
        "例如 min[{1, 2, 3}] 或 min[2 m, 30 cm]",
      ),
    )
  }
  let items : Array[Value] = []
  if args.length() == 1 {
    // EArray 直接逐项求值(不依赖 B 的数组钩子；min/max 只接受一维)
    let direct = match strip_group(args[0]) {
      EArray(elems, _) => {
        let vs : Array[Value] = []
        for el in elems {
          if strip_group(el) is EArray(_, _) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "\{fname} 仅支持一维数组/数列,收到多维数组",
                "可先按行索引或筛选后再求极值",
              ),
            )
          }
          match eval_expr(ctx, el, scope) {
            Err(d) => return Err(d)
            Ok(v) => {
              if v is VArray(_) {
                return Err(
                  ctx_diag(
                    ctx,
                    "params",
                    span,
                    "\{fname} 仅支持一维数组/数列,收到多维数组",
                    "可先按行索引或筛选后再求极值",
                  ),
                )
              }
              vs.push(v)
            }
          }
        }
        Some(vs)
      }
      _ => None
    }
    let v = match direct {
      Some(vs) => VSeq(vs)
      None =>
        match r2c_eval_math_arg(ctx, args[0], scope) {
          Err(d) => return Err(d)
          Ok(v) => v
        }
    }
    match v {
      VArray(a) => {
        let is_2d = a.shape.length() > 1 || a.data.any(fn(x) { x is VArray(_) })
        if is_2d {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{fname} 仅支持一维数组/数列,收到多维数组",
              "可先按行索引或筛选后再求极值",
            ),
          )
        }
        for it in a.data {
          items.push(it)
        }
      }
      VSeq(xs) => {
        for it in xs {
          if it is VArray(_) || it is VSeq(_) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "\{fname} 仅支持一维数列,收到嵌套序列",
                "",
              ),
            )
          }
          items.push(it)
        }
      }
      _ => items.push(v)
    }
  } else {
    for a in args {
      if strip_group(a) is EArray(_, _) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{fname} 的多个参数时每个参数必须是标量；数组请单独作为唯一参数传入",
            "例如 min[{1, 2, 3}]",
          ),
        )
      }
      let v = match r2c_eval_math_arg(ctx, a, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match v {
        VArray(_) | VSeq(_) =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{fname} 的多个参数时每个参数必须是标量；数组请单独作为唯一参数传入",
              "例如 min[{1, 2, 3}]",
            ),
          )
        _ => items.push(v)
      }
    }
  }
  if items.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{fname} 需要非空的一维数列/数组",
        "",
      ),
    )
  }
  let keys : Array[Double] = []
  let first_dim = match r2c_extreme_item(ctx, items[0], span, fname) {
    Err(d) => return Err(d)
    Ok((k, dm)) => {
      keys.push(k)
      dm
    }
  }
  for i in 1..<items.length() {
    match r2c_extreme_item(ctx, items[i], span, fname) {
      Err(d) => return Err(d)
      Ok((k, dm)) => {
        if dm != first_dim {
          return Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "\{fname} 的各项必须同量纲：第 1 项与第 \{i + 1} 项量纲不同",
              "先换算到兼容单位，或分别求极值",
            ),
          )
        }
        keys.push(k)
      }
    }
  }
  let mut best = 0
  for i in 1..<items.length() {
    let better = if fname == "min" {
      r2c_num_less(keys[i], keys[best])
    } else {
      r2c_num_less(keys[best], keys[i])
    }
    if better {
      best = i
    }
  }
  // 并列检查：与极值相等（容差内）的其他项若误差来源不同，明确报错。
  for i in 0..<items.length() {
    if i == best {
      continue
    }
    if r2c_near_equal(keys[i], keys[best]) {
      if r2c_extreme_sources_differ(items[best], items[i]) {
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{fname} 的极值并列（第 \{best + 1} 项与第 \{i + 1} 项数值相等）且误差来源不同，无法唯一确定取哪一项",
            "请改用明确条件/下标选择，或先合并同一误差来源；并列测量值不自动丢掉不确定度",
          ),
        )
      }
    }
  }
  Ok(items[best])
}

///|
/// 扩展数学函数统一入口（A 的 eval_call 已把规范小写 fname 转到这里）。
fn r2_eval_math(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let f = r2c_math_canonical(fname)
  if f == "min" || f == "max" {
    return r2c_eval_minmax(ctx, f, args, span, scope)
  }
  let known = f
    is ("sqrt" | "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "ln"
    | "exp" | "abs")
  if !known {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "未知的数学函数 \{fname}",
        "支持 sqrt/sin/cos/tan/asin/acos/atan/ln/exp/abs/min/max；常数 pi、e",
      ),
    )
  }
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{f} 需要 1 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  let v = match r2c_eval_math_arg(ctx, args[0], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  r2c_math_apply(ctx, f, v, span)
}

// ===========================================================================
// 二、符号量纲推断
//   量纲 = (m, kg, s) 指数向量；未知量量纲作为线性未知元，约束用有理数
//   高斯消元。纯数问题自由量纲默认无量纲；含带量纲证据却无法推断时要求补声明。
// ===========================================================================

///|
priv struct R2Dim {
  m : Int64
  k : Int64
  s : Int64
}

///|
fn r2c_dim_zero() -> R2Dim {
  { m: 0L, k: 0L, s: 0L }
}

///|
fn r2c_dim_is_zero(d : R2Dim) -> Bool {
  d.m == 0L && d.k == 0L && d.s == 0L
}

///|
fn r2c_dim_equal(a : R2Dim, b : R2Dim) -> Bool {
  a.m == b.m && a.k == b.k && a.s == b.s
}

///|
/// 量纲 → 规范基本单位原子（m、kg、s），仅用于显示/标签与单位还原兜底。
fn r2c_dim_atoms(d : R2Dim) -> Array[UnitAtom] {
  let out : Array[UnitAtom] = []
  if d.m != 0L {
    out.push({ name: "m", power: d.m.to_int() })
  }
  if d.k != 0L {
    out.push({ name: "kg", power: d.k.to_int() })
  }
  if d.s != 0L {
    out.push({ name: "s", power: d.s.to_int() })
  }
  out
}

///|
fn r2c_dim_label(d : R2Dim) -> String {
  let atoms = r2c_dim_atoms(d)
  let s = unit_display(atoms)
  if s == "" {
    "无量纲"
  } else {
    s
  }
}

///|
fn r2c_dim_of_atoms(
  ctx : Ctx,
  atoms : Array[UnitAtom],
  span : Span,
) -> Result[R2Dim, Diagnostic] {
  match b_unit_dim_vector(atoms) {
    Err(e) => Err(ctx_diag(ctx, "dimension", span, e, ""))
    Ok((m, k, s)) => Ok({ m, k, s })
  }
}

///|
/// 有理数（量纲约束消元用；分子分母用 Int64，约分后保存）。
priv struct R2Rat {
  n : Int64
  d : Int64
}

///|
fn r2c_i64_abs(x : Int64) -> Int64 {
  if x < 0L {
    -x
  } else {
    x
  }
}

///|
fn r2c_i64_gcd(a : Int64, b : Int64) -> Int64 {
  let mut x = r2c_i64_abs(a)
  let mut y = r2c_i64_abs(b)
  while y != 0L {
    let t = x % y
    x = y
    y = t
  }
  x
}

///|
fn r2c_rat(n : Int64, d : Int64) -> R2Rat {
  if d < 0L {
    return r2c_rat(-n, -d)
  }
  if n == 0L {
    return { n: 0L, d: 1L }
  }
  let g = r2c_i64_gcd(n, d)
  { n: n / g, d: d / g }
}

///|
fn r2c_rat_int(n : Int64) -> R2Rat {
  { n, d: 1L }
}

///|
fn r2c_rat_zero() -> R2Rat {
  { n: 0L, d: 1L }
}

///|
fn r2c_rat_add(a : R2Rat, b : R2Rat) -> R2Rat {
  r2c_rat(a.n * b.d + b.n * a.d, a.d * b.d)
}

///|
fn r2c_rat_neg(a : R2Rat) -> R2Rat {
  { n: -a.n, d: a.d }
}

///|
fn r2c_rat_sub(a : R2Rat, b : R2Rat) -> R2Rat {
  r2c_rat_add(a, r2c_rat_neg(b))
}

///|
fn r2c_rat_mul(a : R2Rat, b : R2Rat) -> R2Rat {
  r2c_rat(a.n * b.n, a.d * b.d)
}

///|
fn r2c_rat_div(a : R2Rat, b : R2Rat) -> R2Rat {
  r2c_rat(a.n * b.d, a.d * b.n)
}

///|
fn r2c_rat_is_zero(a : R2Rat) -> Bool {
  a.n == 0L
}

///|
fn r2c_rat_is_int(a : R2Rat) -> Bool {
  a.d == 1L
}

///|
fn r2c_rat_to_int(a : R2Rat) -> Int64 {
  a.n / a.d
}

///|
/// 未知量量纲的仿射表达式：c + Σ_j coef_j · D_j，其中 D_j 为未知量 j 的量纲向量。
/// 所有系数都是标量有理数（加减/幂/开方只会整体缩放/相加量纲向量）。
priv struct R2DimExpr {
  cm : R2Rat
  ck : R2Rat
  cs : R2Rat
  coefs : Array[(Int, R2Rat)]
}

///|
fn r2c_dimexpr_zero() -> R2DimExpr {
  {
    cm: r2c_rat_zero(),
    ck: r2c_rat_zero(),
    cs: r2c_rat_zero(),
    coefs: [],
  }
}

///|
fn r2c_dimexpr_const(d : R2Dim) -> R2DimExpr {
  {
    cm: r2c_rat_int(d.m),
    ck: r2c_rat_int(d.k),
    cs: r2c_rat_int(d.s),
    coefs: [],
  }
}

///|
fn r2c_dimexpr_var(idx : Int) -> R2DimExpr {
  {
    cm: r2c_rat_zero(),
    ck: r2c_rat_zero(),
    cs: r2c_rat_zero(),
    coefs: [(idx, r2c_rat_int(1L))],
  }
}

///|
/// 合并两个已按 idx 升序排列的稀疏系数表（a + sign·b）。
fn r2c_dimexpr_merge(
  a : Array[(Int, R2Rat)],
  b : Array[(Int, R2Rat)],
  sign : R2Rat,
) -> Array[(Int, R2Rat)] {
  let out : Array[(Int, R2Rat)] = []
  let mut i = 0
  let mut j = 0
  while i < a.length() || j < b.length() {
    if j >= b.length() || (i < a.length() && a[i].0 < b[j].0) {
      out.push(a[i])
      i += 1
    } else if i >= a.length() || b[j].0 < a[i].0 {
      let c = r2c_rat_mul(sign, b[j].1)
      if !r2c_rat_is_zero(c) {
        out.push((b[j].0, c))
      }
      j += 1
    } else {
      let c = r2c_rat_add(a[i].1, r2c_rat_mul(sign, b[j].1))
      if !r2c_rat_is_zero(c) {
        out.push((a[i].0, c))
      }
      i += 1
      j += 1
    }
  }
  out
}

///|
fn r2c_dimexpr_add(a : R2DimExpr, b : R2DimExpr) -> R2DimExpr {
  {
    cm: r2c_rat_add(a.cm, b.cm),
    ck: r2c_rat_add(a.ck, b.ck),
    cs: r2c_rat_add(a.cs, b.cs),
    coefs: r2c_dimexpr_merge(a.coefs, b.coefs, r2c_rat_int(1L)),
  }
}

///|
fn r2c_dimexpr_sub(a : R2DimExpr, b : R2DimExpr) -> R2DimExpr {
  {
    cm: r2c_rat_sub(a.cm, b.cm),
    ck: r2c_rat_sub(a.ck, b.ck),
    cs: r2c_rat_sub(a.cs, b.cs),
    coefs: r2c_dimexpr_merge(a.coefs, b.coefs, r2c_rat_int(-1L)),
  }
}

///|
fn r2c_dimexpr_scale(a : R2DimExpr, k : R2Rat) -> R2DimExpr {
  let coefs : Array[(Int, R2Rat)] = []
  for c in a.coefs {
    let v = r2c_rat_mul(c.1, k)
    if !r2c_rat_is_zero(v) {
      coefs.push((c.0, v))
    }
  }
  {
    cm: r2c_rat_mul(a.cm, k),
    ck: r2c_rat_mul(a.ck, k),
    cs: r2c_rat_mul(a.cs, k),
    coefs,
  }
}

///|
/// 在已解出的量纲赋值下求值（用于错误消息与 sqrt 奇偶校验；无自由元时精确）。
fn r2c_dimexpr_eval(a : R2DimExpr, dims : Array[R2Dim]) -> R2Dim {
  let mut m = a.cm
  let mut k = a.ck
  let mut s = a.cs
  for c in a.coefs {
    let idx = c.0
    if idx >= 0 && idx < dims.length() {
      let d = dims[idx]
      m = r2c_rat_add(m, r2c_rat_mul(c.1, r2c_rat_int(d.m)))
      k = r2c_rat_add(k, r2c_rat_mul(c.1, r2c_rat_int(d.k)))
      s = r2c_rat_add(s, r2c_rat_mul(c.1, r2c_rat_int(d.s)))
    }
  }
  // 仅用于展示/校验；非整数分量用截断（真实验证在整数化阶段已完成）。
  {
    m: r2c_rat_to_int(m),
    k: r2c_rat_to_int(k),
    s: r2c_rat_to_int(s),
  }
}

///|
/// 一条量纲约束：e == 0（三个分量分别成立）。left/right 用于冲突诊断。
priv struct R2DimConstraint {
  e : R2DimExpr
  left : R2DimExpr?
  right : R2DimExpr?
  span : Span
  what : String
}

///|
/// 量纲推断状态（可变字段；MoonBit 结构体为引用语义，参数传递共享）。
priv struct R2DimState {
  ctx : Ctx
  scope : Map[String, Value]
  vars : Map[String, Int]
  fixed_dims : Array[R2Dim?] // 由 var 声明/已赋值测量量固定的未知量量纲
  constraints : Array[R2DimConstraint]
  sqrt_args : Array[(R2DimExpr, Span)]
  mut has_dim_evidence : Bool
}

///|
fn r2c_dim_push(
  st : R2DimState,
  e : R2DimExpr,
  left : R2DimExpr?,
  right : R2DimExpr?,
  span : Span,
  what : String,
) -> Unit {
  st.constraints.push({ e, left, right, span, what })
}

///|
/// 量纲推断里对"已知值"的量纲解释（VVar 声明 / VMeasure / 纯数）。
fn r2c_dim_of_known_value(
  st : R2DimState,
  v : Value,
  span : Span,
  name : String,
) -> Result[R2DimExpr, Diagnostic] {
  let ctx = st.ctx
  match v {
    VInt(_) | VReal(_) => Ok(r2c_dimexpr_zero())
    VMeasure(m) => {
      let d = match r2c_dim_of_atoms(ctx, m.unit, span) {
        Err(e) => return Err(e)
        Ok(d) => d
      }
      if !r2c_dim_is_zero(d) {
        st.has_dim_evidence = true
      }
      Ok(r2c_dimexpr_const(d))
    }
    VVar(info) => {
      let d = match r2c_dim_of_atoms(ctx, info.unit, span) {
        Err(e) => return Err(e)
        Ok(d) => d
      }
      if !r2c_dim_is_zero(d) {
        st.has_dim_evidence = true
      }
      Ok(r2c_dimexpr_const(d))
    }
    VArray(_) | VSeq(_) =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "量纲推断:名称 \{name} 的值是数组/序列,不能直接参与数值方程",
          "",
        ),
      )
    VFormula(_) =>
      Err(ctx_diag(ctx, "params", span, "公式名不能参与数值运算", ""))
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "名称 \{name} 的值不能参与数值方程",
          "",
        ),
      )
  }
}

///|
/// 解析公式体为表达式（纯公式）；带回写/定义体在求解方程中不支持。
fn r2c_formula_body_expr(
  ctx : Ctx,
  def : FormulaDef,
  span : Span,
) -> Result[Expr, Diagnostic] {
  match def.body {
    SExpr(be) => Ok(be)
    SAssign(_, _, _) =>
      Err(
        ctx_diag(
          ctx, "solve", span, "方程中不能使用带回写的公式", "请定义纯公式 f[x_] := 表达式",
        ),
      )
    _ =>
      Err(
        ctx_diag(ctx, "solve", span, "方程中不支持该公式定义体", ""),
      )
  }
}

///|
/// 尝试把不含未知量的表达式求成常数（用于幂指数是否为整数常数）。
/// 返回 None 表示含未知量/无法静态确定（按变量指数处理）。
fn r2c_try_const_number(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
) -> Double? {
  match strip_group(e) {
    ELitInt(v, _, _) => Some(v.to_double())
    ELitReal(v, _, _) =>
      if d_finite(v) {
        Some(v)
      } else {
        None
      }
    EMeasure(center, _, _, _, atoms, _, _) =>
      match unit_factor(atoms) {
        Ok(f) =>
          if d_finite(center * f) {
            Some(center * f)
          } else {
            None
          }
        Err(_) => None
      }
    EVar(name, _) => {
      let v = match scope.get(name) {
        Some(v) => Some(v)
        None => ctx.env.get(name)
      }
      match v {
        Some(VInt(i)) => Some(i.to_double())
        Some(VReal(d)) => Some(d)
        Some(VMeasure(m)) => Some(m.center_canonical)
        Some(_) => None
        None =>
          if ascii_eq_ci(name, "pi") {
            Some(pi_value())
          } else if ascii_eq_ci(name, "e") {
            Some(d_e())
          } else {
            None
          }
      }
    }
    ENeg(x, _) =>
      match r2c_try_const_number(ctx, x, scope) {
        Some(v) => Some(-v)
        None => None
      }
    EBinop(op, l, r, _) => {
      let a = r2c_try_const_number(ctx, l, scope)
      let b = r2c_try_const_number(ctx, r, scope)
      match (a, b) {
        (Some(x), Some(y)) =>
          match op {
            "+" => Some(x + y)
            "-" => Some(x - y)
            "*" => Some(x * y)
            "/" =>
              if y == 0.0 {
                None
              } else {
                Some(x / y)
              }
            "^" =>
              match d_pow(x, y) {
                Ok(v) => Some(v)
                Err(_) => None
              }
            _ => None
          }
        _ => None
      }
    }
    ECall(name, args, _) => {
      let f = r2c_math_canonical(name)
      if args.length() == 1 {
        match r2c_try_const_number(ctx, args[0], scope) {
          Some(x) =>
            match f {
              "sqrt" => if x >= 0.0 { Some(x.sqrt()) } else { None }
              "abs" => Some(d_abs(x))
              "ln" => if x > 0.0 { Some(@math.ln(x)) } else { None }
              "exp" => {
                let v = @math.exp(x)
                if d_finite(v) {
                  Some(v)
                } else {
                  None
                }
              }
              "sin" => Some(@math.sin(x))
              "cos" => Some(@math.cos(x))
              "tan" => Some(@math.tan(x))
              "asin" => if x >= -1.0 && x <= 1.0 { Some(@math.asin(x)) } else { None }
              "acos" => if x >= -1.0 && x <= 1.0 { Some(@math.acos(x)) } else { None }
              "atan" => Some(@math.atan(x))
              _ => None
            }
          None => None
        }
      } else {
        None
      }
    }
    _ => None
  }
}

///|
/// 表达式是否含未知量（用于区分"常数指数"与"变量指数"；公式体按动态作用域展开）。
fn r2c_expr_has_unknown(
  ctx : Ctx,
  e : Expr,
  unknown : Map[String, Int],
  bound : Array[String],
  depth : Int,
) -> Bool {
  match strip_group(e) {
    EVar(name, _) =>
      if bound.contains(name) {
        false
      } else {
        unknown.contains(name)
      }
    ENeg(x, _) => r2c_expr_has_unknown(ctx, x, unknown, bound, depth)
    EBinop(_, l, r, _) =>
      r2c_expr_has_unknown(ctx, l, unknown, bound, depth) ||
      r2c_expr_has_unknown(ctx, r, unknown, bound, depth)
    ECall(name, args, _) => {
      let mut any = false
      for a in args {
        if r2c_expr_has_unknown(ctx, a, unknown, bound, depth) {
          any = true
        }
      }
      if any || depth >= 16 {
        any
      } else {
        match resolve_formula(ctx, name) {
          Some(def) => {
            let nb = bound.copy()
            for p in def.params {
              nb.push(p)
            }
            match def.body {
              SExpr(be) =>
                r2c_expr_has_unknown(ctx, be, unknown, nb, depth + 1)
              _ => false
            }
          }
          None => false
        }
      }
    }
    EArray(items, _) => {
      let mut any = false
      for it in items {
        if r2c_expr_has_unknown(ctx, it, unknown, bound, depth) {
          any = true
        }
      }
      any
    }
    EEq(l, r, _) =>
      r2c_expr_has_unknown(ctx, l, unknown, bound, depth) ||
      r2c_expr_has_unknown(ctx, r, unknown, bound, depth)
    ECompare(ops, _, _) => {
      let mut any = false
      for o in ops {
        if r2c_expr_has_unknown(ctx, o, unknown, bound, depth) {
          any = true
        }
      }
      any
    }
    _ => false
  }
}

///|
/// 在 locals 中绑定形参量纲（复制外层再覆盖）。
fn r2c_dim_locals_bind(
  outer : Map[String, R2DimExpr],
  params : Array[String],
  args : Array[R2DimExpr],
) -> Map[String, R2DimExpr] {
  let out : Map[String, R2DimExpr] = Map([])
  for k, v in outer {
    out[k] = v
  }
  for i in 0..<params.length() {
    if i < args.length() {
      out[params[i]] = args[i]
    }
  }
  out
}

///|
/// 对表达式做量纲推导，并把遇到的约束记入 st。
fn r2c_dim_expr(
  st : R2DimState,
  e : Expr,
  locals : Map[String, R2DimExpr],
  depth : Int,
) -> Result[R2DimExpr, Diagnostic] {
  let ctx = st.ctx
  let span = span_of(e)
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) => Ok(r2c_dimexpr_zero())
    EGroup(x, _) => r2c_dim_expr(st, x, locals, depth)
    ENeg(x, _) => r2c_dim_expr(st, x, locals, depth)
    EMeasure(_, _, _, _, atoms, sp, _) => {
      let d = match r2c_dim_of_atoms(ctx, atoms, sp) {
        Err(err) => return Err(err)
        Ok(d) => d
      }
      if !r2c_dim_is_zero(d) {
        st.has_dim_evidence = true
      }
      Ok(r2c_dimexpr_const(d))
    }
    EVar(name, sp) => {
      match locals.get(name) {
        Some(de) => return Ok(de)
        None => ()
      }
      if st.vars.contains(name) {
        // 未知量：声明/已赋值的测量量给出固定量纲证据；否则作为量纲未知元。
        let uidx = st.vars.get(name).unwrap()
        match ctx.env.get(name) {
          Some(VVar(info)) => {
            let d = match r2c_dim_of_atoms(ctx, info.unit, sp) {
              Err(err) => return Err(err)
              Ok(d) => d
            }
            st.fixed_dims[uidx] = Some(d)
            if !r2c_dim_is_zero(d) {
              st.has_dim_evidence = true
            }
            return Ok(r2c_dimexpr_const(d))
          }
          Some(VMeasure(m)) => {
            let d = match r2c_dim_of_atoms(ctx, m.unit, sp) {
              Err(err) => return Err(err)
              Ok(d) => d
            }
            st.fixed_dims[uidx] = Some(d)
            if !r2c_dim_is_zero(d) {
              st.has_dim_evidence = true
            }
            return Ok(r2c_dimexpr_const(d))
          }
          _ => ()
        }
        return Ok(r2c_dimexpr_var(st.vars.get(name).unwrap()))
      }
      // 非未知量：scope → each 索引 → env → 公式名 → pi/e → 错误
      match st.scope.get(name) {
        Some(v) => return r2c_dim_of_known_value(st, v, sp, name)
        None => ()
      }
      let mut ii = ctx.indexes.length() - 1
      while ii >= 0 {
        if ctx.indexes[ii].0 == name {
          return Ok(r2c_dimexpr_zero())
        }
        ii -= 1
      }
      match ctx.env.get(name) {
        Some(v) => return r2c_dim_of_known_value(st, v, sp, name)
        None => ()
      }
      if ctx.formulas.contains(name) {
        return Err(ctx_diag(ctx, "params", sp, "公式名不能参与数值运算", ""))
      }
      if ascii_eq_ci(name, "pi") || ascii_eq_ci(name, "e") {
        return Ok(r2c_dimexpr_zero())
      }
      match reserved_kind(name) {
        Some(kind) =>
          Err(
            ctx_diag(
              ctx, "undefined", sp, "\{name} 是保留的\{kind}名,不能作为变量使用", "",
            ),
          )
        None =>
          Err(ctx_diag(ctx, "undefined", sp, "未定义的名称 \{name}", ""))
      }
    }
    EBinop(op, l, r, sp) =>
      match op {
        "+" | "-" => {
          let dl = match r2c_dim_expr(st, l, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          let dr = match r2c_dim_expr(st, r, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          r2c_dim_push(
            st,
            r2c_dimexpr_sub(dl, dr),
            Some(dl),
            Some(dr),
            sp,
            "加减两侧量纲必须相同",
          )
          Ok(dl)
        }
        "*" => {
          let dl = match r2c_dim_expr(st, l, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          let dr = match r2c_dim_expr(st, r, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          Ok(r2c_dimexpr_add(dl, dr))
        }
        "/" => {
          let dl = match r2c_dim_expr(st, l, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          let dr = match r2c_dim_expr(st, r, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          Ok(r2c_dimexpr_sub(dl, dr))
        }
        "^" => {
          let base = match r2c_dim_expr(st, l, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          let expd = match r2c_dim_expr(st, r, locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          r2c_dim_push(
            st,
            expd,
            Some(expd),
            Some(r2c_dimexpr_zero()),
            sp,
            "幂指数必须无量纲",
          )
          let is_dynamic = r2c_expr_has_unknown(ctx, r, st.vars, [], 0)
          if is_dynamic {
            r2c_dim_push(
              st,
              base,
              Some(base),
              Some(r2c_dimexpr_zero()),
              sp,
              "变量指数要求底数无量纲",
            )
            return Ok(r2c_dimexpr_zero())
          }
          match r2c_try_const_number(ctx, r, st.scope) {
            None => {
              // 含公式形参等无法静态确定：保守要求底数无量纲
              r2c_dim_push(
                st,
                base,
                Some(base),
                Some(r2c_dimexpr_zero()),
                sp,
                "变量指数要求底数无量纲",
              )
              Ok(r2c_dimexpr_zero())
            }
            Some(k) => {
              let mx = if d_abs(k) > 1.0 {
                d_abs(k)
              } else {
                1.0
              }
              let rounded = k.round()
              if d_abs(k - rounded) <= 1.0e-9 * mx && d_abs(k) <= 1000000.0 {
                let ki = k.to_int64()
                if ki == 0L {
                  Ok(r2c_dimexpr_zero())
                } else {
                  Ok(
                    r2c_dimexpr_scale(base, r2c_rat_int(ki)),
                  )
                }
              } else {
                // 非整数常数幂：底数必须无量纲，结果无量纲
                r2c_dim_push(
                  st,
                  base,
                  Some(base),
                  Some(r2c_dimexpr_zero()),
                  sp,
                  "非整数幂要求底数无量纲",
                )
                Ok(r2c_dimexpr_zero())
              }
            }
          }
        }
        _ => Err(ctx_diag(ctx, "params", sp, "未知的运算符 \{op}", ""))
      }
    ERange(_, _, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "方程中不能使用范围", ""))
    EEq(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "方程中不能嵌套方程", ""))
    ECompare(_, _, sp) =>
      Err(
        ctx_diag(
          ctx, "params", sp, "条件比较不能作为数值方程的一部分", "请直接用 == 写方程",
        ),
      )
    EBool(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "布尔值不能参与数值方程", ""))
    EMissing(sp) =>
      Err(ctx_diag(ctx, "params", sp, "缺测值 _ 不能参与数值方程", ""))
    ENot(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "逻辑表达式不能参与数值方程", ""))
    EIter(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "迭代器表达式不能参与数值方程", ""))
    EIndex(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "索引表达式不能参与数值方程", ""))
    EProperty(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "属性访问不能参与数值方程", ""))
    ETable(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "表格不能参与数值方程", ""))
    EArray(_, sp) =>
      Err(
        ctx_diag(
          ctx, "params", sp, "数组不能直接参与数值方程(仅 min/max 参数可用)", "",
        ),
      )
    ECall(name, args, sp) => {
      let f = r2c_math_canonical(name)
      let is_math = f
        is ("sqrt" | "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "ln"
        | "exp" | "abs" | "min" | "max")
      if is_math {
        if f == "min" || f == "max" {
          if args.length() == 0 {
            return Err(
              ctx_diag(ctx, "params", sp, "\{f} 需要至少 1 个参数", ""),
            )
          }
          let first = match r2c_dim_extreme_arg(st, args[0], locals, depth) {
            Err(err) => return Err(err)
            Ok(d) => d
          }
          for i in 1..<args.length() {
            let di = match r2c_dim_extreme_arg(st, args[i], locals, depth) {
              Err(err) => return Err(err)
              Ok(d) => d
            }
            r2c_dim_push(
              st,
              r2c_dimexpr_sub(di, first),
              Some(di),
              Some(first),
              sp,
              "\{f} 的各项必须同量纲",
            )
          }
          return Ok(first)
        }
        if args.length() != 1 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              sp,
              "\{f} 需要 1 个参数,收到 \{args.length()} 个",
              "",
            ),
          )
        }
        let ad = match r2c_dim_expr(st, args[0], locals, depth) {
          Err(err) => return Err(err)
          Ok(d) => d
        }
        if f == "abs" {
          return Ok(ad)
        }
        if f == "sqrt" {
          st.sqrt_args.push((ad, sp))
          return Ok(r2c_dimexpr_scale(ad, r2c_rat(1L, 2L)))
        }
        // 其余要求无量纲，结果无量纲
        r2c_dim_push(
          st,
          ad,
          Some(ad),
          Some(r2c_dimexpr_zero()),
          sp,
          "\{f} 的参数必须无量纲",
        )
        return Ok(r2c_dimexpr_zero())
      }
      if ascii_eq_ci(name, "pi") || ascii_eq_ci(name, "e") {
        return Err(
          ctx_diag(
            ctx, "params", sp, "\{name} 是常量,不能作为函数调用", "",
          ),
        )
      }
      if ascii_eq_ci(name, "solve") ||
        ascii_eq_ci(name, "nsolve") ||
        ascii_eq_ci(name, "each") ||
        ascii_eq_ci(name, "scatter") ||
        ascii_eq_ci(name, "table") {
        return Err(
          ctx_diag(
            ctx, "params", sp, "方程中不能嵌套调用 \{name}", "",
          ),
        )
      }
      match resolve_formula(ctx, name) {
        Some(def) => {
          if def.outputs.length() > 0 {
            return Err(
              ctx_diag(
                ctx, "solve", sp, "方程中不能使用带回写的公式", "",
              ),
            )
          }
          if args.length() != def.params.length() {
            return Err(
              ctx_diag(
                ctx,
                "params",
                sp,
                "\{name} 需要 \{def.params.length()} 个参数,收到 \{args.length()} 个",
                "",
              ),
            )
          }
          if depth >= 64 {
            return Err(
              ctx_diag(ctx, "limit", sp, "公式展开深度超过上限 64", ""),
            )
          }
          let argdims : Array[R2DimExpr] = []
          for a in args {
            match r2c_dim_expr(st, a, locals, depth) {
              Err(err) => return Err(err)
              Ok(d) => argdims.push(d)
            }
          }
          let body = match r2c_formula_body_expr(ctx, def, sp) {
            Err(err) => return Err(err)
            Ok(b) => b
          }
          let nl = r2c_dim_locals_bind(locals, def.params, argdims)
          r2c_dim_expr(st, body, nl, depth + 1)
        }
        None =>
          match r2c_lookup_known(ctx, st.scope, name) {
            Some(_) =>
              Err(
                ctx_diag(ctx, "params", sp, "\{name} 不是公式,不能调用", ""),
              )
            None =>
              Err(ctx_diag(ctx, "undefined", sp, "未定义的名称 \{name}", ""))
          }
      }
    }
  }
}

///|
/// min/max 的实参量纲：支持 EArray（一维）或普通标量表达式，元素须同量纲。
fn r2c_dim_extreme_arg(
  st : R2DimState,
  e : Expr,
  locals : Map[String, R2DimExpr],
  depth : Int,
) -> Result[R2DimExpr, Diagnostic] {
  match strip_group(e) {
    EArray(items, sp) => {
      if items.length() == 0 {
        return Err(ctx_diag(st.ctx, "params", sp, "min/max 需要非空一维数组", ""))
      }
      let first = match r2c_dim_extreme_arg(st, items[0], locals, depth) {
        Err(err) => return Err(err)
        Ok(d) => d
      }
      for i in 1..<items.length() {
        if strip_group(items[i]) is EArray(_, _) {
          return Err(
            ctx_diag(
              st.ctx, "params", sp, "min/max 仅支持一维数组/数列", "",
            ),
          )
        }
        let di = match r2c_dim_extreme_arg(st, items[i], locals, depth) {
          Err(err) => return Err(err)
          Ok(d) => d
        }
        r2c_dim_push(
          st,
          r2c_dimexpr_sub(di, first),
          Some(di),
          Some(first),
          sp,
          "min/max 的各项必须同量纲",
        )
      }
      Ok(first)
    }
    _ => r2c_dim_expr(st, e, locals, depth)
  }
}

///|
/// 已知值查询（scope → each 索引 → env）；不解析公式/常量。
fn r2c_lookup_known(
  ctx : Ctx,
  scope : Map[String, Value],
  name : String,
) -> Value? {
  match scope.get(name) {
    Some(v) => return Some(v)
    None => ()
  }
  let mut i = ctx.indexes.length() - 1
  while i >= 0 {
    let pair = ctx.indexes[i]
    if pair.0 == name {
      return Some(VInt(pair.1))
    }
    i -= 1
  }
  ctx.env.get(name)
}

///|
/// 有理数 RREF（就地修改 mat；rows × (cols+3)）。返回 (主元列, 主元行)。
fn r2c_rat_rref(
  mat : Array[Array[R2Rat]],
  rows : Int,
  cols : Int,
) -> (Array[Int], Array[Int]) {
  let piv_cols : Array[Int] = []
  let piv_rows : Array[Int] = []
  let mut rank = 0
  for col in 0..<cols {
    if rank >= rows {
      break
    }
    let mut p = -1
    for i in rank..<rows {
      if !r2c_rat_is_zero(mat[i][col]) {
        p = i
        break
      }
    }
    if p < 0 {
      continue
    }
    if p != rank {
      let tr = mat[rank]
      mat[rank] = mat[p]
      mat[p] = tr
    }
    let piv = mat[rank][col]
    for j in 0..<(cols + 3) {
      mat[rank][j] = r2c_rat_div(mat[rank][j], piv)
    }
    for i in 0..<rows {
      if i == rank {
        continue
      }
      let factor = mat[i][col]
      if !r2c_rat_is_zero(factor) {
        for j in 0..<(cols + 3) {
          mat[i][j] = r2c_rat_sub(mat[i][j], r2c_rat_mul(factor, mat[rank][j]))
        }
      }
    }
    piv_cols.push(col)
    piv_rows.push(rank)
    rank = rank + 1
  }
  (piv_cols, piv_rows)
}

///|
/// 量纲推断结果。
priv struct R2DimInference {
  dims : Array[R2Dim]
  has_evidence : Bool
}

///|
/// 对已解析的方程列表与未知量名做完整符号量纲检查与未知量量纲推断。
fn r2c_infer_dims(
  ctx : Ctx,
  scope : Map[String, Value],
  var_names : Array[String],
  eqs : Array[(Expr, Expr)],
) -> Result[R2DimInference, Diagnostic] {
  let n = var_names.length()
  let vars : Map[String, Int] = Map([])
  for i in 0..<n {
    vars[var_names[i]] = i
  }
  // 预填由 var 声明/已赋值测量量固定的未知量量纲（即使该变量未在方程中出现）
  let fixed : Array[R2Dim?] = Array::make(n, None)
  let mut evidence = false
  let fallback_span = if eqs.length() > 0 {
    span_of(eqs[0].0)
  } else {
    span_of_placeholder()
  }
  for i in 0..<n {
    match ctx.env.get(var_names[i]) {
      Some(VVar(info)) => {
        let d = match r2c_dim_of_atoms(ctx, info.unit, fallback_span) {
          Err(e) => return Err(e)
          Ok(d) => d
        }
        fixed[i] = Some(d)
        if !r2c_dim_is_zero(d) {
          evidence = true
        }
      }
      Some(VMeasure(m)) => {
        let d = match r2c_dim_of_atoms(ctx, m.unit, fallback_span) {
          Err(e) => return Err(e)
          Ok(d) => d
        }
        fixed[i] = Some(d)
        if !r2c_dim_is_zero(d) {
          evidence = true
        }
      }
      _ => ()
    }
  }
  let st : R2DimState = {
    ctx,
    scope,
    vars,
    fixed_dims: fixed,
    constraints: [],
    sqrt_args: [],
    has_dim_evidence: evidence,
  }
  let locals : Map[String, R2DimExpr] = Map([])
  for eq in eqs {
    let (l, r) = eq
    let dl = match r2c_dim_expr(st, l, locals, 0) {
      Err(e) => return Err(e)
      Ok(d) => d
    }
    let dr = match r2c_dim_expr(st, r, locals, 0) {
      Err(e) => return Err(e)
      Ok(d) => d
    }
    r2c_dim_push(
      st,
      r2c_dimexpr_sub(dl, dr),
      Some(dl),
      Some(dr),
      span_of(l),
      "方程两侧量纲必须相同",
    )
  }
  // 组装有理数线性系统：每行 n 个系数 + 3 个 RHS（−c_m, −c_k, −c_s）。
  let k = st.constraints.length()
  let mat : Array[Array[R2Rat]] = []
  for c in st.constraints {
    let row : Array[R2Rat] = []
    for j in 0..<n {
      let mut v = r2c_rat_zero()
      for co in c.e.coefs {
        if co.0 == j {
          v = r2c_rat_add(v, co.1)
        }
      }
      row.push(v)
    }
    row.push(r2c_rat_neg(c.e.cm))
    row.push(r2c_rat_neg(c.e.ck))
    row.push(r2c_rat_neg(c.e.cs))
    mat.push(row)
  }
  let (piv_cols, piv_rows) = r2c_rat_rref(mat, k, n)
  // 检测矛盾：全零系数行有非零 RHS
  let mut conflict = false
  for i in 0..<k {
    let mut all_zero = true
    for j in 0..<n {
      if !r2c_rat_is_zero(mat[i][j]) {
        all_zero = false
      }
    }
    if all_zero &&
      (!r2c_rat_is_zero(mat[i][n]) ||
      !r2c_rat_is_zero(mat[i][n + 1]) ||
      !r2c_rat_is_zero(mat[i][n + 2])) {
      conflict = true
    }
  }
  // 先构造一个"自由元取 0"的量纲赋值（即使矛盾也用于错误定位）。
  let raw_m : Array[R2Rat] = Array::make(n, r2c_rat_zero())
  let raw_k : Array[R2Rat] = Array::make(n, r2c_rat_zero())
  let raw_s : Array[R2Rat] = Array::make(n, r2c_rat_zero())
  for r in 0..<piv_rows.length() {
    let row = piv_rows[r]
    let col = piv_cols[r]
    raw_m[col] = mat[row][n]
    raw_k[col] = mat[row][n + 1]
    raw_s[col] = mat[row][n + 2]
  }
  let assigned : Array[R2Dim] = []
  for j in 0..<n {
    assigned.push({
      m: r2c_rat_to_int(raw_m[j]),
      k: r2c_rat_to_int(raw_k[j]),
      s: r2c_rat_to_int(raw_s[j]),
    })
  }
  if conflict {
    // 优先找一条"左右两侧在赋值下具体不等"的约束来定位。
    for c in st.constraints {
      match (c.left, c.right) {
        (Some(l), Some(r)) => {
          let dl = r2c_dimexpr_eval(l, assigned)
          let dr = r2c_dimexpr_eval(r, assigned)
          if !r2c_dim_equal(dl, dr) {
            return Err(
              ctx_diag(
                ctx,
                "dimension",
                c.span,
                "量纲不一致：\{c.what}（左侧为 \{r2c_dim_label(dl)}，右侧为 \{r2c_dim_label(dr)}）",
                "请检查单位/量纲声明；未知量可用 var x @单位 预先声明",
              ),
            )
          }
        }
        _ => ()
      }
    }
    // 兜底：报告第一条约束
    let sp = if k > 0 { st.constraints[0].span } else { span_of_placeholder() }
    return Err(
      ctx_diag(
        ctx,
        "dimension",
        sp,
        "量纲约束相互矛盾，无法为未知量分配一致量纲",
        "请检查方程中的单位；可用 var x @单位 明确声明未知量量纲",
      ),
    )
  }
  // 整数化与自由量纲处理
  let dims : Array[R2Dim] = Array::make(n, r2c_dim_zero())
  let free_idx : Array[Int] = []
  let is_piv : Array[Bool] = Array::make(n, false)
  for j in 0..<n {
    match st.fixed_dims[j] {
      Some(fd) => {
        dims[j] = fd
        is_piv[j] = true
      }
      None => ()
    }
  }
  for r in 0..<piv_cols.length() {
    let c = piv_cols[r]
    if !is_piv[c] {
      is_piv[c] = true
    }
  }
  for j in 0..<n {
    if st.fixed_dims[j] is Some(_) {
      continue
    }
    if !is_piv[j] {
      free_idx.push(j)
      continue
    }
    if !r2c_rat_is_int(raw_m[j]) ||
      !r2c_rat_is_int(raw_k[j]) ||
      !r2c_rat_is_int(raw_s[j]) {
      let sp = if k > 0 { st.constraints[0].span } else { span_of_placeholder() }
      return Err(
        ctx_diag(
          ctx,
          "dimension",
          sp,
          "方程推断出的 \{var_names[j]} 量纲指数不是整数（无法用 m/kg/s 的整数次幂表示）",
          "请检查开方或幂运算；可改用 var \{var_names[j]} @单位 声明",
        ),
      )
    }
    dims[j] = {
      m: r2c_rat_to_int(raw_m[j]),
      k: r2c_rat_to_int(raw_k[j]),
      s: r2c_rat_to_int(raw_s[j]),
    }
  }
  if free_idx.length() > 0 {
    if st.has_dim_evidence {
      let j = free_idx[0]
      let sp = if eqs.length() > 0 {
        span_of(eqs[0].0)
      } else {
        span_of_placeholder()
      }
      return Err(
        ctx_diag(
          ctx,
          "dimension",
          sp,
          "无法由声明/已知参数/方程推断未知量 \{var_names[j]} 的量纲；请用 var \{var_names[j]} @单位 声明",
          "请用 var \{var_names[j]} @单位 预声明；例如 var \{var_names[j]} @m 或 @s",
        ),
      )
    }
    // 纯数问题：无任何带量纲证据 → 自由量纲默认无量纲
    for j in free_idx {
      dims[j] = r2c_dim_zero()
    }
  }
  // sqrt 参数量纲的各分量必须是偶数
  for sa in st.sqrt_args {
    let (ae, sp) = sa
    let d = r2c_dimexpr_eval(ae, dims)
    if d.m % 2L != 0L || d.k % 2L != 0L || d.s % 2L != 0L {
      return Err(
        ctx_diag(
          ctx,
          "dimension",
          sp,
          "量纲错误：sqrt 要求参数各量纲指数均为偶数（当前为 \{r2c_dim_label(d)}）",
          "可改写为幂次或检查单位；结果的量纲指数须为整数",
        ),
      )
    }
  }
  Ok({ dims, has_evidence: st.has_dim_evidence })
}

///|
/// 占位 Span（用于没有具体表达式位置的兜底诊断；不产生正常路径）。
fn span_of_placeholder() -> Span {
  { line: 1, col_start: 1, col_end: 1 }
}

// ===========================================================================
// 三、方程/未知量/初值参数解析与公共辅助
// ===========================================================================

///|
/// 线性系统数值参数（行/列均衡后相对容差；病态条件数阈值；代回验证阈值）。
let r2c_rank_tol : Double = 1.0e-13

///|
let r2c_ill_cond : Double = 1.0e10

///|
let r2c_verify_tol : Double = 1.0e-7

///|
/// 保留名检查（新内置名/关键字；A 的 reserved_kind 合入后同样覆盖）。
fn r2c_is_reserved_unknown(name : String) -> Bool {
  match reserved_kind(name) {
    Some(_) => true
    None => {
      let mut hit = false
      for c in [
        "solve", "nsolve", "each", "scatter", "table", "sqrt", "sin", "cos",
        "tan", "asin", "acos", "atan", "ln", "exp", "abs", "min", "max", "pi",
        "e", "true", "false", "and", "or", "xor", "not", "in",
      ] {
        if ascii_eq_ci(name, c) {
          hit = true
        }
      }
      hit
    }
  }
}

///|
/// 单个方程：EEq 或 ECompare([lhs,rhs],["=="])；其余报 params 并定位。
fn r2c_as_equation(
  ctx : Ctx,
  e : Expr,
) -> Result[(Expr, Expr), Diagnostic] {
  let s = strip_group(e)
  match s {
    EEq(l, r, _) => Ok((strip_group(l), strip_group(r)))
    ECompare(ops, cmps, sp) =>
      if ops.length() == 2 && cmps.length() == 1 && cmps[0] == "==" {
        Ok((strip_group(ops[0]), strip_group(ops[1])))
      } else {
        Err(
          ctx_diag(
            ctx,
            "params",
            sp,
            "方程参数需为单个 == 等式；不能直接放比较链/条件",
            "例如 x^2==4 或 {x+y==2, x-y==1}；多个条件请用 && 连接后作为约束使用",
          ),
        )
      }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span_of(e),
          "需要是用 == 连接的方程",
          "例如 solve[t^2==4, t] 或 solve[{2*x+y==5, x-y==1}, {x,y}]",
        ),
      )
  }
}

///|
/// 把 solve/nsolve 的方程参数（单个方程、EArray、或嵌套 EArray）展开为方程列表。
fn r2c_parse_eq_list(
  ctx : Ctx,
  e : Expr,
  fname : String,
) -> Result[Array[(Expr, Expr)], Diagnostic] {
  let leaves : Array[Expr] = []
  let queue : Array[Expr] = [strip_group(e)]
  let mut idx = 0
  while idx < queue.length() {
    let cur = strip_group(queue[idx])
    idx += 1
    match cur {
      EArray(items, _) => {
        for it in items {
          queue.push(it)
        }
      }
      _ => leaves.push(cur)
    }
  }
  if leaves.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span_of(e),
        "\{fname} 的方程列表不能为空",
        "例如 \{fname}[{2*x+y==5, x-y==1}, {x,y}]",
      ),
    )
  }
  let out : Array[(Expr, Expr)] = []
  for leaf in leaves {
    match r2c_as_equation(ctx, leaf) {
      Err(d) => return Err(d)
      Ok(eq) => out.push(eq)
    }
  }
  Ok(out)
}

///|
/// 展开未知量列表（支持 EArray 嵌套）为 EVar 列表，并校验保留名与重复。
fn r2c_parse_var_list(
  ctx : Ctx,
  e : Expr,
  fname : String,
  is_old_solve : Bool,
) -> Result[Array[Expr], Diagnostic] {
  let s = strip_group(e)
  if is_old_solve {
    match s {
      EVar(_, _) => return Ok([s])
      EArray(_, sp) =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            sp,
            "旧语法 solve[方程, 未知量] 的未知量需要单个变量名",
            "多变量/方程组请用 solve[{eqs}, {x,y}]",
          ),
        )
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(e),
            "solve 的第二参数需要是未知量名",
            "试试 solve[t^2==4, t]",
          ),
        )
    }
  }
  let leaves : Array[Expr] = []
  let queue : Array[Expr] = [s]
  let mut idx = 0
  while idx < queue.length() {
    let cur = strip_group(queue[idx])
    idx += 1
    match cur {
      EArray(items, _) => {
        for it in items {
          queue.push(it)
        }
      }
      _ => leaves.push(cur)
    }
  }
  if leaves.length() == 0 {
    return Err(
      ctx_diag(
        ctx, "params", span_of(e), "\{fname} 的未知量列表不能为空", "",
      ),
    )
  }
  let out : Array[Expr] = []
  let seen : Array[String] = []
  for leaf in leaves {
    match leaf {
      EVar(n, sp) => {
        if r2c_is_reserved_unknown(n) {
          return Err(
            ctx_diag(
              ctx,
              "params",
              sp,
              "\{fname} 的未知量不能是保留名:\{n}",
              "请改用普通变量名（如 x、t）",
            ),
          )
        }
        if seen.contains(n) {
          return Err(
            ctx_diag(
              ctx,
              "params",
              sp,
              "\{fname} 的未知量重复:\{n}",
              "每个未知量只列一次",
            ),
          )
        }
        seen.push(n)
        out.push(leaf)
      }
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(leaf),
            "\{fname} 的未知量列表只能包含变量名",
            "例如 {x, y}",
          ),
        )
    }
  }
  Ok(out)
}

///|
/// 从未知量列表的 EVar 节点提取名字与 Span。
fn r2c_var_names(var_exprs : Array[Expr]) -> (Array[String], Array[Span]) {
  let names : Array[String] = []
  let spans : Array[Span] = []
  for ve in var_exprs {
    match strip_group(ve) {
      EVar(n, sp) => {
        names.push(n)
        spans.push(sp)
      }
      _ => {
        names.push("")
        spans.push(span_of(ve))
      }
    }
  }
  (names, spans)
}

///|
/// 未知量的声明/已赋值显示单位（VVar 声明 或 env 中同名 VMeasure）。
fn r2c_declared_atoms(
  ctx : Ctx,
  name : String,
) -> Array[UnitAtom]? {
  match ctx.env.get(name) {
    Some(VVar(info)) => Some(info.unit.copy())
    Some(VMeasure(m)) => Some(m.unit.copy())
    _ => None
  }
}

///|
/// 规范值 canonical 按显示单位转成 Value（dim 为 0 → VReal；否则 sigma=0 的 VMeasure）。
fn r2c_value_from_canonical(
  ctx : Ctx,
  dim : R2Dim,
  canonical : Double,
  display_atoms : Array[UnitAtom]?,
  span : Span,
  name : String,
) -> Result[Value, Diagnostic] {
  if !d_finite(canonical) {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span,
        "解 \{name} 不是有限实数（数值溢出或病态）",
        "请检查数据尺度/单位；病态时补充或修正数据",
      ),
    )
  }
  if r2c_dim_is_zero(dim) {
    return Ok(VReal(canonical))
  }
  // 选显示单位：声明/初值单位（须与推断量纲一致）→ 否则规范基本单位
  let mut atoms : Array[UnitAtom] = []
  match display_atoms {
    Some(a) =>
      if a.length() > 0 {
        match r2c_dim_of_atoms(ctx, a, span) {
          Ok(ad) =>
            if r2c_dim_equal(ad, dim) {
              atoms = a.copy()
            }
          Err(_) => ()
        }
      }
    None => ()
  }
  if atoms.length() == 0 {
    atoms = r2c_dim_atoms(dim)
  }
  let f = match unit_factor(atoms) {
    Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
    Ok(f) => f
  }
  if !(d_finite(f) && f > 0.0) {
    return Err(
      ctx_diag(
        ctx, "dimension", span, "单位换算倍率无效（\{name}）", "",
      ),
    )
  }
  let disp = canonical / f
  if !d_finite(disp) {
    return Err(
      ctx_diag(
        ctx,
        "dimension",
        span,
        "解 \{name} 换算到显示单位后不是有限实数",
        "请检查单位尺度",
      ),
    )
  }
  match measure_make_plain(disp, atoms, "solve") {
    Ok(m) => Ok(VMeasure(m))
    Err(s) => Err(ctx_diag(ctx, "dimension", span, s, ""))
  }
}

///|
/// 判断表达式是否使用了带 ± 不确定度的测量量（用于"按中心值求解"标注）。
fn r2c_expr_uses_uncertain_measure(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
  unknown : Map[String, Int],
  bound : Array[String],
  depth : Int,
) -> Bool {
  match strip_group(e) {
    EMeasure(_, sigma, _, _, _, _, _) =>
      match sigma {
        Some(_) => true
        None => false
      }
    EVar(name, _) => {
      if unknown.contains(name) || bound.contains(name) {
        return false
      }
      match r2c_lookup_known(ctx, scope, name) {
        Some(VMeasure(m)) => m.sigma_canonical > 0.0
        _ => false
      }
    }
    ENeg(x, _) =>
      r2c_expr_uses_uncertain_measure(ctx, x, scope, unknown, bound, depth)
    EBinop(_, l, r, _) =>
      r2c_expr_uses_uncertain_measure(ctx, l, scope, unknown, bound, depth) ||
      r2c_expr_uses_uncertain_measure(ctx, r, scope, unknown, bound, depth)
    ECall(name, args, _) => {
      let mut any = false
      for a in args {
        if r2c_expr_uses_uncertain_measure(
          ctx, a, scope, unknown, bound, depth,
        ) {
          any = true
        }
      }
      if any || depth >= 16 {
        any
      } else {
        match resolve_formula(ctx, name) {
          Some(def) => {
            let nb = bound.copy()
            for p in def.params {
              nb.push(p)
            }
            match def.body {
              SExpr(be) =>
                r2c_expr_uses_uncertain_measure(
                  ctx, be, scope, unknown, nb, depth + 1,
                )
              _ => any
            }
          }
          None => any
        }
      }
    }
    EArray(items, _) => {
      let mut any = false
      for it in items {
        if r2c_expr_uses_uncertain_measure(
          ctx, it, scope, unknown, bound, depth,
        ) {
          any = true
        }
      }
      any
    }
    _ => false
  }
}

///|
/// 数值格式化（诊断 message 用）。
fn r2c_fmt(d : Double) -> String {
  d.to_string()
}

///|
/// 表达式中是否出现字面测量量或 env 测量值（区分"纯数单变量"以决定旧精确多项式路径）。
fn r2c_expr_has_measure_node(
  ctx : Ctx,
  e : Expr,
  scope : Map[String, Value],
  unknown : Map[String, Int],
  bound : Array[String],
  depth : Int,
) -> Bool {
  match strip_group(e) {
    EMeasure(_, _, _, _, _, _, _) => true
    EVar(name, _) => {
      if unknown.contains(name) || bound.contains(name) {
        return false
      }
      match r2c_lookup_known(ctx, scope, name) {
        Some(VMeasure(_)) => true
        _ => false
      }
    }
    ENeg(x, _) =>
      r2c_expr_has_measure_node(ctx, x, scope, unknown, bound, depth)
    EBinop(_, l, r, _) =>
      r2c_expr_has_measure_node(ctx, l, scope, unknown, bound, depth) ||
      r2c_expr_has_measure_node(ctx, r, scope, unknown, bound, depth)
    ECall(_, args, _) => {
      let mut any = false
      for a in args {
        if r2c_expr_has_measure_node(ctx, a, scope, unknown, bound, depth) {
          any = true
        }
      }
      any
    }
    EArray(items, _) => {
      let mut any = false
      for it in items {
        if r2c_expr_has_measure_node(ctx, it, scope, unknown, bound, depth) {
          any = true
        }
      }
      any
    }
    _ => false
  }
}

// ===========================================================================
// 四、线性化：把方程化为关于未知量规范值的一次式（常数 + Σ a_j x_j）
// ===========================================================================

///|
priv struct R2LinForm {
  c : Double
  a : Array[Double]
}

///|
priv struct R2LinState {
  ctx : Ctx
  scope : Map[String, Value]
  vars : Map[String, Int]
  n : Int
  var_names : Array[String]
  stack : Array[String]
}

///|
fn r2c_lin_const(n : Int, c : Double) -> R2LinForm {
  { c, a: Array::make(n, 0.0) }
}

///|
fn r2c_lin_has_dep(f : R2LinForm) -> Bool {
  let mut dep = false
  for v in f.a {
    if v != 0.0 {
      dep = true
    }
  }
  dep
}

///|
fn r2c_lin_add(a : R2LinForm, b : R2LinForm, sign : Double) -> R2LinForm {
  let out : Array[Double] = []
  for i in 0..<a.a.length() {
    out.push(a.a[i] + sign * b.a[i])
  }
  { c: a.c + sign * b.c, a: out }
}

///|
fn r2c_nl_solve_diag(
  ctx : Ctx,
  span : Span,
  msg : String,
) -> Diagnostic {
  ctx_diag(
    ctx,
    "solve",
    span,
    msg + "；solve 仅支持线性方程组与一元 1–5 次多项式；非线性方程/方程组请改用 nsolve",
    "非线性方程/方程组请用 nsolve[方程, {x, 初值}]（数值局部求根）",
  )
}

///|
/// 常量数学函数求值（线性化中参数均为常数时使用；返回规范数值）。
fn r2c_const_math_value(
  ctx : Ctx,
  args : Array[Double],
  fname : String,
  span : Span,
) -> Result[Double, Diagnostic] {
  if fname == "min" || fname == "max" {
    if args.length() == 0 {
      return Err(
        ctx_diag(ctx, "params", span, "\{fname} 需要至少 1 个参数", ""),
      )
    }
    let mut best = args[0]
    for i in 1..<args.length() {
      if (fname == "min" && args[i] < best) ||
        (fname == "max" && args[i] > best) {
        best = args[i]
      }
    }
    return Ok(best)
  }
  if args.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "\{fname} 需要 1 个参数,收到 \{args.length()} 个",
        "",
      ),
    )
  }
  match r2c_math_real(ctx, fname, args[0], span) {
    Err(d) => Err(d)
    Ok(VReal(v)) => Ok(v)
    Ok(_) => Ok(0.0)
  }
}

///|
/// 表达式是否提及某个变量名（沿语法树；用于形参指数判定）。
fn r2c_expr_mentions_var(
  ctx : Ctx,
  e : Expr,
  name : String,
  depth : Int,
) -> Bool {
  match strip_group(e) {
    EVar(n, _) => n == name
    ENeg(x, _) => r2c_expr_mentions_var(ctx, x, name, depth)
    EBinop(_, l, r, _) =>
      r2c_expr_mentions_var(ctx, l, name, depth) ||
      r2c_expr_mentions_var(ctx, r, name, depth)
    ECall(_, args, _) => {
      let mut any = false
      for a in args {
        if r2c_expr_mentions_var(ctx, a, name, depth) {
          any = true
        }
      }
      any
    }
    EArray(items, _) => {
      let mut any = false
      for it in items {
        if r2c_expr_mentions_var(ctx, it, name, depth) {
          any = true
        }
      }
      any
    }
    EEq(l, r, _) =>
      r2c_expr_mentions_var(ctx, l, name, depth) ||
      r2c_expr_mentions_var(ctx, r, name, depth)
    _ => false
  }
}

///|
/// 线性化主函数：返回常数 + Σ a_j x_j（x_j 为规范单位值）。
fn r2c_linearize(
  st : R2LinState,
  e : Expr,
  locals : Map[String, R2LinForm],
) -> Result[R2LinForm, Diagnostic] {
  let ctx = st.ctx
  let span = span_of(e)
  match e {
    ELitInt(v, _, _) => Ok(r2c_lin_const(st.n, v.to_double()))
    ELitReal(v, _, _) =>
      if !d_finite(v) {
        Err(ctx_diag(ctx, "domain", span, "方程中出现非有限数值", ""))
      } else {
        Ok(r2c_lin_const(st.n, v))
      }
    EMeasure(center, _, _, _, atoms, sp, _) => {
      let f = match unit_factor(atoms) {
        Err(e2) => return Err(ctx_diag(ctx, "dimension", sp, e2, ""))
        Ok(f) => f
      }
      let c = center * f
      if !d_finite(c) {
        return Err(ctx_diag(ctx, "domain", sp, "方程中的测量量换算后非有限", ""))
      }
      Ok(r2c_lin_const(st.n, c))
    }
    EGroup(x, _) => {
      r2c_linearize(st, x, locals)
    }
    ENeg(x, _) =>
      match r2c_linearize(st, x, locals) {
        Err(d) => Err(d)
        Ok(f) => Ok(r2c_lin_add(r2c_lin_const(st.n, 0.0), f, -1.0))
      }
    EVar(name, sp) => {
      match locals.get(name) {
        Some(f) => return Ok(f)
        None => ()
      }
      match st.vars.get(name) {
        Some(idx) => {
          let a : Array[Double] = Array::make(st.n, 0.0)
          a[idx] = 1.0
          return Ok({ c: 0.0, a })
        }
        None => ()
      }
      match r2c_lookup_known(ctx, st.scope, name) {
        Some(v) =>
          match v {
            VInt(i) => Ok(r2c_lin_const(st.n, i.to_double()))
            VReal(d) =>
              if !d_finite(d) {
                Err(ctx_diag(ctx, "domain", sp, "方程中出现非有限数值", ""))
              } else {
                Ok(r2c_lin_const(st.n, d))
              }
            VMeasure(m) => {
              if !d_finite(m.center_canonical) {
                return Err(
                  ctx_diag(ctx, "domain", sp, "方程中出现非有限数值", ""),
                )
              }
              Ok(r2c_lin_const(st.n, m.center_canonical))
            }
            VVar(info) =>
              Err(
                ctx_diag(
                  ctx,
                  "params",
                  sp,
                  "变量 \{info.name} 已声明但尚未赋值,不能作为已知参数；请先赋值或把它列入未知量",
                  "",
                ),
              )
            VFormula(_) =>
              Err(ctx_diag(ctx, "params", sp, "公式名不能参与数值运算", ""))
            _ =>
              Err(
                ctx_diag(
                  ctx,
                  "params",
                  sp,
                  "方程中名称 \{name} 的值不是数值/测量量",
                  "",
                ),
              )
          }
        None => {
          if ctx.formulas.contains(name) {
            return Err(
              ctx_diag(ctx, "params", sp, "公式名不能参与数值运算", ""),
            )
          }
          if ascii_eq_ci(name, "pi") {
            return Ok(r2c_lin_const(st.n, pi_value()))
          }
          if ascii_eq_ci(name, "e") {
            return Ok(r2c_lin_const(st.n, d_e()))
          }
          match reserved_kind(name) {
            Some(kind) =>
              Err(
                ctx_diag(
                  ctx,
                  "undefined",
                  sp,
                  "\{name} 是保留的\{kind}名,不能作为变量使用",
                  "",
                ),
              )
            None =>
              Err(ctx_diag(ctx, "undefined", sp, "未定义的名称 \{name}", ""))
          }
        }
      }
    }
    EBinop(op, l, r, sp) =>
      match op {
        "+" | "-" =>
          match r2c_linearize(st, l, locals) {
            Err(d) => Err(d)
            Ok(lf) =>
              match r2c_linearize(st, r, locals) {
                Err(d) => Err(d)
                Ok(rf) =>
                  Ok(
                    r2c_lin_add(
                      lf,
                      rf,
                      if op == "+" { 1.0 } else { -1.0 },
                    ),
                  )
              }
          }
        "*" =>
          match r2c_linearize(st, l, locals) {
            Err(d) => Err(d)
            Ok(lf) =>
              match r2c_linearize(st, r, locals) {
                Err(d) => Err(d)
                Ok(rf) =>
                  if r2c_lin_has_dep(lf) && r2c_lin_has_dep(rf) {
                    Err(
                      r2c_nl_solve_diag(
                        ctx, sp, "未知量相乘形成二次及以上项",
                      ),
                    )
                  } else {
                    let out : Array[Double] = []
                    for j in 0..<st.n {
                      let v = lf.c * rf.a[j] + rf.c * lf.a[j]
                      if !d_finite(v) {
                        return Err(
                          ctx_diag(ctx, "domain", sp, "线性化系数非有限", ""),
                        )
                      }
                      out.push(v)
                    }
                    let c0 = lf.c * rf.c
                    if !d_finite(c0) {
                      return Err(
                        ctx_diag(ctx, "domain", sp, "线性化常数项非有限", ""),
                      )
                    }
                    Ok({ c: c0, a: out })
                  }
              }
          }
        "/" =>
          match r2c_linearize(st, l, locals) {
            Err(d) => Err(d)
            Ok(lf) =>
              match r2c_linearize(st, r, locals) {
                Err(d) => Err(d)
                Ok(rf) =>
                  if r2c_lin_has_dep(rf) {
                    Err(
                      r2c_nl_solve_diag(
                        ctx, sp, "未知量出现在分母（分式非线性）",
                      ),
                    )
                  } else if rf.c == 0.0 {
                    Err(ctx_diag(ctx, "domain", sp, "方程中出现除零", ""))
                  } else {
                    let out : Array[Double] = []
                    for j in 0..<st.n {
                      out.push(lf.a[j] / rf.c)
                    }
                    let c0 = lf.c / rf.c
                    if !d_finite(c0) {
                      return Err(
                        ctx_diag(ctx, "domain", sp, "线性化系数非有限", ""),
                      )
                    }
                    Ok({ c: c0, a: out })
                  }
              }
          }
        "^" => {
          let base = match r2c_linearize(st, l, locals) {
            Err(d) => return Err(d)
            Ok(f) => f
          }
          let mut dynamic = r2c_expr_has_unknown(ctx, r, st.vars, [], 0)
          if !dynamic {
            let mut uses_local = false
            for nm, _ in locals {
              if r2c_expr_mentions_var(ctx, r, nm, 0) {
                uses_local = true
              }
            }
            if uses_local {
              dynamic = true
            }
          }
          if dynamic {
            return Err(
              r2c_nl_solve_diag(ctx, sp, "幂指数含未知量/形参（非线性）"),
            )
          }
          let k = match r2c_try_const_number(ctx, r, st.scope) {
            Some(k) => k
            None =>
              return Err(
                r2c_nl_solve_diag(ctx, sp, "幂指数无法确定为常数（非线性）"),
              )
          }
          let mx = if d_abs(k) > 1.0 { d_abs(k) } else { 1.0 }
          let rounded = k.round()
          if d_abs(k - rounded) > 1.0e-9 * mx {
            if r2c_lin_has_dep(base) {
              return Err(
                r2c_nl_solve_diag(ctx, sp, "未知量的非整数次幂（非线性）"),
              )
            }
            match d_pow(base.c, k) {
              Err(s) => return Err(ctx_diag(ctx, "domain", sp, s, ""))
              Ok(v) =>
                if !d_finite(v) {
                  return Err(ctx_diag(ctx, "domain", sp, "幂结果非有限", ""))
                } else {
                  return Ok(r2c_lin_const(st.n, v))
                }
            }
          }
          let ki = rounded.to_int64()
          if ki == 0L {
            return Ok(r2c_lin_const(st.n, 1.0))
          }
          if !r2c_lin_has_dep(base) {
            match d_pow(base.c, k) {
              Err(s) => return Err(ctx_diag(ctx, "domain", sp, s, ""))
              Ok(v) =>
                if !d_finite(v) {
                  return Err(ctx_diag(ctx, "domain", sp, "幂结果非有限", ""))
                } else {
                  return Ok(r2c_lin_const(st.n, v))
                }
            }
          }
          if ki == 1L {
            return Ok(base)
          }
          Err(
            r2c_nl_solve_diag(
              ctx, sp, "未知量出现 \{ki} 次幂（高于一次）",
            ),
          )
        }
        _ => Err(ctx_diag(ctx, "params", sp, "未知的运算符 \{op}", ""))
      }
    ERange(_, _, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "方程中不能使用范围", ""))
    EEq(_, _, sp) => Err(ctx_diag(ctx, "params", sp, "方程中不能嵌套方程", ""))
    EBool(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "布尔值不能参与数值方程", ""))
    EMissing(sp) =>
      Err(ctx_diag(ctx, "params", sp, "缺测值 _ 不能参与数值方程", ""))
    ECompare(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "条件比较不能作为数值方程的一部分", ""))
    ENot(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "逻辑表达式不能参与数值方程", ""))
    EIter(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "迭代器表达式不能参与数值方程", ""))
    EIndex(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "索引表达式不能参与数值方程", ""))
    EProperty(_, _, sp) =>
      Err(ctx_diag(ctx, "params", sp, "属性访问不能参与数值方程", ""))
    ETable(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "表格不能参与数值方程", ""))
    EArray(_, sp) =>
      Err(ctx_diag(ctx, "params", sp, "数组不能直接参与数值方程", ""))
    ECall(name, args, sp) => {
      let f = r2c_math_canonical(name)
      let is_math = f
        is ("sqrt" | "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "ln"
        | "exp" | "abs" | "min" | "max")
      if is_math {
        let vals : Array[Double] = []
        if f == "min" || f == "max" {
          if args.length() == 0 {
            return Err(
              ctx_diag(ctx, "params", sp, "\{f} 需要至少 1 个参数", ""),
            )
          }
          for a in args {
            match strip_group(a) {
              EArray(items, _) => {
                for it in items {
                  if strip_group(it) is EArray(_, _) {
                    return Err(
                      ctx_diag(
                        ctx, "params", sp, "\{f} 仅支持一维数组/数列", "",
                      ),
                    )
                  }
                  let lf = match r2c_linearize(st, it, locals) {
                    Err(d) => return Err(d)
                    Ok(v) => v
                  }
                  if r2c_lin_has_dep(lf) {
                    return Err(
                      r2c_nl_solve_diag(
                        ctx, sp, "\{f} 内含未知量（分段非线性）",
                      ),
                    )
                  }
                  vals.push(lf.c)
                }
              }
              _ => {
                let lf = match r2c_linearize(st, a, locals) {
                  Err(d) => return Err(d)
                  Ok(v) => v
                }
                if r2c_lin_has_dep(lf) {
                  return Err(
                    r2c_nl_solve_diag(
                      ctx, sp, "\{f} 内含未知量（分段非线性）",
                    ),
                  )
                }
                vals.push(lf.c)
              }
            }
          }
          let v = match r2c_const_math_value(ctx, vals, f, sp) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
          return Ok(r2c_lin_const(st.n, v))
        }
        if args.length() != 1 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              sp,
              "\{f} 需要 1 个参数,收到 \{args.length()} 个",
              "",
            ),
          )
        }
        let lf = match r2c_linearize(st, args[0], locals) {
          Err(d) => return Err(d)
          Ok(v) => v
        }
        if r2c_lin_has_dep(lf) {
          return Err(
            r2c_nl_solve_diag(ctx, sp, "\{f} 内含未知量（非线性函数）"),
          )
        }
        let v = match r2c_const_math_value(ctx, [lf.c], f, sp) {
          Err(d) => return Err(d)
          Ok(v) => v
        }
        return Ok(r2c_lin_const(st.n, v))
      }
      if ascii_eq_ci(name, "pi") || ascii_eq_ci(name, "e") {
        return Err(
          ctx_diag(ctx, "params", sp, "\{name} 是常量,不能作为函数调用", ""),
        )
      }
      if ascii_eq_ci(name, "solve") ||
        ascii_eq_ci(name, "nsolve") ||
        ascii_eq_ci(name, "each") ||
        ascii_eq_ci(name, "scatter") ||
        ascii_eq_ci(name, "table") {
        return Err(
          ctx_diag(ctx, "params", sp, "方程中不能嵌套调用 \{name}", ""),
        )
      }
      match resolve_formula(ctx, name) {
        Some(def) => {
          if def.outputs.length() > 0 {
            return Err(
              ctx_diag(ctx, "solve", sp, "方程中不能使用带回写的公式", ""),
            )
          }
          if args.length() != def.params.length() {
            return Err(
              ctx_diag(
                ctx,
                "params",
                sp,
                "\{name} 需要 \{def.params.length()} 个参数,收到 \{args.length()} 个",
                "",
              ),
            )
          }
          if st.stack.contains(name) {
            return Err(ctx_diag(ctx, "limit", sp, "检测到递归调用:\{name}", ""))
          }
          if st.stack.length() >= 64 {
            return Err(
              ctx_diag(ctx, "limit", sp, "公式展开深度超过上限 64", ""),
            )
          }
          let argforms : Array[R2LinForm] = []
          for a in args {
            match r2c_linearize(st, a, locals) {
              Err(d) => return Err(d)
              Ok(v) => argforms.push(v)
            }
          }
          let body = match r2c_formula_body_expr(ctx, def, sp) {
            Err(d) => return Err(d)
            Ok(b) => b
          }
          let nl : Map[String, R2LinForm] = Map([])
          for k, v in locals {
            nl[k] = v
          }
          for i in 0..<def.params.length() {
            nl[def.params[i]] = argforms[i]
          }
          st.stack.push(name)
          let res = r2c_linearize(st, body, nl)
          let _ = st.stack.pop()
          res
        }
        None =>
          match r2c_lookup_known(ctx, st.scope, name) {
            Some(_) =>
              Err(
                ctx_diag(ctx, "params", sp, "\{name} 不是公式,不能调用", ""),
              )
            None =>
              Err(ctx_diag(ctx, "undefined", sp, "未定义的名称 \{name}", ""))
          }
      }
    }
  }
}

///|
/// 把方程列表线性化：返回 (A, b, n) 与 R2LinState。
fn r2c_extract_linear_system(
  ctx : Ctx,
  scope : Map[String, Value],
  var_names : Array[String],
  eqs : Array[(Expr, Expr)],
) -> Result[(Array[Array[Double]], Array[Double], R2LinState), Diagnostic] {
  let n = var_names.length()
  let vars : Map[String, Int] = Map([])
  for i in 0..<n {
    vars[var_names[i]] = i
  }
  let st : R2LinState = {
    ctx,
    scope,
    vars,
    n,
    var_names,
    stack: [],
  }
  let locals : Map[String, R2LinForm] = Map([])
  let a : Array[Array[Double]] = []
  let b : Array[Double] = []
  for eq in eqs {
    let (l, r) = eq
    let lf = match r2c_linearize(st, l, locals) {
      Err(d) => return Err(d)
      Ok(f) => f
    }
    let rf = match r2c_linearize(st, r, locals) {
      Err(d) => return Err(d)
      Ok(f) => f
    }
    let diff = r2c_lin_add(lf, rf, -1.0)
    for v in diff.a {
      if !d_finite(v) {
        return Err(
          ctx_diag(ctx, "solve", span_of(l), "线性方程系数非有限（数值溢出）", ""),
        )
      }
    }
    if !d_finite(diff.c) {
      return Err(
        ctx_diag(ctx, "solve", span_of(l), "线性方程常数项非有限", ""),
      )
    }
    a.push(diff.a)
    b.push(-diff.c)
  }
  Ok((a, b, st))
}

// ===========================================================================
// 五、线性方程组求解（结构识别 + 病态判别 + 结果构造）
// ===========================================================================

///|
/// 构造一个解分量。
fn r2c_solution_var(
  ctx : Ctx,
  name : String,
  dim : R2Dim,
  canonical : Double,
  display_atoms : Array[UnitAtom]?,
  state : String,
  span : Span,
) -> Result[SolutionVar, Diagnostic] {
  let v = match r2c_value_from_canonical(
    ctx, dim, canonical, display_atoms, span, name,
  ) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  Ok({ name, value: v, state })
}

///|
/// 欠定系统参数式消息（RREF + 列均衡还原到规范值）。
fn r2c_param_text(
  info : R2LinearInfo,
  var_names : Array[String],
) -> String {
  let parts : Array[String] = []
  for r in 0..<info.pivot_cols.length() {
    let p = info.pivot_cols[r]
    let cp = info.col_scale[p]
    let mut s = var_names[p] + " = " + r2c_fmt(info.rhs[r] / cp)
    for fc in info.free_cols {
      let coef = -info.rref[r][fc] * info.col_scale[fc] / cp
      if coef != 0.0 {
        if coef >= 0.0 {
          s = s + " + " + r2c_fmt(coef) + "*" + var_names[fc]
        } else {
          s = s + " - " + r2c_fmt(-coef) + "*" + var_names[fc]
        }
      }
    }
    parts.push(s)
  }
  parts.join("；")
}

///|
/// 病态线性系统的 VSolution（不返回看似精确的数值）。
fn r2c_ill_posed_solution(
  why : String,
  cond : Double,
  residual : Double,
  note : String,
) -> Value {
  let mut msg = "线性方程组病态（ill-posed）"
  if cond > 0.0 {
    msg = msg + "，条件数估计约 " + r2c_fmt(cond)
  }
  msg = msg + "：" + why +
    "。建议补充或修正数据、检查近似相关/尺度悬殊的方程，或对未知量做量纲声明后再求解；不返回不可靠的“精确解”" +
    note
  VSolution({
    kind: "ill-posed",
    vars: [],
    free_vars: [],
    residual: Some(residual),
    iterations: 0,
    message: msg,
  })
}

///|
/// 线性方程组主入口：`solve[{eqs},{vars}]`（以及新单变量形式）。
fn r2c_solve_linear_system(
  ctx : Ctx,
  scope : Map[String, Value],
  var_names : Array[String],
  var_spans : Array[Span],
  eqs : Array[(Expr, Expr)],
  dims : Array[R2Dim],
  used_uncertain : Bool,
  whole_span : Span,
) -> Result[Value, Diagnostic] {
  let n = var_names.length()
  let m = eqs.length()
  let extracted = match r2c_extract_linear_system(ctx, scope, var_names, eqs) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let (a, b, _lst) = extracted
  let info = r2c_linear_analyze(a, b, m, n, r2c_rank_tol)
  let note = if used_uncertain {
    "；输入含带 ± 不确定度的测量值：按中心值求解，结果不附带不确定度、不传播误差"
  } else {
    ""
  }
  let _ = whole_span
  if info.kind == "inconsistent" {
    return Ok(
      VSolution({
        kind: "inconsistent",
        vars: [],
        free_vars: [],
        residual: Some(info.contradiction),
        iterations: 0,
        message: "线性方程组矛盾，无解：行/列均衡消元后出现 0 = 非零（相对不一致量 " +
          r2c_fmt(info.contradiction) +
          "）。请检查方程是否互相冲突、数据是否抄错；若数据是近似的，可改用 nsolve 做数值拟合并检查残差" +
          note,
      }),
    )
  }
  if info.kind == "underdetermined" {
    if info.backward_error > r2c_verify_tol {
      return Ok(
        r2c_ill_posed_solution(
          "欠定系统代回残差过大，结果不可靠",
          0.0,
          info.backward_error,
          note,
        ),
      )
    }
    let vars : Array[SolutionVar] = []
    for j in 0..<n {
      let state = if info.free_cols.contains(j) { "free" } else { "unique" }
      let sv = match r2c_solution_var(
        ctx,
        var_names[j],
        dims[j],
        info.x[j],
        r2c_declared_atoms(ctx, var_names[j]),
        state,
        var_spans[j],
      ) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      vars.push(sv)
    }
    let free_names : Array[String] = []
    for fc in info.free_cols {
      free_names.push(var_names[fc])
    }
    let param = r2c_param_text(info, var_names)
    let mut msg = "线性方程组欠定（无穷多解）：自由变量 " +
      free_names.join("、") +
      " 可任取；下面给出一组特解（自由变量取 0）。通解："
    if param != "" {
      msg = msg + param
    } else {
      msg = msg + "所有未知量均为自由变量（0 = 0 恒等式）"
    }
    msg = msg + "。相对后向误差 " + r2c_fmt(info.backward_error) + note
    return Ok(
      VSolution({
        kind: "underdetermined",
        vars,
        free_vars: free_names,
        residual: Some(info.backward_error),
        iterations: 0,
        message: msg,
      }),
    )
  }
  // unique（n 个主元；可能是 m==n 或 m>n 的相容超定）
  if info.backward_error > r2c_verify_tol {
    return Ok(
      r2c_ill_posed_solution(
        "原方程代回残差过大（相对后向误差 " +
        r2c_fmt(info.backward_error) +
        "），不能作为精确解返回",
        0.0,
        info.backward_error,
        note,
      ),
    )
  }
  // 条件数估计：取主元行构成的 n×n 均衡子矩阵
  let nrows = info.pivot_rows.length()
  let ksub : Array[Array[Double]] = []
  for r in 0..<nrows {
    let orig = info.pivot_rows[r]
    let row : Array[Double] = []
    for j in 0..<n {
      row.push(a[orig][j] / info.row_scale[orig] / info.col_scale[j])
    }
    ksub.push(row)
  }
  let cond = if nrows == n {
    r2c_cond_estimate(ksub, n)
  } else {
    1.0e300
  }
  if nrows != n || !d_finite(cond) || cond > r2c_ill_cond {
    return Ok(
      r2c_ill_posed_solution(
        "行/列均衡后条件数估计约 " +
        r2c_fmt(cond) +
        "（阈值 " +
        r2c_fmt(r2c_ill_cond) +
        "），解对数据误差很敏感；请补充/修正数据或检查近似相关的方程",
        cond,
        info.backward_error,
        note,
      ),
    )
  }
  // 单变量唯一解 → 标量（旧行为）
  if n == 1 {
    let v = match r2c_value_from_canonical(
      ctx,
      dims[0],
      info.x[0],
      r2c_declared_atoms(ctx, var_names[0]),
      var_spans[0],
      var_names[0],
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    return Ok(v)
  }
  let vars : Array[SolutionVar] = []
  for j in 0..<n {
    let sv = match r2c_solution_var(
      ctx,
      var_names[j],
      dims[j],
      info.x[j],
      r2c_declared_atoms(ctx, var_names[j]),
      "unique",
      var_spans[j],
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    vars.push(sv)
  }
  let msg = "线性方程组唯一解（行/列均衡 RREF 部分主元，未求逆、未做最小二乘；条件数估计约 " +
    r2c_fmt(cond) +
    "；相对后向误差 " +
    r2c_fmt(info.backward_error) +
    "）" +
    note
  Ok(
    VSolution({
      kind: "unique",
      vars,
      free_vars: [],
      residual: Some(info.backward_error),
      iterations: 0,
      message: msg,
    }),
  )
}

// ===========================================================================
// 六、求解入口（nsolve 下一步接入；当前先接通新 solve）
// ===========================================================================

///|
fn r2_dispatch_solve(
  ctx : Ctx,
  fname : String,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if ascii_eq_ci(fname, "solve") {
    r2c_dispatch_solve_linear(ctx, args, span, scope)
  } else {
    Err(ctx_diag(ctx, "solve", span, "nsolve 尚未接入", ""))
  }
}

///|
/// 新 `solve[{eqs},{vars}]` 入口；旧 `solve[eq,var]` 原样走旧精确多项式路径。
fn r2c_dispatch_solve_linear(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 {
    return eval_solve(ctx, args, span, scope)
  }
  let first = strip_group(args[0])
  let second = strip_group(args[1])
  let new_form = second is EArray(_) || first is EArray(_)
  if !new_form {
    return eval_solve(ctx, args, span, scope)
  }
  let eqs = match r2c_parse_eq_list(ctx, args[0], "solve") {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let var_exprs = match r2c_parse_var_list(ctx, args[1], "solve", false) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let (var_names, var_spans) = r2c_var_names(var_exprs)
  let n = var_names.length()
  let unknown_map : Map[String, Int] = Map([])
  for i in 0..<n {
    unknown_map[var_names[i]] = i
  }
  let mut uses_measure = false
  for eq in eqs {
    if r2c_expr_uses_uncertain_measure(
      ctx, eq.0, scope, unknown_map, [], 0,
    ) ||
      r2c_expr_uses_uncertain_measure(
        ctx, eq.1, scope, unknown_map, [], 0,
      ) {
      uses_measure = true
    }
  }
  // 所有求解入口先做符号量纲检查
  let inferred = match r2c_infer_dims(ctx, scope, var_names, eqs) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let dims = inferred.dims
  let mut has_unit_node = false
  for eq in eqs {
    if r2c_expr_has_measure_node(ctx, eq.0, scope, unknown_map, [], 0) ||
      r2c_expr_has_measure_node(ctx, eq.1, scope, unknown_map, [], 0) {
      has_unit_node = true
    }
  }
  if n == 1 && eqs.length() == 1 && !has_unit_node {
    let mut all_zero_dim = true
    for d in dims {
      if !r2c_dim_is_zero(d) {
        all_zero_dim = false
      }
    }
    if all_zero_dim {
      // 先判断是否线性：线性（含 0==1、0*x==0 等退化情形）走线性引擎，
      // 保留无解/欠定等结构化解；仅 2–5 次纯多项式转旧精确根路径。
      let is_linear = match r2c_extract_linear_system(
        ctx, scope, var_names, eqs,
      ) {
        Ok(_) => true
        Err(_) => false
      }
      if !is_linear {
        let eq_node = EEq(eqs[0].0, eqs[0].1, span_of(eqs[0].0))
        let old_args : Array[Expr] = [eq_node, var_exprs[0]]
        match eval_solve(ctx, old_args, span, scope) {
          Ok(v) => return Ok(v)
          Err(d) => {
            if d.message.contains("当前为") && d.message.contains("次") {
              return Err(d)
            }
          }
        }
      }
    }
  }
  r2c_solve_linear_system(
    ctx,
    scope,
    var_names,
    var_spans,
    eqs,
    dims,
    uses_measure,
    span,
  )
}
