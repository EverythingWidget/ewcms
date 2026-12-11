// Editor chrome durations are the --dur-* tokens in styles/_tokens.scss.
// No raw "<n>s" in a transition or animation in src/editor svelte/scss.
// grow.js and Collapsible read --dur-base in seconds (T.durBase / OPEN).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => readFileSync(f, 'utf8');

function files(dir, ext) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p, ext);
    return ext.test(e.name) ? [p] : [];
  });
}

/** Strip // and /* * / comments so a tick-mark comment's 0.5s is not a hit. */
function noComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function styleOf(src, file) {
  if (file.endsWith('.scss')) return src;
  return [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
}

const RAW = /(?:^|[^\w-])(?:transition|animation)(?:-duration)?\s*:[^;{}]*?(?<![\w-])(\d*\.?\d+)s\b/gi;

test('editor durations are --dur-fast 0.2s, --dur-base 0.3s, --dur-slow 0.5s', () => {
  const src = read('src/editor/styles/_tokens.scss');
  assert.match(src, /--dur-fast:\s*0\.2s;/);
  assert.match(src, /--dur-base:\s*0\.3s;/);
  assert.match(src, /--dur-slow:\s*0\.5s;/);
});

test('no raw <n>s duration in a transition or animation in src/editor svelte/scss', () => {
  const hits = [];
  for (const f of files('src/editor', /\.(svelte|scss)$/)) {
    if (f === 'src/editor/styles/_tokens.scss') continue;
    const css = noComments(styleOf(read(f), f));
    for (const m of css.matchAll(RAW)) hits.push(`${f}: ${m[0].trim().slice(0, 80)}`);
  }
  assert.deepEqual(hits, []);
});

test('grow and Collapsible read --dur-base in seconds through T / OPEN', () => {
  const grow = read('src/editor/lib/grow.js');
  assert.match(grow, /import \{ T \} from '\.\.\/ui-tokens\.js';/);
  assert.match(grow, /export const OPEN = \{ duration: parseFloat\(T\.durBase\), ease: 'power2\.out' \};/);
  assert.match(grow, /duration: OPEN\.duration \* 1000/);
  assert.match(grow, /prefers-reduced-motion: reduce/);
  const coll = read('src/editor/svelte/controls/Collapsible.svelte');
  assert.match(coll, /\.\.\.OPEN,/);
  assert.doesNotMatch(coll, /duration:\s*0\.25/);
});

test('editor GSAP motion (slide.js, grow.js) reads the --dur-* tokens, no raw seconds', async () => {
  const slide = read('src/editor/lib/slide.js');
  assert.match(slide, /import \{ T \} from '\.\.\/ui-tokens\.js';/);
  assert.match(slide, /export const SLIDE = \{ duration: parseFloat\(T\.durBase\), ease: OPEN\.ease \};/);
  assert.match(slide, /export const FADE = parseFloat\(T\.durFast\);/);
  // JS motion code in the editor: a raw `duration: 0.35` or a raw time string is a hit.
  // WidgetMotion's GSAP is GSAP's own default for the site's animations (shown as a placeholder
  // in the website's Animations area), not editor chrome motion.
  const SITE_ANIMATION_DEFAULTS = ['src/editor/svelte/widgets/WidgetMotion.svelte'];
  const hits = [];
  for (const f of files('src/editor', /\.(js|svelte)$/)) {
    if (SITE_ANIMATION_DEFAULTS.includes(f)) continue;
    let src = noComments(read(f));
    if (f.endsWith('.svelte')) src = src.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
    for (const m of src.matchAll(/\bduration:\s*(?:(?!0\b)\d*\.?\d+\b|['"]\d*\.?\d+m?s['"])/g)) hits.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(hits, []);
});
