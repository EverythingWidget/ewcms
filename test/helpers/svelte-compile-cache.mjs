import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, compileModule } from 'svelte/compiler';

const repo = fileURLToPath(new URL('../..', import.meta.url));
export const svelteCompileCacheDir = join(repo, 'node_modules/.cache/ewcms-svelte');
const installedVersion = createRequire(import.meta.url)('svelte/package.json').version;

function stable(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function svelteCompileCachePath(
  source,
  options,
  { module = false, version = installedVersion } = {},
) {
  const hash = createHash('sha256')
    .update(module ? 'module' : 'compile')
    .update('\0')
    .update(source)
    .update('\0')
    .update(stable(options ?? {}))
    .update('\0')
    .update(version)
    .digest('hex');
  return join(svelteCompileCacheDir, `${hash}.json`);
}

function readCache(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeCache(file, value) {
  mkdirSync(svelteCompileCacheDir, { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  writeFileSync(tmp, JSON.stringify(value));
  renameSync(tmp, file);
}

function fromCache(hit) {
  return {
    js: { code: hit.js },
    css: hit.css == null ? null : { code: hit.css },
  };
}

function toCache(result) {
  return {
    js: result.js.code,
    css: result.css?.code ?? null,
  };
}

function cached(source, options, module, version, run) {
  const file = svelteCompileCachePath(source, options, { module, version });
  const hit = readCache(file);
  if (hit?.js != null) return fromCache(hit);
  const stored = toCache(run());
  writeCache(file, stored);
  return fromCache(stored);
}

export function compileCached(source, options, { version = installedVersion } = {}) {
  return cached(source, options, false, version, () => compile(source, options));
}

export function compileModuleCached(source, options, { version = installedVersion } = {}) {
  return cached(source, options, true, version, () => compileModule(source, options));
}
