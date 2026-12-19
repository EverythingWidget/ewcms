import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enterView } from '../../src/client/lib/enter-view.js';

function fakeGsap() {
  const tweens = [];
  return {
    tweens,
    set() {},
    fromTo(target, from, to) {
      const tween = { target, to, then: (r) => r() };
      tweens.push(tween);
      return tween;
    },
  };
}

const enter = { from: { autoAlpha: 0, y: 20 }, duration: 0.2, ease: 'power2.out' };

test('page enter: the new view mounts when the enter tween completes, whatever its length', async () => {
  for (const duration of [0.2, 1.4]) {
    const gsap = fakeGsap();
    const mounted = [];
    const view = {};
    enterView(gsap, view, {
      enter: { ...enter, duration },
      reduced: false,
      onMount: (v) => mounted.push(v),
    });
    const [tween] = gsap.tweens;
    assert.equal(tween.to.duration, duration);
    assert.deepEqual(mounted, []);
    tween.to.onComplete();
    assert.deepEqual(mounted, [view]);
  }
});

test('page enter with reduced motion: the new view mounts at once', () => {
  const gsap = fakeGsap();
  const mounted = [];
  const view = {};
  enterView(gsap, view, { enter, reduced: true, onMount: (v) => mounted.push(v) });
  assert.deepEqual(mounted, [view]);
  assert.equal(gsap.tweens[0].to.onComplete, undefined);
});
