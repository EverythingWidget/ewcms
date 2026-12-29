// covers: src/cli/, test/fixtures/site-a/, test/fixtures/site-b/, test/helpers/temp-dir.mjs, test/helpers/browser-server.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { dev, preview } from '../../src/cli/cli.mjs';
import { enginePath } from '../../src/cli/engine.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { portFromOutput, stopTree } from '../helpers/browser-server.mjs';

const site = () => {
  const root = tempDir('ewcms-port-');
  fs.cpSync(enginePath('test', 'fixtures', 'site-a'), root, { recursive: true });
  return root;
};

async function start(opts = {}) {
  const server = await dev(site(), { images: false, ...opts });
  const local = server.resolvedUrls.local[0];
  return { port: Number(new URL(local).port), local, stop: () => server.close() };
}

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
      assert.ok(next.port >= 5173, `next free port is at least 5173: ${next.port}`);
      assert.equal(new URL(next.local).port, String(next.port));
    } finally {
      await release(held);
    }
  }
});


const holdAll = (port) =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen({ port, host: '::', ipv6Only: false }, () => resolve(s));
  });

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

test(
  'ewcms dev --port auto with 5300 taken serves on a later free port and prints that URL',
  { timeout: 60000 },
  async () => {
    const autoBase = 5300;
    let holder;
    for (let i = 0; i < 200 && !holder; i++) {
      const candidate = net.createServer();
      const bound = await new Promise((done) => {
        candidate.once('error', () => done(false));
        candidate.listen(autoBase, () => done(true));
      });
      if (bound) holder = candidate;
      else await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(holder, 'the test holds 5300');
    const proc = spawn(
      'bun',
      ['src/cli/bin.mjs', 'dev', '--root', 'test/fixtures/site-b', '--port', 'auto', '--yes'],
      {
        cwd: enginePath(),
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, NO_COLOR: '1' },
      },
    );
    let out = '';
    proc.stdout.on('data', (d) => (out += d));
    proc.stderr.on('data', (d) => (out += d));
    try {
      let port;
      for (let i = 0; i < 200 && !port; i++) {
        port = portFromOutput(out);
        if (!port) await new Promise((r) => setTimeout(r, 250));
      }
      assert.ok(port, `the dev server printed its URL:\n${out}`);
      assert.ok(Number(port) > 5300, `a free port after 5300, got ${port}`);
      const res = await fetch(`http://localhost:${port}/`);
      assert.equal(res.ok, true, 'the printed URL serves the site');
    } finally {
      stopTree(proc.pid);
      await release(holder);
    }
  },
);

test('the port is read from a dev server line with colour codes around the URL', () => {
  const e = '\x1b';
  const coloured = `\n  ${e}[32m➜${e}[39m  ${e}[1mLocal${e}[22m:   ${e}[36mhttp://localhost:${e}[1m5307${e}[22m/${e}[39m\n`;
  assert.equal(portFromOutput(coloured), '5307');
  assert.equal(portFromOutput('\n  ➜  Local:   http://localhost:5308/\n'), '5308');
  assert.equal(portFromOutput('starting...\n'), undefined);
});
