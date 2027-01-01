/* global document, getComputedStyle */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { importSquarespace } from '../../src/cli/import-squarespace.mjs';
import { collectTokens } from '../../src/cli/squarespace/tokens.mjs';
import { cellSize } from '../../src/cli/squarespace/grid.mjs';
import { build, checkContentOf, preview } from '../../src/cli/cli.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { vmPlaywright } from '../helpers/vm-playwright.mjs';

const FIX = fileURLToPath(new URL('../fixtures/squarespace/inventory', import.meta.url));
const DEFAULT_SITE = fileURLToPath(new URL('../../default-site', import.meta.url));
const GUIDE = fileURLToPath(new URL('../../docs/agents.md', import.meta.url));

function copySite() {
  const root = tempDir('sqs-layout-');
  fs.cpSync(DEFAULT_SITE, root, { recursive: true });
  return root;
}

function copyInventory() {
  const dir = tempDir('sqs-layout-inv-');
  fs.cpSync(FIX, dir, { recursive: true });
  return dir;
}

function read(root, rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function box(x, y, width, height) {
  return { x, y, width, height };
}

function withBoxes(inventory, paint) {
  const next = structuredClone(inventory);
  paint(next);
  return next;
}

async function draftInventory(inventory) {
  const root = copySite();
  const dir = copyInventory();
  fs.writeFileSync(path.join(dir, 'inventory.json'), `${JSON.stringify(inventory, null, 2)}\n`);
  const code = await importSquarespace(root, ['squarespace', '--from', dir, '--lang', 'nl']);
  return { code, root, dir };
}

function homePage(root) {
  const routes = read(root, 'content/routes.json');
  return read(root, `content/nl/pages/${routes.routes['/']}.json`);
}

function unusedPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen({ port: 0, host: '127.0.0.1' }, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function parseCell(raw) {
  return Number(String(raw || '').replace(/px$/i, ''));
}

async function readBuiltCells(root) {
  const port = await unusedPort();
  const server = await preview(root, { port });
  const launch = { headless: true };
  if (process.env.CHROME) launch.executablePath = process.env.CHROME;
  const browser = await chromium.launch(launch);
  try {
    const out = {};
    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'phone', width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
      out[viewport.name] = await page.evaluate(() => {
        const contained = document.querySelector('.sec:not(.sec--full)');
        const full = document.querySelector('.sec--full');
        const cellOf = (el) => (el ? getComputedStyle(el).getPropertyValue('--cell').trim() : '');
        return { contained: cellOf(contained), full: cellOf(full) };
      });
      await page.close();
    }
    return out;
  } finally {
    await browser.close();
    await server.close();
  }
}

function paintHome(inv, extra) {
  const page = inv.pages.find((p) => p.path === '/');
  const home = page.sections[0];
  home.box = {
    desktop: box(0, 100, 1440, 400),
    phone: box(0, 80, 390, 360),
  };
  home.padding = {
    desktop: { top: 20, bottom: 20 },
    phone: { top: 16, bottom: 16 },
  };
  home.fullWidth = { desktop: false, phone: false };
  home.contentLeft = { desktop: 144, phone: 16 };
  extra?.(page, home, inv);
  return inv;
}

test('cellSize matches --cell read from a built default-site section', async () => {
  const root = copySite();
  const homeFile = path.join(root, 'content', 'en', 'pages', 'pag-home.json');
  const home = JSON.parse(fs.readFileSync(homeFile, 'utf8'));
  home.sections[1].width = 'full';
  fs.writeFileSync(homeFile, `${JSON.stringify(home, null, 2)}\n`);
  await build(root, { images: false });
  const built = await readBuiltCells(root);
  const theme = JSON.parse(fs.readFileSync(path.join(root, 'content', 'theme.json'), 'utf8'));
  const layout = {
    containedCols: theme.layout.containedCols,
    maxWidth: theme.layout.maxWidth,
  };
  assert.equal(cellSize({ viewport: 1440, fullWidth: false, ...layout }), parseCell(built.desktop.contained));
  assert.equal(cellSize({ viewport: 1440, fullWidth: true, ...layout }), parseCell(built.desktop.full));
  assert.equal(cellSize({ viewport: 390, fullWidth: false, ...layout }), parseCell(built.phone.contained));
  assert.equal(cellSize({ viewport: 390, fullWidth: true, ...layout }), parseCell(built.phone.full));
});

test('a block 3 cells below the content top gets row 4; content top gets row 1', async () => {
  const cell = 9.59375;
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 96, 160, 32),
      };
      home.blocks[1].box = {
        desktop: box(144, 120 + 3 * cell, 200, 40),
        phone: box(16, 96 + 3 * 5.9666666667, 160, 32),
      };
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const widgets = homePage(root).sections[0].widgets;
  const top = widgets.find((w) => w.type === 'text' && w.body?.[0]?.text?.[0]?.t === 'Welcome');
  const image = widgets.find((w) => w.type === 'image' && w.src === 'hero.png');
  assert.equal(top.layout.base.row, 1);
  assert.equal(image.layout.base.row, 4);
});

test('phone order reversed from desktop writes layout.phone on every block of that section', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.blocks = home.blocks.slice(0, 2);
      home.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 200, 160, 32),
      };
      home.blocks[1].box = {
        desktop: box(400, 180, 200, 80),
        phone: box(16, 100, 160, 64),
      };
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const widgets = homePage(root).sections[0].widgets;
  assert.equal(widgets.length, 2);
  for (const widget of widgets) assert.ok(widget.layout.phone, widget.id);
  const text = widgets.find((w) => w.type === 'text');
  const image = widgets.find((w) => w.type === 'image');
  assert.ok(text.layout.phone.row > image.layout.phone.row);
});

test('a list section gets col and span from its box', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    const list = inv.pages.find((p) => p.path === '/').sections.find((s) => s.id === 'sec-list');
    list.box = {
      desktop: box(0, 520, 1440, 300),
      phone: box(0, 460, 390, 280),
    };
    list.padding = {
      desktop: { top: 20, bottom: 20 },
      phone: { top: 16, bottom: 16 },
    };
    list.fullWidth = { desktop: false, phone: false };
    list.contentLeft = { desktop: 144, phone: 16 };
    list.blocks[0].box = {
      desktop: box(144, 560, 288, 120),
      phone: box(16, 500, 179, 100),
    };
    list.blocks[0].parts = {
      title: {
        desktop: box(144, 540, 288, 20),
        phone: box(16, 476, 179, 20),
      },
      list: {
        desktop: box(144, 560, 288, 120),
        phone: box(16, 500, 179, 100),
      },
      button: {
        desktop: box(144, 700, 96, 40),
        phone: box(16, 620, 80, 36),
      },
    };
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const listSection = homePage(root).sections.find((s) => s.widgets.some((w) => w.type === 'list' && w.config?.arrangement === 'carousel'));
  const list = listSection.widgets.find((w) => w.type === 'list');
  assert.equal(list.layout.base.col, 1);
  assert.equal(list.layout.base.span, Math.round(288 / 9.59375));
});

test('button and image rows come from box height', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.blocks.find((b) => b.id === 'img1').box = {
        desktop: box(144, 180, 200, 48),
        phone: box(16, 160, 160, 30),
      };
      home.blocks.find((b) => b.id === 'btn1').box = {
        desktop: box(144, 240, 120, 29),
        phone: box(16, 210, 100, 20),
      };
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const widgets = homePage(root).sections[0].widgets;
  const image = widgets.find((w) => w.type === 'image' && w.src === 'hero.png');
  const button = widgets.find((w) => w.type === 'button' && w.label === 'Contact');
  assert.equal(image.size, 'rows');
  assert.equal(image.layout.base.rows, Math.round(48 / 9.59375));
  assert.equal(image.layout.phone.rows, Math.round(30 / 5.953125));
  assert.equal(button.size, 'rows');
  assert.equal(button.layout.base.rows, Math.ceil(29 / 9.59375));
  assert.equal(button.layout.phone.rows, Math.ceil(20 / 5.953125));
});

test('spaceBelow subtracts divider rows only with a divider', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (page, home) => {
      home.blocks = [
        {
          ...home.blocks[0],
          box: {
            desktop: box(144, 120, 200, 40),
            phone: box(16, 96, 160, 32),
          },
        },
      ];
      home.box.desktop = box(0, 100, 1440, 60 + 4 * 9.59375);
      const contact = inv.pages.find((p) => p.path === '/contact/').sections[0];
      contact.divider = null;
      contact.box = {
        desktop: box(0, 100, 1440, 60 + 4 * 9.59375),
        phone: box(0, 80, 390, 200),
      };
      contact.padding = {
        desktop: { top: 20, bottom: 20 },
        phone: { top: 16, bottom: 16 },
      };
      contact.fullWidth = { desktop: false, phone: false };
      contact.contentLeft = { desktop: 144, phone: 16 };
      contact.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 96, 160, 32),
      };
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const home = homePage(root);
  assert.equal(home.sections[0].spaceBelow, 0);
  assert.equal(home.sections[0].divider.height, 10);
  assert.equal(home.sections[0].phone.divider.height, 10);
  const routes = read(root, 'content/routes.json');
  const contact = read(root, `content/nl/pages/${routes.routes['/contact/']}.json`);
  assert.equal(contact.sections[0].spaceBelow, 4);
});

test('2vw divider writes the same rows subtracted from spaceBelow', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.divider = { type: 'wavy', height: { unit: 'vw', value: 2 }, width: 20 };
      home.blocks = [
        {
          ...home.blocks[0],
          box: {
            desktop: box(144, 120, 200, 40),
            phone: box(16, 96, 160, 32),
          },
        },
      ];
      home.box.desktop = box(0, 100, 1440, 60 + 8 * 9.59375);
      home.box.phone = box(0, 80, 390, 48 + 6 * 5.953125);
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const section = homePage(root).sections[0];
  assert.equal(section.divider.height, 3);
  assert.equal(section.phone.divider.height, 1);
});

test('a block without a box keeps its earlier layout and is noted', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 96, 160, 32),
      };
    });
  });
  const { code, root, dir } = await draftInventory(inventory);
  assert.equal(code, 0);
  const text = homePage(root)
    .sections[0].widgets.find((w) => w.type === 'text' && w.body?.[0]?.text?.[0]?.t === 'Welcome');
  assert.equal(text.layout.base.col, 66);
  assert.equal(text.layout.base.row, 1);
  const image = homePage(root).sections[0].widgets.find((w) => w.src === 'hero.png');
  assert.equal(image.layout, undefined);
  const notes = fs.readFileSync(path.join(dir, 'draft-notes.md'), 'utf8');
  assert.match(notes, /has no desktop box/);
  assert.match(notes, /has no phone box/);
});

test('a block missing only its phone box is noted', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (_page, home) => {
      home.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 96, 160, 32),
      };
      home.blocks[1].box = {
        desktop: box(144, 180, 200, 80),
      };
    });
  });
  const { code, dir } = await draftInventory(inventory);
  assert.equal(code, 0);
  const notes = fs.readFileSync(path.join(dir, 'draft-notes.md'), 'utf8');
  assert.match(notes, /block img1 has no phone box/);
  assert.doesNotMatch(notes, /block img1 has no desktop box/);
});

test('inset content drafts a contained section; spanning content drafts full width', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    paintHome(inv, (page, home) => {
      home.blocks[0].box = {
        desktop: box(144, 120, 200, 40),
        phone: box(16, 96, 160, 32),
      };
      home.blocks[1].box = {
        desktop: box(144, 180, 200, 80),
        phone: box(16, 160, 160, 64),
      };
      const bleed = page.sections.find((s) => s.id === 'sec-gal');
      bleed.box = {
        desktop: box(0, 520, 1440, 240),
        phone: box(0, 460, 390, 200),
      };
      bleed.padding = {
        desktop: { top: 20, bottom: 20 },
        phone: { top: 16, bottom: 16 },
      };
      bleed.fullWidth = { desktop: true, phone: true };
      bleed.contentLeft = { desktop: 0, phone: 0 };
      bleed.blocks[0].box = {
        desktop: box(0, 540, 1440, 200),
        phone: box(0, 476, 390, 160),
      };
    });
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  const page = homePage(root);
  assert.equal(page.sections[0].width, undefined);
  const full = page.sections.find((s) => s.width === 'full');
  assert.ok(full, 'spanning gallery is full width');
  assert.equal(page.sections[0].widgets[0].layout.base.row, 1);
});

test('drafting the fixture with boxes passes checkContentOf', async () => {
  const inventory = withBoxes(JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8')), (inv) => {
    const paintSection = (section, top) => {
      section.box = {
        desktop: box(0, top, 1440, 400),
        phone: box(0, top, 390, 360),
      };
      section.padding = {
        desktop: { top: 20, bottom: 20 },
        phone: { top: 16, bottom: 16 },
      };
      section.fullWidth = { desktop: false, phone: false };
      section.contentLeft = { desktop: 144, phone: 16 };
      (section.blocks || []).forEach((block, i) => {
        block.box = {
          desktop: box(144, top + 20 + i * 50, 240, 40),
          phone: box(16, top + 16 + i * 40, 180, 32),
        };
        if (block.kind === 'list') {
          block.parts = {
            title: {
              desktop: box(144, top + 20, 240, 24),
              phone: box(16, top + 16, 180, 20),
            },
            list: block.box,
            button: {
              desktop: box(144, top + 200, 96, 40),
              phone: box(16, top + 180, 80, 32),
            },
          };
        }
      });
    };
    for (const page of inv.pages) {
      (page.sections || []).forEach((section, i) => paintSection(section, 100 + i * 420));
    }
    (inv.footer || []).forEach((section, i) => paintSection(section, 80 + i * 200));
  });
  const { code, root } = await draftInventory(inventory);
  assert.equal(code, 0);
  assert.deepEqual(await checkContentOf(root), []);
});

test('measureBoxes writes section and block boxes from Squarespace HTML', async () => {
  const html = `<!doctype html>
<html>
  <body>
    <main>
      <section data-section-id="sec-home" data-box-desktop="0,100,1440,400" data-box-phone="0,80,390,300" data-padding="20px">
        <div class="content-wrapper" data-box-desktop="0,100,1440,400" data-box-phone="0,80,390,300">
          <div class="content" data-box-desktop="144,100,1152,400" data-box-phone="16,80,358,300">
            <div class="fluid-engine" data-box-desktop="0,100,1440,400" data-box-phone="0,80,390,300">
              <div class="fe-block fe-block-text1" data-box-desktop="144,120,240,40" data-box-phone="16,96,180,32">
                <div class="sqs-block html-block" id="block-text1" data-box-desktop="144,120,240,40" data-box-phone="16,96,180,32">
                  <h1 data-box-desktop="144,120,240,40" data-box-phone="16,96,180,32">Welcome</h1>
                </div>
              </div>
              <div class="fe-block fe-block-gone" data-box-desktop="0,0,0,0" data-box-phone="0,0,0,0" data-display="none">
                <div class="sqs-block html-block" id="block-gone" data-box-desktop="0,0,0,0" data-box-phone="0,0,0,0">Hidden</div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section data-section-id="sec-list" data-box-desktop="0,520,1440,300" data-box-phone="0,400,390,280" data-padding="20px">
        <div class="user-items-list" data-box-desktop="144,540,1152,260" data-box-phone="16,416,358,240" data-controller="UserItemsListSimple">
          <div class="list-section-title" data-box-desktop="144,540,400,24" data-box-phone="16,416,200,20">Work</div>
          <ul class="user-items-list-item-container" data-box-desktop="144,580,1152,160" data-box-phone="16,448,358,140">
            <li class="list-item" data-box-desktop="144,580,200,80" data-box-phone="16,448,160,60">Project</li>
          </ul>
          <div class="list-section-button-container" data-box-desktop="144,760,120,40" data-box-phone="16,600,100,36">
            <a class="list-section-button" data-box-desktop="144,760,120,40" data-box-phone="16,600,100,36">All work</a>
          </div>
        </div>
      </section>
      <section data-section-id="sec-gal" class="gallery-section" data-sqsp-section="gallery" data-box-desktop="0,840,1440,240" data-box-phone="0,700,390,200">
        <div class="gallery-grid-wrapper" data-box-desktop="0,860,1440,200" data-box-phone="0,716,390,160"></div>
      </section>
    </main>
    <footer id="footer-sections">
      <section data-section-id="foot1" data-box-desktop="0,1100,1440,120" data-box-phone="0,920,390,100" data-padding="16px">
        <div class="fe-block fe-block-foottext" data-box-desktop="144,1120,200,24" data-box-phone="16,936,160,20">
          <div class="sqs-block html-block" id="block-foottext" data-box-desktop="144,1120,200,24" data-box-phone="16,936,160,20">Studio footer</div>
        </div>
      </section>
    </footer>
  </body>
</html>`;
  const outDir = tempDir('sqs-measure-boxes-');
  const inventory = JSON.parse(fs.readFileSync(path.join(FIX, 'inventory.json'), 'utf8'));
  fs.writeFileSync(path.join(outDir, 'inventory.json'), `${JSON.stringify(inventory, null, 2)}\n`);
  const fake = vmPlaywright({ fallback: { html } });
  const code = await collectTokens({
    source: 'https://studio.example',
    pages: inventory.pages,
    siteRoot: outDir,
    outDir,
    loadPlaywright: async () => fake,
  });
  assert.equal(code, 0);
  const written = JSON.parse(fs.readFileSync(path.join(outDir, 'inventory.json'), 'utf8'));
  const home = written.pages.find((p) => p.path === '/').sections.find((s) => s.id === 'sec-home');
  assert.deepEqual(home.box.desktop, box(0, 100, 1440, 400));
  assert.deepEqual(home.box.phone, box(0, 80, 390, 300));
  assert.equal(home.padding.desktop.top, 20);
  assert.equal(home.fullWidth.desktop, false);
  assert.equal(home.fullWidth.phone, false);
  assert.equal(home.contentLeft.desktop, 144);
  assert.equal(home.contentLeft.phone, 16);
  const text = home.blocks.find((b) => b.id === 'text1');
  assert.deepEqual(text.box.desktop, box(144, 120, 240, 40));
  assert.equal(home.blocks.find((b) => b.id === 'gone'), undefined);
  const list = written.pages.find((p) => p.path === '/').sections.find((s) => s.id === 'sec-list');
  assert.deepEqual(list.blocks[0].box.desktop, box(144, 580, 1152, 160));
  assert.deepEqual(list.blocks[0].parts.title.desktop, box(144, 540, 400, 24));
  assert.deepEqual(list.blocks[0].parts.button.desktop, box(144, 760, 120, 40));
  const gallery = written.pages.find((p) => p.path === '/').sections.find((s) => s.id === 'sec-gal');
  assert.deepEqual(gallery.blocks[0].box.desktop, box(0, 860, 1440, 200));
  assert.equal(gallery.fullWidth.desktop, true);
  assert.equal(gallery.fullWidth.phone, true);
  assert.equal(gallery.contentLeft.desktop, 0);
  const footer = written.footer.find((s) => s.id === 'foot1');
  assert.deepEqual(footer.blocks.find((b) => b.id === 'foottext').box.desktop, box(144, 1120, 200, 24));
  assert.ok(fake.exercised.some((src) => src.includes('user-items-list')));
});

test('docs/agents.md names each phase and each command once, and does not repeat the mapping table', () => {
  const doc = fs.readFileSync(GUIDE, 'utf8');
  const start = doc.indexOf('## Replicating a Squarespace site');
  const end = doc.indexOf('## Grid and spacing');
  assert.ok(start >= 0 && end > start);
  const section = doc.slice(start, end);
  for (const phase of [
    '0. Set up',
    '1. Import',
    '2. Content gate',
    '3. Tokens review',
    '4. Structure and templates',
    '5. Desktop layout',
    '6. Phone layout',
    '7. Final checks',
  ]) {
    assert.equal(section.split(phase).length - 1, 1, phase);
  }
  for (const command of [
    'ewcms import squarespace',
    'ewcms coverage',
    'ewcms spacing-check',
    'ewcms check --links',
    'ewcms build',
  ]) {
    assert.ok(section.includes(command), command);
  }
  assert.equal(section.includes('| Squarespace | Draft |'), false);
  assert.equal(section.includes("{ from: 'text', to: 'text' }"), false);
  assert.match(section, /src\/cli\/squarespace\/mapping\.mjs/);
  const moving = doc.slice(doc.indexOf('### Moving a site from Squarespace'), start);
  assert.match(moving, /Replicating a Squarespace site/);
  assert.equal(moving.includes('1. Start the site'), false);
});
