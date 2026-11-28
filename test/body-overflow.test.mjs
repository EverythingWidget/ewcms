// The page never shakes at a width where something pokes out below the body: the body clips its
// sides (overflow-x: clip) and is not a scroll container. overflow-x: hidden made overflow-y
// auto, so a list item's text running past the last row put a scrollbar inside the body: the
// content got 15px narrower (--cell, every height), the overflow went, the scrollbar with it,
// and the page flipped between the two every frame (seen at 320-360px wide on the home page).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/client/styles/_base.scss', import.meta.url), 'utf8');
const rule = (sel) => css.match(new RegExp(`\\n${sel} \\{([^}]*)\\}`))[1];

test('body clips its sides, never hidden (hidden would make it a scroller with a bar)', () => {
  const body = rule('body');
  assert.match(body, /overflow-x: clip;/);
  assert.doesNotMatch(body, /overflow(-[xy])?: (hidden|auto|scroll)/);
});

test('html clips the sides too (nothing wider than the screen widens the page)', () => {
  assert.match(rule('html'), /overflow-x: clip;/);
});
