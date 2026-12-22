import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BUILTIN_WIDGETS } from '../../src/widgets/index.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const site = fileURLToPath(new URL('../../default-site/', import.meta.url));
const home = JSON.parse(readFileSync(`${site}content/en/pages/pag-home.json`, 'utf8'));

const NOT_SHOWCASED = new Set([]);

const showcased = new Set(home.sections.flatMap((s) => s.widgets.map((w) => w.type)));
const builtin = new Set(BUILTIN_WIDGETS.map((w) => w.type));

test('the default home page showcases every built-in widget', () => {
  const missing = [...builtin].filter((t) => !showcased.has(t) && !NOT_SHOWCASED.has(t));
  assert.deepEqual(missing, []);
});

test('the default home page shows only built-in widgets', () => {
  const unknown = [...showcased].filter((t) => !builtin.has(t));
  assert.deepEqual(unknown, []);
});

test('the default site passes ewcms check with no problems or warnings', () => {
  const run = spawnSync(process.execPath, ['src/cli/bin.mjs', 'check', '--root', site], {
    cwd: repo,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const lines = (run.stdout + run.stderr).split('\n').filter((l) => l.trim());
  assert.deepEqual(
    lines.filter((l) => !l.startsWith('✓')),
    [],
  );
});
