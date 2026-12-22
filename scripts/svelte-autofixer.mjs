import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function isSvelteFile(file) {
  return file.endsWith('.svelte') || file.endsWith('.svelte.js');
}

function readInstalledSvelteVersion(cwd) {
  const pkgPath = path.join(cwd, 'node_modules', 'svelte', 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  return pkg.version;
}

function resolveMcpBin(cwd) {
  const pkgDir = path.join(cwd, 'node_modules', '@sveltejs', 'mcp');
  const pkg = JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const binRel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin['svelte-mcp'];
  return path.resolve(pkgDir, binRel);
}

function listDefaultFiles(cwd) {
  const dir = path.join(cwd, 'src', 'editor', 'svelte');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .map((name) => path.join(dir, String(name)))
    .filter((file) => isSvelteFile(file))
    .sort();
}

function hasIssues(output) {
  return !/^\s*issues:\s*\[\s*\],?\s*$/m.test(output);
}

function extractReport(output) {
  const start = output.indexOf('{');
  return start === -1 ? output.trim() : output.slice(start).trim();
}

export function runSvelteAutofixer(files, { cwd = repoRoot } = {}) {
  const targets = (files.length > 0 ? files : listDefaultFiles(cwd)).filter((file) => isSvelteFile(file));
  if (targets.length === 0) return { ok: true, checked: 0, failures: [] };
  const svelteVersion = readInstalledSvelteVersion(cwd);
  const mcpBin = resolveMcpBin(cwd);
  const failures = [];
  for (const target of targets) {
    const resolved = path.resolve(cwd, target);
    const result = spawnSync(
      process.execPath,
      [mcpBin, 'svelte-autofixer', resolved, '--svelte-version', svelteVersion],
      { cwd, encoding: 'utf8' },
    );
    const stdout = result.stdout ?? '';
    const stderr = result.stderr ?? '';
    if (result.status !== 0 || hasIssues(stdout)) {
      const detail = result.status !== 0 ? (stderr || stdout).trim() : extractReport(stdout);
      failures.push({ file: target, detail });
    }
  }
  return { ok: failures.length === 0, checked: targets.length, failures };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const result = runSvelteAutofixer(args, { cwd: repoRoot });
  for (const failure of result.failures) {
    console.error(`${failure.file}:\n${failure.detail}`);
  }
  process.exit(result.ok ? 0 : 1);
}
