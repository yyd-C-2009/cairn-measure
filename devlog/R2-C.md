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

## 2. 完成项（随实现更新）

（待实现完成后回填，绝不把未跑当通过）

## 3. 测试与命令

（待回填）

## 4. 与 A/B 接线、待集成端到端矩阵

（待回填）

## 5. 已知边界

（待回填）
