// No storage paths in the editor's visible text (Eeliya, Dec 8 2026): no "content/" or "media/"
// in labels, titles, hints, tooltips or toasts. A file is named by editorName() / imageName()
// (src/editor/lib/editor-name.js). Publish is the one place a repo path stays: its list is what
// git commits. Comments (for developers) are not checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// from this file's location, not the folder the tests run from
const repo = fileURLToPath(new URL('..', import.meta.url));
import {
  editorName,
  editorNames,
  imageName,
  imageNameParts,
  editorWhere,
  itemCount,
} from '../src/editor/lib/editor-name.js';

// file → why a storage path is allowed in its visible text
const ALLOW = {
  'src/editor/svelte/dialogs/PubFiles.svelte': 'Publish: the repo paths of the files in the commit',
  'src/editor/lib/editor-name.js': 'the naming helper itself (its doc comment and key parsing)',
  'src/editor/server/editor-server.mjs': 'a server console log line, not shown in the editor',
};

function filesIn(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesIn(p));
    else if (/\.(svelte|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

/** Drop HTML, block and line comments (line comments not inside a string or a URL). */
function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const PATH = /(?<![\w@./-])(content|media)\//;
// a source is not a "file" and not a "list" (that is the List widget) for the user
// ...nor a "list" (that is the List widget)
const FILE_TALK =
  /\bsource files?\b|\bone file each\b|\bback to files\b|\bsource explorer\b|\bno lists yet\b|\bback to list\b/i;

test('no storage paths in visible editor text (Publish allowlisted)', () => {
  const bad = [];
  for (const file of filesIn(join(repo, 'src/editor'))) {
    const rel = relative(repo, file).split('\\').join('/');
    if (ALLOW[rel]) continue;
    const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      if (PATH.test(line)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, [], `storage paths in visible editor text:\n${bad.join('\n')}`);
});

const FILES = {
  'routes.json': { version: 1, routes: { '/': 'pag-home', '/about/': 'pag-about' } },
  'sources/people.json': { version: 1, items: [{ id: 'a' }, { id: 'b' }] },
  'sources/people.schema.json': { label: 'People' },
  'sources/places.json': { version: 1, items: [] },
  'pages/pag-home.json': {},
  'pages/pag-about.json': { meta: { title: 'About us' } },
  'templates/tpl-abcd.json': { name: 'Album card' },
  'site.json': {},
};

test('editorName: sources, pages, templates, shared files', () => {
  assert.equal(editorName('sources/people.json', FILES), 'People');
  assert.equal(editorName('people', FILES), 'People');
  assert.equal(editorName('sources/places.json', FILES), 'Places');
  assert.equal(editorName('sources/people.schema.json', FILES), 'People schema');
  assert.equal(editorName('pages/pag-home.json', FILES), 'Home');
  assert.equal(editorName('pages/pag-about.json', FILES), 'About us');
  assert.equal(editorName('templates/tpl-abcd.json', FILES), 'Album card');
  assert.equal(editorName('site.json', FILES), 'Site settings');
  assert.equal(editorNames(['pages/pag-home.json', 'sources/people.json'], FILES), 'Home, People');
});

test('imageName: file name, folder only when the file name repeats', () => {
  const keys = [
    'about/x100v.jpg',
    'people/daan-okafor/01.jpg',
    'people/noor-vermeer/01.jpg',
    'projects/arduino.jpg',
  ];
  assert.equal(imageName('about/x100v.jpg', keys), 'x100v.jpg');
  assert.equal(imageName('projects/arduino.jpg', keys), 'arduino.jpg');
  assert.equal(imageName('people/daan-okafor/01.jpg', keys), 'daan-okafor/01.jpg');
  assert.equal(imageName('people/noor-vermeer/01.jpg', keys), 'noor-vermeer/01.jpg');
  // split where a narrow tile may cut it: the folders in front, then the file name
  assert.deepEqual(imageNameParts('about/x100v.jpg', keys), { prefix: '', base: 'x100v.jpg' });
  assert.deepEqual(imageNameParts('people/daan-okafor/01.jpg', keys), {
    prefix: 'daan-okafor/',
    base: '01.jpg',
  });
});

test('itemCount', () => {
  assert.equal(itemCount(1), '1 item');
  assert.equal(itemCount(4), '4 items');
});

test('no file talk about sources in visible editor text', () => {
  const bad = [];
  for (const file of filesIn(join(repo, 'src/editor'))) {
    const rel = relative(repo, file).split('\\').join('/');
    const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      if (FILE_TALK.test(line)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, [], `file talk about sources in visible editor text:\n${bad.join('\n')}`);
});

// a content JSON pointer shown as text: "sections / #1 / widgets / #1 / src"
const POINTER_TALK = /\b(sections|widgets|header) \/ #/;

test('no raw content pointers ("sections / #", "widgets / #", "header / #") in visible editor text', () => {
  const bad = [];
  for (const file of filesIn(join(repo, 'src/editor'))) {
    const rel = relative(repo, file).split('\\').join('/');
    const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      if (POINTER_TALK.test(line)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, [], `raw content pointers in visible editor text:\n${bad.join('\n')}`);
});

const WHERE_FILES = {
  'routes.json': { version: 1, routes: { '/': 'pag-home', '/about/': 'pag-about' } },
  'pages/pag-about.json': {
    title: 'About',
    sections: [{ widgets: [{ id: 'wdg-a', type: 'image', src: 'about/x.jpg' }] }],
  },
  'pages/pag-home.json': {
    sections: [
      {
        widgets: [
          { id: 'wdg-h', type: 'hero', images: [{ src: 'a.jpg' }, { src: 'b.jpg' }, { src: 'c.jpg' }] },
        ],
      },
    ],
  },
  'sources/people.json': { version: 1, items: [{ id: 'itm-a', title: 'Noor Vermeer' }] },
  'sources/people.schema.json': {
    label: 'People',
    title: 'title',
    properties: [{ key: 'cover', label: 'Cover photo', type: 'image' }],
  },
};

test('editorWhere: where a value is, in editor terms', () => {
  const w = (f, p) => editorWhere(f, p, WHERE_FILES);
  assert.equal(w('pages/pag-about.json', '/sections/0/widgets/0/src'), 'About › Section 1 › Image');
  assert.equal(
    w('pages/pag-home.json', '/sections/0/widgets/0/images/2/src'),
    'Home › Section 1 › Hero › Image 3',
  );
  assert.equal(w('sources/people.json', '/items/0/cover'), 'People › Noor Vermeer › Cover photo');
  assert.equal(w('site.json', '/socialImage'), 'Site settings › Social image');
});

test('editorWhere: a header menu item is the header menu, "Header › Menu"', () => {
  assert.equal(editorWhere('header.json', '/header/2/label', {}), 'Header › Menu');
  assert.equal(editorWhere('header.json', '/header/1/children/0/label', {}), 'Header › Menu');
});
