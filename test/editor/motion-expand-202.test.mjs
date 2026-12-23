import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';

let mount;
let unmount;
let flushSync;
let AnimationsPanel;
let ui;
let applyPlace;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({
    Component: AnimationsPanel,
    mount,
    unmount,
    flushSync,
  } = await load('animations/AnimationsPanel.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  ({ applyPlace } = await loadModule('state/at.js'));
});
after(cleanup);

const live = {
  current: () => ({ defaults: {}, animations: {}, targets: {} }),
  read: (fn) => fn(),
  get: () => undefined,
  changed: () => false,
  store: { set() {} },
};

function setup() {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(AnimationsPanel, {
    target,
    props: { live, bridge: { doc: null, api: null }, actions: {} },
  });
  flushSync();
  const motion = () =>
    [...target.querySelectorAll('.card__head')].find((h) => /Motion/.test(h.textContent));
  return {
    isOpen: () => motion().getAttribute('aria-expanded') === 'true',
    done: () => (unmount(app), target.remove()),
  };
}

test('#202: the Motion section starts closed, and opens when a library animation is in the URL', () => {
  ui.library.name = '';
  delete ui.sections['animations:motion'];
  const c = setup();
  assert.equal(c.isOpen(), false, 'closed by default');
  applyPlace({ panel: 'animations', edit: false, sub: 'fade-up' });
  flushSync();
  assert.equal(c.isOpen(), true, 'a library animation opens Motion');
  c.done();
});

test('#202: loading with a library animation already set opens the Motion section', () => {
  delete ui.sections['animations:motion'];
  applyPlace({ panel: 'animations', edit: false, sub: 'fade-up' });
  const c = setup();
  assert.equal(c.isOpen(), true);
  c.done();
  ui.library.name = '';
});
