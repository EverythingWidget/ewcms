import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { renderRoute } from '../../src/render/render.js';
import { checkContent } from '../../src/render/check/validate.js';
import { WIDGET_TYPES, templateFields } from '../../src/widgets/index.js';
import { ICONS, ICON_NAMES } from '../../src/widgets/icon/icons.js';
import { STACK_TYPES, newStackWidget } from '../../src/editor/lib/item-template.js';
import { roleSwatch } from '../../src/editor/lib/role-colors.js';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import { SITE_A } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);
const route = routes.find((r) => r.pid === 'pag-lyos' && !r.template);
const pageFile = Object.keys(base.files ?? {}).find((f) => f.endsWith('pages/pag-lyos.json')) ?? 'pages/pag-lyos.json';

const docOf = (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;

function renderIconWidget(config, extra = {}) {
  const widget = {
    id: 'wdg-icn1',
    type: 'icon',
    ...extra,
    ...(config ? { config } : {}),
    layout: { base: { col: 1, span: 8, row: 1 } },
  };
  const pages = Object.fromEntries(
    Object.entries(base.pages).map(([id, p]) => [
      id,
      id === 'about'
        ? { ...p, sections: [...p.sections, { id: 'sec-icn1', widgets: [widget] }] }
        : p,
    ]),
  );
  const out = renderRoute(route, { ...base, pages });
  const doc = docOf(out.body ?? out);
  return doc.querySelector('[class~="wgt--icon"]');
}

test('Icon widget is registered in WIDGET_TYPES and supported in item templates', () => {
  assert.equal(WIDGET_TYPES.icon?.type, 'icon');
  assert.equal(WIDGET_TYPES.icon?.label, 'Icon');
  assert.equal(WIDGET_TYPES.icon?.inTemplate, true);
  assert.deepEqual(WIDGET_TYPES.icon?.placement, { axes: 'both', box: true, place: 'left top' });
  assert.ok(STACK_TYPES.some(([type]) => type === 'icon'));
  assert.deepEqual(newStackWidget('icon'), { type: 'icon', config: {} });
  assert.deepEqual(
    templateFields(WIDGET_TYPES.icon).map((f) => f.key),
    ['label', 'config/icon', 'config/size', 'config/color'],
  );
});

test('Icon widget renders inline SVG with currentColor, aria-hidden, default size and accent color', () => {
  const w = renderIconWidget();
  const box = w.querySelector('.icon-widget');
  const svg = box.querySelector('svg');
  assert.ok(svg);
  assert.equal(svg.getAttribute('stroke'), 'currentColor');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  assert.equal(svg.getAttribute('role'), null);
  assert.equal(box.getAttribute('data-icon'), 'check-circle');
  assert.equal(box.getAttribute('data-size'), 'medium');
  assert.equal(box.getAttribute('data-color'), 'accent');
});

test('Icon widget supports optional accessible label with role="img"', () => {
  const w = renderIconWidget({ icon: 'shield-check' }, { label: 'Verified protection' });
  const svg = w.querySelector('svg');
  assert.equal(svg.getAttribute('aria-hidden'), null);
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('aria-label'), 'Verified protection');
});

test('Icon widget renders each curated icon, size option, and color role', () => {
  assert.ok(ICON_NAMES.length >= 25 && ICON_NAMES.length <= 35);
  for (const name of ICON_NAMES) {
    assert.ok(ICONS[name]?.body, name);
    const w = renderIconWidget({ icon: name });
    const box = w.querySelector('.icon-widget');
    assert.equal(box.getAttribute('data-icon'), name);
    assert.ok(box.querySelector('svg').innerHTML.length > 0, name);
  }
  for (const size of ['small', 'medium', 'large']) {
    const box = renderIconWidget({ size }).querySelector('.icon-widget');
    assert.equal(box.getAttribute('data-size'), size);
  }
  for (const color of ['text', 'muted', 'accent']) {
    const box = renderIconWidget({ color }).querySelector('.icon-widget');
    assert.equal(box.getAttribute('data-color'), color);
  }
});

test('Icon widget validation accepts valid configs and rejects unknown icon, size, or color', () => {
  const pageWith = (config) => ({
    version: 1,
    kind: 'page',
    id: 'pag-lyos',
    sections: [
      {
        id: 'sec-icn1',
        widgets: [
          {
            id: 'wdg-icn1',
            type: 'icon',
            config,
            layout: { base: { col: 1, span: 8, row: 1 } },
          },
        ],
      },
    ],
  });

  assert.deepEqual(
    checkContent(pageFile, pageWith({ icon: 'phone', size: 'small', color: 'muted' })),
    [],
  );

  const badIcon = checkContent(pageFile, pageWith({ icon: 'nonexistent-icon' }));
  assert.ok(badIcon.some((m) => m.includes('config.icon')), badIcon.join('\n'));

  const badSize = checkContent(pageFile, pageWith({ size: 'huge' }));
  assert.ok(badSize.some((m) => m.includes('config.size')), badSize.join('\n'));

  const badColor = checkContent(pageFile, pageWith({ color: 'neon' }));
  assert.ok(badColor.some((m) => m.includes('config.color')), badColor.join('\n'));
});

test('Icon widget passes template validation and muted role swatch resolves', () => {
  const tpl = template({
    name: 'Checklist',
    widgets: onGrid([{ type: 'icon', config: { icon: 'check', size: 'small', color: 'accent' } }]),
  });
  assert.deepEqual(checkContent('templates/tpl-icon.json', tpl), []);
  assert.ok(roleSwatch(base.theme, 'darkest', 'muted').includes('color-mix'));
});
