// List step 7: site-wide item templates (content/templates/tpl-….json, config.template "tpl-…").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../scripts/grid-helper.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { warnings } from '../scripts/test-layout.mjs';
import { loadContent, readContentDir } from '../src/cli/content.mjs';
import { templatesOp } from '../src/editor/server/editor-server.mjs';
import { editableFiles } from '../src/editor/server/local-data-layer.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { checkContent, contentWarnings } from '../src/render/validate.js';
import { cloneTemplate, presetWidgets, templatePickerGroups } from '../src/widgets/list/presets.js';
import { contentPath, isContentFile, templateFile, templateIdOf } from '../src/render/files.js';
import { SITE_A, withImage } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const people = base.sources.people;
const F = 'pages/test/index.json';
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
  assert.equal(templateIdOf('templates/card.json'), null); // no t- prefix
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
  // one section, exactly; its height fit or custom (rows.min), nothing a page section's else
  const one = card();
  assert.match(msg({ ...one, sections: [] }), /exactly one section/);
  assert.match(
    msg({ ...one, sections: [...one.sections, { ...one.sections[0], id: 'sec-twoo' }] }),
    /exactly one section/,
  );
  assert.match(msg({ ...one, widgets: [] }), /"widgets" is not a template key/);
  for (const k of ['label', 'link', 'source'])
    assert.match(msg({ ...one, [k]: 'x' }), new RegExp(`"${k}" is not a template key`));
  assert.deepEqual(checkContent(T, card({ section: { height: 'auto' } })), []);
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
  // the preview: its source and its columns (1–6)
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
  // a type nobody registered is not an error, only a warning (as on a page): it is skipped
  assert.deepEqual(checkContent(T, card({ widgets: onGrid([{ type: 'carousel' }]) })), []);
  assert.match(contentWarnings().join(), /"carousel" is not a widget type, so it is not shown/);
  checkContent(T, card());
  assert.deepEqual(contentWarnings(), []); // emptied at each check
  assert.match(
    msg(card({ widgets: onGrid([{ type: 'panels' }]) })),
    /Image panels \("panels"\) is gone/,
  );
  // no source (the List gives each copy its item), no nested List yet, no page place
  assert.match(
    msg(card({ widgets: [{ type: 'text', source: { mode: 'all', from: 'people' } }] })),
    /no "source" in a template/,
  );
  assert.match(
    msg(card({ widgets: [{ type: 'list' }] })),
    /sections\.0\.widgets\.0\.source must be \{ "mode": "property"/,
  );
  // on the grid, as a page widget: an id, a layout; its layer is "layer" (as a page widget's)
  assert.match(msg(card({ widgets: [{ type: 'text' }] })), /widgets\.0: "id" must be a widget id/);
  // "z": a warning (old content still loads), not a problem
  assert.doesNotMatch(msg(card({ widgets: [{ type: 'text', id: 'wdg-aaaa', z: 2 }] })), /"z"/);
  assert.match(contentWarnings().join(), /"z" is "layer" now/);
  assert.deepEqual(
    checkContent(T, card({ widgets: [{ type: 'text', id: 'wdg-aaaa', layer: 2 }] })),
    [],
  );
  assert.match(
    msg(
      card({
        widgets: [{ type: 'text', id: 'wdg-aaaa', layout: { base: { col: 1, span: 200, row: 0 } } }],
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
  assert.doesNotMatch(msg(card({ imageFirst: true })), /imageFirst/);
  assert.match(contentWarnings().join(), /"imageFirst" is gone: the image's place is its own "layout"/);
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
  // the same widgets as the preset, markers resolved into plain {property} parts
  const preset = presetWidgets('preset:card', withImage(base), 'people');
  assert.deepEqual(
    tpl.sections[0].widgets.map((w) => w.type),
    preset.map((w) => w.type),
  );
  assert.deepEqual(tpl.sections[0].widgets[0].src, [{ property: 'image' }]);
  assert.ok(tpl.sections[0].widgets.every((w) => !('facts' in w) && !('customCount' in w)));
  // a clone of a template keeps that template's id as its from
  const again = cloneTemplate(withTemplate(card()), 'people', 'tpl-ab12');
  assert.equal(again.basedOn, 'tpl-ab12');
  assert.deepEqual(again.sections[0].widgets, card().sections[0].widgets);
  assert.notEqual(again.sections[0].id, card().sections[0].id, 'its section: an id of its own');
  // a custom Panel's count is its {count} {unit}
  const panel = cloneTemplate(base, '', 'preset:panel', { custom: true });
  assert.deepEqual(panel.sections[0].widgets.at(-1).body[0].text, [
    { property: 'count' },
    { t: ' ' },
    { property: 'unit' },
  ]);
});

test('a List with config.template "tpl-…" renders the template, from a source and custom', () => {
  const ctx = withTemplate(card());
  const { el, seen } = list({ template: 'tpl-ab12' }, {}, ctx);
  const items = el.querySelectorAll('[data-list-item]');
  assert.equal(items.length, people.length);
  assert.deepEqual(
    texts(el, '[data-list-item] .li__title'),
    people.map((p) => p.title),
  );
  assert.ok(items[0].querySelector('.li__image img'));
  // its look is its own style alone: "basedOn" is only a note (a Row basedOn changes nothing)
  assert.ok(items[0].classList.contains('li--template'));
  // its colours: the role colors' sub-roles of this template (src/render/colors.js)
  assert.ok(items[0].classList.contains('tpl-ab12'));
  const row = list({ template: 'tpl-ab12' }, {}, withTemplate(card({ basedOn: 'preset:row' }))).el;
  assert.ok(!row.querySelector('.li--beside'));
  assert.equal(row.querySelector('.li').getAttribute('style'), null);
  assert.ok(!seen.some((w) => /missing/.test(w)), seen.join());
  // custom: the same template, filled from config.items
  const hand = list(
    {
      custom: true,
      template: 'tpl-ab12',
      items: [{ title: 'People', image: people[0].cover, source: 'people', unit: 'models' }],
    },
    { source: undefined },
    ctx,
  ).el;
  assert.deepEqual(texts(hand, '[data-list-item] .li__title'), ['People']);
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
  // config.template shape: a preset or a t- id
  const w = { ...newWidget('list', new Set()), id: 'wdg-tpl1' };
  assert.deepEqual(WIDGET_TYPES.list.check({ ...w, config: { template: 'tpl-ab12' } }), []);
  assert.match(
    WIDGET_TYPES.list.check({ ...w, config: { template: 'cards' } }).join(),
    /config\.template must be a preset/,
  );
  // a page with a List on a site template is valid content (the setting takes "tpl-…" too)
  const page = {
    version: 1,
    kind: 'page',
    id: 'pag-tpl1',
    sections: [newSection(new Set(), [{ ...w, config: { ...w.config, template: 'tpl-ab12' } }])],
  };
  assert.deepEqual(checkContent('pages/x/index.json', page), []);
});

test("templatesOp writes the template only: its role colors copy is the editor's (theme.json untouched)", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-tpl-'));
  try {
    fs.cpSync(SITE_A, root, {
      recursive: true,
      filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
    });
    const themeFile = path.join(root, 'content', 'theme.json');
    const theme = { version: 1, roleColors: { dark: { templates: { 'preset:card': { background: 3 } } } } };
    fs.writeFileSync(themeFile, JSON.stringify(theme));
    const { version: _v, ...data } = cloneTemplate(base, 'people', 'preset:card'); // eslint-disable-line no-unused-vars
    const res = templatesOp(root, { op: 'add', data }).body;
    assert.equal(res.ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(themeFile, 'utf8')), theme);
    assert.equal(res.theme, undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('templatesOp: a new t- file next to the language folder, loaded again on rebuild', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-tpl-'));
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
    // a rebuild reads it: the loader, the editor's files, the List
    assert.ok(file in readContentDir(root));
    assert.ok(editableFiles(root).has(file));
    const again = loadContent(root);
    assert.equal(again.templates[id].basedOn, 'preset:card');
    const { el } = list({ template: id }, {}, again);
    assert.equal(el.querySelectorAll('[data-list-item]').length, people.length);
    // a bad one is not written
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

test('the panel: a Template picker and Duplicate preset, in both modes, no shift', () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const lead = read('src/editor/svelte/ListLead.svelte');
  const actions = read('src/editor/svelte/TemplateActions.svelte');
  assert.match(lead, /data-template-picker/);
  assert.match(lead, /label="Template"/);
  assert.match(lead, /<TemplateActions/);
  // Duplicate (a preset) / Duplicate template, both labels in one cell: no shift
  assert.match(actions, />Duplicate<\/span/);
  assert.match(actions, />Duplicate template<\/span/);
  assert.match(actions, /\.ta__dup \{\s*display: inline-grid;\s*> span \{\s*grid-area: 1 \/ 1;/);
  // the switch saved at once unless the page has other unsaved edits; else the note
  assert.match(actions, /const pending = live\.store\.dirtyFiles\(\)\.includes\(file\)/);
  assert.match(
    actions,
    /await dataLayer\.save\(sent\);\s*live\.store\.markSaved\(\[file\], sent\)/,
  );
  assert.match(actions, /Saved as template \$\{res\.id\}/);
  assert.match(actions, /'ta__note', !note && 'is-hidden'/);
  assert.match(actions, /templatesOp\(\{ op: 'add'/);
  // the template picker is above Source / Custom, shared by both modes
  assert.ok(lead.indexOf('data-template-picker') < lead.indexOf('<WidgetSource'));
  // the generic settings leave it to ListLead
  assert.equal(WIDGET_TYPES.list.config.find((c) => c.key === 'template').lead, true);
  assert.match(read('src/editor/svelte/GroupFields.svelte'), /!c\.lead &&/);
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
  // no site templates: only Built-in, no divider
  assert.deepEqual(templatePickerGroups(), [builtIn]);
  assert.deepEqual(templatePickerGroups([]), [builtIn]);
  const album = { value: 'tpl-acrl', label: 'Album card (landscape)' };
  const groups = templatePickerGroups([album]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], builtIn);
  assert.equal(groups[1].group, 'Site templates');
  assert.equal(groups[1].rule, true);
  assert.deepEqual(groups[1].options, [album]);
  // a disabled inner-template option is kept
  const off = {
    value: 'tpl-deep',
    label: 'Deep',
    disabled: true,
    hint: 'It holds a list: a third level',
  };
  assert.deepEqual(templatePickerGroups([off])[1].options, [off]);
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('src/editor/svelte/ListLead.svelte'), /templatePickerGroups\(own\)/);
  assert.match(read('src/editor/svelte/TemplateWidgetFields.svelte'), /templatePickerGroups\(/);
  const dd = read('src/editor/svelte/Dropdown.svelte');
  assert.match(dd, /class="dd__rule"/);
  assert.match(dd, /g\.rule && gi > 0/);
  assert.match(read('src/editor/svelte/Select.svelte'), /groups=\{rest\}/);
  const field = read('src/editor/svelte/Field.svelte');
  assert.match(field, /options\.some\(\(o\) => o\?\.options\)/);
});

test('a copied facts line drops the separator of an empty fact at render', () => {
  const tpl = cloneTemplate(withImage(base), 'people', 'preset:card');
  const facts = tpl.sections[0].widgets.find((w) => w.role === 'facts');
  assert.equal(facts.join, ' · ');
  assert.deepEqual(checkContent(T, tpl), []);
  // one person without a role: "Amsterdam", not " · Amsterdam"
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-tpl-'));
  try {
    fs.cpSync(SITE_A, root, {
      recursive: true,
      filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
    });
    const { version: _v, ...data } = cloneTemplate(base, 'people', 'preset:card'); // eslint-disable-line no-unused-vars
    const { id, file } = templatesOp(root, { op: 'add', data }).body;
    const abs = path.join(root, 'content', 'templates', `${id}.json`);
    // a page whose List uses it: refused, the file stays
    const user = path.join(root, 'content', 'en', 'pages', 'index.json');
    const page = JSON.parse(fs.readFileSync(user, 'utf8'));
    const ids = new Set();
    page.sections = [newSection(ids, [{ ...newWidget('list', ids), config: { template: id } }])];
    const before = fs.readFileSync(user, 'utf8');
    fs.writeFileSync(user, JSON.stringify(page));
    const used = templatesOp(root, { op: 'delete', id });
    assert.equal(used.status, 409);
    assert.match(used.body.error, /pages\/index\.json uses it/);
    assert.ok(fs.existsSync(abs));
    // unused: deleted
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
