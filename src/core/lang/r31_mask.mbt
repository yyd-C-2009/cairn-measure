// R3.1–R3.2 数据处理内核(二):mask 条件表达式、col、sortby、表格散点。

///|
#derive(Eq)
priv enum R31Tri {
  TriTrue
  TriFalse
  TriUnknown
}

///|
priv enum R31CVal {
  CNum(Double)
  CCol(String)
}

///|
priv enum R31CExpr {
  CCmp(String, R31CVal, R31CVal)
  CAnd(R31CExpr, R31CExpr)
  COr(R31CExpr, R31CExpr)
  CNot(R31CExpr)
}

///|
priv struct R31CTok {
  kind : String
  text : String
  num : Double
}

///|
fn r31_lex_cond(s : String) -> Result[Array[R31CTok], String] {
  let toks : Array[R31CTok] = []
  let n = s.length()
  let mut i = 0
  while i < n {
    let c = s[i].to_int()
    if c <= 0x20 {
      i += 1
      continue
    }
    if c == 0x28 {
      toks.push({ kind: "lp", text: "(", num: 0.0 })
      i += 1
      continue
    }
    if c == 0x29 {
      toks.push({ kind: "rp", text: ")", num: 0.0 })
      i += 1
      continue
    }
    if c == 0x3E || c == 0x3C || c == 0x3D || c == 0x21 {
      let mut two = false
      if i + 1 < n {
        let c2 = s[i + 1].to_int()
        if (c == 0x3E && c2 == 0x3D) ||
          (c == 0x3C && c2 == 0x3D) ||
          (c == 0x3D && c2 == 0x3D) ||
          (c == 0x21 && c2 == 0x3D) {
          two = true
        }
      }
      if two {
        let op = s[i:i + 2].to_owned()
        toks.push({ kind: "op", text: op, num: 0.0 })
        i += 2
        continue
      }
      if c == 0x21 {
        toks.push({ kind: "not", text: "!", num: 0.0 })
        i += 1
        continue
      }
      if c == 0x3D {
        toks.push({ kind: "op", text: "==", num: 0.0 })
        i += 1
        continue
      }
      toks.push({ kind: "op", text: s[i:i + 1].to_owned(), num: 0.0 })
      i += 1
      continue
    }
    if c == 0x26 && i + 1 < n && s[i + 1].to_int() == 0x26 {
      toks.push({ kind: "and", text: "&&", num: 0.0 })
      i += 2
      continue
    }
    if c == 0x7C && i + 1 < n && s[i + 1].to_int() == 0x7C {
      toks.push({ kind: "or", text: "||", num: 0.0 })
      i += 2
      continue
    }
    if (c >= 0x30 && c <= 0x39) || c == 0x2B || c == 0x2D || c == 0x2E {
      let start = i
      if c == 0x2B || c == 0x2D {
        i += 1
      }
      let mut digits = false
      while i < n {
        let d = s[i].to_int()
        if d >= 0x30 && d <= 0x39 {
          digits = true
          i += 1
        } else if d == 0x2E {
          i += 1
        } else {
          break
        }
      }
      if !digits {
        return Err("掩码条件位置 \{start + 1} 处数字格式无效")
      }
      if i < n && (s[i].to_int() == 0x65 || s[i].to_int() == 0x45) {
        let save = i
        i += 1
        if i < n && (s[i].to_int() == 0x2B || s[i].to_int() == 0x2D) {
          i += 1
        }
        let mut edig = false
        while i < n && s[i].to_int() >= 0x30 && s[i].to_int() <= 0x39 {
          edig = true
          i += 1
        }
        if !edig {
          i = save
        }
      }
      let txt = s[start:i].to_owned()
      match r31_parse_double_text(txt) {
        Some(v) => toks.push({ kind: "num", text: txt, num: v })
        None => return Err("掩码条件数值「\{txt}」无效")
      }
      continue
    }
    if r2_ident_start(c) {
      let start = i
      i += 1
      while i < n && r2_ident_rest(s[i].to_int()) {
        i += 1
      }
      let w = s[start:i].to_owned()
      let wl = w.to_lower()
      if wl == "and" {
        toks.push({ kind: "and", text: w, num: 0.0 })
      } else if wl == "or" {
        toks.push({ kind: "or", text: w, num: 0.0 })
      } else if wl == "not" {
        toks.push({ kind: "not", text: w, num: 0.0 })
      } else {
        toks.push({ kind: "id", text: w, num: 0.0 })
      }
      continue
    }
    return Err("掩码条件位置 \{i + 1} 处有无法识别的字符")
  }
  toks.push({ kind: "eof", text: "", num: 0.0 })
  Ok(toks)
}

///|
priv struct R31CParser {
  toks : Array[R31CTok]
  mut pos : Int32
}

///|
fn r31_cp_peek(p : R31CParser) -> R31CTok {
  if p.pos < p.toks.length() {
    p.toks[p.pos]
  } else {
    { kind: "eof", text: "", num: 0.0 }
  }
}

///|
fn r31_cp_take(p : R31CParser) -> R31CTok {
  let t = r31_cp_peek(p)
  if p.pos < p.toks.length() {
    p.pos += 1
  }
  t
}

///|
fn r31_cond_val_text(v : R31CVal) -> String {
  match v {
    CNum(d) => d.to_string()
    CCol(s) => s
  }
}

///|
fn r31_parse_cond_val(p : R31CParser) -> Result[R31CVal, String] {
  let t = r31_cp_take(p)
  if t.kind == "num" {
    Ok(CNum(t.num))
  } else if t.kind == "id" {
    Ok(CCol(t.text))
  } else {
    Err("掩码条件需要列名或数值,得到「\{t.text}」")
  }
}

///|
fn r31_parse_cond_cmp(p : R31CParser) -> Result[R31CExpr, String] {
  let t = r31_cp_peek(p)
  if t.kind == "lp" {
    let _ = r31_cp_take(p)
    let e = match r31_parse_cond_or(p) {
      Ok(x) => x
      Err(m) => return Err(m)
    }
    let rp = r31_cp_take(p)
    if rp.kind != "rp" {
      return Err("掩码条件括号未闭合")
    }
    return Ok(e)
  }
  let left = match r31_parse_cond_val(p) {
    Ok(v) => v
    Err(m) => return Err(m)
  }
  let op = r31_cp_take(p)
  if op.kind != "op" {
    return Err(
      "掩码条件列「\{r31_cond_val_text(left)}」后需要比较运算符(>=、<=、>、<、==、!=)",
    )
  }
  let right = match r31_parse_cond_val(p) {
    Ok(v) => v
    Err(m) => return Err(m)
  }
  Ok(CCmp(op.text, left, right))
}

///|
fn r31_parse_cond_not(p : R31CParser) -> Result[R31CExpr, String] {
  let t = r31_cp_peek(p)
  if t.kind == "not" {
    let _ = r31_cp_take(p)
    let e = match r31_parse_cond_not(p) {
      Ok(x) => x
      Err(m) => return Err(m)
    }
    return Ok(CNot(e))
  }
  r31_parse_cond_cmp(p)
}

///|
fn r31_parse_cond_and(p : R31CParser) -> Result[R31CExpr, String] {
  let mut left = match r31_parse_cond_not(p) {
    Ok(x) => x
    Err(m) => return Err(m)
  }
  while r31_cp_peek(p).kind == "and" {
    let _ = r31_cp_take(p)
    let right = match r31_parse_cond_not(p) {
      Ok(x) => x
      Err(m) => return Err(m)
    }
    left = CAnd(left, right)
  }
  Ok(left)
}

///|
fn r31_parse_cond_or(p : R31CParser) -> Result[R31CExpr, String] {
  let mut left = match r31_parse_cond_and(p) {
    Ok(x) => x
    Err(m) => return Err(m)
  }
  while r31_cp_peek(p).kind == "or" {
    let _ = r31_cp_take(p)
    let right = match r31_parse_cond_and(p) {
      Ok(x) => x
      Err(m) => return Err(m)
    }
    left = COr(left, right)
  }
  Ok(left)
}

///|
fn r31_parse_condition(s : String) -> Result[R31CExpr, String] {
  if r31_trim(s) == "" {
    return Err("掩码条件不能为空;示例 mask[表, \"t >= 1 and t <= 5\"]")
  }
  let toks = match r31_lex_cond(s) {
    Ok(t) => t
    Err(m) => return Err(m)
  }
  let p : R31CParser = { toks, pos: 0 }
  let e = match r31_parse_cond_or(p) {
    Ok(x) => x
    Err(m) => return Err(m)
  }
  let rest = r31_cp_peek(p)
  if rest.kind != "eof" {
    return Err("掩码条件在「\{rest.text}」处有多余内容")
  }
  Ok(e)
}

///|
fn r31_cond_check_names(e : R31CExpr, table : TableData) -> Result[Unit, String] {
  match e {
    CCmp(_op, l, r) => {
      for v in [l, r] {
        match v {
          CCol(nm) =>
            if r31_find_col_index(table, nm) < 0 {
              return Err("掩码条件引用了不存在的列「\{nm}」")
            }
          CNum(_) => ()
        }
      }
      Ok(())
    }
    CAnd(a, b) | COr(a, b) => {
      match r31_cond_check_names(a, table) {
        Err(m) => return Err(m)
        Ok(_) => ()
      }
      r31_cond_check_names(b, table)
    }
    CNot(a) => r31_cond_check_names(a, table)
  }
}

///|
fn r31_cell_display_num(cell : TableCell) -> Double? {
  match cell.state {
    DSValid => ()
    _ => return None
  }
  match cell.value {
    Some(VInt(i)) => Some(i.to_double())
    Some(VReal(d)) => Some(d)
    Some(VMeasure(m)) => {
      let (c, _s, _u) = m_display(m)
      Some(c)
    }
    _ => None
  }
}

///|
fn r31_cond_val_num(v : R31CVal, table : TableData, row : Int32) -> Double? {
  match v {
    CNum(d) => Some(d)
    CCol(nm) => {
      let idx = r31_find_col_index(table, nm)
      if idx < 0 {
        None
      } else {
        let col = table.columns[idx]
        if row >= 0 && row < col.cells.length() {
          r31_cell_display_num(col.cells[row])
        } else {
          None
        }
      }
    }
  }
}

///|
fn r31_eval_cond(e : R31CExpr, table : TableData, row : Int32) -> R31Tri {
  match e {
    CCmp(op, l, r) => {
      let a = r31_cond_val_num(l, table, row)
      let b = r31_cond_val_num(r, table, row)
      match (a, b) {
        (Some(x), Some(y)) => {
          let ok = if op == ">=" {
            x >= y
          } else if op == "<=" {
            x <= y
          } else if op == ">" {
            x > y
          } else if op == "<" {
            x < y
          } else if op == "==" {
            x == y
          } else if op == "!=" {
            x != y
          } else {
            false
          }
          if ok {
            TriTrue
          } else {
            TriFalse
          }
        }
        _ => TriUnknown
      }
    }
    CAnd(a, b) => {
      let va = r31_eval_cond(a, table, row)
      let vb = r31_eval_cond(b, table, row)
      if va == TriFalse || vb == TriFalse {
        TriFalse
      } else if va == TriUnknown || vb == TriUnknown {
        TriUnknown
      } else {
        TriTrue
      }
    }
    COr(a, b) => {
      let va = r31_eval_cond(a, table, row)
      let vb = r31_eval_cond(b, table, row)
      if va == TriTrue || vb == TriTrue {
        TriTrue
      } else if va == TriUnknown || vb == TriUnknown {
        TriUnknown
      } else {
        TriFalse
      }
    }
    CNot(a) => {
      let va = r31_eval_cond(a, table, row)
      if va == TriTrue {
        TriFalse
      } else if va == TriFalse {
        TriTrue
      } else {
        TriUnknown
      }
    }
  }
}

///|
fn r31_eval_dataset(
  ctx : Ctx,
  argv : Array[Expr],
  span : Span,
) -> Result[Value, Diagnostic] {
  if argv.length() != 1 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "dataset 需要 1 个字符串参数(数据集名),收到 \{argv.length()} 个",
        "示例:ds = dataset[\"sample\"]",
      ),
    )
  }
  let name = match r31_string_arg(ctx, argv[0], span, "dataset 的第 1 个参数") {
    Ok(s) => s
    Err(d) => return Err(d)
  }
  let mut found : DatasetSpec? = None
  for sp in ctx.r21.options.datasets {
    if sp.name == name {
      found = Some(sp)
      break
    }
  }
  match found {
    None =>
      Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "未定义的数据集「\{name}」",
          "先在任务菜单导入 CSV/TSV 并保存为同名数据集;文档 settings.datasets 随 run 请求发送",
        ),
      )
    Some(sp) =>
      match r31_build_dataset_doc(sp, ctx.doc_id) {
        Ok(t) => Ok(VTable(t))
        Err(msg) =>
          Err(
            ctx_diag(
              ctx,
              "file",
              span,
              "数据集「\{name}」解析失败:\{msg}",
              "检查原始 CSV/TSV 文本、列名/单位映射与缺测标记",
            ),
          )
      }
  }
}

///|
fn r31_string_arg(
  ctx : Ctx,
  e : Expr,
  span : Span,
  what : String,
) -> Result[String, Diagnostic] {
  match strip_group(e) {
    EString(s, _) => Ok(s)
    _ =>
      Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "\{what} 需要字符串字面量参数",
          "示例:\"sample\"、\"t\"",
        ),
      )
  }
}


///|
fn r31_table_column_names(table : TableData) -> String {
  let b = StringBuilder()
  let mut first = true
  for col in table.columns {
    if !first {
      b.write_string("、")
    }
    first = false
    b.write_string(col.name)
  }
  b.to_string()
}

///|
fn r31_eval_mask(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 2 && argv.length() != 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "mask 需要 2 或 3 个参数:mask[表, 条件字符串(, keep|exclude)],收到 \{argv.length()} 个",
        "示例:m = mask[ds, \"t >= 1 and t <= 5\"] 或 mask[ds, \"y > 4\", \"exclude\"]",
      ),
    )
  }
  let tv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let table = match tv {
    VTable(t) => t
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "mask 的第 1 个参数必须是表格/数据集,得到 \{describe_value_kind(other)}",
          "示例:ds = dataset[\"sample\"] 后 mask[ds, \"t >= 1\"]",
        ),
      )
  }
  let cond_text = match r31_string_arg(ctx, argv[1], span, "mask 的条件") {
    Ok(s) => s
    Err(d) => return Err(d)
  }
  let mut mode = "keep"
  if argv.length() == 3 {
    let m = match r31_string_arg(ctx, argv[2], span, "mask 的模式") {
      Ok(s) => r31_trim(s).to_lower()
      Err(d) => return Err(d)
    }
    if m == "keep" || m == "" {
      mode = "keep"
    } else if m == "exclude" {
      mode = "exclude"
    } else {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "mask 的模式只能是 keep 或 exclude,得到「\{m}」",
          "默认 keep(保留条件为真的行);exclude 排除条件为真的行",
        ),
      )
    }
  }
  let ast = match r31_parse_condition(cond_text) {
    Ok(e) => e
    Err(msg) =>
      return Err(
        ctx_diag(
          ctx,
          "syntax",
          span,
          "mask 条件无效:\{msg}",
          "条件支持列名/数值、>= <= > < == !=、and/or/not 与括号;例如 t >= 1 and t <= 5",
        ),
      )
  }
  match r31_cond_check_names(ast, table) {
    Err(msg) =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          msg,
          "可用列见数据集结果表头或 col[表, 列名]",
        ),
      )
    Ok(_) => ()
  }
  let nrows = table.row_keys.length()
  let keep_row : Array[Bool] = []
  for i in 0..<nrows {
    let tri = r31_eval_cond(ast, table, i)
    let k = if mode == "exclude" {
      tri != TriTrue
    } else {
      tri == TriTrue
    }
    keep_row.push(k)
  }
  let new_keys : Array[String] = []
  for i in 0..<nrows {
    if keep_row[i] {
      new_keys.push(table.row_keys[i])
    }
  }
  let new_cols : Array[TableColumn] = []
  for col in table.columns {
    let cells : Array[TableCell] = []
    for i in 0..<nrows {
      if keep_row[i] {
        if i < col.cells.length() {
          cells.push(col.cells[i])
        } else {
          cells.push(r2_missing_cell("表格该行缺位"))
        }
      }
    }
    new_cols.push({
      key: col.key,
      name: col.name,
      source: col.source,
      constraint: col.constraint,
      unit: col.unit,
      hidden: col.hidden,
      cells,
      title: col.title,
      format: col.format,
      align: col.align,
    })
  }
  Ok(
    VTable({
      domain_name: table.domain_name,
      columns: new_cols,
      row_keys: new_keys,
      source: table.source,
      title: table.title,
    }),
  )
}

///|
fn r31_eval_col(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 2 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "col 需要 2 个参数:col[表, 列名],收到 \{argv.length()} 个",
        "示例:t = col[ds, \"t\"]",
      ),
    )
  }
  let tv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let table = match tv {
    VTable(t) => t
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "col 的第 1 个参数必须是表格/数据集,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  let name = match r31_string_arg(ctx, argv[1], span, "col 的列名") {
    Ok(s) => s
    Err(d) => return Err(d)
  }
  let col = match r31_find_col_by_name(table, name) {
    Some(c) => c
    None =>
      return Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "表格中没有列「\{name}」",
          "可用列:" + r31_table_column_names(table),
        ),
      )
  }
  let vals : Array[Value] = []
  for i in 0..<table.row_keys.length() {
    let c = if i < col.cells.length() {
      col.cells[i]
    } else {
      r2_missing_cell("该行无此列单元格")
    }
    match c.state {
      DSValid =>
        match c.value {
          Some(v) => vals.push(v)
          None => vals.push(VMissing)
        }
      _ => vals.push(VMissing)
    }
  }
  Ok(r31_make_table_value_array(vals, table.row_keys, ctx.cell))
}

///|
fn r31_eval_sortby(ctx : Ctx, argv : Array[Expr], span : Span, scope : Map[String, Value]) -> Result[Value, Diagnostic] {
  if argv.length() != 2 && argv.length() != 3 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "sortby 需要 2 或 3 个参数:sortby[表, 列(, asc|desc)],收到 \{argv.length()} 个",
        "示例:s = sortby[ds, \"y\", \"desc\"]",
      ),
    )
  }
  let tv = match eval_expr(ctx, argv[0], scope) {
    Ok(v) => v
    Err(d) => return Err(d)
  }
  let table = match tv {
    VTable(t) => t
    other =>
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "sortby 的第 1 个参数必须是表格/数据集,得到 \{describe_value_kind(other)}",
          "",
        ),
      )
  }
  let name = match r31_string_arg(ctx, argv[1], span, "sortby 的列名") {
    Ok(s) => s
    Err(d) => return Err(d)
  }
  let col = match r31_find_col_by_name(table, name) {
    Some(c) => c
    None =>
      return Err(
        ctx_diag(
          ctx,
          "undefined",
          span,
          "sortby 找不到列「\{name}」",
          "可用列:" + r31_table_column_names(table),
        ),
      )
  }
  let mut desc = false
  if argv.length() == 3 {
    let ord = match r31_string_arg(ctx, argv[2], span, "sortby 的排序方向") {
      Ok(s) => r31_trim(s).to_lower()
      Err(d) => return Err(d)
    }
    if ord == "desc" || ord == "descending" {
      desc = true
    } else if ord == "asc" || ord == "ascending" || ord == "" {
      desc = false
    } else {
      return Err(
        ctx_diag(
          ctx,
          "params",
          span,
          "sortby 排序方向只能是 asc 或 desc,得到「\{ord}」",
          "",
        ),
      )
    }
  }
  let nrows = table.row_keys.length()
  let keys_val : Array[Double] = Array::make(nrows, 0.0)
  let valid : Array[Bool] = Array::make(nrows, false)
  for i in 0..<nrows {
    if i < col.cells.length() {
      match r31_cell_display_num(col.cells[i]) {
        Some(v) => {
          keys_val[i] = v
          valid[i] = true
        }
        None => ()
      }
    }
  }
  let order : Array[Int32] = []
  for i in 0..<nrows {
    order.push(i)
  }
  let d = desc
  order.sort_by(fn(a, b) -> Int32 {
    let va = valid[a]
    let vb = valid[b]
    if va != vb {
      if va {
        -1
      } else {
        1
      }
    } else if va {
      let ka = keys_val[a]
      let kb = keys_val[b]
      let c = if ka < kb {
        -1
      } else if ka > kb {
        1
      } else {
        0
      }
      let c2 = if d {
        -c
      } else {
        c
      }
      if c2 != 0 {
        c2
      } else {
        a.compare(b)
      }
    } else {
      a.compare(b)
    }
  })
  let new_keys : Array[String] = []
  for idx in order {
    new_keys.push(table.row_keys[idx])
  }
  let new_cols : Array[TableColumn] = []
  for c in table.columns {
    let cells : Array[TableCell] = []
    for idx in order {
      if idx < c.cells.length() {
        cells.push(c.cells[idx])
      } else {
        cells.push(r2_missing_cell("表格该行缺位"))
      }
    }
    new_cols.push({
      key: c.key,
      name: c.name,
      source: c.source,
      constraint: c.constraint,
      unit: c.unit,
      hidden: c.hidden,
      cells,
      title: c.title,
      format: c.format,
      align: c.align,
    })
  }
  Ok(
    VTable({
      domain_name: table.domain_name,
      columns: new_cols,
      row_keys: new_keys,
      source: table.source,
      title: table.title,
    }),
  )
}

///|
fn r31_state_is_missing(s : DisplayState) -> Bool {
  match s {
    DSMissing => true
    _ => false
  }
}

///|
fn r31_state_is_unselected(s : DisplayState) -> Bool {
  match s {
    DSUnselected => true
    _ => false
  }
}

///|
fn r31_eval_table_scatter(ctx : Ctx, table : TableData, xarg : Expr?, yarg : Expr?, span : Span) -> Result[Value, Diagnostic] {
  let data_cols : Array[TableColumn] = []
  for i, c in table.columns {
    if i != 0 {
      data_cols.push(c)
    }
  }
  if data_cols.length() == 0 {
    return Err(
      ctx_diag(
        ctx,
        "params",
        span,
        "scatter[表, ...] 需要表格至少包含一个数据列",
        "示例:scatter[ds, \"t\", \"y\"]",
      ),
    )
  }
  let xcol = match xarg {
    Some(e) => {
      let nm = match r31_string_arg(ctx, e, span, "scatter 的横轴列名") {
        Ok(s) => s
        Err(d) => return Err(d)
      }
      match r31_find_col_by_name(table, nm) {
        Some(c) => c
        None =>
          return Err(
            ctx_diag(
              ctx,
              "undefined",
              span,
              "scatter 找不到横轴列「\{nm}」",
              "可用列:" + r31_table_column_names(table),
            ),
          )
      }
    }
    None => data_cols[0]
  }
  let ycol = match yarg {
    Some(e) => {
      let nm = match r31_string_arg(ctx, e, span, "scatter 的纵轴列名") {
        Ok(s) => s
        Err(d) => return Err(d)
      }
      match r31_find_col_by_name(table, nm) {
        Some(c) => c
        None =>
          return Err(
            ctx_diag(
              ctx,
              "undefined",
              span,
              "scatter 找不到纵轴列「\{nm}」",
              "可用列:" + r31_table_column_names(table),
            ),
          )
      }
    }
    None =>
      if data_cols.length() >= 2 {
        data_cols[1]
      } else {
        data_cols[0]
      }
  }
  let points : Array[ChartPoint] = []
  let skipped : Array[String] = []
  let xr = r2_range_new()
  let yr = r2_range_new()
  let mut xdim : String? = None
  let mut ydim : String? = None
  let mut x_factor = 1.0
  let mut y_factor = 1.0
  let mut factor_set = false
  let nrows = table.row_keys.length()
  for i in 0..<nrows {
    let key = table.row_keys[i]
    let xc = if i < xcol.cells.length() {
      xcol.cells[i]
    } else {
      r2_missing_cell("该行缺位")
    }
    let yc = if i < ycol.cells.length() {
      ycol.cells[i]
    } else {
      r2_missing_cell("该行缺位")
    }
    let reasons : Array[String] = []
    if r31_state_is_missing(xc.state) || xc.value is None {
      reasons.push("列「\{xcol.name}」缺测")
    } else if r31_state_is_unselected(xc.state) {
      reasons.push("列「\{xcol.name}」未选中")
    }
    if r31_state_is_missing(yc.state) || yc.value is None {
      reasons.push("列「\{ycol.name}」缺测")
    } else if r31_state_is_unselected(yc.state) {
      reasons.push("列「\{ycol.name}」未选中")
    }
    if reasons.length() > 0 {
      skipped.push("行 \{key}:" + reasons.join(";"))
      continue
    }
    let xv = match xc.value {
      Some(v) => v
      None => {
        skipped.push("行 \{key}:缺少横轴值")
        continue
      }
    }
    let yv = match yc.value {
      Some(v) => v
      None => {
        skipped.push("行 \{key}:缺少纵轴值")
        continue
      }
    }
    let row_desc = "行 \{key}"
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
          return Err(
            {
              code: "dimension",
              cell: ctx.cell,
              line: span.line,
              col_start: span.col_start,
              col_end: span.col_end,
              message: "散点横轴量纲不一致:行 \{key} 为 \{r2_dim_label(xd)},首个有效点为 \{r2_dim_label(k0)}",
              hint: "同一轴上的列单位必须可换算到同一量纲",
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
              line: span.line,
              col_start: span.col_start,
              col_end: span.col_end,
              message: "散点纵轴量纲不一致:行 \{key} 为 \{r2_dim_label(yd)},首个有效点为 \{r2_dim_label(k0)}",
              hint: "同一轴上的列单位必须可换算到同一量纲",
            },
          )
        }
    }
    if !factor_set {
      x_factor = r2_unit_factor_of(xv)
      y_factor = r2_unit_factor_of(yv)
      factor_set = true
    }
    r2_range_add(xr, r2_axis_value(xv, x_factor))
    r2_range_add(yr, r2_axis_value(yv, y_factor))
    points.push({ key, x: xv, y: yv, source: "dataset" })
  }
  let x_unit = if points.length() > 0 {
    r2_unit_of(points[0].x)
  } else {
    ""
  }
  let y_unit = if points.length() > 0 {
    r2_unit_of(points[0].y)
  } else {
    ""
  }
  let xmin = r2_range_min(xr)
  let xmax = r2_range_max(xr)
  let ymin = r2_range_min(yr)
  let ymax = r2_range_max(yr)
  let title = ycol.name + " 对 " + xcol.name
  let src_txt = "scatter[表, \"" + xcol.name + "\", \"" + ycol.name + "\"]"
  Ok(
    VChart({
      mode: "formula",
      title,
      x_label: xcol.name,
      y_label: ycol.name,
      points,
      skipped_count: skipped.length(),
      skipped_reason: skipped.join("；"),
      x_unit,
      y_unit,
      x_expr: xcol.name,
      y_expr: ycol.name,
      selection: "",
      source: src_txt,
      skipped,
      x_min: xmin,
      x_max: xmax,
      y_min: ymin,
      y_max: ymax,
      chart_kind: "dataset",
      x_param: "",
      domain_lo: None,
      domain_hi: None,
      domain_unit: "",
      domain_text: "",
      can_curve: false,
      curve_reason: "数据集散点由表列生成;框选/排除请用 mask[表, 条件, exclude] 表达式",
      curves: [],
      auto_x_min: xmin,
      auto_x_max: xmax,
      auto_y_min: ymin,
      auto_y_max: ymax,
      sampled_window_lo: None,
      sampled_window_hi: None,
      fit: None,
      fitnl: None,
     spectrum: None,
    }),
  )
}
