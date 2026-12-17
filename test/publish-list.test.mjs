import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultMessage,
  formatBytes,
  groupFiles,
  groupOfName,
} from '../src/editor/lib/publish-list.js';

test('publish list: files grouped in status order, empty groups left out', () => {
  const files = [
    { path: 'content/en/pages/pag-home.json', name: 'pages/pag-home.json', group: 'content' },
    { path: 'theme/tokens.scss', group: 'theme' },
    { path: 'media/a.jpg', group: 'media' },
    { path: 'functions/api.js', group: 'other' },
    // an unsaved-only file from the editor: grouped by its name
    { path: 'content/templates/tpl-x.json', name: 'templates/tpl-x.json' },
  ];
  assert.deepEqual(
    groupFiles(files).map((g) => `${g.label} ${g.files.length}`),
    ['Content 1', 'Templates 1', 'Theme 1', 'Media 1', 'Other files 1'],
  );
  assert.equal(groupOfName('sources/people.json'), 'sources');
  assert.equal(groupOfName('pages/pag-apage.json'), 'content');
});

test('publish list: sizes and the default commit message', () => {
  assert.equal(formatBytes(812), '812 B');
  assert.equal(formatBytes(4300), '4.2 KB');
  assert.equal(formatBytes(3_250_000), '3.1 MB');
  // content only: as before
  assert.equal(
    defaultMessage(['pages/pag-about.json', 'site.json']),
    'Content: update pag-about, site (visual editor)',
  );
  assert.equal(defaultMessage([]), '');
  const others = [{ group: 'media' }, { group: 'media' }, { group: 'theme' }];
  assert.equal(
    defaultMessage(['a.json', 'b.json', 'c.json'], others),
    'Update 3 content files, 2 images, 1 theme file (visual editor)',
  );
  assert.equal(defaultMessage([], [{ group: 'other' }]), 'Update 1 other file (visual editor)');
});

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { useTestEnv } from '../scripts/test-layout.mjs';
import { blockedReason, publish, status } from '../src/editor/server/site-git.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

// #148: publish refuses common secret files, and commits only the files it listed and checked.
useTestEnv();

const SECRET_MSG = 'looks like a secret (keys, passwords): add it to .gitignore or remove it';

test('blockedReason: common secret files are refused with the secret message, .env.example passes', () => {
  const secrets = [
    '.npmrc',
    '.netrc',
    '.pypirc',
    'prod.env',
    'config/credentials.json',
    'credentials-prod.json',
    'service-account.json',
    'service-account-key.json',
    'secrets.yaml',
    'secrets.json',
    'app.keystore',
    'release.jks',
    'cert.pfx',
    '.git-credentials',
    '.htpasswd',
    // case-insensitive, as the older names are
    '.NPMRC',
    'Secrets.YAML',
    // the older names still refused
    '.env',
    '.env.production',
    'keys/site.pem',
  ];
  for (const p of secrets) assert.equal(blockedReason({ path: p, size: 1 }), SECRET_MSG, p);
  for (const p of ['.env.example', 'config/.env.example', 'environment.md', 'secretary.json', 'readme.md'])
    assert.equal(blockedReason({ path: p, size: 1 }), '', p);
});

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const write = (root, file, text = '{}\n') => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};

function siteRepo() {
  const dir = tempDir('publish-list-');
  const origin = path.join(dir, 'origin.git');
  const repo = path.join(dir, 'repo');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'init', '-q', '-b', 'main', repo);
  write(repo, 'content/en/pages/pag-home.json', '{ "title": "Home" }\n');
  write(repo, 'content/en/footer.json', '{ "version": 1, "sections": [] }\n');
  write(repo, 'theme/tokens.scss', '$accent: red;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'init');
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  return { dir, repo, origin };
}

test('publish: a file created after the checked list was taken is not in the commit', async () => {
  const { dir, repo, origin } = siteRepo();
  write(repo, 'theme/tokens.scss', '$accent: blue;\n');
  fs.rmSync(path.join(repo, 'content/en/pages/pag-home.json'));
  write(repo, 'notes.txt', 'hello\n');
  const listed = (await status(repo)).files.map((f) => f.path).sort();
  assert.deepEqual(listed, ['content/en/pages/pag-home.json', 'notes.txt', 'theme/tokens.scss']);

  // A git wrapper on PATH writes a new file the moment publish runs `git add`, i.e. after its status list.
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const late = path.join(repo, 'late-file.txt');
  const marker = path.join(dir, 'late-written');
  fs.writeFileSync(
    path.join(bin, 'git'),
    [
      '#!/bin/sh',
      'for a in "$@"; do',
      '  if [ "$a" = add ] && [ ! -e "' + marker + '" ]; then',
      "    printf 'late\\n' > '" + late + "'",
      "    : > '" + marker + "'",
      '  fi',
      'done',
      'exec "' + realGit + '" "$@"',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  const savedPath = process.env.PATH;
  let r;
  try {
    process.env.PATH = bin + path.delimiter + savedPath;
    r = await publish(repo, 'Checked files');
  } finally {
    process.env.PATH = savedPath;
  }
  assert.ok(fs.existsSync(marker), 'the wrapper saw git add');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const committed = git(repo, 'show', '--name-status', '--format=', 'HEAD').split('\n').sort();
  assert.deepEqual(committed, ['A\tnotes.txt', 'D\tcontent/en/pages/pag-home.json', 'M\ttheme/tokens.scss']);
  assert.deepEqual(
    git(origin, 'show', '--name-only', '--format=', 'main').split('\n').sort(),
    ['content/en/pages/pag-home.json', 'notes.txt', 'theme/tokens.scss'],
  );
  assert.equal(git(repo, 'status', '--porcelain'), '?? late-file.txt');
});

// #152: publish refuses content that fails `ewcms check`, before anything is staged or committed.
const page = (id, extra = {}) =>
  JSON.stringify({ version: 1, kind: 'page', id, sections: [], ...extra }) + '\n';

function contentRepo() {
  const dir = tempDir('publish-check-');
  const origin = path.join(dir, 'origin.git');
  const repo = path.join(dir, 'repo');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'init', '-q', '-b', 'main', repo);
  write(repo, 'content/en/footer.json', '{ "version": 1, "sections": [] }\n');
  write(repo, 'content/en/pages/pag-home.json', page('pag-home'));
  write(repo, 'content/en/pages/pag-about.json', page('pag-about'));
  write(repo, 'content/en/pages/pag-nfnd.json', page('pag-nfnd'));
  write(
    repo,
    'content/routes.json',
    '{ "version": 1, "routes": { "/": "pag-home", "/about/": "pag-about", "/404/": "pag-nfnd" }, "redirects": [] }\n',
  );
  write(repo, 'theme/tokens.scss', '$accent: red;\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-qm', 'init');
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', '-u', 'origin', 'main');
  return { repo, origin, head: git(origin, 'rev-parse', 'main') };
}

const unchanged = (repo, origin, head) => {
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head, 'nothing committed');
  assert.equal(git(repo, 'diff', '--cached', '--name-only'), '', 'nothing staged');
  assert.equal(git(origin, 'rev-parse', 'main'), head, 'remote unchanged');
};

test('publish: an unparsable page is refused, naming the file; nothing committed or pushed', async () => {
  const { repo, origin, head } = contentRepo();
  write(repo, 'content/en/pages/pag-about.json', '{ "version": 1, "sections": [,,');
  write(repo, 'theme/tokens.scss', '$accent: blue;\n');
  const r = await publish(repo, 'Broken page');
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.match(r.body.error, /^Not published: /);
  assert.match(r.body.error, /content\/en\/pages\/pag-about\.json: invalid JSON/);
  unchanged(repo, origin, head);
});

test('publish: a content problem is refused with the check message', async () => {
  const { repo, origin, head } = contentRepo();
  write(
    repo,
    'content/en/pages/pag-about.json',
    JSON.stringify({
      version: 1,
      kind: 'page',
      id: 'pag-about',
      sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'text', body: [], colour: 'red' }] }],
    }),
  );
  const r = await publish(repo, 'Unknown key');
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.match(r.body.error, /^Not published: /);
  assert.match(r.body.error, /content\/en\/pages\/pag-about\.json: .*"colour" is not a Text setting/);
  unchanged(repo, origin, head);
});

test('publish: clean content publishes, and only the changed files are committed', async () => {
  const { repo, origin, head } = contentRepo();
  write(repo, 'content/en/pages/pag-about.json', page('pag-about', { curtainText: 'About us' }));
  write(repo, 'theme/tokens.scss', '$accent: blue;\n');
  const r = await publish(repo, 'Clean');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.notEqual(git(origin, 'rev-parse', 'main'), head);
  assert.deepEqual(git(origin, 'show', '--name-only', '--format=', 'main').split('\n').sort(), [
    'content/en/pages/pag-about.json',
    'theme/tokens.scss',
  ]);
  assert.match(git(origin, 'show', 'main:content/en/pages/pag-about.json'), /About us/);
});
