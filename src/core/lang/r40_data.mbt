// R4.0 数据对象运行时基础:传播后端接口、求值上下文、文档来源身份。
//
// 设计约束:
//   - 默认且本阶段唯一完整实现的后端是 LinearCovariance(一阶协方差/来源代数)。
//   - Taylor / MonteCarlo / Interval / Affine 只预留在枚举与配置中;
//     选择未实现后端时必须返回明确的 unsupported 诊断,绝不伪造传播结果。
//   - 传播方法属于求值上下文(PropagationConfig / EvalOptions),
//     误差来源属于数据对象(Measure.sources);不存在全局可变单例。

///|
/// 误差传播方法。名称与中文说明用于诊断与未来协议。
pub(all) enum PropagationMethod {
  PMLinearCovariance
  PMTaylor
  PMMonteCarlo
  PMInterval
  PMAffine
}

///|
/// 方法的稳定字符串名(小写下划线)。
pub fn r40_propagation_method_name(m : PropagationMethod) -> String {
  match m {
    PMLinearCovariance => "linear_covariance"
    PMTaylor => "taylor"
    PMMonteCarlo => "monte_carlo"
    PMInterval => "interval"
    PMAffine => "affine"
  }
}

///|
/// 从用户/协议字符串解析传播方法(大小写不敏感,兼容常见别名)。
pub fn r40_parse_propagation_method(s : String) -> PropagationMethod? {
  let t = s.trim().to_lower().to_owned()
  if t == "linear" ||
    t == "linear_covariance" ||
    t == "linear-covariance" ||
    t == "covariance" ||
    t == "default" {
    Some(PMLinearCovariance)
  } else if t == "taylor" {
    Some(PMTaylor)
  } else if t == "monte_carlo" ||
    t == "monte-carlo" ||
    t == "montecarlo" ||
    t == "mc" {
    Some(PMMonteCarlo)
  } else if t == "interval" {
    Some(PMInterval)
  } else if t == "affine" {
    Some(PMAffine)
  } else {
    None
  }
}

///|
/// 预留方法的中文展示名。
pub fn r40_propagation_method_label(m : PropagationMethod) -> String {
  match m {
    PMLinearCovariance => "LinearCovariance"
    PMTaylor => "Taylor"
    PMMonteCarlo => "MonteCarlo"
    PMInterval => "Interval"
    PMAffine => "Affine"
  }
}

///|
/// 当前阶段后端是否已实现。
pub fn r40_propagation_supported(m : PropagationMethod) -> Bool {
  match m {
    PMLinearCovariance => true
    _ => false
  }
}

///|
/// 校验单个传播方法;未实现返回明确的 unsupported 诊断文本。
pub fn r40_check_propagation_method(
  m : PropagationMethod,
) -> Result[Unit, String] {
  if r40_propagation_supported(m) {
    Ok(())
  } else {
    Err(
      "unsupported propagation method: " +
      r40_propagation_method_name(m) +
      "(" +
      r40_propagation_method_label(m) +
      ") 尚未实现;当前仅支持 linear_covariance",
    )
  }
}

///|
/// 传播配置:方法列表 + 未来采样/预算/来源上限。本阶段只消费 methods。
pub(all) struct PropagationConfig {
  methods : Array[PropagationMethod]
  max_sources : Int32
  sample_count : Int32
  budget : Int32
  taylor_order : Int32
}

///|
/// 默认传播配置:仅启用完整实现的线性协方差;其余字段为未来后端预留。
pub fn r40_propagation_default() -> PropagationConfig {
  {
    methods: [PMLinearCovariance],
    max_sources: 4096,
    sample_count: 1024,
    budget: 100000,
    taylor_order: 1,
  }
}

///|
/// 校验整个传播配置:任一启用方法未实现即返回 unsupported。
pub fn r40_validate_propagation(
  cfg : PropagationConfig,
) -> Result[Unit, String] {
  if cfg.methods.length() == 0 {
    return Err("unsupported propagation method: 未启用任何误差传播方法")
  }
  for m in cfg.methods {
    match r40_check_propagation_method(m) {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
  }
  Ok(())
}

///|
/// 求值上下文中的传播/资源/可靠性选项。
/// 每次 run_cells 使用独立实例;不同文档/批处理任务/并发计算不共享可变状态。
pub(all) struct EvalOptions {
  doc_id : String
  propagation : PropagationConfig
  reliability_limit : Double
  max_operations : Int32
}

///|
/// 默认求值上下文:doc_id 空串表示由 run 入口按内容生成稳定文档指纹。
pub fn r40_default_eval_options() -> EvalOptions {
  {
    doc_id: "",
    propagation: r40_propagation_default(),
    reliability_limit: 1.0e-12,
    max_operations: 100000,
  }
}

///|
/// 内容寻址的文档身份:对 cells(id/source) 与数据集定义做确定性哈希。
/// 同一文档重算得到相同前缀;不同内容文档得到不同前缀,避免源 ID 跨文档碰撞。
/// 使用 FNV-1a 64 位,JS 与 native 采用完全相同的逐码元运算。
fn r40_fnv1a_step(h : UInt64, s : String) -> UInt64 {
  let mut acc = h
  for i in 0..<s.length() {
    let code = s[i].to_int().to_uint64()
    acc = (acc ^ code) * 1099511628211UL
  }
  acc
}

///|
pub fn r40_doc_fingerprint(cells : Array[CellInput], options : RunOptions) -> String {
  let mut h : UInt64 = 1469598103934665603UL
  for c in cells {
    h = r40_fnv1a_step(h, c.id)
    h = r40_fnv1a_step(h, "\u{1f}")
    h = r40_fnv1a_step(h, c.source)
    h = r40_fnv1a_step(h, "\u{1e}")
  }
  for ds in options.datasets {
    h = r40_fnv1a_step(h, ds.name)
    h = r40_fnv1a_step(h, "\u{1f}")
    h = r40_fnv1a_step(h, ds.format)
    h = r40_fnv1a_step(h, "\u{1f}")
    h = r40_fnv1a_step(h, ds.text)
    h = r40_fnv1a_step(h, "\u{1e}")
  }
  "d" + h.to_string()
}

///|
/// 完整源 ID 前缀:文档指纹 + 位置/运行期身份。
pub fn r40_source_id(doc_id : String, local_id : String) -> String {
  if doc_id == "" {
    local_id
  } else {
    doc_id + "/" + local_id
  }
}

///|
/// 规则名分类:供诊断与未来统一运算接口使用。
pub fn r40_is_math_op_name(s : String) -> Bool {
  let t = s.trim().to_lower().to_owned()
  t == "sqrt" ||
  t == "sin" ||
  t == "cos" ||
  t == "tan" ||
  t == "asin" ||
  t == "acos" ||
  t == "atan" ||
  t == "ln" ||
  t == "exp" ||
  t == "abs" ||
  t == "min" ||
  t == "max"
}
