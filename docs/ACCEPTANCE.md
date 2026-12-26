# Cairn Measure 0.1 · 验收记录(主代理)

> **历史文档**：本文记录 R2.1 结束时的接口/目录（`web/`、`cmd/batch`、`r2.1-*` 样例、`src/core` 扁平布局、旧验收脚本名）。
> 结构整理后的目录、统一接口与运行方式见 [ARCHITECTURE.md](ARCHITECTURE.md) 与仓库根 [README.md](../README.md)；正文保留当时原样。

日期:2026-12-26 ｜ 环境:Windows,moon 0.1.20261218,Node 24.24,Python 3.14,Chrome(headless,Playwright 1.65)。

复现命令(项目根 `C:\workspace\Projects\cairn-measure`):

```powershell
$env:Path = "$env:USERPROFILE\.moon\bin;$env:Path"
moon test --target-dir target/lead                 # 75 passed, 0 failed
moon build --target native                         # _build\native\debug\build\cmd\batch\batch.exe
node scripts\build-kernel.mjs                      # web/js/kernel.js(MoonBit → JS iife)
node tests\acceptance\lead-acceptance.mjs          # 48 passed, 0 failed
node tests\e2e\e2e-run-all.mjs                     # e2e-run 37 + e2e-store 23, 0 failed
node tests\acceptance\browser-smoke.mjs            # 12 passed(真实 Chrome)
node tests\acceptance\browser-accept2.mjs          # 16 passed(真实 Chrome)
node tests\acceptance\web\check-*.cjs              # 12 / 45 / 30 / 38 / 15 + 资源检查
```

## 逐项结果(需求 §09)

### 01 空白页键入球密度示例 → 约 (2.417 ± 0.037) g/cm^3,无设置步骤

**通过。**
- `lead-acceptance 01`(batch 与 JS 内核):四条全部 `ok:true`;第 3 行结果 kind=`formula`
  signature `rho[m, r]`(定义不执行);第 4 行 kind=`measure`,
  value `2.4171656982081604`,uncertainty `0.03734637723043916`,unit `g/cm^3`。
- 把第 2 行中心 `2` 改成 `4` 重放:中心值 `0.30214571227602005` = 原值 / 8。
- `browser-smoke`(真实 Chrome):首屏 `textarea` 自动聚焦;Worker 模式真实内核
  (`state.kernel.mode === "worker"`,MOCK 徽标隐藏);逐行键入四行后页面结果文本为
  `(2.417 ± 0.037) g/cm^3`,公式行只显示 `rho[m, r]`;保存状态「已保存」;刷新后四行源码与结果恢复。
- 截图:`%TEMP%\cairn-smoke.png`(运行脚本后生成)。

### 02 定义公式后改自由变量 → a=6,再调用 f[3]=12

**通过。** `lead-acceptance 02`:`k=2; f[x_]:=k*x; a=f[3]; k=4; a; f[3]` →
a 仍 `6`(Int),f[3] `12`(Int);batch 与 JS 内核响应逐字节一致。

### 03 五次方程原例与 f[t,t] → 均写入 1,局部未知量不污染外部

**通过。** `lead-acceptance 03`:
- `f[x_,y_] := y = Solve[t^5+t^3==x,t]; f[2,answer]; answer` →
  第二行写入结果 `1`,第三行 answer 读出标量 `1`(real)。
- `t=2; f[...]; f[t,t]; t` → `f[t,t]` 成功,外部 `t` 变为 `1`(先读入 2,写回 1;
  求解器内部局部未知量避捕获重命名)。

### 04 已有 y=9 时调用 f[2,3] → 定位第 5 列,y 仍为 9

**通过。** `lead-acceptance 04`:`code="params"`,`col_start=5`,`col_end=6`,
message 含「输出位置需要变量名」与「f[2,y]」;失败响应 `ok:false` 且不提交状态;
去掉出错行重跑,`y` 仍为 `9`。

### 05 sq[1..4]、each[i^2,i,0]、sq[1..3..0] → 四项 / 空序列 / 步长错误

**通过。** `lead-acceptance 05`:
- `sq[1..4]` → sequence int `["1","4","9","16"]`;`sq[5..1..-2]` → `[25,9,1]`;
- `each[i^2,i,0]` → sequence `[]`;
- `sq[1..3..0]` → `ok:false`,code=`domain`,message 含「步长」,定位到调用行。

### 06 a=2±0.1 m,b=a:a-b 误差 0、a+b 误差 0.2 m;重开后相同

**通过。** `lead-acceptance 06`:a-b → `0 ± 0 m`;a+b → `4 ± 0.2 m`(同源贡献合并);
重新从空环境重放同一文本结果逐字节相同。`e2e-store` 覆盖修订保存/重开。

### 07 两次独立输入上述测量再相减 → 误差约 0.141421 m

**通过。** `lead-acceptance 07`:`a=2 +/- 0.1 m; b=2 +/- 0.1 m; a-b` →
value 0,uncertainty `0.1414213562373095`(√2×0.1),unit `m`(独立源平方和开根)。

### 08 1 m + 2 cm 与 1 m + 2 s → 1.02 m,第二式量纲错误

**通过。** `lead-acceptance 08`:`1 m + 2 cm` → value `1.02`,unit `m`;
`1 m + 2 s` → `ok:false`,code=`dimension`,message「量纲不一致:m 与 s 不能相加减」,
col 5–6。`browser-accept2` 在页面里验证了该错误行内显示(非模态)。

### 09 solve[t^2==4,t]、solve[t^2==0,t]、solve[t^2==-1,t] → [-2,2]、0、[]

**通过。** `lead-acceptance 09`:依次 sequence real `[-2,2]`、scalar real `0`、
sequence `[]`;另测 `solve[t^5+t^3==2,t]` → `1`。
`tests_num` 覆盖随机多项式 142 根:最大相对根误差 4.14e-15,最大归一化残差 6.66e-15
(要求 1e-8 / 1e-9);重根只列一次、恒等式 `SRIdentity`、次数>5 有诊断。

### 10 粘贴两行,第二行除零 → 首行未提交,草稿可恢复

**通过。** `e2e-store` 的「草稿独立: saveDraft/loadDraft 不覆盖最近成功修订」「冲突……」
等 23 项;`browser-accept2`(真实 Chrome):
- 往页面加一行 `1 m + 2 s`(触发错误)后没有成功提交;刷新只回到上次成功修订(r=4 那次),
  并出现「发现未提交的草稿……最近成功修订未被覆盖」横幅 → 点「恢复草稿」,错误行回来。
- `check-page-smoke`(38 项)覆盖粘贴多行拆分为多 cell 并按一个事务处理(见
  `tests/acceptance/web/check-page-smoke.cjs`)。
- 除零的 `domain` 诊断由内核测试覆盖(见 `tests_lang` / `tests_num`)。

### 11 导入球体积文件、复制、改半径、导出重开 → 副本体积按三次方变化,原件不变

**通过。** `e2e-store` 23 项包括:`examples/ball-density.cmeasure` 可导入为新 id 副本、
`duplicateTask` 更换任务 ID 保留原任务、`exportTask → importCmeasure` 内容一致、
损坏 JSON / 重复 id / 未知单位 / language 错 / schema 错均 `{ok:false}` 且不改存储。
副本改半径后的体积按 `r^3` 变化由 `lead-acceptance 01`(r:2→4 中心值 1/8)与内核公式语义确认。

### 12 修改显示精度并切换 LaTeX → 底层值不变,复制无需手工排版

**通过。** `browser-accept2`(真实 Chrome):
- 「显示」→ 误差位数 3 → 显示文本变为含 `0.0373`;`state.cells[...].result` 的
  value/uncertainty 与改前逐字段相同(未重算)。
- 悬停结果区点「公式」→ 剪贴板得到 `r = (2 \pm 0.01)\ cm`;
  定义行 → `\text{def}\ \text{rho}[m, r] := 3 \cdot m / (4 \cdot \text{pi} \cdot r^{3})`;
  均为自动生成,无手工排版。

### 13 批量运行与页面运行同一文本 → 类型、数值、单位与错误位置一致

**通过。** `lead-acceptance 13`:同一请求分别走 `batch.exe --json -` 与浏览器内核
(`web/js/kernel.js` 的 `runCells`,页面 Worker 用的同一文件) → 成功响应 `JSON.stringify` 逐字节相等;
`f[2,3]` 错误的 `errors` 数组逐字段相同。两条路径共用 MoonBit `handle_request`。

### 14 取消遍历、损坏导入、并发保存冲突 → 无半成品写入,原任务可恢复

**通过(取消遍历部分为机制验证)。**
- 损坏导入 / 并发冲突:`e2e-store` 覆盖(旧 baseRevision → `conflict:true` 返回 serverRevision/serverDoc
  并保留副本;损坏 JSON、重复 id、未知单位、language/schema 错 → `{ok:false}` 不改存储)。
- 取消遍历:页面在内核 Worker 运行超过 1.2 s 时显示「取消」,点击 `terminate()` Worker,
  丢弃迟到响应并自动重建;内核响应前不提交状态(状态只在成功响应后写入修订),故无半成品。
  未在真实浏览器中自动化「点击取消」的时序演练(见已知缺口)。

## 其他证据

- `moon test --target-dir target/lead` → `Total tests: 75, passed: 75, failed: 0.`
- `node tests\e2e\e2e-run-all.mjs` → e2e-run 37 passed、e2e-store 23 passed、
  `2/2 个脚本通过;SKIP 行数:0;结果:通过`
- `node tests\acceptance\lead-acceptance.mjs` → `passed 48, failed 0`
- `node tests\acceptance\browser-smoke.mjs` → `passed 12, failed 0`
- `node tests\acceptance\browser-accept2.mjs` → `passed 16, failed 0`
- `node tests\acceptance\web\check-*.cjs` → 12 / 45 / 30 / 38 / 15 项通过 + 资源检查通过
- `moon check` → 0 errors。

## 已知缺口(同 README)

见 [README.md](README.md)「已知缺口」一节与 `devlog/{A,B,C,D,lead}.md`。
要点:三角/exp/ln 自实现泰勒的超大参数精度、>15 位实数字面量末位 ulp、求解器病态阈值是工程判据、
不做任意协方差、取消/移动端/IME 无真实设备自动化、整页 LaTeX 数值侧页面 `teXify`、
撤销栈仅会话内、导入不保留原 id/revision、Node 直接 import store 时重放校验 skipped。
