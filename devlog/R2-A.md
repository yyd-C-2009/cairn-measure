# R2-A2 开发记录（语言核心备份分支）

> **归档状态（lead 裁决，2026-12-26 晚）**：本分支是 A 的**并行备份**，**不再合并/
> 不进入 main**；首选 A 已完成并正式合入 main（`b5be927`，其自测 100/100 绿）。
> A2 的交付保留在此分支供备查/回退参考，**未合入、未在 main 上验证**；以下“未完成
> 边界”（§5）尤其 B/C/D 真值与跨模块集成结果不得当作已通过。分支工作区干净，
> 代码提交 `0284cf9`、记录提交 `dc151a1`（本归档说明提交在其后）。

分支：`r2/a2-language-fallback`（worktree `.r2-worktrees/a2`，基线 main `7afbad8`）。
范围：R2 §1/§2/§3 语言核心 + A 负责的数组/迭代/箭头/`table` AST 语法。
> 本分支的 B/C/D 钩子仍是 `7afbad8` 的占位实现；依赖它们的**运行值**用显式
> stub-skip 记录，未冒充通过（见 §4）。

## 0. 旧错误记录（改前）

- 基线：`moon check` 0 errors；`moon test --target-dir target/r2-a2` = **75 passed / 0 failed**。
- 原串 `x^5 4 x^4 x`：
  - 旧词法 token：`x`、`^`、`5`、`4`、`x`、`^`、`4`、`x`、EOF（空格只是 gap）。
  - 旧语法层在 `x^5` 后把空格后紧跟的 `4` 当多余内容：`syntax`，cell `b`，
    line 1，**col 5–6**，消息“这里有多余的内容(一个单元格只能包含一个语句)”。
  - 修复后：等价 `x^5*4*x^4*x`；`x = 2` 时 `4096`；未定义 `x` 报
    `undefined` “未定义的名称 x”（不再当单位，也不返回 0）。
- 旧 `2(3)` / `f[1][2]` 分别是“隐式乘法禁止”/“不支持连续调用或索引”的 syntax；
  R2 要求分别改为隐式乘法（`2(3)=6`）与 `EIndex(ECall("f",[1]),[2])` 后缀链。
- 旧 `2 xx` 报“未知的单位 xx”；R2 要求数字后未知名按变量乘法，故现在是
  `undefined` “未定义的名称 xx”。未知单位改由 `2 @xx` 验证。

## 1. 旧测试的 R2 取代（最小改动，仅 `src/core/tests_lang.mbt`）

lead 已授权只改冲突断言；其余旧断言不删。实际改了 2 个测试、未改断言数：

1. `"数值与单位之间需要空格;隐式乘法禁止"` → 改名
   `"R2 隐式乘法:相邻因子与索引链;单位仍需空格(取代首轮禁止规则)"`：
   - `2cm` 仍 `syntax` 且含“空格”（保留）；
   - `2(3)` 改为 `6`；
   - `f[1][2]` 改为断言 AST `EIndex(ECall("f",…),…)`（不再依赖 B 的实现细节）；
   - `2 3` 仍 `syntax`，新增含“缺运算符”。
2. `"未定义名称与未知单位"`：
   - `2 xx` 改为 `undefined` + 含“未定义的名称 xx”（R2 取代）；
   - 新增 `2 @xx` 断言未知单位诊断（覆盖原测试意图）。

`moon test` 其他旧测试全部原样保留；最终 **102 passed / 0 failed**（75 旧 + 27 新）。

## 2. 实现清单（全部已落盘）

### P0
- **隐式乘法**：`parse_mul` 中与 `*` `/` 同级左结合；右端可为标识符/调用、`(`、`{`、
  显式 `l||` 以及数值/表达式（`x^5 4 x^4 x`）；相邻两个**裸数值字面量**报
  “缺运算符:相邻数值字面量不能拼接;一个语句只能包含一个表达式…”，位置在右侧字面量。
  幂仍右结合且紧于乘法（`2 x^2 = 2*(x^2)`、`2^3 4 = 32`）；空格不结束语句；
  直接相邻 `2x`、`2(3)`、`(1+2)(3+4)` 均可。
- **单位消歧**：`after_number` 只在“空格 + 完整注册表单位”时按单位解析（`2 m` 即使
  `m` 已绑定仍是米）；`2*m`/`2 * m` 是变量；`2 m^2` 面积；新增 `@` token，
  `2 @m`、`2@m`、`2 @m^2`、`2 ± 0.1 @m` 为显式单位；`2 m x` = `(2 m)*x`。
  `2cm`/`2m` 保留首轮“数值与单位之间需要空格”诊断（R2 未要求无空格单位写法；
  明确单位请 `2 @cm` 或 `2 * cm` 变量乘）。`x1`、`msample` 不拆单位前缀；
  `2 x`/`4 x`/`2 xx` 未知时是 `undefined` 变量诊断。
- **布尔/词法**：`true`/`false` 字面量（ASCII 大小写不敏感）；`&& || ! !=`、
  `< <= > >=`；`and or xor not in` 整词关键字；`!=` 在 `!` 之前识别；
  优先级 数值 > 比较链 > 非 > and > xor > or > 箭头；`&& ||` 短路、`xor` 二元、
  条件必须 Bool（非 Bool 报 `params` 并指向操作数）；`=` 仍赋值；
  `==` 条件相等，旧 solve 首参单 `==` 仍生成 `EEq`；`e` 常量（`e^x`、`2 e`、`2e`
  为 `2*e`；`1e-3`/`1.2e+4` 仍科学计数）。
- **比较链**：`ECompare(operands, ops, span)`；全升/全降/穿插 `==` 同向；`==` 不重置
  方向；转向定位到转向处运算符（`1 > x < 2` 的 `<` col 7–8；`1 < x == y > 2` 的
  `>` col 12–13）并提示用 `&&`；`!=` 仅独立二元（链中报错并定位）；链从左到右，
  首个为假即短路；**中间项只求值一次**（用直接构造 `Ctx` + `f[x_]:=x` 的
  `ctx.serial` 计数验证：`1 < f[2] < 3` → serial 1，`0 < f[1] <= f[2] < 4` → 2，
  `1 < f[2] == 2 < 3` → 1，`0 < f[0] <= 3` → 1）。
  数值比较兼容 int/real；测量按规范值比较并先校验量纲（`1 m < 200 cm` true，
  `100 cm == 1 m` true，`1 m < 2 s`/`1 m < 2` 报 `dimension`）；
  `== !=` 支持 Bool 与 Bool；Bool 不能比大小、不能与数混比。
- **each 两参**：`eval_each` 先 `eval_expr` 第二参；`VIter` 调 B 的
  `r2_eval_each_iter(ctx, body, iter, span, scope)`；三参旧语义/旧校验保持不变。
  兼容首轮测试：`each[i^2, i]`（未定义裸变量）仍报 `params`；`each[i^2, 5]`、
  `each[i^2]`、四参也 `params`。`eval_call` 的 math/solve/nsolve/each/scatter
  路由保留；`e`/`table` 误作函数调用有明确诊断。
- **保留名**：`reserved_kind` 扩展为 true/false/in/xor/and/or/not + pi/e + 新旧内置
  （solve/nsolve/each/scatter/table/sqrt/sin/cos/tan/asin/acos/atan/ln/exp/abs/min/max），
  ASCII 大小写不敏感；赋值、`var`、形参、公式名（table 公式名走其专门语法报错）、
  迭代名均拒绝；`index`/`origin`/`android`/`orders`/`notable`/`inbox`/`truex` 可用；
  整词匹配，不拆前缀。
- **`var` 预声明**：顶层 `var x`、`var d @m`、`var t @s`、`var v @m/s` →
  `SDecl`；输出 `VVar(VarInfo{name, unit, unit_text, dim_key})`（如 `m`、`m^1`、
  `m/s`、`m^1 s^-1`）。未赋值读取报 `undefined` “变量 x 已声明但尚未赋值,未赋值不是 0”。
  赋值：可换算（`var d @m; d = 200 cm` → 存/显示 2 m；`var d @cm; d = 1 m` →
  100 cm），不可改量纲（`d = 3 s`、`var x; x = 2 m`、`var d @m; d = 3` 均
  `dimension`，失败不提交）；bool 等报 `params`；普通赋值不受声明约束；
  `SDef` 覆盖时清声明；重复 `var` 覆盖值并回到未赋值。
  **不新增 Ctx 字段**（否则旧 `tests_lang` 的 `Ctx` 字面量编译失败）：
  声明元数据存 `env["$decl$"+name]`（`$` 不可能出现在标识符中，用户不可碰撞），
  实际值存 `env[name]`：未赋值 `VVar`；赋值后 `VMeasure`（已换算到声明单位）或
  无量纲声明的 `VInt/VReal`/无量纲 `VMeasure`。C 的 `ctx.env.get(name)` 读取
  VVar/VMeasure 的既有实现无需改（C 已确认不读 `$decl$`）。

### P1
- **绝对值**：`abs[x]` 由 C `r2_eval_math`；`||…||` 解析为 `ECall("abs",[inner],span)`
  （不新增 AST 变体，避免破坏 B/C/D 的穷举匹配），走同一 C 钩子。
  显式 `l||`/`r||` 词法先于标识符识别（`l||`/`r||` 紧邻、小写）；操作数位置 `||`
  开绝对值，操作数完成且无待闭时 `||` 是逻辑或；待闭时同层按**最长合法**候选配对
  （内部限数值表达式、匹配右端后必须是合法续接 token、不跨 `,`/`)`/`]`/`}`/箭头/
  参数边界）；对嵌套显式 `l||…r||` 计数配对；候选尝试有 `abs_budget`（2048）上限，
  不做指数回溯；失败/歧义提示 `l|| … r||` / `or`。
  解析形状覆盖：`||-3|| + ||-2||`、`l|| -2 + ||-3|| r||`、
  `||-2|| > 1 || ||0|| > 1`、`l|| -2 r|| + 1`、`a[||-2||, 3]`、
  `||-2|| ^ 2`、`false || ||-2|| > 1`、`||-2|| > 1 and ||0|| < 1`；
  拒绝/提示：`||`、`||-2`、`r|| 3`、`l|| 3`、`l|| 3 ||`、`a[||x, y]`、
  `l|| -2 + ||-3 r||`。
- **数组/迭代/表 AST**（供 B/D 消费）：
  - `{...}` → `EArray(Array[Expr], Span)`，支持嵌套/测量量/`_`；空 `{}`、
    开头/连续逗号、尾逗号、缺少 `}`、`{1 2}` 均有明确 `syntax`/“缺运算符”诊断。
    `_` 为独立 token → `EMissing`（`_x` 仍非法；形参 `x_` 语义不变）。
  - `ident[args]` 首后缀仍 `ECall`（B 的 `r2_eval_name_index` 接管）；
    `b[2][3]` → `EIndex(ECall("b",[2]),[3])`，`b[2,3]` → `ECall("b",[2,3])`，
    多后缀连续 `EIndex`。`a[]`/`a[1,]` 有诊断。
  - `.len/.shape/.clear` → `EProperty(base, prop, span)`；支持 `a.shape[1]`、
    `b[1].len.clear`；未知属性/缺属性名报 `syntax`。
  - `i in collection` → `EIter(name, expr, span)`（`in` 不参与比较；RHS 可为
    `1..4`、`a`、`{…}`、`(1..12)[…]`）；`each[v^2, v in a]`、`each[f[n], it]` 形状正确。
  - 箭头：**`EBinop("->", lhs, cond, span)`**（不新增节点）；`lhs` 可为
    `EVar` 或解构 `EArray([u,v,w])`，`cond` 为 `ECompare`/`EBinop("&&"|"||",…)`；
    `x -> 0 < x <= 3`、`{u,v,w} -> u < 2 && w == 3`、`a[x -> 0 < x <= 3]`、
    `a[small]`、`(1..12)[i -> x[i] < 100]`、`a[x -> x < 1 or x > 3]` 均按此形状。
    箭头作为普通值求值会报 `params`（只用于索引/筛选实参）。
  - 数组/索引/属性/迭代运行值由 B 钩子负责；本分支仅解析形状 + stub-skip。
- **`table[...]`**：在 `parse_cell_source`/`parse_expr_source` 入口先按原始字符串扫描
  （保换行/行列），顶层 `table[…]` 或 `name = table[…]` → `ETable(TableNode, Span)`。
  `TableNode`：`domain_text`（首行去缩进/首尾逗号/包裹方括号，仅 `变量 in 集合`）、
  `domain_line`（源文 1 起行号）、`columns`、`raw`（`table[` 到闭 `]` 的完整源文）。
  每列：`key="c1","c2",…`；`source` 仅表达式去首尾空白（内部空白/括号内换行保留）；
  `constraint` 为 `Some(文本)` 或 `None`（空约束/仅尾逗号→None）；`line` 为 cell
  源文 1 起行号；`col_start` 为表达式首非空白字符在源文该行的 1 起码点列。
  首个最外层逗号分 expr/constraint；最外层换行分列（括号内换行属于同一列表达式）；
  空行忽略；`#` 注释不参与括号/逗号/闭合配对；后续 `]` 结束；首行尾逗号可选；
  `t in {0.1,0.2,0.5}` 等集合内逗号不分列。诊断：空/`table[]`（缺定义域）、未闭 `]`、
  `]` 后多余、嵌套 `1 + table[…]`、赋值右侧 `] + 1` 均有定位。
- **LaTeX**：`EBool`→`\text{true/false}`；`ECompare`→`< > \le \ge = \ne`；
  `&&`/`and`→`\land`，`||`→`\lor`，`xor`→`\oplus`，`not/!`→`\neg (…)`；
  `->`→`\to`；`abs[x]` 与 `||x||`→`\left|…\right|`；
  `EArray`→`\{…\}`；`EIndex`→`base[i][j]`；`EProperty`→`base.\text{len}`；
  `EIter`→`name \in coll`；`EMissing`→`\_`；`SDecl`→`\text{var}\ x \mathrm{m}`；
  `ETable` 占位 `\text{[table]}`（真实表格 LaTeX 由 D 负责）。
  旧赋值/测量/公式/`solve` LaTeX 不回归。
- **e 常量**：`EVar("e")` 求值为 `2.718281828459045`；`pi` 旧行为不变；
  `e`/`pi` 不可定义/不可当未知量；`e[...]` 报“常量不能调用”。

### P2（本轮已做的部分）
- **续行核心**：lexer token 行号检查 `lex_validate_newlines`：括号/数组/显式或隐式
  绝对值未闭，或行尾为运算符/箭头/`in`/and/or/xor/not/`@`/`var`/`,` 时允许换行；
  其余顶层换行即语句结束，换行后还有内容报 `syntax`“换行后还有内容:一个单元格只能
  包含一个语句”，定位下一行开头。验证：`x = 1 +\n 2`、`a = (1 +\n 2)`、
  `f[t_] :=\n t^2`、`(1 + 2\n) * 3`、多行数组、`x ->\n x > 1`、
  `||-2\n+ 3||`、`l|| -2\n+ 3 r||`；拒绝 `a = 1\nb = 2`、`a = 1\n+ 2`、`x = 2\ny = 3`。
  注释不参与括号配对（括号内 `# )` 不提前闭合）。
  实现用 TOrOr 计数奇偶近似“隐式绝对值待闭”，极端混用逻辑或/绝对值的跨行配对
  仍以 parser 的实际配对/报错为准；`||-2||\n+ 1` 因闭符 token 也是 TOrOr 会被宽松放行。

## 3. 跨模块接口（供 lead/B/C/D）

- **B**：`EArray`/`EIndex`/`EProperty`/`EIter` 形状如上；`a[args]` 首后缀 `ECall`；
  `b[2][3]` 为 `EIndex(ECall(...),…)`。箭头 `EBinop("->", EVar|EArray, cond, span)`；
  `small` 直接 `EVar`。`each` 两参 `ECall("each",[body, EIter|EVar it])`，A 先
  `eval_expr` 第二参，`VIter` 后调用 `r2_eval_each_iter`；`r2_eval_iter` 负责
  `EIter`。所有数组/索引/属性/迭代的**运行值**在本分支是 B 占位 → 测试 stub-skip。
- **C**：旧 `solve[eq,var]` 首参单 `==` 仍 `EEq`（旧 `eval_solve` 路径不变）；
  `solve[{eqs},{vars}]`/`nsolve[eq,{…}]` 的方程是 `ECompare([lhs,rhs],["=="])`；
  声明证据：未赋值 `env[name]=VVar(unit=声明单位)`，赋值后
  `env[name]=VMeasure(unit=声明单位)` 或无量纲 `VInt/VReal`/`VMeasure([])`；
  `$decl$` 保留键 C 不读。`EVar("e")` 在 A 的 `eval_expr` 为常量；C 求解器内
  `EVar("e")` 由 C 自己识别（C 已确认）。`abs`/`min`/`max` 等由 `r2_eval_math` 分发；
  bars 也走 `ECall("abs",[inner])`，C 已确认 `abs(int)` 返回 VInt、测量保留单位/源。
  在 C 未合入的本分支，`abs[-3]` 等返回占位“尚未接入”；`r2l_num` 兼容 VInt/VReal。
- **D**：`ETable` 字段/行号列号约定见上；`domain_line`/`columns[i].line` 是 cell 源文
  1 起行号；`col_start` 是源文该行 1 起码点列（表达式首非空白）；`key` 稳定
  `c1,c2,…`；`constraint` 空→None；`raw` 完整 `table[...]`。`table` 作为 `SExpr` 或
  `SAssign(name, ETable)` 顶层出现；不能嵌在其它表达式。`r2_eval_table` 仍为占位
  （`table 尚未接入`），端到端运行待 D 合入。
- **E/UI**：`SDecl` 结果 `VVar` 的 JSON 已由 builtin 输出 `name/unit/assigned/state`；
  `var` 未赋值读取诊断、赋值后 `VMeasure` 仍可显示；数组/迭代/表的 `value_kind`
  由 B/D 的 Value 提供。

## 4. 实际命令与结果（未夸大）

在 `.r2-worktrees/a2`，每次修改后均运行：

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check --target-dir target/r2-a2
moon test  --target-dir target/r2-a2
```

- 改前基线：`moon check` 0 errors（117 warnings）；`moon test` **75 passed / 0 failed**。
- 实现完成（提交 `0284cf9` 前）：`moon check` **0 errors**（约 100+ warnings，均为既有/
  未使用/占位相关的 warning，无 error）；`moon test` **102 passed / 0 failed**
  （旧 75 + `tests_r2_lang.mbt` 新增 27；旧测试 2 处按 R2 最小更新，见 §1）。
- `moon test --target js` / native 发布构建、`node scripts/build-kernel.mjs`、浏览器/
  e2e 验收**未在 A2 分支运行**（属于 lead 集成阶段；A2 仅用 native 测试目标）。

## 5. 未完成 / 边界（必须合入后由 lead 复核）

1. **B/C/D 占位导致未真跑的运行值**：
   - `abs[...]` / `||…||` 的数值与测量运行值（需 C 的 `r2_eval_math`）；
     `tests_r2_lang` 的 bars 运行值测试仅在 `abs[-3]` 返回占位“尚未接入”时跳过，
     否则断言 `5`、`1`、`true`、`3`、`2 m`（C 的 abs(int) 返回 VInt 已兼容）。
   - `each[表达式, 迭代器]`、`it = n in 1..4` 的运行值（需 B 的 `r2_eval_iter`/
     `r2_eval_each_iter`）；占位时跳过，合入后断言 `[1,4,9]`（VSeq 或 VArray 均接受）。
   - 数组/索引/属性（`VArray` 求值、`.len/.shape/.clear`、`b[2][3]` 运行）、
     `table[...]` 端到端 `r2_eval_table`、`solve`/`nsolve` 新路径运行值——本分支
     只验证解析/AST/诊断或 stub-skip；需 lead 合入 B/C/D 后 `git merge main` 再跑
     真值矩阵。C 的求解器端到端（含 `var d @s`、`e`、bars）也待合入验证。
2. **P2 语义元数据**：同名单位绑定提示（`2 m` 即便 `m` 是变量仍是米）的“解释 +
   一键改写”UI 元数据、补全所需的分析接口**未实现**；当前只保证 `2 m` 语义与
   词法/解析不破坏。若 E/lead 需要该元数据，需另定公共函数/字段（A2 未擅自新增）。
3. **`table` 单行多列**：按 R2“换行最外层分列”只支持换行分列；单行 `table[n in 1..3, x[n], y[n]]`
   会把逗号后内容当首列约束/无法分成多列，不保证；首行尾逗号可选已支持。
4. **`table` 诊断列**：`columns[i].col_start` 为精确源文列；`domain_text` 按契约去
   缩进后，D 当前 `r2_map_diag` 用 domain 内相对列映射，首行缩进时其诊断列可能偏小
   （行号正确）；这是 D 侧已知映射方式，A 未改 D。
5. **`_` 比较**：A 对 `_ < 3` 等直接比较报 `params`“缺测不能参与比较”；B/D 的筛选/
   表格需在调用前跳过缺测或按各自策略处理（未在本分支跑 B/D）。
6. **`2cm`/`2m` 保留旧空格错误**：若验收期望 `2m` 隐式乘变量需另行裁决（R2 未列此
   写法；`2 x`/`4 x`/`2x` 已是变量乘；`2 @m` 是无歧义单位；`2 m` 是米）。
7. **`2e`**：词法从“指数不完整”改为 `2*e`（e 常量）；`1e-3`、`1.2e+4` 保持科学计数。
   若旧任务依赖 `2e` 报“指数不完整”，属于 R2 e 常量后的行为变化（旧 75 未覆盖）。
8. **`each[i^2, i]`** 仍按首轮测试报 `params`（未定义裸变量）；两参第二参为
   已定义 `VIter`/`EIter` 才走钩子。
9. **续行**是核心接受/边界诊断，不是编辑器层“未完成表达式等待输入”；UI 层的
   自动续行交互由 E/lead 负责。
10. 未改 `ast.mbt`（无需追加节点；箭头用 `EBinop("->")`、bars 用 `ECall("abs")`）；
    未改 `r2_*` 钩子/`value.mbt`/`builtin.mbt`/`protocol.mbt`；未改其他 worktree/主工作树；
    未 push。
11. **归档时知悉但未修的风险（因 lead 通知停止扩展）**：
    - `scalar_binop` 仅在“测量量参与”分支前检查 VFormula，没有在纯数值分支前统一
      拒绝 Bool/VMissing 等非数值；按代码阅读 `true + 1`、`2 * false` 会落入 `_` 分支
      把 Bool 当 0.0 参与实数运算而不是报 `params`。**未加测试、未修**；若启用本备份，
      应在 `binop_vals`/`scalar_binop` 入口先要求两侧为数值/测量/序列再运算。
    - `and/or/xor` 的保留名检查在 parse 层已覆盖，但 `tan in 1..3` 这类 **`i in`
      左侧为保留名**（非关键字）在 A2 解析层未额外拒绝（`each` 三参索引名有拒绝；
      B 的 `r2_eval_iter` 是否拒绝未在 A2 验证）。若启用备份，建议在 `parse_cmp`
      的 `in` 分支与 `parse_arrow` 绑定处补 `reserved_kind` 检查。
    - `!`/`+` 一元前缀作用于非数值（如 `+true`）未单独类型拒绝；`-true` 会报 params。
    以上均未在 A2 测试中覆盖；A 已合入并绿，故按 lead 指示不再扩展本备份。

## 6. 提交

- `0284cf9` feat(r2-a2): 隐式乘法/单位消歧、布尔比较链、绝对值、var 预声明与
  table/数组 AST（`src/core/{lexer,parser,interp,latex}.mbt`、`tests_lang.mbt` 最小
  R2 更新、`src/core/tests_r2_lang.mbt` 新增 27 项）。
- 本 devlog 的提交见其后 `git log`（文档提交不改变代码/测试）。
- **归档**：`dc151a1` 记录实现/测试/边界；后续仅追加“备份归档、不合并”的说明
  （首选 A `b5be927` 已合入 main，A2 不再合入、不再扩展）。代码提交 `0284cf9`
  干净、分支未 push、无未提交改动。
