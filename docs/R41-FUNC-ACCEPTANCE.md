# Cairn-Measure R4.1 验收记录

本文件记录最终工作区产物上的实际执行结果（Windows、`moon 0.1.20261218`、Node
`v24.24.0`、`win32/x64`）。所有命令均未放宽数值容差，也未修改既有测试期望来掩盖失败。
审计基线 HEAD 为 `47b2a0478b12745141fb8ff45ac737182fbb26a1`，R4.1 改动未提交。

## 1. 静态检查与 MoonBit 测试

| 命令 | 实际结果 |
|---|---|
| `moon check` | exit 0；**0 errors**（既有 168 warnings 保留，无新增编译错误） |
| `moon test --target-dir target/r41-final` | **Total tests: 126, passed: 126, failed: 0** |
| `moon test --target js --target-dir target/r41-final-js src/core/numeric src/core/lang src/core/export src/core/protocol src/core/text` | **Total tests: 126, passed: 126, failed: 0** |
| `moon build --target native` | exit 0（native debug batch 更新） |
| `moon build --release --target native bench/r41` | exit 0 |
| `moon build --target js --release src/kernel` | exit 0 |

基线为 112 个 MoonBit 测试，R4.1 新增 14 个白盒测试（`src/core/lang/r41_wbtest.mbt`），
合计 126。14 个白盒测试主题：

1. 函数对象基础调用/别名/高阶/内置/容器/连续调用
2. 内省 `kind/callable/arity/params` 与局部遮蔽
3. 动态依赖/`$` 冻结/函数冻结/未绑定形参/调用者局部隔离
4. 类型/量纲/区间/谓词/联合定义域/`in`
5. 不确定度边界警告与来源相关性
6. 冻结区间端点与冻结测量对象
7. 函数作为返回值/类型 `Func`/高阶与容器补充
8. 前向引用/立即求值优先级/局部变量与成员赋值/纯性/递归
9. 纯性/递归/回写公式兼容/序列化隐藏句柄
10. 动态区间/显式单位端点/谓词错误传播/`in` 边界
11. 默认 sigma/边界触及/警告聚合
12. 冻结测量完整对象与单位换算相关性
13. `Unknown/Excluded/Invalid` 不当作零不确定度
14. 旧回写公式兼容入口保留

## 2. 协议验收（`tests/acceptance/r41.mjs`）

命令：`node tests/acceptance/r41.mjs`

结果：**R4.1 验收: 194 passed, 0 failed**。

每个协议请求都同时走 native debug batch 与 JS release 内核，并比较两侧响应 JSON
是否逐字节一致；全部请求一致。覆盖章节：

- **A 函数对象**：定义/调用/零参数/显式偏应用/别名/同名重定义/高阶/内置 `Sin`/链式
  调用/List 与 Dict 保存函数/元数错误/非函数调用/局部遮蔽；**A2 内省**：
  `kind/callable/arity/params`、内置函数、参数描述不泄露内部句柄。
- **B 捕获与作用域**：动态依赖、`$a` 冻结、`$(a+b)` 定义期求值、冻结函数对象、冻结不
  递归冻结内部动态依赖、调用者局部隔离、捕获形参拒绝、动态/冻结区间端点、`$f[x] ==
  ($f)[x]` 与 `$(f[x])` 优先级、序列化不暴露 `generation/slot/$r41`。
- **C 类型与定义域**：`Real/Int/Number/Measure[m/s]`、`36 km/h` 保留显示单位、开闭区间、
  无穷端点、类型严格性、量纲不符/无量纲传入/有量纲缺区间、中心值越界与函数体不执行、
  开边界、反向/空区间、非法无穷端点、混合量纲端点、动态端点合法/反向、谓词、联合定义域、
  `in` 对 List/区间/谓词/Dict、谓词 `false`/非 Bool/内部错误保留、联合定义域非 Bool。
- **D 不确定度边界与相关性**：`sq[x]` 传播、同源 `sq[x]-x*x = 0 ± 0`、同一测量多形参
  完全相关、函数内新测量事件独立来源、冻结测量保留来源、边界触碰 warning 而非失败、
  警告字段内容、默认 `k=1` 与重复警告聚合计数、单位换算协方差（`km/h` 与 `m/s`）。
- **E 安全性/递归/兼容性/多文档/示例**：直接/间接/别名递归被 `limit` 拒绝、纯性拒绝
  `.clear/label/fitnl`、纯函数不能调用旧回写公式、旧拟合/绘图/求解兼容、跨文档 `docId`
  隔离与源 ID 不污染、`examples/r41-functions.cmeasure` 示例运行成功并产生函数警告。

## 3. 既有验收套件（最终产物重跑）

以下套件均在最终工作区构建产物（native debug batch + release JS kernel）上重新执行，
结果与 R4.1 改动前基线一致，无回归：

| 套件命令 | 实际结果 |
|---|---|
| `node tests/acceptance/core.mjs` | **passed 178, failed 0** |
| `node tests/acceptance/regression.mjs` | **passed 189, failed 0** |
| `node tests/acceptance/r40.mjs` | **R4.0 验收: 79 passed, 0 failed** |
| `node tests/acceptance/cli.mjs` | **37 passed, 0 failed, 0 skipped** |
| `node tests/acceptance/store.mjs` | **passed 19, failed 0** |
| `node tests/acceptance/copy-group.mjs` | **passed 31, failed 0** |
| `node tests/acceptance/r3.mjs` | **passed 51, failed 0**（含真实 Chrome/Playwright 端到端） |
| `node tests/acceptance/r31.mjs` | **passed 79, failed 0**（含 Chrome 端到端） |
| `node tests/acceptance/r33.mjs` | **passed 69, failed 0** |
| `node tests/acceptance/r331.mjs` | **41 passed, 0 failed** |
| `node tests/acceptance/ui.mjs` | **passed 137, failed 0**（真实 Chrome headless） |
| `node tests/acceptance/r41.mjs`（新增） | **194 passed, 0 failed** |

## 4. 示例与构建产物

- `examples/r41-functions.cmeasure`：通过 R4.1 协议验收中的示例检查；含函数对象、别名、
  重定义、高阶、内置函数、容器、动态/冻结依赖、类型/单位/区间/谓词/联合定义域、`in`、
  内省与边界警告样例。
- `src/web/js/kernel.js`：最终 release JS 内核（本地生成产物，被 `.gitignore` 忽略），
  供浏览器内核与 Node 验收加载。
- **构建方式说明（如实记录）**：`node scripts/build-kernel.mjs` 当前因 `moon.mod` 中
  `exclude` 键触发 MoonBit 解析错误 `Unexpected key 'exclude'` 而失败；最终
  `src/web/js/kernel.js` 由直接执行 `moon build --target js --release src/kernel` 后，
  用与 `build-kernel.mjs` 相同的 CairnMeasure adapter 内联脚本拼接
  `_build/js/release/build/src/kernel/kernel.js` 生成，最终大小 4,039,179 bytes。
  这是构建脚本问题，不是内核代码失败；未修改 `moon.mod` 以避免扩大本次变更范围。

## 5. 已知不足与未验证项

- 未实现功能（明确不属于本次验收）见 `docs/R41-FUNC-AUDIT.md` §3.3：`&` 引用、隐式偏
  应用/柯里化、Procedure、VM/JIT、跨求值缓存、多语句控制流、通用符号系统/自动微分。
- 旧回写公式仅支持无约束参数，不能作为纯 `Func` 值调用；纯函数内部引用回写公式报错。
- `VCallable` 的协议 `value_kind` 保持 `"formula"`（兼容 `cli.mjs` 断言），而
  `kind[f]` 返回 `"func"`；两者是有意的兼容选择。
- `node scripts/build-kernel.mjs` 的失败如上所述，本次通过直接 `moon build` 产出内核；
  未在本次改动中修复该脚本或 `moon.mod`。
- 没有跨文档/跨 run 持久化函数句柄或依赖图缓存；句柄按 generation 明确失效。
- `Unknown/Excluded/Invalid` 不确定度状态只产生不可检查警告并保留状态，不会推算具体边界。
- Native 无通用堆统计接口，性能文档中不伪造 native 堆数据；JS 堆数据是 `--expose-gc`
  后的近似观测。
