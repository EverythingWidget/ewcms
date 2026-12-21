import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { DEFAULT_SERVE_ROOT, parseArgs, resolveServedUrl, startDevServer, withDevServer } from '../../scripts/editor-shot.mjs';

const tinyServer = (port) => [process.execPath, '-e', `require('node:http').createServer((q,s)=>s.end('ok')).listen(${port},'127.0.0.1')`];
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('--serve alone serves the default fixture site', () => {
  assert.equal(parseArgs(['--serve', '/?edit']).serve, DEFAULT_SERVE_ROOT);
  assert.equal(parseArgs(['/?edit', '--serve']).serve, DEFAULT_SERVE_ROOT);
  assert.equal(parseArgs(['--serve', '--out', 'a.png', '/?edit']).serve, DEFAULT_SERVE_ROOT);
});

test('--serve <dir> serves another root and keeps the relative URL', () => {
  const p = parseArgs(['--serve', 'sites/eeliyarasta', '/nl/?edit']);
  assert.equal(p.serve, 'sites/eeliyarasta');
  assert.equal(p.url, '/nl/?edit');
});

test('--serve covers every shot of a --then chain', () => {
  const p = parseArgs(['--serve', '/?edit', '--then', '/?edit&at=page:home', '--out', 'b.png']);
  assert.deepEqual(p.shots.map((s) => s.url), ['/?edit', '/?edit&at=page:home']);
});

test('--serve rejects a full URL', () => {
  assert.throws(() => parseArgs(['--serve', 'http://localhost:5173/?edit']), /not a full URL/);
});

test('without --serve a full URL works as before', () => {
  const p = parseArgs(['http://localhost:5173/?edit']);
  assert.equal(p.serve, null);
  assert.equal(p.url, 'http://localhost:5173/?edit');
});

test('relative targets resolve against the served origin', () => {
  assert.equal(resolveServedUrl('/nl/?edit', 'http://127.0.0.1:4000'), 'http://127.0.0.1:4000/nl/?edit');
});

test('the server boots on a free port and is gone after a normal run', async () => {
  let pid;
  const body = await withDevServer({ command: tinyServer }, async (server) => {
    pid = server.child.pid;
    assert.match(server.url('/?edit'), /^http:\/\/127\.0\.0\.1:\d+\/\?edit$/);
    return (await fetch(server.origin)).text();
  });
  assert.equal(body, 'ok');
  assert.equal(alive(pid), false);
});

test('the server is gone after a thrown error', async () => {
  let pid;
  await assert.rejects(
    withDevServer({ command: tinyServer }, async (server) => {
      pid = server.child.pid;
      throw new Error('boom');
    }),
    /boom/,
  );
  assert.equal(alive(pid), false);
});

test('a server that exits early reports its stderr', async () => {
  await assert.rejects(
    startDevServer({ command: () => [process.execPath, '-e', "console.error('no site here'); process.exit(3)"] }),
    /exited early \(3\): no site here/,
  );
});


const ipv6Loopback = () =>
  new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(0, '::1', () => probe.close(() => done(true)));
  });

test('a server bound only to ::1 is detected and URLs resolve against it', async (t) => {
  if (!(await ipv6Loopback())) return t.skip('IPv6 loopback unavailable');
  const ipv6Server = (port) => [process.execPath, '-e', `require('node:http').createServer((q,s)=>s.end('v6')).listen(${port},'::1')`];
  const server = await startDevServer({ command: ipv6Server, readyTimeoutMs: 10000 });
  try {
    assert.match(server.origin, /^http:\/\/(\[::1\]|localhost):\d+$/);
    assert.equal(await (await fetch(server.url('/'))).text(), 'v6');
  } finally {
    await server.close();
  }
  assert.equal(alive(server.child.pid), false);
});
