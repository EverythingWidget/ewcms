import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPE_RESERVED,
  TYPE_ROLE_FOLLOWS,
  typeVarList,
  checkType,
  typeFontWarnings,
} from '../../src/render/layout/type.js';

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


test('checkType: typography.nav takes size, weight, letterSpacing and case; bad case or unknown key rejected', () => {
  assert.deepEqual(
    checkType({ nav: { size: 16, weight: 700, letterSpacing: 0.01, case: 'none' } }),
    [],
  );
  assert.deepEqual(checkType({ nav: { case: 'small-caps' } }), [
    'typography.nav.case must be none, uppercase, lowercase, capitalize',
  ]);
  assert.deepEqual(checkType({ nav: { weight: 450 } }), [
    'typography.nav.weight must be 300, 400, 500, 600, 700',
  ]);
  assert.deepEqual(checkType({ nav: { font: 'DM Mono' } }), ['typography.nav: unknown key "font"']);
  assert.deepEqual(checkType({ nav: 3 }), [
    'typography.nav must be an object { size, weight, letterSpacing, case }',
  ]);
});

test('typography.nav writes the nav text variables; left out, nothing is written', () => {
  assert.deepEqual(
    typeVarList({ typography: { nav: { size: 16, weight: 700, letterSpacing: 0.01, case: 'none' } } }),
    [
      ['--nav-size', '16px'],
      ['--nav-weight', '700'],
      ['--nav-letter-spacing', '0.01em'],
      ['--nav-case', 'none'],
    ],
  );
  assert.deepEqual(typeVarList({ typography: { nav: { size: 0, case: 'wide' } } }), []);
  assert.deepEqual(typeVarList({}), []);
});
