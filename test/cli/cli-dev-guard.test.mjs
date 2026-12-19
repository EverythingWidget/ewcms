import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dev, mayScaffold } from '../../src/cli/cli.mjs';

const emptyDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-dev-guard-'));

test('non-interactive ewcms dev outside a site refuses and writes nothing', async () => {
  const dir = emptyDir();
  await assert.rejects(dev(dir, { interactive: false }), /no ewcms site in .*--yes/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

for (const answer of ['n', '', 'no', undefined]) {
  test('interactive answer ' + JSON.stringify(answer) + ' refuses and writes nothing', async () => {
    const dir = emptyDir();
    let asked = '';
    const result = await dev(dir, { interactive: true, ask: async (q) => ((asked = q), answer) });
    assert.equal(result, null);
    assert.match(asked, /Create a new site here\? \[y\/N\]/);
    assert.deepEqual(fs.readdirSync(dir), []);
  });
}

for (const answer of ['y', 'yes', ' Y ']) {
  test('interactive answer ' + JSON.stringify(answer) + ' allows creating a site', async () => {
    assert.equal(await mayScaffold(emptyDir(), { interactive: true, ask: async () => answer }), true);
  });
}

test('--yes allows creating a site without asking, even non-interactively', async () => {
  const ask = async () => assert.fail('must not ask');
  assert.equal(await mayScaffold(emptyDir(), { yes: true, interactive: false, ask }), true);
});
