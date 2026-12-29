#!/usr/bin/env node
// R2.2 证据脚本:375/1280/1850 三组列表格式化前后截图 + 详情锚点实测数据。
// 运行: node scripts/r22-evidence.mjs
import fs from "node:fs";
import path from "node:path";
import { ROOT as root, startStaticServer, launchApp, makeUntil } from "../tests/support/harness.mjs";

const outDir = path.join(root, "devlog", "r22-shots");
fs.mkdirSync(outDir, { recursive: true });
const srv = await startStaticServer();
const app = await launchApp({ url: srv.url, contextOptions: { permissions: ["clipboard-read", "clipboard-write"] } });
const { page, jsErrors, close } = app;
const until = makeUntil(page);
const evidence = { widths: [], anchor: [], errors: [] };

async function waitIdle(timeout = 45000) {
  return until(async () => {
    try {
      const t = (await import("/js/app.mjs")).__test;
      return t.state.running === null && t.state.kernel.mode === "worker" && t.state.lastRunOk === true;
    } catch (e) { return false; }
  }, timeout, "r22 evidence idle");
}

try {
  const longSrc = "d={2.41 ± 0.03 g/cm^3,2.52 ± 0.04 g/cm^3,2.63 ± 0.05 g/cm^3,2.17 ± 0.02 g/cm^3,2.71 ± 0.06 g/cm^3}";
  for (const width of [375, 1280, 1850]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(async (src) => {
      const t = (await import("/js/app.mjs")).__test;
      t.applyDocData({ cells: [
        { id: "c_list", source: src },
        { id: "c_scalar", source: "s = 1 + 2" },
        { id: "c_blur", source: "b = 0" },
      ] }, { run: true, explicit: false });
    }, longSrc);
    await waitIdle();
    await page.waitForTimeout(500);
    const ta = page.locator('section.cell[data-cell-id="c_list"] textarea.cell-source');
    await ta.focus();
    await page.waitForTimeout(180);
    const beforePath = path.join(outDir, `list-${width}-before.png`);
    await page.screenshot({ path: beforePath, fullPage: true });
    const beforeDom = await page.evaluate(() => {
      const sec = document.querySelector('section.cell[data-cell-id="c_list"]');
      return {
        source: sec.querySelector("textarea.cell-source").value,
        resultDisplay: getComputedStyle(sec.querySelector(".cell-result")).display,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    await page.evaluate(() => { try { document.activeElement.blur(); } catch (e) {} });
    const formatted = await until(async () => {
      try {
        const t = (await import("/js/app.mjs")).__test;
        const c = t.state.cells.find((x) => x.id === "c_list");
        return c.source.startsWith("d = {\n") && c.source.split("\n").length === 7;
      } catch (e) { return false; }
    }, 35000, "r22 list format " + width);
    await page.waitForTimeout(300);
    const afterPath = path.join(outDir, `list-${width}-after.png`);
    await page.screenshot({ path: afterPath, fullPage: true });
    const afterDom = await page.evaluate(() => {
      const sec = document.querySelector('section.cell[data-cell-id="c_list"]');
      return {
        source: sec.querySelector("textarea.cell-source").value,
        resultDisplay: getComputedStyle(sec.querySelector(".cell-result")).display,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    evidence.widths.push({
      width,
      formatted,
      before: beforeDom,
      after: afterDom,
      screenshots: [path.relative(root, beforePath), path.relative(root, afterPath)],
    });
  }

  // 锚点实测:超过两屏的 scatter 详情(110 有效点 + 110 跳过点)。
  const n = 300, xs = [], ys = [];
  for (let i = 1; i <= n; i++) { xs.push(String(i)); ys.push(i % 2 === 0 ? "_" : String(i)); }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(async (doc) => {
    const t = (await import("/js/app.mjs")).__test;
    t.applyDocData(doc, { run: true, explicit: false });
  }, { cells: [
    { id: "c_x", source: "xs = {" + xs.join(", ") + "}" },
    { id: "c_y", source: "ys = {" + ys.join(", ") + "}" },
    { id: "c_sc", source: '# 第一行注释\nlabel["long", scatter[xs[i], ys[i], i in 1..300]]' },
    { id: "c_tail", source: "tail = 7" },
  ] });
  await waitIdle(60000);
  await page.waitForTimeout(500);
  const measure = () => page.evaluate(() => {
    const sec = document.querySelector('section.cell[data-cell-id="c_sc"]');
    const ta = sec.querySelector("textarea.cell-source");
    const prev = document.querySelector('section.cell[data-cell-id="c_y"]');
    const det = sec.querySelector(".cell-details");
    return {
      ta_top: ta.getBoundingClientRect().top,
      prev_top: prev.getBoundingClientRect().top,
      details_open: !det.classList.contains("hidden"),
      details_height: det.getBoundingClientRect().height,
      details_line: det.getAttribute("data-details-line"),
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
    };
  });
  await page.locator('section.cell[data-cell-id="c_sc"] textarea.cell-source').focus();
  for (const where of ["middle", "tail"]) {
    if (where === "middle") {
      await page.evaluate(() => { const s = document.querySelector('section.cell[data-cell-id="c_sc"]'); window.scrollTo(0, Math.max(0, s.offsetTop - 260)); });
    } else {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    }
    await page.waitForTimeout(250);
    const before = await measure();
    await page.keyboard.press("Control+d");
    await page.waitForTimeout(650);
    const open = await measure();
    await page.keyboard.press("Control+d");
    await page.waitForTimeout(450);
    const close = await measure();
    evidence.anchor.push({
      where,
      before,
      open,
      close,
      open_anchor_delta: Math.abs(open.ta_top - before.ta_top),
      open_prev_delta: Math.abs(open.prev_top - before.prev_top),
      close_anchor_delta: Math.abs(close.ta_top - before.ta_top),
      close_prev_delta: Math.abs(close.prev_top - before.prev_top),
    });
  }
  evidence.errors = jsErrors.slice();
  const jsonPath = path.join(outDir, "evidence.json");
  fs.writeFileSync(jsonPath, JSON.stringify(evidence, null, 2), "utf8");
  const overflowBad = evidence.widths.some((w) => w.before.overflow || w.after.overflow);
  const anchorBad = evidence.anchor.some((a) => !a.open.details_open || a.open_anchor_delta > 2 || a.open_prev_delta > 2);
  console.log(JSON.stringify({ jsonPath, overflowBad, anchorBad, errors: jsErrors.length, widths: evidence.widths.map((w) => ({ width: w.width, formatted: w.formatted, overflow: w.after.overflow })), anchor: evidence.anchor.map((a) => ({ where: a.where, open_anchor_delta: a.open_anchor_delta, open_prev_delta: a.open_prev_delta, close_anchor_delta: a.close_anchor_delta, close_prev_delta: a.close_prev_delta })) }, null, 2));
  if (overflowBad || anchorBad || jsErrors.length) process.exitCode = 1;
} finally {
  try { await close(); } catch (e) { /* ignore */ }
  try { await srv.close(); } catch (e) { /* ignore */ }
}
