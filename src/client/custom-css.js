export const CUSTOM_CSS_STYLE_ID = 'ew-custom-css';

export function applyCustomCss(doc, css) {
  if (!doc?.head) return;
  let el = doc.getElementById(CUSTOM_CSS_STYLE_ID);
  if (!el) {
    el = doc.createElement('style');
    el.id = CUSTOM_CSS_STYLE_ID;
  }
  el.textContent = typeof css === 'string' ? css : '';
  doc.head.append(el);
}
