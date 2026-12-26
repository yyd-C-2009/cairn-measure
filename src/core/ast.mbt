// A 负责:抽象语法树与源码位置。所有类型仅包内可见(priv)。
// 诊断列按 Unicode 码点从 1 计,区间左闭右开;多行节点的 col_end 取结束
// 位置在其所在行中的列(诊断一般不跨行)。

///|
priv struct Span {
  line : Int32
  col_start : Int32
  col_end : Int32
}

///|
/// 表达式。字面量节点保留原文,便于 LaTeX 照排与错误建议。
priv enum Expr {
  ELitInt(Int64, String, Span) // 值、原文、位置
  ELitReal(Double, String, Span) // 值、原文、位置
  // 中心值、可选 ± 误差(None 表示无 ±)、中心原文、误差原文、单位原子、位置、节点序号
  EMeasure(Double, Double?, String, String, Array[UnitAtom], Span, Int32)
  EVar(String, Span)
  ECall(String, Array[Expr], Span)
  EBinop(String, Expr, Expr, Span) // "+" | "-" | "*" | "/" | "^"
  ENeg(Expr, Span)
  ERange(Expr, Expr, Expr?, Span)
  EEq(Expr, Expr, Span)
  EGroup(Expr, Span) // 括号分组:展开按语法节点替换,分组必须保留
}

///|
/// 语句。
priv enum Stmt {
  SAssign(String, Expr, Span) // name = expr(位置指向名称)
  SDef(String, Array[String], Stmt, Span) // name[params] := body
  SExpr(Expr)
}

///|
/// 公式定义(解释器内部表;存入环境的 Value 只带签名 FormulaSig)。
priv struct FormulaDef {
  name : String
  params : Array[String] // 按序,已去掉形参标记
  outputs : Array[String] // 出现在体赋值左侧的形参
  body : Stmt
}

///|
fn span_of(e : Expr) -> Span {
  match e {
    ELitInt(_, _, s) => s
    ELitReal(_, _, s) => s
    EMeasure(_, _, _, _, _, s, _) => s
    EVar(_, s) => s
    ECall(_, _, s) => s
    EBinop(_, _, _, s) => s
    ENeg(_, s) => s
    ERange(_, _, _, s) => s
    EEq(_, _, s) => s
    EGroup(_, s) => s
  }
}

///|
/// 去掉括号分组,取内层节点(用于"裸变量名"之类形状检查)。
fn strip_group(e : Expr) -> Expr {
  match e {
    EGroup(inner, _) => strip_group(inner)
    other => other
  }
}
