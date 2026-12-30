// R3.3 光谱分析内核：背景扣除(AsLS/SNIP/稳健线性)、显著性寻峰与突出度半宽、
// Gaussian/Lorentzian/Voigt 多峰联合拟合(自实现缩放 LM)、面积与模型 FWHM。
// 第三方 moonspectralprep 仅作功能/许可核查参考(未复制其源码)，来源见 SOURCES.md。

///|
priv struct R33Opts {
  map : Map[String, String]
}

///|
fn r33_parse_opts(text : String) -> Result[R33Opts, String] {
  let m : Map[String, String] = Map([])
  if fit_trim(text) == "" {
    return Ok({ map: m })
  }
  for part in fit_split_char(text, 59) {
    // ';'
    let p = fit_trim(part)
    if p == "" {
      continue
    }
    let eq = fit_find_char(p, 61, 0) // '='
    if eq < 0 {
      return Err("选项「\{p}」缺少 '='，应写成 key=value")
    }
    let key = fit_trim(p[:eq].to_owned())
    let val = fit_trim(p[eq + 1:p.length()].to_owned())
    if key == "" {
      return Err("选项「\{p}」缺少键名")
    }
    m[key] = val
  }
  Ok({ map: m })
}

///|
fn r33_opt_get(o : R33Opts, key : String) -> String? {
  for kk, v in o.map {
    if ascii_eq_ci(kk, key) {
      return Some(v)
    }
  }
  None
}

///|
fn r33_opt_str(o : R33Opts, key : String, dflt : String) -> String {
  match r33_opt_get(o, key) {
    Some(v) => v
    None => dflt
  }
}

///|
fn r33_parse_double_opt(o : R33Opts, key : String) -> Result[Double?, String] {
  match r33_opt_get(o, key) {
    None => Ok(None)
    Some(v) =>
      match fit_parse_double_text(v) {
        Some(d) =>
          if d_finite(d) {
            Ok(Some(d))
          } else {
            Err("选项 \{key} 必须是有限数值")
          }
        None => Err("选项 \{key} 不是有效数值:「\{v}」")
      }
  }
}

///|
fn r33_opt_double(o : R33Opts, key : String, dflt : Double) -> Result[Double, String] {
  match r33_parse_double_opt(o, key) {
    Ok(Some(v)) => Ok(v)
    Ok(None) => Ok(dflt)
    Err(e) => Err(e)
  }
}

///|
fn r33_opt_int(o : R33Opts, key : String, dflt : Int32) -> Result[Int32, String] {
  match r33_parse_double_opt(o, key) {
    Ok(Some(v)) =>
      if v == v.to_int().to_double() && v >= -2147483648.0 && v <= 2147483647.0 {
        Ok(v.to_int())
      } else {
        Err("选项 \{key} 必须是整数")
      }
    Ok(None) => Ok(dflt)
    Err(e) => Err(e)
  }
}

///|
fn r33_parse_num_list(text : String) -> Result[Array[Double], String] {
  let out : Array[Double] = []
  let mut cur = ""
  let mut i = 0
  let n = text.length()
  while i <= n {
    let u = if i < n { text[i].to_int() } else { 32 }
    if u == 44 || u == 32 || u == 9 || u == 10 || u == 13 {
      let t = fit_trim(cur)
      if t != "" {
        match fit_parse_double_text(t) {
          Some(d) => out.push(d)
          None => return Err("无法解析数值「\{t}」")
        }
        cur = ""
      }
    } else {
      cur = cur + text[i:i + 1].to_owned()
    }
    i += 1
  }
  Ok(out)
}

// ======================= 数据准备 =======================

///|
priv struct R33Data {
  ux : Array[Double]
  uy : Array[Double]
  keys : Array[String]
  skipped_points : Int32
  skipped : Array[String]
  x_atoms : Array[UnitAtom]
  y_atoms : Array[UnitAtom]
  x_unit : String
  y_unit : String
  x_factor : Double
  y_factor : Double
}

///|
fn r33_unit_factor_or1(atoms : Array[UnitAtom]) -> Double {
  match unit_factor(atoms) {
    Ok(f) => if f > 0.0 && d_finite(f) { f } else { 1.0 }
    Err(_) => 1.0
  }
}

///|
fn r33_extract_data(
  ctx : Ctx,
  xv : Value,
  yv : Value,
  span : Span,
) -> Result[R33Data, Diagnostic] {
  let xs = match r31_extract_numeric(ctx, xv, span, "光谱横轴 x") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  let ys = match r31_extract_numeric(ctx, yv, span, "光谱纵轴 y") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  if xs.elems.length() != ys.elems.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "光谱 x/y 长度不一致:\{xs.elems.length()} 与 \{ys.elems.length()}",
        "x 与 y 必须逐点成对；缺测用 _ 占位",
      ),
    )
  }
  let raw_n = xs.elems.length()
  let pairs : Array[R31Pair] = []
  for i in 0..<raw_n {
    let xe = xs.elems[i]
    let ye = ys.elems[i]
    if !xe.missing && !ye.missing && d_finite(xe.val) && d_finite(ye.val) {
      pairs.push({ x: xe.val, y: ye.val, idx: i, xv: xe.raw, yv: ye.raw })
    }
  }
  if pairs.length() < 3 {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "光谱至少需要 3 个有效数据点(当前 \{pairs.length()} 个)",
        "缺测/无效点成对跳过；谱峰分析至少 3 点",
      ),
    )
  }
  let sorted = r31_sort_pairs(pairs)
  let ux : Array[Double] = []
  let uy : Array[Double] = []
  let keys : Array[String] = []
  let mut i = 0
  while i < sorted.length() {
    let x0 = sorted[i].x
    let mut sum = sorted[i].y
    let mut cnt = 1
    let key_idx = sorted[i].idx
    let key = if key_idx < xs.row_keys.length() {
      xs.row_keys[key_idx]
    } else {
      (key_idx + 1).to_string()
    }
    i += 1
    while i < sorted.length() && sorted[i].x == x0 {
      sum = sum + sorted[i].y
      cnt += 1
      i += 1
    }
    ux.push(x0)
    uy.push(sum / cnt.to_double())
    keys.push(key)
  }
  if ux.length() < 3 {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "光谱有效横坐标不足：合并重复 x 后仅 \{ux.length()} 个不同 x，横坐标退化",
        "谱峰分析至少需要 3 个不同横坐标；常量 x 或重复 x 过多无法寻峰/拟合",
      ),
    )
  }
  let skipped_count = raw_n - pairs.length()
  let skipped : Array[String] = []
  if skipped_count > 0 {
    skipped.push("跳过缺测/无效点 \{skipped_count} 行")
  }
  let x_atoms = xs.atoms
  let y_atoms = ys.atoms
  let x_factor = r33_unit_factor_or1(x_atoms)
  let y_factor = r33_unit_factor_or1(y_atoms)
  Ok({
    ux,
    uy,
    keys,
    skipped_points: skipped_count,
    skipped,
    x_atoms,
    y_atoms,
    x_unit: unit_display(x_atoms),
    y_unit: unit_display(y_atoms),
    x_factor,
    y_factor,
  })
}

// ======================= 五对角 LDLᵀ 求解（AsLS 用） =======================

///|
fn r33_solve_pentadiag(
  a0 : Array[Double],
  a1 : Array[Double],
  a2 : Array[Double],
  rhs : Array[Double],
  n : Int32,
) -> Array[Double]? {
  let d = Array::make(n, 0.0)
  let l1 = Array::make(n, 0.0)
  let l2 = Array::make(n, 0.0)
  for i in 0..<n {
    let mut di = a0[i]
    if i >= 2 {
      let v2 = a2[i] / d[i - 2]
      l2[i] = v2
      di = di - l2[i] * l2[i] * d[i - 2]
    }
    if i >= 1 {
      let cross = if i >= 2 { l2[i] * l1[i - 1] * d[i - 2] } else { 0.0 }
      let v = a1[i] - cross
      l1[i] = v / d[i - 1]
      di = di - l1[i] * l1[i] * d[i - 1]
    }
    if !(d_finite(di)) || di <= 0.0 {
      return None
    }
    d[i] = di
  }
  let u = Array::make(n, 0.0)
  for i in 0..<n {
    let mut v = rhs[i]
    if i >= 1 {
      v = v - l1[i] * u[i - 1]
    }
    if i >= 2 {
      v = v - l2[i] * u[i - 2]
    }
    u[i] = v
  }
  let y = Array::make(n, 0.0)
  for i in 0..<n {
    y[i] = u[i] / d[i]
  }
  let x = Array::make(n, 0.0)
  let mut ii = n - 1
  while ii >= 0 {
    let mut v = y[ii]
    if ii + 1 < n {
      v = v - l1[ii + 1] * x[ii + 1]
    }
    if ii + 2 < n {
      v = v - l2[ii + 2] * x[ii + 2]
    }
    x[ii] = v
    ii -= 1
  }
  Some(x)
}

///|
/// AsLS 背景：每次求解 (W + λ DᵀD) z = W y，权重 p(高于 z)/1-p(低于 z)。
fn r33_asls(
  xs : Array[Double],
  ys : Array[Double],
  lambda : Double,
  p : Double,
  max_iter : Int32,
  tol : Double,
) -> Result[Array[Double], String] {
  let n = xs.length()
  if n < 3 {
    return Err("asls 至少需要 3 个有效点")
  }
  if !(lambda > 0.0) || !d_finite(lambda) {
    return Err("asls 的 lambda 必须为正有限数")
  }
  if !(p > 0.0 && p < 1.0) {
    return Err("asls 的 p 必须在 (0,1) 内")
  }
  let diag = Array::make(n, 0.0)
  let off1 = Array::make(n, 0.0)
  let off2 = Array::make(n, 0.0)
  for r in 0..<(n - 2) {
    diag[r] = diag[r] + 1.0
    diag[r + 1] = diag[r + 1] + 4.0
    diag[r + 2] = diag[r + 2] + 1.0
    off1[r + 1] = off1[r + 1] - 2.0
    off1[r + 2] = off1[r + 2] - 2.0
    off2[r + 2] = off2[r + 2] + 1.0
  }
  for i in 0..<n {
    diag[i] = diag[i] * lambda
    if i >= 1 {
      off1[i] = off1[i] * lambda
    }
    if i >= 2 {
      off2[i] = off2[i] * lambda
    }
  }
  let w = Array::make(n, 1.0)
  let z = Array::make(n, 0.0)
  let a0 = Array::make(n, 0.0)
  let a1 = Array::make(n, 0.0)
  let a2 = Array::make(n, 0.0)
  let rhs = Array::make(n, 0.0)
  for iter in 0..<max_iter {
    for i in 0..<n {
      a0[i] = diag[i] + w[i]
      a1[i] = off1[i]
      a2[i] = off2[i]
      rhs[i] = w[i] * ys[i]
    }
    let sol = match r33_solve_pentadiag(a0, a1, a2, rhs, n) {
      Some(s) => s
      None => return Err("asls 五对角求解失败(可能 lambda 过大或权重退化)")
    }
    let mut max_diff = 0.0
    let mut max_z = 0.0
    let mut w_changed = false
    for i in 0..<n {
      let prev = if iter == 0 { ys[i] } else { z[i] }
      let diff = d_abs(sol[i] - prev)
      if diff > max_diff {
        max_diff = diff
      }
      z[i] = sol[i]
      let az = d_abs(sol[i])
      if az > max_z {
        max_z = az
      }
      let nw = if ys[i] > sol[i] { p } else { 1.0 - p }
      if nw != w[i] {
        w_changed = true
      }
      w[i] = nw
    }
    if !w_changed || max_diff <= tol * (1.0 + max_z) {
      break
    }
  }
  Ok(z)
}

///|
fn r33_range(vals : Array[Double]) -> Double {
  if vals.length() == 0 {
    return 0.0
  }
  let mut lo = vals[0]
  let mut hi = vals[0]
  for v in vals {
    if v < lo {
      lo = v
    }
    if v > hi {
      hi = v
    }
  }
  hi - lo
}

///|
/// 稳健线性背景：非对称迭代加权直线 b0+b1*x(p 为峰侧权重)。
fn r33_linear_baseline(
  xs : Array[Double],
  ys : Array[Double],
  p : Double,
  max_iter : Int32,
  tol : Double,
) -> Result[(Array[Double], Double, Double), String] {
  let n = xs.length()
  if n < 2 {
    return Err("线性背景至少需要 2 个有效点")
  }
  if !(p > 0.0 && p < 1.0) {
    return Err("线性背景的 p 必须在 (0,1) 内")
  }
  let w = Array::make(n, 1.0)
  let z = Array::make(n, 0.0)
  let mut b0 = 0.0
  let mut b1 = 0.0
  let r = r33_range(ys)
  let yscale = if r > 0.0 { r } else { 1.0 }
  for iter in 0..<max_iter {
    let mut sw = 0.0
    let mut sx = 0.0
    let mut sy = 0.0
    let mut sxx = 0.0
    let mut sxy = 0.0
    for i in 0..<n {
      let wi = w[i]
      let xi = xs[i]
      let yi = ys[i]
      sw = sw + wi
      sx = sx + wi * xi
      sy = sy + wi * yi
      sxx = sxx + wi * xi * xi
      sxy = sxy + wi * xi * yi
    }
    let det = sw * sxx - sx * sx
    if d_abs(det) > 1.0e-30 * (1.0 + sw * sxx) {
      b1 = (sw * sxy - sx * sy) / det
      b0 = (sy - b1 * sx) / sw
    } else {
      b1 = 0.0
      b0 = sy / sw
    }
    let mut max_diff = 0.0
    let mut w_changed = false
    for i in 0..<n {
      let zi = b0 + b1 * xs[i]
      let prev = if iter == 0 { ys[i] } else { z[i] }
      let diff = d_abs(zi - prev)
      if diff > max_diff {
        max_diff = diff
      }
      z[i] = zi
      let nw = if ys[i] > zi { p } else { 1.0 - p }
      if nw != w[i] {
        w_changed = true
      }
      w[i] = nw
    }
    if !w_changed || max_diff <= tol * (1.0 + yscale) {
      break
    }
  }
  Ok((z, b0, b1))
}

///|
/// SNIP 峰裁剪背景（按采样索引，in-place 迭代）。
fn r33_snip(ys : Array[Double], iterations : Int32) -> Result[Array[Double], String] {
  let n = ys.length()
  if n < 3 {
    return Err("snip 至少需要 3 个有效点")
  }
  let mut m = iterations
  if m < 1 {
    return Err("snip 迭代次数必须 >= 1")
  }
  let max_m = (n - 1) / 2
  if m > max_m {
    m = max_m
  }
  let z = ys.copy()
  for p in 1..=m {
    for i in p..<(n - p) {
      let avg = 0.5 * (z[i - p] + z[i + p])
      if avg < z[i] {
        z[i] = avg
      }
    }
  }
  Ok(z)
}

// ======================= 寻峰 =======================

///|
priv struct R33Peak {
  index : Int32
  x : Double
  height : Double
  prominence : Double
  snr : Double
  left : Double
  right : Double
  width_half_prom : Double
  base_level : Double
}

///|
fn r33_median(vals : Array[Double]) -> Double {
  let n = vals.length()
  if n == 0 {
    return 0.0
  }
  let a = vals.copy()
  a.sort_by(fn(x, y) -> Int32 {
    if x < y {
      -1
    } else if x > y {
      1
    } else {
      0
    }
  })
  if n % 2 == 1 {
    a[n / 2]
  } else {
    0.5 * (a[n / 2 - 1] + a[n / 2])
  }
}

///|
/// 由二阶差分 MAD 估计噪声 σ；数据过于光滑时返回极小正下限以保证 SNR 有限。
fn r33_estimate_noise(ys : Array[Double]) -> Double {
  let n = ys.length()
  if n < 3 {
    return 0.0
  }
  let d2 : Array[Double] = []
  for i in 1..<(n - 1) {
    d2.push(d_abs(ys[i - 1] - 2.0 * ys[i] + ys[i + 1]))
  }
  let med = r33_median(d2)
  let mut sigma = med * 1.4826 / 2.449489742783178
  if !(sigma > 0.0) || !d_finite(sigma) {
    let r = r33_range(ys)
    sigma = if r > 0.0 { r * 1.0e-12 } else { 0.0 }
  }
  sigma
}

///|
fn r33_find_peaks_core(
  ux : Array[Double],
  uy : Array[Double],
  min_prominence : Double,
  min_snr : Double,
  noise_override : Double?,
) -> Array[R33Peak] {
  let n = ux.length()
  let out : Array[R33Peak] = []
  if n < 3 {
    return out
  }
  let noise = match noise_override {
    Some(v) => v
    None => r33_estimate_noise(uy)
  }
  let noise_eff = if noise > 0.0 && d_finite(noise) { noise } else { 0.0 }
  let mut i = 1
  while i < n - 1 {
    if uy[i] > uy[i - 1] {
      let mut j = i
      while j + 1 < n && uy[j + 1] == uy[i] {
        j += 1
      }
      if j + 1 < n && uy[j] > uy[j + 1] {
        let idx = (i + j) / 2
        let height = uy[idx]
        let mut min_left = height
        let mut k = idx - 1
        while k >= 0 {
          if uy[k] < min_left {
            min_left = uy[k]
          }
          if uy[k] > height {
            break
          }
          k -= 1
        }
        let mut min_right = height
        let mut k2 = idx + 1
        while k2 < n {
          if uy[k2] < min_right {
            min_right = uy[k2]
          }
          if uy[k2] > height {
            break
          }
          k2 += 1
        }
        let base_level = if min_left > min_right { min_left } else { min_right }
        let prominence = height - base_level
        if prominence > 0.0 && d_finite(prominence) {
          let snr = if noise_eff > 0.0 {
            let v = prominence / noise_eff
            if d_finite(v) { v } else { 1.0e300 }
          } else {
            1.0e300
          }
          let pass_prom = prominence >= min_prominence
          let pass_snr = if min_snr <= 0.0 { true } else { snr >= min_snr }
          if pass_prom && pass_snr {
            let level = height - 0.5 * prominence
            let mut xl = ux[idx]
            let mut kl = idx
            while kl > 0 && uy[kl - 1] > level {
              kl -= 1
            }
            if kl > 0 && uy[kl - 1] <= level && uy[kl] > level {
              let denom = uy[kl] - uy[kl - 1]
              if d_abs(denom) > 1.0e-300 {
                xl = ux[kl - 1] +
                  (level - uy[kl - 1]) / denom * (ux[kl] - ux[kl - 1])
              } else {
                xl = ux[kl]
              }
            } else if kl == idx {
              xl = ux[idx]
            } else {
              xl = ux[kl]
            }
            let mut xr = ux[idx]
            let mut kr = idx
            while kr < n - 1 && uy[kr + 1] > level {
              kr += 1
            }
            if kr < n - 1 && uy[kr + 1] <= level && uy[kr] > level {
              let denom = uy[kr + 1] - uy[kr]
              if d_abs(denom) > 1.0e-300 {
                xr = ux[kr] +
                  (level - uy[kr]) / denom * (ux[kr + 1] - ux[kr])
              } else {
                xr = ux[kr]
              }
            } else if kr == idx {
              xr = ux[idx]
            } else {
              xr = ux[kr]
            }
            let width = xr - xl
            out.push({
              index: idx + 1,
              x: ux[idx],
              height,
              prominence,
              snr,
              left: xl,
              right: xr,
              width_half_prom: if width > 0.0 { width } else { 0.0 },
              base_level,
            })
          }
        }
      }
      i = j + 1
    } else {
      i += 1
    }
  }
  out
}

// ======================= 复数与 Faddeeva w(z)（Voigt） =======================

///|
priv struct R33C {
  mut re : Double
  mut im : Double
}

///|
fn r33c_make(re : Double, im : Double) -> R33C {
  { re, im }
}

///|
fn r33c_add(a : R33C, b : R33C) -> R33C {
  { re: a.re + b.re, im: a.im + b.im }
}

///|
fn r33c_sub(a : R33C, b : R33C) -> R33C {
  { re: a.re - b.re, im: a.im - b.im }
}

///|
fn r33c_mul(a : R33C, b : R33C) -> R33C {
  { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }
}

///|
fn r33c_div(a : R33C, b : R33C) -> R33C {
  // Smith 缩放除法：避免 b.re²+b.im² 溢出/下溢。
  if b.re == 0.0 && b.im == 0.0 {
    let nan = d_sqrt(-1.0)
    return r33c_make(nan, nan)
  }
  if d_abs(b.re) >= d_abs(b.im) {
    let r = b.im / b.re
    let den = b.re + b.im * r
    r33c_make((a.re + a.im * r) / den, (a.im - a.re * r) / den)
  } else {
    let r = b.re / b.im
    let den = b.im + b.re * r
    r33c_make((a.re * r + a.im) / den, (a.im * r - a.re) / den)
  }
}

///|
fn r33c_scale(a : R33C, s : Double) -> R33C {
  { re: a.re * s, im: a.im * s }
}

///|
fn r33c_abs2(a : R33C) -> Double {
  a.re * a.re + a.im * a.im
}

///|
/// Faddeeva w(z)=exp(-z²)erfc(-iz)，支持上半平面 Im(z)>=0。
/// 区域 A(|z|<=1.5) 幂级数、B(1.5<|z|<10) Weideman 有理逼近（内部保留
/// Fourier 积分为交叉验证）、C(|z|>=10) 渐近展开；负实部按 w(-conj z)=conj(w(z)) 映射。
fn r33_faddeeva(z : R33C) -> R33C {
  r33_faddeeva_eval(z).w
}

///|
/// w'(z) = -2 z w(z) + 2i/sqrt(pi)（仅用于区域 A/B；区域 C 由渐近展开直接求导）。
fn r33c_faddeeva_deriv(z : R33C, w : R33C) -> R33C {
  let pi = 3.14159265358979323846
  let zw = r33c_mul(z, w)
  let term = r33c_scale(zw, -2.0)
  { re: term.re, im: term.im + 2.0 / pi.sqrt() }
}

///|
priv struct R33VoigtVal {
  shape : Double
  dshape_dx : Double
  dshape_dsigma : Double
  dshape_dgamma : Double
}

///|
/// 归一化真 Voigt 峰形（中心峰高 1）：shape(dx)=Re[w(z)]/Re[w(z0)]。
/// 每个峰只计算一次归一化分母及其导数，再复用同一 w 与 w' 求值/求导。
fn r33_voigt_shape(dx : Double, sigma : Double, gamma : Double) -> R33VoigtVal {
  let norm = r33_voigt_norm(sigma, gamma)
  r33_voigt_shape_norm(dx, sigma, gamma, norm)
}

///|
fn r33_voigt_fwhm(sigma : Double, gamma : Double) -> Double {
  let norm = r33_voigt_norm(sigma, gamma)
  let mut lo = 0.0
  let mut hi = 4.0 * (sigma + gamma) + 1.0e-12
  let mut nloop = 0
  while nloop < 80 &&
    r33_voigt_shape_norm(hi, sigma, gamma, norm).shape > 0.5 {
    hi = hi * 2.0
    nloop += 1
  }
  for _ in 0..<80 {
    let mid = 0.5 * (lo + hi)
    if r33_voigt_shape_norm(mid, sigma, gamma, norm).shape > 0.5 {
      lo = mid
    } else {
      hi = mid
    }
  }
  lo + hi
}

///|
fn r33_voigt_area_factor(sigma : Double, gamma : Double) -> Double {
  let norm = r33_voigt_norm(sigma, gamma)
  let two_pi = 6.283185307179586
  sigma * two_pi.sqrt() / norm.g0
}

// ======================= 多峰模型与 LM =======================

///|
priv struct R33ModelSpec {
  kind : String
  npeaks : Int32
  has_linear : Bool
  npar : Int32
}

///|
fn r33_model_spec(kind : String, npeaks : Int32, has_linear : Bool) -> R33ModelSpec {
  let stride = if kind == "voigt" { 4 } else { 3 }
  let npar = (if has_linear { 2 } else { 0 }) + npeaks * stride
  { kind, npeaks, has_linear, npar }
}

///|
fn r33_model_stride(spec : R33ModelSpec) -> Int32 {
  if spec.kind == "voigt" {
    4
  } else {
    3
  }
}

///|
fn r33_model_base(spec : R33ModelSpec) -> Int32 {
  if spec.has_linear {
    2
  } else {
    0
  }
}

///|
/// 单点模型值与全部参数偏导（解析导数；Voigt 用 Faddeeva 导数）。
fn r33_model_eval_pd(
  spec : R33ModelSpec,
  p : Array[Double],
  x : Double,
) -> (Double, Array[Double]) {
  let npar = spec.npar
  let d = Array::make(npar, 0.0)
  let mut val = 0.0
  if spec.has_linear && npar >= 2 {
    val = val + p[0] + p[1] * x
    d[0] = 1.0
    d[1] = x
  }
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    if spec.kind == "gaussian" {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      if !(s > 0.0) || !d_finite(s) {
        continue
      }
      let u = (x - c) / s
      let sh = d_exp(-0.5 * u * u)
      val = val + h * sh
      d[b + 1] = d[b + 1] + sh
      d[b] = d[b] + h * sh * u / s
      d[b + 2] = d[b + 2] + h * sh * u * u / s
    } else if spec.kind == "lorentzian" {
      let c = p[b]
      let h = p[b + 1]
      let g = p[b + 2]
      if !(g > 0.0) || !d_finite(g) {
        continue
      }
      let u = (x - c) / g
      let den = 1.0 + u * u
      let sh = 1.0 / den
      val = val + h * sh
      let den2 = den * den
      d[b + 1] = d[b + 1] + sh
      d[b] = d[b] + h * (2.0 * u) / (g * den2)
      d[b + 2] = d[b + 2] + h * (2.0 * u * u) / (g * den2)
    } else {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      let g = p[b + 3]
      if !(s > 0.0) || !(g > 0.0) || !d_finite(s) || !d_finite(g) {
        continue
      }
      let v = r33_voigt_shape(x - c, s, g)
      val = val + h * v.shape
      d[b + 1] = d[b + 1] + v.shape
      d[b] = d[b] - h * v.dshape_dx
      d[b + 2] = d[b + 2] + h * v.dshape_dsigma
      d[b + 3] = d[b + 3] + h * v.dshape_dgamma
    }
  }
  (val, d)
}

///|
fn r33_component_value(
  spec : R33ModelSpec,
  p : Array[Double],
  k : Int32,
  x : Double,
) -> Double {
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  let b = off + k * stride
  if spec.kind == "gaussian" {
    let c = p[b]
    let h = p[b + 1]
    let s = p[b + 2]
    if !(s > 0.0) {
      return 0.0
    }
    let u = (x - c) / s
    h * d_exp(-0.5 * u * u)
  } else if spec.kind == "lorentzian" {
    let c = p[b]
    let h = p[b + 1]
    let g = p[b + 2]
    if !(g > 0.0) {
      return 0.0
    }
    let u = (x - c) / g
    h / (1.0 + u * u)
  } else {
    let c = p[b]
    let h = p[b + 1]
    let s = p[b + 2]
    let g = p[b + 3]
    if !(s > 0.0) || !(g > 0.0) {
      return 0.0
    }
    h * r33_voigt_shape(x - c, s, g).shape
  }
}

///|
fn r33_model_peaks_value(spec : R33ModelSpec, p : Array[Double], x : Double) -> Double {
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  let mut sum = 0.0
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    if spec.kind == "gaussian" {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      if s > 0.0 {
        let u = (x - c) / s
        sum = sum + h * d_exp(-0.5 * u * u)
      }
    } else if spec.kind == "lorentzian" {
      let c = p[b]
      let h = p[b + 1]
      let g = p[b + 2]
      if g > 0.0 {
        let u = (x - c) / g
        sum = sum + h / (1.0 + u * u)
      }
    } else {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      let g = p[b + 3]
      if s > 0.0 && g > 0.0 {
        sum = sum + h * r33_voigt_shape(x - c, s, g).shape
      }
    }
  }
  sum
}

///|
fn r33_lower_bounds(spec : R33ModelSpec, xscale : Double) -> Array[Double] {
  let eps = 1.0e-8 * xscale + 1.0e-12
  let lower = Array::make(spec.npar, -1.0e300)
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    if spec.kind == "voigt" {
      lower[b + 2] = eps
      lower[b + 3] = eps
    } else {
      lower[b + 2] = eps
    }
  }
  lower
}

///|
fn r33_param_scales(spec : R33ModelSpec, xscale : Double, yscale : Double) -> Array[Double] {
  let s = Array::make(spec.npar, 1.0)
  if spec.has_linear && spec.npar >= 2 {
    s[0] = yscale
    s[1] = yscale / xscale
  }
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    s[b] = xscale
    s[b + 1] = yscale
    if spec.kind == "voigt" {
      s[b + 2] = xscale
      s[b + 3] = xscale
    } else {
      s[b + 2] = xscale
    }
  }
  s
}

///|
priv struct R33LmOut {
  params : Array[Double]
  iterations : Int32
  status : String
  message : String
  chi2 : Double
  rss : Double
  dof : Int32
  rank : Int32
  covariance : Array[Array[Double]]?
  covariance_note : String
  se : Array[Double?]
  predicted : Array[Double]
  residuals : Array[Double]
  function_evals : Int32
  optimizer_converged : Bool
}

///|
fn r33_chi2_at(
  spec : R33ModelSpec,
  p : Array[Double],
  xs : Array[Double],
  ys : Array[Double],
  w : Double,
) -> Double {
  let cache = r33_model_cache_new(spec, p)
  let mut c = 0.0
  for i in 0..<xs.length() {
    let r = ys[i] - r33_model_eval_value_cached(cache, xs[i])
    c = c + w * r * r
  }
  c
}

///|
fn r33_clamp_to_bounds(p : Array[Double], lower : Array[Double]) -> Array[Double] {
  let out = p.copy()
  for j in 0..<out.length() {
    if out[j] < lower[j] {
      out[j] = lower[j]
    }
  }
  out
}

///|
fn r33_solve_lm(
  spec : R33ModelSpec,
  p0 : Array[Double],
  xs : Array[Double],
  ys : Array[Double],
  xscale : Double,
  yscale : Double,
  sigma_y : Double?,
  tol : Double,
  max_iter : Int32,
) -> R33LmOut {
  let m = xs.length()
  let npar = spec.npar
  let wgt = match sigma_y {
    Some(sg) => 1.0 / (sg * sg)
    None => 1.0
  }
  let lower = r33_lower_bounds(spec, xscale)
  let scales = r33_param_scales(spec, xscale, yscale)
  let mut p = r33_clamp_to_bounds(p0, lower)
  let mut function_evals = m
  let mut chi2 = r33_chi2_at(spec, p, xs, ys, wgt)
  let mut lambda = 1.0e-3
  let mut iterations = 0
  let mut status = "not-converged"
  let mut message = ""
  let mut solve_numerical_failure = false
  let max_outer = if max_iter < 1 { 1 } else { max_iter }
  for it in 0..<max_outer {
    iterations = it + 1
    // 计算当前残差与缩放加权 Jacobian
    let res = Array::make(m, 0.0)
    let js : Array[Array[Double]] = []
    function_evals = function_evals + m
    let cache_cur = r33_model_cache_new(spec, p)
    let sw = wgt.sqrt()
    for i in 0..<m {
      let row = Array::make(npar, 0.0)
      let v = r33_model_eval_pd_into(cache_cur, xs[i], row)
      res[i] = ys[i] - v
      for j in 0..<npar {
        row[j] = row[j] * scales[j] * sw
      }
      js.push(row)
    }
    let diag = Array::make(npar, 0.0)
    for i in 0..<m {
      for j in 0..<npar {
        diag[j] = diag[j] + js[i][j] * js[i][j]
      }
    }
    let mut accepted = false
    let mut trial = 0
    let mut step_norm = 0.0
    let mut new_chi2 = chi2
    let mut p_new = p.copy()
    while trial < 45 && !accepted {
      // 增广矩阵 [Js; sqrt(λ D)] 的 Householder QR 最小二乘步，避免形成/求逆法方程
      let aug : Array[Array[Double]] = []
      let rhs = Array::make(m + npar, 0.0)
      let sw = wgt.sqrt()
      for i in 0..<m {
        let row = Array::make(npar, 0.0)
        for j in 0..<npar {
          row[j] = js[i][j]
        }
        aug.push(row)
        rhs[i] = res[i] * sw
      }
      for j in 0..<npar {
        let row = Array::make(npar, 0.0)
        let dg = if diag[j] > 0.0 { diag[j] } else { 1.0e-12 }
        row[j] = d_sqrt(lambda * dg)
        aug.push(row)
      }
      let sol = r2c_lstsq_qr(aug, rhs, m + npar, npar)
      match sol {
        None => {
          lambda = lambda * 10.0
          trial += 1
        }
        Some(u) => {
          let mut step_max = 0.0
          for j in 0..<npar {
            let step_p = scales[j] * u[j]
            if d_finite(step_p) {
              let au = d_abs(step_p) / (scales[j] * (1.0 + d_abs(p[j]) / scales[j]))
              if au > step_max {
                step_max = au
              }
            }
          }
          let cand = Array::make(npar, 0.0)
          let mut ok = true
          for j in 0..<npar {
            let v = p[j] + scales[j] * u[j]
            if !d_finite(v) {
              ok = false
              break
            }
            cand[j] = if v < lower[j] { lower[j] } else { v }
          }
          if !ok {
            lambda = lambda * 10.0
            trial += 1
            continue
          }
          function_evals = function_evals + m
          let c2 = r33_chi2_at(spec, cand, xs, ys, wgt)
          if d_finite(c2) && (c2 < chi2 || (c2 <= chi2 && step_max <= tol)) {
            accepted = true
            step_norm = step_max
            new_chi2 = c2
            p_new = cand
          } else {
            lambda = lambda * 10.0
            trial += 1
          }
        }
      }
    }
    if accepted {
      let rel_dec = (chi2 - new_chi2) / (1.0 + chi2)
      p = p_new
      chi2 = new_chi2
      lambda = lambda * 0.3
      if lambda < 1.0e-15 {
        lambda = 1.0e-15
      }
      if step_norm <= tol || (rel_dec <= tol * 1.0e-3 && step_norm <= 1.0e-6) {
        status = "ok"
        message = "收敛(迭代 \{iterations} 次，相对降幅 \{rel_dec})"
        break
      }
    } else {
      message = "未收敛(线性化步无下降，λ 达上限或矩阵奇异)"
      status = "not-converged"
      break
    }
  }
  let optimizer_converged = status == "ok"
  if !optimizer_converged {
    status = if solve_numerical_failure { "numerical-failure" } else { "not-converged" }
  }
  if status == "not-converged" && message == "" {
    message = "达到最大迭代次数 \{max_iter} 仍未满足容差"
  }
  if status == "numerical-failure" && message == "" {
    message = "数值失败(出现非有限值)"
  }
  // 最终残差/预测
  let predicted = Array::make(m, 0.0)
  let residuals = Array::make(m, 0.0)
  let cache_final = r33_model_cache_new(spec, p)
  function_evals = function_evals + m
  let rss = {
    let mut s = 0.0
    for i in 0..<m {
      let v = r33_model_eval_value_cached(cache_final, xs[i])
      predicted[i] = v
      let r = ys[i] - v
      residuals[i] = r
      s = s + r * r
    }
    s
  }
  if !d_finite(rss) || !d_finite(chi2) {
    solve_numerical_failure = true
  }
  let dof = m - npar
  // 最终 Jacobian 与原列顺序协方差
  function_evals = function_evals + m
  let jrows : Array[Array[Double]] = []
  let scale_w = match sigma_y {
    Some(sg) => 1.0 / sg
    None => 1.0
  }
  for i in 0..<m {
    let row = Array::make(npar, 0.0)
    let _v = r33_model_eval_pd_into(cache_final, xs[i], row)
    for j in 0..<npar {
      row[j] = row[j] * scale_w
    }
    jrows.push(row)
  }
  let (rank, cov_raw) = r2c_qr_pivoted_cov(jrows, m, npar)
  let at_bound = Array::make(npar, false)
  let mut any_bound = false
  for j in 0..<npar {
    if lower[j] > -1.0e100 && p[j] <= lower[j] * (1.0 + 1.0e-7) +
      1.0e-15 {
      at_bound[j] = true
      any_bound = true
    }
  }
  let mut covariance : Array[Array[Double]]? = None
  let mut covariance_note = ""
  let notes : Array[String] = []
  if !optimizer_converged {
    notes.push(
      "优化未收敛(status=\{if solve_numerical_failure { "numerical-failure" } else { "not-converged" }})，不报告协方差/标准误",
    )
  }
  if rank < npar {
    notes.push("参数秩亏(rank=\{rank} < \{npar})")
  }
  if any_bound {
    notes.push("存在触界参数")
  }
  if sigma_y is None && dof <= 0 {
    notes.push("相对/等权模式自由度不足(dof=\{dof})")
  }
  if solve_numerical_failure {
    notes.push("数值失败(模型/残差出现非有限值)")
  }
  let mut cov_valid = false
  let mut cov_qr_failed = false
  match cov_raw {
    Some(c) =>
      if r33_cov_numerically_valid(c) {
        if sigma_y is None {
          if dof > 0 {
            let factor = rss / dof.to_double()
            if d_finite(factor) && factor >= 0.0 {
              let cc : Array[Array[Double]] = []
              let mut ok = true
              for row in c {
                let r2 = Array::make(row.length(), 0.0)
                for k in 0..<row.length() {
                  let v = row[k] * factor
                  if !d_finite(v) {
                    ok = false
                  }
                  r2[k] = v
                }
                cc.push(r2)
              }
              if ok && r33_cov_numerically_valid(cc) {
                cov_valid = true
                covariance = Some(cc)
              }
            }
          }
        } else {
          cov_valid = true
          covariance = Some(c)
        }
      } else {
        notes.push("协方差数值无效")
      }
    None =>
      if rank == npar {
        cov_qr_failed = true
        notes.push("QR 协方差计算失败")
      }
  }
  let stats_ok = optimizer_converged && rank == npar && !any_bound &&
    cov_valid && (sigma_y is Some(_) || dof > 0)
  if !stats_ok {
    covariance = None
  }
  if optimizer_converged && rank == npar && !any_bound && cov_valid &&
    !stats_ok {
    notes.push("统计量不可用(自由度或权重条件不满足)")
  }
  if !optimizer_converged {
    status = if solve_numerical_failure { "numerical-failure" } else { "not-converged" }
  } else if solve_numerical_failure || cov_qr_failed ||
    (rank == npar && !any_bound && !cov_valid &&
     (sigma_y is Some(_) || dof > 0)) {
    status = "numerical-failure"
  } else if rank < npar {
    status = "rank-deficient"
  } else if any_bound {
    status = "bound-active"
  } else if sigma_y is None && dof <= 0 {
    status = "no-dof"
  } else {
    status = "ok"
  }
  covariance_note = notes.join("；")
  let se : Array[Double?] = []
  for j in 0..<npar {
    match covariance {
      Some(c) =>
        if j < c.length() && j < c[j].length() && c[j][j] >= 0.0 &&
          d_finite(c[j][j]) {
          se.push(Some(c[j][j].sqrt()))
        } else {
          se.push(None)
        }
      None => se.push(None)
    }
  }
  {
    params: p,
    iterations,
    status,
    message,
    chi2,
    rss,
    dof,
    rank,
    covariance,
    covariance_note,
    se,
    predicted,
    residuals,
   function_evals,
   optimizer_converged,
  }
}

// ======================= 表格/数组构造与求值入口 =======================

///|
fn r33_table_cell(v : Value) -> TableCell {
  { state: DSValid, value: Some(v), reason: "" }
}

///|
fn r33_make_col(
  key : String,
  name : String,
  title : String,
  unit : String,
  cells : Array[TableCell],
) -> TableColumn {
  {
    key,
    name,
    source: name,
    constraint: "",
    unit,
    hidden: false,
    cells,
    title,
    format: "auto",
    align: "right",
  }
}

///|
fn r33_make_peaks_table(data : R33Data, peaks : Array[R33Peak]) -> Value {
  let n = peaks.length()
  let row_keys : Array[String] = []
  let c_peak : Array[TableCell] = []
  let c_index : Array[TableCell] = []
  let c_x : Array[TableCell] = []
  let c_height : Array[TableCell] = []
  let c_prom : Array[TableCell] = []
  let c_snr : Array[TableCell] = []
  let c_left : Array[TableCell] = []
  let c_right : Array[TableCell] = []
  let c_width : Array[TableCell] = []
  let c_base : Array[TableCell] = []
  for i, pk in peaks {
    row_keys.push("p" + (i + 1).to_string())
    c_peak.push(r33_table_cell(VInt((i + 1).to_int64())))
    c_index.push(r33_table_cell(VInt(pk.index.to_int64())))
    c_x.push(
      r33_table_cell(r31_value_from_canonical(pk.x, data.x_atoms, "peaks:x")),
    )
    c_height.push(
      r33_table_cell(
        r31_value_from_canonical(pk.height, data.y_atoms, "peaks:height"),
      ),
    )
    c_prom.push(
      r33_table_cell(
        r31_value_from_canonical(
          pk.prominence, data.y_atoms, "peaks:prominence",
        ),
      ),
    )
    c_snr.push(r33_table_cell(VReal(pk.snr)))
    c_left.push(
      r33_table_cell(
        r31_value_from_canonical(pk.left, data.x_atoms, "peaks:left"),
      ),
    )
    c_right.push(
      r33_table_cell(
        r31_value_from_canonical(pk.right, data.x_atoms, "peaks:right"),
      ),
    )
    c_width.push(
      r33_table_cell(
        r31_value_from_canonical(
          pk.width_half_prom, data.x_atoms, "peaks:width_half_prom",
        ),
      ),
    )
    c_base.push(
      r33_table_cell(
        r31_value_from_canonical(pk.base_level, data.y_atoms, "peaks:base"),
      ),
    )
  }
  let cols : Array[TableColumn] = [
    r33_make_col("peak", "peak", "峰号", "", c_peak),
    r33_make_col("index", "index", "数据索引(1 起)", "", c_index),
    r33_make_col("x", "x", "峰位", data.x_unit, c_x),
    r33_make_col("height", "height", "峰高", data.y_unit, c_height),
    r33_make_col("prominence", "prominence", "突出度", data.y_unit, c_prom),
    r33_make_col("snr", "snr", "突出度/噪声", "", c_snr),
    r33_make_col("left", "left", "左半高位置", data.x_unit, c_left),
    r33_make_col("right", "right", "右半高位置", data.x_unit, c_right),
    r33_make_col(
      "width_half_prom", "width_half_prom", "半突出度宽(测量)", data.x_unit,
      c_width,
    ),
    r33_make_col("base_level", "base_level", "局部基线水平", data.y_unit, c_base),
  ]
  VTable({
    domain_name: "peak",
    columns: cols,
    row_keys,
    source: "peaks",
    title: "寻峰结果(\{n} 个峰)",
  })
}

///|
fn r33_eval_baseline(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if argv.length() < 2 || argv.length() > 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "baseline 需要 2–3 个参数: baseline[x, y] 或 baseline[x, y, \"method=asls; lambda=1e5\"]",
        "示例: bg = baseline[x, y, \"method=asls; lambda=1e5; p=0.001\"]",
      ),
    )
  }
  let opts_text = if argv.length() == 3 {
    match strip_group(argv[2]) {
      EString(s, _) => s
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(argv[2]),
            "baseline 的选项必须是带双引号的字符串",
            "示例: \"method=snip; iterations=20\"",
          ),
        )
    }
  } else {
    ""
  }
  let opts = match r33_parse_opts(opts_text) {
    Ok(o) => o
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let bg_method = r33_opt_str(opts, "method", "asls")
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let xs = match r31_extract_numeric(ctx, xv, span_of(argv[0]), "baseline 的 x") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  let ys = match r31_extract_numeric(ctx, yv, span_of(argv[1]), "baseline 的 y") {
    Ok(a) => a
    Err(d) => return Err(d)
  }
  if xs.elems.length() != ys.elems.length() {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "baseline 的 x/y 长度不一致:\{xs.elems.length()} 与 \{ys.elems.length()}",
        "",
      ),
    )
  }
  let raw_n = xs.elems.length()
  let pairs : Array[R31Pair] = []
  for i in 0..<raw_n {
    let xe = xs.elems[i]
    let ye = ys.elems[i]
    if !xe.missing && !ye.missing && d_finite(xe.val) && d_finite(ye.val) {
      pairs.push({ x: xe.val, y: ye.val, idx: i, xv: xe.raw, yv: ye.raw })
    }
  }
  let min_req = if ascii_eq_ci(bg_method, "linear") { 2 } else { 3 }
  if pairs.length() < min_req {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "baseline(\{bg_method}) 至少需要 \{min_req} 个有效点(当前 \{pairs.length()} 个)",
        "",
      ),
    )
  }
  let sorted = r31_sort_pairs(pairs)
  let ux : Array[Double] = []
  let uy : Array[Double] = []
  let group_of = Array::make(raw_n, -1)
  let mut i = 0
  while i < sorted.length() {
    let x0 = sorted[i].x
    let g = ux.length()
    let mut sum = sorted[i].y
    let mut cnt = 1
    group_of[sorted[i].idx] = g
    i += 1
    while i < sorted.length() && sorted[i].x == x0 {
      sum = sum + sorted[i].y
      cnt += 1
      group_of[sorted[i].idx] = g
      i += 1
    }
    ux.push(x0)
    uy.push(sum / cnt.to_double())
  }
  let tol = match r33_opt_double(opts, "tol", 1.0e-6) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let p = match r33_opt_double(opts, "p", 0.001) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let bg = if ascii_eq_ci(bg_method, "asls") {
    let lambda = match r33_opt_double(opts, "lambda", 1.0e5) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    let max_iter = match r33_opt_int(opts, "max_iter", 30) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    match r33_asls(ux, uy, lambda, p, max_iter, tol) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, "baseline: \{e}", ""))
    }
  } else if ascii_eq_ci(bg_method, "snip") {
    let n = ux.length()
    let dflt = if n / 10 < 3 { 3 } else if n / 10 > 50 { 50 } else { n / 10 }
    let iters = match r33_opt_int(opts, "iterations", dflt) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    match r33_snip(uy, iters) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, "baseline: \{e}", ""))
    }
  } else if ascii_eq_ci(bg_method, "linear") {
    let max_iter = match r33_opt_int(opts, "max_iter", 20) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    match r33_linear_baseline(ux, uy, p, max_iter, tol) {
      Ok((z, _b0, _b1)) => z
      Err(e) => return Err(ctx_diag(ctx, "params", span, "baseline: \{e}", ""))
    }
  } else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "未知的 baseline 方法「\{bg_method}」",
        "可用 method=asls | snip | linear",
      ),
    )
  }
  let out : Array[Value] = []
  for idx in 0..<raw_n {
    let g = group_of[idx]
    if g >= 0 {
      out.push(r31_value_from_canonical(bg[g], ys.atoms, "baseline"))
    } else {
      out.push(VMissing)
    }
  }
  Ok(r31_make_table_value_array(out, ys.row_keys, ctx.cell))
}

///|
fn r33_eval_peaks(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if argv.length() < 2 || argv.length() > 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "peaks 需要 2–3 个参数: peaks[x, y] 或 peaks[x, y, \"min_prominence=...; min_snr=3\"]",
        "示例: pk = peaks[x, y, \"min_snr=3; min_prominence=0.05\"]",
      ),
    )
  }
  let opts_text = if argv.length() == 3 {
    match strip_group(argv[2]) {
      EString(s, _) => s
      _ =>
        return Err(
          ctx_diag(
            ctx,
            "params",
            span_of(argv[2]),
            "peaks 的选项必须是带双引号的字符串",
            "",
          ),
        )
    }
  } else {
    ""
  }
  let opts = match r33_parse_opts(opts_text) {
    Ok(o) => o
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let data = match r33_extract_data(ctx, xv, yv, span) {
    Ok(d) => d
    Err(d) => return Err(d)
  }
  let min_prom = match r33_opt_double(opts, "min_prominence", 0.0) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let min_snr = match r33_opt_double(opts, "min_snr", 3.0) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let noise_opt = match r33_parse_double_opt(opts, "noise") {
    Ok(Some(v)) =>
      if v > 0.0 {
        Some(v)
      } else {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "peaks 的 noise 必须为正数",
            "噪声由二阶差分 MAD 自动估计，或用 noise= 指定绝对噪声",
          ),
        )
      }
    Ok(None) => None
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let found = r33_find_peaks_core(data.ux, data.uy, min_prom, min_snr, noise_opt)
  Ok(r33_make_peaks_table(data, found))
}

///|
fn r33_expand_peak_params(
  spec : R33ModelSpec,
  p0 : Array[Double],
  base : Array[Double],
) -> Array[Double] {
  let out : Array[Double] = []
  if spec.has_linear {
    out.push(base[0])
    out.push(base[1])
  }
  for v in p0 {
    out.push(v)
  }
  out
}

///|
fn r33_bg_interp(ux : Array[Double], bg : Array[Double], x : Double) -> Double {
  let n = ux.length()
  if n == 0 {
    return 0.0
  }
  if x <= ux[0] {
    return bg[0]
  }
  if x >= ux[n - 1] {
    return bg[n - 1]
  }
  let mut lo = 0
  let mut hi = n - 1
  while hi - lo > 1 {
    let mid = (lo + hi) / 2
    if ux[mid] <= x {
      lo = mid
    } else {
      hi = mid
    }
  }
  let dx = ux[hi] - ux[lo]
  if d_abs(dx) <= 1.0e-300 {
    bg[lo]
  } else {
    bg[lo] + (bg[hi] - bg[lo]) * (x - ux[lo]) / dx
  }
}

///|
fn r33_curve_state(points : Array[CurvePoint]) -> String {
  if points.length() >= 2 {
    "ok"
  } else {
    "invalid"
  }
}

///|
fn r33_eval_peakfit(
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
        "peakfit 需要 3 个参数: peakfit[x, y, \"model=gaussian; peaks=2; init=...\"]",
        "示例: peakfit[x, y, \"model=lorentzian; peaks=2; baseline=linear; init=1,2,0.3,3,1.5,0.4\"]",
      ),
    )
  }
  let opts_text = match strip_group(argv[2]) {
    EString(s, _) => s
    _ =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(argv[2]),
          "peakfit 的选项必须是带双引号的字符串",
          "",
        ),
      )
  }
  let opts = match r33_parse_opts(opts_text) {
    Ok(o) => o
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let model_raw = r33_opt_str(opts, "model", "gaussian")
  let model_kind = if ascii_eq_ci(model_raw, "gaussian") {
    "gaussian"
  } else if ascii_eq_ci(model_raw, "lorentzian") {
    "lorentzian"
  } else if ascii_eq_ci(model_raw, "voigt") {
    "voigt"
  } else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "未知的 peakfit 模型「\{model_raw}」",
        "可用 model=gaussian | lorentzian | voigt",
      ),
    )
  }
  let peaks_opt = match r33_opt_get(opts, "peaks") {
    Some(v) => v
    None =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "peakfit 需要 peaks=N 指定峰数",
          "示例: peaks=2; init=1,2,0.3,3,1.5,0.4",
        ),
      )
  }
  let npeaks = match fit_parse_double_text(peaks_opt) {
    Some(v) =>
      if v >= 1.0 && v == v.to_int().to_double() {
        v.to_int()
      } else {
        return Err(
          ctx_diag(ctx, "params", span, "peakfit 的 peaks 必须是正整数", ""),
        )
      }
    None =>
      return Err(ctx_diag(ctx, "params", span, "peakfit 的 peaks 不是整数", ""))
  }
  let baseline_raw = r33_opt_str(opts, "baseline", "none")
  let baseline_kind = if ascii_eq_ci(baseline_raw, "none") {
    "none"
  } else if ascii_eq_ci(baseline_raw, "linear") {
    "linear"
  } else if ascii_eq_ci(baseline_raw, "asls") {
    "asls"
  } else if ascii_eq_ci(baseline_raw, "snip") {
    "snip"
  } else {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "未知的 peakfit 背景「\{baseline_raw}」",
        "可用 baseline=none | linear | asls | snip",
      ),
    )
  }
  let spec = r33_model_spec(model_kind, npeaks, baseline_kind == "linear")
  let stride = r33_model_stride(spec)
  let n_peak_params = npeaks * stride
  let xv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let yv = match eval_expr(ctx, argv[1], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let data = match r33_extract_data(ctx, xv, yv, span) {
    Ok(d) => d
    Err(d) => return Err(d)
  }
  let m = data.ux.length()
  if spec.npar > m {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "peakfit 自由度不足：有效点 \{m} 少于待拟合参数个数 \{spec.npar}",
        "减少峰数/改用固定背景或补充数据点；不会伪造不可辨识结果",
      ),
    )
  }
  let xscale = {
    let r = data.ux[m - 1] - data.ux[0]
    if r > 0.0 && d_finite(r) {
      r
    } else {
      1.0
    }
  }
  let yscale = {
    let r = r33_range(data.uy)
    if r > 0.0 && d_finite(r) {
      r
    } else {
      1.0
    }
  }
  let bg_p = match r33_opt_double(opts, "bg_p", 0.001) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let mut bg_fixed = Array::make(m, 0.0)
  let mut lin_z = Array::make(m, 0.0)
  let mut lin_b0 = 0.0
  let mut lin_b1 = 0.0
  if baseline_kind == "asls" {
    let lambda = match r33_opt_double(opts, "bg_lambda", 1.0e5) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    let max_it = match r33_opt_int(opts, "bg_max_iter", 30) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    let tol = match r33_opt_double(opts, "bg_tol", 1.0e-6) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    bg_fixed = match r33_asls(data.ux, data.uy, lambda, bg_p, max_it, tol) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, "peakfit: \{e}", ""))
    }
  } else if baseline_kind == "snip" {
    let iters = match r33_opt_int(opts, "bg_iter", 20) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    bg_fixed = match r33_snip(data.uy, iters) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, "peakfit: \{e}", ""))
    }
  } else if baseline_kind == "linear" {
    let max_it = match r33_opt_int(opts, "bg_max_iter", 20) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    let tol = match r33_opt_double(opts, "bg_tol", 1.0e-8) {
      Ok(v) => v
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    match r33_linear_baseline(data.ux, data.uy, bg_p, max_it, tol) {
      Ok((z, b0, b1)) => {
        lin_z = z
        lin_b0 = b0
        lin_b1 = b1
      }
      Err(e) => return Err(ctx_diag(ctx, "params", span, "peakfit: \{e}", ""))
    }
  }
  match r33_opt_get(opts, "init_baseline") {
    Some(v) =>
      if baseline_kind == "linear" {
        let arr = match r33_parse_num_list(v) {
          Ok(a) => a
          Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
        }
        if arr.length() != 2 {
          return Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "init_baseline 需要 2 个数值: b0,b1",
              "",
            ),
          )
        }
        lin_b0 = arr[0]
        lin_b1 = arr[1]
        for i in 0..<m {
          lin_z[i] = lin_b0 + lin_b1 * data.ux[i]
        }
      }
    None => ()
  }
  let y_fit = if baseline_kind == "asls" || baseline_kind == "snip" {
    let out = Array::make(m, 0.0)
    for i in 0..<m {
      out[i] = data.uy[i] - bg_fixed[i]
    }
    out
  } else {
    data.uy.copy()
  }
  let p0_peaks : Array[Double] = []
  let init_opt = r33_opt_get(opts, "init")
  if init_opt is Some(init_text) {
    let vals = match r33_parse_num_list(init_text) {
      Ok(a) => a
      Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
    }
    if vals.length() != n_peak_params {
      let layout_text = if stride == 4 {
        "center,height,sigma,gamma"
      } else {
        "center,height,width"
      }
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "init 需要 \{n_peak_params} 个数值(每峰 \{stride} 个: \{layout_text})，收到 \{vals.length()} 个",
          "示例: model=gaussian; peaks=2; init=1,2,0.3,3,1.5,0.4",
        ),
      )
    }
    for i in 0..<n_peak_params {
      p0_peaks.push(vals[i])
    }
  } else {
    let y_det = if baseline_kind == "linear" {
      let out = Array::make(m, 0.0)
      for i in 0..<m {
        out[i] = data.uy[i] - lin_z[i]
      }
      out
    } else {
      y_fit
    }
    let found = r33_find_peaks_core(data.ux, y_det, 0.0, 0.0, Some(0.0))
    if found.length() < npeaks {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "peakfit 自动初始化只检测到 \{found.length()} 个局部极大值，少于 peaks=\{npeaks}",
          "重叠/不可分辨情形无法自动给出 N 个初值；请用 init= 指定初值，或减少峰数",
        ),
      )
    }
    let ranked = found.copy()
    ranked.sort_by(fn(a, b) -> Int32 {
      if a.prominence > b.prominence {
        -1
      } else if a.prominence < b.prominence {
        1
      } else {
        a.index.compare(b.index)
      }
    })
    let chosen : Array[R33Peak] = []
    for i in 0..<npeaks {
      chosen.push(ranked[i])
    }
    chosen.sort_by(fn(a, b) -> Int32 { a.index.compare(b.index) })
    let fwhm_g = 2.3548200450309493
    for pk in chosen {
      let w0 = if pk.width_half_prom > 0.0 && d_finite(pk.width_half_prom) {
        pk.width_half_prom
      } else {
        xscale / (10.0 * npeaks.to_double())
      }
      let h0 = if pk.height > 0.0 {
        pk.height
      } else if pk.prominence > 0.0 {
        pk.prominence
      } else {
        yscale * 0.1
      }
      p0_peaks.push(pk.x)
      p0_peaks.push(h0)
      if model_kind == "gaussian" {
        p0_peaks.push(w0 / fwhm_g)
      } else if model_kind == "lorentzian" {
        p0_peaks.push(w0 / 2.0)
      } else {
        p0_peaks.push(0.5 * w0 / fwhm_g)
        p0_peaks.push(0.25 * w0)
      }
    }
  }
  let p0 = if spec.has_linear {
    r33_expand_peak_params(spec, p0_peaks, [lin_b0, lin_b1])
  } else {
    p0_peaks
  }
  let sigma_y = match r33_parse_double_opt(opts, "sigma_y") {
    Ok(Some(v)) =>
      if v > 0.0 {
        Some(v)
      } else {
        return Err(
          ctx_diag(ctx, "params", span, "peakfit 的 sigma_y 必须为正数", ""),
        )
      }
    Ok(None) => None
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let tol = match r33_opt_double(opts, "tol", 1.0e-10) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let max_iter = match r33_opt_int(opts, "max_iter", 200) {
    Ok(v) => v
    Err(e) => return Err(ctx_diag(ctx, "params", span, e, ""))
  }
  let lm = r33_solve_lm(
    spec, p0, data.ux, y_fit, xscale, yscale, sigma_y, tol, max_iter,
  )
  let p_fit = lm.params
  let xf = data.x_factor
  let yf = data.y_factor
  let fwhm_g = 2.3548200450309493
  let two_pi = 6.283185307179586
  let off = r33_model_base(spec)
  let peaks_info : Array[SpectrumPeakInfo] = []
  for k in 0..<npeaks {
    let b = off + k * stride
    let center = p_fit[b]
    let height = p_fit[b + 1]
    let mut sigma_opt : Double? = None
    let mut gamma_opt : Double? = None
    let mut sigma_se : Double? = None
    let mut gamma_se : Double? = None
    let mut fwhm_can = 0.0
    let mut area_can = 0.0
    if model_kind == "gaussian" {
      let s = p_fit[b + 2]
      fwhm_can = fwhm_g * s
      area_can = height * s * two_pi.sqrt()
      sigma_opt = Some(s / xf)
      sigma_se = match lm.se[b + 2] {
        Some(v) => Some(v / xf)
        None => None
      }
    } else if model_kind == "lorentzian" {
      let g = p_fit[b + 2]
      fwhm_can = 2.0 * g
      area_can = height * 3.141592653589793 * g
      gamma_opt = Some(g / xf)
      gamma_se = match lm.se[b + 2] {
        Some(v) => Some(v / xf)
        None => None
      }
    } else {
      let s = p_fit[b + 2]
      let g = p_fit[b + 3]
      fwhm_can = r33_voigt_fwhm(s, g)
      area_can = height * r33_voigt_area_factor(s, g)
      sigma_opt = Some(s / xf)
      gamma_opt = Some(g / xf)
      sigma_se = match lm.se[b + 2] {
        Some(v) => Some(v / xf)
        None => None
      }
      gamma_se = match lm.se[b + 3] {
        Some(v) => Some(v / xf)
        None => None
      }
    }
    peaks_info.push({
      index: k + 1,
      center: center / xf,
      height: height / yf,
      sigma: sigma_opt,
      gamma: gamma_opt,
      fwhm: fwhm_can / xf,
      area: area_can / (xf * yf),
      center_se: match lm.se[b] {
        Some(v) => Some(v / xf)
        None => None
      },
      height_se: match lm.se[b + 1] {
        Some(v) => Some(v / yf)
        None => None
      },
      sigma_se,
      gamma_se,
    })
  }
  let baseline_values_can = Array::make(m, 0.0)
  let mut b0_opt : Double? = None
  let mut b1_opt : Double? = None
  let mut b0_se : Double? = None
  let mut b1_se : Double? = None
  if spec.has_linear {
    let b0 = p_fit[0]
    let b1 = p_fit[1]
    b0_opt = Some(b0 / yf)
    b1_opt = Some(b1 * xf / yf)
    b0_se = match lm.se[0] {
      Some(v) => Some(v / yf)
      None => None
    }
    b1_se = match lm.se[1] {
      Some(v) => Some(v * xf / yf)
      None => None
    }
    for i in 0..<m {
      baseline_values_can[i] = b0 + b1 * data.ux[i]
    }
  } else if baseline_kind == "asls" || baseline_kind == "snip" {
    for i in 0..<m {
      baseline_values_can[i] = bg_fixed[i]
    }
  }
  let predicted_can = Array::make(m, 0.0)
  for i in 0..<m {
    if baseline_kind == "asls" || baseline_kind == "snip" {
      predicted_can[i] = lm.predicted[i] + bg_fixed[i]
    } else {
      predicted_can[i] = lm.predicted[i]
    }
  }
  let x_vals_disp : Array[Double] = []
  let y_vals_disp : Array[Double] = []
  let pred_disp : Array[Double] = []
  let resid_disp : Array[Double] = []
  let base_disp : Array[Double] = []
  for i in 0..<m {
    x_vals_disp.push(data.ux[i] / xf)
    y_vals_disp.push(data.uy[i] / yf)
    pred_disp.push(predicted_can[i] / yf)
    resid_disp.push(lm.residuals[i] / yf)
    base_disp.push(baseline_values_can[i] / yf)
  }
  let residual_x = x_vals_disp.copy()
  let residual_y = resid_disp.copy()
  let reduced = if lm.dof > 0 {
    Some(lm.chi2 / lm.dof.to_double())
  } else {
    None
  }
  let x_lo = data.ux[0] / xf
  let x_hi = data.ux[m - 1] / xf
  if !(x_hi > x_lo) {
    return Err(
      ctx_diag(
        ctx,
        "domain",
        span,
        "peakfit 横坐标范围退化(所有点 x 相同)，无法绘制/拟合连续峰形",
        "",
      ),
    )
  }
  let overlap_note = r33_overlap_note(peaks_info)
  let fit_message = if overlap_note == "" {
    lm.message
  } else if lm.message == "" {
    overlap_note
  } else {
    lm.message + "；" + overlap_note
  }
  let area_unit = unit_display(
    b_fold_if_dimensionless(b_combine_atoms(data.y_atoms, data.x_atoms, 1)),
  )
  let info : SpectrumFitInfo = {
    model: model_kind,
    baseline: baseline_kind,
    weight_mode: if sigma_y is Some(_) { "absolute" } else { "equal" },
    effective_points: m,
    skipped_points: data.skipped_points,
    skipped: data.skipped,
    dof: lm.dof,
    chi_square: lm.chi2,
    reduced_chi_square: reduced,
    rss: lm.rss,
    status: lm.status,
    message: fit_message,
    iterations: lm.iterations,
    rank: lm.rank,
    covariance: lm.covariance,
    covariance_note: lm.covariance_note,
    baseline_b0: b0_opt,
    baseline_b1: b1_opt,
    baseline_b0_se: b0_se,
    baseline_b1_se: b1_se,
    baseline_values: base_disp,
    peaks: peaks_info,
    predicted: pred_disp,
    residuals: resid_disp,
    x_values: x_vals_disp,
    y_values: y_vals_disp,
    residual_x,
    residual_y,
    x_atoms: data.x_atoms,
    y_atoms: data.y_atoms,
    x_unit: data.x_unit,
    y_unit: data.y_unit,
    area_unit,
    interval_lo: x_lo,
    interval_hi: x_hi,
   function_evals: lm.function_evals,
   optimizer_converged: lm.optimizer_converged,
  }
  let sample_n = 201
  let total_pts : Array[CurvePoint] = []
  let comp_pts : Array[Array[CurvePoint]] = []
  for _k in 0..<npeaks {
    comp_pts.push([])
  }
  let cache_fit = r33_model_cache_new(spec, p_fit)
  let bg_pts : Array[CurvePoint] = []
  for s_i in 0..<sample_n {
    let t = s_i.to_double() / (sample_n - 1).to_double()
    let xd = x_lo + (x_hi - x_lo) * t
    let xc = xd * xf
    let peaks_val = r33_model_peaks_value_cached(cache_fit, xc)
    let bg_val = if spec.has_linear {
      p_fit[0] + p_fit[1] * xc
    } else if baseline_kind == "asls" || baseline_kind == "snip" {
      r33_bg_interp(data.ux, bg_fixed, xc)
    } else {
      0.0
    }
    total_pts.push({ x: xd, y: (peaks_val + bg_val) / yf })
    bg_pts.push({ x: xd, y: bg_val / yf })
    for k in 0..<npeaks {
      let cv = r33_model_component_value_cached(cache_fit, k, xc)
      comp_pts[k].push({ x: xd, y: cv / yf })
    }
  }
  let curves : Array[CurveData] = []
  let total_pts_copy : Array[CurvePoint] = []
  for p in total_pts {
    total_pts_copy.push(p)
  }
  let total_segs : Array[CurveSegment] = if total_pts_copy.length() >= 2 {
    [{ points: total_pts_copy }]
  } else {
    []
  }
  curves.push(
    fg_curve_data(
      ctx.cell + ":peakfit:total",
      "总拟合",
      "peakfit",
      fg_palette_color(0),
      "solid",
      false,
      r33_curve_state(total_pts_copy),
      "",
      "x",
      Some(x_lo),
      Some(x_hi),
      data.x_unit,
      data.y_unit,
      total_segs,
      sample_n,
      [],
      "总拟合",
    ),
  )
  for k in 0..<npeaks {
    let pts2 : Array[CurvePoint] = []
    for p in comp_pts[k] {
      pts2.push(p)
    }
    let segs2 : Array[CurveSegment] = if pts2.length() >= 2 {
      [{ points: pts2 }]
    } else {
      []
    }
    let nm = "峰" + (k + 1).to_string()
    curves.push(
      fg_curve_data(
        ctx.cell + ":peakfit:peak:" + k.to_string(),
        nm,
        "peakfit",
        fg_palette_color(k + 1),
        "solid",
        false,
        r33_curve_state(pts2),
        "",
        "x",
        Some(x_lo),
        Some(x_hi),
        data.x_unit,
        data.y_unit,
        segs2,
        sample_n,
        [],
        nm,
      ),
    )
  }
  if baseline_kind != "none" {
    let bg2 : Array[CurvePoint] = []
    for p in bg_pts {
      bg2.push(p)
    }
    let bsegs : Array[CurveSegment] = if bg2.length() >= 2 {
      [{ points: bg2 }]
    } else {
      []
    }
    curves.push(
      fg_curve_data(
        ctx.cell + ":peakfit:bg",
        "背景",
        "peakfit",
        "#64748b",
        "dashed",
        false,
        r33_curve_state(bg2),
        "",
        "x",
        Some(x_lo),
        Some(x_hi),
        data.x_unit,
        data.y_unit,
        bsegs,
        sample_n,
        [],
        "背景",
      ),
    )
  }
  let pts : Array[ChartPoint] = []
  let xr = r2_range_new()
  let yr = r2_range_new()
  for i in 0..<m {
    let xd = data.ux[i] / xf
    let yd = data.uy[i] / yf
    pts.push({
      key: if i < data.keys.length() {
        data.keys[i]
      } else {
        (i + 1).to_string()
      },
      x: VReal(xd),
      y: VReal(yd),
      source: "peakfit",
    })
    r2_range_add(xr, xd)
    r2_range_add(yr, yd)
  }
  for c in curves {
    for seg in c.segments {
      for p in seg.points {
        r2_range_add(xr, p.x)
        r2_range_add(yr, p.y)
      }
    }
  }
  let xmin = r2_range_min(xr)
  let xmax = r2_range_max(xr)
  let ymin = r2_range_min(yr)
  let ymax = r2_range_max(yr)
  let domain_text = "x in " + r2_real_auto(x_lo) + ".." + r2_real_auto(x_hi) +
    (if data.x_unit != "" { " " + data.x_unit } else { "" })
  let chart : ChartData = {
    mode: "formula",
    title: "",
    x_label: "x",
    y_label: "y",
    points: pts,
    skipped_count: data.skipped_points,
    skipped_reason: data.skipped.join("；"),
    x_unit: data.x_unit,
    y_unit: data.y_unit,
    x_expr: "x",
    y_expr: "peakfit",
    selection: "",
    source: "peakfit",
    skipped: data.skipped,
    x_min: xmin,
    x_max: xmax,
    y_min: ymin,
    y_max: ymax,
    chart_kind: "fit",
    x_param: "x",
    domain_lo: Some(x_lo),
    domain_hi: Some(x_hi),
    domain_unit: data.x_unit,
    domain_text,
    can_curve: false,
    curve_reason: "peakfit 图由峰模型与背景生成；请编辑 peakfit 表达式调整模型/初值/背景",
    curves,
    auto_x_min: xmin,
    auto_x_max: xmax,
    auto_y_min: ymin,
    auto_y_max: ymax,
    sampled_window_lo: None,
    sampled_window_hi: None,
    fit: None,
    fitnl: None,
    spectrum: Some(info),
  }
  Ok(VChart(chart))
}

///|
fn r33_prop_array(
  _ctx : Ctx,
  vals : Array[Double],
  atoms : Array[UnitAtom],
  source : String,
) -> Value {
  let f = r33_unit_factor_or1(atoms)
  let items : Array[Value] = []
  for v in vals {
    items.push(r31_value_from_canonical(v * f, atoms, source))
  }
  r31_make_table_value_array(items, [], source)
}

///|
fn r33_prop_peak_vals(
  info : SpectrumFitInfo,
  which : String,
) -> Array[Double] {
  let out : Array[Double] = []
  for p in info.peaks {
    if which == "center" {
      out.push(p.center)
    } else if which == "height" {
      out.push(p.height)
    } else if which == "fwhm" {
      out.push(p.fwhm)
    } else if which == "area" {
      out.push(p.area)
    } else if which == "sigma" {
      match p.sigma {
        Some(v) => out.push(v)
        None => out.push(0.0)
      }
    } else if which == "gamma" {
      match p.gamma {
        Some(v) => out.push(v)
        None => out.push(0.0)
      }
    } else if which == "fwhmse" {
      out.push(0.0)
    }
  }
  out
}

///|
/// R3.3 光谱结果 VChart 属性访问；非光谱图返回 Ok(None) 交给其它属性处理。
fn r33_spectrum_property_opt(
  ctx : Ctx,
  ch : ChartData,
  prop : String,
  span : Span,
) -> Result[Value?, Diagnostic] {
  let info = match ch.spectrum {
    Some(i) => i
    None => return Ok(None)
  }
  if ascii_eq_ci(prop, "chi2") || ascii_eq_ci(prop, "chisquare") {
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
  if ascii_eq_ci(prop, "covavailable") || ascii_eq_ci(prop, "hascov") {
    return Ok(Some(VBool(info.covariance is Some(_))))
  }
  if ascii_eq_ci(prop, "converged") {
    return Ok(Some(VBool(info.optimizer_converged)))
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
          "协方差未计算"
        }
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "光谱拟合结果没有可用协方差：\{why}",
            "不伪造置信区间;检查秩亏/触界/自由度或提供 sigma_y",
          ),
        )
      }
    }
  }
  if ascii_eq_ci(prop, "centers") || ascii_eq_ci(prop, "center") {
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "center"), info.x_atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "heights") || ascii_eq_ci(prop, "height") {
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "height"), info.y_atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "fwhm") || ascii_eq_ci(prop, "fwhms") {
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "fwhm"), info.x_atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "areas") || ascii_eq_ci(prop, "area") {
    let atoms = b_fold_if_dimensionless(
      b_combine_atoms(info.y_atoms, info.x_atoms, 1),
    )
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "area"), atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "sigmas") || ascii_eq_ci(prop, "sigma") {
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "sigma"), info.x_atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "gammas") || ascii_eq_ci(prop, "gamma") {
    return Ok(
      Some(
        r33_prop_array(
          ctx, r33_prop_peak_vals(info, "gamma"), info.x_atoms, ctx.cell,
        ),
      ),
    )
  }
  if ascii_eq_ci(prop, "baseline") || ascii_eq_ci(prop, "bg") {
    return Ok(
      Some(
        r33_prop_array(ctx, info.baseline_values, info.y_atoms, ctx.cell),
      ),
    )
  }
  if ascii_eq_ci(prop, "baselineb0") {
    return Ok(
      Some(
        match info.baseline_b0 {
          Some(v) => r33_prop_scalar(v, info.y_atoms, ctx.cell)
          None => VReal(0.0)
        },
      ),
    )
  }
  if ascii_eq_ci(prop, "baselineb1") {
    let atoms = b_fold_if_dimensionless(
      b_combine_atoms(info.y_atoms, info.x_atoms, -1),
    )
    return Ok(
      Some(
        match info.baseline_b1 {
          Some(v) => r33_prop_scalar(v, atoms, ctx.cell)
          None => VReal(0.0)
        },
      ),
    )
  }
  if ascii_eq_ci(prop, "predicted") || ascii_eq_ci(prop, "pred") {
    return Ok(
      Some(r33_prop_array(ctx, info.predicted, info.y_atoms, ctx.cell)),
    )
  }
  if ascii_eq_ci(prop, "residuals") || ascii_eq_ci(prop, "resid") {
    return Ok(
      Some(r33_prop_array(ctx, info.residuals, info.y_atoms, ctx.cell)),
    )
  }
  if ascii_eq_ci(prop, "x") {
    return Ok(Some(r33_prop_array(ctx, info.x_values, info.x_atoms, ctx.cell)))
  }
  if ascii_eq_ci(prop, "y") {
    return Ok(Some(r33_prop_array(ctx, info.y_values, info.y_atoms, ctx.cell)))
  }
  Ok(None)
}

///|
fn r33_prop_scalar(v : Double, atoms : Array[UnitAtom], source : String) -> Value {
  let f = r33_unit_factor_or1(atoms)
  r31_value_from_canonical(v * f, atoms, source)
}

///|
fn r33_overlap_note(peaks : Array[SpectrumPeakInfo]) -> String {
  let notes : Array[String] = []
  for i in 0..<peaks.length() {
    for j in (i + 1)..<peaks.length() {
      let p = peaks[i]
      let q = peaks[j]
      let sep = d_abs(p.center - q.center)
      let avg = 0.5 * (p.fwhm + q.fwhm)
      if avg > 0.0 && sep < avg {
        let ratio = sep / avg
        notes.push(
          "分辨提示: 峰" + (i + 1).to_string() + "与峰" + (j + 1).to_string() +
          "中心距=" + r2_real_auto(sep) + " 小于平均 FWHM=" +
          r2_real_auto(avg) + "(比值=" + r2_real_auto(ratio) +
          ")，面积/翼部参数强相关，不可分辨时请勿过度解读",
        )
      }
    }
  }
  notes.join("；")
}

// ======================= R3.3.1 数值可靠 Faddeeva/Voigt 内部实现 =======================

///|
fn r33c_recip(b : R33C) -> R33C {
  r33c_div(r33c_make(1.0, 0.0), b)
}

///|
fn r33c_abs(a : R33C) -> Double {
  let ar = d_abs(a.re)
  let ai = d_abs(a.im)
  if ar >= ai {
    if ar == 0.0 {
      0.0
    } else {
      let r = ai / ar
      ar * d_sqrt(1.0 + r * r)
    }
  } else {
    let r = ar / ai
    ai * d_sqrt(1.0 + r * r)
  }
}

///|
fn r33c_finite(a : R33C) -> Bool {
  d_finite(a.re) && d_finite(a.im)
}

///|
priv struct R33Acc {
  mut re : Double
  mut re_c : Double
  mut im : Double
  mut im_c : Double
}

///|
fn r33_acc_new() -> R33Acc {
  { re: 0.0, re_c: 0.0, im: 0.0, im_c: 0.0 }
}

///|
/// Neumaier 补偿求和，抑制振荡级数/求积中的消去误差。
fn r33_acc_add(acc : R33Acc, x : Double, y : Double) -> Unit {
  let t = acc.re + x
  if d_abs(acc.re) >= d_abs(x) {
    acc.re_c = acc.re_c + (acc.re - t) + x
  } else {
    acc.re_c = acc.re_c + (x - t) + acc.re
  }
  acc.re = t
  let t2 = acc.im + y
  if d_abs(acc.im) >= d_abs(y) {
    acc.im_c = acc.im_c + (acc.im - t2) + y
  } else {
    acc.im_c = acc.im_c + (y - t2) + acc.im
  }
  acc.im = t2
}

///|
fn r33_acc_value(acc : R33Acc) -> R33C {
  r33c_make(acc.re + acc.re_c, acc.im + acc.im_c)
}

///|
/// Weideman (1994) N=48 有理逼近系数：由标准 DFT 公式在模块初始化时生成一次。
fn r33_weideman_coeffs() -> Array[Double] {
  let n = 48
  let m = 2 * n
  let m2 = 2 * m
  let pi = 3.14159265358979323846
  let l = d_sqrt(n.to_double() / d_sqrt(2.0))
  let vals = Array::make(m2, 0.0)
  for j in 0..<m2 {
    let orig = (j + m2 / 2) % m2
    if orig != 0 {
      let k = orig - m
      let theta = k.to_double() * pi / m.to_double()
      let t = l * trig_tan(theta / 2.0)
      vals[j] = d_exp(-t * t) * (l * l + t * t)
    }
  }
  let real_x = Array::make(n + 1, 0.0)
  for q in 1..=n {
    let acc = r33_acc_new()
    let step = 2.0 * pi * q.to_double() / m2.to_double()
    for j in 0..<m2 {
      let v = vals[j] * trig_cos(step * j.to_double())
      r33_acc_add(acc, v, 0.0)
    }
    real_x[q] = r33_acc_value(acc).re / m2.to_double()
  }
  let out = Array::make(n, 0.0)
  for i in 0..<n {
    out[i] = real_x[n - i]
  }
  out
}

///|
let r33_weideman_l : Double = 5.825901260487881

///|
/// Weideman (1994) N=48 系数（标准 DFT 公式生成；高阶在前，供 Horner）。
let r33_weideman_a : Array[Double] = [
  -3.700743415417188e-17, -7.305941514384091e-17, 8.951670062036048e-17,
  1.8853033464533617e-16, -4.110933237340871e-18, -4.3590644806311245e-17,
  3.603318391684788e-16, 7.179781559660579e-16, -1.8994950371716575e-15,
  -5.200624015131192e-15, 9.522578304958686e-15, 4.246807543144593e-14,
  -3.2035474037011665e-14, -3.228697768268818e-13, -9.655312886833848e-14,
  2.2154937936113918e-12, 3.4253340904418414e-12, -1.1935403420178748e-11,
  -4.386604187321464e-11, 2.1621908514361667e-11, 3.8794221222007493e-10,
  5.77529054143166e-10, -2.0156598957283343e-09, -9.596254688594293e-09,
  -6.386809894042659e-09, 6.92700063937157e-08, 2.6549492006623034e-07,
  1.949433747653424e-07, -1.94456577894022e-06, -9.47563824045562e-06,
  -1.9054461619059646e-05, 1.7506316371105073e-05, 0.0003078691364088904,
  0.0014864991251956553, 0.005125813548225692, 0.014546837792237569,
  0.0358613699833767, 0.07895589553470007, 0.15786330443380472,
  0.289799890796048, 0.49225702391399057, 0.7780624191484228,
  1.149220464539778, 1.5913084691178006, 2.070759971674292,
  2.5370484874446904, 2.9304498956237564, 3.194064589395071,
]

///|
/// 16 点 Gauss–Legendre 节点与权重(标准表，用于内部 Fourier 积分交叉验证)。
let r33_gl16_x : Array[Double] = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318,
  -0.755404408355003, -0.6178762444026438, -0.45801677765722737,
  -0.2816035507792589, -0.09501250983763744, 0.09501250983763744,
  0.2816035507792589, 0.45801677765722737, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326,
  0.9894009349916499,
]

///|
let r33_gl16_w : Array[Double] = [
  0.027152459411754176, 0.062253523938647456, 0.0951585116824926,
  0.12462897125553407, 0.1495959888165767, 0.16915651939500265,
  0.18260341504492364, 0.18945061045506864, 0.18945061045506864,
  0.18260341504492364, 0.16915651939500265, 0.1495959888165767,
  0.12462897125553407, 0.0951585116824926, 0.062253523938647456,
  0.027152459411754176,
]

///|
fn r33_build_quad_nodes() -> Array[Double] {
  let nsub = 32
  let npts = 16
  let h = 16.0 / nsub.to_double()
  let out = Array::make(nsub * npts, 0.0)
  let mut idx = 0
  for sub in 0..<nsub {
    let a = sub.to_double() * h
    let mid = a + 0.5 * h
    let half = 0.5 * h
    for j in 0..<npts {
      out[idx] = mid + half * r33_gl16_x[j]
      idx += 1
    }
  }
  out
}

///|
fn r33_build_quad_weights() -> Array[Double] {
  let nsub = 32
  let npts = 16
  let h = 16.0 / nsub.to_double()
  let pi = 3.14159265358979323846
  let inv_sqrtpi = 1.0 / d_sqrt(pi)
  let out = Array::make(nsub * npts, 0.0)
  let mut idx = 0
  for sub in 0..<nsub {
    let a = sub.to_double() * h
    let mid = a + 0.5 * h
    let half = 0.5 * h
    for j in 0..<npts {
      let t = mid + half * r33_gl16_x[j]
      out[idx] = half * r33_gl16_w[j] * d_exp(-t * t / 4.0) * inv_sqrtpi
      idx += 1
    }
  }
  out
}

///|
let r33_quad_t : Array[Double] = r33_build_quad_nodes()

///|
let r33_quad_w : Array[Double] = r33_build_quad_weights()

///|
/// Fourier 积分表示（区域 B 内部交叉验证工具）：
/// Re w=1/√π∫e^{-t²/4-yt}cos(xt)dt, Im w=1/√π∫e^{-t²/4-yt}sin(xt)dt。
fn r33_faddeeva_integral_eval(z : R33C) -> R33C {
  if !r33c_finite(z) || z.im < 0.0 {
    let nan = d_sqrt(-1.0)
    return r33c_make(nan, nan)
  }
  let x = z.re
  let y = z.im
  let n = r33_quad_t.length()
  let acc = r33_acc_new()
  for idx in 0..<n {
    let t = r33_quad_t[idx]
    let wt = r33_quad_w[idx] * d_exp(-y * t)
    let ang = x * t
    r33_acc_add(acc, wt * trig_cos(ang), wt * trig_sin(ang))
  }
  r33_acc_value(acc)
}

///|
/// Weideman 有理逼近（区域 B 生产实现）。
fn r33_faddeeva_weideman_eval(z : R33C) -> R33C {
  let l = r33_weideman_l
  let den = r33c_make(l + z.im, -z.re) // L - i z
  let num = r33c_make(l - z.im, z.re)  // L + i z
  let big_z = r33c_div(num, den)
  let a = r33_weideman_a
  let mut p = r33c_make(a[0], 0.0)
  for i in 1..<a.length() {
    p = r33c_add(r33c_mul(p, big_z), r33c_make(a[i], 0.0))
  }
  let den2 = r33c_mul(den, den)
  let term1 = r33c_scale(r33c_div(p, den2), 2.0)
  let term2 = r33c_scale(r33c_recip(den), 1.0 / d_sqrt(3.14159265358979323846))
  r33c_add(term1, term2)
}

///|
priv struct R33SeriesRes {
  w : R33C
  iterations : Int32
  converged : Bool
}

///|
/// 区域 A 幂级数：w(z)=Σa_n z^n，a0=1, a1=2i/√π, a_{n+2}=-2a_n/(n+2)。
/// 奇偶两支分别递推，两个序列同时满足终止条件后用补偿求和合并。
fn r33_faddeeva_series_eval(z : R33C) -> R33SeriesRes {
  let pi = 3.14159265358979323846
  let inv_sqrtpi = 1.0 / d_sqrt(pi)
  let z2 = r33c_mul(z, z)
  let fac = r33c_scale(z2, -2.0)
  let acc = r33_acc_new()
  let mut t_even = r33c_make(1.0, 0.0)
  let mut t_odd = r33c_make(-2.0 * inv_sqrtpi * z.im, 2.0 * inv_sqrtpi * z.re)
  r33_acc_add(acc, t_even.re, t_even.im)
  r33_acc_add(acc, t_odd.re, t_odd.im)
  let mut converged = false
  let mut iters = 0
  for m in 0..<200 {
    let n_even = (2 * (m + 1)).to_double()
    let n_odd = (2 * (m + 1) + 1).to_double()
    let next_even = r33c_scale(r33c_mul(t_even, fac), 1.0 / n_even)
    let next_odd = r33c_scale(r33c_mul(t_odd, fac), 1.0 / n_odd)
    let cur = r33_acc_value(acc)
    let scale = r33c_abs(cur) + 1.0e-300
    if r33c_abs(next_even) <= 1.0e-17 * scale &&
      r33c_abs(next_odd) <= 1.0e-17 * scale {
      converged = true
      iters = m + 1
      break
    }
    t_even = next_even
    t_odd = next_odd
    r33_acc_add(acc, t_even.re, t_even.im)
    r33_acc_add(acc, t_odd.re, t_odd.im)
    iters = m + 1
  }
  { w: r33_acc_value(acc), iterations: iters, converged }
}

///|
priv struct R33AsymRes {
  w : R33C
  wp : R33C
  iterations : Int32
  converged : Bool
  truncated : Bool
}

///|
/// 区域 C 渐近展开（值与导数同用一套递推项）：
/// w ~ i/(√π z) Σ T_n, w' ~ -i/(√π z²) Σ (2n+1) T_n,
/// T0=1, T_{n+1}=T_n (2n+1)/(2z²)。
fn r33_faddeeva_asym_both(z : R33C) -> R33AsymRes {
  let pi = 3.14159265358979323846
  let inv_sqrtpi = 1.0 / d_sqrt(pi)
  let inv_z = r33c_recip(z)
  let inv_z2 = r33c_mul(inv_z, inv_z)
  let inv_2z2 = r33c_scale(inv_z2, 0.5)
  let acc_s = r33_acc_new()
  let acc_d = r33_acc_new()
  r33_acc_add(acc_s, 1.0, 0.0)
  r33_acc_add(acc_d, 1.0, 0.0)
  let mut term = r33c_make(1.0, 0.0)
  let mut converged = false
  let mut truncated = false
  let mut iters = 0
  let mut n = 0
  while n < 500 {
    let factor = (2 * n + 1).to_double()
    let next = r33c_scale(r33c_mul(term, inv_2z2), factor)
    if !r33c_finite(next) {
      truncated = true
      break
    }
    let tn_abs = r33c_abs(next)
    let t_abs = r33c_abs(term)
    let s_val = r33_acc_value(acc_s)
    if tn_abs <= 1.0e-17 * (r33c_abs(s_val) + 1.0e-300) {
      converged = true
      iters = n + 1
      break
    }
    if tn_abs >= t_abs {
      converged = true
      truncated = true
      iters = n + 1
      break
    }
    term = next
    n += 1
    r33_acc_add(acc_s, term.re, term.im)
    let wgt = (2 * n + 1).to_double()
    r33_acc_add(acc_d, term.re * wgt, term.im * wgt)
    iters = n
  }
  if n >= 500 {
    truncated = true
  }
  let i_over = r33c_make(0.0, inv_sqrtpi)
  let minus_i_over = r33c_make(0.0, -inv_sqrtpi)
  let s_val = r33_acc_value(acc_s)
  let d_val = r33_acc_value(acc_d)
  let w = r33c_mul(i_over, r33c_mul(s_val, inv_z))
  let wp = r33c_mul(minus_i_over, r33c_mul(d_val, inv_z2))
  { w, wp, iterations: iters, converged, truncated }
}

///|
priv struct R33FaddeevaRes {
  w : R33C
  wp : R33C
  region : Int32
  iterations : Int32
  converged : Bool
  truncated : Bool
}

///|
fn r33_faddeeva_eval(z : R33C) -> R33FaddeevaRes {
  let nan = d_sqrt(-1.0)
  if !r33c_finite(z) || z.im < 0.0 {
    let nv = r33c_make(nan, nan)
    return {
      w: nv, wp: nv, region: 0, iterations: 0, converged: false, truncated: false,
    }
  }
  let neg = z.re < 0.0
  let x = if neg { -z.re } else { z.re }
  let y = z.im
  let zpos = r33c_make(x, y)
  let az = r33c_abs(zpos)
  let mut w = r33c_make(nan, nan)
  let mut wp = r33c_make(nan, nan)
  let mut region = 0
  let mut iterations = 0
  let mut converged = false
  let mut truncated = false
  if az <= 1.5 {
    region = 1
    let s = r33_faddeeva_series_eval(zpos)
    w = s.w
    iterations = s.iterations
    converged = s.converged
    if y == 0.0 {
      w.re = d_exp(-x * x)
    }
    wp = r33c_faddeeva_deriv(zpos, w)
  } else if az < 10.0 {
    region = 2
    w = r33_faddeeva_weideman_eval(zpos)
    iterations = 1
    if y == 0.0 {
      w.re = d_exp(-x * x)
    } else if x >= 4.0 && y <= 1.0e-7 {
      // Taylor about x via w' = -2x w + 2i/sqrt(pi).
      // Recover the Gaussian and linear wing separately, avoiding cancellation
      // in Re of the rational approximation. Retain the quadratic term.
      let axis = r33_faddeeva_weideman_eval(r33c_make(x, 0.0))
      let slope = 2.0 * x * axis.im - 1.1283791670955126
      w.re = d_exp(-x * x) * (1.0 + (1.0 - 2.0 * x * x) * y * y) + y * slope
    }
    converged = r33c_finite(w)
    wp = r33c_faddeeva_deriv(zpos, w)
  } else {
    region = 3
    let a = r33_faddeeva_asym_both(zpos)
    w = a.w
    wp = a.wp
    iterations = a.iterations
    converged = a.converged
    truncated = a.truncated
    if y == 0.0 {
      w.re = d_exp(-x * x)
    }
  }
  if neg {
    w.im = -w.im
    wp.re = -wp.re
  }
  { w, wp, region, iterations, converged, truncated }
}

///|
fn r33_faddeeva_both(z : R33C) -> (R33C, R33C) {
  let r = r33_faddeeva_eval(z)
  (r.w, r.wp)
}

///|
priv struct R33VoigtNorm {
  g0 : Double
  dg0_dsigma : Double
  dg0_dgamma : Double
  inv_ss : Double
}

///|
/// 预计算 Voigt 峰归一化分母 Re[w(z0)] 及其对 σ、γ 的偏导。
fn r33_voigt_norm(sigma : Double, gamma : Double) -> R33VoigtNorm {
  let sqrt2 = 1.4142135623730951
  let inv_ss = 1.0 / (sigma * sqrt2)
  let z0 = r33c_make(0.0, gamma * inv_ss)
  let (w0, wp0) = r33_faddeeva_both(z0)
  let g0 = if w0.re > 1.0e-300 { w0.re } else { 1.0e-300 }
  let dg0_dsigma = wp0.im * z0.im / sigma
  let dg0_dgamma = -wp0.im * inv_ss
  {
    g0,
    dg0_dsigma,
    dg0_dgamma,
    inv_ss,
  }
}

///|
fn r33_voigt_shape_norm(
  dx : Double,
  sigma : Double,
  gamma : Double,
  norm : R33VoigtNorm,
) -> R33VoigtVal {
  let inv_ss = norm.inv_ss
  let z = r33c_make(dx * inv_ss, gamma * inv_ss)
  let (w, wp) = r33_faddeeva_both(z)
  let g0 = norm.g0
  let g = w.re
  let dg_dx = wp.re * inv_ss
  let dg_dsigma = -(wp.re * z.re - wp.im * z.im) / sigma
  let dg_dgamma = -wp.im * inv_ss
  let ratio = g / g0
  let ratio2 = ratio / g0
  let shape = ratio
  let dshape_dx = dg_dx / g0
  let dshape_dsigma = dg_dsigma / g0 - ratio2 * norm.dg0_dsigma
  let dshape_dgamma = dg_dgamma / g0 - ratio2 * norm.dg0_dgamma
  { shape, dshape_dx, dshape_dsigma, dshape_dgamma }
}

///|
/// 仅求 Voigt 归一化峰形值（用于残差/曲线/chi2，避免微分开销）。
fn r33_voigt_shape_value_norm(
  dx : Double,
  gamma : Double,
  inv_ss : Double,
  g0 : Double,
) -> Double {
  let z = r33c_make(dx * inv_ss, gamma * inv_ss)
  let w = r33_faddeeva(z)
  w.re / g0
}
// ======================= 模型求值缓存（R3.3.1 性能与数值稳定） =======================

///|
priv struct R33ModelCache {
  spec : R33ModelSpec
  p : Array[Double]
  voigt_g0 : Array[Double]
  voigt_inv_ss : Array[Double]
  voigt_dg0_ds : Array[Double]
  voigt_dg0_dg : Array[Double]
  voigt_ok : Array[Bool]
}

///|
fn r33_model_cache_new(spec : R33ModelSpec, p : Array[Double]) -> R33ModelCache {
  let n = spec.npeaks
  let g0s = Array::make(n, 1.0)
  let invss = Array::make(n, 1.0)
  let dgs = Array::make(n, 0.0)
  let dgg = Array::make(n, 0.0)
  let ok = Array::make(n, false)
  if spec.kind == "voigt" {
    let stride = r33_model_stride(spec)
    let off = r33_model_base(spec)
    for k in 0..<n {
      let b = off + k * stride
      let s = p[b + 2]
      let g = p[b + 3]
      if s > 0.0 && g > 0.0 && d_finite(s) && d_finite(g) {
        let norm = r33_voigt_norm(s, g)
        g0s[k] = norm.g0
        invss[k] = norm.inv_ss
        dgs[k] = norm.dg0_dsigma
        dgg[k] = norm.dg0_dgamma
        ok[k] = true
      }
    }
  }
  {
    spec,
    p,
    voigt_g0: g0s,
    voigt_inv_ss: invss,
    voigt_dg0_ds: dgs,
    voigt_dg0_dg: dgg,
    voigt_ok: ok,
  }
}

///|
fn r33_model_eval_value_cached(cache : R33ModelCache, x : Double) -> Double {
  let spec = cache.spec
  let p = cache.p
  let npar = spec.npar
  let mut val = 0.0
  if spec.has_linear && npar >= 2 {
    val = val + p[0] + p[1] * x
  }
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    if spec.kind == "gaussian" {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      if s > 0.0 && d_finite(s) {
        let u = (x - c) / s
        val = val + h * d_exp(-0.5 * u * u)
      }
    } else if spec.kind == "lorentzian" {
      let c = p[b]
      let h = p[b + 1]
      let g = p[b + 2]
      if g > 0.0 && d_finite(g) {
        let u = (x - c) / g
        val = val + h / (1.0 + u * u)
      }
    } else if cache.voigt_ok[k] {
      let c = p[b]
      let h = p[b + 1]
      let g = p[b + 3]
      val = val +
        h *
        r33_voigt_shape_value_norm(
          x - c, g, cache.voigt_inv_ss[k], cache.voigt_g0[k],
        )
    }
  }
  val
}

///|
fn r33_model_eval_pd_into(
  cache : R33ModelCache,
  x : Double,
  d : Array[Double],
) -> Double {
  let spec = cache.spec
  let p = cache.p
  let npar = spec.npar
  let mut val = 0.0
  if spec.has_linear && npar >= 2 {
    val = val + p[0] + p[1] * x
    d[0] = 1.0
    d[1] = x
  }
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  for k in 0..<spec.npeaks {
    let b = off + k * stride
    if spec.kind == "gaussian" {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      if !(s > 0.0) || !d_finite(s) {
        continue
      }
      let u = (x - c) / s
      let sh = d_exp(-0.5 * u * u)
      val = val + h * sh
      d[b + 1] = d[b + 1] + sh
      d[b] = d[b] + h * sh * u / s
      d[b + 2] = d[b + 2] + h * sh * u * u / s
    } else if spec.kind == "lorentzian" {
      let c = p[b]
      let h = p[b + 1]
      let g = p[b + 2]
      if !(g > 0.0) || !d_finite(g) {
        continue
      }
      let u = (x - c) / g
      let den = 1.0 + u * u
      let sh = 1.0 / den
      val = val + h * sh
      let den2 = den * den
      d[b + 1] = d[b + 1] + sh
      d[b] = d[b] + h * (2.0 * u) / (g * den2)
      d[b + 2] = d[b + 2] + h * (2.0 * u * u) / (g * den2)
    } else if cache.voigt_ok[k] {
      let c = p[b]
      let h = p[b + 1]
      let s = p[b + 2]
      let g = p[b + 3]
      let inv_ss = cache.voigt_inv_ss[k]
      let z = r33c_make((x - c) * inv_ss, g * inv_ss)
      let (w, wp) = r33_faddeeva_both(z)
      let g0 = cache.voigt_g0[k]
      let gv = w.re
      let shape = gv / g0
      val = val + h * shape
      d[b + 1] = d[b + 1] + shape
      let dg_dx = wp.re * inv_ss
      let dg_dsigma = -(wp.re * z.re - wp.im * z.im) / s
      let dg_dgamma = -wp.im * inv_ss
      let ratio2 = shape / g0
      let dshape_dx = dg_dx / g0
      let dshape_dsigma = dg_dsigma / g0 - ratio2 * cache.voigt_dg0_ds[k]
      let dshape_dgamma = dg_dgamma / g0 - ratio2 * cache.voigt_dg0_dg[k]
      d[b] = d[b] - h * dshape_dx
      d[b + 2] = d[b + 2] + h * dshape_dsigma
      d[b + 3] = d[b + 3] + h * dshape_dgamma
    }
  }
  val
}

///|
fn r33_model_component_value_cached(
  cache : R33ModelCache,
  k : Int32,
  x : Double,
) -> Double {
  let spec = cache.spec
  let p = cache.p
  let stride = r33_model_stride(spec)
  let off = r33_model_base(spec)
  let b = off + k * stride
  if spec.kind == "gaussian" {
    let c = p[b]
    let h = p[b + 1]
    let s = p[b + 2]
    if !(s > 0.0) {
      return 0.0
    }
    let u = (x - c) / s
    h * d_exp(-0.5 * u * u)
  } else if spec.kind == "lorentzian" {
    let c = p[b]
    let h = p[b + 1]
    let g = p[b + 2]
    if !(g > 0.0) {
      return 0.0
    }
    let u = (x - c) / g
    h / (1.0 + u * u)
  } else if cache.voigt_ok[k] {
    let c = p[b]
    let h = p[b + 1]
    let g = p[b + 3]
    h *
    r33_voigt_shape_value_norm(
      x - c, g, cache.voigt_inv_ss[k], cache.voigt_g0[k],
    )
  } else {
    0.0
  }
}

///|
fn r33_model_peaks_value_cached(cache : R33ModelCache, x : Double) -> Double {
  let spec = cache.spec
  let mut sum = 0.0
  for k in 0..<spec.npeaks {
    sum = sum + r33_model_component_value_cached(cache, k, x)
  }
  sum
}///|
/// 协方差数值有效性：有限、对称、对角非负、半正定(带相对容差 Cholesky)。
fn r33_cov_numerically_valid(c : Array[Array[Double]]) -> Bool {
  let n = c.length()
  if n == 0 {
    return true
  }
  let mut maxdiag = 0.0
  for i in 0..<n {
    if c[i].length() != n {
      return false
    }
    for j in 0..<n {
      let v = c[i][j]
      if !d_finite(v) {
        return false
      }
      if d_abs(v - c[j][i]) > 1.0e-12 * (1.0 + d_abs(v) + d_abs(c[j][i])) {
        return false
      }
    }
    if c[i][i] < 0.0 || !d_finite(c[i][i]) {
      return false
    }
    if c[i][i] > maxdiag {
      maxdiag = c[i][i]
    }
  }
  let l : Array[Array[Double]] = []
  for _ in 0..<n {
    l.push(Array::make(n, 0.0))
  }
  let tol = 1.0e-10 * (if maxdiag > 0.0 { maxdiag } else { 1.0 })
  for i in 0..<n {
    for j in 0..=i {
      let mut sum = c[i][j]
      for k in 0..<j {
        sum = sum - l[i][k] * l[j][k]
      }
      if i == j {
        if sum < -tol {
          return false
        }
        l[i][j] = if sum > 0.0 { d_sqrt(sum) } else { 0.0 }
      } else if l[j][j] > 0.0 {
        l[i][j] = sum / l[j][j]
      }
    }
  }
  true
}