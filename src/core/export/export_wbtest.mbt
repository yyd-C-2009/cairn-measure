// R2.1 导出(Agent B)单元测试:tests_r2_export.mbt
// 直接调用 r2_handle_export_request(不依赖 protocol.mbt 的接线),解析 JSON 响应
// 断言行为。覆盖:转义(含恶意 TeX 不变命令)、ASCII key 稳定/唯一、caption→label、
// 图/表环境、片段/独立与 ctex/article 选择、marker/颜色/线型白名单、多段曲线
// 图例唯一、隐藏/空/暂停/无效曲线省略、断点分段、unresolved、layer/交叉引用、
// report 顺序/TOC/锚点、非法模型 errors、数值格式化等。

// ======================= 测试辅助 =======================

///|
fn ex_json(s : String) -> Map[String, @json.Json] raise {
  let parsed = Ok(@json.parse(s)) catch { e => Err(e) }
  match parsed {
    Ok(@json.Json::Object(m)) => m
    _ => {
      fail("响应不是 JSON 对象: " + s)
      Map([])
    }
  }
}

///|
fn ex_arr(m : Map[String, @json.Json], key : String) -> Array[@json.Json] raise {
  match m.get(key) {
    Some(@json.Json::Array(a)) => a
    _ => {
      fail("响应缺少数组字段 " + key)
      []
    }
  }
}

///|
fn ex_str(m : Map[String, @json.Json], key : String) -> String raise {
  match m.get(key) {
    Some(@json.Json::String(s)) => s
    _ => {
      fail("响应缺少字符串字段 " + key)
      ""
    }
  }
}

///|
fn ex_bool(m : Map[String, @json.Json], key : String) -> Bool raise {
  match m.get(key) {
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    _ => {
      fail("响应缺少布尔字段 " + key)
      false
    }
  }
}

///|
fn ex_ok(resp : String) -> Map[String, @json.Json] raise {
  let m = ex_json(resp)
  if !ex_bool(m, "ok") {
    fail("期望 ok=true,响应: " + resp)
  }
  m
}

///|
fn ex_err(resp : String, code : String) -> Unit raise {
  let m = ex_json(resp)
  if ex_bool(m, "ok") {
    fail("期望 ok=false,响应: " + resp)
  }
  let errs = ex_arr(m, "errors")
  if errs.length() == 0 {
    fail("errors 为空: " + resp)
  }
  match errs[0] {
    @json.Json::Object(e) => {
      assert_eq(ex_str(e, "code"), code)
      let _ = ex_str(e, "message")
      let _ = ex_str(e, "hint")
    }
    _ => fail("errors[0] 不是对象: " + resp)
  }
}

///|
fn ex_some(req : String) -> String raise {
  match r2_handle_export_request(req) {
    Some(r) => r
    None => {
      fail("期望 Some(被接管的 op),得到 None: " + req)
      ""
    }
  }
}

///|
fn ex_is_none(req : String) -> Bool {
  match r2_handle_export_request(req) {
    None => true
    Some(_) => false
  }
}

///|
fn ex_figure_tikz(req : String) -> Map[String, @json.Json] raise {
  ex_ok(ex_some(req))
}

///|
fn ex_report_resp(req : String) -> Map[String, @json.Json] raise {
  ex_ok(ex_some(req))
}

///|
fn ex_fig_req(model : String) -> String {
  "{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"model\":" + model + "}"
}

///|
fn ex_fig_req_mode(model : String, mode : String) -> String {
  "{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"mode\":" + ex_js(mode) + ",\"model\":" + model + "}"
}

///|
fn ex_report_req(report : String) -> String {
  "{\"op\":\"report_latex\",\"language\":\"0.1\",\"report\":" + report + "}"
}

///|
fn ex_warning_list(m : Map[String, @json.Json]) -> Array[String] raise {
  let out : Array[String] = []
  for it in ex_arr(m, "warnings") {
    match it {
      @json.Json::String(s) => out.push(s)
      _ => ()
    }
  }
  out
}

///|
fn ex_has_warning(m : Map[String, @json.Json], needle : String) -> Bool raise {
  let ws = ex_warning_list(m)
  let mut found = false
  for w in ws {
    if w.contains(needle) {
      found = true
    }
  }
  found
}

///|
fn ex_unresolved_items(
  m : Map[String, @json.Json],
) -> Array[Map[String, @json.Json]] raise {
  let out : Array[Map[String, @json.Json]] = []
  for it in ex_arr(m, "unresolved") {
    match it {
      @json.Json::Object(o) => out.push(o)
      _ => ()
    }
  }
  out
}

///|
fn ex_unresolved_names(m : Map[String, @json.Json]) -> String raise {
  let names : Array[String] = []
  for o in ex_unresolved_items(m) {
    names.push(ex_str(o, "name"))
  }
  names.join(",")
}

///|
/// 计数子串出现次数(非重叠)。
fn ex_count(hay : String, needle : String) -> Int {
  if needle.is_empty() {
    return 0
  }
  let mut n = 0
  let mut i = 0
  while i + needle.length() <= hay.length() {
    if hay[i:i + needle.length()].to_owned() == needle {
      n += 1
      i += needle.length()
    } else {
      i += 1
    }
  }
  n
}

///|
fn ex_index_of(hay : String, needle : String) -> Int {
  let mut i = 0
  while i + needle.length() <= hay.length() {
    if hay[i:i + needle.length()].to_owned() == needle {
      return i
    }
    i += 1
  }
  -1
}

///|
/// 第一个 open 与随后第一个 close 之间的子串(测试用;不处理嵌套)。
fn ex_between(s : String, open : String, close : String) -> String {
  let i = ex_index_of(s, open)
  if i < 0 {
    return ""
  }
  let from = i + open.length()
  let tail = s[from:].to_owned()
  let j = ex_index_of(tail, close)
  if j < 0 {
    return ""
  }
  tail[0:j].to_owned()
}

///|
/// 按出现顺序收集所有 \label{...} 的 key。
fn ex_label_keys(s : String) -> Array[String] {
  let out : Array[String] = []
  let mut pos = 0
  let mut go = true
  while go {
    let rest = s[pos:].to_owned()
    let i = ex_index_of(rest, "\\label{")
    if i < 0 {
      go = false
    } else {
      let from = pos + i + 7
      let tail = s[from:].to_owned()
      let j = ex_index_of(tail, "}")
      if j < 0 {
        go = false
      } else {
        out.push(tail[0:j].to_owned())
        pos = from + j + 1
      }
    }
  }
  out
}

///|
/// 把普通文本编码成 JSON 字符串字面量(含两侧引号)。测试里写 TeX/中文文本
/// 时不必手算多层反斜杠。
fn ex_js(s : String) -> String {
  let b = StringBuilder()
  b.write_string("\"")
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < n {
      b.write_string(s[i:i + 2].to_owned())
      i += 2
      continue
    }
    if u == 0x5C {
      b.write_string("\\\\")
    } else if u == 0x22 {
      b.write_string("\\\"")
    } else if u == 0x0A {
      b.write_string("\\n")
    } else if u == 0x0D {
      b.write_string("\\r")
    } else if u == 0x09 {
      b.write_string("\\t")
    } else if u < 0x20 || u == 0x7F {
      b.write_string(" ")
    } else {
      b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.write_string("\"")
  b.to_string()
}

// ======================= 模型 JSON 构造辅助 =======================

///|
fn ex_scatter(legend : String, color : String, marker : String, points : String) -> String {
  "{\"visible\":true,\"legend\":" +
  ex_js(legend) +
  ",\"color\":" +
  ex_js(color) +
  ",\"marker\":" +
  ex_js(marker) +
  ",\"points\":[" +
  points +
  "]}"
}

///|
fn ex_scatter_hidden(legend : String) -> String {
  "{\"visible\":false,\"legend\":" +
  ex_js(legend) +
  ",\"color\":\"#112233\",\"marker\":\"o\",\"points\":[{\"x\":0,\"y\":0},{\"x\":1,\"y\":1}]}"
}

///|
fn ex_pt(x : String, y : String) -> String {
  "{\"x\":" + x + ",\"y\":" + y + "}"
}

///|
fn ex_seg(pts : Array[String]) -> String {
  "[" + pts.join(",") + "]"
}

///|
fn ex_curve(
  name : String,
  legend : String,
  color : String,
  style : String,
  state : String,
  segments : String,
  extra : String,
) -> String {
  "{\"name\":" +
  ex_js(name) +
  ",\"legend\":" +
  ex_js(legend) +
  ",\"color\":" +
  ex_js(color) +
  ",\"style\":" +
  ex_js(style) +
  ",\"state\":" +
  ex_js(state) +
  ",\"segments\":[" +
  segments +
  "]" +
  extra +
  "}"
}

///|
fn ex_ref(kind : String, key : String, text : String) -> String {
  "{\"kind\":" + ex_js(kind) + ",\"key\":" + ex_js(key) + ",\"text\":" + ex_js(text) + "}"
}

///|
fn ex_ref_labeled(kind : String, key : String, text : String, label_id : String) -> String {
  "{\"kind\":" +
  ex_js(kind) +
  ",\"key\":" +
  ex_js(key) +
  ",\"text\":" +
  ex_js(text) +
  ",\"labelId\":" +
  ex_js(label_id) +
  "}"
}

///|
fn ex_ref_layer(key : String, layer_name : String, text : String) -> String {
  "{\"kind\":\"layer\",\"key\":" +
  ex_js(key) +
  ",\"layerName\":" +
  ex_js(layer_name) +
  ",\"text\":" +
  ex_js(text) +
  "}"
}

///|
fn ex_refs(pairs : Array[(String, String)]) -> String {
  let parts : Array[String] = []
  for pair in pairs {
    parts.push(ex_js(pair.0) + ":" + pair.1)
  }
  "{" + parts.join(",") + "}"
}

///|
/// 构造 figure export model。x_min 等以 JSON 数值文本传入(便于测 1e12/-0.0)。
fn ex_build_figure(
  label_id : String,
  label_name : String,
  title : String,
  caption : String,
  x_label : String,
  y_label : String,
  x_unit : String,
  y_unit : String,
  x_min : String,
  x_max : String,
  y_min : String,
  y_max : String,
  scatter : String,
  curves : String,
  refs : String,
  extra : String,
) -> String {
  "{\"cellId\":\"c1\",\"labelId\":" +
  ex_js(label_id) +
  ",\"labelName\":" +
  ex_js(label_name) +
  ",\"title\":" +
  ex_js(title) +
  ",\"caption\":" +
  ex_js(caption) +
  ",\"xLabel\":" +
  ex_js(x_label) +
  ",\"yLabel\":" +
  ex_js(y_label) +
  ",\"xUnit\":" +
  ex_js(x_unit) +
  ",\"yUnit\":" +
  ex_js(y_unit) +
  ",\"xMin\":" +
  x_min +
  ",\"xMax\":" +
  x_max +
  ",\"yMin\":" +
  y_min +
  ",\"yMax\":" +
  y_max +
  ",\"scatter\":" +
  scatter +
  ",\"curves\":" +
  curves +
  ",\"refs\":" +
  refs +
  extra +
  "}"
}

///|
/// 最小有效模型:2 个散点、无曲线、无 refs。
fn ex_min_model() -> String {
  ex_scatter_model(
    "S", "#112233", "o", ex_pt("0", "0") + "," + ex_pt("1", "1"),
  )
}

///|
fn ex_scatter_model(
  legend : String,
  color : String,
  marker : String,
  points : String,
) -> String {
  ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter(legend, color, marker, points), "[]", "{}", "",
  )
}

///|
fn ex_heading(level : Int, text : String) -> String {
  "{\"type\":\"heading\",\"level\":" + level.to_string() + ",\"text\":" + ex_js(text) + "}"
}

///|
fn ex_para(text : String) -> String {
  "{\"type\":\"paragraph\",\"text\":" + ex_js(text) + "}"
}

///|
fn ex_fig_block(model : String) -> String {
  "{\"type\":\"figure\",\"model\":" + model + "}"
}

///|
fn ex_table_block(
  caption : String,
  label_id : String,
  label_name : String,
  tabular : String,
  refs : String,
  extra : String,
) -> String {
  "{\"type\":\"table\",\"caption\":" +
  ex_js(caption) +
  ",\"labelId\":" +
  ex_js(label_id) +
  ",\"labelName\":" +
  ex_js(label_name) +
  ",\"number\":1,\"tabular\":" +
  ex_js(tabular) +
  ",\"refs\":" +
  refs +
  extra +
  "}"
}

///|
fn ex_report(
  title : String,
  toc : Bool,
  blocks : Array[String],
  refs : String,
  extra : String,
) -> String {
  "{\"title\":" +
  ex_js(title) +
  ",\"toc\":" +
  (if toc { "true" } else { "false" }) +
  ",\"blocks\":[" +
  blocks.join(",") +
  "],\"refs\":" +
  refs +
  extra +
  "}"
}

///|
/// ASCII 小 tabular(带一行数据与 \\ 行尾),用于 report 级测试。
fn ex_tabular_ascii() -> String {
  "\\begin{tabular}{ll}\n\\hline\nA & B \\\\\n\\hline\n\\end{tabular}"
}

///|
/// 首个 figure/table 环境主体中 \caption 是否先于 \label 且都存在。
fn ex_caption_before_label(tex : String, env : String) -> Bool {
  let open = "\\begin{" + env + "}"
  let close = "\\end{" + env + "}"
  let s = ex_index_of(tex, open)
  if s < 0 {
    return false
  }
  let e = ex_index_of(tex, close)
  if e < 0 {
    return false
  }
  let body = tex[s:e].to_owned()
  let c = ex_index_of(body, "\\caption{")
  let l = ex_index_of(body, "\\label{")
  c >= 0 && l > c
}

// ======================= 1. 转义与恶意输入 =======================

///|
test "r2 export: 全部特殊字符/中文转义,恶意 TeX 只作普通文本" {
  let caption = "注\\ { } $ & # ^ _ % ~ 中文 \\input{evil} 见 ref[\"fig\"]"
  let legend = "O \\ { } $ & # ^ _ % ~ \\end{axis}"
  let curve_legend = "曲线 \\ $t_1$"
  let model = ex_build_figure(
    "lbl_f", "fig", "T", caption, "t_1", "y", "a&b_%", "",
    "0", "1", "0", "1",
    ex_scatter(legend, "#112233", "o", ex_pt("0", "0") + "," + ex_pt("1", "1")),
    "[" +
    ex_curve(
      "c", curve_legend, "#445566", "solid", "ok",
      ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), "",
    ) +
    "]",
    ex_refs([("fig", ex_ref("chart", "fig:lbl_f", "图 1"))]),
    "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tikz = ex_str(m, "tikz")
  let standalone = ex_str(m, "standalone")
  let snippet = ex_str(m, "snippet")
  // caption:全部特殊字符 + 中文 + 引用;恶意 \input / \end{axis} 不成为命令
  let esc_caption = "注\\textbackslash{} \\{ \\} \\$ \\& \\# \\textasciicircum{} \\_ \\% \\textasciitilde{} 中文 \\textbackslash{}input\\{evil\\} 见 图~\\protect\\ref{fig:lbl_f}"
  assert_true(standalone.contains("\\caption{" + esc_caption + "}\\label{fig:lbl_f}"))
  assert_true(standalone.contains("\\textbackslash{}input\\{evil\\}"))
  assert_true(!standalone.contains("\\input{evil}"))
  assert_true(!standalone.contains("\\begin{axis}") || standalone.contains("\\begin{axis}["))
  // \end{axis} 只应出现一次(结构性结束),图例里的已被转义
  assert_eq(ex_count(tikz, "\\end{axis}"), 1)
  // 单独核对图例的转义序列(不依赖上面的整串替换)
  assert_true(
    tikz.contains(
      "\\addlegendentry{O \\textbackslash{} \\{ \\} \\$ \\& \\# \\textasciicircum{} \\_ \\% \\textasciitilde{} \\textbackslash{}end\\{axis\\}}",
    ),
  )
  // 曲线图例:\ $t_1$ 全部转义
  assert_true(tikz.contains("\\addlegendentry{曲线 \\textbackslash{} \\$t\\_1\\$}"))
  // 轴标签:t_1 不是纯 ASCII 字母 → 文本模式;单位转义
  assert_true(tikz.contains("xlabel={t\\_1 / a\\&b\\_\\%}, ylabel={$y$},"))
  // 中文 → ctexart/XeLaTeX;片段仍为 ASCII 导言注释 + tikz
  assert_true(standalone.contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(standalone.contains("!TeX program = xelatex"))
  // 片段注释自身为 ASCII;tikz 内可有用户中文图例(曲线图例“曲线 …”)
  let snip_prefix = snippet[0:ex_index_of(snippet, tikz)].to_owned()
  assert_true(!rx_has_non_ascii(snip_prefix))
  assert_true(snippet.contains(tikz))
  // warnings/unresolved:自引用命中,无问题
  assert_eq(ex_warning_list(m).length(), 0)
  assert_eq(ex_unresolved_names(m), "")
}

///|
test "r2 export: ref 语法容错(ref[\"x\"] / ref[ \"x\" ] / ref['x'] / ref [ 'x' ])" {
  let caption = "A ref[\"fig\"] B ref[ \"fig\" ] C ref['fig'] D ref [ 'fig' ] E pref[\"fig\"] F ref[\"nope\"] G ref[\"fig\""
  let model = ex_build_figure(
    "lbl_f", "fig", "T", caption, "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0") + "," + ex_pt("1", "1")),
    "[]",
    ex_refs([("fig", ex_ref("chart", "fig:lbl_f", "图 1"))]),
    "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tex = ex_str(m, "standalone")
  // A–D 四个 token 都解析为 \ref
  assert_eq(ex_count(tex, "图~\\protect\\ref{fig:lbl_f}"), 4)
  // pref[...] 不是 token:原样按文本(转义后)保留
  assert_true(tex.contains("E pref[\"fig\"]"))
  // nope → ?? + unresolved(只一次);末段未闭合的 ref 原样保留
  assert_true(tex.contains("F ?? G ref[\"fig\""))
  assert_eq(ex_unresolved_names(m), "nope")
  let us = ex_unresolved_items(m)
  assert_eq(ex_str(us[0], "where"), "caption")
  assert_true(ex_str(us[0], "reason").contains("找不到"))
}

// ======================= 2. 数值格式化 =======================

///|
test "r2 export: 数值格式化有限、最多 12 位有效、0 不为 -0、指数 TeX 兼容" {
  assert_eq(rx_num(0.0), "0")
  assert_eq(rx_num(-0.0), "0")
  assert_eq(rx_num(1.0), "1")
  assert_eq(rx_num(-2.5), "-2.5")
  assert_eq(rx_num(16.2), "16.2")
  assert_eq(rx_num(0.1 + 0.2), "0.3")
  assert_eq(rx_num(1.0 / 3.0), "0.333333333333")
  assert_eq(rx_num(100000.0), "100000")
  assert_eq(rx_num(0.0001), "0.0001")
  assert_eq(rx_num(0.00001), "1e-5")
  assert_eq(rx_num(-0.00001), "-1e-5")
  assert_eq(rx_num(1000000000000.0), "1e12")
  assert_eq(rx_num(1.23456789012345e14), "1.23456789012e14")
  assert_eq(rx_num(1.23456789012345e-7), "1.23456789012e-7")
  assert_eq(rx_num(0.000123456789012345), "0.000123456789012")
  assert_eq(rx_num(1.0e300), "1e300")
  // 非有限值兜底为 0(正常路径在解析时已跳过,不会到渲染)
  assert_eq(rx_num(1.0 / 0.0), "0")
  assert_eq(rx_num(-1.0 / 0.0), "0")
  assert_eq(rx_num(0.0 / 0.0), "0")
}

///|
test "r2 export: 模型中的 -0 / 科学记数 / 轴限格式化" {
  let model = ex_build_figure(
    "lbl_f", "fig", "T", "", "t", "y", "", "", "-0.00001", "1000000000000", "-0.0", "100000000000000",
    ex_scatter("S", "#112233", "o", ex_pt("-0.0", "0.0") + "," + ex_pt("1.23456789012345e-7", "123456789012345.0")),
    "[]", "{}", "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tikz = ex_str(m, "tikz")
  assert_true(tikz.contains("xmin=-1e-5, xmax=1e12, ymin=0, ymax=1e14"))
  assert_true(tikz.contains("coordinates {(0,0) (1.23456789012e-7,1.23456789012e14)};"))
  let standalone = ex_str(m, "standalone")
  assert_true(!standalone.contains("NaN"))
  assert_true(!standalone.contains("Infinity"))
  // 无 -0 坐标
  assert_true(!standalone.contains("(-0"))
  assert_eq(ex_warning_list(m).length(), 0)
}

// ======================= 3. key 生成 / 显式 key / 去重 =======================

///|
test "r2 export: key 稳定、ASCII、含 labelId 哈希;显式 key 优先" {
  // 同一模型两次调用响应逐字节一致(key 稳定)
  let req = ex_fig_req(ex_min_model())
  let r1 = ex_some(req)
  let r2 = ex_some(req)
  assert_eq(r1, r2)
  let m = ex_ok(r1)
  let tex = ex_str(m, "standalone")
  let key = ex_between(tex, "\\label{", "}")
  assert_true(key.has_prefix("fig:"))
  assert_eq(key.length(), 12) // "fig:" + 8 hex
  assert_true(rx_key_valid(key))
  assert_true(!rx_has_non_ascii(key))
  // 同一 labelId 在 report 中同样产生该 key(跨 figure_tikz/report 稳定)
  let rep = ex_report_req(
    ex_report(
      "R", false,
      [
        ex_heading(1, "H"),
        ex_fig_block(ex_min_model()),
      ],
      "{}", "",
    ),
  )
  let rm = ex_report_resp(rep)
  let rtex = ex_str(rm, "tex")
  assert_true(rtex.contains("\\label{" + key + "}"))
  // 不同/中文 labelId → 不同安全 key,不含中文
  let model_cn = ex_build_figure(
    "标签_fit", "拟合", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let cm = ex_figure_tikz(ex_fig_req(model_cn))
  let ckey = ex_between(ex_str(cm, "standalone"), "\\label{", "}")
  assert_true(ckey.has_prefix("fig:"))
  assert_eq(ckey.length(), 12)
  assert_true(rx_key_valid(ckey))
  assert_true(ckey != key)
  // 显式 refs key 优先:caption 自引用同一 key
  let model_explicit = ex_build_figure(
    "lbl_f", "fig", "T", "见 ref[\"fig\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]",
    ex_refs([("fig", ex_ref("chart", "fig:Explicit-Key_1", "图 1"))]), "",
  )
  let em = ex_figure_tikz(ex_fig_req(model_explicit))
  let etex = ex_str(em, "standalone")
  assert_true(etex.contains("\\label{fig:Explicit-Key_1}"))
  assert_true(etex.contains("见 图~\\protect\\ref{fig:Explicit-Key_1}"))
  assert_eq(ex_unresolved_names(em), "")
  // 模型级显式 key(可选扩展)
  let model_key = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", ",\"key\":\"fig:model-key\"",
  )
  let km = ex_figure_tikz(ex_fig_req(model_key))
  assert_true(ex_str(km, "standalone").contains("\\label{fig:model-key}"))
}

///|
test "r2 export: 非法显式 key 被忽略(生成安全 key + warning),中文不进 key" {
  let model = ex_build_figure(
    "lbl_f", "fig", "T", "见 ref[\"fig\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]",
    ex_refs([("fig", ex_ref("chart", "fig:中文 空格!", "图 1"))]), "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tex = ex_str(m, "standalone")
  let key = ex_between(tex, "\\label{", "}")
  assert_true(key.has_prefix("fig:"))
  assert_eq(key.length(), 12)
  assert_true(rx_key_valid(key))
  assert_true(!key.contains("中文"))
  assert_true(ex_has_warning(m, "不是 ^[A-Za-z0-9_:-]+$"))
  // 引用按同一生成的 key 解析,因此自引用仍 included、无 unresolved
  assert_true(tex.contains("\\ref{" + key + "}"))
  assert_eq(ex_unresolved_names(m), "")
  // 模型级非法 key 同样回退并 warning
  let model2 = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", ",\"key\":\"bad key {x}\"",
  )
  let m2 = ex_figure_tikz(ex_fig_req(model2))
  let key2 = ex_between(ex_str(m2, "standalone"), "\\label{", "}")
  assert_true(rx_key_valid(key2))
  assert_true(key2.has_prefix("fig:"))
  assert_true(ex_has_warning(m2, "显式 key"))
}

///|
test "r2 export: 重复标签 key 自动加后缀并 warning(不静默撞)" {
  let f1 = ex_build_figure(
    "lbl_a", "a", "T", "A", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", ",\"key\":\"fig:dup\"",
  )
  let f2 = ex_build_figure(
    "lbl_b", "b", "T", "B", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", ",\"key\":\"fig:dup\"",
  )
  let rep = ex_report_req(
    ex_report("R", false, [ex_fig_block(f1), ex_fig_block(f2)], "{}", ""),
  )
  let m = ex_report_resp(rep)
  let tex = ex_str(m, "tex")
  let keys = ex_label_keys(tex)
  assert_eq(keys.length(), 2)
  assert_eq(keys[0], "fig:dup")
  assert_eq(keys[1], "fig:dup_2")
  assert_true(ex_has_warning(m, "重复的标签键"))
  assert_true(tex.contains("\\label{fig:dup}"))
  assert_true(tex.contains("\\label{fig:dup_2}"))
  // table 与 figure 默认前缀不同,不会互相撞
  let tab = ex_table_block("T", "lbl_t", "t", ex_tabular_ascii(), "{}", "")
  let rep2 = ex_report_req(
    ex_report("R", false, [ex_fig_block(f1), tab], "{}", ""),
  )
  let keys2 = ex_label_keys(ex_str(ex_report_resp(rep2), "tex"))
  assert_eq(keys2.length(), 2)
  assert_true(keys2[0] == "fig:dup")
  assert_true(keys2[1].has_prefix("tab:"))
}

// ======================= 4. caption/label、片段 vs 独立、中文检测 =======================

///|
test "r2 export: caption 先于 label;title 仅作空 caption 回退;mode 回显" {
  // caption 非空 → 用它;title 不重复进 caption;caption 在 label 前
  let model = ex_build_figure(
    "lbl_f", "fig", "仅标题", "图注", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let m = ex_figure_tikz(ex_fig_req_mode(model, "standalone"))
  assert_eq(ex_str(m, "mode"), "standalone")
  let tex = ex_str(m, "standalone")
  assert_true(tex.contains("\\caption{图注}\\label{fig:"))
  assert_true(!tex.contains("\\caption{仅标题}"))
  assert_true(ex_caption_before_label(tex, "figure"))
  assert_true(tex.contains("\\begin{figure}[htbp]") && tex.contains("\\centering") && tex.contains("\\end{figure}"))
  assert_true(ex_index_of(tex, "\\caption{") < ex_index_of(tex, "\\label{"))
  // caption 空、title 非空 → 回退 title
  let model2 = ex_build_figure(
    "lbl_f", "fig", "仅标题", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let m2 = ex_figure_tikz(ex_fig_req(model2))
  assert_eq(ex_str(m2, "mode"), "snippet") // mode 省略 → snippet
  let tex2 = ex_str(m2, "standalone")
  assert_true(tex2.contains("\\caption{仅标题}\\label{fig:"))
  // 二者都空 → 仍写 \caption{} + \label(始终 caption→label)
  let model3 = ex_build_figure(
    "lbl_f", "fig", "", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let tex3 = ex_str(ex_figure_tikz(ex_fig_req(model3)), "standalone")
  assert_true(tex3.contains("\\caption{}\\label{fig:"))
  assert_true(ex_caption_before_label(tex3, "figure"))
}

///|
test "r2 export: snippet = ASCII 导言注释 + tikz;standalone 完整可编译文档" {
  let m = ex_figure_tikz(ex_fig_req(ex_min_model()))
  let tikz = ex_str(m, "tikz")
  let snippet = ex_str(m, "snippet")
  let standalone = ex_str(m, "standalone")
  assert_true(tikz.has_prefix("\\begin{tikzpicture}\n\\begin{axis}["))
  assert_true(tikz.has_suffix("\\end{tikzpicture}"))
  assert_true(!tikz.contains("\\documentclass"))
  assert_true(!tikz.contains("\\begin{figure}"))
  // snippet:注释依赖 + tikz 原文;不含 document/figure;纯 ASCII
  assert_true(snippet.has_prefix("%"))
  assert_true(snippet.contains("\\usepackage{amsmath,amssymb}"))
  assert_true(snippet.contains("\\usepackage{pgfplots}"))
  assert_true(snippet.contains("\\pgfplotsset{compat=1.18}"))
  assert_true(snippet.contains("hyperref"))
  assert_true(snippet.contains("ctexart"))
  assert_true(snippet.contains("XeLaTeX"))
  assert_true(snippet.trim_end().has_suffix(tikz))
  assert_true(snippet.contains("\\begin{tikzpicture}"))
  assert_true(!snippet.contains("\\begin{document}"))
  assert_true(!snippet.contains("\\begin{figure}"))
  assert_true(!rx_has_non_ascii(snippet))
  // standalone:完整骨架与依赖
  assert_true(standalone.contains("\\documentclass{article}"))
  assert_true(standalone.contains("!TeX program = pdflatex"))
  assert_true(standalone.contains("\\usepackage{amsmath,amssymb}"))
  assert_true(standalone.contains("\\usepackage{pgfplots}"))
  assert_true(standalone.contains("\\pgfplotsset{compat=1.18}"))
  assert_true(standalone.contains("\\usepackage[bookmarks=false]{hyperref}"))
  assert_true(standalone.contains("\\begin{document}"))
  assert_true(standalone.contains("\\end{document}"))
  assert_true(standalone.contains("\\begin{figure}[htbp]"))
  assert_true(standalone.trim_end().has_suffix("\\end{document}"))
  assert_true(!standalone.contains("\\tableofcontents"))
  // mode 回显
  let ms = ex_figure_tikz(ex_fig_req_mode(ex_min_model(), "standalone"))
  assert_eq(ex_str(ms, "mode"), "standalone")
  assert_eq(ex_str(ms, "tikz"), tikz)
  assert_eq(ex_str(ms, "snippet"), snippet)
  // 同一模型无论 mode 均返回三字段
  let mm = ex_figure_tikz(ex_fig_req_mode(ex_min_model(), "snippet"))
  assert_eq(ex_str(mm, "mode"), "snippet")
  assert_eq(ex_str(mm, "standalone"), standalone)
}

///|
test "r2 export: 中文检测覆盖 caption / 轴标签 / 图例 / 单位 / 标题 / tabular" {
  // 仅 caption 含中文
  let m1 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "中文图注", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )))
  assert_true(ex_str(m1, "standalone").contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(!rx_has_non_ascii(ex_str(m1, "snippet")))
  // 仅轴标签含中文
  let m2 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "时间", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )))
  let s2 = ex_str(m2, "standalone")
  assert_true(s2.contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(s2.contains("xlabel={时间}"))
  // 仅图例含中文
  let m3 = ex_figure_tikz(ex_fig_req(ex_scatter_model("实测", "#112233", "o", ex_pt("0", "0"))))
  assert_true(ex_str(m3, "standalone").contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(ex_str(m3, "standalone").contains("\\addlegendentry{实测}"))
  // 仅单位含中文
  let m4 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "米", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )))
  assert_true(ex_str(m4, "standalone").contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(ex_str(m4, "standalone").contains("xlabel={$x$ / 米}"))
  // report:仅标题含中文 → ctexart;仅 tabular 含中文 → ctexart
  let rep_title = ex_report("中文标题", false, [ex_para("plain")], "{}", "")
  let tex_title = ex_str(ex_report_resp(ex_report_req(rep_title)), "tex")
  assert_true(tex_title.contains("\\documentclass[UTF8]{ctexart}"))
  let tab_cn = "\\begin{tabular}{ll}\n\\hline\n测量 & 值 \\\\\n\\hline\n\\end{tabular}"
  let rep_tab = ex_report(
    "Report", false,
    [ex_table_block("Data", "lbl_t", "t", tab_cn, "{}", "")], "{}", "",
  )
  let tex_tab = ex_str(ex_report_resp(ex_report_req(rep_tab)), "tex")
  assert_true(tex_tab.contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(tex_tab.contains("测量 & 值"))
}

// ======================= 5. 散点 marker / 颜色 / 线型白名单 =======================

///|
test "r2 export: 散点 marker 白名单(o/*/x/+/square/triangle)与 RGB 颜色" {
  let cases : Array[(String, String)] = [
    ("o", "*"), ("*", "asterisk"), ("x", "x"), ("+", "+"), ("square", "square*"),
    ("triangle", "triangle*"),
  ]
  for pair in cases {
    let marker = pair.0
    let want = pair.1
    let model = ex_build_figure(
      "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
      ex_scatter("", "#AABBCC", marker, ex_pt("0", "0")), "[]", "{}", "",
    )
    let m = ex_figure_tikz(ex_fig_req(model))
    let tikz = ex_str(m, "tikz")
    assert_true(tikz.contains("only marks, mark=" + want + ", mark size=2.2pt"))
    assert_true(tikz.contains("color={rgb,255:red,170;green,187;blue,204}, draw={rgb,255:red,170;green,187;blue,204}"))
    // 空 legend 不写 \addlegendentry
    assert_eq(ex_count(tikz, "\\addlegendentry"), 0)
    assert_eq(ex_warning_list(m).length(), 0)
  }
}

///|
test "r2 export: 非法 marker/颜色/线型回退 + warning(不注入任意 TeX)" {
  let model = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "red", "diamond", ex_pt("0", "0")), "[]", "{}", "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tikz = ex_str(m, "tikz")
  assert_true(tikz.contains("mark=*, mark size=2.2pt"))
  assert_true(tikz.contains("color={rgb,255:red,192;green,57;blue,43}"))
  assert_true(!tikz.contains("mark=diamond") && !tikz.contains("color=red"))
  assert_true(ex_has_warning(m, "不在白名单"))
  assert_true(ex_has_warning(m, "颜色"))
  // 曲线:非法颜色回退调色板第 1 色;非法线型回退 solid
  let model2 = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter_hidden("Observed"),
    "[" +
    ex_curve(
      "c", "C", "blue;\\draw", "wavy", "ok",
      ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), "",
    ) +
    "]",
    "{}", "",
  )
  let m2 = ex_figure_tikz(ex_fig_req(model2))
  let t2 = ex_str(m2, "tikz")
  assert_true(t2.contains("color={rgb,255:red,31;green,111;blue,235}, solid, line width=1.2pt"))
  assert_true(!t2.contains("blue;\\draw") && !t2.contains("wavy"))
  assert_true(ex_has_warning(m2, "颜色"))
  assert_true(ex_has_warning(m2, "线型"))
  // 空颜色/空 marker/空 legend 用默认且不告警
  let m3 = ex_figure_tikz(ex_fig_req(ex_scatter_model("", "", "", ex_pt("0", "0"))))
  let t3 = ex_str(m3, "tikz")
  assert_true(t3.contains("mark=*, mark size=2.2pt"))
  assert_true(t3.contains("color={rgb,255:red,192;green,57;blue,43}"))
  assert_eq(ex_warning_list(m3).length(), 0)
}

// ======================= 6. 曲线分段 / 图例唯一 / 隐藏与空 =======================

///|
test "r2 export: 多段曲线每段一个 addplot,图例仅首段一次;隐藏/暂停/无效/空省略" {
  let curve_a = ex_curve(
    "A", "A", "#111111", "solid", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1"), ex_pt("2", "2")]) +
    "," +
    ex_seg([ex_pt("3", "3"), ex_pt("4", "4")]),
    "",
  )
  let curve_b = ex_curve(
    "B", "B", "#222222", "dashed", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]) +
    ",[]" +
    "," +
    ex_seg([ex_pt("2", "2"), ex_pt("3", "3")]),
    "",
  )
  let curve_c = ex_curve(
    "C", "C", "#333333", "solid", "paused",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), "",
  )
  let curve_d = ex_curve(
    "D", "D", "#444444", "solid", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), ",\"hidden\":true",
  )
  let curve_e = ex_curve(
    "E", "E", "#555555", "solid", "invalid",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), "",
  )
  let curve_f = ex_curve("F", "F", "#666666", "solid", "ok", "", "")
  let curve_g = ex_curve(
    "G", "G", "#777777", "solid", "empty",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), "",
  )
  let curve_h = ex_curve(
    "H", "H", "#888888", "dotted", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]), ",\"removed\":true",
  )
  let model = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "4", "0", "4",
    ex_scatter_hidden("Observed"),
    "[" +
    [curve_a, curve_b, curve_c, curve_d, curve_e, curve_f, curve_g, curve_h].join(",") +
    "]",
    "{}", "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tikz = ex_str(m, "tikz")
  // 散点隐藏 → 无 only marks、无 Observed、无其坐标
  assert_true(!tikz.contains("only marks"))
  assert_true(!tikz.contains("Observed"))
  assert_true(!tikz.contains("\\addlegendentry{Observed}"))
  // A 2 段 + B 2 段 = 4 个 addplot;仅 A、B 两个图例,各一次
  assert_eq(ex_count(tikz, "\\addplot["), 4)
  assert_eq(ex_count(tikz, "\\addlegendentry{"), 2)
  assert_eq(ex_count(tikz, "\\addlegendentry{A}"), 1)
  assert_eq(ex_count(tikz, "\\addlegendentry{B}"), 1)
  for name in ["C", "D", "E", "F", "G", "H"] {
    assert_true(!tikz.contains("\\addlegendentry{" + name + "}"))
  }
  // A 的图例在首段之后、第二段之前(不重复)
  let a1 = ex_index_of(tikz, "coordinates {(0,0) (1,1) (2,2)};")
  let a_leg = ex_index_of(tikz, "\\addlegendentry{A}")
  let a2 = ex_index_of(tikz, "coordinates {(3,3) (4,4)};")
  assert_true(a1 >= 0 && a_leg > a1 && a2 > a_leg)
  // B 的空段被跳过;图例只出现一次;首段颜色/线型正确
  assert_true(tikz.contains("\\addplot[no marks, color={rgb,255:red,34;green,34;blue,34}, dashed, line width=1.2pt] coordinates {(0,0) (1,1)};"))
  assert_true(tikz.contains("\\addplot[no marks, color={rgb,255:red,34;green,34;blue,34}, dashed, line width=1.2pt] coordinates {(2,2) (3,3)};"))
  let b_leg = ex_index_of(tikz, "\\addlegendentry{B}")
  assert_true(b_leg > ex_index_of(tikz, "coordinates {(0,0) (1,1)};") && b_leg < ex_index_of(tikz, "coordinates {(2,2) (3,3)};"))
  // 被省略的曲线颜色/线型/名称不进输出
  assert_true(!tikz.contains("red,51;") && !tikz.contains("red,68;") && !tikz.contains("red,119;") && !tikz.contains("dotted"))
  // 空曲线 F → warning;其它被省略状态不告警
  let ws = ex_warning_list(m)
  assert_eq(ws.length(), 1)
  assert_true(ws[0].contains("曲线「F」") && ws[0].contains("没有可绘制"))
  // 散点隐藏时不输出其坐标/颜色
  assert_true(!tikz.contains("red,17;green,34;blue,51"))
}

///|
test "r2 export: 断点分段(2 段→2 addplot;非法点处断开;不跨断点;1 点段省略)" {
  // 1) 两段各 2+ 点 → 2 addplot,1 个图例
  let two = ex_curve(
    "K", "K", "#111111", "solid", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1")]) +
    "," +
    ex_seg([ex_pt("2", "2"), ex_pt("3", "3")]),
    "",
  )
  let m1 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "4", "0", "4",
    ex_scatter_hidden("S"), "[" + two + "]", "{}", "",
  )))
  let t1 = ex_str(m1, "tikz")
  assert_eq(ex_count(t1, "\\addplot["), 2)
  assert_eq(ex_count(t1, "\\addlegendentry{K}"), 1)
  assert_true(t1.contains("coordinates {(0,0) (1,1)};"))
  assert_true(t1.contains("coordinates {(2,2) (3,3)};"))
  assert_eq(ex_warning_list(m1).length(), 0)
  // 2) 段内出现非法(null)点:拆成 (0,0)(1,1) 与 (3,3)(4,4)(5,5),不得跨过 (2,·)
  let broken = ex_curve(
    "K", "K", "#111111", "solid", "ok",
    ex_seg([
      ex_pt("0", "0"), ex_pt("1", "1"), ex_pt("2", "null"), ex_pt("3", "3"),
      ex_pt("4", "4"), ex_pt("5", "5"),
    ]),
    "",
  )
  let m2 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "6", "0", "6",
    ex_scatter_hidden("S"), "[" + broken + "]", "{}", "",
  )))
  let t2 = ex_str(m2, "tikz")
  assert_eq(ex_count(t2, "\\addplot["), 2)
  assert_true(t2.contains("coordinates {(0,0) (1,1)};"))
  assert_true(t2.contains("coordinates {(3,3) (4,4) (5,5)};"))
  assert_true(!t2.contains("(1,1) (3,3)"))
  assert_eq(ex_count(t2, "\\addlegendentry{K}"), 1) // 仅首段
  assert_true(ex_has_warning(m2, "断开"))
  // 3) 非法点在第 2 个:首段只剩 1 点被省略,仅输出 (2,2)(3,3),图例挂在首个输出版段
  let one = ex_curve(
    "K", "K", "#111111", "solid", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "null"), ex_pt("2", "2"), ex_pt("3", "3")]),
    "",
  )
  let m3 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "4", "0", "4",
    ex_scatter_hidden("S"), "[" + one + "]", "{}", "",
  )))
  let t3 = ex_str(m3, "tikz")
  assert_eq(ex_count(t3, "\\addplot["), 1)
  assert_true(t3.contains("coordinates {(2,2) (3,3)};"))
  assert_true(!t3.contains("(0,0)"))
  assert_eq(ex_count(t3, "\\addlegendentry{K}"), 1)
  assert_true(ex_has_warning(m3, "断开"))
  // 4) 仅 1 点的段被省略并 warning;有效段仍输出且图例一次
  let short = ex_curve(
    "K", "K", "#111111", "solid", "ok",
    ex_seg([ex_pt("0", "0")]) +
    "," +
    ex_seg([ex_pt("1", "1"), ex_pt("2", "2")]),
    "",
  )
  let m4 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "3", "0", "3",
    ex_scatter_hidden("S"), "[" + short + "]", "{}", "",
  )))
  let t4 = ex_str(m4, "tikz")
  assert_eq(ex_count(t4, "\\addplot["), 1)
  assert_true(t4.contains("coordinates {(1,1) (2,2)};"))
  assert_eq(ex_count(t4, "\\addlegendentry{K}"), 1)
  assert_true(ex_has_warning(m4, "不足 2 点"))
  // 5) 全部段无效/不足 2 点 → 曲线省略 + warning;无图例/无 addplot
  let dead = ex_curve(
    "K", "K", "#111111", "solid", "ok",
    ex_seg([ex_pt("0", "0")]) +
    "," +
    ex_seg([ex_pt("1", "null"), ex_pt("2", "null")]),
    "",
  )
  let m5 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "3", "0", "3",
    ex_scatter_hidden("S"), "[" + dead + "]", "{}", "",
  )))
  let t5 = ex_str(m5, "tikz")
  assert_eq(ex_count(t5, "\\addplot["), 0)
  assert_eq(ex_count(t5, "\\addlegendentry"), 0)
  assert_true(ex_has_warning(m5, "没有可绘制"))
}

///|
test "r2 export: 散点可见性/空/非法点跳过;隐藏散点无图例" {
  // visible=false 且 points 非空 → 不输出,无图例
  let m_hidden = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter_hidden("Observed"), "[]", "{}", "",
  )))
  let t_hidden = ex_str(m_hidden, "tikz")
  assert_true(!t_hidden.contains("only marks"))
  assert_true(!t_hidden.contains("Observed"))
  assert_true(!t_hidden.contains("(0,0)"))
  assert_eq(ex_warning_list(m_hidden).length(), 0)
  // visible=true 但 points=[] → 不输出、无图例、无 warning
  let m_empty = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("Observed", "#112233", "o", ""), "[]", "{}", "",
  )))
  let t_empty = ex_str(m_empty, "tikz")
  assert_true(!t_empty.contains("only marks") && !t_empty.contains("Observed"))
  assert_eq(ex_warning_list(m_empty).length(), 0)
  // 3 点中 1 个非法 → 仅 2 点入坐标 + warning;不产生 NaN/null
  let m_part = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0") + "," + ex_pt("1", "null") + "," + ex_pt("2", "2")),
    "[]", "{}", "",
  )))
  let t_part = ex_str(m_part, "tikz")
  assert_true(t_part.contains("coordinates {(0,0) (2,2)};"))
  assert_true(!t_part.contains("null") && !t_part.contains("NaN"))
  assert_true(ex_has_warning(m_part, "scatter 含"))
  // 全非法 → 无 addplot、无图例 + warning
  let m_all_bad = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "null") + "," + ex_pt("null", "null")),
    "[]", "{}", "",
  )))
  let t_bad = ex_str(m_all_bad, "tikz")
  assert_true(!t_bad.contains("only marks") && !t_bad.contains("\\addlegendentry"))
  assert_true(ex_has_warning(m_all_bad, "scatter 含"))
  // 散点与曲线混合:散点先输出、图例在散点之后;曲线图例不重复
  let model_mix = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "2", "0", "2",
    ex_scatter("Observed", "#c0392b", "o", ex_pt("0", "0") + "," + ex_pt("2", "2")),
    "[" +
    ex_curve("M", "Model", "#1f6feb", "solid", "ok", ex_seg([ex_pt("0", "0"), ex_pt("1", "1"), ex_pt("2", "2")]), "") +
    "]",
    "{}", "",
  )
  let m_mix = ex_figure_tikz(ex_fig_req(model_mix))
  let t_mix = ex_str(m_mix, "tikz")
  assert_eq(ex_count(t_mix, "\\addplot["), 2)
  assert_eq(ex_count(t_mix, "\\addlegendentry{Observed}"), 1)
  assert_eq(ex_count(t_mix, "\\addlegendentry{Model}"), 1)
  assert_true(ex_index_of(t_mix, "only marks") < ex_index_of(t_mix, "no marks"))
  assert_true(ex_index_of(t_mix, "\\addlegendentry{Observed}") > ex_index_of(t_mix, "only marks"))
  assert_true(ex_index_of(t_mix, "\\addlegendentry{Model}") > ex_index_of(t_mix, "no marks"))
}

// ======================= 7. 单图引用 / unresolved / layer =======================

///|
test "r2 export: 单图自引用/图层引用命中;未包含的表/行引用仍输出并列入 unresolved" {
  // 自引用 chart + layer(同图 key、图层名含需转义字符)
  let model = ex_build_figure(
    "lbl_f", "fit", "T", "本图 ref[\"fit\"];图层 ref[\"lay\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")),
    "[]",
    ex_refs([
      ("fit", ex_ref("chart", "fig:lbl_f", "图 1")),
      ("lay", ex_ref_layer("fig:lbl_f", "t^2 & 模型", "图 1 · t^2 模型")),
    ]),
    "",
  )
  let m = ex_figure_tikz(ex_fig_req(model))
  let tex = ex_str(m, "standalone")
  assert_true(tex.contains("本图 图~\\protect\\ref{fig:lbl_f};图层 图~\\protect\\ref{fig:lbl_f}（t\\textasciicircum{}2 \\& 模型）"))
  assert_eq(ex_unresolved_names(m), "")
  assert_eq(ex_warning_list(m).length(), 0)
  // layer 无 layerName 但有 text → 退化为 hyperref[同图key]{text}(仍 included)
  let model_layer_text = ex_build_figure(
    "lbl_f", "fit", "T", "层 ref[\"lay\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")),
    "[]",
    ex_refs([
      ("fit", ex_ref("chart", "fig:lbl_f", "图 1")),
      ("lay", ex_ref("layer", "fig:lbl_f", "图 1 · 拟合")),
    ]),
    "",
  )
  let mlt = ex_figure_tikz(ex_fig_req(model_layer_text))
  assert_true(ex_str(mlt, "standalone").contains("层 \\protect\\hyperref[fig:lbl_f]{图 1 · 拟合}"))
  assert_eq(ex_unresolved_names(mlt), "")
  // 未包含的表:caption ref[obs] → 表~\protect\ref{tab:lbl_obs} + unresolved(included:false)
  let model_ext = ex_build_figure(
    "lbl_f", "fit", "T", "数据见 ref[\"obs\"];另见 ref[\"row\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")),
    "[]",
    ex_refs([
      ("obs", ex_ref("table", "tab:lbl_obs", "表 1")),
      ("row", ex_ref("row", "row:r3", "行 3")),
    ]),
    "",
  )
  let mext = ex_figure_tikz(ex_fig_req(model_ext))
  let text = ex_str(mext, "standalone")
  assert_true(text.contains("数据见 表~\\protect\\ref{tab:lbl_obs};另见 \\protect\\hyperref[row:r3]{行 3}"))
  assert_true(!text.contains("表 1")) // 不得编造“表 1”编号(仅 \ref)
  let us = ex_unresolved_items(mext)
  assert_eq(us.length(), 2)
  assert_eq(ex_str(us[0], "name"), "obs")
  assert_eq(ex_str(us[0], "where"), "caption")
  assert_eq(ex_str(us[0], "key"), "tab:lbl_obs")
  match us[0].get("included") {
    Some(@json.Json::False) => ()
    _ => fail("obs unresolved 应含 included:false")
  }
  assert_eq(ex_str(us[1], "name"), "row")
  assert_eq(ex_str(us[1], "key"), "row:r3")
  match us[1].get("included") {
    Some(@json.Json::False) => ()
    _ => fail("row unresolved 应含 included:false")
  }
  // 引用缺失 name → ?? + unresolved(不输出 \ref);不编造编号
  let model_missing = ex_build_figure(
    "lbl_f", "fit", "T", "缺 ref[\"ghost\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let mm = ex_figure_tikz(ex_fig_req(model_missing))
  let tm = ex_str(mm, "standalone")
  assert_true(tm.contains("缺 ??"))
  assert_eq(ex_unresolved_names(mm), "ghost")
  let um = ex_unresolved_items(mm)
  assert_eq(ex_str(um[0], "where"), "caption")
  let _ = ex_str(um[0], "reason")
  // 单图中 row 缺 key 且无 labelId → ?? + unresolved(不生成假锚点)
  let model_row_nokey = ex_build_figure(
    "lbl_f", "fit", "T", "见 ref[\"r\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]",
    ex_refs([("r", ex_ref("row", "", "行 7"))]), "",
  )
  let mrn = ex_figure_tikz(ex_fig_req(model_row_nokey))
  assert_true(ex_str(mrn, "standalone").contains("见 ??"))
  assert_eq(ex_unresolved_names(mrn), "r")
  assert_true(!ex_str(mrn, "standalone").contains("\\hyperref"))
}

///|
test "r2 export: 请求级 refs 扩展合并(model.refs 优先);空 refs 缺失 → unresolved" {
  let model = ex_build_figure(
    "lbl_f", "fig", "T", "见 ref[\"ext\"] 与 ref[\"fig\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]",
    "{}",
    "",
  )
  let req = "{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"mode\":\"standalone\",\"model\":" +
    model +
    ",\"refs\":" +
    ex_refs([
      ("ext", ex_ref("table", "tab:ext", "表 9")),
      ("fig", ex_ref("chart", "fig:fromreq", "图 1")),
    ]) +
    "}"
  let m = ex_figure_tikz(req)
  let tex = ex_str(m, "standalone")
  // 请求级 refs 用于 key 解析:label key 取 fig:fromreq
  assert_true(tex.contains("\\label{fig:fromreq}"))
  assert_true(tex.contains("\\protect\\ref{tab:ext}"))
  assert_true(tex.contains("图~\\protect\\ref{fig:fromreq}"))
  assert_eq(ex_unresolved_names(m), "ext")
  // 无 refs 的自引用 caption → 缺失 unresolved
  let m2 = ex_figure_tikz(ex_fig_req(ex_build_figure(
    "lbl_f", "fig", "T", "见 ref[\"self\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )))
  assert_eq(ex_unresolved_names(m2), "self")
  assert_true(ex_str(m2, "standalone").contains("见 ??"))
}

// ======================= 8. report: 顺序/TOC/交叉引用/表格 =======================

///|
test "r2 export: 整篇报告 block 顺序、TOC、图注表注互引、layer 引用与标题引用" {
  // 图模型:首例 4 散点 + 2 曲线;caption 引 obs;labelName fit,labelId lbl_fit。
  let pts = [ex_pt("0", "0"), ex_pt("1", "1.1"), ex_pt("2", "3.9"), ex_pt("4", "16.2")]
  let curve1 = ex_curve(
    "t^2", "t^2", "#1f6feb", "solid", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1"), ex_pt("2", "4"), ex_pt("3", "9"), ex_pt("4", "16")]), "",
  )
  let curve2 = ex_curve(
    "1.01*t^2", "1.01*t^2", "#d97706", "dashed", "ok",
    ex_seg([ex_pt("0", "0"), ex_pt("1", "1.01"), ex_pt("2", "4.04"), ex_pt("3", "9.09"), ex_pt("4", "16.16")]), "",
  )
  let fig = ex_build_figure(
    "lbl_fit", "fit", "实测点与两条模型曲线", "数据见 ref[\"obs\"]", "t", "y", "", "", "0", "4", "0", "17",
    ex_scatter("Observed", "#c0392b", "o", pts.join(",")),
    "[" + curve1 + "," + curve2 + "]",
    "{}",
    "",
  )
  let tab = "\\begin{tabular}{rr}\n\\hline\n\\textbf{t} & \\textbf{y} \\\\\n\\hline\n$0$ & $0$ \\\\\n$4$ & $16.2$ \\\\\n\\hline\n\\end{tabular}"
  let blocks = [
    ex_heading(1, "数据与拟合"),
    ex_para("前文:ref[\"fit\"]、ref[\"obs\"] 与 ref[\"layer\"]。"),
    ex_fig_block(fig),
    ex_heading(2, "实测数据表"),
    ex_table_block("表注见 ref[\"fit\"];另见 ref[\"obs\"] 与 ref[\"layer\"]。", "lbl_obs", "obs", tab, "{}", ""),
    ex_heading(3, "对照"),
    ex_para("结尾见 ref[\"layer\"]。"),
  ]
  let refs_json = ex_refs([
    ("obs", ex_ref_labeled("table", "tab:lbl_obs", "表 1", "lbl_obs")),
    ("fit", ex_ref_labeled("chart", "fig:lbl_fit", "图 1", "lbl_fit")),
    ("layer", ex_ref_layer("fig:lbl_fit", "拟合", "图 1 · 拟合")),
  ])
  let rep = ex_report("报告:ref[\"fit\"] 与 ref[\"obs\"]", true, blocks, refs_json, "")
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  // ctexart + 完整骨架
  assert_true(tex.contains("\\documentclass[UTF8]{ctexart}"))
  assert_true(tex.contains("!TeX program = xelatex"))
  assert_true(tex.contains("\\usepackage{amsmath,amssymb}"))
  assert_true(tex.contains("\\usepackage{pgfplots}"))
  assert_true(tex.contains("\\pgfplotsset{compat=1.18}"))
  assert_true(tex.contains("\\usepackage{array}"))
  assert_true(tex.contains("\\usepackage[bookmarks=false]{hyperref}"))
  assert_true(tex.contains("\\tableofcontents"))
  assert_true(tex.contains("\\maketitle"))
  assert_true(tex.contains("\\begin{document}") && tex.contains("\\end{document}"))
  // 标题里的引用被解析且 \\protect
  assert_true(tex.contains("\\title{报告:图~\\protect\\ref{fig:lbl_fit} 与 表~\\protect\\ref{tab:lbl_obs}}"))
  // 不同级别 heading → section/subsection/subsubsection
  assert_true(tex.contains("\\section{数据与拟合}"))
  assert_true(tex.contains("\\subsection{实测数据表}"))
  assert_true(tex.contains("\\subsubsection{对照}"))
  // 顺序:title/toc → heading1 → paragraph → figure → heading2 → table → heading3 → paragraph
  let i_title = ex_index_of(tex, "\\title{")
  let i_toc = ex_index_of(tex, "\\tableofcontents")
  let i_h1 = ex_index_of(tex, "\\section{数据与拟合}")
  let i_p1 = ex_index_of(tex, "前文:")
  let i_fig = ex_index_of(tex, "\\begin{figure}[htbp]")
  let i_h2 = ex_index_of(tex, "\\subsection{实测数据表}")
  let i_tab = ex_index_of(tex, "\\begin{table}[htbp]")
  let i_h3 = ex_index_of(tex, "\\subsubsection{对照}")
  let i_p2 = ex_index_of(tex, "结尾见")
  assert_true(i_title >= 0 && i_toc > i_title && i_h1 > i_toc && i_p1 > i_h1 && i_fig > i_p1 && i_h2 > i_fig && i_tab > i_h2 && i_h3 > i_tab && i_p2 > i_h3)
  // caption 在 label 前(图/表各一)
  assert_true(ex_caption_before_label(tex, "figure"))
  assert_true(ex_caption_before_label(tex, "table"))
  assert_true(tex.contains("\\caption{数据见 表~\\protect\\ref{tab:lbl_obs}}\\label{fig:lbl_fit}"))
  assert_true(tex.contains("\\caption{表注见 图~\\protect\\ref{fig:lbl_fit};另见 表~\\protect\\ref{tab:lbl_obs} 与 图~\\protect\\ref{fig:lbl_fit}（拟合）。}\\label{tab:lbl_obs}"))
  // 正文引用
  assert_true(tex.contains("前文:图~\\protect\\ref{fig:lbl_fit}、表~\\protect\\ref{tab:lbl_obs} 与 图~\\protect\\ref{fig:lbl_fit}（拟合）。"))
  assert_true(tex.contains("结尾见 图~\\protect\\ref{fig:lbl_fit}（拟合）。"))
  // table 环境:\centering、caption/label、\small、tabular 原样(不转义)
  assert_true(tex.contains("\\begin{table}[htbp]\n\\centering\n\\caption{表注见"))
  let i_lab = ex_index_of(tex, "\\label{tab:lbl_obs}")
  let i_small = ex_index_of(tex, "\\small")
  let i_tabular = ex_index_of(tex, "\\begin{tabular}{rr}")
  let i_endtab = ex_index_of(tex, "\\end{table}")
  assert_true(i_lab >= 0 && i_small > i_lab && i_tabular > i_small && i_endtab > i_tabular)
  assert_true(tex.contains("\\textbf{t} & \\textbf{y} \\\\\n\\hline\n$0$ & $0$ \\\\\n$4$ & $16.2$ \\\\"))
  // 无残留 ref[、无 ??、无 warnings/unresolved
  assert_true(!tex.contains("ref["))
  assert_true(!tex.contains("??"))
  assert_eq(ex_unresolved_names(m), "")
  assert_eq(ex_warning_list(m).length(), 0)
  // TikZ:散点 4 + 两曲线各 5 点;3 addplot;3 legend
  assert_eq(ex_count(tex, "\\addplot["), 3)
  assert_eq(ex_count(tex, "\\addlegendentry{"), 3)
  assert_true(tex.contains("coordinates {(0,0) (1,1.1) (2,3.9) (4,16.2)};"))
  assert_true(tex.contains("coordinates {(0,0) (1,1) (2,4) (3,9) (4,16)};"))
  assert_true(tex.contains("coordinates {(0,0) (1,1.01) (2,4.04) (3,9.09) (4,16.16)};"))
  // 图标签在 table 之前;label 数量 = 2;不含多余锚点
  assert_eq(ex_label_keys(tex).join(","), "fig:lbl_fit,tab:lbl_obs")
  assert_true(!tex.contains("\\phantomsection"))
  assert_true(!tex.contains("\\hyperref["))
}

///|
test "r2 export: ASCII 报告 → article/pdfLaTeX,toc=false 不写目录,无图不加载 pgfplots" {
  let tab = ex_tabular_ascii()
  let rep = ex_report(
    "Plain Report", false,
    [
      ex_heading(1, "Intro"),
      // row 引用的显示文本由 JS 提供(ASCII "Row 3")→ 全部 ASCII,不触发 ctex。
      // 注意:table/chart/layer 引用固定输出中文“表/图”(契约要求),会使文档走 ctexart。
      ex_para("See ref[\"r\"]."),
      ex_table_block("Table caption.", "lbl_t", "tbl", tab, "{}", ",\"key\":\"tab:t\""),
    ],
    ex_refs([("r", ex_ref("row", "row:r1", "Row 3"))]),
    "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  assert_true(tex.contains("\\documentclass{article}"))
  assert_true(tex.contains("!TeX program = pdflatex"))
  assert_true(!tex.contains("ctexart"))
  assert_true(!rx_has_non_ascii(tex))
  assert_true(!tex.contains("\\tableofcontents"))
  assert_true(tex.contains("\\title{Plain Report}"))
  assert_true(tex.contains("\\section{Intro}"))
  assert_true(tex.contains("See \\protect\\hyperref[row:r1]{Row 3}."))
  assert_true(tex.contains("\\phantomsection\\label{row:r1}"))
  assert_true(tex.contains("\\caption{Table caption.}\\label{tab:t}"))
  assert_true(!tex.contains("\\usepackage{pgfplots}"))
  assert_true(!tex.contains("\\pgfplotsset"))
  assert_true(tex.contains("\\usepackage{array}"))
  assert_true(ex_caption_before_label(tex, "table"))
  assert_eq(ex_unresolved_names(m), "")
  assert_eq(ex_warning_list(m).length(), 0)
}

///|
test "r2 export: table tabular 校验(前导注释/全隐藏注释/非法形状)与 booktabs 按需加载" {
  // 带前导注释(core table_latex 标题注释)→ 合法且原样保留
  let tab_comment = "% 表标题\n\\begin{tabular}{ll}\n\\hline\nA & B \\\\\n\\hline\n\\end{tabular}"
  let rep = ex_report(
    "中文标题", false,
    [ex_table_block("注", "lbl_t", "t", tab_comment, "{}", "")], "{}", "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  assert_true(tex.contains("\\small\n% 表标题\n\\begin{tabular}{ll}"))
  // 全隐藏:core 只返回注释 → 接受,带 caption/label 的空 table + warning,不输出 tabular
  let all_hidden = "% 所有列均已隐藏,无 LaTeX 表格输出"
  let rep2 = ex_report(
    "R", false,
    [ex_table_block("空表", "lbl_e", "empty", all_hidden, "{}", "")], "{}", "",
  )
  let m2 = ex_report_resp(ex_report_req(rep2))
  let t2 = ex_str(m2, "tex")
  assert_true(t2.contains("\\begin{table}[htbp]"))
  assert_true(t2.contains("\\caption{空表}\\label{tab:"))
  assert_true(t2.contains("% 所有列均已隐藏,无 LaTeX 表格输出"))
  assert_true(!t2.contains("\\begin{tabular}"))
  assert_true(ex_has_warning(m2, "空表格"))
  // booktabs 宏出现时加载 booktabs;没有则不加载
  let tab_book = "\\begin{tabular}{ll}\n\\toprule\nA & B \\\\\n\\bottomrule\n\\end{tabular}"
  let rep3 = ex_report("R", false, [ex_table_block("T", "lbl_b", "b", tab_book, "{}", "")], "{}", "")
  let t3 = ex_str(ex_report_resp(ex_report_req(rep3)), "tex")
  assert_true(t3.contains("\\usepackage{booktabs}"))
  assert_true(t3.contains("\\toprule"))
  // 非法 tabular:不以 \begin{tabular} 开头 / 不以 \end{tabular} 结尾 / 空 / 缺字段 / 类型不对
  let bad1 = ex_report("R", false, [ex_table_block("T", "l", "n", "hello world", "{}", "")], "{}", "")
  ex_err(ex_some(ex_report_req(bad1)), "params")
  let bad2 = ex_report("R", false, [ex_table_block("T", "l", "n", "\\begin{tabular}{l}a\\end{tabular} junk", "{}", "")], "{}", "")
  ex_err(ex_some(ex_report_req(bad2)), "params")
  let bad3 = ex_report("R", false, [ex_table_block("T", "l", "n", "", "{}", "")], "{}", "")
  ex_err(ex_some(ex_report_req(bad3)), "params")
  let bad4 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"table\",\"caption\":\"T\",\"labelId\":\"l\",\"labelName\":\"n\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(bad4)), "params")
  let bad5 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"table\",\"caption\":\"T\",\"labelId\":\"l\",\"labelName\":\"n\",\"tabular\":123}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(bad5)), "params")
  let bad6 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"table\",\"caption\":\"T\",\"labelId\":\"l\",\"labelName\":\"n\",\"tabular\":\"\\\\begin{tabular}{l}a\\\\end{tabular}\"}],\"refs\":{}}"
  // 这一条其实是合法的(单行 tabular);确认不会误报
  assert_true(ex_bool(ex_ok(ex_some(ex_report_req(bad6))), "ok"))
}

// ======================= 9. row / formula / result 引用与锚点 =======================

///|
test "r2 export: report 的 row/formula/result 引用用 \\hyperref,顶部生成 \\phantomsection\\label 锚点" {
  let refs_json = ex_refs([
    ("r", ex_ref("row", "row:r1", "行 3")),
    ("f", ex_ref("formula", "form:f1", "公式 1")),
    ("res", ex_ref("result", "res:x", "结果 2")),
  ])
  let rep = ex_report(
    "R", false,
    [
      ex_heading(1, "Refs"),
      ex_para("见 ref[\"r\"]、ref[\"f\"] 与 ref[\"res\"]。"),
    ],
    refs_json, "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  assert_true(tex.contains("见 \\protect\\hyperref[row:r1]{行 3}、\\protect\\hyperref[form:f1]{公式 1} 与 \\protect\\hyperref[res:x]{结果 2}。"))
  assert_true(tex.contains("\\begin{document}\n% hyperref anchors for row/formula/result targets\n\\phantomsection\\label{row:r1}\n\\phantomsection\\label{form:f1}\n\\phantomsection\\label{res:x}\n"))
  // 三个锚点都在 title 之前、TOC 之前
  assert_true(ex_index_of(tex, "\\label{row:r1}") < ex_index_of(tex, "\\title{"))
  // 锚点只出现一次,不重复
  assert_eq(ex_count(tex, "\\label{row:r1}"), 1)
  assert_eq(ex_label_keys(tex).length(), 3)
  assert_eq(ex_unresolved_names(m), "")
  assert_eq(ex_warning_list(m).length(), 0)
  // 无 labelId/key 的 row → ?? + unresolved,不建锚点
  let rep2 = ex_report(
    "R", false,
    [ex_para("见 ref[\"r\"]。")],
    ex_refs([("r", ex_ref("row", "", "行 7"))]), "",
  )
  let m2 = ex_report_resp(ex_report_req(rep2))
  let t2 = ex_str(m2, "tex")
  assert_true(t2.contains("见 ??。"))
  assert_true(!t2.contains("\\hyperref"))
  assert_true(!t2.contains("\\phantomsection"))
  assert_eq(ex_unresolved_names(m2), "r")
}

///|
test "r2 export: row 引用只有 labelId 时由 labelId 哈希生成锚点;同目标共享锚点;不同目标撞 key 加后缀" {
  // 只有 labelId → 生成 row: + 8hex;锚点与 hyperref 用同一 key
  let rep = ex_report(
    "R", false,
    [ex_para("见 ref[\"r\"] 与 ref[\"r2\"]。")],
    ex_refs([
      ("r", "{\"kind\":\"row\",\"labelId\":\"lbl_row_3\",\"text\":\"行 3\"}"),
      ("r2", "{\"kind\":\"row\",\"labelId\":\"lbl_row_3\",\"text\":\"行 3\"}"),
    ]),
    "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  let keys = ex_label_keys(tex)
  assert_eq(keys.length(), 1)
  let k = keys[0]
  assert_true(k.has_prefix("row:"))
  assert_eq(k.length(), 12)
  assert_true(rx_key_valid(k))
  assert_true(tex.contains("见 \\protect\\hyperref[" + k + "]{行 3} 与 \\protect\\hyperref[" + k + "]{行 3}。"))
  assert_eq(ex_unresolved_names(m), "")
  assert_eq(ex_warning_list(m).length(), 0)
  // 两个不同 labelId 但显式 key 相同 → 第二个锚点加 _2 + warning;hyperref 各用各的
  let rep2 = ex_report(
    "R", false,
    [ex_para("ref[\"a\"] 与 ref[\"b\"]。")],
    ex_refs([
      ("a", "{\"kind\":\"row\",\"key\":\"row:same\",\"labelId\":\"lbl_a\",\"text\":\"行 1\"}"),
      ("b", "{\"kind\":\"row\",\"key\":\"row:same\",\"labelId\":\"lbl_b\",\"text\":\"行 2\"}"),
    ]),
    "",
  )
  let m2 = ex_report_resp(ex_report_req(rep2))
  let t2 = ex_str(m2, "tex")
  assert_true(t2.contains("\\label{row:same}\n") && t2.contains("\\label{row:same_2}\n"))
  assert_true(t2.contains("\\protect\\hyperref[row:same]{行 1}"))
  assert_true(t2.contains("\\protect\\hyperref[row:same_2]{行 2}"))
  assert_true(ex_has_warning(m2, "锚点 key"))
  // 同一 key 同 labelId 共享(不重复定义,不告警)
  let rep3 = ex_report(
    "R", false,
    [ex_para("ref[\"a\"] ref[\"b\"]")],
    ex_refs([
      ("a", "{\"kind\":\"row\",\"key\":\"row:same\",\"labelId\":\"lbl_same\",\"text\":\"行 1\"}"),
      ("b", "{\"kind\":\"row\",\"key\":\"row:same\",\"labelId\":\"lbl_same\",\"text\":\"行 1\"}"),
    ]),
    "",
  )
  let m3 = ex_report_resp(ex_report_req(rep3))
  assert_eq(ex_label_keys(ex_str(m3, "tex")).length(), 1)
  assert_eq(ex_warning_list(m3).length(), 0)
}

///|
test "r2 export: row 锚点与图标签 key 冲突时改锚点(不加坏图标签),并 warning" {
  let fig = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", ",\"key\":\"fig:k\"",
  )
  let rep = ex_report(
    "R", false,
    [
      ex_fig_block(fig),
      ex_para("行见 ref[\"r\"]。"),
    ],
    ex_refs([("r", ex_ref("row", "fig:k", "行 1"))]),
    "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  assert_true(tex.contains("\\label{fig:k}"))
  assert_true(tex.contains("\\phantomsection\\label{fig:k_2}"))
  assert_true(tex.contains("\\protect\\hyperref[fig:k_2]{行 1}"))
  assert_eq(ex_label_keys(tex).length(), 2)
  assert_true(ex_has_warning(m, "锚点 key"))
}

// ======================= 10. report 内 unresolved / warnings 传播 =======================

///|
test "r2 export: report 中缺失/未包含引用的 unresolved({name,where}) 与 ?? 占位" {
  let fig = ex_build_figure(
    "lbl_f", "fig", "T", "图注缺 ref[\"ghost\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let rep = ex_report(
    "R", false,
    [
      ex_heading(1, "H ref[\"ghost_h\"]"),
      ex_para("正文缺 ref[\"ghost_p\"];未包含图 ref[\"other\"]。"),
      ex_fig_block(fig),
      ex_table_block("表注缺 ref[\"ghost_t\"]", "lbl_t", "t", ex_tabular_ascii(), "{}", ""),
    ],
    ex_refs([("other", ex_ref("chart", "fig:other", "图 9"))]),
    "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  let us = ex_unresolved_items(m)
  assert_eq(us.length(), 5)
  let names : Array[String] = []
  let wheres : Array[String] = []
  for u in us {
    names.push(ex_str(u, "name"))
    wheres.push(ex_str(u, "where"))
  }
  assert_eq(names.join(","), "ghost_h,ghost_p,other,ghost,ghost_t")
  assert_eq(wheres.join(","), "heading[0],paragraph[1],paragraph[1],figure[2].caption,table[3].caption")
  // 未包含 chart:仍输出 \ref{fig:other} 且 included:false + key
  assert_true(tex.contains("未包含图 图~\\protect\\ref{fig:other}。"))
  let other = us[2]
  assert_eq(ex_str(other, "key"), "fig:other")
  match other.get("included") {
    Some(@json.Json::False) => ()
    _ => fail("未包含 chart 的 unresolved 应含 included:false")
  }
  // 其余占位 ??,不编造编号
  assert_true(tex.contains("\\section{H ??}"))
  assert_true(tex.contains("正文缺 ??;未包含图 图~\\protect\\ref{fig:other}。"))
  assert_true(tex.contains("图注缺 ??}\\label{fig:"))
  assert_true(tex.contains("表注缺 ??}\\label{tab:"))
  // 未包含 ref 的 included 不应为 true;缺失 name 的项不写 key
  for u in us {
    match u.get("included") {
      Some(@json.Json::True) => fail("unresolved 不应标 included:true")
      _ => ()
    }
  }
  match us[0].get("key") {
    Some(_) => fail("缺失 name 的 unresolved 不应有 key")
    None => ()
  }
  match us[1].get("key") {
    Some(_) => fail("缺失 name 的 unresolved 不应有 key")
    None => ()
  }
}

///|
test "r2 export: warnings 传播(model.warnings / report.warnings / block warnings / 跳过点)" {
  // 图模型 warnings
  let model_w = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0") + "," + ex_pt("1", "null")),
    "[]", "{}", ",\"warnings\":[\"图警告1\",\"图警告2\"]",
  )
  let m = ex_figure_tikz(ex_fig_req(model_w))
  let ws = ex_warning_list(m)
  assert_eq(ws.length(), 3)
  assert_eq(ws[0], "图警告1")
  assert_eq(ws[1], "图警告2")
  assert_true(ws[2].contains("scatter 含"))
  // report:report.warnings + 图 warnings + 表 warnings 全部汇总
  let fig_w = ex_build_figure(
    "lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}",
    ",\"warnings\":[\"块图警告\"]",
  )
  let rep = ex_report(
    "R", false,
    [
      ex_fig_block(fig_w),
      ex_table_block("T", "lbl_t", "t", ex_tabular_ascii(), "{}", ",\"warnings\":[\"块表警告\"]"),
    ],
    "{}",
    ",\"warnings\":[\"报告警告\"]",
  )
  let mr = ex_report_resp(ex_report_req(rep))
  let all = ex_warning_list(mr)
  assert_eq(all.length(), 3)
  assert_true(all[0] == "报告警告")
  let joined = all.join("|")
  assert_true(joined.contains("块图警告"))
  assert_true(joined.contains("块表警告"))
  // report 内非法坐标图的 warning 也汇总
  let rep2 = ex_report(
    "R", false,
    [ex_fig_block(model_w)], "{}", "",
  )
  let mr2 = ex_report_resp(ex_report_req(rep2))
  let all2 = ex_warning_list(mr2)
  assert_eq(all2.length(), 3)
  assert_true(all2[0] == "图警告1" && all2[1] == "图警告2")
  assert_true(all2[2].contains("scatter 含"))
}

// ======================= 11. 非法请求/模型 → errors 不崩溃 =======================

///|
test "r2 export: 非导出 op / 非法 JSON / 缺 op 返回 None;被接管 op 的请求级错误 → file" {
  // 交回 protocol 通用分派
  assert_true(ex_is_none("{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}"))
  assert_true(ex_is_none("{\"op\":\"table_latex\",\"language\":\"0.1\",\"cells\":[]}"))
  assert_true(ex_is_none("{\"op\":\"latex\",\"language\":\"0.1\",\"cells\":[]}"))
  assert_true(ex_is_none("{\"op\":\"unknown\"}"))
  assert_true(ex_is_none("{\"op\":123}"))
  assert_true(ex_is_none("{\"language\":\"0.1\"}"))
  assert_true(ex_is_none("not json at all"))
  assert_true(ex_is_none("[1,2,3]"))
  assert_true(ex_is_none(""))
  // 被接管 op:请求级错误 → Some(ok:false, code=file)
  ex_err(ex_some("{\"op\":\"figure_tikz\"}"), "file") // 缺 language
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":\"9.9\",\"model\":{}}"), "file")
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":123,\"model\":{}}"), "file")
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":\"0.1\"}"), "file") // 缺 model
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"model\":[]}"), "file")
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"model\":" + ex_min_model() + ",\"mode\":\"weird\"}"), "file")
  ex_err(ex_some("{\"op\":\"figure_tikz\",\"language\":\"0.1\",\"model\":" + ex_min_model() + ",\"mode\":5}"), "file")
  ex_err(ex_some("{\"op\":\"report_latex\"}"), "file")
  ex_err(ex_some("{\"op\":\"report_latex\",\"language\":\"0.1\"}"), "file")
  ex_err(ex_some("{\"op\":\"report_latex\",\"language\":\"0.1\",\"report\":[]}"), "file")
  // 错误响应只含 ok/errors,每项 code/message/hint
  let em = ex_json(ex_some("{\"op\":\"figure_tikz\",\"language\":\"9.9\",\"model\":{}}"))
  let errs = ex_arr(em, "errors")
  assert_eq(errs.length(), 1)
  match errs[0] {
    @json.Json::Object(e) => {
      assert_eq(ex_str(e, "code"), "file")
      assert_true(ex_str(e, "message").contains("language"))
      assert_true(ex_str(e, "hint").length() > 0)
    }
    _ => fail("errors[0] 不是对象")
  }
}

///|
test "r2 export: 非法 figure 模型 → params 错误(不崩溃);缺失/退化轴限、坏形状" {
  // 空对象 → 缺必填数值/字符串
  ex_err(ex_some(ex_fig_req("{}")), "params")
  // xMin == xMax / xMin > xMax / y 退化
  let eq = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "1", "1", "0", "1", ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "")
  ex_err(ex_some(ex_fig_req(eq)), "params")
  let rev = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "2", "1", "0", "1", ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "")
  ex_err(ex_some(ex_fig_req(rev)), "params")
  let yrev = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "2", "2", ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "")
  ex_err(ex_some(ex_fig_req(yrev)), "params")
  // 轴限类型不对 / 字符串 / 缺失
  let xstr = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "0", "\"4\"", "0", "1", ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "")
  ex_err(ex_some(ex_fig_req(xstr)), "params")
  let xmissing = "{\"cellId\":\"c1\",\"title\":\"T\",\"caption\":\"\",\"xMin\":0,\"yMin\":0,\"yMax\":1,\"scatter\":{\"visible\":false},\"curves\":[]}"
  ex_err(ex_some(ex_fig_req(xmissing)), "params")
  // scatter 形状不对 / points 不是数组 / curves 不是数组 / curve 不是对象
  let sc_bad = "{\"cellId\":\"c1\",\"labelId\":\"l\",\"xMin\":0,\"xMax\":1,\"yMin\":0,\"yMax\":1,\"scatter\":[],\"curves\":[]}"
  ex_err(ex_some(ex_fig_req(sc_bad)), "params")
  let pts_bad = "{\"cellId\":\"c1\",\"labelId\":\"l\",\"xMin\":0,\"xMax\":1,\"yMin\":0,\"yMax\":1,\"scatter\":{\"visible\":true,\"points\":\"oops\"},\"curves\":[]}"
  ex_err(ex_some(ex_fig_req(pts_bad)), "params")
  let curves_bad = "{\"cellId\":\"c1\",\"labelId\":\"l\",\"xMin\":0,\"xMax\":1,\"yMin\":0,\"yMax\":1,\"scatter\":{\"visible\":false},\"curves\":{}}"
  ex_err(ex_some(ex_fig_req(curves_bad)), "params")
  let curve_bad = "{\"cellId\":\"c1\",\"labelId\":\"l\",\"xMin\":0,\"xMax\":1,\"yMin\":0,\"yMax\":1,\"scatter\":{\"visible\":false},\"curves\":[\"oops\"]}"
  ex_err(ex_some(ex_fig_req(curve_bad)), "params")
  let seg_bad = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1", ex_scatter_hidden("S"), "[{\"name\":\"c\",\"state\":\"ok\",\"segments\":\"oops\"}]", "{}", "")
  ex_err(ex_some(ex_fig_req(seg_bad)), "params")
  let seg_item_bad = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1", ex_scatter_hidden("S"), "[{\"name\":\"c\",\"state\":\"ok\",\"segments\":[123]}]", "{}", "")
  ex_err(ex_some(ex_fig_req(seg_item_bad)), "params")
  // 字符串字段类型不对 → params
  let title_bad = "{\"cellId\":\"c1\",\"labelId\":\"l\",\"title\":123,\"xMin\":0,\"xMax\":1,\"yMin\":0,\"yMax\":1,\"scatter\":{\"visible\":false},\"curves\":[]}"
  ex_err(ex_some(ex_fig_req(title_bad)), "params")
  let hidden_bad = ex_build_figure("lbl_f", "fig", "T", "", "x", "y", "", "", "0", "1", "0", "1", ex_scatter_hidden("S"), "[{\"name\":\"c\",\"state\":\"ok\",\"hidden\":\"yes\",\"segments\":[]}]", "{}", "")
  ex_err(ex_some(ex_fig_req(hidden_bad)), "params")
}

///|
test "r2 export: 非法 report 模型 → params(blocks/type/level/figure/table/refs 形状)" {
  // blocks 不是数组
  let b1 = "{\"title\":\"R\",\"blocks\":{},\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b1)), "params")
  // block 不是对象
  let b2 = "{\"title\":\"R\",\"blocks\":[1],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b2)), "params")
  // 缺 type / type 非字符串 / 未知 type
  let b3 = "{\"title\":\"R\",\"blocks\":[{\"text\":\"x\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b3)), "params")
  let b4 = "{\"title\":\"R\",\"blocks\":[{\"type\":7}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b4)), "params")
  let b5 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"video\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b5)), "params")
  // heading level 非法
  let b6 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"heading\",\"level\":4,\"text\":\"x\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b6)), "params")
  let b7 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"heading\",\"level\":\"1\",\"text\":\"x\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b7)), "params")
  // paragraph text 非字符串
  let b8 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"paragraph\",\"text\":5}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b8)), "params")
  // figure 缺 model / model 非对象 / model 内容非法
  let b9 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"figure\"}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b9)), "params")
  let b10 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"figure\",\"model\":[]}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b10)), "params")
  let b11 = "{\"title\":\"R\",\"blocks\":[{\"type\":\"figure\",\"model\":{\"xMin\":0,\"xMax\":0,\"yMin\":0,\"yMax\":1}}],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b11)), "params")
  // title / toc 类型不对
  let b12 = "{\"title\":5,\"blocks\":[],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b12)), "params")
  let b13 = "{\"title\":\"R\",\"toc\":\"yes\",\"blocks\":[],\"refs\":{}}"
  ex_err(ex_some(ex_report_req(b13)), "params")
  // 空 blocks / 缺 blocks 合法(空文档)
  let m_empty = ex_report_resp(ex_report_req("{\"title\":\"R\",\"blocks\":[],\"refs\":{}}"))
  let t_empty = ex_str(m_empty, "tex")
  assert_true(t_empty.contains("\\begin{document}") && t_empty.contains("\\end{document}"))
  assert_true(t_empty.contains("\\documentclass{article}")) // 全 ASCII
  let m_noblocks = ex_report_resp(ex_report_req("{\"title\":\"R\"}"))
  assert_true(ex_str(m_noblocks, "tex").contains("\\end{document}"))
}

// ======================= 12. 结构一致性/纯度 =======================

///|
test "r2 export: 输出确定性(同请求逐字节一致)且不修改请求字符串" {
  let req = ex_fig_req(ex_min_model())
  let a = ex_some(req)
  let b = ex_some(req)
  assert_eq(a, b)
  let rep = ex_report_req(
    ex_report(
      "R", true,
      [ex_heading(1, "H"), ex_fig_block(ex_min_model())],
      "{}", "",
    ),
  )
  let ra = ex_some(rep)
  let rb = ex_some(rep)
  assert_eq(ra, rb)
  // 响应是合法 JSON 且 ok:true
  assert_true(ex_bool(ex_ok(ra), "ok"))
  // 独立图/报告都含 caption 在 label 前;caption/label 各恰一次
  let tex = ex_str(ex_ok(ra), "tex")
  assert_eq(ex_count(tex, "\\caption{"), 1)
  assert_eq(ex_count(tex, "\\label{"), 1)
  let fig_tex = ex_str(ex_ok(a), "standalone")
  assert_eq(ex_count(fig_tex, "\\caption{"), 1)
  assert_eq(ex_count(fig_tex, "\\label{"), 1)
}

///|
test "r2 export: 标题/正文/图注中的 \\protect\\ref 与 \\protect\\hyperref(移动参数)" {
  let fig = ex_build_figure(
    "lbl_f", "fig", "T", "caption ref[\"r\"]", "x", "y", "", "", "0", "1", "0", "1",
    ex_scatter("S", "#112233", "o", ex_pt("0", "0")), "[]", "{}", "",
  )
  let rep = ex_report(
    "Title ref[\"r\"]", false,
    [
      ex_heading(1, "H ref[\"r\"]"),
      ex_fig_block(fig),
      ex_para("P ref[\"r\"]"),
    ],
    ex_refs([("r", ex_ref("row", "row:r1", "行 3"))]),
    "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  // 标题/标题行/正文/图注全部使用 \protect\hyperref(或 \ref),不出现裸 \hyperref[
  assert_true(tex.contains("\\title{Title \\protect\\hyperref[row:r1]{行 3}}"))
  assert_true(tex.contains("\\section{H \\protect\\hyperref[row:r1]{行 3}}"))
  assert_true(tex.contains("P \\protect\\hyperref[row:r1]{行 3}"))
  assert_true(tex.contains("\\caption{caption \\protect\\hyperref[row:r1]{行 3}}\\label{fig:"))
  assert_eq(ex_count(tex, "\\protect\\hyperref[row:r1]{行 3}"), 4)
  assert_eq(ex_unresolved_names(m), "")
  // 锚点在顶部,hyperref 全都有目标
  assert_true(tex.contains("\\phantomsection\\label{row:r1}"))
}

///|
test "r2 export: table block 局部 refs 生效(覆盖全局;全局看不到局部)" {
  let tab = ex_tabular_ascii()
  let local_refs = ex_refs([
    ("t", ex_ref("table", "tab:local", "表 1")),
    ("tbl", ex_ref("table", "tab:local", "表 1")),
  ])
  let rep = ex_report(
    "R", false,
    [
      ex_para("正文见 ref[\"t\"]。"), // 全局 refs 为空 → 找不到
      ex_table_block("表注见 ref[\"t\"]。", "lbl_t", "t", tab, local_refs, ""),
    ],
    "{}", "",
  )
  let m = ex_report_resp(ex_report_req(rep))
  let tex = ex_str(m, "tex")
  // 表 block 的局部 refs 参与自身 label key 解析与 caption 渲染
  assert_true(tex.contains("\\begin{table}[htbp]"))
  assert_true(tex.contains("\\caption{表注见 表~\\protect\\ref{tab:local}。}\\label{tab:local}"))
  // 正文(全局 refs)看不到局部 refs → ?? + unresolved
  assert_true(tex.contains("正文见 ??。"))
  assert_eq(ex_unresolved_names(m), "t")
  let us = ex_unresolved_items(m)
  assert_eq(ex_str(us[0], "where"), "paragraph[0]")
  // 图/表标签只来自 block 局部 refs:一个 tab:local;无 Figure 相关
  assert_eq(ex_label_keys(tex).join(","), "tab:local")
}
