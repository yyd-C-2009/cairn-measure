// Cairn Measure · 原生批量入口功能验收(--text / --json)
// 运行: node tests/acceptance/cli.mjs
// 检查: run 请求、球密度 --text/--json、失败诊断与退出码、畸形 JSON、convert/latex 等。
// 会先按需构建 native batch(target/refactor-final),再通过公共 harness 定位 batch 可执行文件。
import { spawnSync } from "node:child_process";
import { ROOT as root, buildNativeBatch, findBatch } from "../support/harness.mjs";

const strict = process.env.CAIRN_E2E_STRICT === "1";

let passed = 0;
let failed = 0;
let skipped = 0;

function pass(name) {
  passed += 1;
  console.log("  PASS " + name);
}
function fail(name, detail) {
  failed += 1;
  console.error("  FAIL " + name + (detail ? " — " + detail : ""));
}
function check(name, cond, detail) {
  if (cond) pass(name);
  else fail(name, detail);
}
function skip(name, reason) {
  skipped += 1;
  console.log("  SKIP " + name + " — " + reason);
  if (strict) {
    failed += 1;
    console.error("  (CAIRN_E2E_STRICT=1: SKIP 记作失败)");
  }
}

/* ----------------------- 构建并定位 batch 产物 ----------------------- */

function runBatch(mode, inputText) {
  const r = spawnSync(exe, [mode, "-"], {
    input: inputText,
    encoding: "utf8",
    env: { ...process.env },
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120000,
  });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
}

function parseJson(text, name) {
  try {
    return JSON.parse(text);
  } catch (e) {
    fail(name + ": stdout 不是合法 JSON", text.slice(0, 500) + " / " + String(e));
    return null;
  }
}

function errsAreStub(resp) {
  return (
    resp &&
    Array.isArray(resp.errors) &&
    resp.errors.some(
      (e) => e && typeof e.message === "string" && e.message.includes("尚未实现"),
    )
  );
}

/* ------------------------------ 用例 ------------------------------ */

// 1) CONTRACT §4 的 run 请求样例
function testContractSample() {
  console.log("\n[1] CONTRACT §4 run 请求样例");
  const request = JSON.stringify({
    op: "run",
    language: "0.1",
    cells: [
      { id: "a", source: "x = 2" },
      { id: "b", source: "x^3" },
    ],
  });
  const r = runBatch("--json", request);
  const resp = parseJson(r.stdout.trim(), "run 样例");
  if (!resp) return;
  if (!resp.ok && errsAreStub(resp)) {
    skip("run 样例(成功响应)", "内核尚未实现(A/B stub)");
    return;
  }
  check("run 样例 ok===true", resp.ok === true, r.stdout.slice(0, 300));
  check("run 样例退出码 0", r.status === 0, "status=" + r.status);
  const results = Array.isArray(resp.results) ? resp.results : [];
  check("run 样例 results 长度为 2", results.length === 2, JSON.stringify(resp).slice(0, 300));
  if (results.length === 2) {
    check(
      "a: kind=int, value='2'(十进制字符串)",
      results[0].id === "a" && results[0].kind === "int" && results[0].value === "2",
      JSON.stringify(results[0]),
    );
    check(
      "b: kind=int, value='8'",
      results[1].id === "b" && results[1].kind === "int" && results[1].value === "8",
      JSON.stringify(results[1]),
    );
    check("int value 是 string 而非 number", typeof results[0].value === "string");
  }
}

const BALL_TEXT =
  "m = 81 +/- 0.3 g\n" +
  "r = 2 +/- 0.01 cm\n" +
  "rho[m,r] := 3*m/(4*pi*r^3)\n" +
  "rho[m,r]\n";

function ballRequest() {
  return JSON.stringify({
    op: "run",
    language: "0.1",
    cells: BALL_TEXT.replace(/\n$/, "")
      .split("\n")
      .map((source, i) => ({ id: String(i + 1), source })),
  });
}

// 2) 球密度 4 行:--json 结构化
function testBallJson() {
  console.log("\n[2] 球密度 4 行 --json 结构化数值");
  const r = runBatch("--json", ballRequest());
  const resp = parseJson(r.stdout.trim(), "球密度 --json");
  if (!resp) return;
  if (!resp.ok && errsAreStub(resp)) {
    skip("球密度 measure 数值", "内核尚未实现(A/B stub)");
    return;
  }
  check("球密度 ok===true", resp.ok === true, r.stdout.slice(0, 500));
  check("球密度退出码 0", r.status === 0, "status=" + r.status);
  const results = Array.isArray(resp.results) ? resp.results : [];
  check("球密度 results 长度为 4", results.length === 4, "len=" + results.length + " " + r.stdout.slice(0, 200));
  if (results.length !== 4) return;
  const last = results[3];
  check("第 4 行 kind=measure", last.id === "4" && last.kind === "measure", JSON.stringify(last));
  if (last.kind === "measure") {
    check(
      "value ≈ 2.417(|偏差|<0.002)",
      typeof last.value === "number" && Math.abs(last.value - 2.417) < 0.002,
      "value=" + last.value,
    );
    check(
      "uncertainty ≈ 0.037(|偏差|<0.002)",
      typeof last.uncertainty === "number" && Math.abs(last.uncertainty - 0.037) < 0.002,
      "uncertainty=" + last.uncertainty,
    );
    check("unit === 'g/cm^3'", last.unit === "g/cm^3", "unit=" + last.unit);
  }
  check(
    "第 3 行 kind=formula 且带 signature",
    results[2].kind === "formula" && typeof results[2].signature === "string" && results[2].signature.includes("rho"),
    JSON.stringify(results[2]),
  );
}

// 3) 球密度 4 行:--text 逐行
function testBallText() {
  console.log("\n[3] 球密度 4 行 --text 逐行输出");
  const r = runBatch("--text", BALL_TEXT);
  if (r.stdout.includes("尚未实现")) {
    skip("球密度 --text 输出", "内核尚未实现(A/B stub)");
    return;
  }
  const lines = r.stdout.replace(/\r\n/g, "\n").trimEnd().split("\n").filter((s) => s.length > 0);
  check("--text 有 4 行输出", lines.length === 4, JSON.stringify(lines));
  check("--text 退出码 0", r.status === 0, "status=" + r.status);
  if (lines.length === 4) {
    const ids = lines.map((s) => (s.match(/^(\d+): /) || [])[1]);
    check("--text 行首 id 为行号 1..4", JSON.stringify(ids) === JSON.stringify(["1", "2", "3", "4"]), JSON.stringify(ids));
    const last = lines[3];
    check("--text 第 4 行含 g/cm^3", last.includes("g/cm^3"), last);
    const m = last.match(/(-?\d+(?:\.\d+)?)\s*(?:±|\+\/-|\+-)\s*(\d+(?:\.\d+)?)/);
    check(
      "--text 第 4 行数值与不确定度 ≈ 2.417 / 0.037",
      !!m && Math.abs(Number(m[1]) - 2.417) < 0.002 && Math.abs(Number(m[2]) - 0.037) < 0.002,
      last,
    );
  }
}

// 4) 失败诊断的 --text 形状 + 退出码
function testTextDiagnostic() {
  console.log("\n[4] 失败诊断 --text 形状");
  const r = runBatch("--text", "x = 1/0\n");
  if (r.stdout.includes("尚未实现")) {
    skip("除零诊断 --text", "内核尚未实现(A/B stub)");
    return;
  }
  check("有诊断时退出码 1", r.status === 1, "status=" + r.status);
  const out = r.stdout.replace(/\r\n/g, "\n").trimEnd();
  check(
    "诊断行形如 `id: [code] message (列 a-b)`",
    /^\d+: \[[a-z]+\] .+\(列 \d+-\d+\)$/.test(out),
    JSON.stringify(out.slice(0, 300)),
  );
  check("除零诊断 code=domain", /^1: \[domain\]/.test(out), out.slice(0, 200));
}

// 5) 畸形 JSON 请求:协议级 file 错误(不依赖内核是否实现)
function testMalformed() {
  console.log("\n[5] 畸形 JSON 请求 → ok=false code=file");
  const r = runBatch("--json", '{"op":"run",');
  const resp = parseJson(r.stdout.trim(), "畸形 JSON");
  if (!resp) return;
  check("畸形 JSON → ok=false", resp.ok === false, r.stdout.slice(0, 300));
  check("畸形 JSON → 退出码 1", r.status === 1, "status=" + r.status);
  const e0 = Array.isArray(resp.errors) ? resp.errors[0] : null;
  check("errors[0].code === 'file'", !!e0 && e0.code === "file", JSON.stringify(e0));
  check(
    "诊断字段齐全",
    !!e0 &&
      typeof e0.cell === "string" &&
      typeof e0.line === "number" &&
      typeof e0.col_start === "number" &&
      typeof e0.col_end === "number" &&
      typeof e0.message === "string" &&
      typeof e0.hint === "string",
    JSON.stringify(e0),
  );
}

// 6) 空 --text 输入:无结果、无诊断、退出 0
function testEmptyText() {
  console.log("\n[6] 空 --text 输入");
  const r = runBatch("--text", "\n\n");
  check("空文本退出码 0", r.status === 0, "status=" + r.status + " stderr=" + r.stderr.slice(0, 200));
  check("空文本无输出", r.stdout.trim() === "", JSON.stringify(r.stdout));
}

// 7) convert 与 latex 经 --json(协议层三个 op 都过批量入口)
function testConvertAndLatex() {
  console.log("\n[7] convert 与 latex 经 --json");
  const conv = runBatch(
    "--json",
    JSON.stringify({
      op: "convert",
      measure: { value: 2, uncertainty: 0.03, unit: "cm" },
      target: "mm",
    }),
  );
  const cj = parseJson(conv.stdout.trim(), "convert");
  if (cj) {
    if (!cj.ok && errsAreStub(cj)) {
      skip("convert 经 --json", "内核尚未实现(A/B stub)");
    } else {
      check("convert ok===true", cj.ok === true, conv.stdout.slice(0, 300));
      check("convert 退出码 0", conv.status === 0, "status=" + conv.status);
      const m = cj.measure || {};
      check("convert value=20", m.value === 20, JSON.stringify(m));
      check("convert uncertainty=0.3", Math.abs(m.uncertainty - 0.3) < 1e-9, JSON.stringify(m));
      check("convert unit='mm'", m.unit === "mm", JSON.stringify(m));
    }
  }
  const lx = runBatch(
    "--json",
    JSON.stringify({
      op: "latex",
      language: "0.1",
      cells: [
        { id: "a", source: "x = 2" },
        { id: "b", source: "y = 2 +" },
      ],
    }),
  );
  const lj = parseJson(lx.stdout.trim(), "latex");
  if (lj) {
    check("latex ok===true(单格失败不影响整体)", lj.ok === true, lx.stdout.slice(0, 300));
    const items = Array.isArray(lj.latex) ? lj.latex : [];
    check("latex 数组长度为 2", items.length === 2, JSON.stringify(items));
    if (items.length === 2) {
      check(
        "latex 正常格有 latex 字符串",
        items[0].id === "a" && typeof items[0].latex === "string",
        JSON.stringify(items[0]),
      );
      check(
        "latex 语法错格带 error 诊断",
        items[1].id === "b" && !!items[1].error && typeof items[1].error.code === "string",
        JSON.stringify(items[1]),
      );
    }
  }
}

/* ------------------------------ 主流程 ------------------------------ */

if (!buildNativeBatch("target/refactor-final")) {
  console.error("[cli] FAIL:构建 batch 失败");
  process.exit(1);
}
const exe = findBatch();
if (!exe) {
  console.error("[cli] FAIL:找不到 batch 产物");
  process.exit(1);
}
console.log("[cli] batch = " + exe);

testContractSample();
testBallJson();
testBallText();
testTextDiagnostic();
testMalformed();
testEmptyText();
testConvertAndLatex();

console.log(
  `\ncli 汇总: ${passed} passed, ${failed} failed, ${skipped} skipped` +
    (strict ? " (strict)" : ""),
);
process.exit(failed > 0 ? 1 : 0);
