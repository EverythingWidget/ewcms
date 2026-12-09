// Mock tooling (sandbox/MOCKUP-PROTOCOL.md): a failed hold or a "Failed to fetch" in the mock
// fails the shot, one default port (5199) for every mock script, the PID of a server mock.mjs
// started is recorded, the git-archive copy records origin/main's hash, and a fixed site
// fixture for mocks that need no site data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { hold, settled, loadState } from '../sandbox/kit/ready.js';
import { withPopups } from '../sandbox/kit/popups.js';
import { MOCK_PORT, PID_FILE } from '../scripts/mock-api.mjs';
import { numberArg } from '../scripts/shot.mjs';
import { parseArgs } from '../scripts/editor-shot.mjs';
import { SAMPLE_FILES } from '../sandbox/kit/sample.js';
import { tempDir } from './helpers/temp-dir.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('a held promise that failed makes settled() fail (so the mock is loaded again, not shot)', async () => {
  hold(Promise.resolve('fine'));
  hold(Promise.reject(new Error('Failed to fetch')));
  await assert.rejects(settled(), /Failed to fetch/);
  // and the next mock page starts clean
  hold(Promise.resolve('fine'));
  await settled();
});

test('a mock that is drawn but shows "Failed to fetch" is not ok', () => {
  assert.equal(loadState({ ready: '' }), '');
  assert.equal(
    loadState({ ready: 'ok', error: '', text: 'Rows\nFailed to fetch' }),
    'Failed to fetch (shown in the mock)',
  );
  assert.equal(loadState({ ready: 'failed', error: 'boom', text: '' }), 'boom');
  assert.equal(loadState({ ready: 'ok', error: '', text: 'Rows' }), 'ok');
});

test('one default mock port, 5199, shared by mock.mjs, mock:serve and mock:push', () => {
  assert.equal(MOCK_PORT, 5199);
  for (const f of ['scripts/mock.mjs', 'scripts/mock-serve.mjs', 'scripts/mock-push.mjs']) {
    const src = read(f);
    assert.match(src, /import \{[^}]*\bMOCK_PORT\b[^}]*\} from '\.\/mock-api\.mjs'/, f);
    assert.doesNotMatch(src, /MOCK_PORT \|\| \d/, `${f} has its own port literal`);
  }
});

test('mock.mjs records the PID of the dev server it starts, in a git-ignored file', () => {
  const src = read('scripts/mock.mjs');
  assert.match(src, /writeFileSync\(PID_FILE, `\$\{server\.pid\}/);
  assert.equal(path.basename(PID_FILE), '.mock-server.pid');
  assert.match(read('.gitignore'), /^sandbox\/\.mock-server\.pid$/m);
});

test('mock:copy makes a git-archive copy of origin/main with .mock-base, and --check sees main move', () => {
  const tmp = tempDir('mock-copy-');
  const repo = path.join(tmp, 'repo');
  const copy = path.join(tmp, 'copy');
  // a git hook (pre-push) sets GIT_DIR etc. for its own repo: drop them, or the temp repo's
  // commits would land on the branch being pushed
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
  );
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', env }).trim();
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  fs.writeFileSync(path.join(repo, 'package.json'), '{}');
  git('add', '.');
  git('commit', '-qm', 'one');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const copyRun = (...a) => {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts/mock-copy.mjs'), copy, ...a], {
      cwd: repo,
      encoding: 'utf8',
      env,
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };

  copyRun();
  const first = git('rev-parse', 'origin/main');
  assert.equal(fs.readFileSync(path.join(copy, '.mock-base'), 'utf8').trim(), first);
  assert.ok(fs.existsSync(path.join(copy, 'package.json')));
  assert.equal(copyRun('--check').code, 0);
  assert.match(copyRun('--check').out, /up to date/);

  // local things in the copy survive a refresh
  fs.mkdirSync(path.join(copy, 'node_modules'));
  fs.writeFileSync(path.join(repo, 'new.txt'), 'x');
  git('add', '.');
  git('commit', '-qm', 'two');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(copyRun('--check').code, 1);
  assert.match(copyRun('--check').out, /origin\/main moved/);
  copyRun();
  assert.equal(
    fs.readFileSync(path.join(copy, '.mock-base'), 'utf8').trim(),
    git('rev-parse', 'origin/main'),
  );
  assert.ok(fs.existsSync(path.join(copy, 'new.txt')));
  assert.ok(fs.existsSync(path.join(copy, 'node_modules')));
});

test('SAMPLE_FILES: a fixed site fixture, so <EditorState files={SAMPLE_FILES}> never fetches', () => {
  assert.ok(SAMPLE_FILES['pages/pag-smph.json']);
  assert.ok(SAMPLE_FILES['header.json']);
  const editorState = read('sandbox/kit/EditorState.svelte');
  assert.match(editorState, /files \? Promise\.resolve\(files\) : siteFiles\(\)/);
});

test('bad size and scale flags fail with a clear message', () => {
  assert.throws(() => numberArg('--dpr', undefined), /--dpr needs a positive number$/);
  assert.throws(() => numberArg('--width', 'abc'), /--width needs a positive number, got "abc"/);
  assert.throws(() => numberArg('--height', '--dpr'), /--height needs a positive number/);
  assert.throws(() => numberArg('--dpr', '0'), /positive number/);
  assert.equal(numberArg('--dpr', '2'), 2);
  // editor:shot: the same flags as before, checked
  assert.throws(() => parseArgs(['http://x/?edit', '--width']), /--width needs a positive number/);
  assert.throws(() => parseArgs(['http://x/?edit', '--clik', 'a']), /unknown option --clik/);
  assert.throws(() => parseArgs([]), /usage: bun run editor:shot/);
  const { url, opt, steps } = parseArgs([
    'http://x/?edit',
    '--click',
    '[data-area=pages]',
    '--js',
    '1 + 1',
    '--width',
    '1200',
  ]);
  assert.equal(url, 'http://x/?edit');
  assert.deepEqual(opt, {
    out: 'editor.png',
    width: 1200,
    height: 900,
    dpr: 1,
    keepProfile: false,
  });
  assert.deepEqual(steps, [{ click: '[data-area=pages]' }, { js: '1 + 1' }]);
});

test('screenshots are DPR 1 by default, in the one shared screenshot module and both scripts', () => {
  assert.deepEqual(parseArgs(['http://x/?edit']).opt.dpr, 1);
  assert.match(
    read('scripts/shot.mjs'),
    /export async function openShot\(\{ width, height, dpr = 1\b/,
  );
  assert.equal(parseArgs(['http://x/?edit', '--dpr', '2']).opt.dpr, 2);
  // bun run mock reads its flags at the top level: its default is 1, --dpr N sets it
  assert.match(read('scripts/mock.mjs'), /\n {2}dpr: 1,\n/);
  assert.match(read('scripts/mock.mjs'), /args\[i\] === '--dpr'\) opt\.dpr = numberArg/);
});

test('an open popup (portalled outside #sandbox) widens the shot; with none open the area is unchanged', () => {
  const box = { x: 0, y: 0, width: 400, height: 300 };
  assert.deepEqual(withPopups(box, []), box);
  assert.equal(withPopups(box, undefined), box);
  // below and to the right of the area: it grows to hold the popup and its room
  assert.deepEqual(withPopups(box, [{ left: 40, top: 250, right: 500, bottom: 420 }]), {
    x: 0,
    y: 0,
    width: 516,
    height: 436,
  });
  // inside the area already: nothing changes
  assert.deepEqual(withPopups(box, [{ left: 40, top: 40, right: 200, bottom: 100 }]), box);
  // above and to the left: the area starts earlier (never off the page)
  const moved = withPopups({ x: 100, y: 100, width: 300, height: 200 }, [
    { left: 30, top: 5, right: 150, bottom: 80 },
  ]);
  assert.deepEqual([moved.x, moved.y, moved.width, moved.height], [22, 0, 378, 300]);
});

test('bun run mock measures the open popups into the shot area', () => {
  assert.match(
    read('scripts/mock.mjs'),
    /withPopups\(await measureRoot\(\), await evaluate\(POPUP_RECTS\)\)/,
  );
});

test('the protocol stays short and its recipe is a real mock: it compiles and imports what exists', async () => {
  const { compile } = await import('svelte/compiler');
  const protocol = read('sandbox/MOCKUP-PROTOCOL.md');
  assert.ok(
    protocol.length < 10_000,
    `the protocol is ${protocol.length} bytes: keep it under 10 KB`,
  );
  const recipe = /^## 2\.[\s\S]*?```svelte\n([\s\S]*?)\n```/m.exec(protocol)?.[1];
  assert.ok(recipe, 'section 2 holds a svelte recipe');
  compile(recipe, { generate: 'client', runes: true });
  const kit = read('sandbox/kit/index.js');
  for (const m of recipe.matchAll(/import\s+(.+?)\s+from\s+'([^']+)'/g)) {
    const file = path.resolve(root, 'sandbox/mocks', m[2]);
    assert.ok(fs.existsSync(file), `${m[2]} does not exist`);
    if (m[2] === '../kit/index.js')
      for (const name of m[1]
        .replace(/[{}]/g, '')
        .split(',')
        .map((s) => s.trim()))
        assert.match(kit, new RegExp(`\\b${name}\\b`), `the kit does not export ${name}`);
  }
});
