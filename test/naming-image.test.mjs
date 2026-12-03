// #19: "image", not "photo": the widget type, the library file content/images.json, keys,
// property types, presets, UI labels and code names. Kept: R2 object keys ("photos/…", already
// in buckets and content) and site content words ("photography", alt texts, a site's labels).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { RETIRED_WIDGETS, WIDGET_TYPES, widgetType } from '../src/widgets/index.js';
import { IMAGES, PRESET_FROM } from '../src/render/files.js';
import { SETTING_TYPES, SOURCE_PROPERTY_TYPES } from '../src/render/property-types.js';
import { checkContentOf } from '../src/cli/cli.mjs';
import { checkContent } from '../src/render/validate.js';
import { lay } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';

const PHOTO_TYPE =
  'Photo ("photo") is gone: it is the image widget ("image") now. Rename "type" to "image".';
const HERO_PHOTOS = '"photos" is gone: it is "images" now. Rename "photos" to "images".';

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
  assert.equal(RETIRED_WIDGETS.photo, PHOTO_TYPE);
  assert.deepEqual(checkContent('pages/x/index.json', page({ type: 'image', src: 'a.jpg' })), []);
  assert.equal(widgetType('image').label, 'Image');
  // an unknown type is only warned about when it renders; the image's own checks apply
  assert.match(
    checkContent('pages/x/index.json', page({ type: 'image', src: 5 })).join('\n'),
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

test('ewcms check refuses a leftover "photo" widget and a Hero\'s "photos" key; a migrated site passes', async () => {
  assert.deepEqual(await checkContentOf(SITE_A), []);

  const photo = checkContent('pages/x/index.json', page({ type: 'photo', src: 'a.jpg' }));
  assert.equal(photo.length, 1);
  assert.equal(photo[0], `section 1, widget 1: ${PHOTO_TYPE}`);

  const hero = checkContent(
    'pages/x/index.json',
    page({ type: 'hero', title: 'Name', images: [], photos: [] }),
  );
  assert.ok(
    hero.some((m) => m === `section 1, widget 1 (Hero): ${HERO_PHOTOS}`),
    hero.join('\n'),
  );
  assert.deepEqual(
    checkContent('pages/x/index.json', page({ type: 'hero', title: 'Name', images: [] })),
    [],
  );

  const site = (edit) => {
    const root = mkdtempSync(join(tmpdir(), 'ewcms-photo-'));
    cpSync(join(SITE_A, 'content'), join(root, 'content'), { recursive: true });
    edit(root);
    return root;
  };

  const photoRoot = site((root) => {
    const file = join(root, 'content', 'en', 'pages', 'about', 'index.json');
    const about = JSON.parse(readFileSync(file, 'utf8'));
    about.sections[0].widgets[0].type = 'photo';
    writeFileSync(file, JSON.stringify(about, null, 2));
  });
  const photoProblems = await checkContentOf(photoRoot);
  assert.ok(
    photoProblems.some((p) => p.includes(PHOTO_TYPE)),
    photoProblems.join('\n'),
  );

  const heroRoot = site((root) => {
    const file = join(root, 'content', 'en', 'pages', 'index.json');
    const home = JSON.parse(readFileSync(file, 'utf8'));
    const w = home.sections[0].widgets[0];
    assert.equal(w.type, 'hero');
    w.photos = w.images;
    delete w.images;
    writeFileSync(file, JSON.stringify(home, null, 2));
  });
  const heroProblems = await checkContentOf(heroRoot);
  assert.ok(
    heroProblems.some((p) => p.includes(HERO_PHOTOS)),
    heroProblems.join('\n'),
  );
});

const allowed = (line) =>
  line.includes(PHOTO_TYPE) || line.includes(HERO_PHOTOS) || line.includes('widget.photos');

test('guard: no "photo" in the engine code, but R2 keys (photos/…), "photograph…", and the check messages', () => {
  const left = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(js|mjs|svelte|scss)$/.test(name))
        readFileSync(p, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            if (allowed(line)) return;
            const rest = line
              .replace(/https?:\/\/\S+/g, '')
              .replace(/photograph\w*/gi, '')
              .replace(/photos\/(?![\d$])/g, '');
            if (/photo/i.test(rest)) left.push(`${p}:${i + 1}: ${line.trim()}`);
          });
    }
  };
  walk('src');
  assert.deepEqual(left, []);
});
