export const SITE_CODE_LOCATIONS = ['headEnd', 'bodyEnd'];

export const CODE_LOCATION_LABELS = {
  headEnd: 'End of <head>',
  bodyEnd: 'End of <body>',
};

export function codeLocationRecord(value) {
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.html === 'string'
  ) {
    return { html: value.html, needsConsent: value.needsConsent === true };
  }
  return { html: '', needsConsent: false };
}

export function codeLocationStored(html, needsConsent = false) {
  const text = typeof html === 'string' && html.trim() ? html : '';
  if (!text) return undefined;
  return { html: text, needsConsent: needsConsent === true };
}

const ELEMENT =
  /<script\b[\s\S]*?<\/script\s*>|<noscript\b[\s\S]*?<\/noscript\s*>|<!--[\s\S]*?-->/gi;

const GOOGLE_TAG =
  /googletagmanager\.com|google-analytics\.com|\bgtag\s*\(|\bGTM-[A-Z0-9]+|\bgoogle_tag_manager\b/i;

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

const isGoogleTag = (element) => GOOGLE_TAG.test(element);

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

export const hasGoogleTag = (site) =>
  SITE_CODE_LOCATIONS.some((codeLocation) =>
    isGoogleTag(codeLocationRecord(site?.customCode?.[codeLocation]).html),
  );

const bannerOn = (site) => site?.cookieBanner === true;

export function codeLocationValue(site, codeLocation, { editable = false } = {}) {
  if (editable) return '';
  const r = codeLocationRecord(site?.customCode?.[codeLocation]);
  if (!r.needsConsent || !bannerOn(site)) return r.html;
  return splitGoogle(r.html).google;
}

export function consentCode(site) {
  if (!bannerOn(site)) return null;
  const out = {};
  for (const codeLocation of SITE_CODE_LOCATIONS) {
    const r = codeLocationRecord(site?.customCode?.[codeLocation]);
    if (!r.needsConsent) continue;
    const { other } = splitGoogle(r.html);
    if (other) out[codeLocation] = other;
  }
  return Object.keys(out).length ? out : null;
}

export const needsConsentCode = (site) =>
  SITE_CODE_LOCATIONS.some((codeLocation) => {
    const r = codeLocationRecord(site?.customCode?.[codeLocation]);
    return r.html.trim() && (r.needsConsent || isGoogleTag(r.html));
  });

export function customCodeMeta(value) {
  const rec = codeLocationRecord(value);
  const text = rec.html;
  if (!text.trim()) return 'Empty';
  const lines = text.replace(/\n$/, '').split('\n').length;
  const noun = lines === 1 ? 'line' : 'lines';
  let label = 'HTML';
  if (/\bgtag\b|\bG-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/gtag/.test(text))
    label = 'GA4';
  else if (/\bGTM-[A-Z0-9]+/.test(text) || /googletagmanager\.com\/ns/.test(text)) label = 'GTM';
  else if (/\bfbq\b|fbevents/.test(text)) label = 'Meta pixel';
  const base = `${label} · ${lines} ${noun}`;
  return rec.needsConsent ? `${base} · Needs consent` : base;
}
