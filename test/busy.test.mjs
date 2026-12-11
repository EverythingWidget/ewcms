// #33: one busy state for images whose sizes are still being made (media.busy), the busy spinner
// over such an image in the preview, and the Media window's Delete disabled meanwhile.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { media, sizeLater } from '../src/editor/svelte/state/media.svelte.js';

test('an upload is busy from the upload until its sizes arrive', async () => {
  let done;
  const sizes = () => new Promise((r) => (done = r));
  const run = sizeLater('busy-test/a.webp', 'blob:upload-a', sizes);
  assert.equal(media.busy['busy-test/a.webp'], 'blob:upload-a');
  done({ media: { 'busy-test/a.webp': { src: '/media/busy-test/a-480.webp' } } });
  await run;
  assert.equal(media.busy['busy-test/a.webp'], undefined);
  assert.ok(media.manifest['busy-test/a.webp']);
});
