# Cairn Measure R2 · 验收报告（主代理）

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

日期：2026-12-26 ｜ 最终主线：`main`（E 合入后 `42b6ba9`；报告/截图提交见 `git log -1`）
需求：[DSH-Cairn-Measure-R2.md](docs/DSH-Cairn-Measure-R2.md)；首轮基线：[ACCEPTANCE.md](ACCEPTANCE.md)。
环境：Windows、MoonBit `0.1.20261218` / moonc `1.0.0-rc3`、Node `24.24.0`、Python `3.14.6`、
Chrome 桌面 headless（Playwright 1.65，本机 `C:/workspace/Projects/Cairn/editor`）。

## 1. 启动、退出与演示任务

```powershell
cd C:\workspace\Projects\cairn-measure
python -m http.server 8787 --directory web
```

浏览器打开 <http://127.0.0.1:8787/>；退出在服务器终端按 `Ctrl+C` 并关标签页。页面离线，Worker 加载
已提交的 `web/js/kernel.js`。最短试用路径：顶栏 **任务 ▾ → 导入 .cmeasure…** 选择
[examples/r2-demo.cmeasure](examples/r2-demo.cmeasure)，查看测量 rho、线性方程组解 u=2/v=1、nsolve、
缺测表/淡显行/隐藏列、LaTeX、两种散点与 F1/Ctrl+D/收起全部详情。演示任务 18 格：真实 JS 内核
`ok:true`，真实 Chrome+Worker 导入 21 项断言全过（`r2-demo-browser.mjs`）；首屏真实截图
[devlog/r2-demo-final.png](devlog/r2-demo-final.png)。D 的模块演示在
[devlog/r2-d-demo.cmeasure](devlog/r2-d-demo.cmeasure)，24 张截图在 `devlog/r2-d-shots/`，
E 的 12 张截图在 `devlog/r2-e-shots/`。

## 2. 最终 main 实跑命令与结果

均在最终整合后的 `C:\workspace\Projects\cairn-measure` 上执行（不是 scratch 预览结果）。

| 命令 | 实际结果 | 状态 |
|---|---|---|
| `moon check --target-dir target/r2-final` | 0 errors（128 warnings，主要是旧测试 `guard` 告警） | 已通过 |
| `moon test --target-dir target/r2-final` | **Total 198, passed 198, failed 0**（旧 75 + A/B/C/D/lead 新测试） | 已通过 |
| `moon test --target js --target-dir target/r2-final-js src/core` | **198 passed, 0 failed** | 已通过 |
| `moon test --target js --target-dir target/r2-final-js`（全仓） | `cmd/batch/main.mbt:95 @fs.read_text not found`；batch 为既有 native-only 入口，非 core 回归 | 未通过（既有工具链边界，见 §4） |
| `moon build --target native` | 成功，batch.exe 可用 | 已通过 |
| `node scripts/build-kernel.mjs` | 成功，`web/js/kernel.js` 约 1.93 MB，已提交 | 已通过 |
| `node tests/acceptance/r2-lead-acceptance.mjs` | **passed 189, failed 0**；每个 run 组 native batch 与 JS 响应逐字节一致 | 已通过 |
| `node tests/acceptance/r2-e-modules.mjs` | **passed 147, failed 0** | 已通过 |
| `node tests/acceptance/r2-e-browser.mjs` | **passed 152, failed 0, skipped 0**（真实 Chrome+Worker+键盘/鼠标/CDP IME） | 已通过 |
| `node tests/acceptance/r2-d-modules.mjs` | **passed 88, failed 0** | 已通过 |
| `node tests/acceptance/r2-d-browser.mjs` | **passed 126, failed 0, skipped-sections 0**（真实 Chrome） | 已通过 |
| `node tests/acceptance/r2-demo-browser.mjs` | **passed 21, failed 0**（最终演示任务，Chrome） | 已通过 |
| `node tests/acceptance/r2-clear-undo-browser.mjs` | **passed 5, failed 0**（Chrome，真实 `a.clear` 后撤销/重做） | 已通过 |
| `node tests/acceptance/lead-acceptance.mjs` | passed 48, failed 0（首轮回归） | 已通过 |
| `CAIRN_E2E_STRICT=1 node tests/e2e/e2e-run-all.mjs` | e2e-run 37/37（strict，0 skipped）+ e2e-store 23/23 | 已通过 |
| `node tests/acceptance/browser-smoke.mjs` | passed 12, failed 0 | 已通过 |
| `node tests/acceptance/browser-accept2.mjs` | passed 16, failed 0 | 已通过 |
| `node tests/acceptance/web/check-*.cjs` | 完成 12 / mock 45 / page-fn 30 / page-smoke 38 / 真内核 15 + 资源检查 | 已通过 |

说明：`moon test` 的 PowerShell `$LASTEXITCODE` 曾因 moon 把警告写 stderr 显示为 1；最终使用
`moon check/test ...; $LASTEXITCODE` 并在日志中确认 `Finished`/`Total tests`，两命令最终 exit code 均为 0。
6 个 Node 检查脚本的输出摘要为原样中文计数，没有删旧断言；E 修复后各计数全恢复。

## 3. 逐条验收（只把实际跑过的写为通过）

| 需求 | 结果 | 可重放证据 / 说明 |
|---|---|---|
| §1 旧串 `x^5 4 x^4 x` 先复现再修 | **已通过** | R2-A devlog 记录旧错 `syntax` 列 5–6；A 测试 `R2§1 原串…`、lead 189 中 int 4096；未定义 x 报 undefined。 |
| §1 隐式乘法、幂优先、乘除同级、相邻数值不拼接 | **已通过** | A tests + lead §1；`2(3)=6`、`2*3^2=18`、`2^3^2=512`、`12/3*2=8`、`2 3` syntax 含“运算符”。 |
| §1 单位完整匹配/后缀规则/`2 @m`/不拆名称 | **已通过** | `2 m` 米、`2*m` 变量 3、`2 m^2` 面积、`2 @m`/`2 @cm`、`2 x1`=6、`2 msample`=8；旧测量/复合单位兼容。 |
| §1 同名绑定解释与一键改写 | **已通过** | E Chrome：`2 m` 预览/F1 明示单位米不是变量 m，按钮改 `2*m` 后 10；`2 m^2`/`2 m/s`/数组首原子覆盖，其余见边界。 |
| §2 布尔/逻辑与短路、`!=`、`==`、保留名 | **已通过** | A tests + lead：false&&未定义→false、true||未定义→true、xor/not/!=、比较、保留词禁止定义；index/origin 正常；lead 另修 `true+1`/`2*false` 报 params。 |
| §2 比较链中间项一次、方向/穿插==/转向拒绝/单位 | **已通过** | A 用 ctx.serial 验证中间项一次；lead 通过 0<2<=3<4、4>=3==3>1、1m>90cm；拒绝转向定位建议 &&；1m<1s dimension。 |
| §2 自动续行/注释不配对 | **已通过** | A 核心括号/数组/绝对值未闭合、行尾运算符/箭头、注释跨行测试；E 回车/补全 Chrome 验证续行/IME 不提交。 |
| §2 `abs[x]`、`||x||`、`l|| r||` 与逻辑或消歧 | **已通过** | 规范四例：5、1、true、true（A+lead）；A parser longest/bounded tests，`abs[-3]` 保持 int（C `3818115`）。 |
| §2 新数学函数/量纲/定义域/一阶误差/e、1e-3 | **已通过** | C 30 AST 测试 + lead 函数矩阵；ln/sin/exp 的 σ 实值；ln m/sin m/asin2/tan π/2/abs0/min 并列 domain/hint 均有断言。 |
| §3 `var` 未赋值≠0/后赋值/持续量纲/可换算不可改 | **已通过** | A tests + lead `var d @m;d=3cm`→0.03m，读未赋值 undefined，改 s→dimension；C 读声明推断。 |
| §3 注释/F1 全信息/hover优先/Esc 保焦点/HTML安全 | **已通过** | E Node147 + Chrome152：行尾/上方连续绑定、空行断、形参/局部/内置/预声明/solution 分量；hover 优先、role=dialog、Esc 原 textarea/selection；注释无脚本注入。 |
| §3 作用域补全/局部优先/不推荐未来/IME/Tab点击Esc | **已通过** | E Chrome：变量/预声明/公式/数组索引/解分量/属性/单位/新内置/保留字；`so→solve[`、`x=2+ar`、`f[`；只替换前缀；CDP composition 不弹/不吞/提交后正常；系统级 IME 实机见边界。 |
| §3 Ctrl+D 当前行详情/已开聚焦/仅工作区拦截 | **已通过** | E Chrome：有目标 preventDefault 打开并聚焦，重复按聚焦；顶栏/标题无目标不拦；Esc 还原 textarea+caret；旧 source/误差贡献保留。 |
| §3 始终可达“一键收起全部详情”且不清结果/草稿 | **已通过** | E Chrome 宽屏/390px sticky `#btnCollapseAll`，Enter 可用；F1/多详情/Ctrl+D 全关，cells/表/图/草稿/undo/settings 比对 intact；lead demo 21 也覆盖。 |
| §4 `{…}` 数列/矩形数组、shape/长度、不齐行具体诊断 | **已通过** | B tests 28 + lead 真 run：`{1,2,3,4}` shape[4]、2×3、错行含“第 2 行”；`{1,2}` 后 `.shape`；D/E 可读显示。 |
| §4 缺测 `_` 保留位置、区分形参尾缀 | **已通过** | B tests + lead `{1,_,3}` len3/missing 中间；E 数组 y 显示 `{1,2,3,_,5…}`，无 JSON 泄漏。 |
| §4 1 起索引/多下标/子数组/后缀链/区间/越界 | **已通过** | lead：a[1]=1、b[2,3]=4、b[2][3]=4、b.shape[2,3]、a[1..3] keys 1,2,3、越界报错；B 区间步长/空/类型诊断。 |
| §4 谓词/命名公式/解构/保序保键/缺测不参与 | **已通过** | lead/E：a[x->0<x<=3]={1,2,3} 原 keys；small[x_]；b[{u,v,w}->u<2&&w==3] shape[1,3] keys["1"]；缺测行跳过；D scatter 用 keys。 |
| §4 `.len/.shape/.clear` 清空可撤销/别名不受影响 | **已通过** | B tests proto/旧副本；lead `old=a;a.clear` old.len=4；Chrome `r2-clear-undo-browser` 顶栏撤销恢复 len3/redo 再清空。textarea Ctrl+Z 仍文本编辑（边界说明）。 |
| §4 `+` 第一轴拼接/单位兼容/保留源/广播/旧VSeq | **已通过** | B tests + lead `{1 m}+{20 cm}`→两元素 m 1/0.2、keys新连续；误差来源测试；标量广播；VSeq旧逐项未改测试。 |
| §4 `i in collection` 可复用/局部不泄漏/each两参三参 | **已通过** | lead：it=n in1..4 两次 each 同结果；each[v²,v in a]；each[n²,n in1..3] 后 n undefined；旧 each[i²,i,3] 仍 [1,4,9]；B serial 源独立。 |
| §5 保留旧一元多项式 solve 行为 | **已通过** | C 旧回归 + lead/首轮 lead-acceptance；x^5+x^3==2→1、平方根、重根/无实根等。 |
| §5 线性 solve 唯一/欠定自由/矛盾/矩形/病态/不逆/不最小二乘 | **已通过** | C 30+8 E2E tests，lead 189：2x+y=5/x-y=1→u/v；欠定 freeVars y+通解消息；矛盾 inconsistent；超定/行列均衡/病态阈值/代回均 C tests。 |
| §5 nsolve 单/多变量、超越、纯公式、耦合、实根/不伪根 | **已通过** | lead：cos≈0.7390851332、耦合≈(2,1) residual/iter；C 公式/超定/不同初值/无收敛；x²+1==0→solve 未收敛不伪根；局部初值提示在 message。 |
| §5 容差/迭代上限/取消/报告状态 | **已通过（有边界）** | 默认1e-8/100；第3参 `{tol,maxIter,cancelFlag,reportFlag}` tests；reportFlag 单变量返回 VSolution iterations/residual/status；cancelFlag=1→canceled 未迭代。无法异步抢占同步 JS 迭代，长任务用 Worker terminate（边界）。 |
| §5 符号量纲先验/推断/单位归一化/代回/测量中心值 | **已通过** | C 量纲推断/声明读取；lead 带单位 d=6m/t=2s、D=3s dimension 在迭代前；t≈2s σ0；非零±自动 VSolution message 标按中心值/不传播不伪造；s[x] 与外部 t 不被覆盖。 |
| §6 table 环境、12行4列、三态/隐藏/按key对齐/不压缩 | **已通过** | D 25 新 tests + Chrome126 + lead189 + demo21：第4行 missing、第5行5、第12行 unselected 保留102、x/10有效10.2；关闭 n 仍12；短列/显式缺测/独立遍历/约束非Bool/undefined/除零/量纲定位行列 D tests。 |
| §6 LaTeX 表头/单位/误差/精度/对齐/转义/隐藏/空单元等量& | **已通过** | D Node tests + lead189：核心 op table_latex；隐藏n→3列2个&；第4行/第12行空；`&`标题转义 `\&`；fixed:1/±/单位/全隐藏注释；Chrome 预览/复制/下载 UTF-8 .tex。 |
| §6 表格源文/开关/列名/约束/格式随任务保存 | **已通过** | D Chrome：tableUI 隐藏列/标题/格式持久化、刷新重开；E：export/import replay/duplicate/undo/redo/隔离保留。 |
| §7 手动逐点：点击/输入粘贴/拖动/删除/撤销/精编/双向同步/缩放/初始化 | **已通过** | D Chrome 组件+真实内核：manual 3点、粘贴导入/非法、点击/拖动/编辑/删除/撤销/缩放保持数据坐标、导出 SVG/PNG；`scatter[{{…}}]` 与空 `scatter[{}]`。 |
| §7 公式模式按同一key成对求值，11/10/4点，不独立过滤配对 | **已通过** | lead189：公式1..12 11点跳过1；筛选(1..12)[i->x[i]<100] 10点跳过1且键4/12排除；两图共有key坐标逐点相同；cos/sin4点；D Chrome真实组件同。 |
| §7 表格数据源/跳过原因/原数组不继承表设置/刷新/标题范围/单位/导出/持久化 | **已通过** | D Chrome：表格源10点跳过2（行4缺测、行12未选中）及原因；原始公式直接引用12行参与；改 y[4] 后表格源11/公式12再还原；悬停来源/坐标/单位；轴名范围标题、SVG/PNG、刷新恢复继续编辑。 |
| §8 所有示例作为可执行回归、新增边界例 | **已通过** | lead189 双宿主覆盖 §1–§7 所有示例；A/B/C/D tests 覆盖未定义 x、同名变量/单位、短路、转向、重复域值、稀疏/缺测、错误量纲、不同初值、clear/alias/工具栏撤销、旧任务重开、Ctrl+D/F1。 |
| §8 核现有检查/目标平台、界面真实键盘鼠标 | **已通过（桌面 Chrome）** | native198；JS core198；旧全套回归通过；E Chrome152 真实键盘鼠标及 CDP composition；D Chrome126；demo Chrome21；其他浏览器/真机未运行见 §4。 |
| §8 可打开演示任务：测量/方程组/缺测表/淡显/两绘图 | **已通过** | examples/r2-demo.cmeasure 18格；lead `r2-demo-browser` 21项；含 rho测量、solve+nsolve、缺测表+unselected淡显、5散点含手动/公式/表格数据源。 |
| §8 启动/退出/最短路径/提交/结果/边界报告 | **已通过** | 本文件 + README R2 段 + devlog/R2-{A,B,C,D,E,lead}.md；未发布/推送。 |

## 4. 已知边界与未运行（不计作通过）

- **目标平台**：`moon test --target js` 全仓命令会编译 native-only 的既有 `cmd/batch`（`@fs.read_text`），
  该命令失败不是本轮引入；只跑 `src/core` 的 JS 目标 198/198 已通过。原生 batch 与浏览器 JS 内核
  在 `r2-lead-acceptance` 中代表性请求逐字节一致。未在 ARM/Linux 等其他宿主重跑。
- **浏览器范围**：真实自动化只覆盖 Windows 桌面 Chrome headless；Firefox、Safari、真机触屏/软键盘、
  读屏器未运行。E 的 IME 是 Chrome CDP `Input.imeSetComposition` 合成真实组合事件，未接系统中文
  IME 候选窗实机逐字验证；textarea 超长软换行的悬停定位边界未逐一验证。
- **数值/求解**：nsolve 是初值相关局部数值解，不保证任意初值收敛/找全根/复根；无实根不伪报。
  秩/病态是尺度相关数值判据（具体容差见 R2-C）；取消是协作标志，同步内核不能异步抢占正在迭代的
  调用，异步取消机制沿用页面 Worker terminate。测量值按中心值求解时标量 sigma=0 并标注，不传播
  输入误差；`min/max` 并列不同误差源直接 `domain` 诊断（没有 warning 通道）。
- **单位/补全**：核心 `analyze_number_names` 未新开 RPC；E 的 F1/歧义提示用与核心单位表同步的 JS
  静态识别（只用于提示/改写，计算仍由 MoonBit）；一键改写仅数值后第一个隐式单位原子，误差字面量、
  单位链后续原子、`@` 显式写法不改写。F1/详情/补全为会话态，不写 doc（刷新由 source重算恢复）；
  注释内标识符不解析，`.len/.shape/.clear` 本身不作 F1 目标。
- **表格/图表**：列内不同单位不自动换算；对齐目前主要核心/协议生成器与列设置，UI 无完整对齐下拉；
  手动点撤销栈仅会话内；PNG 依赖浏览器 Canvas。表格/散点刷新、撤销重做后继续编辑已实测；D 的 24 张
  截图会因重跑字节变化，已保留正式提交版本，不提交测试噪声。
- **数组撤销**：核心 `.clear` 清空后保留 proto/shape、别名旧副本不变；页面顶栏 Undo/Redo 实测能
  恢复/重放（5 项 Chrome）。textarea 里 Ctrl+Z 仍是浏览器文本撤销，不清算提交栈；没有单独的
  “撤销 clear”按钮，使用顶栏撤销。
- **协作痕迹**：所有子代理只提交到自己的本地分支/worktree，未 push/发布；备份分支 A2/B2 归档未合并。
  E 发现并修了撤销后旧 DOM 闭包、行内按钮点击焦点位移、补全回写、负指数显示等真实集成问题（R2-E §3）。

## 5. 模块提交与开发记录

完整列表见 `git log --oneline` 与 [devlog/R2-lead.md](devlog/R2-lead.md)。关键提交：

- 共享接口/归档：`7afbad8`。
- A：`ca2ac27`、`b5be927`；详见 [devlog/R2-A.md](devlog/R2-A.md)。
- B：`ad40dd4`、merge `65903b3`、lead 接续 `0c14ba7`；详见 [devlog/R2-B.md](devlog/R2-B.md)。
- C：`8653d3e`、`467f2c9`、`df2838c`、`a3c69e0`、`dde4a7e`、`3818115`、`2fc37ea` 等；
  详见 [devlog/R2-C.md](devlog/R2-C.md)。
- D：`d803d94`、`eebf4e2`、`7c110e6`、`7fae7e1`、`c3e5abf` 等；详见 [devlog/R2-D.md](devlog/R2-D.md)。
- E：`23d13f0`、`42b6ba9`；详见 [devlog/R2-E.md](devlog/R2-E.md)。
- lead 集成/修复/测试：`068d902`、`94f5a5e`、`eb9e4c2`、`331da35`、`29c87ee`、`4bec643`、
  `1c987e7` 及本报告/截图提交。

## 6. 最终结论

R2 主链全部集成，核心、表格/散点、注释/F1/补全/详情和真实 Chrome 回归通过；本轮实际执行的自动化
没有失败项。上列未运行/边界项不冒充通过；等待用户按 README 最短路径试用并反馈。
