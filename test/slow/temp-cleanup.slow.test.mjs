// covers: test/helpers/, test/helpers/test-layout.mjs, test/helpers/load-ui.mjs, test/editor/keys.test.mjs, test/editor/selection.test.mjs, test/render/redirects.test.mjs, test/editor/pages.test.mjs, test/render/content.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

test(
  'a run of test files that make temp folders leaves none behind in its TMPDIR',
  { timeout: 180000 },
  () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-temp-cleanup-'));
    try {
      const files = [
        'test/editor/keys.test.mjs',
        'test/editor/selection.test.mjs',
        'test/slow/publish-site.slow.test.mjs',
        'test/render/redirects.test.mjs',
        'test/editor/pages.test.mjs',
        'test/render/content.test.mjs',
        'test/slow/cli.slow.test.mjs',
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
