// covers: src/cli/vite.js, package.json, .mcp.json
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer, build } from 'vite';
import { siteConfig } from '../../src/cli/vite.js';
import { ENGINE, enginePath, fsUrl } from '../../src/cli/engine.mjs';
import { partitionChangedFiles } from '../../scripts/check-changed.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { ownViteCache } from '../helpers/vite-cache.mjs';

let server;
let base;
let token;
let root;

before(async () => {
  root = tempDir('ewcms-svelte-devtools-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), root, { recursive: true });
  server = await createServer({
    configFile: false,
    ...siteConfig({ root }),
    cacheDir: ownViteCache(),
    logLevel: 'error',
    server: { port: 0 },
  });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
  const plugin = server.config.plugins.find((p) => p.name === 'vite-devtools-svelte');
  token = plugin?.api?.getDevtoolsToken?.();
});

after(async () => {
  await server?.close();
});

function walkFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(full));
    else files.push(full);
  }
  return files;
}

function parseMcpBody(text) {
  const dataLine = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('data:'));
  return JSON.parse(dataLine ? dataLine.slice(5).trim() : text);
}

test('dev server serves the standalone /.svelte-devtools/ page', async () => {
  const res = await fetch(`${base}/.svelte-devtools/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Svelte DevTools/i);
});

test('dev server /__svelte-devtools/mcp lists component, reactivity and state timeline tools', async () => {
  assert.ok(token, 'expected vite-devtools-svelte plugin to expose a devtools token');
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'x-svelte-devtools-token': token,
  };
  const initRes = await fetch(`${base}/__svelte-devtools/mcp`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'ewcms-test', version: '1.0.0' },
      },
    }),
  });
  assert.equal(initRes.status, 200);
  const sessionId = initRes.headers.get('mcp-session-id');

  const listRes = await fetch(`${base}/__svelte-devtools/mcp`, {
    method: 'POST',
    headers: { ...headers, ...(sessionId ? { 'mcp-session-id': sessionId } : {}) },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }),
  });
  assert.equal(listRes.status, 200);
  const payload = parseMcpBody(await listRes.text());
  const names = new Set((payload.result?.tools ?? []).map((t) => t.name));
  for (const expected of [
    'get_live_components',
    'get_component_relations',
    'get_reactive_scope',
    'get_state_timeline',
  ]) {
    assert.ok(names.has(expected), `missing MCP tool: ${expected}`);
  }
});

test('dev server wraps svelte/internal/client for editor .svelte components via engine svelte', async () => {
  const appUrl = `${base}${fsUrl(enginePath('src', 'editor', 'svelte', 'shell', 'App.svelte'))}`;
  const appRes = await fetch(appUrl);
  assert.equal(appRes.status, 200);
  const appCode = await appRes.text();
  assert.ok(
    appCode.includes('/@id/__x00__svelte-devtools:wrapped-client'),
    'expected App.svelte to import /@id/__x00__svelte-devtools:wrapped-client',
  );

  const wrapperRes = await fetch(`${base}/@id/__x00__svelte-devtools:wrapped-client`);
  assert.equal(wrapperRes.status, 200);
  const wrapperCode = await wrapperRes.text();
  assert.ok(wrapperCode.length > 0);

  const engineSvelte = fs.realpathSync(
    path.dirname(createRequire(path.join(ENGINE, 'package.json')).resolve('svelte/package.json')),
  );
  const resolved = await server.pluginContainer.resolveId(
    'svelte/internal/client',
    '\0svelte-devtools:wrapped-client',
  );
  assert.ok(resolved?.id, 'expected wrapped-client to resolve svelte/internal/client');
  const resolvedPath = fs.realpathSync(resolved.id.split('?')[0]);
  const fromEngine = resolvedPath.startsWith(engineSvelte + path.sep);
  let fromEngineViaDeps = false;
  if (!fromEngine) {
    const metaPath = path.join(server.config.cacheDir, 'deps', '_metadata.json');
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const entry = Object.values(meta.optimized ?? {}).find(
        (d) => fs.realpathSync(path.resolve(path.dirname(metaPath), d.file)) === resolvedPath,
      );
      if (entry?.src) {
        fromEngineViaDeps = fs
          .realpathSync(path.resolve(path.dirname(metaPath), entry.src))
          .startsWith(engineSvelte + path.sep);
      }
    }
  }
  assert.ok(
    fromEngine || fromEngineViaDeps,
    `expected svelte/internal/client to resolve from engine svelte (${engineSvelte}), got ${resolvedPath}`,
  );
});

test('ewcms build output contains no file mentioning svelte-devtools', async () => {
  const buildRoot = tempDir('ewcms-svelte-devtools-build-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), buildRoot, { recursive: true });
  await build({
    configFile: false,
    ...siteConfig({ root: buildRoot }),
    logLevel: 'error',
  });
  const outDir = path.join(buildRoot, 'dist');
  const files = walkFiles(outDir);
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('svelte-devtools'),
      false,
      `unexpected svelte-devtools reference in ${path.relative(outDir, file)}`,
    );
  }
});

test('npx @sveltejs/mcp svelte-autofixer reports legacy on:click syntax in Svelte 5', () => {
  const fixtureDir = tempDir('ewcms-svelte-autofixer-');
  const file = path.join(fixtureDir, 'Legacy.svelte');
  fs.writeFileSync(file, '<button on:click={() => {}}>Click</button>\n');
  const output = execFileSync(
    'npx',
    ['-y', '@sveltejs/mcp', 'svelte-autofixer', file],
    {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    },
  );
  assert.match(output, /on:click/);
  assert.match(output, /onclick|event_directive_deprecated/);
});

test('scripts/svelte-autofixer.mjs exits non-zero on legacy on:click and 0 on clean Svelte 5 runes component', () => {
  const fixtureDir = tempDir('ewcms-svelte-autofixer-script-');
  const legacyFile = path.join(fixtureDir, 'Legacy.svelte');
  const cleanFile = path.join(fixtureDir, 'Clean.svelte');
  fs.writeFileSync(legacyFile, '<button on:click={() => {}}>Click</button>\n');
  fs.writeFileSync(
    cleanFile,
    '<script>\n  let count = $state(0);\n</script>\n<button onclick={() => count++}>{count}</button>\n',
  );
  const scriptPath = enginePath('scripts', 'svelte-autofixer.mjs');
  const legacyResult = spawnSync(process.execPath, [scriptPath, legacyFile], {
    cwd: ENGINE,
    encoding: 'utf8',
  });
  assert.notEqual(legacyResult.status, 0);
  assert.match(legacyResult.stderr, /Legacy\.svelte/);
  assert.match(legacyResult.stderr, /on:click/);
  const cleanResult = spawnSync(process.execPath, [scriptPath, cleanFile], {
    cwd: ENGINE,
    encoding: 'utf8',
  });
  assert.equal(cleanResult.status, 0, cleanResult.stderr);
});

test('partitionChangedFiles routes .svelte and *.svelte.js files into svelte-autofixer check', () => {
  const partitioned = partitionChangedFiles([
    'src/editor/svelte/controls/Button.svelte',
    'src/editor/svelte/state.svelte.js',
    'src/editor/plain.js',
    'src/editor/styles.scss',
  ]);
  assert.deepEqual(partitioned.svelteAutofixer, [
    'src/editor/svelte/controls/Button.svelte',
    'src/editor/svelte/state.svelte.js',
  ]);
});
