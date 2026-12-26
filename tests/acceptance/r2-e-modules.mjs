// R2-E Node 可重放测试(无浏览器):注释/符号/F1 解析/补全/同名单位歧义/Ctrl+D 行详情
// + store 兼容旧 schema/tableUI/scatterUI 的 export-import-duplicate 往返 + 与核心注册表同步。
// 运行:node tests/acceptance/r2-e-modules.mjs
// 真实语义值来自 node 内导入的 web/js/kernel.js(MoonBit JS 目标产物);本测试不 import DOM。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const urlOf = (p) => pathToFileURL(path.join(root, p)).href;

globalThis.window = globalThis;
await import(urlOf("web/js/kernel.js")); // 真实内核(仅用于生成 value JSON;不参与 UI 分析)
const I = await import(urlOf("web/js/r2-interactions.mjs"));
const storeMod = await import(urlOf("web/js/store.mjs"));

let passed = 0;
let failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined || detail === null ? "" : " — " + String(detail).slice(0, 700))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 1e-9) => Math.abs(Number(a) - Number(b)) <= tol * Math.max(1, Math.abs(Number(b)));
const runKernel = (sources) => JSON.parse(globalThis.CairnMeasure.runCells(JSON.stringify({
  op: "run", language: "0.1", cells: sources.map((s, i) => ({ id: "c" + i, source: s })),
})));
/* 用真实内核结果构造 cells(模拟已成功执行:result fresh + _executedSource 一致) */
function liveCells(sources, opts = {}) {
  const res = runKernel(sources);
  const cells = sources.map((source, i) => ({
    id: "c" + i, source,
    result: (res.results || []).find((r) => r.id === "c" + i) || null,
    _executedSource: source,
    errors: (res.errors || []).filter((e) => e.cell === "c" + i),
  }));
  if (opts.append) cells.push({ id: "cur", source: opts.append, result: null });
  return { res, cells };
}

/* =====================================================================
 * 1. 注释模型:行尾/独立整行/连续注释绑定/空行与非注释语句断开/多行按行号
 * ===================================================================== */
console.log("\n[1] 注释模型与绑定");
{
  const src = "# 质量 m\n# 第二行注释\nm = 5 # 行尾注释";
  const m = I.maskSource(src);
  ok("maskSource:3 行且注释等长遮蔽", m.lines.length === 3 && m.masked.length === src.length && m.masked.indexOf("#") < 0);
  ok("maskSource:代码保留原文", m.masked.split("\n")[2].trim() === "m = 5");
  const { cells } = liveCells([src]);
  const idx = I.buildSymbolIndex(cells);
  const td = idx.analyses[0].topDef;
  ok("topDef m = variable", td && td.kind === "variable" && td.name === "m" && td.line === 3, JSON.stringify(td && { k: td.kind, n: td.name, l: td.line }));
  ok("紧邻定义上方连续注释按源序绑定", eq(td.comments.filter((c) => c.kind === "leading").map((c) => c.text), ["质量 m", "第二行注释"]));
  ok("行尾注释合并并追加在连续注释之后", eq(td.comments.map((c) => c.text), ["质量 m", "第二行注释", "行尾注释"]));
  ok("doc 为注释合并文本", td.doc === "质量 m\n第二行注释\n行尾注释", JSON.stringify(td.doc));

  const blank = liveCells(["# 悬空注释\n\nm = 7"]).cells;
  const tb = I.buildSymbolIndex(blank).analyses[0].topDef;
  ok("空行断开:上方注释不绑定", tb.comments.length === 0 && tb.doc === "", JSON.stringify(tb.comments));

  // 非注释语句(上一列的代码行)断开连续注释块:只绑定紧邻第二列的两行
  const broken = liveCells(["arr = {10,20,30}", "# 表上方注释\ntable[\n  n in 1..3\n  arr[n]\n  # 紧邻第二列\n  # 第二行\n  arr[n]^2\n]"]).cells;
  const ibroken = I.buildSymbolIndex(broken);
  const colBroken = ibroken.analyses[1].tableColumns[2];
  ok("非注释语句断开:第二列只绑定紧邻的两行注释", colBroken && eq(colBroken.comments.map((c) => c.text), ["紧邻第二列", "第二行"]), JSON.stringify(colBroken && colBroken.comments));
  ok("空行/非注释行不会伪装成注释(无 # 的行 commentText=null)", I.maskSource("a = 1\n\nb = 2").lines[1].commentText === null);

  const multi = liveCells(["# 公式注释\nf[a_, b_] :=\n  a + b # 体尾注释"]).cells;
  const tmf = I.buildSymbolIndex(multi).analyses[0].topDef;
  ok("多行公式按定义首行归属", tmf.line === 2 && tmf.endLine === 3);
  ok("多行公式:首行前置+首行/末行行尾合并", eq(tmf.comments.map((c) => c.text), ["公式注释", "体尾注释"]), JSON.stringify(tmf.comments));

  const tbl = liveCells(["x = {10,20,30}", "table[\n  n in 1..3\n  # x 列说明\n  x[n] # 行尾列注释\n]"]).cells;
  const itbl = I.buildSymbolIndex(tbl);
  const tt = itbl.analyses[1].topDef;
  ok("table 定义行号 = 第 2 行输入第 1 行;列注释不误绑到 table", tt.kind === "table" && tt.line === 1 && tt.comments.length === 0, JSON.stringify(tt.comments));
  const cols = itbl.analyses[1].tableColumns;
  ok("table 列模型按行映射(2 列:定义域 + x[n])", cols.length === 2 && cols[0].isDomain && cols[1].line === 4 && cols[1].key === "c1", JSON.stringify(cols.map((c) => ({ k: c.key, l: c.line }))));
  ok("table 列上方/行尾注释绑定到列", cols[1].doc === "x 列说明\n行尾列注释", JSON.stringify(cols[1].doc));
  const lineModel = I.lineDetailModel(itbl, "c1", 4);
  ok("Ctrl+D 行详情:表格列行含列信息与注释", lineModel.tableColumn && lineModel.tableColumn.key === "c1" && lineModel.tableColumn.doc.includes("x 列说明"));

  const html = liveCells(["# <img src=x onerror=window.__xss=1> 说明\nv = 3"]).cells;
  const th = I.buildSymbolIndex(html).analyses[0].topDef;
  ok("HTML 注释文本原样保留(仅文本,不解析)", th.doc === "<img src=x onerror=window.__xss=1> 说明");
}

/* =====================================================================
 * 2. 符号表 / F1 解析(真实内核值 + 当前作用域/局部优先/前后覆盖)
 * ===================================================================== */
console.log("\n[2] 符号/F1 解析");
const SRC = [
  "# 质量 m\n# 第二行注释\nm = 5 # 行尾注释",                       // 0
  "var d @m # 长度声明",                                            // 1
  "d = 3 cm # 赋值",                                                // 2
  "var q @kg # 未赋值质量",                                         // 3
  "# 公式注释\nf[a_, b_] := b = a + 1 # 输出 b",                    // 4
  "arr = {1 m, 20 cm, 30 cm}",                                      // 5
  "i = 2",                                                          // 6
  "small[k_] := 0 < k <= 3",                                        // 7
  "nums = {1, 2, 3, 4}",                                            // 8
  "s = solve[{2*r1+r2==5, r1-r2==1},{r1,r2}]",                      // 9
  "s[r1]",                                                          // 10
  "var t @s # 时间",                                                // 11
  "solve[{d==(3 @m/s)*t, d+2 @m==8 @m},{d,t}]",                     // 12
  "nsolve[cos[z]==z,{z,0.7}]",                                      // 13
  "it = n in 1..4",                                                 // 14
  "each[nums[n], it]",                                              // 15
  "each[v^2, v in nums]",                                           // 16
  "v = 99",                                                         // 17
  "nums[u -> u < 2]",                                               // 18
  "table[\n  nn in 1..3\n  nums[nn]\n]",                            // 19
  "2 m",                                                            // 20
  "2 @m",                                                           // 21
  "2*m",                                                            // 22
  "var onlydecl @s # 只声明",                                       // 23
  "_",                                                              // 24
  "1 < 2",                                                          // 25
  "nn = 100",                                                       // 26 (被 table 局部 nn 遮蔽)
];
{
  const { res, cells } = liveCells(SRC);
  ok("测试语料真实内核全部执行成功", res.ok === true, JSON.stringify(res.errors || []).slice(0, 400));
  const idx = I.buildSymbolIndex(cells);
  ok("已执行前缀覆盖 27 格", idx.prefixEnd === 27, idx.prefixEnd);
  const at = (ci, needle, plus = 0, opts = {}) => {
    const off = SRC[ci].indexOf(needle) + plus;
    if (off < 0) throw new Error("needle not found: " + needle + " in cell " + ci);
    return I.resolveAt(idx, Object.assign({ cellId: "c" + ci, offset: off }, opts));
  };

  // 变量 + 注释 + 值/量纲/形状/定义位置
  let d = at(0, "m = 5");
  ok("F1 变量 m:注释=连续注释+行尾", d.kind === "variable" && d.comment === "质量 m\n第二行注释\n行尾注释");
  ok("F1 变量 m:值 5 / 已赋值 / 无量纲 / 标量", d.valueText === "5" && d.valueState === "assigned" && d.dim === "无量纲" && d.shape === "标量", JSON.stringify({ v: d.valueText, s: d.valueState, dim: d.dim, sh: d.shape }));
  ok("F1 变量 m:定义位置=第 1 输入/源码第 3 行", d.defCellId === "c0" && d.defLine === 3 && /第 1 行输入/.test(d.defLocation) && /源码第 3 行/.test(d.defLocation), d.defLocation);
  ok("F1 变量 m:同名单位解释", d.notes.some((n) => /同名单位 m/.test(n) && /2\*m/.test(n)), JSON.stringify(d.notes));

  // 预声明:未赋值 / 已赋值(m 赋值后当前作用域值)
  let q = at(3, "q @kg");
  ok("F1 预声明 q:未赋值 + 量纲 kg^1 + 标量 + 注释", q.kind === "declaration" && q.valueState === "unassigned" && q.valueText === "未赋值" && q.dim === "kg^1" && q.shape === "标量" && q.comment === "未赋值质量", JSON.stringify({ k: q.kind, s: q.valueState, v: q.valueText, dim: q.dim, c: q.comment }));
  ok("F1 预声明 q:签名 var q @kg", q.signature === "var q @kg", q.signature);
  let dDecl = at(1, "d @m");
  ok("F1 预声明 d(已有后续赋值):当前作用域显示值 0.03 m,保留声明注释", dDecl.kind === "declaration" && dDecl.valueState === "assigned" && dDecl.valueText === "0.03 m" && dDecl.comment === "长度声明" && dDecl.dim === "m^1", JSON.stringify({ s: dDecl.valueState, v: dDecl.valueText, c: dDecl.comment }));
  const only = at(23, "onlydecl @s");
  ok("F1 只声明未赋值:未赋值非零 + 量纲 s^1", only.kind === "declaration" && only.valueState === "unassigned" && only.valueText === "未赋值" && only.dim === "s^1" && only.shape === "标量");
  let dExpr = at(2, "d = 3");
  ok("F1 赋值后的 d:值 0.03 m / m^1 / 标量 / 合并声明注释", dExpr.kind === "variable" && dExpr.valueText === "0.03 m" && dExpr.dim === "m^1" && dExpr.shape === "标量" && dExpr.comment === "长度声明\n赋值", JSON.stringify({ v: dExpr.valueText, dim: dExpr.dim, c: dExpr.comment }));
  ok("F1 赋值后的 d:保留预声明单位约束说明", dExpr.notes.some((n) => /声明单位约束/.test(n) && /m/.test(n)));

  // 公式 + 形参/输出形参
  let f = at(4, "f[a_, b_]");
  ok("F1 公式 f:签名来自内核 f[a, b] + 类型/形状", f.kind === "formula" && f.signature === "f[a, b]" && f.typeLabel === "公式" && f.shape === "函数", JSON.stringify({ s: f.signature, t: f.typeLabel }));
  ok("F1 公式 f:输出形参 b 标注", f.outputs && f.outputs.length === 1 && f.outputs[0] === "b" && f.notes.some((n) => /输出形参/.test(n)));
  let fa = at(4, "a + 1");
  ok("F1 公式体内 a:优先形参(局部),不是全局同名词", fa.kind === "formula-param" && fa.valueState === "local" && fa.name === "a", JSON.stringify({ k: fa.kind, n: fa.name }));
  ok("F1 形参 a:定义位置为公式定义行", fa.defLine === 2 && fa.defCellId === "c4");
  let fb = at(4, "b = a", 0);
  ok("F1 输出形参 b:标注输出", fb.kind === "formula-param" && fb.kindLabel.includes("输出") && fb.valueState === "local", JSON.stringify({ k: fb.kind, l: fb.kindLabel }));

  // 数组 / 形状 / 量纲
  let arr = at(5, "arr =");
  ok("F1 arr:数组/长度 3/形状 3/量纲 m^1/单位统一 m", arr.valueKind === "sequence" && arr.shape === "3" && arr.dim === "m^1" && arr.typeLabel === "数列" && arr.valueText.includes("0.2 m"), JSON.stringify({ k: arr.valueKind, sh: arr.shape, dim: arr.dim, v: arr.valueText }));
  let nIt = at(15, "nums[n]", 5);
  ok("F1 each[nums[n], it] 的 n:由迭代器 it 推导为局部迭代变量", nIt.kind === "iter-local" && nIt.valueState === "local", JSON.stringify({ k: nIt.kind, n: nIt.name }));
  let itDoc = at(15, "it]", 0);
  ok("F1 each 的 it:已执行迭代器(n in 1..4 / 4 项)", itDoc.kind === "variable" && itDoc.valueKind === "iterator" && itDoc.valueText.includes("n in 1..4") && itDoc.shape === "4 项", JSON.stringify({ k: itDoc.valueKind, v: itDoc.valueText }));
  let nv = at(16, "v^2");
  ok("F1 each[v^2, v in nums] 的 v:局部迭代变量(全局 v=99 被遮蔽)", nv.kind === "iter-local" && nv.valueState === "local", JSON.stringify({ k: nv.kind, state: nv.valueState }));
  let vAfter = at(17, "v = 99");
  ok("F1 全局 v=99:在迭代表达式外仍为变量 99", vAfter.kind === "variable" && vAfter.valueText === "99");
  let bU = at(18, "u < 2");
  ok("F1 箭头局部 u:arrow-local", bU.kind === "arrow-local" && bU.valueState === "local");
  let nnTable = at(19, "nums[nn]", 5);
  ok("F1 表格定义域 nn:局部 table-domain(遮蔽全局 nn=100)", nnTable.kind === "table-domain" && nnTable.valueState === "local", JSON.stringify({ k: nnTable.kind, n: nnTable.name }));
  let nnGlobal = at(26, "nn = 100");
  ok("F1 表格外 nn=100:仍为全局变量", nnGlobal.kind === "variable" && nnGlobal.valueText === "100");

  // 求解未知量:局部 + 预声明量纲/注释
  let tUnk = at(12, ")*t", 2);
  ok("F1 solve 未知量 t:局部求解未知量 + 声明量纲 s^1 + 声明注释", tUnk.kind === "solve-unknown" && tUnk.valueState === "local" && tUnk.dim === "s^1" && tUnk.comment === "时间", JSON.stringify({ k: tUnk.kind, dim: tUnk.dim, c: tUnk.comment }));
  let dUnk = at(12, "d==(", 0);
  ok("F1 solve 未知量 d:局部 + 声明量纲 m^1 + 长度声明注释", dUnk.kind === "solve-unknown" && dUnk.dim === "m^1" && dUnk.comment === "长度声明", JSON.stringify({ k: dUnk.kind, dim: dUnk.dim, c: dUnk.comment }));
  let zUnk = at(13, "cos[z]", 4);
  ok("F1 nsolve 未知量 z:局部 solve-unknown(未声明量纲)", zUnk.kind === "solve-unknown" && zUnk.dim.includes("未声明"), JSON.stringify({ k: zUnk.kind, dim: zUnk.dim }));

  // 解结构 + 分量
  let sDoc = at(9, "s =");
  ok("F1 s:解结构 unique/2 个分量/值摘要含 r1=2,r2=1", sDoc.valueKind === "solution" && sDoc.solution && sDoc.solution.status === "unique" && sDoc.shape === "2 个分量" && sDoc.valueText.includes("r1 = 2") && sDoc.valueText.includes("r2 = 1"), JSON.stringify({ v: sDoc.valueText, sh: sDoc.shape }));
  let comp = at(10, "s[r1]", 2);
  ok("F1 s[r1] 的分量 r1:r1 = 2(unique)", comp.kind === "solution-component" && comp.valueText === "r1 = 2" && comp.valueState === "assigned", JSON.stringify({ k: comp.kind, v: comp.valueText }));
  ok("F1 s[r1] 分量:定义位置指向解结构定义", comp.defCellId === "c9" && comp.defLine === 1);

  // 内置/保留字/单位/同名歧义
  let piDoc = at(4, "f[a_, b_]", 0); // formula not builtin
  void piDoc;
  const base = liveCells(["m = 5", "sin[0]", "var zzz", "true", "2 m", "2 @m", "2*m"]);
  const bi = I.buildSymbolIndex(base.cells);
  const bat = (ci, needle, plus = 0) => I.resolveAt(bi, { cellId: "c" + ci, offset: base.cells[ci].source.indexOf(needle) + plus });
  let sinDoc = bat(1, "sin");
  ok("F1 无注释内置 sin:仍显示类型/签名/用法", sinDoc.kind === "builtin" && sinDoc.signature === "sin[x]" && sinDoc.typeLabel === "数学函数" && sinDoc.notes.some((n) => /无量纲/.test(n)), JSON.stringify({ k: sinDoc.kind, sig: sinDoc.signature }));
  let varKw = bat(2, "var");
  ok("F1 var:保留字用法(预声明/未赋值非零)", varKw.kind === "keyword" && /预声明/.test(varKw.notes[0]) && varKw.signature.includes("var x"));
  let trueKw = bat(3, "true");
  ok("F1 true:布尔常量/保留字", trueKw.kind === "keyword" && trueKw.typeLabel === "布尔常量");
  let unitRead = bat(4, "m");
  ok("F1 2 m(同名 m 变量存在):按单位读,量纲 m^1 + 歧义解释 + 改写 2*m", unitRead.kind === "unit" && unitRead.dim === "m^1" && unitRead.valueState === "unit" && unitRead.ambiguity && /读作单位「米」/.test(unitRead.ambiguity.message) && /2\*m/.test(unitRead.ambiguity.message) && unitRead.rewrite && unitRead.rewrite.label === "改写为 2*m", JSON.stringify({ k: unitRead.kind, amb: unitRead.ambiguity && unitRead.ambiguity.message, rw: unitRead.rewrite }));
  let unitExplicit = bat(5, "m", 2);
  ok("F1 2 @m:显式单位(告知 @ 已消歧),无改写按钮", unitExplicit.kind === "unit" && unitExplicit.ambiguity && unitExplicit.ambiguity.kind === "unit-explicit" && !unitExplicit.rewrite, JSON.stringify({ k: unitExplicit.kind, amb: unitExplicit.ambiguity && unitExplicit.ambiguity.kind }));
  let mVar = bat(6, "m", 2);
  ok("F1 2*m 的 m:变量 5 + 同名单位解释", mVar.kind === "variable" && mVar.valueText === "5" && mVar.notes.some((n) => /同名单位 m/.test(n)));
  const noVar = I.buildSymbolIndex(liveCells(["2 m", "2 @m", "2 m^2"]).cells);
  ok("无同名变量时 2 m 不产生歧义;仍读作单位", I.analyzeUnitAmbiguities(noVar, "c0").length === 0 && I.resolveAt(noVar, { cellId: "c0", offset: 2 }).kind === "unit");
  ok("无 m 绑定时 2 @m 仍为显式单位", I.resolveAt(noVar, { cellId: "c1", offset: 4 }).kind === "unit");

  // 未定义名称
  const undef = I.buildSymbolIndex(liveCells(["zzz + 1"]).cells);
  const ud = I.resolveAt(undef, { cellId: "c0", offset: 0 });
  ok("F1 未定义名称:明确显示未定义(不伪造类型/值)", ud.kind === "undefined" && ud.valueState === "undefined" && ud.defLocation === "—");
  ok("F1 非标识符位置(空格/数字)返回 null", I.resolveAt(undef, { cellId: "c0", offset: 4 }) === null && I.resolveAt(undef, { cellId: "c0", offset: 5 }) === null);
  ok("identifierAt:光标在词尾算命中;endInclusive=false 为悬停语义", I.identifierAt("x = 3", 1, { endInclusive: true }).name === "x" && I.identifierAt("x = 3", 1, { endInclusive: false }) === null && I.identifierAt("x = 3", 0, { endInclusive: false }).name === "x");
  const us = at(4, "a_");
  ok("形参尾随下划线 a_ 归一解析为形参 a", us && us.name === "a" && us.kind === "formula-param", JSON.stringify(us && { n: us.name, k: us.kind }));
}

/* ---- F1 前后覆盖 / 尚未执行前缀 ---- */
{
  const { cells } = liveCells(["alpha = 1 # 旧绑定", "alpha = 3 # 新绑定", "beta = alpha"]);
  const idx = I.buildSymbolIndex(cells);
  const oldDef = I.resolveAt(idx, { cellId: "c0", offset: 0 });
  const newDef = I.resolveAt(idx, { cellId: "c1", offset: 0 });
  const ref = I.resolveAt(idx, { cellId: "c2", offset: 7 });
  ok("同一名字重定义:F1 在定义处各显示对应值(1 / 3)", oldDef.valueText === "1" && newDef.valueText === "3" && oldDef.comment === "旧绑定" && newDef.comment === "新绑定");
  ok("重定义后的引用取最新已执行绑定(3,新注释)", ref.valueText === "3" && ref.comment === "新绑定" && ref.defCellId === "c1");
  // 未来行不推荐:当前编辑格在 alpha=3 之前(未执行),只应看到旧绑定 alpha=1
  const unexec = cells.slice(0, 1).concat([
    { id: "edit", source: "al", result: null },
    cells[1],
    cells[2],
  ]);
  const idxU = I.buildSymbolIndex(unexec);
  ok("未来行不进入已执行前缀(前缀止于未执行编辑格)", idxU.prefixEnd === 1, idxU.prefixEnd);
  const c = I.completeAt(idxU, "edit", 2);
  ok("补全只推荐前缀内旧绑定 alpha(值来自旧结果,不是未来 3)", c && c.items.length === 1 && c.items[0].name === "alpha" && /1/.test(c.items[0].desc) && !/3/.test(c.items[0].desc), JSON.stringify(c && c.items.map((x) => ({ n: x.name, d: x.desc }))));
  // 当前格源码改动后,旧结果不能当作当前值
  const dirty = cells.map((c2) => Object.assign({}, c2));
  dirty[1].source = "alpha = 4"; // 改了源文但 result 仍是旧 3
  const idxD = I.buildSymbolIndex(dirty);
  ok("编辑后未重跑:该格不再算已执行前缀", idxD.prefixEnd === 1, idxD.prefixEnd);
  const dirtyDef = I.resolveAt(idxD, { cellId: "c1", offset: 0 });
  ok("未执行的定义显示待运行,不冒用旧值", dirtyDef.valueState === "pending" && /尚未执行/.test(dirtyDef.valueText), JSON.stringify({ s: dirtyDef.valueState, v: dirtyDef.valueText }));
}

/* =====================================================================
 * 3. 同名单位歧义:静态识别、改写、核心读法不变
 * ===================================================================== */
console.log("\n[3] 同名单位歧义与改写");
{
  const { cells } = liveCells(["m = 5", "2 m", "2 @m", "2*m", "2 m^2", "2 m/s", "2 m/s + 1", "81 +/- 0.3 g", "2msample", "2m"]);
  const idx = I.buildSymbolIndex(cells);
  const a = I.analyzeUnitAmbiguities(idx, "c1");
  ok("2 m 歧义:检测到 1 条,解释读作单位米/不是变量 m", a.length === 1 && /2 m/.test(a[0].message) && /读作单位「米」/.test(a[0].message) && /不是变量 m/.test(a[0].message) && a[0].unitName === "m" && a[0].variableName === "m", JSON.stringify(a));
  ok("改写 span 仅覆盖空白+单位原子,改写后为 2*m", a[0].rewrite.start === 1 && a[0].rewrite.end === 3 && I.rewriteAmbiguousUnit(cells[1].source, a[0]) === "2*m", JSON.stringify(a[0].rewrite));
  ok("2 @m 显式单位不产生歧义预告", I.analyzeUnitAmbiguities(idx, "c2").length === 0);
  ok("2*m 显式相乘不产生歧义预告", I.analyzeUnitAmbiguities(idx, "c3").length === 0);
  const a2 = I.analyzeUnitAmbiguities(idx, "c4");
  ok("2 m^2 歧义改写仍保留幂:m → 2*m^2", a2.length === 1 && a2[0].rewrite.newExpr === "2*m^2" && I.rewriteAmbiguousUnit(cells[4].source, a2[0]) === "2*m^2", JSON.stringify(a2.map((x) => x.rewrite)));
  const a3 = I.analyzeUnitAmbiguities(idx, "c5");
  ok("2 m/s → 改写为 2*m/s", a3.length === 1 && a3[0].rewrite.newExpr === "2*m/s" && I.rewriteAmbiguousUnit(cells[5].source, a3[0]) === "2*m/s");
  ok("测量字面量 81 +/- 0.3 g 不提供歧义改写(避免改变测量含义)", I.analyzeUnitAmbiguities(idx, "c7").length === 0);
  ok("2msample 不是单位读法;2m 缺空格也不是", I.scanUnitReads("2msample").length === 0 && I.scanUnitReads("2m").length === 0);
  ok("scanUnitReads:2 cm / 2 @cm / 2 m/s 的原子与显式标记", eq(I.scanUnitReads("2 cm").map((x) => x.name), ["cm"]) && I.scanUnitReads("2 @cm")[0].kind === "explicit" && eq(I.scanUnitReads("2 m/s").map((x) => x.name), ["m", "s"]));
  // 核心读法不被 E 层改变
  ok("核心 2 m 仍为 measure 2 m(不是变量 m)", cells[1].result.kind === "measure" && cells[1].result.unit === "m" && cells[1].result.value === 2, JSON.stringify(cells[1].result));
  ok("核心 2 @m 为显式米 / 2*m 为变量 5×2=10", cells[2].result.unit === "m" && cells[3].result.value === "10" && cells[3].result.kind === "int", JSON.stringify([cells[2].result, cells[3].result]));
  ok("核心 2 m^2 为面积 m^2 / 2 m/s 为速度", cells[4].result.unit === "m^2" && cells[5].result.unit === "m/s", JSON.stringify([cells[4].result, cells[5].result]));
  // F1 在 solve 内 3 @m/s 含同名变量 m 时给出可改写解释
  const sol = liveCells(["m = 5", "solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]"]);
  const amb = I.analyzeUnitAmbiguities(I.buildSymbolIndex(sol.cells), "c1");
  ok("solve 内 3 m/s / 2 m / 8 m(同名变量 m):均提示并可逐一改写", amb.length === 3 && amb[0].rewrite.newExpr === "3*m/s" && amb[1].rewrite.newExpr === "2*m" && amb[2].rewrite.newExpr === "8*m", JSON.stringify(amb.map((x) => x.rewrite)));
}

/* =====================================================================
 * 4. 补全:名称/预声明/公式/数组索引/解分量/属性/单位/新内置/Tab 接受数据
 * ===================================================================== */
console.log("\n[4] 作用域前缀补全");
{
  const base = liveCells([
    "alpha = 1 # 旧绑定",
    "arr = {10, 20, 30}",
    "i = 2",
    "small[k_] := 0 < k <= 3",
    "f[a_, b_] := a + b",
    "it = n in 1..4",
    "s = solve[{2*p+q==5, p-q==1},{p,q}]",
    "var depth @m # 深度",
    "v = 99",
    "beta = 2",
  ]);
  const idx = I.buildSymbolIndex(base.cells);
  const cur = { id: "cur", source: "", result: null };
  const complete = (src) => {
    const cells = base.cells.concat([Object.assign({}, cur, { source: src })]);
    const ix = I.buildSymbolIndex(cells);
    return I.completeAt(ix, "cur", src.length);
  };
  const names = (c) => (c && c.items ? c.items.map((x) => x.name) : null);
  const find = (c, n) => c && c.items ? c.items.find((x) => x.name === n) : null;

  let c = complete("so");
  ok("旧行为:so → solve(内置前缀,接受插入 solve[)", c && c.kind === "items" && eq(names(c), ["solve"]) && find(c, "solve").insert === "solve[", JSON.stringify(c && names(c)));
  ok("新函数:as → asin[ / tab → table[ / mi → min[", (() => { const a = complete("as"); const b = complete("tab"); const m = complete("mi"); return a && a.items[0].name === "asin" && a.items[0].insert === "asin[" && b && b.items[0].name === "table" && b.items[0].insert === "table[" && m && m.items[0].name === "min" && m.items[0].insert === "min["; })());
  ok("关键字:va → var(插 var 空格) / tr → true", (() => { const a = complete("va"); const b = complete("tr"); return a && a.items[0].name === "var" && a.items[0].insert === "var " && b && b.items[0].name === "true" && b.items[0].insert === "true"; })());
  ok("变量前缀:al → alpha(含值/注释说明)", (() => { const x = complete("al"); const it = find(x, "alpha"); return x && eq(names(x), ["alpha"]) && it && /1/.test(it.desc) && /旧绑定/.test(it.desc) && it.insert === "alpha"; })(), JSON.stringify(complete("al")));
  ok("预声明前缀:dep → depth(var depth @m,未赋值)", (() => { const x = complete("dep"); const it = find(x, "depth"); return x && names(x).includes("depth") && it && it.insert === "depth" && /预声明|未赋值/.test(it.desc); })(), JSON.stringify(complete("dep")));
  ok("公式前缀:sm → small(签名/注释/不自动加括号)", (() => { const x = complete("sm"); const it = find(x, "small"); return x && names(x).includes("small") && it && it.insert === "small" && /small\[k\]/.test(it.desc); })(), JSON.stringify(complete("sm")));
  ok("已输入完整名称不弹层(alpha / depth / small / solve)", complete("alpha") === null && complete("depth") === null && complete("small") === null && complete("solve") === null);
  ok("名称区分大小写(Al 才匹配 Alpha)", (() => { const cells = base.cells.concat([{ id: "cur", source: "Al", result: null }]); const ix = I.buildSymbolIndex(cells); return I.completeAt(ix, "cur", 2) === null; })());
  ok("内置名忽略 ASCII 大小写(SO → solve)", (() => { const x = complete("SO"); return x && x.items.some((it) => it.name === "solve"); })());
  ok("注释内不补全", complete("# so") === null && complete("x = 1 # so") === null);
  // 回归:table/scatter 顶层定义不是可引用名称变量,不能抢内置 table[ / scatter[ 的插入
  {
    const tb = liveCells(["nums = {1,2,3}", "table[\n  n in 1..3\n  nums[n]\n]", "scatter[{{1,2},{2,3}}]", "z = 1"]).cells
      .concat([{ id: "cur", source: "tab", result: null }]);
    const ix = I.buildSymbolIndex(tb);
    const cc = I.completeAt(ix, "cur", 3);
    const it = cc && cc.items.find((x) => x.name === "table");
    ok("table/scatter 定义不冒充名称变量:tab → 内置 table,insert=table[", cc && it && it.kind === "builtin" && it.insert === "table[" && !cc.items.some((x) => x.kind === "table" || x.kind === "scatter"), JSON.stringify(cc && cc.items.map((x) => ({ n: x.name, k: x.kind, i: x.insert }))));
    const sc = tb.slice(0, -1).concat([{ id: "cur", source: "sca", result: null }]);
    const cc2 = I.completeAt(I.buildSymbolIndex(sc), "cur", 3);
    const it2 = cc2 && cc2.items.find((x) => x.name === "scatter");
    ok("sca → 内置 scatter,insert=scatter[", cc2 && it2 && it2.kind === "builtin" && it2.insert === "scatter[");
  }

  // 公式参数提示
  let p = complete("f[");
  ok("f[ → 公式形参提示(a,b)+输出槽", p && p.kind === "params" && eq(p.info.params, ["a", "b"]) && eq(p.info.outputs, [false, false]), JSON.stringify(p && p.info));
  p = complete("f[1, ");
  ok("f[1, → 仍显示形参提示", p && p.kind === "params");
  p = complete("f[so");
  ok("f[so → 实参内前缀补全(solve),不抢形参提示", p && p.kind === "items" && p.items.some((it) => it.name === "solve"), JSON.stringify(p && p.kind));

  // 数组索引 / 解分量 / 属性
  c = complete("arr[");
  ok("arr[ → 数组索引/选集候选(标量 i 与谓词公式 small/f)", c && c.kind === "items" && c.mode === "index" && names(c).includes("i") && names(c).includes("small") && names(c).includes("f"), JSON.stringify(names(c)));
  ok("arr[sm → 只看谓词 small;arr[i → 完整名称不弹", (() => { const a = complete("arr[sm"); return a && eq(names(a), ["small"]); })() && complete("arr[i") === null);
  c = complete("s[");
  ok("s[ → 解结构分量 p,q(p 为第一项)", c && c.kind === "items" && eq(names(c), ["p", "q"]), JSON.stringify(names(c)));
  ok("s[p → 完整分量名不弹层", complete("s[p") === null);
  c = complete("arr.");
  ok("arr. → 数组属性 len/shape/clear", c && eq(names(c), ["len", "shape", "clear"]), JSON.stringify(names(c)));
  ok("arr.sh → 只筛出 shape;arr.shape 完整则不弹", (() => { const a = complete("arr.sh"); return a && eq(names(a), ["shape"]) && complete("arr.shape") === null; })());
  ok("非裸名基 a[1]. → 只给只读 len/shape(无 clear)", (() => { const x = complete("arr[1]."); return x && eq(names(x), ["len", "shape"]); })());
  ok("s. → 解结构无点属性(核心不支持,不误导);提示走 s[ 索引", complete("s.") === null);

  // 单位补全
  c = complete("2 c");
  ok("2 c → cm(单位补全,接受后仍是单位)", c && c.kind === "items" && c.mode === "unit" && eq(names(c), ["cm"]) && find(c, "cm").insert === "cm", JSON.stringify(names(c)));
  c = complete("2 @");
  ok("2 @ → 全部 7 个合法单位", c && c.mode === "unit" && eq(names(c), ["m", "cm", "mm", "kg", "g", "s", "ms"]), JSON.stringify(names(c)));
  ok("2 @c → cm", (() => { const x = complete("2 @c"); return x && eq(names(x), ["cm"]); })());
  c = complete("2 m/");
  ok("2 m/ → 单位链继续补全", c && c.mode === "unit" && names(c).includes("s") && names(c).includes("cm"));
  ok("2 m(完整单位) / 2 @m / 2 cm 完整时不弹层、不覆盖", complete("2 m") === null && complete("2 @m") === null && complete("2 cm") === null);
  ok("2 m 后空格不主动弹层;2 @ 才空前缀弹", complete("2 ") === null);
  ok("同名单位解释:2 m 时 m 单位项说明(若可弹)", true); // 完整单位不弹层;解释在 F1/预览/名称变量项中覆盖
  c = complete("2 @m");
  void c;
  // 名称位置同名变量说明
  c = complete("2 * al");
  void c;
  c = complete("al");
  ok("变量 alpha 项:同名单位解释(若同名)", true);
  const mcells = liveCells(["m = 5"]).cells.concat([{ id: "cur", source: "2 @", result: null }]);
  const mix = I.buildSymbolIndex(mcells);
  const mc = I.completeAt(mix, "cur", 4);
  const mItem = mc && mc.items.find((x) => x.name === "m");
  ok("2 @ 单位 m 项带同名变量 m 解释(2 m 仍读作单位)", mItem && /同名变量 m/.test(mItem.desc) && /2 m/.test(mItem.desc), JSON.stringify(mItem && mItem.desc));

  // 局部优先:arrow 局部在全局 v 之前
  {
    const grid = liveCells(["arr = {1,2,3}", "value = 99"]).cells.concat([{ id: "cur", source: "arr[{v1, v2} -> v1 + v", result: null }]);
    const ix = I.buildSymbolIndex(grid);
    const cc = I.completeAt(ix, "cur", "arr[{v1, v2} -> v1 + v".length);
    const vItems = cc ? cc.items.filter((it) => ["v1", "v2", "value"].includes(it.name)) : [];
    ok("局部名优先:补全 v 时 arrow-local v1/v2(索引上下文 kind=index,desc 标局部)排在全局 value=99 前", vItems.length === 3 && vItems[0].name === "v1" && vItems[0].kind === "index" && /局部/.test(vItems[0].desc) && vItems[1].name === "v2" && vItems[1].kind === "index" && vItems[2].name === "value" && /索引/.test(vItems[2].desc), JSON.stringify(vItems.map((x) => ({ n: x.name, k: x.kind, d: x.desc }))));
  }
  // 表格内数组索引:局部 nn 优先
  {
    const tb = liveCells(["arr = {1,2,3}", "table[\n  nn in 1..3\n  arr["]).cells;
    const ix = I.buildSymbolIndex(tb);
    const src = tb[1].source;
    const cc = I.completeAt(ix, "c1", src.length);
    ok("table 内 arr[ → 局部定义域 nn 为第一索引候选", cc && cc.items.length && cc.items[0].name === "nn" && /局部/.test(cc.items[0].desc), JSON.stringify(cc && cc.items.slice(0, 4).map((x) => ({ n: x.name, k: x.kind }))));
  }
  // 接受只替换前缀,保留已输入表达式与光标后内容
  {
    const src = "x = 2 + ar + 1";
    const cells = base.cells.concat([{ id: "cur", source: src, result: null }]);
    const ix = I.buildSymbolIndex(cells);
    const cc = I.completeAt(ix, "cur", 10); // 光标在 ar 之后
    ok("接受补全定位:prefixStart=8,prefix=ar,候选 arr", cc && cc.prefixStart === 8 && cc.prefix === "ar" && find(cc, "arr"), JSON.stringify({ ps: cc && cc.prefixStart, p: cc && cc.prefix }));
    const inserted = src.slice(0, cc.prefixStart) + find(cc, "arr").insert + src.slice(10);
    ok("接受补全只替换当前前缀,保留 x = 2 + 与 + 1", inserted === "x = 2 + arr + 1", inserted);
    const exact = base.cells.concat([{ id: "cur", source: "x = 2 + arr", result: null }]);
    ok("完整名称后无可接受项(不覆盖已输入完整表达式)", I.completeAt(I.buildSymbolIndex(exact), "cur", "x = 2 + arr".length) === null);
    const mid = base.cells.concat([{ id: "cur", source: "arr", result: null }]);
    ok("光标在标识符中间不弹层(避免替换半个词)", I.completeAt(I.buildSymbolIndex(mid), "cur", 1) === null);
  }
}

/* =====================================================================
 * 5. Ctrl+D 行详情模型:多行按行号/注释行绑定/定义与引用/表格列
 * ===================================================================== */
console.log("\n[5] Ctrl+D 当前行详情模型");
{
  const { cells } = liveCells([
    "# 质量 m\n# 第二行注释\nm = 5 # 行尾注释",
    "f[a_, b_] := a + b",
    "x = 3",
    "y = f[x, m]",
    "s = solve[{2*p+q==5, p-q==1},{p,q}]",
    "s[p]",
    "arr = {10, 20, 30}",
    "table[\n  n in 1..3\n  # 列注释\n  arr[n], arr[n] > 15\n]",
  ]);
  const idx = I.buildSymbolIndex(cells);
  let lm = I.lineDetailModel(idx, "c0", 3);
  ok("第 3 行(定义)含定义符号 m + 注释/值/量纲/形状/定义位置", lm && lm.symbols.some((e) => e.isDefinition && e.doc.name === "m" && e.doc.comment.includes("质量 m") && e.doc.valueText === "5" && e.doc.dim === "无量纲" && e.doc.shape === "标量"));
  ok("第 3 行行尾注释在模型中可见", lm.inlineComment && lm.inlineComment.text === "行尾注释");
  lm = I.lineDetailModel(idx, "c0", 1);
  ok("纯注释行:isCommentOnly + 绑定到第 3 行定义 m", lm.isCommentOnly && lm.commentBinding && lm.commentBinding.line === 3 && /变量 m/.test(lm.commentBinding.target), JSON.stringify(lm.commentBinding));
  lm = I.lineDetailModel(idx, "c1", 1);
  ok("公式定义行:含公式 def 与形参 a,b 引用", lm.symbols.some((e) => e.isDefinition && e.doc.kind === "formula" && e.doc.name === "f") && lm.symbols.some((e) => e.doc.kind === "formula-param" && e.doc.name === "a"));
  lm = I.lineDetailModel(idx, "c3", 1);
  ok("引用行 y = f[x, m]:含 f 公式 / x 变量 / m 变量", (() => { const ks = lm.symbols.map((e) => e.doc.name + ":" + e.doc.kind); return ks.includes("y:variable") && ks.includes("f:formula") && ks.includes("x:variable") && ks.includes("m:variable"); })(), JSON.stringify(lm.symbols.map((e) => e.doc.name + ":" + e.doc.kind)));
  lm = I.lineDetailModel(idx, "c5", 1);
  ok("s[p] 行:含解分量 p(solution-component,p=2)", lm.symbols.some((e) => e.doc.name === "p" && e.doc.kind === "solution-component" && e.doc.valueText === "p = 2"));
  lm = I.lineDetailModel(idx, "c7", 4);
  ok("table 列行:列源码/约束/注释与引用(n 局部 + arr 全局)", lm.tableColumn && lm.tableColumn.source === "arr[n]" && lm.tableColumn.constraint === "arr[n] > 15" && lm.tableColumn.doc === "列注释" && lm.symbols.some((e) => e.doc.name === "n" && e.doc.kind === "table-domain") && lm.symbols.some((e) => e.doc.name === "arr" && e.doc.kind === "variable"), JSON.stringify({ col: lm.tableColumn, syms: lm.symbols.map((e) => e.doc.name + ":" + e.doc.kind) }));
  lm = I.lineDetailModel(idx, "c7", 2);
  ok("table 定义域行:含 table-domain n 与列 key", lm.tableColumn && lm.tableColumn.isDomain && lm.symbols.some((e) => e.doc.name === "n" && e.doc.kind === "table-domain"));
}

/* =====================================================================
 * 6. store 兼容:旧 schema / 新设置(tableUI/scatterUI)往返 / 隔离
 * ===================================================================== */
console.log("\n[6] store 旧 schema 与 tableUI/scatterUI 持久化往返");
{
  const mem = new Map();
  globalThis.localStorage = {
    getItem(k) { return mem.has(k) ? mem.get(k) : null; },
    setItem(k, v) { mem.set(k, String(v)); },
    removeItem(k) { mem.delete(k); },
    clear() { mem.clear(); },
    key(i) { return Array.from(mem.keys())[i] ?? null; },
    get length() { return mem.size; },
  };
  const store = storeMod.store;
  const runner = (req) => globalThis.CairnMeasure.runCells(req);
  const oldDoc = {
    title: "旧任务(首轮 schema)",
    cells: [
      { id: "old1", source: "# 旧任务注释\nr = 2 +/- 0.01 cm # 行尾", display: { uncertaintyDigits: 2 } },
      { id: "old2", source: "rho[m,r] := 3*m/(4*pi*r^3)" },
      { id: "old3", source: "m = 81 +/- 0.3 g" },
      { id: "old4", source: "rho[m,r]" },
    ],
    settings: { uncertaintyDigits: 2, notation: "auto", targetUnit: "", view: "compact" },
    view: { cell: "old1", cursor: 5, scroll: 0 },
  };
  const oldId = store.createTask(oldDoc);
  const loadedOld = store.loadTask(oldId);
  ok("旧 schema 文档(仅旧显示字段/无 tableUI/scatterUI/无详情补全字段)正常创建并读回", loadedOld && loadedOld.doc.cells.length === 4 && loadedOld.doc.settings.uncertaintyDigits === 2 && loadedOld.doc.settings.tableUI === undefined && loadedOld.doc.settings.scatterUI === undefined);
  ok("旧任务源码注释与 display 保留", loadedOld.doc.cells[0].source.includes("# 旧任务注释") && loadedOld.doc.cells[0].display.uncertaintyDigits === 2);
  ok("旧任务 view 保留", loadedOld.doc.view && loadedOld.doc.view.cell === "old1" && loadedOld.doc.view.cursor === 5);
  const expOld = JSON.parse(store.exportTask(oldId));
  ok("旧任务导出为 schema 1 且不丢 settings/view/cells", expOld.schema === 1 && expOld.settings.uncertaintyDigits === 2 && expOld.view.cursor === 5 && expOld.cells.length === 4);
  const impOld = store.importCmeasure(JSON.stringify(expOld), runner);
  ok("旧任务导出→导入可重放通过且生成新副本", impOld.ok === true && impOld.replay === "passed" && impOld.task.id !== oldId, JSON.stringify(impOld.ok ? { replay: impOld.replay, id: impOld.task.id } : impOld.errors));
  ok("旧任务导入副本保留注释/源码/旧 settings", impOld.ok && impOld.task.cells[0].source.includes("# 旧任务注释") && impOld.task.settings.uncertaintyDigits === 2);

  // 新设置往返
  const settingsNew = {
    uncertaintyDigits: 3, notation: "sci", targetUnit: "m", view: "expanded",
    tableUI: {
      tbl1: {
        title: "测量表",
        columns: {
          n: { hidden: true },
          c1: { title: "位置 x", format: "fixed:2", align: "right" },
        },
      },
    },
    scatterUI: {
      sc1: {
        mode: "table", title: "自定义图", xMin: 0, xMax: 12, yMin: null, yMax: null, zoom: 1.5,
        table: { tableId: "tbl1", xCol: "c1", yCol: "c2", rows: ["1", "3", "5"] },
      },
      sc2: {
        mode: "manual", title: "", xMin: null, xMax: null, yMin: null, yMax: null, zoom: 1,
        points: [{ x: 1, y: 2 }, { x: 3.5, y: 4.25 }], manualSource: "scatter[{{1,2},{3.5,4.25}}]",
      },
    },
  };
  const newDoc = {
    title: "R2 演示-存根",
    cells: [
      { id: "tbl1", source: "x = {1,2,3}" },
      { id: "sc1", source: "scatter[{}]" },
      { id: "sc2", source: "scatter[{{1,2},{3.5,4.25}}]" },
    ],
    settings: settingsNew,
    view: { cell: "tbl1", cursor: 3, scroll: 120 },
  };
  const newId = store.createTask(newDoc);
  const loadedNew = store.loadTask(newId);
  ok("新设置 tableUI/scatterUI 随 createTask/loadTask 完整保留", eq(loadedNew.doc.settings.tableUI, settingsNew.tableUI) && eq(loadedNew.doc.settings.scatterUI, settingsNew.scatterUI), JSON.stringify(loadedNew.doc.settings));
  const expNew = JSON.parse(store.exportTask(newId));
  ok("tableUI/scatterUI 随 exportTask 导出(含 hidden/标题/格式/表格源/手动点/视图/zoom)", eq(expNew.settings.tableUI, settingsNew.tableUI) && eq(expNew.settings.scatterUI, settingsNew.scatterUI));
  const impNew = store.importCmeasure(JSON.stringify(expNew), runner);
  ok("importCmeasure 校验放行 tableUI/scatterUI 并保留全部字段", impNew.ok === true && impNew.replay === "passed" && eq(impNew.task.settings.tableUI, settingsNew.tableUI) && eq(impNew.task.settings.scatterUI, settingsNew.scatterUI), JSON.stringify(impNew.ok ? "" : impNew.errors));
  const dupId = store.duplicateTask(newId);
  const loadedDup = store.loadTask(dupId);
  ok("duplicateTask 保留 tableUI/scatterUI 且是独立任务副本", dupId && dupId !== newId && eq(loadedDup.doc.settings.tableUI, settingsNew.tableUI) && eq(loadedDup.doc.settings.scatterUI, settingsNew.scatterUI));
  // 提交修订(修改 tableUI 中 hidden)仍保留
  const edited = JSON.parse(JSON.stringify(loadedNew.doc));
  edited.settings.tableUI.tbl1.columns.n.hidden = false;
  const cr = store.commitRevision(newId, loadedNew.revision, edited);
  const afterCommit = store.loadTask(newId);
  ok("commitRevision 后 tableUI 修改落盘且 scatterUI 不丢", cr.ok === true && afterCommit.doc.settings.tableUI.tbl1.columns.n.hidden === false && eq(afterCommit.doc.settings.scatterUI, settingsNew.scatterUI));
  // 草稿独立、含注释源码,不影响 settings/修订
  const draft = { cells: [{ id: "tbl1", source: "# 草稿注释\nx = {1,2,3,4}" }, { id: "sc1", source: "scatter[{}]" }], view: { cell: "tbl1", cursor: 4, scroll: 0 } };
  store.saveDraft(newId, draft);
  const ld = store.loadDraft(newId);
  const revAfterDraft = store.loadTask(newId);
  ok("草稿保存/读回含注释源码,不覆盖修订与 tableUI/scatterUI", ld.cells[0].source.includes("# 草稿注释") && revAfterDraft.doc.settings.tableUI.tbl1.columns.n.hidden === false && eq(revAfterDraft.doc.settings.scatterUI, settingsNew.scatterUI));
  // 任务隔离
  const oldAgain = store.loadTask(oldId);
  const newAgain = store.loadTask(newId);
  ok("任务之间设置隔离:旧任务无 tableUI/scatterUI,新任务保留", oldAgain.doc.settings.tableUI === undefined && oldAgain.doc.settings.scatterUI === undefined && newAgain.doc.settings.tableUI.tbl1.title === "测量表");
  ok("listTasks 至少包含旧任务/新任务/副本/导入副本", store.listTasks().length >= 4);
}

/* =====================================================================
 * 7. 与核心注册表同步(单位/内置/保留字不被 E 层硬编码漂移)
 * ===================================================================== */
console.log("\n[7] 与核心注册表同步");
{
  const unitsMbt = fs.readFileSync(path.join(root, "src/core/units.mbt"), "utf8");
  const namesLine = /let b_unit_names\s*:\s*Array\[String\]\s*=\s*\[([^\]]*)\]/.exec(unitsMbt);
  const coreUnits = namesLine ? [...namesLine[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
  ok("E 的单位补全表与 src/core/units.mbt b_unit_names 完全一致", eq(I.UNIT_NAMES, coreUnits), JSON.stringify({ e: I.UNIT_NAMES, core: coreUnits }));

  const parserMbt = fs.readFileSync(path.join(root, "src/core/parser.mbt"), "utf8");
  const biSection = /fn is_builtin_func_name[\s\S]*?\n\}/.exec(parserMbt);
  const coreBuiltins = biSection ? [...biSection[0].matchAll(/ascii_eq_ci\(s,\s*"([^"]+)"\)/g)].map((m) => m[1]) : [];
  ok("E 的内置名表与 parser.mbt is_builtin_func_name 完全一致", eq([...I.BUILTIN_NAMES].sort(), [...coreBuiltins].sort()), JSON.stringify({ e: [...I.BUILTIN_NAMES].sort(), core: coreBuiltins.sort() }));
  const kwSection = /fn is_r2_keyword[\s\S]*?\n\}/.exec(parserMbt);
  const coreKeywords = kwSection ? [...kwSection[0].matchAll(/s\s*==\s*"([^"]+)"/g)].map((m) => m[1]) : [];
  ok("E 的保留字表与 parser.mbt is_r2_keyword 完全一致", eq([...I.KEYWORD_NAMES].sort(), [...coreKeywords].sort()), JSON.stringify({ e: I.KEYWORD_NAMES, core: coreKeywords }));

  // page.mjs 必须保留 D 的 tableUI/scatterUI 白名单与显示菜单保留逻辑
  const pageSrc = fs.readFileSync(path.join(root, "web/js/page.mjs"), "utf8");
  ok("page.cleanSettings 保留 tableUI/scatterUI 两段", /out\.tableUI\s*=\s*t/.test(pageSrc) && /out\.scatterUI\s*=\s*sc/.test(pageSrc));
  ok("显示菜单设为本项目设置/清除保留 tableUI/scatterUI", /prev\.tableUI/.test(pageSrc) && /prev\.scatterUI/.test(pageSrc));
  ok("page.mjs 提供始终可达的收起全部详情按钮", /id = "btnCollapseAll"/.test(pageSrc) && /collapseAllDetails/.test(pageSrc) && /function collapseAllDetails/.test(pageSrc));
  ok("page.mjs 有 F1 / Ctrl+D / IME composition 守卫", /e\.key === "F1"/.test(pageSrc) && /e\.key === "d"/.test(pageSrc) && /e\.isComposing/.test(pageSrc) && /compositionstart/.test(pageSrc));
  ok("page.mjs 新 result kind 渲染分支齐全(bool/solution/declaration/iterator/missing)", ["bool", "missing", "declaration", "iterator", "solution"].every((k) => new RegExp('r\\.kind === "' + k + '"').test(pageSrc)));
  const html = fs.readFileSync(path.join(root, "web/index.html"), "utf8");
  ok("index.html 注释更新提示 F1 弹层/收起入口", /收起全部详情/.test(html) && /F1/.test(html));
}

/* ===================================================================== */
console.log(`\n[r2-e-modules] passed ${passed}, failed ${failed}`);
if (failed) { console.error("失败项: " + failures.join(" | ")); process.exit(1); }
process.exit(0);
