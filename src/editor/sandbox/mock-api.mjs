import fs from 'node:fs';
import path from 'node:path';
import { enginePath } from '../../node/engine.mjs';

export const MOCKS_DIR = enginePath('src', 'editor', 'sandbox', 'mocks');
const EXT = /\.(svelte|html)$/;
const NAME = /^[\w.-]+$/;

export function mockPath(dir, file) {
  if (typeof file !== 'string' || !NAME.test(file) || !EXT.test(file) || file.startsWith('.'))
    return null;
  const root = path.resolve(dir);
  const p = path.resolve(root, file);
  return path.dirname(p) === root && path.relative(root, p) === file ? p : null;
}

export function listMocks(dir = MOCKS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && mockPath(dir, e.name))
    .map((e) => ({
      name: e.name.replace(EXT, ''),
      file: e.name,
      mtime: fs.statSync(path.join(dir, e.name)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name));
}

export function deleteMock(dir, name) {
  if (typeof name !== 'string') throw new Error('No mock name');
  const files = EXT.test(name) ? [name] : [`${name}.svelte`, `${name}.html`];
  const paths = files.map((f) => mockPath(dir, f));
  if (paths.some((p) => !p)) throw new Error(`Not a mock in src/editor/sandbox/mocks/: ${name}`);
  const gone = paths.filter((p) => fs.existsSync(p) && fs.lstatSync(p).isFile());
  if (!gone.length) throw new Error(`No mock "${name}"`);
  for (const p of gone) fs.rmSync(p);
  return gone.map((p) => path.basename(p));
}

export function deleteOlder(dir, days, now = Date.now()) {
  if (!(Number.isFinite(days) && days >= 0)) throw new Error('"olderThanDays" must be 0 or more');
  const before = now - days * 86400000;
  const old = listMocks(dir).filter((m) => m.mtime < before);
  for (const m of old) fs.rmSync(mockPath(dir, m.file));
  return old.map((m) => m.file);
}

function readJSON(req) {
  return new Promise((ok, fail) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 10000) fail(new Error('Too big'));
    });
    req.on('end', () => {
      try {
        ok(JSON.parse(body || '{}'));
      } catch {
        fail(new Error('Not JSON'));
      }
    });
  });
}

export function mocksMiddleware(dir = MOCKS_DIR) {
  return async (req, res, next) => {
    const url = new URL(req.url, 'http://x');
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    // this machine's own pages only
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host)
      return send(403, { error: 'Not here' });
    try {
      if (url.pathname === '/list' && req.method === 'GET') return send(200, listMocks(dir));
      if (url.pathname === '/delete' && req.method === 'POST') {
        if (!/^application\/json\b/.test(req.headers['content-type'] || ''))
          return send(415, { error: 'JSON only' });
        const b = await readJSON(req);
        const deleted =
          b.olderThanDays !== undefined
            ? deleteOlder(dir, Number(b.olderThanDays))
            : deleteMock(dir, b.name);
        return send(200, { ok: true, deleted });
      }
    } catch (err) {
      return send(400, { error: err.message });
    }
    next();
  };
}

export function mocksPlugin(dir = MOCKS_DIR) {
  return {
    name: 'mock-sandbox',
    apply: 'serve',
    configureServer(server) {
      fs.mkdirSync(dir, { recursive: true });
      server.watcher.add(dir); // outside the site's root
      server.middlewares.use('/__mocks', mocksMiddleware(dir));
      const changed = (file) => {
        if (path.dirname(path.resolve(file)) === path.resolve(dir) && EXT.test(file))
          server.ws.send({ type: 'custom', event: 'mocks:changed' });
      };
      for (const ev of ['add', 'unlink', 'change']) server.watcher.on(ev, changed);
    },
  };
}

export const MOCK_PORT = 5199;

export const PID_FILE = enginePath('src', 'editor', 'sandbox', '.mock-server.pid');
