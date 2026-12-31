# Cairn Measure

用 MoonBit 处理物理实验数据，计算带单位的测量值及其不确定度，分析数据表和光谱，导出 LaTeX 表格与 TikZ 图。

**首次体验和验收请使用网页版。** 网页在本机运行，无需安装桌面版或配置 C++ 编译器。本仓库包含 Web、CLI 和旧版 Windows 界面。R5 桌面应用在独立的 [Cairn UI 仓库](https://github.com/yyd-C-2009/cairn-ui)中。

[基础使用指南](docs/GETTING-STARTED.md) · [启动网页版](#启动网页版) · **[Cairn UI 桌面版（R5）](https://github.com/yyd-C-2009/cairn-ui/tree/main/apps/cairn-measure)** · [R5 启动与帮助](#cairn-ui-r5) · [旧版桌面应用（native-ui）](native-ui/README.md) · [命令行](#命令行) · [复现检查](#复现检查)

## 启动网页版

安装 Git、[MoonBit 工具链](https://www.moonbitlang.com/download/)（moonc 1.0.0-rc3 或更高版本）、Node.js 24 （Python 3 可选）。在终端执行以下命令。

```sh
git clone https://github.com/yyd-C-2009/cairn-measure.git
cd cairn-measure
node scripts/build-kernel.mjs
python -m http.server 8787 --bind 127.0.0.1 --directory src/web
```

Windows 用户也可以直接双击仓库根目录的 `Start-Web.cmd`，自动构建内核并打开浏览器，无需 Python。请保留终端窗口，按 Ctrl+C 停止服务。

如果系统使用 `python3` 或 `py -3` 启动 Python，请替换最后一行的 `python`。

使用 Python 时打开 <http://127.0.0.1:8787/>，从「任务 → 导入 .cmeasure」选择仓库中的 `examples/nist-misra1a.cmeasure`。检查两组初值的拟合结果，吸附上限应均约为 **238.94213**。详见[认证值对照](docs/NIST-MISRA1A.md)。

计算在本地 Worker 中运行。草稿保存在当前浏览器的 localStorage 中，清理浏览器数据前请导出文档。修改 MoonBit 内核后需重新构建 JS 并刷新页面。

| 想试的功能 | 可导入的文件 | 观察重点 |
|---|---|---|
| 功能巡览 | [web-tour](examples/web-tour.cmeasure) | [逐项对照](examples/web-tour.md) |
| 函数与定义域 | [r41-functions](examples/r41-functions.cmeasure) | 参数约束、函数传递和 $ 冻结捕获 |
| 公开数据 | [nist-misra1a](examples/nist-misra1a.cmeasure) | 双初值拟合、残差、认证值对照 |
| 图表和报告 | [demo](examples/demo.cmeasure) | 曲线叠加、图注引用、TikZ 和 LaTeX 导出 |
| 数据清洗 | [r31-data](examples/r31-data.cmeasure) | CSV/TSV、原始行号、缺测和筛选 |
| 非线性回归 | [fitnl](examples/fitnl.cmeasure) | 模型参数与拟合结果 |
| 光谱分析 | [r33-spectra](examples/r33-spectra.cmeasure) | 基线、寻峰、峰形拟合与半高宽 |
| 测量对象 | [r40-data](examples/r40-data.cmeasure) | 来源、协方差、相关系数和单位 |

### 网页数学公式展示

导入 [web-tour.cmeasure](examples/web-tour.cmeasure)，滚到第 14 节查看单摆周期和重力加速度公式。在独立注释单元中输入以下内容即可离线排版。

```text
# $$T=2\pi\sqrt{\frac{L}{g}}$$
```

网页版使用浏览器原生 MathML，支持分式、根号、π 和单个上标或下标。公式仅供展示，不参与计算。无法解析时保留原文。

## 命令行

如需批量计算，请配置原生编译环境，在仓库根目录另开终端运行。

```sh
moon build --target native
moon run src/batch --target native -- --text examples/batch.txt
```

样例的前四个计算单元用质量和半径估算球的密度。

```text
m = 81 +/- 0.3 g
r = 2 +/- 0.01 cm
rho[m,r] := 3*m/(4*pi*r^3)
rho[m,r]
```

结果约为 **(2.417 ± 0.037) g/cm³**。修改半径后重新运行，观察密度和不确定度如何变化。同一来源重复参与运算时会保留相关性，例如 `m-m` 的不确定度为零。

批处理支持 `--text`（每行一个计算单元）、`--json`（单个协议请求）和 `--batch`（请求数组）。文件名换成 `-` 可从标准输入读取。

## 复现检查

在仓库根目录依次执行。批处理依赖原生文件接口，JS 测试只选取共享计算包。

```sh
moon check --target native
moon build --target native
moon test --target native
node scripts/build-kernel.mjs
moon test --target js src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text
node tests/acceptance/cli.mjs
node tests/acceptance/r40.mjs
node tests/acceptance/r41.mjs
node tests/acceptance/nist.mjs
moon package
```

[GitHub Actions](https://github.com/yyd-C-2009/cairn-measure/actions) 在推送和拉取请求时执行上述流程。跨端套件对照原生程序与 JS 内核的协议输出。[R4.1 函数测试](docs/R41-FUNC-ACCEPTANCE.md)覆盖类型、作用域、冻结和测量来源。更多测试见 [R4.0 验收记录](docs/R40-DATA-ACCEPTANCE.md)。

## 实现和适用范围

`src/core` 包含数值计算、语言解释、导出与协议实现，`src/batch` 是原生入口，`src/kernel` 向 `src/web` 提供 JS 接口。模块名为 `yyd-C-2009/cairn-measure`，版本见 `moon.mod`。

默认不确定度传播采用一阶近似。曲线的自适应采样和极点识别使用启发式方法，不能保证检出所有间断点。计算引用只能指向已求值的目标。详见[数据表](docs/R31-DATA.md)、[拟合](docs/FITTING.md)、[光谱](docs/R33-SPECTRA.md)与[测量对象](docs/R40-DATA-DESIGN.md)。

## 许可证

自有代码采用 [Apache-2.0](LICENSE)。双轴误差拟合直接编译 `src/core/odr` 中的 MoonODR 源码，无需另行安装。相关许可见[来源清单](SOURCES.md)和[第三方声明](src/core/odr/THIRD_PARTY_NOTICES.md)。

## Windows 桌面版

### Cairn UI R5

**查阅完整帮助**　点击工具栏「帮助」或选择「帮助 → 补全/帮助」。留空搜索框可浏览全部条目，输入函数名（如 `fitnl`）可筛选。用 ↑ / ↓ 选择条目，按 Page Up / Page Down 翻阅详情。Esc 关闭面板，Enter 会把可插入的模板写入当前编辑器。帮助内容来自[语言目录](src/web/config/language-catalog.json)。

R5 使用独立的 [Cairn UI 工程](https://github.com/yyd-C-2009/cairn-ui#运行-cairn-measure-r5)，提供 [MathJax 公式演示](https://github.com/yyd-C-2009/cairn-ui/blob/main/apps/cairn-measure/mathjax-demo.cmeasure)。首次运行请按框架说明安装 MathJax 依赖。将 `cairn-measure` 与 `cairnui/cairn-ui` 放在同一父目录下，从该父目录运行以下命令。

```sh
cd cairnui/cairn-ui/apps/cairn-measure
moon run --target native --release . -- --open mathjax-demo.cmeasure
```

[旧版 native-ui](native-ui/README.md) 随本仓库提供。下方的 UIA 补丁仅适用于旧版。

### 为什么 R5 改用 Cairn UI

旧版采用了 MoonBit 生态中的 `NoahLiu/native-gui@0.3.3`。我们在 Windows 无障碍接口遍历时发现崩溃，修复需要维护下文所述的依赖补丁。R5 还需要在长文档中协调文本编辑、图表裁剪、滚动和焦点切换，因此改用独立的 Cairn UI 管理布局和输入。旧版保留用于复现和回归测试。这里的故障结论仅针对上述版本。

### 旧版启动方式

在已克隆仓库的根目录运行。首次构建需要下载原生界面依赖，请使用带 C++ 桌面开发工具的 Windows 环境。

```powershell
moon build --target native
cd native-ui
moon run --target native --release app -- --open ../examples/nist-misra1a.cmeasure
```

在左栏编辑公式，右栏显示结果。滚轮翻页，按住 Ctrl 滚动缩放图表，按住 Ctrl 拖动平移，双击图表复位。桌面模块的构建和测试见[原生界面说明](native-ui/README.md)。

### Windows UI Automation 崩溃修复

用 Windows UI Automation（UIA）遍历打开示例文档的控件树时，我们在 `NoahLiu/native-gui@0.3.3` 中复现了访问冲突和堆破坏。导航接口返回了错误的 COM 接口指针，父节点引用计数和部分虚函数表也与 Windows SDK 契约不符。

桌面版启动时会初始化 COM STA。构建前，[补丁脚本](native-ui/uia_patch/apply.mbtx) 会覆盖本项目依赖缓存中的 UIA provider 源码，无需修改系统 DLL。升级依赖时应重新核对补丁。

在 `native-ui` 目录运行以下命令即可打开复测文档。

```powershell
moon run --target native --release app -- --open ../examples/demo.cmeasure
```

要复现原触发条件，需用 UIA 客户端遍历控件树，再关闭窗口。修复后，Debug 和 Release 各连续测试 3 次，应用和探针均正常退出。详见[根因分析与回归记录](docs/UI-NATIVE-UIA-CRASH.md)。
