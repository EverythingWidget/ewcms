// Editor chrome opacities are 0, 1, --o-disabled (unusable) or --o-dim (off but readable).
// Other raw values in src/editor svelte/scss fail; a small allowlist covers the page-row
// reveal (still being decided) and genuine animation start/end values that aren't 0 or 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => readFileSync(f, 'utf8');

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(svelte|scss)$/.test(e.name) ? [p] : [];
  });
}

function noComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function styleOf(src, file) {
  if (file.endsWith('.scss')) return src;
  return [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
}

const ALLOWED = new Set(['0', '1', 'var(--o-disabled)', 'var(--o-dim)']);

// file, a fragment of the innermost selector, the value, why
const ALLOW = [
  {
    file: 'src/editor/svelte/PagesList.svelte',
    sel: '.prow__grip',
    value: '0.3',
    why: 'page rows: action buttons and the grip rest at 0.3; still being decided',
  },
];

const PROP = /(?:^|[\s;{])opacity\s*:\s*([^;}]+)/g;

test('editor opacity tokens are --o-disabled 0.35 and --o-dim 0.55', () => {
  const src = read('src/editor/styles/_tokens.scss');
  assert.match(src, /--o-disabled:\s*0\.35;/);
  assert.match(src, /--o-dim:\s*0\.55;/);
});

test('no raw opacity in src/editor svelte/scss other than 0, 1, --o-disabled or --o-dim', () => {
  const hits = [];
  const used = new Set();
  for (const f of files('src/editor')) {
    const css = noComments(styleOf(read(f), f));
    for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const sel = m[1].replace(/\s+/g, ' ').trim();
      const body = m[2];
      for (const p of body.matchAll(PROP)) {
        const value = p[1].trim();
        if (ALLOWED.has(value)) continue;
        const allow = ALLOW.find((a) => a.file === f && a.value === value && sel.includes(a.sel));
        if (allow) {
          used.add(`${allow.file}|${allow.sel}|${allow.value}`);
          continue;
        }
        hits.push(`${f}: ${sel || '(block)'} { opacity: ${value} }`);
      }
    }
  }
  assert.deepEqual(hits, []);
  const stale = ALLOW.filter((a) => !used.has(`${a.file}|${a.sel}|${a.value}`)).map(
    (a) => `${a.file}: ${a.sel} ${a.value}`,
  );
  assert.deepEqual(stale, [], 'allowlist entry no longer matches a rule');
  for (const a of ALLOW) {
    assert.ok(typeof a.why === 'string' && a.why.trim(), `${a.file}: needs a one-line reason`);
  }
});
