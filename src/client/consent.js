import { CONSENT_KEY, CONSENT_CODE_ID, CONSENT_SIGNALS } from '../render/consent.js';

let injected = false;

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

export function injectConsentCode(code, doc = document) {
  if (injected || !code) return false;
  injected = true;
  if (code.headEnd) injectHtml(doc.head, code.headEnd, doc);
  if (code.bodyEnd) injectHtml(doc.body, code.bodyEnd, doc);
  return true;
}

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
    // private mode: localStorage can throw, and the banner returns next visit
  }
}

function inEdit(doc) {
  try {
    const href =
      doc.defaultView?.location?.href ?? (typeof location !== 'undefined' ? location.href : '');
    return new URL(href, 'http://ewcms.local').searchParams.has('edit');
  } catch {
    return false;
  }
}

function defaultReload(doc) {
  const loc = doc?.defaultView?.location ?? (typeof location !== 'undefined' ? location : null);
  if (typeof loc?.reload === 'function') loc.reload();
}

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
