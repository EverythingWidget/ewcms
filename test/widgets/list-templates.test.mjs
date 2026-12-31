import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { warnings } from '../helpers/test-layout.mjs';
import { loadContent, readContentDir } from '../../src/cli/content.mjs';
import { templatesOp } from '../../src/editor/server/editor-server.mjs';
import { editableFiles } from '../../src/editor/server/local-data-layer.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { checkContent, checkOnlyProblems } from '../../src/render/check/validate.js';
import {
  cloneTemplate,
  presetWidgets,
  templatePickerGroups,
} from '../../src/widgets/list/presets.js';
import {
  contentPath,
  isContentFile,
  templateFile,
  templateIdOf,
} from '../../src/render/content/files.js';
import { SITE_A, withImage } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const base = loadContent(SITE_A);
const people = base.sources.people;
const F = 'pages/pag-test.json';
let n = 0;

function list(config = {}, more = {}, content = base) {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: `wdg-lt${String(++n).padStart(3, '0')}`, ...more };
  widget.config = { ...w.config, ...config };
  const ctx = { ...content, route: page, routes, curtains: {} };
  const [html, seen] = warnings(() => renderSections(ctx, page, F, [newSection(ids, [widget])]));
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { el: document.querySelector('.wgt--list'), seen };
}
const texts = (root, sel) => [...root.querySelectorAll(sel)].map((e) => e.textContent.trim());
const T = 'templates/tpl-ab12.json';
const card = (more = {}) =>
  template({
    name: 'People card',
    basedOn: 'preset:card',
    clickable: true,
    widgets: onGrid([
      { type: 'image', role: 'image', src: [{ property: 'cover' }] },
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
      { type: 'text', body: [{ style: 'label', text: [{ property: 'location' }] }] },
    ]),
    ...more,
  });
const withTemplate = (tpl, id = 'tpl-ab12') => ({
  ...base,
  templates: { ...base.templates, [id]: tpl },
});

test('template files: "templates/t-<id>.json", a content file, its path next to the language folder', () => {
  assert.equal(templateFile('tpl-ab12'), T);
  assert.equal(templateIdOf(T), 'tpl-ab12');
  assert.equal(templateIdOf('templates/card.json'), null);
  assert.equal(templateIdOf('pages/tpl-ab12.json'), null);
  assert.ok(isContentFile(T));
  assert.match(contentPath(T), /^content\/templates\/tpl-ab12\.json$/);
});

test('a valid template passes; an invalid one is rejected with a clear message', () => {
  assert.deepEqual(checkContent(T, card()), []);
  const msg = (d) => checkContent(T, d).join('; ');
  assert.match(msg(card({ kind: 'page' })), /"kind" must be "template"/);
  assert.match(msg(card({ name: '' })), /"name" must be a text/);
  assert.match(msg(card({ basedOn: 'preset:huge' })), /"basedOn" must be a preset/);
  assert.match(
    msg(card({ widgets: onGrid([]) })),
    /sections\.0\.widgets must be a list of widgets/,
  );
  const one = card();
  assert.match(msg({ ...one, sections: [] }), /exactly one section/);
  assert.match(
    msg({ ...one, sections: [...one.sections, { ...one.sections[0], id: 'sec-twoo' }] }),
    /exactly one section/,
  );
  assert.match(msg({ ...one, widgets: [] }), /"widgets" is not a template key/);
  for (const k of ['label', 'link', 'source'])
    assert.match(msg({ ...one, [k]: 'x' }), new RegExp(`"${k}" is not a template key`));
  assert.match(
    checkContent(T, card({ section: { height: 'auto' } })).join('\n'),
    /"height" is the default/,
  );
  assert.deepEqual(checkContent(T, card({ section: { height: 'custom', rows: { min: 40 } } })), []);
  assert.match(msg(card({ section: { height: 'half' } })), /height must be "auto" or "custom"/);
  assert.match(msg(card({ section: { height: 'custom' } })), /rows\.min must be a whole number/);
  assert.match(
    msg(card({ section: { rows: { min: 4 } } })),
    /left out unless the height is "custom"/,
  );
  for (const [k, v] of [
    ['width', 'full'],
    ['enabled', false],
    ['phone', { height: 'full' }],
    ['name', 'X'],
    ['sectionSpace', 8],
    ['sectionSpacePhone', 4],
  ])
    assert.match(
      msg(card({ section: { [k]: v } })),
      new RegExp(`sections\\.0\\.${k}: a template's section has only`),
    );
  assert.deepEqual(checkContent(T, card({ preview: { from: 'people', columns: 6 } })), []);
  assert.match(
    msg(card({ preview: { columns: 7 } })),
    /"preview\.columns" must be a whole number from 1 to 6/,
  );
  assert.match(msg(card({ preview: { columns: '3' } })), /"preview\.columns"/);
  assert.match(
    msg(card({ preview: { from: 'People!' } })),
    /"preview\.from" must be a source name/,
  );
  assert.match(msg(card({ preview: { size: 1 } })), /"preview\.size" is not a preview key/);
  assert.match(msg(card({ clickable: 'yes' })), /"clickable" must be true or false/);
  assert.match(msg(card({ extra: 1 })), /"extra" is not a template key/);
  assert.deepEqual(checkContent(T, card({ widgets: onGrid([{ type: 'carousel' }]) })), []);
  assert.match(checkOnlyProblems().join(), /"carousel" is not a widget type, so it is not shown/);
  checkContent(T, card());
  assert.deepEqual(checkOnlyProblems(), []);
  assert.match(
    msg(card({ widgets: [{ type: 'text', source: { mode: 'all', from: 'people' } }] })),
    /no "source" in a template/,
  );
  assert.match(
    msg(card({ widgets: [{ type: 'list' }] })),
    /sections\.0\.widgets\.0\.source must be \{ "mode": "property"/,
  );
  assert.match(msg(card({ widgets: [{ type: 'text' }] })), /widgets\.0: "id" must be a widget id/);
  assert.deepEqual(
    checkContent(T, card({ widgets: [{ type: 'text', id: 'wdg-aaaa', layer: 2 }] })),
    [],
  );
  assert.match(
    msg(
      card({
        widgets: [
          { type: 'text', id: 'wdg-aaaa', layout: { base: { col: 1, span: 200, row: 0 } } },
        ],
      }),
    ),
    /layout\.base/,
  );
  assert.match(
    msg(
      card({
        widgets: [
          {
            type: 'text',
            id: 'wdg-aaaa',
            layout: { base: { col: 1, row: 1, link: { to: 'wdg-zzzz', gap: 2 } } },
          },
        ],
      }),
    ),
    /wdg-zzzz/,
  );
  assert.match(
    msg(card({ widgets: [{ type: 'text', itemLink: true }] })),
    /itemLink: only a button/,
  );
});

test('Duplicate preset: the clone is the preset as it shows now, and keeps "basedOn"', () => {
  const tpl = cloneTemplate(withImage(base), 'people', 'preset:card');
  assert.equal(tpl.basedOn, 'preset:card');
  assert.equal(tpl.kind, 'template');
  assert.equal(tpl.name, 'Card copy');
  assert.equal(tpl.sections.length, 1);
  assert.deepEqual(tpl.preview, { from: 'people' });
  assert.deepEqual(checkContent(T, tpl), []);
  const preset = presetWidgets('preset:card', withImage(base), 'people');
  assert.deepEqual(
    tpl.sections[0].widgets.map((w) => w.type),
    preset.map((w) => w.type),
  );
  assert.deepEqual(tpl.sections[0].widgets[0].src, [{ property: 'image' }]);
  assert.ok(tpl.sections[0].widgets.every((w) => !('facts' in w) && !('customCount' in w)));
  const again = cloneTemplate(withTemplate(card()), 'people', 'tpl-ab12');
  assert.equal(again.basedOn, 'tpl-ab12');
  assert.deepEqual(again.sections[0].widgets, card().sections[0].widgets);
  assert.notEqual(again.sections[0].id, card().sections[0].id, 'its section: an id of its own');
});

test('a List with config.template "tpl-…" renders the template, from any source', () => {
  const ctx = withTemplate(card());
  const { el, seen } = list({ template: 'tpl-ab12' }, {}, ctx);
  const items = el.querySelectorAll('[data-list-item]');
  assert.equal(items.length, people.length);
  assert.deepEqual(
    texts(el, '[data-list-item] .li__title'),
    people.map((p) => p.title),
  );
  assert.ok(items[0].querySelector('.li__image img'));
  assert.ok(items[0].classList.contains('li--template'));
  assert.ok(items[0].classList.contains('tpl-ab12'));
  const row = list({ template: 'tpl-ab12' }, {}, withTemplate(card({ basedOn: 'preset:row' }))).el;
  assert.ok(!row.querySelector('.li--beside'));
  assert.doesNotMatch(row.querySelector('.li').getAttribute('style') || '', /--item-/);
  assert.ok(!seen.some((w) => /missing/.test(w)), seen.join());
  const topics = list(
    { template: 'tpl-ab12' },
    { source: { mode: 'all', from: 'topics' } },
    ctx,
  ).el;
  assert.deepEqual(texts(topics, '[data-list-item] .li__title'), ['People', 'Places']);
});

test('no config.template: the preset as now; a missing "tpl-…" warns and shows Card', () => {
  const none = list({ template: undefined }).el;
  assert.ok(none.querySelector('[data-list-item]').classList.contains('li--card'));
  assert.ok(none.querySelector('[data-list-item]').classList.contains('tpl-preset-card'));
  const { el, seen } = list({ template: 'tpl-zzzz' });
  assert.ok(el.querySelector('[data-list-item]').classList.contains('li--card'));
  assert.ok(el.querySelector('[data-list-item]').classList.contains('tpl-preset-card'));
  assert.ok(
    seen.some((w) => /template "tpl-zzzz" is missing/.test(w)),
    seen.join(),
  );
  const w = { ...newWidget('list', new Set()), id: 'wdg-tpl1' };
  assert.deepEqual(WIDGET_TYPES.list.check({ ...w, config: { template: 'tpl-ab12' } }), []);
  assert.match(
    WIDGET_TYPES.list.check({ ...w, config: { template: 'cards' } }).join(),
    /config\.template must be a preset/,
  );
  const page = {
    version: 1,
    kind: 'page',
    id: 'pag-tpl1',
    sections: [newSection(new Set(), [{ ...w, config: { ...w.config, template: 'tpl-ab12' } }])],
  };
  assert.deepEqual(checkContent('pages/pag-xpage.json', page), []);
});

const siteCopy = () => {
  const root = tempDir('ewcms-tpl-');
  fs.cpSync(SITE_A, root, {
    recursive: true,
    filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
  });
  return root;
};
const cloneData = (from = 'preset:card') => {
  const { version: _v, ...data } = cloneTemplate(base, 'people', from); // eslint-disable-line no-unused-vars
  return data;
};
const themePath = (root) => path.join(root, 'content', 'theme.json');
const readTheme = (root) => JSON.parse(fs.readFileSync(themePath(root), 'utf8'));
const writeTheme = (root, theme) => fs.writeFileSync(themePath(root), JSON.stringify(theme));
const zeros = () => 0;

test('templatesOp add without from writes the template only (theme.json untouched)', () => {
  const root = siteCopy();
  const theme = {
    version: 1,
    roleColors: { dark: { templates: { 'preset:card': { background: 3 } } } },
  };
  writeTheme(root, theme);
  const res = templatesOp(root, { op: 'add', data: cloneData() }).body;
  assert.equal(res.ok, true);
  assert.deepEqual(readTheme(root), theme);
  assert.equal(res.themeCopies, undefined);
  assert.equal(res.files, undefined);
});

test('templatesOp add with from copies every roleColors.<role>.templates[from] to the new id', () => {
  const root = siteCopy();
  const source = {
    background: 3,
    text: 1,
    textStyles: { title: 5 },
  };
  writeTheme(root, {
    version: 1,
    roleColors: {
      dark: { templates: { 'preset:card': source } },
      light: { templates: { 'preset:card': { accent: 2 } } },
    },
  });
  const res = templatesOp(root, { op: 'add', data: cloneData(), from: 'preset:card' }).body;
  assert.equal(res.ok, true);
  const theme = readTheme(root);
  assert.deepEqual(theme.roleColors.dark.templates[res.id], source);
  assert.deepEqual(theme.roleColors.light.templates[res.id], { accent: 2 });
  assert.deepEqual(theme.roleColors.dark.templates['preset:card'], source);
  assert.deepEqual(res.themeCopies, [
    ['/roleColors/dark/templates/' + res.id, source],
    ['/roleColors/light/templates/' + res.id, { accent: 2 }],
  ]);
  assert.equal(res.files, undefined);
});

test('templatesOp add with from copies nothing when the source has no role colours', () => {
  const root = siteCopy();
  const theme = {
    version: 1,
    roleColors: { dark: { templates: { 'preset:card': { background: 3 } } } },
  };
  writeTheme(root, theme);
  const res = templatesOp(root, {
    op: 'add',
    data: cloneData('preset:row'),
    from: 'preset:row',
  }).body;
  assert.equal(res.ok, true);
  assert.deepEqual(readTheme(root), theme);
  assert.equal(res.themeCopies, undefined);
  assert.equal(res.files, undefined);
});

test('templatesOp add with from does not overwrite existing entries for the new id', () => {
  const root = siteCopy();
  writeTheme(root, {
    version: 1,
    roleColors: {
      dark: {
        templates: {
          'preset:card': { background: 3 },
          'tpl-0000': { background: 1, text: 2 },
        },
      },
    },
  });
  const res = templatesOp(
    root,
    { op: 'add', data: cloneData(), from: 'preset:card' },
    () => {},
    zeros,
  ).body;
  assert.equal(res.id, 'tpl-0000');
  assert.deepEqual(readTheme(root).roleColors.dark.templates['tpl-0000'], {
    background: 1,
    text: 2,
  });
  assert.equal(res.themeCopies, undefined);
  assert.equal(res.files, undefined);
});

test('templatesOp: a new t- file next to the language folder, loaded again on rebuild', () => {
  const root = tempDir('ewcms-tpl-');
  try {
    fs.cpSync(SITE_A, root, {
      recursive: true,
      filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
    });
    const { version: _v, ...data } = cloneTemplate(base, 'people', 'preset:card'); // eslint-disable-line no-unused-vars
    const seq = [0.1, 0.2, 0.3, 0.4];
    let i = 0;
    const res = templatesOp(
      root,
      { op: 'add', data },
      () => {},
      () => seq[i++ % 4],
    );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const { id, file } = res.body;
    assert.match(id, /^tpl-[a-z0-9]{4}$/);
    assert.ok(fs.existsSync(path.join(root, 'content', 'templates', `${id}.json`)));
    assert.ok(file in readContentDir(root));
    assert.ok(editableFiles(root).has(file));
    const again = loadContent(root);
    assert.equal(again.templates[id].basedOn, 'preset:card');
    const { el } = list({ template: id }, {}, again);
    assert.equal(el.querySelectorAll('[data-list-item]').length, people.length);
    const bad = templatesOp(root, {
      op: 'add',
      data: { ...data, sections: [{ id: 'sec-badd', widgets: [{ type: 'list' }] }] },
    });
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /Not added/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the Template picker groups Built-in presets and the site's templates", () => {
  const builtIn = {
    group: 'Built-in',
    options: [
      { value: 'preset:card', label: 'Card' },
      { value: 'preset:plain', label: 'Plain' },
      { value: 'preset:panel', label: 'Panel' },
      { value: 'preset:row', label: 'Row' },
      { value: 'preset:image', label: 'Image' },
    ],
  };
  assert.deepEqual(templatePickerGroups(), [builtIn]);
  assert.deepEqual(templatePickerGroups([]), [builtIn]);
  const album = { value: 'tpl-acrl', label: 'Album card (landscape)' };
  const groups = templatePickerGroups([album]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], builtIn);
  assert.equal(groups[1].group, 'Site templates');
  assert.equal(groups[1].rule, true);
  assert.deepEqual(groups[1].options, [album]);
  const off = {
    value: 'tpl-deep',
    label: 'Deep',
    disabled: true,
    hint: 'It holds a list: a third level',
  };
  assert.deepEqual(templatePickerGroups([off])[1].options, [off]);
});

test('a copied facts line drops the separator of an empty fact at render', () => {
  const tpl = cloneTemplate(withImage(base), 'people', 'preset:card');
  const facts = tpl.sections[0].widgets.find((w) => w.role === 'facts');
  assert.equal(facts.join, ' · ');
  assert.deepEqual(checkContent(T, tpl), []);
  const ctx = withTemplate(tpl);
  const gone = {
    ...ctx,
    sources: { ...ctx.sources, people: people.map((p, i) => (i ? p : { ...p, role: '' })) },
  };
  const { el } = list({ template: 'tpl-ab12' }, {}, gone);
  const lines = texts(el, '[data-list-item] .li__facts');
  assert.equal(lines[0], people[0].location);
  assert.equal(lines[1], `${people[1].role} · ${people[1].location}`);
  assert.match(
    checkContent(T, {
      ...tpl,
      sections: [{ ...tpl.sections[0], widgets: [{ type: 'image', join: ' · ' }] }],
    }).join(),
    /join: only a text/,
  );
});

test('templatesOp delete: an unused template goes; one a List uses stays (G10)', () => {
  const root = tempDir('ewcms-tpl-');
  try {
    fs.cpSync(SITE_A, root, {
      recursive: true,
      filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
    });
    const { version: _v, ...data } = cloneTemplate(base, 'people', 'preset:card'); // eslint-disable-line no-unused-vars
    const { id, file } = templatesOp(root, { op: 'add', data }).body;
    const abs = path.join(root, 'content', 'templates', `${id}.json`);
    const user = path.join(root, 'content', 'en', 'pages', 'pag-boha.json');
    const page = JSON.parse(fs.readFileSync(user, 'utf8'));
    const ids = new Set();
    page.sections = [newSection(ids, [{ ...newWidget('list', ids), config: { template: id } }])];
    const before = fs.readFileSync(user, 'utf8');
    fs.writeFileSync(user, JSON.stringify(page));
    const used = templatesOp(root, { op: 'delete', id });
    assert.equal(used.status, 409);
    assert.match(used.body.error, /pages\/pag-boha\.json uses it/);
    assert.ok(fs.existsSync(abs));
    fs.writeFileSync(user, before);
    const res = templatesOp(root, { op: 'delete', id });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.removed, [file]);
    assert.ok(!fs.existsSync(abs));
    assert.equal(templatesOp(root, { op: 'delete', id }).status, 404);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const nowhere = (tpl) => ({
  ...withTemplate(tpl),
  sources: { ...base.sources, nowhere: base.sources.projects },
});

test('a List whose template is not clickable gives no "links go nowhere" warning for a source with no [param] page; a clickable one does (#157)', () => {
  const goes = (seen) =>
    seen.some((w) => /no \[param\] page shows source "nowhere": its links go nowhere/.test(w));
  const quiet = list(
    { template: 'tpl-ab12' },
    { source: { mode: 'all', from: 'nowhere' } },
    nowhere(card({ clickable: false })),
  );
  assert.equal(goes(quiet.seen), false, quiet.seen.join('\n'));
  const loud = list(
    { template: 'tpl-ab12' },
    { source: { mode: 'all', from: 'nowhere' } },
    nowhere(card({ clickable: true })),
  );
  assert.equal(goes(loud.seen), true, loud.seen.join('\n'));
});
