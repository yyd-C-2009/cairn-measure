# Cairn Measure · Windows 独立发行包打包脚本（x64）
# 用途：从本仓库构建 Release 桌面程序与计算内核，组装为「解压即用」的 zip。
# 产物：<OutDir>\Cairn-Measure-<version>-windows-x64.zip
# 要求：开发机上装有 moon（构建用）；包本身不依赖 MoonBit/Node/任何 PATH。
# 用法：
#   pwsh -File native-ui\package-windows.ps1 [-OutDir C:\workspace\Cairn-Windows] [-SkipBuild]
# 说明：
#   - 只读取仓库构建产物与 examples/、LICENSE，写入 -OutDir；不改源码、不改根模块。
#   - 布局：bin\{app.exe,batch.exe} + examples\ + licenses\ + 使用说明.txt + BUILD-INFO.txt
#     app.exe 会在自身所在目录探测 batch.exe（candidate_batch_paths 的 exe_dir\batch.exe），
#     因此解压到任意目录（含中文路径）都能走包内内核，不依赖开发机路径。

param(
  [string]$OutDir = "C:\workspace\Cairn-Windows",
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$Version = "0.1.0"
$Name = "Cairn-Measure-$Version-windows-x64"
$Stage = Join-Path ([IO.Path]::GetTempPath()) ("cairn-pkg-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$PkgDir = Join-Path $Stage $Name

function Find-One([string[]]$Candidates, [string]$Label) {
  foreach ($p in $Candidates) { if (Test-Path $p) { return (Resolve-Path $p).Path } }
  throw "未找到 $Label；尝试过：`n  " + ($Candidates -join "`n  ")
}

# ---- 1. 构建（Release）----
$moon = Join-Path $HOME ".moon\bin\moon.exe"
if (-not (Test-Path $moon)) { $moon = "moon" }
if (-not $SkipBuild) {
  Write-Host "[1/4] 构建根模块 Release batch（含计算内核）…"
  & $moon build --target native --release
  if ($LASTEXITCODE -ne 0) { throw "根模块 moon build --release 失败" }
  Write-Host "[1/4] 构建 native-ui Release 桌面程序…"
  Push-Location $ScriptDir
  & $moon build --target native --release app
  $rc = $LASTEXITCODE
  Pop-Location
  if ($rc -ne 0) { throw "native-ui moon build --release app 失败" }
} else {
  Write-Host "[1/4] 跳过构建（-SkipBuild）"
}

# ---- 2. 定位产物（新命名空间 yyd-C-2009，兼容旧路径）----
Write-Host "[2/4] 定位构建产物…"
$appExe = Find-One @(
  (Join-Path $ScriptDir "_build\native\release\build\yyd-C-2009\cairn-measure-native-ui\app\app.exe"),
  (Join-Path $ScriptDir "_build\native\release\build\yangyiding\cairn-measure-native-ui\app\app.exe")
) "native-ui Release app.exe"
$batchExe = Find-One @(
  (Join-Path $Root "_build\native\release\build\src\batch\batch.exe")
) "根模块 Release batch.exe"
Write-Host "  app.exe   = $appExe"
Write-Host "  batch.exe = $batchExe"

# ---- 3. 组装 ----
Write-Host "[3/4] 组装 $Name …"
New-Item -ItemType Directory -Force -Path (Join-Path $PkgDir "bin") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PkgDir "examples") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PkgDir "licenses") | Out-Null
Copy-Item $appExe (Join-Path $PkgDir "bin\app.exe") -Force
Copy-Item $batchExe (Join-Path $PkgDir "bin\batch.exe") -Force

# 示例：全部 .cmeasure 与 .csv
Get-ChildItem (Join-Path $Root "examples") -File | Where-Object { $_.Extension -in ".cmeasure", ".csv" } |
  ForEach-Object { Copy-Item $_.FullName (Join-Path $PkgDir ("examples\" + $_.Name)) -Force }

# 许可证：本仓库 + 依赖
$licenses = Join-Path $PkgDir "licenses"
Copy-Item (Join-Path $Root "LICENSE") (Join-Path $licenses "LICENSE-Cairn-Measure-Apache-2.0.txt") -Force
$depLicenseMap = @{
  "NoahLiu\native-gui\moon.mod"      = "licenses-native-gui-moon.mod.txt"
  "NoahLiu\yoga-mbt\moon.mod"        = "licenses-yoga-mbt-moon.mod.txt"
  "NoahLiu\mdparse\LICENSE"          = "LICENSE-mdparse-MIT.txt"
  "NoahLiu\mdparse\NOTICE.md"        = "NOTICE-mdparse.txt"
  "prowk\moonsqlitefile\LICENSE"     = "LICENSE-moonsqlitefile-Apache-2.0.txt"
  "moonbitlang\x\licenserc.toml"     = "LICENSE-moonbitlang-x.txt"
}
foreach ($k in $depLicenseMap.Keys) {
  $src = Join-Path $ScriptDir (".mooncakes\" + $k)
  if (Test-Path $src) { Copy-Item $src (Join-Path $licenses ($depLicenseMap[$k])) -Force }
}
@(
  "第三方组件许可证摘要（Cairn Measure Windows 包）"
  "===================================================="
  ""
  "Cairn Measure 本体            Apache-2.0   见 LICENSE-Cairn-Measure-Apache-2.0.txt"
  "NoahLiu/native-gui@0.3.3      MIT          界面框架（许可声明见其 moon.mod 副本，上游 github.com/NoahLiu/native-gui）"
  "NoahLiu/yoga-mbt@0.1.1        MIT          布局引擎（同上，上游 github.com/NoahLiu/yoga-mbt）"
  "NoahLiu/mdparse@0.1.0         MIT          见 LICENSE-mdparse-MIT.txt / NOTICE-mdparse.txt"
  "prowk/moonsqlitefile@0.8.0    Apache-2.0   见 LICENSE-moonsqlitefile-Apache-2.0.txt"
  "moonbitlang/x@0.5.5          Apache-2.0   见 LICENSE-moonbitlang-x.txt"
  ""
  "注：native-gui / yoga-mbt 的完整许可证文本以上游仓库为准，此处附带其 moon.mod（含 license 字段）副本。"
) | Set-Content -Path (Join-Path $licenses "THIRD-PARTY-SUMMARY.txt") -Encoding UTF8

# 使用说明
@(
  "Cairn Measure · Windows 独立发行包（x64）"
  "=========================================="
  ""
  "运行要求：Windows 10/11 x64。无需安装运行库，也不需要 MoonBit/Node 等开发工具。"
  ""
  "快速开始"
  "  1. 解压到任意目录（支持中文路径）。"
  "  2. 双击 bin\app.exe 启动桌面程序；也可以把 .cmeasure 文件拖到 app.exe 图标上打开。"
  "  3. bin\batch.exe 是计算内核，必须与 app.exe 在同一目录，请勿分开。"
  ""
  "目录说明"
  "  bin\         app.exe 桌面程序（Release）+ batch.exe 计算内核"
  "  examples\    示例测量文档（.cmeasure）与 CSV 数据"
  "  licenses\    本体与第三方组件许可证"
  ""
  "基本操作"
  "  打开  文件 → 打开…（Ctrl+O）"
  "  编辑  直接修改单元格源码，停顿约 0.3 秒自动计算；Ctrl+Enter 立即计算"
  "  保存  Ctrl+S / 另存为 Ctrl+Shift+S；从磁盘重载 Ctrl+R"
  "  计算  Esc 取消计算；状态栏显示内核与耗时"
  "  图表  滚轮翻页 · Ctrl+滚轮缩放 · Ctrl+拖动平移 · 双击或「复位」按钮还原"
  ""
  "命令行（自动化 / 验证）"
  "  app.exe [文档.cmeasure] [--open <in>] [--set <cellId> <源码>]..."
  "          [--save-as <out>] [--reload] [--dump <json>] [--dump-raw <json>]"
  "          [--screenshot <png>] [--quit-ms <n>]"
  "  示例：bin\app.exe --open examples\demo.cmeasure --dump out.json --quit-ms 2600"
  "  dump JSON 的「kernel」字段显示实际使用的计算内核完整路径（自检用）。"
  ""
  "已知限制"
  "  - bin 中找不到 batch.exe 时回退进程内计算，界面在计算期间会短暂阻塞。"
  "  - 高 DPI 缩放下界面字号偏小（自绘栈按物理像素渲染）。"
  "  - 本包未做代码签名，首次运行可能触发 SmartScreen 提示，选择「仍要运行」即可。"
  ""
  "版本 $Version · 基线与构建信息见 BUILD-INFO.txt"
) | Set-Content -Path (Join-Path $PkgDir "使用说明.txt") -Encoding UTF8

# 构建信息
$commit = ""
try { $commit = (git -C $Root rev-parse HEAD) } catch { $commit = "unknown" }
@(
  "name:        $Name"
  "baseline:    $commit"
  "built-at:    $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
  "app.exe:     $appExe"
  "batch.exe:   $batchExe"
  "moon:        $(& $moon --version 2>&1 | Select-Object -First 1)"
) | Set-Content -Path (Join-Path $PkgDir "BUILD-INFO.txt") -Encoding UTF8

# ---- 4. 压缩 ----
Write-Host "[4/4] 压缩 zip…"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$ZipPath = Join-Path $OutDir "$Name.zip"
if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
Compress-Archive -Path (Join-Path $PkgDir "*") -DestinationPath $ZipPath -CompressionLevel Optimal
Write-Host "完成：$ZipPath"
Write-Host "大小：$([math]::Round((Get-Item $ZipPath).Length / 1MB, 2)) MB"
Remove-Item $Stage -Recurse -Force
