import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { save } from '../../src/editor/server/local-data-layer.mjs';
import { SITE_A } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

test('editor save rejects an invalid widget inside a source item section', () => {
  const root = tempDir('source-section-save-');
  fs.cpSync(path.join(SITE_A, 'content'), path.join(root, 'content'), { recursive: true });
  const schemaFile = path.join(root, 'content/en/sources/people.schema.json');
  const sourceFile = path.join(root, 'content/en/sources/people.json');
  const schema = JSON.parse(fs.readFileSync(schemaFile, 'utf8'));
  schema.properties.push({ key: 'article', label: 'Artikel', type: 'section' });
  fs.writeFileSync(schemaFile, JSON.stringify(schema, null, 2));
  const data = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
  data.items[0].article = {
    id: 'sec-post',
    widgets: [{ id: 'wdg-bad1' }],
  };
  const before = fs.readFileSync(sourceFile, 'utf8');
  const r = save(root, { 'sources/people.json': data });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /needs a "type"/);
  assert.equal(fs.readFileSync(sourceFile, 'utf8'), before);
});
