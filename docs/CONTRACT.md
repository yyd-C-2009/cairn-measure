# Cairn Measure 0.1 · 实现契约(v1,主代理维护)

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

> 第二轮开发已在本仓库继续：当前权威需求是 [docs/DSH-Cairn-Measure-R2.md](docs/DSH-Cairn-Measure-R2.md)，
> 第二轮接口、分工和验收见 [docs/R2-CONTRACT.md](docs/R2-CONTRACT.md)。本文件保留首轮行为基线；
> R2 冲突处按 R2，其余兼容。首轮标准已归档到 [docs/archive/Cairn-Measure-v0.1.md](docs/archive/Cairn-Measure-v0.1.md)。

本文件是首轮四个子代理与主代理之间的绑定约定。首轮需求全文见
[docs/archive/Cairn-Measure-v0.1.md](docs/archive/Cairn-Measure-v0.1.md)。
冲突时以需求文档为准,契约只做补充裁决。函数签名细节见 `src/core/api.md`。

## 1. 目录与文件所有权

项目根:`C:\workspace\Projects\cairn-measure`。**只能修改自己名下的文件。**
需要改动他人接口时,在 `devlog/接口变更.md` 写明:要改什么、为什么、影响谁;由主代理裁决后统一下发。

| 文件 | 所有权 |
|---|---|
| `src/core/ast.mbt` `lexer.mbt` `parser.mbt` `interp.mbt` `latex.mbt` `tests_lang.mbt` | A |
| `src/core/units.mbt` `measure.mbt` `solver.mbt` `builtin.mbt` `tests_num.mbt` | B |
| `src/core/protocol.mbt` `tests_proto.mbt`,`cmd/batch/*`,`tests/e2e/*`,`examples/*` | D |
| `web/index.html` `web/css/*` `web/js/page.mjs` `web/js/completion.mjs` | C |
| `web/js/store.mjs` | D(接口见第 6 节,C 只调用不修改) |
| `src/core/value.mbt` `diag.mbt` `src/core/api.md` `CONTRACT.md` `README.md` `LICENSE` `SOURCES.md` | 主代理 |
| `devlog/<自己>.md` | 各自追加 |

共享类型 `Measure/Value/Diagnostic/CellInput/CellResult/RunOutcome` 在 `value.mbt`,
已能编译;字段只增不改名。MoonBit 同包文件互相可见,因此跨文件调用直接用函数名。

## 2. 构建与测试命令

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"   # 每个新 shell 都要
moon check                     # 快速类型检查
moon test --target-dir target/<你的代号>   # a / b / c / d,避免并行锁冲突
moon fmt && moon info          # 收尾前执行,.mbti 变更需符合契约
```

先读 `C:\workspace\tools\probe-proj\probe-proj.mbt`(已验证的语法样例)与
`C:\workspace\tools\probe-proj\AGENTS.md`(官方代理规范)。
文档:<https://docs.moonbitlang.com/en/latest/language/fundamentals.html>、
`error-handling.html`、`tests.html`;标准库:<https://mooncakes.io/docs/moonbitlang/core/>。
注意:match 分支用 `=>`;`Json` 在 `moonbitlang/core/json`(`@json`),`Json::object` 接
`Map[String, Json]`,`Json::number(d, repr?=String?)`;`try? e` 产生 `Result[T, Error]`。

## 3. 语义裁决(规范留白处)

- 词法:标识符 = 字母或汉字开头,后接字母/汉字/数字/内部下划线;恰一个尾随 `_` 是形参标记,
  `x__` 非法(报 syntax,提示形参写法)。用户名区分大小写;内置名忽略大小写匹配内置
  (solve/Solve 等价),**保留不可定义**:pi、solve、each、sqrt、sin、cos。定义保留名报
  syntax,消息如 "pi 是内置名,请换一个名称"。
  **更正(2026-12-26,D 发现契约与需求 §01 冲突后裁决):单位名(m cm mm kg g s ms)不是保留名。**
  单位只在「数值后空格」上下文按单位解析;作为标识符(变量名、公式形参、自由变量)一律允许。
  需求 §01 的 `m = 81 +/- 0.3 g` 与 `rho[m,r] := 3*m/(4*pi*r^3)` 中 m、r 是变量,必须跑通。
- 数值:`3`、`-7` 为 Int64;`3.0`、`1.2e-3`、`1e3` 为 Double。整数字面量超 Int64 报 domain。
- 运算:整数 +、-、×、非负整数幂保持 Int64,溢出报 domain("整数溢出");
  除法、负幂、任一实数参与 → Double;除零报 domain("除零");禁止静默截断与非有限结果
  (NaN/Inf 一律报错)。幂 `^` 右结合,`-2^2 = -4`,`2^-2 = 0.25`。
- 测量字面量:`数值 (± 数值)? 单位?`,± 与 +/- 等价,误差为负报 domain("不确定度不能为负");
  数值后**空格+已知单位**才触发单位解析,复合单位内部无空格;未知单位报 undefined,
  消息 "未知的单位 X,最近的候选:…"。单独的 `2` 是数值,`2 cm` 是测量(sigma=0)。
- 范围:`起..终..步`,含可达终点;方向不符返回空序列;步长 0、实数边界报 domain;
  `each[表达式, i, 次数]` 第三参也可为范围;索引只在该表达式内可见,不泄漏。
  `sq[1..3..0]` 报 domain("步长不能为零")。
  广播:标量与序列逐项,序列与序列等长逐项,长度不符报 params;无隐式笛卡尔积。
  遍历/广播一次提交上限 10000 项,超限报 limit;展开深度上限 64,超限报 limit。
- solve:系数提取只允许多项式结构(+ - *、整数幂、数值、未知量),否则 solve
  ("仅支持一至五次多项式");次数 >5 报 solve 说明支持边界;恒等式(全零系数)报
  solve("解不唯一");非零常数等式返回空序列;结果一律 Double:唯一根为标量,
  多根升序序列,重根只列一次。诊断 code="solve"。
- 诊断定位:cell 内 line 从 1;col 按 Unicode 码点从 1,左闭右开。
  `f[2,3]`(已有 y=9)→ code="params",col_start=5,col_end=6,
  message="输出位置需要变量名,试试 f[2,y]",hint=""。
- `a = 3` 等赋值、`f[x_] := ...` 定义、裸表达式三类语句;`==` 只允许出现在 solve 第一实参,
  否则报 syntax。带回写调用只允许作独立语句;任何失败不产生部分写入。
- 显示修约(误差 2 位有效数字、中心同末位)是**页面层**职责,内核不做展示修约。

## 4. JSON 协议(op:run / latex / convert)

所有响应 JSON 字段名固定如下。整数一律十进制**字符串**;实数用有限 JSON 数字;
measure 的 value/uncertainty/unit 为同一显示单位且不做展示修约。

```json
{"op":"run","language":"0.1","cells":[{"id":"a","source":"x = 2"}]}
```

```json
{"ok":true,"results":[
  {"id":"a","kind":"int","value":"2"},
  {"id":"b","kind":"real","value":2.5},
  {"id":"c","kind":"measure","value":2.5,"uncertainty":0.03,"unit":"cm",
   "sources":[{"id":"d:L1:n2","contribution":0.03}]},
  {"id":"d","kind":"sequence","items":[{"kind":"int","value":"1"}]},
  {"id":"e","kind":"formula","signature":"rho[m, r]"}
]}
```

- 失败:`{"ok":false,"results":[…出错前成功项…],"errors":[{"code","cell","line",
  "col_start","col_end","message","hint"}]}`;调用方不得提交状态。
  language ≠ "0.1" → code="file" 整体失败。
- `op":"latex"`:请求同 run;响应 `{"ok":true,"latex":[{"id":"a","latex":"…"}]}`,
  单元格解析失败时该项为 `{"id":"a","error":{…诊断…}}` 且整体 ok 仍为 true。
- `op":"convert"`:`{"op":"convert","measure":{"value","uncertainty","unit"},"target":"mm^3"}`
  → `{"ok":true,"measure":{value,uncertainty,unit}}` 或 `{"ok":false,"errors":[…]}`。
- 每个 run 从空环境开始;cells 按序执行;输入内容不得触发宿主命令或网络。

## 5. 内核 JS API(主代理在集成期生成 `web/js/kernel.js`,C 只依赖此面)

```js
window.CairnMeasure = {
  version() -> "0.1.0-alpha…",
  runCells(requestJson: string) -> responseJson: string,     // 第 4 节 op:"run"
  latexCells(requestJson: string) -> responseJson: string,   // op:"latex"
  convertMeasure(requestJson: string) -> responseJson: string// op:"convert"
}
```

C 开发期可用自写 mock,但**最终页面必须走真实内核**。建议把内核放 Web Worker 运行,
取消长任务时 terminate Worker(内核在响应前不提交状态,故无半成品)。

## 6. 页面存储 API(D 实现 `web/js/store.mjs`,C 消费)

```js
export const store = {
  listTasks(),                     // [{id,title,revision,savedAt}] 最近优先
  createTask(doc) -> id,           // doc={cells:[{id,source,display?}],settings?,view?}
  loadTask(id) -> {doc,revision} | null,
  commitRevision(id, baseRevision, doc) -> {ok,revision} | {ok:false,conflict,serverRevision,serverDoc},
  revisions(id) -> [{revision,savedAt}],          // 最多 20 条
  restoreRevision(id, revision) -> {ok,revision}, // 恢复旧版产生新修订
  saveDraft(id, draft), loadDraft(id) -> draft|null, clearDraft(id),
  // draft={cells,view,savedAt},独立记录,绝不覆盖最近成功修订
  renameTask(id,title), duplicateTask(id) -> newId,
  exportTask(id) -> ".cmeasure 文本", importCmeasure(text) -> {ok,task} | {ok:false,errors}
}
```

localStorage 键前缀 `cm:`(索引、任务、草稿、修订分键)。导入:先校验 schema/language/重复 ID/
单位/重放,失败不破坏已打开任务;同 ID 默认生成副本。并发:commitRevision 以 baseRevision
做乐观检查,冲突返回副本信息。中断恢复:页面重开时若存在草稿则提示恢复或放弃。

## 7. 验收与协作流程

- 每个子代理:实现 + 自测(`moon test` 全绿或 node 脚本全过)+ 在 `devlog/<代号>.md`
  追加:完成项、测试结果(原样贴命令输出摘要)、已知缺口、给主代理的集成说明。
- 不 git commit(主代理统一提交);不发布;不改 `C:\workspace\Projects\Cairn`。
- 不得用固定样例输出替代计算;未实现项在 devlog 明确列出。
