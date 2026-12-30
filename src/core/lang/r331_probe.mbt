// R3.3.1 内部数值诊断探针：供独立参考数据验收与基准测试直接调用内核，
// 不改变用户语言表面；仅通过协议 op="r331_probe" 访问。

///|
fn r331_probe_jobj(fields : Array[(String, @json.Json)]) -> @json.Json {
  let m : Map[String, @json.Json] = Map([])
  for pair in fields {
    m[pair.0] = pair.1
  }
  @json.Json::object(m)
}

///|
fn r331_probe_err(msg : String) -> String {
  r331_probe_jobj([
    ("ok", @json.Json::boolean(false)),
    ("error", @json.Json::string(msg)),
  ]).stringify()
}

///|
fn r331_probe_num_array(j : @json.Json?) -> Array[Double] {
  let out : Array[Double] = []
  match j {
    Some(@json.Json::Array(a)) =>
      for item in a {
        match item {
          @json.Json::Number(d, ..) => out.push(d)
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn r331_probe_doubles_json(a : Array[Double]) -> @json.Json {
  let out : Array[@json.Json] = []
  for v in a {
    out.push(@json.Json::number(v))
  }
  @json.Json::array(out)
}

///|
fn r331_probe_ints_json(a : Array[Int32]) -> @json.Json {
  let out : Array[@json.Json] = []
  for v in a {
    out.push(@json.Json::number(v.to_double()))
  }
  @json.Json::array(out)
}

///|
pub fn r331_probe_json(request_json : String) -> String {
  let parsed = Ok(@json.parse(request_json)) catch { _ => Err(()) }
  match parsed {
    Ok(@json.Json::Object(req)) => {
      let kind = match req.get("kind") {
        Some(@json.Json::String(s)) => s
        _ => ""
      }
      if kind == "faddeeva" {
        let xs = r331_probe_num_array(req.get("x"))
        let ys = r331_probe_num_array(req.get("y"))
        if xs.length() != ys.length() || xs.length() == 0 {
          return r331_probe_err("faddeeva requires equal-length non-empty x/y arrays")
        }
        let engine = match req.get("engine") {
          Some(@json.Json::String(s)) => s
          _ => "production"
        }
        let res = Array::make(xs.length(), 0.0)
        let ims = Array::make(xs.length(), 0.0)
        let regions = Array::make(xs.length(), 0)
        let mut unconverged = 0
        let mut truncated = 0
        let mut max_iter_seen = 0
        for i in 0..<xs.length() {
          let z = r33c_make(xs[i], ys[i])
          if engine == "integral" {
            let w = r33_faddeeva_integral_eval(z)
            res[i] = w.re
            ims[i] = w.im
          } else {
            let r = r33_faddeeva_eval(z)
            res[i] = r.w.re
            ims[i] = r.w.im
            regions[i] = r.region
            if r.iterations > max_iter_seen {
              max_iter_seen = r.iterations
            }
            if !r.converged {
              unconverged += 1
            }
            if r.truncated {
              truncated += 1
            }
          }
        }
        r331_probe_jobj([
          ("ok", @json.Json::boolean(true)),
          ("re", r331_probe_doubles_json(res)),
          ("im", r331_probe_doubles_json(ims)),
          ("regions", r331_probe_ints_json(regions)),
          (
            "diag",
            r331_probe_jobj([
              ("maxIterations", @json.Json::number(max_iter_seen.to_double())),
              ("unconverged", @json.Json::number(unconverged.to_double())),
              ("truncated", @json.Json::number(truncated.to_double())),
            ]),
          ),
        ]).stringify()
      } else if kind == "voigt" {
        let cases = match req.get("cases") {
          Some(@json.Json::Array(a)) => a
          _ => []
        }
        let results : Array[@json.Json] = []
        for item in cases {
          match item {
            @json.Json::Object(c) => {
              let sigma = match c.get("sigma") {
                Some(@json.Json::Number(d, ..)) => d
                _ => 1.0
              }
              let gamma = match c.get("gamma") {
                Some(@json.Json::Number(d, ..)) => d
                _ => 0.0
              }
              let xs = r331_probe_num_array(c.get("xs"))
              let norm = r33_voigt_norm(sigma, gamma)
              let shapes = Array::make(xs.length(), 0.0)
              let dxs = Array::make(xs.length(), 0.0)
              let dss = Array::make(xs.length(), 0.0)
              let dgs = Array::make(xs.length(), 0.0)
              for i in 0..<xs.length() {
                let v = r33_voigt_shape_norm(xs[i], sigma, gamma, norm)
                shapes[i] = v.shape
                dxs[i] = v.dshape_dx
                dss[i] = v.dshape_dsigma
                dgs[i] = v.dshape_dgamma
              }
              let center = r33_voigt_shape_norm(0.0, sigma, gamma, norm).shape
              let fwhm = r33_voigt_fwhm(sigma, gamma)
              let area = r33_voigt_area_factor(sigma, gamma)
              results.push(
                r331_probe_jobj([
                  ("shapes", r331_probe_doubles_json(shapes)),
                  ("dx", r331_probe_doubles_json(dxs)),
                  ("dsigma", r331_probe_doubles_json(dss)),
                  ("dgamma", r331_probe_doubles_json(dgs)),
                  ("center", @json.Json::number(center)),
                  ("fwhm", @json.Json::number(fwhm)),
                  ("area", @json.Json::number(area)),
                ]),
              )
            }
            _ => ()
          }
        }
        r331_probe_jobj([
          ("ok", @json.Json::boolean(true)),
          ("results", @json.Json::array(results)),
        ]).stringify()
      } else {
        r331_probe_err("unsupported probe kind: " + kind)
      }
    }
    _ => r331_probe_err("probe request must be a JSON object")
  }
}
