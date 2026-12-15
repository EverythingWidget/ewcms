// Item theme tokens (--item-*): what a list's items look like, themeable; today's look by default.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sass from 'sass';
import { fileURLToPath } from 'node:url';

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));
const css = sass.compileString("@use 'tokens';", {
  loadPaths: [dir('../default-site/theme/')],
  importers: [
    {
      findFileUrl: (u) =>
        u.startsWith('site-core/')
          ? new URL(`../src/client/styles/_${u.slice(10)}.scss`, import.meta.url)
          : null,
    },
  ],
}).css;
const root = Object.fromEntries(
  [...css.matchAll(/(--item-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
);

test('the theme defines every item token', () => {
  for (const k of [
    'radius',
    'border',
    'shadow',
    'pad',
    'pad-s',
    'pad-m',
    'pad-l',
    'gap',
    'image-ratio',
    'image-fit',
  ])
    assert.ok(root[`--item-${k}`], `--item-${k}`);
});

test("the defaults are today's cards: no box, 4px radius, 16px gap; paddings on the 4px grid", () => {
  assert.equal(root['--item-radius'], '4px');
  assert.equal(root['--item-gap'], '16px');
  assert.deepEqual(
    [root['--item-border'], root['--item-shadow'], root['--item-pad']],
    ['inset 0 0 0 0 transparent', '0 0 0 0 transparent', '0px'],
  );
  // border and shadow are box-shadow values listed together (never "none"); the image 4:5, filled
  assert.deepEqual([root['--item-image-ratio'], root['--item-image-fit']], ['4 / 5', 'cover']);
  // the fill is no token: each item sets its own (an item in another's, test/color-templates)
  assert.equal(root['--item-bg'], undefined);
  for (const k of ['pad-s', 'pad-m', 'pad-l'])
    assert.equal(parseInt(root[`--item-${k}`]) % 4, 0, k);
});

test('the shadow is one theme token for every item: no size steps', () => {
  assert.equal(root['--item-shadow'], '0 0 0 0 transparent');
  for (const k of ['shadow-s', 'shadow-m', 'shadow-l'])
    assert.equal(root[`--item-${k}`], undefined, k);
});
