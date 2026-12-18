import fs from 'node:fs';
import path from 'node:path';
import { FAMILY_NAME, TYPE_WEIGHTS } from '../render/layout/type.js';
import { isObject } from '../render/is.js';

export const FONTS_FOLDER = 'fonts';
export const FONT_RECORD = 'index.json';
export const FONT_URL = '/fonts/';

const WOFF2_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

const fontsDir = (site) => path.join(site.generatedDir, FONTS_FOLDER);
const recordFile = (site) => path.join(fontsDir(site), FONT_RECORD);

export const fontSlug = (family) =>
  family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'font';

export const fontFileName = (family, weight) => `${fontSlug(family)}-${weight}.woff2`;

export function familiesOf(theme) {
  const list = isObject(theme?.typography) ? theme.typography.families : undefined;
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (!isObject(item) || typeof item.family !== 'string' || !FAMILY_NAME.test(item.family.trim()))
      continue;
    const weights = Array.isArray(item.weights)
      ? [...new Set(item.weights.filter((w) => TYPE_WEIGHTS.includes(w)))].sort((a, b) => a - b)
      : [];
    if (!weights.length) continue;
    const family = item.family.trim();
    const seen = out.find((f) => f.family === family);
    if (seen) seen.weights = [...new Set([...seen.weights, ...weights])].sort((a, b) => a - b);
    else out.push({ family, weights });
  }
  return out;
}

export function readTheme(site) {
  try {
    return JSON.parse(fs.readFileSync(path.join(site.contentRootDir, 'theme.json'), 'utf8'));
  } catch {
    return {};
  }
}

function readRecord(site) {
  try {
    const list = JSON.parse(fs.readFileSync(recordFile(site), 'utf8'));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const wantedOf = (families) =>
  families.flatMap(({ family, weights }) =>
    weights.map((weight) => ({ family, weight, file: fontFileName(family, weight) })),
  );

function pruneFonts(site, wanted) {
  const keep = new Set(wanted.map((w) => w.file));
  const kept = [];
  const recorded = new Set();
  for (const entry of readRecord(site)) {
    if (!entry || typeof entry.file !== 'string' || path.basename(entry.file) !== entry.file)
      continue;
    recorded.add(entry.file);
    if (keep.has(entry.file)) kept.push(entry);
    else fs.rmSync(path.join(fontsDir(site), entry.file), { force: true });
  }
  for (const name of fs.readdirSync(fontsDir(site)))
    if (name.endsWith('.woff2') && !keep.has(name) && !recorded.has(name))
      fs.rmSync(path.join(fontsDir(site), name), { force: true });
  return kept;
}

function latinWoff2Url(css) {
  const blocks = css.split(/\/\*/).slice(1);
  const latin = blocks.find((b) => /^\s*latin\s*\*\//.test(b)) ?? css;
  const m = /url\((['"]?)([^'")]+\.woff2)\1\)/.exec(latin) || /url\((['"]?)([^'")]+)\1\)/.exec(css);
  return m ? m[2] : '';
}

async function downloadFont(family, weight, fetchImpl) {
  const query = `family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${weight}&display=swap`;
  const cssResponse = await fetchImpl(`https://fonts.googleapis.com/css2?${query}`, {
    headers: { 'User-Agent': WOFF2_AGENT },
  });
  if (!cssResponse.ok) throw new Error(`Google Fonts answered ${cssResponse.status}`);
  const url = latinWoff2Url(await cssResponse.text());
  if (!url) throw new Error('Google Fonts gave no latin .woff2 file');
  const fileResponse = await fetchImpl(url, { headers: { 'User-Agent': WOFF2_AGENT } });
  if (!fileResponse.ok) throw new Error(`the font file answered ${fileResponse.status}`);
  return Buffer.from(await fileResponse.arrayBuffer());
}

export async function syncSiteFonts(site, { fetchImpl = globalThis.fetch, strict = true } = {}) {
  const wanted = wantedOf(familiesOf(readTheme(site)));
  const dir = fontsDir(site);
  if (!wanted.length && !fs.existsSync(dir)) return { files: [], failed: [] };
  fs.mkdirSync(dir, { recursive: true });
  const record = pruneFonts(site, wanted);
  const failed = [];
  for (const item of wanted) {
    const target = path.join(dir, item.file);
    if (fs.existsSync(target)) {
      if (!record.some((r) => r.file === item.file)) record.push(item);
      continue;
    }
    try {
      fs.writeFileSync(target, await downloadFont(item.family, item.weight, fetchImpl));
      record.push(item);
    } catch (err) {
      failed.push({ ...item, reason: err?.message || String(err) });
    }
  }
  fs.writeFileSync(recordFile(site), `${JSON.stringify(record, null, 2)}\n`);
  if (failed.length && strict)
    throw new Error(
      `Could not download the font ${[...new Set(failed.map((f) => f.family))].join(', ')}: ` +
        failed.map((f) => `${f.family} ${f.weight} (${f.reason})`).join('; '),
    );
  return { files: availableFonts(site), failed };
}

export function availableFonts(site) {
  const wanted = wantedOf(familiesOf(readTheme(site)));
  return wanted.filter((w) => fs.existsSync(path.join(fontsDir(site), w.file)));
}

const quote = (name) => `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function siteFontsHead(site) {
  const files = availableFonts(site);
  if (!files.length) return '';
  const faces = files.map(
    (f) =>
      `<style>@font-face { font-family: ${quote(f.family)}; font-style: normal; font-weight: ${f.weight}; font-display: swap; src: url('${FONT_URL}${f.file}') format('woff2'); }</style>`,
  );
  const preloads = files.map(
    (f) =>
      `<link rel="preload" href="${FONT_URL}${f.file}" as="font" type="font/woff2" crossorigin />`,
  );
  return [...preloads, ...faces].join('\n    ');
}

export function withSiteFonts(html, site) {
  const head = siteFontsHead(site);
  return head ? html.replace('</head>', () => `${head}\n  </head>`) : html;
}

export function generatedFontFile(site, pathname) {
  if (!pathname.startsWith(FONT_URL)) return null;
  const name = decodeURIComponent(pathname.slice(FONT_URL.length));
  if (!name || path.basename(name) !== name) return null;
  if (fs.existsSync(path.join(site.publicDir, FONTS_FOLDER, name))) return null;
  if (!availableFonts(site).some((f) => f.file === name)) return null;
  return path.join(fontsDir(site), name);
}

export function copySiteFonts(site, outDir) {
  const files = availableFonts(site);
  if (!files.length) return;
  const target = path.join(outDir, FONTS_FOLDER);
  fs.mkdirSync(target, { recursive: true });
  for (const f of files) {
    const own = path.join(site.publicDir, FONTS_FOLDER, f.file);
    if (!fs.existsSync(own)) fs.copyFileSync(path.join(fontsDir(site), f.file), path.join(target, f.file));
  }
}
