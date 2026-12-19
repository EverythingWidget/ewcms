import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.Element ??= class {};
globalThis.document ??= {};
const { createEdit } = await import('../../src/editor/preview/preview-edit.js');
const { createKeys } = await import('../../src/editor/keys.js');
const { ui } = await import('../../src/editor/svelte/state/ui.svelte.js');

function preview() {
  const on = {};
  const doc = {
    addEventListener: (t, fn) => ((on[t] ??= []), on[t].push(fn)),
    createElement: () => ({}),
    execCommand: (c) => did.exec.push(c),
  };
  const did = { nudge: [], edit: [], undo: 0, exec: [] };
  const onKey = createKeys({
    store: { undo: () => did.undo++, redo: () => {} },
    bridge: { path: () => '/', doc, editWidget: (id, t) => (did.edit.push([id, t]), true) },
    overlay: { deleteLink: () => false, nudge: (dc, dr) => (did.nudge.push([dc, dr]), true) },
    save: () => {},
    widgetAt: () => null,
  });
  const edit = createEdit({
    store: {},
    emit: (name, e) => name === 'key' && onKey(e),
    clicks: () => 'arrange',
    reveal: () => {},
    markApplied: () => {},
  });
  edit.connect(doc, {});
  edit.attach();
  const press = (key, target = { closest: () => null }, mods = {}) => {
    const e = { key, target, defaultPrevented: false, ...mods };
    e.preventDefault = () => (e.defaultPrevented = true);
    e.stopPropagation = () => (e.stopped = true);
    for (const fn of on.keydown) fn(e);
    return e;
  };
  return { did, press };
}

test("the preview's arrows nudge the picked widgets, as the editor's do", () => {
  Object.assign(ui, { mode: 'edit', pageTab: 'sections', widget: 'wdg-1', multi: [], link: null });
  const { did, press } = preview();
  const e = press('ArrowRight');
  assert.deepEqual(did.nudge, [[1, 0]]);
  assert.ok(e.defaultPrevented, "the page doesn't scroll");
  press('ArrowDown', undefined, { shiftKey: true });
  assert.equal(did.nudge.length, 2);
  Object.assign(ui, { widget: null, multi: ['wdg-1', 'wdg-2'] });
  press('ArrowLeft');
  assert.deepEqual(did.nudge.at(-1), [-1, 0]);
  Object.assign(ui, { widget: null, multi: [] });
  press('ArrowLeft');
  assert.equal(did.nudge.length, 3);
});

test('Enter or a letter in the preview edits a picked Text (G14), as in the editor', () => {
  Object.assign(ui, { mode: 'edit', pageTab: 'sections', widget: 'wdg-9', multi: [], link: null });
  const { did, press } = preview();
  assert.ok(press('Enter').defaultPrevented);
  press('q');
  assert.deepEqual(did.edit, [
    ['wdg-9', ''],
    ['wdg-9', 'q'],
  ]);
  const z = press('z', undefined, { ctrlKey: true });
  assert.equal(did.undo, 1);
  assert.ok(z.defaultPrevented);
});

test('a text edited in place keeps its arrows (the caret), its Enter and its letters', () => {
  Object.assign(ui, { mode: 'edit', pageTab: 'sections', widget: 'wdg-9', multi: [], link: null });
  const { did, press } = preview();
  const text = {
    dataset: { editType: 'multiline' },
    closest: (s) => (/contenteditable/.test(s) ? text : null),
  };
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    const e = press(k, text);
    assert.equal(e.defaultPrevented, false, `${k}: the caret moves`);
  }
  const enter = press('Enter', text);
  assert.ok(enter.defaultPrevented);
  assert.deepEqual(did.exec, ['insertLineBreak']);
  const q = press('q', text);
  assert.equal(q.defaultPrevented, false, 'q: typed');
  assert.deepEqual(did.nudge, []);
  assert.deepEqual(did.edit, []);
  assert.equal(ui.widget, 'wdg-9');
});
