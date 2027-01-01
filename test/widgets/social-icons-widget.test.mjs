import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { renderRoute } from '../../src/render/render.js';
import { header } from '../../src/render/shell/header.js';
import { checkContent } from '../../src/render/check/validate.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { STACK_TYPES } from '../../src/editor/lib/item-template.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { SITE_A } from '../fixtures/index.mjs';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);
const route = routes.find((r) => r.pid === 'pag-lyos' && !r.template);
const pageFile = Object.keys(base.files ?? {}).find((f) => f.endsWith('pages/pag-lyos.json'));

const INSTAGRAM = 'https://www.instagram.com/eeliya.rasta/';
const SOCIAL = [
  { label: 'Instagram', url: INSTAGRAM },
  { label: 'GitHub', url: 'https://github.com/Eeliya' },
];

const widget = {
  id: 'wdg-soc1',
  type: 'social-icons',
  layout: { base: { col: 1, span: 120, row: 1 } },
};

function contentWith(social, { footer = false } = {}) {
  const pages = Object.fromEntries(
    Object.entries(base.pages).map(([id, p]) => [
      id,
      id === 'about' && !footer
        ? { ...p, sections: [...p.sections, { id: 'sec-soc1', widgets: [widget] }] }
        : p,
    ]),
  );
  return {
    ...base,
    pages,
    site: { ...base.site, social },
    ...(footer
      ? { footer: { ...base.footer, sections: [{ id: 'sec-soc2', widgets: [widget] }] } }
      : {}),
  };
}

const docOf = (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;
const pageDoc = (content) => docOf(renderRoute(route, content).body ?? renderRoute(route, content));
const widgetOf = (doc) => doc.querySelector('[class~="wgt--social-icons"]');

test('a Social icons widget on a page shows the site social links as icons, in a new tab, named by their label', () => {
  const doc = pageDoc(contentWith(SOCIAL));
  const links = [...widgetOf(doc).querySelectorAll('a')];
  assert.equal(links.length, 2);
  const [instagram] = links;
  assert.equal(instagram.getAttribute('href'), INSTAGRAM);
  assert.equal(instagram.getAttribute('target'), '_blank');
  assert.equal(instagram.getAttribute('rel'), 'noopener');
  assert.equal(instagram.getAttribute('aria-label'), 'Instagram');
  assert.ok(instagram.querySelector('svg'), 'an icon');
});

test('a Social icons widget in the footer shows the site social links too', () => {
  const doc = pageDoc(contentWith(SOCIAL, { footer: true }));
  const links = [...doc.querySelector('footer [class~="wgt--social-icons"]').querySelectorAll('a')];
  assert.deepEqual(
    links.map((a) => a.getAttribute('href')),
    SOCIAL.map((s) => s.url),
  );
});

test('Social icons: a URL on no known network shows its label as text', () => {
  const links = [...widgetOf(pageDoc(contentWith(SOCIAL))).querySelectorAll('a')];
  const github = links[1];
  assert.equal(github.getAttribute('href'), 'https://github.com/Eeliya');
  assert.equal(github.textContent.trim(), 'GitHub');
  assert.equal(github.querySelector('svg'), null);
});

test('Social icons: an unsafe URL is not a link', () => {
  const doc = pageDoc(contentWith([{ label: 'Instagram', url: 'javascript:alert(1)' }]));
  const w = widgetOf(doc);
  assert.equal(w.querySelectorAll('a').length, 0);
  assert.ok(!w.innerHTML.includes('javascript:'));
});

test('Social icons: with no social links, the widget renders no links', () => {
  for (const social of [undefined, []]) {
    const w = widgetOf(pageDoc(contentWith(social)));
    assert.ok(w, 'the widget is on the page');
    assert.equal(w.querySelectorAll('a, span').length, 0);
    assert.equal(w.textContent.trim(), '');
  }
});

test('Social icons: the header is unchanged, with socialIcons on and off', () => {
  const ctx = (more) => ({
    ...base,
    routes,
    site: { ...base.site, social: SOCIAL },
    header: { ...base.header, ...more },
  });
  const on = header(ctx({ socialIcons: true }));
  assert.ok(on.includes(INSTAGRAM));
  assert.ok(!on.includes('social-icons__link'));
  assert.ok(!header(ctx({})).includes('social-icons__link'));
  const page = pageDoc(contentWith(SOCIAL));
  const pageHeader = page.querySelector('header').outerHTML;
  assert.ok(!pageHeader.includes('social-icons__link'));
});

test('check accepts a Social icons widget on a page', () => {
  const file = pageFile ?? 'pages/pag-lyos.json';
  assert.deepEqual(
    checkContent(file, {
      version: 1,
      kind: 'page',
      id: 'pag-lyos',
      sections: [{ id: 'sec-soc1', widgets: [widget] }],
    }),
    [],
  );
});

test('Add widget on a page lists Social icons; a List item template does not', () => {
  assert.equal(WIDGET_TYPES['social-icons']?.label, 'Social icons');
  assert.ok(!STACK_TYPES.some(([type]) => type === 'social-icons'));
});

const sizedContent = (size) => {
  const content = contentWith(SOCIAL);
  const about = content.pages.about;
  const sections = about.sections.map((sec) =>
    sec.id === 'sec-soc1'
      ? { ...sec, widgets: [{ ...widget, config: size ? { size } : {} }] }
      : sec,
  );
  return { ...content, pages: { ...content.pages, about: { ...about, sections } } };
};

test('a Social icons widget renders medium icons by default', () => {
  const box = widgetOf(pageDoc(sizedContent()));
  assert.equal(box.getAttribute('data-size'), 'medium');
});

test('a Social icons widget renders the chosen small, medium or large size', () => {
  for (const size of ['small', 'medium', 'large']) {
    const box = widgetOf(pageDoc(sizedContent(size)));
    assert.equal(box.getAttribute('data-size'), size);
  }
});

test('a Social icons widget can be placed horizontally and vertically in its box', async () => {
  const { socialIcons } = await import('../../src/widgets/social-icons/index.js');
  assert.equal(socialIcons.placement.axes, 'both');
  assert.equal(socialIcons.placement.box, true);
});

const styledContent = (style) => {
  const content = contentWith(SOCIAL);
  const about = content.pages.about;
  const sections = about.sections.map((sec) =>
    sec.id === 'sec-soc1'
      ? { ...sec, widgets: [{ ...widget, config: style ? { style } : {} }] }
      : sec,
  );
  return { ...content, pages: { ...content.pages, about: { ...about, sections } } };
};

const hrefsOf = (box) => [...box.querySelectorAll('a')].map((a) => a.getAttribute('href'));

test('unset style renders plain icons', () => {
  const box = widgetOf(pageDoc(styledContent()));
  assert.ok(!box.classList.contains('social-icons--filled'));
  assert.deepEqual(
    hrefsOf(box),
    SOCIAL.map((s) => s.url),
  );
});

test('filled marks the rendered widget as filled, with the same links', () => {
  const plain = widgetOf(pageDoc(styledContent('plain')));
  const filled = widgetOf(pageDoc(styledContent('filled')));
  assert.ok(!plain.classList.contains('social-icons--filled'));
  assert.ok(filled.classList.contains('social-icons--filled'));
  assert.deepEqual(hrefsOf(filled), hrefsOf(plain));
  assert.deepEqual(
    hrefsOf(filled),
    SOCIAL.map((s) => s.url),
  );
});

test('an invalid style is rejected by checkContent', () => {
  const file = pageFile ?? 'pages/pag-lyos.json';
  const page = (style) => ({
    version: 1,
    kind: 'page',
    id: 'pag-lyos',
    sections: [
      {
        id: 'sec-soc1',
        widgets: [{ ...widget, ...(style === undefined ? {} : { config: { style } }) }],
      },
    ],
  });
  for (const style of [undefined, 'plain', 'filled'])
    assert.deepEqual(checkContent(file, page(style)), [], String(style));
  assert.match(
    checkContent(file, page('outline')).join('; '),
    /"config\.style" must be one of plain, filled/,
  );
});

test('the widget form has a Style seg field with Plain and Filled, defaulting to Plain', () => {
  const content = widgetFormSchema({ id: 'wdg-soc1', type: 'social-icons', config: {} }).tabs.find(
    (t) => t.id === 'content',
  ).fields;
  const keys = content.map((f) => f.pointer);
  const size = keys.findIndex((p) => p?.endsWith('/config/size'));
  assert.ok(size >= 0);
  assert.ok(keys[size + 1].endsWith('/config/style'), keys.join(' '));
  const style = content[size + 1];
  assert.equal(style.label, 'Style');
  assert.equal(style.type, 'seg');
  assert.equal(style.unset, 'plain');
  assert.deepEqual(style.options, [
    ['plain', 'Plain'],
    ['filled', 'Filled'],
  ]);
});

test('compiled CSS: filled circles use the two theme tokens, including in fixed-height widgets', () => {
  const css = sass.compile(
    fileURLToPath(new URL('../../src/widgets/social-icons/style.scss', import.meta.url)),
  ).css;
  const filled = css.slice(css.indexOf('.social-icons--filled'));
  assert.ok(filled.includes('.social-icons--filled'), 'filled style is in the compiled CSS');
  assert.match(filled, /background:\s*var\(--color-button\)/);
  assert.match(filled, /color:\s*var\(--color-button-text\)/);
  assert.match(filled, /border-radius:\s*50%/);
  const fixed = css.slice(css.indexOf(':not(.wgt--auto).social-icons--filled'));
  assert.ok(
    css.includes(':not(.wgt--auto).social-icons--filled'),
    'fixed-height filled style is in the compiled CSS',
  );
  assert.match(fixed, /background:\s*var\(--color-button\)/);
  assert.match(fixed, /color:\s*var\(--color-button-text\)/);
  assert.match(fixed, /height:\s*100%/);
});

const shapedContent = (config, extra = {}) => {
  const content = contentWith(SOCIAL);
  const about = content.pages.about;
  const sections = about.sections.map((sec) =>
    sec.id === 'sec-soc1'
      ? { ...sec, widgets: [{ ...widget, ...extra, ...(config ? { config } : {}) }] }
      : sec,
  );
  return { ...content, pages: { ...content.pages, about: { ...about, sections } } };
};

const compiledSocialCss = () =>
  sass.compile(fileURLToPath(new URL('../../src/widgets/social-icons/style.scss', import.meta.url)))
    .css;

const cssRules = (css) => {
  const rules = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const selectors = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (selectors.length) rules.push({ selectors, body: m[2] });
  }
  return rules;
};

const declOf = (body, prop) => {
  const m = new RegExp(`${prop}\\s*:\\s*([^;]+)`).exec(body);
  return m ? m[1].trim() : undefined;
};

const matchedDecl = (el, rules, prop) => {
  let value;
  for (const rule of rules) {
    if (!rule.selectors.some((sel) => el.matches(sel))) continue;
    const v = declOf(rule.body, prop);
    if (v !== undefined) value = v;
  }
  return value;
};

const SHAPE_RADIUS = { circle: '50%', rounded: '15%', square: '0' };
const FIXED = { size: 'rows', layout: { base: { col: 1, span: 120, row: 1, rows: 8 } } };

test('Filled Social icons with no shape and with circle render circles', () => {
  const rules = cssRules(compiledSocialCss());
  for (const extra of [{}, FIXED]) {
    for (const shape of [undefined, 'circle']) {
      const box = widgetOf(
        pageDoc(shapedContent(shape ? { style: 'filled', shape } : { style: 'filled' }, extra)),
      );
      assert.ok(box.classList.contains('social-icons--filled'));
      assert.equal(box.getAttribute('data-shape'), 'circle');
      const links = [...box.querySelectorAll('.social-icons__link')];
      assert.ok(links.some((el) => el.classList.contains('social-icons__link--text')));
      for (const link of links) assert.equal(matchedDecl(link, rules, 'border-radius'), '50%');
    }
  }
});

test('Filled Social icons with rounded and square render their distinct shapes', () => {
  const rules = cssRules(compiledSocialCss());
  for (const extra of [{}, FIXED]) {
    for (const shape of ['rounded', 'square']) {
      const box = widgetOf(pageDoc(shapedContent({ style: 'filled', shape }, extra)));
      assert.equal(box.getAttribute('data-shape'), shape);
      const links = [...box.querySelectorAll('.social-icons__link')];
      assert.ok(links.some((el) => el.classList.contains('social-icons__link--text')));
      for (const link of links)
        assert.equal(matchedDecl(link, rules, 'border-radius'), SHAPE_RADIUS[shape]);
    }
  }
});

test('Plain Social icons render no filled background for any stored shape', () => {
  const rules = cssRules(compiledSocialCss());
  for (const extra of [{}, FIXED]) {
    for (const shape of [undefined, 'circle', 'rounded', 'square']) {
      const box = widgetOf(
        pageDoc(shapedContent(shape ? { style: 'plain', shape } : { style: 'plain' }, extra)),
      );
      assert.ok(!box.classList.contains('social-icons--filled'));
      for (const link of box.querySelectorAll('.social-icons__link')) {
        assert.equal(matchedDecl(link, rules, 'background'), undefined);
        assert.equal(matchedDecl(link, rules, 'border-radius'), undefined);
      }
    }
  }
});

test('checkContent accepts an unset shape and each of circle, rounded and square; rejects an unknown shape', () => {
  const file = pageFile ?? 'pages/pag-lyos.json';
  const page = (shape) => ({
    version: 1,
    kind: 'page',
    id: 'pag-lyos',
    sections: [
      {
        id: 'sec-soc1',
        widgets: [
          {
            ...widget,
            ...(shape === undefined
              ? { config: { style: 'filled' } }
              : { config: { style: 'filled', shape } }),
          },
        ],
      },
    ],
  });
  for (const shape of [undefined, 'circle', 'rounded', 'square'])
    assert.deepEqual(checkContent(file, page(shape)), [], String(shape));
  assert.match(
    checkContent(file, page('pill')).join('; '),
    /"config\.shape" must be one of circle, rounded, square/,
  );
});

test('the widget form has a Shape seg field after Style, defaulting to Circle, with Circle, Rounded and Square', () => {
  const content = widgetFormSchema({ id: 'wdg-soc1', type: 'social-icons', config: {} }).tabs.find(
    (t) => t.id === 'content',
  ).fields;
  const keys = content.map((f) => f.pointer);
  const style = keys.findIndex((p) => p?.endsWith('/config/style'));
  assert.ok(style >= 0);
  assert.ok(keys[style + 1].endsWith('/config/shape'), keys.join(' '));
  const shape = content[style + 1];
  assert.equal(shape.label, 'Shape');
  assert.equal(shape.type, 'seg');
  assert.equal(shape.unset, 'circle');
  assert.deepEqual(shape.options, [
    ['circle', 'Circle'],
    ['rounded', 'Rounded'],
    ['square', 'Square'],
  ]);
  assert.deepEqual(shape.when, { pointer: '/config/style', is: 'filled' });
});

const FORM_FILE = 'pages/pag-home.json';
const FORM_SECTION = 'sec-soc1';
let mount;
let unmount;
let flushSync;
let Form;
let createLive;

before(async () => {
  globalThis.matchMedia = () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});
after(cleanup);

const labelsOf = (root) =>
  [...root.querySelectorAll('.field__label')].map((el) => el.textContent.trim());

const fieldByLabel = (root, label) =>
  [...root.querySelectorAll('.field')].find(
    (f) => f.querySelector('.field__label')?.textContent.trim() === label,
  );

const clickSeg = (root, fieldLabel, option) => {
  const field = fieldByLabel(root, fieldLabel);
  const radio = [...field.querySelectorAll('[role="radio"]')].find(
    (b) => b.textContent.trim() === option,
  );
  radio.click();
  flushSync();
};

test('in the mounted widget form, Shape is hidden when style is unset or Plain, appears when switched to Filled, and hides again when switched to Plain while keeping the stored shape', () => {
  const widgetOnPage = { id: 'wdg-soc1', type: 'social-icons', config: {} };
  const store = createStore();
  store.load({
    [FORM_FILE]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [{ id: FORM_SECTION, widgets: [widgetOnPage] }],
    },
    'theme.json': { version: 1 },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const live = createLive(store);
  const schema = widgetFormSchema(
    widgetOnPage,
    ['sections', FORM_SECTION, 'widgets', widgetOnPage.id],
    FORM_FILE,
  );
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: {
      schema,
      live,
      bridge: { doc: null, editFields: () => [] },
      sourceIds: [],
      tab: 'content',
      transient: true,
    },
  });
  flushSync();
  try {
    assert.ok(!labelsOf(target).includes('Shape'), 'unset style hides Shape');
    clickSeg(target, 'Style', 'Plain');
    assert.ok(!labelsOf(target).includes('Shape'), 'Plain hides Shape');
    clickSeg(target, 'Style', 'Filled');
    assert.ok(labelsOf(target).includes('Shape'), 'Filled shows Shape');
    const shapeField = fieldByLabel(target, 'Shape');
    const checked = [...shapeField.querySelectorAll('[role="radio"]')].filter(
      (b) => b.getAttribute('aria-checked') === 'true',
    );
    assert.deepEqual(
      checked.map((b) => b.textContent.trim()),
      ['Circle'],
    );
    clickSeg(target, 'Shape', 'Rounded');
    assert.equal(store.current[FORM_FILE].sections[0].widgets[0].config.shape, 'rounded');
    clickSeg(target, 'Style', 'Plain');
    assert.ok(!labelsOf(target).includes('Shape'), 'switching to Plain hides Shape');
    assert.equal(store.current[FORM_FILE].sections[0].widgets[0].config.shape, 'rounded');
  } finally {
    unmount(app);
    target.remove();
  }
});
