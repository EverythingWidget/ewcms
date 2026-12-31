import fs from 'node:fs';
import path from 'node:path';

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const isEngine = (dir) => readJson(path.join(dir, 'package.json'))?.name === 'ewcms';

function workspaceDirs(root) {
  const pkg = readJson(path.join(root, 'package.json'));
  const list = Array.isArray(pkg?.workspaces) ? pkg.workspaces : pkg?.workspaces?.packages;
  if (!Array.isArray(list)) return null;
  const dirs = [];
  for (const pattern of list) {
    const parts = String(pattern)
      .split(/[\\/]+/)
      .filter(Boolean);
    if (parts.at(-1) === '*') {
      const base = path.join(root, ...parts.slice(0, -1));
      if (!fs.existsSync(base)) continue;
      for (const e of fs.readdirSync(base, { withFileTypes: true }))
        if (e.isDirectory() || e.isSymbolicLink()) dirs.push(path.join(base, e.name));
    } else if (!parts.some((p) => p.includes('*'))) dirs.push(path.join(root, ...parts));
  }
  return dirs;
}

export function workspaceEngine(site) {
  for (let dir = path.resolve(site); ;) {
    const dirs = workspaceDirs(dir);
    if (dirs) {
      const engine = dirs.find(isEngine);
      if (engine) return fs.realpathSync(engine);
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function preferredEngine(site, env = process.env) {
  if (env.EWCMS_ENGINE) {
    const dir = path.resolve(env.EWCMS_ENGINE);
    if (!isEngine(dir)) throw new Error(`EWCMS_ENGINE=${env.EWCMS_ENGINE}: no ewcms package there`);
    return fs.realpathSync(dir);
  }
  return workspaceEngine(site);
}

export function engineBin(dir) {
  const root = path.resolve(dir);
  const spec = readJson(path.join(root, 'package.json'))?.bin;
  const rel = typeof spec === 'string' ? spec : spec?.ewcms;
  if (typeof rel !== 'string' || rel === '') throw new Error(`no ewcms bin in ${root}`);
  const file = path.resolve(root, rel);
  if (!fs.existsSync(file)) throw new Error(`ewcms bin missing in ${root}`);
  return file;
}
