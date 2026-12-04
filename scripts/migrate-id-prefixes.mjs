/**
 * Migration (#19, and the other breaking content changes since eeliyarasta's pin 51d98ea):
 * rewrite a site's stored content to the current prefixes and names.
 *
 *   node node_modules/ewcms/scripts/migrate-id-prefixes.mjs [--root <site>] [--write] [--exclude <path>]
 *
 * Without --write it only lists what it would change (a dry run). It edits the JSON text in
 * place and does not reprint it, so compact objects stay as they are. A file that is not valid
 * JSON is refused. A rename is refused when the new file name already exists.
 * --exclude <path> (repeatable, relative to the site root) leaves that file untouched, including
 * a template file rename.
 *
 * Ids (stored ids and references: "to", config.template, main, { "page" }, { "item": { "id" } },
 * roleColors.<theme>.templates.<id>, basedOn):
 *   pg- → pag-, s- → sec-, w- → wdg-, t- → tpl-, p- → itm-
 * Template files content/templates/t-….json → tpl-….json.
 * Footer: drop "kind": "part".
 * Image, not photo: widget type, photos.json → images.json and its "photos" key, schema
 *   property types and keys, hero/backdrop "photos", preset:photo, ogPhoto, photo-reveal,
 *   hero.photos, place.card.photo, list style photoRatio / photoFit / photoPlacement,
 *   carousel thumbnails "photos", template role "photo" / "photos".
 * Clock: remove site.json "timezone" and strings.json header "clock".
 * Also, when present: section "height": "fit" → "auto", backdrop "transition" → "effect",
 *   customCode "head" → "headEnd", the pre-rename Role colors keys in theme.json.
 * Theme: theme/*.scss --item-photo-ratio / --item-photo-fit → --item-image-ratio / --item-image-fit.
 *
 * Source link texts are a separate script: node node_modules/ewcms/scripts/wrap-source-links.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadSiteConfig } from '../src/cli/site-config.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const at = args.indexOf('--root');
const root = path.resolve(at >= 0 ? args[at + 1] : process.cwd());
const excludes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--exclude' && args[i + 1]) excludes.push(args[++i].split(path.sep).join('/'));
}

const { contentRootDir } = loadSiteConfig(root);
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const excluded = (f) => {
  const r = rel(f);
  return excludes.some((e) => r === e || r.endsWith('/' + e) || path.basename(r) === e);
};

const NEW_PREFIX = { pg: 'pag', s: 'sec', w: 'wdg', t: 'tpl', p: 'itm' };
const rewriteId = (s) => {
  const m = /^(pg|s|w|t|p)-([a-z0-9]{4,12})$/.exec(s);
  return m ? `${NEW_PREFIX[m[1]]}-${m[2]}` : s;
};

/** Exact JSON string tokens (keys and values) renamed. Longer names first is unnecessary: the match is the whole string. */
const TOKEN_MAP = new Map([
  ['photo', 'image'],
  ['photos', 'images'],
  ['ogPhoto', 'ogImage'],
  ['preset:photo', 'preset:image'],
  ['photo-reveal', 'image-reveal'],
  ['hero.photos', 'hero.images'],
  ['place.card.photo', 'place.card.image'],
  ['photoRatio', 'imageRatio'],
  ['photoFit', 'imageFit'],
  ['photoPlacement', 'imagePlacement'],
  ['color' + 'Themes', 'roleColors'],
  ['color' + 'Theme', 'roleColorsName'],
]);

const QUOTED = /"(?:\\.|[^"\\])*"/g;

function rewriteQuoted(text, notes) {
  return text.replace(QUOTED, (lit) => {
    let raw;
    try {
      raw = JSON.parse(lit);
    } catch {
      return lit;
    }
    if (typeof raw !== 'string') return lit;
    let next = rewriteId(raw);
    if (next !== raw) notes.push(`id ${raw} → ${next}`);
    else if (TOKEN_MAP.has(raw)) {
      next = TOKEN_MAP.get(raw);
      notes.push(`${raw} → ${next}`);
    }
    return next === raw ? lit : JSON.stringify(next);
  });
}

/** Remove whole lines that are one gone key, and drop a trailing comma on the previous property when the removed one was last. */
function removeGoneLines(text, patterns, notes) {
  const lines = text.split('\n');
  const drop = lines.map((line) => patterns.some((re) => re.test(line)));
  if (!drop.some(Boolean)) return text;
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    if (!drop[i]) {
      kept.push(lines[i]);
      continue;
    }
    notes.push(`remove ${lines[i].trim()}`);
    let next = i + 1;
    while (next < lines.length && drop[next]) next++;
    const nextLine = next < lines.length ? lines[next] : '';
    if (/^\s*[}\]]/.test(nextLine) && kept.length) {
      kept[kept.length - 1] = kept[kept.length - 1].replace(/,(\s*)$/, '$1');
    }
  }
  return kept.join('\n');
}

function renameBackdropTransition(text, notes) {
  const key = '"backdrop"';
  let from = 0;
  let out = '';
  while (true) {
    const i = text.indexOf(key, from);
    if (i < 0) {
      out += text.slice(from);
      break;
    }
    const brace = text.indexOf('{', i + key.length);
    if (brace < 0) {
      out += text.slice(from);
      break;
    }
    let depth = 0;
    let end = brace;
    for (; end < text.length; end++) {
      if (text[end] === '{') depth++;
      else if (text[end] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    const block = text.slice(brace, end + 1);
    const replaced = block.replace(/"transition"(\s*:)/g, (_, sp) => {
      notes.push('backdrop "transition" → "effect"');
      return `"effect"${sp}`;
    });
    out += text.slice(from, brace) + replaced;
    from = end + 1;
  }
  return out;
}

function renameCustomCodeHead(text, notes) {
  const key = '"customCode"';
  let from = 0;
  let out = '';
  while (true) {
    const i = text.indexOf(key, from);
    if (i < 0) {
      out += text.slice(from);
      break;
    }
    const brace = text.indexOf('{', i + key.length);
    if (brace < 0) {
      out += text.slice(from);
      break;
    }
    let depth = 0;
    let end = brace;
    for (; end < text.length; end++) {
      if (text[end] === '{') depth++;
      else if (text[end] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    const block = text.slice(brace, end + 1);
    const replaced = block.replace(/"head"(\s*:)/g, (all, sp) => {
      notes.push('customCode "head" → "headEnd"');
      return `"headEnd"${sp}`;
    });
    out += text.slice(from, brace) + replaced;
    from = end + 1;
  }
  return out;
}

function migrateText(text, file) {
  const notes = [];
  let out = rewriteQuoted(text, notes);
  const base = path.basename(file);
  const gone = [];
  if (base === 'footer.json') gone.push(/^\s*"kind"\s*:\s*"part"\s*,?\s*$/);
  if (base === 'site.json') gone.push(/^\s*"timezone"\s*:/);
  if (base === 'strings.json') gone.push(/^\s*"clock"\s*:/);
  gone.push(/^\s*"sectionSpace(?:Phone)?"\s*:/);
  out = removeGoneLines(out, gone, notes);
  out = out.replace(/"height"(\s*:\s*)"fit"/g, (_, sp) => {
    notes.push('height "fit" → "auto"');
    return `"height"${sp}"auto"`;
  });
  out = renameBackdropTransition(out, notes);
  out = renameCustomCodeHead(out, notes);
  return { text: out, notes };
}

function walkJson(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkJson(p, acc);
    else if (name.endsWith('.json')) acc.push(p);
  }
  return acc;
}

let changed = 0;
let refused = 0;
const renames = [];

for (const file of walkJson(contentRootDir)) {
  if (excluded(file)) {
    console.log(`${rel(file)}: excluded`);
    continue;
  }
  const text = fs.readFileSync(file, 'utf8');
  try {
    JSON.parse(text);
  } catch (err) {
    console.log(`${rel(file)}: refused, not valid JSON (${err.message})`);
    refused++;
    continue;
  }
  const { text: next, notes } = migrateText(text, file);
  if (next !== text) {
    console.log(`${rel(file)}: ${notes.length} change${notes.length === 1 ? '' : 's'}`);
    for (const n of notes) console.log(`  ${n}`);
    changed += notes.length;
    if (write) fs.writeFileSync(file, next);
  }

  const base = path.basename(file);
  const dir = path.dirname(file);
  if (base === 'photos.json') {
    const dest = path.join(dir, 'images.json');
    renames.push([file, dest]);
  }
  const tm = /^t-([a-z0-9]{4,12})\.json$/.exec(base);
  if (tm && path.basename(dir) === 'templates') {
    renames.push([file, path.join(dir, `tpl-${tm[1]}.json`)]);
  }
}

for (const [from, to] of renames) {
  if (excluded(from) || excluded(to)) {
    console.log(`${rel(from)}: excluded, not renamed`);
    continue;
  }
  if (fs.existsSync(to)) {
    console.log(`${rel(from)}: refused, ${rel(to)} already exists`);
    refused++;
    continue;
  }
  console.log(`rename ${rel(from)} → ${rel(to)}`);
  changed++;
  if (write) fs.renameSync(from, to);
}

// theme/*.scss: the list item tokens were renamed with the photo → image rename.
const THEME_TOKEN_MAP = [
  ['--item-photo-ratio', '--item-image-ratio'],
  ['--item-photo-fit', '--item-image-fit'],
];
const themeDir = path.join(root, 'theme');
if (fs.existsSync(themeDir)) {
  for (const name of fs.readdirSync(themeDir)) {
    if (!name.endsWith('.scss')) continue;
    const file = path.join(themeDir, name);
    if (excluded(file)) {
      console.log(`${rel(file)}: excluded`);
      continue;
    }
    let text = fs.readFileSync(file, 'utf8');
    const notes = [];
    for (const [from, to] of THEME_TOKEN_MAP) {
      if (!text.includes(from)) continue;
      const n = text.split(from).length - 1;
      text = text.split(from).join(to);
      notes.push(`${from} → ${to}${n > 1 ? ` (${n})` : ''}`);
    }
    if (notes.length) {
      console.log(`${rel(file)}: ${notes.length} change${notes.length === 1 ? '' : 's'}`);
      for (const note of notes) console.log(`  ${note}`);
      changed += notes.length;
      if (write) fs.writeFileSync(file, text);
    }
  }
}

console.log(
  `${changed} change${changed === 1 ? '' : 's'} ${write ? 'written' : 'to write (a dry run: add --write)'}${refused ? `, ${refused} refused` : ''}`,
);
console.log(
  'Source link texts are separate: node node_modules/ewcms/scripts/wrap-source-links.mjs [--root <site>] [--write]',
);
