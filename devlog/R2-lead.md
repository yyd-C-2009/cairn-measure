# R2 主代理集成记录

## 组织

- 先清理当前任务目录：删去已被首轮仓库版本取代的 6 个临时检查脚本与 MoonBit 速查临时副本；
  首轮标准归档到 `docs/archive/Cairn-Measure-v0.1.md`，R2 指令副本在
  `docs/DSH-Cairn-Measure-R2.md`。源代码始终在相邻仓库 `../cairn-measure`，未把业务代码写进任务目录。
- 先提交共享接口 `7afbad8`：扩展 `Value/AST/DisplayState/VarInfo`，建立 B/C/D 扩展类型文件、
  冻结钩子与 `docs/R2-CONTRACT.md`；再启动子代理。
- 子代理在隔离 git worktree/分支工作并各自提交，由 lead 快进/合并、接线、全量回归；未 squash、
  未 push、未发布。A/B 首批使用 `ustc/glm-5.3-flash`；后续 C/D/E 等使用
  `deepseek-account/deepseek-flash`（DeepSeek-V4.1-Flash）。首批 A/B 一度延迟时另启动独立备份
  A2/B2；A2/B2 分支仅归档未合并，避免重复模块。

## 合入的关键提交（按主题）

- 共享接口：`7afbad8 feat(r2): 统一共享类型与扩展钩子并归档首轮标准`
- A 语言：`ca2ac27`（§1–§3 语言核心）、`b5be927`（开发记录）；主线 `moon test` 复核 100/100。
- B 数组：`ad40dd4`（数组/迭代/谓词/拼接钩子）、`65903b3`（合并 A 后集成）、
  `0c14ba7`（lead 接续：EArrow 分支、集成测试修正）。
  原 B 子代理在补 E2E 测试阶段遇供应商 HTTP 422；lead 审阅其未提交修复、复跑 128 项并提交。
- C 数值/求解：`8653d3e`（数学函数/量纲/线性）、`467f2c9`（前向 AD+LM nsolve）、
  `df2838c`（带量纲多项式根）、`a3c69e0`/`dde4a7e`（± 测量按中心值标注）、
  `3818115`（abs 整数保持）、最终 `2fc37ea`（merge A+B 后 167/167，E2E 8/8 实跑）。
- D 表格/散点：`d803d94`（核心/JSON/LaTeX/散点）、`eebf4e2`（前端组件/接线）、
  后续实测修复与文档至 `c3e5abf`；最终 main 上 198/198 与 Chrome 126/126。
- lead 集成：
  - `068d902`：接线 `r2_try_array_binop`/`r2_try_array_neg`，加入 `tests_r2_integration.mbt`
    的 A+B+C 真实 `run_cells` 验收（173 项全绿时提交）。
  - `94f5a5e`：A–D 合入后重建离线浏览器内核（`web/js/kernel.js`）。
  - `eb9e4c2`：修 `true + 1` 被静默折算为数值（以及 `2 * false`）→ `params` 诊断；
    `VMissing` 参与顶层算术传播缺测而非当 0；补 6 项集成测试断言。
  - `331da35`：新增 `tests/acceptance/r2-lead-acceptance.mjs`，native batch 与 JS 内核双宿主
    跑 R2 主要示例（最终 189 项通过，0 失败）。
  - `29c87ee`：同步严格类型修复重建浏览器内核。
  - `4bec643`：新增 `examples/r2-demo.cmeasure`（18 格，经 JS 内核重放 ok:true；UI 实测见 E 记录）。
  - `6f9304e`：补记 R2-B 的集成收尾。

## 主代理复核结果（E 合入前）

| 检查 | 实测结果 |
|---|---|
| `moon test --target-dir target/r2-lead`（A–D） | 198 passed / 0 failed |
| `node tests/acceptance/r2-lead-acceptance.mjs` | 189 passed / 0 failed（每个 run 组同时核对 batch 与 JS 逐字节一致） |
| `node tests/acceptance/r2-d-modules.mjs` | 88 passed / 0 failed |
| `node tests/acceptance/r2-d-browser.mjs`（真实 Chrome） | 126 passed / 0 failed / 0 skipped-sections |
| `node tests/acceptance/lead-acceptance.mjs`（首轮） | 48 passed / 0 failed |
| `CAIRN_E2E_STRICT=1 node tests/e2e/e2e-run-all.mjs` | e2e-run 37/37、e2e-store 23/23，严格模式 0 skipped |
| `node tests/acceptance/browser-smoke.mjs` | 12 passed / 0 failed |
| `node tests/acceptance/browser-accept2.mjs` | 16 passed / 0 failed |
| `tests/acceptance/web/check-*.cjs`（6 个） | 12 / 45 / 30 / 38 / 15 + 资源检查，均通过 |

E 合入后的最终数据与已知边界见 `ACCEPTANCE-R2.md` 与 `README.md`。

## E 合入后的最终复核（main `42b6ba9` 代码树）

- E：`23d13f0`（注释/符号/F1/补全/同名单位改写/Ctrl+D/收起全部/新 result kind 渲染）与
  `42b6ba9`（真实 Chrome 152 断言、Node 147 断言、撤销/重做旧闭包/行内按钮焦点/补全回写等修复、
  12 张截图与 R2-E devlog）；分支 `r2/e-interactions` 已快进合入，未 squash。
- 最终 main 复跑：`moon check` 0 errors；native `moon test` **198/198**、JS target 仅 `src/core`
  **198/198**（全仓 JS test 会撞既有 native-only cmd/batch，见验收边界）；`r2-lead-acceptance`
  **189/0**；`r2-e-modules` **147/0**；`r2-e-browser` **152/0/0 skipped**；`r2-d-modules` 88/0；
  `r2-d-browser` **126/0**；`r2-demo-browser` **21/0**；`r2-clear-undo-browser` **5/0**；
  首轮 lead-acceptance 48/0、strict e2e 37/0+23/0、smoke 12/0、accept2 16/0、旧 Node checks
  12/45/30/38/15 + resources 全部通过。
- lead 另补真实 Chrome `a.clear` 工具栏 Undo/Redo 回归：清空后撤销恢复原数组 length3/cleared=false，
  重做再为长度 0/cleared=true。generic 文本区 Ctrl+Z 仍为文本撤销，清除提交使用顶栏 Undo/Redo。
- 最终演示任务实测 18 格全部成功、类型齐全、无 unknown JSON；`devlog/r2-demo-final.png` 为最终真实
  Chrome+Worker 首屏截图。详细边界与逐条证据见 `ACCEPTANCE-R2.md`。

## 集成注意

- `R2-CONTRACT.md` 的所有权表是分工指引；实际测试文件均按 MoonBit 要求放在 `src/core/tests_r2_*.mbt`。
- 主树 `web/js/kernel.js` 是生成物，最终由 lead 用 `node scripts/build-kernel.mjs` 重建；
  D 的浏览器测试会重写截图，运行后应 `git restore devlog/r2-d-shots`，不做无意义二进制提交。
- 没有把未运行的浏览器/移动端项写成通过；详细未验证边界在各模块 devlog 与最终验收矩阵。
