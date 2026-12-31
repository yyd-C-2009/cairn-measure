// Cairn Measure · 验收公共工具(统一路径、原生 batch 定位、静态服务器与 Chrome 启动)
// 所有 JS 验收脚本共用这一份接口,避免每个脚本各复制一份 server/chrome/until/batch 查找。
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const WEB_DIR = path.join(ROOT, "src", "web");
export const KERNEL_JS = path.join(WEB_DIR, "js", "kernel.js");
export const DEMO_FILE = path.join(ROOT, "examples", "demo.cmeasure");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

/** 在进程内加载构建好的浏览器内核(src/web/js/kernel.js 的 IIFE 适配层)。 */
export function loadKernel() {
  const require = createRequire(import.meta.url);
  require(KERNEL_JS);
  const k = globalThis.CairnMeasure;
  if (!k) throw new Error("src/web/js/kernel.js 未暴露 CairnMeasure;请先运行 node scripts/build-kernel.mjs");
  return k;
}

/** 原生 batch 可执行文件候选:环境变量优先;默认 _build,兼容 target/refactor-final 预构建。 */
export function findBatch() {
  if (process.env.CAIRN_BATCH_EXE && fs.existsSync(process.env.CAIRN_BATCH_EXE)) return process.env.CAIRN_BATCH_EXE;
  const names = process.platform === "win32" ? ["batch.exe", "batch"] : ["batch", "batch.exe"];
  const roots = [
    path.join(ROOT, "_build"),
    path.join(ROOT, "target", "refactor-final"),
  ];
  for (const base of roots) {
    for (const profile of ["debug", "release"]) {
      for (const n of names) {
        const p = path.join(base, "native", profile, "build", "src", "batch", n);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

export function moonExe() {
  const bin = path.join(os.homedir(), ".moon", "bin");
  for (const n of ["moon.exe", "moon"]) {
    const p = path.join(bin, n);
    if (fs.existsSync(p)) return p;
  }
  return "moon";
}

export function moonEnv() {
  const bin = path.join(os.homedir(), ".moon", "bin");
  const oldPath = process.env.PATH || process.env.Path || "";
  const env = { ...process.env };
  env.PATH = bin + path.delimiter + oldPath;
  env.Path = env.PATH;
  return env;
}

/** 构建 native batch(moon build --target native);仅 CLI 验收脚本需要。 */
export function buildNativeBatch(targetDir = "_build") {
  const r = spawnSync(moonExe(), ["build", "--target", "native", "--target-dir", targetDir], {
    cwd: ROOT, env: moonEnv(), encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 600000,
  });
  if (r.error || r.status !== 0) {
    console.error("moon build --target native 失败");
    if (r.stdout) console.error(String(r.stdout).slice(-3000));
    if (r.stderr) console.error(String(r.stderr).slice(-3000));
    return false;
  }
  return true;
}

/** 启动一个只读静态服务器(默认服务 src/web),返回 {server,url,close}。 */
export async function startStaticServer(webDir = WEB_DIR, port = 0) {
  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); }
    catch { res.writeHead(400); res.end(); return; }
    if (p === "/") p = "/index.html";
    const f = path.join(webDir, p);
    if ((!f.startsWith(webDir + path.sep) || f.includes("\0")) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const url = "http://127.0.0.1:" + server.address().port + "/index.html";
  return { server, url, close: () => new Promise((r) => server.close(r)) };
}

/** 启动真实 Chrome headless;返回 page/jsErrors/close。 */
export async function launchApp({ url, viewport = { width: 1440, height: 1000 }, contextOptions = {} } = {}) {
  const require = createRequire(process.env.CAIRN_PLAYWRIGHT_DIR || "C:/workspace/Projects/Cairn/editor/");
  const { chromium } = require("playwright");
  const CHROME = process.env.CAIRN_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext(Object.assign({ viewport }, contextOptions));
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on("pageerror", (e) => jsErrors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") jsErrors.push("console: " + m.text()); });
  if (url) await page.goto(url, { waitUntil: "load" });
  return {
    browser, ctx, page, jsErrors,
    close: async () => { try { await browser.close(); } catch (e) { /* ignore */ } },
  };
}

/** 以轮询方式等待页面内条件(条件函数在 page 上下文执行);返回 true/false 并打印 timeout。 */
export function makeUntil(page) {
  return async function until(cond, timeout = 30000, label = "") {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < timeout) {
      try { if (await page.evaluate(cond)) return true; } catch (e) { last = e; }
      await page.waitForTimeout(160);
    }
    console.error("  (until timeout" + (label ? " " + label : "") + ")" + (last ? " " + last.message : ""));
    return false;
  };
}

/** 等待页面内核空闲(running=null、worker 模式、上次 run 成功)。 */
export async function waitRunIdle(page, statusField = "lastRunOk") {
  await page.waitForTimeout(500);
  const t0 = Date.now();
  while (Date.now() - t0 < 35000) {
    try {
      const ok = await page.evaluate(async (field) => {
        const t = (await import("/js/app.mjs")).__test;
        return t.state.running === null && t.state.kernel.mode === "worker" && (field === null || t.state[field] === true);
      }, statusField);
      if (ok) { await page.waitForTimeout(250); return true; }
    } catch (e) { /* retry */ }
    await page.waitForTimeout(150);
  }
  console.error("  (until timeout waitRunIdle)");
  return false;
}
