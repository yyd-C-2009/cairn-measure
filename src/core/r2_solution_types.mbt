// C 负责:线性方程组/nsolve 的结构化解。

///|
pub struct SolutionVar {
  name : String
  value : Value
  state : String // "unique" | "free" | "approximate"
}

///|
pub struct SolutionData {
  kind : String // "unique" | "underdetermined" | "inconsistent" | "ill-posed" | "nsolve"
  vars : Array[SolutionVar]
  free_vars : Array[String]
  residual : Double?
  iterations : Int32
  message : String
}
