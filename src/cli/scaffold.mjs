/**
 * A new site from the engine's default-site/ (the same flat layout as a site: ewcms.config.mjs,
 * package.json, gitignore, content/, theme/, public/, functions/, empty media/ and widgets/).
 * `ewcms dev` runs it in a folder with no site files yet (isSiteFolder): the first run makes
 * the site. Only what is missing is copied, nothing is overwritten (a package.json or README
 * already there stays as it is). The editor then asks once for the name, language and look
 * (FirstRunDialog.svelte): default-site/content/site.json has no name until then.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ENGINE, enginePath, ENGINE_VERSION, sameFile } from './engine.mjs';
import { CONFIG_FILE, DEFAULTS } from './site-config.mjs';
import { repoEnv } from '../editor/server/git-env.mjs';
import { listDir } from './list-dir.mjs';

export const DEFAULT_SITE = enginePath('default-site');

// default-site files named otherwise in the site (a package manager drops a package's .gitignore)
const RENAMED = { gitignore: '.gitignore' };

const SHA = /^[0-9a-f]{40}$/;
// repoEnv: a hook's GIT_DIR must not make git -C <dir> answer about that other repo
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

/**
 * The commit bun installed `engine` from (a github: dependency): the "#<sha>" in the project's
 * bun.lock (bun writes it 7 characters long), else the package's own gitHead.
 */
export function installedCommit(engine = ENGINE) {
  const name = path.basename(engine);
  try {
    // bun.lock is JSON with trailing commas
    const lock = fs.readFileSync(path.join(path.dirname(engine), '..', 'bun.lock'), 'utf8');
    const { packages = {} } = JSON.parse(lock.replace(/,(\s*[}\]])/g, '$1'));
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

/**
 * The ref a new site pins (github:EverythingWidget/ewcms#<ref>): the engine that runs. A git
 * checkout: its release tag when HEAD is exactly v<version>, else HEAD's commit; a bun
 * install: the commit it came from (installedCommit), as v<version> when the remote's tag is that
 * commit (remoteTagCommit; offline: the commit); else the version's tag (exact: false).
 */
export const ENGINE_REPO = 'https://github.com/EverythingWidget/ewcms.git';

/** The commit the remote's tag points at ('' offline or without it): `git ls-remote`, 4s at most. */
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
    // an annotated tag: its commit is the peeled ^{} line
    return refs[`refs/tags/${tag}^{}`] || refs[`refs/tags/${tag}`] || '';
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
  // git writes the top folder with /, Windows paths come with \ (#111). git -C also takes
  // the folder written with /, on Windows too.
  const dir = engine.replaceAll('\\', '/');
  const top = git(dir, 'rev-parse', '--show-toplevel');
  if (top && sameFile(top, dir)) {
    const tags = git(dir, 'tag', '--points-at', 'HEAD').split('\n');
    if (tags.includes(tag)) return { ref: tag, exact: true };
    const head = git(dir, 'rev-parse', 'HEAD');
    if (SHA.test(head)) return { ref: head, exact: true };
  }
  const sha = installedCommit(engine);
  // the release's own commit (bunx of #main right after a release): its tag, else the commit
  if (sha) return { ref: tagCommit(tag).startsWith(sha) ? tag : sha, exact: true };
  return { ref: tag, exact: false };
}

/** bun install in root, its output shown: true when it worked (EWCMS_NO_INSTALL=1: skipped). */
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

/** Does root hold a site already (its ewcms.config.mjs or content/site.json)? */
export function isSiteFolder(root) {
  root = path.resolve(root);
  return [CONFIG_FILE, path.join(path.dirname(DEFAULTS.contentDir), 'site.json')].some((f) =>
    fs.existsSync(path.join(root, f)),
  );
}

/** The default site's files, from the default site's root, "/"-separated. */
function defaultSiteFiles(dir = DEFAULT_SITE, rel = '', out = []) {
  for (const e of listDir(dir)) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) defaultSiteFiles(path.join(dir, e.name), r, out);
    else out.push(r);
  }
  return out;
}

/**
 * The default site's files root misses, copied (nothing overwritten): the files made, "/"-separated.
 * A package.json made is named after the folder and pins this engine (enginePin: the code that
 * runs, not an older release); theme/meta.json too is named.
 */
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
