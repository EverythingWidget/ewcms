import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { engineBin } from '../../src/cli/locate.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

function engine(pkg, files = []) {
  const dir = tempDir('locate-');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
  for (const rel of files) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
  }
  return dir;
}

test('object bin.ewcms gives the absolute file', () => {
  const dir = engine({ name: 'ewcms', bin: { ewcms: './x/y.mjs' } }, ['x/y.mjs']);
  assert.equal(engineBin(dir), path.join(dir, 'x/y.mjs'));
});

test('string bin gives the absolute file', () => {
  const dir = engine({ name: 'ewcms', bin: './z.mjs' }, ['z.mjs']);
  assert.equal(engineBin(dir), path.join(dir, 'z.mjs'));
});

test('missing bin names the engine folder', () => {
  const dir = engine({ name: 'ewcms' });
  assert.throws(() => engineBin(dir), (err) => err.message.includes(dir));
});

test('missing bin file names the engine folder', () => {
  const dir = engine({ name: 'ewcms', bin: { ewcms: './gone.mjs' } });
  assert.throws(() => engineBin(dir), (err) => err.message.includes(dir));
});
