# R3.1–R3.2 数据导入、掩码与交互 · 语法与边界

本文记录 Cairn Measure 在保留 R2/R3.0 语法与文档兼容前提下新增的数据处理能力。算法位于纯
MoonBit 内核（`src/core/lang/r31_io.mbt`、`r31_mask.mbt`、`r31_calc.mbt`），协议层
（`src/core/protocol/protocol.mbt`）新增请求字段与 `import_preview` / `run_batch` 两个 op；
前端新增 `src/web/js/r31-data.mjs`（纯函数）与导入对话框 `src/web/js/r31-ui.mjs`，并扩展
`charts.mjs` 的误差棒/游标/残差游标/掩码框选。

## 1. CSV/TSV 导入预览与数据集

导入数据保存在文档 `settings.datasets`（可导出/重载；模板换数据只需替换同名数据集 `text`），
run 请求通过顶层 `datasets` 发送：

```json
{
  "op": "run",
  "language": "0.1",
  "datasets": {
    "sample": {
      "format": "csv",
      "delimiter": ",",
      "hasHeader": true,
      "missing": [],
      "columns": [
        { "source": "time [s]", "name": "time", "unit": "s", "errorOf": "", "ignore": false },
        { "source": "signal", "name": "signal", "unit": "", "errorOf": "", "ignore": false },
        { "source": "sigma", "name": "sigma", "unit": "", "errorOf": "signal", "ignore": false },
        { "source": "note", "name": "note", "unit": "", "errorOf": "", "ignore": true }
      ],
      "text": "time [s],signal,sigma,note\n0,5,0.05,ok\n..."
    }
  }
}
```

- **解析**：支持引号字段、`""` 转义、字段内逗号/换行、CRLF/LF、BOM；`format=auto` 按首行
  引号外的逗号/Tab/分号自动识别。每条记录保留**物理起始行号**（1 起，记录内换行也计数），
  完全空白行跳过但行号不重排。
- **预览 op**：`{"op":"import_preview","format":"csv|tsv|auto","text":"...","delimiter?":
  "," ,"hasHeader":true,"missing":["NA"],"maxRows":20}` 返回列统计（类型/缺测数/样本/最小
  最大）、表头 `name [unit]`/`name(unit)` 拆出的 `headerName/headerUnit`、重复表头去重默认列名
  `v`/`v_2`、预览行（原始行号、单元格 missing/numeric/text）。
- **缺测**：默认标记 `""`、`NA`、`N/A`、`NaN`、`nan`、`null`、`NULL`、`—`、`-`；可按需提供
  `missing` 列表（空串始终视为缺测）。短行按缺测补齐并给出提示；非数值文本按缺测保留原因。
- **列名/单位映射**：`source` 可写原始表头、去单位基名、默认去重列名或 `#序号`；`name` 为输出
  列名/表达式列标识；`unit` 解析为内置单位原子，数值单元格成为带单位测量量；`errorOf` 指向另一
  输出列，把该列数值合并为目标的 1σ 不确定度（目标缺失/量纲不符/负误差给诊断），误差列本身不
  输出列。忽略列由 `ignore:true` 跳过。
- **行模型**：`dataset["name"]` 返回 `VTable`，第一列固定 `row`（原始行号，行键也是原始行号
  字符串），缺测保留 `DSMissing`、不压缩行；后续列保留列名、单位与误差测量量。

## 2. 掩码 / 列 / 排序 / 表散点

```
ds = dataset["sample"]
m  = mask[ds, "time >= 1 and time <= 5"]            # 默认 keep
ex = mask[ds, "signal > 4 or time < 0", "exclude"]   # 排除条件为真的行
t  = col[m, "time"]                                  # 一维数组,保留行键与缺测
s  = sortby[ds, "signal", "desc"]                    # 稳定排序,保留原始行键
ch = scatter[m, "time", "signal"]                    # dataset 图(点保留误差测量量)
```

- `mask[表, "条件"(, "keep"|"exclude")]`：条件支持列名/数值、`>= <= > < == !=`、`and/or/not`
  (`&& || !`)、括号；列名可用输出列 `name`/`key`/`source` 以及 `row`。比较用列**显示值**
  （带单位列用其显示单位）。缺失/未选中参与比较为 unknown：`keep` 不保留；`exclude` 不排除
  （即无法判定为真即保留）。返回过滤后的表，保留原行键/列元数据。
- `sortby[表, "列"(, "asc"|"desc")]`：按显示数值稳定排序，缺测总在末尾；行键与单元格一起移动，
  排序后再 `mask` 仍按原始行/值齐整对应（测试覆盖「排序后掩码」）。
- `col[表, "列"]`：返回 `VArray`，行键沿用表行键，缺测为 `_`。
- `scatter[表]` / `scatter[表, "x列", "y列"]`：按表列生成 `chartKind="dataset"` 图，跳过缺测/
  未选中并列原因；首次有效点决定轴显示单位，坐标保留原始测量量（供误差棒）。
- 前端框选/区间操作生成/更新**可编辑表达式**：对已有同模式掩码单元格最小改写条件字符串
  （`patchMaskSource`），否则在图表前插入新的 `mN = mask[上游表或掩码, "条件", "keep|exclude"]`
  并把 `scatter` 的数据表改为 `mN`；改单元格表达式重跑即同步图形。`撤销掩码` 按钮恢复上一
  次生成的图表/掩码源码（会话内栈，重载后清空，但文档/全局撤销仍保留内容）。

## 3. 插值 / 非均匀微分 / 梯形积分

- `interp[x, y, xq]`：一维数组（可含 `_`）；按 x 升序配对、**重复 x 的 y 取算术均值**；在相邻
  x 间线性插值，**不外推**（范围外返回缺测 `_`）；`xq` 可为标量或数组（数组保留原查询行键）。
  x/y 单位按量纲校验，结果保留 y 的单位。
- `diff[x, y]`：输出与输入同长同序（原数组行键保留），缺失/合并掉的重复 x 位置为 `_`；对排序后
  的唯一 x 使用非均匀三点二阶公式（内部/两端；仅 2 个不同点用一阶差商）；合并重复 x 取均值；
  结果单位 = y/x（如 `m/s`）。
- `trapz[x, y]`：剔除缺测对后按 x 排序，非均匀梯形求和 `Σ (x_{i+1}-x_i)(y_i+y_{i+1})/2`；重复 x
  宽度为 0；结果单位 = x·y；少于 2 个有效点报 `domain`。缺测/掩码行是**剔除后连接剩余有效点**
  （不跨缺测做分段积分）。

## 4. 前端交互

- 任务菜单：`导入 CSV/TSV 数据…`、`替换数据 <名称>…`。导入对话框显示格式/分隔符/行列统计、
  映射表（导入开关、原始列、类型、目标列名、单位、误差列选择、缺测/样本）与数据预览表（原始
  行号、缺测 `—`），支持替换同名数据集并沿用旧映射；确认后保存 `settings.datasets`，新建数据集
  单元格（必要时自动加 `chart_<名> = scatter[ds_<名>, "x", "y"]`），替换则自动重算全部引用单元格。
- 图形：`dataset`/公式散点支持 x/y 误差棒（测量量不确定度换算到轴单位，SVG `data-errorbar-count`）、
  主图十字游标与最近点读数（`.r2-cursor-readout[data-cursor-active]`）、`fitnl` 残差子图游标
  （`.r2-residual-readout[data-residual-cursor]`）、区间选择/排除与框选排除掩码栏。
- 保存/重载：数据集原文/映射随 `settings.datasets` 存储，store 导入重放请求携带 `datasets`，
  重载与 JS/batch 逐字节一致。`mask` 表达式是普通单元格，编辑/撤销/重载走现有文档模型。

## 5. 批处理隔离

- 协议 `op="run_batch"`：`items` 每项为 `{id, cells, datasets?...}` 或 `{id, request:{...}}`；
  每项独立空环境执行，单项失败只影响该项，响应 `{ok, items:[{id, ok, results, errors}]}`，
  整体 `ok` 为全部成功（有失败项时仍返回所有 items）。
- 原生 CLI `batch --batch <file|->`：输入 JSON 数组（每项一整份 run 请求），输出同上批响应，
  全部成功退出码 0，否则 1；也可经 `--json` 直接发送 `run_batch` 请求。
- 模板换数据：同一文档/同名数据集替换 `text` 后整页重算；两份请求使用同名数据集互不串用。

## 6. 测试与样例

- 白盒：`src/core/lang/r31_wbtest.mbt`（CSV/TSV 引号与行号、映射/误差列、掩码三值逻辑与排序后
  行键、微分/积分/插值、表格散点与同名拟合隔离）。
- 验收：`tests/acceptance/r31.mjs`（协议 JS/原生 batch 一致、错误诊断、run_batch/CLI 隔離、
  store 数据集保留、真实 Chrome 导入/映射/光标/误差棒/残留游标/掩码联动/撤销/重载/模板换数据）。
- 样例：`examples/sample.csv`、`examples/sample2.csv`、`examples/r31-data.cmeasure`（中文模板）。

## 7. 已知限制（如实）

- 数据集仅支持数值列（非数值文本按缺测保留原因，不做文本/类别轴）；误差列只支持 1σ 独立列，
  不支持非对角误差相关或非对称误差。
- 掩码条件只做列与常数/列比较，不支持函数、单位字面量（按列显示单位比较）或行键集合语法；
  框选条件只写 `>=`/`<=` 轴范围（闭区间）。
- `interp`/`diff`/`trapz` 要求一维等长数组；`interp` 不外推；`trapz` 对缺测剔除后连接有效点，
  非分段积分。`diff`/`trapz` 输出按输入顺序分别对齐原数组或返回标量；`diff` 对重复 x 取均值并
  在重复位置重复同一导数值。
- 掩码撤销栈仅会话内（重载后清空）；已保存的掩码表达式仍可用全局撤销/手工编辑恢复。
- `scatter[表, x, y]` 的列名要求字符串字面量；数据集单元格本身仍是表格，不做虚拟滚动（大文件
  预览限制 200 行、实际表格渲染全部行）。
