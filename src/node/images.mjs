import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT, loadSharp, makeVariants } from './image-variants.mjs';
import { loadSiteConfig } from './site-config.mjs';

const EXT = /\.(jpe?g|png|webp|avif|tiff?|svg)$/i;
const SVG_EXT = /\.svg$/i;

function parseSvgLength(value) {
  const match = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/i.exec(value || '');
  if (!match) return 0;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseViewBox(value) {
  const parts = String(value || '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [, , width, height] = parts;
  return width > 0 && height > 0 ? { width, height } : null;
}

function svgAttr(attrs, name) {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
  return match ? (match[1] ?? match[2] ?? '') : '';
}

export function svgDimensions(source) {
  const stripped = String(source || '').replace(/<!--[\s\S]*?-->/g, '');
  const open = /<svg\b([^>]*)>/i.exec(stripped);
  if (!open) return { width: 0, height: 0 };
  const attrs = open[1];
  const rawW = parseSvgLength(svgAttr(attrs, 'width'));
  const rawH = parseSvgLength(svgAttr(attrs, 'height'));
  const vb = parseViewBox(svgAttr(attrs, 'viewBox'));
  if (rawW && rawH) return { width: Math.round(rawW), height: Math.round(rawH) };
  if (rawW && vb) return { width: Math.round(rawW), height: Math.round((rawW * vb.height) / vb.width) };
  if (rawH && vb) return { width: Math.round((rawH * vb.width) / vb.height), height: Math.round(rawH) };
  if (vb) return { width: Math.round(vb.width), height: Math.round(vb.height) };
  return { width: 0, height: 0 };
}

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((e) =>
          e.isDirectory()
            ? walk(path.join(dir, e.name))
            : EXT.test(e.name)
              ? [path.join(dir, e.name)]
              : [],
        )
    : [];

export async function buildImages(root = process.cwd()) {
  const SITE = loadSiteConfig(root);
  const SRC = SITE.mediaDir;
  const OUT = SITE.publicMediaDir;
  const PUBLIC = SITE.publicDir;
  const MANIFEST = SITE.manifest;
  const sharp = await loadSharp();
  if (!sharp) console.warn('[images] sharp not available: copying originals without resizing.');

  const committedManifestWithoutMedia = !fs.existsSync(SRC) && fs.existsSync(MANIFEST);
  if (committedManifestWithoutMedia) return { files: [], built: 0 };
  const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
  const manifest = {};
  const relOf = (file) => path.relative(SRC, file).split(path.sep).join('/');
  const files = walk(SRC).sort((a, b) => (relOf(a) < relOf(b) ? -1 : relOf(a) > relOf(b) ? 1 : 0));
  let built = 0;

  for (const file of files) {
    const rel = relOf(file);
    const isSvg = SVG_EXT.test(rel);
    const base = rel.replace(EXT, '');
    const mtime = fs.statSync(file).mtimeMs;
    const cached = prev[rel];
    const pipeline = isSvg ? 'svg' : sharp ? 'sharp' : 'copy';
    const outputsExist =
      cached &&
      (isSvg
        ? Boolean(cached.src) && fs.existsSync(path.join(PUBLIC, cached.src))
        : cached.srcset.every((s) => fs.existsSync(path.join(PUBLIC, s.url))));
    if (cached && cached.mtime === mtime && cached.pipeline === pipeline && outputsExist) {
      manifest[rel] = cached;
      continue;
    }
    fs.mkdirSync(path.join(OUT, path.dirname(rel)), { recursive: true });

    if (isSvg) {
      const url = `${SITE.mediaUrl}/${rel}`;
      fs.copyFileSync(file, path.join(OUT, rel));
      const { width, height } = svgDimensions(fs.readFileSync(file, 'utf8'));
      manifest[rel] = {
        mtime,
        pipeline: 'svg',
        width,
        height,
        src: url,
        srcset: [],
        color: null,
        lqip: null,
      };
      built++;
      continue;
    }

    if (!sharp) {
      const url = `${SITE.mediaUrl}/${rel}`;
      fs.copyFileSync(file, path.join(OUT, rel));
      manifest[rel] = {
        mtime,
        pipeline: 'copy',
        width: 0,
        height: 0,
        src: url,
        srcset: [{ url, w: 0 }],
        color: null,
        lqip: null,
      };
      continue;
    }

    const v = await makeVariants(sharp, file);
    const srcset = [];
    for (const { w, buffer } of v.sizes) {
      const url = `${SITE.mediaUrl}/${base}-${w}.${FORMAT.ext}`;
      fs.writeFileSync(path.join(PUBLIC, url), buffer);
      srcset.push({ url, w });
    }
    manifest[rel] = {
      mtime,
      pipeline: 'sharp',
      width: v.width,
      height: v.height,
      src: srcset[srcset.length - 1].url,
      srcset,
      color: v.color,
      lqip: v.lqip,
    };
    built++;
  }

  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  console.log(
    `[images] ${files.length} images, ${built} (re)built → public/media, manifest → .generated/media.json`,
  );
  return { files: files.length, built };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await buildImages();
