import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { gsap } from 'gsap';
import { createStore } from '../../src/editor/store.js';

let mount;
let unmount;
let flushSync;
let AnimationsPanel;
let createLive;
let ui;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({
    Component: AnimationsPanel,
    mount,
    unmount,
    flushSync,
  } = await load('animations/AnimationsPanel.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui } = await loadModule('ui.svelte.js'));
});
after(cleanup);

const A = 'animations.json';

function setup(curtain = {}) {
  ui.sections['curtain:steps'] = false;
  const store = createStore();
  store.load({
    [A]: {
      version: 1,
      animations: {},
      targets: {},
      transitions: {
        page: {
          leave: { to: { autoAlpha: 0 }, duration: 0.5 },
          enter: { from: { autoAlpha: 0 }, duration: 1 },
          curtain: {
            label: true,
            total: 1.1,
            in: { duration: 0.3, ease: 'power4.out' },
            ...curtain,
          },
          mode: 'curtain',
        },
      },
    },
  });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(AnimationsPanel, {
    target,
    props: {
      live,
      bridge: { api: { gsap }, doc: null, animElements: () => [] },
      actions: undefined,
    },
  });
  flushSync();
  const card = () =>
    [...target.querySelectorAll('.list-item__main')].find((b) =>
      b.textContent.includes('Step timings'),
    );
  const popup = () =>
    [...document.body.querySelectorAll('.settings-popup')].find(
      (p) => p.getAttribute('aria-label') === 'Step timings settings',
    );
  const click = (el) => {
    el.click();
    flushSync();
  };
  return {
    store,
    target,
    card,
    popup,
    click,
    done: () => {
      unmount(app);
      target.remove();
      for (const p of document.body.querySelectorAll('.settings-popup')) p.remove();
      ui.sections['curtain:steps'] = false;
    },
  };
}

const labels = (root) =>
  [...root.querySelectorAll('.field__label')].map((l) =>
    l.textContent.trim().split(/\s+/).join(' '),
  );

test('#220: Step timings opens a popup with the step controls and closes again', () => {
  const c = setup();
  assert.ok(c.card(), 'Step timings card');
  assert.equal(c.popup(), undefined);
  assert.ok(!labels(c.target).includes('Curtain in (s)'));

  c.click(c.card());
  const pop = c.popup();
  assert.ok(pop, 'popup opens');
  const inPopup = labels(pop);
  for (const l of ['Curtain in (s)', 'Text stays (s)', 'Curtain out starts (s)'])
    assert.ok(inPopup.includes(l), `${l} in popup`);

  c.click(c.card());
  assert.equal(c.popup(), undefined);
  c.click(c.card());
  c.popup().querySelector('[aria-label="Close"]').click();
  flushSync();
  assert.equal(c.popup(), undefined);
  c.done();
});

test('#220: the Step timings meta says shared or individual eases', () => {
  const shared = setup();
  assert.match(shared.card().textContent.replace(/\s+/g, ' '), /8 steps · shared ease/);
  shared.done();
  const individual = setup({ easeMode: 'individual' });
  assert.match(individual.card().textContent.replace(/\s+/g, ' '), /8 steps · individual eases/);
  individual.done();
});

test('#220: editing a step in the popup updates animations.json', () => {
  const c = setup();
  c.click(c.card());
  const field = [...c.popup().querySelectorAll('.field')].find((f) => {
    const label = f.querySelector('.field__label');
    return label && label.textContent.trim().split(/\s+/).join(' ') === 'Text in starts (s)';
  });
  const input = field?.querySelector('input');
  assert.ok(input, 'Text in starts input');
  input.value = '0.2';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  assert.equal(c.store.current[A].transitions.page.curtain.textDelay, 0.2);
  c.done();
});
