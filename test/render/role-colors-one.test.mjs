import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roleColorsProblems, withRoleColors } from '../../src/render/theme/colors.js';
import { checkContent } from '../../src/render/check/validate.js';
import {
  FOLLOW,
  followEdit,
  followShown,
  roleColorsEdit,
  roleColorsShown,
  siteRoleColorsEdit,
} from '../../src/editor/lib/role-colors.js';

test('roleColorsProblems: left out or a theme name is fine, anything else names the themes', () => {
  assert.deepEqual(roleColorsProblems(undefined), []);
  for (const n of ['lightest', 'light', 'accent', 'dark', 'darkest'])
    assert.deepEqual(roleColorsProblems(n), []);
  assert.deepEqual(roleColorsProblems('Dark'), [
    '"roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "Dark"',
  ]);
  assert.equal(roleColorsProblems(3).length, 1);
});

test('withRoleColors: the theme class added, or the classes alone', () => {
  assert.equal(withRoleColors('sec sec--full', 'light'), 'sec sec--full rc-light');
  assert.equal(withRoleColors('header', undefined), 'header');
  assert.equal(withRoleColors('header', 'blue'), 'header');
});

test('the picker stores the name, or nothing for its fallback', () => {
  assert.equal(roleColorsEdit('light', 'darkest'), 'light');
  assert.equal(roleColorsEdit('darkest', 'darkest'), undefined);
  assert.equal(roleColorsEdit('nope', 'darkest'), undefined);
  assert.equal(roleColorsShown(undefined, 'dark'), 'dark');
  assert.equal(roleColorsShown('accent', 'dark'), 'accent');
  assert.equal(siteRoleColorsEdit('darkest'), undefined);
});

test('one check, one class helper, one picker: no copies left', () => {
  const want = roleColorsProblems('Dark')[0];
  const header = checkContent('header.json', { version: 1, roleColorsName: 'Dark' });
  assert.ok(
    header.some((p) => p.endsWith(want)),
    header.join(' | '),
  );
  const page = checkContent('pages/pag-home.json', {
    version: 1,
    kind: 'page',
    id: 'pag-home',
    sections: [{ id: 'sec-aaaa', roleColorsName: 'Dark', widgets: [] }],
  });
  assert.ok(
    page.some((p) => p.endsWith(want)),
    page.join(' | '),
  );
});

test("a picker that follows the site: The site's stores nothing, an explicit pick is stored", () => {
  assert.equal(followEdit('darkest'), 'darkest');
  assert.equal(followEdit('light'), 'light');
  assert.equal(followEdit(FOLLOW), undefined);
  assert.equal(followEdit(''), undefined);
  assert.equal(followEdit('nope'), undefined);
  assert.deepEqual(followShown(undefined, 'darkest'), {
    value: '',
    own: false,
    inherited: 'darkest',
  });
  assert.deepEqual(followShown('darkest', 'darkest'), {
    value: 'darkest',
    own: true,
    inherited: 'darkest',
  });
  assert.deepEqual(followShown('bad', 'dark'), { value: '', own: false, inherited: 'dark' });
  assert.equal(roleColorsEdit('darkest', 'darkest'), undefined);
});

