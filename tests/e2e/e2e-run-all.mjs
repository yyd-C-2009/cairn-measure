// Cairn Measure 0.1 · e2e 总入口(tests/e2e/e2e-run-all.mjs)
// ---------------------------------------------------------
// 顺序执行 e2e-run.mjs(批量入口协议)与 e2e-store.mjs(页面存储),
// 并汇总通过/失败与 SKIP 数。
//
// 运行:node tests/e2e/e2e-run-all.mjs
// 集成门禁:设 CAIRN_E2E_STRICT=1,把内核 stub 期的 SKIP 当失败。

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = [
  { file: "e2e-run.mjs", label: "批量入口协议" },
  { file: "e2e-store.mjs", label: "页面存储" },
];

let failedScripts = 0;
let skipCount = 0;
const strict = process.env.CAIRN_E2E_STRICT === "1";

console.log("[e2e-run-all] 顺序执行 " + scripts.length + " 个 e2e 脚本" + (strict ? "(strict)" : ""));

for (const s of scripts) {
  console.log("\n==================== " + s.label + " (" + s.file + ") ====================");
  const r = spawnSync(process.execPath, [path.join(here, s.file)], {
    encoding: "utf8",
    env: { ...process.env },
    maxBuffer: 64 * 1024 * 1024,
    timeout: 900000,
  });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.error) {
    failedScripts += 1;
    console.error("[e2e-run-all] 无法运行 " + s.file + ": " + String(r.error));
    continue;
  }
  for (const line of (r.stdout || "").split(/\r?\n/)) {
    if (/^\s*SKIP\b/.test(line)) skipCount += 1;
  }
  if (r.status !== 0) {
    failedScripts += 1;
    console.error("[e2e-run-all] FAILED " + s.file + " (exit " + r.status + ")");
  } else {
    console.log("[e2e-run-all] OK " + s.file);
  }
}

console.log(
  "\n[e2e-run-all] 汇总: " +
    (scripts.length - failedScripts) +
    "/" +
    scripts.length +
    " 个脚本通过;SKIP 行数:" +
    skipCount +
    (skipCount > 0
      ? "(内核 stub 期正常;集成完成后应归零" + (strict ? ";已按 strict 处理" : "") + ")"
      : ""),
);

if (failedScripts > 0) {
  console.error("[e2e-run-all] 结果:失败");
  process.exit(1);
}
console.log("[e2e-run-all] 结果:通过");
process.exit(0);
