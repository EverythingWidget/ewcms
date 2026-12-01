/**
 * Custom code: site-wide and per-page HTML/JS (GA4, GTM, a pixel, a booking widget), pasted
 * as written. Site: content/site.json `customCode` { head, bodyStart, bodyEnd }. Page:
 * index.json `customCode` { head, bodyEnd }. Values are inserted raw (not through esc() or
 * the html tagged template). Empty or missing keys emit nothing. In each slot the site's
 * code comes first, then the page's. Omitted entirely when the editor preview is rendered
 * (`editable`). Per-page code marks `<main data-custom-code>` so the client router can do a
 * full load instead of a swap (src/client/router.js).
 */

/** Site slots, in document order. */
export const SITE_SLOTS = ['head', 'bodyStart', 'bodyEnd'];

/** Page slots (no bodyStart: a per-page GTM noscript is rare). */
export const PAGE_SLOTS = ['head', 'bodyEnd'];

/** The row title for a slot, as shown in the editor. */
export const SLOT_LABELS = {
  head: 'End of <head>',
  bodyStart: 'Start of <body>',
  bodyEnd: 'End of <body>',
};

/** Non-empty strings of `site` then `page` for one slot. Empty when `editable` (the preview). */
export function slotValue(site, page, slot, { editable = false } = {}) {
  if (editable) return '';
  const parts = [site?.customCode?.[slot], page?.customCode?.[slot]];
  return parts.filter((s) => typeof s === 'string' && s).join('');
}

/** True when this page's customCode has any non-empty string (the `data-custom-code` flag). */
export function hasPageCustomCode(page) {
  const cc = page?.customCode;
  if (!cc || typeof cc !== 'object') return false;
  return PAGE_SLOTS.some((k) => typeof cc[k] === 'string' && cc[k]);
}

/**
 * The router does a full page load when the current view or the incoming one has per-page
 * custom code (a swap would neither run the incoming page's code nor remove the previous
 * page's). `current` and `incoming` are `<main>` elements, or booleans.
 */
export function mustFullLoad(current, incoming) {
  return hasFlag(current) || hasFlag(incoming);
}

function hasFlag(v) {
  if (!v) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v.hasAttribute === 'function') return v.hasAttribute('data-custom-code');
  return false;
}

/**
 * The one-line state hint on a Custom code row: always present, so empty and filled stay
 * the same height. Empty: "Empty". Filled: a short label and a line count
 * (`GA4 · 8 lines`, `GTM · 12 lines`, `Meta pixel · 11 lines`, else `HTML · N lines`).
 */
export function customCodeMeta(value) {
  const text = typeof value === 'string' ? value : '';
  if (!text.trim()) return 'Empty';
  const lines = text.replace(/\n$/, '').split('\n').length;
  const noun = lines === 1 ? 'line' : 'lines';
  let label = 'HTML';
  if (/\bgtag\b|\bG-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/gtag/.test(text))
    label = 'GA4';
  else if (/\bGTM-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/ns/.test(text)) label = 'GTM';
  else if (/\bfbq\b|fbevents/.test(text)) label = 'Meta pixel';
  return `${label} · ${lines} ${noun}`;
}
