// Mounts one real Svelte component (compiled, no hand-made copy of its logic) in linkedom, for the
// behaviour tests of the editor's small controls (SegmentedControl, Switch).
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { compile, compileModule } from 'svelte/compiler';
import { sveltePath } from './svelte-files.mjs';

export const { window, document } = parseHTML('<!doctype html><html><body></body></html>');

// Paths are found from this file's place in the repo, not the folder the tests run from (#108).
const repo = fileURLToPath(new URL('../..', import.meta.url));
const inRepo = (p) => (isAbsolute(p) ? p : resolve(repo, p));

let dir;
let svelte;
const clientUrl = new URL('src/index-client.js', import.meta.resolve('svelte/package.json')).href;

/** Set the DOM globals up (once) and the client build of Svelte. */
async function boot() {
  if (svelte) return;
  Object.assign(globalThis, {
    window,
    document,
    ...Object.fromEntries(
      [
        'Node',
        'Element',
        'HTMLElement',
        'Text',
        'Comment',
        'DocumentFragment',
        'Event',
        'MouseEvent',
        'CustomEvent',
      ].map((k) => [k, window[k]]),
    ),
  });
  // linkedom has no focus: track the element focus() was called on as document.activeElement
  let focusedEl = null;
  const HTMLElement = window.HTMLElement;
  HTMLElement.prototype.focus = function () {
    focusedEl = this;
  };
  HTMLElement.prototype.blur = function () {
    if (focusedEl === this) focusedEl = null;
  };
  Object.defineProperty(document, 'activeElement', {
    configurable: true,
    get: () => focusedEl || document.body,
  });
  // linkedom has no Web Animations: Svelte transitions (grow) call element.animate
  window.Element.prototype.animate ??= () => ({ cancel() {}, finished: Promise.resolve() });
  // linkedom calls a listener with `this` unset to the node it was added on: Svelte's delegated
  // events need it
  const EventTarget = Object.getPrototypeOf(window.Node.prototype).constructor;
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    const node = this;
    return add.call(node, type, typeof fn === 'function' ? (e) => fn.call(node, e) : fn, opts);
  };
  // linkedom keeps firstChild / nextSibling on its Node subclasses, Svelte reads them off
  // Node.prototype: make that one ask the node's own class
  for (const name of ['firstChild', 'nextSibling']) {
    const base = Object.getOwnPropertyDescriptor(window.Node.prototype, name).get;
    Object.defineProperty(window.Node.prototype, name, {
      configurable: true,
      get() {
        for (
          let p = Object.getPrototypeOf(this);
          p && p !== window.Node.prototype;
          p = Object.getPrototypeOf(p)
        ) {
          const own = Object.getOwnPropertyDescriptor(p, name);
          if (own?.get) return own.get.call(this);
        }
        return base.call(this);
      },
    });
  }
  // Svelte asks `instanceof` of the media and form element classes linkedom lacks
  for (const k of ['HTMLMediaElement', 'HTMLInputElement', 'HTMLSelectElement'])
    globalThis[k] ??= window[k] ?? class {};
  globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
  globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);
  dir = await mkdtemp(join(repo, 'node_modules', '.dom-test-'));
  // the client build (a plain import of 'svelte' is the server's under Node)
  svelte = await import(clientUrl);
}

const built = new Map();

/** Compile src/editor/svelte/<name> (or a repo path such as sandbox/kit/Variant.svelte) (and the components it imports) to a module file. */
async function build(name) {
  if (built.has(name)) return built.get(name);
  const path = isAbsolute(name) || /^(src|sandbox)\//.test(name)
    ? name
    : name.includes('/')
      ? `src/editor/svelte/${name}`
      : sveltePath(name);
  const base = basename(path);
  const abs = inRepo(path);
  const source = (await readFile(abs, 'utf8')).replace(
    /<style[\s\S]*<\/style>/,
    '',
  );
  const { js } = compile(source, { filename: name, generate: 'client', runes: true });
  const file = join(dir, `${base}.mjs`);
  // a relative import is resolved against the component's own folder (a lib/ module); a
  // sibling component is compiled the same way, and so is a .svelte.js module (runes in a
  // module: ui.svelte.js, dialogs.svelte.js)
  await writeFile(file, await relink(js.code, resolve(abs, '..')));
  // cached only once the compiled copy is written, so a failed build isn't kept (#111)
  built.set(name, file);
  return file;
}

/** Point a compiled file's relative imports at the real files (a rune module and a component: their compiled copies). */
async function relink(code, from) {
  // the client build for `import … from 'svelte'` (onDestroy, tick, …) too
  code = code.replace(/(from\s+)'svelte'/g, `$1'${clientUrl}'`);
  const out = [];
  let last = 0;
  for (const m of code.matchAll(/(from\s+)'(\.\.?\/[^']+)'/g)) {
    const [whole, kw, rel] = m;
    const abs = resolve(from, rel);
    let target = pathToFileURL(abs).href;
    if (abs.endsWith('.svelte')) target = pathToFileURL(await build(abs)).href;
    else if (abs.endsWith('.svelte.js')) target = pathToFileURL(await buildModule(abs)).href;
    out.push(code.slice(last, m.index), `${kw}'${target}'`);
    last = m.index + whole.length;
  }
  return out.join('') + code.slice(last);
}

/** Compile a .svelte.js module (its runes) to a module file. */
async function buildModule(abs) {
  if (built.has(abs)) return built.get(abs);
  const file = join(dir, `${basename(abs)}-${built.size}.mjs`);
  built.set(abs, file);
  const { js } = compileModule(await readFile(abs, 'utf8'), { filename: abs, generate: 'client' });
  await writeFile(file, await relink(js.code, resolve(abs, '..')));
  return file;
}

/** Compile src/editor/svelte/<name> (markup and script only: the scoped styles need Sass) and return its component, mount, unmount, flushSync and createRawSnippet. */
export async function load(name) {
  await boot();
  const file = await build(name);
  const { mount, unmount, flushSync } = svelte;
  const { createRawSnippet } = svelte;
  return {
    Component: (await import(pathToFileURL(file).href)).default,
    mount,
    unmount,
    flushSync,
    createRawSnippet,
  };
}

/** The compiled .svelte.js module src/editor/svelte/<name> (its runes run): the same instance a loaded component imports. */
export async function loadModule(name) {
  await boot();
  return import(pathToFileURL(await buildModule(inRepo(sveltePath(name)))).href);
}

/** Remove the compiled copies. */
export async function cleanup() {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
  svelte = undefined;
  built.clear();
}
