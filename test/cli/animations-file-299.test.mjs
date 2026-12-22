import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { build, checkContentOf, dev } from '../../src/cli/cli.mjs';
import { enginePath } from '../../src/cli/engine.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const FIXTURE = enginePath('test', 'fixtures', 'site-a');
const DEFAULT_ANIMATIONS = fs.readFileSync(
  enginePath('default-site', 'content', 'animations.json'),
  'utf8',
);

function copySite() {
  const root = tempDir('ewcms-anim-299-');
  fs.cpSync(FIXTURE, root, { recursive: true });
  return root;
}

function unusedPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen({ port: 0, host: '127.0.0.1' }, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

test('#299: a site without content/animations.json fails check with the missing-file message', async () => {
  const root = copySite();
  fs.rmSync(path.join(root, 'content', 'animations.json'));
  const problems = await checkContentOf(root);
  assert.ok(
    problems.some((p) =>
      p.includes(
        'content/animations.json is missing: copy it from ewcms default-site/content/animations.json',
      ),
    ),
    problems.join('\n'),
  );
});

test('#299: ewcms build on a site without content/animations.json stops with the missing-file message', async () => {
  const root = copySite();
  fs.rmSync(path.join(root, 'content', 'animations.json'));
  await assert.rejects(
    () => build(root, { images: false }),
    (err) => {
      assert.equal(
        err.message,
        'content/animations.json is missing: copy it from ewcms default-site/content/animations.json',
      );
      assert.doesNotMatch(err.message, /UNLOADABLE_DEPENDENCY/);
      return true;
    },
  );
});

test('#299: ewcms dev in an existing site without content/animations.json creates it from default-site', async () => {
  const root = copySite();
  const animPath = path.join(root, 'content', 'animations.json');
  fs.rmSync(animPath);
  const port = await unusedPort();
  const server = await dev(root, { images: false, port });
  try {
    assert.ok(fs.existsSync(animPath), 'content/animations.json was created');
    assert.equal(fs.readFileSync(animPath, 'utf8'), DEFAULT_ANIMATIONS);
  } finally {
    await server?.close();
  }
});

test('#299: ewcms dev keeps an existing content/animations.json unchanged', async () => {
  const root = copySite();
  const animPath = path.join(root, 'content', 'animations.json');
  const custom = JSON.stringify({ version: 1, animations: {}, targets: {} }, null, 2) + '\n';
  fs.writeFileSync(animPath, custom);
  const port = await unusedPort();
  const server = await dev(root, { images: false, port });
  try {
    assert.equal(fs.readFileSync(animPath, 'utf8'), custom);
  } finally {
    await server?.close();
  }
});

test('#299: a site with content/animations.json passes check as before', async () => {
  const root = copySite();
  assert.deepEqual(await checkContentOf(root), []);
});
