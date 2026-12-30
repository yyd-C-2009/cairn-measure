#!/usr/bin/env node
// R3.3.1 性能基准(与修复前使用同一数据集、同一构建模式/设备对照)
// 运行: node scripts/bench-r331.mjs [runs=3] [output.json]
// 先决: moon build --target native; node scripts/build-kernel.mjs
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, findBatch } from "../tests/support/harness.mjs";

const require = createRequire(import.meta.url);
const benchPath = path.join(ROOT, "tests", "fixtures", "r331", "benchmark.json");
const data = JSON.parse(fs.readFileSync(benchPath, "utf8"));
loadKernel();
const kernel = globalThis.CairnMeasure;
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物;先运行 moon build --target native");
  process.exit(3);
}
const runsWanted = Number(process.argv[2] || 3);
const outPath = process.argv[3] || "";

function makeReq(n, kind) {
  const c = data.cases[String(n)];
  const meta = data.meta[kind];
  const init = meta.init.join(", ");
  const ib = meta.init_baseline ? `; init_baseline=${meta.init_baseline.join(", ")}` : "";
  const opts = `model=voigt; peaks=${meta.peaks}; baseline=${meta.baseline}; init=${init}${ib}; max_iter=80`;
  if (n > 10000) {
    const lines = ["x,y"];
    for (let i = 0; i < c.x.length; i++) {
      lines.push(c.x[i].toPrecision(17) + "," + c["y_" + kind][i].toPrecision(17));
    }
    return {
      op: "run", language: "0.1",
      datasets: { bench: { format: "csv", text: lines.join("\n"), hasHeader: true } },
      cells: [
        { id: "d", source: 'd = dataset["bench"]' },
        { id: "x", source: 'x = col[d, "x"]' },
        { id: "y", source: 'y = col[d, "y"]' },
        { id: "r", source: `r = peakfit[x, y, "${opts}"]` },
      ],
    };
  }
  const x = "{" + c.x.map(v => v.toPrecision(17)).join(", ") + "}";
  const y = "{" + c["y_" + kind].map(v => v.toPrecision(17)).join(", ") + "}";
  return {
    op: "run", language: "0.1",
    cells: [
      { id: "x", source: "x = " + x },
      { id: "y", source: "y = " + y },
      { id: "r", source: `r = peakfit[x, y, "${opts}"]` },
    ],
  };
}

function extract(req, out) {
  const res = JSON.parse(out);
  const ri = req.cells.length - 1;
  const sp = res && res.results && res.results[ri] && res.results[ri].spectrum;
  return {
    ok: res && res.ok,
    status: sp && sp.status,
    iterations: sp && sp.iterations,
    functionEvaluations: sp && sp.functionEvaluations,
    chi2: sp && sp.chiSquare,
    effectivePoints: sp && sp.effectivePoints,
    optimizerConverged: sp && sp.optimizerConverged,
  };
}

function runJS(req) {
  const t0 = process.hrtime.bigint();
  const out = kernel.runCells(JSON.stringify(req));
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return Object.assign({ ms }, extract(req, out));
}

function runNative(req) {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024, timeout: 600000,
  });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return Object.assign({ ms, exit: r.status }, extract(req, r.stdout || ""));
}

function median(a) {
  const b = [...a].sort((x, y) => x - y);
  return b.length % 2 ? b[b.length >> 1] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2;
}

const results = [];
for (const n of [101, 1001, 10001]) {
  for (const kind of ["single", "triple"]) {
    const req = makeReq(n, kind);
    const row = {
      n, kind, model: "voigt", requestedPoints: n,
      dataset: "tests/fixtures/r331/benchmark.json",
    };
    for (const target of ["js", "native"]) {
      const fn = target === "js" ? runJS : runNative;
      const warm = fn(req);
      const times = [];
      let last = null;
      const count = n === 10001 ? Math.min(runsWanted, 2) : runsWanted;
      for (let i = 0; i < count; i++) {
        last = fn(req);
        times.push(last.ms);
      }
      row[target] = {
        warmupMs: warm.ms,
        medianMs: median(times),
        samplesMs: times,
        status: last.status,
        optimizerConverged: last.optimizerConverged,
        iterations: last.iterations,
        functionEvaluations: last.functionEvaluations,
        effectivePoints: last.effectivePoints,
        chi2: last.chi2,
      };
      console.log(JSON.stringify({
        dataSize: n, kind, target,
        warmupMs: Number(warm.ms.toFixed(3)),
        medianMs: Number(median(times).toFixed(3)),
        iterations: last.iterations,
        functionEvaluations: last.functionEvaluations,
        status: last.status,
      }));
    }
    results.push(row);
  }
}
const report = {
  meta: {
    generator: "scripts/bench-r331.mjs",
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpus: os.cpus().length ? os.cpus()[0].model : "",
    fixture: "tests/fixtures/r331/benchmark.json",
    note: "Native uses debug batch build; JS uses release kernel.js; warmup is first call after process/kernel load.",
  },
  results,
};
if (outPath) {
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log("wrote", outPath);
}
