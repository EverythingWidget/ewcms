import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ENGINE, enginePath, ENGINE_VERSION, sameFile } from './engine.mjs';
import { CONFIG_FILE, DEFAULTS, loadSiteConfig } from './site-config.mjs';
import { repoEnv } from '../editor/server/git-env.mjs';
import { listDir } from './list-dir.mjs';

export const DEFAULT_SITE = enginePath('default-site');

const RENAMED = { gitignore: '.gitignore' };

const SHA = /^[0-9a-f]{40}$/;
const stripTrailingCommas = (json) => json.replace(/,(\s*[}\]])/g, '$1');
const gitSlashPath = (dir) => dir.replaceAll('\\', '/');
// repoEnv: a hook's GIT_DIR must not make git -C answer about that other repo
const git = (dir, ...args) => {
  try {
    return execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: repoEnv(process.env, { GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' }),
    }).trim();
  } catch {
    return '';
  }
};

export function installedCommit(engine = ENGINE) {
  const name = path.basename(engine);
  try {
    const lock = fs.readFileSync(path.join(path.dirname(engine), '..', 'bun.lock'), 'utf8');
    const { packages = {} } = JSON.parse(stripTrailingCommas(lock));
    const sha = /#([0-9a-f]{7,40})$/.exec(packages[name]?.[0] || '')?.[1];
    if (sha) return sha;
  } catch {
    // no lockfile there
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(engine, 'package.json'), 'utf8'));
    const sha = /#([0-9a-f]{40})$/.exec(pkg._resolved || '')?.[1] || pkg.gitHead;
    if (SHA.test(sha || '')) return sha;
  } catch {
    // no package.json
  }
  return '';
}

export const ENGINE_REPO = 'https://github.com/EverythingWidget/ewcms.git';

export function remoteTagCommit(tag, repo = ENGINE_REPO) {
  try {
    const out = execFileSync(
      'git',
      ['ls-remote', '--tags', repo, `refs/tags/${tag}`, `refs/tags/${tag}^{}`],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
        env: repoEnv(process.env, { GIT_TERMINAL_PROMPT: '0' }),
      },
    );
    const refs = Object.fromEntries(
      out
        .trim()
        .split('\n')
        .map((l) => l.split('\t').reverse()),
    );
    const peeled = refs[`refs/tags/${tag}^{}`];
    return peeled || refs[`refs/tags/${tag}`] || '';
  } catch {
    return '';
  }
}

export function enginePin(
  engine = ENGINE,
  version = ENGINE_VERSION,
  { tagCommit = remoteTagCommit } = {},
) {
  const tag = `v${version}`;
  const dir = gitSlashPath(engine);
  const top = git(dir, 'rev-parse', '--show-toplevel');
  if (top && sameFile(top, dir)) {
    const tags = git(dir, 'tag', '--points-at', 'HEAD').split('\n');
    if (tags.includes(tag)) return { ref: tag, exact: true };
    const head = git(dir, 'rev-parse', 'HEAD');
    if (SHA.test(head)) return { ref: head, exact: true };
  }
  const sha = installedCommit(engine);
  if (sha) return { ref: tagCommit(tag).startsWith(sha) ? tag : sha, exact: true };
  return { ref: tag, exact: false };
}

export function installSite(root) {
  if (process.env.EWCMS_NO_INSTALL) return true;
  console.log(`bun install in ${root} (once, for the new site)…`);
  const r = spawnSync('bun install', {
    cwd: root,
    shell: true,
    stdio: 'inherit',
    env: process.env,
  });
  if (r.status === 0) return true;
  console.error(
    `bun install failed: the editor runs now, but bun run dev needs it. Run it yourself: cd "${root}" && bun install`,
  );
  return false;
}

export function isSiteFolder(root) {
  root = path.resolve(root);
  return [CONFIG_FILE, path.join(path.dirname(DEFAULTS.contentDir), 'site.json')].some((f) =>
    fs.existsSync(path.join(root, f)),
  );
}

function defaultSiteFiles(dir = DEFAULT_SITE, rel = '', out = []) {
  for (const e of listDir(dir)) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) defaultSiteFiles(path.join(dir, e.name), r, out);
    else out.push(r);
  }
  return out;
}

export function scaffoldSite(
  root,
  { name = path.basename(path.resolve(root)), pin = enginePin() } = {},
) {
  root = path.resolve(root);
  const made = [];
  for (const rel of defaultSiteFiles()) {
    const parts = rel.split('/');
    const to = parts.map((p, i) => (i === parts.length - 1 ? RENAMED[p] || p : p)).join('/');
    const dest = path.join(root, to);
    if (fs.existsSync(dest)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(DEFAULT_SITE, rel), dest, fs.constants.COPYFILE_EXCL);
    made.push(to);
  }
  const edit = (rel, fn) => {
    if (!made.includes(rel)) return;
    const file = path.join(root, rel);
    fs.writeFileSync(
      file,
      `${JSON.stringify(fn(JSON.parse(fs.readFileSync(file, 'utf8'))), null, 2)}\n`,
    );
  };
  edit('package.json', (pkg) => ({
    ...pkg,
    name:
      name
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'site',
    dependencies: {
      ...pkg.dependencies,
      ewcms: `github:EverythingWidget/ewcms#${pin.ref}`,
    },
  }));
  edit('theme/meta.json', (meta) => ({ ...meta, name }));
  return made;
}

export function ensureAnimationsFile(root) {
  const site = loadSiteConfig(root);
  const dest = path.join(site.contentRootDir, 'animations.json');
  if (fs.existsSync(dest)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(
    path.join(DEFAULT_SITE, 'content', 'animations.json'),
    dest,
    fs.constants.COPYFILE_EXCL,
  );
  return true;
}
