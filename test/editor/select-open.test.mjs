import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

let Select;
let OptionListItem;
let Variant;
let mount;
let unmount;
let flushSync;
let createRawSnippet;

before(async () => {
  ({ Component: Select, mount, unmount, flushSync } = await load('Select.svelte'));
  ({ Component: OptionListItem } = await load('OptionListItem.svelte'));
  ({ Component: Variant, createRawSnippet } = await load('src/editor/sandbox/kit/Variant.svelte'));
});

after(cleanup);

function fakeWindow() {
  window.Element.prototype.scrollIntoView ??= () => {};
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
}

const OPTIONS = [
  { value: 'contain', label: 'Contain' },
  { value: 'cover', label: 'Cover' },
  { value: 'fill', label: 'Fill' },
];

test('a Select given open shows its list at once, the picked option marked, and picking closes it', async () => {
  fakeWindow();
  const changed = [];
  const app = mount(Select, {
    target: document.body,
    props: { open: true, options: OPTIONS, value: 'cover', onchange: (v) => changed.push(v) },
  });
  flushSync();
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
  const listItems = [...document.querySelectorAll('[role="option"]')];
  assert.deepEqual(
    listItems.map((r) => r.textContent.trim()),
    ['Contain', 'Cover', 'Fill'],
  );
  assert.equal(listItems[1].getAttribute('aria-selected'), 'true');
  assert.equal(document.querySelector('[role="combobox"]').getAttribute('aria-expanded'), 'true');
  listItems[2].click();
  flushSync();
  assert.deepEqual(changed, ['fill']);
  assert.equal(document.querySelectorAll('[role="option"]').length, 0, 'picking closes the list');
  unmount(app);
});

test('a Select without open stays closed', () => {
  fakeWindow();
  const app = mount(Select, { target: document.body, props: { options: OPTIONS, value: 'cover' } });
  flushSync();
  assert.equal(document.querySelectorAll('[role="option"]').length, 0);
  unmount(app);
});

test('OptionListItem outside a Dropdown: custom content, the tick on the picked list item, a click picks', () => {
  const picked = [];
  const option = createRawSnippet((item) => ({
    render: () => `<b class="pic">${item().label}</b>`,
  }));
  const app = mount(OptionListItem, {
    target: document.body,
    props: { item: OPTIONS[1], on: true, option, onpick: () => picked.push('cover') },
  });
  flushSync();
  const listItem = document.querySelector('[role="option"]');
  assert.equal(listItem.querySelector('.pic').textContent, 'Cover');
  assert.equal(listItem.getAttribute('aria-selected'), 'true');
  assert.ok(!listItem.querySelector('.option-list-item__check').className.includes('is-off'), 'the tick shows');
  listItem.click();
  assert.deepEqual(picked, ['cover']);
  unmount(app);
});

test('a kit Variant draws its note line only when it has a note', () => {
  const body = createRawSnippet(() => ({ render: () => '<i class="body"></i>' }));
  const draw = (props) => {
    const app = mount(Variant, { target: document.body, props: { ...props, children: body } });
    flushSync();
    const notes = document.querySelectorAll('.kit-variant__note').length;
    unmount(app);
    return notes;
  };
  assert.equal(draw({ label: 'A' }), 0);
  assert.equal(draw({ label: 'A', note: 'What it is' }), 1);
});
