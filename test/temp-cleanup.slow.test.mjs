// covers: test/helpers/, scripts/test-layout.mjs, scripts/load-ui.mjs, test/keys.test.mjs, test/selection.test.mjs, test/redirects.test.mjs, test/pages.test.mjs, test/content.test.mjs
// Tests clean up their temp folders: a run of test files that make temp folders (sites, git
// repos, compiled editor modules) leaves nothing behind in the temp folder it ran with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// The nested run has a TMPDIR of its own, so test files running beside this one in the full suite
// cannot add folders to what is checked. Slow under a full run (it starts a second bun test run),
// hence the explicit time limit.
test(
  'a run of test files that make temp folders leaves none behind in its TMPDIR',
  { timeout: 180000 },
  () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-temp-cleanup-'));
    try {
      const files = [
        'test/keys.test.mjs', // compiled keys.mjs in a temp folder
        'test/selection.test.mjs', // scripts/load-ui.mjs: compiled ui.svelte.js
        'test/publish-site.slow.test.mjs', // git repos
        'test/redirects.test.mjs',
        'test/pages.test.mjs',
        'test/content.test.mjs',
        'test/cli.slow.test.mjs',
      ];
      const r = spawnSync('bun', ['test', '--parallel', ...files], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp },
      });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.deepEqual(fs.readdirSync(tmp), []);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  },
);
