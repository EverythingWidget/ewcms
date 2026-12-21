import { test, after } from 'node:test';
import { load, cleanup, document as domDoc, window as domWin } from '../helpers/dom.mjs';

after(cleanup);
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import {
  readBody,
  renderEditing,
  posOf,
  pointOf,
  isCaret,
  oneLineSelection,
  styleAfterReplace,
} from '../../src/editor/preview/rich.js';
import { checkBody, htmlLines, renderBody } from '../../src/render/text.js';
import { isSafeHref } from '../../src/render/hrefs.js';

const dom = (inner = '') => {
  const { document } = parseHTML(
    `<!doctype html><html><body><div id="r">${inner}</div></body></html>`,
  );
  return document.getElementById('r');
};

const body = [
  { style: 'title', text: [{ t: 'Hi ' }, { t: 'there', marks: ['b', 'i'] }] },
  {
    style: 'paragraph',
    text: [
      { t: 'By ' },
      { property: 'name', format: '{value}!' },
      { t: ' a\nb ' },
      { t: 'link', link: { page: 'pag-abcd' } },
      { property: 'people' },
    ],
  },
  { style: 'small', text: [] },
];

test('rich: rendered for editing and read back: the same body', () => {
  const root = dom();
  renderEditing(root, body);
  assert.deepEqual(readBody(root), body);
  assert.match(
    root.innerHTML,
    /data-property="name" data-format="\{value\}!" contenteditable="false">\{name\}</,
  );
  assert.match(root.innerHTML, /contenteditable="false">\{people\}</);
  assert.match(
    root.innerHTML,
    /<a href="#" data-ts-link="\{&quot;page&quot;:&quot;pag-abcd&quot;\}">link<\/a>/,
  );
});

test('rich: the site HTML has the URL only, no link data', () => {
  const html = renderBody(body, { href: () => '/x/' });
  assert.match(html, /<a href="\/x\/">link<\/a>/);
  assert.doesNotMatch(html, /data-ts-link|data-link|pag-abcd/);
});

test('rich: what the browser types is read clean', () => {
  const root = dom(
    '<h1 data-line="title">A<b>B</b><span style="color:red">C</span><br></h1>' +
      '<p data-line="paragraph">x<br>y<i>z</i><a href="javascript:x">bad</a><a href="/ok/">ok</a></p>' +
      '<div>loose</div>',
  );
  assert.deepEqual(readBody(root), [
    { style: 'title', text: [{ t: 'A' }, { t: 'B', marks: ['b'] }, { t: 'C' }] },
    {
      style: 'paragraph',
      text: [
        { t: 'x\ny' },
        { t: 'z', marks: ['i'] },
        { t: 'bad' },
        { t: 'ok', link: { href: '/ok/' } },
      ],
    },
    { style: 'paragraph', text: [{ t: 'loose' }] },
  ]);
});

test('rich: DOM points and model positions (a chip counts one, a break one)', () => {
  const root = dom();
  renderEditing(root, body);
  const p = root.children[1];
  const chip = p.querySelector('[data-property]');
  const after = chip.nextSibling;
  assert.deepEqual(posOf(root, after, 1), { line: 1, at: 5 });
  assert.deepEqual(posOf(root, chip.firstChild, 2), { line: 1, at: 4 });
  const [n, o] = pointOf(root, { line: 1, at: 5 });
  assert.equal(n, after);
  assert.equal(o, 1);
  assert.deepEqual(posOf(root, ...pointOf(root, { line: 0, at: 4 })), { line: 0, at: 4 });
  assert.deepEqual(posOf(root, ...pointOf(root, { line: 2, at: 0 })), { line: 2, at: 0 });
  assert.equal(isCaret({ from: { line: 1, at: 2 }, to: { line: 1, at: 2 } }), true);
});

test('rich: pasted HTML parsed by a DOM: lines, marks, safe links only', () => {
  const { document } = parseHTML(
    '<html><body><style>p{}</style><h2 style="font-size:40px">Head</h2>' +
      '<p>One <strong>b</strong> <em>i</em><br>two <a href="https://x.nl">x</a> <a href="javascript:y">y</a></p>' +
      '<div><div>Nested</div></div></body></html>',
  );
  assert.deepEqual(htmlLines(document.body, isSafeHref), [
    { style: 'paragraph', text: [{ t: 'Head' }] },
    {
      style: 'paragraph',
      text: [
        { t: 'One ' },
        { t: 'b', marks: ['b'] },
        { t: ' ' },
        { t: 'i', marks: ['i'] },
        { t: '\ntwo ' },
        { t: 'x', link: { href: 'https://x.nl' } },
        { t: ' y' },
      ],
    },
    { style: 'paragraph', text: [{ t: 'Nested' }] },
  ]);
});

test('rich: a triple click (to the next line, offset 0) stays on its own line (F25)', () => {
  const root = dom();
  renderEditing(root, body);
  assert.deepEqual(posOf(root, root.children[1], 0), { line: 1, at: 0 });
  assert.deepEqual(posOf(root, root.children[0], 1), { line: 0, at: 3 });
  const sel = { from: { line: 0, at: 0 }, to: { line: 1, at: 0 } };
  assert.deepEqual(oneLineSelection(sel, body), {
    from: { line: 0, at: 0 },
    to: { line: 0, at: 8 },
  });
  assert.deepEqual(oneLineSelection({ from: sel.to, to: sel.from }, body).to, { line: 0, at: 8 });
  assert.equal(oneLineSelection({ from: { line: 0, at: 0 }, to: { line: 1, at: 2 } }, body), null);
  assert.equal(oneLineSelection({ from: { line: 0, at: 1 }, to: { line: 0, at: 4 } }, body), null);
});

test("#125: typing over several lines keeps the caret line's style, with its list", () => {
  const body = [
    { style: 'paragraph', text: [{ t: 'Intro' }] },
    { style: 'paragraph', list: 'bullet', text: [{ t: 'One' }] },
    { style: 'title', text: [{ t: 'End' }] },
  ];
  const left = [{ style: 'paragraph', text: [{ t: 'X' }] }];
  assert.deepEqual(styleAfterReplace(body, left, 0, 1), [
    { style: 'paragraph', list: 'bullet', text: [{ t: 'X' }] },
  ]);
  assert.deepEqual(
    styleAfterReplace(body, [{ style: 'paragraph', list: 'bullet', text: [{ t: 'X' }] }], 0, 2),
    [{ style: 'title', text: [{ t: 'X' }] }],
  );
});

test('readBody round-trips data-align and omits align for left', () => {
  const body = [
    { style: 'paragraph', text: [{ t: 'left' }] },
    { style: 'heading', align: 'center', text: [{ t: 'mid' }] },
    { style: 'paragraph', align: 'right', text: [{ t: 'end' }] },
  ];
  assert.deepEqual(readBody(dom(renderBody(body, { editing: true }))), body);
});

test('rich: renderEditing and readBody round-trip strikethrough, quote, and list indent', () => {
  const sample = [
    { style: 'heading', text: [{ t: 'Post ' }, { t: 'old', marks: ['b', 's'] }] },
    { style: 'paragraph', quote: true, text: [{ t: 'A quoted line' }] },
    { style: 'paragraph', list: 'bullet', text: [{ t: 'Top' }] },
    { style: 'paragraph', list: 'bullet', indent: 2, text: [{ t: 'Nested' }] },
  ];
  const root = dom();
  renderEditing(root, sample);
  const back = readBody(root);
  assert.deepEqual(back, sample);
  assert.deepEqual(checkBody(back), []);
});

test('rich: htmlLines parses <s>, <blockquote>, and nested lists into valid bodies', () => {
  const { document } = parseHTML(
    '<html><body><blockquote><p>Wise <del>old</del> words</p></blockquote>' +
      '<ul><li>Top<ul><li>Child</li></ul></li></ul></body></html>',
  );
  const parsed = htmlLines(document.body, isSafeHref);
  assert.deepEqual(parsed, [
    {
      style: 'paragraph',
      quote: true,
      text: [{ t: 'Wise ' }, { t: 'old', marks: ['s'] }, { t: ' words' }],
    },
    { style: 'paragraph', list: 'bullet', text: [{ t: 'Top' }] },
    { style: 'paragraph', list: 'bullet', indent: 1, text: [{ t: 'Child' }] },
  ]);
  assert.deepEqual(checkBody(parsed), []);
});

test('RichField edits via toolbar (style, quote, list, indent/outdent, clear formatting) produce valid bodies', async () => {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: domWin.addEventListener.bind(domWin),
    removeEventListener: domWin.removeEventListener.bind(domWin),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  const { Component, mount, unmount, flushSync } = await load('fields/RichField.svelte');
  let latest = [{ style: 'paragraph', text: [{ t: 'Hello world', marks: ['b', 's'] }] }];
  const target = domDoc.createElement('div');
  domDoc.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      label: 'Body',
      get value() {
        return latest;
      },
      onvalue(v) {
        latest = v;
      },
    },
  });
  flushSync();
  try {
    const styleBtn = target.querySelector('button[aria-label="Text style"]');
    assert.ok(styleBtn, 'style selector rendered');
    styleBtn.click();
    flushSync();
    const headingOpt = [...domDoc.querySelectorAll('[role="option"]')].find(
      (el) => el.textContent.trim() === 'Heading',
    );
    assert.ok(headingOpt, 'Heading option rendered');
    headingOpt.click();
    flushSync();
    assert.equal(latest[0].style, 'heading');
    assert.deepEqual(checkBody(latest), []);

    target.querySelector('button[aria-label="Blockquote"]').click();
    flushSync();
    assert.equal(latest[0].quote, true);
    assert.deepEqual(checkBody(latest), []);

    target.querySelector('button[aria-label="Bullet list"]').click();
    flushSync();
    assert.equal(latest[0].list, 'bullet');
    assert.equal(latest[0].quote, undefined);
    assert.deepEqual(checkBody(latest), []);

    target.querySelector('button[aria-label="Indent"]').click();
    flushSync();
    assert.equal(latest[0].indent, 1);
    assert.deepEqual(checkBody(latest), []);

    target.querySelector('button[aria-label="Outdent"]').click();
    flushSync();
    assert.equal(latest[0].indent, undefined);
    assert.deepEqual(checkBody(latest), []);

    target.querySelector('button[aria-label="Clear formatting"]').click();
    flushSync();
    assert.deepEqual(latest, [{ style: 'paragraph', text: [{ t: 'Hello world' }] }]);
    assert.deepEqual(checkBody(latest), []);
  } finally {
    await unmount(app);
    target.remove();
  }
});
