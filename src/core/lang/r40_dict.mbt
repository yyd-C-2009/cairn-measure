// R4.0 Dict 键值容器实现(不可变、保序、唯一键、保留 Value 身份)。
//
// 语法:{"mass": m, "time": t}(键也可写裸标识符 {mass: m});空字典用 {:}。
// 保留既有 {} 为空列表。字典只保存求值后的 Value,不引入可变对象引用/循环。

///|
/// 字典键名提取:字符串字面量或只读 VString。
fn r40_dict_key_of(
  ctx : Ctx,
  e : Expr,
  span : Span,
  what : String,
  scope : Map[String, Value],
) -> Result[String, Diagnostic] {
  match strip_group(e) {
    EString(s, _) => Ok(s)
    _ =>
      match eval_expr(ctx, e, scope) {
        Err(d) => Err(d)
        Ok(VString(s)) => Ok(s)
        Ok(_) =>
          Err(
            ctx_diag(
              ctx,
              "params",
              span,
              "\{what} 需要字符串键",
              "示例:{\"mass\": m} 或 d[\"mass\"]",
            ),
          )
      }
  }
}

///|
/// 从扁平参数 [EString(k1), v1, EString(k2), v2, ...] 构造字典。
fn r40_eval_dict_literal(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() % 2 != 0 {
    return Err(ctx_diag(ctx, "syntax", span, "字典条目缺少键或值", ""))
  }
  let entries : Array[(String, Value)] = []
  let seen : Array[String] = []
  let mut i = 0
  while i + 1 < args.length() {
    let key = match strip_group(args[i]) {
      EString(s, _) => s
      _ =>
        return Err(
          ctx_diag(ctx, "syntax", span_of(args[i]), "字典键必须是字符串字面量", ""),
        )
    }
    if seen.contains(key) {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span_of(args[i]),
          "字典键重复「\{key}」",
          "每个键只能出现一次",
        ),
      )
    }
    seen.push(key)
    let ve = strip_group(args[i + 1])
    let v = match ve {
      // 字典值中的字符串字面量作为 VString 数据值;独立表达式仍保持旧限制
      EString(s, _) => VString(s)
      _ =>
        match eval_expr(ctx, ve, scope) {
          Err(d) => return Err(d)
          Ok(x) => x
        }
    }
    entries.push((key, v))
    i += 2
  }
  Ok(VDict({ entries }))
}

///|
/// 字典查找:缺失键与键存在但值为缺测(_)有明确区别。
fn r40_dict_lookup(
  ctx : Ctx,
  d : DictData,
  key : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  for e in d.entries {
    if e.0 == key {
      return Ok(e.1)
    }
  }
  let keys : Array[String] = []
  for e in d.entries {
    keys.push(e.0)
  }
  Err(
    ctx_diag(
      ctx,
      "undefined",
      span,
      "字典中没有键「\{key}」",
      "可用键:" + keys.join(", "),
    ),
  )
}

///|
/// d["key"] 单键索引。
fn r40_dict_index_axis(
  ctx : Ctx,
  d : DictData,
  arg : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let key = match r40_dict_key_of(ctx, arg, span, "字典索引", scope) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  r40_dict_lookup(ctx, d, key, span)
}

///|
/// d.key 属性访问:未命中视为缺失键明确诊断;键存在时返回原 Value(含缺测)。
fn r40_dict_property(
  ctx : Ctx,
  d : DictData,
  property : String,
  span : Span,
) -> Result[Value, Diagnostic] {
  r40_dict_lookup(ctx, d, property, span)
}

///|
/// keys[d]:按稳定构造顺序返回键名列表(VString 元素)。
fn r40_dict_keys_value(ctx : Ctx, d : DictData, span : Span) -> Value {
  let items : Array[Value] = []
  let keys : Array[String] = []
  for e in d.entries {
    items.push(VString(e.0))
    keys.push(e.0)
  }
  VArray({
    data: items,
    shape: [items.length()],
    row_keys: keys,
    source: ctx.cell,
    cleared: false,
    proto: None,
  })
}

///|
/// values[d]:按键顺序返回值列表,保留每个元素的完整 Value(单位/来源/身份)。
fn r40_dict_values_value(ctx : Ctx, d : DictData, span : Span) -> Value {
  let items : Array[Value] = []
  let keys : Array[String] = []
  for e in d.entries {
    items.push(e.1)
    keys.push(e.0)
  }
  VArray({
    data: items,
    shape: [items.length()],
    row_keys: keys,
    source: ctx.cell,
    cleared: false,
    proto: None,
  })
}
