import { startStaticServer } from "../tests/support/harness.mjs";
import { spawn } from "node:child_process";

let url;
try {
  ({ url } = await startStaticServer(undefined, 8787));
  console.log("Keep this window open. Press Ctrl+C to stop.");
} catch (error) {
  if (error.code !== "EADDRINUSE") throw error;
  url = "http://127.0.0.1:8787/";
  const page = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "error" });
  if (!page.ok || !(await page.text()).includes("<title>Cairn Measure")) {
    throw Error("Port 8787 is busy. Stop the other server first.");
  }
  console.log("Using existing Cairn Measure server.");
}
console.log(url);
if (process.platform === "win32" && !process.argv.includes("--no-open")) {
  spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {windowsHide:true})
    .on("error", () => console.log("Open the URL above in your browser."));
}
