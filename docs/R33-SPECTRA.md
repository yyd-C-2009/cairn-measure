# R3.3 光谱分析 · 语法、算法、验收与限制

本文记录 Cairn Measure 在保留 R2/R3.0/R3.1–R3.2 兼容前提下新增的光谱分析能力。内核实现位于
`src/core/lang/r33_spectral.mbt`，解析/求值入口注册于 `parser.mbt`/`interp.mbt`，图表元数据
`SpectrumFitInfo`/`SpectrumPeakInfo` 追加于 `types.mbt` 并在 `serialize.mbt` 输出 `spectrum` 字段；
前端 `src/web/js/charts.mjs` 渲染摘要与残差子图。

## 0. 生态与许可核查（MoonSpectralPrep）

- 核查对象：`Qjoy127/moonspectralprep`（GitHub <https://github.com/Qjoy127/moonspectralprep>，
  Mooncakes 发布 0.2.0 / 0.3.5；2026-12-29 通过 GitHub API 读取 LICENSE 与文件树，LICENSE 为 MIT，
  Copyright (c) 2026 Qjoy127）。
- 功能边界：README 明确它是**预处理**库，提供二阶差分 Whittaker 惩罚基线（AsLS/arPLS/airPLS、
  五对角 Cholesky/带状 QR）、SNIP、显式区间多项式背景、Savitzky–Golay/局部多项式平滑与导数、
  SNV/MSC/归一化、插值/裁剪/批次对齐和有界管线；**明确不提供** FFT、质谱 centroid/峰匹配、
  显著性寻峰、Gaussian/Lorentzian/Voigt 峰拟合、FWHM/面积分解。
- 决策：功能不能覆盖 R3.3 目标；本仓库**未复制、未依赖**其源码/测试/数据，仅将 AsLS/SNIP/
  稳健线性等公开算法思想独立实现于 `r33_spectral.mbt`，因此不新增 vendored 目录或第三方声明。
  来源记录见 `SOURCES.md`。

## 1. 语言接口

新增三个内置函数（选项均为分号分隔 `key=value` 的带双引号字符串）：

```
bg = baseline[x, y, "method=asls; lambda=1e5; p=0.001"]
pk = peaks[x, y, "min_snr=3; min_prominence=0.05"]
fit = peakfit[x, y, "model=gaussian; peaks=2; baseline=linear; init=1.9,2.4,0.22,4.9,1.35,0.3"]
```

### `baseline[x, y, "options"]`

返回与输入 y 等长、同量纲的 `VArray` 背景数组（原输入缺测位置保留 `_`，重复 x 先取均值再计算并
回填到对应原位置），可直接写 `yc = y - bg`。

| 选项 | 默认 | 含义 |
|---|---|---|
| `method=asls\|snip\|linear` | `asls` | 平滑非对称最小二乘 / SNIP 峰裁剪 / 非对称迭代加权直线 |
| `lambda=1e5` | `1e5` | AsLS 二阶差分平滑强度（须为正有限数） |
| `p=0.001` | `0.001` | AsLS/linear 的峰侧权重，必须在 (0,1) |
| `max_iter=30`（AsLS）、`20`（linear） | — | 迭代上限 |
| `tol=1e-6` | `1e-6` | AsLS/linear 收敛容差 |
| `iterations` | `max(3,min(50,n/10))` | SNIP 半窗迭代次数（按采样索引） |

算法：AsLS 每次解五对角 SPD 系统 `(W + λ DᵀD) z = W y`（LDLᵀ O(n)，不形成稠密矩阵），
按 `y>z` 取权重 p、否则 1-p 迭代；SNIP 按索引做 `z_i=min(z_i,(z_{i-p}+z_{i+p})/2)` 原地迭代；
`linear` 用同样的非对称迭代权重拟合直线（作为峰包络下的稳健基线，不是普通最小二乘直线）。
SNIP 与 AsLS 都按**采样索引/均匀间隔**平滑（非均匀横轴需先重采样或改用 line/联合拟合），且边缘
不做外推补点。

### `peaks[x, y, "options"]`

返回 `VTable`（`domain_name="peak"`，行键 `p1,p2,...`），列：

`peak`（峰号）、`index`（排序后数据索引，1 起）、`x`（峰位）、`height`（峰高）、`prominence`
（突出度）、`snr`（突出度/噪声）、`left`/`right`（**半突出度**水平与峰形左右斜率线性插值的交点）、
`width_half_prom`（半突出度宽，测量量）、`base_level`（局部基线水平）。

- 局部极大值：比较相邻点，平台取中点；端点不当作峰。
- 突出度：向左右延伸到更高峰（其前停止）或边界，取两侧最小值的较大者为 base，`prominence=height-base`。
- 噪声：默认由排序后 y 的二阶差分 `MAD*1.4826/sqrt(6)` 估计；可用 `noise=` 指定绝对噪声。
- 阈值：`min_prominence`（默认 0，按 y 内部规范单位）与 `min_snr`（默认 3，`<=0` 关闭）。
  过阈值才输出；`min_snr=0; min_prominence=0` 可列出全部局部极大值用于检查弱峰。
- **区分概念**：`width_half_prom` 是在**半突出度**（`level=height-prominence/2`）处测得的经验宽度，
  不是模型 FWHM。它受基线斜率、截断/噪声与相邻峰重叠影响；模型 FWHM 只由 `peakfit` 的参数给出。

### `peakfit[x, y, "options"]`

| 选项 | 默认 | 含义 |
|---|---|---|
| `model=gaussian\|lorentzian\|voigt` | `gaussian` | 峰形 |
| `peaks=N` | 必填 | 联合拟合的峰数（正整数） |
| `init=c,h,w,...` | — | 峰初值；Gaussian/Lorentzian 每峰 `center,height,width`(σ 或 γ)；Voigt 每峰 `center,height,sigma,gamma`。纯数按内部规范单位 |
| `init_baseline=b0,b1` | — | 仅 `baseline=linear` 时覆盖联合拟合的线性背景初值 |
| `baseline=none\|linear\|asls\|snip` | `none` | `linear` 与峰参数**联合拟合**；`asls`/`snip` 先固定扣背景再拟合峰（图上重加背景） |
| `bg_lambda`/`bg_p`/`bg_max_iter`/`bg_tol`/`bg_iter` | `1e5`/`0.001`/`30`/`1e-6`/`20` | 预扣除背景参数 |
| `sigma_y` | — | 已知绝对噪声标准差（正标量）→ 权重 `1/σ²`，协方差不按残差缩放；未给为等权/相对模式 |
| `tol=1e-10`、`max_iter=200` | — | LM 收敛容差与上限 |

未给 `init` 时从数据自动初始化：若先扣/拟合背景，则在扣除背景后的信号上找全部局部极大值，
按突出度取前 N 个再按 x 排序；检测到的局部极大值不足 N 个时报 `params` 错误并提示用 `init=`
（重叠/不可分辨情形不会凭空造出 N 个初值）。每个峰默认施加严格正的宽度下界
`1e-8*xspan+1e-12`；触界时状态为 `bound-active`、协方差不可用。

模型（内部按规范单位求解，x 为横坐标，`H` 为峰高）：

- Gaussian：`H*exp[-(x-c)²/(2σ²)]`，`FWHM=2√(2ln2)σ`（≈2.354820045σ），`面积=Hσ√(2π)`。
- Lorentzian：`H/(1+((x-c)/γ)²)`，`FWHM=2γ`，`面积=Hπγ`。
- 真 Voigt：`H*Re[w(z)]/Re[w(z0)]`，`z=((x-c)+iγ)/(σ√2)`，`z0=iγ/(σ√2)`，`w(z)=exp(-z²)erfc(-iz)`；
  `FWHM` 由归一化峰形半高数值二分求得（返回全宽），`面积=Hσ√(2π)/Re[w(z0)]`（σ→0 退化为
  Lorentzian 面积 Hπγ，γ→0 退化为 Gaussian 面积 Hσ√(2π)）。R3.3.1 起 Faddeeva 支持上半平面
  `Im(z)>=0`：区域 A `|z|<=1.5` 用奇偶分治补偿求和幂级数；区域 B `1.5<|z|<10` 用 Weideman (1994)
  N=48 有理逼近，并保留复合 Gauss–Legendre Fourier 积分作为内部交叉验证工具；区域 C `|z|>=10`
  用渐近展开直接求值与求导（最优截断/相对收敛/500 步安全上限诊断）；负实部按
  `w(-conj z)=conj(w(z))` 映射，实轴显式保证 `Re w(x)=exp(-x²)`；区域 C 导数直接由渐近级数计算，
  区域 A/B 导数用 `w'(z)=-2z w(z)+2i/√π`（Gaussian/Lorentzian 亦为解析导数）。每峰预计算归一化
  分母 `Re[w(z0)]` 及其 σ/γ 偏导并在求值/残差中复用；独立性、导数与极限由 `docs/R331-NUMERICAL-AUDIT.md`
  的 SciPy 参考记录。

求解：对参数按横轴跨度/纵轴跨度做列缩放，采用阻尼 Levenberg–Marquardt；每步构造增广矩阵
`[Jw; sqrt(λ D)]` 用 Householder QR (`r2c_lstsq_qr`) 求最小二乘步，**不形成也不显式求逆法方程**；
接受下降则减小 λ，否则增大 λ 重试；支持宽度下界投影。停止条件为缩放步长 `<= tol` 或相对卡方
降幅足够小；达到 `max_iter` 或线性化无下降报 `not-converged`（仍返回当前参数/曲线/残差/目标函数，
不伪装成功）。优化收敛状态与统计量可用性分离：仅当 `optimizer_converged && rank==npar &&
!any_bound && covariance_numerically_valid && (absolute_sigma || dof>0)` 时才报告协方差/SE；未收敛或
数值失败时 `covariance=null`、全部 SE 为 null、`covarianceNote` 给出原因，`.cov` 访问报诊断错误，
不伪造零矩阵/NaN 矩阵。主要状态包括 `ok`/`not-converged`/`rank-deficient`/`bound-active`/`no-dof`/
`numerical-failure`，并可在 `covarianceNote` 附加多项诊断。若任意两峰中心距小于它们的平均模型
FWHM，`message` 追加中文「分辨提示」，前端摘要显示，提醒面积/翼部参数强相关、不可分辨时勿过度
解读。

返回 `VChart`（`chart_kind="fit"`，`fitnl=null`，`spectrum` 元数据），主图曲线依次为「总拟合」、
每个峰分量（各自独立贡献，不含背景）、以及非 none 时的「背景」曲线；点保留原始观测值，残差子图
数据为显示单位下的 `观测−拟合`。`spectrum` 字段（JSON 同名）含 `model`、`baseline`、`weightMode`、
`effectivePoints`、`skippedPoints`、`dof`、`chiSquare`、`reducedChiSquare`、`rss`、`status`、
`message`、`iterations`、`rank`、`covariance`、`covarianceNote`、`optimizerConverged`、
`functionEvaluations`、`baselineB0/B1` 及其 `Se`、
`baselineValues`、`peaks[]`（`center/height/sigma/gamma/fwhm/area` 与对应 `centerSe/heightSe/
sigmaSe/gammaSe`）、`predicted/residuals/xValues/yValues/residualX/residualY`、`xUnit/yUnit/areaUnit`、
`intervalLo/intervalHi`。数值按图表轴显示单位保存，单位通过 `x_atoms/y_atoms` 与 `*_unit` 保留。
VChart 属性可直接引用：`.chi2`、`.rss`、`.dof`、`.n`/`.effectivepoints`、`.skipped`、
`.iterations`、`.rank`、`.covavailable`/`.hascov`（别名）、`.converged`（优化器收敛，不等同于统计量可用）、
`.cov`、`.centers`/`.center`、
`.heights`/`.height`、`.fwhm`、`.areas`/`.area`、`.sigmas`、`.gammas`、`.baseline`/`.bg`、
`.baselineb0`、`.baselineb1`、`.predicted`/`.pred`、`.residuals`/`.resid`、`.x`、`.y`。
缺测成对跳过；重复 x 先按均值合并；合并后不同 x 少于 3 个（如常量 x）报 `domain`「横坐标退化」。

## 2. 数值验收与真实结果

白盒 `src/core/lang/r33_wbtest.mbt`（8 组）与验收 `tests/acceptance/r33.mjs`（69 项，覆盖 JS/原生
batch 一致、数值、错误、样例重载及真实 Chrome 页面）全部通过：

- Faddeeva：`w(i)=e·erfc(1)=0.427583576155807`（误差 <1e-8）；γ→0 时 FWHM→2.354820045、
  面积因子→√(2π)（误差 1e-5）；σ→0 时 FWHM→2、面积因子→π（误差 1e-4）。
- 带斜背景合成双峰（x=0..6 步长 0.1，`0.4+0.15x + 2.2·G(1.8,0.22) + 1.4·G(3.2,0.32)`）：
  Gaussian 联合拟合 `chi2=2.16e-28`、`dof=53`、5 次迭代收敛；恢复 `center=1.8/3.2`、
  `height=2.2/1.4`、`σ=0.22/0.32`、`b0=0.4`、`b1=0.15`（误差 <1e-12，见样例探针）；
  `FWHM=0.5180604099/0.7535424144`、`面积=1.2132080849/1.1229694670`。同一数据的寻峰表给出
  `width_half_prom=0.4868914798/0.6956052473`，与模型 FWHM 明显不同（相对差约 6%/8%）。
- 精确恢复测试（`x=0..10` 步长 0.1，`0.6+0.08x + 2.5·G(2.0,0.22)+1.4·G(5.0,0.3)`）：中心/峰高/
  背景恢复误差 <1e-4，FWHM/面积与解析公式差 <2e-4 / 1e-3，`chi2<1e-5`，8×8 协方差可用。
- Lorentzian 自动初值（`0.2-0.05x + 1.8/(1+((x-0.5)/0.4)²)`）：中心 0.5、FWHM 0.8、面积
  `1.8π·0.4` 与真实值差 <2e-4/1e-3/2e-3。
- 真 Voigt（独立 JS 数值卷积生成，σ=0.3,γ=0.25,H=2,c=0.2,背景 0.4+0.03x）：恢复四参数与背景
  误差 <2e-4；模型真 FWHM 与 Olivero 经验近似差 <1%；面积与独立卷积峰高 `H/peak0` 差 <2e-3。
- 弱峰：平背景上 0.04 弱峰，`min_snr=0` 检出 3 峰；`noise=0.1; min_snr=3` 阈值将其过滤只余 2 峰。
- 不可分辨：两高斯中心距 0.25（各 σ=0.3，平均 FWHM≈0.706）：寻峰只返回 1 个极大值；
  `peaks=2` 自动初始化明确拒绝（「只检测到 1 个局部极大值…请用 init=」）；强制 `init` 双峰在
  无噪声精确数据上数学可分解（状态 ok），在确定性微噪声下 `message` 含「分辨提示」，面积/宽度
  强相关。背景斜线还会抬高极弱峰的局部突出度/使峰位偏移，弱峰应结合背景扣除与阈值/噪声设定复查。
- 单位/缺测：x 带 `s` 时 `xUnit="s"`、`areaUnit="s"`，`r.fwhm` 返回带单位测量量（0.588705 s）；
  含 1 个 `_` 的 41 点数组有效 40 点、跳过 1 点。错误输入（未知模型、缺 peaks、init 数量、
  自由度不足、未知 baseline、负 sigma_y、常量 x、负 noise）均给出明确中文诊断。

页面验收（真实 Chrome）：导入 `examples/r33-spectra.cmeasure` 成功，摘要显示
「光谱多峰拟合(Gaussian · 背景=linear · 等权)」、峰参数/FWHM/面积/卡方/自由度/收敛信息，
`data-spectrum-model="gaussian"`、`data-spectrum-status="ok"`、`data-spectrum-peaks="2"`；
残差子图 61 点；曲线面板 4 条（总拟合/2 峰/背景）；寻峰表渲染 2 行含 `width_half_prom` 列；
重载后结果一致且无 pageerror/console error。

## 3. 已知限制（如实）

- 背景 `asls`/`snip` 按采样索引工作，假设网格近似均匀；SNIP 边缘不补点，可能保留边缘峰/偏移；
  `linear` 为近似下包络（精确无噪合成数据上截距误差约 1.7e-3 量级），不是分位数/凸包精确算法。
- 寻峰仅用局部极大值+突出度，不处理肩峰/二阶导数峰；重叠峰可能合并成一个宽峰；半突出度宽不是
  模型 FWHM，叠加斜背景时两者会系统性偏离。噪声默认为二阶差分 MAD，非白噪声/强背景斜率下
  仅作参考，可用 `noise=` 显式指定。
- `peakfit` 仅支持一维单响应、单组数据的同模型 N 峰联合拟合；不支持不同峰混合不同模型/共享宽度、
  固定/上下界选项（仅内部宽度正下界）、多组全局拟合或任意自定义峰形。`sigma_y` 只支持正标量
  绝对噪声，不支持逐点数组/相对权重或双轴误差；`asls`/`snip` 预扣除背景在拟合中固定，不联合
  优化背景参数。未提供参数轮廓置信区间，仅线性化协方差/标准误；等权模式协方差按残差方差缩放，
  无噪声合成数据会给出极小 SE（统计上以残差为零为前提），实际噪声数据应关注数值条件与分辨提示。
- Voigt 的 FWHM 为数值二分（80 次迭代），面积为解析归一化因子乘积；Faddeeva 仅声明支持上半平面
  `Im(z)>=0`（下半平面未实现反射/溢出处理，返回 NaN），区域 B 生产实现使用 Weideman 有理逼近，
  复合 GL Fourier 积分仅作内部交叉验证工具；极端 γ/σ 比值精度见 `docs/R331-NUMERICAL-AUDIT.md`
  （覆盖 γ/σ=1e-8..1e6 与 11625 点 SciPy 网格）。四个 Voigt 参数相关性强，需合理初值/足够采样点。
- 前端仅增加摘要与残差子图/曲线/表格展示，未增加专门的峰标记拖拽、交互式初值编辑或独立光谱
  工具栏；`peaks`/`baseline` 作为普通单元格/表格/数组参与现有文档模型与批处理。
