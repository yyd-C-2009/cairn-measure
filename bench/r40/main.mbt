// R4.0 数据对象/native 基准(可重复运行;输出 JSON 行)。
// 运行:moon build --target native bench/r40 后执行产物,或 moon run --target native bench/r40。
// 与 scripts/bench-r40.mjs(JS 内核)使用相同负载定义与统计口径(中位数/四分位/极值)。

///|
fn bj_escape(s : String) -> String {
  let b = StringBuilder()
  for ch in s {
    match ch {
      '\\' => b.write_string("\\\\")
      '"' => b.write_string("\\\"")
      '\n' => b.write_string("\\n")
      '\r' => b.write_string("\\r")
      '\t' => b.write_string("\\t")
      c => b.write_char(c)
    }
  }
  b.to_string()
}

///|
fn build_req(cells : Array[String]) -> String {
  let b = StringBuilder()
  b.write_string("{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[")
  for i, s in cells {
    if i > 0 {
      b.write_string(",")
    }
    b.write_string("{\"id\":\"c")
    b.write_string(i.to_string())
    b.write_string("\",\"source\":\"")
    b.write_string(bj_escape(s))
    b.write_string("\"}")
  }
  b.write_string("]}")
  b.to_string()
}

///|
fn quantile(sorted : Array[Double], q : Double) -> Double {
  let n = sorted.length()
  if n == 0 {
    return 0.0
  }
  let pos = (n - 1).to_double() * q
  let lo = pos.to_int()
  let hi = (pos + 0.999999999999).to_int()
  if lo == hi {
    sorted[lo]
  } else {
    sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo.to_double())
  }
}

///|
fn run_bench(
  name : String,
  req : String,
  warmup : Int32,
  iters : Int32,
) -> Unit raise {
  let mut sink = 0
  for _i in 0..<warmup {
    sink += @protocol.handle_request(req).length()
  }
  let samples : Array[Double] = []
  for _i in 0..<iters {
    let t0 = @bench.monotonic_clock_start()
    let resp = @protocol.handle_request(req)
    let us = @bench.monotonic_clock_end(t0)
    sink += resp.length()
    samples.push(us / 1000.0)
  }
  let sorted = samples.copy()
  sorted.sort()
  let n = sorted.length()
  let mut sum = 0.0
  for s in samples {
    sum = sum + s
  }
  let mean = sum / n.to_double()
  let mut ss = 0.0
  for s in samples {
    let d = s - mean
    ss = ss + d * d
  }
  let variance = ss / n.to_double()
  let sd = variance.sqrt()
  let med = quantile(sorted, 0.5)
  let p25 = quantile(sorted, 0.25)
  let p75 = quantile(sorted, 0.75)
  println(
    "{\"name\":\"" +
    name +
    "\",\"iterations\":" +
    iters.to_string() +
    ",\"warmup\":" +
    warmup.to_string() +
    ",\"median_ms\":" +
    med.to_string() +
    ",\"p25_ms\":" +
    p25.to_string() +
    ",\"p75_ms\":" +
    p75.to_string() +
    ",\"mean_ms\":" +
    mean.to_string() +
    ",\"sd_ms\":" +
    sd.to_string() +
    ",\"min_ms\":" +
    sorted[0].to_string() +
    ",\"max_ms\":" +
    sorted[n - 1].to_string() +
    ",\"sink\":" +
    sink.to_string() +
    "}",
  )
}

///|
fn main {
  let int_req = build_req(["a = each[i^2 + 2*i - 3, i, 10000]"])
  let float_req = build_req(["b = each[(i * 0.5 + 1.25) * 2.0 - 0.5, i, 10000]"])
  let m1_req = build_req(["m = 3 ± 0.1 m", "r = each[m*2 + m - m, i, 10000]"])
  let m2_req = build_req([
    "m = 3 ± 0.1 m",
    "n = 4 ± 0.2 s",
    "r = each[(m + m) * (n + n), i, 10000]",
  ])
  let arr_req = build_req(["a = each[i, i, 10000]", "b = a + 1", "c = b * 2"])
  let trapz_req = build_req([
    "xs = each[i, i, 10000]",
    "ys = each[i * 0.001 + (0 ± 0.0001), i, 10000]",
    "area = trapz[xs, ys]",
  ])
  let unit_req = build_req(["a = {1 m}", "b = each[1 cm, i, 9000]", "c = a + b"])
  let fit_req = build_req([
    "F[t] := A*exp[-k*t]+B",
    "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s, 6 s, 7 s, 8 s, 9 s, 10 s}",
    "kt = 0.4 s^-1",
    "y = 3*exp[-kt*t]+2",
    "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
    "r.A",
    "r.k",
    "r.B",
    "r.se",
    "r.cov",
  ])
  run_bench("int_ops_10000", int_req, 5, 25) catch {
    e => println("ERR int: \{e}")
  }
  run_bench("float_ops_10000", float_req, 5, 25) catch {
    e => println("ERR float: \{e}")
  }
  run_bench("measure_single_10000", m1_req, 5, 15) catch {
    e => println("ERR m1: \{e}")
  }
  run_bench("measure_multi_10000", m2_req, 5, 15) catch {
    e => println("ERR m2: \{e}")
  }
  run_bench("array_ops_10000", arr_req, 5, 15) catch {
    e => println("ERR arr: \{e}")
  }
  run_bench("trapz_10000", trapz_req, 3, 7) catch {
    e => println("ERR trapz: \{e}")
  }
  run_bench("unit_convert_9000", unit_req, 5, 15) catch {
    e => println("ERR unit: \{e}")
  }
  run_bench("fitnl_typical", fit_req, 5, 25) catch {
    e => println("ERR fit: \{e}")
  }
}
