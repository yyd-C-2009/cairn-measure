// Cairn Measure R3.1–R3.2 数据与交互验收(协议 + 批处理隔离 + 持久化 + 真实 Chrome 端到端)
// 运行: node tests/acceptance/r31.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, findBatch, startStaticServer, launchApp, makeUntil } from "../support/harness.mjs";
import * as R31 from "../../src/web/js/r31-data.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 800))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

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
  catch { return { parseError: String(r.stdout).slice(0, 300) + " :: " + String(r.stderr).slice(0, 300) }; }
}
function jsReq(req) {
  try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
  catch (e) { return { parseError: String(e) }; }
}
function runBoth(req, name) {
  const j = jsReq(req);
  const b = batchReq(req);
  ok(name + " · JS/原生 batch 响应逐字节一致", eq(j, b), JSON.stringify(j).slice(0, 220) + " vs " + JSON.stringify(b).slice(0, 220));
  return j;
}
const at = (res, i) => res.results && res.results[i];
const idOf = (res, id) => res.results && res.results.find((x) => x.id === id);

const CSV1 = "time [s],signal,sigma,note\n0,5,0.05,\"a,b\"\n1,4.011,0.05,\"line1\nline2\"\n2,NA,0.05,\"say \"\"hi\"\"\"\n3,2.904,0.05,ok\n4,2.606,0.05,ok\n";
const SPEC1 = {
  format: "csv", text: CSV1, delimiter: ",", hasHeader: true, missing: [],
  columns: [
    { source: "time [s]", name: "time", unit: "s", errorOf: "", ignore: false },
    { source: "signal", name: "signal", unit: "", errorOf: "", ignore: false },
    { source: "sigma", name: "sigma", unit: "", errorOf: "signal", ignore: false },
    { source: "note", name: "note", unit: "", errorOf: "", ignore: true },
  ],
};

console.log("\n== A. R3.1 CSV/TSV 导入预览:引号/转义/内嵌换行/缺测/原始行号/单位映射 ==");
{
  const req = { op: "import_preview", language: "0.1", format: "csv", text: CSV1, hasHeader: true, missing: [], maxRows: 20 };
  const r = runBoth(req, "import_preview 引号 CSV");
  ok("import_preview ok", r.ok === true && r.preview, JSON.stringify(r.errors || r).slice(0, 300));
  const p = r.preview;
  ok("预览格式 csv/逗号/列 4/数据 5 行", p && p.format === "csv" && p.delimiterName === "comma" && p.columns.length === 4 && p.dataRows === 5, JSON.stringify(p && { f: p.format, c: p.columns && p.columns.length, n: p.dataRows }));
  ok("表头单位提示 name/unit", p && p.columns[0].header === "time [s]" && p.columns[0].headerName === "time" && p.columns[0].headerUnit === "s", JSON.stringify(p && p.columns[0]));
  ok("缺测统计:signal 缺测 1 行", p && p.columns[1].missing === 1 && p.columns[1].nonMissing === 4, JSON.stringify(p && p.columns[1]));
  ok("引号逗号/转义引号/内嵌换行原文保留", p && p.rows[0].cells[3].raw === "a,b" && p.rows[1].cells[3].raw === "line1\nline2" && p.rows[2].cells[3].raw === "say \"hi\"", JSON.stringify(p && p.rows.map((x) => x.cells[3])));
  ok("原始物理行号:2,3,5,6,7(记录内换行计入)", p && eq(p.rows.map((x) => x.line), [2, 3, 5, 6, 7]), JSON.stringify(p && p.rows.map((x) => x.line)));
  ok("缺测单元格 state missing", p && p.rows[2].cells[1].missing === true && p.rows[2].cells[1].numeric === false);

  const tsv = runBoth({ op: "import_preview", language: "0.1", format: "auto", text: "a\tb\n1\t2\n3\t4\n", maxRows: 10 }, "import_preview TSV 自动识别");
  ok("TSV 自动识别 delimiterName=tab 且 2 列", tsv.ok === true && tsv.preview.format === "tsv" && tsv.preview.delimiterName === "tab" && tsv.preview.columns.length === 2, JSON.stringify(tsv.errors || tsv.preview && { f: tsv.preview.format, d: tsv.preview.delimiterName }));
  const dup = jsReq({ op: "import_preview", language: "0.1", format: "csv", text: "v [m],v [m]\n1,2\n", maxRows: 5 });
  ok("重复表头去重列名 v / v_2", dup.ok === true && dup.preview.columns[0].name === "v" && dup.preview.columns[1].name === "v_2", JSON.stringify(dup.preview && dup.preview.columns));
  const bad = jsReq({ op: "import_preview", language: "0.1", format: "csv", text: "a,b\n\"oops,1\n", maxRows: 5 });
  ok("未闭合引号报错 file 诊断", bad.ok === false && bad.errors[0].code === "file" && bad.errors[0].message.includes("未闭合"), JSON.stringify(bad.errors));

  // 前端纯函数:掩码/框选表达式生成与最小改写、数据集设置规范化
  const mk = R31.maskConditionFromRequest({ kind: "box", xField: "time", yField: "signal", xLo: 1.25, xHi: 3, yLo: -0.5, yHi: 2.5 });
  ok("框选条件生成含双轴比较与 and", mk.ok === true && mk.cond === "time >= 1.25 and time <= 3 and signal >= -0.5 and signal <= 2.5", JSON.stringify(mk));
  const iv = R31.maskConditionFromRequest({ kind: "interval", xField: "time", xLo: 4, xHi: 2 });
  ok("区间条件自动排序上下界", iv.ok === true && iv.cond === "time >= 2 and time <= 4", JSON.stringify(iv));
  const patched = R31.patchMaskSource('m1 = mask[ds, "time >= 1", "exclude"]', "(time >= 1) or (time > 3)", "exclude");
  ok("patchMaskSource 最小改写保留赋值/注释外结构", patched.ok === true && patched.source === 'm1 = mask[ds,"(time >= 1) or (time > 3)", "exclude"]', JSON.stringify(patched));
  const parsedMask = R31.parseMaskSource(patched.source);
  ok("parseMaskSource 还原条件与模式", parsedMask && parsedMask.baseVar === "ds" && parsedMask.condition === "(time >= 1) or (time > 3)" && parsedMask.mode === "exclude", JSON.stringify(parsedMask && { b: parsedMask.baseVar, c: parsedMask.condition, m: parsedMask.mode }));
  const cht = 'chart = scatter[ds, "time", "signal"]';
  const tgt = R31.resolveMaskTarget([
    { id: "a", source: "ds = dataset[\"sample\"]" },
    { id: "c", source: cht },
  ], { id: "c", source: cht });
  const pc = R31.patchChartTableVar(cht, tgt.pair, "m1");
  ok("scatter[表,x,y] 图表可定位数据表并可改写为掩码变量", tgt.ok === true && tgt.style === "table" && tgt.selectionVar === "ds" && pc.ok === true && pc.source === 'chart = scatter[m1, "time", "signal"]', JSON.stringify({ t: tgt.ok && { st: tgt.style, v: tgt.selectionVar }, pc }));
  const spec = R31.makeDatasetSpec("demo", dup.preview, R31.defaultColumnMapping(dup.preview), dup.preview.columns ? "v,v\n1,2\n" : "", ["", "NA"]);
  ok("makeDatasetSpec 产出内核字段齐全的列映射", spec.columns.length === 2 && spec.columns[0].source === "v" && spec.columns[1].source === "v_2" && spec.text.startsWith("v,v"), JSON.stringify(spec));
  const norm = R31.normalizeDatasetsSettings({ demo: spec, bad: { text: "" }, junk: 3 });
  ok("normalizeDatasetsSettings 白名单丢弃空/非法项", eq(Object.keys(norm), ["demo"]) && eq(norm.demo.columns, spec.columns), JSON.stringify(Object.keys(norm)));
}

console.log("\n== B. R3.1 数据集/掩码/排序/插值/微分/积分与单位(协议 JS+batch 一致) ==");
{
  const req = {
    op: "run", language: "0.1",
    datasets: { sample: SPEC1 },
    cells: [
      { id: "c_ds", source: "ds = dataset[\"sample\"]" },
      { id: "c_m", source: "m = mask[ds, \"time >= 1 and time <= 3\"]" },
      { id: "c_ex", source: "ex = mask[ds, \"time < 1 or signal > 4\", \"exclude\"]" },
      { id: "c_sort", source: "s = sortby[ds, \"signal\", \"desc\"]" },
      { id: "c_sm", source: "sm = mask[s, \"row >= 5\"]" },
      { id: "c_col", source: "col[m, \"signal\"]" },
      { id: "c_area", source: "area = trapz[col[m, \"time\"], col[m, \"signal\"]]" },
      { id: "c_unit", source: "unit = trapz[{0 s, 1 s, 3 s}, {0 m, 1 m, 9 m}]" },
      { id: "c_diff", source: "diff[{0, 1, 3}, {0, 1, 9}]" },
      { id: "c_iq", source: "interp[{0 s, 2 s, 2 s, 4 s}, {0 m, 4 m, 8 m, 16 m}, {0 s, 2 s, 3 s, 5 s}]" },
      { id: "c_ip", source: "interp[{0, 2, 2, 4}, {0, 4, 8, 16}, 2]" },
      { id: "c_chart", source: "scatter[m, \"time\", \"signal\"]" },
    ],
  };
  const r = runBoth(req, "数据集与处理算子");
  ok("run datasets ok", r.ok === true, JSON.stringify(r.errors || r).slice(0, 400));
  const ds = idOf(r, "c_ds");
  ok("dataset 表保留原始行号 rowKeys=[2,3,5,6,7] 与 row 列", ds && ds.kind === "table" && eq(ds.rowKeys, ["2", "3", "5", "6", "7"]) && ds.columns[0].name === "row", JSON.stringify(ds && { k: ds.rowKeys, c: ds.columns && ds.columns.map((x) => x.name) }));
  ok("误差列合并到 signal:VMeasure 且省略 sigma 列", ds && ds.columns.length === 3 && ds.columns[2].cells[0].value && ds.columns[2].cells[0].value.kind === "measure" && ds.columns[2].cells[0].value.uncertainty === 0.05 && !ds.columns.some((c) => c.name === "sigma"), JSON.stringify(ds && ds.columns.map((c) => c.name)));
  const m = idOf(r, "c_m");
  ok("mask keep t∈[1,3] 保留原行键 [3,5,6](缺测行保留)", m && eq(m.rowKeys, ["3", "5", "6"]), JSON.stringify(m && m.rowKeys));
  const ex = idOf(r, "c_ex");
  ok("mask exclude 排除条件真值行,缺测不误排(保留 [5,6,7])", ex && eq(ex.rowKeys, ["5", "6", "7"]), JSON.stringify(ex && ex.rowKeys));
  const s = idOf(r, "c_sort");
  ok("sortby desc 保留原始行键且缺测末尾 [2,3,6,7,5]", s && s.kind === "table" && eq(s.rowKeys, ["2", "3", "6", "7", "5"]), JSON.stringify(s && s.rowKeys));
  const sm = idOf(r, "c_sm");
  ok("排序后掩码按原始行号 row>=5 选中 [6,7,5] 保持对应", sm && eq(sm.rowKeys, ["6", "7", "5"]), JSON.stringify(sm && sm.rowKeys));
  const col = idOf(r, "c_col");
  ok("col 返回原长数组,缺测保留 _", col && col.kind === "sequence" && col.shape && col.shape[0] === 3 && col.items.length === 3 && col.items[1].kind === "missing", JSON.stringify(col && { k: col.items && col.items.map((x) => x.kind) }));
  const area = idOf(r, "c_area");
  ok("trapz 掩码后剩余 2 点(1,4.011),(3,2.904) 得 ≈6.915 且带 s 单位", area && near(Number(area.value), (4.011 + 2.904) * 2 / 2, 1e-3) && area.unit === "s", JSON.stringify(area));
  const unit = idOf(r, "c_unit");
  ok("trapz 单位 m*s 数值 10.5", unit && unit.kind === "measure" && near(Number(unit.value), 10.5, 1e-9) && /m.*s|s.*m/.test(unit.unit), JSON.stringify(unit));
  const diff = idOf(r, "c_diff");
  ok("diff 非均匀二阶差分 [0,2,6]", diff && diff.kind === "sequence" && eq(diff.items.map((x) => Number(x.value)), [0, 2, 6]), JSON.stringify(diff && diff.items));
  const iq = idOf(r, "c_iq");
  ok("interp 重复 x=2 取均值6:查询 [0,2,3,5]→[0,6,11,_] 且带 m 单位", iq && eq(iq.items.map((x) => x.kind === "missing" ? "_" : Number(x.value)), [0, 6, 11, "_"]) && iq.items[2].unit === "m", JSON.stringify(iq && iq.items));
  const ip = idOf(r, "c_ip");
  ok("interp 标量查询重复 x=2→6", ip && near(Number(ip.value), 6, 1e-12), JSON.stringify(ip));
  const chart = idOf(r, "c_chart");
  ok("scatter[表,x,y] 输出 dataset 图并带误差棒原始值(2 点)", chart && chart.kind === "scatter" && chart.chartKind === "dataset" && chart.points.length === 2 && chart.points[0].key === "3" && chart.points[0].y.uncertainty === 0.05, JSON.stringify(chart && { k: chart.chartKind, n: chart.points.length, p: chart.points && chart.points[0] && chart.points[0].key }));
}

console.log("\n== C. R3.1 错误输入与诊断 ==");
{
  const cases = [
    ["未定义数据集", { cells: ["ds = dataset[\"nope\"]"] }, "未定义的数据集"],
    ["mask 未知列", { cells: ["ds = dataset[\"sample\"]", "mask[ds, \"badcol > 1\"]"], datasets: { sample: SPEC1 } }, "不存在"],
    ["mask 条件语法", { cells: ["ds = dataset[\"sample\"]", "mask[ds, \"time >= \"]"], datasets: { sample: SPEC1 } }, "mask 条件无效"],
    ["diff 长度不匹配", { cells: ["diff[{0,1}, {1,2,3}]"] }, "长度不一致"],
    ["interp 无有效点", { cells: ["interp[{_,_}, {_,_}, 0]"] }, "没有有效"],
    ["列映射不存在列", { cells: ["ds = dataset[\"sample\"]"], datasets: { sample: Object.assign({}, SPEC1, { columns: [{ source: "zzz", name: "t", unit: "", errorOf: "", ignore: false }] }) } }, "不存在的列"],
  ];
  for (const [name, body, needle] of cases) {
    const cells = (body.cells || []).map((source, i) => ({ id: "c" + i, source }));
    const req = Object.assign({ op: "run", language: "0.1" }, body, { cells });
    const r = jsReq(req);
    ok(name + " → ok:false 且报告 " + needle, r.ok === false && r.errors && r.errors.length > 0 && r.errors[0].message.includes(needle), JSON.stringify(r.errors || r).slice(0, 300));
  }
}

console.log("\n== D. 批处理隔离失败 + 同名拟合/同名数据集隔离 ==");
{
  const cellOk = (src) => ({
    op: "run", language: "0.1", datasets: { sample: SPEC1 },
    cells: [{ id: "a", source: "ds = dataset[\"sample\"]" }, { id: "b", source: src }],
  });
  const batch = runBoth({
    op: "run_batch", language: "0.1",
    items: [
      { id: "good1", cells: cellOk("trapz[col[ds, \"time\"], col[ds, \"signal\"]]").cells, datasets: { sample: SPEC1 } },
      { id: "bad", cells: [{ id: "x", source: "y = 1/0" }] },
      { id: "good2", request: { cells: [{ id: "a", source: "sum = trapz[{0,2}, {0,4}]" }] } },
    ],
  }, "run_batch 隔离失败");
  ok("run_batch 整批 ok=false(有失败项)但全部 items 返回", batch.ok === false && Array.isArray(batch.items) && batch.items.length === 3, JSON.stringify(batch).slice(0, 300));
  const g1 = batch.items && batch.items.find((x) => x.id === "good1");
  const b1 = batch.items && batch.items.find((x) => x.id === "bad");
  const g2 = batch.items && batch.items.find((x) => x.id === "good2");
  ok("失败项隔离:bad 有诊断且不阻断 good1/good2", b1 && b1.ok === false && b1.errors.length > 0 && g1 && g1.ok === true && g1.results.some((x) => near(Number(x.value), 14.1755, 1e-3)) && g2 && g2.ok === true && g2.results.some((x) => near(Number(x.value), 4, 1e-9)), JSON.stringify({ g1, b1, g2 }).slice(0, 500));
  const allGood = jsReq({ op: "run_batch", language: "0.1", items: [{ id: "a", cells: [{ id: "x", source: "1+1" }] }, { id: "b", cells: [{ id: "x", source: "2^3" }] }] });
  ok("run_batch 全成功 → ok=true 且逐项结果独立", allGood.ok === true && allGood.items.length === 2 && allGood.items[0].ok && allGood.items[1].ok && allGood.items[1].results[0].value === "8", JSON.stringify(allGood).slice(0, 300));

  // CLI --batch 数组输入
  const cli = spawnSync(batchExe, ["--batch", "-"], {
    input: JSON.stringify([
      { op: "run", language: "0.1", cells: [{ id: "a", source: "x = 2" }, { id: "b", source: "x^3" }] },
      { op: "run", language: "0.1", cells: [{ id: "bad", source: "x = 1/0" }] },
      { op: "run", language: "0.1", cells: [{ id: "a", source: "trapz[{0,2}, {0,4}]" }] },
    ]), encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });
  let cliJson = null; try { cliJson = JSON.parse(cli.stdout); } catch (e) { cliJson = null; }
  ok("CLI --batch JSON 数组:隔离失败、退出码 1、成功项仍返回", cli.status === 1 && cliJson && cliJson.ok === false && cliJson.items.length === 3 && cliJson.items[0].ok === true && cliJson.items[1].ok === false && cliJson.items[2].ok === true, JSON.stringify({ status: cli.status, j: cliJson }).slice(0, 400));
  const cliAllOk = spawnSync(batchExe, ["--batch", "-"], {
    input: JSON.stringify([{ op: "run", language: "0.1", cells: [{ id: "a", source: "1+2" }] }]), encoding: "utf8",
  });
  ok("CLI --batch 全成功退出码 0", cliAllOk.status === 0 && JSON.parse(cliAllOk.stdout).ok === true, cliOk(cliAllOk));

  // 同名数据集(不同文本)批处理隔离 + 同名拟合参数写回隔离
  const docA = { op: "run", language: "0.1", datasets: { sample: { format: "csv", text: "t,y\n0,1\n1,2\n2,3\n", delimiter: ",", hasHeader: true, missing: [], columns: [] } }, cells: [{ id: "a", source: "ds = dataset[\"sample\"]" }, { id: "b", source: "trapz[col[ds, \"t\"], col[ds, \"y\"]]" }] };
  const docB = { op: "run", language: "0.1", datasets: { sample: { format: "csv", text: "t,y\n0,10\n1,20\n2,30\n", delimiter: ",", hasHeader: true, missing: [], columns: [] } }, cells: [{ id: "a", source: "ds = dataset[\"sample\"]" }, { id: "b", source: "trapz[col[ds, \"t\"], col[ds, \"y\"]]" }] };
  const iso = jsReq({ op: "run_batch", language: "0.1", items: [{ id: "A", request: docA }, { id: "B", request: docB }] });
  ok("同名数据集 sample 在两批项中互不串用(4 vs 40)", iso.ok === true && near(Number(iso.items[0].results[1].value), 4, 1e-9) && near(Number(iso.items[1].results[1].value), 40, 1e-9), JSON.stringify(iso).slice(0, 400));

  const fits = jsReq({
    op: "run", language: "0.1", datasets: { d1: { format: "csv", text: "t,y\n0,4\n1,3.1\n2,2.5\n3,2.2\n4,2.05\n", delimiter: ",", hasHeader: true, missing: [], columns: [] }, d2: { format: "csv", text: "t,y\n0,8\n1,6.2\n2,5\n3,4.4\n4,4.1\n", delimiter: ",", hasHeader: true, missing: [], columns: [] } },
    cells: [
      { id: "m", source: "F[t] := A*exp[-k*t]+B" },
      { id: "d1", source: "d1 = dataset[\"d1\"]" }, { id: "d2", source: "d2 = dataset[\"d2\"]" },
      { id: "r1", source: "r1 = fitnl[F, col[d1, \"t\"], col[d1, \"y\"], {2, 0.5, 2}, \"params=A,k,B\"]" },
      { id: "r2", source: "r2 = fitnl[F, col[d2, \"t\"], col[d2, \"y\"], {2, 0.5, 2}, \"params=A,k,B\"]" },
      { id: "a1", source: "r1.A" }, { id: "a2", source: "r2.A" },
      { id: "p1", source: "fitpred[r1, 1]" }, { id: "p2", source: "fitpred[r2, 1]" },
    ],
  });
  ok("同名拟合 r1/r2 参数与预测隔离", fits.ok === true && Math.abs(Number(fits.results.find((x) => x.id === "a1").value) - Number(fits.results.find((x) => x.id === "a2").value)) > 1 && Math.abs(Number(fits.results.find((x) => x.id === "p1").value) - Number(fits.results.find((x) => x.id === "p2").value)) > 1, JSON.stringify(fits.errors || fits.results.map((x) => [x.id, x.value])).slice(0, 400));
  if (fits.ok) {
    const f1 = fits.results.find((x) => x.id === "r1").fitnl;
    const f2 = fits.results.find((x) => x.id === "r2").fitnl;
    ok("同名拟合 r1/r2 元数据/残差/协方差互不覆盖", f1 && f2 && !eq(f1.residualY, f2.residualY) && !eq(f1.covariance, f2.covariance) && f1.params.some((p, i) => p.value !== f2.params[i].value), JSON.stringify({ r1: f1 && f1.params, r2: f2 && f2.params }).slice(0, 300));
  }
}

function cliOk(r) { return "status=" + r.status + " " + String(r.stderr || "").slice(0, 200); }

console.log("\n== E. 模板文档保存重载一致 + store 数据集保留 ==");
{
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "examples", "r31-data.cmeasure"), "utf8"));
  const req = {
    op: "run", language: "0.1",
    cells: doc.cells.map((c) => ({ id: c.id, source: c.source })),
    datasets: doc.settings.datasets,
    labels: (doc.labels || []).map((l) => ({ name: l.name, cell: l.target.cellId, kind: l.target.kind })),
  };
  const r1 = runBoth(req, "模板 r31-data.cmeasure");
  ok("模板全绿运行", r1.ok === true, JSON.stringify(r1.errors || r1).slice(0, 500));
  const r2 = jsReq(JSON.parse(JSON.stringify(req)));
  ok("模板重复运行(重载)逐字节一致", eq(r1, r2));
  const fit = idOf(r1, "c_fit") && idOf(r1, "c_fit").fitnl;
  const pick = (fi, n) => (fi && fi.params || []).find((p) => p.name === n) || {};
  ok("模板 fitnl 参数接近 A=3,k=0.4,B=2(3 位小数 CSV)", fit && fit.status === "ok" && near(pick(fit, "A").value, 3, 0.02) && near(pick(fit, "k").value, 0.4, 0.02) && near(pick(fit, "B").value, 2, 0.02), JSON.stringify(fit && fit.params));
  ok("模板 trapz/diff/interp 结果可用", near(Number(idOf(r1, "c_area").value), 27.4935, 1e-2) && idOf(r1, "c_diff").kind === "sequence" && idOf(r1, "c_interp").kind === "measure", JSON.stringify({ a: idOf(r1, "c_area"), i: idOf(r1, "c_interp") }));

  // store 保留 settings.datasets 并真实重放
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
  };
  const { store } = await import("../../src/web/js/store.mjs");
  const id = store.createTask({ title: "r31 template", cells: doc.cells, settings: doc.settings, labels: doc.labels, captions: doc.captions, refBindings: doc.refBindings });
  const loaded = store.loadTask(id);
  ok("store create/load 保留 settings.datasets", loaded && eq(Object.keys(loaded.doc.settings.datasets), ["sample"]) && loaded.doc.settings.datasets.sample.text === doc.settings.datasets.sample.text);
  const exported = JSON.parse(store.exportTask(id));
  ok("store 导出包含 settings.datasets", exported.settings && exported.settings.datasets && eq(exported.settings.datasets.sample.columns, doc.settings.datasets.sample.columns));
  const imported = store.importCmeasure(store.exportTask(id), (rq) => kernel.runCells(rq));
  ok("store.importCmeasure 携带 datasets 重放通过", imported.ok === true && imported.replay === "passed" && eq(Object.keys(store.loadTask(imported.task.id).doc.settings.datasets), ["sample"]), JSON.stringify(imported.errors || imported).slice(0, 400));
}

console.log("\n== F. 真实 Chrome 端到端:导入预览/映射、游标/误差棒/残差、掩码联动、重载、模板换数据 ==");
{
  const srv = await startStaticServer();
  const app = await launchApp({ url: srv.url });
  const { page, jsErrors, close } = app;
  const until = makeUntil(page);
  const waitIdle = async (label, extra) => {
    return await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        if (t.state.running !== null || t.state.lastRunOk !== true || t.state.kernel.mode !== "worker") return false;
        if (typeof extra === "function") return await extra(t);
        return true;
      } catch (e) { return false; }
    }, 45000, label);
  };
  try {
    await page.goto(srv.url, { waitUntil: "load" });
    await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
    await until(async () => { try { return (await import("/js/app.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, 25000, "worker");

    // ---- 导入模板文档 ----
    await page.setInputFiles("#importFile", path.join(ROOT, "examples", "r31-data.cmeasure"));
    const loaded = await waitIdle("template import", (t) => t.state.cells.length === 11 && t.state.cells.some((c) => c.id === "c_fit" && c.result && c.result.fitnl));
    ok("浏览器导入 R3.1 模板并运行成功", loaded, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      return JSON.stringify({ running: t.state.running, ok: t.state.lastRunOk, n: t.state.cells.length, errs: t.state.cells.filter((c) => c.errors && c.errors.length).map((c) => [c.id, c.errors.map((e) => e.message)]) });
    }).catch(() => "state unavailable"));
    await page.waitForTimeout(500);
    const dom1 = await page.evaluate(() => {
      const chartRoot = document.querySelector('.r2-scatter-root[data-r2-scatter="c_chart"]');
      const svg = chartRoot && chartRoot.querySelector("svg.r2-scatter-svg");
      const resid = document.querySelector(".r2-fitnl-residual");
      const dsTable = document.querySelector('.r2-table-root[data-r2-table="c_ds"]');
      return {
        chartKind: chartRoot && chartRoot.getAttribute("data-chart-kind"),
        points: svg && svg.getAttribute("data-point-count"),
        errBars: svg && svg.getAttribute("data-errorbar-count"),
        errBarLines: document.querySelectorAll('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-errorbars line.r2-errorbar-y').length,
        maskBar: !!chartRoot && !!chartRoot.querySelector(".r2-mask-bar"),
        residualCount: resid && resid.getAttribute("data-residual-count"),
        residPoints: document.querySelectorAll(".r2-fitnl-resid-point").length,
        dsRows: dsTable && dsTable.querySelectorAll("tbody tr").length,
        dsFirstRowKey: dsTable && dsTable.querySelector("tbody tr") && dsTable.querySelector("tbody tr").getAttribute("data-row-key"),
      };
    });
    ok("模板图 dataset 类型/10 点/10 误差棒/掩码栏", dom1.chartKind === "dataset" && dom1.points === "10" && dom1.errBars === "10" && dom1.errBarLines >= 10 && dom1.maskBar, JSON.stringify(dom1));
    ok("残留子图 10 点;数据表 11 行且首行键=2(原始行号)", dom1.residualCount === "10" && dom1.residPoints === 10 && dom1.dsRows === 11 && dom1.dsFirstRowKey === "2", JSON.stringify(dom1));

    // ---- 主图与残差图游标 ----
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] svg.r2-scatter-svg').scrollIntoViewIfNeeded();
    const svgBox = await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] svg.r2-scatter-svg').boundingBox();
    await page.mouse.move(svgBox.x + svgBox.width * 0.5, svgBox.y + svgBox.height * 0.5);
    await page.waitForTimeout(200);
    const cur = await page.evaluate(() => {
      const r = document.querySelector('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-cursor-readout');
      const svg = document.querySelector('.r2-scatter-root[data-r2-scatter="c_chart"] svg.r2-scatter-svg');
      return { active: r && r.getAttribute("data-cursor-active"), text: r && r.textContent, cx: svg && svg.getAttribute("data-cursor-x"), cy: svg && svg.getAttribute("data-cursor-y") };
    });
    ok("主图游标:active=1 且显示 x=/y= 坐标", cur.active === "1" && /x=/.test(cur.text) && /y=/.test(cur.text) && cur.cx !== null && cur.cy !== null, JSON.stringify(cur));
    await page.locator('.r2-fitnl-residual svg.r2-fitnl-residual-svg').scrollIntoViewIfNeeded();
    const rBox = await page.locator('.r2-fitnl-residual svg.r2-fitnl-residual-svg').boundingBox();
    await page.mouse.move(rBox.x + rBox.width * 0.5, rBox.y + rBox.height * 0.5);
    await page.waitForTimeout(200);
    const rcur = await page.evaluate(() => {
      const r = document.querySelector(".r2-residual-readout");
      return { active: r && r.getAttribute("data-residual-cursor"), text: r && r.textContent };
    });
    ok("残差子图游标显示点号与残差值", rcur.active === "1" && /残差=/.test(rcur.text), JSON.stringify(rcur));

    // ---- 掩码:区间选择改现有 mask → 图形同步 → 改表达式同步 → 撤销 ----
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-lo').fill("2");
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-hi').fill("4");
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-interval').click();
    const afterInterval = await waitIdle("interval mask", (t) => {
      const c = t.state.cells.find((x) => x.id === "c_mask");
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return c && c.source.includes("time >= 2 and time <= 4") && ch && ch.result && ch.result.points.length === 3;
    });
    ok("区间选择更新现有可编辑 mask 表达式并同步图形(3 点)", afterInterval, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      return JSON.stringify({ m: (t.state.cells.find((x) => x.id === "c_mask") || {}).source, n: ((t.state.cells.find((x) => x.id === "c_chart") || {}).result || {}).points && t.state.cells.find((x) => x.id === "c_chart").result.points.length });
    }).catch(() => ""));

    // 直接改 mask 单元格表达式 → 图形同步
    await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_mask");
      const objs = t.state.cellEls.get("c_mask");
      c.source = "m = mask[ds, \"time >= 1 and time <= 3\", \"keep\"]";
      objs.source.value = c.source;
      objs.source.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const afterEdit = await waitIdle("edit mask cell", (t) => {
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return ch && ch.result && ch.result.points.length === 3 && JSON.stringify(ch.result.points.map((p) => p.key)) === JSON.stringify(["3", "4", "5"]);
    });
    ok("改表达式后图形同步(行键 3,4,5)", afterEdit, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return JSON.stringify(ch && ch.result && ch.result.points && ch.result.points.map((p) => p.key));
    }).catch(() => ""));

    // 撤销掩码 → 恢复原表达式与 10 点
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-undo').click();
    const afterUndo1 = await waitIdle("undo interval mask", (t) => {
      const c = t.state.cells.find((x) => x.id === "c_mask");
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return c && c.source.includes("time >= 0 and time <= 10") && ch && ch.result && ch.result.points.length === 10;
    });
    ok("撤销掩码恢复原 mask 表达式与 10 点", afterUndo1);

    // ---- 区间排除新建链式 mask 表达式,再撤销 ----
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-lo').fill("2");
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-hi').fill("4");
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-exclude-interval').click();
    const afterExcl = await waitIdle("interval exclude", (t) => {
      const mc = t.state.cells.find((c) => /^\s*m\d+\s*=\s*mask\[/.test(c.source) && c.source.includes("exclude"));
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return !!mc && ch && ch.result && ch.result.points.length === 7;
    });
    ok("区间排除生成可编辑新掩码表达式(排除 3 点→7 点)", afterExcl, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      return JSON.stringify({ cells: t.state.cells.map((c) => c.source).filter((s) => s.includes("mask[")), src: (t.state.cells.find((x) => x.id === "c_chart") || {}).source });
    }).catch(() => ""));
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-undo').click();
    const afterUndo2 = await waitIdle("undo exclude", (t) => {
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return t.state.cells.length === 11 && ch && ch.result && ch.result.points.length === 10;
    });
    ok("撤销新建掩码删除单元格并恢复 10 点", afterUndo2);

    // ---- 框选排除 ----
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-box').click();
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] svg.r2-scatter-svg').scrollIntoViewIfNeeded();
    const box2 = await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] svg.r2-scatter-svg').boundingBox();
    const x0 = box2.x + box2.width * 0.12, y0 = box2.y + box2.height * 0.12;
    const x1 = box2.x + box2.width * 0.55, y1 = box2.y + box2.height * 0.72;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: 6 });
    await page.mouse.up();
    const afterBox = await waitIdle("box exclude", (t) => {
      const mc = t.state.cells.find((c) => /^\s*m\d+\s*=\s*mask\[/.test(c.source) && c.source.includes("exclude") && c.source.includes("signal"));
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return !!mc && ch && ch.result && ch.result.points.length < 10 && ch.result.points.length > 0;
    });
    ok("框选排除生成含 time/signal 条件的可编辑 mask 表达式且点数减少", afterBox, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return JSON.stringify({ mask: t.state.cells.map((c) => c.source).find((s) => /^\s*m\d+\s*=\s*mask\[/.test(s)), n: ch && ch.result && ch.result.points.length });
    }).catch(() => ""));
    await page.locator('.r2-scatter-root[data-r2-scatter="c_chart"] .r2-mask-undo').click();
    const afterUndo3 = await waitIdle("undo box", (t) => {
      const ch = t.state.cells.find((x) => x.id === "c_chart");
      return t.state.cells.length === 11 && ch && ch.result && ch.result.points.length === 10;
    });
    ok("撤销框选掩码恢复 10 点", afterUndo3);

    // ---- 重载页面后结果一致 ----
    const beforeReloadFit = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.fitnl;
      const area = t.state.cells.find((c) => c.id === "c_area").result.value;
      return JSON.stringify({ p: f.params.map((x) => x.value), area, mask: t.state.cells.find((c) => c.id === "c_mask").source });
    });
    await page.reload({ waitUntil: "load" });
    const reloaded = await waitIdle("template reload", (t) => {
      const c = t.state.cells.find((x) => x.id === "c_fit");
      return t.state.cells.length === 11 && c && c.result && c.result.fitnl && c.result.fitnl.params.length === 3;
    });
    const afterReloadFit = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.fitnl;
      const area = t.state.cells.find((c) => c.id === "c_area").result.value;
      return JSON.stringify({ p: f.params.map((x) => x.value), area, mask: t.state.cells.find((c) => c.id === "c_mask").source });
    });
    ok("页面重载后模板结果(参数/积分/掩码)与重载前一致", reloaded && beforeReloadFit === afterReloadFit, beforeReloadFit + " vs " + afterReloadFit);

    // ---- 导入 CSV 预览/列名单位映射/缺测/原始行号 → 创建数据集+图形 ----
    await page.setInputFiles("#importDataFile", path.join(ROOT, "examples", "sample.csv"));
    await page.waitForSelector("#r31ImportDialog", { timeout: 15000 });
    const dlg = await page.evaluate(() => {
      const d = document.querySelector("#r31ImportDialog");
      const rows = Array.from(d.querySelectorAll(".r31-preview-table tbody tr"));
      const missRow = d.querySelector('.r31-preview-table tr[data-line="7"]');
      return {
        summary: (d.querySelector(".r31-import-summary") || {}).textContent || "",
        mapRows: d.querySelectorAll(".r31-mapping tbody tr").length,
        rowLines: rows.map((r) => r.getAttribute("data-line")),
        missCells: missRow ? Array.from(missRow.querySelectorAll("td")).map((td) => [td.getAttribute("data-state"), td.textContent]) : [],
        unit0: (d.querySelector('.r31-mapping tr[data-col-index="0"] .r31-col-unit') || {}).value,
        name2: (d.querySelector('.r31-mapping tr[data-col-index="2"] .r31-col-name') || {}).value,
      };
    });
    ok("导入对话框:预览含原始行号 2..12 与第 7 行缺测 —", dlg.summary.includes("CSV") && dlg.mapRows === 4 && dlg.rowLines[0] === "2" && dlg.rowLines.length === 11 && dlg.missCells.some(([st, tx]) => st === "missing" && tx === "—"), JSON.stringify(dlg));
    ok("映射默认带表头单位 s 与 sigma 列名", dlg.unit0 === "s" && dlg.name2 === "sigma", JSON.stringify({ u: dlg.unit0, n: dlg.name2 }));
    // 设置名称、sigma 作为 signal 的误差列、忽略 note
    await page.locator("#r31DatasetName").fill("imported");
    await page.locator('.r31-mapping tr[data-col-index="2"] .r31-col-error').selectOption("signal");
    await page.locator('.r31-mapping tr[data-col-index="3"] .r31-col-include').uncheck();
    await page.locator("#r31ConfirmImport").click();
    await page.waitForSelector("#r31ImportDialog", { state: "detached", timeout: 15000 });
    const importedOk = await waitIdle("ui import csv", (t) => {
      const dsCell = t.state.cells.find((c) => /ds_imported\s*=\s*dataset\["imported"\]/.test(c.source));
      const chartCell = t.state.cells.find((c) => /chart_imported\s*=\s*scatter\[/.test(c.source));
      return !!dsCell && dsCell.result && dsCell.result.rowKeys && dsCell.result.rowKeys.length === 11 &&
        !!chartCell && chartCell.result && chartCell.result.chartKind === "dataset" && chartCell.result.points.length === 10 &&
        t.state.cells.length === 13;
    });
    ok("UI 导入 CSV 创建数据集表(11 行)+ 散点图(10 点)", importedOk, await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      return JSON.stringify({ n: t.state.cells.length, srcs: t.state.cells.map((c) => c.source), datasets: Object.keys((t.state.projectSettings || {}).datasets || {}) }).slice(0, 600);
    }).catch(() => ""));
    const impDom = await page.evaluate(() => {
      const dsCell = Array.from(document.querySelectorAll(".r2-table-root")).find((r) => r.getAttribute("data-r2-table") && r.closest("section.cell") && r.closest("section.cell").querySelector("textarea").value.includes("ds_imported"));
      const miss = dsCell && dsCell.querySelector('tbody tr[data-row-key="7"] td[data-col-key="signal"]');
      const charts = Array.from(document.querySelectorAll(".r2-scatter-root[data-chart-kind=\"dataset\"]"));
      const newChart = charts[charts.length - 1];
      const svg = newChart && newChart.querySelector("svg.r2-scatter-svg");
      return {
        hasDsTable: !!dsCell,
        missState: miss && miss.getAttribute("data-state"),
        missText: miss && miss.textContent,
        errBars: svg && svg.getAttribute("data-errorbar-count"),
        points: svg && svg.getAttribute("data-point-count"),
        dsMeta: Array.from(dsCell ? dsCell.querySelectorAll("thead th") : []).map((th) => th.getAttribute("data-col-key")).filter(Boolean),
      };
    });
    ok("导入表保留原始行号缺测(行键7状态 missing)且图带 10 误差棒", impDom.hasDsTable && impDom.missState === "missing" && impDom.missText === "—" && impDom.errBars === "10" && impDom.points === "10" && eq(impDom.dsMeta, ["row", "time", "signal"]), JSON.stringify(impDom));

    // 导入后的任务重载一致(数据集持久化)
    await page.waitForTimeout(700);
    const impBefore = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const ds = JSON.parse(JSON.stringify(t.buildDoc().settings.datasets));
      const chart = t.state.cells.find((c) => /chart_imported\s*=\s*scatter\[/.test(c.source));
      return JSON.stringify({ keys: Object.keys(ds), cols: ds.imported && ds.imported.columns, n: chart && chart.result && chart.result.points.length, fit: t.state.cells.find((c) => c.id === "c_fit").result.fitnl.params.map((p) => p.value) });
    });
    await page.reload({ waitUntil: "load" });
    const impReloaded = await waitIdle("imported reload", (t) => {
      const dsCell = t.state.cells.find((c) => /ds_imported\s*=\s*dataset\["imported"\]/.test(c.source));
      const chartCell = t.state.cells.find((c) => /chart_imported\s*=\s*scatter\[/.test(c.source));
      return t.state.cells.length === 13 && dsCell && dsCell.result && dsCell.result.rowKeys.length === 11 && chartCell && chartCell.result && chartCell.result.points.length === 10;
    });
    const impAfter = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const ds = JSON.parse(JSON.stringify(t.buildDoc().settings.datasets));
      const chart = t.state.cells.find((c) => /chart_imported\s*=\s*scatter\[/.test(c.source));
      return JSON.stringify({ keys: Object.keys(ds), cols: ds.imported && ds.imported.columns, n: chart && chart.result && chart.result.points.length, fit: t.state.cells.find((c) => c.id === "c_fit").result.fitnl.params.map((p) => p.value) });
    });
    ok("导入数据集与结果重载后一致", impReloaded && impBefore === impAfter, impBefore.slice(0, 300) + " vs " + impAfter.slice(0, 300));

    // ---- 模板换数据自动重算(sample.csv → sample2.csv,同名 sample 替换) ----
    // 在当前模板任务(还包含刚导入的 imported 数据集)上替换 sample,验证所有引用单元格自动重算
    const beforeSwap = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.fitnl;
      return JSON.stringify({ a: f.params[0].value, k: f.params[1].value, area: t.state.cells.find((c) => c.id === "c_area").result.value, n: f.effectivePoints });
    });
    await page.setInputFiles("#importDataFile", path.join(ROOT, "examples", "sample2.csv"));
    await page.waitForSelector("#r31ImportDialog", { timeout: 15000 });
    await page.locator("#r31DatasetName").fill("sample");
    await page.waitForTimeout(100);
    const replaceUi = await page.evaluate(() => ({
      hint: (document.querySelector(".r31-replace-hint") || {}).textContent || "",
      btn: (document.querySelector("#r31ConfirmImport") || {}).textContent || "",
    }));
    ok("替换同名数据集提示与按钮文案", /替换已有数据集/.test(replaceUi.hint) && replaceUi.btn.includes("替换数据并重算"), JSON.stringify(replaceUi));
    await page.locator("#r31ConfirmImport").click();
    await page.waitForSelector("#r31ImportDialog", { state: "detached", timeout: 15000 });
    const swapped = await waitIdle("template swap", (t) => {
      const f = t.state.cells.find((c) => c.id === "c_fit").result.fitnl;
      return t.state.cells.length === 13 && f && Math.abs(f.params[0].value - 2) <= 0.06 && Math.abs(f.params[1].value - 0.7) <= 0.03 && f.effectivePoints === 9;
    });
    const afterSwap = await page.evaluate(async () => {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((c) => c.id === "c_fit").result.fitnl;
      return JSON.stringify({ a: f.params[0].value, k: f.params[1].value, area: t.state.cells.find((c) => c.id === "c_area").result.value, n: f.effectivePoints });
    });
    ok("模板换数据(sample2.csv)自动重算:A≈2,k≈0.7,有效点 9,积分变化", swapped && beforeSwap !== afterSwap, beforeSwap + " -> " + afterSwap);
    await page.waitForTimeout(700);
    await page.reload({ waitUntil: "load" });
    const swapReloaded = await waitIdle("swap reload", (t) => {
      const f = t.state.cells.find((c) => c.id === "c_fit");
      return t.state.cells.length === 13 && f && f.result && f.result.fitnl && Math.abs(f.result.fitnl.params[0].value - 2) <= 0.06 && f.result.fitnl.effectivePoints === 9;
    });
    ok("模板换数据后重载仍保持新结果", swapReloaded);

    ok("页面全流程无 pageerror/console error", jsErrors.length === 0, JSON.stringify(jsErrors.slice(0, 5)));
  } finally {
    await close();
    await srv.close();
  }
}

function eqJS(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

console.log(`\n[r31] passed ${passed}, failed ${failed}`);
if (failed > 0) {
  console.error("FAILURES:", failures.join(" | "));
  process.exit(1);
}
