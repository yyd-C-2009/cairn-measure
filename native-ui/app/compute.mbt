// Cairn Measure native-ui · 计算请求构建与响应解析
// 计算算法完全复用内核（@protocol.handle_request 或原生 batch --json），
// 此处只负责组装协议请求与把响应转成界面文本。

///|
struct CellErrInfo {
  code : String
  message : String
  hint : String
  line : Int
  c1 : Int
  c2 : Int
}

///|
struct RunOutcome {
  ok : Bool
  results : Map[String, String]
  result_kinds : Map[String, String]
  result_raw : Map[String, @json.Json]
  errors_by_cell : Map[String, Array[CellErrInfo]]
  file_errors : Array[CellErrInfo]
}

///|
fn collect_error_ids(out : RunOutcome) -> Array[String] {
  let ids : Array[String] = []
  for k, _ in out.errors_by_cell {
    ids.push(k)
  }
  ids
}

///|
/// 构建与 Web app.mjs currentRunPayload 对齐的 run 请求（sampling/labels/
/// overlays/settings.datasets；纯数据，不含任何数值算法）。
fn build_run_request(doc : DocModel) -> String {
  let live : Map[String, Bool] = Map([])
  for c in doc.cells {
    live[c.id] = true
  }
  let payload : Map[String, @json.Json] = Map([])
  payload["op"] = @json.Json::string("run")
  payload["language"] = @json.Json::string("0.1")
  let sampling : Map[String, @json.Json] = Map([])
  sampling["tolerance"] = @json.Json::number(0.000001)
  sampling["maxSamples"] = @json.Json::number(4096.0)
  payload["sampling"] = @json.Json::object(sampling)
  let cells_arr : Array[@json.Json] = []
  for c in doc.cells {
    if !c.source.trim().to_owned().is_empty() {
      let cm : Map[String, @json.Json] = Map([])
      cm["id"] = @json.Json::string(c.id)
      cm["source"] = @json.Json::string(c.source)
      cells_arr.push(@json.Json::object(cm))
    }
  }
  payload["cells"] = @json.Json::array(cells_arr)
  match doc.raw_top.get("labels") {
    Some(@json.Json::Array(arr)) => {
      let labels_arr : Array[@json.Json] = []
      for item in arr {
        match item {
          @json.Json::Object(lm) => {
            let origin = get_string_or(lm, "origin", "")
            if origin == "expr" {
              continue
            }
            match json_get_object(lm, "target") {
              Some(tm) => {
                let cell = get_string_or(tm, "cellId", "")
                if cell == "" || !live.contains(cell) {
                  continue
                }
                let name = get_string_or(lm, "name", "")
                let kind = match json_get_string(tm, "kind") {
                  Some(s) if s != "" => s
                  _ => "result"
                }
                let out : Map[String, @json.Json] = Map([])
                out["name"] = @json.Json::string(name)
                out["cell"] = @json.Json::string(cell)
                out["kind"] = @json.Json::string(kind)
                match json_get_string(tm, "layerId") {
                  Some(lid) =>
                    if lid != "" {
                      out["layerId"] = @json.Json::string(lid)
                    }
                  None => ()
                }
                labels_arr.push(@json.Json::object(out))
              }
              None => ()
            }
          }
          _ => ()
        }
      }
      if labels_arr.length() > 0 {
        payload["labels"] = @json.Json::array(labels_arr)
      }
    }
    _ => ()
  }
  match doc.raw_top.get("settings") {
    Some(@json.Json::Object(sm)) => {
      match sm.get("scatterUI") {
        Some(@json.Json::Object(sui)) => {
          let overlays : Map[String, @json.Json] = Map([])
          for cell_id, uiv in sui {
            match uiv {
              @json.Json::Object(ui) => {
                let mode = match json_get_string(ui, "mode") {
                  Some(s) if s != "" => s
                  _ => "formula"
                }
                if mode == "manual" || mode == "table" || !live.contains(cell_id) {
                  continue
                }
                match json_get_array(ui, "layers") {
                  Some(layers) => {
                    let out_layers : Array[@json.Json] = []
                    for lv in layers {
                      match lv {
                        @json.Json::Object(lm) => {
                          let id = match json_get_string(lm, "id") {
                            Some(s) if s != "" => s
                            _ => ""
                          }
                          if id == "" {
                            continue
                          }
                          let expr = get_string_or(lm, "expr", "")
                          let name = match json_get_string(lm, "name") {
                            Some(s) if s != "" => s
                            _ => if expr != "" {
                              expr
                            } else {
                              id
                            }
                          }
                          let color = get_string_or(lm, "color", "")
                          let style = get_string_or(lm, "style", "")
                          let hidden = match lm.get("hidden") {
                            Some(@json.Json::True) => true
                            _ => false
                          }
                          let lo : Map[String, @json.Json] = Map([])
                          lo["id"] = @json.Json::string(id)
                          lo["name"] = @json.Json::string(name)
                          lo["expr"] = @json.Json::string(expr)
                          lo["color"] = @json.Json::string(color)
                          lo["style"] = @json.Json::string(style)
                          lo["hidden"] = @json.Json::boolean(hidden)
                          out_layers.push(@json.Json::object(lo))
                        }
                        _ => ()
                      }
                    }
                    if out_layers.length() > 0 {
                      overlays[cell_id] = @json.Json::array(out_layers)
                    }
                  }
                  None => ()
                }
              }
              _ => ()
            }
          }
          if overlays.size() > 0 {
            payload["overlays"] = @json.Json::object(overlays)
          }
        }
        _ => ()
      }
      match sm.get("datasets") {
        Some(@json.Json::Object(dm)) =>
          if dm.size() > 0 {
            payload["datasets"] = @json.Json::object(dm)
          }
        _ => ()
      }
    }
    _ => ()
  }
  @json.Json::object(payload).stringify()
}

///|
fn get_string_or(m : Map[String, @json.Json], key : String, dflt : String) -> String {
  match json_get_string(m, key) {
    Some(s) => s
    None => dflt
  }
}

///|
fn json_compact(r : @json.Json) -> String {
  r.stringify()
}

///|
fn truncate_text(s : String, max_len : Int) -> String {
  if s.length() <= max_len {
    s
  } else {
    s.substring(start=0, end=max_len) + "…"
  }
}

///|
fn summarize_scalar(r : @json.Json, digits : Int, notation : String) -> String {
  match r {
    @json.Json::Object(m) => {
      let kind = get_string_or(m, "kind", "")
      match kind {
        "int" => get_string_or(m, "value", "0")
        "real" =>
          match json_get_number(m, "value") {
            Some(v) => fmt_real(v, notation)
            None => "—"
          }
        "measure" => {
          let v = match json_get_number(m, "value") {
            Some(x) => x
            None => 0.0
          }
          let u = match json_get_number(m, "uncertainty") {
            Some(x) => x
            None => 0.0
          }
          let unit = get_string_or(m, "unit", "")
          fmt_measure(v, u, unit, digits, notation)
        }
        "bool" =>
          match m.get("value") {
            Some(@json.Json::True) => "true"
            Some(@json.Json::False) => "false"
            _ => "?"
          }
        "missing" => "_"
        "formula" => get_string_or(m, "signature", "公式")
        _ => truncate_text(json_compact(r), 64)
      }
    }
    @json.Json::String(s) => s
    @json.Json::Number(v, ..) => fmt_real(v, notation)
    _ => json_compact(r)
  }
}

///|
fn summarize_result(r : @json.Json, digits : Int, notation : String) -> String {
  match r {
    @json.Json::Object(m) => {
      let kind = get_string_or(m, "kind", "")
      match kind {
        "int" => get_string_or(m, "value", "0")
        "real" =>
          match json_get_number(m, "value") {
            Some(v) => fmt_real(v, notation)
            None => "—"
          }
        "measure" => {
          let v = match json_get_number(m, "value") {
            Some(x) => x
            None => 0.0
          }
          let u = match json_get_number(m, "uncertainty") {
            Some(x) => x
            None => 0.0
          }
          let unit = get_string_or(m, "unit", "")
          fmt_measure(v, u, unit, digits, notation)
        }
        "bool" =>
          match m.get("value") {
            Some(@json.Json::True) => "true"
            Some(@json.Json::False) => "false"
            _ => "?"
          }
        "missing" => "_"
        "formula" => get_string_or(m, "signature", "公式")
        "sequence" => {
          let items : Array[@json.Json] = match json_get_array(m, "items") {
            Some(a) => a
            None => []
          }
          let parts : Array[String] = []
          let limit = if items.length() < 16 {
            items.length()
          } else {
            16
          }
          for i = 0; i < limit; i = i + 1 {
            parts.push(summarize_scalar(items[i], digits, notation))
          }
          let body = parts.join(", ")
          let suffix = if items.length() > limit {
            ", …"
          } else {
            ""
          }
          "{" + body + suffix + "}"
        }
        "iterator" => {
          let variable = get_string_or(m, "variable", "?")
          let source = get_string_or(m, "source", "?")
          let n = match json_get_array(m, "items") {
            Some(a) => a.length()
            None => 0
          }
          variable + " in " + source + "（" + n.to_string() + " 项）"
        }
        "table" => {
          let rows = match json_get_number(m, "rowCount") {
            Some(v) => v.round().to_int()
            None => 0
          }
          let cols_list : Array[@json.Json] = match json_get_array(m, "columns") {
            Some(a) => a
            None => []
          }
          let names : Array[String] = []
          for c in cols_list {
            match c {
              @json.Json::Object(cm) => names.push(get_string_or(cm, "name", "?"))
              _ => ()
            }
          }
          let detail = if names.length() > 0 {
            "（" + names.join("、") + "）"
          } else {
            ""
          }
          "表格 " +
          rows.to_string() +
          " 行 × " +
          cols_list.length().to_string() +
          " 列" +
          detail
        }
        "scatter" => {
          let title = get_string_or(m, "title", "")
          let chart_kind = get_string_or(m, "chartKind", "")
          let x_label = get_string_or(m, "xLabel", "")
          let y_label = get_string_or(m, "yLabel", "")
          let points = match json_get_array(m, "points") {
            Some(a) => a.length()
            None => 0
          }
          let curves = match json_get_array(m, "curves") {
            Some(a) => a.length()
            None => 0
          }
          let head = if title != "" {
            title
          } else {
            x_label + " 对 " + y_label
          }
          let ck = if chart_kind == "" {
            "scatter"
          } else {
            chart_kind
          }
          let mut s = "图表：" +
            head +
            "（" +
            ck +
            "，" +
            points.to_string() +
            " 点，" +
            curves.to_string() +
            " 条曲线）"
          match m.get("fitnl") {
            Some(@json.Json::Object(fm)) => {
              s = s + "；" + summarize_fitnl_brief(fm, notation)
            }
            _ => ()
          }
          match m.get("spectrum") {
            Some(@json.Json::Object(sp)) => {
              s = s + "；" + summarize_spectrum_brief(sp)
            }
            _ => ()
          }
          s
        }
        "solution" => {
          let status = get_string_or(m, "status", "")
          let summary = get_string_or(m, "summary", "")
          if summary != "" {
            summary
          } else if status != "" {
            "求解：" + status + " " + truncate_text(json_compact(r), 160)
          } else {
            "求解：" + truncate_text(json_compact(r), 200)
          }
        }
        "declaration" => {
          let name = get_string_or(m, "name", "?")
          let assigned = match m.get("assigned") {
            Some(@json.Json::False) => false
            _ => true
          }
          let tail = if assigned {
            ""
          } else {
            "（未赋值）"
          }
          "var " + name + tail
        }
        _ => truncate_text(json_compact(r), 200)
      }
    }
    _ => truncate_text(json_compact(r), 200)
  }
}

///|
fn se_available_any(params : Array[@json.Json]) -> Bool {
  let mut found = false
  for p in params {
    match p {
      @json.Json::Object(pm) =>
        match pm.get("se") {
          Some(@json.Json::Number(_)) => found = true
          _ => ()
        }
      _ => ()
    }
  }
  found
}

///|
fn summarize_fitnl(fm : Map[String, @json.Json], _digits : Int, notation : String) -> String {
  let status = get_string_or(fm, "status", "")
  let converged = if status == "ok" {
    true
  } else {
    match fm.get("converged") {
      Some(@json.Json::True) => true
      _ => false
    }
  }
  let msg = get_string_or(fm, "message", get_string_or(fm, "note", ""))
  let chi2 = json_get_number(fm, "chiSquare")
  let dof = json_get_number(fm, "dof")
  let params : Array[@json.Json] = match json_get_array(fm, "params") {
    Some(a) => a
    None => []
  }
  let cov_ok = match fm.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let stats_ok = cov_ok && se_available_any(params)
  let stats_note = if stats_ok {
    ""
  } else {
    let note = get_string_or(fm, "covarianceNote", "")
    if note != "" {
      note
    } else if !cov_ok {
      "协方差矩阵不可用"
    } else {
      "标准误不可用"
    }
  }
  let parts : Array[String] = []
  for p in params {
    match p {
      @json.Json::Object(pm) => {
        let name = get_string_or(pm, "name", "?")
        let fixed = match pm.get("fixed") {
          Some(@json.Json::True) => true
          _ => false
        }
        let vtext = match json_get_number(pm, "value") {
          Some(v) => fmt_real(v, notation)
          None => "—"
        }
        let mut se_text = "（SE 不可用）"
        match pm.get("se") {
          Some(@json.Json::Number(sv, ..)) =>
            if stats_ok && sv.is_finite() {
              se_text = " ± " + fmt_real(sv, notation)
            }
          _ => ()
        }
        if fixed {
          parts.push(name + "=" + vtext + "（固定）")
        } else {
          parts.push(name + "=" + vtext + se_text)
        }
      }
      _ => ()
    }
  }
  let head = if converged {
    "拟合收敛"
  } else if status != "" {
    "拟合未收敛(" + status + ")"
  } else {
    "拟合状态未知"
  }
  let stats = if stats_ok {
    ""
  } else {
    "；统计量不可用：" + truncate_text(stats_note, 60)
  }
  let chi = match chi2 {
    Some(c) => {
      let dtext = match dof {
        Some(d) => "，dof=" + fmt_real(d, notation)
        None => ""
      }
      "，χ²=" + fmt_real(c, notation) + dtext
    }
    None => ""
  }
  let ptext = if parts.length() > 0 {
    "；" + parts.join("，")
  } else {
    ""
  }
  let mtext = if msg != "" {
    "；" + truncate_text(msg, 80)
  } else {
    ""
  }
  head + chi + stats + ptext + mtext
}

///|
fn summarize_spectrum(sp : Map[String, @json.Json]) -> String {
  let peaks = match json_get_array(sp, "peaks") {
    Some(a) => a.length()
    None => 0
  }
  let model = get_string_or(sp, "model", "")
  let msg = get_string_or(sp, "message", get_string_or(sp, "note", ""))
  let status = get_string_or(sp, "status", "")
  let converged = match sp.get("optimizerConverged") {
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    _ => status == "ok"
  }
  let cov_ok = match sp.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let mtext = if model != "" {
    "(" + model + ")"
  } else {
    ""
  }
  let head = if converged {
    "优化收敛"
  } else if status != "" {
    "优化未收敛(" + status + ")"
  } else {
    "优化状态未知"
  }
  let stats = if cov_ok {
    ""
  } else {
    let note = get_string_or(sp, "covarianceNote", "")
    if note != "" {
      "；统计量不可用：" + truncate_text(note, 60)
    } else {
      "；统计量不可用：协方差矩阵不可用"
    }
  }
  let ntext = if msg != "" {
    "；" + truncate_text(msg, 80)
  } else {
    ""
  }
  "光谱" + mtext + "：" + peaks.to_string() + " 峰，" + head + stats + ntext
}

///|
fn summarize_fitnl_brief(fm : Map[String, @json.Json], notation : String) -> String {
  let status = get_string_or(fm, "status", "")
  let converged = if status == "ok" {
    true
  } else {
    match fm.get("converged") {
      Some(@json.Json::True) => true
      _ => false
    }
  }
  let head = if converged {
    "拟合收敛"
  } else if status != "" {
    "拟合未收敛(" + status + ")"
  } else {
    "拟合状态未知"
  }
  let params : Array[@json.Json] = match json_get_array(fm, "params") {
    Some(a) => a
    None => []
  }
  let cov_ok = match fm.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let stats_ok = cov_ok && se_available_any(params)
  let stats = if stats_ok {
    ""
  } else {
    let note = get_string_or(fm, "covarianceNote", "")
    if note != "" {
      "；统计量不可用：" + truncate_text(note, 50)
    } else if !cov_ok {
      "；统计量不可用"
    } else {
      "；标准误不可用"
    }
  }
  let chi = match json_get_number(fm, "chiSquare") {
    Some(c) => {
      let dtext = match json_get_number(fm, "dof") {
        Some(d) => "，dof=" + fmt_real(d, notation)
        None => ""
      }
      "，χ²=" + fmt_real(c, notation) + dtext
    }
    None => ""
  }
  head + chi + stats + "（详情见拟合面板）"
}

///|
fn summarize_spectrum_brief(sp : Map[String, @json.Json]) -> String {
  let peaks = match json_get_array(sp, "peaks") {
    Some(a) => a.length()
    None => 0
  }
  let model = get_string_or(sp, "model", "")
  let status = get_string_or(sp, "status", "")
  let converged = match sp.get("optimizerConverged") {
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    _ => status == "ok"
  }
  let head = if converged {
    "优化收敛"
  } else if status != "" {
    "优化未收敛(" + status + ")"
  } else {
    "优化状态未知"
  }
  let cov_ok = match sp.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let stats = if cov_ok {
    ""
  } else {
    "；统计量不可用"
  }
  let mtext = if model != "" {
    "(" + model + ")"
  } else {
    ""
  }
  "光谱" + mtext + "：" + peaks.to_string() + " 峰，" + head + stats + "（详情见光谱面板）"
}

///|
fn parse_err_obj(j : @json.Json) -> CellErrInfo {
  match j {
    @json.Json::Object(m) => {
      let code = get_string_or(m, "code", "error")
      let message = get_string_or(m, "message", "")
      let hint = get_string_or(m, "hint", "")
      let line = match json_get_number(m, "line") {
        Some(v) =>
          if v < 1.0 {
            1
          } else {
            v.round().to_int()
          }
        None => 1
      }
      let c1 = match json_get_number(m, "col_start") {
        Some(v) =>
          if v < 1.0 {
            1
          } else {
            v.round().to_int()
          }
        None => 1
      }
      let c2 = match json_get_number(m, "col_end") {
        Some(v) =>
          if v < 1.0 {
            c1
          } else {
            v.round().to_int()
          }
        None => c1
      }
      { code, message, hint, line, c1, c2 }
    }
    _ => { code: "error", message: "无法解析错误对象", hint: "", line: 1, c1: 1, c2: 1 }
  }
}

///|
fn format_cell_error(e : CellErrInfo) -> String {
  let mut loc = "第 " + e.line.to_string() + " 行"
  if e.c1 > 0 {
    loc = loc + " " + e.c1.to_string() + "–" + e.c2.to_string() + " 列"
  }
  let hint = if e.hint != "" {
    "（提示：" + e.hint + "）"
  } else {
    ""
  }
  "[" + e.code + "] " + loc + "：" + e.message + hint
}

///|
fn parse_response(
  text : String,
  digits : Int,
  notation : String,
) -> Result[RunOutcome, String] {
  let parsed = @json.parse(strip_bom(text)) catch {
    e => return Err("内核响应不是合法 JSON: " + e.to_string())
  }
  let m = match parsed {
    @json.Json::Object(o) => o
    _ => return Err("内核响应顶层不是 JSON 对象")
  }
  let ok = match m.get("ok") {
    Some(@json.Json::True) => true
    _ => false
  }
  let results : Map[String, String] = Map([])
  let kinds : Map[String, String] = Map([])
  let raws : Map[String, @json.Json] = Map([])
  match m.get("results") {
    Some(@json.Json::Array(arr)) =>
      for r in arr {
        match r {
          @json.Json::Object(rm) => {
            let id = get_string_or(rm, "id", "")
            if id != "" {
              let kind = get_string_or(rm, "kind", "")
              results[id] = summarize_result(r, digits, notation)
              kinds[id] = kind
              raws[id] = r
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  let errors_by_cell : Map[String, Array[CellErrInfo]] = Map([])
  let file_errors : Array[CellErrInfo] = []
  match m.get("errors") {
    Some(@json.Json::Array(arr)) =>
      for e in arr {
        match e {
          @json.Json::Object(em) => {
            let info = parse_err_obj(e)
            let cell = get_string_or(em, "cell", "")
            if cell == "" {
              file_errors.push(info)
            } else {
              match errors_by_cell.get(cell) {
                Some(list) => list.push(info)
                None => errors_by_cell[cell] = [info]
              }
            }
          }
          _ => ()
        }
      }
    _ => ()
  }
  Ok({
    ok,
    results,
    result_kinds: kinds,
    result_raw: raws,
    errors_by_cell,
    file_errors,
  })
}
