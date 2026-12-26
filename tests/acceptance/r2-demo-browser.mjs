// Cairn Measure R2 · 最终演示任务的真实 Chrome 验收
// 运行: node tests/acceptance/r2-demo-browser.mjs
// 依赖: 已构建 web/js/kernel.js；本机 Playwright(@ Cairn/editor) 与 Chrome（可用环境变量覆盖）。
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const WEB = path.join(root, "web");
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SHOT = process.env.CAIRN_DEMO_SHOT || path.join(root, "devlog", "r2-demo-final.png");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

let passed = 0, failed = 0;
const ok = (name, cond, detail) => {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 900))); }
};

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

try {
  const doc = JSON.parse(fs.readFileSync(path.join(root, "examples", "r2-demo.cmeasure"), "utf8"));
  ok("演示 JSON 可打开、schema 1 / language 0.1", doc.schema === 1 && doc.language === "0.1" && Array.isArray(doc.cells) && doc.cells.length === 18);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  await page.waitForFunction(async () => {
    try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch { return false; }
  }, null, { timeout: 25000, polling: 250 });
  ok("真实 Worker 内核模式（非 mock）", await page.evaluate(async () => (await import("/js/page.mjs")).__test.state.kernel.mode) === "worker");
  ok("MOCK 徽标隐藏", await page.locator("#mockBadge").evaluate((e) => e.classList.contains("hidden")));

  await page.setInputFiles("#importFile", path.join(root, "examples", "r2-demo.cmeasure"));
  await page.waitForFunction(async (expected) => {
    try {
      const t = (await import("/js/page.mjs")).__test;
      return t.state.cells.length === expected && t.state.cells.every((c) => !!c.result) && t.state.running === null;
    } catch { return false; }
  }, doc.cells.length, { timeout: 40000, polling: 200 });
  await page.waitForTimeout(600);

  const info = await page.evaluate(async () => {
    const t = (await import("/js/page.mjs")).__test;
    const text = (sel) => (document.querySelector(sel)?.textContent || "").replace(/\s+/g, " ").trim();
    return {
      id: t.state.taskId,
      title: t.state.title,
      cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result || null, errors: c.errors || [], stale: !!c.stale })),
      unknownCount: document.querySelectorAll(".result-text.unknown").length,
      solution: text('section.cell[data-cell-id="c_eq_def"] .solution-summary'),
      eqU: text('section.cell[data-cell-id="c_eq_u"] .result-text'),
      eqV: text('section.cell[data-cell-id="c_eq_v"] .result-text'),
      nsolve: text('section.cell[data-cell-id="c_nsolve"] .result-text'),
      rho: text('section.cell[data-cell-id="c_rho_val"] .result-text'),
      yText: text('section.cell[data-cell-id="c_y"] .result-text'),
      tableCount: document.querySelectorAll("table.r2-table").length,
      tableRows: document.querySelectorAll('section.cell[data-cell-id="c_tbl"] table.r2-table tbody tr').length,
      row4y: document.querySelector('section.cell[data-cell-id="c_tbl"] tr[data-row-key="4"] td[data-col-key="c2"]')?.getAttribute("data-state"),
      row5y: (document.querySelector('section.cell[data-cell-id="c_tbl"] tr[data-row-key="5"] td[data-col-key="c2"]')?.textContent || "").trim(),
      row12xState: document.querySelector('section.cell[data-cell-id="c_tbl"] tr[data-row-key="12"] td[data-col-key="c1"]')?.getAttribute("data-state"),
      row12xText: text('section.cell[data-cell-id="c_tbl"] tr[data-row-key="12"] td[data-col-key="c1"]'),
      scatterCount: document.querySelectorAll("svg.r2-scatter-svg").length,
      scatterPoints: [...document.querySelectorAll("svg.r2-scatter-svg")].map((s) => s.querySelectorAll("circle.r2-point").length),
      collapseExists: !!document.getElementById("btnCollapseAll"),
      collapseText: text("#btnCollapseAll"),
    };
  });
  const byId = Object.fromEntries(info.cells.map((c) => [c.id, c]));
  const kinds = info.cells.map((c) => c.result && c.result.kind);
  const expectKinds = ["measure", "measure", "formula", "measure", "solution", "real", "real", "real",
    "sequence", "sequence", "table", "sequence", "table", "scatter", "scatter", "scatter", "scatter", "scatter"];
  ok("导入后 18 格全部有结果且无错误/旧值", info.cells.length === 18 && info.cells.every((c) => c.result && c.errors.length === 0 && !c.stale), JSON.stringify(info.cells.filter((c) => !c.result || c.errors.length).map((c) => [c.id, c.errors])));
  ok("结果类型序列符合演示设计（含测量/solution/2表/5散点）", JSON.stringify(kinds) === JSON.stringify(expectKinds), JSON.stringify(kinds));
  ok("标题为 Cairn Measure R2 演示", info.title.includes("Cairn Measure R2 演示"));
  ok("没有未知结果类型/JSON 截断回退", info.unknownCount === 0, info.unknownCount);

  ok("测量: rho[m,r] ≈ (2.417 ± 0.037) g/cm^3 可读", /\(2\.417 ± 0\.037\)\s*g\/cm\^3/.test(info.rho), info.rho);
  ok("数组 y 的缺测干净显示为 _（不再输出 JSON）", info.yText.includes("_, 5") && !info.yText.includes('"kind"') && !info.yText.includes('"state"'), info.yText);
  ok("方程组 solution 总结为唯一解、u=2、v=1、残差/迭代、message 可展开", info.solution.includes("唯一解") && info.solution.includes("u = 2") && info.solution.includes("v = 1") && info.solution.includes("残差") && info.solution.includes("迭代") && info.solution.includes("方程/求解说明"), info.solution.slice(0, 400));
  ok("s[x] 取分量：eqs[u]=2、eqs[v]=1", info.eqU === "2" && info.eqV === "1", info.eqU + " | " + info.eqV);
  ok("nsolve[cos[z]==z,{z,0.7}] ≈ 0.739085 可读", /0\.739085/.test(info.nsolve), info.nsolve);
  ok("两张表渲染为真实 table 组件", info.tableCount === 2, info.tableCount);
  ok("缺测表: 12 行、第4行 y missing、第5行 y=5、第12行 x[n] unselected 保留 102", info.tableRows === 12 && info.row4y === "missing" && info.row5y === "5" && info.row12xState === "unselected" && /102/.test(info.row12xText), JSON.stringify({ rows: info.tableRows, r4: info.row4y, r5: info.row5y, r12state: info.row12xState, r12: info.row12xText }));
  ok("五幅散点真实 SVG：3/11/10/4/10 点", info.scatterCount === 5 && JSON.stringify(info.scatterPoints) === JSON.stringify([3, 11, 10, 4, 10]), JSON.stringify(info.scatterPoints));
  ok("一键收起全部详情按钮始终在顶栏可达", info.collapseExists && /收起全部详情/.test(info.collapseText), info.collapseText);

  // 展开一个 solution 的“方程/求解说明”后收起全部：只关详情/折叠，源文/表图/散点仍在。
  const firstDetails = page.locator('section.cell[data-cell-id="c_eq_def"] details');
  if (await firstDetails.count()) { await firstDetails.first().locator("summary").click(); await page.waitForTimeout(80); }
  const beforeCollapse = await page.evaluate(() => ({
    sources: [...document.querySelectorAll("textarea.cell-source")].map((t) => t.value),
    tables: document.querySelectorAll("table.r2-table").length,
    scatters: document.querySelectorAll("svg.r2-scatter-svg").length,
  }));
  await page.locator("#btnCollapseAll").click();
  await page.waitForTimeout(200);
  const afterCollapse = await page.evaluate(() => ({
    sources: [...document.querySelectorAll("textarea.cell-source")].map((t) => t.value),
    tables: document.querySelectorAll("table.r2-table").length,
    scatters: document.querySelectorAll("svg.r2-scatter-svg").length,
    openDetails: [...document.querySelectorAll("details[open]")].length,
  }));
  ok("一键收起详情不清空计算行/表/散点", JSON.stringify(beforeCollapse) === JSON.stringify({ sources: afterCollapse.sources, tables: afterCollapse.tables, scatters: afterCollapse.scatters }) && afterCollapse.tables === 2 && afterCollapse.scatters === 5, JSON.stringify(afterCollapse).slice(0, 500));
  ok("一键收起后无仍展开的结果详情", afterCollapse.openDetails === 0, afterCollapse.openDetails);

  // 刷新重开：页面/任务/表格/散点/Solution 摘要仍恢复。
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  await page.waitForFunction(async (expected) => {
    try { const t = (await import("/js/page.mjs")).__test; return t.state.cells.length === expected && t.state.cells.every((c) => !!c.result) && t.state.running === null; } catch { return false; }
  }, doc.cells.length, { timeout: 35000, polling: 200 });
  await page.waitForTimeout(500);
  const reloaded = await page.evaluate(() => ({
    cells: document.querySelectorAll("textarea.cell-source").length,
    tables: document.querySelectorAll("table.r2-table").length,
    scatters: document.querySelectorAll("svg.r2-scatter-svg").length,
    solution: (document.querySelector('section.cell[data-cell-id="c_eq_def"] .solution-summary')?.textContent || "").replace(/\s+/g, " ").trim(),
    yText: (document.querySelector('section.cell[data-cell-id="c_y"] .result-text')?.textContent || "").replace(/\s+/g, " ").trim(),
  }));
  ok("刷新重开后 18 格、2 表、5 散点恢复", reloaded.cells === 18 && reloaded.tables === 2 && reloaded.scatters === 5, JSON.stringify(reloaded).slice(0, 400));
  ok("刷新后 solution/缺测 _ 仍清晰可读", reloaded.solution.includes("u = 2") && reloaded.solution.includes("v = 1") && reloaded.yText.includes("_, 5"), reloaded.solution.slice(0, 200) + " | " + reloaded.yText);
  ok("演示全程无页面错误/控制台错误", jsErrors.length === 0, jsErrors.slice(0, 5).join(" | "));

  await page.evaluate(() => window.scrollTo(0, 0));
  fs.mkdirSync(path.dirname(SHOT), { recursive: true });
  await page.screenshot({ path: SHOT, fullPage: false });
  console.log("  screenshot: " + SHOT);
} finally {
  try { await browser.close(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
}
console.log(`\n[r2-demo-browser] passed ${passed}, failed ${failed}`);
process.exit(failed ? 1 : 0);
