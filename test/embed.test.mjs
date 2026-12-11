// Map / Video / Embed: one shared parser and frame; Content has no Aspect; Layout Size owns the ratio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

import { parseEmbed, parseVideo, parseMap, parseHtmlOrUrl, isEmbedEmpty, EMBED_KEYS, ratioOf } from '../src/widgets/embed/parse.js';
import { cssRatio, renderEmbed } from '../src/widgets/embed/render.js';
import { commitDelay } from '../src/editor/lib/commit-delay.js';
import { setEditable } from '../src/render/helpers.js';
import { BUILTIN_WIDGETS, widgetType } from '../src/widgets/index.js';
import { createStore } from '../src/editor/store.js';
import { contentGroups } from '../src/editor/svelte/fields/content-groups.js';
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

test('Video rejects a random URL, and an empty value is empty not invalid', () => {
  assert.equal(parseVideo('').empty, true);
  assert.equal(parseVideo('  ').empty, true);
  assert.equal(parseVideo('https://example.com/watch?v=nope').ok, false);
  assert.equal(parseVideo('https://vimeo.com/channels/staffpicks').ok, false);
  assert.equal(parseVideo('https://vimeo.com/channels/staffpicks').code, 'channel');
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
  const video = renderEmbed('video', '', { url: 'https://youtu.be/jNQXAC9IVRw', aspect: '16:9' });
  const iframe = iframeOf(video);
  assert.ok(iframe);
  assert.equal(iframe.getAttribute('src'), 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw');
  assert.equal(iframe.getAttribute('loading'), 'lazy');
  assert.equal(iframe.getAttribute('referrerpolicy'), 'strict-origin-when-cross-origin');
  assert.match(video, /aspect-ratio: 16 \/ 9/);
  const map = renderEmbed('map', '', { address: 'Dam Square' });
  assert.equal(
    iframeOf(map).getAttribute('src'),
    'https://www.google.com/maps?q=Dam%20Square&output=embed',
  );
  const embed = renderEmbed('embed', '', {
    code: '<iframe src="https://example.com/book" title="Book"></iframe>',
  });
  assert.equal(iframeOf(embed).getAttribute('src'), 'https://example.com/book');
  assert.equal(iframeOf(embed).getAttribute('title'), 'Book');
  assert.equal(cssRatio('16:9'), '16 / 9');
  assert.equal(cssRatio('400:300'), '400 / 300');
});

test('an invalid or empty widget writes no iframe; the editor shows an empty state, the published page omits the box', () => {
  setEditable(false);
  assert.equal(renderEmbed('video', 'No preview', { url: 'https://example.com/x' }), '');
  assert.equal(renderEmbed('video', 'No preview', { url: '' }), '');
  setEditable(true);
  const empty = renderEmbed('video', 'No preview until this is a YouTube or Vimeo URL.', { url: '' });
  assert.equal(iframeOf(empty), null);
  assert.match(empty, /No preview until this is a YouTube or Vimeo URL/);
  setEditable(false);

  const page = (widget) => ({
    version: 1,
    kind: 'page',
    id: 'pag-aaaa',
    sections: [{ id: 'sec-aaaa', widgets: [widget] }],
  });
  const ctx = { site: { name: 'T', url: 'https://t.example' }, pages: {}, sources: {}, theme: {} };
  const route = { id: 'home', path: '/', page: 'page' };
  const invalid = page({ id: 'wdg-aaaa', type: 'video', url: 'https://example.com/x', aspect: '16:9' });
  const published = renderSections(ctx, route, 'pages/pag-home.json', invalid.sections);
  assert.doesNotMatch(published, /iframe/);
  assert.doesNotMatch(published, /data-widget/);
  assert.doesNotMatch(published, /wgt--video/);
});

test('Map, Video and Embed are registered after Image and share one iframe renderer', () => {
  assert.deepEqual(
    BUILTIN_WIDGETS.map((t) => t.type),
    ['text', 'image', 'map', 'video', 'embed', 'button', 'form', 'hero', 'list'],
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
    assert.equal(typeof def.render, 'function');
    assert.equal(typeof def.skipPublic, 'function');
    assert.equal(def.settings[0].key, EMBED_KEYS[type]);
    assert.equal(
      def.settings.some((f) => /aspect/i.test(f.key) || /aspect/i.test(f.label)),
      false,
    );
  }
});

test('a new Video or Map starts on Aspect 16:9; Embed starts on Auto; aspect is the Layout key', () => {
  const F = 'pages/pag-home.json';
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-emb1', sections: [] } });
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
  by.video.url = 'https://youtu.be/jNQXAC9IVRw';
  by.map.address = 'Museumplein 1, Amsterdam';
  by.embed.code = 'https://example.com/book';
  assert.deepEqual(checkContent(F, store.current[F]), []);
  by.video.url = 'https://example.com/nope';
  const problems = checkContent(F, store.current[F]);
  assert.ok(problems.some((m) => /must be a YouTube or Vimeo URL/.test(m)), problems.join('\n'));
});

test('Content for Map / Video / Embed has no Aspect control; a field error is an ErrorRow, not a reserved slot', () => {
  const inspector = read('src/editor/svelte/widgets/WidgetInspector.svelte');
  assert.doesNotMatch(inspector, /type === 'video'|type === 'map'|type === 'embed'/);
  const groups = read('src/editor/svelte/fields/GroupFields.svelte');
  assert.match(groups, /errorHint/);
  assert.match(groups, /error=\{f\.errorHint/);
  assert.doesNotMatch(groups, /error-slot/);
  assert.doesNotMatch(groups, /min-height:\s*32px/);
  const layout = read('src/editor/svelte/widgets/WidgetLayout.svelte');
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


test('Map: a pasted Google Maps embed iframe uses its src; other HTML is an error', () => {
  const paste = '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!3m3!1d2436" width="600" height="450"></iframe>';
  const r = parseMap(paste);
  assert.equal(r.ok, true);
  assert.equal(r.url, 'https://www.google.com/maps/embed?pb=!1m18!1m12!3m3!1d2436');
  const other = parseMap('<iframe src="https://example.com/not-a-map"></iframe>');
  assert.equal(other.ok, false);
  assert.match(other.error, /address or a Google Maps link/);
  assert.equal(parseMap('<div>Museumplein</div>').ok, false);
});

test('Video keeps #t= start times, a Vimeo privacy hash, and list= when v= is present', () => {
  const id = 'jNQXAC9IVRw';
  const hashT = parseVideo(`https://youtu.be/${id}#t=45`);
  assert.equal(hashT.ok, true);
  assert.equal(hashT.url, `https://www.youtube-nocookie.com/embed/${id}?start=45`);
  const hashMs = parseVideo(`https://www.youtube.com/watch?v=${id}#t=1m30s`);
  assert.equal(hashMs.url, `https://www.youtube-nocookie.com/embed/${id}?start=90`);
  const unlisted = parseVideo('https://vimeo.com/76979871/abcdef1234');
  assert.equal(unlisted.ok, true);
  assert.equal(unlisted.url, 'https://player.vimeo.com/video/76979871?h=abcdef1234');
  const playerHash = parseVideo('https://player.vimeo.com/video/76979871?h=abcdef1234');
  assert.equal(playerHash.url, 'https://player.vimeo.com/video/76979871?h=abcdef1234');
  const withList = parseVideo(`https://www.youtube.com/watch?v=${id}&list=PLtestlist`);
  assert.equal(withList.ok, true);
  assert.equal(
    withList.url,
    `https://www.youtube-nocookie.com/embed/${id}?list=PLtestlist`,
  );
});

test('Video: specific errors for a playlist or channel; a channel video id, a bare host, and a pasted iframe are accepted', () => {
  const playlist = parseVideo('https://www.youtube.com/playlist?list=PLtestlist');
  assert.equal(playlist.ok, false);
  assert.equal(playlist.code, 'playlist');
  assert.match(playlist.error, /Playlists aren't supported/);
  const handle = parseVideo('https://www.youtube.com/@veritasium');
  assert.equal(handle.ok, false);
  assert.equal(handle.code, 'channel');
  const channel = parseVideo('https://www.youtube.com/channel/UCabcdef12345');
  assert.equal(channel.ok, false);
  assert.equal(channel.code, 'channel');
  const vimeoChannel = parseVideo('https://vimeo.com/channels/staffpicks/76979871');
  assert.equal(vimeoChannel.ok, true);
  assert.equal(vimeoChannel.url, 'https://player.vimeo.com/video/76979871');
  const bare = parseVideo('www.youtube.com/watch?v=jNQXAC9IVRw');
  assert.equal(bare.ok, true);
  assert.equal(bare.url, 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw');
  const iframe = parseVideo('<iframe src="https://www.youtube.com/embed/jNQXAC9IVRw"></iframe>');
  assert.equal(iframe.ok, true);
  assert.equal(iframe.url, 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw');
});

test('Embed rejects an http: link and clamps an extreme width-to-height ratio', () => {
  const http = parseHtmlOrUrl('http://example.com/book');
  assert.equal(http.ok, false);
  assert.equal(http.code, 'http');
  const iframeHttp = parseHtmlOrUrl('<iframe src="http://example.com/book"></iframe>');
  assert.equal(iframeHttp.ok, false);
  assert.equal(iframeHttp.code, 'http');
  const tall = parseHtmlOrUrl('<iframe src="https://example.com/book" width="1" height="100000"></iframe>');
  assert.equal(tall.ok, true);
  assert.equal(tall.ratio, '1:8');
  assert.equal(cssRatio('1:100000'), '1 / 8');
  assert.equal(cssRatio('100000:1'), '8 / 1');
  assert.equal(ratioOf(1, 100000), '1:8');
  assert.equal(cssRatio('16:9'), '16 / 9');
  const script = parseHtmlOrUrl('<script src="https://example.com/x.js"></script>');
  assert.equal(script.code, 'script');
  assert.match(script.error, /runs on every page/);
  const check = widgetType('embed').settings[0].check('<script></script>');
  assert.ok(check.some((m) => /must not be a script/.test(m) && /every page/.test(m)));
  assert.ok(!check.some((m) => /Scripts belong/.test(m)), 'check branches on code, not the hint text');
});

test('the Pages field row for Map, Video and Embed carries debounce 600', () => {
  const F = 'pages/pag-home.json';
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-emb-d', sections: [] } });
  addSection(store, F);
  addWidget(store, F, 0, 'map');
  addWidget(store, F, 0, 'video');
  addWidget(store, F, 0, 'embed');
  const groups = contentGroups(store, { editFields: () => [] }, { kind: 'page', file: F });
  for (const type of ['map', 'video', 'embed']) {
    const g = groups.find((x) => x.type === type);
    const f = g?.fields.find((row) => row.ptr.endsWith(`/${EMBED_KEYS[type]}`));
    assert.equal(f?.debounce, 600, `${type} field row should carry debounce`);
  }
  const video = groups.find((x) => x.type === 'video')?.fields[0];
  assert.equal(video?.label, 'YouTube or Vimeo URL');
});

test('commitDelay flushes the last value after the delay, and immediately on flush (blur or unmount)', async () => {
  const seen = [];
  const d = commitDelay(30, (v) => seen.push(v));
  d.push('M');
  d.push('Mu');
  d.push('Mus');
  assert.deepEqual(seen, []);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(seen, ['Mus']);
  d.push('Muse');
  d.flush();
  assert.deepEqual(seen, ['Mus', 'Muse']);
  d.flush();
  assert.deepEqual(seen, ['Mus', 'Muse']);
});

test('iframe titles use the engine strings, Dutch when the site is nl', () => {
  const en = renderEmbed('map', '', { address: 'Dam' }, { site: { lang: 'en' } });
  assert.equal(iframeOf(en).getAttribute('title'), 'Map');
  const nl = renderEmbed('map', '', { address: 'Dam' }, { site: { lang: 'nl' } });
  assert.equal(iframeOf(nl).getAttribute('title'), 'Kaart');
  const yt = renderEmbed('video', '', { url: 'https://youtu.be/jNQXAC9IVRw' }, { site: { lang: 'nl' } });
  assert.equal(iframeOf(yt).getAttribute('title'), 'YouTube');
});
