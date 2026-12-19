import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  OPACITY_ROLES,
  TEMPLATE_OPACITY_ROLES,
  blendOver,
  checkColors,
  roleColorsCss,
  contrastResults,
  contrastWarnings,
  opacityOf,
  roleCss,
} from '../../src/render/theme/colors.js';
import {
  contrastIndex,
  contrastRow,
  contrastText,
  customCount,
  hasOpacity,
  opacityEdit,
  opacityRow,
  roleResetEdit,
} from '../../src/editor/lib/role-colors.js';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const PALETTE = ['#000000', '#101010', '#808080', '#cfc8b8', '#ffffff'];

test('only the fills take an opacity; a whole percent, 100 (or left out) solid', () => {
  assert.deepEqual(OPACITY_ROLES, ['background', 'button', 'buttonSecondary', 'buttonTertiary', 'line', 'header', 'curtain']);
  assert.deepEqual(TEMPLATE_OPACITY_ROLES, ['background', 'button', 'buttonSecondary', 'buttonTertiary', 'line']);
  assert.deepEqual(
    opacityOf({ opacity: { line: 20, background: 100, text: 50, header: 1.5, button: -1 } }),
    {
      line: 20,
    },
  );
  assert.deepEqual(opacityOf({}), {});
  assert.equal(roleCss(3, undefined), 'var(--palette-3)');
  assert.equal(roleCss(3, 100), 'var(--palette-3)');
  assert.equal(roleCss(3, 20), 'color-mix(in srgb, var(--palette-3) 20%, transparent)');
  assert.equal(roleCss('#c9a27a', 80), 'color-mix(in srgb, #c9a27a 80%, transparent)');
  assert.equal(roleCss('transparent', 50), 'transparent');
  assert.equal(roleCss('glass', 50), 'transparent');
});

test('the CSS: a theme role and a template sub-role see-through; a template inherits the other half', () => {
  const css = roleColorsCss({
    roleColors: {
      darkest: {
        line: 5,
        opacity: { line: 20 },
        templates: {
          'preset:card': { background: 3, opacity: { background: 80 } },
          'tpl-aa11': { opacity: { line: 50 } },
        },
      },
      dark: { opacity: { background: 90, text: 10 } },
    },
  });
  assert.match(
    css,
    /:root, \.rc-darkest \{[^}]*--color-line: color-mix\(in srgb, var\(--palette-5\) 20%, transparent\)/,
  );
  assert.match(
    css,
    /\.rc-dark \{[^}]*--color-background: color-mix\(in srgb, var\(--palette-2\) 90%, transparent\)/,
  );
  assert.match(css, /\.rc-dark \{[^}]*--color-text: var\(--palette-5\);/);
  const card = css.split('\n').find((l) => l.startsWith(':root .tpl-preset-card'));
  assert.match(
    card,
    /--color-background: color-mix\(in srgb, var\(--palette-3\) 80%, transparent\)/,
  );
  assert.match(card, /--item-bg: var\(--color-background\)/);
  const own = css.split('\n').find((l) => l.startsWith(':root .tpl-aa11'));
  assert.match(own, /--color-line: color-mix\(in srgb, var\(--palette-5\) 50%, transparent\)/);
  assert.match(own, /--color-background: inherit/);
  assert.doesNotMatch(
    roleColorsCss({ roleColors: { dark: { line: 4 } } }),
    /in srgb, var\(--palette/,
  );
});

test('ewcms check: opacity is an object of fills, each a whole percent 0-100', () => {
  assert.deepEqual(
    checkColors({ roleColors: { dark: { opacity: { line: 20, background: 0, curtain: 100 } } } }),
    [],
  );
  assert.deepEqual(
    checkColors({
      roleColors: {
        dark: {
          opacity: { text: 50, line: 120, glow: 3, header: 12.5 },
          templates: {
            'preset:card': { opacity: { header: 5, background: 50 } },
            'tpl-aa11': { opacity: 3 },
          },
        },
        light: { opacity: [] },
      },
    }),
    [
      '"roleColors.dark.opacity.text": only a fill can have an opacity (background, button, buttonSecondary, buttonTertiary, line, header, curtain), not Text',
      '"roleColors.dark.opacity.line" must be a whole percent 0-100, not 120',
      '"roleColors.dark.opacity.glow" is not a role with an opacity (background, button, buttonSecondary, buttonTertiary, line, header, curtain)',
      '"roleColors.dark.opacity.header" must be a whole percent 0-100, not 12.5',
      '"roleColors.dark.templates.preset:card.opacity.header": only a fill can have an opacity (background, button, buttonSecondary, buttonTertiary, line), not Header',
      '"roleColors.dark.templates.tpl-aa11.opacity" must be an object { "<role>": 0-100 } (a whole percent; the fills background, button, buttonSecondary, buttonTertiary, line)',
      '"roleColors.light.opacity" must be an object { "<role>": 0-100 } (a whole percent; the fills background, button, buttonSecondary, buttonTertiary, line, header, curtain)',
    ],
  );
});

test('blendOver: opacity × colour + (1 − opacity) × behind, in sRGB; unknown behind: null', () => {
  assert.equal(blendOver('#ffffff', 30, '#000000'), '#4d4d4d');
  assert.equal(blendOver('#f2efe9', 20, '#050505'), '#343433');
  assert.equal(blendOver('#abc', undefined, null), '#aabbcc');
  assert.equal(blendOver('#ffffff', 100, null), '#ffffff');
  assert.equal(blendOver('#ffffff', 50, null), null);
  assert.equal(blendOver(null, 50, '#000000'), null);
});

test('contrast: a see-through fill is blended over what is behind it before the ratio', () => {
  const theme = {
    palette: PALETTE,
    roleColors: { dark: { background: 5, text: 1, opacity: { background: 30 } } },
  };
  const textWarn = (t) => contrastWarnings(t).filter((m) => /^roleColors\.dark: Text /.test(m));
  assert.deepEqual(textWarn({ ...theme, roleColors: { dark: { background: 5, text: 1 } } }), []);
  const w = contrastWarnings(theme);
  assert.ok(
    w.some((m) =>
      /^roleColors\.dark: Text on Background has contrast 2\.\d:1 \(needs 4\.5:1\)/.test(m),
    ),
    w.join('\n'),
  );
  const text = contrastResults(theme, 'dark').find((c) => c.key === 'text');
  assert.equal(text.bg, '#4d4d4d');
  assert.equal(text.seeThrough, true);
  const line = contrastResults(
    { roleColors: { darkest: { line: 5, opacity: { line: 20 } } } },
    'darkest',
  ).find((c) => c.key === 'line');
  assert.equal(line.fg, '#343433');
  assert.equal(line.bg, '#050505');
  assert.equal(line.pass, false);
  assert.ok(
    !contrastWarnings({ palette: PALETTE, roleColors: { darkest: { line: 1 } } }).some((m) =>
      /Line/.test(m),
    ),
  );
});

test("contrast: a template's see-through Background over its section's; a see-through site Background isn't checked", () => {
  const card = {
    palette: PALETTE,
    roleColors: {
      darkest: {
        templates: { 'preset:card': { background: 5, opacity: { background: 80 }, text: 1 } },
      },
    },
  };
  const text = contrastResults(card, 'darkest', { template: 'preset:card' }).find(
    (c) => c.key === 'text',
  );
  assert.equal(text.bg, '#cccccc');
  assert.equal(text.pass, true);
  const clear = structuredClone(card);
  clear.roleColors.darkest.templates['preset:card'] = { background: 'transparent', text: 1 };
  const through = contrastResults(clear, 'darkest', { template: 'preset:card' }).find(
    (c) => c.key === 'text',
  );
  assert.equal(through.bg, '#000000');
  const site = {
    palette: PALETTE,
    roleColors: {
      darkest: { text: 2, opacity: { background: 50 } },
      dark: { background: 5, opacity: { background: 50 } },
    },
  };
  assert.deepEqual(
    contrastWarnings(site).filter((m) =>
      /^roleColors\.darkest: |^roleColors\.dark: Text /.test(m),
    ),
    [],
  );
  assert.equal(contrastResults(site, 'darkest').find((c) => c.key === 'text').ratio, null);
  assert.equal(contrastResults(site, 'dark').find((c) => c.key === 'text').ratio, null);
  const only = {
    palette: PALETTE,
    roleColors: {
      dark: { background: 5, text: 3, templates: { 'tpl-aa11': { opacity: { background: 10 } } } },
    },
  };
  assert.ok(
    contrastWarnings(only).some((m) =>
      /^roleColors\.dark\.templates\.tpl-aa11: Text on Background/.test(m),
    ),
  );
});

test('the editor: a fill row has an opacity (empty: 100, a template the section’s); text rows none', () => {
  const theme = {
    roleColors: {
      darkest: {
        line: 5,
        opacity: { line: 20 },
        templates: { 'preset:card': { opacity: { background: 80 } } },
      },
    },
  };
  assert.equal(hasOpacity({ roleColors: 'darkest', key: 'text' }), false);
  assert.equal(hasOpacity({ roleColors: 'darkest', textStyle: 'title' }), false);
  assert.equal(hasOpacity({ roleColors: 'darkest', key: 'header', template: 'preset:card' }), false);
  assert.deepEqual(opacityRow(theme, { roleColors: 'darkest', key: 'line' }), {
    own: 20,
    inherited: 100,
    shown: 20,
    off: false,
  });
  assert.deepEqual(opacityRow(theme, { roleColors: 'darkest', key: 'line', template: 'preset:card' }), {
    own: undefined,
    inherited: 20,
    shown: 20,
    off: false,
  });
  assert.equal(opacityRow(theme, { roleColors: 'darkest', key: 'button' }).off, true);
  assert.equal(opacityRow(theme, { roleColors: 'darkest', key: 'text' }), null);
  assert.deepEqual(opacityEdit(theme, { roleColors: 'darkest', key: 'line' }, 100), {
    ptr: '/roleColors/darkest/opacity/line',
    value: undefined,
  });
  assert.deepEqual(
    opacityEdit(theme, { roleColors: 'darkest', key: 'line', template: 'preset:card' }, 100),
    {
      ptr: '/roleColors/darkest/templates/preset:card/opacity/line',
      value: 100,
    },
  );
  assert.equal(opacityEdit(theme, { roleColors: 'darkest', key: 'line' }, 101), null);
  assert.equal(opacityEdit(theme, { roleColors: 'darkest', key: 'text' }, 50), null);
  assert.deepEqual(roleResetEdit(theme, { roleColors: 'darkest', key: 'line' }), {
    ptr: '/roleColors/darkest',
    value: { templates: { 'preset:card': { opacity: { background: 80 } } } },
  });
  assert.deepEqual(
    roleResetEdit(theme, { roleColors: 'darkest', key: 'background', template: 'preset:card' }),
    {
      ptr: '/roleColors/darkest/templates/preset:card',
      value: undefined,
    },
  );
  assert.equal(customCount(theme, 'darkest'), 3);
  const c = contrastText(contrastRow(theme, { roleColors: 'darkest', key: 'line' }));
  assert.deepEqual(c, {
    ratio: '1.6:1',
    verdict: '',
    need: 'on Background (blended) · a hint: 3:1 shows well',
  });
  assert.equal(contrastRow(theme, { roleColors: 'darkest', textStyle: 'title' }), null);
  assert.equal(contrastRow(theme, { roleColors: 'darkest', key: 'background' }), null);
});

test('docs describe opacity on roles', () => {
  const docs = read('docs/COLORS.md');
  assert.match(docs, /## Opacity on a fill/);
  assert.match(docs, /"opacity": \{ "line": 20 \}/);
});

test("the site theme's see-through Header and Curtain are read over its own Background", () => {
  for (const name of ['darkest', 'dark']) {
    const all = contrastResults(
      { roleColors: { [name]: { opacity: { header: 50, curtain: 50 } } } },
      name,
    );
    for (const key of ['headerText', 'curtainText']) {
      const c = all.find((r) => r.key === key);
      assert.ok(c.ratio > 4.5, `${name} ${key}: ${c.ratio}`);
      assert.equal(c.seeThrough, true);
    }
  }
  const h = contrastResults(
    { roleColors: { darkest: { opacity: { header: 50 } } } },
    'darkest',
  ).find((r) => r.key === 'headerText');
  assert.equal(h.bg, '#0b0b0b');
  const unknown = contrastResults(
    { roleColors: { darkest: { opacity: { background: 50, header: 50 } } } },
    'darkest',
  ).find((r) => r.key === 'headerText');
  assert.equal(unknown.ratio, null);
  assert.deepEqual(contrastText(unknown), {
    ratio: '',
    verdict: 'Not checked',
    need: "what’s behind the page isn’t known",
  });
});

test('contrast is a hint: text roles Pass / Fail, Line its ratio only; worked out once per theme', () => {
  const theme = { palette: PALETTE, roleColors: { dark: { background: 5, text: 3, line: 5 } } };
  const index = contrastIndex(theme, 'dark');
  assert.ok(index instanceof Map);
  assert.equal(contrastText(index.get('text')).verdict, 'Fail');
  const line = contrastText(index.get('line'));
  assert.equal(line.verdict, '');
  assert.match(line.ratio, /^1\.0:1$/);
  assert.equal(index.get('line').hint, true);
  assert.deepEqual(contrastRow(theme, { roleColors: 'dark', key: 'text' }), index.get('text'));
});
