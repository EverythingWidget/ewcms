import fs from 'node:fs';
import path from 'node:path';
import { dropTitleSuffix } from './mapping.mjs';
import { normalizePath } from './parse.mjs';

const SKIP_KEYS = new Set([
  'id',
  'type',
  'kind',
  'style',
  'version',
  'mode',
  'from',
  'template',
  'columns',
  'arrangement',
  'look',
  'align',
  'list',
  'marks',
  'roleColorsName',
  'shape',
  'icon',
]);

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e\u201f]/g, '"')
    .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function stripLead(value) {
  return normalizeText(value)
    .replace(/^(?:(?:\d+[.)]?|[•·▪‣●○*-])\s*)+/, '')
    .trim();
}

export function stripCss(value) {
  return String(value ?? '')
    .replace(/\.fe-block-[a-z0-9-]+\s*\{[^}]*\}/gi, ' ')
    .replace(/\{[^}]*--[a-z-]+:[^}]*\}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sentencePieces(value) {
  return stripLead(value)
    .split(/(?<=[.!?])\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function pagePathOf(raw) {
  const pathName = normalizePath(String(raw || '/').split(/[?#]/)[0] || '/');
  return pathName === '/home/' ? '/' : pathName;
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function langDirOf(root) {
  const site = readJson(path.join(root, 'content', 'site.json'), {});
  const lang = String(site.lang || 'en').trim() || 'en';
  const named = path.join(root, 'content', lang);
  if (fs.existsSync(named)) return named;
  return path.join(root, 'content', 'en');
}

function walkJson(dir, rel = '', out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const next = rel ? `${rel}/${name}` : name;
    if (fs.statSync(abs).isDirectory()) walkJson(abs, next, out);
    else if (name.endsWith('.json')) out.push(next);
  }
  return out;
}

function pushText(out, value) {
  const text = String(value ?? '').trim();
  if (text) out.push(text);
}

function collectRuns(runs, texts, links) {
  if (!Array.isArray(runs)) return;
  let line = '';
  const flush = () => {
    pushText(texts, line);
    line = '';
  };
  for (const run of runs) {
    if (!run || typeof run !== 'object') continue;
    if (run.br) {
      flush();
      continue;
    }
    line += String(run.t ?? '');
    if (run.link) links.push(run.link);
  }
  flush();
}

function collectNode(node, texts, links, images) {
  if (node == null) return;
  if (typeof node === 'string') {
    pushText(texts, node);
    return;
  }
  if (Array.isArray(node)) {
    if (node.length && node.every((row) => row && typeof row === 'object' && 't' in row)) {
      collectRuns(node, texts, links);
      return;
    }
    for (const item of node) collectNode(item, texts, links, images);
    return;
  }
  if (typeof node !== 'object') return;
  if (node.page || node.href || node.file || node.item) links.push(node);
  if (typeof node.src === 'string') images.add(node.src);
  if (typeof node.image === 'string') images.add(node.image);
  if (typeof node.logo === 'string') images.add(node.logo);
  if (node.background && typeof node.background.image === 'string')
    images.add(node.background.image);
  if (Array.isArray(node.body)) {
    for (const line of node.body) {
      if (line?.text) collectRuns(line.text, texts, links);
    }
  }
  if (Array.isArray(node.rows)) collectNode(node.rows, texts, links, images);
  for (const [key, value] of Object.entries(node)) {
    if (SKIP_KEYS.has(key) || key === 'body' || key === 'rows') continue;
    if (key === 'text') {
      if (typeof value === 'string') pushText(texts, value);
      continue;
    }
    if (
      key === 'label' ||
      key === 'caption' ||
      key === 'title' ||
      key === 'address' ||
      key === 'url'
    )
      pushText(texts, value);
    if (key === 'link' || key === 'href' || key === 'page' || key === 'file') {
      if (key === 'page' && typeof value === 'string') links.push({ page: value });
      else if (key === 'href' && typeof value === 'string') links.push({ href: value });
      else if (key === 'file' && typeof value === 'string') links.push({ file: value });
      else if (value && typeof value === 'object') links.push(value);
      continue;
    }
    if (typeof value === 'string' && (key === 'src' || key === 'image' || key === 'logo')) continue;
    collectNode(value, texts, links, images);
  }
}

function sourceNamesOf(doc) {
  const names = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node.type === 'list' && node.source?.from) names.add(node.source.from);
    if (node.config?.template && !String(node.config.template).startsWith('preset:'))
      names.add(`template:${node.config.template}`);
    for (const value of Object.values(node)) walk(value);
  };
  walk(doc);
  return names;
}

function loadSource(langDir, name) {
  return readJson(path.join(langDir, 'sources', `${name}.json`), { items: [] });
}

function loadTemplate(root, id) {
  return readJson(path.join(root, 'content', 'templates', `${id}.json`), null);
}

export function collectDoc(doc, root, langDir) {
  const texts = [];
  const links = [];
  const images = new Set();
  collectNode(doc, texts, links, images);
  for (const name of sourceNamesOf(doc)) {
    if (name.startsWith('template:')) {
      const tpl = loadTemplate(root, name.slice('template:'.length));
      if (tpl) collectNode(tpl, texts, links, images);
      continue;
    }
    collectNode(loadSource(langDir, name), texts, links, images);
  }
  return { texts, links, images: [...images] };
}

function blockTexts(block, out) {
  if (!block || typeof block !== 'object') return;
  if (block.kind === 'text') {
    for (const line of block.lines || []) pushText(out, line.text);
    return;
  }
  if (block.kind === 'button') {
    for (const btn of block.buttons || []) pushText(out, btn.label);
    return;
  }
  if (block.kind === 'code') {
    pushText(out, stripCss(block.text));
    for (const row of block.table || []) {
      for (const cell of row.cells || []) pushText(out, cell);
    }
    return;
  }
  if (block.kind === 'list') {
    for (const line of block.title || []) pushText(out, line.text);
    if (block.button?.label) pushText(out, block.button.label);
    for (const item of block.items || []) {
      pushText(out, item.title);
      for (const line of item.lines || []) pushText(out, line.text);
      if (item.button?.label) pushText(out, item.button.label);
    }
    return;
  }
  if (block.kind === 'accordion') {
    for (const item of block.items || []) {
      pushText(out, item.title);
      for (const line of item.lines || []) pushText(out, line.text);
    }
  }
}

function blockLinks(block, out) {
  if (!block || typeof block !== 'object') return;
  if (block.kind === 'text') {
    for (const line of block.lines || []) {
      for (const run of line.runs || []) {
        if (run?.href) out.push(run.href);
      }
    }
    return;
  }
  if (block.kind === 'button') {
    for (const btn of block.buttons || []) {
      if (btn.href) out.push(btn.href);
    }
    return;
  }
  if (block.kind === 'image' && block.link) out.push(block.link);
  if (block.kind === 'list') {
    if (block.button?.href) out.push(block.button.href);
    for (const item of block.items || []) {
      if (item.button?.href) out.push(item.button.href);
    }
  }
}

function walkMenu(items, labels, targets) {
  for (const item of items || []) {
    if (item?.label) labels.push({ label: item.label, href: item.href || '' });
    if (item?.href) targets.push(item.href);
    if (item?.children) walkMenu(item.children, labels, targets);
  }
}

export function collectInventory(inventory) {
  const pages = [];
  const skipped = [];
  for (const page of inventory.pages || []) {
    const pathName = pagePathOf(page.path);
    if (page.system) {
      skipped.push({ path: pathName, system: page.system });
      continue;
    }
    const texts = [];
    const links = [];
    const tables = [];
    for (const section of page.sections || []) {
      for (const block of section.blocks || []) {
        blockTexts(block, texts);
        blockLinks(block, links);
        if (block.kind === 'code' && Array.isArray(block.table) && block.table.length) {
          tables.push({
            text: stripCss(block.text),
            cells: block.table.flatMap((row) => row.cells || []).filter(Boolean),
          });
        }
      }
    }
    pages.push({
      path: pathName,
      texts,
      links,
      tables,
      seo: {
        title: dropTitleSuffix(
          page.seo?.title || page.blog?.title || '',
          inventory.site?.siteTitle,
        ),
        description: page.seo?.description || '',
      },
    });
  }
  const footerTexts = [];
  const footerLinks = [];
  const footerTables = [];
  for (const section of inventory.footer || []) {
    for (const block of section.blocks || []) {
      blockTexts(block, footerTexts);
      blockLinks(block, footerLinks);
      if (block.kind === 'code' && Array.isArray(block.table) && block.table.length) {
        footerTables.push({
          text: stripCss(block.text),
          cells: block.table.flatMap((row) => row.cells || []).filter(Boolean),
        });
      }
    }
  }
  const menu = [];
  const menuTargets = [];
  walkMenu(inventory.header?.menu, menu, menuTargets);
  if (inventory.header?.cta?.label)
    menu.push({
      label: inventory.header.cta.label,
      href: inventory.header.cta.href || '',
      cta: true,
    });
  const links = [];
  for (const page of pages) {
    for (const href of page.links) links.push({ page: page.path, href });
  }
  for (const href of footerLinks) links.push({ page: 'footer', href });
  for (const href of menuTargets) links.push({ page: 'menu', href });
  if (inventory.header?.cta?.href) links.push({ page: 'menu', href: inventory.header.cta.href });
  const images = (inventory.images || []).filter(
    (img) => img.file && !img.duplicateOf && !img.error,
  );
  const redirects = [
    ...(inventory.aliases || []).map((row) => ({ from: row.from, to: row.to })),
    ...(inventory.redirects || []).map((row) => ({
      from: row.from,
      to: row.to,
      status: row.status,
    })),
  ];
  return {
    pages,
    skipped,
    footerTexts,
    footerTables,
    links,
    images,
    redirects,
    menu,
    files: inventory.files || [],
  };
}

export function collectSite(root) {
  const langDir = langDirOf(root);
  const routes = readJson(path.join(root, 'content', 'routes.json'), { routes: {}, redirects: [] });
  const header = readJson(path.join(root, 'content', 'header.json'), { menu: [] });
  const headerLang = readJson(path.join(langDir, 'header.json'), { labels: {} });
  const footer = readJson(path.join(langDir, 'footer.json'), { sections: [] });
  const pages = [];
  const routeEntries = Object.entries(routes.routes || {});
  for (const [route, id] of routeEntries) {
    const file = path.join(langDir, 'pages', `${id}.json`);
    const doc = readJson(file, null);
    if (!doc) continue;
    const collected = collectDoc({ sections: doc.sections || [] }, root, langDir);
    pages.push({
      path: pagePathOf(route),
      id,
      meta: doc.meta || {},
      ...collected,
    });
  }
  const footerCollected = collectDoc(footer, root, langDir);
  const headerCollected = collectDoc({ header, labels: headerLang }, root, langDir);
  const menu = [];
  const walk = (items) => {
    for (const item of items || []) {
      menu.push({
        label: headerLang.labels?.[item.id] || '',
        href: item.href || '',
        page: item.page || '',
        file: item.file || '',
      });
      if (item.children) walk(item.children);
    }
  };
  walk(header.menu);
  const referenced = new Set();
  const addRefs = (list) => {
    for (const name of list) if (name) referenced.add(name);
  };
  for (const page of pages) addRefs(page.images);
  addRefs(footerCollected.images);
  addRefs(headerCollected.images);
  const contentRoot = path.join(root, 'content');
  for (const rel of walkJson(contentRoot)) {
    const doc = readJson(path.join(contentRoot, rel), null);
    const texts = [];
    const links = [];
    const images = new Set();
    collectNode(doc, texts, links, images);
    addRefs([...images]);
  }
  return {
    langDir,
    routes,
    pages,
    footer: footerCollected,
    header: headerCollected,
    headerDoc: header,
    headerLang,
    menu,
    referenced,
    mediaDir: path.join(root, 'media'),
  };
}

export function routeOfPage(routes, pageId) {
  for (const [route, id] of Object.entries(routes.routes || {})) {
    if (id === pageId) return pagePathOf(route);
  }
  return '';
}

export function resolveSiteLink(link, routes) {
  if (!link) return '';
  if (typeof link === 'string') return link;
  if (link.page) return routeOfPage(routes, link.page);
  if (link.file) return `/files/${link.file}`;
  if (link.href) return link.href;
  return '';
}

export function followRedirect(target, redirects) {
  let current = String(target || '');
  const seen = new Set();
  const map = new Map();
  for (const row of redirects || []) {
    map.set(pagePathOf(row.from), row.to);
    map.set(String(row.from || ''), row.to);
  }
  while (current && !seen.has(current)) {
    seen.add(current);
    const next = map.get(current) || map.get(pagePathOf(current));
    if (!next) break;
    current = next;
  }
  return current;
}

export function fileTargetOf(href, files, source) {
  const raw = String(href || '');
  for (const row of files || []) {
    if (!row.file) continue;
    const src = String(row.source || '');
    if (
      raw === src ||
      raw === src.replace(source, '') ||
      raw.endsWith(new URL(src, 'https://x').pathname)
    )
      return `/files/${row.file}`;
    try {
      const pathName = new URL(src, source || 'https://example.invalid').pathname;
      if (raw === pathName || raw.split('?')[0] === pathName) return `/files/${row.file}`;
    } catch {
      // keep
    }
  }
  if (/\/s\//.test(raw) || /\/files\//.test(raw)) {
    const name = raw.split('?')[0].split('/').filter(Boolean).pop();
    if (name) return `/files/${name}`;
  }
  return '';
}

export function normalizeTarget(href, { files, source, redirects } = {}) {
  let raw = String(href || '').trim();
  if (!raw) return '';
  const fileHit = fileTargetOf(raw, files, source);
  if (fileHit) raw = fileHit;
  if (/^(mailto:|tel:)/i.test(raw)) return raw;
  if (raw.startsWith('#')) return raw;
  let hash = '';
  const hashAt = raw.indexOf('#');
  if (hashAt >= 0) {
    hash = raw.slice(hashAt);
    raw = raw.slice(0, hashAt);
  }
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (source) {
        const base = new URL(source);
        if (url.host.replace(/^www\./, '') === base.host.replace(/^www\./, '')) {
          raw = `${url.pathname}${url.search}`;
        } else {
          return `${url.href}${hash}`;
        }
      } else {
        return `${url.href}${hash}`;
      }
    } catch {
      return `${raw}${hash}`;
    }
  }
  if (!raw.startsWith('/')) return `${raw}${hash}`;
  const [pathname, search = ''] = raw.split('?');
  let pathName = pagePathOf(pathname);
  pathName = followRedirect(pathName, redirects) || pathName;
  if (/^https?:\/\//i.test(pathName)) return pathName;
  pathName = pagePathOf(pathName);
  return `${pathName}${search ? `?${search}` : ''}${hash}`;
}

export async function imageHash(sharp, file) {
  const { data } = await sharp(file)
    .flatten({ background: '#ffffff' })
    .greyscale()
    .resize(16, 16, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mean = data.reduce((sum, px) => sum + px, 0) / data.length;
  const bits = [];
  for (const px of data) bits.push(px > mean ? 1 : 0);
  return bits;
}

export function hashDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n += 1;
  return n;
}

export function listMedia(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .sort();
}
