# 主代理开发记录

## 2026-12-26
- 阅读任务说明与 Cairn Measure 0.1 标准(两份 md 内容一致)。
- 检查 C:\workspace\Projects\Cairn:私有 Python 项目,无 LICENSE;按约定不复制代码,仅借鉴交互思想(修订号冲突、草稿独立恢复)。记录于 SOURCES.md。
- 安装 MoonBit 0.1.20261218 至 %USERPROFILE%\.moon(官方安装脚本)。
- 探针确认语法:match 用 =>;Json 在 moonbitlang/core/json(@json),Json::object 接 Map[String, Json],Json::number(d, repr?=String?);guard ... is 模式可用。
- 建立骨架与 CONTRACT,随后启动 A/B/C/D 四个子代理。

- 15:02 D 报告契约冲突:单位名 m/r 被保留导致球密度示例失败。裁决:单位名不保留;CONTRACT §3 已更正,通知 core-a。
- 安装并验证 MoonBit JS iife 导出链路:pkgtype(kind: "foreign_library") + link.js.format=iife + exports → globalThis.cm_*;新建 src/kernel 导出包与 scripts/build-kernel.mjs(待 D 的 handle_request)。

## 2026-12-26 整合与最终验收(lead)
- 四个子代理交付: A/B/C/D 均报完成; moon test 75/75; e2e-run 37 + e2e-store 23; C 的 6 个自测全过。
- 主代理集成: src/kernel(foreign_library + #export_name + js iife)→ scripts/build-kernel.mjs → web/js/kernel.js(818KB); node 与 Chrome 实测通过。
- 主代理验收: tests/acceptance/lead-acceptance.mjs 48/48(01–09、13);真实 Chrome 冒烟 browser-smoke 12/12;browser-accept2 16/16。
- 修复: renderCells 挂 DOM 后再 autoResize(textarea scrollHeight 在挂载前为 0 → 刷新恢复后输入行 0px);autoResize 改先置 0 再量,单行 30px。
- 分支: master→main;dev/a、dev/b、dev/c、dev/d 从 c5b0310 分出,各一条成果提交;main 按功能分提交(无合并)。
- 文档: README.md 重写(启动/退出/首个测试/验收/缺口);ACCEPTANCE.md;C 的 6 个自测移入 tests/acceptance/web/ 并改相对路径;浏览器验收脚本以可配置路径入库。
- 最终统计: moon test 75/75;lead-acceptance 48/48;e2e-run-all 2/2;browser-smoke 12/12;browser-accept2 16/16;C 自测 12/45/30/38/15+
