import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

let mount;
let unmount;
let flushSync;
let Hint;
let createRawSnippet;

before(async () => {
  ({ Component: Hint, mount, unmount, flushSync, createRawSnippet } = await load('Hint.svelte'));
});

after(cleanup);

function setup(props, html = 'Some words') {
  const target = document.createElement('div');
  document.body.append(target);
  const children = createRawSnippet(() => ({ render: () => `<span class="in">${html}</span>` }));
  const app = mount(Hint, { target, props: { ...props, children } });
  flushSync();
  const root = target.firstElementChild;
  return { root, done: () => (unmount(app), target.remove()) };
}

test('default: plain text, the hint class, no role, no icon, no box', () => {
  const h = setup({});
  assert.match(h.root.getAttribute('class'), /\bhint\b/);
  assert.doesNotMatch(h.root.getAttribute('class'), /hint--/);
  assert.equal(h.root.getAttribute('role'), null);
  assert.equal(h.root.querySelector('.hint__icon'), null);
  assert.equal(h.root.textContent.trim(), 'Some words');
  h.done();
});

test('warn is a status and error an alert, each a box with the triangle', () => {
  for (const [tone, role] of [
    ['warn', 'status'],
    ['error', 'alert'],
  ]) {
    const h = setup({ tone });
    assert.equal(h.root.getAttribute('role'), role, tone);
    assert.match(h.root.getAttribute('class'), new RegExp(`\\bhint--${tone}\\b`));
    const icon = h.root.firstElementChild;
    assert.match(icon.getAttribute('class'), /\bhint__icon\b/);
    assert.equal(icon.getAttribute('aria-hidden'), 'true');
    assert.ok(icon.querySelector('.fa-triangle-exclamation'), 'the triangle');
    assert.equal(h.root.querySelector('.hint__text').textContent.trim(), 'Some words');
    h.done();
  }
});

test('the icon is in the same place for warn and error, whatever the text', () => {
  const where = (tone, text) => {
    const h = setup({ tone }, text);
    const kids = [...h.root.children].map((c) => c.getAttribute('class'));
    h.done();
    return kids.join('|');
  };
  assert.equal(where('warn', 'a'), where('error', 'a much longer text '.repeat(10)));
});

test('flush, class and other attributes go on the note', () => {
  const h = setup({ flush: true, class: 'here', 'data-x': '1', id: 'n' });
  const c = h.root.getAttribute('class');
  assert.match(c, /\bhint--flush\b/);
  assert.match(c, /\bhere\b/);
  assert.equal(h.root.getAttribute('data-x'), '1');
  assert.equal(h.root.getAttribute('id'), 'n');
  h.done();
});

test('a button in a warn note is still a button (a whole-line link)', () => {
  const h = setup({ tone: 'warn' }, '<button type="button">Open it</button>');
  let clicks = 0;
  const b = h.root.querySelector('button');
  b.addEventListener('click', () => clicks++);
  b.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(clicks, 1);
  h.done();
});

test('clip and flush classes render on the note', () => {
  const h = setup({ clip: true, flush: true, class: 'slug-field__note' }, 'Clipped note');
  const c = h.root.getAttribute('class');
  assert.match(c, /\bhint--clip\b/);
  assert.match(c, /\bhint--flush\b/);
  assert.match(c, /\bslug-field__note\b/);
  h.done();
});
