// Cairn Measure R2.1 · 复制组验收(真实 Chrome + Worker 内核)
// 运行: node tests/acceptance/r2.1-group-copy-browser.mjs
// 覆盖: "复制整组对象时组内引用跟随副本,组外引用保留原目标"
//  - 复制 c_model(混合图): 表达式标签 model→model_副本,外部 ref["fit"] 仍指原 c_fit;
//    复制 layerOverrides; 图注外部引用全部保留原目标。
//  - 复制 c_fit(散点+UI图层): 图标签 fit→fit_副本、UI 图层 u_1→u_2、图层标签 拟合主曲线→拟合主曲线_副本;
//    副本图注的图层引用改绑新图层标签,外部 ref["obs"]/ref["fitline"] 仍指原表/原公式。
//  - 复制 c_obs(表格): obs→obs_副本; 图注 ref["fit"]/ref["model"] 仍指原图。
//  - 重开(刷新)后关系保留。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const WEB = path.join(root, "web");
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 900))); }
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.join(WEB, p);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port + "/index.html";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const jsErrors = [];
page.on("pageerror", (e) => jsErrors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") jsErrors.push("console: " + m.text()); });

async function until(cond, timeout = 35000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await page.evaluate(cond)) return true; } catch (e) { /* retry */ }
    await page.waitForTimeout(150);
  }
  console.error("  (until timeout" + (label ? " " + label : "") + ")");
  return false;
}
const idle = () => page.evaluate(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.running === null && t.state.lastRunOk === true && t.state.kernel.mode === "worker"; } catch (e) { return false; } });
async function waitIdle() {
  await page.waitForTimeout(500);
  await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.running === null && t.state.kernel.mode === "worker"; } catch (e) { return false; } }, 35000, "idle");
  await page.waitForTimeout(250);
}
// C 的预览模型(散点+曲线+override/图例)才是页面展示/导出用模型;cell.result 是内核原始 ChartData。
async function renderedModel(cellId) {
  return page.evaluate(async (cid) => {
    const t = (await import("/js/page.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === cid);
    const h = c && c._r2Scatter;
    if (!h || typeof h.getModel !== "function") return null;
    const m = h.getModel();
    return { chartKind: m.chartKind, points: m.points ? m.points.length : 0, curves: (m.curves || []).map((x) => ({ id: x.id, name: x.name, legend: x.legend, color: x.color, style: x.style, state: x.state, hidden: !!x.hidden })), legend: (m.legendEntries || []).map((e) => e.label) };
  }, cellId);
}
async function summary() {
  return page.evaluate(async () => {
    const t = (await import("/js/page.mjs")).__test;
    return {
      lastRunOk: t.state.lastRunOk,
      cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result && c.result.kind, errors: (c.errors || []).length, nPts: c.result && c.result.points ? c.result.points.length : null, curves: c.result && c.result.curves ? c.result.curves.map((x) => ({ id: x.id, name: x.name, state: x.state, color: x.color, style: x.style })) : null })),
      labels: JSON.parse(JSON.stringify(t.state.projectLabels)),
      captions: JSON.parse(JSON.stringify(t.state.projectCaptions)),
      bindings: JSON.parse(JSON.stringify(t.state.refBindings)),
      sui: JSON.parse(JSON.stringify((t.state.projectSettings && t.state.projectSettings.scatterUI) || {})),
    };
  });
}
async function clickCopy(cellId) {
  const btn = page.locator(`section.cell[data-cell-id="${cellId}"] .r2-copy-group`).first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
}
const chipsIn = (cellId, scope) => page.evaluate(({ cellId, scope }) => Array.from(document.querySelectorAll(`section.cell[data-cell-id="${cellId}"] ${scope} .r2-ref-chip`)).map((c) => ({ text: c.textContent.trim(), ok: c.getAttribute("data-ref-ok"), target: c.getAttribute("data-ref-target"), kind: c.getAttribute("data-ref-kind"), layer: c.getAttribute("data-ref-layer-id"), labelId: c.getAttribute("data-ref-label-id"), name: c.getAttribute("data-ref-name") })), { cellId, scope });

try {
  console.log("\n[0] 导入 demo,复制组前置状态");
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  await until(async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, 25000, "kernel");
  await page.setInputFiles("#importFile", path.join(root, "examples", "r2.1-demo.cmeasure"));
  await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 10 && t.state.cells.filter((c) => c.source.trim() && !c.source.trim().startsWith("#")).every((c) => !!c.result) && t.state.running === null; } catch (e) { return false; } }, 40000, "demo loaded");
  await waitIdle();
  const s0 = await summary();
  ok("导入后 10 格、9 标签、错误 0", s0.cells.length === 10 && s0.labels.length === 9 && s0.cells.every((c) => c.errors === 0), JSON.stringify({ n: s0.cells.length, l: s0.labels.length, e: s0.cells.filter((c) => c.errors).map((c) => c.id) }));
  ok("复制组按钮存在(c_model/c_fit/c_obs)", (await page.locator('section.cell[data-cell-id="c_model"] .r2-copy-group').count()) === 1 && (await page.locator('section.cell[data-cell-id="c_fit"] .r2-copy-group').count()) === 1 && (await page.locator('section.cell[data-cell-id="c_obs"] .r2-copy-group').count()) === 1);

  /* ---------- 1. 复制 c_model(混合图,表达式标签,外部 ref["fit"],layer override) ---------- */
  console.log("\n[1] 复制 c_model 混合图组");
  const oldModelChips = await chipsIn("c_model", ".r2-caption-preview");
  await clickCopy("c_model");
  ok("复制后 11 格、run 成功、新格在 c_model 之后", await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 11 && t.state.running === null && t.state.lastRunOk === true; } catch (e) { return false; } }, 40000, "copy model"), "cells=11");
  await waitIdle();
  let s = await summary();
  const modelIdx = s.cells.findIndex((c) => c.id === "c_model");
  const mc = s.cells[modelIdx + 1];
  const mcId = mc ? mc.id : "";
  ok("c_model 副本:新 id、source 保留曲线/外部 ref[\"fit\"],label 定义改唯一新名 model_副本", mc && mc.id !== "c_model" && /label\["model_副本",\s*curve\[ref\["fit"\],\{t\^2,1\.01\*t\^2\}\]\]/.test(mc.source) && mc.source.includes('ref["fit"]'), mc && mc.source);
  const mcModel = await renderedModel(mcId);
  ok("c_model 副本结果:4 散点 + 2 曲线,override 模型 A 随副本预览模型生效(模型A/#059669/dashed)", mc && mc.kind === "scatter" && mc.nPts === 4 && mc.curves && mc.curves.length === 2 && mc.curves[0].id === mcId + ":curve:0" && mcModel && mcModel.curves.length === 2 && mcModel.curves[0].name === "模型 A" && mcModel.curves[0].color === "#059669" && mcModel.curves[0].style === "dashed" && mcModel.legend.includes("模型 A") && mcModel.legend.includes("Observed"), JSON.stringify({ raw: mc && mc.curves, model: mcModel }));
  ok("副本 scatterUI.layerOverrides 键改到新 cellId;原 c_model override 保留", s.sui[mcId] && s.sui[mcId].layerOverrides && s.sui[mcId].layerOverrides[mcId + ":curve:0"] && s.sui[mcId].layerOverrides[mcId + ":curve:0"].name === "模型 A" && s.sui.c_model && s.sui.c_model.layerOverrides && s.sui.c_model.layerOverrides["c_model:curve:0"], JSON.stringify({ new: s.sui[mcId], old: s.sui.c_model }));
  const oldModel = s.cells[modelIdx];
  ok("原 c_model 未被修改(源文/结果/标签 model)", oldModel.source === s0.cells.find((c) => c.id === "c_model").source && oldModel.nPts === 4 && oldModel.curves && oldModel.curves.length === 2 && s.labels.some((l) => l.id === "lbl_model" && l.name === "model" && l.target.cellId === "c_model"), JSON.stringify({ srcSame: oldModel.source === s0.cells.find((c) => c.id === "c_model").source }));
  const newModelLab = s.labels.find((l) => l.name === "model_副本");
  ok("副本标签 model_副本:新 id≠lbl_model、target 新格、origin expr;旧 lbl_model 保留", newModelLab && newModelLab.id !== "lbl_model" && newModelLab.target.cellId === mcId && newModelLab.target.kind === "chart" && newModelLab.origin === "expr" && s.labels.filter((l) => l.name === "model_副本").length === 1, JSON.stringify(newModelLab));
  ok("副本 source 的 ref[\"fit\"] 绑定(注释+表达式 2 处)仍为外部 lbl_fit(组外保留原目标)", Array.isArray(s.bindings["src:" + mcId]) && s.bindings["src:" + mcId].length === 2 && s.bindings["src:" + mcId].every((b) => b.labelId === "lbl_fit" && b.name === "fit"), JSON.stringify(s.bindings["src:" + mcId]));
  ok("副本图注与外部引用绑定保持原目标(obs/fit/wave → lbl_obs/lbl_fit/lbl_wave)", s.captions[mcId] === s0.captions.c_model && JSON.stringify((s.bindings["caption:" + mcId] || []).map((b) => b.labelId)) === JSON.stringify(["lbl_obs", "lbl_fit", "lbl_wave"]), JSON.stringify({ cap: s.captions[mcId], b: s.bindings["caption:" + mcId] }));
  const newModelChips = await chipsIn(mcId, ".r2-caption-preview");
  const oldChipFit = oldModelChips.find((c) => c.name === "fit");
  const newChipFit = newModelChips.find((c) => c.name === "fit");
  ok("副本图注 chips 全部有效;外部 fit chip 仍指向原 c_fit(非副本),编号因插入更新", newModelChips.length === 3 && newModelChips.every((c) => c.ok === "1") && oldChipFit && newChipFit && oldChipFit.target === "c_fit" && newChipFit.target === "c_fit" && oldChipFit.labelId !== newModelLab.id, JSON.stringify({ old: oldModelChips, now: newModelChips }));
  ok("插入后编号:原 c_model 仍图 2(原 obs/fit/wave 引用目标不变),副本图注 obs/fit/wave 仍为 表1/图1/图4", newModelChips.map((c) => c.text).join("|") === "表 1|图 1|图 4", newModelChips.map((c) => c.text).join("|"));
  const newModelNum = await page.evaluate(async (id) => { try { const R = await import("/js/r2-refs.mjs"); const t = (await import("/js/page.mjs")).__test; const doc = { cells: t.state.cells, settings: t.state.projectSettings, labels: t.state.projectLabels, captions: t.state.projectCaptions, refBindings: t.state.refBindings }; const n = R.computeNumbering(t.state.cells, doc); return n[id] || null; } catch (e) { return null; } }, newModelLab.id);
  ok("副本标签编号=图 3(紧跟原 model 之后)", newModelNum && newModelNum.valid && newModelNum.text === "图 3", JSON.stringify(newModelNum));

  /* ---------- 2. 复制 c_fit(散点 + UI 图层 + 图层标签) ---------- */
  console.log("\n[2] 复制 c_fit 散点+UI 图层组");
  const preFit = await summary();
  await clickCopy("c_fit");
  ok("复制 c_fit 后 12 格、run 成功", await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 12 && t.state.running === null && t.state.lastRunOk === true; } catch (e) { return false; } }, 40000, "copy fit"), "cells=12");
  await waitIdle();
  s = await summary();
  const fitIdx = s.cells.findIndex((c) => c.id === "c_fit");
  const fc = s.cells[fitIdx + 1];
  const fcId = fc ? fc.id : "";
  ok("c_fit 副本:源文 label 定义改 fit_副本,外部变量 it/y 保持不变;原 c_fit 源文未改", fc && fc.id !== "c_fit" && fc.source === 'label["fit_副本",scatter[t,y[t+1],it]]' && s.cells[fitIdx].source === s0.cells.find((c) => c.id === "c_fit").source, fc && fc.source);
  ok("c_fit 副本结果:4 散点 + 1 条 UI 曲线(名 拟合主曲线),新曲线 id 与新 layer id 一致", fc && fc.kind === "scatter" && fc.nPts === 4 && fc.curves && fc.curves.length === 1 && fc.curves[0].name === "拟合主曲线" && fc.curves[0].state === "ok" && fc.curves[0].id === s.sui[fcId].layers[0].id, JSON.stringify({ curves: fc && fc.curves, layers: s.sui[fcId] && s.sui[fcId].layers }));
  const oldLayerId = "u_1", newLayerId = s.sui[fcId] ? s.sui[fcId].layers[0].id : "";
  ok("副本 UI 图层取新 id(u_2)且名字/表达式/颜色保持;原 c_fit u_1 未改", newLayerId && newLayerId !== oldLayerId && s.sui[fcId].layers[0].name === "拟合主曲线" && s.sui[fcId].layers[0].expr === "1.02*t^2" && s.sui.c_fit.layers.length === 1 && s.sui.c_fit.layers[0].id === "u_1", JSON.stringify({ old: s.sui.c_fit, copied: s.sui[fcId] }));
  const newFitLab = s.labels.find((l) => l.name === "fit_副本");
  const newLayerLab = s.labels.find((l) => l.name === "拟合主曲线_副本");
  const oldFitLab = s.labels.find((l) => l.id === "lbl_fit");
  const oldLayerLab = s.labels.find((l) => l.id === "lbl_layer_fit");
  ok("副本图标签 fit_副本:新 id、target 新格 chart、origin expr;旧 lbl_fit 仍指 c_fit", newFitLab && newFitLab.id !== "lbl_fit" && newFitLab.target.cellId === fcId && newFitLab.target.kind === "chart" && oldFitLab && oldFitLab.target.cellId === "c_fit", JSON.stringify({ n: newFitLab, o: oldFitLab }));
  ok("副本图层标签 拟合主曲线_副本:新 id、target 新格+新 layerId;旧图层标签仍指 c_fit/u_1", newLayerLab && newLayerLab.id !== "lbl_layer_fit" && newLayerLab.target.cellId === fcId && newLayerLab.target.kind === "layer" && newLayerLab.target.layerId === newLayerId && oldLayerLab && oldLayerLab.target.cellId === "c_fit" && oldLayerLab.target.layerId === "u_1", JSON.stringify({ n: newLayerLab, o: oldLayerLab }));
  const fcBind = s.bindings["caption:" + fcId] || [];
  const fcCap = s.captions[fcId] || "";
  ok("副本图注:组内图层引用改写为 ref[\"拟合主曲线_副本\"] 并绑定新图层标签;外部 obs/fitline 文本与绑定不变", fcCap.includes('ref["拟合主曲线_副本"]') && fcCap.includes('ref["obs"]') && fcCap.includes('ref["fitline"]') && fcBind.length === 3 && fcBind[0].labelId === "lbl_obs" && fcBind[1].labelId === "lbl_fitline" && fcBind[2].labelId === newLayerLab.id && fcBind[2].name === "拟合主曲线_副本", JSON.stringify({ cap: fcCap, bind: fcBind }));
  const fcChips = await chipsIn(fcId, ".r2-caption-preview");
  ok("副本图注 chips:表 1(原 obs)、公式 1(原 fitline)、图 2 · 拟合主曲线(副本自身图层,新 layerId/new labelId)", fcChips.length === 3 && fcChips.every((c) => c.ok === "1") && fcChips[0].text === "表 1" && fcChips[0].target === "c_obs" && fcChips[1].text === "公式 1" && fcChips[2].text === "图 2 · 拟合主曲线" && fcChips[2].target === fcId && fcChips[2].layer === newLayerId && fcChips[2].labelId === newLayerLab.id && fcChips[2].name === "拟合主曲线_副本", JSON.stringify(fcChips));
  const oldFitChips = await chipsIn("c_fit", ".r2-caption-preview");
  ok("原 c_fit 图注 chips 仍指向原对象:表 1、公式 1、图 1 · 拟合主曲线(c_fit/u_1)", oldFitChips.length === 3 && oldFitChips.every((c) => c.ok === "1") && oldFitChips[0].target === "c_obs" && oldFitChips[2].text === "图 1 · 拟合主曲线" && oldFitChips[2].target === "c_fit" && oldFitChips[2].layer === "u_1", JSON.stringify(oldFitChips));
  // 外部引用仍指原 c_fit:原 c_model 图注里的 fit chip target 仍是 c_fit;c_model 的 curve[ref["fit"]] 绑定仍是 lbl_fit
  const oldModelChips2 = await chipsIn("c_model", ".r2-caption-preview");
  ok("原 c_model 图注 fit chip 仍指原 c_fit(不是副本);src 绑定仍 lbl_fit", oldModelChips2.find((c) => c.name === "fit").target === "c_fit" && oldModelChips2.find((c) => c.name === "fit").labelId === "lbl_fit" && (s.bindings["src:c_model"] || []).every((b) => b.labelId === "lbl_fit"), JSON.stringify(oldModelChips2));

  /* ---------- 3. 复制 c_obs(表格) ---------- */
  console.log("\n[3] 复制 c_obs 表格组");
  await clickCopy("c_obs");
  ok("复制 c_obs 后 13 格、run 成功", await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 13 && t.state.running === null && t.state.lastRunOk === true; } catch (e) { return false; } }, 40000, "copy obs"), "cells=13");
  await waitIdle();
  s = await summary();
  const obsIdx = s.cells.findIndex((c) => c.id === "c_obs");
  const oc = s.cells[obsIdx + 1];
  const ocId = oc ? oc.id : "";
  const newObsLab = s.labels.find((l) => l.name === "obs_副本");
  ok("c_obs 副本:源文 label 定义改 obs_副本,结果仍 table(5 行);新标签 target 新格", oc && oc.kind === "table" && /label\["obs_副本",table\[/.test(oc.source) && newObsLab && newObsLab.id !== "lbl_obs" && newObsLab.target.cellId === ocId && newObsLab.target.kind === "table" && s.labels.find((l) => l.id === "lbl_obs").target.cellId === "c_obs", JSON.stringify({ src: oc && oc.source.slice(0, 30), lab: newObsLab }));
  const ocBind = s.bindings["caption:" + ocId] || [];
  ok("c_obs 副本表注:外部 fit/model 引用文本与绑定都保留原目标 lbl_fit/lbl_model", s.captions[ocId] === s0.captions.c_obs && ocBind.length === 2 && ocBind[0].labelId === "lbl_fit" && ocBind[1].labelId === "lbl_model", JSON.stringify({ cap: s.captions[ocId], bind: ocBind }));
  const ocChips = await chipsIn(ocId, ".r2-caption-preview");
  ok("c_obs 副本表注 chips 全部有效且 target 为原图(c_fit/c_model)", ocChips.length === 2 && ocChips.every((c) => c.ok === "1") && ocChips[0].target === "c_fit" && ocChips[1].target === "c_model", JSON.stringify(ocChips));

  /* ---------- 4. 非破坏/运行状态 + 刷新重开 ---------- */
  console.log("\n[4] 无错误/关系持久化");
  ok("复制组全程:13 格无 errors/无页面 console 错误;非注释格均有结果", s.cells.every((c) => c.errors === 0) && s.cells.filter((c) => !/^\s*#/.test(c.source.trim())).every((c) => !!c.kind) && jsErrors.length === 0, JSON.stringify({ errs: s.cells.filter((c) => c.errors).map((c) => c.id), noKind: s.cells.filter((c) => !c.kind).map((c) => c.id), js: jsErrors.slice(0, 3) }));
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  await until(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 13 && t.state.cells.filter((c) => c.source.trim() && !c.source.trim().startsWith("#")).every((c) => !!c.result) && t.state.running === null; } catch (e) { return false; } }, 45000, "reload 13");
  await waitIdle();
  const sr = await summary();
  ok("刷新重开后 13 格、17 标签、图注/绑定/图层随副本保留", sr.cells.length === 13 && sr.labels.length === s.labels.length && sr.labels.some((l) => l.name === "model_副本" && l.target.cellId === mcId) && sr.labels.some((l) => l.name === "fit_副本" && l.target.cellId === fcId) && sr.labels.some((l) => l.name === "拟合主曲线_副本" && l.target.layerId === newLayerId) && sr.labels.some((l) => l.name === "obs_副本" && l.target.cellId === ocId) && sr.sui[fcId] && sr.sui[fcId].layers.length === 1 && sr.sui[fcId].layers[0].id === newLayerId && sr.captions[fcId] === s.captions[fcId] && JSON.stringify(sr.bindings["caption:" + fcId]) === JSON.stringify(fcBind), JSON.stringify({ n: sr.cells.length, l: sr.labels.map((l) => l.name), sui: sr.sui[fcId] }));
  const mcModelR = await renderedModel(mcId);
  const fcModelR = await renderedModel(fcId);
  ok("刷新后副本曲线仍为 2 条(override 模型 A 生效,不重复追加);c_fit 副本 1 条 UI 曲线", mcModelR && mcModelR.curves.length === 2 && mcModelR.curves[0].name === "模型 A" && mcModelR.curves[0].color === "#059669" && fcModelR && fcModelR.curves.length === 1 && fcModelR.curves[0].id === newLayerId, JSON.stringify({ m: mcModelR && mcModelR.curves, f: fcModelR && fcModelR.curves }));
  ok("重开后无页面错误/控制台错误", jsErrors.length === 0, jsErrors.slice(0, 3).join(" | "));
} finally {
  try { await browser.close(); } catch (e) { /* ignore */ }
  try { server.close(); } catch (e) { /* ignore */ }
}
console.log(`\n[r2.1-group-copy-browser] passed ${passed}, failed ${failed}`);
if (failed) { console.error("failures:\n - " + failures.join("\n - ")); process.exit(1); }
