import fs from 'node:fs';
import path from 'node:path';
import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  ROUTES,
  SITE,
  STRINGS,
  THEME,
  pageFileOf,
  schemaFile,
  sourceFile,
} from '../../render/content/files.js';
import { googleFontError, normalizeGoogleFont } from '../../render/layout/type.js';
import { formatJSON } from '../../node/json-format.js';
import { writeFileAtomic } from '../../node/content.mjs';
import { checkContentOf } from '../../node/check-content.mjs';
import { enginePath } from '../../node/engine.mjs';
import { isSiteFolder } from '../scaffold.mjs';
import { itemSlug, makeId, sourceName } from './ids.mjs';
import {
  MAPPING,
  codeKind,
  dividerShapeOf,
  dropTitleSuffix,
  fontFamilyOf,
  headingText,
  iframeOf,
  isVideoUrl,
  layoutOf,
  lightnessOf,
  pageSlugOf,
  pxOf,
  roleColorsNameOf,
  shadeOf,
  textBodyOf,
  weightOf,
} from './mapping.mjs';

const DEFAULT_CONTENT = enginePath('default-site', 'content');

function fail(message) {
  console.error(message);
  return 2;
}

function walkFiles(dir, rel = '', out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const next = rel ? `${rel}/${name}` : name;
    if (fs.statSync(abs).isDirectory()) walkFiles(abs, next, out);
    else out.push(next);
  }
  return out;
}

function sameBytes(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  return fs.readFileSync(a).equals(fs.readFileSync(b));
}

function treeEqual(siteDir, defaultDir, skip = new Set()) {
  const siteFiles = walkFiles(siteDir).filter((f) => !skip.has(f));
  const defaultFiles = walkFiles(defaultDir).filter((f) => !skip.has(f));
  if (siteFiles.length !== defaultFiles.length) return false;
  return defaultFiles.every(
    (rel) => siteFiles.includes(rel) && sameBytes(path.join(siteDir, rel), path.join(defaultDir, rel)),
  );
}

function langDirOf(root, lang) {
  const named = path.join(root, 'content', lang);
  if (fs.existsSync(named)) return named;
  return path.join(root, 'content', 'en');
}

function isDefaultContent(root, lang) {
  const content = path.join(root, 'content');
  if (!fs.existsSync(content)) return false;
  if (treeEqual(content, DEFAULT_CONTENT, new Set([ANIMATIONS]))) return true;
  const langDir = path.join(content, lang);
  const enDir = path.join(content, 'en');
  if (!fs.existsSync(langDir) || fs.existsSync(enDir)) return false;
  const rootFiles = walkFiles(content).filter((f) => !f.includes('/'));
  const defaultRoot = walkFiles(DEFAULT_CONTENT).filter((f) => !f.includes('/'));
  if (rootFiles.filter((f) => f !== ANIMATIONS).sort().join() !== defaultRoot.filter((f) => f !== ANIMATIONS).sort().join())
    return false;
  if (
    !defaultRoot
      .filter((f) => f !== ANIMATIONS)
      .every((f) => sameBytes(path.join(content, f), path.join(DEFAULT_CONTENT, f)))
  )
    return false;
  return treeEqual(langDir, path.join(DEFAULT_CONTENT, 'en'));
}

function copyClash(src, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const name = path.basename(src);
  const dest = path.join(destDir, name);
  const body = fs.readFileSync(src);
  if (!fs.existsSync(dest)) {
    fs.writeFileSync(dest, body);
    return name;
  }
  if (fs.readFileSync(dest).equals(body)) return name;
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  let n = 2;
  for (;;) {
    const next = `${stem}-${n}${ext}`;
    const target = path.join(destDir, next);
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target, body);
      return next;
    }
    if (fs.readFileSync(target).equals(body)) return next;
    n += 1;
  }
}

function copyTree(fromDir, toDir, rename) {
  if (!fs.existsSync(fromDir)) return;
  for (const name of fs.readdirSync(fromDir)) {
    const src = path.join(fromDir, name);
    if (!fs.statSync(src).isFile()) continue;
    const written = copyClash(src, toDir);
    if (written !== name) rename.set(name, written);
  }
}

function httpsBase(source) {
  try {
    const url = new URL(source);
    url.protocol = 'https:';
    url.pathname = '/';
    url.search = '';
    url.hash = '';
    return url.href.replace(/\/$/, '');
  } catch {
    return 'https://example.com';
  }
}

function langOf(inventory, override) {
  if (override) return String(override).trim().split('-')[0].toLowerCase() || 'en';
  const raw = String(inventory?.site?.language || '').trim();
  if (!raw) return 'en';
  return raw.split('-')[0].toLowerCase() || 'en';
}

function pathKey(href) {
  const raw = String(href || '');
  if (!raw.startsWith('/')) return '';
  const [p] = raw.split(/[?#]/);
  if (p === '/') return '/';
  return p.endsWith('/') ? p : `${p}/`;
}

function fragmentOf(href) {
  const i = String(href || '').indexOf('#');
  return i >= 0 ? String(href).slice(i) : '';
}

function writeDoc(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, formatJSON(data));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function locationAddress(location) {
  if (!location) return '';
  if (typeof location === 'string') return location;
  return (
    [location.addressLine1, location.addressLine2, location.addressCountry].filter(Boolean).join(', ') ||
    location.addressTitle ||
    location.address ||
    ''
  );
}

function socialOf(accounts) {
  return (Array.isArray(accounts) ? accounts : [])
    .map((row) => ({
      label: String(row.serviceName || row.label || 'Social').replace(/^\w/, (c) => c.toUpperCase()),
      url: String(row.profileUrl || row.url || ''),
    }))
    .filter((row) => row.url);
}

function imageKey(source, baseUrl) {
  try {
    const url = new URL(source, baseUrl);
    return `${url.host}${url.pathname}`;
  } catch {
    return String(source || '');
  }
}

export async function writeDraft({ root, inventoryDir, lang: langOpt, force }) {
  if (!isSiteFolder(root)) return fail(`no ewcms site in ${root}: run ewcms dev --yes first`);
  const inventoryFile = path.join(inventoryDir, 'inventory.json');
  if (!fs.existsSync(inventoryFile)) return fail(`no inventory in ${inventoryDir}`);
  const inventory = readJson(inventoryFile, null);
  if (!inventory) return fail(`no inventory in ${inventoryDir}`);
  const tokens = readJson(path.join(inventoryDir, 'tokens.json'), {});
  const lang = langOf(inventory, langOpt);
  if (!force && !isDefaultContent(root, lang))
    return fail('content/ is not the default content: pass --force to replace it');

  const notes = [];
  const note = (page, section, text) => {
    notes.push({ page, section, text });
  };

  const mediaRename = new Map();
  const fileRename = new Map();
  copyTree(path.join(inventoryDir, 'media'), path.join(root, 'media'), mediaRename);
  copyTree(path.join(inventoryDir, 'files'), path.join(root, 'files'), fileRename);

  const imagesByKey = new Map();
  const imagesDoc = { version: 1, images: {} };
  for (const img of inventory.images || []) {
    const file = mediaRename.get(img.file) || img.file;
    if (!file) continue;
    imagesByKey.set(imageKey(img.source, inventory.source), file);
    if (img.alt) imagesDoc.images[file] = { alt: img.alt };
    else if (!imagesDoc.images[file]) imagesDoc.images[file] = { alt: '' };
  }
  const fileBySource = new Map();
  for (const row of inventory.files || []) {
    const file = fileRename.get(row.file) || row.file;
    if (file) fileBySource.set(imageKey(row.source, inventory.source), file);
  }
  const mediaFile = (source) => imagesByKey.get(imageKey(source, inventory.source)) || '';

  const drafted = (inventory.pages || []).filter((p) => !p.system);
  for (const page of inventory.pages || []) {
    if (page.system) note(page.path, '', `system page ${page.system} left out`);
  }

  const taken = { pag: new Set(), sec: new Set(), wdg: new Set(), mn: new Set() };
  const pageIds = new Map();
  for (const page of drafted) {
    const seed = page.path === '/' ? 'home' : pageSlugOf(page.path);
    pageIds.set(page.path, makeId('pag', seed, taken.pag));
  }
  const notFoundId = makeId('pag', 'notfound', taken.pag);
  pageIds.set('/404/', notFoundId);

  const routeOfPath = new Map();
  for (const [p, id] of pageIds) routeOfPath.set(p, id);

  const redirects = [];
  const redirectTo = new Map();
  const addRedirect = (from, to, status) => {
    const src = pathKey(from) || from;
    if (!src || redirects.some((r) => r.from === src)) return;
    const rec = { from: src, to };
    if (status === 302) rec.status = 302;
    redirects.push(rec);
    redirectTo.set(src, to);
  };
  for (const alias of inventory.aliases || []) addRedirect(alias.from, alias.to, 301);
  for (const row of inventory.redirects || []) {
    if (row.status === 301) continue;
    const targetPath = pathKey(row.to);
    const external = /^https?:\/\//i.test(row.to);
    if (!external && targetPath && !routeOfPath.has(targetPath) && targetPath !== '/') {
      note(row.from, '', `redirect to ${row.to} left out: target is not a drafted page`);
      continue;
    }
    addRedirect(row.from, external ? row.to : targetPath || row.to, row.status);
  }

  const resolvePath = (href) => {
    let key = pathKey(href);
    if (!key) return '';
    const seen = new Set();
    while (redirectTo.has(key) && !seen.has(key)) {
      seen.add(key);
      const next = redirectTo.get(key);
      if (/^https?:\/\//i.test(next)) return next;
      key = pathKey(next) || next;
    }
    return key;
  };

  const linkOf = (href, newTab) => {
    const raw = String(href || '').trim();
    if (!raw) return undefined;
    const extra = newTab ? { newTab: true } : {};
    if (raw.startsWith('#') || /^(mailto:|tel:)/i.test(raw) || /^https?:\/\//i.test(raw))
      return { href: raw, ...extra };
    const fileHit =
      fileBySource.get(imageKey(raw, inventory.source)) ||
      fileBySource.get(imageKey(raw.split('?')[0], inventory.source));
    if (fileHit || /\/s\//.test(raw)) {
      const name =
        fileHit ||
        [...fileBySource.entries()].find(([src]) => src.includes(pathKey(raw).replace(/\/$/, '')))?.[1];
      if (name) return { file: name, ...extra };
    }
    const frag = fragmentOf(raw);
    const resolved = resolvePath(raw);
    if (frag) return { href: `${pathKey(raw) || raw}${frag}`, ...extra };
    const page = routeOfPath.get(resolved);
    if (page) return { page, ...extra };
    if (resolved.startsWith('/')) return { href: resolved, ...extra };
    return { href: raw, ...extra };
  };

  const sources = new Map();
  const sourceTaken = new Set();
  const ensureSource = (name, schema, items) => {
    const id = sourceName(name, sourceTaken);
    sources.set(id, { schema, items });
    return id;
  };

  const widget = (type, seed, extra, layout) => {
    const rec = { id: makeId('wdg', seed, taken.wdg), type, ...extra };
    if (layout) rec.layout = layout;
    return rec;
  };

  const priceItems = [];
  const priceTaken = new Set();
  const priceCols = new Set(['group', 'name', 'price']);

  const applyBlock = (block, ctx) => {
    const layout = layoutOf(block, ctx.section);
    const seed = block.id || `${ctx.pageSlug}${ctx.index}`;
    const kind = block.kind === 'code' ? codeKind(block) : block.kind;
    const mapped =
      MAPPING.find((row) => row.from === kind) || MAPPING.find((row) => row.from === 'unknown');
    if (mapped.to === 'text' && kind === 'text') {
      const body = textBodyOf(block.lines, linkOf);
      if (!body.length) return [];
      return [widget('text', seed, { body }, layout)];
    }
    if (mapped.to === 'image') {
      const src = mediaFile(block.source);
      if (!src) {
        note(ctx.page, ctx.sectionNo, 'image block has no downloaded file');
        return [];
      }
      if (block.alt) imagesDoc.images[src] = { alt: block.alt };
      if (block.link) note(ctx.page, ctx.sectionNo, 'linked image: Image has no link');
      const extra = { src };
      if (block.caption) extra.caption = block.caption;
      return [widget('image', seed, extra, layout)];
    }
    if (mapped.to === 'button') {
      return (block.buttons || []).map((btn, i) => {
        const extra = { label: btn.label || 'Button', config: {} };
        const link = linkOf(btn.href, btn.newTab);
        if (link) extra.config.link = link;
        if (btn.variant === 'secondary' || btn.variant === 'tertiary') extra.config.style = btn.variant;
        if (!Object.keys(extra.config).length) delete extra.config;
        return widget('button', `${seed}${i || ''}`, extra, layout);
      });
    }
    if (mapped.to === 'list' && kind === 'code-price') {
      const rows = block.table || [];
      const header = rows[0]?.cells?.some((c) => /(?:€|\$|£|¥)|(?:EUR|USD|GBP)/i.test(c))
        ? []
        : rows[0]?.cells || [];
      const data = header.length ? rows.slice(1) : rows;
      const group =
        ctx.heading || ctx.pageSlug;
      for (const row of data) {
        const cells = row.cells || [];
        const price = cells.find((c) => /(?:€|\$|£|¥)\s*\d|\d+[.,]\d{2}/.test(c)) || cells.at(-1) || '';
        const name = cells.find((c) => c && c !== price) || cells[0] || 'item';
        const item = {
          id: itemSlug(`${group}-${name}`, priceTaken),
          group,
          name,
          price,
        };
        cells.forEach((cell, i) => {
          if (cell === name || cell === price) return;
          const key = (header[i] || `col${i + 1}`)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '') || `col${i + 1}`;
          if (key === 'group' || key === 'name' || key === 'price') return;
          item[key] = cell;
          priceCols.add(key);
        });
        priceItems.push(item);
      }
      ctx.priceLists.push({ group, layout, seed });
      note(ctx.page, ctx.sectionNo, `price table group "${group}"`);
      return [];
    }
    if (mapped.to === 'embed') {
      const code = iframeOf(block.html) || (block.iframe ? `<iframe src="${block.iframe}"></iframe>` : '');
      if (!code) {
        note(ctx.page, ctx.sectionNo, 'code iframe missing');
        return [];
      }
      return [widget('embed', seed, { code }, layout)];
    }
    if (mapped.to === 'note' && kind === 'code-script') {
      note(
        ctx.page,
        ctx.sectionNo,
        'widget script on one page: put it in site.json customCode and a named section',
      );
      return [];
    }
    if (mapped.to === 'table') {
      const rows = (block.table || []).map((row) =>
        (row.cells || []).map((cell) => [{ t: String(cell || '') }]),
      );
      return [widget('table', seed, { rows, header: true, look: 'lines' }, layout)];
    }
    if (mapped.to === 'text' && kind === 'code-other') {
      const text = String(block.text || '').trim();
      note(ctx.page, ctx.sectionNo, 'rebuild repeated designs (steps, cards) as List + template');
      if (!text) return [];
      return [
        widget(
          'text',
          seed,
          { body: [{ style: 'paragraph', text: [{ t: text }] }] },
          layout,
        ),
      ];
    }
    if (mapped.to === 'list' && kind === 'list') {
      const out = [];
      const titleBody = textBodyOf(block.title, linkOf);
      if (titleBody.length) out.push(widget('text', `${seed}ttl`, { body: titleBody }, undefined));
      const itemsTaken = new Set();
      const items = (block.items || []).map((item, i) => {
        const rec = {
          id: itemSlug(item.title || `item-${i + 1}`, itemsTaken),
          title: item.title || `Item ${i + 1}`,
          text: (item.lines || []).map((l) => l.text).filter(Boolean).join('\n'),
        };
        if (item.image?.source) {
          const src = mediaFile(item.image.source);
          if (src) {
            rec.image = src;
            if (item.image.alt) imagesDoc.images[src] = { alt: item.image.alt };
          }
        }
        if (item.button?.label) {
          rec.button = item.button.label;
          const link = linkOf(item.button.href, item.button.newTab);
          if (link) rec.link = link;
        }
        return rec;
      });
      const source = ensureSource(
        `${ctx.pageSlug}-list`,
        {
          version: 1,
          label: `${ctx.pageSlug} list`,
          title: 'title',
          properties: [
            { key: 'title', label: 'Title', type: 'text', required: true },
            { key: 'text', label: 'Text', type: 'multiline' },
            { key: 'image', label: 'Image', type: 'image' },
            { key: 'button', label: 'Button', type: 'text' },
            { key: 'link', label: 'Link', type: 'link' },
          ],
        },
        items,
      );
      const config = { template: 'preset:plain', columns: '3' };
      if (block.layout === 'carousel') config.arrangement = 'carousel';
      out.push(
        widget('list', seed, { source: { mode: 'all', from: source }, config }, layout),
      );
      if (block.button?.label) {
        const extra = { label: block.button.label, config: {} };
        const link = linkOf(block.button.href, block.button.newTab);
        if (link) extra.config.link = link;
        if (!Object.keys(extra.config).length) delete extra.config;
        out.push(widget('button', `${seed}btn`, extra, undefined));
      }
      note(ctx.page, ctx.sectionNo, 'choose List template and columns');
      return out;
    }
    if (mapped.to === 'list' && kind === 'gallery') {
      const itemsTaken = new Set();
      const items = (block.images || []).map((img, i) => {
        const src = mediaFile(img.source);
        if (src && img.alt) imagesDoc.images[src] = { alt: img.alt };
        return {
          id: itemSlug(img.alt || `image-${i + 1}`, itemsTaken),
          image: src,
          title: img.alt || `Image ${i + 1}`,
        };
      }).filter((item) => item.image);
      const source = ensureSource(
        `${ctx.pageSlug}-gallery`,
        {
          version: 1,
          label: `${ctx.pageSlug} gallery`,
          title: 'title',
          properties: [
            { key: 'title', label: 'Title', type: 'text' },
            { key: 'image', label: 'Image', type: 'image', required: true },
          ],
        },
        items,
      );
      return [
        widget(
          'list',
          seed,
          {
            source: { mode: 'all', from: source },
            config: { template: 'preset:image', columns: '3', enlarge: true },
          },
          layout,
        ),
      ];
    }
    if (mapped.to === 'map') {
      const address =
        locationAddress(inventory.site?.location) ||
        block.map?.address ||
        block.map?.location ||
        '';
      return [widget('map', seed, { address }, layout)];
    }
    if (mapped.to === 'social-icons') return [widget('social-icons', seed, {}, layout)];
    if (mapped.to === 'video') {
      if (isVideoUrl(block.url)) return [widget('video', seed, { url: block.url }, layout)];
      note(ctx.page, ctx.sectionNo, `video URL is not YouTube or Vimeo: ${block.url || ''}`);
      return [];
    }
    if (mapped.to === 'text' && kind === 'accordion') {
      const body = [];
      for (const item of block.items || []) {
        if (item.title) body.push({ style: 'subheading', text: [{ t: item.title }] });
        body.push(...textBodyOf(item.lines, linkOf));
      }
      note(ctx.page, ctx.sectionNo, 'accordion drafted as Text');
      return body.length ? [widget('text', seed, { body }, layout)] : [];
    }
    if (mapped.to === 'divider') return [widget('divider', seed, {}, layout)];
    if (mapped.to === 'none') return [];
    if (mapped.to === 'note' && kind === 'form') {
      note(ctx.page, ctx.sectionNo, `form fields: ${(block.fields || []).join(', ')}`);
      return [];
    }
    note(ctx.page, ctx.sectionNo, `unknown block ${block.kind || 'unknown'}: ${block.text || ''}`);
    return [];
  };

  const sectionOf = (section, ctx) => {
    const rec = {
      id: makeId('sec', section.id || `${ctx.pageSlug}${ctx.sectionNo}`, taken.sec),
      widgets: [],
    };
    const role = roleColorsNameOf(section.theme);
    if (role) rec.roleColorsName = role;
    if (section.theme) {
      const hit = (tokens.sectionThemes || []).find((row) => row.theme === section.theme);
      note(
        ctx.page,
        ctx.sectionNo,
        `section theme ${section.theme}${hit?.background ? ` background ${hit.background}` : ''}`,
      );
    }
    const bgFile = section.background?.image ? mediaFile(section.background.image) : '';
    if (bgFile) {
      rec.background = { image: bgFile };
      const shade = shadeOf(section.background.overlayOpacity);
      if (shade !== undefined) rec.background.shade = shade;
    }
    if (section.divider?.type) {
      const mapped = dividerShapeOf(section.divider.type);
      rec.divider = { shape: mapped.shape };
      if (mapped.note) note(ctx.page, ctx.sectionNo, mapped.note);
    }
    let heading = '';
    const priceLists = [];
    (section.blocks || []).forEach((block, index) => {
      if (block.kind === 'text') {
        const h = headingText(block.lines);
        if (h) heading = h;
      }
      rec.widgets.push(
        ...applyBlock(block, {
          ...ctx,
          section,
          index,
          heading,
          priceLists,
        }),
      );
    });
    for (const list of priceLists) {
      rec.widgets.push(
        widget(
          'list',
          list.seed,
          {
            source: { mode: 'all', from: 'prices' },
            config: {
              template: 'preset:row',
              columns: '1',
              showOnly: { property: 'group', value: list.group },
            },
          },
          list.layout,
        ),
      );
    }
    return rec;
  };

  const pages = [];
  for (const page of drafted) {
    const id = pageIds.get(page.path);
    const pageSlug = pageSlugOf(page.path);
    const sections = (page.sections || []).map((section, i) =>
      sectionOf(section, { page: page.path, pageSlug, sectionNo: i + 1 }),
    );
    const title = dropTitleSuffix(page.seo?.title || page.blog?.title || '', inventory.site?.siteTitle);
    const meta = {};
    if (title) meta.title = title;
    if (page.seo?.description) meta.description = page.seo.description;
    pages.push({
      path: page.path === '/home/' ? '/' : page.path,
      id,
      doc: {
        version: 1,
        kind: 'page',
        id,
        ...(Object.keys(meta).length ? { meta } : {}),
        sections,
      },
    });
  }

  if (priceItems.length) {
    const properties = [
      { key: 'group', label: 'Group', type: 'text', list: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'price', label: 'Price', type: 'text', list: true },
      ...[...priceCols]
        .filter((k) => !['group', 'name', 'price'].includes(k))
        .map((key) => ({ key, label: key, type: 'text', list: true })),
    ];
    sources.set('prices', {
      schema: { version: 1, label: 'Prices', title: 'name', properties },
      items: priceItems,
    });
    sourceTaken.add('prices');
  }

  const footerSections = (inventory.footer || []).map((section, i) =>
    sectionOf(section, { page: 'footer', pageSlug: 'footer', sectionNo: i + 1 }),
  );

  const menu = [];
  const labels = {};
  const addMenu = (item, into) => {
    const id = makeId('mn', item.label || item.href || 'item', taken.mn);
    labels[id] = item.label || id;
    if (item.folder) {
      const children = [];
      for (const child of item.children || []) addMenu(child, children);
      into.push({ id, children });
      return;
    }
    const rec = { id };
    const link = linkOf(item.href, item.newTab);
    if (link?.page) rec.page = link.page;
    else if (link?.href) rec.href = link.href;
    else if (link?.file) rec.href = `/files/${link.file}`;
    else rec.href = item.href || '/';
    if (link?.newTab) rec.newTab = true;
    into.push(rec);
  };
  for (const item of inventory.header?.menu || []) addMenu(item, menu);

  const header = { version: 1, menu };
  const logoFile = mediaFile(inventory.header?.logo || inventory.site?.logoImageUrl);
  if (logoFile) header.logo = logoFile;
  if (inventory.header?.cta?.label) {
    header.cta = { show: true };
    const link = linkOf(inventory.header.cta.href, inventory.header.cta.newTab);
    if (link?.page) header.cta.page = link.page;
    else if (link?.href) header.cta.href = link.href;
    else header.cta.href = inventory.header.cta.href || '/';
    if (link?.newTab) header.cta.newTab = true;
  }
  if (inventory.header?.showSocial) header.socialIcons = true;
  const icon = String(inventory.header?.phoneMenuIcon || '');
  if (/^(doubleLine|twoLines|double-line|two-lines|doubleLineHamburger|hamburger)/i.test(icon))
    header.phoneToggle = { icon: 'lines' };

  const routes = { version: 1, routes: { '/404/': notFoundId }, redirects };
  for (const page of pages) {
    const route = page.path === '/' ? '/' : page.path.endsWith('/') ? page.path : `${page.path}/`;
    routes.routes[route] = page.id;
  }
  if (!routes.routes['/']) {
    const home = pages[0];
    if (home) routes.routes['/'] = home.id;
  }

  const theme = readJson(path.join(root, 'content', THEME), { version: 1 });
  const vars = tokens.palette?.variables || {};
  const palette = ['white', 'black', 'accent', 'lightAccent', 'darkAccent']
    .map((k) => vars[k])
    .filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  while (palette.length < 5) palette.push(theme.palette?.[palette.length] || '#888888');
  palette.sort((a, b) => lightnessOf(b) - lightnessOf(a));
  theme.version = 1;
  theme.palette = palette.slice(0, 5);

  const families = [];
  const weightsOf = (family) => {
    const seen = new Set();
    for (const viewport of ['desktop', 'phone']) {
      for (const row of tokens.type?.[viewport] || []) {
        if (fontFamilyOf(row.family) === family) seen.add(weightOf(row.weight));
      }
    }
    const font = tokens.fonts || {};
    for (const role of ['heading', 'body', 'nav']) {
      if (fontFamilyOf(font[role]?.family) === family || fontFamilyOf(font[role]?.computedFamily) === family)
        seen.add(weightOf(font[role].computedWeight || font[role].weight));
    }
    return [...seen].sort((a, b) => a - b);
  };
  for (const role of ['heading', 'body']) {
    const family = fontFamilyOf(tokens.fonts?.[role]?.computedFamily || tokens.fonts?.[role]?.family);
    const canonical = normalizeGoogleFont(family) || family;
    if (!canonical || googleFontError(canonical)) {
      if (family) note('theme', '', `font "${family}" is not a Google Fonts family`);
      continue;
    }
    if (families.some((f) => f.family === canonical)) continue;
    const weights = weightsOf(family);
    families.push({ family: canonical, weights: weights.length ? weights : [400] });
  }
  theme.typography = {
    ...(theme.typography || {}),
    families,
    fonts: {
      ...(theme.typography?.fonts || {}),
      display: families.find(
        (f) =>
          f.family ===
          (normalizeGoogleFont(fontFamilyOf(tokens.fonts?.heading?.computedFamily || tokens.fonts?.heading?.family)) ||
            fontFamilyOf(tokens.fonts?.heading?.computedFamily || tokens.fonts?.heading?.family)),
      )?.family,
      body: families.find(
        (f) =>
          f.family ===
          (normalizeGoogleFont(fontFamilyOf(tokens.fonts?.body?.computedFamily || tokens.fonts?.body?.family)) ||
            fontFamilyOf(tokens.fonts?.body?.computedFamily || tokens.fonts?.body?.family)),
      )?.family,
    },
  };
  if (!theme.typography.fonts.display) delete theme.typography.fonts.display;
  if (!theme.typography.fonts.body) delete theme.typography.fonts.body;

  const pageButtons = (tokens.buttons?.desktop || []).filter((b) => b.where === 'page');
  const button = pageButtons.sort((a, b) => (b.count || 0) - (a.count || 0))[0];
  if (button) {
    const height = pxOf(button.height) || 0;
    let radius = pxOf(button.borderRadius) || 0;
    if (height) radius = Math.min(radius, height / 2);
    const padX = ((pxOf(button.padding?.left) || 0) + (pxOf(button.padding?.right) || 0)) / 2;
    const padY = ((pxOf(button.padding?.top) || 0) + (pxOf(button.padding?.bottom) || 0)) / 2;
    theme.layout = {
      ...(theme.layout || {}),
      buttons: {
        ...(theme.layout?.buttons || {}),
        radius,
        paddingX: padX,
        paddingY: padY,
      },
    };
  }

  for (const row of inventory.embeds?.thirdParty || [])
    note('site', '', `third-party ${row.what}${row.id ? ` ${row.id}` : ''}`);
  for (const id of inventory.embeds?.trackingIds || []) note('site', '', `tracking id ${id}`);

  const contentRoot = path.join(root, 'content');
  const currentLangDir = langDirOf(root, lang);
  const targetLangDir = path.join(contentRoot, lang);
  if (currentLangDir !== targetLangDir && fs.existsSync(currentLangDir)) {
    fs.renameSync(currentLangDir, targetLangDir);
  }
  fs.mkdirSync(path.join(targetLangDir, 'pages'), { recursive: true });
  fs.mkdirSync(path.join(targetLangDir, 'sources'), { recursive: true });

  const keepPages = new Set(pages.map((p) => `${p.id}.json`));
  keepPages.add(`${notFoundId}.json`);
  for (const name of fs.readdirSync(path.join(targetLangDir, 'pages'))) {
    if (name.endsWith('.json') && !keepPages.has(name))
      fs.rmSync(path.join(targetLangDir, 'pages', name));
  }
  const keepSources = new Set();
  for (const id of sources.keys()) {
    keepSources.add(`${id}.json`);
    keepSources.add(`${id}.schema.json`);
  }
  if (fs.existsSync(path.join(targetLangDir, 'sources'))) {
    for (const name of fs.readdirSync(path.join(targetLangDir, 'sources'))) {
      if (name.endsWith('.json') && !keepSources.has(name))
        fs.rmSync(path.join(targetLangDir, 'sources', name));
    }
  }

  const site = readJson(path.join(contentRoot, SITE), { version: 1 });
  site.version = 1;
  site.url = httpsBase(inventory.source);
  site.lang = lang;
  const social = socialOf(inventory.site?.socialAccounts);
  if (social.length) site.social = social;
  else delete site.social;
  writeDoc(path.join(contentRoot, SITE), site);

  const langSite = readJson(path.join(targetLangDir, 'site.json'), { version: 1 });
  writeDoc(path.join(targetLangDir, 'site.json'), {
    version: 1,
    name: inventory.site?.siteTitle || langSite.name || '',
    titleTemplate: langSite.titleTemplate || '{page} | {site}',
    description: inventory.site?.siteDescription || langSite.description || '',
  });

  writeDoc(path.join(contentRoot, THEME), theme);
  writeDoc(path.join(contentRoot, HEADER), header);
  writeDoc(path.join(targetLangDir, 'header.json'), {
    version: 1,
    labels,
    ...(inventory.header?.cta?.label ? { cta: { label: inventory.header.cta.label } } : {}),
  });
  writeDoc(path.join(contentRoot, IMAGES), imagesDoc);
  writeDoc(path.join(contentRoot, ROUTES), routes);
  writeDoc(path.join(targetLangDir, FOOTER), { version: 1, sections: footerSections });
  if (!fs.existsSync(path.join(targetLangDir, STRINGS))) {
    const fallback = path.join(DEFAULT_CONTENT, 'en', STRINGS);
    if (fs.existsSync(fallback)) fs.copyFileSync(fallback, path.join(targetLangDir, STRINGS));
  }
  if (!fs.existsSync(path.join(contentRoot, ANIMATIONS))) {
    fs.copyFileSync(path.join(DEFAULT_CONTENT, ANIMATIONS), path.join(contentRoot, ANIMATIONS));
  }
  for (const page of pages) writeDoc(path.join(targetLangDir, pageFileOf(page.id)), page.doc);
  writeDoc(path.join(targetLangDir, pageFileOf(notFoundId)), {
    version: 1,
    kind: 'page',
    id: notFoundId,
    meta: { title: 'Not found', description: 'Page not found.' },
    sections: [
      {
        id: makeId('sec', 'notfound', taken.sec),
        widgets: [
          {
            id: makeId('wdg', 'notfound', taken.wdg),
            type: 'text',
            body: [
              { style: 'title', text: [{ t: 'Not found' }] },
              { style: 'paragraph', text: [{ t: 'This page does not exist.' }] },
            ],
          },
        ],
      },
    ],
  });
  for (const [id, source] of sources) {
    writeDoc(path.join(targetLangDir, sourceFile(id)), { version: 1, items: source.items });
    writeDoc(path.join(targetLangDir, schemaFile(id)), source.schema);
  }

  const notesText = [
    '# Draft notes',
    '',
    ...notes.map((n) => `- ${n.page}${n.section ? ` section ${n.section}` : ''}: ${n.text}`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(inventoryDir, 'draft-notes.md'), notesText);

  const problems = await checkContentOf(root);
  for (const problem of problems) console.error(problem);
  return problems.length ? 1 : 0;
}
