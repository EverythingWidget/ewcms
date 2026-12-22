import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { routed } from '../helpers/routed.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { paramPage } from '../helpers/test-layout.mjs';
import { pageCards } from '../../src/editor/lib/pages.js';
import { buildRoutes, getRoutes, sitemapXml } from '../../src/render/content/routes.js';
import { contentFromFiles } from '../../src/render/content/files.js';
import { checkContent, routeChecks } from '../../src/render/check/validate.js';
import { hrefOf } from '../../src/render/hrefs.js';
import { loadContent } from '../../src/cli/content.mjs';
import { checkContentOf } from '../../src/cli/cli.mjs';
import staticSite from '../../src/cli/vite-plugin-static-site.mjs';

const text = (t) => ({ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t }] }] });
const page = (id, title, more = {}) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [{ id: 'sec-aaaa', widgets: [text(title)] }],
  ...more,
});
const files = (more = {}) =>
  routed({
    'site.json': { version: 1, name: 'Mock', title: 'Mock Studio', url: 'https://x.test' },
    home: page('pag-home', 'Home'),
    404: page('pag-nf00', 'Not found'),
    about: page('pag-abou', 'About'),
    contact: page('pag-cont', 'Contact'),
    ...more,
  });

test('pageCards passes enabled through: only a page with "enabled": false is not enabled', () => {
  const rows = pageCards(files({ about: page('pag-abou', 'About', { enabled: false }) }));
  const by = Object.fromEntries(rows.map((r) => [r.id, r.enabled]));
  assert.equal(by['pag-abou'], false);
  assert.equal(by['pag-home'], true);
  assert.equal(by['pag-cont'], true);
});

test('routes mark a disabled page enabled: false and keep it, so the editor can still open it', () => {
  const c = contentFromFiles(files({ about: page('pag-abou', 'About', { enabled: false }) }));
  const routes = getRoutes(c);
  const about = routes.find((r) => r.pid === 'pag-abou');
  assert.ok(about, 'the disabled page keeps its route');
  assert.equal(about.enabled, false);
  assert.equal(routes.find((r) => r.pid === 'pag-cont').enabled, undefined);
  const xml = sitemapXml(routes, 'https://x.test');
  assert.ok(!xml.includes('/about/'), xml);
  assert.ok(xml.includes('/contact/'), xml);
});

test('a link to a disabled page is flagged like a link to a missing page, and goes to #', () => {
  const c = contentFromFiles(files({ about: page('pag-abou', 'About', { enabled: false }) }));
  const ctx = { ...c, routes: buildRoutes(c).routes };
  const seen = [];
  const warn = console.warn;
  console.warn = (...a) => seen.push(a.join(' '));
  try {
    assert.equal(hrefOf(ctx, { page: 'pag-abou' }, 'a Button'), '#');
    assert.equal(hrefOf(ctx, { page: 'pag-cont' }, 'a Button'), '/contact/');
  } finally {
    console.warn = warn;
  }
  assert.match(seen.join('\n'), /points at page "pag-abou", which is disabled/);
});

test('check: enabled must be false or left out; omitted is fine', () => {
  const f = 'pages/pag-abou.json';
  assert.deepEqual(checkContent(f, page('pag-abou', 'About', { enabled: false })), []);
  assert.deepEqual(checkContent(f, page('pag-abou', 'About')), []);
  for (const bad of [true, 'yes'])
    assert.ok(
      checkContent(f, page('pag-abou', 'About', { enabled: bad })).some((p) =>
        /"enabled" must be false/.test(p),
      ),
      String(bad),
    );
});

test('check: "enabled": false on the home or 404 page is a problem', () => {
  for (const [key, id] of [
    ['home', 'pag-home'],
    ['404', 'pag-nf00'],
  ]) {
    const f = files({ [key]: page(id, 'X', { enabled: false }) });
    assert.ok(
      routeChecks(f).problems.some((p) => /home and 404 pages are always enabled/.test(p)),
      key,
    );
  }
  assert.ok(!routeChecks(files()).problems.some((p) => /always enabled/.test(p)));
});

const GUIDE = fileURLToPath(new URL('../fixtures/agent-guide', import.meta.url));

test('ewcms check accepts "enabled": false on a page and rejects "enabled": true', async () => {
  const run = async (value) => {
    const root = tempDir('page-enabled-');
    fs.cpSync(GUIDE, root, { recursive: true });
    const dir = path.join(root, 'content/en/pages');
    const name = 'pag-pers.json';
    const at = path.join(dir, name);
    const d = JSON.parse(fs.readFileSync(at, 'utf8'));
    if (value !== undefined) d.enabled = value;
    fs.writeFileSync(at, JSON.stringify(d));
    return checkContentOf(root);
  };
  assert.deepEqual(await run(false), []);
  assert.deepEqual(await run(undefined), []);
  assert.ok((await run(true)).some((p) => /"enabled" must be false/.test(p)));
});

async function build(root) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.copyFileSync(new URL('../../index.html', import.meta.url), path.join(root, 'dist/index.html'));
  const plugin = staticSite();
  plugin.config({ root });
  const logger = { info() {}, warn() {}, error() {} };
  plugin.configResolved({
    root,
    command: 'build',
    mode: 'production',
    logger,
    build: { outDir: 'dist' },
  });
  await plugin.closeBundle();
  return (f) => path.join(root, 'dist', f);
}

const SITE_B = fileURLToPath(new URL('../fixtures/site-a', import.meta.url));

test('build: a disabled page gets no HTML and leaves sitemap.xml; other pages are unchanged', async () => {
  const copy = () => {
    const root = tempDir('page-enabled-build-');
    fs.cpSync(SITE_B, root, { recursive: true });
    return root;
  };
  const before = await build(copy());
  const root = copy();
  const at = path.join(root, 'content/en/pages/pag-yzuw.json');
  fs.writeFileSync(
    at,
    JSON.stringify({ ...JSON.parse(fs.readFileSync(at, 'utf8')), enabled: false }),
  );
  const after = await build(root);
  assert.ok(fs.existsSync(before('photography/people/index.html')));
  assert.ok(
    !fs.existsSync(after('photography/people/index.html')),
    'no HTML for the disabled page',
  );
  const xml = fs.readFileSync(after('sitemap.xml'), 'utf8');
  assert.ok(!xml.includes('/photography/people/</loc>'), xml);
  assert.ok(fs.existsSync(after('about/index.html')));
  assert.ok(fs.existsSync(after('projects/index.html')));
  const content = loadContent(root);
  const route = getRoutes(content).find((r) => r.pid === 'pag-yzuw');
  assert.equal(route.enabled, false, 'dev preview still has the route');
});

let PagesList;
let PageSettingsDialog;
let mount;
let unmount;
let flushSync;
let dialogs;

before(async () => {
  ({ Component: PagesList, mount, unmount, flushSync } = await load('PagesList.svelte'));
  ({ Component: PageSettingsDialog } = await load('PageSettingsDialog.svelte'));
  dialogs = await loadModule('dialogs.svelte.js');
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});

after(cleanup);

const liveOf = (f) => {
  const sets = [];
  return {
    sets,
    files: f,
    routes: getRoutes(contentFromFiles(f)),
    routeOf: () => null,
    sources: [],
    get: (file, ptr) =>
      ptr
        .split('/')
        .filter(Boolean)
        .reduce((o, k) => o?.[k], f[file]),
    changed: () => false,
    current: (file) => f[file],
    store: { set: (...a) => sets.push(a) },
  };
};
const mountIn = (Component, props) => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, app };
};
const dialogOf = (file, title, l) => {
  dialogs.openPageSettings({ file, title });
  const m = mountIn(PageSettingsDialog, { live: l, actions: {} });
  return {
    ...m,
    close: () => {
      dialogs.closeDialog('pageSettings');
      unmount(m.app);
    },
  };
};
const switchOf = (target, label) => {
  const field = [...target.querySelectorAll('dialog label, dialog .field')].find((el) =>
    el.textContent.trim().startsWith(label),
  );
  return field?.querySelector('input[role="switch"]') ?? null;
};
const flip = (input, on) => {
  input.checked = on;
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
};

test('page settings shows the SEO fields with nothing to collapse', () => {
  const d = dialogOf('pages/pag-abou.json', 'About', liveOf(files()));
  for (const w of [
    'Slug',
    'Title',
    'Description',
    'Social image',
    'Search result',
    'Social card',
    'Advanced',
  ])
    assert.ok(d.target.textContent.includes(w), w);
  assert.equal(d.target.querySelectorAll('dialog [aria-expanded]').length, 0);
  d.close();
});

test('Enabled switch: off saves "enabled": false, on removes it', () => {
  const l = liveOf(files());
  const d = dialogOf('pages/pag-abou.json', 'About', l);
  const sw = switchOf(d.target, 'Enabled');
  assert.ok(sw, 'the Enabled switch shows');
  assert.equal(sw.checked, true);
  assert.equal(sw.disabled, false);
  flip(sw, false);
  assert.deepEqual(l.sets.at(-1).slice(0, 3), ['pages/pag-abou.json', '/enabled', false]);
  d.close();

  const off = liveOf(files({ about: page('pag-abou', 'About', { enabled: false }) }));
  const d2 = dialogOf('pages/pag-abou.json', 'About', off);
  const sw2 = switchOf(d2.target, 'Enabled');
  assert.equal(sw2.checked, false);
  flip(sw2, true);
  assert.deepEqual(off.sets.at(-1).slice(0, 3), ['pages/pag-abou.json', '/enabled', undefined]);
  d2.close();
});

test('Enabled switch: home and 404 are locked on', () => {
  for (const [file, title] of [
    ['pages/pag-home.json', 'Home'],
    ['pages/pag-nf00.json', 'Not found'],
  ]) {
    const d = dialogOf(file, title, liveOf(files()));
    const sw = switchOf(d.target, 'Enabled');
    assert.ok(sw, file);
    assert.equal(sw.checked, true, file);
    assert.equal(sw.disabled, true, file);
    assert.match(d.target.textContent, /page is always enabled/);
    d.close();
  }
});

test('pages list flags only disabled pages', () => {
  const f = files({ about: page('pag-abou', 'About', { enabled: false }) });
  const { target, app } = mountIn(PagesList, {
    live: liveOf(f),
    actions: { setPanel() {}, pickTarget() {}, pagesOp: async () => null },
  });
  const rowOf = (title) =>
    target.querySelector(`.page-card:has([aria-label="Settings of ${title}"])`);
  const flagged = (title) =>
    [...(rowOf(title)?.querySelectorAll('[aria-label="Disabled"]') || [])].length;
  assert.ok(rowOf('About') && rowOf('Contact'), 'rows show');
  assert.equal(flagged('About'), 1);
  assert.equal(flagged('Contact'), 0);
  assert.equal(flagged('Home'), 0);
  unmount(app);
});

test('a disabled [param] page marks its item pages enabled: false, and the sitemap leaves them out', () => {
  const f = files({
    'people/[person]': {
      ...page('pag-pers', 'Person', { enabled: false }),
      ...paramPage('people/[person]', 'people'),
    },
    'sources/people.json': { version: 1, items: [{ id: 'itm-aaaa', name: 'Noor' }] },
  });
  const routes = buildRoutes(contentFromFiles(f)).routes;
  const items = routes.filter((r) => r.template);
  assert.ok(items.length > 0, 'item pages exist');
  assert.ok(items.every((r) => r.enabled === false));
  assert.ok(!sitemapXml(routes, 'https://x.test').includes('/people/'));
});
