// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/overlay.js
// #67: a short Auto widget dragged in its middle moved nothing and resized instead, because the
// 8px top and bottom resize strips (inside the widget) covered most of a one-line text. In a real
// browser: which resize strip a press lands on, down the middle of a short widget.
/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserFile, sharedBrowser } from './helpers/browser-server.mjs';

// the overlay's own stylesheet, as overlay.js puts it in its shadow root
const style = readFileSync(new URL('../src/editor/overlay.js', import.meta.url), 'utf8').match(
  /const STYLE = `([\s\S]*?)`;\n/,
)[1];
const dots = '<i class="dot" data-dot="top"></i><i class="dot" data-dot="bottom"></i>';
const handles = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const page = (w, h) =>
  `<!doctype html><style>${style}\nbody{margin:0}</style><div class="layer" style="position:relative;width:600px;height:400px"><div class="box sel is-auto" style="position:absolute;left:100px;top:100px;width:${w}px;height:${h}px"><i class="edge" data-h="w"></i><i class="edge" data-h="e"></i><i class="edge" data-h="n"></i><i class="edge" data-h="s"></i>${handles.map((x) => `<i class="handle" data-h="${x}"></i>`).join('')}${dots}</div></div>`;

/** The resize strip ('n', 's', 'e', 'w'...) under each pixel along a line, '' for none (a move). */
async function strips(p, w, h, axis) {
  await p.setContent(page(w, h));
  return p.evaluate((axis) => {
    const b = document.querySelector('.sel').getBoundingClientRect();
    const out = [];
    const n = axis === 'y' ? b.height : b.width;
    for (let i = 0; i < n; i++) {
      const x = axis === 'y' ? b.left + b.width / 2 : b.left + i + 0.5;
      const y = axis === 'y' ? b.top + i + 0.5 : b.top + b.height / 2;
      const hit = document.elementFromPoint(x, y);
      out.push(hit?.closest?.('.edge, .handle')?.dataset.h ?? '');
    }
    return out;
  }, axis);
}

await browserFile();

test(
  'a 24px-tall Auto widget: its middle moves it, its bottom edge still resizes',
  { timeout: 60000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext();
    try {
      const p = await context.newPage();
      const col = await strips(p, 200, 24, 'y');
      assert.equal(col.length, 24);
      // its middle (and its lower third, from 16px) is no resize strip: a press there moves it
      assert.equal(col[12], '');
      assert.deepEqual(col.slice(8, 16), Array(8).fill(''));
      // the bottom edge itself still resizes
      assert.equal(col.at(-1), 's');

      // a narrow widget: across its middle, the left and right strips leave the middle to move it
      const row = await strips(p, 20, 100, 'x');
      assert.equal(row.length, 20);
      assert.deepEqual(row.slice(6, 13), Array(7).fill(''));
      assert.equal(row[0], 'w');
      assert.equal(row.at(-1), 'e');
    } finally {
      await context.close();
    }
  },
);
