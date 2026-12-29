import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile, compileModule, preprocess } from 'svelte/compiler';
import * as sass from 'sass';

// from this file's location, not the folder the tests run from
const editorDir = fileURLToPath(new URL('../../src/editor', import.meta.url));
const files = (await readdir(editorDir, { recursive: true }))
  .filter((f) => /\.svelte(\.js)?$/.test(f))
  .map((f) => join(editorDir, f));

const scss = {
  style: ({ content, attributes, filename }) =>
    attributes.lang === 'scss'
      ? { code: sass.compileString(content, { url: pathToFileURL(resolve(filename)) }).css }
      : undefined,
};

const where = (e) => (e.start ? `:${e.start.line}:${e.start.column}` : '');

async function build(filename) {
  const source = await readFile(filename, 'utf8');
  const options = { filename, generate: 'client', dev: true, runes: true };
  if (filename.endsWith('.svelte.js')) return compileModule(source, options);
  const { code } = await preprocess(source, scss, { filename });
  return compile(code, { ...options, css: 'external' });
}

test('editor Svelte files compile (runes mode) without errors or warnings', { timeout: 20000 }, async () => {
  assert.ok(files.length > 0, 'no editor Svelte files found');
  const problems = [];
  for (const file of files.sort()) {
    try {
      const { warnings } = await build(file);
      for (const w of warnings) problems.push(`${file}${where(w)} warning ${w.code}: ${w.message}`);
    } catch (e) {
      problems.push(`${file}${where(e)} ${e.code ?? 'error'}: ${e.message}`);
    }
  }
  assert.deepEqual(problems, [], `\n${problems.join('\n')}\n`);
});

