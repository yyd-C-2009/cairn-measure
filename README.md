# Cairn Measure

离线可用的测量计算页 + 可独立测试的 MoonBit 内核。语言/协议版本 **0.1**，`.cmeasure` 文档 **schema 1**；
计算、存储与导出都在本机完成，不联网。当前是 R2.1 功能集上的**结构整理版**：功能语义、用户可见行为与
数据格式保持与 `r2.1-final` 一致，代码按功能重新分包并合并了重复实现。

- 当前目录、包职责、统一接口与去重位置：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- R2.1 验收证据（历史目录/旧脚本名）：[docs/ACCEPTANCE-R2.1.md](docs/ACCEPTANCE-R2.1.md)
- 重构前 README（历史）：[docs/archive/README-R2.1.md](docs/archive/README-R2.1.md)
- 来源与许可：[SOURCES.md](SOURCES.md)、[LICENSE](LICENSE)（Apache-2.0）

## 快速开始（约 3 分钟）

```powershell
cd C:\workspace\Projects\cairn-measure
node scripts/build-kernel.mjs  # 首次启动或修改内核后执行，需 MoonBit 和 Node.js
python -m http.server 8787 --directory src/web
```

浏览器打开 <http://127.0.0.1:8787/>。**退出：在运行服务器的终端按 `Ctrl+C`，关闭标签页。**
页面使用已构建的 `src/web/js/kernel.js` 在本地 Worker 计算；任务、草稿、标签/图注/绑定、图层设置保存在
浏览器 localStorage。请通过本地服务器访问，不要直接双击 `index.html`（`file://` 会拦 ES Module / Worker）。

1. 顶栏 **任务 ▾ → 导入 .cmeasure…**，选择 [examples/demo.cmeasure](examples/demo.cmeasure)。示例有
   10 格、9 个标签、5 条图注/表注、8 条引用绑定：`obs` 缺测表、`fit` 散点（含叠加曲线「拟合主曲线」）、
   `model` 混合图（实测散点 + `t^2`、`1.01*t^2` 两条连续曲线）、`wave` 的 `sin/cos` 采样、`pole` 的
   `1/t` 跨零断线，以及正文/图注里的标签引用。
2. 点击图注/表注/正文中的引用 chip 跳转到目标并高亮，用右下 **↩ 返回来源** 返回；顶栏 **标签** 查看
   标签、被引用处、失效原因与重命名/重新绑定/删除入口。
3. 图形面板 **添加函数** 可叠加连续曲线（改名、调色、实线/虚线/点线、隐藏/移除/恢复）；横轴不能直接
   绑定当前参数时（如 `t^2`）按钮禁用并说明原因。`t2-axis` 样例演示这一边界，`bindings` 样例演示
   横轴绑定判定。
4. 图形面板 **复制 TikZ / 下载 .tex / 整篇 LaTeX**（或任务菜单同名项）。实际产物见
   [examples/generated/](examples/generated/)。
5. 其余常用能力：真值表/散点/手动编辑、求解（精确线性 `solve` 与 `nsolve`）、单位与误差传播、显示设置、
   撤销重做、任务复制/导入/导出、F1 详情、Ctrl+D、补全、刷新重开后关系保持。完整语义见
   [docs/ACCEPTANCE-R2.1.md](docs/ACCEPTANCE-R2.1.md) 与 [devlog/](devlog/)。

## 目录

```text
cairn-measure/
├─ src/
│  ├─ core/
│  │  ├─ numeric/     # 单位、量纲、测量与误差传播、初等函数、多项式/线性代数
│  │  ├─ text/        # 共享 LaTeX 转义/归一化与曲线调色板(无包依赖)
│  │  ├─ lang/        # 词法/语法/AST/求值/LaTeX、数组/表格/曲线/标签/序列化
│  │  ├─ export/      # TikZ/PGFPlots/LaTeX 报告(仅依赖 text 与 core/json)
│  │  └─ protocol/    # JSON 协议分发 + 对外唯一公开 API 门面
│  ├─ kernel/         # MoonBit → JS 桥(globalThis.CairnMeasure)
│  ├─ batch/          # 原生 CLI(main.mbt)与统一文件读取(io.mbt: stdin/文件、BOM、分行)
│  └─ web/            # 零依赖前端:index.html、css/app.css、js/*.mjs、生成的 js/kernel.js
├─ tests/
│  ├─ support/harness.mjs      # 验收共用:路径、batch 定位/构建、静态服务器、Chrome、until/idle
│  └─ acceptance/              # core / regression / ui / copy-group / store / cli 六个功能套件
├─ examples/                   # 5 个必要功能样例 + generated/ 实际导出产物
├─ scripts/                    # build-kernel.mjs、export-demo.mjs、derive-trig-projection.py
├─ docs/                       # 当前结构、R2/R2.1 契约与验收、历史归档、任务书
├─ devlog/                     # 开发记录与截图(历史)
├─ SOURCES.md / LICENSE / moon.mod / README.md
```

已删除：`cmd/`、根级 `web/`、`src/core` 扁平旧文件与旧单包、`kernel-mock.js`、旧 R2/R2.1 临时验收脚本、
旧样例与旧导出 fixture。历史内容仍可从 `r2.1-final` 标签取回。

### 结构整理做了什么

- **内核按功能分包，依赖单向**：`numeric`、`text` → `lang` → `export`/`protocol` → `kernel`/`batch`；
  `export` 不依赖 `lang`/`numeric`，`kernel` 只依赖 `protocol`。
- **跨模块接口统一**：`protocol` 是 JS 桥/CLI 唯一门面，旧 `@core` 符号面继续由 `protocol` 导出；前端原
  公开导出名保留；稳定 DOM/CSS 的 `r2-*` 类、id、`data-*` 属性未改。
- **数学层去重**：标量 `sqrt/exp/ln/sin/cos/tan/asin/acos/atan/abs/...` 每种运算只有一份实现；测量数学
  统一为 `m_*`；`MathOp` 单一名称表统一 parser、求值、常量折叠、量纲推断、AD/nsolve 与多项式路径；
  多项式求根与线性代数拆成 `polynomial.mbt`/`linear.mbt`。`sin`/`cos` 保持 Legendre 正交投影实现。
- **文本/样式去重**：LaTeX 转义、换行/控制字符归一化、8 色调色板从 lang/export 的重复实现合并到
  `src/core/text`；表格、TikZ、报告共用。
- **前端去重**：数值格式化合并到 `shared/format.mjs`，单位/轴刻度合并到 `shared/units.mjs`，剪贴板/
  下载/安全文件名合并到 `shared/io.mjs`，`el` 合并到 `shared/dom.mjs`。删除 `kernel-mock.js` 与第二套
  mock 降级，启动链统一为 Worker → 主线程真实内核 → 错误横幅。
- **IO 统一**：原生侧 stdin/文件读取、BOM 与分行集中在 `src/batch/io.mbt`；浏览器侧复制/下载在
  `shared/io.mjs`；验收侧路径、batch、静态服务器、Chrome 启动在 `tests/support/harness.mjs`。
- **测试/样例/文档精简**：MoonBit 白盒测试由 264 项历史穷举精简为 54 项代表性功能用例；验收脚本保留
  6 个功能套件；样例保留主演示、3 个边界/绑定样例与 1 个文本批处理样例；旧版验证与开发记录移入
  `docs/archive/`、`devlog/`。

## 构建与验证

环境：Windows + MoonBit（`moon` 在 `%USERPROFILE%\.moon\bin`）、Node.js 24、Python 3；导出样例需
TeX Live（`xelatex`）。界面与浏览器验收需本机 Chrome 与 Playwright（默认路径见
`tests/support/harness.mjs`，可用 `CAIRN_PLAYWRIGHT_DIR`、`CAIRN_CHROME` 覆盖）。

```powershell
cd C:\workspace\Projects\cairn-measure
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"

moon check
moon test --target-dir target/refactor-final
moon test --target js --target-dir target/refactor-final-js `
  src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text

moon build --target native                 # → _build/native/debug/build/src/batch/batch.exe
node scripts/build-kernel.mjs              # → src/web/js/kernel.js(生成物,勿手改)
```

> 全仓 `moon test --target js` 会尝试编译 native-only 的 `src/batch`（异步文件读写）；JS 目标请按上面
> 指定 `src/core/*`（`src/kernel` 由 `scripts/build-kernel.mjs` 构建验证）。

### 功能验收（结构整理后实测）

| 命令 | 结果 | 覆盖 |
|---|---|---|
| `node tests/acceptance/core.mjs` | **151 passed, 0 failed** | 内核/导出协议；native batch 与 JS kernel 响应逐字节一致 |
| `node tests/acceptance/regression.mjs` | **189 passed, 0 failed** | 既有语言、数学、数组、表格、散点回归（两条路径） |
| `node tests/acceptance/ui.mjs` | **119 passed, 0 failed** | 真实 Chrome headless + Worker 内核 + store：演示/曲线/标签引用/导出 |
| `node tests/acceptance/copy-group.mjs` | **31 passed, 0 failed** | 复制组：组内引用跟随副本、组外保留原目标、重开保持 |
| `node tests/acceptance/store.mjs` | **19 passed, 0 failed** | 持久化/修订/草稿/冲突/导入导出/复制兼容 |
| `node tests/acceptance/cli.mjs` | **37 passed, 0 failed, 0 skipped** | 原生 batch `--text`/`--json`、诊断/退出码、convert/latex |
| `node scripts/export-demo.mjs` | **34 passed, 0 failed** | 真实内核采样 → TikZ/LaTeX → XeLaTeX 两遍编译校验 |

另外：`moon test --target-dir target/refactor-final` 为 **54 passed, 0 failed**（native）；
`moon test --target js ...`（上述 5 个 core 包）为 **54 passed, 0 failed**；`moon check` 为 **0 errors**
（保留 117 条既有 warnings）。保留的 6 个白盒测试文件（5 个含用例 + 1 个共用辅助）与逐项覆盖见
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#保留的-moonbit-白盒测试54-项)。

- `core`/`regression` 先决：已执行 `moon build --target native` 与 `node scripts/build-kernel.mjs`；
  `findBatch` 默认找 `_build`，也兼容 `target/refactor-final` 的预构建产物，可用 `CAIRN_BATCH_EXE` 指定。
- `cli` 会自行构建 native batch；浏览器套件只验证桌面 Chrome headless；`xelatex` 仅导出脚本需要。
- 验收日志与生成物在 `target/final-verify/`、`examples/generated/`（`target/`、`_build/` 不入库）。

### 实际导出

```powershell
node scripts/export-demo.mjs
```

从 `examples/demo.cmeasure` 走真实内核采样/编号/导出，生成并编译：

- [examples/generated/demo-report.tex](examples/generated/demo-report.tex) + `.pdf`（整篇报告，4 图 1 表）
- `demo-chart-standalone.tex` / `.pdf`、`demo-plot-standalone.tex` / `.pdf`
- `demo-tikz-snippet.tex`、`demo-export-verify.json`

## 样例

| 文件 | 用途 |
|---|---|
| [examples/demo.cmeasure](examples/demo.cmeasure) | 主演示：标签/引用/图注、缺测表、散点+连续曲线、sin/cos 采样、1/t 断线、导出 |
| [examples/poles.cmeasure](examples/poles.cmeasure) | `1/t` 等跨零断线与极点控制 |
| [examples/t2-axis.cmeasure](examples/t2-axis.cmeasure) | 横轴 `t^2` 时禁止叠加连续曲线并说明原因 |
| [examples/bindings.cmeasure](examples/bindings.cmeasure) | 横轴绑定身份判定 `can_curve`（括号 `(t)` 允许，`x[t]`/`t^2`/`2*t` 等拒绝） |
| [examples/batch.txt](examples/batch.txt) | 原生 CLI `--text` 文本批处理（球密度、遍历、五次方程/回写） |

## 主要边界（如实）

- 自适应曲线采样是误差启发式（页面容差 1e-6，上限 4096 点），不是严格区间认证；极点判定为启发式，
  极小 `max_samples` 时预算可能先耗尽（有 warning、端点保留）。
- 计算引用 `ref[...]` 只能引用已求值目标（不可前向）；正文/图注文字引用可前向互引。标签删除不自动
  改写 `label[...]` 源文；损坏引用保留为失效、可重绑。详见 [docs/ACCEPTANCE-R2.1.md](docs/ACCEPTANCE-R2.1.md)。
- `sin`/`cos` 的 Legendre 投影全精度范围约 `|x| ≲ 2e9`，更大参数误差按 `|x|·2^-53` 退化，
  `|x|>1e18` 或非有限报 domain；反三角/`exp`/`ln` 仍为 `@math` 薄封装。
- 导出单图若引用未包含的图表，会输出 `??` 并列入 `unresolved`（不编造编号）；整篇报告包含全部图表。
- 浏览器验证只覆盖桌面 Chrome headless；Firefox/Safari/真机触控/系统级中文 IME 未运行。
  `src/web/js/kernel.js` 是构建产物，改动内核后须重新运行 `node scripts/build-kernel.mjs`。
- 结构整理未改 `LICENSE`、未 push；标签 `r2.1-final` 指向重构前最终状态，重构分支均已合并入 `main`。

## 相关文档

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：当前包/模块、接口、去重位置、保留测试与最终验证
- [docs/ACCEPTANCE-R2.1.md](docs/ACCEPTANCE-R2.1.md)、[docs/R2.1-CONTRACT.md](docs/R2.1-CONTRACT.md)：R2.1 逐项验收与契约
- [docs/README-batch.md](docs/README-batch.md)：批量入口/JSON 协议/`.cmeasure`/存储 API（历史路径，现入口在 `src/batch`）
- [docs/archive/](docs/archive/)：原 README、首轮规格与旧 API 文档
- [devlog/](devlog/)：R2/R2.1 开发记录、已知边界与截图（历史）

## 双轴误差直线拟合

`deming[{0,1,2},{1,3,5},0.1,0.2]` 返回 {斜率, 截距}，本例为 {2,1}。参见[适用条件、生态调研与迁移边界](docs/FITTING.md)。
