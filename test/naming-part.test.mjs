// #19 naming: "part" is only the site shell (the Header and the Footer). The footer file has no
// "kind"; an item's properties in a value are "segments" (src/render/layout/segments.js), and "elements" stays for the Theme area's Color, Typography and Layout screens (ui.themeElement, ColorElement).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOOTER, contentFromFiles, docKindOf } from '../src/render/files.js';
import { checkContent } from '../src/render/validate.js';
import {
  segmentText,
  isSegments,
  isPropertySegment,
  parseTyped,
} from '../src/render/layout/segments.js';

test('the footer: { version, sections }, no "kind"; a page file keeps kind "page"', () => {
  assert.equal(docKindOf(FOOTER), 'footer');
  assert.equal(docKindOf('pages/pag-boha.json'), 'page');
  assert.deepEqual(checkContent(FOOTER, { version: 1, sections: [] }), []);
  assert.match(
    checkContent(FOOTER, { version: 1, kind: 'part', sections: [] }).join(),
    /"kind" must be left out/,
  );
  assert.deepEqual(contentFromFiles({}).footer, { sections: [] });
  for (const f of ['default-site', 'test/fixtures/site-a', 'test/fixtures/site-b']) {
    const footer = JSON.parse(readFileSync(`${f}/content/en/footer.json`, 'utf8'));
    assert.equal('kind' in footer, false, f);
  }
});

test("a value's properties are segments: parsed, recognised and shown", () => {
  const v = parseTyped('{role} in Amsterdam');
  assert.deepEqual(v, [{ property: 'role' }, { t: ' in Amsterdam' }]);
  assert.ok(isSegments(v));
  assert.ok(isPropertySegment(v[0]));
  assert.equal(segmentText(v[0], { item: { role: 'Model' } }), 'Model');
});
