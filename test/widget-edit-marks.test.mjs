// What the preview marks as editable: a Button's label is marked (data-edit) so the preview shows
// it as it is typed, but is not edited inline (its settings popup only); a Text widget's body is
// edited right in the preview (data-edit-inline); an Image's caption is not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { editorRender } from './helpers/editor-render.mjs';
import { SITE_A } from './fixtures/index.mjs';

const F = 'pages/pag-boha.json';

function shown(widgets) {
  const data = { version: 1, kind: 'page', id: 'pag-tmrk', sections: [{ id: 'sec-mark', widgets }] };
  const r = editorRender(SITE_A, { path: '/', file: F, data, ids: ['sec-mark'] });
  assert.equal(r.error, undefined, r.error);
  return parseHTML(`<body>${r.html['sec-mark']}</body>`).document;
}

test('the button label is marked for the preview, not inline (its popup only)', () => {
  const doc = shown([{ id: 'wdg-bttn', type: 'button', label: 'Go', config: { link: { href: '/about/' } } }]);
  const label = doc.querySelector('[data-edit$="/label"]');
  assert.ok(label, 'the label is marked for the preview');
  assert.equal(label.hasAttribute('data-edit-inline'), false);
  assert.equal(doc.querySelector('[data-edit-inline]'), null);
});

test('the text widget stays editable in the preview (inline)', () => {
  const doc = shown([{ id: 'wdg-text', type: 'text', body: [{ style: 'paragraph', text: [{ t: 'Hello' }] }] }]);
  const body = doc.querySelector('[data-edit$="/body"]');
  assert.ok(body, 'the body is marked for the preview');
  assert.equal(body.hasAttribute('data-edit-inline'), true);
});

test("an image's caption is not marked for inline editing", () => {
  const doc = shown([{ id: 'wdg-imgg', type: 'image', src: '', caption: 'Hi' }]);
  const caption = [...doc.querySelectorAll('*')].find((el) => el.textContent === 'Hi' && !el.children.length);
  assert.ok(caption, 'the caption shows');
  assert.equal(caption.closest('[data-edit]'), null, 'no edit mark on the caption');
});
