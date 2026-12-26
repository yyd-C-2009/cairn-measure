# Cairn Measure 0.1 · 批量入口、`.cmeasure` 与页面存储

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

> D 负责部分的使用说明:`cmd/batch`(批量入口)、`src/core/protocol.mbt`(JSON 协议)、
> `web/js/store.mjs`(页面存储)、`tests/e2e/*`、`examples/*`。交付期主代理可把本文并入 `README.md`。

## 1. 构建与产物

每个新 PowerShell 会话先把 MoonBit 加进 PATH:

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon build --target-dir target/d
```

产物在 `target/d/native/debug/build/cmd/batch/batch.exe`(Windows;`moon.mod` 的
`preferred_target = "native"`)。批量入口是**原生可执行文件**,可直接运行,无需 Node 包装;
e2e 脚本用 `child_process` 调它。

文件读取用 `moonbitlang/core/async` 的 `fs` / `stdio`,所以 `cmd/batch/moon.pkg` 里有
`options(experimental: true, "allow-experimental-packages": true)` 与相应 import。
开发期的沙箱(隔离 stub)验证过同一份代码;集成后以工程根的 `moon check` 为准。

## 2. 批量入口命令

```text
batch --text <file|->    每行一个 cell(id = 行号十进制),输出逐行结果或诊断
batch --json <file|->    整份 JSON 协议请求,原样输出响应 JSON
batch --help             打印用法
```

`<file>` 传 `-` 表示从标准输入读。输入按 UTF-8 读取;开头的 UTF-8 BOM 会被忽略;
`--text` 会去掉行尾 `\r`(兼容 CRLF)。`--text` / `--json` 只能二选一。

示例(PowerShell):

```powershell
& target/d/native/debug/build/cmd/batch/batch.exe --text examples/demo.txt

# 行内 JSON 请求经 stdin:
'{"op":"run","language":"0.1","cells":[{"id":"a","source":"x = 2"},{"id":"b","source":"x^3"}]}' |
  & target/d/native/debug/build/cmd/batch/batch.exe --json -

# 也可以从文件读:
& target/d/native/debug/build/cmd/batch/batch.exe --json request.json
```

### 2.1 退出码

| 退出码 | 含义 |
|---|---|
| `0` | 无诊断。`--text`:无 `errors`;`--json`:响应 `ok === true` |
| `1` | 有诊断。`--text`:`run_cells` 返回了 `errors`;`--json`:响应 `ok === false`(含 language/schema 级 `file` 错误) |
| `2` | 用法错误、参数缺失/未知、或读取文件/stdin 失败(错误信息打印到 stderr) |

### 2.2 `--text` 输出格式

- 把 UTF-8 文本按 `\n` 切成行,**每行一个 cell**,`id` 为从 1 起的**行号十进制字符串**
  (与源码行号一致;空行被忽略但行号照常计数,`#` 注释行照常交给内核)。
- 对整份文本**调用一次** `run_cells`(同一解释器、从上到下;每行使用上一次成功环境,
  任一行失败则后续不执行),与页面内 `op:"run"` 的行为一致。
- 每个成功结果输出一行:`<id>: <value_debug>`
  其中 `value_debug` 是内核的 `value_debug(v)` 人类可读文本(如 `(2.417 ± 0.037) g/cm^3`)。
- 每条诊断输出一行:`<id>: [<code>] <message> (列 <col_start>-<col_end>)`
  其中 `<id>` 取诊断的 `cell` 字段(为空时用 `-`),列按 Unicode 码点从 1 计、左闭右开。
- 先输出 `results` 里的成功项,再输出 `errors`。全部写到 stdout。

例(球密度四行,内核实现后):

```text
1: ...
2: ...
3: ...
4: (2.417 ± 0.037) g/cm^3
```

失败示例(内核实现后):

```text
1: [domain] 除零 (列 5-8)
```

### 2.3 `--json` 输入/输出格式(CONTRACT §4)

`--json` 的输入是**协议请求** JSON(不是 `.cmeasure` 任务文件),响应原样打印到 stdout
(compact JSON 一行)。`op` 支持 `run` / `latex` / `convert`。

**run**

```json
{"op":"run","language":"0.1","cells":[{"id":"a","source":"x = 2"},{"id":"b","source":"x^3"}]}
```

成功响应:

```json
{"ok":true,"results":[{"id":"a","kind":"int","value":"2"},{"id":"b","kind":"int","value":"8"}]}
```

- `language` 必须为 `"0.1"`(缺失/其它值 → `ok:false`, `errors[0].code = "file"`)。
- `run` 每次从空环境开始;cells 按序执行。
- `kind` 取值:`int` | `real` | `measure` | `sequence` | `formula`。
- `int`: `value` 为**十进制字符串**(防宿主丢精度);`real`: `value` 为有限 JSON 数字;
- `measure`: `value`、`uncertainty`、`unit`(同一显示单位、不做展示修约),
  可选 `sources`(非空时才有): `[{"id":"d:L1:n2","contribution":0.03}]`;
- `sequence`: `items` 为带 `kind` 的类型化对象数组;
- `formula`: `signature` 字符串(如 `"rho[m, r]"`)。
- 失败:`{"ok":false,"results":[出错前成功项],"errors":[{code,cell,line,col_start,col_end,message,hint}]}`。
  调用方不得提交状态。`code` ∈ `syntax|undefined|params|dimension|domain|limit|solve|file`。

**latex**

```json
{"op":"latex","language":"0.1","cells":[{"id":"a","source":"x = 2"}]}
```

响应 `{"ok":true,"latex":[{"id":"a","latex":"…"}]}`。**单格失败只影响该格**:
该项为 `{"id":"a","error":{…诊断…}}`,整体 `ok` 仍为 `true`。
请求级错误(language/请求形状)→ `{"ok":false,"errors":[…]}`。

**convert**

```json
{"op":"convert","measure":{"value":2,"uncertainty":0.03,"unit":"cm"},"target":"mm"}
```

成功:`{"ok":true,"measure":{"value":20,"uncertainty":0.3,"unit":"mm"}}`;
失败:`{"ok":false,"errors":[{…}]}`(量纲不一致 → `code = "dimension"`;未知单位 → `undefined` 等)。
`language` 在 convert 请求里可省略;若给出则必须为 `"0.1"`。
`uncertainty` 可省略(视作 0),不能为负;空单位串按无量纲处理。

## 3. `.cmeasure` 便携文件结构

UTF-8 JSON,扩展名 `.cmeasure`。示例(`examples/ball-density.cmeasure` 为需求 §07 原样):

```json
{
  "schema": 1,
  "language": "0.1",
  "id": "ball-01",
  "title": "球体积",
  "revision": 3,
  "cells": [
    {"id":"a","source":"r = 2 +/- 0.01 cm"},
    {"id":"b","source":"v[r] := 4*pi*r^3/3"},
    {"id":"c","source":"v[r]","display":{"unit":"cm^3"}}
  ],
  "settings":{"uncertaintyDigits":2,"notation":"auto"},
  "view":{"cell":"c","cursor":4,"scroll":0}
}
```

| 字段 | 必需 | 说明 |
|---|---|---|
| `schema` | 是 | 固定 `1` |
| `language` | 是 | 固定 `"0.1"`;其它版本只读展示(导入直接拒绝并给 `file` 错) |
| `id` | 可选 | 非空字符串;导入时**不使用**它作为新任务 id(一律生成新 id) |
| `title` | 可选 | 字符串,缺省「未命名任务」 |
| `revision` | 可选 | 非负整数;导入后新任务从修订 1 重新开始(不保留文件里的 revision) |
| `cells` | 是 | 数组,**顺序即执行顺序**;每项 `{id, source, display?}` |
| `cells[].id` | 是 | 任务内唯一且非空;移动时不变 |
| `cells[].source` | 是 | 字符串(源码) |
| `cells[].display` | 否 | 行级覆盖,如 `{"unit":"cm^3"}`;已知字段 `unit`/`uncertaintyDigits`/`notation`/`copyFormat`/`viewMode` |
| `settings` | 否 | 项目设置:如 `uncertaintyDigits`(1–3 整数)、`notation`(如 `auto`/`plain`/`scientific`)、`copyFormat`、`viewMode` |
| `view` | 否 | `{cell?: string, cursor?: 非负整数(从零起码点偏移), scroll?: 非负像素}` |

文件**不包含**令牌、系统路径、运行时对象或可执行脚本(导出时只写上述字段)。
`display.unit` 的合法值:已知单位 `m cm mm kg g s ms`(大小写精确)的原子,可带 `^整数`,
用 `*` / `/` 连接;空串表示无量纲;不允许出现未知单位或不合语法的写法。
`settings` / `display` 中除已知字段外还允许额外字段(原样保留;形状校验只针对已知字段)。

## 4. 导入规则(`store.importCmeasure`)

`importCmeasure(text, runner?)` 先校验,再可选重放,**都通过后才写入**;任何失败都不改动存储、
不破坏已打开任务,而且**永不抛异常**(返回 `{ok:false, errors}`)。

1. 必须是 UTF-8 JSON 对象(容忍开头 BOM);JSON 损坏 → `{ok:false, errors:[{code:"file",…}]}`。
2. 结构校验:
   - `schema === 1`;`language === "0.1"`;`cells` 必须是数组;
   - 每个 cell:`id` 唯一且非空字符串,`source` 是字符串;`display` 是对象;
   - `display.unit` 必须是合法单位(见上);未知单位 → `code:"undefined"`;
   - `settings` / `view` / `display` 形状合法(`uncertaintyDigits` 为 1–3 整数,
     `view.cursor` 非负整数,`view.scroll` 非负数,`notation`/`copyFormat`/`viewMode` 为非空字符串)。
3. 可选重放(隔离环境):
   - `runner` 参数可传 `(requestJson: string) => responseJson: string`;
     缺省用 `globalThis.CairnMeasure?.runCells`(`window.CairnMeasure.runCells`)。
   - 取不到 runner → 跳过重放,只做结构校验,返回 `replay: "skipped"`(并在
     `task.replay` 也标注);
   - 重放通过 → `replay: "passed"`;重放响应 `ok:false` 或抛异常 → 导入失败,
     `errors` 取内核诊断(规范化后)。
   - 重放请求是 `{"op":"run","language":"0.1","cells":[{id,source}…]}`(不含 display)。
4. 成功:**一律创建新任务**(新 id),同 id / 同名导入都是副本,不覆盖已有任务;
   标题沿用文件 title,修订从 1 开始,内容(cells/settings/view)原样保留。
   返回 `{ok:true, task, replay}`;`task = {id,title,revision,cells,settings,view?,replay}`。
   失败:`{ok:false, errors:[{code,cell,line,col_start,col_end,message,hint}]}`。

## 5. 页面存储 API(`web/js/store.mjs`,CONTRACT §6,C 只调用不修改)

ES Module;`export const store`。只依赖调用时取到的 `globalThis.localStorage`(可用内存替身)。
所有键以 `cm:` 开头:`cm:index`、`cm:task:<id>`、`cm:rev:<id>:<revision>`、`cm:draft:<id>`。

```js
store.listTasks()                       // [{id,title,revision,savedAt}] 最近优先
store.createTask(doc)                   // → id;修订 1;doc={title?,cells,settings?,view?}
store.loadTask(id)                      // → {doc:{title,cells,settings,view?}, revision} | null
store.commitRevision(id, baseRevision, doc)
        // baseRevision === 当前 revision → {ok:true, revision}
        // 否则 → {ok:false, conflict:true, serverRevision, serverDoc,
        //         copyId, message};并把这次内容另存为新任务副本 copyId
        //        (标题带"（冲突副本）",修订 1),服务端最新修订不动
store.revisions(id)                     // [{revision,savedAt}] 最新在前,最多 20 条
store.restoreRevision(id, revision)     // 成功 → {ok:true, revision: 当前+1}(产生新修订)
store.saveDraft(id, draft)              // draft={cells,view?,savedAt?};独立记录,不覆盖成功修订
store.loadDraft(id)                     // → {cells,view?,savedAt} | null
store.clearDraft(id)
store.renameTask(id, title)             // → {ok:true,title};revision 不变
store.duplicateTask(id)                 // → newId | null;换新 id、标题加"（副本）"、修订 1
store.exportTask(id)                    // → .cmeasure 文本 | null(字符串)
store.importCmeasure(text, runner?)     // → {ok:true,task,replay} | {ok:false,errors}
```

补充约定:

- 修订从 1 起;只保留**最近 20 条**修订快照,更旧的被淘汰(无法 `restoreRevision`)。
- `commitRevision` 的乐观检查用 `Number(baseRevision) !== 当前 revision`。
- 草稿键 `cm:draft:<id>` 与任务/修订键完全分开:保存、读取、清理草稿都不会改成功修订。
- `exportTask` 输出 2 空格缩进的 UTF-8 JSON:字段顺序
  `schema,language,id,title,revision,cells,settings,view?`(不含 savedAt)。
- 可选的 `runner` 只用于 `importCmeasure` 的重放校验,见 §4。
- 写 localStorage 失败(如配额)会抛异常,由调用页面显示「保存失败」。
- 渲染修约(误差 2 位有效数字等)属于页面层;store 只保存/搬运数据。

## 6. 示例文件

| 文件 | 内容 |
|---|---|
| `examples/ball-density.cmeasure` | 需求 §07 的导入测试样例(逐字),已可通过 `importCmeasure` 导入 |
| `examples/quintic.cmeasure` | §03 五次方程与回写三行示例(`f[x_,y_] := y = Solve[t^5+t^3==x,t]` / `f[2,answer]` / `answer`) |
| `examples/demo.txt` | `--text` 批量演示:球密度 4 行 + `sq[1..4]` + `solve[t^5+t^3==2,t]` 与回写 |

## 7. 自动化测试

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon check
moon test --target-dir target/d
moon fmt && moon info

node tests/e2e/e2e-run-all.mjs
# 集成门禁(把内核 stub 期的 SKIP 记作失败):
$env:CAIRN_E2E_STRICT = "1"; node tests/e2e/e2e-run-all.mjs
```

- `tests/e2e/e2e-run.mjs`:会先 `moon build --target-dir target/d`,再按
  `target/d/native/debug/build/cmd/batch/batch.exe`(或 `_build/` 等候选;`CAIRN_BATCH_EXE`
  可覆盖)定位产物;调 `--json` / `--text` 验证 CONTRACT §4 的 run 样例、球密度四行
  (数值约 2.417 / 0.037、单位 `g/cm^3`)、失败诊断行形状与退出码、畸形 JSON。
  内核 stub 期看到诊断消息含「尚未实现」→ 打印 `SKIP` 并继续;集成期必须全过。
- `tests/e2e/e2e-store.mjs`:Node 内存 localStorage 替身,`import { store } from "../../web/js/store.mjs"`,
  覆盖 CONTRACT §6 全部 API、冲突副本、草稿独立、20 条修订窗口、restore、rename、duplicate、
  导出再导入、损坏 JSON、重复 id / 未知单位 / language 错等样例校验、可选 runner 重放。
- `tests/e2e/e2e-run-all.mjs`:顺序执行两者并汇总通过数 / SKIP 数。

`src/core/tests_proto.mbt` 的协议层测试(`moon test` 的一部分)同样在诊断含「尚未实现」时
打印 `SKIP(protocol)` 并跳过语义断言;集成完成后不再 SKIP。
