# 子代理 B 开发记录(数值与测量)

范围:`src/core/units.mbt`、`measure.mbt`、`solver.mbt`、`builtin.mbt`、`tests_num.mbt`(新增),
共享 `src/core/moon.pkg` 增加两条依赖;未改 A/D/主代理的文件。未 git commit。

## 完成项

### units.mbt — 单位表、量纲指纹、倍率、显示
- 单位表 `m/cm/mm/kg/g/s/ms`(规范单位 m、kg、s)。倍率:1, 0.01, 0.001, 1, 0.001, 1, 0.001。
  `is_known_unit` 精确大小写(如 `M`、`CM`、`km` 均非已知单位)。
- `nearest_units`:Levenshtein 编辑距离(按 Unicode 码点),按 (距离, 名长, 字典序) 排序,最多返回 3 个。
- `unit_factor`:∏ factor^power(整数快速幂,支持负幂);未知单位 → `Err("未知的单位 X,最近的候选:A、B、C")`;
  倍率溢出/下溢为 0/非有限 → 中文 Err。
- `unit_dim_key`:固定 m→kg→s 顺序,省略零指数,如 `"m^1 s^-2"`、`"m^-3 kg^1"`;
  同名原子合并,同量纲不同名(cm 与 m)也合并到同一基名;全零量纲 → `""`。
- `unit_display`:同名单原子幂合并、零幂去掉、幂 1 省略;正幂 `*` 连接,负幂改写为分母,
  每个分母原子前加 `/`,如 `"g/cm^3"`、`"m/s^2"`、`"kg/m/s^2"`、`"1/s"`;无量纲 → `""`。

### measure.mbt — 测量量算术与一阶传播
- 内部一律规范单位存储(center_canonical / sigma_canonical,以及各源规范贡献);`measure_make` 的
  入参 center/sigma 是**显示单位**值,先乘 `unit_factor(atoms)` 换成规范值再存;`sigma=0` 不建源项。
- `m_display` 用规范值 ÷ 显示倍率;`measure_sources` 把源贡献 ÷ 显示倍率、按源 id 排序、零贡献不列。
- `m_add`/`m_sub`:量纲指纹相同才可;结果显示单位取左侧 `a`;同源贡献代数合并(和/差,精确消到 0
  即删除),不同源 `sqrt(Σc_i²)`;平方和先除以最大贡献再求和,避免中间溢出。
- `m_mul`/`m_div`:链式法则 `c_fg = g0·c_f + f0·c_g`;同源按键相加;除法导数 `c_a/b0 − a0·c_b/b0²`;
  除数中心为 0 → `Err("除零")`;结果单位合并并约去同名相反幂。
- `m_pow_int`:n=0 → 无量纲 1(unit `[]`,sources 清空);n<0 且中心为 0 → `Err("除零")`;
  传播 `c' = n·a0^(n−1)·c`(用 `n·center/a0` 算导数因子);单位幂按 Int64 检查不溢出。
- `m_sqrt`:要求规范量纲指数全偶;负中心 → `Err("定义域错误:…")`;中心 0 且 sigma>0 → 定义域 Err;
  中心 0 且 sigma=0 → 0 根;传播导数 1/(2√x);显示原子幂全偶则减半(`cm^2 → cm`),
  否则退到规范量纲的一半(`m*cm → m`)。
- `m_sin`/`m_cos`:只接收无量纲(以规范值弧度);导数 cos / −sin;结果 unit `[]`。
- `m_convert`:量纲必须一致;只换 unit,规范存储不变;目标无量纲时折算成倍率 1。
- **无量纲折算**:所有结果构造点把量纲为 0 的 unit 折叠为 `[]`,显示值 = 规范值。
  例:`1 m / 2 cm = 50`(unit `""`),而非 `0.5 m/cm`;`1 m^2 / 1 cm^2 = 10000`。
  有量纲结果仍保留用户单位组合。
- 有限性:所有返回 Result 的路径都检查 center/sigma/中间值 `is_finite()`;非有限一律中文 Err
  (前缀 `数值溢出:`/`定义域错误:`/`量纲`/`除零`,便于 A 归类)。
- 包内私有 helper(同包 A 可调用,不在 mbti):
  - `fn b_measure_finite(m : Measure) -> Bool`:供 A 检查无 Result 的 `m_mul`/`m_neg` 结果是否有限。
  - `fn b_fold_if_dimensionless(...)` 等内部函数。

### solver.mbt — 一至五次实多项式求根
- 算法:Double 按 IEEE-754 位精确分解为 符号·尾数·2^e → 乘公共 2^K 得**整系数多项式**(不丢信息)
  → 整系数 Sturm 序列(整数伪余式 + 正标量符号修正 + 正 content 归约;遇零余式停,重根自然只计一次)
  → Cauchy 界 → 精确二进有理数二分隔离(用 V(a)−V(b) 计数,栈式左优先)
  → 二分精化到 1e−14 相对宽度 → 四舍五入 Double → Double Horner 代回残差 ≤1e−9×max(1,Σ|c_i||x|^i)
  → 升序 + 去重。全程不使用单次牛顿迭代。
- 边界:全零系数→`SRIdentity`(空数组亦同);非零常数→`SR([])`;次数>5→
  `SRFail("仅支持一至五次多项式,当前为 N 次")`;非有限系数→`SRFail("系数必须是有限实数(…不是)")`。
- 诊断阈值:隔离中同一区间仍有 >1 根且相对宽度已 ≤1e−12 → `SRFail("存在无法区分的近根…")`;
  隔离处理 20000 步 / 精化 2000 步 → `SRFail("求解迭代超限…")`;根超出 Double → SRFail;
  代回残差超限 → `SRFail("残差验证失败:…病态…")`;整数化后系数位长 >200000 → `SRFail("系数尺度过大…")`。
- 整数根吸附:仅当 x 距整数 ≤1e−10·max(1,|x|) **且该整数是整数多项式的精确根**(BigInt 精确求值确认)
  才吸附(如 x^5+x^3−2 → 精确 1.0);零根仅当常数项为 0 且区间跨 0(修掉了把 ±1e−13 小根吸成 0 的 bug)。

### builtin.mbt — 常量与序列化
- `pi_value()` = 3.141592653589793;`value_kind` 五类。
- `value_to_json(v)` 返回 **payload(不含 id,不含 kind)**:
  - `VInt` → `Json::string(十进制串)`;`VReal` → `Json::number`;
  - `VMeasure` → `Object{value, uncertainty, unit[, sources:[{id, contribution}]]}`
    (value/uncertainty/unit 同一显示单位,不修约;贡献也在显示单位;sources 仅非空时出现);
  - `VSeq` → `Object{items:[带 kind 的完整对象]}`(递归,如 `{"kind":"int","value":"1"}`);
  - `VFormula` → `Object{signature:"rho[m, r]"}`。
- 最外层 result 的 `id`/`kind` 由 D 的 `cell_result_to_json` 合并(已与 D 对齐,D 已改好 protocol)。
- `value_debug`:全精度;measure → `"(中心 ± 不确定度) 单位"`(无量纲无后缀),如 `(~2.417 ± ~0.037) g/cm^3`;
  int/real 十进制;序列 `[a, b]`;公式 signature。

### 测试 tests_num.mbt(19 个 test)
单位表/倍率/最近候选;量纲指纹/显示;测量构造规范值;验收 06/07/08;乘除传播;整数幂与 0 次幂;
平方根;sin/cos;g/cm^3 ↔ kg/m^3;球密度示例(2.417 ± 0.037 g/cm^3);求解器基础(验收集 09)、
重根/近重根/病态、随机多项式对已知根、诊断边界、整数根精确返回;value_to_json 形状逐字段断言;
value_debug。每个 solver 用例都做代回残差检查。

### 共享构建文件
- `src/core/moon.pkg` 增 import `"moonbitlang/core/math"`、`"moonbitlang/core/bigint"`(增量,未删 json)。
- `moon info`:`.mbti` 相对基线仅新增 D 的 3 个 pub 函数(`handle_request`、`make_cell_input`、
  `response_is_ok`);B 的签名与 api.md 一致,无新增/改动 pub 签名。
- `moon fmt`:在只含 B 文件的临时模块中格式化我的 5 个文件后拷回(避免格式化其他代理正在编辑的文件)。
  `moon fmt --check src/core` 仍报 parser.mbt 等 A 文件未格式化,属 A 收尾范围。

## 测试输出摘要(原样末行)

- `moon check --target-dir target/b`:
  `Finished. moon: ran 7 tasks, now up to date (80 warnings, 0 errors)`(退出码 0)
- `moon test --target-dir target/b -f "数值*"`(B 的 tests_num 19 个 + A 名字以"数值"开头的 1 个):
  `Total tests: 20, passed: 20, failed: 0.`
- 只含 B 文件的临时独立模块(`moon test --target-dir target`):
  `Total tests: 19, passed: 19, failed: 0.`
- 全量 `moon test --target-dir target/b`(B 收尾时快照;A 仍在陆续修 tests_lang,数字会变):
  `Total tests: 75, passed: 72, failed: 3.`
  3 个失败全部在 `tests_lang.mbt`,属 A 侧(不是 tests_num / 数值层):
  357 广播、664 latex、797 三角函数与 pi(`sin(0)` 一带)。
  (更早快照依次 75/70/5 → 75/71/4,303 范围遍历、650 多行单元格已由 A 修掉。)
  用文件重定向跑 B 测试时退出码为 0(`moon test ... > out.txt 2>&1; $LASTEXITCODE` = 0);
  经 PowerShell 管道合并 stderr 时工具显示 exit 1 是 pwsh 对 stderr 的处理,非测试失败。
- 求解器精度实测(临时统计 test,随机用与 tests_num 相同种子 20261226,48 个多项式):
  `RANDOM polys=48 roots=142 max_rel_root_error=4.135580766728708e-15 max_residual_ratio=6.661338147750939e-15`
  `FIXED max_rel_root_error=0 max_residual_ratio=0`(五次例、Wilkinson 五次、t^2−4、(x−1)^2、(x−10)^2)
  `NEAR roots 0.9999990000110595 1.0000009999889388 err0=1.4432899320127035e-15 err1=2.220446049250313e-16`
  (即 (x−1)^2−1e−12 的两根;根误差要求 ≤1e−8·max(1,|参考根|)、残差 ≤1e−9·max(1,Σ),实测均低 6 个数量级以上)
  另:近重根 (x−1)^2+1e−12 → SR([]);(x−1)^2/ (x−10)^2 重根各只列一次;±1e−13 的近根 x^2−1e−26
  未吸成 0,精确求解给两个近根。

## 已知缺口 / 取舍
- `m_mul` / `m_neg` 的签名是 `-> Measure`(无 Result,api.md 固定),极端溢出只能以非有限 Measure 传出。
  已提供包内 `b_measure_finite(m)`;需要 A 在 measure_binop 调 m_mul/m_neg 之后检查并转 domain 诊断
  (已消息 A;当前 A 的代码尚未调用,属待集成项)。其余运算(有 Result)全部已检查非有限。
- “病态”诊断是工程阈值(残差验证失败、迭代上限、系数位长上限、根超出 Double、近根间隔下限),
  不计算精确条件数;Wilkinson5 这类常规病态例子可正常解出。
- 近根判决阈值 1e−12(相对间隔):可解析分辨的 (x−1)^2±1e−12 按精确系数判定(对应 [] / 两个实根);
  更近的根要么精确解出、要么 SRFail("存在无法区分的近根…")。
- 极端系数(巨大指数跨度)可能触发 `SRFail("系数尺度过大…")` 或迭代上限;不会返回近似错根。
- IEEE 下溢(例如极小导数系数落到 0 sigma)按 Double 语义成为 0,未额外报错;NaN/Inf 一律拒绝。
- `nearest_units` 总是返回最多 3 个(即使完全不沾边也会给排序前 3)。
- `unit_display` 多个负幂用逐原子 `/` 连接(`kg/m/s^2`),不加括号(能被 A 的 unit 语法回读)。

## 给主代理的集成说明
1. 数值层入口均为 api.md 的签名,无改动。`m_pow_int` 形参类型实际为 `Int32`(与 stub/mbti 一致)。
2. `value_to_json` 是 payload(不含 id/kind),已与 D 对齐:VInt→Json::string、VReal→Json::number,
   其余→Json::Object;D 负责把 id 与 value_kind 加入最外层 result。序列 items 自带 kind。
3. measure 的 sources 仅在非空时出现;sigma=0 的测量没有 sources。显示不修约。
4. 无量纲折算语义:`unit` 置空、显示值 = 规范值(1 m / 2 cm → 50)。若有 UI 期望保留 `m/cm`,
   需先与主代理裁决;其余有量纲结果仍保留用户组合并约去同名单位。
5. m_mul/m_neg 溢出检查见上:请 A 使用 `b_measure_finite(m)`(同包私有,可直接调用),或由主代理决定
   是否在 CONTRACT 里另裁。建议 A 在 `measure_binop` 的 `"*"` 分支与 `m_neg` 之后检查。
6. 共享 `moon.pkg` 已加 math、bigint 两个 import;`moon info` 的 .mbti 增量是 D 的 3 个 pub 函数,
   B 无 pub 复用外泄。`moon fmt --check src/core` 仍会因 A 的文件未格式化报错(非 B 文件)。
7. 复现 B 测试:`moon test --target-dir target/b -f "数值*"`;全量剩余 5 个失败在 tests_lang(A 侧)。

## 跨层冒烟(经 A 的 run_cells,临时测试已删除)
- 06: a-b → `(0 ± 0) m`;a+b → `(4 ± 0.2) m`
- 07: 独立源 a-b → `(0 ± 0.14142135623730953) m`
- 08: `1 m + 2 cm` → `1.02 m`;`1 m + 2 s` → error code=dimension, 消息 `量纲不一致:m 与 s 不能相加减`
- 密度(球示例四行) → `(2.4171656982081604 ± 0.03734637723043916) g/cm^3`
- solve: t^2==4 → `[-2, 2]`;t^2==0 → `0`;t^2==-1 → `[]`;t^5+t^3==2 → `1`
