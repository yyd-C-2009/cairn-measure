// R4.1 函数对象/约束/捕获性能基准(native release;输出 JSONL)。
// 与 scripts/bench-r41.mjs 使用相同负载、预热与迭代口径。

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
  cells : Array[String],
  warmup : Int32,
  iters : Int32,
) -> Unit raise {
  let req = build_req(cells)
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
  let sd = (ss / n.to_double()).sqrt()
  println(
    "{\"name\":\"" +
    name +
    "\",\"iterations\":" +
    iters.to_string() +
    ",\"warmup\":" +
    warmup.to_string() +
    ",\"median_ms\":" +
    quantile(sorted, 0.5).to_string() +
    ",\"p25_ms\":" +
    quantile(sorted, 0.25).to_string() +
    ",\"p75_ms\":" +
    quantile(sorted, 0.75).to_string() +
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
  let workloads : Array[(String, Array[String], Int32, Int32)] = [
    ("parse_only_empty", ["# baseline"], 5, 30),
    ("define_unconstrained", ["sq[x] := x^2"], 5, 30),
    ("call_unconstrained_10000", ["sq[x] := x^2", "r = each[sq[i], i, 10000]"], 5, 25),
    (
      "call_typed_10000",
      ["sqr[x: Real] := x^2", "r = each[sqr[i*1.0], i, 10000]"],
      5,
      25,
    ),
    (
      "call_unit_10000",
      [
        "speed[v: Measure[m/s]] := v",
        "m = 3 ± 0.1 m/s",
        "r = each[speed[m], i, 10000]",
      ],
      5,
      15,
    ),
    (
      "call_const_range_10000",
      [
        "bounded[v: Measure[m/s] in [0,100]] := v",
        "m = 3 ± 0.1 m/s",
        "r = each[bounded[m], i, 10000]",
      ],
      5,
      15,
    ),
    (
      "call_dynamic_range_10000",
      ["R = 20000", "f[x in [0,R]] := x", "r = each[f[i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_predicate_10000",
      ["Positive[x] := x > 0", "f[x in Positive] := x", "r = each[f[i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_joint_10000",
      ["f[x; x > 0] := x", "r = each[f[i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_dynamic_dep_10000",
      ["a = 3", "f[x] := a*x", "r = each[f[i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_captured_dep_10000",
      ["a = 3", "f[x] := $a*x", "r = each[f[i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_higher_order_10000",
      ["sq[x] := x*x", "apply[f,x] := f[x]", "r = each[apply[sq,i], i, 10000]"],
      5,
      25,
    ),
    (
      "call_measure_5000",
      ["sq[x] := x*x", "m = 3 ± 0.1 m", "r = each[sq[m], i, 5000]"],
      5,
      15,
    ),
    (
      "large_list_pass_5000",
      ["arr = each[i, i, 5000]", "first[a: List] := a", "r = first[arr]"],
      5,
      15,
    ),
    (
      "large_list_freeze_5000",
      ["arr = each[i, i, 5000]", "get[] := $arr", "r = get[]"],
      5,
      15,
    ),
    (
      "large_dict_freeze",
      [
        "d = {\"a\":1,\"b\":2,\"c\":3,\"d\":4,\"e\":5,\"f\":6,\"g\":7,\"h\":8}",
        "get[] := $d",
        "r = get[]",
      ],
      5,
      20,
    ),
    ("plot_sampling_5", ["f[x] := x^2", "p = plot[f[t], t in 0..5]"], 5, 20),
    ("old_int_ops_10000", ["a = each[i^2 + 2*i - 3, i, 10000]"], 5, 20),
    (
      "old_float_ops_10000",
      ["b = each[(i * 0.5 + 1.25) * 2.0 - 0.5, i, 10000]"],
      5,
      20,
    ),
    (
      "old_array_ops_10000",
      ["a = each[i, i, 10000]", "b = a + 1", "c = b * 2"],
      5,
      15,
    ),
    (
      "old_measure_single_10000",
      ["m = 3 ± 0.1 m", "r = each[m*2 + m - m, i, 10000]"],
      5,
      12,
    ),
    (
      "old_unit_convert_9000",
      ["b = each[1 cm + 1 m, i, 9000]"],
      5,
      15,
    ),
    (
      "old_trapz_10000",
      [
        "xs = each[i, i, 10000]",
        "ys = each[i * 0.001 + (0 ± 0.0001), i, 10000]",
        "area = trapz[xs, ys]",
      ],
      3,
      5,
    ),
    (
      "old_fitnl_typical",
      [
        "F[t] := A*exp[-k*t]+B",
        "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s, 6 s, 7 s, 8 s, 9 s, 10 s}",
        "kt = 0.4 s^-1",
        "y = 3*exp[-kt*t]+2",
        "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]",
      ],
      5,
      20,
    ),
  ]
  for wl in workloads {
    let (name, cells, warmup, iters) = wl
    run_bench(name, cells, warmup, iters) catch {
      e => println("ERR \{name}: \{e}")
    }
  }
}
