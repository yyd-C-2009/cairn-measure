// Cairn Measure native-ui · 拟合/光谱摘要面板（阶段 4）
// 区分「优化收敛」与「统计量可用」；空标准误一律显示「不可用」，不显示 0。

///|
fn jnum_text_or(
  m : Map[String, @json.Json],
  key : String,
  notation : String,
  unavailable : String,
) -> String {
  match m.get(key) {
    Some(@json.Json::Number(v, ..)) =>
      if v.is_finite() {
        fmt_real(v, notation)
      } else {
        unavailable
      }
    _ => unavailable
  }
}

///|
fn stats_status(fm : Map[String, @json.Json], params_has_se : Bool) -> (Bool, String) {
  let cov_available = match fm.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let note = get_string_or(fm, "covarianceNote", "")
  let ok = cov_available && params_has_se
  let reason = if ok {
    ""
  } else if note != "" {
    note
  } else if !cov_available {
    "协方差矩阵不可用"
  } else {
    "标准误不可用"
  }
  (ok, reason)
}

///|
/// 参数标准误文本：空 / null / 统计量不可用一律显示「不可用」，绝不显示 0。
fn fit_se_text(
  pm : Map[String, @json.Json],
  stats_ok : Bool,
  notation : String,
) -> String {
  match pm.get("se") {
    Some(@json.Json::Number(sv, ..)) =>
      if stats_ok && sv.is_finite() {
        fmt_real(sv, notation)
      } else {
        "不可用"
      }
    _ => "不可用"
  }
}

///|
fn fitnl_panel_nodes(
  fm : Map[String, @json.Json],
  notation : String,
) -> Array[@widget.Node] {
  let out : Array[@widget.Node] = []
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
  let params : Array[@json.Json] = match json_get_array(fm, "params") {
    Some(a) => a
    None => []
  }
  let has_se = se_available_any(params)
  let (stats_ok, stats_reason) = stats_status(fm, has_se)
  let head_color = if converged {
    "success"
  } else {
    "danger"
  }
  let head_text = if converged {
    "优化收敛"
  } else if status != "" {
    "优化未收敛（" + status + "）"
  } else {
    "优化状态未知"
  }
  let stats_text = if stats_ok {
    "统计量可用"
  } else {
    "统计量不可用：" + stats_reason
  }
  out.push(@ui.text("拟合面板", font_size=19.0, wrap=false))
  out.push(@ui.text(head_text + " ｜ " + stats_text, font_size=17.0, color=head_color, wrap=true))
  let meta = "模型：" +
    get_string_or(fm, "modelFormula", get_string_or(fm, "modelName", "")) +
    " · 误差模型：" +
    get_string_or(fm, "errorModel", "") +
    " · 权重：" +
    get_string_or(fm, "weightMode", "") +
    " · 有效点：" +
    jnum_text_or(fm, "effectivePoints", notation, "—") +
    " · 跳过：" +
    jnum_text_or(fm, "skippedPoints", notation, "0") +
    " · χ²=" +
    jnum_text_or(fm, "chiSquare", notation, "—") +
    " · dof=" +
    jnum_text_or(fm, "dof", notation, "—") +
    " · 约化χ²=" +
    jnum_text_or(fm, "reducedChiSquare", notation, "—")
  out.push(@ui.text(meta, font_size=17.0, color="text_secondary", wrap=true))
  if msg != "" {
    out.push(@ui.text("说明：" + msg, font_size=17.0, color="text_secondary", wrap=true))
  }
  if params.length() > 0 {
    let columns : Array[@ui.TableColumn] = [
      @ui.TableColumn::make("参数", 120.0),
      @ui.TableColumn::make("值", 220.0),
      @ui.TableColumn::make("标准误", 180.0),
      @ui.TableColumn::make("单位", 110.0),
      @ui.TableColumn::make("状态", 160.0),
    ]
    let rows : Array[@ui.TableRow] = []
    for p in params {
      match p {
        @json.Json::Object(pm) => {
          let name = get_string_or(pm, "name", "?")
          let unit = get_string_or(pm, "unit", "")
          let fixed = match pm.get("fixed") {
            Some(@json.Json::True) => true
            _ => false
          }
          let at_bound = get_string_or(pm, "atBound", "")
          let val_text = jnum_text_or(pm, "value", notation, "—")
          let se_text = fit_se_text(pm, stats_ok, notation)
          let state = if fixed {
            "固定"
          } else if at_bound != "" {
            "触界：" + at_bound
          } else if !stats_ok {
            "SE 不可用"
          } else if se_text == "不可用" {
            "SE 不可用"
          } else {
            "正常"
          }
          rows.push(@ui.TableRow::make([name, val_text, se_text, unit, state]))
        }
        _ => ()
      }
    }
    let rows_store = @base.Store::new(rows)
    out.push(@ui.table(columns, rows_store, width=960.0, row_height=26.0))
  }
  out
}

///|
fn spectrum_panel_nodes(
  sp : Map[String, @json.Json],
  notation : String,
) -> Array[@widget.Node] {
  let out : Array[@widget.Node] = []
  let converged = match sp.get("optimizerConverged") {
    Some(@json.Json::True) => true
    Some(@json.Json::False) => false
    _ => get_string_or(sp, "status", "") == "ok"
  }
  let status = get_string_or(sp, "status", "")
  let msg = get_string_or(sp, "message", "")
  let cov_available = match sp.get("covariance") {
    Some(@json.Json::Array(a)) => a.length() > 0
    _ => false
  }
  let cov_note = get_string_or(sp, "covarianceNote", "")
  let stats_ok = cov_available
  let head_color = if converged {
    "success"
  } else {
    "danger"
  }
  let head_text = if converged {
    "优化收敛"
  } else if status != "" {
    "优化未收敛（" + status + "）"
  } else {
    "优化状态未知"
  }
  let stats_text = if stats_ok {
    "统计量可用"
  } else if cov_note != "" {
    "统计量不可用：" + cov_note
  } else {
    "统计量不可用：协方差矩阵不可用"
  }
  out.push(@ui.text("光谱拟合面板", font_size=19.0, wrap=false))
  out.push(@ui.text(head_text + " ｜ " + stats_text, font_size=17.0, color=head_color, wrap=true))
  let meta = "模型：" +
    get_string_or(sp, "model", "") +
    " · 基线：" +
    get_string_or(sp, "baseline", "") +
    " · 权重：" +
    get_string_or(sp, "weightMode", "") +
    " · 有效点：" +
    jnum_text_or(sp, "effectivePoints", notation, "—") +
    " · χ²=" +
    jnum_text_or(sp, "chiSquare", notation, "—") +
    " · dof=" +
    jnum_text_or(sp, "dof", notation, "—") +
    " · rank=" +
    jnum_text_or(sp, "rank", notation, "—")
  out.push(@ui.text(meta, font_size=17.0, color="text_secondary", wrap=true))
  if msg != "" {
    out.push(@ui.text("说明：" + msg, font_size=17.0, color="text_secondary", wrap=true))
  }
  let peaks : Array[@json.Json] = match json_get_array(sp, "peaks") {
    Some(a) => a
    None => []
  }
  if peaks.length() > 0 {
    let columns : Array[@ui.TableColumn] = [
      @ui.TableColumn::make("峰", 60.0),
      @ui.TableColumn::make("中心", 160.0),
      @ui.TableColumn::make("中心SE", 150.0),
      @ui.TableColumn::make("高度", 150.0),
      @ui.TableColumn::make("高度SE", 150.0),
      @ui.TableColumn::make("FWHM", 150.0),
      @ui.TableColumn::make("面积", 140.0),
    ]
    let rows : Array[@ui.TableRow] = []
    for p in peaks {
      match p {
        @json.Json::Object(pm) => {
          let idx = jnum_text_or(pm, "index", notation, "?")
          let center = jnum_text_or(pm, "center", notation, "—")
          let center_se = if stats_ok {
            jnum_text_or(pm, "centerSe", notation, "不可用")
          } else {
            "不可用"
          }
          let height = jnum_text_or(pm, "height", notation, "—")
          let height_se = if stats_ok {
            jnum_text_or(pm, "heightSe", notation, "不可用")
          } else {
            "不可用"
          }
          let fwhm = jnum_text_or(pm, "fwhm", notation, "—")
          let area = jnum_text_or(pm, "area", notation, "—")
          rows.push(@ui.TableRow::make([idx, center, center_se, height, height_se, fwhm, area]))
        }
        _ => ()
      }
    }
    let rows_store = @base.Store::new(rows)
    out.push(@ui.table(columns, rows_store, width=980.0, row_height=26.0))
  }
  out
}

///|
fn build_fit_panel(ctx : AppCtx, raw : @json.Json) -> @widget.Node {
  let (_digits, notation) = display_options(ctx.doc)
  match raw {
    @json.Json::Object(m) => {
      let children : Array[@widget.Node] = []
      match m.get("fitnl") {
        Some(@json.Json::Object(fm)) =>
          for n in fitnl_panel_nodes(fm, notation) {
            children.push(n)
          }
        _ => ()
      }
      match m.get("spectrum") {
        Some(@json.Json::Object(sp)) =>
          for n in spectrum_panel_nodes(sp, notation) {
            children.push(n)
          }
        _ => ()
      }
      match m.get("fit") {
        Some(@json.Json::Object(fi)) => {
          let coefs : Array[@json.Json] = match json_get_array(fi, "coefficients") {
            Some(a) => a
            None => []
          }
          if coefs.length() > 0 && m.get("fitnl") is None {
            let parts : Array[String] = []
            for c in coefs {
              match c {
                @json.Json::Number(v, ..) => parts.push(fmt_real(v, notation))
                _ => ()
              }
            }
            let degree = jnum_text_or(fi, "degree", notation, "?")
            let rss = jnum_text_or(fi, "residualSumSquares", notation, "—")
            children.push(
              @ui.text(
                "多项式拟合（次数 " + degree + "）：系数 [" + parts.join(", ") + "]，RSS=" + rss,
                font_size=17.0,
                color="text_secondary",
                wrap=true,
              ),
            )
          }
        }
        _ => ()
      }
      if children.length() == 0 {
        @ui.col([], height=0.0)
      } else {
        @ui.col(children, row_gap=6.0)
      }
    }
    _ => @ui.col([], height=0.0)
  }
}
