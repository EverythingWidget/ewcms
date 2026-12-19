import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gsap } from 'gsap';
import { createStore } from '../../src/editor/store.js';
import { HELP_TEXTS, helpText } from '../../src/editor/lib/help-texts.js';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';

const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);
let madeConfig = false;

let mount;
let unmount;
let flushSync;
let ui;
let ThemePanel;
let AnimationsPanel;

before(async () => {
  try {
    await mkdir(virtualConfig);
    madeConfig = true;
    await writeFile(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    await writeFile(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  globalThis.matchMedia ??= () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  ({ ui } = await loadModule('ui.svelte.js'));
  ({
    Component: AnimationsPanel,
    mount,
    unmount,
    flushSync,
  } = await load('animations/AnimationsPanel.svelte'));
  ({ Component: ThemePanel } = await load('theme/ThemePanel.svelte'));
  ({ createRawSnippet } = await load('fields/Field.svelte'));
});

after(async () => {
  await cleanup();
  if (madeConfig) await rm(virtualConfig, { recursive: true, force: true });
});

const live = () => ({
  store: createStore(),
  get: () => undefined,
  changed: () => false,
  current: () => ({ animations: [] }),
  read: (f) => f(),
});

function show(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      target.remove();
    },
  };
}

const bridge = () => ({ animElements: () => [], api: { gsap } });

function theme(element) {
  ui.themeElement = element;
  return show(ThemePanel, { live: live(), bridge: bridge(), actions: { showSpecimen() {} } });
}

function animations(mode) {
  ui.sections['curtain:steps'] = true;
  ui.sections['animations:motion'] = true;
  const l = { ...live(), get: (file, ptr) => (ptr === '/transitions/page' ? { mode } : undefined) };
  return show(AnimationsPanel, { live: l, bridge: bridge(), actions: {} });
}

function visibleText(target) {
  const clone = target.cloneNode(true);
  for (const h of clone.querySelectorAll('.info-help__describedby')) h.remove();
  return clone.textContent.replace(/\s+/g, ' ');
}

const squash = (s) => s.replace(/\s+/g, ' ').trim();

function fieldsOf(target, label) {
  return [...target.querySelectorAll('.field')].filter((f) => {
    const l = f.querySelector('.field__label')?.cloneNode(true);
    if (!l) return false;
    for (const h of l.querySelectorAll('.info-help, .info-help__describedby')) h.remove();
    return squash(l.textContent) === label;
  });
}

function controlsOf(target, label, nth = 0) {
  const fields = fieldsOf(target, label);
  const field =
    fields[nth] ?? (target === document.body ? undefined : fieldsOf(document.body, label)[nth]);
  assert.ok(field, `no field labelled ${label}`);
  const controls = [...field.querySelectorAll('[aria-describedby]')];
  return controls.length ? controls : [field];
}

function described(target, control) {
  const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  assert.ok(ids.length, `${control.tagName} has no aria-describedby`);
  return ids.map((id) => {
    const el = target.querySelector(`[id="${id}"]`) || document.getElementById(id);
    assert.ok(el, `aria-describedby ${id} points to nothing in the page`);
    return el;
  });
}

function expectGroup(target, label, text, nth = 0) {
  const ids = new Set();
  for (const c of controlsOf(target, label, nth)) {
    const els = described(target, c);
    assert.equal(
      els.map((e) => squash(e.textContent)).join(' '),
      squash(text),
      `${label} is described by its group's text`,
    );
    for (const e of els) ids.add(e.id);
  }
  return [...ids];
}

const areas = {
  typography: () => theme('typography'),
  layout: () => theme('layout'),
  color: () => theme('color'),
  animations,
};

test('no help text is visible in Theme or Animations while every popover is closed', () => {
  for (const [name, open] of Object.entries(areas)) {
    const { target, done } = open();
    assert.equal(
      target.querySelectorAll('.info-help[aria-expanded="true"]').length,
      0,
      `${name}: an (i) is open`,
    );
    const seen = visibleText(target);
    for (const [group, text] of Object.entries(HELP_TEXTS)) {
      const start = squash(helpText(group, { default: 'Darkest' })).slice(0, 40);
      assert.ok(!seen.includes(start), `${name} shows the ${group} help`);
      void text;
    }
    done();
  }
});

test('Theme › Typography: the fonts share one help text, and each text style its own', () => {
  const { target, done } = theme('typography');
  const fonts = ['Display font', 'Body font', 'Navigation font'].map((l) =>
    expectGroup(target, l, HELP_TEXTS.fonts),
  );
  assert.deepEqual(fonts[1], fonts[0]);
  assert.deepEqual(fonts[2], fonts[0]);
  const styles = [...target.querySelectorAll('.style-row')].filter((row) =>
    row.querySelector('[data-edit*="/typography/"][data-edit$="/font"]'),
  );
  assert.ok(styles.length > 1);
  const fontIds = (row) => {
    const font = row.querySelector('[data-edit$="/font"] [aria-label="Font"]');
    const els = described(row, font);
    assert.equal(
      els.map((e) => squash(e.textContent)).join(' '),
      squash(HELP_TEXTS.typeStyle),
      'Font is described by its style’s text',
    );
    return els.map((e) => e.id);
  };
  const perStyle = styles.map((row, i) => {
    const ids = [
      ...['Min (px)', 'Max (px)', 'Line height', 'Letter spacing', 'Weight', 'Case'].map((l) =>
        expectGroup(row, l, HELP_TEXTS.typeStyle),
      ),
      fontIds(row),
    ];
    for (const id of ids) assert.deepEqual(id, ids[0], `style ${i}: its fields share one id`);
    return ids[0][0];
  });
  assert.equal(new Set(perStyle).size, perStyle.length, 'each style has its own description');
  done();
});

test('Theme › Layout: Contained width, and both Space between sections fields share one help text', () => {
  const { target, done } = theme('layout');
  expectGroup(target, 'Contained width (columns)', HELP_TEXTS.contained);
  const a = expectGroup(target, 'Space between sections', HELP_TEXTS.sectionSpace);
  const b = expectGroup(target, 'Space between sections (phone)', HELP_TEXTS.sectionSpace);
  assert.deepEqual(a, b);
  done();
});

test('Theme › Color: the Site role colors picker is described by its help text', () => {
  const { target, done } = theme('color');
  expectGroup(target, 'Site role colors', helpText('roleColors', { default: 'Darkest' }));
  done();
});

test('Animations: Motion, Curtain, the Advanced steps and Page fade each describe their fields', () => {
  const { target, done } = animations('curtain');
  const motion = ['Default duration (s)', 'Default delay (s)', 'Default ease'].map((l) =>
    expectGroup(target, l, HELP_TEXTS.motion),
  );
  for (const m of motion) assert.deepEqual(m, motion[0]);
  expectGroup(target, 'Total duration (s)', HELP_TEXTS.curtain);
  const steps = [
    'Curtain in (s)',
    'Text in starts (s)',
    'Text in (s)',
    'Text stays (s)',
    'Text out starts (s)',
    'Text out (s)',
    'Curtain out starts (s)',
    'Curtain out (s)',
  ].map((l) => expectGroup(target, l, HELP_TEXTS.curtainSteps));
  for (const s of steps) assert.deepEqual(s, steps[0]);
  done();
  const fadePanel = animations('fade');
  const fade = ['Fade out old page (s)', 'Fade in new page (s)'].map((l) =>
    expectGroup(fadePanel.target, l, HELP_TEXTS.pageFade),
  );
  assert.deepEqual(fade[1], fade[0]);
  fadePanel.done();
});

let Field;
let createRawSnippet;
before(async () => {
  ({ Component: Field } = await load('fields/Field.svelte'));
});

const describedIds = (target) =>
  [...target.querySelectorAll('[aria-describedby]')].map((c) => c.getAttribute('aria-describedby'));

test('Field: help draws one (i), and helpButton={false} keeps aria-describedby without drawing one', () => {
  const own = show(Field, {
    label: 'Contained width',
    type: 'text',
    value: '4',
    help: 'contained',
  });
  assert.equal(own.target.querySelectorAll('.info-help').length, 1);
  expectGroup(own.target, 'Contained width', HELP_TEXTS.contained);
  own.done();
  const shared = show(Field, {
    label: 'Space (phone)',
    type: 'text',
    value: '2',
    help: 'sectionSpace',
    helpButton: false,
  });
  assert.equal(shared.target.querySelectorAll('.info-help').length, 0);
  const ids = describedIds(shared.target);
  assert.ok(ids.length, 'the shared field has aria-describedby');
  assert.deepEqual([...new Set(ids)], ['help-sectionSpace']);
  shared.done();
});

test('Field: help and helpPart give each part of a group its own description id', () => {
  const a = show(Field, {
    label: 'Min',
    type: 'text',
    value: '1',
    help: 'typeStyle',
    helpPart: 'h1',
    helpButton: false,
  });
  const b = show(Field, {
    label: 'Min',
    type: 'text',
    value: '1',
    help: 'typeStyle',
    helpPart: 'h2',
    helpButton: false,
  });
  assert.deepEqual([...new Set(describedIds(a.target))], ['help-typeStyle-h1']);
  assert.deepEqual([...new Set(describedIds(b.target))], ['help-typeStyle-h2']);
  a.done();
  b.done();
});

test('Field: helpContent shows its snippet in the (i) note', () => {
  const helpContent = createRawSnippet(() => ({ render: () => '<span>Rows snippet text</span>' }));
  const f = show(Field, { label: 'Rows', type: 'text', value: '3', helpContent });
  assert.equal(f.target.querySelectorAll('.info-help').length, 1);
  globalThis.innerWidth ??= 1280;
  globalThis.innerHeight ??= 844;
  f.target.querySelector('.info-help').click();
  flushSync();
  assert.match(document.body.textContent, /Rows snippet text/);
  f.done();
});

test('Field: hint shows as the visible line under the field', () => {
  const f = show(Field, { label: 'Name', type: 'text', value: '', hint: 'Shown under the field' });
  const line = f.target.querySelector('.field__hint');
  assert.ok(line, 'the hint line is there');
  assert.equal(line.textContent.trim(), 'Shown under the field');
  assert.equal(f.target.querySelectorAll('.info-help').length, 0);
  f.done();
});
