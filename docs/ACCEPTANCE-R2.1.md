# Cairn Measure R2.1 · 验收报告

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

需求：[docs/DSH-Cairn-Measure-R2.1.md](docs/DSH-Cairn-Measure-R2.1.md)。契约/裁决：
[docs/R2.1-CONTRACT.md](docs/R2.1-CONTRACT.md)。本报告只记录**实际运行过**的证据；未运行项在
「已知边界/未验证」明确列出，不写成通过。R2.1 保留 R2 全部接口/数据/历史，未改 LICENSE、未 push。

## 0. 交付物与运行方式

- 代码与文档都在相邻仓库 `C:\workspace\Projects\cairn-measure`（`main`）。任务目录只放指令副本。
- 启动页面（离线）：`python -m http.server 8787 --directory web` → <http://127.0.0.1:8787/>。
  退出：终端 `Ctrl+C`、关标签页。
- 重建内核：`$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"; moon build --target native; node scripts/build-kernel.mjs`。
  仓库已含最终构建的 `web/js/kernel.js`（MoonBit → JS）与 `_build`（ignored）。
- 演示文档：[examples/r2.1-demo.cmeasure](examples/r2.1-demo.cmeasure)（10 格，9 标签=5 表达式+4 编辑器、
  8 个 refBindings 块、5 条图注/表注、c_fit 一个 UI 图层、c_model 一条图层 override）。
  辅助：`examples/r2.1-poles.cmeasure`、`r2.1-t2-axis.cmeasure`、`r2.1-bindings.cmeasure`。
- 可直接查看的实际导出：
  - 整篇报告 [examples/generated/r2.1-demo-report.tex](examples/generated/r2.1-demo-report.tex) +
    [PDF](examples/generated/r2.1-demo-report.pdf)（真实 demo 内核采样 + C 预览模型 + D 编号 + B 导出；
    480KB，4 幅图/1 表/2 正文段，7 个曲线段 addplot + 2 个散点 addplot，XeLaTeX 两遍干净）。
  - 单图 standalone：[r2.1-demo-model-standalone.tex](examples/generated/r2.1-demo-model-standalone.tex)
    （+PDF）、[r2.1-demo-plot-standalone.tex](examples/generated/r2.1-demo-plot-standalone.tex)（+PDF）。
  - TikZ 片段：[r2.1-demo-model-snippet.tex](examples/generated/r2.1-demo-model-snippet.tex)。
  - 导出单元/真实编译产物：`examples/generated/r2.1-{report,figure,figure-en,figure-snippet,refs}.tex`；
    验证摘要 `r2.1-export-verify.json`、`r2.1-demo-export-verify.json`。
- 可重放脚本：
  - `node scripts/r21-export-live.mjs`（从 demo 重放→预览模型→figure_tikz/report_latex→XeLaTeX 两遍；34 检查）
  - `node scripts/r21-export-demo.mjs`（4 份 TeX 覆盖中/英、图/表/引用/未包含引用；121 检查）
  - `python scripts/derive-trig-projection.py`（复现 sin/cos 正交投影系数与误差）

## 1. 实际验证命令与结果（最终 main，2026-12-26）

```text
moon check                                        0 errors（既有 warnings；moon 因 warnings 退出码 1）
moon test --target-dir target/r21-lead            264 passed, 0 failed
moon test --target js --target-dir target/r21-lead-js src/core
                                                  264 passed, 0 failed
node tests/acceptance/r2.1-lead-acceptance.mjs    151 passed, 0 failed
node tests/acceptance/r2.1-figure-modules.mjs     195 passed, 0 failed
node tests/acceptance/r2.1-refs-modules.mjs       582 passed, 0 failed
node tests/acceptance/r2-lead-acceptance.mjs      189 passed, 0 failed
node tests/acceptance/r2-d-modules.mjs            88 passed, 0 failed
node tests/acceptance/r2-e-modules.mjs            147 passed, 0 failed
node tests/acceptance/lead-acceptance.mjs         48 passed, 0 failed
node tests/e2e/e2e-r21-store.mjs                  38 passed, 0 failed
node tests/e2e/e2e-run-all.mjs                    2/2 scripts（e2e-run 37 passed + e2e-store 23 passed），SKIP 0
node scripts/r21-export-demo.mjs                  121/121 checks passed
node scripts/r21-export-live.mjs                  34 passed, 0 failed
node tests/acceptance/r2.1-browser.mjs            120 passed, 0 failed（真实 Chrome + Worker 内核 + store）
node tests/acceptance/r2.1-group-copy-browser.mjs 31 passed, 0 failed（复制组:组内跟随/组外保留/重开）
node tests/acceptance/r2-d-browser.mjs            126 passed, 0 failed, 0 skipped-sections
node tests/acceptance/r2-e-browser.mjs            152 passed, 0 failed, 0 skipped
node tests/acceptance/r2-demo-browser.mjs         21 passed, 0 failed
node tests/acceptance/r2-clear-undo-browser.mjs   5 passed, 0 failed
node tests/acceptance/browser-smoke.mjs           12 passed, 0 failed
node tests/acceptance/browser-accept2.mjs         16 passed, 0 failed
node tests/acceptance/web/check-*.cjs             资源 + 12 / 45 / 30 / 38 / 15 全部通过
```

> `moon test --target js` 不带包范围会碰 native-only `cmd/batch`（R2 已有边界）；`src/core` 的 JS 目标
> 264 项全过。`moon check/test` 在本仓库有既有 warnings（退出码 1），输出为 0 errors / failed:0，
> 不是测试失败（R2 基线同样）。浏览器只覆盖桌面 Chrome headless。

## 2. 逐条需求验收

### 2.1 一次完整操作（首例）

| 要求 | 结果 | 证据 |
|---|---|---|
| `y = {0,1.1,3.9,_,16.2}`、`it = t in 0..4`、`label["obs",table[...]]`、`label["fit",scatter[...]]`、`curve[ref["fit"],{t^2,1.01*t^2}]` 可重放 | ✅ | `r2.1-demo.cmeasure`；`r2.1-lead-acceptance` §A；`r21-export-live`；浏览器 `r2.1-browser` |
| 首例 4 个散点、2 条覆盖 [0,4] 曲线 | ✅ | lead-acceptance：fit 点 x=[0,1,2,4]；c_model 4 点 + 恰好 2 曲线（id `c_model:curve:0/1`），domain 0..4，端点/中间采样覆盖；live 导出 4 scatter addplot=4 coords + 2 curves；浏览器 DOM |
| t=3 无实测点但两条函数都存在 | ✅ | lead-acceptance：无 x=3 实测点；两曲线 `segSpans(c,3)` 且 t≈3 处 y≈9/9.09；live 模型/报告坐标 |
| 表注/图注可键入 `ref["…"]`，显示可点击“图 1/表 1” | ✅ | demo captions；浏览器：c_obs 表注 chips [图 1, 图 2]；c_fit 图注 [表 1, 公式 1, 图 1 · 拟合主曲线]；点击跳转/返回；live 报告 `\protect\ref` |
| 独立绘图 `plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]` | ✅ | lead-acceptance §B；live：2 曲线、domain [0,3.14]、0.3–1.4 之间各数百内点；浏览器 DOM |

### 2.2 通用标签与引用

| 要求 | 结果 | 证据 |
|---|---|---|
| 所有可定位对象（计算行、公式、结果、表格、图形、图层）都能从详情加 label | ✅ | 核心 `LabelInfo.kind` 6 类；页面详情「标签与引用」+ 标签管理（行/公式/结果/表格/图形/图层，图层下拉选 `layerId`）；D 模块测试；浏览器 6.x：c_fit 加图层标签/编辑器标签、c_obs 加行标签等；demo 覆盖 6 种 kind |
| `label["名",表达式]` 保留返回值、只求值一次 | ✅ | `tests_r2_labels.mbt`：kind/值不变、测量源不变；`label["fit",scatter]` 仍为 scatter；浏览器/核心响应 |
| 其他对象由编辑器绑定已有稳定 ID，不改赋值/定义语法 | ✅ | 页面只写 `labels` 元数据（demo 中 lbl_fitline/lbl_layer_fit/lbl_row_y/lbl_result_it 未改源文）；`r2.1-refs-modules` |
| 标签名中文/字母/数字/短横线/下划线、项目内唯一、独立变量名 | ✅ | `r2_valid_label_name`（核心）+ `validLabelName`（D）+ 同名不同格诊断；`obs = 7` 与 `label["obs",…]` 并存测试；`拟合主曲线`/`实验-1_a` |
| `ref["名"]` 正文/注释/图注/表注导航；图表参数位置返回类型明确句柄；不复制/不重算/不把编号当数值 | ✅ | `VRef` + `r2_resolve_ref_value`；`r2.1-lead-acceptance` §H；D `resolveRefText`/`renderRefText`；`1 + ref["1"]` 报 params（不是数值） |
| 输入补全、悬停预览、点击跳转、返回来源、查看“哪些对象引用了我” | ✅ | 浏览器：图注 `ref["` Tab 补全、源码 ref 补全；chip 点击/返回；悬停 title；详情反链（被引用 N 处）+ 标签管理；`backlinks` 模块测试 |
| 允许前向文字引用和图表互引 | ✅ | demo 表注↔图注互引、正文引用前文/后文；D 前向（未绑/null 按名）测试；浏览器前向 caption 引用新标签 |
| 计算依赖单独查环 | ✅ | `r2_labels.mbt` r21_check_cycles（只扫表达式 ref，注释不算）；lead-acceptance §H：`label["a",ref["b"]]`/`label["b",ref["a"]]` → params“计算依赖成环 c0 → c1 → c0”；注释/文字互引不成环 |
| 禁止重放时重复追加图层 | ✅ | 内核无状态、overlay 按 id 替换；lead-acceptance §F/G：重放同请求结果完全相同、仍 1 层；浏览器 reload/两次 run 层数不增；live 重放 |
| 编号按当前文档顺序分类自动生成；移动只改编号 | ✅ | D `computeNumbering`（表/图/行/公式/结果，图层=图号+图层名）；模块 582 测试（reorder 只改编号）；浏览器重排后编号/chips 更新；demo 编号 表1/图1..4/行1/公式1/结果2/图1·拟合主曲线 |
| 重命名按 ID 更新引用及源文、不替换普通文本 | ✅ | D `renameLabel`（只改绑定 token 与 `label["旧",…]`）；浏览器 6.5 `obs→观测表`：源文 label 定义、8 处 caption、正文/注释 token 更新，未绑定的 fit/model 普通文本不动；`.ren` 断言；未改名引用仍有效 |
| 删除保留失效提示与重绑定；不能静默指向新建同名对象 | ✅ | D 严格按 `refBindings.labelId` 解析 + id 不复用修复；浏览器 6.6–6.9：删表达式标签→源文还原 `table[...]`、引用“失效引用:观测表”、旧 labelId 保留；新建同名 editor 标签→旧引用仍失效→重绑恢复；D 回归（lbl_1→lbl_2）；lead-acceptance 无法静默（绑定为空时） |
| 撤销、复制、保存、重开、导入后保持关系 | ✅ | 浏览器：撤销删除恢复标签/源文/引用；刷新重开标签/图注/绑定/编号/图层数不变；复制任务保留关系；store 测试 import/duplicate/restore/export/commit；`r2.1-refs-modules` 组复制映射 |
| 复制整组对象：组内引用跟随副本、组外保持原目标 | ✅ | 页面结果动作「复制组」(`.r2-copy-group`)：复制 c_model/c_fit/c_obs 整组（行+UI 图层/override+标签+图注）；`r2.1-group-copy-browser` 31/31（真实 Chrome）：c_model 副本 `model_副本`(新 id)、外部 `ref["fit"]` 仍指原 c_fit、override 模型A 随副本、图注 obs/fit/wave 仍绑 lbl_obs/lbl_fit/lbl_wave；c_fit 副本 `fit_副本`+UI 图层 u_1→u_2+图层标签 `拟合主曲线_副本`、副本图注图层引用改绑新图层且 obs/fitline 仍指原对象；c_obs 副本 `obs_副本`、fit/model 引用仍指原图；刷新重开后 13 格/17 标签/图层/绑定保持、曲线不重复。D `remapRefsForGroupCopy` 模块测试（自动唯一名/ID、外部 id 保持、冲突拒绝）为底层 |

### 2.3 连续曲线硬约束

| 要求 | 结果 | 证据 |
|---|---|---|
| `plot[f[t],it]` 默认参数作横轴，多表达式花括号 | ✅ | lead-acceptance §B；`tests_r2_figures`；demo c_plot；浏览器 |
| `curve[ref["fit"],f[t]]` 继承目标参数与定义域 | ✅ | lead-acceptance §A（domain/param/单位/散点继承，派生新图不改目标，既有曲线不继承）；live c_model；浏览器 |
| 图形面板“添加函数”，一行一个纵轴表达式；改名/调色/切型/隐藏/移除 | ✅ | C 曲线面板 + 页面接线；`r2.1-figure-modules` 195；浏览器图层增改色/线型/隐藏/移除/恢复；demo u_1、override 模型 A |
| 仅纯表达式、每个参数值返回单个可绘实数/测量中心；与散点同轴检查单位并换算 | ✅ | A 计算：非数值→params/invalid、同量纲换算 m/cm、量纲不合 dimension/invalid；lead-acceptance §E/F；`tests_r2_figures` |
| 只在横轴直接绑定当前参数时允许连续曲线；括号允许，拒绝 x[t]/t^2/2*t/t+0/手动点集；参数散点仍可画 | ✅ | lead-acceptance §D 逐项（(t) 允许；x[t]/t^2/2*t/t+0/手动/`scatter[cos[t],sin[t],it]` 拒绝，参数散点仍 5 点）；`tests_r2_figures`；浏览器 t^2 禁用按钮+原因、文本/导入校验由内核同样拒绝；`r2.1-t2-axis`/`r2.1-bindings` |
| 改变横轴不兼容时保留并暂停、提示；恢复后自动恢复 | ✅ | 内核 overlay paused/恢复（lead-acceptance §F）；浏览器：给 c_fit/c_model 添加 UI 层后改 t^2 → 保留图层 UI、paused 警告、不绘制、不撑轴；改回 t → ok 自动恢复；live/demo |
| 域取实际上下界；显式区间取边界；有限选集先筛选再 min/max；倒序/乱序/重复均可 | ✅ | lead-acceptance §E：{3,1,4,1}→[1,4]；{4,3,2,1,0}→[0,4]；(0..10)[t->t>3]→[4,10]；0..4→[0,4]；选集改动 [0,4]→[1,3] 边界刷新；`tests_r2_figures`；浏览器选集变动刷新 |
| 单位先统一 | ✅ | lead-acceptance §E：`plot[{t*1 m,100 cm*t},…]` yUnit=m、cm 曲线换算（x=1.5→1.5m）；scatter measures + curve m 换算；`tests_r2_figures` |
| 空域、无穷边界、单点域、不相容量纲提示 | ✅ | 空域/单点：lead-acceptance §E 文本拒绝 + overlay paused；量纲不合：dimension/overlay invalid；非有限边界代码分支 + tests（当前语法不能直接产生无穷边界，测试走 helper/直接构造，见边界） |
| 纵轴缺测/图层隐藏不改变参数域；缩放只改视窗 | ✅ | lead-acceptance §A/G：fit t=3 缺测仍域 [0,4]；隐藏层/paused 不改 domain；curveZoom [1,2]：domain 仍 [0,4]、auto 不变、只输出窗口内细化点；浏览器 zoom refine/重置 |
| 实数自适应采样（整数序列也计算中间点） | ✅ | `tests_r2_figures`；lead-acceptance §B：{0,0.3,1.4,3.14} 两曲线各 0.3–1.4 内部 ≥3 点（实际数百）；live：>=50；浏览器 |
| 无效区间/非有限/疑似极点单独处理、断线并提示、禁止跨断点连线 | ✅ | 1/t：2 段 [-1,-0.0625]/[0.0625,1]、无跨 0、无 x=0/NaN/Inf、autoY ±16、breaks“t≈0 疑似极点/无效点(除零)”；lead-acceptance §C、tests_r2_figures、demo c_poles、浏览器；`1/(t-2)` 测试 |
| 控制误差、采样上限与取消；缩放后可细化 | ✅ | `SamplingOptions{tolerance,max_samples}`、budget warning、deterministic tests；默认 1e-9/4096，页面 1e-6；curveZoom tol/100 窗口细化（lead-acceptance §G）；取消沿用 Worker terminate（未改）；`tests_r2_figures` |
| 保存函数与域绑定、参数或公式改变后刷新 | ✅ | `settings.scatterUI.layers` 持久化；公式 `fitLine[t]` 供表达式/曲线使用；重开恢复（浏览器 reload）；改源/选集重跑刷新 |
| 图例和悬停显示函数名、参数、值与单位 | ✅ | C 渲染器：图例名/颜色/线型；SVG hover 信息“函数名 · 参数 t=… · 值 … unit”；`r2.1-figure-modules`；浏览器 hover 信息 |

### 2.4 TikZ 与 LaTeX

| 要求 | 结果 | 证据 |
|---|---|---|
| 两种散点、单/多曲线、混合图均支持复制 TikZ、下载 .tex、整篇 LaTeX | ✅ | 协议 `figure_tikz`/`report_latex`；页面按钮（复制 TikZ/下载 .tex/整篇 LaTeX；任务菜单复制/下载报告）；B 测试覆盖 manual/formula(mixed)/plot/curve；`r21-export-demo` 121、live 34；浏览器导出内容校验 |
| TikZ+PGFPlots，保留原图片导出 | ✅ | TikZ 主体 `tikzpicture/axis/addplot`；SVG/PNG 旧导出保留（C 回归 + 浏览器） |
| 片段给所需导言依赖；独立文件可编译示例；中文 XeLaTeX+ctex | ✅ | snippet 含 pgfplots/compat 注释；standalone ctexart/xelatex 或 article/pdflatex；`r21-export-demo`/live 实际编译；examples/generated |
| figure/table 分别生成，先 caption 后 label；安全 ASCII key；正文生成 ref | ✅ | B 测试 + live 报告断言 caption<label、ASCII key（FNV of labelId）、正文/标题/图注/表注 `\protect\ref`/`\protect\hyperref`；`r2.1-demo-report.tex` 实际检查 |
| 图注表注互引处理移动参数和目录 | ✅ | 报告含 `\tableofcontents` + `\protect\ref`；caption/heading 中 ref 两遍稳定，无 PDF-string token 警告；B `r2.1-report.tex` 互引测试；live demo 表注↔图注互引 |
| 无独立编号的图层引用所属图编号+图层名 | ✅ | UI chip “图 1 · 拟合主曲线”；LaTeX `图~\protect\ref{fig:…}（拟合主曲线）`；live 报告/浏览器 |
| 失效/未包含引用报告、不编造编号 | ✅ | `unresolved` + `??`；B 测试外部引用/未包含图；页面对失效 chip 显示原因+重绑；standalone 跨文档引用报告（不编造）；live 报告 unresolved=[]、aux 全部 key 定义 |
| 坐标来自图表模型，复用预览的有效点/单位/轴限/颜色/标记/图例/断线分段；每段独立、图例不重复；隐藏/缺测/未选中不写 | ✅ | B 测试（隐藏/paused/invalid/empty/removed 省略、多段无重复图例、断线）；live：c_model 3 addplot（1 散点+2 曲线），c_poles 2 段 2 addplot 且仅首段 legend；导出模型来自 C 预览（轴限含 zoom/override）；隐藏/缺测/未选由内核/模型过滤 |
| 可复现数值采样；禁止用户公式/标签直拼任意 TeX 命令；转义标题/单位/图例/注释 | ✅ | 内核确定性采样；TikZ 只写数字/转义文本/白名单颜色/marker/线型；B 转义含 `\input{evil}`/`\end{axis}` 惰性测试；live 无 `ref[`/`\caption` 进绘图主体 |
| 导出矢量指令，不只嵌 PNG | ✅ | 报告全为 `addplot coordinates`/tabular，无 `\includegraphics`（live 断言） |

### 2.5 交付检查（要求列出的具体测试）

| 检查 | 结果 | 证据 |
|---|---|---|
| 首例 4 散点 + 2 曲线覆盖 [0,4]，t=3 无实测点但两函数存在 | ✅ | lead-acceptance §A；live；浏览器 |
| 独立示例 0.3 与 1.4 之间有额外采样点 | ✅ | lead-acceptance §B；live >=50；浏览器 |
| 1/t 跨零断线 | ✅ | lead-acceptance §C；tests_r2_figures；demo c_poles；live；浏览器 |
| 横轴换成 t^2 后禁止叠加 | ✅ | lead-acceptance §D；`examples/r2.1-t2-axis.cmeasure`；浏览器 t^2 禁用/暂停/恢复 |
| 参数选集变动后边界刷新 | ✅ | lead-acceptance §E；tests_r2_figures；浏览器选集边界刷新 |
| 图表重排与改名后互引正确 | ✅ | D 模块（reorder numbering/rename）；浏览器重排/改名：caption chip 编号与文字更新，引用仍指向同 ID |
| 删除与撤销后引用可恢复 | ✅ | D 模块；浏览器删除→失效→撤销→恢复标签/源文/引用；旧引用不接管 |
| 重开后图层数不增加 | ✅ | 内核按 id 合并；浏览器 reload 后 c_fit=1 UI 层、c_model=2 源曲线+override，层数不变；live 重放 |
| 可重放示例和实际导出的 .tex | ✅ | examples/r2.1-demo.cmeasure + examples/generated/r2.1-demo-*（PDF/TEX）；脚本可重跑 |
| 检查坐标数量、分段、图例、交叉引用 | ✅ | lead-acceptance、r21-export-demo、live 断言；报告 aux 9 key 全部定义无重复；TikZ 坐标/段/图例计数检查 |
| 工具链编译至少两遍至引用稳定、检查未定义/重复标签 | ✅ | TeX Live 2026；`r21-export-demo` 4 份、`r21-export-live` 3 份均两遍 exit 0、日志无 undefined/multiply/Rerun/PDF-string 警告；aux label 唯一 |
| 无 TeX 时明确标注未编译 | ✅/不适用 | 本机有 TeX，实际编译；脚本在找不到 XeLaTeX 时会打印 SKIP（不写通过） |
| 按功能提交并报告运行方式、测试结果、未验证部分 | ✅ | Git 历史按主题；本报告 + README + devlog |

### 2.6 用户追加：`sin`/`cos` 改用正交投影多项式逼近

| 要求 | 结果 | 证据 |
|---|---|---|
| 不再泰勒展开，改为积分内积定义的正交投影多项式 | ✅ | `a_math.mbt` 删除旧泰勒；Legendre 正交投影（`⟨f,g⟩=∫_{-1}^{1} f g du`，`c_n=(2n+1)/2∫fP_n`，N=15，奇/偶）→ 高精度换基 → Horner；`scripts/derive-trig-projection.py` 复现；`tests_r2_trig.mbt` 验证投影系数与非泰勒系数差异 |
| 实际替换全部 sin/cos 计算路径 | ✅ | 语言 `sin/cos/tan`、`m_sin/m_cos`、`r2c_m_tan`、常数折叠、AD/nsolve Jacobian 统一；生产代码无 `@math.sin/cos/tan`（测试 oracle 除外） |
| 精度/旧行为不回归 | ✅ | 截断误差 sin 2.6e-21/cos 1.1e-19；double Horner 1.1e-16；`[-20,20]` vs libm max 1.1e-16；sin(0)=0、cos(0)=1、sin(±π/2)=±1、cos(π)=-1；264 项测试全绿（含 R2 nsolve/误差传播/旧验收）；native 与 JS 字节一致 |
| 边界如实记录 | ✅ | `|x|≲2e9` 全精度，之后按 `|x|·2^-53` 退化，`|x|>1e18`/非有限报 domain；README/devlog/R2.1-trig.md |

## 3. 浏览器验收（真实 Chrome headless + Worker 内核）

最终 main 上实际运行（均真实 Chrome + 页面 Worker 内核 + localStorage store；非 mock）：

- `r2.1-browser.mjs` **120 passed / 0 failed**：demo 导入与数学（4 散点+2 曲线、t=3、plot 内部采样、1/t 两段）、
  图注/表注/正文注释 chips 与互引、点击跳转/高亮/图层高亮/返回来源、标签添加/重名定位/重命名只改绑定
  引用与 `label[...]` 源文/删除→失效→新建同名不接管→重绑（图注+源码）/表达式标签删除还原源文/撤销恢复/
  孤儿标签管理/反链、图注与源码 `ref["` 补全（Tab/点击/IME 守卫）、曲线面板添加/改名/调色/线型/隐藏/
  移除/恢复（UI 层与核心层）、zoom refine/reset、t² 禁用→已有图层 paused→改回恢复、选集边界刷新、
  重排编号（c_plot 独立移动）、重开保持（图层数/标签/引用/图注）、复制任务、TikZ 复制/下载 .tex/
  整篇 LaTeX 复制+下载内容校验（4 图/1 表/5 caption/refs/caption<label/无 `??`）。
- `r2.1-group-copy-browser.mjs` **31 passed / 0 failed**：见 §2.2 组复制一行。
- R2 回归（同一最终 main）：`r2-d-browser` **126/0/0 skipped**、`r2-e-browser` **152/0/0 skipped**、
  `r2-demo-browser` **21/0**、`r2-clear-undo-browser` **5/0**、`browser-smoke` **12/0**、
  `browser-accept2` **16/0**；`check-*.cjs` 资源 + 12/45/30/38/15 全通过。
- 截图：[devlog/r21-demo.png](devlog/r21-demo.png)（首屏）、
  [devlog/r21-demo-curves.png](devlog/r21-demo-curves.png)（c_model 混合图 + 曲线面板/图例/图注 chips）。

> 已知 UI 边界（详见 `devlog/R2.1-F.md` §5/§6）：图注编辑区按需显示（已有注或点结果动作
> 「加图注/加表注」），以保持无注旧任务几何/旧像素点击回归；悬停预览用原生 title（无自定义浮层）；
> 旧 R2 截图测试运行后会重写 `devlog/r2-*-shots`（主代理已 `git checkout --` 还原，不提交）；
> `web/js/kernel-mock.js` 仍是降级 mock；`checkDraftAfterOpen` 只比较 cells（草稿恢复可带 refs）。

## 4. 已知边界与未验证项

- 仅桌面 Chrome headless 实测；Firefox/Safari/真机触控/系统级中文 IME 未运行；移动端布局未真机验证。
- 自适应采样为线性插值误差启发式（默认 1e-9/4096，页面 1e-6），非严格区间误差认证；极点/断线判定
  为启发式，极端合法尖峰紧邻断点可能被裁剪；`max_samples` 很小时初始+探测可能先耗尽（保留端点+warning）。
- 默认容差下平滑曲线也可到 4096 点（warning“达到采样上限”）；页面用 1e-6 控制体积（1/t 仍会
  达上限并保留 warning）。TikZ/LaTeX 模型使用页面预览采样点，文件大小随点数（demo 报告 480KB）。
- 文本 plot/curve 的 `name/expr/legend` 用规范化源文（`t ^ 2`、`1.01 * t ^ 2`），非原始空白；
  overlay 保留输入原文。
- 计算引用不可前向（文字引用可前向/互引）；公式体内部 label/ref 属实验边界。
- 表达式标签删除通过页面把源文 `label["名", expr]` 还原为 `expr`；若直接从源文删除而未用页面，
  引用按标签删除处理；编辑器标签删除只删 metadata，不动源文。
- 损坏/部分 target、缺 `layerId` 的图层标签：读取/导入保留为失效状态（可重绑）；store 拒绝
  `kind:""`/未知 kind 导入（仅内存损坏态会出现）；不丢有效数据。
- `sin`/`cos` 全精度约 `|x|≲2e9`；更大参数退化，`|x|>1e18` 报 domain；反三角/exp/ln 仍为 `@math`。
- 单图 standalone 若图注引用未包含对象，LaTeX 会出现未定义引用并列入 `unresolved`（预期、不编造编号）；
  整篇报告包含全部图表故干净。`tabular` 作为内核 `table_latex` 可信片段写入，不在导出层重新转义。
- `web/js/kernel-mock.js` 只是无真实内核时的降级 mock，不等价于完整 R2.1 语义；真实页面走 Worker 内核。
- 其余 R2 边界继续适用（nsolve 局部解、秩判据、IE 等；见 README 与 R2 记录）。

## 5. 提交清单（按功能；main，未 squash/未 push）

| 主题 | 提交 |
|---|---|
| R2.1 共享类型 + 契约 + 任务归档 | `3eea59d` |
| 核心：字符串/label/ref/环/run 扩展协议 | `aba070c`、`40de413`、`68bf37c`、`050bcc6` |
| 核心曲线/自适应采样/域/单位/overlay | `5b72976` |
| 核心导出：TikZ/LaTeX/报告 + 真实编译 | `d42989a` |
| 前端曲线/面板/图例/导出模型 | `d43e975` |
| 标签/引用纯模块 + ID 稳定修复 | `2189f33`、`c32e1a1` |
| 持久化/demo/e2e | `217f865`、`8f8b542` |
| 导出协议接线 + lead 验收脚本 | `ce45d51` |
| 实际导出脚本/产物 + 重建内核 | 见 `git log -- scripts/r21-export-live.mjs examples/generated` |
| sin/cos 正交投影 | `13641a1` |
| 页面整合/样式/补全/浏览器验收 | 见 `devlog/R2.1-F.md` 与 `git log -- web/js/page.mjs` |
| 主代理收尾（README/ACCEPTANCE/合入） | 见 `git log --oneline -20` |

开发记录：`devlog/R2.1-lead.md`、`R2.1-A.md`、`R2.1-B.md`、`R2.1-C.md`、`R2.1-D.md`、`R2.1-E.md`、
`R2.1-F.md`、`R2.1-trig.md`。
