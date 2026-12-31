import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import sectionSchema from '../../src/editor/forms/section.form.schema.json' with { type: 'json' };
import { formSchemaProblems } from '../../src/editor/forms/schema.js';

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
let ui;
let setForm;

before(async () => {
  ({ Component: SectionPopup, mount, unmount, flushSync } = await load('sections/SectionPopup.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui, setForm } = await loadModule('state/ui.svelte.js'));
});

after(() => {
  ui.viewport = 'desktop';
  ui.secRows = null;
  cleanup();
});

const press = (el) => el.dispatchEvent(new Event('click', { bubbles: true }));

function openPopup(section = {}, { viewport = 'desktop', bridge = null } = {}) {
  const store = createStore();
  store.load({ [F]: page(section) });
  const live = createLive(store);
  ui.viewport = viewport;
  ui.secRows = null;
  setForm('sec-a/layout');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionPopup, {
    target,
    props: { live, bridge, file: F, id: 'sec-a', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog = document.body.querySelector('[role="dialog"]');
  return {
    store,
    live,
    dialog,
    done() {
      unmount(app);
      target.remove();
      ui.viewport = 'desktop';
      ui.secRows = null;
    },
  };
}

const fieldLabels = (dialog) =>
  [...(dialog.querySelector('[role="tabpanel"]:not([aria-hidden="true"])') || dialog).querySelectorAll('.field__label')].map((el) => {
    const copy = el.cloneNode(true);
    for (const n of copy.querySelectorAll('.info-help__describedby')) n.remove();
    return copy.textContent.trim();
  });

test('section schema Layout tab lists Name, Height, Width and Rows and passes validation', () => {
  assert.deepEqual(formSchemaProblems(sectionSchema), []);
  const layout = sectionSchema.tabs.find((t) => t.id === 'layout');
  assert.deepEqual(
    layout.fields.map((f) => f.label),
    ['Name', 'Height', 'Space below', 'Width', 'Widget order', 'Rows'],
  );
});

test('Layout tab renders Height and Width with drawn SVG icons', () => {
  const { dialog, done } = openPopup();
  try {
    assert.deepEqual(fieldLabels(dialog), ['Name', 'Height', 'Space below', 'Width', 'Widget order']);
    const heightGroup = dialog.querySelector('[role="radiogroup"][aria-labelledby="sec-a-height"]');
    const widthGroup = dialog.querySelector('[role="radiogroup"][aria-labelledby="sec-a-width"]');
    assert.ok(heightGroup);
    assert.ok(widthGroup);
    const heightButtons = [...heightGroup.querySelectorAll('[role="radio"]')];
    const widthButtons = [...widthGroup.querySelectorAll('[role="radio"]')];
    assert.equal(heightButtons.length, 5);
    assert.equal(widthButtons.length, 2);
    assert.ok(heightButtons.every((b) => b.querySelector('svg')));
    assert.ok(widthButtons.every((b) => b.querySelector('svg')));
    assert.equal(dialog.querySelector('.section-settings__fields'), null);
  } finally {
    done();
  }
});

test('choosing At least a number of rows shows Rows and sets rows.min; choosing another height hides Rows and clears rows', () => {
  const secEl = document.createElement('div');
  secEl.setAttribute('data-sec', 'sec-a');
  secEl.style.setProperty('--frows', '14');
  const bridge = { doc: { querySelector: (sel) => (sel.includes('sec-a') ? secEl : null) } };
  const { store, dialog, done } = openPopup({}, { bridge });
  try {
    assert.ok(!fieldLabels(dialog).includes('Rows'));
    press(dialog.querySelector('button[aria-label="At least a number of rows"]'));
    flushSync();

    assert.equal(store.get(F, '/sections/0/height'), 'custom');
    assert.equal(store.get(F, '/sections/0/rows/min'), 14);
    assert.ok(fieldLabels(dialog).includes('Rows'));

    const numberByLabel = (label) => {
      const field = [...dialog.querySelectorAll('.field')].find((f) =>
        f.querySelector('.field__label')?.textContent.trim().startsWith(label),
      );
      return field?.querySelector('input[type="number"]');
    };
    assert.equal(numberByLabel('Rows').value, '14');

    ui.secRows = { id: 'sec-a', rows: 19 };
    flushSync();
    assert.equal(numberByLabel('Rows').value, '19');

    ui.secRows = null;
    press(dialog.querySelector('button[aria-label="At least 1/2 of the screen"]'));
    flushSync();

    assert.equal(store.get(F, '/sections/0/height'), 'half');
    assert.equal(store.get(F, '/sections/0/rows'), undefined);
    assert.ok(!fieldLabels(dialog).includes('Rows'));
  } finally {
    done();
  }
});

test('phone view labels Height as Phone height, writes /phone/height, and resets /phone/height', () => {
  const { store, dialog, done } = openPopup({}, { viewport: 'phone' });
  try {
    assert.ok(fieldLabels(dialog).includes('Phone height (desktop)'));
    assert.equal(dialog.querySelector('button[aria-label="Reset phone height"]'), null);

    press(dialog.querySelector('button[aria-label="At least 1/2 of the screen"]'));
    flushSync();

    assert.equal(store.get(F, '/sections/0/phone/height'), 'half');
    assert.ok(fieldLabels(dialog).includes('Phone height'));
    const reset = dialog.querySelector('button[aria-label="Reset phone height"]');
    assert.ok(reset);

    press(reset);
    flushSync();

    assert.equal(store.get(F, '/sections/0/phone/height'), undefined);
    assert.ok(fieldLabels(dialog).includes('Phone height (desktop)'));
  } finally {
    done();
  }
});

test('phone view labels Rows as Phone rows and writes /phone/rows/min', () => {
  const { store, dialog, done } = openPopup(
    { height: 'custom', rows: { min: 10 }, phone: { height: 'custom', rows: { min: 6 } } },
    { viewport: 'phone' },
  );
  try {
    assert.ok(fieldLabels(dialog).includes('Phone rows'));
    const input = [...dialog.querySelectorAll('.field')]
      .find((f) => f.querySelector('.field__label')?.textContent.trim().startsWith('Phone rows'))
      ?.querySelector('input[type="number"]');
    assert.equal(input.value, '6');

    input.value = '12';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    assert.equal(store.get(F, '/sections/0/phone/rows/min'), 12);
  } finally {
    done();
  }
});

const numberByLabel = (dialog, label) => {
  const field = [...dialog.querySelectorAll('.field')].find((f) =>
    f.querySelector('.field__label')?.textContent.trim().startsWith(label),
  );
  return field?.querySelector('input[type="number"]');
};

test('Desktop view shows and writes spaceBelow', () => {
  const { store, dialog, done } = openPopup({ spaceBelow: 4 });
  try {
    assert.ok(fieldLabels(dialog).includes('Space below'));
    const input = numberByLabel(dialog, 'Space below');
    assert.equal(input.value, '4');
    input.value = '8';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    assert.equal(store.get(F, '/sections/0/spaceBelow'), 8);
  } finally {
    done();
  }
});

test('Phone view shows the effective spaceBelow, writes phone.spaceBelow, and reset removes it', () => {
  const { store, dialog, done } = openPopup({ spaceBelow: 4 }, { viewport: 'phone' });
  try {
    assert.ok(fieldLabels(dialog).includes('Phone space below'));
    const input = numberByLabel(dialog, 'Phone space below');
    assert.equal(input.value, '4');
    assert.equal(dialog.querySelector('button[aria-label="Reset phone space below"]'), null);

    input.value = '0';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    assert.equal(store.get(F, '/sections/0/phone/spaceBelow'), 0);
    const reset = dialog.querySelector('button[aria-label="Reset phone space below"]');
    assert.ok(reset);
    press(reset);
    flushSync();
    assert.equal(store.get(F, '/sections/0/phone/spaceBelow'), undefined);
    assert.equal(numberByLabel(dialog, 'Phone space below').value, '4');
  } finally {
    done();
  }
});

test('changing Width writes /width and omits contained default', () => {
  const { store, dialog, done } = openPopup();
  try {
    press(dialog.querySelector('button[aria-label="Full width: edge to edge"]'));
    flushSync();
    assert.equal(store.get(F, '/sections/0/width'), 'full');

    press(dialog.querySelector('button[aria-label="Contained: inside the page margins"]'));
    flushSync();
    assert.equal(store.get(F, '/sections/0/width'), undefined);
  } finally {
    done();
  }
});
