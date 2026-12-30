// Cairn Measure R4.0 数据对象体系验收(协议 + native batch 与 JS 内核逐字节对照)
// 运行: node tests/acceptance/r40.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
import { spawnSync } from "node:child_process";
import { loadKernel, findBatch } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 900))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const n = (v) => v && (v.kind === "int" || v.kind === "real" || v.kind === "measure") ? Number(v.value) : NaN;

const kernel = loadKernel();
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物;先运行 moon build --target native");
  process.exit(3);
}
function batchReq(req) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req), encoding: "utf8", maxBuffer: 128 * 1024 * 1024, timeout: 120000,
  });
  try { return JSON.parse(r.stdout); }
  catch { return { parseError: String(r.stdout).slice(0, 400) + " :: " + String(r.stderr).slice(0, 400) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function runBoth(req, name) {
  const j = jsReq(req);
  const b = batchReq(req);
  ok(name + " · JS/native 响应逐字节一致", eq(j, b), JSON.stringify(j).slice(0, 320) + " vs " + JSON.stringify(b).slice(0, 320));
  return j;
}
const cellsOf = (sources) => sources.map((source, i) => ({ id: "c" + i, source }));
function run(sources, name, extra) {
  return runBoth(Object.assign({ op: "run", language: "0.1", cells: cellsOf(sources) }, extra || {}), name);
}
const at = (res, i) => res.results && res.results[i];
const idOf = (res, id) => res.results && res.results.find((x) => x.id === id);
const firstErr = (res) => (res.errors && res.errors[0]) || {};
function okRun(name, res) { ok(name + " · ok:true", res.ok === true, JSON.stringify(res.errors || res).slice(0, 500)); }

console.log("\n== A. 精确数值、单位与量纲拒绝 ==");
{
  const r = run([
    "a = 1 m + 20 cm",
    "b = 2 m * 3 m",
    "c = 6 m / 2 s",
    "i = 2 + 3",
    "f = 2.5 + 1.5",
  ], "R4 单位/整数");
  okRun("单位与数值", r);
  ok("1 m + 20 cm = 1.2 m", at(r, 0).kind === "measure" && near(at(r, 0).value, 1.2) && at(r, 0).unit === "m", JSON.stringify(at(r, 0)));
  ok("2 m * 3 m = 6 m^2", near(at(r, 1).value, 6) && at(r, 1).unit === "m^2", JSON.stringify(at(r, 1)));
  ok("6 m / 2 s = 3 m/s", near(at(r, 2).value, 3) && at(r, 2).unit === "m/s", JSON.stringify(at(r, 2)));
  ok("整数保持精确整数语义", at(r, 3).kind === "int" && at(r, 3).value === "5", JSON.stringify(at(r, 3)));
  ok("实数保持 real", at(r, 4).kind === "real" && at(r, 4).value === 4);

  const e1 = run(["1 m + 1 s"], "R4 异量纲加法");
  ok("1 m + 1 s 被拒绝(dimension)", e1.ok === false && firstErr(e1).code === "dimension", JSON.stringify(firstErr(e1)));
  const e2 = run(["ln[1 m]"], "R4 ln 带量纲");
  ok("ln[1 m] 被拒绝(dimension)", e2.ok === false && firstErr(e2).code === "dimension", JSON.stringify(firstErr(e2)));
}

console.log("\n== B/C/D/E. 同源/独立源、重复引用、协方差与相关系数 ==");
{
  const r = run([
    "a = 3 ± 0.1 m",
    "b = 3 ± 0.1 m",
    "c = a",
    "x = a - a",
    "y = a - c",
    "z = a - b",
    "s = a + a",
    "p = a * a",
    "q = a / a",
    "ua = unc[a]",
    "ub = unc[2*a]",
    "covab = cov[a, 2*a]",
    "corr1 = corr[a, 2*a]",
    "corrm = corr[a, -a]",
    "rela = rel[a]",
    "va = val[a]",
    "unita = unit[a]",
    "ka = kind[a]",
    "src = sources[a]",
  ], "R4 来源与内省");
  okRun("来源/内省", r);
  ok("a-a = 0 ± 0 m", near(n(at(r, 3)), 0, 1e-15) && at(r, 3).uncertainty === 0 && at(r, 3).unit === "m", JSON.stringify(at(r, 3)));
  ok("a-c = 0 ± 0 m", at(r, 4).uncertainty === 0, JSON.stringify(at(r, 4)));
  ok("a-b = 0 ± sqrt(0.02) m", near(at(r, 5).uncertainty, Math.sqrt(0.02), 1e-12), JSON.stringify(at(r, 5)));
  ok("a+a = 6 ± 0.2 m", near(n(at(r, 6)), 6) && near(at(r, 6).uncertainty, 0.2, 1e-12), JSON.stringify(at(r, 6)));
  ok("a*a = 9 ± 0.6 m^2", near(n(at(r, 7)), 9) && near(at(r, 7).uncertainty, 0.6, 1e-12) && at(r, 7).unit === "m^2", JSON.stringify(at(r, 7)));
  ok("a/a = 1 ± 0", near(n(at(r, 8)), 1) && at(r, 8).uncertainty === 0, JSON.stringify(at(r, 8)));
  ok("unc[a] = 0.1 m(精确量)", at(r, 9).kind === "measure" && near(at(r, 9).value, 0.1, 1e-12) && at(r, 9).uncertainty === 0 && at(r, 9).unit === "m", JSON.stringify(at(r, 9)));
  ok("unc[2a] = 0.2 m", near(at(r, 10).value, 0.2, 1e-12), JSON.stringify(at(r, 10)));
  ok("cov[a,2a] = 0.02 m^2", near(at(r, 11).value, 0.02, 1e-12) && at(r, 11).unit === "m^2" && at(r, 11).uncertainty === 0, JSON.stringify(at(r, 11)));
  ok("corr[a,2a] = 1", near(n(at(r, 12)), 1, 1e-12), JSON.stringify(at(r, 12)));
  ok("corr[a,-a] = -1", near(n(at(r, 13)), -1, 1e-12), JSON.stringify(at(r, 13)));
  ok("rel[a] = 0.1/3", near(n(at(r, 14)), 0.1 / 3, 1e-12), JSON.stringify(at(r, 14)));
  ok("val[a] 保留单位且无不确定度", near(at(r, 15).value, 3) && at(r, 15).uncertainty === 0 && at(r, 15).unit === "m", JSON.stringify(at(r, 15)));
  ok("unit[a]='m' 且 kind[a]='measure'", at(r, 16).kind === "string" && at(r, 16).value === "m" && at(r, 17).value === "measure", JSON.stringify([at(r, 16), at(r, 17)]));
  ok("sources[a] 列出 1 个来源与贡献 0.1 m", at(r, 18).kind === "sequence" && at(r, 18).items.length === 1 && at(r, 18).items[0].kind === "dict" && typeof at(r, 18).items[0].entries[0].value.value === "string" && near(at(r, 18).items[0].entries[1].value.value, 0.1, 1e-12), JSON.stringify(at(r, 18)).slice(0, 500));
}

console.log("\n== F. List/Dict/Table 来源保留与容器语义 ==");
{
  const r = run([
    "x = 3 ± 0.1",
    "same = {x, x, x}",
    "indep = {3 ± 0.1, 3 ± 0.1, 3 ± 0.1}",
    "ds = same[1] - same[2]",
    "di = indep[1] - indep[2]",
    "sl = same[1..2]",
    "dsl = sl[1] - same[1]",
    "d = {\"mass\": 3 ± 0.1 m, \"time\": 2 ± 0.05 s, \"missing\": _}",
    "dm = d[\"mass\"]",
    "dp = d.mass",
    "dmiss = d.missing",
    "dlen = d.len",
    "dkeys = keys[d]",
    "dvals = values[d]",
    "dsum = d[\"mass\"] + d.mass",
  ], "R4 容器");
  okRun("容器", r);
  ok("{a,a,a} 共享来源:差 0", at(r, 3).uncertainty === 0 && at(r, 3).unit === "", JSON.stringify(at(r, 3)));
  ok("{3±.1,...} 独立来源:差 sqrt(0.02)", near(at(r, 4).uncertainty, Math.sqrt(0.02), 1e-12), JSON.stringify(at(r, 4)));
  ok("切片保留来源:差 0", at(r, 6).uncertainty === 0, JSON.stringify(at(r, 6)));
  ok("d['mass'] 与 d.mass 保留单位/误差", near(n(at(r, 8)), 3) && at(r, 8).unit === "m" && near(at(r, 8).uncertainty, 0.1, 1e-12) && eq(at(r, 9).value, at(r, 8).value), JSON.stringify([at(r, 8), at(r, 9)]));
  ok("缺测值区别于缺失键", at(r, 10).kind === "missing", JSON.stringify(at(r, 10)));
  ok("d.len=3", at(r, 11).kind === "int" && at(r, 11).value === "3", JSON.stringify(at(r, 11)));
  ok("keys[d] 顺序稳定 [mass,time,missing]", at(r, 12).kind === "sequence" && eq(at(r, 12).items.map((v) => v.value), ["mass", "time", "missing"]), JSON.stringify(at(r, 12)));
  ok("values[d] 保留 measure 与 missing", at(r, 13).items[0].kind === "measure" && at(r, 13).items[0].unit === "m" && at(r, 13).items[1].unit === "s" && at(r, 13).items[2].kind === "missing", JSON.stringify(at(r, 13)));
  ok("同源引用相加 sigma=0.2", near(at(r, 14).uncertainty, 0.2, 1e-12), JSON.stringify(at(r, 14)));
  const miss = run(["d = {\"a\": 1}", "d[\"b\"]"], "R4 缺失键");
  ok("缺失键明确诊断", miss.ok === false && firstErr(miss).code === "undefined", JSON.stringify(firstErr(miss)));
  const dup = run(["d = {\"a\": 1, \"a\": 2}"], "R4 重复键");
  ok("重复键明确诊断", dup.ok === false && String(firstErr(dup).message).includes("重复"), JSON.stringify(firstErr(dup)));
  const empty = run(["ed = {:}", "ed.len"], "R4 空字典");
  ok("空字典 {:} 合法", empty.ok === true && at(empty, 1).value === "0", JSON.stringify(empty.errors || at(empty, 1)));
}

console.log("\n== H. trapz / interp / diff 完整不确定度传播 ==");
{
  const r = run([
    "x = {0, 1, 2}",
    "y = {1 ± 0.1, 3 ± 0.1, 5 ± 0.1}",
    "area = trapz[x, y]",
    "ip = interp[x, y, 1.5]",
    "dy = diff[{0, 1, 3}, {0 ± 0.1, 1 ± 0.1, 9 ± 0.1}]",
  ], "R4 数据处理");
  okRun("trapz/interp/diff", r);
  ok("trapz = 6 ± 0.1224744871391589", near(n(at(r, 2)), 6, 1e-12) && near(at(r, 2).uncertainty, 0.1224744871391589, 1e-12), JSON.stringify(at(r, 2)));
  ok("interp[1.5] = 4 ± 0.0707106781186548", near(n(at(r, 3)), 4, 1e-12) && near(at(r, 3).uncertainty, 0.0707106781186548, 1e-12), JSON.stringify(at(r, 3)));
  ok("diff 保留不确定度", at(r, 4).kind === "sequence" && at(r, 4).items[0].kind === "measure" && at(r, 4).items[0].uncertainty > 0, JSON.stringify(at(r, 4)).slice(0, 500));
}

console.log("\n== G/J/K/L/M. 缺测、特殊值、跨文档隔离、重算与后端拒绝 ==");
{
  const r = run([
    "k = kind[_]",
    "v = val[_]",
    "n = unc[_]",
    "r = rel[_]",
  ], "R4 缺测内省");
  okRun("缺测内省", r);
  ok("kind[_]='missing' 且其他内省传播 missing", at(r, 0).value === "missing" && at(r, 1).kind === "missing" && at(r, 2).kind === "missing" && at(r, 3).kind === "missing", JSON.stringify([at(r, 0), at(r, 1), at(r, 2), at(r, 3)]));

  const z = run(["a = 0 ± 0.1", "rel[a]"], "R4 rel[0]");
  ok("rel[0±] 明确 domain", z.ok === false && firstErr(z).code === "domain", JSON.stringify(firstErr(z)));
  const cz = run(["a = 1 ± 0.1", "b = 1", "corr[a, b]"], "R4 零方差 corr");
  ok("零方差 corr 明确 domain", cz.ok === false && firstErr(cz).code === "domain", JSON.stringify(firstErr(cz)));

  const A = runBoth({ op: "run", language: "0.1", docId: "docA", cells: cellsOf(["a = 3 ± 0.1 m"]) }, "R4 docId=A");
  const B = runBoth({ op: "run", language: "0.1", docId: "docB", cells: cellsOf(["a = 3 ± 0.1 m"]) }, "R4 docId=B");
  const A2 = runBoth({ op: "run", language: "0.1", docId: "docA", cells: cellsOf(["a = 3 ± 0.1 m"]) }, "R4 docId=A 重算");
  ok("不同文档源 ID 不同", at(A, 0).sources[0].id !== at(B, 0).sources[0].id, JSON.stringify([at(A, 0).sources, at(B, 0).sources]));
  ok("同一文档重算源 ID 稳定且响应一致", eq(A, A2), JSON.stringify(A).slice(0, 300));
  const D1 = run(["a = 3 ± 0.1 m"], "R4 无 docId 文档1");
  const D2 = run(["a = 3 ± 0.1 m", "q = 1"], "R4 无 docId 文档2");
  ok("内容不同的两文档源 ID 不碰撞", at(D1, 0).sources[0].id !== at(D2, 0).sources[0].id, JSON.stringify([at(D1, 0).sources, at(D2, 0).sources]));

  const L1 = run(["a = 3 ± 0.1 m", "d = {\"a\": a, \"s\": \"hi\"}"], "R4 序列化1");
  const L2 = run(["a = 3 ± 0.1 m", "d = {\"a\": a, \"s\": \"hi\"}"], "R4 序列化2");
  ok("重算 JSON 稳定且含 dict entries", eq(L1, L2) && eq(at(L1, 1).entries.map((e) => e.key), ["a", "s"]), JSON.stringify(at(L1, 1)).slice(0, 400));

  const unsupported = runBoth({ op: "run", language: "0.1", propagation: "taylor", cells: cellsOf(["a = 1 ± 0.1"]) }, "R4 Taylor 未实现");
  ok("未实现后端明确 unsupported 诊断", unsupported.ok === false && firstErr(unsupported).code === "params" && String(firstErr(unsupported).message).includes("unsupported") && String(firstErr(unsupported).message).includes("taylor"), JSON.stringify(firstErr(unsupported)));
  const unknownMethod = runBoth({ op: "run", language: "0.1", propagation: "bogus", cells: cellsOf(["a = 1 ± 0.1"]) }, "R4 未知传播方法");
  ok("未知传播方法被拒绝", unknownMethod.ok === false && firstErr(unknownMethod).code === "file", JSON.stringify(firstErr(unknownMethod)));
  const linearOk = runBoth({ op: "run", language: "0.1", propagation: ["linear_covariance"], cells: cellsOf(["a = 1 ± 0.1", "b = 2*a"]) }, "R4 LinearCovariance");
  ok("显式选择 linear_covariance 正常", linearOk.ok === true && near(at(linearOk, 1).uncertainty, 0.2, 1e-12), JSON.stringify(linearOk.errors || at(linearOk, 1)));
}

console.log("\n== Table/CSV 误差列与来源保留 ==");
{
  const CSV = "t [s],y [m],ye [m]\n0,1,0.1\n1,2,0.2\n2,3,0.3\n";
  const spec = {
    format: "csv", text: CSV, delimiter: ",", hasHeader: true, missing: [],
    columns: [
      { source: "t", name: "t", unit: "s", errorOf: "", ignore: false },
      { source: "y", name: "y", unit: "m", errorOf: "", ignore: false },
      { source: "ye", name: "ye", unit: "m", errorOf: "y", ignore: false },
    ],
  };
  const req = {
    op: "run", language: "0.1",
    cells: cellsOf([
      "ds = dataset[\"d\"]",
      "ys = col[ds, \"y\"]",
      "ts = col[ds, \"t\"]",
      "u1 = unc[ys[1]]",
      "area = trapz[ts, ys]",
      "m = mask[ds, \"t >= 1 and t <= 2\"]",
      "ym = col[m, \"y\"]",
      "chk = ym[1] - ys[2]",
    ]),
    datasets: { d: spec },
  };
  const r = runBoth(req, "R4 CSV/表格");
  okRun("表格/CSV", r);
  ok("误差列导入为 measure 且 unc[y1]=0.1 m", at(r, 3).kind === "measure" && near(at(r, 3).value, 0.1, 1e-12) && at(r, 3).unit === "m", JSON.stringify(at(r, 3)));
  ok("trapz 传播 CSV 误差列", near(n(at(r, 4)), 4, 1e-12) && near(at(r, 4).uncertainty, Math.sqrt(0.065), 1e-12), JSON.stringify(at(r, 4)));
  ok("mask 后列提取保留原来源(差 0)", at(r, 7).uncertainty === 0, JSON.stringify(at(r, 7)));
}

console.log(`\nR4.0 验收: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("失败项:\n - " + failures.join("\n - "));
  process.exit(1);
}
