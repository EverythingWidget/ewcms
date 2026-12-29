import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { formSchemaProblems, readFormSchema, widgetFormSchema } from '../../src/editor/forms/schema.js';
import {
  headerFormSchema,
  sectionFormSchema,
  pageSettingsFormSchema,
  layoutFormSchema,
  templateColsFormSchema,
  templateWidgetFormSchema,
  customCodeFormSchema,
  widgetSourceFormSchema,
  listLeadFormSchema,
  widgetMotionFormSchema,
  curtainFormSchema,
  pageSlugFormSchema,
  pageStyleFormSchema,
} from '../../src/editor/forms/panels.js';
import { writeFormField } from '../../src/editor/forms/write/index.js';
import { createStore } from '../../src/editor/store.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import { HEADER, THEME } from '../../src/render/content/files.js';
import { previewWithColumns } from '../../src/widgets/list/template-preview.js';

const formsDir = new URL('../../src/editor/forms/', import.meta.url);

test('#255: every declared form schema passes the schema-problems check', async () => {
  for (const name of readdirSync(formsDir).filter((n) => n.endsWith('.form.schema.json'))) {
    const declared = (await import('../../src/editor/forms/' + name)).default;
    assert.deepEqual(formSchemaProblems(declared), [], name);
  }
});

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

test('#255: widget layout writes keep aspect, place and layout.base/phone shapes', () => {
  const file = 'pages/pag-aaaa.json';
  const live = liveOf({
    [file]: {
      id: 'pag-aaaa',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [{ id: 'wdg-aaaa', type: 'text', layout: { base: { col: 1, span: 40, row: 1, rows: 2 } } }],
        },
      ],
    },
  });
  const widget = live.get(file, '/sections/0/widgets/0');
  const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], file);
  assert.deepEqual(formSchemaProblems(schema), []);
  const layout = schema.tabs.find((t) => t.id === 'layout').fields;
  const at = { file, at: 0, j: 0, id: 'wdg-aaaa', shownRows: 2 };
  writeFormField(live, { ...layout.find((f) => f.type === 'aspect'), file, ptr: '/sections/0/widgets/0/size' }, 'aspect', at);
  assert.equal(live.get(file, '/sections/0/widgets/0/aspect'), '4:5');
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
    rows: 2,
  });
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/layout', type: 'grid-position', write: 'grid-position' },
    { col: 2, span: 10, row: 1, rows: 1 },
    { ...at, phone: true },
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/layout/phone/col'), 2);
  writeFormField(live, { file, ptr: '/sections/0/widgets/0/showOn', pointer: '/showOn', write: 'show-on' }, 'all', at);
  assert.equal(live.get(file, '/sections/0/widgets/0/showOn'), undefined);
  writeFormField(
    live,
    { file, ptr: '/sections/0/widgets/0/place', pointer: '/place', type: 'placement', write: 'place' },
    'center',
    at,
  );
  assert.equal(live.get(file, '/sections/0/widgets/0/place'), 'center');
});

test('#255: header, section, page, layout and template writes keep omitted defaults', () => {
  const page = 'pages/pag-bbbb.json';
  const live = liveOf({
    [page]: { id: 'pag-bbbb', sections: [{ id: 'sec-bbbb', widgets: [] }] },
    [THEME]: { header: { rows: 4 } },
    [HEADER]: { rows: 3 },
  });
  const header = headerFormSchema(live, { tab: 'style' });
  assert.deepEqual(formSchemaProblems({ ...header, tabs: [{ id: 'style', label: 'Style', fields: header.fields }] }), []);
  const border = header.fields.find((f) => f.pointer === '/border');
  writeFormField(live, { ...border, file: THEME, ptr: '/header/border' }, 'none');
  assert.equal(live.get(THEME, '/header/border'), undefined);
  writeFormField(live, { ...border, file: THEME, ptr: '/header/border', write: 'header-look', unset: 'none' }, 'thin');
  assert.equal(live.get(THEME, '/header/border'), 'thin');
  const rows = header.fields.find((f) => f.write === 'header-rows');
  writeFormField(live, { ...rows, file: THEME, ptr: '/header/rows' }, 5);
  assert.equal(live.get(THEME, '/header/rows'), 5);
  assert.equal(live.get(HEADER, '/rows'), undefined);

  const section = sectionFormSchema(live, { file: page, at: 0, id: 'sec-bbbb', title: 'Section 1' });
  assert.deepEqual(formSchemaProblems(section), []);
  const name = section.tabs[0].fields[0];
  writeFormField(live, { ...name, file: page, ptr: '/sections/0/name' }, 'Intro');
  assert.equal(live.get(page, '/sections/0/name'), 'Intro');
  writeFormField(live, { ...name, file: page, ptr: '/sections/0/name' }, '  ');
  assert.equal(live.get(page, '/sections/0/name'), undefined);

  const settings = pageSettingsFormSchema(page);
  assert.deepEqual(formSchemaProblems(settings), []);
  writeFormField(live, { file: page, ptr: '/enabled', pointer: '/enabled', write: 'page-enabled' }, true);
  assert.equal(live.get(page, '/enabled'), undefined);
  writeFormField(live, { file: page, ptr: '/meta/title', omitEmpty: true }, '');
  assert.equal(live.get(page, '/meta/title'), undefined);

  const layout = layoutFormSchema(live);
  assert.deepEqual(formSchemaProblems(layout), []);
  writeFormField(live, { file: THEME, pointer: '/layout/sectionSpace', write: 'theme-layout' }, 0);
  assert.equal(live.get(THEME, '/layout/sectionSpace'), undefined);
  writeFormField(live, { file: THEME, pointer: '/layout/sectionSpacePhone', write: 'theme-layout' }, 0);
  assert.equal(live.get(THEME, '/layout/sectionSpacePhone'), 0);

  const tpl = 'templates/card.json';
  live.store.set(tpl, '', { preview: { columns: 2 } }, { source: 'panel' });
  const cols = templateColsFormSchema(tpl, 2);
  assert.deepEqual(formSchemaProblems(cols), []);
  writeFormField(live, { ...cols.fields[0], file: tpl }, '4');
  assert.deepEqual(live.get(tpl, '/preview'), previewWithColumns({ columns: 2 }, 4));

  const role = templateWidgetFormSchema(tpl, '/sections/0/widgets/0', { role: '' });
  assert.deepEqual(formSchemaProblems(role), []);
  writeFormField(live, { ...role.fields[0], file: tpl, ptr: '/sections/0/widgets/0/role' }, 'Title!');
  assert.equal(live.get(tpl, '/sections/0/widgets/0/role'), 'title');

  assert.deepEqual(formSchemaProblems(customCodeFormSchema('headEnd', { html: '', needsConsent: false }, 'Head')), []);
  assert.deepEqual(
    formSchemaProblems(
      widgetSourceFormSchema({
        file: page,
        base: '/sections/0/widgets/0',
        mode: 'none',
        options: [['none', 'None']],
        main: false,
        showMain: false,
      }),
    ),
    [],
  );
  assert.deepEqual(formSchemaProblems(listLeadFormSchema(page, '/w', 'cards', [['cards', 'Cards']])), []);
  assert.deepEqual(formSchemaProblems(widgetMotionFormSchema(page, '/sections/0/widgets/0/motion', '', [['', 'none']])), []);
  assert.deepEqual(formSchemaProblems(curtainFormSchema('animations.json', '/transitions/page/curtain', { total: 1, ease: 'none' })), []);
  assert.deepEqual(formSchemaProblems(pageSlugFormSchema(page, { ownPage: true })), []);
  assert.deepEqual(formSchemaProblems(pageStyleFormSchema(page)), []);
  assert.deepEqual(formSchemaProblems(readFormSchema(layout)), []);
});
