import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.Element ??= class {};
globalThis.document ??= {};
const { createEdit } = await import('../../src/editor/preview/preview-edit.js');

function preview() {
  const on = {};
  const frames = [];
  const revealed = [];
  const doc = {
    addEventListener: (t, fn) => (on[t] ??= []).push(fn),
    createElement: () => ({}),
  };
  const edit = createEdit({
    store: {},
    emit: () => {},
    clicks: () => 'arrange',
    reveal: (el) => revealed.push(el),
    markApplied: () => {},
  });
  edit.connect(doc, { requestAnimationFrame: (fn) => frames.push(fn) });
  edit.attach();
  const focus = (el) => {
    for (const fn of on.focusin) fn({ target: { closest: () => el } });
  };
  const nextFrame = () => frames.splice(0).forEach((fn) => fn());
  return { focus, nextFrame, revealed };
}

const field = (isConnected = true) => ({
  isConnected,
  dataset: { edit: 'pages/pag-home.json#/title', editType: 'text' },
});

test('focusing an inline text field reveals it on the next animation frame', () => {
  const p = preview();
  const el = field();
  p.focus(el);
  assert.deepEqual(p.revealed, []);
  p.nextFrame();
  assert.deepEqual(p.revealed, [el]);
});

test('an inline text field gone by the next frame is not revealed', () => {
  const p = preview();
  p.focus(field(false));
  p.nextFrame();
  assert.deepEqual(p.revealed, []);
});
