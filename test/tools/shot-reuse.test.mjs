// editor:shot reuses one Chrome (#96): one run can take several shots (--then) in the same Chrome,
// and a mockup job's Chrome stays up between runs until `bun run shot:clean`.
import { afterAll, setDefaultTimeout, test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { tempDir } from '../helpers/temp-dir.mjs';

setDefaultTimeout(120000);

const root = path.resolve(import.meta.dirname, '../..');
const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end('<!doctype html><div id="editor" data-ready="ok">shot</div>');
});
await new Promise((done) => server.listen(0, 'localhost', done));
const base = `http://localhost:${server.address().port}`;
afterAll(() => server.close());

const tmp = tempDir('shot-reuse-');
const job = `shot-reuse-${process.pid}`;
const env = { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, EWCMS_SHOT_JOB: job };

/** Pids of the main (not child) Chrome processes of kept Chromes. */
const keptChromes = () =>
  fs
    .readdirSync('/proc')
    .filter((n) => /^\d+$/.test(n))
    .filter((n) => {
      let args;
      try {
        args = fs.readFileSync(`/proc/${n}/cmdline`, 'utf8').split(/[\0 ]/);
      } catch {
        return false;
      }
      return (
        /(^|\/)chrome$/.test(args[0] ?? '') &&
        args.some((a) => a.includes('ewcms-browser-profile-')) &&
        !args.some((a) => a.startsWith('--type='))
      );
    })
    .sort();

const shot = (args) =>
  new Promise((done) => {
    const child = spawn('bun', ['scripts/editor-shot.mjs', ...args], { cwd: root, env });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => done({ status, stderr }));
  });

afterAll(() => {
  spawnSync('bun', ['scripts/shot-clean.mjs'], { cwd: root, env });
});

test('a run with two shots writes both PNGs and starts Chrome once; a second run while the kept Chrome is alive does not launch a new one', async () => {
  const before = new Set(keptChromes());
  const mine = () => keptChromes().filter((d) => !before.has(d));
  const a = path.join(tmp, 'a.png');
  const b = path.join(tmp, 'b.png');
  const first = await shot([
    `${base}/?edit`,
    '--out',
    a,
    '--then',
    `${base}/?edit`,
    '--crop',
    '0,0,200,100',
    '--out',
    b,
    '--keep-profile',
  ]);
  assert.equal(first.status, 0, first.stderr);
  assert.ok(fs.existsSync(a) && fs.existsSync(b), 'both PNGs of the run are written');
  assert.equal(mine().length, 1, 'the run started one Chrome');
  const [chrome] = mine();

  const c = path.join(tmp, 'c.png');
  const second = await shot([`${base}/?edit`, '--out', c]);
  assert.equal(second.status, 0, second.stderr);
  assert.ok(fs.existsSync(c), 'the second run wrote its PNG');
  assert.deepEqual(mine(), [chrome], 'the second run used the kept Chrome, no new one');

  const clean = spawnSync('bun', ['scripts/shot-clean.mjs'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(clean.status, 0, clean.stderr);
  await new Promise((r) => setTimeout(r, 1000));
  assert.deepEqual(mine(), [], 'shot:clean stopped the kept Chrome');
});
