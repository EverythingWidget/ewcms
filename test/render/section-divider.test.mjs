import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { renderSections } from '../../src/render/layout/index.js';
import { dividerPath, phoneRepeatsOf } from '../../src/render/layout/divider.js';
import { checkContent } from '../../src/render/check/validate.js';
import { FOOTER } from '../../src/render/content/files.js';
import { createStore } from '../../src/editor/store.js';
import { setPhoneDividerHeight, setSectionDivider } from '../../src/editor/overlay/layout-ops.js';
import { writeFormField } from '../../src/editor/forms/write/index.js';
import { setItemEdit } from '../../src/editor/lib/item-section.js';
import { ui as editorUi } from '../../src/editor/svelte/state/ui.svelte.js';
import { cleanup, document, load } from '../helpers/dom.mjs';

const F = 'pages/pag-t001.json';
const ctx = { media: {}, images: {}, site: {}, curtains: {} };
const sec = (id, more = {}) => ({ id, widgets: [], ...more });
const page = (sections) => ({ version: 1, kind: 'page', id: 'pag-t001', sections });
const sectionsOf = (html) =>
  html
    .split('<section')
    .slice(1)
    .map((s) => '<section' + s.split('</section>')[0]);

test('ewcms check accepts a valid divider and rejects bad ones', () => {
  assert.deepEqual(checkContent(F, page([sec('sec-aaaa', { divider: { shape: 'wave' } })])), []);
  assert.deepEqual(
    checkContent(
      F,
      page([
        sec('sec-aaaa', { divider: { shape: 'slant', height: 2, repeats: 4 } }),
        sec('sec-bbbb'),
      ]),
    ),
    [],
  );
  const problems = (divider) => checkContent(F, page([sec('sec-aaaa', { divider })])).join('\n');
  assert.match(problems({ shape: 'zigzag' }), /"divider\.shape" must be one of/);
  assert.match(problems({ shape: 'wave', height: 0 }), /"divider\.height" must be a whole number/);
  assert.match(
    problems({ shape: 'wave', repeats: 0 }),
    /"divider\.repeats" must be a whole number/,
  );
  assert.match(
    problems({ shape: 'wave', repeats: 2.5 }),
    /"divider\.repeats" must be a whole number/,
  );
  assert.match(problems({ shape: 'wave', color: 'red' }), /"color" is not a divider key/);
  assert.match(problems({ height: 2 }), /"divider\.shape" must be/);
  const ref = checkContent(
    F,
    page([{ id: 'sec-aaaa', synced: 'sy-aaaa', divider: { shape: 'wave' } }]),
  );
  assert.match(ref.join('\n'), /"divider" must be left out/);
});

test('a section with a divider draws the shape on itself and the next section goes behind it', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } }), sec('sec-bbbb')]),
  );
  assert.match(out[0], /--divider-mask:url/);
  assert.match(out[0], /--divider-h:3;/);
  assert.match(out[1], /--under-divider-h:3;/);
  assert.doesNotMatch(out[1], /--divider-mask/);
});

test('a section with a phone override and a divider keeps its divider; the next section keeps its divider overlap', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', {
        spaceBelow: 2,
        phone: { spaceBelow: 5 },
        divider: { shape: 'wave', height: 4 },
      }),
      sec('sec-bbbb'),
    ]),
  );
  assert.match(out[0], /--divider-mask:url/);
  assert.match(out[0], /--divider-h:4;/);
  assert.match(out[0], /--space-below:2/);
  assert.match(out[0], /--space-below-phone:5/);
  assert.match(out[1], /sec--under-divider/);
  assert.match(out[1], /--under-divider-h:4;/);
});

test('the section keeps its content rows and space below when it gets a divider', () => {
  const plain = sectionsOf(renderSections(ctx, {}, F, [sec('sec-aaaa', { spaceBelow: 2 })]))[0];
  const shaped = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { spaceBelow: 2, divider: { shape: 'wave', height: 4 } }),
    ]),
  )[0];
  const vars = (html) =>
    html
      .match(/style="([^"]*)"/)[1]
      .split(';')
      .filter((v) => !v.startsWith('--divider'));
  assert.deepEqual(vars(shaped), vars(plain));
  assert.match(shaped, /--divider-h:4;/);
});

test('a hidden section between does not go behind the divider: the next shown section does', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { divider: { shape: 'curve' } }),
      sec('sec-bbbb', { enabled: false }),
      sec('sec-cccc'),
    ]),
  );
  assert.equal(out.length, 2);
  assert.match(out[0], /--divider-mask:url/);
  assert.match(out[1], /--under-divider-h:/);
});

test('the last shown section, with no section after it, still draws its divider', () => {
  const only = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } })]),
  );
  assert.equal(only.length, 1);
  assert.match(only[0], /--divider-mask:url/);
  const last = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa'),
      sec('sec-bbbb', { divider: { shape: 'slant' } }),
      sec('sec-cccc', { enabled: false }),
    ]),
  );
  assert.match(last[1], /--divider-mask:url/);
});

test('a wave path uses curves, not a polyline of straight segments', () => {
  const { d } = dividerPath('wave', 3);
  assert.match(d, /C/);
  assert.doesNotMatch(d.split(' L')[0], /L/);
  const out = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } })]),
  )[0];
  const svg = decodeURIComponent(
    out.match(/--divider-mask:url\(data:image\/svg\+xml,([^)]*)\)/)[1],
  );
  assert.match(svg, /C/);
});

test('slant with repeats 6 draws 6 slopes, each starting from the top', () => {
  const { d } = dividerPath('slant', 6);
  const slopes = [...d.matchAll(/L(\d+) 0 L(\d+) 100/g)];
  assert.equal(slopes.length, 6);
  assert.deepEqual(
    slopes.map((m) => [Number(m[1]), Number(m[2])]),
    [0, 1, 2, 3, 4, 5].map((k) => [k * 100, (k + 1) * 100]),
  );
});

const maskPathOf = (html, prop = '--divider-mask') => {
  const svg = decodeURIComponent(
    html.match(new RegExp(`${prop}:url\\(data:image/svg\\+xml,([^)]*)\\)`))[1],
  );
  return svg.match(/ d='([^']*)'/)[1];
};

const outlineOf = (d) => {
  const tokens = d.match(/[A-Z]|-?[\d.]+/g);
  const points = [];
  let i = 0;
  let [x, y] = [0, 0];
  const num = () => Number(tokens[i++]);
  const line = (nx, ny) => {
    [x, y] = [nx, ny];
    points.push([x, y]);
  };
  const curve = (steps, at) => {
    const [x0, y0] = [x, y];
    for (let k = 1; k <= steps; k++) {
      const [px, py] = at(k / steps, x0, y0);
      points.push([px, py]);
    }
    [x, y] = points.at(-1);
  };
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M' || cmd === 'L') line(num(), num());
    else if (cmd === 'C') {
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      curve(24, (t, x0, y0) => {
        const u = 1 - t;
        return [
          u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
          u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3,
        ];
      });
    } else if (cmd === 'Q') {
      const [x1, y1, x2, y2] = [num(), num(), num(), num()];
      curve(24, (t, x0, y0) => {
        const u = 1 - t;
        return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
      });
    } else if (cmd === 'A') {
      const [rx, ry, , , sweep] = [num(), num(), num(), num(), num()];
      const [ex, ey] = [num(), num()];
      const [x0, y0] = [x, y];
      const [cx, cy] = [(x0 + ex) / 2, (y0 + ey) / 2];
      const a0 = Math.atan2((y0 - cy) / ry, (x0 - cx) / rx);
      let a1 = Math.atan2((ey - cy) / ry, (ex - cx) / rx);
      if (sweep && a1 < a0) a1 += 2 * Math.PI;
      if (!sweep && a1 > a0) a1 -= 2 * Math.PI;
      curve(24, (t) => [cx + rx * Math.cos(a0 + (a1 - a0) * t), cy + ry * Math.sin(a0 + (a1 - a0) * t)]);
    }
  }
  return points;
};

const inside = (points, px, py) => {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

const bandSamples = (d, width) => {
  const points = outlineOf(d);
  const xs = Array.from({ length: width / 50 }, (_, i) => 25 + i * 50);
  return {
    top: xs.every((x) => inside(points, x, 10)),
    bottom: xs.some((x) => inside(points, x, 90)),
  };
};

for (const shape of ['wave', 'pointed']) {
  test(`a ${shape} divider keeps the section background along the top of the band and opens the bottom`, () => {
    const out = sectionsOf(
      renderSections(ctx, {}, F, [
        sec('sec-aaaa', { divider: { shape, repeats: 3 } }),
        sec('sec-bbbb'),
      ]),
    )[0];
    const width = 300;
    assert.deepEqual(bandSamples(maskPathOf(out), width), { top: true, bottom: false });
    assert.deepEqual(bandSamples(maskPathOf(out, '--divider-mask-phone'), 200), {
      top: true,
      bottom: false,
    });
  });
}

test('phone uses half the desktop repeats, rounded, at least 1', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(phoneRepeatsOf), [1, 1, 2, 2, 3, 3, 4]);
  const masks = (repeats) => {
    const out = sectionsOf(
      renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave', repeats } })]),
    )[0];
    return {
      phone: out.match(/--divider-mask-phone:(url\([^)]*\))/)[1],
      desktop: out.match(/--divider-mask:(url\([^)]*\))/)[1],
    };
  };
  assert.equal(masks(6).phone, masks(3).desktop);
  assert.equal(masks(5).phone, masks(3).desktop);
  assert.equal(masks(1).phone, masks(1).desktop);
  assert.notEqual(masks(6).phone, masks(6).desktop);
});

test('saving: picking a shape stores divider, None removes it, defaults are left out', () => {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa')]) });
  const divider = () => store.get(F, '/sections/0/divider');
  setSectionDivider(store, F, 0, { shape: 'wave' });
  assert.deepEqual(divider(), { shape: 'wave' });
  setSectionDivider(store, F, 0, { height: 5 });
  assert.deepEqual(divider(), { shape: 'wave', height: 5 });
  setSectionDivider(store, F, 0, { height: 3, repeats: 6 });
  assert.deepEqual(divider(), { shape: 'wave' });
  setSectionDivider(store, F, 0, { shape: undefined });
  assert.equal(divider(), undefined);
  assert.deepEqual(checkContent(F, store.get(F, '')), []);
});

let mount;
let unmount;
let flushSync;
let SectionPopup;
let createLive;
let setForm;
let ui;
const popupStub = { place: () => ({ left: 0, top: 0 }), drag: () => {} };
before(async () => {
  ({ Component: SectionPopup, mount, unmount, flushSync } = await load('sections/SectionPopup.svelte'));
  const { loadModule } = await import('../helpers/dom.mjs');
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ setForm, ui } = await loadModule('state/ui.svelte.js'));
});
after(() => {
  ui.viewport = 'desktop';
  ui.editFrom = '';
  editorUi.editFrom = '';
  setItemEdit({ path: '/' });
  cleanup();
});

const activePanel = (target) => target.querySelector('[role="tabpanel"]:not([aria-hidden="true"])') || target;
const labelsOf = (target) =>
  [...activePanel(target).querySelectorAll('.field__label')].map((el) => el.textContent.trim());

test('corners divider passes check, renders without an SVG mask, and overlaps the next section', () => {
  assert.deepEqual(
    checkContent(F, page([sec('sec-aaaa', { divider: { shape: 'corners', height: 3 } }), sec('sec-bbbb')])),
    [],
  );
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { divider: { shape: 'corners', height: 3 } }),
      sec('sec-bbbb'),
    ]),
  );
  assert.match(out[0], /sec--divider-corners/);
  assert.match(out[0], /--divider-h:3;/);
  assert.doesNotMatch(out[0], /--divider-mask/);
  assert.match(out[1], /sec--under-divider/);
  assert.match(out[1], /--under-divider-h:3;/);

  for (const shape of ['wave', 'curve', 'slant', 'scallop', 'jagged', 'pointed', 'rounded']) {
    const rendered = sectionsOf(
      renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape } }), sec('sec-bbbb')]),
    );
    assert.match(rendered[0], /--divider-mask:url/, shape);
    assert.doesNotMatch(rendered[0], /sec--divider-corners/, shape);
    assert.match(rendered[1], /--under-divider-h:3;/, shape);
  }
});

test('saving corners drops repeats', () => {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'wave', height: 4, repeats: 2 } })]) });
  setSectionDivider(store, F, 0, { shape: 'corners' });
  assert.deepEqual(store.get(F, '/sections/0/divider'), { shape: 'corners', height: 4 });
  assert.deepEqual(checkContent(F, store.get(F, '')), []);
});

test('the Divider tab has an on/off switch, shows 8 shapes when on, and hides Repeats for Corners', async () => {
  const { SECTION_TABS } = await import('../../src/editor/lib/section-style.js');
  assert.deepEqual(
    SECTION_TABS.map(([, label]) => label),
    ['Layout', 'Style', 'Divider'],
  );
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa')]) });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  setForm('sec-aaaa/divider');
  const app = mount(SectionPopup, {
    target,
    props: { live, bridge: null, file: F, id: 'sec-aaaa', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog = document.body.querySelector('[role="dialog"]');
  const toggle = dialog.querySelector('[role="switch"]');
  assert.ok(toggle);
  assert.equal(toggle.checked, false);
  assert.deepEqual(labelsOf(dialog), ['Divider']);
  assert.equal(activePanel(dialog).querySelectorAll('[role="radio"]').length, 0);
  unmount(app);

  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'wave' } })]) });
  const live2 = createLive(store);
  setForm('sec-aaaa/divider');
  const app2 = mount(SectionPopup, {
    target,
    props: { live: live2, bridge: null, file: F, id: 'sec-aaaa', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog2 = document.body.querySelector('[role="dialog"]');
  assert.equal(dialog2.querySelector('[role="switch"]').checked, true);
  const tiles = [...activePanel(dialog2).querySelectorAll('[role="radio"]')].map((el) => el.textContent.trim());
  assert.deepEqual(tiles, [
    'Wave',
    'Curve',
    'Slant',
    'Scallop',
    'Jagged',
    'Pointed',
    'Rounded',
    'Corners',
  ]);
  assert.deepEqual(labelsOf(dialog2), ['Divider', 'Height (rows)', 'Repeats']);
  const picked = [...activePanel(dialog2).querySelectorAll('[role="radio"][aria-checked="true"]')].map((el) =>
    el.textContent.trim(),
  );
  assert.deepEqual(picked, ['Wave']);
  unmount(app2);

  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'corners', height: 4 } })]) });
  const live3 = createLive(store);
  setForm('sec-aaaa/divider');
  const app3 = mount(SectionPopup, {
    target,
    props: { live: live3, bridge: null, file: F, id: 'sec-aaaa', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog3 = document.body.querySelector('[role="dialog"]');
  assert.equal(dialog3.querySelector('[role="switch"]').checked, true);
  assert.deepEqual(labelsOf(dialog3), ['Divider', 'Height (rows)']);
  const pickedCorners = [...activePanel(dialog3).querySelectorAll('[role="radio"][aria-checked="true"]')].map((el) =>
    el.textContent.trim(),
  );
  assert.deepEqual(pickedCorners, ['Corners']);
  unmount(app3);
  target.remove();
});

test('the Style tab ends at the background and has no divider fields', () => {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'wave' } })]) });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  setForm('sec-aaaa/style');
  const app = mount(SectionPopup, {
    target,
    props: { live, bridge: null, file: F, id: 'sec-aaaa', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  const dialog = document.body.querySelector('[role="dialog"]');
  assert.ok(activePanel(dialog).textContent.includes('Background image'));
  assert.ok(!labelsOf(dialog).includes('Shape'));
  assert.ok(!labelsOf(dialog).includes('Height (rows)'));
  unmount(app);
  target.remove();
});

test('checkContent accepts no phone divider and phone.divider.height 1, 3 and 8', () => {
  assert.deepEqual(checkContent(F, page([sec('sec-aaaa', { divider: { shape: 'wave' } })])), []);
  for (const height of [1, 3, 8])
    assert.deepEqual(
      checkContent(
        F,
        page([sec('sec-aaaa', { divider: { shape: 'wave' }, phone: { divider: { height } } })]),
      ),
      [],
    );
});

test('checkContent rejects phone.divider.height 0, -1, 1.5, a string, unknown keys, a non-object phone.divider, and phone.divider without a divider', () => {
  const problems = (section) => checkContent(F, page([sec('sec-aaaa', section)])).join('\n');
  for (const height of [0, -1, 1.5, '2'])
    assert.match(
      problems({ divider: { shape: 'wave' }, phone: { divider: { height } } }),
      /"phone\.divider\.height" must be a whole number from 1/,
    );
  assert.match(
    problems({ divider: { shape: 'wave' }, phone: { divider: { height: 2, shape: 'wave' } } }),
    /"shape" is not a phone\.divider key/,
  );
  assert.match(
    problems({ divider: { shape: 'wave' }, phone: { divider: 2 } }),
    /"phone\.divider" must be an object/,
  );
  assert.match(problems({ phone: { divider: { height: 2 } } }), /"phone\.divider" requires a divider/);
});

test('without a phone override, the rendered section and the following section emit only the existing divider variables', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { divider: { shape: 'wave', height: 5 } }),
      sec('sec-bbbb'),
    ]),
  );
  assert.match(out[0], /--divider-h:5;/);
  assert.doesNotMatch(out[0], /--divider-h-phone/);
  assert.match(out[1], /--under-divider-h:5;/);
  assert.doesNotMatch(out[1], /--under-divider-h-phone/);
});

test('with desktop height 5 and phone height 2, the section and the next visible section emit phone divider variables, including the first footer section', () => {
  const sections = [
    sec('sec-aaaa', {
      divider: { shape: 'wave', height: 5 },
      phone: { divider: { height: 2 } },
    }),
    sec('sec-bbbb', { enabled: false }),
    sec('sec-cccc'),
  ];
  const out = sectionsOf(renderSections(ctx, {}, F, sections));
  assert.match(out[0], /--divider-h:5;/);
  assert.match(out[0], /--divider-h-phone:2;/);
  assert.match(out[1], /--under-divider-h:5;/);
  assert.match(out[1], /--under-divider-h-phone:2;/);
  const footer = sectionsOf(
    renderSections(ctx, {}, FOOTER, [sec('sec-foot')], {
      above: sections[0],
    }),
  );
  assert.match(footer[0], /--under-divider-h:5;/);
  assert.match(footer[0], /--under-divider-h-phone:2;/);
});

test('compiled CSS: phone bottom padding, masked and corners divider shapes, third/half/full min-heights, and the next section top padding and negative top margin use the phone values with fallbacks; desktop uses the desktop values', () => {
  const styles = path.join(fileURLToPath(new URL('../..', import.meta.url)), 'src/client/styles');
  const css = sass.compile(path.join(styles, '_layout.scss'), { loadPaths: [styles] }).css;
  const phoneAt = css.lastIndexOf('@media (width <= 760px)');
  assert.ok(phoneAt > 0);
  const desktop = css.slice(0, phoneAt);
  const phone = css.slice(phoneAt);
  assert.match(desktop, /--divider-h-now:\s*var\(--divider-h,\s*0\)/);
  assert.match(desktop, /--under-divider-h-now:\s*var\(--under-divider-h,\s*0\)/);
  assert.match(desktop, /padding-bottom:\s*calc\(\(var\(--space-below,\s*0\) \+ var\(--divider-h-now\)\)/);
  assert.match(desktop, /mask-size:[^}]*var\(--divider-h-now\)/);
  assert.match(desktop, /-webkit-mask-size:[^}]*var\(--divider-h-now\)/);
  assert.match(desktop, /border-bottom-left-radius:\s*calc\(var\(--divider-h-now\)/);
  assert.match(desktop, /min-height:\s*calc\(var\(--sec-h\) \+ var\(--divider-h-now\)/);
  assert.match(desktop, /margin-top:\s*calc\(-1 \* var\(--under-divider-h-now\)/);
  assert.match(desktop, /padding-top:\s*calc\(\(var\(--section-space,\s*0\) \+ var\(--under-divider-h-now\)\)/);
  assert.doesNotMatch(desktop, /--divider-h-phone/);
  assert.match(phone, /--divider-h-now:\s*var\(--divider-h-phone,\s*var\(--divider-h,\s*0\)\)/);
  assert.match(phone, /--under-divider-h-now:\s*var\(--under-divider-h-phone,\s*var\(--under-divider-h,\s*0\)\)/);
  assert.match(
    phone,
    /padding-bottom:\s*calc\(\s*\(var\(--space-below-phone,\s*var\(--space-below,\s*0\)\) \+ var\(--divider-h-now\)\)/,
  );
  assert.match(phone, /min-height:\s*calc\(33\.333svh \+ var\(--divider-h-now\)/);
  assert.match(phone, /min-height:\s*calc\(50svh \+ var\(--divider-h-now\)/);
  assert.match(phone, /min-height:\s*calc\(100svh \+ var\(--divider-h-now\)/);
  assert.match(
    phone,
    /padding-top:\s*calc\(\s*\(var\(--section-space-phone,\s*var\(--section-space,\s*0\)\) \+ var\(--under-divider-h-now\)\)/,
  );
});

const numberByLabel = (dialog, label) => {
  const field = [...dialog.querySelectorAll('.field')].find((f) =>
    f.querySelector('.field__label')?.textContent.trim().startsWith(label),
  );
  return field?.querySelector('input[type="number"]');
};

function openDivider(section, { viewport = 'desktop' } = {}) {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa', section)]) });
  const live = createLive(store);
  ui.viewport = viewport;
  setForm('sec-aaaa/divider');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionPopup, {
    target,
    props: { live, bridge: null, file: F, id: 'sec-aaaa', popup: popupStub, onclose: () => {} },
  });
  flushSync();
  return {
    store,
    live,
    dialog: document.body.querySelector('[role="dialog"]'),
    done() {
      unmount(app);
      target.remove();
      ui.viewport = 'desktop';
    },
  };
}

test('Divider tab, Desktop: Height (rows) writes only divider.height', () => {
  const { store, dialog, done } = openDivider({ divider: { shape: 'wave', height: 5 } });
  try {
    assert.ok(labelsOf(dialog).includes('Height (rows)'));
    const input = numberByLabel(dialog, 'Height (rows)');
    assert.equal(input.value, '5');
    input.value = '4';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    assert.equal(store.get(F, '/sections/0/divider/height'), 4);
    assert.equal(store.get(F, '/sections/0/phone'), undefined);
  } finally {
    done();
  }
});

test('Divider tab, Phone: Phone height (rows) initially shows the desktop value, writes only phone.divider.height, stores 3 as an explicit value, and reset removes only the phone height', () => {
  const { store, dialog, done } = openDivider(
    { divider: { shape: 'wave', height: 5 } },
    { viewport: 'phone' },
  );
  try {
    assert.ok(labelsOf(dialog).includes('Phone height (rows)'));
    const input = numberByLabel(dialog, 'Phone height (rows)');
    assert.equal(input.value, '5');
    assert.equal(dialog.querySelector('button[aria-label="Reset phone divider height"]'), null);
    input.value = '3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    assert.equal(store.get(F, '/sections/0/divider/height'), 5);
    assert.equal(store.get(F, '/sections/0/phone/divider/height'), 3);
    const reset = dialog.querySelector('button[aria-label="Reset phone divider height"]');
    assert.ok(reset);
    assert.equal(reset.getAttribute('title'), 'Reset phone divider height (follow the desktop)');
    reset.dispatchEvent(new Event('click', { bubbles: true }));
    flushSync();
    assert.equal(store.get(F, '/sections/0/phone/divider/height'), undefined);
    assert.equal(store.get(F, '/sections/0/divider/height'), 5);
    assert.equal(numberByLabel(dialog, 'Phone height (rows)').value, '5');
  } finally {
    done();
  }
});

test('changing shape keeps the phone height; removing the divider removes its phone height, preserves other phone settings, removes an empty phone object, and one undo restores both', () => {
  const store = createStore();
  store.load({
    [F]: page([
      sec('sec-aaaa', {
        divider: { shape: 'wave', height: 5 },
        phone: { spaceBelow: 1, divider: { height: 2 } },
      }),
    ]),
  });
  setSectionDivider(store, F, 0, { shape: 'slant' });
  assert.equal(store.get(F, '/sections/0/divider/shape'), 'slant');
  assert.equal(store.get(F, '/sections/0/phone/divider/height'), 2);
  setSectionDivider(store, F, 0, { shape: undefined });
  assert.equal(store.get(F, '/sections/0/divider'), undefined);
  assert.equal(store.get(F, '/sections/0/phone/divider'), undefined);
  assert.equal(store.get(F, '/sections/0/phone/spaceBelow'), 1);
  store.undo();
  assert.equal(store.get(F, '/sections/0/divider/shape'), 'slant');
  assert.equal(store.get(F, '/sections/0/phone/divider/height'), 2);

  store.load({
    [F]: page([
      sec('sec-aaaa', {
        divider: { shape: 'wave' },
        phone: { divider: { height: 2 } },
      }),
    ]),
  });
  setSectionDivider(store, F, 0, { shape: undefined });
  assert.equal(store.get(F, '/sections/0/phone'), undefined);
});

test('editing and resetting the phone divider height of a source-bound section changes the same source section as its desktop divider', () => {
  const PAGE = 'pages/pag-peop.json';
  const SOURCE = 'sources/people.json';
  const store = createStore();
  store.load({
    'site.json': { version: 1, lang: 'en' },
    'routes.json': {
      version: 1,
      routes: { '/': 'pag-home', '/people/[person]/': { page: 'pag-peop', source: 'people' } },
    },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] },
    [PAGE]: {
      version: 1,
      kind: 'page',
      id: 'pag-peop',
      main: 'wdg-main',
      sections: [
        {
          id: 'sec-main',
          widgets: [
            {
              id: 'wdg-main',
              type: 'text',
              title: 'Main',
              source: {
                mode: 'url',
                where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
              },
            },
          ],
        },
        { id: 'sec-from', from: { property: 'article' } },
      ],
    },
    [SOURCE]: {
      version: 1,
      items: [
        {
          id: 'itm-ada1',
          name: 'Ada',
          article: {
            id: 'sec-art',
            widgets: [],
            divider: { shape: 'wave', height: 5 },
          },
        },
      ],
    },
    'sources/people.schema.json': {
      version: 1,
      title: 'name',
      properties: [
        { key: 'name', type: 'text', label: 'Name' },
        { key: 'article', type: 'section', label: 'Article' },
      ],
    },
  });
  const live = createLive(store);
  const route = live.routes.find((r) => r.album?.id === 'itm-ada1');
  assert.ok(route?.path);
  setItemEdit({ path: route.path });
  editorUi.editFrom = 'article';
  ui.editFrom = 'article';
  setSectionDivider(store, PAGE, 1, { height: 4 });
  assert.equal(store.get(SOURCE, '/items/0/article/divider/height'), 4);
  assert.equal(store.get(PAGE, '/sections/0/divider'), undefined);
  writeFormField(
    live,
    {
      file: PAGE,
      ptr: '/sections/1/phone/divider/height',
      pointer: '/phone/divider/height',
      write: 'divider',
    },
    2,
  );
  assert.equal(store.get(SOURCE, '/items/0/article/phone/divider/height'), 2);
  assert.equal(store.get(SOURCE, '/items/0/article/divider/height'), 4);
  assert.equal(store.get(PAGE, '/sections/0/phone'), undefined);
  setPhoneDividerHeight(store, PAGE, 1, undefined);
  assert.equal(store.get(SOURCE, '/items/0/article/phone'), undefined);
  assert.equal(store.get(SOURCE, '/items/0/article/divider/height'), 4);
  editorUi.editFrom = '';
  ui.editFrom = '';
  setItemEdit({ path: '/' });
});
