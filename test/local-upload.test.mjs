/**
 * Upload without R2 keys (src/editor/server/local-upload.mjs): saved in media/ and answered at
 * once; its sizes are made after (`sized`), and a file that is no image is removed then.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import { uploadLocal, localName } from '../src/editor/server/local-upload.mjs';
import { editorMiddleware } from '../src/editor/server/editor-server.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const site = () => tempDir('ewcms-local-');
const jpeg = (r) =>
  sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r, g: 40, b: 40 } } })
    .jpeg()
    .toBuffer();

test('an image goes to media/ and gets its WebP sizes, placeholder and colour', async () => {
  const root = site();
  const body = await jpeg(200);
  const {
    status,
    body: out,
    sized,
  } = uploadLocal(root, {
    name: 'Noor Vermeer 01.JPG',
    type: 'image/jpeg',
    body,
  });
  assert.equal(status, 200);
  assert.deepEqual((await sized).body, { ok: true, key: 'noor-vermeer-01.jpg' });
  assert.equal(out.key, 'noor-vermeer-01.jpg');
  assert.equal(out.local, true);
  assert.ok(fs.readFileSync(path.join(root, 'media', out.key)).equals(body));
  const m = JSON.parse(fs.readFileSync(path.join(root, '.generated', 'media.json'), 'utf8'))[
    out.key
  ];
  assert.deepEqual(
    m.srcset.map((s) => s.w),
    [480, 960, 1600],
  );
  for (const s of m.srcset) assert.ok(fs.existsSync(path.join(root, 'public', s.url)));
  assert.match(m.lqip, /^data:image\/webp/);
  assert.ok(m.color);
  fs.rmSync(root, { recursive: true });
});

test('the same image again is not copied; another one by that name gets its own file', async () => {
  const root = site();
  const a = await jpeg(200);
  const first = uploadLocal(root, { name: 'x.jpg', type: 'image/jpeg', body: a });
  await first.sized;
  const again = uploadLocal(root, { name: 'x.jpg', type: 'image/jpeg', body: a });
  assert.equal(again.body.key, first.body.key);
  assert.equal(again.body.existing, true);
  const other = uploadLocal(root, {
    name: 'x.jpg',
    type: 'image/jpeg',
    body: await jpeg(20),
  });
  assert.match(other.body.key, /^x-[0-9a-f]{10}\.jpg$/);
  fs.rmSync(root, { recursive: true });
});

test('not an image: refused, or removed once its sizes fail; nothing left in media/', async () => {
  const root = site();
  assert.equal(
    uploadLocal(root, { name: 'a.txt', type: 'text/plain', body: Buffer.from('x') }).status,
    415,
  );
  const bad = uploadLocal(root, {
    name: 'a.jpg',
    type: 'image/jpeg',
    body: Buffer.from('not a jpeg'),
  });
  assert.equal((await bad.sized).status, 415);
  assert.deepEqual(fs.readdirSync(path.join(root, 'media')), []);
  fs.rmSync(root, { recursive: true });
});

test('an upload keeps its .jpeg (or .tif): not renamed to .jpg (F73)', () => {
  const dir = site();
  const body = Buffer.from('x');
  assert.equal(localName(dir, 'Salon 01.jpeg', 'image/jpeg', body), 'salon-01.jpeg');
  assert.equal(localName(dir, 'Salon 01.JPG', 'image/jpeg', body), 'salon-01.jpg');
  assert.equal(localName(dir, 'scan.TIF', 'image/tiff', body), 'scan.tif');
  // a name without one of its type's extensions: the type's
  assert.equal(localName(dir, 'odd.png', 'image/jpeg', body), 'odd.jpg');
});

test('POST /upload answers before the sizes; POST /media/sizes waits for them, written as the editor', async () => {
  const root = site();
  const writes = [];
  const handle = editorMiddleware({
    root,
    logger: { info() {} },
    onWrite: (texts) => writes.push(...[...(texts || [])].map(([f]) => f)),
  });
  const ask = (url, type, body, headers = {}) =>
    new Promise((resolve) => {
      const req = Object.assign(Readable.from([body]), {
        method: 'POST',
        url,
        headers: { host: 'localhost:5186', 'content-type': type, ...headers },
        socket: { remoteAddress: '127.0.0.1' },
      });
      const res = {
        statusCode: 0,
        setHeader() {},
        end(text) {
          resolve({ status: this.statusCode, body: JSON.parse(text) });
        },
      };
      handle(req, res);
    });
  const up = await ask('/upload', 'image/jpeg', await jpeg(90), { 'x-filename': 'salon.jpg' });
  assert.equal(up.status, 200);
  assert.equal(up.body.key, 'salon.jpg');
  const done = await ask('/media/sizes', 'application/json', Buffer.from('{"key":"salon.jpg"}'));
  assert.equal(done.status, 200);
  assert.equal(done.body.media['salon.jpg'].srcset.length, 3);
  assert.deepEqual(writes, [path.join(root, '.generated', 'media.json')]);
  fs.rmSync(root, { recursive: true });
});
