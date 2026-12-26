// D 负责:表格/散点核心求值与表格 LaTeX。A 只保留调用钩子。
//
// 设计要点(见 devlog/R2-D.md):
//  - table 首行定义域解析为 `变量 in 集合`;集合支持范围、数组/迭代器/表格与筛选结果。
//    集合求值优先走共享 eval_expr(EArray 字面量在 B 未接入时的开发期由本文件逐项求值;
//    B 接入后 EArray 的 eval_expr 走 B 的数组语义,本文件仍按 B 的 row_keys 对齐)。
//  - 每个行键有稳定 key;重复域值按位置追加 #k 但绑定原值;范围键为 "1".."12"。
//  - 列:引用定义域变量 → 逐行求值;不引用 → 整体求值一次:
//      标量/测量/布尔 → 广播到每行;VMissing → 全缺测;
//      VArray/VIter → 按 row_keys 对齐(短列/筛选空缺留白,不压缩;零交集报错);
//      VSeq → 按位置对齐(短列尾留白)。
//  - 单元格状态只有 valid/missing/unselected;hidden 是列级显示设置。
//  - 所有真实求值错误带 "表格第 r 行(域=key)、列「name」" 前缀,line/col 指向列源文。
//
// 行键/对齐约定(与 lead/A/B 确认):
//  - range keys = 值文本("1".."12");筛选/索引保持原 keys;VIter item.key 直接作行键;
//  - TableNode.domain_line / TableColumnNode.line 是 cell 源文的 1 起行号,
//    col_start 是表达式在源文该行的 1 起 Unicode 码点列号。

// ======================= 内部行模型 =======================

///|
/// 定义域/选集的一行:key 稳定唯一,value 为绑定到迭代变量的原值,
/// position 为 0 起序号,row_index 为表格/数组源行下标(-1 表示无),table 为来源表格。
priv struct R2Row {
  key : String
  value : Value
  position : Int32
  row_index : Int32
  table : TableData?
}

// ======================= 小工具 =======================

///|
fn r2_trim(s : String) -> String {
  s.trim().to_owned()
}

///|
/// 去掉全部空白(仅用于列源文与表达式源文的匹配比较)。
fn r2_norm_ws(s : String) -> String {
  let b = StringBuilder()
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u > 0x20 && u != 0xA0 {
      b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.to_string()
}

///|
fn r2_ident_start(u : Int) -> Bool {
  (u >= 0x41 && u <= 0x5A) ||
  (u >= 0x61 && u <= 0x7A) ||
  u == 0x5F ||
  u >= 0x80
}

///|
fn r2_ident_rest(u : Int) -> Bool {
  r2_ident_start(u) || (u >= 0x30 && u <= 0x39)
}

///|
fn r2_is_ident(s : String) -> Bool {
  let n = s.length()
  if n == 0 {
    return false
  }
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if i == 0 {
      if !r2_ident_start(u) {
        return false
      }
    } else if !r2_ident_rest(u) {
      return false
    }
    i += 1
  }
  true
}

///|
/// UTF-16 偏移 → Unicode 码点个数(列号换算)。
fn r2_cp_len_prefix(s : String, utf16_end : Int) -> Int32 {
  let n = s.length()
  let end = if utf16_end < n { utf16_end } else { n }
  let mut i = 0
  let mut c = 0
  while i < end {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < end {
      i += 2
    } else {
      i += 1
    }
    c += 1
  }
  c
}

///|
fn r2_contains_str(arr : Array[String], s : String) -> Bool {
  for it in arr {
    if it == s {
      return true
    }
  }
  false
}

///|
/// 布尔/测量/数值判断。
fn r2_is_numeric(v : Value) -> Bool {
  match v {
    VInt(_) | VReal(_) | VMeasure(_) => true
    _ => false
  }
}

///|
fn r2_is_printable_scalar(v : Value) -> Bool {
  match v {
    VInt(_) | VReal(_) | VMeasure(_) | VBool(_) => true
    _ => false
  }
}

///|
/// 量纲指纹:数值 → ""(无量纲);测量 → unit_dim_key;其余 → None(非法坐标/值)。
fn r2_dim_of(v : Value) -> String? {
  match v {
    VInt(_) | VReal(_) => Some("")
    VMeasure(m) =>
      match unit_dim_key(m.unit) {
        Ok(k) => Some(k)
        Err(_) => None
      }
    _ => None
  }
}

///|
fn r2_unit_of(v : Value) -> String {
  match v {
    VMeasure(m) => {
      let (_c, _s, u) = m_display(m)
      u
    }
    _ => ""
  }
}

///|
fn r2_center_of(v : Value) -> Double? {
  match v {
    VInt(i) => Some(i.to_double())
    VReal(d) => Some(d)
    VMeasure(m) => {
      let (c, _s, _u) = m_display(m)
      Some(c)
    }
    _ => None
  }
}

///|
/// 该值显示单位的换算倍率(规范单位 = 显示值 × factor);纯数/无量纲 → 1.0。
/// 只用于散点自动轴范围:同一轴上的点可能用不同但兼容的单位(1 m 与 300 cm),
/// 范围统一换算到第一个有效点的显示单位。
fn r2_unit_factor_of(v : Value) -> Double {
  match v {
    VMeasure(m) =>
      match unit_factor(m.unit) {
        Ok(f) => if f > 0.0 && f.is_finite() { f } else { 1.0 }
        Err(_) => 1.0
      }
    _ => 1.0
  }
}

///|
/// 点的轴坐标值(换算到给定显示单位倍率下);绝不影响点本身保留的原始 Value。
fn r2_axis_value(v : Value, factor : Double) -> Double {
  let c = match v {
    VInt(i) => i.to_double()
    VReal(d) => d
    VMeasure(m) => m.center_canonical
    _ => 0.0
  }
  if factor > 0.0 && factor.is_finite() {
    c / factor
  } else {
    c
  }
}

///|
fn r2_value_key_text(v : Value) -> String {
  match v {
    VInt(i) => i.to_string()
    VReal(d) => d.to_string()
    VMeasure(m) => {
      let (c, _s, u) = m_display(m)
      if u == "" {
        c.to_string()
      } else {
        c.to_string() + u
      }
    }
    VBool(b) => if b { "true" } else { "false" }
    VMissing => "_"
    _ => value_kind(v)
  }
}

// ======================= 表达式 → 源文 / 自由变量扫描 =======================

///|
fn r2_expr_text(e : Expr) -> String {
  match e {
    ELitInt(_, t, _) => t
    ELitReal(_, t, _) => t
    EString(s, _) => "\"" + s + "\""
    EMeasure(_, sig, ct, st, atoms, _, _) => {
      let mut s = ct
      match sig {
        Some(_) => s = "\{s} ± \{st}"
        None => ()
      }
      if atoms.length() > 0 {
        let ud = unit_display(atoms)
        if ud.length() > 0 {
          s = "\{s} \{ud}"
        }
      }
      s
    }
    EVar(n, _) => n
    ECall(n, args, _) => n + "[" + r2_join_exprs(args) + "]"
    EBinop(op, l, r, _) => "\{r2_expr_text(l)} \{op} \{r2_expr_text(r)}"
    ENeg(x, _) => "-" + r2_expr_text(x)
    ERange(l, r, s, _) => {
      let base = "\{r2_expr_text(l)}..\{r2_expr_text(r)}"
      match s {
        Some(se) => "\{base}..\{r2_expr_text(se)}"
        None => base
      }
    }
    EEq(l, r, _) => "\{r2_expr_text(l)} == \{r2_expr_text(r)}"
    EGroup(x, _) => "(" + r2_expr_text(x) + ")"
    EBool(b, _) => if b { "true" } else { "false" }
    EMissing(_) => "_"
    ECompare(operands, ops, _) => {
      let b = StringBuilder()
      for i, op in ops {
        if i < operands.length() {
          b.write_string(r2_expr_text(operands[i]))
        }
        b.write_string(" ")
        b.write_string(op)
        b.write_string(" ")
      }
      if operands.length() > ops.length() {
        b.write_string(r2_expr_text(operands[operands.length() - 1]))
      }
      b.to_string()
    }
    ENot(x, _) => "not " + r2_expr_text(x)
    EIter(name, coll, _) => "\{name} in \{r2_expr_text(coll)}"
    EArray(items, _) => "{" + r2_join_exprs(items) + "}"
    EIndex(base, args, _) => r2_expr_text(base) + "[" + r2_join_exprs(args) + "]"
    EProperty(base, prop, _) => r2_expr_text(base) + "." + prop
    ETable(node, _) =>
      if r2_trim(node.raw) != "" {
        node.raw
      } else {
        "table[...]"
      }
    // A 追加:谓词箭头 `i -> body` / `{u,v} -> body`(用于数组筛选/迭代参数)
    EArrow(params, body, _) => params.join(",") + " -> " + r2_expr_text(body)
  }
}

///|
fn r2_join_exprs(items : Array[Expr]) -> String {
  let parts : Array[String] = []
  for it in items {
    parts.push(r2_expr_text(it))
  }
  parts.join(", ")
}

///|
fn r2_any_uses_name(items : Array[Expr], name : String) -> Bool {
  for it in items {
    if r2_expr_uses_name(it, name) {
      return true
    }
  }
  false
}

///|
/// 静态自由变量扫描:表达式是否在自由位置引用 name(迭代绑定同名变量会遮蔽)。
/// 用于判定列/约束是"逐行求值"还是"整体求值一次",避免把列向量逐行重复求值。
fn r2_expr_uses_name(e : Expr, name : String) -> Bool {
  match e {
    ELitInt(_, _, _) | ELitReal(_, _, _) | EBool(_, _) | EMissing(_) |
    EString(_, _) => false
    EMeasure(_, _, _, _, _, _, _) => false
    EVar(n, _) => n == name
    ECall(_, args, _) => r2_any_uses_name(args, name)
    EBinop(_, l, r, _) =>
      r2_expr_uses_name(l, name) || r2_expr_uses_name(r, name)
    ENeg(x, _) | EGroup(x, _) => r2_expr_uses_name(x, name)
    ERange(l, r, s, _) =>
      r2_expr_uses_name(l, name) ||
      r2_expr_uses_name(r, name) ||
      (match s {
        Some(x) => r2_expr_uses_name(x, name)
        None => false
      })
    EEq(l, r, _) =>
      r2_expr_uses_name(l, name) || r2_expr_uses_name(r, name)
    ECompare(operands, _, _) => r2_any_uses_name(operands, name)
    ENot(x, _) => r2_expr_uses_name(x, name)
    EIter(bound, coll, _) =>
      if bound == name {
        false
      } else {
        r2_expr_uses_name(coll, name)
      }
    EArray(items, _) => r2_any_uses_name(items, name)
    EIndex(base, args, _) =>
      r2_expr_uses_name(base, name) || r2_any_uses_name(args, name)
    EProperty(base, _, _) => r2_expr_uses_name(base, name)
    ETable(_, _) => false
    // A 追加:箭头参数在体内遮蔽;只有参数列表不含 name 时才看 body
    EArrow(params, body, _) =>
      if params.contains(name) {
        false
      } else {
        r2_expr_uses_name(body, name)
      }
  }
}

///|
fn r2_scope_with(scope : Map[String, Value], name : String, v : Value) -> Map[String, Value] {
  let s : Map[String, Value] = Map([])
  for k, vv in scope {
    s[k] = vv
  }
  s[name] = v
  s
}

// ======================= 诊断位置映射 =======================

///|
/// 把子表达式解析/求值得到的诊断映射回 cell 源文位置,并加上"第几行、哪一列"前缀。
fn r2_map_diag(
  ctx : Ctx,
  d : Diagnostic,
  base_line : Int32,
  base_col : Int32,
  prefix : String,
  hint_extra : String,
) -> Diagnostic {
  let line = base_line + d.line - 1
  let col_start = if d.line == 1 {
    base_col + d.col_start - 1
  } else {
    d.col_start
  }
  let width = if d.col_end > d.col_start { d.col_end - d.col_start } else { 1 }
  let hint = if hint_extra == "" {
    d.hint
  } else if d.hint == "" {
    hint_extra
  } else {
    "\{d.hint}; \{hint_extra}"
  }
  {
    code: d.code,
    cell: ctx.cell,
    line,
    col_start,
    col_end: col_start + width,
    message: prefix + d.message,
    hint,
  }
}

///|
/// 仅给诊断加前缀(保留原 line/col)。用于 scatter 公式模式:其 AST 由 A 从 cell 源文
/// 直接解析,错误 span 已是 cell 绝对位置,不能再次偏移。
fn r2_prefix_diag(d : Diagnostic, prefix : String, hint_extra : String) -> Diagnostic {
  let hint = if hint_extra == "" {
    d.hint
  } else if d.hint == "" {
    hint_extra
  } else {
    "\{d.hint}; \{hint_extra}"
  }
  {
    code: d.code,
    cell: d.cell,
    line: d.line,
    col_start: d.col_start,
    col_end: d.col_end,
    message: prefix + d.message,
    hint,
  }
}

///|
/// 表格诊断:前缀为 "表格第 r 行(域=key)、列「name」: "。
fn r2_table_row_prefix(row_no : Int32, domain_name : String, key : String, col_name : String) -> String {
  "表格第 \{row_no + 1} 行(\{domain_name}=\{key})、列「\{col_name}」: "
}

// ======================= 定义域解析 =======================

///|
priv struct R2DomainSpec {
  name : String
  collection : String
  coll_col : Int32 // 集合在 domain_text 中的 1 起码点列号
}

///|
/// 解析 `变量 in 集合`。in 必须是顶层完整词(前后为空白),括号/方括号/花括号内不算。
/// 返回 Err(消息) 时由调用方包装成 syntax 诊断。
fn r2_parse_domain_text(text : String) -> Result[R2DomainSpec, String] {
  let raw = text
  let n = raw.length()
  // 找首尾非空白
  let mut start = 0
  while start < n && raw[start].to_int() <= 0x20 {
    start += 1
  }
  let mut end = n
  while end > start && raw[end - 1].to_int() <= 0x20 {
    end -= 1
  }
  if start >= end {
    return Err("table 首行定义域不能为空,应写成 `变量 in 范围/数组/迭代器`")
  }
  let mut depth = 0
  let mut sep : Int = -1
  let mut i = start
  while i < end {
    let u = raw[i].to_int()
    if u == 0x5B || u == 0x28 || u == 0x7B {
      depth += 1
    } else if u == 0x5D || u == 0x29 || u == 0x7D {
      if depth > 0 {
        depth -= 1
      }
    } else if depth == 0 && u == 0x69 && i + 2 < end &&
      raw[i + 1].to_int() == 0x6E &&
      (i == start || raw[i - 1].to_int() <= 0x20) &&
      raw[i + 2].to_int() <= 0x20 {
      sep = i
      break
    }
    i += 1
  }
  if sep < 0 {
    return Err(
      "table 首行必须写成 `变量 in 范围/数组/迭代器`,例如 `n in 1..12` 或 `t in {0.1,0.2,0.5}`",
    )
  }
  let name = r2_trim(raw[start:sep].to_owned())
  if !r2_is_ident(name) {
    return Err("table 首行 in 左侧必须是合法变量名,得到「\{name}」")
  }
  let mut cstart = sep + 2
  while cstart < end && raw[cstart].to_int() <= 0x20 {
    cstart += 1
  }
  let mut cend = end
  while cend > cstart && raw[cend - 1].to_int() <= 0x20 {
    cend -= 1
  }
  if cstart >= cend {
    return Err("in 右侧缺少集合(范围、数组、迭代器或表格)")
  }
  let collection = raw[cstart:cend].to_owned()
  Ok({
    name,
    collection,
    coll_col: r2_cp_len_prefix(raw, cstart) + 1,
  })
}

// ======================= 集合 → 行 =======================

///|
/// 值序列 → 行:value 文本为键;重复键追加 #位置(1 起)区分,但绑定原值。
fn r2_rows_from_values(
  ctx : Ctx,
  vals : Array[Value],
  span : Span,
  what : String,
) -> Result[Array[R2Row], Diagnostic] {
  let rows : Array[R2Row] = []
  let n = vals.length()
  for i in 0..<n {
    match vals[i] {
      VMissing =>
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{what}第 \{i + 1} 项是缺测 _,不能作为行值",
            "显式缺测不是可迭代值;请改用具体数值或先筛选掉缺测项",
          ),
        )
      v => {
        let base = r2_value_key_text(v)
        let mut dup = 0
        for j in 0..<n {
          if r2_value_key_text(vals[j]) == base {
            dup += 1
          }
        }
        let key = if dup > 1 {
          base + "#" + (i + 1).to_string()
        } else {
          base
        }
        rows.push({
          key,
          value: v,
          position: i,
          row_index: -1,
          table: None,
        })
      }
    }
  }
  Ok(rows)
}

///|
/// 数组/序列表的键:优先用原 keys(保持 B 的 row_keys);缺失/空时按值+位置兜底。
fn r2_rows_from_list(
  data : Array[Value],
  keys : Array[String],
  span : Span,
  ctx : Ctx,
  what : String,
) -> Result[Array[R2Row], Diagnostic] {
  let rows : Array[R2Row] = []
  let n = data.length()
  let use_keys = keys.length() == n
  for i in 0..<n {
    match data[i] {
      VMissing =>
        return Err(
          ctx_diag(
            ctx,
            "domain",
            span,
            "\{what}第 \{i + 1} 项是缺测 _,不能作为行值",
            "显式缺测不是可迭代值;请改用具体数值或先筛选掉缺测项",
          ),
        )
      v => {
        let k0 = if use_keys { keys[i] } else { "" }
        let key = if k0 != "" {
          k0
        } else {
          let base = r2_value_key_text(v)
          let mut dup = 0
          for j in 0..<n {
            if r2_value_key_text(data[j]) == base {
              dup += 1
            }
          }
          if dup > 1 {
            base + "@" + (i + 1).to_string()
          } else if base == "" {
            "row" + (i + 1).to_string()
          } else {
            base
          }
        }
        rows.push({
          key,
          value: v,
          position: i,
          row_index: i,
          table: None,
        })
      }
    }
  }
  Ok(rows)
}

///|
/// 任意集合值 → 行。表格按行键 + 定义域列值;数组/迭代器按各自键;序列按位置。
fn r2_rows_from_collection(
  ctx : Ctx,
  v : Value,
  span : Span,
  what : String,
) -> Result[Array[R2Row], Diagnostic] {
  match v {
    VIter(it) => {
      let rows : Array[R2Row] = []
      for i, item in it.items {
        match item.value {
          VMissing =>
            return Err(
              ctx_diag(
                ctx,
                "domain",
                span,
                "\{what}第 \{i + 1} 项(行键 \{item.key})是缺测 _,不能作为行值",
                "显式缺测不是可迭代值;请改用具体数值或先筛选掉缺测项",
              ),
            )
          vv => {
            let key = if item.key != "" {
              item.key
            } else {
              let base = r2_value_key_text(vv)
              if base == "" {
                "row" + (i + 1).to_string()
              } else {
                base
              }
            }
            rows.push({
              key,
              value: vv,
              position: item.position,
              row_index: -1,
              table: None,
            })
          }
        }
      }
      Ok(rows)
    }
    VArray(a) => r2_rows_from_list(a.data, a.row_keys, span, ctx, what)
    VSeq(items) => r2_rows_from_list(items, [], span, ctx, what)
    VTable(t) => {
      if t.columns.length() == 0 {
        return Err(
          ctx_diag(
            ctx,
            "params",
            span,
            "\{what}引用的表格没有任何列,无法作为选集",
            "table 至少包含定义域列",
          ),
        )
      }
      let domain_col = t.columns[0]
      let rows : Array[R2Row] = []
      for i, key in t.row_keys {
        let val = if i < domain_col.cells.length() {
          match domain_col.cells[i].value {
            Some(x) => x
            None =>
              return Err(
                ctx_diag(
                  ctx,
                  "domain",
                  span,
                  "\{what}引用的表格第 \{i + 1} 行(行键 \{key})定义域值缺测",
                  "定义域值缺测无法驱动公式;请检查 table 首行集合",
                ),
              )
          }
        } else {
          VInt((i + 1).to_int64())
        }
        rows.push({
          key,
          value: val,
          position: i,
          row_index: i,
          table: Some(t),
        })
      }
      Ok(rows)
    }
    VMissing =>
      Err(
        ctx_diag(
          ctx,
          "domain",
          span,
          "\{what}是缺测 _,不能作为定义域或选集",
          "请提供范围、数组、迭代器或表格",
        ),
      )
    other =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what}必须是范围、数组、迭代器或表格,得到 \{value_kind(other)}",
          "例如 `n in 1..12`、`t in {0.1,0.2,0.5}`、`n in (1..12)[i -> x[i] < 100]`",
        ),
      )
  }
}

///|
/// 求集合表达式的行。
/// 注意:每个范围/数组/迭代器行只在此处消费一次;列只按键取值,不重新遍历集合。
fn r2_collect_rows(
  ctx : Ctx,
  expr : Expr,
  scope : Map[String, Value],
  what : String,
) -> Result[Array[R2Row], Diagnostic] {
  let core = strip_group(expr)
  match core {
    ERange(l, r, st, rsp) =>
      match expand_range(ctx, l, r, st, rsp, scope) {
        Err(d) => Err(d)
        Ok(idxs) => {
          let rows : Array[R2Row] = []
          for i, v in idxs {
            rows.push({
              key: v.to_string(),
              value: VInt(v),
              position: i,
              row_index: -1,
              table: None,
            })
          }
          Ok(rows)
        }
      }
    EArray(items, _) => {
      // 开发期兼容:B 的 r2_eval_array 尚未接入时也能处理 `{0.1,0.2,0.5}` 这类标量元素集合。
      // B 接入后,在 r2_rows_from_values 里仍按相同键规则生成;数组 row_keys 由 B 的
      // row_keys 对齐路径(VArray)负责,不在这里伪装 B 语义。
      let vals : Array[Value] = []
      for it in items {
        match eval_expr(ctx, it, scope) {
          Err(d) => return Err(d)
          Ok(v) => vals.push(v)
        }
      }
      r2_rows_from_values(ctx, vals, span_of(core), what)
    }
    _ =>
      match eval_expr(ctx, core, scope) {
        Err(d) => Err(d)
        Ok(v) => r2_rows_from_collection(ctx, v, span_of(core), what)
      }
  }
}

// ======================= 表格求值 =======================

///|
/// 构造一个全缺测的单元格。
fn r2_missing_cell(reason : String) -> TableCell {
  { state: DSMissing, value: None, reason }
}

///|
/// 把一个列向量按行键对齐到 rows;短列/按原键筛掉的空位保持缺测;零交集报错。
fn r2_align_vector_by_keys(
  ctx : Ctx,
  values : Array[Value],
  keys : Array[String],
  rows : Array[R2Row],
  line : Int32,
  col_start : Int32,
  col_name : String,
  source_text : String,
  what : String,
) -> Result[Array[TableCell], Diagnostic] {
  let out : Array[TableCell] = []
  for _r in rows {
    out.push(r2_missing_cell("按原行键缺位(列向量没有该键或短列尾)"))
  }
  let mut matched = 0
  let n = values.length()
  for i in 0..<n {
    let key = if i < keys.length() {
      keys[i]
    } else {
      (i + 1).to_string()
    }
    let mut found = -1
    for j, row in rows {
      if row.key == key {
        found = j
        break
      }
    }
    if found >= 0 {
      // 同一个键出现多次时保留首个(稳定行键应唯一)
      if out[found].state is DSMissing &&
        !(out[found].reason == "按原行键缺位(列向量没有该键或短列尾)") {
        matched += 1
        continue
      }
      if !(out[found].reason == "按原行键缺位(列向量没有该键或短列尾)") {
        matched += 1
        continue
      }
      matched += 1
      match values[i] {
        VMissing =>
          out[found] = {
            state: DSMissing,
            value: None,
            reason: "缺测(_ 或列向量缺位)",
          }
        v =>
          out[found] = { state: DSValid, value: Some(v), reason: "" }
      }
    }
  }
  if n > 0 && matched == 0 {
    let shown = if n > 3 {
      keys[0:3].join(", ") + " …"
    } else if keys.length() == n {
      keys.join(", ")
    } else {
      "位置 1.." + n.to_string()
    }
    return Err(
      {
        code: "params",
        cell: ctx.cell,
        line,
        col_start,
        col_end: col_start + source_text.length(),
        message: "独立遍历无法对齐:列「\{col_name}」\{what}得到 \{n} 个值(行键 \{shown}),与表格行键无交集",
        hint: "请让该列引用定义域变量,或使用与表格一致的行键来源(范围/数组/筛选结果);表格不会按位置压缩拼接",
      },
    )
  }
  Ok(out)
}

///|
/// 列向量(VMissing / VArray / VIter / VSeq)或标量 → 表格单元格数组。
fn r2_eval_column_values(
  ctx : Ctx,
  expr : Expr,
  scope : Map[String, Value],
  rows : Array[R2Row],
  domain_name : String,
  line : Int32,
  col_start : Int32,
  col_name : String,
  source_text : String,
) -> Result[Array[TableCell], Diagnostic] {
  let uses_domain = r2_expr_uses_name(expr, domain_name)
  if uses_domain {
    let cells : Array[TableCell] = []
    for ri, row in rows {
      let sc = r2_scope_with(scope, domain_name, row.value)
      match eval_expr(ctx, expr, sc) {
        Err(d) =>
          return Err(
            r2_map_diag(
              ctx,
              d,
              line,
              col_start,
              "表格第 \{ri + 1} 行(\{domain_name}=\{row.key})、列「\{col_name}」: ",
              "行键 \{row.key};列源文 \{source_text}",
            ),
          )
        Ok(v) =>
          match v {
            VMissing =>
              cells.push({
                state: DSMissing,
                value: None,
                reason: "缺测(_)",
              })
            VInt(_) | VReal(_) | VMeasure(_) | VBool(_) =>
              cells.push({ state: DSValid, value: Some(v), reason: "" })
            other =>
              return Err(
                {
                  code: "params",
                  cell: ctx.cell,
                  line,
                  col_start,
                  col_end: col_start + source_text.length(),
                  message: "表格第 \{ri + 1} 行(\{domain_name}=\{row.key})、列「\{col_name}」必须得到单个可打印值,得到 \{value_kind(other)}",
                  hint: "列表达式不能返回数组/表格/公式;若要放列向量,请写不依赖域变量的整体表达式",
                },
              )
          }
      }
    }
    return Ok(cells)
  }
  // 整体求值一次(不依赖定义域变量)
  match eval_expr(ctx, expr, scope) {
    Err(d) =>
      Err(
        r2_map_diag(
          ctx,
          d,
          line,
          col_start,
          "表格列「\{col_name}」: ",
          "列源文 \{source_text}",
        ),
      )
    Ok(v) =>
      match v {
        VMissing => {
          let cells : Array[TableCell] = []
          for _r in rows {
            cells.push({
              state: DSMissing,
              value: None,
              reason: "缺测(_)",
            })
          }
          Ok(cells)
        }
        VInt(_) | VReal(_) | VMeasure(_) | VBool(_) => {
          let cells : Array[TableCell] = []
          for _r in rows {
            cells.push({ state: DSValid, value: Some(v), reason: "" })
          }
          Ok(cells)
        }
        VArray(a) =>
          r2_align_vector_by_keys(
            ctx,
            a.data,
            a.row_keys,
            rows,
            line,
            col_start,
            col_name,
            source_text,
            "列向量",
          )
        VIter(it) => {
          let vals : Array[Value] = []
          let keys : Array[String] = []
          for item in it.items {
            vals.push(item.value)
            keys.push(item.key)
          }
          r2_align_vector_by_keys(
            ctx,
            vals,
            keys,
            rows,
            line,
            col_start,
            col_name,
            source_text,
            "迭代器",
          )
        }
        VSeq(items) => {
          let cells : Array[TableCell] = []
          for i, _r in rows {
            if i < items.length() {
              match items[i] {
                VMissing =>
                  cells.push({
                    state: DSMissing,
                    value: None,
                    reason: "缺测(_)",
                  })
                vv =>
                  cells.push({ state: DSValid, value: Some(vv), reason: "" })
              }
            } else {
              cells.push(r2_missing_cell("短列尾(序列按位置对齐,后面没有值)"))
            }
          }
          Ok(cells)
        }
        VTable(_) | VChart(_) | VFormula(_) | VSolution(_) | VVar(_) | VArray(_) |
        VRef(_) => {
          let _ = ()
          Err(
            {
              code: "params",
              cell: ctx.cell,
              line,
              col_start,
              col_end: col_start + source_text.length(),
              message: "列「\{col_name}」必须得到单个可打印值或列向量,得到 \{value_kind(v)}",
              hint: "列表达式不能返回表格/公式/求解结果;数组/迭代器会按行键对齐,标量会广播",
            },
          )
        }
      }
  }
}

///|
/// 求约束:返回每行是否允许显示(空数组=没有约束)。约束必须返回 Bool。
fn r2_eval_constraint(
  ctx : Ctx,
  cexpr : Expr,
  ctext : String,
  scope : Map[String, Value],
  rows : Array[R2Row],
  domain_name : String,
  line : Int32,
  col_start : Int32,
  col_name : String,
) -> Result[Array[Bool], Diagnostic] {
  let out : Array[Bool] = []
  let uses_domain = r2_expr_uses_name(cexpr, domain_name)
  if !uses_domain {
    match eval_expr(ctx, cexpr, scope) {
      Err(d) =>
        return Err(
          r2_map_diag(
            ctx,
            d,
            line,
            col_start,
            "表格列「\{col_name}」的约束: ",
            "约束源文 \{ctext}",
          ),
        )
      Ok(VBool(b)) => {
        for _r in rows {
          out.push(b)
        }
        return Ok(out)
      }
      Ok(other) =>
        return Err(
          {
            code: "params",
            cell: ctx.cell,
            line,
            col_start,
            col_end: col_start + ctext.length(),
            message: "列「\{col_name}」的约束必须返回 true 或 false,得到 \{value_kind(other)}",
            hint: "约束是不带 if 的布尔表达式,例如 `x[n] < 100`;不能是数值/测量/数组",
          },
        )
    }
  }
  for i, row in rows {
    let sc = r2_scope_with(scope, domain_name, row.value)
    match eval_expr(ctx, cexpr, sc) {
      Err(d) =>
        return Err(
          r2_map_diag(
            ctx,
            d,
            line,
            col_start,
            "表格第 \{i + 1} 行(\{domain_name}=\{row.key})、列「\{col_name}」的约束: ",
            "行键 \{row.key};约束源文 \{ctext}",
          ),
        )
      Ok(VBool(b)) => out.push(b)
      Ok(other) =>
        return Err(
          {
            code: "params",
            cell: ctx.cell,
            line,
            col_start,
            col_end: col_start + ctext.length(),
            message: "表格第 \{i + 1} 行(\{domain_name}=\{row.key})、列「\{col_name}」的约束必须返回 true 或 false,得到 \{value_kind(other)}",
            hint: "约束是不带 if 的布尔表达式,例如 `x[n] < 100`;不能是数值/测量/数组",
          },
        )
    }
  }
  Ok(out)
}

///|
/// 默认对齐:全部数值/测量 → right;全部布尔 → center;其余 → left(没有有效值按 right)。
fn r2_auto_align(cells : Array[TableCell]) -> String {
  let mut seen = 0
  let mut all_num = true
  let mut all_bool = true
  for cell in cells {
    match cell.value {
      Some(v) => {
        seen += 1
        if !r2_is_numeric(v) {
          all_num = false
        }
        if !(v is VBool(_)) {
          all_bool = false
        }
      }
      None => ()
    }
  }
  if seen == 0 {
    "right"
  } else if all_num {
    "right"
  } else if all_bool {
    "center"
  } else {
    "left"
  }
}

///|
/// 从列单元格取显示单位:首个带单位的值;无单位 → ""。
fn r2_column_unit(cells : Array[TableCell]) -> String {
  for cell in cells {
    match cell.value {
      Some(VMeasure(m)) => {
        let (_c, _s, u) = m_display(m)
        if u != "" {
          return u
        }
      }
      _ => ()
    }
  }
  ""
}

///|
/// 表格求值入口(由 A 的 ETable 调用)。
fn r2_eval_table(
  ctx : Ctx,
  node : TableNode,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  // ---- 1. 首行定义域 ----
  let mut spec : R2DomainSpec = { name: "", collection: "", coll_col: 1 }
  match r2_parse_domain_text(node.domain_text) {
    Ok(s) => spec = s
    Err(msg) => {
      let dt = r2_trim(node.domain_text)
      if r2_is_ident(dt) {
        // 兼容:首行直接写已定义的迭代器变量(`it = n in 1..12` 后 `table[it …]`)。
        // 与 `n in it` 等价:迭代器自身的绑定名作为定义域变量,行键取 item.key。
        match parse_expr_source(ctx.cell, dt) {
          Err(d) =>
            return Err(
              r2_map_diag(
                ctx,
                d,
                node.domain_line,
                1,
                "table 首行定义域: ",
                "",
              ),
            )
          Ok(ve) =>
            match eval_expr(ctx, ve, scope) {
              Ok(VIter(it)) => {
                spec = { name: it.name, collection: dt, coll_col: 1 }
              }
              Ok(other) =>
                return Err(
                  {
                    code: "params",
                    cell: ctx.cell,
                    line: node.domain_line,
                    col_start: 1,
                    col_end: dt.length() + 1,
                    message: "table 首行「\{dt}」不是已定义的迭代器(得到 \{value_kind(other)})",
                    hint: "首行写成 `n in 1..12`、`n in it`,或先 `it = n in 1..12` 再写 `table[it …]`",
                  },
                )
              Err(d) =>
                return Err(
                  r2_map_diag(
                    ctx,
                    d,
                    node.domain_line,
                    1,
                    "table 首行定义域: ",
                    "",
                  ),
                )
            }
        }
      } else {
        return Err(
          {
            code: "syntax",
            cell: ctx.cell,
            line: node.domain_line,
            col_start: 1,
            col_end: if node.domain_text.length() + 1 > 2 {
              node.domain_text.length() + 1
            } else {
              2
            },
            message: "table 首行定义域无效:\{msg}",
            hint: "首行示例:`n in 1..12`、`t in {0.1,0.2,0.5}`、`n in it` 或 `it`(it 为已定义迭代器)",
          },
        )
      }
    }
  }
  let coll_expr = match parse_expr_source(ctx.cell, spec.collection) {
    Err(d) =>
      return Err(
        r2_map_diag(
          ctx,
          d,
          node.domain_line,
          spec.coll_col,
          "table 首行定义域(\{spec.name} in ...): ",
          "",
        ),
      )
    Ok(e) => e
  }
  let rows = match r2_collect_rows(ctx, coll_expr, scope, "table 定义域") {
    Err(d) =>
      return Err(
        r2_map_diag(
          ctx,
          d,
          node.domain_line,
          spec.coll_col,
          "table 首行定义域(\{spec.name} in ...): ",
          "定义域源文 \{spec.collection}",
        ),
      )
    Ok(rs) => rs
  }
  let domain_name = spec.name
  // ---- 2. 定义域列 ----
  let domain_cells : Array[TableCell] = []
  for row in rows {
    domain_cells.push({ state: DSValid, value: Some(row.value), reason: "" })
  }
  let domain_col : TableColumn = {
    key: domain_name,
    name: domain_name,
    source: domain_name,
    constraint: "",
    unit: r2_column_unit(domain_cells),
    hidden: false,
    cells: domain_cells,
    title: "",
    format: "auto",
    align: r2_auto_align(domain_cells),
  }
  let columns : Array[TableColumn] = [domain_col]
  let used_keys : Array[String] = [domain_name]
  // ---- 3. 逐列求值 ----
  for ci, cnode in node.columns {
    let raw_name = r2_trim(cnode.source)
    let mut key = if r2_trim(cnode.key) != "" {
      r2_trim(cnode.key)
    } else {
      "c" + (ci + 1).to_string()
    }
    if r2_contains_str(used_keys, key) {
      let mut suffix = 2
      while r2_contains_str(used_keys, key + "_" + suffix.to_string()) {
        suffix += 1
      }
      key = key + "_" + suffix.to_string()
    }
    used_keys.push(key)
    let col_name = if raw_name != "" {
      raw_name
    } else {
      key
    }
    if raw_name == "" {
      return Err(
        {
          code: "syntax",
          cell: ctx.cell,
          line: cnode.line,
          col_start: cnode.col_start,
          col_end: cnode.col_start + 1,
          message: "第 \{ci + 1} 个输入列(\{key})缺少表达式",
          hint: "每条输入行先写表达式,再可跟 `, 约束`",
        },
      )
    }
    let cexpr = match parse_expr_source(ctx.cell, raw_name) {
      Err(d) =>
        return Err(
          r2_map_diag(
            ctx,
            d,
            cnode.line,
            cnode.col_start,
            "表格列「\{col_name}」: ",
            "",
          ),
        )
      Ok(e) => e
    }
    // ---- 3a. 值 ----
    let cells = match r2_eval_column_values(
      ctx,
      cexpr,
      scope,
      rows,
      domain_name,
      cnode.line,
      cnode.col_start,
      col_name,
      raw_name,
    ) {
      Err(d) => return Err(d)
      Ok(cs) => cs
    }
    // ---- 3b. 约束 ----
    let constraint_text = match cnode.constraint {
      Some(c) => r2_trim(c)
      None => ""
    }
    if constraint_text != "" {
      let cexpr2 = match parse_expr_source(ctx.cell, constraint_text) {
        Err(d) =>
          return Err(
            r2_map_diag(
              ctx,
              d,
              cnode.line,
              cnode.col_start,
              "表格列「\{col_name}」的约束: ",
              "",
            ),
          )
        Ok(e) => e
      }
      let allowed = match r2_eval_constraint(
        ctx,
        cexpr2,
        constraint_text,
        scope,
        rows,
        domain_name,
        cnode.line,
        cnode.col_start,
        col_name,
      ) {
        Err(d) => return Err(d)
        Ok(a) => a
      }
      for i in 0..<cells.length() {
        let cell = cells[i]
        let ok = i < allowed.length() && allowed[i]
        if !ok {
          match cell.value {
            Some(v) =>
              cells[i] = {
                state: DSUnselected,
                value: Some(v),
                reason: "未满足约束: " + constraint_text,
              }
            None => () // 缺测仍然是缺测,不因约束 false 变成"有值未选中"
          }
        }
      }
    }
    columns.push({
      key,
      name: col_name,
      source: raw_name,
      constraint: constraint_text,
      unit: r2_column_unit(cells),
      hidden: false,
      cells,
      title: "",
      format: "auto",
      align: r2_auto_align(cells),
    })
  }
  // ---- 4. 组装 TableData ----
  let row_keys : Array[String] = []
  for row in rows {
    row_keys.push(row.key)
  }
  let data : TableData = {
    domain_name,
    columns,
    row_keys,
    source: node.raw,
    title: "",
  }
  Ok(VTable(data))
}

// ======================= 散点图求值 =======================

///|
/// 从表达式/值中提取一个"坐标对"。返回 (x, y) 或错误对象。
fn r2_extract_pair(v : Value, span : Span, ctx : Ctx, idx : Int32) -> Result[(Value, Value), Diagnostic] {
  let items : Array[Value] = match v {
    VArray(a) => a.data
    VSeq(xs) => xs
    _ =>
      return Err(
        {
          code: "params",
          cell: ctx.cell,
          line: span.line,
          col_start: span.col_start,
          col_end: span.col_end,
          message: "scatter 手动模式的第 \{idx + 1} 个点必须是 {x,y} 坐标对,得到 \{value_kind(v)}",
          hint: "示例:scatter[{{1,2},{2,4},{3,9}}]",
        },
      )
  }
  if items.length() != 2 {
    return Err(
      {
        code: "params",
        cell: ctx.cell,
        line: span.line,
        col_start: span.col_start,
        col_end: span.col_end,
        message: "scatter 手动模式的第 \{idx + 1} 个点必须恰好有 2 个坐标,得到 \{items.length()} 个",
        hint: "每个点写成 {横坐标, 纵坐标},例如 {1,2}",
      },
    )
  }
  Ok((items[0], items[1]))
}

///|
/// 求手动坐标点列表。支持:
///   EArray 字面量/变量(元素为坐标对);元素也可为 EArray 字面量或 VArray/VSeq 坐标对。
fn r2_eval_manual_pairs(
  ctx : Ctx,
  arr_expr : Expr,
  scope : Map[String, Value],
) -> Result[Array[(Value, Value)], Diagnostic] {
  let core = strip_group(arr_expr)
  let span = span_of(core)
  let pairs : Array[(Value, Value)] = []
  match core {
    EArray(items, _) => {
      for i, item in items {
        let inner = strip_group(item)
        match inner {
          EArray(coords, _) => {
            if coords.length() != 2 {
              return Err(
                {
                  code: "params",
                  cell: ctx.cell,
                  line: span_of(inner).line,
                  col_start: span_of(inner).col_start,
                  col_end: span_of(inner).col_end,
                  message: "scatter 手动模式的第 \{i + 1} 个点必须恰好有 2 个坐标,得到 \{coords.length()} 个",
                  hint: "每个点写成 {横坐标, 纵坐标},例如 {1,2}",
                },
              )
            }
            let xs : Array[Value] = []
            for ce in coords {
              match eval_expr(ctx, ce, scope) {
                Err(d) => return Err(d)
                Ok(v) => xs.push(v)
              }
            }
            pairs.push((xs[0], xs[1]))
          }
          _ => {
            let v = match eval_expr(ctx, item, scope) {
              Err(d) => return Err(d)
              Ok(v) => v
            }
            match r2_extract_pair(v, span_of(inner), ctx, i) {
              Err(d) => return Err(d)
              Ok(p) => pairs.push(p)
            }
          }
        }
      }
      Ok(pairs)
    }
    _ => {
      let v = match eval_expr(ctx, core, scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      let data : Array[Value] = match v {
        VArray(a) => a.data
        VSeq(xs) => xs
        _ =>
          return Err(
            {
              code: "params",
              cell: ctx.cell,
              line: span.line,
              col_start: span.col_start,
              col_end: span.col_end,
              message: "scatter 的单参数形式需要坐标对数组,得到 \{value_kind(v)}",
              hint: "示例:scatter[{{1,2},{2,4},{3,9}}];公式模式写 scatter[x[n],y[n],n in 1..12]",
            },
          )
      }
      for i, item in data {
        match r2_extract_pair(item, span, ctx, i) {
          Err(d) => return Err(d)
          Ok(p) => pairs.push(p)
        }
      }
      Ok(pairs)
    }
  }
}

///|
/// 校验一个坐标轴的取值:只能是数值/测量(缺测在调用处先处理)。
fn r2_check_coord(
  ctx : Ctx,
  v : Value,
  span : Span,
  axis : String,
  row_desc : String,
) -> Result[Unit, Diagnostic] {
  if r2_is_numeric(v) {
    Ok(())
  } else {
    Err(
      {
        code: "params",
        cell: ctx.cell,
        line: span.line,
        col_start: span.col_start,
        col_end: span.col_end,
        message: "散点\{axis}坐标必须是数值或测量量(\{row_desc} 得到 \{value_kind(v)})",
        hint: "坐标可为整数、实数或带单位的测量量;布尔/数组/公式不能作坐标",
      },
    )
  }
}

///|
/// 轴范围聚合辅助。
priv struct R2Range {
  mut lo : Double
  mut hi : Double
  mut seen : Bool
}

///|
fn r2_range_new() -> R2Range {
  { lo: 0.0, hi: 0.0, seen: false }
}

///|
fn r2_range_add(r : R2Range, v : Double) -> Unit {
  if !r.seen {
    r.lo = v
    r.hi = v
    r.seen = true
  } else {
    if v < r.lo {
      r.lo = v
    }
    if v > r.hi {
      r.hi = v
    }
  }
}

///|
fn r2_range_min(r : R2Range) -> Double? {
  if r.seen {
    Some(r.lo)
  } else {
    None
  }
}

///|
fn r2_range_max(r : R2Range) -> Double? {
  if r.seen {
    Some(r.hi)
  } else {
    None
  }
}

///|
/// 构造手动散点图结果并做量纲/坐标校验。
fn r2_build_manual_chart(
  ctx : Ctx,
  pairs : Array[(Value, Value)],
  source_text : String,
) -> Result[Value, Diagnostic] {
  let points : Array[ChartPoint] = []
  let mut xdim : String? = None
  let mut ydim : String? = None
  let xr = r2_range_new()
  let yr = r2_range_new()
  let span : Span = { line: 1, col_start: 1, col_end: 1 }
  let x_factor = if pairs.length() > 0 { r2_unit_factor_of(pairs[0].0) } else { 1.0 }
  let y_factor = if pairs.length() > 0 { r2_unit_factor_of(pairs[0].1) } else { 1.0 }
  for i, pair in pairs {
    let (xv, yv) = pair
    let row_desc = "第 \{i + 1} 个点"
    if xv is VMissing || yv is VMissing {
      return Err(
        {
          code: "domain",
          cell: ctx.cell,
          line: 1,
          col_start: 1,
          col_end: 1,
          message: "scatter 手动模式\{row_desc}含缺测 _,坐标必须都有值",
          hint: "手动点请写具体数值;公式模式的缺测行会自动跳过并计数",
        },
      )
    }
    match r2_check_coord(ctx, xv, span, "横轴", row_desc) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    match r2_check_coord(ctx, yv, span, "纵轴", row_desc) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    let xd = match r2_dim_of(xv) {
      Some(k) => k
      None => ""
    }
    let yd = match r2_dim_of(yv) {
      Some(k) => k
      None => ""
    }
    match xdim {
      None => xdim = Some(xd)
      Some(k0) =>
        if k0 != xd {
          let u0 = match xr.seen { true => "首个点" ; false => "首个点" }
          let _ = u0
          let first_unit = r2_unit_of(xv)
          let _ = first_unit
          return Err(
            {
              code: "dimension",
              cell: ctx.cell,
              line: 1,
              col_start: 1,
              col_end: 1,
              message: "散点横轴量纲不一致:第 \{i + 1} 个点({row_desc})的量纲 \{r2_dim_label(xd)} 与首个点 \{r2_dim_label(k0)} 不兼容",
              hint: "同一坐标轴上的所有点必须可换算到同一量纲;横纵两轴可以不同量纲",
            },
          )
        }
    }
    match ydim {
      None => ydim = Some(yd)
      Some(k0) =>
        if k0 != yd {
          return Err(
            {
              code: "dimension",
              cell: ctx.cell,
              line: 1,
              col_start: 1,
              col_end: 1,
              message: "散点纵轴量纲不一致:第 \{i + 1} 个点({row_desc})的量纲 \{r2_dim_label(yd)} 与首个点 \{r2_dim_label(k0)} 不兼容",
              hint: "同一坐标轴上的所有点必须可换算到同一量纲;横纵两轴可以不同量纲",
            },
          )
        }
    }
    r2_range_add(xr, r2_axis_value(xv, x_factor))
    r2_range_add(yr, r2_axis_value(yv, y_factor))
    points.push({
      key: "p" + (i + 1).to_string(),
      x: xv,
      y: yv,
      source: "manual",
    })
  }
  let x_unit = if points.length() > 0 { r2_unit_of(points[0].x) } else { "" }
  let y_unit = if points.length() > 0 { r2_unit_of(points[0].y) } else { "" }
  Ok(
    VChart({
      mode: "manual",
      title: "",
      x_label: "x",
      y_label: "y",
      points,
      skipped_count: 0,
      skipped_reason: "",
      x_unit,
      y_unit,
      x_expr: "",
      y_expr: "",
      selection: "",
      source: source_text,
      skipped: [],
      x_min: r2_range_min(xr),
      x_max: r2_range_max(xr),
      y_min: r2_range_min(yr),
      y_max: r2_range_max(yr),
      chart_kind: "scatter",
      x_param: "",
      domain_lo: None,
      domain_hi: None,
      domain_unit: "",
      domain_text: "",
      can_curve: false,
      curve_reason: "手动点集没有参数域,不能叠加连续函数",
      curves: [],
      auto_x_min: None,
      auto_x_max: None,
      auto_y_min: None,
      auto_y_max: None,
      sampled_window_lo: None,
      sampled_window_hi: None,
    }),
  )
}

///|
fn r2_dim_label(k : String) -> String {
  if k == "" {
    "无量纲"
  } else {
    k
  }
}

///|
/// 公式模式散点:按同一行键成对求值横/纵表达式;缺测跳过并计数;真实错误带行定位。
fn r2_eval_formula_scatter(
  ctx : Ctx,
  xexpr : Expr,
  yexpr : Expr,
  selexpr : Expr,
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  let sspan = span_of(selexpr)
  // ---- 1. 选集 ----
  let mut var_name = ""
  let mut rows : Array[R2Row] = []
  match strip_group(selexpr) {
    EIter(name, coll, _) => {
      if !r2_is_ident(name) {
        return Err(
          {
            code: "syntax",
            cell: ctx.cell,
            line: sspan.line,
            col_start: sspan.col_start,
            col_end: sspan.col_end,
            message: "scatter 选集的迭代变量名不合法:「\{name}」",
            hint: "示例:scatter[x[n],y[n],n in 1..12]",
          },
        )
      }
      var_name = name
      let coll_expr = strip_group(coll)
      rows = match r2_collect_rows(ctx, coll_expr, scope, "scatter 选集") {
        Err(d) => return Err(d)
        Ok(rs) => rs
      }
    }
    EVar(vn, _) => {
      let v = match eval_expr(ctx, strip_group(selexpr), scope) {
        Err(d) => return Err(d)
        Ok(v) => v
      }
      match v {
        VIter(it) => {
          var_name = it.name
          rows = match r2_rows_from_collection(ctx, v, sspan, "scatter 选集") {
            Err(d) => return Err(d)
            Ok(rs) => rs
          }
        }
        _ =>
          return Err(
            {
              code: "params",
              cell: ctx.cell,
              line: sspan.line,
              col_start: sspan.col_start,
              col_end: sspan.col_end,
              message: "scatter 的选集必须写成 `变量 in 集合`(如 `n in 1..12`)或已定义的迭代器,得到 \{value_kind(v)}",
              hint: "示例:scatter[x[n],y[n],n in 1..12];it = n in 1..12 后也可写 scatter[x[n],y[n],it]",
            },
          )
      }
    }
    other => {
      let _ = other
      return Err(
        {
          code: "params",
          cell: ctx.cell,
          line: sspan.line,
          col_start: sspan.col_start,
          col_end: sspan.col_end,
          message: "scatter 的选集必须写成 `变量 in 集合`,例如 `n in 1..12`、`n in (1..12)[i -> x[i] < 100]`、`t in {0,1,2,3}`",
          hint: "选集支持范围、数组、迭代器、筛选结果或表格(t = table[...] 后写 n in t)",
        },
      )
    }
  }
  if var_name == "" {
    return Err(
      {
        code: "params",
        cell: ctx.cell,
        line: sspan.line,
        col_start: sspan.col_start,
        col_end: sspan.col_end,
        message: "scatter 选集缺少迭代变量名",
        hint: "示例:`n in 1..12`",
      },
    )
  }
  // ---- 2. 逐行成对求值 ----
  let points : Array[ChartPoint] = []
  let skipped : Array[String] = []
  let xr = r2_range_new()
  let yr = r2_range_new()
  let mut xdim : String? = None
  let mut ydim : String? = None
  let mut x_factor = 1.0
  let mut y_factor = 1.0
  let mut factor_set = false
  let xtext = r2_expr_text(xexpr)
  let ytext = r2_expr_text(yexpr)
  let xnorm = r2_norm_ws(xtext)
  let ynorm = r2_norm_ws(ytext)
  for i, row in rows {
    let row_desc = "\{var_name}=\{row.key}"
    let sc = r2_scope_with(scope, var_name, row.value)
    // 表格数据源:按列源文匹配,该行任一所用列为缺测/未选中则跳过(隐藏列仍可参与计算)
    let table_skip_reasons : Array[String] = []
    match row.table {
      Some(t) => {
        if row.row_index >= 0 {
          for col in t.columns {
            let cs = r2_norm_ws(col.source)
            let is_x = cs == xnorm || r2_norm_ws("(" + col.source + ")") == xnorm
            let is_y = cs == ynorm || r2_norm_ws("(" + col.source + ")") == ynorm
            if is_x || is_y {
              let axis = if is_x && is_y {
                "x/y"
              } else if is_x {
                "x"
              } else {
                "y"
              }
              let c = if row.row_index < col.cells.length() {
                col.cells[row.row_index]
              } else {
                r2_missing_cell("表格该行缺位")
              }
              match c.state {
                DSMissing =>
                  table_skip_reasons.push(
                    "\{row_desc}:表格列「\{col.name}」缺测(\{axis})",
                  )
                DSUnselected => {
                  let why = if c.reason != "" { c.reason } else { "约束不满足" }
                  table_skip_reasons.push(
                    "\{row_desc}:表格列「\{col.name}」未选中(\{why})",
                  )
                }
                _ => ()
              }
            }
          }
        }
      }
      None => ()
    }
    if table_skip_reasons.length() > 0 {
      skipped.push(table_skip_reasons.join("；"))
      continue
    }
    // 横轴表达式
    let xv = match eval_expr(ctx, xexpr, sc) {
      Err(d) =>
        return Err(
          r2_prefix_diag(
            d,
            "散点第 \{i + 1} 个数据点(\{row_desc})横轴: ",
            "行键 \{row.key};选集 \{r2_expr_text(selexpr)}",
          ),
        )
      Ok(v) => v
    }
    // 纵轴表达式
    let yv = match eval_expr(ctx, yexpr, sc) {
      Err(d) =>
        return Err(
          r2_prefix_diag(
            d,
            "散点第 \{i + 1} 个数据点(\{row_desc})纵轴: ",
            "行键 \{row.key};选集 \{r2_expr_text(selexpr)}",
          ),
        )
      Ok(v) => v
    }
    // 缺测:任一侧缺测 → 跳过该点(同一行键的另侧也一起跳过,绝不重新配对)
    let xmiss = xv is VMissing
    let ymiss = yv is VMissing
    if xmiss || ymiss {
      if xmiss && ymiss {
        skipped.push("\{row_desc}:x、y 均缺测")
      } else if xmiss {
        skipped.push("\{row_desc}:x 缺测")
      } else {
        skipped.push("\{row_desc}:y 缺测")
      }
      continue
    }
    match r2_check_coord(ctx, xv, span_of(xexpr), "横轴", row_desc) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    match r2_check_coord(ctx, yv, span_of(yexpr), "纵轴", row_desc) {
      Err(d) => return Err(d)
      Ok(_) => ()
    }
    let xd = match r2_dim_of(xv) {
      Some(k) => k
      None => ""
    }
    let yd = match r2_dim_of(yv) {
      Some(k) => k
      None => ""
    }
    match xdim {
      None => xdim = Some(xd)
      Some(k0) =>
        if k0 != xd {
          return Err(
            {
              code: "dimension",
              cell: ctx.cell,
              line: span_of(xexpr).line,
              col_start: span_of(xexpr).col_start,
              col_end: span_of(xexpr).col_end,
              message: "散点横轴量纲不一致:第 \{i + 1} 个数据点(\{row_desc})量纲为 \{r2_dim_label(xd)},首个有效点为 \{r2_dim_label(k0)}",
              hint: "同一轴上的表达式在每一行必须得到同一量纲;横纵两轴可以不同量纲",
            },
          )
        }
    }
    match ydim {
      None => ydim = Some(yd)
      Some(k0) =>
        if k0 != yd {
          return Err(
            {
              code: "dimension",
              cell: ctx.cell,
              line: span_of(yexpr).line,
              col_start: span_of(yexpr).col_start,
              col_end: span_of(yexpr).col_end,
              message: "散点纵轴量纲不一致:第 \{i + 1} 个数据点(\{row_desc})量纲为 \{r2_dim_label(yd)},首个有效点为 \{r2_dim_label(k0)}",
              hint: "同一轴上的表达式在每一行必须得到同一量纲;横纵两轴可以不同量纲",
            },
          )
        }
    }
    if !factor_set {
      // 自动范围以首个有效点的显示单位为基准(同轴后续点可换算)
      x_factor = r2_unit_factor_of(xv)
      y_factor = r2_unit_factor_of(yv)
      factor_set = true
    }
    r2_range_add(xr, r2_axis_value(xv, x_factor))
    r2_range_add(yr, r2_axis_value(yv, y_factor))
    points.push({
      key: row.key,
      x: xv,
      y: yv,
      source: row.key,
    })
  }
  let x_unit = if points.length() > 0 { r2_unit_of(points[0].x) } else { "" }
  let y_unit = if points.length() > 0 { r2_unit_of(points[0].y) } else { "" }
  let skipped_reason = skipped.join("；")
  let sel_text = r2_expr_text(selexpr)
  let auto_title = if xtext != "" && ytext != "" {
    "\{ytext} 对 \{xtext}"
  } else {
    ""
  }
  // ---- R2.1 参数域 / 是否允许叠加连续曲线 ----
  // 域取实际参数值(表格行排除定义域列 DSUnselected 的行,但保留纵轴缺测行;
  // 数组/范围/筛选结果已由 r2_collect_rows 过滤),可倒序/乱序/重复。
  let dom = fg_domain_from_rows(rows, var_name)
  let can_curve = fg_scatter_can_curve(xexpr, var_name)
  let curve_reason = if can_curve {
    ""
  } else {
    fg_scatter_curve_reason(xexpr, var_name)
  }
  // 域边界换算到横轴显示单位:can_curve 时横轴=参数轴;不可连续(如 t^2)时域仍按参数单位给出。
  let axis_unit = if can_curve {
    if points.length() > 0 {
      x_unit
    } else {
      dom.unit
    }
  } else {
    dom.unit
  }
  let mut dom_lo = dom.lo
  let mut dom_hi = dom.hi
  let mut dom_ok = dom.state == "ok" || dom.state == "single"
  if can_curve && points.length() > 0 && x_unit != dom.unit && dom_ok {
    let scale = dom.factor / r2_unit_factor_of(points[0].x)
    dom_lo = match dom_lo {
      Some(v) => Some(v * scale)
      None => None
    }
    dom_hi = match dom_hi {
      Some(v) => Some(v * scale)
      None => None
    }
    match (dom_lo, dom_hi) {
      (Some(a), Some(b)) =>
        if !d_finite(a) || !d_finite(b) {
          dom_ok = false
          dom_lo = None
          dom_hi = None
        }
      _ => {
        dom_ok = false
        dom_lo = None
        dom_hi = None
      }
    }
  }
  let (domain_lo, domain_hi) = if dom_ok {
    (dom_lo, dom_hi)
  } else {
    (None, None)
  }
  let domain_text = match (domain_lo, domain_hi) {
    (Some(a), Some(b)) => fg_domain_text(var_name, a, b, axis_unit)
    _ => ""
  }
  let _ = span
  Ok(
    VChart({
      mode: "formula",
      title: auto_title,
      x_label: xtext,
      y_label: ytext,
      points,
      skipped_count: skipped.length(),
      skipped_reason,
      x_unit,
      y_unit,
      x_expr: xtext,
      y_expr: ytext,
      selection: sel_text,
      source: sel_text,
      skipped,
      x_min: r2_range_min(xr),
      x_max: r2_range_max(xr),
      y_min: r2_range_min(yr),
      y_max: r2_range_max(yr),
      chart_kind: "scatter",
      x_param: var_name,
      domain_lo,
      domain_hi,
      domain_unit: dom.unit,
      domain_text,
      can_curve,
      curve_reason,
      curves: [],
      auto_x_min: None,
      auto_x_max: None,
      auto_y_min: None,
      auto_y_max: None,
      sampled_window_lo: None,
      sampled_window_hi: None,
    }),
  )
}

///|
/// 散点图入口(由 A 的 scatter[...] 调用)。
/// 支持:
///   scatter[]                                  → 空白手动图
///   scatter[{{1,2},{2,4},{3,9}}]               → 手动点(或数组变量)
///   scatter[x[n], y[n], n in 1..12]            → 公式模式(同一行键成对求值)
fn r2_eval_scatter(
  ctx : Ctx,
  args : Array[Expr],
  span : Span,
  scope : Map[String, Value],
) -> Result[Value, Diagnostic] {
  if args.length() == 0 {
    return r2_build_manual_chart(ctx, [], "scatter[]")
  }
  if args.length() == 1 {
    let pairs = match r2_eval_manual_pairs(ctx, args[0], scope) {
      Err(d) => return Err(d)
      Ok(ps) => ps
    }
    return r2_build_manual_chart(ctx, pairs, "scatter[" + r2_expr_text(args[0]) + "]")
  }
  if args.length() == 3 {
    return r2_eval_formula_scatter(ctx, args[0], args[1], args[2], span, scope)
  }
  Err(
    {
      code: "params",
      cell: ctx.cell,
      line: span.line,
      col_start: span.col_start,
      col_end: span.col_end,
      message: "scatter 需要 1 个参数(坐标对数组)或 3 个参数(横轴表达式、纵轴表达式、选集),收到 \{args.length()} 个",
      hint: "示例:scatter[{{1,2},{2,4},{3,9}}] 或 scatter[x[n],y[n],n in 1..12]",
    },
  )
}

// ======================= 表格 LaTeX 导出 =======================

// ---------- 数字格式化(仅导出/显示用,不改底层值) ----------

///|
fn r2_exp10(x : Double) -> Int32 {
  let mut ax = if x < 0.0 {
    -x
  } else {
    x
  }
  if ax == 0.0 {
    return 0
  }
  let mut e = 0
  while ax >= 10.0 {
    ax = ax / 10.0
    e += 1
  }
  while ax < 1.0 {
    ax = ax * 10.0
    e -= 1
  }
  e
}

///|
fn r2_pow10(n : Int32) -> Double {
  let mut r = 1.0
  let mut k = 0
  let an = if n < 0 {
    -n
  } else {
    n
  }
  while k < an {
    r = r * 10.0
    k += 1
  }
  if n < 0 {
    1.0 / r
  } else {
    r
  }
}

///|
/// 四舍五入到整数(远离零);|x| 过大时返回 0L,由调用方先行回退。
fn r2_round_half(x : Double) -> Int64 {
  if x >= 0.0 {
    (x + 0.5).to_int64()
  } else {
    -((-x + 0.5).to_int64())
  }
}

///|
fn r2_trim_zeros(s : String) -> String {
  if !s.contains(".") {
    return s
  }
  let mut end = s.length()
  while end > 0 && s[end - 1].to_int() == 0x30 {
    end -= 1
  }
  if end > 0 && s[end - 1].to_int() == 0x2E {
    end -= 1
  }
  let out = s[0:end].to_owned()
  if out == "-0" || out == "" || out == "-" {
    "0"
  } else {
    out
  }
}

///|
/// 科学记数法 m × 10^e(m 保留 sig 位有效数字,尾部零去掉)。
fn r2_sci(x : Double, sig : Int32) -> String {
  if !d_finite(x) {
    return "0"
  }
  if x == 0.0 {
    return "0"
  }
  let s = if sig < 1 {
    1
  } else if sig > 12 {
    12
  } else {
    sig
  }
  let mut e = r2_exp10(x)
  let m = x / r2_pow10(e)
  let scale = r2_pow10(s - 1)
  let mut rr = r2_round_half(m * scale).to_double() / scale
  if rr >= 10.0 {
    rr = rr / 10.0
    e += 1
  } else if rr <= -10.0 {
    rr = rr / 10.0
    e += 1
  }
  let mant = r2_trim_zeros(r2_fixed(rr, s - 1))
  "\{mant} \\times 10^{\{e}}"
}

///|
/// 固定小数位(decimals >= 0);超出安全范围回退科学记数法。
fn r2_fixed(x : Double, decimals : Int32) -> String {
  if !d_finite(x) {
    return "0"
  }
  let d = if decimals < 0 {
    0
  } else if decimals > 12 {
    12
  } else {
    decimals
  }
  let neg = x < 0.0
  let ax = if neg {
    -x
  } else {
    x
  }
  if ax >= 1.0e15 {
    return r2_sci(x, 6)
  }
  let scale = r2_pow10(d)
  let scaled = r2_round_half(ax * scale)
  let digits = scaled.to_string()
  let mut out = ""
  if d == 0 {
    out = digits
  } else {
    let mut ds = digits
    while ds.length() <= d {
      ds = "0" + ds
    }
    let cut = ds.length() - d
    out = ds[0:cut].to_owned() + "." + ds[cut:].to_owned()
  }
  if neg && scaled != 0L {
    "-" + out
  } else {
    out
  }
}

///|
/// 任意小数位(可为负:四舍五入到 10^(-decimals))。
fn r2_fixed_any(x : Double, decimals : Int32) -> String {
  if decimals >= 0 {
    r2_fixed(x, decimals)
  } else {
    let unit = r2_pow10(-decimals)
    let r = r2_round_half(x / unit).to_double() * unit
    r2_fixed(r, 0)
  }
}

///|
/// 指定有效位数的实数(默认自动:整数形式或至多 10 位有效数字)。
fn r2_fixed_sig(x : Double, sig : Int32) -> String {
  if !d_finite(x) {
    return "0"
  }
  if x == 0.0 {
    return "0"
  }
  let s = if sig < 1 {
    1
  } else if sig > 12 {
    12
  } else {
    sig
  }
  let e = r2_exp10(x)
  if e < -6 || e >= 7 {
    r2_sci(x, s)
  } else {
    r2_trim_zeros(r2_fixed_any(x, s - 1 - e))
  }
}

///|
fn r2_real_auto(x : Double) -> String {
  if !d_finite(x) {
    return "0"
  }
  if x == 0.0 {
    return "0"
  }
  let e = r2_exp10(x)
  if e < -6 || e >= 7 {
    r2_sci(x, 6)
  } else {
    r2_trim_zeros(r2_fixed_any(x, 9 - e))
  }
}

///|
fn r2_parse_digits(s : String) -> Int32 {
  let mut n = 0
  let mut i = 0
  let mut any = false
  while i < s.length() {
    let u = s[i].to_int()
    if u >= 0x30 && u <= 0x39 {
      if n < 100 {
        n = n * 10 + (u - 0x30)
      }
      any = true
      i += 1
    } else {
      break
    }
  }
  if !any {
    0
  } else {
    n
  }
}

///|
/// 列格式 → (类别, 位数)。类别:"auto" | "fixed" | "sig" | "sci"。
fn r2_parse_fmt(format : String, fallback : String) -> (String, Int32) {
  let f = r2_trim(format)
  if f == "" || f == "auto" {
    ("auto", 0)
  } else if f == "sci" || f == "scientific" {
    ("sci", 6)
  } else if f.starts_with("fixed:") {
    let n = r2_parse_digits(f[6:].to_owned())
    ("fixed", if n < 0 { 0 } else if n > 12 { 12 } else { n })
  } else if f.starts_with("sig:") {
    let n = r2_parse_digits(f[4:].to_owned())
    ("sig", if n < 1 { 1 } else if n > 12 { 12 } else { n })
  } else if f == "plain" {
    ("auto", 0)
  } else {
    let _ = fallback
    ("auto", 0)
  }
}

///|
fn r2_real_with_fmt(x : Double, format : String, notation : String) -> String {
  let (kind, n) = r2_parse_fmt(format, notation)
  match kind {
    "fixed" => r2_fixed(x, n)
    "sig" => r2_fixed_sig(x, n)
    "sci" => r2_sci(x, n)
    _ =>
      if notation == "sci" {
        r2_sci(x, 6)
      } else {
        r2_real_auto(x)
      }
  }
}

///|
/// 测量量 → LaTeX 数学内容(不含 $)。误差位数/记数法来自 opts 或列格式。
fn r2_tex_measure(
  m : Measure,
  format : String,
  opts : TableLatexOptions,
) -> String {
  let (c, u, unit) = m_display(m)
  let (kind, n) = r2_parse_fmt(format, opts.notation)
  let digits = if opts.uncertainty_digits < 1 {
    1
  } else if opts.uncertainty_digits > 6 {
    6
  } else {
    opts.uncertainty_digits
  }
  let mut body = ""
  let sci_auto = opts.notation == "sci" ||
    (opts.notation == "auto" &&
      (c != 0.0 &&
        (d_abs(c) >= 1.0e7 || d_abs(c) < 1.0e-6)))
  if u > 0.0 {
    match kind {
      "fixed" => body = "(\{r2_fixed(c, n)} \\pm \{r2_fixed(u, n)})"
      "sig" =>
        body = "(\{r2_fixed_any(c, n - 1 - r2_exp10(u))} \\pm \{r2_fixed(u, n - 1 - r2_exp10(u))})"
      "sci" => {
        let k = if c != 0.0 { r2_exp10(c) } else { r2_exp10(u) }
        let cm = c / r2_pow10(k)
        let um = u / r2_pow10(k)
        let dec = digits - 1 - r2_exp10(um)
        body = "(\{r2_fixed_any(cm, dec)} \\pm \{r2_fixed(um, dec)}) \\times 10^{\{k}}"
      }
      _ =>
        if sci_auto {
          let k = if c != 0.0 { r2_exp10(c) } else { r2_exp10(u) }
          let cm = c / r2_pow10(k)
          let um = u / r2_pow10(k)
          let dec = digits - 1 - r2_exp10(um)
          body = "(\{r2_fixed_any(cm, dec)} \\pm \{r2_fixed(um, dec)}) \\times 10^{\{k}}"
        } else {
          let dec = digits - 1 - r2_exp10(u)
          body = "(\{r2_fixed_any(c, dec)} \\pm \{r2_fixed(u, dec)})"
        }
    }
  } else {
    match kind {
      "fixed" => body = r2_fixed(c, n)
      "sig" => body = r2_fixed_sig(c, n)
      "sci" => body = r2_sci(c, n)
      _ => body = r2_real_with_fmt(c, format, opts.notation)
    }
  }
  if unit != "" {
    body = body + "\\,\\mathrm{\{r2_tex_unit_body(unit)}}"
  }
  body
}

///|
/// 单位 → LaTeX 数学模式内容:^ 变 ^{..},* → \cdot ,其余安全字符直出。
fn r2_tex_unit_body(u : String) -> String {
  let b = StringBuilder()
  let n = u.length()
  let mut i = 0
  while i < n {
    let k = u[i].to_int()
    if k == 0x5E {
      // '^'
      b.write_string("^{")
      i += 1
      let mut j = i
      if j < n && u[j].to_int() == 0x2D {
        j += 1
      }
      while j < n && u[j].to_int() >= 0x30 && u[j].to_int() <= 0x39 {
        j += 1
      }
      if j > i {
        b.write_string(u[i:j].to_owned())
        i = j
      }
      b.write_string("}")
    } else if k == 0x2A {
      b.write_string("\\cdot ")
      i += 1
    } else if k == 0x20 || k == 0x09 {
      i += 1
    } else if k == 0x5F || k == 0x25 || k == 0x26 || k == 0x23 ||
      k == 0x7B || k == 0x7D || k == 0x24 || k == 0x5C || k == 0x7E ||
      k == 0x5E {
      b.write_string("\\")
      b.write_string(u[i:i + 1].to_owned())
      i += 1
    } else if k == 0x7E {
      b.write_string("\\textasciitilde{}")
      i += 1
    } else {
      b.write_string(u[i:i + 1].to_owned())
      i += 1
    }
  }
  b.to_string()
}

///|
/// 文本 → LaTeX 文本模式转义: % & _ # { } ~ ^ \ $ 等。
fn r2_tex_escape(s : String) -> String {
  let b = StringBuilder()
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < n {
      b.write_string(s[i:i + 2].to_owned())
      i += 2
      continue
    }
    match u {
      0x5C => b.write_string("\\textbackslash{}") // backslash
      0x25 => b.write_string("\\%")
      0x26 => b.write_string("\\&")
      0x5F => b.write_string("\\_")
      0x23 => b.write_string("\\#")
      0x7B => b.write_string("\\{")
      0x7D => b.write_string("\\}")
      0x7E => b.write_string("\\textasciitilde{}")
      0x5E => b.write_string("\\textasciicircum{}")
      0x24 => b.write_string("\\$")
      0x3C => b.write_string("\\textless{}")
      0x3E => b.write_string("\\textgreater{}")
      0x7C => b.write_string("\\textbar{}")
      _ => b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.to_string()
}

///|
/// 按 key 或 name 查选项映射。
fn r2_col_opt(m : Map[String, String], col : TableColumn) -> String {
  match m.get(col.key) {
    Some(s) => s
    None =>
      match m.get(col.name) {
        Some(s) => s
        None => ""
      }
  }
}

///|
/// 是否隐藏该列:col.hidden 或 opts.hidden 含 key/name。
fn r2_col_is_hidden(col : TableColumn, opts : TableLatexOptions) -> Bool {
  if col.hidden {
    return true
  }
  r2_contains_str(opts.hidden, col.key) || r2_contains_str(opts.hidden, col.name)
}

///|
/// 对齐字符:l/r/c。opts.align > 列 align(非 auto) > 自动。
fn r2_col_align_char(col : TableColumn, opts : TableLatexOptions) -> String {
  let ov = r2_trim(r2_col_opt(opts.align, col))
  let s = if ov != "" {
    ov
  } else if r2_trim(col.align) != "" && r2_trim(col.align) != "auto" {
    r2_trim(col.align)
  } else {
    ""
  }
  if s == "l" || s == "left" {
    "l"
  } else if s == "c" || s == "center" || s == "centre" {
    "c"
  } else if s == "r" || s == "right" {
    "r"
  } else {
    // 自动:非 auto 格式/有数值 → r;有布尔 → c;否则 l
    let (kind, _n) = r2_parse_fmt(r2_col_opt(opts.formats, col), opts.notation)
    if kind != "auto" {
      "r"
    } else {
      let mut any = false
      let mut num = false
      let mut bool = false
      for cell in col.cells {
        match cell.value {
          Some(v) => {
            any = true
            if r2_is_numeric(v) {
              num = true
            }
            if v is VBool(_) {
              bool = true
            }
          }
          None => ()
        }
      }
      if any && num {
        "r"
      } else if any && bool {
        "c"
      } else {
        "l"
      }
    }
  }
}

///|
/// 单个单元格 → LaTeX 单元格(含 $...$);缺测/未选中/隐藏一律空串。
/// 空单元格仍由调用方输出占位,保证 & 数量与行数不变。
fn r2_tex_cell(
  cell : TableCell,
  col : TableColumn,
  opts : TableLatexOptions,
) -> String {
  match cell.state {
    DSValid => ()
    _ => return ""
  }
  match cell.value {
    None => ""
    Some(v) =>
      match v {
        VInt(i) => "$" + i.to_string() + "$"
        VReal(d) => {
          let fmt = r2_col_opt(opts.formats, col)
          "$" + r2_real_with_fmt(d, fmt, opts.notation) + "$"
        }
        VMeasure(m) => {
          let fmt = r2_col_opt(opts.formats, col)
          "$" + r2_tex_measure(m, fmt, opts) + "$"
        }
        VBool(b) => if b { "$\\mathrm{true}$" } else { "$\\mathrm{false}$" }
        other => "\\text{\{r2_tex_escape(value_debug(other))}}"
      }
  }
}

///|
/// 应用显示层选项:隐藏、标题、格式、对齐。不改变任何计算值/单元格状态/行键。
fn r2_table_apply_options(t : TableData, opts : TableLatexOptions) -> TableData {
  let cols : Array[TableColumn] = []
  for col in t.columns {
    let hidden = r2_col_is_hidden(col, opts)
    let title_ov = r2_col_opt(opts.titles, col)
    let format_ov = r2_col_opt(opts.formats, col)
    let align_ov = r2_col_opt(opts.align, col)
    cols.push({
      key: col.key,
      name: col.name,
      source: col.source,
      constraint: col.constraint,
      unit: col.unit,
      hidden,
      cells: col.cells,
      title: if title_ov != "" { title_ov } else { col.title },
      format: if format_ov != "" { format_ov } else { col.format },
      align: if align_ov != "" { align_ov } else { col.align },
    })
  }
  {
    domain_name: t.domain_name,
    columns: cols,
    row_keys: t.row_keys,
    source: t.source,
    title: if opts.title != "" { opts.title } else { t.title },
  }
}

///|
/// 表格 → UTF-8 LaTeX tabular 字符串(纯函数,无副作用)。
/// 规则:
///  - 自动表头(列名/自定义标题 + 单位)、测量量误差、精度、列对齐与文本转义;
///  - 隐藏列整列不输出;缺测/未选中输出空单元格,不输出数值/颜色命令、不删行;
///  - 每行(含表头)以 \\ 结尾,& 数量恒为 可见列数-1;
///  - 所有列都隐藏时只输出注释行 "% 所有列均已隐藏"。
pub fn r2_table_latex(t : TableData, opts : TableLatexOptions) -> String {
  let tt = r2_table_apply_options(t, opts)
  let visible : Array[TableColumn] = []
  for col in tt.columns {
    if !col.hidden {
      visible.push(col)
    }
  }
  let ncol = visible.length()
  if ncol == 0 {
    return "% 所有列均已隐藏,无 LaTeX 表格输出"
  }
  let b = StringBuilder()
  if r2_trim(tt.title) != "" {
    let tb = StringBuilder()
    let title = r2_trim(tt.title)
    for i in 0..<title.length() {
      let u = title[i].to_int()
      if u == 0x0A || u == 0x0D {
        tb.write_string(" ")
      } else {
        tb.write_string(title[i:i + 1].to_owned())
      }
    }
    b.write_string("% \{tb.to_string()}\n")
  }
  // 列格式
  let aligns = StringBuilder()
  for col in visible {
    aligns.write_string(r2_col_align_char(col, opts))
  }
  b.write_string("\\begin{tabular}{\{aligns.to_string()}}\n")
  b.write_string("\\hline\n")
  // 表头
  for i, col in visible {
    if i > 0 {
      b.write_string(" & ")
    }
    let raw_title = if r2_trim(col.title) != "" {
      r2_trim(col.title)
    } else {
      col.name
    }
    let unit = if col.unit != "" { col.unit } else { opts_units(col) }
    let _ = unit
    b.write_string("\\textbf{\{r2_tex_escape(raw_title)}}")
    if col.unit != "" {
      b.write_string(" (\\(\\mathrm{\{r2_tex_unit_body(col.unit)}}\\))")
    }
  }
  b.write_string(" \\\\\n")
  b.write_string("\\hline\n")
  // 数据行:每行都按可见列数输出,缺测/未选中为空单元格
  for r, _key in tt.row_keys {
    for i, col in visible {
      if i > 0 {
        b.write_string(" & ")
      }
      let cell = if r < col.cells.length() {
        col.cells[r]
      } else {
        r2_missing_cell("表格该行缺位")
      }
      b.write_string(r2_tex_cell(cell, col, opts))
    }
    b.write_string(" \\\\\n")
  }
  b.write_string("\\hline\n")
  b.write_string("\\end{tabular}")
  b.to_string()
}

///|
/// 预留:当前不使用列级单位兜底(opts 无单位字段)。
fn opts_units(col : TableColumn) -> String {
  col.unit
}
