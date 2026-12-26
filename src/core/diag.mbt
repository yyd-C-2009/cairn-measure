// 统一诊断结构 — 主代理维护骨架,A 负责生成与定位。

///|
/// 统一诊断。col 按 Unicode 码点从 1 计,区间左闭右开。
/// code 取值(全集,共 8 个):
///   "syntax" | "undefined" | "params" | "dimension" | "domain" | "limit" | "solve" | "file"
pub struct Diagnostic {
  code : String
  cell : String
  line : Int32
  col_start : Int32
  col_end : Int32
  message : String
  hint : String
}

///|
pub fn valid_diag_code(code : String) -> Bool {
  code
  is ("syntax"
  | "undefined"
  | "params"
  | "dimension"
  | "domain"
  | "limit"
  | "solve"
  | "file")
}
