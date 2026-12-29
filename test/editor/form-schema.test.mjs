import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formTabs,
  normalizeFormSchema,
  formSchemaProblems,
  readFormSchema,
  widgetFormSchema,
  FORM_SCHEMA_SUFFIX,
} from '../../src/editor/forms/schema.js';
import { BUILTIN_WIDGETS, TEMPLATE_WIDGETS } from '../../src/widgets/index.js';
import {
  contentGroups,
  contentSettings,
  allFields,
} from '../../src/editor/svelte/fields/content-groups.js';
import { layoutOptions } from '../../src/editor/lib/widget-layout.js';
import { MAX_GAP } from '../../src/widgets/list/index.js';

const field = (pointer, type = 'text') => ({ pointer, label: pointer, type });

test('#171: a schema with two tabs gives two tabs; with one tab gives none', () => {
  const two = {
    id: 'header',
    title: 'Header',
    tabs: [
      { id: 'menu', label: 'Menu', fields: [field('/a')] },
      { id: 'style', label: 'Style', fields: [field('/b')] },
    ],
  };
  assert.deepEqual(
    formTabs(two).map((t) => t.id),
    ['menu', 'style'],
  );
  assert.equal(normalizeFormSchema(two).tabs.length, 2);

  const one = {
    id: 'x',
    title: 'X',
    tabs: [{ id: 'only', label: 'Only', fields: [field('/a'), field('/b')] }],
  };
  assert.deepEqual(formTabs(one), []);
  const n = normalizeFormSchema(one);
  assert.deepEqual(n.tabs, []);
  assert.deepEqual(
    n.fields.map((f) => f.pointer),
    ['/a', '/b'],
  );
  assert.deepEqual(formTabs({ id: 'y', title: 'Y', fields: [] }), []);
});

test('#171: a declared schema is read from its JSON text', () => {
  const s = readFormSchema(
    JSON.stringify({
      id: 'site-settings',
      title: 'Site settings',
      save: 'site.json',
      fields: [field('/name')],
    }),
  );
  assert.equal(s.id, 'site-settings');
  assert.deepEqual(s.tabs, []);
  assert.equal(FORM_SCHEMA_SUFFIX, '.form.schema.json');
});

test('#171: an unknown field type is reported', () => {
  const ok = { id: 'a', title: 'A', fields: [field('/a', 'multiline'), field('/b', 'seg')] };
  assert.deepEqual(formSchemaProblems(ok), []);
  const bad = {
    id: 'a',
    title: 'A',
    fields: [field('/a', 'colour')],
    tabs: [
      { id: 't', label: 'T', fields: [field('/c', 'sparkle')] },
      { id: 'u', label: 'U', fields: [field('/d')] },
    ],
  };
  const problems = formSchemaProblems(bad);
  assert.equal(problems.length, 2);
  assert.ok(problems.some((p) => p.includes('unknown field type "colour"')));
  assert.ok(problems.some((p) => p.includes('unknown field type "sparkle"')));
});

const page = (widgets) => ({ sections: [{ id: 'sec-aaaa', widgets }] });

for (const def of [...BUILTIN_WIDGETS, ...TEMPLATE_WIDGETS]) {
  test(
    '#171: the ' + def.type + ' definition converts to the same fields as the editor shows today',
    () => {
      const widget = structuredClone(def.defaults || {});
      widget.type = def.type;
      widget.id = 'wdg-aaaa';
      const data = page([widget]);
      const file = 'pages/home.json';
      const store = { current: { [file]: data } };
      const bridge = { doc: null, editFields: () => [] };
      const [group] = contentGroups(store, bridge, { kind: 'page', file });
      const shownConfig = contentSettings(group?.config).map((c) => [c.ptr, c.label ?? null]);
      const shownFields = group ? allFields(group).filter((f) => f.type !== 'rich') : [];

      const schema = widgetFormSchema(
        data.sections[0].widgets[0],
        ['sections', 0, 'widgets', 0],
        file,
      );
      assert.deepEqual(formSchemaProblems(schema), []);
      assert.deepEqual(
        schema.tabs.map((t) => t.id),
        def.type === 'text' ? ['content', 'layout', 'gap'] : ['content', 'layout'],
      );
      const content = schema.tabs[0].fields;
      if (def.hint) assert.ok(content.some((f) => f.type === 'hint' && f.text === def.hint));
      const flat = content
        .filter((f) => f.type !== 'form' && f.type !== 'hint' && !f.info && !f.action)
        .flatMap((f) => (f.list ? f.items.flat() : [f]));
      const gotConfig = content
        .filter((f) => String(f.pointer || '').startsWith('/config/'))
        .map((f) => f.pointer);
      const root = `/sections/${data.sections[0].id}/widgets/${widget.id}`;
      assert.deepEqual(
        gotConfig,
        shownConfig.map(([ptr]) => ptr.slice(root.length)),
      );
      const gotFields = flat.filter((f) => !String(f.pointer || '').startsWith('/config/'));
      const wantFields = shownFields.filter((f) => f.type !== 'rich');
      assert.deepEqual(
        gotFields.filter((f) => f.type !== 'rich').map((f) => [f.pointer, f.label, f.type]),
        wantFields.map((f) => [f.ptr.slice(root.length), f.label, f.type]),
      );
      const layout = schema.tabs[1].fields;
      assert.ok(layout.some((f) => f.pointer === '/showOn'));
      assert.ok(layout.some((f) => f.type === 'grid-position'));
      if (def.size !== false) assert.ok(layout.some((f) => f.type === 'aspect'));
      assert.deepEqual(
        layout.filter((f) => String(f.pointer || '').startsWith('/config/')).map((f) => f.pointer),
        layoutOptions(def).map((c) => '/config/' + c.key),
      );
    },
  );
}

test('#171: a widget list is expanded from its content, as the editor shows it', () => {
  const w = { type: 'form', id: 'wdg-bbbb', fields: [{ name: 'email', label: 'Email' }, { name: 'msg', label: 'Message' }] };
  const schema = widgetFormSchema(w);
  const list = schema.tabs[0].fields.find((f) => f.list);
  assert.equal(list.pointer, '/fields');
  assert.equal(list.items.length, 2);
  assert.ok(list.items[1].some((f) => f.pointer === '/fields/1/label'));
});

test('#171: a hint uses the same constant as ewcms check', () => {
  const schema = widgetFormSchema({ type: 'list', id: 'wdg-cccc' });
  const gap = schema.tabs[1].fields.find((f) => f.pointer === '/config/gap');
  assert.equal(gap.hints.max, MAX_GAP);
  assert.equal(gap.hints.min, 0);
});
