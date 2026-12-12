// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/svelte/widgets/WidgetToolbar.svelte
// #59 (F10): the floating toolbar of a selected widget sat over the next widget and blocked
// clicks and drags on it until you clicked empty space. In a real browser, with the toolbar's
// own compiled stylesheet: what a press lands on in the bar's padding, and on its controls.
/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { compile, preprocess } from 'svelte/compiler';
import * as sass from 'sass';
import { browserFile, sharedBrowser } from './helpers/browser-server.mjs';

// the toolbar's stylesheet as the dev server builds it (SCSS preprocessed, Svelte scoping)
async function toolbarCss() {
  const filename = resolve('src/editor/svelte/widgets/WidgetToolbar.svelte');
  const scss = {
    style: ({ content, attributes, filename }) =>
      attributes.lang === 'scss'
        ? { code: sass.compileString(content, { url: pathToFileURL(filename) }).css }
        : undefined,
  };
  const { code } = await preprocess(await readFile(filename, 'utf8'), scss, { filename });
  return compile(code, { filename, generate: 'client', css: 'external' }).css.code;
}

// a widget underneath (z 0), the toolbar over its top part (z 1): a bar with a 6px padding
// around a button (another component, so no scope class), a divider span and the size label
const page = (css, scope) => `<!doctype html><style>${css}
body{margin:0}
#under{position:absolute;left:0;top:0;width:400px;height:200px;background:#ddd}
.widget-toolbar{position:absolute;left:20px;top:20px;z-index:1}
.widget-toolbar__bar{padding:6px;height:40px}
</style>
<div id="under"></div>
<div class="widget-toolbar ${scope}">
  <div class="widget-toolbar__bar ${scope}" role="toolbar">
    <button id="btn">Edit text</button>
    <span class="widget-toolbar__div ${scope}" id="div"></span>
    <span class="widget-toolbar__size ${scope}" id="size">12 × 1</span>
  </div>
</div>`;

await browserFile();

test(
  'the floating toolbar lets a press on its background through to the widget under it, its controls still take it',
  { timeout: 60000 },
  async () => {
    const css = await toolbarCss();
    const scope = css.match(/\.(svelte-\w+)/)?.[1] ?? '';
    const browser = await sharedBrowser();
    const context = await browser.newContext();
    try {
      const p = await context.newPage();
      await p.setContent(page(css, scope));
      const hits = await p.evaluate(() => {
        const at = (x, y) => {
          const el = document.elementFromPoint(x, y);
          return el?.id || el?.className?.baseVal || el?.className || '';
        };
        const bar = document.querySelector('.widget-toolbar__bar').getBoundingClientRect();
        const c = (sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return at(r.left + r.width / 2, r.top + r.height / 2);
        };
        return {
          padding: at(bar.left + 3, bar.top + 3),
          btn: c('#btn'),
        };
      });
      assert.equal(hits.padding, 'under', 'the bar background lets the press through');
      assert.equal(hits.btn, 'btn', "the bar's button still takes the press");
    } finally {
      await context.close();
    }
  },
);
