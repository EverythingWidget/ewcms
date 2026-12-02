// Cookie banner and consented Custom code: storage, injection, banner remember, check errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

import { customCodeMeta, slotValue, slotRecord, consentCode, slotStored } from '../src/render/custom-code.js';
import { checkContent } from '../src/render/validate.js';
import {
  CONSENT_KEY,
  CONSENT_CODE_ID,
  DEFAULT_BANNER_TEXT,
  cookieBannerOn,
  consentMarkup,
} from '../src/render/consent.js';
import { initConsent, injectConsentCode, resetConsent } from '../src/client/consent.js';
const GA4 = `<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXX');
</script>
`;

function storage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    get map() {
      return map;
    },
  };
}

function page(html) {
  const { document } = parseHTML(`<!doctype html><html><head></head><body>${html}</body></html>`);
  return document;
}

function siteOk(site) {
  return checkContent('site.json', { version: 1, name: 'T', url: 'https://t.example', ...site });
}

test('customCodeMeta appends · Needs consent for a gated slot', () => {
  assert.equal(customCodeMeta(slotStored(GA4)), 'GA4 · 8 lines');
  assert.equal(customCodeMeta({ html: GA4, needsConsent: true }), 'GA4 · 8 lines · Needs consent');
  assert.equal(customCodeMeta({ html: GA4 }), 'GA4 · 8 lines');
  assert.equal(customCodeMeta(''), 'Empty');
  assert.equal(slotRecord({ html: GA4, needsConsent: true }).needsConsent, true);
  // a leftover string is not treated as HTML
  assert.equal(slotRecord(GA4).html, '');
  assert.equal(customCodeMeta(GA4), 'Empty');
});

test('check accepts { html, needsConsent } on headEnd / bodyEnd; rejects strings, empties and extra fields', () => {
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored(GA4) } }), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored(GA4, true) } }), []);
  assert.ok(siteOk({ customCode: { headEnd: GA4 } }).some((m) => /must be \{ html, needsConsent \}, not a string/.test(m)));
  assert.ok(siteOk({ customCode: { headEnd: { html: '' , needsConsent: true } } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: { headEnd: { html: GA4, foo: 1, needsConsent: false } } }).some((m) => /not a custom-code field/.test(m)));
});

test('ordinary snippets are prerendered; gated ones go in the JSON blob and not in the HTML', () => {
  const site = {
    customCode: {
      headEnd: slotStored('<site-plain></site-plain>'),
      bodyEnd: slotStored('<site-gated></site-gated>', true),
    },
  };
  assert.equal(slotValue(site, 'headEnd'), '<site-plain></site-plain>');
  assert.equal(slotValue(site, 'bodyEnd'), '');
  assert.deepEqual(consentCode(site), { bodyEnd: '<site-gated></site-gated>' });
  assert.equal(slotValue(site, 'headEnd', { editable: true }), '');
});

test('banner off: no banner, no blob, gated snippets never run; ordinary snippets still do', () => {
  const site = {
    name: 'T',
    url: 'https://t.example',
    customCode: {
      headEnd: slotStored('<plain></plain>'),
      bodyEnd: slotStored('<gated></gated>', true),
    },
  };
  assert.equal(cookieBannerOn(site), false);
  assert.equal(slotValue(site, 'headEnd'), '<plain></plain>');
  assert.equal(slotValue(site, 'bodyEnd'), '');
  const html = consentMarkup(site, { editable: false });
  assert.doesNotMatch(html, /id="ewcms-consent"/);
  assert.doesNotMatch(html, new RegExp(CONSENT_CODE_ID));
  assert.match(html, /gated custom code not shipped/);
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ cookieBanner: true, cookieBannerText: 'Choose.' }), []);
  assert.ok(siteOk({ cookieBannerText: '' }).some((m) => /left out when empty/.test(m)));
});

test('banner on, snippet without the box: ordinary head is prerendered and would run even on Decline', () => {
  const site = { cookieBanner: true, customCode: { headEnd: slotStored('<plain></plain>') } };
  assert.equal(slotValue(site, 'headEnd'), '<plain></plain>');
  assert.equal(consentCode(site), null);
  const html = consentMarkup(site, { editable: false });
  assert.match(html, /id="ewcms-consent"/);
  assert.doesNotMatch(html, new RegExp(CONSENT_CODE_ID));
  assert.match(html, /Accept/);
  assert.match(html, /Decline/);
  assert.match(html, new RegExp(DEFAULT_BANNER_TEXT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('?edit omits the banner and all Custom code', () => {
  const site = { cookieBanner: true, customCode: { headEnd: slotStored('<x></x>') } };
  assert.equal(consentMarkup(site, { editable: true }), '');
  assert.equal(slotValue(site, 'headEnd', { editable: true }), '');
});

test('Accept writes ewcms:consent=accept and injects gated head / bodyEnd once; Decline never injects', () => {
  const code = { headEnd: '<meta name="gated" content="1">', bodyEnd: '<div id="gated-end"></div>' };
  const blob = `<script type="application/json" id="${CONSENT_CODE_ID}">${JSON.stringify(code)}</script>`;
  const bar = `<div class="consent" id="ewcms-consent" hidden>
    <button type="button" data-consent="accept">Accept</button>
    <button type="button" data-consent="decline">Decline</button>
  </div>`;

  const first = page(blob + bar);
  const store = storage();
  resetConsent();
  const start = initConsent({ doc: first, store });
  assert.equal(start.choice, '');
  assert.equal(start.injected, false);
  assert.equal(first.getElementById('ewcms-consent').hidden, false);
  first.querySelector('[data-consent="accept"]').dispatchEvent(new first.defaultView.Event('click', { bubbles: true }));
  assert.equal(store.getItem(CONSENT_KEY), 'accept');
  assert.ok(first.querySelector('meta[name="gated"]'));
  assert.ok(first.getElementById('gated-end'));
  assert.equal(first.getElementById('ewcms-consent').hidden, true);
  // once
  const before = first.querySelectorAll('meta[name="gated"]').length;
  injectConsentCode(code, first);
  assert.equal(first.querySelectorAll('meta[name="gated"]').length, before);

  const later = page(blob + bar);
  const store2 = storage();
  store2.setItem(CONSENT_KEY, 'accept');
  resetConsent();
  const again = initConsent({ doc: later, store: store2 });
  assert.equal(again.choice, 'accept');
  assert.equal(again.injected, true);
  assert.equal(later.getElementById('ewcms-consent').hidden, true);
  assert.ok(later.querySelector('meta[name="gated"]'));

  const declined = page(blob + bar);
  const store3 = storage();
  store3.setItem(CONSENT_KEY, 'decline');
  resetConsent();
  const no = initConsent({ doc: declined, store: store3 });
  assert.equal(no.choice, 'decline');
  assert.equal(no.injected, false);
  assert.equal(declined.getElementById('ewcms-consent').hidden, true);
  assert.equal(declined.querySelector('meta[name="gated"]'), null);

  const firstDecline = page(blob + bar);
  const store4 = storage();
  resetConsent();
  initConsent({ doc: firstDecline, store: store4 });
  firstDecline.querySelector('[data-consent="decline"]').dispatchEvent(
    new firstDecline.defaultView.Event('click', { bubbles: true }),
  );
  assert.equal(store4.getItem(CONSENT_KEY), 'decline');
  assert.equal(firstDecline.querySelector('meta[name="gated"]'), null);
});

test('Cookie settings in the footer reopens the banner so the visitor can change their choice', () => {
  const code = { headEnd: '<meta name="gated" content="1">' };
  const blob = `<script type="application/json" id="${CONSENT_CODE_ID}">${JSON.stringify(code)}</script>`;
  const bar = `<div class="consent" id="ewcms-consent" hidden>
    <button type="button" data-consent="accept">Accept</button>
    <button type="button" data-consent="decline">Decline</button>
  </div>`;
  const foot = `<footer class="site-footer"><p class="site-footer__consent"><button type="button" class="site-footer__cookies" data-consent-settings>Cookie settings</button></p></footer>`;
  const doc = page(blob + bar + foot);
  const store = storage();
  resetConsent();
  initConsent({ doc, store });
  assert.equal(doc.getElementById('ewcms-consent').hidden, false);
  assert.ok(doc.querySelector('[data-consent-settings]'));
  doc.querySelector('[data-consent="decline"]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  assert.equal(store.getItem(CONSENT_KEY), 'decline');
  assert.equal(doc.getElementById('ewcms-consent').hidden, true);
  assert.equal(doc.querySelector('meta[name="gated"]'), null);
  doc.querySelector('[data-consent-settings]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  assert.equal(doc.getElementById('ewcms-consent').hidden, false);
  doc.querySelector('[data-consent="accept"]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  assert.equal(store.getItem(CONSENT_KEY), 'accept');
  assert.ok(doc.querySelector('meta[name="gated"]'));
  assert.equal(doc.getElementById('ewcms-consent').hidden, true);
});

test('Decline after Accept reloads; a first Decline does not', () => {
  const code = { headEnd: '<meta name="gated" content="1">' };
  const blob = `<script type="application/json" id="${CONSENT_CODE_ID}">${JSON.stringify(code)}</script>`;
  const bar = `<div class="consent" id="ewcms-consent" hidden>
    <button type="button" data-consent="accept">Accept</button>
    <button type="button" data-consent="decline">Decline</button>
  </div>`;
  const foot = `<footer class="site-footer"><p class="site-footer__consent"><button type="button" class="site-footer__cookies" data-consent-settings>Cookie settings</button></p></footer>`;

  const first = page(blob + bar + foot);
  const store = storage();
  let reloads = 0;
  const reload = () => {
    reloads += 1;
  };
  resetConsent();
  initConsent({ doc: first, store, reload });
  first.querySelector('[data-consent="decline"]').dispatchEvent(
    new first.defaultView.Event('click', { bubbles: true }),
  );
  assert.equal(store.getItem(CONSENT_KEY), 'decline');
  assert.equal(reloads, 0);
  assert.equal(first.querySelector('meta[name="gated"]'), null);

  const doc = page(blob + bar + foot);
  const store2 = storage();
  reloads = 0;
  resetConsent();
  initConsent({ doc, store: store2, reload });
  doc.querySelector('[data-consent="accept"]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  assert.equal(store2.getItem(CONSENT_KEY), 'accept');
  assert.ok(doc.querySelector('meta[name="gated"]'));
  assert.equal(reloads, 0);
  doc.querySelector('[data-consent-settings]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  doc.querySelector('[data-consent="decline"]').dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  assert.equal(store2.getItem(CONSENT_KEY), 'decline');
  assert.equal(reloads, 1);
});

test('a Dutch site uses Dutch banner labels and Cookie settings; cookieBannerText still overrides', () => {
  const nl = { site: { cookieBanner: true, lang: 'nl' } };
  const html = consentMarkup(nl, { editable: false });
  assert.match(html, />Accepteren</);
  assert.match(html, />Weigeren</);
  assert.match(html, /We gebruiken cookies voor optionele tools/);
  assert.doesNotMatch(html, />Accept</);
  const override = consentMarkup(
    { site: { cookieBanner: true, lang: 'nl', cookieBannerText: 'Kies zelf.' } },
    { editable: false },
  );
  assert.match(override, />Kies zelf\.</);
  assert.match(override, />Accepteren</);
});
