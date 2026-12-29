///|
fn deming_number(v : Value) -> Double? {
  match v {
    VInt(i) => Some(i.to_double())
    VReal(x) => Some(x)
    _ => None
  }
}

///|
// Principal axis in noise-normalized coordinates. Center before scaling,
// then normalize both coordinates together to bound the scatter matrix.
fn deming_line(
  x : Array[Value],
  y : Array[Value],
  sx : Double,
  sy : Double,
) -> Result[(Double, Double), String] {
  if x.length() != y.length() || x.length() < 2 {
    return Err("需要至少两对等长数据")
  }
  if !(sx > 0.0 && sy > 0.0 && d_finite(sx) && d_finite(sy)) {
    return Err("两个标准差必须为有限正数")
  }
  let mut mx = 0.0
  let mut my = 0.0
  let pairs = []
  for i, v in x {
    guard deming_number(v) is Some(a) else {
      return Err("横轴含非纯数或缺测值")
    }
    guard deming_number(y[i]) is Some(b) else {
      return Err("纵轴含非纯数或缺测值")
    }
    pairs.push((a, b))
    mx += (a - mx) / (i + 1).to_double()
    my += (b - my) / (i + 1).to_double()
  }
  let mut scale = 0.0
  for i, pair in pairs {
    let u = (pair.0 - mx) / sx
    let v = (pair.1 - my) / sy
    if !d_finite(u) || !d_finite(v) {
      return Err("请调整数据尺度")
    }
    pairs[i] = (u, v)
    if d_abs(u) > scale {
      scale = d_abs(u)
    }
    if d_abs(v) > scale {
      scale = d_abs(v)
    }
  }
  if scale == 0.0 {
    return Err("全部数据点重合")
  }
  let mut diff = 0.0
  let mut cross = 0.0
  for pair in pairs {
    let u = pair.0 / scale
    let v = pair.1 / scale
    diff += v * v - u * u
    cross += 2.0 * u * v
  }
  if cross == 0.0 && diff >= 0.0 {
    return Err("拟合方向不唯一或拟合线垂直")
  }
  let r = d_sqrt(diff * diff + cross * cross)
  // Rationalize when diff < 0 to avoid cancellation.
  let t = if diff < 0.0 { cross / (r - diff) } else { (diff + r) / cross }
  let k = t * (sy / sx)
  let b = my - k * mx
  if !d_finite(k) || !d_finite(b) || (cross != 0.0 && k == 0.0) {
    return Err("斜率或截距超出数值范围")
  }
  Ok((k, b))
}

///|
fn eval_deming(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let hint = "示例: deming[{0,1,2},{1,3,5},1,1]"
  if args.length() != 4 {
    return Err(ctx_diag(ctx, "params", span, "deming 需要四个参数", hint))
  }
  let vs = []
  for arg in args {
    match eval_expr(ctx, arg, scope) {
      Ok(v) => vs.push(v)
      Err(d) => return Err(d)
    }
  }
  match (vs[0], vs[1], deming_number(vs[2]), deming_number(vs[3])) {
    (VArray(x), VArray(y), Some(sx), Some(sy)) if x.shape.length() == 1 &&
      y.shape.length() == 1 =>
      match deming_line(x.data, y.data, sx, sy) {
        Ok((k, b)) =>
          Ok(VArray(r2_arraydata_make([VReal(k), VReal(b)], [2], ctx.cell)))
        Err(msg) => Err(ctx_diag(ctx, "params", span, msg, hint))
      }
    _ =>
      Err(
        ctx_diag(
          ctx, "params", span, "需要两个一维纯数数组和两个标准差",
          hint,
        ),
      )
  }
}
