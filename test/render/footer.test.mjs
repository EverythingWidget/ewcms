import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadContent } from '../../src/cli/content.mjs';
import { editorRender } from '../helpers/editor-render.mjs';
import * as render from '../../src/render/render.js';
import { FOOTER, contentFromFiles } from '../../src/render/content/files.js';
import { checkContent } from '../../src/render/check/validate.js';
import { newWidget, newSection } from '../../src/render/layout/index.js';
import { settledAreas } from '../../src/render/layout/links.js';
import { SITE_A } from '../fixtures/index.mjs';
import { footer } from '../../src/render/shell/footer.js';

const content = loadContent(SITE_A);

test("footer.json: only sections (no kind), checked like a page's; a page keeps kind page", () => {
  assert.deepEqual(checkContent(FOOTER, { version: 1, sections: [] }), []);
  assert.deepEqual(checkContent(FOOTER, { version: 1 }), []);
  assert.match(checkContent(FOOTER, { version: 1, sections: [], meta: {} })[0], /only "sections"/);
  assert.ok(checkContent(FOOTER, { version: 1, sections: [{ id: 'x', widgets: [] }] }).length);
  const taken = new Set();
  const s = newSection(taken, [newWidget('text', taken)]);
  const twice = checkContent(FOOTER, { version: 1, sections: [s, { ...s }] });
  assert.ok(twice.includes(`the id "${s.id}" is used twice`));
  for (const kind of ['part', 'page', 'footer'])
    assert.match(
      checkContent(FOOTER, { version: 1, kind, sections: [] }).join(),
      /"kind" must be left out: the footer has only "sections"/,
    );
  const page = { version: 1, kind: 'part', id: 'pag-t300', sections: [] };
  assert.match(checkContent('pages/pag-xpage.json', page).join(), /"kind" must be "page"/);
  assert.deepEqual(contentFromFiles({}).footer, { sections: [] });
});

test('footer: shipped empty, rendered under every page, outside the view', () => {
  assert.deepEqual(content.footer.sections, []);
  for (const route of render.getRoutes(content).slice(0, 4)) {
    const { body } = render.renderRoute(route, content, { editable: true });
    const main = body.indexOf('</main>');
    const foot = body.indexOf('<footer class="site-footer" data-footer');
    assert.ok(main > 0 && foot > main && foot < body.indexOf('id="portal"'), route.path);
    assert.match(body, /data-page-file="footer\.json"><\/footer>/);
    assert.doesNotMatch(body, /Let's make|footer__cta|data-to-top/);
  }
  const [home] = render.getRoutes(content);
  assert.doesNotMatch(render.renderRoute(home, content).body, /data-page-file="settings/);
});

test('footer: its sections render on every page, and the editor renders them on any page', () => {
  const taken = new Set();
  const widget = newWidget('text', taken);
  widget.body = [{ style: 'title', text: [{ t: 'Say hello' }] }];
  const s = newSection(taken, [widget]);
  const data = { version: 1, sections: [s] };
  const withFooter = { ...content, footer: data };
  const routes = render.getRoutes(withFooter);
  for (const route of [routes[0], routes.at(-1)]) {
    const { body } = render.renderRoute(route, withFooter, { editable: true });
    const foot = body.slice(body.indexOf('<footer class="site-footer"'));
    assert.match(foot, new RegExp(`data-sec="${s.id}"`));
    assert.match(foot, /Say hello/);
    assert.match(
      foot,
      new RegExp(`data-edit="footer\\.json#/sections/${s.id}/widgets/${widget.id}/body"`),
    );
  }
  for (const path of ['/', '/about/']) {
    const r = editorRender(SITE_A, { path, file: FOOTER, data, ids: [s.id] });
    assert.equal(r.error, undefined, path);
    assert.match(r.html[s.id], /Say hello/);
  }
  const about = { ...content.pages.about };
  const bad = editorRender(SITE_A, {
    path: '/',
    file: 'pages/pag-lyos.json',
    data: about,
    ids: [],
  });
  assert.ok(bad.error);
});

test('Cookie settings is in the published footer only when the cookie banner is on', () => {
  const [home] = render.getRoutes(content);
  assert.doesNotMatch(
    render.renderRoute(home, content).body,
    /data-consent-settings/,
    'banner off',
  );
  const on = { ...content, site: { ...content.site, cookieBanner: true } };
  const pub = render.renderRoute(home, on).body;
  const edit = render.renderRoute(home, on, { editable: true }).body;
  const foot = pub.slice(pub.indexOf('<footer class="site-footer"'));
  assert.match(foot, /data-consent-settings/);
  assert.match(foot, />Cookie settings</);
  assert.doesNotMatch(edit, /data-consent-settings/, 'omitted in the editor preview');
});

test('a Dutch site labels the footer link Cookie-instellingen', () => {
  const [home] = render.getRoutes(content);
  const on = { ...content, site: { ...content.site, cookieBanner: true, lang: 'nl' } };
  const pub = render.renderRoute(home, on).body;
  const foot = pub.slice(pub.indexOf('<footer class="site-footer"'));
  assert.match(foot, />Cookie-instellingen</);
  assert.doesNotMatch(foot, />Cookie settings</);
});

test("the guide's phone footer fix: two desktop columns of buttons stay in order on a phone", () => {
  const guide = fs.readFileSync(new URL('../../docs/agents.md', import.meta.url), 'utf8');
  const blocks = [...guide.matchAll(/`content\/en\/footer\.json`:\s*\n\s*```json\n([\s\S]*?)```/g)];
  const fix = blocks.map((m) => JSON.parse(m[1])).find((d) => d.sections[0].widgets.length === 4);
  const widgets = fix.sections[0].widgets;
  const labels = (list) =>
    [...settledAreas(list, true)]
      .sort(([, a], [, b]) => a.row - b.row)
      .map(([id, area]) => {
        assert.deepEqual([area.col, area.span], [1, 60], `${id} is full width`);
        return list.find((w) => w.id === id).label;
      });
  assert.deepEqual(labels(widgets), ['Afspraak maken', 'Mail ons', 'Book a visit', 'Email us']);
  const bare = widgets.map((w) => ({ ...w, layout: { base: w.layout.base } }));
  assert.deepEqual(labels(bare), ['Afspraak maken', 'Book a visit', 'Mail ons', 'Email us']);
});

test('footer cookie settings strip takes the last shown footer section colors', () => {
  const strip = (sections) => {
    const route = { id: 'pag-x' };
    const html = footer({ site: { cookieBanner: true }, footer: { sections }, pages: {} }, route);
    return html.match(/<p class="([^"]*)"/)[1];
  };
  assert.equal(strip([{ id: 'a', roleColorsName: 'darkest' }]), 'site-footer__consent rc-darkest');
  assert.equal(
    strip([
      { id: 'a', roleColorsName: 'accent' },
      { id: 'b', roleColorsName: 'darkest', enabled: false },
    ]),
    'site-footer__consent rc-accent',
  );
  assert.equal(strip([{ id: 'a' }, { id: 'b' }]), 'site-footer__consent');
});
