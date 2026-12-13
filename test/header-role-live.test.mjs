// #135: the header's role colors recolour the preview in place: a roleColorsName change in
// header.json doesn't reload it, and the header (and phone menu) swap their rc- class.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { applyHeaderRoleColors } from '../src/editor/theme-vars.js';
import { headerKey } from '../src/editor/lib/needs-reload.js';
import { HEADER } from '../src/render/files.js';

const files = (h) => ({ [HEADER]: h });

test('a header role colors change is not a reason to reload the preview', () => {
  const a = { header: [{ label: 'A' }], rows: 7 };
  assert.equal(headerKey(files({ ...a, roleColorsName: 'dark' })), headerKey(files(a)));
  assert.notEqual(headerKey(files({ ...a, header: [] })), headerKey(files(a)));
});

test('applyHeaderRoleColors: the header and phone menu swap their rc- class in place', () => {
  const { document } = parseHTML(
    '<header class="header rc-dark" data-header></header><div class="mmenu rc-dark" data-phone-menu></div>',
  );
  const header = document.querySelector('[data-header]');
  const menu = document.querySelector('[data-phone-menu]');
  applyHeaderRoleColors(document, { roleColorsName: 'lightest' });
  for (const el of [header, menu]) {
    assert.ok(el.classList.contains('rc-lightest'));
    assert.ok(!el.classList.contains('rc-dark'));
  }
  assert.ok(header.classList.contains('header') && menu.classList.contains('mmenu'));
  applyHeaderRoleColors(document, {});
  assert.ok(![...header.classList].some((c) => c.startsWith('rc-')), "unset: the site's");
  applyHeaderRoleColors(null, {});
});
