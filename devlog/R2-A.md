# R2-A 开发日志(语言核心)

分支 `r2/a-language`,worktree `.r2-worktrees/a`,基线 = lead 接口提交 `7afbad8`。

## 1. 基线与旧串记录

- 基线:`moon check` 0 errors(103 条既有 warning);`moon test --target-dir target/r2-a`
  75 passed / 0 failed。
- 旧串 `x^5 4 x^4 x` 的原始行为(临时探针实测,已删除):
  - 未定义 x:`errors=1 [code=syntax line=1 c5-6 msg=这里有多余的内容(一个单元格只能包含一个语句)]`
    ——`x^5` 之后 `4` 被当作多余内容。
  - `x=2` 之后:`[code=undefined line=2 c1-2 msg=未知的单位 x,最近的候选:g、m、s]`
    ——`4 x` 被当作"数值 空格 未知单位"。
  - `2x`(数值紧邻名称)报"数值与单位之间需要空格";`f[1][2]` 报"不支持连续调用或索引";
    `2(3)` 报"不支持隐式乘法,请写显式 *"。

## 2. 已实现(全部有 tests_r2_lang.mbt 可重放测试)

### §1 隐式乘法与单位消歧
- 相邻因子隐式乘法(空格/换行不结束语句);幂右结合且优先于乘法;显隐乘除同级左结合。
  `x^5 4 x^4 x` 在 x=2 得 4096;未定义 x 报"未定义的名称 x"(求值从左到右,首个 x 定位)。
- 相邻数值字面量不拼接:`2 3` 在解析层报"相邻的两个数值之间缺少运算符,试试 2*3"。
- 单位只在「数值 + 空格 + 完整匹配注册表单位」或「数值 + @单位」后缀位置识别;
  `2cm` 保留旧"需要空格"诊断;`4 x`、`2 msample`、`2x1` 不再当单位,按整名走隐式乘法
  (不拆前缀);`2 m` 米、`2*m` 变量、`2 m^2` 面积、`2 @m`/`2 @cm`/`2 @m/s` 显式单位。
- 结构化解释接口:`pub fn analyze_number_names(cell, src) -> Array[NameRead]`
  (name / read_as = "unit"|"variable"|"explicit_unit" / unit_text / dim_key / 位置),
  供预览、补全、表格共享同一解析结果;同名绑定的改写建议由 UI 结合自身作用域判断
  (核心不读环境,见边界)。

### §2 布尔、比较链、绝对值
- `true`/`false` 布尔值;保留字 true/false/in/and/or/xor/not/var(完整词、区分大小写),
  禁止用作变量/形参/公式名/迭代名;index/origin 不受影响。
- `&&`/`and`、`||`/`or`、`!`/`not`、`xor`;`!=` 词法优先于 `!`,仅独立二元。
  优先级:数值 > 比较链 > not > in > and > xor > or > 箭头。
  注意:R2 明确"与、异或、或"依次变松,故 `false && true xor true` = (false&&true) xor true = true。
- `&&`/`||` 短路:`false && 未定义名` → false、`true || 未定义名` → true,未定义支不求值;
  xor 二元不短路(两侧都求值)。操作数非布尔报 params("条件必须是布尔值")。
- `==` 条件相等进比较链 `ECompare(operands, ops, span)`;`=` 仍是赋值;solve/nsolve
  第一参数(含其内 `{...}` 数组元素)中 `==` 仍构造 `EEq`(与 C 对齐,C 同时兼容二元
  ECompare==)。
- 比较链:全升/全降/穿插 == 同向(== 不重置方向);`1 > x < 2`、`1 < x == y > 2` 在
  转向符处报 syntax(定位到该运算符),hint 建议拆 `&&`;`!=` 进链报错。
  操作数从左到右各求值一次,相邻对惰性短路(遇假即停,后续操作数不求值)。
- 比较语义:数值/测量量按规范中心值比较,同量纲即自动换算(1 m > 90 cm);量纲不兼容
  报 dimension;布尔只支持 ==/!=。
- 绝对值:`abs[x]` 与 `||x||` 统一解析为 `ECall("abs",[inner])`;显式 `l||`/`r||`
  (标识符恰为 l/r 且紧邻 `||`,无空格)。需要操作数的位置 `||` 开绝对值;无待闭时
  `||` 为逻辑或;待闭时同层从最长到最短试探合法配对(有界:候选≤32、试探预算 48/语句,
  无指数回溯),内部须恰好停在指定闭符;不越括号/参数边界(候选扫描在同层深度进行)。
  四条规范示例全部有测试(求值部分依赖 C 的 abs 钩子,stub 时跳过,解析层断言始终执行)。

### §3 预声明、保留名、续行
- `var x`、`var d @m`、`var t @s`:env[name]=`VVar(VarInfo)`(未赋值读取报
  "已声明但尚未赋值",不等于零);声明语句输出 VVar(builtin 的 JSON/debug 已支持)。
  量纲持续约束:赋值时按声明单位 `m_convert` 换算(3 cm → 0.03 m),改量纲或裸数赋值
  报 dimension;约束存于 `env["$decl$"+名称]`(用户名不可能含 `$`,无碰撞),已赋值后仍生效。
- `fn lookup_decl(ctx, name) -> VarInfo?` 供 C 的量纲推断读取声明。
- 普通赋值无预声明时行为不变(不引入量纲检查)。
- 内置名扩充(ASCII 大小写不敏感):min/max/abs/ln/exp/e/sin/cos/tan/asin/acos/atan、
  solve/nsolve/each/scatter/table,加原有 pi/sqrt;`e` 为欧拉常量(VReal(2.718281828459045),
  同 pi 路径),`e^x` 可用,`1e-3` 词法不受影响,`2e` 解析为 2*e。
- 续行:核心按"括号/数组/绝对值未闭合或行尾运算符/箭头时不结束语句"工作 —— lexer 本把
  换行当空白,新增语法全部支持跨行(有测试);注释不参与配对。一个单元格一条完整顶层
  语句的旧规则保留。前端回车规则属 E 的边界。

### §4/§6 解析形状(供 B/D)
- `{...}`/嵌套 `EArray`、`_` 显式缺测(EMissing);`a[1]`/`b[2,3]`/`a[small]` 走
  `ECall`→r2_eval_name_index,`b[2][3]`/`(1..12)[…]` 走 `EIndex`→r2_eval_index;
  `.len/.shape/.clear` 为 `EProperty`;`n in collection` 为 `EIter`;
  谓词箭头为新增节点 `EArrow(Array[String], Expr, Span)`(解构展平为名字表);
  `each[body, n in …]` 两参:eval 第二参得 VIter 后调 `r2_eval_each_iter`,三参旧形式不变。
- `table[...]` 解析:按源文换行分行(行内括号未闭合自动续行)、首行为域、其余行
  "表达式[, 约束]"(最外层逗号切分),产出 `TableNode{domain_text, domain_line, columns,
  raw}`,列 key "c1","c2",…,line/col_start/域与列的源文切片均按 lead 约定;求值走
  r2_eval_table(D)。`scatter[...]` 参数原样进 r2_eval_scatter。

### LaTeX
- 新节点照排:比较链 `\lt/\leq/\gt/\geq/=/\neq`、`\neg`、`\land/\lor/\oplus`、
  `\in`、`\mapsto`、`\{…\}`、下标 `[…]`、`.attr`、`\left|…\right|`(abs)、
  `\text{true}/\text{false}`、`\square`(缺测)、`\text{var} x \mathrm{m}`、
  `\text{table}[域]`;旧 latex 测试全部不回归。

## 3. 实际命令与结果

```text
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check                          # Finished. 0 errors(103 warnings,均为既有未接线项)
moon test --target-dir target/r2-a  # Total tests: 100, passed: 100, failed: 0
moon info                           # 仅 src/core/pkg.generated.mbti 增 analyze_number_names/NameRead
```

100 = 旧 75(其中 3 条按 lead 裁决最小更新,R2 supersedes,见下)+ 新 25
(tests_r2_lang.mbt)。lead-acceptance 48 / e2e 未在本 worktree 运行(JS 内核重建由 lead
统一做)。

## 4. 对旧测试的最小更新(lead 裁决 2026-12-26:R2 supersedes)

- tests_lang "未定义名称与未知单位":`2 xx` → `2 @xx`(`2 xx` 现按隐式乘法报未定义名,
  未知单位诊断改由 @ 形式覆盖)。
- tests_lang "数值与单位之间需要空格;隐式乘法禁止":更名并注明 supersede —— `2(3)` 现为
  6;`f[1][2]` 解析合法(B 未合入时索引钩子 stub,合入后报 undefined f);`2cm` 与 `2 3`
  两条断言保留。
- tests_lang "多行单元格":`a = 1 2` 的断言由"一个语句"改为"缺运算符"(新诊断更精确,
  仍是 syntax);`each[i^2, i]` 因成为合法两参形式,改用 `each[i^2]` 验证参数数目诊断。

## 5. 边界与未完成(需接线/后续)

1. **r2_try_array_binop / r2_try_array_neg 未接线**:按 lead 指示不在 A 分支调用,待
   A+B 合入后由 lead 在 `binop_vals`/`neg_vals` 顶部接 Some=>return。
2. **C 侧**:min/max/abs/ln/exp/tan/asin/acos/atan 与 nsolve 仍为 "尚未接入" stub;
   `solve[{…},{…}]` 现在把数组内 `==` 解析为 EEq,二元 `ECompare(ops=["=="])` 也请兼容。
   abs 的四条规范示例测试在 C 实装前按 stub 跳过。
3. **B 侧**:数组/迭代/索引/属性钩子为 stub;`EArrow` 已就绪(单参绑元素、解构多参),
   B 绑定参数到临时 scope 后对 body 调 eval_expr 即可。
4. **同名绑定的一键改写**:`analyze_number_names` 提供静态读法;与 env 绑定的冲突标注
   需要 UI(或后续在 run 结果层)结合作用域完成,核心暂不做动态消歧。
5. **abs 最长配对**:同层候选闭符按"最长优先、失败回落更短"的有界试探实现,显式 r||
   可提前闭合;预算耗尽退化为最短配对。规范四例与嵌套/歧义用例全过;极端病态输入在
   预算内给出"未正确闭合"诊断并提示 l||/r||/or。
6. `2 m` 与同名变量 m 并存时,`2 m` 恒为单位(旧规则+R2),如需引用变量必须写 `2*m`;
   `2 m` 跨行接名称(下一行以名称开头)仍按单位读法,前端换行提交策略由 E 把关。
