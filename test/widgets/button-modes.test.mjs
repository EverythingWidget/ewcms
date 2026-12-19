import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUTTON_MODES, ROLE_COLORS_DEFAULTS, ROLE_COLORS_NAMES, buttonModeOf, checkColors, roleColorsCss, contrastWarnings, rolesOf } from '../../src/render/theme/colors.js';

const rule = (css, selector) => css.split('\n').find((l) => l.startsWith(`${selector} {`)) || '';
const PALETTE = ['#000000', '#111111', '#777777', '#cccccc', '#ffffff'];

test('modes: a slot or hex is a colour; glass is the default everywhere; only Button takes glass', () => {
  assert.deepEqual(BUTTON_MODES, ['color', 'glass', 'transparent']);
  assert.equal(buttonModeOf(3), 'color');
  assert.equal(buttonModeOf('#c9a27a'), 'color');
  assert.equal(buttonModeOf('glass'), 'glass');
  assert.equal(buttonModeOf('transparent'), 'transparent');
  assert.equal(buttonModeOf('none'), 'color');
  for (const n of ROLE_COLORS_NAMES) assert.equal(rolesOf({}, n).button, 'glass');
  assert.equal(rolesOf({ roleColors: { dark: { button: 'glass' } } }, 'dark').button, 'glass');
  assert.equal(rolesOf({ roleColors: { dark: { background: 'glass' } } }, 'dark').background, ROLE_COLORS_DEFAULTS.dark.background);
  assert.deepEqual(checkColors({ roleColors: { dark: { button: 'glass', templates: { 'preset:card': { button: 'transparent' } } }, light: { button: '#123456' } } }), []);
  assert.deepEqual(checkColors({ roleColors: { dark: { line: 'glass', button: 'blue' } } }), [
    `"roleColors.dark.line" can't be "glass": only Button can`,
    `"roleColors.dark.button" must be a palette slot 1-5 or a color "#rrggbb", "glass", "transparent", not "blue"`,
  ]);
});

test('all glass (the engine default): no button rules, the .btn is the stylesheet\'s glass pill', () => {
  const css = roleColorsCss({});
  assert.doesNotMatch(css, /\.btn(?![-\w.])/);
  assert.match(rule(css, ':root, .rc-darkest'), /--color-button: transparent;/);
  assert.match(css, /\.header:not\(\[class\*=' rc-'\]\), \.mmenu:not\(\[class\*=' rc-'\]\) \{ --smart-button-hover: color-mix\(in oklab, var\(--color-accent\) 12%/);
});

test('a colour or none somewhere: every theme writes its button, the site theme first', () => {
  const css = roleColorsCss({ roleColorsName: 'dark', roleColors: { light: { button: 2 }, accent: { button: 'transparent' }, lightest: { button: '#c9a27a' } } });
  const lines = css.split('\n').filter((l) => /\.btn(?![-\w.])/.test(l));
  assert.equal(lines.length, 15);
  assert.match(lines[0], /^:root \.btn::before, \.rc-dark \.btn::before \{ background: var\(--glass-fill\); -webkit-backdrop-filter: var\(--btn-backdrop, blur\(22px\) saturate\(180%\)\);/);
  assert.match(css, /\.rc-light \.btn::before \{ background: var\(--color-button\); -webkit-backdrop-filter: none; backdrop-filter: none \}/);
  assert.match(css, /\.rc-accent \.btn::before \{ background: var\(--color-button\);/);
  assert.match(css, /\.rc-light \.btn:hover::before \{ background: var\(--smart-button-hover\) \}/);
  assert.match(css, /\.rc-light \.btn:active::before \{ background: var\(--smart-button-pressed\) \}/);
  assert.match(rule(css, '.rc-lightest'), /--color-button: #c9a27a;/);
  assert.doesNotMatch(rule(css, '.rc-light'), /--smart-button-hover/);
  assert.match(rule(css, '.rc-accent'), /--smart-button-hover: color-mix\(in oklab, var\(--color-text\) 10%, var\(--color-background\)\)/);
  const tpl = roleColorsCss({ roleColors: { dark: { templates: { 'preset:card': { button: 3 } } } } });
  assert.match(tpl, /\.rc-dark \.tpl-preset-card \.btn::before \{ background: var\(--color-button\); -webkit-backdrop-filter: none;/);
});

test('contrast: Button text on the button colour; glass and none against the section Background', () => {
  const warn = (t) => contrastWarnings({ palette: PALETTE, roleColors: { dark: t } }).filter((w) => /dark: Primary button text/.test(w));
  assert.deepEqual(warn({ button: 5, buttonText: 1 }), []);
  assert.equal(warn({ button: 5, buttonText: 5 }).length, 1);
  assert.deepEqual(warn({ button: 'glass' }), []);
  assert.deepEqual(warn({ button: 'transparent', buttonText: 4 }), []);
  assert.match(warn({ button: 'glass', buttonText: 1 })[0], /Primary button text on Primary button has contrast 1\.1:1/);
  assert.equal(warn({ button: 'transparent', buttonText: 2 }).length, 1);
});

test('a template that sets Text: its glass button\'s text follows it, unless Button text is set', () => {
  const css = roleColorsCss({ roleColors: { dark: { templates: { 'preset:card': { background: 5, text: 1 } } } } });
  assert.match(rule(css, '.rc-dark .tpl-preset-card'), /--color-button-text: var\(--color-text\);/);
  const own = roleColorsCss({ roleColors: { dark: { buttonText: 4, templates: { 'preset:card': { text: 1 } } } } });
  assert.match(rule(own, '.rc-dark .tpl-preset-card'), /--color-button-text: inherit;/);
  const solid = roleColorsCss({ roleColors: { dark: { button: 4, templates: { 'preset:card': { text: 1 } } } } });
  assert.match(rule(solid, '.rc-dark .tpl-preset-card'), /--color-button-text: inherit;/);
});
