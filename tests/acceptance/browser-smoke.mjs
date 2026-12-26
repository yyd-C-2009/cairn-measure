// Cairn Measure 浏览器冒烟(临时验收脚本,使用本机 Chrome + Cairn/editor 内的 playwright)
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// 可选依赖:playwright(默认用 Cairn/editor 内的副本;可设 CAIRN_PLAYWRIGHT_DIR 指向任意安装处)
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SHOT = process.env.CAIRN_SMOKE_SHOT || path.join(os.tmpdir(), "cairn-smoke.png");

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.join(WEB, p);
  if (!f.startsWith(path.resolve(WEB)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("nf"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/index.html`;

let passed = 0, failed = 0;
const ok = (name, cond, detail) => { if (cond) { passed++; console.log("  PASS " + name); } else { failed++; console.error("  FAIL " + name + (detail ? " — " + detail : "")); } };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push("console: " + m.text()); });

try {
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });

  // 首屏聚焦 + 真实内核
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains("cell-source"));
  ok("首屏:textarea 自动聚焦", focused);
  await page.waitForFunction(async () => {
    try {
      const m = await import("/js/page.mjs");
      return m.__test && m.__test.state.kernel.mode === "worker";
    } catch { return false; }
  }, null, { timeout: 25000, polling: 300 });
  const kernelMode = await page.evaluate(async () => (await import("/js/page.mjs")).__test.state.kernel.mode);
  ok("页面以 Worker 模式运行真实内核", kernelMode === "worker", kernelMode);
  const mockHidden = await page.evaluate(() => document.getElementById("mockBadge").classList.contains("hidden"));
  ok("MOCK 徽标隐藏(真内核在跑)", mockHidden);

  // 逐行键入球密度 4 行
  const lines = ["m = 81 +/- 0.3 g", "r = 2 +/- 0.01 cm", "rho[m,r] := 3*m/(4*pi*r^3)", "rho[m,r]"];
  for (let i = 0; i < lines.length; i++) {
    await page.keyboard.type(lines[i], { delay: 6 });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(450);
  }
  await page.waitForFunction(() => document.querySelectorAll("textarea.cell-source").length >= 4, null, { timeout: 15000 });
  const vals = await page.evaluate(() => [...document.querySelectorAll("textarea.cell-source")].map((t) => t.value));
  ok("四行输入都保留原文", vals.slice(0, 4).join("|") === lines.join("|"), JSON.stringify(vals));

  // 等结果出现
  await page.waitForFunction(() => {
    const rs = [...document.querySelectorAll(".cell-result")];
    return rs.some((r) => /2\.417/.test(r.textContent || ""));
  }, null, { timeout: 30000 });
  const results = await page.evaluate(() => [...document.querySelectorAll(".cell-result")].map((r) => (r.textContent || "").replace(/\s+/g, " ").trim()));
  console.log("  results:", JSON.stringify(results));
  const rho = results.find((t) => /2\.417/.test(t)) || "";
  ok("结果显示 2.417", /2\.417/.test(rho), rho);
  ok("结果显示 0.037", /0\.037/.test(rho), rho);
  ok("结果显示单位 g/cm^3", /g\/cm\^3|g\/cm³/.test(rho), rho);
  const defRow = results.find((t) => /rho/.test(t)) || "";
  ok("公式行显示定义不产生数值结果", /rho/.test(defRow) && !/±/.test(defRow), defRow);

  // 保存状态
  await page.waitForFunction(() => /已保存/.test(document.body.textContent || ""), null, { timeout: 10000 });
  ok("出现“已保存”状态", true);

  // 刷新后恢复
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("textarea.cell-source", { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("textarea.cell-source").length >= 4, null, { timeout: 15000 });
  const vals2 = await page.evaluate(() => [...document.querySelectorAll("textarea.cell-source")].map((t) => t.value));
  ok("刷新后 4 行源码恢复", vals2.slice(0, 4).join("|") === lines.join("|"), JSON.stringify(vals2));
  await page.waitForFunction(() => [...document.querySelectorAll(".cell-result")].some((r) => /2\.417/.test(r.textContent || "")), null, { timeout: 30000 });
  ok("刷新后重算结果仍为 2.417", true);

  await page.screenshot({ path: SHOT, fullPage: true });
  console.log("  screenshot:", SHOT);
  ok("无页面/控制台错误", consoleErrors.filter((x) => !/favicon/.test(x)).length === 0, consoleErrors.slice(0, 5).join(" | "));
} catch (e) {
  failed++;
  console.error("  FAIL 冒烟异常:", e && e.message);
  try { await page.screenshot({ path: SHOT.replace(/\.png$/, "-fail.png"), fullPage: true }); } catch {}
  console.error("  consoleErrors:", consoleErrors.slice(0, 10));
} finally {
  await browser.close();
  server.close();
}
console.log(`\n[browser-smoke] passed ${passed}, failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
