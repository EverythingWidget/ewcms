// Mounts one real Svelte component (compiled, no hand-made copy of its logic) in linkedom, for the
// behaviour tests of the editor's small controls (SegmentedControl, Switch).
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { compile } from 'svelte/compiler';

export const { window, document } = parseHTML('<!doctype html><html><body></body></html>');

let dir;
let svelte;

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
  dir = await mkdtemp(join('node_modules', '.dom-test-'));
  // the client build (a plain import of 'svelte' is the server's under Node)
  svelte = await import(
    new URL('src/index-client.js', import.meta.resolve('svelte/package.json')).href
  );
}

const built = new Map();

/** Compile src/editor/svelte/<name> (and the components it imports) to a module file. */
async function build(name) {
  if (built.has(name)) return built.get(name);
  const source = (await readFile(`src/editor/svelte/${name}`, 'utf8')).replace(
    /<style[\s\S]*<\/style>/,
    '',
  );
  const { js } = compile(source, { filename: name, generate: 'client', runes: true });
  const file = join(dir, `${name}.mjs`);
  built.set(name, file);
  // a relative import is resolved against the component's own folder (a lib/ module); a
  // sibling component is compiled the same way
  let code = js.code.replace(
    /(from\s+)'(\.\.?\/[^']+\.js)'/g,
    (_, f, rel) => `${f}'${pathToFileURL(resolve('src/editor/svelte', rel)).href}'`,
  );
  for (const [, f, rel] of [...code.matchAll(/(from\s+)'\.\/([\w-]+\.svelte)'/g)]) {
    code = code.replace(`${f}'./${rel}'`, `${f}'${pathToFileURL(await build(rel)).href}'`);
  }
  await writeFile(file, code);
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

/** Remove the compiled copies. */
export async function cleanup() {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
  svelte = undefined;
  built.clear();
}
