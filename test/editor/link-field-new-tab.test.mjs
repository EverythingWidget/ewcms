import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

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

function setup(value, props = {}) {
  ui.pages = [{ kind: 'page', pid: 'pag-lyos', title: 'About', path: '/about/' }];
  Object.assign(globalThis, { innerWidth: 1024, innerHeight: 768 });
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const live = { sources: [], get: () => [], schema: () => null };
  const app = mount(LinkField, {
    target,
    props: { live, value, empty: 'No link', onvalue: (v) => calls.push(v), ...props },
  });
  flushSync();
  return { target, calls, app };
}

const newTabSwitch = (target) =>
  [...target.querySelectorAll('input[role="switch"]')].find(
    (el) => el.getAttribute('aria-label') === 'Open in new tab',
  );

test('LinkField shows Open in new tab for a page link and for an inline link', () => {
  const page = setup({ page: 'pag-lyos' });
  const sw = newTabSwitch(page.target);
  assert.ok(sw, 'the page link field has the new-tab switch');
  assert.equal(sw.checked, false);
  unmount(page.app);

  const inline = setup(
    { href: 'https://shop.example.com/', newTab: false },
    { inline: true, apply: 'Link', emptyMode: 'url' },
  );
  const inlineSw = newTabSwitch(inline.target);
  assert.ok(inlineSw, 'the inline link popover has the new-tab switch');
  assert.equal(inlineSw.checked, false);
  unmount(inline.app);
});

test('LinkField writes newTab true or false when Open in new tab is toggled', () => {
  const f = setup({ page: 'pag-lyos' });
  const sw = newTabSwitch(f.target);
  sw.checked = true;
  sw.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.deepEqual(f.calls.at(-1), { page: 'pag-lyos', newTab: true });
  unmount(f.app);

  const g = setup({ href: 'https://shop.example.com/' }, { inline: true, apply: 'Link' });
  const gsw = newTabSwitch(g.target);
  assert.equal(gsw.checked, true, 'an external link starts on when newTab is left out');
  gsw.checked = false;
  gsw.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.deepEqual(g.calls.at(-1), { href: 'https://shop.example.com/', newTab: false });
  unmount(g.app);
});
