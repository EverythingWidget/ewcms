// One small window: Modal.svelte is the <dialog class="modal__box"> with its title and its
// buttons' footer. Add page and Make synced use it; no component writes that markup again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(`src/editor/svelte/${f}`, 'utf8');

test('Add page and Make synced are the Modal block', () => {
  for (const f of ['AddPageModal.svelte', 'MakeSyncedModal.svelte']) {
    const s = read(f);
    assert.match(s, /import Modal from '\.\/Modal\.svelte'/, `${f}: imports Modal`);
    assert.doesNotMatch(s, /<dialog\b/, `${f}: its own <dialog>`);
    assert.doesNotMatch(s, /class="modal__actions"/, `${f}: its own actions footer`);
  }
  assert.match(read('Modal.svelte'), /<dialog\s+class=\{\['modal__box'/);
});
