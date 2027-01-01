import {
  extractEmbeds,
  isFilePath,
  isSquarespace,
  isVersion70,
  isVersion71,
  normalizePath,
  parseHeader,
  parseHtml,
  parsePage,
  parseSiteJson,
  parseSitemap,
  queryAll,
  resolveUrl,
  sameHost,
  systemMark,
} from './parse.mjs';

const REDIRECT = new Set([301, 302, 303, 307, 308]);
const BASE_REDIRECT = new Set([301, 302, 307, 308]);

export async function fetchManual(url, headers = {}) {
  const res = await fetch(url, { redirect: 'manual', headers });
  const buf = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status,
    location: res.headers.get('location') || '',
    headers: res.headers,
    buf,
    text: buf.toString('utf8'),
    url,
  };
}

function absUrl(base, path) {
  return new URL(path, base.endsWith('/') ? base : `${base}/`).href;
}

function pagePath(url, baseUrl) {
  const path = normalizePath(new URL(url, baseUrl).pathname);
  return path === '/home/' ? '/' : path;
}

async function resolveBase(startUrl) {
  let current = startUrl;
  const first = await fetchManual(current);
  if (BASE_REDIRECT.has(first.status) && first.location) {
    const next = resolveUrl(first.location, current);
    if (next && next.host !== new URL(current).host && normalizePath(next.pathname) === '/') {
      current = `${new URL(current).protocol}//${next.host}/`;
    }
  }
  const base = new URL(current);
  base.pathname = '/';
  base.search = '';
  base.hash = '';
  return { baseUrl: base.href, first };
}

function skipRecord(path, extra) {
  return { path, ...extra };
}

export async function crawlSite({ startUrl, probe = [], maxPages = 200 }) {
  let resolved;
  try {
    resolved = await resolveBase(startUrl);
  } catch (err) {
    const error = new Error(`unreachable site: ${startUrl}`);
    error.cause = err;
    throw error;
  }
  const { baseUrl } = resolved;
  const homeUrl = absUrl(baseUrl, '/');
  let homeFetch;
  try {
    homeFetch = await fetchManual(homeUrl);
  } catch (err) {
    const error = new Error(`unreachable site: ${startUrl}`);
    error.cause = err;
    throw error;
  }
  if (REDIRECT.has(homeFetch.status) && homeFetch.location) {
    const next = resolveUrl(homeFetch.location, homeUrl);
    if (next) homeFetch = await fetchManual(next.href);
  }
  if (homeFetch.status !== 200) {
    throw new Error(`unreachable site: ${startUrl}`);
  }
  if (!isSquarespace(homeFetch.text)) {
    const err = new Error(`not a Squarespace site: ${startUrl}`);
    err.exitCode = 2;
    throw err;
  }
  const homeRoot = parseHtml(homeFetch.text);
  if (!isVersion71(homeRoot) && isVersion70(homeRoot)) {
    const err = new Error(`Squarespace 7.0 is not supported: ${startUrl}`);
    err.exitCode = 2;
    throw err;
  }

  let siteJson = {};
  try {
    const jsonFetch = await fetchManual(absUrl(baseUrl, '/?format=json'));
    if (jsonFetch.status === 200) siteJson = JSON.parse(jsonFetch.text);
  } catch {
    siteJson = {};
  }

  let sitemap = [];
  try {
    const sm = await fetchManual(absUrl(baseUrl, '/sitemap.xml'));
    if (sm.status === 200) sitemap = parseSitemap(sm.text, baseUrl);
  } catch {
    sitemap = [];
  }

  const queue = [];
  const queued = new Set();
  const enqueue = (path, from) => {
    const norm = normalizePath(path);
    const ident = norm === '/home/' ? '/' : norm;
    if (from) {
      if (!linkedFrom.has(ident)) linkedFrom.set(ident, new Set());
      linkedFrom.get(ident).add(from === '/home/' ? '/' : from);
    }
    if (queued.has(norm)) return;
    queued.add(norm);
    queue.push(norm);
  };
  const linkedFrom = new Map();
  enqueue('/');
  for (const path of sitemap) enqueue(path);

  const pages = [];
  const redirects = [];
  const skipped = [];
  const aliases = [];
  const raw = new Map();
  const downloads = new Map();
  const fetched = new Set();
  let parsedHome = null;
  let sawHomeAlias = false;

  const recordDownload = (href, usedOn) => {
    const url = resolveUrl(href, baseUrl);
    if (!url) return;
    const key = `${url.host}${url.pathname}`;
    if (!downloads.has(key)) downloads.set(key, { source: url.href, usedOn: [] });
    if (!downloads.get(key).usedOn.includes(usedOn)) downloads.get(key).usedOn.push(usedOn);
  };

  while (queue.length) {
    const path = queue.shift();
    if (path === '/cart/' || path === '/search/') {
      skipped.push(skipRecord(path, { status: 200, note: 'system' }));
      continue;
    }
    if (isFilePath(path)) continue;
    if (pages.length >= maxPages) {
      skipped.push(skipRecord(path, { note: 'over --max-pages' }));
      continue;
    }
    const url = absUrl(baseUrl, path);
    let got;
    try {
      got = path === '/' && homeFetch.status === 200 ? homeFetch : await fetchManual(url);
    } catch {
      skipped.push(skipRecord(path, { note: 'unreachable' }));
      continue;
    }
    fetched.add(path);
    if (REDIRECT.has(got.status)) {
      const target = resolveUrl(got.location, url);
      const to = target
        ? sameHost(target.href, baseUrl)
          ? pagePath(target.href, baseUrl)
          : target.href
        : got.location;
      redirects.push({ from: path, status: got.status, to });
      if (target && sameHost(target.href, baseUrl) && !isFilePath(target.pathname))
        enqueue(pagePath(target.href, baseUrl), path);
      continue;
    }
    if (got.status !== 200) {
      skipped.push(skipRecord(path, { status: got.status }));
      continue;
    }
    if (path === '/home/') {
      sawHomeAlias = true;
      raw.set('/home/', got.text);
      continue;
    }
    raw.set(path, got.text);
    const parsed = parsePage(got.text, url, baseUrl);
    if (path === '/') parsedHome = parsed;
    for (const link of parsed.page.links) enqueue(link, path);
    for (const file of parsed.page.downloads) recordDownload(file, path);
    const rec = {
      path,
      inSitemap: sitemap.includes(path) || (path === '/' && sitemap.includes('/home/')),
      linkedFrom: [...(linkedFrom.get(path) || [])],
      seo: parsed.page.seo,
      sections: parsed.page.sections,
    };
    const mark = systemMark(path);
    if (mark) rec.system = mark;
    if (parsed.page.blog) rec.blog = parsed.page.blog;
    rec._footer = parsed.page.footer;
    rec._images = parsed.page.images;
    rec._root = parsed.root;
    pages.push(rec);
  }

  if ((sawHomeAlias || fetched.has('/home/')) && pages.some((p) => p.path === '/')) {
    aliases.push({ from: '/home/', to: '/' });
  }
  const home = pages.find((p) => p.path === '/');
  if (home) home.inSitemap = sitemap.includes('/') || sitemap.includes('/home/');

  for (const probePath of probe) {
    const path = normalizePath(probePath);
    const url = absUrl(baseUrl, path);
    let got;
    try {
      got = await fetchManual(url);
    } catch {
      skipped.push(skipRecord(path, { note: 'probed, no redirect' }));
      continue;
    }
    if (REDIRECT.has(got.status)) {
      const target = resolveUrl(got.location, url);
      const to = target
        ? sameHost(target.href, baseUrl)
          ? pagePath(target.href, baseUrl)
          : target.href
        : got.location;
      redirects.push({ from: path, status: got.status, to, probed: true });
    } else skipped.push(skipRecord(path, { status: got.status, note: 'probed, no redirect' }));
  }

  const header = parsedHome ? parseHeader(parsedHome.root, homeUrl, baseUrl) : null;
  const footer = home?._footer || [];
  const embeds = parsedHome
    ? extractEmbeds(homeFetch.text, parsedHome.root)
    : { thirdParty: [], trackingIds: [] };
  const site = parseSiteJson(siteJson, home?.seo);

  const imageSources = [];
  const addImage = (source, usedOn, alt = '') => {
    if (!source) return;
    imageSources.push({ source, usedOn, alt });
  };
  if (header?.logo) addImage(header.logo, '/', '');
  if (site.logoImageUrl) addImage(site.logoImageUrl, '/', '');
  for (const page of pages) {
    for (const section of [...page.sections, ...(page._footer || [])]) {
      if (section.background?.image)
        addImage(section.background.image, page.path, section.background.filename);
      for (const block of section.blocks) {
        if (block.kind === 'image') addImage(block.source, page.path, block.alt);
        if (block.kind === 'gallery')
          for (const img of block.images) addImage(img.source, page.path, img.alt);
        if (block.kind === 'list')
          for (const item of block.items)
            if (item.image) addImage(item.image.source, page.path, item.image.alt);
        if (block.kind === 'code') {
          const codeRoot = parseHtml(block.html);
          for (const img of queryAll(codeRoot, 'img')) {
            addImage(
              img.attrs['data-src'] || img.attrs['data-image'] || img.attrs.src,
              page.path,
              img.attrs.alt || '',
            );
          }
        }
      }
    }
    for (const src of page._images || []) addImage(src, page.path, '');
  }

  for (const page of pages) {
    delete page._footer;
    delete page._images;
    delete page._root;
  }

  return {
    baseUrl,
    site,
    sitemap,
    header,
    footer,
    pages,
    redirects,
    aliases,
    skipped,
    embeds,
    raw,
    imageSources,
    downloads: [...downloads.values()],
  };
}
