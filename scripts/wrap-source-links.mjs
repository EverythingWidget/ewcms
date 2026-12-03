/**
 * Migration (#5): a source's "link" property stores a link object now, { "href": "…" }, not
 * a text. This wraps the texts a site still has; '' (no link) and links already objects stay.
 *
 *   node node_modules/ewcms/scripts/wrap-source-links.mjs [--root <site>] [--write]
 *
 * Without --write it only lists what it would change (a dry run). It reads each language folder's
 * sources/<id>.schema.json (a source without a schema file has no link property), and writes
 * sources/<id>.json only when its formatting is the editor's (2 spaces, a final newline), so a
 * change in git is the wrapped values and nothing else. `ewcms check` warns about the texts left.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSiteConfig } from '../src/cli/site-config.mjs';
import { schemaIdOf } from '../src/render/files.js';

const args = process.argv.slice(2);
const write = args.includes('--write');
const at = args.indexOf('--root');
const root = path.resolve(at >= 0 ? args[at + 1] : process.cwd());
const { contentRootDir } = loadSiteConfig(root);

const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const subdirs = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.join(dir, d.name))
    : [];

let changed = 0;
let skipped = 0;
for (const lang of subdirs(contentRootDir)) {
  const dir = path.join(lang, 'sources');
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir).sort()) {
    const id = schemaIdOf(`sources/${name}`);
    if (!id) continue;
    const schema = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    const keys = (schema.properties || []).filter((f) => f.type === 'link').map((f) => f.key);
    const file = path.join(dir, `${id}.json`);
    if (!keys.length || !fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(text);
    const lines = [];
    (data.items || []).forEach((item, i) => {
      for (const key of keys)
        if (typeof item[key] === 'string' && item[key]) {
          lines.push(
            `  item ${i + 1} (${item.title ?? item.name ?? item.slug ?? item.id}) ${key}: ${JSON.stringify(item[key])} -> ${JSON.stringify({ href: item[key] })}`,
          );
          item[key] = { href: item[key] };
        }
    });
    if (!lines.length) continue;
    console.log(`${rel(file)}: ${lines.length} to wrap`);
    console.log(lines.join('\n'));
    changed += lines.length;
    if (!write) continue;
    if (JSON.stringify(JSON.parse(text), null, 2) + '\n' !== text) {
      console.log(
        `  not written: ${rel(file)} is not formatted as the editor writes it (2 spaces); wrap it by hand`,
      );
      skipped += lines.length;
      continue;
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  }
}
console.log(
  `${changed} value${changed === 1 ? '' : 's'} ${write ? 'wrapped' : 'to wrap (a dry run: add --write)'}${skipped ? `, ${skipped} not written` : ''}`,
);
