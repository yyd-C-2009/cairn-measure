// Cairn Measure native-ui · .cmeasure 文档模型
// 关键约定：
//  - 保留原始 Json 顶层对象与每个 cell 的原始字段（含未知字段/display 等）；
//  - 保存时只替换 cells[*].source/id，其他顶层字段（settings/labels/captions/
//    refBindings/view 以及未知字段）原样保留；
//  - 读取做必要结构校验，损坏文档返回 Err 说明，不崩溃。

///|
struct DocCell {
  id : String
  mut source : String
  fields : Map[String, @json.Json]
}

///|
struct DocModel {
  raw_top : Map[String, @json.Json]
  cells : Array[DocCell]
  title : String
  path : String
  mut dirty : Bool
}

///|
fn json_get_string(m : Map[String, @json.Json], key : String) -> String? {
  match m.get(key) {
    Some(@json.Json::String(s)) => Some(s)
    _ => None
  }
}

///|
fn json_get_number(m : Map[String, @json.Json], key : String) -> Double? {
  match m.get(key) {
    Some(@json.Json::Number(v, ..)) => Some(v)
    _ => None
  }
}

///|
fn json_get_object(m : Map[String, @json.Json], key : String) -> Map[String, @json.Json]? {
  match m.get(key) {
    Some(@json.Json::Object(o)) => Some(o)
    _ => None
  }
}

///|
fn json_get_array(m : Map[String, @json.Json], key : String) -> Array[@json.Json]? {
  match m.get(key) {
    Some(@json.Json::Array(a)) => Some(a)
    _ => None
  }
}

///|
fn copy_map(m : Map[String, @json.Json]) -> Map[String, @json.Json] {
  let out : Map[String, @json.Json] = Map([])
  for k, v in m {
    out[k] = v
  }
  out
}

///|
fn new_document() -> DocModel {
  let raw : Map[String, @json.Json] = Map([])
  raw["schema"] = @json.Json::number(1.0)
  raw["language"] = @json.Json::string("0.1")
  raw["id"] = @json.Json::string("untitled")
  raw["title"] = @json.Json::string("未命名文档")
  raw["revision"] = @json.Json::number(1.0)
  let settings : Map[String, @json.Json] = Map([])
  settings["uncertaintyDigits"] = @json.Json::number(2.0)
  settings["notation"] = @json.Json::string("auto")
  settings["targetUnit"] = @json.Json::string("")
  settings["view"] = @json.Json::string("compact")
  raw["settings"] = @json.Json::object(settings)
  raw["cells"] = @json.Json::array([])
  let cell_fields : Map[String, @json.Json] = Map([])
  let cell = { id: "c1", source: "", fields: cell_fields }
  let cells : Array[DocCell] = [cell]
  { raw_top: raw, cells, title: "未命名文档", path: "", dirty: false }
}

///|
fn parse_document(text : String, path : String) -> Result[DocModel, String] {
  let cleaned = strip_bom(text)
  let root = @json.parse(cleaned) catch {
    e => return Err("JSON 解析失败: " + e.to_string())
  }
  let top = match root {
    @json.Json::Object(m) => m
    _ => return Err("文档顶层必须是 JSON 对象")
  }
  match top.get("schema") {
    Some(@json.Json::Number(v, ..)) =>
      if v != 1.0 {
        return Err("schema 必须为 1（当前为 \{v}）")
      }
    None => return Err("文档缺少字段 schema（应为 1）")
    Some(_) => return Err("字段 schema 必须是数字 1")
  }
  match top.get("language") {
    Some(@json.Json::String(s)) =>
      if s != "0.1" {
        return Err("不支持的 language 版本 \{s}（只支持 \"0.1\"）")
      }
    None => return Err("文档缺少字段 language（应为 \"0.1\"）")
    Some(_) => return Err("字段 language 必须是字符串 \"0.1\"")
  }
  let raw_cells = match top.get("cells") {
    Some(@json.Json::Array(a)) => a
    None => return Err("文档缺少字段 cells（应为数组）")
    Some(_) => return Err("字段 cells 必须是数组")
  }
  let cells : Array[DocCell] = []
  let seen : Map[String, Bool] = Map([])
  let mut idx = 0
  for item in raw_cells {
    match item {
      @json.Json::Object(cm) => {
        let id = match cm.get("id") {
          Some(@json.Json::String(s)) if s != "" => s
          Some(@json.Json::String(_)) =>
            return Err("cells[\{idx}].id 不能为空")
          _ => return Err("cells[\{idx}].id 必须是字符串")
        }
        if seen.contains(id) {
          return Err("cells 中 id 重复: \{id}")
        }
        seen[id] = true
        let source = match cm.get("source") {
          Some(@json.Json::String(s)) => s
          _ => return Err("cells[\{idx}].source 必须是字符串")
        }
        match cm.get("display") {
          Some(@json.Json::Object(_)) | None => ()
          Some(_) => return Err("cells[\{idx}].display 必须是对象")
        }
        cells.push({ id, source, fields: copy_map(cm) })
      }
      _ => return Err("cells[\{idx}] 必须是对象 {id,source}")
    }
    idx = idx + 1
  }
  // 可选字段轻校验（保留原值）
  match top.get("settings") {
    Some(@json.Json::Object(_)) | None => ()
    Some(_) => return Err("settings 必须是对象")
  }
  match top.get("view") {
    Some(@json.Json::Object(_)) | Some(@json.Json::Null) | None => ()
    Some(_) => return Err("view 必须是对象")
  }
  match top.get("labels") {
    Some(@json.Json::Array(_)) | Some(@json.Json::Null) | None => ()
    Some(_) => return Err("labels 必须是数组")
  }
  match top.get("captions") {
    Some(@json.Json::Object(_)) | None => ()
    Some(_) => return Err("captions 必须是对象")
  }
  match top.get("refBindings") {
    Some(@json.Json::Object(_)) | None => ()
    Some(_) => return Err("refBindings 必须是对象")
  }
  match top.get("id") {
    Some(@json.Json::String(_)) | None => ()
    Some(_) => return Err("字段 id 必须是字符串")
  }
  match top.get("title") {
    Some(@json.Json::String(_)) | None => ()
    Some(_) => return Err("字段 title 必须是字符串")
  }
  let title = match json_get_string(top, "title") {
    Some(t) => t
    None => "未命名文档"
  }
  Ok({ raw_top: copy_map(top), cells, title, path, dirty: false })
}

///|
/// 序列化文档：保留 raw_top 全部字段（未知字段不变），仅重建 cells 与 title。
fn serialize_document(doc : DocModel) -> String {
  let out = copy_map(doc.raw_top)
  let arr : Array[@json.Json] = []
  for c in doc.cells {
    let cm = copy_map(c.fields)
    cm["id"] = @json.Json::string(c.id)
    cm["source"] = @json.Json::string(c.source)
    arr.push(@json.Json::object(cm))
  }
  out["cells"] = @json.Json::array(arr)
  if doc.raw_top.contains("title") || doc.title != "" {
    out["title"] = @json.Json::string(doc.title)
  }
  @json.Json::object(out).stringify()
}

///|
/// 从 settings 取显示选项（缺省 2 位误差、auto 记数）。
fn display_options(doc : DocModel) -> (Int, String) {
  match doc.raw_top.get("settings") {
    Some(@json.Json::Object(sm)) => {
      let digits = match json_get_number(sm, "uncertaintyDigits") {
        Some(v) => {
          let n = v.round().to_int()
          if n < 1 {
            1
          } else if n > 3 {
            3
          } else {
            n
          }
        }
        None => 2
      }
      let notation = match json_get_string(sm, "notation") {
        Some(s) if s == "plain" || s == "sci" || s == "auto" => s
        _ => "auto"
      }
      (digits, notation)
    }
    _ => (2, "auto")
  }
}

///|
/// 当前文档保存用的快照（用于 dirty 判断/回滚）。
fn doc_sources_fingerprint(doc : DocModel) -> String {
  let sb = StringBuilder()
  for c in doc.cells {
    sb.write_string(c.id)
    sb.write_char('\u{1f}')
    sb.write_string(c.source)
    sb.write_char('\u{1e}')
  }
  sb.to_string()
}

///|
fn doc_find_cell_index(doc : DocModel, id : String) -> Int {
  for i = 0; i < doc.cells.length(); i = i + 1 {
    if doc.cells[i].id == id {
      return i
    }
  }
  -1
}
