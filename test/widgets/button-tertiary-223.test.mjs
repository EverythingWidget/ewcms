import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkColors, roleColorsCss, contrastWarnings, rolesOf, ROLES } from '../../src/render/theme/colors.js';

const rule = (css, selector) => css.split('\n').find((l) => l.startsWith(`${selector} {`)) || '';
const PALETTE = ['#000000', '#111111', '#777777', '#cccccc', '#ffffff'];

test('a theme without the new button keys builds, passes the check, and gets their defaults', () => {
  assert.deepEqual(checkColors({ palette: PALETTE, roleColors: { dark: { button: 'glass' } } }), []);
  for (const name of ['lightest', 'light', 'accent', 'dark', 'darkest']) {
    const r = rolesOf({}, name);
    assert.equal(r.buttonSecondary, 'transparent');
    assert.equal(r.buttonTertiary, 'transparent');
    assert.equal(r.buttonSecondaryText, r.buttonText);
    assert.equal(r.buttonTertiaryText, r.buttonText);
  }
  const css = roleColorsCss({});
  const sec = ':root .buttonwidget .btn.btn--secondary, .rc-darkest .buttonwidget .btn.btn--secondary';
  assert.match(rule(css, sec.replaceAll('.btn--secondary', '.btn--secondary::before')), /background: transparent; box-shadow: inset 0 0 0 1px var\(--color-button-secondary-text\)/);
  assert.match(rule(css, sec), /color: var\(--color-button-secondary-text\)/);
  const ter = ':root .buttonwidget .btn.btn--tertiary, .rc-darkest .buttonwidget .btn.btn--tertiary';
  assert.match(rule(css, ter.replaceAll('.btn--tertiary', '.btn--tertiary::before')), /background: transparent; box-shadow: none/);
  assert.match(rule(css, ter), /color: var\(--color-button-tertiary-text\)/);
  assert.match(rule(css, ter.replaceAll('.btn--tertiary', '.btn--tertiary:hover::before')), /color-mix\(in oklab, var\(--color-button-tertiary-text\) 8%, transparent\)/);
});

test('the new keys are accepted in a role colors set and a template entry, and the CSS carries them', () => {
  assert.deepEqual(
    checkColors({
      roleColors: {
        dark: {
          buttonSecondary: 'glass',
          buttonSecondaryText: 2,
          buttonTertiary: '#c9a27a',
          buttonTertiaryText: 1,
          templates: { 'preset:card': { buttonSecondary: 3, buttonTertiaryText: 'transparent' } },
        },
      },
    }),
    ['"roleColors.dark.templates.preset:card.buttonTertiaryText" can\'t be "transparent": only a fill can (Background, Button, Line, Header)'],
  );
  assert.deepEqual(
    checkColors({
      roleColors: {
        dark: {
          buttonSecondary: 'transparent',
          buttonTertiary: 'glass',
          templates: { 'preset:card': { buttonSecondary: 3, buttonTertiary: 'transparent', buttonTertiaryText: 4 } },
        },
      },
    }),
    [],
  );
  const css = roleColorsCss({
    roleColors: { light: { buttonSecondary: 2, buttonTertiary: 'glass', templates: { 'preset:card': { buttonTertiary: 3 } } } },
  });
  assert.match(rule(css, '.rc-light'), /--color-button-secondary: var\(--palette-2\);/);
  assert.match(rule(css, '.rc-light'), /--color-button-tertiary: transparent;/);
  assert.match(rule(css, '.rc-light .buttonwidget .btn.btn--secondary::before'), /background: var\(--color-button-secondary\); box-shadow: none/);
  assert.match(rule(css, '.rc-light .buttonwidget .btn.btn--tertiary::before'), /background: var\(--glass-fill\);/);
  assert.match(rule(css, '.rc-light .tpl-preset-card'), /--color-button-tertiary: var\(--palette-3\)/);
  assert.match(rule(css, '.rc-light .tpl-preset-card .buttonwidget .btn.btn--tertiary::before'), /background: var\(--color-button-tertiary\)/);
});

test('low contrast between a new text role and its fill, or Background when transparent, is reported', () => {
  const warn = (t) => contrastWarnings({ palette: PALETTE, roleColors: { dark: t } }).filter((w) => w.startsWith('roleColors.dark:'));
  assert.deepEqual(warn({ buttonSecondary: 5, buttonSecondaryText: 1 }).filter((w) => /Secondary/.test(w)), []);
  assert.match(warn({ buttonSecondary: 5, buttonSecondaryText: 5 }).join('\n'), /Secondary button text on Secondary button has contrast/);
  assert.match(warn({ buttonSecondaryText: 2 }).join('\n'), /Secondary button text on Secondary button has contrast/);
  assert.match(warn({ buttonTertiary: 'glass', buttonTertiaryText: 2 }).join('\n'), /Tertiary button text on Tertiary button has contrast/);
  assert.deepEqual(warn({ buttonTertiary: 1, buttonTertiaryText: 5 }).filter((w) => /Tertiary/.test(w)), []);
});

test('the button roles are labelled Primary, Secondary and Tertiary', () => {
  const labels = Object.fromEntries(ROLES.map((r) => [r.key, r.label]));
  assert.equal(labels.button, 'Primary button');
  assert.equal(labels.buttonText, 'Primary button text');
  assert.equal(labels.buttonTertiaryText, 'Tertiary button text');
});
