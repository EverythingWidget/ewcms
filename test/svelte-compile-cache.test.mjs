import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import {
  compileCached,
  compileModuleCached,
  svelteCompileCachePath,
} from './helpers/svelte-compile-cache.mjs';

const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const source = `<p class="cache-unit">${id}</p>\n<style>p { color: rgb(1, 2, 3); }</style>`;
const options = { filename: `cache-unit-${id}.svelte`, generate: 'client', runes: true };

function poison(file) {
  writeFileSync(file, JSON.stringify({ js: 'poisoned-js', css: 'poisoned-css' }));
}

test('the Svelte compile cache returns identical JS and CSS for unchanged input', () => {
  const first = compileCached(source, options);
  const second = compileCached(source, options);
  assert.equal(second.js.code, first.js.code);
  assert.equal(second.css?.code, first.css?.code);
  assert.ok(first.js.code.length > 0);
  assert.ok(first.css?.code.includes('rgb(1, 2, 3)'));
});

test('the Svelte compile cache recompiles when the source changes', () => {
  const first = compileCached(source, options);
  const file = svelteCompileCachePath(source, options);
  poison(file);
  assert.equal(compileCached(source, options).js.code, 'poisoned-js');
  const next = compileCached(source.replace(id, `${id}-changed`), options);
  assert.notEqual(next.js.code, 'poisoned-js');
  assert.notEqual(next.js.code, first.js.code);
});

test('the Svelte compile cache recompiles when the compile options change', () => {
  compileCached(source, options);
  const file = svelteCompileCachePath(source, options);
  poison(file);
  const next = compileCached(source, { ...options, generate: 'server' });
  assert.notEqual(next.js.code, 'poisoned-js');
});

test('the Svelte compile cache recompiles when the Svelte version changes', () => {
  const version = `0.0.0-${id}`;
  compileCached(source, options, { version });
  const file = svelteCompileCachePath(source, options, { version });
  poison(file);
  assert.equal(compileCached(source, options, { version }).js.code, 'poisoned-js');
  const next = compileCached(source, options, { version: `${version}-next` });
  assert.notEqual(next.js.code, 'poisoned-js');
});

test('the Svelte compile cache returns identical JS for an unchanged module', () => {
  const moduleSource = `export const n = ${JSON.stringify(id)};`;
  const moduleOptions = { filename: `cache-unit-${id}.svelte.js`, generate: 'client' };
  const first = compileModuleCached(moduleSource, moduleOptions);
  const second = compileModuleCached(moduleSource, moduleOptions);
  assert.equal(second.js.code, first.js.code);
});
