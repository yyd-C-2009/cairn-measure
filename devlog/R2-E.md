# R2-E 开发记录 · 补全、注释、F1、Ctrl+D、详情收起、持久化与交互回归

分支 `r2/e-interactions`，worktree `.r2-worktrees/e`。基线：main `6f9304e`（含 D 的 `c3e5abf`、
lead 的 `29c87ee`/内核重建、最终演示任务 `examples/r2-demo.cmeasure`）；随后合入 main
`1c987e7`（lead 的 `tests/acceptance/r2-demo-browser.mjs`）。实现提交：`23d13f0`
（代码 + Node 模块测试）、`ff1a1f0`（merge main）、最终提交见本文件末尾/交付回报。
未修改 core MoonBit、A/B/C/D 的 r2 模块、D 的 `r2-table.mjs` / `r2-scatter.mjs`；
未提交生成物 `web/js/kernel.js`（真实 Worker 使用 main `1c987e7` 已提交的离线内核）。

## 0. 交付状态一览（最终在分支上实跑）

| 项目 | 实际结果 |
|---|---|
| `node tests/acceptance/r2-e-modules.mjs` | **147 passed / 0 failed**（注释/符号/F1/补全/歧义/行详情/store 往返/核心表同步） |
| `node tests/acceptance/r2-e-browser.mjs` | **152 passed / 0 failed / 0 skipped**（真实 Chrome headless + 真实 Worker 内核 + 真实键盘/鼠标/CDP IME） |
| `node tests/acceptance/r2-d-browser.mjs` | **126 passed / 0 failed / skipped-sections 0** |
| `node tests/acceptance/r2-demo-browser.mjs`（lead） | **21 passed / 0 failed** |
| `node tests/acceptance/browser-smoke.mjs` | **12 passed / 0 failed** |
| `node tests/acceptance/browser-accept2.mjs` | **16 passed / 0 failed** |
| `node tests/acceptance/r2-d-modules.mjs` | **88 passed / 0 failed** |
| Node checks `tests/acceptance/web/check-*.cjs` | completion **12**、mock **45**、page-fn **30**、page-smoke **38**、web-assets **全部通过**（修复见 §3.1） |
| `moon check --target-dir target/r2-e` | **Finished, 128 warnings, 0 errors** |
| `moon test --target-dir target/r2-e` | **Total tests: 198, passed: 198, failed: 0**（exit 0） |
| `node tests/acceptance/r2-lead-acceptance.mjs` | **189 passed / 0 failed** |
| `node tests/acceptance/lead-acceptance.mjs` | **48 passed / 0 failed** |
| `CAIRN_E2E_STRICT=1 node tests/e2e/e2e-run-all.mjs` | e2e-run **37 passed / 0 failed / 0 skipped**；e2e-store **23 passed / 0 failed**；汇总通过 |

截图（本分支真实 Chrome 运行生成）：`devlog/r2-e-shots/01-f1-comment.png` … `12-narrow-topbar-sticky.png`，
清单见 §6。D 的截图目录 `devlog/r2-d-shots` 已 `git restore` 还原（D Chrome 测试会重写，
不纳入 E 提交）。

## 1. 新增/修改文件

| 文件 | 说明 |
|---|---|
| `web/js/r2-interactions.mjs`（新，纯 ES Module / 无 DOM） | 共享分析层：注释绑定、定义/符号表、局部作用域、F1 解析、作用域补全、同名单位歧义/改写、Ctrl+D 行详情模型、结果摘要；Node 直接可测 |
| `web/js/completion.mjs` | 接 `ctx.getContext` 上下文补全；保留旧 `getFormulas` 降级（`so→solve`、`f[` 形参）；Tab/点击只替换当前前缀；Esc；IME 守卫；`offsetAtPoint`/`pointForOffset`/`measureCaretAt` |
| `web/js/page.mjs` | F1 弹层、hover 优先、Ctrl+D 当前行详情、一键收起全部、同名单位预览与改写、新 result kind 渲染、solution 摘要、补全接线与 IME、详情面板整合旧 measure 详情、`cellEls` 重建修复、行内动作 mousedown 防抢焦点 |
| `web/index.html` | 顶栏/弹层注释更新（F1 弹层由 page.mjs 惰性创建） |
| `web/css/style.css` | 收起按钮（sticky 顶栏 + 窄屏换行）、F1 弹层/符号卡片、歧义提示、行详情、解结构摘要、bool/missing/declaration/iterator、补全说明、cell-actions 防遮挡调整 |
| `tests/acceptance/r2-e-modules.mjs`（新） | Node 可重放：147 断言 |
| `tests/acceptance/r2-e-browser.mjs`（新） | 真实 Chrome：152 断言，两个流程 A（交互主链）/B（旧任务迁移 + demo 持久化/隔离/窄屏） |
| `devlog/r2-e-shots/*` | 12 张本轮截图 |
| `store.mjs` / `worker.mjs` | **无需修改**（见 §4；测试证明兼容/无需新 RPC） |

## 2. 功能实现（对应 R2 §3 与 lead 补充的 UI 义务）

### 2.1 注释模型与定义归属（`r2-interactions.mjs`）
- `#` 到行尾注释；核心 lexer 已剥离注释，UI 在 `source` 上扫描，注释文本保留在 cell.source。
- 紧邻定义上方的**连续独立整行注释**绑定该定义；**空行、非注释代码行**断开；**行尾注释追加在
  连续前置注释之后**（`comments` 保留 `{text,line,kind:leading|inline}` 与合并 `doc`）。
- 同一 cell 多行按定义行号：公式/var/赋值取定义首行；多行公式的末行行尾注释也并入；
  `table[...]` 定义本身只绑定首行前置/首行行尾/末行行尾，**列行上的注释不误绑到 table**，
  而是绑定到列模型（`tableColumns[].comments/doc`）与 Ctrl+D 行详情。
- 注释里 HTML（`<img onerror=…>`）只作为文本：核心分析纯文本保存；DOM 一律 `textContent`。
  Chrome 断言 F1/详情弹层内 `img` 数为 0、`window.__xss === undefined`、文本含原标签。
- 定义扫描：变量赋值 `x = …`、公式 `f[a_,b_] := …`（含输出形参识别：体内 `param =` 非 `==`）、
  `var x`/`var d @m`（量纲）、`it = n in …`（迭代器）、顶层 `table[...]`/`scatter[...]` 环境
  定义、以及表格列模型。每项记录 cell/行/列、名称 span、签名、形参、注释、定义位置。
- 解析顺序：定义自身 → 单位读法 → 局部作用域 → 解结构分量 `s[x]` → 已执行前缀全局
  （重定义取最新；未来行不生效）→ 内置/保留字 → 单位/未定义。
- **当前作用域/已成功执行前缀**：只把有 fresh result 且 `_executedSource === 当前源码` 的
  cell 计入执行前缀（`handleRunResponse` 记录 `_executedSource`）；编辑后未重跑/出错后的
  cell 不进入前缀，其定义显示“尚未执行/未赋值(运行出错)”，不冒用旧结果。F1 在重定义前后
  分别看到当时生效的绑定；补全在未执行编辑格只看到前缀内旧绑定，不推荐未来行。
- 局部作用域（优先于全局，内层/小范围优先）：
  - 公式形参（含输出形参；`x_` 尾随下划线归一为 `x`）；
  - `each[body, v in coll]`、`each[body, it]`（从已执行迭代器结果推导 `variable`）、旧三参
    `each[expr, i, n]`；`each[v^2, v in nums]` 内局部遮蔽全局同名 `v`；
  - 箭头 `x -> …`、解构 `{u,v,w} -> …`；
  - `table[...]` 定义域 `nn in …` / 首行已定义迭代器 `it`；`scatter[...]` 选集
    `n in …` / 已定义迭代器；局部定义域遮蔽全局同名 `nn`；
  - `solve` / `nsolve` 未知量（`{x,y}`、`{x,0.7}`、`{{x,2.2},{y,1.1}}`、旧 `solve[poly,t]`）
    在整个调用内局部绑定；已 `var` 预声明的未知量沿用其量纲/注释（如 `t` → `s^1`、`d` → `m^1`）。
- 值/量纲/形状/状态全部读真实内核 `run` 结果（`result.kind/value/unit/shape/status/vars/…`），
  JS 只做格式化汇总；`dimensionOfUnit` 仅把显示单位映射为量纲键（如 `g/cm^3` → `m^-3 kg^1`），
  不重算任何数值。`2 m` / `2 @m` / `2*m` 的语义始终由核心决定。
- 内置/保留字：`BUILTIN_DOCS`/`KEYWORD_DOCS` 覆盖 R2 新增 `min/max/abs/ln/exp/e/tan/asin/acos/atan/
  nsolve/scatter/table/var` 与原 `pi/sqrt/sin/cos/solve/each`；无注释内置也显示类型/签名/用法。
  与 core 的同步由 Node 测试读取 `src/core/units.mbt` 的 `b_unit_names`、`parser.mbt` 的
  `is_builtin_func_name` / `is_r2_keyword` 逐项比对（全部一致）。
- `analyze_number_names` 未通过 `handle_request` 暴露（core 无新 RPC）；本模块静态单位识别只作
  **提示/改写**，见 §2.2；没有复制求值语义。

### 2.2 同名单位解释 + 一键改写（R2 §1 的 UI 义务，lead 补充）
- 静态识别（`scanUnitReads`）：数值 + 空白 + 合法单位链（`2 m`、`2 m^2`、`2 m/s`、`2 @m`/`2 @cm`），
  与 R2-A 记录一致；`2msample`/`2m`（缺空格）/`2*m` 不识别为单位读法；测量 `81 +/- 0.3 g`
  识别但**不**当作可改写歧义（避免把测量改写坏）。
- 当同一位置按“名称”能解析到非公式绑定（变量/预声明/形参/迭代变量/表域/求解未知量）时：
  - 隐式数值后缀（如 `2 m`）：预览区 `.unit-ambiguity-note` 显示
    “`2 m` 读作单位「米」(m),不是变量 m。显式 @m 仍表示单位;要引用变量 m 请写 `2*m`。”
    + 按钮 `改写为 2*m`；数组字面量里的 `1 m` 同样提示（只提示，不误改）。
  - F1 在该单位处给出单位类型/量纲/解释 + 改写按钮；`2 @m` 显式时说明“已用 @ 明确单位”，
    不提供改写按钮（无歧义）。
  - 点击改写只替换**当前这一处** `空白+单位原子`（`2 m` → `2*m`，`2 m^2` → `2*m^2`，
    `2 m/s` → `2*m/s`），立即重算并保存草稿；其它格不动。
- 名称位置变量 `m` 的 F1/补全项带“同名单位 m：`2 m` 仍读作单位，引用变量请写 `2*m`”。
- 核心行为未改：Chrome 断言改写前 `2 m` 结果仍为 `measure 2 m`；`2 @m` 为 `2 m`；
  `2*m` 为 `10`；改写 `2 m → 2*m` 后为 `10`；`2 m^2` 面积、`2 m/s` 速度在 Node/内核测试中保持。
- 边界：只对“数值后第一个隐式单位原子”提供改写（单位链后续原子、测量字面量不单独改写）；
  `@` 已显式消歧不提供改写。解释性提示不影响任何计算。

### 2.3 F1 符号说明（键盘 + 鼠标悬停优先）
- 触发：`F1` 在（a）鼠标悬停标识符上（实时 `elementFromPoint` + `caretPositionFromPoint`，带镜像
  降级）或（b）焦点 textarea 光标位于标识符内/词尾时；**hover 与光标不同 → hover 优先**
  （Chrome 实测：光标在 x 格、鼠标 hover y 格，F1 显示 y，且不移动原焦点/选区）。
  注释里的词不算悬停标识符（避免把注释文字当符号）；Ctrl+D 仍可看注释行绑定。
- 处理时 `preventDefault()`（已有目标时；无目标不拦截浏览器帮助）。
- 内容：名称/种类、注释（合并前置+行尾，多行保留换行）、签名（公式/内置用法）、值或
  **未赋值**/尚未执行/运行出错、类型、量纲、形状、定义位置（第 N 个输入 · 源码第 M 行 · 列）、
  预声明位置/单位约束、同名解释、说明 notes；“跳到定义”按钮；单位歧义的改写按钮。
- 可访问 DOM：`#symbolPopup[role=dialog][aria-modal=false][aria-label="符号说明:<name>"]`，
  `data-symbol / data-symbol-kind / data-value-state / data-dim / data-shape / data-unit /
  data-source(hover|caret) / data-def-line / data-def-cell-id / data-cell-id`；关闭按钮
  `aria-label="关闭符号说明"`；符号卡片 `.r2-sym-card` 带同类 data 属性。
- Esc 关闭，保留原 textarea 焦点与 selection（Chrome 逐项断言 start/end 不变）；若焦点在弹层
  按钮上（点击过按钮）则恢复到原计算行/原光标。点了“跳到定义”则跳到定义行并聚焦。
- 覆盖：变量、公式/形参/输出形参、预声明(未赋值/已赋值后当前值)、数组、解结构、解分量、
  迭代局部/表域/箭头局部/求解未知量、内置(无注释)、保留字、单位、未定义、未执行/错误、
  `x_` 形参标记、HTML 注释安全。
- 边界：F1 不把 `.len/.shape/.clear` 属性名当符号目标（属性由补全与“值/形状”字段说明；
  `.len` 等结果可 F1 到接收者）；公式体内自由名按**定义处已执行前缀**展示（调用时动态作用域
  由核心决定）；F1 在注释内的标识符不弹出（悬停/光标都忽略注释词）。

### 2.4 作用域前缀补全（`completeAt` + `completion.mjs`）
- 上下文：变量/预声明/公式/局部名/数组索引与筛选/解结构分量/属性/合法单位/新内置/保留字。
- 名称补全：局部名（公式形参/迭代/表域/箭头/求解未知量）优先，其次已执行前缀最新全局绑定
  （按名称排序），再内置（ASCII 大小写不敏感）与关键字（精确、`var ` 带空格）。用户名称
  区分大小写。未来行/未执行编辑格之后的绑定不进入候选（Node：前缀停在未执行格，只推荐旧
  绑定值；`alpha=1 → 编辑格 → alpha=3` 只出现值 1）。
- **完整名称/完整单位/完整关键字不弹层**（避免 Tab 覆盖已完整输入）；光标在标识符中间也不弹。
- 公式/内置形参提示：`f[`、`f[1, ` → 形参（输出槽高亮）；`table`/`scatter` 不弹形参提示
  （多行环境由 D 现有编辑器负责）。`f[so` 等有前缀实参 → 正常名称补全，不会卡在形参提示。
- 数组索引：`arr[` → 局部迭代/索引变量（优先）、谓词公式（如 `small`）、标量全局（`i` 等）；
  `arr[sm` → `small`；`arr[i` 完整不弹。`table` 内 `nums[` 首候选为定义域 `nn`。
- 解分量：`s[` → 解结构 `vars[].name`（`p`,`r`），`s[p` 不弹。
- 属性：`arr.` → `len/shape/clear`；`arr[1].` → 仅只读 `len/shape`（非裸名基无 clear）；
  `s.` 不提供（核心不支持点属性，提示走 `s[` 索引）；未知接收者给数组属性提示。
- 单位：显式 `2 @` → 7 单位；`2 @c` → `cm`；`2 c` → `cm`；`2 m/` → 单位链继续；完整
  `2 m`/`2 @m`/`2 cm`/`2 m/s` 不弹、不覆盖；仅数值后空格不主动空弹。单位项带“同名变量存在：
  `2 m` 仍读作单位”的说明；名称变量项带反向说明。
- 接受：**只 `setRangeText(insert, prefixStart, caret)` 替换光标前当前不完整前缀**——保留
  已输入前缀与光标后的完整表达式（Chrome：`x = 2 + ar` → `x = 2 + arr`；Node：光标在
  中间 `x = 2 + ar + 1` → `x = 2 + arr + 1`）；内置函数插入 `name[`（`solve[`/`asin[`/
  `table[`），`var` 插 `var `，公式/变量/解分量/属性/单位插名称；光标不跳到别处。
- 键盘/鼠标：Tab 接受并 `preventDefault`；鼠标 `mousedown preventDefault` 接受且**焦点仍在
  textarea**（Chrome 断言）；Esc 只关补全（`__cmCompletionClosed` 防止同一 Esc 继续关详情）；
  Enter 不拦截，弹层让路并提交原文（Chrome 新任务 `so`+Enter → 源码仍 `so` 而非 `solve[`）；
  上下键导航（仅 items）；鼠标点击不抢焦点。
- 中文 IME：`compositionstart` 设 `dataset.composing=1` 并隐藏；组合期间 `input` 不触发运行/
  补全，keydown 统一早退（不提交、不 Tab 接受、不 Esc、不拦截默认）；`compositionend` 后恢复。
  Chrome 用 CDP `Input.imeSetComposition("shu")` 实测：弹层隐藏、真实 Enter 事件 `isComposing=true`
  且 `defaultPrevented=false`、不提交（格数不变）、组合文本提交后仍为同一格；随后 reload 继续。
- 边界：`table`/`scatter` 顶层定义不进入名称候选（修复见 §3.2）；无新 RPC，上下文由页面把
  `state.cells` 交给纯模块计算。

### 2.5 Ctrl+D 当前行详情 + 一键收起全部详情
- Ctrl+D：仅当 activeElement 在计算 textarea，或工作区 cell 内（详情/结果/表图控件/编辑入口/
  歧义提示）时拦截；焦点在顶栏按钮/任务标题/body → **不 preventDefault**（Chrome 实测 true/false）。
  当前行 = textarea 光标所在行（`lineAtOffset`）；在详情/表图控件上触发时用已记住的行/定义行。
- 复用/扩展 `.cell-details`：`Ctrl+D` 打开第 N 行 R2 详情并 `focus()` 面板（`tabindex=-1`、
  `role=region`、`aria-label="第 N 行详情"`、`data-cell-id/data-details-line`）；已打开则聚焦
  （不收起、不切换）；在不同行再按 Ctrl+D 重新构建该行并聚焦。多格可同时打开（每格一个面板）。
- 面板内容（R2 部分）：当前行源码；本行定义/涉及符号（注释/签名/值或未赋值/类型/量纲/形状/
  定义位置/解释/改写/跳转）；表格列信息（列键、源码、约束、单位、注释）；纯注释行显示
  “绑定到第 M 行的 定义/列”；上方注释/行尾注释；外加旧详情（见下）。
- 旧详情保留：measure 的来源/误差贡献、单位换算输入+换算按钮、就地修改中心值/误差/单位入口；
  int/real/formula/sequence 等旧说明；`buildDetails` 现为 R2 段 + 旧 `buildLegacyDetails` 两段。
- Esc：只关当前最上层——菜单 → F1 → 聚焦中的详情面板 → textarea 当前格已开详情；
  Ctrl+D 推入的 origin {start,end} 在关闭时恢复 focus + selection（Chrome 逐项比对）；
  补全 Esc 不会连带关详情（`__cmCompletionClosed`）。F1 打开时先 Esc 只关 F1、详情仍聚焦。
- 一键收起全部：顶栏 `<button id="btnCollapseAll" aria-label="收起全部详情">收起全部详情</button>`；
  `collapseAllDetails()` 只做：关 F1、对 `cell.detailsOpen` 逐格置 false/加 hidden/更新“详情/收起”
  按钮文案；**不调用 updateCellResult/不重建 r2-host、不清源码/结果/草稿/undo/settings**。
  Chrome 实测：3 个详情（2×Ctrl+D + 旧展开）+ F1 打开 → 点击 → `openDetails=0`、F1 hidden、
  `state.f1=null`；逐格源码/结果 kind/status 完全一致；表 16 行、5 散点（3/11/10/4/10）、
  缺测/未选中 td 状态、`.r2-host` 数、tableUI/scatterUI、草稿 raw+JSON、revision、undoStack
  长度全部不变；按钮获得焦点时 Enter 也可触发；窄屏 390×720 在视口内、滚到底部 sticky 顶栏
  仍可见并可点击收起。
- 边界：详情/F1 是会话态（不写 doc；注释在 source、值由重算恢复，刷新后 Ctrl+D 可再开）；
  旧 measure 就地编辑器不算“详情面板”（收起不关闭正在编辑的数值编辑器）；“收起全部”不关闭
  顶栏菜单（Esc/点击外部关闭）。顶部收起按钮始终 enabled；无详情时点击为 no-op。
- `.cell-actions` 改为宽屏放在源码栏左侧空白区（`right:100%`），并 mousedown preventDefault
  防抢焦点/布局位移（见 §3.3）。

### 2.6 持久化、旧任务与迁移
- **未新增 doc 字段**：注释/符号由 `cell.source` + 真实结果重建；详情/补全为会话态；
  草稿仍走现有 `cm:draft:<id>`（cells+view）。因此 `export/import/duplicate/undo/redo` 只需
  保持既有字段 + D 的 `tableUI/scatterUI`，E 未引入需要迁移的新 schema。
- `store.mjs` 未改：`normalizeDoc` 保留任意 settings；`validateSettings` 对未知键放行 →
  `tableUI/scatterUI` 原样通过；`cleanSettings`（page）保留两段。Node 测试 + Chrome 实测：
  旧 schema（仅 `uncertaintyDigits/notation/targetUnit/view`，无 tableUI/scatterUI/无 E 字段）
  create/load/commit/export/import(replay passed)/duplicate 全部保数据；garbage 不写入；
  tableUI（hidden/title/format/align/title）与 scatterUI（mode/title/range/zoom/points/
  manualSource/table{tableId,xCol,yCol,rows}）经 export→import→duplicate 全字段深等；
  草稿保存不覆盖修订/settings；两个任务 settings 互不泄漏。
- Chrome 旧任务：直接写 `cm:index / cm:task / cm:rev`（schema 1、旧字段、带注释源码 + display）
  + `cm:ui:lastTask` 重开：6 格/2.417 正确；旧 settings 原样；F1 注释/值/量纲/形状有效；
  Ctrl+D rho 详情有量纲/来源/值；补全 rh→rho、2 @→单位；编辑提交后旧 settings/display 保留；
  export/import/duplicate 保留注释/旧 settings；导入副本 F1 仍有效。
- demo（`examples/r2-demo.cmeasure`，真实 `#importFile`）：18 格全成功无诊断无 unknown；
  `eqs` 解结构摘要（唯一解 u=2/v=1、残差/迭代、hint、折叠 message、eqs[u]/eqs[v] 标量）；
  y 缺测数组 `{1, 2, 3, _, 5, …}`；2 表（12+4 行）5 图（3/11/10/4/10 点，表源 table 模式）；
  tableUI 列标题/ scatterUI 表格源恢复。
- D 设置 undo/redo（Chrome 真实 UI）：改 c_tbl 列标题 → 落 doc.settings.tableUI → undo 标题回
  `位置 x[n]` 且表头重渲染 → redo 新标题 → undo 回原；全程 `scatterUI.c_s_table` mode=table/10 点
  不丢。撤销/重做后继续编辑 c_m 草稿（见 §3.1 修复）并落 draft；随后多详情 + 收起全部 → 草稿/
  修订/表图/设置/undo 全保留。
- 任务隔离：demo → 旧任务（无 tableUI/scatterUI 泄漏、旧 settings 保留）；旧任务 → demo
  （标题/表源恢复、F1 指向 demo eqs）；duplicate 后可继续编辑 scatterUI 标题（克隆任务独立）。
- 刷新 demo 后 table/scatter/设置恢复（由 lead 的 `r2-demo-browser.mjs` 21/21 及本测试
  旧任务重开/切回进一步覆盖）。

### 2.7 lead 补充：新 result kind 渲染（`page.mjs` `updateCellResult` / `resultCopyText`）
- `bool` → `true`/`false`；`missing` → `_`；`declaration` → `var d @ m · 未赋值`（名/单位/状态）；
  `iterator` → `n in 1..3 · 3 项`；`solution` → 结构化 `.solution-summary`：
  - 头部 `唯一解 / 数值解(局部近似) / 无穷多解(欠定) / 无解(矛盾)` + 原始 status；
  - 每个变量 `.solution-var[data-var][data-state]`：`u = 2`、`v = 1`、近似用 `≈`、free 标注
    “自由变量(特解取 …)”、带单位（measure 值）；无解分量有说明；
  - `.solution-free`（freeVars）、`.solution-metrics`（残差/迭代）、`.solution-hint`（初值相关/
    按测量中心值求解/不传播不伪造误差/病态/无解等直接可见）、`<details class="solution-message">`
    折叠完整 message/初值提示。
  - 解分量 `s[x]` 仍是标量（real/measure），正常显示；`resultCopyText` 对 solution 输出可读摘要。
- `resultCopyText` 递归处理新 kind：`missing→_`、`bool→true/false`、声明、迭代器、solution
  可读摘要、数组（R2 带 shape → `{…}`；旧 VSeq 保持 `[…]` 兼容）、table/scatter 可读文本。
  序列 UI 也用同一函数 → `{1, _, true}` 不再出现 `{"state":"missing"}`。
- 修复旧 `trimExp` 负指数 bug：`5.551e-17` 之前显示成 `5.551e--17`（`e--17`），已改为
  `e-17`；影响解结构残差与任何科学记数小数(旧 `fmtReal` 小值也受益)。
- 保持旧 measure/int/real/formula/sequence/旧详情/复制/公式 LaTeX 不变；旧测试全绿。

## 3. 过程中发现并修复的集成 bug

### 3.1 撤销/重做/重开同 id 任务后编辑写不进 `state.cells`（真实 bug，E 修复）
- 现象：demo 改列标题 undo/redo 后再编辑 c_m，`textarea.value` 变了但 `state.cells[0].source`
  不变、draft 记录旧源码；Chrome 草稿测试发现。
- 原因：`applySnapshot` / `applyDocData` 新建 cell 对象时 id 不变，`renderCells()` 按 id 复用旧
  DOM 元素；其 input/keydown 监听闭包仍持有旧 cell 对象 → 输入更新旧对象。
- 修复：新增 `clearCellEls()`；`applyDocData`（开任务/草稿/冲突载入）与 `applySnapshot`
  （undo/redo）先丢弃旧 DOM+map，再让 `renderCells` 用新 cell 重建监听。已由 demo 草稿+
  tableUI undo/redo + 旧任务副本继续编辑 Chrome 断言覆盖。
- 另修 `getCompletionContext` 不再回写 `cell.source`：Node DOM 桩测试用假 textarea 调
  `onSourceInput`，真实 `objs.source.value` 为空，回写会清空源码（`check-page-smoke` 从
  26/38 恢复到 **38/38**）。真实浏览器中 `onSourceInput` 已同步，无需回写。

### 3.2 `table`/`scatter` 环境定义冒充名称变量，抢内置补全插入
- 现象：已有 table 格后输入 `tab`，候选多出 kind=table 的“变量”项，Tab 接受成 `table`
  而非 `table[`。
- 修复：`latestDefBefore`/`activeBindings` 跳过 kind `table|scatter`（它们不是可引用名称绑定；
  F1 在定义处仍走 topDef 直接显示表/图定义；其它位置的 `table`/`scatter` 归内置）。
- Node 回归：`tab → table(kind=builtin, insert="table[")`、`sca → scatter(insert="scatter[")`；
  Chrome：Tab 接受 `table[`。

### 3.3 行内动作按钮点击被焦点布局位移吞掉 / 压住源码首字符
- 现象：宽屏 `.cell-actions` 原 `left:-46px` 与源码首字符重叠（hover 首字符命中按钮）；
  移到左侧空白后，点“详情”时 mousedown 使焦点进入按钮 → `:focus-within` 显示插入条 →
  另一格收/放插入条导致按钮位移、mouseup 落到容器，`click` 不触发（旧展开无法打开）。
- 修复：`.cell-actions` 宽屏 `right:100%`（不压源码）；`actions.addEventListener("mousedown",
  ev.preventDefault())` 不抢焦点（与已有 result-actions/insert-bar 一致），点击“详情/复制/
  公式”不打断当前编辑/详情焦点。Chrome：旧展开与 Ctrl+D 面板可叠加（3 个）；D 126/126 仍过。
- 说明：这改动了 D 的共享 CSS 小区域（`.cell-actions` 位置）与 page 的 actions 容器；
  未改 D 的 r2-table/r2-scatter 语义/DOM；D 截图已由 D 测试重跑验证后 restore。

### 3.4 其他小修
- `trimExp` 负指数 `e--17`（见 §2.7）。
- `maskSource` 无 `#` 的行 `commentText` 为 `null`（原实现空串会误当独立注释，导致空行不断开）；
  行详情 `scanIdentifiersOnLine` 的 `lastIndex` 误用（原实现用切片文本 + 行偏移导致取不到行标识符）。
- `latestDefBefore` 跳过 table/scatter；`describeTopDef` 预声明↔赋值引用循环（用
  `noDeclaration` 选项打破）与跨 cell 同名行号注释误去重（改用对象拼接）。
- Node/browser 测试补充：`table/scatter` 定义不抢补全、预声明/迭代/解分量/属性/单位回归。

## 4. 与核心/D 的共享边界（未改项）
- **MoonBit core**：未改任何 core/A/B/C/D 的 r2 模块、未改 `web/js/kernel.js`（当前为 main
  `1c987e7` 已提交离线内核）。`moon check` 0 errors、`moon test` 198/198 为 main 基线复核。
- **API 边界**：内核只有 run/latex/convert（+ D 的 table_latex 走 `handle_request`）；E 未新增
  RPC。`r2-interactions` 纯 JS 只做源码结构/注释/作用域/单位读法静态识别 + 读内核结果字段；
  所有数值/量纲/求解/数组/表格/散点计算仍经 Worker 调真实内核。
- **`store.mjs`**：未改（兼容性由模块/浏览器测试覆盖）；**`worker.mjs`**：未改（保留
  run/latex/convert/table_latex 分派）。
- **D 模块**：`r2-table.mjs` / `r2-scatter.mjs` 未改；`r2-host` DOM、插入菜单、tableUI/scatterUI、
  `tableUiOf/scatterUiOf/renderTableResult/renderScatterResult/currentTableResults/
  insertNewCell/openInsertMenu`、`cleanSettings` 两段、显示菜单“设为本项目设置/清除”保留。
  D Chrome 126/126、demo 21/21 复核。
- **旧回归**：browser-smoke 12、accept2 16、lead-acceptance 48、e2e 37+23、r2-lead 189、
  r2-d-modules 88、Node checks 12/45/30/38/全过；MoonBit 198。未改旧测试断言。
- **文档/ownership**：只改 E 名下文件；未提交生成物 kernel.js / pkg.generated.mbti（moon 生成
  的 mbti 已 restore）；D 截图目录已 restore。`tests/acceptance/r2-demo-browser.mjs` 来自
  main `1c987e7`，已在本分支实跑 21/21。

## 5. 实际命令与原样摘要（本 worktree 最终实跑）
```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
node scripts/build-kernel.mjs        # 仅首次探测;实际使用 main 已提交 kernel.js;未提交生成物
moon check --target-dir target/r2-e   # Finished ... (128 warnings, 0 errors)
moon test --target-dir target/r2-e    # Total tests: 198, passed: 198, failed: 0  (exit 0)
node tests/acceptance/r2-e-modules.mjs    # [r2-e-modules] passed 147, failed 0
node tests/acceptance/r2-e-browser.mjs    # [r2-e-browser] passed 152, failed 0, skipped 0
node tests/acceptance/r2-d-browser.mjs    # [r2-d-browser] passed 126, failed 0, skipped-sections 0
node tests/acceptance/r2-demo-browser.mjs # [r2-demo-browser] passed 21, failed 0
node tests/acceptance/browser-smoke.mjs   # [browser-smoke] passed 12, failed 0
node tests/acceptance/browser-accept2.mjs # [browser-accept2] passed 16, failed 0
node tests/acceptance/r2-d-modules.mjs    # [r2-d-modules] passed 88, failed 0
node tests/acceptance/web/check-completion.cjs # 通过 12,失败 0
node tests/acceptance/web/check-mock.cjs       # 通过 45,失败 0
node tests/acceptance/web/check-page-fn.cjs    # 通过 30,失败 0
node tests/acceptance/web/check-page-smoke.cjs # 通过 38,失败 0
node tests/acceptance/web/check-web-assets.cjs # 全部通过
moon build --target native          # Finished ... 0 errors (exit 0)
node tests/acceptance/r2-lead-acceptance.mjs # [r2-lead-acceptance] passed 189, failed 0
node tests/acceptance/lead-acceptance.mjs    # [lead-acceptance] passed 48, failed 0
$env:CAIRN_E2E_STRICT='1'; node tests/e2e/e2e-run-all.mjs
# e2e-run 汇总: 37 passed, 0 failed, 0 skipped (strict)
# e2e-store 汇总: 23 passed, 0 failed
# [e2e-run-all] 结果:通过
```
Chrome：headless `C:/Program Files/Google/Chrome/Application/chrome.exe` + Playwright
（`C:/workspace/Projects/Cairn/editor/node_modules`）；本地静态 server 随机端口；真实 Worker
内核；测试自清理；无页面/控制台错误（两流程最终断言 `errors.length===0`）。

## 6. 截图(`devlog/r2-e-shots/`)
- `01-f1-comment.png` F1 变量注释/值/量纲/形状/定义位置/同名单位解释(含 HTML 注释原文)
- `02-completion-property.png` 数组属性补全 `arr.shape`
- `03-ctrl-d-details.png` Ctrl+D 当前行详情(注释+符号+旧结果详情)
- `04-ambiguity-f1.png` F1 在 `2 m` 上的单位解释+改写按钮
- `05-ambiguity-preview.png` 预览同名单位提示+`改写为 2*m`
- `06-before-collapse-all.png` / `07-after-collapse-all.png` 多详情+F1 收起前后
- `08-demo-solution.png` demo `eqs` 解结构摘要(唯一解 u=2 v=1、残差/迭代、折叠说明)
- `09-demo-table.png` demo 表格(12 行 + 列标题设置)
- `10-demo-f1-multidetail.png` demo 多详情 + F1(eqs)
- `11-demo-after-collapse-all.png` demo 收起全部后(18 格/表图仍在)
- `12-narrow-topbar-sticky.png` 390×720 滚到底部,sticky 顶栏“收起全部详情”仍可达
（全部由 `r2-e-browser.mjs` 真实 Chrome 运行生成；D 截图不重写纳入本提交。）

## 7. 已知边界 / 未运行 / 留给 lead
1. **未调用 core `analyze_number_names`**：core 无该 RPC；E 用静态单位读法（与 R2-A 记录/单位表
   同步，由 Node 读 `units.mbt`/`parser.mbt` 断言）只作 F1/歧义提示与改写建议；核心 `2 m` 仍
   由内核读作单位米，未受影响。若后续 core 暴露 RPC，可把 `scanUnitReads` 替换为真实读法。
2. **F1 属性名**：`.len/.shape/.clear` 本身不是 F1 目标（接收者/值/形状可 F1；补全给属性）；
   F1 注释内标识符不解析（Ctrl+D 注释行显示绑定）。
3. **悬停定位**：Chrome `caretPositionFromPoint` + 镜像降级；textarea 软换行长行时镜像按字符
   宽度估算可能与换行显示略有偏差（本轮测试均为短行/单行；换行长行悬停边界未逐一验证）。
   不用鼠标只用键盘时 F1 走 textarea 光标，不受影响。
4. **IME**：用 CDP `Input.imeSetComposition` + 真实 Enter/Tab/insertText 模拟组合输入，验证了
   `isComposing=true`、事件不 preventDefault、不弹层/不误提交/提交后保留；**未接入系统级中文
   IME 输入法引擎实机逐字验证**（例如微软拼音候选窗交互），仅 headless Chrome 合成组合事件路径。
5. **同名单位改写范围**：只对“数值后第一个隐式单位原子”给一键改写（`2 m`、`2 m^2`、`2 m/s`
   的首个 m）；测量字面量（`81 +/- 0.3 g`）与单位链后续原子、`@` 显式单位不提供改写；
   数组字面量 `1 m` 会提示并可改写。`2 m` 永远是单位米（核心未变）。
6. **解结构摘要**：完整 message 折叠在 `<details>`；主摘要/各分量/自由变量/残差/迭代/初值/
   中心值提示直接可见。nsolve 单变量唯一解返回标量（real/measure）仍按原标量显示，不强行
   包装成解结构。
7. **详情/补全为会话态**：不写 doc；刷新后注释/F1/Ctrl+D/补全由 source+重算恢复；F1/详情
   不会自动重开（无新 doc 字段，旧 schema 无需迁移）。旧 measure 的“就地编辑”不在收起全部
   范围内（它是编辑器）。`tableUI/scatterUI` 仍为 D 的设置与恢复，E 未改其语义。
8. **测试环境的旧回归**：`check-page-smoke` 因 §3.1 回写问题一度 26/38，修复后 38/38；
   最终全绿。D Chrome 跑会重写 `devlog/r2-d-shots`（已 restore）；`r2-demo-browser` 会生成
   `devlog/r2-demo-final.png`（未纳入 E 提交）。`moon` 生成的 `.mbti` 已 restore。
9. **未做/未验证**：无新 RPC/worker 协议变更；未改 core/求解/数组/D 图形算法；未做真机触屏/
   Safari/Firefox；未跑真实发布/推送。演示任务/最终报告由 lead 统一收敛。

## 8. 给 lead 集成注意
- 合并本分支需保留：`web/js/r2-interactions.mjs`（新）、`completion.mjs`/`page.mjs`/`style.css`/
  `index.html`、`tests/acceptance/r2-e-*.mjs`、`devlog/R2-E.md`、`devlog/r2-e-shots/`。
- 不要提交 `web/js/kernel.js` 的本分支变化（本分支未改）；真实内核以 main 最新构建为准。
- `page.mjs` 保留 D 的 `tableUI/scatterUI`/`r2-host`/插入菜单/显示设置逻辑；E 改了
  `.cell-actions` 宽屏定位（right:100%），并给所有 cell-actions 加 mousedown preventDefault
  （不抢焦点、避免插入条布局位移）；如 D 后续改 `.cell-actions` 位置，请保留“不压源码 + 点击
  不引起焦点/布局位移”两点，否则旧展开点击可能失效。
- `page.mjs` 的 `handleRunResponse(res, explicit, payload)` 新增第三参（记录 `_executedSource`），
  `performRun` 已传；若有其它调用（旧测试直接二参调用）第三参可为 undefined → 符号表退化为
  “fresh result 即已执行”（Node check-page-smoke 即如此），不影响旧行为。
- `applyDocData`/`applySnapshot` 现在先 `clearCellEls()` 重建 DOM；如后续 D 依赖“同一 DOM
  节点跨撤销保留”，需注意（当前 D 测试 126/126 通过；表/图由 D 自己的 ui 设置重建）。
- `trimExp` 已修负指数；若 A/B/C/D 有依赖旧 `e--17` 的断言（不应有）请知会。
- 旧测试无需更新：本分支未改任何旧断言。`r2-e-browser` 使用的 Playwright `waitForFunction`
  对 async 断言在本机存在不真等待的竞态，因此测试内改用 `pwait()` 轮询（非产品代码）；
  `tests/acceptance/r2-demo-browser.mjs`（lead）独立 21/21 通过。
- 最终提交：见下一条 git 提交（本 devlog + 截图 + 最终测试/修复）；分支 `r2/e-interactions`，
  不 push。若合并时 main 又有新提交，保留 D/E 两侧功能，冲突时以“两侧功能都在”为准并重跑
  `r2-e-browser`/`r2-d-browser`/`r2-demo-browser`。
