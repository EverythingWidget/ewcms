import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, mountInspector } from '../helpers/toolbar-mount.mjs';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { contentSettings } from '../../src/editor/svelte/fields/content-groups.js';

after(cleanup);

const PAGE = '/about/';
const tick = () => new Promise((r) => setTimeout(r, 5));
const settle = async (m) => {
  m.flushSync();
  await tick();
  m.flushSync();
};
const labels = (m) =>
  [...m.target.querySelectorAll('input[aria-label]')].map((el) => el.getAttribute('aria-label'));

test('a widget schema keeps what the field loop needs: property type, list item and image, setting rows', () => {
  let fieldsSeen = 0;
  let listsSeen = 0;
  let settingsSeen = 0;
  for (const [type, def] of Object.entries(WIDGET_TYPES)) {
    const widget = { id: 'wdg-cccc', type };
    for (const s of def.settings || []) if (s.list) widget[s.key] = [{}];
    const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], 'pages/pag-home.json');
    const all = (schema.tabs.find((t) => t.id === 'content')?.fields || []).flatMap((f) =>
      f.list ? [f, ...f.items.flat()] : [f],
    );
    for (const f of all) {
      if (f.list) {
        listsSeen++;
        assert.ok('item' in f && 'image' in f, type + ': a list keeps its item and image');
      } else if (f.pointer?.startsWith('/config/')) settingsSeen++;
      else if (f.info || f.action || f.type === 'form' || f.type === 'hint' || !f.pointer) continue;
      else if (!f.pointer.startsWith('/config/')) {
        fieldsSeen++;
        assert.ok(
          'propertyType' in f && 'textual' in f,
          type + ' ' + f.pointer + ': its property type is kept',
        );
      }
    }
    assert.equal(
      all.filter((f) => f.pointer?.startsWith('/config/')).length,
      contentSettings(def.config).length,
      type + ': each content setting is a setting row',
    );
  }
  assert.ok(fieldsSeen && listsSeen && settingsSeen, 'fields, lists and settings were all checked');
});

test('the widget form draws only its open tab, and the open form path follows the tab', async () => {
  const m = await mountInspector({ path: PAGE, id: 'wdg-ab4e' });
  m.ui.form = 'wdg-ab4e/content';
  await settle(m);
  assert.equal(m.ui.form, 'wdg-ab4e/content', 'the default tab is in the path');
  assert.ok(!labels(m).includes('Width'), 'Layout is not drawn while Content is open');
  const content = labels(m);

  const tabs = [...m.target.querySelectorAll('[role="tab"]')];
  assert.deepEqual(
    tabs.map((t) => t.textContent.trim()),
    ['Content', 'Layout'],
  );
  tabs[1].click();
  await settle(m);
  assert.equal(m.ui.form, 'wdg-ab4e/layout');
  assert.ok(labels(m).includes('Width'), 'Layout shows its Width field');
  assert.ok(
    content.every((l) => !labels(m).includes(l) || l === 'Width'),
    'Content is gone',
  );
  assert.equal(m.target.querySelectorAll('[inert]').length, 0, 'no hidden pane is kept');
  m.target.remove();
});
