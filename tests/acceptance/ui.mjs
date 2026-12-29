// Cairn Measure · 页面功能验收(真实 Chrome headless + Worker 内核 + localStorage store)
// 运行: node tests/acceptance/ui.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs
// 覆盖: 演示文档(标签/引用/图注/正文引用/连续曲线/UI 图层)、plot 内部采样、1/t 断线、t^2 禁用与恢复、
//       选集边界刷新、图层 增改色型隐藏移除恢复、缩放细化与重置、图注/表注互引 chip 点击/返回/图层高亮、
//       标签 添加/重名定位/重命名只改引用/删除→失效→新建同名不接管→重绑/表达式标签还原/撤销/孤儿管理、
//       补全(图注与源码 ref 前缀)、重排编号、重开保持、复制任务、TikZ/.tex/整篇 LaTeX 导出内容校验。
import fs from "node:fs";
import path from "node:path";
import { ROOT as root, DEMO_FILE, startStaticServer, launchApp, makeUntil } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 800))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const srv = await startStaticServer();
const url = srv.url;
const app = await launchApp({ url: srv.url, contextOptions: { permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true } });
const { browser, ctx, page, jsErrors, close: closeApp } = app;
const until = makeUntil(page);

async function settle(cond, timeout = 35000) {
  await page.waitForTimeout(520); // debounce 350ms
  return until(cond, timeout, "settle");
}
const runIdle = async () => { try { return await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return t.state.running === null && t.state.kernel.mode === "worker"; }); } catch (e) { return false; } };
async function waitIdle() {
  await page.waitForTimeout(500);
  const okp = await until(async () => { try { const t = (await import("/js/app.mjs")).__test; return t.state.running === null && t.state.kernel.mode === "worker"; } catch (e) { return false; } }, 35000, "idle");
  await page.waitForTimeout(250);
  return okp;
}
async function cellState(id) {
  return page.evaluate(async (cid) => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === cid);
    return c ? { id: c.id, source: c.source, result: c.result || null, errors: c.errors || [], stale: !!c.stale, detailsOpen: !!c.detailsOpen } : null;
  }, id);
}
async function stateSummary() {
  return page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    return {
      lastRunOk: t.state.lastRunOk,
      labels: JSON.parse(JSON.stringify(t.state.projectLabels)),
      captions: JSON.parse(JSON.stringify(t.state.projectCaptions)),
      bindings: JSON.parse(JSON.stringify(t.state.refBindings)),
      cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result && c.result.kind, errors: c.errors.length })),
      curveZoom: JSON.parse(JSON.stringify(t.state.curveZoom || {})),
      title: t.state.title, taskId: t.state.taskId,
    };
  });
}
async function setSource(cellId, text) {
  const ta = page.locator(`section.cell[data-cell-id="${cellId}"] textarea.cell-source`);
  await ta.scrollIntoViewIfNeeded();
  await ta.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
  await page.waitForTimeout(120);
}
async function openDetails(cellId) {
  const sec = page.locator(`section.cell[data-cell-id="${cellId}"]`);
  const already = await sec.locator(".cell-details").evaluate((e) => !e.classList.contains("hidden")).catch(() => false);
  if (already) return;
  await sec.scrollIntoViewIfNeeded();
  await sec.hover();
  await sec.locator(".cell-actions button", { hasText: "详情" }).first().click();
  await page.waitForTimeout(220);
}
const chipTexts = (sel) => page.evaluate((s) => Array.from(document.querySelectorAll(s)).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") || c.getAttribute("data-ref-ok"), cls: c.className })), sel);
const previewChips = (cellId) => chipTexts(`section.cell[data-cell-id="${cellId}"] .r2-caption-preview .r2-ref-chip`);
const commentChips = (cellId) => chipTexts(`section.cell[data-cell-id="${cellId}"] .r2-comment-refs .r2-ref-chip`);

try {
  /* =====================================================================
   * 0. 启动 + 导入 R2.1 演示(真实 worker 内核 + 真实 store)
   * ===================================================================== */
  console.log("\n[0] 启动与导入演示");
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  ok("真实 Worker 内核模式(非 mock)", await until(async () => { try { return (await import("/js/app.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, 25000, "kernel"), "kernel mode");
  await page.setInputFiles("#importFile", DEMO_FILE);
  ok("导入演示并完成首轮运行(10 行)", await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return !!t.state.taskId && t.state.cells.length === 10 && t.state.running === null && t.state.lastRunOk === true &&
        !!t.state.cells.find((c) => c.id === "c_obs").result && !!t.state.cells.find((c) => c.id === "c_fit").result &&
        !!t.state.cells.find((c) => c.id === "c_model").result && !!t.state.cells.find((c) => c.id === "c_plot").result &&
        !!t.state.cells.find((c) => c.id === "c_poles").result;
    } catch (e) { return false; }
  }, 45000, "import+run"));
  await page.waitForTimeout(700);
  await waitIdle();
  await page.waitForTimeout(1000);

  const st0 = await stateSummary();
  ok("导入后文本/首轮运行 ok,无 cell 错误", st0.lastRunOk === true && st0.cells.every((c) => c.errors === 0), JSON.stringify(st0.cells.filter((c) => c.errors)));

  /* =====================================================================
   * 1. 首例:4 散点 + 2 曲线覆盖 [0,4];t=3 无实测点但曲线存在;plot 内部采样;1/t 断线
   * ===================================================================== */
  console.log("\n[1] 首例数值/采样/DOM");
  const data0 = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const byId = Object.fromEntries(t.state.cells.map((c) => [c.id, c]));
    const c = (id) => byId[id].result;
    return {
      fit: { points: c("c_fit").points, curves: c("c_fit").curves, canCurve: c("c_fit").canCurve, domainLo: c("c_fit").domainLo, domainHi: c("c_fit").domainHi, xParam: c("c_fit").xParam },
      model: { points: c("c_model").points, curves: c("c_model").curves, chartKind: c("c_model").chartKind, canCurve: c("c_model").canCurve, domainLo: c("c_model").domainLo, domainHi: c("c_model").domainHi },
      plot: { points: c("c_plot").points, curves: c("c_plot").curves, chartKind: c("c_plot").chartKind, mode: c("c_plot").mode, domainLo: c("c_plot").domainLo, domainHi: c("c_plot").domainHi },
      poles: { curves: c("c_poles").curves, domainLo: c("c_poles").domainLo, domainHi: c("c_poles").domainHi },
    };
  });
  const xsOf = (cv) => { const out = []; for (const seg of (cv.segments || [])) for (const p of (seg.points || [])) out.push(p.x); return out; };
  const ysOf = (cv) => { const out = []; for (const seg of (cv.segments || [])) for (const p of (seg.points || [])) out.push(p.y); return out; };
  const spansX = (cv, x) => (cv.segments || []).some((seg) => { const pts = seg.points || []; if (!pts.length) return false; const xs = pts.map((p) => p.x); return Math.min(...xs) <= x && x <= Math.max(...xs); });
  ok("c_fit:4 个实测散点(行键 1,2,3,5;t=3 缺测被跳过),canCurve=true,域 [0,4]", data0.fit.points.length === 4 && eq(data0.fit.points.map((p) => p.key), ["1", "2", "3", "5"]) && data0.fit.canCurve === true && near(data0.fit.domainLo, 0) && near(data0.fit.domainHi, 4) && data0.fit.xParam === "t", JSON.stringify({ n: data0.fit.points.length, keys: data0.fit.points.map((p) => p.key), c: data0.fit.canCurve, d: [data0.fit.domainLo, data0.fit.domainHi] }));
  ok("c_fit:UI 图层 u_1 被内核采样(state=ok)", data0.fit.curves.length === 1 && data0.fit.curves[0].id === "u_1" && data0.fit.curves[0].state === "ok" && data0.fit.curves[0].segments.length >= 1, JSON.stringify(data0.fit.curves.map((x) => [x.id, x.state])));
  ok("c_model:4 个散点 + 恰好 2 条曲线(chartKind=curve,域 [0,4])", data0.model.points.length === 4 && data0.model.curves.length === 2 && data0.model.chartKind === "curve" && near(data0.model.domainLo, 0) && near(data0.model.domainHi, 4), JSON.stringify({ p: data0.model.points.length, c: data0.model.curves.length, k: data0.model.chartKind }));
  ok("c_model:两条曲线覆盖 [0,4] 且 t=3 处存在(无实测点也有函数)", data0.model.curves.every((cv) => { const xs = xsOf(cv); return cv.state === "ok" && near(Math.min(...xs), 0, 1e-9) && near(Math.max(...xs), 4, 1e-9) && spansX(cv, 3); }), JSON.stringify(data0.model.curves.map((cv) => { const xs = xsOf(cv); return [cv.id, cv.state, Math.min(...xs), Math.max(...xs), spansX(cv, 3)]; })));
  ok("c_model:散点 x 不含 3(t=3 无实测),但曲线有非整数自适应采样点", !data0.model.points.some((p) => Math.abs(Number(p.x && p.x.value != null ? p.x.value : p.x) - 3) < 1e-9) && data0.model.curves.every((cv) => xsOf(cv).some((x) => Math.abs(x - Math.round(x)) > 1e-9)), JSON.stringify(data0.model.points.map((p) => p.x && p.x.value)));
  ok("c_plot:chartKind=plot / mode=plot / 0 散点 / 2 曲线,域 [0,3.14]", data0.plot.chartKind === "plot" && data0.plot.mode === "plot" && data0.plot.points.length === 0 && data0.plot.curves.length === 2 && near(data0.plot.domainLo, 0) && near(data0.plot.domainHi, 3.14, 1e-3), JSON.stringify({ k: data0.plot.chartKind, m: data0.plot.mode, p: data0.plot.points.length, c: data0.plot.curves.length, d: [data0.plot.domainLo, data0.plot.domainHi] }));
  for (const [i, fn] of [[0, Math.sin], [1, Math.cos]]) {
    const cv = data0.plot.curves[i];
    const xs = xsOf(cv);
    const between = xs.filter((x) => x > 0.3 + 1e-6 && x < 1.4 - 1e-6);
    const segs = cv.segments.map((s) => s.points || []);
    const allPts = segs.flat();
    // 采样点不一定恰好落在 0.3/1.4(网格因曲线而异):取最近样本,要求足够近且 y 与函数值吻合。
    const nearest = (x0) => allPts.reduce((best, p) => (Math.abs(p.x - x0) < Math.abs(best.x - x0) ? p : best), allPts[0]);
    const p03 = nearest(0.3), p14 = nearest(1.4);
    ok(`plot 曲线 #${i}:覆盖 [0,3.14],0.3 与 1.4 附近有样本且函数值正确`, near(Math.min(...xs), 0, 1e-9) && near(Math.max(...xs), 3.14, 1e-3) && Math.abs(p03.x - 0.3) < 0.02 && Math.abs(p14.x - 1.4) < 0.02 && Math.abs(p03.y - fn(p03.x)) < 1e-4 && Math.abs(p14.y - fn(p14.x)) < 1e-4, JSON.stringify({ min: Math.min(...xs), max: Math.max(...xs), n: xs.length, p03, p14 }));
    ok(`plot 曲线 #${i}:0.3 与 1.4 之间至少 3 个内部采样点`, new Set(between.map((x) => x.toPrecision(10))).size >= 3, between.length);
  }
  const pole = data0.poles.curves[0];
  const poleSegs = pole.segments || [];
  const segCrossesZero = poleSegs.some((seg) => { const xs = (seg.points || []).map((p) => p.x); return xs.length && Math.min(...xs) < 0 && Math.max(...xs) > 0; });
  ok("1/t:至少 2 段且无跨 t=0 的段,无 NaN/Inf", poleSegs.length >= 2 && !segCrossesZero && ysOf(pole).every((y) => Number.isFinite(y)) && xsOf(pole).every((x) => Number.isFinite(x) && Math.abs(x) > 1e-12), JSON.stringify(poleSegs.map((s) => [s.points[0].x, s.points[s.points.length - 1].x])));
  ok("1/t:breaks 有断线提示,域仍为 [-1,1]", Array.isArray(pole.breaks) && pole.breaks.length >= 1 && near(data0.poles.domainLo, -1) && near(data0.poles.domainHi, 1), JSON.stringify({ b: pole.breaks, d: [data0.poles.domainLo, data0.poles.domainHi] }));

 await page.locator('section.cell[data-cell-id="c_poles"] textarea.cell-source').focus();
 await page.waitForTimeout(350);
  const dom0 = await page.evaluate(() => {
    const txt = (sel) => (document.querySelector(sel)?.textContent || "").replace(/\s+/g, " ").trim();
    const cells = Array.from(document.querySelectorAll("section.cell"));
    return {
      tableCount: document.querySelectorAll("table.r2-table").length,
      scatterCount: document.querySelectorAll("svg.r2-scatter-svg").length,
      pointCount: document.querySelectorAll("svg.r2-scatter-svg circle.r2-point").length,
      curvePathCount: document.querySelectorAll("svg.r2-scatter-svg path.r2-curve").length,
      panels: document.querySelectorAll(".r2-curve-panel").length,
      rows: Array.from(document.querySelectorAll(".r2-curve-row")).map((r) => ({ id: r.getAttribute("data-layer-id"), core: r.getAttribute("data-layer-core"), state: r.getAttribute("data-layer-state"), hidden: r.getAttribute("data-layer-hidden") })),
      poleWarn: txt("#contextbar .context-notices"),
      poleWarnItems: document.querySelectorAll("#contextbar .context-notice").length,
     bodyPoleWarn: document.querySelectorAll('section.cell[data-cell-id="c_poles"] .r2-curve-warn').length,
      c_modelWarn: document.querySelectorAll('section.cell[data-cell-id="c_model"] .r2-curve-warn').length,
      unknown: document.querySelectorAll(".result-text.unknown").length,
      errorBanners: Array.from(document.querySelectorAll(".banner-err")).map((b) => b.textContent.slice(0, 80)),
      c_plotRoot: document.querySelector('section.cell[data-cell-id="c_plot"] .r2-scatter-root')?.getAttribute("data-chart-kind"),
      c_plotMode: !!document.querySelector('section.cell[data-cell-id="c_plot"] .r2-scatter-mode'),
      c_fitRows: document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-curve-row').length,
    };
  });
  ok("DOM:1 表 4 图,8 散点,7 段曲线 path,4 个曲线面板", dom0.tableCount === 1 && dom0.scatterCount === 4 && dom0.pointCount === 8 && dom0.curvePathCount === 7 && dom0.panels === 4, JSON.stringify(dom0));
  ok("DOM:曲线行 6 条(u_1 + 2 model + 2 plot + 1 pole),均 state=ok 未隐藏", dom0.rows.length === 6 && dom0.rows.every((r) => r.state === "ok" && r.hidden === "0") && dom0.c_fitRows === 1, JSON.stringify(dom0.rows));
  ok("1/t 极点图断线告警只在顶部上下文区出现一次(正文不再重复)", /断线/.test(dom0.poleWarn) && /极点|无效/.test(dom0.poleWarn) && dom0.poleWarnItems >= 1 && dom0.bodyPoleWarn === 0 && dom0.c_modelWarn === 0, JSON.stringify({ w: dom0.poleWarn, n: dom0.poleWarnItems, body: dom0.bodyPoleWarn }));
  ok("plot 根 data-chart-kind=plot 且无数据源下拉;无未知结果/错误横幅", dom0.c_plotRoot === "plot" && dom0.c_plotMode === false && dom0.unknown === 0 && dom0.errorBanners.length === 0, JSON.stringify({ k: dom0.c_plotRoot, mode: dom0.c_plotMode, u: dom0.unknown, e: dom0.errorBanners }));

  /* =====================================================================
   * 2. 标签/图注/正文引用渲染 + 入场状态
   * ===================================================================== */
  console.log("\n[2] 标签 / 图注 / 正文引用");
  const lab0 = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    return t.state.projectLabels.map((l) => ({ id: l.id, name: l.name, kind: l.target.kind, cell: l.target.cellId, layerId: l.target.layerId || "", origin: l.origin }));
  });
  ok("9 个标签:5 表达式(obs/fit/model/wave/pole)+ 4 编辑器(fitline/拟合主曲线/数据行/迭代结果)", lab0.length === 9 && ["obs", "fit", "model", "wave", "pole"].every((n) => lab0.some((l) => l.name === n && l.origin === "expr")) && ["fitline", "拟合主曲线", "数据行", "迭代结果"].every((n) => lab0.some((l) => l.name === n && l.origin === "editor")), JSON.stringify(lab0));
  ok("图层标签 拟合主曲线 → c_fit/layer u_1;行/结果标签目标正确", lab0.some((l) => l.name === "拟合主曲线" && l.kind === "layer" && l.cell === "c_fit" && l.layerId === "u_1") && lab0.some((l) => l.name === "数据行" && l.kind === "row" && l.cell === "c_y") && lab0.some((l) => l.name === "迭代结果" && l.kind === "result" && l.cell === "c_it"), JSON.stringify(lab0));
  ok("编辑器标签不被对账删除/翻转(首次运行后仍 editor)", lab0.filter((l) => l.origin === "editor").length === 4, JSON.stringify(lab0.map((l) => [l.name, l.origin])));
  ok("图注/表注:5 个 caption input,5 个 caption 块", await page.locator(".r2-caption-input").count() === 5 && await page.locator(".r2-caption").count() === 5);
  ok("无图注的旧任务不渲染 caption,改由结果动作条「加图注/加表注」按需创建(旧 R2 页面几何不变)", await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const saved = JSON.parse(JSON.stringify(t.state.projectCaptions));
    t.state.projectCaptions = {};
    t.updateAllResults();
    const n = document.querySelectorAll(".r2-caption-input").length;
    const addBtns = Array.from(document.querySelectorAll(".r2-caption-add")).map((b) => b.textContent);
    t.state.projectCaptions = saved;
    t.updateAllResults();
    return n === 0 && addBtns.length === 5 && addBtns.filter((x) => x === "加表注").length === 1 && addBtns.filter((x) => x === "加图注").length === 4;
  }), "caption-less rendering");
  await page.waitForTimeout(350);

  const pc = {};
  for (const id of ["c_obs", "c_fit", "c_model", "c_plot", "c_poles"]) pc[id] = (await previewChips(id)).map((x) => x.text);
  ok("表注 c_obs:图 1(拟合图)/图 2(派生曲线图)", eq(pc.c_obs, ["图 1", "图 2"]), JSON.stringify(pc.c_obs));
  ok("图注 c_fit:表 1 / 公式 1 / 图 1 · 拟合主曲线", eq(pc.c_fit, ["表 1", "公式 1", "图 1 · 拟合主曲线"]), JSON.stringify(pc.c_fit));
  ok("图注 c_model:表 1 / 图 1 / 图 3", eq(pc.c_model, ["表 1", "图 1", "图 3"]), JSON.stringify(pc.c_model));
  ok("图注 c_plot:图 1;图注 c_poles:表 1", eq(pc.c_plot, ["图 1"]) && eq(pc.c_poles, ["表 1"]), JSON.stringify({ p: pc.c_plot, po: pc.c_poles }));
  const allChips0 = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-ref-chip")).map((c) => c.getAttribute("data-ref-ok")));
  ok("页面上全部引用 chip 有效(data-ref-ok=1)", allChips0.length > 0 && allChips0.every((x) => x === "1"), JSON.stringify(allChips0));
  ok("纯注释单元格 c_note_data 以正文显示(data-prose=1;class r2-prose)", await page.evaluate(() => { const box = document.querySelector('section.cell[data-cell-id="c_note_data"] .cell-result'); return box?.getAttribute("data-prose") === "1" && box.classList.contains("r2-prose") && !!box.querySelector(".r2-comment-refs.r2-prose"); }));
  ok("正文 c_note_data chips:表 1 / 图 1 / 图 2;c_note_method:公式 1 / 图 1 · 拟合主曲线 / 图 3 / 图 4", eq((await commentChips("c_note_data")).map((x) => x.text), ["表 1", "图 1", "图 2"]) && eq((await commentChips("c_note_method")).map((x) => x.text), ["公式 1", "图 1 · 拟合主曲线", "图 3", "图 4"]), JSON.stringify({ d: (await commentChips("c_note_data")).map((x) => x.text), m: (await commentChips("c_note_method")).map((x) => x.text) }));
  ok("普通单元格 c_model 的注释引用块只显示图 1(不破坏结果渲染)", eq((await commentChips("c_model")).map((x) => x.text), ["图 1"]) && !!(await cellState("c_model")).result, JSON.stringify((await commentChips("c_model")).map((x) => x.text)));
  ok("顶栏「标签」按钮:无失效计数", (await page.locator("#btnLabels").textContent()) === "标签" && (await page.locator("#btnLabels").getAttribute("data-orphan-count")) === "0");

  /* =====================================================================
   * 3. 引用导航:图↔表↔图层 chip 点击高亮 + 返回来源;backlinks 跳转
   * ===================================================================== */
  console.log("\n[3] 引用导航 / 返回来源 / backlinks");
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-caption-preview .r2-ref-chip').first().click();
  await page.waitForTimeout(220);
  let nav = await page.evaluate(() => ({
    backVisible: !document.querySelector("#btnRefBack").classList.contains("hidden"),
    hlCells: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")),
    hlAttr: Array.from(document.querySelectorAll('.cell[data-ref-highlight="1"]')).map((c) => c.getAttribute("data-cell-id")),
    hlTarget: document.querySelectorAll('.cell[data-cell-id="c_fit"] .r2-ref-target').length,
  }));
  ok("表注 chip 图 1 → 高亮 c_fit 并显示 #btnRefBack;目标结果区 .r2-ref-target", nav.backVisible && eq(nav.hlCells, ["c_fit"]) && nav.hlAttr.includes("c_fit") && nav.hlTarget >= 1, JSON.stringify(nav));
  await page.locator("#btnRefBack").click();
  await page.waitForTimeout(160);
  nav = await page.evaluate(() => ({ backHidden: document.querySelector("#btnRefBack").classList.contains("hidden"), hl: document.querySelectorAll(".r2-ref-highlight").length, active: document.activeElement && (document.activeElement.className || ""), activeCell: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-cell-id") }));
  ok("返回来源:隐藏按钮/清除高亮/焦点回到 c_obs 表注输入框", nav.backHidden && nav.hl === 0 && /r2-caption-input/.test(nav.active) && nav.activeCell === "c_obs", JSON.stringify(nav));

  // 图层 chip → 高亮 c_fit 及 u_1 曲线行
  const layerChip = page.locator('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip', { hasText: "拟合主曲线" });
  await layerChip.click();
  await page.waitForTimeout(260);
  nav = await page.evaluate(() => ({
    backVisible: !document.querySelector("#btnRefBack").classList.contains("hidden"),
    hl: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")),
    layerHl: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-curve-row.r2-ref-target-layer')).map((r) => r.getAttribute("data-layer-id")),
  }));
  ok("图层 chip(图 1 · 拟合主曲线)→ 高亮 c_fit 且对应 .r2-curve-row[data-layer-id=u_1] 高亮", nav.backVisible && eq(nav.hl, ["c_fit"]) && eq(nav.layerHl, ["u_1"]), JSON.stringify(nav));
  await page.locator("#btnRefBack").click();
  await page.waitForTimeout(150);

  // 表 chip from c_fit → c_obs
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip').first().click();
  await page.waitForTimeout(220);
  nav = await page.evaluate(() => ({ hl: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")), target: document.querySelectorAll('section.cell[data-cell-id="c_obs"] .r2-ref-target').length }));
  ok("图注 chip 表 1 → 高亮 c_obs 表格宿主", eq(nav.hl, ["c_obs"]) && nav.target >= 1, JSON.stringify(nav));
  await page.locator("#btnRefBack").click();
  await page.waitForTimeout(150);

  // 正文 chip → 高亮 c_obs;back 回 c_note_data 源码
  await page.locator('section.cell[data-cell-id="c_note_data"] .r2-ref-chip').first().click();
  await page.waitForTimeout(220);
  nav = await page.evaluate(() => ({ hl: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")), back: !document.querySelector("#btnRefBack").classList.contains("hidden") }));
  ok("正文 chip 表 1 → 高亮 c_obs", nav.back && eq(nav.hl, ["c_obs"]), JSON.stringify(nav));
  await page.locator("#btnRefBack").click();
  await page.waitForTimeout(150);
  nav = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.className, cell: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-cell-id"), sel: document.activeElement && document.activeElement.selectionStart }));
  ok("正文返回来源:焦点回到 c_note_data 源码,选中引用 token", /cell-source/.test(nav.active || "") && nav.cell === "c_note_data" && nav.sel > 0, JSON.stringify(nav));

  // backlinks:打开 c_obs 详情,obs 标签的「被引用 N 处」≥4,点击一条跳到图注
  await openDetails("c_obs");
  const bl = await page.evaluate(() => {
    const row = document.querySelector('section.cell[data-cell-id="c_obs"] .r2-label-row[data-label-id="lbl_obs"]');
    return { count: Number(row?.querySelector(".r2-label-backlinks")?.getAttribute("data-backlink-count") || -1), items: Array.from(row?.querySelectorAll(".r2-backlink-item") || []).map((b) => ({ text: b.textContent, block: b.getAttribute("data-backlink-block"), cell: b.getAttribute("data-backlink-cell") })) };
  });
  ok("c_obs 的 obs 标签 backlinks ≥4(图注/正文/源文),列出块类型", bl.count >= 4 && bl.items.some((x) => x.block === "caption:c_fit") && bl.items.some((x) => x.block === "src:c_note_data"), JSON.stringify(bl));
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-row[data-label-id="lbl_obs"] .r2-backlink-item[data-backlink-block="caption:c_fit"]').click();
  await page.waitForTimeout(250);
  let jump = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.className, cell: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-cell-id"), hl: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")) }));
  ok("backlink 点击跳到 c_fit 图注输入框并高亮 c_fit", /r2-caption-input/.test(jump.active || "") && jump.cell === "c_fit" && eq(jump.hl, ["c_fit"]), JSON.stringify(jump));

  /* =====================================================================
   * 4. 曲线 UI:添加/改名/调色/线型/隐藏/移除 + 核心层移除/恢复 + 缩放细化
   * ===================================================================== */
  console.log("\n[4] 曲线图层与缩放");
  const fitCell = page.locator('section.cell[data-cell-id="c_fit"]');
  // 添加 UI 图层 u_2:0.5*t
  await fitCell.locator(".r2-curve-add-expr").fill("0.5*t");
  await fitCell.locator(".r2-curve-add-btn").click();
  ok("添加函数 0.5*t → UI 图层 u_2 被内核采样(state=ok),c_fit 2 条曲线", await settle(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_fit");
      const ui = t.state.projectSettings.scatterUI.c_fit;
      return t.state.running === null && Array.isArray(ui.layers) && ui.layers.length === 2 && ui.layers[1].id === "u_2" && c.result.curves.length === 2 && c.result.curves[1].id === "u_2" && c.result.curves[1].state === "ok";
    } catch (e) { return false; }
  }, 30000));
  ok("u_2 曲线行/路径/DOM 出现,面板计数 2", await page.evaluate(() => document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-curve-row').length === 2 && !!document.querySelector('section.cell[data-cell-id="c_fit"] path.r2-curve[data-layer-id="u_2"]') && document.querySelector('section.cell[data-cell-id="c_fit"] .r2-curve-panel')?.getAttribute("data-curve-count") === "2"));
  // 改名
  const u2row = fitCell.locator('.r2-curve-row[data-layer-id="u_2"]');
  await u2row.locator(".r2-curve-name").fill("近似二次");
  await u2row.locator(".r2-curve-name").press("Tab");
  await page.waitForTimeout(450);
  ok("u_2 改名为 近似二次:ui.layers + 预览模型 + 图例同步", await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_fit");
    const ui = t.state.projectSettings.scatterUI.c_fit;
    const m = c._r2Scatter.getModel();
    const cv = m.curves.find((x) => x.id === "u_2");
    return ui.layers[1].name === "近似二次" && cv && cv.name === "近似二次" && Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-legend-label')).some((n) => n.textContent === "近似二次");
  }));
  // 调色
  await u2row.locator(".r2-curve-color").evaluate((el) => { el.value = "#059669"; el.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForTimeout(400);
  ok("u_2 调色 #059669:ui.layers + 模型 + path data-color", await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_fit");
    const cv = c._r2Scatter.getModel().curves.find((x) => x.id === "u_2");
    const path = document.querySelector('section.cell[data-cell-id="c_fit"] path.r2-curve[data-layer-id="u_2"]');
    return t.state.projectSettings.scatterUI.c_fit.layers[1].color === "#059669" && cv.color === "#059669" && path && path.getAttribute("data-color") === "#059669";
  }));
  // 线型
  await fitCell.locator('.r2-curve-row[data-layer-id="u_2"] .r2-curve-style').selectOption("dashed");
  await page.waitForTimeout(400);
  ok("u_2 线型 dashed:ui.layers + 模型 + path data-style", await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_fit");
    const cv = c._r2Scatter.getModel().curves.find((x) => x.id === "u_2");
    const path = document.querySelector('section.cell[data-cell-id="c_fit"] path.r2-curve[data-layer-id="u_2"]');
    return t.state.projectSettings.scatterUI.c_fit.layers[1].style === "dashed" && cv.style === "dashed" && path && path.getAttribute("data-style") === "dashed";
  }));
  // 隐藏
  await fitCell.locator('.r2-curve-row[data-layer-id="u_2"] .r2-curve-hidden').check();
  await page.waitForTimeout(450);
  ok("u_2 隐藏:ui.hidden=true,路径不画,图例剔除,行仍在", await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_fit");
    const ui = t.state.projectSettings.scatterUI.c_fit;
    const cv = c._r2Scatter.getModel().curves.find((x) => x.id === "u_2");
    return ui.layers[1].hidden === true && cv && cv.hidden === true && !document.querySelector('section.cell[data-cell-id="c_fit"] path.r2-curve[data-layer-id="u_2"]') && !Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-legend-label')).some((n) => n.textContent === "近似二次") && document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-curve-row').length === 2;
  }));
  await fitCell.locator('.r2-curve-row[data-layer-id="u_2"] .r2-curve-hidden').uncheck();
  await page.waitForTimeout(450);
  ok("u_2 取消隐藏:路径恢复", await page.evaluate(() => !!document.querySelector('section.cell[data-cell-id="c_fit"] path.r2-curve[data-layer-id="u_2"]')));
  // 移除 UI 图层
  await fitCell.locator('.r2-curve-row[data-layer-id="u_2"] .r2-curve-remove').click();
  ok("移除 UI 图层 u_2 → ui.layers=1 且内核结果只剩 u_1", await settle(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_fit");
      return t.state.running === null && t.state.projectSettings.scatterUI.c_fit.layers.length === 1 && c.result.curves.length === 1 && c.result.curves[0].id === "u_1";
    } catch (e) { return false; }
  }, 30000));
  // 核心层移除/恢复(c_model:curve:0)
  const modelCell = page.locator('section.cell[data-cell-id="c_model"]');
  await modelCell.scrollIntoViewIfNeeded();
  await modelCell.locator('.r2-curve-row[data-layer-id="c_model:curve:0"] .r2-curve-remove').click();
  await settle(async () => { try { const t = (await import("/js/app.mjs")).__test; return t.state.running === null && t.state.projectSettings.scatterUI.c_model.layerOverrides["c_model:curve:0"].removed === true; } catch (e) { return false; } }, 20000);
  await page.waitForTimeout(400);
  ok("核心层移除:override.removed=true,路径不画,行保留「恢复」按钮与 已移除 标记", await page.evaluate(() => {
    const row = document.querySelector('section.cell[data-cell-id="c_model"] .r2-curve-row[data-layer-id="c_model:curve:0"]');
    return row && row.getAttribute("data-layer-removed") === "1" && !!row.querySelector(".r2-curve-restore") && !document.querySelector('section.cell[data-cell-id="c_model"] path.r2-curve[data-layer-id="c_model:curve:0"]') && document.querySelectorAll('section.cell[data-cell-id="c_model"] path.r2-curve').length === 1;
  }));
  await modelCell.locator('.r2-curve-row[data-layer-id="c_model:curve:0"] .r2-curve-restore').click();
  await settle(async () => { try { const t = (await import("/js/app.mjs")).__test; const ov = t.state.projectSettings.scatterUI.c_model.layerOverrides["c_model:curve:0"]; return t.state.running === null && (!ov || ov.removed !== true); } catch (e) { return false; } }, 20000);
  await page.waitForTimeout(500);
  ok("核心层恢复:两条路径重新绘制", await page.evaluate(() => document.querySelectorAll('section.cell[data-cell-id="c_model"] path.r2-curve').length === 2));

  // 缩放细化:c_plot 放大 → state.curveZoom + 内核 sampledWindow;重置 → 清空
  const plotCell = page.locator('section.cell[data-cell-id="c_plot"]');
  await plotCell.scrollIntoViewIfNeeded();
  await plotCell.locator(".r2-scatter-viewbar button", { hasText: "放大" }).click();
  const zoomOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_plot");
      const z = t.state.curveZoom.c_plot;
      const r = c.result;
      return t.state.running === null && Array.isArray(z) && r && typeof r.sampledWindowLo === "number" && typeof r.sampledWindowHi === "number";
    } catch (e) { return false; }
  }, 40000, "zoom refine");
  const zoomInfo = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_plot");
    const r = c.result;
    const xs = r.curves.flatMap((cv) => cv.segments.flatMap((s) => s.points.map((p) => p.x)));
    return { zoom: t.state.curveZoom.c_plot, win: [r.sampledWindowLo, r.sampledWindowHi], dom: [r.domainLo, r.domainHi], auto: [r.autoXMin, r.autoXMax], allIn: xs.every((x) => x >= r.sampledWindowLo - 1e-9 && x <= r.sampledWindowHi + 1e-9), n: xs.length, panel: document.querySelector('section.cell[data-cell-id="c_plot"] .r2-curve-sampled-window')?.textContent || "" };
  });
  ok("放大 → state.curveZoom 记录视窗,内核返回 sampledWindow,只含窗口内点,domain/auto 不变", zoomOk && zoomInfo.zoom.length === 2 && zoomInfo.zoom[0] < zoomInfo.zoom[1] && zoomInfo.win[0] > 0 && zoomInfo.win[1] < 3.14 && zoomInfo.allIn && near(zoomInfo.dom[0], 0) && near(zoomInfo.dom[1], 3.14, 1e-3) && near(zoomInfo.auto[0], 0) && near(zoomInfo.auto[1], 3.14, 1e-3) && zoomInfo.n > 10, JSON.stringify(zoomInfo));
  ok("面板显示「当前细化采样窗口」提示", /细化采样窗口/.test(zoomInfo.panel), zoomInfo.panel);
  await plotCell.locator(".r2-scatter-viewbar button", { hasText: "重置缩放" }).click();
  const unzoomOk = await until(async () => {
    try { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_plot"); return t.state.running === null && !t.state.curveZoom.c_plot && c.result.sampledWindowLo == null; } catch (e) { return false; }
  }, 40000, "zoom reset");
  const unzoomInfo = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_plot");
    const xs = c.result.curves.flatMap((cv) => cv.segments.flatMap((s) => s.points.map((p) => p.x)));
    return { z: t.state.curveZoom.c_plot === undefined, sw: c.result.sampledWindowLo == null, min: Math.min(...xs), max: Math.max(...xs), n: xs.length };
  });
  ok("重置缩放 → 删除 curveZoom,内核恢复完整域采样([0,3.14])", unzoomOk && unzoomInfo.z && unzoomInfo.sw && near(unzoomInfo.min, 0, 1e-9) && near(unzoomInfo.max, 3.14, 1e-3) && unzoomInfo.n > 20, JSON.stringify(unzoomInfo));

  /* =====================================================================
   * 5. 横轴 t^2 禁用曲线并暂停图层;恢复合法绑定后自动恢复;选集边界刷新
   * ===================================================================== */
  console.log("\n[5] 横轴 t^2 禁用 / 选集边界刷新");
  const fitOrig = (await cellState("c_fit")).source;
  await setSource("c_fit", 'label["fit",scatter[t^2,y[t+1],it]]');
  const disabledOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_fit");
      return t.state.running === null && c.result && c.result.canCurve === false && c.result.curves.length === 1 && c.result.curves[0].state === "paused";
    } catch (e) { return false; }
  }, 40000, "t^2 disabled");
  await page.waitForTimeout(500);
  const dis = await page.evaluate(() => {
    const sec = document.querySelector('section.cell[data-cell-id="c_fit"]');
    const btn = sec.querySelector(".r2-curve-add-btn");
    const why = document.querySelector("#contextbar .context-notices");
    const row = sec.querySelector('.r2-curve-row[data-layer-id="u_1"]');
    return {
      disabled: btn && btn.disabled === true, btnTitle: btn && btn.title, why: why && why.textContent, whyVisible: document.querySelectorAll("#contextbar .context-notice").length >= 1, bodyReason: sec.querySelectorAll(".r2-curve-disabled-reason").length,
      rowState: row && row.getAttribute("data-layer-state"), reason: row && row.querySelector(".r2-curve-reason")?.textContent || "", expr: sec.querySelector('.r2-curve-row[data-layer-id="u_1"] .r2-curve-name')?.value,
      canCurve: sec.querySelector('.r2-curve-panel')?.getAttribute("data-can-curve"),
      cellErrors: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .cell-error')).map((e) => e.textContent),
      runOk: null,
    };
  });
  ok("t^2:添加函数按钮 disabled;原因只在顶部上下文区出现一次(要求横轴直接绑定当前参数)", disabledOk && dis.disabled && !!(dis.btnTitle || "").length && dis.whyVisible && dis.bodyReason === 0 && /横轴|参数|不能叠加|绑定/.test(dis.why || "") && dis.canCurve === "0" && dis.cellErrors.length === 0, JSON.stringify(dis));
  const u1expr = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_fit"); return c.result.curves[0].expr; });
  ok("t^2:UI 图层 u_1 保留为 paused(行 data-layer-state=paused,带原因,名称/expr 保留)", dis.rowState === "paused" && /(参数|横轴|绑定|不能|暂停)/.test(dis.reason) && dis.expr === "拟合主曲线" && u1expr === "1.02*t^2", JSON.stringify({ s: dis.rowState, r: dis.reason, e: dis.expr, expr: u1expr }));
  ok("t^2:c_model 依赖 curve[ref[\"fit\"]] 的 run 失败 → 报错且保留旧值标注(非静默)", await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return t.state.lastRunOk === false; }) && await page.evaluate(() => { const c = document.querySelector('section.cell[data-cell-id="c_model"]'); return c.classList.contains("has-error") || !!c.querySelector(".stale-badge"); }));
  // 恢复横轴
  await setSource("c_fit", fitOrig);
  const restoredOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_fit");
      const m = t.state.cells.find((x) => x.id === "c_model");
      return t.state.running === null && t.state.lastRunOk === true && c.result && c.result.canCurve === true && c.result.curves.length === 1 && c.result.curves[0].state === "ok" && m.result && m.result.curves && m.result.curves.length === 2 && !m.stale;
    } catch (e) { return false; }
  }, 40000, "t restored");
  await page.waitForTimeout(500);
  ok("恢复 scatter[t,…]:canCurve=true,u_1 自动恢复 ok,c_model 重新成功且 2 曲线", restoredOk && await page.evaluate(() => { const sec = document.querySelector('section.cell[data-cell-id="c_fit"]'); const btn = sec.querySelector(".r2-curve-add-btn"); return btn && btn.disabled === false && !sec.querySelector(".r2-curve-disabled-reason"); }));

  // 选集边界刷新:it = t in 0..4 → 1..3
  const itOrig = (await cellState("c_it")).source;
  await setSource("c_it", "it = t in 1..3");
  const boundsOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((x) => x.id === "c_fit").result;
      const m = t.state.cells.find((x) => x.id === "c_model").result;
      return t.state.running === null && t.state.lastRunOk === true && f && Math.abs(f.domainLo - 1) < 1e-9 && Math.abs(f.domainHi - 3) < 1e-9 && m && Math.abs(m.domainLo - 1) < 1e-9 && Math.abs(m.domainHi - 3) < 1e-9;
    } catch (e) { return false; }
  }, 40000, "bounds refresh");
  const bounds = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const f = t.state.cells.find((x) => x.id === "c_fit").result;
    const m = t.state.cells.find((x) => x.id === "c_model").result;
    const xs = m.curves.flatMap((cv) => cv.segments.flatMap((s) => s.points.map((p) => p.x)));
    return { fpts: f.points.length, fdom: [f.domainLo, f.domainHi], mdom: [m.domainLo, m.domainHi], mpts: m.points.length, min: Math.min(...xs), max: Math.max(...xs) };
  });
  ok("选集 0..4→1..3:散点 4→2(t=3→y[4] 缺测)、域 [1,3]、两条曲线覆盖 [1,3](边界随选集刷新)", boundsOk && bounds.fpts === 2 && bounds.mpts === 2 && eq(bounds.fdom, [1, 3]) && eq(bounds.mdom, [1, 3]) && near(bounds.min, 1, 1e-9) && near(bounds.max, 3, 1e-9), JSON.stringify(bounds));
  await setSource("c_it", itOrig);
  await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const f = t.state.cells.find((x) => x.id === "c_fit").result;
      return t.state.running === null && t.state.lastRunOk === true && f && Math.abs(f.domainLo) < 1e-9 && Math.abs(f.domainHi - 4) < 1e-9 && f.points.length === 4;
    } catch (e) { return false; }
  }, 40000, "bounds restored");
  await page.waitForTimeout(500);
  ok("恢复 it=0..4:域与散点回到 [0,4]/4 点", await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const f = t.state.cells.find((x) => x.id === "c_fit").result; return f.domainLo === 0 && f.domainHi === 4 && f.points.length === 4; }));

  /* =====================================================================
   * 6. 标签添加(重名定位)/重命名(只改引用与源文)/图注补全/源码补全/撤销/删除/同名不接管/重绑
   * ===================================================================== */
  console.log("\n[6] 标签增删改 / 补全 / 失效重绑 / 撤销");

  // 6.1 重名添加:在 c_fit 详情给已有对象重复添加 "obs" → 定位 c_obs,不新增
  await openDetails("c_fit");
  const beforeDup = (await stateSummary()).labels.length;
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-name').fill("obs");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-add-btn').click();
  await page.waitForTimeout(450);
  const dup = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    return { n: t.state.projectLabels.length, toast: Array.from(document.querySelectorAll(".toast")).map((x) => x.textContent), hl: Array.from(document.querySelectorAll(".cell.r2-ref-highlight")).map((c) => c.getAttribute("data-cell-id")) };
  });
  ok("重名添加:不新增标签,提示「标签名已存在，已定位已有对象」并高亮已有目标 c_obs", dup.n === beforeDup && dup.toast.some((x) => /标签名已存在/.test(x) && /定位已有对象/.test(x)) && eq(dup.hl, ["c_obs"]), JSON.stringify(dup));

  // 6.2 给 c_fit 添加编辑器标签 拟合结果(chart) + 图注引用
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-name').fill("拟合结果");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-kind').selectOption("chart");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-add-btn').click();
  await page.waitForTimeout(500);
  const added = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const l = t.state.projectLabels.find((x) => x.name === "拟合结果");
    const row = l ? document.querySelector(`section.cell[data-cell-id="c_fit"] .r2-label-row[data-label-id="${l.id}"]`) : null;
    return { l, n: t.state.projectLabels.length, chip: row?.querySelector(".r2-label-chip")?.textContent || "" };
  });
  ok("添加编辑器标签 拟合结果(chart) → origin editor、chip 图 1、行重建", added.l && added.n === beforeDup + 1 && added.l.origin === "editor" && added.l.target.cellId === "c_fit" && added.l.target.kind === "chart" && /^lbl_\d+$/.test(added.l.id) && added.chip === "图 1", JSON.stringify(added));

  // 6.3 图注补全:在 c_fit 图注末尾输入 ref["拟 → Tab 接受 → 追加 ref["拟合结果"] → chip 图 1
  const fitCap = page.locator('section.cell[data-cell-id="c_fit"] .r2-caption-input');
  const capBefore = await fitCap.inputValue();
  await fitCap.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(' 另见 ref["拟');
  await page.waitForTimeout(250);
  const capSug = await page.evaluate(() => ({ open: !document.querySelector('section.cell[data-cell-id="c_fit"] .r2-caption-suggestions').classList.contains("hidden"), items: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-suggestion')).map((b) => b.getAttribute("data-label-name")) }));
  ok("图注输入 ref[\"拟 出现标签补全(拟合结果/拟合主曲线),不抢 IME", capSug.open && capSug.items.includes("拟合结果"), JSON.stringify(capSug));
  // 第一个候选是 拟合主曲线;按 ↓ 选到 拟合结果 再 Tab(补全支持方向键,不抢 Enter)
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(300);
  const capAfter = await page.evaluate(() => {
    const inp = document.querySelector('section.cell[data-cell-id="c_fit"] .r2-caption-input');
    return { val: inp.value, chips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })) };
  });
  ok("图注 Tab 接受补全 → 文本闭合为 ref[\"拟合结果\"],预览出现有效 chip 图 1", capAfter.val.includes('ref["拟合结果"]') && capAfter.val.startsWith(capBefore) && capAfter.chips.length === 4 && capAfter.chips[3].ok === "1" && capAfter.chips[3].text === "图 1", JSON.stringify({ tail: capAfter.val.slice(-40), chips: capAfter.chips }));
  await fitCap.press("Tab"); // blur → change → commit
  await page.waitForTimeout(500);

  // 6.4 源码注释 ref 补全:c_note_data 末尾输入 再引 ref["拟 → Tab → 闭合 → 运行后 chip 有效
  const noteTa = page.locator('section.cell[data-cell-id="c_note_data"] textarea.cell-source');
  await noteTa.scrollIntoViewIfNeeded();
  await noteTa.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(' 再引 ref["拟');
  await page.waitForTimeout(350);
  const srcSug = await page.evaluate(() => ({ open: !document.querySelector("#completionPopup").classList.contains("hidden"), items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((b) => ({ name: b.querySelector(".cm-name")?.textContent, kind: b.getAttribute("data-kind") })) }));
  ok("源码注释输入 ref[\"拟 出现标签名补全(引用候选)", srcSug.open && srcSug.items.some((x) => x.name === "拟合结果" || x.name === "拟合主曲线") && srcSug.items.every((x) => x.kind === "ref" || x.kind === "name"), JSON.stringify(srcSug));
  await page.keyboard.press("Tab");
  await page.waitForTimeout(300);
  const srcAfter = await page.evaluate(() => document.querySelector('section.cell[data-cell-id="c_note_data"] textarea.cell-source').value);
  ok("源码 Tab 接受引用补全 → 闭合为 ref[\"拟合结果\"] 或 ref[\"拟合主曲线\"]", /ref\["(拟合结果|拟合主曲线)"\]/.test(srcAfter), srcAfter.slice(-60));
  const noteOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_note_data");
      return t.state.running === null && t.state.lastRunOk === true && c.result === null;
    } catch (e) { return false; }
  }, 30000, "note run");
  await page.waitForTimeout(500);
  const noteChips = (await commentChips("c_note_data")).map((x) => x.text);
  ok("正文新增引用 chip 有效(共 4 个,末尾为 图 1/图 1 · 拟合主曲线)", noteOk && (await commentChips("c_note_data")).length === 4 && (await commentChips("c_note_data")).every((x) => x.ok === "1") && (noteChips[3] === "图 1" || noteChips[3] === "图 1 · 拟合主曲线"), JSON.stringify(noteChips));

  // 6.5 重命名 obs → 观测表:只改绑定 ref 与 label 定义;普通文本不动
  const srcBeforeRename = Object.fromEntries((await stateSummary()).cells.map((c) => [c.id, c.source]));
  await openDetails("c_obs");
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-row[data-label-id="lbl_obs"] .r2-label-rename').click();
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-rename-input').fill("观测表");
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-rename-save').click();
  const renamedOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const l = t.state.projectLabels.find((x) => x.id === "lbl_obs");
      const c = t.state.cells.find((x) => x.id === "c_obs");
      const f = t.state.cells.find((x) => x.id === "c_fit");
      return t.state.running === null && l && l.name === "观测表" && c.source.startsWith('label["观测表",table[') && Object.values(t.state.projectCaptions).some((v) => v.includes('ref["观测表"]'));
    } catch (e) { return false; }
  }, 40000, "rename obs");
  await page.waitForTimeout(600);
  const ren = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const by = Object.fromEntries(t.state.cells.map((c) => [c.id, c.source]));
    return {
      label: t.state.projectLabels.find((x) => x.id === "lbl_obs"),
      captions: t.state.projectCaptions,
      cobs: by.c_obs, noteData: by.c_note_data, noteMethod: by.c_note_method, fitSrc: by.c_fit, modelSrc: by.c_model,
      taCobs: document.querySelector('section.cell[data-cell-id="c_obs"] textarea.cell-source')?.value,
      chips: { obs: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_obs"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })), fit: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent), note: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })) },
    };
  });
  ok("重命名 obs→观测表:标签 id 不变、名字更新", renamedOk && ren.label && ren.label.id === "lbl_obs" && ren.label.name === "观测表", JSON.stringify(ren.label));
  ok("重命名更新表达式标签定义源文 label[\"观测表\", table[...]](textarea DOM 同步)", ren.cobs.startsWith('label["观测表",table[') && ren.taCobs === ren.cobs, JSON.stringify({ src: ren.cobs.slice(0, 40), ta: ren.taCobs.slice(0, 40) }));
  ok("重命名重写所有绑定图注(表注/图注)但不改不相关图注文本", ren.captions.c_fit.includes('ref["观测表"]') && ren.captions.c_model.includes('ref["观测表"]') && ren.captions.c_poles.includes('ref["观测表"]') && !ren.captions.c_obs.includes("obs"), JSON.stringify(ren.captions));
  ok("重命名重写正文/注释中绑定 ref,未绑定的普通文本(fit/model 引用)原样保留", ren.noteData.includes('ref["观测表"]') && ren.noteData.includes('ref["fit"]') && ren.noteData.includes('ref["model"]') && ren.modelSrc.includes('curve[ref["fit"]') && ren.fitSrc.includes('label["fit"'), JSON.stringify({ nd: ren.noteData.slice(0, 70), nm: ren.noteMethod.slice(0, 40) }));
  ok("重命名后 chip 仍有效:c_obs 表注 [图 1, 图 2];c_fit 图注表 1 有效;正文表 1 有效", eq(ren.chips.obs.map((c) => c.text), ["图 1", "图 2"]) && ren.chips.fit[0] === "表 1" && ren.chips.note.every((c) => c.ok === "1") && ren.chips.note[0].text === "表 1", JSON.stringify(ren.chips));

  // 6.6 删除表达式标签 观测表 → 源文 label[...] 被移除,引用失效,引用绑定的 labelId 保留;撤销恢复
  await openDetails("c_obs");
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-row[data-label-id="lbl_obs"] .r2-label-delete').click();
  const delOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_obs");
      return t.state.running === null && t.state.lastRunOk === true && !t.state.projectLabels.some((x) => x.id === "lbl_obs") && c.source.startsWith("table[") && !c.source.includes("label[");
    } catch (e) { return false; }
  }, 40000, "delete obs expr");
  await page.waitForTimeout(600);
  const del = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const by = Object.fromEntries(t.state.cells.map((c) => [c.id, c.source]));
    return {
      cobs: by.c_obs, labels: t.state.projectLabels.map((x) => x.name),
      fitCap: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      note: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      bindingsFit: (t.state.refBindings["caption:c_fit"] || []).map((b) => b.labelId),
      tableStill: !!(t.state.cells.find((x) => x.id === "c_obs").result && t.state.cells.find((x) => x.id === "c_obs").result.kind === "table"),
      btn: document.querySelector("#btnLabels").textContent,
    };
  });
  ok("删除表达式标签:源码还原为裸 table[...]、标签条目移除,下一次 run 不再登记", delOk && del.cobs.startsWith("table[") && !del.cobs.includes("label[") && !del.labels.includes("观测表") && del.tableStill, JSON.stringify({ src: del.cobs.slice(0, 50), labels: del.labels }));
  ok("删除后引用失效(失效引用:观测表)且 refBindings 仍保留旧 labelId(lbl_obs)", del.fitCap[0].ok === "0" && /失效引用/.test(del.fitCap[0].text) && del.note[0].ok === "0" && del.bindingsFit.includes("lbl_obs"), JSON.stringify({ fitCap: del.fitCap.slice(0, 2), note: del.note.slice(0, 2), b: del.bindingsFit }));

  // 撤销:恢复标签/源文/引用
  await page.locator("#btnUndo").click();
  const undoOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const l = t.state.projectLabels.find((x) => x.id === "lbl_obs");
      const c = t.state.cells.find((x) => x.id === "c_obs");
      const f = t.state.cells.find((x) => x.id === "c_fit");
      return t.state.running === null && t.state.lastRunOk === true && l && l.name === "观测表" && c.source.startsWith('label["观测表",table[') && f.result && f.result.kind === "scatter";
    } catch (e) { return false; }
  }, 40000, "undo delete");
  await page.waitForTimeout(700);
  const undo = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    return {
      label: t.state.projectLabels.find((x) => x.id === "lbl_490") || t.state.projectLabels.find((x) => x.id === "lbl_obs"),
      fitChips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      note: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      cobs: t.state.cells.find((x) => x.id === "c_obs").source,
      warn: t.state.lastRunOk,
    };
  });
  ok("撤销删除:lbl_obs/观测表与源文 label[...] 恢复,图注/正文引用恢复有效(表 1)", undoOk && undo.label && undo.label.id === "lbl_obs" && undo.label.name === "观测表" && undo.cobs.startsWith('label["观测表",table[') && undo.fitChips[0].ok === "1" && undo.fitChips[0].text === "表 1" && undo.note[0].ok === "1" && undo.note[0].text === "表 1", JSON.stringify({ l: undo.label, chips: undo.fitChips.slice(0, 2), note: undo.note.slice(0, 2), src: undo.cobs.slice(0, 40) }));

  // 再次删除 → 新建同名编辑器标签(不同目标)→ 旧引用不被接管 → 重绑
  // 注:撤销/重做会重建 cell 对象并收起详情(既有行为),需重新展开 c_obs 详情。
  await openDetails("c_obs");
  await page.locator('section.cell[data-cell-id="c_obs"] .r2-label-row[data-label-id="lbl_obs"] .r2-label-delete').click();
  await until(async () => { try { const t = (await import("/js/app.mjs")).__test; return t.state.running === null && t.state.lastRunOk === true && !t.state.projectLabels.some((x) => x.id === "lbl_obs"); } catch (e) { return false; } }, 40000, "delete again");
  await page.waitForTimeout(600);
  await openDetails("c_fit");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-name').fill("观测表");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-kind').selectOption("chart");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-add-btn').click();
  await page.waitForTimeout(500);
  const sameName = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const ls = t.state.projectLabels.filter((x) => x.name === "观测表");
    const row = ls[0] ? document.querySelector(`section.cell[data-cell-id="c_fit"] .r2-label-row[data-label-id="${ls[0].id}"]`) : null;
    return {
      ls,
      fitChips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      note: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      newBacklinks: row ? Number(row.querySelector(".r2-label-backlinks")?.getAttribute("data-backlink-count") || 0) : -1,
      oldLabelAlive: t.state.projectLabels.some((x) => x.id === "lbl_obs"),
    };
  });
  ok("新建同名标签 观测表 获新 id(不含旧 lbl_obs),旧引用仍失效、backlinks=0(不静默接管)", sameName.ls.length === 1 && sameName.ls[0].id !== "lbl_obs" && !sameName.oldLabelAlive && sameName.fitChips[0].ok === "0" && sameName.note[0].ok === "0" && sameName.newBacklinks === 0 && /失效引用/.test(sameName.fitChips[0].text), JSON.stringify({ ls: sameName.ls, fit: sameName.fitChips.slice(0, 2), b: sameName.newBacklinks }));
  const newObsId = sameName.ls[0].id;

  // 失效 chip 重绑(图注):c_fit 图注第一个 chip → 选择新 观测表
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip.invalid').first().click();
  await page.waitForTimeout(220);
  const pop = await page.evaluate(() => ({ open: !!document.querySelector(".r2-rebind-pop"), opts: Array.from(document.querySelectorAll(".r2-rebind-select option")).map((o) => o.textContent) }));
  ok("失效 chip 点击 → 重绑 popover 列出可用标签", pop.open && pop.opts.some((o) => /观测表/.test(o)), JSON.stringify(pop));
  await page.locator(".r2-rebind-select").selectOption(newObsId);
  await page.locator(".r2-rebind-ok").click();
  await page.waitForTimeout(400);
  const reFitIdle = await waitIdle();
  await page.waitForTimeout(700);
  const rebind1 = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    return {
      fitChips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => ({ text: c.textContent, ok: c.getAttribute("data-ref-ok") })),
      bind: t.state.refBindings["caption:c_fit"] || [],
      newLabel: t.state.projectLabels.find((x) => x.name === "观测表"),
      row: (() => { const l = t.state.projectLabels.find((x) => x.name === "观测表"); const r = l ? document.querySelector(`section.cell[data-cell-id="c_fit"] .r2-label-row[data-label-id="${l.id}"]`) : null; return r ? Number(r.querySelector(".r2-label-backlinks")?.getAttribute("data-backlink-count") || 0) : -1; })(),
    };
  });
  ok("图注失效 chip 重绑到新 观测表 → chip 图 1 有效,新标签 backlinks 变 1,绑定改指新 id", reFitIdle && rebind1.fitChips[0].ok === "1" && rebind1.fitChips[0].text === "图 1" && rebind1.newLabel && rebind1.bind[0].labelId === rebind1.newLabel.id && rebind1.row === 1, JSON.stringify(rebind1));

  // 失效注释 ref 重绑:c_note_data 首 chip → 新 观测表(src 块,重写源文 textarea)
  await page.locator('section.cell[data-cell-id="c_note_data"] .r2-comment-refs .r2-ref-chip.invalid').first().click();
  await page.waitForTimeout(220);
  const popSrc = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-rebind-select option")).map((o) => o.textContent));
  await page.locator(".r2-rebind-select").selectOption(newObsId);
  await page.locator(".r2-rebind-ok").click();
  await page.waitForTimeout(500);
  const reSrcIdle = await waitIdle();
  await page.waitForTimeout(700);
  const rebind2 = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const c = t.state.cells.find((x) => x.id === "c_note_data");
    return {
      src: c.source, ta: document.querySelector('section.cell[data-cell-id="c_note_data"] textarea.cell-source')?.value,
      chips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c2) => ({ text: c2.textContent, ok: c2.getAttribute("data-ref-ok") })),
      bind: t.state.refBindings["src:c_note_data"] || [],
    };
  });
  ok("源码注释失效 chip 重绑 → 源文/textarea 改写为 观测表、chip 图 1 有效(新标签目标是 c_fit 图表)、绑定新 id(运行成功)", reSrcIdle && rebind2.src.includes('ref["观测表"]') && rebind2.ta === rebind2.src && rebind2.chips[0].ok === "1" && rebind2.chips[0].text === "图 1" && rebind2.bind[0].labelId === newObsId, JSON.stringify({ src: rebind2.src.slice(0, 70), chips: rebind2.chips.slice(0, 2), bind: rebind2.bind.slice(0, 2) }));

  // 其余两个图注(c_model/c_poles)里的旧 观测表 引用也重绑到新标签,确保整篇导出/重开全部可解析
  for (const capCell of ["c_model", "c_poles"]) {
    await page.locator(`section.cell[data-cell-id="${capCell}"] .r2-caption-preview .r2-ref-chip.invalid`).first().click();
    await page.waitForTimeout(250);
    await page.locator(".r2-rebind-select").selectOption(newObsId);
    await page.locator(".r2-rebind-ok").click();
    await page.waitForTimeout(600);
    await waitIdle();
  }
  const allChipsAfterRebind = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-caption-preview .r2-ref-chip, .r2-comment-refs .r2-ref-chip")).map((c) => ({ ok: c.getAttribute("data-ref-ok"), text: c.textContent, name: c.getAttribute("data-ref-name") })));
  ok("重绑 c_model/c_poles 图注旧引用后:所有图注/正文/注释 chip 均有效(观测表→图 1)", allChipsAfterRebind.length >= 20 && allChipsAfterRebind.every((c) => c.ok === "1"), JSON.stringify(allChipsAfterRebind.filter((c) => c.ok !== "1")));

  // 孤儿(失效)标签:给图表新增一个临时 UI 图层并加图层标签,再移除该图层 → 标签目标失效(孤立)
  await openDetails("c_fit");
  await fitCell.locator(".r2-curve-add-expr").fill("0.25*t");
  await fitCell.locator(".r2-curve-add-btn").click();
  const u4Ok = await settle(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const ui = t.state.projectSettings.scatterUI.c_fit;
      return t.state.running === null && ui.layers.length === 2 && ui.layers[1].expr === "0.25*t" && t.state.cells.find((x) => x.id === "c_fit").result.curves.length === 2;
    } catch (e) { return false; }
  }, 30000);
  await page.waitForTimeout(400);
  const tempLayerId = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const ui = t.state.projectSettings.scatterUI.c_fit; return ui.layers[1].id; });
  ok("新增临时 UI 图层 " + tempLayerId + "(0.25*t) → c_fit 2 条曲线(ui.layers 2)", u4Ok && /^u_\d+$/.test(tempLayerId) && tempLayerId !== "u_1");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-name').fill("临时层");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-kind').selectOption("layer");
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-layer').selectOption(tempLayerId);
  await page.locator('section.cell[data-cell-id="c_fit"] .r2-refs-section .r2-label-add-btn').click();
  await page.waitForTimeout(550);
  const layerLab = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const l = t.state.projectLabels.find((x) => x.name === "临时层");
    const row = l ? document.querySelector(`section.cell[data-cell-id="c_fit"] .r2-label-row[data-label-id="${l.id}"]`) : null;
    const num = t.computeRefNumbering();
    const g = (id) => (num && typeof num.get === "function" ? num.get(id) : num[id]);
    return { l, orphan: document.querySelector("#btnLabels").getAttribute("data-orphan-count"), chip: row?.querySelector(".r2-label-chip")?.textContent || "", text: l ? (g(l.id) || {}).text : "" };
  });
  ok("给 UI 图层添加图层标签 临时层 → 有效,显示「图 1 · 0.25*t」", layerLab.l && layerLab.l.target.kind === "layer" && layerLab.l.target.layerId === tempLayerId && layerLab.orphan === "0" && layerLab.text === "图 1 · 0.25*t" && layerLab.chip === "图 1 · 0.25*t", JSON.stringify(layerLab));
  await fitCell.locator(`.r2-curve-row[data-layer-id="${tempLayerId}"] .r2-curve-remove`).click();
  const orphOk = await settle(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return t.state.running === null && t.state.projectSettings.scatterUI.c_fit.layers.length === 1 && document.querySelector("#btnLabels").getAttribute("data-orphan-count") === "1";
    } catch (e) { return false; }
  }, 30000);
  const orph = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const l = t.state.projectLabels.find((x) => x.name === "临时层");
    const row = l ? document.querySelector(`section.cell[data-cell-id="c_fit"] .r2-label-row[data-label-id="${l.id}"]`) : null;
    return { l, btn: document.querySelector("#btnLabels").textContent, orphanAttr: document.querySelector("#btnLabels").getAttribute("data-orphan-count"), invalid: row?.getAttribute("data-label-valid"), reason: row?.querySelector(".r2-label-invalid-reason")?.textContent || "", hasRebind: !!row?.querySelector(".r2-label-rebind") };
  });
  ok("移除临时图层 → 图层标签变 orphan(顶栏 标签(1 失效),行显示原因与重绑控件)", orphOk && orph.l && orph.invalid === "0" && orph.orphanAttr === "1" && /1 失效/.test(orph.btn) && /图层|删除/.test(orph.reason) && orph.hasRebind, JSON.stringify(orph));
  await page.locator("#btnLabels").click();
  await page.waitForTimeout(250);
  const mgr = await page.evaluate(() => ({ open: !document.querySelector("#labelsDialog").classList.contains("hidden"), rows: document.querySelectorAll("#labelsDialog .r2-label-row").length, orphans: document.querySelectorAll("#labelsDialog .r2-label-manager-list.orphan .r2-label-row").length, orphanId: document.querySelector("#labelsDialog .r2-label-manager-list.orphan .r2-label-row")?.getAttribute("data-label-id") }));
  ok("标签管理弹层列出全部标签,失效分组含 临时层", mgr.open && mgr.rows >= 9 && mgr.orphans === 1 && mgr.orphanId === orph.l.id, JSON.stringify(mgr));
  // 管理弹层中重绑目标:c_fit chart
  const orphanRow = page.locator(`#labelsDialog .r2-label-row[data-label-id="${orph.l.id}"]`);
  await orphanRow.locator(".r2-orphan-target").selectOption(`c_fit\u0001chart`);
  await orphanRow.locator(".r2-label-rebind-btn").click();
  await page.waitForTimeout(500);
  const orph2 = await page.evaluate(async () => {
    const t = (await import("/js/app.mjs")).__test;
    const l = t.state.projectLabels.find((x) => x.name === "临时层");
    return { kind: l && l.target.kind, cell: l && l.target.cellId, orphan: document.querySelector("#btnLabels").getAttribute("data-orphan-count"), btn: document.querySelector("#btnLabels").textContent };
  });
  ok("孤儿标签管理弹层重绑目标为 c_fit/chart → 变有效,失效计数归 0", orph2.kind === "chart" && orph2.cell === "c_fit" && orph2.orphan === "0" && orph2.btn === "标签", JSON.stringify(orph2));
  await page.locator("#btnLabelsClose").click();
  await page.waitForTimeout(150);

  // 通过管理弹层删除 临时层(清理)
  await page.locator("#btnLabels").click();
  await page.waitForTimeout(200);
  await page.locator(`#labelsDialog .r2-label-row[data-label-id="${orph.l.id}"] .r2-label-delete`).click();
  await page.waitForTimeout(500);
  await page.locator("#btnLabelsClose").click();
  await page.waitForTimeout(200);
  ok("管理弹层删除编辑器标签 临时层 → 标签移除,c_fit 图层回到 u_1", !(await stateSummary()).labels.some((l) => l.name === "临时层") && await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return JSON.stringify(t.state.projectSettings.scatterUI.c_fit.layers.map((l) => l.id)) === JSON.stringify(["u_1"]); }));

  /* =====================================================================
   * 7. 重排单元格 → 编号随文档顺序变化(图 1/图 2 互换),标签 ID 不变
   * ===================================================================== */
  console.log("\n[7] 重排编号");
  // 把独立的 c_plot(图 1 · wave)上移三行到最前 → 图表顺序 c_plot(图 1)、c_fit(图 2)、c_model(图 3)、c_poles(图 4)。
  // (不能把 c_model 移到 c_fit 前:c_model 的 curve[ref["fit"]] 是前向计算引用,会报错——这是内核正确行为。)
  const plotCellR = page.locator('section.cell[data-cell-id="c_plot"]');
  await plotCellR.scrollIntoViewIfNeeded();
  for (let k = 0; k < 3; k++) {
    await plotCellR.hover();
    await plotCellR.locator(".cell-actions button", { hasText: "↑" }).click();
    await page.waitForTimeout(420);
  }
  const reordOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const ids = t.state.cells.map((c) => c.id);
      const n = t.state.projectLabels;
      const num = t.computeRefNumbering();
      const g = (id) => (num && typeof num.get === "function" ? num.get(id) : num[id]);
      return t.state.running === null && t.state.lastRunOk === true && ids.indexOf("c_plot") < ids.indexOf("c_fit") && g("lbl_wave") && g("lbl_wave").text === "图 1" && g("lbl_fit") && g("lbl_fit").text === "图 2" && g("lbl_model") && g("lbl_model").text === "图 3" && g("lbl_layer_fit") && g("lbl_layer_fit").text === "图 2 · 拟合主曲线";
    } catch (e) { return false; }
  }, 40000, "reorder up");
  await page.waitForTimeout(700);
  const reord = await page.evaluate(() => ({
    order: Array.from(document.querySelectorAll("section.cell")).map((s) => s.getAttribute("data-cell-id")),
    obsChips: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_obs"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent),
    modelCap: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_model"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent),
    fitCap: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent),
    note: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_note_data"] .r2-ref-chip')).map((c) => c.textContent),
  }));
  // c_plot 变图 1、c_fit 变图 2、c_model 变图 3、c_poles 图 4;同一图上多个标签(观测表/fit/拟合结果)都显示新图号;表号不变(表 1)。
  ok("把 c_plot 上移三行:图号 wave→图 1、fit→图 2、model→图 3,图层标签→图 2 · 拟合主曲线,标签 id 不变", reordOk && reord.order.indexOf("c_plot") < reord.order.indexOf("c_fit"), JSON.stringify({ order: reord.order.slice(3, 10) }));
  ok("重排后表注 chip 同步:[图 2, 图 3](fit 变图 2,model 变图 3)", eq(reord.obsChips, ["图 2", "图 3"]), JSON.stringify(reord.obsChips));
  ok("c_model 图注 chips 变 [图 2, 图 2, 图 1];c_fit 图注变 [图 2, 公式 1, 图 2 · 拟合主曲线, 图 2];正文 chips 变 [图 2, 图 2, 图 3, 图 2 · 拟合主曲线]", eq(reord.modelCap, ["图 2", "图 2", "图 1"]) && eq(reord.fitCap, ["图 2", "公式 1", "图 2 · 拟合主曲线", "图 2"]) && reord.note[0] === "图 2" && reord.note[1] === "图 2" && reord.note[2] === "图 3" && reord.note[3] === "图 2 · 拟合主曲线", JSON.stringify({ m: reord.modelCap, f: reord.fitCap, n: reord.note }));
  // 移回
  for (let k = 0; k < 3; k++) {
    await plotCellR.hover();
    await plotCellR.locator(".cell-actions button", { hasText: "↓" }).click();
    await page.waitForTimeout(420);
  }
  const backOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const ids = t.state.cells.map((c) => c.id);
      const num = t.computeRefNumbering();
      const g = (id) => (num && typeof num.get === "function" ? num.get(id) : num[id]);
      return t.state.running === null && t.state.lastRunOk === true && ids.indexOf("c_plot") > ids.indexOf("c_model") && g("lbl_fit").text === "图 1" && g("lbl_model").text === "图 2" && g("lbl_wave").text === "图 3";
    } catch (e) { return false; }
  }, 40000, "reorder back");
  await page.waitForTimeout(600);
  const backChips = await page.evaluate(() => ({ obs: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_obs"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent), fit: Array.from(document.querySelectorAll('section.cell[data-cell-id="c_fit"] .r2-caption-preview .r2-ref-chip')).map((c) => c.textContent) }));
  ok("移回原序:编号恢复(表注 [图 1, 图 2],c_fit 图注 [图 1, 公式 1, 图 1 · 拟合主曲线, 图 1])", backOk && eq(backChips.obs, ["图 1", "图 2"]) && eq(backChips.fit, ["图 1", "公式 1", "图 1 · 拟合主曲线", "图 1"]), JSON.stringify(backChips));

  /* =====================================================================
   * 8. 导出:TikZ 复制 / .tex 下载 / 整篇 LaTeX 复制 + 下载
   * ===================================================================== */
  console.log("\n[8] 导出(TikZ / .tex / 整篇 LaTeX)");
  // 先加一个保留的 UI 图层(重开后图层数校验);id 由 C 的 nextUiLayerId 决定,运行时读取。
  const fitCell3 = page.locator('section.cell[data-cell-id="c_fit"]');
  await fitCell3.locator(".r2-curve-add-expr").fill("t+1");
  await fitCell3.locator(".r2-curve-add-btn").click();
  const keptOk = await settle(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.id === "c_fit");
      const ui = t.state.projectSettings.scatterUI.c_fit;
      return t.state.running === null && ui.layers.length === 2 && ui.layers[1].expr === "t+1" && c.result.curves.length === 2 && c.result.curves.every((cv) => cv.state === "ok");
    } catch (e) { return false; }
  }, 30000);
  await page.waitForTimeout(500);
  const keptLayerId = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return t.state.projectSettings.scatterUI.c_fit.layers[1].id; });
  ok("保留 UI 图层 " + keptLayerId + "(t+1) 已被内核采样(2 条曲线均 ok)", keptOk && /^u_\d+$/.test(keptLayerId) && keptLayerId !== "u_1");

  // 整篇 LaTeX 下载(任务菜单)
  await page.locator("#btnTasks").click();
  await page.waitForTimeout(180);
  ok("任务菜单含 整篇 LaTeX 复制/下载 入口(#r21-export-report-copy/#r21-export-report-download)", await page.locator("#r21-export-report-copy").count() === 1 && await page.locator("#r21-export-report-download").count() === 1);
  const dlWholeP = page.waitForEvent("download", { timeout: 45000 });
  await page.locator("#r21-export-report-download").click();
  const dlWhole = await dlWholeP;
  const wholePath = await dlWhole.path();
  const wholeTex = fs.readFileSync(wholePath, "utf8");
  ok("整篇 LaTeX 下载:文件名 .tex", /\.tex$/.test(dlWhole.suggestedFilename()), dlWhole.suggestedFilename());
  ok("整篇 LaTeX 内容:ctexart/pgfplots/tableofcontents/\\begin{document}", wholeTex.includes("\\documentclass") && wholeTex.includes("ctexart") && wholeTex.includes("pgfplots") && wholeTex.includes("\\tableofcontents") && wholeTex.includes("\\begin{document}") && wholeTex.includes("\\end{document}"));
  const figCount = (wholeTex.match(/\\begin\{figure\}/g) || []).length;
  const tabCount = (wholeTex.match(/\\begin\{table\}/g) || []).length;
  const capCount = (wholeTex.match(/\\caption\{/g) || []).length;
  ok("整篇含全部 4 图 + 1 表,5 个 caption(c_obs/c_fit/c_model/c_plot/c_poles 各一)", figCount === 4 && tabCount === 1 && capCount === 5, JSON.stringify({ figCount, tabCount, capCount }));
  const capFirst = wholeTex.indexOf("\\caption") >= 0 && wholeTex.indexOf("\\caption") < wholeTex.indexOf("\\label", wholeTex.indexOf("\\begin{figure}"));
  ok("caption 在 label 之前;正文/图注 ref 被替换为 \\ref/\\hyperref", capFirst && !/ref\[\\"/.test(wholeTex) && /\\ref\{/.test(wholeTex), JSON.stringify({ capFirst, hasRef: /\\ref\{/.test(wholeTex) }));
  ok("整篇正文含两个注释/正文块(数据见/公式定义见)与中文标题", wholeTex.includes("数据见") && wholeTex.includes("拟合主曲线") && wholeTex.includes("Cairn Measure R2.1"), "body");
  ok("整篇无未解析占位 ?? 残留、无原始 ref[\"…\"] 文本(合法 \\hyperref[ 不算)", !/\?\?/.test(wholeTex) && !/ref\[\\?"/.test(wholeTex) && !/ref\['/.test(wholeTex));

  // c_model TikZ 复制 + .tex 下载 + C 面板 整篇 LaTeX
  const modelCell2 = page.locator('section.cell[data-cell-id="c_model"]');
  await modelCell2.scrollIntoViewIfNeeded();
  await modelCell2.hover();
  await modelCell2.locator(".r2-export-tikz").click();
  await page.waitForTimeout(1800);
  const clipTikz = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return "ERR:" + e.message; } });
  ok("复制 TikZ:剪贴板含 tikzpicture/axis/pgfplots 导言;snippet 有 only marks + 3 addplot + 3 legend", clipTikz.includes("\\begin{tikzpicture}") && clipTikz.includes("\\begin{axis}") && clipTikz.includes("pgfplots") && clipTikz.includes("only marks") && (clipTikz.match(/\\addplot/g) || []).length === 3 && (clipTikz.match(/\\addlegendentry/g) || []).length === 3 && !/NaN|Infinity|Inf\b/.test(clipTikz), JSON.stringify({ len: clipTikz.length, plots: (clipTikz.match(/\\addplot/g) || []).length, legends: (clipTikz.match(/\\addlegendentry/g) || []).length }));
  ok("TikZ 含两条完整域曲线坐标(t=3 附近有采样;坐标数可观)", /coordinates\s*\{/.test(clipTikz) && clipTikz.length > 5000, clipTikz.length);
  const dlFigP = page.waitForEvent("download", { timeout: 45000 });
  await modelCell2.locator(".r2-export-tex").click();
  const dlFig = await dlFigP;
  const figTex = fs.readFileSync(await dlFig.path(), "utf8");
  ok("下载 .tex:可编译 standalone(ctexart + \\begin{document} + figure 环境),caption 先于 label", /\.tex$/.test(dlFig.suggestedFilename()) && figTex.includes("ctexart") && figTex.includes("\\begin{document}") && figTex.includes("\\begin{figure}") && figTex.indexOf("\\caption") >= 0 && figTex.indexOf("\\caption") < figTex.indexOf("\\label") && figTex.includes("\\end{document}"), dlFig.suggestedFilename());
  ok("独立 .tex 含 TikZ 绘图主体(pgfplots/addplot/coordinates)", figTex.includes("\\begin{tikzpicture}") && figTex.includes("\\begin{axis}") && figTex.includes("\\addplot") && figTex.includes("coordinates"), figTex.length);
  // C 面板「整篇 LaTeX」按钮 → 复制整篇
  ok("图形正文不再出现「整篇 LaTeX」按钮(已移至任务菜单)", await modelCell2.locator(".r2-export-latex").count() === 0);
  await page.waitForTimeout(2600);
  const clipWhole = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return "ERR:" + e.message; } });
  // R2.2:整篇 LaTeX 仅保留任务菜单入口;正文按钮已在上方断言消失。
  // 任务菜单「复制整篇 LaTeX」
  await page.locator("#btnTasks").click();
  await page.waitForTimeout(180);
  await page.locator("#r21-export-report-copy").click();
  await page.waitForTimeout(2600);
  const clipWhole2 = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return "ERR:" + e.message; } });
  ok("任务菜单「复制整篇 LaTeX」→ 剪贴板整篇报告(含 4 图 1 表 5 caption)", clipWhole2.includes("\\tableofcontents") && (clipWhole2.match(/\\begin\{figure\}/g) || []).length === 4 && (clipWhole2.match(/\\begin\{table\}/g) || []).length === 1 && (clipWhole2.match(/\\caption\{/g) || []).length === 5, JSON.stringify({ len: clipWhole2.length }));

  /* =====================================================================
   * 9. 重开保持:图层数/标签/引用/图注/失效状态;复制任务保持关系
   * ===================================================================== */
  console.log("\n[9] 重开持久化与任务复制");
  await page.waitForTimeout(900);
  await waitIdle();
  const preReload = await stateSummary();
  const preChips = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-caption-preview .r2-ref-chip")).map((c) => ({ cell: c.closest(".r2-caption")?.getAttribute("data-cell-id"), text: c.textContent, ok: c.getAttribute("data-ref-ok") })));
  const preRows = await page.evaluate(() => Array.from(document.querySelectorAll('.cell[data-cell-id="c_fit"] .r2-curve-row')).map((r) => r.getAttribute("data-layer-id")));
  ok("重开前:c_fit UI 图层 2 条(u_1," + keptLayerId + " 保留)", preRows.length === 2 && preRows.includes("u_1") && preRows.includes(keptLayerId), JSON.stringify(preRows));

  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  ok("刷新后自动恢复上次任务并跑完", await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return t.state.kernel.mode === "worker" && !!t.state.taskId && t.state.cells.length === 10 && t.state.running === null && t.state.lastRunOk === true &&
        !!t.state.cells.find((c) => c.id === "c_fit").result && !!t.state.cells.find((c) => c.id === "c_model").result && !!t.state.cells.find((c) => c.id === "c_plot").result;
    } catch (e) { return false; }
  }, 45000, "reload"));
  await page.waitForTimeout(1400);
  await waitIdle();
  await page.waitForTimeout(800);
  const postReload = await stateSummary();
  const postChips = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-caption-preview .r2-ref-chip")).map((c) => ({ cell: c.closest(".r2-caption")?.getAttribute("data-cell-id"), text: c.textContent, ok: c.getAttribute("data-ref-ok") })));
  const postRows = await page.evaluate(() => Array.from(document.querySelectorAll('.cell[data-cell-id="c_fit"] .r2-curve-row')).map((r) => r.getAttribute("data-layer-id")));
  ok("重开保持:c_fit 图层仍 2 条 u_1," + keptLayerId + "(不增不重复),内核结果 curves=2 均 ok", eq(postRows, ["u_1", keptLayerId]) && await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_fit"); const ui = t.state.projectSettings.scatterUI.c_fit; return ui.layers.length === 2 && c.result.curves.length === 2 && c.result.curves.every((cv) => cv.state === "ok"); }), JSON.stringify({ rows: postRows }));
  ok("重开保持:标签集合/名称/来源/目标一致", eq(postReload.labels.map((l) => [l.id, l.name, l.target.kind, l.target.cellId, l.origin]), preReload.labels.map((l) => [l.id, l.name, l.target.kind, l.target.cellId, l.origin])), JSON.stringify({ pre: preReload.labels.length, post: postReload.labels.length }));
  ok("重开保持:图注一致(含新补全的 ref、重绑后的图注)", eq(postReload.captions, preReload.captions), JSON.stringify(Object.keys(postReload.captions)));
  ok("重开保持:所有图注/表注 chip 文本与有效/失效状态一致", eq(postChips, preChips), JSON.stringify({ pre: preChips.slice(0, 4), post: postChips.slice(0, 4) }));
  ok("重开保持:refBindings 绑定一致(含失效旧 id 未被同名标签接管)", eq(postReload.bindings, preReload.bindings), "bindings");
  await page.waitForTimeout(400);

  // 复制为新实验:保留 id → 关系跟随副本
  await page.locator("#btnTasks").click();
  await page.waitForTimeout(200);
  const oldTaskId = preReload.taskId;
  await page.evaluate((v) => { window.__preTaskId = v; }, oldTaskId);
  await page.locator('.menu-item', { hasText: "复制为新实验" }).click();
  const dupTaskOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return !!t.state.taskId && t.state.taskId !== window.__preTaskId && t.state.cells.length === 10;
    } catch (e) { return false; }
  }, 45000, "duplicateTask");
  await page.waitForTimeout(1000);
  const dupRunOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = (id) => t.state.cells.find((x) => x.id === id);
      return t.state.running === null && t.state.lastRunOk === true && c("c_fit").result && c("c_model").result && c("c_plot").result && c("c_fit").result.curves && c("c_fit").result.curves.length === 2;
    } catch (e) { return false; }
  }, 45000, "duplicate run");
  await page.waitForTimeout(700);
  const dupState = await stateSummary();
  ok("复制任务:新 taskId、标题含「副本」,新任务跑完且 c_fit 2 曲线", dupTaskOk && dupRunOk && /副本/.test(dupState.title) && dupState.taskId !== oldTaskId, JSON.stringify({ t: dupState.title, id: dupState.taskId }));
  ok("复制任务保留:D 标签(含 id/目标/来源)/图注/refBindings 全部一致", eq(dupState.labels, preReload.labels) && eq(dupState.captions, preReload.captions) && eq(dupState.bindings, preReload.bindings), JSON.stringify({ l: dupState.labels.length, c: Object.keys(dupState.captions).length }));
  ok("复制任务保留:图层 u_1," + keptLayerId + " 且 c_fit 曲线 2 条均 ok", await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_fit"); return t.state.projectSettings.scatterUI.c_fit.layers.length === 2 && c.result.curves.length === 2 && c.result.curves.every((cv) => cv.state === "ok"); }));
  const dupChips = await page.evaluate(() => Array.from(document.querySelectorAll(".r2-caption-preview .r2-ref-chip")).map((c) => ({ cell: c.closest(".r2-caption")?.getAttribute("data-cell-id"), text: c.textContent, ok: c.getAttribute("data-ref-ok") })));
  ok("复制任务中图注 chip 文本/有效性与原任务一致(引用关系保留)", eq(dupChips, preChips), JSON.stringify(dupChips.slice(0, 4)));

  /* =====================================================================
   * 10. 附加:新任务清空引用状态 + 插入 plot 模板
   * ===================================================================== */
  console.log("\n[10] 新任务/插入 plot");
  await page.locator("#btnTasks").click();
  await page.waitForTimeout(200);
  await page.locator('.menu-item', { hasText: "新建空白任务" }).click();
  await page.waitForTimeout(500);
  const fresh = await stateSummary();
  ok("新任务清空 labels/captions/refBindings/curveZoom", fresh.labels.length === 0 && Object.keys(fresh.captions).length === 0 && Object.keys(fresh.bindings).length === 0 && Object.keys(fresh.curveZoom).length === 0 && fresh.cells.length === 1, JSON.stringify({ l: fresh.labels.length, c: Object.keys(fresh.captions).length, b: Object.keys(fresh.bindings).length }));
  await page.locator("#btnInsert").click();
  await page.waitForTimeout(200);
  const ins = await page.evaluate(() => Array.from(document.querySelectorAll("#menuLayer .menu-item")).map((b) => b.textContent));
  ok("插入菜单含「插入 plot 连续曲线」(保留旧表格/散点入口,共 5 项)", ins.some((x) => /plot/.test(x)) && ins.some((x) => /表格/.test(x)) && ins.some((x) => /手动逐点/.test(x)) && ins.some((x) => /公式模式/.test(x)) && ins.some((x) => /表格数据源/.test(x)) && ins.length === 5, JSON.stringify(ins));
  await page.locator("#menuLayer .menu-item", { hasText: "plot" }).click();
  const plotInsOk = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      const c = t.state.cells.find((x) => x.source.includes("plot["));
      return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.chartKind === "plot" && c.result.curves.length === 2 && t.state.cells.some((x) => x.source === "plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]");
    } catch (e) { return false; }
  }, 40000, "insert plot");
  await page.waitForTimeout(500);
  ok("插入 plot 模板 → 生成 plot 图(2 条曲线,chartKind plot,可绘制)", plotInsOk && await page.locator("svg.r2-scatter-svg path.r2-curve").count() === 2, "insert plot");

 /* =====================================================================
  * 11. R2.2:列表布局/格式化、统一执行、详情锚点、拟合/表格直接编辑、顶栏去重
  * ===================================================================== */
 console.log("\n[11] R2.2 列表/执行/详情/拟合/表格/顶栏");
 await page.setViewportSize({ width: 1280, height: 900 });
 await page.evaluate(async () => {
   const t = (await import("/js/app.mjs")).__test;
   const long = "d={2.41 ± 0.03 g/cm^3,2.52 ± 0.04 g/cm^3,2.63 ± 0.05 g/cm^3,2.17 ± 0.02 g/cm^3,2.71 ± 0.06 g/cm^3}";
   t.applyDocData({ cells: [
     { id: "c_list", source: long },
     { id: "c_scalar", source: "s = 1 + 2" },
     { id: "c_blur", source: "b = 0" },
   ] }, { run: true, explicit: false });
 });
 const r22Init = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const l = t.state.cells.find((x) => x.id === "c_list");
     const s = t.state.cells.find((x) => x.id === "c_scalar");
     return t.state.running === null && t.state.lastRunOk === true && l && l.result && l.result.kind === "sequence" &&
       s && s.result && Number(s.result.value) === 3;
   } catch (e) { return false; }
 }, 40000, "r22 init");
 await page.waitForTimeout(600);
 const listDom = await page.evaluate(async () => {
   const sec = document.querySelector('section.cell[data-cell-id="c_list"]');
   const res = sec.querySelector(".cell-result");
   const ta = sec.querySelector("textarea.cell-source");
   const scalar = document.querySelector('section.cell[data-cell-id="c_scalar"]');
   return {
     hasClass: sec.classList.contains("is-list-assignment"),
     resDisplay: getComputedStyle(res).display,
     gridCols: getComputedStyle(sec).gridTemplateColumns,
     taWidth: ta.getBoundingClientRect().width,
     secWidth: sec.getBoundingClientRect().width,
     scalarText: (scalar.querySelector(".result-text")?.textContent || "").trim(),
     scalarDisplay: getComputedStyle(scalar.querySelector(".cell-result")).display,
     modelVersion: (await import("/js/app.mjs")).__test.state.projectSettings.docModelVersion,
   };
 });
 ok("R2.2 列表赋值行隐藏重复行内结果并回收整列;普通标量仍显示",
   r22Init && listDom.hasClass && listDom.resDisplay === "none" && listDom.taWidth > listDom.secWidth * 0.8 &&
   !/\s/.test(listDom.gridCols.trim()) && listDom.scalarText === "3" && listDom.scalarDisplay !== "none" && listDom.modelVersion === 2,
   JSON.stringify(listDom));
 const oldListSource = await page.evaluate(async () => {
   const t = (await import("/js/app.mjs")).__test;
   const c = t.state.cells.find((x) => x.id === "c_list");
   window.__r22OldList = c.source;
   return c.source;
 });
 await page.locator('section.cell[data-cell-id="c_list"] textarea.cell-source').focus();
 await page.evaluate(() => { try { document.activeElement.blur(); } catch (e) {} });
 const fmtOk = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.id === "c_list");
     return c.source.startsWith("d = {\n") && c.source.includes("\n  2.41 ± 0.03 g/cm^3,") &&
       c.source.trim().endsWith("}") && c.source.split("\n").length === 7;
   } catch (e) { return false; }
 }, 40000, "r22 format");
 const fmtSource = await page.evaluate(async () => {
   const t = (await import("/js/app.mjs")).__test;
   const c = t.state.cells.find((x) => x.id === "c_list");
   window.__r22Fmt = c.source;
   return c.source;
 });
 ok("R2.2 失焦格式化 >88 列:完整元素换行/两空格缩进/保留数字与单位", fmtOk && fmtSource !== oldListSource, fmtSource.slice(0, 120));
 await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; t.undo(); });
 const undoFmtOk = await until(async () => {
   try { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_list"); return c.source === window.__r22OldList; }
   catch (e) { return false; }
 }, 30000, "r22 undo format");
 ok("R2.2 一次撤销还原格式化前原文", undoFmtOk);
 await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; t.redo(); });
 const redoFmtOk = await until(async () => {
   try { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_list"); return c.source === window.__r22Fmt; }
   catch (e) { return false; }
 }, 30000, "r22 redo format");
 ok("R2.2 重做恢复格式化结果", redoFmtOk);
 let noOverflow = true;
 const widthDetails = [];
 for (const w of [375, 1280, 1850]) {
   await page.setViewportSize({ width: w, height: 900 });
   await page.waitForTimeout(180);
   const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
   widthDetails.push([w, m.sw, m.iw]);
   if (m.sw > m.iw + 1) noOverflow = false;
 }
 ok("R2.2 375/1280/1850px 无整页横向溢出", noOverflow, JSON.stringify(widthDetails));
 await page.setViewportSize({ width: 1280, height: 900 });
 await page.waitForTimeout(150);
 const preRunCells = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; window.__r22Cells = t.state.cells.length; return t.state.cells.length; });
 await page.locator('section.cell[data-cell-id="c_blur"] textarea.cell-source').click();
 await page.keyboard.press("Control+a");
 await page.keyboard.insertText("6 * 7");
 await page.keyboard.press("Control+Enter");
 const execOk = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.id === "c_blur");
     return t.state.running === null && t.state.lastExecutedCellId === "c_blur" &&
       c && c.result && Number(c.result.value) === 42 && t.state.cells.length === window.__r22Cells;
   } catch (e) { return false; }
 }, 30000, "r22 ctrl-enter");
 ok("R2.2 顶栏运行按钮存在;Ctrl+Enter 同一入口且不新增行", execOk && preRunCells === await page.evaluate(async () => (await import("/js/app.mjs")).__test.state.cells.length) && await page.locator("#btnRun").count() === 1);

 // 详情锚点:超过两屏的 scatter 详情,页中/页尾连续开关 + 切换两行
 const longDoc = await page.evaluate(() => {
   const n = 300, xs = [], ys = [];
   for (let i = 1; i <= n; i++) { xs.push(String(i)); ys.push(i % 2 === 0 ? "_" : String(i)); }
   return { cells: [
     { id: "c_x", source: "xs = {" + xs.join(", ") + "}" },
     { id: "c_y", source: "ys = {" + ys.join(", ") + "}" },
     { id: "c_sc", source: '# 第一行注释\nlabel["long", scatter[xs[i], ys[i], i in 1..300]]' },
     { id: "c_tail", source: "tail = 7" },
   ] };
 });
 await page.evaluate((doc) => { return import("/js/app.mjs").then((m) => m.__test.applyDocData(doc, { run: true, explicit: false })); }, longDoc);
 const longReady = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.id === "c_sc");
     return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.kind === "scatter" &&
       c.result.points.length === 150 && c.result.skipped.length === 150;
   } catch (e) { return false; }
 }, 45000, "r22 long scatter");
 await page.waitForTimeout(500);
 const measureDetail = () => page.evaluate(() => {
   const sec = document.querySelector('section.cell[data-cell-id="c_sc"]');
   const ta = sec.querySelector("textarea.cell-source");
   const prev = document.querySelector('section.cell[data-cell-id="c_y"]');
   const det = sec.querySelector(".cell-details");
   return {
     ta: ta.getBoundingClientRect().top,
     prev: prev.getBoundingClientRect().top,
     detOpen: !det.classList.contains("hidden"),
     detLine: det.getAttribute("data-details-line"),
     detH: det.getBoundingClientRect().height,
     scrollY: window.scrollY,
     innerHeight: window.innerHeight,
   };
 });
 await page.locator('section.cell[data-cell-id="c_sc"] textarea.cell-source').focus();
 await page.evaluate(() => { const s = document.querySelector('section.cell[data-cell-id="c_sc"]'); window.scrollTo(0, Math.max(0, s.offsetTop - 260)); });
 await page.waitForTimeout(250);
 const midBefore = await measureDetail();
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(650);
 const midOpen = await measureDetail();
 ok("R2.2 详情页中展开(>2 屏):锚点及上一行偏移 ≤2px",
   longReady && midOpen.detOpen && midOpen.detH > midOpen.innerHeight * 2 && Math.abs(midOpen.ta - midBefore.ta) <= 2 && Math.abs(midOpen.prev - midBefore.prev) <= 2,
   JSON.stringify({ b: midBefore, o: midOpen }));
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(450);
 const midClose = await measureDetail();
 ok("R2.2 详情页中同目标 Ctrl+D 收起:锚点及上一行偏移 ≤2px",
   !midClose.detOpen && Math.abs(midClose.ta - midBefore.ta) <= 2 && Math.abs(midClose.prev - midBefore.prev) <= 2,
   JSON.stringify({ b: midBefore, c: midClose }));
 await page.locator('section.cell[data-cell-id="c_sc"] textarea.cell-source').focus();
 await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
 await page.waitForTimeout(250);
 const tailBefore = await measureDetail();
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(650);
 const tailOpen = await measureDetail();
 ok("R2.2 详情页尾展开:锚点及上一行偏移 ≤2px",
   tailOpen.detOpen && Math.abs(tailOpen.ta - tailBefore.ta) <= 2 && Math.abs(tailOpen.prev - tailBefore.prev) <= 2,
   JSON.stringify({ b: tailBefore, o: tailOpen }));
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(450);
 const tailClose = await measureDetail();
 const atBoundary = await page.evaluate(() => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2);
 ok("R2.2 详情页尾收起:仅容许滚动边界夹限",
   !tailClose.detOpen && (atBoundary || (Math.abs(tailClose.ta - tailBefore.ta) <= 2 && Math.abs(tailClose.prev - tailBefore.prev) <= 2)),
   JSON.stringify({ b: tailBefore, c: tailClose, atBoundary }));
 const setLine = (ln) => page.evaluate((line) => {
   const ta = document.querySelector('section.cell[data-cell-id="c_sc"] textarea.cell-source');
   const idx = line === 1 ? 0 : ta.value.indexOf("\n") + 1;
   ta.focus();
   ta.setSelectionRange(idx, idx);
 }, ln);
 await setLine(2);
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(500);
 const line2 = await measureDetail();
 await setLine(1);
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(500);
 const line1 = await measureDetail();
 ok("R2.2 Ctrl/Cmd+D 换行作用于新目标(2→1 行)",
   line2.detOpen && line2.detLine === "2" && line1.detOpen && line1.detLine === "1",
   JSON.stringify({ line2, line1 }));
 await page.keyboard.press("Control+d");
 await page.waitForTimeout(250);

 // 拟合操作/代码表示/非法草稿清除旧曲线 + 顶栏告警去重 + 表格直接编辑
 await page.evaluate(async () => {
   const t = (await import("/js/app.mjs")).__test;
   t.applyDocData({ cells: [
     { id: "c_x2", source: "x = {1, 2, 3, 4}" },
     { id: "c_y2", source: "y = {3, _, 7, 9}" },
     { id: "c_f2", source: 'label["f2", scatter[x[i], y[i], i in 1..4]]' },
     { id: "c_tab", source: "table[\n  n in 1..3\n  n\n  n^2\n]" },
   ] }, { run: true, explicit: false });
 });
 const fitReady = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     return t.state.running === null && t.state.lastRunOk === true &&
       !!t.state.cells.find((c) => c.id === "c_f2").result && !!t.state.cells.find((c) => c.id === "c_tab").result;
   } catch (e) { return false; }
 }, 45000, "r22 fit/table ready");
 await page.waitForTimeout(600);
 await page.locator('section.cell[data-cell-id="c_f2"] textarea.cell-source').focus();
 await page.waitForTimeout(350);
 const warnDom = await page.evaluate(() => ({
   noticeCount: document.querySelectorAll("#contextbar .context-notice").length,
   noticeText: (document.querySelector("#contextbar .context-notices")?.textContent || "").trim(),
   bodyWarn: document.querySelectorAll('section.cell[data-cell-id="c_f2"] .r2-curve-warn').length,
   bodyDisabled: document.querySelectorAll('section.cell[data-cell-id="c_f2"] .r2-curve-disabled-reason').length,
 }));
 ok("R2.2 x[n]/x[i] 非直接绑定告警只在顶部出现一次(正文不重复)",
   fitReady && warnDom.noticeCount === 1 && /无法叠加连续函数|直接绑定/.test(warnDom.noticeText) && warnDom.bodyWarn === 0 && warnDom.bodyDisabled === 0,
   JSON.stringify(warnDom));
 await page.locator("#contextbar .r2-context-fit").click();
 const fitAdded = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.source === 'fit[ref["f2"], 1]');
     return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.chartKind === "fit" &&
       c.result.fit && Math.abs(Number(c.result.fit.coefficients[0]) - 1) < 1e-8 && Math.abs(Number(c.result.fit.coefficients[1]) - 2) < 1e-8 &&
       c.result.fit.effectivePoints === 3 && c.result.fit.skippedPoints === 1;
   } catch (e) { return false; }
 }, 45000, "r22 fit added");
 ok("R2.2 顶栏拟合操作生成 fit[ref[\"f2\"],1] 并绘制 OLS 曲线(斜率2/截距1/有效3/跳过1)",
   fitAdded && await page.locator('section.cell[data-cell-id="' + await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return t.state.cells.find((c) => c.source === 'fit[ref["f2"], 1]').id; }) + '"] .r2-fit-summary').count() === 1,
   "fit added");
 const fitCellId = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; return t.state.cells.find((c) => c.source === 'fit[ref["f2"], 1]').id; });
 await setSource(fitCellId, 'fit[ref["f2"], 9]');
 const badFit = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.id === window.__r22FitId || x.source === 'fit[ref["f2"], 9]');
     return t.state.running === null && c && c.errors && c.errors.length === 1 && c.result === null;
   } catch (e) { return false; }
 }, 30000, "r22 bad fit");
 ok("R2.2 拟合非法/不支持次数给单一诊断且不保留旧曲线", badFit);
 await setSource(fitCellId, 'fit[ref["f2"], 1]');
 await until(async () => { try { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_tab"); return t.state.running === null && t.state.lastRunOk === true && c && c.result && c.result.kind === "table"; } catch (e) { return false; } }, 40000, "r22 restore fit before table");
 await page.waitForTimeout(600);
 await page.locator('section.cell[data-cell-id="c_tab"]').scrollIntoViewIfNeeded();
 await page.waitForTimeout(150);

 const tabBefore = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_tab"); window.__r22TabCols = c.result.columns.length; return { rows: c.result.rowKeys.length, cols: c.result.columns.length, source: c.source }; });
 await page.locator('section.cell[data-cell-id="c_tab"] .r2-add-col').click();
 const colAdded = await until(async () => {
   try { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_tab"); return t.state.running === null && t.state.lastRunOk === true && c.result.columns.length === window.__r22TabCols + 1 && c.source.includes("\n  0"); }
   catch (e) { return false; }
 }, 35000, "r22 table add col");
 const colPost = await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const c = t.state.cells.find((x) => x.id === "c_tab"); return { source: c.source, cols: c.result && c.result.columns && c.result.columns.length, errors: c.errors, run: t.state.running, runOk: t.state.lastRunOk, active: document.activeElement && document.activeElement.className }; });
 ok("R2.2 表格直接新增列 → 最小 DSL 变化并重算", colAdded, JSON.stringify({ tabBefore, colPost }));
 await page.locator('section.cell[data-cell-id="c_tab"] td.r2-cell[data-col-index="1"]').first().dblclick();
 await page.locator('section.cell[data-cell-id="c_tab"] .r2-inline-edit').fill("n * 10");
 await page.keyboard.press("Enter");
 const cellEdited = await until(async () => {
   try {
     const t = (await import("/js/app.mjs")).__test;
     const c = t.state.cells.find((x) => x.id === "c_tab");
     return t.state.running === null && t.state.lastRunOk === true && c.source.includes("n * 10") && c.result.columns[1].cells[1].value && Number(c.result.columns[1].cells[1].value.value) === 20;
   } catch (e) { return false; }
 }, 35000, "r22 table edit cell");
 ok("R2.2 表格单元格双击编辑列源表达式(公式派生不静默转静态)", cellEdited);
 await page.locator('section.cell[data-cell-id="c_tab"] th .r2-th-title').first().fill("序号");
 await page.keyboard.press("Enter");
 await page.waitForTimeout(350);
 ok("R2.2 表头可直接编辑(保留为显示样式元数据)", await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; const ui = t.state.projectSettings.tableUI && t.state.projectSettings.tableUI.c_tab; return !!(ui && ui.columns && ui.columns.n && ui.columns.n.title === "序号"); }));

 // 尚未执行在详情中最多显示一次
 const pendingCount = await page.evaluate(async () => {
   const t = (await import("/js/app.mjs")).__test;
   t.applyDocData({ cells: [
     { id: "c_bad0", source: "bad = (" },
     { id: "c_pending", source: "p = 1" },
   ] }, { run: true, explicit: false });
   await new Promise((r) => setTimeout(r, 400));
   t.openDetailsForCtrlD("c_pending", 1);
   await new Promise((r) => setTimeout(r, 120));
   const txt = document.querySelector('section.cell[data-cell-id="c_pending"] .cell-details')?.textContent || "";
   return (txt.match(/尚未执行/g) || []).length;
 });
 ok("R2.2 详情中“尚未执行”最多显示一次", pendingCount <= 1, pendingCount);

  ok("全流程无 pageerror / console error", jsErrors.length === 0, jsErrors.join(" || "));
} catch (e) {
  failed++;
  failures.push("EXCEPTION");
  console.error("EXCEPTION: " + (e && e.stack || e));
  try {
    fs.mkdirSync(path.join(root, "target"), { recursive: true });
    await page.screenshot({ path: path.join(root, "target", "ui-fail.png"), fullPage: true });
  } catch (e2) { /* ignore */ }
} finally {
  try { await closeApp(); } catch (e) { /* ignore */ }
  try { await srv.close(); } catch (e) { /* ignore */ }
  console.log(`\n[ui] passed ${passed}, failed ${failed}`);
  if (failed) { console.error("失败项: " + failures.join(" | ")); process.exit(1); }
  process.exit(0);
}
