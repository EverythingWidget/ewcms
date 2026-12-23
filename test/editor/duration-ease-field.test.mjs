import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

const gsap = { parseEase: () => (p) => p };

let DurationEaseField;
let MotionField;
let EntranceFade;
let mount;
let unmount;
let flushSync;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({
    Component: DurationEaseField,
    mount,
    unmount,
    flushSync,
  } = await load('animations/DurationEaseField.svelte'));
  ({ Component: MotionField } = await load('animations/MotionField.svelte'));
  ({ Component: EntranceFade } = await load('animations/EntranceFade.svelte'));
});
after(cleanup);

function render(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}

function pickEase(target, name) {
  target.querySelector('.ease__toggle').click();
  flushSync();
  const option = [...document.querySelectorAll('button')].find(
    (b) =>
      b.textContent.trim() === name ||
      b.getAttribute('title') === name ||
      b.getAttribute('aria-label') === name,
  );
  assert.ok(option, `ease option ${name}`);
  option.click();
  flushSync();
}

function typeDuration(target, label, value) {
  const input = target.querySelector(`input[aria-label="${label}: duration"]`);
  assert.ok(input, `duration input for ${label}`);
  input.value = String(value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  return input;
}

test('DurationEaseField reports duration edits and shows the given values', () => {
  const durations = [];
  const view = render(DurationEaseField, {
    gsap,
    label: 'Slide',
    duration: 0.4,
    ease: 'power2.out',
    max: 5,
    step: 0.05,
    onduration: (v) => durations.push(v),
    onease: () => {},
  });
  typeDuration(view.target, 'Slide', 1.25);
  assert.equal(Number(durations.at(-1)), 1.25);
  view.done();
});

test('DurationEaseField reports the picked ease', () => {
  const eases = [];
  const view = render(DurationEaseField, {
    gsap,
    label: 'Slide',
    duration: 0.4,
    ease: 'none',
    onduration: () => {},
    onease: (v) => eases.push(v),
  });
  pickEase(view.target, 'sine.in');
  assert.deepEqual(eases, ['sine.in']);
  view.done();
});

test('MotionField pair writes duration and ease to their own paths', () => {
  const writes = [];
  const def = { kind: 'pair', label: 'Move', paths: ['/d', '/e'], max: 5, step: 0.1 };
  const view = render(MotionField, {
    def,
    value: [0.5, 'none'],
    gsap,
    onvalue: (path, v) => writes.push([path, v]),
  });
  typeDuration(view.target, 'Move', 2);
  pickEase(view.target, 'sine.in');
  assert.deepEqual(
    writes.map(([p, v]) => [p, p === '/d' ? Number(v) : v]),
    [
      ['/d', 2],
      ['/e', 'sine.in'],
    ],
  );
  view.done();
});

test('EntranceFade writes each step duration and ease to the page transition', () => {
  const sets = [];
  const live = {
    get: () => undefined,
    changed: () => false,
    store: { set: (file, ptr, v) => sets.push([ptr, v]) },
  };
  const view = render(EntranceFade, { live, gsap });
  typeDuration(view.target, 'Fade in new page (s)', 0.75);
  assert.deepEqual(
    sets.map(([p, v]) => [p, Number(v)]),
    [['/transitions/page/enter/duration', 0.75]],
  );
  view.done();
});
