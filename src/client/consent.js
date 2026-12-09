/**
 * Cookie banner and consented Custom code on the published site. No-ops when
 * the page has no banner (cookieBanner off, or the editor preview). Accept
 * writes localStorage `ewcms:consent=accept`, grants Google Consent Mode and injects
 * gated snippets once; Decline writes `decline`, denies Consent Mode and never injects. A later visit with accept injects
 * immediately, with no banner. "Cookie settings" in the footer (when the banner
 * is on) reopens it so the visitor can change their choice. Declining after an
 * earlier Accept reloads the page so already-injected snippets stop; a first
 * Decline does not. Nothing reloads in `?edit`.
 *
 * insertAdjacentHTML does not run <script> tags, so injection rebuilds them.
 */
import { CONSENT_KEY, CONSENT_CODE_ID, CONSENT_SIGNALS } from '../render/consent.js';

let injected = false;

/** Read the gated snippets blob ({ headEnd, bodyEnd }), or null. */
export function consentCodeFrom(doc = document) {
  const el = doc.getElementById(CONSENT_CODE_ID);
  if (!el) return null;
  try {
    const data = JSON.parse(el.textContent || '');
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/** Inject gated HTML so <script> tags run (once per page load). */
export function injectConsentCode(code, doc = document) {
  if (injected || !code) return false;
  injected = true;
  if (code.headEnd) injectHtml(doc.head, code.headEnd, doc);
  if (code.bodyEnd) injectHtml(doc.body, code.bodyEnd, doc);
  return true;
}

/** For tests: allow another inject after a fresh document. */
export function resetConsent() {
  injected = false;
}

function injectHtml(parent, html, doc) {
  const tpl = doc.createElement('template');
  tpl.innerHTML = html;
  const scripts = [...tpl.content.querySelectorAll('script')];
  for (const old of scripts) {
    const neu = doc.createElement('script');
    for (const a of old.attributes) neu.setAttribute(a.name, a.value);
    neu.textContent = old.textContent;
    old.replaceWith(neu);
  }
  parent.appendChild(tpl.content);
}

/**
 * Google Consent Mode: tell the Google tags the visitor's choice (`gtag` is set by the inline
 * defaults script in the head, src/render/consent.js; a site without a Google tag has none).
 */
export function updateGoogleConsent(choice, win = typeof window !== 'undefined' ? window : null) {
  if (typeof win?.gtag !== 'function') return false;
  const value = choice === 'accept' ? 'granted' : 'denied';
  win.gtag('consent', 'update', Object.fromEntries(CONSENT_SIGNALS.map((k) => [k, value])));
  return true;
}

function choiceOf(store = localStorage) {
  try {
    const v = store.getItem(CONSENT_KEY);
    return v === 'accept' || v === 'decline' ? v : '';
  } catch {
    return '';
  }
}

function writeChoice(value, store = localStorage) {
  try {
    store.setItem(CONSENT_KEY, value);
  } catch {
    /* private mode: the banner may return next visit */
  }
}

/** The editor is any page with ?edit; never reload that view. */
function inEdit(doc) {
  try {
    const href = doc.defaultView?.location?.href ?? (typeof location !== 'undefined' ? location.href : '');
    return new URL(href, 'http://ewcms.local').searchParams.has('edit');
  } catch {
    return false;
  }
}

function defaultReload(doc) {
  const loc = doc?.defaultView?.location ?? (typeof location !== 'undefined' ? location : null);
  if (typeof loc?.reload === 'function') loc.reload();
}

/**
 * Show or hide the banner and inject gated code when the visitor has already
 * accepted. Call once on load. `store` and `reload` are overridable in tests.
 */
export function initConsent({ doc = document, store = localStorage, reload } = {}) {
  const bar = doc.getElementById('ewcms-consent');
  if (!bar) return { choice: choiceOf(store), injected: false };

  const choice = choiceOf(store);
  const code = consentCodeFrom(doc);
  const go = () => (reload ?? defaultReload)(doc);

  const hide = () => {
    bar.hidden = true;
  };
  const show = () => {
    bar.hidden = false;
  };

  if (choice === 'accept') {
    hide();
    injectConsentCode(code, doc);
  } else if (choice === 'decline') {
    hide();
  } else {
    show();
  }

  // document: the footer Cookie settings button sits outside the banner
  doc.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-consent-settings]')) {
      show();
      return;
    }
    const btn = e.target.closest?.('[data-consent]');
    const next = btn?.getAttribute('data-consent');
    if (next !== 'accept' && next !== 'decline') return;
    const prev = choiceOf(store);
    writeChoice(next, store);
    updateGoogleConsent(next, doc.defaultView);
    hide();
    if (next === 'accept') injectConsentCode(code, doc);
    else if (next === 'decline' && prev === 'accept' && !inEdit(doc)) go();
  });
  return { choice, injected: choice === 'accept' };
}
