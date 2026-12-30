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

## R3.0 通用非线性加权拟合(`fitnl`)与双轴 ODR

在保留既有 `fit[ref["标签"], 1|2]`(OLS 直线/二次)与 `deming` 不变的前提下,新增内置
`fitnl` 与 `fitpred`。算法位于纯 MoonBit 内核 `src/core/lang/fitnl.mbt`,线性代数辅助
`src/core/numeric/linear.mbt::r2c_qr_pivoted_cov`;双轴误差 ODR 复用仓库内 vendored 的
MoonODR(`src/core/odr/`,MIT,来源见 `SOURCES.md`),不依赖 Python 或绝对路径。

### 语法

```
F[t] := A*exp[-k*t]+B
t = {0 s, 1 s, 2 s, 3 s, 4 s}
kt = 0.4 s^-1
y = 3*exp[-kt*t]+2
r = fitnl[F, t, y, {2, 0.2, 1}, "params=A,k,B"]
```

- 模型 `F` 的第一个形参是横轴变量;其余形参(或选项 `params=A,k,B`)按顺序给出待拟合参数。
  也可写成 `F[t, A, k, B] := A*exp[-k*t]+B`,此时无需 `params=`。
- 第 2、3 实参是 x/y 一维数组(可含 `_` 缺测,成对跳过并保留行键);也支持
  `fitnl[F, ref["图标签"], {初值...}, "选项"]` 直接使用已有散点图数据(单组)。
  多组数据用二维数组(x、y 各一组一行)并设置 `groups=G`。
- 第 4 实参是初值数组(逐项求值,所以可混合带单位与无量纲初值);第 5 实参是选项字符串,
  分号分隔 `key=value`:

| 选项 | 说明 |
|---|---|
| `params=A,k,B` | 单形参模型必须显式列参数(或多形参公式) |
| `fixed=B` 或 `fixed=B2` | 固定参数(保持初值,不参与优化) |
| `bounds=A:0..10,k:0.01..5` | 上下界:`lo..hi`,可用 `inf`/`-inf`、留空或带单位(如 `0..2 s^-1`);初值必须在界内 |
| `groups=2` | 多组数据;参数按组独立命名 `A1,B1,A2,B2` |
| `share=k` | 多组间共享参数(只保留一个 `k`) |
| `sigma_y=...`/`sigma_x=...` | 已知绝对噪声(严格正标准差,标量、一维或按组二维数组/变量名);σ 单位须与对应轴量纲一致 |
| `weights_y=...`/`weights_x=...` | 相对权重(严格正逆方差权重,无量纲);与同轴 `sigma_*` 互斥 |
| `errors=y` / `errors=xy` | 仅 y 误差(默认,自实现加权 LM)或双轴误差(ODR,当前仅 groups=1) |
| `tol=1e-10`、`max_iter=200` | 收敛容差与最大迭代次数(别名 `maxit`) |
| `method=auto\|lm\|odr` | 方法校验(双轴误差必须 ODR) |

- 若 y 数组逐点带 `±` 不确定度且未给 `sigma_y`/`weights_y`,自动按已知绝对噪声处理;
  混有带/不带不确定度的点会报无效权重。既无 σ 也无权重时为等权相对模式。
- 单位:数据/初值/界可用语言内置单位;内部按规范单位(m/kg/s)求解,并用现有符号量纲推断
  验证参数量纲(例如 `exp[-k*t]` 要求 `k` 与 `t` 量纲互逆,初值带错单位报 `dimension`)。
  参数值/协方差/标准误以规范单位报告;图轴与曲线按数据首有效点的显示单位绘制。

### 求解与统计

- 仅 y 误差:用 Jet 自动微分得到解析 Jacobian,列尺度 + 活跃集上下界 + Householder QR 求解
  阻尼最小二乘步(不显式求逆、不形成法方程);支持固定参数、上下界触界、共享/分组参数。
- 双轴误差:把同一模型/解析导数回调传给 vendored MoonODR 的显式加权 ODR(`fix_beta`/上下界/
  `sigma_*` 或 `weight_*`),x 与 y 同时带误差。
- 协方差:满秩时由加权 Jacobian 的列主元 QR 得 `(JᵀWJ)⁻¹` 协方差(固定参数行列置 0);
  - 已知绝对噪声:协方差不按残差方差缩放(SE=√diag);
  - 相对权重/等权:协方差乘以 `卡方/自由度`(dof>0 时);
  - 秩亏、存在触界参数、或相对模式 `dof<=0` 时 **不报告协方差/标准误**,并给出说明
    (`covariance=null`/`covarianceNote`),不伪造置信区间。
- 诊断:自由度不足(有效点少于自由参数)报错;全部缺测/空数据报错;无效权重、未知选项、
  初始越界、长度不匹配、量纲冲突均给中文诊断;未收敛(达到 `max_iter` 或无下降步)报 `solve`
  错误并附迭代/卡方/缩放梯度/上次相对降幅。

### 可引用结果

`r = fitnl[...]` 返回 `VChart`(`chart_kind="fit"`,带 `fitnl` 元数据与残差子图数据),并在顶层
写回参数名到环境(单组 `A,k,B`;多组 `A1,k,B1,A2,B2`),之后可直接引用参数或调用模型。
`VChart` 上支持属性访问:

- 参数名:`r.A`、`r.k`(有量纲为测量量,如 `0.4 1/s`;无量纲为实数)
- `r.chi2`/`r.rss`/`r.dof`/`r.n`/`r.skipped`/`r.iterations`/`r.rank`/`r.covAvailable`
- `r.cov`(p×p 规范单位协方差,不可用时诊断说明)、`r.se`(p 个参数标准误)
- `r.pred`/`r.resid`(数据点预测与 `观测-拟合` 残差,带 y 单位)、`r.x`/`r.y`
- `fitpred[r, x]` 或 `fitpred[r, 组号, x]` 按拟合模型预测标量/一维数组(带单位;纯数按规范单位)

图表结果包含主图(数据点 + 拟合曲线,多组每组一条曲线)与 `fitnl.residualX/residualY`
残差子图数据(轴显示单位);前端渲染摘要(参数±SE、权重模式、卡方、自由度、状态)与残差子图。
JSON 序列化包含全部拟合元数据;运行/重载文档由源文确定性重算。

### 当前限制(如实)

- 双轴误差 ODR 仅支持 `groups=1`(多组请分开拟合或用仅 y 误差模型);模型须为单协变量
  单响应的显式表达式。
- 未实现参数轮廓/置信区间(仅协方差与标准误);`params` 系数只支持实数/测量量数组,不做
  多响应或隐式模型。
- 自由参数数为 0(全部固定)时不做优化,只计算残差/卡方并按规则报告协方差不可用。
- 图表曲线固定 129 点等距采样;常量 x 等退化域曲线标为不可用,不伪造。

## R3.3 光谱分析

光谱背景扣除、显著性寻峰与 Gaussian/Lorentzian/Voigt 多峰联合拟合(`baseline`/`peaks`/`peakfit`)
见独立文档 `docs/R33-SPECTRA.md`；不改变既有 `fit`/`fitnl`/`deming` 语义。
