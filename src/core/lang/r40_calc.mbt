// R4.0 数据处理(interp/diff/trapz)的完整测量量版本。
//
// 这些实现复用 binop_vals / r40_measure_binary / m_* 原语,让 y 与 x 的单位、
// 不确定度与来源身份沿实际计算公式传播;相同来源重复出现时在贡献表代数合并,
// 最后才求合成方差。排序/区间选择/重复 x 合并仅按中心值分支(已知局限)。

///|
fn r40_vbin(
  ctx : Ctx,
  op : String,
  a : Value,
  b : Value,
  span : Span,
) -> Result[Value, Diagnostic] {
  binop_vals(ctx, op, a, b, span)
}

///|
fn r40_vadd(ctx : Ctx, a : Value, b : Value, span : Span) -> Result[Value, Diagnostic] {
  r40_vbin(ctx, "+", a, b, span)
}

///|
fn r40_vsub(ctx : Ctx, a : Value, b : Value, span : Span) -> Result[Value, Diagnostic] {
  r40_vbin(ctx, "-", a, b, span)
}

///|
fn r40_vmul(ctx : Ctx, a : Value, b : Value, span : Span) -> Result[Value, Diagnostic] {
  r40_vbin(ctx, "*", a, b, span)
}

///|
fn r40_vdiv(ctx : Ctx, a : Value, b : Value, span : Span) -> Result[Value, Diagnostic] {
  r40_vbin(ctx, "/", a, b, span)
}

///|
fn r40_vscale(ctx : Ctx, a : Value, k : Double, span : Span) -> Result[Value, Diagnostic] {
  r40_vbin(ctx, "*", a, VReal(k), span)
}

///|
/// 查询实参(interp 第三个参数):标量保留原 Value(含不确定度),数组逐项保留。
fn r40_query_scalar_value(
  ctx : Ctx,
  v : Value,
  span : Span,
  what : String,
  want_dim : String,
) -> Result[(Bool, Value, Array[String], Array[Value]), Diagnostic] {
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
        Ok((false, VInt(i), [], []))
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
        Ok((false, VReal(d), [], []))
      }
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Err(e) => Err(ctx_diag(ctx, "dimension", span, "\{what}:\{e}", ""))
        Ok(dk) =>
          if dk != want_dim {
            Err(
              ctx_diag(
                ctx,
                "dimension",
                span,
                "\{what} 量纲与横轴不一致:\{r2_dim_label(dk)} 与 \{r2_dim_label(want_dim)}",
                "查询点单位须可换算到横轴量纲",
              ),
            )
          } else {
            Ok((false, VMeasure(m), [], []))
          }
      }
    VMissing => Ok((false, VMissing, [], []))
    VArray(a) => {
      let vals : Array[Value] = []
      for item in a.data {
        vals.push(item)
      }
      Ok((true, VMissing, a.row_keys, vals))
    }
    VSeq(items) => {
      let vals : Array[Value] = []
      for item in items {
        vals.push(item)
      }
      Ok((true, VMissing, [], vals))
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
/// 查询数组逐项校验:缺测返回 missing;数值/测量量保留原 Value。
fn r40_query_elem_value(
  ctx : Ctx,
  v : Value,
  span : Span,
  what : String,
  want_dim : String,
) -> Result[(Bool, Value), Diagnostic] {
  match v {
    VMissing => Ok((true, VMissing))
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
        Ok((false, VInt(i)))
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
        Ok((false, VReal(d)))
      }
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Err(e) => Err(ctx_diag(ctx, "dimension", span, "\{what}:\{e}", ""))
        Ok(dk) =>
          if dk != want_dim {
            Err(
              ctx_diag(
                ctx,
                "dimension",
                span,
                "\{what} 量纲与横轴不一致:\{r2_dim_label(dk)} 与 \{r2_dim_label(want_dim)}",
                "",
              ),
            )
          } else {
            Ok((false, VMeasure(m)))
          }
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
/// 按中心 x 合并重复点:保留该组第一个 x 的完整 Value 作横坐标,
/// y 按完整测量量相加后除以点数(保留来源、单位与协方差)。
/// 返回 (x中心, x值, y中心, y值, 原下标->组号)。
fn r40_group_pairs(
  ctx : Ctx,
  pairs : Array[R31Pair],
  n_total : Int32,
  span : Span,
) -> Result[(Array[Double], Array[Value], Array[Double], Array[Value], Array[Int32]), Diagnostic] {
  let gx_c : Array[Double] = []
  let gx_v : Array[Value] = []
  let gy_c : Array[Double] = []
  let gy_v : Array[Value] = []
  let orig_to_group : Array[Int32] = Array::make(n_total, -1)
  let mut i = 0
  while i < pairs.length() {
    let x0 = pairs[i].x
    let g = gx_c.length()
    let xv = pairs[i].xv
    let mut sumy = pairs[i].yv
    let mut cnt = 1
    orig_to_group[pairs[i].idx] = g
    i += 1
    while i < pairs.length() && pairs[i].x == x0 {
      sumy = match r40_vadd(ctx, sumy, pairs[i].yv, span) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      orig_to_group[pairs[i].idx] = g
      cnt += 1
      i += 1
    }
    if cnt > 1 {
      sumy = match r40_vdiv(ctx, sumy, VReal(cnt.to_double()), span) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
    }
    gx_c.push(x0)
    gx_v.push(xv)
    gy_c.push(value_center_of(sumy))
    gy_v.push(sumy)
  }
  Ok((gx_c, gx_v, gy_c, gy_v, orig_to_group))
}

///|
/// 线性插值(保留测量量与来源):y0 + (y1-y0)*(q-x0)/(x1-x0)。
/// 区间选择仅看中心值;q 在样本点上时仍按公式传播 q/x 的不确定度。
fn r40_interp_at_value(
  ctx : Ctx,
  gx_c : Array[Double],
  gx_v : Array[Value],
  gy_v : Array[Value],
  qv : Value,
  span : Span,
) -> Result[Value?, Diagnostic] {
  let n = gx_c.length()
  if n == 0 {
    return Ok(None)
  }
  let q = value_center_of(qv)
  if q < gx_c[0] || q > gx_c[n - 1] {
    return Ok(None)
  }
  if n == 1 {
    return Ok(Some(gy_v[0]))
  }
  let mut lo = 0
  let mut hi = n - 1
  while lo < hi {
    let mid = (lo + hi + 1) / 2
    if gx_c[mid] <= q {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  let idx = if lo == n - 1 {
    n - 2
  } else {
    lo
  }
  if gx_c[idx] == gx_c[idx + 1] {
    return Ok(Some(gy_v[idx]))
  }
  let num = match r40_vsub(ctx, qv, gx_v[idx], span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let den = match r40_vsub(ctx, gx_v[idx + 1], gx_v[idx], span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let t = match r40_vdiv(ctx, num, den, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let dy = match r40_vsub(ctx, gy_v[idx + 1], gy_v[idx], span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  let prod = match r40_vmul(ctx, dy, t, span) {
    Err(d) => return Err(d)
    Ok(v) => v
  }
  match r40_vadd(ctx, gy_v[idx], prod, span) {
    Err(d) => Err(d)
    Ok(v) => Ok(Some(v))
  }
}

///|
fn r31_eval_interp(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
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
  let (gx_c, gx_v, _gy_c, gy_v, _map) = match r40_group_pairs(ctx, pairs, xs.elems.length(), span) {
    Err(d) => return Err(d)
    Ok(x) => x
  }
  let (is_arr, scalar_val, keys, raw_vals) = match r40_query_scalar_value(ctx, qv, span_of(argv[2]), "interp 的查询点", xs.dim_key) {
    Err(d) => return Err(d)
    Ok(x) => x
  }
  if !is_arr {
    if scalar_val is VMissing {
      return Ok(VMissing)
    }
    match r40_interp_at_value(ctx, gx_c, gx_v, gy_v, scalar_val, span_of(argv[2])) {
      Err(d) => Err(d)
      Ok(Some(y)) => Ok(y)
      Ok(None) => Ok(VMissing)
    }
  } else {
    let out : Array[Value] = []
    for raw in raw_vals {
      let (miss, qraw) = match r40_query_elem_value(ctx, raw, span_of(argv[2]), "interp 的查询点", xs.dim_key) {
        Err(d) => return Err(d)
        Ok(x) => x
      }
      if miss {
        out.push(VMissing)
      } else {
        match r40_interp_at_value(ctx, gx_c, gx_v, gy_v, qraw, span_of(argv[2])) {
          Err(d) => return Err(d)
          Ok(Some(y)) => out.push(y)
          Ok(None) => out.push(VMissing)
        }
      }
    }
    Ok(r31_make_table_value_array(out, keys, ctx.cell))
  }
}

///|
fn r31_eval_diff(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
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
  let (gx_c, gx_v, _gy_c, gy_v, orig_to_group) = match r40_group_pairs(ctx, pairs, n, span) {
    Err(d) => return Err(d)
    Ok(x) => x
  }
  let m = gx_v.length()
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
  let _ = gx_c
  let derivs : Array[Value] = []
  if m == 2 {
    let d = match r40_vdiv(
      ctx,
      match r40_vsub(ctx, gy_v[1], gy_v[0], span) {
        Err(e) => return Err(e)
        Ok(v) => v
      },
      match r40_vsub(ctx, gx_v[1], gx_v[0], span) {
        Err(e) => return Err(e)
        Ok(v) => v
      },
      span,
    ) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    derivs.push(d)
    derivs.push(d)
  } else {
    for k in 0..<m {
      let deriv : Value = if k == 0 {
        let h2 = match r40_vsub(ctx, gx_v[2], gx_v[1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let h1 = match r40_vsub(ctx, gx_v[1], gx_v[0], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s = match r40_vadd(ctx, h1, h2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let two_h1 = match r40_vscale(ctx, h1, 2.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let nrm = match r40_vadd(ctx, two_h1, h2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let nneg = match r40_vscale(ctx, nrm, -1.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let den0 = match r40_vmul(ctx, h1, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c0 = match r40_vdiv(ctx, nneg, den0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let num1 = match r40_vmul(ctx, h1, h2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c1 = match r40_vdiv(ctx, s, num1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let neg_h1 = match r40_vscale(ctx, h1, -1.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let den2 = match r40_vmul(ctx, h2, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c2 = match r40_vdiv(ctx, neg_h1, den2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t0 = match r40_vmul(ctx, c0, gy_v[0], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t1 = match r40_vmul(ctx, c1, gy_v[1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t2 = match r40_vmul(ctx, c2, gy_v[2], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s01 = match r40_vadd(ctx, t0, t1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        match r40_vadd(ctx, s01, t2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
      } else if k == m - 1 {
        let h0 = match r40_vsub(ctx, gx_v[m - 2], gx_v[m - 3], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let h1 = match r40_vsub(ctx, gx_v[m - 1], gx_v[m - 2], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s = match r40_vadd(ctx, h0, h1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d0 = match r40_vmul(ctx, h0, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let ca = match r40_vdiv(ctx, h1, d0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let neg_s = match r40_vscale(ctx, s, -1.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d1 = match r40_vmul(ctx, h0, h1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let cb = match r40_vdiv(ctx, neg_s, d1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let two_h1 = match r40_vscale(ctx, h1, 2.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let numc = match r40_vadd(ctx, h0, two_h1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d2 = match r40_vmul(ctx, h1, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let cc = match r40_vdiv(ctx, numc, d2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t0 = match r40_vmul(ctx, ca, gy_v[m - 3], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t1 = match r40_vmul(ctx, cb, gy_v[m - 2], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t2 = match r40_vmul(ctx, cc, gy_v[m - 1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s01 = match r40_vadd(ctx, t0, t1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        match r40_vadd(ctx, s01, t2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
      } else {
        let h1 = match r40_vsub(ctx, gx_v[k], gx_v[k - 1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let h2 = match r40_vsub(ctx, gx_v[k + 1], gx_v[k], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s = match r40_vadd(ctx, h1, h2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let neg_h2 = match r40_vscale(ctx, h2, -1.0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d0 = match r40_vmul(ctx, h1, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c0 = match r40_vdiv(ctx, neg_h2, d0, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let num1 = match r40_vsub(ctx, h2, h1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d1 = match r40_vmul(ctx, h1, h2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c1 = match r40_vdiv(ctx, num1, d1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let d2 = match r40_vmul(ctx, h2, s, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let c2 = match r40_vdiv(ctx, h1, d2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t0 = match r40_vmul(ctx, c0, gy_v[k - 1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t1 = match r40_vmul(ctx, c1, gy_v[k], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let t2 = match r40_vmul(ctx, c2, gy_v[k + 1], span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        let s01 = match r40_vadd(ctx, t0, t1, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
        match r40_vadd(ctx, s01, t2, span) {
          Err(e) => return Err(e)
          Ok(v) => v
        }
      }
      derivs.push(deriv)
    }
  }
  let out : Array[Value] = []
  for k in 0..<n {
    let g = orig_to_group[k]
    if g >= 0 {
      out.push(derivs[g])
    } else {
      out.push(VMissing)
    }
  }
  Ok(r31_make_table_value_array(out, xs.row_keys, ctx.cell))
}

///|
/// 判断 Value 是否携带测量量(用于 trapz 快速纯数路径与 O(n) 来源累加)。
fn r40_value_is_measure(v : Value) -> Bool {
  v is VMeasure(_)
}

///|
/// 将数值/测量量转成 Measure(纯数折成无量纲精确量)。
fn r40_value_as_measure(
  ctx : Ctx,
  v : Value,
  span : Span,
) -> Result[Measure, Diagnostic] {
  match v {
    VMeasure(m) => Ok(m)
    VInt(i) =>
      match measure_make_plain(i.to_double(), [], "") {
        Ok(m) => Ok(m)
        Err(e) => Err(ctx_diag(ctx, "domain", span, e, ""))
      }
    VReal(d) =>
      match measure_make_plain(d, [], "") {
        Ok(m) => Ok(m)
        Err(e) => Err(ctx_diag(ctx, "domain", span, e, ""))
      }
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "trapz 元素必须是数值/测量量,得到 \{describe_value_kind(v)}",
          "",
        ),
      )
  }
}

///|
/// 梯形积分:I = sum (y_i + y_{i+1}) * (x_{i+1}-x_i) / 2。
/// 纯数输入走快速路径;含测量量输入按完整一阶传播,来源贡献在 O(n) 单表累加后
/// 统一求合成方差(同一 y_i/x_i 在相邻区间重复出现时自然合并协方差)。
fn r31_eval_trapz(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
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
  let mut has_measure = false
  for p in pairs {
    if r40_value_is_measure(p.xv) || r40_value_is_measure(p.yv) {
      has_measure = true
    }
  }
  if !has_measure {
    // 快速路径:纯精确整数/实数,不构造测量对象/来源 Map。
    let mut sum = 0.0
    for i in 1..<pairs.length() {
      let dx = pairs[i].x - pairs[i - 1].x
      sum = sum + dx * (pairs[i - 1].y + pairs[i].y) * 0.5
    }
    return Ok(VReal(sum))
  }
  let mut acc_center = 0.0
  let acc_src : Map[String, Double] = Map([])
  let mut out_atoms : Array[UnitAtom] = []
  let mut acc_state : UncState = @numeric.UncExact
  let mut acc_reason = ""
  let mut have = false
  for i in 1..<pairs.length() {
    let x0 = match r40_value_as_measure(ctx, pairs[i - 1].xv, span) {
      Err(d) => return Err(d)
      Ok(m) => m
    }
    let x1 = match r40_value_as_measure(ctx, pairs[i].xv, span) {
      Err(d) => return Err(d)
      Ok(m) => m
    }
    let y0 = match r40_value_as_measure(ctx, pairs[i - 1].yv, span) {
      Err(d) => return Err(d)
      Ok(m) => m
    }
    let y1 = match r40_value_as_measure(ctx, pairs[i].yv, span) {
      Err(d) => return Err(d)
      Ok(m) => m
    }
    let dx = match r40_measure_binary(ctx, "-", x1, x0, span) {
      Err(s) => return Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
      Ok(m) => m
    }
    let sy = match r40_measure_binary(ctx, "+", y0, y1, span) {
      Err(s) => return Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
      Ok(m) => m
    }
    let prod = match r40_measure_binary(ctx, "*", sy, dx, span) {
      Err(s) => return Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
      Ok(m) => m
    }
    let half : Measure = {
      center_canonical: 0.5,
      sigma_canonical: 0.0,
      unit: [],
      sources: Map([]),
      unc_state: UncExact,
      unc_reason: "",
    }
    let term = match r40_measure_binary(ctx, "*", prod, half, span) {
      Err(s) => return Err(ctx_diag(ctx, r40_measure_err_code(s), span, s, ""))
      Ok(m) => m
    }
    let (s0, r0) = b_combine_unc_state(
      acc_state,
      acc_reason,
      term.unc_state,
      term.unc_reason,
    )
    acc_state = s0
    acc_reason = r0
    if !have {
      out_atoms = term.unit.copy()
      have = true
    }
    acc_center = acc_center + term.center_canonical
    if !acc_center.is_finite() {
      return Err(
        ctx_diag(ctx, "domain", span, "数值溢出:积分结果不是有限实数", ""),
      )
    }
    for (k, c) in term.sources {
      match acc_src.get(k) {
        Some(old) => acc_src[k] = old + c
        None => acc_src[k] = c
      }
    }
  }
  match m_make_canonical(acc_center, out_atoms, acc_src) {
    Err(e) => Err(ctx_diag(ctx, "domain", span, e, ""))
    Ok(m) =>
      match acc_state {
        UncExact | UncTracked => Ok(VMeasure(m))
        s => Ok(VMeasure(measure_with_state(m, s, acc_reason)))
      }
  }
}
