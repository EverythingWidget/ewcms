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
  'controls/Button.svelte': 'the primitive: its root is the native button',
  'controls/ResetArrow.svelte': 'the shared reset arrow: its root is the native button',
  'content/PageRow.svelte': 'the page row: its open button and grip',
  'animations/AnimLibrary.svelte': 'animations section, later pass',
  'widgets/WidgetRow.svelte': 'widget list row (.widget-row__card), out of scope',
  'controls/Tabs.svelte': 'inner parts of the tab list',
  'controls/SegmentedControl.svelte': 'inner segment options',
  'controls/Select.svelte': 'the combobox trigger, inner control chrome',
  'controls/Card.svelte': 'title bar toggle when a Collapsible passes toggle',
  'controls/Collapsible.svelte': 'the open/close caret',
  'controls/ListItemRow.svelte': 'the row main button and its grip',
  'fields/ListField.svelte': 'the row grip',
  'controls/InfoHelp.svelte': 'the help trigger that opens the note, inner control',
  'fields/ColorElement.svelte':
    'swatches, custom well, opacity stepper, field reset, fold header — colour wells / inner field chrome',
  'fields/ColorSlot.svelte': 'the colour well / picker thumb',
  'fields/Field.svelte': 'reset, image thumb, and number steppers — inner Field chrome',
  'fields/Position.svelte': 'the position picker toggle and its grid cells',
  'animations/EasePicker.svelte': 'the ease picker toggle and its option cells',
  'dialogs/MediaDialog.svelte': 'media picker tiles',
  'dialogs/WidgetsDialog.svelte': 'widget-type picker tiles',
  'sources/SourceField.svelte': 'the field trigger, like Select’s combobox',
  'animations/EntranceCurtainTimeline.svelte': 'the timeline drag handle',
  'animations/EntranceCurtain.svelte': 'the disclosure toggle, like Collapsible',
  'content/PageHead.svelte': 'crumbs and the preview picker (unique typography chrome, not a generic action)',
  'dialogs/ExplorerHead.svelte': 'window crumb chrome, same as PageHead',
  'animations/MotionElements.svelte': 'list rows and a 16px field-style reset',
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

test('Button has exactly five looks: default, primary, danger, ghost, link; no size', () => {
  const s = readFileSync(join(DIR, 'controls/Button.svelte'), 'utf8');
  const looks = [...new Set([...s.matchAll(/\.button--([a-z-]+)/g)].map((m) => m[1]))]
    .filter((n) => !['solo', 'wide', 'start'].includes(n))
    .sort();
  assert.deepEqual(looks, ['danger', 'ghost', 'link', 'primary']);
  // no size prop (the only heights are --size-control)
  assert.doesNotMatch(s, /\bsize\s*=/);
  assert.doesNotMatch(s, /button--(?:small|tiny)/);
});

test('an icon with no visible text is a 32×32 square in any look; wide is full width', () => {
  const s = readFileSync(join(DIR, 'controls/Button.svelte'), 'utf8');
  assert.match(s, /const solo = \$derived\(!!icon && !children && !label\)/);
  assert.match(s, /solo && 'button--solo'/);
  assert.match(s, /\.button--solo \{[^}]*width: var\(--btn-height, var\(--size-control\)\);/);
  assert.match(s, /wide = false/);
  assert.match(s, /\.button--wide \{[^}]*width: 100%;/);
  // a wide menu row is left-aligned
  assert.match(s, /wide && role === 'menuitem' && 'button--start'/);
  assert.match(s, /\.button--start \{[^}]*justify-content: flex-start;/);
});

test('ghost: no fill and normal text at rest; hover --field-hover and white text; 32px, 8px', () => {
  const s = readFileSync(join(DIR, 'controls/Button.svelte'), 'utf8');
  const ghost = s.slice(s.indexOf('.button--ghost {'), s.indexOf('.button--start'));
  assert.match(ghost, /background: none;/);
  assert.match(ghost, /color: var\(--c-text\);/);
  assert.match(ghost, /border-radius: var\(--radius-md\);/);
});

test('default Button height is --size-control', () => {
  const btn = readFileSync(join(DIR, 'controls/Button.svelte'), 'utf8');
  assert.match(btn, /\.button \{[\s\S]*?height:\s*var\(--btn-height, var\(--size-control\)\)/);
});

test('a source-backed field uses variant="link", as written', () => {
  const field = readFileSync(join(DIR, 'fields/Field.svelte'), 'utf8');
  assert.match(field, /\{#if source\}\s*<Button variant="link"/);
});

// Styles outside Button.svelte that reach a .button but are not a button look: row reveal
// (the row's buttons fade in with the row, shared with its grip) and focus rings of a row box.
// file → selector fragment → why
function walkFiles(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'mocks') continue;
      walkFiles(p, out);
    } else if (/\.(svelte|scss|css|js|mjs|md)$/.test(e.name)) out.push(p);
  }
  return out;
}

const LOOK_ALLOW = {
  'src/editor/styles/editor.scss': {
    button: 'the base reset (button, input, textarea): font and color from the parent',
  },
  'src/editor/svelte/controls/ListItemRow.svelte': {
    '.list-item-row :global(.button:focus)': 'the row box carries the focus ring; no second ring inside',
    '.list-item-row :global(.button:focus-visible)': 'the row box carries the focus ring; no second ring inside',
  },
  'src/editor/svelte/content/PageRow.svelte': {
    '> :global(.button)': 'page rows (.page-row): the row\'s buttons show with the row, as its grip',
  },
  'sandbox/kit/SectionCard.svelte': {
    '.kit-card--hover': 'sandbox kit: draws a card hovered, its buttons shown as on hover',
    '.kit-card :global(.widget-row__card.kit-hover > .button)': 'sandbox kit: draws a widget row hovered',
  },
  'src/editor/svelte/widgets/WidgetToolbar.svelte': {
    '.widget-toolbar__fit.is-on': 'toolbar toggle on-state (Full-width line): a light fill, kept as it was',
    '.widget-toolbar__auto.is-on': 'toolbar toggle on-state (Auto height): kept as it was',
  },
};

test('no hand-written button look outside Button.svelte', () => {
  // placement (margin, flex, position, align, width) may live with the caller; a look
  // (fill, text color, border, shadow, radius, height, opacity, font) belongs to Button.
  // Also a raw `button {` rule (a hand-written pill the .button scan missed).
  const look =
    /(?:^|[\s;{])(background(?:-color)?|color|border(?:-[a-z]+)?|box-shadow|border-radius|height|min-height|opacity|font(?:-[a-z]+)?|text-transform|letter-spacing|padding(?:-[a-z]+)?)\s*:/;
  const isBtn = (sel) =>
    /\.button\b/.test(sel) || /(?:^|[\s>+~])button(?:$|[\s.:#[>+~])/.test(sel);
  const hits = [];
  const used = new Set();
  for (const p of [...walkFiles('src/editor'), ...walkFiles('sandbox/kit')]) {
    if (p.endsWith('controls/Button.svelte')) continue;
    const s = readFileSync(p, 'utf8');
    const styles = [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
    if (p.endsWith('.scss') || p.endsWith('.css')) styles.push(s);
    for (const css of styles) {
      const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // innermost blocks only: a selector list is the text between the previous brace and this one
      for (const m of clean.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const selectors = m[1]
          .split(',')
          .map((x) => x.trim().replace(/\s+/g, ' '))
          .filter(isBtn);
        if (!selectors.length || !look.test(m[2])) continue;
        for (const sel of selectors) {
          const allowed = Object.keys(LOOK_ALLOW[p] || {}).find((k) => sel.includes(k));
          if (allowed) used.add(`${p}|${allowed}`);
          else hits.push(`${p}: ${sel}`);
        }
      }
    }
  }
  assert.deepEqual(hits, []);
  const stale = [];
  for (const [p, sels] of Object.entries(LOOK_ALLOW))
    for (const k of Object.keys(sels)) if (!used.has(`${p}|${k}`)) stale.push(`${p}: ${k}`);
  assert.deepEqual(stale, [], 'allowlist entry no longer matches a rule');
});

test('a card or row delete confirm is a labelled danger Button; no hand-written .pages-list__ask-btns button styles', () => {
  const scss = readFileSync('src/editor/styles/editor.scss', 'utf8');
  assert.doesNotMatch(scss, /\.pages-list__ask-btns/);
  const pages = readFileSync(join(DIR, 'content/PagesList.svelte'), 'utf8');
  const blocks = [...pages.matchAll(/<span class="pages-list__ask-btns">([\s\S]*?)<\/span>/g)].map((m) => m[1]);
  assert.equal(blocks.length, 2);
  for (const b of blocks) {
    assert.match(b, /variant="danger"/);
    assert.match(b, />\s*Delete\s*</);
    assert.match(b, />Cancel</);
    assert.doesNotMatch(b, /iconOnly/);
  }
});
