// The editor's components and modules live in area folders under src/editor/svelte/
// (shell, state, controls, fields, dialogs, content, sections, widgets, animations, theme,
// templates, site-settings, sources). One place that finds them, wherever the folder.
import { readdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SVELTE_DIR = fileURLToPath(new URL('../../src/editor/svelte/', import.meta.url));

/** Every file under src/editor/svelte (recursively), as repo paths: "src/editor/svelte/fields/Field.svelte". */
export function svelteFiles() {
  return readdirSync(SVELTE_DIR, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== 'README.md')
    .map((e) => 'src/editor/svelte/' + relative(SVELTE_DIR, join(e.parentPath, e.name)).split('\\').join('/'))
    .sort();
}

const byName = new Map();
/** The repo path of an editor component or module by its file name ("Field.svelte" → "src/editor/svelte/fields/Field.svelte"). */
export function sveltePath(name) {
  if (!byName.size)
    for (const p of svelteFiles()) {
      const b = basename(p);
      if (byName.has(b)) throw new Error(`two editor files named ${b}: ${byName.get(b)} and ${p}`);
      byName.set(b, p);
    }
  const p = byName.get(basename(name));
  if (!p) throw new Error(`no editor file named ${name} under src/editor/svelte/`);
  return p;
}

/** The same files as paths relative to src/editor/svelte/: "fields/Field.svelte". */
export const svelteNames = () => svelteFiles().map((p) => p.slice('src/editor/svelte/'.length));
