// Screenshot tools' Chrome profiles (scripts/shot.mjs): a one-off shot removes its profile when
// it closes, also on an error or a signal; the shots of a mockup job share one profile until
// `bun run shot:clean`. Chrome's own temp folders (com.google.Chrome.*) stay inside the shot's
// folder, so none are left in os.tmpdir().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from '../helpers/temp-dir.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const shotModule = path.join(root, 'scripts/shot.mjs');

const PROFILE_DIRS = /^(ewcms-shot-|ewcms-once-|com\.google\.Chrome|playwright[-_]|mock-chrome-)/;
const profileDirs = (tmp) =>
  fs
    .readdirSync(tmp)
    .filter((n) => PROFILE_DIRS.test(n))
    .sort();

const script = (tmp, body) => {
  const file = path.join(tmp, `shot-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(
    file,
    `import { openShot } from ${JSON.stringify(shotModule)};
const shot = await openShot({ width: 400, height: 300, keepProfile: process.argv[2] === 'job' });
${body}
`,
  );
  return file;
};

const env = (tmp) => ({ ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp });

test('a one-off shot leaves no profile folder in os.tmpdir(), also after an error', { timeout: 60000 }, () => {
  const tmp = tempDir('shot-profile-test-');
  const file = script(
    tmp,
    `try {
  await shot.page.evaluate(() => {
    throw new Error('boom');
  });
} finally {
  await shot.close();
}`,
  );
  const r = spawnSync(process.execPath, [file], { encoding: 'utf8', env: env(tmp) });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /boom/);
  assert.deepEqual(profileDirs(tmp), []);
});

test('a one-off shot stopped by SIGTERM leaves no profile folder', { timeout: 60000 }, async () => {
  const tmp = tempDir('shot-profile-test-');
  const file = script(tmp, `console.log('open');\nsetInterval(() => {}, 1000);`);
  const child = spawn(process.execPath, [file], {
    env: env(tmp),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve) =>
    child.stdout.on('data', (d) => String(d).includes('open') && resolve()),
  );
  assert.equal(profileDirs(tmp).length, 1, 'the open shot has its folder');
  child.kill('SIGTERM');
  await new Promise((resolve) => child.on('exit', resolve));
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(profileDirs(tmp), []);
});

test('the shots of a mockup job share one profile until shot:clean removes it', { timeout: 60000 }, () => {
  const tmp = tempDir('shot-profile-test-');
  const file = script(tmp, 'await shot.close();');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', env: env(tmp) });
    assert.equal(r.status, 0, r.stderr);
  };
  run('job');
  const jobs = () => profileDirs(tmp).filter((n) => n.startsWith('ewcms-shot-job-'));
  assert.equal(jobs().length, 1);
  const job = path.join(tmp, jobs()[0]);
  const marker = path.join(job, 'profile', 'shot-profile-test-marker');
  fs.writeFileSync(marker, 'warm');
  run();
  assert.ok(fs.existsSync(marker), 'the next shot reused the job profile');
  assert.equal(jobs().length, 1);

  const clean = spawnSync(process.execPath, [path.join(root, 'scripts/shot-clean.mjs')], {
    encoding: 'utf8',
    env: env(tmp),
  });
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /ewcms-shot-job-/);
  assert.deepEqual(profileDirs(tmp), []);
});

test("two shot jobs from two different copies get different profile folders, and shot:clean in one leaves the other's alone", { timeout: 60000 }, () => {
  const tmp = tempDir('shot-profile-test-');
  const copyA = fs.mkdtempSync(path.join(tmp, 'copy-a-'));
  const copyB = fs.mkdtempSync(path.join(tmp, 'copy-b-'));
  const file = script(tmp, 'await shot.close();');
  const runIn = (cwd) => {
    const r = spawnSync(process.execPath, [file, 'job'], { encoding: 'utf8', env: env(tmp), cwd });
    assert.equal(r.status, 0, r.stderr);
  };
  runIn(copyA);
  runIn(copyB);
  const jobs = profileDirs(tmp).filter((n) => n.startsWith('ewcms-shot-job-'));
  assert.equal(jobs.length, 2, jobs.join(' '));
  const [first, second] = jobs;

  const clean = spawnSync(process.execPath, [path.join(root, 'scripts/shot-clean.mjs')], {
    encoding: 'utf8',
    env: env(tmp),
    cwd: copyA,
  });
  assert.equal(clean.status, 0, clean.stderr);
  const left = profileDirs(tmp).filter((n) => n.startsWith('ewcms-shot-job-'));
  assert.equal(left.length, 1, "one job's profile is gone, the other's stays");
  // and cleaning the other copy removes that one too
  spawnSync(process.execPath, [path.join(root, 'scripts/shot-clean.mjs')], { encoding: 'utf8', env: env(tmp), cwd: copyB });
  assert.deepEqual(profileDirs(tmp).filter((n) => n.startsWith('ewcms-shot-job-')), []);
  assert.ok(first && second);
});
