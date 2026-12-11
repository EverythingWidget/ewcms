// #90: one name for the thing, "dialog": no "modal" left in the editor, the kit or the docs.
// The browser's own <dialog> method showModal is not ours to rename.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('git grep -i modal finds nothing in src/, sandbox/ or docs/, apart from the browser method showModal', () => {
  const r = spawnSync('git', ['grep', '-niI', 'modal', '--', 'src/', 'sandbox/', 'docs/'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const left = r.stdout
    .split('\n')
    .filter(Boolean)
    .filter((line) => /modal/i.test(line.replace(/showModal/g, '')));
  assert.deepEqual(left, []);
});
