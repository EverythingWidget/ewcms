// The Image caption is edited in the settings popup only; image picking stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { image } from '../src/widgets/image/index.js';


test('image popup has a Caption text field', () => {
  const f = image.settings.find((x) => x.key === 'caption');
  assert.ok(f);
  assert.match(f.label, /^Caption/);
  assert.equal(f.type, undefined);
});

