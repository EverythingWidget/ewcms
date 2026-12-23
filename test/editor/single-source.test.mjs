import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { svelteNames } from '../helpers/svelte-files.mjs';
import { BUILTIN_WIDGETS, TEMPLATE_WIDGETS } from '../../src/widgets/index.js';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) => noComments((s.match(/<style[\s\S]*?<\/style>/) || [''])[0]);

const FILES = svelteNames().filter((f) => f.endsWith('.svelte'));
const SOURCES = FILES.map((f) => ({ name: f, text: read(DIR + f) }));
const EDITOR_SCSS = noComments(read('src/editor/styles/editor.scss'));

test('the scan sees the editor components, in every area folder', () => {
  assert.ok(FILES.length > 100, `only ${FILES.length} .svelte files under ${DIR}`);
  const folders = new Set(FILES.map((f) => f.split('/')[0]));
  assert.ok(folders.size >= 10, `only ${folders.size} area folders: ${[...folders].join(', ')}`);
});

const RULES = [
  {
    name: 'the busy spinner is drawn by BusyIndicator only',
    owners: ['shell/BusyIndicator.svelte'],
    markup: [/busy__spinner/, /fa-spinner/],
    style: [/\.busy\b|busy-spin/],
  },
  {
    name: 'the colour picker opens through ColorPickerPopover only',
    owners: ['fields/ColorPickerPopover.svelte'],
    markup: [/<ColorPicker[\s>]/],
  },
  {
    name: 'ColorSlot and ColorElement leave the colour undo hold to ColorPickerPopover',
    in: ['fields/ColorSlot.svelte', 'fields/ColorElement.svelte'],
    raw: [/store\?\.hold|store\.hold\(/, /store\?\.release|store\.release\(/],
  },
  {
    name: 'option lists are Dropdown: no .select__list, Style list shell or self-placed listbox',
    owners: ['controls/Dropdown.svelte', 'controls/Popover.svelte'],
    markup: [/class="select__list"/, /class=\{\['select__list'/, /class="widget-toolbar__menu"/],
    style: [/\.select__list\s*\{/],
    check: ({ markup: m, style: css }) =>
      /role="listbox"/.test(m) && (/popover="manual"/.test(m) || /position:\s*fixed/.test(css))
        ? 'a hand-written floating listbox shell'
        : undefined,
  },
  {
    name: 'a field error is ErrorMessage: no reserved error slot, no hand-written error line',
    markup: [/error-slot/, /class="[^"]*widget-toolbar__err/],
    style: [/\.error-slot\b/, /\.widget-toolbar__err\b/],
  },
  {
    name: 'a .field group is made by Field only',
    owners: ['fields/Field.svelte'],
    markup: [
      /class="[^"]*(?<![\w-])field(?![\w-])[^"]*"/,
      /class=\{\[[^\]]*['"]field['"]/,
      /class="[^"]*\btf__(?:name|lead)\b/,
    ],
  },
  {
    name: 'a .field__label row is made by Field only (and the Source card)',
    owners: ['fields/Field.svelte', 'sources/SourceField.svelte'],
    markup: [/class="[^"]*\bfield__label\b/, /['"]field__label['"]/],
  },
  {
    name: 'no component styles a Field label row of its own',
    owners: ['fields/Field.svelte'],
    style: [/\.field(?:__label|__lead|__name)?\s*[{,]/],
    prepare: (css) => css.replace(/\.scroll-backdrop--off :global\([^{]*\{/g, ''),
  },
  {
    name: 'hint markup and .hint rules are Hint only',
    owners: ['controls/Hint.svelte'],
    markup: [/class="(?:[^"]* )?hint(?![\w-])/, /class=\{\[[^\]]*['"](?:[^'"]* )?hint(?![\w-])/],
    style: [/\.hint\b/],
    scss: [/\.hint\b/],
  },
  {
    name: 'the help note shell is InfoHelp on Popover only',
    owners: ['controls/InfoHelp.svelte', 'controls/Popover.svelte'],
    markup: [/class="info-help__note"/],
    style: [/\.info-help__note\b/, /--c-help-note/],
    raw: [/const W = 232/],
  },
  {
    name: 'a .field__input element is made by Input only',
    owners: ['controls/Input.svelte'],
    check: ({ markup: m }) => {
      for (const t of m.matchAll(/<(input|textarea|div)\b([^>]*?)\/?>/gs))
        if (/\btf__input\b/.test(t[2])) return `a hand-written <${t[1]}> with tf__input`;
      if (/<(div|span)\b[^>]*contenteditable[^>]*field__input/.test(m))
        return 'a contenteditable field__input';
    },
  },
  {
    name: 'the ⋯ menu is a Popover: no placeMenu(), no .more shell',
    owners: ['sections/SectionToolbar.svelte', 'controls/Popover.svelte'],
    markup: [/function placeMenu\s*\(/, /r\.bottom \+ 4/],
    style: [/\.more\s*\{/],
  },
  {
    name: 'a page card and its parts are PageCard only',
    owners: ['content/PageCard.svelte'],
    markup: [/class="page-card"|['"]prow['"]|class="page-card__(lead|open|title|path)/],
    style: [/\.page-card(__lead|__open|__title|__path|__grip|__pin|__dot)?\s*\{/],
  },
  {
    name: "a list's drop line is the drop-line mixin",
    style: [/is-drop-(before|after)::(before|after)/],
  },
  {
    name: 'the reset arrow is ResetArrow only',
    owners: ['controls/ResetArrow.svelte'],
    raw: [/\.field__reset\b|\.color-element__role-reset\b/, /<button[\s\S]{0,400}fa-rotate-left/],
  },
  {
    name: 'segmented groups are SegmentedControl: no seg / hset markup, no look of their own',
    owners: ['controls/SegmentedControl.svelte'],
    markup: [
      /class="[^"]*\b(?:seg|hset)(?:__btn)?\b/,
      /class=\{\[[^\]]*['"](?:seg|hset)(?:__btn)?\b/,
    ],
    scss: [],
    check: ({ style: css }) => {
      const LOOK = /\b(?:background|box-shadow|border|padding|color|height|width|font-size)\b/;
      const clean = css.replace(/\.scroll-backdrop--off :global\([^{]*\{[^}]*\}/g, '');
      for (const m of clean.matchAll(/([^{}]*\.(?:seg|hset)(?:__btn|--\w+)?\b[^{}]*)\{([^}]*)\}/g))
        if (LOOK.test(m[2])) return `a look for ${m[1].trim()}`;
    },
  },
  {
    name: 'a switch is Switch only: no switch markup or .switch rules, no checkbox used as one',
    owners: ['controls/Switch.svelte'],
    markup: [/<input[^>]*role="switch"/, /class="[^"]*\bswitch\b/, /class=\{\[[^\]]*['"]switch\b/],
    style: [/\.switch\b/],
    scss: [/\.switch\b/],
  },
  {
    name: 'a checkbox is not used as a switch',
    owners: ['dialogs/PublishDialog.svelte', 'controls/Switch.svelte'],
    markup: [/type="checkbox"/],
  },
  {
    name: 'card chrome markup (bar, body, foot) is Card only',
    owners: ['controls/Card.svelte', 'controls/Collapsible.svelte'],
    markup: [
      /class=\{\['(?:card|collapsible)__(?:bar|clip|inner|foot|toggle|title|head)/,
      /class="(?:card|collapsible)__(?:bar|clip|inner|foot|toggle|title|head)/,
    ],
  },
  {
    name: 'motion, entrance and backdrop components use Field: no .f chrome, no type="range"',
    in: [
      'animations/MotionField.svelte',
      'widgets/WidgetMotion.svelte',
      'animations/AnimEditor.svelte',
      'animations/MotionGroups.svelte',
      'animations/EntranceCurtain.svelte',
      'animations/EntranceFade.svelte',
      'animations/EntrancePageCurtain.svelte',
      'animations/EntranceCard.svelte',
      'animations/EntranceCurtainTimeline.svelte',
      'content/ScrollBackdrop.svelte',
      'content/ScrollBackdropCard.svelte',
      'content/PageMotionPanel.svelte',
      'animations/AnimationsPanel.svelte',
    ],
    markup: [/class="[^"]*\bf\b[^"]*"/, /class=\{\[[^\]]*['"]f['"]/, /\bf__[a-z]/, /type="range"/],
  },
  {
    name: 'a settings pop-up is SettingsPopup: no drag, placement, header, Locate or close of its own',
    owners: ['controls/SettingsPopup.svelte'],
    raw: [/popup\.(place|drag)\(/],
  },
  {
    name: 'a list item with a chevron is ListItem (or one of the items that stay their own)',
    owners: [
      'controls/ListItem.svelte',
      'controls/Card.svelte',
      'widgets/WidgetCard.svelte',
      'content/PagesList.svelte',
      'controls/Collapsible.svelte',
      'fields/ColorElement.svelte',
      'animations/EntranceCurtain.svelte',
    ],
    markup: [/fa-chevron-right/],
  },
  {
    name: 'a slider is the shared Slider: no hand-written range input or role="slider"',
    owners: [
      'controls/Slider.svelte',
      'fields/ColorPicker.svelte',
      'animations/EntranceCurtainTimeline.svelte',
    ],
    check: ({ raw }) =>
      raw
        .split('\n')
        .some(
          (line) =>
            /type=["'{]?\s*["']?range\b|role=["']slider["']/.test(line) &&
            !/\[type="range"\]/.test(line),
        )
        ? 'a hand-written slider: use Field type="slider"'
        : undefined,
  },
];

for (const rule of RULES)
  test(rule.name, () => {
    const scope = SOURCES.filter((s) =>
      rule.in ? rule.in.includes(s.name) : !rule.owners?.includes(s.name),
    );
    if (rule.in) assert.equal(scope.length, rule.in.length, 'a file the rule names is gone');
    for (const o of rule.owners ?? [])
      assert.ok(FILES.includes(o), `owner ${o} is gone: fix the rule`);
    assert.ok(scope.length > 0, 'the rule scanned no file');
    const problems = [];
    for (const { name, text } of scope) {
      const parts = {
        markup: markup(text),
        style: (rule.prepare ?? ((x) => x))(styles(text)),
        raw: text,
      };
      for (const kind of ['markup', 'style', 'raw'])
        for (const re of rule[kind] ?? [])
          if (re.test(parts[kind])) problems.push(`${name}: ${kind} ${re}`);
      const why = rule.check?.(parts);
      if (why) problems.push(`${name}: ${why}`);
    }
    for (const re of rule.scss ?? []) if (re.test(EDITOR_SCSS)) problems.push(`editor.scss: ${re}`);
    assert.deepEqual(problems, []);
  });

test('every <Switch> has a name: a label or labelledby', () => {
  let seen = 0;
  for (const { name, text } of SOURCES)
    for (const tag of markup(text).match(/<Switch\b[^>]*>/g) ?? []) {
      seen++;
      assert.match(tag, /(?:\{label\}|\blabel=|\blabelledby=)/, `${name}: ${tag} has no name`);
    }
  assert.ok(seen >= 4, `only ${seen} <Switch> found: the pattern broke`);
});

{
  const DIR = 'src/editor/svelte';
  const RAW_BUTTON_ALLOW = {
    'controls/Button.svelte': 'the primitive: its root is the native button',
    'controls/ResetArrow.svelte': 'the shared reset arrow: its root is the native button',
    'content/PageCard.svelte': 'the page card: its open button and grip',
    'animations/AnimLibrary.svelte': 'animations section, later pass',
    'widgets/WidgetCard.svelte': 'widget card (.widget-card), out of scope',
    'controls/Tabs.svelte': 'inner parts of the tab list',
    'controls/SegmentedControl.svelte': 'inner segment options',
    'controls/Select.svelte': 'the combobox trigger, inner control chrome',
    'controls/Card.svelte': 'title bar toggle when a Collapsible passes toggle',
    'controls/Collapsible.svelte': 'the open/close caret',
    'controls/ListItem.svelte': 'the list item main button and its grip',
    'fields/ListField.svelte': 'the list item grip',
    'controls/InfoHelp.svelte': 'the help trigger that opens the note, inner control',
    'fields/ColorElement.svelte':
      'swatches, custom well, opacity stepper, field reset, fold header — colour wells / inner field chrome',
    'fields/ColorSlot.svelte': 'the colour well / picker thumb',
    'fields/ImageField.svelte': 'the image thumb — inner Field chrome',
    'fields/NumberStepper.svelte': 'the number steppers — inner Field chrome',
    'fields/RichField.svelte':
      'compact 28x28 rich-text toolbar icon buttons and inline link bar Apply button',
    'fields/RoleColorsPicker.svelte': 'the role list items of the radio group, picker cells',
    'fields/PlacementPicker.svelte': 'the placement picker toggle and its grid cells',
    'animations/EasePicker.svelte': 'the ease picker toggle and its option cells',
    'dialogs/MediaDialog.svelte': 'media picker tiles',
    'dialogs/WidgetsDialog.svelte': 'widget-type picker tiles',
    'sources/SourceField.svelte': 'the field trigger, like Select’s combobox',
    'animations/EntranceCurtainTimeline.svelte': 'the timeline drag handle',
    'content/PageHead.svelte':
      'crumbs and the preview picker (unique typography chrome, not a generic action)',
    'dialogs/ExplorerHead.svelte': 'window crumb chrome, same as PageHead',
    'shell/Breadcrumb.svelte': 'breadcrumb path links, same crumb chrome as PageHead',
    'animations/MotionElements.svelte': 'list items and a 16px field-style reset',
  };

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
      const name = p
        .slice(DIR.length + 1)
        .split('\\')
        .join('/');
      const n = (markup(readFileSync(p, 'utf8')).match(/<button\b/g) || []).length;
      if (!n) continue;
      seen.add(name);
      if (!RAW_BUTTON_ALLOW[name]) hits.push(`${name}: ${n} raw <button> (not allowlisted)`);
    }
    assert.deepEqual(hits, []);
    const missing = Object.keys(RAW_BUTTON_ALLOW).filter((f) => !seen.has(f));
    assert.deepEqual(missing, [], 'allowlist entry with no raw <button> (drop it or fix the scan)');
    for (const [f, reason] of Object.entries(RAW_BUTTON_ALLOW)) {
      assert.ok(typeof reason === 'string' && reason.trim(), `${f}: needs a one-line reason`);
    }
  });
}

{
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
    'src/editor/svelte/controls/ListItem.svelte': {
      '.list-item :global(.button:focus)':
        'the list item box carries the focus ring; no second ring inside',
      '.list-item :global(.button:focus-visible)':
        'the list item box carries the focus ring; no second ring inside',
    },
    'src/editor/sandbox/kit/SectionCard.svelte': {
      '.kit-card--hover': 'sandbox kit: draws a card hovered, its buttons shown as on hover',
      '.kit-card :global(.widget-card.kit-hover > .button)':
        'sandbox kit: draws a widget card hovered',
    },
    'src/editor/svelte/widgets/WidgetToolbar.svelte': {
      '.widget-toolbar__fit.is-on':
        'toolbar toggle on-state (Full-width line): a light fill, kept as it was',
      '.widget-toolbar__align.is-on':
        'toolbar toggle on-state (line alignment): same look as Full-width line',
      '.widget-toolbar__auto.is-on': 'toolbar toggle on-state (Auto height): kept as it was',
    },
  };

  test('no hand-written button look outside Button.svelte', () => {
    const look =
      /(?:^|[\s;{])(background(?:-color)?|color|border(?:-[a-z]+)?|box-shadow|border-radius|height|min-height|opacity|font(?:-[a-z]+)?|text-transform|letter-spacing|padding(?:-[a-z]+)?)\s*:/;
    const isBtn = (sel) =>
      /\.button\b/.test(sel) || /(?:^|[\s>+~])button(?:$|[\s.:#[>+~])/.test(sel);
    const hits = [];
    const used = new Set();
    for (const p of [...walkFiles('src/editor')].map((f) => f.split('\\').join('/'))) {
      if (p.endsWith('controls/Button.svelte')) continue;
      const s = readFileSync(p, 'utf8');
      const styles = [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
      if (p.endsWith('.scss') || p.endsWith('.css')) styles.push(s);
      for (const css of styles) {
        const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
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
}

{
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

  const ALLOW = [];

  const PROP = /(?:^|[\s;{])opacity\s*:\s*([^;}]+)/g;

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
}

{
  const read = (f) => readFileSync(f, 'utf8');

  function files(dir, ext) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return files(p, ext);
      return ext.test(e.name) ? [p] : [];
    });
  }

  function noComments(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  }

  function styleOf(src, file) {
    if (file.endsWith('.scss')) return src;
    return [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  }

  const RAW =
    /(?:^|[^\w-])(?:transition|animation)(?:-duration)?\s*:[^;{}]*?(?<![\w-])(\d*\.?\d+)s\b/gi;

  test('no raw <n>s duration in a transition or animation in src/editor svelte/scss', () => {
    const hits = [];
    for (const f of files('src/editor', /\.(svelte|scss)$/)) {
      if (f === 'src/editor/styles/_tokens.scss') continue;
      const css = noComments(styleOf(read(f), f));
      for (const m of css.matchAll(RAW)) hits.push(`${f}: ${m[0].trim().slice(0, 80)}`);
    }
    assert.deepEqual(hits, []);
  });

  test('no raw duration in the editor motion code (GSAP: duration: 0.35)', () => {
    const SITE_ANIMATION_DEFAULTS = ['src/editor/svelte/widgets/WidgetMotion.svelte'];
    const hits = [];
    for (const f of files('src/editor', /\.(js|svelte)$/)) {
      if (SITE_ANIMATION_DEFAULTS.includes(f)) continue;
      let src = noComments(read(f));
      if (f.endsWith('.svelte')) src = src.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
      for (const m of src.matchAll(/\bduration:\s*(?:(?!0\b)\d*\.?\d+\b|['"]\d*\.?\d+m?s['"])/g))
        hits.push(`${f}: ${m[0]}`);
    }
    assert.deepEqual(hits, []);
  });
}

{
  test('no hand-written item-action button color outside the mixin', () => {
    const files = [
      ...svelteNames()
        .filter((f) => f.endsWith('.svelte'))
        .map((f) => 'src/editor/svelte/' + f),
      ...readdirSync('src/editor/styles')
        .filter((f) => f.endsWith('.scss') && f !== '_mixins.scss')
        .map((f) => 'src/editor/styles/' + f),
    ];
    const copies = [];
    for (const f of files) {
      const css = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/@include item-actions\([^)]*\)/g, '');
      for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const sel = m[1];
        const body = m[2];
        if (!/\.button\b/.test(sel)) continue;
        if (!/color\s*:\s*var\(--c-text-faint\)/.test(body)) continue;
        copies.push(`${f}: ${sel.trim().replace(/\s+/g, ' ').slice(0, 120)}`);
      }
    }
    assert.deepEqual(copies, []);
  });
}

test('re-render decisions live in renderOnChange only: no editor file renders a field by itself', () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? walk(`${dir}/${e.name}`)
        : /\.(m?js|svelte)$/.test(e.name)
          ? [`${dir}/${e.name}`]
          : [],
    );
  const editor = walk('src/editor').filter((f) => !f.includes('/server/'));
  assert.ok(editor.length > 100, `only ${editor.length} editor files scanned`);
  for (const f of editor) {
    const src = noComments(read(f));
    if (f !== 'src/editor/overlay/layout-sync.js')
      assert.doesNotMatch(src, /\bkindOf\b|\brenderKeyOf\b/, f);
  }
  const sync = noComments(read('src/editor/overlay/layout-sync.js'));
  assert.match(sync, /renderKeyOf\(widget\)/);
  assert.doesNotMatch(sync, /widget\.(label|title|src|caption|body|fields|images)\b/);
  for (const f of editor)
    assert.doesNotMatch(read(f), /renderSections\([^)]*(label|src|href|url|caption|title)\b/, f);
});

test('no selection or hover field is written outside ui.svelte.js', () => {
  const fields =
    'picked|hoverEl|anim|selection|widget|multi|popup|section|selSections?|peek|hot|link|anchor|mod|secRows';
  const write = new RegExp(`\\bui\\.(${fields})\\s*=[^=]`);
  const files = readdirSync('src/editor', { recursive: true })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.(js|mjs|svelte)$/.test(f) && f !== 'svelte/state/ui.svelte.js');
  assert.ok(files.length > 100, `only ${files.length} editor files scanned`);
  // App.svelte keeps one on purpose: a widget opened anywhere drops the several selected
  const kept = /if \(ui\.widget && untrack\(\(\) => ui\.multi\.length\)\) ui\.multi = \[\];/;
  for (const f of files) assert.doesNotMatch(read(`src/editor/${f}`).replace(kept, ''), write, f);
});

const WIDGET_NAMES = [...BUILTIN_WIDGETS, ...TEMPLATE_WIDGETS].map((t) => t.type).join('|');
const WIDGET_NAME_CHECK = new RegExp(
  `(===|!==)\\s*'(${WIDGET_NAMES})'|'(${WIDGET_NAMES})'\\s*(===|!==)|\\[\\s*'(${WIDGET_NAMES})'\\s*,[^\\]]*\\]\\s*\\.includes`,
);
const codeOnly = (s) =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const under = (dir, ext) =>
  readdirSync(dir, { recursive: true })
    .map((f) => `${dir}/${f.replaceAll('\\', '/')}`)
    .filter((f) => ext.test(f));
const NOT_IN = [
  {
    name: 'auto-follow is written only by the editor place / move, never when a page loads',
    files: under('src', /\.(m?js|svelte)$/).filter(
      (f) =>
        ![
          'src/render/layout/auto-follow.js',
          'src/render/layout/index.js',
          'src/editor/overlay/layout-ops.js',
        ].includes(f),
    ),
    forbid: /autoFollowLink|autoFollowUnder|applyAutoFollow|from ['"].*auto-follow/,
    min: 100,
  },
  {
    name: 'only ExplorerSplit and explorer-split.js write .explorer-split',
    files: under('src', /\.(svelte|m?js|scss)$/).filter(
      (f) => !f.endsWith('dialogs/ExplorerSplit.svelte') && !f.endsWith('explorer-split.js'),
    ),
    forbid: /(?:^|\n)\s*\.explorer-split/,
    min: 100,
  },
  {
    name: 'the renderer does not pick a role-colours class itself: roleColorsClass is not called there',
    files: ['src/render/layout/index.js', 'src/render/shell/header.js'],
    forbid: /roleColorsClass\(/,
    min: 2,
  },
  {
    name: 'one fill name: no --item-fill anywhere',
    files: [
      'src/widgets/list/style.scss',
      'src/widgets/list/item-style.js',
      'src/render/theme/colors.js',
    ],
    forbid: /--item-fill/,
    min: 3,
  },
  {
    name: 'the places that checked a widget name ask its declaration instead',
    files: [
      'src/editor/svelte/widgets/WidgetInspector.svelte',
      'src/editor/svelte/dialogs/WidgetsDialog.svelte',
      'src/render/content/routes.js',
      'src/render/theme/defaults.js',
      'src/editor/overlay/layout-ops.js',
      'src/editor/svelte/templates/TemplatePanel.svelte',
      'src/editor/svelte/widgets/WidgetLayout.svelte',
    ],
    forbid: WIDGET_NAME_CHECK,
    stripComments: true,
    min: 7,
  },
  {
    name: 'the editor loads, saves, checks the status and publishes only through the data layer',
    files: under('src/editor', /\.(m?js|svelte)$/).filter(
      (f) =>
        !f.startsWith('src/editor/data/') &&
        !f.startsWith('src/editor/server/') &&
        !f.startsWith('src/editor/sandbox/'),
    ),
    forbid:
      /fetch\([^)]*__editor\/(content|save|status|publish)|json\(\s*['"`]\/__editor\/(content|save|status|publish)|\bsource\.(load|saveDev|status|publish)\(|\bsaveDev\b/,
    min: 100,
  },
];
for (const rule of NOT_IN)
  test(rule.name, () => {
    assert.ok(rule.files.length >= rule.min, `only ${rule.files.length} files scanned`);
    const hits = rule.files.filter((f) =>
      rule.forbid.test(rule.stripComments ? codeOnly(read(f)) : read(f)),
    );
    assert.deepEqual(hits, []);
  });

test('the publish and template dialogs reach the data layer through data/index.js', () => {
  for (const f of [
    'src/editor/svelte/dialogs/PublishDialog.svelte',
    'src/editor/svelte/templates/TemplateActions.svelte',
  ])
    assert.match(read(f), /import \{ dataLayer \} from '(\.\.?\/)+data\/index\.js'/, f);
});

const ONLY_IN = [
  {
    name: 'the handles, size tag, drag and grid lines exist once, in the overlay (the menu has no copy)',
    checks: [
      [/class="handle"|data-h=|\.handle\b/, ['src/editor/overlay/overlay.js']],
      [/tagHtml\(/, ['src/editor/overlay/overlay.js', 'src/editor/overlay/widget-tag.js']],
      [
        /import \{[^}]*\b(nearest|linesOf)\b[^}]*\} from '[^']*geometry/,
        [
          'src/editor/overlay/overlay-drag.js',
          'src/editor/overlay/overlay-rows.js',
          'src/editor/overlay/overlay-select.js',
        ],
      ],
      [
        /data-header-menu|data-header-grid/,
        [
          'src/editor/overlay/header-menu.js',
          'src/editor/overlay/overlay.js',
          'src/editor/theme-vars.js',
        ],
      ],
      [/['"`]--re['"`:]/, ['src/editor/overlay/overlay-drag.js']],
      [/HEADER, ['"`]\/menuArea['"`]/, ['src/editor/overlay/header-menu.js']],
    ],
    dir: 'src/editor',
  },
];
for (const rule of ONLY_IN)
  test(rule.name, () => {
    const files = under(rule.dir, /\.(js|svelte)$/);
    assert.ok(files.length > 100, `only ${files.length} files scanned`);
    for (const [re, owners] of rule.checks)
      assert.deepEqual(files.filter((f) => re.test(read(f))).sort(), owners, String(re));
  });

test('iframe markup is written only by the embed widget renderer', () => {
  const files = under('src/widgets', /\.(js|scss)$/).filter(
    (f) => !/\/embed\/(render|parse)\.js$/.test(f),
  );
  assert.ok(files.length >= 10, `only ${files.length} files scanned`);
  assert.deepEqual(
    files.filter((f) => /<iframe\b/.test(read(f))),
    [],
  );
});

test('Publish never forces, skips hooks, stashes, resets or cleans', () => {
  const files = ['src/editor/server/site-git.mjs', 'src/editor/server/local-data-layer.mjs'];
  for (const rel of files) {
    const code = noComments(read(rel));
    for (const bad of [
      /--force/,
      /--no-verify/,
      /--tags/,
      /'--hard'/,
      /'clean'/,
      /'stash'/,
      /'-f'/,
      /'checkout'/,
      /'--autostash'/,
    ])
      assert.doesNotMatch(code, bad, rel);
  }
});

test('only the data layer commits, pushes, fetches or rebases in the editor', () => {
  const files = under('src/editor', /\.(m?js|svelte)$/).filter(
    (f) => !f.endsWith('server/local-data-layer.mjs') && !f.endsWith('server/site-git.mjs'),
  );
  assert.ok(files.length > 100, `only ${files.length} files scanned`);
  for (const f of files) {
    const src = read(f);
    assert.doesNotMatch(src, /\bgit\(\s*\w+,\s*\[\s*'(commit|push|fetch|rebase|add|reset)'/, f);
    assert.doesNotMatch(src, /\b(execFile|spawn|exec)(Sync)?\(\s*['"]git['"]/, f);
  }
});

const stripGlobalStyles = (css) => css.replace(/:global\([^)]*\)/g, '');

const cardProblems = (source) => {
  const m = markup(source);
  const css = stripGlobalStyles(styles(source));
  const out = [];
  for (const re of [
    /class="(?:[^"]*\s)?card(?:--[\w-]+|__[\w-]+)?(?:\s|")/,
    /class=\{\[[^\]]*['"]card(?:--[\w-]+|__[\w-]+)?['"]/,
    /class:card(?:--[\w-]+|__[\w-]+)?(?![\w-])/,
    /\bdata-card=/,
  ]) {
    if (re.test(m)) out.push(`markup ${re}`);
  }
  if (/\.card(?:--[\w-]+|__[\w-]+)?(?![\w-])/.test(css)) out.push('style .card');
  return out;
};

const listItemProblems = (source) => {
  const m = markup(source);
  const css = stripGlobalStyles(styles(source));
  const out = [];
  for (const re of [
    /class="(?:[^"]*\s)?list-item(?:--[\w-]+|__[\w-]+)?(?:\s|")/,
    /class=\{\[[^\]]*['"]list-item(?:--[\w-]+|__[\w-]+)?['"]/,
    /class:list-item(?:--[\w-]+|__[\w-]+)?(?![\w-])/,
  ]) {
    if (re.test(m)) out.push(`markup ${re}`);
  }
  if (/\.list-item(?:--[\w-]+|__[\w-]+)?(?![\w-])/.test(css)) out.push('style .list-item');
  return out;
};

test('#317: no hand-built .card markup or styles outside Card.svelte', () => {
  const problems = [];
  for (const { name, text } of SOURCES) {
    if (name === 'controls/Card.svelte') continue;
    for (const p of cardProblems(text)) problems.push(`${name}: ${p}`);
  }
  assert.deepEqual(problems, []);
  assert.ok(cardProblems('<div class="card"><div class="card__bar">Title</div></div>').length > 0);
  assert.ok(cardProblems("<div class={['card', 'is-selected']}>Item</div>").length > 0);
  assert.ok(cardProblems('<style>.card { padding: 8px; }</style>').length > 0);
  assert.deepEqual(cardProblems('<style>:global(.card.page-card) { opacity: 0.5; }</style>'), []);
});

test('#317: no hand-built .list-item markup or styles outside ListItem.svelte', () => {
  const problems = [];
  for (const { name, text } of SOURCES) {
    if (name === 'controls/ListItem.svelte') continue;
    for (const p of listItemProblems(text)) problems.push(`${name}: ${p}`);
  }
  assert.deepEqual(problems, []);
  assert.ok(
    listItemProblems('<div class="list-item"><span class="list-item__name">Row</span></div>')
      .length > 0,
  );
  assert.ok(
    listItemProblems("<div class={['list-item', selected && 'is-selected']}>Row</div>").length > 0,
  );
  assert.ok(listItemProblems('<style>.list-item { gap: 8px; }</style>').length > 0);
  assert.deepEqual(listItemProblems('<style>:global(.list-item) { gap: 8px; }</style>'), []);
});
