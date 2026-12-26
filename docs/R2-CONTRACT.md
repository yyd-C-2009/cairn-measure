# Cairn Measure 第二轮 · 集成契约（主代理维护）

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

权威需求：[DSH-Cairn-Measure-R2.md](DSH-Cairn-Measure-R2.md)。首轮历史见
[archive/Cairn-Measure-v0.1.md](archive/Cairn-Measure-v0.1.md)。R2 与首轮冲突处按 R2；R2
未改动的旧行为、旧任务与旧测试必须继续成立。计算与语言核心继续使用 MoonBit；离线运行，
不得为了功能联网或引入运行时依赖。

## 1. 公共接口已冻结（lead 提交）

- 共享文件：`src/core/value.mbt`、`ast.mbt`、`diag.mbt` 由 lead 统一维护。子代理默认只读；
  A 可在 `ast.mbt` **追加**节点并在 parser/latex/interp 中处理，不得删改既有字段/语义。
- 扩展 `Value`：`VBool`、`VMissing`、`VArray(ArrayData)`、`VIter(IterState)`、
  `VTable(TableData)`、`VChart(ChartData)`、`VSolution(SolutionData)`、`VVar(VarInfo)`。
- `DisplayState` 四态固定为 `DSValid/DSMissing/DSUnselected/DSHidden`，协议名由
  `display_state_key` 给出：`valid/missing/unselected/hidden`。Hidden 只影响显示；有值的
  hidden 单元格仍保留 `value`，计算与行键不得丢失。
- 扩展 AST：`EBool, EMissing, ECompare, ENot, EIter, EArray, EIndex, EProperty, ETable`；
  语句追加 `SDecl(name, units?, span)`。`EEq` 保留给 solve 的方程参数；
  `ECompare(operands, ops, span)` 是条件比较链（含 `==` 条件相等）。
- owner 自己的扩展类型只能由 owner 修改：
  - B：`r2_array_types.mbt`（`ArrayData/IterState`）
  - C：`r2_solution_types.mbt`（`SolutionData/SolutionVar`）
  - D：`r2_table_types.mbt`（`TableNode/TableData/ChartData/...`）
  如需新增字段，只能追加，并由 owner 同步自己模块的全部构造处。
- 已有 `Value` 的构造/JSON 形状不改；`VSeq` 仍表示第一轮序列。新数组用 `VArray`，其
  `value_kind` 为 `"sequence"` 以兼容旧 UI，JSON 至少含 `items,length,shape,rowKeys`。
- 诊断字段不删不改名，列仍为 Unicode 码点、1 起、左闭右开。新诊断先用既有 8 个 code；
  无法归类时用 `domain/params/syntax/solve`，不要发明第五种必需字段。

## 2. 解释器扩展钩子（签名冻结，owner 实现；A 只调用/接线）

```moonbit
// B — src/core/r2_arrays.mbt
fn r2_eval_array(ctx, items:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_iter(ctx, name:String, collection:Expr, span, scope) -> Result[Value,Diagnostic]
fn r2_eval_name_index(ctx, name:String, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_index(ctx, base:Expr, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_property(ctx, base:Expr, property:String, span, scope) -> Result[Value,Diagnostic]
fn r2_eval_each_iter(ctx, body:Expr, iter:Value, span, scope) -> Result[Value,Diagnostic]

// C — src/core/r2_numeric.mbt
fn r2_eval_math(ctx, fname:String, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_dispatch_solve(ctx, fname:String, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]

// D — src/core/r2_tables.mbt
fn r2_eval_table(ctx, node:TableNode, span, scope) -> Result[Value,Diagnostic]
fn r2_eval_scatter(ctx, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
```

钩子由 A 在 `interp.mbt` 已接好；owner 不需要编辑 `interp.mbt`。如果确有缺口，在完成报告
里说明，由 lead 做跨模块接线。新增辅助函数自由；不要改钩子名/参数。

## 3. 文件所有权与提交

每个子代理从 lead 的公共接口提交建立独立 worktree（`.r2-worktrees/<代号>`）和分支
`r2/<代号>-<主题>`；不得修改其它 worktree/主工作树。完成并跑通后，只 `git add` 自己名下
文件并提交到自己的分支（保留父提交，不 squash、不 amend 旧提交、不 push/发布）。最终报告：
分支名、commit hash、原样测试摘要、完成项、未完成边界、跨模块接线需求。主代理负责合并到
`main`、跨模块测试和后续修补。

| 代号 | 分支 | 所有权（本 worktree 相对路径） | 主要任务 |
|---|---|---|---|
| A | `r2/a-language` | `src/core/{lexer,parser,interp,latex,ast}.mbt`, `tests_r2_lang.mbt`, `devlog/R2-A.md` | R2 §1、§2、§3 的预声明；分词/单位消歧/隐式乘法/布尔/比较链/绝对值/自动续行所需的语法与诊断 |
| B | `r2/b-arrays` | `src/core/r2_{arrays,array_types}.mbt`, `tests_r2_arrays.mbt`, `devlog/R2-B.md` | R2 §4：数列、数组、索引、属性、迭代器、行键、筛选、拼接、清空与撤销所需核心语义 |
| C | `r2/c-numeric` | `src/core/r2_numeric.mbt`, `src/core/solver.mbt`, `src/core/a_math.mbt`, `src/core/measure.mbt`（只追加）， `tests_r2_numeric.mbt`, `devlog/R2-C.md` | R2 §1/§2 数学函数与量纲、§5 三类求解/nsolve；保持旧多项式 solve |
| D | `r2/d-table-chart` | `src/core/r2_{tables,table_types}.mbt`, `src/core/builtin.mbt`, `src/core/protocol.mbt`, `tests_r2_tables.mbt`, `web/js/{r2-table,r2-scatter}.mjs`, `web/r2.*` 可选, `web/js/page.mjs`（仅表格/散点相关）, `web/index.html`, `web/css/*`, `devlog/R2-D.md` | R2 §6 表格环境、三/四态与隐藏、LaTeX；§7 两种散点；协议/前端可重放 |
| E | `r2/e-interactions` | `web/js/{page,completion,store,worker}.mjs`, `web/index.html`, `web/css/*`, `web/js/r2-*.mjs`, 新 `tests/r2-ui-*.mjs/cjs`, `tests_r2_interaction.*`, `devlog/R2-E.md` | R2 §3 注释/F1/补全/Ctrl+D/详情按钮；旧任务/新设置持久化；键盘鼠标与回归；整合 D 的界面模块 |

D/E 共享前端文件但串行合入：E 从包含 D 成果的最新 main 建 worktree。D 先完成并合入。
A 的旧文件权限最大，只做语言/解释器集成；不要顺手改数值算法（C）或阵列语义（B）。

## 4. 各模块验收重点（都必须有可重放测试）

### A
- 原串 `x^5 4 x^4 x`：先记录旧错误于 devlog；修后 `x=2` 得 4096；未定义 x 报未定义或方程保留未知。
- 相邻因子隐式乘法、空格不结束语句；幂右结合高于乘法；显隐乘除同级左结合；
  相邻数值字面量不拼接，报缺运算符；`4 x` 不被当单位。
- 单位只完整匹配注册表且位于合法后缀；`2 m` 仍米，`2*m` 是变量，`2 m^2` 面积，
  `2 @m` 显式米；变量/单位同名预览解释数据（至少核心分析接口或结构化 JSON 元数据）。
- true/false 及 and/or/xor/not/&&/||/!/==/!= 优先级、短路（用未定义分支验证不会求值）、
  比较链全升/全降/穿插 == 的重复求值次数；拒绝转向并定位。`!=` 仅独立二元。
- `abs[x]`、`||x||` 与逻辑 `||` 消歧、`l|| r||` 示例全部为测试；防指数回溯。
- 数学调用转给 C 的钩子；新保留名禁止用作变量/形参/公式/迭代名；index/origin 不受影响。
- `var x`/`var d @m` 预声明：未赋值非零、持续约束后赋值、可换算不可改量纲；在 Ctx 中维护声明。
- 新增语法 LaTeX 至少不崩；旧测试全绿。`tests_r2_lang.mbt` 放 A 的新测试，更新 devlog/R2-A.md。

### B
- `{...}` 列/矩形数组、shape 长度元数据、不齐行具体行诊断；`_` 缺测保留位置。
- 1 起索引；整位置/多下标/子数组/越界；区间选取；按条件筛选保留原顺序与 row_keys，
  缺测不参与；解构行 `{u,v,w}` 与命名谓词 `small[x_]`。
- `.len/.shape/.clear`；clear 后可撤销（至少 clear 记录原型与旧的副本不受影响）、保留类型单位尾形状；
  数组 `+` 第一轴拼接、单位换算与源保留；数组标量广播；旧 VSeq 逐项规则不变。
- `i in collection`、范围与数组成员迭代、局部绑定不泄漏、可复用；each 三参数旧形式仍兼容。
- 注意 R2 的 `{1 m}+{20 cm}` 得 `{1 m,0.2 m}` 是数组拼接，不是旧 VSeq 逐项相加。
- 修复现有 each/索引钩子只经 B 文件；tests 可先单元直测，待 A 合入后补 run_cells 回归。

### C
- min/max/abs/ln/exp/e/sin/cos/tan/asin/acos/atan；量纲/定义域；一阶传播及并列/不可导诊断；
  `e^x` 不破坏 `1e-3`（词法由 A）。旧 sqrt/三角数值保持。
- solve 多项式旧行为不变；新 `solve[{eqs},{vars}]` 精确结构识别：唯一解、欠定并自由变量、
  无解、秩/尺度容差/病态；不得显式求逆；不得把最小二乘近似报精确。单变量唯一返回标量。
- nsolve 单/多变量、超越、纯公式、耦合；阻尼 Newton/信赖域等；初值/容差/迭代上限/取消入口；
  默认相对+归一化绝对 1e-8、100 迭代；逐式残差、迭代数、状态；实根 `x^2+1==0` 不伪报根。
- 所有求解入口先符号量纲，再由声明/参数/方程推断未知量；d==3 s 迭代前诊断；测量初值按中心值；
  不伪造不确定度。归一化逐变量/逐残差选尺度，结果还原并原式代回。
- 解结构 `SolutionData`：`s=solve[...]` 后 `s[x]` 由 A/B 接线；后端需保证 vars 带 name/value/unit/state。
- 多项式/数值算法离线自实现；可读 NumPy/SciPy/SymPy 文档但不得运行依赖或联网。

### D
- parser/interp 接线后 table 例子：12 行；x[n]<100 为假的行第 12 行状态 unselected 且保留原值；
  y 第4行 missing，第5行仍5；隐藏 n 仍有12行；短列/显式缺测/筛空按原 row key 对齐，不压缩。
- 拼错变量/除零/量纲/约束非 Bool/无法对齐独立遍历必须定位行列，不吞错。
- 四态 + 每列 hidden 独立；显示开关存 doc settings；计算依赖隐藏列仍工作。
- LaTeX 输出自动表头/单位/精度/对齐/转义，隐藏列不出，missing/unselected 为空但仍保留行和等量 `&`。
- scatter 两模式（手动点坐标编辑/拖动可用 UI 状态，公式模式按 key 成对求值）：示例 11/10/4 点；
  跳过计数原因、单位/来源/范围/标题/导出 SVG/PNG、源修改刷新、持久化 formula/source/points/view。
- `scatter[{ {1,2}, ... }]` 初始化；横纵不同量纲允许，同轴不兼容报错。
- 新 `value_kind` 与 JSON 起码 page 能展示；表格格式化/导出 API 要文档化供 E 接线。
- 可与 E 共享前端，但 D 只做表/图与必要接线；E 随后接管交互整体回归。

### E
- `#` 行尾/独立行注释、紧邻定义上方连续注释绑定（空行断）；F1 当前作用域注释/签名/值/未赋值/
  量纲/形状/定义位置；悬停优先；Esc 关且焦点不丢；内置用法/类型。
- 前缀/上下文补全（变量/预声明/公式/数组索引/属性/合法单位），避免未来行；接受不覆盖已输表达式，
  IME 确认不拦截，Tab/点击接受/Esc 取消；Ctrl+D 当前行详情打开或聚焦，仅工作区内拦截。
- 一键收起全部详情始终可达，不清计算结果/图表/草稿；旧任务重开、新字段持久化与旧 schema 兼容。
- 真实 Chrome 键盘鼠标路径 + Node 可重放断言，F1、Ctrl+D、取消、详情收起、旧任务迁移。

## 5. 构建/验证基线（工作树根目录）

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check
moon test --target-dir target/r2-<你的代号>
node scripts\build-kernel.mjs          # 修改核心后，构建 web/js/kernel.js（818KB+）
node tests\acceptance\lead-acceptance.mjs
node tests\e2e\e2e-run-all.mjs
```

每个 worktree 用自己的 target 目录，避免并行锁冲突。首轮 75 个 MoonBit 测试 + lead-acceptance 48
+ e2e-run 37 + e2e-store 23 是回归底线（允许因正向扩展增加断言，不允许删断言凑绿）。
浏览器脚本需要本机 Playwright + Chrome；找不到时如实记未运行，不得写已通过。

## 6. 演示与报告

主代理集成后负责 `examples/r2-demo.cmeasure`（或等价演示任务），包含测量、方程组、缺测表格、
淡化输出、两种绘图模式；README/ACCEPTANCE-R2 记录启动/退出、最短试用路径、各模块提交、实际
命令结果、已知边界和逐条验收状态（已通过/失败/未运行）。子代理不要抢跑最终发布/推送/报名。
