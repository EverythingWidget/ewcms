// Cookie banner and consented Custom code: storage, injection, banner remember, check errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

import { customCodeMeta, slotValue, slotRecord, consentCode, hasPageCustomCode } from '../src/render/custom-code.js';
import { checkContent } from '../src/render/validate.js';
import {
  CONSENT_KEY,
  CONSENT_CODE_ID,
  DEFAULT_BANNER_TEXT,
  cookieBannerOn,
  consentMarkup,
} from '../src/render/consent.js';
import { initConsent, injectConsentCode, resetConsent } from '../src/client/consent.js';
const root = dirname(fileURLToPath(import.meta.url)) + '/..';
const read = (f) => readFileSync(join(root, f), 'utf8');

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
  assert.equal(customCodeMeta(GA4), 'GA4 · 8 lines');
  assert.equal(customCodeMeta({ html: GA4, needsConsent: true }), 'GA4 · 8 lines · Needs consent');
  assert.equal(customCodeMeta({ html: GA4 }), 'GA4 · 8 lines');
  assert.equal(customCodeMeta(''), 'Empty');
  assert.equal(slotRecord(GA4).needsConsent, false);
  assert.equal(slotRecord({ html: GA4, needsConsent: true }).needsConsent, true);
});

test('check accepts a leftover string and { html, needsConsent: true }; rejects empty and bad shapes', () => {
  assert.deepEqual(siteOk({ customCode: { head: GA4 } }), []);
  assert.deepEqual(siteOk({ customCode: { head: { html: GA4, needsConsent: true } } }), []);
  assert.ok(siteOk({ customCode: { head: { html: GA4, needsConsent: false } } }).some((m) => /needsConsent must be true/.test(m)));
  assert.ok(siteOk({ customCode: { head: { html: '' , needsConsent: true } } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: { head: { html: GA4, foo: 1 } } }).some((m) => /not a custom-code field/.test(m)));
  const pageOk = (d) =>
    checkContent('pages/about/index.json', { version: 1, kind: 'page', id: 'pg-aaaa', sections: [], ...d });
  assert.deepEqual(pageOk({ customCode: { bodyEnd: { html: '<x></x>', needsConsent: true } } }), []);
});

test('ordinary snippets are prerendered; gated ones go in the JSON blob and not in the HTML', () => {
  const site = {
    customCode: {
      head: '<site-plain></site-plain>',
      bodyEnd: { html: '<site-gated></site-gated>', needsConsent: true },
    },
  };
  const pageDoc = {
    customCode: {
      head: { html: '<page-gated></page-gated>', needsConsent: true },
      bodyEnd: '<page-plain></page-plain>',
    },
  };
  assert.equal(slotValue(site, pageDoc, 'head'), '<site-plain></site-plain>');
  assert.equal(slotValue(site, pageDoc, 'bodyEnd'), '<page-plain></page-plain>');
  assert.deepEqual(consentCode(site, pageDoc), {
    head: '<page-gated></page-gated>',
    bodyEnd: '<site-gated></site-gated>',
  });
  assert.equal(hasPageCustomCode(pageDoc), true);
  assert.equal(slotValue(site, pageDoc, 'head', { editable: true }), '');
});

test('banner off: no banner, no blob, gated snippets never run; ordinary snippets still do', () => {
  const site = {
    name: 'T',
    url: 'https://t.example',
    customCode: {
      head: '<plain></plain>',
      bodyEnd: { html: '<gated></gated>', needsConsent: true },
    },
  };
  assert.equal(cookieBannerOn(site), false);
  assert.equal(slotValue(site, {}, 'head'), '<plain></plain>');
  assert.equal(slotValue(site, {}, 'bodyEnd'), '');
  const html = consentMarkup(site, {}, { editable: false });
  assert.doesNotMatch(html, /id="ewcms-consent"/);
  assert.doesNotMatch(html, new RegExp(CONSENT_CODE_ID));
  assert.match(html, /gated custom code not shipped/);
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ cookieBanner: true, cookieBannerText: 'Choose.' }), []);
  assert.ok(siteOk({ cookieBannerText: '' }).some((m) => /left out when empty/.test(m)));
});

test('banner on, snippet without the box: ordinary head is prerendered and would run even on Decline', () => {
  const site = { cookieBanner: true, customCode: { head: '<plain></plain>' } };
  assert.equal(slotValue(site, {}, 'head'), '<plain></plain>');
  assert.equal(consentCode(site, {}), null);
  const html = consentMarkup(site, {}, { editable: false });
  assert.match(html, /id="ewcms-consent"/);
  assert.doesNotMatch(html, new RegExp(CONSENT_CODE_ID));
  assert.match(html, /Accept/);
  assert.match(html, /Decline/);
  assert.match(html, new RegExp(DEFAULT_BANNER_TEXT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('?edit omits the banner and all Custom code', () => {
  const site = { cookieBanner: true, customCode: { head: '<x></x>' } };
  assert.equal(consentMarkup(site, {}, { editable: true }), '');
  assert.equal(slotValue(site, {}, 'head', { editable: true }), '');
});

test('Accept writes ewcms:consent=accept and injects gated head / bodyEnd once; Decline never injects', () => {
  const code = { head: '<meta name="gated" content="1">', bodyEnd: '<div id="gated-end"></div>' };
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

test('the editor shows Needs consent, the warning when the banner is off, and no picker search', () => {
  const slots = read('src/editor/svelte/CustomCodeSlots.svelte');
  assert.match(slots, /Needs consent/);
  assert.match(slots, /Cookie banner is off, so this snippet will never run/);
  assert.match(slots, /needsDraft = record\(slot\)\.needsConsent/);
  assert.match(slots, /function openSlot/);
  const codeEd = read('src/editor/svelte/CodeEditor.svelte');
  assert.match(codeEd, /if \(v === initial\) return/);
  const site = read('src/editor/svelte/SiteSettingsPanel.svelte');
  assert.match(site, /title="Cookie banner"/);
  const modal = read('src/editor/svelte/WidgetsModal.svelte');
  assert.doesNotMatch(modal, /widgets-search/);
  assert.doesNotMatch(modal, /Search widgets/);
  assert.match(modal, /ArrowRight/);
  const layout = read('src/editor/svelte/WidgetLayout.svelte');
  assert.match(layout, /<Popover\b[\s\S]*label="Aspect ratio"/);
  assert.doesNotMatch(layout, /tip=\{false\}/);
});
