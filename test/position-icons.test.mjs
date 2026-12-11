// Single-axis Position icons (bars) and the Button label edited in its popup only (inline: a Text only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the button label: marked for the preview (data-edit), not inline (its popup only)', () => {
  const src = read('src/widgets/button/index.js');
  assert.match(src, /widget\?\.ed\('label'\)/);
  assert.doesNotMatch(src, /inline: true/);
  assert.match(src, /key: 'label'/);
});

test('the text widget stays editable in the preview (inline)', () => {
  assert.match(
    read('src/widgets/text/index.js'),
    /widget\.ed\('body', 'rich', \{ inline: true \}\)/,
  );
});
