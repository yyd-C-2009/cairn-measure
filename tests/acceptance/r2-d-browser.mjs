// R2-D 浏览器验收(真实 Chrome headless + Playwright + 本地 http 服务,自清理)
// 运行:node tests/acceptance/r2-d-browser.mjs
// 可选环境变量:CAIRN_PLAYWRIGHT_DIR / CAIRN_CHROME / CAIRN_R2_SHOT_DIR
//
// 结构:
//   A. 组件层(注入与内核同形的 VTable/VChart JSON,不依赖 A/B 语法是否合入):
//      表格渲染/四态/显示开关/标题/格式/LaTeX 之外的全部 UI;散点手动画布点击/拖动/
//      列表/粘贴/删除/撤销/缩放/导出 SVG+PNG/表格数据源/跳过计数/悬停信息/持久化。
//   B. 真实内核端到端(仅当内核已能解析 table[...] 时运行;A/B 合入前打印 SKIP:
//      插入表格入口、演示任务 12 行/缺测/未选中/隐藏列、真实 LaTeX 预览/复制/下载、
//      公式散点 11/10/4 点、表格数据源、源数据修改刷新、重开持久化)。
//
// 截图保存到 devlog/r2-d-shots/(CAIRN_R2_SHOT_DIR 可覆盖)。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const WEB = path.join(root, "web");
const SHOT = process.env.CAIRN_R2_SHOT_DIR || path.join(root, "devlog", "r2-d-shots");
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

fs.mkdirSync(SHOT, { recursive: true });
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.join(WEB, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

let passed = 0;
let failed = 0;
let skipped = 0;
const ok = (name, cond, detail) => {
  if (cond) { passed += 1; console.log("  PASS " + name); }
  else { failed += 1; console.error("  FAIL " + name + (detail === undefined || detail === null ? "" : " — " + String(detail).slice(0, 600))); }
};
const near = (a, b, tol = 1e-6) => Math.abs(Number(a) - Number(b)) <= tol * Math.max(1, Math.abs(Number(b)));
const shot = async (page, name) => {
  try { await page.screenshot({ path: path.join(SHOT, name), fullPage: true }); } catch (e) { /* 截图失败不判失败 */ }
};

/* ========================= 与内核 builtin.mbt 同形的 fixtures ========================= */

const intV = (s) => ({ kind: "int", value: String(s) });
const realV = (n) => ({ kind: "real", value: n });
const measV = (v, u, unit) => ({ kind: "measure", value: v, uncertainty: u, unit: unit || "" });
const okCell = (value) => ({ state: "valid", value });
const missCell = (reason) => ({ state: "missing", reason: reason || "缺测(_)" });
const unselCell = (value, reason) => ({ state: "unselected", value, reason: reason || "未满足约束: x[n] < 100" });

const tableFixture = {
  id: "tbl", kind: "table", domain: "n", title: "", source: "table[...]",
  rowKeys: ["1", "2", "3", "4"], rowCount: 4,
  columns: [
    { key: "n", name: "n", source: "n", constraint: "", unit: "", hidden: false, title: "", format: "auto", align: "right", cells: [okCell(intV(1)), okCell(intV(2)), okCell(intV(3)), okCell(intV(4))] },
    { key: "c1", name: "x[n]", source: "x[n]", constraint: "x[n] < 100", unit: "", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(intV(10)), okCell(intV(20)), unselCell(intV(30), "未满足约束: x[n] < 100"), okCell(intV(40))] },
    { key: "c2", name: "y[n]", source: "y[n]", constraint: "", unit: "m", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(measV(2.417, 0.037, "m")), missCell(), okCell(measV(4.0, 0.1, "m")), okCell(measV(6.0, 0.2, "m"))] },
    { key: "h", name: "隐藏列", source: "n*1000", constraint: "", unit: "", hidden: true, title: "", format: "auto", align: "right", cells: [okCell(intV(1000)), okCell(intV(2000)), okCell(intV(3000)), okCell(intV(4000))] },
  ],
};

const formulaChart = {
  kind: "scatter", mode: "formula", title: "y[n] 对 x[n]", xLabel: "x[n]", yLabel: "y[n]", xUnit: "m", yUnit: "s",
  xExpr: "x[n]", yExpr: "y[n]", selection: "n in 1..12", source: "n in 1..12",
  skippedCount: 1, skippedReason: "n=4:y 缺测", skipped: ["n=4:y 缺测"],
  points: [
    { key: "1", x: measV(1, 0, "m"), y: measV(2, 0, "s"), source: "1" },
    { key: "2", x: measV(300, 0, "cm"), y: measV(4000, 0, "ms"), source: "2" },
  ],
  xMin: 1, xMax: 3, yMin: 2, yMax: 4,
};

const manualChart = {
  kind: "scatter", mode: "manual", title: "", xLabel: "x", yLabel: "y", xUnit: "", yUnit: "",
  xExpr: "", yExpr: "", selection: "", source: "scatter[{{1, 2}, {2, 4}, {3, 9}}]",
  skippedCount: 0, skippedReason: "", skipped: [],
  points: [
    { key: "p1", x: intV(1), y: intV(2), source: "manual" },
    { key: "p2", x: intV(2), y: intV(4), source: "manual" },
    { key: "p3", x: intV(3), y: intV(9), source: "manual" },
  ],
  xMin: 1, xMax: 3, yMin: 2, yMax: 9,
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true });
const page = await ctx.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push("pageerror " + e.message));
page.on("console", (m) => { if (m.type() === "error") pageErrors.push("console " + m.text()); });

const inject = (cells) => page.evaluate(async (cells) => {
  const t = (await import("/js/page.mjs")).__test;
  t.state.cells = [];
  t.state.cells = cells.map((c) => {
    const cell = t.makeCell(c.source, c.id);
    cell.result = c.result || null;
    return cell;
  });
  t.renderCells();
  t.updateAllResults();
  return t.state.cells.map((c) => c.id);
}, cells);

const getSettings = () => page.evaluate(async () => {
  const t = (await import("/js/page.mjs")).__test;
  return JSON.parse(JSON.stringify(t.state.projectSettings || {}));
});
const getCellById = (id) => page.evaluate(async (id) => {
  const t = (await import("/js/page.mjs")).__test;
  const c = t.state.cells.find((x) => x.id === id);
  if (!c) return null;
  const out = { source: c.source, result: c.result || null, errors: c.errors || [] };
  if (c._r2Scatter) out.scatter = c._r2Scatter.getModel();
  return out;
}, id);

async function clickSvgPixel(row, vx, vy) {
  const svg = row.locator("svg.r2-scatter-svg");
  await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  const sx = box.x + (vx / 720) * box.width;
  const sy = box.y + (vy / 440) * box.height;
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(120);
}

try {
  await page.goto(url);
  await page.waitForSelector("textarea.cell-source");
  await page.waitForFunction(async () => {
    try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; }
  }, null, { timeout: 20000, polling: 200 });

  /* =====================================================================
   * A. 组件层(注入结果,不依赖 A/B 语法)
   * ===================================================================== */
  console.log("\n[A] 组件层:表格渲染/四态/显示设置(注入与内核同形 JSON)");
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* ignore */ } });
  await inject([
    { id: "tbl", source: "table[...]", result: tableFixture },
    { id: "sc", source: "scatter[{{1, 2}, {2, 4}, {3, 9}}]", result: manualChart },
  ]);
  const tcell = page.locator('section.cell[data-cell-id="tbl"]');
  const scell = page.locator('section.cell[data-cell-id="sc"]');
  await tcell.locator("table.r2-table").waitFor({ timeout: 5000 });
  await scell.locator("svg.r2-scatter-svg").waitFor({ timeout: 5000 });

  // --- 表格结构/四态 ---
  ok("表格: 4 行数据", await tcell.locator("table.r2-table tbody tr").count() === 4);
  ok("表格: 内置 hidden 列不渲染 → 3 列", await tcell.locator("table.r2-table thead th").count() === 3);
  const thTexts = await tcell.locator("table.r2-table thead th").allTextContents();
  ok("表格: 表头来自源列名", JSON.stringify(thTexts) === JSON.stringify(["n", "x[n]", "y[n] (m)"]), JSON.stringify(thTexts));
  ok("表格: row 3 x[n] unselected 保留 30 并带 ⊘ 符号", await tcell.locator('tr[data-row-key="3"] td[data-col-key="c1"]').getAttribute("data-state") === "unselected" && (await tcell.locator('tr[data-row-key="3"] td[data-col-key="c1"]').textContent()).includes("30 ⊘"), await tcell.locator('tr[data-row-key="3"] td[data-col-key="c1"]').textContent());
  ok("表格: unselected 带 title 原因(不只靠颜色)", ((await tcell.locator('tr[data-row-key="3"] td[data-col-key="c1"]').getAttribute("title")) || "").includes("x[n] < 100"));
  ok("表格: row 2 y[n] missing 显示 — 无值", await tcell.locator('tr[data-row-key="2"] td[data-col-key="c2"]').getAttribute("data-state") === "missing" && (await tcell.locator('tr[data-row-key="2"] td[data-col-key="c2"]').textContent()).trim() === "—");
  ok("表格: row 1 y[n] 测量量带误差(2 位有效数字)", (await tcell.locator('tr[data-row-key="1"] td[data-col-key="c2"]').textContent()).includes("(2.417 ± 0.037) m"), await tcell.locator('tr[data-row-key="1"] td[data-col-key="c2"]').textContent());
  await shot(page, "01-components-table.png");

  // --- 隐藏 n: 列数减少,行数不变 ---
  await tcell.getByRole("checkbox", { name: "显示列 n" }).uncheck();
  await page.waitForTimeout(120);
  ok("表格: 关闭 n 后列数 3→2", await tcell.locator("table.r2-table thead th").count() === 2);
  ok("表格: 隐藏 n 后仍有 4 行", await tcell.locator("table.r2-table tbody tr").count() === 4);
  ok("表格: 隐藏 n 后 n 列不渲染", await tcell.locator('table.r2-table td[data-col-key="n"]').count() === 0);
  let settings = await getSettings();
  ok("持久化: doc.settings.tableUI 记录 hidden n", settings.tableUI && settings.tableUI.tbl && settings.tableUI.tbl.columns && settings.tableUI.tbl.columns.n && settings.tableUI.tbl.columns.n.hidden === true, JSON.stringify(settings.tableUI));
  // 自定义标题
  await tcell.getByRole("textbox", { name: "列 x[n] 标题" }).fill("位置 x");
  await tcell.getByRole("textbox", { name: "列 x[n] 标题" }).press("Tab");
  await page.waitForTimeout(120);
  const thAfterTitle = await tcell.locator("table.r2-table thead th").allTextContents();
  ok("表格: 自定义标题即时生效", JSON.stringify(thAfterTitle) === JSON.stringify(["位置 x", "y[n] (m)"]), JSON.stringify(thAfterTitle));
  // 列格式: y[n] fixed:2
  await tcell.getByRole("combobox", { name: "列 y[n] 格式" }).selectOption("fixed:2");
  await page.waitForTimeout(150);
  ok("表格: 列格式 fixed:2 即时生效", (await tcell.locator('tr[data-row-key="1"] td[data-col-key="c2"]').textContent()).includes("(2.42 ± 0.04) m"), await tcell.locator('tr[data-row-key="1"] td[data-col-key="c2"]').textContent());
  settings = await getSettings();
  ok("持久化: tableUI 记录 title/format", settings.tableUI.tbl.columns.c1.title === "位置 x" && settings.tableUI.tbl.columns.c2.format === "fixed:2", JSON.stringify(settings.tableUI.tbl.columns));
  // 模拟一次 updateAllResults(重算/显示设置变更)后 UI 仍按保存的设置渲染
  await page.evaluate(async () => { (await import("/js/page.mjs")).__test.updateAllResults(); });
  ok("表格: 重新渲染后隐藏/标题/格式仍保持", await tcell.locator("table.r2-table thead th").count() === 2 && (await tcell.locator("table.r2-table thead th").allTextContents())[0] === "位置 x" && (await tcell.locator('tr[data-row-key="1"] td[data-col-key="c2"]').textContent()).includes("(2.42 ± 0.04) m"));
  await shot(page, "02-components-table-hidden-title-format.png");
  // 恢复 n 显示, 清掉 title/format 以备后用
  await tcell.getByRole("checkbox", { name: "显示列 n" }).check();
  await tcell.getByRole("textbox", { name: "列 x[n] 标题" }).fill("");
  await tcell.getByRole("textbox", { name: "列 x[n] 标题" }).press("Tab");
  await tcell.getByRole("combobox", { name: "列 y[n] 格式" }).selectOption("auto");
  await page.waitForTimeout(120);

  // --- 散点: 手动逐点 ---
  console.log("\n[A] 组件层:手动散点(点击/编辑/粘贴/拖动/删除/撤销/缩放/导出/持久化)");
  ok("手动散点: 初始 3 点", await scell.locator("circle.r2-point").count() === 3);
  ok("手动散点: 坐标列表 3 行", await scell.locator(".r2-point-row").count() === 3);
  let m = (await getCellById("sc")).scatter;
  ok("手动散点: 模型 mode manual / 范围 1..3,2..9", m.mode === "manual" && m.xLo === 1 && m.xHi === 3 && m.yLo === 2 && m.yHi === 9, JSON.stringify(m));

  // 点击画布中心 → 数据坐标中心 (2, 5.5);实际像素换算受 CSS 亚像素取整影响,按点击像素反算期望值
  const mBeforeClick = m;
  await scell.locator("svg.r2-scatter-svg").scrollIntoViewIfNeeded();
  const svgBox1 = await scell.locator("svg.r2-scatter-svg").boundingBox();
  const cx1 = svgBox1.x + (381 / 720) * svgBox1.width;
  const cy1 = svgBox1.y + (216 / 440) * svgBox1.height;
  await page.mouse.click(cx1, cy1);
  await page.waitForTimeout(180);
  const expClickX = Math.round((mBeforeClick.xLo + ((381 - 68) / (720 - 68 - 26)) * (mBeforeClick.xHi - mBeforeClick.xLo)) * 1e4) / 1e4;
  const expClickY = Math.round((mBeforeClick.yHi - ((216 - 50) / (440 - 50 - 58)) * (mBeforeClick.yHi - mBeforeClick.yLo)) * 1e4) / 1e4;
  ok("手动散点: 点击画布新增第 4 点", await scell.locator("circle.r2-point").count() === 4);
  m = (await getCellById("sc")).scatter;
  ok("手动散点: 点击落点换算为当前数据坐标(中心附近)", m.points.length === 4 && near(m.points[3].x, expClickX, 0.02) && near(m.points[3].y, expClickY, 0.02), JSON.stringify(m.points[3]) + " exp " + expClickX + "," + expClickY);
  ok("手动散点: 新点同步到坐标列表", await scell.getByRole("spinbutton", { name: "点 4 横坐标" }).inputValue() === String(m.points[3].x) && await scell.getByRole("spinbutton", { name: "点 4 纵坐标" }).inputValue() === String(m.points[3].y), await scell.getByRole("spinbutton", { name: "点 4 横坐标" }).inputValue() + "," + await scell.getByRole("spinbutton", { name: "点 4 纵坐标" }).inputValue());

  // 精确数值编辑: 第 4 点 (2,5.5) → (5,10)
  await scell.getByRole("spinbutton", { name: "点 4 横坐标" }).fill("5");
  await scell.getByRole("spinbutton", { name: "点 4 横坐标" }).press("Tab");
  await page.waitForTimeout(100);
  await scell.getByRole("spinbutton", { name: "点 4 纵坐标" }).fill("10");
  await scell.getByRole("spinbutton", { name: "点 4 纵坐标" }).press("Tab");
  await page.waitForTimeout(120);
  m = (await getCellById("sc")).scatter;
  ok("手动散点: 列表精确编辑 → 模型 (5,10)", near(m.points[3].x, 5) && near(m.points[3].y, 10), JSON.stringify(m.points[3]));
  ok("手动散点: 画布圆点双向同步 data-x/data-y", await scell.locator('circle.r2-point[data-point-index="3"]').getAttribute("data-x") === "5" && await scell.locator('circle.r2-point[data-point-index="3"]').getAttribute("data-y") === "10");

  // 粘贴坐标追加
  await scell.getByRole("textbox", { name: "粘贴坐标" }).fill("6, 12\n(7, 14)\nbad line");
  await scell.getByRole("button", { name: "导入坐标" }).click();
  await page.waitForTimeout(150);
  ok("手动散点: 粘贴非法坐标不导入(仍 4 点)且提示", await scell.locator("circle.r2-point").count() === 4, "count=" + await scell.locator("circle.r2-point").count());
  await scell.getByRole("textbox", { name: "粘贴坐标" }).fill("6, 12\n(7, 14)");
  await scell.getByRole("button", { name: "导入坐标" }).click();
  await page.waitForTimeout(150);
  ok("手动散点: 粘贴导入 2 点 → 共 6 点", await scell.locator("circle.r2-point").count() === 6, "count=" + await scell.locator("circle.r2-point").count());
  ok("手动散点: 粘贴点写入列表", await scell.getByRole("spinbutton", { name: "点 5 横坐标" }).inputValue() === "6" && await scell.getByRole("spinbutton", { name: "点 6 纵坐标" }).inputValue() === "14");

  // 拖动第 1 点: 从 (1,2) 向右 60px、向下 30px
  m = (await getCellById("sc")).scatter;
  const svg = scell.locator("svg.r2-scatter-svg");
  await svg.scrollIntoViewIfNeeded();
  const sbox = await svg.boundingBox();
  const c1 = await scell.locator('circle.r2-point[data-key="p1"]').boundingBox();
  const startX = c1.x + c1.width / 2, startY = c1.y + c1.height / 2;
  const dragDx = 60, dragDy = 30;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dragDx, startY + dragDy, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  {
    const VX = ((startX + dragDx - sbox.x) / sbox.width) * 720;
    const VY = ((startY + dragDy - sbox.y) / sbox.height) * 440;
    const pw = 720 - 68 - 26, ph = 440 - 50 - 58;
    const expX = Math.round((m.xLo + ((VX - 68) / pw) * (m.xHi - m.xLo)) * 1e4) / 1e4;
    const expY = Math.round((m.yHi - ((VY - 50) / ph) * (m.yHi - m.yLo)) * 1e4) / 1e4;
    const m2 = (await getCellById("sc")).scatter;
    ok("手动散点: 拖动修正 → 数据坐标与像素换算一致", near(m2.points[0].x, expX, 1e-3) && near(m2.points[0].y, expY, 1e-3), `got ${JSON.stringify(m2.points[0])} exp (${expX}, ${expY})`);
    ok("手动散点: 拖动后列表同步", await scell.getByRole("spinbutton", { name: "点 1 横坐标" }).inputValue() === String(m2.points[0].x) && await scell.getByRole("spinbutton", { name: "点 1 纵坐标" }).inputValue() === String(m2.points[0].y));
  }
  await shot(page, "03-components-scatter-manual.png");

  // 删除 + 撤销
  const p0BeforeDelete = (await getCellById("sc")).scatter.points[0];
  await scell.getByRole("button", { name: "删除点 1" }).click();
  await page.waitForTimeout(120);
  ok("手动散点: 删除点 → 5 点", await scell.locator("circle.r2-point").count() === 5);
  await scell.getByRole("button", { name: "撤销上一步" }).click();
  await page.waitForTimeout(150);
  ok("手动散点: 撤销恢复 6 点", await scell.locator("circle.r2-point").count() === 6);
  {
    const afterUndo = (await getCellById("sc")).scatter;
    ok("手动散点: 撤销恢复被删点的坐标(拖动后的点 1)", afterUndo.points.length === 6 && near(afterUndo.points[0].x, p0BeforeDelete.x, 1e-6) && near(afterUndo.points[0].y, p0BeforeDelete.y, 1e-6), JSON.stringify({ got: afterUndo.points[0], exp: p0BeforeDelete }));
  }

  // 悬停信息(来源/行键/坐标)
  await scell.locator('circle.r2-point[data-key="p2"]').hover();
  await page.waitForTimeout(100);
  const infoText = await scell.locator(".r2-scatter-info").textContent();
  ok("手动散点: 悬停显示来源/坐标", infoText.includes("手动点 #2") && infoText.includes("坐标:("), infoText);

  // 缩放后数据坐标不变 + 点击换算按缩放后范围
  const beforeZoom = (await getCellById("sc")).scatter;
  const p0Before = { x: beforeZoom.points[0].x, y: beforeZoom.points[0].y };
  await scell.getByRole("button", { name: "放大图表" }).click();
  await page.waitForTimeout(150);
  const zm = (await getCellById("sc")).scatter;
  ok("手动散点: 放大后 zoom=1.5、范围收缩", near(zm.zoom, 1.5) && (zm.xHi - zm.xLo) < (beforeZoom.xHi - beforeZoom.xLo), JSON.stringify({ z: zm.zoom, span: zm.xHi - zm.xLo }));
  ok("手动散点: 缩放后数据坐标不变(圆点 data-x/data-y 未变)", await scell.locator('circle.r2-point[data-point-index="0"]').getAttribute("data-x") === String(p0Before.x) && await scell.locator('circle.r2-point[data-point-index="0"]').getAttribute("data-y") === String(p0Before.y));
  const pvx = 68 + 0.25 * (720 - 68 - 26), pvy = 50 + 0.25 * (440 - 50 - 58);
  await clickSvgPixel(scell, pvx, pvy);
  {
    const m3 = (await getCellById("sc")).scatter;
    const expX = Math.round((zm.xLo + ((pvx - 68) / (720 - 68 - 26)) * (zm.xHi - zm.xLo)) * 1e4) / 1e4;
    const expY = Math.round((zm.yHi - ((pvy - 50) / (440 - 50 - 58)) * (zm.yHi - zm.yLo)) * 1e4) / 1e4;
    ok("手动散点: 缩放后点击落点仍按数据坐标换算", m3.points.length === 7 && near(m3.points[6].x, expX, 1e-3) && near(m3.points[6].y, expY, 1e-3), `got ${JSON.stringify(m3.points[6])} exp (${expX}, ${expY})`);
  }
  await scell.getByRole("button", { name: "重置缩放" }).click();
  await page.waitForTimeout(120);

  // 标题 + 自定义范围
  await scell.getByRole("textbox", { name: "图表标题" }).fill("我的散点图");
  await scell.getByRole("textbox", { name: "图表标题" }).press("Tab");
  await page.waitForTimeout(150);
  ok("手动散点: 自定义标题显示在 SVG 上", (await scell.locator("svg.r2-scatter-svg .r2-chart-title").textContent()) === "我的散点图");
  await scell.getByRole("spinbutton", { name: "横轴范围最大" }).fill("20");
  await scell.getByRole("spinbutton", { name: "横轴范围最大" }).press("Tab");
  await page.waitForTimeout(150);
  ok("手动散点: 自定义横轴最大 20 生效", near((await getCellById("sc")).scatter.xHi, 20), (await getCellById("sc")).scatter.xHi);

  // 导出 SVG / PNG
  {
    const dlP = page.waitForEvent("download", { timeout: 15000 });
    await scell.getByRole("button", { name: "导出 SVG" }).click();
    const dl = await dlP;
    const fn = dl.suggestedFilename();
    const p = await dl.path();
    const txt = fs.readFileSync(p, "utf8");
    ok("手动散点: 导出 SVG 文件名/内容", fn.endsWith(".svg") && txt.includes("<svg") && txt.includes("r2-point") && txt.includes("我的散点图"), fn + " len=" + txt.length);
    const dlP2 = page.waitForEvent("download", { timeout: 15000 });
    await scell.getByRole("button", { name: "导出 PNG" }).click();
    const dl2 = await dlP2;
    const p2 = await dl2.path();
    const buf = fs.readFileSync(p2);
    ok("手动散点: 导出 PNG 是有效 PNG 且非空", dl2.suggestedFilename().endsWith(".png") && buf.length > 1000 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, dl2.suggestedFilename() + " bytes=" + buf.length);
  }
  {
    const s = await getSettings();
    const sc = s.scatterUI && s.scatterUI.sc;
    ok("持久化: scatterUI 保存手动点/标题/范围", !!sc && sc.points.length === 7 && sc.title === "我的散点图" && sc.xMax === 20, JSON.stringify(sc && { n: sc.points && sc.points.length, title: sc.title, xMax: sc.xMax }));
  }
  await shot(page, "04-components-scatter-manual-edited.png");

  // --- 表格数据源散射(组件层) ---
  console.log("\n[A] 组件层:散点表格数据源(跳过缺测/未选中、所选行、悬停)");
  // 给 sc 换成公式? 直接新增一个 scatter 单元并注入(同一 table 结果也在 cells 中)
  await inject([
    { id: "tbl", source: "table[...]", result: tableFixture },
    { id: "stbl", source: "scatter[]", result: manualChart },
  ]);
  await page.locator('section.cell[data-cell-id="stbl"] svg.r2-scatter-svg').waitFor({ timeout: 5000 });
  const scell2 = page.locator('section.cell[data-cell-id="stbl"]');
  await scell2.getByRole("combobox", { name: "散点数据来源" }).selectOption("table:tbl");
  await page.waitForTimeout(250);
  ok("表格源: 切换后 mode=table", await scell2.locator(".r2-scatter-root").getAttribute("data-mode") === "table");
  let tm = (await getCellById("stbl")).scatter;
  ok("表格源: 4 行 → 2 点(行 2 缺测、行 3 未选中跳过)", tm.mode === "table" && tm.points.length === 2 && tm.skippedCount === 2, JSON.stringify({ n: tm.points.length, s: tm.skippedCount, sk: tm.skipped }));
  ok("表格源: 保留行键 1、4", tm.points.map((p) => p.key).join(",") === "1,4", tm.points.map((p) => p.key).join(","));
  const skText = await scell2.locator(".r2-scatter-skipped").textContent();
  ok("表格源: 显示跳过数量与原因(缺测/未选中)", skText.includes("跳过 2 个点") && skText.includes("行 2") && skText.includes("缺测") && skText.includes("行 3") && skText.includes("未选中"), skText);
  await scell2.locator('circle.r2-point[data-key="1"]').hover();
  await page.waitForTimeout(120);
  const tinfo = await scell2.locator(".r2-scatter-info").textContent();
  ok("表格源: 悬停显示来源表格/行键/坐标与单位", tinfo.includes("表格 tbl") && tinfo.includes("行键 1") && tinfo.includes("坐标:(10,") && tinfo.includes("m") && tinfo.includes("x[n]") && tinfo.includes("y[n]"), tinfo);
  await shot(page, "05-components-scatter-table-source.png");

  // 行选择
  await scell2.getByRole("button", { name: "清空所选行" }).click();
  await page.waitForTimeout(200);
  ok("表格源: 清空所选行 → 0 点、未跳过", await scell2.locator("circle.r2-point").count() === 0 && (await scell2.locator(".r2-scatter-skipped").textContent()).includes("未跳过数据点"));
  await scell2.getByRole("checkbox", { name: "行 1" }).check();
  await page.waitForTimeout(150);
  ok("表格源: 选行 1 → 1 点", await scell2.locator("circle.r2-point").count() === 1);
  await scell2.getByRole("checkbox", { name: "行 2" }).check();
  await page.waitForTimeout(150);
  ok("表格源: 选行 2(y 缺测)→ 仍 1 点、跳过 1", await scell2.locator("circle.r2-point").count() === 1 && (await getCellById("stbl")).scatter.skippedCount === 1, JSON.stringify((await getCellById("stbl")).scatter.skipped));
  await scell2.getByRole("checkbox", { name: "行 3" }).check();
  await page.waitForTimeout(150);
  ok("表格源: 选行 3(x 未选中)→ 跳过 2", await scell2.locator("circle.r2-point").count() === 1 && (await getCellById("stbl")).scatter.skippedCount === 2);
  await scell2.getByRole("checkbox", { name: "行 4" }).check();
  await page.waitForTimeout(150);
  ok("表格源: 选行 4 → 2 点、跳过 2", await scell2.locator("circle.r2-point").count() === 2 && (await getCellById("stbl")).scatter.skippedCount === 2);
  await scell2.getByRole("button", { name: "全选行" }).click();
  await page.waitForTimeout(200);
  ok("表格源: 全选行恢复 2 点、跳过 2", await scell2.locator("circle.r2-point").count() === 2 && (await getCellById("stbl")).scatter.skippedCount === 2);
  {
    const s = await getSettings();
    const ui = s.scatterUI && s.scatterUI.stbl;
    ok("持久化: scatterUI 记录表格数据源与列", !!ui && ui.mode === "table" && ui.table && ui.table.tableId === "tbl" && ui.table.xCol === "c1" && ui.table.yCol === "c2" && ui.table.rows === null, JSON.stringify(ui && ui.table));
  }

  ok("组件层: 全程无页面/控制台错误", pageErrors.length === 0, pageErrors.slice(0, 5).join(" | "));

  /* =====================================================================
   * B. 真实内核端到端(需要 A/B 合入:B 数组/索引/迭代器 + A 的 table/scatter 语法)
   * ===================================================================== */
  console.log("\n[B] 真实内核端到端");
  const kernelReady = await page.evaluate(async () => {
    try {
      // 页面主线程在 worker 模式下不加载内核;这里显式 import 以探测内核语法能力
      if (!window.CairnMeasure || typeof window.CairnMeasure.runCells !== "function") await import("/js/kernel.js");
      if (!window.CairnMeasure || typeof window.CairnMeasure.runCells !== "function") return false;
      // 探测:内核能否解析并求值 table[...] 与数组(一个单元格一条语句)
      const out = window.CairnMeasure.runCells(JSON.stringify({ op: "run", language: "0.1", cells: [{ id: "p1", source: "x = {10, 20}" }, { id: "p2", source: "table[\n  n in 1..2\n  x[n]\n]" }] }));
      const j = JSON.parse(out);
      return !!(j && j.ok === true && Array.isArray(j.results) && j.results.length === 2 && j.results[1].kind === "table");
    } catch (e) { return false; }
  });
  if (!kernelReady) {
    skipped += 1;
    console.log("  SKIP [B] 内核尚不能解析 table[...] (A/B 未合入);真实内核端到端未运行。");
  } else {
    await runKernelE2E();
    await runDemoImportE2E();
  }

  ok("全程无页面/控制台错误(最终)", pageErrors.length === 0, pageErrors.slice(0, 8).join(" | "));
} catch (e) {
  failed += 1;
  console.error("  FAIL 异常:", e && e.stack ? e.stack : e);
  console.error("  pageErrors:", pageErrors.slice(0, 8));
  try { await page.screenshot({ path: path.join(SHOT, "fail.png"), fullPage: true }); } catch (e2) { /* ignore */ }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n[r2-d-browser] passed ${passed}, failed ${failed}, skipped-sections ${skipped}`);
process.exit(failed === 0 ? 0 : 1);

/* ========================= 演示任务导入重放(devlog/r2-d-demo.cmeasure) ========================= */
async function runDemoImportE2E() {
  console.log("\n[B2] 导入演示任务 devlog/r2-d-demo.cmeasure 并逐项验收");
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true });
  const pg = await ctx3.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push("pageerror " + e.message));
  pg.on("console", (m) => { if (m.type() === "error") errs.push("console " + m.text()); });
  const eok = (name, cond, detail) => {
    if (cond) { passed += 1; console.log("  PASS " + name); }
    else { failed += 1; console.error("  FAIL " + name + (detail === undefined || detail === null ? "" : " — " + String(detail).slice(0, 900))); }
  };
  const getSt = () => pg.evaluate(async () => {
    const t = (await import("/js/page.mjs")).__test;
    return { cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result || null, errors: c.errors || [] })), title: t.state.title };
  });
  try {
    await pg.goto(url);
    await pg.waitForSelector("textarea.cell-source");
    await pg.waitForFunction(async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; } }, null, { timeout: 20000, polling: 200 });
    await pg.setInputFiles("#importFile", path.join(root, "devlog", "r2-d-demo.cmeasure"));
    await pg.waitForFunction(async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        return t.state.cells.length >= 14 && t.state.cells.filter((c) => c.result && c.result.kind === "table").length >= 2 &&
          t.state.cells.filter((c) => c.result && c.result.kind === "scatter").length >= 5;
      } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 200 });
    await pg.waitForTimeout(1000);
    const st = await getSt();
    eok("演示任务: 导入成功并打开(标题/14 格)", st.title.includes("R2 演示") && st.cells.length >= 14, st.title + " / " + st.cells.length);
    const byId = Object.fromEntries(st.cells.map((c) => [c.id, c]));
    eok("演示任务: 测量/方程结果保留(rho≈2.417)", !!byId.c_rho_val && Math.abs(Number(byId.c_rho_val.result.value) - 2.4171656982081604) < 1e-9, JSON.stringify(byId.c_rho_val && byId.c_rho_val.result));
    // 表格样例
    const t1 = byId.c_tbl && byId.c_tbl.result;
    eok("演示表格 c_tbl: 12 行 4 列(定义域 + 3 输入列)", !!t1 && t1.kind === "table" && t1.rowKeys.length === 12 && t1.columns.length === 4, JSON.stringify({ r: t1 && t1.rowKeys && t1.rowKeys.length, c: t1 && t1.columns && t1.columns.length, e: byId.c_tbl && byId.c_tbl.errors }));
    const t1s = pg.locator('section.cell[data-cell-id="c_tbl"]');
    await t1s.locator("table.r2-table").waitFor({ timeout: 15000 });
    const ths = await t1s.locator("table.r2-table thead th").allTextContents();
    eok("演示表格: 自定义列标题生效(n/位置 x[n]/响应 y[n]/x[n]/10)", JSON.stringify(ths) === JSON.stringify(["n", "位置 x[n]", "响应 y[n]", "x[n]/10"]), JSON.stringify(ths));
    eok("演示表格: 12 行、第 12 行 x[n] unselected 102、第 4 行 y[n] missing、第 5 行 5", await t1s.locator("table.r2-table tbody tr").count() === 12 && await t1s.locator('tr[data-row-key="12"] td[data-col-key="c1"]').getAttribute("data-state") === "unselected" && (await t1s.locator('tr[data-row-key="12"] td[data-col-key="c1"]').textContent()).includes("102") && await t1s.locator('tr[data-row-key="4"] td[data-col-key="c2"]').getAttribute("data-state") === "missing" && (await t1s.locator('tr[data-row-key="5"] td[data-col-key="c2"]').textContent()).trim() === "5");
    await t1s.screenshot({ path: path.join(SHOT, "20-demo-table.png") });
    // 测量表格
    const t2 = byId.c_tbl_meas && byId.c_tbl_meas.result;
    eok("演示测量表格 c_tbl_meas: 4 行 3 列、单位 g/cm^3、第 4 行 d[k]>2.4 未选中保留 2.17", !!t2 && t2.kind === "table" && t2.rowKeys.length === 4 && t2.columns.length === 3 && t2.columns[1].unit === "g/cm^3" && t2.columns[1].cells[3].state === "unselected" && Math.abs(t2.columns[1].cells[3].value.value - 2.17) < 1e-12 && t2.columns[2].cells[3].state === "valid", JSON.stringify(t2 ? { r: t2.rowKeys.length, c: t2.columns.length, u: t2.columns[1].unit, st: t2.columns[1].cells[3].state, e: byId.c_tbl_meas.errors } : byId.c_tbl_meas.errors));
    if (t2) {
      const t2s = pg.locator('section.cell[data-cell-id="c_tbl_meas"]');
      await t2s.locator("table.r2-table").waitFor({ timeout: 10000 });
      eok("演示测量表格: 渲染误差/单位/d[k]>2.4 未选中", (await t2s.locator('tr[data-row-key="1"] td[data-col-key="c1"]').textContent()).includes("(2.410 ± 0.030) g/cm^3") && await t2s.locator('tr[data-row-key="4"] td[data-col-key="c1"]').getAttribute("data-state") === "unselected" && (await t2s.locator('tr[data-row-key="4"] td[data-col-key="c1"]').textContent()).includes("⊘"), await t2s.locator('tr[data-row-key="4"] td[data-col-key="c1"]').textContent());
      // LaTeX: 未选中行输出空单元格,单位与 ± 自动
      await t2s.getByRole("button", { name: "预览 LaTeX" }).click();
      await pg.waitForFunction(() => { const pre = document.querySelector('section.cell[data-cell-id="c_tbl_meas"] pre.r2-latex-preview'); return pre && pre.getAttribute("data-latex-ok") === "1"; }, null, { timeout: 15000 });
      const latex2 = await t2s.locator("pre.r2-latex-preview").textContent();
      eok("演示测量表格 LaTeX: 含 ±、单位、隐藏未选中值 2.17 但仍保留 4 行", latex2.includes("\\pm") && latex2.includes("\\mathrm{g/cm^{3}}") && !latex2.includes("2.17") && latex2.split("\n").filter((l) => l.trim().endsWith("\\\\") && !l.trim().startsWith("\\hline")).length === 5, latex2);
      await t2s.screenshot({ path: path.join(SHOT, "21-demo-table-meas.png") });
    }
    // 散点
    const sManual = byId.c_s_manual && byId.c_s_manual.result;
    const sFormula = byId.c_s_formula && byId.c_s_formula.result;
    const sFilter = byId.c_s_filter && byId.c_s_filter.result;
    const sCos = byId.c_s_cos && byId.c_s_cos.result;
    {
      const fsec = pg.locator('section.cell[data-cell-id="c_s_formula"]');
      await fsec.locator("svg.r2-scatter-svg").waitFor({ timeout: 12000 });
      eok("演示公式散点: 三字段预填 x[n]/y[n]/n in 1..12(界面与文本等价)", await fsec.getByRole("textbox", { name: "横轴表达式" }).inputValue() === "x[n]" && await fsec.getByRole("textbox", { name: "纵轴表达式" }).inputValue() === "y[n]" && await fsec.getByRole("textbox", { name: "数据选集" }).inputValue() === "n in 1..12", JSON.stringify([await fsec.getByRole("textbox", { name: "横轴表达式" }).inputValue(), await fsec.getByRole("textbox", { name: "纵轴表达式" }).inputValue(), await fsec.getByRole("textbox", { name: "数据选集" }).inputValue()]));
    }
    eok("演示散点: 手动 3 点 / 公式 11 点跳过 1 / 筛选 10 点跳过 1 / cos-sin 4 点", !!sManual && sManual.points.length === 3 && !!sFormula && sFormula.points.length === 11 && sFormula.skippedCount === 1 && !!sFilter && sFilter.points.length === 10 && sFilter.skippedCount === 1 && !!sCos && sCos.points.length === 4 && sCos.skippedCount === 0, JSON.stringify({ m: sManual && sManual.points && sManual.points.length, f: sFormula && sFormula.points && sFormula.points.length, fs: sFormula && sFormula.skippedCount, fl: sFilter && sFilter.points && sFilter.points.length, c: sCos && sCos.points && sCos.points.length, ef: byId.c_s_formula && byId.c_s_formula.errors, efl: byId.c_s_filter && byId.c_s_filter.errors }));
    for (const [id, name] of [["c_s_manual", "22-demo-scatter-manual.png"], ["c_s_formula", "23-demo-scatter-formula.png"], ["c_s_filter", "24-demo-scatter-filter.png"], ["c_s_cos", "25-demo-scatter-cos.png"], ["c_s_table", "26-demo-scatter-table.png"]]) {
      const sec = pg.locator(`section.cell[data-cell-id="${id}"]`);
      try { await sec.locator("svg.r2-scatter-svg").waitFor({ timeout: 8000 }); await sec.scrollIntoViewIfNeeded(); await pg.waitForTimeout(200); await sec.screenshot({ path: path.join(SHOT, name) }); } catch (e) { /* 断言已覆盖 */ }
    }
    const tsrc = byId.c_s_table;
    await pg.waitForFunction(async () => {
      try { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells.find((c) => c.id === "c_s_table"); return c && c._r2Scatter && c._r2Scatter.getModel().mode === "table" && c._r2Scatter.getModel().points.length === 10 && c._r2Scatter.getModel().skippedCount === 2; } catch (e) { return false; }
    }, null, { timeout: 15000, polling: 150 });
    eok("演示表格数据源散点: scatter[] + scatterUI 恢复为 table 模式 → 10 点、跳过 2", true);
    const tsec = pg.locator('section.cell[data-cell-id="c_s_table"]');
    const tk = await tsec.locator(".r2-scatter-skipped").textContent();
    eok("演示表格数据源散点: 跳过原因(行4 y缺测 / 行12 x未选中)", tk.includes("跳过 2 个点") && tk.includes("行 4") && tk.includes("缺测") && tk.includes("行 12") && tk.includes("未选中"), tk);
    await shot(pg, "27-demo-fullpage.png");
    eok("演示任务: 全程无页面/控制台错误", errs.length === 0, errs.slice(0, 6).join(" | "));
  } finally {
    try { await ctx3.close(); } catch (e) { /* ignore */ }
  }
}

/* ========================= 真实内核端到端 ========================= */
async function runKernelE2E() {
  const WEB = path.join(root, "web");
  // 新开干净页面(清 localStorage),从"插入"菜单创建演示任务,全部走真实 UI。
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true });
  const pg = await ctx2.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push("pageerror " + e.message));
  pg.on("console", (m) => { if (m.type() === "error") errs.push("console " + m.text()); });
  const eok = (name, cond, detail) => {
    if (cond) { passed += 1; console.log("  PASS " + name); }
    else { failed += 1; console.error("  FAIL " + name + (detail === undefined || detail === null ? "" : " — " + String(detail).slice(0, 800))); }
  };
  const getSt = () => pg.evaluate(async () => {
    const t = (await import("/js/page.mjs")).__test;
    return { cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result || null, errors: c.errors || [], stale: !!c.stale })), mode: t.state.kernel.mode, ok: t.state.lastRunOk };
  });
  const waitIdle = async (ms = 500) => {
    await pg.waitForFunction(async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        return t.state.running === null && t.state.lastRunOk !== null;
      } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 100 });
    await pg.waitForTimeout(ms);
  };
  const fillCell = async (index, source) => {
    const ta = pg.locator("textarea.cell-source").nth(index);
    await ta.click();
    await ta.fill(source);
    await pg.keyboard.press("Enter");
    await waitIdle(450);
  };
  const insertVia = async (label) => {
    await pg.getByRole("button", { name: "插入 ▾" }).click();
    await pg.getByRole("button", { name: label }).click();
    await pg.waitForTimeout(300);
    await waitIdle(500);
  };

  try {
    await pg.goto(url);
    await pg.waitForSelector("textarea.cell-source");
    await pg.waitForFunction(async () => {
      try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch (e) { return false; }
    }, null, { timeout: 20000, polling: 200 });

    // 1) 通过"插入"菜单创建表格环境(模板),再替换为 §6 示例任务
    await insertVia("插入表格 table[...]");
    let st = await getSt();
    eok("E2E: 插入菜单创建表格环境(源码为 table[...] 模板)", st.cells.some((c) => c.source.startsWith("table[") && c.source.includes("n in 1..12")), st.cells.map((c) => c.source).join(" | "));
    try { await pg.waitForFunction(() => document.querySelectorAll("table.r2-table tbody tr").length === 12, null, { timeout: 15000, polling: 150 }); } catch (e) { /* 断言下面报 */ }
    eok("E2E: 插入后表格已求值并渲染", await pg.locator("table.r2-table tbody tr").count() === 12, "rows=" + await pg.locator("table.r2-table tbody tr").count() + " cells=" + JSON.stringify(st.cells.map((c) => ({ e: c.errors, r: c.result && c.result.kind }))));
    await shot(pg, "10-e2e-inserted-table-template.png");

    // 填入完整 §6 示例:一个单元格一条语句(x、y、table 各自一行)
    const xSource = "x = {10,20,30,40,50,60,70,80,90,95,99,102}";
    const ySource = "y = {1,2,3,_,5,6,7,8,9,10,11,12}";
    const demoTable = ["table[", "  n in 1..12", "  x[n], x[n] < 100", "  y[n]", "  x[n]/10", "]"].join("\n");
    await fillCell(0, xSource);
    await fillCell(1, ySource);
    await fillCell(2, demoTable);
    await pg.waitForFunction(async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        const c = t.state.cells.find((c) => c.result && c.result.kind === "table");
        return c && c.result.rowKeys && c.result.rowKeys.length === 12 && c.result.columns.length === 4;
      } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 150 });
    st = await getSt();
    const tcellE = st.cells.find((c) => c.result && c.result.kind === "table");
    if (!tcellE) {
      throw new Error("演示表格没有求值成功: " + JSON.stringify(st.cells.map((c) => ({ s: c.source.slice(0, 30), e: c.errors }))));
    }
    eok("E2E: 演示表格 12 行、4 列(定义域 + 3 输入列)", tcellE.result.rowKeys.length === 12 && tcellE.result.columns.length === 4, JSON.stringify({ rows: tcellE.result.rowKeys.length, cols: tcellE.result.columns.length }));
    eok("E2E: rowKeys = 1..12", tcellE.result.rowKeys.join(",") === "1,2,3,4,5,6,7,8,9,10,11,12");
    const tblSection = pg.locator(`section.cell[data-cell-id="${tcellE.id}"]`);
    await tblSection.locator("table.r2-table").waitFor({ timeout: 10000 });
    eok("E2E: 表格 UI 渲染 12 行 4 列", await tblSection.locator("table.r2-table tbody tr").count() === 12 && await tblSection.locator("table.r2-table thead th").count() === 4);
    eok("E2E: 第 12 行 x[n] unselected 保留 102", await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c1"]').getAttribute("data-state") === "unselected" && (await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c1"]').textContent()).includes("102"), await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c1"]').textContent());
    eok("E2E: 第 12 行 y[n] 正常显示 12", await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c2"]').getAttribute("data-state") === "valid" && (await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c2"]').textContent()).trim() === "12");
    eok("E2E: 第 4 行 y[n] missing,第 5 行 y[n]=5", await tblSection.locator('tr[data-row-key="4"] td[data-col-key="c2"]').getAttribute("data-state") === "missing" && (await tblSection.locator('tr[data-row-key="5"] td[data-col-key="c2"]').textContent()).trim() === "5");
    eok("E2E: 第 4 行 x[n]/10 仍有效=4", await tblSection.locator('tr[data-row-key="4"] td[data-col-key="c3"]').getAttribute("data-state") === "valid" && (await tblSection.locator('tr[data-row-key="4"] td[data-col-key="c3"]').textContent()).includes("4"));
    await shot(pg, "11-e2e-table-demo.png");

    // 2) 隐藏 n:12 行不变,列数 4→3
    await tblSection.getByRole("checkbox", { name: "显示列 n" }).uncheck();
    await pg.waitForTimeout(200);
    eok("E2E: 隐藏 n 后仍 12 行", await tblSection.locator("table.r2-table tbody tr").count() === 12);
    eok("E2E: 隐藏 n 后列数 3", await tblSection.locator("table.r2-table thead th").count() === 3);
    eok("E2E: 隐藏 n 后第 12 行 x[n] 仍 unselected 102", await tblSection.locator('tr[data-row-key="12"] td[data-col-key="c1"]').getAttribute("data-state") === "unselected");

    // 3) LaTeX 预览/复制/下载(隐藏 n)
    await tblSection.getByRole("button", { name: "预览 LaTeX" }).click();
    await pg.waitForFunction(() => {
      const pre = document.querySelector("pre.r2-latex-preview");
      return pre && pre.getAttribute("data-latex-ok") === "1";
    }, null, { timeout: 15000 });
    let latex = await tblSection.locator("pre.r2-latex-preview").textContent();
    eok("E2E LaTeX: 隐藏 n 后 3 列 → 每行 2 个 &", latex.split("\n").filter((l) => l.trim().endsWith("\\\\") && !l.trim().startsWith("\\hline")).every((l) => l.split(" & ").length - 1 === 2), latex.slice(0, 500));
    eok("E2E LaTeX: 12 行数据全部保留(含缺测/未选中)", (() => { const rows = latex.split("\n").filter((l) => l.trim().endsWith("\\\\") && !l.trim().startsWith("\\textbf") && !l.trim().startsWith("\\hline")); return rows.length === 12; })(), "rows=" + latex.split("\n").filter((l) => l.trim().endsWith("\\\\")).length);
    eok("E2E LaTeX: 缺测/未选中输出空单元格,不输出 102/7 等", latex.includes("$40$ &  & $4$ \\\\") && latex.includes(" & $12$ & $10.2$ \\\\") && !latex.includes("102") && !latex.includes("\\color"), latex);
    eok("E2E LaTeX: 隐藏列不输出(无 \\textbf{n})", !latex.includes("\\textbf{n}"));
    eok("E2E LaTeX: 表头含单位与转义", latex.includes("\\textbf{x[n]}") && latex.includes("\\textbf{y[n]}") && latex.includes("\\textbf{x[n]/10}"), latex.slice(0, 300));
    await shot(pg, "12-e2e-table-hidden-latex.png");

    // 复制(当前隐藏 n)
    await tblSection.getByRole("button", { name: "复制 LaTeX" }).click();
    await pg.waitForTimeout(600);
    let clip = await pg.evaluate(() => navigator.clipboard.readText());
    // Windows 剪贴板会把 LF 规范成 CRLF;比较前统一换行
    eok("E2E LaTeX: 复制到剪贴板 = 预览文本", clip.replace(/\r\n/g, "\n") === latex.replace(/\r\n/g, "\n"), JSON.stringify(clip.slice(0, 120)));
    // 下载 .tex
    {
      const dlP = pg.waitForEvent("download", { timeout: 15000 });
      await tblSection.getByRole("button", { name: "下载 .tex" }).click();
      const dl = await dlP;
      const txt = fs.readFileSync(await dl.path(), "utf8");
      eok("E2E LaTeX: 下载 .tex 为 UTF-8 tabular 且与预览一致", dl.suggestedFilename().endsWith(".tex") && txt.trim() === latex.trim(), dl.suggestedFilename());
    }

    // 自定义标题 + 格式 + 恢复 n 显示 → 真实 LaTeX 文本
    await tblSection.getByRole("checkbox", { name: "显示列 n" }).check();
    await tblSection.getByRole("textbox", { name: "列 x[n] 标题" }).fill("位置 & %");
    await tblSection.getByRole("textbox", { name: "列 x[n] 标题" }).press("Tab");
    await tblSection.getByRole("combobox", { name: "列 x[n]/10 格式" }).selectOption("fixed:1");
    await pg.waitForTimeout(500);
    // 重新生成预览(变更后自动刷新)
    await pg.waitForFunction(() => {
      const pre = document.querySelector("pre.r2-latex-preview");
      return pre && pre.getAttribute("data-latex-ok") === "1" && pre.textContent.includes("\\textbf{位置 \\& \\%}");
    }, null, { timeout: 15000 });
    latex = await tblSection.locator("pre.r2-latex-preview").textContent();
    eok("E2E LaTeX: 自定义标题转义 &/%", latex.includes("\\textbf{位置 \\& \\%}"));
    eok("E2E LaTeX: 列格式 fixed:1 生效(x[4]/10=4.0)", latex.includes("$4.0$"), latex.split("\n").find((l) => l.startsWith("$4$")));
    eok("E2E LaTeX: 恢复 n 后每行 3 个 &、4 列", (() => { const rows = latex.split("\n").filter((l) => l.trim().endsWith("\\\\") && !l.trim().startsWith("\\hline")); return rows.length === 13 && rows.every((l) => l.split(" & ").length - 1 === 3); })(), "rowlines=" + latex.split("\n").filter((l) => l.trim().endsWith("\\\\")).length);
    // 恢复标题/格式,便于持久化与后续
    await tblSection.getByRole("textbox", { name: "列 x[n] 标题" }).fill("");
    await tblSection.getByRole("textbox", { name: "列 x[n] 标题" }).press("Tab");
    await tblSection.getByRole("combobox", { name: "列 x[n]/10 格式" }).selectOption("auto");
    await pg.waitForTimeout(400);

    // 4) 插入手动散点(模板 scatter[{{1,2}...}])
    await insertVia("插入散点图(手动逐点)");
    st = await getSt();
    const manualCell = st.cells.find((c) => c.source === "scatter[{{1, 2}, {2, 4}, {3, 9}}]");
    eok("E2E: 插入手动散点单元格并求值(manual,3 点)", !!manualCell && !!manualCell.result && manualCell.result.mode === "manual" && manualCell.result.points.length === 3, manualCell ? JSON.stringify(manualCell.errors) : "missing");
    if (manualCell) {
      const ms = pg.locator(`section.cell[data-cell-id="${manualCell.id}"]`);
      await ms.locator("svg.r2-scatter-svg").waitFor({ timeout: 10000 });
      eok("E2E: 手动散点渲染 3 点、列表 3 行", await ms.locator("circle.r2-point").count() === 3 && await ms.locator(".r2-point-row").count() === 3);
      // 点击画布落点 (数据坐标中心;按实际像素位置反算期望值)
      const svgM = ms.locator("svg.r2-scatter-svg");
      await svgM.scrollIntoViewIfNeeded();
      const boxM = await svgM.boundingBox();
      const mPre = await pg.evaluate(async (id) => { const t = (await import("/js/page.mjs")).__test; return t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); }, manualCell.id);
      await pg.mouse.click(boxM.x + (381 / 720) * boxM.width, boxM.y + (216 / 440) * boxM.height);
      await pg.waitForTimeout(250);
      eok("E2E: 手动散点点击画布新增点(4 点)且写入坐标列表", await ms.locator("circle.r2-point").count() === 4 && await ms.locator(".r2-point-row").count() === 4);
      const mModel = await pg.evaluate(async (id) => {
        const t = (await import("/js/page.mjs")).__test;
        return t.state.cells.find((c) => c.id === id)._r2Scatter.getModel();
      }, manualCell.id);
      const expE2EX = Math.round((mPre.xLo + ((381 - 68) / (720 - 68 - 26)) * (mPre.xHi - mPre.xLo)) * 1e4) / 1e4;
      const expE2EY = Math.round((mPre.yHi - ((216 - 50) / (440 - 50 - 58)) * (mPre.yHi - mPre.yLo)) * 1e4) / 1e4;
      eok("E2E: 点击落点 = 当前数据坐标(中心附近)", mModel.points.length === 4 && Math.abs(mModel.points[3].x - expE2EX) < 0.02 && Math.abs(mModel.points[3].y - expE2EY) < 0.02, JSON.stringify(mModel.points[3]) + " exp " + expE2EX + "," + expE2EY);
      // 精确编辑第 4 点 → (5,10)
      await ms.getByRole("spinbutton", { name: "点 4 横坐标" }).fill("5");
      await ms.getByRole("spinbutton", { name: "点 4 横坐标" }).press("Tab");
      await pg.waitForTimeout(150);
      await ms.getByRole("spinbutton", { name: "点 4 纵坐标" }).fill("10");
      await ms.getByRole("spinbutton", { name: "点 4 纵坐标" }).press("Tab");
      await pg.waitForTimeout(300);
      eok("E2E: 手动点精确编辑 → 圆点 data-x=5,data-y=10", await ms.locator('circle.r2-point[data-point-index="3"]').getAttribute("data-x") === "5" && await ms.locator('circle.r2-point[data-point-index="3"]').getAttribute("data-y") === "10");
      await shot(pg, "13-e2e-scatter-manual.png");
    }

    // 5) 插入公式散点(cos/sin 4 点)
    await insertVia("插入散点图(公式模式)");
    st = await getSt();
    const cosCell = st.cells.find((c) => c.source.startsWith("scatter[cos[t]"));
    eok("E2E: 公式模板 scatter[cos[t],sin[t],t in {0,1,2,3}] → 4 点", !!cosCell && !!cosCell.result && cosCell.result.mode === "formula" && cosCell.result.points.length === 4 && cosCell.result.skippedCount === 0, cosCell ? JSON.stringify({ r: cosCell.result && cosCell.result.points.length, e: cosCell.errors }) : "missing");
    if (cosCell) {
      const cs = pg.locator(`section.cell[data-cell-id="${cosCell.id}"]`);
      await cs.locator("svg.r2-scatter-svg").waitFor({ timeout: 10000 });
      eok("E2E: 公式散点 SVG 4 点、坐标轴名 cos[t]/sin[t]", await cs.locator("circle.r2-point").count() === 4 && (await cs.locator(".r2-axis-x").textContent()) === "cos[t]" && (await cs.locator(".r2-axis-y").textContent()) === "sin[t]", await cs.locator(".r2-axis-x").textContent() + " / " + await cs.locator(".r2-axis-y").textContent());
      // 界面字段与文本等价:加载后三字段应预填当前源码中的 x/y/选集(回归:camelCase xExpr/yExpr)
      eok("E2E: 公式界面字段预填(横轴 cos[t]/纵轴 sin[t]/选集 t in {0, 1, 2, 3})", await cs.getByRole("textbox", { name: "横轴表达式" }).inputValue() === "cos[t]" && await cs.getByRole("textbox", { name: "纵轴表达式" }).inputValue() === "sin[t]" && await cs.getByRole("textbox", { name: "数据选集" }).inputValue() === "t in {0, 1, 2, 3}", JSON.stringify([await cs.getByRole("textbox", { name: "横轴表达式" }).inputValue(), await cs.getByRole("textbox", { name: "纵轴表达式" }).inputValue(), await cs.getByRole("textbox", { name: "数据选集" }).inputValue()]));
      // 界面字段与文本等价:改为 scatter[t, t*t, t in 1..5] 并应用
      await cs.getByRole("textbox", { name: "横轴表达式" }).fill("t");
      await cs.getByRole("textbox", { name: "纵轴表达式" }).fill("t*t");
      await cs.getByRole("textbox", { name: "数据选集" }).fill("t in 1..5");
      await cs.getByRole("button", { name: "应用公式" }).click();
      await waitIdle(600);
      st = await getSt();
      const changed = st.cells.find((c) => c.id === cosCell.id);
      eok("E2E: 应用公式重写源码为 scatter[t, t*t, t in 1..5]", changed.source === "scatter[t, t*t, t in 1..5]" && changed.result && changed.result.points.length === 5, changed.source + " / " + JSON.stringify(changed.errors));
      await cs.locator("svg.r2-scatter-svg").waitFor({ timeout: 10000 });
      eok("E2E: 更新后 5 点,自动范围 1..5 / 1..25", await cs.locator("circle.r2-point").count() === 5 && await pg.evaluate(async (id) => { const t = (await import("/js/page.mjs")).__test; const m = t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); return m.xLo === 1 && m.xHi === 5 && m.yLo === 1 && m.yHi === 25; }, cosCell.id));
      await shot(pg, "14-e2e-scatter-formula-cos.png");
    }

    // 6) 公式散点引用表格数据数组 x/y(§7 示例 11 点 / 10 点)
    const insertAfter = async (anchorIndex, source) => {
      // 通过"插入"菜单创建会复用空行;这里直接在末尾找空行/新增并改写
      await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; t.state.cells.push(t.makeCell("")); t.renderCells(); });
      const idx = (await getSt()).cells.length - 1;
      await fillCell(idx, source);
    };
    // 手动散点/公式已有多个空行被复用;往后追加
    await insertAfter(0, "scatter[x[n], y[n], n in 1..12]");
    await pg.waitForFunction(async () => {
      try { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells.find((c) => c.source === "scatter[x[n], y[n], n in 1..12]"); return c && c.result && c.result.mode === "formula" && c.result.points.length === 11; } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 150 });
    st = await getSt();
    const f1 = st.cells.find((c) => c.source === "scatter[x[n], y[n], n in 1..12]");
    eok("E2E: scatter[x[n],y[n],n in 1..12] → 11 点、跳过 1(y[4] 缺测)", !!f1 && f1.result.points.length === 11 && f1.result.skippedCount === 1 && f1.result.skippedReason.includes("n=4") && f1.result.skippedReason.includes("y 缺测"), f1 ? JSON.stringify({ n: f1.result && f1.result.points.length, sc: f1.result && f1.result.skippedCount, sr: f1.result && f1.result.skippedReason, e: f1.errors }) : "missing");
    eok("E2E: 11 点保持原行键(不含 4)", f1 && f1.result.points.map((p) => p.key).join(",") === "1,2,3,5,6,7,8,9,10,11,12", f1 && f1.result && f1.result.points.map((p) => p.key).join(","));
    if (f1) {
      const fs1 = pg.locator(`section.cell[data-cell-id="${f1.id}"] svg.r2-scatter-svg`);
      await fs1.waitFor({ timeout: 10000 });
      const s1Info = await pg.locator(`section.cell[data-cell-id="${f1.id}"] .r2-scatter-skipped`).textContent();
      eok("E2E: 公式散点显示跳过数量与原因", s1Info.includes("跳过 1 个点") && s1Info.includes("n=4") && s1Info.includes("缺测"), s1Info);
      await pg.locator(`section.cell[data-cell-id="${f1.id}"] .r2-scatter-info`).scrollIntoViewIfNeeded();
      await pg.locator(`section.cell[data-cell-id="${f1.id}"] circle.r2-point[data-key="1"]`).hover();
      await pg.waitForTimeout(150);
      const i1 = await pg.locator(`section.cell[data-cell-id="${f1.id}"] .r2-scatter-info`).textContent();
      eok("E2E: 公式散点悬停显示选集/行键/坐标", i1.includes("选集 n in 1..12") && i1.includes("行键 1") && i1.includes("坐标:(10, 1)"), i1);
      await shot(pg, "15-e2e-scatter-formula-table-arrays.png");
    }
    // 选集为筛选结果: (1..12)[i -> x[i] < 100] → 10 点
    await insertAfter(0, "scatter[x[n], y[n], n in (1..12)[i -> x[i] < 100]]");
    await pg.waitForTimeout(1200);
    st = await getSt();
    const f2 = st.cells.find((c) => c.source.includes("n in (1..12)[i -> x[i] < 100]"));
    if (!f2 || !f2.result) {
      failed += 1;
      console.error("  FAIL E2E: 筛选选集 scatter[x[n],y[n],n in (1..12)[i -> x[i] < 100]] 未得到结果 — " + JSON.stringify(f2 && f2.errors));
    } else {
      eok("E2E: 筛选选集按原行键成对 → 10 点、跳过 1(y[4] 缺测)", f2.result.mode === "formula" && f2.result.points.length === 10 && f2.result.skippedCount === 1 && f2.result.points.map((p) => p.key).join(",") === "1,2,3,5,6,7,8,9,10,11", JSON.stringify({ n: f2.result.points.length, keys: f2.result.points.map((p) => p.key), sc: f2.result.skippedCount, sr: f2.result.skippedReason }));
      await pg.locator(`section.cell[data-cell-id="${f2.id}"] svg.r2-scatter-svg`).waitFor({ timeout: 10000 });
      eok("E2E: 筛选选集 SVG 渲染 10 点", await pg.locator(`section.cell[data-cell-id="${f2.id}"] circle.r2-point`).count() === 10);
    }

    // 7) 表格数据源散点: 从演示表格取 x[n],y[n] 两列 + 所选行
    await insertVia("插入散点图(表格数据源)");
    await pg.waitForTimeout(800);
    st = await getSt();
    const tableCell = st.cells.find((c) => c.result && c.result.kind === "table");
    const tsrc = st.cells.find((c) => c.source === "scatter[{}]");
    eok("E2E: 插入表格数据源散点(scatter[{}] + UI 选表格)", !!tsrc && !!tsrc.result, tsrc ? JSON.stringify(tsrc.errors) : "missing");
    if (tsrc && tableCell) {
      const ts = pg.locator(`section.cell[data-cell-id="${tsrc.id}"]`);
      await ts.locator("svg.r2-scatter-svg").waitFor({ timeout: 10000 });
      await pg.waitForFunction(async (id) => {
        try { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells.find((c) => c.id === id); return c && c._r2Scatter && c._r2Scatter.getModel().mode === "table" && c._r2Scatter.getModel().points.length === 10; } catch (e) { return false; }
      }, tsrc.id, { timeout: 15000, polling: 150 });
      const modelT = await pg.evaluate(async (id) => { const t = (await import("/js/page.mjs")).__test; return t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); }, tsrc.id);
      eok("E2E: 表格数据源默认取 x[n]/y[n] → 10 点、跳过 2(行4 y缺测,行12 x未选中)", modelT.points.length === 10 && modelT.skippedCount === 2 && modelT.xLabel === "x[n]" && modelT.yLabel === "y[n]", JSON.stringify({ n: modelT.points.length, s: modelT.skippedCount, sk: modelT.skipped, x: modelT.xLabel, y: modelT.yLabel }));
      const skT = await ts.locator(".r2-scatter-skipped").textContent();
      eok("E2E: 表格数据源显示跳过数量与原因", skT.includes("跳过 2 个点") && skT.includes("行 4") && skT.includes("缺测") && skT.includes("行 12") && skT.includes("未选中"), skT);
      await ts.locator('circle.r2-point[data-key="1"]').hover();
      await pg.waitForTimeout(150);
      const infoT = await ts.locator(".r2-scatter-info").textContent();
      eok("E2E: 表格数据源悬停显示表格/行键/坐标", infoT.includes("表格 " + tableCell.id) && infoT.includes("行键 1") && infoT.includes("坐标:(10, 1)"), infoT);
      await shot(pg, "16-e2e-scatter-table-source.png");

      // 行选择: 清空后只选 1,2,3,4 → 行 4 跳过 → 3 点
      await ts.getByRole("button", { name: "清空所选行" }).click();
      await pg.waitForTimeout(250);
      eok("E2E: 清空所选行 → 0 点", await ts.locator("circle.r2-point").count() === 0);
      for (const key of ["1", "2", "3", "4"]) { await ts.getByRole("checkbox", { name: "行 " + key, exact: true }).check(); await pg.waitForTimeout(200); }
      await pg.waitForFunction(async (id) => { try { const t = (await import("/js/page.mjs")).__test; const m = t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); return m.points.length === 3 && m.skippedCount === 1; } catch (e) { return false; } }, tsrc.id, { timeout: 15000, polling: 150 });
      eok("E2E: 所选行 1–4 → 3 点、跳过 1(行 4 y 缺测)", true);
      await ts.getByRole("button", { name: "全选行" }).click();
      await pg.waitForTimeout(400);
      eok("E2E: 全选行恢复 10 点、跳过 2", await ts.locator("circle.r2-point").count() === 10);

      // 8) 源数据修改后刷新图表: y[4] 由 _ 改为 4 → 表格散点 11 点,公式散点 12 点
      const xIdx = st.cells.findIndex((c) => c.source.startsWith("x = {10,20"));
      const yIdx = st.cells.findIndex((c) => c.source.startsWith("y = {1,2,3,_"));
      eok("E2E: 找到 x/y 数组定义行", xIdx >= 0 && yIdx >= 0, xIdx + "," + yIdx);
      if (xIdx >= 0 && yIdx >= 0) {
        await fillCell(yIdx, "y = {1,2,3,4,5,6,7,8,9,10,11,12}");
        await pg.waitForFunction(async (id) => {
          try { const t = (await import("/js/page.mjs")).__test; const m = t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); return m.mode === "table" && m.points.length === 11 && m.skippedCount === 1; } catch (e) { return false; }
        }, tsrc.id, { timeout: 30000, polling: 150 });
        st = await getSt();
        const f1b = st.cells.find((c) => c.source === "scatter[x[n], y[n], n in 1..12]");
        eok("E2E: 改 y[4]=4 后公式散点刷新为 12 点、跳过 0", !!f1b && f1b.result.points.length === 12 && f1b.result.skippedCount === 0, f1b ? JSON.stringify({ n: f1b.result && f1b.result.points.length, s: f1b.result && f1b.result.skippedCount, e: f1b.errors }) : "missing");
        eok("E2E: 改 y[4]=4 后表格数据源刷新为 11 点、跳过 1(行12 x未选中)", await pg.locator(`section.cell[data-cell-id="${tsrc.id}"] circle.r2-point`).count() === 11);
        const skT2 = await pg.locator(`section.cell[data-cell-id="${tsrc.id}"] .r2-scatter-skipped`).textContent();
        eok("E2E: 刷新后跳过原因只剩行 12 x 未选中", skT2.includes("跳过 1 个点") && skT2.includes("行 12") && skT2.includes("未选中") && !skT2.includes("行 4"), skT2);
        await shot(pg, "17-e2e-scatter-source-refresh.png");
        // 还原 y[4] = _
        await fillCell(yIdx, "y = {1,2,3,_,5,6,7,8,9,10,11,12}");
        await pg.waitForFunction(async (id) => {
          try { const t = (await import("/js/page.mjs")).__test; const m = t.state.cells.find((c) => c.id === id)._r2Scatter.getModel(); return m.mode === "table" && m.points.length === 10 && m.skippedCount === 2; } catch (e) { return false; }
        }, tsrc.id, { timeout: 30000, polling: 150 });
        eok("E2E: 还原 y[4]=_ 后表格数据源回到 10 点、跳过 2", true);
      }
    }

    // 9) 持久化/刷新恢复:表格隐藏列 + 公式/手动点/视图 + 表格数据源
    // 先设置手动散点标题、给表格隐藏 n、给一个散点标题
    const stBefore = await getSt();
    const manualB = stBefore.cells.find((c) => c.source === "scatter[{{1, 2}, {2, 4}, {3, 9}}]");
    const cosB = stBefore.cells.find((c) => c.source === "scatter[t, t*t, t in 1..5]");
    const tableB = stBefore.cells.find((c) => c.result && c.result.kind === "table");
    if (manualB) {
      const ms = pg.locator(`section.cell[data-cell-id="${manualB.id}"]`);
      await ms.getByRole("textbox", { name: "图表标题" }).fill("手动回放图");
      await ms.getByRole("textbox", { name: "图表标题" }).press("Tab");
      await pg.waitForTimeout(300);
    }
    if (cosB) {
      const cs = pg.locator(`section.cell[data-cell-id="${cosB.id}"]`);
      await cs.getByRole("spinbutton", { name: "纵轴范围最大" }).fill("30");
      await cs.getByRole("spinbutton", { name: "纵轴范围最大" }).press("Tab");
      await pg.waitForTimeout(300);
    }
    if (tableB) {
      await pg.locator(`section.cell[data-cell-id="${tableB.id}"]`).getByRole("checkbox", { name: "显示列 n" }).uncheck();
      await pg.waitForTimeout(350);
    }
    // 等待保存完成(commit 异步)
    await pg.waitForTimeout(1200);
    const beforeReload = await pg.evaluate(async () => { const t = (await import("/js/page.mjs")).__test; await t.saveDraftNow(); return { n: t.state.cells.length, settings: JSON.parse(JSON.stringify(t.state.projectSettings)), cells: t.state.cells.map((c) => ({ id: c.id, source: c.source })) }; });
    await pg.reload();
    await pg.waitForSelector("textarea.cell-source");
    await pg.waitForFunction(async () => { try { const t = (await import("/js/page.mjs")).__test; return t.state.kernel.mode === "worker" && t.state.cells.some((c) => c.result); } catch (e) { return false; } }, null, { timeout: 30000, polling: 200 });
    // 等待结果重放完成:散点/表格组件重新出现
    await pg.waitForFunction(async () => {
      try {
        const t = (await import("/js/page.mjs")).__test;
        const kinds = t.state.cells.filter((c) => c.result).map((c) => c.result.kind);
        return t.state.running === null && kinds.filter((k) => k === "table").length >= 1 && kinds.filter((k) => k === "scatter").length >= 3;
      } catch (e) { return false; }
    }, null, { timeout: 30000, polling: 200 });
    await pg.waitForTimeout(900);
    const stR = await getSt();
    const tableR = stR.cells.find((c) => c.result && c.result.kind === "table");
    eok("E2E 持久化: 刷新后表格仍 12 行且 n 列隐藏设置保留", !!tableR && tableR.result.rowKeys.length === 12 && await pg.locator(`section.cell[data-cell-id="${tableR.id}"]`).getByRole("checkbox", { name: "显示列 n" }).isChecked() === false);
    eok("E2E 持久化: 表格仍渲染 3 列(隐藏 n)", await pg.locator(`section.cell[data-cell-id="${tableR.id}"] table.r2-table thead th`).count() === 3);
    const manualR = stR.cells.find((c) => c.source === "scatter[{{1, 2}, {2, 4}, {3, 9}}]");
    if (manualR) {
      const msR = pg.locator(`section.cell[data-cell-id="${manualR.id}"]`);
      await msR.locator("svg.r2-scatter-svg").waitFor({ timeout: 10000 });
      eok("E2E 持久化: 手动点(4 个编辑后的点)恢复", await msR.locator("circle.r2-point").count() === 4 && await msR.getByRole("spinbutton", { name: "点 4 横坐标" }).inputValue() === "5" && await msR.getByRole("spinbutton", { name: "点 4 纵坐标" }).inputValue() === "10", "count=" + await msR.locator("circle.r2-point").count());
      eok("E2E 持久化: 自定义标题恢复", (await msR.locator("svg.r2-scatter-svg .r2-chart-title").textContent()) === "手动回放图");
    } else {
      eok("E2E 持久化: 手动散点 cell 恢复", false);
    }
    const cosR = stR.cells.find((c) => c.source === "scatter[t, t*t, t in 1..5]");
    if (cosR) {
      eok("E2E 持久化: 公式散点单元格源码恢复并求值", !!cosR.result && cosR.result.points.length === 5);
      eok("E2E 持久化: 自定义纵轴范围 30 恢复", await pg.evaluate(async (id) => { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells.find((c) => c.id === id); return c && c._r2Scatter && c._r2Scatter.getModel().yHi === 30; }, cosR.id));
    }
    const tsrcR = stR.cells.find((c) => c.source === "scatter[{}]");
    if (tsrcR && tableR) {
      await pg.waitForFunction(async (id) => { try { const t = (await import("/js/page.mjs")).__test; const c = t.state.cells.find((c) => c.id === id); return c && c._r2Scatter && c._r2Scatter.getModel().mode === "table" && c._r2Scatter.getModel().points.length === 10; } catch (e) { return false; } }, tsrcR.id, { timeout: 15000, polling: 150 });
      eok("E2E 持久化: 表格数据源(10 点/跳过 2)恢复并可继续编辑", await pg.locator(`section.cell[data-cell-id="${tsrcR.id}"] circle.r2-point`).count() === 10);
      // 继续编辑: 点"放大"仍有效
      await pg.locator(`section.cell[data-cell-id="${tsrcR.id}"]`).getByRole("button", { name: "放大图表" }).click();
      await pg.waitForTimeout(250);
      eok("E2E 持久化: 恢复后可继续交互(放大)", await pg.evaluate(async (id) => { const t = (await import("/js/page.mjs")).__test; return t.state.cells.find((c) => c.id === id)._r2Scatter.getModel().zoom > 1; }, tsrcR.id));
    }
    await shot(pg, "18-e2e-after-reload.png");
    eok("E2E: 全程无页面/控制台错误", errs.length === 0, errs.slice(0, 6).join(" | "));
  } finally {
    try { await ctx2.close(); } catch (e) { /* ignore */ }
  }
}
