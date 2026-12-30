// D 负责的 JSON 协议封装(op run / op latex / op convert)。
// 依据 CONTRACT.md 第 4 节:请求、响应均为 UTF-8 JSON 字符串。
// 协议层只做请求解析/校验、调用 A/B 提供的内核入口、组装响应;
// 不持有任何跨请求状态,每次 run 都从空环境开始(由 run_cells 保证)。

///|
pub fn protocol_version() -> String {
  "0.1"
}

///|
fn jstr(s : String) -> @json.Json {
  @json.Json::string(s)
}

///|
fn jbool(b : Bool) -> @json.Json {
  @json.Json::boolean(b)
}

///|
fn jnum(d : Double) -> @json.Json {
  @json.Json::number(d)
}

///|
/// 构造 JSON 对象。字段顺序由 Map 决定(JSON 语义与顺序无关)。
fn jobj(fields : Array[(String, @json.Json)]) -> @json.Json {
  let m : Map[String, @json.Json] = Map([])
  for pair in fields {
    m[pair.0] = pair.1
  }
  @json.Json::object(m)
}

///|
/// 诊断 -> 协议错误对象(字段固定:code/cell/line/col_start/col_end/message/hint)。
fn diag_to_json(d : Diagnostic) -> @json.Json {
  jobj([
    ("code", jstr(d.code)),
    ("cell", jstr(d.cell)),
    ("line", jnum(d.line.to_double())),
    ("col_start", jnum(d.col_start.to_double())),
    ("col_end", jnum(d.col_end.to_double())),
    ("message", jstr(d.message)),
    ("hint", jstr(d.hint)),
  ])
}

///|
/// 文件级(协议级)诊断:language 不匹配、JSON 畸形、请求字段缺失等。
fn file_diag(message : String, hint : String) -> Diagnostic {
  { code: "file", cell: "", line: 1, col_start: 1, col_end: 1, message, hint, }
}

///|
/// 只有 ok=false 与 errors 的通用失败响应(latex / convert / 未知 op 用)。
fn errors_only_response(errors : Array[Diagnostic]) -> String {
  jobj([
    ("ok", jbool(false)),
    ("errors", @json.Json::array(errors.map(fn(d) { diag_to_json(d) }))),
  ]).stringify()
}

///|
/// run 的失败响应:必须带 results(出错前成功项,可为空)与 errors。
fn run_failure_response(
  results : Array[@json.Json],
  errors : Array[Diagnostic],
) -> String {
  jobj([
    ("ok", jbool(false)),
    ("results", @json.Json::array(results)),
    ("errors", @json.Json::array(errors.map(fn(d) { diag_to_json(d) }))),
  ]).stringify()
}

///|
/// 把 value_to_json 的 payload 与 id/kind 合并成 CONTRACT 第 4 节的 result 对象。
/// 与 B 的约定(api.md + 接口对接消息):
///   VInt   → value_to_json 返回裸 Json::string(十进制串),放进 "value";
///   VReal  → 返回裸 Json::number,放进 "value";
///   VMeasure/VSeq/VFormula → 返回 Object({value,uncertainty,unit[,sources]},
///     {items}, {signature}),直接并入 id/kind。
/// kind 一律由 value_kind 给出。
fn cell_result_to_json(r : CellResult) -> @json.Json {
  let kind = value_kind(r.value)
  match r.value {
    VInt(_) | VReal(_) | VBool(_) | VString(_) =>
      jobj([
        ("id", jstr(r.id)),
        ("kind", jstr(kind)),
        ("value", value_to_json(r.value)),
      ])
    _ =>
      match value_to_json(r.value) {
        @json.Json::Object(m) => {
          let out : Map[String, @json.Json] = Map([])
          for k, v in m {
            out[k] = v
          }
          out["id"] = jstr(r.id)
          out["kind"] = jstr(kind)
          @json.Json::object(out)
        }
        // 兜底:value_to_json 尚未实现(返回 null)时仍保证 id/kind 形状可用。
        _ => jobj([("id", jstr(r.id)), ("kind", jstr(kind))])
      }
  }
}

///|
/// 校验 language:
///   strict=true  → run / latex 请求必须带字符串 "0.1";
///   strict=false → convert 可省略 language,但若给出则必须为 "0.1"。
fn language_error(req : Map[String, @json.Json], strict : Bool) -> Diagnostic? {
  match req.get("language") {
    Some(@json.Json::String(s)) =>
      if s == protocol_version() {
        None
      } else {
        Some(
          file_diag(
            "不支持的 language 版本 " + s + ":本实现只支持 \"0.1\"",
            "把 language 改为 \"0.1\"",
          ),
        )
      }
    Some(_) =>
      Some(
        file_diag(
          "字段 language 必须是字符串 \"0.1\"", "把 language 改为 \"0.1\"",
        ),
      )
    None =>
      if strict {
        Some(
          file_diag(
            "请求缺少字段 language(应为 \"0.1\")", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}",
          ),
        )
      } else {
        None
      }
  }
}

///|
/// 解析 cells 数组为 Array[CellInput]。任何形状问题都归 file(协议级)错误。
fn parse_cells(
  req : Map[String, @json.Json],
) -> Result[Array[CellInput], String] {
  let arr = match req.get("cells") {
    Some(@json.Json::Array(a)) => a
    Some(_) => return Err("字段 cells 必须是数组")
    None => return Err("请求缺少字段 cells(应为数组)")
  }
  let cells : Array[CellInput] = []
  let mut i = 0
  for item in arr {
    match item {
      @json.Json::Object(m) => {
        let id = match m.get("id") {
          Some(@json.Json::String(s)) => s
          _ => return Err("cells[" + i.to_string() + "].id 必须是字符串")
        }
        if id.is_empty() {
          return Err("cells[" + i.to_string() + "].id 不能为空")
        }
        let source = match m.get("source") {
          Some(@json.Json::String(s)) => s
          _ =>
            return Err("cells[" + i.to_string() + "].source 必须是字符串")
        }
        cells.push({ id, source, })
      }
      _ =>
        return Err("cells[" + i.to_string() + "] 必须是对象 {id,source}")
    }
    i = i + 1
  }
  Ok(cells)
}

///|
/// R2.1 可选扩展字段解析:labels / overlays / curveZoom / sampling。
/// 形状错误 → file 诊断(不执行);单个不完整 UI 图层跳过(由前端 UI 设置保证形状)。
fn r21_read_labels(
  req : Map[String, @json.Json],
) -> Result[Array[LabelInfo], String] {
  match req.get("labels") {
    None | Some(@json.Json::Null) => Ok([])
    Some(@json.Json::Array(arr)) => {
      let out : Array[LabelInfo] = []
      let mut i = 0
      for item in arr {
        match item {
          @json.Json::Object(m) => {
            let name = match m.get("name") {
              Some(@json.Json::String(s)) => s
              _ => return Err("labels[" + i.to_string() + "].name 必须是字符串")
            }
            let cell = match m.get("cell") {
              Some(@json.Json::String(s)) => s
              _ => return Err("labels[" + i.to_string() + "].cell 必须是字符串")
            }
            let kind = match m.get("kind") {
              Some(@json.Json::String(s)) => s
              Some(_) => return Err("labels[" + i.to_string() + "].kind 必须是字符串")
              None => "row"
            }
            let layer = match m.get("layerId") {
              Some(@json.Json::String(s)) => s
              Some(_) =>
                return Err("labels[" + i.to_string() + "].layerId 必须是字符串")
              None => ""
            }
            out.push({ name, cell_id: cell, kind, layer_id: layer })
          }
          _ =>
            return Err("labels[" + i.to_string() + "] 必须是对象 {name,cell,kind}")
        }
        i = i + 1
      }
      Ok(out)
    }
    Some(_) => Err("字段 labels 必须是数组")
  }
}

///|
fn r21_read_overlays(
  req : Map[String, @json.Json],
) -> Result[Map[String, Array[CurveSpec]], String] {
  let out : Map[String, Array[CurveSpec]] = Map([])
  match req.get("overlays") {
    None | Some(@json.Json::Null) => Ok(out)
    Some(@json.Json::Object(m)) => {
      for cell_id, jv in m {
        match jv {
          @json.Json::Array(arr) => {
            let specs : Array[CurveSpec] = []
            let mut i = 0
            for item in arr {
              match item {
                @json.Json::Object(lm) => {
                  let expr = match lm.get("expr") {
                    Some(@json.Json::String(s)) => s
                    _ => ""
                  }
                  if expr.trim() != "" {
                    let expr_trim = expr.trim().to_owned()
                    let name = match lm.get("name") {
                      Some(@json.Json::String(s)) =>
                        if s.trim() == "" {
                          expr_trim
                        } else {
                          s.trim().to_owned()
                        }
                      _ => expr_trim
                    }
                    let id = match lm.get("id") {
                      Some(@json.Json::String(s)) =>
                        if s == "" { "u_" + i.to_string() } else { s }
                      _ => "u_" + i.to_string()
                    }
                    let color = match lm.get("color") {
                      Some(@json.Json::String(s)) => s
                      _ => ""
                    }
                    let style = match lm.get("style") {
                      Some(@json.Json::String(s)) =>
                        if s == "solid" || s == "dashed" || s == "dotted" {
                          s
                        } else {
                          "solid"
                        }
                      _ => "solid"
                    }
                    let hidden = match lm.get("hidden") {
                      Some(@json.Json::True) => true
                      _ => false
                    }
                    specs.push({ id, name, expr: expr_trim, color, style, hidden })
                  }
                }
                _ => ()
              }
              i = i + 1
            }
            if specs.length() > 0 {
              out[cell_id] = specs
            }
          }
          _ => return Err("overlays." + cell_id + " 必须是图层数组")
        }
      }
      Ok(out)
    }
    Some(_) => Err("字段 overlays 必须是对象 {cellId: [图层]}")
  }
}

///|
fn r21_read_curve_zoom(
  req : Map[String, @json.Json],
) -> Result[Map[String, (Double, Double)], String] {
  let out : Map[String, (Double, Double)] = Map([])
  match req.get("curveZoom") {
    None | Some(@json.Json::Null) => Ok(out)
    Some(@json.Json::Object(m)) => {
      for cell_id, jv in m {
        match jv {
          @json.Json::Array(arr) =>
            if arr.length() == 2 {
              match (arr[0], arr[1]) {
                (@json.Json::Number(lo, ..), @json.Json::Number(hi, ..)) =>
                  if lo.is_finite() && hi.is_finite() && hi > lo {
                    out[cell_id] = (lo, hi)
                  } else {
                    return Err(
                      "curveZoom." + cell_id + " 需要有限且 lo < hi 的数值",
                    )
                  }
                _ =>
                  return Err(
                    "curveZoom." + cell_id + " 必须是 [lo, hi] 数值数组",
                  )
              }
            } else {
              return Err("curveZoom." + cell_id + " 必须是 [lo, hi] 数值数组")
            }
          _ => return Err("curveZoom." + cell_id + " 必须是 [lo, hi] 数值数组")
        }
      }
      Ok(out)
    }
    Some(_) => Err("字段 curveZoom 必须是对象 {cellId: [lo, hi]}")
  }
}

///|
fn r21_read_sampling(req : Map[String, @json.Json]) -> SamplingOptions {
  let mut opts : SamplingOptions = {
    tolerance: r2_sampling_tolerance(),
    max_samples: r2_sampling_max_samples(),
  }
  match req.get("sampling") {
    Some(@json.Json::Object(m)) => {
      match m.get("tolerance") {
        Some(@json.Json::Number(d, ..)) =>
          if d.is_finite() && d > 0.0 && d <= 0.1 {
            opts = { tolerance: d, max_samples: opts.max_samples }
          }
        _ => ()
      }
      match m.get("maxSamples") {
        Some(@json.Json::Number(d, ..)) =>
          if d.is_finite() && d >= 16.0 && d <= 65536.0 {
            opts = {
              tolerance: opts.tolerance,
              max_samples: d.to_int(),
            }
          }
        _ => ()
      }
    }
    _ => ()
  }
  opts
}

///|
fn r21_labels_to_json(labels : Array[LabelInfo]) -> @json.Json {
  let arr : Array[@json.Json] = []
  for l in labels {
    let o : Map[String, @json.Json] = Map([])
    o["name"] = jstr(l.name)
    o["cell"] = jstr(l.cell_id)
    o["kind"] = jstr(l.kind)
    if l.layer_id != "" {
      o["layerId"] = jstr(l.layer_id)
    }
    arr.push(@json.Json::object(o))
  }
  @json.Json::array(arr)
}

///|
/// R3.1 解析 run 请求的 datasets 对象:{名称: {format,text,delimiter,hasHeader,missing,columns}}。
/// 字段形状错误 -> file 诊断(不执行)。
fn r31_read_datasets(
  req : Map[String, @json.Json],
) -> Result[Array[DatasetSpec], String] {
  let out : Array[DatasetSpec] = []
  match req.get("datasets") {
    None | Some(@json.Json::Null) => Ok(out)
    Some(@json.Json::Object(m)) => {
      for name, jv in m {
        let dm = match jv {
          @json.Json::Object(x) => x
          _ => return Err("datasets." + name + " 必须是对象")
        }
        let text = match dm.get("text") {
          Some(@json.Json::String(s)) => s
          _ => return Err("datasets." + name + ".text 必须是字符串")
        }
        let format = match dm.get("format") {
          Some(@json.Json::String(s)) => s
          Some(_) => return Err("datasets." + name + ".format 必须是字符串")
          None => "auto"
        }
        let delimiter = match dm.get("delimiter") {
          Some(@json.Json::String(s)) => s
          Some(_) => return Err("datasets." + name + ".delimiter 必须是字符串")
          None => ""
        }
        let has_header = match dm.get("hasHeader") {
          Some(@json.Json::True) => true
          Some(@json.Json::False) => false
          Some(_) => return Err("datasets." + name + ".hasHeader 必须是布尔值")
          None => true
        }
        let missing : Array[String] = []
        match dm.get("missing") {
          None | Some(@json.Json::Null) => ()
          Some(@json.Json::Array(a)) =>
            for it in a {
              match it {
                @json.Json::String(s) => missing.push(s)
                _ =>
                  return Err(
                    "datasets." + name + ".missing 必须是字符串数组",
                  )
              }
            }
          Some(_) =>
            return Err("datasets." + name + ".missing 必须是字符串数组")
        }
        let columns : Array[DatasetColumnSpec] = []
        match dm.get("columns") {
          None | Some(@json.Json::Null) => ()
          Some(@json.Json::Array(a)) => {
            let mut ci = 0
            for it in a {
              match it {
                @json.Json::Object(cm) => {
                  let source = match cm.get("source") {
                    Some(@json.Json::String(s)) => s
                    Some(_) =>
                      return Err(
                        "datasets." + name + ".columns[" + ci.to_string() +
                        "].source 必须是字符串",
                      )
                    None => ""
                  }
                  let cname = match cm.get("name") {
                    Some(@json.Json::String(s)) => s
                    Some(_) =>
                      return Err(
                        "datasets." + name + ".columns[" + ci.to_string() +
                        "].name 必须是字符串",
                      )
                    None => ""
                  }
                  let unit = match cm.get("unit") {
                    Some(@json.Json::String(s)) => s
                    Some(_) =>
                      return Err(
                        "datasets." + name + ".columns[" + ci.to_string() +
                        "].unit 必须是字符串",
                      )
                    None => ""
                  }
                  let error_of = match cm.get("errorOf") {
                    Some(@json.Json::String(s)) => s
                    Some(@json.Json::Null) => ""
                    Some(_) =>
                      match cm.get("error_of") {
                        Some(@json.Json::String(s)) => s
                        _ =>
                          return Err(
                            "datasets." + name + ".columns[" +
                            ci.to_string() + "].errorOf 必须是字符串",
                          )
                      }
                    None =>
                      match cm.get("error_of") {
                        Some(@json.Json::String(s)) => s
                        _ => ""
                      }
                  }
                  let ignore = match cm.get("ignore") {
                    Some(@json.Json::True) => true
                    Some(@json.Json::False) => false
                    Some(_) =>
                      return Err(
                        "datasets." + name + ".columns[" + ci.to_string() +
                        "].ignore 必须是布尔值",
                      )
                    None => false
                  }
                  columns.push({
                    source,
                    name: cname,
                    unit,
                    error_of,
                    ignore,
                  })
                }
                _ =>
                  return Err(
                    "datasets." + name + ".columns[" + ci.to_string() +
                    "] 必须是对象",
                  )
              }
              ci += 1
            }
          }
          Some(_) =>
            return Err("datasets." + name + ".columns 必须是数组")
        }
        out.push({
          name,
          format,
          text,
          delimiter,
          has_header,
          missing,
          columns,
        })
      }
      Ok(out)
    }
    Some(_) => Err("字段 datasets 必须是对象 {名称:数据集}")
  }
}

///|
fn r21_build_run_options(
  req : Map[String, @json.Json],
) -> Result[RunOptions, String] {
  let labels = match r21_read_labels(req) {
    Ok(x) => x
    Err(msg) => return Err(msg)
  }
  let overlays = match r21_read_overlays(req) {
    Ok(x) => x
    Err(msg) => return Err(msg)
  }
  let zoom = match r21_read_curve_zoom(req) {
    Ok(x) => x
    Err(msg) => return Err(msg)
  }
  let datasets = match r31_read_datasets(req) {
    Ok(x) => x
    Err(msg) => return Err(msg)
  }
  Ok({
    labels,
    overlays,
    curve_zoom: zoom,
    sampling: r21_read_sampling(req),
    datasets,
  })
}

///|
/// R4.0 求值上下文可选字段:docId(字符串)与 propagation(字符串或字符串数组)。
/// 未知方法名返回 file 级错误;已知但未实现的方法交由 run 入口给出 unsupported 诊断。
fn r40_read_eval_options(
  req : Map[String, @json.Json],
) -> Result[EvalOptions, String] {
  let def = r40_default_eval_options()
  let doc_id = match req.get("docId") {
    None | Some(@json.Json::Null) => ""
    Some(@json.Json::String(s)) => s
    Some(_) => return Err("字段 docId 必须是字符串")
  }
  let propagation = match req.get("propagation") {
    None | Some(@json.Json::Null) => def.propagation
    Some(@json.Json::String(s)) =>
      match r40_parse_propagation_method(s) {
        Some(m) =>
          {
            methods: [m],
            max_sources: def.propagation.max_sources,
            sample_count: def.propagation.sample_count,
            budget: def.propagation.budget,
            taylor_order: def.propagation.taylor_order,
          }
        None => return Err("未知的传播方法「" + s + "」")
      }
    Some(@json.Json::Array(items)) => {
      if items.length() == 0 {
        return Err("字段 propagation 数组不能为空")
      }
      let methods : Array[PropagationMethod] = []
      for it in items {
        match it {
          @json.Json::String(s) =>
            match r40_parse_propagation_method(s) {
              Some(m) => methods.push(m)
              None => return Err("未知的传播方法「" + s + "」")
            }
          _ => return Err("字段 propagation 数组元素必须是字符串")
        }
      }
      {
        methods,
        max_sources: def.propagation.max_sources,
        sample_count: def.propagation.sample_count,
        budget: def.propagation.budget,
        taylor_order: def.propagation.taylor_order,
      }
    }
    Some(_) => return Err("字段 propagation 必须是字符串或字符串数组")
  }
  Ok({
    doc_id,
    propagation,
    reliability_limit: def.reliability_limit,
    max_operations: def.max_operations,
  })
}

///|
fn handle_run(req : Map[String, @json.Json]) -> String {
  match language_error(req, true) {
    Some(d) => run_failure_response([], [d])
    None =>
      match parse_cells(req) {
        Err(msg) =>
          run_failure_response([], [
            file_diag(
              msg, "请求示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"}]}",
            ),
          ])
        Ok(cells) =>
          match r21_build_run_options(req) {
            Err(msg) =>
              run_failure_response([], [
                file_diag(
                  msg,
                  "R2.1 可选字段 labels/overlays/curveZoom 形状见 docs/R2.1-CONTRACT.md §7",
                ),
              ])
            Ok(opts) =>
              match r40_read_eval_options(req) {
                Err(msg) =>
                  run_failure_response([], [
                    file_diag(
                      msg,
                      "propagation 可选值:linear_covariance|taylor|monte_carlo|interval|affine",
                    ),
                  ])
                Ok(eval_opts) => {
                  let outcome = run_cells_with_eval_options(cells, opts, eval_opts)
                  let results = outcome.results.map(fn(r) { cell_result_to_json(r) })
                  if outcome.errors.length() == 0 {
                    let fields : Array[(String, @json.Json)] = [
                      ("ok", jbool(true)),
                      ("results", @json.Json::array(results)),
                    ]
                    if outcome.labels.length() > 0 {
                      fields.push(("labels", r21_labels_to_json(outcome.labels)))
                    }
                    if outcome.warnings.length() > 0 {
                    fields.push(
                      (
                        "warnings",
                        @json.Json::array(
                          outcome.warnings.map(fn(d) { diag_to_json(d) }),
                        ),
                      ),
                    )
                  }
                  jobj(fields).stringify()
                  } else {
                    run_failure_response(results, outcome.errors)
                  }
                }
              }
          }
      }
  }
}

///|
fn handle_latex(req : Map[String, @json.Json]) -> String {
  match language_error(req, true) {
    Some(d) => errors_only_response([d])
    None =>
      match parse_cells(req) {
        Err(msg) =>
          errors_only_response([
            file_diag(
              msg, "latex 请求与 run 相同:{\"op\":\"latex\",\"language\":\"0.1\",\"cells\":[...]}",
            ),
          ])
        Ok(cells) => {
          let items : Array[@json.Json] = []
          for c in cells {
            match latex_of_source(c.id, c.source) {
              Ok(s) =>
                items.push(jobj([("id", jstr(c.id)), ("latex", jstr(s))]))
              // 单格失败只影响该格:整体 ok 仍为 true,该项带 error 字段。
              Err(d) =>
                items.push(
                  jobj([("id", jstr(c.id)), ("error", diag_to_json(d))]),
                )
            }
          }
          jobj([("ok", jbool(true)), ("latex", @json.Json::array(items))]).stringify()
        }
      }
  }
}

///|
fn unit_error_code(msg : String) -> String {
  if msg.contains("未知") || msg.contains("单位名") {
    "undefined"
  } else if msg.contains("量纲") {
    "dimension"
  } else {
    "syntax"
  }
}

///|
fn convert_error(code : String, message : String, hint : String) -> String {
  errors_only_response([
    { code, cell: "convert", line: 1, col_start: 1, col_end: 1, message, hint, },
  ])
}

///|
/// 解析单位串:空串按无量纲空原子表处理,其余交给 A 的 parse_unit_atoms。
fn parse_unit_field(text : String) -> Result[Array[UnitAtom], String] {
  if text.trim().is_empty() {
    Ok([])
  } else {
    parse_unit_atoms(text)
  }
}

///|
fn handle_convert(req : Map[String, @json.Json]) -> String {
  match language_error(req, false) {
    Some(d) => errors_only_response([d])
    None => {
      let mm = match req.get("measure") {
        Some(@json.Json::Object(m)) => m
        Some(_) =>
          return convert_error(
            "file", "字段 measure 必须是对象 {value,uncertainty,unit}", "示例:{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"mm\"}",
          )
        None =>
          return convert_error(
            "file", "convert 请求缺少字段 measure", "示例:{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"mm\"}",
          )
      }
      let value = match mm.get("value") {
        Some(@json.Json::Number(d, ..)) => d
        _ =>
          return convert_error(
            "file", "measure.value 必须是 JSON 数字", "示例:{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"}",
          )
      }
      let uncertainty = match mm.get("uncertainty") {
        None => 0.0
        Some(@json.Json::Number(d, ..)) => d
        Some(_) =>
          return convert_error(
            "file", "measure.uncertainty 必须是 JSON 数字", "省略 uncertainty 视作 0",
          )
      }
      if uncertainty < 0.0 {
        return convert_error(
          "domain", "不确定度不能为负", "uncertainty 应为非负数值",
        )
      }
      let unit = match mm.get("unit") {
        Some(@json.Json::String(s)) => s
        _ =>
          return convert_error(
            "file", "measure.unit 必须是字符串", "示例:\"cm\"、\"g/cm^3\"",
          )
      }
      let target = match req.get("target") {
        Some(@json.Json::String(s)) => s
        _ =>
          return convert_error(
            "file", "convert 请求缺少字符串字段 target", "示例:\"mm^3\"、\"g/cm^3\"",
          )
      }
      let src_atoms = match parse_unit_field(unit) {
        Ok(a) => a
        Err(msg) =>
          return convert_error(
            unit_error_code(msg),
            msg,
            "源单位无法解析",
          )
      }
      let tgt_atoms = match parse_unit_field(target) {
        Ok(a) => a
        Err(msg) =>
          return convert_error(
            unit_error_code(msg),
            msg,
            "目标单位无法解析",
          )
      }
      let m = match measure_make(value, uncertainty, src_atoms, "convert") {
        Ok(m) => m
        Err(msg) =>
          return convert_error(
            unit_error_code(msg),
            msg,
            "measure 无法构造",
          )
      }
      let converted = match m_convert(m, tgt_atoms) {
        Ok(x) => x
        Err(msg) =>
          return convert_error(
            unit_error_code(msg),
            msg,
            "换算要求源单位与目标单位量纲一致",
          )
      }
      let (cv, cu, cunit) = m_display(converted)
      jobj([
        ("ok", jbool(true)),
        (
          "measure",
          jobj([
            ("value", jnum(cv)),
            ("uncertainty", jnum(cu)),
            ("unit", jstr(cunit)),
          ]),
        ),
      ]).stringify()
    }
  }
}

///|
/// 把 JSON 对象读成 String → String 映射(忽略非字符串值),用于 LaTeX 选项。
fn r2_read_str_map(j : @json.Json?) -> Map[String, String] {
  let m : Map[String, String] = Map([])
  match j {
    Some(@json.Json::Object(o)) =>
      for k, v in o {
        match v {
          @json.Json::String(s) => m[k] = s
          _ => ()
        }
      }
    _ => ()
  }
  m
}

///|
/// 把 JSON 数组读成字符串数组(忽略非字符串项)。
fn r2_read_str_array(j : @json.Json?) -> Array[String] {
  let out : Array[String] = []
  match j {
    Some(@json.Json::Array(a)) =>
      for item in a {
        match item {
          @json.Json::String(s) => out.push(s)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
/// 解析 table_latex 的 options 字段(全部可省略;形状不对的字段忽略)。
fn parse_table_latex_options(req : Map[String, @json.Json]) -> TableLatexOptions {
  let def = r2_latex_options_default()
  match req.get("options") {
    Some(@json.Json::Object(o)) => {
      let ud = match o.get("uncertaintyDigits") {
        Some(@json.Json::Number(d, ..)) =>
          if d >= 1.0 && d <= 6.0 && d == d.to_int().to_double() {
            d.to_int()
          } else {
            def.uncertainty_digits
          }
        _ => def.uncertainty_digits
      }
      let notation = match o.get("notation") {
        Some(@json.Json::String(s)) =>
          if s == "plain" || s == "sci" || s == "auto" {
            s
          } else {
            def.notation
          }
        _ => def.notation
      }
      let title = match o.get("title") {
        Some(@json.Json::String(s)) => s
        _ => ""
      }
      {
        hidden: r2_read_str_array(o.get("hidden")),
        titles: r2_read_str_map(o.get("titles")),
        formats: r2_read_str_map(o.get("formats")),
        align: r2_read_str_map(o.get("align")),
        uncertainty_digits: ud,
        notation,
        title,
      }
    }
    _ => def
  }
}

///|
/// op = "table_latex":从 cells 中重放并找到 table 结果,按显示层选项导出 UTF-8 LaTeX
/// tabular(纯核心函数 r2_table_latex)。请求:
///   {"op":"table_latex","language":"0.1","cells":[...],"tableId":"c_x",
///    "options":{"hidden":["n"],"titles":{"c1":"位置"},"formats":{"c2":"fixed:2"},
///               "align":{"c0":"center"},"uncertaintyDigits":2,"notation":"auto"}}
/// 响应:{ok:true,tableId,latex} 或 {ok:false,errors}。
/// 只做显示导出,不修改任何单元格、不触发提交;隐藏列/缺测/未选中不输出数值。
fn handle_table_latex(req : Map[String, @json.Json]) -> String {
  match language_error(req, false) {
    Some(d) => errors_only_response([d])
    None =>
      match parse_cells(req) {
        Err(msg) =>
          errors_only_response([
            file_diag(
              msg, "table_latex 请求与 run 相同,另可带 tableId 与 options:{\"op\":\"table_latex\",\"language\":\"0.1\",\"cells\":[...],\"tableId\":\"c_x\",\"options\":{\"hidden\":[\"n\"]}}",
            ),
          ])
        Ok(cells) => {
          let outcome = run_cells(cells)
          let want = match req.get("tableId") {
            Some(@json.Json::String(s)) => s
            _ => ""
          }
          let tables : Array[(String, TableData)] = []
          for r in outcome.results {
            match r.value {
              VTable(t) => tables.push((r.id, t))
              _ => ()
            }
          }
          let mut picked : (String, TableData)? = None
          if want != "" {
            for pair in tables {
              if pair.0 == want {
                picked = Some(pair)
              }
            }
          } else if tables.length() > 0 {
            picked = Some(tables[tables.length() - 1])
          }
          match picked {
            Some(pair) => {
              let (tid, t) = pair
              let opts = parse_table_latex_options(req)
              let latex = r2_table_latex(t, opts)
              jobj([
                ("ok", jbool(true)),
                ("tableId", jstr(tid)),
                ("latex", jstr(latex)),
              ]).stringify()
            }
            None =>
              if outcome.errors.length() > 0 {
                errors_only_response(outcome.errors)
              } else {
                errors_only_response([
                  file_diag(
                    if want != "" {
                      "tableId「\{want}」没有对应的表格(table)结果"
                    } else {
                      "cells 中没有表格(table)结果可导出"
                    },
                    "请确认包含 table[...] 单元格且能成功求值;可省略 tableId 以取最后一个表格",
                  ),
                ])
              }
          }
        }
      }
  }
}

///|
/// op = "format":仅格式化合法的列表赋值源码;解析失败/非列表赋值原样返回。
/// 请求:{"op":"format","language":"0.1","source":"d={1,2,3}"}
/// 响应:{ok:true, source, changed}。
fn handle_format(req : Map[String, @json.Json]) -> String {
  match language_error(req, false) {
    Some(d) => errors_only_response([d])
    None =>
      match req.get("source") {
        Some(@json.Json::String(src)) => {
          let (out, changed) = r2_format_cell_source(src)
          jobj([
            ("ok", jbool(true)),
            ("source", jstr(out)),
            ("changed", jbool(changed)),
          ]).stringify()
        }
        _ =>
          errors_only_response([
            file_diag(
              "format 请求缺少字符串字段 source",
              "示例:{\"op\":\"format\",\"language\":\"0.1\",\"source\":\"d={1,2,3}\"}",
            ),
          ])
      }
  }
}

///|
/// op = "import_preview":原始 CSV/TSV 文本 -> 预览(列统计/缺测/原始行号/样本)。
/// 请求:{op,language?,format?,text,delimiter?,hasHeader?,missing?,maxRows?}
fn handle_import_preview(req : Map[String, @json.Json]) -> String {
  let text = match req.get("text") {
    Some(@json.Json::String(s)) => s
    _ =>
      return errors_only_response([
        file_diag(
          "import_preview 请求缺少字符串字段 text",
          "示例:{\"op\":\"import_preview\",\"format\":\"csv\",\"text\":\"t,y\\n0,1\"}",
        ),
      ])
  }
  let format = match req.get("format") {
    Some(@json.Json::String(s)) => s
    Some(_) =>
      return errors_only_response([
        file_diag("format 必须是字符串(csv/tsv/auto)", ""),
      ])
    None => "auto"
  }
  let delimiter = match req.get("delimiter") {
    Some(@json.Json::String(s)) => s
    Some(_) =>
      return errors_only_response([
        file_diag("delimiter 必须是字符串", ""),
      ])
    None => ""
  }
  let has_header = match req.get("hasHeader") {
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    Some(_) =>
      return errors_only_response([
        file_diag("hasHeader 必须是布尔值", ""),
      ])
    None => true
  }
  let missing = r2_read_str_array(req.get("missing"))
  let max_rows = match req.get("maxRows") {
    Some(@json.Json::Number(d, ..)) =>
      if d.is_finite() && d >= 1.0 && d <= 200.0 {
        d.to_int()
      } else {
        20
      }
    _ => 20
  }
  match @lang.r31_preview_raw(format, text, delimiter, has_header, missing, max_rows) {
    Err(msg) =>
      errors_only_response([file_diag(msg, "检查 CSV/TSV 文本、格式与分隔符设置")])
    Ok(pv) => {
      let cols : Array[@json.Json] = []
      for c in pv.columns {
        let co : Map[String, @json.Json] = Map([])
        co["index"] = jnum(c.index.to_double())
        co["header"] = jstr(c.header)
        co["headerName"] = jstr(c.header_name)
        co["headerUnit"] = jstr(c.header_unit)
        co["name"] = jstr(c.name)
        co["kind"] = jstr(c.kind)
        co["nonMissing"] = jnum(c.non_missing.to_double())
        co["missing"] = jnum(c.missing.to_double())
        co["numeric"] = jnum(c.numeric.to_double())
        co["text"] = jnum(c.text.to_double())
        let smp : Array[@json.Json] = []
        for s in c.samples {
          smp.push(jstr(s))
        }
        co["samples"] = @json.Json::array(smp)
        match c.min {
          Some(v) => co["min"] = jnum(v)
          None => co["min"] = @json.Json::null()
        }
        match c.max {
          Some(v) => co["max"] = jnum(v)
          None => co["max"] = @json.Json::null()
        }
        cols.push(@json.Json::object(co))
      }
      let rows : Array[@json.Json] = []
      for r in pv.rows {
        let cells : Array[@json.Json] = []
        for cell in r.cells {
          let co : Map[String, @json.Json] = Map([])
          co["raw"] = jstr(cell.raw)
          co["missing"] = jbool(cell.missing)
          co["numeric"] = jbool(cell.numeric)
          co["text"] = jbool(cell.text)
          cells.push(@json.Json::object(co))
        }
        rows.push(
          jobj([
            ("line", jnum(r.line.to_double())),
            ("cells", @json.Json::array(cells)),
          ]),
        )
      }
      let hdr : Array[@json.Json] = []
      for h in pv.header {
        hdr.push(jstr(h))
      }
      let warns : Array[@json.Json] = []
      for w in pv.warnings {
        warns.push(jstr(w))
      }
      let preview : Map[String, @json.Json] = Map([])
      preview["format"] = jstr(pv.format)
      preview["delimiterName"] = jstr(pv.delimiter_name)
      preview["delimiter"] = jstr(pv.delimiter)
      preview["header"] = @json.Json::array(hdr)
      preview["columns"] = @json.Json::array(cols)
      preview["rows"] = @json.Json::array(rows)
      preview["totalRecords"] = jnum(pv.total_records.to_double())
      preview["dataRows"] = jnum(pv.data_rows.to_double())
      preview["warnings"] = @json.Json::array(warns)
      jobj([
        ("ok", jbool(true)),
        ("preview", @json.Json::object(preview)),
      ]).stringify()
    }
  }
}

///|
fn r31_parse_json_opt(text : String) -> @json.Json {
  let parsed = Ok(@json.parse(text)) catch { e => Err(e) }
  match parsed {
    Ok(j) => j
    Err(_) => @json.Json::null()
  }
}

///|
/// op = "run_batch":批量运行多个独立请求;单项失败不影响其他项(每项独立空环境)。
/// items 可为 [{id, cells, datasets?...}] 或 [{id, request:{...run 请求...}}]。
fn handle_run_batch(req : Map[String, @json.Json]) -> String {
  let arr = match req.get("items") {
    Some(@json.Json::Array(a)) => a
    _ =>
      return errors_only_response([
        file_diag(
          "run_batch 请求缺少数组字段 items",
          "示例:{\"op\":\"run_batch\",\"items\":[{\"id\":\"a\",\"cells\":[{\"id\":\"c1\",\"source\":\"x=2\"}]}]}",
        ),
      ])
  }
  let out_items : Array[@json.Json] = []
  let mut all_ok = true
  let mut idx = 0
  for item in arr {
    let (id, item_req) = match item {
      @json.Json::Object(m) => {
        let iid = match m.get("id") {
          Some(@json.Json::String(s)) => s
          _ => idx.to_string()
        }
        let rq = match m.get("request") {
          Some(@json.Json::Object(rm)) => rm
          _ => m
        }
        (iid, Some(rq))
      }
      _ => (idx.to_string(), None)
    }
    match item_req {
      None => {
        all_ok = false
        let err = diag_to_json(
          file_diag(
            "run_batch.items[" + idx.to_string() + "] 必须是对象",
            "每项包含 id 与 cells(或 request)",
          ),
        )
        out_items.push(
          jobj([
            ("id", jstr(id)),
            ("ok", jbool(false)),
            ("results", @json.Json::array([])),
            ("errors", @json.Json::array([err])),
          ]),
        )
      }
      Some(rq) => {
        let run_req : Map[String, @json.Json] = Map([])
        for k, v in rq {
          run_req[k] = v
        }
        if !rq.contains("op") {
          run_req["op"] = jstr("run")
        }
        if !rq.contains("language") {
          run_req["language"] = jstr("0.1")
        }
        let resp_text = match run_req.get("op") {
          Some(@json.Json::String("run")) => handle_run(run_req)
          _ => handle_request(@json.Json::object(run_req).stringify())
        }
        let parsed = r31_parse_json_opt(resp_text)
        let mut item_ok = false
        let mut results : Array[@json.Json] = []
        let mut errors : Array[@json.Json] = []
        match parsed {
          @json.Json::Object(pm) => {
            item_ok = match pm.get("ok") {
              Some(@json.Json::True) => true
              _ => false
            }
            match pm.get("results") {
              Some(@json.Json::Array(a)) => results = a
              _ => ()
            }
            match pm.get("errors") {
              Some(@json.Json::Array(a)) => errors = a
              _ => ()
            }
          }
          _ => ()
        }
        if !item_ok {
          all_ok = false
        }
        out_items.push(
          jobj([
            ("id", jstr(id)),
            ("ok", jbool(item_ok)),
            ("results", @json.Json::array(results)),
            ("errors", @json.Json::array(errors)),
          ]),
        )
      }
    }
    idx += 1
  }
  jobj([
    ("ok", jbool(all_ok)),
    ("items", @json.Json::array(out_items)),
  ]).stringify()
}

///|
/// CLI --batch:输入 JSON 数组(每项为一整份 run 请求),包装为 run_batch 响应。
pub fn handle_batch_array(text : String) -> String {
  let parsed = Ok(@json.parse(text)) catch { _ => Err(()) }
  match parsed {
    Ok(@json.Json::Array(arr)) => {
      let req : Map[String, @json.Json] = Map([])
      req["op"] = jstr("run_batch")
      req["language"] = jstr("0.1")
      req["items"] = @json.Json::array(arr)
      handle_run_batch(req)
    }
    Ok(_) =>
      errors_only_response([
        file_diag(
          "--batch 输入必须是 JSON 数组(每项为一个 run 请求对象)",
          "示例:[{\"op\":\"run\",\"cells\":[{\"id\":\"a\",\"source\":\"x=2\"}]}]",
        ),
      ])
    Err(_) =>
      errors_only_response([
        file_diag("--batch 输入不是有效的 JSON", "请检查引号、逗号与括号是否配对"),
      ])
  }
}

///|
fn dispatch(req : Map[String, @json.Json]) -> String {
  match req.get("op") {
    Some(@json.Json::String(op)) =>
      if op == "run" {
        handle_run(req)
      } else if op == "latex" {
        handle_latex(req)
      } else if op == "convert" {
        handle_convert(req)
      } else if op == "table_latex" {
        handle_table_latex(req)
      } else if op == "format" {
        handle_format(req)
      } else if op == "import_preview" {
        handle_import_preview(req)
      } else if op == "run_batch" {
        handle_run_batch(req)
      } else if op == "r331_probe" {
        @lang.r331_probe_json(@json.Json::object(req).stringify())
      } else {
        errors_only_response([
          file_diag(
            "不支持的 op:" + op,
            "支持 run、latex、convert、table_latex、format、import_preview、run_batch",
          ),
        ])
      }
    Some(_) =>
      errors_only_response([
        file_diag("字段 op 必须是字符串", "示例:\"op\":\"run\""),
      ])
    None =>
      errors_only_response([
        file_diag(
          "请求缺少字段 op", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}",
        ),
      ])
  }
}

///|
/// JSON 协议总入口:解析请求 JSON 并按 op 分派。
/// 任何输入都返回一条合法 JSON 字符串(绝不抛出、绝不崩溃)。
pub fn handle_request(request_json : String) -> String {
  // R2.1 导出协议(figure_tikz / report_latex):由导出模块自行解析;非导出 op → None。
  match r2_handle_export_request(request_json) {
    Some(resp) => return resp
    None => ()
  }
  let parsed = Ok(@json.parse(request_json)) catch { e => Err(e) }
  match parsed {
    Ok(@json.Json::Object(req)) => dispatch(req)
    Ok(_) =>
      errors_only_response([
        file_diag(
          "请求必须是 JSON 对象", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}",
        ),
      ])
    Err(_) =>
      errors_only_response([
        file_diag(
          "请求不是有效的 JSON", "请检查引号、逗号与括号是否配对;输入必须是 UTF-8 文本",
        ),
      ])
  }
}

///|
/// 批量文本入口用:共享类型 CellInput 的字段只允许 core 包内构造,
/// 因此由协议层提供这个工厂函数给 src/batch 使用。
pub fn make_cell_input(id : String, source : String) -> CellInput {
  { id, source, }
}

///|
/// 判断 handle_request 响应是否为成功(供批量入口 --json 决定退出码)。
pub fn response_is_ok(response_json : String) -> Bool {
  let parsed = Ok(@json.parse(response_json)) catch { e => Err(e) }
  match parsed {
    Ok(@json.Json::Object(m)) =>
      match m.get("ok") {
        Some(@json.Json::True) => true
        _ => false
      }
    _ => false
  }
}
