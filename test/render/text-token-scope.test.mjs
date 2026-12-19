import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { setEditable } from '../../src/render/helpers.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { getRoutes } from '../../src/render/content/routes.js';
import { pageFile } from '../../src/render/content/files.js';
import { templatePreview, templatePreviewPath } from '../../src/widgets/list/template-preview.js';
import { renderRoute } from '../../src/render/render.js';
import { SITE_A } from '../fixtures/index.mjs';

globalThis.Element ??= class {};
globalThis.document ??= {};
globalThis.CSS ??= { escape: (s) => String(s) };
const { createEdit } = await import('../../src/editor/preview/preview-edit.js');

const AGENT_GUIDE = fileURLToPath(new URL('../fixtures/agent-guide', import.meta.url));

function contentFiles(root) {
  const out = {};
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (e.name.endsWith('.json'))
        out[r.replace(/^en\//, '')] = JSON.parse(fs.readFileSync(path.join(dir, e.name), 'utf8'));
    }
  };
  walk(path.join(root, 'content'), '');
  return out;
}

const devHtml = (fn) => {
  setEditable(true);
  try {
    return fn();
  } finally {
    setEditable(false);
  }
};

function chipsAfterEdit(html, files, pathname, selector) {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  const el = document.querySelector(selector);
  el.focus = () => {};
  const store = {
    current: files,
    get: (file, ptr) =>
      ptr
        .split('/')
        .filter(Boolean)
        .reduce((v, k) => v?.[k], files[file]),
  };
  const edit = createEdit({
    store,
    emit: () => {},
    clicks: () => 'arrange',
    reveal: () => {},
    markApplied: () => {},
  });
  edit.connect(
    { querySelector: (q) => document.querySelector(q) },
    { getSelection: () => ({ setBaseAndExtent() {} }), location: { pathname } },
  );
  edit.startRich(el);
  return Object.fromEntries(
    [...el.querySelectorAll('[data-property]')].map((c) => [
      c.getAttribute('data-property'),
      c.hasAttribute('data-unknown'),
    ]),
  );
}

const tokens = (...names) => [
  {
    style: 'paragraph',
    text: names.flatMap((property, i) => (i ? [{ t: ' ' }, { property }] : [{ property }])),
  },
];

test('#221: dev-rendered Text widget HTML has no data-sets or data-names', () => {
  const content = loadContent(SITE_A);
  const ids = new Set();
  const w = { ...newWidget('text', ids), body: tokens('title', 'people.noor-vermeer.title') };
  const html = devHtml(() =>
    renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', [newSection(ids, [w])]),
  );
  assert.match(html, /data-edit-inline/);
  assert.ok(!html.includes('data-sets'));
  assert.ok(!html.includes('data-names'));
});

test('#221: editing a Text widget on an item page knows the item names and data sets', () => {
  const content = loadContent(SITE_A);
  const files = contentFiles(SITE_A);
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.album?.id === 'noor-vermeer');
  const file = pageFile(route.id, content);
  const page = structuredClone(files[file]);
  const text = page.sections.flatMap((s) => s.widgets || []).find((w) => w.type === 'text');
  text.body = tokens('title', 'zz', 'people.noor-vermeer.title', 'people.nobody.title');
  files[file] = page;
  const html = devHtml(() => renderSections(content, route, file, page.sections));
  const chips = chipsAfterEdit(
    html,
    files,
    route.path,
    `[data-widget="${text.id}"] [data-edit-inline]`,
  );
  assert.deepEqual(chips, {
    title: false,
    zz: true,
    'people.noor-vermeer.title': false,
    'people.nobody.title': true,
  });
});

test('#221: editing a Text widget on a plain page marks item names unknown', () => {
  const content = loadContent(SITE_A);
  const files = contentFiles(SITE_A);
  const route = getRoutes(content, { unbuilt: true }).find((r) => r.path === '/about/');
  const file = pageFile(route.id, content);
  const page = structuredClone(files[file]);
  const text = page.sections.flatMap((s) => s.widgets || []).find((w) => w.type === 'text');
  text.body = tokens('title', 'people.noor-vermeer.title');
  files[file] = page;
  const html = devHtml(() => renderSections(content, route, file, page.sections));
  const chips = chipsAfterEdit(
    html,
    files,
    route.path,
    `[data-widget="${text.id}"] [data-edit-inline]`,
  );
  assert.deepEqual(chips, { title: true, 'people.noor-vermeer.title': false });
});

test('#221: editing a template Text widget in the template preview knows the list item names', () => {
  const content = loadContent(AGENT_GUIDE);
  const files = contentFiles(AGENT_GUIDE);
  const preview = templatePreview(content, 'tpl-pers');
  const tpl = structuredClone(files['templates/tpl-pers.json']);
  const text = tpl.sections[0].widgets.find((w) => w.id === 'wdg-tnam');
  text.body = tokens('title', 'number', 'items', 'name');
  files['templates/tpl-pers.json'] = tpl;
  preview.content.templates['tpl-pers'] = tpl;
  const html = renderRoute(preview.route, preview.content, { editable: true }).body;
  const chips = chipsAfterEdit(
    html,
    files,
    templatePreviewPath('tpl-pers'),
    '[data-tw="wdg-tnam"] [data-edit-inline]',
  );
  assert.deepEqual(chips, { title: false, number: false, items: false, name: true });
});
