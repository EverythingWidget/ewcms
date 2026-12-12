// covers: bin/ewcms.mjs, src/cli/engine.mjs, test/helpers/temp-dir.mjs
// bin/ewcms.mjs started by Node (a `node …/ewcms` call, or a script runner that picks Node): it
// runs itself again with bun, the same arguments, stdio and exit code, before anything loads the
// 'bun' module. Without bun on PATH it says to install Bun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { enginePath, ENGINE_VERSION } from '../src/cli/engine.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const node = ['/usr/bin/node', '/usr/local/bin/node', '/bin/node'].find((p) => fs.existsSync(p));
const bin = enginePath('bin', 'ewcms.mjs');

test(
  'node running the ewcms command gets the same output and exit code as bun',
  { skip: !node },
  () => {
    const byNode = spawnSync(node, [bin, '--version'], { encoding: 'utf8' });
    const byBun = spawnSync('bun', [bin, '--version'], { encoding: 'utf8' });
    assert.equal(byNode.status, 0, byNode.stderr);
    assert.equal(byNode.stdout.trim(), ENGINE_VERSION);
    assert.equal(byNode.stdout, byBun.stdout);
    const bad = spawnSync(node, [bin, 'no-such-command'], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /usage: ewcms/);
  },
);

test(
  'node running it with no bun on PATH: one line saying to install Bun 1.4 or newer',
  { skip: !node },
  () => {
    const dir = tempDir('no-bun-');
    const r = spawnSync(node, [bin, '--version'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: dir },
    });
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr.trim(), /^ewcms needs Bun 1\.4 or newer, and bun is not on PATH/);
    assert.equal(r.stderr.trim().split('\n').length, 1);
    fs.rmSync(dir, { recursive: true, force: true });
  },
);

/**
 * A workspace like ewcms-dev: root package.json with workspaces ["ewcms", "sites/*"], the ewcms
 * folder a copy of this engine, a site whose script is "dev": "ewcms dev". The site's
 * node_modules/ewcms and node_modules/.bin/ewcms link to the workspace's ewcms.
 */
function workspace() {
  const dir = fs.realpathSync(tempDir('ewcms-ws-'));
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ private: true, workspaces: ['ewcms', 'sites/*'] }),
  );
  const engine = path.join(dir, 'ewcms');
  for (const d of ['bin', 'src'])
    fs.cpSync(enginePath(d), path.join(engine, d), { recursive: true });
  fs.copyFileSync(enginePath('package.json'), path.join(engine, 'package.json'));
  const site = path.join(dir, 'sites', 'site-x');
  fs.mkdirSync(path.join(site, 'node_modules', '.bin'), { recursive: true });
  fs.writeFileSync(
    path.join(site, 'package.json'),
    JSON.stringify({ name: 'site-x', private: true, scripts: { probe: 'ewcms --version' } }),
  );
  fs.symlinkSync(engine, path.join(site, 'node_modules', 'ewcms'), 'junction');
  fs.symlinkSync(
    path.join('..', 'ewcms', 'bin', 'ewcms.mjs'),
    path.join(site, 'node_modules', '.bin', 'ewcms'),
  );
  return { dir, site };
}

test(
  'workspace: bun run --filter <site> and node on the .bin link both run the command on Bun',
  { skip: !node },
  () => {
    const { dir, site } = workspace();
    const filtered = spawnSync('bun', ['run', '--filter', 'site-x', 'probe'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(filtered.status, 0, filtered.stderr);
    assert.match(filtered.stdout, new RegExp(ENGINE_VERSION.replace(/\./g, '\\.')));
    const byNode = spawnSync(
      node,
      [path.join(site, 'node_modules', '.bin', 'ewcms'), '--version'],
      {
        cwd: site,
        encoding: 'utf8',
      },
    );
    assert.equal(byNode.status, 0, byNode.stderr);
    assert.equal(byNode.stdout.trim(), ENGINE_VERSION);
    fs.rmSync(dir, { recursive: true, force: true });
  },
);
