// Mock tooling (sandbox/MOCKUP-PROTOCOL.md): a failed hold or a "Failed to fetch" in the mock
// fails the shot, one default port (5199) for every mock script, the PID of a server mock.mjs
// started is recorded, mock:copy keeps one standing git clone per agent, and a fixed site
// fixture for mocks that need no site data.
import { test } from 'node:test';
import { afterAll } from 'bun:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:net';
import { hold, settled, loadState } from '../../sandbox/kit/ready.js';
import { withPopups } from '../../sandbox/kit/popups.js';
import { MOCK_PORT, PID_FILE } from '../../scripts/mock-api.mjs';
import { numberArg } from '../../scripts/shot.mjs';
import { parseArgs } from '../../scripts/editor-shot.mjs';
import { SAMPLE_FILES } from '../../sandbox/kit/sample.js';
import { tempDir } from '../helpers/temp-dir.mjs';
import { portFromOutput, stopTree } from '../helpers/browser-server.mjs';

const root = path.resolve(import.meta.dirname, '../..');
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

// #85: one standing git clone per agent. A local bare "origin" with main, and clones made by mock-copy.
function mockWorld(t) {
  const tmp = tempDir('mock-copy-');
  // #142: removed when this test ends, also when it fails or times out; afterAll alone misses killed runs
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const origin = path.join(tmp, 'origin.git');
  const repo = path.join(tmp, 'repo');
  // a git hook (pre-push) sets GIT_DIR etc. for its own repo: drop them, or the temp repo's
  // commits would land on the branch being pushed
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
  );
  const git = (cwd, ...a) =>
    execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env }).trim();
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin], { env });
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.email', 't@t');
  git(repo, 'config', 'user.name', 't');
  // #142: a tiny local dependency, so bun install makes node_modules and a bun.lock but the clone
  // stays a handful of files (the real dependency tree is about 16k files, 248 MB per clone)
  fs.writeFileSync(
    path.join(repo, 'package.json'),
    JSON.stringify({ name: 'mock-world', private: true, dependencies: { 'mock-dep': 'file:./dep' } }),
  );
  fs.mkdirSync(path.join(repo, 'dep'));
  fs.writeFileSync(path.join(repo, 'dep', 'package.json'), '{ "name": "mock-dep", "version": "1.0.0" }\n');
  // bun.lock as bun install writes it, so a reset without a lockfile change sees no change
  execFileSync('bun', ['install'], { cwd: repo, stdio: 'ignore' });
  fs.writeFileSync(path.join(repo, 'file.txt'), 'one\n');
  fs.mkdirSync(path.join(repo, 'scripts'));
  fs.copyFileSync(path.join(root, 'scripts/hooks.mjs'), path.join(repo, 'scripts/hooks.mjs'));
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\nsandbox/mocks/\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'one');
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', 'origin', 'main');
  const run = (dir, ...a) => {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts/mock-copy.mjs'), dir, ...a], {
      cwd: repo,
      encoding: 'utf8',
      env,
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const advance = (lock) => {
    fs.writeFileSync(path.join(repo, 'file.txt'), `next ${Math.random()}\n`);
    if (lock) fs.appendFileSync(path.join(repo, 'bun.lock'), lock);
    git(repo, 'commit', '-qam', 'next');
    git(repo, 'push', '-q', 'origin', 'main');
    return git(repo, 'rev-parse', 'HEAD');
  };
  return { tmp, origin, repo, env, git, run, advance };
}

test('mock:copy makes a standing clone of origin/main that cannot push, and --check sees main move', (t) => {
  const w = mockWorld(t);
  const clone = path.join(w.tmp, 'agent-a');
  const made = w.run(clone);
  assert.equal(made.code, 0, made.out);
  assert.ok(fs.existsSync(path.join(clone, '.git')), 'a git clone');
  assert.equal(fs.readFileSync(path.join(clone, 'file.txt'), 'utf8'), 'one\n');
  assert.ok(fs.existsSync(path.join(clone, 'node_modules')), 'installed the first time');
  assert.equal(w.git(clone, 'remote', 'get-url', '--push', 'origin'), 'no-push');
  const push = spawnSync('git', ['-C', clone, 'push', 'origin', 'HEAD:main'], {
    encoding: 'utf8',
    env: w.env,
  });
  assert.notEqual(push.status, 0, 'git push from the clone fails');

  assert.equal(w.run(clone, '--check').code, 0);
  assert.match(w.run(clone, '--check').out, /up to date/);
  w.advance();
  assert.equal(w.run(clone, '--check').code, 1);
  assert.match(w.run(clone, '--check').out, /origin\/main moved/);
});

test('mock:copy reuses the standing clone: no new clone, no install; --reset restores origin/main and keeps node_modules and sandbox/mocks/', (t) => {
  const w = mockWorld(t);
  const clone = path.join(w.tmp, 'agent-a');
  assert.equal(w.run(clone).code, 0);
  // marks that a re-clone or a fresh install would lose
  fs.writeFileSync(path.join(clone, '.git', 'marker'), 'same clone');
  fs.writeFileSync(path.join(clone, 'node_modules', 'marker'), 'same install');
  fs.mkdirSync(path.join(clone, 'sandbox', 'mocks'), { recursive: true });
  fs.writeFileSync(path.join(clone, 'sandbox', 'mocks', 'my-mock.svelte'), '<p>mock</p>');

  const again = w.run(clone);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /reused/);
  assert.ok(fs.existsSync(path.join(clone, '.git', 'marker')), 'not cloned again');

  const main = w.advance();
  fs.writeFileSync(path.join(clone, 'file.txt'), 'edited\n');
  fs.writeFileSync(path.join(clone, 'scratch.txt'), 'new');
  const reset = w.run(clone, '--reset');
  assert.equal(reset.code, 0, reset.out);
  assert.equal(w.git(clone, 'rev-parse', 'HEAD'), main);
  assert.equal(
    fs.readFileSync(path.join(clone, 'file.txt'), 'utf8'),
    fs.readFileSync(path.join(w.repo, 'file.txt'), 'utf8'),
  );
  assert.ok(!fs.existsSync(path.join(clone, 'scratch.txt')), 'new untracked file gone');
  assert.ok(fs.existsSync(path.join(clone, '.git', 'marker')), 'not cloned again');
  assert.equal(fs.readFileSync(path.join(clone, 'node_modules', 'marker'), 'utf8'), 'same install');
  assert.ok(
    fs.existsSync(path.join(clone, 'sandbox', 'mocks', 'my-mock.svelte')),
    'sandbox/mocks kept',
  );
  assert.doesNotMatch(reset.out, /bun install/);
  // the reminder lists the leftover mock and keeps it
  assert.match(reset.out, /my-mock\.svelte/);
  assert.ok(fs.existsSync(path.join(clone, 'sandbox', 'mocks', 'my-mock.svelte')));

  // bun install only when the lockfile changed
  w.advance('\n// changed\n');
  const changed = w.run(clone, '--reset');
  assert.equal(changed.code, 0, changed.out);
  assert.match(changed.out, /bun install: lockfile changed/);
});

test('two standing clones are independent: resetting one leaves the other edits alone', (t) => {
  const w = mockWorld(t);
  const a = path.join(w.tmp, 'agent-a');
  const b = path.join(w.tmp, 'agent-b');
  assert.equal(w.run(a).code, 0);
  assert.equal(w.run(b).code, 0);
  fs.writeFileSync(path.join(a, 'file.txt'), 'edit a\n');
  fs.writeFileSync(path.join(b, 'file.txt'), 'edit b\n');
  fs.writeFileSync(path.join(b, 'new-b.txt'), 'b');
  assert.equal(w.run(a, '--reset').code, 0);
  assert.equal(fs.readFileSync(path.join(a, 'file.txt'), 'utf8'), 'one\n');
  assert.equal(fs.readFileSync(path.join(b, 'file.txt'), 'utf8'), 'edit b\n');
  assert.ok(fs.existsSync(path.join(b, 'new-b.txt')));
});

test('mock:copy leaves an existing folder that is not a git clone alone', (t) => {
  const w = mockWorld(t);
  const old = path.join(w.tmp, 'old-archive-copy');
  fs.mkdirSync(old);
  fs.writeFileSync(path.join(old, 'file.txt'), 'old copy\n');
  const r = w.run(old);
  assert.notEqual(r.code, 0);
  assert.equal(fs.readFileSync(path.join(old, 'file.txt'), 'utf8'), 'old copy\n');
  assert.ok(!fs.existsSync(path.join(old, '.git')));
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
    crop: null,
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

test('--patch prints the edits and new files of a copy; --apply on a clean copy recreates both', (t) => {
  const w = mockWorld(t);
  const clone = path.join(w.tmp, 'agent-a');
  assert.equal(w.run(clone).code, 0);
  fs.writeFileSync(path.join(clone, 'file.txt'), 'edited\n');
  fs.mkdirSync(path.join(clone, 'test/fixtures/x'), { recursive: true });
  fs.writeFileSync(path.join(clone, 'test/fixtures/x/new.json'), '{"new": true}\n');
  const patch = w.run(clone, '--patch');
  assert.equal(patch.code, 0, patch.out);
  assert.match(patch.out, /^diff --git a\/file\.txt/m);
  assert.match(patch.out, /new\.json/);
  const file = path.join(w.tmp, 'mock.patch');
  fs.writeFileSync(file, patch.out);

  assert.equal(w.run(clone, '--reset').code, 0);
  assert.equal(fs.readFileSync(path.join(clone, 'file.txt'), 'utf8'), 'one\n');
  assert.equal(fs.existsSync(path.join(clone, 'test/fixtures/x/new.json')), false);
  const applied = w.run(clone, '--apply', file);
  assert.equal(applied.code, 0, applied.out);
  assert.equal(fs.readFileSync(path.join(clone, 'file.txt'), 'utf8'), 'edited\n');
  assert.equal(
    fs.readFileSync(path.join(clone, 'test/fixtures/x/new.json'), 'utf8'),
    '{"new": true}\n',
  );
  // applying again starts from origin/main, so the same result
  assert.equal(w.run(clone, '--apply', file).code, 0);
  assert.equal(w.run(clone, '--patch').out, patch.out);
});

test('--patch refuses a binary file with a clear message', (t) => {
  const w = mockWorld(t);
  const clone = path.join(w.tmp, 'agent-a');
  assert.equal(w.run(clone).code, 0);
  fs.writeFileSync(path.join(clone, 'photo.png'), Buffer.from([0x89, 0x50, 0x00, 0x01, 0x02]));
  const patch = w.run(clone, '--patch');
  assert.notEqual(patch.code, 0);
  assert.match(patch.out, /binary/i);
  assert.match(patch.out, /photo\.png/);
});

// Dev servers this file started: stopped when the file is done, also when a test timed out and its
// own finally never ran (Bun does not run it), so a failed run leaves no server or Chrome behind.
const devServers = new Set();
afterAll(() => {
  for (const pid of devServers) {
    try {
      stopTree(pid);
    } catch {
      // already stopped
    }
  }
});

test(
  'after bun run dev touches .generated/, --patch has no .generated/ path, and --apply on a clean copy renders the same shot',
  { timeout: 240000 },
  async () => {
    const { spawn } = await import('node:child_process');
    const tmp = tempDir('mock-generated-');
    const copy = path.join(tmp, 'copy');
    // a git hook (pre-push) sets GIT_DIR etc. for its own repo: drop them, or the copy's git
    // commands would change the repo being pushed
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
    );
    execFileSync('git', ['clone', '-q', '--no-hardlinks', root, copy], { env });
    // the copy runs the code under test, committed or not
    for (const f of ['src/cli/images.mjs', '.gitignore', 'scripts/mock-copy.mjs'])
      fs.copyFileSync(path.join(root, f), path.join(copy, f));
    // the checkout's packages, linked one by one: a symlink to the whole folder would also share its
    // .vite folder, and two dev servers on one dependency cache re-optimize over each other
    fs.mkdirSync(path.join(copy, 'node_modules'));
    for (const name of fs.readdirSync(path.join(root, 'node_modules')))
      if (name !== '.vite')
        fs.symlinkSync(
          path.join(root, 'node_modules', name),
          path.join(copy, 'node_modules', name),
        );
    const git = (...a) => execFileSync('git', ['-C', copy, ...a], { encoding: 'utf8', env }).trim();
    git('add', 'src/cli/images.mjs', '.gitignore', 'scripts/mock-copy.mjs');
    git(
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'under test',
      '--no-verify',
    );
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    // --reset fetches origin: point it at the copy itself, so the code under test stays origin/main
    git('remote', 'set-url', 'origin', copy);
    git('update-ref', `refs/remotes/origin/${git('branch', '--show-current')}`, 'HEAD');
    const run = (...a) => {
      const r = spawnSync(
        process.execPath,
        [path.join(root, 'scripts/mock-copy.mjs'), copy, ...a],
        { encoding: 'utf8', env },
      );
      return { code: r.status, out: r.stdout, err: r.stderr };
    };

    // a free port, so the test never meets another test's server when files run in parallel
    const port = await new Promise((done) => {
      const probe = createServer();
      probe.listen(0, '127.0.0.1', () => {
        const { port } = probe.address();
        probe.close(() => done(port));
      });
    });
    const dev = spawn('bun', ['run', 'dev', '--', '--port', String(port)], {
      cwd: copy,
      stdio: 'ignore',
      detached: true,
      env,
    });
    devServers.add(dev.pid);
    const shotFile = (name) => path.join(tmp, name);
    const shoot = async (name) => {
      // async spawn, so the test keeps answering while the shot runs
      const r = await new Promise((done) => {
        const child = spawn(
          'bun',
          [
            'scripts/editor-shot.mjs',
            `http://localhost:${port}/404/?edit&at=page`,
            '--out',
            shotFile(name),
          ],
          { cwd: copy, env },
        );
        let stderr = '';
        child.stderr.on('data', (d) => (stderr += d));
        child.on('close', (status) => done({ status, stderr }));
      });
      assert.equal(r.status, 0, r.stderr);
      return fs.readFileSync(shotFile(name));
    };
    try {
      for (let i = 0; i < 120; i++) {
        try {
          if ((await fetch(`http://localhost:${port}/`)).ok) break;
        } catch {
          // not up yet
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      // a mockup: one visible change in the editor
      const file = path.join(copy, 'src/editor/styles/editor.scss');
      fs.appendFileSync(file, '\n.section-card__widgets { outline: 2px solid red; }\n');
      const before = await shoot('before.png');

      const patch = run('--patch');
      assert.equal(patch.code, 0, patch.err);
      assert.match(patch.out, /editor\.scss/);
      assert.doesNotMatch(patch.out, /\.generated\//);
      const patchFile = path.join(tmp, 'mock.patch');
      fs.writeFileSync(patchFile, patch.out);

      assert.equal(run('--reset').code, 0);
      const applied = run('--apply', patchFile);
      assert.equal(applied.code, 0, applied.err);
      assert.deepEqual(await shoot('after.png'), before, 'the same shot after --apply');
    } finally {
      try {
        stopTree(dev.pid);
      } catch {
        // already stopped
      }
    }
  },
);

test(
  'with the dev server running, --apply and --reset write a watched .svelte and .js file in place, so the served code follows without a restart',
  { timeout: 90000 },
  async () => {
    const { spawn } = await import('node:child_process');
    const tmp = tempDir('mock-inplace-');
    const copy = path.join(tmp, 'copy');
    // a git hook (pre-push) sets GIT_DIR etc. for its own repo: drop them, or the copy's git
    // commands would change the repo being pushed
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')),
    );
    execFileSync('git', ['clone', '-q', '--no-hardlinks', root, copy], { env });
    // the copy runs the code under test, committed or not
    for (const f of ['src/cli/images.mjs', '.gitignore', 'scripts/mock-copy.mjs'])
      fs.copyFileSync(path.join(root, f), path.join(copy, f));
    // the checkout's packages, linked one by one: a symlink to the whole folder would also share its
    // .vite folder, and two dev servers on one dependency cache re-optimize over each other
    fs.mkdirSync(path.join(copy, 'node_modules'));
    for (const name of fs.readdirSync(path.join(root, 'node_modules')))
      if (name !== '.vite')
        fs.symlinkSync(
          path.join(root, 'node_modules', name),
          path.join(copy, 'node_modules', name),
        );
    const git = (...a) => execFileSync('git', ['-C', copy, ...a], { encoding: 'utf8', env }).trim();
    git('add', 'src/cli/images.mjs', '.gitignore', 'scripts/mock-copy.mjs');
    git(
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'under test',
      '--no-verify',
    );
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('remote', 'set-url', 'origin', copy);
    git('update-ref', `refs/remotes/origin/${git('branch', '--show-current')}`, 'HEAD');
    const run = (...a) => {
      const r = spawnSync(
        process.execPath,
        [path.join(root, 'scripts/mock-copy.mjs'), copy, ...a],
        { encoding: 'utf8', env },
      );
      return { code: r.status, out: r.stdout, err: r.stderr };
    };

    const own = `/@fs${fs.realpathSync(copy)}/`;
    const files = {
      svelte: 'src/editor/svelte/sections/SectionCard.svelte',
      js: 'src/render/layout/grid.js',
    };
    const served = async (port, f) =>
      (await fetch(`http://localhost:${port}/@fs${fs.realpathSync(path.join(copy, f))}`)).text();
    const ino = (f) => fs.statSync(path.join(copy, f)).ino;
    const stop = (dev) => {
      if (!dev?.pid) return;
      try {
        stopTree(dev.pid);
      } catch {
        // already stopped
      }
    };

    // an explicit free port (strictPort: the server exits if the port was taken meanwhile, and the
    // next free port is tried); ready once that port answers with this copy's own editor
    let dev;
    let port;
    for (let attempt = 0; attempt < 5 && !port; attempt++) {
      const tried = await new Promise((done) => {
        const probe = createServer();
        probe.listen(0, '127.0.0.1', () => {
          const { port } = probe.address();
          probe.close(() => done(port));
        });
      });
      const started = spawn('bun', ['run', 'dev', '--', '--port', String(tried)], {
        cwd: copy,
        stdio: 'ignore',
        detached: true,
        env,
      });
      devServers.add(started.pid);
      let exited = false;
      started.on('exit', () => (exited = true));
      for (let i = 0; i < 240 && !exited; i++) {
        try {
          const html = await (await fetch(`http://localhost:${tried}/404/?edit&at=page`)).text();
          if (html.includes(own)) {
            dev = started;
            port = tried;
            break;
          }
        } catch {
          // not up yet
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      if (!port) stop(started);
    }
    assert.ok(port, 'the dev server started on a free port and serves this copy');

    try {
      // load both, so the server watches them
      for (const f of Object.values(files)) await served(port, f);

      // a mockup: a class added in the .svelte file, a marker in the .js file
      const svelte = path.join(copy, files.svelte);
      const original = fs.readFileSync(svelte, 'utf8');
      const edited = original.replace(
        'class="section-card__widgets',
        'class="section-card__widgets mockInplaceMark',
      );
      assert.notEqual(edited, original, 'the .svelte file has the class to edit');
      fs.writeFileSync(svelte, edited);
      fs.appendFileSync(path.join(copy, files.js), '\nexport const MOCK_INPLACE = true;\n');
      const patch = run('--patch');
      assert.equal(patch.code, 0, patch.err);
      const patchFile = path.join(tmp, 'mock.patch');
      fs.writeFileSync(patchFile, patch.out);
      assert.equal(run('--reset').code, 0);
      const before = { svelte: ino(files.svelte), js: ino(files.js) };

      // the redo: --apply while the server keeps running
      const applied = run('--apply', patchFile);
      assert.equal(applied.code, 0, applied.err);
      assert.deepEqual(
        { svelte: ino(files.svelte), js: ino(files.js) },
        before,
        'same files, written in place',
      );
      await new Promise((r) => setTimeout(r, 500));
      assert.match(
        await served(port, files.svelte),
        /mockInplaceMark/,
        'the served .svelte shows the patch',
      );
      assert.match(await served(port, files.js), /MOCK_INPLACE/, 'the served .js shows the patch');

      // --reset takes the mockup away again, in place too
      assert.equal(run('--reset').code, 0);
      assert.deepEqual(
        { svelte: ino(files.svelte), js: ino(files.js) },
        before,
        'same files after --reset',
      );
      await new Promise((r) => setTimeout(r, 500));
      assert.doesNotMatch(
        await served(port, files.svelte),
        /mockInplaceMark/,
        'the served .svelte is back to origin/main',
      );
      assert.doesNotMatch(
        await served(port, files.js),
        /MOCK_INPLACE/,
        'the served .js is back to origin/main',
      );
    } finally {
      stop(dev);
    }
  },
);

test('mock:copy --shots fills <port> and the <out> prefix in a shots.txt with two shots, so each shot gets its own file, and stops at a failing line', () => {
  const tmp = tempDir('mock-shots-');
  const shots = path.join(tmp, 'shots.txt');
  const prefix = path.join(tmp, 'redo');
  const run = (...a) =>
    spawnSync(process.execPath, [path.join(root, 'scripts/mock-copy.mjs'), tmp, ...a], {
      encoding: 'utf8',
    });

  fs.writeFileSync(
    shots,
    'printf "closed <port>" > <out>-closed.txt\nprintf "open <port>" > <out>-open.txt\n',
  );
  const ok = run('--shots', shots, '--port', '5301', '--out', prefix);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(fs.readFileSync(`${prefix}-closed.txt`, 'utf8'), 'closed 5301');
  assert.equal(fs.readFileSync(`${prefix}-open.txt`, 'utf8'), 'open 5301');

  const again = path.join(tmp, 'again');
  fs.writeFileSync(shots, 'printf x > <out>-closed.txt\nfalse\nprintf y > <out>-open.txt\n');
  const failed = run('--shots', shots, '--port', '5301', '--out', again);
  assert.notEqual(failed.status, 0, 'a failing line fails --shots');
  assert.equal(fs.existsSync(`${again}-closed.txt`), true);
  assert.equal(fs.existsSync(`${again}-open.txt`), false, 'lines after the failure do not run');
});

test(
  'mock:copy --shots --port auto uses the port of the dev server running in the copy, and runs with the printed port',
  { timeout: 60000 },
  async () => {
    const { spawn } = await import('node:child_process');
    const tmp = tempDir('mock-shots-auto-');
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));
    const dev = spawn(
      'bun',
      [path.join(root, 'bin/ewcms.mjs'), 'dev', '--root', 'test/fixtures/site-b', '--port', 'auto'],
      { cwd: tmp, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, NO_COLOR: '1' } }, // #115
    );
    devServers.add(dev.pid);
    let out = '';
    dev.stdout.on('data', (d) => (out += d));
    dev.stderr.on('data', (d) => (out += d));
    try {
      let port;
      for (let i = 0; i < 200 && !port; i++) {
        port = portFromOutput(out);
        if (!port) await new Promise((r) => setTimeout(r, 250));
      }
      assert.ok(port, `the dev server printed its URL:\n${out}`);
      const shots = path.join(tmp, 'shots.txt');
      fs.writeFileSync(shots, 'printf "<port>" > <out>.txt\n');
      const run = (...a) =>
        spawnSync(process.execPath, [path.join(root, 'scripts/mock-copy.mjs'), tmp, '--shots', shots, ...a], {
          encoding: 'utf8',
        });
      const auto = run('--port', 'auto', '--out', path.join(tmp, 'auto'));
      assert.equal(auto.status, 0, auto.stderr);
      assert.equal(fs.readFileSync(path.join(tmp, 'auto.txt'), 'utf8'), port, 'auto: the port the server printed');
      const printed = run('--port', port, '--out', path.join(tmp, 'printed'));
      assert.equal(printed.status, 0, printed.stderr);
      assert.equal(fs.readFileSync(path.join(tmp, 'printed.txt'), 'utf8'), port);
    } finally {
      try {
        stopTree(dev.pid);
      } catch {
        // already stopped
      }
      // SIGTERM returns before the server has stopped listening, and `bun` is a shell wrapper whose
      // exit does not mean its bun.exe child (the one listening on 5300) is gone: wait for the group
      const alive = () => {
        try {
          process.kill(process.platform === 'win32' ? dev.pid : -dev.pid, 0);
          return true;
        } catch {
          return false;
        }
      };
      for (let i = 0; i < 300 && alive(); i++) await new Promise((r) => setTimeout(r, 100));
    }
  },
);

test(
  'ewcms dev --port auto with 5300 taken serves on a later free port and prints that URL',
  { timeout: 60000 },
  async () => {
    const { spawn } = await import('node:child_process');
    const net = await import('node:net');
    // hold 5300 ourselves; if another server is still stopping on it, wait until it is free
    let holder;
    for (let i = 0; i < 200 && !holder; i++) {
      const candidate = net.createServer();
      const bound = await new Promise((done) => {
        candidate.once('error', () => done(false));
        candidate.listen(5300, () => done(true));
      });
      if (bound) holder = candidate;
      else await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(holder, 'the test holds 5300');
    const dev = spawn(
      'bun',
      ['bin/ewcms.mjs', 'dev', '--root', 'test/fixtures/site-b', '--port', 'auto'],
      {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, NO_COLOR: '1' }, // #115: no colour codes around the URL
      },
    );
    devServers.add(dev.pid);
    let out = '';
    dev.stdout.on('data', (d) => (out += d));
    dev.stderr.on('data', (d) => (out += d));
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
      try {
        stopTree(dev.pid);
      } catch {
        // already stopped
      }
      holder.close();
    }
  },
);

test(
  'mock:copy --shots warms the server in a browser: before the first line, the editor page and its scripts are loaded, not only the HTML',
  { timeout: 60000 },
  async () => {
    const http = await import('node:http');
    const tmp = tempDir('mock-shots-warm-');
    const log = path.join(tmp, 'requests.txt');
    fs.writeFileSync(log, '');
    const server = http.createServer((req, res) => {
      fs.appendFileSync(log, `${req.url} `);
      if (req.url.startsWith('/warm.js')) {
        res.setHeader('content-type', 'text/javascript');
        res.end('document.getElementById("editor").dataset.ready = "ok";');
      } else {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><div id="editor"></div><script src="/warm.js"></script>');
      }
    });
    await new Promise((done) => server.listen(0, 'localhost', done));
    try {
      const shots = path.join(tmp, 'shots.txt');
      // the first line saves the requests the server has had so far
      fs.writeFileSync(shots, `cp ${log} <out>.txt\n`);
      // async, not spawnSync: this process serves the page, so it must keep answering while --shots runs
      const { spawn } = await import('node:child_process');
      const child = spawn(process.execPath, [
        path.join(root, 'scripts/mock-copy.mjs'), tmp, '--shots', shots, '--port', String(server.address().port), '--out', path.join(tmp, 'warm'),
      ]);
      let stderr = '';
      child.stderr.on('data', (d) => (stderr += d));
      const r = { status: await new Promise((done) => child.on('exit', done)), stderr };
      assert.equal(r.status, 0, r.stderr);
      const before = fs.readFileSync(path.join(tmp, 'warm.txt'), 'utf8');
      assert.match(before, /\/warm\.js/, `the warm-up loaded the page's scripts before the first line; requests: ${before}`);
    } finally {
      server.close();
    }
  },
);
