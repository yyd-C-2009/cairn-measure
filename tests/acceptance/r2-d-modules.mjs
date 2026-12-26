// R2-D 前端纯模块单元测试(Node,无浏览器):r2-table.mjs / r2-scatter.mjs
// 运行:node tests/acceptance/r2-d-modules.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const tableMod = await import("file://" + path.join(root, "web", "js", "r2-table.mjs").replace(/\\/g, "/"));
const scatterMod = await import("file://" + path.join(root, "web", "js", "r2-scatter.mjs").replace(/\\/g, "/"));

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed += 1; console.log("  PASS " + name); }
  else { failed += 1; console.error("  FAIL " + name + (detail === undefined ? "" : " — " + detail)); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ========================= fixtures(与内核 builtin.mbt 的 VTable/VChart JSON 同形) ========================= */

const intV = (s) => ({ kind: "int", value: String(s) });
const realV = (n) => ({ kind: "real", value: n });
const measV = (v, u, unit) => ({ kind: "measure", value: v, uncertainty: u, unit: unit || "" });
const okCell = (value) => ({ state: "valid", value });
const missCell = (reason) => ({ state: "missing", reason: reason || "缺测(_)" });
const unselCell = (value, reason) => ({ state: "unselected", value, reason: reason || "未满足约束: x[n] < 100" });

const table = {
  kind: "table",
  id: "c_t",
  domain: "n",
  title: "",
  source: "table[...]",
  rowKeys: ["1", "2", "3", "4"],
  rowCount: 4,
  columns: [
    { key: "n", name: "n", source: "n", constraint: "", unit: "", hidden: false, title: "", format: "auto", align: "right", cells: [okCell(intV(1)), okCell(intV(2)), okCell(intV(3)), okCell(intV(4))] },
    { key: "c1", name: "x[n]", source: "x[n]", constraint: "x[n] < 100", unit: "", hidden: false, title: "位置 & % _ # { } ~ ^ \\", format: "auto", align: "auto", cells: [okCell(intV(10)), okCell(intV(20)), unselCell(intV(30), "未满足约束: x[n] < 100"), okCell(intV(40))] },
    { key: "c2", name: "y[n]", source: "y[n]", constraint: "", unit: "m", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(measV(2.417, 0.037, "m")), missCell(), okCell(measV(4.0, 0.1, "m")), okCell(measV(6.0, 0.2, "m"))] },
    { key: "h", name: "隐藏列", source: "n*1000", constraint: "", unit: "", hidden: true, title: "", format: "auto", align: "right", cells: [okCell(intV(1000)), okCell(intV(2000)), okCell(intV(3000)), okCell(intV(4000))] },
  ],
};

/* ========================= r2-table 纯函数 ========================= */

// --- normalizeTableUI / 可见列 ---
{
  const ui = tableMod.normalizeTableUI({
    title: "我的表",
    columns: {
      n: { hidden: true, title: "  ", format: "auto", bogus: 1 },
      c1: { title: "位置", format: "fixed:2", align: "center" },
      c2: { hidden: false, format: "sig:3" },
      h: { hidden: true },
    },
  });
  ok("normalizeTableUI 只保留已知字段", eq(Object.keys(ui.columns.n), ["hidden"]), JSON.stringify(ui.columns));
  ok("normalizeTableUI: title 空白不保留", !("title" in ui.columns.n));
  ok("normalizeTableUI: c1 title/format/align", ui.columns.c1.title === "位置" && ui.columns.c1.format === "fixed:2" && ui.columns.c1.align === "center");
  ok("normalizeTableUI: 空 title 保留", ui.title === "我的表");
  // 可见列:内置 hidden 列 h + UI 隐藏 n + h
  const ui2 = tableMod.normalizeTableUI({ columns: { n: { hidden: true } } });
  const vis = tableMod.visibleTableColumns(table, ui2);
  ok("隐藏列整列不渲染(内置 hidden + UI hidden)", eq(vis.map((x) => x.col.key), ["c1", "c2"]), JSON.stringify(vis.map((x) => x.col.key)));
  ok("隐藏列不改变行键数量", table.rowKeys.length === 4);
  ok("hiddenColumnCount = 2", tableMod.hiddenColumnCount(table, ui2) === 2);
  // 自动标题
  ok("displayColumnTitle: 自定义标题优先", tableMod.displayColumnTitle(tableMod.normalizeTableUI({ columns: { c1: { title: "位置 x" } } }), table.columns[1]) === "位置 x");
  ok("displayColumnTitle: 列自带 title 优先于 name", tableMod.displayColumnTitle(tableMod.normalizeTableUI(null), table.columns[1]) === table.columns[1].title);
  ok("displayColumnTitle: 默认 alias 列名", tableMod.displayColumnTitle(tableMod.normalizeTableUI(null), table.columns[2]) === "y[n]");
}

// --- 纯格式化 ---
{
  const eff = { uncertaintyDigits: 2, notation: "auto" };
  const eff3 = { uncertaintyDigits: 3, notation: "plain" };
  ok("int 单元格", tableMod.formatCellValue(intV(12), "auto", eff) === "12");
  ok("real 自动: 1.5 → 1.5", tableMod.formatCellValue(realV(1.5), "auto", eff) === "1.5");
  ok("real fixed:2", tableMod.formatCellValue(realV(2.4171), "fixed:2", eff) === "2.42");
  ok("real sig:3", tableMod.formatCellValue(realV(1234.5), "sig:3", eff) === "1230");
  ok("real sci", /2\.4171×10\^0/.test(tableMod.formatCellValue(realV(2.4171), "sci", eff)), tableMod.formatCellValue(realV(2.4171), "sci", eff));
  ok("measure 自动 2 位误差", tableMod.formatCellValue(measV(2.417, 0.037, "m"), "auto", eff) === "(2.417 ± 0.037) m");
  ok("measure 自动 3 位误差(保留 3 位有效数字:0.0370)", tableMod.formatCellValue(measV(2.417, 0.037, "m"), "auto", eff3) === "(2.4170 ± 0.0370) m", tableMod.formatCellValue(measV(2.417, 0.037, "m"), "auto", eff3));
  ok("measure 3 位误差 0.0373", tableMod.formatCellValue(measV(2.4171, 0.0373, "g/cm^3"), "auto", { uncertaintyDigits: 3, notation: "auto" }) === "(2.4171 ± 0.0373) g/cm^3", tableMod.formatCellValue(measV(2.4171, 0.0373, "g/cm^3"), "auto", { uncertaintyDigits: 3, notation: "auto" }));
  ok("measure fixed:2", tableMod.formatCellValue(measV(2.417, 0.037, "m"), "fixed:2", eff) === "(2.42 ± 0.04) m");
  ok("measure 无误差", tableMod.formatCellValue(measV(3.5, 0, "s"), "auto", eff) === "3.5 s");
  ok("bool", tableMod.formatCellValue({ kind: "bool", value: true }, "auto", eff) === "true");
  // 单元格四态
  const col = table.columns[1];
  const ui = tableMod.normalizeTableUI(null);
  const valid = tableMod.formatTableCell(col.cells[0], col, ui, eff);
  ok("valid 单元格文本", valid.state === "valid" && valid.text === "10");
  const miss = tableMod.formatTableCell(table.columns[2].cells[1], table.columns[2], ui, eff);
  ok("missing → 文本 '—' 且不带数值", miss.state === "missing" && miss.text === "—" && miss.valueText === "" && miss.aria === "缺测", JSON.stringify(miss));
  const unsel = tableMod.formatTableCell(col.cells[2], col, ui, eff);
  ok("unselected 保留原值并带 ⊘ 符号", unsel.state === "unselected" && unsel.text === "30 ⊘" && unsel.valueText === "30", JSON.stringify(unsel));
  ok("unselected 标题含原因(不只靠颜色)", unsel.title.includes("未选中") && unsel.title.includes("x[n] < 100"), unsel.title);
  const counts = tableMod.tableStateCounts(table, ui);
  ok("状态计数(含内置隐藏列)", counts.hidden === 4 && counts.unselected === 1 && counts.missing === 1 && counts.valid === 10, JSON.stringify(counts));
}

// --- LaTeX 选项 ---
{
  const ui = tableMod.normalizeTableUI({
    title: "表",
    columns: {
      n: { hidden: true },
      c1: { title: "位置 x", format: "fixed:2", align: "center" },
      c2: { hidden: true },
    },
  });
  const opts = tableMod.buildTableLatexOptions(ui, table, { uncertaintyDigits: 3, notation: "sci" });
  ok("options.hidden 含 n/c2 与内核 hidden 列 h", eq(opts.hidden.slice().sort(), ["c2", "h", "n"]), JSON.stringify(opts.hidden));
  ok("options.titles 带自定义标题", opts.titles.c1 === "位置 x");
  ok("options.formats/align 透传", opts.formats.c1 === "fixed:2" && opts.align.c1 === "center");
  ok("options 误差/记数法来自显示设置", opts.uncertaintyDigits === 3 && opts.notation === "sci");
  ok("默认 options: 只带内核 hidden 列 h", eq(tableMod.buildTableLatexOptions(tableMod.normalizeTableUI(null), table, { uncertaintyDigits: 2, notation: "auto" }).hidden, ["h"]));
  const req = tableMod.buildTableLatexRequest([{ id: "a", source: "x = 1" }, { id: "c_t", source: "table[...]" }], "c_t", ui, table, { uncertaintyDigits: 2, notation: "auto" });
  ok("table_latex 请求形状", req.op === "table_latex" && req.language === "0.1" && req.tableId === "c_t" && eq(req.cells, [{ id: "a", source: "x = 1" }, { id: "c_t", source: "table[...]" }]) && req.options.hidden.length === 3);
}

// --- settings 规范化 ---
{
  const all = tableMod.normalizeTableUISettings({ c_t: { columns: { n: { hidden: true } } }, empty: { columns: {} }, bogus: 5 });
  ok("tableUI settings 只保留有效表", eq(Object.keys(all), ["c_t"]));
  ok("tableUIFor 无设置返回空 UI", eq(tableMod.tableUIFor({}, "none"), { title: "", columns: {} }));
  ok("tableUIFor 读取规范化", tableMod.tableUIFor({ tableUI: { c_t: { columns: { n: { hidden: true } } } } }, "c_t").columns.n.hidden === true);
}

/* ========================= r2-scatter 纯函数 ========================= */

const eff = { uncertaintyDigits: 2, notation: "auto" };

// --- 公式模式模型 ---
const formulaChart = {
  kind: "scatter",
  mode: "formula",
  title: "y[n] 对 x[n]",
  xLabel: "x[n]", yLabel: "y[n]", xUnit: "m", yUnit: "s",
  xExpr: "x[n]", yExpr: "y[n]", selection: "n in 1..12",
  source: "n in 1..12",
  skippedCount: 1, skippedReason: "n=4:y 缺测", skipped: ["n=4:y 缺测"],
  points: [
    { key: "1", x: measV(1, 0, "m"), y: measV(2, 0, "s"), source: "1" },
    { key: "2", x: measV(300, 0, "cm"), y: measV(4000, 0, "ms"), source: "2" },
  ],
  xMin: 1, xMax: 3, yMin: 2, yMax: 4,
};
{
  const m = scatterMod.computeScatterModel(formulaChart, {}, []);
  ok("公式模型: mode formula", m.mode === "formula");
  ok("公式模型: 2 个点", m.points.length === 2);
  ok("公式模型: 轴单位来自核心", m.xUnit === "m" && m.yUnit === "s");
  ok("公式模型: 点坐标换算到首点单位(300cm→3m, 4000ms→4s)", Math.abs(m.points[1].x - 3) < 1e-9 && Math.abs(m.points[1].y - 4) < 1e-9, JSON.stringify(m.points));
  ok("公式模型: 自动范围 1..3 / 2..4", m.xLo === 1 && m.xHi === 3 && m.yLo === 2 && m.yHi === 4, JSON.stringify([m.xLo, m.xHi, m.yLo, m.yHi]));
  ok("公式模型: 跳过计数/原因保留", m.skippedCount === 1 && m.skipped[0].includes("y 缺测"));
  ok("公式模型: 自动标题", m.title === "y[n] 对 x[n]");
  ok("公式模型: 轴名", m.xLabel === "x[n]" && m.yLabel === "y[n]");
  // 自定义标题/范围/缩放
  const m2 = scatterMod.computeScatterModel(formulaChart, { title: "我的图", xMin: 0, xMax: 10, zoom: 2 }, []);
  ok("自定义标题覆盖自动标题", m2.title === "我的图");
  ok("自定义范围后缩放 2x(以中心 5 收缩)", m2.xLo === 2.5 && m2.xHi === 7.5, JSON.stringify([m2.xLo, m2.xHi]));
  ok("缩放同时作用于 Y 轴(2..4 → 2.5..3.5)", m2.yLo === 2.5 && m2.yHi === 3.5, JSON.stringify([m2.yLo, m2.yHi]));
  // 无效范围回退 + 警告
  const m3 = scatterMod.computeScatterModel(formulaChart, { xMin: 5, xMax: 1 }, []);
  ok("无效范围回退自动并给出警告", m3.xLo === 1 && m3.xHi === 3 && m3.rangeError.length > 0, m3.rangeError);
  // 手动点持久化覆盖源点
  const m4 = scatterMod.computeScatterModel(formulaChart, { mode: "manual", points: [{ x: 7, y: 8 }] }, []);
  ok("ui.mode 覆盖为 manual 时使用 ui.points", m4.mode === "manual" && m4.points.length === 1 && m4.points[0].x === 7);
}

// --- 手动模型: 源初始化 / 持久化 / 缩放后点击坐标 ---
const manualChart = {
  kind: "scatter", mode: "manual", title: "", xLabel: "x", yLabel: "y", xUnit: "", yUnit: "",
  xExpr: "", yExpr: "", selection: "", source: "scatter[{{1, 2}, {2, 4}, {3, 9}}]",
  skippedCount: 0, skippedReason: "", skipped: [],
  points: [
    { key: "p1", x: intV(1), y: intV(2), source: "manual" },
    { key: "p2", x: intV(2), y: intV(4), source: "manual" },
    { key: "p3", x: intV(3), y: intV(9), source: "manual" },
  ],
  xMin: 1, xMax: 3, yMin: 2, yMax: 9,
};
{
  const m = scatterMod.computeScatterModel(manualChart, {}, []);
  ok("手动模型: 从 scatter[{{...}}] 初始化 3 点", m.mode === "manual" && m.points.length === 3 && m.manualReset === true);
  ok("手动模型: 坐标 (1,2)..(3,9)", m.points[0].x === 1 && m.points[0].y === 2 && m.points[2].x === 3 && m.points[2].y === 9);
  ok("手动模型: 自动范围 1..3 / 2..9", m.xLo === 1 && m.xHi === 3 && m.yLo === 2 && m.yHi === 9);
  ok("手动模型: manualPoints 供持久化", eq(m.manualPoints, [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 9 }]));
  // 持久化点 + 同 source → 用持久化点,不重置
  const m2 = scatterMod.computeScatterModel(manualChart, { points: [{ x: 2, y: 3 }, { x: 4.5, y: 6.25 }], manualSource: manualChart.source }, []);
  ok("持久化点覆盖源初始化(源文未变)", m2.points.length === 2 && m2.points[1].x === 4.5 && m2.points[1].y === 6.25 && m2.manualReset === false, JSON.stringify(m2.points));
  // 缩放后的像素 ↔ 数据坐标:点击/拖动换算与缩放前同一数据坐标
  const zoomed = scatterMod.computeScatterModel(manualChart, { points: [{ x: 2, y: 4 }], zoom: 2 }, []);
  ok("zoom 2x: 范围中心不变、跨度减半", Math.abs((zoomed.xLo + zoomed.xHi) / 2 - 2) < 1e-9 && Math.abs(zoomed.xHi - zoomed.xLo - 1) < 1e-9, JSON.stringify([zoomed.xLo, zoomed.xHi]));
  const pos = scatterMod.dataToPixel(zoomed, 2.25, 4.5);
  const back = scatterMod.pixelToData(zoomed, pos.px, pos.py);
  ok("dataToPixel/pixelToData 往返(缩放后)", Math.abs(back.x - 2.25) < 1e-9 && Math.abs(back.y - 4.5) < 1e-9, JSON.stringify(back));
  const p0 = scatterMod.pixelToData(zoomed, scatterMod.SCATTER_PAD.l, scatterMod.SCATTER_PAD.t);
  ok("缩放后画布左上角 = (xLo,yHi)", Math.abs(p0.x - zoomed.xLo) < 1e-9 && Math.abs(p0.y - zoomed.yHi) < 1e-9);
  const step = scatterMod.pixelToData(zoomed, scatterMod.SCATTER_PAD.l + 100, scatterMod.SCATTER_PAD.t + 50);
  ok("缩放后画布位移按缩放后的数据跨度换算", step.x > zoomed.xLo && step.x < zoomed.xHi && step.y < zoomed.yHi && step.y > zoomed.yLo);
  ok("roundCoord 4 位小数", scatterMod.roundCoord(3.14159265) === 3.1416);
}

// --- 表格数据源 ---
// table 行:1 正常,2 y 缺测,3 x 未选中,4 正常
const tableForChart = {
  kind: "table", domain: "n", rowKeys: ["1", "2", "3", "4"], title: "", source: "",
  columns: [
    { key: "n", name: "n", source: "n", constraint: "", unit: "", hidden: false, title: "", format: "auto", align: "right", cells: [okCell(intV(1)), okCell(intV(2)), okCell(intV(3)), okCell(intV(4))] },
    { key: "c1", name: "x[n]", source: "x[n]", constraint: "x[n] < 100", unit: "", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(intV(10)), okCell(intV(20)), unselCell(intV(30), "未满足约束: x[n] < 100"), okCell(intV(40))] },
    { key: "c2", name: "y[n]", source: "y[n]", constraint: "", unit: "m", hidden: false, title: "", format: "auto", align: "auto", cells: [okCell(measV(2.0, 0.1, "m")), missCell(), okCell(measV(4.0, 0.1, "m")), okCell(measV(6.0, 0.2, "m"))] },
  ],
};
{
  const ext = scatterMod.extractTablePoints(tableForChart, { tableId: "c_t", xCol: "c1", yCol: "c2", rows: null });
  ok("表格源: 4 行中 2 点有效", ext.points.length === 2 && ext.totalRows === 4 && ext.selectedRows === 4, JSON.stringify(ext));
  ok("表格源: 有效点 key 为 1 与 4", ext.points.map((p) => p.key).join(",") === "1,4");
  ok("表格源: 跳过 2 行(缺测/未选中)", ext.skipped.length === 2 && ext.skipped[0].includes("行 2") && ext.skipped[0].includes("缺测") && ext.skipped[1].includes("行 3") && ext.skipped[1].includes("未选中"), JSON.stringify(ext.skipped));
  ok("表格源: 轴名/单位来自列", ext.xLabel === "x[n]" && ext.yLabel === "y[n]" && ext.xUnit === "" && ext.yUnit === "m");
  ok("表格源: 坐标值", ext.points[0].x === 10 && ext.points[0].y === 2 && ext.points[1].x === 40 && ext.points[1].y === 6, JSON.stringify(ext.points));
  // 所选行:只选 2,3 → 2 行均跳过;选 1,4 → 2 点
  const ext2 = scatterMod.extractTablePoints(tableForChart, { tableId: "c_t", xCol: "c1", yCol: "c2", rows: ["1", "4"] });
  ok("表格源: 所选行 1,4 → 2 点、0 跳过", ext2.points.length === 2 && ext2.skipped.length === 0 && ext2.selectedRows === 2);
  const ext3 = scatterMod.extractTablePoints(tableForChart, { tableId: "c_t", xCol: "c1", yCol: "c2", rows: ["2", "3"] });
  ok("表格源: 所选行 2,3 → 0 点、2 跳过", ext3.points.length === 0 && ext3.skipped.length === 2 && ext3.selectedRows === 2);
  // 隐藏列仍可作数据源:hidden=true 的列状态 valid 不影响
  const tHidden = JSON.parse(JSON.stringify(tableForChart));
  tHidden.columns[2].hidden = true;
  const ext4 = scatterMod.extractTablePoints(tHidden, { tableId: "c_t", xCol: "c1", yCol: "c2", rows: null });
  ok("表格源: 隐藏列仍可参与计算", ext4.points.length === 2 && ext4.points[0].y === 2);
  // 模型
  const m = scatterMod.computeScatterModel({ mode: "manual", points: [], skipped: [] }, { mode: "table", table: { tableId: "c_t", xCol: "c1", yCol: "c2", rows: null } }, [{ cellId: "c_t", data: tableForChart }]);
  ok("表格模型: mode table", m.mode === "table" && m.points.length === 2 && m.skippedCount === 2, JSON.stringify({ p: m.points.length, s: m.skippedCount }));
  ok("表格模型: 自动范围 10..40 / 2..6", m.xLo === 10 && m.xHi === 40 && m.yLo === 2 && m.yHi === 6, JSON.stringify([m.xLo, m.xHi, m.yLo, m.yHi]));
  ok("表格模型: 轴标签/单位", m.xLabel === "x[n]" && m.yLabel === "y[n]" && m.yUnit === "m");
  ok("表格模型: 自动标题含表格 id", m.title.includes("表格 c_t"));
  // 表格不见了 → 明确错误
  const mNo = scatterMod.computeScatterModel({ mode: "manual", points: [], skipped: [] }, { mode: "table", table: { tableId: "gone", xCol: "", yCol: "", rows: null } }, []);
  ok("表格模型: 无可用表格 → 明确错误", mNo.error.includes("没有可用的表格结果"));
  // 未配置表格 → 自动选第一个表格
  const mDef = scatterMod.computeScatterModel({ mode: "manual", points: [], skipped: [] }, { mode: "table" }, [{ cellId: "c_t", data: tableForChart }]);
  ok("表格模型: 未配置时自动选第一个表格与默认两列", mDef.table && mDef.table.tableId === "c_t" && mDef.table.xCol === "c1" && mDef.table.yCol === "c2", JSON.stringify(mDef.table));
}

// --- 粘贴解析 / 刻度 ---
{
  const p = scatterMod.parsePastedCoords("1, 2\n(3, 4)\n5\t6\n# 注释\n\n7;8\nbad\n1,nan");
  ok("粘贴解析: 4 个有效点", p.points.length === 4, JSON.stringify(p.points));
  ok("粘贴解析: 2 行错误", p.errors.length === 2, JSON.stringify(p.errors));
  ok("粘贴解析: 坐标值", eq(p.points[1], { x: 3, y: 4 }) && eq(p.points[3], { x: 7, y: 8 }));
  const ticks = scatterMod.axisTicks(0, 10, 5);
  ok("刻度: 覆盖范围、标签非空", ticks.length >= 3 && ticks[0].value >= 0 && ticks[ticks.length - 1].value <= 10 && ticks.every((t) => t.label !== ""));
  const z = scatterMod.axisTicks(-1, 1, 4);
  ok("刻度: 负范围包含 0", z.some((t) => t.value === 0));
  ok("unitFactor: m/cm/ms", scatterMod.unitFactor("m") === 1 && scatterMod.unitFactor("cm") === 0.01 && scatterMod.unitFactor("ms") === 0.001);
  ok("unitFactor: g/cm^3 = 1000", Math.abs(scatterMod.unitFactor("g/cm^3") - 1000) < 1e-9);
  ok("toAxisCoord: 300 cm → 3 m", Math.abs(scatterMod.toAxisCoord(measV(300, 0, "cm"), "m") - 3) < 1e-9);
  ok("coordText: 带单位与误差", scatterMod.coordText(measV(2.4, 0.1, "m")) === "(2.4 ± 0.1) m");
  ok("normalizeScatterUI: 只保留合法字段", eq(Object.keys(scatterMod.normalizeScatterUI({ mode: "table", table: { tableId: "x", rows: [1, 2], junk: 1 }, bogus: 3, zoom: 999 })), ["mode", "title", "xMin", "xMax", "yMin", "yMax", "zoom", "points", "manualSource", "table"]));
  ok("normalizeScatterUI: zoom 越界回退 1", scatterMod.normalizeScatterUI({ zoom: 999 }).zoom === 1);
  ok("normalizeScatterUI: 表格 rows 字符串化", eq(scatterMod.normalizeScatterUI({ table: { tableId: "x", rows: [1, 2] } }).table.rows, ["1", "2"]));
  const st = scatterMod.normalizeScatterUISettings({ a: { mode: "manual", points: [{ x: 1, y: 2 }] }, b: {} });
  ok("scatterUI settings 只留有效项", eq(Object.keys(st), ["a"]));
  // 只设 xMax / 只设 zoom 的条目不能丢(回归:曾只判断 xMin/yMin)
  const st2 = scatterMod.normalizeScatterUISettings({ c: { xMax: 20 }, d: { zoom: 2 } });
  ok("scatterUI settings 保留只设 xMax / 只缩放 的条目", st2.c && st2.c.xMax === 20 && st2.d && st2.d.zoom === 2, JSON.stringify(st2));
  // extractTablePoints.xKey/yKey 为真实列键(供默认列回写 UI)
  const kt = scatterMod.extractTablePoints(tableForChart, { tableId: "c_t", xCol: "", yCol: "", rows: null });
  ok("extractTablePoints 返回解析后的真实列键 c1/c2(默认两列)", kt.xKey === "c1" && kt.yKey === "c2" && kt.points.length === 2, JSON.stringify({ x: kt.xKey, y: kt.yKey }));
  const kt2 = scatterMod.extractTablePoints(tableForChart, { tableId: "c_t", xCol: "c2", yCol: "c1", rows: null });
  ok("extractTablePoints 尊重显式列配置(c2 为 x,c1 为 y)", kt2.xKey === "c2" && kt2.yKey === "c1" && kt2.points[0].x === 2 && kt2.points[0].y === 10, JSON.stringify(kt2.points[0]));
}

console.log(`\n[r2-d-modules] passed ${passed}, failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
