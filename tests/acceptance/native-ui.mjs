// Cairn Measure · 原生桌面界面验收（Windows 优先，独立原型目录 native-ui）
// 运行: node tests/acceptance/native-ui.mjs
// 覆盖：构建 native-ui、实机窗口启动、Web(JS kernel) 与 native(batch) 结果对比、
//       .cmeasure 编辑/另存/重载往返、未知字段保留、写入失败、错误定位、损坏文档、
//       中文路径、大表异步计算/取消/重跑、截图与无障碍/主题/导入白盒测试。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, loadKernel, moonExe, moonEnv, findBatch } from "../support/harness.mjs";

const NATIVE_UI = path.join(ROOT, "native-ui");
const APP_EXE = path.join(NATIVE_UI, "_build", "native", process.env.CAIRN_UI_PROFILE === "release" ? "release" : "debug", "build", "yyd-C-2009", "cairn-measure-native-ui", "app", "app.exe");
const DEMO = path.join(ROOT, "examples", "demo.cmeasure");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cairn-native-ui-"));

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 800))); }
}
const near = (a, b, tol = 1e-9) => typeof a === "number" && typeof b === "number" && (a === b || Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)));
function deepNear(a, b, at = "$") {
  if (typeof a === "number" && typeof b === "number") return near(a, b);
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return at + ".length " + a.length + " != " + b.length;
    for (let i = 0; i < a.length; i++) { const r = deepNear(a[i], b[i], at + "[" + i + "]"); if (r !== true) return r; }
    return true;
  }
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.join(",") !== kb.join(",")) return at + ".keys " + ka.join("|") + " != " + kb.join("|");
    for (const k of ka) { const r = deepNear(a[k], b[k], at + "." + k); if (r !== true) return r; }
    return true;
  }
  return at + " " + JSON.stringify(a) + " != " + JSON.stringify(b);
}
function runApp(args, timeout = 60000) {
  const r = spawnSync(APP_EXE, args, { encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CAIRN_BATCH_EXE: process.env.CAIRN_BATCH_EXE || findBatch() || "" } });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
}
function readJson(p) { return JSON.parse(fs.readFileSync(p, "utf8")); }
function writeJson(p, obj) { fs.writeFileSync(p, JSON.stringify(obj, null, 2), "utf8"); }

/* ---------------- 构建 ---------------- */
console.log("\n[0] 构建 native-ui 与依赖核验");
ok("batch.exe 可定位", !!findBatch(), "先运行 moon build --target native");
const build = spawnSync(moonExe(), ["build", "--target", "native", "app"], { cwd: NATIVE_UI, env: moonEnv(), encoding: "utf8", timeout: 600000 });
ok("moon build --target native app", build.status === 0, (build.stdout || "") + (build.stderr || "").slice(-2000));
ok("native-ui app.exe 存在", fs.existsSync(APP_EXE), APP_EXE);
if (!fs.existsSync(APP_EXE)) { console.error("无法继续：app.exe 缺失"); process.exit(1); }

/* ---------------- A. Web vs native 结果对比 ---------------- */
console.log("\n[A] Web(JS kernel) 与 native(batch) 结果一致 + 实机截图");
const demoText = fs.readFileSync(DEMO, "utf8");
const demo = JSON.parse(demoText);
const copyCn = path.join(TMP, "演示 副本.cmeasure");
fs.writeFileSync(copyCn, demoText, "utf8");
const rawPath = path.join(TMP, "native-raw.json");
const shotPath = path.join(TMP, "native-demo.png");
const tA = Date.now();
const runA = runApp(["--open", copyCn, "--dump-raw", rawPath, "--screenshot", shotPath, "--quit-ms", "2400"]);
const elapsedA = Date.now() - tA;
ok("A 实机窗口正常启动并退出", runA.status === 0 && runA.stdout.includes("AUTO_RAW_OK") && runA.stdout.includes("Cairn Measure native-ui exited"), runA.stdout + runA.stderr.slice(-500));
ok("A 截图生成且为 PNG", fs.existsSync(shotPath) && fs.readFileSync(shotPath).subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), "missing PNG");
console.log("  (实测 open+异步计算+截图+退出耗时 " + elapsedA + " ms)");

// 构造与 native build_run_request 相同的 run 请求
function buildNativeRequest(doc) {
  const live = new Set(doc.cells.map((c) => c.id));
  const req = {
    op: "run",
    language: "0.1",
    sampling: { tolerance: 0.000001, maxSamples: 4096 },
    cells: doc.cells.filter((c) => String(c.source || "").trim() !== "").map((c) => ({ id: c.id, source: c.source })),
  };
  const labels = [];
  for (const l of (doc.labels || [])) {
    if (!l || !l.target || (l.origin || "") === "expr") continue;
    if (!live.has(l.target.cellId)) continue;
    const item = { name: String(l.name || ""), cell: String(l.target.cellId), kind: String(l.target.kind || "result") };
    if (l.target.layerId) item.layerId = String(l.target.layerId);
    labels.push(item);
  }
  if (labels.length) req.labels = labels;
  const overlays = {};
  const sui = (doc.settings && doc.settings.scatterUI) || {};
  for (const cid of Object.keys(sui)) {
    const ui = sui[cid];
    if (!ui || !live.has(cid)) continue;
    const mode = ui.mode || "formula";
    if (mode === "manual" || mode === "table") continue;
    if (!Array.isArray(ui.layers) || !ui.layers.length) continue;
    const layers = [];
    for (const l of ui.layers) {
      if (!l || !l.id) continue;
      layers.push({ id: String(l.id), name: String(l.name == null ? (l.expr || l.id) : l.name), expr: String(l.expr == null ? "" : l.expr), color: String(l.color || ""), style: String(l.style || ""), hidden: !!l.hidden });
    }
    if (layers.length) overlays[cid] = layers;
  }
  if (Object.keys(overlays).length) req.overlays = overlays;
  if (doc.settings && doc.settings.datasets && Object.keys(doc.settings.datasets).length) req.datasets = doc.settings.datasets;
  return req;
}
const reqDemo = buildNativeRequest(demo);
const kernel = loadKernel();
let jsResp = null;
try { jsResp = JSON.parse(kernel.runCells(JSON.stringify(reqDemo))); } catch (e) { ok("A JS kernel 运行", false, String(e)); }
if (jsResp && fs.existsSync(rawPath)) {
  ok("A JS kernel 响应 ok=true", jsResp.ok === true, JSON.stringify(jsResp.errors || []).slice(0, 300));
  const nativeMap = readJson(rawPath);
  const jsMap = {};
  for (const r of (jsResp.results || [])) jsMap[r.id] = r;
  ok("A 结果 id 集合一致", Object.keys(nativeMap).sort().join(",") === Object.keys(jsMap).sort().join(","), Object.keys(nativeMap).join(",") + " vs " + Object.keys(jsMap).join(","));
  const diff = deepNear(nativeMap, jsMap);
  ok("A Web 与 native 结果逐字段数值一致", diff === true, diff);
} else {
  ok("A 原生 raw 导出存在", fs.existsSync(rawPath), rawPath);
}

/* ---------------- B. 未知字段保留往返 ---------------- */
console.log("\n[B] 示例副本往返 + 未知字段保留");
const enriched = JSON.parse(demoText);
enriched.x_top_unknown = { nested: [1, "保留"] };
enriched.cells[0].x_cell_unknown = "cell-keep";
enriched.settings.x_setting_unknown = true;
const enrichedPath = path.join(TMP, "未知字段.cmeasure");
const enrichedOut = path.join(TMP, "未知字段 另存.cmeasure");
fs.writeFileSync(enrichedPath, JSON.stringify(enriched), "utf8");
const runB = runApp(["--open", enrichedPath, "--save-as", enrichedOut, "--quit-ms", "1600"]);
ok("B 另存成功", runB.status === 0 && runB.stdout.includes("AUTO_SAVE_OK"), runB.stdout);
if (fs.existsSync(enrichedOut)) {
  const back = readJson(enrichedOut);
  ok("B 往返文档语义相等", JSON.stringify(back) === JSON.stringify(enriched), "JSON differs");
  ok("B 顶层/cell/settings 未知字段保留",
    back.x_top_unknown && back.cells[0].x_cell_unknown === "cell-keep" && back.settings.x_setting_unknown === true,
    JSON.stringify({ t: back.x_top_unknown, c: back.cells[0].x_cell_unknown, s: back.settings.x_setting_unknown }));
}

/* ---------------- C. 编辑/另存/重载/中文路径 ---------------- */
console.log("\n[C] 编辑 → 另存（中文路径）→ 重载");
const editOut = path.join(TMP, "编辑 输出.cmeasure");
const editDump = path.join(TMP, "edit-summary.json");
const beforeEdit = fs.readFileSync(copyCn, "utf8");
const runC = runApp(["--open", copyCn, "--set", "c_it", "it = t in 0..2", "--save-as", editOut, "--reload", "--dump", editDump, "--quit-ms", "5000"]);
ok("C 保存与重载输出", runC.status === 0 && runC.stdout.includes("AUTO_SAVE_OK") && runC.stdout.includes("AUTO_RELOAD_OK"), runC.stdout);
ok("C 原文件未被改动", fs.readFileSync(copyCn, "utf8") === beforeEdit, "changed");
if (fs.existsSync(editOut)) {
  const ed = readJson(editOut);
  ok("C 另存文档含编辑后的源", ed.cells[1].source === "it = t in 0..2", ed.cells[1].source);
  ok("C 既定字段保留", !!(ed.settings && ed.labels && ed.captions && ed.refBindings), "missing fields");
}
if (fs.existsSync(editDump)) {
  const d = readJson(editDump);
  const cIt = d.cells.find((c) => c.id === "c_it");
  ok("C 重载后 dirty=false", d.dirty === false, JSON.stringify(d.dirty));
  ok("C 重载后源为编辑值", cIt && cIt.source === "it = t in 0..2", JSON.stringify(cIt));
  ok("C 重载后计算结果为 3 项", cIt && String(cIt.result).includes("3 项"), cIt && cIt.result);
  ok("C 状态为计算完成", String(d.status).includes("计算完成"), d.status);
  ok("C 窗口 DPI 已记录", typeof d.dpi === "number" && d.dpi > 0, d.dpi);
}

/* ---------------- D. 写入失败 ---------------- */
console.log("\n[D] 写入失败：原文件保持、dirty 保留");
const badOut = path.join(TMP, "no_such_dir_xyz", "out.cmeasure");
const failDump = path.join(TMP, "fail-summary.json");
const beforeFail = fs.readFileSync(copyCn, "utf8");
const runD = runApp(["--open", copyCn, "--set", "c_it", "it = t in 0..1", "--save-as", badOut, "--dump", failDump, "--quit-ms", "5000"]);
ok("D 报告保存失败", runD.stdout.includes("AUTO_SAVE_ERR"), runD.stdout);
ok("D 失败写入不破坏原文件", fs.readFileSync(copyCn, "utf8") === beforeFail, "changed");
ok("D 失败目标不存在", !fs.existsSync(badOut), "exists");
if (fs.existsSync(failDump)) {
  const d = readJson(failDump);
  ok("D 失败后 dirty=true", d.dirty === true, JSON.stringify(d.dirty));
  ok("D banner 提示保存失败", String(d.banner).includes("保存失败"), d.banner);
}

/* ---------------- E. 过期响应与错误定位 ---------------- */
console.log("\n[E] 过期响应丢弃 + 错误定位");
const staleDump = path.join(TMP, "stale-summary.json");
const runE = runApp(["--open", copyCn, "--set-later", "20", "c_it", "it = t in 0..1", "--set-later", "420", "c_it", "it = t in 0..4", "--dump", staleDump, "--quit-ms", "2600"]);
ok("E 过期响应场景正常退出", runE.status === 0, runE.stdout);
if (fs.existsSync(staleDump)) {
  const d = readJson(staleDump);
  const cIt = d.cells.find((c) => c.id === "c_it");
  ok("E 最终结果为最新编辑(5 项)", cIt && String(cIt.result).includes("5 项"), cIt && cIt.result);
  ok("E 最终状态计算完成", String(d.status).includes("计算完成"), d.status);
}
const errDump = path.join(TMP, "err-summary.json");
const runErr = runApp(["--open", copyCn, "--set", "c_y", "y = {0,1", "--dump", errDump, "--quit-ms", "2400"]);
ok("E 错误场景正常退出", runErr.status === 0, runErr.stdout);
if (fs.existsSync(errDump)) {
  const d = readJson(errDump);
  const cy = d.cells.find((c) => c.id === "c_y");
  ok("E 错误码与行列定位", cy && /\[syntax\]/.test(cy.error) && cy.error.includes("行") && cy.error.includes("列"), cy && cy.error);
  ok("E 错误状态标记", cy && String(cy.status).includes("错误"), cy && cy.status);
}

/* ---------------- F. 损坏文档 ---------------- */
console.log("\n[F] 损坏文档不崩溃");
const corruptPath = path.join(TMP, "损坏文档.cmeasure");
fs.writeFileSync(corruptPath, "{ this is not valid json", "utf8");
const corruptDump = path.join(TMP, "corrupt-summary.json");
const runF = runApp(["--open", corruptPath, "--dump", corruptDump, "--quit-ms", "1400"]);
ok("F 损坏文档启动不崩溃", runF.status === 0 && runF.stdout.includes("Cairn Measure native-ui exited"), runF.stdout + runF.stderr.slice(-300));
if (fs.existsSync(corruptDump)) {
  const d = readJson(corruptDump);
  ok("F 显示打开失败/JSON 错误横幅", String(d.banner).includes("无法打开") || String(d.banner).includes("JSON"), d.banner);
}

/* ---------------- G. 导入预览/单位映射/掩码示例 ---------------- */
console.log("\n[G] CSV 导入预览/单位与误差列映射 + 掩码示例");
const importDump = path.join(TMP, "import-summary.json");
const importRaw = path.join(TMP, "import-raw.json");
const runG = runApp(["--import", path.join(ROOT, "examples", "sample.csv"), "--import-apply", "--import-error", "sigma=signal", "--dump", importDump, "--dump-raw", importRaw, "--quit-ms", "2400"]);
ok("G 导入并自动重算成功", runG.status === 0 && runG.stdout.includes("AUTO_IMPORT_OK"), runG.stdout);
if (fs.existsSync(importDump)) {
  const d = readJson(importDump);
  const hasDs = d.cells.some((c) => c.source.includes('dataset["sample"]') && String(c.result).includes("表格"));
  const hasChart = d.cells.some((c) => c.source.includes("scatter[") && String(c.result).includes("图表"));
  ok("G 添加数据集单元格并算出表格", hasDs, JSON.stringify(d.cells.map((c) => [c.id, c.result]).slice(0, 4)));
  ok("G 添加散点单元格并算出图表", hasChart, JSON.stringify(d.cells.map((c) => [c.id, c.result])));
}
if (fs.existsSync(importRaw)) {
  const raw = readJson(importRaw);
  const tbl = Object.values(raw).find((r) => r && r.kind === "table");
  const timeCol = tbl && tbl.columns && tbl.columns.find((c) => c.name === "time");
  const sigCol = tbl && tbl.columns && tbl.columns.find((c) => c.name === "signal");
  const firstSig = sigCol && sigCol.cells && sigCol.cells.find((c) => c.state === "valid");
  ok("G 表头单位映射进入列（time 单位 s）", timeCol && timeCol.unit === "s" && timeCol.cells[0].value.unit === "s", JSON.stringify(timeCol && { u: timeCol.unit, v: timeCol.cells[0] }));
  ok("G 误差列映射合并为测量不确定度（signal ±0.05）", firstSig && firstSig.value.kind === "measure" && near(firstSig.value.uncertainty, 0.05, 1e-9), JSON.stringify(firstSig && firstSig.value));
} else {
  ok("G 导入 raw 导出存在", false, importRaw);
}
const r31Dump = path.join(TMP, "r31-summary.json");
const runG2 = runApp(["--open", path.join(ROOT, "examples", "r31-data.cmeasure"), "--dump", r31Dump, "--quit-ms", "2400"]);
ok("G r31-data 示例打开并计算", runG2.status === 0 && runG2.stdout.includes("AUTO_DUMP_OK"), runG2.stdout);
if (fs.existsSync(r31Dump)) {
  const d = readJson(r31Dump);
  ok("G 掩码/表格/拟合结果均完成", String(d.status).includes("计算完成") && d.cells.some((c) => c.source.includes("mask[") && String(c.result).includes("表格")) && d.cells.some((c) => c.source.includes("fitnl[") && String(c.result).includes("拟合")), d.status);
}

/* ---------------- H. 大数据 + 取消 + 重跑 ---------------- */
console.log("\n[H] 大数据异步计算、取消与重跑");
const bigRows = 8000;
const csvLines = ["t [s],v"];
for (let i = 0; i < bigRows; i++) csvLines.push(i + "," + (Math.sin(i / 50) * 5 + 10).toFixed(4));
const bigCsv = csvLines.join("\n") + "\n";
const bigDoc = {
  schema: 1, language: "0.1", id: "big", title: "大数据压力样例", revision: 1,
  cells: [
    { id: "c_ds", source: 'ds = dataset["big"]' },
    { id: "c_mask", source: 'm = mask[ds, "t >= 100 and t <= 7000"]' },
    { id: "c_col", source: 'v = col[m, "v"]' },
    { id: "c_chart", source: 'chart = scatter[m, "t", "v"]' },
  ],
  settings: {
    uncertaintyDigits: 2, notation: "auto",
    datasets: { big: { format: "csv", delimiter: ",", hasHeader: true, missing: [], columns: [
      { source: "t [s]", name: "t", unit: "s", errorOf: "", ignore: false },
      { source: "v", name: "v", unit: "", errorOf: "", ignore: false },
    ], text: bigCsv } },
  },
  view: { cell: null, cursor: 0, scroll: 0 },
};
const bigPath = path.join(TMP, "大数据 样例.cmeasure");
const bigOut = path.join(TMP, "大数据 另存.cmeasure");
fs.writeFileSync(bigPath, JSON.stringify(bigDoc), "utf8");
const cancelDump = path.join(TMP, "cancel-summary.json");
const tH1 = Date.now();
const runH1 = runApp(["--open", bigPath, "--cancel-ms", "25", "--dump", cancelDump, "--quit-ms", "2350"], 60000);
const cancelElapsed = Date.now() - tH1;
ok("H 取消场景正常退出（不崩溃）", runH1.status === 0 && runH1.stdout.includes("AUTO_DUMP_OK"), runH1.stdout + runH1.stderr.slice(-200));
ok("H 取消场景摘要文件存在", fs.existsSync(cancelDump), cancelDump);
if (fs.existsSync(cancelDump)) {
  const d = readJson(cancelDump);
  ok("H 取消后状态为已取消（或已在 25ms 内完成）", String(d.status).includes("已取消") || String(d.status).includes("计算完成"), d.status);
  console.log("  (取消场景耗时 " + cancelElapsed + " ms, 状态=" + d.status + ")");
}
const rerunDump = path.join(TMP, "rerun-summary.json");
const shotBig = path.join(TMP, "big-chart.png");
const runH2 = runApp(["--open", bigPath, "--cancel-ms", "25", "--rerun-ms", "500", "--scroll", "300", "--screenshot", shotBig, "--dump", rerunDump, "--quit-ms", "3400"], 90000);
ok("H 取消后重跑正常退出", runH2.status === 0, runH2.stdout + runH2.stderr.slice(-300));
if (fs.existsSync(rerunDump)) {
  const d = readJson(rerunDump);
  ok("H 重跑后计算完成", String(d.status).includes("计算完成"), d.status);
  ok("H 大表结果含掩码行数", d.cells.some((c) => c.id === "c_mask" && String(c.result).includes("表格")), JSON.stringify(d.cells.map((c) => [c.id, String(c.result).slice(0, 80)])));
  console.log("  (重跑状态=" + d.status + ")");
}
ok("H 大数据文档可另存重开", (() => {
  const rr = runApp(["--open", bigPath, "--save-as", bigOut, "--quit-ms", "1800"], 60000);
  return rr.status === 0 && rr.stdout.includes("AUTO_SAVE_OK") && fs.existsSync(bigOut) && fs.statSync(bigOut).size > 100000;
})(), "save failed");
const leftoverTmp = fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith("cairn-ui-")).length;
ok("H 无遗留 cairn-ui 临时文件（当前 TEMP 计数 " + leftoverTmp + "）", leftoverTmp === 0, "leftover=" + leftoverTmp);

/* ---------------- I. 白盒交互测试（主题/无障碍/中文输入/CSV/撤销重做/数据表） ---------------- */
console.log("\n[I] native-ui 白盒与无头交互测试");
const testRun = spawnSync(moonExe(), ["test", "--target", "native", "app"], { cwd: NATIVE_UI, env: moonEnv(), encoding: "utf8", timeout: 300000 });
ok("I moon test app（白盒与无头交互）", testRun.status === 0 && /passed: (\d+), failed: 0/.test(testRun.stdout || ""), (testRun.stdout || "").slice(-400));
const m = /Total tests: (\d+), passed: (\d+), failed: 0/.exec(testRun.stdout || "");
if (m) console.log("  (" + m[0] + ")");

try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
console.log("\n总计: " + passed + " passed, " + failed + " failed");
if (failed > 0) { console.error("失败项: " + failures.join("; ")); process.exit(1); }
process.exit(0);
