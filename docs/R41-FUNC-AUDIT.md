# Cairn-Measure R4.1 函数对象、捕获语义与定义域系统审计

本文记录 R4.1 审计基线、R4.0 遗留缺口、实际实现范围与仍未支持项。实现、测试和性能
证据分别见 `docs/R41-FUNC-DESIGN.md`、`docs/R41-FUNC-ACCEPTANCE.md` 与
`docs/R41-FUNC-PERFORMANCE.md`。

## 0. 审计基线与范围

- 审计时 HEAD：`47b2a0478b12745141fb8ff45ac737182fbb26a1`。R4.0 的数据对象实现、
  文档、测试与示例已包含在该提交历史中；`docs/R40-DATA-*.md` 记录的起始基线
  `6ff534d4ac1f1298c3fba634b81f5cb661dd377c` 是 R4.0 开始时的提交，不是本次 R4.1
  的工作区基线。
- R4.1 在未提交工作区完成：19 个已跟踪文件被修改（`git diff --stat` 为
  `1127 insertions(+), 133 deletions(-)`），新增 `src/core/lang/r41_func.mbt`、
  `src/core/lang/r41_invoke.mbt`、`src/core/lang/r41_wbtest.mbt`、
  `tests/acceptance/r41.mjs`、`examples/r41-functions.cmeasure`、
  `bench/r41/`、`scripts/bench-r41.mjs`。`src/web/js/kernel.js` 被 `.gitignore`
  忽略，是本地构建产物，不进入提交。
- 审计时工作区还存在并行工作的未跟踪项：`native-ui/`、`devlog/ui-native/`、
  `tests/acceptance/native-ui.mjs`、`docs/MoonBit365-R4.md`、
  `docs/UI-NATIVE-PROGRESS.md`。本阶段没有修改、暂存、回滚或提交这些路径。
- `LICENSE` 未修改（`git diff --name-only -- LICENSE` 为空）；没有执行提交、推送、
  stash、reset 或清理工作区。
- 实现约束：不建立第二套解释器；复用 `Value`、`Measure`、`Ctx`、AST/lexer/parser/
  interpreter、`Diagnostic`、既有数值原语与协议。未实现 `&` 引用、隐式偏应用/柯里化、
  Procedure、VM/JIT、跨求值缓存、多语句控制流、通用符号系统与自动微分。旧的写回公式
  保留为独立兼容入口，不包装成纯 `Func`。
- 所有实现使用 MoonBit，保持 native 与 JS 双后端；协议响应要求逐字节一致。

## 1. 审计对象与复用关系

| 模块/文件 | 原有职责 | R4.1 复用与扩展 |
|---|---|---|
| `src/core/lang/types.mbt` | `Value`、`RunOutcome`、`Diagnostic` | 追加 `CallableId`、`Value::VCallable(CallableId)`、`RunOutcome.warnings`；其余分支与诊断结构不变 |
| `src/core/lang/ast.mbt` | `Expr`/`Stmt`/`FormulaDef` | 追加 `TypeDesc`、`BoundDecl`、`RangeDecl`、`ParamDecl`、`FuncDecl`，`Stmt::SDef` 携带 `FuncDecl`；旧 `FormulaDef` 保留 |
| `src/core/lang/lexer.mbt` | 词法分析 | 追加 `TDollar`（`$`）与 `TSemicolon`（`;`） |
| `src/core/lang/parser.mbt` | AST 解析 | 零参数定义、参数类型/单位/区间/谓词/sigma、联合定义域、`$` 捕获、`in` 成员与区间字面量；旧公式解析兼容 |
| `src/core/lang/interp.mbt` | 求值与 `Ctx` | `Ctx` 增加每次 run 独立的 `callables`/`call_ids`/`pure_depth`；`SDef` 表达式体进入 `r41_define_func`；变量解析加入捕获/调用帧；`eval_call` 统一分派 `__capture__`/`__in__`/`__in_interval__` 与实际绑定值 |
| `src/core/lang/r41_func.mbt` | 新增 | 函数对象存储、定义期纯性审查、捕获转换、自由变量分析、参数约束计划、静态端点规范化、警告聚合 |
| `src/core/lang/r41_invoke.mbt` | 新增 | 调用/索引统一分派、实参求值与绑定、类型/量纲/区间/谓词/联合定义域检查、边界警告、递归保护、内省、`in` 成员判断 |
| `src/core/lang/r40_introspect.mbt` | 数据内省 | `kind` 对 `VCallable` 返回 `"func"`；`callable/arity/params` 在 `r41_invoke.mbt` 中实现 |
| `src/core/lang/math_eval.mbt` | 数学原语 | 抽出 `r2c_minmax_from_items`，新增 `r2c_math_apply_values`；内置函数值调用复用原实现 |
| `src/core/lang/arrays.mbt` | 索引/切片 | `EIndex` 支持 `VCallable` 与 `VSolution`；`SDef` 模式适配 |
| `src/core/lang/serialize.mbt` | 协议序列化 | `VCallable` 只输出公开 `kind="formula"` 与签名，不暴露 generation/slot/AST |
| `src/core/lang/protocol.mbt` | 协议入口 | run 成功且存在警告时附加可选 `"warnings"` 数组（Diagnostic JSON） |
| `src/core/lang/fitnl.mbt`、`tables.mbt`、`latex.mbt`、`labels.mbt` | 拟合/表格/排版/状态 | 适配 `VCallable`/`SDef`；`R21RunState` 保存本次 run 警告；拟合模型首参可接受 `VCallable` 并转换为 legacy 定义 |
| `src/core/numeric/units.mbt` | 单位注册与换算 | 追加 `*_ext` 查找/量纲/倍率接口，语言层支持 `km/h` 等扩展单位；历史 `is_known_unit("km")==false` 等 API 保持不变 |
| `src/core/numeric/measure.mbt` | 测量量/误差传播 | 新增 `measure_make_ext`；显示、来源、加减、sqrt/三角/无量纲检查、换算、规范化改用 `*_ext`；`Measure` 字段与 R4.0 状态/来源语义保持 |
| `src/core/lang/reexports_numeric.mbt` | 数值重导出 | 透传 `*_ext` 函数 |

## 2. R4.0 基线缺口与 R4.1 处理

| 编号 | R4.0 基线状态 | R4.1 处理 | 结论 |
|---|---|---|---|
| 1 | 函数仅以公式表 `ctx.formulas`/`FormulaDef` 与公开签名 `VFormula` 存在；函数不能作为值保存、传参或从容器取出后调用 | 每次 run 建立独立 `R41FuncStore`，定义返回 `VCallable(CallableId)`；别名/高阶/List/Dict/返回值均保存句柄 | 已实现 |
| 2 | 没有词法冻结语义；公式体内自由名随环境解析，无法明确区分静态捕获与动态依赖 | `$expr` 在定义期求值一次并存入 `captures`；普通自由名进入 `dynamic_names`，调用开始建立轻量调用帧快照 | 已实现；与 R4.0 公式的延迟名字解析兼容 |
| 3 | 参数只有名字，无类型、单位、定义域约束 | 参数声明类型、`Measure[单位]`、区间（开闭/无穷/动态端点）、Bool 谓词、`@ kσ`、`; joint`；定义期生成 `R41ParamPlan` 并预计算量纲/倍率/静态端点 | 已实现 |
| 4 | 旧写回公式允许函数体内赋值，并直接修改调用方环境；没有纯性限制 | 表达式体函数建立纯 `Func`；静态审查拒绝 `label`/`fitnl`/`.clear` 等副作用入口；带回写体的定义保留旧分支且拒绝约束；纯函数不能调用旧回写公式 | 已实现；旧入口保留 |
| 5 | 递归/环依赖只有旧的深度限制，未按函数对象身份检测 | 调用栈记录 `CallableId(generation,slot)`，按身份检测直接/间接/别名递归，保留深度上限 64 与路径诊断 | 已实现 |
| 6 | `CallableId` 只存在于 R4.0 设计文档，尚未落地 | 落地 `CallableId` 与 `R41FuncDef`、`R41ParamPlan`、`R41BoundPlan/R41RangePlan`；跨 run generation 或失效槽位给出 `params`/`undefined` 诊断 | 已实现 |
| 7 | 缺少 `in` 布尔成员语义；`in` 只用于迭代/绘图绑定 | 语法上下文区分弱绑定（赋值右侧范围/集合）与强绑定（`each`/`plot`/第三参 `scatter`）；区间字面量走 `__in_interval__`，其他 `__in__`；支持 List/Seq 值相等、Dict 键、区间、Bool 谓词 | 已实现 |
| 8 | 语言层单位集合不含 `km`/`h` 等扩展单位 | 通过 `b_r41_unit_defs` 与 `*_ext` API 扩展语言层；保留历史 numeric API 行为避免破坏既有测试 | 已实现；历史 API 有意不变 |
| 9 | 无警告通道；协议仅 `ok/results/errors/labels` | `RunOutcome.warnings` 汇总边界警告，协议仅在非空时输出 `"warnings"`；同函数/参数/位置/原因聚合计数 | 已实现 |
| 10 | 内省只有数据对象；`kind` 无函数 | `kind[f] == "func"`、`callable[f]`、`arity[f]`、`params[f]`；`params` 为只读描述数组，不含 generation/slot/AST/环境；`min/max` arity 为 -1 | 已实现 |
| 11 | 序列化公式签名仅覆盖 `VFormula`；若直接序列化句柄会泄露内部信息 | `VCallable` 序列化为 `kind="formula"` + 公开签名 `f[x]`，不包含 generation/slot/`$r41*` | 已实现；保留 `cli.mjs` 旧断言兼容 |
| 12 | `Measure` 的 `UncUnknown/Excluded/Invalid` 状态在区间判断中可能被误当作零不确定度 | 已知状态（Exact/Tracked）检查 `x±kσ` 触界并给警告；其他状态生成“不可检查”警告并原样保留状态 | 已实现 |
| 13 | 测量来源/相关性只在数据层验证，未验证函数传参、冻结、单位换算与函数内部新事件 | 复用既有来源表与 `m_` 传播；函数实参/捕获保留完整 `Measure`；同一对象多形参与拟合/运算保持同源；函数体内新测量字面量每次独立来源 | 已实现并由白盒/验收测试覆盖 |
| 14 | 参数单位带量纲区间与无量纲区间缺少明确拒绝规则 | 有量纲输入缺区间单位、端点量纲不一致、普通数传入有量纲区间、无量纲输入匹配有量纲区间均给明确 `dimension` 诊断，不猜测量纲 | 已实现 |
| 15 | 动态端点只在调用期求值，定义期缺少反向/空区间检查 | 静态端点定义期规范化并检查反向/NaN/空开区间；动态端点调用期重新检查反向/空区间 | 已实现 |

## 3. 复用边界与未实现项

### 3.1 已实现

- 一等函数对象、别名、同名重定义保留旧对象、高阶函数、函数作为 List/Dict 元素/返回值、
  连续调用 `id[a][2]`、零参数函数。
- `$` 定义期冻结表达式/函数对象/测量/List/Dict/区间端点；冻结表达式禁止引用当前形参。
- 普通自由变量的调用期动态绑定；调用者局部变量不污染被调函数，动态依赖使用调用入口快照。
- 参数类型（`Any/Int/Real/Number/Bool/String/Measure/List/Dict/Table/Chart/Func`）、
  量纲兼容、显式区间、动态区间、Bool 谓词、联合定义域、`in` 成员判断。
- 不确定度边界警告与聚合、未知状态不可检查警告、来源与协方差传播。
- 纯性静态检查、递归/深度保护、跨代句柄失效、旧回写公式兼容入口、旧拟合/绘图/求解兼容。
- 内省 `kind/callable/arity/params`、序列化公开签名、协议 `warnings` 字段。

### 3.2 仅设计/兼容说明，未作为新功能实现

- `CallableId` 的 generation 失效仅覆盖“同一文档本次 run 内的代次”；没有跨求值的持久化
  函数对象存储，也没有依赖图缓存或 `BindingVersion` 细化失效规则。当前动态依赖按调用入口
  读取 `ctx.env` 快照，不跟踪任意中间写回对已捕获对象的引用。
- `VCallable` 的协议序列化 `kind` 保持 `"formula"`（为了保持 CLI 既有 `kind === "formula"`
  与 `signature` 断言），而表达式内省 `kind[f]` 返回 `"func"`；这是显式的兼容选择，不是
  遗漏。
- 旧回写公式保持独立兼容入口，不能作为纯 `Func` 值调用；纯函数内调用旧回写公式会被拒绝。
- 同一来源的相关性只在同一 `Measure` 对象被复用/同源运算时成立；没有引入全局协方差矩阵或
  跨文档来源合并。

### 3.3 明确不支持

- `&` 引用、隐式偏应用/柯里化、Procedure、运算符重载、用户自定义底层数据类型。
- 完整多语句控制流（`if/map/filter/fold` 等非本次范围）、VM/JIT、跨求值/跨文档缓存。
- 通用符号系统、自动微分作为函数系统组成、任意阶/任意维定义域求解。
- `km/h` 等扩展单位仅在语言层 `*_ext` 路径生效；不会改变历史 numeric API 的已知单位集合。
- 无“保证所有不确定性来源无遗漏”的外部语义；`Unknown/Excluded/Invalid` 不会被转换为
  具体 sigma，只在区间检查中作为不可检查状态警告。
