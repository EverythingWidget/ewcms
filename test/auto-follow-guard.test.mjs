/**
 * Guard: auto-follow is only written by the editor's place / phone place / move, never when a
 * page loads (rows.js and the renderer only resolve existing links). Detach is a Button in the
 * Layout tab; the new joined-edge overlay styles use no real CSS opacity.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DETACH_CLEAR, detachPlace } from '../src/editor/lib/detach-place.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return jsFiles(p);
    return e.name.endsWith('.js') || e.name.endsWith('.mjs') || e.name.endsWith('.svelte')
      ? [p]
      : [];
  });
}

test('guard: applyAutoFollow is only called from layout-ops place and move, never on load', () => {
  const ops = read('src/editor/layout-ops.js');
  assert.match(ops, /function applyAutoFollow\(/);
  assert.match(ops, /applyAutoFollow\(section, widget, p, \{ flow, prevLink, prevBottom \}\)/);
  assert.match(
    ops,
    /applyAutoFollow\(section, widget, p, \{ phone: true, flow, prevLink, prevBottom \}\)/,
  );
  assert.match(ops, /movedIds: ids/);
  const rows = read('src/client/modules/rows.js');
  assert.doesNotMatch(rows, /autoFollow|applyAutoFollow|auto-follow/);
  const flow = read('src/render/layout/flow.js');
  assert.doesNotMatch(flow, /autoFollow|applyAutoFollow|auto-follow/);

  const allowed = new Set([
    join(ROOT, 'src/render/layout/auto-follow.js'),
    join(ROOT, 'src/render/layout/index.js'),
    join(ROOT, 'src/editor/layout-ops.js'),
    join(ROOT, 'test/auto-follow.test.mjs'),
    join(ROOT, 'test/auto-follow-guard.test.mjs'),
  ]);
  const hits = [];
  for (const p of [...jsFiles(join(ROOT, 'src')), ...jsFiles(join(ROOT, 'test'))]) {
    if (allowed.has(p)) continue;
    const src = readFileSync(p, 'utf8');
    if (/autoFollowLink|autoFollowUnder|applyAutoFollow|from ['"].*auto-follow/.test(src))
      hits.push(p.slice(ROOT.length + 1));
  }
  assert.deepEqual(hits, [], 'auto-follow writes only from the editor place / move path');
});

test('guard: Layout tab Detach is a Button in a Field; overlay join styles have no opacity', () => {
  const layout = read('src/editor/svelte/widgets/WidgetLayout.svelte');
  assert.match(layout, /import Button from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Button\.svelte'/);
  assert.match(layout, /<Field type="none" label="Follows">/);
  assert.match(
    layout,
    /<Button variant="ghost" onclick=\{detach\}>Detach<\/Button>/,
  );
  assert.match(layout, /linkWidget\(live\.store, file, at, j, null, 0,/);
  const ov = read('src/editor/overlay.js');
  const start = ov.indexOf('.joins {');
  const end = ov.indexOf('.detach:hover');
  assert.ok(start > 0 && end > start, 'joined-edge rules present');
  const joinCss = ov.slice(start, ov.indexOf('`;', end));
  assert.doesNotMatch(joinCss, /opacity|rgba?\(|\/\s*\.\d|#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b/);
  assert.match(joinCss, /background: var\(--color-text\)/);
  assert.match(joinCss, /background: \$\{T\.black\}/);
  const lk = read('src/editor/overlay-links.js');
  assert.match(lk, /gap === 0/);
  assert.match(lk, /data-detach/);
  assert.match(lk, /onlink\(id, null, 0, \{ phone: isPhone\(\), row: shownRow\(el\) \}\)/);
});

test('Detach on the join sits clear of the centre handle and follow circles', () => {
  assert.ok(DETACH_CLEAR >= 16, 'past the 12px handle and the follow circles');
  const wide = detachPlace(350, 60);
  assert.equal(wide.y, 0, 'along the bar when there is room');
  assert.ok(wide.x >= 350 / 2 + DETACH_CLEAR, 'its near edge is past the mid-line cluster');
  assert.ok(wide.x >= 350 / 2 + 12 / 2 + 8);
  const narrow = detachPlace(40, 60);
  assert.ok(narrow.y >= DETACH_CLEAR, 'a narrow join: just below the bar');
  assert.ok(narrow.x >= 40 / 2 + DETACH_CLEAR, 'still off the mid-line (the bottom circle)');
  const ov = read('src/editor/overlay.js');
  const start = ov.indexOf('.detach {');
  const end = ov.indexOf('.join.is-near .detach');
  const css = ov.slice(start, end);
  assert.doesNotMatch(css, /left:\s*50%;\s*top:\s*50%;\s*translate:\s*-50%\s*-50%/);
  assert.match(css, /left: calc\(50% \+ 16px\)/);
  const lk = read('src/editor/overlay-links.js');
  assert.match(lk, /detachPlace\(bar, btn\.offsetWidth \|\| 60\)/);
});

/**
 * The colour a mark is painted with, as the browser works it out: the value of `prop` in the
 * rule for `sel` inside the overlay's STYLE, with every var() replaced by what that custom
 * property is set to in the overlay (or, when the overlay does not set it, by what the site
 * sets on the preview page, `site`; custom properties inherit into the overlay's shadow root).
 */
function overlayStyle() {
  const ov = read('src/editor/overlay.js');
  const i = ov.indexOf('const STYLE = `');
  return ov.slice(i + 'const STYLE = `'.length, ov.indexOf('`;', i));
}
function rulesOf(css) {
  const out = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = {};
    for (const d of m[2].split(';')) {
      const k = d.indexOf(':');
      if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
    }
    for (const sel of m[1].split(',')) out.push({ sel: sel.trim(), decls });
  }
  return out;
}
function splitTop(s) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) (parts.push(cur.trim()), (cur = ''));
    else cur += ch;
  }
  return [...parts, cur.trim()];
}
function resolve(value, vars, depth = 0) {
  if (depth > 20) throw new Error(`var() cycle in ${value}`);
  const i = value.indexOf('var(');
  if (i < 0) return value.trim();
  let d = 0;
  let j = i + 3;
  for (; j < value.length; j++) {
    if (value[j] === '(') d++;
    if (value[j] === ')' && --d === 0) break;
  }
  const [name, ...fallback] = splitTop(value.slice(i + 4, j));
  const set = vars[name];
  const got = set !== undefined ? resolve(set, vars, depth + 1) : fallback.length ? resolve(fallback.join(','), vars, depth + 1) : `unset(${name})`;
  return resolve(value.slice(0, i) + got + value.slice(j + 1), vars, depth + 1);
}
function markColour(sel, prop, site) {
  const rules = rulesOf(overlayStyle());
  const vars = { ...site };
  for (const r of rules) {
    if (r.sel === ':host' || r.sel === ':root')
      for (const [k, v] of Object.entries(r.decls)) if (k.startsWith('--')) vars[k] = v;
  }
  const rule = rules.find((r) => r.sel === sel);
  assert.ok(rule, `${sel} rule present`);
  assert.ok(rule.decls[prop], `${sel} sets ${prop}`);
  return resolve(rule.decls[prop], vars);
}

test('guard: the edges-touching bar, its end ticks and the link curves follow the site text colour', () => {
  const marks = [
    ['.join__bar', 'background'],
    ['.join__cap', 'background'],
    ['.link', 'stroke'],
  ];
  // a light site and a dark site: each mark is painted with that site's Text colour
  for (const text of ['#1b1a17', '#f2efe9']) {
    for (const [sel, prop] of marks) assert.equal(markColour(sel, prop, { '--color-text': text }), text, sel);
  }
  // one name for the site's Text colour: no third alias in the overlay
  assert.doesNotMatch(overlayStyle(), /--site-text|--fg\b/);
  const rule = (sel) => {
    const ov = read('src/editor/overlay.js');
    const i = ov.indexOf(`\n${sel} {`);
    assert.ok(i > 0, `${sel} rule present`);
    return ov.slice(i, ov.indexOf('}', i));
  };
  assert.doesNotMatch(rule('.link'), /T\.accent/);
  // variant C's look on the 4px grid (Eeliya): 4px bar, 4×8 end ticks at the join box's ends
  // (placeJoin starts it 2px before the shared edge's end, so a 4px tick there is centred on it)
  assert.match(rule('.join__bar'), /height: 4px;/);
  assert.match(rule('.join__cap'), /width: 4px; height: 8px;/);
  assert.match(rule('.join__cap--l'), /left: 0;/);
  assert.match(rule('.join__cap--r'), /right: 0;/);
});
