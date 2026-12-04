// Migration (#19): scripts/migrate-id-prefixes.mjs rewrites a site that still has the ids and
// photo names from before the three-letter prefixes (eeliyarasta pin 51d98ea).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ENGINE, 'scripts/migrate-id-prefixes.mjs');
const PIN = '51d98ea';

function extractPinFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-migrate-'));
  const tar = execFileSync('git', ['archive', PIN, 'test/fixtures/site-a'], { cwd: ENGINE });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  return path.join(dir, 'test/fixtures/site-a');
}

function run(root, extra = []) {
  return execFileSync(process.execPath, [SCRIPT, '--root', root, ...extra], {
    cwd: ENGINE,
    encoding: 'utf8',
  });
}

test('migrate-id-prefixes: an old-format fixture passes ewcms check after --write, and a second run changes nothing', () => {
  const site = extractPinFixture();
  const dry = run(site);
  assert.match(dry, /dry run/);
  assert.ok(fs.existsSync(path.join(site, 'content/photos.json')));

  run(site, ['--write']);
  assert.ok(fs.existsSync(path.join(site, 'content/images.json')));
  assert.equal(fs.existsSync(path.join(site, 'content/photos.json')), false);

  const check = execFileSync(process.execPath, [path.join(ENGINE, 'bin/ewcms.mjs'), 'check', '--root', site], {
    cwd: ENGINE,
    encoding: 'utf8',
  });
  assert.match(check, /✓ content/);

  const again = run(site, ['--write']);
  assert.match(again, /^0 changes written$/m);
});

test('migrate-id-prefixes: --exclude leaves that file and its template rename alone', () => {
  const site = extractPinFixture();
  const templates = path.join(site, 'content/templates');
  fs.mkdirSync(templates, { recursive: true });
  const old = path.join(templates, 't-abcd.json');
  fs.writeFileSync(
    old,
    JSON.stringify(
      {
        version: 1,
        kind: 'template',
        name: 'Old',
        sections: [{ id: 's-abcd', widgets: [{ id: 'w-abcd', type: 'photo' }] }],
      },
      null,
      2,
    ) + '\n',
  );
  run(site, ['--write', '--exclude', 'content/templates/t-abcd.json']);
  assert.ok(fs.existsSync(old));
  assert.equal(fs.existsSync(path.join(templates, 'tpl-abcd.json')), false);
  const text = fs.readFileSync(old, 'utf8');
  assert.match(text, /"s-abcd"/);
  assert.match(text, /"type": "photo"/);
});
