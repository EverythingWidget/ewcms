// Tests clean up their temp folders: a run of test files that make temp folders (sites, git
// repos, compiled editor modules) leaves no new folder in os.tmpdir().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('a run of test files that make temp folders leaves none behind in os.tmpdir()', () => {
  const before = new Set(fs.readdirSync(os.tmpdir()));
  const files = [
    'test/keys.test.mjs', // compiled keys.mjs in a temp folder
    'test/selection.test.mjs', // scripts/load-ui.mjs: compiled ui.svelte.js
    'test/publish-site.test.mjs', // git repos
    'test/redirects.test.mjs',
    'test/pages.test.mjs',
    'test/content.test.mjs',
    'test/cli.test.mjs',
  ];
  const r = spawnSync('bun', ['test', '--parallel', ...files], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // only folders with a prefix a test uses (tempDir('<prefix>')), so other programs' temp files
  // made meanwhile do not count
  const prefixes = new Set();
  for (const dir of ['test', 'scripts'])
    for (const name of fs.readdirSync(path.join(root, dir)))
      if (name.endsWith('.mjs'))
        for (const m of fs
          .readFileSync(path.join(root, dir, name), 'utf8')
          .matchAll(/tempDir\('([^']+)'\)/g))
          prefixes.add(m[1]);
  assert.ok(prefixes.size > 10, 'the prefixes are found');
  const added = fs
    .readdirSync(os.tmpdir())
    .filter((n) => !before.has(n) && [...prefixes].some((p) => n.startsWith(p)));
  assert.deepEqual(added, []);
});
