# 内核函数签名契约(与 CONTRACT.md 配套)

`value.mbt`/`diag.mbt` 的类型直接使用。除下述签名外,各文件可自由添加私有函数。
**修改下述签名必须先走 `devlog/接口变更.md`。**

## A 提供(语言层)

```moonbit
// interp.mbt — 顶层解释器入口(D 的协议层调用)
pub fn run_cells(cells : Array[CellInput]) -> RunOutcome

// latex.mbt — 单条语句转 LaTeX(名称转义、\pm、\mathrm 单位;供复制与整页导出)
pub fn latex_of_source(cell : String, source : String) -> Result[String, Diagnostic]

// parser 公共入口 — D 的 convert 目标单位解析复用
pub fn parse_unit_atoms(text : String) -> Result[Array[UnitAtom], String]
```

## B 提供(数值层)

```moonbit
// units.mbt
pub fn is_known_unit(name : String) -> Bool
pub fn nearest_units(name : String) -> Array[String]      // 最近候选,≤3 个
pub fn unit_factor(atoms : Array[UnitAtom]) -> Result[Double, String]
    // 显示单位 -> 规范单位 (m, kg, s) 的倍率;规范值 = 显示值 × factor
pub fn unit_dim_key(atoms : Array[UnitAtom]) -> Result[String, String]
    // 量纲指纹,如 "m^1 s^-2";非法组合(如 m*s 不非法,重复原子要合并)报错
pub fn unit_display(atoms : Array[UnitAtom]) -> String    // "g/cm^3",幂 1 省略

// measure.mbt — source 由 A 生成(稳定行标识+节点位置+调用路径),B 只透传
pub fn measure_make(center : Double, sigma : Double, atoms : Array[UnitAtom], source : String)
  -> Result[Measure, String]
pub fn measure_make_plain(center : Double, atoms : Array[UnitAtom], source : String)
  -> Result[Measure, String]                              // sigma = 0
pub fn m_display(m : Measure) -> (Double, Double, String) // (中心, 不确定度, 单位串) 显示单位
pub fn measure_sources(m : Measure) -> Array[(String, Double)] // 显示单位下的贡献
pub fn m_add(a : Measure, b : Measure) -> Result[Measure, String]   // 同量纲,结果单位取 a
pub fn m_sub(a : Measure, b : Measure) -> Result[Measure, String]
pub fn m_neg(a : Measure) -> Measure
pub fn m_mul(a : Measure, b : Measure) -> Measure
pub fn m_div(a : Measure, b : Measure) -> Result[Measure, String]   // 除零报错
pub fn m_pow_int(a : Measure, n : Int) -> Result[Measure, String]   // n=0 → 无量纲 1
pub fn m_sqrt(a : Measure) -> Result[Measure, String]   // 量纲指数须全偶
pub fn m_sin(a : Measure) -> Result[Measure, String]    // 须无量纲
pub fn m_cos(a : Measure) -> Result[Measure, String]
pub fn m_convert(m : Measure, target : Array[UnitAtom]) -> Result[Measure, String]

// builtin.mbt
pub fn pi_value() -> Double

// solver.mbt — coeffs 升序:c0 + c1·x + … + cn·x^n;互异实根升序;重根只列一次
pub enum SolveResult {
  SR(Array[Double])   // 互异实根(可空 = 无实根;非零常数等式也返回 SR([]))
  SRIdentity          // 恒等式:解不唯一
  SRFail(String)      // 次数>5、病态、近根不可分辨、迭代超限等诊断消息
}
pub fn solve_real_roots(coeffs : Array[Double]) -> SolveResult

// 序列化(协议层与测试共用)
pub fn value_kind(v : Value) -> String       // "int"|"real"|"measure"|"sequence"|"formula"
pub fn value_to_json(v : Value) -> @json.Json // CONTRACT 第 4 节 result 形状(不含 id)
pub fn value_debug(v : Value) -> String      // 人类可读,如 "(2.417 ± 0.037) g/cm^3"
```

## D 消费/提供

```moonbit
// protocol.mbt — 解析请求 JSON 并调用 run_cells / latex_of_source / m_convert,
// 组装 CONTRACT 第 4 节响应;value_to_json/value_kind 由 B 提供。
pub fn handle_request(request_json : String) -> String
```

```powershell
# cmd/batch(原生或 js+node 由 D 定,README 记录最终命令)
batch --text  <file|->   # 逐行:每行一个 cell(id=行号),输出逐行结果或诊断
batch --json  <file|->   # CONTRACT 第 4 节完整协议
```
