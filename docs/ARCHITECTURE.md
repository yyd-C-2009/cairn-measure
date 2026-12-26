# Cairn Measure · 代码结构（结构整理后）

本文记录 2026-12-26 结构整理后的目录、包/模块职责、统一接口与去重决策。功能语义、用户可见
行为与数据格式保持与 R2.1 一致（版本标签 `r2.1-final`，历史见 `docs/archive/`、`devlog/`）。

## 1. 目录总览

```text
.
├─ src/
│  ├─ core/                    # MoonBit 内核(按功能分包,单向依赖)
│  │  ├─ numeric/              # 纯数值:单位、测量与误差传播、初等函数、多项式/线性代数
│  │  ├─ lang/                 # 语言与求值:词法/语法/解释器/LaTeX、数组/表格/曲线/标签、序列化
│  │  ├─ export/               # TikZ / PGFPlots / LaTeX 报告(仅依赖 moonbitlang/core/json)
│  │  └─ protocol/             # JSON 协议门面:请求解析/分发 + 内核公开 API 的统一出口
│  ├─ kernel/                  # MoonBit → JS 桥(globalThis.Cm*/window.CairnMeasure 适配前)
│  ├─ batch/                   # 原生 CLI:参数分发/文本与 JSON 模式 + io.mbt(文件读取/BOM/分行)
│  └─ web/                     # 零依赖前端(index.html、css/app.css、js/*.mjs、生成的 kernel.js)
├─ examples/                   # 必要功能样例 + generated/ 实际导出产物
├─ scripts/                    # build-kernel.mjs、export-demo.mjs、derive-trig-projection.py
├─ tests/
│  ├─ support/harness.mjs      # 验收公共工具:路径、batch 定位、静态服务器、Chrome、until/idle
│  └─ acceptance/              # 6 个功能验收套件(core/regression/ui/copy-group/store/cli)
├─ docs/                       # 当前架构、R2/R2.1 契约与验收、历史归档、任务书
├─ devlog/                     # 开发记录与截图(历史)
├─ moon.mod / LICENSE / SOURCES.md / README.md / .gitignore
```

没有 `cmd/`、根级 `web/`、`src/core` 扁平文件、`kernel-mock.js`、旧 R2/R2.1 临时验收脚本。

## 2. MoonBit 包与依赖

```text
numeric  →  core/{math, bigint, json(tests)}
lang     →  numeric, core/{json, math}
export   →  core/json
protocol →  lang, numeric, export, core/json
kernel   →  protocol
batch    →  protocol, lang, core/{async, async/fs, async/stdio, env}
```

| 包 | 文件 | 职责 / 统一接口 |
|---|---|---|
| `numeric` | `units.mbt` | 单位注册表、量纲指纹、换算因子、显示串、最近单位提示 |
| | `measure.mbt` | `UnitAtom`/`Measure` 类型定义；加减乘除/幂/开方/换算；**全部测量数学** `m_sin/m_cos/m_tan/m_ln/m_exp/m_abs/m_asin/m_acos/m_atan/m_sqrt`(统一 `m_*` 命名，旧 `r2c_m_*` 已并入/删除) |
| | `primitives.mbt` | 标量初等函数唯一实现：`sin/cos/tan` 为积分内积 Legendre 正交投影；`exp/ln/sqrt/asin/acos/atan` 为 `@math` 的薄封装；`d_pow` 统一幂；`trig_sin_proj/trig_cos_proj` 系数与投影测试共用 |
| | `polynomial.mbt` | 多项式实根求解 `solve_real_roots`(Sturm/高精度隔离) |
| | `linear.mbt` | 线性方程组分析/高斯消元/QR 最小二乘/条件数(从旧 `solver.mbt` 拆出) |
| `lang` | `types.mbt` | **所有语言/数据/图表/标签类型合并的一处定义**：`Value`、`DisplayState`、`Diagnostic`、`CellInput`、`RunOutcome`、`ArrayData`/`IterState`、`Table*`、`Chart*`/`Curve*`、`SolutionData`、`LabelInfo`、`RefHandle`、`RunOptions`… |
| | `lexer.mbt` `parser.mbt` `ast.mbt` `interp.mbt` `latex.mbt` | 词法/语法/AST/求值/源码 LaTeX |
| | `math_eval.mbt` | 数学/求解求值：单一 `MathOp` 名称表统一 parser/内置名/值求值/常量折叠/多项式/AD/nsolve 分支(旧重复表与旧 `math_real`/`math_apply` 等删除)；`r2_eval_math`、`r2_dispatch_solve` 等入口 |
| | `arrays.mbt` `tables.mbt` `curves.mbt` `labels.mbt` | 数组/迭代、表格与散点、`plot`/`curve` 自适应采样与图层、`label`/`ref` 运行时与计算环检查 |
| | `serialize.mbt` | `value_kind` / `value_to_json` / `value_debug`（原 `builtin.mbt`） |
| | `reexports_numeric.mbt` | `pub using @numeric`：把数值/测量 API 统一暴露给 lang 内部与协议层(供旧代码不限定名使用) |
| `export` | `export_types.mbt` `tikz_latex.mbt` `export_protocol.mbt` | 图表导出模型解析/TikZ/LaTeX/报告生成/`figure_tikz`+`report_latex` 协议处理；独立于 lang/numeric |
| `protocol` | `protocol.mbt` `reexports.mbt` | JSON 协议分发(`run`/`latex`/`convert`/`table_latex`/导出)；`pub using @lang/@numeric/@export` 保留旧 `@core` 公开 API 兼容面(41 函数/33 类型)，并新增 `r2_table_latex`/`parse_unit_atoms` 等必要公开 |
| `kernel` | `kernel.mbt` | `cm_version`/`cm_handle_request`；仅依赖 `protocol` |
| `batch` | `main.mbt` `io.mbt` | CLI 参数/退出码/输出；`io.mbt` 统一文件读取(stdin/路径)、BOM、分行成 `CellInput` |

**统一接口约定**：跨包只通过 `pub` 符号 + 各包 `pkg.generated.mbti`；`lang` 不直接调用 `protocol`，
`export` 不依赖 `lang`/`numeric`；`protocol` 是外部(JS 桥/CLI)的**唯一门面**，需要旧 `@core.*` 名字的
调用方改导入 `src/core/protocol`(如 `@protocol.Value`、`@protocol.handle_request`)。

### 数学层去重摘要

- 标量初等函数：每种运算只有一份实现/一个入口，值求值、常量折叠、AD/nsolve jet、测量路径全部调用
  同一原语；删除旧自定义 `exp/ln` 级数副本与 `d_tan` 等别名；`sin/cos/tan` 保持正交投影实现。
- 名称表：`MathOp` 单一枚举 + 名称/元数/规则表，替代分散的 `"sin"`/`"cos"`/… 硬编码列表；
  `r2c_is_reserved_unknown` 复用 parser `reserved_kind`；删除 interp 旧 `ascii_lower_of` 等重复。
- 测量数学：统一 `m_*` API(含 `m_sources_fingerprint`)，`r2c_math_measure` 只做分派；错误消息/量纲规则不变。
- 求解器按职责拆为 `polynomial.mbt`(多项式根)与 `linear.mbt`(线性代数)两份，数值算法未改。

## 3. 前端模块（`src/web`）

```text
src/web/
  index.html          (script: js/app.mjs; 不含 mockBadge)
  css/app.css
  js/
    app.mjs           应用壳:状态/持久化/任务/撤销/导入导出/详情/标签与图注 UI/曲线接线(原 page.mjs)
    analysis.mjs      符号/注释/单位分析、F1 详情、补全数据(原 r2-interactions.mjs)
    charts.mjs        图表模型/渲染/图例/悬停/曲线面板/缩放/导出按钮(原 r2-scatter.mjs)
    export-model.mjs  预览模型 → figure 导出模型(原 r2-figure.mjs)
    refs.mjs          标签/引用纯模块:编号、绑定、改名/重绑/反链、组复制、DOM chip(原 r2-refs.mjs)
    table-view.mjs    表格渲染、格式化与 table_latex 请求(原 r2-table.mjs)
    completion.mjs    源码补全; store.mjs localStorage 仓库; worker.mjs Worker 内核客户端
    kernel.js         由 scripts/build-kernel.mjs 生成(勿手改)
    shared/
      format.mjs      数值格式化/修约:clampInt/roundTo/fmtFixed/sigRound/trimExp/needsSci/fmtReal/fmtMeasure/formatSci/fmtRealPlain
      units.mjs       单位因子/轴坐标/刻度:atomFactor/unitFactor/toAxisCoord/normalizeUnit/fmtTick/niceStep/axisTicks
      io.mjs          safeFilename/copyText/downloadBlob/downloadText(剪贴板+下载唯一实现)
      dom.mjs         el(tag, cls, text) 小工具
```

- **去重**：`page.mjs` 与 `r2-table.mjs` 重复的 `roundTo/fmtFixed/sigRound/needsSci` 等合并到
  `shared/format.mjs`；图表与表格的下载/剪贴板/文件名统一到 `shared/io.mjs`；`unitFactor/axisTicks` 等
  移到 `shared/units.mjs`；三份 `el` 合并到 `shared/dom.mjs`。原模块公开导出名保持不变（兼容门面）。
- **移除重复组件 `kernel-mock.js`**：页面启动链统一为 Worker → 主线程真实内核 → 错误横幅；不再维护
  第二套 mock 内核/`mockBadge`/`mockSlow` 降级。真实内核始终由 `kernel.js` 提供。
- 稳定的 DOM/CSS 契约仍保留 `r2-*` 类与 `data-*`(历史验收/样式依赖)，不在本次改名范围。

## 4. 文件与测试入口

| 用途 | 位置 |
|---|---|
| 构建内核 | `node scripts/build-kernel.mjs` → `src/web/js/kernel.js`(先 `moon build --target js src/kernel`) |
| 原生 batch | `moon build --target native` → `_build/native/debug/build/src/batch/batch.exe` |
| 导出样例 | `node scripts/export-demo.mjs` → `examples/generated/demo-*` (XeLaTeX 两遍校验) |
| 投影系数复现 | `python scripts/derive-trig-projection.py` |
| 验收公共工具 | `tests/support/harness.mjs`(ROOT/WEB_DIR/KERNEL_JS/DEMO_FILE、findBatch、buildNativeBatch、startStaticServer、launchApp、makeUntil、waitRunIdle) |
| 功能验收 | `tests/acceptance/{core,regression,ui,copy-group,store,cli}.mjs` |
| 必要样例 | `examples/{demo,poles,bindings,t2-axis}.cmeasure`、`examples/batch.txt`、`examples/generated/` |

样例精简：保留主演示 + 跨零断线 + 横轴绑定 + 表格/引用绑定四个功能样例与一个文本批处理样例；
删除首轮旧演示(old r2-demo/ball-density/quintic/demo.txt)与旧导出 fixture。旧验收脚本与旧样例仍可从
`r2.1-final` 标签的 Git 历史取回；新验收套件覆盖：内核与导出协议(core)、既有语言/数学/数组/表格/散点
回归(regression)、真实 Chrome 页面功能(ui)、复制组(copy-group)、store 持久化(store)、CLI(cli)。
MoonBit 白盒测试保留各层代表性功能用例(见各包 `*_wbtest.mbt`)，删除重复/巨量的历史穷举测试文件。
