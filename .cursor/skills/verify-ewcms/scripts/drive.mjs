#!/usr/bin/env bun
/**
 * Drive one mapped editor feature in headless Chrome and keep proof.
 *
 *   bun .cursor/skills/verify-ewcms/scripts/drive.mjs <journey>
 *   journeys: edit-text | add-page | pick-image | add-widget | all
 *
 * Every journey: restores the site copy to its frozen content, opens the editor like a user,
 * does the clicks and typing, saves with Ctrl+S, then reads the content JSON on disk.
 * Proof goes to VERIFY_EVIDENCE/<journey>-<time>/: numbered PNGs, an ARIA snapshot of the panel,
 * the changed file before/after, the dev server's "editor saved" lines and summary.json.
 * Exit 1 when a check fails. Never presses Publish (it pushes to GitHub).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  evidenceRoot,
  fixtureSite,
  loadShot,
  readJson,
  readState,
  siteDir,
  sleep,
} from './lib.mjs';

const state = readState();
if (!state) {
  console.error('drive: no run. Start one with launch.mjs');
  process.exit(1);
}
const { openShot, waitReady, recheckReady } = await loadShot();
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const content = (rel) => path.join(siteDir, 'content', rel);
const widgetOf = (page, id) => page.sections.flatMap((s) => s.widgets).find((w) => w.id === id);

/** Put the site copy back to the frozen fixture so every journey starts from the same state. */
async function resetSite() {
  fs.rmSync(path.join(siteDir, 'content'), { recursive: true, force: true });
  fs.cpSync(path.join(fixtureSite, 'content'), path.join(siteDir, 'content'), { recursive: true });
  await sleep(800); // the dev server's file watcher
}

const JOURNEYS = {
  /** features/edit-text.md */
  async 'edit-text'(t) {
    const file = 'en/pages/pag-lyos.json';
    await t.openPage('About', '/about/');
    await t.shoot('open-about');
    await t.previewDblclick('wdg-ab0h'); // the statement text, in place
    await t.page.keyboard.press('Control+End');
    await t.page.keyboard.type(' VERIFY-ED');
    await t.shoot('typed-unsaved');
    t.check(
      '"Unsaved changes" shows before saving',
      await t.page.getByText('Unsaved changes').first().isVisible(),
    );
    t.before(file);
    await t.page.keyboard.press('Control+s');
    await t.saved();
    await t.shoot('saved');
    t.after(file);
    const text = JSON.stringify(widgetOf(readJson(content(file)), 'wdg-ab0h').body);
    t.check(
      'page JSON on disk has the typed text',
      text.includes('forget the camera. VERIFY-ED'),
      text.slice(-60),
    );
    t.check(
      'dev server logged the save',
      t.log().includes('editor saved content/en/pages/pag-lyos.json'),
    );
  },

  /** features/add-page.md */
  async 'add-page'(t) {
    await t.areas('Pages');
    await t.shoot('pages-list');
    t.before('routes.json');
    await t.page.getByRole('button', { name: 'Add page' }).click();
    const dlg = t.page.locator('dialog[aria-label="Add page"]');
    await dlg.getByRole('textbox').first().fill('Verify page');
    await t.shoot('add-page-filled');
    await dlg.getByRole('button', { name: 'Add', exact: true }).click();
    await dlg.waitFor({ state: 'hidden' });
    await recheckReady(t.page);
    await t.shoot('page-added');
    t.after('routes.json');
    const routes = readJson(content('routes.json')).routes;
    const id = routes['/verify-page/'];
    t.check('routes.json has /verify-page/', !!id, String(id));
    t.check(
      'its page file exists on disk',
      !!id && fs.existsSync(content(`en/pages/${id}.json`)),
      `${id}.json`,
    );
    const row = t.page.getByRole('button', { name: /^Verify page\s+\/verify-page\// });
    t.check(
      'the list shows the new row',
      await row.waitFor().then(
        () => true,
        () => false,
      ),
    );
  },

  /** features/pick-image.md */
  async 'pick-image'(t) {
    const file = 'en/pages/pag-lyos.json';
    await t.openPage('About', '/about/');
    await t.previewDblclick('wdg-wrvr'); // the image: its field opens in a popup
    await t.shoot('image-popup');
    await t.page.locator('button[aria-label^="Change Image: "]').click();
    const media = t.page.locator('dialog[aria-label="Media"]');
    await media.waitFor();
    await t.shoot('media-open');
    t.before(file);
    await media.locator('button[aria-label="noor-vermeer/03.jpg"]').click();
    await media.waitFor({ state: 'hidden' });
    await t.shoot('image-picked-unsaved');
    await t.page.keyboard.press('Control+s');
    await t.saved();
    await t.shoot('saved');
    t.after(file);
    const src = widgetOf(readJson(content(file)), 'wdg-wrvr').src;
    t.check(
      'image widget src on disk is people/noor-vermeer/03.jpg',
      src === 'people/noor-vermeer/03.jpg',
      src,
    );
  },

  /** features/add-widget.md */
  async 'add-widget'(t) {
    const file = 'en/pages/pag-lyos.json';
    await t.openPage('About', '/about/');
    const all = () => readJson(content(file)).sections.flatMap((s) => s.widgets);
    const count = () => all().length;
    const n0 = count();
    await t.page.locator('button.widget-row__open', { hasText: 'Quote' }).click(); // pick a widget: its row gets the + button
    await t.page.getByRole('button', { name: 'Add widget to this section' }).click();
    const dlg = t.page.locator('dialog[aria-label^="Add widget"]');
    await t.shoot('add-widget-dialog');
    t.before(file);
    await dlg.locator('.widgets-dialog__tile', { hasText: 'Map' }).click();
    await dlg.waitFor({ state: 'hidden' });
    await t.shoot('map-added-unsaved');
    await t.page.keyboard.press('Control+s');
    await t.saved();
    await t.shoot('saved');
    t.after(file);
    const widgets = all();
    t.check(
      'the page has one more widget on disk',
      widgets.length === n0 + 1,
      `${n0} -> ${widgets.length}`,
    );
    t.check(
      'the new widget is a map',
      widgets.some((w) => w.type === 'map'),
      widgets.map((w) => w.type).join(','),
    );
  },
};

async function run(name) {
  const dir = path.join(evidenceRoot, `${name}-${stamp()}`);
  fs.mkdirSync(dir, { recursive: true });
  await resetSite();
  const logStart = fs.statSync(state.log).size;
  const shot = await openShot({ width: 1440, height: 900 });
  const page = shot.page;
  page.setDefaultTimeout(20_000);
  const checks = [];
  let n = 0;
  const copies = {};
  const t = {
    page,
    check: (what, ok, detail = '') => (
      checks.push({ what, ok: !!ok, detail }),
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`)
    ),
    /** screenshot + ARIA snapshot of the editor panel */
    async shoot(label) {
      const base = `${String(++n).padStart(2, '0')}-${label}`;
      await shot.png(path.join(dir, `${base}.png`));
      fs.writeFileSync(
        path.join(dir, `${base}.aria.yml`),
        await page
          .locator('#editor')
          .ariaSnapshot()
          .catch(() => ''),
      );
    },
    before: (rel) =>
      (copies[rel] = fs.readFileSync(content(rel), 'utf8')) &&
      fs.writeFileSync(path.join(dir, `before-${rel.replace(/\//g, '_')}`), copies[rel]),
    after: (rel) =>
      fs.copyFileSync(content(rel), path.join(dir, `after-${rel.replace(/\//g, '_')}`)),
    /** the "Saved <file> (draft, not published)" toast */
    saved: () =>
      page
        .locator('section[aria-label="Notifications"] .toasts__toast', { hasText: /Saved\s+\S+/ })
        .first()
        .waitFor(),
    log: () => fs.readFileSync(state.log, 'utf8').slice(logStart),
    async openPage(title, slug) {
      await this.areas('Pages');
      await page.getByRole('button', { name: `${title} ${slug}` }).dblclick();
      await recheckReady(page);
    },
    async areas(area) {
      await page
        .locator('section[aria-label="Areas"]')
        .getByRole('button', { name: new RegExp(`^${area}\\b`) })
        .click();
    },
    async previewDblclick(id) {
      await page.frameLocator('iframe').locator(`[data-widget="${id}"]`).first().dblclick();
      await sleep(400);
    },
  };
  let error = null;
  try {
    await page.goto(`${state.url}/?edit`, { waitUntil: 'commit' });
    const r = await waitReady(page);
    if (r.state !== 'ok') throw new Error(`editor not ready: ${r.error}`);
    await t.shoot('start');
    await JOURNEYS[name](t);
  } catch (err) {
    error = err;
    console.log(`FAIL ${name}: ${err.message.split('\n')[0]}`);
    await t.shoot('failure').catch(() => {});
  } finally {
    await shot.close();
  }
  const saveLines = t
    .log()
    .split('\n')
    .filter((l) => /editor saved|error/i.test(l));
  fs.writeFileSync(path.join(dir, 'dev-server-saves.log'), saveLines.join('\n') + '\n');
  const ok = !error && checks.length > 0 && checks.every((c) => c.ok);
  fs.writeFileSync(
    path.join(dir, 'summary.json'),
    JSON.stringify(
      { journey: name, ok, error: error?.message ?? null, checks, url: state.url },
      null,
      2,
    ),
  );
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} -> evidence ${dir}`);
  return ok;
}

const which = process.argv[2];
const names = which === 'all' ? Object.keys(JOURNEYS) : [which];
if (!which || names.some((x) => !JOURNEYS[x])) {
  console.error(`usage: drive.mjs <${Object.keys(JOURNEYS).join(' | ')} | all>`);
  process.exit(2);
}
let allOk = true;
for (const name of names) allOk = (await run(name)) && allOk;
process.exit(allOk ? 0 : 1);
