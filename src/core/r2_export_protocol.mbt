// R2.1 导出协议封装(Agent B):
//   op "figure_tikz"  → {ok:true, mode, tikz, snippet, standalone, warnings, unresolved}
//   op "report_latex" → {ok:true, tex, warnings, unresolved}
//   其它 op            → None(交回 protocol.mbt 的通用分派)
// 失败 → {ok:false, errors:[{code:"params"|"file", message, hint}]}。
//
// 唯一对外入口:r2_handle_export_request(request_json : String) -> String?。
// 主代理在 handle_request/dispatch 中优先调用;本文件不改 protocol.mbt。
// 请求 JSON 重新解析一遍(协议层需要按 op 早退);任何形状错误都转成
// {ok:false,errors} 而不抛出。语言版本与 run/latex 一致:必须是 "0.1"。

// ======================= 响应 JSON 小工具 =======================

///|
fn rx_jstr(s : String) -> @json.Json {
  @json.Json::string(s)
}

///|
fn rx_jbool(b : Bool) -> @json.Json {
  @json.Json::boolean(b)
}

///|
fn rx_jobj(fields : Array[(String, @json.Json)]) -> @json.Json {
  let m : Map[String, @json.Json] = Map([])
  for pair in fields {
    m[pair.0] = pair.1
  }
  @json.Json::object(m)
}

///|
fn rx_jstr_array(a : Array[String]) -> @json.Json {
  @json.Json::array(a.map(fn(s) { rx_jstr(s) }))
}

///|
fn rx_error_json(e : R2ExportError) -> @json.Json {
  rx_jobj([
    ("code", rx_jstr(e.code)),
    ("message", rx_jstr(e.message)),
    ("hint", rx_jstr(e.hint)),
  ])
}

///|
fn rx_errors_response(errs : Array[R2ExportError]) -> String {
  rx_jobj([
    ("ok", rx_jbool(false)),
    ("errors", @json.Json::array(errs.map(fn(e) { rx_error_json(e) }))),
  ]).stringify()
}

///|
/// 失败响应(单项;用于请求级形状错误)。
fn rx_one_error(code : String, message : String, hint : String) -> String {
  rx_errors_response([rx_err(code, message, hint)])
}

///|
/// unresolved 项 → JSON:{name, where, reason[, key][, included]}。
fn rx_unresolved_json(u : R2ExportUnresolved) -> @json.Json {
  let fields : Array[(String, @json.Json)] = [
    ("name", rx_jstr(u.name)),
    ("where", rx_jstr(u.at)),
  ]
  if !u.key.is_empty() {
    fields.push(("key", rx_jstr(u.key)))
  }
  match u.included {
    Some(b) => fields.push(("included", rx_jbool(b)))
    None => ()
  }
  fields.push(("reason", rx_jstr(u.reason)))
  rx_jobj(fields)
}

///|
fn rx_unresolved_array(a : Array[R2ExportUnresolved]) -> @json.Json {
  @json.Json::array(a.map(fn(u) { rx_unresolved_json(u) }))
}

// ======================= 请求级校验 =======================

///|
/// language 必须为 "0.1"(与 run/latex 相同;缺失/非字符串/版本不符 → file)。
fn rx_language_error(
  req : Map[String, @json.Json],
  op : String,
) -> R2ExportError? {
  match req.get("language") {
    Some(@json.Json::String(s)) =>
      if s == "0.1" {
        None
      } else {
        Some(
          rx_err(
            "file",
            "不支持的 language 版本 " + s + ":本实现只支持 \"0.1\"",
            "把 language 改为 \"0.1\"",
          ),
        )
      }
    Some(_) =>
      Some(
        rx_err(
          "file",
          "字段 language 必须是字符串 \"0.1\"",
          "把 language 改为 \"0.1\"",
        ),
      )
    None =>
      Some(
        rx_err(
          "file",
          "请求缺少字段 language(应为 \"0.1\")",
          "示例:{\"op\":\"" +
          op +
          "\",\"language\":\"0.1\",\"model\":{…},\"mode\":\"snippet\"}",
        ),
      )
  }
}

// ======================= figure_tikz =======================

///|
/// op=figure_tikz:
///   {"op":"figure_tikz","language":"0.1","model":{…},"mode":"snippet"|"standalone"}
///   - mode 省略 → "snippet";响应总会同时带 tikz / snippet / standalone。
///   - 可选扩展:请求级 "refs" 对象;model 内 "refs" 优先。模型 "key" 可显式
///     指定本图 \label key(合法 ^[A-Za-z0-9_:-]+$ 时)。
///   - 错误:code "file"(请求形状/language/mode)或 "params"(模型内容)。
fn rx_handle_figure_tikz(req : Map[String, @json.Json]) -> String {
  match rx_language_error(req, "figure_tikz") {
    Some(e) => return rx_errors_response([e])
    None => ()
  }
  let mode = match req.get("mode") {
    None => "snippet"
    Some(@json.Json::String(s)) =>
      if s == "snippet" || s == "standalone" {
        s
      } else {
        return rx_one_error(
          "file",
          "字段 mode 只能是 \"snippet\" 或 \"standalone\",收到「" + s + "」",
          "省略 mode 时按 snippet 输出;响应始终同时包含 tikz/snippet/standalone",
        )
      }
    Some(_) =>
      return rx_one_error(
        "file",
        "字段 mode 必须是字符串 \"snippet\" 或 \"standalone\"",
        "省略 mode 时按 snippet 输出",
      )
  }
  let model = match req.get("model") {
    Some(@json.Json::Object(m)) => m
    Some(_) =>
      return rx_one_error(
        "file",
        "字段 model 必须是对象(figure export model)",
        "示例:{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"mode\":\"snippet\",\"model\":{\"xMin\":0,\"xMax\":4,\"yMin\":0,\"yMax\":16,\"scatter\":{…},\"curves\":[…]}}",
      )
    None =>
      return rx_one_error(
        "file",
        "figure_tikz 请求缺少字段 model(应为 figure export model 对象)",
        "示例:{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"model\":{…},\"mode\":\"snippet\"}",
      )
  }
  let req_warnings : Array[String] = []
  let req_refs = rx_parse_refs_json(req.get("refs"), req_warnings)
  let errs : Array[R2ExportError] = []
  let fig = rx_parse_figure(model, req_refs, errs)
  for w in req_warnings {
    fig.warnings.push(w)
  }
  if errs.length() > 0 {
    return rx_errors_response(errs)
  }
  let out = rx_export_figure(fig)
  rx_jobj([
    ("ok", rx_jbool(true)),
    ("mode", rx_jstr(mode)),
    ("tikz", rx_jstr(out.tikz)),
    ("snippet", rx_jstr(out.snippet)),
    ("standalone", rx_jstr(out.standalone)),
    ("warnings", rx_jstr_array(out.warnings)),
    ("unresolved", rx_unresolved_array(out.unresolved)),
  ]).stringify()
}

// ======================= report_latex =======================

///|
/// op=report_latex:
///   {"op":"report_latex","language":"0.1","report":{"title","toc","blocks":[…],"refs":{…}}}
///   - 可选扩展:请求级 "refs"(report.refs 优先);table block 可选 cellId/key;
///     figure block 的 model 同 figure export model(可带 refs/key)。
///   - 响应:{ok:true, tex, warnings, unresolved};tex 是完整可编译文档。
fn rx_handle_report_latex(req : Map[String, @json.Json]) -> String {
  match rx_language_error(req, "report_latex") {
    Some(e) => return rx_errors_response([e])
    None => ()
  }
  let report_obj = match req.get("report") {
    Some(@json.Json::Object(m)) => m
    Some(_) =>
      return rx_one_error(
        "file",
        "字段 report 必须是对象(report model)",
        "report 形如 {\"title\":\"…\",\"toc\":true,\"blocks\":[…],\"refs\":{…}}",
      )
    None =>
      return rx_one_error(
        "file",
        "report_latex 请求缺少字段 report(应为 report model 对象)",
        "示例:{\"op\":\"report_latex\",\"language\":\"0.1\",\"report\":{\"title\":\"…\",\"toc\":true,\"blocks\":[…],\"refs\":{…}}}",
      )
  }
  let req_warnings : Array[String] = []
  let req_refs = rx_parse_refs_json(req.get("refs"), req_warnings)
  let errs : Array[R2ExportError] = []
  let report = rx_parse_report(report_obj, req_refs, errs)
  for w in req_warnings {
    report.warnings.push(w)
  }
  if errs.length() > 0 {
    return rx_errors_response(errs)
  }
  let out = rx_export_report(report)
  rx_jobj([
    ("ok", rx_jbool(true)),
    ("tex", rx_jstr(out.tex)),
    ("warnings", rx_jstr_array(out.warnings)),
    ("unresolved", rx_unresolved_array(out.unresolved)),
  ]).stringify()
}

// ======================= 唯一对外入口 =======================

///|
/// 导出协议分派:解析请求 JSON,只接管 op="figure_tikz" 与 op="report_latex";
/// 其它 op(或非法/非对象 JSON、缺 op、op 非字符串)返回 None,由 protocol.mbt
/// 的通用分派给出既有的"不支持 op"/"无效 JSON"错误。被接管的 op 总是返回
/// Some(合法 JSON 响应字符串:ok=true 或 ok=false+errors),不抛出、不崩溃。
pub fn r2_handle_export_request(request_json : String) -> String? {
  let parsed = Ok(@json.parse(request_json)) catch { e => Err(e) }
  match parsed {
    Ok(@json.Json::Object(req)) =>
      match req.get("op") {
        Some(@json.Json::String(op)) =>
          if op == "figure_tikz" {
            Some(rx_handle_figure_tikz(req))
          } else if op == "report_latex" {
            Some(rx_handle_report_latex(req))
          } else {
            None
          }
        _ => None
      }
    _ => None
  }
}
