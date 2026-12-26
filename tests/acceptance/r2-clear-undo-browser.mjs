// R2 §4: a.clear 后真浏览器工具栏撤销/重做恢复（通用提交快照撤销路径）。
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const WEB = path.join(root, "web");
const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
const { chromium } = require("playwright");
const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png" };
let passed = 0, failed = 0;
const ok = (name, cond, detail) => { if (cond) { passed++; console.log("  PASS " + name); } else { failed++; console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).slice(0, 500))); } };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html";
  const f = path.join(WEB, p);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("nf"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port + "/index.html";
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const pg = await ctx.newPage();
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
const snap = () => pg.evaluate(async () => {
  const t = (await import("/js/page.mjs")).__test;
  return { cells: t.state.cells.map((c) => ({ id: c.id, source: c.source, result: c.result && { kind: c.result.kind, length: c.result.length, cleared: c.result.cleared, items: c.result.items && c.result.items.map((x) => x.value) } })), undo: t.state.undoStack.length, redo: t.state.redoStack.length, ok: t.state.lastRunOk };
});
try {
  await pg.goto(url);
  await pg.waitForSelector("textarea.cell-source");
  await pg.waitForFunction(async () => { try { return (await import("/js/page.mjs")).__test.state.kernel.mode === "worker"; } catch { return false; } }, null, { timeout: 20000, polling: 250 });
  await pg.keyboard.type("a = {1,2,3}");
  await pg.keyboard.press("Enter");
  await pg.waitForTimeout(1200);
  const define = await snap();
  ok("定义数组 a={1,2,3} 得 VArray 长度 3", define.cells[0].result && define.cells[0].result.kind === "sequence" && define.cells[0].result.length === 3 && !define.cells[0].result.cleared);
  await pg.keyboard.type("a.clear");
  await pg.keyboard.press("Enter");
  await pg.waitForTimeout(1500);
  const cleared = await snap();
  ok("a.clear 真实内核清空首轴为长度 0/cleared=true", cleared.cells[1].result && cleared.cells[1].result.kind === "sequence" && cleared.cells[1].result.length === 0 && cleared.cells[1].result.cleared === true, JSON.stringify(cleared.cells[1]));
  await pg.locator("#btnUndo").click();
  await pg.waitForTimeout(1500);
  const undone = await snap();
  ok("工具栏撤销回到清空前：a 长度 3/cleared=false 且 a.clear 行撤回", undone.cells.length === 1 && undone.cells[0].source === "a = {1,2,3}" && undone.cells[0].result && undone.cells[0].result.length === 3 && undone.cells[0].result.cleared === false && undone.ok === true, JSON.stringify(undone));
  await pg.locator("#btnRedo").click();
  await pg.waitForTimeout(1500);
  const redone = await snap();
  ok("重做恢复 a.clear 与长度 0", redone.cells[1] && redone.cells[1].source === "a.clear" && redone.cells[1].result && redone.cells[1].result.length === 0 && redone.cells[1].result.cleared === true && redone.ok === true, JSON.stringify(redone));
  ok("全程无页面错误", errs.length === 0, errs.join(" | "));
} finally { try { await browser.close(); } catch { /* ignore */ } try { server.close(); } catch { /* ignore */ } }
console.log(`\n[r2-clear-undo-browser] passed ${passed}, failed ${failed}`);
process.exit(failed ? 1 : 0);
