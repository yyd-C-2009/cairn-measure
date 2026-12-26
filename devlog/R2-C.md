# R2-C 开发记录（数值/量纲/求解）

分支：`r2/c-numeric`（worktree `.r2-worktrees/c`，从 lead 公共接口 `7afbad8` 分出）。
所有权：`src/core/r2_numeric.mbt`、`src/core/solver.mbt`、`src/core/a_math.mbt`、
`src/core/measure.mbt`（本轮未改）、`tests_r2_numeric.mbt`、`devlog/R2-C.md`、
moon 生成的 `src/core/pkg.generated.mbti`。

## 0. 起点与旧限制（改前记录）

- 基线（`r2/c-numeric` 的 `7afbad8`）：`moon check` 0 errors；`moon test --target-dir target/r2-c` = 75 passed / 0 failed。
- `src/core/r2_numeric.mbt` 当时只是占位：`r2_eval_math` 只转发旧 `eval_math_fn` 的
  `sqrt/sin/cos`，其余报“尚未接入”；`r2_dispatch_solve` 的 `solve` 走旧 `eval_solve`
  （仅一元 0–5 次多项式），`nsolve` 报“尚未接入”。
- `a_math.mbt` 只有 `d_exp/d_ln/d_pow` 自实现与 `trig_sin/trig_cos` 泰勒；无 tan/asin/acos/atan。
- `measure.mbt` 只有 `m_sqrt/m_sin/m_cos` 的量纲检查与传播；无 abs/ln/exp/tan/反三角/min/max。
- 旧 `solve[eq, var]` 的全部行为由 `interp.mbt::eval_solve` 实现；A 的 `eval_call` 已把
  `solve/nsolve` 转到 C 的 `r2_dispatch_solve`，把新数学函数转到 C 的 `r2_eval_math`。
- 解析层当时不支持 `{...}`、`var`、`==` 条件等；A 正在其分支实现。本轮先用**直接构造
  AST** 的方式直测 C 的钩子/算法，A 合入后再补 `run_cells` 端到端矩阵（见 §4）。

## 1. 设计摘要

- 所有新求解入口先做符号量纲检查，再由声明/已知参数/方程推断未知量量纲：
  量纲用 (m,kg,s) 指数向量；未知量量纲作为线性未知元，约束（加减同量纲、等式两侧、
  函数定义域、幂/开方）用有理数高斯消元求解；纯数问题自由量纲默认无量纲，含带量纲
  证据却推断不出时提示 `var x @单位` 补声明。
- 线性 `solve[{eqs},{vars}]`：先做量纲推断与线性化（仅保留关于未知量的一次项），
  行/列均衡后 RREF（部分主元）判秩；唯一/欠定/矛盾分别返回；不显式求逆，不做最小二乘；
  用条件数估计（Hager 1-范数估计）与逐式代回残差识别病态；结果按声明/初值单位还原，
  解为测量量时 sigma=0（不伪造不确定度）。
- 旧 `solve[eq,var]` 原样走旧精确多项式路径；新单变量线性走线性引擎，新单变量
  1–5 次纯数多项式转旧精确根路径（旧能力保留），其他非线性报 `solve` 并建议 `nsolve`。
- `nsolve`：逐变量尺度归一化 z_j=x_j/scale_j，逐方程残差尺度 S_i（初值处 |LHS|,|RHS|），
  用前向自动微分得到解析 Jacobian；Levenberg–Marquardt 阻尼 + QR 最小二乘步（不显式
  求逆、不形成法方程）；收敛必须逐式归一化残差 ≤ tol，步长小不算成功；默认 tol=1e-8、
  最多 100 次迭代；支持第三参 `{tol, maxIter, cancelFlag, reportFlag}`（尾部可省）。
- `SolutionData` 字段未改：`kind` 取 `unique/underdetermined/inconsistent/ill-posed/nsolve`
  （取消用 `canceled`）；`vars[i].state` 取 `unique/free/approximate`；自由变量给
  特解（自由变量取 0）并列入 `free_vars`，message 给参数式。

## 2. 完成项

### 2.1 扩展数学函数（`a_math.mbt` + `r2_numeric.mbt::r2_eval_math`）

- `min, max, abs, ln, exp, sin, cos, tan, asin, acos, atan` 全部接入；`pi`、`sqrt`
  旧行为保留；`e` 常量由 A 的 `EVar("e")` 处理，C 侧 `d_e()=2.718281828459045`，
  并在求解器自己的方程求值中识别 `EVar("e")`。
- 数值函数用 core `@math`（项目已有依赖，无外部库/联网）；旧 `d_exp/d_ln/trig_sin/trig_cos`
  与旧 `eval_math_fn` 未删未改，旧测试全过。
- 量纲：`ln/exp/sin/cos/tan/asin/acos/atan` 只接受无量纲（否则 `dimension`）；`abs`
  保留单位；`min/max` 各项必须同量纲（不同 → `dimension`）；`sqrt` 沿用“各量纲指数偶数”
  的旧规则（奇数 → `dimension`）。
- 一阶传播：对测量量 `center=f(μ)`，每个源贡献 `c_i` 传播为 `f'(μ)·c_i`（同源先合并再
  整体乘导数），`sigma=sqrt(Σ c_i²)`；不新建合成源、不丢源。覆盖 `abs`（sign）、
  `ln`（1/x）、`exp`（exp）、`tan`（sec²）、`asin/acos`（±1/sqrt(1-x²)）、`atan`
  （1/(1+x²)）。`sqrt/sin/cos` 仍走旧 `m_sqrt/m_sin/m_cos`。
- 不可导/奇异点明确 `domain` 诊断，不悄悄丢误差：`abs(x=0)` 且 `sigma>0`；
  `tan` 在 `|cos x|≤1e-12` 的极点；`asin/acos` 在 ±1 边界且 `sigma>0`；
  `ln(x≤0)`；`sqrt(0)` 且 `sigma>0`（旧 `m_sqrt` 已有）；反三角越界。
  精确边界且 `sigma=0`（如 `asin[1]=π/2`）允许。
- `min/max`：一个非空一维数组/数列，或多个同量纲标量；返回被选中的**原始项**
  （保留显示单位与测量源；纯整数保留 `VInt`）。并列（相对容差 1e-12）且误差来源不同
  （两组带误差测量的源指纹/σ 不同，或一组有误差一组无误差）→ 明确 `domain` 诊断
  “极值并列且误差来源不同”；两边都无不确定度的并列不报错；`min[a,a]` 同源并列可算。
  数组 2D/空/嵌套、参数形状错误 → `params`。
- 数组广播：`VSeq` 保持旧逐项行为；`VArray` 逐项广播并保留 `shape/row_keys/source`
  （依赖 B 的 `ArrayData` 字段；B 合并后需复测；`min/max` 另有直接按 `EArray` 逐项
  求值路径，不依赖 B 的数组求值钩子）。

### 2.2 符号量纲推断（所有新求解入口先做）

- 量纲 = `(m,kg,s)` 指数向量；未知量量纲为未知元，表达式量纲为“常数 + Σ 有理数·D_j”
  的仿射式；加减同量纲、等式两侧同量纲、乘除指数相加减、幂指数无量纲、非整数幂/变量
  指数要求底数无量纲、`sqrt` 指数减半且参数各分量必须偶数、`ln/exp/三角/反三角` 参数
  无量纲、`abs` 保量纲、`min/max` 同量纲。
- 约束用自实现有理数 RREF（部分主元）求解；矛盾定位到具体约束（`left/right` 求值后
  给出“左侧 m，右侧 s”并带 Span）。`d==3 s` 且 `d @m` → `dimension`。
- 未知量量纲证据：`var x @单位` 声明（`VVar(info)`）、已赋值 `VMeasure`（env），以及
  nsolve 中带单位的初值（仅非零量纲才作为约束）；其余由方程推断。**纯数问题**（无任何
  带量纲证据）自由量纲默认无量纲；含带量纲证据却推断不出 → `dimension` 并提示
  `var t @单位` 补声明。推断结果量纲指数必须为整数，否则 `dimension`。
- 用户纯公式按动态作用域内联展开到量纲层（参数绑定形参量纲、递归/深度 64 保护、
  带回写公式拒绝）。
- 兼容 A 的两种方程节点：`EEq` 与单 `==` 的 `ECompare`；对嵌套 `EArray` 做展开。

### 2.3 线性方程组 solve（`r2_numeric.mbt` + `solver.mbt`）

- 入口：
  - 旧 `solve[eq, var]`（第二参非 EArray）原样走 `interp.mbt::eval_solve`，全部旧行为
    （1–5 次 Sturm 精确根、公式多项式、旧错误）逐字保留；旧测试 75 全过。
  - 新 `solve[{eqs},{vars}]`（任一方为 EArray）：先量纲推断；单变量纯数时先判是否线性，
    线性/退化情形（含 `0==1`、`0*x==0`）走线性引擎（无解/欠定返回结构化解）；非线性
    1–5 次纯多项式用旧 `eval_solve` 精确根路径；>5 次保留旧次数诊断；非多项式报
    `solve` 并建议 nsolve。
  - 新单变量**带量纲**：线性走线性引擎；非线性 2–5 次多项式走新增单位感知多项式
    （`r2c_poly_expr`：系数取规范单位、只允许一元多项式；求根用旧 `solve_real_roots`
    精确 Sturm），根按声明/规范单位还原（如 `x^2==4 m^2` → `-2 m, 2 m`；`var x @cm`
        → `±200 cm`；`x^3==8 m^3` → `2 m`；重根只列一次；无实根 → 空序列）；>5 次报 solve；
        含 `abs/sin/...` 等未知量非线性报 solve 并建议 nsolve。
        读入非零 ± 测量时按下面“单变量自动 VSolution”规则带标注返回（根序列 VArray）。
- 线性化：把每个方程化为 `常数 + Σ a_j·x_j`（x_j 为规范值，单位已换算到 m/kg/s）；
  未知量二次以上/在分母/在非线性函数内/分段 min/max 含未知量 → `solve` 诊断建议
  nsolve；公式按动态作用域内联；`abs/min/max/sqrt/...` 仅允许常量参数。
- 结构识别（`solver.mbt::r2c_linear_analyze`）：
  - 行均衡（按 `max(|A_ij|,|b_i|)`）、列均衡（按列最大模）；RREF 部分主元；秩容差
    `1e-13`（均衡后相对）。**不显式求逆、不做最小二乘**。
  - 仅剩零行且 `|b|>tol` → `inconsistent`；自由列非空且相容 → `underdetermined`；
    否则 `unique`。相容超定取满秩主元行解并**逐式代回全部原方程**验证。
  - 矛盾：`VSolutions(kind="inconsistent", vars=[], residual=不一致量, message=...)`。
  - 欠定：`kind="underdetermined"`，`free_vars` 列出非主元变量；主元变量给特解
    （自由变量取 0），自由变量 `value` 为 0（带正确单位）、`state="free"`；message 含
    RREF 还原出的通解参数式（如 `x = 2 - 1*y`）。
  - 唯一：单变量且未读入非零 ± 测量 → 标量（`VReal` 或带声明/推断单位的
    `VMeasure(sigma=0)`）；多变量 → `VSolution(kind="unique", vars state="unique")`，
    `residual` 为相对后向误差。
  - **单变量读入非零 ± 测量**（线性或带量纲多项式，`used_uncertain`）：按 lead 裁决
    自动返回 `VSolution(kind="unique", vars[0].state="unique")`，message 明确
    “按测量中心值求解，不传播也不伪造不确定度（sigma=0）”；多项式根序列
    `vars[0].value` 用 `VArray`（单根为标量 `VReal`/`VMeasure`，重根只列一次，
    无实根为空 `VArray`）；`residual` 线性为相对后向误差、多项式为 `None`。
    未读入非零 ± 的普通唯一解（含 d=6 m、t=2 s、x=2）仍保持标量。
  - 病态：`n≤12` 精确求 `||K^{-1}||_1`（逐单位向量解，仅条件数诊断，不返回逆矩阵）；
    更大规模用 Hager 1-范数估计（均匀+交替两初值取最大）；阈值 `cond>1e10`，或原方程
    代回相对后向误差 `>1e-7` → `kind="ill-posed"`（vars 为空，message 含条件数/建议），
    不返回看似精确的解。
- 结果单位还原：显示单位优先 `var` 声明/已赋值 `VMeasure`，否则规范基本单位；
  `VMeasure` 的 sigma=0、sources 为空（**不伪造不确定度**）；带 ± 测量输入按中心值
  求解并在 message 标注。
- 未知量仅在求解器局部（不写 env/scope）；`SolutionData` 字段未改，`vars[i].name`
  与未知量列表一致，供 B/A 的 `s[x]` 索引。

### 2.4 nsolve（`r2_numeric.mbt`）

- 入口：`nsolve[eqs, guesses]` 或 `nsolve[eqs, guesses, {...}]`；
  eqs 可为单个方程或 `{eq1,eq2}`（兼容 EEq / 单 `==` ECompare）；
  guesses：`{x, 0.7}`、`{{x,2.2},{y,1.1}}`（也接受 `x` / `{x}` / `{{x,0.7}}`，
  未给初值时取外部已知值或默认 0）；初值不能引用未知量。
- 配置（第三参起，按位置拼接；可为 1 个 EArray 或拆成多个 EArray/标量）：
  `{tol, maxIter, cancelFlag, reportFlag}`，尾部可省；默认 `1e-8 / 100 / 0 / 0`。
  `tol>0`、`maxIter∈0..1000000`、flag 接受 0/1 或 Bool；非法 → `params`。
- 取消：`cancelFlag=1` 或 `maxIter=0` 在迭代前立即返回
  `VSolution(kind="canceled", iterations=0, vars=[], residual=None)`，message 说明
  “未迭代、不产生伪根；同步 JS 内核不能异步抢占正在运行的迭代，前端长任务用 Worker
  terminate 或分块 maxIter”。（内核侧支持边界如实写入 README/devlog。）
- 初值/量纲：先符号量纲检查；带单位初值作为量纲证据（非零量纲）；纯数初值不强制；
  推断后核对初值量纲，不匹配 → `dimension`（提示写成带单位初值）；`d==3 s` 冲突、
  方程内量纲错误均在迭代前诊断。`m<n`（欠定）→ `solve` 诊断建议补方程/用 solve。
- 归一化：`x_j = scale_j·z_j`，`scale_j = max(|x0_j|,eps)`（x0=0 取 1，规范单位）；
  每条方程残差尺度 `S_i = max(|LHS(x0)|,|RHS(x0)|,1e-300)`，`F_i=(LHS-RHS)/S_i`；
  “米”与“秒”不会直接相加/比较。最终按原式重新代回求残差。
- 自动微分：前向 Jet 同时求值与前向梯度，得到解析 Jacobian（覆盖 +,-,*,/,^,
  abs/ln/exp/sqrt/三角/反三角/min/max、用户纯公式内联）；`abs` 0 点、`sqrt` 0 点带梯度、
  `tan` 极点、反三角边界、负底数非整数幂、`ln≤0`、`0 负幂`、变量指数底数≤0 → `domain`；
  `min/max` 并列且梯度不同 → `domain`。
- 迭代：Levenberg–Marquardt；每步解增广最小二乘
  `min ||[J; sqrt(λ)I]δ + [F;0]||₂`，用自实现 Householder QR（`r2c_lstsq_qr`），
  **不形成法方程、不显式求逆**；步长限幅 10（缩放坐标），成功则 `λ←λ/4`（下限 1e-15），
  失败则 `λ←10λ` 重试（单轮最多 45 次，λ>1e18 停）；代价 `0.5ΣF²` 必须下降。
- 收敛：**只看逐式归一化残差** `max_i |F_i| ≤ tol`（并重新在原式求值）；步长过小不判
  成功，若步长 `≤1e-12(1+max|z|)` 而残差未达 → 停滞诊断；达到 maxIter → 未收敛诊断；
  找不到下降步 → 局部极小/无实根/Jacobian 奇异诊断；`x^2+1==0` 从 0 出发收敛失败并报
  `solve`（不伪造实根，测试覆盖）。
- 成功结果：`residual=最大归一化残差`、`iterations=接受的步数`、`state="approximate"`；
  message 含 `status=converged`、迭代数、逐式残差（规范单位实际值+归一化值）、各方程
  尺度、初值相关/局部解声明。
  - 多变量：`VSolution(kind="nsolve")`。
  - 单变量：默认标量（`VReal` 或按声明/初值单位还原的 `VMeasure(sigma=0)`）；
    `reportFlag=1` 时也返回 `VSolution`。
  - **含非零 ± 测量值**（方程或初值读入任一 `sigma>0` 的测量，`used_measure`）时，
    单变量也自动返回 `VSolution(kind="nsolve", vars state="approximate")`，message
    明确“按测量中心值求解；不传播不确定度、不伪造不确定度”，结果 sigma=0。
    （lead 裁决 2026-12-26；测试覆盖方程内 ±、env 测量参数、带 ± 初值三种。）

## 3. 测试与命令（截至本分支最新提交；最终以文末“合并后复测”为准）

- 命令（worktree 根目录）：
  `moon check --target-dir target/r2-c` → **0 errors**（仅有既有/未使用告警）；
  **最终（第二次 merge main 后，A/B 均已合入）**：`moon test --target-dir target/r2-c`
  → **167 passed / 0 failed**（main 既有 128 + C 的 39 个测试块：30 个 AST 直调/纯算法 +
  8 个 `R2C E2E ...` 端到端 run_cells 测试块 + 1 个“E2E 前置已合入”断言）。
  `moon test -f "R2C E2E*"` → **9 passed / 0 failed**（8 个 E2E + 前置断言均实际执行；
  前置断言 `r2c_e2e_available()==true` 防止把跳过当通过）。
- 合并前（仅本分支，A/B 未合入）：`moon test --target-dir target/r2-c` →
  **113 passed / 0 failed**（旧 75 + 30 AST + 8 E2E 跳过）。
- 注意：A/B 合入 main 之前，`R2C E2E ...` 8 个测试块通过 `r2c_e2e_available()` 检测
  A 的新语法（`{}` 数组/`var`）与 B 的数组求值/索引是否可用，不可用则**自动跳过**；
  A-only 第一次 merge 后仍跳过；第二次 merge（B 已合入）后全部实际执行并通过（§6.2）。
  其余测试均为**直接构造 AST** 调用
  `r2_eval_math / r2_dispatch_solve("solve"/"nsolve")` 与直接调用 `r2c_*` 纯 helper。
  `tests_r2_numeric.mbt` 放在 `src/core/`（与旧 `tests_lang.mbt/tests_num.mbt` 同包；
  任务书写的 `tests_r2_numeric.mbt` 采用包内路径）。
- `abs` 已按 A 的 R2 绝对值测试要求保留整数：`abs[-3]`→`VInt(3)`、`abs[-3]+abs[-2]`→
  `VInt(5)`；`VReal`→`VReal`、`VMeasure` 保单位/源、`VArray` 逐项同规则。其它数学
  函数仍返回 `VReal`（旧 `sqrt[9]` 等行为不变）。
- 覆盖摘要（自动化测试名均以 `R2C` 开头）：
  - 数学：数值/精确点 `tan pi/4`、反三角、`ln/exp/abs`、`e`；定义域（ln≤0、asin/acos
    越界、tan 极点、exp 溢出）；量纲（带单位给 ln/exp/三角/反三角）；`abs` 2±0.1m
    保单位/源、0 处不可导；ln/exp/tan/atan/asin 一阶传播导数；边界奇异；min/max 数组
    （cm/m 换算）、多参、保留选中项/源、并列同源可算、并列不同源报错、空/多维/异量纲
    报错；VArray 广播保留 shape/row_keys。
  - 量纲/线性：2x+y=5,x-y=1（x=2,y=1，变量顺序）；欠定 x+y=2,2x+2y=4（free_vars=["y"]、
    特解 x=2,y=0、参数式）；矛盾 x+y=2,2x+2y=5（inconsistent、残差>0.01）；0==1；
    超定相容（3 式 2 元）；超定矛盾；单方程两元；0==0；新单变量线性标量；x^2==4 旧根
    [-2,2]；x^5+x^3==2 → 1；x^2==-1 → 空序列；x^6 次数诊断；sin[x]==x / x^2+y==3 /
    带量纲 x^2==4m² 建议 nsolve；重复未知量/保留名；带单位 d=6m,t=2s（声明与自动推断）；
    d==3 s 与 @m 声明冲突（dimension，含 m/s 文案）；证据不足提示 var；补声明后欠定自由
    变量带 s；cm 显示换算；病态（1e-12 扰动）→ ill-posed + 条件数。
  - 单位多项式：`x^2==4 m^2` → ±2 m（sigma=0）；声明 @cm 显示 ±200 cm；`x^3==8 m^3`
    → 2 m；`(x+1m)^2==0` → 重根 -1 m（单根标量）；`x^2==-4 m^2` → 空序列；六次 → 次数诊断。
  - solve 含 ± 自动 VSolution：a=2±0.1 线性 → VSolution(unique,state=unique,VReal 2,
    message 按中心值/不传播/不伪造,residual≈0)；b=2±0.1 m 线性 → VSolution+VMeasure 2 m
    sigma=0；a=2±0.1 的 x²==a → VSolution+VArray 根 ±√2；b² 的 x²==b*b → VArray ±2 m
    sigma=0；对照 σ=0 测量 c=2 m 与纯数 → 仍标量。
  - 公式内引用带 ± 全局量：`g[x_]:=x-a`、`h[x_]:=x^2-a`（a=2±0.1）的
    `solve[{g[x]==0},{x}]` → VSolution VReal 2；`solve[{h[x]==0},{x}]` → VSolution
    + VArray 根 ±√2，均带按中心值标注（`r2c_expr_has_measure_node` 已展开公式体）。
  - `R2C E2E ...`（8 块，合入前跳过、预集成副本中 8/8 通过）：新数学/数组广播/并列；
    旧多项式/新线性/`s[x]`；欠定自由变量/矛盾/超定/纯数多项式；带单位声明与
    `s[d]`/`s[t]`/不覆盖外部/量纲冲突/@cm 单位根；单变量 ± 自动 VSolution 与 `s[x]`；
    nsolve cos/耦合/带量纲/索引/声明/不覆盖外部；nsolve 配置/取消/公式/测量自动
    VSolution/带 ± 初值/量纲诊断；错误路径。
  - nsolve：cos[x]==x≈0.7390851332（标量；reportFlag=1 VSolution 含逐式残差/迭代/局部
    声明）；耦合 (2,1)；带量纲 t≈2 s（VMeasure sigma=0）；声明 @s 的 t^2==4s²；初值
    ±1 分别得 ±2（初值相关）；x^2+1==0 报未收敛不伪根；maxIter=1 未收敛；tol=1e-13
    可收敛；cancelFlag/maxIter=0 → canceled；非法 tol/maxIter；d==3 s + 初值 1 m
    → dimension；方程推断 s 但初值无量纲 → 初值量纲诊断；无量纲方程配 m 初值；欠定
    m<n 诊断；abs 0 处 domain；ln[x]==-1 可求根；用户公式 f[x]=cos x−x；超定相容
    (2,1)；超定矛盾报未收敛；sin/exp/x³/tan/sqrt 多初值；3 变量耦合；已知测量 a=2±0.1
    的 x²==a 默认自动 VSolution 按中心值；带 ± 初值（无量纲/带单位）与方程内 ± 三种；
    配置/初值形状错误。

## 4. 与 A/B 接线、待集成端到端矩阵（A 合入 main 后逐项补跑）

| # | 端到端用例（`run_cells`） | 期望 | 状态 |
|---|---|---|---|
| E1 | `abs[-3]`、`||-3||+||-2||`、`min[{1,2,3}]`、`max[2 m,30 cm]`、`abs[2 +/- 0.1 m]` | 新语法/绝对值解析 → C 钩子 | 待 A 合入 |
| E2 | `e`、`e^2`、`exp[1]`、`1e-3`、`ln[e]` | e≈2.718281828、词法不破坏 | 待 A 合入 |
| E3 | `min[2 +/- 0.1 m, 2 +/- 0.2 m]` | domain 并列不同源提示 | 待 A 合入 |
| E4 | `solve[t^2==4,t]`、`solve[t^5+t^3==2,t]`、`f[x_,y_]:=y=Solve[t^5+t^3==x,t];f[2,a];a` | 旧多项式行为逐字 | 待 A 合入（测试已覆盖旧直接调用） |
| E5 | `solve[{2*x+y==5,x-y==1},{x,y}]` | x=2,y=1；`s=solve[...]` 后 `s[x]=2`、`s[y]=1` | 待 A/B 合入 |
| E6 | `solve[{x+y==2,2*x+2*y==4},{x,y}]`、`…==5…` | underdetermined + free y / inconsistent | 待 A 合入 |
| E7 | `var t @s; var d @m; solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]` | d=6 m、t=2 s；不覆盖外部 t/d | 待 A 合入 |
| E7b | `solve[{x^2==4 m^2},{x}]`、`var x @cm; solve[{x^2==4 m^2},{x}]` | 带量纲 2–5 次精确根/单位还原（AST 直测已过） | 待 A 合入 |
| E8 | `d==3 s` 与 `var d @m` | dimension，迭代前 | 待 A 合入 |
| E9 | `nsolve[cos[x]==x,{x,0.7}]` | ≈0.7390851332 标量 | 待 A 合入 |
| E10 | `nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]` | VSolution nsolve (2,1)，`s[x]` 可取 | 待 A/B 合入 |
| E11 | `nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]` | ≈2 s，VMeasure sigma=0 | 待 A 合入 |
| E12 | `nsolve[x^2+1==0,{x,0}]` | solve 诊断（无实根不伪报） | 待 A 合入 |
| E13 | `nsolve[cos[x]==x,{x,0.7},{1e-10,50,0,1}]`、`{...,{1e-8,100,1}}` | reportFlag VSolution / canceled | 待 A 合入 |
| E14 | `a=2 +/- 0.1; nsolve[x^2==a,{x,1}]` | 自动 VSolution，message 按中心值、不伪造 σ | 待 A 合入 |
| E14b | `a=2 +/- 0.1; solve[{x==a},{x}]`；`b=2 +/- 0.1 m; solve[{x==b},{x}]`；`solve[{x^2==a},{x}]` | 单变量 solve 含 ± 自动 VSolution（state=unique、根序列 VArray、σ=0、message 标注） | 待 A 合入（AST 直测已过） |
| E15 | `f[x_] := cos[x] - x`；`nsolve[f[x]==0,{x,0.7}]` | 用户公式求根 | 待 A 合入 |
| E16 | `s=solve[{d==6 m,t==2 s},{d,t}]` 后 `s[d]`/`s[t]`、`min[{...}]` 的数组结果、`abs[{...}]`（B 数组） | 与 B 的 VArray/VSolution 索引、数组求值/广播互通 | 待 B/A 合入 |
| E17 | 回归：`moon test` 旧 75、`moon check`；`node scripts\\build-kernel.mjs` 等 lead 集成后 | 不回归 | 由 lead 在合并后跑；C 可跑 moon 回归 |

**集成待办（C 侧，merge main 后立即做）**：
1. 看 A 的 `Ctx`/`SDecl` 实际结构；如 A 提供 `lookup_decl(ctx,name)`，将
   `r2c_declared_atoms`（显示单位）与未知量量纲证据读取切到“声明优先、已赋值 VMeasure
   兜底”，并复测“var @cm 后赋值 m，再作未知量”的显示单位。
2. 用 A 的 parser 跑通 E1–E15，补 `run_cells` 测试（新测试块）并修语法对接问题。
3. 用 B 的 `s[x]` 索引测 E5/E10/E16（含 free 变量、带单位值）；检查 `ArrayData` 字段是否
   有新增，修 `r2c_math_apply` 的 VArray 广播。
4. 旧 75 + 新测试全部复跑；更新本 devlog 的“合并后复测”与状态表（只写实际跑过的）。

## 5. 已知边界（如实标注）

- **`run_cells` 端到端已在第二次 merge 后正式跑通**（§6.2）：`R2C E2E ...` 8/8 实际
  执行并通过，前置断言证明未跳过；全量 167/167。A 若以后再改
  `Ctx`/`ECompare`/`SDecl`/`Expr` 结构，仍需适配（已给 4 个 Expr 求值 match 加
  wildcard 以兼容 EArrow 等新节点）。
- 新单变量带量纲的 2–5 次多项式已支持（见 §2.3）；>5 次或含超越函数的带量纲一元方程
  报 solve 并建议 nsolve；高次不自动降级到 nsolve。
- **单变量默认标量**：nsolve 的 `VReal`/`VMeasure` 不携带 iterations/residual/message；
  需要逐式残差/迭代数时传 `reportFlag=1`（或多变量默认 VSolution）。nsolve 与 solve
  在读入非零 ± 测量时均已按 lead 裁决自动返回 VSolution 以携带“按中心值”标注；
  不读入 ± 的普通唯一解仍为标量。
- **nsolve 局部性**：仅带阻尼 Newton/LM 的局部数值求根；不保证任意初值收敛或找全根；
  多根/零导数初值（如 `x^2==4` 从 `x0=0` 出发）会报未收敛/停滞，不自动多起点；不处理
  复数根；不把最小二乘近似当精确解（超定矛盾报未收敛）。
- **线性 solve 秩/病态判据是数值的**：均衡后相对秩容差 `1e-13`、条件数阈值 `1e10`、
  代回阈值 `1e-7`；极端尺度/接近容差边界的系统可能被归为 underdetermined/inconsistent
  或 ill-posed 之一，而不是 exact rational 结构判定；错误消息含条件数/不一致量以便判断。
- **min/max 并列**：无 warning 通道，采用保守的 `domain` 诊断（不是返回带警告的值）；
  仅当“并列且误差来源不同”报错；两边 σ=0 的并列取第一项；同源并列取第一项。
- **`sqrt` 量纲奇偶**：仍按旧规则要求各分量偶数（如 `sqrt[t]==2 s` 推断 t=s² 可行；
  `sqrt[4 m]` 报 dimension）。
- 数学函数仅支持标量/一维数组广播与旧 `VSeq` 广播；`min/max` 数组仅一维；不提供
  `atan2`、双曲函数、百分位数等额外函数。
- `VArray` 广播在 B 的 `ArrayData` 上直接构造（保留 `shape/row_keys/source/cleared/proto`）；
  若 B 合并后改字段需同步。`tests_r2_numeric.mbt` 在 `src/core/`；任务书写的是根相对
  路径 `tests_r2_numeric.mbt`，按仓库既有测试布局落在包内。
- 取消不能异步抢占正在运行的同步 JS 内核调用；只支持 `cancelFlag`/`maxIter=0` 立即取消
  与迭代上限；前端长任务需 Worker terminate（与 lead 裁决一致）。

## 6. 合并后复测记录

（A/B 合入 main、C merge 后在此追加实际命令输出、通过的端到端用例与仍失败/未跑项。）

### 6.1 预集成验证（临时副本 `target/c-int`，**不是**正式合并后结果）

为提前暴露接线问题，在**不改动** A/B/main 的前提下，将 A worktree 当时未提交的
`src/core/{ast,interp,lexer,parser}.mbt` 与 B worktree 的
`src/core/{r2_arrays,r2_array_types,tests_r2_arrays}.mbt` **只读复制**到本 worktree 的
`target/c-int` 临时副本，叠加 C 最新代码后运行（探针文件只在临时副本，不提交）：

- `moon check`（临时副本）→ **0 errors**。说明 C 的钩子/类型与 A、B 当前实现可编译对接。
- `moon test -f "R2C*"`（临时副本）→ **29 / 29 passed**（C 的 AST 直调测试在 A/B 新代码下仍全过）。
- 临时 `run_cells` 端到端探针 → **15 / 15 passed**（11 个第一组 + 4 个第二组；脚本见 §7）。
  实际跑通：`abs[-3]`/`||-3||+||-2||`/`min[{1,2,3}]`/`max[2 m,300 cm]`/`abs[2 +/- 0.1 m]`、
  `e`/`e^2`/`1e-3`/`ln[e]`/`exp[1]`/`tan[pi/4]`/`sqrt[4 m^2]`、并列不同源 domain；
  旧 `solve[t^2==4,t]`、`solve[t^5+t^3==2,t]`；`solve[{2*x+y==5,x-y==1},{x,y}]` 及
  `s=solve[...]; s[x]; s[y]`；欠定 `/` 矛盾结构化解与 `s[y]` 自由变量特解；
  `var t @s; var d @m; solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]` → 6 m/2 s 及 `s[d]`/`s[t]`；
  solve 不覆盖外部 `t=5 s`；`d==3 s` 量纲冲突；`solve[{x^2==4 m^2},{x}]` → ±2 m、
  `var x @cm` → ±200 cm；`nsolve[cos[x]==x,{x,0.7}]`、耦合 (2,1) 及 `s[x]`/`s[y]`、
  `nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]` → 2 s；`reportFlag`/`canceled`/`maxIter=0`；
  用户公式 `f[x_]:=cos[x]-x`；`a=2 +/- 0.1; nsolve[x^2==a,{x,1}]` 自动 VSolution；
  `s=nsolve[(2 m/s^2)*t^2==8 m,{t,1 +/- 0.01 s}]; s[t]` 自动 VSolution(σ=0)；
  nsolve 不覆盖外部 `t`；`a={2 m,30 cm}; min[a]`、`max[a]`、`abs[{0-1,2,0-3}]`、
  `sqrt[{1,4,9}]`、`min[sqrt[a]]` 数组广播；`ln[2 m]`/`asin[2]`/`tan[pi/2]`/`abs[0 +/- 0.1]`/
  `min[{1 m,2 s}]`/`solve[{x^2==4},{x,y}]`/`nsolve[cos[x]==y,{x,0.7}]`/`sqrt[0-1]` 等错误路径。
- 预集成注意点（实测，非 bug）：`a={2 m,30 cm}; min[a]` 经 B 数组统一单位为 m 后返回
  **0.3 m（显示 m）**；`max[2 m,300 cm]`（多标量参数不经数组统一）返回 300 cm。
  这是“数组统一单位”与“多参数保留选中项显示单位”的差别，正式验收按此断言。
- 预集成时 A/B 的 WIP 仍有与 C 无关的旧测试/整合未完成：完整 `moon test` 停在旧
  `tests_lang.mbt:477 "数值与单位之间需要空格;隐式乘法禁止"`（A 的新 parser 改语义中，
  由 A/lead 处理；不属 C 文件/测试，C 未修改它）。因此 **§6.1 不能当作正式全量通过**；
  正式结果只认 A/B 合入 main 后 C merge 再跑的记录（见下）。

### 6.2 正式合并后复测（待 A/B 合入 main）

#### 第一次 merge（A 语言已合入 main；B 数组尚未合入）

- `git merge main` → `2f8f782`（main 当时 `b5be927`，含 A `ca2ac27` + A devlog）。
- `moon check --target-dir target/r2-c` → **0 errors**（108 warnings）。
- `moon test --target-dir target/r2-c` → **138 passed / 0 failed**（main 既有 100 +
  C 的 38 个测试块）。此时 `r2c_e2e_available()` 因 B 的数组求值/索引仍是 stub 而返回
  false → 8 个 `R2C E2E ...` 测试块**跳过**（不计为端到端通过）；30 个 AST 直调测试
  与 A 的 R2 语言测试均过。旧 75 + A 新增测试全过。
- 待 B 合入 main 后第二次 merge，确认 E2E 8/8 真正执行并通过，再填写正式端到端结果。

#### 第二次 merge（A + B 均已合入 main）— 最终结果

- `git merge main` → `6397825`（main 当时 `0c14ba7`，含 A `b5be927`、B `ad40dd4` +
  lead 接续的 EArrow/集成测试修复）。
- `moon check --target-dir target/r2-c` → **0 errors**（107 warnings）。
- `moon test --target-dir target/r2-c` → **167 passed / 0 failed**。
  - main 既有测试 128 全过（旧 75 + A 的 `tests_r2_lang` + B 的 `tests_r2_arrays`）；
  - C 39 个测试块全过：30 个 AST 直调/纯算法 + 8 个 `R2C E2E ...` run_cells 端到端 +
    1 个 `R2C E2E 前置: A 语法与 B 数组/索引已合入` 断言；
  - `moon test -f "R2C E2E*"` → **9 passed / 0 failed**；前置断言为 true，证明 8 个 E2E
    是**实际执行**（`solve`/`nsolve` 新语法、`s[x]` 索引、数组广播、特殊测量、错误路径
    等）而非静默跳过。
- 第一次 merge 后（仅 A）的 2 个非 C 预检失败（`tests_r2_lang` each 两参、
  `tests_r2_arrays` 嵌套单位/空数组）在 main `0c14ba7` 已被 lead/B 修复，最终全量通过。
- 当前分支 HEAD（含本记录）：见 `git log -1`；无 push、未改 main/其他 worktree。

## 7. 预集成 run_cells 探针脚本（临时副本 target/c-int，未提交）

以下两个文件只存在于 `target/c-int` 临时集成副本，**未 git add**；用于 §6.1 的预集成。
正式合并后会把等价用例整理进 `src/core/tests_r2_numeric.mbt`（或由 lead 的集成测试覆盖）。
探针中 `e2e_ok` 要求 run_cells 无错误并返回首值；`e2e_err` 要求恰好一个错误。
第一组 11 个测试 + 第二组 4 个测试 = 15 个，在 §6.1 的临时副本中全部通过。
（A 的 `tests_r2_lang.mbt` 随后要求 `abs` 保留整数类型，C 已据此改为 `abs[-3]`→`VInt(3)`；
下面探针中的 abs 断言已同步为最终语义。另：`min[a]`（a 为 B 的 VArray）经数组统一单位
后显示 m，探针断言为 0.3 m。）

### 7.1 zz_c_e2e.mbt（11 tests）
```moonbit

// 临时端到端探针（只在 target/c-int 临时集成副本中，不提交）

fn e2e_ok(src : String) -> Value {
  let out = t_run1(src)
  if out.errors.length() > 0 {
    let d = out.errors[0]
    abort("E2E 源码失败: " + src + " => [" + d.code + "] " + d.message)
  }
  out.results[0].value
}

fn e2e_err(src : String) -> Diagnostic {
  let out = t_run1(src)
  if out.errors.length() != 1 {
    abort("E2E 期望恰好 1 个错误: " + src + " 实际 errors=" + out.errors.length().to_string())
  }
  out.errors[0]
}

test "E2E math" {
  // abs 保留整数：A 的 R2 绝对值测试要求 VInt；正式用例按 VInt 断言
  assert_eq(match e2e_ok("abs[-3]") { VInt(x) => x; _ => abort("abs") }, 3L)
  assert_true(r2c_close(match e2e_ok("||-3|| + ||-2||") { VReal(x) => x; _ => abort("bars") }, 5.0, 1.0e-12))
  assert_eq(match e2e_ok("min[{1,2,3}]") { VInt(i) => i; _ => abort("min") }, 1L)
  let mm = match e2e_ok("max[2 m, 300 cm]") { VMeasure(m) => m; _ => abort("max") }
  let (c, _, u) = m_display(mm)
  assert_true(r2c_close(c, 300.0, 1.0e-12))
  assert_eq(u, "cm")
  let ab = match e2e_ok("abs[2 +/- 0.1 m]") { VMeasure(m) => m; _ => abort("absm") }
  let (ac, as_, au) = m_display(ab)
  assert_true(r2c_close(ac, 2.0, 1.0e-12))
  assert_true(r2c_close(as_, 0.1, 1.0e-12))
  assert_eq(au, "m")
  let e = match e2e_ok("e") { VReal(x) => x; _ => abort("e") }
  assert_true(r2c_close(e, 2.718281828459045, 0.0))
  let e2 = match e2e_ok("e^2") { VReal(x) => x; _ => abort("e2") }
  assert_true(r2c_close(e2, 2.718281828459045 * 2.718281828459045, 1.0e-12))
  let tiny = match e2e_ok("1e-3") { VReal(x) => x; _ => abort("1e-3") }
  assert_true(r2c_close(tiny, 0.001, 0.0))
  let lne = match e2e_ok("ln[e]") { VReal(x) => x; _ => abort("lne") }
  assert_true(r2c_close(lne, 1.0, 1.0e-12))
  let exp1 = match e2e_ok("exp[1]") { VReal(x) => x; _ => abort("exp1") }
  assert_true(r2c_close(exp1, 2.718281828459045, 1.0e-12))
  let tan1 = match e2e_ok("tan[pi/4]") { VReal(x) => x; _ => abort("tan") }
  assert_true(r2c_close(tan1, 1.0, 1.0e-12))
  let sq = match e2e_ok("sqrt[4 m^2]") { VMeasure(m) => m; _ => abort("sqrtm") }
  let (sc, _, su) = m_display(sq)
  assert_true(r2c_close(sc, 2.0, 1.0e-12))
  assert_eq(su, "m")
  let tie = e2e_err("min[2 +/- 0.1 m, 2 +/- 0.2 m]")
  assert_eq(tie.code, "domain")
  assert_true(tie.message.contains("并列"))
}

test "E2E solve old/new" {
  // 旧多项式
  let out = t_run1("solve[t^2==4,t]")
  if out.errors.length() > 0 { abort("旧 solve 失败: " + out.errors[0].message) }
  match out.results[0].value {
    VSeq(items) => assert_eq(items.length(), 2)
    _ => abort("旧 solve 应返回序列")
  }
  let r1 = e2e_ok("solve[t^5+t^3==2,t]")
  assert_true(r2c_close(match r1 { VReal(x) => x; _ => abort("root") }, 1.0, 1.0e-9))
  // 新线性: 2x+y=5, x-y=1
  let v = e2e_ok("solve[{2*x+y==5,x-y==1},{x,y}]")
  let sol = r2c_expect_solution(v)
  assert_eq(sol.kind, "unique")
  assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-12))
  assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-12))
}

test "E2E solve with s=solve indexing" {
  let out = t_run_lines([
    "s = solve[{2*x+y==5,x-y==1},{x,y}]",
    "s[x]",
    "s[y]",
  ])
  if out.errors.length() > 0 { abort("solve+s[x] 失败: " + out.errors[0].message) }
  assert_eq(out.results.length(), 3)
  assert_true(r2c_close(match out.results[1].value { VReal(x) => x; _ => abort("sx") }, 2.0, 1.0e-12))
  assert_true(r2c_close(match out.results[2].value { VReal(y) => y; _ => abort("sy") }, 1.0, 1.0e-12))
}

test "E2E solve underdetermined/inconsistent + free indexing" {
  let out = t_run_lines([
    "s = solve[{x+y==2,2*x+2*y==4},{x,y}]",
    "s.kind",
  ])
  let _ = out
  let v = e2e_ok("solve[{x+y==2,2*x+2*y==4},{x,y}]")
  let sol = r2c_expect_solution(v)
  assert_eq(sol.kind, "underdetermined")
  assert_eq(sol.free_vars, ["y"])
  let vi = e2e_ok("solve[{x+y==2,2*x+2*y==5},{x,y}]")
  let soli = r2c_expect_solution(vi)
  assert_eq(soli.kind, "inconsistent")
}

test "E2E solve units with declarations" {
  let out = t_run_lines([
    "var t @s",
    "var d @m",
    "solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]",
  ])
  if out.errors.length() > 0 { abort("带单位 solve 失败: " + out.errors[0].message) }
  assert_eq(out.results.length(), 3)
  let sol = r2c_expect_solution(out.results[2].value)
  assert_eq(sol.kind, "unique")
  let (dc, dsg, du) = m_display(r2c_var_measure(sol, "d"))
  let (tc, tsg, tu) = m_display(r2c_var_measure(sol, "t"))
  assert_true(r2c_close(dc, 6.0, 1.0e-12))
  assert_true(r2c_close(tc, 2.0, 1.0e-12))
  assert_true(dsg == 0.0)
  assert_true(tsg == 0.0)
  assert_eq(du, "m")
  assert_eq(tu, "s")
}

test "E2E solve does not overwrite outer vars" {
  let out = t_run_lines([
    "t = 5 s",
    "solve[{t==2 s},{t}]",
    "t",
  ])
  if out.errors.length() > 0 { abort("solve 局部绑定失败: " + out.errors[0].message) }
  let (c0, _, u0) = m_display(match out.results[0].value { VMeasure(m) => m; _ => abort("t0") })
  let (c1, _, u1) = m_display(match out.results[1].value { VMeasure(m) => m; _ => abort("t1") })
  let (c2, _, u2) = m_display(match out.results[2].value { VMeasure(m) => m; _ => abort("t2") })
  assert_true(r2c_close(c0, 5.0, 1.0e-12))
  assert_true(r2c_close(c1, 2.0, 1.0e-12))
  assert_true(r2c_close(c2, 5.0, 1.0e-12))
  assert_eq(u0, "s")
  assert_eq(u1, "s")
  assert_eq(u2, "s")
}

test "E2E solve conflict/dimension" {
  let out = t_run_lines([
    "var d @m",
    "var t @s",
    "solve[{d==3 s,d+2 m==8 m},{d,t}]",
  ])
  if out.errors.length() != 1 { abort("期望 1 个量纲错误") }
  assert_eq(out.errors[0].code, "dimension")
  assert_true(out.errors[0].message.contains("量纲"))
}

test "E2E solve polynomial with units" {
  let v = e2e_ok("solve[{x^2==4 m^2},{x}]")
  match v {
    VSeq(items) => {
      assert_eq(items.length(), 2)
      let r0 = match items[0] { VMeasure(m) => m; _ => abort("r0") }
      let (c0, s0, u0) = m_display(r0)
      assert_true(r2c_close(c0, -2.0, 1.0e-12))
      assert_true(s0 == 0.0)
      assert_eq(u0, "m")
    }
    _ => abort("x^2==4 m^2 应返回序列")
  }
  let out = t_run_lines([
    "var x @cm",
    "solve[{x^2==4 m^2},{x}]",
  ])
  if out.errors.length() > 0 { abort("cm 单位多项式失败: " + out.errors[0].message) }
  match out.results[1].value {
    VSeq(items) => {
      assert_eq(items.length(), 2)
      let r0 = match items[0] { VMeasure(m) => m; _ => abort("r0") }
      let (c0, _, u0) = m_display(r0)
      assert_true(r2c_close(c0, -200.0, 1.0e-9))
      assert_eq(u0, "cm")
    }
    _ => abort("cm 根应为序列")
  }
}

test "E2E nsolve basics" {
  let x = e2e_ok("nsolve[cos[x]==x,{x,0.7}]")
  assert_true(r2c_close(match x { VReal(v) => v; _ => abort("nsolve x") }, 0.7390851332151607, 1.0e-8))
  let v = e2e_ok("nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]")
  let sol = r2c_expect_solution(v)
  assert_eq(sol.kind, "nsolve")
  assert_true(r2c_close(r2c_var_real(sol, "x"), 2.0, 1.0e-8))
  assert_true(r2c_close(r2c_var_real(sol, "y"), 1.0, 1.0e-8))
  let m = match e2e_ok("nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]") { VMeasure(m) => m; _ => abort("nsolve m") }
  let (mc, ms, mu) = m_display(m)
  assert_true(r2c_close(mc, 2.0, 1.0e-8))
  assert_true(ms == 0.0)
  assert_eq(mu, "s")
}

test "E2E nsolve options/errors/formula/measurement" {
  let rv = e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-10,50,0,1}]")
  let sol = r2c_expect_solution(rv)
  assert_eq(sol.kind, "nsolve")
  assert_eq(sol.vars[0].state, "approximate")
  assert_true(sol.iterations > 0)
  guard sol.residual is Some(r) else { abort("residual") }
  assert_true(r <= 1.0e-8)
  let cv = e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-8,100,1}]")
  let cs = r2c_expect_solution(cv)
  assert_eq(cs.kind, "canceled")
  let d = e2e_err("nsolve[x^2+1==0,{x,0}]")
  assert_eq(d.code, "solve")
  let out = t_run_lines([
    "f[x_] := cos[x] - x",
    "nsolve[f[x]==0,{x,0.7}]",
  ])
  if out.errors.length() > 0 { abort("公式 nsolve 失败: " + out.errors[0].message) }
  assert_true(r2c_close(match out.results[1].value { VReal(v) => v; _ => abort("f root") }, 0.7390851332151607, 1.0e-8))
  let out2 = t_run_lines([
    "a = 2 +/- 0.1",
    "nsolve[x^2==a,{x,1}]",
  ])
  if out2.errors.length() > 0 { abort("测量 nsolve 失败: " + out2.errors[0].message) }
  let ms = r2c_expect_solution(out2.results[1].value)
  assert_eq(ms.kind, "nsolve")
  assert_true(ms.message.contains("中心值"))
  // nsolve 覆盖外部同名变量?
  let out3 = t_run_lines([
    "t = 5 s",
    "nsolve[t==2 s,{t,1 s}]",
    "t",
  ])
  if out3.errors.length() > 0 { abort("nsolve 局部绑定失败: " + out3.errors[0].message) }
  let (c0, _, _) = m_display(match out3.results[0].value { VMeasure(m) => m; _ => abort("t0") })
  let (c1, _, _) = m_display(match out3.results[1].value { VMeasure(m) => m; _ => abort("t1") })
  let (c2, _, _) = m_display(match out3.results[2].value { VMeasure(m) => m; _ => abort("t2") })
  assert_true(r2c_close(c0, 5.0, 1.0e-12))
  assert_true(r2c_close(c1, 2.0, 1.0e-8))
  assert_true(r2c_close(c2, 5.0, 1.0e-12))
}

test "E2E nsolve dimension errors" {
  let out = t_run_lines([
    "var d @m",
    "nsolve[d==3 s,{d,1 m}]",
  ])
  if out.errors.length() != 1 { abort("期望 d==3 s 量纲错误,实际 " + out.errors.length().to_string()) }
  assert_eq(out.errors[0].code, "dimension")
  let e = e2e_err("nsolve[(2 m/s^2)*t^2==8 m,{t,1}]")
  assert_eq(e.code, "dimension")
  assert_true(e.message.contains("初值量纲"))
}
``` 

### 7.2 zz_c_e2e2.mbt（4 tests）
```moonbit

// 临时端到端探针 2（target/c-int，不提交）

test "E2E2 solve VSolution indexing with units/free/nsolve" {
  let out = t_run_lines([
    "var t @s",
    "var d @m",
    "s = solve[{d==(3 m/s)*t,d+2 m==8 m},{d,t}]",
    "s[d]",
    "s[t]",
  ])
  if out.errors.length() > 0 { abort("单位 s[d] 失败: " + out.errors[0].message) }
  assert_eq(out.results.length(), 5)
  let (dc, dsg, du) = m_display(match out.results[3].value { VMeasure(m) => m; _ => abort("s[d]") })
  let (tc, tsg, tu) = m_display(match out.results[4].value { VMeasure(m) => m; _ => abort("s[t]") })
  assert_true(r2c_close(dc, 6.0, 1.0e-12))
  assert_true(r2c_close(tc, 2.0, 1.0e-12))
  assert_true(dsg == 0.0)
  assert_true(tsg == 0.0)
  assert_eq(du, "m")
  assert_eq(tu, "s")
  // 欠定 free 变量索引
  let out2 = t_run_lines([
    "s = solve[{x+y==2,2*x+2*y==4},{x,y}]",
    "s[x]",
    "s[y]",
  ])
  if out2.errors.length() > 0 { abort("欠定 s[x] 失败: " + out2.errors[0].message) }
  assert_true(r2c_close(match out2.results[1].value { VReal(v) => v; _ => abort("free x") }, 2.0, 1.0e-12))
  assert_true(r2c_close(match out2.results[2].value { VReal(v) => v; _ => abort("free y") }, 0.0, 1.0e-12))
  // nsolve 多变量索引
  let out3 = t_run_lines([
    "s = nsolve[{x^2+y^2==5,x-y==1},{{x,2.2},{y,1.1}}]",
    "s[x]",
    "s[y]",
  ])
  if out3.errors.length() > 0 { abort("nsolve s[x] 失败: " + out3.errors[0].message) }
  assert_true(r2c_close(match out3.results[1].value { VReal(v) => v; _ => abort("ns x") }, 2.0, 1.0e-8))
  assert_true(r2c_close(match out3.results[2].value { VReal(v) => v; _ => abort("ns y") }, 1.0, 1.0e-8))
}

test "E2E2 arrays and min/max/abs broadcast" {
  let out = t_run_lines([
    "a = {2 m, 30 cm}",
    "min[a]",
    "max[a]",
  ])
  if out.errors.length() > 0 { abort("数组 min/max 失败: " + out.errors[0].message) }
  let mn = match out.results[1].value { VMeasure(m) => m; _ => abort("min[a]") }
  let (mc, msig, mu) = m_display(mn)
  assert_true(r2c_close(mc, 0.3, 1.0e-9))
  assert_true(msig == 0.0)
  assert_eq(mu, "m")
  let mx = match out.results[2].value { VMeasure(m) => m; _ => abort("max[a]") }
  let (xc, _, xu) = m_display(mx)
  assert_true(r2c_close(xc, 2.0, 1.0e-12))
  assert_eq(xu, "m")
  // abs 广播 VArray
  let out2 = t_run_lines([
    "a = {0-1, 2, 0-3}",
    "abs[a]",
  ])
  if out2.errors.length() > 0 { abort("abs 数组广播失败: " + out2.errors[0].message) }
  match out2.results[1].value {
    VArray(a) => {
      assert_eq(a.data.length(), 3)
      assert_eq(a.shape, [3])
      // abs 保留整数（VInt）；实数输入返回 VReal
      let v0 = match a.data[0] { VInt(x) => x; _ => abort("abs0") }
      let v1 = match a.data[1] { VInt(x) => x; _ => abort("abs1") }
      let v2 = match a.data[2] { VInt(x) => x; _ => abort("abs2") }
      assert_eq(v0, 1L)
      assert_eq(v1, 2L)
      assert_eq(v2, 3L)
    }
    _ => abort("abs[a] 应返回 VArray")
  }
  // sqrt 数组广播（旧 VSeq 已测，新增 VArray）
  let out3 = t_run_lines(["a = {1,4,9}", "sqrt[a]", "min[sqrt[a]]"])
  if out3.errors.length() > 0 { abort("sqrt 数组广播失败: " + out3.errors[0].message) }
  match out3.results[1].value {
    VArray(a) => assert_eq(a.data.length(), 3)
    _ => abort("sqrt[a] 应返回 VArray")
  }
  assert_true(r2c_close(match out3.results[2].value { VReal(x) => x; _ => abort("min sqrt") }, 1.0, 1.0e-12))
}

test "E2E2 declared nsolve + measurement auto VSolution + solve ± indexing" {
  let out = t_run_lines([
    "var t @s",
    "nsolve[(2 m/s^2)*t^2==8 m,{t,1 s}]",
  ])
  if out.errors.length() > 0 { abort("声明 nsolve 失败: " + out.errors[0].message) }
  let (c, s, u) = m_display(match out.results[1].value { VMeasure(m) => m; _ => abort("ns") })
  assert_true(r2c_close(c, 2.0, 1.0e-8))
  assert_true(s == 0.0)
  assert_eq(u, "s")
  // solve 单变量含 ± → VSolution 自动；s[x] 可取
  let out2 = t_run_lines([
    "a = 2 +/- 0.1",
    "s = solve[{x==a},{x}]",
    "s[x]",
  ])
  if out2.errors.length() > 0 { abort("solve ± VSolution 失败: " + out2.errors[0].message) }
  let sv = r2c_expect_solution(out2.results[1].value)
  assert_eq(sv.kind, "unique")
  assert_true(sv.message.contains("中心值"))
  assert_true(r2c_close(match out2.results[2].value { VReal(x) => x; _ => abort("s[x] ±") }, 2.0, 1.0e-12))
  // nsolve 带 ± 单位初值 → VSolution 自动；s[t] 取 VMeasure 2 s sigma=0
  let out3 = t_run_lines([
    "s = nsolve[(2 m/s^2)*t^2==8 m,{t,1 +/- 0.01 s}]",
    "s[t]",
  ])
  if out3.errors.length() > 0 { abort("nsolve ±初值失败: " + out3.errors[0].message) }
  let ns = r2c_expect_solution(out3.results[0].value)
  assert_eq(ns.kind, "nsolve")
  assert_true(ns.message.contains("中心值"))
  let (nc, nsigma, nu) = m_display(match out3.results[1].value { VMeasure(m) => m; _ => abort("s[t] ±") })
  assert_true(r2c_close(nc, 2.0, 1.0e-8))
  assert_true(nsigma == 0.0)
  assert_eq(nu, "s")
}

test "E2E2 math/domain/dimension error paths via run_cells" {
  let e1 = e2e_err("ln[2 m]")
  assert_eq(e1.code, "dimension")
  let e2 = e2e_err("asin[2]")
  assert_eq(e2.code, "domain")
  let e3 = e2e_err("tan[pi/2]")
  assert_eq(e3.code, "domain")
  let e4 = e2e_err("abs[0 +/- 0.1]")
  assert_eq(e4.code, "domain")
  let e5 = e2e_err("min[{1 m, 2 s}]")
  assert_eq(e5.code, "dimension")
  let e6 = e2e_err("solve[{x^2==4},{x,y}]")
  assert_eq(e6.code, "solve")
  assert_true(e6.message.contains("nsolve"))
  let c7 = r2c_expect_solution(e2e_ok("nsolve[cos[x]==x,{x,0.7},{1e-8,0}]"))
  assert_eq(c7.kind, "canceled")
  // sqrt 旧错误码
  let e8 = e2e_err("sqrt[0-1]")
  assert_eq(e8.code, "domain")
  // 未定义变量
  let e9 = e2e_err("nsolve[cos[x]==y,{x,0.7}]")
  assert_eq(e9.code, "undefined")
}
``` 
