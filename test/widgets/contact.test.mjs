import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../src/worker/contact/index.js';
import { formTarget, form } from '../../src/widgets/form/index.js';
import { newWidget } from '../../src/render/layout/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { contactForms } from '../../src/client/modules/form.js';
import fs from 'node:fs';
import { parseHTML } from 'linkedom';
import { renderOldForms } from '../fixtures/contact-form-old.mjs';

function createEmailMock({ shouldFail = false } = {}) {
  const sent = [];
  return {
    sent,
    binding: {
      async send(payload) {
        sent.push(payload);
        if (shouldFail) throw new Error('SMTP transport unavailable');
        return { messageId: 'msg-test-1' };
      },
    },
  };
}

const ENV = {
  CONTACT_TO: 'me@example.com',
  FROM_EMAIL: 'Site <site@example.com>',
};

function post(fields, { json = true } = {}) {
  const body =
    fields instanceof URLSearchParams || fields instanceof FormData
      ? fields
      : new URLSearchParams({
          _page: '/about/',
          _t: String(Date.now() - 10_000),
          website: '',
          ...fields,
        });
  return new Request('https://example.com/api/contact', {
    method: 'POST',
    headers: json ? { accept: 'application/json' } : { accept: 'text/html' },
    body,
  });
}
const valid = { name: 'Ann', email: 'ann@example.com', message: 'Hello there' };

async function submit(fields, { json = true, env = {}, email } = {}) {
  const mail = email || createEmailMock();
  const res = await worker.fetch(post(fields, { json }), {
    EMAIL: mail.binding,
    ...ENV,
    ...env,
  });
  return { res, sent: mail.sent };
}

test('a valid message is emailed through the worker, replies go to the sender', async () => {
  const { res, sent } = await submit({ ...valid, subject: 'Shoot\r\nBcc: x' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: true, message: 'Message sent.' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].from, 'Site <site@example.com>');
  assert.equal(sent[0].to, 'me@example.com');
  assert.equal(sent[0].replyTo, 'ann@example.com');
  assert.equal(sent[0].subject, 'Shoot Bcc: x');
  assert.match(sent[0].text, /name: Ann/);
  assert.match(sent[0].text, /message: Hello there/);
  assert.doesNotMatch(sent[0].text, /_t|website|_page:/);
});

test('an invalid email or an empty message: 400, nothing sent', async () => {
  let { res } = await submit({ ...valid, email: 'ann@' });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).success, false);
  ({ res } = await submit({ email: 'ann@example.com', message: '  ' }));
  assert.equal(res.status, 400);
  const last = await submit({ ...valid, message: 'x'.repeat(5001) });
  assert.equal(last.res.status, 400);
  assert.equal(last.sent.length, 0);
});

test('spam: the trap field, or sent too fast: "sent", nothing sent', async () => {
  let { res } = await submit({ ...valid, website: 'http://spam' });
  assert.equal((await res.json()).success, true);
  let next = await submit({ ...valid, _t: String(Date.now() - 1000) });
  assert.equal((await next.res.json()).success, true);
  assert.equal(next.sent.length, 0);
  next = await submit({ ...valid, _t: '' });
  assert.equal((await next.res.json()).success, true);
  assert.equal(next.sent.length, 1);
});

test('missing recipient: 400, nothing sent', async () => {
  const email = createEmailMock();
  const res = await worker.fetch(post(valid), { EMAIL: email.binding });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).success, false);
  assert.equal(email.sent.length, 0);
});

test('email send fails: 500', async () => {
  const email = createEmailMock({ shouldFail: true });
  const { res } = await submit(valid, { email });
  assert.equal(res.status, 500);
  assert.equal((await res.json()).success, false);
});

test('without JavaScript: a safe thank-you path redirects; an unsafe one does not', async () => {
  let { res } = await submit(
    { ...valid, _thankYouPage: '/thanks/', _page: '//evil.example' },
    { json: false },
  );
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/thanks/');
  ({ res } = await submit({ ...valid, email: 'x' }, { json: false }));
  assert.equal(res.status, 400);
  ({ res } = await submit({ ...valid, _thankYouPage: '//evil.example/' }, { json: false }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('location'), null);
});

test('Turnstile: checked when its secret is set', async () => {
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('turnstile'))
      return Response.json({ success: init.body.get('response') === 'good' });
    return saved(url, init);
  };
  try {
    const env = { TURNSTILE_SECRET_KEY: 'secret' };
    let { res, sent } = await submit({ ...valid, 'cf-turnstile-response': 'bad' }, { env });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).success, false);
    ({ res, sent } = await submit({ ...valid, 'cf-turnstile-response': 'good' }, { env }));
    assert.equal((await res.json()).success, true);
    assert.equal(sent.length, 1);
  } finally {
    globalThis.fetch = saved;
  }
});

test('the widget: where it sends, its form, its validation', () => {
  const s = newWidget('form', new Set());
  const site = { email: 'hi@example.com' };
  assert.deepEqual(formTarget(site, s), { mode: 'function', action: '/api/contact' });
  assert.deepEqual(
    formTarget({ ...site, forms: { target: 'endpoint', endpoint: 'https://f.io/x' } }, s),
    {
      mode: 'endpoint',
      action: 'https://f.io/x',
    },
  );
  assert.equal(formTarget({ ...site, forms: { target: 'endpoint' } }, s).mode, 'email');
  assert.equal(formTarget(site, { config: { target: 'email' } }).action, 'mailto:hi@example.com');

  const widget = { id: 'wdg-2', ed: () => '' };
  const html = form.render(s, { site, route: { path: '/about/' } }, widget);
  assert.match(html, /<form class="cform" id="contact-wdg-2" method="post" action="\/api\/contact"/);
  assert.match(
    html,
    /<input type="email" id="contact-wdg-2-email" name="email" class="cform__input" required/,
  );
  assert.match(html, /autocomplete="email"/);
  assert.match(html, /<textarea id="contact-wdg-2-message"[^>]*required/);
  assert.match(html, /<label class="cform__label" for="contact-wdg-2-name">/);
  assert.match(html, /name="website" tabindex="-1"/);
  assert.match(html, /name="_page" value="\/about\/"/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.doesNotMatch(html, /cf-turnstile/);
  const withKey = form.render(
    s,
    { site: { ...site, forms: { turnstileSiteKey: 'k' } }, route: {} },
    widget,
  );
  assert.match(withKey, /<div class="cf-turnstile" data-sitekey="k">/);

  const layout = { base: { col: 1, span: 24, row: 1 } };
  const page = (fields) => ({
    version: 1,
    kind: 'page',
    id: 'pag-t034',

    sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'form', fields, layout }] }],
  });
  assert.deepEqual(checkContent('pages/pag-contact.json', page(s.fields)), []);
  assert.deepEqual(
    checkContent(
      'pages/pag-contact.json',
      page([
        { name: 'Email', type: 'email' },
        { name: 'topic', type: 'select', options: '' },
        { name: 'topic', type: 'fax', required: 'yes' },
      ]),
    ),
    [
      'section 1, widget 1 (Contact form): field 1: "name" must be lowercase letters, digits, - or _ (e.g. "phone")',
      'section 1, widget 1 (Contact form): field 2: a "select" (Dropdown) field needs "options" (comma-separated)',
      'section 1, widget 1 (Contact form): field 3: another field is called "topic"',
      'section 1, widget 1 (Contact form): field 3: "type" "fax" is not a field type: use one of text, email, tel, textarea, select, date, number, checkbox, checkbox-group, radio, file',
      'section 1, widget 1 (Contact form): field 3: "required" must be true or false',
      'section 1, widget 1 (Contact form): needs a field named "email" of type email: replies go there',
    ],
  );
  assert.deepEqual(
    checkContent('site.json', {
      version: 1,
      name: 'x',
      url: 'https://example.com',
      forms: { target: 'fax', endpoint: 'http://x' },
    }),
    [
      'forms: "target" must be "function", "endpoint" or "email"',
      'forms: "endpoint" must be an https:// URL',
    ],
  );
});

const CONSENT = 'Consent line (placeholder: the site’s own wording)';
const newFields = [
  { name: 'email', type: 'email', label: 'Email', required: true },
  { name: 'day', type: 'date', label: 'Day', placeholder: 'ignored', required: true },
  { name: 'guests', type: 'number', label: 'Guests', placeholder: '2' },
  { name: 'size', type: 'radio', label: 'Size', options: 'Small, Large', required: true },
  { name: 'consent', type: 'checkbox', label: CONSENT, required: true },
];
const formPage = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-t161',
  sections: [
    {
      id: 'sec-aaaa',
      widgets: [
        { id: 'wdg-aaaa', type: 'form', layout: { base: { col: 1, span: 24, row: 1 } }, ...widget },
      ],
    },
  ],
});
const W = 'section 1, widget 1 (Contact form): ';
const renderForm = (s, site = { email: 'hi@example.com' }) =>
  form.render(
    { ...newWidget('form', new Set()), ...s },
    { site, route: { path: '/book/' }, routes: [{ path: '/thanks/', pid: 'pag-thks' }] },
    { id: 'wdg-161', ed: () => '' },
  );

test('old forms render exactly as before #161', () => {
  const before = JSON.parse(
    fs.readFileSync(new URL('../fixtures/contact-form-old.json', import.meta.url), 'utf8'),
  );
  const now = renderOldForms();
  assert.deepEqual(Object.keys(now), Object.keys(before));
  for (const k of Object.keys(before)) assert.equal(now[k], before[k], k);
});

function parsed(html) {
  const { document } = parseHTML(`<html><body>${html}</body></html>`);
  const el = (sel) => document.querySelector(sel);
  const attrs = (sel) =>
    Object.fromEntries([...el(sel).attributes].map((a) => [a.name, a.value]));
  const text = (sel) => el(sel).textContent.trim();
  return { el, attrs, text, all: (sel) => [...document.querySelectorAll(sel)] };
}

test('date, number, checkbox and radio fields render their inputs with label and required mark', () => {
  const page = parsed(renderForm({ fields: newFields }));
  const day = page.attrs('[name="day"]');
  assert.equal(day.type, 'date');
  assert.ok('required' in day);
  assert.ok(!('placeholder' in day), 'a date has no placeholder');
  assert.equal(page.text('label[for="contact-wdg-161-day"]'), 'Day *');

  const guests = page.attrs('[name="guests"]');
  assert.equal(guests.type, 'number');
  assert.equal(guests.placeholder, '2');
  assert.ok(!('required' in guests));
  assert.equal(guests['data-whole-number'], 'Please enter a whole number.');
  assert.equal(page.text('label[for="contact-wdg-161-guests"]'), 'Guests');

  const consent = page.attrs('[name="consent"]');
  assert.equal(consent.type, 'checkbox');
  assert.equal(consent.value, 'yes');
  assert.ok('required' in consent);
  assert.equal(page.text(`label[for="${consent.id}"]`), `${CONSENT} *`);

  const radios = page.all('[name="size"]');
  assert.deepEqual(
    radios.map((r) => [r.getAttribute('type'), r.getAttribute('value'), r.hasAttribute('required')]),
    [
      ['radio', 'Small', true],
      ['radio', 'Large', true],
    ],
  );
  assert.deepEqual(
    radios.map((r) => r.closest('label').textContent.trim()),
    ['Small', 'Large'],
  );
  assert.equal(radios[0].closest('fieldset').querySelector('legend').textContent.trim(), 'Size *');
  assert.equal(page.attrs('[name="_checkboxes"]').value, 'consent');
});

test('the check passes the new field types and a consent line', () => {
  assert.deepEqual(checkContent('pages/pag-t161.json', formPage({ fields: newFields })), []);
});

test('the check names an unknown or missing field type, and a radio without options', () => {
  const problems = checkContent(
    'pages/pag-t161.json',
    formPage({
      fields: [
        { name: 'email', type: 'email' },
        { name: 'file', type: 'upload' },
        { name: 'note' },
        { name: 'size', type: 'radio', options: ' , ' },
      ],
    }),
  );
  const allowed = 'text, email, tel, textarea, select, date, number, checkbox, checkbox-group, radio, file';
  assert.deepEqual(problems, [
    `${W}field 2: "type" "upload" is not a field type: use one of ${allowed}`,
    `${W}field 3: "type" is missing: use one of ${allowed}`,
    `${W}field 4: a "radio" (Radio) field needs "options" (comma-separated)`,
  ]);
});

test('thank-you page: config.thankYouPage puts its path on the form; without it nothing changes', () => {
  const thanks = { config: { thankYouPage: { page: 'pag-thks' } } };
  const fn = parsed(renderForm(thanks));
  assert.equal(fn.attrs('form')['data-thank-you-page'], '/thanks/');
  assert.equal(fn.attrs('[name="_thankYouPage"]').value, '/thanks/');
  const endpoint = parsed(
    renderForm(thanks, {
      email: 'hi@example.com',
      forms: { target: 'endpoint', endpoint: 'https://forms.example.com/x' },
    }),
  );
  assert.equal(endpoint.attrs('form')['data-thank-you-page'], '/thanks/');
  assert.equal(endpoint.el('[name="_thankYouPage"]'), null);
  const mail = parsed(renderForm(thanks, { email: 'hi@example.com', forms: { target: 'email' } }));
  assert.ok(!('data-thank-you-page' in mail.attrs('form')));
  assert.equal(mail.el('[name="_thankYouPage"]'), null);
  const none = parsed(renderForm({}));
  assert.ok(!('data-thank-you-page' in none.attrs('form')));
  assert.equal(none.el('[name="_thankYouPage"]'), null);
  assert.deepEqual(
    checkContent('pages/pag-t161.json', formPage({ fields: newFields, ...thanks })),
    [],
  );
});

test('the check refuses a thank-you page that is not a page, and config.redirect', () => {
  const check = (config) => checkContent('pages/pag-t161.json', formPage({ fields: newFields, config }));
  const want = `${W}"config.thankYouPage" must be a page: { "page": "pag-…" } (the page shown after a good send)`;
  assert.deepEqual(check({ thankYouPage: '/thanks/' }), [want]);
  assert.deepEqual(check({ thankYouPage: { href: 'https://example.com/' } }), [want]);
  const redirect = check({ redirect: { page: 'pag-thks' } });
  assert.equal(redirect.length, 1);
  assert.match(redirect[0], /"config\.redirect" is not a Contact form setting \([^)]*\bthankYouPage\b/);
});

test('a checkbox and a radio reach the email as "yes" and the chosen option', async () => {
  const { sent } = await submit({ ...valid, consent: 'yes', size: 'Large', guests: '3' });
  assert.match(sent[0].text, /consent: yes/);
  assert.match(sent[0].text, /size: Large/);
  assert.match(sent[0].text, /guests: 3/);
});

test('without JavaScript, a good send goes to the thank-you page; a failed one does not', async () => {
  let { res } = await submit({ ...valid, _thankYouPage: '/thanks/' }, { json: false });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/thanks/');
  ({ res } = await submit({ ...valid, _thankYouPage: '//evil.example/' }, { json: false }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('location'), null);
  ({ res } = await submit({ ...valid, email: 'x', _thankYouPage: '/thanks/' }, { json: false }));
  assert.equal(res.status, 400);
  ({ res } = await submit({ ...valid, _thankYouPage: '/thanks/' }));
  assert.equal((await res.json()).success, true);
});

test('without JavaScript, a thank-you page that leaves the site is refused', async () => {
  for (const path of ['/\t/evil.example', '/\t\t/evil.example', '/\t\\evil.example', '/\\evil.example', '/x\n/y', '/x\r/y', '/x\u0000', '/x\u2028']) {
    const label = JSON.stringify(path);
    const { res } = await submit({ ...valid, _thankYouPage: path }, { json: false });
    assert.equal(res.status, 200, label);
    assert.equal(res.headers.get('location'), null, label);
  }
});

test('a ticked checkbox alone is no message: email plus a ticked consent line is refused', async () => {
  let { res, sent } = await submit({ email: 'ann@example.com', consent: 'yes', _checkboxes: 'consent' });
  assert.equal(res.status, 400);
  assert.equal(sent.length, 0);
  ({ res, sent } = await submit({ ...valid, consent: 'yes', _checkboxes: 'consent' }));
  assert.equal((await res.json()).success, true);
  assert.match(sent[0].text, /consent: yes/);
});

/** What a browser has and linkedom lacks: required, a form's action and reset(). */
function browserBits(window) {
  const add = (proto, key, desc) => key in proto || Object.defineProperty(proto, key, desc);
  for (const C of [window.HTMLInputElement, window.HTMLTextAreaElement, window.HTMLSelectElement])
    add(C.prototype, 'required', { get() { return this.hasAttribute('required'); } });
  for (const form of window.document.querySelectorAll('form'))
    Object.assign(form, { action: form.getAttribute('action'), reset() {} });
}

function livePage(s, site, fetchOk = true) {
  const { document, window } = parseHTML(`<html><body><main>${renderForm(s, site)}</main></body></html>`);
  browserBits(window);
  const location = { href: '' };
  const saved = { document: globalThis.document, window: globalThis.window, fetch: globalThis.fetch };
  globalThis.document = document;
  globalThis.window = { location };
  globalThis.fetch = async () => Response.json({ ok: fetchOk });
  const off = contactForms(document.querySelector('main'));
  const restore = () => {
    off?.();
    Object.assign(globalThis, saved);
  };
  const el = (sel) => document.querySelector(sel);
  const submit = async () => {
    el('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
  };
  return { el, location, submit, restore };
}

test('the form script asks for an unchecked required checkbox or radio before sending', async () => {
  const page = livePage({ fields: newFields });
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    page.el('[name="day"]').value = '2026-12-31';
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-consent-error').textContent, 'Please fill this in.');
    assert.equal(page.el('#contact-wdg-161-size-error').textContent, 'Please fill this in.');
    assert.equal(page.el('#contact-wdg-161-size-2').getAttribute('aria-invalid'), 'true');
    page.el('#contact-wdg-161-size-2').checked = true;
    page.el('#contact-wdg-161-consent').checked = true;
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-size-error').textContent, '');
    assert.notEqual(page.el('#contact-wdg-161-size-1').getAttribute('aria-invalid'), 'true');
    assert.match(page.el('.cform__status').textContent, /Thank you!/);
  } finally {
    page.restore();
  }
});

test('the form script refuses a number that is not whole, with the field’s message', async () => {
  const page = livePage({ fields: newFields.slice(0, 3) });
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    page.el('[name="day"]').value = '2026-12-31';
    page.el('[name="guests"]').value = '1.5';
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-guests-error').textContent, 'Please enter a whole number.');
    assert.equal(page.el('[name="guests"]').getAttribute('aria-invalid'), 'true');
    assert.equal(page.el('.cform__status').textContent, '', 'nothing sent');
    page.el('[name="guests"]').value = '2';
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-guests-error').textContent, '');
    assert.match(page.el('.cform__status').textContent, /Thank you!/);
  } finally {
    page.restore();
  }
});

test('the form script goes to the thank-you page after a good send, not after a failed one', async () => {
  const s = { fields: newFields.slice(0, 1), config: { thankYouPage: { page: 'pag-thks' } } };
  let page = livePage(s);
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    await page.submit();
    assert.equal(page.location.href, '/thanks/');
  } finally {
    page.restore();
  }
  page = livePage(s, undefined, false);
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    await page.submit();
    assert.equal(page.location.href, '');
    assert.match(page.el('.cform__status').textContent, /Sorry/);
  } finally {
    page.restore();
  }
});

test('email mode: the mail app gets one line per field, a radio its choice and a checkbox "yes"', async () => {
  const site = { email: 'hi@example.com', forms: { target: 'email' } };
  const page = livePage(
    { fields: [{ name: 'name', type: 'text', label: 'Name' }, ...newFields] },
    site,
  );
  try {
    page.el('[name="name"]').value = 'Ann';
    page.el('[name="email"]').value = 'ann@example.com';
    page.el('[name="day"]').value = '2026-12-31';
    page.el('#contact-wdg-161-size-1').checked = true;
    page.el('#contact-wdg-161-consent').checked = true;
    await page.submit();
    const url = new URL(page.location.href);
    assert.equal(url.protocol, 'mailto:');
    assert.equal(url.searchParams.get('subject'), 'Ann');
    assert.equal(
      url.searchParams.get('body'),
      [
        'Name: Ann',
        'Email: ann@example.com',
        'Day: 2026-12-31',
        'Guests: ',
        'Size: Small',
        `${CONSENT}: yes`,
      ].join('\n\n'),
    );
  } finally {
    page.restore();
  }
});

test('a checkbox-group renders one checkbox per option sharing the field name and passes content check', () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    {
      name: 'paradontologie',
      type: 'checkbox-group',
      label: 'Paradontologie',
      options: 'Parodontale behandeling, Recessiebedekking, Kroonverlenging',
      required: true,
    },
  ];
  const page = parsed(renderForm({ fields }));
  const boxes = page.all('input[name="paradontologie"]');
  assert.deepEqual(
    boxes.map((b) => [b.getAttribute('type'), b.getAttribute('value'), b.hasAttribute('required')]),
    [
      ['checkbox', 'Parodontale behandeling', false],
      ['checkbox', 'Recessiebedekking', false],
      ['checkbox', 'Kroonverlenging', false],
    ],
  );
  assert.deepEqual(
    boxes.map((b) => b.closest('label').textContent.trim()),
    ['Parodontale behandeling', 'Recessiebedekking', 'Kroonverlenging'],
  );
  assert.equal(
    boxes[0].closest('fieldset').querySelector('legend').textContent.trim(),
    'Paradontologie *',
  );
  assert.equal(page.el('[name="_checkboxes"]'), null);
  assert.deepEqual(checkContent('pages/pag-t161.json', formPage({ fields })), []);
});

test('a required checkbox-group with nothing checked shows the required message and is not sent', async () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    {
      name: 'paradontologie',
      type: 'checkbox-group',
      label: 'Paradontologie',
      options: 'Parodontale behandeling, Recessiebedekking, Kroonverlenging',
      required: true,
    },
  ];
  const page = livePage({ fields });
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    await page.submit();
    assert.equal(
      page.el('#contact-wdg-161-paradontologie-error').textContent,
      'Please fill this in.',
    );
    assert.equal(page.el('#contact-wdg-161-paradontologie-1').getAttribute('aria-invalid'), 'true');
    assert.equal(page.el('#contact-wdg-161-paradontologie-2').getAttribute('aria-invalid'), 'true');
    assert.equal(page.el('.cform__status').textContent, '');
    page.el('#contact-wdg-161-paradontologie-2').checked = true;
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-paradontologie-error').textContent, '');
    assert.notEqual(
      page.el('#contact-wdg-161-paradontologie-1').getAttribute('aria-invalid'),
      'true',
    );
    assert.match(page.el('.cform__status').textContent, /Thank you!/);
  } finally {
    page.restore();
  }
});

test('email mode: a checkbox-group includes every checked value in the mailto body', async () => {
  const site = { email: 'hi@example.com', forms: { target: 'email' } };
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    {
      name: 'paradontologie',
      type: 'checkbox-group',
      label: 'Paradontologie',
      options: 'Parodontale behandeling, Recessiebedekking, Kroonverlenging',
    },
  ];
  const page = livePage({ fields }, site);
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    page.el('#contact-wdg-161-paradontologie-1').checked = true;
    page.el('#contact-wdg-161-paradontologie-2').checked = true;
    await page.submit();
    const url = new URL(page.location.href);
    assert.equal(
      url.searchParams.get('body'),
      [
        'Email: ann@example.com',
        'Paradontologie: Parodontale behandeling, Recessiebedekking',
      ].join('\n\n'),
    );
  } finally {
    page.restore();
  }
});

test('submitting repeated checkbox-group values to the generic worker emails every checked value', async () => {
  const body = new URLSearchParams();
  body.append('_page', '/verwijzen/');
  body.append('_t', String(Date.now() - 10_000));
  body.append('website', '');
  body.append('email', 'ann@example.com');
  body.append('paradontologie', 'Parodontale behandeling');
  body.append('paradontologie', 'Recessiebedekking');
  const { res, sent } = await submit(body);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).success, true);
  assert.match(sent[0].text, /paradontologie:\nParodontale behandeling\nRecessiebedekking/);
});

test('a file field renders <input type="file" name="attachments" multiple> and sets enctype="multipart/form-data"', () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    { name: 'attachments', type: 'file', label: 'Attachments', required: true },
  ];
  const page = parsed(renderForm({ fields }));
  assert.equal(page.attrs('form').enctype, 'multipart/form-data');
  const input = page.attrs('input[name="attachments"]');
  assert.equal(input.type, 'file');
  assert.ok('multiple' in input);
  assert.ok('required' in input);
  assert.deepEqual(checkContent('pages/pag-t161.json', formPage({ fields })), []);
});

test('a required file field with no file chosen shows the required message and is not sent', async () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    { name: 'attachments', type: 'file', label: 'Attachments', required: true },
  ];
  const page = livePage({ fields });
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    const fileInput = page.el('[name="attachments"]');
    Object.defineProperty(fileInput, 'files', { value: [], configurable: true });
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-attachments-error').textContent, 'Please fill this in.');
    assert.equal(fileInput.getAttribute('aria-invalid'), 'true');
    assert.equal(page.el('.cform__status').textContent, '');
    Object.defineProperty(fileInput, 'files', {
      value: [new File([new Uint8Array(100)], 'xray.pdf', { type: 'application/pdf' })],
      configurable: true,
    });
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-attachments-error').textContent, '');
    assert.notEqual(fileInput.getAttribute('aria-invalid'), 'true');
    assert.match(page.el('.cform__status').textContent, /Thank you!/);
  } finally {
    page.restore();
  }
});

test('a file up to 20 MB is accepted and a file larger than 20 MB is rejected before sending', async () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    { name: 'attachments', type: 'file', label: 'Attachments', required: false },
  ];
  const page = livePage({ fields });
  try {
    page.el('[name="email"]').value = 'ann@example.com';
    const fileInput = page.el('[name="attachments"]');
    const twentyMb = 20 * 1024 * 1024;
    Object.defineProperty(fileInput, 'files', {
      value: [{ name: 'too-big.jpg', size: twentyMb + 1 }],
      configurable: true,
    });
    await page.submit();
    assert.match(page.el('#contact-wdg-161-attachments-error').textContent, /too big.*max 20 MB/i);
    assert.equal(fileInput.getAttribute('aria-invalid'), 'true');
    assert.equal(page.el('.cform__status').textContent, '');

    Object.defineProperty(fileInput, 'files', {
      value: [{ name: 'exact.jpg', size: twentyMb }],
      configurable: true,
    });
    await page.submit();
    assert.equal(page.el('#contact-wdg-161-attachments-error').textContent, '');
    assert.notEqual(fileInput.getAttribute('aria-invalid'), 'true');
    assert.match(page.el('.cform__status').textContent, /Thank you!/);
  } finally {
    page.restore();
  }
});

test('a multipart submission with xray.pdf to the generic worker sends it in attachments', async () => {
  const body = new FormData();
  body.set('_page', '/contact/');
  body.set('_t', String(Date.now() - 10_000));
  body.set('email', 'ann@example.com');
  body.set('message', 'See attached');
  body.append('attachments', new File([new Uint8Array([1, 2, 3, 4])], 'xray.pdf', { type: 'application/pdf' }));

  const { res, sent } = await submit(body);
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].attachments.length, 1);
  assert.equal(sent[0].attachments[0].filename, 'xray.pdf');
  assert.equal(sent[0].attachments[0].type, 'application/pdf');
  assert.equal(sent[0].attachments[0].content, 'AQIDBA==');
});

test('a 15 MB image resized to 2 MB by env.IMAGES is attached in the worker email', async () => {
  const fifteenMb = 15 * 1024 * 1024;
  const twoMb = 2 * 1024 * 1024;
  const imagesBinding = {
    async info() {
      return { width: 5000, height: 4000, format: 'image/jpeg' };
    },
    input() {
      return {
        transform() {
          return this;
        },
        async output(outputOpts) {
          return {
            response() {
              return new Response(new Uint8Array(twoMb).fill(0xab), {
                headers: { 'Content-Type': outputOpts.format },
              });
            },
          };
        },
      };
    },
  };

  const body = new FormData();
  body.set('_page', '/contact/');
  body.set('_t', String(Date.now() - 10_000));
  body.set('email', 'ann@example.com');
  body.set('message', 'Big photo');
  body.append('attachments', new File([new Uint8Array(fifteenMb).fill(0x42)], 'carpet.png', { type: 'image/png' }));

  const { res, sent } = await submit(body, { env: { IMAGES: imagesBinding } });
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].attachments.length, 1);
  assert.equal(sent[0].attachments[0].filename, 'carpet.jpg');
  assert.equal(sent[0].attachments[0].type, 'image/jpeg');
  assert.equal(Buffer.from(sent[0].attachments[0].content, 'base64').byteLength, twoMb);
});

test('content check reports a file field in a form whose target is the email link', () => {
  const fields = [
    { name: 'email', type: 'email', label: 'Email', required: true },
    { name: 'attachments', type: 'file', label: 'Attachments', required: false },
  ];
  const problems = checkContent(
    'pages/pag-t161.json',
    formPage({ fields, config: { target: 'email' } }),
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /file.*email link|mailto/i);
});
