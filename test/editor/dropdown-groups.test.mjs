import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

let Dropdown;
let mount;
let unmount;
let flushSync;

before(async () => {
  ({ Component: Dropdown, mount, unmount, flushSync } = await load('Dropdown.svelte'));
});

after(cleanup);

const unnamed = [
  { group: '', options: [{ value: '', label: 'Custom' }] },
  {
    group: 'From the item',
    options: [
      { value: 'p:title', label: '{title}' },
      { value: 'p:url', label: '{url}' },
    ],
  },
  { group: '', options: [{ value: '\u0000mixed', label: 'Text with properties' }] },
];

const sameName = [
  { group: 'Colors', options: [{ value: 'red', label: 'Red' }] },
  { group: 'Colors', options: [{ value: 'blue', label: 'Blue' }] },
];

function open(groups, value = '') {
  // (linkedom has no layout: the Popover's placement reads a window size and a box)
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
  const anchor = document.createElement('button');
  anchor.getBoundingClientRect = () => ({
    left: 0,
    right: 100,
    top: 0,
    bottom: 20,
    width: 100,
    height: 20,
  });
  document.body.append(anchor);
  const picked = [];
  const app = mount(Dropdown, {
    target: document.body,
    props: { open: true, anchor, groups, value, onpick: (v) => picked.push(v) },
  });
  flushSync();
  return {
    picked,
    listItems: [...document.querySelectorAll('[role="option"]')],
    headings: [...document.querySelectorAll('.dropdown__grp')].map((el) => el.textContent.trim()),
    close() {
      unmount(app);
      anchor.remove();
    },
  };
}

test('a Dropdown with two unnamed groups opens and lists every option', () => {
  const { picked, listItems, headings, close } = open(unnamed);
  assert.deepEqual(listItems.map((r) => r.textContent.trim()).filter(Boolean), [
    'Custom',
    '{title}',
    '{url}',
    'Text with properties',
  ]);
  assert.deepEqual(headings, ['From the item'], 'only the named group has a heading');
  listItems.find((r) => /\{url\}/.test(r.textContent)).click();
  assert.deepEqual(picked, ['p:url']);
  close();
});

test('a Dropdown with two groups of the same name opens and lists every option', () => {
  const { picked, listItems, headings, close } = open(sameName);
  assert.deepEqual(listItems.map((r) => r.textContent.trim()).filter(Boolean), ['Red', 'Blue']);
  assert.deepEqual(headings, ['Colors', 'Colors']);
  listItems.find((r) => r.textContent.includes('Blue')).click();
  assert.deepEqual(picked, ['blue']);
  close();
});
