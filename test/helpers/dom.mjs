import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { compileCached, compileModuleCached } from './svelte-compile-cache.mjs';
import { sveltePath } from './svelte-files.mjs';

export const { window, document } = parseHTML('<!doctype html><html><body></body></html>');

// Resolve from this file: tests are not always run with the repo as the working directory.
const repo = fileURLToPath(new URL('../..', import.meta.url));
const inRepo = (p) => (isAbsolute(p) ? p : resolve(repo, p));

let dir;
let svelte;
const clientUrl = new URL('src/index-client.js', import.meta.resolve('svelte/package.json')).href;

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
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.CSS ??= { escape: (s) => String(s) };
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  globalThis.innerWidth ??= 1280;
  globalThis.innerHeight ??= 800;
  dir = await mkdtemp(join(repo, 'node_modules', '.dom-test-'));
  // the client build (a plain import of 'svelte' is the server's under Node)
  svelte = await import(clientUrl);
}

const built = new Map();
const inflight = new Map();
const reserved = new Map();
const building = new AsyncLocalStorage();
let seq = 0;

async function share(key, fileFor, run) {
  if (built.has(key)) return built.get(key);
  const stack = building.getStore() ?? [];
  if (inflight.has(key)) {
    if (stack.includes(key)) return reserved.get(key);
    const pending = inflight.get(key);
    await pending;
    if (built.has(key)) return built.get(key);
    return share(key, fileFor, run);
  }
  const file = fileFor();
  reserved.set(key, file);
  let done;
  inflight.set(
    key,
    new Promise((resolve) => {
      done = resolve;
    }),
  );
  try {
    const out = await building.run([...stack, key], () => run(file));
    built.set(key, out);
    return out;
  } finally {
    inflight.delete(key);
    reserved.delete(key);
    done();
  }
}

async function build(name) {
  const path = isAbsolute(name) || /^src\//.test(name)
    ? name
    : name.includes('/')
      ? `src/editor/svelte/${name}`
      : sveltePath(name);
  return share(
    name,
    () => join(dir, `${basename(path)}.mjs`),
    async (file) => {
      const abs = inRepo(path);
      const source = (await readFile(abs, 'utf8')).replace(
        /<style[\s\S]*<\/style>/,
        '',
      );
      const { js } = compileCached(source, { filename: name, generate: 'client', runes: true });
      await writeFile(file, await relink(js.code, resolve(abs, '..')));
      return file;
    },
  );
}

async function relink(code, from) {
  code = code.replace(/(from\s+)'svelte'/g, `$1'${clientUrl}'`);
  const out = [];
  let last = 0;
  for (const m of code.matchAll(/(from\s+)'(\.\.?\/[^']+)'/g)) {
    const [whole, kw, rel] = m;
    const abs = resolve(from, rel);
    let target = pathToFileURL(abs).href;
    if (abs.endsWith('.svelte')) target = pathToFileURL(await build(abs)).href;
    else if (abs.endsWith('.svelte.js')) target = pathToFileURL(await buildModule(abs)).href;
    else if (
      abs.endsWith('.js') &&
      /from\s+['"][^'"]+\.svelte['"]/.test(await readFile(abs, 'utf8'))
    )
      target = pathToFileURL(await buildJs(abs)).href;
    out.push(code.slice(last, m.index), `${kw}'${target}'`);
    last = m.index + whole.length;
  }
  return out.join('') + code.slice(last);
}

async function buildModule(abs) {
  return share(
    abs,
    () => join(dir, `${basename(abs)}-${seq++}.mjs`),
    async (file) => {
      const { js } = compileModuleCached(await readFile(abs, 'utf8'), { filename: abs, generate: 'client' });
      await writeFile(file, await relink(js.code, resolve(abs, '..')));
      return file;
    },
  );
}

async function buildJs(abs) {
  return share(
    abs,
    () => join(dir, `${basename(abs)}-${seq++}.mjs`),
    async (file) => {
      await writeFile(file, await relink(await readFile(abs, 'utf8'), resolve(abs, '..')));
      return file;
    },
  );
}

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

export async function loadModule(name) {
  await boot();
  return import(pathToFileURL(await buildModule(inRepo(sveltePath(name)))).href);
}

export async function cleanup() {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
  svelte = undefined;
  built.clear();
  inflight.clear();
  reserved.clear();
}
