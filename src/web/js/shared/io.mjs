/*
 * Cairn Measure · 共享 I/O 辅助(shared/io.mjs)
 * ---------------------------------------------
 * 剪贴板、下载与文件名安全化各保留一份实现,供 app / table-view / charts 共用。
 * 所有 DOM / navigator / URL / Blob API 只在函数体内访问,Node 直接 import 安全。
 *  - copyText(text, notify?)  : 返回是否成功;notify 可选(如页面 toast)用于提示。
 *  - downloadBlob(blob, name) : 失败时抛出,由调用方决定 toast 文案(保持各入口原提示)。
 *  - downloadText(name, text, mime): 把文本包成 Blob 后走同一实现。
 *  - safeFilename(name, opts?): 只做安全主名,不追加扩展名。
 */

/**
 * 文件名安全化(不含扩展名):去非法字符、去首尾空白,可选去 .cmeasure / 合并空白 / 截长。
 * @param {*} name
 * @param {{fallback?:string, stripCmeasure?:boolean, collapseWhitespace?:boolean, maxLength?:number}} [opts]
 */
export function safeFilename(name, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  let s = String(name === undefined || name === null ? "" : name);
  if (o.stripCmeasure) s = s.replace(/\.cmeasure$/i, "");
  s = s.replace(/[\\/:*?"<>|#\u0000-\u001f]+/g, "_");
  if (o.collapseWhitespace) s = s.replace(/\s+/g, " ");
  s = s.trim();
  if (o.maxLength > 0 && s.length > o.maxLength) s = s.slice(0, o.maxLength).trim();
  return s || o.fallback || "file";
}

/**
 * 复制文本到剪贴板:优先 navigator.clipboard,失败回退隐藏 textarea + execCommand。
 * notify 参数可选(如 toast),用于沿用页面“已复制/复制失败”提示。
 * @returns {Promise<boolean>}
 */
export async function copyText(text, notify) {
  const say = typeof notify === "function" ? notify : () => {};
  const t = String(text === undefined || text === null ? "" : text);
  try {
    await navigator.clipboard.writeText(t);
    say("已复制");
    return true;
  } catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      say(ok ? "已复制" : "复制失败,请手动选择");
      return ok;
    } catch (e2) {
      say("复制失败,请手动选择");
      return false;
    }
  }
}

/** 通过临时 <a download> 下载 Blob;URL 延迟回收。失败时抛出。 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  try {
    document.body.appendChild(a);
    a.click();
  } catch (e) {
    try { URL.revokeObjectURL(url); } catch (e2) { /* 忽略 */ }
    try { a.remove(); } catch (e2) { /* 忽略 */ }
    throw e;
  }
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* 忽略 */ } a.remove(); }, 800);
}

/** 把文本(UTF-8)下载为文件;mime 缺省 text/plain;charset=utf-8。失败时抛出。 */
export function downloadText(filename, text, mime) {
  const blob = new Blob([String(text === undefined || text === null ? "" : text)], { type: mime || "text/plain;charset=utf-8" });
  downloadBlob(blob, filename);
}
