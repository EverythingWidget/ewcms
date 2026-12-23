import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPE_SCALE,
  TYPE_VARS,
  TYPE_RESERVED,
  TYPE_FONT_OF,
  TEXT_STYLES,
  checkType,
  fontsOf,
  typeFontWarnings,
  typeOf,
  typeVarList,
  typeVars,
} from '../../src/render/layout/type.js';
import {
  SPECIMEN_PAGE,
  TYPE_SPECIMEN,
  isTypeSpecimen,
  specimenPage,
  typeSpecimen,
} from '../../src/render/layout/type-specimen.js';
import { LINE_STYLES } from '../../src/render/text.js';
import { checkContent } from '../../src/render/check/validate.js';
import { checkTheme } from '../../src/render/theme/theme.js';
import { IN_PLACE, needsReload, siteKey } from '../../src/editor/lib/needs-reload.js';
import { applyThemeVars, themeStyleText } from '../../src/editor/theme-vars.js';
import { HEADER, SITE, THEME, pageFile } from '../../src/render/content/files.js';
import { editorRender } from '../helpers/editor-render.mjs';
import * as render from '../../src/render/render.js';
import { SITE_A } from '../fixtures/index.mjs';

const site = (more) => ({ version: 1, name: 'x', url: 'https://x.test', ...more });

test('typeOf / typeVars: only what theme.json typography sets, valid numbers only', () => {
  assert.deepEqual(typeOf({}), {});
  assert.equal(typeVars({}), '');
  assert.deepEqual(typeOf({ type: { heading: { min: 40 } } }), {});
  const s = {
    typography: { heading: { min: 40, line: 1.1 }, small: { max: 14 }, huge: { min: 9 } },
  };
  assert.deepEqual(typeOf(s), { heading: { min: 40, line: 1.1 }, small: { max: 14 } });
  assert.equal(
    typeVars(s),
    '--type-heading-min: 40px; --type-heading-lh: 1.1; --type-small-max: 14px',
  );
  assert.deepEqual(typeVarList({ typography: { title: { min: 'big', max: 0, line: 0.9 } } }), [
    ['--type-title-lh', '0.9'],
  ]);
  assert.equal(TYPE_VARS.length, Object.keys(TYPE_SCALE).length * 7 + TYPE_RESERVED.fonts.length + 13);
  assert.ok(TYPE_VARS.includes('--f-display') && TYPE_VARS.includes('--type-heading-font'));
});

test('checkType: styles, keys, numbers, min not over max (theme.json typography)', () => {
  assert.deepEqual(checkType(undefined), []);
  assert.deepEqual(checkType({ heading: { min: 40, max: 90, line: 1 } }), []);
  assert.deepEqual(checkType(3), [
    '"typography" must be an object { fonts?, body?, nav?, buttons?, <style>: { min, max, line, font, weight, letterSpacing, case } }',
  ]);
  assert.deepEqual(checkType({ huge: {}, heading: { min: 0, tracking: 1 }, small: 2 }), [
    'typography: unknown style "huge" (title, heading, subheading, statement, paragraph, label, small)',
    'typography.heading.min must be more than 0',
    'typography.heading: unknown key "tracking"',
    'typography.small must be an object { min, max, line, font, weight, letterSpacing, case }',
  ]);
  assert.deepEqual(checkType({ heading: { max: 20 } }), [
    'typography.heading: min (38px) is more than max (20px)',
  ]);
  const theme = (typography) => ({ version: 1, typography });
  assert.deepEqual(checkContent(THEME, theme({ paragraph: { min: 15, max: 18 } })), []);
  assert.match(
    checkContent(THEME, theme({ paragraph: { min: -1 } })).join(),
    /must be more than 0/,
  );
  assert.deepEqual(TYPE_RESERVED.fonts, ['display', 'body', 'nav']);
  assert.deepEqual(checkType({ fonts: { display: 'DM Mono', body: 'Momo Trust Display' } }), []);
  assert.deepEqual(checkType({ fonts: 'DM Mono' }), [
    'typography.fonts must be an object { display, body, nav }',
  ]);
  assert.deepEqual(checkType({ fonts: { display: '', heading: 1 } }), [
    'typography.fonts.display must be a string',
    'typography.fonts: unknown key "heading"',
  ]);
  assert.deepEqual(checkType({ heading: { font: 'DM Mono' } }), []);
  assert.deepEqual(checkType({ heading: { font: 3 } }), ['typography.heading.font must be a string']);
  assert.deepEqual(checkType({ heading: { font: 'Comic Sans' } }), []);
});

const FONTS = [
  { family: 'DM Mono', fallback: "ui-monospace, 'SFMono-Regular', Menlo, monospace" },
  { family: 'Momo Trust Display', fallback: "'Didot', 'Times New Roman', serif" },
];

test('fontsOf / typeVarList: known fonts emit a stack; unknown or empty names are omitted', () => {
  assert.deepEqual(
    fontsOf(FONTS).map((f) => f.family),
    ['DM Mono', 'Momo Trust Display'],
  );
  assert.equal(
    fontsOf(FONTS).find((f) => f.family === 'DM Mono').stack,
    "'DM Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
  );
  assert.deepEqual(fontsOf(undefined), []);
  assert.deepEqual(fontsOf([{ family: '' }, 'nope', { fallback: 'serif' }]), []);
  const theme = {
    typography: {
      fonts: { display: 'Momo Trust Display', body: 'DM Mono' },
      heading: { min: 40, font: 'DM Mono' },
      title: { font: 'Comic Sans' },
      paragraph: { font: '' },
    },
  };
  assert.deepEqual(typeVarList(theme), [['--type-heading-min', '40px']]);
  assert.deepEqual(typeVarList(theme, FONTS), [
    ['--type-heading-min', '40px'],
    ['--f-display', "'Momo Trust Display', 'Didot', 'Times New Roman', serif"],
    ['--f-body', "'DM Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"],
    ['--type-heading-font', "'DM Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"],
  ]);
  assert.doesNotMatch(typeVars(theme, FONTS), /Comic Sans|--type-title-font|--type-paragraph-font/);
  assert.deepEqual(typeFontWarnings(theme.typography, FONTS), [
    '"typography.title.font" "Comic Sans" is not a font this theme provides (DM Mono, Momo Trust Display)',
  ]);
  assert.deepEqual(typeFontWarnings({ fonts: { body: 'Comic Sans' } }, FONTS), [
    '"typography.fonts.body" "Comic Sans" is not a font this theme provides (DM Mono, Momo Trust Display)',
  ]);
  assert.deepEqual(TYPE_FONT_OF.heading, 'display');
  assert.deepEqual(TYPE_FONT_OF.label, 'body');
  assert.deepEqual(TYPE_FONT_OF.paragraph, 'body');
});

test("the theme's defaults: _tokens.scss is TYPE_SCALE, _text.scss sizes every style by them", () => {
  assert.deepEqual(Object.keys(TYPE_SCALE).sort(), LINE_STYLES.map(([s]) => s).sort());
  assert.deepEqual(Object.keys(TEXT_STYLES).sort(), Object.keys(TYPE_SCALE).sort());
});

test("the page's head: theme.json typography as :root variables", () => {
  const content = render.typeSpecimen({}).content;
  const shown = {
    ...content,
    site: site({ type: { heading: { min: 99 } } }),
    theme: { typography: { heading: { min: 44 } } },
  };
  const { route } = render.typeSpecimen(shown);
  const { head } = render.renderRoute(route, render.typeSpecimen(shown).content);
  assert.match(head, /:root:root \{[^}]*--type-heading-min: 44px;/);
  assert.doesNotMatch(head, /99px/);
  const plain = render.renderRoute(
    route,
    render.typeSpecimen({ ...content, site: site() }).content,
  );
  assert.doesNotMatch(plain.head, /--type-/);
  const withFonts = render.renderRoute(
    route,
    render.typeSpecimen({
      ...content,
      site: site(),
      theme: { typography: { fonts: { body: 'DM Mono' }, heading: { font: 'Momo Trust Display' } } },
      fonts: FONTS,
    }).content,
  );
  assert.match(withFonts.head, /--f-body: 'DM Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;/)
  assert.match(
    withFonts.head,
    /--type-heading-font: 'Momo Trust Display', 'Didot', 'Times New Roman', serif;/,
  )
  const unknown = render.renderRoute(
    route,
    render.typeSpecimen({
      ...content,
      site: site(),
      theme: { typography: { heading: { font: 'Comic Sans' } } },
      fonts: FONTS,
    }).content,
  );
  assert.doesNotMatch(unknown.head, /Comic Sans|--type-heading-font/);
});

test('the type specimen: one full-width section, a Text widget per style, each following the last', () => {
  assert.equal(TYPE_SPECIMEN, '/__type/');
  assert.ok(isTypeSpecimen('/__type/'));
  assert.ok(!isTypeSpecimen('/__type/x/'));
  assert.ok(!isTypeSpecimen('/'));
  const page = specimenPage();
  assert.equal(page.sections.length, 1);
  const [sec] = page.sections;
  assert.equal(sec.width, 'full');
  assert.equal(sec.height, undefined);
  assert.deepEqual(
    sec.widgets.map((w) => [w.type, w.body[0].style, w.body[0].text[0].t]),
    LINE_STYLES.map(([s, label, tag]) => ['text', s, `${label} · ${tag.toUpperCase()}`]),
  );
  assert.equal(sec.widgets[1].body[0].text[0].t, 'Heading · H2');
  assert.deepEqual(sec.widgets[0].layout.base, { col: 1, span: 120, row: 1 });
  for (const [i, w] of sec.widgets.entries()) {
    assert.equal(w.layout.base.span, 120);
    assert.equal(w.layout.base.rows, undefined);
    if (i) assert.deepEqual(w.layout.base.link, { to: sec.widgets[i - 1].id, gap: 4 });
  }
  assert.deepEqual(
    checkContent(pageFile(SPECIMEN_PAGE), { version: 1, kind: 'page', ...page }),
    [],
  );
  const content = { pages: { home: { sections: [] } } };
  const out = typeSpecimen(content);
  assert.equal(out.route.path, '/__type/');
  assert.equal(out.route.noindex, true);
  assert.ok(out.content.pages[SPECIMEN_PAGE]);
  assert.equal(content.pages[SPECIMEN_PAGE], undefined);
});

test('the type specimen renders: the full page (dev middleware) and its section (editorRender)', () => {
  const { route, content } = render.typeSpecimen({ site: site(), pages: {} });
  const { body } = render.renderRoute(route, content, { editable: true });
  for (const [s] of LINE_STYLES) assert.match(body, new RegExp(`class="ts ts--${s}"`), s);
  assert.match(body, /Statement · P/);
  const file = pageFile(SPECIMEN_PAGE);
  const r = editorRender(SITE_A, { path: TYPE_SPECIMEN, file, ids: ['sec-type'] });
  assert.equal(r.error, undefined, r.error);
  assert.match(r.html['sec-type'], /data-sec="sec-type"/);
  assert.match(r.html['sec-type'], /Subheading · H3/);
  assert.ok(editorRender(SITE_A, { path: TYPE_SPECIMEN, file: pageFile('about'), ids: [] }).error);
});

test('needsReload: theme.json never reloads; site.json does when it changed (siteKey)', () => {
  assert.ok(IN_PLACE.includes(THEME));
  assert.equal(needsReload([THEME]), false);
  assert.equal(needsReload([THEME, HEADER]), true);
  const a = { [SITE]: site() };
  const b = { [SITE]: site({ name: 'y' }) };
  assert.equal(siteKey(a), siteKey({ [SITE]: site() }));
  assert.equal(siteKey(a), siteKey(b));
  assert.notEqual(siteKey(a), siteKey({ [SITE]: site({ email: 'z@example.com' }) }));
  assert.equal(siteKey({}), 'null');
  assert.equal(needsReload([SITE], { site: false }), false);
  assert.equal(needsReload([SITE], { site: true }), true);
  assert.equal(needsReload([SITE]), true);
  assert.equal(needsReload([SITE, HEADER], { site: false }), true);
});

test("the preview follows theme.json: its theme-vars style's :root:root block (theme-vars.js)", () => {
  const head = `
      :root { --accent: #123456; }
      :root:root {
        --palette-4: #cc2020; --contain: 80;
      }
    `;
  const t = themeStyleText(head, { color: { brand: '#00FF00' }, typography: { heading: { min: 40 } } });
  assert.match(t, /:root \{ --accent: #123456; \}/);
  assert.match(t, /:root:root \{\s*--palette-4: #00ff00; --type-heading-min: 40px;\s*\}/);
  assert.doesNotMatch(t, /#cc2020|--contain|--brand:/);
  assert.equal(t.match(/:root:root/g).length, 1);
  const none = themeStyleText(head, {});
  assert.doesNotMatch(none, /:root:root/);
  assert.match(none, /--accent: #123456/);
  assert.equal(themeStyleText(themeStyleText(head, {}), { layout: { containedCols: 80 } }).match(/:root:root/g).length, 1);
  const v = { color: { brand: '#cc2020' } };
  assert.equal(themeStyleText(themeStyleText(head, v), v), themeStyleText(head, v));
  const els = {};
  const doc = {
    head: { prepend: (el) => (els[el.id] = el) },
    getElementById: (id) => els[id] || null,
    createElement: () => ({ id: '', textContent: '' }),
  };
  applyThemeVars(doc, {});
  assert.equal(els['theme-vars'], undefined);
  applyThemeVars(doc, { color: { brand: '#cc2020' } });
  assert.match(els['theme-vars'].textContent, /:root:root \{\s*--palette-4: #cc2020;\s*\}/);
  assert.doesNotMatch(els['theme-vars'].textContent, /--brand:/);
  applyThemeVars(doc, {});
  assert.doesNotMatch(els['theme-vars'].textContent, /--palette-4/);
  applyThemeVars(null, {});
  const fonts = [
    { family: 'DM Mono', fallback: 'monospace' },
    { family: 'Momo Trust Display', fallback: 'serif' },
  ];
  applyThemeVars(
    doc,
    { typography: { fonts: { body: 'DM Mono' }, heading: { font: 'Momo Trust Display' } } },
    fonts,
  );
  assert.match(els['theme-vars'].textContent, /--f-body: 'DM Mono', monospace/);
  assert.match(els['theme-vars'].textContent, /--type-heading-font: 'Momo Trust Display', serif/);
  applyThemeVars(doc, { typography: { heading: { font: 'Comic Sans' } } }, fonts);
  assert.doesNotMatch(els['theme-vars'].textContent, /--f-body|--type-heading-font|Comic Sans/);
  applyThemeVars(doc, { typography: { fonts: { body: 'DM Mono' } } }, fonts);
  applyThemeVars(doc, { typography: {} }, fonts);
  assert.doesNotMatch(els['theme-vars'].textContent, /--f-body/);
});

test('checkType: weight, letterSpacing and case on every style, and typography.body', () => {
  for (const k of Object.keys(TYPE_SCALE)) {
    assert.deepEqual(
      checkType({ [k]: { weight: 600, letterSpacing: -0.03, case: 'capitalize' } }),
      [],
      k,
    );
    assert.deepEqual(checkType({ [k]: { letterSpacing: 0 } }), [], k);
    assert.deepEqual(checkType({ [k]: { weight: 450 } }), [
      `typography.${k}.weight must be 300, 400, 500, 600, 700`,
    ]);
    assert.deepEqual(checkType({ [k]: { case: 'small-caps' } }), [
      `typography.${k}.case must be none, uppercase, lowercase, capitalize`,
    ]);
  }
  assert.deepEqual(checkType({ title: { weight: '600' } }), [
    'typography.title.weight must be 300, 400, 500, 600, 700',
  ]);
  assert.deepEqual(checkType({ title: { letterSpacing: 'wide' } }), [
    'typography.title.letterSpacing must be a number (em)',
  ]);
  assert.deepEqual(checkType({ label: { spacing: 1 } }), ['typography.label: unknown key "spacing"']);
  assert.deepEqual(
    checkType({ body: { size: 16, line: 1.6, weight: 500, letterSpacing: 0.01 } }),
    [],
  );
  assert.deepEqual(checkType({ body: { weight: 800 } }), [
    'typography.body.weight must be 300, 400, 500, 600, 700',
  ]);
  assert.deepEqual(checkType({ body: { case: 'uppercase' } }), [
    'typography.body: unknown key "case"',
  ]);
  assert.deepEqual(checkType({ body: 4 }), [
    'typography.body must be an object { size, line, weight, letterSpacing }',
  ]);
  assert.deepEqual(
    checkContent(THEME, {
      version: 1,
      typography: { body: { size: 16 }, label: { case: 'none', weight: 700 } },
    }),
    [],
  );
});

test('typeVarList: weight, letterSpacing and case become their CSS variables, body too', () => {
  assert.deepEqual(
    typeVarList({
      typography: {
        title: { weight: 700, letterSpacing: -0.04, case: 'uppercase' },
        label: { letterSpacing: 0, case: 'none' },
        body: { size: 16, line: 1.6, weight: 300, letterSpacing: -0.01 },
      },
    }),
    [
      ['--type-title-weight', '700'],
      ['--type-title-letter-spacing', '-0.04em'],
      ['--type-title-case', 'uppercase'],
      ['--type-label-letter-spacing', '0em'],
      ['--type-label-case', 'none'],
      ['--body-size', '16px'],
      ['--body-lh', '1.6'],
      ['--body-weight', '300'],
      ['--body-letter-spacing', '-0.01em'],
    ],
  );
  for (const v of ['--type-small-letter-spacing', '--type-heading-case', '--body-letter-spacing'])
    assert.ok(TYPE_VARS.includes(v), v);
});

test('a style with letterSpacing, weight and case in theme.json reaches the page head as its variables', () => {
  const content = render.typeSpecimen({}).content;
  const { route } = render.typeSpecimen(content);
  const { head } = render.renderRoute(
    route,
    render.typeSpecimen({
      ...content,
      site: site(),
      theme: {
        typography: {
          title: { letterSpacing: 0.1, weight: 700, case: 'uppercase' },
          label: { case: 'none' },
          body: { letterSpacing: 0.05 },
        },
      },
    }).content,
  );
  assert.match(
    head,
    /:root:root \{[^}]*--type-title-weight: 700; --type-title-letter-spacing: 0\.1em; --type-title-case: uppercase;[^}]*--type-label-case: none;[^}]*--body-letter-spacing: 0\.05em;/,
  );
});

test('checkTheme: typography.buttons and layout.radius / layout.buttons, bad values and unknown keys rejected', () => {
  const ok = {
    version: 1,
    typography: {
      buttons: { font: 'DM Mono', size: 14, weight: 600, letterSpacing: 0.02, case: 'capitalize' },
    },
    layout: {
      containedCols: 96,
      radius: 0,
      buttons: { radius: 4, paddingX: 24, paddingY: 0, surface: 'flat' },
    },
  };
  assert.deepEqual(checkContent(THEME, ok), []);
  assert.deepEqual(checkContent(THEME, { version: 1, layout: { buttons: { surface: 'glass' } } }), []);
  assert.deepEqual(checkTheme({ layout: { buttons: { surface: 'solid' } } }), [
    '"layout.buttons.surface" must be glass or flat',
  ]);
  assert.deepEqual(checkTheme({ typography: { buttons: { case: 'small-caps' } } }), [
    'typography.buttons.case must be none, uppercase, lowercase, capitalize',
  ]);
  assert.deepEqual(checkTheme({ typography: { buttons: { weight: 450 } } }), [
    'typography.buttons.weight must be 300, 400, 500, 600, 700',
  ]);
  assert.deepEqual(checkTheme({ typography: { buttons: { paddingX: 4 } } }), [
    'typography.buttons: unknown key "paddingX"',
  ]);
  assert.deepEqual(checkTheme({ layout: { buttons: { size: 4 } } }), [
    '"layout.buttons.size" is not a button shape setting',
  ]);
  assert.deepEqual(checkTheme({ layout: { radius: -1 } }), [
    '"layout.radius" must be a number of px, 0 or more',
  ]);
  assert.deepEqual(checkTheme({ layout: { corners: 4 } }), ['"layout.corners" is not a layout setting']);
  assert.deepEqual(
    typeFontWarnings({ buttons: { font: 'Nope' } }, [{ family: 'DM Mono' }]),
    ['"typography.buttons.font" "Nope" is not a font this theme provides (DM Mono)'],
  );
});

test('theme.json button text and shape, and the site radius, reach the page head as their variables', () => {
  const content = render.typeSpecimen({}).content;
  const { route } = render.typeSpecimen(content);
  const headOf = (theme) =>
    render.renderRoute(
      route,
      render.typeSpecimen({ ...content, site: site(), theme }).content,
    ).head;
  const head = render.renderRoute(
    route,
    render.typeSpecimen({
      ...content,
      site: site(),
      theme: {
        typography: {
          fonts: {},
          buttons: { size: 15, weight: 700, letterSpacing: 0.1, case: 'lowercase' },
        },
        layout: { radius: 12, buttons: { radius: 2, paddingX: 30, paddingY: 6, surface: 'flat' } },
      },
    }).content,
  ).head;
  for (const v of [
    '--btn-size: 15px',
    '--btn-weight: 700',
    '--btn-letter-spacing: 0.1em',
    '--btn-case: lowercase',
    '--radius: 12px',
    '--btn-radius: 2px',
    '--btn-pad-x: 30px',
    '--btn-pad-y: 6px',
    '--btn-backdrop: none',
  ])
    assert.ok(head.includes(v), v);
  assert.match(headOf({ layout: { buttons: { surface: 'glass' } } }), /--btn-backdrop: blur\(/);
  const plain = headOf({ layout: { containedCols: 96 } });
  assert.doesNotMatch(plain, /--radius:|--btn-/);
  assert.deepEqual(
    typeVarList(
      { typography: { buttons: { font: 'DM Mono' } } },
      [{ family: 'DM Mono', fallback: 'monospace' }],
    ),
    [['--btn-font', "'DM Mono', monospace"]],
  );
});

test('checkTheme: layout.nav accepts radius, active radius and fill/underline; unknown active style rejected', () => {
  assert.deepEqual(
    checkContent(THEME, {
      version: 1,
      layout: { nav: { radius: 999, activeRadius: 0, activeStyle: 'underline' } },
    }),
    [],
  );
  assert.deepEqual(checkTheme({ layout: { nav: { activeStyle: 'fill' } } }), []);
  assert.deepEqual(checkTheme({ layout: { nav: { activeStyle: 'outline' } } }), [
    '"layout.nav.activeStyle" must be fill or underline',
  ]);
  assert.deepEqual(checkTheme({ layout: { nav: { radius: -2 } } }), [
    '"layout.nav.radius" must be a number of px, 0 or more',
  ]);
  assert.deepEqual(checkTheme({ layout: { nav: { color: 'red' } } }), [
    '"layout.nav.color" is not a navigation shape setting',
  ]);
  assert.deepEqual(checkTheme({ layout: { list: { imageRatio: '2/1' } } }), [
    '"layout.list.imageRatio" must be one of "1/1", "4/5", "4/3", "3/2", "16/9", "auto"',
  ]);
  assert.deepEqual(checkTheme({ layout: { list: { gap: 2 } } }), [
    '"layout.list.gap" is not a list default',
  ]);
});

test('theme.json nav shape and list defaults reach the page head as their variables', () => {
  const content = render.typeSpecimen({}).content;
  const { route } = render.typeSpecimen(content);
  const headOf = (theme) =>
    render.renderRoute(route, render.typeSpecimen({ ...content, site: site(), theme }).content).head;
  const head = headOf({
    layout: {
      nav: { radius: 999, activeRadius: 8, activeStyle: 'underline' },
      list: { radius: 12, padding: 16, imageRatio: '16/9' },
    },
    typography: { nav: { size: 16, weight: 700, letterSpacing: 0.01, case: 'none' } },
  });
  for (const v of [
    '--nav-radius: 999px',
    '--nav-active-radius: 8px',
    '--nav-active-bg: transparent',
    '--nav-active-line: underline',
    '--item-radius: 12px',
    '--item-pad: 16px',
    '--item-image-ratio: 16 / 9',
    '--nav-size: 16px',
    '--nav-weight: 700',
    '--nav-letter-spacing: 0.01em',
    '--nav-case: none',
  ])
    assert.ok(head.includes(v), v);
  const fill = headOf({ layout: { nav: { activeStyle: 'fill' } } });
  assert.ok(!fill.includes('--nav-active-line'));
  const plain = headOf({ layout: { containedCols: 96 } });
  assert.ok(!plain.includes('--nav-') && !plain.includes('--item-'));
});
