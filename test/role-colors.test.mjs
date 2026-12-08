// Role colors: ewcms check rejects a leftover colorThemes / colorTheme and names the new keys,
// and the renderer doesn't read a leftover colorTheme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../src/render/validate.js';
import { leftoverRoleColorsProblems } from '../src/render/colors.js';
import { sectionClass } from '../src/render/layout/index.js';

const GONE_THEMES = leftoverRoleColorsProblems({ colorThemes: {} })[0];
const GONE_NAME = leftoverRoleColorsProblems({ colorTheme: 'darkest' })[0];

test('ewcms check errors on leftover colorThemes / colorTheme and names the new keys', () => {
  assert.match(GONE_THEMES, /"colorThemes" is gone: it is "roleColors" now/);
  assert.match(GONE_NAME, /"colorTheme" is gone: it is "roleColorsName" now/);
  assert.deepEqual(
    checkContent('theme.json', { version: 1, colorThemes: { dark: { text: 5 } } }),
    [GONE_THEMES],
  );
  assert.deepEqual(checkContent('theme.json', { version: 1, colorTheme: 'darkest' }), [GONE_NAME]);
  // theme.json "color" (brand / theme-color / scheme) is not this rename
  assert.deepEqual(
    checkContent('theme.json', { version: 1, color: { themeColor: '#050505', scheme: 'dark' } }),
    [],
  );
  const page = (section) => ({
    version: 1,
    kind: 'page',
    id: 'pag-rcl1',
    sections: [{ id: 'sec-rcl1', widgets: [], ...section }],
  });
  assert.deepEqual(checkContent('pages/x/index.json', page({ colorTheme: 'light' })), [
    `section 1: ${GONE_NAME}`,
  ]);
  assert.deepEqual(
    checkContent('header.json', { version: 1, header: [], colorTheme: 'dark' }),
    [GONE_NAME],
  );
});

test('a leftover colorTheme is not read: the class comes only from roleColorsName', () => {
  assert.equal(sectionClass({ colorTheme: 'light' }), 'sec');
  assert.equal(sectionClass({ roleColorsName: 'light' }), 'sec rc-light');
});
