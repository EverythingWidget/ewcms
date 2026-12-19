import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WIDGET_TYPES, widgetType } from '../../src/widgets/index.js';
import { IMAGES, PRESET_FROM } from '../../src/render/content/files.js';
import { SETTING_TYPES, SOURCE_PROPERTY_TYPES } from '../../src/render/content/property-types.js';
import { checkContent } from '../../src/render/check/validate.js';
import { lay } from '../helpers/test-layout.mjs';


const page = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-ab12',
  sections: [{ id: 'sec-ab12', widgets: [lay({ id: 'wdg-ab12', ...widget })] }],
});

test('image: the widget type is "image" (label Image); "photo" is not a widget type', () => {
  assert.ok(widgetType('image'));
  assert.equal(widgetType('photo'), undefined);
  assert.ok(!Object.keys(WIDGET_TYPES).some((t) => /photo/i.test(t)));
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ type: 'image', src: 'a.jpg' })), []);
  assert.equal(widgetType('image').label, 'Image');
  assert.match(
    checkContent('pages/pag-xpage.json', page({ type: 'image', src: 5 })).join('\n'),
    /\(Image\): "src" must be a string/,
  );
});

test('image: the library file, presets and property types say image', () => {
  assert.equal(IMAGES, 'images.json');
  assert.ok(PRESET_FROM.includes('preset:image'));
  assert.ok(!PRESET_FROM.includes('preset:photo'));
  assert.ok(SETTING_TYPES.includes('image'));
  assert.ok(![...SETTING_TYPES, ...SOURCE_PROPERTY_TYPES].some((t) => /photo/.test(t)));
  const lib = JSON.parse(readFileSync('default-site/content/images.json', 'utf8'));
  assert.ok(lib.images && !('photos' in lib));
});
