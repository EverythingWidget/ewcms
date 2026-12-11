// Issue #21: the Navigation font role. typography.fonts.nav -> --f-nav; left out it follows Label
// (the label style's font, else Body). The chain is written once, as $nav-font (_tokens.scss);
// the desktop nav, the phone Menu button and the phone menu's large links all use it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPE_RESERVED,
  TYPE_ROLE_FOLLOWS,
  typeVarList,
  checkType,
  typeFontWarnings,
} from '../src/render/layout/type.js';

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


// a rule's declarations in the compiled chrome CSS

