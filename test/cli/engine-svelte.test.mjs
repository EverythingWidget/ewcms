import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import staticSite, { engineSveltePlugin } from '../../src/cli/vite-plugin-static-site.mjs';
import { ENGINE } from '../../src/cli/engine.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const engineSvelte = fs.realpathSync(
  path.dirname(createRequire(path.join(ENGINE, 'package.json')).resolve('svelte/package.json')),
);

function siteWithOwnSvelte() {
  const root = tempDir('engine-svelte-');
  const own = path.join(root, 'node_modules', 'svelte');
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({ name: 'site', type: 'module' }),
  );
  fs.writeFileSync(
    path.join(own, 'package.json'),
    JSON.stringify({
      name: 'svelte',
      version: '9.9.9',
      type: 'module',
      exports: { '.': './index.js', './internal/client': './client.js' },
    }),
  );
  fs.writeFileSync(path.join(own, 'index.js'), 'export const own = true;\n');
  fs.writeFileSync(path.join(own, 'client.js'), 'export const own = true;\n');
  fs.writeFileSync(
    path.join(root, 'main.js'),
    "import 'svelte';\nimport 'svelte/internal/client';\n",
  );
  fs.writeFileSync(path.join(root, 'index.html'), '<script type="module" src="/main.js"></script>');
  return root;
}

test('a site with its own svelte still runs the engine svelte in dev', async () => {
  const root = siteWithOwnSvelte();
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [staticSite(), engineSveltePlugin()],
    optimizeDeps: { entries: ['main.js'] },
  });
  try {
    await server.listen();
    await server.transformRequest('/main.js');
    const metaFile = path.join(root, 'node_modules/.vite/deps/_metadata.json');
    const started = Date.now();
    let meta;
    while (!meta) {
      try {
        meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      } catch {
        if (Date.now() - started > 10000) throw new Error(`timed out waiting for ${metaFile}`);
        await new Promise((r) => setTimeout(r, 20));
      }
    }
    const deps = path.join(root, 'node_modules/.vite/deps');
    const sources = Object.values(meta.optimized).map((d) =>
      fs.realpathSync(path.resolve(deps, d.src)),
    );
    assert.ok(sources.length >= 2);
    for (const src of sources) assert.ok(src.startsWith(engineSvelte + path.sep), src);

    const ssr = await server.pluginContainer.resolveId('svelte', path.join(root, 'main.js'), {
      ssr: true,
    });
    assert.ok(fs.realpathSync(ssr.id.split('?')[0]).startsWith(engineSvelte + path.sep));

    const allow = server.config.server.fs.allow.map((p) => fs.realpathSync(p));
    assert.ok(
      allow.some((a) => engineSvelte === a || engineSvelte.startsWith(a + path.sep)),
      allow.join(', '),
    );
  } finally {
    await server.close();
  }
});
