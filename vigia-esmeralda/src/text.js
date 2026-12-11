export const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[char]);
export const normalize = (text) => text.toLowerCase();
