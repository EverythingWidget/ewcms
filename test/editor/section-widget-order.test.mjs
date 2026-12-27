import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';

const F = 'pages/pag-home.json';
const popupStub = { place: () => ({ left: 0, top: 0 }), drag: () => {} };

const page = (section = {}) => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections: [{ id: 'sec-a', widgets: [], ...section }],
});

let SectionPopup;
let mount;
let unmount;
let flushSync;
let createLive;
let setForm;

before(async () => {
  ({ Component: SectionPopup, mount, unmount, flushSync } = await load('sections/SectionPopup.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ setForm } = await loadModule('state/ui.svelte.js'));
});

after(() => {
  cleanup();
});

const press = (el) => el.dispatchEvent(new Event('click', { bubbles: true }));

function openPopup(section = {}) {
  const store = createStore();
  store.load({ [F]: page(section) });
  const live = createLive(store);
  setForm('sec-a/layout');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionPopup, {
    target,
    props: { live, bridge: null, file: F, id: 'sec-a', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog = document.body.querySelector('[role="dialog"]');
  return {
    store,
    dialog,
    done() {
      unmount(app);
      target.remove();
    },
  };
}

test('section settings Widget order shows Free and Stacked with text and icon', () => {
  const { dialog, done } = openPopup();
  try {
    const labels = [...dialog.querySelectorAll('.field__label')].map((el) => el.textContent.trim());
    assert.ok(labels.some((t) => t.startsWith('Widget order')));
    const group = [...dialog.querySelectorAll('[role="radiogroup"]')].find((el) =>
      /Free/.test(el.textContent) && /Stacked/.test(el.textContent),
    );
    assert.ok(group, 'Widget order is a segmented control');
    const buttons = [...group.querySelectorAll('[role="radio"]')];
    assert.equal(buttons.length, 2);
    assert.match(buttons[0].textContent, /Free/);
    assert.match(buttons[1].textContent, /Stacked/);
    assert.ok(buttons[0].querySelector('.fa-table-cells'));
    assert.ok(buttons[1].querySelector('.fa-bars'));
  } finally {
    done();
  }
});

test('choosing Stacked stores flow stacked and Free leaves flow out', () => {
  const { store, dialog, done } = openPopup();
  try {
    const stacked = [...dialog.querySelectorAll('[role="radio"]')].find((b) =>
      /Stacked/.test(b.textContent),
    );
    press(stacked);
    flushSync();
    assert.equal(store.get(F, '/sections/0/flow'), 'stacked');
    const free = [...dialog.querySelectorAll('[role="radio"]')].find((b) => /Free/.test(b.textContent));
    press(free);
    flushSync();
    assert.equal(store.get(F, '/sections/0/flow'), undefined);
  } finally {
    done();
  }
});
