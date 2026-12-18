import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { editorConfigModule, themeMetaHead } from '../src/cli/vite-plugin-static-site.mjs';
import { loadSiteConfig, DEFAULT_SITE_THEME } from '../src/cli/site-config.mjs';
import { themeWarning } from '../src/cli/cli.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const meta = {
  colorScheme: 'dark',
  preloads: [
    { href: '/fonts/a.woff2', as: 'font', type: 'font/woff2', crossorigin: true },
    { href: '/img/b.webp', as: 'image' },
  ],
};

test('themeMetaHead: theme-color and color-scheme (theme.json color), preloads', () => {
  assert.deepEqual(themeMetaHead(meta, '#050505', 'dark'), {
    meta: '<meta name="theme-color" content="#050505" />\n    <meta name="color-scheme" content="dark" />',
    preloads:
      '<link rel="preload" href="/fonts/a.woff2" as="font" type="font/woff2" crossorigin />\n    <link rel="preload" href="/img/b.webp" as="image" />',
  });
  assert.doesNotMatch(themeMetaHead({ ...meta, themeColor: '#123456' }).meta, /theme-color/);
  assert.doesNotMatch(themeMetaHead(meta, '#050505').meta, /color-scheme/);
  assert.deepEqual(themeMetaHead({}), { meta: '', preloads: '' });
  assert.deepEqual(themeMetaHead({}, '', 'light').meta, '<meta name="color-scheme" content="light" />');
});

test('loadSiteConfig: the site theme folder, its style files and meta.json', () => {
  const root = tempDir('theme-');
  fs.mkdirSync(path.join(root, 'theme'));
  fs.writeFileSync(path.join(root, 'theme/tokens.scss'), ':root { --bg: #fff; }\n');
  fs.writeFileSync(path.join(root, 'theme/meta.json'), JSON.stringify(meta));
  const site = loadSiteConfig(root);
  assert.equal(site.themeDir, path.join(root, 'theme'));
  assert.deepEqual(site.themeLayers, ['tokens.scss']);
  assert.deepEqual(site.themeMeta, meta);
  const other = tempDir('theme-');
  fs.writeFileSync(
    path.join(other, 'ewcms.config.mjs'),
    "export default { themeDir: 'looks/a' };\n",
  );
  fs.mkdirSync(path.join(other, 'looks/a'), { recursive: true });
  fs.writeFileSync(path.join(other, 'looks/a/fonts.scss'), '');
  assert.equal(loadSiteConfig(other).themeDir, path.join(other, 'looks/a'));
  assert.deepEqual(loadSiteConfig(other).themeLayers, ['fonts.scss']);
  const bare = tempDir('theme-');
  const none = loadSiteConfig(bare);
  assert.equal(none.themeDir, null);
  assert.deepEqual(none.themeLayers, []);
  assert.deepEqual(none.themeMeta, {});
  for (const d of [root, other, bare]) fs.rmSync(d, { recursive: true, force: true });
});

test('the default site theme: every colour in its tokens; the engine styles none of its own', () => {
  const defaultSite = JSON.parse(
    fs.readFileSync(path.join(DEFAULT_SITE_THEME, 'meta.json'), 'utf8'),
  );
  assert.equal(defaultSite.version, 1);
  assert.equal(defaultSite.colorScheme, undefined);
  const defaultTheme = JSON.parse(
    fs.readFileSync(new URL('../default-site/content/theme.json', import.meta.url), 'utf8'),
  );
  assert.equal(defaultTheme.color.scheme, 'dark');
  assert.deepEqual(
    defaultSite.fonts.map((f) => f.family),
    ['DM Mono', 'Momo Trust Display'],
  );
  assert.match(defaultSite.fonts[0].fallback, /ui-monospace/);
});

test('theme/meta.json fonts: check warns when the list is missing or typography names an unknown family', () => {
  const root = tempDir('theme-fonts-');
  fs.mkdirSync(path.join(root, 'theme'));
  fs.mkdirSync(path.join(root, 'content'));
  fs.writeFileSync(path.join(root, 'theme/tokens.scss'), ':root { --bg: #fff; }\n');
  assert.doesNotMatch(themeWarning(loadSiteConfig(root)), /"fonts"/);
  fs.writeFileSync(path.join(root, 'theme/meta.json'), JSON.stringify({ name: 'X' }));
  assert.match(
    themeWarning(loadSiteConfig(root)),
    /meta\.json should list "fonts".*family/,
  );
  fs.writeFileSync(
    path.join(root, 'theme/meta.json'),
    JSON.stringify({
      name: 'X',
      fonts: [
        { family: 'DM Mono', fallback: 'monospace' },
        { family: 'Momo Trust Display' },
      ],
    }),
  );
  const listed = tempDir('theme-fonts-');
  fs.mkdirSync(path.join(listed, 'theme'));
  fs.mkdirSync(path.join(listed, 'content'));
  fs.writeFileSync(path.join(listed, 'theme/tokens.scss'), ':root { --bg: #fff; }\n');
  fs.writeFileSync(
    path.join(listed, 'theme/meta.json'),
    JSON.stringify({
      name: 'X',
      fonts: [
        { family: 'DM Mono', fallback: 'monospace' },
        { family: 'Momo Trust Display' },
      ],
    }),
  );
  assert.doesNotMatch(themeWarning(loadSiteConfig(listed)), /"fonts"/);
  fs.writeFileSync(
    path.join(listed, 'content/theme.json'),
    JSON.stringify({ typography: { heading: { font: 'Comic Sans' }, fonts: { body: 'Comic Sans' } } }),
  );
  const w = themeWarning(loadSiteConfig(listed));
  assert.match(
    w,
    /content\/theme\.json "typography\.heading\.font" "Comic Sans" is not a font this theme provides \(DM Mono, Momo Trust Display\)/,
  );
  assert.match(w, /"typography\.fonts\.body" "Comic Sans"/);
  fs.writeFileSync(
    path.join(listed, 'content/theme.json'),
    JSON.stringify({ typography: { heading: { font: 'DM Mono' } } }),
  );
  assert.doesNotMatch(themeWarning(loadSiteConfig(listed)), /not a font this theme provides/);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(listed, { recursive: true, force: true });
});

test("editorConfig includes the theme's fonts list (family and stack)", () => {
  const src = editorConfigModule({
    contentRel: 'content',
    mediaUrl: '/media',
    config: { repo: {} },
    themeMeta: { fonts: [{ family: 'DM Mono', fallback: 'monospace' }] },
  });
  assert.match(src, /"family":"DM Mono"/);
  assert.match(src, /"stack":"'DM Mono', monospace"/);
  assert.match(
    editorConfigModule({ contentRel: 'c', mediaUrl: '/', config: { repo: {} } }),
    /"fonts":\[\]/,
  );
});

import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cleanup, document as dom, load, loadModule } from './helpers/dom.mjs';
import { createStore } from '../src/editor/store.js';
import { THEME } from '../src/render/files.js';

test('Theme › Typography: Label has the same controls as Title, weight segmented, case a dropdown, no visible Font label', async () => {
  const virtualConfig = fileURLToPath(new URL('../node_modules/virtual:editor-config', import.meta.url));
  let made = false;
  try {
    await mkdir(virtualConfig);
    made = true;
    await writeFile(path.join(virtualConfig, 'package.json'), '{"name":"virtual:editor-config","main":"index.js"}');
    await writeFile(path.join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  if (!fs.existsSync(path.join(virtualConfig, 'index.js'))) {
    await writeFile(path.join(virtualConfig, 'package.json'), '{"name":"virtual:editor-config","main":"index.js"}');
    await writeFile(path.join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  try {
    const { Component, mount, unmount, flushSync } = await load('theme/ThemePanel.svelte');
    const { ui } = await loadModule('ui.svelte.js');
    ui.themeElement = 'typography';
    const store = createStore();
    store.load({ [THEME]: { version: 1 } });
    const { createLive } = await loadModule('state/live.svelte.js');
    const live = createLive(store);
    const target = dom.createElement('div');
    dom.body.append(target);
    const app = mount(Component, {
      target,
      props: { live, bridge: {}, actions: { showSpecimen() {} } },
    });
    flushSync();
    const controlsOf = (style) =>
      [...target.querySelectorAll(`[data-edit^="${THEME}#/typography/${style}/"]`)].map((f) => [
        f.getAttribute('data-edit').split('/').pop(),
        f.querySelector('[role="radiogroup"]')
          ? 'segmented'
          : f.querySelector('[aria-haspopup], [role="combobox"]')
            ? 'dropdown'
            : f.querySelector('input[type="number"]')
              ? 'number'
              : 'other',
      ]);
    const title = controlsOf('title');
    assert.deepEqual(controlsOf('label'), title);
    assert.deepEqual(
      title.map(([k]) => k).sort(),
      ['case', 'font', 'letterSpacing', 'line', 'max', 'min', 'weight'],
    );
    assert.equal(title.find(([k]) => k === 'weight')[1], 'segmented');
    assert.equal(title.find(([k]) => k === 'case')[1], 'dropdown');
    assert.equal(title.find(([k]) => k === 'letterSpacing')[1], 'number');
    const weight = target.querySelector(`[data-edit="${THEME}#/typography/label/weight"]`);
    assert.deepEqual(
      [...weight.querySelectorAll('[role="radio"]')].map((b) => b.textContent.trim()),
      ['300', '400', '500', '600', '700'],
    );
    for (const style of ['title', 'label']) {
      const font = target.querySelector(`[data-edit="${THEME}#/typography/${style}/font"]`);
      const shown = [...font.querySelectorAll('*')]
        .filter((el) => !el.closest('[aria-haspopup], [role="combobox"], button'))
        .map((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''))
        .join(' ');
      assert.doesNotMatch(shown, /Font/);
      const control = font.querySelector('[aria-haspopup], [role="combobox"]');
      assert.equal(control.getAttribute('aria-label'), 'Font');
    }
    unmount(app);
  } finally {
    await cleanup();
    if (made) await rm(virtualConfig, { recursive: true, force: true });
  }
});

test('Theme › Typography shows the Button text group and Theme › Layout the site radius and Button shape fields; each edits theme.json', async () => {
  const virtualConfig = fileURLToPath(new URL('../node_modules/virtual:editor-config', import.meta.url));
  let made = false;
  try {
    await mkdir(virtualConfig);
    made = true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  if (!fs.existsSync(path.join(virtualConfig, 'index.js'))) {
    await writeFile(path.join(virtualConfig, 'package.json'), '{"name":"virtual:editor-config","main":"index.js"}');
    await writeFile(path.join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  try {
    const { Component, mount, unmount, flushSync } = await load('theme/ThemePanel.svelte');
    const { ui } = await loadModule('ui.svelte.js');
    const { createLive } = await loadModule('state/live.svelte.js');
    const open = async (element) => {
      ui.themeElement = element;
      const store = createStore();
      store.load({ [THEME]: { version: 1 } });
      const live = createLive(store);
      const target = dom.createElement('div');
      dom.body.append(target);
      const app = mount(Component, {
        target,
        props: { live, bridge: {}, actions: { showSpecimen() {} } },
      });
      flushSync();
      return { target, live, close: () => unmount(app) };
    };
    const keysOf = (target, prefix) =>
      [...target.querySelectorAll(`[data-edit^="${THEME}#${prefix}"]`)].map((f) =>
        f.getAttribute('data-edit').slice(`${THEME}#${prefix}`.length),
      );
    const kindOf = (f) =>
      f.querySelector('[role="radiogroup"]')
        ? 'segmented'
        : f.querySelector('[aria-haspopup], [role="combobox"]')
          ? 'dropdown'
          : f.querySelector('input[type="number"]')
            ? 'number'
            : 'other';

    const typo = await open('typography');
    assert.deepEqual(keysOf(typo.target, '/typography/buttons/').sort(), [
      'case',
      'font',
      'letterSpacing',
      'size',
      'weight',
    ]);
    const buttonField = (k) =>
      typo.target.querySelector(`[data-edit="${THEME}#/typography/buttons/${k}"]`);
    assert.equal(kindOf(buttonField('weight')), 'segmented');
    assert.equal(kindOf(buttonField('case')), 'dropdown');
    assert.equal(kindOf(buttonField('letterSpacing')), 'number');
    assert.equal(kindOf(buttonField('font')), 'dropdown');
    const names = [...typo.target.querySelectorAll('p')].map((p) => p.textContent.trim());
    assert.ok(names.includes('Button text'));
    assert.match(typo.target.textContent, /Button shape is in Theme › Layout\./);
    const spacing = buttonField('letterSpacing').querySelector('input');
    spacing.value = '0.2';
    spacing.dispatchEvent(new dom.defaultView.Event('input', { bubbles: true }));
    spacing.dispatchEvent(new dom.defaultView.Event('change', { bubbles: true }));
    flushSync();
    assert.equal(typo.live.get(THEME, '/typography/buttons/letterSpacing'), 0.2);
    typo.close();

    const layout = await open('layout');
    assert.ok(layout.target.querySelector(`[data-edit="${THEME}#/layout/radius"]`));
    assert.deepEqual(keysOf(layout.target, '/layout/buttons/').sort(), [
      'paddingX',
      'paddingY',
      'radius',
      'surface',
    ]);
    assert.equal(
      kindOf(layout.target.querySelector(`[data-edit="${THEME}#/layout/buttons/surface"]`)),
      'segmented',
    );
    assert.ok(
      [...layout.target.querySelectorAll('p')].some((p) => p.textContent.trim() === 'Button shape'),
    );
    assert.match(layout.target.textContent, /Button text is in Theme › Typography\./);
    const radius = layout.target.querySelector(`[data-edit="${THEME}#/layout/radius"] input`);
    radius.value = '10';
    radius.dispatchEvent(new dom.defaultView.Event('input', { bubbles: true }));
    radius.dispatchEvent(new dom.defaultView.Event('change', { bubbles: true }));
    flushSync();
    assert.equal(layout.live.get(THEME, '/layout/radius'), 10);
    const flat = [
      ...layout.target.querySelectorAll(
        `[data-edit="${THEME}#/layout/buttons/surface"] [role="radio"]`,
      ),
    ].find((b) => b.textContent.trim() === 'Flat');
    flat.click();
    flushSync();
    assert.equal(layout.live.get(THEME, '/layout/buttons/surface'), 'flat');
    layout.close();
  } finally {
    await cleanup();
    if (made) await rm(virtualConfig, { recursive: true, force: true });
  }
});

test('layout.list sets the site list defaults; a list template’s own item style still sets its own', async () => {
  const { parseHTML } = await import('linkedom');
  const { warnings } = await import('../scripts/test-layout.mjs');
  const { loadContent } = await import('../src/cli/content.mjs');
  const { buildRoutes } = await import('../src/render/routes.js');
  const { newWidget, newSection, renderSections } = await import('../src/render/layout/index.js');
  const { template } = await import('../scripts/grid-helper.mjs');
  const { SITE_A, withImage } = await import('./fixtures/index.mjs');
  const { layoutVarList } = await import('../src/render/layout/contain.js');
  const shown = withImage(loadContent(SITE_A));
  const theme = { layout: { list: { radius: 12, padding: 16, imageRatio: '16/9' } } };
  assert.deepEqual(layoutVarList(theme), [
    ['--item-radius', '12px'],
    ['--item-pad', '16px'],
    ['--item-image-ratio', '16 / 9'],
  ]);
  const content = {
    ...shown,
    theme: { ...shown.theme, ...theme },
    templates: {
      ...shown.templates,
      'tpl-own1': { ...template({ name: 'Own', widgets: [] }), style: { radius: 24 } },
      'tpl-own2': { ...template({ name: 'Site', widgets: [] }), style: {} },
    },
  };
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const itemStyle = (tpl) => {
    const ids = new Set();
    const w = newWidget('list', ids);
    w.config = { ...w.config, template: tpl };
    const ctx = { ...content, route: page, routes, curtains: {} };
    const [html] = warnings(() =>
      renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [w])]),
    );
    const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
    return document.querySelector('.li').getAttribute('style') || '';
  };
  assert.match(itemStyle('tpl-own1'), /--item-radius:24px/);
  assert.ok(!itemStyle('tpl-own2').includes('--item-radius'));
  assert.ok(!itemStyle('tpl-own2').includes('--item-pad'));
});

test('Theme › Typography shows Navigation text and Theme › Layout Navigation shape and List defaults; each edits theme.json', async () => {
  const virtualConfig = fileURLToPath(new URL('../node_modules/virtual:editor-config', import.meta.url));
  let made = false;
  try {
    await mkdir(virtualConfig);
    made = true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  if (!fs.existsSync(path.join(virtualConfig, 'index.js'))) {
    await writeFile(path.join(virtualConfig, 'package.json'), '{"name":"virtual:editor-config","main":"index.js"}');
    await writeFile(path.join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  try {
    const { Component, mount, unmount, flushSync } = await load('theme/ThemePanel.svelte');
    const { ui } = await loadModule('ui.svelte.js');
    const { createLive } = await loadModule('state/live.svelte.js');
    const open = async (element) => {
      ui.themeElement = element;
      const store = createStore();
      store.load({ [THEME]: { version: 1 } });
      const live = createLive(store);
      const target = dom.createElement('div');
      dom.body.append(target);
      const app = mount(Component, {
        target,
        props: { live, bridge: {}, actions: { showSpecimen() {} } },
      });
      flushSync();
      return { target, live, close: () => unmount(app) };
    };
    const keysOf = (target, prefix) =>
      [...target.querySelectorAll(`[data-edit^="${THEME}#${prefix}"]`)].map((f) =>
        f.getAttribute('data-edit').slice(`${THEME}#${prefix}`.length),
      );
    const names = (target) => [...target.querySelectorAll('p')].map((p) => p.textContent.trim());
    const type = (input, value) => {
      input.value = value;
      input.dispatchEvent(new dom.defaultView.Event('input', { bubbles: true }));
      input.dispatchEvent(new dom.defaultView.Event('change', { bubbles: true }));
      flushSync();
    };

    const typo = await open('typography');
    assert.deepEqual(keysOf(typo.target, '/typography/nav/').sort(), [
      'case',
      'letterSpacing',
      'size',
      'weight',
    ]);
    assert.ok(names(typo.target).includes('Navigation text'));
    assert.match(typo.target.textContent, /Navigation shape is in Theme › Layout\./);
    type(typo.target.querySelector(`[data-edit="${THEME}#/typography/nav/letterSpacing"] input`), '0.03');
    assert.equal(typo.live.get(THEME, '/typography/nav/letterSpacing'), 0.03);
    typo.close();

    const layout = await open('layout');
    assert.deepEqual(keysOf(layout.target, '/layout/nav/').sort(), [
      'activeRadius',
      'activeStyle',
      'radius',
    ]);
    assert.deepEqual(keysOf(layout.target, '/layout/list/').sort(), ['imageRatio', 'padding', 'radius']);
    assert.ok(names(layout.target).includes('Navigation shape'));
    assert.ok(names(layout.target).includes('List defaults'));
    assert.match(layout.target.textContent, /Navigation text is in Theme › Typography\./);
    const underline = [
      ...layout.target.querySelectorAll(`[data-edit="${THEME}#/layout/nav/activeStyle"] [role="radio"]`),
    ].find((b) => b.textContent.trim() === 'Underline');
    underline.click();
    flushSync();
    assert.equal(layout.live.get(THEME, '/layout/nav/activeStyle'), 'underline');
    type(layout.target.querySelector(`[data-edit="${THEME}#/layout/list/padding"] input`), '16');
    assert.equal(layout.live.get(THEME, '/layout/list/padding'), 16);
    layout.close();
  } finally {
    await cleanup();
    if (made) await rm(virtualConfig, { recursive: true, force: true });
  }
});
