import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import { parseHTML } from 'linkedom';
import { warnings } from '../helpers/test-layout.mjs';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { checkContent, contentWarnings } from '../../src/render/check/validate.js';
import { PRESET_STYLES, STYLE_KEYS, styleMarkup } from '../../src/widgets/list/item-style.js';
import { PRESETS, cloneTemplate } from '../../src/widgets/list/presets.js';
import { SITE_A } from '../fixtures/index.mjs';

const T = 'templates/tpl-ab12.json';
const tpl = (style) =>
  template({
    name: 'People card',
    basedOn: 'preset:card',
    ...(style === undefined ? {} : { style }),
    widgets: onGrid([
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
    ]),
  });

test('the keys and their values: sizes on the 4px grid, Fill / Fit, Border as a ring', () => {
  assert.deepEqual(Object.keys(STYLE_KEYS), [
    'imageRatio',
    'imageFit',
    'imagePlacement',
    'radius',
    'border',
    'borderWidth',
    'padding',
    'spacing',
    'textOverImage',
    'hoverEffect',
    'textBody',
    'align',
  ]);
  assert.deepEqual(STYLE_KEYS.imagePlacement, ['above', 'beside']);
  assert.deepEqual(STYLE_KEYS.textBody, ['lines', 'prose']);
  for (const k of ['radius', 'padding', 'spacing'])
    assert.ok(
      STYLE_KEYS[k].every((n) => n % 4 === 0),
      k,
    );
  assert.deepEqual(STYLE_KEYS.imageFit, ['fill', 'fit']);
  assert.deepEqual(STYLE_KEYS.border, ['none', 'line', 'strong', 'bottom', 'top', 'between']);
  assert.deepEqual(STYLE_KEYS.borderWidth, [1, 2, 3, 4]);
  assert.deepEqual(STYLE_KEYS.textOverImage, ['none', 'bottom']);
});

test('the validator: a valid style passes, a wrong key or value is named, "theme" is never a value', () => {
  assert.deepEqual(checkContent(T, tpl({ radius: 8, border: 'line', padding: 16 })), []);
  assert.deepEqual(checkContent(T, tpl({})), []);
  const msg = (s) => checkContent(T, tpl(s)).join('; ');
  assert.match(msg({ radius: 6 }), /style\.radius must be one of 0, 4, 8, 12, 16, 24/);
  assert.match(msg({ ring: 'line' }), /style\.ring is not an item style key/);
  assert.match(msg({ gap: 8 }), /style\.gap is not an item style key/);
  assert.deepEqual(checkContent(T, tpl({ border: 'none', textOverImage: 'none' })), []);
  assert.equal(STYLE_KEYS.hoverBackground, undefined);
  for (const [id, st] of Object.entries(PRESET_STYLES)) {
    assert.equal(st.background, undefined, id);
    assert.equal(st.hoverBackground, undefined, id);
  }
  assert.doesNotMatch(
    styleMarkup({ background: 'surface', hoverBackground: 'surface-2' }).vars,
    /--item-bg/,
  );
});

const site = loadContent(SITE_A);
let n = 0;
function items(template, content = site) {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: `wdg-is${String(++n).padStart(3, '0')}` };
  widget.config = { ...w.config, template };
  const ctx = { ...content, route: page, routes, curtains: {} };
  const [html] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { html, title: document.querySelector('[data-list-item] .li__title .ts') };
}
const withTpl = (tpl) => ({ ...site, templates: { ...site.templates, 'tpl-ab12': tpl } });

test('border top, between, and borderWidth validate and emit markup variables', () => {
  for (const border of ['top', 'between'])
    assert.deepEqual(checkContent(T, tpl({ border })), [], border);
  for (const borderWidth of [1, 2, 3, 4])
    assert.deepEqual(checkContent(T, tpl({ border: 'top', borderWidth })), [], String(borderWidth));

  const msg = (s) => checkContent(T, tpl(s)).join('; ');
  assert.match(msg({ border: 'left' }), /style\.border must be one of/);
  for (const bad of [0, 5, 1.5, '2'])
    assert.match(
      msg({ borderWidth: bad }),
      /style\.borderWidth must be one of 1, 2, 3, 4/,
      String(bad),
    );

  const top = styleMarkup({ border: 'top', borderWidth: 3 });
  assert.match(top.vars, /--item-border-w:3px/);
  assert.match(
    top.vars,
    /--item-border:inset 0 var\(--item-border-w, 1px\) 0 var\(--color-line\)/,
  );
  assert.ok(top.cls.includes('li--border-top'));

  const between = styleMarkup({ border: 'between', borderWidth: 2 });
  assert.match(between.vars, /--item-border-w:2px/);
  assert.ok(between.cls.includes('li--border-between'));

  const rendered = items('tpl-ab12', withTpl(tpl({ border: 'top', borderWidth: 4 })));
  assert.match(rendered.html, /--item-border-w:4px/);
});

test("the title text style: each preset's title is a heading in its text style, and Duplicate keeps it", () => {
  const titles = {
    'preset:card': ['heading', 'H2'],
    'preset:plain': ['subheading', 'H3'],
    'preset:panel': ['heading', 'H2'],
    'preset:row': ['heading', 'H2'],
  };
  for (const p of PRESETS.filter((x) => x.roles.includes('title'))) {
    const [style, tag] = titles[p.id];
    const { title } = items(p.id);
    assert.equal(title.tagName, tag, p.id);
    assert.ok(title.classList.contains(`ts--${style}`), p.id);
    const copy = cloneTemplate(site, 'people', p.id);
    const text = copy.sections[0].widgets.find((w) => w.role === 'title');
    assert.equal(text.body[0].style, style, p.id);
    const copied = items('tpl-ab12', withTpl(copy)).title;
    assert.equal(copied.tagName, tag, p.id);
    assert.ok(copied.classList.contains(`ts--${style}`), p.id);
  }
});

test('the title text style: a leftover style.titleSize is a warning, not a problem, and changes nothing', () => {
  assert.equal(STYLE_KEYS.titleSize, undefined);
  for (const st of Object.values(PRESET_STYLES)) assert.equal(st.titleSize, undefined);
  assert.deepEqual(checkContent(T, tpl({ titleSize: 'm' })), []);
  assert.deepEqual(contentWarnings(), [
    "style.titleSize was removed (the title Text widget's text style sizes the title): delete it",
  ]);
  checkContent(T, tpl({}));
  assert.deepEqual(contentWarnings(), []);
  const left = items('tpl-ab12', withTpl(tpl({ radius: 8, titleSize: 'm' })));
  assert.equal(left.title.textContent, site.sources.people[0].title);
  assert.match(left.html, /--item-radius:8px/);
  assert.equal(left.html, items('tpl-ab12', withTpl(tpl({ radius: 8 }))).html);
  assert.doesNotMatch(items('preset:row').html, /--li-title-size/);
});

test('the shadow: a leftover style.shadow is a warning, not a problem, and changes nothing', () => {
  assert.equal(STYLE_KEYS.shadow, undefined);
  for (const value of ['none', 's', 'm', 'l', 'huge']) {
    assert.deepEqual(checkContent(T, tpl({ shadow: value })), [], value);
    assert.deepEqual(contentWarnings(), [
      "style.shadow was removed (items have no shadow setting yet; the theme's --item-shadow applies to every item): delete it",
    ]);
    const left = items('tpl-ab12', withTpl(tpl({ radius: 8, shadow: value })));
    assert.match(left.html, /--item-radius:8px/);
    assert.doesNotMatch(left.html, /--item-shadow/, value);
    assert.equal(left.html, items('tpl-ab12', withTpl(tpl({ radius: 8 }))).html, value);
  }
});

test("the shadow: every preset shows the theme's --item-shadow (no override in its markup)", () => {
  for (const [id, st] of Object.entries(PRESET_STYLES)) {
    assert.equal(st.shadow, undefined, id);
    assert.doesNotMatch(items(id).html, /--item-shadow/, id);
  }
});

test('custom template applies imageFit and imageRatio while keeping other GRID_STYLE_KEYS dropped', () => {
  const fitTpl = template({
    name: 'Logo',
    style: {
      imageRatio: '16/9',
      imageFit: 'fit',
      imagePlacement: 'above',
      border: 'none',
      padding: 16,
      spacing: 8,
    },
    widgets: onGrid([{ type: 'image', role: 'image', src: [{ property: 'image' }] }]),
  });
  const fitRendered = items('tpl-ab12', withTpl(fitTpl));
  const { document: fitDoc } = parseHTML(`<!doctype html><html><body>${fitRendered.html}</body></html>`);
  const fitLi = fitDoc.querySelector('[data-list-item]');
  const fitStyle = fitLi.getAttribute('style') || '';
  assert.match(fitStyle, /--item-image-fit:contain/);
  assert.match(fitStyle, /--item-image-ratio:16 \/ 9/);
  assert.doesNotMatch(fitStyle, /--item-pad:/);
  assert.doesNotMatch(fitStyle, /--item-gap:/);

  const fillTpl = template({
    name: 'Logo fill',
    style: { imageFit: 'fill', imageRatio: '4/3' },
    widgets: onGrid([{ type: 'image', role: 'image', src: [{ property: 'image' }] }]),
  });
  const fillRendered = items('tpl-ab12', withTpl(fillTpl));
  const { document: fillDoc } = parseHTML(`<!doctype html><html><body>${fillRendered.html}</body></html>`);
  const fillStyle = fillDoc.querySelector('[data-list-item]').getAttribute('style') || '';
  assert.match(fillStyle, /--item-image-fit:cover/);
  assert.match(fillStyle, /--item-image-ratio:4 \/ 3/);
});

test('custom template image widget with its own size/aspect keeps its own aspect setting', () => {
  const aspectTpl = template({
    name: 'Square in 16/9',
    style: { imageRatio: '16/9', imageFit: 'fit' },
    widgets: onGrid([
      {
        type: 'image',
        role: 'image',
        size: 'aspect',
        aspect: '1:1',
        src: [{ property: 'image' }],
      },
    ]),
  });
  const withPhoto = {
    ...withTpl(aspectTpl),
    sources: {
      ...site.sources,
      people: site.sources.people.map((p) => ({ ...p, image: 'media/sample.jpg' })),
    },
  };
  const rendered = items('tpl-ab12', withPhoto);
  const { document } = parseHTML(`<!doctype html><html><body>${rendered.html}</body></html>`);
  const li = document.querySelector('[data-list-item]');
  const wgt = li.querySelector('.wgt--image');
  assert.match(li.getAttribute('style') || '', /--item-image-fit:contain/);
  assert.match(li.getAttribute('style') || '', /--item-image-ratio:16 \/ 9/);
  assert.match(wgt.getAttribute('style') || '', /--ar:1 \/ 1/);
});

test('preset item output keeps its imageRatio and imageFit markup unchanged', () => {
  const card = items('preset:card');
  const { document: cardDoc } = parseHTML(`<!doctype html><html><body>${card.html}</body></html>`);
  assert.match(
    cardDoc.querySelector('[data-list-item]').getAttribute('style') || '',
    /--item-image-ratio:4 \/ 5/,
  );

  const imgPreset = items('preset:image');
  const { document: imgDoc } = parseHTML(`<!doctype html><html><body>${imgPreset.html}</body></html>`);
  const imgStyle = imgDoc.querySelector('[data-list-item]').getAttribute('style') || '';
  assert.match(imgStyle, /--item-image-ratio:4 \/ 5/);
  assert.match(imgStyle, /--item-image-fit:cover/);
});
