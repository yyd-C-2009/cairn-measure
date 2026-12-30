// R3.0 通用非线性加权拟合 + 双轴误差模型(ODR)内核。
// 语法:
//   fitnl[F, x, y, {初值...}, "选项"]          单组/多组数组数据
//   fitnl[F, ref["标签"], {初值...}, "选项"]    已有散点图数据
// 模型 F 的第一个形参是横轴参数;其余形参(或 params= 选项)是待拟合参数。
// 初值/数据可带单位;内部按规范单位(m/kg/s)求解,并用现有符号量纲推断
// 验证参数量纲(例如 exp[-k*t] 中 k 与 t 量纲互逆)。
// 仅 y 误差: 自行实现的缩放 LM(列尺度 + Householder QR 阻尼步,解析 Jet Jacobian),
// 支持固定参数、上下界、共享参数、按组独立参数;双轴误差: 复用仓库内 vendored
// MoonODR(MIT, ODRPACK95 子集)求 ODR,本文件负责语言/单位/统计映射。

///|
fn fit_trim(s : String) -> String {
  s.trim().to_owned()
}

///|
fn fit_opt_get(m : Map[String, String], key : String) -> String? {
  for k, v in m {
    if ascii_eq_ci(k, key) {
      return Some(v)
    }
  }
  None
}

///|
fn fit_opt_has(m : Map[String, String], key : String) -> Bool {
  fit_opt_get(m, key) is Some(_)
}

///|
fn fit_find_char(s : String, code : Int, from : Int32) -> Int32 {
  let mut i = from
  while i < s.length() {
    if s[i].to_int() == code {
      return i
    }
    i += 1
  }
  -1
}

///|
fn fit_split_char(s : String, code : Int) -> Array[String] {
  let out : Array[String] = []
  let mut start = 0
  for i in 0..<s.length() {
    if s[i].to_int() == code {
      out.push(s[start:i].to_owned())
      start = i + 1
    }
  }
  out.push(s[start:s.length()].to_owned())
  out
}

///|
fn fit_parse_double_text(s : String) -> Double? {
  let t = fit_trim(s)
  if t == "" {
    return None
  }
  match (@string.from_str(t) catch { _ => return None }) {
    d => {
      let d : Double = d
      if d_finite(d) {
        Some(d)
      } else {
        None
      }
    }
  }
}

///|
priv struct FitNumWithUnit {
  val : Double
  has_unit : Bool
  atoms : Array[UnitAtom]
}

///|
/// 解析 "数值 [单位]" 文本(nullable 为 None 表示 -inf/+inf 由调用方处理)。
fn fit_parse_num_unit(text : String) -> Result[FitNumWithUnit, String] {
  let t = fit_trim(text)
  if t == "" {
    return Err("缺少数值")
  }
  let mut i = 0
  while i < t.length() && !cp_is_space(t[i].to_int()) {
    i += 1
  }
  let num_text = t[:i].to_owned()
  let rest = fit_trim(t[i:t.length()].to_owned())
  let v = match fit_parse_double_text(num_text) {
    Some(d) => d
    None => return Err("无法解析数值「\{num_text}」")
  }
  if rest == "" {
    return Ok({ val: v, has_unit: false, atoms: [] })
  }
  match parse_unit_atoms(rest) {
    Err(e) => Err("单位「\{rest}」无法解析：\{e}")
    Ok(atoms) => Ok({ val: v, has_unit: true, atoms })
  }
}

///|
/// 取数值/测量量的规范数值:纯数按规范值;测量量取 center_canonical。
fn fit_value_number(v : Value) -> Double? {
  match v {
    VInt(i) => Some(i.to_double())
    VReal(d) => Some(d)
    VMeasure(m) => Some(m.center_canonical)
    _ => None
  }
}

///|
/// 取权重/标准差的无量纲数值(测量量须无量纲;否则报错)。
fn fit_value_dimless(v : Value) -> Result[Double, String] {
  match v {
    VInt(i) => Ok(i.to_double())
    VReal(d) => Ok(d)
    VMeasure(m) => {
      let dk = match unit_dim_key(m.unit) {
        Err(e) => return Err(e)
        Ok(k) => k
      }
      if dk != "" {
        return Err("须为无量纲数值，收到单位 \{unit_display(m.unit)}")
      }
      Ok(m.center_canonical)
    }
    _ => Err("须为数值")
  }
}

///|
/// 取某值对应的规范量纲原子(纯数→空)。
fn fit_value_dim_atoms(v : Value) -> Array[UnitAtom] {
  match v {
    VMeasure(m) => b_normalize_atoms(m.unit)
    _ => []
  }
}

///|
fn fit_value_dim_key(v : Value) -> String {
  match v {
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Ok(k) => k
        Err(_) => ""
      }
    VInt(_) | VReal(_) => ""
    _ => ""
  }
}

///|
fn fit_dim_of_atoms(atoms : Array[UnitAtom]) -> R2Dim raise {
  match b_unit_dim_vector(atoms) {
    Err(e) => fail(e)
    Ok((m, k, s)) => { m, k, s }
  }
}

///|
priv struct FitModel {
  name : String
  body : Expr
  x_param : String
  base_names : Array[String]
  formula_text : String
}

///|
priv struct FitInitVal {
  value : Double
  atoms : Array[UnitAtom]
  has_unit : Bool
}

///|
priv struct FitRawPoint {
  group : Int32
  local_index : Int32
  key : String
  x : Value
  y : Value
  skipped : Bool
}

///|
priv struct FitPointRef {
  group : Int32
  local_index : Int32
  raw_index : Int32
  eff_index : Int32
  key : String
}

///|
priv struct FitAxisGroup {
  values : Array[Value]
  keys : Array[String]
}

///|
priv struct FitDataBundle {
  points : Array[FitRawPoint]
  refs : Array[FitPointRef]
  skipped : Array[String]
  group_raw_counts : Array[Int32]
  total_raw : Int32
  x_atoms : Array[UnitAtom]
  y_atoms : Array[UnitAtom]
  x_unit : String
  y_unit : String
  x_factor : Double
  y_factor : Double
  source_text : String
}

///|
fn fit_known_option_key(k : String) -> Bool {
  ascii_eq_ci(k, "params") ||
  ascii_eq_ci(k, "fixed") ||
  ascii_eq_ci(k, "bounds") ||
  ascii_eq_ci(k, "share") ||
  ascii_eq_ci(k, "shared") ||
  ascii_eq_ci(k, "groups") ||
  ascii_eq_ci(k, "sigma_y") ||
  ascii_eq_ci(k, "weights_y") ||
  ascii_eq_ci(k, "wy") ||
  ascii_eq_ci(k, "sigma_x") ||
  ascii_eq_ci(k, "weights_x") ||
  ascii_eq_ci(k, "wx") ||
  ascii_eq_ci(k, "errors") ||
  ascii_eq_ci(k, "tol") ||
  ascii_eq_ci(k, "max_iter") ||
  ascii_eq_ci(k, "maxit") ||
  ascii_eq_ci(k, "method")
}

///|
fn fit_parse_opt_text(
  ctx : Ctx,
  text : String,
  span : Span,
) -> Result[Map[String, String], Diagnostic] {
  let out : Map[String, String] = Map([])
  for raw in fit_split_char(text, 0x3B) {
    let seg = fit_trim(raw)
    if seg == "" {
      continue
    }
    let eqpos = fit_find_char(seg, 0x3D, 0)
    if eqpos < 0 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 选项「\{seg}」缺少 =;每个选项写成 key=value,用 ; 分隔",
          "示例: \"params=A,k,B; fixed=B; bounds=A:0..10; sigma_y=0.05\"",
        ),
      )
    }
    let key = fit_trim(seg[:eqpos].to_owned())
    let value = fit_trim(seg[eqpos + 1:seg.length()].to_owned())
    if key == "" {
      return Err(
        ctx_diag(ctx, "params", span, "fitnl 选项缺少键名", "示例: sigma_y=0.05"),
      )
    }
    if !fit_known_option_key(key) {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "未知的 fitnl 选项「\{key}」",
          "支持 params/fixed/bounds/share/groups/sigma_y/weights_y/sigma_x/weights_x/errors/tol/max_iter/method",
        ),
      )
    }
    if fit_opt_has(out, key) {
      return Err(
        ctx_diag(ctx, "params", span, "fitnl 选项「\{key}」重复出现", ""),
      )
    }
    out[key] = value
  }
  Ok(out)
}

///|
fn fit_extract_model(
  ctx : Ctx,
  arg0 : Expr,
  opts : Map[String, String],
  span : Span,
  scope : Map[String, Value],
) -> Result[FitModel, Diagnostic] {
  let av = match eval_expr(ctx, arg0, scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let (sig, def) = match av {
    VCallable(id) => {
      if id.generation != ctx.callables.generation {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(arg0),
            "fitnl 模型函数句柄已失效或来自其他文档求值代次",
            "请在当前文档中重新定义模型函数",
          ),
        )
      }
      match ctx.callables.entries.get(id.slot) {
        Some(fd) => {
          let s : FormulaSig = {
            name: fd.legacy.name,
            params: fd.legacy.params,
            outputs: fd.legacy.outputs,
          }
          (s, fd.legacy)
        }
        None =>
          return Err(
            ctx_diag(
              ctx,
              "undefined",
              span_of(arg0),
              "找不到模型函数 \{id.name}",
              "",
            ),
          )
      }
    }
    VFormula(s) =>
      match ctx.formulas.get(s.name) {
        Some(d) => (s, d)
        None =>
          return Err(
            ctx_diag(ctx, "undefined", span_of(arg0), "找不到模型公式 \{s.name}", ""),
          )
      }
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(arg0),
          "fitnl 的第一个参数必须是已定义函数(模型),得到 \{describe_value_kind(other)}",
          "先定义 F[t] := A*exp[-k*t]+B,再写 fitnl[F, x, y, {初值}, \"params=A,k,B\"]",
        ),
      )
  }
  let body = match def.body {
    SExpr(e) => e
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 模型必须是纯表达式公式(不能带回写或嵌套定义)",
          "例如 F[t] := A*exp[-k*t]+B",
        ),
      )
  }
  if def.params.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "模型公式 \{sig.name} 至少需要一个横轴形参",
        "例如 F[t] := A*exp[-k*t]+B",
      ),
    )
  }
  let x_param = def.params[0]
  let base_names : Array[String] = []
  let opt_params = fit_opt_get(opts, "params")
  if opt_params is Some(ptxt) {
    for raw in fit_split_char(ptxt, 0x2C) {
      let nm = fit_trim(raw)
      if nm == "" {
        return Err(
          ctx_diag(ctx, "params", span, "params 选项含空参数名", "示例: params=A,k,B"),
        )
      }
      if nm == x_param {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "params 选项不能包含横轴形参 \{x_param}",
            "",
          ),
        )
      }
      if base_names.contains(nm) {
        return Err(
          ctx_diag(ctx, "params", span, "params 选项重复参数名 \{nm}", ""),
        )
      }
      base_names.push(nm)
    }
  }
  if def.params.length() > 1 {
    let implied : Array[String] = []
    for i in 1..<def.params.length() {
      implied.push(def.params[i])
    }
    let implied_text = implied.join(",")
    if opt_params is Some(_) {
      if base_names.length() != implied.length() {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "params 选项与公式 \{sig.name} 声明的参数个数不一致",
            "公式已声明参数:\{implied_text}",
          ),
        )
      }
      for i in 0..<implied.length() {
        if base_names[i] != implied[i] {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "params 选项必须与公式声明的参数顺序一致:\{implied_text}",
              "",
            ),
          )
        }
      }
    } else {
      for nm in implied {
        base_names.push(nm)
      }
    }
  } else if opt_params is None {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "模型 \{sig.name} 只声明了横轴参数 \{x_param};请用 params= 选项列出待拟合参数",
        "例如定义 F[t] := A*exp[-k*t]+B 后写 fitnl[F, x, y, {2, 0.2, 1}, \"params=A,k,B\"]",
      ),
    )
  }
  if base_names.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "模型没有待拟合参数(请在公式或 params= 中声明)",
        "",
      ),
    )
  }
  Ok({
    name: sig.name,
    body,
    x_param,
    base_names,
    formula_text: r2_expr_text(body),
  })
}

///|
fn fit_axis_groups(
  ctx : Ctx,
  v : Value,
  label : String,
  span : Span,
  groups : Int32,
) -> Result[Array[FitAxisGroup], Diagnostic] {
  let a = match v {
    VArray(a) => a
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 的 \{label} 必须是一维数组(或 groups>1 时的二维数组),得到 \{describe_value_kind(other)}",
          "示例: t = {0 s, 1 s, ...}; fitnl[F, t, y, {初值}, \"params=A,k,B\"]",
        ),
      )
  }
  let ndim = a.shape.length()
  if groups <= 1 {
    if ndim != 1 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 的 \{label} 在单组时必须是 1 维数组(形状长度 \{ndim})",
          "多组数据请写 groups=2 并把每组作为二维数组的一行",
        ),
      )
    }
    return Ok([{ values: a.data, keys: a.row_keys }])
  }
  if ndim != 2 || a.shape[0] != groups {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "groups=\{groups} 时 \{label} 必须是 \{groups} 行的二维数组",
        "例如 t = {{...}, {...}} 后 fitnl[F, t, y, {初值}, \"groups=2; ...\"]",
      ),
    )
  }
  let out : Array[FitAxisGroup] = []
  for gi, rowv in a.data {
    match rowv {
      VArray(row) =>
        if row.shape.length() != 1 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "fitnl 的 \{label} 第 \{gi + 1} 组必须是 1 维数组",
              "",
            ),
          )
        } else {
          out.push({ values: row.data, keys: row.row_keys })
        }
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "fitnl 的 \{label} 第 \{gi + 1} 组不是数组",
            "",
          ),
        )
    }
  }
  Ok(out)
}

///|
fn fit_canonical_number(v : Value) -> Double? {
  match v {
    VInt(i) => Some(i.to_double())
    VReal(d) => Some(d)
    VMeasure(m) => Some(m.center_canonical)
    _ => None
  }
}

///|
fn fit_build_data(
  ctx : Ctx,
  x_val : Value,
  y_val : Value,
  groups : Int32,
  span : Span,
  x_span : Span,
  y_span : Span,
  is_chart : Bool,
  chart_skipped : Array[String],
  chart_x_unit : String,
  chart_y_unit : String,
  source_text : String,
) -> Result[FitDataBundle, Diagnostic] {
  let points : Array[FitRawPoint] = []
  let refs : Array[FitPointRef] = []
  let skipped : Array[String] = []
  let group_raw_counts : Array[Int32] = []
  let mut total_raw : Int32 = 0
  let mut x_atoms : Array[UnitAtom] = []
  let mut y_atoms : Array[UnitAtom] = []
  let mut x_unit = ""
  let mut y_unit = ""
  let mut x_factor = 1.0
  let mut y_factor = 1.0
  let mut have_x_unit = false
  let mut have_y_unit = false
  let mut x_dim_key : String? = None
  let mut y_dim_key : String? = None
  if is_chart {
    guard x_val is VChart(ch) else {
      return Err(ctx_diag(ctx, "params", span, "fitnl 数据引用不是图形对象", ""))
    }
    if groups != 1 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 以 ref[\"图\"] 作为数据时只支持单组(groups=1)",
          "多组数据请直接传二维 x/y 数组",
        ),
      )
    }
    if ch.points.length() == 0 {
      return Err(
        ctx_diag(ctx, "params", span, "fitnl 数据图没有有效点", "请检查散点数据与缺测"),
      )
    }
    for p in ch.points {
      let xv = p.x
      let yv = p.y
      match fit_canonical_number(xv) {
        Some(d) if d_finite(d) => ()
        _ =>
          return Err(
            ctx_diag(ctx, "domain", span, "拟合数据含非有限坐标或非数值点", ""),
          )
      }
      match fit_canonical_number(yv) {
        Some(d) if d_finite(d) => ()
        _ =>
          return Err(
            ctx_diag(ctx, "domain", span, "拟合数据含非有限坐标或非数值点", ""),
          )
      }
      let xk = fit_value_dim_key(xv)
      match x_dim_key {
        None => x_dim_key = Some(xk)
        Some(k0) =>
          if k0 != xk {
            return Err(
              ctx_diag(ctx, "dimension", span, "拟合数据横轴量纲不一致", ""),
            )
          }
      }
      let yk = fit_value_dim_key(yv)
      match y_dim_key {
        None => y_dim_key = Some(yk)
        Some(k0) =>
          if k0 != yk {
            return Err(
              ctx_diag(ctx, "dimension", span, "拟合数据纵轴量纲不一致", ""),
            )
          }
      }
      if !have_x_unit {
        x_atoms = fit_value_dim_atoms(xv)
        x_unit = r2_unit_of(xv)
        x_factor = r2_unit_factor_of(xv)
        have_x_unit = true
      }
      if !have_y_unit {
        y_atoms = fit_value_dim_atoms(yv)
        y_unit = r2_unit_of(yv)
        y_factor = r2_unit_factor_of(yv)
        have_y_unit = true
      }
      let raw_index = points.length()
      let eff_index = refs.length()
      points.push({
        group: 0,
        local_index: raw_index,
        key: p.key,
        x: xv,
        y: yv,
        skipped: false,
      })
      refs.push({
        group: 0,
        local_index: raw_index,
        raw_index,
        eff_index,
        key: p.key,
      })
    }
    group_raw_counts.push(points.length())
    total_raw = points.length()
    for s in chart_skipped {
      skipped.push(s)
    }
    if chart_x_unit != "" && x_unit == "" {
      x_unit = chart_x_unit
    }
    if chart_y_unit != "" && y_unit == "" {
      y_unit = chart_y_unit
    }
  } else {
    let xg = match fit_axis_groups(ctx, x_val, "横轴 x", x_span, groups) {
      Err(d) => return Err(d)
      Ok(g) => g
    }
    let yg = match fit_axis_groups(ctx, y_val, "纵轴 y", y_span, groups) {
      Err(d) => return Err(d)
      Ok(g) => g
    }
    if xg.length() != yg.length() {
      return Err(
        ctx_diag(ctx, "params", span, "fitnl 的 x 与 y 组数不一致", ""),
      )
    }
    for gi in 0..<groups {
      let xrow = xg[gi]
      let yrow = yg[gi]
      if xrow.values.length() != yrow.values.length() {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "fitnl 第 \{gi + 1} 组 x 与 y 长度不一致:\{xrow.values.length()} 与 \{yrow.values.length()}",
            "同一组 x、y 必须逐行成对;缺测用 _ 占位",
          ),
        )
      }
      let n = xrow.values.length()
      group_raw_counts.push(n)
      for j in 0..<n {
        let xv = xrow.values[j]
        let yv = yrow.values[j]
        let key = if gi == 0 && groups == 1 {
          if j < xrow.keys.length() {
            xrow.keys[j]
          } else {
            (j + 1).to_string()
          }
        } else if j < xrow.keys.length() {
          "g\{gi + 1}:\{xrow.keys[j]}"
        } else {
          "g\{gi + 1}:\{j + 1}"
        }
        if xv is VMissing || yv is VMissing {
          let why = if xv is VMissing && yv is VMissing {
            "x 与 y 缺测"
          } else if xv is VMissing {
            "x 缺测"
          } else {
            "y 缺测"
          }
          skipped.push(
            "第 \{total_raw + j + 1} 行(键 \{key}): \{why}，已跳过",
          )
          points.push({
            group: gi,
            local_index: j,
            key,
            x: xv,
            y: yv,
            skipped: true,
          })
          continue
        }
        match fit_canonical_number(xv) {
          Some(d) if d_finite(d) => ()
          _ =>
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span,
                "fitnl 第 \{total_raw + j + 1} 行(键 \{key})的 x 不是有限数值",
                "",
              ),
            )
        }
        match fit_canonical_number(yv) {
          Some(d) if d_finite(d) => ()
          _ =>
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span,
                "fitnl 第 \{total_raw + j + 1} 行(键 \{key})的 y 不是有限数值",
                "",
              ),
            )
        }
        let xk = fit_value_dim_key(xv)
        match x_dim_key {
          None => x_dim_key = Some(xk)
          Some(k0) =>
            if k0 != xk {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "拟合数据横轴量纲不一致:第 \{total_raw + j + 1} 行的量纲与首个有效点不同",
                  "同一轴上所有点必须可换算到同一量纲",
                ),
              )
            }
        }
        let yk = fit_value_dim_key(yv)
        match y_dim_key {
          None => y_dim_key = Some(yk)
          Some(k0) =>
            if k0 != yk {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "拟合数据纵轴量纲不一致:第 \{total_raw + j + 1} 行的量纲与首个有效点不同",
                  "",
                ),
              )
            }
        }
        if !have_x_unit {
          x_atoms = fit_value_dim_atoms(xv)
          x_unit = r2_unit_of(xv)
          x_factor = r2_unit_factor_of(xv)
          have_x_unit = true
        }
        if !have_y_unit {
          y_atoms = fit_value_dim_atoms(yv)
          y_unit = r2_unit_of(yv)
          y_factor = r2_unit_factor_of(yv)
          have_y_unit = true
        }
        let raw_index = points.length()
        let eff_index = refs.length()
        points.push({
          group: gi,
          local_index: j,
          key,
          x: xv,
          y: yv,
          skipped: false,
        })
        refs.push({
          group: gi,
          local_index: j,
          raw_index,
          eff_index,
          key,
        })
      }
      total_raw = total_raw + n
    }
  }
  Ok({
    points,
    refs,
    skipped,
    group_raw_counts,
    total_raw,
    x_atoms,
    y_atoms,
    x_unit,
    y_unit,
    x_factor,
    y_factor,
    source_text,
  })
}

///|
fn fit_eval_init(
  ctx : Ctx,
  init_expr : Expr,
  scope : Map[String, Value],
  want : Int32,
  span : Span,
) -> Result[Array[FitInitVal], Diagnostic] {
  let values : Array[Value] = []
  match strip_group(init_expr) {
    EArray(items, _) =>
      for it in items {
        match eval_expr(ctx, it, scope) {
          Err(d) => return Err(d)
          Ok(v) => values.push(v)
        }
      }
    _ =>
      match eval_expr(ctx, init_expr, scope) {
        Err(d) => return Err(d)
        Ok(VArray(a)) =>
          if a.shape.length() != 1 {
            return Err(
              ctx_diag(ctx, "params", span, "fitnl 初值数组必须是一维", ""),
            )
          } else {
            for v in a.data {
              values.push(v)
            }
          }
        Ok(other) =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "fitnl 初值必须是数值数组,得到 \{describe_value_kind(other)}",
              "示例: {2, 0.2 s^-1, 1}",
            ),
          )
      }
  }
  if values.length() != want {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fitnl 初值个数 \{values.length()} 与参数个数 \{want} 不一致",
        "初值按参数顺序逐个给出",
      ),
    )
  }
  let out : Array[FitInitVal] = []
  for i, v in values {
    match v {
      VInt(x) => out.push({ value: x.to_double(), atoms: [], has_unit: false })
      VReal(x) =>
        if !d_finite(x) {
          return Err(
            ctx_diag(ctx, "domain", span, "fitnl 第 \{i + 1} 个初值非有限", ""),
          )
        } else {
          out.push({ value: x, atoms: [], has_unit: false })
        }
      VMeasure(m) =>
        if !d_finite(m.center_canonical) {
          return Err(
            ctx_diag(ctx, "domain", span, "fitnl 第 \{i + 1} 个初值非有限", ""),
          )
        } else {
          out.push({
            value: m.center_canonical,
            atoms: b_normalize_atoms(m.unit),
            has_unit: unit_display(m.unit) != "",
          })
        }
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "fitnl 第 \{i + 1} 个初值必须是数值或测量量,得到 \{describe_value_kind(v)}",
            "",
          ),
        )
    }
  }
  Ok(out)
}

///|
priv struct FitElem {
  name : String
  base : String
  group : Int32
  shared : Bool
  mut fixed : Bool
  mut lower : Double?
  mut upper : Double?
  mut init : Double
  mut atoms : Array[UnitAtom]
  mut unit : String
}

///|
fn fit_opt_get_any(m : Map[String, String], keys : Array[String]) -> String? {
  for k in keys {
    match fit_opt_get(m, k) {
      Some(v) => return Some(v)
      None => ()
    }
  }
  None
}

///|
fn fit_dim_equal(a : R2Dim, b : R2Dim) -> Bool {
  a.m == b.m && a.k == b.k && a.s == b.s
}

///|
fn fit_dim_text_of_atoms(atoms : Array[UnitAtom]) -> String {
  let s = unit_display(atoms)
  if s == "" {
    "无量纲"
  } else {
    s
  }
}

///|
fn fit_parse_groups(
  ctx : Ctx,
  opts : Map[String, String],
  span : Span,
) -> Result[Int32, Diagnostic] {
  match fit_opt_get(opts, "groups") {
    None => Ok(1)
    Some(txt) => {
      let t = fit_trim(txt)
      let g : Int32 = @string.from_str(t) catch {
        _ =>
          return Err(
            ctx_diag(ctx, "params", span, "groups 选项必须是正整数，收到「\{txt}」", ""),
          )
      }
      if g < 1 || g > 100 {
        return Err(
          ctx_diag(ctx, "params", span, "groups 必须在 1..100 内，收到 \{g}", ""),
        )
      }
      Ok(g)
    }
  }
}

///|
fn fit_build_elems(
  ctx : Ctx,
  model : FitModel,
  opts : Map[String, String],
  groups : Int32,
  span : Span,
) -> Result[(Array[FitElem], Array[Array[Int32]]), Diagnostic] {
  let shared : Array[String] = []
  let share_txt = match (fit_opt_get(opts, "share"), fit_opt_get(opts, "shared")) {
    (Some(a), Some(_)) | (Some(_), Some(a)) => Some(a)
    (Some(a), None) | (None, Some(a)) => Some(a)
    (None, None) => None
  }
  match share_txt {
    None => ()
    Some(txt) => {
      for raw in fit_split_char(txt, 0x2C) {
        let nm = fit_trim(raw)
        if nm == "" {
          continue
        }
        if !model.base_names.contains(nm) {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "share 选项包含未知模型参数「\{nm}」",
              "share 只能列出模型参数名",
            ),
          )
        }
        if shared.contains(nm) {
          return Err(
            ctx_diag(ctx, "params", span, "share 选项重复参数「\{nm}」", ""),
          )
        }
        shared.push(nm)
      }
    }
  }
  let nb = model.base_names.length()
  let elems : Array[FitElem] = []
  let base_to_elem : Array[Array[Int32]] = []
  for g in 0..<groups {
    let row : Array[Int32] = Array::make(nb, -1)
    for bi in 0..<nb {
      let b = model.base_names[bi]
      let is_shared = groups > 1 && shared.contains(b)
      if is_shared {
        let mut found = -1
        for ei, el in elems {
          if el.base == b && el.shared {
            found = ei
            break
          }
        }
        if found >= 0 {
          row[bi] = found
        } else {
          let ei = elems.length()
          elems.push({
            name: b,
            base: b,
            group: -1,
            shared: true,
            fixed: false,
            lower: None,
            upper: None,
            init: 0.0,
            atoms: [],
            unit: "",
          })
          row[bi] = ei
        }
      } else {
        let nm = if groups == 1 {
          b
        } else {
          b + (g + 1).to_string()
        }
        let ei = elems.length()
        elems.push({
          name: nm,
          base: b,
          group: g,
          shared: false,
          fixed: false,
          lower: None,
          upper: None,
          init: 0.0,
          atoms: [],
          unit: "",
        })
        row[bi] = ei
      }
    }
    base_to_elem.push(row)
  }
  Ok((elems, base_to_elem))
}

///|
fn fit_base_index(model : FitModel, name : String) -> Int32 {
  for i, b in model.base_names {
    if b == name {
      return i
    }
  }
  -1
}

///|
fn fit_run_dim_inference(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  init : Array[FitInitVal],
  span : Span,
) -> Result[Unit, Diagnostic] {
  let nb = model.base_names.length()
  let var_names : Array[String] = []
  for b in model.base_names {
    var_names.push(b)
  }
  var_names.push(model.x_param)
  let n = var_names.length()
  let extra : Array[R2Dim?] = Array::make(n, None)
  for ei, el in elems {
    if ei < init.length() && init[ei].has_unit {
      let (dm, dk, ds) = match b_unit_dim_vector(init[ei].atoms) {
        Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
        Ok(v) => v
      }
      let d : R2Dim = { m: dm, k: dk, s: ds }
      let bi = fit_base_index(model, el.base)
      if bi >= 0 {
        match extra[bi] {
          None => extra[bi] = Some(d)
          Some(prev) =>
            if !fit_dim_equal(prev, d) {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "同一参数 \{el.base} 的各组初值量纲不一致",
                  "",
                ),
              )
            }
        }
      }
    }
  }
  let (xdm, xdk, xds) = match b_unit_dim_vector(data.x_atoms) {
    Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
    Ok(v) => v
  }
  extra[nb] = Some({ m: xdm, k: xdk, s: xds })
  let y_expr : Expr = EMeasure(1.0, None, "1", "", data.y_atoms, span, 0)
  let env2 : Map[String, Value] = Map([])
  for k, v in ctx.env {
    if !model.base_names.contains(k) && k != model.x_param {
      env2[k] = v
    }
  }
  let ictx : Ctx = {
    env: env2,
    formulas: ctx.formulas,
    cell: ctx.cell,
    serial: ctx.serial,
    indexes: ctx.indexes,
    depth: ctx.depth,
    path: ctx.path,
    r21: ctx.r21,
    doc_id: ctx.doc_id,
    propagation: ctx.propagation,
    callables: ctx.callables,
    call_ids: ctx.call_ids.copy(),
    pure_depth: ctx.pure_depth,
    loop_iters: ctx.loop_iters,
    for_depth: ctx.for_depth,
    loop_vars: ctx.loop_vars.copy(),
  }
  let inf = match r2c_infer_dims(
    ictx, scope, var_names, [(model.body, y_expr)], extra,
  ) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let dims = inf.dims
  for ei, el in elems {
    let bi = fit_base_index(model, el.base)
    let d = if bi >= 0 { dims[bi] } else { r2c_dim_zero() }
    let atoms = r2c_dim_atoms(d)
    el.atoms = atoms
    el.unit = unit_display(atoms)
    el.init = init[ei].value
    if init[ei].has_unit {
      let (dm, dk, ds) = match b_unit_dim_vector(init[ei].atoms) {
        Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
        Ok(v) => v
      }
      let idim : R2Dim = { m: dm, k: dk, s: ds }
      if !fit_dim_equal(idim, d) {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "参数 \{el.base} 的初值量纲 \{fit_dim_text_of_atoms(init[ei].atoms)} 与模型推断量纲 \{unit_display(atoms)} 不一致",
            "量纲由模型与带单位的数据/初值共同推断;例如 exp[-k*t] 要求 k 与 t 量纲互逆",
          ),
        )
      }
    }
  }
  Ok(())
}

///|
fn fit_elems_matching(elems : Array[FitElem], name : String) -> Array[Int32] {
  let exact : Array[Int32] = []
  for i, el in elems {
    if el.name == name {
      exact.push(i)
    }
  }
  if exact.length() > 0 {
    return exact
  }
  let by_base : Array[Int32] = []
  for i, el in elems {
    if el.base == name {
      by_base.push(i)
    }
  }
  by_base
}

///|
fn fit_parse_bound_side(
  ctx : Ctx,
  text : String,
  lower : Bool,
  el : FitElem,
  span : Span,
) -> Result[Double?, Diagnostic] {
  let t = fit_trim(text)
  if t == "" {
    return Ok(None)
  }
  if ascii_eq_ci(t, "-inf") || ascii_eq_ci(t, "-infinity") {
    if lower {
      return Ok(None)
    } else {
      return Err(
        ctx_diag(ctx, "params", span, "上界不能为 -inf", "无上界请写 inf 或留空"),
      )
    }
  }
  if ascii_eq_ci(t, "inf") || ascii_eq_ci(t, "+inf") ||
    ascii_eq_ci(t, "infinity") || ascii_eq_ci(t, "+infinity") {
    if lower {
      return Err(
        ctx_diag(ctx, "params", span, "下界不能为 +inf", "无下界请写 -inf 或留空"),
      )
    } else {
      return Ok(None)
    }
  }
  let nu = match fit_parse_num_unit(t) {
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    Ok(v) => v
  }
  if nu.has_unit {
    let (dm, dk, ds) = match b_unit_dim_vector(nu.atoms) {
      Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
      Ok(v) => v
    }
    let (pm, pk, ps) = match b_unit_dim_vector(el.atoms) {
      Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
      Ok(v) => v
    }
    if dm != pm || dk != pk || ds != ps {
      return Err(
        ctx_diag(
          ctx,
          "dimension",
          span,
          "参数 \{el.base} 的上下界单位 \{unit_display(nu.atoms)} 与参数推断量纲 \{el.unit} 不一致",
          "",
        ),
      )
    }
    let f = match unit_factor(nu.atoms) {
      Err(e) => return Err(ctx_diag(ctx, "dimension", span, e, ""))
      Ok(f) => f
    }
    return Ok(Some(nu.val * f))
  }
  Ok(Some(nu.val))
}

///|
fn fit_parse_fixed_bounds(
  ctx : Ctx,
  opts : Map[String, String],
  elems : Array[FitElem],
  span : Span,
) -> Result[Unit, Diagnostic] {
  match fit_opt_get(opts, "fixed") {
    None => ()
    Some(txt) =>
      for raw in fit_split_char(txt, 0x2C) {
        let nm = fit_trim(raw)
        if nm == "" {
          continue
        }
        let targets = fit_elems_matching(elems, nm)
        if targets.length() == 0 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "fixed 选项包含未知参数「\{nm}」",
              "可用参数名见初值顺序或 params= 选项",
            ),
          )
        }
        for ti in targets {
          elems[ti].fixed = true
        }
      }
  }
  match fit_opt_get(opts, "bounds") {
    None => ()
    Some(txt) =>
      for raw in fit_split_char(txt, 0x2C) {
        let seg = fit_trim(raw)
        if seg == "" {
          continue
        }
        let colon = fit_find_char(seg, 0x3A, 0)
        if colon < 0 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "bounds 项「\{seg}」缺少 :，格式为 参数:下界..上界",
              "示例: bounds=A:0..10,k:0.01..5",
            ),
          )
        }
        let nm = fit_trim(seg[:colon].to_owned())
        let rng = seg[colon + 1:seg.length()].to_owned()
        let mut d1 = -1
        for di in 0..<rng.length() {
          if di + 1 < rng.length() && rng[di].to_int() == 0x2E &&
            rng[di + 1].to_int() == 0x2E {
            d1 = di
            break
          }
        }
        if d1 < 0 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "bounds 项「\{seg}」范围缺少 ..",
              "示例: bounds=A:0..10",
            ),
          )
        }
        let lo_txt = rng[:d1].to_owned()
        let hi_txt = rng[d1 + 2:rng.length()].to_owned()
        let targets = fit_elems_matching(elems, nm)
        if targets.length() == 0 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "bounds 选项包含未知参数「\{nm}」",
              "",
            ),
          )
        }
        for ti in targets {
          if elems[ti].lower is Some(_) || elems[ti].upper is Some(_) {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "参数 \{elems[ti].name} 的上下界重复指定",
                "",
              ),
            )
          }
          let lo = match fit_parse_bound_side(ctx, lo_txt, true, elems[ti], span) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
          let hi = match fit_parse_bound_side(ctx, hi_txt, false, elems[ti], span) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
          match (lo, hi) {
            (Some(l), Some(u)) =>
              if l > u {
                return Err(
                  ctx_diag(
                    ctx,
                    "params",
                    span,
                    "参数 \{elems[ti].name} 的下界 \{l} 大于上界 \{u}",
                    "",
                  ),
                )
              }
            _ => ()
          }
          elems[ti].lower = lo
          elems[ti].upper = hi
        }
      }
  }
  for el in elems {
    match el.lower {
      Some(l) =>
        if el.init < l {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "参数 \{el.name} 的初值 \{el.init} 小于下界 \{l}",
              "初值必须位于上下界内",
            ),
          )
        }
      None => ()
    }
    match el.upper {
      Some(u) =>
        if el.init > u {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "参数 \{el.name} 的初值 \{el.init} 大于上界 \{u}",
              "初值必须位于上下界内",
            ),
          )
        }
      None => ()
    }
  }
  Ok(())
}

///|
fn fit_eval_opt_expr(
  ctx : Ctx,
  scope : Map[String, Value],
  text : String,
  key : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  let e = match parse_expr_source(ctx.cell, text) {
    Err(d) =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "选项 \{key} 的值无法解析：\{d.message}",
          "可写数值、变量名或数组，如 sigma_y=0.05、sigma_y=sig、sigma_y={0.1,0.2}",
        ),
      )
    Ok(e) => e
  }
  match eval_expr(ctx, e, scope) {
    Err(d) => Err(d)
    Ok(v) => Ok(v)
  }
}

///|
fn fit_series_scalar(
  ctx : Ctx,
  v : Value,
  label : String,
  is_weight : Bool,
  axis_dim_key : String,
  span : Span,
) -> Result[Double, Diagnostic] {
  match v {
    VMissing =>
      Err(ctx_diag(ctx, "params", span, "无效权重（\{label}）：缺测", ""))
    VInt(_) | VReal(_) =>
      match fit_value_number(v) {
        Some(d) => Ok(d)
        None => Err(ctx_diag(ctx, "params", span, "无效权重（\{label}）：不是数值", ""))
      }
    VMeasure(m) =>
      if is_weight {
        match fit_value_dimless(v) {
          Ok(d) => Ok(d)
          Err(e) =>
            Err(
              ctx_diag(
                ctx,
                "dimension",
                span,
                "无效权重（\{label}）：\{e}",
                "相对权重必须为无量纲正数",
              ),
            )
        }
      } else {
        let dk = fit_value_dim_key(v)
        if dk != "" && dk != axis_dim_key {
          return Err(
            ctx_diag(
              ctx,
              "dimension",
              span,
              "无效权重（\{label}）：标准差单位量纲与对应坐标轴不一致",
              "",
            ),
          )
        }
        Ok(m.center_canonical)
      }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "无效权重（\{label}）：不是数值，得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn fit_series_item_array(
  ctx : Ctx,
  a : ArrayData,
  label : String,
  is_weight : Bool,
  axis_dim_key : String,
  span : Span,
) -> Result[Array[Double], Diagnostic] {
  if a.shape.length() != 1 {
    return Err(
      ctx_diag(ctx, "params", span, "无效权重（\{label}）：行必须是一维数组", ""),
    )
  }
  let out : Array[Double] = []
  for item in a.data {
    if item is VMissing {
      out.push(-1.0)
      continue
    }
    match fit_series_scalar(ctx, item, label, is_weight, axis_dim_key, span) {
      Ok(d) => out.push(d)
      Err(d) => return Err(d)
    }
  }
  Ok(out)
}

///|
fn fit_resolve_series(
  ctx : Ctx,
  scope : Map[String, Value],
  text : String,
  key : String,
  refs : Array[FitPointRef],
  total_raw : Int32,
  group_raw_counts : Array[Int32],
  groups : Int32,
  is_weight : Bool,
  axis_dim_key : String,
  span : Span,
) -> Result[Array[Double], Diagnostic] {
  let v = match fit_eval_opt_expr(ctx, scope, text, key, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let eff_count = refs.length()
  let eff_vals : Array[Double] = []
  match v {
    VArray(a) =>
      if a.shape.length() == 1 {
        let vals = match fit_series_item_array(
          ctx, a, key, is_weight, axis_dim_key, span,
        ) {
          Err(d) => return Err(d)
          Ok(v) => v
        }
        let n = vals.length()
        let by_raw = n == total_raw
        let by_eff = n == eff_count
        if !by_raw && !by_eff {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "无效权重（\{key}）：数组长度 \{n} 与原始点数 \{total_raw} / 有效点数 \{eff_count} 不符",
              "可为与原始数据等长的数组(缺测行用占位),或仅含有效点的数组;也可是标量",
            ),
          )
        }
        for r in refs {
          let idx = if by_raw { r.raw_index } else { r.eff_index }
          if idx < 0 || idx >= n {
            return Err(
              ctx_diag(ctx, "params", span, "无效权重（\{key}）：索引越界", ""),
            )
          }
          eff_vals.push(vals[idx])
        }
      } else if a.shape.length() == 2 {
        if a.shape[0] != groups {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "无效权重（\{key}）：二维数组首维 \{a.shape[0]} 与组数 \{groups} 不符",
              "",
            ),
          )
        }
        let rows : Array[Array[Double]] = []
        for gi, rowv in a.data {
          match rowv {
            VArray(row) => {
              let vals = match fit_series_item_array(
                ctx, row, key, is_weight, axis_dim_key, span,
              ) {
                Err(d) => return Err(d)
                Ok(v) => v
              }
              let want = if gi < group_raw_counts.length() {
                group_raw_counts[gi]
              } else {
                -1
              }
              if vals.length() != want {
                return Err(
                  ctx_diag(
                    ctx,
                    "params",
                    span,
                    "无效权重（\{key}）：第 \{gi + 1} 组长度 \{vals.length()} 与数据点数 \{want} 不符",
                    "",
                  ),
                )
              }
              rows.push(vals)
            }
            _ =>
              return Err(
                ctx_diag(
                  ctx,
                  "params",
                  span,
                  "无效权重（\{key}）：第 \{gi + 1} 组不是数组",
                  "",
                ),
              )
          }
        }
        for r in refs {
          let row = rows[r.group]
          if r.local_index < 0 || r.local_index >= row.length() {
            return Err(
              ctx_diag(ctx, "params", span, "无效权重（\{key}）：组内索引越界", ""),
            )
          }
          eff_vals.push(row[r.local_index])
        }
      } else {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "无效权重（\{key}）：只支持标量、一维数组或按组的二维数组",
            "",
          ),
        )
      }
    _ => {
      let d = match fit_series_scalar(
        ctx, v, key, is_weight, axis_dim_key, span,
      ) {
        Err(d) => return Err(d)
        Ok(d) => d
      }
      for _ in 0..<eff_count {
        eff_vals.push(d)
      }
    }
  }
  if eff_vals.length() != eff_count {
    return Err(
      ctx_diag(ctx, "params", span, "无效权重（\{key}）：解析后长度异常", ""),
    )
  }
  for i in 0..<eff_count {
    let d = eff_vals[i]
    if d.is_nan() || !d_finite(d) || d <= 0.0 {
      let keytxt = if i < refs.length() { refs[i].key } else { "" }
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "无效权重（\{key}）：第 \{i + 1} 个有效点(键 \{keytxt}) 的值为 \{d}，需要有限正数",
          "已知绝对噪声请用 sigma_y/sigma_x(严格正标准差);仅相对权重用 weights_y/weights_x(严格正权重)",
        ),
      )
    }
  }
  Ok(eff_vals)
}

///|
fn fit_parse_tol(
  ctx : Ctx,
  opts : Map[String, String],
  span : Span,
) -> Result[Double, Diagnostic] {
  match fit_opt_get(opts, "tol") {
    None => Ok(1.0e-10)
    Some(txt) =>
      match fit_parse_double_text(txt) {
        Some(d) if d > 0.0 => Ok(d)
        _ =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "tol 选项需要正的有限数值，收到「\{txt}」",
              "",
            ),
          )
      }
  }
}

///|
fn fit_parse_max_iter(
  ctx : Ctx,
  opts : Map[String, String],
  span : Span,
) -> Result[Int32, Diagnostic] {
  let txt = match fit_opt_get_any(opts, ["max_iter", "maxit"]) {
    None => return Ok(200)
    Some(t) => t
  }
  let t = fit_trim(txt)
  let n : Int32 = @string.from_str(t) catch {
    _ =>
      return Err(
        ctx_diag(ctx, "params", span, "max_iter 选项需要正整数，收到「\{txt}」", ""),
      )
  }
  if n < 1 || n > 100000 {
    return Err(
      ctx_diag(ctx, "params", span, "max_iter 必须在 1..100000 内，收到 \{n}", ""),
    )
  }
  Ok(n)
}

///|
fn fit_const_jet(n : Int32, v : Double) -> R2Jet {
  { v, g: Array::make(n, 0.0) }
}

///|
fn fit_eval_model_at(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  xval : Double,
  theta : Array[Double],
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  group : Int32,
) -> Result[Double, Diagnostic] {
  let locals : Map[String, R2Jet] = Map([])
  locals[model.x_param] = fit_const_jet(0, xval)
  let nb = model.base_names.length()
  for bi in 0..<nb {
    let ei = base_to_elem[group][bi]
    locals[model.base_names[bi]] = fit_const_jet(0, theta[ei])
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: 0,
    z: [],
    scales: [],
    stack: [],
  }
  match r2c_jet_expr(st, model.body, locals) {
    Err(d) => Err(d)
    Ok(j) =>
      if !d_finite(j.v) {
        Err(ctx_diag(ctx, "domain", span_of(model.body), "拟合模型求值不是有限实数", ""))
      } else {
        Ok(j.v)
      }
  }
}

///|
fn fit_eval_model_grad(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  xval : Double,
  theta : Array[Double],
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  group : Int32,
  free_idx : Array[Int32],
  nfree : Int32,
) -> Result[R2Jet, Diagnostic] {
  let locals : Map[String, R2Jet] = Map([])
  locals[model.x_param] = fit_const_jet(nfree, xval)
  let nb = model.base_names.length()
  for bi in 0..<nb {
    let ei = base_to_elem[group][bi]
    let fi = free_idx[ei]
    if fi < 0 {
      locals[model.base_names[bi]] = fit_const_jet(nfree, theta[ei])
    } else {
      let g : Array[Double] = Array::make(nfree, 0.0)
      g[fi] = 1.0
      locals[model.base_names[bi]] = { v: theta[ei], g }
    }
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: nfree,
    z: [],
    scales: [],
    stack: [],
  }
  match r2c_jet_expr(st, model.body, locals) {
    Err(d) => Err(d)
    Ok(j) => {
      if !d_finite(j.v) {
        return Err(
          ctx_diag(ctx, "domain", span_of(model.body), "拟合模型求值不是有限实数", ""),
        )
      }
      for x in j.g {
        if !d_finite(x) {
          return Err(
            ctx_diag(ctx, "domain", span_of(model.body), "拟合模型导数非有限", ""),
          )
        }
      }
      Ok(j)
    }
  }
}

///|
fn fit_lm_residuals_value(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  theta : Array[Double],
  wy : Array[Double],
) -> Result[Array[Double], Diagnostic] {
  let m = data.refs.length()
  let out : Array[Double] = Array::make(m, 0.0)
  for i in 0..<m {
    let r = data.refs[i]
    let pt = data.points[r.raw_index]
    let xv = match fit_canonical_number(pt.x) {
      Some(d) => d
      None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 x 不是数值", ""))
    }
    let yv = match fit_canonical_number(pt.y) {
      Some(d) => d
      None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 y 不是数值", ""))
    }
    let pred = match fit_eval_model_at(
      ctx, scope, model, xv, theta, elems, base_to_elem, r.group,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    out[i] = wy[i].sqrt() * (pred - yv)
  }
  Ok(out)
}

///|
fn fit_lm_fj(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  theta : Array[Double],
  wy : Array[Double],
  free_idx : Array[Int32],
  nfree : Int32,
) -> Result[(Array[Double], Array[Array[Double]]), Diagnostic] {
  let m = data.refs.length()
  let rvals : Array[Double] = Array::make(m, 0.0)
  let jac : Array[Array[Double]] = []
  for i in 0..<m {
    let r = data.refs[i]
    let pt = data.points[r.raw_index]
    let xv = match fit_canonical_number(pt.x) {
      Some(d) => d
      None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 x 不是数值", ""))
    }
    let yv = match fit_canonical_number(pt.y) {
      Some(d) => d
      None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 y 不是数值", ""))
    }
    let jet = match fit_eval_model_grad(
      ctx, scope, model, xv, theta, elems, base_to_elem, r.group, free_idx, nfree,
    ) {
      Err(d) => return Err(d)
      Ok(j) => j
    }
    let sw = wy[i].sqrt()
    rvals[i] = sw * (jet.v - yv)
    let row : Array[Double] = Array::make(nfree, 0.0)
    for j in 0..<nfree {
      row[j] = sw * jet.g[j]
    }
    jac.push(row)
  }
  Ok((rvals, jac))
}

///|
fn fit_lm_at_bound(elem : FitElem, v : Double) -> String {
  let eps = 1.0e-9 * (1.0 + d_abs(v))
  match elem.lower {
    Some(l) =>
      if d_abs(v - l) <= eps {
        return "lower"
      }
    None => ()
  }
  match elem.upper {
    Some(u) =>
      if d_abs(v - u) <= eps {
        return "upper"
      }
    None => ()
  }
  ""
}

///|
priv struct FitSolved {
  theta : Array[Double]
  iterations : Int32
  chi_square : Double
  reduced_chi_square : Double?
  rss : Double
  predicted : Array[Double]
  residuals : Array[Double]
  weighted_residuals : Array[Double]
  x_corrected : Array[Double]?
  rank : Int32
  covariance : Array[Array[Double]]?
  covariance_note : String
  status : String
  message : String
  at_bounds : Array[String]
}

///|
/// 追加说明文本。
fn fit_join_note(a : String, b : String) -> String {
  if a == "" {
    b
  } else if b == "" {
    a
  } else {
    a + "; " + b
  }
}

///|
/// 由自由参数协方差(列顺序=free_elems)扩展为完整 p×p 协方差并对固定参数置 0。
fn fit_expand_cov(
  cov_free : Array[Array[Double]],
  free_elems : Array[Int32],
  p : Int32,
) -> Array[Array[Double]] {
  let cov : Array[Array[Double]] = []
  for _ in 0..<p {
    cov.push(Array::make(p, 0.0))
  }
  for a in 0..<free_elems.length() {
    for b in 0..<free_elems.length() {
      cov[free_elems[a]][free_elems[b]] = cov_free[a][b]
    }
  }
  cov
}

///|
/// 仅 y 误差的缩放 LM。参数向量 theta 含固定参数(不变);free_elems/free_idx 给出自由子集。
fn fit_solve_lm(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  wy : Array[Double],
  weight_mode : String,
  tol : Double,
  max_iter : Int32,
) -> Result[FitSolved, Diagnostic] {
  let p = elems.length()
  let m = data.refs.length()
  let theta : Array[Double] = Array::make(p, 0.0)
  for i, el in elems {
    theta[i] = el.init
  }
  let free_elems : Array[Int32] = []
  let free_idx : Array[Int32] = Array::make(p, -1)
  for i, el in elems {
    if !el.fixed {
      free_idx[i] = free_elems.length()
      free_elems.push(i)
    }
  }
  let nfree = free_elems.length()
  if nfree == 0 {
    let pred : Array[Double] = Array::make(m, 0.0)
    let raw : Array[Double] = Array::make(m, 0.0)
    let wr : Array[Double] = Array::make(m, 0.0)
    let mut chi2 = 0.0
    let mut rss = 0.0
    for i in 0..<m {
      let r = data.refs[i]
      let pt = data.points[r.raw_index]
      let xv = match fit_canonical_number(pt.x) {
        Some(d) => d
        None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 x 不是数值", ""))
      }
      let yv = match fit_canonical_number(pt.y) {
        Some(d) => d
        None => return Err(ctx_diag(ctx, "params", span_of(model.body), "数据 y 不是数值", ""))
      }
      let pv = match fit_eval_model_at(
        ctx, scope, model, xv, theta, elems, base_to_elem, r.group,
      ) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      pred[i] = pv
      let d = yv - pv
      raw[i] = d
      wr[i] = wy[i].sqrt() * d
      chi2 = chi2 + wy[i] * d * d
      rss = rss + d * d
    }
    let dof = m - nfree
    let reduced : Double? = if dof > 0 { Some(chi2 / dof.to_double()) } else { None }
    let status = if dof <= 0 { "dof-zero" } else { "ok" }
    let msg = if dof <= 0 {
      "全部参数已固定;自由度不足（dof=\{dof}），未计算参数协方差"
    } else {
      "全部参数已固定，未优化;自由度 \{dof}"
    }
    return Ok({
      theta,
      iterations: 0,
      chi_square: chi2,
      reduced_chi_square: reduced,
      rss,
      predicted: pred,
      residuals: raw,
      weighted_residuals: wr,
      x_corrected: None,
      rank: 0,
      covariance: None,
      covariance_note: "全部参数固定，无自由参数协方差",
      status,
      message: msg,
      at_bounds: Array::make(p, ""),
    })
  }
  // 参数尺度:非零初值绝对值;初值为 0 时用上下界宽度或 1
  let scale : Array[Double] = Array::make(nfree, 1.0)
  for fi in 0..<nfree {
    let ei = free_elems[fi]
    let el = elems[ei]
    let mut sc = d_abs(el.init)
    if sc < 1.0e-12 {
      match (el.lower, el.upper) {
        (Some(l), Some(u)) =>
          if u > l {
            sc = (u - l) * 0.25
          }
        _ => ()
      }
    }
    if !(sc > 1.0e-300) {
      sc = 1.0
    }
    scale[fi] = sc
  }
  let mut iterations : Int32 = 0
  let mut lambda = 1.0e-6
  let mut last_rel_cost = 1.0
  let mut final_r : Array[Double] = []
  let mut final_jac : Array[Array[Double]] = []
  let mut converged = false
  let mut fail_reason = ""
  while !converged {
    let fj = match fit_lm_fj(
      ctx, scope, model, data, elems, base_to_elem, theta, wy, free_idx, nfree,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let r = fj.0
    let jac = fj.1
    final_r = r
    final_jac = jac
    let mut chi2 = 0.0
    for x in r {
      chi2 = chi2 + x * x
    }
    // 梯度 g = Jᵀ r(对 theta)
    let grad : Array[Double] = Array::make(nfree, 0.0)
    for i in 0..<m {
      for j in 0..<nfree {
        grad[j] = grad[j] + jac[i][j] * r[i]
      }
    }
    let active : Array[Bool] = Array::make(nfree, false)
    let mut gmax = 0.0
    for fi in 0..<nfree {
      let ei = free_elems[fi]
      let el = elems[ei]
      let v = theta[ei]
      let atl = match el.lower {
        Some(l) => v <= l + 1.0e-12 * (1.0 + d_abs(l))
        None => false
      }
      let atu = match el.upper {
        Some(u) => v >= u - 1.0e-12 * (1.0 + d_abs(u))
        None => false
      }
      let out_lower = atl && grad[fi] > 0.0
      let out_upper = atu && grad[fi] < 0.0
      if out_lower || out_upper {
        active[fi] = true
      }
      let effg = if out_lower || out_upper { 0.0 } else { grad[fi] }
      let sg = d_abs(effg) * scale[fi]
      if sg > gmax {
        gmax = sg
      }
    }
    if chi2 <= 1.0e-30 || gmax <= tol * (1.0 + chi2) ||
      (last_rel_cost <= tol && gmax <= 1.0e-7 * (1.0 + chi2)) {
      converged = true
      break
    }
    if iterations >= max_iter {
      fail_reason = "达到最大迭代次数 \{max_iter} 仍未收敛；chi2=\{chi2}，缩放梯度=\{gmax}，上次相对降幅=\{last_rel_cost}"
      break
    }
    // 活跃集:位于边界且梯度向外的参数不参与本步
    let var_idx : Array[Int32] = []
    for fi in 0..<nfree {
      if !active[fi] {
        var_idx.push(fi)
      }
    }
    let nv = var_idx.length()
    if nv == 0 {
      converged = true
      break
    }
    // 阻尼试步
    let mut accepted = false
    let mut last_domain = ""
    let mut attempts = 0
    while attempts < 60 && !accepted {
      attempts += 1
      let rows = m + nv
      let aaug : Array[Array[Double]] = []
      for i in 0..<m {
        let row : Array[Double] = Array::make(nv, 0.0)
        for k in 0..<nv {
          row[k] = jac[i][var_idx[k]]
        }
        aaug.push(row)
      }
      let sl = lambda.sqrt()
      for k in 0..<nv {
        let row : Array[Double] = Array::make(nv, 0.0)
        row[k] = sl / scale[var_idx[k]]
        aaug.push(row)
      }
      let baug : Array[Double] = Array::make(rows, 0.0)
      for i in 0..<m {
        baug[i] = -r[i]
      }
      let step_v = match r2c_lstsq_qr(aaug, baug, rows, nv) {
        Some(s) => s
        None => {
          lambda = lambda * 10.0
          if lambda > 1.0e18 {
            break
          }
          continue
        }
      }
      let step : Array[Double] = Array::make(nfree, 0.0)
      for k in 0..<nv {
        step[var_idx[k]] = step_v[k]
      }
      let mut ratio = 0.0
      for k in 0..<nv {
        let fi = var_idx[k]
        let rr = d_abs(step_v[k]) / scale[fi]
        if rr > ratio {
          ratio = rr
        }
      }
      let mut alpha = 1.0
      if ratio > 10.0 {
        alpha = 10.0 / ratio
      }
      let cand = theta.copy()
      for j in 0..<nfree {
        let ei = free_elems[j]
        let mut v = theta[ei] + alpha * step[j]
        let el = elems[ei]
        match el.lower {
          Some(l) =>
            if v < l {
              v = l
            }
          None => ()
        }
        match el.upper {
          Some(u) =>
            if v > u {
              v = u
            }
          None => ()
        }
        cand[ei] = v
      }
      match fit_lm_residuals_value(
        ctx, scope, model, data, elems, base_to_elem, cand, wy,
      ) {
        Err(d) => {
          last_domain = d.message
          lambda = lambda * 10.0
          if lambda > 1.0e18 {
            break
          }
        }
        Ok(rt) => {
          let mut ct = 0.0
          for x in rt {
            ct = ct + x * x
          }
          if d_finite(ct) && ct < chi2 {
            if chi2 > 1.0e-300 {
              last_rel_cost = (chi2 - ct) / chi2
            } else {
              last_rel_cost = 0.0
            }
            for i in 0..<p {
              theta[i] = cand[i]
            }
            iterations += 1
            lambda = lambda * 0.25
            if lambda < 1.0e-15 {
              lambda = 1.0e-15
            }
            accepted = true
          } else {
            lambda = lambda * 10.0
            if lambda > 1.0e18 {
              break
            }
          }
        }
      }
    }
    if !accepted {
      // 若梯度已满足 KKT(边界)则视为收敛
      if gmax <= tol * (1.0 + chi2) * 100.0 && gmax <= 1.0e-7 * (1.0 + chi2) {
        converged = true
        break
      }
      fail_reason = "无法找到使加权残差下降的步长（可能初值在平坦区域/Jacobian 秩亏或边界矛盾）；chi2=\{chi2}，缩放梯度=\{gmax}，上次相对降幅=\{last_rel_cost}"
      if last_domain != "" {
        fail_reason = fail_reason + "；试算时曾遇到：" + last_domain
      }
      break
    }
  }
  if !converged {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span_of(model.body),
        "fitnl 未收敛：迭代 \{iterations} 次；\{fail_reason}",
        "可调整初值/参数上下界、增加 max_iter、检查模型量纲与数据;或减少自由参数",
      ),
    )
  }
  // 终值处重算 Jacobian 与残差
  let fj = match fit_lm_fj(
    ctx, scope, model, data, elems, base_to_elem, theta, wy, free_idx, nfree,
  ) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let rfinal = fj.0
  let jfinal = fj.1
  let mut chi2 = 0.0
  for x in rfinal {
    chi2 = chi2 + x * x
  }
  let pred : Array[Double] = Array::make(m, 0.0)
  let raw : Array[Double] = Array::make(m, 0.0)
  let wr : Array[Double] = Array::make(m, 0.0)
  let mut rss = 0.0
  for i in 0..<m {
    let rr = data.refs[i]
    let pt = data.points[rr.raw_index]
    let xv = match fit_canonical_number(pt.x) {
      Some(d) => d
      None => 0.0
    }
    let yv = match fit_canonical_number(pt.y) {
      Some(d) => d
      None => 0.0
    }
    let pv = match fit_eval_model_at(
      ctx, scope, model, xv, theta, elems, base_to_elem, rr.group,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    pred[i] = pv
    let d = yv - pv
    raw[i] = d
    wr[i] = wy[i].sqrt() * d
    rss = rss + d * d
  }
  // 秩 / 协方差
  let (rank, cov_free_opt) = r2c_qr_pivoted_cov(jfinal, m, nfree)
  let dof = m - nfree
  let mut cov_note = ""
  let mut final_cov : Array[Array[Double]]? = None
  let mut reduced : Double? = None
  let mut status = "ok"
  let mut message = ""
  let at_bounds : Array[String] = Array::make(p, "")
  if dof <= 0 {
    reduced = None
  } else {
    reduced = Some(chi2 / dof.to_double())
  }
  let mut any_bound = false
  for i, el in elems {
    if !el.fixed {
      let ab = fit_lm_at_bound(el, theta[i])
      at_bounds[i] = ab
      if ab != "" {
        any_bound = true
      }
    }
  }
  if rank < nfree {
    status = "rank-deficient"
    cov_note = "设计矩阵秩亏（秩 \{rank}/\{nfree}），参数不可辨识，未计算协方差/标准误"
    message = cov_note
  } else if any_bound {
    status = "bound-active"
    cov_note = "存在位于上下界的参数，统计量为条件统计，未报告协方差/标准误"
    message = cov_note
  } else if dof <= 0 {
    status = "dof-zero"
    if weight_mode == "absolute" {
      match cov_free_opt {
        Some(cf) => {
          final_cov = Some(fit_expand_cov(cf, free_elems, p))
          cov_note = "自由度 dof=\{(dof)}；已知绝对噪声下协方差仍由 (JᵀWJ)⁻¹ 给出"
          message = cov_note
        }
        None => {
          cov_note = "自由度不足（dof=\{dof}），未计算协方差/标准误"
          message = cov_note
        }
      }
    } else {
      cov_note = "自由度不足（dof=\{dof}），无法由残差估计方差尺度，未伪造协方差/标准误"
      message = cov_note
    }
  } else {
    match cov_free_opt {
      Some(cf) => {
        let cf2 : Array[Array[Double]] = []
        if weight_mode == "absolute" {
          for row in cf {
            cf2.push(row.copy())
          }
        } else {
          let s2 = chi2 / dof.to_double()
          for i in 0..<cf.length() {
            let row : Array[Double] = []
            for j in 0..<cf.length() {
              row.push(cf[i][j] * s2)
            }
            cf2.push(row)
          }
        }
        final_cov = Some(fit_expand_cov(cf2, free_elems, p))
        if weight_mode == "absolute" {
          message = "已知绝对噪声：协方差未按残差方差缩放"
        } else {
          message = "相对权重：协方差按 卡方/自由度 缩放"
        }
      }
      None => {
        status = "rank-deficient"
        cov_note = "QR 分解发现 Jacobian 秩亏，未计算协方差/标准误"
        message = cov_note
      }
    }
  }
  Ok({
    theta,
    iterations,
    chi_square: chi2,
    reduced_chi_square: reduced,
    rss,
    predicted: pred,
    residuals: raw,
    weighted_residuals: wr,
    x_corrected: None,
    rank,
    covariance: final_cov,
    covariance_note: cov_note,
    status,
    message,
    at_bounds,
  })
}

///|
priv struct FitWeights {
  errors_xy : Bool
  weight_mode : String
  abs_noise : Bool
  wy : Array[Double]
  wx : Array[Double]
  o_sigma_x : Array[Double]?
  o_sigma_y : Array[Double]?
  o_weight_x : Array[Double]?
  o_weight_y : Array[Double]?
}

///|
fn fit_effective_xy(
  ctx : Ctx,
  data : FitDataBundle,
  span : Span,
) -> Result[(Array[Double], Array[Double]), Diagnostic] {
  let xs : Array[Double] = []
  let ys : Array[Double] = []
  for r in data.refs {
    let pt = data.points[r.raw_index]
    let xv = match fit_canonical_number(pt.x) {
      Some(d) if d_finite(d) => d
      _ =>
        return Err(
          ctx_diag(ctx, "domain", span, "拟合数据 x 含非有限值", ""),
        )
    }
    let yv = match fit_canonical_number(pt.y) {
      Some(d) if d_finite(d) => d
      _ =>
        return Err(
          ctx_diag(ctx, "domain", span, "拟合数据 y 含非有限值", ""),
        )
    }
    xs.push(xv)
    ys.push(yv)
  }
  Ok((xs, ys))
}

///|
fn fit_data_axis_dim_keys(data : FitDataBundle) -> (String, String) {
  let mut xk = ""
  let mut yk = ""
  let mut got = false
  for pt in data.points {
    if !pt.skipped && !got {
      xk = fit_value_dim_key(pt.x)
      yk = fit_value_dim_key(pt.y)
      got = true
    }
  }
  (xk, yk)
}

///|
fn fit_measure_y_sigmas(
  data : FitDataBundle,
) -> (Bool, Array[Double]) {
  let sigs : Array[Double] = []
  let mut any_pos = false
  let mut any_zero = false
  for r in data.refs {
    let pt = data.points[r.raw_index]
    match pt.y {
      VMeasure(m) =>
        if m.sigma_canonical > 0.0 {
          any_pos = true
          sigs.push(m.sigma_canonical)
        } else {
          any_zero = true
          sigs.push(0.0)
        }
      _ => {
        any_zero = true
        sigs.push(0.0)
      }
    }
  }
  if any_pos && !any_zero {
    (true, sigs)
  } else if any_pos && any_zero {
    (false, sigs)
  } else {
    (false, [])
  }
}

///|
fn fit_check_sigmas(
  ctx : Ctx,
  arr : Array[Double],
  label : String,
  span : Span,
) -> Result[Unit, Diagnostic] {
  for i, s in arr {
    if s.is_nan() || !d_finite(s) || s <= 0.0 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "无效权重（\{label}）：第 \{i + 1} 个标准差为 \{s}，需要有限正数",
          "已知绝对噪声用 sigma_y/sigma_x 给出严格正标准差",
        ),
      )
    }
  }
  Ok(())
}

///|
fn fit_inverse_sq(
  ctx : Ctx,
  sig : Array[Double],
  label : String,
  span : Span,
) -> Result[Array[Double], Diagnostic] {
  let out : Array[Double] = []
  for i, s in sig {
    let v = 1.0 / (s * s)
    if !d_finite(v) || v <= 0.0 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "无效权重（\{label}）：第 \{i + 1} 个标准差 \{s} 导致逆方差溢出/为零",
          "",
        ),
      )
    }
    out.push(v)
  }
  Ok(out)
}

///|
fn fit_build_weights(
  ctx : Ctx,
  scope : Map[String, Value],
  opts : Map[String, String],
  data : FitDataBundle,
  groups : Int32,
  span : Span,
) -> Result[FitWeights, Diagnostic] {
  let refs = data.refs
  let eff_count = refs.length()
  let (x_dim_key, y_dim_key) = fit_data_axis_dim_keys(data)
  let y_sig_txt = fit_opt_get(opts, "sigma_y")
  let y_wtxt = match (fit_opt_get(opts, "weights_y"), fit_opt_get(opts, "wy")) {
    (Some(a), _) => Some(a)
    (None, Some(a)) => Some(a)
    (None, None) => None
  }
  let x_sig_txt = fit_opt_get(opts, "sigma_x")
  let x_wtxt = match (fit_opt_get(opts, "weights_x"), fit_opt_get(opts, "wx")) {
    (Some(a), _) => Some(a)
    (None, Some(a)) => Some(a)
    (None, None) => None
  }
  if y_sig_txt is Some(_) && y_wtxt is Some(_) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "sigma_y 与 weights_y 不能同时给出（已知绝对噪声 vs 相对权重）",
        "",
      ),
    )
  }
  if x_sig_txt is Some(_) && x_wtxt is Some(_) {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "sigma_x 与 weights_x 不能同时给出",
        "",
      ),
    )
  }
  let mut force_y = false
  let mut force_xy = false
  match fit_opt_get(opts, "errors") {
    None => ()
    Some(t) => {
      if ascii_eq_ci(fit_trim(t), "y") {
        force_y = true
      } else if ascii_eq_ci(fit_trim(t), "xy") ||
        ascii_eq_ci(fit_trim(t), "odr") {
        force_xy = true
      } else {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "errors 选项只支持 y 或 xy，收到「\{t}」",
            "y=仅纵轴有误差;xy=双轴误差 ODR",
          ),
        )
      }
    }
  }
  let has_x_spec = x_sig_txt is Some(_) || x_wtxt is Some(_)
  if force_y && has_x_spec {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "errors=y 与 sigma_x/weights_x 冲突",
        "双轴误差请去掉 errors=y 或改 errors=xy",
      ),
    )
  }
  if force_xy && !has_x_spec {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "errors=xy 需要 sigma_x 或 weights_x 指定横轴误差",
        "",
      ),
    )
  }
  let errors_xy = !force_y && (force_xy || has_x_spec)
  match fit_opt_get(opts, "method") {
    None => ()
    Some(t) => {
      let v = fit_trim(t)
      if ascii_eq_ci(v, "auto") {
        ()
      } else if ascii_eq_ci(v, "lm") {
        if errors_xy {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "双轴误差模型必须使用 ODR，不能用 method=lm",
              "去掉 method 或写 method=odr",
            ),
          )
        }
      } else if ascii_eq_ci(v, "odr") {
        if !errors_xy {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "method=odr 需要 sigma_x/weights_x 指定横轴误差",
              "",
            ),
          )
        }
      } else {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "method 选项只支持 auto/lm/odr，收到「\{t}」",
            "",
          ),
        )
      }
    }
  }
  if errors_xy {
    if groups != 1 {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "双轴误差(ODR)拟合当前只支持单组 groups=1（收到 groups=\{groups}）",
          "多组数据请先分别拟合，或改用仅 y 误差的分组模型;这是 R3.0 的明确限制",
        ),
      )
    }
    if x_sig_txt is Some(xt) {
      if y_wtxt is Some(_) {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "双轴绝对噪声(sigma_x)需要 y 也用 sigma_y，不能混用 weights_y",
            "",
          ),
        )
      }
      let sx = match fit_resolve_series(
        ctx, scope, xt, "sigma_x", refs, data.total_raw, data.group_raw_counts,
        groups, false, x_dim_key, span,
      ) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match fit_check_sigmas(ctx, sx, "sigma_x", span) {
        Err(d) => return Err(d)
        Ok(_) => ()
      }
      let sy = match y_sig_txt {
        Some(yt) =>
          match fit_resolve_series(
            ctx, scope, yt, "sigma_y", refs, data.total_raw,
            data.group_raw_counts, groups, false, y_dim_key, span,
          ) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
        None => {
          let (ok, arr) = fit_measure_y_sigmas(data)
          if !ok {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span,
                "双轴绝对噪声模型需要 sigma_y（或 y 数据逐点带 ± 不确定度）",
                "",
              ),
            )
          }
          arr
        }
      }
      match fit_check_sigmas(ctx, sy, "sigma_y", span) {
        Err(d) => return Err(d)
        Ok(_) => ()
      }
      let wy = match fit_inverse_sq(ctx, sy, "sigma_y", span) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      let wx = match fit_inverse_sq(ctx, sx, "sigma_x", span) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      return Ok({
        errors_xy: true,
        weight_mode: "absolute",
        abs_noise: true,
        wy,
        wx,
        o_sigma_x: Some(sx),
        o_sigma_y: Some(sy),
        o_weight_x: None,
        o_weight_y: None,
      })
    }
    // 相对权重双轴
    let xt = match x_wtxt {
      Some(t) => t
      None => ""
    }
    let yt = match y_wtxt {
      Some(t) => t
      None =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "双轴相对权重模型需要 weights_y（与 weights_x 成对）",
            "",
          ),
        )
    }
    let wx = match fit_resolve_series(
      ctx, scope, xt, "weights_x", refs, data.total_raw,
      data.group_raw_counts, groups, true, "", span,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let wy = match fit_resolve_series(
      ctx, scope, yt, "weights_y", refs, data.total_raw,
      data.group_raw_counts, groups, true, "", span,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    return Ok({
      errors_xy: true,
      weight_mode: "relative",
      abs_noise: false,
      wy,
      wx,
      o_sigma_x: None,
      o_sigma_y: None,
      o_weight_x: Some(wx),
      o_weight_y: Some(wy),
    })
  }
  // 仅 y 误差
  if y_sig_txt is Some(yt) {
    let sy = match fit_resolve_series(
      ctx, scope, yt, "sigma_y", refs, data.total_raw,
      data.group_raw_counts, groups, false, y_dim_key, span,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    match fit_check_sigmas(ctx, sy, "sigma_y", span) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    let wy = match fit_inverse_sq(ctx, sy, "sigma_y", span) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let wx : Array[Double] = Array::make(eff_count, 1.0)
    return Ok({
      errors_xy: false,
      weight_mode: "absolute",
      abs_noise: true,
      wy,
      wx,
      o_sigma_x: None,
      o_sigma_y: Some(sy),
      o_weight_x: None,
      o_weight_y: None,
    })
  }
  if y_wtxt is Some(yt) {
    let wy = match fit_resolve_series(
      ctx, scope, yt, "weights_y", refs, data.total_raw,
      data.group_raw_counts, groups, true, "", span,
    ) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let wx : Array[Double] = Array::make(eff_count, 1.0)
    return Ok({
      errors_xy: false,
      weight_mode: "relative",
      abs_noise: false,
      wy,
      wx,
      o_sigma_x: None,
      o_sigma_y: None,
      o_weight_x: None,
      o_weight_y: Some(wy),
    })
  }
  let (has_meas, sigs) = fit_measure_y_sigmas(data)
  if has_meas {
    match fit_check_sigmas(ctx, sigs, "sigma_y", span) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    let wy = match fit_inverse_sq(ctx, sigs, "sigma_y", span) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let wx : Array[Double] = Array::make(eff_count, 1.0)
    return Ok({
      errors_xy: false,
      weight_mode: "absolute",
      abs_noise: true,
      wy,
      wx,
      o_sigma_x: None,
      o_sigma_y: Some(sigs),
      o_weight_x: None,
      o_weight_y: None,
    })
  }
  // 检查混合了带 ± 与不带 ± 的点
  let mut any_pos = false
  let mut any_zero = false
  for r in refs {
    let pt = data.points[r.raw_index]
    match pt.y {
      VMeasure(m) =>
        if m.sigma_canonical > 0.0 {
          any_pos = true
        } else {
          any_zero = true
        }
      _ => any_zero = true
    }
  }
  if any_pos && any_zero {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "无效权重（sigma_y）：部分点带 ± 不确定度而部分点没有",
        "要么所有点都给 ± 误差，要么用 sigma_y/weights_y 统一指定",
      ),
    )
  }
  let wy : Array[Double] = Array::make(eff_count, 1.0)
  let wx : Array[Double] = Array::make(eff_count, 1.0)
  Ok({
    errors_xy: false,
    weight_mode: "equal",
    abs_noise: false,
    wy,
    wx,
    o_sigma_x: None,
    o_sigma_y: None,
    o_weight_x: None,
    o_weight_y: None,
  })
}

///|
priv struct FitErrBox {
  mut msg : String
}

///|
fn fit_to_fixed(a : Array[Double]) -> FixedArray[Double] {
  let out = FixedArray::make(a.length(), 0.0)
  for i in 0..<a.length() {
    out[i] = a[i]
  }
  out
}

///|
fn fit_odr_model_value(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  xv : Double,
  beta : FixedArray[Double],
) -> Result[Double, Diagnostic] {
  let locals : Map[String, R2Jet] = Map([])
  locals[model.x_param] = fit_const_jet(0, xv)
  for bi, b in model.base_names {
    locals[b] = fit_const_jet(0, beta[bi])
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: 0,
    z: [],
    scales: [],
    stack: [],
  }
  match r2c_jet_expr(st, model.body, locals) {
    Err(d) => Err(d)
    Ok(j) =>
      if !d_finite(j.v) {
        Err(ctx_diag(ctx, "domain", span_of(model.body), "拟合模型求值不是有限实数", ""))
      } else {
        Ok(j.v)
      }
  }
}

///|
fn fit_odr_model_grad_beta(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  xv : Double,
  beta : FixedArray[Double],
  npar : Int,
) -> Result[R2Jet, Diagnostic] {
  let locals : Map[String, R2Jet] = Map([])
  locals[model.x_param] = fit_const_jet(npar, xv)
  for bi, b in model.base_names {
    let g : Array[Double] = Array::make(npar, 0.0)
    if bi < npar {
      g[bi] = 1.0
    }
    locals[b] = { v: beta[bi], g }
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: npar,
    z: [],
    scales: [],
    stack: [],
  }
  match r2c_jet_expr(st, model.body, locals) {
    Err(d) => Err(d)
    Ok(j) =>
      if !d_finite(j.v) {
        Err(ctx_diag(ctx, "domain", span_of(model.body), "拟合模型求值不是有限实数", ""))
      } else {
        Ok(j)
      }
  }
}

///|
fn fit_odr_model_grad_x(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  xv : Double,
  beta : FixedArray[Double],
) -> Result[R2Jet, Diagnostic] {
  let locals : Map[String, R2Jet] = Map([])
  locals[model.x_param] = { v: xv, g: [1.0] }
  for bi, b in model.base_names {
    locals[b] = fit_const_jet(1, beta[bi])
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: 1,
    z: [],
    scales: [],
    stack: [],
  }
  match r2c_jet_expr(st, model.body, locals) {
    Err(d) => Err(d)
    Ok(j) =>
      if !d_finite(j.v) {
        Err(ctx_diag(ctx, "domain", span_of(model.body), "拟合模型求值不是有限实数", ""))
      } else {
        Ok(j)
      }
  }
}

///|
fn fit_solve_odr(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  weights : FitWeights,
  tol : Double,
  max_iter : Int32,
  span : Span,
) -> Result[FitSolved, Diagnostic] {
  let p = elems.length()
  let (xs, ys) = match fit_effective_xy(ctx, data, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let m = xs.length()
  let mut nfree = 0
  let mut any_lower = false
  let mut any_upper = false
  for el in elems {
    if !el.fixed {
      nfree += 1
    }
    if el.lower is Some(_) {
      any_lower = true
    }
    if el.upper is Some(_) {
      any_upper = true
    }
  }
  if nfree == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "双轴误差(ODR)拟合需要至少一个自由参数",
        "请去掉部分 fixed 或改用仅 y 误差模型",
      ),
    )
  }
  let beta0 : Array[Double] = Array::make(p, 0.0)
  for i, el in elems {
    beta0[i] = el.init
  }
  let fix_beta = FixedArray::make(p, false)
  let mut low_arr : FixedArray[Double]? = None
  let mut up_arr : FixedArray[Double]? = None
  let lo_tmp = FixedArray::make(p, -1.0e100)
  let up_tmp = FixedArray::make(p, 1.0e100)
  for i, el in elems {
    fix_beta[i] = el.fixed
    match el.lower {
      Some(l) => lo_tmp[i] = l
      None => ()
    }
    match el.upper {
      Some(u) => up_tmp[i] = u
      None => ()
    }
  }
  if any_lower {
    low_arr = Some(lo_tmp)
  }
  if any_upper {
    up_arr = Some(up_tmp)
  }
  let errbox : FitErrBox = { msg: "" }
  let mf : @types.ModelFn = (xv, beta) =>
    match fit_odr_model_value(ctx, scope, model, xv, beta) {
      Ok(v) => v
      Err(d) => {
        errbox.msg = d.message
        @double.not_a_number
      }
    }
  let jacb : @types.JacBetaFn = (xv, beta, out) => {
    let plen = beta.length()
    match fit_odr_model_grad_beta(ctx, scope, model, xv, beta, plen) {
      Ok(j) =>
        for k in 0..<plen {
          out[k] = j.g[k]
        }
      Err(d) => {
        errbox.msg = d.message
        for k in 0..<plen {
          out[k] = 0.0
        }
      }
    }
  }
  let jacx : @types.JacXFn = (xv, beta) =>
    match fit_odr_model_grad_x(ctx, scope, model, xv, beta) {
      Ok(j) => j.g[0]
      Err(d) => {
        errbox.msg = d.message
        @double.not_a_number
      }
    }
  let opts : @types.Options = {
    ..@types.Options::default_options(),
    maxit: max_iter,
    sstol: Some(tol),
    partol: Some(tol),
    fix_beta: Some(fix_beta),
    lower_beta: match low_arr {
      Some(a) => Some(@types.VecSpec::Vec(a))
      None => None
    },
    upper_beta: match up_arr {
      Some(a) => Some(@types.VecSpec::Vec(a))
      None => None
    },
    sigma_x: match weights.o_sigma_x {
      Some(a) =>
        if weights.abs_noise {
          Some(@types.VecSpec::Vec(fit_to_fixed(a)))
        } else {
          None
        }
      None => None
    },
    sigma_y: match weights.o_sigma_y {
      Some(a) =>
        if weights.abs_noise {
          Some(@types.VecSpec::Vec(fit_to_fixed(a)))
        } else {
          None
        }
      None => None
    },
    weight_x: match weights.o_weight_x {
      Some(a) =>
        if weights.abs_noise {
          None
        } else {
          Some(@types.VecSpec::Vec(fit_to_fixed(a)))
        }
      None => None
    },
    weight_y: match weights.o_weight_y {
      Some(a) =>
        if weights.abs_noise {
          None
        } else {
          Some(@types.VecSpec::Vec(fit_to_fixed(a)))
        }
      None => None
    },
    jac_beta: Some(jacb),
    jac_x: Some(jacx),
  }
  let res = match @api.fit(mf, xs, ys, beta0, options=opts) {
    Err(e) =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitnl 双轴 ODR 输入无效：\{e.message()}",
          "请检查数据长度、权重/标准差、上下界与初值是否满足 ODR 要求",
        ),
      )
    Ok(r) => r
  }
  let info = res.stop.to_info()
  if !res.success && info % 10 == 4 {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span,
        "fitnl 未收敛：双轴 ODR 达到最大迭代次数 \{max_iter}（info=\{info}）",
        "可增大 max_iter、改善初值/参数尺度或检查模型与权重",
      ),
    )
  }
  if res.stop.numerical_error {
    return Err(
      ctx_diag(
        ctx,
        "solve",
        span,
        "fitnl 双轴 ODR 数值失败（info=\{info}）：\{res.stop.message()}",
        "可能由尺度/权重不合适或导数不连续导致;请调整初值/尺度",
      ),
    )
  }
  if res.stop.model_rejected && errbox.msg != "" {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "fitnl 双轴 ODR 模型求值失败：\{errbox.msg}",
        "请检查模型定义域与初值",
      ),
    )
  }
  let theta : Array[Double] = res.beta.copy()
  let beta_fx = fit_to_fixed(theta)
  let xcorr : Array[Double] = res.xplusd.copy()
  let pred : Array[Double] = Array::make(m, 0.0)
  let raw : Array[Double] = Array::make(m, 0.0)
  let wr : Array[Double] = Array::make(m, 0.0)
  let mut rss = 0.0
  for i in 0..<m {
    let pv = match fit_odr_model_value(ctx, scope, model, xcorr[i], beta_fx) {
      Ok(v) => v
      Err(d) => return Err(d)
    }
    pred[i] = pv
    let d = ys[i] - pv
    raw[i] = d
    wr[i] = weights.wy[i].sqrt() * d
    rss = rss + d * d
  }
  let chi2 = res.sum_square
  let dof = m - nfree
  let rank = match res.rank {
    Some(r) => r
    None => 0
  }
  let at_bounds : Array[String] = Array::make(p, "")
  let mut any_bound = false
  for i, el in elems {
    if !el.fixed {
      let ab = fit_lm_at_bound(el, theta[i])
      at_bounds[i] = ab
      if ab != "" {
        any_bound = true
      }
    }
  }
  let mut status = "ok"
  let mut message = ""
  let mut cov_note = ""
  let mut final_cov : Array[Array[Double]]? = None
  let reduced : Double? = if dof > 0 {
    Some(chi2 / dof.to_double())
  } else {
    None
  }
  let stats_note = match res.stats_note {
    Some(s) => s
    None => ""
  }
  let rank_def = res.stop.rank_deficient || rank < nfree
  if rank_def {
    status = "rank-deficient"
    cov_note = "设计矩阵秩亏（秩 \{rank}/\{nfree}），参数不可辨识，未计算协方差/标准误"
    message = cov_note
  } else if any_bound {
    status = "bound-active"
    cov_note = "存在位于上下界的参数，统计量为条件统计，未报告协方差/标准误"
    message = cov_note
  } else if dof <= 0 && !weights.abs_noise {
    status = "dof-zero"
    cov_note = "自由度不足（dof=\{dof}），无法由残差估计方差尺度，未伪造协方差/标准误"
    message = cov_note
  } else {
    match res.cov_beta {
      Some(flat) =>
        if flat.length() != p * p {
          cov_note = "ODR 协方差尺寸异常，未报告"
          message = cov_note
        } else {
          let cov : Array[Array[Double]] = []
          let s2 = if weights.abs_noise {
            1.0
          } else if dof > 0 {
            chi2 / dof.to_double()
          } else {
            1.0
          }
          for i in 0..<p {
            let row : Array[Double] = Array::make(p, 0.0)
            for j in 0..<p {
              row[j] = flat[i * p + j] * s2
            }
            cov.push(row)
          }
          final_cov = Some(cov)
          if dof <= 0 {
            status = "dof-zero"
            message = "自由度不足（dof=\{dof}）；已知绝对噪声下仍按加权 Jacobian 给出协方差"
          } else if weights.abs_noise {
            message = "已知绝对噪声：ODR 协方差未按残差方差缩放"
          } else {
            message = "相对权重：ODR 协方差按 卡方/自由度 缩放"
          }
        }
      None => {
        let why = if stats_note != "" {
          stats_note
        } else {
          "ODR 未返回协方差"
        }
        cov_note = why
        message = why
      }
    }
  }
  if stats_note != "" {
    message = fit_join_note(message, stats_note)
  }
  Ok({
    theta,
    iterations: res.niter,
    chi_square: chi2,
    reduced_chi_square: reduced,
    rss,
    predicted: pred,
    residuals: raw,
    weighted_residuals: wr,
    x_corrected: Some(xcorr),
    rank,
    covariance: final_cov,
    covariance_note: cov_note,
    status,
    message,
    at_bounds,
  })
}

///|
fn fit_display_x(pt : FitRawPoint, data : FitDataBundle) -> Double {
  r2_axis_value(pt.x, data.x_factor)
}

///|
fn fit_display_y(pt : FitRawPoint, data : FitDataBundle) -> Double {
  r2_axis_value(pt.y, data.y_factor)
}

///|
fn fit_curve_for_group(
  ctx : Ctx,
  scope : Map[String, Value],
  model : FitModel,
  data : FitDataBundle,
  elems : Array[FitElem],
  base_to_elem : Array[Array[Int32]],
  theta : Array[Double],
  group : Int32,
  x_lo : Double,
  x_hi : Double,
  sample_n : Int32,
) -> (Array[CurveSegment], String, String, Int32, Double?, Double?) {
  if !(x_hi > x_lo) {
    return ([], "invalid", "横坐标范围只有一个点(常量 x)或无效，无法绘制连续拟合曲线", 0, None, None)
  }
  let segs : Array[CurveSegment] = []
  let cur : Array[CurvePoint] = []
  let mut sample_count = 0
  let mut ymin : Double? = None
  let mut ymax : Double? = None
  let mut last_reason = ""
  for k in 0..<sample_n {
    let t = k.to_double() / (sample_n - 1).to_double()
    let xd = x_lo + (x_hi - x_lo) * t
    let xc = xd * data.x_factor
    match fit_eval_model_at(
      ctx, scope, model, xc, theta, elems, base_to_elem, group,
    ) {
      Err(d) => {
        last_reason = d.message
        if cur.length() >= 2 {
          segs.push({ points: cur.copy() })
        }
        let _ = cur.clear()
      }
      Ok(yc) => {
        let yd = yc / data.y_factor
        if !d_finite(yd) {
          last_reason = "拟合值非有限"
          if cur.length() >= 2 {
            segs.push({ points: cur.copy() })
          }
          let _ = cur.clear()
        } else {
          cur.push({ x: xd, y: yd })
          sample_count += 1
          match ymin {
            None => ymin = Some(yd)
            Some(v) =>
              if yd < v {
                ymin = Some(yd)
              }
          }
          match ymax {
            None => ymax = Some(yd)
            Some(v) =>
              if yd > v {
                ymax = Some(yd)
              }
          }
        }
      }
    }
  }
  if cur.length() >= 2 {
    segs.push({ points: cur })
  }
  if segs.length() == 0 {
    let why = if last_reason != "" {
      last_reason
    } else {
      "拟合曲线采样点不足"
    }
    return ([], "invalid", why, sample_count, ymin, ymax)
  }
  (segs, "ok", "", sample_count, ymin, ymax)
}

///|
fn fit_x_range_display(
  data : FitDataBundle,
) -> (Double, Double) {
  let mut lo = 0.0
  let mut hi = 0.0
  let mut got = false
  for pt in data.points {
    if pt.skipped {
      continue
    }
    let xd = fit_display_x(pt, data)
    if !d_finite(xd) {
      continue
    }
    if !got {
      lo = xd
      hi = xd
      got = true
    } else {
      if xd < lo {
        lo = xd
      }
      if xd > hi {
        hi = xd
      }
    }
  }
  (lo, hi)
}

///|
fn fit_make_param_info(
  el : FitElem,
  value : Double,
  at_bound : String,
  se : Double?,
) -> FitParamInfo {
  {
    name: el.name,
    base: el.base,
    group: el.group,
    shared: el.shared,
    fixed: el.fixed,
    value,
    unit: el.unit,
    unit_atoms: el.atoms,
    lower: el.lower,
    upper: el.upper,
    at_bound,
    se,
  }
}

///|
fn fit_param_value_of_info(p : FitParamInfo) -> Value {
  if p.unit_atoms.length() == 0 {
    VReal(p.value)
  } else {
    match measure_make_plain(p.value, p.unit_atoms, "fitnl:param") {
      Ok(m) => VMeasure(m)
      Err(_) => VReal(p.value)
    }
  }
}

///|
fn fit_eval_fitnl(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let nargs = args.length()
  if nargs < 3 || nargs > 5 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fitnl 需要 3–5 个参数: fitnl[F, x, y, {初值}, \"选项\"] 或 fitnl[F, ref[\"图\"], {初值}, \"选项\"]，收到 \{nargs} 个",
        "示例: F[t] := A*exp[-k*t]+B; fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
      ),
    )
  }
  let mut is_chart = false
  let mut x_expr = args[1]
  let y_expr = args[2]
  let mut init_expr = args[3]
  let mut opts_expr : Expr? = None
  if nargs == 3 {
    is_chart = true
    x_expr = args[1]
    init_expr = args[2]
  } else if nargs == 4 {
    let is_ref_call = match strip_group(args[1]) {
      ECall(nm, _, _) => ascii_eq_ci(nm, "ref")
      _ => false
    }
    if is_ref_call {
      is_chart = true
      init_expr = args[2]
      opts_expr = Some(args[3])
    } else {
      init_expr = args[3]
    }
  } else {
    init_expr = args[3]
    opts_expr = Some(args[4])
  }
  let opts_text = match opts_expr {
    None => ""
    Some(oe) =>
      match strip_group(oe) {
        EString(s, _) => s
        _ =>
          return Err(
            ctx_diag(
              ctx,
              "params",
              span_of(oe),
              "fitnl 的选项必须是带双引号的字符串，如 \"params=A,k,B; fixed=B\"",
              "",
            ),
          )
      }
  }
  let opts = match fit_parse_opt_text(ctx, opts_text, span) {
    Err(d) => return Err(d)
    Ok(m) => m
  }
  let model = match fit_extract_model(ctx, args[0], opts, span, scope) {
    Err(d) => return Err(d)
    Ok(m) => m
  }
  let groups = match fit_parse_groups(ctx, opts, span) {
    Err(d) => return Err(d)
    Ok(g) => g
  }
  let (elems, base_to_elem) = match fit_build_elems(ctx, model, opts, groups, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let p = elems.length()
  let init = match fit_eval_init(ctx, init_expr, scope, p, span_of(init_expr)) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let data = if is_chart {
    let cv = match eval_expr(ctx, x_expr, scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let chart_val = match cv {
      VRef(h) =>
        match r2_resolve_ref_value(ctx, h, span_of(x_expr)) {
          Err(d) => return Err(d)
          Ok((v, _tc, _tk, _li)) => v
        }
      VChart(ch) => VChart(ch)
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(x_expr),
            "fitnl 数据必须是 ref[\"标签\"] 或图形对象，得到 \{describe_value_kind(other)}",
            "示例: label[\"data\", scatter[x[n], y[n], n in 1..n]] 后写 fitnl[F, ref[\"data\"], {初值}, \"params=...\"]",
          ),
        )
    }
    let ch = match chart_val {
      VChart(c) => c
      _ =>
        return Err(
          ctx_diag(ctx, "params", span_of(x_expr), "fitnl 数据图不是图形对象", ""),
        )
    }
    match fit_build_data(
      ctx, chart_val, VReal(0.0), groups, span, span_of(x_expr), span_of(x_expr),
      true, ch.skipped, ch.x_unit, ch.y_unit, "ref[\"\{ch.x_expr}\"]",
    ) {
      Err(d) => return Err(d)
      Ok(d) => d
    }
  } else {
    let xv = match eval_expr(ctx, x_expr, scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let yv = match eval_expr(ctx, y_expr, scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let source_text = r2_expr_text(x_expr) + ", " + r2_expr_text(y_expr)
    match fit_build_data(
      ctx, xv, yv, groups, span, span_of(x_expr), span_of(y_expr), false, [],
      "", "", source_text,
    ) {
      Err(d) => return Err(d)
      Ok(d) => d
    }
  }
  let eff_count = data.refs.length()
  if eff_count == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fitnl 没有有效数据点（全部缺测或为空）",
        "请补充有效数据;缺测用 _ 占位会成对跳过",
      ),
    )
  }
  match fit_run_dim_inference(ctx, scope, model, data, elems, init, span) {
    Err(d) => return Err(d)
    Ok(_) => ()
  }
  match fit_parse_fixed_bounds(ctx, opts, elems, span) {
    Err(d) => return Err(d)
    Ok(_) => ()
  }
  let mut nfree = 0
  for el in elems {
    if !el.fixed {
      nfree += 1
    }
  }
  if nfree > eff_count {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fitnl 自由度不足：有效数据点 \{eff_count} 少于自由参数个数 \{nfree}",
        "补充数据、固定部分参数或减少参数;自由度不足时不会伪造参数唯一解",
      ),
    )
  }
  let weights = match fit_build_weights(ctx, scope, opts, data, groups, span) {
    Err(d) => return Err(d)
    Ok(w) => w
  }
  let tol = match fit_parse_tol(ctx, opts, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let max_iter = match fit_parse_max_iter(ctx, opts, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let solved = if weights.errors_xy {
    match fit_solve_odr(
      ctx, scope, model, data, elems, weights, tol, max_iter, span,
    ) {
      Err(d) => return Err(d)
      Ok(s) => s
    }
  } else {
    match fit_solve_lm(
      ctx, scope, model, data, elems, base_to_elem, weights.wy,
      weights.weight_mode, tol, max_iter,
    ) {
      Err(d) => return Err(d)
      Ok(s) => s
    }
  }
  let (_, ys_canon) = match fit_effective_xy(ctx, data, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let xs_canon : Array[Double] = []
  for r in data.refs {
    let pt = data.points[r.raw_index]
    let xv = match fit_canonical_number(pt.x) {
      Some(d) => d
      None => 0.0
    }
    xs_canon.push(xv)
  }
  let (x_lo, x_hi) = fit_x_range_display(data)
  // 残差子图显示坐标
  let residual_x : Array[Double] = []
  let residual_y : Array[Double] = []
  for i in 0..<eff_count {
    let r = data.refs[i]
    let pt = data.points[r.raw_index]
    let mut xd = fit_display_x(pt, data)
    match solved.x_corrected {
      Some(xc) => xd = xc[i] / data.x_factor
      None => ()
    }
    residual_x.push(xd)
    residual_y.push(solved.residuals[i] / data.y_factor)
  }
  let dof = eff_count - nfree
  // 参数元数据 + 标准误
  let params : Array[FitParamInfo] = []
  for i, el in elems {
    let se : Double? = match solved.covariance {
      Some(cov) =>
        if el.fixed {
          Some(0.0)
        } else if i < cov.length() && i < cov[i].length() {
          let v = cov[i][i]
          if d_finite(v) && v >= 0.0 {
            Some(v.sqrt())
          } else {
            None
          }
        } else {
          None
        }
      None => None
    }
    params.push(
      fit_make_param_info(el, solved.theta[i], solved.at_bounds[i], se),
    )
  }
  // 图表曲线(按组)
  let curves : Array[CurveData] = []
  let sample_n = 129
  let mut curve_y_min : Double? = None
  let mut curve_y_max : Double? = None
  if groups == 1 || !weights.errors_xy {
    for g in 0..<groups {
      let (segs, cstate, creason, scount, ylo, yhi) = fit_curve_for_group(
        ctx, scope, model, data, elems, base_to_elem, solved.theta, g,
        x_lo, x_hi, sample_n,
      )
      match ylo {
        Some(v) =>
          match curve_y_min {
            None => curve_y_min = Some(v)
            Some(prev) =>
              if v < prev {
                curve_y_min = Some(v)
              }
          }
        None => ()
      }
      match yhi {
        Some(v) =>
          match curve_y_max {
            None => curve_y_max = Some(v)
            Some(prev) =>
              if v > prev {
                curve_y_max = Some(v)
              }
          }
        None => ()
      }
      let cname = if groups == 1 {
        "非线性加权拟合"
      } else {
        "非线性拟合(组 \{g + 1})"
      }
      let legend = if cstate == "ok" {
        if weights.errors_xy {
          "ODR 拟合 (n=\{eff_count})"
        } else if groups == 1 {
          "非线性拟合 (n=\{eff_count})"
        } else {
          "非线性拟合 组\{g + 1} (n=\{eff_count})"
        }
      } else {
        "拟合曲线不可用"
      }
      let expr_text = model.name + "[" + model.x_param + "]"
      curves.push(
        fg_curve_data(
          ctx.cell + ":fitnl:" + g.to_string(),
          cname,
          expr_text,
          fg_palette_color(g),
          "solid",
          false,
          cstate,
          creason,
          model.x_param,
          Some(x_lo),
          Some(x_hi),
          data.x_unit,
          data.y_unit,
          segs,
          scount,
          [],
          legend,
        ),
      )
    }
  }
  // 图表点(保留原始显示值)
  let pts : Array[ChartPoint] = []
  for pt in data.points {
    if !pt.skipped {
      pts.push({ key: pt.key, x: pt.x, y: pt.y, source: "fitnl" })
    }
  }
  // 自动范围
  let xr = r2_range_new()
  let yr = r2_range_new()
  for pt in data.points {
    if pt.skipped {
      continue
    }
    r2_range_add(xr, fit_display_x(pt, data))
    r2_range_add(yr, fit_display_y(pt, data))
  }
  match curve_y_min {
    Some(v) => r2_range_add(yr, v)
    None => ()
  }
  match curve_y_max {
    Some(v) => r2_range_add(yr, v)
    None => ()
  }
  let info : FitNlInfo = {
    model_name: model.name,
    model_formula: model.formula_text,
    x_param: model.x_param,
    error_model: if weights.errors_xy { "xy" } else { "y" },
    weight_mode: weights.weight_mode,
    effective_points: eff_count,
    skipped_points: data.skipped.length(),
    skipped: data.skipped,
    group_count: groups,
    params,
    predicted: solved.predicted,
    residuals: solved.residuals,
    weighted_residuals: solved.weighted_residuals,
    x_values: xs_canon,
    y_values: ys_canon,
    x_corrected: solved.x_corrected,
    residual_x,
    residual_y,
    x_atoms: data.x_atoms,
    y_atoms: data.y_atoms,
    dof,
    chi_square: solved.chi_square,
    reduced_chi_square: solved.reduced_chi_square,
    rss: solved.rss,
    covariance: solved.covariance,
    covariance_note: solved.covariance_note,
    rank: solved.rank,
    status: solved.status,
    message: solved.message,
    iterations: solved.iterations,
    interval_lo: x_lo,
    interval_hi: x_hi,
    x_unit: data.x_unit,
    y_unit: data.y_unit,
  }
  let skipped_reason = if data.skipped.length() > 0 {
    "含缺测/跳过行，已跳过 \{data.skipped.length()} 行"
  } else {
    ""
  }
  let x_min_v = r2_range_min(xr)
  let x_max_v = r2_range_max(xr)
  let y_min_v = r2_range_min(yr)
  let y_max_v = r2_range_max(yr)
  let domain_text = model.x_param + " in " + r2_real_auto(x_lo) + ".." +
    r2_real_auto(x_hi) +
    (if data.x_unit != "" { " " + data.x_unit } else { "" })
  let chart : ChartData = {
    mode: "formula",
    title: "",
    x_label: model.x_param,
    y_label: "y",
    points: pts,
    skipped_count: data.skipped.length(),
    skipped_reason,
    x_unit: data.x_unit,
    y_unit: data.y_unit,
    x_expr: model.x_param,
    y_expr: model.formula_text,
    selection: "",
    source: data.source_text,
    skipped: data.skipped,
    x_min: x_min_v,
    x_max: x_max_v,
    y_min: y_min_v,
    y_max: y_max_v,
    chart_kind: "fit",
    x_param: model.x_param,
    domain_lo: Some(x_lo),
    domain_hi: Some(x_hi),
    domain_unit: data.x_unit,
    domain_text,
    can_curve: false,
    curve_reason: "fitnl 拟合图由模型与数据生成;预测请用 fitpred[fit, x] 或函数公式图层",
    curves,
    auto_x_min: x_min_v,
    auto_x_max: x_max_v,
    auto_y_min: y_min_v,
    auto_y_max: y_max_v,
    sampled_window_lo: None,
    sampled_window_hi: None,
    fit: None,
    fitnl: Some(info),
    spectrum: None,
  }
  // 顶层拟合成功后把参数写回环境(可继续引用 A、k、B)
  if ctx.depth == 0 {
    for p_i, el in elems {
      let val = fit_param_value_of_info(params[p_i])
      if !(ctx.env.get(el.name) is Some(VVar(_))) {
        ctx.env[el.name] = val
      } else {
        ctx.env[el.name] = val
      }
    }
  }
  Ok(VChart(chart))
}

///|
fn fit_values_array(
  ctx : Ctx,
  vals : Array[Double],
  atoms : Array[UnitAtom],
  source : String,
) -> Value {
  let items : Array[Value] = []
  for v in vals {
    if atoms.length() == 0 {
      items.push(VReal(v))
    } else {
      match measure_make_plain(v, atoms, source) {
        Ok(m) => items.push(VMeasure(m))
        Err(_) => items.push(VReal(v))
      }
    }
  }
  VArray(r2_arraydata_make(items, [vals.length()], source))
}

///|
fn fitnl_property_opt(
  ctx : Ctx,
  ch : ChartData,
  prop : String,
  span : Span,
) -> Result[Value?, Diagnostic] {
  let info = match ch.fitnl {
    Some(i) => i
    None => return Ok(None)
  }
  for p in info.params {
    if p.name == prop {
      return Ok(Some(fit_param_value_of_info(p)))
    }
  }
  if ascii_eq_ci(prop, "chi2") || ascii_eq_ci(prop, "chisquare") ||
    ascii_eq_ci(prop, "chisq") {
    return Ok(Some(VReal(info.chi_square)))
  }
  if ascii_eq_ci(prop, "rss") {
    return Ok(Some(VReal(info.rss)))
  }
  if ascii_eq_ci(prop, "dof") {
    return Ok(Some(VInt(info.dof.to_int64())))
  }
  if ascii_eq_ci(prop, "n") || ascii_eq_ci(prop, "effectivepoints") ||
    ascii_eq_ci(prop, "points") {
    return Ok(Some(VInt(info.effective_points.to_int64())))
  }
  if ascii_eq_ci(prop, "skipped") {
    return Ok(Some(VInt(info.skipped_points.to_int64())))
  }
  if ascii_eq_ci(prop, "iterations") || ascii_eq_ci(prop, "iter") {
    return Ok(Some(VInt(info.iterations.to_int64())))
  }
  if ascii_eq_ci(prop, "rank") {
    return Ok(Some(VInt(info.rank.to_int64())))
  }
  if ascii_eq_ci(prop, "covavailable") || ascii_eq_ci(prop, "hascov") ||
    ascii_eq_ci(prop, "covok") {
    return Ok(Some(VBool(info.covariance is Some(_))))
  }
  if ascii_eq_ci(prop, "cov") {
    match info.covariance {
      Some(cov) => {
        let p = cov.length()
        let rows : Array[Value] = []
        for i in 0..<p {
          let row : Array[Value] = []
          for j in 0..<p {
            row.push(VReal(cov[i][j]))
          }
          rows.push(VArray(r2_arraydata_make(row, [p], ctx.cell)))
        }
        return Ok(Some(VArray(r2_arraydata_make(rows, [p, p], ctx.cell))))
      }
      None => {
        let why = if info.covariance_note != "" {
          info.covariance_note
        } else {
          "参数不可辨识或协方差未计算"
        }
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "拟合结果没有可用协方差：\{why}",
            "不伪造置信区间;可检查秩亏/边界/自由度或提供已知绝对噪声",
          ),
        )
      }
    }
  }
  if ascii_eq_ci(prop, "se") {
    if info.covariance is None {
      let why = if info.covariance_note != "" {
        info.covariance_note
      } else {
        "协方差不可用"
      }
      return Err(
        ctx_diag(ctx, "params", span, "拟合结果没有可用标准误：\{why}", ""),
      )
    }
    let vals : Array[Value] = []
    for p in info.params {
      match p.se {
        Some(s) => vals.push(VReal(s))
        None => vals.push(VReal(0.0))
      }
    }
    return Ok(
      Some(VArray(r2_arraydata_make(vals, [info.params.length()], ctx.cell))),
    )
  }
  if ascii_eq_ci(prop, "pred") || ascii_eq_ci(prop, "predictions") {
    return Ok(
      Some(fit_values_array(ctx, info.predicted, info.y_atoms, ctx.cell)),
    )
  }
  if ascii_eq_ci(prop, "resid") || ascii_eq_ci(prop, "residuals") {
    return Ok(
      Some(fit_values_array(ctx, info.residuals, info.y_atoms, ctx.cell)),
    )
  }
  if ascii_eq_ci(prop, "x") {
    return Ok(Some(fit_values_array(ctx, info.x_values, info.x_atoms, ctx.cell)))
  }
  if ascii_eq_ci(prop, "y") {
    return Ok(Some(fit_values_array(ctx, info.y_values, info.y_atoms, ctx.cell)))
  }
  Ok(None)
}

///|
fn fit_x_to_canonical(
  ctx : Ctx,
  info : FitNlInfo,
  v : Value,
  span : Span,
) -> Result[Double, Diagnostic] {
  match v {
    VInt(i) => Ok(i.to_double())
    VReal(d) =>
      if d_finite(d) {
        Ok(d)
      } else {
        Err(ctx_diag(ctx, "domain", span, "预测横坐标不是有限数值", ""))
      }
    VMeasure(m) => {
      let want = match unit_dim_key(info.x_atoms) {
        Ok(k) => k
        Err(_) => ""
      }
      let got = match unit_dim_key(m.unit) {
        Ok(k) => k
        Err(_) => ""
      }
      if want != got {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "预测横坐标量纲 \{fit_dim_text_of_atoms(m.unit)} 与拟合横轴 \{fit_dim_text_of_atoms(info.x_atoms)} 不一致",
            "请使用与数据相同的量纲;例如 t 为 s 时预测写 5 s",
          ),
        )
      }
      Ok(m.center_canonical)
    }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "fitpred 的横坐标必须是数值或测量量，得到 \{describe_value_kind(v)}",
          "",
        ),
      )
  }
}

///|
fn fit_eval_one_pred(
  ctx : Ctx,
  scope : Map[String, Value],
  info : FitNlInfo,
  group : Int32,
  xcanon : Double,
  span : Span,
) -> Result[Value, Diagnostic] {
  let def = match ctx.formulas.get(info.model_name) {
    Some(d) => d
    None =>
      return Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "拟合所用模型公式 \{info.model_name} 已不存在，无法预测",
          "",
        ),
      )
  }
  let body = match def.body {
    SExpr(e) => e
    _ =>
      return Err(
        ctx_diag(ctx, "params", span, "模型公式不是纯表达式，无法预测", ""),
      )
  }
  let locals : Map[String, R2Jet] = Map([])
  locals[info.x_param] = fit_const_jet(0, xcanon)
  for p in info.params {
    if p.shared || p.group == group {
      locals[p.base] = fit_const_jet(0, p.value)
    }
  }
  let st : R2NumState = {
    ctx,
    scope,
    vars: Map([]),
    n: 0,
    z: [],
    scales: [],
    stack: [],
  }
  let yv = match r2c_jet_expr(st, body, locals) {
    Err(d) => return Err(d)
    Ok(j) =>
      if !d_finite(j.v) {
        return Err(
          ctx_diag(ctx, "domain", span, "预测结果不是有限实数", ""),
        )
      } else {
        j.v
      }
  }
  if info.y_atoms.length() == 0 {
    Ok(VReal(yv))
  } else {
    match measure_make_plain(yv, info.y_atoms, ctx.cell + ":fitpred") {
      Ok(m) => Ok(VMeasure(m))
      Err(e) =>
        Err(ctx_diag(ctx, "dimension", span, "预测结果换算失败：\{e}", ""))
    }
  }
}

///|
fn fit_eval_fitpred(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() != 2 && args.length() != 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "fitpred 需要 2 或 3 个参数: fitpred[fit, x] 或 fitpred[fit, 组号, x]，收到 \{args.length()} 个",
        "示例: r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]; fitpred[r, 5 s]",
      ),
    )
  }
  let fv = match eval_expr(ctx, args[0], scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let chart = match fv {
    VRef(h) =>
      match r2_resolve_ref_value(ctx, h, span_of(args[0])) {
        Err(d) => return Err(d)
        Ok((v, _tc, _tk, _li)) => v
      }
    VChart(ch) => VChart(ch)
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "fitpred 的第一个参数必须是 fitnl 拟合图或 ref[\"标签\"]，得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  let ch = match chart {
    VChart(c) => c
    _ =>
      return Err(
        ctx_diag(ctx, "params", span_of(args[0]), "fitpred 目标不是拟合图", ""),
      )
  }
  let info = match ch.fitnl {
    Some(i) => i
    None =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[0]),
          "目标图不是 fitnl 非线性拟合结果",
          "先用 fitnl[...] 生成拟合图并赋给变量或标签",
        ),
      )
  }
  let mut group : Int32 = 0
  let x_arg = if args.length() == 3 {
    let gv = match eval_expr(ctx, args[1], scope) {
      Err(d) => return Err(d)
      Ok(v) => v
    }
    let gi = match gv {
      VInt(i) => i.to_int()
      VReal(d) =>
        if d == d.floor() {
          d.to_int()
        } else {
          -1
        }
      _ => -1
    }
    if gi < 1 || gi > info.group_count {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[1]),
          "fitpred 组号必须在 1..\{info.group_count} 内",
          "",
        ),
      )
    }
    group = gi - 1
    args[2]
  } else {
    args[1]
  }
  let xv = match eval_expr(ctx, x_arg, scope) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  match xv {
    VArray(a) =>
      if a.shape.length() != 1 {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(x_arg),
            "fitpred 的数组横坐标必须是一维数组",
            "",
          ),
        )
      } else {
        let out : Array[Value] = []
        for i, item in a.data {
          if item is VMissing {
            return Err(
              ctx_diag(
                ctx,
                "params",
                span_of(x_arg),
                "fitpred 横坐标第 \{i + 1} 项缺测",
                "",
              ),
            )
          }
          let xc = match fit_x_to_canonical(ctx, info, item, span_of(x_arg)) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
          let pv = match fit_eval_one_pred(
            ctx, scope, info, group, xc, span_of(x_arg),
          ) {
            Err(d) => return Err(d)
            Ok(v) => v
          }
          out.push(pv)
        }
        Ok(
          VArray({
            data: out,
            shape: [out.length()],
            row_keys: a.row_keys,
            source: ctx.cell,
            cleared: false,
            proto: None,
          }),
        )
      }
    _ => {
      let xc = match fit_x_to_canonical(ctx, info, xv, span_of(x_arg)) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      fit_eval_one_pred(ctx, scope, info, group, xc, span_of(x_arg))
    }
  }
}
