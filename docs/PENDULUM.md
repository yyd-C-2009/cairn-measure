# 单摆测重力加速度 g（模拟实验案例）

样例文件：[examples/pendulum.cmeasure](../examples/pendulum.cmeasure)。

> **数据性质**：全部计时和摆长数据都是**模拟合成**的，不是真实实验记录。合成时取真实值
> `g_true = 9.81 m/s²`，按 `t20 = 40π√(L/g_true)` 计算 20 个全周期时间，再叠加固定的
> 小偏差得到 3 次重复计时。样例只用于演示单位、不确定度传播、重复测量和导出流程。

## 模型与假设

小角度单摆周期 `T = 2π√(L/g)`，因此

- `g_i = 4π² L_i / T_i²`
- 线性形式 `T² = a L`，斜率 `a = 4π²/g`，由拟合斜率得 `g_fit = 4π²/a`。

假设：摆角小于 5°（小角近似）；细线轻且不可伸长；摆球视为质点；忽略空气阻力；
`T²` 对 `L` 过原点；各次计时和各个摆长的测量误差相互独立；`L` 的 1σ 不确定度为
`0.002 m`，每次 20 周期计时的 1σ 不确定度为 `0.10 s`。主要系统误差（摆角偏大、摆球
半径未折算、计时反应时间）未另行建模，结果只反映所声明的模拟不确定度。

## 数据、单位与重复测量

摆长 `L`（单位 `m`）：`0.400, 0.550, 0.700, 0.850, 1.000`，每个均为
`± 0.002 m`。每个摆长独立重复测量 3 次 20 个全周期的时间 `t20`（单位 `s`）：

| L / m | 第 1 次 t20 / s | 第 2 次 t20 / s | 第 3 次 t20 / s |
|---:|---:|---:|---:|
| 0.400 | 25.30 ± 0.10 | 25.40 ± 0.10 | 25.39 ± 0.10 |
| 0.550 | 29.80 ± 0.10 | 29.71 ± 0.10 | 29.81 ± 0.10 |
| 0.700 | 33.54 ± 0.10 | 33.64 ± 0.10 | 33.56 ± 0.10 |
| 0.850 | 37.05 ± 0.10 | 36.94 ± 0.10 | 37.01 ± 0.10 |
| 1.000 | 40.10 ± 0.10 | 40.16 ± 0.10 | 40.07 ± 0.10 |

单元格中用独立测量字面量表示每个 `t20`，因此 Cairn Measure 按独立来源合并：
`T_i = (t_i1 + t_i2 + t_i3)/60`（除以 3 次再除以 20 个周期），自动得到
`σ(T_i) = 0.10/(20√3) ≈ 0.00289 s`。样例随后逐摆长计算

```text
g_i = 4*pi^2*L[i]/P_i^2
w_i = 1 / unc[g_i]^2
g   = Σ(w_i*g_i) / Σw_i
```

`w_i` 由 `unc[g_i]` 计算，作为精确权重参与线性传播，最终 `g` 的合成不确定度为
`1/√Σ(1/σ_i²) ≈ 0.01946 m/s²`。同时用 `fitnl` 对 `T²`–`L` 做过原点双轴误差 ODR
拟合（`errors=xy; sigma_x=0.002 m`，`T²` 的逐点不确定度自动作为 y 向已知噪声），
用协方差给出斜率标准误并换算 `g_fit_se = 4π²·se(a)/a²`。

## 计算结果

| 量 | 数值 | 单位 |
|---|---|---|
| 加权平均 `g` | `(9.808 ± 0.019)`（未修约 9.8080876, u=0.0194563） | m/s² |
| ODR 斜率 `a` | `4.025084 ± 0.007984` | s²/m |
| 由斜率得 `g_fit` | 9.8080967（标准误 0.0194559） | m/s² |
| 拟合优度 | χ² = 0.13468，dof = 4，χ²/dof = 0.03367，status = ok | — |
| 独立参考值 `g_n` | 9.80665（约定标准重力加速度，精确值） | m/s² |
| 偏差 `g - g_n` | `(0.0014 ± 0.0195)`，即约 `0.074σ`，与参考值一致 | m/s² |

参考值 `9.80665 m/s²` 是 CGPM 约定的标准重力加速度，独立于本样例的模拟数据；它不代表
实验地点的实测本地值。逐点 `g_i`（见导出表格）：`9.819±0.066, 9.798±0.052,
9.803±0.044, 9.805±0.038, 9.816±0.034 m/s²`。

## 实际导出 LaTeX 表格与图

在浏览器计算页中导入 `examples/pendulum.cmeasure` 后：

1. **LaTeX 表格**：在 `c_table` 表格工具栏点击「预览 LaTeX」「复制 LaTeX」或「下载 .tex」。
   导出使用文档中的 `settings.tableUI.c_table`（隐藏行号列 `n`、自定义表头、`L` 列
   `fixed:3`、不确定度 2 位有效数字）。实际得到的内核输出：

```latex
\begin{tabular}{rrrr}
\hline
\textbf{摆长 L} (\(\mathrm{m}\)) & \textbf{周期 T} (\(\mathrm{s}\)) & \textbf{T\textasciicircum{}2} (\(\mathrm{s^{2}}\)) & \textbf{g\_i} (\(\mathrm{m/s^{2}}\)) \\
\hline
$(0.400 \pm 0.002)\,\mathrm{m}$ & $(1.2682 \pm 0.0029)\,\mathrm{s}$ & $(1.6082 \pm 0.0073)\,\mathrm{s^{2}}$ & $(9.819 \pm 0.066)\,\mathrm{m/s^{2}}$ \\
$(0.550 \pm 0.002)\,\mathrm{m}$ & $(1.4887 \pm 0.0029)\,\mathrm{s}$ & $(2.2161 \pm 0.0086)\,\mathrm{s^{2}}$ & $(9.798 \pm 0.052)\,\mathrm{m/s^{2}}$ \\
$(0.700 \pm 0.002)\,\mathrm{m}$ & $(1.6790 \pm 0.0029)\,\mathrm{s}$ & $(2.8190 \pm 0.0097)\,\mathrm{s^{2}}$ & $(9.803 \pm 0.044)\,\mathrm{m/s^{2}}$ \\
$(0.850 \pm 0.002)\,\mathrm{m}$ & $(1.8500 \pm 0.0029)\,\mathrm{s}$ & $(3.423 \pm 0.011)\,\mathrm{s^{2}}$ & $(9.805 \pm 0.038)\,\mathrm{m/s^{2}}$ \\
$(1.000 \pm 0.002)\,\mathrm{m}$ & $(2.0055 \pm 0.0029)\,\mathrm{s}$ & $(4.022 \pm 0.012)\,\mathrm{s^{2}}$ & $(9.816 \pm 0.034)\,\mathrm{m/s^{2}}$ \\
\hline
\end{tabular}
```

   等价的协议操作为原生批处理 `--json` 发送 `{"op":"table_latex","language":"0.1",
   "cells":[...],"tableId":"c_table","options":{...}}`（`options` 由 `tableUI` 规范化得到：
   `hidden:["n"]`、`titles`、`formats:{"c1":"fixed:3"}`、`uncertaintyDigits:2`、
   `notation:"auto"`）。

2. **LaTeX/TikZ 图**：在 `c_fit` 图表面板导出 TikZ 片段或独立 `.tex`（与页面预览共用
   `computeScatterModel` → `buildFigureExportModel` → 内核 `figure_tikz`）。实际独立导出
   为 4346 字符、39 行，包含 5 个观测点、129 点 ODR 拟合曲线、图注与 `\label`。开头与
   关键输出如下（坐标列表此处节选）：

```latex
\documentclass[UTF8]{ctexart}
\usepackage{amsmath,amssymb}
\usepackage{pgfplots}
\pgfplotsset{compat=1.18}
\usepackage[bookmarks=false]{hyperref}
\begin{document}
\begin{figure}[htbp]
\centering
\begin{tikzpicture}
\begin{axis}[xlabel={$x$ / m}, ylabel={a * x / s\textasciicircum{}2}, xmin=0.4, xmax=1, ymin=1.60824669444, ymax=4.02508447488, legend pos=north west]
\addplot[only marks, mark=*, mark size=2.2pt, color={rgb,255:red,192;green,57;blue,43}, draw={rgb,255:red,192;green,57;blue,43}] coordinates {(0.4,1.60824669444) (0.55,2.21612844444) (0.7,2.819041) (0.85,3.4225) (1,4.02203025)};
\addlegendentry{Observed}
\addplot[no marks, color={rgb,255:red,31;green,111;blue,235}, solid, line width=1.2pt] coordinates {(0.4,1.61003378995) (0.4046875,1.62890137343) ... (1,4.02508447488)};
\addlegendentry{ODR 拟合 (n=5)}
\end{axis}
\end{tikzpicture}
\caption{图注：T²–L 过原点加权正交拟合（模拟数据），由斜率 a 得 g = 4π²/a；数据见 表~\protect\ref{tab:43091a6c}。}\label{fig:1fc2d85b}
\end{figure}
\end{document}
```

   独立图导出报告 `unresolved` 警告 1 条：图注中的表引用 `summary`（`tab:43091a6c`）不在
   单独的图导出中，因此保留 `\ref` 由整篇 LaTeX 解析；另有 1 条提示：`fitnl` 拟合图不叠加
   连续函数图层。将表和图一起放入整篇 `report_latex` 时可解析该表引用。

## 复现与验证

在仓库根目录构建原生入口后，使用浏览器计算页导入样例即可复现上述单元格和导出；或把
`.cmeasure` 的 `cells` 作为 `{"op":"run","language":"0.1","cells":[...]}` 发给
`batch --json -`，应返回 `ok:true`、`labels` 含 `summary(table)` 与 `fit(chart)`，且结果
`c_g` 为 `9.808087648725252 ± 0.019456298483174858 m/s^2`。本次验证使用 `git archive
b50bcfa` 解出的独立临时目录中的构建产物，样例运行与两类导出均成功；未修改任何既有测试或
核心实现。
