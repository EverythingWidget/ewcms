import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { formFields, formSchemaProblems } from '../../src/editor/forms/schema.js';
import {
  curtainFormSchema,
  curtainStepsFormSchema,
  entranceFadeFormSchema,
  entrancePageCurtainFormSchema,
  motionDefaultsFormSchema,
  motionGroupsFormSchema,
  scrollBackdropFormSchema,
  widgetMotionFormSchema,
} from '../../src/editor/forms/panels.js';
import { writeFormField } from '../../src/editor/forms/write.js';
import { createStore } from '../../src/editor/store.js';
import { ANIMATIONS } from '../../src/render/content/files.js';
import { curtainEdits, CURTAIN } from '../../src/editor/svelte/animations/entrance-curtain.js';
import { animationModel, widgetModel } from '../../src/editor/svelte/animations/motion.js';
import scrollBackdropSchema from '../../src/editor/forms/scroll-backdrop.form.schema.json' with { type: 'json' };
import entranceFadeSchema from '../../src/editor/forms/entrance-fade.form.schema.json' with { type: 'json' };
import entrancePageCurtainSchema from '../../src/editor/forms/entrance-page-curtain.form.schema.json' with { type: 'json' };
import motionDefaultsSchema from '../../src/editor/forms/motion-defaults.form.schema.json' with { type: 'json' };
import motionSchema from '../../src/editor/forms/motion.form.schema.json' with { type: 'json' };
import curtainStepsSchema from '../../src/editor/forms/entrance-curtain-steps.form.schema.json' with { type: 'json' };
import curtainSchema from '../../src/editor/forms/entrance-curtain.form.schema.json' with { type: 'json' };

const formsDir = fileURLToPath(new URL('../../src/editor/forms/', import.meta.url));
const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);
const gsap = { parseEase: () => (p) => p };
const PAGE = 'pages/pag-back.json';

let Form;
let mount;
let unmount;
let flushSync;
let createLive;

before(async () => {
  if (!existsSync(virtualConfig)) mkdirSync(virtualConfig);
  if (!existsSync(join(virtualConfig, 'index.js'))) {
    writeFileSync(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    writeFileSync(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  globalThis.CSS ??= { escape: (s) => String(s) };
  window.Element.prototype.scrollIntoView ??= () => {};
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});

after(() => {
  cleanup();
});

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

function mountForm(schema, live, extra = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, transient: true, context: { gsap }, ...extra },
  });
  flushSync();
  return {
    target,
    done() {
      unmount(app);
      target.remove();
    },
  };
}

function labelsOf(target) {
  return [...target.querySelectorAll('.field__label')].map((n) =>
    n.textContent.replace(/\s+/g, ' ').trim(),
  );
}

function typeInto(input, value) {
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
}

function pickEase(target, name) {
  target.querySelector('.ease__toggle').click();
  flushSync();
  const option = [...document.querySelectorAll('button')].find(
    (b) => b.getAttribute('title') === name || b.textContent.trim() === name,
  );
  assert.ok(option, `ease option ${name}`);
  option.click();
  flushSync();
}

test('#353: ease field type renders EasePicker via Form and reads or writes its JSON pointer', () => {
  const live = liveOf({
    [ANIMATIONS]: { version: 1, defaults: { ease: 'power1.out' }, animations: {}, targets: {} },
  });
  const schema = {
    id: 'ease-demo',
    title: 'Ease',
    save: ANIMATIONS,
    fields: [{ pointer: '/defaults/ease', label: 'Default ease', type: 'ease' }],
  };
  assert.deepEqual(formSchemaProblems(schema), []);
  const { target, done } = mountForm(schema, live);
  assert.ok(target.querySelector('.ease'));
  pickEase(target, 'sine.in');
  assert.equal(live.get(ANIMATIONS, '/defaults/ease'), 'sine.in');
  done();
});

test('#353: migrated form schemas declare fields and pass the schema check', () => {
  for (const [name, schema] of [
    ['scroll-backdrop', scrollBackdropSchema],
    ['entrance-fade', entranceFadeSchema],
    ['entrance-page-curtain', entrancePageCurtainSchema],
    ['motion-defaults', motionDefaultsSchema],
    ['motion', motionSchema],
    ['entrance-curtain', curtainSchema],
    ['entrance-curtain-steps', curtainStepsSchema],
  ]) {
    assert.deepEqual(formSchemaProblems(schema), [], name);
    assert.ok(formFields(schema).length > 0, name);
  }
  assert.equal(existsSync(join(formsDir, '../svelte/animations/EntranceFade.svelte')), false);
  assert.equal(existsSync(join(formsDir, '../svelte/animations/MotionField.svelte')), false);
  assert.equal(existsSync(join(formsDir, '../svelte/animations/DurationEaseField.svelte')), false);
  assert.ok(formFields(entranceFadeSchema).some((f) => f.type === 'ease'));
  assert.ok(formFields(motionDefaultsSchema).some((f) => f.pointer === '/defaults/ease' && f.type === 'ease'));
  assert.ok(formFields(curtainSchema).some((f) => f.type === 'ease' && f.pointer === '/ease'));
});

test('#353: scroll backdrop Form renders schema fields and writes the same JSON pointers', () => {
  const live = liveOf({
    [PAGE]: {
      version: 1,
      kind: 'page',
      id: 'pag-back',
      backdrop: { images: ['a.jpg'], effect: 'fade', shade: 0.2 },
    },
  });
  const schema = scrollBackdropFormSchema(live, PAGE);
  assert.deepEqual(formSchemaProblems(schema), []);
  const { target, done } = mountForm(schema, live);
  assert.ok(labelsOf(target).some((l) => l.startsWith('Effect')));
  assert.ok(labelsOf(target).some((l) => l.startsWith('Shade')));
  assert.ok(labelsOf(target).some((l) => l.startsWith('Fade')));
  writeFormField(
    live,
    { file: PAGE, pointer: '/backdrop/effect', ptr: '/backdrop/effect', write: 'backdrop' },
    'scroll',
  );
  assert.equal(live.get(PAGE, '/backdrop/effect'), undefined);
  writeFormField(
    live,
    { file: PAGE, pointer: '/backdrop/shade', ptr: '/backdrop/shade', write: 'backdrop' },
    45,
  );
  assert.equal(live.get(PAGE, '/backdrop/shade'), undefined);
  writeFormField(
    live,
    { file: PAGE, pointer: '/backdrop/shade', ptr: '/backdrop/shade', write: 'backdrop' },
    20,
  );
  assert.equal(live.get(PAGE, '/backdrop/shade'), 0.2);
  done();
});

test('#353: entrance fade Form writes duration and ease to the page transition', () => {
  const live = liveOf({
    [ANIMATIONS]: {
      version: 1,
      animations: {},
      targets: {},
      transitions: { page: { leave: { duration: 0.5, ease: 'power3.in' }, enter: { duration: 1 } } },
    },
  });
  const schema = entranceFadeFormSchema();
  const { target, done } = mountForm(schema, live);
  assert.ok(labelsOf(target).some((l) => l.startsWith('Fade out old page (s)')));
  assert.ok(labelsOf(target).some((l) => l.startsWith('Fade in new page (s)')));
  const duration = target.querySelector(`[data-edit="${ANIMATIONS}#/transitions/page/enter/duration"] input`);
  typeInto(duration, '0.75');
  assert.equal(live.get(ANIMATIONS, '/transitions/page/enter/duration'), 0.75);
  const easeField = target.querySelector(`[data-edit="${ANIMATIONS}#/transitions/page/leave/ease"]`);
  pickEase(easeField, 'sine.in');
  assert.equal(live.get(ANIMATIONS, '/transitions/page/leave/ease'), 'sine.in');
  done();
});

test('#353: motion defaults Form writes duration delay and ease and removes empty values', () => {
  const live = liveOf({
    [ANIMATIONS]: { version: 1, defaults: { duration: 0.8 }, animations: {}, targets: {} },
  });
  const schema = motionDefaultsFormSchema({ gsap });
  const { target, done } = mountForm(schema, live);
  assert.ok(labelsOf(target).some((l) => l.startsWith('Default duration (s)')));
  assert.ok(target.querySelector('.ease'));
  writeFormField(
    live,
    {
      file: ANIMATIONS,
      pointer: '/defaults/duration',
      ptr: '/defaults/duration',
      write: 'motion-default',
    },
    1.2,
  );
  assert.equal(live.get(ANIMATIONS, '/defaults/duration'), 1.2);
  writeFormField(
    live,
    {
      file: ANIMATIONS,
      pointer: '/defaults/duration',
      ptr: '/defaults/duration',
      write: 'motion-default',
    },
    undefined,
  );
  assert.equal(live.get(ANIMATIONS, '/defaults/duration'), undefined);
  writeFormField(
    live,
    { file: ANIMATIONS, pointer: '/defaults/ease', ptr: '/defaults/ease', write: 'motion-default' },
    'expo.out',
  );
  assert.equal(live.get(ANIMATIONS, '/defaults/ease'), 'expo.out');
  done();
});

test('#353: curtain and step timing Forms keep curtain writes and the timeline slot', () => {
  const live = liveOf({
    [ANIMATIONS]: {
      version: 1,
      animations: {},
      targets: {},
      transitions: { page: { curtain: { total: 1.1, ease: 'expo.inOut' } } },
    },
  });
  const edit = curtainEdits(live.store, ANIMATIONS, CURTAIN);
  const schema = curtainFormSchema(ANIMATIONS, CURTAIN, { total: 1.1, ease: 'expo.inOut' });
  assert.deepEqual(formSchemaProblems(schema), []);
  assert.ok(schema.fields.some((f) => f.slot === 'timeline'));
  const { done } = mountForm(schema, live, {
    context: { edit, gsap },
    slots: { timeline: undefined },
  });
  writeFormField(
    live,
    {
      file: ANIMATIONS,
      pointer: '/total',
      ptr: CURTAIN + '/total',
      type: 'number',
      write: 'curtain',
    },
    2,
    { edit },
  );
  assert.equal(live.get(ANIMATIONS, CURTAIN + '/total'), 2);
  const steps = curtainStepsFormSchema(ANIMATIONS, CURTAIN, edit, {
    individual: false,
    shared: 'expo.inOut',
  });
  assert.deepEqual(formSchemaProblems(steps), []);
  writeFormField(
    live,
    {
      file: ANIMATIONS,
      pointer: '/in/duration',
      ptr: CURTAIN + '/in/duration',
      write: 'curtain',
    },
    0.4,
    { edit },
  );
  assert.equal(live.get(ANIMATIONS, CURTAIN + '/in/duration'), 0.4);
  done();
});

test('#353: motion groups Form writes library timing to the animation pointer', () => {
  const cfg = {
    animations: { 'fade-up': { type: 'reveal', duration: 0.6, ease: 'power2.out' } },
    targets: {},
  };
  const live = liveOf({ [ANIMATIONS]: { version: 1, ...cfg, defaults: {} } });
  const m = animationModel(cfg, { id: 'x' }, undefined);
  const schema = motionGroupsFormSchema(live, {
    file: ANIMATIONS,
    ptr: '/animations/fade-up',
    m,
    scope: 'animation',
  });
  const { target, done } = mountForm(schema, live);
  assert.ok(target.querySelector('.collapsible'));
  writeFormField(
    live,
    {
      file: ANIMATIONS,
      pointer: '/duration',
      ptr: '/animations/fade-up/duration',
      write: 'motion',
      keep: 2,
    },
    1.1,
  );
  assert.equal(live.get(ANIMATIONS, '/animations/fade-up/duration'), 1.1);
  done();
});

test('#353: widget motion Form keeps the animation pointer and timing writes', () => {
  const file = PAGE;
  const live = liveOf({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-back',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [{ id: 'wdg-aaaa', type: 'text', motion: { animation: 'fade-up' } }],
        },
      ],
    },
    [ANIMATIONS]: {
      version: 1,
      animations: { 'fade-up': { type: 'reveal', duration: 0.6 } },
      targets: {},
    },
  });
  const schema = widgetMotionFormSchema(file, '/sections/0/widgets/0/motion', 'fade-up', [
    ['fade-up', 'fade-up'],
  ]);
  assert.deepEqual(formSchemaProblems(schema), []);
  const m = widgetModel(
    { animations: { 'fade-up': { type: 'reveal', duration: 0.6 } }, defaults: {} },
    { animation: 'fade-up' },
  );
  const timing = motionGroupsFormSchema(live, {
    file,
    ptr: '/sections/0/widgets/0/motion',
    m,
    scope: 'widget',
    widget: true,
    several: false,
    timingOpen: true,
  });
  writeFormField(
    live,
    {
      file,
      pointer: '/duration',
      ptr: '/sections/0/widgets/0/motion/duration',
      write: 'motion',
      keep: 5,
    },
    0.9,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/motion/duration'), 0.9);
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/motion', write: 'widget-animation' },
    '',
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/motion'), undefined);
  assert.ok(timing.fields.some((f) => f.pointer === '/duration' || f.label === 'Duration (s)'));
});

test('#353: page curtain Form writes mode and curtain text', () => {
  const live = liveOf({
    [PAGE]: { version: 1, kind: 'page', id: 'pag-back', curtain: 'Hello' },
  });
  live.routeOf = () => ({
    title: 'Hello',
    transitionEdit: PAGE + '#/transition',
    curtainEdit: PAGE + '#/curtain',
  });
  const page = { file: PAGE, ptr: '/transition' };
  const text = { file: PAGE, ptr: '/curtain' };
  const schema = entrancePageCurtainFormSchema(
    live,
    { title: 'Hello', curtainEdit: PAGE + '#/curtain' },
    page,
    text,
  );
  const { target, done } = mountForm(schema, live, {
    slots: { entranceSettings: undefined, curtainTextActions: undefined },
  });
  assert.ok(labelsOf(target).some((l) => l.startsWith('On this page')));
  writeFormField(
    live,
    { file: PAGE, ptr: '/transition', pointer: '/transition', write: 'page-curtain-mode' },
    'off',
  );
  assert.deepEqual(live.get(PAGE, '/transition'), { curtain: 'off' });
  writeFormField(
    live,
    { file: PAGE, ptr: '/curtain', edit: PAGE + '#/curtain', write: 'page-curtain-text' },
    '',
  );
  assert.equal(live.get(PAGE, '/curtain'), '');
  done();
});
