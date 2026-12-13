// Which content changes on disk are the editor's own writes and which are someone else's, such as
// an agent's (src/cli/own-writes.mjs). The dev server tells the editor only about the latter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOwnWrites } from '../src/cli/own-writes.mjs';

const FILE = '/site/content/pages/pag-home.json';
const clock = (t = 0) => ({ now: () => t, set: (v) => (t = v) });

test("a file left as the editor's save wrote it is its own write, even when reported twice", () => {
  const time = clock();
  const own = createOwnWrites(time.now);
  own.wrote(new Map([[FILE, '{"a":1}']]));
  assert.equal(own.isOwn(FILE, '{"a":1}'), true);
  time.set(60_000);
  assert.equal(own.isOwn(FILE, '{"a":1}'), true);
});

test('a change 100 ms after a save that leaves other content is an agent change', () => {
  const time = clock();
  const own = createOwnWrites(time.now);
  own.wrote(new Map([[FILE, '{"a":1}']]));
  time.set(100);
  assert.equal(own.isOwn(FILE, '{"a":2}'), false);
  // and the editor's old text coming back later is not taken for the editor's own either
  assert.equal(own.isOwn(FILE, '{"a":1}'), false);
});

test("a save of one file doesn't hide a change to another", () => {
  const own = createOwnWrites(() => 0);
  own.wrote(new Map([[FILE, '{"a":1}']]));
  assert.equal(own.isOwn('/site/content/site.json', '{"b":1}'), false);
});

test("a file deleted after the save is not the editor's own write", () => {
  const own = createOwnWrites(() => 0);
  own.wrote(new Map([[FILE, '{"a":1}']]));
  assert.equal(own.isOwn(FILE, null), false);
});

test('an operation that writes without its text (add page, media): the next moments count as its own, then not', () => {
  const time = clock();
  const own = createOwnWrites(time.now);
  own.wrote(undefined);
  time.set(500);
  assert.equal(own.isOwn(FILE, '{"new":true}'), true);
  time.set(2500);
  assert.equal(own.isOwn(FILE, '{"new":true}'), false);
});
