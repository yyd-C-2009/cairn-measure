# Cairn Measure 原生桌面原型（Windows 优先）

独立目录、独立 MoonBit 模块：可单独构建/运行，删除整个 `native-ui/` 及
`docs/UI-NATIVE-PROGRESS.md`、`tests/acceptance/native-ui.mjs` 即可完全移除，不影响
Web 入口、CLI 与数值内核。

- 框架：`NoahLiu/native-gui@0.3.3`（MIT，纯 MoonBit 自绘 Win32 窗口控件）。
  `0.3.4` 在 MSVC 下因 `win/stub.c` 的 `static void l1_note_set` 前置声明缺少定义
  编译失败（C2129），因此固定 0.3.3。
- 计算：不复制任何数值算法。优先调用根仓库现有 `batch.exe --json <file>`（异步子进程，
  按代次丢弃过期响应，可取消）；找不到 `batch.exe` 时退化到进程内
  `@protocol.handle_request`（同步，状态栏标明限制）。
- 文档：保留 `.cmeasure` 未知顶层字段、cell 扩展字段、settings/labels/captions/
  refBindings/view 原样；另存使用临时文件原子替换，写入失败保留原文件与 dirty。

## 构建与运行

先确保根仓库原生 batch 已构建（原型默认会自动从 exe 位置向上查找）：

```powershell
cd C:\workspace\Projects\cairn-measure
moon build --target native
cd native-ui
moon build --target native app
# 产物：native-ui/_build/native/debug/build/yyd-C-2009/cairn-measure-native-ui/app/app.exe
# 可运行：
moon run --target native app -- ..\examples\demo.cmeasure
```

`native-ui/moon.work` 仅把当前目录与仓库根加入本原型工作区，根模块自身的 `moon build`
不受影响。根 `moon.mod` / `moon.pkg` 未修改。

## 验证钩子（自动化/实机验证，不影响普通启动）

```text
app.exe [文档.cmeasure]
  --open <in> [--set <cellId> <源码>]...
  [--set-later <ms> <cellId> <源码>]...
  [--save-as <out>] [--reload] [--screenshot <png>] [--dump <json>]
  [--dump-raw <json>] [--scroll <px>]
  [--import <csv>] [--import-apply] [--import-error <列>=<目标列>]...
  [--cancel-ms <n>] [--rerun-ms <n>] [--quit-ms <n>]
```

## 测试

```powershell
cd native-ui
moon test --target native app        # 13 项白盒/无头交互测试
cd ..
node tests/acceptance/native-ui.mjs  # 实机窗口 + Web/native 结果对比 + 场景验收
```

## 已知限制与回退

见 `docs/UI-NATIVE-PROGRESS.md`。本次未修改 `src/core` 数值实现、Web、CLI、
`LICENSE`、R3.3.1 数值验收或 R3.4；未提交、推送或发布。
