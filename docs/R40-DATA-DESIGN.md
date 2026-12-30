# Cairn-Measure R4.0 数据对象与运行时设计

本文记录 R4.0 阶段实际实现的数据对象体系、运行时基础设施与兼容边界。只实现数据对象及
必要的运行时基础，未实现完整一等函数、闭包、控制流、字节码虚拟机和新的拟合求解器；
`docs/MoonBit365-R4.md` 中后续阶段目标仅作为接口兼容约束。

## 1. 对象模型总览

用户语义对象与内部 `Value` 分支对应关系（不把整数强制转 Double，也不为普通标量分配空
Map/复杂对象）：

| 用户语义 | 内部表示 | 快速路径 / 说明 |
|---|---|---|
| Quantity | `VMeasure(Measure)` | 仅当需要单位、不确定度或附加元数据时使用；`VInt`/`VReal` 表示精确普通数 |
| List | `VArray(ArrayData)` / 旧 `VSeq(Array[Value])` | 复用现有数组/索引/切片/广播/缺测/行键/形状检查 |
| Dict | `VDict(DictData)` | 新对象，保序、键唯一、不可变、不引入循环引用 |
| Table | `VTable(TableData)` | 保持既有表格/数据集/掩码/排序/提取语义 |
| Chart | `VChart(ChartData)` | 保持散点/连续曲线/拟合元数据语义 |
| Function（预留） | 既有 `VFormula(FormulaSig)`、`VIter`、`VSolution`、`VRef`、`VVar` | 功能保留；后续 R4.1 可在 `CallableId` 句柄上扩展，不改变数据对象分支 |
| Bool / String / Missing | `VBool` / `VString` / `VMissing` | `VString` 为本阶段新增只读基础值；独立 `"..."` 表达式仍按旧行为报错以兼容旧测试（`EString` 仅在专用参数/字典值位置消费） |

### 1.1 Value 分支（`src/core/lang/types.mbt`）

```text
VInt(Int64) VReal(Double) VMeasure(Measure) VSeq(Array[Value]) VFormula(FormulaSig)
VBool(Bool) VMissing VArray(ArrayData) VIter(IterState) VTable(TableData)
VChart(ChartData) VSolution(SolutionData) VVar(VarInfo) VRef(RefHandle)
// R4.0 追加
VDict(DictData) VString(String)
```

`value_kind(v)` 作为协议与内省共用的公开类型名：`int/real/measure/sequence/dict/table/
scatter/bool/string/missing/formula/iterator/solution/declaration/ref`。`kind[x]` 直接返
回这些简短稳定名，不暴露 MoonBit 构造器名；`measure` 对应 Quantity，`sequence` 对应 List，
`scatter` 对应 Chart，保持与旧协议及 `docs/MoonBit365-R4.md` 的 `kind[z] == "measure"`
兼容。

### 1.2 Quantity（`Measure`，`src/core/numeric/measure.mbt`）

```text
Measure {
  center_canonical : Double          // 规范单位 (m, kg, s) 中心值
  sigma_canonical  : Double          // 合并来源后的合成标准不确定度
  unit             : Array[UnitAtom] // 显示单位组合
  sources          : Map[String, Double] // 稀疏来源贡献 c_k(规范单位)
  unc_state        : UncState        // R4.0 新增
  unc_reason       : String          // R4.0 新增
}
```

- 内部一律使用规范单位计算：`center_canonical`/`sigma_canonical`/`sources` 均为规范单位；
  显示层通过 `m_display` 按 `unit` 倍率换算。量纲不同（如 `1 m + 1 s`）报 `dimension`；
  同量纲不同显示单位（`1 m + 20 cm`）自动按规范值运算并保留左侧显示单位。
- `UncState`：`UncExact`（精确）、`UncTracked`（已知来源）、`UncUnknown`（存在不确定度
  但不可确定）、`UncExcluded`（对当前传播方法排除）、`UncInvalid`（传播无效，中心值可
  仍有效）。状态优先级 `Invalid > Unknown > Excluded > Tracked > Exact`；运算在
  `src/core/numeric/measure.mbt` 的 `b_state_pair/b_state_single` 中合并并保留原因。
  `sigma_canonical` 只在 Exact/Tracked 下视为完整可信；`unc/rel/cov/corr/sources` 对该
  两种以外状态给出明确 `domain` 诊断，不静默当作 0。
- 普通整数仍为 `VInt`：`2+3` 保持整数、`i64_add/sub/mul_ovf` 溢出仍按语言规则报错；
  `VReal` 为普通双精度快速路径；只有测量量参与（或显式单位/±）才构造 `Measure`。

## 2. 误差源管理

- 每个原始测量事件获得独立 `SourceId`：
  - 测量字面量：`doc<指纹>/<cellId>:L<行>:n<节点序号>`；在公式展开/迭代中追加
    `>路径@运行期序号`（来自 `ctx.depth/indexes/serial`）。
  - CSV/数据集误差列：`doc<指纹>/dataset["名"]:<物理行号>:<列名>`。
- 文档身份：`r40_doc_fingerprint(cells, options)` 对 cells(id/source) 与 datasets
  (name/format/text) 逐码元做确定性 FNV-1a 64 位哈希；协议/求值上下文可用 `docId` 显式
  指定。不同内容文档/Batch 任务得到不同前缀；同一文档重算稳定。文档身份属于求值上下文，
  不写入对象来源表的额外全局状态；无全局可变单例。
- 同一来源在变量引用、对象复制、List 索引/切片/广播、Dict 值、表格 `col/mask/sortby`
  中保留相同 SourceId；不重建新源。`{a,a,a}` 共享来源，`{3±0.1, 3±0.1, 3±0.1}` 因不同
  字面量节点序号而独立；`{a,a,a}` 与三个 ± 字面量因此满足不同协方差语义。
- 来源表保持稀疏 `Map[String,Double]`，不构造全局稠密协方差矩阵。零贡献仅在精确 `==0`
  时合并/删除（`b_drop_zero_sources`）；不做无依据的阈值压缩。`a-a`、`a/a` 的同源贡献
  代数相消得到精确 0 不确定度；`a*b` 等按导数线性组合合并同源贡献后再用
  `b_sources_sigma` 求合成不确定度（先除以最大贡献避免溢出）。

## 3. 不确定度状态与可靠性

- `Exact`：普通数字、无 ± 的测量字面量（如 `3 m`）、`val/unc` 内省结果；
- `Tracked`：带 ± 的测量字面量、由 Tracked 运算得到的来源代数结果；
- `Unknown/Excluded/Invalid`：通过 `measure_make_state`/`measure_with_state` 显式构造，
  `m_add/m_sub/m_mul/m_div/m_pow_int/m_sqrt/m_sin/.../m_convert` 与 `r40_calc` 传播状态；
  `m_val_exact/m_unc_exact/m_exact_canonical` 产生 Exact。
- 诊断分层（保留旧行为）：
  1. **中心值计算失败**：如 `1/0`、`ln[-1]`、`sqrt[-1]`、负底数非整数幂、`exp[1000]`、
     越界单位换算 → `domain`（量纲问题为 `dimension`），不产生值。
  2. **中心值有效但传播失败**：如 `sqrt[0 ± 0.1]`、`abs[0 ± 0.1]`、`tan[π/2 ± ε]`、
     `asin[±1 ± ε]` → 明确 `domain` 错误（不静默返回 0 不确定度）；精确零点允许。
  3. **局部一阶传播可靠性风险**：接近奇点的有限大导数、极小/极大数值、不可微分支点等
     当前仍按一阶传播返回，不做概率分布支撑集/发散性/统计矩断言；`EvalOptions.
     reliability_limit` 与 `PropagationConfig` 为后续可靠性告警/区间后端预留配置位。
     `abs`/`sqrt` 在精确零点、`tan` 极点等可判定不可导点已按 2 明确失败。
- 不把状态编码为 `sigma=0` 或 NaN；序列化仅在状态非 Exact/Tracked 时追加
  `uncState/uncReason`，旧 JSON 字段 `value/uncertainty/unit/sources` 保持兼容。

## 4. 统一数值运算分派层

新增 `src/core/lang/r40_ops.mbt`：

```text
r40_measure_binary(ctx, op, a, b, span) -> Result[Measure, String]   // + - * /
r40_measure_pow(ctx, a, n, span)         -> Result[Measure, String]  // 整数次幂
r40_measure_neg(ctx, a, span)            -> Result[Measure, String]
r40_measure_convert(ctx, a, target, span)-> Result[Measure, String]  // 单位换算
r40_math_measure(ctx, fname, m, span)    -> Result[Value, Diagnostic]
```

- 覆盖 `add/sub/mul/div/neg/pow/sqrt/sin/cos/tan/asin/acos/atan/ln/exp/abs`，全部委托
  `src/core/numeric` 的 `m_*` 原语（不重复数学实现）；解释器 `measure_binop`/`neg_vals`、
  `math_eval.r2c_math_measure`、数组运算/单位换算、`r31_calc` 单位换算、`r40_calc`
  全部通过该层分派。数学原语聚合/三角投影保持既有唯一实现。
- 统一层负责：数值/量纲检查（由 numeric 原语返回）→ 中心值计算 → 来源贡献传播 →
  同源合并 → 定义域/有限值诊断 → 状态合并。普通 `VInt/VReal` 二元运算仍走
  `scalar_binop` 快速路径，不构造 `Measure`；`min/max` 等保持 `math_eval` 原分派。
- 未实现后端：`run_cells_with_eval_options` 在求值前用 `r40_validate_propagation` 校验
  `EvalOptions.propagation`，返回
  `unsupported propagation method: <name>(<Label>) 尚未实现; 当前仅支持 linear_covariance`，
  诊断 code=`params`；通过校验后的 `Ctx` 只可能启用已实现后端，因此热路径分派不重复做
  每运算校验（保持性能），数据对象本身的来源/状态传播仍全部经统一层。`r40_data.mbt`
  的 `r40_validate_propagation/r40_check_propagation_method` 为稳定校验接口。

## 5. 传播后端与求值上下文

`src/core/lang/r40_data.mbt` 定义：

```text
enum PropagationMethod { PMLinearCovariance PMTaylor PMMonteCarlo PMInterval PMAffine }
struct PropagationConfig {
  methods : Array[PropagationMethod] // 可为多个(预留同一次求值多后端)
  max_sources : Int32                // 未来来源压缩/限制依据
  sample_count : Int32               // 未来 MonteCarlo 采样配置
  budget : Int32                     // 未来计算资源限制
  taylor_order : Int32               // 未来 Taylor 阶数
}
struct EvalOptions {
  doc_id : String
  propagation : PropagationConfig
  reliability_limit : Double
  max_operations : Int32
}
```

- 默认 `r40_propagation_default()` 仅启用 `PMLinearCovariance`。`Taylor/MonteCarlo/
  Interval/Affine` 仅枚举与配置预留；本阶段完整实现并验证的只有 `LinearCovariance`
  （`m_*` 来源贡献代数合并 + `b_sources_sigma`）。配置包含任何未实现方法即明确拒绝，
  不伪造传播结果。
- 传入路径：
  - MoonBit API：`run_cells`/`run_cells_ext` 使用默认 `EvalOptions`；
    `run_cells_with_eval_options(cells, options, eval_options)` 显式传入。
  - JSON 协议 `run` 可选字段：`docId`（字符串）、`propagation`（字符串或字符串数组，
    名称兼容 `linear_covariance`/`linear`/`covariance`/`taylor`/`monte_carlo`/`interval`/
    `affine`）。未知方法返回 `file` 诊断；已知未实现方法由 run 入口返回 `params` 诊断。
- `Ctx`（求值上下文，私有）持有 `doc_id` 与 `propagation`；每次 `run_cells` 新建独立
  `env/formulas/R21RunState/Ctx`，不同文档、批处理任务和并发调用相互隔离；无全局可变
  单例。`Ctx` 复制（fitnl 内部分析用）保留 `doc_id/propagation`。
- 未来多后端：`PropagationConfig.methods` 数组已保留；当前校验要求全部方法已实现，后续
  可在统一分派层按方法选择/组合，来源仍在数据对象 `Measure.sources`，上下文不缓存来源。

## 6. 一阶协方差传播实现

对每个量保存稀疏来源贡献 `c_k`（规范单位，含单位换算后的系数）：

```text
z=f(x,y): c_k(z) = (∂f/∂x) c_k(x) + (∂f/∂y) c_k(y)
u(z)^2 = Σ_k c_k(z)^2 ; Cov(x,y) = Σ_k c_k(x)c_k(y)
```

- 加/减/乘/除/幂/平方根/三角/指数/对数/绝对值在 `m_*` 中按解析导数更新来源贡献；
  二元运算先合并双方来源表（同源 ID 代数相加），再求 sigma，不在每次运算只做 sigma² 相加。
- 单位系数检查：来源存储与规范中心值同一规范单位；显示单位换算只改变显示倍率
  （`m_display` 对来源贡献同样除以显示倍率），内省 `sources/cov` 按对应单位输出。
- 来源压缩：`b_drop_zero_sources` 仅删除精确 0；`b_sources_sigma` 按最大贡献归一化求和
  防溢出。配置 `max_sources` 预留，本阶段不截断真实小误差；`cov` 求和按源 ID 排序保证
  JS/native 顺序一致。
- 线性组合 O(n) 累加：`m_make_canonical(center_canonical, atoms, sources)` 供 trapz 等
  直接由单表构造结果，避免逐步合并大 Map 的 O(n²)；同源协方差仍在单表代数合并后求方差。
- 显式相关输入：当前未提供用户语法或协方差矩阵输入；预留方向为在 `Measure` 之外建立
  “相关基底分解/协方差注册”——后端接口可将外部相关协方差分解为独立标准源贡献，再注入
  `Measure.sources`（设计见 §10）。

## 7. 内省接口

`src/core/lang/r40_introspect.mbt` 实现并由 `eval_call` 分派。新增名称不加入硬保留字表：
若旧文档已有同名变量/公式绑定（`scope`/`ctx.env`/`ctx.formulas`），调用点优先沿用旧绑定
（如旧文档的 `unit = trapz[...]` 仍可赋值），未绑定时才进入内省内置；这满足“新增名字先
检查旧文档同名绑定、局部同名遮蔽全局”。`keys/values` 同理。

| 接口 | 返回类型 | 语义 |
|---|---|---|
| `kind[x]` | `VString` | 公开类型名（同 `value_kind`）；`measure/sequence/dict/table/scatter/int/real/bool/string/missing/...` |
| `val[x]` | `VMeasure`(精确) / `VInt` / `VReal` / `VMissing` | 去除不确定度、保留原显示单位的中心值；普通整数/实数原样返回（不改整数精确语义） |
| `unit[x]` | `VString` / `VMissing` | 显示单位串（`unit_display`）；无量纲/普通数为 `""` |
| `unc[x]` | `VMeasure`(精确) / `VInt(0)` / `VReal(0.0)` / `VMissing` | 标准不确定度，保留原物理单位且返回值本身无新不确定度；Unknown/Excluded/Invalid 报 `domain` |
| `rel[x]` | `VReal` / `VMissing` | `u(x)/abs(x)`，无量纲；中心值为 0 报 `domain`（含 `rel[0]`）；普通非零数返回 0 |
| `cov[x,y]` | `VMeasure`(精确) / `VMissing` | 同源贡献内积（规范单位）；显示单位为 x 与 y 显示单位乘积（如 `m^2`） |
| `corr[x,y]` | `VReal` / `VMissing` | `cov/(u(x)u(y))`；任一 sig=0 或状态不可用报 `domain`（零方差无定义） |
| `sources[x]` | `VArray` of `VDict` / `VMissing` | 每个元素 `{id: VString, contribution: VMeasure(精确，原单位)}`；按源 ID 排序；不暴露 Map/宿主指针/私有句柄 |

特殊值：`VMissing` 对除 `kind` 外的数值内省传播为 `VMissing`（`kind[_]` 为 `"missing"`）；
未知/排除/无效状态在 `unc/rel/cov/corr/sources` 处返回包含状态与原因的 `domain` 诊断；
`cov/corr` 的来源在规范单位计算，不同显示单位但同源的对象（如 m 与 cm 换算副本）具有正确
的协方差与 ±1 相关系数；无量纲对象 `unit=""`、`cov` 显示单位为空、`corr` 无量纲。

## 8. List 与 Dict

### 8.1 List（复用 `ArrayData`）

保持现有索引（1 起）、链式 `b[i][j]`、区间 `b[2..3]`、谓词筛选、缺测 `_`、行键
`row_keys`、矩形/形状检查、广播/拼接。`ArrayData.data` 保存完整 `Value`，构造/索引/
切片/广播不降级测量量、不重建来源；容器预留 `Value` 元素可为后续函数句柄（不改变元素
表示）。`{}` 仍为空列表。

### 8.2 Dict

- 类型 `DictData { entries : Array[(String, Value)] }`：数组保存插入顺序，构造时检查键唯一；
  值保留完整 `Value`；不提供修改 API、不引入循环引用或宿主可变 Map 暴露。
- 语法：`d = {"mass": m, "time": t}`；键也支持裸标识符 `{mass: m}`；字典值可为任意表达式，
  其中字符串字面量作为 `VString` 数据值（独立 `"abc"` 表达式仍报旧错误）；**空字典使用
  `{:}`**，`{}` 保持旧语义为空列表（此特殊构造语法在本文说明，检测为避免冲突的选择）。
- 解析：lexer 增加 `TColon`（单冒号，仅字典键分隔；`:=` 不变）；parser `parse_array_lit`
  检测 `key :` 后解析键值对，内部用 `ECall("__dict__", [EString(k), v, ...])` 复用求值器，
  不增加 AST 分支、不影响现有穷举匹配。重复键在解析期报 `params`（消息含「重复」）。
- 访问：`d["mass"]`（`EString` 或只读 `VString` 键；缺失键报 `undefined`，存在但值 `_`
  返回 `VMissing`）与 `d.mass`（属性访问）；`d.len` 返回条目数；`keys[d]` 按稳定顺序返回
  `VString` 列表；`values[d]` 按稳定顺序返回值列表并保留原来源/单位。
- 与现有语法冲突检查：`{` 原为数组字面量，检测 `:` 仅在键后出现时进入字典分支；数组
  元素表达式不含单冒号，故无歧义；`d.x` 与既有 `.len/.shape/.clear` 在属性查表时分派
  （字典任意键先于未知属性诊断，`len` 仍为字典长度）。

## 9. 数据处理函数修复

`src/core/lang/r40_calc.mbt`（正式入口 `r31_eval_interp/diff/trapz` 已切换）：

- **trapz**：按 `Σ (y_i+y_{i+1})(x_{i+1}-x_i)/2` 用完整测量量运算传播（x、y 的单位、
  不确定度、来源协方差）；纯数保留 `VReal` 快速路径；含测量量时每区间只做常数个小
  Measure 运算，来源并入单表后 `m_make_canonical` 一次求 sigma（O(n)）；状态通过
  `b_combine_unc_state` 合并。结果如 `6 ± 0.1224744871391589`。
- **interp**：重复 x 按中心分组，y 以完整测量量求平均（保留来源/单位/sigma）；区间按
  中心值二分选择；查询点保留原 Value，代入线性公式
  `y0 + (y1-y0)*(q-x0)/(x1-x0)` 完整传播（含 y 重复来源、查询点与 x 的不确定度）；
  范围外/缺测返回 `VMissing`。结果如 `4 ± 0.0707106781186548`。
- **diff**：非均匀二阶导数（端点三点/内部三点/两点共享公式）连同系数对 x 的依赖一起
  用完整测量量计算；重复 x 分组 y 平均；输出保持原数组长度/顺序/行键，缺测保留。
- 局限（明确记录）：排序、插值区间选择、重复 x 分组、掩码条件均仅使用中心值；若条件
  或数据本身带不确定度，不声称把分支切换的不确定度纳入一阶传播。`sortby/mask/col`
  本身保留原值/行键/来源（测试 F2 验证）；`fitnl`/`r33_spectral` 派生量仍未传播不确定度
  （见 §11）。

## 10. 拟合参数与观测来源接口（仅设计）

本阶段不重写拟合求解器，不伪造观测相关性。已审计现状：

- `fitnl`/`ODR` 求解以中心值/权重完成，输出 `FitParamInfo{value,se,unit,...}` 与
  `covariance` 矩阵；`fit_param_value_of_info`、`fit_values_array`、`fitpred` 构造的
  `Measure` 均 `sigma=0`、无 sources（因此不会产生虚假独立来源，但 `unc[r.A]` 为 0）。
- 设计接口（仅设计，未实现）：在求解器返回中增加来源投影描述
  ```text
  struct FitSourceProjection {
    parameter_index : Int32
    observation_source_ids : Array[String] // 与输入观测 Measure.sources 的源 ID 对应
    jacobian : Array[Double]               // ∂参数/∂观测中心(或伪逆加权投影)
    reduced_chi_square : Double?           // 用于缩放未归一化权重的统计因子
  }
  ```
  未来由 `PropagationMethod` 后端把观测源贡献投影到拟合参数 Value 的 `sources`：
  `c_param,k = Σ_i (∂param/∂obs_i) * c_obs_i`，并保留 `se` 与协方差元数据；在未实现前
  `fitnl` 输出应保持当前不伪造来源行为，或按配置标记 `UncUnknown`（本阶段未改默认输出
  以保持旧文档/验收兼容）。

## 11. 兼容性与已知不足

- **旧行为兼容**：已有 97 个 MoonBit 白盒测试全部通过（native 与 JS 各 97），新增
  R4.0 测试后共 112 项；旧 JSON 字段、`{}` 空列表、`"abc"` 独立表达式报错、
  普通数字快速路径、`solve`/`fitnl`/`r33` 中心/单位行为均保留。`Measure` 字段顺序把
  新字段追加在末尾；旧构造点均在 numeric 包内并已同步。
- **已知不足/未完成**：
  - `Taylor/MonteCarlo/Interval/Affine` 仅预留，不支持；
  - 没有语言语法创建 Unknown/Excluded/Invalid；只能经 MoonBit API 构造（如
    `measure_make_state`），`solve`/`fitnl` 结果未自动标 Unknown；
  - 拟合参数/预测与观测源相关性未实现（仅 §10 接口设计）；
  - `r33_spectral` 的基线/峰/背景输出仍为无不确定度测量量；曲线采样仍中心值；
  - 分支/区间选择仅中心值；未提供显式相关输入协方差基底注册；
  - `r31_calc` 旧 legacy 函数仍在文件内（私有、未调用），正式入口已切换 `r40_calc`；
  - 没有函数对象/闭包/新控制流；本阶段未触及 `native-ui`、LICENSE 与用户数据。

## 12. R4.1 函数对象系统所需的稳定接口

后续 R4.1 可直接依赖以下稳定边界，不需要重写数据对象：

- `Value` 分支与 `value_kind` 名称；`VFormula(FormulaSig)` 保留为签名/协议适配入口，
  后续可追加 `VCallable(CallableId)`；普通数据对象（Quantity/List/Dict/Table/Chart）不含
  可执行体、不携带私有 AST。`Value` 匹配处使用 `value_kind` 与对象访问器，避免在
  函数实现中重新解释数据对象。
- `Measure` 字段/函数：`center_canonical/sigma_canonical/unit/sources`、`UncState`、
  `measure_make*`、`m_add/sub/mul/div/neg/pow_int/sqrt/sin/cos/tan/asin/acos/atan/ln/exp/
  abs`、`m_convert`、`m_val_exact/m_unc_exact/m_exact_canonical/m_make_canonical`、
  `b_sources_sigma/b_combine_unc_state`。函数调用只需按参数取值并调用
  `r40_measure_binary/r40_math_measure` 等统一层，不复制传播公式、不缓存含新测量源的
  跨调用结果；参数绑定/返回值传递 `Value` 本身以保留来源身份。
- 求值上下文/后端：`EvalOptions{doc_id,propagation,reliability_limit,max_operations}`、
  `PropagationConfig{methods,...}`、`run_cells_with_eval_options`；函数调用应在同一
  `Ctx`/求值上下文中执行，继续使用 `ctx.doc_id` 生成源 ID、`ctx.propagation` 校验方法；
  作用域传递 `Map[String,Value]` 绑定实参，禁止按名字重新求值或把已求值对象转回文本。
- 容器：数组/Dict 原样传递 `Value`（参数绑定/返回/索引/切片不复制源）；Dict `entries`
  值可为后续函数句柄；`keys/values/len` 语义稳定。
- 内省与诊断：`kind/val/unit/unc/rel/cov/corr/sources` 返回值类型固定；`Diagnostic` code
  集合保持不变（新诊断复用 `params/domain/dimension/undefined` 等现有 code，unsupported
  使用 `params` 明确消息）；`eval_call`/`resolve_formula` 的调用路径与递归/深度/顺序保护
  保留，函数系统在其上增加动态绑定/闭包而不改变数据对象传播。
- 单位/序列化：`b_unit_*`、`unit_display/unit_factor/unit_dim_key`、`value_to_json/
  b_typed_json/value_debug` 的既有字段保持；新增值类型只需追加 JSON 字段并在两后端验证。
