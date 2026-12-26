# R2-B · 数组/迭代器核心开发记录（`r2/b2-arrays-fallback`）

> 分支：`r2/b2-arrays-fallback`（从 `main` `7afbad8` 建立；独立 worktree `.r2-worktrees/b2`）
> 负责人：r2-b-fallback（B2，B 的并行备份）
> 状态：**增量 2 已落盘**（纯函数 + 全部冻结钩子可编译、121 测试通过）；**箭头 `EArrow` 与 `run_cells` 端到端待 A 合入后接入**（见 §5）。
> 增量 2（lead 裁决后）：字面量数列也统一测量单位（见 §2.1/§2.6-1）。

## 1. 本次范围

只修改/新增：

- `src/core/r2_arrays.mbt`（实现；约 2000 行，全部为私有 `fn`，未改公共签名）
- `src/core/tests_r2_arrays.mbt`（新增 46 个单元测试）
- `devlog/R2-B.md`（本文件）

未改 `r2_array_types.mbt`（现有 `ArrayData/IterState/IterItem` 字段已够用，未追加字段）、未改
interp/parser/ast/value/builtin/protocol/r2_numeric/r2_tables，未触及主工作树或其他 worktree，
未切分支、未 push。`cmd/batch`、`src/kernel` 的 `pkg.generated.mbti` 仅被 moon 刷新了行尾，已还原；
`src/core/pkg.generated.mbti` 无内容变化（未提交）。

## 2. 已实现（钩子签名与契约一致，未改冻结参数）

```moonbit
fn r2_eval_array(ctx, items:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_iter(ctx, name:String, collection:Expr, span, scope) -> Result[Value,Diagnostic]
fn r2_eval_name_index(ctx, name:String, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_index(ctx, base:Expr, args:Array[Expr], span, scope) -> Result[Value,Diagnostic]
fn r2_eval_property(ctx, base:Expr, property:String, span, scope) -> Result[Value,Diagnostic]
fn r2_eval_each_iter(ctx, body:Expr, iter:Value, span, scope) -> Result[Value,Diagnostic]
```

需 A/lead 在 `interp.mbt` 接线（**本文件内无法自行调用**，见 §5）：

```moonbit
fn r2_try_array_binop(ctx, op:String, a:Value, b:Value, span) -> Result[Value,Diagnostic]?
fn r2_try_array_neg(ctx, v:Value, span) -> Result[Value,Diagnostic]?
```

辅助（供 D/lead 使用，均为包内私有 `fn`）：

```moonbit
fn r2_iter_items(v:Value) -> Array[IterItem]?
fn r2_array_len(a:ArrayData) -> Int32
fn r2_array_shape(v:Value) -> Array[Int32]?
fn r2_array_is_rect(a:ArrayData) -> Bool
fn r2_array_data(v:Value) -> ArrayData?
fn r2_iter_state(v:Value) -> IterState?
fn r2_filter_array(ctx, a:ArrayData, pred:Expr, scope:Map[String,Value], span) -> Result[Value,Diagnostic]
```

### 2.1 数组字面量（P0）

- `r2_eval_array` 递归 `eval_expr` 各项；全部标量/测量/缺测 → 一维 `VArray`；全部 `VArray` 行 → 二维及以上，
  `data` 为嵌套行 `VArray`，`shape` 完整；标量与行混排 → `params`；嵌套行不齐：
  - 先比首轴长度（各元素个数）：`数组第 N 行长度不齐:预期 E 个元素,实际 A 个`，定位到该子 `EArray` 的 `span`；
  - 再比完整行 shape：`数组第 N 行形状不齐:预期 [...],实际 [...]`，定位到该子行 `span`。
- `_ → VMissing` 保留位置；标量/测量/布尔/缺测可混排；**同一数列内所有 `VMeasure` 统一到首个测量元素的
  显示单位**（lead 裁决 2026-12-26）：`{1 m, 20 cm}` → `{1 m, 0.2 m}`，`m_convert` 保留规范值/不确定度/
  源贡献；`VMissing` 与标量不参与尺度选择；不兼容量纲在对应元素 `span` 给 `dimension`
  （`数组元素量纲不一致: …`）。**嵌套数组每行分别统一**（`r2_unify_row` 递归：1D 行内统一，2D+ 逐行递归，
  行间可不同单位，如 `{{1 m,20 cm},{30 cm,2 m}}` → 第一行 m、第二行 cm）。非字面量行（如表格列）
  作为嵌套数组行构造时也按行统一。
- `row_keys = "1".."n"`（按原位置）；`source = "literal"`；`cleared = false`；
  `proto = 首个非缺测元素`（全缺测退回首元素；空数组 `None`）。二维 `proto = 首行`。
- 空字面量 `{}` → shape `[0]`、`row_keys=[]`、`proto=None`、`cleared=false`。

### 2.2 索引（P0）

- `r2_eval_name_index`：按 `scope`（局部/形参/迭代绑定）→ `ctx.env` → `ctx.indexes` 顺序解析目标；
  目标可为 `VArray / VSeq / VIter / VTable / VSolution`（`VChart` 明确报不支持）。
  - 标量目标沿用旧文案：`params` + `\{name} 不是公式,不能调用`；名字不存在：`undefined` + `未定义的名称 \{name}`。
  - scope 中的局部数组（形参）也可索引；`ctx.indexes` 只用于旧动态作用域绑定。
- `r2_eval_index`：支持 `EVar` 基座（含从公式回退调用）、`ERange`/`EGroup(ERange)` 基座
  （`(1..12)[...]`）、任意表达式结果；`b[2][3]` 链式。
- 位置：**1 起**；`VInt` 或整数值 `VReal`（`d == d.to_int64().to_double()`，不截断）可作下标；
  小数、布尔、测量、缺测、非整实数 → `domain`；越界 → `domain`，定位到下标实参 `span`
  （`索引越界:位置 P 超出长度 L`）；`0`/负数不做尾端计数。
- 多下标逐轴（`b[2,3]`）；下标不足返回子数组（`b[2]` → 行 `VArray`，保留该行原 `row_keys/shape`）；
  下标多于维数 → `params`（定位到多余下标）；非数组多下标首下标用旧文案。
- 区间 `a[1..3]`（含步长，`ERange` 经 `expand_range`）：保留原 `row_keys`、`shape=[k]+原尾形`、原 `source`；
  `proto=首个选中元素`，空选区回退原 `proto`；越界 `domain`。对 `VSeq`/`VIter` 也返回 `VArray`
  （`VSeq` 的键为原位置文本，`VIter` 保留 `item.key`）。
- 谓词筛选：实参是**命名公式 `EVar`**（`resolve_formula` 存在且未被同名局部值遮蔽）或（A 合入后）`EArrow`。
  对每个候选元素/行调用谓词：`VBool(true)` 保留；`VBool(false)` 跳过；`VMissing` 候选**先跳过不求值**；
  其他返回值 → `params`（`筛选谓词必须返回 true 或 false`）；谓词内错误保留原 code/位置，并在 hint
  追加 `第 k 项(行键 KEY)`。结果 `VArray` 保持原顺序、原 `row_keys`（不重建）、原 `source`；
  position 由新首轴隐含；空结果保留尾形与原 `proto`。
- 表格列索引：`t[x]`（列 key/name）或 `t[1]`（列位置）→ 列向量 `VArray`，`row_keys = t.row_keys`，
  缺测格 `VMissing`，未选中/隐藏格保留原 `value`；`source = "table"`。未知列/多下标 `params`。
- 解索引：`s[x]` 实参必须裸 `EVar`，按 `SolutionVar.name` 返回 `value`；缺失变量/非变量名/多下标 `params`。

### 2.3 属性（P0）

- `.len` → `VInt(shape[0])`；`.shape` → 一维 `VArray(VInt…)`（`shape=[rank]`、键 `"1"..`、`source="shape"`）。
  base 可为任意表达式（`b[1].len` 等）；非 `VArray` → `params`（`\{kind} 没有数组属性 .len`）。
- `.clear`：仅当 base 去分组后是裸 `EVar`、未被 scope 局部绑定遮蔽、且 `ctx.env[name]` 为 `VArray`：
  新建 `data=[]`、`row_keys=[]`、`shape=[0]+原尾形`、`cleared=true`、`source` 保留、`proto` 保留，
  写回 `ctx.env[name]` 并返回新数组。**旧 `ArrayData` 不修改**，别名/旧副本保持原值；
  连续 clear 仍保留尾形；重复 clear 幂等类型信息。
- 失败均 `params`：非裸变量（`.clear 只能作用于裸变量名`）、局部绑定、非数组、未赋值、未知属性 `.foo`。
- "可撤销"边界：核心不维护历史栈（由宿主/工作区撤销重新执行赋值）；核心保证 clear 的**原型/尾形保留**
  与**旧副本完整**。清空后用 `a + 旧副本`（或 `a = 旧副本`）可恢复同形数据（见测试）。

### 2.4 迭代器与 each（P0）

- `r2_eval_iter(name, collection)`：
  - `ERange`（含步长）→ `expand_range`，`value=VInt(i)`、`key=i.to_string()`、`position=1..n`、`source="range"`；
  - 其余 `eval_expr` 后：`VArray`（value=各首轴元素/行，key=`row_keys`，保留原键）、`VSeq`（key `"1"..`，
    source `"seq"`）、`VTable`（key=`row_keys`，value=首列/定义域列原值，缺测为 `VMissing`，source `"table"`）、
    `VIter`（复制快照；保留原 items 与 source，name 换新名）；其他 → `params`。
  - `IterState.name = name`、`source` = 来源类型字符串（range/seq/table/数组原 source 如 literal/concat/…）。
  - 迭代名非法（空、旧保留名、`true/false/in/and/or/not/xor/each/solve/nsolve/table/scatter/pi/...`）→ `params`。
  - 不写 `ctx.env`、不消耗；每次 each 从 items[0] 重新开始。
- `r2_eval_each_iter`：必须 `VIter`；每轮 `scope.copy()` 绑定 `it.name → item.value`（不泄回调用方 scope/env）；
  每轮 `ctx.serial += 1`；值为 `VInt` 的迭代变量同时压 `ctx.indexes`（兼容旧动态作用域公式），结束/出错
  必定弹出（测试验证错误后 `ctx.indexes` 为空、serial 停在出错轮）。
- **两参 each 返回 `VArray`**（不是旧 `VSeq`），`row_keys` 保留 `item.key`（范围/字面量为 `"1".."n"`；
  筛选/表格为原行键），`shape=[n]`、`source="each"`、`proto=首个非缺测结果`。因此 `.len/.shape/.clear`、
  `[i]` 都可用，表格可按原键对齐。
- 旧三参 `each[expr,i,n]` 未改（仍走 A/interp 的 `eval_each`，返回 `VSeq`）；旧 VSeq 运算规则不变。
- 体内错误同样追加 `第 k 项(行键 KEY)` hint。

### 2.5 拼接 / 广播 / 一元负号（P1，待 A 接线）

- `r2_try_array_binop`：至少一侧 `VArray` 才返回 `Some`；两侧均非 `VArray`（含旧 `VSeq ⊕ VSeq`、
  `VSeq ⊕ 标量`）返回 `None`，由旧 `binop_vals` 原样处理。`VSeq` 与 `VArray` 混合时把 `VSeq` 视作一维数组。
  - `+` 且两侧数组：**沿首轴拼接**（2D 也拼行，不逐项相加）。要求秩相同且尾部 shape 相同，否则 `params`
    （`尾部形状一致` + 两侧形状文本）。空/clear 数组用保留的 `shape` 尾形；空字面量 `{}` 秩 1，
    不能与 2D 拼接（`params`，提示用 clear/筛选空结果或同维数组）。
  - 测量统一：取左侧首个测量叶子（数据优先，空时 proto；左侧无测量取右侧）的**显示单位**作目标，
    两侧全部测量叶子 `m_convert` 到该单位（规范值/不确定度/源贡献不变）→ `{1 m}+{20 cm}` 得
    `{1 m, 0.2 m}`。`m_convert` 失败 → `dimension`；类型标签混用（纯数 vs 测量）→ `dimension`；
    `number/bool` 等混用 → `params`；`VMissing` 为通配并原样保留占位。
  - 结果 `row_keys="1".."n+m"`、`source="concat"`、`cleared=false`、`shape=[n+m]+尾形`、
    `proto=首个非缺测结果`（空时左 proto→右 proto）。输入数组/旧副本不被修改。
  - 其余 `- * / ^`：先比完整 shape，不同 → `params`（`数组形状不匹配`）；同形逐项（嵌套递归）。
  - 数组与标量（`VInt/VReal/VMeasure/VMissing`）：逐项广播，保留原 shape/row_keys/source；
    `proto=首个非缺测结果`（全缺测回退原 proto）。`VBool/VFormula/VIter/VTable/...` 作标量 → `params`；
    布尔元素参与算术 → `params`（不静默当 0）。
  - 标量叶子运算落到 `binop_vals`（整数/实数/测量规则复用旧实现）；`VMissing` 吸收 → `VMissing`
    （保留数组形状）。`VSeq` 元素仍可走旧广播规则。
- `r2_try_array_neg`：仅 `VArray` 返回 `Some`；逐项（嵌套递归）`neg_vals`，`VMissing` 保留，
  布尔元素 `params`；保留 shape/keys/source；旧 `VSeq` 返回 `None`。

### 2.6 明确的小决策（可被 lead 裁决调整）

1. **字面量单位统一**（lead 最终裁决）：同一数列内所有非缺测 `VMeasure` 构造时统一到首个测量元素的显示单位
   （`{1 m,20 cm}` → `{1 m,0.2 m}`，sigma/sources 保留）；不兼容量纲在元素 span 报 `dimension`；
   `VMissing`/标量不参与尺度选择；嵌套数组**每行分别统一**（行间可不同单位）；拼接仍统一到左侧首个测量单位。
2. 区间/筛选/子数组**保留原 row_keys**；拼接/clear 按契约处理；**两参 each 保留 item.key**
   （范围即 `"1".."n"`；筛选/表格保留原键，比全重建 `"1"..` 更利于 D 对齐）。
3. `r2_try_array_binop` 对 `VSeq`+`VArray` 混合按一维数组广播/拼接（旧 VSeq 与旧 VSeq/标量完全不变）。
4. 越界/非整/缺测下标用 `domain`；形状/类型/维数用 `params`；量纲用 `dimension`。
5. 空字面量 `{}` 形状 `[0]`，无尾形；与高维数组拼接报 `params`；clear/筛选空结果保留尾形可拼接。
6. 表格列索引/迭代取首列原值（未选中/隐藏仍取 `value`），符合"隐藏只影响显示"。

## 3. 测试与命令（真实结果）

环境：MoonBit `moon 0.1.20261218`；在 worktree 根目录执行：

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check --target-dir target/r2-b2
moon test --target-dir target/r2-b2
```

- 基线（改动前）：`Total tests: 75, passed: 75, failed: 0`，`moon check` 0 errors。
- 本次增量（提交时）：
  - `moon check --target-dir target/r2-b2`：**0 errors**（exit 0；警告均为既有未使用构造器/函数等）。
  - `moon test --target-dir target/r2-b2`（增量 2，单位统一后）：**Total tests: 121, passed: 121, failed: 0**（exit 0）。
    即旧 75 全过 + 新增 `tests_r2_arrays.mbt` 46 个测试全过。

新增测试覆盖（全部直接构造 `Expr`/`ArrayData`/`Ctx`，不依赖 parser）：

- 一维/二维/三维字面量 shape、row_keys、source、proto、空/缺测保留位置、标量+测量混排；
- 字面量测量统一：`{1 m,20 cm}`→`{1 m,0.2 m}`（sigma/源 id 保留）、首个测量前的缺测/标量不参与尺度选择、
  不兼容量纲定位到元素 span、嵌套每行分别统一（行间 m/cm 可不同）、三维最内层每行统一、
  表格列作为嵌套行构造时按行统一；
- 嵌套行长度/形状不齐定位到子 `EArray` span；标量与行混排；空行 `{{},{}}`；
- 1 起索引、越界 span、小数/缺测/布尔/负数、整数值 VReal、旧文案（非公式/未定义）、VSeq/VIter 位置；
- 多下标、下标不足子数组、链式 `b[2][3]`、下标过多、非数组多下标；
- 区间 `a[1..3]`（步长、越界、尾形、原键）、`(1..12)[...]`、范围基座步长/倒序；
- 命名谓词 true/false/缺测跳过/返回缺测/非 Bool/体内错误定位/缺测先跳过、经 name_index 与 EIndex 两路、
  范围筛选、二维按行筛选保键；**真实比较谓词（`0 < x <= 3`、`x -> ...`）待 A 合入**；
- `.len/.shape`（EVar、表达式基座、非数组、未知属性）；
- `.clear` 保留尾形/proto、写回 env、别名旧副本不变、连续 clear、测量单位恢复、与旧数据拼接撤销；
  `.clear` 拒绝非裸变量/局部绑定/非数组/未赋值；
- 迭代器范围/步长/负步长、数组/筛选保键、VSeq、VIter 复制、VIter 再迭代、保留名/非法集合；
- each 两参：`each[a[n]^2,n in 1..4]`→`{1,4,9,16}` 且可 `.len`/索引、可复用、不泄漏、scope 不变、
  serial 递增、筛选原键保留、缺测原样、`each[v,v in a]`、每轮测量源 id `@1/@2/@3`、体内错误定位与
  索引栈清理、旧三参 VSeq 不受影响；
- 拼接：`{1 m}+{20 cm}` 单位/误差/源保留、缺测占位、空数组、2D 行拼接与测量行换算、
  尾形/秩/量纲/类型不兼容诊断、bool 兼容；
- 广播：`+ - * / ^`、2D 广播、标量/同形、缺测传播、布尔拒绝、实数组、形状不匹配、测量数组保留单位/源、
  测量数组相减自动换算、`a + 标量` 量纲不兼容；
- 一元负号：一维/嵌套/缺测/测量源保留、布尔拒绝、旧 VSeq 返回 None 且旧 `neg_vals` 仍工作；
- VSolution 分量索引（裸变量名、未知变量、非法实参）；VTable 列索引（列名/列位置/未知列/缺测/
  未选中/隐藏保留值）；VTable 迭代（行键、首列缺测、each 保键）；
- `r2_iter_items`/`r2_array_shape` 副本/`r2_array_is_rect` 自洽与畸形。

**未运行/未验证**：`run_cells` 端到端（依赖 A 的 parser/`EArrow`/ECompare 与 interp 接线）、
`moon test --target js` / `--target native`（B 任务只要求默认目标 `target/r2-b2`；最终平台构建由 lead 做）、
浏览器验收（非 B 范围）。

## 4. 依赖 A / lead 的接线（重要）

当前 b2 基于 `main 7afbad8`，`ast.mbt` **尚无 `EArrow`**，`interp.mbt` **尚无**两参 each、
`ECompare`、`EArrow` 求值，也**未调用**数组算术钩子。因此：

1. **`EArrow`**（lead 通知的最终形状 `EArrow(Array[String], Expr, Span)`，`x -> cond` params=["x"]，
   `{u,v,w} -> cond` params=["u","v","w"]）：合入 A 后，在 `r2_arg_is_predicate` 与 `r2_eval_predicate`
   增加 `EArrow` 分支：单参绑定整个元素；多参解构 `VArray` 行（或 `VSeq`）的 `data[0..k)`，任一绑定
   为 `VMissing` 则跳过该行；其余同命名谓词（返回 Bool/缺测跳过/非 Bool 诊断）。该适配只改
   `r2_arrays.mbt`，不碰 ast。**合入 A 后由我补并加 `(1..12)[i -> x[i] < 100]`、`b[{u,v,w}->u<2 && w==3]`、
   `a[x -> 0 < x <= 3]`、`a[small]` 的端到端测试。**
2. **数组算术接线**（A/lead 在 `interp.mbt` 改两处即可，本分支按约定未改 interp）：
   - `eval_expr` 的 `EBinop(op,l,r,span)`：`Ok(rv)` 后改为
     `match r2_try_array_binop(ctx, op, lv, rv, span) { Some(r) => r, None => binop_vals(ctx, op, lv, rv, span) }`
   - `eval_expr` 的 `ENeg(x,span)`：`Ok(v)` 后改为
     `match r2_try_array_neg(ctx, v, span) { Some(r) => r, None => neg_vals(ctx, v, span) }`
   - 旧 `VSeq` 全部保持原 `binop_vals` 路径（本模块对两侧均非 VArray 返回 None）。
3. **两参 each**（A）：`eval_call` 的 `each` 在 `args.length()==2` 时先 `eval_expr(ctx,args[1],scope)` 得 `VIter`，
   再调 `r2_eval_each_iter(ctx,args[0],iter,span,scope)`；三参保持旧 `eval_each`。
4. **索引/属性/迭代钩子** A 已在 `main 7afbad8` 接入（`EArray/EIter/EIndex/EProperty` 分支与
   `r2_eval_name_index` 回退）；`EArrow` 解析后通过同一 `r2_eval_index`/`r2_eval_name_index` 进入本模块。
5. **D 的表格字段**：当前实现只读 `TableData.row_keys/columns[].cells[].value/columns[].key/name`；
   若 D 合入后 `TableColumn/TableData` 追加字段，`r2_arrays.mbt` 无需改；本文件测试中手工构造
   `TableColumn`/`TableData` 的辅助 `b2_table()`/表格缺测用例需补新字段。
6. **C 的 Ctx/类型**：若 A 合入后 `Ctx` 增加字段，测试辅助 `b2_ctx()` 需补默认值（实现只用
   `env/formulas/cell/serial/indexes/depth/path`）。
7. 需要 lead 确认：验收是否要求字面量 `{1 m, 20 cm}` 自身统一单位（见 §2.6-1）；以及两参 each
   结果键是保留 `item.key`（当前）还是强制 `"1".."n"`。

## 5. 完成清单

- [x] P0 数组字面量/矩形/缺测/row_keys/proto/诊断 span
- [x] P0 1 起索引、多下标、子数组、区间、越界、旧文案
- [x] P0 `.len/.shape/.clear`（clear 原型/尾形/旧副本；写回 env）
- [x] P0 迭代器（range/数组/VSeq/VIter/表）快照、可复用、不写 env、保留名诊断
- [x] P0 两参 each（VArray 结果、串行测量源、不泄漏、错误定位、索引栈清理）
- [x] P0 命名谓词筛选（true/false/缺测/非 Bool/错误定位）；EArrow 适配待 A 合入
- [x] P1 拼接（+ 首轴、尾形、单位换算、源保留、连续键）、广播、一元负号、VArray/VSeq 边界
- [x] VTable 列索引/表迭代、VSolution 分量索引（可选能力）
- [x] 46 个新单元测试 + 旧 75 全过；`moon check` 0 errors；devlog
- [ ] A 合入后：`EArrow`/解构谓词 + `run_cells` 端到端回归 + 按需补 `Ctx`/表格字段
- [ ] A/lead 接线 `r2_try_array_binop`/`r2_try_array_neg` 后：`run_cells` 端到端拼接/广播/负号验证
