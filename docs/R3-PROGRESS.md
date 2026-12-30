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
- **R3.3 光谱**:已完成并通过验证,详见下方 `## R3.3 光谱分析(已完成并验证)` 节。
- **R3.4 MoonEIS**:尚未核对 `impedance.py` 具体版本/依赖许可、未实现复阻抗/串并联树/R-L-C/CPE/
  Warburg/Lin-KK 与频率采样验证——**未开始**。
- **R3.5–R4**:共享误差源的 `JΣJᵀ` 协方差与拟合结果接入、A/B 类评定/预算表/固定种子蒙特卡洛、
  FFT/功率谱/ODE/系统辨识——**未开始**。（既有 Cairn 测量量一阶同源误差传播仍保留，未扩展。）
- R3.0 自身限制见 `docs/FITTING.md` 末尾（双轴 ODR 仅单组、无置信区间轮廓/多响应/隐式模型等）。
- 未提交、未推送、未改 `LICENSE`；未覆盖其他工作；旧 `fit`/`deming`/文档兼容性由既有验收套件回归验证。

### 下一步

- R3.3 光谱已于 2026-12-29 完成并验证(见下文 R3.3 节),其上文历史状态已更新。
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

## R3.3 光谱分析（已完成并验证，2026-12-29）

### 生态与许可核查

- 核查 `Qjoy127/moonspectralprep`（GitHub <https://github.com/Qjoy127/moonspectralprep>，
  Mooncakes 0.2.0/0.3.5）：LICENSE 为 MIT（Copyright (c) 2026 Qjoy127），功能为光谱**预处理**
  （Whittaker 惩罚基线 AsLS/arPLS/airPLS、SNIP、区间多项式背景、Savitzky–Golay/局部平滑导数、
  SNV/MSC、插值/裁剪/批次管线），README 明确不提供 FFT、centroid/峰匹配、寻峰或多峰拟合。
  决定不复制/不依赖其源码（不能覆盖 R3.3 的寻峰/多峰/面积/FWHM 要求），仅将公开算法思想独立实现；
  来源与边界记录到 `SOURCES.md`，未新增第三方声明或 vendored 目录。

### 修改

- `src/core/lang/r33_spectral.mbt`（新增，约 2.8k 行）：光谱纯 MoonBit 内核。
  - 数据预处理：排序、成对跳过缺测、重复 x 取均值、单位量与量纲保留、合并后横向退化诊断。
  - 背景扣除 `baseline`：AsLS（二阶差分 Whittaker，五对角对称正定 LDLᵀ O(n) 求解，
    `(W+λDᵀD)z=Wy` 非对称权重迭代）、SNIP 峰裁剪（索引半窗）、稳健线性（非对称加权直线）。
  - 显著性寻峰 `peaks`：局部极大值（平台取中点、端点不算）、地形突出度、左右半突出度交点
    线性插值与 `width_half_prom`、二阶差分 MAD 自动噪声（可 `noise=` 覆盖）、
    `min_prominence`/`min_snr` 阈值；返回 `VTable`（峰号/索引/x/height/prominence/snr/left/right/
    width_half_prom/base_level，保留 x/y 单位）。
  - 多峰联合拟合 `peakfit`：Gaussian/Lorentzian（解析导数）与真 Voigt（Faddeeva `w(z)` 幂级数
    + Laplace 连分数，解析 `w'(z)` 导数；`FWHM` 数值二分、面积解析归一化）；线性背景可联合拟合
    或 none/asls/snip 预扣；`init` 显式初值或自动初始化（检测局部极大值不足 N 时报错并提示）；
    列缩放阻尼 LM（增广 `[Jw; sqrt(λD)]` Householder QR 步，不形成/显式求逆法方程；宽度正下界）；
    列主元 QR 协方差与 SE（绝对 `sigma_y` 不缩放 / 等权按 RSS/dof；秩亏、触界、dof 不足时不报告并
    说明）；相邻峰中心距小于平均模型 FWHM 时在 `message` 追加「分辨提示」。
  - 结果写回 `VChart`（`chart_kind="fit"`、`spectrum` 元数据、总拟合/各峰分量/背景曲线、观测点、
    残差子图坐标）与 VChart 属性访问（`.chi2/.rss/.dof/.n/.skipped/.iterations/.rank/.covavailable/
    .converged/.cov/.centers/.heights/.fwhm/.areas/.sigmas/.gammas/.baseline/.baselineb0/
    .baselineb1/.pred/.resid/.x/.y`，带单位时返回测量量数组）。
- `src/core/lang/types.mbt`:新增 `SpectrumPeakInfo`/`SpectrumFitInfo`，`ChartData` 末尾追加
  `spectrum : SpectrumFitInfo?`（旧字段/旧 JSON 不变）；同步全部旧构造处补 `spectrum: None`。
- `src/core/lang/parser.mbt`/`interp.mbt`:注册并分派 `baseline`/`peaks`/`peakfit`。
- `src/core/lang/arrays.mbt`:VChart 属性先查 `fitnl`，未命中再查 `spectrum`。
- `src/core/lang/serialize.mbt`:`VChart` 输出新增 `spectrum` 全量 JSON（模型/背景/峰参数±SE/
  FWHM/面积/残差/协方差/状态/说明/单位）。
- `src/core/protocol/reexports.mbt`:导出 `SpectrumPeakInfo`/`SpectrumFitInfo`。
- `src/web/js/charts.mjs` + `src/web/css/app.css`:解析 `spectrum` 并在曲线面板显示中文摘要
  （模型/背景/权重、每峰 center/height/σ/γ/FWHM/面积、有效点/自由度/卡方/背景参数/协方差说明/
  收敛/分辨提示），复用残差子图渲染；`examples/r33-spectra.cmeasure` 页面渲染摘要、残差子图、
  4 条曲线与寻峰表。
- `examples/r33-spectra.cmeasure`（新增中文样例，内嵌合成斜背景双高斯谱数据集）：数据集→列→
  AsLS 背景→显著性寻峰表→Gaussian 双峰+线性背景联合拟合→`fit.chi2/.fwhm/.areas/.converged`。
- `SOURCES.md`:记录 moonspectralprep 核查结论与未复制声明。
- `docs/R33-SPECTRA.md`（新增）:语法、算法、区分概念、真实数值结果与限制。
- `src/core/lang/r33_wbtest.mbt`（新增 8 组白盒）、`tests/acceptance/r33.mjs`（新增 69 项：JS/原生
  batch 一致、背景/寻峰/弱峰/不可分辨、Gaussian/Lorentzian/Voigt 数值与公式、单位/缺测/错误诊断、
  样例重载与真实 Chrome 页面摘要/残差/曲线/寻峰表/重载）。

### 关键实现决定、真实验证结果与限制

- 验证数据（样例 `r33-spectra.cmeasure`，`0.4+0.15x+2.2G(1.8,0.22)+1.4G(3.2,0.32)`，61 点）：
  Gaussian 联合拟合 `chi2=2.16e-28`、`dof=53`、5 次迭代收敛；恢复 `center=1.8/3.2`、
  `height=2.2/1.4`、`σ=0.22/0.32`、`b0=0.4`、`b1=0.15`；`FWHM=0.5180604099/0.7535424144`、
  `面积=1.2132080849/1.1229694670`。同一数据寻峰表 `width_half_prom=0.4868914798/0.6956052473`
  （半突出度宽是测量量，明显不等于模型 FWHM；文档与列名均区分）。
- 独立参考核对：Faddeeva `w(i)=e·erfc(1)=0.427583576155807`(<1e-8)；γ→0 退化 Gaussian
  FWHM/面积因子误差 <1e-5；σ→0 退化 Lorentzian 误差 <1e-4；真 Voigt 用独立 JS 数值卷积生成，
  四参数/背景恢复误差 <2e-4，FWHM 与 Olivero 近似差 <1%，面积差 <2e-3；Gaussian/Lorentzian
  FWHM/面积与解析公式差 <2e-3。
- 弱峰/不可分辨：平背景 0.04 弱峰在 `min_snr=0` 检出 3 峰、`noise=0.1;min_snr=3` 过滤为 2 峰；
  中心距 0.25(σ=0.3,平均 FWHM≈0.706)双峰寻峰合并为 1，`peaks=2` 自动初始化明确拒绝（提示仅找到
  1 个局部极大值），强制 `init` 双峰在无噪声精确数据上数学可分解（status ok），确定性微噪声下
  `message` 含「分辨提示」，面积/翼部参数强相关。斜背景上极弱峰可能无法形成局部极大值，应先
  扣背景并结合阈值/噪声参数复查。
- 限制（如实）：AsLS/SNIP 按采样索引工作（近似均匀网格；SNIP 边缘不补点）；稳健线性是近似下
  包络（无噪合成上截距误差约 1.7e-3 量级）；寻峰不处理肩峰/二阶导数峰；`peakfit` 仅单组同模型
  N 峰、无固定/上下界/混合模型/共享宽度、`sigma_y` 仅正标量绝对噪声；预扣背景固定不联合优化；
  无轮廓置信区间（仅线性化协方差/SE，等权模式无噪数据 SE 极小）；Voigt 四参数强相关需合理初值；
  前端仅摘要/残差/曲线/表格，无专门峰标记拖拽或独立光谱工具栏。
- 回归/构建命令与真实结果（R3.3 收尾，最终源码）：
  - `moon check`:exit 0，0 errors，136 warnings（与 R3.1–R3.2 收尾同为 136，无新增告警）
  - `moon test --target native`:**93 passed, 0 failed**（原 85 + R3.3 8 组）
  - `moon test --target js src/core/{numeric,lang,export,protocol,text}`:**93 passed, 0 failed**
  - `moon build --target native`:通过；`moon build --target js src/kernel` + `node scripts/build-kernel.mjs`:通过
  - `node tests/acceptance/r33.mjs`:**69 passed, 0 failed**
  - `node tests/acceptance/core.mjs`:178 passed, 0 failed
  - `node tests/acceptance/regression.mjs`:189 passed, 0 failed
  - `node tests/acceptance/r3.mjs`:51 passed, 0 failed
  - `node tests/acceptance/r31.mjs`:79 passed, 0 failed
  - `node tests/acceptance/store.mjs`:19 passed, 0 failed
  - `node tests/acceptance/cli.mjs`:37 passed, 0 failed, 0 skipped
  - `node tests/acceptance/copy-group.mjs`:31 passed, 0 failed
  - `node tests/acceptance/ui.mjs`:137 passed, 0 failed
  - `node scripts/export-demo.mjs`:34 passed, 0 failed（运行该脚本刷新了
    `examples/generated/*` 的生成时间戳与 PDF 字节大小，属脚本产物）
- 未提交、未推送、未改 `LICENSE`；R3.1–R3.2 未提交修改保留；旧 `fit`/`fitnl`/`deming`/文档兼容性
  由旧验收套件回归验证。R3.4 MoonEIS、R3.5–R4 仍未开始（见上文未完成项）。

## R3.3.1 数值可靠性修复（2026-12-30，已完成并验证，待独立复审）

详细审计、算法、反例对照、精度统计、协方差场景与性能数据见 `docs/R331-NUMERICAL-AUDIT.md`。

### 修改

- `src/core/lang/r33_spectral.mbt`：
  - Faddeeva 改为纯 MoonBit 分区域实现：A `|z|<=1.5` 奇偶递推+Neumaier 补偿幂级数；B `1.5<|z|<10`
    Weideman (1994) N=48 有理逼近（保留复合 32×16 Gauss–Legendre Fourier 积分为内部交叉验证）；C `|z|>=10`
    渐近展开（最优截断/相对收敛/500 步上限诊断）并直接对渐近级数求导；负实部对称映射、实轴显式
    `Re w(x)=e^{-x²}`、Smith 缩放复除法/倒数；仅支持上半平面 `Im(z)>=0`。
  - Voigt 归一化分母 `Re[w(z0)]` 及其 σ/γ 偏导每峰每参数向量预计算一次；新增模型求值缓存，残差只求值、
    Jacobian 同时求值+解析导数、FWHM 复用归一化分母，减少临时数组；曲线/分量共用缓存。
  - P1 统计有效性：`optimizer_converged` 与统计量可用性分离；仅 `optimizer_converged && rank==npar &&
    !any_bound && covariance_numerically_valid && (absolute_sigma || dof>0)` 报告协方差/SE；未收敛/
    秩亏/触界/自由度不足/数值失败时协方差与全部 SE 为 null，`.cov` 返回诊断；清理重复不可达分支。
  - 诊断字段 `optimizerConverged`、`functionEvaluations` 写入 `SpectrumFitInfo`/序列化；`.converged`
    只表示优化器收敛。
- `src/core/lang/r331_probe.mbt`（新增）+ `src/core/protocol/protocol.mbt`：内部测试探针
  `op="r331_probe"`（Faddeeva 生产/积分引擎、Voigt 数值与导数诊断），不改变用户语言表面。
- `src/core/lang/types.mbt`/`serialize.mbt`：追加 `optimizer_converged`/`function_evals`。
- `src/core/lang/r331_wbtest.mbt`（新增 4 组白盒）、`tests/acceptance/r331.mjs`（新增 32 项，JS/native
  双目标），覆盖 Faddeeva 11625 点、Voigt 13 组、强制拟合 12 组、额外 120 组固定种子对照、协方差 7 类场景。
- `scripts/reference/r331_scipy.py`（独立生成 `tests/fixtures/r331/{faddeeva,voigt,peakfit}.json`，
  记录 Python 3.14.6 / NumPy 2.5.1 / SciPy 1.18.0 / mpmath 1.3.0 与固定种子 331000；不使用 MoonBit 输出）；
  `tests/fixtures/r331/benchmark.json` 与 `scripts/bench-r331.mjs`（修复前后同数据集性能对照）。
- `docs/R331-NUMERICAL-AUDIT.md`（新增完整审计记录）；`docs/R33-SPECTRA.md` 同步 Faddeeva/统计量/限制说明。

### 验证命令与真实结果

| 命令 | 真实结果 |
|---|---|
| `moon check` | exit 0，0 errors（既有未使用告警保留） |
| `moon test --target native` | 97 passed, 0 failed（原 93 + R3.3.1 4 组） |
| `moon test --target js src/core/lang` | 81 passed, 0 failed |
| `moon build --target native` | 通过 |
| `moon build --target js src/kernel` | 通过 |
| `node scripts/build-kernel.mjs` | 通过 |
| `node tests/acceptance/r33.mjs` | 69 passed, 0 failed |
| `node tests/acceptance/r331.mjs` | 32 passed, 0 failed（JS/native） |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/r3.mjs` | 51 passed, 0 failed |
| `node tests/acceptance/r31.mjs` | 79 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed（刷新 `examples/generated/*`） |

- P0 反例与强制 Voigt 回归全部通过（γ=0.0001 修复后相对误差 8.5e-12，γ=0.01 为 1.7e-16，γ=0.5 为 0；
  强制 12 组含 5%/10%/20% 初值全部恢复）；Faddeeva 11625 点 JS/native 失败 0，最大绝对误差
  `1.978e-15`、最大相对误差（|ref|>=1e-8）`1.695e-9`。
- 性能较修复前提升：101/1001/10001 单峰与三峰 Voigt 的 JS/native 中位耗时加速约 2.2–6.9×，迭代/函数求值
  次数不变；详见 `docs/R331-NUMERICAL-AUDIT.md` §7.2。
- 本阶段未做 UI 原生化、未扩展 R3.4、未改许可证、未提交/推送/回滚；等待独立复审。
