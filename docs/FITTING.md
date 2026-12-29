# 实验拟合范围与来源核查 · 2026-12-29

## 已交付的功能

`deming[x,y,sx,sy]` 拟合 y = kx + b，返回一维数组 {k,b}。例如：

```
x = {0,1,2}
y = {1,3,5}
p = deming[x,y,0.1,0.2]
p[1]
p[2]
```

预期斜率 2，截距 1。每个轴各有一个固定、严格为正的误差标准差，轴间及各点间误差独立。先把每个轴的数据与标准差换算为该轴同一单位的纯数。输出斜率的单位为纵轴单位除以横轴单位，截距沿用纵轴单位。内核不自动附加单位，拒绝测量量、缺测、嵌套或不等长数组。至少两点。垂直、重合或各方向等价时不提供有限唯一解。近垂直或近各向同性数据对舍入很敏感。

最小化 Σ(yᵢ−kxᵢ−b)²/(sy²+k²sx²)。实现对中心化、按标准差归一化的数据求二维散布矩阵主方向，用共轭式避免负差分支的大数相消。独立编写，无第三方源码、数据或新依赖。只计算点估计，不提供参数误差、逐点权重、相关误差或非线性 ODR。

## 生态核查

查询 [Mooncakes 模块索引](https://mooncakes.io/api/v0/modules) 的名称、描述和关键词，交叉阅读重点仓库 README。GitHub 仓库元数据按 language:MoonBit 分别检索 odrpack、deming、orthogonal distance regression、york regression 均无命中。未检索到不代表不存在，尤其不涵盖未公开、未标注的小模块。以下是候选库，尚未作为依赖引入，声明的许可证与算法能力不代表已通过本项目跨端验证。

|方向|已见实现|决定|
|---|---|---|
|约束拟合、模型组合、协方差、插值、求根、FFT、自动微分|[moonScienceCore 0.6.0](https://github.com/ks250206/moonScienceCore) MIT|先比对 fit 的权重语义，避免再造 lmfit|
|QR、SVD、最小二乘|[CBAKD 0.1.0](https://github.com/CXREN/CBAKD) Apache-2.0|试验小规模病态矩阵，避免依赖 native BLAS|
|单位、不确定度|[LunarUncertainty 0.1.1](https://github.com/FrozenLemonTee/LunarUncertainty) Apache-2.0|保留 Cairn 的同源误差追踪、单位和求解器|
|统计、重采样、信号、数组|[moonstat](https://github.com/moonbitstack/moonstat)、[moondsp](https://github.com/moonbitstack/moondsp)、[moonvec](https://github.com/moonbitstack/moonvec) Apache-2.0|暂缓搬运 statsmodels、FFT 和数组通用层|
|数值微积分、前向微分、表格|[calculus-numerical](https://github.com/Luna-Flow/calculus-numerical)、[autodiff](https://github.com/Luna-Flow/autodiff)、[MoonFrame](https://github.com/ihb2032/MoonFrame)|先做接口适配评估，专用 ODE、符号计算未逐项验证|

## 后续迁移边界

1. 优先逐点 sx、sy 及点内相关系数的直线拟合，然后再评估非线性加权 ODR。以固定误差退化回 deming、交换轴、改变单位、水平和垂直退化、同源相关性为验收项。与独立上游运行结果对照，记录参数、目标函数、收敛状态和失败输入。不得把当前实现称为完整 ODRPACK 移植。
2. [ODRPACK95](https://github.com/HugoMVale/odrpack95#readme) 维护者说明原版为公有领域，维护修改采用 [MIT](https://github.com/HugoMVale/odrpack95/blob/main/LICENSE)。可优先评估求解器本体，移译保留版权和完整许可。排除 [external BLAS](https://github.com/HugoMVale/odrpack95/blob/main/external/LICENSE) 与未单独核对的 LINPACK、样例和数据。Python 包装层的 MIT 不能替代底层审查。
3. [SciPy](https://github.com/scipy/scipy/blob/main/LICENSE.txt) 和 [lmfit](https://github.com/lmfit/lmfit-py/blob/master/LICENSE) 主体 BSD-3-Clause，若移译需保留声明、条款、免责，二进制分发附相应材料，不得暗示背书。先排查具体文件例外。[现代 MINPACK](https://github.com/fortran-lang/minpack/blob/main/LICENSE.txt) 同时列出贡献者许可和芝加哥大学原条款，含指定致谢，暂不搬运。[QUADPACK](https://github.com/jacobwilliams/quadpack/blob/master/LICENSE) 维护版包含 BSD 条款，仅在确认积分缺口后逐文件核查。
4. 上述链接指向可变分支。真正复制之前锁定提交、文件路径和来源，保留逐文件通知并纳入源码和浏览器分发包。当前项目 Apache-2.0 不替代第三方许可。其余通用库只作功能对照，不批量引入源码。
