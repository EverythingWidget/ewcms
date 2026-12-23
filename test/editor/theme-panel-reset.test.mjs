import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cleanup, document as dom, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { THEME } from '../../src/render/content/files.js';

test('Theme › Typography: theme reset actions for nav, line styles, body, and buttons clear their overrides and keep labels/titles', async () => {
  const virtualConfig = fileURLToPath(
    new URL('../../node_modules/virtual:editor-config', import.meta.url),
  );
  let made = false;
  try {
    await mkdir(virtualConfig);
    made = true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  if (!fs.existsSync(path.join(virtualConfig, 'index.js'))) {
    await writeFile(
      path.join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    await writeFile(path.join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia ??= () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  try {
    const { Component, mount, unmount, flushSync } = await load('theme/ThemePanel.svelte');
    const { ui } = await loadModule('ui.svelte.js');
    const { createLive } = await loadModule('state/live.svelte.js');
    ui.themeElement = 'typography';
    const store = createStore();
    store.load({
      [THEME]: {
        version: 1,
        typography: {
          nav: { size: 15, letterSpacing: 0.08, weight: 600, case: 'lowercase' },
          title: {
            min: 30,
            max: 60,
            line: 1.15,
            letterSpacing: -0.02,
            weight: 700,
            case: 'uppercase',
          },
          body: { size: 17, line: 1.7, letterSpacing: 0.01, weight: 500 },
          buttons: { size: 14, letterSpacing: 0.1, weight: 600, case: 'none' },
        },
      },
    });
    const live = createLive(store);
    const target = dom.createElement('div');
    dom.body.append(target);
    const app = mount(Component, {
      target,
      props: { live, bridge: {}, actions: { showSpecimen() {} } },
    });
    flushSync();

    const cases = [
      ['nav', 'size', 'Use the theme’s'],
      ['nav', 'letterSpacing', 'Use the theme’s'],
      ['nav', 'weight', 'Use the theme’s'],
      ['nav', 'case', 'Use the theme’s'],
      ['title', 'min', /^Use the theme’s \(.+\)$/],
      ['title', 'max', /^Use the theme’s \(.+\)$/],
      ['title', 'line', /^Use the theme’s \(.+\)$/],
      ['title', 'letterSpacing', /^Use the theme’s \(.+\)$/],
      ['title', 'weight', 'Use the theme’s'],
      ['title', 'case', 'Use the theme’s'],
      ['body', 'size', 'Use the theme’s'],
      ['body', 'line', 'Use the theme’s'],
      ['body', 'letterSpacing', 'Use the theme’s'],
      ['body', 'weight', 'Use the theme’s'],
      ['buttons', 'size', 'Use the theme’s'],
      ['buttons', 'letterSpacing', 'Use the theme’s'],
      ['buttons', 'weight', 'Use the theme’s'],
      ['buttons', 'case', 'Use the theme’s'],
    ];

    const resetButtonOf = (group, key) => {
      const field = target.querySelector(`[data-edit="${THEME}#/typography/${group}/${key}"]`);
      assert.ok(field, `field ${group}/${key} exists`);
      const btn = field.querySelector('button[aria-label="Use the theme’s"]');
      assert.ok(btn, `reset button for ${group}/${key} exists`);
      return btn;
    };

    for (const [group, key, expectedTitle] of cases) {
      const btn = resetButtonOf(group, key);
      assert.equal(btn.getAttribute('tabindex'), '0');
      assert.equal(btn.getAttribute('aria-hidden'), null);
      if (expectedTitle instanceof RegExp) {
        assert.match(btn.getAttribute('title'), expectedTitle);
      } else {
        assert.equal(btn.getAttribute('title'), expectedTitle);
      }
      btn.click();
      flushSync();
      assert.equal(live.get(THEME, `/typography/${group}/${key}`), undefined);
      const field = target.querySelector(`[data-edit="${THEME}#/typography/${group}/${key}"]`);
      assert.equal(field.querySelector('button[aria-label="Use the theme’s"]'), null);
      const hiddenBtn = field.querySelector('button[aria-hidden="true"]');
      assert.ok(hiddenBtn, `hidden reset slot for ${group}/${key} exists`);
      assert.equal(hiddenBtn.getAttribute('tabindex'), '-1');
    }

    assert.equal(live.get(THEME, '/typography'), undefined);
    unmount(app);
    target.remove();
  } finally {
    await cleanup();
    if (made) await rm(virtualConfig, { recursive: true, force: true });
  }
});
