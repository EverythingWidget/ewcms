// covers: vite.js, package.json, .mcp.json
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer, build } from 'vite';
import { siteConfig } from '../../vite.js';
import { enginePath } from '../../src/cli/engine.mjs';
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
