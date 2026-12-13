// #130: `ewcms dev` without --port takes the first port from 5173 that is free on both
// 127.0.0.1 and ::1, so two sites never end up on 5173 on different addresses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import { dev, preview } from '../src/cli/cli.mjs';
import { enginePath } from '../src/cli/engine.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const site = () => {
  const root = tempDir('ewcms-port-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), root, { recursive: true });
  return root;
};

/** Starts the dev server, returns { port, local, stop }. */
async function start(opts = {}) {
  const server = await dev(site(), { images: false, ...opts });
  const local = server.resolvedUrls.local[0];
  return { port: Number(new URL(local).port), local, stop: () => server.close() };
}

/** Holds `port` on one address only; resolves to the listening server. */
const hold = (port, host) =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen({ port, host, ipv6Only: true }, () => resolve(s));
  });
const release = (s) => new Promise((done) => s.close(done));

test('#130: without --port, a port busy on ::1 only or on 127.0.0.1 only is skipped', async () => {
  const first = await start();
  await first.stop();
  assert.ok(first.port >= 5173, 'default port starts at 5173: ' + first.port);

  for (const host of ['::1', '127.0.0.1']) {
    const held = await hold(first.port, host);
    try {
      const next = await start();
      await next.stop();
      assert.notEqual(next.port, first.port, `port held on ${host} was used again`);
      assert.ok(next.port > first.port, `next free port after ${first.port}: ${next.port}`);
      assert.equal(new URL(next.local).port, String(next.port));
    } finally {
      await release(held);
    }
  }
});

// #131: an explicit --port N that something listens on stops dev and preview, instead of Vite
// sharing a port held on a wildcard address.

/** Holds `port` on every address (wildcard); resolves to the listening server. */
const holdAll = (port) =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen({ port, host: '::', ipv6Only: false }, () => resolve(s));
  });

/** A port nothing listens on right now, above the dev defaults. */
async function unusedPort() {
  const s = await hold(0, '127.0.0.1');
  const { port } = s.address();
  await release(s);
  return port;
}

const refused = (port) => (err) => err instanceof Error && err.message.includes(String(port)) && /in use/.test(err.message);

for (const [how, holder] of [
  ['a wildcard address', holdAll],
  ['::1 only', (port) => hold(port, '::1')],
]) {
  test(`#131: dev --port N refuses when N is held on ${how}`, async () => {
    const port = await unusedPort();
    const held = await holder(port);
    try {
      await assert.rejects(
        async () => {
          const server = await dev(site(), { images: false, port });
          await server.close();
        },
        refused(port),
      );
    } finally {
      await release(held);
    }
  });

  test(`#131: preview --port N refuses when N is held on ${how}`, async () => {
    const port = await unusedPort();
    const held = await holder(port);
    try {
      await assert.rejects(() => preview(site(), { port }), refused(port));
    } finally {
      await release(held);
    }
  });
}

test('#131: dev --port N on a free port still starts on N', async () => {
  const port = await unusedPort();
  const started = await start({ port });
  await started.stop();
  assert.equal(started.port, port);
});
