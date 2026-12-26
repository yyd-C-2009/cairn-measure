// R2.1 前端图形/曲线纯模块单元测试(Node ESM,无浏览器,无 DOM):
//   web/js/r2-scatter.mjs (normalizeScatterUI / computeScatterModel)
//   web/js/r2-figure.mjs  (buildFigureExportModel)
// 运行:node tests/acceptance/r2.1-figure-modules.mjs
// 覆盖:UI 规范化(layers/layerOverrides/legend/scatterColor/scatterMarker)、plot 模型、
// scatter+curves 混合、覆盖(hidden/removed/rename/color/style)、暂停 UI 图层、
// 自动范围(内核 auto_* vs 旧算法/域/可见曲线)、参数域、图例/警告、figure export model、
// 旧模型回归、非法数据防御。
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const scatterMod = await import("file://" + path.join(root, "web", "js", "r2-scatter.mjs").replace(/\\/g, "/"));
const figureMod = await import("file://" + path.join(root, "web", "js", "r2-figure.mjs").replace(/\\/g, "/"));

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed += 1; console.log("  PASS " + name); }
  else { failed += 1; console.error("  FAIL " + name + (detail === undefined ? "" : " — " + detail)); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const deep = (v) => JSON.parse(JSON.stringify(v));

/* ========================= fixtures(与内核 ChartData/CurveData camelCase JSON 同形) ========================= */

const intV = (s) => ({ kind: "int", value: String(s) });
const measV = (v, u, unit) => ({ kind: "measure", value: v, uncertainty: u === undefined ? 0 : u, unit: unit || "" });
const okCell = (value) => ({ state: "valid", value });

function makeCurve(over = {}) {
  return Object.assign({
    id: "c4:curve:0", name: "t^2", expr: "t^2", color: "#1f6feb", style: "solid", hidden: false,
    state: "ok", reason: "", param: "t", domainLo: 0, domainHi: 4, domainUnit: "s", unit: "m",
    segments: [{ points: [{ x: 0, y: 0 }, { x: 2, y: 4 }, { x: 4, y: 16 }] }],
    sampleCount: 3, breaks: [], legend: "t^2",
  }, over);
}
function makeCurveB(over = {}) {
  return makeCurve(Object.assign({
    id: "c4:curve:1", name: "1.01*t^2", expr: "1.01*t^2", color: "#d97706", legend: "1.01*t^2",
    segments: [{ points: [{ x: 0, y: 0 }, { x: 2, y: 4.04 }, { x: 4, y: 16.16 }] }],
    sampleCount: 3,
  }, over));
}

/** 混合图:formula 散点 + plot/curve 采样曲线(chartKind "curve")。 */
function makeMixed(over = {}) {
  return Object.assign({
    kind: "scatter", mode: "formula", title: "", xLabel: "t", yLabel: "y", xUnit: "s", yUnit: "m",
    xExpr: "t", yExpr: "y[t+1]", selection: "t in 0..4", source: "t in 0..4",
    skippedCount: 0, skippedReason: "", skipped: [],
    points: [
      { key: "0", x: measV(0, 0, "s"), y: measV(0, 0, "m"), source: "0" },
      { key: "2", x: measV(2, 0, "s"), y: measV(3.9, 0, "m"), source: "2" },
      { key: "4", x: measV(4, 0, "s"), y: measV(16.2, 0, "m"), source: "4" },
    ],
    chartKind: "curve", xParam: "t", domainLo: 0, domainHi: 4, domainUnit: "s", domainText: "t in 0..4 s",
    canCurve: true, curveReason: "", curves: [makeCurve(), makeCurveB()],
    autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null,
    sampledWindowLo: null, sampledWindowHi: null,
  }, over);
}

/** plot[...]:无散点、无公式字段;auto_* 由内核给出。 */
function makePlot(over = {}) {
  return Object.assign({
    kind: "scatter", mode: "plot", title: "", xLabel: "", yLabel: "", xUnit: "", yUnit: "",
    xExpr: "", yExpr: "", selection: "", source: "plot[{sin[t], cos[t]}, t in {0, 0.3, 1.4, 3.14}]",
    skippedCount: 0, skippedReason: "", skipped: [], points: [],
    chartKind: "plot", xParam: "t", domainLo: 0, domainHi: 3.14, domainUnit: "", domainText: "t in 0..3.14",
    canCurve: true, curveReason: "",
    curves: [
      makeCurve({
        id: "c5:plot:0", name: "sin[t]", expr: "sin[t]", legend: "sin[t]", color: "#1f6feb", domainLo: 0, domainHi: 3.14, domainUnit: "",
        segments: [{ points: [{ x: 0, y: 0 }, { x: 1.4, y: 0.985 }, { x: 3.14, y: 0 }] }], sampleCount: 3,
      }),
      makeCurve({
        id: "c5:plot:1", name: "cos[t]", expr: "cos[t]", legend: "cos[t]", color: "#d97706", domainLo: 0, domainHi: 3.14, domainUnit: "",
        segments: [{ points: [{ x: 0, y: 1 }, { x: 1.4, y: 0.17 }, { x: 3.14, y: -1 }] }], sampleCount: 3,
      }),
    ],
    autoXMin: 0, autoXMax: 3.14, autoYMin: -1, autoYMax: 1,
    sampledWindowLo: null, sampledWindowHi: null,
  }, over);
}

/** 旧 R2 公式散点 JSON(无任何 R2.1 字段)。 */
function makeOldFormula(over = {}) {
  return Object.assign({
    kind: "scatter", mode: "formula", title: "", xLabel: "t", yLabel: "y", xUnit: "m", yUnit: "m",
    xExpr: "t", yExpr: "y", selection: "t in 0..2", source: "t in 0..2",
    skippedCount: 0, skippedReason: "", skipped: [],
    points: [
      { key: "1", x: measV(1, 0, "m"), y: measV(2, 0, "m"), source: "1" },
      { key: "2", x: measV(2, 0, "m"), y: measV(4, 0, "m"), source: "2" },
    ],
  }, over);
}

/** 简洁表格(两列 x/y + 定义域列)。 */
const tableData = {
  kind: "table", domain: "n", rowKeys: ["1", "2", "3"], title: "", source: "",
  columns: [
    { key: "n", name: "n", source: "n", constraint: "", unit: "", hidden: false, title: "", format: "auto", align: "right", cells: [okCell(intV(1)), okCell(intV(2)), okCell(intV(3))] },
    { key: "c1", name: "x[n]", source: "x[n]", constraint: "", unit: "m", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(measV(1, 0, "m")), okCell(measV(2, 0, "m")), okCell(measV(3, 0, "m"))] },
    { key: "c2", name: "y[n]", source: "y[n]", constraint: "", unit: "m", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(measV(2, 0, "m")), okCell(measV(4, 0, "m")), okCell(measV(6, 0, "m"))] },
  ],
};

function allFinite(v, seen) {
  if (typeof v === "number") return isFinite(v);
  if (!v || typeof v !== "object") return true;
  const s = seen || new Set();
  if (s.has(v)) return true;
  s.add(v);
  if (Array.isArray(v)) return v.every((x) => allFinite(x, s));
  return Object.keys(v).every((k) => allFinite(v[k], s));
}

/* ========================= [1] normalizeScatterUI / Settings ========================= */

console.log("\n[1] normalizeScatterUI: layers / layerOverrides / legend / scatterColor / scatterMarker");

{
  const legacyKeys = ["mode", "title", "xMin", "xMax", "yMin", "yMax", "zoom", "points", "manualSource", "table"];
  // 旧测试(r2-d-modules)断言旧形状的键集合;新字段只在输入出现时追加 → 旧形状保持原键。
  ok("旧形状 normalizeScatterUI 键集合不变(旧 r2-d 断言兼容)",
    eq(Object.keys(scatterMod.normalizeScatterUI({ mode: "manual", bogus: 1 })), legacyKeys),
    JSON.stringify(Object.keys(scatterMod.normalizeScatterUI({ mode: "manual" }))));
  ok("normalizeScatterUI 返回旧字段默认值", eq(Object.keys(scatterMod.normalizeScatterUI(null)), legacyKeys));

  const raw = {
    mode: "formula", title: "拟合图", xMin: 0, xMax: 4, yMin: null, yMax: null, zoom: 1.5,
    points: null, manualSource: "", table: null,
    layers: [
      { id: "u_1", name: "拟合", expr: "a*t^2", color: "#1F6FEB", style: "dashed", hidden: true, junk: "x" },
      { id: "u_2", expr: "2*t", color: "red", style: "wavy", hidden: "yes", extra: 1 },
      { id: "bad id", expr: "x" },
      { id: "", expr: "x" },
      { id: "u_1", name: "重复", expr: "dup" },
      { id: "c1:plot:0", expr: "t", color: "#059669", style: "dotted", hidden: false },
    ],
    layerOverrides: {
      "c4:curve:0": { name: "  模型 A  ", color: "#059669", style: "dashed", hidden: true, removed: true, junk: 1 },
      "c4:curve:1": { name: "  ", color: "teal", style: "wavy", hidden: "yes", removed: "yes" },
      "bad key!": { name: "x" },
      "c4:plot:0": "nope",
      "u_1": { hidden: false },
    },
    legend: "  实测  ",
    scatterColor: "#123456",
    scatterMarker: "x",
  };
  const ui = scatterMod.normalizeScatterUI(raw);
  ok("旧字段保留(mode/title/range/zoom)", ui.mode === "formula" && ui.title === "拟合图" && ui.xMin === 0 && ui.xMax === 4 && ui.zoom === 1.5);
  ok("新字段追加在末尾", eq(Object.keys(ui).slice(legacyKeys.length), ["layers", "layerOverrides", "legend", "scatterColor", "scatterMarker"]), JSON.stringify(Object.keys(ui)));
  ok("layers: 白名单/去重/去非法/默认 name=expr", ui.layers.length === 3 && ui.layers[0].id === "u_1" && ui.layers[1].id === "u_2" && ui.layers[2].id === "c1:plot:0",
    JSON.stringify(ui.layers));
  ok("layers: 仅保留 6 个白名单字段", eq(Object.keys(ui.layers[0]), ["id", "name", "expr", "color", "style", "hidden"]));
  ok("layers: 合法值保留(颜色大小写原样/name/style/hidden)", ui.layers[0].name === "拟合" && ui.layers[0].color === "#1F6FEB" && ui.layers[0].style === "dashed" && ui.layers[0].hidden === true);
  ok("layers: 非法 color/style/hidden 回退且 name 默认 expr", ui.layers[1].name === "2*t" && ui.layers[1].color === "" && ui.layers[1].style === "" && ui.layers[1].hidden === false,
    JSON.stringify(ui.layers[1]));
  ok("layers: 重复 id 保留首个(白名单校验后)", ui.layers[0].name === "拟合");
  ok("layerOverrides: 仅合法 id/字段;name trim;空 name 丢弃", ui.layerOverrides["c4:curve:0"] && ui.layerOverrides["c4:curve:0"].name === "模型 A" && eq(Object.keys(ui.layerOverrides).sort(), ["c4:curve:0", "u_1"]),
    JSON.stringify(ui.layerOverrides));
  ok("layerOverrides: color/style/hidden/removed 白名单", ui.layerOverrides["c4:curve:0"].color === "#059669" && ui.layerOverrides["c4:curve:0"].style === "dashed" && ui.layerOverrides["c4:curve:0"].hidden === true && ui.layerOverrides["c4:curve:0"].removed === true);
  ok("layerOverrides: 全非法 entry 被丢弃(c4:curve:1)", !("c4:curve:1" in ui.layerOverrides));
  ok("layerOverrides: hidden:false 保留(可取消隐藏)", ui.layerOverrides["u_1"] && ui.layerOverrides["u_1"].hidden === false);
  ok("legend 保留字符串;scatterColor/scatterMarker 合法值保留", ui.legend === "  实测  " && ui.scatterColor === "#123456" && ui.scatterMarker === "x");
  ok("无效 scatterColor/scatterMarker 规范化为空串", scatterMod.normalizeScatterUI({ scatterColor: "pink", scatterMarker: "bogus" }).scatterColor === "" && scatterMod.normalizeScatterUI({ scatterMarker: "bogus" }).scatterMarker === "");
  ok("normalize 不修改入参", raw.layers.length === 6 && raw.layers[0].junk === "x");
  const again = scatterMod.normalizeScatterUI(ui);
  ok("规范化幂等(round-trip 稳定)", eq(again, ui), JSON.stringify(again));

  // 只设新字段的 settings 条目不丢
  const st = scatterMod.normalizeScatterUISettings({
    a: { layers: [{ id: "u_1", expr: "t" }] },
    b: { layerOverrides: { "c:curve:0": { hidden: true } } },
    c: { legend: "Observed" },
    d: { scatterColor: "#112233" },
    e: { scatterMarker: "square" },
    f: {},
    g: { layers: [], layerOverrides: {} },
    h: 5,
    i: { layers: [{ id: "bad id", expr: "x" }] },
  });
  ok("normalizeScatterUISettings: 只含 layers/overrides/legend/color/marker 的条目保留", eq(Object.keys(st).sort(), ["a", "b", "c", "d", "e"]), JSON.stringify(Object.keys(st)));
  ok("settings: layers 条目规范化", st.a && st.a.layers.length === 1 && st.a.layers[0].name === "t" && st.a.layers[0].hidden === false);
  ok("settings: overrides 条目规范化", st.b && st.b.layerOverrides["c:curve:0"].hidden === true);
  ok("settings: 旧条目(如只 xMax/zoom)仍保留", scatterMod.normalizeScatterUISettings({ c: { xMax: 20 }, d: { zoom: 2 } }).d.zoom === 2);

  // 旧 + 新同时存在,不丢旧字段
  const both = scatterMod.normalizeScatterUI({ mode: "manual", points: [{ x: 1, y: 2 }], manualSource: "s", table: { tableId: "t", xCol: "a", yCol: "b", rows: [1, 2] }, layers: [{ id: "u_1", expr: "t" }], layerOverrides: { "c:curve:0": { removed: true } }, legend: "L", scatterColor: "#abcdef", scatterMarker: "triangle" });
  ok("旧+新同时保留", both.mode === "manual" && both.points.length === 1 && both.manualSource === "s" && both.table.rows[0] === "1" && both.layers.length === 1 && both.layerOverrides["c:curve:0"].removed === true && both.legend === "L" && both.scatterColor === "#abcdef" && both.scatterMarker === "triangle");
}

/* ========================= [2] 旧 scatter 模型回归 ========================= */

console.log("\n[2] computeScatterModel: 旧 scatter JSON(无 R2.1 字段)回归");

{
  const old = makeOldFormula();
  const m = scatterMod.computeScatterModel(old, {}, []);
  ok("旧公式: mode formula / 2 点 / 坐标换算", m.mode === "formula" && m.points.length === 2 && m.points[0].x === 1 && m.points[1].y === 4);
  ok("旧公式: 自动范围保持旧算法 1..2 / 2..4", m.xLo === 1 && m.xHi === 2 && m.yLo === 2 && m.yHi === 4, JSON.stringify([m.xLo, m.xHi, m.yLo, m.yHi]));
  ok("旧公式: 新字段默认安全(chartKind scatter/curves []/domain null/canCurve false/warnings [])",
    m.chartKind === "scatter" && Array.isArray(m.curves) && m.curves.length === 0 && m.domain === null && m.canCurve === false && m.layersPaused.length === 0 && m.warnings.length === 0 && m.curveUI === false,
    JSON.stringify({ kind: m.chartKind, c: m.curves.length, d: m.domain, can: m.canCurve, w: m.warnings, ui: m.curveUI }));
  ok("旧公式: 图例只有散点(Observed/#c0392b/o)", m.legendEntries.length === 1 && m.legendEntries[0].kind === "scatter" && m.legendEntries[0].label === "Observed" && m.legendEntries[0].color === "#c0392b" && m.legendEntries[0].marker === "o",
    JSON.stringify(m.legendEntries));
  ok("旧公式: scatterLegend/scatterColor/scatterMarker 默认", m.scatterLegend === "Observed" && m.scatterColor === "#c0392b" && m.scatterMarker === "o");
  ok("旧公式: 无旧字段回归(标题/轴名/单位/跳过)", m.title === "y 对 t" && m.xLabel === "t" && m.yLabel === "y" && m.xUnit === "m" && m.yUnit === "m" && m.skippedCount === 0);

  // 旧手动图:单点/多点展开、持久化点、缩放
  const oldManual = {
    kind: "scatter", mode: "manual", title: "", xLabel: "x", yLabel: "y", xUnit: "", yUnit: "", source: "scatter[{{2,4}}]",
    points: [{ key: "p1", x: intV(2), y: intV(4), source: "manual" }], skippedCount: 0, skippedReason: "", skipped: [],
  };
  const mm = scatterMod.computeScatterModel(oldManual, {}, []);
  ok("旧手动: 单点自动范围按旧逻辑 ±1 展开(1..3 / 3..5)", mm.xLo === 1 && mm.xHi === 3 && mm.yLo === 3 && mm.yHi === 5, JSON.stringify([mm.xLo, mm.xHi, mm.yLo, mm.yHi]));
  ok("旧手动: manualPoints/manualReset 保留", mm.manualReset === true && eq(mm.manualPoints, [{ x: 2, y: 4 }]));
  const mmz = scatterMod.computeScatterModel({ ...oldManual, points: [{ key: "p1", x: intV(2), y: intV(4) }, { key: "p2", x: intV(6), y: intV(8) }] }, { zoom: 2 }, []);
  ok("旧手动: zoom 语义保持(中心不变/跨度减半)", Math.abs((mmz.xLo + mmz.xHi) / 2 - 4) < 1e-9 && Math.abs(mmz.xHi - mmz.xLo - 2) < 1e-9 && Math.abs(mmz.yHi - mmz.yLo - 2) < 1e-9);
  const bad = scatterMod.computeScatterModel(old, { xMin: 5, xMax: 1 }, []);
  ok("旧公式: UI 范围无效回退自动并给出 rangeError", bad.xLo === 1 && bad.xHi === 2 && bad.rangeError.includes("横轴范围无效"));
}

/* ========================= [3] plot 模型 ========================= */

console.log("\n[3] computeScatterModel: plot[exprs, it]");

{
  const m = scatterMod.computeScatterModel(makePlot(), {}, []);
  ok("plot: chartKind=plot / mode=plot", m.chartKind === "plot" && m.mode === "plot");
  ok("plot: 无散点(即使 data 里混入 points 也忽略)", m.points.length === 0 && scatterMod.computeScatterModel(makePlot({ points: [{ key: "x", x: intV(1), y: intV(1) }] }), {}, []).points.length === 0);
  ok("plot: 2 条曲线均核心采样", m.curves.length === 2 && m.curves[0].core === true && m.curves[1].core === true && m.curves[0].id === "c5:plot:0");
  ok("plot: 曲线段原样(轴单位 {x,y})", eq(m.curves[0].segments, [{ points: [{ x: 0, y: 0 }, { x: 1.4, y: 0.985 }, { x: 3.14, y: 0 }] }]));
  ok("plot: 轴名/单位 fallback(xLabel=t, yLabel=y)", m.xLabel === "t" && m.yLabel === "y" && m.xUnit === "" && m.yUnit === "");
  ok("plot: 默认标题由曲线名派生 'sin[t], cos[t]'", m.title === "sin[t], cos[t]", m.title);
  ok("plot: 自定义标题覆盖", scatterMod.computeScatterModel(makePlot(), { title: "三角函数" }, []).title === "三角函数");
  ok("plot: 域来自 domain* 字段", m.domain && m.domain.lo === 0 && m.domain.hi === 3.14 && m.domain.param === "t" && m.domain.unit === "" && m.domain.valid === true && m.domain.text === "t in 0..3.14", JSON.stringify(m.domain));
  ok("plot: canCurve=true / curveReason 空 / warnings 空", m.canCurve === true && m.curveReason === "" && m.warnings.length === 0 && m.curveUI === true);
  ok("plot: auto_* 生效(0..3.14 / -1..1)", m.xLo === 0 && m.xHi === 3.14 && m.yLo === -1 && m.yHi === 1, JSON.stringify([m.xLo, m.xHi, m.yLo, m.yHi]));
  ok("plot: 图例仅两条曲线(无 scatter 项)", m.legendEntries.length === 2 && m.legendEntries.every((e) => e.kind === "curve") && m.legendEntries[0].label === "sin[t]" && m.legendEntries[1].label === "cos[t]" && m.legendEntries[0].id === "c5:plot:0");
  ok("plot: 无 scatter 图例时 export.scatter.visible=false", figureMod.buildFigureExportModel(m, { cellId: "c5" }).scatter.visible === false);

  // 无 auto_* 时:横轴含参数域、纵轴含可见曲线
  const m2 = scatterMod.computeScatterModel(makePlot({ autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("plot(无 auto_*): 横轴=参数域 0..3.14", m2.xLo === 0 && m2.xHi === 3.14, JSON.stringify([m2.xLo, m2.xHi]));
  ok("plot(无 auto_*): 纵轴含可见曲线 -1..1", m2.yLo === -1 && m2.yHi === 1, JSON.stringify([m2.yLo, m2.yHi]));
  const m3 = scatterMod.computeScatterModel(makePlot({ autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null, curves: [makeCurve({ id: "c5:plot:0", name: "sin[t]", hidden: true })] }), {}, []);
  ok("plot(全部曲线隐藏/无 auto_*): 横轴仍含完整域,纵轴回退 0..1", m3.xLo === 0 && m3.xHi === 3.14 && m3.yLo === 0 && m3.yHi === 1, JSON.stringify([m3.xLo, m3.xHi, m3.yLo, m3.yHi]));

  // 域缺失时从曲线 domainLo/Hi 回退
  const m4 = scatterMod.computeScatterModel(makePlot({ domainLo: null, domainHi: null, domainUnit: "", domainText: "", xParam: "", autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("plot: data.domain 缺失时回退曲线 domain 并集", m4.domain && m4.domain.lo === 0 && m4.domain.hi === 3.14 && m4.domain.param === "t" && m4.domain.valid === true && m4.domain.text === "t in 0..3.14",
    JSON.stringify(m4.domain));
}

/* ========================= [4] 混合 scatter+curves / 覆盖 / 图例 / 警告 ========================= */

console.log("\n[4] 混合图: scatter+curves 合并、覆盖、图例与警告");

{
  const m = scatterMod.computeScatterModel(makeMixed(), {}, []);
  ok("混合: chartKind=curve / mode=formula", m.chartKind === "curve" && m.mode === "formula");
  ok("混合: 散点 3 个 + 曲线 2 条", m.points.length === 3 && m.curves.length === 2);
  ok("混合: 点坐标换算到轴单位(x=2s→2,y=3.9m→3.9)", m.points[1].x === 2 && m.points[1].y === 3.9);
  ok("混合: 曲线模型字段齐全", eq(Object.keys(m.curves[0]), ["id", "name", "legend", "expr", "color", "style", "hidden", "removed", "state", "reason", "param", "domainLo", "domainHi", "domainUnit", "unit", "segments", "core", "breaks", "sampleCount"]),
    JSON.stringify(Object.keys(m.curves[0])));
  ok("混合: 曲线 core=true/removed=false/state ok", m.curves[0].core === true && m.curves[0].removed === false && m.curves[0].state === "ok" && m.curves[1].core === true);
  ok("混合: 图例 [scatter, curve0, curve1]", eq(m.legendEntries.map((e) => e.kind + ":" + e.label), ["scatter:Observed", "curve:t^2", "curve:1.01*t^2"]), JSON.stringify(m.legendEntries));
  ok("混合: 图例包含 color/style/marker/hidden/id", m.legendEntries[0].id === "scatter" && m.legendEntries[0].color === "#c0392b" && m.legendEntries[0].marker === "o" && m.legendEntries[0].hidden === false &&
    m.legendEntries[1].id === "c4:curve:0" && m.legendEntries[1].color === "#1f6feb" && m.legendEntries[1].style === "solid" && m.legendEntries[1].marker === "" && m.legendEntries[1].hidden === false);
  ok("混合: 域字段完整", m.domain && m.domain.lo === 0 && m.domain.hi === 4 && m.domain.unit === "s" && m.domain.param === "t" && m.domain.text === "t in 0..4 s" && m.domain.valid === true && m.domain.reason === "");
  ok("混合: canCurve=true / curveReason 空 / warnings 空", m.canCurve === true && m.curveReason === "" && m.warnings.length === 0 && m.curveUI === true);
  ok("混合(无 auto_*): x 含域 0..4;y 含散点 0..16.2 与可见曲线", m.xLo === 0 && m.xHi === 4 && m.yLo === 0 && m.yHi === 16.2, JSON.stringify([m.xLo, m.xHi, m.yLo, m.yHi]));
  ok("混合: xParam=t / sampledWindow null", m.xParam === "t" && m.sampledWindow === null);

  // 覆盖:rename / color / style / hidden
  const ui1 = { layerOverrides: { "c4:curve:0": { name: "模型 A", color: "#059669", style: "dashed", hidden: false }, "c4:curve:1": { hidden: true } } };
  const m1 = scatterMod.computeScatterModel(makeMixed(), ui1, []);
  const c0 = m1.curves[0];
  const c1 = m1.curves[1];
  ok("覆盖: rename 同步 name+legend", c0.name === "模型 A" && c0.legend === "模型 A");
  ok("覆盖: color/style 生效", c0.color === "#059669" && c0.style === "dashed");
  ok("覆盖: hidden 生效(曲线 1 隐藏)", c1.hidden === true && c0.hidden === false && c0.removed === false);
  ok("覆盖: 图例排除隐藏曲线", eq(m1.legendEntries.map((e) => e.label), ["Observed", "模型 A"]), JSON.stringify(m1.legendEntries));
  ok("覆盖: 隐藏曲线不参与 fallback y 自动范围", m1.yLo === 0 && m1.yHi === 16.2);

  // 覆盖:hidden 隐藏后 y 自动范围只用可见曲线/散点;全部隐藏只余散点
  const onlyCurves = makeMixed({ points: [] });
  const hidA = scatterMod.computeScatterModel(onlyCurves, { layerOverrides: { "c4:curve:0": { hidden: true }, "c4:curve:1": { hidden: true } } }, []);
  ok("覆盖: 全部曲线隐藏且无散点 → x 仍含域,y 回退 0..1", hidA.xLo === 0 && hidA.xHi === 4 && hidA.yLo === 0 && hidA.yHi === 1 && hidA.legendEntries.length === 0, JSON.stringify([hidA.xLo, hidA.xHi, hidA.yLo, hidA.yHi, hidA.legendEntries.length]));
  const hideB = scatterMod.computeScatterModel(onlyCurves, { layerOverrides: { "c4:curve:1": { hidden: true } } }, []);
  ok("覆盖: 隐藏大曲线后 y 自动范围只含可见曲线(0..16)", hideB.yLo === 0 && hideB.yHi === 16, JSON.stringify([hideB.yLo, hideB.yHi]));

  // 核心 hidden=true 被 override.hidden=false 取消隐藏
  const coreHidden = makeMixed({ curves: [makeCurve({ hidden: true }), makeCurveB()] });
  const un = scatterMod.computeScatterModel(coreHidden, { layerOverrides: { "c4:curve:0": { hidden: false } } }, []);
  ok("覆盖: 核心 hidden=true 可被 override.hidden=false 取消隐藏", un.curves[0].hidden === false && un.legendEntries.some((e) => e.id === "c4:curve:0"));
  ok("核心 hidden=true 默认不进图例/自动范围", !scatterMod.computeScatterModel(coreHidden, {}, []).legendEntries.some((e) => e.id === "c4:curve:0"));

  // 覆盖:removed
  const rm = scatterMod.computeScatterModel(makeMixed(), { layerOverrides: { "c4:curve:0": { removed: true } } }, []);
  ok("覆盖: removed=true 保留模型条目(core=true, removed=true, 段仍在)供恢复", rm.curves[0].removed === true && rm.curves[0].core === true && rm.curves[0].segments.length === 1);
  ok("覆盖: removed 曲线不进图例", !rm.legendEntries.some((e) => e.id === "c4:curve:0") && rm.legendEntries.length === 2);
  const rmExp = figureMod.buildFigureExportModel(rm, { cellId: "c4" });
  ok("覆盖: removed 曲线不进导出", rmExp.curves.length === 1 && rmExp.curves[0].id === "c4:curve:1");
  ok("覆盖: removed 曲线不参与 y fallback(曲线 0 移除后 y 含曲线 1 16.16)", Math.abs(rm.yHi - 16.2) < 1e-12 && rm.yLo === 0);
  const rmAll = scatterMod.computeScatterModel(makeMixed(), { layerOverrides: { "c4:curve:0": { removed: true, hidden: true }, "c4:curve:1": { removed: true } } }, []);
  ok("覆盖: 全部曲线 removed → 图例仅散点/导出无曲线", rmAll.legendEntries.length === 1 && figureMod.buildFigureExportModel(rmAll, { cellId: "c4" }).curves.length === 0);

  // 覆盖未知 id / 空覆盖不改变
  const unk = scatterMod.computeScatterModel(makeMixed(), { layerOverrides: { "no:such:curve": { name: "X", removed: true } } }, []);
  ok("覆盖: 未知 id 覆盖被忽略", unk.curves.length === 2 && unk.curves[0].name === "t^2" && unk.curves[0].removed === false);
  ok("覆盖: 无效 color/style 已在 normalize 丢弃,不覆盖核心", scatterMod.computeScatterModel(makeMixed(), { layerOverrides: { "c4:curve:0": { color: "red", style: "wavy", name: "  " } } }, []).curves[0].color === "#1f6feb");

  // 断线:breaks 进警告,段不跨段(多段原样保留)
  const brk = makeMixed({ curves: [makeCurve({ breaks: ["t≈0 附近疑似极点,已断线"], segments: [{ points: [{ x: -1, y: -1 }, { x: -0.1, y: -10 }] }, { points: [{ x: 0.1, y: 10 }, { x: 1, y: 1 }] }] }), makeCurveB()] });
  const mb = scatterMod.computeScatterModel(brk, {}, []);
  ok("断线: 多段原样保留(2 段,不合并)", mb.curves[0].segments.length === 2 && mb.curves[0].segments[0].points[1].x === -0.1 && mb.curves[0].segments[1].points[0].x === 0.1);
  ok("断线: breaks 进入 warnings", mb.warnings.some((w) => w.includes("断线") && w.includes("t^2")), JSON.stringify(mb.warnings));
  ok("断线: 断线段也可导出为 2 段", figureMod.buildFigureExportModel(mb, { cellId: "c4" }).curves[0].segments.length === 2);

  // invalid / paused / empty 核心曲线
  const states = makeMixed({
    curves: [
      makeCurve({ state: "invalid", reason: "表达式错误:未知名称", legend: "坏曲线", name: "坏曲线" }),
      makeCurve({ id: "c4:curve:1", name: "暂停曲线", legend: "暂停曲线", state: "paused", reason: "量纲不合" }),
      makeCurve({ id: "c4:curve:2", name: "空曲线", legend: "空曲线", state: "empty", reason: "", segments: [] }),
    ],
  });
  const ms = scatterMod.computeScatterModel(states, {}, []);
  ok("invalid/paused/empty: 保留在 curves 但不进图例", ms.curves.length === 3 && ms.legendEntries.length === 1 && ms.legendEntries[0].kind === "scatter", JSON.stringify(ms.legendEntries));
  ok("invalid/paused/empty: warnings 逐条提示", ms.warnings.some((w) => w.includes("无效") && w.includes("表达式错误")) && ms.warnings.some((w) => w.includes("已暂停") && w.includes("量纲不合")) && ms.warnings.some((w) => w.includes("没有可绘制点")),
    JSON.stringify(ms.warnings));
  ok("invalid/paused/empty: 不进导出", figureMod.buildFigureExportModel(ms, { cellId: "c4" }).curves.length === 0);
  ok("invalid/paused/empty: 不参与 y fallback(仅散点 0..16.2)", ms.yLo === 0 && ms.yHi === 16.2);

  // 无核心曲线但 canCurve=true(公式散点可加函数)
  const canOnly = scatterMod.computeScatterModel(makeMixed({ chartKind: "scatter", curves: [], domainLo: 0, domainHi: 4 }), {}, []);
  ok("formula 散点 canCurve=true / 无曲线: curveUI=true, 图例仅散点, 无警告", canOnly.canCurve === true && canOnly.curveUI === true && canOnly.curves.length === 0 && canOnly.legendEntries.length === 1 && canOnly.warnings.length === 0);
}

/* ========================= [5] UI 图层: 与核心合并 / 暂停 / stale ========================= */

console.log("\n[5] UI layers: ui.layers 合并、暂停、稳定 id 与 stale 过滤");

{
  const uiLayer = { id: "u_1", name: "拟合主曲线", expr: "1.02*t^2", color: "#7c3aed", style: "dotted", hidden: false };
  // 核心已返回 u_1(overlay 采样) → 用核心采样,UI 字段即时生效
  const returned = makeMixed({ curves: [makeCurve({ id: "u_1", name: "1.02*t^2", expr: "1.02*t^2", color: "#1f6feb", style: "solid", legend: "1.02*t^2" }), makeCurveB()] });
  const m = scatterMod.computeScatterModel(returned, { layers: [uiLayer] }, []);
  ok("UI 图层(核心已返回): 保留核心采样 + core=true", m.curves.length === 2 && m.curves[0].id === "u_1" && m.curves[0].core === true && m.curves[0].segments.length === 1);
  ok("UI 图层(核心已返回): ui.layers 的 name/color/style 即时生效", m.curves[0].name === "拟合主曲线" && m.curves[0].legend === "拟合主曲线" && m.curves[0].color === "#7c3aed" && m.curves[0].style === "dotted");
  ok("UI 图层(核心已返回): layersPaused 为空", m.layersPaused.length === 0 && m.warnings.length === 0);
  ok("UI 图层(核心已返回): 图例用 UI 名称", m.legendEntries[1].label === "拟合主曲线" && m.legendEntries[1].color === "#7c3aed" && m.legendEntries[1].style === "dotted");

  // UI 图层隐藏即时生效(核心旧 hidden=false),且 override.hidden=false 可覆盖? UI 为准
  const mh = scatterMod.computeScatterModel(returned, { layers: [Object.assign({}, uiLayer, { hidden: true, name: "隐藏层" })] }, []);
  ok("UI 图层(核心已返回): hidden=true 即时隐藏(不等内核重跑)", mh.curves[0].hidden === true && !mh.legendEntries.some((e) => e.id === "u_1") && mh.layersPaused.length === 0);

  // 内核还没返回 u_1(可采样模式)→ paused,无段
  const pending = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { layers: [uiLayer] }, []);
  ok("UI 图层(未返回,canCurve=true): 作为 paused 列入 curves 与 layersPaused", pending.curves.length === 1 && pending.curves[0].core === false && pending.curves[0].state === "paused" && pending.curves[0].segments.length === 0 && pending.layersPaused.length === 1,
    JSON.stringify(pending.curves[0]));
  ok("UI 图层(未返回): 保留 name/expr/color/style/hidden", eq(pending.layersPaused[0], { id: "u_1", name: "拟合主曲线", expr: "1.02*t^2", color: "#7c3aed", style: "dotted", hidden: false, reason: pending.layersPaused[0].reason }));
  ok("UI 图层(未返回): reason 说明尚未采样;图例/导出排除;warnings 提示", pending.layersPaused[0].reason.includes("尚未") && pending.legendEntries.length === 1 && figureMod.buildFigureExportModel(pending, { cellId: "c4" }).curves.length === 0 && pending.warnings.some((w) => w.includes("拟合主曲线")),
    JSON.stringify(pending.warnings));
  ok("UI 图层(未返回): 不参与 y fallback", pending.yHi === 16.2 && pending.yLo === 0);

  // 同 id 覆盖(UI 层) → override 仍生效但 ui.layers 是即时真相
  const mOverride = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { layers: [uiLayer], layerOverrides: { u_1: { name: "旧覆盖名" } } }, []);
  ok("UI 图层 paused 时 override 不作用于 ui.layers 的 name", mOverride.curves[0].name === "拟合主曲线");

  // stale: 内核仍返回旧的 u_1,但 ui.layers 已没有(真删后重跑前)
  const stale = scatterMod.computeScatterModel(returned, { layers: [] }, []);
  ok("stale u_* 核心曲线(ui.layers 已删除)被忽略", stale.curves.length === 1 && stale.curves[0].id === "c4:curve:1" && stale.layersPaused.length === 0);
  // 未在 ui.layers/override 中但核心返回非 u_ 图层 → 保留
  ok("非 u_* 核心曲线不受 stale 过滤", scatterMod.computeScatterModel(makeMixed({ curves: [makeCurve({ id: "c4:plot:7" })] }), { layers: [] }, []).curves.length === 1);

  // UI 图层缺省字段 → 默认 name=expr/style solid/palette 颜色/legend=name
  const bare = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { layers: [{ id: "u_2", expr: "2*t" }] }, []);
  ok("UI 图层缺省: name=expr, style=solid, 颜色取调色板, legend=name", bare.curves[0].name === "2*t" && bare.curves[0].legend === "2*t" && bare.curves[0].style === "solid" && /^#[0-9a-f]{6}$/.test(bare.curves[0].color) && bare.layersPaused[0].color === bare.curves[0].color,
    JSON.stringify(bare.curves[0]));

  // 暂停层参与 warnings;hidden 暂停层仍保留(供恢复)
  const hiddenPaused = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { layers: [Object.assign({}, uiLayer, { hidden: true, name: "暂停隐藏层" })] }, []);
  ok("暂停的隐藏层仍保留在 layersPaused/curves 且保留 hidden=true", hiddenPaused.layersPaused.length === 1 && hiddenPaused.layersPaused[0].hidden === true && hiddenPaused.curves[0].hidden === true);
  ok("暂停层 warnings 含图层名与原因", hiddenPaused.warnings.some((w) => w.includes("暂停隐藏层") && w.includes("已暂停")));

  // 不改入参(compute 纯函数)
  const rawLayers = [Object.assign({}, uiLayer)];
  scatterMod.computeScatterModel(returned, { layers: rawLayers }, []);
  ok("compute 不修改入参 ui.layers", rawLayers.length === 1 && rawLayers[0].name === "拟合主曲线" && rawLayers[0].color === "#7c3aed");
}

/* ========================= [6] manual / table / 不可连续绑定 → 暂停 ========================= */

console.log("\n[6] manual/table/不兼容绑定: canCurve=false 原因 + 暂停保留");

{
  // manual 模式:即使 data.canCurve=true(公式源),UI 手动模式也不可加函数
  const manualModel = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { mode: "manual", points: [{ x: 1, y: 2 }], layers: [{ id: "u_1", name: "拟合", expr: "t^2", color: "#1f6feb", style: "solid", hidden: false }] }, []);
  ok("manual 模式: mode=manual / points 用 ui.points 1 个", manualModel.mode === "manual" && manualModel.points.length === 1 && manualModel.points[0].x === 1);
  ok("manual 模式: canCurve=false, curveReason 说明手动点集没有参数域", manualModel.canCurve === false && manualModel.curveReason.includes("手动") && manualModel.curveReason.includes("没有参数域"), manualModel.curveReason);
  ok("manual 模式: domain=null(当前来源没有参数域)", manualModel.domain === null);
  ok("manual 模式: 已有 UI 图层保留并暂停(无段,reason=模式原因)", manualModel.layersPaused.length === 1 && manualModel.curves.length === 1 && manualModel.curves[0].state === "paused" && manualModel.curves[0].segments.length === 0 && manualModel.layersPaused[0].reason === manualModel.curveReason);
  ok("manual 模式: warnings 含禁用原因与暂停图层;图例仅散点", manualModel.warnings.some((w) => w.includes("无法叠加连续函数")) && manualModel.warnings.some((w) => w.includes("图层「拟合」已暂停")) && manualModel.legendEntries.length === 1,
    JSON.stringify(manualModel.warnings));
  // 切换 manual 但内核旧结果里仍带 u_* overlay 采样:立即按暂停处理(不等重跑);文本核心曲线仍保留。
  const manualStale = scatterMod.computeScatterModel(
    makeMixed({ curves: [makeCurve({ id: "u_1", name: "旧采样", expr: "t^2" }), makeCurveB()] }),
    { mode: "manual", points: [{ x: 1, y: 2 }], layers: [{ id: "u_1", name: "拟合", expr: "t^2", color: "#1f6feb", style: "solid", hidden: false }] },
    [],
  );
  ok("manual 切换瞬间: 旧 u_* 核心采样转 paused;文本核心曲线保留", manualStale.curves.length === 2 && manualStale.curves[0].id === "c4:curve:1" && manualStale.curves[0].state === "ok" && manualStale.curves[1].id === "u_1" && manualStale.curves[1].state === "paused" && manualStale.curves[1].core === false && manualStale.layersPaused.length === 1,
    JSON.stringify(manualStale.curves.map((c) => [c.id, c.state, c.core])));

  // table 模式
  const tableModel = scatterMod.computeScatterModel(
    { mode: "manual", points: [], skipped: [] },
    { mode: "table", table: { tableId: "t1", xCol: "c1", yCol: "c2", rows: null }, layers: [{ id: "u_1", name: "拟合", expr: "t^2", color: "#1f6feb", style: "dashed", hidden: false }] },
    [{ cellId: "t1", data: tableData }],
  );
  ok("table 模式: 3 个表格点 / 自动范围 1..3 / 2..6", tableModel.mode === "table" && tableModel.points.length === 3 && tableModel.xLo === 1 && tableModel.xHi === 3 && tableModel.yLo === 2 && tableModel.yHi === 6, JSON.stringify([tableModel.xLo, tableModel.xHi, tableModel.yLo, tableModel.yHi]));
  ok("table 模式: canCurve=false, 原因说明表格数据源没有参数域", tableModel.canCurve === false && tableModel.curveReason.includes("表格") && tableModel.curveReason.includes("没有参数域"));
  ok("table 模式: domain=null; UI 图层暂停保留", tableModel.domain === null && tableModel.layersPaused.length === 1 && tableModel.curves[0].state === "paused" && tableModel.layersPaused[0].color === "#1f6feb" && tableModel.layersPaused[0].style === "dashed");
  ok("table 模式: warnings 提示暂停;图例仅散点", tableModel.warnings.some((w) => w.includes("表格")) && tableModel.legendEntries.length === 1);

  // 不兼容的横轴绑定:x[t](公式散点,canCurve=false + 内核原因)
  const badBind = makeOldFormula({
    chartKind: "scatter", xParam: "t", domainLo: 0, domainHi: 4, domainUnit: "m", domainText: "t in 0..4 m",
    canCurve: false, curveReason: "横轴必须直接绑定迭代参数 t;当前为 x[t]", curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null,
  });
  const badModel = scatterMod.computeScatterModel(badBind, { layers: [{ id: "u_1", expr: "t^2" }] }, []);
  ok("不兼容绑定: mode=formula / canCurve=false / curveReason 用内核原因", badModel.mode === "formula" && badModel.canCurve === false && badModel.curveReason === "横轴必须直接绑定迭代参数 t;当前为 x[t]");
  ok("不兼容绑定: domain 仍有效(0..4), 但 curveUI=true(要显示禁用面板)", badModel.domain && badModel.domain.valid === true && badModel.domain.lo === 0 && badModel.domain.hi === 4 && badModel.curveUI === true);
  ok("不兼容绑定: UI 图层暂停 reason=内核 curveReason", badModel.layersPaused.length === 1 && badModel.layersPaused[0].reason === badBind.curveReason && badModel.curves[0].state === "paused");
  ok("不兼容绑定: warnings 含原因", badModel.warnings.some((w) => w.includes("无法叠加连续函数") && w.includes("x[t]")));
  ok("不兼容绑定: x 自动范围回退旧算法(点 1..2,不含域 0..4)", badModel.xLo === 1 && badModel.xHi === 2);

  // 无新字段的旧公式数据 + ui.layers → canCurve=false, curveUI 仍 true? (有 UI 图层 → 显示暂停面板)
  const oldWithLayer = scatterMod.computeScatterModel(makeOldFormula(), { layers: [{ id: "u_1", expr: "t^2" }] }, []);
  ok("旧公式数据 + UI 图层: 保留并暂停;curveUI=true(因存在暂停层)", oldWithLayer.layersPaused.length === 1 && oldWithLayer.canCurve === false && oldWithLayer.curveUI === true && oldWithLayer.curveReason.length > 0);
  ok("旧公式数据 + UI 图层: x 自动范围仍为点范围 1..2", oldWithLayer.xLo === 1 && oldWithLayer.xHi === 2);

  // 旧公式数据 + 无图层: curveUI=false(不出现 R2.1 面板)
  ok("旧公式数据无图层: curveUI=false, 无 warnings", scatterMod.computeScatterModel(makeOldFormula(), {}, []).curveUI === false && scatterMod.computeScatterModel(makeOldFormula(), {}, []).warnings.length === 0);

  // 无参数的 manual 新内核数据(有 curveReason/新字段)无图层 → 不显示面板、不警告
  const manualKernel = { kind: "scatter", mode: "manual", title: "手动散点图", xLabel: "x", yLabel: "y", xUnit: "", yUnit: "", source: "scatter[{{1,2}}]", skippedCount: 0, skippedReason: "", skipped: [], points: [{ key: "p1", x: intV(1), y: intV(2), source: "manual" }], chartKind: "scatter", xParam: "", domainLo: null, domainHi: null, domainUnit: "", domainText: "", canCurve: false, curveReason: "手动点集没有参数域,不能叠加连续函数", curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null };
  const mk = scatterMod.computeScatterModel(manualKernel, {}, []);
  ok("manual 新内核数据(无图层): curveUI=false / warnings=[] / domain=null / 旧点范围保持", mk.curveUI === false && mk.warnings.length === 0 && mk.domain === null && mk.points.length === 1 && mk.xLo === 0 && mk.xHi === 2 && mk.auto.xMin === 0 && mk.auto.xMax === 2,
    JSON.stringify({ auto: mk.auto, ui: mk.curveUI, warn: mk.warnings }));
}

/* ========================= [7] 自动范围: auto_* / UI 覆盖 / zoom / 域 / 可见曲线 ========================= */

console.log("\n[7] 自动范围: auto_* 优先、UI 覆盖/zoom、域与可见曲线 fallback");

{
  const withAuto = makeMixed({ autoXMin: -10, autoXMax: 10, autoYMin: -20, autoYMax: 20 });
  const m = scatterMod.computeScatterModel(withAuto, {}, []);
  ok("auto_* 生效: auto={-10,10,-20,20}, 轴限同", eq(m.auto, { xMin: -10, xMax: 10, yMin: -20, yMax: 20 }) && m.xLo === -10 && m.xHi === 10 && m.yLo === -20 && m.yHi === 20, JSON.stringify(m.auto));

  const mUI = scatterMod.computeScatterModel(withAuto, { xMin: -1, xMax: 9, yMin: 0, yMax: 10 }, []);
  ok("auto_* + UI 显式范围: UI 覆盖轴限,auto 不变", mUI.xLo === -1 && mUI.xHi === 9 && mUI.yLo === 0 && mUI.yHi === 10 && eq(mUI.auto, { xMin: -10, xMax: 10, yMin: -20, yMax: 20 }));

  const mZoom = scatterMod.computeScatterModel(withAuto, { xMin: -1, xMax: 9, zoom: 2 }, []);
  ok("auto_* + UI 范围 + zoom: x 中心 4 半宽 2.5 → 1.5..6.5;y auto 中心 0 半宽 10", mZoom.xLo === 1.5 && mZoom.xHi === 6.5 && mZoom.yLo === -10 && mZoom.yHi === 10, JSON.stringify([mZoom.xLo, mZoom.xHi, mZoom.yLo, mZoom.yHi]));

  const mBad = scatterMod.computeScatterModel(withAuto, { xMin: 5, xMax: 1 }, []);
  ok("auto_* + 无效 UI 范围: 回退 auto_* 并报 rangeError", mBad.xLo === -10 && mBad.xHi === 10 && mBad.rangeError.includes("横轴范围无效"), JSON.stringify([mBad.xLo, mBad.xHi, mBad.rangeError]));
  const mBadY = scatterMod.computeScatterModel(withAuto, { yMin: 5, yMax: 5 }, []);
  ok("auto_* + 无效 UI 纵轴范围: 回退 auto_* y", mBadY.yLo === -20 && mBadY.yHi === 20 && mBadY.rangeError.includes("纵轴范围无效"));

  // 部分 auto_*:只给 x 的 auto 字段,y 仍用曲线/点 fallback
  const partial = scatterMod.computeScatterModel(makeMixed({ autoXMin: -3, autoXMax: 7 }), {}, []);
  ok("部分 auto_*: x 用 auto(-3..7), y fallback 可见曲线/点(0..16.2)", partial.xLo === -3 && partial.xHi === 7 && partial.yLo === 0 && partial.yHi === 16.2, JSON.stringify([partial.xLo, partial.xHi, partial.yLo, partial.yHi]));

  // 无 auto_*:x=域∪散点(散点超出域 → 扩到 5)
  const outPoint = makeMixed({ autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null, points: [{ key: "5", x: measV(5, 0, "s"), y: measV(30, 0, "m"), source: "5" }] });
  const mo = scatterMod.computeScatterModel(outPoint, {}, []);
  ok("无 auto_*: 散点超出域时 x 自动范围并入散点(0..5)", mo.xLo === 0 && mo.xHi === 5 && mo.yLo === 0 && mo.yHi === 30, JSON.stringify([mo.xLo, mo.xHi, mo.yLo, mo.yHi]));

  // 无 auto_*:散点范围在域内时 x 仍取完整域
  const inPoint = makeMixed({ autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null, points: [{ key: "2", x: measV(1, 0, "s"), y: measV(1, 0, "m"), source: "2" }] });
  const mi = scatterMod.computeScatterModel(inPoint, {}, []);
  ok("无 auto_*: x 自动范围含完整域(0..4),不缩到散点 1..1", mi.xLo === 0 && mi.xHi === 4, JSON.stringify([mi.xLo, mi.xHi]));

  // 无 auto_*:无点纯曲线(只有可见曲线)
  const noPts = makeMixed({ autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null, points: [] });
  const mn = scatterMod.computeScatterModel(noPts, {}, []);
  ok("无 auto_* 无散点: x=域 0..4, y=可见曲线 0..16.16", mn.xLo === 0 && mn.xHi === 4 && mn.yLo === 0 && Math.abs(mn.yHi - 16.16) < 1e-9, JSON.stringify([mn.xLo, mn.xHi, mn.yLo, mn.yHi]));

  // 不兼容绑定无曲线(旧算法):即使有 domain,也不扩 x 到域
  const badBind = makeOldFormula({ chartKind: "scatter", xParam: "t", domainLo: 0, domainHi: 4, domainUnit: "m", domainText: "t in 0..4 m", canCurve: false, curveReason: "bad", curves: [] });
  const mbind = scatterMod.computeScatterModel(badBind, {}, []);
  ok("无曲线(不可连续): auto_* 为 null 时回退旧算法(x 仅点 1..2,不并入域 0..4)", mbind.xLo === 1 && mbind.xHi === 2 && mbind.auto.xMin === 1 && mbind.auto.xMax === 2, JSON.stringify([mbind.xLo, mbind.xHi, mbind.auto]));

  // sampledWindow 仅信息:不影响 domain/auto
  const sw = scatterMod.computeScatterModel(makeMixed({ sampledWindowLo: 1, sampledWindowHi: 3 }), {}, []);
  ok("sampledWindowLo/Hi: 仅记录为 sampledWindow,不改 domain/auto", eq(sw.sampledWindow, { lo: 1, hi: 3 }) && sw.domain.lo === 0 && sw.domain.hi === 4 && sw.xLo === 0 && sw.xHi === 4 && sw.auto.xMin === 0 && sw.auto.xMax === 4);
  ok("sampledWindow 无效(lo>=hi) → null", scatterMod.computeScatterModel(makeMixed({ sampledWindowLo: 3, sampledWindowHi: 1 }), {}, []).sampledWindow === null);

  // 旧手动范围回归:UI 起止 + zoom 与旧一致(无曲线)
  const oldManual = { mode: "manual", points: [{ key: "p1", x: intV(1), y: intV(2) }, { key: "p2", x: intV(3), y: intV(8) }], skipped: [] };
  const mo2 = scatterMod.computeScatterModel(oldManual, { xMin: 0, xMax: 10, zoom: 2 }, []);
  ok("旧手动 + UI 范围 + zoom: 2.5..7.5 / 3.5..6.5", mo2.xLo === 2.5 && mo2.xHi === 7.5 && mo2.yLo === 3.5 && mo2.yHi === 6.5, JSON.stringify([mo2.xLo, mo2.xHi, mo2.yLo, mo2.yHi]));
}

/* ========================= [8] 参数域/边界/警告 ========================= */

console.log("\n[8] 参数域字段与边界提示");

{
  const single = scatterMod.computeScatterModel(makeMixed({ domainLo: 2, domainHi: 2, curves: [], points: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("单点域: domain.valid=false, reason 说明只有一个点", single.domain && single.domain.valid === false && single.domain.reason.includes("只有一个点") && single.domain.lo === 2 && single.domain.hi === 2, JSON.stringify(single.domain));
  ok("单点域: warnings 含参数域无效", single.warnings.some((w) => w.includes("参数域无效")));
  ok("单点域: x fallback 用单点域展开 ±1(1..3)", single.xLo === 1 && single.xHi === 3, JSON.stringify([single.xLo, single.xHi]));

  const inv = scatterMod.computeScatterModel(makeMixed({ domainLo: 4, domainHi: 0, curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("倒置域: valid=false, reason 说明上界必须大于下界", inv.domain && inv.domain.valid === false && inv.domain.reason.includes("上界必须大于下界"), JSON.stringify(inv.domain));
  ok("倒置域: 不并入 x 自动范围(仅散点 0..4)", inv.xLo === 0 && inv.xHi === 4);

  const missing = scatterMod.computeScatterModel(makeMixed({ domainLo: 0, domainHi: null, curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("缺边域: valid=false, 提示缺少完整上下界", missing.domain && missing.domain.valid === false && missing.domain.reason.includes("上下界"));

  const nonFinite = scatterMod.computeScatterModel(makeMixed({ domainLo: 0, domainHi: null, curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null, xParam: "t", domainText: "t in 0..4" }), {}, []);
  ok("域 hi=null 但有 text: 保留字段但不 valid", nonFinite.domain && nonFinite.domain.lo === 0 && nonFinite.domain.hi === null && nonFinite.domain.valid === false && nonFinite.domain.text === "t in 0..4");

  // domain 为 null 的情形:旧数据 / manual / table
  ok("旧数据 domain=null", scatterMod.computeScatterModel(makeOldFormula(), {}, []).domain === null);
  ok("manual 模式 domain=null(即使 data 有域)", scatterMod.computeScatterModel(makeMixed(), { mode: "manual", points: [] }, []).domain === null);

  // 浮点/极小域有效
  const tiny = scatterMod.computeScatterModel(makeMixed({ domainLo: 0, domainHi: 1e-9, curves: [], autoXMin: null, autoXMax: null, autoYMin: null, autoYMax: null }), {}, []);
  ok("极小域 0..1e-9: valid=true 且不误判为单点", tiny.domain && tiny.domain.valid === true && tiny.domain.hi === 1e-9);
}

/* ========================= [9] buildFigureExportModel ========================= */

console.log("\n[9] buildFigureExportModel: figure export model(§7)");

{
  // 单位换算:raw cm/ms → 轴单位 m/s 的 model.points 才进导出(不是 raw typed value)
  const unitChart = makeOldFormula({
    xUnit: "m", yUnit: "s", xExpr: "t", yExpr: "y",
    points: [
      { key: "1", x: measV(150, 0, "cm"), y: measV(2000, 0, "ms"), source: "1" },
      { key: "2", x: measV(300, 0, "cm"), y: measV(4000, 0, "ms"), source: "2" },
    ],
  });
  const um = scatterMod.computeScatterModel(unitChart, {}, []);
  ok("单位换算模型点(150cm→1.5m, 2000ms→2s)", um.points[0].x === 1.5 && um.points[0].y === 2 && um.points[1].x === 3 && um.points[1].y === 4);
  const ue = figureMod.buildFigureExportModel(um, { cellId: "c9" });
  ok("导出散点使用轴单位 model.points(非 xRaw/typed)", eq(ue.scatter.points, [{ x: 1.5, y: 2 }, { x: 3, y: 4 }]), JSON.stringify(ue.scatter.points));
  ok("导出 scatter: visible/默认 legend/color/marker", ue.scatter.visible === true && ue.scatter.legend === "Observed" && ue.scatter.color === "#c0392b" && ue.scatter.marker === "o");
  ok("导出旧模型(无 R2.1): curves=[], 轴限来自 model", ue.cellId === "c9" && ue.curves.length === 0 && ue.xMin === 1.5 && ue.xMax === 3 && ue.yMin === 2 && ue.yMax === 4);

  // 混合 + meta
  const m = scatterMod.computeScatterModel(makeMixed(), {}, []);
  const refs = { obs: { kind: "table", key: "tab:lbl_obs", text: "表 1" }, fit: { kind: "chart", key: "fig:lbl_fit", text: "图 1" } };
  const ex = figureMod.buildFigureExportModel(m, {
    cellId: "c4", caption: '数据见 ref["obs"],曲线见 ref["fit"]', labelName: "fit", labelId: "lbl_fit", number: 1,
    refs, warnings: ["外层提醒"],
  });
  ok("导出: cellId/title/caption/labelName/labelId/number", ex.cellId === "c4" && ex.title === "y[t+1] 对 t" && ex.caption === '数据见 ref["obs"],曲线见 ref["fit"]' && ex.labelName === "fit" && ex.labelId === "lbl_fit" && ex.number === 1,
    JSON.stringify({ id: ex.cellId, t: ex.title, c: ex.caption }));
  ok("导出: 轴名/单位/轴限=model.xLo..yHi", ex.xLabel === "t" && ex.yLabel === "y[t+1]" && ex.xUnit === "s" && ex.yUnit === "m" && ex.xMin === m.xLo && ex.xMax === m.xHi && ex.yMin === m.yLo && ex.yMax === m.yHi);
  ok("导出散点: 3 点(轴单位坐标)", ex.scatter.visible === true && ex.scatter.points.length === 3 && ex.scatter.points[1].x === 2 && ex.scatter.points[1].y === 3.9);
  ok("导出曲线: 2 条(仅白名单字段,hidden=false,legend=name)", ex.curves.length === 2 && eq(Object.keys(ex.curves[0]), ["id", "name", "legend", "color", "style", "hidden", "segments"]) && ex.curves[0].id === "c4:curve:0" && ex.curves[0].name === "t^2" && ex.curves[0].legend === "t^2" && ex.curves[0].color === "#1f6feb" && ex.curves[0].style === "solid" && ex.curves[0].hidden === false,
    JSON.stringify(ex.curves[0]));
  ok("导出曲线: segments 为纯 {x,y} 数组的数组", Array.isArray(ex.curves[0].segments) && Array.isArray(ex.curves[0].segments[0]) && eq(ex.curves[0].segments[0][1], { x: 2, y: 4 }) && !("points" in ex.curves[0].segments[0]));
  ok("导出: refs 原样透传", eq(ex.refs, refs));
  ok("导出: warnings = model.warnings ∪ opts.warnings(当前模型无警告 → 仅外层)", eq(ex.warnings, ["外层提醒"]));
  ok("导出对象可 JSON 序列化且等于深拷贝", eq(JSON.parse(JSON.stringify(ex)), deep(ex)));
  ok("导出不修改 model", eq(m.curves[0].segments[0].points[0], { x: 0, y: 0 }) && m.curves[0].hidden === false);

  // 可选 meta 缺省时不写键
  const minimal = figureMod.buildFigureExportModel(m, { cellId: "c4" });
  ok("导出: caption/labelName/labelId/number/refs/warnings 缺省不写键", !("caption" in minimal) && !("labelName" in minimal) && !("labelId" in minimal) && !("number" in minimal) && !("refs" in minimal) && !("warnings" in minimal), JSON.stringify(Object.keys(minimal)));
  const filtered = figureMod.buildFigureExportModel(m, { cellId: "c4", caption: "   ", labelName: " ", labelId: "", number: NaN, warnings: ["  ", "w1"] });
  ok("导出: 空白 caption/label 省略;NaN number 省略;空白警告丢弃", !("caption" in filtered) && !("labelName" in filtered) && !("labelId" in filtered) && !("number" in filtered) && eq(filtered.warnings, ["w1"]));
  ok("导出: number=0 合法保留;refs={} 传入时保留", figureMod.buildFigureExportModel(m, { cellId: "c4", number: 0, refs: {} }).number === 0 && eq(figureMod.buildFigureExportModel(m, { cellId: "c4", refs: {} }).refs, {}));
  ok("导出: cellId 可从 model.cellId 回退", figureMod.buildFigureExportModel(Object.assign({}, m, { cellId: "c44" }), {}).cellId === "c44");

  // 散点样式 overrides
  const styled = scatterMod.computeScatterModel(makeMixed(), { legend: "  实测点  ", scatterColor: "#123456", scatterMarker: "triangle" }, []);
  const se = figureMod.buildFigureExportModel(styled, { cellId: "c4" });
  ok("散点样式 overrides: legend/color/marker", styled.scatterLegend === "实测点" && se.scatter.legend === "实测点" && se.scatter.color === "#123456" && se.scatter.marker === "triangle");
  ok("散点样式 overrides: 图例项同步", styled.legendEntries[0].label === "实测点" && styled.legendEntries[0].color === "#123456" && styled.legendEntries[0].marker === "triangle");
  const badStyle = scatterMod.computeScatterModel(makeMixed(), { scatterColor: "nope", scatterMarker: "weird" }, []);
  ok("非法散点样式回退默认(#c0392b/o)", badStyle.scatterColor === "#c0392b" && badStyle.scatterMarker === "o");

  // 覆盖后的导出:rename/color/style、hidden/removed 过滤
  const ov = scatterMod.computeScatterModel(makeMixed(), { layerOverrides: { "c4:curve:0": { name: "模型 A", color: "#059669", style: "dashed" }, "c4:curve:1": { hidden: true } } }, []);
  const oe = figureMod.buildFigureExportModel(ov, { cellId: "c4" });
  ok("导出: 仅可见曲线(隐藏曲线排除),legend/name 解析为覆盖名", oe.curves.length === 1 && oe.curves[0].id === "c4:curve:0" && oe.curves[0].name === "模型 A" && oe.curves[0].legend === "模型 A" && oe.curves[0].color === "#059669" && oe.curves[0].style === "dashed");
  ok("导出: 散点仍可见", oe.scatter.visible === true && oe.scatter.points.length === 3);

  // 轴限含 zoom/UI 覆盖
  const zoomChart = makeMixed({ autoXMin: -10, autoXMax: 10, autoYMin: -20, autoYMax: 20 });
  const zm = scatterMod.computeScatterModel(zoomChart, { xMin: -1, xMax: 9, zoom: 2 }, []);
  const ze = figureMod.buildFigureExportModel(zm, { cellId: "c4" });
  ok("导出: 轴限用预览轴限(含 UI 范围+zoom),不是 auto_*", ze.xMin === 1.5 && ze.xMax === 6.5 && ze.yMin === -10 && ze.yMax === 10, JSON.stringify([ze.xMin, ze.xMax, ze.yMin, ze.yMax]));

  // 导出 warnings 合并模型 warnings(去重)
  const warnModel = scatterMod.computeScatterModel(makeMixed({ curves: [] }), { layers: [{ id: "u_1", expr: "t^2" }] }, []);
  const we = figureMod.buildFigureExportModel(warnModel, { cellId: "c4", warnings: ["外层提醒", warnModel.warnings[0]] });
  ok("导出: warnings 合并模型 warning 与外层并去重", we.warnings.length === warnModel.warnings.length + 1 && we.warnings.includes("外层提醒") && we.warnings.includes(warnModel.warnings[0]), JSON.stringify(we.warnings));

  // 空段/NaN 段/单点段不进导出
  const messy = scatterMod.computeScatterModel(makeMixed({
    curves: [makeCurve({
      segments: [
        { points: [{ x: NaN, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 4 }] },
        { points: [{ x: 5, y: 5 }] },
        { points: [{ x: 0, y: 0 }, { x: Infinity, y: 1 }] },
        { points: [{ x: 0, y: 1 }, { x: 1, y: 1 }] },
      ],
    })],
  }), {}, []);
  const me = figureMod.buildFigureExportModel(messy, { cellId: "c4" });
  ok("导出: 段过滤(NaN 点剔除;单点段/全无效段丢弃)", messy.curves[0].segments.length === 2 && eq(messy.curves[0].segments[0].points, [{ x: 1, y: 2 }, { x: 2, y: 4 }]) && eq(messy.curves[0].segments[1].points, [{ x: 0, y: 1 }, { x: 1, y: 1 }]), JSON.stringify(messy.curves[0].segments));
  ok("导出: messy 曲线仍可导出 2 段", me.curves.length === 1 && me.curves[0].segments.length === 2 && allFinite(me));

  // plot 导出
  const pm = scatterMod.computeScatterModel(makePlot(), {}, []);
  const pe = figureMod.buildFigureExportModel(pm, { cellId: "c5", caption: "三角函数", labelName: "trig", labelId: "lbl_trig", number: 2 });
  ok("plot 导出: scatter.visible=false / points [] / 保留默认 legend", pe.scatter.visible === false && pe.scatter.points.length === 0 && pe.scatter.legend === "Observed" && pe.scatter.color === "#c0392b");
  ok("plot 导出: 2 条曲线 + 轴限 0..3.14 / -1..1 + caption/label/number", pe.curves.length === 2 && pe.xMin === 0 && pe.xMax === 3.14 && pe.yMin === -1 && pe.yMax === 1 && pe.caption === "三角函数" && pe.labelName === "trig" && pe.labelId === "lbl_trig" && pe.number === 2);
  ok("plot 导出: 曲线/段/图例名称", pe.curves[0].id === "c5:plot:0" && pe.curves[0].name === "sin[t]" && pe.curves[0].legend === "sin[t]" && pe.curves[1].id === "c5:plot:1" && pe.curves[1].segments.length === 1 && pe.curves[1].segments[0].length === 3);

  // exportableCurves 与 build 一致
  ok("exportableCurves 与导出 curves 一致", eq(figureMod.exportableCurves(ov), oe.curves));
  ok("sanitize 辅助: color/style/marker 白名单", figureMod.sanitizeColor("#ABCDEF", "#000000") === "#ABCDEF" && figureMod.sanitizeColor("red", "#000000") === "#000000" && figureMod.sanitizeStyle("dashed", "solid") === "dashed" && figureMod.sanitizeStyle("wavy", "dotted") === "dotted" && figureMod.sanitizeMarker("square", "o") === "square" && figureMod.sanitizeMarker("bad", "o") === "o");
}

/* ========================= [10] 非法数据防御 ========================= */

console.log("\n[10] 非法数据防御(不抛异常、无 NaN/Inf、无崩溃)");

{
  let threw = false;
  let m;
  try { m = scatterMod.computeScatterModel(null, null, null); } catch (e) { threw = true; }
  ok("compute(null,null,null) 不抛异常", !threw);
  ok("compute(null): 安全默认(manual, 0 点, 0..1)", m.mode === "manual" && m.chartKind === "scatter" && m.points.length === 0 && m.xLo === 0 && m.xHi === 1 && m.yLo === 0 && m.yHi === 1 && m.curves.length === 0 && m.domain === null && m.warnings.length === 0);
  ok("compute(数组/字符串/null ui) 不抛异常", (() => {
    try {
      const a = scatterMod.computeScatterModel([], "bad", {});
      const b = scatterMod.computeScatterModel("str", 5, "x");
      const c = scatterMod.computeScatterModel(42, [], []);
      return a && b && c && a.chartKind === "scatter" && c.points.length === 0;
    } catch (e) { return false; }
  })());

  // 非法 curves 条目/段/点
  const junk = {
    kind: "scatter", mode: "formula", title: "x", xLabel: "t", yLabel: "y", xUnit: "", yUnit: "",
    xExpr: "t", yExpr: "y", selection: "t in 1..2", source: "", skippedCount: 0, skippedReason: "", skipped: [],
    points: [{ key: "1", x: intV(1), y: intV(2), source: "1" }, { key: "bad", x: { kind: "string", value: "x" }, y: intV(2), source: "bad" }, null],
    chartKind: "curve", xParam: "t", domainLo: 1, domainHi: 2, domainUnit: "", domainText: "", canCurve: true, curveReason: "",
    curves: [
      null, 5, "str", [], {},
      { id: "", name: "无 id", segments: [{ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] },
      { id: "ok:1", name: 42, expr: 7, color: "red", style: "wavy", segments: [{ points: [{ x: "a", y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }, { x: 3, y: 4 }] }], state: "weird", domainLo: "x", domainHi: Infinity, breaks: [1, " ", "断线"] },
      { id: "ok:2", segments: "not-array", state: "invalid", reason: 7, breaks: "x" },
      { id: "ok:1", name: "重复 id", segments: [{ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] },
      { id: "u_9", segments: [{ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }] },
    ],
    autoXMin: "bad", autoXMax: {}, autoYMin: undefined, autoYMax: Infinity,
  };
  let mj;
  try { mj = scatterMod.computeScatterModel(junk, { layers: "bad", layerOverrides: [], legend: 5 }, []); } catch (e) { threw = true; mj = null; }
  ok("非法 curves/layers/overrides: 不抛异常", !threw);
  ok("非法 curves: 只保留有 id 且去重的有效条目(ok:1, ok:2)", mj.curves.map((c) => c.id).join(",") === "ok:1,ok:2", JSON.stringify(mj.curves.map((c) => c.id)));
  ok("非法 curves: 点过滤(NaN/非数)后保留 >=2 有限点段", eq(mj.curves[0].segments, [{ points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }]), JSON.stringify(mj.curves[0].segments));
  ok("非法 curves: 缺失状态按段推断(有段→ok);name/expr/legend 回退 id", mj.curves[0].state === "ok" && mj.curves[0].name === "ok:1" && mj.curves[0].legend === "ok:1");
  ok("非法 curves: 颜色/线型回退;breaks 只留非空字符串;sampleCount 回退点数", mj.curves[0].color === "#1f6feb" && mj.curves[0].style === "solid" && eq(mj.curves[0].breaks, ["1", "断线"]) && mj.curves[0].sampleCount === 2, JSON.stringify(mj.curves[0]));
  ok("非法 curves: 无段+invalid → 保留且含原因字符串;空 breaks", mj.curves[1].state === "invalid" && mj.curves[1].segments.length === 0 && eq(mj.curves[1].breaks, []) && mj.curves[1].sampleCount === 0 && mj.curves[1].unit === "");
  ok("非法 curves: 所有数值有限,无 NaN/Infinity", allFinite(mj), "non-finite found");
  ok("非法 auto_* 字段被忽略(x 仍走 fallback 1..3?)", mj.auto.xMin !== null && mj.auto.xMax !== null && isFinite(mj.auto.xMin) && isFinite(mj.auto.xMax));
  ok("非法数据: 模型可 JSON 序列化", (() => { try { JSON.parse(JSON.stringify(mj)); return true; } catch (e) { return false; } })());
  ok("非法 ui.layers(字符串)/layerOverrides(数组) 被忽略", Array.isArray(mj.layersPaused) && mj.layersPaused.length === 0);

  // ui.mode 非法 → 由 data 决定;ui.mode="plot" 对 scatter 数据不生效
  ok("ui.mode 非法字符串被忽略", scatterMod.computeScatterModel(makeOldFormula(), { mode: "bogus" }, []).mode === "formula");
  ok("ui.mode='plot' 对 scatter 数据不生效(仍按 data mode)", scatterMod.computeScatterModel(makeOldFormula(), { mode: "plot" }, []).mode === "formula");
  ok("ui.mode='plot' + chartKind=plot → plot", scatterMod.computeScatterModel(makePlot(), { mode: "plot" }, []).mode === "plot");
  ok("未知 chartKind 回退 scatter", scatterMod.computeScatterModel(makeOldFormula({ chartKind: "weird" }), {}, []).chartKind === "scatter");
  ok("canCurve 字符串 'true' 不算 true", scatterMod.computeScatterModel(makeMixed({ curves: [], canCurve: "true" }), {}, []).canCurve === false);
  ok("data.curves 非数组 → 空曲线", scatterMod.computeScatterModel(makeMixed({ curves: { a: 1 } }), {}, []).curves.length === 0);
  ok("data.points 含非数值/空项时仅跳过坏点", mj.points.length === 1 && mj.points[0].x === 1);

  // normalize 对怪类型不崩
  ok("normalizeScatterUI(数组/函数/数字) 不崩", (() => {
    try { return eq(Object.keys(scatterMod.normalizeScatterUI([1])), ["mode", "title", "xMin", "xMax", "yMin", "yMax", "zoom", "points", "manualSource", "table"]) && scatterMod.normalizeScatterUISettings(null) && Object.keys(scatterMod.normalizeScatterUISettings("x")).length === 0; } catch (e) { return false; }
  })());
  ok("normalize: layerOverrides 数组/字符串不崩", eq(scatterMod.normalizeScatterUI({ layerOverrides: [] }).layerOverrides || {}, {}) && eq(scatterMod.normalizeScatterUI({ layers: "x" }).layers || [], []));
  ok("buildFigureExportModel(null) 不崩并给默认", (() => {
    try {
      const e = figureMod.buildFigureExportModel(null, null);
      return e.cellId === "" && e.xMin === 0 && e.xMax === 1 && e.scatter.visible === false && e.curves.length === 0 && e.scatter.legend === "Observed";
    } catch (err) { return false; }
  })());
}

console.log(`\n[r2.1-figure-modules] passed ${passed}, failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
