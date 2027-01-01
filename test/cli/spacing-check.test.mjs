import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { tempDir } from '../helpers/temp-dir.mjs';
import {
  compareMeasurements,
  fileSafe,
  measureDocument,
  pageSlug,
  readMapping,
  shotStem,
  spacingCheck,
} from '../../src/cli/spacing-check.mjs';

const MODULE = fileURLToPath(new URL('../../src/cli/spacing-check.mjs', import.meta.url));

function box(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function widget(b, items = []) {
  return { box: b, items };
}

function section({ height, top, bottom, cell = 10, widgets = [], buttons = [] }) {
  return { height, top, bottom, cell, widgets, buttons };
}

function stubDom(html, layout) {
  const { document, window } = parseHTML(html);
  const styles = new Map();
  const apply = (el, spec) => {
    const b = spec.box;
    el.getBoundingClientRect = () => ({
      x: b.left,
      y: b.top,
      left: b.left,
      top: b.top,
      right: b.left + b.width,
      bottom: b.top + b.height,
      width: b.width,
      height: b.height,
      toJSON() {
        return this;
      },
    });
    styles.set(el, spec);
    for (const child of spec.children || []) {
      const node = typeof child.sel === 'string' ? el.querySelector(child.sel) : child.el;
      if (node) apply(node, child);
    }
  };
  for (const spec of layout) {
    const el = document.querySelector(spec.sel);
    if (el) apply(el, spec);
  }
  window.getComputedStyle = (el) => {
    const spec = styles.get(el) || {};
    return {
      display: spec.display || (el.hidden ? 'none' : 'block'),
      visibility: spec.visibility || 'visible',
      getPropertyValue: (name) => (name === '--cell' ? spec.cell || '10px' : ''),
    };
  };
  return document;
}

function site() {
  const root = tempDir('spacing-check-');
  fs.mkdirSync(path.join(root, 'content'));
  fs.writeFileSync(
    path.join(root, 'content', 'routes.json'),
    JSON.stringify({ version: 1, routes: { '/': 'pag-home' } }),
  );
  return root;
}

test('a thin visible line is included in the section top and bottom; hidden widgets are not', () => {
  const doc = stubDom(
    `<main data-router-view>
      <section class="sec">
        <div class="wgt" id="text"></div>
        <div class="wgt" id="line"></div>
        <div class="wgt" id="gone" hidden></div>
      </section>
    </main>`,
    [
      {
        sel: 'section.sec',
        box: box(0, 0, 400, 200),
        cell: '10px',
        children: [
          { sel: '#text', box: box(20, 40, 100, 30) },
          { sel: '#line', box: box(20, 180, 200, 1) },
          { sel: '#gone', box: box(20, 10, 50, 50) },
        ],
      },
    ],
  );
  const measured = measureDocument(doc, { kind: 'build' });
  assert.equal(measured.sections.length, 1);
  assert.equal(measured.sections[0].top, 40);
  assert.equal(measured.sections[0].bottom, 19);
  assert.equal(measured.sections[0].widgets.length, 2);
});

test('a later pair of widgets that touch in the build but are separated in the reference is reported even when earlier pairs match', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [
          widget(box(0, 0, 40, 40)),
          widget(box(60, 0, 40, 40)),
          widget(box(0, 80, 40, 40)),
          widget(box(60, 80, 40, 40)),
        ],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [
          widget(box(0, 0, 40, 40)),
          widget(box(60, 0, 40, 40)),
          widget(box(0, 80, 40, 40)),
          widget(box(40, 80, 40, 40)),
        ],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'widget 2-3 right'));
  assert.equal(
    differences.some((d) => d.item === 'widget 0-1 right'),
    false,
  );
});

test('vertical neighbours that touch in the build but are separated in the reference are reported', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 40, 40)), widget(box(0, 60, 40, 40))],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 40, 40)), widget(box(0, 40, 40, 40))],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'widget 0-1 below'));
});

test('List items that touch in the build but are separated in the reference are reported', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 200, 80), [box(0, 0, 40, 40), box(60, 0, 40, 40)])],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 200, 80), [box(0, 0, 40, 40), box(40, 0, 40, 40)])],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'item 0-1 right'));
});

test('footer sections are compared', () => {
  const reference = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 40, 40))] }),
    ],
    footer: [section({ height: 80, top: 8, bottom: 8, widgets: [widget(box(0, 8, 40, 40))] })],
  };
  const build = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 40, 40))] }),
    ],
    footer: [section({ height: 120, top: 8, bottom: 8, widgets: [widget(box(0, 8, 40, 40))] })],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.section.startsWith('footer') && d.item === 'height'));
});

test('explicit mapping pairs the chosen pages and sections', () => {
  const root = site();
  const file = path.join(root, 'map.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      pages: [
        {
          reference: '/old/',
          build: '/new/',
          sections: [{ reference: 1, build: 0 }],
        },
      ],
    }),
  );
  const mapping = readMapping(file);
  assert.equal(mapping.pages[0].reference, '/old/');
  assert.equal(mapping.pages[0].build, '/new/');
  const reference = {
    sections: [
      section({ height: 50, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] }),
      section({ height: 90, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] }),
    ],
    footer: [],
  };
  const build = {
    sections: [section({ height: 90, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] })],
    footer: [],
  };
  const { differences, unmatched } = compareMeasurements(reference, build, {
    page: '/new/',
    viewport: 'desktop',
    sections: mapping.pages[0].sections,
  });
  assert.deepEqual(differences, []);
  assert.ok(unmatched.some((u) => u.item === 'section' && u.side === 'reference'));
});

test('extra or missing sections and widgets are reported', () => {
  const reference = {
    sections: [
      section({
        height: 100,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 10, 20, 20)), widget(box(40, 10, 20, 20))],
      }),
      section({ height: 80, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 100,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 10, 20, 20))],
      }),
    ],
    footer: [],
  };
  const { unmatched } = compareMeasurements(reference, build, { page: '/', viewport: 'phone' });
  assert.ok(unmatched.some((u) => u.item === 'section' && u.side === 'reference'));
  assert.ok(unmatched.some((u) => u.item === 'widget 1' && u.side === 'reference'));
});

test('differences within tolerance are not reported; larger ones are', () => {
  const reference = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const within = {
    sections: [
      section({ height: 108, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const over = {
    sections: [
      section({ height: 120, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  assert.deepEqual(
    compareMeasurements(reference, within, { page: '/', viewport: 'desktop' }).differences,
    [],
  );
  const { differences } = compareMeasurements(reference, over, { page: '/', viewport: 'desktop' });
  assert.ok(differences.some((d) => d.item === 'height' && d.difference === 20));
});

test('invalid mapping fails with an error rather than a successful report', async () => {
  const root = site();
  fs.writeFileSync(path.join(root, 'map.json'), '{');
  const code = await spacingCheck(root, [
    '--reference',
    'http://example.test',
    '--map',
    'map.json',
  ]);
  assert.equal(code, 2);
});

test('an empty measurement fails with an error rather than a successful report', () => {
  assert.throws(
    () => compareMeasurements({ sections: [], footer: [] }, { sections: [], footer: [] }),
    /empty measurement/,
  );
});

test('missing Playwright fails with an error rather than a successful report', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test'], {
    loadPlaywright: async () => null,
  });
  assert.equal(code, 2);
});

test('importing the module does not load Playwright', () => {
  const r = spawnSync(
    process.execPath,
    [
      '-e',
      `await import(${JSON.stringify(pathToFileURL(MODULE).href)});
       const { createRequire } = await import('node:module');
       const req = createRequire(${JSON.stringify(MODULE)});
       const hit = Object.keys(req.cache).some((k) => k.includes('playwright'));
       if (hit) process.exit(1);`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function measuredSection({ id, height = 100, pageBox = { x: 0, y: 80, width: 400, height: 100 } }) {
  return {
    ...section({ height, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    id,
    box: pageBox,
  };
}

function fakePlaywright({ reference, build, shots }) {
  const makePage = () => {
    let url = '';
    const page = {
      async goto(next) {
        url = next;
        return { ok: () => true, status: () => 200 };
      },
      async setViewportSize() {},
      async close() {},
      async setContent() {},
      async waitForFunction() {},
      async evaluate(fn, arg) {
        if (arg?.source) return arg.opts?.kind === 'reference' ? reference : build;
        const src = Function.prototype.toString.call(fn);
        if (src.includes('scrollTo')) return;
        if (src.includes('visibility')) {
          shots?.hidden.push(arg);
          return;
        }
        if (src.includes('data-header')) return { x: 0, y: 0, width: 400, height: 60 };
        if (src.includes('naturalWidth')) return 400;
        if (src.includes('scrollWidth')) return { width: 800, height: 100 };
        if (src.includes('style.width')) return;
        return undefined;
      },
      async screenshot(opts = {}) {
        shots?.calls.push({ url, ...opts });
        if (opts.path)
          fs.writeFileSync(opts.path, opts.type === 'jpeg' ? Buffer.from('jpeg') : PNG);
      },
    };
    return page;
  };
  return {
    chromium: {
      async launch() {
        return {
          async newContext() {
            return { newPage: async () => makePage() };
          },
          async newPage() {
            return makePage();
          },
          async close() {},
        };
      },
    },
  };
}

function matchingSides({ id = 'hero', height = 100 } = {}) {
  const measured = {
    sections: [measuredSection({ id, height })],
    footer: [],
  };
  return { reference: measured, build: { ...measured, sections: [...measured.sections] } };
}

async function withLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    const code = await fn();
    return { code, text: lines.join('\n') };
  } finally {
    console.log = orig;
  }
}

test('--shots needs a dir', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test', '--shots']);
  assert.equal(code, 2);
});

test('--jpeg-quality outside 1-100 exits 2', async () => {
  const root = site();
  assert.equal(
    await spacingCheck(root, ['--reference', 'http://example.test', '--jpeg-quality', '0']),
    2,
  );
  assert.equal(
    await spacingCheck(root, ['--reference', 'http://example.test', '--jpeg-quality', '101']),
    2,
  );
});

test('--full-page without --shots exits 2', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test', '--full-page']);
  assert.equal(code, 2);
});

test('file names: route / and /over-ons/ with section ids', () => {
  assert.equal(pageSlug('/'), 'home');
  assert.equal(pageSlug('/over-ons/'), 'over-ons');
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/', n: 0, section: 'hero' }),
    'desktop-home-0-hero',
  );
  assert.equal(
    shotStem({ viewport: 'phone', page: '/over-ons/', n: 1, section: 'about' }),
    'phone-over-ons-1-about',
  );
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/', n: 0, section: 'sec-foot', footer: true }),
    'desktop-footer-0-sec-foot',
  );
  assert.equal(fileSafe('hero/main?'), 'hero-main');
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/over ons/', n: 0, section: 'a b' }),
    'desktop-over-ons-0-a-b',
  );
});

test('mapping hide is read and validated; absent is fine', () => {
  const root = site();
  const file = path.join(root, 'map.json');
  fs.writeFileSync(file, JSON.stringify({ pages: [{ reference: '/', build: '/' }] }));
  assert.equal(readMapping(file).hide, undefined);
  fs.writeFileSync(file, JSON.stringify({ hide: { reference: ['.cookie'], build: ['#banner'] } }));
  assert.deepEqual(readMapping(file).hide, { reference: ['.cookie'], build: ['#banner'] });
  fs.writeFileSync(file, JSON.stringify({ hide: { reference: '.cookie' } }));
  assert.throws(() => readMapping(file), /hide\.reference must be an array of strings/);
  fs.writeFileSync(file, JSON.stringify({ hide: { build: [1] } }));
  assert.throws(() => readMapping(file), /hide\.build must be an array of strings/);
});

test('a row with a shot prints its pair path; JSON has shot; without --shots output is unchanged', async () => {
  const root = site();
  const sides = {
    reference: {
      sections: [measuredSection({ id: 'hero', height: 100 })],
      footer: [],
    },
    build: {
      sections: [measuredSection({ id: 'hero', height: 140 })],
      footer: [],
    },
  };
  const shotsDir = path.join(root, 'shots');
  const fake = fakePlaywright({ ...sides, shots: { calls: [], hidden: [] } });
  const withShots = await withLog(() =>
    spacingCheck(
      root,
      ['--reference', 'http://example.test', '--shots', shotsDir, '--json', 'report.json'],
      { loadPlaywright: async () => fake },
    ),
  );
  const pair = path.join(shotsDir, 'desktop-home-0-hero-pair.jpg');
  assert.equal(withShots.code, 1);
  assert.match(withShots.text, new RegExp(pair.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const json = JSON.parse(fs.readFileSync(path.join(root, 'report.json'), 'utf8'));
  const row = json.differences.find((d) => d.item === 'height');
  assert.deepEqual(row.shot, {
    reference: path.join(shotsDir, 'desktop-home-0-hero-ref.png'),
    build: path.join(shotsDir, 'desktop-home-0-hero-build.png'),
    pair,
  });

  const without = await withLog(() =>
    spacingCheck(root, ['--reference', 'http://example.test', '--json', 'plain.json'], {
      loadPlaywright: async () => fakePlaywright(sides),
    }),
  );
  assert.equal(without.code, 1);
  assert.equal(without.text.includes('-pair.jpg'), false);
  const plain = JSON.parse(fs.readFileSync(path.join(root, 'plain.json'), 'utf8'));
  assert.equal(plain.differences.find((d) => d.item === 'height').shot, undefined);
});

test('--shots requests one crop per matched section per viewport plus the three header widths, and none without --shots', async () => {
  const root = site();
  const sides = matchingSides();
  const shots = { calls: [], hidden: [] };
  const shotsDir = path.join(root, 'shots');
  const code = await spacingCheck(
    root,
    ['--reference', 'http://example.test', '--shots', shotsDir],
    { loadPlaywright: async () => fakePlaywright({ ...sides, shots }) },
  );
  assert.equal(code, 0);
  const crops = shots.calls.filter((c) => c.clip && String(c.path).endsWith('.png'));
  const sectionCrops = crops.filter((c) => !path.basename(c.path).startsWith('header-'));
  const headerCrops = crops.filter((c) => path.basename(c.path).startsWith('header-'));
  assert.equal(sectionCrops.length, 4);
  assert.equal(headerCrops.length, 6);
  assert.deepEqual(headerCrops.map((c) => path.basename(c.path)).sort(), [
    'header-1024-build.png',
    'header-1024-ref.png',
    'header-1280-build.png',
    'header-1280-ref.png',
    'header-1440-build.png',
    'header-1440-ref.png',
  ]);

  const none = { calls: [], hidden: [] };
  const plain = await spacingCheck(root, ['--reference', 'http://example.test'], {
    loadPlaywright: async () => fakePlaywright({ ...sides, shots: none }),
  });
  assert.equal(plain, 0);
  assert.equal(none.calls.length, 0);
});
