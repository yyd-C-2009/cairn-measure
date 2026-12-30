# Cairn-Measure R4.0 数据对象体系审计

## 0. 审计基线与范围

- 基线 HEAD：`6ff534d4ac1f1298c3fba634b81f5cb661dd377c`（`feat(r3.3.1): 支持光谱分析…`）。
- 基线工作区：`src/`、`docs/`、`tests/`、`examples/`、`scripts/` 干净；未跟踪项为并行工作
  `native-ui/`、`tests/acceptance/native-ui.mjs`、`devlog/ui-native/` 与
  `docs/MoonBit365-R4.md`、`docs/UI-NATIVE-PROGRESS.md`。本阶段不修改、不提交这些路径。
- 审计对象（基线路径）：
  `src/core/lang/{types,ast,interp,arrays,serialize,math_eval,parser,r31_calc,r31_io,r31_mask,fitnl,r33_spectral}.mbt`、
  `src/core/numeric/{measure,units,primitives}.mbt`、`src/core/protocol/{protocol,reexports}.mbt`。
- 所有新增核心实现使用 MoonBit；保持 native / JS 双后端。审计结论分「已修复」「保留兼容 /
  明确限制」「仅设计接口」三类。

## 1. 现有类型与直接字段访问清单（基线）

| 位置 | 符号/字段 | 结论 |
|---|---|---|
| `src/core/lang/types.mbt` | `Value`（`VInt/VReal/VMeasure/VSeq/VArray/VTable/VChart/VFormula/VBool/VMissing/VIter/VSolution/VVar/VRef`） | 对象体系骨架；缺 `VDict`、`VString`；R4.0 已追加 |
| `src/core/numeric/measure.mbt` | `Measure{center_canonical,sigma_canonical,unit,sources}` | 规范单位 + 稀疏来源表正确；缺不确定度状态字段；R4.0 已追加 `unc_state/unc_reason` 并保持旧字段名/顺序在前 |
| `src/core/lang/interp.mbt` | `eval_expr`（`EMeasure` 源 ID `cell:Lline:nnode` + 公式路径/序列号）、`neg_vals`、`measure_binop` | 源 ID 有 cell/行/节点/运行期序号，但缺文档身份；二元/幂/数学函数原语分散调用 |
| `src/core/lang/interp.mbt` | `value_center_of/compare_pair` 等直接读 `center_canonical` | 仅用于比较/区间选择（中心值选择），不承载传播；作为已知语义保留 |
| `src/core/lang/arrays.mbt` | 索引/切片 `r2_array_take/r2_array_filter`、`r2_convert_like`、`r2_apply_units`、广播 | 复制/切片保留原 `Value`；单位换算保留 source；广播共享同一标量来源；已验证 |
| `src/core/lang/arrays.mbt` | `r2_eval_name_index`（裸名 `d["k"]` 走 `ECall` 而非 `EIndex`） | 基线只支持数组/迭代器/解/公式；R4.0 增补 `VDict` |
| `src/core/lang/r31_calc.mbt` | `R31NumElem{val,atoms,dim_key,has_measure}`、`R31Pair{x,y,idx}`、`r31_extract_numeric`、`r31_eval_interp/diff/trapz` | **严重缺陷**：只存中心值 `val`，丢弃 `sigma_canonical` 与 `sources`；计算后用 `r31_value_from_canonical` 重建无来源的新测量量（见 §2-1） |
| `src/core/lang/r31_calc.mbt` | `r31_query_scalar/r31_query_elem` | 查询点也只取中心 `Double`，丢弃查询点测量量的不确定度；R4.0 改为保留原 `Value` |
| `src/core/lang/r31_io.mbt` | `r31_build_dataset` 误差列 → `measure_make(..., "dataset[\"名\"]:line:col")` | 每条原始数据位置有独立源 ID；但 ID 不含文档身份，跨文档同名数据集碰撞（R4.0 修复） |
| `src/core/lang/r31_io.mbt` | `r31_make_table_value_array`、`r31_value_from_canonical` | 前者保留 Value 身份；后者只用于无来源输出（峰/基线/拟合派生量），不会伪造来源但会丢不确定度（见 §2-6） |
| `src/core/lang/r31_mask.mbt` | `mask`（三值条件）、`sortby`、`col`、`r31_cell_display_num` | 条件/排序仅用中心值选择（合理但需声明局限）；单元格复制保留原 `Value` 与行键；已验证 |
| `src/core/lang/fitnl.mbt` | `fit_param_value_of_info`、`fit_values_array`、`fitpred`、`r2c_*` 中心/Jacobian 路径 | 直接读 `center_canonical`；拟合结果输出 `measure_make_plain`（sigma=0）；不把参数误差伪造为独立来源（符合要求），但未建立与观测来源的关联（仅设计接口） |
| `src/core/lang/r33_spectral.mbt` | `baseline/peaks/peakfit` 输出 | 使用 `r31_value_from_canonical`，中心值/单位正确，不确定度未传播（保留审计记录） |
| `src/core/lang/math_eval.mbt` | 一元数学函数 `r2c_math_measure`、AD/nsolve/多项式中心路径 | 测量量一元函数原本统一走 `m_*`；但调用点各自分派；AD/nsolve 显式按中心求解、不伪造误差（保留） |
| `src/core/lang/serialize.mbt` | `value_kind/value_to_json/b_typed_json/value_debug/b_measure_payload` | 旧输出字段兼容；缺 Dict/String；新增状态字段仅在非 Exact/Tracked 时输出 |
| `src/core/lang/parser.mbt` | `reserved_kind/is_builtin_func_name`、`parse_array_lit`、`after_number` | 字面量节点序号 `measure_node++` 每出现一次递增；R4.0 新增字典字面量；内省/字典名称不设为硬保留字，旧文档同名绑定优先（未绑定时才走内置） |
| `src/core/lang/lexer.mbt` | 单冒号原先报错 | R4.0 改为 `TColon` 仅用于字典键分隔；`:=` 不变 |
| `src/core/protocol/protocol.mbt` | `handle_run`、`cell_result_to_json`、convert | 每次 run 独立环境；缺求值上下文/传播方法；R4.0 增加可选 `docId`/`propagation` |

## 2. 潜在缺陷逐项审计

### 2-1 提取中心值后丢弃不确定度（确认存在，已修复）

基线 `r31_extract_numeric` 把每个 `VMeasure` 压成 `R31NumElem.val = m.center_canonical`，
`r31_collect_pairs`、`r31_eval_trapz/interp/diff` 全程使用 `Double`；最后用
`r31_value_from_canonical(sum, atoms, ctx.cell)` 构造 `sigma=0` 的新测量量。复现（基线）：

```text
x = {0,1,2}
y = {1 ± 0.1, 3 ± 0.1, 5 ± 0.1}
trapz[x,y]          # 基线 6 ± 0（应 6 ± 0.1224744871391589）
interp[x,y,1.5]     # 基线 4 ± 0（应 4 ± 0.0707106781186548）
diff[x,y]           # 基线各分量 ±0
```

修复：`R31NumElem`/`R31Pair` 保留原 `Value`（含测量量单位、sigma、sources）；新增
`src/core/lang/r40_calc.mbt` 以完整测量量运算实现 trapz/interp/diff（使用统一
`binop_vals`/`r40_measure_binary`/`m_*`），同源重复贡献在来源表代数合并后再求方差。
trapz 对纯数保留快速路径；含测量量时按公式
`Σ (y_i+y_{i+1})(x_{i+1}-x_i)/2` 逐项一阶传播，并在 O(n) 单表累加来源贡献，避免
逐步复制增长 Map 的 O(n²) 退化。`x` 与查询点的测量量不确定度同样参与传播。

### 2-2 / 2-3 来源身份：错误合并、重复构造独立来源（大部分原实现正确，补充隔离）

- 正确：`Measure.sources` 以源 ID 为键；`m_mul/m_div` 对同源贡献按乘法/除法导数代数相加；
  `m_add/m_sub` 直接代数合并；`b_sources_sigma` 在合并后求平方和；零贡献只在精确 `==0`
  时删除（`b_drop_zero_sources`），不做无依据截断。
- 正确：parser `measure_node++` 使 `{3±0.1,3±0.1,3±0.1}` 三次字面量得到不同节点序号；
  `{a,a,a}` 只引用同一变量值，源 ID 相同；`interp`/`diff` 合并重复 x 仅按中心选择。
- 正确：数组广播 `r2_bcast_data` 复用同一标量 `Measure`，不会为每个广播元素新建源。
- 正确：`r2_eval_index`/`r2_array_take`/`r2_array_filter`/`col`/`mask`/`sortby`/Dict 值
  均保存/返回原 `Value`，不重建源。
- 缺陷（已修复）：源 ID 仅 `cell:Lline:nnode` 或 `dataset["名"]:line:col`，不同文档都使用
  `c0` 等同名 cell 或同名数据集时发生碰撞。R4.0 增加文档身份：默认对 cells(id/source)
  与数据集定义做确定性 FNV-1a 64 位内容指纹，源 ID 形如 `d<hash>/c0:L1:n1`；协议/求值
  上下文可用 `docId` 显式指定。同一文档重算指纹稳定，重算从空环境开始，不累计历史源。
- 缺陷（已修复）：R4.0 的 `r31_eval_dataset` 改为使用带 `ctx.doc_id` 的
  `r31_build_dataset_doc`，CSV 误差列源 ID 也带文档前缀。
- 保留限制：同内容同 `docId` 的两个文档被视为同一内容身份；需要逻辑上独立身份时由调用方
  传入不同 `docId`（协议可选字段 / `EvalOptions.doc_id`）。

### 2-4 复制、索引、切片丢失单位或来源（审计通过，补充 Dict）

- `r2_array_take/filter` 直接把原 `Value` push 进新数组并保留 `row_keys`；`r2_array_concat`
  按左侧元素单位用 `m_convert` 换算（保留 source 键），`r2_array_zip/bcast` 走 `binop_vals`；
  `r2_apply_units`/`r2_convert_like` 原先直接调用 `m_convert`，R4.0 改为统一入口
  `r40_measure_convert`，仍保留来源。
- R4.0 新增 `VDict`：键值容器保存原 `Value`，`d["k"]`、`d.k`、`keys[d]`、`values[d]`
  均不复制/重建测量源；值列表保留字典键为行键；`Missing` 值（`_`）与缺失键有明确区分。
- 注意：`m_convert` 仅改变显示单位表示，规范中心/来源贡献不变（R4.0 还让结果共享不可变
  来源 Map，避免每次换算复制空 Map 的分配）。

### 2-5 数组广播重复创建误差源（未发现错误）

- `r2_bcast_data` 每项调用 `binop_vals`，标量测量量作为同一 `Measure` 传入，所以各元素
  贡献表使用相同源 ID、不同系数；同源协方差正确，不重复注册新源。
- 修复后测试 `F`：`x=3±0.1`，`bd=x*{1,2,3}`，`bd[1]/1 - bd[2]/2` 得 0 ± 0；
  `{x,x,x}` 与 `{3±0.1,3±0.1,3±0.1}` 的差分别 0 与 sqrt(0.02)。

### 2-6 拟合/数据处理结果丢失相关性（数据处理已修复，拟合仅审计+接口）

- 数据处理：trapz/interp/diff 中 `y[i]` 在相邻区间/公式重复出现时，源贡献在同一 Map 中
  代数合并；`y[i]` 与 `x[i]` 若来自同一上游变量也合并（例 `trapz` 共享 `a` 得 2a）。
- 拟合：`fitnl` 参数 `FitParamInfo.value/se`、`ChartData.fitnl` 与 ODR 求解器只输出中心值
  与协方差矩阵；`fit_param_value_of_info`/`fit_values_array`/`fitpred` 生成
  `measure_make_plain(center, atoms, "fitnl:param"/"cell:fitpred")`，因为 sigma=0 不会写入
  `sources`，因此**没有伪造独立新误差源**；但也因此拟合参数 Value 与原始观测 Value 之间
  没有来源关联。`.se`/`.cov` 可作为元数据读取；`unc[r.A]` 当前返回 0（Exact）而不是未知。
  审计结论与设计接口见 `docs/R40-DATA-DESIGN.md` §7（观测源文件 → Jacobian/Cov 投影接口
  预留，本阶段不重写求解器、不伪造相关性）。

### 2-7 未知不确定度被静默处理为零（已加入状态基础设施）

- 基线只有 `sigma_canonical: Double`：`solve`/`nsolve` 对带 ± 输入按中心求解并返回
  sigma=0 的 `measure_make_plain`（用 `VSsolution.message` 标注「按中心值求解/不传播」）；
  `fitnl`/`r33_spectral` 派生量也用 sigma=0；外部无法区分「精确为 0」与「未知」。
- R4.0 在 `Measure` 增加 `unc_state: UncState`（`UncExact/UncTracked/UncUnknown/
  UncExcluded/UncInvalid`）与 `unc_reason`；所有 `m_*` 运算合并/保留状态（Invalid >
  Unknown > Excluded > Tracked > Exact），`m_val_exact/m_unc_exact` 产生 Exact 副本；
  `unc/rel/cov/corr/sources` 遇到 Unknown/Excluded/Invalid 明确报 `domain` 诊断而非当 0。
  序列化仅在非 Exact/Tracked 时输出 `uncState/uncReason`，旧 JSON 字段不变。
- 保留兼容：普通数字/既有测量字面量仍默认 Exact/Tracked；`solve`/`fitnl` 输出当前仍为
  Exact（sigma=0），状态改为 Unknown 需要求解器返回不确定性元数据，属于后续阶段；
  已在设计文档登记。

### 2-8 数值运算绕过统一测量接口

- 基线测量量二元/幂/一元函数分别散落在 `interp.measure_binop`、`neg_vals`、
  `math_eval.r2c_math_measure`、`arrays`、`interp` 单位换算、`r31_calc` 单位换算；各自
  重复做 `b_measure_finite`/错误码映射，`r31_calc` 甚至完全不调用测量运算。
- R4.0 新增 `src/core/lang/r40_ops.mbt`：`r40_measure_binary`（add/sub/mul/div）、
  `r40_measure_pow`、`r40_measure_neg`、`r40_measure_convert`、`r40_math_measure`
  （sqrt/sin/cos/tan/asin/acos/atan/ln/exp/abs）统一分派到 numeric 的 `m_*` 原语；
  `interp`/`math_eval`/`arrays`/`r31_calc`/`r40_calc` 均改走该层。未实现后端由
  `r40_check_ctx_propagation` 返回 `unsupported propagation method: …`；run 入口先校验
  一次 `r40_validate_propagation`，未实现方法在求值前明确拒绝。
- 仍直接使用中心值的位置均为「选择/求解/显示/元数据」：`sortby/mask` 条件、`interp/diff`
  区间与重复 x 合并、拟合求解器、谱峰拟合、曲线采样、`trapz` 纯数快速路径。这些位置在
  设计文档中声明「仅按中心值分支，不声称包含分支选择不确定度」。
- `protocol` 的 `convert` 显示单位换算仍直接调 numeric `m_convert`（无文档/求值上下文，
  不涉及传播方法）；`r33_spectral`/`fitnl` 的派生测量量输出仍走 `measure_make_plain`。

### 2-9 JS 与 native 的结果、诊断或序列化差异

- 基线已有 `tests/acceptance/core.mjs` 等用同一请求对比 native batch 与 JS 内核并逐字节
  比较响应。R4.0 新增 `tests/acceptance/r40.mjs` 对全部新功能做同样对照，当前 79 项全部
  通过（含逐字节一致）。
- 新代码注意点：`r40_doc_fingerprint` 用逐 UTF-16 码单元 FNV-1a 64 位（无平台差异）；
  `sources`/`cov` 求和前按源 ID 排序保证浮点求和顺序一致；JSON Map 插入顺序由构造路径
  固定。测试中同一请求在 native/JS 响应完全一致。
- 既有差异风险（未在本阶段修改，保留记录）：native 与 JS 的浮点超越函数由同一 MoonBit
  `primitives` 实现/核心库提供；拟合/谱拟合数值路径仍按原实现，已有 r331 验收双端对照。

## 3. 其他审计发现

1. 基线 `VString` 不存在，字符串字面量 `EString` 独立求值报 `params`（`labels_wbtest`
   明确断言 `"abc"` 作为语句报错）。R4.0 保持该旧行为，仅在内省/字典值/字典键中产生
   `VString`，并让 `kind/unit/keys` 等返回字符串；`EString` 作为独立表达式仍报错以兼容旧测试。
   新增内省/字典名称（如 `unit`）不做硬保留，旧文档已有同名绑定时优先沿用旧绑定，
   避免静默覆盖（已用旧 r31 文档的 `unit = trapz[...]` 回归验证）。
2. 基线 `EString` 只能作 `label/ref/dataset/col/sortby/...` 实参；R4.0 字典字面量
   `{"k": v}` 内部使用 `ECall("__dict__", ...)` 表示，避免新增 AST 枚举破坏所有穷举匹配；
   键也可写裸标识符 `{k: v}`；空字典使用 `{:}`，`{}` 仍为空列表（设计说明见设计文档）。
3. 基线标量 `VInt/VReal` 已有快速路径；R4.0 未把整数强制转 Double，`val/unc/kind` 对
   `VInt/VReal` 保持精确类型语义；仅在测量量参与时构造 `Measure`。
4. 基线 `Measure` 的所有构造点集中在 numeric 包；增加字段后所有既有构造点已同步，
   搜索无其他包直接构造 `Measure` 字面量（`src/core/lang` 仅内省测试中按新字段构造）。
5. 基线 `r31_calc` 旧实现保留为 `r31_eval_*_legacy` 私有函数（未删除，不影响公开行为；
   其 `m_convert` 也已统一到分派入口）；正式求值入口已切换到 `r40_calc` 的新实现。
6. 已知限制：`Measure.sources` 仍为 `Map[String,Double]`（稀疏），未建立全局稠密协方差
   矩阵；未来显式相关输入需要相关基底/协方差注册接口（设计文档 §6 预留）。
7. 已知限制：`b_sources_sigma` 使用按最大贡献归一化求平方和避免溢出；`b_drop_zero_sources`
   只删除精确 0，未做阈值压缩；若将来需要来源压缩，需按配置提供明确数值依据（设计中已
   预留 `PropagationConfig.max_sources`，本阶段未截断任何真实小误差）。

## 4. 结论

| 类别 | 结论 |
|---|---|
| 确认缺陷并修复 | `r31_calc` trapz/interp/diff 丢不确定度；查询点丢不确定度；跨文档源 ID 碰撞；CSV 误差列源无文档身份；缺少状态/后端/统一分派/Dict/内省/字符串值 |
| 原实现正确并已验证 | 来源代数合并与方差、同源重复引用、数组索引/切片保留、广播不重复建源、同源协方差/相关、序列化旧字段兼容、双后端一致性 |
| 审计并保留限制 | 拟合参数/预测与观测来源相关性（仅设计接口，不伪造）；谱/峰派生量不确定度未传播；分支/区间选择按中心值；solve/fit 输出状态仍 Exact（兼容优先） |

## 5. 实际测试证据入口

- `src/core/lang/r40_wbtest.mbt`（A–M 分类、表格来源、随机有限差分、代数恒等式）
- `src/core/numeric/r40_wbtest.mbt`（状态区分/传播/往返）
- `tests/acceptance/r40.mjs`（native batch 与 JS 内核逐字节对照，79 项）
- `examples/r40-data.cmeasure`（38 个可运行单元格）
- 结果与命令见 `docs/R40-DATA-ACCEPTANCE.md`；性能对照见 `docs/R40-DATA-PERFORMANCE.md`。
