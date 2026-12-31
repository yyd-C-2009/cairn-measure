// Cairn Measure · 网页功能目录验收(外部 JSON 配置 + 校验/安全渲染/三入口同步 + 真实内核重放 + 多宽度)
// 运行: node tests/acceptance/web-catalog.mjs
// 先决: moon build --target native; node scripts/build-kernel.mjs (浏览器内核)
import fs from "node:fs";
import path from "node:path";
import { ROOT, WEB_DIR, startStaticServer, launchApp, makeUntil, loadKernel } from "../support/harness.mjs";
import {
  CATALOG_OK, CATALOG_VERSION, CATALOG_ITEMS, CATALOG_CATEGORIES, CATALOG_DIAGNOSTICS,
  validateCatalog, searchCatalog, catalogItemById, catalogItemsByCategory, catalogCategoryLabel,
} from "../../src/web/js/catalog.mjs";
import * as Analysis from "../../src/web/js/analysis.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 900))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rawText = fs.readFileSync(path.join(WEB_DIR, "config", "language-catalog.json"), "utf8");
const rawCatalog = JSON.parse(rawText);
const clone = (v) => JSON.parse(JSON.stringify(v));
const tmpRoot = path.join(ROOT, "target", "web-catalog-tmp-" + process.pid + "-" + Date.now());
fs.mkdirSync(tmpRoot, { recursive: true });

function copyWeb(name) {
  const dir = path.join(tmpRoot, name);
  fs.cpSync(WEB_DIR, dir, { recursive: true });
  return dir;
}
function clearTmp() {
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}

async function waitKernel(page, until) {
  return until(async () => {
    try { return (await import("/js/app.mjs")).__test.state.kernel.mode === "worker"; }
    catch (e) { return false; }
  }, 25000, "kernel");
}
async function waitIdle(page, until) {
  await page.waitForTimeout(450);
  const okp = await until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return t.state.running === null && t.state.kernel.mode === "worker";
    } catch (e) { return false; }
  }, 30000, "idle");
  await page.waitForTimeout(220);
  return okp;
}
async function applyDoc(page, cells) {
  await page.evaluate(async (cells) => {
    const t = (await import("/js/app.mjs")).__test;
    await t.applyDocData({ cells }, { run: true, explicit: false });
  }, cells);
}
async function setCellSource(page, cellId, text) {
  const ta = page.locator(`section.cell[data-cell-id="${cellId}"] textarea.cell-source`);
  await ta.scrollIntoViewIfNeeded();
  await ta.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
  await page.waitForTimeout(140);
}
async function openDetailsFor(page, cellId) {
  await page.evaluate(async (id) => {
    const t = (await import("/js/app.mjs")).__test;
    t.openDetailsForCtrlD(id, 1);
  }, cellId);
  await page.waitForTimeout(160);
}
async function ensureDetailsOpen(page, cellId) {
  const hidden = await page.locator(`section.cell[data-cell-id="${cellId}"] .cell-details`).evaluate((e) => e.classList.contains("hidden")).catch(() => true);
  if (hidden) await openDetailsFor(page, cellId);
}

console.log("\n== 1. 外部 JSON 目录:版本/结构/覆盖/校验诊断 ==");
{
  ok("目录版本为 1 且实际配置通过校验、无诊断", rawCatalog.version === 1 && CATALOG_VERSION === 1 && CATALOG_OK === true && CATALOG_DIAGNOSTICS.length === 0, JSON.stringify({ v: rawCatalog.version, ok: CATALOG_OK, diag: CATALOG_DIAGNOSTICS.slice(0, 3) }));
  const cats = CATALOG_CATEGORIES.map((c) => c.id);
  ok("14 个分类齐全且有项目", cats.length === 14 && CATALOG_CATEGORIES.every((c) => catalogItemsByCategory(c.id).length > 0), JSON.stringify(cats));
  const required = ["fitnl", "fitpred", "dataset", "mask", "col", "sortby", "interp", "diff", "trapz", "baseline", "peaks", "peakfit", "unc", "val", "rel", "unit", "kind", "sources", "cov", "corr", "keys", "values", "callable", "arity", "params"];
  const present = new Set(CATALOG_ITEMS.filter((it) => it.kind === "function" || it.kind === "constant").map((it) => it.name));
  const missing = required.filter((n) => !present.has(n));
  ok("任务重点核对的 " + required.length + " 个公开名全部登记为函数/常量(缺项对照为空)", missing.length === 0, JSON.stringify(missing));
  const math = ["pi", "e", "sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "ln", "exp", "abs", "min", "max"].filter((n) => !present.has(n));
  const units = ["m", "cm", "mm", "kg", "g", "s", "ms", "km", "h"];
  const unitNames = CATALOG_ITEMS.filter((it) => it.kind === "unit").map((it) => it.name);
  ok("数学常量/函数与单位完整(含 km/h 扩展单位)", math.length === 0 && units.every((u) => unitNames.includes(u)), JSON.stringify({ math, units: unitNames }));
  const badItems = CATALOG_ITEMS.filter((it) => !(it.id && it.category && it.kind && it.name && Array.isArray(it.aliases) && Array.isArray(it.signatures) && it.signatures.length && Array.isArray(it.params) && it.returns && it.summary && typeof it.insert === "string" && Array.isArray(it.dependencies) && Array.isArray(it.examples) && it.examples.length && Array.isArray(it.related)));
  ok("每项具备稳定 id/分类/类型/名称/别名/签名/参数/返回/说明/模板/示例/依赖/相关", badItems.length === 0, JSON.stringify(badItems.map((x) => x.id).slice(0, 5)));
  ok("选项/结果属性/限制/属性区分存在", CATALOG_ITEMS.some((it) => it.kind === "option") && CATALOG_ITEMS.some((it) => it.kind === "attribute") && CATALOG_ITEMS.some((it) => Array.isArray(it.resultAttributes) && it.resultAttributes.length) && CATALOG_ITEMS.some((it) => Array.isArray(it.limits) && it.limits.length) && CATALOG_ITEMS.some((it) => it.kind === "syntax") && CATALOG_ITEMS.some((it) => it.kind === "type"));
  ok("peakfit 记录每峰初值个数与叠图限制", (() => {
    const p = catalogItemById("fn.peakfit");
    const t = [p.summary, ...(p.limits || []), ...(p.options || []).map((o) => o.description)].join("\n");
    return p && /每峰初值个数/.test(p.limits.join("\n")) && /3/.test(t) && /4/.test(t) && /叠图限制/.test(p.limits.join("\n")) && /chartKind=fit/.test(p.limits.join("\n")) && /can_curve=false/.test(p.limits.join("\n"));
  })());
  ok("配置为纯 JSON 数据(无脚本字段/可执行值)", typeof rawCatalog === "object" && !Object.keys(rawCatalog).some((k) => k === "script" || k === "eval") && rawCatalog.items.every((it) => !Object.keys(it).some((k) => k === "script" || k === "eval") && !Object.values(it).some((v) => typeof v === "function")));

  const dupId = clone(rawCatalog); dupId.items.push(clone(dupId.items[0]));
  const vDupId = validateCatalog(dupId);
  ok("坏配置:重复 id 给出明确诊断", !vDupId.ok && vDupId.diagnostics.some((d) => d.code === "duplicate-id" && d.message.includes(dupId.items[0].id)), JSON.stringify(vDupId.diagnostics.slice(0, 2)));
  const dupAlias = clone(rawCatalog);
  const itemA = dupAlias.items.find((it) => it.id === "fn.sqrt");
  const itemB = dupAlias.items.find((it) => it.id === "fn.abs");
  itemB.aliases.push(itemA.aliases[0]);
  const vAlias = validateCatalog(dupAlias);
  ok("坏配置:别名冲突给出明确诊断", !vAlias.ok && vAlias.diagnostics.some((d) => d.code === "alias-conflict" && d.message.includes(itemA.aliases[0])), JSON.stringify(vAlias.diagnostics.slice(0, 2)));
  const badRef = clone(rawCatalog);
  badRef.items.find((it) => it.id === "fn.fit").related.push("does.not.exist");
  const vRef = validateCatalog(badRef);
  ok("坏配置:无效引用给出明确诊断", !vRef.ok && vRef.diagnostics.some((d) => d.code === "invalid-reference" && d.message.includes("does.not.exist")), JSON.stringify(vRef.diagnostics.slice(0, 2)));
  const missingField = clone(rawCatalog);
  delete missingField.items.find((it) => it.id === "fn.sqrt").summary;
  const vMissing = validateCatalog(missingField);
  ok("坏配置:缺项(缺少必填字段)给出明确诊断", !vMissing.ok && vMissing.diagnostics.some((d) => d.code === "schema" && d.message.includes("summary")), JSON.stringify(vMissing.diagnostics.slice(0, 2)));
  const missingItems = clone(rawCatalog); delete missingItems.items;
  const vNoItems = validateCatalog(missingItems);
  ok("坏配置:缺少 items 给出明确诊断", !vNoItems.ok && vNoItems.diagnostics.some((d) => d.code === "catalog-schema" && d.message.includes("items")), JSON.stringify(vNoItems.diagnostics.slice(0, 2)));
  const badVersion = clone(rawCatalog); badVersion.version = 99;
  const vVer = validateCatalog(badVersion);
  ok("坏配置:不支持版本给出明确诊断", !vVer.ok && vVer.diagnostics.some((d) => d.code === "catalog-version"), JSON.stringify(vVer.diagnostics.slice(0, 2)));
  ok("坏配置:非对象根拒绝", !validateCatalog(null).ok && validateCatalog(null).diagnostics.some((d) => d.code === "catalog-schema"));

  const searchCases = [
    ["平方根", "fn.sqrt"], ["开方", "fn.sqrt"], ["光谱", "fn.peakfit"], ["叠图", "fn.peakfit"],
    ["每峰初值", "fn.peakfit"], ["双轴 ODR", "option.fitnl_odr"], ["正弦", "fn.sin"],
  ];
  const scFail = searchCases.filter(([q, id]) => !searchCatalog(q).some((it) => it.id === id));
  ok("目录搜索:函数名/别名/中文关键词/限制文本可筛选", scFail.length === 0, JSON.stringify(scFail));
  ok("目录搜索:多词 AND 与空查询", searchCatalog("fitnl params").some((it) => it.id === "fn.fitnl") && searchCatalog("").length === CATALOG_ITEMS.length);

  ok("analysis 的 BUILTIN_DOCS/KEYWORD_DOCS/UNITS 全部来自目录(无第二份手写清单)",
    Analysis.BUILTIN_DOCS.sqrt.catalogId === "fn.sqrt" &&
    eq(Analysis.BUILTIN_DOCS.sqrt.aliases, catalogItemById("fn.sqrt").aliases) &&
    Analysis.BUILTIN_DOCS.fitnl && Analysis.BUILTIN_DOCS.fitnl.catalogId === "fn.fitnl" &&
    Analysis.BUILTIN_DOCS.peakfit && Analysis.BUILTIN_DOCS.peakfit.catalogId === "fn.peakfit" &&
    Analysis.KEYWORD_DOCS.for && Analysis.KEYWORD_DOCS.for.catalogId === "kw.for" &&
    eq(Analysis.UNIT_NAMES, CATALOG_ITEMS.filter((it) => it.kind === "unit").map((it) => it.name)),
    JSON.stringify({ b: Analysis.BUILTIN_NAMES.length, k: Analysis.KEYWORD_NAMES, u: Analysis.UNIT_NAMES }));
  const idx = Analysis.buildSymbolIndex([
    { id: "c0", source: "sqrt[4]", result: { kind: "int", value: "2" } },
    { id: "c1", source: "kind = 5", result: { kind: "int", value: "5" } },
    { id: "c2", source: "for (i in 1..3) {\n  s = i\n}", result: { kind: "int", value: "3" } },
    { id: "c3", source: "ki" },
  ]);
  const docSqrt = Analysis.resolveAt(idx, { cellId: "c0", offset: 1 });
  const docKind = Analysis.resolveAt(idx, { cellId: "c1", offset: 0 });
  const docFor = Analysis.resolveAt(idx, { cellId: "c2", offset: 1 });
  const docLoopVar = Analysis.resolveAt(idx, { cellId: "c2", offset: 24 });
  ok("F1 来源:内置名/关键字/单位从目录解析并带别名", docSqrt && docSqrt.kind === "builtin" && docSqrt.catalogId === "fn.sqrt" && docSqrt.title === "平方根" && docSqrt.aliases.includes("开方") && docFor && docFor.kind === "keyword" && docFor.title.includes("for"), JSON.stringify({ sqrt: docSqrt && docSqrt.title, for: docFor && docFor.title }));
  ok("局部/用户绑定优先:同名变量遮蔽内省内置;for 循环变量在体内可见", docKind && docKind.kind === "variable" && docKind.name === "kind" && docLoopVar && docLoopVar.kind === "iter-local", JSON.stringify({ kind: docKind && docKind.kind, loop: docLoopVar && docLoopVar.kind }));
  const compShadow = Analysis.completeAt(idx, "c3", 2);
  ok("补全保留局部/全局优先(不把被遮蔽的 kind 内置重复列出)", compShadow && compShadow.items.filter((it) => it.name === "kind").length === 1 && compShadow.items.find((it) => it.name === "kind").kind === "variable", JSON.stringify(compShadow && compShadow.items));
  const compAlias = Analysis.completeAt(Analysis.buildSymbolIndex([{ id: "x", source: "开" }]), "x", 1);
  ok("补全按目录别名匹配并带别名(仅改配置即可同步)", compAlias && compAlias.items.some((it) => it.name === "sqrt" && it.catalogId === "fn.sqrt" && it.matchedAlias === true && it.aliases.includes("开方")), JSON.stringify(compAlias && compAlias.items.map((x) => [x.name, x.matchedAlias])));
}

console.log("\n== 2. 示例真实内核重放(全部示例) ==");
{
  const kernel = loadKernel();
  function jsReq(req) {
    try { return JSON.parse(kernel.runCells(JSON.stringify(req))); }
    catch (e) { return { ok: false, errors: [{ code: "parse", message: String(e) }] }; }
  }
  let total = 0;
  const bad = [];
  const arrays = new Map([
    ["a + 1", [2, 3, 4]],
    ["{1,2}+{3,4}", [1, 2, 3, 4]],
    ["{1,2}+{3}", [1, 2, 3]],
    ["{1,2}*{3,4}", [3, 8]],
  ]);
  for (const it of CATALOG_ITEMS) {
    for (let i = 0; i < it.examples.length; i++) {
      const ex = it.examples[i];
      const sources = [...(ex.setup || []), ex.code];
      const req = { op: "run", language: "0.1", cells: sources.map((source, k) => ({ id: "e" + k, source })) };
      if (ex.datasets) req.datasets = ex.datasets;
      const r = jsReq(req);
      if (it.id === "syntax.list_broadcast" && arrays.has(ex.code)) {
        const expected = arrays.get(ex.code);
        const actual = r.results?.at(-1)?.items?.map(x => Number(x.value));
        ok("数组示例与内核结果一致 " + ex.code,
          eq(actual, expected) && ex.result === "{" + expected.join(",") + "}", JSON.stringify(actual));
        arrays.delete(ex.code);
      }
      total++;
      if (!r || r.ok !== true) bad.push([it.id, i, (r && r.errors && r.errors[0] && r.errors[0].message) || "not ok"]);
    }
  }
  ok("数组拼接、广播、逐项乘法示例完整", arrays.size === 0, [...arrays.keys()]);
  ok("目录全部示例真实内核重放通过（共 " + total + " 个）", total > 50 && bad.length === 0, JSON.stringify(bad.slice(0, 6)));
}

console.log("\n== 3. 浏览器: F1/补全/详情目录共享来源、搜索/复制/快捷键/响应式 ==");
{
  const srv = await startStaticServer();
  const app = await launchApp({ url: srv.url, contextOptions: { permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true } });
  const { page, jsErrors, close } = app;
  const until = makeUntil(page);
  try {
    await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
    ok("浏览器内核就绪", await waitKernel(page, until));
    await applyDoc(page, [
      { id: "c_sqrt", source: "sqrt[4]" },
      { id: "c_kind", source: "kind = 5" },
      { id: "c_comp", source: "" },
      { id: "c_undo", source: "x = 1" },
    ]);
    await waitIdle(page, until);
    ok("目录示例页面可计算(sqrt[4]=2, kind 变量遮蔽内置)", await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        const a = t.state.cells.find((c) => c.id === "c_sqrt");
        const b = t.state.cells.find((c) => c.id === "c_kind");
        return a && a.result && Number(a.result.value) === 2 && b && b.result && Number(b.result.value) === 5;
      } catch (e) { return false; }
    }, 20000, "doc run"), "doc run");

    // F1 符号说明:从目录显示标题/别名
    const taSqrt = page.locator('section.cell[data-cell-id="c_sqrt"] textarea.cell-source');
    await taSqrt.click();
    await page.evaluate(() => {
      const ta = document.querySelector('section.cell[data-cell-id="c_sqrt"] textarea.cell-source');
      ta.focus();
      ta.setSelectionRange(1, 1);
    });
    await page.keyboard.press("F1");
    await page.waitForTimeout(220);
    const f1 = await page.evaluate(() => {
      const p = document.querySelector("#symbolPopup");
      return {
        visible: !!p && !p.classList.contains("hidden"),
        symbol: p && p.getAttribute("data-symbol"),
        text: p ? p.textContent : "",
        title: p && p.querySelector(".r2-sym-title")?.textContent || "",
        alias: p && p.querySelector(".r2-sym-row.alias .r2-sym-val")?.textContent || "",
        catalogId: p && p.querySelector(".r2-sym-card")?.getAttribute("data-catalog-id") || "",
      };
    });
    ok("F1 符号说明来自目录: sqrt 显示标题/别名/目录 id", f1.visible && f1.symbol === "sqrt" && f1.title === "平方根" && f1.alias.includes("开方") && f1.catalogId === "fn.sqrt", JSON.stringify(f1));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(160);
    const afterEsc = await page.evaluate(() => {
      const p = document.querySelector("#symbolPopup");
      const ta = document.querySelector('section.cell[data-cell-id="c_sqrt"] textarea.cell-source');
      return { hidden: !p || p.classList.contains("hidden"), active: document.activeElement === ta, sel: ta.selectionStart };
    });
    ok("F1 Esc 关闭并保留来源行焦点/光标(原快捷键不变)", afterEsc.hidden && afterEsc.active && afterEsc.sel === 1, JSON.stringify(afterEsc));

    // 补全:新函数、关键字、别名均来自同一目录
    const taComp = page.locator('section.cell[data-cell-id="c_comp"] textarea.cell-source');
    await taComp.scrollIntoViewIfNeeded();
    await taComp.click();
    await page.keyboard.insertText("fitn");
    await page.waitForTimeout(260);
    const compFit = await page.evaluate(() => ({
      open: !document.querySelector("#completionPopup").classList.contains("hidden"),
      items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((row) => ({ name: row.querySelector(".cm-name")?.textContent, alias: row.querySelector(".cm-alias")?.textContent || "", kind: row.getAttribute("data-kind") })),
    }));
    await taComp.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("fitp");
    await page.waitForTimeout(240);
    const compPred = await page.evaluate(() => ({
      open: !document.querySelector("#completionPopup").classList.contains("hidden"),
      items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((row) => ({ name: row.querySelector(".cm-name")?.textContent, alias: row.querySelector(".cm-alias")?.textContent || "" })),
    }));
    ok("补全:新内置 fitnl/fitpred 出现且显示目录别名", compFit.open && compFit.items.some((x) => x.name === "fitnl" && x.alias.includes("非线性拟合")) && compPred.open && compPred.items.some((x) => x.name === "fitpred" && x.alias.includes("预测")), JSON.stringify({ fit: compFit, pred: compPred }));
    await taComp.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("fo");
    await page.waitForTimeout(240);
    const compFor = await page.evaluate(() => ({
      open: !document.querySelector("#completionPopup").classList.contains("hidden"),
      items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((row) => row.querySelector(".cm-name")?.textContent),
    }));
    ok("补全:保留字 for 参与补全", compFor.open && compFor.items.includes("for"), JSON.stringify(compFor));
    await taComp.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("开");
    await page.waitForTimeout(240);
    const compAlias = await page.evaluate(() => ({
      open: !document.querySelector("#completionPopup").classList.contains("hidden"),
      items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((row) => ({ name: row.querySelector(".cm-name")?.textContent, alias: row.querySelector(".cm-alias")?.textContent || "" })),
    }));
    ok("补全:中文别名前缀可匹配目录项并显示别名", compAlias.open && compAlias.items.some((x) => x.name === "sqrt" && x.alias.includes("开方")), JSON.stringify(compAlias));
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      const ta = document.querySelector('section.cell[data-cell-id="c_comp"] textarea.cell-source');
      ta.dataset.composing = "1";
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(100);
    const imeHidden = await page.evaluate(() => document.querySelector("#completionPopup").classList.contains("hidden"));
    ok("补全保留输入法保护(composing 期间不弹层)", imeHidden);

    // 详情:目录搜索/分组折叠/选中/复制示例
    await openDetailsFor(page, "c_sqrt");
    await page.waitForSelector('section.cell[data-cell-id="c_sqrt"] .cell-details:not(.hidden) .catalog-panel', { timeout: 15000 });
    const catDom = await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-panel');
      return {
        version: panel.getAttribute("data-catalog-version"),
        ok: panel.getAttribute("data-catalog-ok"),
        groups: panel.querySelectorAll("details.catalog-group").length,
        items: panel.querySelectorAll(".catalog-item").length,
        hasSearch: !!panel.querySelector(".catalog-search"),
        collapsed: Array.from(panel.querySelectorAll("details.catalog-group")).every((d) => !d.open),
      };
    });
    ok("详情目录:版本/完整项数/14 分组/默认折叠/搜索框", catDom.version === "1" && catDom.ok === "1" && catDom.groups === 14 && catDom.items === CATALOG_ITEMS.length && catDom.hasSearch && catDom.collapsed, JSON.stringify(catDom));
    const search = page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-search');
    await search.fill("peakfit");
    await page.waitForTimeout(180);
    const searchDom = await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-panel');
      const vis = Array.from(panel.querySelectorAll(".catalog-item")).filter((b) => !b.hidden);
      const openGroups = Array.from(panel.querySelectorAll("details.catalog-group")).filter((d) => !d.hidden && d.open).length;
      return { vis: vis.map((b) => b.getAttribute("data-catalog-id")), openGroups, meta: panel.querySelector("[data-catalog-meta]").textContent };
    });
    ok("搜索 peakfit:自动展开命中分组并显示条目", searchDom.vis.includes("fn.peakfit") && searchDom.openGroups >= 1 && /匹配/.test(searchDom.meta), JSON.stringify(searchDom));
    await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-item[data-catalog-id="fn.peakfit"]').click();
    await page.waitForTimeout(120);
    const detPeak = await page.evaluate(() => {
      const d = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-detail');
      return {
        selected: d.getAttribute("data-selected-id"),
        text: d.textContent,
        sig: d.querySelector(".catalog-signature")?.textContent || "",
        limits: Array.from(d.querySelectorAll(".catalog-limits li")).map((x) => x.textContent),
        examples: d.querySelectorAll(".catalog-example").length,
        opts: d.querySelectorAll(".catalog-option").length,
        attrs: d.querySelectorAll(".catalog-result-attr").length,
      };
    });
    ok("选中 peakfit 显示签名/参数/选项/结果属性/限制(每峰初值个数 3/4 与叠图限制)",
      detPeak.selected === "fn.peakfit" && detPeak.sig.includes("peakfit[") && detPeak.opts >= 5 && detPeak.attrs >= 5 && detPeak.examples >= 1 &&
      detPeak.limits.some((x) => x.includes("每峰初值个数") && x.includes("3") && x.includes("4")) &&
      detPeak.limits.some((x) => x.includes("叠图限制") && x.includes("can_curve=false")), JSON.stringify({ sel: detPeak.selected, lim: detPeak.limits.slice(0, 3), opt: detPeak.opts, attr: detPeak.attrs }));
    await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-detail .catalog-copy-btn', { hasText: "复制示例" }).first().click();
    await page.waitForTimeout(220);
    const clip = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return ""; } });
    const toastText = await page.evaluate(() => Array.from(document.querySelectorAll(".toast")).map((x) => x.textContent).join("|"));
    ok("可复制示例:剪贴板含完整示例代码且有已复制提示", clip.includes("peakfit[x, y") && clip.includes("x = {") && /已复制/.test(toastText), JSON.stringify({ head: clip.slice(0, 90), toast: toastText.slice(0, 80) }));

    await search.fill("开方");
    await page.waitForTimeout(120);
    ok("目录按别名筛选:开方 → sqrt 可见", await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-panel');
      const b = panel.querySelector('.catalog-item[data-catalog-id="fn.sqrt"]');
      return !!b && !b.hidden;
    }));
    await search.fill("光谱");
    await page.waitForTimeout(120);
    const kwVis = await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-panel');
      return Array.from(panel.querySelectorAll(".catalog-item")).filter((b) => !b.hidden).map((b) => b.getAttribute("data-catalog-id"));
    });
    ok("目录按中文关键词筛选:光谱 → baseline/peaks/peakfit", ["fn.baseline", "fn.peaks", "fn.peakfit"].every((id) => kwVis.includes(id)), JSON.stringify(kwVis));
    await search.fill("");
    await page.waitForTimeout(120);
    const collapsedAfterClear = await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-panel');
      return Array.from(panel.querySelectorAll("details.catalog-group")).filter((d) => d.open).length === 0;
    });
    ok("清空搜索恢复折叠状态", collapsedAfterClear);
    await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-group[data-category="math"] summary').click();
    await page.waitForTimeout(80);
    const opened = await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-group[data-category="math"]').evaluate((d) => d.open);
    await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-group[data-category="math"] summary').click();
    await page.waitForTimeout(80);
    const closed = await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-group[data-category="math"]').evaluate((d) => !d.open);
    ok("分组可折叠/展开", opened && closed);

    // 键盘导航 + IME 保护 + Esc 关闭详情
    await search.fill("peakfit");
    await page.waitForTimeout(120);
    await search.focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(80);
    const nav1 = await page.evaluate(() => ({ cls: document.activeElement.className, id: document.activeElement.getAttribute("data-catalog-id") }));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const navSel = await page.evaluate(() => document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-detail').getAttribute("data-selected-id"));
    const nav2 = await page.evaluate(() => ({ cls: document.activeElement.className, id: document.activeElement.getAttribute("data-catalog-id") }));
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(80);
    const nav3 = await page.evaluate(() => ({ cls: document.activeElement.className, id: document.activeElement.getAttribute("data-catalog-id") }));
    ok("目录键盘导航:ArrowDown 聚焦条目、Enter 选中、ArrowDown 移到下一条", nav1.cls.includes("catalog-item") && nav1.id && navSel === nav1.id && nav2.cls.includes("catalog-item") && nav3.cls.includes("catalog-item") && nav3.id !== nav2.id, JSON.stringify({ nav1, navSel, nav2, nav3 }));
    const imeFocus = await page.evaluate(() => {
      const inp = document.querySelector('section.cell[data-cell-id="c_sqrt"] .catalog-search');
      inp.focus();
      const ev = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true });
      Object.defineProperty(ev, "isComposing", { value: true });
      inp.dispatchEvent(ev);
      return document.activeElement === inp;
    });
    ok("目录搜索保留输入法保护(composing 不处理方向键)", imeFocus);
    await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-item[data-catalog-id="fn.peakfit"]').click();
    await page.waitForTimeout(80);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(180);
    const escDetails = await page.evaluate(() => {
      const sec = document.querySelector('section.cell[data-cell-id="c_sqrt"]');
      return { hidden: sec.querySelector(".cell-details").classList.contains("hidden"), active: document.activeElement === sec.querySelector("textarea.cell-source") };
    });
    ok("Esc 仍关闭详情并回到来源行(原快捷键不变)", escDetails.hidden && escDetails.active, JSON.stringify(escDetails));

    // 320/390/760/1280: 展开详情、长示例、键盘导航、撤销、无横向溢出
    await setCellSource(page, "c_comp", "1");
    await waitIdle(page, until);
    const widthFailures = [];
    for (const w of [320, 390, 760, 1280]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(160);
      await ensureDetailsOpen(page, "c_sqrt");
      await page.waitForTimeout(140);
      const s = page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-search');
      await s.fill("peakfit");
      await page.waitForTimeout(120);
      await s.focus();
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(60);
      const kbd1 = await page.evaluate(() => document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("catalog-item") ? document.activeElement.getAttribute("data-catalog-id") : "");
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(60);
      const kbd2 = await page.evaluate(() => document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("catalog-item") ? document.activeElement.getAttribute("data-catalog-id") : "");
      await page.locator('section.cell[data-cell-id="c_sqrt"] .catalog-item[data-catalog-id="fn.peakfit"]').click();
      await page.waitForTimeout(120);
      const m = await page.evaluate(() => {
        const sec = document.querySelector('section.cell[data-cell-id="c_sqrt"]');
        const det = sec.querySelector(".cell-details");
        const panel = sec.querySelector(".catalog-panel");
        const code = sec.querySelector(".catalog-code");
        const sig = sec.querySelector(".catalog-signature");
        const r = (el) => el ? el.getBoundingClientRect() : null;
        return {
          sw: document.documentElement.scrollWidth, iw: window.innerWidth,
          detRight: r(det)?.right, panelRight: r(panel)?.right,
          codeRight: r(code)?.right, sigRight: r(sig)?.right,
          codeSW: code ? code.scrollWidth : 0, codeCW: code ? code.clientWidth : 0,
          sigSW: sig ? sig.scrollWidth : 0, sigCW: sig ? sig.clientWidth : 0,
          selected: sec.querySelector(".catalog-detail")?.getAttribute("data-selected-id"),
          active: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-catalog-id"),
          codeTextLen: code ? code.textContent.length : 0,
        };
      });
      m.kbd1 = kbd1; m.kbd2 = kbd2;
      // 撤销:先记录基线,编辑 c_undo 后 Ctrl+Enter 显式运行提交,再按撤销按钮恢复
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(async () => { const t = (await import("/js/app.mjs")).__test; await t.commitCurrent({ history: false }); });
      const taUndo = page.locator('section.cell[data-cell-id="c_undo"] textarea.cell-source');
      await taUndo.scrollIntoViewIfNeeded();
      const before = await taUndo.inputValue();
      await page.evaluate((b) => { window.__catalogUndoBefore = b; }, before);
      await taUndo.click();
      await page.keyboard.press("End");
      await page.keyboard.insertText(" ");
      await page.keyboard.press("Control+Enter");
      await page.waitForTimeout(650);
      await until(async () => {
        try {
          const t = (await import("/js/app.mjs")).__test;
          return t.state.running === null && t.state.undoStack.length > 0;
        } catch (e) { return false; }
      }, 8000, "preundo-" + w);
      await page.locator("#btnUndo").click();
      const undoOk = await until(async () => {
        try {
          const t = (await import("/js/app.mjs")).__test;
          const c = t.state.cells.find((x) => x.id === "c_undo");
          return c && c.source === window.__catalogUndoBefore;
        } catch (e) { return false; }
      }, 8000, "undo-at-" + w);
      const postUndo = await page.evaluate(async () => {
        try {
          const t = (await import("/js/app.mjs")).__test;
          return { cells: t.state.cells.map((c) => [c.id, c.source]), undo: t.state.undoStack.length, redo: t.state.redoStack.length, lastCommitted: t.state.lastCommitted && t.state.lastCommitted.cells ? t.state.lastCommitted.cells.map((c) => [c.id, c.source]) : null };
        } catch (e) { return { err: String(e) }; }
      });
      await page.waitForTimeout(120);
      const noOverflow = m.sw <= m.iw + 1 && (!m.detRight || m.detRight <= m.iw + 1) && (!m.panelRight || m.panelRight <= m.iw + 1) && (!m.codeRight || m.codeRight <= m.iw + 1) && (!m.sigRight || m.sigRight <= m.iw + 1) && m.codeSW <= m.codeCW + 1 && m.sigSW <= m.sigCW + 1;
      if (!noOverflow || m.selected !== "fn.peakfit" || m.codeTextLen < 20 || !m.kbd1 || !m.kbd2 || m.kbd1 === m.kbd2 || !undoOk) {
        widthFailures.push({ width: w, ...m, undoOk, before, postUndo });
      }
    }
    ok("320/390/760/1280px:展开详情、长签名/长示例换行可读、无横向溢出、键盘导航与撤销", widthFailures.length === 0, JSON.stringify(widthFailures.slice(0, 2)));
    ok("主流程无 pageerror / console error", jsErrors.length === 0, JSON.stringify(jsErrors.slice(0, 4)));
  } finally {
    try { await close(); } catch (e) { /* ignore */ }
    try { await srv.close(); } catch (e) { /* ignore */ }
  }
}

console.log("\n== 4. 仅改配置新增搜索别名 → F1/Ctrl+D 详情/补全三入口同步 ==");
{
  const dir = copyWeb("alias-sync");
  const cfgPath = path.join(dir, "config", "language-catalog.json");
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  const sqrt = cfg.items.find((it) => it.id === "fn.sqrt");
  sqrt.aliases.push("开根测试");
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), "utf8");
  const srv = await startStaticServer(dir);
  const app = await launchApp({ url: srv.url });
  const { page, jsErrors, close } = app;
  const until = makeUntil(page);
  try {
    await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
    await waitKernel(page, until);
    await applyDoc(page, [{ id: "c_src", source: "sqrt[4]" }, { id: "c_comp", source: "" }]);
    await waitIdle(page, until);
    await openDetailsFor(page, "c_src");
    await page.waitForSelector('section.cell[data-cell-id="c_src"] .catalog-panel', { timeout: 15000 });
    const search = page.locator('section.cell[data-cell-id="c_src"] .catalog-search');
    await search.fill("开根测试");
    await page.waitForTimeout(140);
    const detailHit = await page.evaluate(() => {
      const panel = document.querySelector('section.cell[data-cell-id="c_src"] .catalog-panel');
      const b = panel.querySelector('.catalog-item[data-catalog-id="fn.sqrt"]');
      return { visible: !!b && !b.hidden, aliasText: b ? b.querySelector(".catalog-item-alias")?.textContent || "" : "" };
    });
    await page.locator('section.cell[data-cell-id="c_src"] .catalog-item[data-catalog-id="fn.sqrt"]').click();
    await page.waitForTimeout(100);
    const detailAlias = await page.evaluate(() => document.querySelector('section.cell[data-cell-id="c_src"] .catalog-detail').textContent);
    ok("Ctrl+D 详情目录:新搜索别名命中 sqrt 并显示", detailHit.visible && detailHit.aliasText.includes("开根测试") && detailAlias.includes("开根测试"), JSON.stringify(detailHit));

    await page.evaluate(() => {
      const ta = document.querySelector('section.cell[data-cell-id="c_src"] textarea.cell-source');
      ta.focus(); ta.setSelectionRange(1, 1);
    });
    await page.keyboard.press("F1");
    await page.waitForTimeout(220);
    const f1Text = await page.evaluate(() => {
      const p = document.querySelector("#symbolPopup");
      return { visible: !!p && !p.classList.contains("hidden"), text: p ? p.textContent : "" };
    });
    ok("F1 符号说明:同一配置新别名同步显示", f1Text.visible && f1Text.text.includes("开根测试") && f1Text.text.includes("开方"), JSON.stringify(f1Text).slice(0, 300));
    await page.keyboard.press("Escape");

    const taComp = page.locator('section.cell[data-cell-id="c_comp"] textarea.cell-source');
    await taComp.click();
    await page.keyboard.insertText("开根");
    await page.waitForTimeout(260);
    const comp = await page.evaluate(() => ({
      open: !document.querySelector("#completionPopup").classList.contains("hidden"),
      items: Array.from(document.querySelectorAll("#completionPopup .cm-item")).map((row) => ({ name: row.querySelector(".cm-name")?.textContent, alias: row.querySelector(".cm-alias")?.textContent || "" })),
    }));
    ok("补全:同一配置新别名同步匹配并显示", comp.open && comp.items.some((x) => x.name === "sqrt" && x.alias.includes("开根测试")), JSON.stringify(comp));
    ok("仅改配置流程无 pageerror / console error", jsErrors.length === 0, JSON.stringify(jsErrors.slice(0, 4)));
  } finally {
    try { await close(); } catch (e) { /* ignore */ }
    try { await srv.close(); } catch (e) { /* ignore */ }
  }
}

console.log("\n== 5. 缺失/非法配置明确诊断且编辑与计算仍可用;安全渲染(textContent) ==");
{
  async function runBadConfigCase(name, mutate, expectCode, expectText) {
    const dir = copyWeb("bad-" + name);
    const cfgPath = path.join(dir, "config", "language-catalog.json");
    mutate(cfgPath, dir);
    const srv = await startStaticServer(dir);
    const app = await launchApp({ url: srv.url });
    const { page, jsErrors, close } = app;
    const until = makeUntil(page);
    try {
      await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
      await waitKernel(page, until);
      await page.waitForTimeout(220);
      const banner = await page.evaluate(() => {
        const b = document.querySelector('[data-banner="catalog"]');
        return { text: b ? b.textContent : "", diagnostic: b ? b.querySelector("[data-catalog-diagnostic]") !== null : false };
      });
      // 编辑与计算必须仍可用
      const unitFailures = await page.evaluate(async () => {
        const { store } = await import("/js/store.mjs");
        const units = ["cm", "km", "h", "km/h", "g/cm^3", "m*s^-2"];
        return [...units, "CM", "bogus", "km/", "m^oops"].filter(unit => {
          const doc = { schema: 1, language: "0.1", id: "unit-test", title: "单位导入",
            revision: 1, settings: { targetUnit: unit },
            cells: [{ id: "v", source: "1", display: { unit } }] };
          const res = store.importCmeasure(JSON.stringify(doc));
          return units.includes(unit)
            ? !res.ok || res.task.settings.targetUnit !== unit || res.task.cells[0].display.unit !== unit
            : res.ok || !res.errors?.some(e => e.code === "undefined");
        });
      });
      ok(name + " 配置下单位导入校验独立可用", unitFailures.length === 0, unitFailures);
      await applyDoc(page, [{ id: "c_calc", source: "1 + 2" }]);
      const calcOk = await until(async () => {
        try {
          const t = (await import("/js/app.mjs")).__test;
          const c = t.state.cells.find((x) => x.id === "c_calc");
          return c && c.result && Number(c.result.value) === 3 && t.state.running === null;
        } catch (e) { return false; }
      }, 20000, "calc-" + name);
      await openDetailsFor(page, "c_calc");
      await page.waitForSelector('section.cell[data-cell-id="c_calc"] .catalog-panel', { timeout: 10000 });
      const panel = await page.evaluate(() => {
        const p = document.querySelector('section.cell[data-cell-id="c_calc"] .catalog-panel');
        return { ok: p.getAttribute("data-catalog-ok"), diag: p.querySelector(".catalog-diagnostics")?.textContent || "", search: !!p.querySelector(".catalog-search") };
      });
      return { banner, calcOk, panel, jsErrors };
    } finally {
      try { await close(); } catch (e) { /* ignore */ }
      try { await srv.close(); } catch (e) { /* ignore */ }
    }
  }
  const miss = await runBadConfigCase("missing", (cfgPath) => { fs.rmSync(cfgPath); }, "catalog-missing", "无法读取功能目录配置");
  ok("缺失配置:顶部横幅明确诊断且编辑/计算仍可用", miss.banner.text.includes("无法读取功能目录配置") && miss.banner.diagnostic && miss.calcOk && miss.panel.ok === "0" && miss.panel.diag.includes("catalog-missing") && miss.panel.search && miss.jsErrors.every((e) => /Failed to load resource.*404/.test(e)), JSON.stringify({ b: miss.banner, c: miss.calcOk, p: miss.panel, e: miss.jsErrors.slice(0, 2) }));
  const bad = await runBadConfigCase("json", (cfgPath) => { fs.writeFileSync(cfgPath, "{not valid json", "utf8"); }, "catalog-json", "JSON 解析失败");
  ok("非法 JSON 配置:明确诊断且编辑/计算仍可用", bad.banner.text.includes("JSON 解析失败") && bad.calcOk && bad.panel.ok === "0" && bad.panel.diag.includes("catalog-json") && bad.jsErrors.length === 0, JSON.stringify({ b: bad.banner, c: bad.calcOk, p: bad.panel, e: bad.jsErrors.slice(0, 2) }));

  // 安全渲染:配置里埋 HTML/脚本,只作为文本显示,不注入元素/不执行
  const dirSafe = copyWeb("safe");
  const cfgPathSafe = path.join(dirSafe, "config", "language-catalog.json");
  const cfgSafe = JSON.parse(fs.readFileSync(cfgPathSafe, "utf8"));
  const payload1 = '<img src=x onerror="window.__catalogXss=1">';
  const payload2 = "<script>window.__catalogXss=2</script>";
  const sq = cfgSafe.items.find((it) => it.id === "fn.sqrt");
  sq.summary = payload1 + " 平方根安全测试 " + payload2;
  sq.aliases.push(payload2);
  sq.keywords.push(payload1);
  fs.writeFileSync(cfgPathSafe, JSON.stringify(cfgSafe, null, 2), "utf8");
  const srvSafe = await startStaticServer(dirSafe);
  const appSafe = await launchApp({ url: srvSafe.url });
  const { page: pSafe, jsErrors: eSafe, close: cSafe } = appSafe;
  const untilSafe = makeUntil(pSafe);
  try {
    await pSafe.waitForSelector("textarea.cell-source", { timeout: 15000 });
    await waitKernel(pSafe, untilSafe);
    await applyDoc(pSafe, [{ id: "c_safe", source: "sqrt[4]" }, { id: "c_comp", source: "" }]);
    await waitIdle(pSafe, untilSafe);
    await openDetailsFor(pSafe, "c_safe");
    await pSafe.waitForSelector('section.cell[data-cell-id="c_safe"] .catalog-panel', { timeout: 10000 });
    await pSafe.locator('section.cell[data-cell-id="c_safe"] .catalog-search').fill("sqrt");
    await pSafe.waitForTimeout(120);
    await pSafe.locator('section.cell[data-cell-id="c_safe"] .catalog-item[data-catalog-id="fn.sqrt"]').click();
    await pSafe.waitForTimeout(100);
    const safeDom = await pSafe.evaluate(({ p1, p2 }) => {
      const panel = document.querySelector('section.cell[data-cell-id="c_safe"] .catalog-panel');
      const detail = panel.querySelector(".catalog-detail");
      return {
        xss: typeof window.__catalogXss,
        img: panel.querySelectorAll("img").length,
        script: panel.querySelectorAll("script").length,
        text: detail.textContent,
        aliasRow: panel.querySelector('.catalog-item[data-catalog-id="fn.sqrt"] .catalog-item-alias')?.textContent || "",
      };
    }, { p1: payload1, p2: payload2 });
    await pSafe.evaluate(() => {
      const ta = document.querySelector('section.cell[data-cell-id="c_safe"] textarea.cell-source');
      ta.focus(); ta.setSelectionRange(1, 1);
    });
    await pSafe.keyboard.press("F1");
    await pSafe.waitForTimeout(200);
    const safeF1 = await pSafe.evaluate(() => {
      const pop = document.querySelector("#symbolPopup");
      return { text: pop ? pop.textContent : "", img: pop ? pop.querySelectorAll("img").length : 0, script: pop ? pop.querySelectorAll("script").length : 0 };
    });
    await pSafe.keyboard.press("Escape");
    const taCompSafe = pSafe.locator('section.cell[data-cell-id="c_comp"] textarea.cell-source');
    await taCompSafe.click();
    await pSafe.keyboard.insertText("sq");
    await pSafe.waitForTimeout(240);
    const safeComp = await pSafe.evaluate(() => {
      const pop = document.querySelector("#completionPopup");
      return { text: pop ? pop.textContent : "", img: pop ? pop.querySelectorAll("img").length : 0, script: pop ? pop.querySelectorAll("script").length : 0 };
    });
    ok("安全渲染:textContent 显示 HTML/脚本字面量，不注入元素、不执行",
      safeDom.xss === "undefined" && safeDom.img === 0 && safeDom.script === 0 && safeDom.text.includes(payload1) && safeDom.text.includes(payload2) && safeDom.aliasRow.includes(payload2) &&
      safeF1.img === 0 && safeF1.script === 0 && safeF1.text.includes(payload1) &&
      safeComp.img === 0 && safeComp.script === 0 && safeComp.text.includes(payload1), JSON.stringify({ d: { xss: safeDom.xss, img: safeDom.img, script: safeDom.script, alias: safeDom.aliasRow.slice(0, 80) }, f1: safeF1, comp: safeComp }).slice(0, 700));
    ok("安全渲染流程无 pageerror / console error", eSafe.length === 0, JSON.stringify(eSafe.slice(0, 4)));
  } finally {
    try { await cSafe(); } catch (e) { /* ignore */ }
    try { await srvSafe.close(); } catch (e) { /* ignore */ }
  }
}

clearTmp();
console.log(`\n[web-catalog] passed ${passed}, failed ${failed}`);
if (failed) { console.error("失败项: " + failures.join(" | ")); process.exit(1); }
process.exit(0);
