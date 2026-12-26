// B 负责:一至五次实多项式求根。

///|
pub enum SolveResult {
  SR(Array[Double])
  SRIdentity
  SRFail(String)
}

///|
pub fn solve_real_roots(coeffs : Array[Double]) -> SolveResult {
  let _ = coeffs
  SRFail("求解器尚未实现(B)")
}
