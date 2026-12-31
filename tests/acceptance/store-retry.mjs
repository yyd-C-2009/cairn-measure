import { launchApp, startStaticServer } from "../support/harness.mjs";
const server = await startStaticServer();
try {
  const app = await launchApp({});
  try {
    const { page } = app;
    await page.route("**/js/store.mjs?*", route => route.abort(), { times: 1 });
    await page.goto(server.url);
    await page.getByText("存储加载失败（导入时重试）").waitFor();
    await page.locator("#importFile").setInputFiles("examples/web-tour.cmeasure");
    await page.waitForFunction(() => Object.keys(localStorage).some(key =>
      key.startsWith("cm:task:") && JSON.parse(localStorage[key]).cells.length === 193));
    await page.reload();
    await page.waitForFunction(() => document.body.innerText.includes("网页功能巡检"));
    console.log("PASS store retry, import and reload");
  } finally { await app.close(); }
} finally { await server.close(); }
