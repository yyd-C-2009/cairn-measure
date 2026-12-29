# Cairn Measure R2.2 实施与验收记录

基线：`00dfb5c`（R2.1 结构整理版）。本轮实现 R2.2 五项功能并保持离线、本地计算与既有 schema 1 兼容。

## 新增语法/协议与迁移

- **列表赋值格式化（协议 `format`）**：`{"op":"format","language":"0.1","source":"d={1,2,3}"}`，返回 `{ok:true, source, changed}`。核心 `src/core/lang/format.mbt` 使用 lexer token 嵌套深度切分元素，并用 `parse_cell_source` 的 `SAssign/EArray` AST 校验；短列表规范为 `name = {1, 2, 3}`，超过 88 列按完整元素换行、两空格缩进、闭括号对齐并递归嵌套；解析失败原样返回。数字原文、单位、字符串与注释来自原源码切片。
- **缺测谓词语义**：在 `interp.mbt` 的 `compare_pair`、`eval_compare_chain` 与 `EBinop` 的 `and/or/xor` 分支统一处理。任一直接操作数为 `VMissing` 时六种比较及逻辑运算均返回 `false`（含 `_ != 0`、`_ == _`、`true or _`）；保留 `false && nope`、`true || nope` 的短路错误屏蔽；算术继续传播缺测，真实类型/单位/未定义/越界错误不变。筛选谓词复用同一求值路径，不再维护第二套语义。
- **OLS 拟合（`fit`）**：新增 `fit[ref["图标签"], 1 | 2]`（1=直线、2=二次多项式）。从目标图实际散点做 Householder QR 最小二乘（复用 `numeric.r2c_lstsq_qr`），按原行键成对使用散点阶段已过滤缺测的点，横轴为 `x[n]`/`x[i]` 也可拟合；不把手写 `curve` 的直接绑定规则放宽。结果 `VChart(chart_kind="fit")` 输出 `fit` 元数据（系数、系数量纲、有效/跳过点、RSS、实际 x 区间、x/y 单位），拟合曲线进入 `curves` 参与预览、图例、保存、重算与导出。样本不足/秩亏/非有限值给单一诊断，拟合单元报错时清除旧结果，不保留误导性旧曲线。界面不把 OLS 标为 ODR，不依赖外部库。
- **文档模型 v2 与旧 schema 1 迁移**：`src/web/js/r22-model.mjs` 定义 `docModelVersion=2`；载入/导入时 `upgradeDocModel` 在 `settings.docModelVersion` 记录版本并把旧 schema 1 文档升级到 v2，顶层 `.cmeasure` schema 保持 1 以兼容既有导入/导出。DSL 未承载的 `tableUI`/`scatterUI` 样式与元数据继续保存在 `settings` 中。
- **最小源码改写**：`r22-model.mjs` 用字符串/注释/括号深度扫描定位 `scatter[...]`、`table[...]` 调用，图形公式/手动点与表格表头/列表达式/增删行列只改写对应源码片段；表格新增/删除列按换行分隔行操作（与 `parse_table_call` 一致），不按逗号盲目 `split`。

## 五项功能落地

1. **列表布局与格式化**：列表赋值行通过 `.is-list-assignment` 隐藏重复行内结果并回收整列，源码占满全宽；普通标量与主动求值列表仍显示结果。焦点真正离开“编辑器 + 补全弹层 + 本行工具”焦点域时异步调用 `format`；输入中/IME 组合中/内部切焦不改写，异步返回前源码变动也不覆盖。格式化前快照入撤销栈，一次撤销恢复原文，重做恢复格式化结果；切换任务前先格式化当前活动单元格。
2. **缺测与谓词**：核心运算符穷举与表格/筛选/散点配对测试见 `src/core/lang/r22_wbtest.mbt` 与 `tests/acceptance/core.mjs`；`x={1,_,3}` 经 `x[i] > 0` 筛选保留原行键 1、3 且 y 配对不错位。
3. **统一执行与详情**：顶栏新增运行按钮；按钮、`Ctrl/Cmd+Enter` 与各编辑入口统一调用 `executeCellById` 单一命令，先同步当前编辑再整页重放一次。忽略 `e.repeat`、阻止冒泡，保留 `runGen` 过期 Worker 响应保护。`Ctrl/Cmd+D` 同目标开关当前详情、换行作用于新目标；详情打开以触发按钮/源码行作锚，记录 viewport top，`preventScroll` 聚焦并仅补偿锚点偏移，不居中、不干扰显式跳转/用户滚动；收起不做锚点纠正，只容许滚动边界夹限。鼠标与快捷键共用同一展开流程。
4. **图表双向编辑与顶栏**：表格可编辑表头显示标题（样式元数据）、双击单元格/列编辑列源表达式（公式派生值定位源表达式，不静默转静态）、增删行列；图形支持图例选中系列、标题/轴域/缩放/样式/手动点编辑并最小改写真实 DSL，代码编辑经解析重算，非法草稿保留上次有效图表与可修复源码。固定顶栏下新增 `#contextbar` 上下文工具/状态区（数据源、选集、标题、轴、缩放、样式、系列、曲线、OLS 拟合、模式、运行、帮助/告警），正文保留编辑面与 SVG/PNG/TikZ/TeX 导出，整篇 LaTeX 仅保留任务菜单。告警按对象 ID + 诊断码 + 原因去重并在每次重建时清除消失原因；正文重复的 `x[n]`/禁用原因与重复“尚未执行”已移除/去重。窄屏折叠次要工具不覆盖正文。
5. **函数拟合**：核心/协议/UI 全部接入；顶栏/曲线面板“OLS 拟合”生成等价 `fit[ref["标签"], 次数]` 代码单元；拟合摘要显示系数及量纲、有效/跳过点、RSS 与区间；`x={1,2,3,4}, y={3,_,7,9}` 得截距 1、斜率 2、3 个有效点、RSS≈0；另测 `y=x²−2x+3`、带单位（截距 m、斜率 m/cm）、样本不足与重复横坐标秩亏/非法次数清旧曲线。

## 自动化与证据

| 命令 | 结果 |
|---|---|
| `moon check` | 0 errors，114 条既有 warnings |
| `moon test --target native` | 68 passed, 0 failed |
| `moon test --target js src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text` | 68 passed, 0 failed |
| `moon build --target native` | 通过 |
| `node scripts/build-kernel.mjs` | 通过，重新生成 `src/web/js/kernel.js` |
| `node tests/acceptance/core.mjs` | 178 passed, 0 failed（batch 与 JS 响应逐字节一致） |
| `node tests/acceptance/regression.mjs` | 189 passed, 0 failed |
| `node tests/acceptance/ui.mjs` | 137 passed, 0 failed（真实 Chrome headless + Worker + store） |
| `node tests/acceptance/copy-group.mjs` | 31 passed, 0 failed |
| `node tests/acceptance/store.mjs` | 19 passed, 0 failed |
| `node tests/acceptance/cli.mjs` | 37 passed, 0 failed, 0 skipped |
| `node scripts/export-demo.mjs` | 34 passed, 0 failed |

### 截图与锚点实测

- 证据脚本：`scripts/r22-evidence.mjs`。
- 三组前后截图（375/1280/1850 px 列表赋值行格式化前后）：`devlog/r22-shots/list-{375,1280,1850}-{before,after}.png`。
- 三档宽度均无整页横向溢出；超过两屏的 scatter 详情在页中/页尾连续开关，锚点与上一行偏移均为 `0 px`（详见 `devlog/r22-shots/evidence.json`）。

## 未测/已知边界

- 浏览器自动化仅覆盖桌面 Chrome headless；Firefox/Safari/真机触控与系统级中文 IME 未运行。
- 拟合仅提供 OLS 直线与二次多项式（稳定 QR），不提供 ODR。
- 表格单元格直接编辑作用于该单元格所属列的源表达式（不改写为静态数据），与“公式派生值不静默转静态值”一致；静态数据表不是本轮新增语法。
- `.cmeasure` 文件级 `schema` 保持 1；文档模型版本通过 `settings.docModelVersion=2` 表达并对旧文件自动升级。
