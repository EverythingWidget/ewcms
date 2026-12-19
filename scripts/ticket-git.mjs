import { spawnSync } from 'node:child_process';

export function parseIssueNumber(value, usage) {
  const match = /^#?(\d+)$/.exec(String(value ?? '').trim());
  if (!match) throw new Error(usage);
  return Number(match[1]);
}

const repoScopedGitVariables = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY'];

function envForCwd() {
  const env = { ...process.env };
  for (const name of repoScopedGitVariables) delete env[name];
  return env;
}

export function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, env: envForCwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw result.error;
  return { ok: result.status === 0, stdout: (result.stdout ?? '').trim(), stderr: (result.stderr ?? '').trim() };
}

export function gitOrThrow(cwd, args) {
  const result = git(cwd, args);
  if (!result.ok) throw new Error('git ' + args.join(' ') + ' failed: ' + (result.stderr || result.stdout));
  return result.stdout;
}
