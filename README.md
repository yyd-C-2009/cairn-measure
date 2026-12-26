# Cairn Measure · R2.1（当前交付）

R2.1 在第二轮可运行项目上继续实现（**保留全部 R2 接口、数据与 Git 历史**，未重启任务、未改
LICENSE、未 push/发布）。权威需求见 [docs/DSH-Cairn-Measure-R2.1.md](docs/DSH-Cairn-Measure-R2.1.md)，
集成契约/裁决见 [docs/R2.1-CONTRACT.md](docs/R2.1-CONTRACT.md)，逐项结果与证据见
[ACCEPTANCE-R2.1.md](ACCEPTANCE-R2.1.md)，分工与开发记录见 [devlog/](devlog/) 的 `R2.1-*.md`。

## 最短开始与退出（离线）

```powershell
cd C:\workspace\Projects\cairn-measure
python -m http.server 8787 --directory web
```

浏览器打开 <http://127.0.0.1:8787/>。**退出：在运行服务器的终端按 `Ctrl+C`，关闭标签页。**
页面使用仓库已构建的 `web/js/kernel.js` 在本地 Worker 计算，不联网；任务/标签/图注/引用绑定/
图层设置保存在浏览器 localStorage。`web/js/kernel.js` 是生成物，修改内核后用
`node scripts/build-kernel.mjs` 重建。

## 最短试用路径（约 3 分钟）

1. 顶栏 **任务 ▾ → 导入 .cmeasure…**，选择 [examples/r2.1-demo.cmeasure](examples/r2.1-demo.cmeasure)
   （10 格，自动重放并保存为副本）。首屏可看到 `obs` 表（5 行，第 4 行缺测）、`fit` 散点
   （4 个实测点 + 1 条 UI 叠加曲线「拟合主曲线」）、`model` 混合图（**4 个实测散点 + 恰好 2 条
   连续曲线 `t^2`、`1.01*t^2`，覆盖 [0,4]**；t=3 无实测点但两条曲线都存在）、`wave` 独立绘图
   `plot[{sin[t],cos[t]}, t in {0,0.3,1.4,3.14}]`（0.3 与 1.4 之间按实数自适应加密）、`pole`
   （`1/t` 跨零断线，两段不跨 0）、公式 `fitLine[t] := 1.01*t^2`。
2. 表格/图形下方有 **表注/图注**：demo 中表注“曲线见 ref["fit"]…”显示为可点击 chip **图 1 / 图 2**；
   图注“数据见 ref["obs"]…”显示 **表 1**，并含图层引用 **图 1 · 拟合主曲线** 与公式引用。点击
   chip 跳到目标并高亮，右下出现 **↩ 返回来源** 恢复滚动/焦点；悬停看目标预览。
3. 正文注释格 `# 数据见 ref["obs"]…` 与 `# 公式定义见 ref["fitline"]…` 也把 `ref["…"]` 显示为
   可点击 chip（正文/注释引用）。顶栏 **标签** 打开标签管理：全部 9 个标签（计算行/公式/结果/
   表格/图形/图层）、被引用处、失效原因与重新绑定/重命名/删除入口。
4. 在任意行 **详情** 的「标签与引用」区域：给行/公式/结果/表格/图形/图层添加标签（中文/字母/
   数字/短横线/下划线；重名会定位已有对象）；改名会按标签 ID 只改 `ref["旧名"]` 与
   `label["旧名", …]` 源文，不改普通文字；删除后引用显示失效并可“重新绑定”，新建同名标签
   不会接管旧引用；可看“哪些对象引用了我”。
5. 图形面板 **添加函数**（一行一个纵轴表达式；可改名、调色、切换线型、隐藏/移除/恢复）；
   横轴不是当前参数直接绑定时按钮禁用并说明原因（`x[t]`、`t^2`、`2*t`、`t+0`、手动点集都拒绝，
   括号 `(t)` 允许）。把 `fit` 的横轴改为 `t^2`：已有 UI 图层保留但暂停并提示（不绘制、不撑轴）；
   改回 `t` 自动恢复。曲线采样在 MoonBit 内核自适应完成；放大/改轴范围会请求窗口内细化。
6. 图形面板 **复制 TikZ / 下载 .tex**、**整篇 LaTeX**（或任务菜单同名项）：TikZ+pgfplots 矢量坐标
   （复用预览的有效点/单位/轴限/颜色/线型/图例/断线分段；隐藏/缺测/暂停层不写坐标），独立
   `.tex` 可直接编译（中文 ctex+XeLaTeX）；整篇报告生成 figure/table、caption 在 label 前、
   正文/图注/表注的 `ref` 转 `\ref`/`\hyperref`、`\tableofcontents`、失效/未包含引用报告为 `??`
   与 `unresolved`。实际产物见 [examples/generated/](examples/generated/)。
7. 复用旧能力：真值表/散点/手动编辑/求解/单位/显示设置/撤销重做/任务复制/导入导出、F1、Ctrl+D、
   补全、收起全部详情。刷新重开：标签、图注、绑定、图层数、编号与引用关系保持（重放不重复追加层）。

演示截图：[devlog/r21-demo.png](devlog/r21-demo.png)（首屏）、
[devlog/r21-demo-curves.png](devlog/r21-demo-curves.png)（混合图/曲线面板/图例/图注；真实 Chrome + Worker 内核）。

## R2.1 能力摘要

- **通用标签与引用**：`label["名", 表达式]` 原样返回值、只求值一次；返回表格/图形/公式等
  `kind` 并在本次 run 报告；编辑器把标签绑定到稳定 cell/layer ID（不改赋值/定义语法）。
  `ref["名"]`：正文/注释/图注/表注里是**按标签 ID 绑定**的导航引用（前向、图↔表互引均可），
  在 `curve`/`plot` 等参数位置返回类型明确的 `VRef` 句柄（不复制数据、不重算、不把编号当数值）。
  标签名中文/字母/数字/`-`/`_`、项目内唯一、独立于变量名；按文档顺序分类编号（表/图/行/公式/
  结果；图层用所属图编号+图层名）；移动只改编号；按 ID 重命名只改引用与 `label[...]` 源文；
  删除保留失效提示与重新绑定入口，新建同名不接管旧引用；撤销/复制/保存/重开/导入/整任务复制
  保持关系；支持标签管理、被引用反链、悬停预览、返回来源、输入补全；失效/未包含引用不编造编号。
  计算依赖单独构图查环（表达式里的 `ref[...]`）；文字引用不构成计算依赖、可成环也不阻止求值。
- **连续曲线与自适应采样**：`plot[{…}, it]`（默认参数作横轴）、`curve[ref["名"], {…}]`（继承目标
  参数/域/单位/散点，派生新图不修改目标、不继承目标既有曲线/UI 层）；`scatter[t,y[t+1],it]`
  横轴直接绑定当前参数时可叠加（括号允许；`x[t]`/`t^2`/`2*t`/`t+0`/手动点集拒绝并说明）。
  域取参数选集实际上下界（倒序/乱序/重复/筛选/单位统一；空域/单点/非有限/量纲不合提示）；
  纵轴缺测、隐藏图层不改变域；`curveZoom` 只在窗口内以更紧容差细化，不改变 domain/auto 范围。
  实数自适应采样（32 段初始 + 最差优先二分；容差/上限可配，默认 1e-9/4096；页面用 1e-6 以
  控制体积）：无效样本/非有限/疑似极点断线并提示，段内不跨断点，无 NaN/Inf；`1/t` 跨零得两段、
  不跨 0、自动 y 范围可读。UI 图层按 ID 合并（不追加），不兼容时保留 paused、恢复自动恢复；
  可改名/调色/实线/虚线/点线/隐藏/移除；图例与悬停显示函数名、参数、值、单位；预览/SVG/PNG/
  TikZ/LaTeX 共用同一模型。
- **TikZ 与 LaTeX**：`figure_tikz`（snippet/standalone）与 `report_latex` 协议；TikZ+PGFPlots
  矢量坐标（散点 `only marks`、曲线 `no marks`、每段独立 `\addplot`、图例不重复、隐藏/暂停/
  无效/缺测不写坐标）、颜色/marker/线型/轴限/图例来自预览模型；ASCII 安全 key 由 labelId 的
  FNV-1a-32 稳定生成（中文标签不进 key）；`figure`/`table` 环境先 caption 后 label；正文/标题/
  图注/表注 `ref` 转 `\protect\ref`/`\protect\hyperref` 并处理目录/移动参数；转义所有用户文本
  （`\ { } $ & # ^ _ % ~`），不注入用户公式/TeX 命令；中文 ctexart+XeLaTeX、纯 ASCII article+
  pdfLaTeX；失效/未包含引用 `??` + `unresolved`（不编造编号）。保存函数与域绑定、参数/公式改变
  后刷新。
- **`sin`/`cos` 改为正交投影多项式逼近（用户追加要求）**：在 `[-π/4, π/4]` 上以积分内积
  `⟨f,g⟩=∫_{-1}^{1} f g du` 对 Legendre 多项式做正交投影（`c_n=(2n+1)/2 ∫ f P_n`，N=15），
  高精度系数换基到单项式后 Horner 求值；**旧泰勒级数实现已删除**；4 段 Cody-Waite 归约 π/2 +
  象限还原；`tan`、测量路径、AD/nsolve Jacobian、常数折叠全部统一走新实现。`|x|≲2e9` 全精度
  （double Horner 最大误差 1.1e-16），之后按 `|x|·2^-53` 退化，`|x|>1e18`/非有限报 domain。
  推导/复现脚本：[scripts/derive-trig-projection.py](scripts/derive-trig-projection.py)，
  记录：[devlog/R2.1-trig.md](devlog/R2.1-trig.md)。
- **持久化**：`.cmeasure` schema 1 / language 0.1 不变，追加可选顶层 `labels`、`captions`、
  `refBindings`（+ `settings.scatterUI` 的 `layers/layerOverrides/legend/scatterColor/scatterMarker`）；
  旧文件照常打开、旧导出形状不变；create/load/commit/restore/conflict/duplicate/draft/export/
  import 全链保留并深拷贝；导入仍只重放 cells、先校验后写入、失败不落盘；损坏/失效绑定保留可重绑。

## R2.1 实际验证（最终 main，2026-12-26）

```text
moon check                                        0 errors（既有 warnings）
moon test --target-dir target/r21-lead            264 passed, 0 failed（native）
moon test --target js --target-dir target/r21-lead-js src/core
                                                  264 passed, 0 failed（JS 核心）
node tests/acceptance/r2.1-lead-acceptance.mjs    151 passed, 0 failed（native batch 与 JS kernel 逐字节一致）
node tests/acceptance/r2.1-figure-modules.mjs     195 passed, 0 failed
node tests/acceptance/r2.1-refs-modules.mjs       582 passed, 0 failed
node scripts/r21-export-demo.mjs                  121/121 checks passed（4 份 TeX 两遍 XeLaTeX/pdfLaTeX 干净）
node scripts/r21-export-live.mjs                  34 passed, 0 failed（从 demo 真实内核采样→预览模型→.tex→XeLaTeX 两遍）
node tests/acceptance/r2-lead-acceptance.mjs      189 passed, 0 failed（R2 回归）
node tests/acceptance/r2-d-modules.mjs            88 passed, 0 failed
node tests/acceptance/r2-e-modules.mjs            147 passed, 0 failed
node tests/acceptance/lead-acceptance.mjs         48 passed, 0 failed（首轮回归）
node tests/e2e/e2e-r21-store.mjs                  38 passed, 0 failed
node tests/e2e/e2e-run-all.mjs                    2/2 scripts（e2e-run 37 + e2e-store 23），SKIP 0
node tests/acceptance/r2.1-browser.mjs            120 passed, 0 failed（真实 Chrome+Worker+store）
node tests/acceptance/r2.1-group-copy-browser.mjs  31 passed, 0 failed（复制组:组内跟随/组外保留/重开）
node tests/acceptance/r2-d-browser.mjs            126 passed, 0 failed
node tests/acceptance/r2-e-browser.mjs            152 passed, 0 failed
node tests/acceptance/r2-demo-browser.mjs         21 passed, 0 failed
node tests/acceptance/r2-clear-undo-browser.mjs   5 passed, 0 failed
node tests/acceptance/browser-smoke.mjs           12 passed, 0 failed
node tests/acceptance/browser-accept2.mjs         16 passed, 0 failed
tests/acceptance/web/check-*.cjs                  12 / 45 / 30 / 38 / 15 + 资源检查全部通过
```

> `moon test --target js` 若不带包范围仍会尝试编译 native-only 的 `cmd/batch`（既有边界，与 R2.1 无关）；
> `src/core` 的 JS 目标 264 项全通过。浏览器证据只覆盖桌面 Chrome headless；Firefox/Safari/真机触屏/
> 系统级中文 IME 未运行。R2.1 未修改 LICENSE、未 push、未发布。精确逐项证据、边界与未验证项见
> [ACCEPTANCE-R2.1.md](ACCEPTANCE-R2.1.md)。

## R2.1 主要提交（main 历史，未 squash）

- 共享接口/契约：`3eea59d`；主代理核心接线：`aba070c`、`40de413`、`68bf37c`、`050bcc6`。
- A 图/曲线/采样：`5b72976`；B TikZ/LaTeX 导出：`d42989a`；C 前端曲线/面板/导出模型：`d43e975`；
  D 标签/引用纯模块：`2189f33`、`c32e1a1`；E 持久化/demo/e2e：`217f865`、`8f8b542`；
  F 页面整合：见 `git log --oneline -- web/js/page.mjs`（`devlog/R2.1-F.md` 记录提交）；
  trig 正交投影：`13641a1`；主代理合入/导出接线/实际导出产物/验收：后续 `Merge …`、`feat(r2.1)` 提交；
  主代理记录见 [devlog/R2.1-lead.md](devlog/R2.1-lead.md)。

## R2.1 已知边界（如实列出）

- 自适应采样用线性插值误差启发式（32 段初始 + 二分，默认容差 1e-9/上限 4096；页面用 1e-6），
  不是区间算术/严格误差认证；极点判定为启发式（`1/t`、`1/(t-2)` 已测；合法极端尖峰紧邻断点可能被
  20×中位数规则削去）；`max_samples` 很小时初始网格+探测点可能先耗尽预算（有 warning/端点仍保留）。
- 文本 `plot`/`curve` 表达式名/图例使用规范化源文（如 `t ^ 2`、`1.01 * t ^ 2`，空格规范化），
  非原始空白；overlay 图层保留输入 `expr` 原文。默认容差下曲线可到 4096 点（页面显式用 1e-6
  控制预览/导出体积）；TikZ/LaTeX 模型使用页面预览的采样点，节点数随采样点数增长。
- 计算引用（表达式里的 `ref[...]`）只能引用已求值目标（不可前向）；文字引用可前向、可互引。
  计算依赖查环按 cell 级 `ref[...]` 出现构图；公式体内部的 label/ref 属实验性边界（未作为验收路径）。
  标签删除不自动改写 `label["…", …]` 源文：表达式标签删除后若源文仍在，下次成功 run 会重新登记
  （页面 UI 对表达式标签的删除/改名按源文处理或提示；编辑器标签可正常删除→失效→重绑）。
- 标签名限中文/ASCII 字母数字/`-`/`_`（≤128 UTF-16 单元）；损坏/部分 target、缺 `layerId` 的图层
  标签在读取/导入时保留为失效状态（不丢数据，可重绑），不会静默指向新对象。
- 组复制：提供 `r2-refs.remapRefsForGroupCopy` 与页面副本操作（见 F 记录/验收）；整任务复制/导入
  保留 ID；图层 override/设置的重映射由页面负责。复制整个任务时外部引用不存在（整组即任务）。
- `sin`/`cos` 全精度范围约 `|x| ≲ 2e9`（Cody-Waite 乘积精确）；更大参数误差按 `|x|·2^-53` 退化，
  `|x|>1e18` 或非有限输入报 domain；不依赖平台 libm（反三角/exp/ln 仍为 `@math`）。
- 导出：单图 standalone 若图注引用未包含的图/表，会输出 `\ref`/`??` 并列入 `unresolved`（LaTeX 报
  未定义引用属预期，不编造编号；整篇报告包含全部图表故无此问题）；`tabular` 由内核
  `table_latex` 生成并作为可信片段写入，不在此层重新转义；TikZ 图内不写用户公式/标签源文。
- 浏览器/UI：只验证桌面 Chrome headless；无 Firefox/Safari/真机触控/系统级中文 IME 自动化；
  `web/js/kernel.js` 为生成物；`kernel-mock.js` 只是无真实内核时的降级 mock，不等价于完整 R2.1 语义。

---

# Cairn Measure · 第二轮（R2）记录（历史）

第二轮在首轮可运行项目上继续开发，语言/协议版本仍为 `0.1`（兼容旧任务），保留全部历史提交。
权威需求见 [docs/DSH-Cairn-Measure-R2.md](docs/DSH-Cairn-Measure-R2.md)，逐项结果见
[ACCEPTANCE-R2.md](ACCEPTANCE-R2.md)，分工/接口见 [docs/R2-CONTRACT.md](docs/R2-CONTRACT.md)。

## 最短开始与退出（离线）

```powershell
cd C:\workspace\Projects\cairn-measure
python -m http.server 8787 --directory web
```

浏览器打开 <http://127.0.0.1:8787/>。**退出：在运行服务器的终端按 `Ctrl+C`，关闭标签页。**
页面使用仓库已构建的 `web/js/kernel.js` 在本地 Worker 计算，不联网；任务/草稿/设置保存在浏览器 localStorage。

## 最短试用路径（约 2 分钟）

1. 打开页面，点顶栏 **任务 ▾ → 导入 .cmeasure…**，选择
   [examples/r2-demo.cmeasure](examples/r2-demo.cmeasure)（18 格，自动重放并保存为副本）。
2. 依次看：`rho[m,r]` 显示 **(2.417 ± 0.037) g/cm^3**；`eqs = solve[…]` 显示唯一解
   `u = 2, v = 1` 及残差/迭代；`nsolve[cos[z]==z,{z,0.7}]` 显示约 `0.739085133215`；
   数组 `y` 中的 `_` 清晰留位。
3. 向下到缺测表：12 行 × 4 列，第 4 行 `y[n]` 留空、第 5 行仍为 5、第 12 行 `x[n]=102`
   有效值保留但以“⊘ 未选中”淡化显示。取消勾选 `n` 后表仍 12 行，再点“预览/复制/下载 LaTeX”，
   可见隐藏列被省略、缺测/未选中输出空单元格且每行 `&` 数相等。
4. 再向下看五幅散点：手动 3 点（可点画布/编辑坐标/拖动/撤销/导出）、公式 11 点（跳过缺测 1 点）、
   筛选 10 点、cos/sin 4 点、表格数据源 10 点（跳过 2：缺测/未选中）。悬停点看来源/坐标/单位，
   改数据后图自动刷新；刷新页面后任务、表格开关与散点视图恢复。
5. 交互：在任意 cell 按 **F1**（光标所在标识符或鼠标悬停目标；悬停优先）看注释/签名/值/量纲/
   形状/定义位置；**Ctrl+D** 打开当前行详情或聚焦已开面板；**Esc** 关闭并回原光标；顶栏
   **收起全部详情**只关面板不清计算结果/表格/散点/草稿。输入 `so`、`x = 2 + ar`、`a.`、`@` 等看
   作用域补全，Tab/点击接受、Esc 取消；中文输入法组合期间不拦截。

演示任务初屏截图：[devlog/r2-demo-final.png](devlog/r2-demo-final.png)（真实 Chrome + Worker 内核）。
更多界面证据：[R2-D 表格/散点截图](devlog/r2-d-shots/)，以及
[devlog/r2-e-shots/](devlog/r2-e-shots/)。

## 第二轮能力摘要

- **语言/单位**：隐式相邻因子乘法（`x^5 4 x^4 x` → x=2 时 4096）；单位只完整匹配注册表后缀，
  `2 m` 仍米、`2*m` 强制变量、`2 m^2` 面积、`2 @m` 显式米，不拆 `x1/msample`；相邻数字报缺运算符。
  `true/false`、`and/or/xor/not` 与 `&& || !`、短路、比较链（全升/全降/穿插 `==`，拒绝转向）、
  `abs[x]`/`||x||` 与 `l|| … r||` 消歧、`var x`/`var d @m` 预声明与持续量纲、`!=`/`==`/`=`。
- **数学/求解**：`min/max/abs/ln/exp/e/sin/cos/tan/asin/acos/atan` 与一阶误差传播/边界诊断；
  精确结构线性 `solve[{eqs},{vars}]`（唯一/欠定自由变量/矛盾/病态，带单位）；带阻尼 LM 的
  `nsolve`（单/多变量、超越/公式、归一化逐式残差、迭代数、tol/maxIter/cancel/report 配置）；
  `s=solve[...]` 后 `s[x]` 取分量；测量按中心值求解并明确标注、不伪造不确定度。
- **数组/迭代**：`{…}` 矩形数组、`_` 缺测、1 起索引/多下标/后缀链/区间/谓词筛选（保留原行键）、
  `.len/.shape/.clear`、拼接 `{1 m}+{20 cm}` → `{1 m,0.2 m}`、广播、`i in collection` 可复用迭代、
  两参/三参 `each`。
- **表格/LaTeX/散点**：`table[…]` 定义域 + 每行一列表达式/约束，有效/缺测/未选中 + 独立隐藏列，
  真实核心 `table_latex`；手动/公式两类散点按同一行键成对求值并给出跳过数量/原因，表格数据源、
  自动轴/单位/范围、标题、导出 SVG/PNG、源修改刷新与设置持久化。
- **交互**：行尾/上方连续注释绑定、F1 详情、悬停优先、鼠标/键盘补全、同名单位解释与一键改写
  `2*m`、Ctrl+D/详情聚焦、Esc 保留焦点、一键收起全部详情、新 `bool/solution/declaration/missing/iterator`
  结果可读渲染、旧任务/设置迁移与撤销重做后的继续编辑回归。

## 第二轮实际验证（最终 main，2026-12-26）

```text
moon check                                     0 errors
moon test --target-dir target/r2-final       198 passed, 0 failed
moon test --target js --target-dir target/r2-final-js src/core
                                              198 passed, 0 failed
node tests/acceptance/r2-lead-acceptance.mjs  189 passed, 0 failed (native batch 与 JS kernel)
node tests/acceptance/r2-e-modules.mjs        147 passed, 0 failed
node tests/acceptance/r2-e-browser.mjs        152 passed, 0 failed, 0 skipped (Chrome)
node tests/acceptance/r2-d-modules.mjs         88 passed, 0 failed
node tests/acceptance/r2-d-browser.mjs        126 passed, 0 failed, 0 skipped-sections (Chrome)
node tests/acceptance/r2-demo-browser.mjs      21 passed, 0 failed (Chrome，最终演示任务)
node tests/acceptance/r2-clear-undo-browser.mjs
                                               5 passed, 0 failed (Chrome，a.clear 工具栏撤销/重做)
node tests/acceptance/lead-acceptance.mjs      48 passed, 0 failed (首轮回归)
CAIRN_E2E_STRICT=1 node tests/e2e/e2e-run-all.mjs
                                              e2e-run 37/0 skipped strict + e2e-store 23/23
node tests/acceptance/browser-smoke.mjs       12 passed, 0 failed (Chrome)
node tests/acceptance/browser-accept2.mjs     16 passed, 0 failed (Chrome)
node tests/acceptance/web/check-*.cjs         12 / 45 / 30 / 38 / 15 + 资源检查全部通过
```

> `moon test --target js` 若不带包范围会尝试编译 native-only 的 `cmd/batch`（使用原生 `@fs.read_text`），
> 失败在既有 `cmd/batch/main.mbt:95`，不是本轮核心回归；`src/core` 的 JS 目标 198 项全通过。
> 浏览器证据只覆盖桌面 Chrome headless；Firefox/Safari/真机触屏/系统级中文 IME 未运行，不列为通过。

## 第二轮模块提交（main 历史，未 squash）与边界

- 共享接口/归档：`7afbad8`；A 语言：`ca2ac27`、`b5be927`；B 数组：`ad40dd4`、`65903b3`、
  lead 接续 `0c14ba7`；C 数值/求解：`8653d3e`、`467f2c9`、`df2838c`、`a3c69e0`、`dde4a7e`、
  `3818115`、`2fc37ea`；D 表格/散点：`d803d94`、`eebf4e2`、`7c110e6`、`7fae7e1`、`c3e5abf`；
  lead 接线/修复/验收：`068d902`、`eb9e4c2`、`331da35`、`94f5a5e`、`29c87ee`、`4bec643`、`1c987e7`；
  E 交互/渲染：`23d13f0`、`42b6ba9`。各模块开发记录在 [devlog/](devlog/)：`R2-A.md`、`R2-B.md`、
  `R2-C.md`、`R2-D.md`、`R2-E.md`、`R2-lead.md`。
- 已知边界：nsolve 是初值相关局部数值解（不保证找全根/任意初值收敛，不处理复根；无实根不会伪报）；
  秩/病态为尺度相关数值判据；取消是协作式标志（同步内核不可异步抢占，长任务由页面 Worker terminate）；
  `min/max` 极值并列且不同误差源直接给 `domain` 诊断；表格列内不同单位不自动换算、对齐暂只有生成器/
  协议选项无完整 UI 下拉；手动散点撤销栈为会话态，PNG 依赖浏览器 Canvas；F1/补全为会话态（不改
  doc），悬停长行软换行边界/系统级中文 IME/真机触控/Firefox/Safari 未验证；单位一键改写仅覆盖数值后
  首个隐式单位原子（`@m`/误差字面量不改写）。`a.clear` 核心保留原型/旧副本且不影响别名；
  页面里用顶栏撤销/重做按钮可恢复/重放清空（真实 Chrome 5 项验证）；textarea 内 Ctrl+Z 仍是文本撤销。

首轮 0.1 的原始说明保留如下供追溯。

---

# Cairn Measure 0.1（首轮记录）

离线可用的测量计算页 + 可独立测试的 MoonBit 内核 + 纯文本批量入口。
按《Cairn Measure · 项目与交互标准(草案 0.1)》完成的首版可试用版本。

- 项目位置:`C:\workspace\Projects\cairn-measure`
- 许可:Apache-2.0(见 [LICENSE](LICENSE));来源与授权说明见 [SOURCES.md](SOURCES.md)
- 版本管理:`main` 是整合线;`dev/a`、`dev/b`、`dev/c`、`dev/d` 是四个子代理各自的成果分支

## 最短开始(离线,无需联网)

```powershell
cd C:\workspace\Projects\cairn-measure
python -m http.server 8787 --directory web
```

浏览器打开 <http://127.0.0.1:8787/>。**退出:在运行服务器的终端按 `Ctrl+C`,关闭标签页。**

打开即空白计算页,输入行已聚焦。依次键入下面四行(每行回车;也可整段粘贴):

```text
m = 81 +/- 0.3 g
r = 2 +/- 0.01 cm
rho[m,r] := 3*m/(4*pi*r^3)
rho[m,r]
```

第四行行末得到 `(2.417 ± 0.037) g/cm^3`。

> 请通过上面的本地静态服务器访问,不要直接双击 `index.html`(`file://` 下浏览器会拦 ES Module / Worker)。
> 页面计算全部在本机完成:内核是仓库里的 `web/js/kernel.js`(MoonBit 编译产物),不联网。
> 首次使用后任务、修订、草稿、显示设置都存在浏览器 localStorage 中。

## 首个可复制测试

### A. 页面里(复制这四行粘贴到输入区)

```text
m = 81 +/- 0.3 g
r = 2 +/- 0.01 cm
rho[m,r] := 3*m/(4*pi*r^3)
rho[m,r]
```

### B. 终端(批量 JSON 协议,和页面同一个解释器)

```powershell
# 若还没有批量产物(仓库不含编译产物;本机 _build 下已有可直接用):
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon build --target native

'{"op":"run","language":"0.1","cells":[{"id":"a","source":"x = 2"},{"id":"b","source":"x^3"}]}' |
  .\_build\native\debug\build\cmd\batch\batch.exe --json -
# → {"ok":true,"results":[{"id":"a","kind":"int","value":"2"},{"id":"b","kind":"int","value":"8"}]}
```

批量文本模式(每行一个 cell,id=行号):`.\_build\native\debug\build\cmd\batch\batch.exe --text examples\demo.txt`

### C. 自动化验收

```powershell
node tests\acceptance\lead-acceptance.mjs      # 48 项通过:验收集 01–09 与 13(批量/JS 内核两条路径)
node tests\e2e\e2e-run-all.mjs                 # e2e-run 37 项 + e2e-store 23 项全部通过
```

## 目录结构

```text
cairn-measure/
├─ src/core/            MoonBit 内核(单包)
│   ├─ lexer/parser/ast/interp/latex      语言与执行(A)
│   ├─ units/measure/solver/builtin       数值与测量(B)
│   ├─ protocol.mbt                       JSON 协议封装(D)
│   └─ tests_*.mbt                        75 个内核测试
├─ src/kernel/          JS 导出薄层(foreign_library,iife)
├─ cmd/batch/           原生批量入口(--text / --json)
├─ web/                 本地计算页(index.html + css + js)
│   └─ js/{page,completion,worker,store}.mjs、kernel.js(生成物)、kernel-mock.js(回退)
├─ examples/            ball-density.cmeasure / quintic.cmeasure / demo.txt
├─ tests/e2e/           D 的端到端(node)
├─ tests/acceptance/    主代理验收 + 浏览器验收 + C 的页面自测
├─ scripts/build-kernel.mjs   MoonBit → web/js/kernel.js
├─ CONTRACT.md          实现契约(含语义裁决)
├─ ACCEPTANCE.md        验收集 01–14 逐项结果与证据
├─ README-batch.md      批量入口 / JSON 协议 / .cmeasure / 存储 API 详解
├─ devlog/              四个子代理与主代理的开发记录(含已知缺口)
└─ LICENSE, SOURCES.md
```

## 已实现能力(摘要)

- **语言**:整数(Int64,溢出报错)/ 实数 / 测量量;中文与 ASCII 标识符(区分大小写,内置名忽略 ASCII 大小写);
  `±` 与 `+/-`;单位字面量(仅数值后空格+已知单位触发);范围 `起..终..步`;`each`;
  `==` 仅 solve 第一实参;`:=` 延迟展开公式、`=` 求值一次;输出形参推断与回写;
  避捕获重命名;递归环完整路径;展开深度 64;广播/等长配对;单次 10000 项上限;
  统一诊断(code / cell / line / 码点列 / 中文消息 / 修正建议)。
- **测量与求解**:m/cm/mm/kg/g/s/ms 与乘除、整数次幂;同源贡献合并、异源平方和开根的一阶传播
  (输出带 sources 贡献);同量纲加减取左单位;乘除保留用户单位组合并约去;
  sqrt 偶次量纲、sin/cos 仅无量纲;1–5 次实多项式求根(Sturm 精确隔离 + 二分精化,
  重根只列一次、升序;恒等式/无实根/次数超界/近根病态有诊断)。
- **页面**:首屏聚焦;续行与粘贴多行事务;补全(`so`→solve、`f[`→形参与输出槽);
  ± ^ [] 点按插入;就地编辑与回写预览;可折叠详情(来源/单位换算/误差贡献);
  点击复制、LaTeX 复制;测量值就地改中心/误差/单位;显示定制(误差 1–3 位、记数法、
  目标单位、紧凑/展开;行内 > 项目 > 个人);错误行下直接显示并可点击定位;
  保存状态/草稿恢复/修订(20 条)/撤销重做/任务列表/重命名/复制/导入导出;
  长任务 Worker 可取消;移动端自适应。
- **持久化与互操作**:`.cmeasure`(UTF-8 JSON,schema 1 / language 0.1)导入先校验再隔离重放,
  失败不破坏已打开任务;同 id 导入生成副本;修订号乐观并发,冲突保留副本;
  草稿独立记录不覆盖最近成功修订;批量入口与页面共用同一内核(响应逐字节一致)。

## 验收集 01–14 通过情况

| 编号 | 结果 | 证据(详见 [ACCEPTANCE.md](ACCEPTANCE.md)) |
|---|---|---|
| 01 球密度四行 | ✅ | lead-acceptance 01;browser-smoke(真实 Chrome) |
| 02 改自由变量 | ✅ | lead-acceptance 02 |
| 03 五次方程 + f[t,t] | ✅ | lead-acceptance 03 |
| 04 f[2,3] 第 5 列且 y 不变 | ✅ | lead-acceptance 04 |
| 05 范围/each/步长错误 | ✅ | lead-acceptance 05 |
| 06 同源相消 | ✅ | lead-acceptance 06;e2e-store |
| 07 独立源合成 | ✅ | lead-acceptance 07 |
| 08 量纲 | ✅ | lead-acceptance 08;browser-accept2 |
| 09 solve 三例 | ✅ | lead-acceptance 09 |
| 10 失败不提交 + 草稿恢复 | ✅ | e2e-store;browser-accept2(真实 Chrome) |
| 11 导入/复制/导出重开 | ✅ | e2e-store |
| 12 显示精度与 LaTeX 不重算 | ✅ | browser-accept2(真实 Chrome) |
| 13 批量与页面一致 | ✅ | lead-acceptance 13(逐字节一致) |
| 14 取消遍历/损坏导入/并发冲突 | ✅ | e2e-store(冲突/损坏导入);取消见已知缺口 |

## 自动化测试命令与实际结果(2026-12-26)

| 命令 | 结果 |
|---|---|
| `moon test --target-dir target/lead` | **75 passed, 0 failed** |
| `node tests\e2e\e2e-run-all.mjs` | e2e-run 37 passed、e2e-store 23 passed、0 failed、0 skipped;2/2 脚本通过 |
| `node tests\acceptance\lead-acceptance.mjs` | **48 passed, 0 failed** |
| `node tests\acceptance\browser-smoke.mjs` | 12 passed(真实 Chrome + 页面 Worker 内核) |
| `node tests\acceptance\browser-accept2.mjs` | 16 passed(改历史行/显示定制/LaTeX/草稿恢复) |
| `node tests\acceptance\web\check-*.cjs`(6 个) | 12 / 45 / 30 / 38 / 15 项通过,资源检查通过 |
| `node scripts\build-kernel.mjs` | 产出 `web/js/kernel.js`(818 KB) |

浏览器验收脚本是可选的:需要 Playwright 与本机 Chrome,默认用
`C:/workspace/Projects/Cairn/editor/` 下的 playwright;可用 `CAIRN_PLAYWRIGHT_DIR` 与
`CAIRN_CHROME` 覆盖。不运行它们不影响其余测试。

## 页面操作速览

- **回车**提交当前行;括号未闭合或行尾是二元运算符时回车续行(同一行内换行);
  `Shift+Enter` 手动换行;多行粘贴按一个事务拆分。
- **点结果数值**复制;悬停结果出现「复制 / 公式 / 详情」;点「详情」展开来源、单位换算与误差贡献。
- **补全**:输入 `so` 提示 `solve`;输入 `f[`(已定义公式 f)显示形参与输出槽;
  `Tab`/点击接受,`Esc` 收起,回车仍提交原文。
- **显示菜单**(顶栏「显示」):误差位数 1–3、记数法、目标单位、紧凑/展开、设为本项目设置;
  改显示只是重新修约,不会重算内核结果。
- **任务菜单**(顶栏「任务」):最近任务、重命名、复制为新实验、历史修订、导入/导出 `.cmeasure`、
  复制整页 LaTeX。
- **草稿**:输入停 500 ms 自动存草稿;关开页面回到原行/光标/滚动;上次运行失败的内容以草稿横幅
  「恢复草稿 / 放弃」出现,不覆盖最近成功修订。

## 已知缺口(首版如实列出)

- 三角/exp/ln 为内核自实现;R2 时为泰勒级数。**R2.1 起 `sin`/`cos` 已改为积分内积 Legendre 正交投影
  多项式逼近**(见上文 R2.1 与 `devlog/R2.1-trig.md`;`|x| ≲ 2e9` 全精度,`|x|>1e18` 报 domain);
  exp/ln 仍为 R2 的级数实现。
- 超过 ~15 位有效数字的实数字面量走双精度累计,末位可能有 1–2 ulp 偏差。
- 求解器的「病态/近根不可分辨」是工程阈值(残差、迭代上限、系数位长、近根间隔 ~1e-12),
  不是严格条件数判定;>5 次只报明确的支持边界。
- 首版不支持任意协方差矩阵;求解器不传播测量误差(按需求)。
- 取消遍历由页面 `terminate()` Worker 实现(内核响应前不提交状态,无半成品);
  未在真实浏览器中演练"大遍历点击取消"的时序(代码路径已实现)。
- 整页 LaTeX 导出里数值侧由页面 `teXify` 处理,为可读级;源码侧来自内核 LaTeX。
- 无真实移动端/输入法自动化测试;交互手感、IME 组合、触控目标依据实现与 C 的
  node+DOM 桩测试(38 项),列在 `devlog/C.md` 的人工验收清单。
- 撤销栈仅会话内;跨会话走「历史修订」。并发冲突不做字段级合并(保留 conflict 副本 + 两个动作)。
- 导入不保留原文件中的 revision 与原 id(新任务从 1 起、新 id;需求要求同 id 默认副本)。
- Node 下直接 import `store.mjs` 时无 `window.CairnMeasure`,导入校验会 `replay:"skipped"` 仅结构校验;
  在浏览器里会自动重放。
- 单位名不是保留名(按需求 §01 的 `m`/`r` 变量);`pi`、`solve`、`each`、`sqrt`、`sin`、`cos`
  仍不可定义。诊断的列是 Unicode 码点,区间左闭右开。

## 版本管理

- `main`:整合线。按「一个有价值功能一次提交」:
  `feat(lang)` → `feat(num)` → `feat(web)` → `feat(io)` → `feat(kernel)` → `docs` → 修复与验收提交。
- `dev/a`、`dev/b`、`dev/c`、`dev/d`:四个子代理从骨架提交 `c5b0310` 各自分出的成果分支
  (每支一条功能提交),与 main 分离;main 的整合提交没有把 dev 分支合并进来。
- 本仓库只存在于本地(`C:\workspace\Projects\cairn-measure\.git`),未配置远端、未对外发布,
  未改动 `C:\workspace\Projects\Cairn`。
