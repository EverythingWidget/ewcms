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
  measureDocument,
  readMapping,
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
