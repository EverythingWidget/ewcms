// Issue #21: the Navigation font role. typography.fonts.nav -> --f-nav; left out it follows Label
// (the label style's font, else Body). The chain is written once, as $nav-font (_tokens.scss);
// the desktop nav, the phone Menu button and the phone menu's large links all use it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as sass from 'sass';
import {
  TYPE_RESERVED,
  TYPE_ROLE_FOLLOWS,
  typeVarList,
  checkType,
  typeFontWarnings,
} from '../src/render/layout/type.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const FONTS = [
  { family: 'DM Mono', fallback: 'monospace' },
  { family: 'Momo Trust Display', fallback: 'serif' },
];

test('typography.fonts.nav: a font role after Display and Body that follows Label', () => {
  assert.deepEqual(TYPE_RESERVED.fonts, ['display', 'body', 'nav']);
  assert.deepEqual(TYPE_ROLE_FOLLOWS, { nav: 'label' });
  assert.deepEqual(checkType({ fonts: { nav: 'DM Mono' } }), []);
  assert.deepEqual(checkType({ fonts: { nav: 3 } }), ['typography.fonts.nav must be a string']);
});

test('--f-nav is written for a known family only; left out, nothing is written', () => {
  const vars = (fonts) => typeVarList({ typography: { fonts } }, FONTS).map(([k]) => k);
  assert.deepEqual(vars({ nav: 'Momo Trust Display' }), ['--f-nav']);
  assert.deepEqual(typeVarList({ typography: { fonts: { nav: 'Momo Trust Display' } } }, FONTS), [
    ['--f-nav', "'Momo Trust Display', serif"],
  ]);
  assert.deepEqual(vars({}), []);
  assert.deepEqual(vars({ nav: '' }), []);
  assert.deepEqual(vars({ nav: 'Comic Sans' }), []);
  assert.deepEqual(typeFontWarnings({ fonts: { nav: 'Comic Sans' } }, FONTS), [
    '"typography.fonts.nav" "Comic Sans" is not a font this theme provides (DM Mono, Momo Trust Display)',
  ]);
});

const tokens = read('src/client/styles/_tokens.scss');
const chrome = read('src/client/styles/_chrome.scss');

test('$nav-font: --f-nav, else the label style\'s font, else Body (one definition)', () => {
  assert.equal(
    [...tokens.matchAll(/\$nav-font:\s*([^;]+);/g)].map((m) => m[1]).join('|'),
    'var(--f-nav, var(--type-label-font, var(--f-body)))',
  );
  const css = sass.compileString(`${tokens.replace(/@use[^;]*;/g, '')} .x { font-family: $nav-font; }`).css;
  assert.match(css, /font-family: var\(--f-nav, var\(--type-label-font, var\(--f-body\)\)\)/);
});

// a rule's declarations in the compiled chrome CSS
const ruleOf = (css, selector) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(',').some((s) => s.trim() === selector))
    .map((m) => m[2])
    .join('\n');
const css = sass.compileString(chrome, {
  importers: [
    {
      findFileUrl: (u) => (u === 'tokens' ? new URL('../src/client/styles/_tokens.scss', import.meta.url) : null),
    },
  ],
}).css;

test('the desktop nav, the phone Menu button and the phone menu links use the nav font', () => {
  for (const sel of ['.nav__pill', '.nav__item', '.menu-toggle', '.mmenu__big'])
    assert.match(ruleOf(css, sel), /font-family: var\(--f-nav, /, sel);
  assert.doesNotMatch(ruleOf(css, '.mmenu__big'), /--f-display/);
});

test('guard: the chrome never writes the nav chain by hand (only $nav-font)', () => {
  assert.doesNotMatch(chrome, /--f-nav/);
  assert.doesNotMatch(chrome, /--type-label-font/);
  assert.equal([...chrome.matchAll(/font-family: \$nav-font;/g)].length, 4);
});

test('the Typography panel shows it after Display and Body, with its own placeholder and the shared reset', () => {
  const panel = read('src/editor/svelte/theme/ThemePanel.svelte');
  assert.match(panel, /`Same as \$\{style\} \(\$\{roleFontName\(role\)\}\)`/); // Same as Label (<font>)
  assert.match(panel, /TYPE_ROLE_FOLLOWS\[role\]/);
  assert.match(panel, /reset=\{roleReset\(role\)\}/);
  assert.match(panel, /\{#each TYPE_RESERVED\.fonts/); // the one row loop: no second copy per role
});
