import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newSection, newWidget, renderSections } from '../../src/render/layout/index.js';
import { setEditable } from '../../src/render/helpers.js';
import { renderRoute } from '../../src/render/render.js';
import { SITE_A, SITE_B, withImage } from '../fixtures/index.mjs';

const base = withImage(loadContent(SITE_A));
const { routes } = buildRoutes(base);
const page = routes.find((r) => r.pid === 'pag-lyos' && !r.template);
const ctxOf = (extra = {}) => ({ ...base, ...extra, route: page, routes, curtains: {} });
const docOf = (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;

test('#305: page widgets render as one grid element with no wrapper between section and widget content', () => {
  const ids = new Set();
  const imgW = {
    ...newWidget('image', ids, { col: 1, span: 40, row: 1, rows: 12 }),
    src: base.sources.people[0].image,
    caption: 'Portrait',
    motion: { animation: 'image-reveal' },
    layout: {
      base: { col: 1, span: 40, row: 1, rows: 12 },
      phone: { col: 1, span: 60, row: 1, rows: 8 },
    },
  };
  const btnW = {
    ...newWidget('button', ids, { col: 45, span: 20, row: 1, rows: 4 }),
    label: 'Read more',
    config: { link: { href: '/about/' } },
    layout: {
      base: { col: 45, span: 20, row: 1, rows: 4, link: { to: imgW.id, gap: 2 } },
      phone: { col: 1, span: 30, row: 10, rows: 4 },
    },
  };
  const textW = {
    ...newWidget('text', ids, { col: 1, span: 60, row: 15, rows: 4 }),
    body: [{ style: 'paragraph', text: [{ t: 'Hello world' }] }],
  };
  const divW = newWidget('divider', ids, { col: 1, span: 60, row: 20, rows: 1 });
  const iconW = newWidget('icon', ids, { col: 1, span: 10, row: 22, rows: 4 });
  const hiddenW = {
    ...newWidget('text', ids, { col: 1, span: 20, row: 28, rows: 2 }),
    body: [{ style: 'paragraph', text: [{ t: 'Hidden' }] }],
    config: { enabled: false },
  };
  const sec = {
    ...newSection(ids, [imgW, btnW, textW, divW, iconW, hiddenW]),
    background: { image: base.sources.people[0].image, shade: 40 },
  };

  const pubDoc = docOf(renderSections(ctxOf(), page, 'pages/pag-test.json', [sec]));
  const section = pubDoc.querySelector('section.sec');
  assert.ok(section.querySelector(':scope > .sec__bg > .sec__img'));
  assert.ok(section.querySelector(':scope > .sec__bg > .sec__veil'));

  const fig = section.querySelector(':scope > figure.wgt--image');
  assert.ok(fig, 'figure is directly inside section');
  assert.ok(fig.querySelector(':scope > img'), 'img is directly inside figure');
  assert.equal(section.querySelector('.imagewidget'), null);
  assert.match(fig.getAttribute('style'), /--c:1;--s:40;/);
  assert.match(fig.getAttribute('style'), /--mc:1;--ms:60;/);
  assert.equal(fig.getAttribute('data-motion'), 'image-reveal');
  assert.equal(fig.getAttribute('data-lead'), imgW.id);

  const link = section.querySelector(':scope > a.wgt--button');
  assert.ok(link, 'button link is directly inside section');
  assert.equal(link.getAttribute('href'), '/about/');
  assert.equal(section.querySelector('.buttonwidget'), null);
  assert.equal(link.getAttribute('data-link'), `${imgW.id} 2`);

  const textEl = section.querySelector(':scope > div.wgt--text');
  assert.ok(textEl);
  assert.equal(textEl.querySelector('.text__body'), null);
  assert.ok(textEl.querySelector(':scope > p'));

  const hr = section.querySelector(':scope > hr.wgt--divider');
  assert.ok(hr);

  const svg = section.querySelector(':scope > svg.wgt--icon');
  assert.ok(svg);

  assert.equal(section.querySelector('[hidden]'), null);

  setEditable(true);
  try {
    const edDoc = docOf(renderSections(ctxOf(), page, 'pages/pag-test.json', [sec]));
    const hiddenEl = edDoc.querySelector(`[data-widget="${hiddenW.id}"]`);
    assert.ok(hiddenEl?.hasAttribute('hidden'));
  } finally {
    setEditable(false);
  }
});

test('#305: preset list items place widget roots directly inside the item with no li__w', () => {
  const ids = new Set();
  const listW = {
    ...newWidget('list', ids),
    source: { mode: 'all', from: 'people' },
    config: { template: 'preset:card', arrangement: 'grid', columns: '3' },
  };
  const doc = docOf(renderSections(ctxOf(), page, 'pages/pag-test.json', [newSection(ids, [listW])]));
  const item = doc.querySelector('[data-list-item]');
  assert.ok(item);
  assert.equal(item.querySelector('.li__w'), null);
  assert.equal(item.children[0].tagName, 'FIGURE');
  assert.equal(item.children[1].tagName, 'A');
  assert.ok(item.children[1].classList.contains('li__title'));
  assert.ok(item.children[2].classList.contains('li__facts'));
});

test('#305: site template list items are their own grid and keep details clip layer', () => {
  const ids = new Set();
  const tplCard = {
    version: 1,
    kind: 'template',
    name: 'Card',
    sections: [
      {
        id: 'sec-tpl1',
        widgets: [
          {
            id: 'wdg-img1',
            type: 'image',
            role: 'image',
            src: [{ property: 'image' }],
            layout: { base: { col: 1, span: 120, row: 1, rows: 12 } },
          },
          {
            id: 'wdg-ttl1',
            type: 'text',
            role: 'title',
            body: [{ style: 'heading', text: [{ property: 'title' }] }],
            layout: { base: { col: 1, span: 120, row: 13, rows: 4 } },
          },
        ],
      },
    ],
  };
  const listW = {
    ...newWidget('list', ids),
    source: { mode: 'all', from: 'people' },
    config: { template: 'tpl-card', arrangement: 'grid', columns: '2' },
  };
  const doc = docOf(
    renderSections(
      ctxOf({ templates: { ...base.templates, 'tpl-card': tplCard } }),
      page,
      'pages/pag-test.json',
      [newSection(ids, [listW])],
    ),
  );
  const item = doc.querySelector('[data-list-item]');
  assert.ok(item.classList.contains('sec'));
  assert.ok(item.classList.contains('sec--item'));
  assert.equal(item.querySelector('.sec--item'), null);
  assert.equal(item.querySelector('.li__w'), null);
  assert.ok(item.querySelector(':scope > figure.wgt--image[data-tw="wdg-img1"]'));
  assert.ok(item.querySelector(':scope > a.wgt--text[data-tw="wdg-ttl1"]'));

  const detMore = {
    version: 1,
    kind: 'template',
    name: 'More',
    sections: [
      {
        id: 'sec-detm',
        widgets: [
          {
            id: 'wdg-body',
            type: 'text',
            role: 'body',
            body: [{ style: 'paragraph', text: [{ property: 'role' }] }],
            layout: { base: { col: 1, span: 120, row: 1, rows: 4 } },
          },
        ],
      },
    ],
  };
  const detTpl = {
    version: 1,
    kind: 'template',
    name: 'Opens',
    clickable: false,
    sections: [
      {
        id: 'sec-det1',
        widgets: [
          {
            id: 'wdg-sum1',
            type: 'text',
            role: 'title',
            body: [{ style: 'heading', text: [{ property: 'title' }] }],
            layout: { base: { col: 1, span: 100, row: 1, rows: 4 } },
          },
          {
            id: 'wdg-opn1',
            type: 'details',
            config: { template: 'tpl-more', icon: 'plus' },
            layout: { base: { col: 110, span: 10, row: 1, rows: 4 } },
          },
        ],
      },
    ],
  };
  const opensW = {
    ...newWidget('list', ids),
    source: { mode: 'all', from: 'people' },
    config: { template: 'tpl-open', arrangement: 'grid', columns: '1' },
  };
  const opensDoc = docOf(
    renderSections(
      ctxOf({ templates: { ...base.templates, 'tpl-open': detTpl, 'tpl-more': detMore } }),
      page,
      'pages/pag-test.json',
      [newSection(ids, [opensW])],
    ),
  );
  const openItem = opensDoc.querySelector('[data-list-item]');
  const summary = openItem.querySelector(':scope > .li__summary.sec--item');
  const detailsIn = openItem.querySelector(':scope > .li__details > .li__details-in.sec--item');
  assert.ok(summary);
  assert.ok(detailsIn);
  assert.ok(summary.querySelector(':scope > .wgt[data-tw="wdg-sum1"]'));
  assert.ok(summary.querySelector(':scope > .wgt.li__toggle[data-tw="wdg-opn1"]'));
  assert.ok(detailsIn.querySelector(':scope > .wgt[data-tw="wdg-body"]'));
});

const SINGLE_CHILD_DIV_ALLOW = {
  wgt: 'widget grid root directly inside section holding placement and motion attributes',
  list__items: 'list track container holding one or more list items',
  text: 'rich-text container holding one or more block elements',
  header__right: 'header right-side action slot aligning toggle, CTA, and language controls',
  mmenu: 'phone menu overlay backdrop wrapping the dropdown or drawer panel',
};

const redundantDivWrappers = (doc, usedAllow = new Set()) => {
  const problems = [];
  for (const div of doc.querySelectorAll('div')) {
    if (div.attributes.length === 0) {
      problems.push(`bare <div> wrapping ${div.children.length} element(s)`);
      continue;
    }
    const parent = div.parentElement;
    if (
      parent?.tagName === 'SECTION' &&
      parent.classList.contains('sec') &&
      !div.classList.contains('wgt') &&
      !div.classList.contains('sec__bg') &&
      div.querySelector('.wgt')
    ) {
      problems.push(`extra wrapper <div class="${div.className}"> between section.sec and .wgt`);
      continue;
    }
    const hasDirectText = [...div.childNodes].some(
      (n) => n.nodeType === 3 && n.textContent.trim().length > 0,
    );
    if (!hasDirectText && div.children.length === 1) {
      const matched = Object.keys(SINGLE_CHILD_DIV_ALLOW).find((cls) => div.classList.contains(cls));
      if (matched) usedAllow.add(matched);
      else
        problems.push(
          `unallowlisted single-child wrapper <div class="${div.className}"> > <${div.children[0].tagName.toLowerCase()}>`,
        );
    }
  }
  return problems;
};

test('#317: rendered SITE_A and SITE_B pages have no bare or unallowlisted single-child wrapper divs', () => {
  const usedAllow = new Set();
  const problems = [];
  for (const [siteName, dir] of [
    ['SITE_A', SITE_A],
    ['SITE_B', SITE_B],
  ]) {
    const content = loadContent(dir);
    const { routes: siteRoutes } = buildRoutes(content);
    assert.ok(siteRoutes.length > 0, `${siteName} has no routes`);
    for (const route of siteRoutes) {
      const { body } = renderRoute(route, content);
      for (const issue of redundantDivWrappers(docOf(body), usedAllow))
        problems.push(`${siteName} ${route.path}: ${issue}`);
    }
  }
  assert.deepEqual(problems, []);
  for (const [cls, reason] of Object.entries(SINGLE_CHILD_DIV_ALLOW)) {
    assert.ok(typeof reason === 'string' && reason.trim(), `${cls}: needs a one-line reason`);
    assert.ok(usedAllow.has(cls), `${cls}: stale SINGLE_CHILD_DIV_ALLOW entry`);
  }
});

test('#317: redundant wrapper check catches bare single-child divs and section-to-widget wrappers', () => {
  assert.ok(redundantDivWrappers(docOf('<div><p>Hello</p></div>')).length > 0);
  assert.ok(redundantDivWrappers(docOf('<div class="extra-wrap"><p>Hello</p></div>')).length > 0);
  assert.ok(
    redundantDivWrappers(
      docOf('<section class="sec"><div class="wrap"><div class="wgt"></div></div></section>'),
    ).length > 0,
  );
});
