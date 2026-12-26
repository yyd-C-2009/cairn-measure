// 浏览器桥:把 MoonBit 内核导出为 window.CairnMeasure 可用的全局函数。
// link js iife 产物会设置 globalThis.cm_*;src/web/js/kernel.js 由 scripts/build-kernel.mjs
// 生成并附加 window.CairnMeasure 适配层(CONTRACT §5)。

///|
#export_name("cm_version")
pub fn cm_version() -> String {
  "0.1.0"
}

///|
#export_name("cm_handle_request")
pub fn cm_handle_request(request_json : String) -> String {
  @protocol.handle_request(request_json)
}
