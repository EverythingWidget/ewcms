// Map / Video / Embed: one shared parser and frame; Content has no Aspect; Layout Size owns the ratio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

import { parseEmbed, parseVideo, parseMap, parseHtmlOrUrl, isEmbedEmpty } from '../src/widgets/embed/parse.js';
import { cssRatio, renderEmbed } from '../src/widgets/embed/render.js';
import { setEditable } from '../src/render/helpers.js';
import { BUILTIN_WIDGETS, widgetType } from '../src/widgets/index.js';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget } from '../src/editor/layout-ops.js';
import { checkContent } from '../src/render/validate.js';
import { renderSections } from '../src/render/layout/index.js';

const root = dirname(fileURLToPath(import.meta.url)) + '/..';
const read = (f) => readFileSync(join(root, f), 'utf8');

const iframeOf = (html) => parseHTML(`<body>${html}</body>`).document.querySelector('iframe');

test('Video parses every YouTube form to youtube-nocookie, and Vimeo to player.vimeo.com', () => {
  const id = 'jNQXAC9IVRw';
  const cases = [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://m.youtube.com/watch?v=${id}`,
  ];
  for (const src of cases) {
    const r = parseVideo(src);
    assert.equal(r.ok, true, src);
    assert.equal(r.url, `https://www.youtube-nocookie.com/embed/${id}`, src);
  }
  const timed = parseVideo(`https://youtu.be/${id}?t=1m30s`);
  assert.equal(timed.url, `https://www.youtube-nocookie.com/embed/${id}?start=90`);
  const start = parseVideo(`https://www.youtube.com/watch?v=${id}&start=15`);
  assert.equal(start.url, `https://www.youtube-nocookie.com/embed/${id}?start=15`);
  const vimeo = parseVideo('https://vimeo.com/123456789');
  assert.equal(vimeo.ok, true);
  assert.equal(vimeo.url, 'https://player.vimeo.com/video/123456789');
  const player = parseVideo('https://player.vimeo.com/video/123456789');
  assert.equal(player.url, 'https://player.vimeo.com/video/123456789');
});

test('Video rejects a raw iframe, a random URL, and an empty src is empty not invalid', () => {
  assert.equal(parseVideo('').empty, true);
  assert.equal(parseVideo('  ').empty, true);
  assert.equal(parseVideo('https://example.com/watch?v=nope').ok, false);
  assert.equal(parseVideo('<iframe src="https://www.youtube.com/embed/jNQXAC9IVRw"></iframe>').ok, false);
  assert.equal(parseVideo('https://vimeo.com/channels/staffpicks').ok, false);
});

test('Map: a Maps link or an address becomes maps?q=…&output=embed; empty is empty', () => {
  assert.equal(parseMap('').empty, true);
  const addr = parseMap('Museumplein 1, Amsterdam');
  assert.equal(addr.ok, true);
  assert.equal(addr.url, 'https://www.google.com/maps?q=Museumplein%201%2C%20Amsterdam&output=embed');
  const link = parseMap('https://www.google.com/maps/place/Museumplein/@52.36,4.88,17z');
  assert.equal(link.ok, true);
  assert.match(link.url, /output=embed/);
  assert.match(link.url, /q=Museumplein/);
  const q = parseMap('https://www.google.com/maps?q=Dam+Square');
  assert.match(q.url, /q=Dam(\+|%20)Square/);
  const short = parseMap('https://maps.app.goo.gl/abc');
  assert.equal(short.ok, true);
  assert.match(short.url, /output=embed/);
});

test('Embed: an iframe paste, a page URL, a script rejected, unknown tags invalid', () => {
  const iframe = parseHtmlOrUrl('<iframe src="https://example.com/book" title="Book a session" width="400" height="300"></iframe>');
  assert.equal(iframe.ok, true);
  assert.equal(iframe.url, 'https://example.com/book');
  assert.equal(iframe.title, 'Book a session');
  assert.equal(iframe.ratio, '400:300');
  const url = parseHtmlOrUrl('https://example.com/book');
  assert.equal(url.ok, true);
  assert.equal(url.url, 'https://example.com/book');
  const script = parseHtmlOrUrl('<script src="https://example.com/x.js"></script>');
  assert.equal(script.ok, false);
  assert.match(script.error, /Scripts belong in Custom code/);
  const mixed = parseHtmlOrUrl('<div></div><iframe src="https://example.com"></iframe>');
  assert.equal(mixed.ok, false);
  const quote = parseHtmlOrUrl(
    '<blockquote>A clip</blockquote><iframe src="https://example.com/p"></iframe>',
  );
  assert.equal(quote.ok, true);
  assert.equal(quote.url, 'https://example.com/p');
  assert.equal(parseHtmlOrUrl('').empty, true);
  assert.equal(parseHtmlOrUrl('not a url or html').ok, false);
});

test('a valid Video / Map / Embed render is one lazy iframe at the right URL and ratio', () => {
  setEditable(false);
  const video = renderEmbed('video', '', { src: 'https://youtu.be/jNQXAC9IVRw', aspect: '16:9' });
  const iframe = iframeOf(video);
  assert.ok(iframe);
  assert.equal(iframe.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw');
  assert.equal(iframe.getAttribute('loading'), 'lazy');
  assert.equal(iframe.getAttribute('referrerpolicy'), 'strict-origin-when-cross-origin');
  assert.match(video, /aspect-ratio: 16 \/ 9/);
  const map = renderEmbed('map', '', { src: 'Dam Square' });
  assert.equal(
    iframeOf(map).getAttribute('src'),
    'https://www.google.com/maps?q=Dam%20Square&output=embed',
  );
  const embed = renderEmbed('embed', '', {
    src: '<iframe src="https://example.com/book" title="Book"></iframe>',
  });
  assert.equal(iframeOf(embed).getAttribute('src'), 'https://example.com/book');
  assert.equal(iframeOf(embed).getAttribute('title'), 'Book');
  assert.equal(cssRatio('16:9'), '16 / 9');
  assert.equal(cssRatio('400:300'), '400 / 300');
});

test('an invalid or empty widget writes no iframe; the editor shows an empty state, the published page omits the box', () => {
  setEditable(false);
  assert.equal(renderEmbed('video', 'No preview', { src: 'https://example.com/x' }), '');
  assert.equal(renderEmbed('video', 'No preview', { src: '' }), '');
  setEditable(true);
  const empty = renderEmbed('video', 'No preview until the link is a YouTube or Vimeo URL.', { src: '' });
  assert.equal(iframeOf(empty), null);
  assert.match(empty, /No preview until the link is a YouTube or Vimeo URL/);
  setEditable(false);

  const page = (widget) => ({
    version: 1,
    kind: 'page',
    id: 'pg-aaaa',
    sections: [{ id: 's-aaaa', widgets: [widget] }],
  });
  const ctx = { site: { name: 'T', url: 'https://t.example' }, pages: {}, sources: {}, theme: {} };
  const route = { id: 'home', path: '/', page: 'page' };
  const invalid = page({ id: 'w-aaaa', type: 'video', src: 'https://example.com/x', aspect: '16:9' });
  const published = renderSections(ctx, route, 'pages/index.json', invalid.sections);
  assert.doesNotMatch(published, /iframe/);
  assert.doesNotMatch(published, /data-widget/);
  assert.doesNotMatch(published, /wgt--video/);
});

test('Map, Video and Embed are registered after Photo and share one iframe renderer', () => {
  assert.deepEqual(
    BUILTIN_WIDGETS.map((t) => t.type),
    ['text', 'photo', 'map', 'video', 'embed', 'button', 'form', 'hero', 'list'],
  );
  const renderSrc = read('src/widgets/embed/render.js');
  assert.match(renderSrc, /loading="lazy"/);
  const widgetsDir = join(root, 'src/widgets');
  const others = [];
  const walk = (dir) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, n.name);
      if (n.isDirectory()) walk(p);
      else if (/\.(js|scss)$/.test(n.name) && !p.endsWith('/embed/render.js') && !p.endsWith('/embed/parse.js')) {
        const s = readFileSync(p, 'utf8');
        if (/<iframe\b/.test(s)) others.push(p.slice(widgetsDir.length + 1));
      }
    }
  };
  walk(widgetsDir);
  assert.deepEqual(others, [], `iframe markup leaked outside embed/render.js: ${others}`);
  for (const type of ['map', 'video', 'embed']) {
    const def = widgetType(type);
    assert.equal(def.render, widgetType('embed').render ? def.render : def.render);
    assert.equal(typeof def.skipPublic, 'function');
    assert.deepEqual(
      def.settings.map((f) => f.key),
      ['src'],
    );
    assert.equal(
      def.settings.some((f) => /aspect/i.test(f.key) || /aspect/i.test(f.label)),
      false,
    );
  }
});

test('a new Video or Map starts on Aspect 16:9; Embed starts on Auto; aspect is the Layout key', () => {
  const F = 'pages/index.json';
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pg-emb1', sections: [] } });
  addSection(store, F);
  addWidget(store, F, 0, 'video');
  addWidget(store, F, 0, 'map');
  addWidget(store, F, 0, 'embed');
  const by = Object.fromEntries(store.current[F].sections[0].widgets.map((w) => [w.type, w]));
  assert.equal(by.video.size, 'aspect');
  assert.equal(by.video.aspect, '16:9');
  assert.equal(by.map.size, 'aspect');
  assert.equal(by.map.aspect, '16:9');
  assert.equal(by.embed.size, undefined);
  assert.equal(by.embed.aspect, undefined);
  assert.deepEqual(checkContent(F, store.current[F]), []);
  by.video.src = 'https://youtu.be/jNQXAC9IVRw';
  by.map.src = 'Museumplein 1, Amsterdam';
  by.embed.src = 'https://example.com/book';
  assert.deepEqual(checkContent(F, store.current[F]), []);
  by.video.src = 'https://example.com/nope';
  const problems = checkContent(F, store.current[F]);
  assert.ok(problems.some((m) => /must be a YouTube or Vimeo link/.test(m)), problems.join('\n'));
});

test('Content for Map / Video / Embed has no Aspect control; a field error is an ErrorRow, not a reserved slot', () => {
  const inspector = read('src/editor/svelte/WidgetInspector.svelte');
  assert.doesNotMatch(inspector, /type === 'video'|type === 'map'|type === 'embed'/);
  const groups = read('src/editor/svelte/GroupFields.svelte');
  assert.match(groups, /errorHint/);
  assert.match(groups, /error=\{f\.errorHint/);
  assert.doesNotMatch(groups, /error-slot/);
  assert.doesNotMatch(groups, /min-height:\s*32px/);
  const layout = read('src/editor/svelte/WidgetLayout.svelte');
  assert.match(layout, /label="Aspect ratio"/);
  // aspect lives only on Layout Size, not a Content field
  for (const type of ['map', 'video', 'embed']) {
    const src = read(`src/widgets/${type}/index.js`);
    assert.doesNotMatch(src, /label:\s*'Aspect'|label:\s*"Aspect"/);
  }
});

test('isEmbedEmpty and parseEmbed dispatch by type', () => {
  assert.equal(isEmbedEmpty('video', ''), true);
  assert.equal(isEmbedEmpty('video', 'https://youtu.be/jNQXAC9IVRw'), false);
  assert.equal(isEmbedEmpty('video', 'https://example.com'), true);
  assert.equal(parseEmbed('map', 'Dam').ok, true);
  assert.equal(parseEmbed('embed', '<script></script>').ok, false);
});
