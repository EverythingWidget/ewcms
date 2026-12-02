/**
 * Custom code: site-wide HTML/JS (GA4, GTM, a pixel, a booking widget), pasted as written.
 * Site (`content/site.json`) uses `customCode` { headEnd, bodyEnd }. Each slot is
 * `{ html, needsConsent }` (`needsConsent: true` waits for the cookie banner Accept;
 * src/render/consent.js). Values are inserted raw (not through esc() or the html tagged
 * template). Ordinary (ungated) snippets are written into the HTML; gated ones go in a
 * JSON blob and run only after Accept. Empty or missing keys emit nothing. Omitted
 * entirely when the editor preview is rendered (`editable`). Custom code is site-wide
 * only: a page has no customCode key.
 */

/** Site slots, in document order. */
export const SITE_SLOTS = ['headEnd', 'bodyEnd'];

/** The row title for a slot, as shown in the editor. */
export const SLOT_LABELS = {
  headEnd: 'End of <head>',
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

/**
 * The value the editor stores for a slot. Empty HTML is omitted (the key is left out).
 * A filled slot is always `{ html, needsConsent }` (never a plain string).
 */
export function slotStored(html, needsConsent = false) {
  const text = typeof html === 'string' && html.trim() ? html : '';
  if (!text) return undefined;
  return { html: text, needsConsent: needsConsent === true };
}

/** The HTML to prerender for one stored slot: ordinary snippets only; gated ones are empty. */
export function slotHtml(value) {
  const r = slotRecord(value);
  return r.needsConsent ? '' : r.html;
}

/** The ordinary (ungated) snippet of `site` for one slot. Empty when `editable`. */
export function slotValue(site, slot, { editable = false } = {}) {
  if (editable) return '';
  return slotHtml(site?.customCode?.[slot]);
}

/** Gated snippets, only the slots that have some, or null when none. */
export function consentCode(site) {
  const out = {};
  for (const slot of SITE_SLOTS) {
    const r = slotRecord(site?.customCode?.[slot]);
    if (r.needsConsent && r.html) out[slot] = r.html;
  }
  return Object.keys(out).length ? out : null;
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
