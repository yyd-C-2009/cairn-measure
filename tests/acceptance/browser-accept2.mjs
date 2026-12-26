// Cairn Measure 浏览器验收 2:就地改历史行 / 显示定制不重算 / LaTeX 复制 / 错误行内 / 刷新保持
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
// 可选依赖:playwright + 本机 Chrome(可用 CAIRN_PLAYWRIGHT_DIR / CAIRN_CHROME 覆盖)
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SHOT = process.env.CAIRN_ACCEPT2_SHOT || path.join(os.tmpdir(), "cairn-accept2.png");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html"; const f = path.join(WEB, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
let passed = 0, failed = 0;
const ok = (name, cond, detail) => { if (cond) { passed++; console.log("  PASS " + name); } else { failed++; console.error("  FAIL " + name + (detail ? " — " + detail : "")); } };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });

const getState = () => page.evaluate(async () => {
  const t = (await import("/js/page.mjs")).__test;
  return {
    cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result || null, errors: c.errors || [], stale: !!c.stale })),
    mode: t.state.kernel.mode,
    lastRunOk: t.state.lastRunOk,
  };
});

try {
  await page.goto(url); await page.waitForSelector("textarea.cell-source");
  await page.waitForFunction(async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch { return false; } }, null, { timeout: 20000, polling: 200 });
  const lines = ["m = 81 +/- 0.3 g", "r = 2 +/- 0.01 cm", "rho[m,r] := 3*m/(4*pi*r^3)", "rho[m,r]"];
  for (const l of lines) { await page.keyboard.type(l, { delay: 4 }); await page.keyboard.press("Enter"); await page.waitForTimeout(350); }
  await page.waitForFunction(() => [...document.querySelectorAll(".cell-result")].some((r) => /2\.417/.test(r.textContent || "")), null, { timeout: 30000 });
  let st = await getState();
  const base = st.cells.find((c) => c.source === "rho[m,r]").result;
  ok("基线:底层结果 value=2.4171656982081604", Math.abs(base.value - 2.4171656982081604) < 1e-12);
  const txt0 = await page.evaluate(() => [...document.querySelectorAll(".cell-result")].map((r) => r.textContent).join(" || "));

  /* ---- 12:改显示精度(3 位)不重算 ---- */
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => (b.textContent || "").includes("显示")).click());
  await page.waitForSelector('input[name="cm-digits"][value="3"]', { timeout: 5000 });
  await page.locator('input[name="cm-digits"][value="3"]').check();
  await page.waitForTimeout(400);
  const txt1 = await page.evaluate(() => [...document.querySelectorAll(".cell-result")].map((r) => r.textContent).join(" || "));
  ok("12 改误差位数为 3 后显示文本变化", txt1 !== txt0, txt1);
  ok("12 显示含 0.0373(三位有效数字)", /0\.0373/.test(txt1), txt1);
  st = await getState();
  const after12 = st.cells.find((c) => c.source === "rho[m,r]").result;
  ok("12 底层结果数值未变(未重算)", JSON.stringify(after12) === JSON.stringify(base), JSON.stringify(after12));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  /* ---- 12:LaTeX 复制(r 行:含 \pm 与单位) ---- */
  const idxR0 = st.cells.findIndex((c) => c.source.startsWith("r = 2"));
  const r0Row = page.locator("section.cell").nth(idxR0);
  await r0Row.locator(".cell-result").hover();
  await r0Row.locator(".result-actions button", { hasText: "公式" }).click();
  await page.waitForTimeout(500);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  console.log("  clipboard:", JSON.stringify(clip));
  ok("12 LaTeX 复制含 \\pm 与单位排版", /\\pm/.test(clip) && /cm/.test(clip), clip);
  ok("12 LaTeX 由源码自动生成(无需手工排版)", /^r = \(2 \\pm 0\.01\)/.test(clip), clip);

  // 定义行 LaTeX(含 \cdot、\pi、幂)
  const idxDef = st.cells.findIndex((c) => c.source.includes(":="));
  const defRow = page.locator("section.cell").nth(idxDef);
  await defRow.locator(".cell-result").hover();
  await defRow.locator(".result-actions button", { hasText: "公式" }).click();
  await page.waitForTimeout(500);
  const clip2 = await page.evaluate(() => navigator.clipboard.readText());
  console.log("  clipboard(def):", JSON.stringify(clip2));
  ok("12 定义行 LaTeX 含 :=、\\cdot、\\pi 与幂", /:=/.test(clip2) && /\\cdot/.test(clip2) && /pi/.test(clip2) && /\^\{3\}/.test(clip2), clip2);

  /* ---- 01/07:就地改历史行 r=2→4,整页重放,中心值 1/8 ---- */
  const rIdx = (await getState()).cells.findIndex((c) => c.source.startsWith("r = 2"));
  const rTa = page.locator("textarea.cell-source").nth(rIdx);
  await rTa.click();
  await rTa.fill("r = 4 +/- 0.01 cm");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => [...document.querySelectorAll(".cell-result")].some((r) => /0\.3021/.test(r.textContent || "")), null, { timeout: 30000 });
  st = await getState();
  const edited = st.cells.find((c) => c.source === "rho[m,r]").result;
  ok("01 改 r=4 后中心值 = 原值/8", Math.abs(edited.value - base.value / 8) < 1e-12, JSON.stringify(edited));
  const expectedUnc = edited.value * Math.sqrt((0.3 / 81) ** 2 + (3 * 0.01 / 4) ** 2);
  ok("01 改 r=4 后不确定度按新公式重算(≈0.002527)", Math.abs(edited.uncertainty - expectedUnc) < 1e-12, `${edited.uncertainty} vs ${expectedUnc}`);

  /* ---- 错误行内显示(不弹模态) ---- */
  // 当前焦点应在新插入的空行
  await page.keyboard.type("1 m + 2 s", { delay: 4 });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => [...document.querySelectorAll(".cell-errors")].some((e) => /量纲/.test(e.textContent || "")), null, { timeout: 20000 });
  const errText = await page.evaluate(() => [...document.querySelectorAll(".cell-errors")].map((e) => e.textContent.trim()).filter(Boolean).join(" | "));
  ok("08 错误行内显示(含量纲说明)", /量纲/.test(errText), errText);
  ok("错误不是模态对话框", (await page.locator('[role="dialog"]').count()) === 0);

  /* ---- 刷新后保持改动与错误 ---- */
  await page.reload(); await page.waitForSelector("textarea.cell-source");
  await page.waitForTimeout(1500);
  st = await getState();
  ok("刷新后 r 行保留为 4", st.cells.some((c) => c.source === "r = 4 +/- 0.01 cm"), JSON.stringify(st.cells.map((c) => c.source)));
  const txtReload = await page.evaluate(() => [...document.querySelectorAll(".cell-result")].map((r) => r.textContent).join(" || "));
  ok("刷新后密度结果仍是 0.3021…", /0\.3021/.test(txtReload), txtReload);
  await page.waitForFunction(() => /发现未提交的草稿/.test(document.body.textContent || ""), null, { timeout: 10000 });
  ok("刷新后:错误行未提交,显示草稿恢复横幅(不覆盖成功修订)", true);
  await page.getByRole("button", { name: "恢复草稿" }).click();
  await page.waitForFunction(() => [...document.querySelectorAll(".cell-errors")].some((e) => /量纲/.test(e.textContent || "")), null, { timeout: 20000 });
  ok("点“恢复草稿”后错误行回来", true);

  ok("全程无页面/控制台错误", errors.length === 0, errors.slice(0, 5).join(" | "));
  await page.screenshot({ path: SHOT, fullPage: true });
} catch (e) {
  failed++; console.error("  FAIL 异常:", e && e.message); console.error(errors.slice(0, 8));
  try { await page.screenshot({ path: SHOT.replace(/\.png$/, "-fail.png"), fullPage: true }); } catch {}
} finally { await browser.close(); server.close(); }
console.log(`\n[browser-accept2] passed ${passed}, failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
