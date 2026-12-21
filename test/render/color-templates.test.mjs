import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  roleColorsCss,
  contrastWarnings,
  templateRoleCopies,
  templateClass,
  templateRolesOf,
} from '../../src/render/theme/colors.js';
import { styleMarkup } from '../../src/widgets/list/item-style.js';
import { createStore } from '../../src/editor/store.js';

const rule = (css, selector) => css.split('\n').find((l) => l.startsWith(`${selector} {`)) || '';

test('no sub-roles: no template rules, no --color-type-* set', () => {
  const css = roleColorsCss({});
  assert.doesNotMatch(css, /\.tpl-/);
  assert.doesNotMatch(css, /--color-type-/);
});

test('a text style set in one theme: the others reset it, so it follows Text', () => {
  const css = roleColorsCss({ roleColors: { light: { textStyles: { label: 3 } } } });
  assert.match(rule(css, '.rc-light'), /--color-type-label: var\(--palette-3\)/);
  assert.match(rule(css, '.rc-dark'), /--color-type-label: initial/);
  assert.doesNotMatch(css, /--color-type-paragraph/);
  assert.doesNotMatch(css, /--color-heading/);
});

test("a template's text style it leaves out: its own Text when it sets one, over the section's text style", () => {
  const theme = {
    roleColors: {
      dark: {
        textStyles: { title: 3 },
        templates: { 'preset:card': { text: 4 }, 'preset:row': { background: 2 }, 'tpl-ab12': { textStyles: { title: 1 } } },
      },
    },
  };
  const css = roleColorsCss(theme);
  assert.match(rule(css, '.rc-dark .tpl-preset-card'), /--color-type-title: var\(--color-text\);/);
  assert.match(rule(css, '.rc-dark .tpl-preset-row'), /--color-type-title: inherit;/);
  assert.match(rule(css, '.rc-dark .tpl-ab12'), /--color-type-title: var\(--palette-1\);/);
});

test("a template's sub-roles apply only inside its items, in that theme", () => {
  const theme = {
    roleColors: { dark: { templates: { 'preset:card': { background: 3, text: '#333' } } } },
  };
  const css = roleColorsCss(theme);
  const dark = rule(css, '.rc-dark .tpl-preset-card');
  assert.match(dark, /--color-background: var\(--palette-3\)/);
  assert.match(dark, /--color-text: #333/);
  assert.match(dark, /--color-link: inherit/);
  assert.doesNotMatch(dark, /--color-heading/);
  assert.match(dark, /--item-bg: var\(--color-background\);/);
  assert.doesNotMatch(dark, /--item-bg-hover/);
  const light = rule(css, '.rc-light .tpl-preset-card');
  assert.match(light, /--color-background: inherit/);
  assert.match(light, /--item-bg: transparent;/);
  assert.doesNotMatch(css, /--item-bg: inherit/);
  assert.equal(styleMarkup({ background: 'transparent' }).vars, '');
  assert.equal(styleMarkup({ background: 'surface', hoverBackground: 'surface-2' }).vars, '');
  assert.equal(styleMarkup({}).vars, '');
  assert.doesNotMatch(
    roleColorsCss({ roleColors: { dark: { templates: { 'preset:row': { text: 2 } } } } }),
    /--item-/,
  );
  const lines = css.split('\n');
  const siteAt = lines.findIndex((l) =>
    l.startsWith(':root .tpl-preset-card, .rc-darkest .tpl-preset-card {'),
  );
  assert.ok(
    siteAt > 0 && siteAt < lines.findIndex((l) => l.startsWith('.rc-dark .tpl-preset-card {')),
  );
  assert.match(css, /, \.tpl-preset-card \{ --smart-/);
  assert.equal(templateClass('preset:card'), 'tpl-preset-card');
  assert.equal(templateClass('tpl-ab12'), 'tpl-ab12');
});

test("a template is its own: basedOn isn't followed; its parent's are copied once, when it is added", () => {
  const theme = {
    roleColors: {
      dark: { templates: { 'preset:card': { background: 3, textStyles: { title: 5 } } } },
      light: { link: 2 },
    },
  };
  assert.deepEqual(templateRolesOf(theme, 'dark', 'tpl-aa11'), { roles: {}, textStyles: {}, opacity: {} });
  assert.doesNotMatch(roleColorsCss(theme), /tpl-aa11/);
  const copies = templateRoleCopies(theme, 'preset:card', 'tpl-aa11');
  assert.deepEqual(copies, [['/roleColors/dark/templates/tpl-aa11', { background: 3, textStyles: { title: 5 } }]]);
  assert.equal(theme.roleColors.dark.templates['tpl-aa11'], undefined, 'theme.json given is not changed');
  const store = createStore();
  store.load({ 'theme.json': theme });
  store.set('theme.json', '/roleColors/light/link', 3);
  store.batch(() => copies.forEach(([ptr, v]) => store.set('theme.json', ptr, v)));
  const edited = store.current['theme.json'];
  assert.deepEqual(edited.roleColors.dark.templates['tpl-aa11'], { background: 3, textStyles: { title: 5 } });
  assert.match(rule(roleColorsCss(structuredClone(edited)), '.rc-dark .tpl-aa11'), /--color-background: var\(--palette-3\)/);
  store.set('theme.json', '/roleColors/dark/templates/preset:card/background', 4);
  assert.equal(edited.roleColors.dark.templates['tpl-aa11'].background, 3);
  assert.ok(store.undo() && store.undo());
  assert.equal(store.current['theme.json'].roleColors.dark.templates['tpl-aa11'], undefined);
  assert.equal(store.current['theme.json'].roleColors.light.link, 3);
  assert.ok(store.undo());
  assert.equal(store.current['theme.json'].roleColors.light.link, 2);
  const copied = structuredClone(theme);
  copied.roleColors.dark.templates['tpl-aa11'] = {};
  assert.deepEqual(templateRoleCopies(theme, 'preset:row', 'tpl-bb22'), []);
  assert.deepEqual(templateRoleCopies({}, 'preset:card', 'tpl-bb22'), []);
  assert.deepEqual(templateRoleCopies(copied, 'preset:card', 'tpl-aa11'), []);
});

test("contrast: a template's text against its own Background", () => {
  const palette = ['#000000', '#111111', '#777777', '#cccccc', '#ffffff'];
  const ok = contrastWarnings({
    palette,
    roleColors: {
      dark: { templates: { 'preset:card': { background: 5, text: 1, heading: 1, link: 1 } } },
    },
  });
  assert.ok(!ok.some((w) => /preset:card/.test(w)), ok.join('\n'));
  const bad = contrastWarnings({
    palette,
    roleColors: { dark: { templates: { 'preset:card': { background: 4 } } } },
  });
  assert.ok(
    bad.some((w) => /templates\.preset:card: Text on Background/.test(w)),
    bad.join('\n'),
  );
});

test('one source: the text styles are layout/text-styles.js\'s, a template id a preset or "tpl-…" (files.js)', async () => {
  const { checkColors, TEXT_STYLE_PARENT } = await import('../../src/render/theme/colors.js');
  const { TEXT_STYLES } = await import('../../src/render/layout/text-styles.js');
  const { PRESET_FROM } = await import('../../src/render/content/files.js');
  assert.deepEqual(Object.keys(TEXT_STYLE_PARENT), Object.keys(TEXT_STYLES));
  const tpl = (id) => checkColors({ roleColors: { dark: { templates: { [id]: { text: 2 } } } } });
  for (const id of [...PRESET_FROM, 'tpl-ab12']) assert.deepEqual(tpl(id), [], id);
  for (const id of ['preset:nope', 'tpl-X', 'card'])
    assert.ok(tpl(id).some((p) => /is not a template id/.test(p)), id);
});

test('contrast: a template whose Background is Transparent is read against the section', () => {
  const palette = ['#000000', '#111111', '#777777', '#cccccc', '#ffffff'];
  const theme = { palette, roleColors: { dark: { templates: { 'preset:plain': { background: 'transparent', text: 1 }, 'tpl-ab12': { background: 5, text: 1, heading: 1, link: 1 } } } } };
  const out = contrastWarnings(theme);
  assert.ok(!out.some((w) => /templates\.tpl-ab12: Text/.test(w)), out.join('\n'));
  assert.ok(out.some((w) => /templates\.preset:plain: Text on Background/.test(w)), out.join('\n'));
  assert.ok(!out.some((w) => /templates\.preset:plain: Heading/.test(w)), out.join('\n'));
  assert.equal(contrastWarnings.length, 1);
});

test("an item in another's takes its own template's Background, never the outer item's", () => {
  const css = roleColorsCss({
    roleColors: {
      dark: { templates: { 'tpl-out1': { background: 4 } } },
      light: { templates: { 'tpl-in22': { background: 2 } } },
    },
  });
  assert.match(rule(css, '.rc-dark .tpl-out1'), /--item-bg: var\(--color-background\)/);
  assert.match(rule(css, '.rc-dark .tpl-in22'), /--item-bg: transparent/);
  assert.match(rule(css, '.rc-light .tpl-in22'), /--item-bg: var\(--color-background\)/);
  assert.doesNotMatch(css, /--item-bg: inherit/);
});

test('template roleColors accent passes checkColors and emits --color-accent (#293)', async () => {
  const { checkColors } = await import('../../src/render/theme/colors.js');
  const theme = {
    roleColors: {
      dark: { templates: { 'preset:card': { accent: '#c9a27a' } } },
    },
  };
  assert.deepEqual(checkColors(theme), []);
  assert.deepEqual(
    checkColors({ roleColors: { dark: { templates: { 'preset:card': { accent: 3 } } } } }),
    [],
  );
  assert.ok(
    checkColors({
      roleColors: { dark: { templates: { 'preset:card': { accent: 'transparent' } } } },
    }).some((m) => /can't be "transparent"/.test(m)),
  );
  const css = roleColorsCss(theme);
  assert.match(rule(css, '.rc-dark .tpl-preset-card'), /--color-accent: #c9a27a;/);
  assert.match(rule(css, '.rc-light .tpl-preset-card'), /--color-accent: inherit;/);
});
