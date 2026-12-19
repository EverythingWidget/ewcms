import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGutterGuard, FLIPS, WINDOW_MS } from '../../src/client/modules/gutter.js';

const at = (iw, ih, cw, now) => ({ iw, ih, cw, now });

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
  for (let i = 1; i <= 60; i++) g.step(at(900 - i, 800, i < 30 ? 900 - i : 885 - i, i * 16));
  assert.equal(g.locked, false);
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
  assert.equal(g.step(at(850, 800, 835, 500)), null);
  assert.equal(g.step(at(870, 800, 855, 516)), null);
  assert.equal(g.step(at(871, 800, 856, 532)), 'unlock');
  assert.equal(g.locked, false);
  const h = createGutterGuard();
  h.step(at(840, 800, 840, 0));
  loop(h, 8, 16);
  assert.equal(h.step(at(840, 930, 825, 500)), 'unlock');
});

