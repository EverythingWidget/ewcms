/**
 * Custom code: site-wide and per-page HTML/JS (GA4, GTM, a pixel, a booking widget), pasted
 * as written. Site (`content/site.json`) and page (`index.json`) use the same slots:
 * `customCode` { head, bodyEnd }. A slot is a string, or `{ html, needsConsent: true }`
 * when it should wait for the cookie banner Accept (src/render/consent.js). Values are
 * inserted raw (not through esc() or the html tagged template). Ordinary (ungated) snippets
 * are written into the HTML; gated ones go in a JSON blob and run only after Accept.
 * Empty or missing keys emit nothing. In each slot the site's code comes first, then the
 * page's. Omitted entirely when the editor preview is rendered (`editable`). Per-page code
 * marks `<main data-custom-code>` so the client router can do a full load instead of a swap
 * (src/client/router.js).
 */

/** Site and page slots, in document order. */
export const SITE_SLOTS = ['head', 'bodyEnd'];

/** Same slots as the site (Site settings and the page Settings tab show the same two rows). */
export const PAGE_SLOTS = SITE_SLOTS;

/** The row title for a slot, as shown in the editor. */
export const SLOT_LABELS = {
  head: 'End of <head>',
  bodyEnd: 'End of <body>',
};

/**
 * A slot as `{ html, needsConsent }`. A leftover string is `{ html, needsConsent: false }`.
 * Empty or unknown: `{ html: '', needsConsent: false }`.
 */
export function slotRecord(value) {
  if (typeof value === 'string') return { html: value, needsConsent: false };
  if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.html === 'string') {
    return { html: value.html, needsConsent: value.needsConsent === true };
  }
  return { html: '', needsConsent: false };
}

/** The HTML to prerender for one stored slot: ordinary snippets only; gated ones are empty. */
export function slotHtml(value) {
  const r = slotRecord(value);
  return r.needsConsent ? '' : r.html;
}

/** Non-empty ordinary (ungated) snippets of `site` then `page` for one slot. Empty when `editable`. */
export function slotValue(site, page, slot, { editable = false } = {}) {
  if (editable) return '';
  const parts = [site?.customCode?.[slot], page?.customCode?.[slot]].map(slotHtml);
  return parts.filter(Boolean).join('');
}

/** Gated snippets of `site` then `page`, only the slots that have some, or null when none. */
export function consentCode(site, page) {
  const out = {};
  for (const slot of SITE_SLOTS) {
    const parts = [site?.customCode?.[slot], page?.customCode?.[slot]]
      .map(slotRecord)
      .filter((r) => r.needsConsent && r.html)
      .map((r) => r.html);
    if (parts.length) out[slot] = parts.join('');
  }
  return Object.keys(out).length ? out : null;
}

/** True when this page's customCode has any non-empty slot, string or `{ html }` (the flag). */
export function hasPageCustomCode(page) {
  const cc = page?.customCode;
  if (!cc || typeof cc !== 'object') return false;
  return PAGE_SLOTS.some((k) => slotRecord(cc[k]).html);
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
  const rec = slotRecord(value);
  const text = rec.html;
  if (!text.trim()) return 'Empty';
  const lines = text.replace(/\n$/, '').split('\n').length;
  const noun = lines === 1 ? 'line' : 'lines';
  let label = 'HTML';
  if (/\bgtag\b|\bG-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/gtag/.test(text))
    label = 'GA4';
  else if (/\bGTM-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/ns/.test(text))
    label = 'GTM';
  else if (/\bfbq\b|fbevents/.test(text)) label = 'Meta pixel';
  const base = `${label} · ${lines} ${noun}`;
  return rec.needsConsent ? `${base} · Needs consent` : base;
}
