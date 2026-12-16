import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { header, phoneMenu } from '../src/render/shell/header.js';
import { checkContent, menuLabelProblems } from '../src/render/validate.js';
import { setEditable } from '../src/render/helpers.js';
import { warnings } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';

const NAV = 'header.json';
const base = loadContent(SITE_A);
const ctxWith = (nav) => {
  const content = { ...base, header: nav };
  return { ...content, routes: buildRoutes(content).routes };
};

/** Console warnings while fn runs. */

test('header.json: the shipped menus are valid', () => {
  assert.deepEqual(checkContent(NAV, base.header), []);
});

test('header.json validation: links, nesting depth', () => {
  const problems = (nav) => checkContent(NAV, { version: 1, ...nav });
  assert.deepEqual(problems({ header: [{ label: 'A', page: 'pag-aaaa' }] }), []);
  assert.deepEqual(
    problems({ header: [{ label: 'A', item: { source: 'people', id: 'itm-aaaa' } }] }),
    [],
  );
  assert.match(problems({ header: {} })[0], /"header" must be an array/);
  assert.match(problems({ header: [{ label: 'A' }] })[0], /one of "page".*"item".*"href"/);
  assert.match(problems({ header: [{ label: 'A', page: 'pag-aaaa', href: 'x' }] })[0], /one of/);
  assert.match(problems({ header: [{ label: 'A', page: '/about/' }] })[0], /a page id/);
  assert.match(problems({ header: [{ label: 'A', item: { source: 'people' } }] })[0], /"item"/);
  assert.match(problems({ header: [{ label: 'A', page: 'pag-aaaa', x: 1 }] })[0], /"x" is not a header item key/);
  // the label is the language's (content/<lang>/header.json "labels" by the item's id)
  assert.deepEqual(problems({ header: [{ id: 'mn-aaaa', page: 'pag-aaaa' }] }), []);
  assert.match(problems({ header: [{ id: 'menu-1', page: 'pag-aaaa' }] })[0], /"id" must be a menu item id/);
  // ewcms check: an item needs an id, and its id a label in the default language
  const labels = (header, own) =>
    menuLabelProblems({ [NAV]: { version: 1, header }, 'lang/header.json': own });
  assert.match(labels([{ page: 'pag-aaaa' }])[0], /header item 1 needs an "id"/);
  assert.match(
    labels([{ id: 'mn-aaaa', page: 'pag-aaaa', children: [{ id: 'mn-bbbb', page: 'pag-bbbb' }] }], {
      version: 1,
      labels: { 'mn-aaaa': 'A' },
    }).join('\n'),
    /^content\/en\/header\.json: no label for menu item mn-bbbb \(header item 1 child 1 of content\/header\.json\)/,
  );
  assert.deepEqual(
    labels([{ id: 'mn-aaaa', page: 'pag-aaaa' }], { version: 1, labels: { 'mn-aaaa': 'A' } }),
    [],
  );
  const deep = {
    label: 'A',
    page: 'pag-aaaa',
    children: [{ label: 'B', page: 'pag-bbbb', children: [] }],
  };
  assert.match(problems({ header: [deep] })[0], /one level deep/);
  const both = { label: 'A', page: 'pag-aaaa', children: [], items: 'people' };
  assert.match(problems({ header: [both] })[0], /not both/);
});

test('render: the header and phone menu follow header.json', () => {
  const nav = {
    header: [
      {
        label: 'Work',
        page: 'pag-evsk',
        children: [{ label: 'Faces', page: 'pag-yzuw', items: 'people' }],
      },
      { label: 'Builds', page: 'pag-cwyg', all: 'Every build', items: 'projects' },
      { label: 'Shop', href: 'https://shop.example.com' },
      { label: 'Me', page: 'pag-lyos' },
      { label: 'Noor', item: { source: 'people', id: 'noor-vermeer' } },
    ],
  };
  const ctx = ctxWith(nav);
  const h = header(ctx);
  assert.ok(h.indexOf('>Work<') < h.indexOf('>Builds<') && h.indexOf('>Shop<') < h.indexOf('>Me<'));
  assert.match(
    h,
    /aria-controls="dd-photography" data-dropdown-toggle data-nav-section="\/photography\/,\/photography\/people\/"/,
  );
  assert.match(
    h,
    /<a class="dropdown__head" href="\/photography\/people\/"><span>Faces<\/span> <sup>04<\/sup><\/a>/,
  );
  assert.match(h, /class="dd-link" href="\/photography\/people\/noor-vermeer\/"/); // items with pages: image rows
  assert.match(h, /class="dd-link dd-link--text" href="\/projects\/#/); // without: their spot
  assert.match(h, /<a class="dropdown__all" href="\/projects\/"><span>Every build<\/span>/);
  assert.match(
    h,
    /<a class="nav__item" href="https:\/\/shop\.example\.com" target="_blank" rel="noopener"><span>Shop<\/span><\/a>/,
  );
  assert.match(
    h,
    /<a class="nav__item" href="\/about\/" data-nav="\/about\/"><span>Me<\/span><\/a>/,
  );
  // an item link: the item's page, computed from its id
  assert.match(
    h,
    /<a class="nav__item" href="\/photography\/people\/noor-vermeer\/" data-nav="\/photography\/people\/noor-vermeer\/"><span>Noor/,
  );
  const m = phoneMenu(ctx);
  assert.match(
    m,
    /<a class="mmenu__head" href="\/photography\/people\/"><span>Faces<\/span><\/a><a href="\/photography\/people\/noor-vermeer\/">/,
  );
  assert.match(m, /mmenu__sub--single/);
  assert.match(m, /<a class="mmenu__big" href="\/about\/" data-nav="\/about\/" data-mm-item>/);
});

test('linkOut: the project row links to its url link property; none: its spot', () => {
  const nav = { version: 1, header: [{ label: 'Builds', page: 'pag-cwyg', items: 'projects' }] };
  const row = (url) => {
    const projects = base.sources.projects.map((p, i) => (i === 0 ? { ...p, url } : p));
    const ctx = { ...ctxWith(nav), sources: { ...base.sources, projects } };
    return header(ctx).match(/dd-link--text" href="([^"]*)"/)?.[1];
  };
  assert.equal(row({ href: 'https://x.example/' }), 'https://x.example/');
  assert.match(row(''), /^\/projects\/#/); // no link: its spot on the page
  assert.match(row({ href: '' }), /^\/projects\/#/);
});

test('render: a menu item with no label is left out with a warning, never an empty link', () => {
  const ctx = ctxWith({
    header: [
      { id: 'mn-hole', page: 'pag-lyos' },
      { id: 'mn-mine', label: 'Me', page: 'pag-lyos' },
    ],
  });
  const [h, seen] = warnings(() => header(ctx));
  assert.doesNotMatch(h, /<span><\/span><\/a>/);
  assert.equal((h.match(/class="nav__item"/g) || []).length, 1);
  assert.match(seen.join('\n'), /no label for menu item mn-hole: left out of the menu/);
});

test('render: a link to no page warns; labels are marked for the editor', () => {
  const ctx = ctxWith({ header: [{ id: 'mn-gone', label: 'Gone', page: 'pag-gone' }] });
  const [h, seen] = warnings(() => header(ctx));
  assert.match(h, /href="#"/);
  assert.match(seen.join('\n'), /"Gone" points at page "pag-gone", which is no page/);
  setEditable(true);
  try {
    assert.match(header(ctx), /data-edit="lang\/header\.json#\/labels\/mn-gone"/);
  } finally {
    setEditable(false);
  }
});

test('links: a page by id, an item by id, an href; made into URLs at build time', async () => {
  const { hrefOf, linkProblem } = await import('../src/render/hrefs.js');
  const ctx = ctxWith(base.header);
  assert.equal(hrefOf(ctx, { page: 'pag-lyos' }), '/about/');
  assert.equal(
    hrefOf(ctx, { item: { source: 'people', id: 'noor-vermeer' } }),
    '/photography/people/noor-vermeer/',
  );
  assert.equal(hrefOf(ctx, { href: 'mailto:a@b.c' }), 'mailto:a@b.c');
  assert.equal(hrefOf(ctx, 'https://bound.example'), 'https://bound.example'); // a URL worked out at render ({back})
  assert.equal(hrefOf(ctx, undefined), '');
  const [miss, seen] = warnings(() => hrefOf(ctx, { item: { source: 'people', id: 'itm-none' } }));
  assert.equal(miss, '#');
  assert.match(seen.join('\n'), /item "itm-none" of "people", which isn't there/);
  assert.equal(linkProblem({ page: 'pag-aaaa' }), null);
  assert.match(linkProblem({ href: '/x/', page: 'pag-aaaa' }), /one of/);
  assert.match(linkProblem('/about/'), /a link/);
});

test('header.json validation: optional logo and CTA', () => {
  const problems = (nav) => checkContent(NAV, { version: 1, ...nav });
  assert.deepEqual(problems({ header: [{ label: 'A', page: 'pag-aaaa' }], logo: 'about/x100v.jpg' }), []);
  assert.deepEqual(
    problems({
      header: [{ label: 'A', page: 'pag-aaaa' }],
      cta: { show: true, label: 'Contact', page: 'pag-lyos' },
    }),
    [],
  );
  // a CTA with no link yet is fine (still being edited)
  assert.deepEqual(problems({ header: [], cta: { show: true, label: 'Hi' } }), []);
  assert.match(problems({ logo: 1 })[0], /"logo" must be a string/);
  assert.match(problems({ cta: 'x' })[0], /"cta" must be an object/);
  assert.match(problems({ cta: { show: 'yes' } })[0], /cta: "show" must be a boolean/);
  assert.match(problems({ cta: { page: 'pag-aaaa', href: '/' } })[0], /cta: one of/);
});

test('render: a logo replaces the site name; a CTA is at the end of the nav and the phone menu', () => {
  const plain = header(ctxWith(base.header));
  assert.match(plain, /<a class="header__logo" href="\/" aria-label="[^"]*">Eeliya Rasta<\/a>/);
  assert.doesNotMatch(plain, /nav__cta/);
  assert.doesNotMatch(phoneMenu(ctxWith(base.header)), /mmenu__cta/);

  const withLogo = ctxWith({ ...base.header, logo: 'about/x100v.jpg' });
  const logoHtml = header(withLogo);
  assert.match(logoHtml, /class="header__logo-img"/);
  assert.match(logoHtml, /src="\/media\/about\/x100v-1600\.webp"/);
  assert.doesNotMatch(logoHtml, /header__logo"[^>]*>Eeliya Rasta/);

  const off = ctxWith({ ...base.header, cta: { show: false, label: 'Contact', page: 'pag-lyos' } });
  assert.doesNotMatch(header(off), /nav__cta/);

  const noLabel = ctxWith({ ...base.header, cta: { show: true, page: 'pag-lyos' } });
  assert.doesNotMatch(header(noLabel), /nav__cta/);

  const on = ctxWith({ ...base.header, cta: { show: true, label: 'Contact', page: 'pag-lyos' } });
  assert.match(
    header(on),
    /<a class="btn glass nav__cta" href="\/about\/" data-nav="\/about\/"><span>Contact<\/span><\/a>/,
  );
  assert.match(
    phoneMenu(on),
    /<a class="btn glass mmenu__cta" href="\/about\/" data-nav="\/about\/"><span>Contact<\/span><\/a>/,
  );

  const noLink = ctxWith({ ...base.header, cta: { show: true, label: 'Hi' } });
  assert.match(header(noLink), /<a class="btn glass nav__cta" href="#"><span>Hi<\/span><\/a>/);
});

test('the header renders no clock, even with leftover timezone and header.clock', () => {
  const ctx = {
    ...ctxWith(base.header),
    site: { ...base.site, timezone: 'Europe/Amsterdam' },
    strings: { ...base.strings, header: { ...base.strings.header, clock: 'NL' } },
  };
  const h = header(ctx);
  assert.doesNotMatch(h, /header__clock|data-clock|--:--/);
  assert.doesNotMatch(h, />NL</);
  assert.match(h, /class="header__right"/);
  assert.match(h, /data-menu-toggle/);
});

