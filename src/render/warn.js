/** Warn once per message (templates render every page, and again on every dev request). */
const warned = new Set();
export function warnOnce(msg, tag = 'images') {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`[${tag}] ${msg}`);
}
