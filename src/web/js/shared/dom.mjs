/*
 * Cairn Measure · 共享 DOM 小工具(shared/dom.mjs)
 * ------------------------------------------------
 * 仅在函数被调用时访问 document,Node 直接 import 安全。
 */

/** 创建元素并设置 className / textContent(undefined/null 文本不写入)。 */
export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
