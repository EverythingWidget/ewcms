// #19 naming: "part" is only the site shell (the Header and the Footer). The footer file has no
// "kind"; an item's properties in a value are "elements" (src/render/layout/elements.js), and so
// are the Theme area's Color, Typography and Layout screens (ui.themeElement, ColorElement).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { FOOTER, contentFromFiles, docKindOf } from '../src/render/files.js';
import { checkContent } from '../src/render/validate.js';
import {
  elementText,
  isElements,
  isPropertyElement,
  parseTyped,
} from '../src/render/layout/elements.js';

const git = (...a) => {
  try {
    return execFileSync('git', a, { encoding: 'utf8' });
  } catch (e) {
    if (e.status === 1) return '';
    throw e;
  }
};

test('the footer: { version, sections }, no "kind"; a page file keeps kind "page"', () => {
  assert.equal(docKindOf(FOOTER), 'footer');
  assert.equal(docKindOf('pages/index.json'), 'page');
  assert.deepEqual(checkContent(FOOTER, { version: 1, sections: [] }), []);
  assert.match(
    checkContent(FOOTER, { version: 1, kind: 'part', sections: [] }).join(),
    /"kind" must be left out/,
  );
  assert.deepEqual(contentFromFiles({}).footer, { sections: [] });
  for (const f of ['default-site', 'test/fixtures/site-a', 'test/fixtures/site-b']) {
    const footer = JSON.parse(readFileSync(`${f}/content/footer.json`, 'utf8'));
    assert.equal('kind' in footer, false, f);
  }
});

test("a value's properties are elements: parsed, recognised and shown", () => {
  const v = parseTyped('{role} in Amsterdam');
  assert.deepEqual(v, [{ property: 'role' }, { t: ' in Amsterdam' }]);
  assert.ok(isElements(v));
  assert.ok(isPropertyElement(v[0]));
  assert.equal(elementText(v[0], { item: { role: 'Model' } }), 'Model');
});

test('guard: no "part" for anything but the site shell in code, content or docs', () => {
  const old = git(
    'grep',
    '-n',
    '-E',
    String.raw`\b(isParts|isTextParts?|isPropertyPart|partText|partEmpty|partLabel|propertyPartsOf|PartsInput|ColorPart|THEME_PARTS|themePart)\b|parts-input|layout/parts\.js|"kind": "part"|data-theme-part`,
    '--',
    'src',
    'default-site',
    'test/fixtures',
    'docs',
    'sandbox',
    ':!*.test.mjs',
  ).trim();
  assert.equal(old, '', old);
});
