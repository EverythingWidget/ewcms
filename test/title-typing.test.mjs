// F56: typing a Title widget's heading lost its Title (H1) style and renamed the page in the
// panel. Ctrl+A selected every line (the new page's Label and Title), so the typed text replaced
// both and was left in the first line, the Label; and a new page had no name of its own, so the
// panel named it after its first title line, whatever was typed there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { readBody, renderEditing, styleAfterReplace } from '../src/editor/rich.js';
import { typeOver } from '../src/render/text.js';
import { pagesOp } from '../src/editor/server/editor-server.mjs';
import { titleOf } from '../src/editor/lib/pages.js';
import { checkContent } from '../src/render/validate.js';
import { tempDir } from './helpers/temp-dir.mjs';

const heading = [
  { style: 'label', text: [{ t: 'Contact' }] },
  { style: 'title', text: [{ t: 'Contact' }] },
];

/** Ctrl+A (the whole text selected) and `text` typed over it, the caret on line `caretLine`. */
function typeOverAll(body, caretLine, text) {
  const all = typeOver(
    body,
    { line: 0, at: 0 },
    { line: body.length - 1, at: lineEnd(body) },
    text,
  );
  return styleAfterReplace(body, all.body, all.at.line, caretLine);
}
const four = [
  { style: 'label', text: [{ t: 'Based in' }] },
  { style: 'paragraph', text: [{ t: 'Netherlands' }] },
  { style: 'label', text: [{ t: 'Shoots' }] },
  { style: 'paragraph', text: [{ t: 'Architecture' }] },
];
const lineEnd = (body) => body.at(-1).text.reduce((n, r) => n + (r.t?.length ?? 1), 0);

test('#125 F56: caret on the Title line, Ctrl+A and typing leaves one Title line with the typed text', () => {
  assert.deepEqual(typeOverAll(heading, 1, 'Hello'), [{ style: 'title', text: [{ t: 'Hello' }] }]);
});

test('#125: caret on the Label line, Ctrl+A and typing leaves one Label line', () => {
  assert.deepEqual(typeOverAll(heading, 0, 'Hello'), [{ style: 'label', text: [{ t: 'Hello' }] }]);
});

test('#125: no caret line (selected across lines with the mouse): the typed-over lines become one Paragraph', () => {
  // a Label line dragged over into the Paragraph under it, and typed over
  assert.deepEqual(
    styleAfterReplace(
      four,
      typeOver(four, { line: 2, at: 2 }, { line: 3, at: 4 }, 'X').body,
      2,
      null,
    ),
    [four[0], four[1], { style: 'paragraph', text: [{ t: 'ShXitecture' }] }],
  );
  const body = [
    { style: 'title', text: [{ t: 'Head' }] },
    { style: 'heading', text: [{ t: 'Sub' }] },
    { style: 'small', text: [{ t: 'Fine' }] },
  ];
  const drag = typeOver(body, { line: 0, at: 2 }, { line: 2, at: 2 }, 'x');
  assert.deepEqual(styleAfterReplace(body, drag.body, drag.at.line, null), [
    { style: 'paragraph', text: [{ t: 'Hexne' }] },
  ]);
  // the caret line gone: a paragraph too
  assert.deepEqual(styleAfterReplace(body, drag.body, drag.at.line, 7)[0].style, 'paragraph');
});

test('F56: the Title line selected and typed over stays a Title', () => {
  const { document } = parseHTML('<!doctype html><html><body><div id="r"></div></body></html>');
  const root = document.getElementById('r');
  renderEditing(root, heading);
  // what the browser leaves after typing over the Title line's whole text: the same <h1>
  root.children[1].textContent = 'Kom langs, ontspan en geniet';
  assert.deepEqual(readBody(root), [
    heading[0],
    { style: 'title', text: [{ t: 'Kom langs, ontspan en geniet' }] },
  ]);
  assert.equal(root.children[1].tagName, 'H1');
});

test('F56: a new page has its own name (meta.title): typing its heading does not rename it', () => {
  const root = tempDir('f56-');
  const put = (f, data) => {
    const file = path.join(root, 'content/en', f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  put('pages/pag-t035.json', { version: 1, kind: 'page', id: 'pag-t035' });
  put('pages/pag-t036.json', { version: 1, kind: 'page', id: 'pag-t036' });
  put('../routes.json', { version: 1, routes: { '/': 'pag-t035', '/404/': 'pag-t036' } });
  const added = pagesOp(root, { op: 'add', slug: 'contact', title: 'Contact' });
  assert.equal(added.status, 200);
  const file = path.join(root, 'content/en', added.body.created[0]);
  const page = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(page.meta, { title: 'Contact' });
  assert.deepEqual(
    page.sections[0].widgets[0].body.map((l) => [l.style, l.text[0].t]),
    [['title', 'Contact']], // no Label line over it (F105)
  );
  // the heading typed: the panel and the tab title keep the page's name
  page.sections[0].widgets[0].body[0].text = [{ t: 'Kom langs, ontspan en geniet' }];
  const files = {
    [added.body.created[0]]: page,
    'routes.json': { version: 1, routes: { '/contact/': page.id } },
  };
  assert.equal(titleOf(files, 'contact'), 'Contact');
  // and the page is valid content
  assert.deepEqual(
    checkContent(added.body.created[0], JSON.parse(fs.readFileSync(file, 'utf8'))),
    [],
  );
});

// #125 in the editor's wiring (preview-edit.js): the caret line is kept when Ctrl+A is pressed,
// and the typed text takes its style. A stand-in selection plays the browser: it holds the
// anchor and focus the page leaves, and "Ctrl+A" sets it over the whole Text, as the browser's own
// select-all does after the key's handler has run.
test('#125: Text open on its Title line, Ctrl+A and typing "Hello" in the editor leaves one Title line "Hello"', async () => {
  globalThis.Element ??= class {};
  globalThis.document ??= {};
  globalThis.CSS ??= { escape: (s) => String(s) };
  const { createEdit } = await import('../src/editor/preview-edit.js');
  const { document } = parseHTML(
    '<!doctype html><html><body><div data-widget="wdg-1"><div id="t" data-edit="page.json#/body" data-edit-inline data-edit-type="rich"></div></div></body></html>',
  );
  const el = document.getElementById('t');
  el.focus = () => {};
  let body = structuredClone(heading);
  const store = {
    get: () => body,
    set: (_file, _ptr, next) => (body = next),
  };
  const sel = {
    anchorNode: null,
    anchorOffset: 0,
    focusNode: null,
    focusOffset: 0,
    get rangeCount() {
      return this.anchorNode ? 1 : 0;
    },
    setBaseAndExtent(an, ao, fn, fo) {
      Object.assign(this, { anchorNode: an, anchorOffset: ao, focusNode: fn, focusOffset: fo });
    },
  };
  const on = {};
  const doc = {
    addEventListener: (type, fn) => ((on[type] ??= []), on[type].push(fn)),
    createElement: (t) => document.createElement(t),
    querySelector: (q) => document.querySelector(q),
  };
  const fire = (type, e) => {
    const event = {
      target: el,
      preventDefault() {},
      stopPropagation() {},
      stopImmediatePropagation() {},
      ...e,
    };
    for (const fn of on[type] ?? []) fn(event);
    return event;
  };
  const edit = createEdit({
    store,
    emit: () => {},
    clicks: () => 'arrange',
    reveal: () => {},
    markApplied: () => {},
  });
  edit.connect(doc, { getSelection: () => sel });
  edit.attach();

  edit.startRich(el); // the caret goes to the end of the Text: the Title line
  fire('selectionchange');
  fire('keydown', { key: 'a', ctrlKey: true });
  // the browser's select-all, from the start of the first line to the end of the last
  const first = el.querySelector('[data-line]').firstChild;
  const last = [...el.querySelectorAll('[data-line]')].at(-1).lastChild;
  sel.setBaseAndExtent(first, 0, last, last.textContent.length);
  fire('selectionchange');
  fire('beforeinput', { inputType: 'insertText', data: 'Hello' });

  assert.deepEqual(body, [{ style: 'title', text: [{ t: 'Hello' }] }]);
});
