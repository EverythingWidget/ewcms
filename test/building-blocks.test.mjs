// docs/building-blocks.md is the editor's list of "for this job, use this component". It can't go
// stale: a component three or more editor files import is a building block and must be named
// there, and a component the file names must still exist. README points contributors to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/';
const SVELTE = DIR + 'svelte/';
const docs = read('docs/building-blocks.md');

// every .svelte / .js file under src/editor
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(dir + e.name + '/')
      : /\.(svelte|js)$/.test(e.name)
        ? [[dir + e.name, read(dir + e.name)]]
        : [],
  );
const sources = files(DIR);
// a building block: a component that this many other editor files import
const SHARED = 3;
const importers = (name) => {
  const base = name.split('/').pop();
  return sources.filter(
    ([f, s]) => !f.endsWith('/' + base) && (s.includes(`/${base}'`) || s.includes(`'./${base}'`)),
  ).length;
};

test('every shared component (3+ importers) is named in docs/building-blocks.md', () => {
  const shared = svelteNames()
    .filter((f) => f.endsWith('.svelte') && importers(f) >= SHARED)
    .map((f) => f.split('/').pop())
    .sort();
  assert.ok(shared.length >= 15, `found ${shared.length} shared components: the rule broke`);
  const missing = shared.filter((f) => !docs.includes(f));
  assert.deepEqual(
    missing,
    [],
    `not in docs/building-blocks.md: ${missing.join(', ')} (say which job it is the one component for, and a real call)`,
  );
});

test('every component the docs name exists', () => {
  const named = [...docs.matchAll(/`([A-Za-z][\w-]*\.svelte(?:\.js)?)`/g)].map((m) => m[1]);
  assert.ok(named.length >= 20, 'the docs name no components: the pattern broke');
  const gone = named.filter((f) => !svelteNames().some((n) => n.split('/').pop() === f));
  assert.deepEqual(gone, [], `named in docs/building-blocks.md but gone: ${gone.join(', ')}`);
});

test('the docs keep the rules, the in-progress list, and README links to them', () => {
  assert.match(docs, /Before writing markup for a job, look here/);
  assert.match(docs, /guard test/);
  assert.match(docs, /In progress: two systems still; do not add a new copy/);
  assert.match(read('README.md'), /\]\(docs\/building-blocks\.md\)/);
});

// ---- the usage examples: every entry shows its component in 2–5 lines, and they can't go stale

import { parse } from 'svelte/compiler';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelteNames } from './helpers/svelte-files.mjs';

const SECTION = docs.slice(
  docs.indexOf('## One system: use it'),
  docs.indexOf('\n## ', docs.indexOf('## One system: use it') + 1),
);
const bullets = SECTION.split(/\n(?=- \*\*)/).filter((b) => b.startsWith('- **'));
const titleOf = (b) => /^- \*\*(.*?)\*\*/.exec(b)[1];
const examplesOf = (b) =>
  [...b.matchAll(/^ {2}```(\w+)\n([\s\S]*?)\n {2}```/gm)].map((m) => ({
    lang: m[1],
    code: m[2].replace(/^ {2}/gm, ''),
  }));
// entries that are a rule about several places, with no call to copy
const NO_EXAMPLE = ['A font role in Theme', 'Something in the preview that is selected'];

const tokens = read(DIR + 'styles/_tokens.scss');
const mixins = read(DIR + 'styles/_mixins.scss');
const dialogs = read(SVELTE + 'dialogs/dialogs.svelte.js');

/** The props a component declares: the keys of its `let { … } = $props()`. */
function propsOf(file) {
  const src = read(file).replace(/<style[\s\S]*?<\/style>/g, '');
  const ast = parse(src, { modern: true });
  const names = new Set(['children']);
  let rest = false;
  let found = false;
  for (const st of ast.instance?.content.body ?? [])
    for (const d of st.type === 'VariableDeclaration' ? st.declarations : [])
      if (d.init?.type === 'CallExpression' && d.init.callee.name === '$props') {
        found = true;
        assert.equal(d.id.type, 'ObjectPattern', `${file}: declare props as let { … } = $props()`);
        for (const p of d.id.properties)
          if (p.type === 'RestElement') rest = true;
          else names.add(p.key.name ?? p.key.value);
      }
  assert.ok(found, `${file}: no $props() found`);
  return { names, rest };
}

const exportsName = (file, name) =>
  new RegExp(
    `export\\s+(?:async\\s+)?(?:function\\*?|const|let|class)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b`,
  ).test(read(file));

/** Everything wrong with one example (a list of sentences); [] when it is right. */
function problems(lang, code) {
  const out = [];
  const comps = new Map(); // local name → file
  for (const m of code.matchAll(/import\s+(.+?)\s+from\s+(['"])([^'"]+)\2/g)) {
    const file = resolve(SVELTE, m[3]);
    if (!m[3].startsWith('.') || !existsSync(file)) {
      out.push(`import path ${m[3]} is not a file`);
      continue;
    }
    const named = /\{([^}]*)\}/.exec(m[1]);
    for (const n of (named?.[1] ?? '')
      .split(',')
      .map((s) => s.trim().split(/\s+as\s+/)[0])
      .filter(Boolean))
      if (!exportsName(file, n)) out.push(`${m[3]} does not export ${n}`);
    const def = m[1]
      .replace(/\{[^}]*\}/, '')
      .replace(',', '')
      .trim();
    if (def && file.endsWith('.svelte')) comps.set(def, file);
  }
  for (const m of code.matchAll(/\b(?:openDialog|dialog)\('([^']+)'/g))
    if (!new RegExp(`'${m[1]}'`).test(dialogs.slice(dialogs.indexOf('DIALOGS'), dialogs.indexOf('];'))))
      out.push(`'${m[1]}' is not in DIALOGS`);
  if (lang === 'scss') {
    for (const m of code.matchAll(/var\((--[\w-]+)/g))
      if (!tokens.includes(`${m[1]}:`)) out.push(`token ${m[1]} is not in _tokens.scss`);
    for (const m of code.matchAll(/@include\s+([\w-]+)/g))
      if (!mixins.includes(`@mixin ${m[1]}`)) out.push(`mixin ${m[1]} is not in _mixins.scss`);
  }
  if (lang === 'svelte') {
    const seen = new WeakSet();
    const visit = (n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (Array.isArray(n)) return n.forEach(visit);
      if (n.type === 'Component') {
        const file = comps.get(n.name);
        if (!file) out.push(`<${n.name}> is used but not imported`);
        else {
          const { names, rest } = propsOf(file);
          const used = [
            ...n.attributes
              .filter((a) => ['Attribute', 'BindDirective', 'ClassDirective'].includes(a.type))
              .map((a) => (a.type === 'ClassDirective' ? 'class' : a.name)),
            ...n.fragment.nodes
              .filter((c) => c.type === 'SnippetBlock')
              .map((c) => c.expression.name),
          ];
          for (const p of used)
            if (!names.has(p) && !(rest && /^(aria-|data-)/.test(p)))
              out.push(`<${n.name}> has no prop ${p} (${file.split('/').pop()})`);
        }
      }
      for (const k of Object.keys(n)) if (k !== 'parent') visit(n[k]);
    };
    visit(parse(code, { modern: true }).fragment);
  }
  return out;
}

test('every entry has a tiny usage example (2–5 lines), except the listed rules', () => {
  assert.ok(bullets.length >= 25, `found ${bullets.length} entries: the pattern broke`);
  const bare = bullets
    .filter((b) => !NO_EXAMPLE.some((t) => titleOf(b).startsWith(t)))
    .filter((b) => !examplesOf(b).length)
    .map(titleOf);
  assert.deepEqual(bare, [], `no example (a fenced block under the entry): ${bare.join('; ')}`);
  for (const b of bullets)
    for (const e of examplesOf(b))
      assert.ok(e.code.split('\n').length <= 5, `"${titleOf(b)}": an example is over 5 lines`);
});

test('every usage example is real: imports resolve, props are declared by the component', () => {
  const all = bullets.flatMap((b) => examplesOf(b).map((e) => ({ title: titleOf(b), ...e })));
  assert.ok(all.length >= 25, 'found no examples: the pattern broke');
  const bad = all.flatMap((e) => problems(e.lang, e.code).map((p) => `"${e.title}": ${p}`));
  assert.deepEqual(bad, [], `fix the example in docs/building-blocks.md:\n${bad.join('\n')}`);
});

test('the example check catches a wrong prop, a wrong path and a missing export', () => {
  const field = (attrs) =>
    `<script>import Field from './fields/Field.svelte';</script>\n<Field ${attrs} />`;
  assert.deepEqual(problems('svelte', field('label="x" onvalue={f}')), []);
  assert.match(problems('svelte', field('lable="x"')).join(), /no prop lable/);
  assert.match(problems('svelte', field('label="x" bind:nope')).join(), /no prop nope/);
  assert.match(
    problems('svelte', '<script>import X from "./Gone.svelte";</script>').join(),
    /not a file/,
  );
  assert.match(
    problems('js', "import { nope } from './state/toasts.svelte.js';").join(),
    /does not export nope/,
  );
  assert.match(problems('scss', '.a { z-index: var(--z-nope); }').join(), /--z-nope/);
});
