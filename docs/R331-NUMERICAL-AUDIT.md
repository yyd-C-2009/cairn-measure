# R3.3.1 数值可靠性审计与修复记录

本文件记录 Cairn Measure R3.3.1 对 R3.3 光谱分析数值可靠性问题的审计、修复、独立参考数据与验收结果。本阶段不涉及 UI 原生化、R3.4 扩展或许可变更；未提交、未推送、未改 LICENSE。

## 1. 问题与修复摘要

独立审计发现两个阻塞问题：

- **P0 Faddeeva 数值错误**：原实现在 `|z|<=2.5` 用幂级数、其余用固定 240 层 Laplace 连分数；在中等模长且虚部很小的区域连分数误差严重，并传播到 Voigt 拟合（γ=0.0001/0.01 无噪声真值初值拟合失真）。
- **P1 统计量有效性**：原求解器在 `not-converged` 时仍输出协方差与标准误，且协方差分支存在重复/不可达判断。

修复后：

- `r33_faddeeva` 改为分区域纯 MoonBit 实现（区域 A 幂级数、区域 B Weideman 有理逼近并保留 Fourier 积分内部交叉验证、区域 C 渐近展开）；实轴/对称性/安全复数除法/直接渐近导数全部补齐。
- Voigt 归一化分母及其偏导每峰每参数向量预计算一次；LM/残差/最终曲线共用缓存；同一轮迭代同时计算值与解析导数；FWHM 复用归一化分母。
- 优化器收敛状态与统计量可用性分离；未收敛/秩亏/触界/自由度不足/数值失败时协方差与所有 SE 强制为 `null`；`.cov` 访问返回可理解诊断。清理重复不可达分支。
- 新增独立 SciPy/NumPy/mpmath 参考夹具生成脚本与 132 组峰值拟合参考、11625 点 Faddeeva 网格、13 组 Voigt 比例参考；新增白盒与 Node 验收。Python 仅用于开发期生成夹具，不是运行时依赖。

## 2. 修复前后同一组反例对照

### 2.1 独立审计 Faddeeva 反例

SciPy 参考由 `scipy.special.wofz`（本机 SciPy 1.18.0，NumPy 2.5.1，Python 3.14.6）生成；修复前数值为外部审计给出的原始记录，修复后为当前 MoonBit 内核输出。

| Re(z) | Im(z) | 修复前实部 | SciPy 参考实部 | 修复后实部 | 修复后实部绝对误差 |
|---:|---:|---:|---:|---:|---:|
| 2.51 | 1e-9 | 1.62038749e-8 | 1.8361212845018947e-3 | 1.8361212845019598e-3 | 6.5e-17 |
| 3.09 | 1e-4 | 3.283872938e-2 | 7.860986376354628e-5 | 7.860986376356793e-5 | 2.2e-17 |
| 2.51 | 0.01 | 9.333037874e-3 | 3.121650246038773e-3 | 3.121650246038693e-3 | 8.0e-17 |
| 2.52 | 0.1 | 1.428626728e-2 | 1.4241120786634946e-2 | 1.4241120786634906e-2 | 4.0e-17 |

### 2.2 实际 Voigt 拟合（无噪声、真值初值）

数据：`x = np.arange(-50, 51)/10`，`y = voigt_profile(x,1,gamma)/voigt_profile(0,1,gamma)`；选项 `model=voigt; peaks=1; baseline=none; init=0,1,1,gamma`。

| γ 真值 | 修复前 γ 拟合值 | 修复后 γ 拟合值 | 修复后相对误差 | 修复后最大点残差 | 状态 |
|---:|---:|---:|---:|---:|---|
| 0.0001 | 0.00205934568 | 0.00009999999999914983 | 8.50e-12 | 2.22e-16 | ok |
| 0.01 | 0.01128402847 | 0.010000000000000002 | 1.73e-16 | 2.50e-16 | ok |
| 0.5 | 0.49999999969 | 0.5 | 0 | 3.89e-16 | ok |

修复前 γ 拟合偏差分别约为真实值的 2059 倍（γ=0.0001）与 12.8%（γ=0.01）；修复后均在强制验收阈值内（center 1e-8、height/sigma 1e-8、gamma 1e-5、点残差 1e-9）。

### 2.3 P1 未收敛仍给协方差反例

数据 `x_i=-5+0.1i (i=0..100)`、`y_i=2exp(-x_i^2/2)`，选项 `model=gaussian; peaks=1; baseline=none; init=0.6,1.6,0.8; max_iter=1`：

- 修复前：`not-converged`，仍返回协方差，峰高约 `1.59289455`，`heightSe≈0.03953070`。
- 修复后：`status="not-converged"`、`optimizerConverged=false`、`converged=false`、`covavailable=false`、`hascov=false`、`covariance=null`、`centerSe/heightSe/sigmaSe/gammaSe=null`、`baselineB0Se/B1Se=null`；保留最后参数（峰高 `1.5928945469005875`）、预测/残差（101 点）、`chi2`、`rss`；`covarianceNote` 为「优化未收敛(status=not-converged)，不报告协方差/标准误」；`r.cov` 返回中文诊断错误而非常量零矩阵/NaN。

## 3. Faddeeva 算法说明、分段依据与精度

### 3.1 定义与定义域

`w(z)=exp(-z²)erfc(-iz)`，当前实现声明支持上半平面 `Im(z)>=0`（Voigt 中 `γ>0` 自然满足）；`Im(z)<0` 未实现反射公式与溢出处理，返回 NaN 并在文档中明确限制。对 `Re(z)<0` 使用 `w(-conj z)=conj(w(z))` 映射到非负实部；实轴 `y=0` 显式覆盖 `Re w(x)=exp(-x²)`。复除法/倒数使用 Smith 缩放算法避免 `re²+im²` 溢出/下溢；模长使用缩放 hypot 形式。

### 3.2 区域 A：`|z|<=1.5`

利用 `w'(z)=-2z w(z)+2i/√π` 得系数递推 `a0=1`、`a1=2i/√π`、`a_{n+2}=-2a_n/(n+2)`。直接递推项 `T_{n+2}=T_n(-2z²)/(n+2)`，奇偶两支并行，**两支同时满足** `|T_next|<=1e-17*(|sum|+1e-300)` 才停止（最大 200 轮），用 Neumaier 补偿求和合并实/虚部；避免独立累积高次幂和阶乘造成上溢。内部诊断记录迭代次数、是否收敛。

### 3.3 区域 B：`1.5<|z|<10` 与离散误差核对

按任务初始方案实现 Fourier 积分：

```
Re w(z)=1/√π ∫_0^16 e^{-t²/4-yt} cos(xt) dt
Im w(z)=1/√π ∫_0^16 e^{-t²/4-yt} sin(xt) dt
```

截断误差上界为 `erfc(8)`；预计算复合 Gauss–Legendre 节点、权重及 `e^{-t²/4}`，实虚共享指数，Neumaier 补偿求和。

**独立离散误差核对与边界调整依据**：用 SciPy 参考在审计网格 4808 点与扩展网格（含 `x` 到 10、小虚部与随机对数网格）上检查：

- 初始 16 子区间 ×16 点 GL（256 节点）：审计网格全部通过（maxAbs 1.138e-15，maxRel 5.209e-9），但扩展网格有 7 个相对误差超 1e-8 的点，最差为 `(6.5,1e-6)` 的实部（`v=1.385835389098076e-8`，绝对误差 `5.175e-16`，相对 `3.735e-8`）；
- 加密到 32 子区间 ×16 点 GL（512 节点）：同一扩展网格 0 失败，maxAbs 1.894e-15，maxRel 3.551e-9；
- 最终验收对夹具中区域 B 的 5628 点检查：0 失败，maxAbs 1.887e-15，maxRel 6.896e-9，全部满足 `|Δ|<=5e-14+5e-12|ref|` 及 `|ref|>=1e-8` 时相对 `<=1e-8`。

**性能导致的生产实现调整**：512 节点需要每点数百次三角函数，JS 探针中 4808 点 Fourier 积分约 521 ms，而 Weideman 有理逼近约 65 ms。因此按任务允许的后续方案，区域 B 生产实现改为 Weideman (1994) N=48 有理逼近（`L=5.825901260487881`；48 项标准 DFT 系数以全精度常量内嵌，Horner 复数求值），并把 `r33_faddeeva_integral_eval` 保留为内部交叉验证工具（白盒与验收均检查积分与 SciPy 参考）。注意：用 MoonBit 运行时直接双精度 DFT 生成系数会与 numpy FFT 系数相差约 `8.7e-15`，在 `x=4.29` 附近产生 `1.09e-7` 相对误差；内嵌 numpy/标准 DFT 精确常量后该点相对误差降至 `1.7e-9`，这属于算法常量精度问题，已记录并验证。

### 3.4 区域 C：`|z|>=10`

采用渐近展开：

`w(z) ~ i/(√π z) Σ_{n>=0} T_n`，`T_0=1`，`T_{n+1}=T_n(2n+1)/(2z²)`。

停止条件：① 当前/下一项相对于累积和 `<=1e-17`；② 下一项模长开始增大（最优截断，`truncated` 诊断标记）；③ 500 步安全上限（`truncated` 且不声称收敛）。使用 `1/z` 与缩放乘法，避免直接平方溢出。导数直接由同一递推项计算：

`w'(z) ~ -i/(√π z²) Σ (2n+1)T_n`，

避免远场 `-2zw+2i/√π` 的严重消去。内部 `r331_probe` 诊断输出各点区域、最大迭代、未收敛数与截断数；夹具全网格生产实现 `maxIterations=26`、`unconverged=0`、`truncated=0`。

## 4. Voigt 导数与极限核查

`z=(x-c+iγ)/(σ√2)`，`z0=iγ/(σ√2)`，`g=Re w(z)`，`g0=Re w(z0)`，`shape=g/g0`：

- `dg/dx = Re(w'(z))/(σ√2)`
- `dg/dσ = -Re(w'(z) z)/σ`（`∂z/∂σ=-z/σ`）
- `dg/dγ = -Im(w'(z))/(σ√2)`
- `dg0/dσ = Im(w'(z0)) z0.im / σ`
- `dg0/dγ = -Im(w'(z0))/(σ√2)`
- `dshape/dx = (dg/dx)/g0`；`dshape/dp = (dg/dp)/g0 - (g/g0²)(dg0/dp)`，`p∈{σ,γ}`（归一化分母导数贡献已包含）。

每峰在给定参数向量下只计算一次 `g0`、`inv_ss=1/(σ√2)`、`dg0/dσ`、`dg0/dγ`，残差/chi2 只需峰形值，LM 与最终 Jacobian 共享值+导数求值，FWHM 二分也复用归一化分母。保留原 LM、增广 Householder QR 与列主元 QR 框架。

极限与验收：

- `γ→0+`：shape→Gaussian，FWHM→`2√(2ln2)σ`，面积因子→`σ√(2π)`；白盒 `γ=1e-9` 检查通过。
- `σ→0+`：shape→Lorentzian，FWHM→`2γ`，面积因子→`πγ`；白盒 `σ=1e-6` 检查通过。
- 归一化中心 `shape(0)=1`（绝对误差 0）；缩放不变性白盒通过。
- 13 组 SciPy/mpmath 对照（γ/σ ∈ {1e-8,1e-6,1e-4,1e-2,0.1,1,10,100,1e4,1e6}，另含 σ=0.7 缩放检查）：归一化峰形 maxAbs `2.109e-15`（阈值 1e-10）；FWHM maxRel `7.399e-16`（阈值 1e-8）；面积 maxRel `7.087e-16`（阈值 1e-8）；中心归一化 0（阈值 1e-13）；无量纲解析导数 `σ·dshape/dx`、`σ·dshape/dσ`、`σ·dshape/dγ` maxAbs `1.149e-14`，相对允许包络的最大比值 `6.637e-7`（阈值 `1e-8+1e-6|ref|`），JS 与 native 结果一致通过。

## 5. 统计有效性修复（P1）

正式协方差/参数标准误仅在同时满足以下条件时报告：

```
optimizer_converged && rank == npar && !any_bound
&& covariance_numerically_valid && (absolute_sigma || dof > 0)
```

- 新增 `optimizer_converged`（序列化 `optimizerConverged`）与 `functionEvaluations` 字段；`.converged` 只反映优化器收敛，不等同于统计量可用；`.covavailable`/`.hascov` 由协方差是否实际可用决定。
- 所有未收敛结果强制 `converged=false`、`covavailable=false`、`hascov=false`、`covariance=null`、全部峰与背景 SE 为 `null`；保留最后参数、预测曲线、残差、`chi2`/`rss`（数值失败时保留可表示的有限 rss 与残差/预测，并明确标记非有限目标函数）。
- 主要失败状态及优先级：优化未收敛→`not-converged`（若最终残差/目标函数非有限，或满秩协方差 QR 失败，则为 `numerical-failure`）；优化收敛后依次判定 `numerical-failure`（非有限/QR 失败/协方差数值无效）→`rank-deficient`→`bound-active`→`no-dof`（相对/等权且 dof<=0）→`ok`。多个诊断可同时写入 `covarianceNote`。
- `covariance_numerically_valid` 检查有限性、对称性、对角非负与带相对容差的 Cholesky 半正定。
- `.cov` 不可用时返回明确中文诊断（含未收敛/秩亏/触界/自由度原因），不返回零矩阵或 NaN 矩阵。
- 已清理原求解器中重复且不可达的 `iterations >= max_outer && status=="not-converged" && message==""` 重复分支及 `message=="收敛"` 不可达分支。

验收场景实测（JS/native 均通过 7 类场景，并覆盖全部 5 个失败状态）：

| 场景 | 实测状态 | 协方差/SE |
|---|---|---|
| 正常收敛、满秩、dof 充足 | `ok`，`optimizerConverged=true` | 可用；`.cov` 返回 5×5 矩阵，对称/对角非负/正定 |
| `max_iter=1` 未收敛 | `not-converged`，`optimizerConverged=false` | 全 null；`.cov` 报未收敛诊断 |
| 两个完全重合同参数峰 | `rank-deficient` | 全 null；note 含秩亏 |
| 参数触界（夹具 `r331-089`，γ 触下界） | `bound-active` | 全 null；note 含触界 |
| 相对/等权且 `dof=0` | `no-dof` | 全 null；note 含自由度不足 |
| 绝对 `sigma_y` 且 `dof=0`、满秩、收敛 | `ok` | 允许可用；3×3 协方差与有限 SE |
| 非有限数值（σ_y=1e-300 溢出） | `numerical-failure`，`optimizerConverged=false` | 全 null；`.cov` 报错，保留参数/预测/残差/rss 诊断 |

## 6. 独立参考数据与测试覆盖

生成脚本 `scripts/reference/r331_scipy.py`（仅开发期生成参考；测试运行时不需要 Python）：

- 版本记录：Python 3.14.6、NumPy 2.5.1、SciPy 1.18.0、mpmath 1.3.0；固定随机种子 `331000`。
- `tests/fixtures/r331/faddeeva.json`：11625 点，其中审计强制网格 4808 点（`x=0..6` 步长 0.01 × 8 个虚部），另含实轴、负实部、区域边界 `|z|=1.5/10` 两侧、远场到 1000 与固定种子随机对数网格；每个点由 `scipy.special.wofz` 独立计算。
- `tests/fixtures/r331/voigt.json`：13 组（10 个 γ/σ 比值 + 3 组 σ=0.7 缩放检查），峰形/FWHM/面积/中心来自 `scipy.special.voigt_profile`；导数由 mpmath 55 位精度结合 `erfc`/渐近展开独立解析计算，定义为无量纲 `σ·∂shape/∂p`。
- `tests/fixtures/r331/peakfit.json`：132 组 = 12 组强制 Voigt（γ=0.0001/0.01/0.5 × 精确/5%/10%/20% 初值；扰动定义为 center 偏移 `pct%·σ`、height 与 γ 乘 `(1+pct%)`、σ 乘 `(1-pct%)`）+ 120 组固定种子覆盖 Gaussian、Lorentzian、Voigt 单峰/双峰/三峰、无背景/线性背景、等权/绝对权重带噪声（55 组噪声）、5 组病态重合峰；参考由 `scipy.optimize.least_squares(method="trf")` 同模型/约束/初值/权重求解，并用 NumPy SVD 计算有效秩与独立协方差；记录目标函数、参数、预测、秩、协方差及触界标记。夹具不包含任何 MoonBit 当前输出作为期望。
- `tests/fixtures/r331/benchmark.json`：性能基准数据集（SciPy `voigt_profile` 生成，记录版本与种子），供 `scripts/bench-r331.mjs` 复现实验。
- `src/core/lang/r331_wbtest.mbt`：4 组白盒测试（Faddeeva 反例/对称/边界/导数和诊断、Voigt 导数/极限/缩放、协方差 5 类场景、语言层统计量分离）；`tests/acceptance/r331.mjs`：数值夹具 A-D 全部断言并在 JS/native 双目标执行。
- 内部探针 `op="r331_probe"`（`src/core/lang/r331_probe.mbt` + 协议分派）仅用于测试/诊断，不改变用户语言表面，可查询 Faddeeva（生产或内部积分引擎）/Voigt 数值并返回内部收敛诊断。

## 7. 验收执行结果

### 7.1 强制数值验收

- **A. Faddeeva**：JS 与 native 均 11625/11625 点通过；失败 0、相对失败 0、区域 A/B/C 失败均 0。
  - 实部：maxAbs `1.887e-15`，maxRel（`|ref|>=1e-8`）`1.695e-9`；
  - 虚部：maxAbs `1.978e-15`，maxRel `1.999e-13`；
  - 最差绝对误差点：`(9.9999, 1e-12)` 虚部，误差 `1.978e-15`（区域 B 边界）；最差相对误差点：`(4.28, 1e-9)` 实部 `v=1.1110699305039162e-8`，误差 `1.8829e-17`，相对 `1.6947e-9`。
  - 内部 Fourier 积分（32×16 GL）在区域 B 5628 点全部通过：maxAbs `1.887e-15`，maxRel `6.896e-9`，失败 0。
- **B. Voigt**：13 组全部通过（见 §4）；JS/native 一致通过。
- **C. 强制 Voigt 恢复**：12 组全部 `status=ok`、`optimizerConverged=true`、协方差可用；误差最大值：centerAbs `1.85e-14`（限 1e-8）、heightRel `5.81e-12`（限 1e-8）、sigmaRel `5.00e-11`（限 1e-8）、gammaRel `8.28e-7`（限 1e-5，出现在 γ=0.0001、5% 初值）、最大点残差 `7.67e-12`（限 1e-9）。
- **C. 额外 120 组固定种子对照**（JS/native 一致）：
  - 非病态 115 组全部通过 objective/预测/参数/有效秩/协方差对照；χ² 归一差最大 `6.797e-10`，预测曲线归一差最大 `2.752e-6`，参数归一差最大 `1.242e-5`；
  - 有效协方差比较 114 组（1 组触界、5 组病态除外），与 SciPy SVD 参考的最大绝对协方差差 `6.828e-10`，非零协方差最大相对差（`maxAbs(covRef)>1e-12`）`2.170e-7`；有效协方差对称/对角非负/半正定检查全部通过；
  - 触界 `r331-089`：状态 `bound-active`、协方差 null，与 SciPy 结果一致（SciPy 参考中该参数同样触及下界）；
  - 病态 5 组：内核均报告 `rank-deficient`、`rank<npar`、协方差 null，单独报告参数不可辨识并比较目标函数/预测曲线（核内 rank 与 SciPy SVD rank 因数值阈值分别记录为 5/4、9/10、5/4、9/7、5/6；无参数可辨识性断言）。
- **D. 协方差有效性**：见 §5 表；JS/native 各 7 类场景全部通过，全部 5 个失败状态出现且统计量严格不可用。

### 7.2 性能基准（修复前/后，同设备、同构建模式、同数据集）

设备：Intel Core Ultra X7 358H，Windows x64，Node v24.24.0；native 为 `moon build --target native`（debug batch），JS 为 `node scripts/build-kernel.mjs`（release kernel.js）；数据集 `tests/fixtures/r331/benchmark.json`（`x=linspace(-5,5,n)`；单峰归一化 Voigt σ=1,γ=0.5、峰高 1；三峰为线性背景 0.1+0.02x 加归一化峰 (-2.5, H=0.9, σ=0.6, γ=0.25)、(0, 1.1, 0.8, 0.35)、(2.5, 0.8, 0.5, 0.2)，初值轻微偏离真值，具体见夹具 meta 与 `scripts/bench-r331.mjs`）；`functionEvaluations` 由内核诊断计数。10001 点请求通过 CSV dataset/col 路径以避开语言数组 10000 项上限；同请求格式修复前后一致。中位数：小/中规模 3 次运行，10001 点 2 次运行（预热为首调用，不计入中位数）。

| 数据点 | 任务 | 目标 | 修复前 预热/中位(ms) | 修复后 预热/中位(ms) | 中位加速 | 迭代 | 函数求值 | 有效点 |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 101 | 单峰 Voigt | JS | 133.6 / 19.0 | 44.1 / 8.6 | 2.20× | 4 | 1111 | 101 |
| 101 | 单峰 Voigt | native | 234.8 / 285.6 | 101.1 / 41.5 | 6.88× | 4 | 1111 | 101 |
| 101 | 三峰 Voigt | JS | 175.5 / 74.6 | 24.0 / 17.7 | 4.21× | 7 | 1717 | 101 |
| 101 | 三峰 Voigt | native | 311.8 / 436.2 | 73.8 / 76.7 | 5.69× | 7 | 1717 | 101 |
| 1001 | 单峰 Voigt | JS | 234.6 / 89.1 | 41.7 / 27.9 | 3.20× | 4 | 11011 | 1001 |
| 1001 | 单峰 Voigt | native | 540.0 / 596.9 | 127.5 / 124.8 | 4.78× | 4 | 11011 | 1001 |
| 1001 | 三峰 Voigt | JS | 504.9 / 432.0 | 83.7 / 66.5 | 6.50× | 7 | 17017 | 1001 |
| 1001 | 三峰 Voigt | native | 2174.0 / 2585.0 | 389.3 / 525.9 | 4.92× | 7 | 17017 | 1001 |
| 10001 | 单峰 Voigt | JS | 1579.7 / 1169.5 | 420.8 / 350.5 | 3.34× | 4 | 110011 | 10001 |
| 10001 | 单峰 Voigt | native | 4929.8 / 5012.2 | 1354.8 / 1291.7 | 3.88× | 4 | 110011 | 10001 |
| 10001 | 三峰 Voigt | JS | 4713.6 / 4436.3 | 719.9 / 848.5 | 5.23× | 7 | 170017 | 10001 |
| 10001 | 三峰 Voigt | native | 23059.1 / 22035.9 | 3767.8 / 3868.1 | 5.70× | 7 | 170017 | 10001 |

说明：修复前后迭代次数与函数求值次数相同（同为 4/7 次收敛及相同计数语义），速度提升来自区域 B Weideman 逼近替代 240 层连分数、每峰归一化分母缓存、残差只求值不计算导数、FWHM 复用归一化分母与减少临时数组；同数据目标函数也随 Faddeeva 精度提高而下降（如 101 点单峰 χ² 从 `7.097e-18` 降至 `1.375e-23`，10001 点三峰从 `5.640e-14` 降至 `9.481e-18`）。native 小规模耗时包含进程启动/JSON 解析开销，仍记录同一请求路径。优先优化项已落实：归一化分母及其导数每峰每参数向量一次、值/导数同时求、固定求积节点与权重预计算、减少复临时对象、避免逐点重复 FWHM/面积。

## 8. 完整回归命令与结果

最终源码上执行（结果汇总）：

| 命令 | 结果 |
|---|---|
| `moon check` | exit 0，0 errors（既有 warning 保留；新增无 error） |
| `moon test --target native` | 97 passed, 0 failed（原 93 + R3.3.1 4 组白盒） |
| `moon test --target js src/core/lang` | 81 passed, 0 failed |
| `moon build --target native` | 通过（`_build/native/debug/build/src/batch/batch.exe`） |
| `moon build --target js src/kernel` | 通过 |
| `node scripts/build-kernel.mjs` | 通过（`src/web/js/kernel.js` 更新） |
| `node tests/acceptance/r33.mjs` | 69 passed, 0 failed（含真实 Chrome 页面） |
| `node tests/acceptance/r331.mjs` | 32 passed, 0 failed（JS/native 双目标） |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/r3.mjs` | 51 passed, 0 failed |
| `node tests/acceptance/r31.mjs` | 79 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed（刷新 `examples/generated/*` 产物） |

（运行 `export-demo.mjs` 会刷新 `examples/generated/*` 产物；保留用户既有工作树修改，不提交、不推送、不回滚。）

## 9. 已执行 / 未执行 / 未满足项（如实）

- **已执行且通过**：上述 MoonBit check/native/js 测试、native/js 构建、R3.3 与 R3.3.1 验收、原有 core/regression/r3/r31/store/cli/copy-group/ui/export-demo 回归；独立 SciPy/mpmath 夹具生成；性能修复前后基准；白盒边界/极限/协方差状态测试。
- **与外部审计环境差异**：本机为 SciPy 1.18.0（外部审计使用 1.18.1）、Python 3.14.6、NumPy 2.5.1；参考值由本机 SciPy 独立生成。Faddeeva 11625 点验收包含审计 4808 点及额外网格，全部满足强制容差。
- **未执行/未改动**：未做 UI 原生化、未扩展 R3.4、未改许可证、未提交/推送/回滚；未添加轮廓置信区间或新的语言级函数（仅新增内部诊断协议 `r331_probe`、诊断字段 `optimizerConverged`/`functionEvaluations` 与测试脚本）。
- **已知限制**：Faddeeva 仅支持 `Im(z)>=0`（下半平面返回 NaN）；Weideman 系数以标准 DFT 常量内嵌，Fourier 积分仅作内部交叉验证；病态拟合的参数本身不可辨识，仅能报告目标函数/预测曲线一致性及秩亏/协方差不可用；数值失败（如 σ_y 溢出）下目标函数可能非有限，仍保留有限参数/预测/残差/rss 与明确状态；性能基准 native 为 debug 构建，仅用于同条件前后对比。
- **未满足的强制验收项**：无（A-D 全部强制数值验收通过；性能未回退，全部规模较修复前加速）。

## 独立复审后补测
区域 B 在 |x|≥4、0<y≤1e-7 时用实轴二阶 Taylor 展开计算实部，虚部沿用有理逼近。反例 6.825+1e-16i 的实部参考值为 1.2583748541949022e-18（mpmath 60 位）。双目标各检查 40011 个近轴输入，要求严格正，反例相对误差小于 1e-11。新增非有限值、缺项、数组长度及组数检查。重新构建 native 和 JS 后 r331 41/41，r33 69/69。前文性能数据为补测前记录。
