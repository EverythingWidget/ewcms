// Action buttons in the editor are Button.svelte. A raw <button> is only for the inside
// of another control (a tab, a segment, a grip, a picker cell). Each allowlisted file
// has a one-line reason; a new raw <button> outside the list fails this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'src/editor/svelte';

// file → why a raw <button> is allowed there
const ALLOW = {
  'Button.svelte': 'the primitive: its root is the native button',
  'PagesList.svelte': 'page rows, out of scope (later pass)',
  'AnimLibrary.svelte': 'animations section, later pass',
  'WidgetRow.svelte': 'widget list row (.brow), out of scope',
  'Tabs.svelte': 'inner parts of the tab list',
  'SegmentedControl.svelte': 'inner segment options',
  'Select.svelte': 'the combobox trigger, inner control chrome',
  'Card.svelte': 'title bar toggle when a Collapsible passes toggle',
  'Collapsible.svelte': 'the open/close caret',
  'ListItemRow.svelte': 'the row main button and its grip',
  'ListField.svelte': 'the row grip',
  'InfoHelp.svelte': 'the help trigger that opens the note, inner control',
  'ColorElement.svelte':
    'swatches, custom well, opacity stepper, field reset, fold header — colour wells / inner field chrome',
  'ColorSlot.svelte': 'the colour well / picker thumb',
  'Field.svelte': 'reset, image thumb, and number steppers — inner Field chrome',
  'Position.svelte': 'the position picker toggle and its grid cells',
  'EasePicker.svelte': 'the ease picker toggle and its option cells',
  'MediaModal.svelte': 'media picker tiles',
  'WidgetsModal.svelte': 'widget-type picker tiles',
  'SourceField.svelte': 'the field trigger, like Select’s combobox',
  'EntranceCurtainTimeline.svelte': 'the timeline drag handle',
  'EntranceCurtain.svelte': 'the disclosure toggle, like Collapsible',
  'PageHead.svelte': 'crumbs and the preview picker (unique typography chrome, not a generic action)',
  'ExplorerHead.svelte': 'window crumb chrome, same as PageHead',
  'MotionElements.svelte': 'list rows and a 16px field-style reset',
};

const markup = (s) =>
  s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return e.name.endsWith('.svelte') ? [p] : [];
  });
}

test('every raw <button> is inside an allowlisted control, each with a reason', () => {
  const hits = [];
  const seen = new Set();
  for (const p of files(DIR)) {
    const name = p.slice(DIR.length + 1);
    const n = (markup(readFileSync(p, 'utf8')).match(/<button\b/g) || []).length;
    if (!n) continue;
    seen.add(name);
    if (!ALLOW[name]) hits.push(`${name}: ${n} raw <button> (not allowlisted)`);
  }
  assert.deepEqual(hits, []);
  const missing = Object.keys(ALLOW).filter((f) => !seen.has(f));
  assert.deepEqual(missing, [], 'allowlist entry with no raw <button> (drop it or fix the scan)');
  for (const [f, reason] of Object.entries(ALLOW)) {
    assert.ok(typeof reason === 'string' && reason.trim(), `${f}: needs a one-line reason`);
  }
});

test('Button has the shared looks: toolbar, option, ghost, text, dashed, subtle, link; size tiny', () => {
  const s = readFileSync(join(DIR, 'Button.svelte'), 'utf8');
  for (const v of ['toolbar', 'option', 'ghost', 'text', 'dashed', 'subtle', 'link']) {
    assert.match(s, new RegExp(`variant.*=.*'${v}'|'${v}' \\(`));
    assert.match(s, new RegExp(`\\.btn--${v} \\{`));
  }
  assert.match(s, /size === 'tiny'/);
  assert.match(s, /\.btn--text\.btn--tiny \{/);
});


test('default Button height is --size-control; size=small is gone', () => {
  const btn = readFileSync(join(DIR, 'Button.svelte'), 'utf8');
  assert.match(btn, /\.btn \{[\s\S]*?height:\s*var\(--size-control\)/);
  assert.match(btn, /\.btn--file \{[\s\S]*?height:\s*24px/);
  assert.doesNotMatch(btn, /size === 'small'|btn--small/);

  const hits = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(svelte|scss|js|md)$/.test(e.name)) {
        const s = readFileSync(p, 'utf8');
        if (/size\s*=\s*["']small["']|\.btn--small\b/.test(s)) hits.push(p);
      }
    }
  };
  walk('src/editor');
  walk('sandbox/kit');
  for (const p of ['docs/building-blocks.md', 'sandbox/MOCKUP-PROTOCOL.md']) {
    const s = readFileSync(p, 'utf8');
    if (/size\s*=\s*["']small["']|\.btn--small\b/.test(s)) hits.push(p);
  }
  assert.deepEqual(hits, []);
});

test('a source-backed field uses variant="file"', () => {
  const field = readFileSync(join(DIR, 'Field.svelte'), 'utf8');
  assert.match(field, /\{#if source\}\s*<Button variant="file"/);
});

test('a card or row delete confirm is a labelled danger Button; no hand-written .ask-btns button styles', () => {
  const scss = readFileSync('src/editor/styles/editor.scss', 'utf8');
  assert.doesNotMatch(scss, /\.ask-btns/);
  const pages = readFileSync(join(DIR, 'PagesList.svelte'), 'utf8');
  const blocks = [...pages.matchAll(/<span class="ask-btns">([\s\S]*?)<\/span>/g)].map((m) => m[1]);
  assert.equal(blocks.length, 2);
  for (const b of blocks) {
    assert.match(b, /variant="danger"/);
    assert.match(b, />\s*Delete\s*</);
    assert.match(b, />Cancel</);
    assert.doesNotMatch(b, /iconOnly/);
  }
});
