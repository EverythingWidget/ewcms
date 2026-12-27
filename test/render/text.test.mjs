import { test } from 'node:test';
import assert from 'node:assert/strict';
import textWidget from '../../src/widgets/text/index.js';
import {
  checkBody,
  clearFormatting,
  indentList,
  toggleQuote,
  plainText,
  lineText,
  bodyOf,
  renderBody,
  typedProperty,
  tidyRuns,
  hasMark,
  toggleMark,
  setLink,
  linkIn,
  setStyle,
  insertRun,
  splitLine,
  tidyBody,
} from '../../src/render/text.js';
import { segmentText } from '../../src/render/layout/segments.js';

const at = (line, a) => ({ line, at: a });
const body = [
  { style: 'title', text: [{ t: 'Hello ' }, { t: 'world', marks: ['b'] }] },
  { style: 'paragraph', text: [{ t: 'By ' }, { property: 'name', format: '{value}!' }] },
];

test('text: a body is checked line by line, run by run', () => {
  assert.deepEqual(checkBody(body), []);
  assert.match(checkBody('x')[0], /"body" must be a list of lines/);
  assert.deepEqual(
    checkBody([
      {
        style: 'huge',
        text: [{ t: 'a', marks: ['u'] }, { property: 'a b' }, { count: { source: 'x' } }, {}],
      },
    ]),
    [
      '"body.0.style" must be one of title, heading, subheading, statement, paragraph, label, small',
      '"body.0.text.0.marks" must be a list of b, i, s',
      '"body.0.text.1.property" must be a property name',
      '"body.0.text.2": a count is a property now: { "property": "<source>" } shows its length',
      '"body.0.text.3" must be { t } or { property }',
    ],
  );
  assert.match(
    checkBody([{ style: 'title', text: [{ property: 'a', format: 'x' }] }])[0],
    /{value}/,
  );
});

test('text: plain text, a page title, a body from text', () => {
  assert.equal(
    plainText(body, (r) => `<${r.property}>`),
    'Hello world\nBy <name>',
  );
  assert.equal(lineText(body, 'title'), 'Hello world');
  assert.equal(lineText(body, 'label'), undefined);
  assert.equal(lineText(body, 'paragraph'), undefined);
  assert.deepEqual(bodyOf('a\n\n b '), [
    { style: 'paragraph', text: [{ t: 'a' }] },
    { style: 'paragraph', text: [{ t: 'b' }] },
  ]);
});

test('text: rendered safe; chips show values, or their names while editing', () => {
  const value = (r) => segmentText(r, { item: { name: 'Ann<' } });
  const out = renderBody(body, { value });
  assert.match(
    out,
    /^<h1 class="ts ts--title" data-line="title">Hello <strong>world<\/strong><\/h1>/,
  );
  assert.match(
    out,
    /<span class="ts__chip" data-property="name" data-format="\{value\}!">Ann&lt;!<\/span>/,
  );
  const ed = renderBody(body, { value, editing: true });
  assert.match(
    ed,
    /data-property="name" data-format="\{value\}!" contenteditable="false">\{name\}</,
  );
  const known = (n) => n !== 'name';
  assert.match(
    renderBody(body, { value, editing: true, known }),
    /data-property="name"[^>]* data-unknown/,
  );
  const more = renderBody(
    [
      { style: 'small', text: [{ t: '<b>', link: { href: '/x/' } }] },
      { style: 'heading', text: [] },
    ],
    { href: (l) => l.href },
  );
  assert.match(more, /<p class="ts ts--small"[^>]*><a href="\/x\/"[^>]*>&lt;b&gt;<\/a><\/p>/);
  assert.match(more, /<h2 class="ts ts--heading" data-line="heading"><br><\/h2>/);
  assert.match(renderBody([{ style: 'x', text: [] }]), /ts--paragraph/);
  assert.match(renderBody(undefined), /^<p class="ts ts--paragraph"/);
  assert.doesNotMatch(
    renderBody([{ style: 'title', text: [{ property: 'n' }] }], { value }),
    /chip/,
  );
  const sources = { projects: Array(7).fill({}) };
  assert.match(
    renderBody([{ style: 'title', text: [{ t: 'Projects ' }, { property: 'projects.@count' }] }], {
      value: (r) => segmentText(r, { sources }),
    }),
    /Projects <span class="ts__chip" data-property="projects.@count">7<\/span>/,
  );
});

test('text: marks and links over a selection, cut at its ends; tidy runs', () => {
  const b = toggleMark(body, at(0, 2), at(0, 8), 'i');
  assert.deepEqual(b[0].text, [
    { t: 'He' },
    { t: 'llo ', marks: ['i'] },
    { t: 'wo', marks: ['b', 'i'] },
    { t: 'rld', marks: ['b'] },
  ]);
  assert.equal(hasMark(b, at(0, 2), at(0, 6), 'i'), true);
  assert.equal(hasMark(b, at(0, 2), at(0, 2), 'i'), false);
  assert.deepEqual(toggleMark(b, at(0, 8), at(0, 2), 'i'), body);
  const l = setLink(body, at(0, 6), at(1, 4), { href: '/a/' });
  assert.deepEqual(l[1].text, [{ t: 'By ', link: { href: '/a/' } }, body[1].text[1]]);
  assert.deepEqual(linkIn(l, at(1, 0), at(1, 1)), { href: '/a/' });
  assert.deepEqual(setLink(l, at(0, 0), at(1, 4), null), body);
  assert.deepEqual(tidyRuns([{ t: 'a' }, { t: '' }, { t: 'b' }, { property: 'x' }]), [
    { t: 'ab' },
    { property: 'x' },
  ]);
});

test('text: a line style, a chip put in, a line split', () => {
  assert.equal(setStyle(body, 1, 'small')[1].style, 'small');
  assert.equal(setStyle(body, 1, 'nope')[1].style, 'paragraph');
  assert.deepEqual(setStyle([], 0, 'title'), [{ style: 'title', text: [] }]);
  assert.deepEqual(insertRun(body, at(0, 5), { property: 'x' })[0].text, [
    { t: 'Hello' },
    { property: 'x' },
    { t: ' ' },
    { t: 'world', marks: ['b'] },
  ]);
  const s = splitLine(body, at(0, 3));
  assert.deepEqual(s.slice(0, 2), [
    { style: 'title', text: [{ t: 'Hel' }] },
    { style: 'title', text: [{ t: 'lo ' }, { t: 'world', marks: ['b'] }] },
  ]);
  assert.deepEqual(tidyBody([{ text: [{ t: '' }] }, null]), [
    { style: 'paragraph', text: [] },
    { style: 'paragraph', text: [] },
  ]);
});

test('text: Enter at the end of a title-like line starts a Paragraph; mid-line keeps the style', () => {
  const b = [{ style: 'title', text: [{ t: 'Hello' }] }];
  assert.deepEqual(splitLine(b, { line: 0, at: 5 })[1], { style: 'paragraph', text: [] });
  assert.deepEqual(splitLine(b, { line: 0, at: 2 })[1], { style: 'title', text: [{ t: 'llo' }] });
  for (const style of ['heading', 'subheading', 'statement', 'label'])
    assert.equal(
      splitLine([{ style, text: [{ t: 'x' }] }], { line: 0, at: 1 })[1].style,
      'paragraph',
    );
  for (const style of ['paragraph', 'small'])
    assert.equal(splitLine([{ style, text: [{ t: 'x' }] }], { line: 0, at: 1 })[1].style, style);
  assert.equal(splitLine([{ style: 'title', text: [] }], { line: 0, at: 0 })[1].style, 'title');
});

test('text: a typed {name} becomes the chip + Field puts in; {{name} stays text', () => {
  const line = (t) => [{ style: 'paragraph', text: [{ t }] }];
  const typed = typedProperty(line('By {name}'), at(0, 9));
  assert.deepEqual(typed.body[0].text, [{ t: 'By ' }, { property: 'name' }]);
  assert.deepEqual(typed.at, at(0, 4));
  assert.deepEqual(
    insertRun(line('By '), at(0, 3), { property: 'name' })[0].text,
    typed.body[0].text,
  );
  assert.deepEqual(typedProperty(line('{{name}'), at(0, 7)).body[0].text, [{ t: '{name}' }]);
  assert.equal(typedProperty(line('no field'), at(0, 8)), null);
  assert.equal(typedProperty(line('{a b}'), at(0, 5)), null);
});

import {
  setLineAlign as alignLine,
  checkBody as check,
  renderBody as render,
} from '../../src/render/text.js';

test('checkBody accepts center/right or omitted align and rejects others', () => {
  const line = (extra) => [{ style: 'paragraph', ...extra, text: [{ t: 'Hi' }] }];
  assert.deepEqual(check(line({})), []);
  assert.deepEqual(check(line({ align: 'center' })), []);
  assert.deepEqual(check(line({ align: 'right' })), []);
  assert.equal(check(line({ align: 'left' })).length, 1);
  assert.equal(check(line({ align: 'middle' })).length, 1);
});

test('renderBody emits data-align only for center and right', () => {
  const html = render([
    { style: 'paragraph', text: [{ t: 'a' }] },
    { style: 'heading', align: 'center', text: [{ t: 'b' }] },
    { style: 'paragraph', align: 'right', text: [{ t: 'c' }] },
  ]);
  assert.equal((html.match(/data-align/g) || []).length, 2);
  assert.match(html, /data-align="center"[^>]*>b</);
  assert.match(html, /data-align="right"[^>]*>c</);
});

test('setLineAlign changes only its own line and left removes align', () => {
  const body = [
    { style: 'paragraph', text: [{ t: 'a' }] },
    { style: 'paragraph', align: 'right', text: [{ t: 'b' }] },
  ];
  const centred = alignLine(body, 0, 'center');
  assert.deepEqual(centred, [
    { style: 'paragraph', align: 'center', text: [{ t: 'a' }] },
    { style: 'paragraph', align: 'right', text: [{ t: 'b' }] },
  ]);
  assert.deepEqual(alignLine(centred, 1, 'left')[1], { style: 'paragraph', text: [{ t: 'b' }] });
  assert.equal(body[0].align, undefined);
});

test('checkBody accepts s mark, quote: true, and indent 1..3 on list lines; rejects invalid combinations', () => {
  assert.deepEqual(
    checkBody([
      { style: 'paragraph', text: [{ t: 'struck', marks: ['b', 'i', 's'] }] },
      { style: 'subheading', quote: true, text: [{ t: 'Quoted' }] },
      { style: 'paragraph', list: 'bullet', text: [{ t: 'Top' }] },
      { style: 'paragraph', list: 'bullet', indent: 1, text: [{ t: 'One' }] },
      { style: 'paragraph', list: 'number', indent: 3, text: [{ t: 'Three' }] },
    ]),
    [],
  );
  assert.match(
    checkBody([{ style: 'paragraph', indent: 1, text: [{ t: 'x' }] }])[0],
    /only allowed on a list line/,
  );
  assert.match(
    checkBody([{ style: 'paragraph', list: 'bullet', indent: 0, text: [{ t: 'x' }] }])[0],
    /whole number from 1 to 3/,
  );
  assert.match(
    checkBody([{ style: 'paragraph', list: 'bullet', indent: 4, text: [{ t: 'x' }] }])[0],
    /whole number from 1 to 3/,
  );
  assert.match(
    checkBody([{ style: 'paragraph', list: 'bullet', quote: true, text: [{ t: 'x' }] }])[0],
    /"quote" and "list" cannot be used together/,
  );
  assert.match(
    checkBody([{ style: 'paragraph', quote: false, text: [{ t: 'x' }] }])[0],
    /"body\.0\.quote" must be true/,
  );
});

test('renderBody renders <s>, consecutive quote lines in one <blockquote>, and nested <ul>/<ol> by indent', () => {
  const html = renderBody(
    [
      { style: 'paragraph', text: [{ t: 'old', marks: ['s'] }] },
      { style: 'paragraph', quote: true, text: [{ t: 'Q1' }] },
      { style: 'subheading', quote: true, text: [{ t: 'Q2' }] },
      { style: 'paragraph', list: 'bullet', text: [{ t: 'A' }] },
      { style: 'paragraph', list: 'bullet', indent: 1, text: [{ t: 'B' }] },
      { style: 'paragraph', list: 'number', indent: 2, text: [{ t: 'C' }] },
      { style: 'paragraph', list: 'bullet', text: [{ t: 'D' }] },
    ],
    { href: (l) => l.href },
  );
  assert.match(html, /<s>old<\/s>/);
  assert.equal((html.match(/<blockquote/g) || []).length, 1);
  assert.match(html, /<blockquote[^>]*><p[^>]*>Q1<\/p><h3[^>]*>Q2<\/h3><\/blockquote>/);
  assert.match(html, /<ul[^>]*><li[^>]*>A<ul[^>]*><li[^>]*>B<ol[^>]*><li[^>]*>C<\/li><\/ol><\/li><\/ul><\/li><li[^>]*>D<\/li><\/ul>/);
});

test('toggleMark s, toggleQuote, indentList, and clearFormatting work cleanly', () => {
  const start = [
    {
      style: 'heading',
      quote: true,
      align: 'center',
      text: [
        { t: 'Hello ', marks: ['b', 's'], link: { href: 'https://example.com' } },
        { t: 'world', marks: ['i'] },
      ],
    },
  ];
  const clearedSel = clearFormatting(start, { line: 0, at: 0 }, { line: 0, at: 6 });
  assert.deepEqual(clearedSel, [
    { style: 'paragraph', text: [{ t: 'Hello ' }, { t: 'world', marks: ['i'] }] },
  ]);
  const clearedCaret = clearFormatting(start, { line: 0, at: 2 }, { line: 0, at: 2 });
  assert.deepEqual(clearedCaret, [{ style: 'paragraph', text: [{ t: 'Hello world' }] }]);

  const quoted = toggleQuote(
    [{ style: 'paragraph', list: 'bullet', indent: 2, text: [{ t: 'Item' }] }],
    { line: 0, at: 0 },
    { line: 0, at: 4 },
  );
  assert.deepEqual(quoted, [{ style: 'paragraph', quote: true, text: [{ t: 'Item' }] }]);
  assert.deepEqual(toggleQuote(quoted, { line: 0, at: 0 }, { line: 0, at: 4 }), [
    { style: 'paragraph', text: [{ t: 'Item' }] },
  ]);

  const list = [{ style: 'paragraph', list: 'bullet', text: [{ t: 'Item' }] }];
  const in1 = indentList(list, { line: 0, at: 0 }, { line: 0, at: 0 }, 1);
  assert.equal(in1[0].indent, 1);
  const in3 = indentList(in1, { line: 0, at: 0 }, { line: 0, at: 0 }, 5);
  assert.equal(in3[0].indent, 3);
  const out0 = indentList(in3, { line: 0, at: 0 }, { line: 0, at: 0 }, -5);
  assert.equal(out0[0].indent, undefined);
});

test('Text widget bound to a Source item rich property renders full HTML while plain text renders unchanged', () => {
  const ctx = {
    pages: {},
    sources: {
      posts: [
        {
          id: 'launch',
          title: 'Launch Day',
          body: [
            { style: 'heading', text: [{ t: 'Release Notes' }] },
            {
              style: 'paragraph',
              text: [
                { t: 'Bold', marks: ['b'] },
                { t: ' ' },
                { t: 'italic', marks: ['i'] },
                { t: ' ' },
                { t: 'struck', marks: ['s'] },
                { t: ' ' },
                { t: 'docs', link: { href: 'https://example.com' } },
              ],
            },
            { style: 'paragraph', quote: true, text: [{ t: 'Ship it.' }] },
            { style: 'paragraph', list: 'bullet', text: [{ t: 'One' }] },
            { style: 'paragraph', list: 'bullet', indent: 1, text: [{ t: 'Two' }] },
          ],
        },
      ],
    },
    schemas: {
      posts: {
        label: 'Posts',
        title: 'title',
        properties: [
          { key: 'title', label: 'Title', type: 'text' },
          { key: 'body', label: 'Body', type: 'rich' },
        ],
      },
    },
  };
  const widget = {
    source: 'posts',
    item: ctx.sources.posts[0],
    ed: () => '',
  };
  const richHtml = textWidget.render(
    { body: [{ style: 'paragraph', text: [{ property: 'body' }] }], config: {} },
    ctx,
    widget,
  );
  assert.match(richHtml, /<h2[^>]*>Release Notes<\/h2>/);
  assert.match(richHtml, /<strong>Bold<\/strong>/);
  assert.match(richHtml, /<em>italic<\/em>/);
  assert.match(richHtml, /<s>struck<\/s>/);
  assert.match(
    richHtml,
    /<a href="https:\/\/example\.com" target="_blank" rel="noopener">docs<\/a>/,
  );
  assert.match(richHtml, /<blockquote[^>]*><p[^>]*>Ship it\.<\/p><\/blockquote>/);
  assert.match(richHtml, /<ul[^>]*><li[^>]*>One<ul[^>]*><li[^>]*>Two<\/li><\/ul><\/li><\/ul>/);

  const plainHtml = textWidget.render(
    { body: [{ style: 'title', text: [{ property: 'title' }] }], config: {} },
    ctx,
    widget,
  );
  assert.match(plainHtml, /<h1[^>]*><span[^>]*>Launch Day<\/span><\/h1>/);
});
