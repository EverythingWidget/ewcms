// #168: a new site from the scaffold gets its language folder, content/en/ (#159 relies on it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scaffoldSite } from '../src/cli/scaffold.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

test('the scaffold on an empty folder makes content/en/ with its pages', () => {
  const root = tempDir('scaffold-lang-');
  const made = scaffoldSite(root, { pin: { ref: 'v0', exact: false } });
  assert.ok(fs.statSync(path.join(root, 'content/en')).isDirectory());
  assert.ok(fs.readdirSync(path.join(root, 'content/en/pages')).some((f) => f.endsWith('.json')));
  assert.ok(made.includes('content/en/strings.json'));
});
