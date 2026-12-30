#!/usr/bin/env node
// R4.0 数据对象性能对照基准(同机/同构建配置;JS 内核路径可指定基线或当前产物)
// 用法: node --expose-gc scripts/bench-r40.mjs <kernel.js 路径> [输出 JSON 路径]
// 每个负载报告: 迭代次数、预热次数、中位数、四分位离散、标准差、极值、内存占用。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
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

function cellsOf(sources) {
  return sources.map((source, i) => ({ id: "c" + i, source }));
}
function runReq(req) { return api.runCells(JSON.stringify(req)); }
function runCells(sources) {
  return JSON.parse(runReq({ op: "run", language: "0.1", cells: cellsOf(sources) }));
}

const fitDoc = JSON.parse(fs.readFileSync(path.join(root, "examples", "fitnl.cmeasure"), "utf8"));
const fitReq = {
  op: "run", language: "0.1",
  cells: fitDoc.cells.map((c) => ({ id: c.id, source: c.source })),
  labels: (fitDoc.labels || []).map((l) => ({ name: l.name, cell: l.target && l.target.cellId, kind: (l.target && l.target.kind) || "chart" })),
};

const workloads = [
  {
    name: "int_ops_10000",
    desc: "普通整数运算(10000 项 each)",
    warmup: 5, iterations: 30,
    run: () => runCells(["a = each[i^2 + 2*i - 3, i, 10000]"]),
  },
  {
    name: "float_ops_10000",
    desc: "普通浮点运算(10000 项 each)",
    warmup: 5, iterations: 30,
    run: () => runCells(["b = each[(i * 0.5 + 1.25) * 2.0 - 0.5, i, 10000]"]),
  },
  {
    name: "measure_single_10000",
    desc: "单误差源测量量运算(10000 项)",
    warmup: 5, iterations: 20,
    run: () => runCells(["m = 3 ± 0.1 m", "r = each[m*2 + m - m, i, 10000]"]),
  },
  {
    name: "measure_multi_10000",
    desc: "多误差源测量量运算(10000 项)",
    warmup: 5, iterations: 20,
    run: () => runCells(["m = 3 ± 0.1 m", "n = 4 ± 0.2 s", "r = each[(m + m) * (n + n), i, 10000]"]),
  },
  {
    name: "array_ops_10000",
    desc: "10000 项数组广播运算",
    warmup: 5, iterations: 20,
    run: () => runCells(["a = each[i, i, 10000]", "b = a + 1", "c = b * 2"]),
  },
  {
    name: "trapz_10000",
    desc: "10000 项梯形积分(含每点 ± 0.0001)",
    warmup: 3, iterations: 7,
    run: () => runCells([
      "xs = each[i, i, 10000]",
      "ys = each[i * 0.001 + (0 ± 0.0001), i, 10000]",
      "area = trapz[xs, ys]",
    ]),
  },
  {
    name: "unit_convert_9000",
    desc: "重复单位换算(9000 个 cm→m)",
    warmup: 5, iterations: 20,
    run: () => runCells(["a = {1 m}", "b = each[1 cm, i, 9000]", "c = a + b"]),
  },
  {
    name: "fitnl_typical",
    desc: "典型非线性加权拟合任务(examples/fitnl.cmeasure)",
    warmup: 5, iterations: 30,
    run: () => JSON.parse(runReq(fitReq)),
  },
];

function quantile(sorted, q) {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
function measure(w) {
  // 预热
  let last = null;
  for (let i = 0; i < w.warmup; i++) last = w.run();
  // 计时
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
  // 内存:一次单独运行前后 GC 堆占用
  let heapBefore = process.memoryUsage().heapUsed;
  let heapAfter = heapBefore;
  let rss = process.memoryUsage().rss;
  try {
    if (global.gc) global.gc();
    heapBefore = process.memoryUsage().heapUsed;
    const retain = w.run();
    heapAfter = process.memoryUsage().heapUsed;
    rss = process.memoryUsage().rss;
    // 释放引用
    void retain;
  } catch (e) {
    heapAfter = process.memoryUsage().heapUsed;
  }
  return {
    name: w.name,
    desc: w.desc,
    ok,
    iterations: w.iterations,
    warmup: w.warmup,
    median_ms: quantile(sorted, 0.5),
    p25_ms: quantile(sorted, 0.25),
    p75_ms: quantile(sorted, 0.75),
    mean_ms: mean,
    sd_ms: Math.sqrt(variance),
    min_ms: sorted[0],
    max_ms: sorted[sorted.length - 1],
    median_cpu_ms: quantile(cpuSorted, 0.5),
    p25_cpu_ms: quantile(cpuSorted, 0.25),
    p75_cpu_ms: quantile(cpuSorted, 0.75),
    mean_cpu_ms: cpuMean,
    sd_cpu_ms: Math.sqrt(cpuVar),
    min_cpu_ms: cpuSorted[0],
    max_cpu_ms: cpuSorted[cpuSorted.length - 1],
    heap_delta_bytes: heapAfter - heapBefore,
    rss_bytes: rss,
  };
}

const results = [];
for (const w of workloads) {
  // 每个负载前清一次垃圾,减少前序负载对内存观测的干扰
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
    console.log(`${r.name}\tmedian=${r.median_ms.toFixed(3)}ms\tp25=${r.p25_ms.toFixed(3)}\tp75=${r.p75_ms.toFixed(3)}\tsd=${r.sd_ms.toFixed(3)}\tcpu_median=${r.median_cpu_ms.toFixed(3)}ms\tcpu_p25=${r.p25_cpu_ms.toFixed(3)}\tcpu_p75=${r.p75_cpu_ms.toFixed(3)}\tcpu_sd=${r.sd_cpu_ms.toFixed(3)}\tn=${r.iterations}\twarmup=${r.warmup}\theapΔ=${r.heap_delta_bytes}`);
  }
} else {
  console.log(text);
}
