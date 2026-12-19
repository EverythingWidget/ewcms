/**
 * Screenshot the real editor (?edit) with Playwright on the installed Chrome, waiting for the
 * editor's ready flag (data-ready on #editor, src/editor/lib/page-ready.js;
 * sandbox/MOCKUP-PROTOCOL.md §3):
 *
 *   bun run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1]
 *                         [--click "<css selector>"]... [--js "<expression>"]...
 *                         [--preview-click "<widget id | selector>"]...
 *                         [--preview-dblclick "<widget id | selector>"]... [--crop x,y,w,h]
 *
 * Open the screen by its URL (`at`, and `dialog` for a window on top), from the "Screens and URLs"
 * table in docs/building-blocks.md: never --click to reach a screen, and no probe scripts. --click stays
 * for things with no URL (a popup, a button). --crop x,y,w,h keeps only that rectangle of the
 * viewport (CSS px), and exits non-zero when it reaches outside the viewport.
 *
 * Ready = the editor's panel is drawn, the preview has rendered its page, and the fonts are in.
 * --click / --js run in order after that; after each, the editor checks its flag again (a
 * preview that loads another page takes the flag away until it is drawn). --preview-click /
 * --preview-dblclick click inside the preview iframe (a widget id such as wdg-ab7l, or a
 * selector); a double-click on a widget selects it and opens its popup. While the page is
 * loading there is no time limit (a cold dev server is simply waited for); a page that loads
 * nothing for a minute and still has no flag exits non-zero with its console errors and failed
 * requests (EWCMS_SHOT_IDLE_MS changes the minute). Exits non-zero, with no PNG, when the flag
 * says "failed" (content that didn't load, "Failed to fetch"). DPR 1 unless --dpr.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { clickInPreview, numberArg, openShot, recheckReady, textArg, waitReady } from './shot.mjs';

const USAGE =
  'usage: bun run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1] [--click "<selector>"]... [--js "<expression>"]... [--preview-click "<widget id | selector>"]... [--preview-dblclick "<widget id | selector>"]... [--crop x,y,w,h] [--keep-profile]\nOpen the screen by its at URL (the "Screens and URLs" table in docs/building-blocks.md); never --click to reach a screen, no probe scripts.';

/** `--crop x,y,w,h`: the rectangle in CSS px of the viewport. */
export function cropArg(value) {
  const n = value.split(',').map(Number);
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[0] < 0 || n[1] < 0 || n[2] <= 0 || n[3] <= 0)
    throw new Error(`--crop needs x,y,w,h in CSS px (x and y 0 or more, w and h above 0), got "${value}"`);
  const [x, y, width, height] = n;
  return { x, y, width, height };
}

/** The crop as a clip, or an error when it reaches outside the viewport. */
export function cropClip(crop, { width, height }) {
  if (!crop) return undefined;
  if (crop.x + crop.width > width || crop.y + crop.height > height)
    throw new Error(
      `--crop ${crop.x},${crop.y},${crop.width},${crop.height} reaches outside the ${width}×${height} viewport`,
    );
  return crop;
}

/** The command line: { url, opt: { out, width, height, dpr }, steps: [{ click } | { js }] }. */
export function parseArgs(args) {
  const shots = [];
  let steps = [];
  let url = '';
  let opt;
  const fresh = () => ({ out: 'editor.png', width: 1440, height: 900, dpr: 1, keepProfile: false, crop: null });
  opt = fresh();
  const finish = () => {
    if (!url) throw new Error(USAGE);
    shots.push({ url, opt, steps });
    url = '';
    steps = [];
    opt = fresh();
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--then') {
      finish();
      continue;
    }
    if (a === '--out') opt.out = textArg(a, args[++i]);
    else if (a === '--width') opt.width = numberArg(a, args[++i]);
    else if (a === '--height') opt.height = numberArg(a, args[++i]);
    else if (a === '--dpr') opt.dpr = numberArg(a, args[++i]);
    else if (a === '--crop') opt.crop = cropArg(textArg(a, args[++i]));
    else if (a === '--keep-profile') opt.keepProfile = true;
    else if (a === '--click') steps.push({ click: textArg(a, args[++i]) });
    else if (a === '--js') steps.push({ js: textArg(a, args[++i]) });
    else if (a === '--preview-click') steps.push({ previewClick: textArg(a, args[++i]) });
    else if (a === '--preview-dblclick')
      steps.push({ previewClick: textArg(a, args[++i]), double: true });
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}\n${USAGE}`);
    else if (url) throw new Error(`one URL only, got "${url}" and "${a}"\n${USAGE}`);
    else url = a;
  }
  finish();
  const keepProfile = shots.some((s) => s.opt.keepProfile);
  for (const s of shots) s.opt.keepProfile = keepProfile;
  return { url: shots[0].url, opt: shots[0].opt, steps: shots[0].steps, shots };
}

if (import.meta.main) {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
    for (const s of parsed.shots) cropClip(s.opt.crop, s.opt);
  } catch (err) {
    console.error(`editor-shot: ${err.message}${/reaches outside/.test(err.message) ? '; no PNG saved' : ''}`);
    process.exit(1);
  }
  const { shots } = parsed;
  const shot = await openShot({ ...shots[0].opt, keepChrome: true });
  let code = 0;
  try {
    const failed = (r) => {
      if (r.state !== 'ok') throw new Error(`The editor is not ready: ${r.error}`);
    };
    for (const { url, opt, steps } of shots) {
      await shot.viewport(opt.width, opt.height);
      await shot.page.goto(url, { waitUntil: 'commit' });
      failed(await waitReady(shot.page));
      for (const step of steps) {
        if (step.click) await shot.page.click(step.click);
        else if (step.previewClick)
          await clickInPreview(shot.page, step.previewClick, { double: step.double });
        else await shot.page.evaluate(step.js);
        failed(await recheckReady(shot.page));
      }
      // a --click leaves the pointer on the element, and its hover outline would show in the shot
      await shot.page.mouse.move(-1, -1);
      const out = resolve(opt.out);
      mkdirSync(dirname(out), { recursive: true });
      await shot.png(out, cropClip(opt.crop, opt));
      console.log(out);
    }
  } catch (err) {
    console.error(`editor-shot: ${err.message}; no PNG saved`);
    code = 1;
  } finally {
    await shot.close();
  }
  process.exit(code);
}
