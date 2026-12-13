/**
 * Custom code: site-wide HTML/JS (GA4, GTM, a pixel, a booking widget), pasted as written.
 * Site (`content/site.json`) uses `customCode` { headEnd, bodyEnd }. Each slot is
 * `{ html, needsConsent }`. Values are inserted raw (not through esc() or the html tagged
 * template). Empty or missing keys emit nothing. Omitted entirely when the editor preview is
 * rendered (`editable`). Custom code is site-wide only: a page has no customCode key.
 *
 * With the cookie banner on (src/render/consent.js), a slot marked `needsConsent` is split into
 * its elements: Google tags (gtag.js, Tag Manager) are written into the HTML like any snippet and
 * run under Consent Mode (denied until Accept); every other element goes in a JSON blob and runs
 * only after Accept. With the banner off, every snippet is written into the HTML as it is.
 */

/** Site slots, in document order. */
export const SITE_SLOTS = ['headEnd', 'bodyEnd'];

/** The row title for a slot, as shown in the editor. */
export const SLOT_LABELS = {
  headEnd: 'End of <head>',
  bodyEnd: 'End of <body>',
};

/**
 * A slot as `{ html, needsConsent }`. A leftover string or unknown value is empty
 * (check rejects a leftover string; this does not treat it as HTML).
 */
export function slotRecord(value) {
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

// A slot's elements: a script, a noscript, a comment, or the markup between them.
const ELEMENT = /<script\b[\s\S]*?<\/script\s*>|<noscript\b[\s\S]*?<\/noscript\s*>|<!--[\s\S]*?-->/gi;

// Google's own tags: gtag.js and Tag Manager (loaded from, or calling, Google).
const GOOGLE_TAG =
  /googletagmanager\.com|google-analytics\.com|\bgtag\s*\(|\bGTM-[A-Z0-9]+|\bgoogle_tag_manager\b/i;

/**
 * What is unbalanced in a slot's HTML (the check refuses it): a comment without its end, a
 * script, style or noscript without its closing tag (or an opening tag cut off before its >),
 * or a closing tag with no opening one. Each swallows the markup written after it.
 * Returns the problems, [] when balanced.
 */
export function unbalancedProblems(html) {
  const out = [];
  const re = /<!--|<(script|style|noscript)\b|<\/(script|style|noscript)\s*>/gi;
  let at = 0;
  for (;;) {
    re.lastIndex = at;
    const m = re.exec(html);
    if (!m) break;
    if (m[0] === '<!--') {
      const end = html.indexOf('-->', m.index + 4);
      if (end < 0) {
        out.push('an open comment (<!-- without -->)');
        break;
      }
      at = end + 3;
    } else if (m[2]) {
      out.push(`a closing </${m[2].toLowerCase()}> without its opening tag`);
      at = m.index + m[0].length;
    } else {
      const name = m[1].toLowerCase();
      const gt = html.indexOf('>', m.index);
      if (gt < 0) {
        out.push(`an unfinished <${name} tag (no ">")`);
        break;
      }
      const close = new RegExp(`</${name}\\s*>`, 'i').exec(html.slice(gt + 1));
      if (!close) {
        out.push(`an open <${name}> (no </${name}>)`);
        break;
      }
      at = gt + 1 + close.index + close[0].length;
    }
  }
  return out;
}

/** Is this one element a Google tag (it understands Consent Mode)? */
export const isGoogleTag = (element) => GOOGLE_TAG.test(element);

/**
 * A slot's HTML split into what runs under Consent Mode and the rest: `{ google, other }`.
 * Comments and blank space between elements stay with `google` (they run nothing).
 */
export function splitGoogle(html) {
  const google = [];
  const other = [];
  let at = 0;
  const take = (text, inert) => {
    if (!text.trim()) google.push(text);
    else if (inert || isGoogleTag(text)) google.push(text);
    else other.push(text);
  };
  for (const m of html.matchAll(ELEMENT)) {
    take(html.slice(at, m.index), false);
    take(m[0], m[0].startsWith('<!--'));
    at = m.index + m[0].length;
  }
  take(html.slice(at), false);
  return { google: google.join(''), other: other.join('').trim() };
}

/** Does the site have a Google tag in any Custom code slot (a flag or not)? */
export const hasGoogleTag = (site) =>
  SITE_SLOTS.some((slot) => isGoogleTag(slotRecord(site?.customCode?.[slot]).html));

const bannerOn = (site) => site?.cookieBanner === true;

/**
 * The HTML to write into the page for one slot of `site`. Empty when `editable`. Banner off:
 * everything as written. Banner on: a slot marked Needs consent keeps only its Google tags
 * (they wait on Consent Mode); the rest runs after Accept (consentCode).
 */
export function slotValue(site, slot, { editable = false } = {}) {
  if (editable) return '';
  const r = slotRecord(site?.customCode?.[slot]);
  if (!r.needsConsent || !bannerOn(site)) return r.html;
  return splitGoogle(r.html).google;
}

/** What runs only after Accept (banner on): the other elements of Needs consent slots, or null. */
export function consentCode(site) {
  if (!bannerOn(site)) return null;
  const out = {};
  for (const slot of SITE_SLOTS) {
    const r = slotRecord(site?.customCode?.[slot]);
    if (!r.needsConsent) continue;
    const { other } = splitGoogle(r.html);
    if (other) out[slot] = other;
  }
  return Object.keys(out).length ? out : null;
}

/** Is any slot filled and either marked Needs consent or holding a Google tag? */
export const needsConsentCode = (site) =>
  SITE_SLOTS.some((slot) => {
    const r = slotRecord(site?.customCode?.[slot]);
    return r.html.trim() && (r.needsConsent || isGoogleTag(r.html));
  });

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
