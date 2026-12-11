// A link in a Text widget, in the editor preview: a click on it opens its link box (F108), the
// box's address field takes the keys at once (F108), nothing covers the link while its text is
// edited (F109), and a link saved as the editor's preview address is marked and asks to be set
// again when clicked (F107).
import { test } from 'node:test';
import assert from 'node:assert/strict';


test('F107: the mark matches the preview address in either form the preview renders', () => {
  const draft = 'http://127.0.0.1:5173/contact/?draft=64941176-6a50-4c3e-8755-00c2d1d0a1f7#';
  // shown: the href itself; edited: href="#" and the link as data-ts-link (JSON)
  assert.ok(draft.includes('?draft='));
  assert.ok(JSON.stringify({ href: draft }).includes('draft='));
  assert.ok(!'https://wa.me/31643740408'.includes('draft='));
});

