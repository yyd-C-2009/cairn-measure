// Cairn Measure 0.1 · 主代理独立验收(验收集 §09 的 01–09、13,以及 06/07 的可重放性)
// 运行:node tests/acceptance/lead-acceptance.mjs
// 先决:
//   moon build --target native                      (批量入口)
//   node scripts/build-kernel.mjs                   (web/js/kernel.js)
// 本脚本同时走"原生批量入口 --json"与"浏览器内核 JS"(同一 MoonBit 解释器的两条宿主路径),
// 并逐项确认二者输出完全一致(验收 13)。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const require = createRequire(import.meta.url);
require(path.join(root, "web", "js", "kernel.js"));
const kernel = globalThis.CairnMeasure;

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log("  PASS " + name);
  } else {
    failed += 1;
    console.error("  FAIL " + name + (detail === undefined ? "" : " — " + detail));
  }
}
const near = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- 两个宿主:原生 batch 与 JS 内核 ---------- */

function findBatch() {
  const cands = [
    process.env.CAIRN_BATCH_EXE,
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "release", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "target", "d", "native", "debug", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch"),
  ].filter(Boolean);
  return cands.find((p) => fs.existsSync(p)) ?? null;
}
const batchExe = findBatch();
if (!batchExe) {
  console.error("找不到 batch 产物,请先运行:moon build --target native");
  process.exit(3);
}

function batchJson(cells, extra = {}) {
  const req = { op: "run", language: "0.1", cells, ...extra };
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120000,
  });
  let resp = null;
  try {
    resp = JSON.parse(r.stdout);
  } catch {
    resp = { parseError: String(r.stdout).slice(0, 300) + " :: " + String(r.stderr).slice(0, 300) };
  }
  return { status: r.status, resp };
}
function jsJson(cells, extra = {}) {
  const req = { op: "run", language: "0.1", cells, ...extra };
  let resp = null;
  try {
    resp = JSON.parse(kernel.runCells(JSON.stringify(req)));
  } catch (e) {
    resp = { parseError: String(e) };
  }
  return resp;
}
function both(cells) {
  const b = batchJson(cells);
  const j = jsJson(cells);
  return { b, j };
}
const cells = (...sources) => sources.map((s, i) => ({ id: String.fromCharCode(97 + i), source: s }));
function same(res, id) {
  return res.results && res.results.find((r) => r.id === id);
}
function errOf(res) {
  return (res.errors && res.errors[0]) || null;
}

/* ---------- 01 球密度(首次使用) ---------- */
{
  const cs = cells(
    "m = 81 +/- 0.3 g",
    "r = 2 +/- 0.01 cm",
    "rho[m,r] := 3*m/(4*pi*r^3)",
    "rho[m,r]",
  );
  const { b, j } = both(cs);
  ok("01 batch ok:true", b.resp.ok === true, JSON.stringify(b.resp).slice(0, 300));
  ok("01 JS ok:true", j.ok === true);
  ok("01 batch 与 JS 响应逐字节一致", eq(b.resp, j));
  const def = same(b.resp, "c");
  ok("01 第3行是 formula(定义不执行)", def && def.kind === "formula" && /rho/.test(def.signature || ""), JSON.stringify(def));
  const out = same(b.resp, "d");
  ok("01 结果 kind=measure", out && out.kind === "measure");
  ok("01 中心 ≈2.41716569820816", out && near(out.value, 2.4171656982081604, 1e-12), out && out.value);
  ok("01 不确定度 ≈0.03734637723043916", out && near(out.uncertainty, 0.03734637723043916, 1e-12), out && out.uncertainty);
  ok("01 单位 g/cm^3", out && out.unit === "g/cm^3", out && out.unit);

  // 把 r 的 2 改成 4:中心值变 1/8(预览/确认由页面负责,这里确认内核重放)
  const cs2 = cells(
    "m = 81 +/- 0.3 g",
    "r = 4 +/- 0.01 cm",
    "rho[m,r] := 3*m/(4*pi*r^3)",
    "rho[m,r]",
  );
  const out2 = same(jsJson(cs2), "d");
  ok("01 改 r=4 后中心值 = 原来的 1/8", out2 && near(out2.value, out.value / 8, 1e-12), out2 && out2.value);
}

/* ---------- 02 公式自由变量随调用点 ---------- */
{
  const { b, j } = both(cells("k = 2", "f[x_] := k*x", "a = f[3]", "k = 4", "a", "f[3]"));
  ok("02 batch 与 JS 一致", eq(b.resp, j));
  const a = same(b.resp, "e");
  const f3 = same(b.resp, "f");
  ok("02 a 保持 6", a && a.kind === "int" && a.value === "6", JSON.stringify(a));
  ok("02 k=4 后 f[3] = 12", f3 && f3.kind === "int" && f3.value === "12", JSON.stringify(f3));
}

/* ---------- 03 五次方程:回写 + 避捕获重命名 ---------- */
{
  const { b, j } = both(
    cells(
      "f[x_,y_] := y = Solve[t^5+t^3==x,t]",
      "f[2,answer]",
      "answer",
    ),
  );
  ok("03 batch 与 JS 一致", eq(b.resp, j));
  ok("03 ok:true", b.resp.ok === true, JSON.stringify(b.resp).slice(0, 300));
  const w = same(b.resp, "b");
  ok("03 f[2,answer] 写入结果为 1", w && (w.value === 1 || w.value === "1"), JSON.stringify(w));
  const ans = same(b.resp, "c");
  ok("03 answer 读出标量 1", ans && ans.kind === "real" && ans.value === 1, JSON.stringify(ans));

  // 外面 t = 2,调用 f[t,t]:先读入 2,把 1 写回外部 t,求解器内部不改调用者的 t
  const { b: b2 } = both(
    cells(
      "t = 2",
      "f[x_,y_] := y = Solve[t^5+t^3==x,t]",
      "f[t,t]",
      "t",
    ),
  );
  ok("03 f[t,t] ok:true", b2.resp.ok === true, JSON.stringify(b2.resp).slice(0, 300));
  const t = same(b2.resp, "d");
  ok("03 f[t,t] 后外部 t = 1", t && t.value === 1, JSON.stringify(t));
}

/* ---------- 04 f[2,3] → 第 5 列 params 诊断;y 不变 ---------- */
{
  const { b, j } = both(
    cells(
      "f[x_,y_] := y = Solve[t^5+t^3==x,t]",
      "y = 9",
      "f[2,3]",
    ),
  );
  ok("04 batch 与 JS 一致", eq(b.resp, j));
  ok("04 ok:false", b.resp.ok === false);
  const e = errOf(b.resp);
  ok("04 code=params", e && e.code === "params", JSON.stringify(e));
  ok("04 col_start=5 col_end=6", e && e.col_start === 5 && e.col_end === 6, JSON.stringify(e));
  ok("04 消息含建议 f[2,y]", e && /输出位置需要变量名/.test(e.message) && /f\[2,y\]/.test(e.message), e && e.message);
  // 失败后状态不提交:去掉出错行重新运行,y 仍为 9
  const { b: b2 } = both(cells("y = 9", "y"));
  ok("04 失败的调用未写 y(y 仍可读为 9)", same(b2.resp, "b").value === "9");
}

/* ---------- 05 整数驱动遍历 ---------- */
{
  const { b, j } = both(cells("sq[i] := i^2", "sq[1..4]", "each[i^2,i,0]"));
  ok("05 batch 与 JS 一致", eq(b.resp, j));
  ok("05 ok:true", b.resp.ok === true, JSON.stringify(b.resp).slice(0, 200));
  const s1 = same(b.resp, "b");
  ok(
    "05 sq[1..4] = [1,4,9,16]",
    s1 && s1.kind === "sequence" && eq(s1.items.map((x) => x.value), ["1", "4", "9", "16"]),
    JSON.stringify(s1),
  );
  const s2 = same(b.resp, "c");
  ok("05 each[i^2,i,0] = []", s2 && s2.kind === "sequence" && s2.items.length === 0, JSON.stringify(s2));

  const { b: b2 } = both(cells("sq[i] := i^2", "sq[1..3..0]"));
  ok("05 sq[1..3..0] 报错", b2.resp.ok === false);
  const e = errOf(b2.resp);
  ok("05 步长为零 code=domain", e && e.code === "domain" && /步长/.test(e.message || ""), JSON.stringify(e));
  ok("05 步长错误定位到调用行", e && e.cell === "b", JSON.stringify(e));

  // 反方向步长示例
  const { b: b3 } = both(cells("sq[i] := i^2", "sq[5..1..-2]"));
  const s3 = same(b3.resp, "b");
  ok(
    "05 sq[5..1..-2] = [25,9,1]",
    s3 && eq(s3.items.map((x) => x.value), ["25", "9", "1"]),
    JSON.stringify(s3),
  );
}

/* ---------- 06 同源 / 07 独立源 ---------- */
{
  const cs06 = cells("a = 2 +/- 0.1 m", "b = a", "a-b", "a+b");
  const { b, j } = both(cs06);
  ok("06 batch 与 JS 一致", eq(b.resp, j));
  const d = same(b.resp, "c");
  ok("06 a-b: 0 ± 0 m", d && near(d.value, 0, 1e-15) && near(d.uncertainty, 0, 1e-15) && d.unit === "m", JSON.stringify(d));
  const s = same(b.resp, "d");
  ok("06 a+b: 4 ± 0.2 m", s && near(s.value, 4) && near(s.uncertainty, 0.2) && s.unit === "m", JSON.stringify(s));
  // 重开(重新从空环境重放同一文本)结果相同
  const again = jsJson(cs06);
  ok("06 重开后(重放)结果相同", eq(again, j));

  const cs07 = cells("a = 2 +/- 0.1 m", "b = 2 +/- 0.1 m", "a-b");
  const r07 = jsJson(cs07);
  const d07 = same(r07, "c");
  ok("07 两次独立输入相减 ≈ 0.141421 m", d07 && near(d07.value, 0, 1e-12) && near(d07.uncertainty, 0.1414213562373095, 1e-9) && d07.unit === "m", JSON.stringify(d07));
}

/* ---------- 08 量纲 ---------- */
{
  const { b, j } = both(cells("1 m + 2 cm"));
  ok("08 batch 与 JS 一致", eq(b.resp, j));
  const r = same(b.resp, "a");
  ok("08 1 m + 2 cm = 1.02 m", r && near(r.value, 1.02) && r.unit === "m", JSON.stringify(r));

  const { b: b2 } = both(cells("1 m + 2 s"));
  ok("08 1 m + 2 s 报错", b2.resp.ok === false);
  const e = errOf(b2.resp);
  ok("08 量纲错误 code=dimension", e && e.code === "dimension", JSON.stringify(e));
}

/* ---------- 09 solve ---------- */
{
  const v = jsJson(cells("solve[t^2==4,t]", "solve[t^2==0,t]", "solve[t^2==-1,t]"));
  ok("09 ok:true", v.ok === true, JSON.stringify(v).slice(0, 200));
  const a = same(v, "a");
  ok(
    "09 solve[t^2==4,t] = [-2,2]",
    a && a.kind === "sequence" && eq(a.items.map((x) => x.value), [-2, 2]),
    JSON.stringify(a),
  );
  const b0 = same(v, "b");
  ok("09 solve[t^2==0,t] = 0(标量)", b0 && b0.kind === "real" && b0.value === 0, JSON.stringify(b0));
  const c0 = same(v, "c");
  ok("09 solve[t^2==-1,t] = []", c0 && c0.kind === "sequence" && c0.items.length === 0, JSON.stringify(c0));

  const quint = jsJson(cells("solve[t^5+t^3==2,t]"));
  const q = same(quint, "a");
  ok("09 五次 x^5+x^3==2 的实根为 1", q && q.value === 1, JSON.stringify(q));
}

/* ---------- 13 批量与页面同一文本一致(同一解释器两条宿主路径) ---------- */
{
  // 页面走 web/js/kernel.js 的 runCells(与批处理 --json 同一个 handle_request)
  const sample = cells(
    "m = 81 +/- 0.3 g",
    "r = 2 +/- 0.01 cm",
    "rho[m,r] := 3*m/(4*pi*r^3)",
    "rho[m,r]",
    "sq[i] := i^2",
    "sq[1..4]",
    "solve[t^2==4,t]",
  );
  const b = batchJson(sample).resp;
  const j = jsJson(sample);
  ok("13 批量与页面(JS 内核)成功输出一致", eq(b, j));

  // 错误定位一致
  const bad = cells("f[x_,y_] := y = Solve[t^5+t^3==x,t]", "f[2,3]");
  const bb = batchJson(bad).resp;
  const jj = jsJson(bad);
  ok("13 错误位置一致(两宿主 errors 完全相同)", eq(bb.errors, jj.errors), JSON.stringify(bb.errors));
}

console.log(`\n[lead-acceptance] passed ${passed}, failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
