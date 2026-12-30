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
  // ---- 第二轮共享 AST(lead 定义;新增字段/变体只追加,不改旧义) ----
  EBool(Bool, Span)
  EMissing(Span) // 显式缺测 _;形参尾缀由 lexer 的 marker 区分
  ECompare(Array[Expr], Array[String], Span) // 操作数交替,比较符数 = 操作数数 - 1
  ENot(Expr, Span)
  EIter(String, Expr, Span) // i in collection:可复用迭代器表达式
  EArray(Array[Expr], Span) // 花括号数列/矩形数组;嵌套花括号仍为 EArray
  EIndex(Expr, Array[Expr], Span) // 后缀多下标 b[2][3] 的链式索引
  EProperty(Expr, String, Span) // .len / .shape / .clear
  ETable(TableNode, Span) // table[...] 的结构化节点(D 消费)
  // ---- R2-A 追加(lead 知会):谓词箭头 `x -> body` / `{u,v,w} -> body`。----
  // params 按序为参数名;解构形式由解析器展平为名字列表。
  // 求值由 B 在筛选/索引处绑定 params 后对 body 调 eval_expr;独立求值报 params。
  EArrow(Array[String], Expr, Span)
  // ---- R2.1 追加:字符串字面量(仅作 label/ref 的名称实参;独立求值报 params) ----
  EString(String, Span)
}

///|
/// R4.1 参数类型描述符。Any 为默认;Measure 可带单位约束。
priv enum TypeDesc {
  TDAny
  TDInt
  TDReal
  TDNumber
  TDBool
  TDString
  TDMeasure
  TDList
  TDDict
  TDTable
  TDChart
  TDFunc
}

///|
/// R4.1 区间端点声明:普通表达式或无穷端点(-1 负无穷 / +1 正无穷)。
priv enum BoundDecl {
  BoundExpr(Expr, Span)
  BoundInf(Int32, Span)
}

///|
/// R4.1 参数区间声明(含开闭端点;sigma 倍数在 ParamDecl 上)。
priv struct RangeDecl {
  lo : BoundDecl
  hi : BoundDecl
  lo_open : Bool
  hi_open : Bool
  span : Span
  raw : String
}

///|
/// R4.1 形参声明。
priv struct ParamDecl {
  name : String
  type_desc : TypeDesc
  unit_atoms : Array[UnitAtom]
  has_unit : Bool
  range : RangeDecl?
  pred : Expr?
  sigma_k : Double
  sigma_given : Bool
  span : Span
  raw : String
}

///|
/// R4.1 函数声明。
priv struct FuncDecl {
  name : String
  params : Array[ParamDecl]
  body : Stmt
  joint_domain : Expr?
  span : Span
}

///|
/// R4.2 for 语句节点:循环变量、迭代对象、语句体与源码位置。
priv struct ForStmt {
  variable : String
  iterable : Expr
  body : Array[Stmt]
  span : Span
}

///|
/// 语句。
priv enum Stmt {
  SAssign(String, Expr, Span) // name = expr(位置指向名称)
  SDef(FuncDecl) // name[params] := body
  SDecl(String, Array[UnitAtom]?, Span) // var x / var d @m
  SExpr(Expr)
  SFor(ForStmt) // R4.2: for (变量 in 可迭代对象) { 语句列表 }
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
    EBool(_, s) => s
    EMissing(s) => s
    ECompare(_, _, s) => s
    ENot(_, s) => s
    EIter(_, _, s) => s
    EArray(_, s) => s
    EIndex(_, _, s) => s
    EProperty(_, _, s) => s
    ETable(_, s) => s
    EArrow(_, _, s) => s
    EString(_, s) => s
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
