import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plugin } from 'bun';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const CODE = new Set(['.js', '.mjs', '.cjs', '.svelte']);
const IMPORT = /(?:import|export)\s+(?:[^'"\n]+?\s+from\s+)?['"]([^'"]+)['"]/g;
const pkgJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const runtimeDeps = new Set(Object.keys(pkgJson.dependencies ?? {}));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) {
      if (name === 'mocks' || name === 'history' || name === 'thumbs') continue;
      walk(file, out);
    } else if (CODE.has(extname(name))) out.push(file);
  }
  return out;
}

function packageName(spec) {
  if (
    spec.startsWith('.') ||
    spec.startsWith('node:') ||
    spec.startsWith('virtual:') ||
    spec.startsWith('bun:') ||
    spec === 'bun' ||
    spec.startsWith('@site-content/')
  )
    return null;
  if (spec.startsWith('@')) return spec.split('/').slice(0, 2).join('/');
  return spec.split('/')[0];
}

async function resolvedPlugins(plugins) {
  const out = [];
  for (const entry of plugins.flat(Infinity)) {
    const pluginOrList = await entry;
    if (!pluginOrList) continue;
    if (Array.isArray(pluginOrList)) out.push(...(await resolvedPlugins(pluginOrList)));
    else out.push(pluginOrList);
  }
  return out;
}

test('src static imports of npm packages are listed in package.json dependencies', () => {
  const missing = [];
  for (const file of walk(src)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(IMPORT)) {
      const name = packageName(match[1]);
      if (name && !runtimeDeps.has(name)) missing.push(`${relative(root, file)} -> ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('src/cli/vite.js builds config when @sveltejs/vite-devtools-svelte is absent', async () => {
  plugin({
    name: 'hide-svelte-devtools',
    setup(build) {
      build.onResolve({ filter: /^@sveltejs\/vite-devtools-svelte$/ }, () => {
        throw new Error("Cannot find package '@sveltejs/vite-devtools-svelte'");
      });
    },
  });
  const { siteConfig } = await import('../src/cli/vite.js');
  const config = siteConfig({ root: join(root, 'test/fixtures/site-a') });
  assert.equal(config.root, join(root, 'test/fixtures/site-a'));
  assert.ok(Array.isArray(config.plugins));
  const plugins = await resolvedPlugins(config.plugins);
  assert.ok(plugins.length > 0);
  assert.equal(
    plugins.some((p) => p.name === 'vite-devtools-svelte'),
    false,
  );
});
