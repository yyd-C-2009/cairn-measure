#!/usr/bin/env node
// R2.1 端到端实际导出:从 examples/r2.1-demo.cmeasure 出发,走真实内核采样 + C 的预览模型
// + D 的编号/引用 + B 的 TikZ/LaTeX 导出,生成 examples/generated/r2.1-demo-*.tex 并用 XeLaTeX
// 实际编译两遍校验。
//
// 运行: node scripts/r21-export-live.mjs
// 先决: src/web/js/kernel.js 已由 node scripts/build-kernel.mjs 构建;xelatex 在 PATH 或 TEX_BIN。
// 说明:与页面导出共用同一批纯模块(computeScatterModel / buildFigureExportModel /
//       computeNumbering / table_latex / figure_tikz / report_latex),采样容差同页面(1e-6)。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(import.meta.url);
require(path.join(root, "src", "web", "js", "kernel.js"));
const kernel = globalThis.CairnMeasure;
if (!kernel) { console.error("src/web/js/kernel.js 未暴露 CairnMeasure;先运行 node scripts/build-kernel.mjs"); process.exit(3); }
const R = await import(pathToFileURL(path.join(root, "src", "web", "js", "refs.mjs")).href);
const { computeScatterModel, normalizeScatterUI } = await import(pathToFileURL(path.join(root, "src", "web", "js", "charts.mjs")).href);
const { buildFigureExportModel } = await import(pathToFileURL(path.join(root, "src", "web", "js", "export-model.mjs")).href);
const { buildTableLatexRequest, normalizeTableUI } = await import(pathToFileURL(path.join(root, "src", "web", "js", "table-view.mjs")).href);

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 800))); }
}
const compact = (s) => String(s || "").replace(/\s+/g, "");

function kreq(req) { return JSON.parse(kernel.runCells(JSON.stringify(req))); }

/* ---------- 与 B 的 key 规则一致:FNV-1a-32 over UTF-16LE code units ---------- */
function fnv1a32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i);
    h = Math.imul(h ^ (u & 0xff), 0x01000193) >>> 0;
    h = Math.imul(h ^ ((u >> 8) & 0xff), 0x01000193) >>> 0;
  }
  return h >>> 0;
}
const hex8 = (h) => (h >>> 0).toString(16).padStart(8, "0");
const kindPrefix = { table: "tab:", chart: "fig:", layer: "fig:", row: "row:", formula: "form:", result: "res:" };
const keyFor = (kind, seed) => (kindPrefix[kind] || "ref:") + hex8(fnv1a32(seed));

const demoPath = path.join(root, "examples", "r2.1-demo.cmeasure");
const demo = JSON.parse(fs.readFileSync(demoPath, "utf8"));
const cells = demo.cells.filter((c) => typeof c.source === "string" && c.source.trim() !== "");
const settings = demo.settings || {};
const labels = Array.isArray(demo.labels) ? demo.labels : [];
const captions = demo.captions || {};
const refBindings = demo.refBindings || {};
const eff = { uncertaintyDigits: 2, notation: "auto", targetUnit: "", view: "compact" };

/* ---------- 1. 真实内核 run:与页面相同的 labels manifest / overlays / sampling ---------- */
const manifest = labels
  .filter((l) => l && l.origin !== "expr" && l.target && cells.some((c) => c.id === l.target.cellId))
  .map((l) => Object.assign({ name: l.name, cell: l.target.cellId, kind: l.target.kind || "result" }, l.target.layerId ? { layerId: l.target.layerId } : {}));
const overlays = {};
const sui = settings.scatterUI || {};
for (const c of cells) {
  const ui = sui[c.id];
  if (!ui || !Array.isArray(ui.layers) || !ui.layers.length) continue;
  const mode = ui.mode || "formula";
  if (mode === "manual" || mode === "table") continue;
  if (!/^\s*(label\s*\[[^\]]*?,\s*)?(plot|curve|scatter)\s*\[/s.test(c.source)) continue;
  overlays[c.id] = ui.layers.map((l) => ({ id: l.id, name: l.name == null ? l.expr : l.name, expr: l.expr, color: l.color || "", style: l.style || "", hidden: !!l.hidden }));
}
const runReq = { op: "run", language: "0.1", cells: cells.map((c) => ({ id: c.id, source: c.source })), sampling: { tolerance: 0.000001, maxSamples: 4096 } };
if (manifest.length) runReq.labels = manifest;
if (Object.keys(overlays).length) runReq.overlays = overlays;
const run = kreq(runReq);
console.log("\n== 1. 真实内核重放 demo ==");
ok("r2.1-demo run ok:true,无错误", run.ok === true && (!run.errors || run.errors.length === 0), JSON.stringify(run.errors || run).slice(0, 500));
if (run.ok !== true) { console.error("run 失败,无法继续导出"); process.exit(1); }
const resultById = new Map(run.results.map((r) => [r.id, r]));
const cellsState = cells.map((c) => Object.assign({}, c, { result: resultById.get(c.id), errors: [], stale: false }));
const refDoc = { cells: cellsState, settings, labels, captions, refBindings };
ok("demo 标签 9 条(5 expr + 4 editor)全部由 run 报告", Array.isArray(run.labels) && run.labels.length === 9, JSON.stringify(run.labels));

/* ---------- 2. 与页面一致的预览模型:computeScatterModel ---------- */
console.log("\n== 2. 预览模型(曲线/散点/单位/轴限) ==");
const models = {};
for (const c of cellsState) {
  if (!c.result || c.result.kind !== "scatter") continue;
  const ui = normalizeScatterUI(sui[c.id]);
  models[c.id] = computeScatterModel(c.result, ui, []);
}
ok("demo 图形 cell: c_fit / c_model / c_plot / c_poles", Object.keys(models).sort().join(",") === "c_fit,c_model,c_plot,c_poles", Object.keys(models).join(","));
const mFit = models.c_fit, mModel = models.c_model, mPlot = models.c_plot, mPoles = models.c_poles;
ok("c_fit:4 散点 + 1 UI 图层(u_1 拟合主曲线)", mFit && mFit.points.length === 4 && mFit.curves.length === 1 && mFit.curves[0].id === "u_1" && mFit.curves[0].name === "拟合主曲线" && mFit.curves[0].state === "ok", JSON.stringify(mFit && mFit.curves.map((c) => [c.id, c.name, c.state])));
ok("c_model:4 散点 + 恰好 2 条曲线(override 模型 A、1.01*t^2)", mModel && mModel.points.length === 4 && mModel.curves.length === 2 && mModel.curves[0].name === "模型 A" && mModel.curves[0].style === "dashed" && mModel.curves[0].color === "#059669" && compact(mModel.curves[1].expr) === "1.01*t^2", JSON.stringify(mModel && mModel.curves.map((c) => [c.id, c.name, c.color, c.style])));
ok("c_plot:plot 无散点,2 条曲线(sin/cos),域 [0,3.14]", mPlot && mPlot.chartKind === "plot" && mPlot.points.length === 0 && mPlot.curves.length === 2 && Math.abs(mPlot.curves[0].domainLo) < 1e-9 && Math.abs(mPlot.curves[0].domainHi - 3.14) < 1e-9, JSON.stringify(mPlot && mPlot.curves.map((c) => [c.name, c.domainLo, c.domainHi])));
const between = (c) => c.segments.reduce((n, seg) => n + seg.points.filter((p) => p.x > 0.3 + 1e-6 && p.x < 1.4 - 1e-6).length, 0);
ok("c_plot:0.3 与 1.4 之间各有额外采样点(>=50)", mPlot && mPlot.curves.every((c) => between(c) >= 50), JSON.stringify(mPlot && mPlot.curves.map((c) => between(c))));
ok("c_poles:1/t 至少 2 段、无段跨 0、无 x=0 点", mPoles && mPoles.curves[0].segments.length >= 2 && mPoles.curves[0].segments.every((s) => !(Math.min(...s.points.map((p) => p.x)) < 0 && Math.max(...s.points.map((p) => p.x)) > 0)) && mPoles.curves[0].segments.every((s) => s.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) > 1e-12)), JSON.stringify(mPoles && mPoles.curves[0].segments.map((s) => [s.points[0].x, s.points[s.points.length - 1].x])));

/* ---------- 3. 编号 / refs 映射(与页面同一规则,D 的 computeNumbering) ---------- */
console.log("\n== 3. 编号与引用映射 ==");
const layerNames = {};
for (const [cid, m] of Object.entries(models)) {
  layerNames[cid] = {};
  for (const c of m.curves) layerNames[cid][c.id] = c.name || c.legend || c.id;
}
const numbering = R.computeNumbering(cellsState, refDoc, layerNames);
const labelById = new Map(labels.map((l) => [l.id, l]));
const cellChartLabel = (cellId) => {
  const ls = labels.filter((l) => l && l.target && l.target.cellId === cellId && numbering[l.id] && numbering[l.id].valid);
  return ls.find((l) => l.target.kind === "chart") || ls.find((l) => l.target.kind === "table") || ls[0] || null;
};
const refs = {};
for (const l of labels) {
  const e = numbering[l.id];
  if (!e || !e.valid) continue;
  let key;
  if (e.kind === "layer") {
    const owner = cellChartLabel(e.cellId);
    key = keyFor("chart", owner ? owner.id : e.cellId);
  } else {
    key = keyFor(e.kind, l.id);
  }
  refs[l.name] = Object.assign({ kind: e.kind, labelId: l.id, key, text: e.text }, e.kind === "layer" ? { layerName: e.layerName } : {});
}
ok("编号:obs=表 1, fit=图 1, model=图 2, wave=图 3, pole=图 4", numbering.lbl_obs && numbering.lbl_obs.text === "表 1" && numbering.lbl_fit && numbering.lbl_fit.text === "图 1" && numbering.lbl_model && numbering.lbl_model.text === "图 2" && numbering.lbl_wave && numbering.lbl_wave.text === "图 3" && numbering.lbl_pole && numbering.lbl_pole.text === "图 4", JSON.stringify(["lbl_obs", "lbl_fit", "lbl_model", "lbl_wave", "lbl_pole"].map((id) => numbering[id] && numbering[id].text)));
ok("编号:图层 lbl_layer_fit = 图 1 · 拟合主曲线;公式/行/结果标签有效", numbering.lbl_layer_fit && numbering.lbl_layer_fit.valid && numbering.lbl_layer_fit.text === "图 1 · 拟合主曲线" && numbering.lbl_fitline && numbering.lbl_fitline.valid && numbering.lbl_row_y && numbering.lbl_row_y.valid && numbering.lbl_result_it && numbering.lbl_result_it.valid, JSON.stringify([numbering.lbl_layer_fit, numbering.lbl_fitline, numbering.lbl_row_y, numbering.lbl_result_it].map((x) => x && x.text)));
ok("refs 映射覆盖全部 9 标签;layer 与 chart fit 共用 fig key", Object.keys(refs).length === 9 && refs["拟合主曲线"] && refs["拟合主曲线"].kind === "layer" && refs["拟合主曲线"].key === refs.fit.key && refs.fit.key === keyFor("chart", "lbl_fit"), JSON.stringify(refs));

/* ---------- 4. 逐图导出模型 + TikZ snippet / standalone ---------- */
console.log("\n== 4. 逐图 TikZ / .tex ==");
const outDir = path.join(root, "examples", "generated");
fs.mkdirSync(outDir, { recursive: true });
function exportModelFor(cellId) {
  const m = models[cellId];
  const cell = cellsState.find((c) => c.id === cellId);
  const lab = cellChartLabel(cellId);
  return buildFigureExportModel(m, {
    cellId,
    caption: captions[cellId] || "",
    labelId: lab ? lab.id : cellId,
    labelName: lab ? lab.name : "",
    number: lab && numbering[lab.id] ? numbering[lab.id].number : undefined,
    refs,
  });
}
const modelModel = exportModelFor("c_model");
const modelPlot = exportModelFor("c_plot");
ok("c_model 导出模型:4 散点、2 曲线、图例 Observed/模型 A/1.01*t^2、轴限 [0,4]×[0,16.2]", modelModel.scatter.points.length === 4 && modelModel.curves.length === 2 && modelModel.curves.every((c) => c.segments.length >= 1) && modelModel.scatter.legend === "Observed" && modelModel.curves[0].legend === "模型 A" && compact(modelModel.curves[1].legend) === "1.01*t^2" && modelModel.xMin === 0 && modelModel.xMax === 4 && Math.abs(modelModel.yMin) < 1e-9 && Math.abs(modelModel.yMax - 16.2) < 1e-6, JSON.stringify({ pts: modelModel.scatter.points.length, curves: modelModel.curves.map((c) => c.legend), x: [modelModel.xMin, modelModel.xMax], y: [modelModel.yMin, modelModel.yMax] }));

const snippet = kreq({ op: "figure_tikz", language: "0.1", model: modelModel, mode: "snippet" });
ok("figure_tikz(c_model snippet):ok,含 pgfplots 导言说明与 tikzpicture/axis", snippet.ok && typeof snippet.snippet === "string" && snippet.snippet.includes("pgfplots") && snippet.snippet.includes("\\begin{tikzpicture}") && snippet.snippet.includes("\\begin{axis}"), JSON.stringify(snippet).slice(0, 300));
if (snippet.ok) fs.writeFileSync(path.join(outDir, "r2.1-demo-model-snippet.tex"), snippet.snippet + "\n", "utf8");
const tikz = snippet.tikz || "";
const coordBlocks = tikz.match(/coordinates\s*\{/g) || [];
const legendCount = (tikz.match(/\\addlegendentry/g) || []).length;
ok("TikZ:散点 1 个 addplot + 2 条曲线 = 3 个坐标块;每曲线 1 段、图例 3 条(不重复)", coordBlocks.length === 3 && legendCount === 3, JSON.stringify({ coordBlocks: coordBlocks.length, legendCount }));
ok("TikZ:散点 only marks、曲线 no marks;无 NaN/Inf/ref[ 原文;caption 未进绘图主体", tikz.includes("only marks") && (tikz.match(/no marks/g) || []).length === 2 && !/NaN|Infinity|ref\[/.test(tikz) && !tikz.includes("\\caption"), tikz.slice(0, 260));

// 独立 .tex:去掉跨文档 caption/refs,保证单文件干净编译(整篇报告保留原始 caption 互引)
const modelOnly = buildFigureExportModel(models.c_model, { cellId: "c_model", caption: "实测散点与两条模型曲线。", labelId: "lbl_model", labelName: "model", number: 2 });
const modelStandalone = kreq({ op: "figure_tikz", language: "0.1", model: modelOnly, mode: "standalone" });
ok("figure_tikz(c_model standalone):ok,figure/caption/label 顺序正确", modelStandalone.ok && typeof modelStandalone.standalone === "string" && modelStandalone.standalone.includes("\\begin{figure}") && modelStandalone.standalone.includes("\\begin{document}") && modelStandalone.standalone.indexOf("\\caption") < modelStandalone.standalone.indexOf("\\label"), JSON.stringify(modelStandalone).slice(0, 300));
if (modelStandalone.ok) fs.writeFileSync(path.join(outDir, "r2.1-demo-model-standalone.tex"), modelStandalone.standalone + "\n", "utf8");
const plotOnly = buildFigureExportModel(models.c_plot, { cellId: "c_plot", caption: "sin/cos 在相邻选集点之间按实数自适应加密。", labelId: "lbl_wave", labelName: "wave", number: 3 });
const plotStandalone = kreq({ op: "figure_tikz", language: "0.1", model: plotOnly, mode: "standalone" });
ok("figure_tikz(c_plot standalone):ok,含 2 条曲线坐标(仅曲线 no marks)", plotStandalone.ok && typeof plotStandalone.standalone === "string" && ((plotStandalone.tikz || "").match(/no marks/g) || []).length === 2 && ((plotStandalone.tikz || "").match(/only marks/g) || []).length === 0 && ((plotStandalone.tikz || "").match(/\\addlegendentry/g) || []).length === 2, JSON.stringify(plotStandalone).slice(0, 300));
if (plotStandalone.ok) fs.writeFileSync(path.join(outDir, "r2.1-demo-plot-standalone.tex"), plotStandalone.standalone + "\n", "utf8");

/* ---------- 5. 整篇 LaTeX 报告:正文/表/图按文档顺序 + 互引 ---------- */
console.log("\n== 5. 整篇 LaTeX 报告 ==");
const blocks = [];
for (const c of cellsState) {
  const src = c.source;
  const lines = src.split("\n");
  const commentOnly = lines.every((ln) => ln.trim() === "" || ln.trim().startsWith("#"));
  if (commentOnly && src.trim() !== "") {
    const text = lines.map((ln) => ln.replace(/^\s*#\s?/, "")).join("\n").trim();
    if (text) blocks.push({ type: "paragraph", text });
  } else if (c.result && c.result.kind === "table") {
    const ui = normalizeTableUI((settings.tableUI || {})[c.id]);
    const req = buildTableLatexRequest(cells.map((x) => ({ id: x.id, source: x.source })), c.id, ui, c.result, eff);
    const res = kreq(req);
    const tabular = res && res.ok && typeof res.latex === "string" ? res.latex : "";
    const lab = cellChartLabel(c.id);
    blocks.push({ type: "table", caption: captions[c.id] || "", labelId: lab ? lab.id : c.id, labelName: lab ? lab.name : "", number: lab && numbering[lab.id] ? numbering[lab.id].number : 1, tabular, refs, cellId: c.id });
  } else if (c.result && c.result.kind === "scatter" && models[c.id]) {
    blocks.push({ type: "figure", model: exportModelFor(c.id) });
  }
}
const reportReq = {
  op: "report_latex", language: "0.1",
  report: { title: demo.title || "Cairn Measure R2.1 报告", toc: true, blocks, refs },
};
const report = kreq(reportReq);
ok("report_latex:ok,warnings 不含失效 ref,unresolved 为空", report.ok === true && (!report.unresolved || report.unresolved.length === 0), JSON.stringify(report.unresolved || report).slice(0, 500));
const tex = report.tex || "";
if (report.ok) fs.writeFileSync(path.join(outDir, "r2.1-demo-report.tex"), tex, "utf8");
const blockTypes = blocks.map((b) => b.type).join(",");
ok("报告 blocks 按文档顺序:2 段正文 + 1 表 + 4 图(含 c_fit/c_model/c_plot/c_poles)", blockTypes === "paragraph,table,figure,figure,figure,figure,paragraph", blockTypes);
ok("报告环境:ctexart/XeLaTeX、pgfplots、hyperref、tableofcontents、table/figure 数量", tex.includes("ctexart") && tex.includes("pgfplots") && tex.includes("hyperref") && tex.includes("\\tableofcontents") && (tex.match(/\\begin\{table\}/g) || []).length === 1 && (tex.match(/\\begin\{figure\}/g) || []).length === 4, JSON.stringify({ table: (tex.match(/\\begin\{table\}/g) || []).length, fig: (tex.match(/\\begin\{figure\}/g) || []).length }));
// 先 caption 后 label(每个环境内)
let capLabelOrder = true;
for (const env of ["table", "figure"]) {
  const re = new RegExp("\\\\begin\\{" + env + "\\}[\\s\\S]*?\\\\end\\{" + env + "\\}", "g");
  for (const m of tex.matchAll(re)) {
    const cap = m[0].indexOf("\\caption");
    const lab = m[0].indexOf("\\label");
    if (!(cap >= 0 && lab >= 0 && cap < lab)) capLabelOrder = false;
  }
}
ok("报告:每个 figure/table 都先 \\caption 后 \\label", capLabelOrder);
ok("报告:正文/图注/表注里的 ref[\"…\"] 全部变成 \\ref/\\hyperref(不残留 ref 语法)", !tex.includes('ref["') && !tex.includes("ref[\\\"") && tex.includes("\\ref{fig:") && tex.includes("\\ref{tab:") && tex.includes("\\hyperref[form:"), (tex.match(/ref\[/g) || []).slice(0, 5).join(","));
ok("报告:caption 互引(表注→图 1/图 2,图注→表 1/图 1)被保留并加 \\protect", tex.includes("\\protect\\ref{fig:") && tex.includes("\\protect\\ref{tab:") && tex.includes("曲线见"), "caption refs missing");
ok("报告:图层引用 = 图编号+图层名;公式引用 hyperref;未编造编号", tex.includes("图~\\protect\\ref{fig:") && tex.includes("拟合主曲线") && tex.includes("\\hyperref[form:"), "");
const dom = models.c_model.curves[0];
const domCoords = (tex.match(/\\addplot\[no marks[^\n]*coordinates\s*\{([^}]*)\}/g) || []).length;
const domScatter = (tex.match(/\\addplot\[only marks[^\n]*coordinates\s*\{([^}]*)\}/g) || []).length;
ok("报告:4 幅图实际坐标写入(7 个曲线段 addplot + 2 幅散点 only marks;非嵌入 PNG)", domCoords === 7 && domScatter === 2 && tex.includes("coordinates {") && !tex.includes("\\includegraphics"), JSON.stringify({ domCoords, domScatter }));

/* ---------- 6. XeLaTeX 实际编译两遍 ---------- */
console.log("\n== 6. XeLaTeX 编译(每文档两遍,检查引用稳定/未定义/重复标签) ==");
function findXelatex() {
  const cands = [process.env.XELATEX, "xelatex", "C:/texlive/2026/bin/windows/xelatex.exe"];
  for (const c of cands) {
    if (!c) continue;
    try {
      const r = spawnSync(c, ["--version"], { encoding: "utf8", timeout: 15000 });
      if (r.status === 0) return c;
    } catch (e) { /* next */ }
  }
  return null;
}
const xelatex = findXelatex();
if (!xelatex) {
  console.log("  SKIP XeLaTeX 不可用:未编译(已保存 .tex)");
} else {
  function compileTex(fileName, baseName) {
    const src = path.join(outDir, fileName);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cairn-r21-tex-"));
    const dst = path.join(tmp, baseName + ".tex");
    fs.copyFileSync(src, dst);
    let logText = "", auxText = "", okRun = true, lastOut = "";
    for (let pass = 1; pass <= 2; pass++) {
      const r = spawnSync(xelatex, ["-interaction=nonstopmode", "-halt-on-error", "-file-line-error", baseName + ".tex"], { cwd: tmp, encoding: "utf8", timeout: 240000, maxBuffer: 64 * 1024 * 1024 });
      lastOut = (r.stdout || "") + "\n" + (r.stderr || "");
      if (r.status !== 0) { okRun = false; break; }
    }
    try { logText = fs.readFileSync(path.join(tmp, baseName + ".log"), "utf8"); } catch (e) { logText = ""; }
    try { auxText = fs.readFileSync(path.join(tmp, baseName + ".aux"), "utf8"); } catch (e) { auxText = ""; }
    const pdfPath = path.join(tmp, baseName + ".pdf");
    const pdfSize = fs.existsSync(pdfPath) ? fs.statSync(pdfPath).size : 0;
    if (pdfSize > 0) {
      try { fs.copyFileSync(pdfPath, path.join(outDir, baseName + ".pdf")); } catch (e) { /* 保存失败不影响断言 */ }
    }
    const clean = okRun && pdfSize > 0 && !/There were undefined references|LaTeX Warning: Reference|multiply defined|Token not allowed in a PDF string|Rerun to get|^!/m.test(logText);
    return { okRun, pdfSize, clean, logText, auxText, lastOut, tmp };
  }
  const reports = {};
  for (const [file, base] of [
    ["r2.1-demo-report.tex", "r2.1-demo-report"],
    ["r2.1-demo-model-standalone.tex", "r2.1-demo-model-standalone"],
    ["r2.1-demo-plot-standalone.tex", "r2.1-demo-plot-standalone"],
  ]) {
    if (!fs.existsSync(path.join(outDir, file))) { ok("编译 " + file + " 存在", false); continue; }
    const r = compileTex(file, base);
    reports[base] = { okRun: r.okRun, pdfSize: r.pdfSize, clean: r.clean, undefinedRef: /undefined references|Reference `[^']*' on page/i.test(r.logText), multiply: /multiply defined/i.test(r.logText) };
    ok("XeLaTeX 两遍编译 " + file + ":成功、PDF 非空", r.okRun && r.pdfSize > 0, (r.lastOut || "").slice(-600));
    ok("编译日志 " + file + ":无 undefined references / multiply defined / PDF-string 警告 / Rerun", r.clean, (r.logText.match(/.{0,100}(undefined|multiply defined|Token not allowed|Rerun to get|^!).{0,120}/im) || [""])[0]);
    if (base === "r2.1-demo-report") {
      const labelsInAux = [...r.auxText.matchAll(/\\newlabel\{((?:fig|tab|row|form|res):[^}]+)\}/g)].map((m) => m[1]);
      const keysWanted = Object.values(refs).map((r) => r.key);
      ok("报告 .aux:全部图/表/layer 引用 key 都定义了 \\label(" + keysWanted.length + " 个)", keysWanted.every((k) => labelsInAux.filter((x) => x === k).length === 1), JSON.stringify({ aux: labelsInAux, wanted: keysWanted }));
      ok("报告 .aux:无重复 label 名", new Set(labelsInAux).size === labelsInAux.length, labelsInAux.join(","));
      const refsInLog = (r.logText.match(/Reference `[^']*' on page|undefined references|multiply defined/g) || []);
      ok("报告日志:引用两遍后稳定,无未定义/重复标签提示", refsInLog.length === 0, refsInLog.join(";"));
      reports[base].auxLabels = labelsInAux;
    }
    try { fs.rmSync(r.tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
  fs.writeFileSync(path.join(outDir, "r2.1-demo-export-verify.json"), JSON.stringify({ generatedAt: new Date().toISOString(), passed, failed, models: Object.keys(models), blocks: blocks.map((b) => b.type), reports, refs }, null, 2) + "\n", "utf8");
}

console.log(`\n[r21-export-live] passed ${passed}, failed ${failed}`);
if (failed) { console.error("failures:\n - " + failures.join("\n - ")); process.exit(1); }
