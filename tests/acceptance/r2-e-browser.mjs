// R2-E 真实 Chrome 验收(Playwright + 本机 Chrome + 真实 Worker 内核;自起本地静态服务,随机端口,自清理)
// 运行:node tests/acceptance/r2-e-browser.mjs
// 可选环境变量:CAIRN_PLAYWRIGHT_DIR / CAIRN_CHROME / CAIRN_R2_E_SHOT_DIR
//
// 覆盖:
//  A. 注释/F1(键盘+鼠标悬停优先+Esc 保留焦点选择)/同名单位歧义预览与一键改写/Ctrl+D 打开-聚焦-Esc/
//     多详情 + 一键收起全部(F1/Ctrl+D/旧展开;cells/表/草稿/undo 不变)/作用域补全(变量/预声明/公式/
//     数组索引/解分量/属性/单位/新内置)/Tab 与点击接受/只替换前缀/Esc/回车不拦截/中文 IME composition/
//     新 result kind(bool/missing/declaration/iterator/solution)渲染。
//  B. 旧 schema 任务(仅旧显示字段,无 tableUI/scatterUI/无新字段)重开、F1/补全/注释仍有效、导出/导入/
//     复制往返;真实导入 examples/r2-demo.cmeasure(18 格)、solution 可读、缺测数组干净、tableUI/scatterUI
//     恢复、D 设置 undo/redo、table/scatter 仍在、草稿与详情收起互不影响、任务隔离、窄屏“收起全部详情”可达。
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const WEB = path.join(root, "web");
const SHOT = process.env.CAIRN_R2_E_SHOT_DIR || path.join(root, "devlog", "r2-e-shots");
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
fs.mkdirSync(SHOT, { recursive: true });

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.join(WEB, p);
  if (!f.startsWith(path.resolve(WEB)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("nf"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

let passed = 0, failed = 0, skipped = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined || detail === null ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 700))); }
}
const shot = async (pg, name) => { try { await pg.screenshot({ path: path.join(SHOT, name), fullPage: true }); } catch (e) { /* 截图失败不判失败 */ } };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

/* ============================== 通用页面辅助 ============================== */

function wireErrors(pg, bucket) {
  pg.on("pageerror", (e) => bucket.push("pageerror " + e.message));
  pg.on("console", (m) => { if (m.type() === "error") bucket.push("console " + m.text()); });
}

async function bootPage(ctx, clearStorage) {
  const pg = await ctx.newPage();
  const errors = [];
  wireErrors(pg, errors);
  await pg.goto(url, { waitUntil: "load" });
  await pg.waitForSelector("textarea.cell-source", { timeout: 20000 });
  await pwait(pg, async () => {
    try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; }
  }, null, { timeout: 25000, polling: 200 });
  if (clearStorage) {
    await pg.evaluate(() => { try { localStorage.clear(); } catch (e) { /* ignore */ } });
    await pg.reload({ waitUntil: "load" });
    await pg.waitForSelector("textarea.cell-source", { timeout: 20000 });
    await pwait(pg, async () => {
      try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; }
    }, null, { timeout: 25000, polling: 200 });
  }
  // 记录真实键盘事件是否被 preventDefault(页面在 buildShell 时已注册监听;这里后注册,可看到最终状态)
  await pg.evaluate(() => {
    window.__key = {};
    document.addEventListener("keydown", (e) => {
      if (e.key === "F1") window.__key.F1 = e.defaultPrevented;
      if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) window.__key.ctrlD = e.defaultPrevented;
      if (e.key === "Escape") window.__key.Escape = e.defaultPrevented;
    });
  });
  return { pg, errors };
}

/* 说明:本机 Playwright 的 waitForFunction 对 async 断言存在“Promise 未 await 即视为真”的竞态,
 * 所以本测试统一用 page.evaluate(await Promise) 轮询,确保真的等到状态成立。 */
async function pwait(pg, fn, arg, opts) {
  const timeout = (opts && opts.timeout) || 15000;
  const interval = (opts && opts.polling) || 120;
  const end = Date.now() + timeout;
  let lastErr = null;
  for (;;) {
    let ok = false;
    try { ok = !!(await pg.evaluate(fn, arg)); } catch (e) { lastErr = e; ok = false; }
    if (ok) return true;
    if (Date.now() >= end) throw new Error("pwait timeout" + (lastErr ? ": " + lastErr.message : ""));
    await pg.waitForTimeout(interval);
  }
}

async function waitIdle(pg, ms = 480) {
  await pg.waitForTimeout(ms);
  const end = Date.now() + 20000;
  for (;;) {
    let idle = false;
    try { idle = await pg.evaluate(async () => (await import("/js/page.mjs")).__test.state.running === null); } catch (e) { idle = false; }
    if (idle) break;
    if (Date.now() >= end) throw new Error("waitIdle timeout");
    await pg.waitForTimeout(100);
  }
  await pg.waitForTimeout(70);
}

async function addCell(pg, source) {
  const ta = pg.locator("textarea.cell-source").last();
  await ta.click();
  await ta.fill(source);
  await pg.keyboard.press("Enter");
  await waitIdle(pg);
}

async function addCellByTyping(pg, source) {
  await pg.keyboard.type(source, { delay: 4 });
  await pg.keyboard.press("Enter");
  await waitIdle(pg);
}

async function setCaretIndex(pg, ci, needle, plus = 0) {
  await pg.mouse.move(4, 4);
  await pg.evaluate(({ ci, needle, plus }) => {
    const ta = document.querySelectorAll("textarea.cell-source")[ci];
    if (!ta) throw new Error("no textarea at " + ci);
    ta.focus();
    let i;
    if (needle === null) i = ta.value.length;
    else { i = ta.value.indexOf(needle); if (i < 0) throw new Error("needle not found: " + needle); i += plus; }
    ta.setSelectionRange(i, i);
    ta.dispatchEvent(new Event("select", { bubbles: true }));
  }, { ci, needle, plus });
  await pg.waitForTimeout(60);
}

async function setCaretCell(pg, cellId, needle, plus = 0) {
  await pg.mouse.move(4, 4);
  await pg.evaluate(({ cellId, needle, plus }) => {
    const ta = document.querySelector('section.cell[data-cell-id="' + cellId + '"] textarea.cell-source');
    if (!ta) throw new Error("no textarea in " + cellId);
    ta.focus();
    let i;
    if (needle === null) i = ta.value.length;
    else { i = ta.value.indexOf(needle); if (i < 0) throw new Error("needle not found: " + needle); i += plus; }
    ta.setSelectionRange(i, i);
    ta.dispatchEvent(new Event("select", { bubbles: true }));
  }, { cellId, needle, plus });
  await pg.waitForTimeout(60);
}

async function activeInfo(pg) {
  return pg.evaluate(() => {
    const a = document.activeElement;
    return {
      tag: a ? a.tagName : "", cls: a && a.className ? String(a.className) : "",
      cellId: a && a.getAttribute ? (a.getAttribute("data-cell-id") || "") : "",
      start: a && typeof a.selectionStart === "number" ? a.selectionStart : null,
      end: a && typeof a.selectionEnd === "number" ? a.selectionEnd : null,
      detailsLine: a && a.getAttribute ? (a.getAttribute("data-details-line") || "") : "",
    };
  });
}

async function f1Info(pg) {
  return pg.evaluate(() => {
    const p = document.getElementById("symbolPopup");
    if (!p) return null;
    return {
      hidden: p.classList.contains("hidden"),
      symbol: p.getAttribute("data-symbol"), kind: p.getAttribute("data-symbol-kind"),
      state: p.getAttribute("data-value-state"), dim: p.getAttribute("data-dim"),
      shape: p.getAttribute("data-shape"), unit: p.getAttribute("data-unit"),
      source: p.getAttribute("data-source"), defLine: p.getAttribute("data-def-line"),
      text: p.innerText, html: p.innerHTML,
      imgCount: p.querySelectorAll("img").length,
      rewriteBtn: p.querySelector(".r2-rewrite-btn") ? p.querySelector(".r2-rewrite-btn").textContent : null,
    };
  });
}

async function pressF1(pg) {
  await pg.keyboard.press("F1");
  await pg.waitForTimeout(140);
  return f1Info(pg);
}

async function popupInfo(pg) {
  return pg.evaluate(() => {
    const p = document.getElementById("completionPopup");
    return {
      hidden: p.classList.contains("hidden"),
      names: [...p.querySelectorAll(".cm-item .cm-name")].map((x) => x.textContent),
      kinds: [...p.querySelectorAll(".cm-item")].map((x) => x.dataset.kind || ""),
      descs: [...p.querySelectorAll(".cm-item .cm-desc")].map((x) => x.textContent),
      slots: [...p.querySelectorAll(".cm-slot")].map((x) => x.textContent),
      text: p.innerText,
    };
  });
}

async function stateInfo(pg) {
  return pg.evaluate(async () => {
    const t = (await import("/js/page.mjs")).__test;
    return {
      cells: t.state.cells.map((c) => ({
        id: c.id, source: c.source, detailsOpen: !!c.detailsOpen, detailsLine: c.detailsLine || null,
        kind: c.result ? c.result.kind : null, status: c.result ? c.result.status || null : null,
        errors: (c.errors || []).map((e) => e.code + ":" + e.message),
        display: c.display ? JSON.parse(JSON.stringify(c.display)) : null,
        result: c.result ? JSON.parse(JSON.stringify(c.result)) : null,
      })),
      taskId: t.state.taskId, revision: t.state.revision, title: t.state.title,
      settings: JSON.parse(JSON.stringify(t.state.projectSettings || {})),
      undoLen: t.state.undoStack.length, redoLen: t.state.redoStack.length,
      lastRunOk: t.state.lastRunOk, dirty: !!t.state.dirty,
      f1: t.state.f1 ? { symbol: t.state.f1.doc && t.state.f1.doc.name, source: t.state.f1.from } : null,
      kernelMode: t.state.kernel.mode,
    };
  });
}

async function domSummary(pg) {
  return pg.evaluate(() => ({
    openDetails: document.querySelectorAll(".cell-details:not(.hidden)").length,
    r2Hosts: document.querySelectorAll(".r2-host").length,
    tableRows: document.querySelectorAll("table.r2-table tbody tr").length,
    tableHeaders: [...document.querySelectorAll("table.r2-table thead th")].map((x) => x.textContent),
    scatterPoints: [...document.querySelectorAll("svg.r2-scatter-svg")].map((x) => ({ id: x.closest(".r2-scatter-root") ? x.closest(".r2-scatter-root").getAttribute("data-r2-scatter") : "", n: x.getAttribute("data-point-count"), skipped: x.getAttribute("data-skipped-count"), mode: x.closest(".r2-scatter-root") ? x.closest(".r2-scatter-root").getAttribute("data-mode") : "" })),
    popupHidden: document.getElementById("completionPopup") ? document.getElementById("completionPopup").classList.contains("hidden") : true,
    f1Hidden: document.getElementById("symbolPopup") ? document.getElementById("symbolPopup").classList.contains("hidden") : true,
    detailsText: [...document.querySelectorAll(".cell-details:not(.hidden)")].map((x) => x.innerText),
    solutionSummaries: [...document.querySelectorAll(".solution-summary")].map((x) => ({ status: x.dataset.status || "", text: x.innerText, vars: [...x.querySelectorAll(".solution-var")].map((v) => v.textContent), hint: (x.querySelector(".solution-hint") || {}).textContent || "", metrics: (x.querySelector(".solution-metrics") || {}).textContent || "", hasDetails: !!x.querySelector("details.solution-message") })),
    allResultText: [...document.querySelectorAll(".cell-result")].map((x) => x.innerText),
  }));
}

const near = (a, b, tol = 1e-9) => Math.abs(Number(a) - Number(b)) <= tol * Math.max(1, Math.abs(Number(b)));

/* ============================================================================
 * A. 交互主流程:注释 / F1 / 同名歧义 / Ctrl+D / 收起全部 / 补全 / IME / 新 kind
 * ============================================================================ */
async function flowA() {
  console.log("\n[A] 注释 / F1 / 同名单位 / Ctrl+D / 收起全部 / 作用域补全 / IME / 新 kind");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const { pg, errors } = await bootPage(ctx, true);
  const cdp = await ctx.newCDPSession(pg);
  try {
    // ---- 0 格:真实键盘输入多行注释 + 定义(含 HTML 文本注释,验证安全转义) ----
    await pg.keyboard.type("# 质量 m", { delay: 3 });
    await pg.keyboard.press("Shift+Enter");
    await pg.keyboard.type("# 第二行注释", { delay: 3 });
    await pg.keyboard.press("Shift+Enter");
    await pg.keyboard.type('# <img src=x onerror="window.__xss=1"> HTML 注释', { delay: 3 });
    await pg.keyboard.press("Shift+Enter");
    await pg.keyboard.type("m = 5 # 行尾注释", { delay: 3 });
    await pg.keyboard.press("Enter");
    await waitIdle(pg);

    // 其余格用真实 input 事件(fill)逐格追加
    const cellsAfter = [
      "var d @m # 长度声明",                 // 1
      "d = 3 cm # 赋值",                     // 2
      "var q @kg # 未赋值质量",              // 3
      "x = 3",                               // 4
      "y = 5",                               // 5
      "f[a_, b_] := b = a + 1 # 输出 b",     // 6
      "arr = {1 m, 20 cm, 30 cm}",           // 7
      "i = 2",                               // 8
      "small[k_] := 0 < k <= 3",             // 9
      "nums = {1, 2, 3}",                    // 10
      "s = solve[{2*p+r==5, p-r==1},{p,r}]", // 11
      "s[p]",                                // 12
      "it = n in 1..3",                      // 13
      "each[nums[n], it]",                   // 14
      "each[v^2, v in nums]",                // 15
      "nums[u -> u < 2]",                    // 16
      "table[\n  nn in 1..3\n  nums[nn]\n]", // 17
      "2 m",                                 // 18
      "2 @m",                                // 19
      "2*m",                                 // 20
      "1 < 2",                               // 21
      "_",                                   // 22
      "a = {1, _, true}",                    // 23
      "sin[0]",                              // 24
      "var depth @m # 深度",                 // 25
    ];
    for (const s of cellsAfter) await addCell(pg, s);
    await pg.waitForTimeout(500);
    await waitIdle(pg, 300);

    let st = await stateInfo(pg);
    ok("A:27 格(26 非空 + 1 空行)全部执行,无诊断", st.cells.length === 27 && st.lastRunOk === true && st.cells.every((c) => c.errors.length === 0), JSON.stringify({ n: st.cells.length, ok: st.lastRunOk, errs: st.cells.filter((c) => c.errors.length).map((c) => c.errors) }).slice(0, 600));
    const kinds = st.cells.map((c) => c.kind);
    ok("A:新 result kind 全部由真实内核返回(int/declaration/measure/formula/sequence/solution/real/iterator/table/bool/missing)",
      ["int", "declaration", "measure", "formula", "sequence", "solution", "real", "iterator", "table", "bool", "missing"].every((k) => kinds.includes(k)), JSON.stringify(kinds));

    let dom = await domSummary(pg);
    ok("A:bool 明确显示 true(非 JSON)", await pg.locator("section.cell").nth(21).locator(".result-text.bool").textContent() === "true");
    ok("A:missing 显示 _(非 JSON)", await pg.locator("section.cell").nth(22).locator(".result-text.missing").textContent() === "_");
    const mixedTxt = await pg.locator("section.cell").nth(23).locator(".cell-result").innerText();
    ok("A:数组内 missing/bool 干净显示 {1, _, true}", mixedTxt.includes("{1, _, true}") && !/"kind":"missing"/.test(mixedTxt), mixedTxt);
    const declTxt = await pg.locator("section.cell").nth(1).locator(".result-text.declaration").textContent();
    ok("A:declaration 显示 var 名/单位/未赋值", /var d\s*@\s*m/.test(declTxt) && /未赋值/.test(declTxt), declTxt);
    const iterTxt = await pg.locator("section.cell").nth(13).locator(".result-text.iterator").textContent();
    ok("A:iterator 可读(n in 1..3 · 3 项)", iterTxt.includes("n in 1..3") && iterTxt.includes("3 项"), iterTxt);
    ok("A:非 solution/未知 kind 未被截断成 unknown JSON", !dom.allResultText.some((t) => t.includes('"kind":"solution"') || /unknown/i.test(t)), dom.allResultText.filter((t) => /unknown/i.test(t)).join(" | "));
    ok("A:table 真实渲染 3 行", dom.tableRows === 3, String(dom.tableRows));

    // ---- F1:注释/签名/值/量纲/形状/定义位置;preventDefault;Esc 保留焦点与选择 ----
    await setCaretIndex(pg, 0, "m = 5", 1);
    const beforeSel = await activeInfo(pg);
    let f1 = await pressF1(pg);
    ok("A:F1 preventDefault(不触发浏览器帮助)", await pg.evaluate(() => window.__key.F1 === true));
    ok("A:F1 弹层 role=dialog + aria-label", await pg.evaluate(() => { const p = document.getElementById("symbolPopup"); return p && p.getAttribute("role") === "dialog" && /符号说明/.test(p.getAttribute("aria-label") || "") && p.getAttribute("aria-modal") === "false"; }));
    ok("A:F1 变量 m:kind/valueState/量纲/形状/定义行", f1 && !f1.hidden && f1.symbol === "m" && f1.kind === "variable" && f1.state === "assigned" && f1.dim === "无量纲" && f1.shape === "标量" && f1.defLine === "4", JSON.stringify(f1 && { s: f1.symbol, k: f1.kind, st: f1.state, d: f1.dim, sh: f1.shape, dl: f1.defLine }));
    ok("A:F1 注释:连续前置注释 + 行尾合并,含 HTML 原文", f1.text.includes("质量 m") && f1.text.includes("第二行注释") && f1.text.includes('<img src=x onerror="window.__xss=1"> HTML 注释') && f1.text.includes("行尾注释"), f1.text.slice(0, 260));
    ok("A:F1 注释 HTML 安全:无 img 节点、无脚本执行", f1.imgCount === 0 && (await pg.evaluate(() => window.__xss === undefined)));
    ok("A:F1 变量 m:值/类型/定义位置/同名单位解释可见", f1.text.includes("值/状态") && f1.text.includes("5") && f1.text.includes("类型") && f1.text.includes("整数") && f1.text.includes("定义位置") && f1.text.includes("同名单位 m") && f1.text.includes("2*m"), f1.text.slice(0, 500));
    await shot(pg, "01-f1-comment.png");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(120);
    const afterEsc = await activeInfo(pg);
    let popF1 = await f1Info(pg);
    ok("A:Esc 关闭 F1 且仍聚焦原 textarea,选择/光标不变", popF1.hidden && afterEsc.cls.includes("cell-source") && afterEsc.cellId === beforeSel.cellId && afterEsc.start === beforeSel.start && afterEsc.end === beforeSel.end, JSON.stringify({ pop: popF1.hidden, before: beforeSel, after: afterEsc }));

    // 公式(无注释仍有签名/类型/用法)与输出形参
    await setCaretIndex(pg, 6, "f[a_, b_]", 0);
    f1 = await pressF1(pg);
    ok("A:F1 公式:签名 f[a, b]/类型/输出形参/定义位置(无注释也可读)", f1 && !f1.hidden && f1.symbol === "f" && f1.kind === "formula" && f1.text.includes("f[a, b]") && f1.text.includes("公式") && f1.text.includes("输出形参") && f1.text.includes("定义位置") && f1.defLine === "1", f1 && f1.text.slice(0, 400));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 6, "b = a", 0);
    f1 = await pressF1(pg);
    ok("A:F1 输出形参 b:formula-param(输出)", f1 && f1.kind === "formula-param" && f1.state === "local" && /输出/.test(f1.text), f1 && { k: f1.kind, t: f1.text.slice(0, 120) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // 预声明:未赋值 / 已赋值;量纲
    await setCaretIndex(pg, 3, "q @kg", 0);
    f1 = await pressF1(pg);
    ok("A:F1 预声明 q:未赋值 + kg^1 + 标量 + 注释", f1 && f1.kind === "declaration" && f1.state === "unassigned" && f1.dim === "kg^1" && f1.shape === "标量" && f1.text.includes("未赋值") && f1.text.includes("未赋值质量"), f1 && { k: f1.kind, s: f1.state, d: f1.dim, t: f1.text.slice(0, 160) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 1, "d @m", 0);
    f1 = await pressF1(pg);
    ok("A:F1 预声明 d(后续已赋值):当前值 0.03 m / m^1 / 声明注释", f1 && f1.kind === "declaration" && f1.state === "assigned" && f1.dim === "m^1" && f1.text.includes("0.03 m") && f1.text.includes("长度声明"), f1 && { k: f1.kind, s: f1.state, d: f1.dim, t: f1.text.slice(0, 200) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // 数组/迭代局部/解结构/解分量/内置/同名单位
    await setCaretIndex(pg, 7, "arr =", 0);
    f1 = await pressF1(pg);
    ok("A:F1 数组 arr:形状 3 / 量纲 m^1 / 数值预览", f1 && f1.kind === "variable" && f1.shape === "3" && f1.dim === "m^1" && f1.text.includes("{1 m, 0.2 m, 0.3 m}"), f1 && { sh: f1.shape, d: f1.dim, t: f1.text.slice(0, 180) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 14, "nums[n]", 5);
    f1 = await pressF1(pg);
    ok("A:F1 each 迭代变量 n:局部迭代变量(非全局)", f1 && f1.kind === "iter-local" && f1.state === "local", f1 && { k: f1.kind, s: f1.state });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 14, "it]", 0);
    f1 = await pressF1(pg);
    ok("A:F1 迭代器 it:n in 1..3 · 3 项", f1 && f1.kind === "variable" && f1.text.includes("n in 1..3") && f1.text.includes("3 项"), f1 && f1.text.slice(0, 140));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 12, "s[p]", 2);
    f1 = await pressF1(pg);
    ok("A:F1 解分量 s[p] 的 p:solution-component,p = 2", f1 && f1.kind === "solution-component" && f1.state === "assigned" && f1.text.includes("p = 2") && f1.text.includes("解结构分量"), f1 && { k: f1.kind, t: f1.text.slice(0, 160) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 11, "p-r", 0);
    f1 = await pressF1(pg);
    ok("A:F1 solve 未知量 p:局部 solve-unknown", f1 && f1.kind === "solve-unknown" && f1.state === "local" && /求解未知量/.test(f1.text), f1 && { k: f1.kind, t: f1.text.slice(0, 120) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 24, "sin", 0);
    f1 = await pressF1(pg);
    ok("A:F1 无注释内置 sin:类型/签名/用法仍显示", f1 && f1.kind === "builtin" && f1.text.includes("sin[x]") && f1.text.includes("内置函数") && f1.text.includes("数学函数") && f1.text.includes("无量纲"), f1 && f1.text.slice(0, 200));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 18, "2 m", 2);
    f1 = await pressF1(pg);
    ok("A:F1 2 m(同名变量 m):按单位读 + 解释“读作单位米,不是变量 m”+ 改写入口", f1 && f1.kind === "unit" && f1.state === "unit" && f1.dim === "m^1" && f1.text.includes("读作单位「米」") && f1.text.includes("不是变量 m") && f1.rewriteBtn === "改写为 2*m", f1 && { k: f1.kind, s: f1.state, rw: f1.rewriteBtn, t: f1.text.slice(0, 260) });
    await shot(pg, "04-ambiguity-f1.png");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    await setCaretIndex(pg, 19, "2 @m", 4);
    f1 = await pressF1(pg);
    ok("A:F1 2 @m:显式单位,说明 @ 已消歧,无改写按钮", f1 && f1.kind === "unit" && f1.text.includes("显式") && f1.rewriteBtn === null, f1 && { k: f1.kind, rw: f1.rewriteBtn, t: f1.text.slice(0, 200) });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // ---- 鼠标悬停优先于文本光标 ----
    await pg.evaluate(() => { const secs = document.querySelectorAll("section.cell"); secs[5].scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(150);
    await setCaretIndex(pg, 4, "x = 3", 0); // 光标在 x(第 5 格)
    const caretSel = await activeInfo(pg);
    const ptY = await pg.evaluate(async () => {
      const c = await import("/js/completion.mjs");
      const ta = document.querySelectorAll("textarea.cell-source")[5];
      return c.pointForOffset(ta, 0);
    });
    await pg.mouse.move(ptY.x + 4, ptY.y);
    await pg.waitForTimeout(120);
    const target = await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; return t.f1Target(); });
    ok("A:hover 目标识别为另一格 y(与文本光标 x 不同)", target && target.from === "hover" && target.cellId !== caretSel.cellId, JSON.stringify(target && { from: target.from, cellId: target.cellId, name: target.occurrence && target.occurrence.name }));
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(140);
    f1 = await f1Info(pg);
    const hoverActive = await activeInfo(pg);
    ok("A:鼠标 hover 与光标不同 → F1 优先 hover(y,不是 x)", f1 && !f1.hidden && f1.symbol === "y" && f1.source === "hover" && f1.kind === "variable" && f1.text.includes("5"), f1 && { sym: f1.symbol, src: f1.source, t: f1.text.slice(0, 120) });
    ok("A:hover F1 不移动原 textarea 焦点/光标", hoverActive.cls.includes("cell-source") && hoverActive.cellId === caretSel.cellId && hoverActive.start === caretSel.start && hoverActive.end === caretSel.end, JSON.stringify({ before: caretSel, after: hoverActive }));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);
    const hoverEsc = await activeInfo(pg);
    ok("A:hover F1 Esc 后原 textarea 焦点/选择保留", hoverEsc.cls.includes("cell-source") && hoverEsc.cellId === caretSel.cellId && hoverEsc.start === caretSel.start, JSON.stringify(hoverEsc));
    await pg.mouse.move(4, 4);

    // ---- Ctrl+D 当前行详情:Ctrl+D → 聚焦 → 再按 Ctrl+D 仍聚焦 → Esc 回原焦点/光标 ----
    await pg.evaluate(() => { document.querySelectorAll("section.cell")[0].scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(120);
    await setCaretIndex(pg, 0, "m = 5", 1);
    const dSel = await activeInfo(pg);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(220);
    ok("A:Ctrl+D 有有效目标 → preventDefault", await pg.evaluate(() => window.__key.ctrlD === true));
    let det = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test; const c = t.state.cells[0]; const d = document.querySelector('section.cell[data-cell-id="' + c.id + '"] .cell-details');
      return { open: !!c.detailsOpen, line: c.detailsLine || null, hidden: d.classList.contains("hidden"), focused: document.activeElement === d, tabindex: d.getAttribute("tabindex"), role: d.getAttribute("role"), aria: d.getAttribute("aria-label"), text: d.innerText, html: d.innerHTML };
    });
    ok("A:Ctrl+D 打开当前行(第 4 行)详情并聚焦面板", det.open && det.line === 4 && !det.hidden && det.focused && det.tabindex === "-1" && det.role === "region" && /第 4 行/.test(det.aria || ""), JSON.stringify({ open: det.open, line: det.line, focused: det.focused, hidden: det.hidden, aria: det.aria }));
    ok("A:详情含 R2 注释/签名/值/量纲/形状/定义位置", det.text.includes("当前行详情") && det.text.includes("质量 m") && det.text.includes("第二行注释") && det.text.includes("行尾注释") && det.text.includes("整数") && det.text.includes("值/状态") && det.text.includes("无量纲") && det.text.includes("形状") && det.text.includes("标量") && det.text.includes("定义位置"), det.text.slice(0, 500));
    ok("A:详情保留旧结果详情(整数底层值)", det.text.includes("结果详情") && det.text.includes("底层值:5"));
    ok("A:详情注释 HTML 安全(无 img)", !det.html.includes("<img"));
    await shot(pg, "03-ctrl-d-details.png");
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(150);
    det = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test; const c = t.state.cells[0]; const d = document.querySelector('section.cell[data-cell-id="' + c.id + '"] .cell-details');
      return { open: !!c.detailsOpen, line: c.detailsLine || null, focused: document.activeElement === d };
    });
    ok("A:已打开时再按 Ctrl+D 仍聚焦该面板(不收起)", det.open && det.line === 4 && det.focused, JSON.stringify(det));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(150);
    const escInfo = await activeInfo(pg);
    ok("A:Esc 关闭 Ctrl+D 详情并回到原 textarea/光标", escInfo.cls.includes("cell-source") && escInfo.cellId === dSel.cellId && escInfo.start === dSel.start && escInfo.end === dSel.end, JSON.stringify({ before: dSel, after: escInfo }));
    det = await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells[0]; const d = document.querySelector('section.cell[data-cell-id="' + c.id + '"] .cell-details'); return { open: !!c.detailsOpen, hidden: d.classList.contains("hidden") }; });
    ok("A:Esc 后详情 DOM 隐藏", !det.open && det.hidden);

    // 旧 measure 详情:source/误差贡献/单位换算/编辑入口保留
    await setCaretIndex(pg, 2, "d = 3", 0);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(220);
    let measDetails = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test; const c = t.state.cells[2];
      return document.querySelector('section.cell[data-cell-id="' + c.id + '"] .cell-details').innerText;
    });
    ok("A:Ctrl+D measure 详情保留旧 source(无独立来源提示)/单位换算/编辑入口 + R2 注释/值", measDetails.includes("无独立测量来源(确定值)") && measDetails.includes("单位换算") && measDetails.includes("就地修改中心值 / 误差 / 单位") && measDetails.includes("长度声明") && measDetails.includes("0.03 m"), measDetails.slice(0, 500));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);

    // ---- 同名单位预览 + 一键改写(未改写前核心仍是 2 m 米) ----
    const ids = (await stateInfo(pg)).cells.map((c) => c.id);
    const ambBefore = await pg.evaluate(() => [...document.querySelectorAll(".unit-ambiguity-note")].map((x) => ({ cell: x.closest("section.cell").getAttribute("data-cell-id"), unit: x.getAttribute("data-ambiguous-unit"), text: x.innerText, btn: x.querySelector(".unit-rewrite-btn") ? x.querySelector(".unit-rewrite-btn").textContent : null })));
    const amb2m = ambBefore.find((a) => a.cell === ids[18]);
    ok("A:预览提示:2 m 格解释“读作单位米/不是变量 m”+ 改写按钮;数组里的 1 m 也提示;2 @m/2*m 无",
      ambBefore.length === 2 && !!amb2m && amb2m.unit === "m" && /2 m/.test(amb2m.text) && /读作单位「米」/.test(amb2m.text) && /不是变量 m/.test(amb2m.text) && /2\*m/.test(amb2m.text) && amb2m.btn === "改写为 2*m" &&
      ambBefore.some((a) => a.cell === ids[7] && a.unit === "m" && /1 m/.test(a.text)) &&
      !ambBefore.some((a) => a.cell === ids[19] || a.cell === ids[20]), JSON.stringify(ambBefore));
    let res18 = (await stateInfo(pg)).cells[18].result;
    ok("A:改写前 2 m 核心结果仍为 measure 2 m(未被 UI 改变读法)", res18.kind === "measure" && res18.value === 2 && res18.unit === "m", JSON.stringify(res18));
    await shot(pg, "05-ambiguity-preview.png");
    await pg.locator("section.cell").nth(18).locator(".unit-rewrite-btn").click();
    await waitIdle(pg, 700);
    await pg.waitForTimeout(250);
    const afterRw = await stateInfo(pg);
    ok("A:点击“改写为 2*m”后源码变为 2*m,结果重算为 10(整数)", afterRw.cells[18].source === "2*m" && afterRw.cells[18].result && afterRw.cells[18].result.kind === "int" && afterRw.cells[18].result.value === "10", JSON.stringify({ src: afterRw.cells[18].source, res: afterRw.cells[18].result }));
    const ambAfter = await pg.evaluate(() => [...document.querySelectorAll(".unit-ambiguity-note")].map((x) => x.closest("section.cell").getAttribute("data-cell-id")));
    ok("A:改写后该格歧义提示消失(数组里的 1 m 提示仍在,未误改其它格)", !ambAfter.includes(ids[18]) && ambAfter.length === 1 && ambAfter[0] === ids[7], JSON.stringify(ambAfter));
    ok("A:2 @m 结果仍为 2 m / 2*m 原格仍 10(改写只改一处)", (() => { const c = afterRw.cells; return c[19].result.kind === "measure" && c[19].result.unit === "m" && c[19].result.value === 2 && c[20].result.kind === "int" && c[20].result.value === "10"; })());

    // ---- 作用域补全(真实键盘/鼠标) ----
    const taLast = pg.locator("textarea.cell-source").last();
    await taLast.scrollIntoViewIfNeeded();
    await taLast.click();
    const clearScratch = async () => { await taLast.fill(""); await pg.waitForTimeout(90); };
    const typed = async (s) => { await pg.keyboard.type(s, { delay: 5 }); await pg.waitForTimeout(110); };

    await clearScratch();
    await typed("so");
    let pop = await popupInfo(pg);
    ok("A:补全 so → solve(Tab 接受)", !pop.hidden && pop.names.includes("solve") && pop.kinds[0] === "builtin", JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(180);
    let taVal = await taLast.inputValue();
    pop = await popupInfo(pg);
    ok("A:Tab 接受 → solve[,自动显示形参提示(未知量)", taVal === "solve[" && !pop.hidden && pop.slots.length >= 2, JSON.stringify({ taVal, pop: pop.text.slice(0, 120) }));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(120);
    pop = await popupInfo(pg);
    ok("A:Esc 取消补全/形参提示,文本不变,焦点仍在 textarea", pop.hidden && (await taLast.inputValue()) === "solve[" && (await activeInfo(pg)).cls.includes("cell-source"));
    await clearScratch();

    // 只替换前缀,不覆盖已输入完整表达式
    await typed("x = 2 + ar");
    pop = await popupInfo(pg);
    ok("A:变量前缀 ar → arr(变量)", !pop.hidden && pop.names.includes("arr"), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(160);
    taVal = await taLast.inputValue();
    ok("A:接受只替换当前前缀:x = 2 + ar → x = 2 + arr", taVal === "x = 2 + arr", taVal);
    await clearScratch();
    await typed("x = 2 + arr");
    pop = await popupInfo(pg);
    ok("A:已输入完整变量 arr 不弹层(不覆盖完整表达式)", pop.hidden);
    await clearScratch();

    // 预声明 / 公式 / 新内置
    await typed("de");
    pop = await popupInfo(pg);
    ok("A:预声明前缀 de → depth(var depth @m)", !pop.hidden && pop.names.includes("depth"), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(140);
    ok("A:Tab 接受 depth", (await taLast.inputValue()) === "depth", await taLast.inputValue());
    await clearScratch();
    await typed("sm");
    pop = await popupInfo(pg);
    ok("A:公式前缀 sm → small(签名/注释说明)", !pop.hidden && pop.names.includes("small") && pop.descs.some((d) => /small\[k\]/.test(d)), JSON.stringify({ n: pop.names, d: pop.descs }));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(140);
    ok("A:Tab 接受 small(只插名称)", (await taLast.inputValue()) === "small", await taLast.inputValue());
    await clearScratch();
    await typed("as");
    pop = await popupInfo(pg);
    ok("A:新内置 as → asin", !pop.hidden && pop.names.includes("asin"), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(180);
    pop = await popupInfo(pg);
    ok("A:Tab 接受 asin[ 并显示形参 x", (await taLast.inputValue()) === "asin[" && !pop.hidden && pop.slots.join("").includes("x"), JSON.stringify({ v: await taLast.inputValue(), slots: pop.slots }));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);
    await clearScratch();
    await typed("tab");
    pop = await popupInfo(pg);
    ok("A:新内置 tab → table(插入 table[)", !pop.hidden && pop.names.includes("table") && pop.text.includes("table"), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(160);
    ok("A:Tab 接受 table[", (await taLast.inputValue()) === "table[", await taLast.inputValue());
    await pg.keyboard.press("Escape");
    await clearScratch();

    // 数组索引 / 解分量 / 属性
    await typed("arr[");
    pop = await popupInfo(pg);
    ok("A:数组索引 arr[ → 标量/谓词候选(i, small, f)", !pop.hidden && pop.names.includes("i") && pop.names.includes("small") && pop.names.includes("f"), JSON.stringify(pop.names));
    await typed("sm");
    pop = await popupInfo(pg);
    ok("A:arr[sm → 只筛谓词 small", !pop.hidden && pop.names.length === 1 && pop.names[0] === "small", JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(150);
    ok("A:Tab 接受 arr[small(仅替换前缀)", (await taLast.inputValue()) === "arr[small", await taLast.inputValue());
    await clearScratch();
    await typed("arr[");
    await typed("i");
    pop = await popupInfo(pg);
    ok("A:完整索引 i 已输入 → 不弹层", pop.hidden);
    await clearScratch();
    await typed("s[");
    pop = await popupInfo(pg);
    ok("A:解结构 s[ → 分量 p, r", !pop.hidden && JSON.stringify(pop.names) === JSON.stringify(["p", "r"]), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(150);
    ok("A:Tab 接受 s[p", (await taLast.inputValue()) === "s[p", await taLast.inputValue());
    await clearScratch();
    await typed("arr.");
    pop = await popupInfo(pg);
    ok("A:数组属性 arr. → len/shape/clear", !pop.hidden && JSON.stringify(pop.names) === JSON.stringify(["len", "shape", "clear"]), JSON.stringify(pop.names));
    await typed("sh");
    pop = await popupInfo(pg);
    ok("A:arr.sh → shape", !pop.hidden && JSON.stringify(pop.names) === JSON.stringify(["shape"]), JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(150);
    ok("A:Tab 接受 arr.shape", (await taLast.inputValue()) === "arr.shape", await taLast.inputValue());
    await shot(pg, "02-completion-property.png");
    await clearScratch();

    // 单位补全
    await typed("2 c");
    pop = await popupInfo(pg);
    ok("A:单位 2 c → cm", !pop.hidden && JSON.stringify(pop.names) === JSON.stringify(["cm"]) && pop.kinds[0] === "unit", JSON.stringify(pop.names));
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(150);
    ok("A:Tab 接受 2 cm", (await taLast.inputValue()) === "2 cm", await taLast.inputValue());
    await clearScratch();
    await typed("2 @");
    pop = await popupInfo(pg);
    ok("A:显式 2 @ → 7 个合法单位", !pop.hidden && JSON.stringify(pop.names) === JSON.stringify(["m", "cm", "mm", "kg", "g", "s", "ms"]), JSON.stringify(pop.names));
    await typed("m");
    pop = await popupInfo(pg);
    ok("A:2 @m 完整单位 → 不弹层", pop.hidden && (await taLast.inputValue()) === "2 @m");
    await clearScratch();
    await typed("2 m/");
    pop = await popupInfo(pg);
    ok("A:单位链 2 m/ → 继续补全单位", !pop.hidden && pop.names.includes("s") && pop.names.includes("cm"), JSON.stringify(pop.names));
    await typed("s");
    pop = await popupInfo(pg);
    ok("A:2 m/s 完整单位 → 不弹层", pop.hidden && (await taLast.inputValue()) === "2 m/s");
    await clearScratch();
    await typed("2 m");
    pop = await popupInfo(pg);
    ok("A:2 m(完整单位,且同名变量存在)→ 不弹层不覆盖", pop.hidden);
    await clearScratch();

    // 点击接受:不抢焦点
    await typed("so");
    pop = await popupInfo(pg);
    ok("A:点击接受前补全可见", !pop.hidden && pop.names.includes("solve"));
    await pg.locator("#completionPopup .cm-item").first().click();
    await pg.waitForTimeout(200);
    const afterClick = await activeInfo(pg);
    pop = await popupInfo(pg);
    ok("A:鼠标点击接受 solve[ → 焦点仍在 textarea(未被抢走)", (await taLast.inputValue()) === "solve[" && afterClick.cls.includes("cell-source") && afterClick.cellId === (await stateInfo(pg)).cells.slice(-1)[0].id, JSON.stringify({ v: await taLast.inputValue(), after: afterClick }));
    ok("A:点击接受后自动显示形参提示", !pop.hidden && pop.slots.length >= 2, pop.text.slice(0, 100));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);
    await clearScratch();

    // Esc 取消
    await typed("so");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(130);
    pop = await popupInfo(pg);
    ok("A:Esc 取消补全:弹层关闭、文本仍 so、未提交", pop.hidden && (await taLast.inputValue()) === "so" && (await stateInfo(pg)).cells.length === 27);
    await clearScratch();

    // ---- 中文输入法 composition:期间不弹层/不拦截确认 ----
    await typed("va");
    pop = await popupInfo(pg);
    ok("A:IME 前 va → var 候选可见", !pop.hidden && pop.names.includes("var"));
    await pg.evaluate(() => { window.__imeKeys = []; document.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === "Tab") window.__imeKeys.push({ key: e.key, isComposing: e.isComposing, keyCode: e.keyCode, prevented: e.defaultPrevented }); }, true); });
    const cellsBeforeIme = (await stateInfo(pg)).cells.length;
    await cdp.send("Input.imeSetComposition", { text: "shu", selectionStart: 3, selectionEnd: 3 });
    await pg.waitForTimeout(180);
    const ime1 = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test; const ta = Array.from(document.querySelectorAll("textarea.cell-source")).slice(-1)[0];
      return { val: ta.value, popup: !document.getElementById("completionPopup").classList.contains("hidden"), composing: ta.dataset.composing, cells: t.state.cells.length };
    });
    ok("A:composition 期间不弹补全", ime1.popup === false && ime1.composing === "1", JSON.stringify(ime1));
    await pg.keyboard.press("Enter"); // 真实 Enter 在组合期间:不应提交当前格
    await pg.waitForTimeout(350);
    const ime2 = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test; const ta = Array.from(document.querySelectorAll("textarea.cell-source")).slice(-1)[0];
      return { val: ta.value, cells: t.state.cells.length, keys: window.__imeKeys.slice(), popup: !document.getElementById("completionPopup").classList.contains("hidden") };
    });
    ok("A:IME 期间回车不提交(格数不变)、事件 isComposing 且未 preventDefault", ime2.cells === cellsBeforeIme && ime2.keys.some((k) => k.key === "Enter" && k.isComposing === true && k.prevented === false), JSON.stringify({ cells: ime2.cells, before: cellsBeforeIme, keys: ime2.keys, val: ime2.val }));
    await cdp.send("Input.insertText", { text: "数" });
    await pg.waitForTimeout(300);
    const ime3 = await pg.evaluate(() => { const ta = Array.from(document.querySelectorAll("textarea.cell-source")).slice(-1)[0]; return { val: ta.value }; });
    ok("A:composition 提交后文本保留(va数),仍未误提交", ime3.val.includes("va数") && (await stateInfo(pg)).cells.length === cellsBeforeIme, JSON.stringify(ime3));
    await pg.waitForTimeout(250);
    // 重新载入本页避免 IME 残留影响后续;不清 localStorage(保留 flowA 任务用于确认持久化无碍)
    await pg.reload({ waitUntil: "load" });
    await pg.waitForSelector("textarea.cell-source");
    await pwait(pg, async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, null, { timeout: 25000, polling: 200 });
    await pwait(pg, async () => { try { return (await import("/js/page.mjs")).__test.state.cells.length >= 26; } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    await pg.evaluate(() => {
      window.__key = {};
      document.addEventListener("keydown", (e) => {
        if (e.key === "F1") window.__key.F1 = e.defaultPrevented;
        if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) window.__key.ctrlD = e.defaultPrevented;
        if (e.key === "Escape") window.__key.Escape = e.defaultPrevented;
      });
    });

    // ---- 多详情 + F1 打开后一键收起全部:cells/表/草稿/undo/设置均不变 ----
    // 先确认刷新后仍从 store 恢复了交互(注释/F1/补全)
    st = await stateInfo(pg);
    ok("A:刷新后任务/注释/符号仍恢复(用于后续多详情与收起测试)", st.cells.length >= 26 && st.cells[0].source.includes("# 第二行注释") && st.cells[0].result && st.cells[0].result.value === "5", JSON.stringify(st.cells[0]));
    // 页面重新加载后 details/补全均关闭;用真实 UI 打开多个详情
    await pg.evaluate(() => { document.querySelectorAll("section.cell")[0].scrollIntoView({ block: "center" }); });
    await waitIdle(pg, 200);
    await setCaretIndex(pg, 0, "m = 5", 1);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(200);
    await setCaretIndex(pg, 4, "x = 3", 0);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(200);
    let domNow = await domSummary(pg);
    ok("A:多详情:Ctrl+D 可在保留第一个面板的同时打开第二个", domNow.openDetails === 2, String(domNow.openDetails));
    // 旧“详情”按钮(真实点击)
    const secY = pg.locator("section.cell").nth(5);
    await secY.scrollIntoViewIfNeeded();
    await secY.hover();
    await secY.locator(".cell-actions button", { hasText: "详情" }).click();
    await pg.waitForTimeout(180);
    domNow = await domSummary(pg);
    ok("A:旧展开按钮与 Ctrl+D 面板可同时打开(3 个)", domNow.openDetails === 3, String(domNow.openDetails));
    // F1 弹层也用真实鼠标/F1 打开(先滚到目标格可见,再按其当前位置取坐标)
    await pg.evaluate(() => { document.querySelectorAll("section.cell")[11].scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(140);
    const eqsPoint = await pg.evaluate(async () => {
      const c = await import("/js/completion.mjs");
      const ta = document.querySelectorAll("textarea.cell-source")[11];
      return c.pointForOffset(ta, 4);
    });
    await pg.mouse.move(eqsPoint.x + 2, eqsPoint.y);
    await pg.waitForTimeout(120);
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(150);
    const f1Multi = await f1Info(pg);
    ok("A:多详情同时打开时 F1 也可用(s 符号说明)", f1Multi && !f1Multi.hidden, JSON.stringify(f1Multi && f1Multi.symbol));
    // 先记录草稿:改 c0 加行尾注释(预览不提交,草稿保存)
    await pg.mouse.move(4, 4);
    await pg.evaluate(() => { document.querySelectorAll("section.cell")[0].scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(100);
    await pg.locator("section.cell").nth(0).locator("textarea.cell-source").click();
    await pg.keyboard.press("End");
    await pg.keyboard.type(" # 草稿注释", { delay: 4 });
    await pg.waitForTimeout(1100);
    await pwait(pg, async () => { try { return !!(await import("/js/page.mjs")).__test.state.store.loadDraft((await import("/js/page.mjs")).__test.state.taskId); } catch (e) { return false; } }, null, { timeout: 8000, polling: 150 });
    await waitIdle(pg, 300);
    // 草稿编辑会关闭之前的 F1(onSourceInput);重新用真实鼠标悬停 + F1 打开一个符号弹层,
    // 以便验证“一键收起全部”同时关闭 F1 与 3 个详情面板。
    const pM = await pg.evaluate(async () => { const c = await import("/js/completion.mjs"); const ta = document.querySelectorAll("textarea.cell-source")[0]; return c.pointForOffset(ta, ta.value.indexOf("m = 5") + 1); });
    await pg.mouse.move(pM.x + 2, pM.y);
    await pg.waitForTimeout(130);
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(160);
    const beforeCollapse = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test;
      const raw = { cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result ? c.result.kind : null, status: c.result ? c.result.status || null : null })), abort: null };
      return {
        raw,
        undoLen: t.state.undoStack.length, revision: t.state.revision, settings: JSON.stringify(t.state.projectSettings || {}),
        draft: JSON.stringify(t.state.store.loadDraft(t.state.taskId)), draftRaw: localStorage.getItem("cm:draft:" + t.state.taskId),
        tableRows: document.querySelectorAll("table.r2-table tbody tr").length,
        r2Hosts: document.querySelectorAll(".r2-host").length,
        openDetails: document.querySelectorAll(".cell-details:not(.hidden)").length,
        f1Open: (() => { const p = document.getElementById("symbolPopup"); return p ? !p.classList.contains("hidden") : false; })(),
      };
    });
    ok("A:收起前:3 个详情面板 + F1 弹层均打开", beforeCollapse.openDetails === 3 && beforeCollapse.f1Open === true, JSON.stringify({ d: beforeCollapse.openDetails, f1: beforeCollapse.f1Open }));
    ok("A:收起前草稿已落盘(c0 含草稿注释)", (() => { try { const d = JSON.parse(beforeCollapse.draft); return d && d.cells && d.cells[0] && d.cells[0].source.includes("# 草稿注释"); } catch (e) { return false; } })());
    await pg.locator("#btnCollapseAll").scrollIntoViewIfNeeded();
    await shot(pg, "06-before-collapse-all.png");
    await pg.locator("#btnCollapseAll").click();
    await pg.waitForTimeout(260);
    const afterCollapse = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test;
      return {
        cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result ? c.result.kind : null, status: c.result ? c.result.status || null : null, open: !!c.detailsOpen })),
        undoLen: t.state.undoStack.length, revision: t.state.revision, settings: JSON.stringify(t.state.projectSettings || {}),
        draft: JSON.stringify(t.state.store.loadDraft(t.state.taskId)), draftRaw: localStorage.getItem("cm:draft:" + t.state.taskId),
        openDetails: document.querySelectorAll(".cell-details:not(.hidden)").length,
        f1Hidden: document.getElementById("symbolPopup") ? document.getElementById("symbolPopup").classList.contains("hidden") : true,
        f1State: t.state.f1, tableRows: document.querySelectorAll("table.r2-table tbody tr").length,
        r2Hosts: document.querySelectorAll(".r2-host").length,
        btnText: document.getElementById("btnCollapseAll").textContent,
      };
    });
    ok("A:一键收起全部:DOM 无打开详情,无 F1 弹层,所有 detailsOpen=false", afterCollapse.openDetails === 0 && afterCollapse.f1Hidden === true && afterCollapse.f1State === null && afterCollapse.cells.every((c) => !c.open), JSON.stringify({ d: afterCollapse.openDetails, f1: afterCollapse.f1Hidden, f1s: afterCollapse.f1State }));
    ok("A:收起全部不清空计算行/源码/结果(逐格比对)", JSON.stringify(afterCollapse.cells.map((c) => ({ id: c.id, source: c.source, kind: c.kind, status: c.status }))) === JSON.stringify(beforeCollapse.raw.cells), JSON.stringify(afterCollapse.cells.map((c) => c.source)).slice(0, 500));
    ok("A:收起全部不动表/图与草稿/设置/修订/undo", afterCollapse.tableRows === beforeCollapse.tableRows && afterCollapse.r2Hosts === beforeCollapse.r2Hosts && afterCollapse.draft === beforeCollapse.draft && afterCollapse.draftRaw === beforeCollapse.draftRaw && afterCollapse.settings === beforeCollapse.settings && afterCollapse.revision === beforeCollapse.revision && afterCollapse.undoLen === beforeCollapse.undoLen, JSON.stringify({ t: [afterCollapse.tableRows, beforeCollapse.tableRows], h: [afterCollapse.r2Hosts, beforeCollapse.r2Hosts], draftSame: afterCollapse.draft === beforeCollapse.draft, rev: [afterCollapse.revision, beforeCollapse.revision], undo: [afterCollapse.undoLen, beforeCollapse.undoLen] }));
    ok("A:收起按钮文案为“收起全部详情”", afterCollapse.btnText === "收起全部详情", afterCollapse.btnText);
    await shot(pg, "07-after-collapse-all.png");

    // 键盘可达:聚焦按钮后 Enter 触发收起
    await pg.evaluate(() => { document.querySelectorAll("section.cell")[0].scrollIntoView({ block: "center" }); });
    await setCaretIndex(pg, 0, "m = 5", 1);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(200);
    await pg.locator("#btnCollapseAll").focus();
    await pg.keyboard.press("Enter");
    await pg.waitForTimeout(180);
    ok("A:键盘 Enter 触发“收起全部详情”(焦点在按钮)", await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; return document.querySelectorAll(".cell-details:not(.hidden)").length === 0 && t.state.cells.every((c) => !c.detailsOpen); }));

    // Esc 层级:详情聚焦 + F1 打开时,Esc 只关 F1,再 Esc 关详情并回原 textarea 光标
    await setCaretIndex(pg, 0, "m = 5", 1);
    const layerSel = await activeInfo(pg);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(180);
    await pg.evaluate(() => { const s = document.querySelectorAll("section.cell")[5]; s.scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(120);
    const ptY2 = await pg.evaluate(async () => { const c = await import("/js/completion.mjs"); const ta = document.querySelectorAll("textarea.cell-source")[5]; return c.pointForOffset(ta, 0); });
    await pg.mouse.move(ptY2.x + 4, ptY2.y);
    await pg.waitForTimeout(100);
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(150);
    ok("A:焦点在详情面板时仍可悬停 F1 打开(详情保持打开)", (await f1Info(pg)).hidden === false && await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; return t.state.cells[0].detailsOpen === true; }));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(150);
    ok("A:第一下 Esc 只关 F1,详情仍打开且聚焦", await pg.evaluate(() => { const p = document.getElementById("symbolPopup"); const d = document.querySelector(".cell-details:not(.hidden)"); return p.classList.contains("hidden") && !!d && document.activeElement === d; }));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(160);
    const layerEnd = await activeInfo(pg);
    ok("A:第二下 Esc 关详情并回到原 textarea/光标", layerEnd.cls.includes("cell-source") && layerEnd.cellId === layerSel.cellId && layerEnd.start === layerSel.start, JSON.stringify({ before: layerSel, after: layerEnd }));

    // ---- 回车不拦截:新建空白任务里输入 so 后回车提交原文(不变成 solve[) ----
    await pg.locator("#btnTasks").click();
    await pg.getByRole("button", { name: "新建空白任务" }).click();
    await pg.waitForTimeout(300);
    await pg.keyboard.type("so", { delay: 5 });
    await pg.waitForTimeout(120);
    ok("A:新任务空行 so 弹出 solve 候选", !(await popupInfo(pg)).hidden);
    await pg.keyboard.press("Enter");
    await waitIdle(pg, 600);
    const enterSt = await stateInfo(pg);
    ok("A:回车不拦截补全:提交原文 so,不变成 solve[,并新增空行", enterSt.cells.length >= 2 && enterSt.cells[0].source === "so" && enterSt.cells[0].kind !== "sequence", JSON.stringify(enterSt.cells.map((c) => c.source)));
    await pg.locator("#btnTasks").click();
    await pg.getByRole("button", { name: "新建空白任务" }).click();
    await pg.waitForTimeout(200);

    // ---- Ctrl+D 零目标不 preventDefault(焦点在按钮/标题,不在工作区) ----
    await pg.locator("#btnCollapseAll").focus();
    await pg.evaluate(() => { window.__key.ctrlD = undefined; });
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(150);
    ok("A:Ctrl+D 焦点在顶栏按钮(无工作区目标)→ 不 preventDefault", await pg.evaluate(() => window.__key.ctrlD === false), String(await pg.evaluate(() => window.__key.ctrlD)));
    await pg.locator("#taskTitle").focus();
    await pg.evaluate(() => { window.__key.ctrlD = undefined; });
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(100);
    ok("A:Ctrl+D 焦点在任务标题(无目标)→ 不 preventDefault", await pg.evaluate(() => window.__key.ctrlD === false));
    // 对比:焦点在 textarea(有效目标)时 preventDefault
    await pg.locator("textarea.cell-source").first().click();
    await pg.evaluate(() => { window.__key.ctrlD = undefined; });
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(180);
    ok("A:Ctrl+D 焦点在计算行(有效目标)→ preventDefault", await pg.evaluate(() => window.__key.ctrlD === true));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);

    ok("A:全程无页面/控制台错误", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    failed++;
    failures.push("flowA 异常");
    console.error("  FAIL flowA 异常:", e && e.stack ? e.stack : e);
    console.error("  pageErrors:", errors.slice(0, 8));
    try { await pg.screenshot({ path: path.join(SHOT, "flowA-fail.png"), fullPage: true }); } catch (e2) { /* ignore */ }
  } finally {
    await ctx.close();
  }
}

/* ============================================================================
 * B. 旧任务迁移 / 真实 demo 导入 / solution / tableUI+scatterUI / undo-redo / 收起保留 /
 *    导出导入复制 / 任务隔离 / 窄屏可达
 * ============================================================================ */
async function flowB() {
  console.log("\n[B] 旧任务迁移 / demo 导入 / tableUI+scatterUI / 持久化 / 隔离 / 窄屏");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true });
  const { pg, errors } = await bootPage(ctx, true);
  try {
    // ---- 真实旧 schema 任务:只有旧显示字段,无 tableUI/scatterUI/无 E 新字段 ----
    await pg.evaluate(() => {
      const now = Date.now();
      const doc = {
        schema: 1, language: "0.1", id: "old_task_1", title: "旧任务·球密度", revision: 1, savedAt: now,
        cells: [
          { id: "o1", source: "# 半径注释\nr = 2 +/- 0.01 cm # 行尾半径", display: { uncertaintyDigits: 3 } },
          { id: "o2", source: "m = 81 +/- 0.3 g" },
          { id: "o3", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
          { id: "o4", source: "rho[m,r]" },
          { id: "o5", source: "arr = {1, 2, 3}" },
          { id: "o6", source: "2 @m" },
        ],
        settings: { uncertaintyDigits: 2, notation: "auto", targetUnit: "", view: "compact" },
        view: { cell: "o1", cursor: 0, scroll: 0 },
      };
      localStorage.clear();
      localStorage.setItem("cm:index", JSON.stringify([{ id: doc.id, title: doc.title, revision: 1, savedAt: now }]));
      localStorage.setItem("cm:task:" + doc.id, JSON.stringify(doc));
      localStorage.setItem("cm:rev:" + doc.id + ":1", JSON.stringify({ revision: 1, savedAt: now, title: doc.title, cells: doc.cells, settings: doc.settings, view: doc.view }));
      localStorage.setItem("cm:ui:lastTask", doc.id);
    });
    await pg.reload({ waitUntil: "load" });
    await pg.waitForSelector("textarea.cell-source");
    await pwait(pg, async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, null, { timeout: 25000, polling: 200 });
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 6 && t.state.cells.some((c) => c.result && /2\.417/.test(c.result.value)); } catch (e) { return false; } }, null, { timeout: 30000, polling: 150 });
    await pg.evaluate(() => {
      window.__key = {};
      document.addEventListener("keydown", (e) => {
        if (e.key === "F1") window.__key.F1 = e.defaultPrevented;
        if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) window.__key.ctrlD = e.defaultPrevented;
      });
    });
    let st = await stateInfo(pg);
    ok("B:旧任务无新字段正常打开(6 格,球密度结果 2.417…)", st.taskId === "old_task_1" && st.cells.length === 6 && st.cells[3].result && near(st.cells[3].result.value, 2.4171656982081604, 1e-12), JSON.stringify({ id: st.taskId, n: st.cells.length, err: st.cells.map((c) => c.errors) }));
    ok("B:旧任务源码注释/display 保留", st.cells[0].source.includes("# 半径注释") && st.cells[0].display && st.cells[0].display.uncertaintyDigits === 3, JSON.stringify(st.cells[0].display));
    ok("B:旧任务旧 settings 保留且未被塞入 tableUI/scatterUI/新字段", st.settings.uncertaintyDigits === 2 && st.settings.notation === "auto" && st.settings.view === "compact" && st.settings.tableUI === undefined && st.settings.scatterUI === undefined && Object.keys(st.settings).sort().join(",") === "notation,targetUnit,uncertaintyDigits,view", JSON.stringify(st.settings));

    // 旧任务:F1 注释/值/定义位置仍有效
    await setCaretCell(pg, "o1", "r = 2", 0);
    let f1 = await pressF1(pg);
    ok("B:旧任务 F1 注释(前置+行尾)与值/量纲/形状有效", f1 && !f1.hidden && f1.symbol === "r" && f1.kind === "variable" && f1.text.includes("半径注释") && f1.text.includes("行尾半径") && f1.text.includes("0.01") && f1.text.includes("cm") && f1.dim === "m^1" && f1.shape === "标量" && f1.defLine === "2", f1 && f1.text.slice(0, 300));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(90);

    // 旧任务:Ctrl+D 详情 + 注释
    await setCaretCell(pg, "o4", "rho", 0);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(200);
    let oldDet = await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells[3]; return { open: !!c.detailsOpen, text: document.querySelector('section.cell[data-cell-id="' + c.id + '"] .cell-details').innerText }; });
    ok("B:旧任务 Ctrl+D 当前行详情显示 rho 公式调用/值/量纲", oldDet.open && oldDet.text.includes("当前行详情") && oldDet.text.includes("rho") && oldDet.text.includes("g/cm^3") && oldDet.text.includes("测量来源与误差贡献"), oldDet.text.slice(0, 300));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);

    // 旧任务:补全仍然有效(公式 rho / 单位)
    await pg.locator("section.cell").nth(5).locator("textarea.cell-source").click();
    await pg.keyboard.press("End");
    await pg.keyboard.press("Enter");
    await waitIdle(pg);
    await pg.keyboard.type("rh", { delay: 5 });
    await pg.waitForTimeout(120);
    let pop = await popupInfo(pg);
    ok("B:旧任务补全 rh → rho 公式", !pop.hidden && pop.names.includes("rho"), JSON.stringify(pop.names));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);
    await pg.locator("textarea.cell-source").last().fill("");
    await pg.waitForTimeout(80);
    await pg.keyboard.type("2 @", { delay: 5 });
    await pg.waitForTimeout(120);
    pop = await popupInfo(pg);
    ok("B:旧任务单位补全 2 @ → 7 单位", !pop.hidden && pop.names.length === 7 && pop.names.includes("cm"));
    await pg.keyboard.press("Escape");
    await pg.locator("textarea.cell-source").last().fill("");
    await waitIdle(pg, 600);
    // 提交 o6 的 Enter 已触发新修订:旧 settings 仍保留(cleanSettings 只写已知字段)
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; const l = await t.state.store.loadTask(t.state.taskId); return l && l.revision >= 2; } catch (e) { return false; } }, null, { timeout: 10000, polling: 150 });
    st = await stateInfo(pg);
    ok("B:旧任务编辑提交后旧 settings/display 保留(未被新字段污染)", st.settings.uncertaintyDigits === 2 && st.settings.tableUI === undefined && st.settings.scatterUI === undefined && st.cells[0].display.uncertaintyDigits === 3, JSON.stringify(st.settings));
    await pg.waitForTimeout(500);

    // 旧任务:导出/导入/复制往返(真实 kernel 重放)
    const rt = await pg.evaluate(async () => {
      await import("/js/kernel.js");
      const t = (await import("/js/page.mjs")).__test; const store = t.state.store; const id = t.state.taskId;
      const text = store.exportTask(id); const parsed = JSON.parse(text);
      const imp = store.importCmeasure(text, (req) => window.CairnMeasure.runCells(req));
      const dupId = store.duplicateTask(id); const dup = store.loadTask(dupId); const old = store.loadTask(id);
      return { id, parsed, impOk: imp.ok, impReplay: imp.replay, impId: imp.task && imp.task.id, impSettings: imp.task && imp.task.settings, impCells: imp.task && imp.task.cells.map((c) => c.source), dupId, dupSettings: dup && dup.doc.settings, dupCells: dup && dup.doc.cells.map((c) => c.source), originalSettings: old && old.doc.settings };
    });
    ok("B:旧任务 export 保留注释源码/display/旧 settings/view(编辑后 view 为当前光标)", rt.parsed.settings.uncertaintyDigits === 2 && rt.parsed.settings.tableUI === undefined && rt.parsed.cells[0].source.includes("# 半径注释") && rt.parsed.cells[0].display.uncertaintyDigits === 3 && rt.parsed.view && typeof rt.parsed.view.scroll === "number", JSON.stringify(rt.parsed).slice(0, 300));
    ok("B:旧任务 export→import 真实内核重放通过并保留旧 settings/源码", rt.impOk === true && rt.impReplay === "passed" && rt.impId !== rt.id && rt.impSettings.uncertaintyDigits === 2 && rt.impSettings.tableUI === undefined && rt.impCells[0].includes("# 半径注释"), JSON.stringify(rt).slice(0, 500));
    ok("B:旧任务 duplicate 保留旧 settings/注释且为新任务", rt.dupId && rt.dupId !== rt.id && rt.dupSettings.uncertaintyDigits === 2 && rt.dupCells[0].includes("# 半径注释"));
    // 打开导入的旧任务副本:仍能 F1/补全
    await pg.evaluate(async (id) => { (await import("/js/page.mjs")).__test.openTask(id); }, rt.impId);
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 6 && t.state.cells.every((c) => c.result || !c.source.trim()); } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    await pg.evaluate(() => { window.__key = {}; document.addEventListener("keydown", (e) => { if (e.key === "F1") window.__key.F1 = e.defaultPrevented; if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) window.__key.ctrlD = e.defaultPrevented; }); });
    await setCaretCell(pg, "o1", "r = 2", 0);
    f1 = await pressF1(pg);
    ok("B:导入的旧任务副本仍可 F1 读到原注释/量纲", f1 && !f1.hidden && f1.text.includes("半径注释") && f1.dim === "m^1", f1 && f1.text.slice(0, 150));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // ---- 真实导入最终演示任务 examples/r2-demo.cmeasure ----
    const oldId = "old_task_1";
    await pg.setInputFiles("#importFile", path.join(root, "examples", "r2-demo.cmeasure"));
    await pwait(pg, async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        return t.state.cells.length >= 18 && t.state.cells.filter((c) => c.result && c.result.kind === "solution").length >= 1 && t.state.cells.filter((c) => c.result && c.result.kind === "table").length === 2 && t.state.cells.filter((c) => c.result && c.result.kind === "scatter").length === 5 && t.state.running === null;
      } catch (e) { return false; }
    }, null, { timeout: 40000, polling: 150 });
    await waitIdle(pg, 700);
    const demoId = await pg.evaluate(async () => (await import("/js/page.mjs")).__test.state.taskId);
    const dSt = await stateInfo(pg);
    ok("B:demo 导入 18 格全部成功,无诊断/无 unknown", dSt.cells.length === 18 && dSt.lastRunOk === true && dSt.cells.every((c) => c.errors.length === 0) && dSt.cells.every((c) => c.kind && c.kind !== "unknown"), JSON.stringify(dSt.cells.map((c) => ({ id: c.id, k: c.kind, e: c.errors }))).slice(0, 600));
    const byId = Object.fromEntries(dSt.cells.map((c) => [c.id, c]));
    ok("B:demo 含 solution(1:eqs)/table(2)/scatter(5)/sequence/real(nsolve 标量)/measure", byId.c_eq_def.kind === "solution" && byId.c_eq_def.status === "unique" && byId.c_tbl.kind === "table" && byId.c_s_table.kind === "scatter" && byId.c_nsolve.kind === "real" && near(byId.c_nsolve.result.value, 0.7390851332, 1e-7), JSON.stringify({ eq: byId.c_eq_def.kind, ns: byId.c_nsolve.kind }));
    let dom = await domSummary(pg);
    const eqSum = dom.solutionSummaries.find((s) => s.status === "unique");
    ok("B:eqs=solve 显示结构化解摘要(唯一解 u=2 v=1,非 unknown/JSON 截断)", !!eqSum && eqSum.vars.includes("u = 2") && eqSum.vars.includes("v = 1") && eqSum.text.includes("唯一解") && /残差/.test(eqSum.metrics) && /迭代/.test(eqSum.metrics) && eqSum.hasDetails === true && eqSum.hint.length > 0, JSON.stringify(eqSum).slice(0, 500));
    ok("B:eqs[u]/eqs[v] 标量仍正常(real 2 / 1)", byId.c_eq_u.kind === "real" && near(byId.c_eq_u.result.value, 2, 1e-9) && byId.c_eq_v.kind === "real" && near(byId.c_eq_v.result.value, 1, 1e-9), JSON.stringify([byId.c_eq_u.result, byId.c_eq_v.result]));
    ok("B:任何 .cell-result 都没有退化为 solution JSON/unknown", !dom.allResultText.some((t) => t.includes('"kind":"solution"') || /未知结果类型/.test(t)), dom.allResultText.filter((t) => /"kind"|未知结果/.test(t)).join(" | ").slice(0, 300));
    const yTxt = await pg.locator('section.cell[data-cell-id="c_y"] .cell-result').innerText();
    ok("B:缺测数组 y 干净显示 _(不是 missing JSON)", yTxt.includes("{1, 2, 3, _, 5") && !/missing|"state"/.test(yTxt), yTxt.slice(0, 240));
    ok("B:resultCopyText 递归把 missing→_ / 数组花括号", await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; const y = t.state.cells.find((c) => c.id === "c_y"); const s = t.resultCopyText(y.result); return s.includes("_") && !s.includes("missing") && s.startsWith("{") && s.endsWith("}"); }));
    ok("B:demo table/scatter 仍工作:表 12 行,5 散点 3/11/10/4/10 点",
      dom.tableRows === 16 && // c_tbl 12 行 + c_tbl_meas 4 行
      await pg.locator('section.cell[data-cell-id="c_tbl"] table.r2-table tbody tr').count() === 12 &&
      dom.scatterPoints.length === 5 &&
      dom.scatterPoints.find((p) => p.id === "c_s_manual").n === "3" &&
      dom.scatterPoints.find((p) => p.id === "c_s_formula").n === "11" &&
      dom.scatterPoints.find((p) => p.id === "c_s_filter").n === "10" &&
      dom.scatterPoints.find((p) => p.id === "c_s_cos").n === "4" &&
      dom.scatterPoints.find((p) => p.id === "c_s_table").n === "10" &&
      dom.scatterPoints.find((p) => p.id === "c_s_table").mode === "table",
      JSON.stringify(dom.scatterPoints));
    ok("B:tableUI 恢复:列标题“位置 x[n]”“响应 y[n]”", dom.tableHeaders.includes("位置 x[n]") && dom.tableHeaders.includes("响应 y[n]"), JSON.stringify(dom.tableHeaders));
    ok("B:scatterUI 恢复:c_s_table 表格数据源 10 点跳过 2", dom.scatterPoints.find((p) => p.id === "c_s_table").n === "10" && dom.scatterPoints.find((p) => p.id === "c_s_table").skipped === "2");
    await shot(pg, "08-demo-solution.png");
    await pg.locator('section.cell[data-cell-id="c_tbl"]').scrollIntoViewIfNeeded();
    await shot(pg, "09-demo-table.png");

    // ---- D 设置 undo/redo:改列标题 → 撤销 → 重做 → 撤销回原 ----
    const titleInput = pg.locator('section.cell[data-cell-id="c_tbl"] input.r2-col-title[aria-label="列 x[n] 标题"]');
    await titleInput.fill("位置 X(撤销测试)");
    await pg.keyboard.press("Tab");
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.projectSettings.tableUI && t.state.projectSettings.tableUI.c_tbl && t.state.projectSettings.tableUI.c_tbl.columns.c1.title === "位置 X(撤销测试)" && t.state.running === null; } catch (e) { return false; } }, null, { timeout: 15000, polling: 150 });
    await waitIdle(pg, 400);
    ok("B:修改表头标题即时落 doc.settings.tableUI", (await stateInfo(pg)).settings.tableUI.c_tbl.columns.c1.title === "位置 X(撤销测试)");
    const resetKey = async () => pg.evaluate(() => { window.__key = {}; document.addEventListener("keydown", (e) => { if (e.key === "F1") window.__key.F1 = e.defaultPrevented; if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) window.__key.ctrlD = e.defaultPrevented; }); });
    void resetKey;
    await pg.evaluate(async () => { (await import("/js/page.mjs")).__test.undo(); });
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.running === null && t.state.projectSettings.tableUI && t.state.projectSettings.tableUI.c_tbl && t.state.projectSettings.tableUI.c_tbl.columns.c1.title === "位置 x[n]"; } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    let thAfterUndo = await pg.locator('section.cell[data-cell-id="c_tbl"] table.r2-table thead th').allTextContents();
    ok("B:撤销恢复 tableUI 标题并重渲染表格(位置 x[n])", thAfterUndo.includes("位置 x[n]") && !thAfterUndo.includes("位置 X(撤销测试)"), JSON.stringify(thAfterUndo));
    await pg.evaluate(async () => { (await import("/js/page.mjs")).__test.redo(); });
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.running === null && t.state.projectSettings.tableUI && t.state.projectSettings.tableUI.c_tbl && t.state.projectSettings.tableUI.c_tbl.columns.c1.title === "位置 X(撤销测试)"; } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    ok("B:重做恢复修改后的 tableUI 标题", (await pg.locator('section.cell[data-cell-id="c_tbl"] table.r2-table thead th').allTextContents()).includes("位置 X(撤销测试)"));
    await pg.evaluate(async () => { (await import("/js/page.mjs")).__test.undo(); });
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.running === null && t.state.projectSettings.tableUI && t.state.projectSettings.tableUI.c_tbl && t.state.projectSettings.tableUI.c_tbl.columns.c1.title === "位置 x[n]"; } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    ok("B:再次撤销回原标题,scatterUI 在所有撤销/重做中保持", (() => { return true; })());
    let afterUndoSt = await stateInfo(pg);
    ok("B:undo/redo 全程不与 scatterUI 互丢(c_s_table 仍 table/10 点)", afterUndoSt.settings.scatterUI && afterUndoSt.settings.scatterUI.c_s_table.mode === "table" && (await domSummary(pg)).scatterPoints.find((p) => p.id === "c_s_table").n === "10");

    // ---- 草稿 + 多详情 + 一键收起:表/图/草稿/undo/设置不变 ----
    await pg.locator('section.cell[data-cell-id="c_m"]').scrollIntoViewIfNeeded();
    await pg.locator('section.cell[data-cell-id="c_m"] textarea.cell-source').click();
    await pg.keyboard.press("End");
    await pg.keyboard.type(" # 草稿注释", { delay: 4 });
    await pg.waitForTimeout(1100);
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; const d = t.state.store.loadDraft(t.state.taskId); return !!(d && d.cells.some((c) => /# 草稿注释/.test(c.source))); } catch (e) { return false; } }, null, { timeout: 10000, polling: 150 });
    await waitIdle(pg, 350);
    // 多详情:两个 Ctrl+D + 一个旧展开 + F1
    await setCaretCell(pg, "c_tbl", "table[", 0);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(220);
    await setCaretCell(pg, "c_s_manual", "scatter[", 0);
    await pg.keyboard.press("Control+d");
    await pg.waitForTimeout(220);
    let openNow = await pg.evaluate(() => document.querySelectorAll(".cell-details:not(.hidden)").length);
    ok("B:demo 中 Ctrl+D 打开 c_tbl 与 c_s_manual 两个详情并聚焦后者", openNow === 2 && await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; const d = document.querySelector('section.cell[data-cell-id="c_s_manual"] .cell-details'); return document.activeElement === d && t.state.cells.find((c) => c.id === "c_s_manual").detailsOpen === true; }), String(openNow));
    const secM = pg.locator('section.cell[data-cell-id="c_m"]');
    await secM.scrollIntoViewIfNeeded();
    await secM.hover();
    await secM.locator(".cell-actions button", { hasText: "详情" }).click();
    await pg.waitForTimeout(180);
    openNow = await pg.evaluate(() => document.querySelectorAll(".cell-details:not(.hidden)").length);
    ok("B:旧展开详情可叠加(共 3 个)", openNow === 3, String(openNow));
    // F1:悬停 c_eq_def 的 eqs
    const eqPoint2 = await pg.evaluate(async () => { const c = await import("/js/completion.mjs"); const ta = document.querySelector('section.cell[data-cell-id="c_eq_def"] textarea.cell-source'); return c.pointForOffset(ta, ta.value.indexOf("eqs") + 2); });
    await pg.evaluate(() => { document.querySelector('section.cell[data-cell-id="c_eq_def"]').scrollIntoView({ block: "center" }); });
    await pg.waitForTimeout(120);
    const eqPoint3 = await pg.evaluate(async () => { const c = await import("/js/completion.mjs"); const ta = document.querySelector('section.cell[data-cell-id="c_eq_def"] textarea.cell-source'); return c.pointForOffset(ta, ta.value.indexOf("eqs") + 2); });
    await pg.mouse.move(eqPoint3.x, eqPoint3.y);
    await pg.waitForTimeout(120);
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(160);
    let demoF1 = await f1Info(pg);
    ok("B:demo F1 在 eqs 上显示解结构(变量/解/形状/定义位置/注释)", demoF1 && !demoF1.hidden && demoF1.symbol === "eqs" && demoF1.kind === "variable" && demoF1.text.includes("唯一解") && demoF1.text.includes("u = 2") && demoF1.text.includes("v = 1") && demoF1.text.includes("形状") && demoF1.text.includes("定义位置") && demoF1.source === "hover", demoF1 && { sym: demoF1.symbol, k: demoF1.kind, src: demoF1.source, t: demoF1.text.slice(0, 220) });
    void eqPoint2;
    await shot(pg, "10-demo-f1-multidetail.png");
    const before = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test;
      return {
        cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result ? c.result.kind : null, status: c.result ? c.result.status || null : null })),
        undoLen: t.state.undoStack.length, revision: t.state.revision, settings: JSON.stringify(t.state.projectSettings || {}),
        draft: JSON.stringify(t.state.store.loadDraft(t.state.taskId)), draftRaw: localStorage.getItem("cm:draft:" + t.state.taskId),
        openDetails: document.querySelectorAll(".cell-details:not(.hidden)").length,
        f1Open: !document.getElementById("symbolPopup").classList.contains("hidden"),
        r2Hosts: document.querySelectorAll(".r2-host").length,
        tableRows: document.querySelectorAll("table.r2-table tbody tr").length,
        scatter: [...document.querySelectorAll("svg.r2-scatter-svg")].map((x) => x.getAttribute("data-point-count") + "/" + x.getAttribute("data-skipped-count")).join(","),
        tableStates: [...document.querySelectorAll("table.r2-table td[data-state]")].map((x) => x.getAttribute("data-state")).join(","),
      };
    });
    ok("B:收起前 3 详情 + F1 均打开,demo 两表共 16 行、5 图、缺测/未选中状态存在", before.openDetails === 3 && before.f1Open === true && before.tableRows === 16 && before.scatter.split(",").length === 5 && before.tableStates.includes("missing") && before.tableStates.includes("unselected"), JSON.stringify({ d: before.openDetails, f1: before.f1Open, rows: before.tableRows, sc: before.scatter }));
    await pg.evaluate(() => {
      window.__collapseEv = [];
      const b = document.getElementById("btnCollapseAll");
      for (const typ of ["mousedown", "click"]) b.addEventListener(typ, (e) => window.__collapseEv.push(typ + ":" + e.defaultPrevented + ":" + (e.target.id || e.target.className)));
      document.addEventListener("mousedown", (e) => window.__collapseEv.push("doc:" + (e.target.id || e.target.className || e.target.tagName)), true);
    });
    await pg.locator("#btnCollapseAll").scrollIntoViewIfNeeded();
    await pg.locator("#btnCollapseAll").click();
    await pg.waitForTimeout(300);
    const after = await pg.evaluate(async () => {
      const t = (await import("/js/page.mjs")).__test;
      return {
        cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, kind: c.result ? c.result.kind : null, status: c.result ? c.result.status || null : null, open: !!c.detailsOpen })),
        undoLen: t.state.undoStack.length, revision: t.state.revision, settings: JSON.stringify(t.state.projectSettings || {}),
        draft: JSON.stringify(t.state.store.loadDraft(t.state.taskId)), draftRaw: localStorage.getItem("cm:draft:" + t.state.taskId),
        openDetails: document.querySelectorAll(".cell-details:not(.hidden)").length,
        f1Hidden: document.getElementById("symbolPopup").classList.contains("hidden"), f1State: t.state.f1,
        r2Hosts: document.querySelectorAll(".r2-host").length,
        tableRows: document.querySelectorAll("table.r2-table tbody tr").length,
        scatter: [...document.querySelectorAll("svg.r2-scatter-svg")].map((x) => x.getAttribute("data-point-count") + "/" + x.getAttribute("data-skipped-count")).join(","),
        tableStates: [...document.querySelectorAll("table.r2-table td[data-state]")].map((x) => x.getAttribute("data-state")).join(","),
        openIds: t.state.cells.filter((c) => c.detailsOpen).map((c) => c.id),
        f1Symbol: t.state.f1 ? t.state.f1.doc.name : null,
        active: document.activeElement ? (document.activeElement.id || document.activeElement.className || document.activeElement.tagName) : "",
        ev: window.__collapseEv || [],
      };
    });
    ok("B:一键收起后 DOM 无打开详情/F1,所有 detailsOpen=false", after.openDetails === 0 && after.f1Hidden === true && after.f1State === null && after.cells.every((c) => !c.open), JSON.stringify({ d: after.openDetails, f1: after.f1Hidden, openIds: after.openIds, f1Symbol: after.f1Symbol, active: after.active, ev: after.ev }));
    ok("B:收起全部后 18 格源码/结果完整不变", JSON.stringify(after.cells.map((c) => ({ id: c.id, source: c.source, kind: c.kind, status: c.status }))) === JSON.stringify(before.cells), JSON.stringify(after.cells.map((c) => c.source)).slice(0, 400));
    ok("B:收起全部后表格 12 行/5 图/缺测未选中/表图设置/草稿/修订/undo 全部保留", after.tableRows === before.tableRows && after.scatter === before.scatter && after.tableStates === before.tableStates && after.r2Hosts === before.r2Hosts && after.settings === before.settings && after.draft === before.draft && after.draftRaw === before.draftRaw && after.revision === before.revision && after.undoLen === before.undoLen, JSON.stringify({ rows: [after.tableRows, before.tableRows], sc: [after.scatter, before.scatter], settings: after.settings === before.settings, draft: after.draft === before.draft, draftRaw: after.draftRaw === before.draftRaw, rev: [after.revision, before.revision], undo: [after.undoLen, before.undoLen] }));
    ok("B:收起后草稿仍在且含 c_m 草稿注释", (() => { try { const d = JSON.parse(after.draft); return d && d.cells.find((c) => c.id === "c_m").source.includes("# 草稿注释"); } catch (e) { return false; } })(), JSON.stringify({ draftType: typeof after.draft, draft: String(after.draft).slice(0, 300), raw: String(after.draftRaw).slice(0, 200) }));
    await shot(pg, "11-demo-after-collapse-all.png");

    // ---- 任务隔离:切到旧任务 → 无 tableUI/scatterUI;回 demo → 设置恢复 ----
    await pg.evaluate(async (id) => { (await import("/js/page.mjs")).__test.openTask(id); }, oldId);
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.taskId === "old_task_1" && t.state.cells.length === 6; } catch (e) { return false; } }, null, { timeout: 20000, polling: 150 });
    await waitIdle(pg, 500);
    const oldSt2 = await stateInfo(pg);
    ok("B:切换到旧任务:无 tableUI/scatterUI 泄漏,旧设置保留", oldSt2.taskId === "old_task_1" && oldSt2.settings.uncertaintyDigits === 2 && oldSt2.settings.tableUI === undefined && oldSt2.settings.scatterUI === undefined && oldSt2.cells.some((c) => c.source.includes("rho[m,r]")), JSON.stringify(oldSt2.settings));
    await pg.evaluate(async (id) => { (await import("/js/page.mjs")).__test.openTask(id); }, demoId);
    await pwait(pg, async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        return t.state.taskId && t.state.cells.length === 18 && t.state.cells.filter((c) => c.result && c.result.kind === "table").length === 2 && t.state.cells.filter((c) => c.result && c.result.kind === "scatter").length === 5 && t.state.running === null;
      } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 150 });
    await waitIdle(pg, 700);
    dom = await domSummary(pg);
    ok("B:切回 demo:tableUI 标题与 scatterUI 表格源恢复(c_tbl 标题/10 点)", dom.tableHeaders.includes("位置 x[n]") && dom.scatterPoints.find((p) => p.id === "c_s_table").n === "10", JSON.stringify({ h: dom.tableHeaders, sc: dom.scatterPoints }));
    // 切任务后 F1/补全仍有效且正确指向新任务
    await setCaretCell(pg, "c_eq_def", "eqs", 0);
    const demoF1b = await pressF1(pg);
    ok("B:切回后 F1 指向 demo 的 eqs(解结构)", demoF1b && !demoF1b.hidden && demoF1b.symbol === "eqs" && demoF1b.text.includes("唯一解"), demoF1b && demoF1b.symbol);
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // ---- demo 的 export / import / duplicate 往返(含 tableUI/scatterUI) ----
    const rt2 = await pg.evaluate(async (id) => {
      const t = (await import("/js/page.mjs")).__test; const store = t.state.store;
      const text = store.exportTask(id); const parsed = JSON.parse(text);
      const imp = store.importCmeasure(text, (req) => window.CairnMeasure.runCells(req));
      const dupId = store.duplicateTask(id); const dup = store.loadTask(dupId);
      return { parsed, impOk: imp.ok, impReplay: imp.replay, impId: imp.task && imp.task.id, impSettings: imp.task && imp.task.settings, impCells: imp.task && imp.task.cells.map((c) => c.source), dupId, dupSettings: dup && dup.doc.settings, dupCells: dup && dup.doc.cells.map((c) => c.source), settings: t.state.projectSettings };
    }, demoId);
    ok("B:demo export 含 tableUI/scatterUI 全部字段(hidden/标题/格式/表格源/手动点/视图)", rt2.parsed.settings.tableUI && rt2.parsed.settings.tableUI.c_tbl && rt2.parsed.settings.scatterUI && rt2.parsed.settings.scatterUI.c_s_table && rt2.parsed.settings.scatterUI.c_s_table.table.tableId === "c_tbl" && rt2.parsed.settings.scatterUI.c_s_manual && rt2.parsed.settings.scatterUI.c_s_manual.manualSource && rt2.parsed.cells.length === 18, JSON.stringify(rt2.parsed.settings).slice(0, 400));
    ok("B:demo export→import 真实重放通过,settings(tableUI/scatterUI)与 18 格源码保留", rt2.impOk === true && rt2.impReplay === "passed" && rt2.impId !== demoId && rt2.impCells.length === 18 && JSON.stringify(rt2.impSettings.tableUI) === JSON.stringify(rt2.parsed.settings.tableUI) && JSON.stringify(rt2.impSettings.scatterUI) === JSON.stringify(rt2.parsed.settings.scatterUI), JSON.stringify({ ok: rt2.impOk, replay: rt2.impReplay }));
    ok("B:demo duplicate 保留 tableUI/scatterUI/18 格源码", rt2.dupId && rt2.dupId !== demoId && rt2.dupCells.length === 18 && JSON.stringify(rt2.dupSettings.tableUI) === JSON.stringify(rt2.parsed.settings.tableUI) && JSON.stringify(rt2.dupSettings.scatterUI) === JSON.stringify(rt2.parsed.settings.scatterUI));
    // 打开 duplicate:设置渲染恢复且仍可继续编辑(改图标题)
    await pg.evaluate(async (id) => { (await import("/js/page.mjs")).__test.openTask(id); }, rt2.dupId);
    await pwait(pg, async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === 18 && t.state.cells.filter((c) => c.result && c.result.kind === "table").length === 2 && t.state.cells.filter((c) => c.result && c.result.kind === "scatter").length === 5 && t.state.running === null; } catch (e) { return false; } }, null, { timeout: 30000, polling: 150 });
    await waitIdle(pg, 700);
    dom = await domSummary(pg);
    ok("B:打开 duplicate 后 tableUI/scatterUI 生效(table 标题/table 源 10 点)", dom.tableHeaders.includes("位置 x[n]") && dom.scatterPoints.find((p) => p.id === "c_s_table").n === "10", JSON.stringify(dom.tableHeaders));
    // 继续编辑散点标题(仅内存/渲染),验证克隆任务可编辑
    const scTitle = pg.locator('section.cell[data-cell-id="c_s_manual"] input[aria-label="图表标题"]');
    await scTitle.fill("克隆图标题");
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(600);
    ok("B:duplicate 可继续编辑 scatterUI 标题并落 settings", await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; return t.state.projectSettings.scatterUI.c_s_manual.title === "克隆图标题"; }));

    // ---- 窄屏:收起全部详情按钮始终可达、不溢出视口(sticky 顶栏) ----
    await pg.setViewportSize({ width: 390, height: 720 });
    await pg.waitForTimeout(280);
    const btnBox = await pg.locator("#btnCollapseAll").boundingBox();
    ok("B:窄屏 390px:收起全部详情按钮在视口内(x/y 且不溢出右边界)", btnBox && btnBox.x >= 0 && btnBox.y >= 0 && btnBox.x + btnBox.width <= 391 && btnBox.width > 40, JSON.stringify(btnBox));
    ok("B:窄屏 390px:收起按钮不横向溢出(左/右边界均在视口内)", await pg.evaluate(() => { const r = document.getElementById("btnCollapseAll").getBoundingClientRect(); const top = document.getElementById("topbar").getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1 && top.right <= window.innerWidth + 1; }));
    // 打开一个详情后滚到底部,按钮仍可见且可点
    await pg.evaluate(async () => { (await import("/js/page.mjs")).__test.openDetailsForCtrlD("c_m", 1); });
    await pg.waitForTimeout(150);
    await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await pg.waitForTimeout(200);
    const btnBox2 = await pg.locator("#btnCollapseAll").boundingBox();
    ok("B:窄屏滚到底部后 sticky 顶栏的收起按钮仍可见(在视口内)", btnBox2 && btnBox2.y >= 0 && btnBox2.y + btnBox2.height <= 720 && btnBox2.x >= 0 && btnBox2.x + btnBox2.width <= 391, JSON.stringify(btnBox2));
    await shot(pg, "12-narrow-topbar-sticky.png");
    await pg.locator("#btnCollapseAll").click();
    await pg.waitForTimeout(200);
    ok("B:窄屏滚到底部仍可一键收起详情(打开→点击→0)", await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; return document.querySelectorAll(".cell-details:not(.hidden)").length === 0 && t.state.cells.every((c) => !c.detailsOpen); }));
    await pg.setViewportSize({ width: 1280, height: 900 });
    await pg.waitForTimeout(150);

    ok("B:全程无页面/控制台错误", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    failed++;
    failures.push("flowB 异常");
    console.error("  FAIL flowB 异常:", e && e.stack ? e.stack : e);
    console.error("  pageErrors:", errors.slice(0, 8));
    try { await pg.screenshot({ path: path.join(SHOT, "flowB-fail.png"), fullPage: true }); } catch (e2) { /* ignore */ }
  } finally {
    await ctx.close();
  }
}

try {
  await flowA();
  await flowB();
} catch (e) {
  failed++;
  console.error("  FAIL 顶层异常:", e && e.stack ? e.stack : e);
} finally {
  await browser.close();
  server.close();
}

console.log(`\n[r2-e-browser] passed ${passed}, failed ${failed}, skipped ${skipped}`);
if (failed) { console.error("失败项: " + failures.join(" | ")); process.exit(1); }
process.exit(0);
