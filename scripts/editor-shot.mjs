/**
 * Screenshot the real editor (?edit) with Playwright on the installed Chrome, waiting for the
 * editor's ready flag (data-ready on #editor, src/editor/lib/page-ready.js;
 * sandbox/MOCKUP-PROTOCOL.md §3):
 *
 *   bun run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1]
 *                         [--click "<css selector>"]... [--js "<expression>"]...
 *                         [--preview-click "<widget id | selector>"]...
 *                         [--preview-dblclick "<widget id | selector>"]...
 *
 * Ready = the editor's panel is drawn, the preview has rendered its page, and the fonts are in.
 * --click / --js run in order after that; after each, the editor checks its flag again (a
 * preview that loads another page takes the flag away until it is drawn). --preview-click /
 * --preview-dblclick click inside the preview iframe (a widget id such as wdg-ab7l, or a
 * selector); a double-click on a widget selects it and opens its popup. No time limit: a cold
 * dev server is simply waited for. Exits non-zero, with no PNG, when the flag says "failed"
 * (content that didn't load, "Failed to fetch"). DPR 1 unless --dpr.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { clickInPreview, numberArg, openShot, recheckReady, textArg, waitReady } from './shot.mjs';

const USAGE =
  'usage: bun run editor:shot -- <url?edit> [--out file.png] [--width N] [--height N] [--dpr 1] [--click "<selector>"]... [--js "<expression>"]... [--preview-click "<widget id | selector>"]... [--preview-dblclick "<widget id | selector>"]... [--keep-profile]';

/** The command line: { url, opt: { out, width, height, dpr }, steps: [{ click } | { js }] }. */
export function parseArgs(args) {
  const opt = { out: 'editor.png', width: 1440, height: 900, dpr: 1, keepProfile: false };
  const steps = [];
  let url = '';
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--out') opt.out = textArg(a, args[++i]);
    else if (a === '--width') opt.width = numberArg(a, args[++i]);
    else if (a === '--height') opt.height = numberArg(a, args[++i]);
    else if (a === '--dpr') opt.dpr = numberArg(a, args[++i]);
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
  if (!url) throw new Error(USAGE);
  return { url, opt, steps };
}

if (import.meta.main) {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`editor-shot: ${err.message}`);
    process.exit(1);
  }
  const { url, opt, steps } = parsed;
  const shot = await openShot(opt);
  let code = 0;
  try {
    const failed = (r) => {
      if (r.state !== 'ok') throw new Error(`The editor is not ready: ${r.error}`);
    };
    await shot.page.goto(url, { waitUntil: 'commit' });
    failed(await waitReady(shot.page));
    for (const step of steps) {
      if (step.click) await shot.page.click(step.click);
      else if (step.previewClick)
        await clickInPreview(shot.page, step.previewClick, { double: step.double });
      else await shot.page.evaluate(step.js);
      failed(await recheckReady(shot.page));
    }
    const out = resolve(opt.out);
    mkdirSync(dirname(out), { recursive: true });
    await shot.png(out);
    console.log(out);
  } catch (err) {
    console.error(`editor-shot: ${err.message}; no PNG saved`);
    code = 1;
  } finally {
    await shot.close();
  }
  process.exit(code);
}
