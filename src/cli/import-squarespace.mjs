import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { crawlSite } from './squarespace/crawl.mjs';
import { writeDraft } from './squarespace/draft.mjs';
import { inventoryMarkdown } from './squarespace/inventory-md.mjs';
import { downloadMedia } from './squarespace/media.mjs';
import { pageSlug } from './squarespace/parse.mjs';

const USAGE =
  'usage: ewcms import squarespace <url> [--out <dir>] [--probe <paths>] [--max-pages <n>] [--no-media] [--no-tokens] [--no-draft] [--from <dir>] [--lang <code>] [--force]';
const MARKER = '.squarespace-import';

function fail(message) {
  console.error(message);
  return 2;
}

function samePath(a, b) {
  return path.resolve(a) === path.resolve(b);
}

function insideDir(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function forbiddenOut(siteRoot, outDir) {
  if (samePath(outDir, siteRoot)) return true;
  return ['content', 'media', 'files'].some((name) => insideDir(path.join(siteRoot, name), outDir));
}

function previousOutput(outDir) {
  return fs.existsSync(path.join(outDir, MARKER));
}

function outDirAllowed(outDir) {
  if (!fs.existsSync(outDir)) return true;
  const st = fs.statSync(outDir);
  if (!st.isDirectory()) return false;
  if (previousOutput(outDir)) return true;
  return fs.readdirSync(outDir).length === 0;
}

function parseImportArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string' },
      probe: { type: 'string' },
      'max-pages': { type: 'string' },
      'no-media': { type: 'boolean' },
      'no-tokens': { type: 'boolean' },
      'no-draft': { type: 'boolean' },
      from: { type: 'string' },
      lang: { type: 'string' },
      force: { type: 'boolean' },
      root: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: true,
  });
  return { values, positionals };
}

function writeRaw(outDir, raw) {
  const rawDir = path.join(outDir, 'raw');
  fs.rmSync(rawDir, { recursive: true, force: true });
  fs.mkdirSync(rawDir, { recursive: true });
  for (const [pagePath, html] of raw) {
    fs.writeFileSync(path.join(rawDir, `${pageSlug(pagePath)}.html`), html);
  }
}

async function writeInventory({ startUrl, probe, maxPages, outDir, noMedia }) {
  let crawled;
  try {
    crawled = await crawlSite({ startUrl, probe, maxPages });
  } catch (err) {
    return { code: fail(err.message) };
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, MARKER), '1\n');
  const media = await downloadMedia({
    outDir,
    baseUrl: crawled.baseUrl,
    imageSources: crawled.imageSources,
    downloads: crawled.downloads,
    noMedia,
  });

  const inventory = {
    version: 1,
    generated: new Date().toISOString(),
    source: crawled.baseUrl,
    site: crawled.site,
    sitemap: crawled.sitemap,
    header: crawled.header,
    footer: crawled.footer,
    pages: crawled.pages,
    redirects: crawled.redirects,
    aliases: crawled.aliases,
    skipped: crawled.skipped,
    embeds: crawled.embeds,
    images: media.images,
    files: media.files,
  };
  fs.writeFileSync(path.join(outDir, 'inventory.json'), `${JSON.stringify(inventory, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'inventory.md'), inventoryMarkdown(inventory));
  writeRaw(outDir, crawled.raw);
  return { code: 0, inventory };
}

export async function importSquarespace(root, argv = [], deps = {}) {
  let parsed;
  try {
    parsed = parseImportArgs(argv);
  } catch {
    return fail(USAGE);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (positionals[0] !== 'squarespace') return fail(USAGE);
  const fromDir = values.from ? path.resolve(values.from) : '';
  if (!fromDir && !positionals[1]) return fail(USAGE);
  let startUrl;
  if (!fromDir) {
    try {
      startUrl = new URL(positionals[1]).href;
    } catch {
      return fail(USAGE);
    }
  }
  let maxPages = 200;
  if (values['max-pages'] != null) {
    maxPages = Number(values['max-pages']);
    if (!Number.isInteger(maxPages) || maxPages < 1) return fail(USAGE);
  }
  const probe = values.probe
    ? values.probe
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  const siteRoot = values.root ? path.resolve(values.root) : root;
  const outDir = fromDir || path.resolve(siteRoot, values.out || path.join('import', 'squarespace'));
  if (!fromDir && (forbiddenOut(siteRoot, outDir) || !outDirAllowed(outDir)))
    return fail(`refusing --out ${outDir}`);

  let inventory;
  if (fromDir) {
    if (!fs.existsSync(path.join(fromDir, 'inventory.json')))
      return fail(`no inventory in ${fromDir}`);
  } else {
    const written = await writeInventory({
      startUrl,
      probe,
      maxPages,
      outDir,
      noMedia: Boolean(values['no-media']),
    });
    if (written.code) return written.code;
    inventory = written.inventory;
    if (!values['no-tokens']) {
      const { collectTokens } = await import('./squarespace/tokens.mjs');
      const tokenCode = await collectTokens({
        source: inventory.source,
        pages: inventory.pages,
        siteRoot,
        outDir,
        loadPlaywright: deps.loadPlaywright,
      });
      if (tokenCode) return tokenCode;
    }
  }
  if (values['no-draft']) return 0;
  return writeDraft({
    root: siteRoot,
    inventoryDir: outDir,
    lang: values.lang,
    force: Boolean(values.force),
  });
}
