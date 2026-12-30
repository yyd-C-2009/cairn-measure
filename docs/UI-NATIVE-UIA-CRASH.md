# Windows Native UI · UIAutomationCore.DLL 访问冲突根因与修复

## 1. 故障现象

Cairn Measure native-ui（Windows 11，Debug/Release 均复现）创建窗口并显示页面后
随即异常退出。事件查看器记录：

- Faulting module: `UIAutomationCore.DLL`
- Exception code: `0xc0000005`
- Fault offset: `0x00000000000f9869`（用户机 Debug/Release 相同）

native-gui 0.3.3 的 `win/moon.pkg` 把 `uia_provider.c` 编入 Win32 后端，prebuild 的
Windows 链接参数包含 `uiautomationcore.lib ole32.lib oleaut32.lib user32.lib`。
窗口一旦被 Windows UI Automation 客户端（读屏/系统无障碍探测）查询，UIA core 就会
回调该 provider。

## 2. 根因分析（代码 + 调试证据）

`NoahLiu/native-gui@0.3.3` 的 `win/uia_provider.c` 存在多处 COM 接口契约与生命周期
错误，均与 Cairn-Measure 业务代码无关；`0.3.4` 与上游 `master`（2026-12-18）仍保留
相同实现（`0.3.4` 仅补了 DPI 坐标缩放），因此没有可用的上游修复，也不能靠升级框架
解决。

1. **错误的接口指针类型（主因）**
   - `IRawElementProviderFragment::Navigate`、`IRawElementProviderFragmentRoot::
     ElementProviderFromPoint`、`GetFocus` 在 SDK 中返回
     `IRawElementProviderFragment**`，但原实现签名是
     `IRawElementProviderSimple **ret`，并返回 `&wm_prov_new(...)->simple`
     / `&g_root_prov->simple`。
   - `IRawElementProviderSimple` 与 `IRawElementProviderFragment` 是 `WmProv` 中
     两个不同偏移的 COM 子对象（vtable 不同：Simple 7 槽，Fragment 9 槽）。
     UIA core 把 `Simple*` 当 `Fragment*` 继续调用 Navigate / GetRuntimeId /
     get_BoundingRectangle / get_FragmentRoot 时，会命中错误的 vtable 槽，
     造成越界访问与堆破坏（也表现为 UIAutomationCore 内部访问冲突）。
2. **根 provider 引用计数缺失 / 悬空引用**
   - `Navigate(Parent)` 返回缓存根 `g_root_prov` 时既没有 `AddRef`，也没校验
     `hwnd`；UIA 释放返回的引用会提前减到 0 并 `free` 根 provider，后续回调落到
     已释放对象。
3. **子元素错误地返回宿主 HWND provider**
   - `wm_prov_host` 对所有 provider（含快照子节点）都返回
     `UiaHostProviderFromHwnd(p->hwnd)`。子控件不是原生 HWND，却全部挂上同一个窗口的
     宿主 provider，UIA 把它们都按同一 HWND 宿主元素展开，既产生错误的
     Window/Transform pattern，也让完整树遍历进入异常状态（修复前 `FindAll` 得到
     2999 个后代节点，修复后为 232 个）。
4. **Pattern vtable 布局与 SDK 不符**
   - `IValueProviderVtbl` 缺少 `get_IsReadOnly` 槽（SDK 6 槽，实现只有 5 槽）。
     UIA 读取 ValuePattern 属性时调用到 vtable 末尾之外的函数指针，直接破坏堆。
   - `IExpandCollapseProviderVtbl` 把 `Expand` / `Collapse` 顺序写反。
5. **坐标口径不一致**
   - 子元素 `BoundingRectangle` 与 `ElementProviderFromPoint` 使用
     `GetWindowRect`（含标题栏/边框）作为原点，而语义快照坐标是客户区坐标。
   - 另缺 `LastChild` 导航。
6. **COM apartment 与线程模型**
   - provider 声明 `ProviderOptions_UseComThreading`，但 native-ui 主线程启动时未
     调用 `CoInitializeEx`；UIA 查询实际由 COM RPC 线程回调，而 UI 线程在每帧更新
     静态快照表。修复为启动时把 UI 线程初始化成 STA，使其符合 provider 声明的
     COM 线程模型。

对照 SDK 头 `C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\um\
uiautomationcore.h` 已确认：`IRawElementProviderFragment::Navigate` 等返回
`IRawElementProviderFragment**`，`IValueProvider::get_IsReadOnly` 与
`IExpandCollapseProvider` 的方法顺序均与原实现不符。

## 3. 修复方案

保持 `NoahLiu/native-gui@0.3.3` 版本不变（不升级整个 GUI 框架），在 Cairn-Measure
仓库内做最小本地补丁：

- `native-ui/uia_patch/uia_provider_fix.c`：以 native-gui 0.3.3 的
  `win/uia_provider.c` 为基准（MIT）修补：
  1. 三个接口按 SDK 返回 `IRawElementProviderFragment*`（`&p->fragment`）；
  2. 返回缓存根 provider 时补齐 `AddRef` 并校验 `hwnd`；
  3. 子元素 `get_HostRawElementProvider` 返回 `S_OK` + `NULL`，仅窗口根返回
     `UiaHostProviderFromHwnd`；
  4. 补齐 `IValueProvider::get_IsReadOnly`，修正 `IExpandCollapseProvider` vtable
     顺序；
  5. 改用客户区原点并补 `LastChild` 导航。
- `native-ui/uia_patch/apply.mbtx` + `native-ui/moon.mod` 的
  `--moonbit-unstable-prebuild`：在 MoonBit 编译 native-gui（含 native-stub）之前，
  仅覆盖 `.mooncakes/NoahLiu/native-gui/win/uia_provider.c` 为修补版本（内容相同则不
  重写）；不修改系统 DLL，不修改其它依赖源码。未来上游修复后删除这两个文件与
  prebuild 选项即可回退。
- `native-ui/app/ffi.c` / `ffi.mbt` / `main.mbt`：启动时调用
  `CoInitializeEx(NULL, COINIT_APARTMENTTHREADED)`，补齐 COM STA 初始化。

## 4. 修复前后调用栈与测试证据

### 4.1 修复前（原始 native-gui provider）

用原生 UIA 客户端探针（`IUIAutomation::ElementFromHandle` + FindAll Descendants +
全树 FirstChild/NextSibling/Parent 属性读取 + GetCurrentPattern 五种 pattern +
ElementFromPoint 网格 + GetFocusedElement）访问打开 `examples/demo.cmeasure` 的
Debug 应用，目标进程崩溃，VEH 落盘（`NATIVEGUI_CRASH_LOG=1`）：

```text
mng-crash pid=48664 tid=51668 code=0xc0000374
fault    C:\Windows\SYSTEM32\ntdll.dll+0x112f75
stack[ 9] ...native-ui\...\app.exe+0x36a81c
stack[10] ...native-ui\...\app.exe+0x34b9c7
stack[11] ...native-ui\...\app.exe+0x34ba6b
stack[12] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xd3aaa
stack[13] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xd2bd0
stack[14] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xd1fda
stack[15] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0x16b898
stack[16] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xa84fc
...
probe: FindAll descendants=2999
probe: walked=401 max_depth=0 props=4403 patterns=300 errors=8
probe: app_exit_code=3221226356 (=0xC0000374)
```

同一原始 provider 在另一次 PowerShell UIA 查询中也观察到 UIA core 内的访问冲突
（Debug 构建，VEH 记录）：

```text
mng-crash pid=13836 tid=56172 code=0xc0000005
fault    C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xd9990
stack[ 4] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0xd9990
stack[ 5] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0x8cd9c
stack[ 6] C:\Windows\SYSTEM32\UIAutomationCore.DLL+0x16b898
...
```

（`app.exe+0x34b9c7/0x34ba6b` 位于 provider 的 `WmProv` 释放/生命周期路径，堆破坏在
`free()` 时由 CRT 检出；用户机 `0xf9869` 偏移与本机系统 DLL 版本不同，但根因是同一
provider 契约错误。）

### 4.2 修复后（Debug / Release）

同一原生 UIA 探针，Debug：

```text
probe: root_name=window
probe: FindAll descendants=232
probe: walked=391 max_depth=8 props=4301 patterns=50 errors=0
probe: focused=
probe: from_point=48
probe: app_exit_code=0 elements=391 props=4301 patterns=50 fields_from_point=48 errors=0
UIA_PROBE_RC=0
```

Release：

```text
probe: root_name=window
probe: FindAll descendants=232
probe: walked=391 max_depth=8 props=4301 patterns=50 errors=0
probe: focused=
probe: from_point=48
probe: app_exit_code=0 elements=391 props=4301 patterns=50 fields_from_point=48 errors=0
UIA_PROBE_RC=0
```

- Debug / Release 各连续 3 次“启动 → 打开 demo.cmeasure → 全树 UIA 遍历 → 关闭窗口”，
  6/6 均 `app_exit_code=0, UIA_PROBE_RC=0`，`REPEAT_FAILS=0`。
- 不加载文档启动（Debug/Release）：`--quit-ms 1200` 均退出码 0，输出
  `Cairn Measure native-ui exited`。
- demo 编辑/另存/重载：`--open examples/demo.cmeasure --set c_it "it = t in 0..2"
  --save-as ... --reload --dump ...` 在 Debug/Release 均输出
  `AUTO_SAVE_OK / AUTO_RELOAD_OK / AUTO_DUMP_OK`；摘要状态
  `计算完成：8 项成功`，`c_it` 结果为 `t in 0..2（3 项）`，表格/图表/拟合单元格均完成。
- 白盒/无头交互测试：`moon test --target native app` → `Total tests: 20, passed: 20,
  failed: 0`（覆盖代码编辑器、表格、导入、撤销重做、主题、无障碍快照等）。
- 从原始 `.mooncaches` 源码清缓存重建验证：prebuild 自动把依赖源码更新为修补版
  （`cache_matches_patch=true`），随后 UIA 探针仍通过。

### 4.3 验收项对应

| 验收项 | 结果 |
|---|---|
| Debug 启动后持续运行 | 通过；UIA 全树遍历后正常关闭，exit 0 |
| Release 启动后持续运行 | 通过；同上 |
| 打开 demo.cmeasure | 通过；`AUTO_*`/计算完成 8 项 |
| 文本编辑器/代码块/列表/表格 | 白盒 20/20 + demo 表格/图表/拟合面板 + UIA 节点/pattern 访问正常 |
| 窗口关闭正常 | UIA 探针发 `WM_CLOSE`，Debug/Release 均 exit 0 |
| 多次启动退出不崩溃 | Debug/Release 各 3 次，6/6 通过 |
| 无障碍未被破坏 | provider 接口/pattern vtable 修正，树节点从异常 2999 恢复正确 232，pattern 调用无错误 |
| 事件查看器不再崩溃 | 修复后目标进程无崩溃退出；VEH 日志无 0xc0000005/0xc0000374 致命记录 |
