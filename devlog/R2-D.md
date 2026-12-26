# R2-D 开发记录 · 表格环境、LaTeX 与两种散点图

- 分支:`r2/d-table-chart`(从 lead 接口提交 `7afbad8` 分出)
- worktree:`C:\workspace\Projects\Cairn Measure\.r2-worktrees\d`
- 所有权:`src/core/r2_tables.mbt`、`src/core/r2_table_types.mbt`、`src/core/builtin.mbt`、
  `src/core/protocol.mbt`、`src/core/tests_r2_tables.mbt`、`web/js/r2-table.mjs`、
  `web/js/r2-scatter.mjs`、`web/js/page.mjs`(仅表/图集成)、`web/css/style.css`(仅表/图样式)、
  `tests/acceptance/r2-d-*.mjs`、`devlog/r2-d-shots/*`、本文件。
- 未改:`interp.mbt`、`parser.mbt`、`ast.mbt`、`value.mbt`、B/C 文件、`store.mjs`、`worker.mjs`。

## 0. 交付状态一览(正式集成分支 `0c14ba7`/`068d902` 上实跑)

| 项 | 状态 |
|---|---|
| 表格核心求值与四态 | ✅ 已实现 + MoonBit 单测全部真实执行通过(无 SKIP) |
| 表格 LaTeX 纯函数 + 协议 op `table_latex` | ✅ 已实现 + 单测/协议/真实页面复制下载通过 |
| 散点核心(手动/公式/表格 key 对齐/量纲/跳过) | ✅ 已实现 + 单测/真实内核通过 |
| 前端表格组件(显隐/标题/格式/四态/LaTeX 按钮) | ✅ 真实 Chrome 组件层 + 真实内核端到端通过 |
| 前端散点组件(手动/公式/表格源/导出/持久化) | ✅ 真实 Chrome 组件层 + 真实内核端到端通过 |
| 真实内核 §6/§7 示例(12 行/11-10-4 点/跳过计数) | ✅ 正式集成分支实跑通过(见 §6) |
| 演示任务 `devlog/r2-d-demo.cmeasure` | ✅ 通过隐藏 input 导入并逐项验收(14 格/2 表/5 种散点) |
| MoonBit 全包 | ✅ `moon test --target-dir target/r2-d`: **198 passed, 0 failed**;`moon check`: 0 errors |
| D Node 纯模块 | ✅ `r2-d-modules.mjs` 88/88 |
| D 真实 Chrome | ✅ `r2-d-browser.mjs` **126 passed, 0 failed, 0 skipped** |
| 旧回归 | ✅ lead-acceptance 48/48;e2e-run 37 + e2e-store 23;browser-smoke 12/12 |

集成过程:`main` 依次合入 A(`ca2ac27`/`b5be927`)→ B(`ad40dd4` + EArrow 修复 `0c14ba7`)→
C+lead 接线(`068d902`);本分支 `r2/d-table-chart` 合并 main 的提交为 `6b109e7`、`bc9bcc6`、
`ec1a088`,并在 `ec1a088` 上完成下面的全部正式重跑(没有用 scratch 结果代替)。
集成期发现并已解决:① A 的 `EArrow` 需要在 D 的 `r2_expr_text`/`r2_expr_uses_name` 补分支
(已在 `44b1e9e`);② B 的 `r2_parse_pred` 需认 `EArrow`(已由 B 在 `0c14ba7` 补);③ A 的
`tests_r2_lang.mbt` 两条 table/scatter 测试因 D 已实装而从 stub 分支转为真求值,原来的单格
`r_run1` 缺 x/y 定义 → 按 lead 授权**只改测试上下文**(`7fae7e1`:改用 `r_run_lines` 补 x/y 数组并
断言 VTable 12 行 / VChart 11 点);④ VChart JSON 是 camelCase `xExpr/yExpr`,前端公式字段
预填最初读 snake_case 为空(已在 `7fae7e1` 修复并加断言);⑤ 示例表格是定义域 + 3 输入列 =
**4 列**(非 5);A 的调用语法要求至少 1 实参,故 UI/演示用 `scatter[{}]` 作空手动图初始化
(核心 `r2_eval_scatter` 仍直接支持 0 参,仅 AST 直调可见);⑥ 表/图 cell 改为整行上下布局,
并对表/图 cell 让悬浮插入条始终占位,避免聚焦导致布局下移 38px 使画布点击/勾选行坐标错位
(真实 Chrome 回归发现并修复,见 `7c110e6`)。

## 1. 核心设计

### 1.1 表格 `table[...]`(r2_tables.mbt)

`r2_eval_table(ctx, node, span, scope)` 消费 A 的 `TableNode`(绝对行号/列号、列 key `c1`…、
`domain_text` 仅首行、`source`/`constraint` 分离、`raw` 完整源文):

1. **定义域**:`r2_parse_domain_text` 解析 `变量 in 集合`(仅顶层 `in`,括号/花括号内不算)。
   集合支持:范围 `1..12`、花括号 `{0.1,0.2,0.5}`、数组变量(`VArray`)、迭代器(`VIter`,
   包括已定义 `it = n in 1..12` 后写 `n in it`)、筛选/区间结果、以及 `VTable`(表格作为选集)。
   每个定义域行有:`key`(稳定唯一)、`value`(绑定给迭代变量的原值)、`position`、`row_index`。
2. **行键**:范围 = `"1".."n"`;字面量数组 = 值文本,重复值追加 `#位置`(1 起)但绑定原值
   (如 `t in {1,1,2}` → keys `1#1,1#2,2`、值仍 1,1,2);`VArray`/`VIter` 直接采用 B 的
   `row_keys`/`item.key`(B 已确认:范围与字面量 keys 为 `"1".."n"`,筛选/索引保留原 keys);
   `VTable` 用 `row_keys` 并用定义域列单元格值作为迭代值。
3. **列**:`columns[0]` 是定义域列(key=域变量名 `n`,source=`n`),之后每条输入行一列
   (`key` 取 A 的 `c1..`,空则回退;重名自动加 `_2`)。
   - 列/约束表达式用 `parse_expr_source(ctx.cell, …)` 解析;绝对行号 = `node.line`,
     列号 = `node.col_start` 起(诊断映射回 cell 源文)。
   - **静态自由变量扫描** `r2_expr_uses_name`:表达式引用定义域变量 → 逐行求值;否则整体
     求值一次:标量/测量/布尔 → 广播;`VMissing` → 整列缺测;`VArray`/`VIter` → 按行键
     对齐;`VSeq` → 按位置对齐;其它(表格/公式/求解/数组单元格)→ 报 `params`。
   - 逐行求值结果必须是单个可打印对象(`int/real/measure/bool` 或 `_`);数组/表格/公式等
     返回 `params` 错误并带行键。
   - **对齐**:按 key 对齐到定义域行;短列尾/按原键筛掉的空位 → `DSMissing` 保留原位,
     不压缩;向量 key 与表格行键**零交集** → `params`「独立遍历无法对齐」并给出行键样例、
     列源文、line/col。
4. **约束**:表达式必须返回 `Bool`;非 Bool → `params` 错误,信息含具体行/域值/列名/列源文。
   求值为假 → 单元格 `DSUnselected`,**保留原值**(`value` 仍在),`reason = "未满足约束: …"`;
   缺测单元格即使约束为假也保持 `DSMissing`(不伪造"未选中")。
5. **显示状态**:`DSValid` / `DSMissing` / `DSUnselected`;`hidden` 是 `TableColumn.hidden`
   列级设置(默认 false;界面覆盖走 `tableUI`,见 §3),不属于单元格三态;有值隐藏列仍保留
   `value` 与行键(JSON 里 `state:"hidden"` 是 builtin 按 `col.hidden` 计算的输出态)。
6. **错误不吞**:拼错变量(undefined)、除零(domain)、量纲(dimension)、约束非 Bool、
   独立遍历无交集、不可打印列值都返回 `Err(Diagnostic)`,不会变成空单元格。诊断 `line/col`
   指向列/约束在 cell 源文中的位置;`message` 前缀形如
   `表格第 4 行(n=4)、列「y[n]」: …`,hint 带行键与列源文。
7. **单位**:`column.unit` 取首个带单位的值(用于表头与 LaTeX);不对列内不同单位做自动换算。

### 1.2 LaTeX 导出(核心纯函数)

`r2_table_latex(t : TableData, opts : TableLatexOptions) -> String`(无副作用;不改入参):

- 表头:`\textbf{<自定义标题或列名>}` + 有单位时 ` (\(\mathrm{<unit>}\))`;文本转义
  `% & _ # { } ~ ^ \ $ < > |` → `\% \& \_ \# \{ \} \textasciitilde{} \textasciicircum{}
  \textbackslash{} \$ \textless{} \textgreater{} \textbar{}`。
- 单元格:整数值原样;实数按列格式/记数法(`auto|fixed:N|sig:N|sci`);测量量
  `$(2.417 \pm 0.037)\,\mathrm{g/cm^{3}}$`(误差按 `uncertaintyDigits` 对齐中心末位;
  `fixed:N`/`sig:N`/`sci` 可覆盖;单位 `^` → `^{…}`、`*` → `\cdot`);布尔 `$\mathrm{true}$`。
- **缺测 / 未选中 → 空单元格**(不输出数值、不输出颜色命令、不删行);隐藏列/`col.hidden`
  **整列不输出**;所有列都隐藏时只返回注释 `% 所有列均已隐藏,无 LaTeX 表格输出`。
- 每行(含表头)以 ` \\` 结尾;` & ` 分隔符数量恒为 `可见列数 - 1`;对齐 spec 自动:
  数值测量列 `r`、布尔列 `c`、其余 `l`,可由 `opts.align`/列 `align` 覆盖。
- `r2_table_apply_options` 产生带显示覆盖的副本(隐藏/标题/格式/对齐),原 `TableData` 不变。
- `TableLatexOptions{hidden,titles,formats,align,uncertainty_digits,notation,title}`;
  `r2_latex_options_default()`。

协议新增 **`table_latex`**(protocol.mbt;旧 `run/latex/convert` 响应形状不变):

```json
{"op":"table_latex","language":"0.1","cells":[{"id":"c_x","source":"table[...]"}],
 "tableId":"c_x",
 "options":{"hidden":["n"],"titles":{"c1":"位置 x"},"formats":{"c2":"fixed:2"},
            "align":{"c2":"center"},"uncertaintyDigits":2,"notation":"auto"}}
→ {"ok":true,"tableId":"c_x","latex":"\\begin{tabular}{...}..."}
   或 {"ok":false,"errors":[...]}   // 无表格/tableId 不存在/前面的单元格错误
```

`tableId` 可省略(取最后一个 `VTable`)。即使后续单元格有错,只要目标表格已在成功结果里
仍可导出;找不到目标才返回 `errors`(或 `file` 诊断)。`web/js/worker.mjs` 对未知 op 走
`runCells` 即 `handle_request` 分派,无需改 worker;direct 模式也走 `runCells`。

### 1.3 散点 `scatter[...]`(r2_tables.mbt)

`r2_eval_scatter(ctx, args, span, scope)`:

- `scatter[{}]`(A 的解析器可解析的空数组)→ 空手动图;核心 0 参 `scatter[]` 同样返回空手动图
  (仅 AST 直调可见);`scatter[{{1,2},{2,4},{3,9}}]`(或数组变量)→ 手动点。
  坐标对必须是 2 个数值/测量;缺测/布尔/数组元素 → 明确错误;手动模式不做跳过。
- `scatter[xExpr, yExpr, 选集]` → 公式模式:
  - 选集:`变量 in 集合`(范围/花括号/数组/迭代器/筛选结果/表格变量 `n in t`)或已定义迭代器
    变量(用 `IterState.name` 绑定)。
  - **按同一 row key 成对求值**:对每个行键先绑定选集变量,求 x、求 y;任一侧 `VMissing` →
    整点跳过并记原因(`n=4:x/y 缺测` 等),绝不分别过滤后错配;x/y 真实错误 → 返回带
    「散点第 k 个数据点(n=4)横轴/纵轴」前缀的原生诊断(保留原 code/span)。
  - 坐标必须是数值/测量;同一轴在每行量纲必须一致(数值=无量纲;`1 m` 与 `300 cm` 兼容;
    `m` 与 `s` 报 `dimension`);横纵轴可不同量纲。
  - 自动轴名 = x/y 表达式源文(`r2_expr_text`);`title = "<y> 对 <x>"`;自动范围
    `x_min/x_max/y_min/y_max` 换算到首个有效点的显示单位(如首点 `m`,300 cm → 3)。
  - **表格数据源**:选集为 `t`(`t = table[...]`)且 x/y 表达式源文与某表格列 `source`
    归一化后相等时,若该行任一所用列状态为 missing/unselected → 跳过并记原因
    (`n=12:表格列「x[n]」未选中(未满足约束: x[n] < 100)`);hidden 列不影响计算。
    未匹配到列则按普通表达式求值。
- `ChartData` 追加字段:`x_unit,y_unit,x_expr,y_expr,selection,source,skipped,
  x_min/x_max/y_min/y_max`;`VChart` JSON 追加 `xUnit,yUnit,xExpr,yExpr,selection,source,
  skipped,xMin,xMax,yMin,yMax`(旧字段 `mode,title,xLabel,yLabel,skippedCount,
  skippedReason,points` 原样保留)。
- `VTable` JSON 保留旧字段(`domain,columns,rowKeys,columns[].key/name/source/constraint/
  unit/hidden/cells[].state/reason/value`),追加 `title,source,rowCount,columns[].title/
  format/align`。

### 1.4 `r2_table_types.mbt` 追加字段(仅追加,原字段不变)

- `TableColumn`: `title`, `format`, `align`
- `TableData`: `source`, `title`
- `ChartData`: `x_unit,y_unit,x_expr,y_expr,selection,source,skipped,x_min,x_max,y_min,y_max`
- 新 `TableLatexOptions` + `r2_latex_options_default()`
- `TableNode.domain_text/domain_line/columns` 语义与 A 确认:绝对行号/列号、`key` 稳定
  `c1`…、`raw` 完整源文。**未改** lead 的 `value.mbt`/`ast.mbt`。

## 2. 前端模块 API(供 E 接线/复用)

### 2.1 `web/js/r2-table.mjs`

纯函数(Node 可 import,无 DOM 访问):
- `normalizeTableUI(raw)`、`normalizeTableUISettings(raw)`、`tableUIFor(settings, cellId)`
- `columnUI(ui, col)`、`displayColumnTitle(ui, col)`、`visibleTableColumns(data, ui)`、
  `hiddenColumnCount(data, ui)`
- `formatRealValue(v, format, eff)`、`formatMeasureValue(v,u,unit,format,eff)`、
  `formatCellValue(value, format, eff)`、`formatTableCell(cell, col, ui, eff)`、
  `cellStateOf(col, cell)`、`tableStateCounts(data, ui)`
- `buildTableLatexOptions(ui, data, eff)`、`buildTableLatexRequest(cells, cellId, ui, data, eff)`
  → 直接可交给 `kernelRequest("table_latex", payload)`(worker/direct/Node 内核均可)。
DOM:
- `renderTable(host, {data, ui, cellId, eff, requestLatex, copyText, onToast, onChange})`
  - `data` = VTable JSON;`ui` 为该 cell 的 TableUI(会被就地修改);
    `requestLatex(ui) → Promise<{ok, latex?, error?}>`;
    `onChange(ui)` 在每次显隐/标题/格式变更后调用(用于保存草稿+提交修订)。
  - 返回 `{getData, getLatex, refresh, ensureLatex}`。
  - DOM 契约(供 E/回归选择器):
    - `.r2-table-root[data-r2-table=<cellId>]`, `table.r2-table[data-cell-id][data-row-count][data-visible-cols]`
    - `thead th[data-col-key]`, `tbody tr[data-row-key][data-row-index]`,
      `td[data-col-key][data-state="valid|missing|unselected"]`
    - 列设置:`input.r2-col-toggle[aria-label="显示列 <name>"]`(checkbox,勾选=显示)、
      `input.r2-col-title[aria-label="列 <name> 标题"]`(change 生效)、
      `select.r2-col-format[aria-label="列 <name> 格式"]`(值 `auto|fixed:0..3|sig:3|sig:4|sci`)
    - LaTeX:`button` 文本 `预览 LaTeX` / `复制 LaTeX` / `下载 .tex`;
      `pre.r2-latex-preview[aria-label="LaTeX 预览"][data-latex-ok="1|0"]`;
      `下载 .tex` 文件名 = `<表格标题或 cellId>.tex`。
    - 隐藏列不渲染 `<th>/<td>`;行数始终 = `rowKeys.length`。
    - 缺测文本 `—`;未选中文本为 `<原值> ⊘`,title 含「未选中:原因」。

### 2.2 `web/js/r2-scatter.mjs`

纯函数(Node 可 import):
- `normalizeScatterUI(raw)`、`normalizeScatterUISettings(raw)`、`scatterUIFor(settings, cellId)`
- `unitFactor(unit)`、`toAxisCoord(raw, axisUnit)`、`coordText(raw)`
- `extractTablePoints(tableData, tableCfg)` → `{points:[{key,x,y,xRaw,yRaw,source}],
  skipped[],xUnit,yUnit,xLabel,yLabel,totalRows,selectedRows,error}`(表格数据源纯逻辑:
  行选择、缺测/未选中跳过、隐藏列仍可用)
- `computeScatterModel(data, ui, tableResults)` → 统一绘图模型
  `{mode,title,autoTitle,titleIsCustom,xLabel,yLabel,xUnit,yUnit,points:[{key,x,y,xRaw,yRaw,source}],
  skipped[],skippedCount,skippedReason,xLo,xHi,yLo,yHi,auto:{xMin,xMax,yMin,yMax},zoom,
  table,tableData,tableColumns,totalRows,selectedRows,error,rangeError,manualPoints,manualReset}`
  - 有效范围 = 自定义 `ui.xMin/xMax/yMin/yMax`(缺省用自动范围)→ 再按 `ui.zoom` 绕中心缩放;
    无效范围回退自动并写 `rangeError`。
- `dataToPixel(model,x,y)` / `pixelToData(model,px,py)`(viewBox 720×440,pad 68/26/50/58)
- `roundCoord(v)`(画布点击/拖动取整 4 位小数)、`parsePastedCoords(text)`
- `axisTicks(lo,hi,target)`
DOM:
- `renderScatter(host, {data, ui, cellId, eff, tableResults:[{cellId,data}], onChange, onSourceChange, copyText, toast})`
  - `ui` 就地修改;`onChange(ui)` 在点/视图/表格选择变更后调用;`onSourceChange(source)` 在
    「应用公式」时调用(page 据此重写 cell.source 并重跑)。
  - 返回 `{getModel, getSvg, refresh}`;page 将实例挂在 `cell._r2Scatter` 便于测试。
  - DOM 契约:
    - `.r2-scatter-root[data-r2-scatter=<cellId>][data-mode="manual|formula|table"]`
    - `svg.r2-scatter-svg[role=img][data-point-count][data-skipped-count]`;
      `circle.r2-point[data-key][data-point-index][data-x][data-y][tabindex=0]` + `<title>`;
      `.r2-chart-title`, `.r2-axis-x`, `.r2-axis-y`, `.r2-tick`
    - 顶栏:`select[aria-label="散点数据来源"]`(值 `formula|manual|table:<cellId>`)、
      `input[aria-label="图表标题"]`(change)、`.r2-range-input[aria-label="横轴范围最小|横轴范围最大|纵轴范围最小|纵轴范围最大"]`、
      `button` 文本 `放大`/`缩小`/`重置缩放`/`导出 SVG`/`导出 PNG`
    - 公式:`input[aria-label="横轴表达式|纵轴表达式|数据选集"]` + `button`「应用公式」→ 生成
      `scatter[<x>, <y>, <sel>]` 并 `onSourceChange`
    - 手动:`.r2-paste-input[aria-label="粘贴坐标"]` + `导入坐标`/`撤销`/`清空点`;
      `.r2-point-row[data-point-index]` 内 `input[aria-label="点 k 横坐标|点 k 纵坐标"]`(type=number,
      change 生效)+ `button[aria-label="删除点 k"]`(文本「删除」);画布点击落点、圆点拖动、
      圆点选中后 Delete 删除;`.r2-scatter-info[role=status]` 悬停/聚焦信息。
    - 表格源:`select[aria-label="散点表格|横轴列|纵轴列"]`、`.r2-row-check input[aria-label="行 <key>"]`、
      按钮 `全选行`/`清空所选行`
    - 跳过:`.r2-scatter-skipped[role=status][data-skipped-count]` 文本
      `跳过 N 个点:行 4:…;行 12:…` 或 `未跳过数据点(点数 K)`。
    - 导出:`导出 SVG` → `scatter-<cellId>.svg`;`导出 PNG` → `scatter-<cellId>.png`
      (SVG 内联属性,2x canvas,白底)。
  - 手动点与源初始化:`ui.points` 存在且 `manualSource === data.source` → 用持久化点;
    否则从内核 `manual` 点初始化并写回 `manualSource`;编辑源码后 `source` 改变会自动重置点。
  - 表格源:点由 `extractTablePoints(table 结果, ui.table)` 在前端按所选行/两列实时计算
    (不改内核结果);表格重跑后 page 重建组件即刷新;隐藏列仍参与(隐藏只影响输出)。

### 2.3 page.mjs 集成(仅表/图相关)

- 顶部工具栏新增 `插入 ▾`(`#btnInsert`),菜单项:
  - `插入表格 table[...]` → 模板 `table[\n  n in 1..12\n  n\n  n^2\n]`(复用页面空行或追加)
  - `插入散点图(手动逐点)` → `scatter[{{1, 2}, {2, 4}, {3, 9}}]`
  - `插入散点图(公式模式)` → `scatter[cos[t], sin[t], t in {0, 1, 2, 3}]`
  - `插入散点图(表格数据源)` → `scatter[{}]` + `scatterUI[cell].mode="table"`(自动选首个表格)
  - 插入后 `scheduleRun(true)` + `scheduleDraft()`。
- `updateCellResult`:新增 `r.kind === "table"` → `renderTableResult`;`r.kind === "scatter"` →
  `renderScatterResult`;其它旧 kind 渲染不变。
- `cleanSettings` 扩展:保留并规范化 `settings.tableUI`、`settings.scatterUI`(只保留白名单
  字段);`docSnapshot` 深拷贝 settings(撤销恢复表/图设置);显示菜单「设为本项目设置/清除」
  保留 `tableUI/scatterUI`。
- **store.mjs 无需修改**:`normalizeDoc` 保留任意 settings;`validateSettings` 只校验已知
  显示字段,未知 `tableUI/scatterUI` 原样通过。E 若重构 `cleanSettings` 请保留这两个键;
  若改 `validateSettings` 请允许未知键(或新增校验)。
- `web/js/kernel.js` 由 `node scripts/build-kernel.mjs` 重新构建后供真实内核使用(本分支
  未把生成的 kernel.js 提交,避免与 A/B 合并冲突;集成后重建)。`worker.mjs` 未改。

## 3. Doc 设置字段(E 接线必读)

```jsonc
// doc.settings (随任务保存;store 原样持久化)
{
  "uncertaintyDigits": 2, "notation": "auto", "targetUnit": "", "view": "compact",
  "tableUI": {
    "<cellId>": {
      "title": "",                          // 预留(当前未使用,表格标题)
      "columns": {
        "<colKey>": {                        // colKey = TableData.columns[i].key:定义域列 n / 输入列 c1,c2…
          "hidden": true,                    // 可省略;true=隐藏(只影响显示与 LaTeX,不改计算)
          "title": "位置 x",                  // 可省略;自定义表头标题(LaTeX/界面表头)
          "format": "fixed:2",               // 可省略;auto|fixed:N|sig:N|sci
          "align": "center"                  // 可省略;auto|left|right|center
        }
      }
    }
  },
  "scatterUI": {
    "<cellId>": {
      "mode": "formula",                     // 可省略;manual|formula|table(覆盖内核 data.mode)
      "title": "我的图",                      // 自定义标题(空=自动)
      "xMin": 0, "xMax": 10, "yMin": null, "yMax": null,   // 自定义范围;null=自动
      "zoom": 1.5,                           // 视图缩放(0.1..100;默认 1;持久化)
      "points": [{"x":1,"y":2}, ...],        // 手动点(仅 manual;源文变化时自动重置)
      "manualSource": "scatter[{{1, 2}, {2, 4}, {3, 9}}]", // 用于检测源文是否被手工改动
      "table": {                             // 仅 table 模式
        "tableId": "c_xxx", "xCol": "c1", "yCol": "c2",
        "rows": null                         // null=全部行;或 ["1","2",…] 所选行键
      }
    }
  }
}
```

- 表格源码 / 约束 / 列名仍在内核 `doc.cells[].source` 的 `table[...]` 文本里;`tableUI`
  只放显示覆盖。重新打开任务:cell 源码重放 → VTable;`tableUiOf(cellId)` 读取设置渲染。
- 散点公式与选集在 `scatter[...]` 单元格源码里(界面三字段「应用公式」会重写源码);
  `scatterUI` 放手动点、表格源配置、标题、范围、缩放、`source` 快照。
- `page.mjs` 的 `tableUiOf` / `scatterUiOf` 会懒创建对应设置项;模块收到的是同一对象,
  变更后 `onChange` → `scheduleDraft()` + `commitCurrent({})`(提交新修订,含设置)。

## 4. E 接线步骤 / 注意

1. E 从包含 D 的最新 main 建 worktree 后,先看 `web/js/page.mjs` 的
   `/* ================= R2-D 表格 / 散点渲染接线 ================= */` 区块与
   `cleanSettings`、`buildShell` 的 `btnInsert`、`updateCellResult` 的 table/scatter 分支。
2. **保留** `cleanSettings` 中 `tableUI/scatterUI` 两段;若 E 重写设置白名单/校验,请保留
   或等价迁移;`store.mjs` 的 `validateSettings` 目前放行未知键。
3. **保留** `tableUiOf`/`scatterUiOf`、`renderTableResult`/`renderScatterResult`、
   `currentTableResults`、`insertNewCell`、`openInsertMenu`;`docSnapshot` 的 settings 深拷贝
   用于表/图设置撤销;显示菜单的「设为本项目设置/清除」保留 `tableUI/scatterUI` 的实现别回退。
4. 补全/F1/Ctrl+D 等与表/图交互无直接冲突:表/图的输入框是普通 `input/select/textarea`
   (不在 `.cell-source` 内),全局键盘处理 `inField` 已覆盖;E 的快捷键监听如绑定 document
   请跳过 `[data-r2-table]`/`[data-r2-scatter]` 内的输入控件(尤其 Ctrl+Z/Delete:
   散点手动模式在 `svg.r2-scatter-svg` 聚焦时用 Delete 删除选中点)。
5. E 的「一键收起全部详情」只收 `.cell-details`,不要清空 `.cell-result` 内的 `.r2-host`
   (表/图结果属于结果区);D 的组件状态在 `doc.settings` 与 `state.projectSettings`,不依赖
   details 面板。
6. 表格 LaTeX 导出走 `kernelRequest("table_latex", buildTableLatexRequest(...))`。
   若 E 改 `kernelRequest`/worker op 白名单,请保留 `table_latex`(worker 现有 else 分支
   会当 `run` 发,handle_request 按 op 分派即可)。
7. 若 E 的演示/示例任务需要表格/散点设置,可用上面的 `tableUI/scatterUI` 形状直接写入
   `doc.settings`;`scatter[{}]` + `scatterUI[cell].mode="table"` 是表格数据源散点的持久化形态。
8. 注意同一 cell 的 `colkey`= `c1,c2…` 由 A 的 parser 写入 `TableColumnNode.key`;若 A 后续
   改变列 key 约定,只需 UI 与 `tableUI` 键随之更新(定义域列 key 恒为域变量名)。

## 5. 测试与实测证据

环境:`moon 0.1.20261218 (6ec65ea 2026-12-18)`;Chrome `C:/Program Files/Google/Chrome/Application/chrome.exe`;
Playwright `C:/workspace/Projects/Cairn/editor/node_modules`。

### 5.1 核心/旧回归(本分支实跑)

> 以下均为 **最新合入 main(含 A+B+C+lead 接线 `068d902`)后的正式集成分支 `ec1a088` 上实跑**,
> 不是 scratch 预览结果。D 的开发期 SKIP 守卫已全部移除;`r2-d-browser.mjs` 的
> `[B]`/`[B2]` 真实内核段已真实执行(`skipped-sections 0`)。

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon test --target-dir target/r2-d
# → Total tests: 198, passed: 198, failed: 0   (含基线 75 + D 新增 25 + A/B/C/lead 的 R2 用例)
#   D 的 25 条全部真实执行(约束/花括号非序数域/真实内核 table/scatter/表格数据源/迭代器域/...,无 SKIP)。
moon check --target-dir target/r2-d
# → Finished. ... (128 warnings, 0 errors);  exit code 0
```

旧回归(核心/前端改造后仍通过):

```powershell
node scripts/build-kernel.mjs                 # 生成 web/js/kernel.js(1.93MB;生成物未提交)
moon build --target native                    # lead-acceptance 需要 batch.exe(exit 0)
node tests/acceptance/lead-acceptance.mjs     # → passed 48, failed 0
$env:CAIRN_E2E_STRICT='1'; node tests/e2e/e2e-run-all.mjs
# → e2e-run 37 passed, 0 failed, 0 skipped;e2e-store 23 passed, 0 failed;汇总通过
node tests/acceptance/browser-smoke.mjs       # → passed 12, failed 0(真实 Chrome)
```

### 5.2 D 的 Node 纯模块测试

```powershell
node tests/acceptance/r2-d-modules.mjs        # → [r2-d-modules] passed 88, failed 0
```

覆盖:`normalizeTableUI`/可见列/隐藏列、`formatCellValue`/`formatTableCell`(四态、测量量
误差/精度/格式/转义符号)、`tableStateCounts`、`buildTableLatexOptions`/请求形状、
`computeScatterModel`(公式/手动/表格源、缩放/自定义范围/无效范围警告)、`extractTablePoints`
(缺测/未选中跳过、所选行、隐藏列仍参与)、`parsePastedCoords`、`axisTicks`、`unitFactor`/
`toAxisCoord`、`dataToPixel`/`pixelToData` 往返与缩放后换算。

### 5.3 真实 Chrome 组件级 + 端到端

```powershell
node tests/acceptance/r2-d-browser.mjs
```

- **A 组件层(注入与内核 builtin 同形 JSON,不依赖 A/B 语法)**:真实 Chrome headless 实测,
  54 passed / 0 failed。覆盖:
  - 表格:12/4 行等渲染(注入 4 行 fixture)、隐藏列整列不渲染、行数不变、unselected 保留值+
    ⊘+title、missing 为 `—` 无值、测量量带误差、隐藏 n 列数 3→2 行数不变、自定义标题/列格式
    即时生效并持久化到 `state.projectSettings.tableUI`、`updateAllResults` 后仍保持。
  - 散点手动:点击画布落点(数据坐标,按实际像素反算校验)、点/列表双向同步、精确编辑(5,10)、
    粘贴非法行拒绝/合法 2 行追加、拖动修正(按像素反算校验)、删除、撤销恢复坐标、悬停来源
    信息、放大后数据坐标不变、缩放后点击仍按缩放后范围换算、标题、自定义范围、导出 SVG、
    导出 PNG(校验 PNG 签名)、`scatterUI` 持久化点/标题/范围。
  - 散点表格数据源:切换来源、4 行→2 点/跳过 2(行 2 缺测、行 3 未选中)、悬停来源表格/行键/
    坐标/单位/轴名、清空所选行/勾选行 1/2/3/4/全选行 的点数与跳过数、`scatterUI.table`
    持久化。
  - 截图:`devlog/r2-d-shots/01-components-table.png` … `05-components-scatter-table-source.png`。
- **B 真实内核端到端**:正式集成 main 上**已真实执行**、`skipped-sections 0`;`[B]`+`[B2]` 合计
  72 条断言(A 组件层 54 条 + B 端到端/演示导入 72 条 = **126 passed / 0 failed**),结果见 §6。脚本包含:
  - `runKernelE2E`:通过"插入"菜单建任务 → 填 §6 示例(x/y/table 各一格)→ 12 行/缺测/未选中/
    隐藏 n/真实 LaTeX 预览+复制+下载/自定义标题/格式 → 插入手动散点并点击/编辑 → 插入
    cos/sin 公式散点并改用三字段应用 → 追加 `scatter[x[n],y[n],n in 1..12]`(11 点)与
    筛选选集(10 点)→ 表格数据源散点(10 点/跳过 2、所选行、清空/全选)→ 改 y[4]=4 刷新
    (表格源 11 点、公式 12 点)再还原 → 刷新重开,校验表/图设置与手动点/标题/范围恢复。
  - `runDemoImportE2E`:把 `devlog/r2-d-demo.cmeasure` 通过隐藏 input 导入 → 校验 14 格全部求值、
    两张表格、五种散点、跳过计数与 LaTeX;截图 `20-demo-*.png` … `27-demo-fullpage.png`。
- **演示任务**:`devlog/r2-d-demo.cmeasure`(schema 1,可直接"导入 .cmeasure"或在任务菜单导入)。
  含:测量/公式(`m,r,rho`)、§6 缺测表格 `c_tbl`(自定义列标题"位置 x[n]/响应 y[n]")、测量量
  表格 `c_tbl_meas`(单位 `g/cm^3`、误差、`d[k] > 2.4 g/cm^3` 未选中第 4 行)、手动散点
  `c_s_manual`、公式 `c_s_formula`(11 点)、筛选 `c_s_filter`(10 点)、`c_s_cos`(4 点)、
  表格数据源 `c_s_table`(`scatter[{}]` + `scatterUI.mode="table"` → 10 点/跳过 2)。lead 可把它
  作为 `examples/r2-demo.cmeasure` 的来源或直接复制改名。

当前截图(组件层,均为真实 Chrome 渲染):
`devlog/r2-d-shots/01-components-table.png`、`02-components-table-hidden-title-format.png`、
`03-components-scatter-manual.png`、`04-components-scatter-manual-edited.png`、
`05-components-scatter-table-source.png`。

## 6. 正式集成分支真实端到端结果(已实跑)

集成分支:`r2/d-table-chart`;已合入 main:`b5be927`(A)→ `0c14ba7`(B)→ `068d902`(C+lead 接线)。
最近一次 merge main 提交:`ec1a088`。以下命令在 `C:\workspace\Projects\Cairn Measure\.r2-worktrees\d`
(root=worktree)上逐条执行。

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check --target-dir target/r2-d
# → Finished ... (128 warnings, 0 errors)   [exit 0]
moon test --target-dir target/r2-d
# → Total tests: 198, passed: 198, failed: 0; exit code 0
node scripts/build-kernel.mjs
# → wrote web/js/kernel.js (1928312 bytes)
node tests/acceptance/r2-d-modules.mjs
# → [r2-d-modules] passed 88, failed 0
node tests/acceptance/r2-d-browser.mjs
# → [B] 真实内核端到端; [B2] 导入演示任务 devlog/r2-d-demo.cmeasure 并逐项验收
# → [r2-d-browser] passed 126, failed 0, skipped-sections 0
moon build --target native
node tests/acceptance/lead-acceptance.mjs
# → [lead-acceptance] passed 48, failed 0
$env:CAIRN_E2E_STRICT='1'; node tests/e2e/e2e-run-all.mjs
# → e2e-run 37 passed, 0 failed, 0 skipped; e2e-store 23 passed, 0 failed; 汇总:通过
node tests/acceptance/browser-smoke.mjs
# → [browser-smoke] passed 12, failed 0
```

### 6.1 真实内核 E2E 实际覆盖与结果(全部 PASS)

- **§6 示例**:通过顶部「插入 ▾ → 插入表格 table[...]」创建模板(模板 12 行即时渲染)→ 填
  `x`、`y`、`table[...]` 三格 → VTable 12 行 × **4 列**(n + x[n] + y[n] + x[n]/10),rowKeys 1..12。
  - 第 12 行 x[n] `unselected` 保留 102(带 ⊘ 与 title 约束原因);y[n] 第 12 行正常 12。
  - 第 4 行 y[n] `missing` 显示 `—` 无值;第 5 行 y[n]=5;第 4 行 x[n]/10 有效 4。
  - 隐藏 n:列数 4→3,行数仍 12;`x[n]` 行 12 仍 unselected;隐藏列不参与行键。
- **LaTeX(真实核心 `table_latex`)**:预览 `data-latex-ok=1`;隐藏 n 后 3 列 → 每行 2 个 ` & `、
  12 行数据全在(缺测/未选中空单元格,不输出 102、无 `\color`),`$40$ &  & $4$ \\` 与
  ` & $12$ & $10.2$ \\` 空位正确;复制到剪贴板(Windows CRLF 归一后)= 预览文本;下载 `.tex`
  与预览一致;自定义标题 `位置 & %` 转义为 `\textbf{位置 \& \%}`;列格式 `fixed:1` 得 `$4.0$`;
  恢复 n 后每行 3 个 ` & `、4 列;下载文件名 `.tex`。
- **手动散点**:插入 `scatter[{{1, 2}, {2, 4}, {3, 9}}]` → 3 点/3 行坐标;点击画布落点换算为当前
  数据坐标(按像素反算校验);精确编辑第 4 点 → 圆点 `data-x=5,data-y=10` 与列表同步;
  截图 13。
- **公式散点**:插入 `scatter[cos[t], sin[t], t in {0, 1, 2, 3}]` → 4 点,轴名 `cos[t]`/`sin[t]`,
  三字段预填 `cos[t]`/`sin[t]`/`t in {0, 1, 2, 3}`(camelCase 回归);改三字段为
  `t` / `t*t` / `t in 1..5` 点「应用公式」→ 源码重写为 `scatter[t, t*t, t in 1..5]`,5 点,
  自动范围 1..5 / 1..25;截图 14。
- **§7 三示例**:`scatter[x[n], y[n], n in 1..12]` → **11 点**、跳过 1(`n=4:y 缺测`),
  keys `1,2,3,5,6,7,8,9,10,11,12`,行 12(102,12)仍成对保留(直接引用原数组**不**继承表格
  x[n]<100 未选中);`scatter[x[n], y[n], n in (1..12)[i -> x[i] < 100]]` → **10 点**、跳过 1、
  keys `1,2,3,5,6,7,8,9,10,11`;`scatter[cos[t], sin[t], t in {0, 1, 2, 3}]` → **4 点**、
  跳过 0。悬停显示 `选集 n in 1..12 · 行键 1 · 坐标:(10, 1) · 轴:x[n] / y[n]`。
- **表格数据源散点**:「插入 ▾ → 插入散点图(表格数据源)」→ `scatter[{}]` + `scatterUI.mode="table"`,
  默认取 c1=x[n] / c2=y[n] → **10 点、跳过 2**(行 4 y 缺测;行 12 x 未选中);跳过条显示
  `跳过 2 个点:行 4:列「y[n]」缺测;行 12:列「x[n]」未选中(未满足约束: x[n] < 100)`;悬停显示
  `来源:表格 <id> · 行键 1 · 坐标:(10, 1) · 轴:x[n] / y[n]`。清空所选行 → 0 点;勾选行 1–4 →
  3 点/跳过 1(行 4);全选行 → 10 点/跳过 2;`scatterUI.table` 持久化。
- **源数据修改后刷新**:把 `y[4]` 由 `_` 改为 `4` → 表格数据源 10→**11 点**、跳过 2→1(只剩行 12
  x 未选中);公式 `scatter[x[n],y[n],n in 1..12]` 11→**12 点**、跳过 1→0;还原 `_` 后回到 10/2。
- **持久化/刷新重开**:给手动图改标题「手动回放图」、公式图设纵轴最大 30、表格隐藏 n → 等保存
  → `reload()` → 表仍 12 行且 n 隐藏(3 列)、手动 4 点(含编辑后的 (5,10))/标题恢复、公式 5 点/
  yHi=30 恢复、表格数据源 10 点/跳过 2 恢复;恢复后再点「放大」有效(可继续编辑)。
- **演示任务导入**(`devlog/r2-d-demo.cmeasure` 经 `#importFile` setInputFiles):14 格全部求值;
  测量/方程 rho≈2.417 保留;`c_tbl` 12 行 4 列,自定义列标题 → `n / 位置 x[n] / 响应 y[n] / x[n]/10`;
  `c_tbl_meas` 4 行 3 列:单位 g/cm^3、`(2.410 ± 0.030)`、`d[k]>2.4` 第 4 行 `unselected` 保留
  2.170±0.020(⊘)、`d[k]-2.4` 列有效;其 LaTeX 含 `\pm`、`\mathrm{g/cm^{3}}`、不输出 2.17、
  保留 5 行;手动 3 点 / 公式 11(跳过 1)/ 筛选 10(跳过 1)/ cos-sin 4 / 表格源 `scatter[{}]`
  10 点跳过 2;公式三字段预填 `x[n]`/`y[n]`/`n in 1..12`;全程无页面/控制台错误。
- 重启/刷新的旧回归(lead-acceptance/e2e/store/browser-smoke)全部保持通过(见 §5.1)。

### 6.2 截图(全部由正式集成 main 上的真实 Chrome 运行生成,位于 `devlog/r2-d-shots/`)

- 组件层(fixture):`01-components-table.png`、`02-components-table-hidden-title-format.png`、
  `03-components-scatter-manual.png`、`04-components-scatter-manual-edited.png`、
  `05-components-scatter-table-source.png`
- 真实内核操作流:`10-e2e-inserted-table-template.png`、`11-e2e-table-demo.png`、
  `12-e2e-table-hidden-latex.png`、`13-e2e-scatter-manual.png`、`14-e2e-scatter-formula-cos.png`、
  `15-e2e-scatter-formula-table-arrays.png`、`16-e2e-scatter-table-source.png`、
  `17-e2e-scatter-source-refresh.png`、`18-e2e-after-reload.png`
- 演示任务导入:`20-demo-table.png`、`21-demo-table-meas.png`、`22-demo-scatter-manual.png`、
  `23-demo-scatter-formula.png`、`24-demo-scatter-filter.png`、`25-demo-scatter-cos.png`、
  `26-demo-scatter-table.png`、`27-demo-fullpage.png`

### 6.3 对 A/B 文件的唯一测试性修改(经 lead 授权,仅测试上下文)

`src/core/tests_r2_lang.mbt` 两条测试(`R2§6 table[...]`、`R2§6/§7 table 首行缺域与 scatter
参数原样传递`):D 的 table/scatter 已实装,原 `r_run1` 单格缺 x/y 定义会得到 undefined 错误;
改为 `r_run_lines([x 定义, y 定义, src])` 并断言 `VTable` 12 行 4 列 / `VChart` 11 点跳过 1。
未改 A 的核心语义;A 其余测试不变。其余 A/B/C 文件未改。

## 7. 已知边界 / 未完成项

- **已解决(记录)**:A `EArrow` 在 D 文本/自由变量扫描的分支;B `r2_parse_pred` 对 EArrow 的识别
  (`0c14ba7`);`tests_r2_lang` 两条测试的 x/y 上下文(仅测试);`xExpr/yExpr` camelCase 预填;
  表/图 cell 整行布局与聚焦布局位移(插入条占位)。§6 全部真实端到端已通过,无待办 SKIP。
- **`scatter[]` 空参**:A 的调用语法要求至少 1 个实参;UI/演示统一用 `scatter[{}]`(解析为空数组
  → manual 0 点;表格数据源由 `scatterUI.mode="table"` 驱动)。核心 `r2_eval_scatter` 对 0 参
  仍返回空手动图(仅直接 AST 调用可见,如单测)。文档/示例中不再用 `scatter[]`。
- 表格列整体求值 `VArray` 的按 key 对齐假设 B 的 `row_keys` 与定义域 keys 同源;若表格定义域
  来自不同数组(与列向量行键不同源)会明确报「独立遍历无法对齐」,不会按位置压缩拼接。
  非 `each` 的旧 `VSeq` 无行键信息,列向量按位置对齐(短列尾留白)。
- 「短列」的实际来源:旧 `each` 3 参 `VSeq` 或按原键对齐的 `VArray`/筛选结果(单元测试覆盖);
  行公式 `x[n]` 逐行求值,天然等长。
- `TableData.columns[0]` 是定义域列;隐藏 n 即隐藏该列(行为:行数不变,LaTeX 不输出该列)。
- 表格内不同单位不做自动换算/对齐检查(单位取首值;量纲错误由表达式求值负责)。
- 列标题/格式/对齐编辑即时生效并写入 `tableUI`;隐藏列再显示、自定义标题恢复、行键不变。
- 手动散点 UI 坐标为纯数字(轴单位由源 `scatter[{{1 m, 2 s}…}]` 初始化时带入;在 UI 内新加
  的点按轴单位数值输入);手动模式不支持带 ± 误差的坐标(源初始化的误差仅保留在 xRaw/yRaw
  与悬停信息里,绘图用中心值)。手动点误差/带单位拖动按中心值/轴单位换算。
- 手动点的撤销栈仅会话内(不持久化到 doc;持久化的是点本身)。重载后撤销栈清空。
- 散点表格数据源在 page 层计算(不改内核 VChart);文本公式 `scatter[x[n],y[n],n in t]`
  (t = table)也在核心支持按列 source 匹配跳过(核心单测通过),UI 的表格数据源走前端
  `extractTablePoints`,两者对缺测/未选中语义一致。表格「所选行」= UI 勾选行;文本公式用
  筛选选集/子数组表达所选行。
- 表格数据源的两列匹配:UI 直接选列(无需表达式);文本 `n in t` 模式按列 `source` 归一化空格后
  匹配 x/y 表达式(如 `x[n]` ↔ 列源 `x[n]`),匹配不到则按普通表达式求值且不做表格状态跳过。
- PNG 导出依赖浏览器 Canvas/SVG 光栅化(真实 Chrome 已实测,校验 PNG 签名/尺寸);SVG 内联了
  全部绘制属性,但字体回退取决于系统字体。
- `web/js/kernel.js` 为生成物未提交(当前 1.93MB);E/lead 在最终集成环境运行
  `node scripts/build-kernel.mjs` 重建(worker/direct 模式都经 `handle_request` 分派 `table_latex`)。
- `doc.settings.tableUI` 的 `title` 字段预留未用;`tableUI` 的 `align` 会传给 LaTeX 选项,UI 暂无
  对齐下拉(保持自动);散点 `scatterUI` 不保存公式文本(公式在 cell 源码里,避免两份真相)。
- `doc.settings` 的 `tableUI`/`scatterUI` 依赖 `cleanSettings` 保留(已实现);store.mjs 未改,
  其 `validateSettings` 放行未知键;若 E 重写校验请保留(见 §4)。
- 未运行:Firefox/Safari、移动端触控拖动/软键盘(仅 Chrome 桌面 headless 实测);真机读屏
  (aria 标注已加,但未做读屏器实测)。真实内核 §6/§7 端到端已运行并通过(§6)。
