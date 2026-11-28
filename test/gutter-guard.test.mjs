// A page about as tall as the window doesn't shake: when the page's own scrollbar flips on and off
// with no window resize (its width, so its height, follows the bar: a loop, every frame), the
// html keeps the bar's room until the window has moved on. A page that doesn't loop never has it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGutterGuard, FLIPS, WINDOW_MS } from '../src/client/modules/gutter.js';

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const at = (iw, ih, cw, now) => ({ iw, ih, cw, now });

/** Feed a window that stays at 840 x 800 while the page's width flips 825 / 840, one frame apart. */
function loop(g, frames, t0 = 0) {
  const out = [];
  for (let i = 0; i < frames; i++) out.push(g.step(at(840, 800, i % 2 ? 840 : 825, t0 + i * 16)));
  return out;
}

test('a page whose width flips every frame (no resize) keeps the bar room after FLIPS flips', () => {
  const g = createGutterGuard();
  g.step(at(840, 800, 840, 0));
  const acts = loop(g, 10, 16);
  assert.equal(acts.indexOf('lock'), FLIPS - 1);
  assert.equal(acts.filter(Boolean).length, 1);
  assert.equal(g.locked, true);
});

test('a bar that comes once, or while the window is dragged, is no loop', () => {
  const g = createGutterGuard();
  g.step(at(900, 800, 900, 0));
  // dragging: the width changes every frame and the bar appears on the way (one flip)
  for (let i = 1; i <= 60; i++) g.step(at(900 - i, 800, i < 30 ? 900 - i : 885 - i, i * 16));
  assert.equal(g.locked, false);
  // a bar toggled by the page now and then (a menu opens), far apart: not a loop
  for (let i = 0; i < 8; i++) g.step(at(840, 800, i % 2 ? 840 : 825, 2000 + i * (WINDOW_MS + 1)));
  assert.equal(g.locked, false);
});

test('a resize between the flips starts the count again', () => {
  const g = createGutterGuard();
  g.step(at(840, 800, 840, 0));
  for (let i = 1; i <= 3; i++) g.step(at(840, 800, i % 2 ? 825 : 840, i * 16));
  g.step(at(838, 800, 823, 64));
  for (let i = 1; i <= 2; i++) g.step(at(838, 800, i % 2 ? 838 : 823, 64 + i * 16));
  assert.equal(g.locked, false);
});

test('it is let go when the window has moved on (more than two bars wide), not before', () => {
  const g = createGutterGuard();
  g.step(at(840, 800, 840, 0));
  loop(g, 8, 16);
  assert.equal(g.locked, true);
  assert.equal(g.step(at(850, 800, 835, 500)), null); // 10px: still in the loop's band
  assert.equal(g.step(at(870, 800, 855, 516)), null); // 30px (two bars): still
  assert.equal(g.step(at(871, 800, 856, 532)), 'unlock');
  assert.equal(g.locked, false);
  // or when the window's height moves on (the band moves with it)
  const h = createGutterGuard();
  h.step(at(840, 800, 840, 0));
  loop(h, 8, 16);
  assert.equal(h.step(at(840, 930, 825, 500)), 'unlock');
});

test('the main entry watches it; the site\'s styles never set the gutter themselves', () => {
  assert.match(read('client/main.js'), /import \{ watchGutter \} from '\.\/modules\/gutter\.js';/);
  assert.match(read('client/main.js'), /\n {2}watchGutter\(\);/);
  // it is set on the html from the watcher, only while the loop is on: a short page keeps its
  // full width (and test/preview-scrollbar.test.mjs: _base.scss has no scrollbar rules)
  const js = read('client/modules/gutter.js');
  assert.match(js, /root\.style\.scrollbarGutter = 'stable'/);
  assert.match(js, /root\.style\.removeProperty\('scrollbar-gutter'\)/);
  assert.doesNotMatch(read('client/styles/_base.scss'), /scrollbar-gutter/);
});
