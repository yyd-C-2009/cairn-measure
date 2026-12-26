#!/usr/bin/env node
// Cairn Measure R2.1 · TikZ / LaTeX 导出端到端演示与验证(Agent B)
//
// 用法(仓库根目录):  node scripts/r21-export-demo.mjs
//   --keep-temp   保留 TeX 临时目录(便于查看 .aux/.log/.pdf)
//   --no-build    找不到 batch 时不自动 `moon build`
//   --build       先强制 `moon build --target native --target-dir target/r21-b`
//
// 流程:
//   1. 通过原生 batch(--json) 调用同一 MoonBit 内核的 export 协议
//      (figure_tikz / report_latex; tabular 由内核 table_latex 现场生成);
//   2. 生成并校验: 整篇报告(中文, ctexart + XeLaTeX)、独立图(中文, ctexart +
//      XeLaTeX)、ASCII 独立图(article + pdfLaTeX)、TikZ 片段,以及一个
//      故意引用未包含表格的独立图(应 unresolved + LaTeX 未定义引用警告);
//   3. 在系统临时目录用 xelatex/pdflatex 编译到交叉引用稳定(至少两遍),
//      断言退出码 0、无 undefined references / multiply defined labels /
//      rerun / hyperref token 警告;断言 .aux 的 \newlabel 数量与 key 匹配;
//   4. 断言图表顺序、caption 先于 label、坐标数量、分段/图例、交叉引用、转义;
//   5. 把通过校验的 .tex 写入 examples/generated/,并写 r2.1-export-verify.json。
//
// 退出码: 0 全部通过;1 有断言失败;3 找不到/未接线 batch 或 TeX 工具链。
// 环境变量: CAIRN_BATCH_EXE(优先), CAIRN_XELATEX, CAIRN_PDFLATEX, CAIRN_TEX_DIR。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const outDir = path.join(root, "examples", "generated");
const argv = new Set(process.argv.slice(2));
const keepTemp = argv.has("--keep-temp");
const noBuild = argv.has("--no-build");

const checks = [];
function check(name, cond, detail) {
  const ok = !!cond;
  checks.push({ name, ok, ...(ok || detail === undefined ? {} : { detail: String(detail).slice(0, 900) }) });
  if (ok) {
    console.log("  PASS " + name);
  } else {
    console.log("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).slice(0, 500)));
  }
  return ok;
}
function section(title) {
  console.log("\n== " + title + " ==");
}
function fatal(msg) {
  console.error("\n[r21-export-demo] " + msg);
  process.exit(3);
}

// ======================= 定位 batch 产物 =======================

function batchCandidates() {
  return [
    process.env.CAIRN_BATCH_EXE,
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "release", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "target", "r21-b", "native", "debug", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "target", "r21-b", "native", "release", "build", "cmd", "batch", "batch.exe"),
    path.join(root, "_build", "native", "debug", "build", "cmd", "batch", "batch"),
  ].filter(Boolean);
}
function findBatch() {
  for (const p of batchCandidates()) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {
      /* try next */
    }
  }
  return null;
}
function maybeBuildBatch() {
  if (noBuild) return null;
  const moonBin = path.join(os.homedir(), ".moon", "bin");
  const moonExe = path.join(moonBin, "moon.exe");
  const moon = fs.existsSync(moonExe) ? moonExe : "moon";
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") || "Path";
  env[pathKey] = moonBin + path.delimiter + (env[pathKey] || "");
  console.log("[r21-export-demo] batch 不存在,运行: moon build --target native --target-dir target/r21-b");
  const r = spawnSync(moon, ["build", "--target", "native", "--target-dir", "target/r21-b"], {
    cwd: root,
    env,
    stdio: "inherit",
    timeout: 600000,
  });
  if (r.error || r.status !== 0) {
    console.error("[r21-export-demo] moon build 失败: " + (r.error ? r.error.message : "exit " + r.status));
    return null;
  }
  return findBatch();
}

let batchExe = argv.has("--build") ? null : findBatch();
if (!batchExe) batchExe = maybeBuildBatch();
if (!batchExe) {
  fatal(
    "找不到原生 batch 产物。请先运行: moon build --target native --target-dir target/r21-b\n" +
      "  或设置 CAIRN_BATCH_EXE 指向已构建的 batch.exe。已尝试:\n  " +
      batchCandidates().join("\n  ")
  );
}
console.log("[r21-export-demo] batch: " + path.relative(root, batchExe).replace(/\\/g, "/"));

// ======================= 调用内核 =======================

function callKernel(req, label) {
  const r = spawnSync(batchExe, ["--json", "-"], {
    input: JSON.stringify(req),
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    timeout: 300000,
    cwd: root,
  });
  if (r.error) throw new Error((label || "batch") + ": spawn failed: " + r.error.message);
  const stdout = String(r.stdout || "").trim();
  if (!stdout) {
    throw new Error(
      (label || "batch") + ": batch 没有输出(exit " + r.status + "): " + String(r.stderr || "").slice(0, 500)
    );
  }
  let resp;
  try {
    resp = JSON.parse(stdout);
  } catch {
    throw new Error(
      (label || "batch") + ": batch 输出不是 JSON(exit " +
        r.status + "): " + stdout.slice(0, 200) + " … stderr: " + String(r.stderr || "").slice(0, 300)
    );
  }
  return resp;
}

function errText(resp) {
  if (resp && Array.isArray(resp.errors) && resp.errors.length) {
    return resp.errors.map((e) => `${e.code}: ${e.message}`).join("; ");
  }
  return JSON.stringify(resp).slice(0, 500);
}

function exportRequest(req, label) {
  const resp = callKernel(req, label);
  if (!resp || resp.ok !== true) {
    const msg = errText(resp);
    if (/不支持的 op/.test(msg)) {
      fatal(
        "当前 batch 尚未接线导出 op(" + label + "): " + msg + "\n" +
          "  需要主代理在 src/core/protocol.mbt 的分派里优先调用 r2_handle_export_request(request_json),\n" +
          "  然后重建 batch(或设置 CAIRN_BATCH_EXE 指向已集成的 batch.exe)。"
      );
    }
    throw new Error(label + " 返回 ok=false: " + msg);
  }
  return resp;
}

// ======================= 演示模型(首例) =======================

const scatterPoints = [
  { x: 0, y: 0 },
  { x: 1, y: 1.1 },
  { x: 2, y: 3.9 },
  { x: 4, y: 16.2 },
];

function sampleCurve(fn, step = 0.25) {
  const pts = [];
  const n = Math.round(4 / step);
  for (let i = 0; i <= n; i++) {
    const t = Number((i * step).toFixed(10));
    pts.push({ x: t, y: Number(fn(t).toFixed(12)) });
  }
  return [pts];
}

const baseCurves = [
  {
    id: "c4:curve:0",
    name: "t^2",
    legend: "t^2",
    expr: "t^2",
    color: "#1f6feb",
    style: "solid",
    hidden: false,
    state: "ok",
    breaks: [],
    segments: sampleCurve((t) => t * t),
  },
  {
    id: "c4:curve:1",
    name: "1.01*t^2",
    legend: "1.01*t^2",
    expr: "1.01*t^2",
    color: "#d97706",
    style: "dashed",
    hidden: false,
    state: "ok",
    breaks: [],
    segments: sampleCurve((t) => 1.01 * t * t),
  },
];

const refs = {
  obs: { kind: "table", key: "tab:lbl_obs", text: "表 1", labelId: "lbl_obs", cellId: "c3" },
  fit: { kind: "chart", key: "fig:lbl_fit", text: "图 1", labelId: "lbl_fit", cellId: "c4" },
  "fit-curve-0": {
    kind: "layer",
    key: "fig:lbl_fit",
    layerName: "t² 模型",
    text: "图 1 · t² 模型",
    labelId: "lbl_layer_0",
  },
  "fit-curve-1": {
    kind: "layer",
    key: "fig:lbl_fit",
    layerName: "1.01t² 模型",
    text: "图 1 · 1.01t² 模型",
    labelId: "lbl_layer_1",
  },
};

function baseFigure(overrides = {}) {
  return {
    cellId: "c4",
    labelId: "lbl_fit",
    labelName: "fit",
    number: 1,
    title: "实测点与两条模型曲线",
    caption: "",
    xLabel: "t",
    yLabel: "y",
    xUnit: "",
    yUnit: "",
    xMin: 0,
    xMax: 4,
    yMin: 0,
    yMax: 17,
    scatter: {
      visible: true,
      legend: "Observed",
      color: "#c0392b",
      marker: "o",
      points: scatterPoints,
    },
    curves: baseCurves,
    refs: {},
    warnings: [],
    ...overrides,
  };
}

const reportFigure = baseFigure({
  caption: '数据见 ref["obs"]；两条曲线分别为 t² 与 1.01t²，t=3 处无实测点。',
  refs: {
    obs: refs.obs,
    fit: refs.fit,
    "fit-curve-0": refs["fit-curve-0"],
    "fit-curve-1": refs["fit-curve-1"],
  },
});

const standaloneFigure = baseFigure({
  caption: "实测点与两条模型曲线（t ∈ [0,4]）。t=3 处无实测点，t² 与 1.01t² 的取值分别为 9 与 9.09。",
  refs: { fit: refs.fit },
});

const externalRefFigure = baseFigure({
  caption: '数据见 ref["obs"]。',
  refs: { obs: refs.obs, fit: refs.fit },
});

const asciiFigure = baseFigure({
  cellId: "c4",
  labelId: "lbl_ascii_fit",
  labelName: "ascii_fit",
  title: "Observed data and two fitted curves",
  caption: "Observed data and two fitted curves on t in [0,4].",
  xUnit: "s",
  yUnit: "m",
  curves: baseCurves.map((c, i) => ({
    ...c,
    name: i === 0 ? "t^2" : "1.01 t^2",
    legend: i === 0 ? "t^2" : "1.01 t^2",
  })),
  refs: {
    ascii_fit: { kind: "chart", key: "fig:lbl_ascii_fit", text: "Figure 1", labelId: "lbl_ascii_fit" },
  },
});

// ASCII 报告:验证 row/formula/result 引用 → 顶部 \phantomsection\label 锚点 +
// \hyperref 在真实 pdflatex 下解析(全部 ASCII,不涉及固定中文“表/图”前缀)。
const anchorTable = "\\begin{tabular}{ll}\n\\hline\nRow & Value \\\\\n\\hline\n3 & 9 \\\\\n\\hline\n\\end{tabular}";
const anchorsReport = {
  title: "Row, formula and result references",
  toc: false,
  blocks: [
    { type: "heading", level: 1, text: 'See ref["row"], ref["formula"] and ref["result"]' },
    {
      type: "paragraph",
      text: 'Row ref["row"], formula ref["formula"], result ref["result"]; table below.',
    },
    {
      type: "table",
      caption: 'Table caption sees ref["row"].',
      labelId: "lbl_anchor_t",
      labelName: "anchor_tbl",
      number: 1,
      key: "tab:anchors",
      tabular: anchorTable,
      refs: {},
    },
    { type: "paragraph", text: 'Back to ref["result"] and ref["formula"].' },
  ],
  refs: {
    row: { kind: "row", key: "row:r3", text: "Row 3", labelId: "lbl_row_3", cellId: "c3" },
    formula: { kind: "formula", key: "form:f1", text: "Formula 1", labelId: "lbl_formula_1" },
    result: { kind: "result", key: "res:x", text: "Result 2", labelId: "lbl_result_2" },
  },
  warnings: [],
};

// tabular 由同一内核的 table_latex 现场生成(不手写字面量);标题注释用于验证
// 带前导 "% ..." 注释的 tabular 也被接受,且中文标题注释触发 ctexart。
const tableCells = [
  { id: "c1", source: "y = {0,1.1,3.9,_,16.2}" },
  { id: "c2", source: "it = t in 0..4" },
  { id: "c3", source: "table[\n  t in 0..4\n  y[t+1]\n]" },
];

function buildReport(tabular) {
  return {
    title: "实测点与二次拟合曲线",
    toc: true,
    blocks: [
      { type: "heading", level: 1, text: "数据与拟合" },
      {
        type: "paragraph",
        text:
          '本报告给出 4 个实测点与两条连续模型曲线。ref["fit"] 叠加了函数 t² 与 1.01t²；' +
          'ref["obs"] 列出各参数位置的实测值。其中 ref["fit-curve-0"] 和 ref["fit-curve-1"] 分别对应两条曲线。',
      },
      { type: "figure", model: reportFigure },
      { type: "heading", level: 2, text: "实测数据表" },
      {
        type: "table",
        caption: '曲线见 ref["fit"]；其中 ref["fit-curve-0"] 为二次模型。',
        labelId: "lbl_obs",
        labelName: "obs",
        cellId: "c3",
        number: 1,
        tabular,
        refs: { "fit-curve-0": refs["fit-curve-0"] },
      },
      { type: "heading", level: 2, text: 'ref["fit"] 与 ref["obs"] 对照' },
      {
        type: "paragraph",
        text:
          '由 ref["obs"] 与 ref["fit"] 可见：t=3 处没有实测点，但两条函数曲线在 t=3 处均有取值（9 与 9.09）。' +
          '拟合曲线见 ref["fit-curve-1"]；全部数据见 ref["obs"]。',
      },
    ],
    refs,
    warnings: [],
  };
}

// ======================= 生成响应 =======================

section("内核导出响应(figure_tikz / report_latex)");
let tableResp, reportResp, figureResp, snippetResp, asciiResp, externalResp, anchorsResp;
try {
  tableResp = callKernel({ op: "table_latex", language: "0.1", cells: tableCells, options: { title: "实测数据" } }, "table_latex");
  if (!tableResp || tableResp.ok !== true || typeof tableResp.latex !== "string") {
    throw new Error("table_latex 失败,无法生成演示表格: " + errText(tableResp));
  }
  check(
    "table_latex 生成带标题注释的 tabular",
    tableResp.latex.includes("% 实测数据") &&
      tableResp.latex.includes("\\begin{tabular}") &&
      tableResp.latex.includes("\\end{tabular}") &&
      tableResp.latex.includes("$16.2$") &&
      tableResp.latex.includes("\\textbf{y[t+1]}"),
    tableResp.latex.slice(0, 200)
  );

  const reportReq = { op: "report_latex", language: "0.1", report: buildReport(tableResp.latex) };
  reportResp = exportRequest(reportReq, "report_latex");
  check("report_latex 返回 ok:true, warnings=[], unresolved=[]",
    Array.isArray(reportResp.warnings) && reportResp.warnings.length === 0 &&
      Array.isArray(reportResp.unresolved) && reportResp.unresolved.length === 0,
    JSON.stringify({ warnings: reportResp.warnings, unresolved: reportResp.unresolved }));

  figureResp = exportRequest(
    { op: "figure_tikz", language: "0.1", mode: "standalone", model: standaloneFigure },
    "figure_tikz standalone(中文)"
  );
  check("figure_tikz mode=\"standalone\" 回显", figureResp.mode === "standalone", figureResp.mode);
  check("figure_tikz(自包含图注) warnings=[], unresolved=[]",
    figureResp.warnings.length === 0 && figureResp.unresolved.length === 0,
    JSON.stringify({ warnings: figureResp.warnings, unresolved: figureResp.unresolved }));

  snippetResp = exportRequest(
    { op: "figure_tikz", language: "0.1", model: standaloneFigure },
    "figure_tikz(snippet, mode 省略)"
  );
  check("figure_tikz mode 省略默认 snippet", snippetResp.mode === "snippet", snippetResp.mode);
  check("snippet 与 standalone 响应中的 tikz 相同", snippetResp.tikz === figureResp.tikz);
  check("tikz 字段仅绘图主体(以 tikzpicture 起止)",
    figureResp.tikz.startsWith("\\begin{tikzpicture}") &&
      figureResp.tikz.endsWith("\\end{tikzpicture}") &&
      !figureResp.tikz.includes("\\documentclass") &&
      !figureResp.tikz.includes("\\begin{figure}"),
    figureResp.tikz.slice(0, 80));

  asciiResp = exportRequest(
    { op: "figure_tikz", language: "0.1", mode: "standalone", model: asciiFigure },
    "figure_tikz standalone(ASCII)"
  );
  check("ASCII 图 warnings=[], unresolved=[]",
    asciiResp.warnings.length === 0 && asciiResp.unresolved.length === 0,
    JSON.stringify({ warnings: asciiResp.warnings, unresolved: asciiResp.unresolved }));

  externalResp = exportRequest(
    { op: "figure_tikz", language: "0.1", mode: "standalone", model: externalRefFigure },
    "figure_tikz standalone(外部引用)"
  );
  const extU = Array.isArray(externalResp.unresolved) ? externalResp.unresolved : [];
  check(
    "未包含的表引用列入 unresolved: {name:\"obs\", key:\"tab:lbl_obs\", included:false, where:\"caption\"}",
    extU.length === 1 &&
      extU[0].name === "obs" &&
      extU[0].key === "tab:lbl_obs" &&
      extU[0].included === false &&
      extU[0].where === "caption" &&
      typeof extU[0].reason === "string",
    JSON.stringify(extU)
  );
  check("未包含引用仍输出 \\ref(不编造编号)",
    externalResp.standalone.includes("\\protect\\ref{tab:lbl_obs}") &&
      !externalResp.standalone.includes("表 1"),
    externalResp.standalone.split("\n").filter((l) => l.includes("caption")).join("\n"));

  anchorsResp = exportRequest(
    { op: "report_latex", language: "0.1", report: anchorsReport },
    "report_latex(row/formula/result 锚点)"
  );
  check("锚点报告: ASCII → article, warnings/unresolved 为空",
    anchorsResp.tex.includes("\\documentclass{article}") &&
      anchorsResp.warnings.length === 0 && anchorsResp.unresolved.length === 0,
    JSON.stringify({ w: anchorsResp.warnings, u: anchorsResp.unresolved }));
} catch (e) {
  fatal(String(e && e.message ? e.message : e));
}

// ======================= 文本内容断言(在编译前) =======================

section("生成内容断言(报告 / 独立图 / 片段)");
const reportTex = reportResp.tex;
const figureTex = figureResp.standalone;
const asciiTex = asciiResp.standalone;
const snippetTex = snippetResp.snippet;

function countAll(hay, needle) {
  let n = 0;
  let i = 0;
  while (true) {
    const j = hay.indexOf(needle, i);
    if (j < 0) break;
    n += 1;
    i = j + needle.length;
  }
  return n;
}
function extractPlots(tex) {
  const out = [];
  const re = /\\addplot\[([^\]]*)\]\s*coordinates\s*\{([\s\S]*?)\};/g;
  let m;
  while ((m = re.exec(tex)) !== null) {
    const pts = [];
    const pre = /\(([^()]+)\)/g;
    let q;
    while ((q = pre.exec(m[2])) !== null) {
      const [xs, ys, ...rest] = q[1].split(",");
      pts.push({ x: Number(xs), y: Number(ys), raw: q[1], extra: rest.length });
    }
    out.push({ opts: m[1], points: pts });
  }
  return out;
}
function checkFloatOrder(tex, env, wantCount) {
  let count = 0;
  let pos = 0;
  const open = `\\begin{${env}}`;
  const close = `\\end{${env}}`;
  while (true) {
    const s = tex.indexOf(open, pos);
    if (s < 0) break;
    const e = tex.indexOf(close, s);
    if (e < 0) {
      count += 1;
      check(`${env} #${count}: 有 \\end{${env}}`, false, "缺少结束环境");
      break;
    }
    const body = tex.slice(s, e);
    count += 1;
    const ci = body.indexOf("\\caption{");
    const li = body.indexOf("\\label{");
    check(`${env} #${count}: \\caption 先于 \\label 且两者都存在`, ci >= 0 && li > ci, body.slice(0, 180));
    pos = e + close.length;
  }
  check(`${env} 环境数量 = ${wantCount}`, count === wantCount, "实际 " + count);
  return count;
}

// --- 通用 preamble/依赖 ---
check("报告含 amsmath/amssymb", reportTex.includes("\\usepackage{amsmath,amssymb}"));
check("报告含 pgfplots + compat=1.18", reportTex.includes("\\usepackage{pgfplots}") && reportTex.includes("\\pgfplotsset{compat=1.18}"));
check("报告含 hyperref", reportTex.includes("\\usepackage[bookmarks=false]{hyperref}"));
check("报告含 array(有表格)", reportTex.includes("\\usepackage{array}"));
check("报告中文→ctexart/XeLaTeX", reportTex.includes("\\documentclass[UTF8]{ctexart}") && reportTex.includes("!TeX program = xelatex"));
check("报告不含 article/pdflatex 文档类", !reportTex.includes("\\documentclass{article}") && !reportTex.includes("!TeX program = pdflatex"));
check("中文独立图→ctexart/XeLaTeX", figureTex.includes("\\documentclass[UTF8]{ctexart}") && figureTex.includes("!TeX program = xelatex"));
check("ASCII 独立图→article/pdfLaTeX", asciiTex.includes("\\documentclass{article}") && asciiTex.includes("!TeX program = pdflatex") && !asciiTex.includes("ctexart"));

// --- 报告结构 ---
check("报告 \\tableofcontents", reportTex.includes("\\tableofcontents"));
check("报告 \\title 含标题", reportTex.includes("\\title{实测点与二次拟合曲线}"));
check("报告一级标题 \\section{数据与拟合}", reportTex.includes("\\section{数据与拟合}"));
check("报告二级标题(含引用与 \\protect)", reportTex.includes("\\subsection{实测数据表}") && reportTex.includes("\\subsection{图~\\protect\\ref{fig:lbl_fit} 与 表~\\protect\\ref{tab:lbl_obs} 对照}"));
check("报告标题在 \\begin{document} 后、TOC 前", (() => { const a = reportTex.indexOf("\\title{"), b = reportTex.indexOf("\\begin{document}"), c = reportTex.indexOf("\\tableofcontents"); return a > b && c > a; })());
check("报告 block 顺序: heading → paragraph → figure → heading → table → heading → paragraph",
  reportTex.indexOf("\\section{数据与拟合}") < reportTex.indexOf("\\begin{figure}") &&
    reportTex.indexOf("\\begin{figure}") < reportTex.indexOf("\\subsection{实测数据表}") &&
    reportTex.indexOf("\\subsection{实测数据表}") < reportTex.indexOf("\\begin{table}") &&
    reportTex.indexOf("\\begin{table}") < reportTex.indexOf("\\subsection{图~\\protect\\ref{fig:lbl_fit} 与 表~"),
  "figure/table/heading 顺序不对");
check("报告 figure 环境在 table 环境之前", reportTex.indexOf("\\begin{figure}") < reportTex.indexOf("\\begin{table}"));
check("报告的 table 环境使用 \\small + 原样 tabular(含标题注释)", reportTex.includes("\\small\n% 实测数据\n\\begin{tabular}{rr}") && reportTex.includes("\\textbf{y[t+1]}"));
check("报告无残留 ref[ 标记", !reportTex.includes("ref["));
check("报告无用户原始公式 TeX 注入(t^2 仅转义图例)", !reportTex.includes("$t^2$") && !reportTex.toLowerCase().includes("nan") && !reportTex.includes("Infinity"));

// --- caption/label & 交叉引用 ---
checkFloatOrder(reportTex, "figure", 1);
checkFloatOrder(reportTex, "table", 1);
checkFloatOrder(figureTex, "figure", 1);
checkFloatOrder(asciiTex, "figure", 1);
check("报告标签: fig:lbl_fit 与 tab:lbl_obs", reportTex.includes("\\label{fig:lbl_fit}") && reportTex.includes("\\label{tab:lbl_obs}"));
check("图注引表(ref[obs]→表~\\protect\\ref{tab:lbl_obs})", reportTex.includes("\\caption{数据见 表~\\protect\\ref{tab:lbl_obs}；两条曲线分别为 t² 与 1.01t²，t=3 处无实测点。}\\label{fig:lbl_fit}"));
check("表注引图(ref[fit]→图~\\protect\\ref{fig:lbl_fit})", reportTex.includes("\\caption{曲线见 图~\\protect\\ref{fig:lbl_fit}；其中 图~\\protect\\ref{fig:lbl_fit}（t² 模型） 为二次模型。}\\label{tab:lbl_obs}"));
check("layer 引用→图~\\ref{图 key}（layerName,已转义/保留中文）", reportTex.includes("图~\\protect\\ref{fig:lbl_fit}（t² 模型）") && reportTex.includes("图~\\protect\\ref{fig:lbl_fit}（1.01t² 模型）"));
check("正文引用: ref[fit]→图~\\protect\\ref{fig:lbl_fit}; ref[obs]→表~\\protect\\ref{tab:lbl_obs}",
  reportTex.includes("图~\\protect\\ref{fig:lbl_fit} 叠加了函数 t² 与 1.01t²；表~\\protect\\ref{tab:lbl_obs} 列出各参数位置的实测值。") &&
    reportTex.includes("由 表~\\protect\\ref{tab:lbl_obs} 与 图~\\protect\\ref{fig:lbl_fit} 可见"));
check("报告无 \\hyperref(演示未用 row/formula/result;且无 unresolved 锚点)",
  !reportTex.includes("\\hyperref[") && !reportTex.includes("\\phantomsection"),
  "row/formula/result 外部锚点不应出现在本演示报告中");
check("报告不含未解析占位 ??", !reportTex.includes("??"));
check("独立图 label/标题回退: 自包含 caption 且 key 来自 refs.fit(显式 fig:lbl_fit)",
  figureTex.includes("\\caption{实测点与两条模型曲线（t ∈ [0,4]）。t=3 处无实测点，t² 与 1.01t² 的取值分别为 9 与 9.09。}\\label{fig:lbl_fit}"));
check("外部引用独立图: 仍写 \\ref 且 label 为自身 fig:lbl_fit",
  externalResp.standalone.includes("\\caption{数据见 表~\\protect\\ref{tab:lbl_obs}。}\\label{fig:lbl_fit}") &&
    !externalResp.standalone.includes("表 1"));

// --- TikZ 内容 ---
check("报告 TikZ: 1 个散点 addplot + 2 条曲线各 1 段 = 3 个 \\addplot", countAll(reportTex, "\\addplot[") === 3, countAll(reportTex, "\\addplot["));
check("报告 TikZ: 3 个图例(Observed / t^2 / 1.01*t^2),无重复图例",
  countAll(reportTex, "\\addlegendentry{") === 3 &&
    countAll(reportTex, "\\addlegendentry{Observed}") === 1 &&
    countAll(reportTex, "\\addlegendentry{t\\textasciicircum{}2}") === 1 &&
    countAll(reportTex, "\\addlegendentry{1.01*t\\textasciicircum{}2}") === 1,
  "legend counts: " + countAll(reportTex, "\\addlegendentry{"));
check("散点样式: only marks, mark=*, mark size=2.2pt, RGB #c0392b",
  reportTex.includes("\\addplot[only marks, mark=*, mark size=2.2pt, color={rgb,255:red,192;green,57;blue,43}, draw={rgb,255:red,192;green,57;blue,43}] coordinates {"));
check("曲线样式: no marks + RGB + solid/dashed + line width=1.2pt",
  reportTex.includes("\\addplot[no marks, color={rgb,255:red,31;green,111;blue,235}, solid, line width=1.2pt] coordinates {") &&
    reportTex.includes("\\addplot[no marks, color={rgb,255:red,217;green,119;blue,6}, dashed, line width=1.2pt] coordinates {"));
const plots = extractPlots(reportTex);
check("坐标解析: 共 3 个 addplot", plots.length === 3, "实际 " + plots.length);
check("散点坐标数量 = 4 且内容正确", plots[0] && plots[0].points.length === 4 &&
  plots[0].points.map((p) => p.raw).join(" ") === "0,0 1,1.1 2,3.9 4,16.2",
  plots[0] ? plots[0].points.map((p) => p.raw).join(" ") : "缺");
check("两条曲线各 17 点,覆盖 [0,4](t=3 有值,即使无实测点)", plots.length === 3 &&
  plots[1].points.length === 17 && plots[2].points.length === 17 &&
  plots[1].points[0].x === 0 && plots[1].points[16].x === 4 &&
  plots[2].points[0].x === 0 && plots[2].points[16].x === 4 &&
  plots[1].points.some((p) => p.raw === "3,9") &&
  plots[2].points.some((p) => p.raw === "3,9.09"),
  plots.length === 3 ? `len ${plots[1].points.length}/${plots[2].points.length}` : "缺");
check("轴限/轴标签: xmin=0,xmax=4,ymin=0,ymax=17, xlabel=$t$, ylabel=$y$",
  reportTex.includes("xlabel={$t$}, ylabel={$y$}, xmin=0, xmax=4, ymin=0, ymax=17, legend pos=north west]"));
check("所有坐标均为有限数值", plots.every((pl) => pl.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.extra === 0)));
check("无 -0 / NaN / Inf 坐标", !/[(,]-(?:0)(?:[),])/.test(reportTex) && !/\(([^()]*)(NaN|Infinity|inf)/.test(reportTex));
check("ASCII 图: 轴标签带单位 $t$ / s、$y$ / m",
  asciiTex.includes("xlabel={$t$ / s}, ylabel={$y$ / m}"));
check("ASCII 图: 图例转义 t\\textasciicircum{}2 等", asciiTex.includes("\\addlegendentry{t\\textasciicircum{}2}") && asciiTex.includes("\\addlegendentry{1.01 t\\textasciicircum{}2}"));
const asciiPlots = extractPlots(asciiTex);
check("ASCII 图: 4 + 17 + 17 点, 3 addplot", asciiPlots.length === 3 && asciiPlots[0].points.length === 4 && asciiPlots[1].points.length === 17 && asciiPlots[2].points.length === 17);

// --- row/formula/result 锚点报告(ASCII, article + pdflatex) ---
const anchorsTex = anchorsResp.tex;
check("锚点报告: ASCII → article;标题/正文/表注中的 \\hyperref 均带 \\protect",
  anchorsTex.includes("\\documentclass{article}") &&
    anchorsTex.includes("\\section{See \\protect\\hyperref[row:r3]{Row 3}, \\protect\\hyperref[form:f1]{Formula 1} and \\protect\\hyperref[res:x]{Result 2}}") &&
    anchorsTex.includes("Row \\protect\\hyperref[row:r3]{Row 3}, formula \\protect\\hyperref[form:f1]{Formula 1}, result \\protect\\hyperref[res:x]{Result 2}; table below.") &&
    anchorsTex.includes("\\caption{Table caption sees \\protect\\hyperref[row:r3]{Row 3}.}") &&
    anchorsTex.includes("Back to \\protect\\hyperref[res:x]{Result 2} and \\protect\\hyperref[form:f1]{Formula 1}."));
check("锚点报告: 顶部 3 个 \\phantomsection\\label 锚点(row:/form:/res:) + 表标签,全部在 \\title 之前",
  ["row:r3", "form:f1", "res:x"].every((k) => anchorsTex.includes("\\phantomsection\\label{" + k + "}\n")) &&
    anchorsTex.indexOf("\\phantomsection\\label{") < anchorsTex.indexOf("\\title{") &&
    anchorsTex.includes("\\label{tab:anchors}") &&
    anchorsTex.indexOf("\\begin{document}") < anchorsTex.indexOf("\\phantomsection\\label{"));
check("锚点报告: 纯 ASCII、无 ??、无残留 ref[,锚点各一次",
  !/[^\x00-\x7F]/.test(anchorsTex) && !anchorsTex.includes("??") && !anchorsTex.includes('ref["') &&
    ["row:r3", "form:f1", "res:x"].every((k) => countAll(anchorsTex, "\\label{" + k + "}") === 1));

// --- snippet ---
check("snippet 以 ASCII 注释开头并含导言依赖(pgfplots, compat, amsmath/amssymb)",
  snippetTex.startsWith("%") &&
    snippetTex.includes("\\usepackage{pgfplots}") &&
    snippetTex.includes("\\pgfplotsset{compat=1.18}") &&
    snippetTex.includes("\\usepackage{amsmath,amssymb}") &&
    snippetTex.includes("\\usepackage[bookmarks=false]{hyperref}"));
check("snippet 说明 ctex/XeLaTeX 与 article/pdfLaTeX", snippetTex.includes("ctexart") && snippetTex.includes("XeLaTeX") && snippetTex.includes("article") && snippetTex.includes("pdfLaTeX"));
check("snippet = 注释 + tikz(不含 document/figure 环境)", snippetTex.trimEnd().endsWith(figureResp.tikz) && !snippetTex.includes("\\begin{document}") && !snippetTex.includes("\\begin{figure}") && snippetTex.includes("\\begin{tikzpicture}"));
check("snippet 全文 ASCII(可直接贴入任意文档)", !/[^\x00-\x7F]/.test(snippetTex));

// ======================= TeX 编译 =======================

section("TeX 编译(临时目录;循环至交叉引用稳定)");
const texDir = process.env.CAIRN_TEX_DIR || "C:\\texlive\\2026\\bin\\windows";
function findTex(name) {
  const envName = name === "xelatex" ? process.env.CAIRN_XELATEX : process.env.CAIRN_PDFLATEX;
  if (envName && fs.existsSync(envName)) return envName;
  const known = path.join(texDir, name + ".exe");
  if (fs.existsSync(known)) return known;
  const probe = spawnSync(name, ["--version"], { encoding: "utf8" });
  if (!probe.error && probe.status === 0) return name;
  fatal("找不到 TeX 引擎 " + name + "。请安装 TeX Live 或设置 PATH / CAIRN_" + name.toUpperCase());
}
const xelatex = findTex("xelatex");
const pdflatex = findTex("pdflatex");
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cairn-r21-export-"));
console.log("[r21-export-demo] temp: " + tmpRoot);

function engineLabel(exe) {
  return path.basename(exe).replace(/\.exe$/i, "");
}
function compileDoc(fileName, engineExe, expectedLabels, opts = {}) {
  const dir = fs.mkdtempSync(path.join(tmpRoot, fileName.replace(/\.tex$/, "") + "-"));
  const src = opts.content;
  fs.writeFileSync(path.join(dir, fileName), src, "utf8");
  const base = fileName.replace(/\.tex$/, "");
  const logPath = path.join(dir, base + ".log");
  const auxPath = path.join(dir, base + ".aux");
  const pdfPath = path.join(dir, base + ".pdf");
  const eng = engineLabel(engineExe);
  let passes = 0;
  let statusOk = true;
  for (let pass = 1; pass <= 6; pass++) {
    const r = spawnSync(engineExe, ["-interaction=nonstopmode", "-halt-on-error", "-file-line-error", fileName], {
      cwd: dir,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 300000,
    });
    passes = pass;
    if (r.error || r.status !== 0) {
      statusOk = false;
      const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
      check(`${fileName} · ${eng} pass ${pass} exit 0`, false,
        (r.error ? r.error.message : "exit " + r.status) + " :: " + log.slice(-700));
      break;
    }
    const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
    const stable = pass >= 2 && !/Rerun to get/i.test(log) && !/Label\(s\) may have changed/i.test(log);
    if (stable) break;
  }
  if (statusOk) check(`${fileName} · ${eng} 至少两遍 exit 0(实际 ${passes} 遍)`, passes >= 2);
  const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
  const aux = fs.existsSync(auxPath) ? fs.readFileSync(auxPath, "utf8") : "";
  const pdfOk = fs.existsSync(pdfPath) && fs.statSync(pdfPath).size > 0;
  check(`${fileName} · 生成非空 PDF`, pdfOk);
  let auxOk = true;
  if (opts.expectUndefined) {
    check(`${fileName} · 预期未定义引用警告(仍输出 \\ref,不编造编号)`,
      /undefined/i.test(log) && new RegExp(opts.expectUndefined.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(log),
      log.split("\n").filter((l) => /undefined|Reference/i.test(l)).slice(0, 6).join(" | "));
    check(`${fileName} · 无 multiply defined labels`, !/multiply defined/i.test(log), log.split("\n").filter((l) => /multiply defined/i.test(l)).join(" | "));
  } else {
    check(`${fileName} · 日志无 undefined 引用`, !/undefined/i.test(log),
      log.split("\n").filter((l) => /undefined/i.test(l)).slice(0, 8).join(" | "));
    check(`${fileName} · 日志无 multiply defined labels`, !/multiply defined/i.test(log),
      log.split("\n").filter((l) => /multiply defined/i.test(l)).slice(0, 8).join(" | "));
    check(`${fileName} · 日志无 "Token not allowed in a PDF string"`, !/Token not allowed/i.test(log),
      log.split("\n").filter((l) => /Token not allowed/i.test(l)).slice(0, 4).join(" | "));
    check(`${fileName} · 日志无 Rerun / Label(s) may have changed`, !/Rerun to get|Label\(s\) may have changed/i.test(log),
      log.split("\n").filter((l) => /Rerun|may have changed/i.test(l)).slice(0, 4).join(" | "));
    check(`${fileName} · 日志无 TeX 错误(^!)`, !/^!/m.test(log),
      log.split("\n").filter((l) => /^!/.test(l)).slice(0, 4).join(" | "));
  }
  const newlabels = [...aux.matchAll(/\\newlabel\{([^}]+)\}/g)].map((m) => m[1]);
  for (const key of expectedLabels) {
    check(`${fileName} · .aux 定义 \\newlabel{${key}}`, newlabels.includes(key), "aux labels: " + newlabels.join(", "));
  }
  check(`${fileName} · .aux 标签数量 = ${expectedLabels.length}(无重复标签)`, newlabels.length === expectedLabels.length, "aux labels: " + newlabels.join(", "));
  // 参考编号必须来自 LaTeX 计数(1 起),不是模型写死:第一遍前无法知道,但最终 aux 有数字。
  for (const key of expectedLabels) {
    // 编号来自 LaTeX 计数器: \newlabel{key}{{<number>}{<page>}...
    // row/formula/result 锚点是 \phantomsection\label,没有计数器编号(首字段为空);
    // figure/table 标签则必须由 LaTeX 给出数字编号(不是模型写死)。
    const esc = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const isAnchor = /^(row|form|res):/.test(key);
    const head = isAnchor
      ? "\\\\newlabel\\{" + esc + "\\}\\{\\{[0-9]*\\}\\{[0-9]+\\}\\{"
      : "\\\\newlabel\\{" + esc + "\\}\\{\\{([0-9]+)\\}\\{[0-9]+\\}\\{";
    auxOk = auxOk && new RegExp(head).test(aux);
  }
  if (expectedLabels.length) check(`${fileName} · .aux 参考编号为 LaTeX 生成的数字`, auxOk, aux.slice(0, 500));
  return { dir, passes, log, aux, pdfPath, base };
}

const reportC = compileDoc("r2.1-report.tex", xelatex, ["fig:lbl_fit", "tab:lbl_obs"], { content: reportTex });
check("报告 .aux 中 fig:lbl_fit 与 tab:lbl_obs 均为编号 1", /\\newlabel\{fig:lbl_fit\}\{\{1\}\{/.test(reportC.aux) && /\\newlabel\{tab:lbl_obs\}\{\{1\}\{/.test(reportC.aux), reportC.aux.split("\n").filter((l) => /newlabel/.test(l)).join(" | "));
check("报告 .aux 的 caption 字段为交叉引用后的字节(含 \\ref tab:lbl_obs 与 \\ref fig:lbl_fit)",
  /\\newlabel\{fig:lbl_fit\}[\s\S]*?tab:lbl_obs/.test(reportC.aux) && /\\newlabel\{tab:lbl_obs\}[\s\S]*?fig:lbl_fit/.test(reportC.aux));
check("报告包含 \\hypertarget/\\phantomsection? 演示无 row 引用 → 无锚点", !reportTex.includes("\\phantomsection"));

const figureC = compileDoc("r2.1-figure.tex", xelatex, ["fig:lbl_fit"], { content: figureTex });
const asciiC = compileDoc("r2.1-figure-en.tex", pdflatex, ["fig:lbl_ascii_fit"], { content: asciiTex });
const externalC = compileDoc("r2.1-figure-external-ref.tex", xelatex, ["fig:lbl_fit"], {
  content: externalResp.standalone,
  expectUndefined: "tab:lbl_obs",
});
const anchorsC = compileDoc("r2.1-refs.tex", pdflatex, ["row:r3", "form:f1", "res:x", "tab:anchors"], { content: anchorsTex });
check("锚点报告 .aux: row/formula/result 锚点均入 .aux(\\hyperref 目标存在,无 undefined hyperref)",
  /\\newlabel\{row:r3\}/.test(anchorsC.aux) && /\\newlabel\{form:f1\}/.test(anchorsC.aux) &&
    /\\newlabel\{res:x\}/.test(anchorsC.aux) && /\\newlabel\{tab:anchors\}/.test(anchorsC.aux));

// ======================= 写出交付物 =======================

section("写出 examples/generated/*.tex 与验证摘要");
fs.mkdirSync(outDir, { recursive: true });
const written = {};
function emit(relName, content, kind) {
  const abs = path.join(outDir, relName);
  fs.writeFileSync(abs, content, "utf8");
  written[relName] = { bytes: Buffer.byteLength(content, "utf8"), kind };
  console.log("  wrote examples/generated/" + relName + " (" + Buffer.byteLength(content, "utf8") + " bytes)");
}
emit("r2.1-report.tex", reportTex, "report_latex (ctexart, XeLaTeX)");
emit("r2.1-figure.tex", figureTex, "figure_tikz standalone (ctexart, XeLaTeX)");
emit("r2.1-figure-en.tex", asciiTex, "figure_tikz standalone (article, pdfLaTeX)");
emit("r2.1-figure-snippet.tex", snippetTex, "figure_tikz snippet (preamble comments + tikz)");
emit("r2.1-refs.tex", anchorsTex, "report_latex with row/formula/result anchors (article, pdfLaTeX)");

const failed = checks.filter((c) => !c.ok);
const summary = {
  generator: "scripts/r21-export-demo.mjs",
  note: "Generated by the MoonBit kernel via native batch --json (figure_tikz / report_latex; tabular from table_latex).",
  demo: {
    scatterPoints: 4,
    curves: 2,
    curveSamplesPerCurve: 17,
    curveDomain: [0, 4],
    tAt3: { observed: null, "t^2": 9, "1.01*t^2": 9.09 },
    reportBlocks: ["heading", "paragraph", "figure", "heading", "table", "heading", "paragraph"],
    toc: reportTex.includes("\\tableofcontents"),
    labels: { "fig:lbl_fit": "图 1", "tab:lbl_obs": "表 1" },
    externalRefDemo: externalResp.unresolved,
  },
  compile: {
    report: { file: "examples/generated/r2.1-report.tex", engine: "xelatex", class: "ctexart", passes: reportC.passes, pdfBytes: fs.statSync(reportC.pdfPath).size },
    figureZh: { file: "examples/generated/r2.1-figure.tex", engine: "xelatex", class: "ctexart", passes: figureC.passes, pdfBytes: fs.statSync(figureC.pdfPath).size },
    figureEn: { file: "examples/generated/r2.1-figure-en.tex", engine: "pdflatex", class: "article", passes: asciiC.passes, pdfBytes: fs.statSync(asciiC.pdfPath).size },
    anchorsEn: { file: "examples/generated/r2.1-refs.tex", engine: "pdflatex", class: "article", passes: anchorsC.passes, pdfBytes: fs.statSync(anchorsC.pdfPath).size },
    externalRef: { file: "r2.1-figure-external-ref.tex (temp only)", engine: "xelatex", passes: externalC.passes, expectedUndefinedRef: "tab:lbl_obs" },
  },
  checks: { total: checks.length, passed: checks.length - failed.length, failed: failed.length },
  outputs: written,
};
const summaryPath = path.join(outDir, "r2.1-export-verify.json");
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + "\n", "utf8");
console.log("  wrote examples/generated/r2.1-export-verify.json");

// ======================= 汇总 =======================

console.log("\n" + "=".repeat(64));
console.log(`r21-export-demo: ${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length > 0) {
  console.error("FAILED checks:");
  for (const f of failed) console.error("  - " + f.name + (f.detail ? " :: " + f.detail : ""));
  console.error("(TeX 临时目录保留以便排查: " + tmpRoot + ")");
  process.exit(1);
}
if (keepTemp) {
  console.log("TeX 临时目录(保留): " + tmpRoot);
} else {
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
}
console.log("OK: report + standalone figures + snippet generated and compile-verified.");
process.exit(0);
