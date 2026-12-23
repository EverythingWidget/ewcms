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

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  ({ Component: AnimationsPanel, mount, unmount, flushSync } = await load(
    'animations/AnimationsPanel.svelte',
  ));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});
after(cleanup);

const A = 'animations.json';
const page = () => ({
  leave: { to: { autoAlpha: 0 }, duration: 0.5, ease: 'power3.in' },
  enter: { from: { autoAlpha: 0 }, duration: 1, ease: 'expo.out' },
  curtain: { label: true, total: 1.1 },
});

function setup() {
  const store = createStore();
  store.load({ [A]: { version: 1, animations: {}, targets: {}, transitions: { page: page() } } });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(AnimationsPanel, {
    target,
    props: { live, bridge: { api: { gsap }, doc: null, animElements: () => [] }, actions: undefined },
  });
  flushSync();
  const section = () => target.querySelector('#page-entrance')?.closest('.collapsible') ?? target;
  const heads = () =>
    [...target.querySelectorAll('h3')].map((h) => h.textContent.trim().split(/\s+/).join(' '));
  const pick = (text) => {
    const b = [...target.querySelectorAll('[role="radio"], button')].find(
      (el) => el.textContent.trim() === text,
    );
    assert.ok(b, `option ${text}`);
    b.click();
    flushSync();
  };
  const checked = () =>
    [...target.querySelectorAll('[role="radio"]')]
      .filter((el) => el.getAttribute('aria-checked') === 'true')
      .map((el) => el.textContent.trim());
  return { store, heads, pick, checked, section, done: () => (unmount(app), target.remove()) };
}

test('#219: Page entrance switches None / Fade / Curtain and keeps the saved curtain and fades', () => {
  const c = setup();
  const options = [...c.section().querySelectorAll('[role="radio"]')].map((el) =>
    el.textContent.trim(),
  );
  assert.deepEqual(options, ['None', 'Fade', 'Curtain']);
  assert.deepEqual(c.checked(), ['Curtain']);
  assert.ok(c.heads().some((h) => h.startsWith('Curtain')));
  assert.ok(!c.heads().some((h) => h.startsWith('Page fade')));

  c.pick('Fade');
  assert.equal(c.store.current[A].transitions.page.mode, 'fade');
  assert.deepEqual(c.checked(), ['Fade']);
  assert.ok(c.heads().some((h) => h.startsWith('Page fade')));
  assert.ok(!c.heads().some((h) => h.startsWith('Curtain')));

  c.pick('None');
  assert.equal(c.store.current[A].transitions.page.mode, 'none');
  assert.ok(!c.heads().some((h) => h.startsWith('Page fade') || h.startsWith('Curtain')));

  c.pick('Curtain');
  assert.equal(c.store.current[A].transitions.page.mode, 'curtain');
  assert.ok(c.heads().some((h) => h.startsWith('Curtain')));
  assert.deepEqual(c.store.current[A].transitions.page, { ...page(), mode: 'curtain' });
  c.done();
});
