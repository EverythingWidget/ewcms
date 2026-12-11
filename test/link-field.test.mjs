// LinkField: the one link field (Page | Phone | Email | URL). The pure rules (lib/link-mode.js),
// the real component compiled and mounted (linkedom): what a pick or a typed address stores,
// what a saved link opens on, and the guard that every link input in the editor is this one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isBlank, linkOfText, modeOf, typedText } from '../src/editor/lib/link-mode.js';
import { isSafeHref } from '../src/render/hrefs.js';
import { controlOf } from '../src/render/property-types.js';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';
import { svelteNames, sveltePath } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');

test('the kind is read off the stored link, never stored', () => {
  assert.equal(modeOf({ page: 'pag-k3x9' }), 'page');
  assert.equal(modeOf({ item: { source: 'people', id: 'itm-k3x9' } }), 'page');
  assert.equal(modeOf([{ property: 'link' }]), 'page'); // a property of the item
  assert.equal(modeOf(undefined), 'page');
  assert.equal(modeOf({ href: 'tel:+31643740408' }), 'phone');
  assert.equal(modeOf({ href: 'TEL:0643740408' }), 'phone');
  assert.equal(modeOf({ href: 'mailto:hello@eeliyarasta.com' }), 'email');
  assert.equal(modeOf({ href: 'https://instagram.com/eeliya' }), 'url');
  // a path and an #anchor are URLs
  assert.equal(modeOf({ href: '/old-booking/#dates' }), 'url');
  assert.equal(modeOf({ href: '#top' }), 'url');
  // an empty or missing link is Page (a new Button: { href: '' })
  assert.equal(modeOf({ href: '' }), 'page');
  assert.equal(modeOf({ href: '  ' }), 'page');
  assert.equal(modeOf(null), 'page');
  // the text toolbar asks for URL for a new link and a draft preview address
  assert.equal(modeOf(undefined, 'url'), 'url');
  assert.equal(modeOf({ href: '' }, 'url'), 'url');
});

test('Phone and Email take only the number or address: the prefix is added, never twice', () => {
  assert.deepEqual(linkOfText('phone', '0643740408'), { href: 'tel:0643740408' });
  assert.deepEqual(linkOfText('phone', ' tel:0643740408 '), { href: 'tel:0643740408' });
  assert.deepEqual(linkOfText('email', 'hello@eeliyarasta.com'), {
    href: 'mailto:hello@eeliyarasta.com',
  });
  assert.deepEqual(linkOfText('email', 'MAILTO:a@b.nl'), { href: 'mailto:a@b.nl' });
  assert.deepEqual(linkOfText('url', ' https://x.nl/a '), { href: 'https://x.nl/a' });
  assert.deepEqual(linkOfText('url', '/about/#team'), { href: '/about/#team' });
  // nothing typed: no link where that is allowed, else an empty href (as before)
  assert.equal(linkOfText('phone', '  ', true), undefined);
  assert.deepEqual(linkOfText('url', '', false), { href: '' });
  assert.deepEqual(linkOfText('phone', 'tel:', false), { href: '' });
  // what is stored is a link the build accepts
  assert.ok(isSafeHref(linkOfText('phone', '0643740408').href));
  assert.ok(isSafeHref(linkOfText('email', 'a@b.nl').href));
});

test('the input shows the stored address without its prefix, and only on its own tab', () => {
  assert.equal(typedText('phone', { href: 'tel:0643740408' }), '0643740408');
  assert.equal(typedText('email', { href: 'mailto:a@b.nl?subject=Hi' }), 'a@b.nl?subject=Hi');
  assert.equal(typedText('url', { href: '/old-booking/#dates' }), '/old-booking/#dates');
  assert.equal(typedText('email', { href: 'tel:0643740408' }), '');
  assert.equal(typedText('phone', { page: 'pag-k3x9' }), '');
  // a typed number round-trips
  assert.equal(typedText('phone', linkOfText('phone', '0643740408')), '0643740408');
  assert.equal(isBlank(undefined), true);
  assert.equal(isBlank({ href: '' }), true);
  assert.equal(isBlank({ href: 'tel:' }), true);
  assert.equal(isBlank({ page: 'pag-k3x9' }), false);
  assert.equal(isBlank({ href: '#top' }), false);
});

// ---- the real component

let mount;
let unmount;
let flushSync;
let LinkField;
let ui;

before(async () => {
  ({ Component: LinkField, mount, unmount, flushSync } = await load('fields/LinkField.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
});

after(cleanup);

const PAGES = [
  { kind: 'page', pid: 'pag-home', title: 'Home', path: '/' },
  { kind: 'page', pid: 'pag-jour', title: 'Journal', path: '/journal/' },
];

function setup(value, props = {}) {
  ui.pages = PAGES;
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const live = { sources: [], get: () => [], schema: () => null };
  const app = mount(LinkField, {
    target,
    props: { live, value, empty: 'No link', onvalue: (v) => calls.push(v), ...props },
  });
  flushSync();
  const tab = (name) =>
    [...target.querySelectorAll('[role="radio"]')].find((b) => b.textContent.trim() === name);
  const picked = () =>
    [...target.querySelectorAll('[role="radio"]')]
      .filter((b) => b.getAttribute('aria-checked') === 'true')
      .map((b) => b.textContent.trim());
  const input = () => target.querySelector('input.field__input');
  const type = (text) => {
    const el = input();
    el.value = text;
    el.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
  };
  const click = (el) => {
    const ev = new window.Event('click', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'currentTarget', { configurable: true, writable: true, value: null });
    el.dispatchEvent(ev);
    flushSync();
  };
  return { target, calls, tab, picked, input, type, click, app };
}

test('four tabs, over the one input: Page | Phone | Email | URL', () => {
  const f = setup(undefined);
  assert.deepEqual(
    [...f.target.querySelectorAll('[role="radio"]')].map((b) => b.textContent.trim()),
    ['Page', 'Phone', 'Email', 'URL'],
  );
  assert.deepEqual(f.picked(), ['Page']);
  assert.ok(f.target.querySelector('button.select'), 'Page: the searchable list');
  assert.equal(f.input(), null);
  unmount(f.app);
});

test("a new Button with no link opens on Page; the toolbar's new link opens on URL", () => {
  // a new Button stores { href: '' } (src/widgets/button: defaults)
  const button = setup({ href: '' });
  assert.deepEqual(button.picked(), ['Page']);
  assert.ok(button.target.querySelector('button.select'), 'Page: the searchable list');
  unmount(button.app);
  // the toolbar's box asks for URL when empty (a new link, and a draft preview address)
  const toolbar = setup(undefined, { apply: 'Link', emptyMode: 'url', empty: 'No link' });
  assert.deepEqual(toolbar.picked(), ['URL']);
  assert.ok(toolbar.input(), 'URL: the address field');
  unmount(toolbar.app);
  const draft = setup({ href: '' }, { apply: 'Link', emptyMode: 'url', empty: 'No link' });
  assert.deepEqual(draft.picked(), ['URL']);
  unmount(draft.app);
  assert.match(read('src/editor/svelte/widgets/WidgetToolbar.svelte'), /emptyMode="url"/);
  assert.match(read('src/widgets/button/index.js'), /config: \{ link: \{ href: '' \} \}/);
});

test('opening a saved mailto: link shows Email, with the address only', () => {
  const f = setup({ href: 'mailto:hello@eeliyarasta.com' });
  assert.deepEqual(f.picked(), ['Email']);
  assert.equal(f.input().value, 'hello@eeliyarasta.com');
  unmount(f.app);
});

test('opening a saved tel:, a URL, a path or an #anchor shows Phone or URL', () => {
  for (const [value, tab, text] of [
    [{ href: 'tel:0643740408' }, 'Phone', '0643740408'],
    [{ href: 'https://instagram.com/eeliya' }, 'URL', 'https://instagram.com/eeliya'],
    [{ href: '/old-booking/#dates' }, 'URL', '/old-booking/#dates'],
    [{ href: '#top' }, 'URL', '#top'],
  ]) {
    const f = setup(value);
    assert.deepEqual(f.picked(), [tab], JSON.stringify(value));
    assert.equal(f.input().value, text);
    unmount(f.app);
  }
});

test('opening a page or an item link shows Page', () => {
  for (const value of [{ page: 'pag-jour' }, { item: { source: 'people', id: 'itm-k3x9' } }]) {
    const f = setup(value);
    assert.deepEqual(f.picked(), ['Page']);
    assert.equal(f.input(), null);
    unmount(f.app);
  }
});

test('picking Phone and typing a number stores { href: "tel:…" }', () => {
  const f = setup(undefined);
  f.click(f.tab('Phone'));
  assert.deepEqual(f.picked(), ['Phone']);
  assert.deepEqual(f.calls, [], 'a tab alone stores nothing');
  f.type('0643740408');
  assert.deepEqual(f.calls.at(-1), { href: 'tel:0643740408' });
  unmount(f.app);
});

test('a tab picked over a saved link of another kind shows that tab, empty, and stores nothing', () => {
  const f = setup({ href: 'tel:0643740408' });
  f.click(f.tab('Page'));
  assert.deepEqual(f.picked(), ['Page']);
  assert.equal(f.input(), null);
  assert.deepEqual(f.calls, []);
  f.click(f.tab('Email'));
  assert.deepEqual(f.picked(), ['Email']);
  assert.equal(f.input().value, '', 'the phone number is not shown under Email');
  assert.deepEqual(f.calls, []);
  f.type('a@b.nl');
  assert.deepEqual(f.calls.at(-1), { href: 'mailto:a@b.nl' });
  unmount(f.app);
});

test('Email and URL store their own { href }; clearing the input is no link', () => {
  const f = setup(undefined);
  f.click(f.tab('Email'));
  f.type('hello@eeliyarasta.com');
  assert.deepEqual(f.calls.at(-1), { href: 'mailto:hello@eeliyarasta.com' });
  f.type('');
  assert.equal(f.calls.at(-1), undefined);
  assert.deepEqual(f.picked(), ['Email'], 'the tab stays while the input is empty');
  f.click(f.tab('URL'));
  f.type('/about/#team');
  assert.deepEqual(f.calls.at(-1), { href: '/about/#team' });
  unmount(f.app);
});

test('a link that must have something (no `empty`) stores an empty href, as before', () => {
  const f = setup({ href: 'https://x.nl' }, { empty: '' });
  f.type('');
  assert.deepEqual(f.calls.at(-1), { href: '' });
  unmount(f.app);
});

test('an unsafe address is an error under the field, and Link is off (apply)', () => {
  const f = setup({ href: 'javascript:alert(1)' }, { apply: 'Link', onapply: () => {} });
  assert.match(f.target.textContent, /a link must be a web address/);
  assert.equal(f.target.querySelector('button[type="submit"]').hasAttribute('disabled'), true);
  unmount(f.app);
});

test('apply: Link saves the draft, nothing is saved before it; Esc cancels', () => {
  let applied = 0;
  let cancelled = 0;
  const f = setup(
    { href: 'tel:0643740408' },
    { apply: 'Link', onapply: () => applied++, oncancel: () => cancelled++ },
  );
  const btn = f.target.querySelector('button[type="submit"]');
  assert.equal(btn.textContent.trim(), 'Link');
  assert.equal(applied, 0);
  const form = f.target.querySelector('form');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(applied, 1);
  const esc = Object.assign(new window.Event('keydown', { bubbles: true, cancelable: true }), {
    key: 'Escape',
  });
  f.input().dispatchEvent(esc);
  assert.equal(cancelled, 1);
  unmount(f.app);
});

test('the hint wraps the tabs and the input row: it comes after the row', () => {
  const f = setup({ href: 'tel:0643740408' }, { apply: 'Link' });
  const help = f.target.querySelector('.field__help');
  assert.ok(help, 'a hint under Phone');
  assert.match(help.textContent, /tel:/);
  const row = f.target.querySelector('.link-field__row');
  const order = [...f.target.querySelectorAll('*')];
  assert.ok(order.indexOf(help) > order.indexOf(row), 'the hint follows the row');
  assert.ok(!row.contains(help), 'and is not beside the Link button, inside the row');
  // …inside the same field as the tabs: one Field wraps both
  const field = help.parentElement;
  assert.ok(field.contains(row) && field.contains(f.target.querySelector('[role="radiogroup"]')));
  unmount(f.app);
});

test("#22: the property's help shows under the field, and the mode hint comes after it", () => {
  const own = 'https://…; empty: no link';
  const f = setup({ href: 'tel:0643740408' }, { help: own });
  const help = f.target.querySelector('.field__help');
  assert.ok(help, 'the help is there');
  assert.equal(help.textContent.trim(), `${own} Only the number is typed. It is stored as tel:…`);
  unmount(f.app);
  // Page has no mode hint: the property's help alone
  const g = setup({ page: 'pag-home' }, { help: own });
  assert.equal(g.target.querySelector('.field__help').textContent.trim(), own);
  unmount(g.app);
  // without a property help, the mode hint is as before
  const h = setup({ href: 'tel:0643740408' });
  assert.equal(
    h.target.querySelector('.field__help').textContent.trim(),
    'Only the number is typed. It is stored as tel:…',
  );
  unmount(h.app);
});

// ---- the guard: one link input

test('guard: every link input is LinkField (no second link input of its own)', () => {
  const dir = 'src/editor/svelte';
  const files = svelteNames().filter((f) => f.endsWith('.svelte'));
  // where a link is edited: each renders the one field
  for (const f of ['GroupFields', 'HeaderPart', 'WidgetToolbar', 'SourcesDialog']) {
    const src = read(sveltePath(`${f}.svelte`));
    assert.match(src, /import LinkField from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)LinkField\.svelte'/, f);
    assert.match(src, /<LinkField\b/, f);
  }
  // the link rules (is it a safe address) are LinkField's alone: no other component keeps its own
  // address input or error for a link
  const own = files.filter((f) => /\bisSafeHref\b|\bUNSAFE_HREF\b/.test(read(`${dir}/${f}`)));
  assert.deepEqual(own, ['fields/LinkField.svelte']);
  // a hand-written address input: a placeholder that asks for a URL, only where it is not a link
  // (an image's address, a form's endpoint, a photo host: plain text settings, not a link)
  const NOT_A_LINK = {
    'dialogs/MediaDialog.svelte': 'a remote image address',
    'site-settings/SiteSettingsPanel.svelte': 'a form endpoint and a photo host',
  };
  const raw = files.filter((f) => /placeholder="https?:\/\//.test(read(`${dir}/${f}`)));
  assert.deepEqual(
    raw.filter((f) => !NOT_A_LINK[f]),
    [],
  );
  // (an External link pick in the list is the URL tab now: link-dropdown.test.mjs)
  // a source's link property (source-items.js: the Sources editor's fields) is a 'link' field,
  // which only LinkField edits: no text input of its own, no placeholder for it
  const items = read(sveltePath('source-items.js'));
  assert.equal(controlOf('link'), 'link');
  assert.doesNotMatch(items, /placeholder|https?:\/\//);
  // every component that branches on a 'link' field renders LinkField there
  for (const f of files.filter((f) => /type === 'link'/.test(read(`${dir}/${f}`))))
    assert.match(read(`${dir}/${f}`), /<LinkField\b/, f);
});
