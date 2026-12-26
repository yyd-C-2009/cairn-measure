# 主代理开发记录

## 2026-12-26
- 阅读任务说明与 Cairn Measure 0.1 标准(两份 md 内容一致)。
- 检查 C:\workspace\Projects\Cairn:私有 Python 项目,无 LICENSE;按约定不复制代码,仅借鉴交互思想(修订号冲突、草稿独立恢复)。记录于 SOURCES.md。
- 安装 MoonBit 0.1.20261218 至 %USERPROFILE%\.moon(官方安装脚本)。
- 探针确认语法:match 用 =>;Json 在 moonbitlang/core/json(@json),Json::object 接 Map[String, Json],Json::number(d, repr?=String?);guard ... is 模式可用。
- 建立骨架与 CONTRACT,随后启动 A/B/C/D 四个子代理。

- 15:02 D 报告契约冲突:单位名 m/r 被保留导致球密度示例失败。裁决:单位名不保留;CONTRACT §3 已更正,通知 core-a。
- 安装并验证 MoonBit JS iife 导出链路:pkgtype(kind: "foreign_library") + link.js.format=iife + exports → globalThis.cm_*;新建 src/kernel 导出包与 scripts/build-kernel.mjs(待 D 的 handle_request)。
