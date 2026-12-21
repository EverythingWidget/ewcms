import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_WIDGETS, widgetType } from '../../src/widgets/index.js';
import { divider } from '../../src/widgets/divider/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { newWidget, newSection, renderSections, setBase } from '../../src/render/layout/index.js';
import { roleSwatch } from '../../src/editor/lib/role-colors.js';

const html = (config) => String(divider.render({ config }, { routes: [], sources: {} }, {}));

const page = (config) => {
  const ids = new Set();
  const w = newWidget('divider', ids);
  return {
    version: 1,
    kind: 'page',
    id: 'pag-dv01',
    sections: [newSection(ids, [{ ...w, config: { ...w.config, ...config } }])],
  };
};

test('divider is a built-in widget', () => {
  assert.ok(BUILTIN_WIDGETS.includes(divider));
  assert.equal(widgetType('divider'), divider);
  assert.equal(divider.line, 'A dividing line');
  assert.deepEqual(
    divider.config.map((c) => c.key),
    ['direction', 'weight', 'color'],
  );
  assert.ok(divider.renderOnChange.includes('config.direction'));
  assert.ok(divider.renderOnChange.includes('config.weight'));
  assert.ok(divider.renderOnChange.includes('config.color'));
});

test('a Divider renders a horizontal rule by default, thin unless medium or thick', () => {
  for (const config of [undefined, {}, { weight: 'thin' }, { direction: 'horizontal', color: 'line' }])
    assert.equal(html(config), '<div class="divider"><hr class="divider__line" /></div>');
  assert.equal(
    html({ weight: 'medium' }),
    '<div class="divider"><hr class="divider__line divider__line--medium" /></div>',
  );
  assert.equal(
    html({ weight: 'thick' }),
    '<div class="divider"><hr class="divider__line divider__line--thick" /></div>',
  );
});

test('color adds text or accent modifier and falls back to default on unknown values', () => {
  assert.equal(
    html({ color: 'text' }),
    '<div class="divider"><hr class="divider__line divider__line--text" /></div>',
  );
  assert.equal(
    html({ color: 'accent' }),
    '<div class="divider"><hr class="divider__line divider__line--accent" /></div>',
  );
  assert.equal(
    html({ color: 'neon' }),
    '<div class="divider"><hr class="divider__line" /></div>',
  );
});

test('vertical direction adds modifier and aria-orientation while keeping weight and color', () => {
  assert.equal(
    html({ direction: 'vertical' }),
    '<div class="divider divider--vertical"><hr class="divider__line" aria-orientation="vertical" /></div>',
  );
  assert.equal(
    html({ direction: 'vertical', weight: 'medium', color: 'accent' }),
    '<div class="divider divider--vertical"><hr class="divider__line divider__line--medium divider__line--accent" aria-orientation="vertical" /></div>',
  );
  assert.equal(
    html({ direction: 'vertical', weight: 'thick', color: 'text' }),
    '<div class="divider divider--vertical"><hr class="divider__line divider__line--thick divider__line--text" aria-orientation="vertical" /></div>',
  );
  assert.equal(
    html({ direction: 'diagonal' }),
    '<div class="divider"><hr class="divider__line" /></div>',
  );
});

test('check accepts valid weight, direction and color, and rejects unknown values', () => {
  for (const weight of [undefined, 'thin', 'medium', 'thick'])
    assert.deepEqual(
      checkContent('pages/pag-dv01.json', page(weight === undefined ? {} : { weight })),
      [],
      String(weight),
    );
  for (const direction of [undefined, 'horizontal', 'vertical'])
    assert.deepEqual(
      checkContent('pages/pag-dv01.json', page(direction === undefined ? {} : { direction })),
      [],
      String(direction),
    );
  for (const color of [undefined, 'line', 'text', 'accent'])
    assert.deepEqual(
      checkContent('pages/pag-dv01.json', page(color === undefined ? {} : { color })),
      [],
      String(color),
    );
  assert.match(
    checkContent('pages/pag-dv01.json', page({ weight: 'huge' })).join('; '),
    /config\.weight.*one of thin, medium, thick/,
  );
  assert.match(
    checkContent('pages/pag-dv01.json', page({ direction: 'diagonal' })).join('; '),
    /config\.direction.*one of horizontal, vertical/,
  );
  assert.match(
    checkContent('pages/pag-dv01.json', page({ color: 'neon' })).join('; '),
    /config\.color.*one of line, text, accent/,
  );
});

test('vertical divider accepts rows in validation and renders at its placed row height', () => {
  const withRows = (config, baseRows, phoneRows) => {
    const ids = new Set();
    const w = newWidget('divider', ids);
    const widget = {
      ...w,
      config: { ...w.config, ...config },
      layout: {
        base: { ...w.layout.base, ...(baseRows !== undefined ? { rows: baseRows } : {}) },
        ...(phoneRows !== undefined ? { phone: { col: 1, span: 60, row: 1, rows: phoneRows } } : {}),
      },
    };
    return {
      widget,
      doc: {
        version: 1,
        kind: 'page',
        id: 'pag-dv01',
        sections: [newSection(ids, [widget])],
      },
    };
  };

  assert.deepEqual(checkContent('pages/pag-dv01.json', withRows({ direction: 'vertical' }, 20).doc), []);
  assert.deepEqual(
    checkContent('pages/pag-dv01.json', withRows({ direction: 'vertical' }, 20, 10).doc),
    [],
  );
  assert.match(
    checkContent('pages/pag-dv01.json', withRows({ direction: 'vertical' }, 0).doc).join('; '),
    /layout.base.rows.*whole number from 1/,
  );
  assert.match(
    checkContent('pages/pag-dv01.json', withRows({ direction: 'horizontal' }, 20).doc).join('; '),
    /layout.base.rows.*must be left out/,
  );

  const { widget, doc } = withRows({ direction: 'vertical' }, 20);
  const route = { id: 'pag-dv01', path: '/', page: 'page', title: '' };
  const out = renderSections({ routes: [route], sources: {} }, route, 'pages/pag-dv01.json', doc.sections);
  assert.match(out, /--rs:20/);
  assert.doesNotMatch(out, /wgt--auto/);
  assert.match(out, /aria-orientation="vertical"/);
  assert.match(out, /divider--vertical/);
  setBase(widget, { rows: 24 });
  assert.equal(widget.layout.base.rows, 24);
});

test('roleSwatch resolves line, text and accent from section role colors and page palette', () => {
  const theme = {
    palette: ['#111111', '#222222', '#333333', '#444444', '#555555'],
    roleColors: {
      light: { line: 3, text: '#102030', accent: 4, opacity: { line: 40 } },
      darkest: { line: 'transparent', text: 1, accent: 5 },
    },
  };
  assert.equal(roleSwatch(theme, 'light', 'line'), 'color-mix(in srgb, #333333 40%, transparent)');
  assert.equal(roleSwatch(theme, 'light', 'text'), '#102030');
  assert.equal(roleSwatch(theme, 'light', 'accent'), '#444444');
  assert.equal(
    roleSwatch(theme, 'light', 'accent', { palette: [null, null, null, '#abcdef', null] }),
    '#abcdef',
  );
  assert.equal(roleSwatch(theme, 'darkest', 'line'), 'transparent');
  assert.equal(roleSwatch(theme, 'darkest', 'accent'), '#555555');
});
