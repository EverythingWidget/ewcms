import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContentOf } from '../../src/cli/cli.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const SITE_A = fileURLToPath(new URL('../fixtures/site-a', import.meta.url));
const ABOUT = 'content/en/pages/pag-lyos.json';

function copy() {
  const root = tempDir('check-images-');
  fs.cpSync(SITE_A, root, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, '.generated/media.json'), 'utf8'));
  for (const rel of Object.keys(manifest)) {
    fs.mkdirSync(path.dirname(path.join(root, 'media', rel)), { recursive: true });
    fs.writeFileSync(path.join(root, 'media', rel), '');
  }
  const edit = (file, change) => {
    const p = path.join(root, file);
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    change(d);
    fs.writeFileSync(p, JSON.stringify(d, null, 2));
  };
  const aboutSrc = (src) => edit(ABOUT, (d) => (d.sections[0].widgets[0].src = src));
  return { root, edit, aboutSrc };
}

const problemsOf = async (root) => (await checkContentOf(root)).join('\n');

test('the unchanged site passes the check', async () => {
  assert.deepEqual(await checkContentOf(copy().root), []);
});

test('a photo in media/ that is not in the list yet passes, without running ewcms images', async () => {
  const s = copy();
  fs.writeFileSync(path.join(s.root, 'media/about/new-photo.jpg'), '');
  s.aboutSrc('about/new-photo.jpg');
  assert.deepEqual(await checkContentOf(s.root), []);
});

test('a photo deleted from media/ after the list was made fails the check', async () => {
  const s = copy();
  fs.rmSync(path.join(s.root, 'media/about/x100v.jpg'));
  assert.match(await problemsOf(s.root), /image "about\/x100v\.jpg" is not in media\//);
});

test('a source item photo deleted from media/ fails the check', async () => {
  const s = copy();
  fs.rmSync(path.join(s.root, 'media/projects/film-scanner.jpg'));
  assert.match(await problemsOf(s.root), /image "projects\/film-scanner\.jpg" is not in media\//);
});

test('an image widget src "media/a.jpg" fails with the "inside media/" hint; "a.jpg" passes', async () => {
  const s = copy();
  s.aboutSrc('media/about/x100v.jpg');
  const problems = await checkContentOf(s.root);
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(
    problems[0],
    /widget 1 \(Image\): image "media\/about\/x100v\.jpg": write the path inside media\/ \(about\/x100v\.jpg\)/,
  );
  s.aboutSrc('about/x100v.jpg');
  assert.deepEqual(await checkContentOf(s.root), []);
});

test('a source item image "media/a.jpg" fails with the "inside media/" hint', async () => {
  const s = copy();
  s.edit(
    'content/en/sources/projects.json',
    (d) => (d.items[2].image = 'media/projects/film-scanner.jpg'),
  );
  assert.match(
    await problemsOf(s.root),
    /item 3 \(Film Scan Rig\): "Photo" "media\/projects\/film-scanner\.jpg": write the path inside media\/ \(projects\/film-scanner\.jpg\)/,
  );
});

test('an https URL and an R2 key pass as image values', async () => {
  const s = copy();
  s.edit('content/images.json', (d) => {
    d.images['photos/r2-one-3f9a0c1b2d.webp'] = {
      alt: 'An uploaded photo',
      srcset: [{ key: 'photos/r2-one-3f9a0c1b2d-1600.webp', w: 1600 }],
    };
  });
  s.edit('content/site.json', (d) => (d.mediaUrl = 'https://images.example.com'));
  s.aboutSrc('https://example.com/a.jpg');
  assert.deepEqual(await checkContentOf(s.root), []);
  s.aboutSrc('photos/r2-one-3f9a0c1b2d.webp');
  assert.deepEqual(await checkContentOf(s.root), []);
});

test('an image widget pointing at a missing file fails', async () => {
  const s = copy();
  s.aboutSrc('about/nowhere.jpg');
  assert.match(
    await problemsOf(s.root),
    /widget 1 \(Image\): image "about\/nowhere\.jpg" is not in media\//,
  );
});

test('decorative: true in images.json allows alt: "" with no [alt] warning (#293)', async () => {
  const { checkContent } = await import('../../src/render/check/validate.js');
  const { img, altOf } = await import('../../src/render/helpers.js');

  assert.deepEqual(
    checkContent('images.json', {
      version: 1,
      images: { 'decor/flourish.png': { alt: '', decorative: true } },
    }),
    [],
  );
  assert.match(
    checkContent('images.json', {
      version: 1,
      images: { 'decor/flourish.png': { alt: '', decorative: 'yes' } },
    }).join('\n'),
    /"decorative" must be a boolean/,
  );

  const warned = [];
  const origWarn = console.warn;
  console.warn = (...args) => warned.push(args.join(' '));
  try {
    const ctx = {
      site: {},
      images: {
        'decor/flourish-293.png': { alt: '', decorative: true },
        'decor/missing-alt-293.png': { alt: '' },
      },
      media: {
        'decor/flourish-293.png': { src: '/media/decor/flourish-293.png', srcset: [], width: 100, height: 100 },
      },
    };
    assert.equal(altOf(ctx, 'decor/flourish-293.png'), '');
    assert.match(img(ctx, 'decor/flourish-293.png'), /alt=""/);
    assert.ok(
      !warned.some((w) => w.includes('decor/flourish-293.png')),
      warned.join('\n'),
    );

    assert.equal(altOf(ctx, 'decor/missing-alt-293.png'), '');
    assert.ok(
      warned.some((w) => w.includes('[alt]') && w.includes('decor/missing-alt-293.png')),
      warned.join('\n'),
    );
  } finally {
    console.warn = origWarn;
  }

  const s = copy();
  s.edit('content/images.json', (d) => {
    d.images['about/x100v.jpg'] = { alt: '', decorative: true };
  });
  assert.deepEqual(await checkContentOf(s.root), []);
});

test('an SVG in media/ passes ewcms check and renders an <img> pointing to the copied SVG without srcset or sizes', async () => {
  const { parseHTML } = await import('linkedom');
  const { buildImages } = await import('../../src/cli/images.mjs');
  const { loadContent } = await import('../../src/cli/content.mjs');
  const { buildRoutes } = await import('../../src/render/content/routes.js');
  const { renderRoute } = await import('../../src/render/render.js');

  const s = copy();
  const sizedSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60"><rect width="200" height="60"/></svg>';
  const bareSvg = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="5"/></svg>';
  fs.mkdirSync(path.join(s.root, 'media/logos'), { recursive: true });
  fs.writeFileSync(path.join(s.root, 'media/logos/zorgkaart.svg'), sizedSvg);
  fs.writeFileSync(path.join(s.root, 'media/logos/bare.svg'), bareSvg);

  s.aboutSrc('logos/zorgkaart.svg');
  assert.deepEqual(await checkContentOf(s.root), []);

  const prevManifest = JSON.parse(fs.readFileSync(path.join(s.root, '.generated/media.json'), 'utf8'));
  const svgRoot = tempDir('svg-build-');
  fs.mkdirSync(path.join(svgRoot, 'media/logos'), { recursive: true });
  fs.writeFileSync(path.join(svgRoot, 'media/logos/zorgkaart.svg'), sizedSvg);
  fs.writeFileSync(path.join(svgRoot, 'media/logos/bare.svg'), bareSvg);
  await buildImages(svgRoot);
  const svgManifest = JSON.parse(fs.readFileSync(path.join(svgRoot, '.generated/media.json'), 'utf8'));
  fs.writeFileSync(
    path.join(s.root, '.generated/media.json'),
    JSON.stringify({ ...prevManifest, ...svgManifest }, null, 2),
  );

  const content = loadContent(s.root);
  const { routes } = buildRoutes(content);
  const aboutRoute = routes.find((r) => r.pid === 'pag-lyos');
  const doc = parseHTML(`<!doctype html><html><body>${renderRoute(aboutRoute, { ...content, routes }).body}</body></html>`).document;
  const el = doc.querySelector('img[src="/media/logos/zorgkaart.svg"]');
  assert.ok(el);
  assert.equal(el.getAttribute('srcset'), null);
  assert.equal(el.getAttribute('sizes'), null);
  assert.equal(el.getAttribute('width'), '200');
  assert.equal(el.getAttribute('height'), '60');

  s.aboutSrc('logos/bare.svg');
  const bareContent = loadContent(s.root);
  const bareRoutes = buildRoutes(bareContent).routes;
  const bareDoc = parseHTML(
    `<!doctype html><html><body>${renderRoute(bareRoutes.find((r) => r.pid === 'pag-lyos'), { ...bareContent, routes: bareRoutes }).body}</body></html>`,
  ).document;
  const bareEl = bareDoc.querySelector('img[src="/media/logos/bare.svg"]');
  assert.ok(bareEl);
  assert.equal(bareEl.getAttribute('srcset'), null);
  assert.equal(bareEl.getAttribute('sizes'), null);
  assert.equal(bareEl.getAttribute('width'), null);
  assert.equal(bareEl.getAttribute('height'), null);

  s.aboutSrc('logos/missing.svg');
  assert.match(await problemsOf(s.root), /image "logos\/missing\.svg" is not in media\//);
});
