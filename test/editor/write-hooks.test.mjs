import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formFields, formSchemaProblems, widgetFormSchema } from '../../src/editor/forms/schema.js';
import { WRITE_HOOKS, writeFormField } from '../../src/editor/forms/write/index.js';
import { WRITE_NAMES } from '../../src/editor/forms/write/names.js';
import { createStore } from '../../src/editor/store.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import { templateWidgetFormSchema } from '../../src/editor/forms/template.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const formsDir = join(root, 'src/editor/forms');
const svelteDir = join(root, 'src/editor/svelte');
const IMPORT =
  /(?:import|export)\s+(?:[^'"\n]+?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) walk(file, out);
    else if (['.js', '.mjs', '.svelte'].includes(extname(name))) out.push(file);
  }
  return out;
}

function writesOf(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) writesOf(item, out);
    return out;
  }
  if (!value || typeof value !== 'object') return out;
  if (typeof value.write === 'string') out.push(value.write);
  for (const next of Object.values(value)) writesOf(next, out);
  return out;
}

test('an unknown write name in a schema is reported by formSchemaProblems', () => {
  const problems = formSchemaProblems({
    id: 'a',
    title: 'A',
    fields: [{ pointer: '/a', label: 'A', type: 'text', write: 'not-a-write' }],
  });
  assert.ok(problems.some((p) => p.includes('unknown write "not-a-write"')));
});

test('every write name used across form schemas and builders exists in the table', async () => {
  const names = new Set();
  for (const name of readdirSync(formsDir).filter((n) => n.endsWith('.form.schema.json'))) {
    const declared = (await import('../../src/editor/forms/' + name)).default;
    for (const write of writesOf(declared)) names.add(write);
  }
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'text' }] }],
    },
  });
  const widget = live.get(file, '/sections/0/widgets/0');
  for (const write of writesOf(widgetFormSchema(widget, ['sections', 0, 'widgets', 0], file)))
    names.add(write);
  for (const write of writesOf(
    templateWidgetFormSchema('templates/tpl-aaaa.json', '/sections/0/widgets/0', { type: 'text' }),
  ))
    names.add(write);
  for (const name of readdirSync(formsDir).filter((n) => n.endsWith('.js'))) {
    const text = readFileSync(join(formsDir, name), 'utf8');
    for (const m of text.matchAll(/write:\s*'([^']+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/'(template-item-link|template-inner-source|template-value)'/g))
      names.add(m[1]);
  }
  for (const file of walk(join(formsDir, 'write'))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/write:\s*'([^']+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/'(template-item-link|template-inner-source|template-value)'/g))
      names.add(m[1]);
  }
  for (const schema of [
    widgetFormSchema(widget, ['sections', 0, 'widgets', 0], file),
    templateWidgetFormSchema('templates/tpl-aaaa.json', '/sections/0/widgets/0', { type: 'text' }),
  ]) {
    for (const f of formFields(schema)) if (typeof f.write === 'string') names.add(f.write);
  }
  for (const write of names) assert.ok(Object.hasOwn(WRITE_HOOKS, write), write);
  assert.deepEqual([...WRITE_NAMES].sort(), Object.keys(WRITE_HOOKS).sort());
});

test('aspect fields still save as before', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [
            {
              id: 'wdg-aaaa',
              type: 'text',
              layout: { base: { col: 1, span: 40, row: 1, rows: 2 } },
            },
          ],
        },
      ],
    },
  });
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa', shownRows: 2 };
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/size', pointer: '/size', type: 'aspect', write: 'aspect' },
    'aspect',
    at,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/aspect'), '4:5');
});

test('grid-position fields still save as before', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [
            {
              id: 'wdg-aaaa',
              type: 'text',
              layout: { base: { col: 1, span: 40, row: 1, rows: 2 } },
            },
          ],
        },
      ],
    },
  });
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa', shownRows: 2 };
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/layout', type: 'grid-position', write: 'grid-position' },
    { col: 3, span: 20, row: 2, rows: 2 },
    at,
  );
  assert.deepEqual(live.get(file, '/sections/0/widgets/0/layout/base'), {
    col: 3,
    span: 20,
    row: 2,
  });
});

test('show-on fields still save as before', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'text' }] }],
    },
  });
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa' };
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/showOn', pointer: '/showOn', write: 'show-on' },
    'phone',
    at,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/showOn'), 'phone');
});

test('box fields still save as before', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'image' }] }],
    },
  });
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa' };
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/box', pointer: '/box', write: 'box' },
    'fit',
    at,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/box'), 'fit');
});

test('place fields still save as before', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'image' }] }],
    },
  });
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa' };
  writeFormField(
    live,
    {
      file,
      ptr: '/sections/0/widgets/0/place',
      pointer: '/place',
      type: 'placement',
      write: 'place',
    },
    'center',
    at,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/place'), 'center');
});

test('nothing in src/editor/forms/ imports from src/editor/svelte/', () => {
  const hits = [];
  for (const file of walk(formsDir)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(IMPORT)) {
      const spec = m[1] || m[2];
      if (!spec?.startsWith('.')) continue;
      const target = resolve(dirname(file), spec);
      const rel = relative(svelteDir, target);
      if (rel === '' || (!rel.startsWith('..') && !rel.startsWith('/')))
        hits.push(`${relative(root, file)} -> ${spec}`);
    }
  }
  assert.deepEqual(hits, []);
});
