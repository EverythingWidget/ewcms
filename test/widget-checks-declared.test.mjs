// #19: each widget type declares its own checks (src/widgets/index.js has the format):
// validate.js, layout/bindings.js, layout/missing.js and editor/lib/template-origin.js ask the
// declaration and never name a type, so a site's own widget gets the same checks as a built-in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import { checkContent } from '../src/render/validate.js';
import { bindingProblems } from '../src/render/layout/bindings.js';
import { goneOf } from '../src/render/layout/missing.js';
import { listUses } from '../src/editor/lib/template-origin.js';
import {
  BUILTIN_WIDGETS,
  RETIRED_TEMPLATE_WIDGETS,
  TEMPLATE_WIDGETS,
  WIDGET_TYPES,
  registerWidgets,
  widgetType,
} from '../src/widgets/index.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TPL = 'templates/tpl-card.json';
const tpl = (widgets) => template({ name: 'Card', widgets: onGrid(widgets) });
const problems = (widgets) => checkContent(TPL, tpl(widgets));

// a site's own widget declaring every hook
const quote = {
  type: 'x-quote',
  label: 'Quote',
  render: () => '<div></div>',
  renderOnChange: [],
  settings: [{ key: 'cite', label: 'Cite' }],
  goneIfEmpty: ['cite'],
  inTemplate: {
    source: true,
    join: true,
    check: (w, at) => (w.cite === 'bad' ? [`${at}: a quote's cite can't be "bad"`] : []),
  },
  checkBindings: (content, w, problem) => problem('warn', `quote ${w.id} checked`),
  templateOf: (w) => w.config?.uses,
};
registerWidgets([quote], 'test');

test("a site's widget: its declared template check, source, join and template use", () => {
  const w = { type: 'x-quote', cite: 'bad', join: ' · ', source: { mode: 'item', from: 'x' } };
  const out = problems([w]).join('\n');
  assert.match(out, /a quote's cite can't be "bad"/);
  assert.doesNotMatch(out, /no "source" in a template/);
  assert.doesNotMatch(out, /\.join: only/);
  const files = {
    'pages/index.json': {
      sections: [{ widgets: [{ type: 'x-quote', config: { uses: 'tpl-card' } }] }],
    },
  };
  assert.equal(listUses(files, 'tpl-card'), 1);
});

test("a site's widget: gone when a goneIfEmpty value comes out empty; its binding check runs", () => {
  const w = { id: 'wdg-q001', type: 'x-quote', cite: [{ property: 'by' }] };
  assert.equal(goneOf(w, quote, { item: { by: '' } }).all, true);
  assert.equal(goneOf(w, quote, { item: { by: 'Noor' } }).all, false);
  const content = { pages: { home: { sections: [{ id: 'sec-q001', widgets: [w] }] } } };
  const out = bindingProblems(content, { types: WIDGET_TYPES });
  assert.ok(out.some((p) => p.level === 'warn' && /quote wdg-q001 checked/.test(p.message)));
});

test('the built-ins keep their checks, now declared on them', () => {
  // a Text: one line on a template; only it stores "join", only a Button "itemLink"
  const line = (t) => ({ style: 'paragraph', text: [{ t }] });
  assert.match(problems([{ type: 'text', body: [line('a'), line('b')] }]).join(), /has one line/);
  assert.match(problems([{ type: 'image', src: '', join: ', ' }]).join(), /\.join: only a text's/);
  assert.match(
    problems([{ type: 'text', body: [line('a')], itemLink: true }]).join(),
    /itemLink: only a button's/,
  );
  assert.doesNotMatch(
    problems([{ type: 'button', label: 'Go', itemLink: true }]).join(),
    /itemLink/,
  );
  // only an inner List takes a source
  const src = { mode: 'item', from: 'people' };
  assert.match(
    problems([{ type: 'image', src: '', source: src }]).join(),
    /no "source" in a template/,
  );
  assert.match(
    problems([{ type: 'list', config: { bogus: 1 } }]).join(),
    /config\.bogus is not an inner List setting/,
  );
  // Summary and details: its own keys only; the old Side by side and toggle: gone
  assert.match(
    problems([{ type: 'details', extra: 1 }]).join(),
    /Summary and details has only id, .* and config \(not extra\)/,
  );
  assert.match(problems([{ type: 'sideBySide' }]).join(), /Side by side is gone/);
  assert.match(problems([{ type: 'toggle' }]).join(), /the toggle is gone/);
  assert.deepEqual(Object.keys(RETIRED_TEMPLATE_WIDGETS), ['sideBySide', 'toggle']);
  // a Button: an empty bound label or link is enough to leave it out
  const button = {
    id: 'wdg-b001',
    type: 'button',
    label: 'Go',
    config: { link: [{ property: 'url' }] },
  };
  assert.equal(goneOf(button, widgetType('button'), { item: { url: '' } }).all, true);
  assert.equal(goneOf(button, widgetType('button'), { item: { url: '/x/' } }).all, false);
  // a List: the template it uses counts
  const files = {
    'pages/index.json': {
      sections: [{ widgets: [{ type: 'list', config: { template: 'tpl-card' } }] }],
    },
  };
  assert.equal(listUses(files, 'tpl-card'), 1);
});

test('guard: the shared checks never branch on a widget type', () => {
  const names = [
    ...BUILTIN_WIDGETS.map((d) => d.type),
    ...TEMPLATE_WIDGETS.map((d) => d.type),
    ...Object.keys(RETIRED_TEMPLATE_WIDGETS),
  ];
  const any = names.join('|');
  // a widget (widget, w, value, its def) compared by its type with a name, or a list of names
  // (a setting's own type, 'text' or 'image', is not a widget's: u.type, f.type, def.list)
  const nameCheck = new RegExp(
    `\\b(widget|w|value|def|t)\\??\\.type\\s*(===|!==)\\s*'(${any})'|'(${any})'\\s*(===|!==)\\s*(widget|w|value)\\??\\.type|case '(${any})'|\\['(${any})'\\s*,[^\\]]*\\]\\s*\\.includes`,
  );
  const code = (src) =>
    src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
  for (const f of [
    'src/render/validate.js',
    'src/render/layout/bindings.js',
    'src/render/layout/missing.js',
    'src/editor/lib/template-origin.js',
  ]) {
    const src = code(read(f));
    assert.doesNotMatch(src, nameCheck, f);
    assert.doesNotMatch(src, /widgets\/list\/(custom|carousel)\.js/, `${f}: a List's own module`);
  }
});
