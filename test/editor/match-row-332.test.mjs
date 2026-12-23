import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

let MatchRow;
let mount;
let unmount;
let flushSync;
let createRawSnippet;

before(async () => {
  ({
    Component: MatchRow,
    mount,
    unmount,
    flushSync,
    createRawSnippet,
  } = await load('controls/MatchRow.svelte'));
});
after(cleanup);

const control = (name, onpick) =>
  createRawSnippet(() => ({
    render: () => `<button data-side="${name}">${name}</button>`,
    setup: (el) => {
      el.addEventListener('click', () => onpick(name));
    },
  }));

function mountRow(props) {
  const picked = [];
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(MatchRow, {
    target,
    props: {
      left: control('property', (n) => picked.push(n)),
      right: control('value', (n) => picked.push(n)),
      ...props,
    },
  });
  flushSync();
  return { target, picked, done: () => (unmount(app), target.remove()) };
}

test('match row renders left control, middle word and right control in order', () => {
  const { target, done } = mountRow({ between: 'matches' });
  const row = target.querySelector('[data-match-row]');
  const parts = [...row.children].map((el) => el.dataset.side || el.textContent.trim());
  assert.deepEqual(parts, ['property', 'matches', 'value']);
  done();
});

test('match row defaults its middle word to "is"', () => {
  const { target, done } = mountRow({});
  assert.match(target.querySelector('[data-match-row]').textContent, /\bis\b/);
  done();
});

test('match row passes clicks to the caller controls', () => {
  const { target, picked, done } = mountRow({});
  target.querySelector('[data-side="value"]').click();
  target.querySelector('[data-side="property"]').click();
  assert.deepEqual(picked, ['value', 'property']);
  done();
});

test('match row reports its disabled state', () => {
  const off = mountRow({ disabled: true });
  assert.equal(off.target.querySelector('[data-match-row]').getAttribute('aria-disabled'), 'true');
  off.done();
  const on = mountRow({ disabled: false });
  assert.equal(on.target.querySelector('[data-match-row]').hasAttribute('aria-disabled'), false);
  on.done();
});
