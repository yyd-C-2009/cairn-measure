import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findBatch, loadKernel, ROOT } from "../support/harness.mjs";

// NIST StRD, Misra1a. Both starts and the certified values are from
// https://www.itl.nist.gov/div898/strd/nls/data/LINKS/DATA/Misra1a.dat
const read = ext => readFileSync(ROOT + "/examples/nist-misra1a." + ext, "utf8");
const { language, settings, cells } = JSON.parse(read("cmeasure"));
const csv = read("csv").replaceAll("\r\n", "\n");
assert.equal(settings.datasets.Misra1a.text, csv);
const points = csv.trim().split("\n").slice(1).map(line => line.split(",").map(Number));
assert.equal(points.length, 14);
const batch = findBatch();
assert.ok(batch, "Run moon build --target native first");
const kernel = loadKernel();
const targets = {
  native: input => execFileSync(batch, ["--json", "-"], {input, encoding:"utf8"}),
  js: input => kernel.runCells(input),
};

for (const start of ["500, 0.0001", "250, 0.0005"]) {
  const trial = structuredClone(cells);
  const fit = trial.find(c => c.id === "fit");
  assert.ok(fit.source.includes("{250, 0.0005}"));
  fit.source = fit.source.replace("{250, 0.0005}", "{" + start + "}");
  const input = JSON.stringify({ op:"run", language, cells:trial, datasets:settings.datasets });
  for (const [target, run] of Object.entries(targets)) {
    const reply = JSON.parse(run(input));
    assert.equal(reply.ok, true, JSON.stringify(reply.errors));
    const out = Object.fromEntries(reply.results.map(r => [r.id, r]));
    assert.equal(out.fit.skippedCount, 0);
    assert.equal(Number(out.dof.value), 12);
    const A = out.capacity.value, k = out.rate.value, rss = out.rss.value;
    const recomputed = points.reduce((s, [y,x]) => s + (y + A*Math.expm1(-k*x))**2, 0);
    assert.ok(Math.abs(recomputed - rss) < 1e-11, "RSS disagrees with CSV");
    for (const [actual, ref] of [[A,238.94212918],[k,0.00055015643181],[rss,0.12455138894]]) {
      assert.ok(Number.isFinite(actual) && Math.abs(actual/ref - 1) < 1e-8,
        target + " start " + start + " got " + actual + " expected " + ref);
    }
    console.log("PASS Misra1a", target, start, {A, k, rss});
  }
}
