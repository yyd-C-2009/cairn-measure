// Cairn Measure native-ui · 图表（阶段 4）
// 同一份内核响应 raw JSON 驱动绘图：散点 + 误差棒 + 连续曲线 + 缩放/平移/游标 +
// 残差子图 + 光谱峰标记。不复制任何数值算法。

///|
struct ChartPoint {
  x : Double
  y : Double
  xe : Double
  ye : Double
}

///|
struct ChartCurve {
  name : String
  color : String
  style : String
  hidden : Bool
  state : String
  segments : Array[Array[(Double, Double)]]
}

///|
struct ChartPeak {
  index : Int
  center : Double
  fwhm : Double
  height : Double
}

///|
struct ChartModel {
  points : Array[ChartPoint]
  curves : Array[ChartCurve]
  residuals : Array[(Double, Double)]
  peaks : Array[ChartPeak]
  x0 : Double
  x1 : Double
  y0 : Double
  y1 : Double
  x_label : String
  y_label : String
  x_unit : String
  y_unit : String
  title : String
}

///|
struct ChartZoom {
  mut key : String
  mut x0 : Double
  mut x1 : Double
  mut y0 : Double
  mut y1 : Double
}

///|
fn chart_tick_text(v : Double) -> String {
  fmt_real(v, "auto")
}

///|
fn jnum_or(m : Map[String, @json.Json], key : String, dflt : Double) -> Double {
  match json_get_number(m, key) {
    Some(v) => v
    None => dflt
  }
}

///|
/// 类型化值（measure/real/int）→ (中心值, 标准不确定度, 单位)。
fn typed_point_value(j : @json.Json) -> (Double, Double, String) {
  match j {
    @json.Json::Object(m) => {
      let kind = get_string_or(m, "kind", "")
      if kind == "measure" {
        let v = jnum_or(m, "value", 0.0)
        let u = jnum_or(m, "uncertainty", 0.0)
        let unit = get_string_or(m, "unit", "")
        (v, u, unit)
      } else if kind == "int" {
        let s = get_string_or(m, "value", "0")
        let v = @string.parse_int(s) catch { _ => 0 }
        (v.to_double(), 0.0, "")
      } else {
        (jnum_or(m, "value", 0.0), 0.0, "")
      }
    }
    @json.Json::Number(v, ..) => (v, 0.0, "")
    _ => (0.0, 0.0, "")
  }
}

///|
fn parse_chart_model(raw : @json.Json) -> ChartModel? {
  match raw {
    @json.Json::Object(m) => {
      let kind = get_string_or(m, "kind", "")
      if kind != "scatter" {
        return None
      }
      let points : Array[ChartPoint] = []
      match json_get_array(m, "points") {
        Some(arr) =>
          for p in arr {
            match p {
              @json.Json::Object(pm) => {
                let xv = match pm.get("x") {
                  Some(v) => typed_point_value(v)
                  None => (0.0, 0.0, "")
                }
                let yv = match pm.get("y") {
                  Some(v) => typed_point_value(v)
                  None => (0.0, 0.0, "")
                }
                points.push({ x: xv.0, y: yv.0, xe: xv.1, ye: yv.1 })
              }
              _ => ()
            }
          }
        None => ()
      }
      let curves : Array[ChartCurve] = []
      match json_get_array(m, "curves") {
        Some(arr) =>
          for c in arr {
            match c {
              @json.Json::Object(cm) => {
                let name = get_string_or(cm, "name", "")
                let color = get_string_or(cm, "color", "")
                let style = get_string_or(cm, "style", "solid")
                let hidden = match cm.get("hidden") {
                  Some(@json.Json::True) => true
                  _ => false
                }
                let state = get_string_or(cm, "state", "")
                let segments : Array[Array[(Double, Double)]] = []
                match json_get_array(cm, "segments") {
                  Some(segs) =>
                    for s in segs {
                      match s {
                        @json.Json::Object(sm) => {
                          let pts : Array[(Double, Double)] = []
                          match json_get_array(sm, "points") {
                            Some(pv) =>
                              for pt in pv {
                                match pt {
                                  @json.Json::Object(pm) => {
                                    let x = jnum_or(pm, "x", 0.0)
                                    let y = jnum_or(pm, "y", 0.0)
                                    if x.is_finite() && y.is_finite() {
                                      pts.push((x, y))
                                    }
                                  }
                                  _ => ()
                                }
                              }
                            None => ()
                          }
                          if pts.length() > 0 {
                            segments.push(pts)
                          }
                        }
                        _ => ()
                      }
                    }
                  None => ()
                }
                curves.push({ name, color, style, hidden, state, segments })
              }
              _ => ()
            }
          }
        None => ()
      }
      let residuals : Array[(Double, Double)] = []
      let peaks : Array[ChartPeak] = []
      match m.get("fitnl") {
        Some(@json.Json::Object(fm)) => {
          let xs : Array[@json.Json] = match json_get_array(fm, "xValues") {
            Some(a) => a
            None => []
          }
          let rs : Array[@json.Json] = match json_get_array(fm, "residuals") {
            Some(a) => a
            None => []
          }
          let n = if xs.length() < rs.length() {
            xs.length()
          } else {
            rs.length()
          }
          for i = 0; i < n; i = i + 1 {
            let x = match xs[i] {
              @json.Json::Number(v, ..) => v
              _ => 0.0
            }
            let r = match rs[i] {
              @json.Json::Number(v, ..) => v
              _ => 0.0
            }
            if x.is_finite() && r.is_finite() {
              residuals.push((x, r))
            }
          }
        }
        _ => ()
      }
      match m.get("spectrum") {
        Some(@json.Json::Object(sp)) => {
          if residuals.length() == 0 {
            let xs : Array[@json.Json] = match json_get_array(sp, "xValues") {
              Some(a) => a
              None => []
            }
            let rs : Array[@json.Json] = match json_get_array(sp, "residuals") {
              Some(a) => a
              None => []
            }
            let n = if xs.length() < rs.length() {
              xs.length()
            } else {
              rs.length()
            }
            for i = 0; i < n; i = i + 1 {
              let x = match xs[i] {
                @json.Json::Number(v, ..) => v
                _ => 0.0
              }
              let r = match rs[i] {
                @json.Json::Number(v, ..) => v
                _ => 0.0
              }
              if x.is_finite() && r.is_finite() {
                residuals.push((x, r))
              }
            }
          }
          match json_get_array(sp, "peaks") {
            Some(pk) =>
              for p in pk {
                match p {
                  @json.Json::Object(pm) => {
                    let idx = match json_get_number(pm, "index") {
                      Some(v) => v.round().to_int()
                      None => peaks.length() + 1
                    }
                    peaks.push({
                      index: idx,
                      center: jnum_or(pm, "center", 0.0),
                      fwhm: jnum_or(pm, "fwhm", 0.0),
                      height: jnum_or(pm, "height", 0.0),
                    })
                  }
                  _ => ()
                }
              }
            None => ()
          }
        }
        _ => ()
      }
      let x0 = jnum_or(m, "autoXMin", jnum_or(m, "xMin", 0.0))
      let x1 = jnum_or(m, "autoXMax", jnum_or(m, "xMax", 1.0))
      let y0 = jnum_or(m, "autoYMin", jnum_or(m, "yMin", 0.0))
      let y1 = jnum_or(m, "autoYMax", jnum_or(m, "yMax", 1.0))
      Some({
        points,
        curves,
        residuals,
        peaks,
        x0,
        x1,
        y0,
        y1,
        x_label: get_string_or(m, "xLabel", ""),
        y_label: get_string_or(m, "yLabel", ""),
        x_unit: get_string_or(m, "xUnit", ""),
        y_unit: get_string_or(m, "yUnit", ""),
        title: get_string_or(m, "title", ""),
      })
    }
    _ => None
  }
}

///|
fn ensure_range(lo : Double, hi : Double) -> (Double, Double) {
  let a = if lo.is_finite() {
    lo
  } else {
    0.0
  }
  let b = if hi.is_finite() {
    hi
  } else {
    1.0
  }
  if b > a {
    (a, b)
  } else if b == a {
    if a == 0.0 {
      (-1.0, 1.0)
    } else {
      (a - 0.5 * abs_d(a), a + 0.5 * abs_d(a))
    }
  } else {
    (b, a)
  }
}

///|
fn chart_range_key(x0 : Double, x1 : Double, y0 : Double, y1 : Double) -> String {
  x0.to_string() +
  "," +
  x1.to_string() +
  "," +
  y0.to_string() +
  "," +
  y1.to_string()
}

///|
fn get_chart_zoom(ctx : AppCtx, cell_id : String, model : ChartModel) -> ChartZoom {
  let (fx0, fx1) = ensure_range(model.x0, model.x1)
  let (fy0, fy1) = ensure_range(model.y0, model.y1)
  let key = chart_range_key(fx0, fx1, fy0, fy1)
  match ctx.chart_zooms.get(cell_id) {
    Some(z) => {
      if z.key != key {
        z.key = key
        z.x0 = fx0
        z.x1 = fx1
        z.y0 = fy0
        z.y1 = fy1
      }
      z
    }
    None => {
      let z : ChartZoom = { key, x0: fx0, x1: fx1, y0: fy0, y1: fy1 }
      ctx.chart_zooms[cell_id] = z
      z
    }
  }
}

///|
/// 绘图区几何：有残差时上方主图 + 下方残差子图。
/// 返回 (px, py, pw, ph, rx, ry, rw, rh)。
fn chart_rects(w : @widget.Widget, has_resid : Bool) -> (Double, Double, Double, Double, Double, Double, Double, Double) {
  let rw_total = w.rect.w
  let rh_total = w.rect.h
  let left = 110.0
  let right = 62.0
  let top = 34.0
  let bottom = 58.0
  let total_w = (rw_total - left - right).max(20.0)
  let total_h = (rh_total - top - bottom).max(20.0)
  if has_resid {
    let gap = 38.0
    let main_h = (total_h * 0.68).max(10.0)
    let resid_top = top + main_h + gap
    let resid_h = (rh_total - resid_top - bottom).max(10.0)
    (left, top, total_w, main_h, left, resid_top, total_w, resid_h)
  } else {
    (left, top, total_w, total_h, left, top, total_w, total_h)
  }
}

///|
fn draw_chart(
  w : @widget.Widget,
  p : @render.Painter,
  model : ChartModel,
  zoom : ChartZoom,
  hover : Ref[(Double, Double)?],
) -> Unit {
  let rw = w.rect.w
  let rh = w.rect.h
  if rw <= 4.0 || rh <= 4.0 {
    return
  }
  p.set_fill_color(@theme.theme_bg_panel())
  p.fill_rect(0.0, 0.0, rw, rh)
  p.set_stroke_color(@theme.theme_border())
  p.set_line_width(1.0)
  p.stroke_rect(0.5, 0.5, rw - 1.0, rh - 1.0)
  let has_resid = model.residuals.length() > 0
  let (px, py, pw, ph, rx, ry, rw2, rh2) = chart_rects(w, has_resid)
  let (x0, x1) = ensure_range(zoom.x0, zoom.x1)
  let (y0, y1) = ensure_range(zoom.y0, zoom.y1)
  let map_x = fn(v : Double) -> Double { px + (v - x0) / (x1 - x0) * pw }
  let map_y = fn(v : Double) -> Double { py + ph - (v - y0) / (y1 - y0) * ph }
  let font = @text.Font::new("", 16.0)
  let font_title = @text.Font::new("", 18.0)
  let col_border = @theme.theme_border()
  let col_sec = @theme.theme_text_secondary()
  let title = if model.title != "" {
    model.title
  } else {
    model.x_label + " 对 " + model.y_label
  }
  let _ = @text.draw_at(p, px, 2.0, title, font_title, @theme.theme_text_primary())
  let hint = "Ctrl + 滚轮缩放 · Ctrl + 拖动平移 · 双击重置"
  let _ = @text.draw_box_at(p, px, 2.0, pw, 24.0, hint, font, col_sec, align=@text.End)
  p.set_line_width(1.0)
  for i = 0; i <= 4; i = i + 1 {
    let fx = i.to_double() / 4.0
    let gx = px + fx * pw
    p.set_stroke_color(col_border)
    p.stroke_rect(gx, py, 1.0, ph)
    let xv = x0 + fx * (x1 - x0)
    let _ = @text.draw_box_at(
      p,
      gx - 60.0,
      py + ph + 4.0,
      120.0,
      23.0,
      chart_tick_text(xv),
      font,
      col_sec,
      align=@text.Center,
    )
    let gy = py + fx * ph
    p.set_stroke_color(col_border)
    p.stroke_rect(px, gy, pw, 1.0)
    let yv = y1 - fx * (y1 - y0)
    let _ = @text.draw_box_at(
      p,
      px - 108.0,
      gy - 11.0,
      104.0,
      23.0,
      chart_tick_text(yv),
      font,
      col_sec,
      align=@text.End,
    )
  }
  let x_label = if model.x_unit != "" {
    model.x_label + " / " + model.x_unit
  } else {
    model.x_label
  }
  let y_label = if model.y_unit != "" {
    model.y_label + " / " + model.y_unit
  } else {
    model.y_label
  }
  let _ = @text.draw_box_at(p, px, py + ph + 29.0, pw, 24.0, x_label, font, col_sec, align=@text.Center)
  let _ = @text.draw_at(p, 2.0, py + 2.0, y_label, font, col_sec)
  p.save()
  p.clip_rect(px, py, pw, ph)
  let mut ci = 0
  for cv in model.curves {
    let color = if cv.color != "" {
      cv.color
    } else {
      @theme.theme_chart_color(ci)
    }
    ci = ci + 1
    if cv.hidden || cv.state != "ok" || cv.segments.length() == 0 {
      continue
    }
    p.set_stroke_color(color)
    p.set_line_width(1.6)
    if cv.style == "dashed" {
      p.set_dashes([5.0, 3.0])
    } else if cv.style == "dotted" {
      p.set_dashes([1.5, 3.0])
    } else {
      p.set_dashes([])
    }
    for seg in cv.segments {
      if seg.length() > 0 {
        p.begin_path()
        p.move_to(map_x(seg[0].0), map_y(seg[0].1))
        for k = 1; k < seg.length(); k = k + 1 {
          p.line_to(map_x(seg[k].0), map_y(seg[k].1))
        }
        p.stroke()
      }
    }
  }
  p.set_dashes([])
  let pcolor = @theme.theme_primary()
  for pt in model.points {
    let sx = map_x(pt.x)
    let sy = map_y(pt.y)
    if pt.ye > 0.0 && pt.ye.is_finite() {
      p.set_stroke_color(pcolor)
      p.set_line_width(1.0)
      let y_hi = map_y(pt.y - pt.ye)
      let y_lo = map_y(pt.y + pt.ye)
      p.begin_path()
      p.move_to(sx, y_hi)
      p.line_to(sx, y_lo)
      p.move_to(sx - 3.0, y_hi)
      p.line_to(sx + 3.0, y_hi)
      p.move_to(sx - 3.0, y_lo)
      p.line_to(sx + 3.0, y_lo)
      p.stroke()
    }
    if pt.xe > 0.0 && pt.xe.is_finite() {
      p.set_stroke_color(pcolor)
      p.set_line_width(1.0)
      p.begin_path()
      p.move_to(map_x(pt.x - pt.xe), sy)
      p.line_to(map_x(pt.x + pt.xe), sy)
      p.stroke()
    }
  }
  for pt in model.points {
    let sx = map_x(pt.x)
    let sy = map_y(pt.y)
    p.set_fill_color(pcolor)
    p.begin_path()
    p.arc(sx, sy, 2.6, 0.0, 6.283185307179586)
    p.fill()
  }
  for pk in model.peaks {
    let sx = map_x(pk.center)
    p.set_stroke_color(@theme.theme_warning())
    p.set_line_width(1.0)
    p.set_dashes([3.0, 3.0])
    p.begin_path()
    p.move_to(sx, py)
    p.line_to(sx, py + ph)
    p.stroke()
    p.set_dashes([])
    let _ = @text.draw_at(p, sx + 2.0, py + 2.0, "峰" + pk.index.to_string(), font, col_sec)
  }
  match hover.val {
    Some((hx, hy)) => {
      p.set_stroke_color(col_sec)
      p.set_line_width(1.0)
      p.set_dashes([3.0, 3.0])
      p.begin_path()
      p.move_to(hx, py)
      p.line_to(hx, py + ph)
      p.move_to(px, hy)
      p.line_to(px + pw, hy)
      p.stroke()
      p.set_dashes([])
      let dx = x0 + (hx - px) / pw * (x1 - x0)
      let dy = y1 - (hy - py) / ph * (y1 - y0)
      let tip = "x=" + fmt_real(dx, "auto") + "  y=" + fmt_real(dy, "auto")
      let _ = @text.draw_at(p, px + 6.0, py + 4.0, tip, font, @theme.theme_text_primary())
    }
    None => ()
  }
  p.restore()
  if has_resid {
    let mut max_abs = 0.0
    for r in model.residuals {
      if abs_d(r.1) > max_abs {
        max_abs = abs_d(r.1)
      }
    }
    if max_abs <= 0.0 {
      max_abs = 1.0
    }
    p.set_fill_color(@theme.theme_bg_page())
    p.fill_rect(rx, ry, rw2, rh2)
    p.set_stroke_color(col_border)
    p.set_line_width(1.0)
    p.stroke_rect(rx, ry, rw2, rh2)
    let rmid = ry + rh2 / 2.0
    p.stroke_rect(rx, rmid, rw2, 1.0)
    let rmap_x = fn(v : Double) -> Double { rx + (v - x0) / (x1 - x0) * rw2 }
    let rmap_y = fn(v : Double) -> Double { rmid - v / max_abs * (rh2 / 2.0 - 4.0) }
    let _ = @text.draw_at(p, rx + 4.0, ry + 2.0, "残差", font, col_sec)
    p.save()
    p.clip_rect(rx, ry, rw2, rh2)
    p.set_stroke_color(@theme.theme_danger())
    p.set_line_width(1.2)
    p.begin_path()
    let mut started = false
    for rp in model.residuals {
      let sx = rmap_x(rp.0)
      let sy = rmap_y(rp.1)
      if started {
        p.line_to(sx, sy)
      } else {
        p.move_to(sx, sy)
        started = true
      }
    }
    p.stroke()
    p.set_fill_color(@theme.theme_danger())
    for rp in model.residuals {
      let sx = rmap_x(rp.0)
      let sy = rmap_y(rp.1)
      p.begin_path()
      p.arc(sx, sy, 1.8, 0.0, 6.283185307179586)
      p.fill()
    }
    p.restore()
  }
}

///|
fn build_chart_node(ctx : AppCtx, cell_id : String, raw : @json.Json) -> @widget.Node {
  match parse_chart_model(raw) {
    None => @ui.col([], height=0.0)
    Some(model) => {
      let zoom = get_chart_zoom(ctx, cell_id, model)
      let has_resid = model.residuals.length() > 0
      let chart_h = if has_resid {
        500.0
      } else {
        390.0
      }
      let hover : Ref[(Double, Double)?] = Ref(None)
      let reset_view = fn() {
        let (x0, x1) = ensure_range(model.x0, model.x1)
        let (y0, y1) = ensure_range(model.y0, model.y1)
        zoom.x0 = x0
        zoom.x1 = x1
        zoom.y0 = y0
        zoom.y1 = y1
        @widget.invalidate()
      }
      let scale_view = fn(factor : Double) {
        scale_chart_centered(zoom, factor)
        @widget.invalidate()
      }
      let dragging = Ref(false)
      let drag_last : Ref[(Double, Double)] = Ref((0.0, 0.0))
      let handle_fn = fn(w : @widget.Widget) -> Unit {
        w.role = "img"
        w.label = "图表 " + cell_id
        w.on_draw = Some(fn(
          _self : @widget.Widget,
          p : @render.Painter,
          _r : @base.Rect,
        ) -> Unit { draw_chart(w, p, model, zoom, hover) })
        w.on_pointer = Some(fn(
          self : @widget.Widget,
          ev : @widget.PointerEvent,
        ) -> Bool {
          let (px, py, pw, ph, _, _, _, _) = chart_rects(self, has_resid)
          match ev.kind {
            @widget.PointerKind::Down => {
              if (ev.mods & @base.MOD_CTRL) == 0 { return false }
              if ev.x >= px && ev.x <= px + pw && ev.y >= py && ev.y <= py + ph {
                dragging.val = true
                drag_last.val = (ev.x, ev.y)
              }
              true
            }
            @widget.PointerKind::Move => {
              if (ev.mods & @base.MOD_CTRL) == 0 { dragging.val = false }
              if dragging.val {
                let (lx, ly) = drag_last.val
                let dxp = ev.x - lx
                let dyp = ev.y - ly
                if abs_d(dxp) > 0.0 || abs_d(dyp) > 0.0 {
                  let span_x = zoom.x1 - zoom.x0
                  let span_y = zoom.y1 - zoom.y0
                  let ddx = -dxp / pw * span_x
                  let ddy = dyp / ph * span_y
                  zoom.x0 = zoom.x0 + ddx
                  zoom.x1 = zoom.x1 + ddx
                  zoom.y0 = zoom.y0 + ddy
                  zoom.y1 = zoom.y1 + ddy
                  drag_last.val = (ev.x, ev.y)
                  @widget.invalidate()
                }
                hover.val = None
              } else if ev.x >= px && ev.x <= px + pw && ev.y >= py && ev.y <= py + ph {
                hover.val = Some((ev.x, ev.y))
                @widget.invalidate()
              } else {
                hover.val = None
              }
              true
            }
            @widget.PointerKind::Up => {
              dragging.val = false
              true
            }
            @widget.PointerKind::Leave => {
              dragging.val = false
              hover.val = None
              @widget.invalidate()
              false
            }
          }
        })
        w.on_double_click = Some(fn(_, _) { reset_view() })
        w.on_scroll = Some(fn(ev : @widget.ScrollEvent) -> Bool {
          if (ev.mods & @base.MOD_CTRL) == 0 || ev.dy == 0.0 {
            return false
          }
          scale_view(if ev.dy > 0.0 { 1.18 } else { 1.0 / 1.18 })
          true
        })
      }
      @ui.col([
        @ui.row([
          @ui.button("放大", font_size=17.0, on_click=fn() { scale_view(0.8) }),
          @ui.button("缩小", font_size=17.0, on_click=fn() { scale_view(1.25) }),
          @ui.button("复位", font_size=17.0, on_click=reset_view),
        ], column_gap=8.0),
        @ui.text("滚轮翻页 · Ctrl + 滚轮缩放 · Ctrl + 拖动平移 · 双击复位", font_size=16.0, wrap=true, color="text_secondary"),
        @ui.view([], height=chart_h, handle=handle_fn),
      ], row_gap=6.0)
    }
  }
}

///|
fn scale_chart_centered(z : ChartZoom, factor : Double) -> Unit {
  let cx = z.x0 * 0.5 + z.x1 * 0.5
  let cy = z.y0 * 0.5 + z.y1 * 0.5
  let dx = (z.x1 - z.x0) * 0.5 * factor
  let dy = (z.y1 - z.y0) * 0.5 * factor
  if dx > 1.0e-12 && dx < 1.0e15 && dy > 1.0e-12 && dy < 1.0e15 &&
    cx - dx < cx + dx && cy - dy < cy + dy {
    z.x0 = cx - dx
    z.x1 = cx + dx
    z.y0 = cy - dy
    z.y1 = cy + dy
  }
}
