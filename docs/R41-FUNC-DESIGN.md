# Cairn-Measure R4.1 函数对象、捕获语义与定义域系统设计

本文描述 R4.1 实际落地的设计：对象布局、定义期与调用期流程、捕获/动态绑定语义、
约束系统、测量来源与相关性、内省/协议以及成本模型。明确区分已实现、仅设计说明与不支持，
未把计划中的机制写成已完成。

## 1. 设计目标与不变量

- 在既有 R4.0 数据对象和单一解释器上增加一等函数对象；不建立第二套解释器，不重写数值
  传播算法。
- 定义只创建不可变函数对象并返回句柄；调用不解析源码、不扫描 AST、不复制整个文档环境。
- 每次文档求值（`run`）拥有独立函数表与代次；句柄不跨代次泄漏，序列化不暴露内部槽号。
- 纯函数没有外部写入或原地修改；旧回写公式保留独立兼容入口，不伪装成纯 `Func`。
- 所有诊断复用既有 `Diagnostic` 与 8 个错误码（`syntax/undefined/params/dimension/domain/
  limit/solve/file`）；非致命区间不确定度信息通过 `warnings` 通道返回。

## 2. 语法与解析

### 2.1 函数定义

- 纯函数：`name[p1, p2, ...] := <表达式>`，表达式体建立 `Func`。
- 零参数函数：`name[] := <表达式>`（定义与调用均允许空参数表）。
- 旧回写公式：`name[x] := <语句>`（函数体内含赋值等语句）仍走旧 `FormulaDef` 分支，
  不建立 `VCallable`，不能作为值调用；若带类型/区间/谓词等约束声明则拒绝。
- 定义与调用共享 `[..]` 后缀；调用参数可为空；参数以逗号分隔；参数表末尾可用 `; joint`
  声明联合定义域。

### 2.2 参数声明

参数声明由以下可选部分按顺序组成（见 `ParamDecl`）：

```text
name
name : Type
name : Measure[unit]
name in [a, b] | in (a, b] | in [a, +inf) | ...
name in <Bool 谓词表达式>
name @ kσ | name @ k sigma
name ; <联合定义域表达式>        (在参数表末尾)
```

- 类型 `Type` ∈ `Any | Int | Real | Number | Bool | String | Measure | List | Dict | Table |
  Chart | Func`（大小写不敏感）。`Measure` 后必须跟 `[unit]` 才带量纲约束。
- 区间端点 `BoundDecl`：普通表达式或 `±inf`/`∞`（`[`, `]`, `(`, `)` 决定开闭）。
  下界不能用 `+inf`，上界不能用 `-inf`；反向/NaN/空开区间在定义期或调用期诊断。
- `@ kσ` / `@ k sigma`：`k` 必须是非负有限数（缺省为 `1`），仅用于不确定度边界警告。
- 参数 `in <Pred>` 是任意 Bool 谓词表达式；`in [a,b]` 是显式区间声明（通过括号/逗号判定）。

### 2.3 `$` 冻结与优先级

- `$` 是一元前缀，解析为内部 `ECall("__capture__", [inner], span)`。
- `$f[x]` 解析为 `ECall` 的后续后缀作用于整个捕获表达式，即 `($f)[x]`；
  `$(f[x])` 先捕获括号内表达式，在定义期立即求值并冻结结果。
- 捕获只允许出现在函数定义体内；`$expr` 在定义期求值一次并存入 `captures`，
  若 `expr` 引用当前函数的形参（尚未绑定）则立即报 `params`。

### 2.4 `in` 的两种语义与上下文

`in` 既用于迭代绑定也用于布尔成员判断，解析器按上下文区分：

- 赋值右侧的 `in` 为弱绑定：只有当左值是裸变量名且右侧明显是范围/集合字面量
  （`ERange`/`EArray`）时才作为迭代器；否则作为成员判断。
- `each[.., i in coll]`、`plot[.., t in coll]` 与 `scatter[.., .., i in coll]` 的对应位置
  为强绑定：即使右侧不是范围/集合也按迭代器解析。
- 区间字面量成员判断 `x in [a,b]` / `(a,b)` 编译为 `__in_interval__`（携带开闭标志），
  其余 `A in B` 编译为 `__in__`。

运行时 `in` 语义（`r41_membership_bool`）：

| 右侧 `B` | 语义 |
|---|---|
| `List`/`Seq` (`VArray`/`VSeq`) | 逐元素比较（数值/测量沿用既有相等比较；缺测不等） |
| `Dict` | 左值必须是字符串键；判断键是否存在 |
| `VCallable`/`VFormula` | 作为一元谓词调用，返回必须是 `Bool`；谓词内部错误原样传播 |
| 区间 | 按开闭端点与量纲规则判断（`r41_eval_in_interval`） |
| 其他 | 报 `params` |

## 3. 对象布局

### 3.1 `Value` 与 `CallableId`

```text
Value::VCallable(CallableId)

CallableId {
  generation : Int32   // 本次文档求值代次；0 表示内置纯函数
  slot       : Int32   // 本次求值内函数表槽号；内置函数为数学操作表下标
  name       : String
  params     : Array[String]
}
```

`CallableId` 是公开值的一部分，但名称/参数列表仅用于展示与签名，不包含 AST、环境或
指针；协议序列化只输出 `kind/formula` 与 `f[x]` 形式签名，不输出 generation/slot。

### 3.2 运行期函数表

```text
R41FuncStore {
  generation : Int32
  entries    : Map[Int32, R41FuncDef]
  state      : Array[Int32]     // state[0] 为下一个槽号
}
```

- 每次 `run_cells*` 创建新的 `R41FuncStore`；进程内单调递增的代次计数器只用于失效判定，
  不进入协议与序列化。
- 定义函数从 `state[0]` 分配槽号并写入 `entries`；同名重定义创建新槽，旧别名仍指向旧槽，
  旧定义不可变。
- 内置纯数学函数以 `generation=0`、`slot=math_op_table 下标` 表示，可作值传递并复用
  `r2c_math_apply`/`r2c_minmax_from_items`。

### 3.3 `R41FuncDef` 与参数计划

```text
R41FuncDef {
  id            : CallableId
  name          : String
  def_cell      : String
  params        : Array[R41ParamPlan]
  body          : Expr              // 已完成捕获转换的表达式
  joint         : Expr?             // 联合定义域
  captures      : Array[Value]      // 定义期冻结值（按槽号 $r41c$<i> 引用）
  dynamic_names : Array[String]     // 自由变量/调用名（排除形参、捕获槽、内置数学名等）
  def_span      : Span
  legacy        : FormulaDef        // 兼容旧公式表/拟合/绘图/求解路径
}

R41ParamPlan {
  name          : String
  type_desc     : TypeDesc
  unit_atoms    : Array[UnitAtom]
  has_unit      : Bool
  unit_dim_key  : String            // 预计算量纲指纹
  unit_factor   : Double            // 预计算倍率
  unit_text     : String
  range         : R41RangePlan?
  pred          : Expr?
  sigma_k       : Double            // 默认 1.0
  sigma_given   : Bool
  span          : Span
  raw           : String
  fast          : Bool              // Any 且无单位/区间/谓词
}

R41RangePlan {
  lo : R41BoundPlan
  hi : R41BoundPlan
  lo_open : Bool
  hi_open : Bool
  sigma_k : Double
  span : Span
  raw : String
}

R41BoundPlan =
  R41BS(Double, String)   // 静态规范值 + 量纲指纹
| R41BD(Expr, Span)       // 调用期动态表达式
| R41BNegInf
| R41BPosInf
```

- 参数计划在定义期一次性完成类型名、单位 `unit_dim_key_ext`/`unit_factor_ext`、量纲指纹、
  倍率与静态端点规范化；调用期不再解析单位字符串。
- 静态端点判定（`r41_expr_precomputable`）：字面量、捕获槽 `$r41c$<i>`、括号/负号、
  四则与幂、以及非 `min/max` 的数学函数组合；求值时只带捕获槽作用域并受 `pure_depth`
  保护。其余端点（依赖文档变量）保存为 `R41BD`，每次调用求值。
- `fast` 参数路径跳过区间/谓词表达式检查（仍执行类型匹配）。

## 4. 定义期流程

`r41_define_func` 对表达式体函数执行：

1. 纯性静态审查：遍历函数体、联合定义域、各参数谓词与区间端点，拒绝 `label`、`fitnl`
   与 `.clear` 等副作用入口，报 `params`。
2. 捕获转换：`r41_transform_expr` 将所有 `__capture__` 在定义期求值一次（禁止引用形参），
   把结果放入 `captures`，原位置替换为 `EVar("$r41c$<i>")`；随后处理所有子表达式、
   谓词、联合定义域与区间端点。
3. 动态依赖分析：同一遍历收集除形参、捕获槽、内置数学名、`pi/e`、`__*` 之外的自由变量
   与调用名到 `dynamic_names`（去重）。
4. 参数计划与静态区间：计算单位指纹/倍率；静态端点转换为规范值并检查两端量纲一致、
   非有限、反向、空开区间；动态端点保留表达式。
5. 建立 `R41FuncDef`、分配槽号、写入 store；同时写入兼容 `legacy` 公式并同步
   `ctx.formulas[name]` 与 `ctx.env[name] = VCallable(id)`，返回句柄。定义期不执行函数体。

## 5. 调用期流程与分派

统一入口 `r41_dispatch_call_value` 按已解析的被调用值实际类型分派：

| 值 | 分派 |
|---|---|
| `VCallable(CallableId)` | 函数调用（内置 `generation=0` 或用户函数） |
| `VArray` / `VIter` / `VDict` / `VMissing` | 既有索引语义 `r2_index_value` |
| `VSolution` | 既有解分量索引 `r2_solution_index` |
| `VFormula` | 旧公式兼容路径 `call_formula` |
| `VVar` | 已声明未赋值，报 `undefined` |
| 其他 | 报 `params`（不是可调用对象） |

用户函数调用的顺序（`r41_invoke_callable_exprs` → `r41_invoke_user_values`）：

1. 解析被调用对象一次；检查元数（多/少参均 `params`）。
2. 从左到右对每个实参求值一次；函数实参位置的字符串字面量成为 `VString`，旧范围实参
   展开为序列以保持兼容。
3. 按 `CallableId` 查询定义（跨代次 `params`、失效槽位 `undefined`）。
4. 建立局部 `scope`：绑定形参槽与捕获槽 `$r41c$<i>`。
5. 若 `dynamic_names` 非空，建立调用帧快照：标记 `$r41d$ = true`，并从 `ctx.env` 复制
   每个动态名到 `scope["$r41d$<name>"]`（只复制依赖名，不复制整个文档环境）。
6. 按参数计划依次检查类型、量纲、区间（含中心值/不确定度警告）、谓词。
7. 检查联合定义域；返回非 `Bool` 报 `params`，`false` 报 `domain`；失败不执行函数体。
8. 执行函数体并把完整 `Value` 返回。
9. 调用结束（含错误路径）恢复 `ctx.depth`、`ctx.path`、`ctx.call_ids`、`ctx.pure_depth`。

递归保护按 `CallableId` 身份（generation+slot）检查 `ctx.call_ids`，直接、间接和别名递归
都在进入前报 `limit`，保留环路径；同时保留既有展开深度上限 64。

### 5.1 变量解析顺序

表达式变量查找顺序为：局部 `scope`（形参/捕获/调用帧标记）→ `ctx.indexes` → 调用帧快照
`$r41d$<name>` → `ctx.env` → `ctx.formulas` → 常量（`pi/e`/内置数学名）。因此：

- 普通自由名按调用入口的文档绑定值动态解析；调用者局部变量不会污染被调函数。
- `$` 冻结值只从捕获槽读取，不随定义后变量重定义或调用者局部同名变化。
- 纯函数/捕获/静态端点求值期间 `pure_depth > 0`；解析到带输出回写的旧公式时拒绝（报
  `params`），防止纯函数间接触发回写。

## 6. 捕获、动态绑定与作用域

### 6.1 冻结语义

- `$expr` 在定义期求值一次；之后变量重定义不影响冻结值。
- `$f` 冻结的是函数对象句柄，不递归冻结 `f` 内部仍为动态的自由名；重定义同名 `f` 后
  `$f` 仍调用旧定义，`f` 调用新定义。
- `$arr`/`$d` 冻结的是不可变 `Value` 引用，不深拷贝 List/Dict；捕获测量保留完整
  `Measure`（单位、sigma、来源、状态）。
- 冻结区间端点 `$R` 在定义期转换为静态端点；之后 `R` 改变不影响定义域。
- 捕获表达式引用当前形参直接报 `params`；`$f[x]` 与 `$(f[x])` 的优先级如 §2.3。

### 6.2 动态依赖

- 未加 `$` 的自由名与调用名进入 `dynamic_names`；调用入口从当前文档 `ctx.env` 生成轻量
  调用帧快照。函数在定义之后调用之前对同名变量的重绑定会被看到；在调用入口已缺失的名字
  不在快照中，继续沿解析链查找/报未定义。
- 动态依赖只观察调用入口快照，不读取调用者局部 `scope`；这保证调用者参数名不会改变
  被调函数语义。
- 当前实现没有依赖图、脏标记或 `BindingVersion`；每次调用开始按 `dynamic_names` 重新
  读取 `ctx.env`，以正确性优先，不做跨调用缓存。

## 7. 类型、量纲与定义域约束

### 7.1 类型

类型注释是运行时契约，不自动转换对象（`Int` 不满足 `Real`；`Real` 不满足 `Int`）：

| 类型 | 接受的值 |
|---|---|
| `Any` | 任意 `Value` |
| `Int` / `Real` | 仅 `VInt` / 仅 `VReal` |
| `Number` | `VInt`/`VReal`/`VMeasure` |
| `Bool` / `String` | `VBool` / `VString` |
| `Measure` | `VMeasure`（带 `[unit]` 时再检查量纲） |
| `List` | `VArray` 或 `VSeq` |
| `Dict` / `Table` / `Chart` | 对应对象 |
| `Func` | `VCallable` 或旧 `VFormula`（后者调用时仍按兼容入口拒绝） |

### 7.2 量纲

- `Measure[unit]` 在定义期用 `unit_dim_key_ext` 计算声明量纲指纹；调用期对 `VMeasure`
  参数用同一扩展接口计算实际量纲指纹，要求相等；同量纲不同显示单位允许通过，不修改实参
  显示单位与来源（如 `36 km/h` 通过 `Measure[m/s]` 并保留 `km/h` 显示）。
- 无量纲普通数传入有量纲参数报 `dimension`；有量纲输入缺少带量纲区间时明确拒绝而不猜测
  量纲；端点量纲互不一致、普通标量传入有量纲区间均报 `dimension`。
- 历史 numeric API 对 `km`/`h` 的规则不变；语言层通过 `b_r41_unit_defs` 与 `*_ext` 路径
  支持扩展单位。

### 7.3 区间

- 中心值必须满足开闭端点语义（`[`/`]` 包含，`(`/`)` 排除）；越界报 `domain`，且不执行
  函数体或谓词之后的步骤。
- 静态端点在定义期规范化与检查；动态端点在每次调用求值并检查量纲、有限性、反向与空区间。
- 有量纲参数：区间端点按参数声明单位或显式量纲换算到规范值；无量纲参数收到有量纲区间
  报 `dimension`。

### 7.4 谓词与联合定义域

- 参数谓词在形参绑定后求值；若结果是 `Bool` 直接用；若结果是函数对象/数组/序列/字典，
  通过 `r41_membership_bool` 做成员判断；其他类型报 `params`；`false` 报 `domain`，
  且谓词内部已有诊断原样传播，不吞成 `false`。
- 联合定义域表达式必须返回 `Bool`；否则报 `params`/`domain`，失败不执行函数体。

### 7.5 不确定度边界警告

- 边界合法性仅由中心值决定；中心值合法后，对 `UncExact/UncTracked` 计算
  `x - kσ <= L` 或 `x + kσ >= U`（缺省 `k=1`，来自 `@ kσ`）。触界产生警告（`code=domain`）
  但正常返回结果。
- 对 `UncUnknown/UncExcluded/UncInvalid` 不当作零不确定度：生成“不可检查”警告，保留原
  状态并返回结果。
- 警告包含函数名、形参名、中心值、不确定度、`k`、区间边界、区间单位和定义单元/行列；
  位置是函数定义位置，不是调用点。相同键（函数槽、参数、区间位置、原因）聚合计数，
  `r41_collect_warnings` 在消息追加“（共 N 次）”。

## 8. 测量来源、相关性与不确定度

- 函数参数传递保留 `Measure` 的规范中心值、sigma、单位、稀疏来源表与 `unc_state`；
  捕获 `$m` 与返回值同样完整保留，不做来源重建。
- 同一测量对象传给多个形参或在函数体内重复引用时，来源表在运算中按同源贡献代数合并，
  因而保持完全相关：`sq[x] := x^2; sq[3±0.1 m] = 9±0.6 m²` 且 `sq[x]-x*x = 0±0 m²`。
- 单位换算（如 `km/h` 与 `m/s`）保留来源身份，同源换算副本相减为 0，同源相加按协方差
  合并（例如两份 `36±0.1 km/h` 同源相加 sigma 为 `0.2 km/h`，规范值相应换算）。
- 函数体内每次新出现的测量字面量因源码节点/调用序号生成独立来源，不错误合并为同源。
- `Unknown/Excluded/Invalid` 状态在传参/捕获/返回中保留，不被边界检查改写。

## 9. 纯性、安全与内省

- 纯性静态审查拒绝 `label`、`fitnl`、`.clear` 及递归子表达式中的同类调用；旧回写公式
  不能作为纯 `Func` 调用，纯函数内不能引用带输出回写的旧公式。
- 递归检测按 `CallableId` 身份；`ctx.call_ids` 记录调用环，深度上限 64；错误诊断保留
  旧 `ctx.path` 格式。
- 每次 run 独立 store；跨 run 句柄因 generation 不同报 `params`，同代失效槽报
  `undefined`。没有全局函数缓存。
- 内省（`r41_try_func_introspect`）：
  - `kind[f]` 返回 `"func"`（`R40` 为 `VCallable` 追加）；
  - `callable[v]` 返回是否 `VCallable`；
  - `arity[f]` 返回参数个数，`min/max` 返回 `-1`（表示可变元数至少 1）；
  - `params[f]` 返回只读数组，每项为描述字典 `name/type/unit/range/predicate/sigma/
    constraint`；不包含 generation、slot、AST、环境或捕获值。
- 协议：仅在成功且 `outcome.warnings` 非空时输出 `"warnings"`（`Diagnostic` JSON 数组）；
  错误响应维持旧结构。
- 兼容：`VCallable` 序列化为 `kind="formula"` + 公开签名（保持 `cli.mjs` 断言），
  内部句柄不进入输出；`fitnl` 模型首参可接受 `VCallable` 并转换为 legacy 定义；`plot`
  采样、`solve` 内联公式、`ctx.formulas` 与 `ctx.env` 同步保持旧流程。

## 10. 成本模型

| 阶段 | 成本/分配 |
|---|---|
| 定义 | 一次 AST 纯性遍历 + 一次捕获/依赖变换；参数单位指纹/倍率、静态端点一次求值与规范化；分配定义与句柄。与函数体 AST 大小线性相关，一次性。 |
| 调用（快路径） | 查表 + 元数检查 + 实参求值 + 新 `scope` Map（形参/捕获槽）+ 函数体求值；`fast` 参数只做类型匹配，不再解析单位/扫描 AST。 |
| 调用（有约束） | 额外 O(参数数) 类型/量纲比较；静态区间仅数值比较；动态端点每次求值；谓词/联合定义域仅在有声明时求值。 |
| 动态依赖 | 每次调用复制 `dynamic_names` 对应的 `ctx.env` 值到局部快照，O(|dynamic_names|)；不复制文档环境，不跨调用缓存。 |
| 捕获/大容器 | `$` 在定义期一次求值，调用只是引用捕获槽；大 List/Dict 无深拷贝；调用参数传递引用。 |
| 递归/深度 | 每层调用检查 `call_ids`，O(当前深度)，深度上限 64。 |
| 警告 | 每次触界在本次 run 警告列表中线性查找/合并；通常警告数量很小；聚合后只输出一条带计数。 |

## 11. 明确边界

已实现范围见 §2–§9。仍不支持：`&` 引用、隐式偏应用/柯里化、Procedure、运算符重载、
用户底层数据类型、VM/JIT、跨求值缓存/依赖图、多语句控制流、通用符号系统与自动微分；
旧回写公式仅作独立兼容入口；扩展单位仅通过语言层 `*_ext` 路径生效。详见
`docs/R41-FUNC-AUDIT.md` §3 与 `docs/R41-FUNC-ACCEPTANCE.md`。
