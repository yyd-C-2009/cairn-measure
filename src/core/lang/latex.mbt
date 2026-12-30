// A 负责:语句转 LaTeX。名称转义(\text 或字母连排)、测量用 \pm、
// 单位 \mathrm{g/cm^{3}}、公式签名 def、赋值/关系照排;解析失败返回定位诊断。

///|
pub fn latex_of_source(
  cell : String,
  source : String,
) -> Result[String, Diagnostic] {
  match parse_cell_source(cell, source) {
    Err(d) => Err(d)
    Ok(None) => Ok("")
    Ok(Some(stmt)) => Ok(lx_stmt(stmt))
  }
}

///|
fn lx_stmt(s : Stmt) -> String {
  match s {
    SAssign(n, e, _) => "\{lx_name(n)} = \{lx_expr(e)}"
    SDef(dec) => {
      let n = dec.name
      let ps = dec.params.map(fn(p) { p.name })
      let body = dec.body
      let b = StringBuilder()
      b.write_string("\\text{def}\\ ")
      b.write_string(lx_name(n))
      b.write_string("[")
      for i, p in ps {
        if i > 0 {
          b.write_string(", ")
        }
        b.write_string(lx_name(p))
      }
      b.write_string("] := ")
      b.write_string(lx_stmt(body))
      b.to_string()
    }
    SExpr(e) => lx_expr(e)
    SDecl(n, unit, _) => {
      let suffix = match unit {
        Some(atoms) if atoms.length() > 0 => " " + lx_unit(atoms)
        _ => ""
      }
      "\\text{var}\\ " + lx_name(n) + suffix
    }
    SFor(fs) => {
      let b = StringBuilder()
      b.write_string("\\text{for}\\ ")
      b.write_string(lx_name(fs.variable))
      b.write_string(" \\in ")
      b.write_string(lx_expr(fs.iterable))
      b.write_string(" { ")
      for i, st in fs.body {
        if i > 0 {
          b.write_string("; ")
        }
        b.write_string(lx_stmt(st))
      }
      b.write_string(" }")
      b.to_string()
    }
  }
}

///|
/// 名称:单个 ASCII 字母连排,其余放 \text{} 并转义特殊字符。
fn lx_name(n : String) -> String {
  let simple = n.length() == 1 &&
    ({
      let u = n[0].to_int()
      (u >= 0x41 && u <= 0x5A) || (u >= 0x61 && u <= 0x7A)
    })
  if simple {
    n
  } else {
    "\\text{\{lx_escape(n)}}"
  }
}

///|
fn lx_escape(s : String) -> String {
  let b = StringBuilder()
  let n = s.length()
  let mut i = 0
  while i < n {
    let u = s[i].to_int()
    if u >= 0xD800 && u <= 0xDBFF && i + 1 < n {
      // 代理对整体输出
      b.write_string(s[i:i + 2].to_owned())
      i += 2
      continue
    }
    match u {
      0x5F => b.write_string("\\_") // _
      0x24 => b.write_string("\\$") // $
      0x23 => b.write_string("\\#") // #
      0x25 => b.write_string("\\%") // %
      0x26 => b.write_string("\\&") // &
      0x7B => b.write_string("\\{") // {
      0x7D => b.write_string("\\}") // }
      _ => b.write_string(s[i:i + 1].to_owned())
    }
    i += 1
  }
  b.to_string()
}

///|
/// 渲染优先级:等式/范围/比较链/逻辑连接/迭代/箭头 0、逻辑非与加减 1、
/// 乘除 2、幂 3、原子 4。
fn lx_prec(e : Expr) -> Int32 {
  match e {
    EEq(_, _, _) => 0
    ERange(_, _, _, _) => 0
    ECompare(_, _, _) => 0
    ENot(_, _) => 1
    EIter(_, _, _) => 0
    EArrow(_, _, _) => 0
    EBinop(op, _, _, _) =>
      if op == "+" || op == "-" {
        1
      } else if op == "^" {
        3
      } else if op == "&&" || op == "||" || op == "xor" {
        0
      } else {
        2
      }
    _ => 4
  }
}

///|
fn lx(e : Expr, min_prec : Int32) -> String {
  let core = lx_expr(e)
  if lx_prec(e) < min_prec {
    "(\{core})"
  } else {
    core
  }
}

///|
fn lx_expr(e : Expr) -> String {
  match e {
    ELitInt(_, t, _) => t
    ELitReal(_, t, _) => t
    EVar(n, _) =>
      // 内置常量 pi 排版为 \pi(用户不可定义同名,见保留名规则)
      if ascii_eq_ci(n, "pi") {
        "\\pi"
      } else {
        lx_name(n)
      }
    EGroup(x, _) => "(\{lx_expr(x)})"
    ENeg(x, _) => "-\{lx(x, 2)}"
    EBinop(op, l, r, _) =>
      if op == "^" {
        "\{lx_pow_base(l)}^{\{lx(r, 0)}}"
      } else if op == "+" {
        "\{lx(l, 1)} + \{lx(r, 1)}"
      } else if op == "-" {
        "\{lx(l, 1)} - \{lx(r, 2)}"
      } else if op == "*" {
        "\{lx(l, 2)} \\cdot \{lx(r, 2)}"
      } else if op == "&&" {
        "\{lx(l, 0)} \\land \{lx(r, 0)}"
      } else if op == "||" {
        "\{lx(l, 0)} \\lor \{lx(r, 0)}"
      } else if op == "xor" {
        "\{lx(l, 0)} \\oplus \{lx(r, 0)}"
      } else {
        "\{lx(l, 2)} / \{lx(r, 3)}"
      }
    ERange(l, r, s, _) => {
      let base = "\{lx(l, 0)}..\{lx(r, 0)}"
      match s {
        Some(se) => "\{base}..\{lx(se, 0)}"
        None => base
      }
    }
    EEq(l, r, _) => "\{lx(l, 0)} = \{lx(r, 0)}"
    EMeasure(center, sigma, ct, st, atoms, _, _) => {
      let _ = center
      let b = StringBuilder()
      match sigma {
        Some(_) => b.write_string("(\{ct} \\pm \{st})")
        None => b.write_string(ct)
      }
      if atoms.length() > 0 {
        b.write_string("\\ ")
        b.write_string(lx_unit(atoms))
      }
      b.to_string()
    }
    ECall(name, args, _) =>
      if ascii_eq_ci(name, "sqrt") && args.length() == 1 {
        "\\sqrt{\{lx_expr(args[0])}}"
      } else if ascii_eq_ci(name, "abs") && args.length() == 1 {
        // ||x|| / l||x|| r|| 与 abs[x] 同形
        "\\left|\{lx_expr(args[0])}\\right|"
      } else if ascii_eq_ci(name, "sin") && args.length() == 1 {
        "\\sin(\{lx_expr(args[0])})"
      } else if ascii_eq_ci(name, "cos") && args.length() == 1 {
        "\\cos(\{lx_expr(args[0])})"
      } else if ascii_eq_ci(name, "solve") {
        let b = StringBuilder()
        b.write_string("\\text{solve}[")
        for i, a in args {
          if i > 0 {
            b.write_string(", ")
          }
          b.write_string(lx_expr(a))
        }
        b.write_string("]")
        b.to_string()
      } else if ascii_eq_ci(name, "each") {
        let b = StringBuilder()
        b.write_string("\\text{each}[")
        for i, a in args {
          if i > 0 {
            b.write_string(", ")
          }
          b.write_string(lx_expr(a))
        }
        b.write_string("]")
        b.to_string()
      } else {
        let b = StringBuilder()
        b.write_string(lx_name(name))
        b.write_string("[")
        for i, a in args {
          if i > 0 {
            b.write_string(", ")
          }
          b.write_string(lx_expr(a))
        }
        b.write_string("]")
        b.to_string()
      }
    EBool(b, _) => if b { "\\text{true}" } else { "\\text{false}" }
    EMissing(_) => "\\square"
    ECompare(operands, ops, _) => {
      let b = StringBuilder()
      for i in 0..<operands.length() {
        if i > 0 {
          let sym = match ops[i - 1] {
            "<" => " \\lt "
            "<=" => " \\leq "
            ">" => " \\gt "
            ">=" => " \\geq "
            "==" => " = "
            "!=" => " \\neq "
            _ => " ? "
          }
          b.write_string(sym)
        }
        b.write_string(lx(operands[i], 1))
      }
      b.to_string()
    }
    ENot(x, _) => "\\neg \{lx(x, 4)}"
    EIter(n, c, _) => "\{lx_name(n)} \\in \{lx(c, 1)}"
    EArray(items, _) => {
      let b = StringBuilder()
      b.write_string("\\{")
      for i, it in items {
        if i > 0 {
          b.write_string(", ")
        }
        b.write_string(lx_expr(it))
      }
      b.write_string("\\}")
      b.to_string()
    }
    EIndex(base, args, _) => {
      let b = StringBuilder()
      b.write_string(lx(base, 4))
      b.write_string("[")
      for i, a in args {
        if i > 0 {
          b.write_string(", ")
        }
        b.write_string(lx_expr(a))
      }
      b.write_string("]")
      b.to_string()
    }
    EProperty(base, prop, _) => "\{lx(base, 4)}.\{lx_name(prop)}"
    EArrow(params, body, _) => {
      let b = StringBuilder()
      if params.length() == 1 {
        b.write_string(lx_name(params[0]))
      } else {
        b.write_string("(")
        for i, p in params {
          if i > 0 {
            b.write_string(", ")
          }
          b.write_string(lx_name(p))
        }
        b.write_string(")")
      }
      b.write_string(" \\mapsto ")
      b.write_string(lx(body, 0))
      b.to_string()
    }
    ETable(node, _) => "\\text{table}[\{lx_escape(node.domain_text)}]"
    EString(s, _) => "\\text" + "{" + lx_escape(s) + "}"
    _ => "\\text{?}"
  }
}

///|
fn lx_pow_base(e : Expr) -> String {
  if lx_prec(e) < 4 {
    "(\{lx_expr(e)})"
  } else {
    lx_expr(e)
  }
}

///|
/// 单位组合:\mathrm{g/cm^{3}},分子原子用 \\cdot 连接,幂 1 省略。
fn lx_unit(atoms : Array[UnitAtom]) -> String {
  let num : Array[String] = []
  let den : Array[String] = []
  for a in atoms {
    if a.power > 0 {
      if a.power == 1 {
        num.push(a.name)
      } else {
        num.push("\{a.name}^{\{a.power}}")
      }
    } else if a.power < 0 {
      let p = -a.power
      if p == 1 {
        den.push(a.name)
      } else {
        den.push("\{a.name}^{\{p}}")
      }
    }
  }
  let ns = join_str(num, " \\cdot ")
  let ds = join_str(den, " \\cdot ")
  if den.length() == 0 {
    if ns.length() == 0 {
      "\\mathrm{1}"
    } else {
      "\\mathrm{\{ns}}"
    }
  } else if num.length() == 0 {
    if den.length() == 1 {
      // 单个负幂原子直接写 name^{-p}
      let a = find_neg_atom(atoms)
      "\\mathrm{\{a.name}^{\{a.power}}}"
    } else {
      "\\mathrm{1/(\{ds})}"
    }
  } else {
    "\\mathrm{\{ns}/\{ds}}"
  }
}

///|
fn find_neg_atom(atoms : Array[UnitAtom]) -> UnitAtom {
  for a in atoms {
    if a.power < 0 {
      return a
    }
  }
  atoms[0]
}
