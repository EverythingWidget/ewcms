// The editor server only answers requests from this machine's localhost: a foreign Origin, a
// foreign Host or a request from another address is answered 403, and a POST that is not JSON is
// answered 415. Requests go through the real editorMiddleware with made-up request and response
// objects; a refused save must leave the site's files as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { editorMiddleware } from '../src/editor/server/editor-server.mjs';
import { contentFilePath } from '../src/cli/content.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const SITE_B = fileURLToPath(new URL('./fixtures/site-b', import.meta.url));

function site() {
  const root = tempDir('ewcms-guard-');
  fs.cpSync(SITE_B, root, { recursive: true });
  const handle = editorMiddleware({ root, logger: { info() {}, warn() {} } });
  const file = contentFilePath(root, 'site.json');
  const siteData = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const snapshot = () => fs.readFileSync(file, 'utf8');
  const ask = ({ method = 'GET', url = '/content', headers = {}, body, remoteAddress = '127.0.0.1' }) =>
    new Promise((resolve, reject) => {
      const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(body)]), {
        method,
        url,
        headers: { host: 'localhost:5186', ...headers },
        socket: { remoteAddress },
      });
      const res = {
        statusCode: 0,
        setHeader() {},
        end(text) {
          resolve({ status: this.statusCode, body: JSON.parse(text) });
        },
      };
      Promise.resolve(handle(req, res)).catch(reject);
    });
  return { root, ask, siteData, snapshot };
}

const json = { 'content-type': 'application/json' };

test('a normal localhost JSON save works', async () => {
  const s = site();
  const data = { ...s.siteData(), name: 'Guard ok' };
  const r = await s.ask({ method: 'POST', url: '/save', headers: { ...json, origin: 'http://localhost:5186' }, body: JSON.stringify({ files: { 'site.json': data } }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(s.siteData().name, 'Guard ok');
  const load = await s.ask({ url: '/content', headers: { host: '127.0.0.1:5186' } });
  assert.equal(load.status, 200);
});

test('a POST from a foreign Origin is answered 403 and nothing is written', async () => {
  const s = site();
  const before = s.snapshot();
  const data = { ...s.siteData(), name: 'From evil' };
  const r = await s.ask({ method: 'POST', url: '/save', headers: { ...json, origin: 'https://evil.example' }, body: JSON.stringify({ files: { 'site.json': data } }) });
  assert.equal(r.status, 403);
  assert.equal(s.snapshot(), before);
});

test('a foreign Host, and a request from a non-loopback address, are answered 403', async () => {
  const s = site();
  const before = s.snapshot();
  const data = { ...s.siteData(), name: 'Foreign host' };
  const body = JSON.stringify({ files: { 'site.json': data } });
  const host = await s.ask({ method: 'POST', url: '/save', headers: { ...json, host: 'evil.example:5186', origin: 'http://evil.example:5186' }, body });
  assert.equal(host.status, 403);
  const far = await s.ask({ method: 'POST', url: '/save', headers: json, body, remoteAddress: '192.168.1.20' });
  assert.equal(far.status, 403);
  const read = await s.ask({ url: '/content', remoteAddress: '10.0.0.5' });
  assert.equal(read.status, 403);
  assert.equal(s.snapshot(), before);
});

test('a text/plain POST is answered 415 and nothing is written', async () => {
  const s = site();
  const before = s.snapshot();
  const data = { ...s.siteData(), name: 'Plain text' };
  const r = await s.ask({ method: 'POST', url: '/save', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ files: { 'site.json': data } }) });
  assert.equal(r.status, 415);
  assert.equal(s.snapshot(), before);
});
