# R2-B 开发记录:数组、数列、索引、迭代器与行键

分支 `r2/b-arrays`(worktree `.r2-worktrees/b`,基线 7afbad8)。
所有权:`src/core/r2_arrays.mbt`、`src/core/r2_array_types.mbt`、`src/core/tests_r2_arrays.mbt`
(任务板写的是 worktree 根下 `tests_r2_arrays.mbt`;因 MoonBit 测试必须位于包内且首轮测试
都在 `src/core`,实际落在 `src/core/tests_r2_arrays.mbt`,请 lead 知悉)。

## 实际命令与结果(本 worktree)

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check                        # 0 errors(约 100 条既有告警,基线为 117 条告警 0 错误)
moon test --target-dir target/r2-b
# Total tests: 103, passed: 103, failed: 0.(基线 75 + 新增 28)
```

未运行浏览器/e2e/lead-acceptance(依赖 A 的 parser 与集成,不属于本分支可验证范围)。

## 已完成并独立验证(直接构造 AST/Value/Ctx 单测,28 个新测试)

1. **数组字面量 `{…}`**:`r2_eval_array` 构造 `VArray(ArrayData)`;一维/多维 shape、
   首轴行键 `"1".."n"`;`{}` 为空数组(shape [0]);裸范围元素展开(`{1..4}`)。
2. **矩形校验**:嵌套行形状不一致报具体行("第 2 行形状与第 1 行不一致:3 与 2"),
   标量混行报"第 2 行是标量";总叶子数上限 10000(limit)。
3. **显式缺测 `_`**:兼容 `EMissing` → `VMissing`,保留位置;缺测位置普通访问返回
   缺测;JSON/debug 输出 `_`。
4. **同质单位统一**:整棵子树测量量须同量纲(`r2_scan_dims` 递归收集),目标显示单位取
   第一个测量量,`m_convert` 换算(规范值与误差来源不变);纯数与非无量纲测量量混排、
   量纲不同报 dimension,嵌套诊断带行号。
5. **索引 1 起**:`r2_eval_name_index`(A 对 `name[…]` 的入口,含 ECall 编码)与
   `r2_eval_index`(后缀 `b[2][3]`、链式 EIndex、裸范围基 `(1..12)[…]` 物化)。
   整数位置、多下标逐轴、索引不足返回子数组(整行,行键保留)、越界/空数组/类型诊断
   (params);`VSeq` 不可索引——旧"不是公式,不能调用"诊断原样保留。
6. **区间选取**:裸范围实参展开为位置列表,越界报错,空区间得空数组,行键保留、
   位置重排;区间结果可继续索引。
7. **谓词筛选**:两种形状——裸名解析为公式(`a[small]`,要求恰好一形参、无回写)与
   `模式 -> 条件`。当前 AST 以 `EBinop("->", 模式, 体)` 兼容实现;A 合入
   `EArrow(names, body, span)` 后在 `r2_parse_pred` 增加
   `EArrow(names, body, _) => Some(PNames(names, body))` 一个分支即可(绑定逻辑相同)。
   单参绑当前元素,多参解构当前一维 VArray 行(长度不符报"解构行长度 3 与模式 2 不一致"),
   占位空名不绑定,保留名拒绝。条件体由 `r2_pred_expr` 求值:就地实现 ECompare 链
   (相邻合取、每操作数只算一次、量纲一致才可比较)、`&&/||/and/or/xor/not` 短路、
   其余表达式交给通用求值并要求 VBool。筛选保持原顺序与原行键,隐式/显式缺测不参与
   (不调用谓词);非布尔结果诊断。
8. **属性**:`.len`(首轴长度,支持 VArray/VSeq/VIter)、`.shape`(维数序列)、
   `.clear`(仅 env 可写变量,base 须为裸 EVar;局部名/公式/非数组/非裸名/已清空
   均有明确诊断)。clear 新建 ArrayData 写回 env:首轴清空(shape=[0,尾...],row_keys=[]),
   原型存 `proto`(撤销依据 `r2_array_restore`),别名引用的旧数组不受影响(测试验证)。
9. **数组 `+` 沿首轴拼接**:`r2_try_array_binop`(见下接线点)——尾形状一致、维数相同
   检查;对应元素量纲兼容自动换算到左侧显示单位(`r2_convert_like` 递归,纯数模板只接受
   纯数/无量纲);`{1 m}+{20 cm}` → `{1 m,0.2 m}`(测试验证);带 ± 测量量拼接后误差来源
   保留(测试验证);拼接产生新连续位置(行键重排 "1".."n+m")。其余运算同形逐项
   (`r2_array_zip`,形状不一致报错);数组与标量广播逐项(交换侧正确、测量量广播、
   行键保留);缺测元素/缺测标量传播且形状保留。**旧 VSeq 路径完全不走钩子**
   (测试断言 VSeq+VSeq 返回 None、binop_vals 旧逐项结果不变)。
10. **迭代器**:`r2_eval_iter` 支持 `n in 1..4`(expand_range 复用)与 `v in 集合`
    (VArray 行键/key=原行键、position=当前位置;VSeq 位置键;已有 VIter 重绑名)。
    `VIter(IterState)` 为快照,重复 each 结果一致(测试验证),不消耗。
11. **each 两参**:`r2_eval_each_iter` 顺序求值,绑定仅存于每轮复制的 scope(不泄漏、
    不写 env,测试验证);每轮 serial 唯一(推入空名占位索引使测量源带 `@serial` 后缀,
    测试验证两轮源 id 不同);单轮错误定位"第 N 项";旧 each 三参数由 A 的 eval_each
    处理,未触碰。
12. **解索引**:`s[x]` 按 SolutionData.vars.name 取分量(值原样,含缺测);未命中报
    可用变量名(C 的 s=solve[…] 后 s[x] 即可用)。
13. **JSON/辅助**:value_to_json/value_debug 对 VArray/VIter 的字段
    (items/length/shape/rowKeys/cleared;variable/source/items)测试通过(序列化本体
    是首轮 builtin,未改动)。供 D/C 消费的辅助:`r2_array_is_rect`、`r2_iter_items`、
    `r2_array_len`、`r2_array_shape`、`r2_array_restore`、`r2_pos_keys`、
    `r2_arraydata_make`(包内可见)。

## 需 lead 接线(A 合入后,interp.mbt 两处插入)

```moonbit
// 1) binop_vals 顶部:
match r2_try_array_binop(ctx, op, a, b, span) {
  Some(r) => return r
  None => ()
}
// 2) neg_vals 顶部:
match r2_try_array_neg(ctx, v, span) {
  Some(r) => return r
  None => ()
}
```

签名(均已在本分支实现并被测试直接调用):

```moonbit
fn r2_try_array_binop(ctx : Ctx, op : String, a : Value, b : Value, span : Span)
  -> Result[Value, Diagnostic]?   // 仅至少一侧 VArray 才 Some;VSeq 一律 None
fn r2_try_array_neg(ctx : Ctx, v : Value, span : Span) -> Result[Value, Diagnostic]?
```

A 侧调用约定:A 解析 `name[…]` 走 `r2_eval_name_index`(现 ECall 编码直接兼容);
`b[2][3]` 用 `EIndex` 走 `r2_eval_index`(ECall 基亦可);两参 each 先把第二参
eval 成 `VIter` 再调 `r2_eval_each_iter`;`EArrow(names, body, span)` 合入后 B 补
一个分支。`||x||` → ECall("abs") 归 C,与 B 无关。

## 行键约定(与 lead/D 对齐,已实现)

- 构造(字面量/范围物化)首轴 row_keys = 位置字符串 `"1".."n"`;范围迭代
  `n in 1..12` 的 IterItem.key = `"1".."12"`、position = 1..12。
- 谓词筛选/区间/子数组:position 重排 1..k,key 保留原键(如 `(1..12)[i->…]` →
  keys `"1".."11"`);重复域值靠 position 区分,key 恒为构造时位置字符串、唯一。
- 广播保留行键;`+` 拼接新建连续位置(行键重排);clear 后 row_keys=[]、
  shape=[0,尾...]、proto 存原型。

## 已知边界 / 待集成验证

- `{…}`/`[…]`/`->`/`.len` 等**语法解析由 A 提供**,本分支全部测试为直接构造 AST,
  未做 run_cells 端到端;A 合入后需 rebase 并补端到端回归(R2 §4 全部示例)。
- `EArrow` 变体未在本分支 AST 中,当前以 `EBinop("->")` 兼容;合入后补分支 + 测试。
- 谓词公式体内的公式调用(`small2[x_] := small[x] && …`)依赖 A 的 ECompare/ECall
  实现,当前分支该嵌套会报"比较链尚未接入";顶层谓词形状已可用。
- 迭代器直接索引仅支持整数位置;VIter 上做谓词/区间请先物化(`(1..12)[…]` 已支持)。
- `a.clear` 的**用户可见撤销命令**(如 undo)不在 B 范围;撤销依据(proto +
  别名不受影响 + r2_array_restore)已就绪,供 D/E 接线。
- 单位统一目标取"第一个测量量的显示单位";`{1 m, 20 cm}` → 都显示 m(与 R2
  `{1 m}+{20 cm}` → `{1 m,0.2 m}` 一致)。
- 旧 VSeq:逐项加法/广播规则未动;`x[1]`(非公式)诊断原样;VSeq 不可索引/不可
  clear(测试断言),旧文件结果不变,无静默改写。

## 集成补记(lead,最终 main)

原 B 子代理在合并 A 后的补测试阶段因供应商连接错误中断;lead 接续并提交:

- `0c14ba7 fix(r2-b)`:接入 A 的 `EArrow(names, body, _)` 谓词分支、绑定前检查保留名;
  修正合并后的测试上下文(A 新保留常量 `e`,测试改用变量名 `ea`;each 两参测试的体应引用
  迭代变量 `n` 而非未绑定的 `i`)。A+B 在 main `moon test` = **128 passed / 0 failed**。
- `068d902 feat(r2)`:在 `interp.mbt` 的 `neg_vals` / `binop_vals` 顶部接入本模块
  `r2_try_array_neg` / `r2_try_array_binop`;并新增 `tests_r2_integration.mbt` 真实 `run_cells`
  跨模块回归(数组、索引、`.clear` 别名、字面量统一单位、拼接、each 复用、筛选行键等)。
- A+B+C+D 最终合入后,main 上 `moon test` = **198 passed / 0 failed**;
  `node tests/acceptance/r2-lead-acceptance.mjs` 覆盖 B 的 §4 真实端到端并全绿。
- 单独备份分支 `r2/b2-arrays-fallback`(deepseek-account)也已交付但未合入(避免重复模块);
  其 121 项测试与字面量逐行统一单位修正只作交叉审阅参考。

至此上文"待集成验证"各项均已在正式 main 执行;未完成的浏览器/移动端边界以 lead 的
`ACCEPTANCE-R2.md` 与 `README.md` 最终报告为准。
