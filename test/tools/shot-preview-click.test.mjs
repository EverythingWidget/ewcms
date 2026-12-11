// editor:shot's clicks inside the preview iframe (--preview-click / --preview-dblclick, #35).
import { afterAll, beforeAll, setDefaultTimeout, test } from 'bun:test';

setDefaultTimeout(120000);
import assert from 'node:assert/strict';
import { clickInPreview, openShot, waitReady } from '../../scripts/shot.mjs';
import { devServer } from '../helpers/dev-server.mjs';

let server;
let base;
beforeAll(async () => {
  server = await devServer(false);
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
});
afterAll(async () => {
  await server?.close();
});

test('editor:shot --preview-click selects a widget in the preview; --preview-dblclick opens its popup', async () => {
  const shot = await openShot({ width: 1440, height: 900 });
  try {
    const page = shot.page;
    await page.goto(`${base}/?edit`, { waitUntil: 'commit' });
    assert.equal((await waitReady(page)).state, 'ok');
    await page.click('[data-edit-toggle]'); // Edit mode: preview clicks select
    await waitReady(page);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    const widget = await frame.evaluate(
      () => globalThis.document.querySelector('[data-widget]').dataset.widget,
    );
    const selected = () =>
      frame.evaluate(() => {
        const box = globalThis.document
          .getElementById('__ed-layout')
          ?.shadowRoot?.querySelector('.box.sel');
        return !!box && !box.hidden;
      });
    const popups = () => page.locator('.settings-popup').count();

    await clickInPreview(page, widget);
    // the selection box is drawn a moment after the click
    await frame.waitForFunction(() => {
      const box = globalThis.document
        .getElementById('__ed-layout')
        ?.shadowRoot?.querySelector('.box.sel');
      return !!box && !box.hidden;
    });
    assert.equal(await selected(), true, 'the widget is selected in the preview');
    assert.equal(await popups(), 0, 'a single click does not open the popup');

    await clickInPreview(page, widget, { double: true });
    await page.locator('.settings-popup').first().waitFor();
    assert.equal(await popups(), 1, 'a double-click opens the widget popup');
  } finally {
    await shot.close();
  }
});
