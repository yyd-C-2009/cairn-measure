const __CM_ROOT = require("path").resolve(__dirname, "..", "..", "..");
const __CM_URL = (p) => require("url").pathToFileURL(require("path").join(__CM_ROOT, p)).href;
/*
 * Cairn Measure · 页面资源引用完整性检查(node 自检脚本)
 * 用法:node tmp-c-web-check.cjs [项目根]
 * 检查:index.html 引用的 css/js 均存在;page.mjs/worker.mjs 中的相对模块引用
 *       (import / importScripts / fetch 探测)指向的文件存在;无遗漏的 script 标签。
 */
const fs = require("fs");
const path = require("path");
const root = process.argv[2] || __CM_ROOT;
const web = path.join(root, "web");
let bad = 0;

function exists(rel) {
  const p = path.join(web, rel);
  const ok = fs.existsSync(p);
  if (!ok) {
    if (path.normalize(rel) === path.normalize("js/kernel.js")) {
      console.log("expect: js/kernel.js 不存在(集成期由主代理生成;worker 探测后自动回退)");
      return false;
    }
    console.log("MISSING:", rel); bad++;
  }
  else console.log("ok     :", rel);
  return ok;
}

// 1) index.html 引用
const html = fs.readFileSync(path.join(web, "index.html"), "utf8");
const refs = [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:") && !u.startsWith("http"));
for (const r of refs) exists(r);

// 2) 模块内部相对引用
function scanJs(rel, text) {
  const imports = [];
  const reImp = /import\s+(?:[\s\S]*?from\s+)?["'](\.[^"']+)["']/g;
  let m;
  while ((m = reImp.exec(text))) imports.push(m[1]);
  const reDyn = /import\(\s*["'](\.[^"']+)["']\s*\)/g;
  while ((m = reDyn.exec(text))) imports.push(m[1]);
  const reUrl = /new URL\("([^"]+)",\s*import\.meta\.url\)/g;
  while ((m = reUrl.exec(text))) imports.push(m[1]);
  for (const spec of imports) {
    const base = path.dirname(path.join(web, rel));
    const target = path.relative(web, path.resolve(base, spec));
    exists(target);
  }
}
for (const js of ["js/page.mjs", "js/completion.mjs", "js/worker.mjs"]) {
  const p = path.join(web, js);
  if (fs.existsSync(p)) scanJs(js, fs.readFileSync(p, "utf8"));
  else { console.log("MISSING:", js); bad++; }
}

// 3) mock 的 node 冒烟:collectFormulas(补全用)
(async () => {
  try {
    const { collectFormulas } = await import("file:///" + path.join(web, "js/completion.mjs").replace(/\\/g, "/"));
    const f = collectFormulas([
      { id: "d", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
      { id: "w", source: "f3[x_,y_] := y = Solve[t^5+t^3==x,t]" },
      { id: "x", source: "a = 1" },
    ]);
    console.log("formulas:", JSON.stringify(f));
    const okShapes = f.length === 2
      && f[0].name === "rho" && f[0].params.length === 2 && f[0].params.every((p) => !p.output)
      && f[1].name === "f3" && f[1].params[1].output === true;
    console.log(okShapes ? "collectFormulas: OK" : "collectFormulas: MISMATCH");
    if (!okShapes) bad++;
  } catch (e) {
    console.log("collectFormulas import failed:", e.message);
    bad++;
  }
  console.log(bad === 0 ? "\n=== 资源引用完整性:全部通过 ===" : `\n=== 失败 ${bad} 项 ===`);
  process.exit(bad === 0 ? 0 : 1);
})();
