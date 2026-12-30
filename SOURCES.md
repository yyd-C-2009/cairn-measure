# 来源与授权清单

## 本项目原创代码

除下述说明外,本项目所有源码(MoonBit 内核、批处理入口、Web 页面、存储层)均为
本次为 Cairn Measure 0.1 起草的原创实现,采用 Apache-2.0 许可(见 LICENSE)。

2026-12-26 的目录/接口整理只重组、合并和删减本项目已有原创代码(按功能分包、合并数学函数与
前后端重复实现、精简白盒测试与历史样例),未引入新的第三方源码或外部数据;许可与来源不变。

## 参考但未复制的项目

- 设计上参考了已有项目的交互思想——修订号乐观并发(`WORKSPACE_CONFLICT`)、
  草稿与最近成功修订分离、进程中断后只恢复到完整旧版或完整新版。
  **未复制其任何源码、配置或文本**;本项目的实现全部独立完成。
  如需将本项目以开源形式发布,该思想层面参考不构成代码衍生。

## 第三方组件

- MoonBit 工具链(moon/moonc,0.1.20261218)与标准库 moonbitlang/core:构建与运行环境,
  随内核以 Apache-2.0 发布其许可文本由上游维护;本仓库不内嵌其源码副本。
- Web 页面仅使用原生 HTML/CSS/JS,不引入第三方运行时依赖。

## R3.0 引入的第三方源码

- **MoonODR 0.1**(MIT License,Copyright (c) 2026 MoonODR contributors):
  复制其非测试源码到 `src/core/odr/`(types/core/model/solver/api 五个包),并按本仓库模块名
  `yangyiding/cairn-measure/src/core/odr/...` 改写 `moon.pkg` 依赖;不保留对本地路径的构建依赖。
  保留 MIT 许可全文于 `src/core/odr/LICENSE`,上游声明于 `src/core/odr/THIRD_PARTY_NOTICES.md`。
  它是对 ODRPACK95 v3.5.1(tag `v3.5.1`,commit `68dbeffff4275bd7b9053c504a7d53bf4f9a5cb9`)
  显式加权正交距离回归核心的 MoonBit 子集翻译;原版 ODRPACK95 公有领域,Hugo Vale 的现代化
  修改为 MIT。本仓库仅用其 `@api.fit` 处理双轴误差 ODR;仅 y 误差的加权 LM 由本项目自行实现,
  未复制其测试、样例或上游 Fortran/BLAS 源文本。

## R3.3 光谱分析生态核查（未引入第三方源码）

- **MoonSpectralPrep**（`Qjoy127/moonspectralprep`，GitHub
  <https://github.com/Qjoy127/moonspectralprep>，Mooncakes 0.2.0/0.3.5，2026-12-29 核查）：MIT License，
  Copyright (c) 2026 Qjoy127（LICENSE 文本已核对）。功能为连续实验光谱**预处理**：二阶差分
  Whittaker 惩罚基线（AsLS/arPLS/airPLS，五对角 Cholesky/带状 QR）、SNIP、显式区间多项式背景、
  Savitzky–Golay/局部多项式平滑与导数、SNV/MSC/归一化、插值/裁剪/批次对齐与有界管线/JSON 报告；
  README 明确声明不提供 FFT、质谱 centroid/峰匹配、峰检测/多峰拟合，也不提供 FWHM/面积分解。
  因此它不能满足 R3.3 的显著性寻峰、Gaussian/Lorentzian/Voigt 联合拟合与面积/半高宽要求；
  **本仓库未复制或依赖其任何源码、测试或数据**，仅将 AsLS/SNIP/稳健线性等公开算法思想独立实现于
  `src/core/lang/r33_spectral.mbt`，因此不新增第三方声明或 vendored 目录。测试环境
  （NumPy/SciPy/pybaselines）与本仓库无关，未引入运行时依赖。

## 发布包中的许可文件

项目根目录的 Apache-2.0 许可适用于 Cairn Measure 自有代码。再分发内置数值求解器时请同时保留
[MoonODR MIT 许可](src/core/odr/LICENSE)、[ODRPACK95 v3.5.1 MIT 许可](src/core/odr/ODRPACK95-LICENSE)
与[上游声明及 BLAS 条款](src/core/odr/THIRD_PARTY_NOTICES.md)。
