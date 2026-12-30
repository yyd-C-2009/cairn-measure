# Cairn-Measure R4.0 验收记录

基线 HEAD：`6ff534d4ac1f1298c3fba634b81f5cb661dd377c`。以下均为本机实际执行结果
（Windows、`moon 0.1.20261218`、Node `v24.24.0`），未放宽任何数值容差。

## 1. 构建与 MoonBit 测试

| 命令 | 实际结果 |
|---|---|
| `moon check` | exit 0（0 errors；既有 warning 保留，新增文件无编译错误） |
| `moon test --target-dir target/r40-final`（native） | **112 passed, 0 failed**（基线 97 + 新增 R4.0 15 项） |
| `moon test --target js --target-dir target/r40-final-js src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text` | **112 passed, 0 failed** |
| `moon build --target native` | exit 0（debug batch 已更新） |
| `node scripts/build-kernel.mjs` | exit 0，写出 `src/web/js/kernel.js`（final 3,699,804 bytes） |

新增测试覆盖（`src/core/lang/r40_wbtest.mbt`、`src/core/numeric/r40_wbtest.mbt`）：

- A 精确数值与单位：`1 m + 20 cm = 1.2 m`、`2 m * 3 m = 6 m^2`、
  `6 m / 2 s = 3 m/s`、整数仍然为 `VInt`/实数 `VReal`；`1 m + 1 s`、`ln[1 m]`
  分别报 `dimension`。
- B/C/D/E 独立/同源、重复引用与内省：`a-a`、`a-c` 0；`a-b` sqrt(0.02)；`a+a`
  0.2；`a*a` 0.6 m²；`a/a` 1±0；`unc/cov/corr/rel/val/unit/kind/sources`。
- F 容器：数组、切片、广播、Dict、`keys/values/d.len/d["k"]/d.k`；共享来源差 0，
  独立字面量差 sqrt(0.02)；CSV 误差列经 `col/mask/sortby` 保留来源/行键；空字典 `{:}`、
  动态字符串键、重复键/缺失键诊断。
- G 缺测与未知状态：`kind[_]`、`val/unit/unc/rel/cov/corr/sources[_]` 传播 missing；
  `rel[0]`、零方差 `corr` 明确 `domain`；数值层测试覆盖
  `Exact/Tracked/Unknown/Excluded/Invalid` 状态、传播保留、状态字符串往返。
- H 积分/微分/插值：`trapz[{0,1,2},{1±0.1,3±0.1,5±0.1}] = 6 ± 0.1224744871391589`；
  `interp[..,1.5] = 4 ± 0.0707106781186548`；查询点带 ± 0.2 时方差含斜率贡献；
  共享源 `a` 积分、x 带不确定度积分、带单位的 trapz/interp/diff 单位正确。
- I 数据内省：`kind/val/unit/unc/rel/cov/corr/sources` 各类型返回；不同显示单位同源
  协方差 `m^2`。
- J 特殊值/定义域：除零、`sqrt[0±0.1]`、`abs[0±0.1]`、`ln[-1]`、`(-1)^0.5`、
  `exp[1000]`、`tan[π/2]` 报 `domain`；精确零点 `sqrt[0±0]`/`abs[0±0]` 允许。
- K/L 跨文档隔离、重算、序列化：内容指纹/`docId` 前缀使不同文档源 ID 不同；同文档
  重算源 ID/结果一致且不累计来源；JSON 保留来源 ID 与 Dict entries。
- M 未实现后端：`Taylor`、含 `MonteCarlo` 的多后端配置均在求值前返回
  `unsupported propagation method ...`（`params`），未伪造结果。
- 随机表达式：6 组确定性伪随机中心 + 两个可微公式，来源贡献与中心有限差分
  （`dx=1e-6`，仅测试参考）在容差内一致，中心值一致。
- 代数恒等式：`x-x`、`x/x`、`(x+y)-y`、`(x*y)/y - x`、`(x+y)-y-x` 贡献相消；
  `(x+y)-y`、`(x*y)/y` 保留 x 的 0.1 贡献；`sin[x]^2+cos[x]^2 = 1` 一阶贡献 ≈0。

## 2. 既有验收套件

均以最终工作区构建产物（native debug batch + release JS kernel）执行：

| 套件命令 | 实际结果 |
|---|---|
| `node tests/acceptance/core.mjs` | **178 passed, 0 failed**（含 native batch 与 JS 内核逐字节一致） |
| `node tests/acceptance/regression.mjs` | **189 passed, 0 failed** |
| `node tests/acceptance/r3.mjs` | **51 passed, 0 failed**（含真实 Chrome/Playwright 端到端） |
| `node tests/acceptance/r31.mjs` | **79 passed, 0 failed**（含 Chrome 端到端） |
| `node tests/acceptance/r33.mjs` | **69 passed, 0 failed** |
| `node tests/acceptance/r331.mjs` | **41 passed, 0 failed** |
| `node tests/acceptance/ui.mjs` | **137 passed, 0 failed**（真实 Chrome headless） |
| `node tests/acceptance/r40.mjs`（新增） | **79 passed, 0 failed**（所有请求 native/JS 响应逐字节一致） |

### 对既有验收的最小更新说明

- 仅修改 `tests/acceptance/r31.mjs` 第 245 行一处过时类型预期：该断言检查模板
  `c_interp` 结果，原先期望 `kind === "real"`（基线 interp 提取中心值、丢弃不确定度
  的旧行为）；修正后 `interp` 对带误差列的无量纲 y 返回带不确定度的 `measure`，
  故断言改为 `kind === "measure"`，数值容差 `1e-2` 保持不变。其余既有测试、容差、
  样例均未修改。
- 未修改 `examples/` 旧样例、`LICENSE`、用户数据或并行 `native-ui/`。

## 3. R4.0 协议验收补充（`tests/acceptance/r40.mjs`）

79 项覆盖：

- A 单位运算/异量纲拒绝/整数精确语义；E 来源 covariance/correlation/内省；
- F List/Dict/Table 来源保留、`{a,a,a}` 与三个独立 `3±0.1` 的区别、空字典、缺失键/
  重复键诊断；Table CSV 误差列 `col/mask/sortby` 来源保留；
- H trapz/interp/diff 数值与完整传播；G/J 缺测、`rel[0]`、零方差 corr、特殊值；
- K/L 跨文档 `docId` 源 ID 隔离、同文档重算稳定性、JSON 重算一致与 Dict entries 序列化；
- M `propagation:"taylor"`/`["linear_covariance","monte_carlo"]` 明确 unsupported，
  未知方法 `file` 诊断，`linear_covariance` 正常；协议响应 native batch 与 JS 内核逐字节一致。

## 4. 示例文件验证

`examples/r40-data.cmeasure`（38 个单元格）通过 JS 内核 `run` 请求执行：
`ok:true`，38 个结果，最后单元格 `kind[_] = "missing"`。示例可人工检查
`1 m + 20 cm`、`a±0.1` 的来源/协方差/相关、List 同源与独立列表、Dict 索引/属性/
keys/values/len、trapz/interp/diff 与内部状态。

## 5. 未通过/未执行项

- 无失败测试。
- 未执行与 R4.0 无关的 `native-ui` 验收（按约束不触碰并行目录）；
- `moon test` 全仓 JS 目标仍按仓库 README 只指定 `src/core/*`（`src/batch` 异步 fs 为
  native-only，历史约束）；`scripts/build-kernel.mjs` 单独验证 JS kernel 构建；
- `scripts/export-demo.mjs`（XeLaTeX 导出）不属于本阶段必跑列表，未重新运行；
  旧样例/导出产物未改动。
