import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { get, set, remove } from '../../src/editor/lib/pointer.js';
import { editorWhere } from '../../src/editor/lib/editor-name.js';
import { imageUses } from '../../src/editor/lib/image-uses.js';
import { allFields, contentGroups } from '../../src/editor/svelte/fields/content-groups.js';
import { patchTexts, markRendered } from '../../src/editor/overlay/layout-sync.js';
import { createStore } from '../../src/editor/store.js';
import { editorRender } from '../helpers/editor-render.mjs';
import { SITE_A } from '../fixtures/index.mjs';

const page = () => ({
  sections: [
    {
      id: 'sec-aaaa',
      widgets: [
        { id: 'wdg-btn1', type: 'button', label: 'Go', config: { link: { href: '/about/' } } },
        {
          id: 'wdg-hero',
          type: 'hero',
          title: 'Noor',
          images: [{ src: 'people/noor-vermeer/02.jpg', x: 1, y: 1, w: 10 }],
        },
      ],
    },
    {
      id: 'sec-bbbb',
      widgets: [{ id: 'wdg-bind', type: 'button', label: [{ property: 'title' }] }],
    },
  ],
});

test('pointer get, set and remove take a section or widget id, and a numeric index', () => {
  const data = page();
  assert.equal(get(data, '/sections/0/widgets/0/label'), 'Go');
  assert.equal(get(data, '/sections/sec-aaaa/widgets/wdg-btn1/label'), 'Go');
  assert.equal(get(data, '/sections/sec-bbbb/widgets/1/label'), undefined);
  assert.equal(get(data, '/sections/sec-missing/widgets/wdg-btn1/label'), undefined);

  set(data, '/sections/sec-aaaa/widgets/wdg-btn1/label', 'On');
  assert.equal(get(data, '/sections/0/widgets/0/label'), 'On');
  set(data, '/sections/1/widgets/0/label', [{ property: 'name' }]);
  assert.deepEqual(get(data, '/sections/sec-bbbb/widgets/wdg-bind/label'), [{ property: 'name' }]);
  set(data, '/sections/sec-aaaa/widgets/wdg-btn1', {
    id: 'wdg-btn1',
    type: 'button',
    label: 'Back',
  });
  assert.equal(data.sections[0].widgets[0].label, 'Back');
  set(data, '/sections/sec-aaaa/widgets/wdg-gone/label', 'No');
  assert.equal(data.sections[0].widgets.length, 2);

  remove(data, '/sections/sec-aaaa/widgets/wdg-hero');
  assert.deepEqual(
    data.sections[0].widgets.map((w) => w.id),
    ['wdg-btn1'],
  );
  remove(data, '/sections/1/widgets/0/label');
  assert.equal(data.sections[1].widgets[0].label, undefined);
  remove(data, '/sections/sec-bbbb');
  assert.deepEqual(
    data.sections.map((s) => s.id),
    ['sec-aaaa'],
  );
  assert.equal(get(data, '/sections/0/widgets/0/label'), 'Back');
});

test('dev HTML, the content panel and image uses share one section and widget ref', () => {
  const file = 'pages/pag-boha.json';
  const data = {
    version: 1,
    kind: 'page',
    id: 'pag-boha',
    sections: page().sections,
  };
  const rendered = editorRender(SITE_A, {
    path: '/',
    file,
    data,
    ids: data.sections.map((s) => s.id),
  });
  assert.equal(rendered.error, undefined, rendered.error);
  const html = data.sections.map((s) => rendered.html[s.id]).join('');
  const { document } = parseHTML(`<main data-router-view data-page-file="${file}">${html}</main>`);
  const attrs = (id, name) =>
    [...document.querySelectorAll(`[data-widget="${id}"] [${name}]`)].map((el) =>
      el.getAttribute(name),
    );
  assert.deepEqual(attrs('wdg-btn1', 'data-edit'), [
    `${file}#/sections/sec-aaaa/widgets/wdg-btn1/label`,
  ]);
  assert.ok(
    attrs('wdg-hero', 'data-edit').includes(`${file}#/sections/sec-aaaa/widgets/wdg-hero/title`),
  );
  assert.ok(
    attrs('wdg-hero', 'data-edit').includes(
      `${file}#/sections/sec-aaaa/widgets/wdg-hero/images/0/src`,
    ),
  );
  assert.deepEqual(attrs('wdg-bind', 'data-bound'), [
    `${file}#/sections/sec-bbbb/widgets/wdg-bind/label`,
  ]);

  const store = createStore();
  store.load({ [file]: data });
  const groups = contentGroups(store, { editFields: () => [] }, { kind: 'page', file });
  const fields = groups.flatMap((g) => allFields(g));
  for (const el of document.querySelectorAll('[data-edit], [data-bound]')) {
    const ref = el.getAttribute('data-edit') || el.getAttribute('data-bound');
    if (!ref.startsWith(`${file}#`)) continue;
    const field = fields.find((f) => f.edit === ref);
    assert.ok(field, ref);
    assert.equal(field.edit, ref);
    assert.equal(
      document.querySelector(`[data-edit="${ref}"], [data-bound="${ref}"]`),
      el,
    );
  }
  const label = fields.find((f) => f.edit.endsWith('/widgets/wdg-btn1/label'));
  assert.equal(
    editorWhere(file, label.ptr, { [file]: data }),
    'pag-boha.json › Section 1 › Button',
  );

  const use = imageUses({ [file]: data }, 'people/noor-vermeer/02.jpg').find(
    (u) => u.file === file,
  );
  const jump = `${use.file}#${use.ptr}`;
  assert.equal(jump, `${file}#/sections/sec-aaaa/widgets/wdg-hero/images/0/src`);
  assert.equal(
    document.querySelector(`[data-edit="${jump}"]`)?.dataset.editType,
    'image',
  );

  const view = document.querySelector('main');
  markRendered(document, store, view);
  let edits = null;
  store.on((e) => (edits = e.edits));
  const write = (el, v) => (el.textContent = String(v));
  store.set(file, '/sections/sec-aaaa/widgets/wdg-btn1/label', 'On', { source: 'panel' });
  assert.equal(patchTexts(view, store, edits, write), true);
  assert.equal(document.querySelector('[data-widget="wdg-btn1"] [data-edit]').textContent, 'On');
  store.set(file, '/sections/0/widgets/1/title', 'Eve', { source: 'panel' });
  assert.equal(patchTexts(view, store, edits, write), true);
  assert.equal(
    document.querySelector(`[data-edit="${file}#/sections/sec-aaaa/widgets/wdg-hero/title"]`)
      .textContent,
    'Eve',
  );
});
