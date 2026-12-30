// R3.1–R3.2 数据处理内核(三):插值、非均匀采样微分、梯形积分与量纲。

///|
priv struct R31NumElem {
  missing : Bool
  val : Double
  atoms : Array[UnitAtom]
  dim_key : String
  has_measure : Bool
  raw : Value
}

///|
priv struct R31NumArray {
  elems : Array[R31NumElem]
  atoms : Array[UnitAtom]
  dim_key : String
  row_keys : Array[String]
}

///|
fn r31_extract_values(ctx : Ctx, v : Value, span : Span, what : String) -> Result[(Array[Value], Array[String]), Diagnostic] {
  match v {
    VArray(a) =>
      if a.shape.length() > 1 && !(a.shape.length() == 2 && a.shape[1] == 1) {
        Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{what} 需要一维数组,得到多维形状",
            "示例:{0, 1, 2} 或 col[ds, \"t\"]",
          ),
        )
      } else {
        Ok((a.data, a.row_keys))
      }
    VSeq(items) => Ok((items, []))
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what} 需要一维数组,得到 \{describe_value_kind(v)}",
          "示例:{0, 1, 2} 或 col[ds, \"t\"]",
        ),
      )
  }
}

///|
/// 规范化原子序列是否相同(用于决定是否需要换算到公共显示单位)。
fn r31_atoms_same(a : Array[UnitAtom], b : Array[UnitAtom]) -> Bool {
  if a.length() != b.length() {
    return false
  }
  for i in 0..<a.length() {
    if a[i].name != b[i].name || a[i].power != b[i].power {
      return false
    }
  }
  true
}

///|
fn r31_extract_numeric(ctx : Ctx, v : Value, span : Span, what : String) -> Result[R31NumArray, Diagnostic] {
  let (raws, keys) = match r31_extract_values(ctx, v, span, what) {
    Ok(x) => x
    Err(d) => return Err(d)
  }
  let elems : Array[R31NumElem] = []
  let mut atoms : Array[UnitAtom] = []
  let mut dim_key : String? = None
  let mut got_atoms = false
  for raw in raws {
    match raw {
      VMissing => elems.push({
        missing: true,
        val: 0.0,
        atoms: [],
        dim_key: "",
        has_measure: false,
        raw: VMissing,
      })
      VInt(i) => {
        match dim_key {
          None => dim_key = Some("")
          Some(k0) =>
            if k0 != "" {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "\{what} 混合了无量纲与带单位数值",
                  "同一数组元素量纲必须一致",
                ),
              )
            }
        }
        elems.push({
          missing: false,
          val: i.to_double(),
          atoms: [],
          dim_key: "",
          has_measure: false,
          raw: VInt(i),
        })
      }
      VReal(d) => {
        match dim_key {
          None => dim_key = Some("")
          Some(k0) =>
            if k0 != "" {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "\{what} 混合了无量纲与带单位数值",
                  "同一数组元素量纲必须一致",
                ),
              )
            }
        }
        elems.push({
          missing: false,
          val: d,
          atoms: [],
          dim_key: "",
          has_measure: false,
          raw: VReal(d),
        })
      }
      VMeasure(m) => {
        let dk = match unit_dim_key(m.unit) {
          Ok(k) => k
          Err(e) =>
            return Err(ctx_diag(ctx, "dimension", span, "\{what}:\{e}", ""))
        }
        match dim_key {
          None => dim_key = Some(dk)
          Some(k0) =>
            if k0 != dk {
              return Err(
                ctx_diag(
                  ctx,
                  "dimension",
                  span,
                  "\{what} 量纲不一致:\{r2_dim_label(dk)} 与 \{r2_dim_label(k0)}",
                  "同一数组元素量纲必须一致",
                ),
              )
            }
        }
        let ma = b_normalize_atoms(m.unit)
        let stored_m : Measure = if !got_atoms {
          atoms = ma
          got_atoms = true
          m
        } else if r31_atoms_same(ma, atoms) {
          m
        } else {
          match r40_measure_convert(ctx, m, atoms, span) {
            Err(s) =>
              return Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
            Ok(m2) => m2
          }
        }
        elems.push({
          missing: false,
          val: stored_m.center_canonical,
          atoms: stored_m.unit.copy(),
          dim_key: dk,
          has_measure: true,
          raw: VMeasure(stored_m),
        })
      }
      other =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{what} 元素必须是数值/测量量或缺测 _,得到 \{describe_value_kind(other)}",
            "",
          ),
        )
    }
  }
  let dk_final = match dim_key {
    Some(k) => k
    None => ""
  }
  Ok({ elems, atoms, dim_key: dk_final, row_keys: keys })
}

///|
priv struct R31Pair {
  x : Double
  y : Double
  idx : Int32
  xv : Value
  yv : Value
}

///|
fn r31_collect_pairs(xs : R31NumArray, ys : R31NumArray) -> Array[R31Pair] {
  let pairs : Array[R31Pair] = []
  let nx = xs.elems.length()
  let ny = ys.elems.length()
  let n = if nx < ny { nx } else { ny }
  for i in 0..<n {
    let xe = xs.elems[i]
    let ye = ys.elems[i]
    if !xe.missing && !ye.missing {
      pairs.push({ x: xe.val, y: ye.val, idx: i, xv: xe.raw, yv: ye.raw })
    }
  }
  pairs
}

///|
fn r31_sort_pairs(pairs : Array[R31Pair]) -> Array[R31Pair] {
  let out : Array[R31Pair] = []
  for p in pairs {
    out.push(p)
  }
  out.sort_by(fn(a, b) -> Int32 {
    if a.x < b.x {
      -1
    } else if a.x > b.x {
      1
    } else {
      a.idx.compare(b.idx)
    }
  })
  out
}

///|
fn r31_query_scalar(ctx : Ctx, v : Value, span : Span, what : String, want_dim : String) -> Result[(Bool, Double, Array[String], Array[Value]), Diagnostic] {
  match v {
    VInt(i) =>
      if want_dim != "" {
        Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 无量纲,横轴量纲为 \{r2_dim_label(want_dim)}",
            "查询点须带与横轴兼容的单位",
          ),
        )
      } else {
        Ok((false, i.to_double(), [], []))
      }
    VReal(d) =>
      if want_dim != "" {
        Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 无量纲,横轴量纲为 \{r2_dim_label(want_dim)}",
            "查询点须带与横轴兼容的单位",
          ),
        )
      } else {
        Ok((false, d, [], []))
      }
    VMeasure(m) => {
      let dk = match unit_dim_key(m.unit) {
        Ok(k) => k
        Err(e) => return Err(ctx_diag(ctx, "dimension", span, "\{what}:\{e}", ""))
      }
      if dk != want_dim {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 量纲与横轴不一致:\{r2_dim_label(dk)} 与 \{r2_dim_label(want_dim)}",
            "查询点单位须可换算到横轴量纲",
          ),
        )
      }
      Ok((false, m.center_canonical, [], []))
    }
    VMissing => Ok((false, 0.0, [], []))
    VArray(a) => {
      let vals : Array[Value] = []
      for item in a.data {
        vals.push(item)
      }
      Ok((true, 0.0, a.row_keys, vals))
    }
    VSeq(items) => {
      let vals : Array[Value] = []
      for item in items {
        vals.push(item)
      }
      Ok((true, 0.0, [], vals))
    }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what} 必须是数值/测量量或一维数组,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn r31_query_elem(ctx : Ctx, v : Value, span : Span, what : String, want_dim : String) -> Result[(Bool, Double), Diagnostic] {
  match v {
    VMissing => Ok((true, 0.0))
    VInt(i) =>
      if want_dim != "" {
        Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 无量纲,横轴量纲为 \{r2_dim_label(want_dim)}",
            "查询点须带与横轴兼容的单位",
          ),
        )
      } else {
        Ok((false, i.to_double()))
      }
    VReal(d) =>
      if want_dim != "" {
        Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 无量纲,横轴量纲为 \{r2_dim_label(want_dim)}",
            "查询点须带与横轴兼容的单位",
          ),
        )
      } else {
        Ok((false, d))
      }
    VMeasure(m) => {
      let dk = match unit_dim_key(m.unit) {
        Ok(k) => k
        Err(e) => return Err(ctx_diag(ctx, "dimension", span, "\{what}:\{e}", ""))
      }
      if dk != want_dim {
        return Err(
          ctx_diag(
            ctx,
            "dimension",
            span,
            "\{what} 量纲与横轴不一致:\{r2_dim_label(dk)} 与 \{r2_dim_label(want_dim)}",
            "",
          ),
        )
      }
      Ok((false, m.center_canonical))
    }
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what} 元素必须是数值/测量量或缺测,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
}

///|
fn r31_interp_at(ux : Array[Double], uy : Array[Double], q : Double) -> Double? {
  let n = ux.length()
  if n == 0 {
    return None
  }
  if q < ux[0] || q > ux[n - 1] {
    return None
  }
  let mut lo = 0
  let mut hi = n - 1
  while lo < hi {
    let mid = (lo + hi + 1) / 2
    if ux[mid] <= q {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  if ux[lo] == q || lo == n - 1 {
    return Some(uy[lo])
  }
  let denom = ux[lo + 1] - ux[lo]
  if denom == 0.0 {
    return Some(uy[lo])
  }
  let t = (q - ux[lo]) / denom
  Some(uy[lo] + (uy[lo + 1] - uy[lo]) * t)
}

///|
fn r31_eval_interp_legacy(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "interp 需要 3 个参数:interp[x, y, xq],收到 \{argv.length()} 个",
        "示例:interp[{0,2,4}, {0,4,16}, 3](线性插值,不外推)",
      ),
    )
  }
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let qv = match eval_expr(ctx, argv[2], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let xs = match r31_extract_numeric(ctx, xv, span_of(argv[0]), "interp 的 x") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  let ys = match r31_extract_numeric(ctx, yv, span_of(argv[1]), "interp 的 y") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  if xs.elems.length() != ys.elems.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "interp 的 x/y 长度不一致:\{xs.elems.length()} 与 \{ys.elems.length()}",
        "",
      ),
    )
  }
  let pairs = r31_sort_pairs(r31_collect_pairs(xs, ys))
  if pairs.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "interp 没有有效的 (x,y) 数据对",
        "请检查数据是否全部缺测",
      ),
    )
  }
  let ux : Array[Double] = []
  let uy : Array[Double] = []
  let mut i = 0
  while i < pairs.length() {
    let x0 = pairs[i].x
    let mut sum = pairs[i].y
    let mut cnt = 1
    i += 1
    while i < pairs.length() && pairs[i].x == x0 {
      sum = sum + pairs[i].y
      cnt += 1
      i += 1
    }
    ux.push(x0)
    uy.push(sum / cnt.to_double())
  }
  let (is_arr, scalar_val, keys, raw_vals) = match r31_query_scalar(
    ctx,
    qv,
    span_of(argv[2]),
    "interp 的查询点",
    xs.dim_key,
  ) {
    Ok(x) => x
    Err(d) => return Err(d)
  }
  if !is_arr {
    match r31_interp_at(ux, uy, scalar_val) {
      Some(y) => Ok(r31_value_from_canonical(y, ys.atoms, ctx.cell))
      None => Ok(VMissing)
    }
  } else {
    let out : Array[Value] = []
    for raw in raw_vals {
      let (miss, q) = match r31_query_elem(
        ctx,
        raw,
        span_of(argv[2]),
        "interp 的查询点",
        xs.dim_key,
      ) {
        Ok(x) => x
        Err(d) => return Err(d)
      }
      if miss {
        out.push(VMissing)
      } else {
        match r31_interp_at(ux, uy, q) {
          Some(y) => out.push(r31_value_from_canonical(y, ys.atoms, ctx.cell))
          None => out.push(VMissing)
        }
      }
    }
    Ok(r31_make_table_value_array(out, keys, ctx.cell))
  }
}

///|
fn r31_eval_diff_legacy(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "diff 需要 2 个参数:diff[x, y],收到 \{argv.length()} 个",
        "示例:dy = diff[x, y](非均匀采样二阶导数近似,输出与原数组同长同序)",
      ),
    )
  }
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let xs = match r31_extract_numeric(ctx, xv, span_of(argv[0]), "diff 的 x") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  let ys = match r31_extract_numeric(ctx, yv, span_of(argv[1]), "diff 的 y") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  if xs.elems.length() != ys.elems.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "diff 的 x/y 长度不一致:\{xs.elems.length()} 与 \{ys.elems.length()}",
        "",
      ),
    )
  }
  let n = xs.elems.length()
  let pairs = r31_sort_pairs(r31_collect_pairs(xs, ys))
  if pairs.length() == 0 {
    return Err(
      ctx_diag(ctx, "domain", span, "diff 没有有效的 (x,y) 数据对", ""),
    )
  }
  let ux : Array[Double] = []
  let uy : Array[Double] = []
  let orig_to_group : Array[Int32] = Array::make(n, -1)
  let mut i = 0
  while i < pairs.length() {
    let x0 = pairs[i].x
    let g = ux.length()
    let mut sum = pairs[i].y
    let mut cnt = 1
    orig_to_group[pairs[i].idx] = g
    i += 1
    while i < pairs.length() && pairs[i].x == x0 {
      sum = sum + pairs[i].y
      cnt += 1
      orig_to_group[pairs[i].idx] = g
      i += 1
    }
    ux.push(x0)
    uy.push(sum / cnt.to_double())
  }
  let m = ux.length()
  if m < 2 {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "diff 至少需要 2 个不同的 x 点(合并重复 x 后只有 \{m} 个)",
        "",
      ),
    )
  }
  let deriv : Array[Double] = Array::make(m, 0.0)
  if m == 2 {
    let d = (uy[1] - uy[0]) / (ux[1] - ux[0])
    deriv[0] = d
    deriv[1] = d
  } else {
    for k in 0..<m {
      if k == 0 {
        let h1 = ux[1] - ux[0]
        let h2 = ux[2] - ux[1]
        let c0 = -(2.0 * h1 + h2) / (h1 * (h1 + h2))
        let c1 = (h1 + h2) / (h1 * h2)
        let c2 = -h1 / (h2 * (h1 + h2))
        deriv[0] = c0 * uy[0] + c1 * uy[1] + c2 * uy[2]
      } else if k == m - 1 {
        let a = ux[m - 3]
        let b = ux[m - 2]
        let c = ux[m - 1]
        let h0 = b - a
        let h1 = c - b
        let ca = h1 / (h0 * (h0 + h1))
        let cb = -(h0 + h1) / (h0 * h1)
        let cc = (h0 + 2.0 * h1) / (h1 * (h0 + h1))
        deriv[k] = ca * uy[m - 3] + cb * uy[m - 2] + cc * uy[m - 1]
      } else {
        let h1 = ux[k] - ux[k - 1]
        let h2 = ux[k + 1] - ux[k]
        let c0 = -h2 / (h1 * (h1 + h2))
        let c1 = (h2 - h1) / (h1 * h2)
        let c2 = h1 / (h2 * (h1 + h2))
        deriv[k] = c0 * uy[k - 1] + c1 * uy[k] + c2 * uy[k + 1]
      }
    }
  }
  let out_atoms = b_fold_if_dimensionless(
    b_combine_atoms(ys.atoms, xs.atoms, -1),
  )
  let out : Array[Value] = []
  for k in 0..<n {
    let g = orig_to_group[k]
    if g >= 0 {
      out.push(r31_value_from_canonical(deriv[g], out_atoms, ctx.cell))
    } else {
      out.push(VMissing)
    }
  }
  Ok(r31_make_table_value_array(out, xs.row_keys, ctx.cell))
}

///|
fn r31_eval_trapz_legacy(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "trapz 需要 2 个参数:trapz[x, y],收到 \{argv.length()} 个",
        "示例:area = trapz[x, y](非均匀梯形积分;缺测行剔除后按 x 排序)",
      ),
    )
  }
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let xs = match r31_extract_numeric(ctx, xv, span_of(argv[0]), "trapz 的 x") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  let ys = match r31_extract_numeric(ctx, yv, span_of(argv[1]), "trapz 的 y") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  if xs.elems.length() != ys.elems.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "trapz 的 x/y 长度不一致:\{xs.elems.length()} 与 \{ys.elems.length()}",
        "",
      ),
    )
  }
  let pairs = r31_sort_pairs(r31_collect_pairs(xs, ys))
  if pairs.length() < 2 {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "trapz 至少需要 2 个有效数据点(得到 \{pairs.length()} 个)",
        "缺测/掩码剔除后剩余有效点不足",
      ),
    )
  }
  let mut sum = 0.0
  for i in 1..<pairs.length() {
    let dx = pairs[i].x - pairs[i - 1].x
    sum = sum + dx * (pairs[i - 1].y + pairs[i].y) * 0.5
  }
  let atoms = b_fold_if_dimensionless(
    b_combine_atoms(ys.atoms, xs.atoms, 1),
  )
  Ok(r31_value_from_canonical(sum, atoms, ctx.cell))
}
