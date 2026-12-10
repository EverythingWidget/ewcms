// A Select can start open (its list drawn under it), OptionRow is one list row usable in any
// Popover, and the mock kit's Variant reserves a note line only when it has a note.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let Select;
let OptionRow;
let Variant;
let mount;
let unmount;
let flushSync;
let createRawSnippet;

before(async () => {
  ({ Component: Select, mount, unmount, flushSync } = await load('Select.svelte'));
  ({ Component: OptionRow } = await load('OptionRow.svelte'));
  ({ Component: Variant, createRawSnippet } = await load('sandbox/kit/Variant.svelte'));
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
  const rows = [...document.querySelectorAll('[role="option"]')];
  assert.deepEqual(
    rows.map((r) => r.textContent.trim()),
    ['Contain', 'Cover', 'Fill'],
  );
  assert.equal(rows[1].getAttribute('aria-selected'), 'true');
  assert.equal(document.querySelector('[role="combobox"]').getAttribute('aria-expanded'), 'true');
  rows[2].click();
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

test('OptionRow outside a Dropdown: custom content, the tick on the picked row, a click picks', () => {
  const picked = [];
  const option = createRawSnippet((item) => ({
    render: () => `<b class="pic">${item().label}</b>`,
  }));
  const app = mount(OptionRow, {
    target: document.body,
    props: { item: OPTIONS[1], on: true, option, onpick: () => picked.push('cover') },
  });
  flushSync();
  const row = document.querySelector('[role="option"]');
  assert.equal(row.querySelector('.pic').textContent, 'Cover');
  assert.equal(row.getAttribute('aria-selected'), 'true');
  assert.ok(!row.querySelector('.option-row__check').className.includes('is-off'), 'the tick shows');
  row.click();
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
