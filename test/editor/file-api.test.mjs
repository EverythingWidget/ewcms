import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { editorMiddleware } from '../../src/editor/server/editor-server.mjs';
import { fileUses } from '../../src/editor/lib/file-uses.js';
import { tempDir } from '../helpers/temp-dir.mjs';

function site() {
  const root = tempDir('file-api-');
  const write = (f, data) => {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), typeof data === 'string' ? data : JSON.stringify(data));
  };
  write('content/site.json', { version: 1, url: 'https://x.com' });
  write('content/en/pages/pag-home.json', {
    version: 1,
    kind: 'page',
    id: 'pag-home',
    sections: [
      {
        id: 'sec-1',
        widgets: [{ id: 'wdg-1', type: 'button', config: { link: { file: 'used.pdf' } } }],
      },
    ],
  });
  write('files/used.pdf', '%PDF-used');
  write('files/free.pdf', '%PDF-free');
  const handle = editorMiddleware({ root, logger: { info() {}, warn() {} } });
  const ask = ({ method = 'GET', url = '/files', headers = {}, body }) =>
    new Promise((resolve, reject) => {
      const req = Object.assign(Readable.from(body === undefined ? [] : [body]), {
        method,
        url,
        headers: { host: 'localhost:5186', ...headers },
        socket: { remoteAddress: '127.0.0.1' },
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
  return { root, ask };
}

test('fileUses: every { file } link, as file + pointer', () => {
  const files = {
    'pages/pag-home.json': {
      sections: [{ widgets: [{ config: { link: { file: 'a.pdf' } } }, { file: 'b.pdf' }] }],
    },
  };
  assert.deepEqual(fileUses(files, 'a.pdf'), [
    { file: 'pages/pag-home.json', ptr: '/sections/0/widgets/0/config/link' },
  ]);
  assert.deepEqual(fileUses(files, ''), []);
});

test('GET /files lists local files with type, size, source and usage', async () => {
  const { ask } = site();
  const r = await ask({ url: '/files' });
  assert.equal(r.status, 200);
  assert.equal(r.body.files['used.pdf'].type, 'PDF');
  assert.equal(r.body.files['used.pdf'].source, 'local');
  assert.equal(r.body.files['used.pdf'].size, 9);
  assert.deepEqual(r.body.files['used.pdf'].uses, [
    { file: 'pages/pag-home.json', ptr: '/sections/sec-1/widgets/wdg-1/config/link' },
  ]);
  assert.deepEqual(r.body.files['free.pdf'].uses, []);
});

test('POST /files/upload stores a download in files/, and refuses an image or a path', async () => {
  const { root, ask } = site();
  const up = await ask({
    method: 'POST',
    url: '/files/upload',
    headers: { 'content-type': 'application/pdf', 'x-filename': 'Notes.pdf' },
    body: Buffer.from('%PDF-notes'),
  });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal(up.body.name, 'notes.pdf');
  assert.ok(fs.existsSync(path.join(root, 'files', 'notes.pdf')));
  const image = await ask({
    method: 'POST',
    url: '/files/upload',
    headers: { 'content-type': 'image/jpeg', 'x-filename': 'photo.jpg' },
    body: Buffer.from('jpg'),
  });
  assert.equal(image.status, 415);
  const bad = await ask({
    method: 'POST',
    url: '/files/upload',
    headers: { 'content-type': 'application/pdf', 'x-filename': '../x.pdf' },
    body: Buffer.from('%PDF'),
  });
  assert.equal(bad.status, 200);
  assert.equal(bad.body.name, 'x.pdf');
});

test('POST /files delete removes an unused file and refuses a used one', async () => {
  const { root, ask } = site();
  const used = await ask({
    method: 'POST',
    url: '/files',
    headers: { 'content-type': 'application/json' },
    body: Buffer.from(JSON.stringify({ op: 'delete', name: 'used.pdf' })),
  });
  assert.equal(used.status, 409);
  assert.match(used.body.error, /used\.pdf is used/);
  assert.ok(fs.existsSync(path.join(root, 'files', 'used.pdf')));
  const gone = await ask({
    method: 'POST',
    url: '/files',
    headers: { 'content-type': 'application/json' },
    body: Buffer.from(JSON.stringify({ op: 'delete', name: 'free.pdf' })),
  });
  assert.equal(gone.status, 200);
  assert.equal(fs.existsSync(path.join(root, 'files', 'free.pdf')), false);
  const traversal = await ask({
    method: 'POST',
    url: '/files',
    headers: { 'content-type': 'application/json' },
    body: Buffer.from(JSON.stringify({ op: 'delete', name: '../used.pdf' })),
  });
  assert.equal(traversal.status, 400);
});
