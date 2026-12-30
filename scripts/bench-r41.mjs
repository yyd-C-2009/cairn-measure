#!/usr/bin/env node
// R4.1 函数对象/约束/捕获性能基准(JS 内核;与 bench/r41/main.mbt 同负载同口径)
// 用法: node --expose-gc scripts/bench-r41.mjs [kernel.js 路径] [输出 JSON 路径]
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const kernelArg = process.argv[2] || path.join(root, "src", "web", "js", "kernel.js");
const outArg = process.argv[3] || "";
require(path.resolve(kernelArg));
const api = globalThis.CairnMeasure;
if (!api) {
  console.error("kernel 未暴露 CairnMeasure:", kernelArg);
  process.exit(2);
}

function cellsOf(sources) { return sources.map((source, i) => ({ id: "c" + i, source })); }
function runReq(req) { return JSON.parse(api.runCells(JSON.stringify(req))); }
function runCells(sources) { return runReq({ op: "run", language: "0.1", cells: cellsOf(sources) }); }

const workloads = [
  { name: "parse_only_empty", desc: "解析空/注释文档基线", warmup: 5, iterations: 30, cells: ["# baseline"] },
  { name: "define_unconstrained", desc: "定义无约束函数", warmup: 5, iterations: 30, cells: ["sq[x] := x^2"] },
  { name: "call_unconstrained_10000", desc: "无约束函数 10000 次调用", warmup: 5, iterations: 25, cells: ["sq[x] := x^2", "r = each[sq[i], i, 10000]"] },
  { name: "call_typed_10000", desc: "Real 类型检查 10000 次调用", warmup: 5, iterations: 25, cells: ["sqr[x: Real] := x^2", "r = each[sqr[i*1.0], i, 10000]"] },
  { name: "call_unit_10000", desc: "Measure[m/s] 量纲检查 10000 次调用", warmup: 5, iterations: 15, cells: ["speed[v: Measure[m/s]] := v", "m = 3 ± 0.1 m/s", "r = each[speed[m], i, 10000]"] },
  { name: "call_const_range_10000", desc: "常量区间检查 10000 次调用", warmup: 5, iterations: 15, cells: ["bounded[v: Measure[m/s] in [0,100]] := v", "m = 3 ± 0.1 m/s", "r = each[bounded[m], i, 10000]"] },
  { name: "call_dynamic_range_10000", desc: "动态区间端点 10000 次调用", warmup: 5, iterations: 25, cells: ["R = 20000", "f[x in [0,R]] := x", "r = each[f[i], i, 10000]"] },
  { name: "call_predicate_10000", desc: "自定义 Bool 谓词 10000 次调用", warmup: 5, iterations: 25, cells: ["Positive[x] := x > 0", "f[x in Positive] := x", "r = each[f[i], i, 10000]"] },
  { name: "call_joint_10000", desc: "联合定义域 10000 次调用", warmup: 5, iterations: 25, cells: ["f[x; x > 0] := x", "r = each[f[i], i, 10000]"] },
  { name: "call_dynamic_dep_10000", desc: "动态依赖 10000 次调用", warmup: 5, iterations: 25, cells: ["a = 3", "f[x] := a*x", "r = each[f[i], i, 10000]"] },
  { name: "call_captured_dep_10000", desc: "$ 冻结依赖 10000 次调用", warmup: 5, iterations: 25, cells: ["a = 3", "f[x] := $a*x", "r = each[f[i], i, 10000]"] },
  { name: "call_higher_order_10000", desc: "高阶函数 10000 次(每次两层调用)", warmup: 5, iterations: 25, cells: ["sq[x] := x*x", "apply[f,x] := f[x]", "r = each[apply[sq,i], i, 10000]"] },
  { name: "call_measure_5000", desc: "测量量传参 5000 次调用", warmup: 5, iterations: 15, cells: ["sq[x] := x*x", "m = 3 ± 0.1 m", "r = each[sq[m], i, 5000]"] },
  { name: "large_list_pass_5000", desc: "大 List 传参", warmup: 5, iterations: 15, cells: ["arr = each[i, i, 5000]", "first[a: List] := a", "r = first[arr]"] },
  { name: "large_list_freeze_5000", desc: "大 List $ 冻结(无深拷贝)", warmup: 5, iterations: 15, cells: ["arr = each[i, i, 5000]", "get[] := $arr", "r = get[]"] },
  { name: "large_dict_freeze", desc: "大 Dict $ 冻结(无深拷贝)", warmup: 5, iterations: 20, cells: ["d = {\"a\":1,\"b\":2,\"c\":3,\"d\":4,\"e\":5,\"f\":6,\"g\":7,\"h\":8}", "get[] := $d", "r = get[]"] },
  { name: "plot_sampling_5", desc: "函数对象 plot 采样", warmup: 5, iterations: 20, cells: ["f[x] := x^2", "p = plot[f[t], t in 0..5]"] },
  { name: "old_int_ops_10000", desc: "R4.0 基线:普通整数", warmup: 5, iterations: 20, cells: ["a = each[i^2 + 2*i - 3, i, 10000]"] },
  { name: "old_float_ops_10000", desc: "R4.0 基线:普通浮点", warmup: 5, iterations: 20, cells: ["b = each[(i * 0.5 + 1.25) * 2.0 - 0.5, i, 10000]"] },
  { name: "old_array_ops_10000", desc: "R4.0 基线:数组广播", warmup: 5, iterations: 15, cells: ["a = each[i, i, 10000]", "b = a + 1", "c = b * 2"] },
  { name: "old_measure_single_10000", desc: "R4.0 基线:单源测量", warmup: 5, iterations: 12, cells: ["m = 3 ± 0.1 m", "r = each[m*2 + m - m, i, 10000]"] },
  { name: "old_unit_convert_9000", desc: "R4.0 基线:9000 次 cm→m 加法换算", warmup: 5, iterations: 15, cells: ["b = each[1 cm + 1 m, i, 9000]"] },
  { name: "old_trapz_10000", desc: "R4.0 基线:10000 项 trapz", warmup: 3, iterations: 5, cells: ["xs = each[i, i, 10000]", "ys = each[i * 0.001 + (0 ± 0.0001), i, 10000]", "area = trapz[xs, ys]"] },
  { name: "old_fitnl_typical", desc: "R4.0 基线:典型 fitnl", warmup: 5, iterations: 20, cells: ["F[t] := A*exp[-k*t]+B", "t = {0 s, 1 s, 2 s, 3 s, 4 s, 5 s, 6 s, 7 s, 8 s, 9 s, 10 s}", "kt = 0.4 s^-1", "y = 3*exp[-kt*t]+2", "r = fitnl[F, t, y, {2, 0.2, 1}, \"params=A,k,B\"]"] },
];

function quantile(sorted, q) {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function measure(w) {
  let last = null;
  for (let i = 0; i < w.warmup; i++) last = w.run();
  const samples = [];
  const cpuSamples = [];
  let ok = true;
  for (let i = 0; i < w.iterations; i++) {
    const c0 = process.cpuUsage();
    const t0 = performance.now();
    const r = w.run();
    const t1 = performance.now();
    const c1 = process.cpuUsage();
    samples.push(t1 - t0);
    cpuSamples.push(((c1.user + c1.system) - (c0.user + c0.system)) / 1000);
    last = r;
    if (r && r.ok === false) ok = false;
  }
  const sorted = samples.slice().sort((a, b) => a - b);
  const cpuSorted = cpuSamples.slice().sort((a, b) => a - b);
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((a, b) => a + (b - mean) * (b - mean), 0) / samples.length;
  const cpuMean = cpuSamples.reduce((a, b) => a + b, 0) / cpuSamples.length;
  const cpuVar = cpuSamples.reduce((a, b) => a + (b - cpuMean) * (b - cpuMean), 0) / cpuSamples.length;
  let heapBefore = process.memoryUsage().heapUsed;
  let heapAfter = heapBefore;
  let rss = process.memoryUsage().rss;
  try {
    if (global.gc) global.gc();
    heapBefore = process.memoryUsage().heapUsed;
    const retain = w.run();
    heapAfter = process.memoryUsage().heapUsed;
    rss = process.memoryUsage().rss;
    void retain;
  } catch {
    heapAfter = process.memoryUsage().heapUsed;
  }
  return {
    name: w.name, desc: w.desc, ok,
    iterations: w.iterations, warmup: w.warmup,
    median_ms: quantile(sorted, 0.5), p25_ms: quantile(sorted, 0.25), p75_ms: quantile(sorted, 0.75),
    mean_ms: mean, sd_ms: Math.sqrt(variance), min_ms: sorted[0], max_ms: sorted[sorted.length - 1],
    median_cpu_ms: quantile(cpuSorted, 0.5), p25_cpu_ms: quantile(cpuSorted, 0.25), p75_cpu_ms: quantile(cpuSorted, 0.75),
    mean_cpu_ms: cpuMean, sd_cpu_ms: Math.sqrt(cpuVar), min_cpu_ms: cpuSorted[0], max_cpu_ms: cpuSorted[cpuSorted.length - 1],
    heap_delta_bytes: heapAfter - heapBefore, rss_bytes: rss,
  };
}

for (const w of workloads) w.run = () => runCells(w.cells);
const results = [];
for (const w of workloads) {
  try { if (global.gc) global.gc(); } catch { /* ignore */ }
  results.push(measure(w));
}
const summary = {
  kernel: path.resolve(kernelArg),
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  timestamp: new Date().toISOString(),
  workloads: results,
};
const text = JSON.stringify(summary, null, 2);
if (outArg) {
  fs.writeFileSync(outArg, text + "\n", "utf8");
  for (const r of results) {
    console.log(`${r.name}\tmedian=${r.median_ms.toFixed(4)}ms\tp25=${r.p25_ms.toFixed(4)}\tp75=${r.p75_ms.toFixed(4)}\tsd=${r.sd_ms.toFixed(4)}\tcpu_median=${r.median_cpu_ms.toFixed(4)}ms\theapΔ=${r.heap_delta_bytes}`);
  }
} else {
  console.log(text);
}
