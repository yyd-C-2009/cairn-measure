/*
 * Cairn Measure 0.1 · 页面开发用内核 mock(kernel-mock.js)
 * ------------------------------------------------------------------
 * 用途:真实内核 web/js/kernel.js 未接入时,为页面提供一份可运行的
 *       window.CairnMeasure 兼容实现(version/runCells/latexCells/convertMeasure)。
 * 范围:覆盖 CONTRACT §4 的 JSON 协议;解释器为教学级子集,足以打通页面全部 UI 分支:
 *       int / real / measure / sequence / formula 五种结果与 syntax/undefined/params/
 *       dim/domain/limit/solve/file 等诊断。
 * 注意:这不是产品内核,数值与诊断精度以真实内核(A+B)为准;页面在任何模式下都
 *       必须防御性解析本文件的输出。
 * 兼容:浏览器(经 dynamic import 或 script 标签)与 Node(vm 脚本自测)。
 */
(function (global) {
  "use strict";

  /* ================= 基础常量与工具 ================= */

  var UNIT_NAMES = ["m", "cm", "mm", "kg", "g", "s", "ms"];
  var UNIT_FACTOR = { m: 1, cm: 0.01, mm: 0.001, kg: 1, g: 0.001, s: 1, ms: 0.001 };
  // 单位对应的规范量纲指数:[长度 m, 质量 kg, 时间 s]
  var UNIT_DIM = { m: [1, 0, 0], cm: [1, 0, 0], mm: [1, 0, 0], kg: [0, 1, 0], g: [0, 1, 0], s: [0, 0, 1], ms: [0, 0, 1] };
  var BUILTIN_NAMES = ["pi", "solve", "each", "sqrt", "sin", "cos"];
  var BUILTIN_SET = {};
  var UNIT_SET = {};
  var i;
  for (i = 0; i < BUILTIN_NAMES.length; i++) BUILTIN_SET[BUILTIN_NAMES[i]] = true;
  for (i = 0; i < UNIT_NAMES.length; i++) UNIT_SET[UNIT_NAMES[i]] = true;
  var UNIT_LOWER = {};
  for (i = 0; i < UNIT_NAMES.length; i++) UNIT_LOWER[UNIT_NAMES[i].toLowerCase()] = UNIT_NAMES[i];

  var MAX_SAFE = 9007199254740991; // 2^53-1,mock 的整数安全边界
  var EACH_LIMIT = 10000;          // 每次提交的遍历展开上限
  var EXPAND_LIMIT = 64;           // 公式展开深度上限

  function cpLen(s) { // Unicode 码点长度(诊断列号按码点计)
    var n = 0, p = 0;
    while (p < s.length) { var c = s.codePointAt(p); n++; p += c >= 0x10000 ? 2 : 1; }
    return n;
  }

  function makeDiag(code, cell, line, colStart, colEnd, message, hint) {
    return { code: code, cell: cell || "", line: line || 1, col_start: colStart || 1, col_end: colEnd || (colStart || 1), message: message, hint: hint || "" };
  }

  function KernelError(diag) { this.diag = diag; this.message = diag.message; }
  KernelError.prototype = Object.create(Error.prototype);
  function fail(code, cell, line, c1, c2, message, hint) { throw new KernelError(makeDiag(code, cell, line, c1, c2, message, hint)); }

  // 最近单位候选:编辑距离 + 前缀,最多 3 个
  function nearestUnits(name) {
    function lev(a, b) {
      var m = a.length, n = b.length, dp = [], j, k;
      for (j = 0; j <= m; j++) { dp[j] = [j]; }
      for (k = 0; k <= n; k++) { dp[0][k] = k; }
      for (j = 1; j <= m; j++) for (k = 1; k <= n; k++) {
        dp[j][k] = Math.min(dp[j - 1][k] + 1, dp[j][k - 1] + 1, dp[j - 1][k - 1] + (a[j - 1] === b[k - 1] ? 0 : 1));
      }
      return dp[m][n];
    }
    var scored = UNIT_NAMES.map(function (u) { return { u: u, d: lev(name.toLowerCase(), u.toLowerCase()) }; });
    scored.sort(function (x, y) { return x.d - y.d; });
    return scored.slice(0, 3).map(function (s) { return s.u; });
  }

  /* ================= 词法 ================= */
  // token: {type, value, line, col, colEnd, sp}  col/colEnd 为码点位置;sp=与前一 token 之间是否有空白
  // type: num(int|real 原文)、name、op(字面)、nl
  var OPS3 = ["+/-"], OPS2 = ["==", ":=", ".."], OPS1 = ["+", "-", "*", "/", "^", "=", "±", "[", "]", "(", ")", ","];

  function isIdentStart(ch) { return /[A-Za-z_\u4e00-\u9fff]/.test(ch); }
  function isIdentPart(ch) { return /[A-Za-z0-9_\u4e00-\u9fff]/.test(ch); }

  function lex(src, cellId) {
    var toks = [], p = 0, line = 1, col = 1, n = src.length;
    function adv(units) { while (units-- > 0 && p < n) { if (src[p] === "\n") { line++; col = 1; } else { col++; } p++; } }
    while (p < n) {
      var ch = src[p];
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
        var wasNl = ch === "\n";
        while (p < n && (src[p] === " " || src[p] === "\t" || src[p] === "\r" || src[p] === "\n")) { if (src[p] === "\n") { toks.push({ type: "nl", value: "\n", line: line, col: col, colEnd: col + 1, sp: true }); } adv(1); }
        continue;
      }
      if (ch === "#") { while (p < n && src[p] !== "\n") adv(1); continue; }
      var startCol = col, startLine = line;
      // 数字
      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[p + 1] || ""))) {
        var m = /^(?:[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)/.exec(src.slice(p));
        if (!m) { fail("syntax", cellId, startLine, startCol, startCol + 1, "无法识别的数字", "示例:3、3.0、1.2e-3"); }
        var raw = m[0];
        toks.push({ type: "num", value: raw, isInt: !/[.eE]/.test(raw), line: startLine, col: startCol, colEnd: startCol + cpLen(raw), spBefore: hadSpace() });
        adv(raw.length); continue;
      }
      // 标识符
      if (isIdentStart(ch)) {
        var q = p; while (q < n && isIdentPart(src[q])) q += src.codePointAt(q) >= 0x10000 ? 2 : 1;
        var name = src.slice(p, q);
        var spB = hadSpace();
        toks.push({ type: "name", value: name, line: startLine, col: startCol, colEnd: startCol + cpLen(name), spBefore: spB });
        adv(name.length); continue;
      }
      // 运算符
      var matched = null;
      var three = src.slice(p, p + 3);
      if (OPS3.indexOf(three) >= 0) matched = { op: "+/-", len: 3 };
      if (!matched) {
        var two = src.slice(p, p + 2);
        for (var t = 0; t < OPS2.length; t++) if (two === OPS2[t]) { matched = { op: OPS2[t], len: 2 }; break; }
      }
      if (!matched) { for (var o = 0; o < OPS1.length; o++) if (ch === OPS1[o]) { matched = { op: OPS1[o], len: ch >= "\ud800" ? 2 : 1 }; break; } }
      if (!matched) {
        fail("syntax", cellId, startLine, startCol, startCol + 1, "无法识别的字符 “" + ch + "”", "支持的符号:+ - * / ^ = == := .. ± [ ] ( ) , #");
      }
      var spB2 = hadSpace();
      var opVal = matched.op === "+/-" ? "±" : matched.op; // ± 与 +/- 等价,统一为 ±
      toks.push({ type: "op", value: opVal, line: startLine, col: startCol, colEnd: startCol + cpLen(matched.op), spBefore: spB2 });
      adv(matched.len); continue;

      function hadSpace() {
        if (toks.length === 0) return true;
        var last = toks[toks.length - 1];
        return last.type === "nl" || last.colEnd < startCol; // 换行后也算“有空白”
      }
    }
    toks.push({ type: "eof", value: "", line: line, col: col, colEnd: col, spBefore: true });
    return toks;
  }

  /* ================= 解析器 ================= */
  // AST 节点均带 {line, col, colEnd} 便于诊断定位。
  function Parser(toks, cellId) {
    this.toks = toks; this.i = 0; this.cell = cellId;
  }
  Parser.prototype = {
    peek: function (k) { return this.toks[Math.min(this.i + (k || 0), this.toks.length - 1)]; },
    next: function () { var t = this.toks[this.i]; if (this.i < this.toks.length - 1) this.i++; return t; },
    atOp: function (v) { var t = this.peek(); return t.type === "op" && t.value === v ? t : null; },
    eatOp: function (v) { var t = this.atOp(v); if (t) { this.i++; return t; } return null; },
    expectOp: function (v, hint) {
      var t = this.eatOp(v);
      if (!t) { var c = this.peek(); fail("syntax", this.cell, c.line, c.col, c.colEnd, "这里应当是 “" + v + "”", hint || ("示例:" + v)); }
      return t;
    },
    skipNl: function () { while (this.peek().type === "nl") this.i++; },

    // 顶层:语句序列
    parseProgram: function () {
      var stmts = [];
      this.skipNl();
      while (this.peek().type !== "eof") {
        stmts.push(this.parseStatement());
        if (this.peek().type !== "nl" && this.peek().type !== "eof") {
          var c = this.peek();
          fail("syntax", this.cell, c.line, c.col, c.colEnd, "一条语句似乎没有结束", "每行一条语句;表达式之间不需要分号");
        }
        this.skipNl();
      }
      return stmts;
    },

    // statement ::= definition | assignment | expr
    parseStatement: function () {
      var t = this.peek();
      if (t.type === "name" && this.peek(1).type === "op" && this.peek(1).value === "[") {
        // 可能是定义头 f[x_, y_] := …,也可能是调用表达式 f[2]
        var save = this.i;
        var head = this.tryParseDefHead();
        if (head) {
          var body = this.parseStatement(); // 定义体:赋值或表达式
          return { t: "def", name: head.name, params: head.params, body: body, line: t.line, col: t.col, colEnd: t.colEnd };
        }
        this.i = save;
      }
      if (t.type === "name" && this.peek(1).type === "op" && this.peek(1).value === "=") {
        this.i += 2;
        var rhs = this.parseExpr();
        return { t: "assign", name: t.value, nameTok: t, expr: rhs, line: t.line, col: t.col, colEnd: rhs.colEnd };
      }
      return this.parseExpr();
    },

    // 尝试解析定义头;失败返回 null(由调用方回退为表达式)
    tryParseDefHead: function () {
      try {
        var nameTok = this.next();           // name
        this.expectOp("[");
        var params = [];
        if (!this.atOp("]")) {
          for (;;) {
            var pt = this.peek();
            if (pt.type !== "name") { fail("syntax", this.cell, pt.line, pt.col, pt.colEnd, "形参应当是名称", "示例:f[x_, y_] := x + y;形参写法为尾随单个下划线"); }
            this.next();
            var pname = pt.value, isOut = false;
            if (pname.length >= 2 && pname[pname.length - 1] === "_" && pname[pname.length - 2] === "_") {
              fail("syntax", this.cell, pt.line, pt.col, pt.colEnd, "形参只能有一个尾随下划线", "示例:f[x_] := x"); // x__ 非法
            }
            if (pname.length > 1 && pname[pname.length - 1] === "_") { pname = pname.slice(0, -1); isOut = false; } // 尾随 _ 只是形参标记
            else if (pname === "_") { fail("syntax", this.cell, pt.line, pt.col, pt.colEnd, "形参名称不能只有下划线", "示例:f[x_] := x"); }
            params.push({ name: pname.replace(/_$/, ""), out: isOut, tok: pt });
            if (!this.eatOp(",")) break;
          }
        }
        this.expectOp("]");
        if (!this.eatOp(":=")) return null;
        for (var a = 0; a < params.length; a++) for (var b = a + 1; b < params.length; b++) {
          if (params[a].name === params[b].name) fail("syntax", this.cell, params[b].tok.line, params[b].tok.col, params[b].tok.colEnd, "形参 " + params[a].name + " 重名", "形参名称必须互不相同");
        }
        return { name: nameTok.value, nameTok: nameTok, params: params };
      } catch (e) {
        if (e instanceof KernelError && e.diag.code === "syntax") return null;
        throw e;
      }
    },

    // expr → 等式 → 范围 → 加减 → 乘除 → 一元 → 幂 → 原子
    parseExpr: function () {
      var l = this.parseRange();
      var eq = this.atOp("==");
      if (eq) {
        this.i++;
        var r = this.parseRange();
        return { t: "bin", op: "==", l: l, r: r, line: eq.line, col: eq.col, colEnd: r.colEnd };
      }
      return l;
    },
    parseRange: function () {
      var from = this.parseAdd();
      var d1 = this.atOp("..");
      if (!d1) return from;
      this.i++;
      var to = this.parseAdd();
      var d2 = this.atOp("..");
      var step = null;
      if (d2) { this.i++; step = this.parseAdd(); }
      return { t: "range", from: from, to: to, step: step, line: d1.line, col: d1.col, colEnd: (step || to).colEnd };
    },
    parseAdd: function () {
      var l = this.parseMul();
      for (;;) {
        var t = this.peek();
        if (t.type === "op" && (t.value === "+" || t.value === "-")) {
          this.i++;
          var r = this.parseMul();
          l = { t: "bin", op: t.value, l: l, r: r, line: t.line, col: t.col, colEnd: r.colEnd };
        } else return l;
      }
    },
    parseMul: function () {
      var l = this.parseUnary();
      for (;;) {
        var t = this.peek();
        if (t.type === "op" && (t.value === "*" || t.value === "/")) {
          this.i++;
          var r = this.parseUnary();
          l = { t: "bin", op: t.value, l: l, r: r, line: t.line, col: t.col, colEnd: r.colEnd };
        } else return l;
      }
    },
    parseUnary: function () {
      var t = this.peek();
      if (t.type === "op" && t.value === "-") { this.i++; var e = this.parseUnary(); return { t: "neg", e: e, line: t.line, col: t.col, colEnd: e.colEnd }; }
      if (t.type === "op" && t.value === "+") { this.i++; return this.parseUnary(); }
      return this.parsePow();
    },
    parsePow: function () {
      var base = this.parseAtom();
      var c = this.atOp("^");
      if (c) {
        this.i++;
        var exp = this.parseUnary(); // 右结合,允许 2^-2
        return { t: "bin", op: "^", l: base, r: exp, line: c.line, col: c.col, colEnd: exp.colEnd };
      }
      return base;
    },

    parseAtom: function () {
      var t = this.peek();
      if (t.type === "num") { this.i++; return this.tryMeasure(t); }
      if (t.type === "name") {
        // 保留名检查在求值时做;这里允许解析(报错信息更友好)
        this.i++;
        if (this.atOp("[")) {
          this.i++; // 消费 "["(atOp 只窥视,不前进)
          var args = [];
          if (!this.atOp("]")) {
            for (;;) {
              args.push(this.parseExpr());
              if (!this.eatOp(",")) break;
            }
          }
          var close = this.expectOp("]", "调用示例:sqrt[2]、solve[t^2==4, t]");
          return { t: "call", name: t.value, args: args, tok: t, line: t.line, col: t.col, colEnd: close.colEnd };
        }
        if (this.peek().type === "num" || (this.peek().type === "name" && this.peek().spBefore === false)) {
          var nx = this.peek();
          fail("syntax", this.cell, t.line, t.col, nx.colEnd, "暂不支持隐式乘法", "在 " + t.value + " 与 " + (nx.type === "num" ? nx.value : nx.value) + " 之间写显式的 *");
        }
        return { t: "var", name: t.value, tok: t, line: t.line, col: t.col, colEnd: t.colEnd };
      }
      if (t.type === "op" && t.value === "(") {
        this.i++;
        var e = this.parseExpr();
        this.expectOp(")", "括号需成对;示例:(1 + 2) * 3");
        return e;
      }
      if (t.type === "nl") { fail("syntax", this.cell, t.line, t.col, t.colEnd, "这里缺少表达式", "行首不能为运算符;示例:x = 1 + 2"); }
      fail("syntax", this.cell, t.line, t.col, t.colEnd, "这里应当是数值、名称或 (“(”", "示例:2、x、(1+2)*3");
    },

    // 度量字面量:数值 (± 数值)?(空格+单位)? —— 数值 token 之后立即尝试
    tryMeasure: function (numTok) {
      var cell = this.cell;
      var centerTok = numTok;
      var centerVal = parseNumber(numTok.value, cell, numTok);
      var sigmaVal = null, sigmaTok = null;
      var pm = this.atOp("±");
      if (pm) {
        this.i++;
        var st = this.peek();
        if (st.type !== "num") fail("syntax", cell, st.line, st.col, st.colEnd, "± 之后应当是不确定度数值", "示例:2.50 ± 0.03 cm");
        this.i++;
        sigmaVal = parseNumber(st.value, cell, st); sigmaTok = st;
        if (st.value[0] === "-") fail("domain", cell, st.line, st.col, st.colEnd, "不确定度不能为负", "± 后写非负数值,示例:2.50 ± 0.03 cm");
      }
      // 单位:数值后【空格 + 名称】才触发单位解析
      var atoms = null;
      var nx = this.peek();
      if (nx.type === "name" && nx.spBefore) {
        var known = UNIT_LOWER[nx.value.toLowerCase()];
        var after = this.toks[this.i + 1];
        var unitCtx = after && (after.type === "op" && (after.value === "^" || after.value === "*" || after.value === "/" || after.value === "]" || after.value === ")" || after.value === "," || after.value === "==" ) || after.type === "nl" || after.type === "eof");
        if (known) {
          atoms = this.parseUnitChain();
        } else if (sigmaVal !== null || unitCtx || (nx.value.toLowerCase() in UNIT_LOWER)) {
          // 看起来像单位尝试:± 之后必然是单位位;或后面紧跟 ^*/ 等
          fail("undefined", cell, nx.line, nx.col, nx.colEnd, "未知的单位 " + nx.value + ",最近的候选:" + nearestUnits(nx.value).join("、"), "单位按大小写精确匹配:m cm mm kg g s ms");
        } else {
          fail("syntax", cell, nx.line, nx.col, nx.colEnd, "数字后不能直接跟名称 “" + nx.value + "”", "若要相乘请写显式的 *,示例:" + numTok.value + " * " + nx.value);
        }
      } else if (nx.type === "name" && !nx.spBefore && (sigmaVal !== null)) {
        // 2.50±0.03cm(无空格)也接受单位,宽容处理
        if (UNIT_LOWER[nx.value.toLowerCase()]) atoms = this.parseUnitChain();
      }
      if (sigmaVal === null && atoms === null) return { t: "num", isInt: numTok.isInt, v: centerVal, tok: numTok, line: numTok.line, col: numTok.col, colEnd: numTok.colEnd };
      var src = null; // 求值时填充(需要 cell 与节点序号)
      return { t: "measure", center: centerVal, centerIsInt: numTok.isInt, sigma: sigmaVal, atoms: atoms, src: src, tok: numTok, line: numTok.line, col: numTok.col, colEnd: (atoms ? atoms.colEnd : (sigmaTok ? sigmaTok.colEnd : numTok.colEnd)) };
    },

    // 单位链:atom ((*|/) atom)*,atom = 单位名 (^ 整数)?
    parseUnitChain: function () {
      var cell = this.cell, atoms = [], colEnd = 0;
      var sign = 1; // “/” 之后的原子指数取负
      for (;;) {
        var t = this.peek();
        if (t.type !== "name") fail("syntax", cell, t.line, t.col, t.colEnd, "单位应当是名称", "示例:g/cm^3、m*s");
        this.i++;
        var known = UNIT_LOWER[t.value.toLowerCase()];
        if (!known) fail("undefined", cell, t.line, t.col, t.colEnd, "未知的单位 " + t.value + ",最近的候选:" + nearestUnits(t.value).join("、"), "单位按大小写精确匹配:m cm mm kg g s ms");
        var name = UNIT_LOWER[t.value.toLowerCase()], exp = 1;
        var c = this.atOp("^");
        if (c) {
          this.i++;
          var sgn = 1;
          var sg = this.atOp("-"); if (sg) { this.i++; sgn = -1; }
          var nt = this.peek();
          if (nt.type !== "num" || !nt.isInt) fail("syntax", cell, nt.line, nt.col, nt.colEnd, "单位幂必须是整数", "示例:m^2、s^-1");
          this.i++;
          exp = sgn * parseInt(nt.value, 10);
          if (!isFinite(exp) || Math.abs(exp) > 64) fail("domain", cell, nt.line, nt.col, nt.colEnd, "单位幂过大", "幂的绝对值不超过 64");
        }
        atoms.push({ name: name, exp: exp * sign });
        colEnd = (exp !== 1 ? this.toks[this.i - 1].colEnd : t.colEnd);
        // 复合单位内部无空格:*/ 必须紧贴
        var op = this.peek();
        if (op.type === "op" && (op.value === "*" || op.value === "/")) {
          if (op.spBefore) break; // 空格 → 单位链结束,交给上层表达式
          sign = op.value === "/" ? -1 : 1;
          this.i++; continue;
        }
        break;
      }
      return { list: atoms, colEnd: colEnd };
    }
  };

  function parseNumber(raw, cell, tok) {
    var v = Number(raw);
    if (!isFinite(v)) fail("syntax", cell, tok.line, tok.col, tok.colEnd, "数字超出范围", "示例:3、3.0、1.2e-3");
    return v;
  }

  /* ================= 单位工具 ================= */

  function unitFactor(atoms) { // 显示单位 → 规范单位(m, kg, s)倍率
    var f = 1;
    for (var k = 0; k < atoms.length; k++) f *= Math.pow(UNIT_FACTOR[atoms[k].name], atoms[k].exp);
    return f;
  }
  function unitDim(atoms) { // 规范量纲指数 [m, kg, s]
    var d = [0, 0, 0];
    for (var k = 0; k < atoms.length; k++) {
      var dd = UNIT_DIM[atoms[k].name];
      d[0] += dd[0] * atoms[k].exp; d[1] += dd[1] * atoms[k].exp; d[2] += dd[2] * atoms[k].exp;
    }
    return d;
  }
  function dimKey(d) { return d[0] + "," + d[1] + "," + d[2]; }
  function dimKeyText(d) {
    var names = ["m", "kg", "s"], parts = [];
    for (var k = 0; k < 3; k++) if (d[k] !== 0) parts.push(names[k] + "^" + d[k]);
    return parts.length ? parts.join(" ") : "无量纲";
  }
  function unitDisplay(atoms) { // 合并后的显示单位串,如 "g/cm^3";幂 1 省略
    var pos = [], neg = [];
    for (var k = 0; k < atoms.length; k++) {
      if (atoms[k].exp === 0) continue;
      var s = atoms[k].name + (atoms[k].exp === 1 || atoms[k].exp === -1 ? "" : "^" + Math.abs(atoms[k].exp));
      if (atoms[k].exp > 0) pos.push(s); else neg.push(s);
    }
    var a = pos.join("*"), b = neg.join("*");
    if (a && b) return a + "/" + b;
    if (a) return a;
    if (b) return "1/" + b;
    return "";
  }
  function mergeAtoms(a, b, sign) { // 相同原子指数合并(乘 sign)
    var map = {}, order = [], k;
    function add(list, s) { for (var j = 0; j < list.length; j++) { var nm = list[j].name; if (!(nm in map)) { map[nm] = 0; order.push(nm); } map[nm] += list[j].exp * s; } }
    add(a, 1); if (b) add(b, sign);
    var out = [];
    for (k = 0; k < order.length; k++) if (map[order[k]] !== 0) out.push({ name: order[k], exp: map[order[k]] });
    return out;
  }

  /* ================= 值模型 ================= */
  // {k:"int", v} | {k:"real", v} | {k:"measure", center, sens:{src:dc/dX}, srcU:{src:u(X)}, dim:[3], atoms, factor}
  //   —— center/灵敏度/不确定度均为【规范单位】(m, kg, s);显示值 = center/factor
  // {k:"seq", items:[]} | {k:"formula", name, params, body, defCell}
  var srcCounter = 0;

  function isNum(v) { return v.k === "int" || v.k === "real"; }

  function measureOf(v) { return v && v.k === "measure" ? v : null; }

  function makeMeasure(center, sigmaCanonical, atoms, src, extra) {
    var sens = {}, srcU = {};
    if (src) { sens[src] = 1; srcU[src] = sigmaCanonical; }
    if (extra) { sens = extra.sens; srcU = extra.srcU; }
    return { k: "measure", center: center, sens: sens, srcU: srcU, dim: unitDim(atoms), atoms: atoms, factor: unitFactor(atoms) };
  }

  function sigmaOf(m) { // 规范单位下的合成不确定度
    var s = 0, key;
    for (key in m.sens) {
      var ci = m.sens[key] * (m.srcU[key] || 0);
      s += ci * ci;
    }
    return Math.sqrt(s);
  }

  function checkFinite(v, cell, line, c1, c2) {
    if (v.k === "int" || v.k === "real") { if (!isFinite(v.v)) fail("domain", cell, line, c1, c2, "出现了非有限结果(NaN/∞)", "检查除零、溢出或定义域"); return; }
    if (v.k === "measure" && !isFinite(v.center)) fail("domain", cell, line, c1, c2, "出现了非有限结果(NaN/∞)", "检查除零、溢出或定义域");
    if (v.k === "seq") for (var j = 0; j < v.items.length; j++) checkFinite(v.items[j], cell, line, c1, c2);
  }

  /* ================= 解释器 ================= */

  function Interpreter() {
    this.env = {};        // 名称 → 值
    this.depth = 0;       // 公式展开深度
  }

  Interpreter.prototype.runCell = function (env, cellId, source) {
    var toks, stmts;
    var out = { last: null, produced: false };
    try {
      toks = lex(source, cellId);
      stmts = new Parser(toks, cellId).parseProgram();
    } catch (e) {
      if (e instanceof KernelError) throw e;
      throw new KernelError(makeDiag("syntax", cellId, 1, 1, 2, "内部解析异常:" + (e && e.message || e), ""));
    }
    for (var s = 0; s < stmts.length; s++) {
      var v = this.execStmt(env, cellId, stmts[s]);
      if (v !== undefined) { out.last = v; out.produced = true; }
    }
    return out;
  };

  Interpreter.prototype.execStmt = function (stEnv, cellId, node) {
    if (node.t === "def") return this.doDef(stEnv, cellId, node);
    if (node.t === "assign") {
      if (BUILTIN_SET[node.name.toLowerCase()]) {
        fail("syntax", cellId, node.nameTok.line, node.nameTok.col, node.nameTok.colEnd, node.name + " 是内置名,不能赋值", "内置名保留:pi solve each sqrt sin cos;换一个名称");
      }
      // 注意:单位名(如 m、g、s)允许作为变量赋值——需求 §01 示例 m = 81 ± 0.3 g;
      // 仅公式定义(:=)保留单位名,见 doDef。
      var v = this.evalExpr(stEnv, cellId, node.expr, false);
      checkFinite(v, cellId, node.line, node.col, node.colEnd);
      stEnv[node.name] = v;
      return v;
    }
    var r = this.evalExpr(stEnv, cellId, node, true);
    checkFinite(r, cellId, node.line, node.col, node.colEnd);
    return r;
  };

  Interpreter.prototype.doDef = function (stEnv, cellId, node) {
    var name = node.name;
    if (BUILTIN_SET[name.toLowerCase()]) fail("syntax", cellId, node.line, node.col, node.colEnd, name + " 是内置名,不能定义", "换一个名称,如 " + name + "2");
    if (UNIT_LOWER[name.toLowerCase()]) fail("syntax", cellId, node.line, node.col, node.colEnd, name + " 是保留的单位名,请换一个名称", "单位名不可用作变量或公式名");
    // 输出形参:定义体内出现在赋值左侧的形参(直接扫描定义体语句)
    var outs = {};
    markOutputs(node.body, outs);
    for (var p = 0; p < node.params.length; p++) if (outs[node.params[p].name]) node.params[p].out = true;
    stEnv[name] = { k: "formula", name: name, params: node.params, body: node.body, defCell: cellId };
    return stEnv[name];
  };

  function markOutputs(node, outs) {
    if (!node || typeof node !== "object") return;
    if (node.t === "assign") { outs[node.name] = true; }
    ["l", "r", "e", "body", "from", "to", "step"].forEach(function (key) { if (node[key]) markOutputs(node[key], outs); });
    if (node.args) node.args.forEach(function (a) { markOutputs(a, outs); });
  }

  // standalone:是否位于独立语句位置(带回写调用只允许独立语句)
  Interpreter.prototype.evalExpr = function (env, cellId, node, standalone) {
    switch (node.t) {
      case "num": return node.isInt ? { k: "int", v: node.v } : { k: "real", v: node.v };
      case "measure": return this.evalMeasure(env, cellId, node);
      case "var": {
        var name = node.name;
        if (name.toLowerCase() === "pi" && BUILTIN_SET[name.toLowerCase()]) return { k: "real", v: Math.PI };
        if (name in env) {
          var found = env[name];
          if (found === undefined || found === null) {
            // 输出形参尚未赋值即被读取
            fail("undefined", cellId, node.line, node.col, node.colEnd, "未定义的名称 " + name, "先赋值,如:" + name + " = 1");
          }
          return found;
        }
        if (BUILTIN_SET[name.toLowerCase()]) fail("syntax", cellId, node.line, node.col, node.colEnd, name + " 是内置函数,需要用方括号调用", "示例:" + (name.toLowerCase() === "pi" ? "pi" : name.toLowerCase() + "[…]"));
        fail("undefined", cellId, node.line, node.col, node.colEnd, "未定义的名称 " + name, "先赋值,如:" + name + " = 1");
        break;
      }
      case "neg": {
        var e = this.evalExpr(env, cellId, node.e, standalone);
        if (e.k === "int") return { k: "int", v: guardInt(-e.v, cellId, node.line, node.col, node.colEnd) };
        if (e.k === "real") return { k: "real", v: -e.v };
        if (e.k === "measure") return mNeg(e);
        fail("params", cellId, node.line, node.col, node.colEnd, "这里不能取负号", "负号用于数值与测量量");
        break;
      }
      case "range": return this.evalRange(env, cellId, node);
      case "bin": return this.evalBin(env, cellId, node, standalone);
      case "call": return this.evalCall(env, cellId, node, standalone);
      default:
        fail("syntax", cellId, node.line, node.col, node.colEnd, "无法求值的语法节点", "");
    }
    return null;
  };

  Interpreter.prototype.evalMeasure = function (env, cellId, node) {
    var atoms = node.atoms ? node.atoms.list : [];
    var factor = unitFactor(atoms);
    var centerCanonical = node.center * factor;
    var sigmaCanonical = (node.sigma === null || node.sigma === undefined) ? 0 : node.sigma * factor;
    if (node.centerIsInt && node.sigma === null && atoms.length === 0) return { k: "int", v: node.center };
    if (node.sigma === null && atoms.length === 0) return { k: "real", v: node.center };
    var src = cellId + ":L" + node.line + ":n" + (++srcCounter);
    return makeMeasure(centerCanonical, sigmaCanonical, mergeAtoms(atoms, null, 1), src);
  };

  Interpreter.prototype.evalRange = function (env, cellId, node) {
    var from = this.evalExpr(env, cellId, node.from, standaloneNo());
    var to = this.evalExpr(env, cellId, node.to, standaloneNo());
    var step = node.step ? this.evalExpr(env, cellId, node.step, standaloneNo()) : { k: "int", v: 1 };
    function asInt(v, what, nd) {
      if (v.k === "int") return v.v;
      if (v.k === "real" && Math.abs(v.v - Math.round(v.v)) < 1e-12) return Math.round(v.v);
      fail("domain", cellId, nd.line, nd.col, nd.colEnd, what + "必须为整数", "示例:1..4、5..1..-2");
    }
    var a = asInt(from, "范围起点", node.from), b = asInt(to, "范围终点", node.to), st = asInt(step, "范围步长", node.step || node.to);
    if (st === 0) fail("domain", cellId, (node.step || node.to).line, (node.step || node.to).col, (node.step || node.to).colEnd, "步长不能为零", "示例:1..5..2");
    var items = [];
    if (st > 0) { for (var x = a; x <= b; x += st) { items.push({ k: "int", v: x }); if (items.length > EACH_LIMIT) fail("limit", cellId, node.line, node.col, node.colEnd, "范围展开超过 " + EACH_LIMIT + " 项", "缩小范围或分批计算"); } }
    else { for (var y = a; y >= b; y += st) { items.push({ k: "int", v: y }); if (items.length > EACH_LIMIT) fail("limit", cellId, node.line, node.col, node.colEnd, "范围展开超过 " + EACH_LIMIT + " 项", "缩小范围或分批计算"); } }
    return { k: "seq", items: items };
  };
  function standaloneNo() { return false; }

  Interpreter.prototype.evalBin = function (env, cellId, node, standalone) {
    var l = this.evalExpr(env, cellId, node.l, standalone);
    var r = this.evalExpr(env, cellId, node.r, standalone);
    return this.binOp(node.op, l, r, cellId, node);
  };

  Interpreter.prototype.binOp = function (op, l, r, cellId, node) {
    var line = node.line, c1 = node.col, c2 = node.colEnd;
    if (op === "==") {
      // == 只允许出现在 solve 第一实参;此处到达即非法
      fail("syntax", cellId, line, c1, c2, "== 只能在 solve 的第一个实参中使用", "示例:solve[t^2==4, t]");
    }
    // 序列广播
    if (l.k === "seq" || r.k === "seq") {
      if (l.k === "seq" && r.k === "seq") {
        if (l.items.length !== r.items.length) fail("params", cellId, line, c1, c2, "序列长度不一致(" + l.items.length + " 与 " + r.items.length + ")", "等长序列逐项配对;标量与序列自动广播");
        var out = [];
        for (var j = 0; j < l.items.length; j++) out.push(this.binOp(op, l.items[j], r.items[j], cellId, node));
        return { k: "seq", items: out };
      }
      var seq = l.k === "seq" ? l : r, sca = l.k === "seq" ? r : l, out2 = [];
      for (var j2 = 0; j2 < seq.items.length; j2++) out2.push(this.binOp(op, l.k === "seq" ? seq.items[j2] : sca, r.k === "seq" ? seq.items[j2] : sca, cellId, node));
      return { k: "seq", items: out2 };
    }
    if (op === "^") return this.binPow(l, r, cellId, node);
    // 测量量运算
    var lm = measureOf(l), rm = measureOf(r);
    if (lm || rm) {
      if (op === "+") return lm && rm ? mAdd(lm, rm, cellId, line, c1, c2) : (lm ? mAddScalar(lm, r, +1) : mAddScalar(rm, l, +1));
      if (op === "-") return lm && rm ? mSub(lm, rm, cellId, line, c1, c2) : (lm ? mAddScalar(lm, r, -1) : mAddScalar(rm, l, -1));
      if (op === "*") return lm && rm ? mMul(lm, rm) : (lm ? mMulScalar(lm, r) : mMulScalar(rm, l));
      if (op === "/") {
        if (!rm && isNum(r) && r.v === 0) fail("domain", cellId, line, c1, c2, "除零", "分母不能为 0");
        return lm && rm ? mDiv(lm, rm, cellId, line, c1, c2) : (lm ? mDivScalar(lm, r) : mDivScalar(rm, l, true));
      }
    }
    // 纯数值
    if (!isNum(l) || !isNum(r)) fail("params", cellId, line, c1, c2, "运算对象类型不支持", "数值、测量量或序列");
    var bothInt = l.k === "int" && r.k === "int";
    if (op === "+") return bothInt ? { k: "int", v: guardInt(l.v + r.v, cellId, line, c1, c2) } : { k: "real", v: l.v + r.v };
    if (op === "-") return bothInt ? { k: "int", v: guardInt(l.v - r.v, cellId, line, c1, c2) } : { k: "real", v: l.v - r.v };
    if (op === "*") return bothInt ? { k: "int", v: guardInt(l.v * r.v, cellId, line, c1, c2) } : { k: "real", v: l.v * r.v };
    if (op === "/") {
      if (r.v === 0) fail("domain", cellId, line, c1, c2, "除零", "分母不能为 0");
      return { k: "real", v: l.v / r.v };
    }
    fail("syntax", cellId, line, c1, c2, "未知运算符 " + op, "");
  };

  Interpreter.prototype.binPow = function (l, r, cellId, node) {
    var line = node.line, c1 = node.col, c2 = node.colEnd;
    var expWasReal = r.k === "real";
    if (expWasReal && Number.isInteger(r.v)) r = { k: "int", v: r.v }; // 2^2.0 宽容为整数幂(结果仍按实数路径)
    if (r.k !== "int") fail("domain", cellId, line, c1, c2, "幂指数必须为整数", "示例:2^10、r^3;负幂如 2^-2");
    var n = r.v;
    if (Math.abs(n) > 1024) fail("domain", cellId, line, c1, c2, "幂指数过大", "指数绝对值不超过 1024");
    var lm = measureOf(l);
    if (lm) return mPowInt(lm, n, cellId, line, c1, c2);
    if (l.k === "int" && !expWasReal) {
      if (n >= 0) {
        var acc = 1, base = l.v, k;
        for (k = 0; k < n; k++) { acc = guardInt(acc * base, cellId, line, c1, c2); }
        return { k: "int", v: acc };
      }
      if (l.v === 0) fail("domain", cellId, line, c1, c2, "除零", "0 的负幂无定义");
      return { k: "real", v: Math.pow(l.v, n) };
    }
    var rv = Math.pow(l.v, n);
    if (!isFinite(rv)) fail("domain", cellId, line, c1, c2, "出现了非有限结果(NaN/∞)", "检查底数与指数");
    return { k: "real", v: rv };
  };

  function guardInt(v, cellId, line, c1, c2) {
    if (!isFinite(v) || Math.abs(v) > MAX_SAFE) fail("domain", cellId, line, c1, c2, "整数溢出", "有符号 64 位整数范围内才保持整数");
    return v;
  }

  /* ---- 测量量运算(规范单位;灵敏度按链式法则合并) ---- */
  function mNeg(m) {
    var sens = {}, key;
    for (key in m.sens) sens[key] = -m.sens[key];
    return { k: "measure", center: -m.center, sens: sens, srcU: m.srcU, dim: m.dim, atoms: m.atoms, factor: m.factor };
  }
  function combineSens(a, b, da, db) { // 新 sens = da*a.sens + db*b.sens
    var sens = {}, key;
    for (key in a.sens) sens[key] = a.sens[key] * da;
    for (key in b.sens) sens[key] = (sens[key] || 0) + b.sens[key] * db;
    var srcU = {};
    for (key in a.srcU) srcU[key] = a.srcU[key];
    for (key in b.srcU) if (!(key in srcU)) srcU[key] = b.srcU[key];
    return { sens: sens, srcU: srcU };
  }
  function mAdd(a, b, cellId, line, c1, c2) {
    if (dimKey(a.dim) !== dimKey(b.dim)) fail("dim", cellId, line, c1, c2, "量纲不一致:" + unitDisplay(a.atoms) + " 与 " + unitDisplay(b.atoms), "加减需要相同量纲;先换算到同一单位");
    var cc = combineSens(a, b, 1, 1);
    return { k: "measure", center: a.center + b.center, sens: cc.sens, srcU: cc.srcU, dim: a.dim, atoms: a.atoms, factor: a.factor };
  }
  function mSub(a, b, cellId, line, c1, c2) {
    if (dimKey(a.dim) !== dimKey(b.dim)) fail("dim", cellId, line, c1, c2, "量纲不一致:" + unitDisplay(a.atoms) + " 与 " + unitDisplay(b.atoms), "加减需要相同量纲;先换算到同一单位");
    var cc = combineSens(a, b, 1, -1);
    return { k: "measure", center: a.center - b.center, sens: cc.sens, srcU: cc.srcU, dim: a.dim, atoms: a.atoms, factor: a.factor };
  }
  function mAddScalar(m, s, sign) { // s: int/real(无量纲)
    return { k: "measure", center: m.center + sign * numVal(s), sens: m.sens, srcU: m.srcU, dim: m.dim, atoms: m.atoms, factor: m.factor };
  }
  function mMul(a, b) {
    var cc = combineSens(a, b, b.center, a.center);
    return { k: "measure", center: a.center * b.center, sens: cc.sens, srcU: cc.srcU, dim: [a.dim[0] + b.dim[0], a.dim[1] + b.dim[1], a.dim[2] + b.dim[2]], atoms: mergeAtoms(a.atoms, b.atoms, 1), factor: a.factor * b.factor };
  }
  function mMulScalar(m, s) {
    var sens = {}, key;
    for (key in m.sens) sens[key] = m.sens[key] * numVal(s);
    return { k: "measure", center: m.center * numVal(s), sens: sens, srcU: m.srcU, dim: m.dim, atoms: m.atoms, factor: m.factor };
  }
  function mDiv(a, b, cellId, line, c1, c2) {
    if (b.center === 0) fail("domain", cellId, line, c1, c2, "除零", "分母不能为 0");
    var cc = combineSens(a, b, 1 / b.center, -a.center / (b.center * b.center));
    return { k: "measure", center: a.center / b.center, sens: cc.sens, srcU: cc.srcU, dim: [a.dim[0] - b.dim[0], a.dim[1] - b.dim[1], a.dim[2] - b.dim[2]], atoms: mergeAtoms(a.atoms, b.atoms, -1), factor: a.factor / b.factor };
  }
  function mDivScalar(m, s, scalarFirst) { // 标量/测量 或 测量/标量
    if (scalarFirst) { // s / m
      if (m.center === 0) fail("domain", "mock", 1, 1, 1, "除零", "分母不能为 0");
      var sens2 = {}, key;
      for (key in m.sens) sens2[key] = -numVal(s) * m.sens[key] / (m.center * m.center);
      return { k: "measure", center: numVal(s) / m.center, sens: sens2, srcU: m.srcU, dim: [-m.dim[0], -m.dim[1], -m.dim[2]], atoms: mergeAtoms([], m.atoms, -1), factor: 1 / m.factor };
    }
    if (numVal(s) === 0) fail("domain", "mock", 1, 1, 1, "除零", "分母不能为 0");
    return mMulScalar(m, { k: "real", v: 1 / numVal(s) });
  }
  function mPowInt(m, n, cellId, line, c1, c2) {
    if (n === 0) return makeMeasure(1, 0, []);
    var neg = n < 0, an = Math.abs(n);
    if (neg && m.center === 0) fail("domain", cellId, line, c1, c2, "除零", "0 的负幂无定义");
    // 逐步乘,保持用户单位合并
    var acc = m, k;
    for (k = 1; k < an; k++) acc = mMul(acc, m);
    if (neg) acc = mDiv(makeMeasure(1, 0, []), acc, cellId, line, c1, c2);
    return acc;
  }
  function numVal(v) { return v.v; }

  /* ---- 内置函数 ---- */
  Interpreter.prototype.evalCall = function (env, cellId, node, standalone) {
    var name = node.name, lower = name.toLowerCase(), line = node.line, c1 = node.col, c2 = node.colEnd;
    // 内置名忽略 ASCII 大小写
    if (lower === "pi") { if (node.args.length) fail("params", cellId, line, c1, c2, "pi 不接受实参", "直接写 pi"); return { k: "real", v: Math.PI }; }
    if (lower === "sqrt" || lower === "sin" || lower === "cos") {
      if (node.args.length !== 1) fail("params", cellId, line, c1, c2, lower + " 需要 1 个实参", "示例:" + lower + "[2]");
      var x = this.evalExpr(env, cellId, node.args[0], false);
      var m = measureOf(x);
      if (m) {
        if (lower !== "sqrt") {
          if (dimKey(m.dim) !== "0,0,0") fail("dim", cellId, node.args[0].line, node.args[0].col, node.args[0].colEnd, lower + " 只收无量纲弧度", "角度需先化为无量纲;量纲:" + dimKeyText(m.dim));
          var xv = m.center / m.factor, yv = lower === "sin" ? Math.sin(xv) : Math.cos(xv);
          return { k: "measure", center: yv, sens: {}, srcU: {}, dim: [0, 0, 0], atoms: [], factor: 1 }; // 传播不作为首版依赖
        }
        for (var d = 0; d < 3; d++) if (Math.abs(m.dim[d] % 2) === 1) fail("dim", cellId, node.args[0].line, node.args[0].col, node.args[0].colEnd, "平方根要求量纲指数均为偶数,当前 " + dimKeyText(m.dim), "示例:sqrt[4 m^2] = 2 m");
        var half = [];
        for (var a2 = 0; a2 < m.atoms.length; a2++) half.push({ name: m.atoms[a2].name, exp: m.atoms[a2].exp / 2 });
        var fc = Math.sqrt(m.center), fs = Math.sqrt(m.factor);
        var sens3 = {}, key3;
        for (key3 in m.sens) sens3[key3] = m.sens[key3] / (2 * fc || 1);
        return { k: "measure", center: fc, sens: sens3, srcU: m.srcU, dim: [m.dim[0] / 2, m.dim[1] / 2, m.dim[2] / 2], atoms: half, factor: fs };
      }
      if (x.k === "seq") {
        var items = [];
        for (var j = 0; j < x.items.length; j++) items.push(this.evalCall(env, cellId, { t: "call", name: name, args: [x.items[j]], line: line, col: c1, colEnd: c2 }, false));
        return { k: "seq", items: items };
      }
      if (!isNum(x)) fail("params", cellId, line, c1, c2, lower + " 的实参应当是数值", "示例:" + lower + "[2]");
      if (lower === "sqrt" && x.v < 0) fail("domain", cellId, node.args[0].line, node.args[0].col, node.args[0].colEnd, "平方根的定义域为非负数", "示例:sqrt[2]");
      var y = lower === "sqrt" ? Math.sqrt(x.v) : (lower === "sin" ? Math.sin(x.v) : Math.cos(x.v));
      return { k: "real", v: y };
    }
    if (lower === "each") {
      if (node.args.length !== 3) fail("params", cellId, line, c1, c2, "each 需要 3 个实参:表达式、索引、次数", "示例:each[i^2, i, 4]");
      var idxTok = node.args[1];
      if (idxTok.t !== "var") fail("syntax", cellId, idxTok.line, idxTok.col, idxTok.colEnd, "each 的第二个实参应当是索引名称", "示例:each[i^2, i, 4]");
      var countV = this.evalExpr(env, cellId, node.args[2], false);
      var idxs = [];
      if (countV.k === "seq") { for (var q = 0; q < countV.items.length; q++) idxs.push(countV.items[q].v); }
      else if (countV.k === "int") { if (countV.v < 0) fail("domain", cellId, node.args[2].line, node.args[2].col, node.args[2].colEnd, "遍历次数不能为负", "示例:each[i^2, i, 0]"); for (var q2 = 0; q2 < countV.v; q2++) idxs.push(q2); }
      else fail("params", cellId, node.args[2].line, node.args[2].col, node.args[2].colEnd, "each 的次数应当是整数或范围", "示例:each[i^2, i, 4] 或 each[i^2, i, 1..4]");
      if (idxs.length > EACH_LIMIT) fail("limit", cellId, line, c1, c2, "遍历展开超过 " + EACH_LIMIT + " 项", "缩小次数或分批计算");
      var items3 = [];
      for (var e3 = 0; e3 < idxs.length; e3++) {
        var child = Object.create(env); child[idxTok.name] = { k: "int", v: idxs[e3] };
        var ev = this.evalExpr(child, cellId, node.args[0], false);
        if (ev && ev.k === "seq") { for (var q3 = 0; q3 < ev.items.length; q3++) items3.push(ev.items[q3]); }
        else items3.push(ev);
        if (items3.length > EACH_LIMIT) fail("limit", cellId, line, c1, c2, "遍历展开超过 " + EACH_LIMIT + " 项", "缩小次数或分批计算");
      }
      return { k: "seq", items: items3 };
    }
    if (lower === "solve") {
      if (node.args.length !== 2) fail("params", cellId, line, c1, c2, "solve 需要 2 个实参:方程、未知量", "示例:solve[t^2==4, t]");
      var eq = node.args[0];
      if (eq.t !== "bin" || eq.op !== "==") fail("syntax", cellId, eq.line, eq.col, eq.colEnd, "solve 的第一个实参应当是用 == 构造的方程", "示例:solve[t^2==4, t]");
      var unk = node.args[1];
      if (unk.t !== "var") fail("syntax", cellId, unk.line, unk.col, unk.colEnd, "solve 的第二个实参应当是未知量名称", "示例:solve[t^2==4, t]");
      if (BUILTIN_SET[unk.name.toLowerCase()] || UNIT_LOWER[unk.name.toLowerCase()]) fail("params", cellId, unk.line, unk.col, unk.colEnd, "未知量不能使用内置名或单位名", "换一个名称,如 t");
      // 未知量只在方程内可见(局部绑定,不污染外部)
      var local = Object.create(env);
      var coeffs = polyCoeffs(this, local, cellId, { t: "bin", op: "-", l: eq.l, r: eq.r, line: eq.line, col: eq.col, colEnd: eq.colEnd }, unk.name);
      if (!coeffs) fail("solve", cellId, eq.line, eq.col, eq.colEnd, "仅支持一至五次单变量实多项式", "方程只允许 + - *、整数幂、数值与未知量");
      // 剥离数值为 0 的高次系数
      while (coeffs.length > 1 && Math.abs(coeffs[coeffs.length - 1]) === 0) coeffs.pop();
      var deg = coeffs.length - 1;
      if (deg === 0) {
        if (Math.abs(coeffs[0]) < 1e-300) fail("solve", cellId, eq.line, eq.col, eq.colEnd, "解不唯一(恒等式)", "方程对所有 t 都成立");
        return { k: "seq", items: [] }; // 非零常数等式:无实根
      }
      if (deg > 5) fail("solve", cellId, eq.line, eq.col, eq.colEnd, "次数 " + deg + " 超出支持边界:仅支持一至五次多项式", "先降次或数值方法");
      var roots = polyRoots(coeffs);
      if (roots.length === 1) return { k: "real", v: roots[0] }; // 唯一实根返回标量
      var items4 = [];
      for (var r4 = 0; r4 < roots.length; r4++) items4.push({ k: "real", v: roots[r4] });
      return { k: "seq", items: items4 };
    }
    // 用户公式 / 未定义
    var f = env[name];
    if (!f || f.k !== "formula") {
      if (f) fail("params", cellId, line, c1, c2, name + " 不是公式,不能调用", "");
      fail("undefined", cellId, line, c1, c2, "未定义的公式 " + name, "先定义,如:" + name + "[x_] := x");
    }
    return this.callFormula(env, cellId, node, f, standalone);
  };

  // 诊断建议用:把实参节点转成简短文本
  function argToText(node) {
    if (!node) return "…";
    if (node.t === "num") return String(node.v);
    if (node.t === "var") return node.name;
    if (node.t === "measure") return String(node.center);
    return "…";
  }

  Interpreter.prototype.callFormula = function (env, cellId, node, f, standalone) {
    var line = node.line, c1 = node.col, c2 = node.colEnd;
    if (node.args.length !== f.params.length) {
      fail("params", cellId, line, c1, c2, "参数数目不符:" + f.name + " 需要 " + f.params.length + " 个实参,得到 " + node.args.length, "签名:" + f.name + "[" + f.params.map(function (p) { return p.name; }).join(", ") + "]");
    }
    var hasOut = f.params.some(function (p) { return p.out; });
    if (hasOut && !standalone) fail("params", cellId, line, c1, c2, "带回写的调用只能作为独立语句", "把 " + f.name + "[…] 单独放在一行");
    this.depth++;
    if (this.depth > EXPAND_LIMIT) { this.depth--; fail("limit", cellId, line, c1, c2, "公式展开深度超过 " + EXPAND_LIMIT, "检查递归定义"); }
    try {
      // 局部环境:带原型链继承调用点绑定(自由变量读调用点之前最近的绑定);赋值写到 local
      var local = Object.create(env);
      var outBindings = [];
      for (var p = 0; p < f.params.length; p++) {
        var spec = f.params[p], argNode = node.args[p];
        if (spec.out) {
          // 输出形参:实参必须是裸变量名(禁字面量/表达式/内置名/公式名)
          if (argNode.t !== "var") {
            var sug = f.params.map(function (q, qi) { return qi === p ? "y" : argToText(node.args[qi]); }).join(",");
            fail("params", cellId, argNode.line, argNode.col, argNode.colEnd, "输出位置需要变量名,试试 " + f.name + "[" + sug + "]", "");
          }
          var nm = argNode.name;
          if (BUILTIN_SET[nm.toLowerCase()] || UNIT_LOWER[nm.toLowerCase()]) fail("params", cellId, argNode.line, argNode.col, argNode.colEnd, "输出位置不能是内置名或单位名", "换一个变量名");
          local[spec.name] = (nm in env) ? env[nm] : undefined; // 先读旧值(同名时)
          outBindings.push({ param: spec.name, target: nm });
        } else {
          var av = this.evalExpr(env, cellId, argNode, false);
          local[spec.name] = av;
        }
      }
      // 定义体:单个赋值(常见于带回写)或表达式
      var rv;
      if (f.body.t === "assign") {
        if (BUILTIN_SET[f.body.name.toLowerCase()] || UNIT_LOWER[f.body.name.toLowerCase()]) {
          fail("syntax", cellId, f.body.nameTok.line, f.body.nameTok.col, f.body.nameTok.colEnd, f.body.name + " 不能在公式体内赋值", "只允许给输出形参赋值");
        }
        var vv = this.evalExpr(local, cellId, f.body.expr, false);
        checkFinite(vv, cellId, f.body.line, f.body.col, f.body.colEnd);
        local[f.body.name] = vv;
        rv = vv;
      } else {
        rv = this.evalExpr(local, cellId, f.body, true);
        if (rv !== undefined) checkFinite(rv, cellId, f.body.line, f.body.col, f.body.colEnd);
      }
      // 回写输出形参
      for (var w = 0; w < outBindings.length; w++) {
        var b2 = outBindings[w];
        var wv = (b2.param in local) ? local[b2.param] : undefined;
        if (wv === undefined) fail("params", cellId, line, c1, c2, "公式 " + f.name + " 的输出形参 " + b2.param + " 未被赋值", "在公式体内为 " + b2.param + " 赋值");
        env[b2.target] = wv;
      }
      return rv !== undefined ? rv : (outBindings.length ? local[outBindings[outBindings.length - 1].param] : rv);
    } finally {
      this.depth--;
    }
  };

  // 多项式系数提取:升序 [c0, c1, …];非多项式结构返回 null
  function polyCoeffs(inter, env, cellId, node, unknown) {
    switch (node.t) {
      case "num": return [node.isInt ? node.v : node.v];
      case "var":
        if (node.name === unknown) return [0, 1];
        var v = env[node.name];
        if (v && isNum(v)) return [v.v];
        return null;
      case "neg":
        var a = polyCoeffs(inter, env, cellId, node.e, unknown);
        if (!a) return null;
        return a.map(function (c) { return -c; });
      case "bin": {
        if (node.op === "+" || node.op === "-") {
          var l = polyCoeffs(inter, env, cellId, node.l, unknown), r = polyCoeffs(inter, env, cellId, node.r, unknown);
          if (!l || !r) return null;
          var out = [], n = Math.max(l.length, r.length);
          for (var k = 0; k < n; k++) out.push((l[k] || 0) + (node.op === "+" ? 1 : -1) * (r[k] || 0));
          return out;
        }
        if (node.op === "*") {
          var l2 = polyCoeffs(inter, env, cellId, node.l, unknown), r2 = polyCoeffs(inter, env, cellId, node.r, unknown);
          if (!l2 || !r2) return null;
          var out2 = new Array(l2.length + r2.length - 1);
          for (var z = 0; z < out2.length; z++) out2[z] = 0;
          for (var a3 = 0; a3 < l2.length; a3++) for (var b3 = 0; b3 < r2.length; b3++) out2[a3 + b3] += l2[a3] * r2[b3];
          return out2;
        }
        if (node.op === "^") {
          if (node.r.t !== "num" || !node.r.isInt || node.r.v < 0) return null;
          var base = polyCoeffs(inter, env, cellId, node.l, unknown);
          if (!base) return null;
          var acc = [1];
          for (var e4 = 0; e4 < node.r.v; e4++) {
            var out3 = new Array(acc.length + base.length - 1);
            for (var z3 = 0; z3 < out3.length; z3++) out3[z3] = 0;
            for (var a4 = 0; a4 < acc.length; a4++) for (var b4 = 0; b4 < base.length; b4++) out3[a4 + b4] += acc[a4] * base[b4];
            acc = out3;
          }
          return acc;
        }
        return null;
      }
      default: return null;
    }
  }

  // Durand–Kerner 求全部复根,筛选实根;重根只列一次,升序
  function polyRoots(coeffs) {
    var n = coeffs.length - 1, an = coeffs[n], a = [], k;
    for (k = 0; k <= n; k++) a.push(coeffs[k] / an);
    var re = [], im = [];
    for (k = 0; k < n; k++) { re[k] = 0.4 * Math.cos(2 * Math.PI * k / n + 0.5) + 0.9 * Math.cos(1.2 * k); im[k] = 0.9 * Math.sin(2 * Math.PI * k / n + 0.5) + 0.4; }
    for (var it = 0; it < 200; it++) {
      var maxDelta = 0;
      for (var p = 0; p < n; p++) {
        // p(x) / Π (z_p - z_j)
        var pr = 0, pi = 0;
        for (k = n; k >= 0; k--) { var npr = pr * re[p] - pi * im[p] + a[k]; var npi = pr * im[p] + pi * re[p]; pr = npr; pi = npi; }
        var dr = 1, di = 0;
        for (var q = 0; q < n; q++) if (q !== p) {
          var wr = re[p] - re[q], wi = im[p] - im[q];
          var ndr = dr * wr - di * wi, ndi = dr * wi + di * wr; dr = ndr; di = ndi;
        }
        var den = dr * dr + di * di;
        if (den < 1e-300) continue;
        var qr = (pr * dr + pi * di) / den, qi = (pi * dr - pr * di) / den;
        re[p] -= qr; im[p] -= qi;
        maxDelta = Math.max(maxDelta, Math.abs(qr) + Math.abs(qi));
      }
      if (maxDelta < 1e-14) break;
    }
    var scale = 1;
    for (k = 0; k < a.length; k++) scale = Math.max(scale, Math.abs(a[k]));
    var roots = [];
    for (k = 0; k < n; k++) {
      if (Math.abs(im[k]) <= 1e-7 * Math.max(1, Math.abs(re[k]))) roots.push(re[k]);
    }
    roots.sort(function (x, y) { return x - y; });
    var uniq = [];
    for (k = 0; k < roots.length; k++) {
      if (!uniq.length || Math.abs(roots[k] - uniq[uniq.length - 1]) > 1e-6 * Math.max(1, Math.abs(roots[k]))) uniq.push(roots[k]);
    }
    // 残差检查(诊断用):|p(r)| 相对残差过大则剔除病态根
    var good = [];
    for (k = 0; k < uniq.length; k++) {
      var pv = 0;
      for (var j = a.length - 1; j >= 0; j--) pv = pv * uniq[k] + a[j];
      var sumAbs = 0;
      for (j = 0; j < a.length; j++) sumAbs += Math.abs(a[j]) * Math.pow(Math.abs(uniq[k]), j);
      if (Math.abs(pv) <= 1e-9 * Math.max(1, sumAbs) || Math.abs(pv) <= 1e-12) good.push(uniq[k]);
    }
    return good;
  }

  /* ================= 输出序列化 ================= */

  function valueToJson(v) {
    if (!v || typeof v !== "object") return { kind: "real", value: 0 };
    if (v.k === "int") return { kind: "int", value: String(v.v) };
    if (v.k === "real") return { kind: "real", value: v.v };
    if (v.k === "measure") {
      var u = sigmaOf(v) / v.factor;
      var srcs = [];
      for (var key in v.sens) {
        var ci = v.sens[key] * (v.srcU[key] || 0) / v.factor;
        srcs.push({ id: key, contribution: ci });
      }
      srcs.sort(function (x, y) { return Math.abs(y.contribution) - Math.abs(x.contribution); });
      var r = { kind: "measure", value: v.center / v.factor, uncertainty: u, unit: unitDisplay(v.atoms) };
      if (srcs.length) r.sources = srcs;
      return r;
    }
    if (v.k === "seq") return { kind: "sequence", items: v.items.map(valueToJson) };
    if (v.k === "formula") {
      return { kind: "formula", signature: v.name + "[" + v.params.map(function (p) { return p.name; }).join(", ") + "]" };
    }
    return { kind: "real", value: 0 };
  }

  /* ================= 协议入口 ================= */

  function safeParse(text) {
    try { return JSON.parse(String(text)); } catch (e) { return null; }
  }

  function runCells(requestJson) {
    var req = safeParse(requestJson);
    if (!req || typeof req !== "object") {
      return JSON.stringify({ ok: false, results: [], errors: [makeDiag("file", "", 1, 1, 1, "请求不是有效的 JSON", "")] });
    }
    if (req.language !== "0.1") {
      return JSON.stringify({ ok: false, results: [], errors: [makeDiag("file", "", 1, 1, 1, "不支持的语言版本 " + String(req.language), "本内核支持 language = \"0.1\"")] });
    }
    var cells = Array.isArray(req.cells) ? req.cells : [];
    var results = [], errors = [];
    var inter = new Interpreter();
    srcCounter = 0;
    for (var c = 0; c < cells.length; c++) {
      var cell = cells[c] || {};
      var id = String(cell.id || ("cell" + (c + 1)));
      var source = String(cell.source || "");
      if (source.replace(/#[^\n]*/g, "").trim() === "") continue; // 空行与纯注释:无输出
      try {
        var out = inter.runCell(inter.env, id, source);
        if (out.produced) results.push(Object.assign({ id: id }, valueToJson(out.last)));
      } catch (e) {
        if (e instanceof KernelError) {
          var d = e.diag; d.cell = d.cell || id;
          errors.push(d);
          return JSON.stringify({ ok: false, results: results, errors: errors });
        }
        return JSON.stringify({ ok: false, results: results, errors: [makeDiag("domain", id, 1, 1, 1, "内部错误:" + (e && e.message || e), "")] });
      }
    }
    return JSON.stringify({ ok: true, results: results });
  }

  /* ---- LaTeX(mock 级:可读、名称转义、\pm、\mathrm 单位) ---- */
  function latexName(name) {
    if (/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) return name.length === 1 ? name : "\\mathit{" + name + "}";
    return "\\mathrm{" + name + "}";
  }
  function latexUnit(atoms) {
    var s = unitDisplay(atoms);
    if (!s) return "";
    return "\\,\\mathrm{" + s.replace(/\^(-?\d+)/g, "^{$1}") + "}";
  }
  function latexNum(x) {
    if (Number.isInteger(x) && Math.abs(x) < 1e15) return String(x);
    var s = String(Number(x.toPrecision(10)));
    if (s.indexOf("e") >= 0) { var m = /^(-?[0-9.]+)e([+-]?[0-9]+)$/.exec(s); if (m) return m[1] + " \\times 10^{" + parseInt(m[2], 10) + "}"; }
    return s;
  }
  function latexOfExpr(node) {
    switch (node.t) {
      case "num": return latexNum(node.v);
      case "measure": {
        var u = node.sigma === null || node.sigma === undefined ? "" : " \\pm " + latexNum(node.sigma);
        var unit = node.atoms ? latexUnit(node.atoms.list) : "";
        return (u ? "(" + latexNum(node.center) + u + ")" : latexNum(node.center)) + unit;
      }
      case "var": return latexName(node.name);
      case "neg": return "-" + latexOfExpr(node.e);
      case "range": return latexOfExpr(node.from) + " \\,..\\, " + latexOfExpr(node.to) + (node.step ? " \\,..\\, " + latexOfExpr(node.step) : "");
      case "bin": {
        if (node.op === "/") return "\\frac{" + latexOfExpr(node.l) + "}{" + latexOfExpr(node.r) + "}";
        if (node.op === "^") return wrapOperand(node.l, "^") + "^{" + latexOfExpr(node.r) + "}";
        if (node.op === "*") return latexOfExpr(node.l) + " \\cdot " + latexOfExpr(node.r);
        if (node.op == "==") return latexOfExpr(node.l) + " = " + latexOfExpr(node.r);
        return latexOfExpr(node.l) + " " + node.op + " " + latexOfExpr(node.r);
      }
      case "call": {
        var nm = BUILTIN_SET[node.name.toLowerCase()] ? "\\mathrm{" + node.name.toLowerCase() + "}" : latexName(node.name);
        return nm + "\\left[" + node.args.map(latexOfExpr).join(",\\; ") + "\\right]";
      }
      default: return "?";
    }
  }
  function wrapOperand(node, parentOp) {
    var s = latexOfExpr(node);
    if (node.t === "bin" && (node.op === "+" || node.op === "-" || node.op === "/" || node.op === "*" || (node.op === "^" && parentOp === "^"))) return "(" + s + ")";
    return s;
  }
  function latexOfStatement(node) {
    if (node.t === "def") {
      var params = node.params.map(function (p) { return latexName(p.name); }).join(",\\; ");
      return latexName(node.name) + "\\left[" + params + "\\right] := " + latexOfStatement(node.body);
    }
    if (node.t === "assign") return latexName(node.name) + " = " + latexOfExpr(node.expr);
    return latexOfExpr(node);
  }

  function latexCells(requestJson) {
    var req = safeParse(requestJson);
    if (!req || typeof req !== "object") {
      return JSON.stringify({ ok: false, errors: [makeDiag("file", "", 1, 1, 1, "请求不是有效的 JSON", "")] });
    }
    var cells = Array.isArray(req.cells) ? req.cells : [];
    var latex = [];
    for (var c = 0; c < cells.length; c++) {
      var cell = cells[c] || {};
      var id = String(cell.id || ("cell" + (c + 1)));
      var source = String(cell.source || "");
      var stripped = source.replace(/#[^\n]*/g, "").trim();
      if (stripped === "") { latex.push({ id: id, latex: "" }); continue; }
      try {
        var toks = lex(source, id);
        var stmts = new Parser(toks, id).parseProgram();
        var parts = [];
        for (var s = 0; s < stmts.length; s++) parts.push(latexOfStatement(stmts[s]));
        latex.push({ id: id, latex: parts.join(" \\quad ") });
      } catch (e) {
        if (e instanceof KernelError) latex.push({ id: id, error: e.diag });
        else latex.push({ id: id, error: makeDiag("syntax", id, 1, 1, 1, "内部 LaTeX 错误", "") });
      }
    }
    return JSON.stringify({ ok: true, latex: latex });
  }

  /* ---- 单位换算 ---- */
  function convertMeasure(requestJson) {
    var req = safeParse(requestJson);
    if (!req || typeof req !== "object" || !req.measure) {
      return JSON.stringify({ ok: false, errors: [makeDiag("file", "", 1, 1, 1, "convert 请求缺少 measure", "")] });
    }
    var m = req.measure;
    if (typeof m.value !== "number" || typeof m.unit !== "string") {
      return JSON.stringify({ ok: false, errors: [makeDiag("file", "", 1, 1, 1, "measure 字段不完整", "需要 value、uncertainty、unit")] });
    }
    // 用一次轻量解析拿到目标单位链
    try {
      var toks = lex("0 " + String(req.target || ""), "convert");
      var parser = new Parser(toks, "convert");
      var atom0 = parser.parseAtom();
      var target = atom0 && atom0.t === "measure" ? atom0.atoms.list : null;
      if (!target) return JSON.stringify({ ok: false, errors: [makeDiag("syntax", "convert", 1, 1, 1, "无法解析目标单位 " + String(req.target), "示例:mm^3、g/cm^3")] });
      var dTarget = unitDim(target), fTarget = unitFactor(target);
      // 源单位解析
      var toks2 = lex("0 " + String(m.unit || ""), "convert");
      var atom2 = new Parser(toks2, "convert").parseAtom();
      var srcAtoms = atom2 && atom2.t === "measure" ? atom2.atoms.list : [];
      var dSrc = unitDim(srcAtoms), fSrc = unitFactor(srcAtoms);
      if (dimKey(dSrc) !== dimKey(dTarget)) {
        return JSON.stringify({ ok: false, errors: [makeDiag("dim", "convert", 1, 1, 1, "量纲不一致:" + (m.unit || "无量纲") + " 与 " + String(req.target), "换算需要相同量纲")] });
      }
      var k = fSrc / fTarget;
      return JSON.stringify({ ok: true, measure: { value: m.value * k, uncertainty: (typeof m.uncertainty === "number" ? m.uncertainty : 0) * k, unit: unitDisplay(target) } });
    } catch (e) {
      var d2 = e instanceof KernelError ? e.diag : makeDiag("syntax", "convert", 1, 1, 1, "目标单位无法解析", "示例:mm^3");
      return JSON.stringify({ ok: false, errors: [d2] });
    }
  }

  function version() { return "0.1.0-mock(page-dev)"; }

  var api = { version: version, runCells: runCells, latexCells: latexCells, convertMeasure: convertMeasure };
  var target = (typeof window !== "undefined") ? window : global;
  target.CairnMeasure = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api; // Node 自测便利
})(typeof globalThis !== "undefined" ? globalThis : this);
