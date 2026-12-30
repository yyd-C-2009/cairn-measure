# Cairn Measure

用 MoonBit 处理物理实验数据。从带单位的测量值出发，计算派生量及其不确定度，分析数据表和光谱，最后导出 LaTeX 表格与 TikZ 图。Windows 桌面程序、命令行和浏览器计算页共用 MoonBit 计算内核。

[Windows 桌面版](#windows-桌面版) · [命令行](#第一次运行) · [浏览器计算页](#浏览器计算页) · [复现实验](docs/NIST-MISRA1A.md)

![Windows 原生版展示的 NIST 压力与吸附体积拟合曲线及残差](https://raw.githubusercontent.com/yyd-C-2009/cairn-measure/main/docs/assets/nist-chart.png)

打开 [NIST Misra1a 吸附实验](examples/nist-misra1a.cmeasure)，可看到 14 个实测点、蓝色拟合曲线和红色残差。把拟合初值从 `{250, 0.0005}` 改为 `{500, 0.0001}`，比较两次估计的吸附上限。两组初值均给出约 **238.94213**。数据来源和检查方法见[认证值对照](docs/NIST-MISRA1A.md)。

## 第一次运行

安装 [MoonBit 工具链](https://www.moonbitlang.com/download/) 和 Git。确认 `moon version --all` 显示的 moonc 至少为 1.0.0-rc3。原生入口只需要 MoonBit 及其原生编译环境。

```sh
git clone https://github.com/yyd-C-2009/cairn-measure.git
cd cairn-measure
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

## Windows 桌面版

在已克隆仓库的根目录运行。首次构建需要下载原生界面依赖，请使用带 C++ 桌面开发工具的 Windows 环境。

```powershell
moon build --target native
cd native-ui
moon run --target native --release app -- --open ../examples/nist-misra1a.cmeasure
```

在左栏编辑公式，右栏显示结果。滚轮翻页，按住 Ctrl 滚动缩放图表，按住 Ctrl 拖动平移，双击图表复位。桌面模块的构建和测试见[原生界面说明](native-ui/README.md)。

## 浏览器计算页

额外安装 Node.js 24 和 Python 3。在仓库根目录执行以下命令。

```sh
node scripts/build-kernel.mjs
python -m http.server 8787 --bind 127.0.0.1 --directory src/web
```

打开 <http://127.0.0.1:8787/>，从「任务 → 导入 .cmeasure」选择样例。计算在本地 Worker 中运行。草稿保存在当前浏览器的 localStorage 中，清理浏览器数据前请导出文档。修改 MoonBit 内核后需重新构建 JS 并刷新页面。

| 想试的功能 | 可导入的文件 | 观察重点 |
|---|---|---|
| 函数与定义域 | [r41-functions](examples/r41-functions.cmeasure) | 参数约束、函数传递和 $ 冻结捕获 |
| 公开数据 | [nist-misra1a](examples/nist-misra1a.cmeasure) | 双初值拟合、残差、认证值对照 |
| 图表和报告 | [demo](examples/demo.cmeasure) | 曲线叠加、图注引用、TikZ 和 LaTeX 导出 |
| 数据清洗 | [r31-data](examples/r31-data.cmeasure) | CSV/TSV、原始行号、缺测和筛选 |
| 非线性回归 | [fitnl](examples/fitnl.cmeasure) | 模型参数与拟合结果 |
| 光谱分析 | [r33-spectra](examples/r33-spectra.cmeasure) | 基线、寻峰、峰形拟合与半高宽 |
| 测量对象 | [r40-data](examples/r40-data.cmeasure) | 来源、协方差、相关系数和单位 |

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

自有代码采用 [Apache-2.0](LICENSE)。内置 MoonODR 及其上游许可见[来源清单](SOURCES.md)和[第三方声明](src/core/odr/THIRD_PARTY_NOTICES.md)。
