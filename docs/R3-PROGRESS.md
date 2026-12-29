# Cairn Measure R3–R4 进度记录

本文件按 `docs/MoonBit365-R3.md` 的任务顺序记录每阶段的修改、执行命令、真实验证结果、已知限制和下一步。所有修改均保持旧文档、`fit[ref[...], n]` 与 `deming[...]` 兼容，不提交、不推送、不改 LICENSE。

## 基线（R3 开始前，2026-12-29）

工作树：分支 `main`，HEAD `8506582`（含 `33a38d7` R2.2 与 `9f98e37` Deming），起点仅有未跟踪的 `docs/MoonBit365-R3.md`。

| 命令 | 真实结果 |
|---|---|
| `moon check` | 0 errors，114 warnings（既有） |
| `moon test --target native` | 70 passed, 0 failed |
| `moon test --target js src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text` | 70 passed, 0 failed |
| `moon build --target native` | 通过（输出 `_build/native/debug/build/src/batch/batch.exe`） |
| `node scripts/build-kernel.mjs` | 通过 |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed |

## 生态与许可核查

### 本地 MoonODR

- 路径：`C:\workspace\Projects\moonodr`（另有 `moonodr-upstream/odrpack95` 与 `odrpack-python` 参考）。
- 接口：`moonodr/src/api.fit(model, x, y, beta0, options=...)`，单协变量单响应显式加权 ODR/OLS；支持 `sigma_x/sigma_y`、`weight_x/weight_y`、`fixed`、上下界、`jac_beta/jac_x` 解析导数、协方差与秩诊断；返回 `FitResult`（`beta/delta/eps/yest/sum_square/stop/cov_beta/sd_beta/rank/res_var/stats_note` 等）。
- 许可证：MoonBit 代码 MIT（`LICENSE`，Copyright (c) 2026 MoonODR contributors）；上游 ODRPACK95 v3.5.1（commit `68dbeffff4275bd7b9053c504a7d53bf4f9a5cb9`）为公有领域 + Hugo Vale 修改 MIT，`external/blas` 为修改 BSD（见 `THIRD_PARTY_NOTICES.md`）。
- 决定：**不通过绝对路径依赖**。把非测试源码复制到本仓库 `src/core/odr/`（保持 MIT 版权与许可文本、更新 `SOURCES.md`），仅用于双轴误差模型；仅 y 误差的通用加权 LM 由本项目自行实现，复用现有 Jet 自动微分与 Householder QR。

## R3.0 通用拟合（已完成并验证）

### 修改

- `src/core/odr/`（新增）：vendored MoonODR 0.1 非测试源码（types/core/model/solver/api，MIT）+
  `LICENSE`/`THIRD_PARTY_NOTICES.md`;`moon.pkg` 改为仓库内相对模块 `yangyiding/cairn-measure/src/core/odr/...`,
  无绝对路径运行时依赖;`SOURCES.md` 记录来源、固定上游版本与许可。
- `src/core/numeric/linear.mbt`:新增 `r2c_qr_pivoted_cov`(列均衡+列主元 Householder QR,
  秩诊断与 `(AᵀA)⁻¹`,不回代求逆 A);`src/core/lang/reexports_numeric.mbt` 导出。
- `src/core/lang/types.mbt`:新增 `FitParamInfo`/`FitNlInfo`,在 `ChartData` 末尾追加 `fitnl: FitNlInfo?`
  (旧 `fit` 保留,旧 JSON 字段不变);同步 `curves.mbt`/`fit.mbt`/`tables.mbt`/测试辅助构造处。
- `src/core/lang/parser.mbt`:`is_builtin_func_name` 加入 `fitnl`/`fitpred`。
- `src/core/lang/interp.mbt`:`eval_call` 分派 `fitnl`/`fitpred`。
- `src/core/lang/fitnl.mbt`（新增，约 4.4k 行）：选项字符串解析、模型提取与量纲推断
  (复用 `r2c_infer_dims`,验证参数量纲/`k` 与 `t` 互逆)、数组/散点图数据与缺测跳过、
  初值(可带单位)、上下界/固定/共享/分组参数映射、权重与 sigma(绝对噪声 vs 相对权重 vs 等权)、
  仅 y 误差缩放 LM(向量 Jet 解析 Jacobian、活跃集边界、Householder QR 阻尼步、不显式求逆)、
  双轴误差调用 vendored MoonODR(解析 `jac_beta`/`jac_x` 回调)、协方差缩放策略与不可辨识保护、
  `fitpred` 预测、图表曲线/残差子图数据、顶层参数名写回。
- `src/core/lang/arrays.mbt`:属性访问扩展 `VChart` 的 `fitnl` 字段(参数名/`.chi2`/`.dof`/`.cov`/
  `.se`/`.pred`/`.resid`/`.rank`/`.covAvailable` 等)。
- `src/core/lang/serialize.mbt`:VChart 输出追加 `fitnl` 全量 JSON(参数/权重模式/预测/残差/协方差/
  状态/说明/残差子图坐标);旧 `fit` 字段保持。
- `src/core/protocol/reexports.mbt`:导出 `FitParamInfo`/`FitNlInfo`。
- `src/web/js/charts.mjs` + `src/web/css/app.css`:解析 `fitnl` 并显示摘要(参数±SE/固定/触界、
  误差模型、权重模式、卡方/约化卡方、自由度、状态/协方差说明)与残差子图 SVG。
- `examples/fitnl.cmeasure`（新增中文样例）：指数衰减模型精确恢复、参数引用、预测、协方差/SE、
  残差与标签绑定(标签 `origin="editor"` 以便页面清单传入内核)。
- `tests/acceptance/r3.mjs`（新增协议+页面端到端验收）、`src/core/lang/fitnl_wbtest.mbt`
  （10 组白盒用例）、`docs/FITTING.md` 追加 R3.0 语法/求解/限制说明。

### 关键实现决定与真实限制

- 仅 y 误差不依赖 MoonODR,自实现加权 LM 以支持多组/共享/分组参数(按组展开参数向量并映射到
  模型参数名);双轴 ODR 仅在 `groups=1` 可用(vendored MoonODR 回调只有 x/beta,不支持按点分组),
  多组双轴误差明确报错并写入文档。
- 量纲:内部统一规范单位(m/kg/s);初值纯数按规范单位解释(不强制像 nsolve 那样写单位),
  但带单位初值/上下界会校验量纲;显式 `sigma_y` 的标准差单位须与 y 轴量纲一致。
- 秩亏/触界/相对模式自由度不足时 `covariance=null` 且有 `covarianceNote`;`.cov`/`.se`
  属性访问报错说明,不伪造置信区间。绝对噪声在 `dof=0` 时仍按 `(JᵀWJ)⁻¹` 给协方差并说明。
- 未实现:置信区间轮廓、多响应/隐式模型、双轴 ODR 分组、加权 LM 的约束优化更高级策略
  (当前活跃集+投影对触界测试足够)。

### 验证命令与真实结果（R3.0 收尾）

| 命令 | 真实结果 |
|---|---|
| `moon check` | 0 errors，133 warnings（既有 114 + 新增未使用辅助告警；无 error） |
| `moon test --target native` | 80 passed, 0 failed（含 fitnl 10 组白盒） |
| `moon test --target js src/core/{numeric,lang,export,protocol,text}` | 80 passed, 0 failed |
| `moon build --target native` | 通过 |
| `node scripts/build-kernel.mjs` | 通过 |
| `node tests/acceptance/r3.mjs` | 51 passed, 0 failed（协议 batch/JS 一致 + Chrome 端到端 + 样例重载一致） |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed |

### 未完成项（如实记录，资源不足，未用占位冒充）

- **R3.1–R3.2 数据与交互**:已完成并通过验证,详见下方 `## R3.1–R3.2 数据与交互(已完成并验证)` 节。
  (R3.0 收尾时的历史状态记录:当时尚未实现导入/掩码/交互工作流。)
- **R3.3 光谱**:`moonspectralprep` 许可/功能核查、显著性寻峰、背景扣除、Gaussian/Lorentzian/Voigt
  多峰联合拟合与 FWHM/面积——**未开始**。当前 `fitnl` 的多参数模型引擎可作为后续基础。
- **R3.4 MoonEIS**:尚未核对 `impedance.py` 具体版本/依赖许可、未实现复阻抗/串并联树/R-L-C/CPE/
  Warburg/Lin-KK 与频率采样验证——**未开始**。
- **R3.5–R4**:共享误差源的 `JΣJᵀ` 协方差与拟合结果接入、A/B 类评定/预算表/固定种子蒙特卡洛、
  FFT/功率谱/ODE/系统辨识——**未开始**。（既有 Cairn 测量量一阶同源误差传播仍保留，未扩展。）
- R3.0 自身限制见 `docs/FITTING.md` 末尾（双轴 ODR 仅单组、无置信区间轮廓/多响应/隐式模型等）。
- 未提交、未推送、未改 `LICENSE`；未覆盖其他工作；旧 `fit`/`deming`/文档兼容性由既有验收套件回归验证。

### 下一步

- R3.3 光谱:先核查 `moonspectralprep` 功能与许可,再实现寻峰/背景扣除/Gaussian/Lorentzian/Voigt
  多峰联合拟合与 FWHM/面积;当前未开始。
- R3.4 MoonEIS、R3.5–R4:当前未开始(详见上方未完成项)。

## R3.1–R3.2 数据与交互（已完成并验证）

### 修改

- `src/core/lang/r31_io.mbt`(新增):CSV/TSV 记录解析(引号/`""` 转义/内嵌分隔符与换行/
  CRLF/BOM,原始物理行号)、`import_preview` 预览结构、`dataset["名"]` → `VTable`
  (第一列 `row` 原始行号;缺测保留不压缩;列名/单位映射、重复表头去重、`errorOf` 误差列合并为
  1σ 测量量、`ignore` 跳过)。
- `src/core/lang/r31_mask.mbt`(新增):`mask[表,"条件"(,"keep"|"exclude")]` 条件词法/递归下降
  解析与三值逻辑(缺测比较为 unknown:keep 不保留、exclude 不误排);`col[表,"列"]`;
  `sortby[表,"列","asc"|"desc"]`(稳定排序、缺测末尾、保留原行键);`scatter[表,"x","y"]` /
  `scatter[表]` 生成 `chart_kind="dataset"` 图(保留误差测量量供误差棒)。
- `src/core/lang/r31_calc.mbt`(新增):`interp[x,y,xq]`(重复 x 取均值、线性、不外推返回缺测、
  标量/数组查询、单位保留)、`diff[x,y]`(非均匀三点二阶/两端二阶、重复 x 合并、缺失位保留、
  输出 y/x 单位)、`trapz[x,y]`(非均匀梯形、剔除缺失后连接有效点、输出 x·y 单位)。
- `src/core/lang/types.mbt`:新增 `DatasetColumnSpec`/`DatasetSpec`;`RunOptions` 末尾追加
  `datasets`(默认空,旧构造/旧请求不变)。
- `src/core/lang/parser.mbt`/`interp.mbt`/`tables.mbt`:注册并分派 `dataset/mask/col/sortby/
  interp/diff/trapz`;`scatter[表,"x","y"]` 分支;单/多参数表散点保持旧语法兼容。
- `src/core/protocol/protocol.mbt`/`reexports.mbt`:run 请求解析 `datasets`;新增
  `op="import_preview"`;新增 `op="run_batch"`(每项独立空环境,失败隔离,保留全部 items)与
  `handle_batch_array`;导出新类型。
- `src/batch/main.mbt`:新增 `batch --batch <file|->`(JSON 数组请求,隔离失败,退出码 0/1)。
- `src/web/js/r31-data.mjs`(新增,纯函数):`settings.datasets` 规范化/白名单;预览→数据集规格与
  映射;框选/区间条件生成;`mask[...]` 表达式解析/最小改写;`scatter` 数据表定位与改写。
- `src/web/js/r31-ui.mjs`(新增):CSV/TSV 导入预览/列映射/缺测标记对话框(原始行号表、单位与
  误差列选择、替换同名数据集时沿用旧映射、替换提示与按钮)。
- `src/web/js/app.mjs`:导入/替换数据文件入口与任务菜单项;`settings.datasets` 持久化与 run 请求
  `datasets`;确认导入创建数据集单元格(可选自动散点图);框选/区间掩码生成/更新可编辑表达式、
  改表达式同步、会话内撤销栈;`sourceLooksLikeChart` 识别赋值形式;数据集图标签。
- `src/web/js/charts.mjs`:误差棒 SVG(测量量不确定度换算轴单位,`data-errorbar-count`)、主图
  十字游标与最近点读数(data-cursor-*)、残差子图游标(readout)、dataset 图模式与掩码栏
  (区间选择/区间排除/框选排除/撤销掩码)。
- `src/web/js/store.mjs`:导入重放请求携带 `settings.datasets`;导出/任务记录随 settings 保留。
- `src/web/index.html`/`src/web/css/app.css`:数据文件选择器;导入对话框/掩码栏/游标/误差棒样式。
- `examples/sample.csv`、`examples/sample2.csv`、`examples/r31-data.cmeasure`(新增中文模板:
  数据集→掩码→拟合→积分/微分/插值→排序→带误差棒散点图)。
- `docs/R31-DATA.md`(新增):R3.1–R3.2 语法、语义、批处理、限制。
- `src/core/lang/r31_wbtest.mbt`(新增 5 组白盒);`tests/acceptance/r31.mjs`(新增 79 项协议+
  批处理+store+Chrome 端到端)。
- `src/core/lang/{curves,labels}_wbtest.mbt`:RunOptions 字面量补 `datasets: []`。
- `moon` 生成的 `src/core/lang/pkg.generated.mbti` / `src/core/protocol/pkg.generated.mbti`
  随公开符号更新(未手改)。

### 关键实现决定与真实限制

- 数据源统一为文档 `settings.datasets`(原始文本+映射)→ `dataset["名"]` 表;掩码/排序/列/散点/
  拟合/积分都引用同一表达式单元格,修改掩码/排序表达式即整页重算同步图形;数据集原文随文档保存,
  重载、导出再导入与 JS/原生 batch 响应逐字节一致。
- 缺测语义:数据集缺测/非数值文本保留行并标记缺测;掩码比较三值逻辑;`exclude` 仅排除确定真值,
  unknown 行保留。`interp` 不外推返回 `_`;`trapz` 剔除缺测后连接剩余有效点(非分段积分)。
- 掩码表达式前端最小改写条件(保留赋值/注释外结构);同模式下 keep 替换条件、exclude 取并集,
  模式不同时链式新建 `mask[上游掩码,...]` 插入图表前并改写 `scatter` 数据表;撤销栈仅会话内。
- 限制:数据集仅数值列(文本按缺测);误差仅独立 1σ 列,不支持相关/非对称误差;条件不支持函数/
  单位字面量(按列显示单位比较);`scatter[表,x,y]` 列名需字符串字面量;大文件表格一次渲染全部
  行(预览最多 200 行);`mask` 撤销栈重载后清空;导出 TikZ/LaTeX 对 dataset 图沿用普通散点路径。
- 未实现(R3.1–R3.2 范围外的已知缺口):多轴/非对角误差、分段积分、插入/删除数据集行的专用 UI
  (可直接编辑 CSV 替换或表达式),非数值类别轴;R3.3+ 全部未开始。

### 验证命令与真实结果（R3.1–R3.2 收尾）

| 命令 | 真实结果 |
|---|---|
| `moon check` | exit 0, 0 errors, 136 warnings(现有 unused 类告警,无 error) |
| `moon build --target native` | 通过(`_build/native/debug/build/src/batch/batch.exe`) |
| `node scripts/build-kernel.mjs` | 通过(`src/web/js/kernel.js` 生成) |
| `moon test --target native` | **85 passed, 0 failed**(原 80 + R3.1 5 组白盒) |
| `moon test --target js src/core/{numeric,lang,export,protocol,text}` | **85 passed, 0 failed** |
| `node tests/acceptance/r31.mjs` | **79 passed, 0 failed**(JS/batch 一致、引号 CSV/TSV、缺测/行号、掩码/排序后掩码、重复 x interp、diff/trapz、错误诊断、run_batch/CLI --batch 隔离失败、同名数据集/同名拟合隔离、store datasets 重放、真实 Chrome 导入/映射/光标/误差棒/残差游标/掩码生成-编辑-撤销-同步/重载/模板换数据) |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/r3.mjs` | 51 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed |

- 补测说明:同名拟合隔离在 `r31_wbtest.mbt`(r1/r2 参数/预测)与 `r31.mjs`(r1/r2 参数、预测、
  残差、协方差互不覆盖)及 `run_batch` 同名数据集不同文本互不串用均有断言。
- 未提交、未推送、未改 `LICENSE`;未覆盖其他工作;旧 `fit`/`deming`/文档兼容性由既有套件回归验证。
