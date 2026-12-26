# D · 任务持久化与互操作 devlog

## 完成项(按契约/需求对照)

### 1. `src/core/protocol.mbt` — JSON 协议(op run / latex / convert)
- `handle_request(request_json : String) -> String`:任何输入都返回合法 JSON(不抛)。
- 请求校验:畸形 JSON / 非对象 / 缺 op / 未知 op / cells 形状 → `ok:false, errors:[{code:"file",…}]`。
  `language` 必须 `"0.1"`(run/latex 强制;convert 可省略、给出则必须为 0.1),否则 `code:"file"` 整体失败。
- run:`cells` → `Array[CellInput]` → `run_cells`。成功 `{"ok":true,"results":[…]}`;
  失败 `{"ok":false,"results":[…出错前成功项…],"errors":[…]}`(results 始终存在,可为空)。
  结果对象:`value_to_json` 的 payload + `id` + `value_kind` 的 `kind`。
  与 B 的接口对接:VInt/VReal 的 payload 是裸 Json(string/number) → 放进 `value`;
  measure/sequence/formula 是 Object → 合并 id/kind。**formula 带 signature**,measure 带
  value/uncertainty/unit(可选 sources),sequence 带 items。
- latex:逐格 `latex_of_source`;单格失败 → 该项 `{id,error:诊断}`,整体 `ok` 仍 true;
  失败格不影响其它格。请求级错误才 ok=false。
- convert:解析 `measure{value,uncertainty,unit}` 与 `target`(A 的 `parse_unit_atoms`),
  `measure_make` → `m_convert` → `m_display` → `{ok:true,measure:{value,uncertainty,unit}}`;
  失败 `{ok:false,errors:[诊断]}`。缺字段/类型错 → file;量纲不一致 → dimension;未知单位 → undefined。
- 新增两个导出辅助函数(不改已有签名):
  - `make_cell_input(id, source) -> CellInput`:共享结构 `CellInput` 的字段只允许 core 包内构造,
    cmd/batch 通过它构造 cell。
  - `response_is_ok(response_json) -> Bool`:cmd/batch 的 `--json` 退出码用。
- `protocol_version()` 保留。

### 2. `src/core/tests_proto.mbt` — 协议层测试(8 个 test 块)
- 畸形 JSON / 非对象 → ok=false, code=file, 诊断七字段齐全(不依赖内核,恒过)。
- language 错(run/latex/convert、缺失)→ code=file 整体失败。
- 请求形状(未知 op、缺 cells、非数组、空 id、缺 source、缺 measure/target)→ code=file。
- run 成功形状(§4 样例 x=2 / x^3 → int "2" / "8")、球密度四行(measure≈2.417±0.037、
  单位 g/cm^3、第 3 行 formula signature)、run 失败(ok=false、results 只含出错前成功项、
  诊断 cell=b/行列合法、c 不执行)、latex 单格失败整体 ok、convert 成功(2 cm→20 mm, 0.03→0.3)
  与量纲错失败。
- **stub 期机制**:语义断言所在分支若收到 message 含「尚未实现」的诊断 → 打印
  `SKIP(protocol): … — 内核尚未实现`;不是 stub 的失败照常 assert 失败。
  集成完成后(内核已实现)这些 SKIP 不再出现,分支全部真实断言。

### 3. `cmd/batch/main.mbt` — 批量入口(原生,async fs/stdio)
- `--text <file|->`、`--json <file|->`、`--help`。`<file>` 为 `-` 时读 stdin。
- `moon.pkg` 加 `moonbitlang/core/async` + `async/fs` + `async/io` + `async/stdio` + `env`,
  `options(experimental: true, "allow-experimental-packages": true)`;`async fn main`。
- `--text`:按 `\n` 切成行(cell id = 1 起行号十进制;空行忽略但行号照计;去行尾 `\r`、去 BOM);
  一次 `run_cells`;成功逐行 `id: value_debug`,诊断逐行
  `id: [code] message (列 col_start-col_end)`。
- `--json`:整个输入交 `handle_request`,响应原样 println。
- 退出码:0 无诊断;1 有诊断(`--json` 为 ok=false);2 用法/读取错误。
- 读取失败打印到 stderr 并退出 2。

### 4. `web/js/store.mjs` — 页面存储(CONTRACT §6 全部 API)
- ES Module,`export const store`;运行时取 `globalThis.localStorage`(Node 下可注入内存替身)。
- 键前缀 `cm:`:`cm:index` / `cm:task:<id>` / `cm:rev:<id>:<rev>` / `cm:draft:<id>`。
- `listTasks` / `createTask` / `loadTask` / `commitRevision` / `revisions` / `restoreRevision` /
  `saveDraft` / `loadDraft` / `clearDraft` / `renameTask` / `duplicateTask` / `exportTask` /
  `importCmeasure(text, runner?)`。
- 约定:修订从 1 起;窗口保留最近 20 条快照(超出淘汰最旧);`revisions()` 最新在前;
  commit 用 `Number(baseRevision) !== 当前 revision` 判冲突 → `{ok:false,conflict:true,
  serverRevision,serverDoc,copyId,message}`,并把提交内容另存为新任务副本(标题带「（冲突副本）」、
  修订 1),服务端最新修订不动;草稿键独立,绝不覆盖成功修订;
  `restoreRevision` 产生当前+1 的新修订;`duplicateTask` 新 id、标题加「（副本）」、修订 1;
  `exportTask` 2 空格缩进 JSON(不含 savedAt);`importCmeasure` 永远新 id、修订 1、不覆盖。
- 导入校验:schema===1、language==="0.1"、cells 数组、cell id 唯一非空、source 字符串、
  settings/view/display 形状、display.unit 必须是已知单位+合法语法;
  重放:runner 缺省 `globalThis.CairnMeasure?.runCells`,取不到 → `replay:"skipped"`(仅结构校验);
  通过 → `"passed"`;失败 → `{ok:false,errors}`;任何输入都不抛异常、失败不写存储。
- 与 C 的 page.mjs 对齐:`loadTask().doc.title` 存在;settings 接受 `notation:"sci"`、
  `targetUnit`、`view:"compact"|"expanded"`;`view.cell` 允许 `null`(C 的 captureView 会写 null)。

### 5. `tests/e2e/*.mjs`
- `e2e-run.mjs`:先 `moon build --target-dir target/d`,定位 `batch.exe`(也认 `_build` 候选,
  `CAIRN_BATCH_EXE` 可覆盖),用 `spawnSync` 经 stdin 跑 `--json` / `--text`。
  覆盖:§4 run 样例、球密度四行(--json 数值/单位/公式签名;--text 逐行格式/数值)、
  除零诊断行与退出码、畸形 JSON → file、空文本退出 0。
  内核 stub 诊断含「尚未实现」→ `SKIP` 并继续;`CAIRN_E2E_STRICT=1` 时 SKIP 记失败。
- `e2e-store.mjs`:Node 内存 localStorage 替身 → 动态 `import("../../web/js/store.mjs")`。
  23 个 test:建任务、commitRevision、冲突+副本、草稿独立、20 条窗口、restoreRevision、
  rename、duplicate、导出再导入、损坏 JSON、重复 id/未知单位/language 错/schema 错……
  样例校验、可选 runner passed/failed/throw、默认 `globalThis.CairnMeasure.runCells`。
- `e2e-run-all.mjs`:顺序跑两者并汇总通过脚本数与 SKIP 行数。

### 6. `examples/`
- `ball-density.cmeasure`:需求 §07 JSON 示例逐字(未改一处空格/换行)。
- `quintic.cmeasure`:§03 三行(f[x_,y_] := y = Solve[t^5+t^3==x,t] / f[2,answer] / answer)。
- `demo.txt`:球密度 4 行 + sq[1..4] + solve[t^5+t^3==2,t] 与回写行(带注释)。

### 7. `README-batch.md`
批量入口最终命令、退出码、--text/--json 输出格式、.cmeasure 结构、导入规则、
store API 一览、示例、e2e 命令与 strict 门禁。

## 批量入口最终命令

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon build --target-dir target/d
& target/d/native/debug/build/cmd/batch/batch.exe --text examples/demo.txt
'{"op":"run","language":"0.1","cells":[{"id":"a","source":"x = 2"}]}' |
  & target/d/native/debug/build/cmd/batch/batch.exe --json -
```

产物:`target/d/native/debug/build/cmd/batch/batch.exe`(原生,无需 Node 包装)。

## 最终验证(2026-12-26,收尾复跑)

收尾已执行 `moon fmt && moon info`(mbti 新增 `handle_request` / `make_cell_input` /
`response_is_ok`),之后复跑:

```text
$ moon check --target-dir target/d
Finished. moon: ran 8 tasks, now up to date (78 warnings, 0 errors)

$ moon test --target-dir target/d
Total tests: 75, passed: 75, failed: 0.

$ node tests/e2e/e2e-run-all.mjs
e2e-run 汇总: 37 passed, 0 failed, 0 skipped
[e2e-run-all] OK e2e-run.mjs
e2e-store 汇总: 23 passed, 0 failed
[e2e-run-all] OK e2e-store.mjs
[e2e-run-all] 汇总: 2/2 个脚本通过;SKIP 行数:0
[e2e-run-all] 结果:通过
```

- `moon test -f '协议:*'` 单跑协议测试:Total tests: 8, passed: 8, failed: 0(不再有任何 SKIP 输出)。
- e2e-run 覆盖:§4 run 样例(int 十进制串 "2"/"8")、球密度 4 行(--json:value=2.4171656982081604,
  uncertainty=0.03734637723043916, unit=g/cm^3, signature="rho[m, r]";--text 4 行 id=1..4 与数值)、
  除零诊断 `1: [domain] 除零 (列 …)` + exit1、畸形 JSON → file + exit1、空文本 exit0、
  convert 2 cm→20 mm(+0.3 uncertainty)、latex 单格失败整体 ok。
- e2e-store 23 个 test 全过(冲突副本、草稿独立、20 条窗口、restore、rename、duplicate、
  导出再导入、损坏 JSON、重复 id / 未知单位 / language 错样例、可选 runner 等)。
- `examples/demo.txt` 实跑(--text)12 条结果、exit 0:球密度 ≈2.4172±0.03735 g/cm^3、
  `sq[1..4]` → [1,4,9,16]、`solve[t^5+t^3==2,t]` → 1、`f[2,answer]` → 1、`answer` → 1。

## 集成说明(给主代理 / C)

- 页面:`import { store } from "./store.mjs"`(同目录)。`loadTask(id).doc` 带 `title`、
  `cells`、`settings`、`view?`;`createTask(doc)` 返回 id(修订 1)。
- 页面导出的 settings 可能含 `notation:"sci"` / `targetUnit` / `view:"compact"|"expanded"`,
  `view.cell` 可能是 `null`(C 的 captureView);store 的导入校验均已接受(page.mjs 风格用例通过)。
- `commitRevision` 冲突返回 `{ok:false, conflict:true, serverRevision, serverDoc, copyId}`;
  页面可用 serverDoc 载入已保存版本,或忽略后重试;副本已作为新任务存入(可在 listTasks 看到)。
- `importCmeasure(text)` 在浏览器里自动用 `window.CairnMeasure.runCells` 重放(可传第二参 runner
  覆盖);Node 下无 window → `replay:"skipped"`,只做结构校验并标注。
- `src/core/api.md` 的既有签名未改;新增的两个协议层导出函数 `make_cell_input`(给 cmd/batch 构造
  CellInput)+ `response_is_ok`(给 `--json` 退出码)已于 `moon info` 的 pkg.generated.mbti 中体现。
- 产物与命令见 `README-batch.md`;主代理可直接把 `README-batch.md` 并入 README。
- 全套测试:见上一节命令(先 `moon check` / `moon test --target-dir target/d` / `node tests/e2e/e2e-run-all.mjs`;
  `CAIRN_E2E_STRICT=1` 可把 SKIP 当失败)。
- 若之后内核行为变化导致协议测试失败:看 tests_proto 的 d_errs_stub 逻辑(只有 message 含
  「尚未实现」才 SKIP);集成期不应再有 SKIP。

## 发现 / 接口裁决

- **单位名保留规则与需求 §01 冲突**:需求 §01 的四行球密度用 `m` 作变量、`m`/`r` 作形参,
  而 CONTRACT §3 旧文把单位名列为保留名 → A 实测返回
  `{"code":"syntax","message":"m 是保留的单位名,请换一个名称"}`,球密度与验收 01/13 必挂。
  已向 lead + core-a 报告;lead 裁决「需求优先:单位名只在『数值后空格』上下文按单位解析,
  作为标识符允许;仅内置名 pi/solve/each/sqrt/sin/cos 保留」。已记入 `devlog/接口变更.md` 裁决 1,
  CONTRACT §3 已更正。→ 等 core-a 放宽后球密度测试全部转绿。
- **B 的 value_to_json payload 语义**:经 core-b 对接确认,`value_to_json` 返回 payload(不含 id/kind):
  VInt→裸 Json::string、VReal→裸 Json::number、VMeasure/VSeq/VFormula→Object。
  已按此在 `cell_result_to_json` 中对 int/real 包 `value`、对 Object 合并 id/kind。
- **MoonBit 版本坑**:本版 `try?` 已移除 → 用 `try Ok(expr) catch { e => Err(e) }`;
  浮点字面量必须带小数点(`1e-9` 解析失败,写 `1.0e-9`);跨包引用符号要 `@core.` 前缀;
  共享类型 `CellInput` 字段只允许 core 包内构造(加了 `make_cell_input`)。

## 已知缺口 / 说明

- (已解除)单位名保留冲突:lead 裁决后 core-a 已放宽,球密度 4 行与全部协议/e2e 测试转绿。
- `importCmeasure` 的重放依赖 `window.CairnMeasure?.runCells` 或显式 runner;纯 Node 测试环境无
  window → 结构校验 + `replay:"skipped"` 已标注;浏览器页面里由真实内核重放。
- `importCmeasure` 不保留文件里的 `revision`(新任务从 1 起),不保留顶层 `id`(一律新 id 副本);
  `id` 可省略,给出时必须非空字符串。`title` 缺省「未命名任务」。
- 页面的显示修约、任务标题首条语句自动生成、500ms 草稿节流等由 C 的 page.mjs 负责;store 只提供
  存储与导出/导入的数据面。重命名不产生新修订(更新 savedAt 并移到最近列表最前)。
- store 写入 localStorage 失败(配额)会抛异常,由页面 catch 显示「保存失败」。
- 记录冲突时把提交保存为「新任务副本」(copyId,标题带「冲突副本」);C 的冲突横幅目前不跳转副本,
  listTasks 中可见。`serverDoc` 为 doc 形状(带 title)。
- `cmd/batch` 读取失败只打印「读取文件失败: <path>」,不含 OS 错误详情(退出码 2)。
- 本版 MoonBit:`try?` 已移除(写法见上);浮点指数必须带小数点;跨包符号需 `@core.` 前缀。
