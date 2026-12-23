import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ENGINE = fs.realpathSync(fileURLToPath(new URL('../..', import.meta.url)));

export const enginePath = (...parts) => path.join(ENGINE, ...parts);

export const posixPath = (p, paths = path) => p.split(paths.sep).join('/');

export const fsUrl = (abs, paths = path) => {
  const p = posixPath(paths.resolve(abs), paths);
  return `/@fs${p.startsWith('/') ? '' : '/'}${p}`;
};

export function sameFile(id, file, paths = path) {
  const norm = (s) => {
    let p = String(s).split('?')[0].replace(/\\/g, '/');
    if (p.startsWith('/@fs/')) p = p.slice(4);
    if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1);
    return p.replace(/\/{2,}/g, '/');
  };
  const a = norm(id);
  const b = norm(paths.resolve(file));
  return paths === path.win32 ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export const ENGINE_MARK = '%EWCMS%';

export const withEngineUrls = (html) => html.split(ENGINE_MARK).join(fsUrl(ENGINE));

export const ENGINE_VERSION = JSON.parse(
  fs.readFileSync(enginePath('package.json'), 'utf8'),
).version;

export function mockSite(cwd = process.cwd()) {
  if (process.env.MOCK_SITE) return path.resolve(process.env.MOCK_SITE);
  const isSite = ['ewcms.config.mjs', 'content'].some((f) => fs.existsSync(path.join(cwd, f)));
  return isSite ? cwd : enginePath('test', 'fixtures', 'site-a');
}
