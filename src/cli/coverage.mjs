import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  collectInventory,
  collectSite,
  followRedirect,
  hashDistance,
  imageHash,
  listMedia,
  normalizeTarget,
  normalizeText,
  pagePathOf,
  readJson,
  resolveSiteLink,
  sentencePieces,
  stripCss,
  stripLead,
} from './squarespace/coverage-collect.mjs';

const USAGE = 'usage: ewcms coverage [--inventory <dir>] [--json <file>] [--root <dir>]';

function fail(message) {
  console.error(message);
  return 2;
}

function parseCoverageArgs(argv) {
  return parseArgs({
    args: argv,
    options: {
      inventory: { type: 'string' },
      json: { type: 'string' },
      root: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  });
}

function haystackOf(texts) {
  const units = texts.map((text) => normalizeText(text)).filter(Boolean);
  return { units, joined: units.join(' ') };
}

function foundIn(hay, needle) {
  const want = stripLead(stripCss(needle));
  if (!want) return true;
  if (hay.units.some((unit) => unit === want || unit.includes(want) || stripLead(unit) === want))
    return true;
  if (hay.joined.includes(want)) return true;
  const pieces = sentencePieces(needle);
  if (pieces.length > 1 && pieces.every((piece) => foundIn(hay, piece))) return true;
  return false;
}

function tableFound(hay, text, tables) {
  const want = normalizeText(stripCss(text));
  const table = (tables || []).find((row) => normalizeText(row.text) === want);
  return Boolean(table?.cells?.length) && table.cells.every((cell) => foundIn(hay, cell));
}

function siteHaystacks(site) {
  const byPage = new Map();
  for (const page of site.pages) byPage.set(page.path, haystackOf(page.texts));
  byPage.set('footer', haystackOf(site.footer.texts));
  const all = haystackOf([
    ...site.pages.flatMap((page) => page.texts),
    ...site.footer.texts,
    ...site.header.texts,
  ]);
  return { byPage, all };
}

function findElsewhere(byPage, needle, except) {
  for (const [page, hay] of byPage) {
    if (page === except) continue;
    if (foundIn(hay, needle)) return page;
  }
  return '';
}

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

function ratio(found, total) {
  return `${found}/${total}`;
}

async function loadSharp() {
  try {
    return (await import('sharp')).default;
  } catch {
    return null;
  }
}

function isSvg(name) {
  return /\.svg$/i.test(name);
}

async function matchImages({ inventoryDir, liveImages, site, sharp }) {
  const mediaNames = listMedia(site.mediaDir);
  const siteHashes = new Map();
  const siteBytes = new Map();
  for (const name of mediaNames) {
    const file = path.join(site.mediaDir, name);
    siteBytes.set(name, fs.readFileSync(file));
    if (!isSvg(name) && sharp) {
      try {
        siteHashes.set(name, await imageHash(sharp, file));
      } catch {
        // unreadable
      }
    }
  }
  const rows = [];
  for (const img of liveImages) {
    const liveFile = path.join(inventoryDir, 'media', img.file);
    const rec = { source: img.source, file: img.file, match: '', unused: false, missing: true };
    if (!fs.existsSync(liveFile)) {
      rows.push(rec);
      continue;
    }
    let matched = '';
    if (isSvg(img.file) || isSvg(liveFile)) {
      const liveBytes = fs.readFileSync(liveFile);
      const hits = mediaNames.filter((name) => siteBytes.get(name)?.equals(liveBytes));
      matched = hits.find((name) => site.referenced.has(name)) || hits[0] || '';
    } else if (sharp) {
      let liveHash;
      try {
        liveHash = await imageHash(sharp, liveFile);
      } catch {
        liveHash = null;
      }
      if (liveHash) {
        const hits = mediaNames.filter((name) => hashDistance(liveHash, siteHashes.get(name)) <= 6);
        matched = hits.find((name) => site.referenced.has(name)) || hits[0] || '';
      }
    }
    if (matched) {
      rec.match = matched;
      rec.missing = false;
      rec.unused = !site.referenced.has(matched);
    }
    rows.push(rec);
  }
  return rows;
}

function addResolved(out, link, site, opts) {
  const resolved = typeof link === 'string' ? link : resolveSiteLink(link, site.routes);
  const norm = normalizeTarget(resolved, opts);
  if (norm) out.add(norm);
}

function siteLinkSets(site, linkOpts) {
  const byPage = new Map();
  for (const page of site.pages) {
    const set = new Set();
    for (const link of page.links) addResolved(set, link, site, linkOpts);
    byPage.set(page.path, set);
  }
  const footer = new Set();
  for (const link of site.footer.links) addResolved(footer, link, site, linkOpts);
  const menu = new Set();
  for (const item of site.menu) {
    if (item.page) addResolved(menu, { page: item.page }, site, linkOpts);
    else if (item.file) addResolved(menu, { file: item.file }, site, linkOpts);
    else if (item.href) addResolved(menu, item.href, site, linkOpts);
  }
  const cta = site.headerDoc?.cta;
  if (cta?.page) addResolved(menu, { page: cta.page }, site, linkOpts);
  else if (cta?.href) addResolved(menu, cta.href, site, linkOpts);
  else if (cta?.file) addResolved(menu, { file: cta.file }, site, linkOpts);
  return { byPage, footer, menu };
}

function liveRedirects(site) {
  return [...(site.routes.redirects || [])];
}

export async function coverage(root, argv = []) {
  let parsed;
  try {
    parsed = parseCoverageArgs(argv);
  } catch {
    return fail(USAGE);
  }
  const { values } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const siteRoot = values.root ? path.resolve(values.root) : root;
  const inventoryDir = values.inventory
    ? path.resolve(values.inventory)
    : path.join(siteRoot, 'import', 'squarespace');
  const inventoryFile = path.join(inventoryDir, 'inventory.json');
  if (!fs.existsSync(inventoryFile))
    return fail(`no inventory in ${inventoryDir}: run ewcms import squarespace <url> first`);
  const inventory = readJson(inventoryFile, null);
  if (!inventory)
    return fail(`no inventory in ${inventoryDir}: run ewcms import squarespace <url> first`);

  const live = collectInventory(inventory);
  const site = collectSite(siteRoot);
  const hays = siteHaystacks(site);
  const routeSet = new Set(site.pages.map((page) => page.path));
  const redirects = [
    ...(inventory.aliases || []),
    ...(inventory.redirects || []),
    ...(site.routes.redirects || []),
  ];
  const linkOpts = { files: live.files, source: inventory.source, redirects };

  const missingPages = [];
  for (const page of live.pages) {
    if (!routeSet.has(page.path) && !(page.path === '/' && routeSet.has('/')))
      missingPages.push({ path: page.path, reason: 'missing page' });
  }

  const textRows = [];
  for (const page of live.pages) {
    const hay = hays.byPage.get(page.path) || haystackOf([]);
    for (const text of page.texts) {
      if (foundIn(hay, text) || tableFound(hay, text, page.tables)) {
        textRows.push({ page: page.path, text, status: 'found' });
        continue;
      }
      const elsewhere = findElsewhere(hays.byPage, text, page.path);
      if (elsewhere) {
        textRows.push({ page: page.path, text, status: `found on ${elsewhere}` });
        continue;
      }
      textRows.push({ page: page.path, text, status: 'missing' });
    }
  }
  const footerHay = hays.byPage.get('footer') || haystackOf([]);
  const footerRows = [];
  for (const text of live.footerTexts) {
    if (foundIn(footerHay, text) || tableFound(footerHay, text, live.footerTables))
      footerRows.push({ page: 'footer', text, status: 'found' });
    else footerRows.push({ page: 'footer', text, status: 'missing' });
  }

  const sharp = await loadSharp();
  const imageRows = await matchImages({
    inventoryDir,
    liveImages: live.images,
    site,
    sharp,
  });

  const siteLinks = siteLinkSets(site, linkOpts);
  const linkRows = [];
  for (const row of live.links) {
    const target = normalizeTarget(row.href, linkOpts);
    const pool =
      row.page === 'footer'
        ? siteLinks.footer
        : row.page === 'menu'
          ? siteLinks.menu
          : siteLinks.byPage.get(row.page) || new Set();
    const found = Boolean(target) && pool.has(target);
    linkRows.push({ page: row.page, href: row.href, target, status: found ? 'found' : 'missing' });
  }

  const seoRows = [];
  for (const page of live.pages) {
    const sitePage = site.pages.find((row) => row.path === page.path);
    const titleOk =
      Boolean(sitePage) &&
      normalizeText(sitePage.meta?.title || '') === normalizeText(page.seo.title);
    const descOk =
      Boolean(sitePage) &&
      normalizeText(sitePage.meta?.description || '') === normalizeText(page.seo.description);
    seoRows.push({
      page: page.path,
      title: page.seo.title,
      description: page.seo.description,
      titleStatus: !page.seo.title || titleOk ? 'found' : 'missing',
      descriptionStatus: !page.seo.description || descOk ? 'found' : 'missing',
    });
  }

  const siteRedirects = liveRedirects(site);
  const redirectRows = [];
  for (const row of live.redirects) {
    const from = pagePathOf(row.from);
    const want = normalizeTarget(row.to, { redirects: siteRedirects });
    const hit = siteRedirects.find((item) => pagePathOf(item.from) === from);
    const got = hit
      ? normalizeTarget(followRedirect(hit.to, siteRedirects), { redirects: siteRedirects })
      : '';
    const found =
      Boolean(hit) &&
      (got === want || pagePathOf(hit.to) === pagePathOf(row.to) || hit.to === row.to);
    redirectRows.push({ from: row.from, to: row.to, status: found ? 'found' : 'missing' });
  }

  const menuRows = [];
  for (const item of live.menu) {
    const label = normalizeText(item.label);
    const target = item.href ? normalizeTarget(item.href, linkOpts) : '';
    const hit = site.menu.find((row) => normalizeText(row.label) === label);
    const ctaLabel = normalizeText(site.headerLang?.cta?.label || '');
    let found = Boolean(hit);
    if (item.cta) found = ctaLabel === label;
    if (found && target && !item.cta) {
      const got = hit.page
        ? normalizeTarget(resolveSiteLink({ page: hit.page }, site.routes), linkOpts)
        : normalizeTarget(hit.href, linkOpts);
      found = !target || got === target;
    }
    if (found && item.cta && target) {
      const cta = site.headerDoc?.cta || {};
      const got = cta.page
        ? normalizeTarget(resolveSiteLink({ page: cta.page }, site.routes), linkOpts)
        : normalizeTarget(cta.href, linkOpts);
      found = got === target;
    }
    menuRows.push({
      label: item.label,
      href: item.href,
      status: found ? 'found' : 'missing',
    });
  }

  const textFound = textRows.filter((row) => row.status !== 'missing').length;
  const footerFound = footerRows.filter((row) => row.status !== 'missing').length;
  const imageFound = imageRows.filter((row) => !row.missing).length;
  const linkFound = linkRows.filter((row) => row.status !== 'missing').length;
  const seoItems = seoRows.flatMap((row) => [row.titleStatus, row.descriptionStatus]);
  const seoFound = seoItems.filter((status) => status !== 'missing').length;
  const redirectFound = redirectRows.filter((row) => row.status !== 'missing').length;
  const menuFound = menuRows.filter((row) => row.status !== 'missing').length;
  const pagesFound = live.pages.length - missingPages.length;

  const summary = {
    pages: { found: pagesFound, total: live.pages.length },
    text: { found: textFound, total: textRows.length },
    footer: { found: footerFound, total: footerRows.length },
    images: { found: imageFound, total: imageRows.length },
    links: { found: linkFound, total: linkRows.length },
    seo: { found: seoFound, total: seoItems.length },
    redirects: { found: redirectFound, total: redirectRows.length },
    menu: { found: menuFound, total: menuRows.length },
  };

  const report = {
    summary,
    missingPages,
    text: [...textRows, ...footerRows].filter((row) => row.status !== 'found'),
    images: imageRows,
    links: linkRows.filter((row) => row.status !== 'found'),
    seo: seoRows.filter((row) => row.titleStatus !== 'found' || row.descriptionStatus !== 'found'),
    redirects: redirectRows.filter((row) => row.status !== 'found'),
    menu: menuRows.filter((row) => row.status !== 'found'),
    skipped: live.skipped,
  };

  const lines = [
    `pages ${ratio(summary.pages.found, summary.pages.total)}`,
    `text ${ratio(summary.text.found, summary.text.total)}`,
    `footer ${ratio(summary.footer.found, summary.footer.total)}`,
    `images ${ratio(summary.images.found, summary.images.total)}`,
    `links ${ratio(summary.links.found, summary.links.total)}`,
    `seo ${ratio(summary.seo.found, summary.seo.total)}`,
    `redirects ${ratio(summary.redirects.found, summary.redirects.total)}`,
    `menu ${ratio(summary.menu.found, summary.menu.total)}`,
  ];
  if (live.skipped.length)
    lines.push(`skipped ${live.skipped.map((row) => `${row.path} (${row.system})`).join(', ')}`);

  const grouped = new Map();
  const add = (page, line) => {
    if (!grouped.has(page)) grouped.set(page, []);
    grouped.get(page).push(line);
  };
  for (const row of missingPages) add(row.path, 'missing page');
  for (const row of textRows) {
    if (row.status === 'missing') add(row.page, `missing text: ${escapeCell(row.text)}`);
    else if (row.status !== 'found') add(row.page, `${row.status}: ${escapeCell(row.text)}`);
  }
  for (const row of footerRows) {
    if (row.status === 'missing') add('footer', `missing text: ${escapeCell(row.text)}`);
  }
  for (const row of imageRows) {
    if (row.missing) add('images', `missing image: ${escapeCell(row.file)}`);
    else if (row.unused)
      add('images', `unused: ${escapeCell(row.file)} → ${escapeCell(row.match)}`);
    else add('images', `matched: ${escapeCell(row.file)} → ${escapeCell(row.match)}`);
  }
  for (const row of linkRows) {
    if (row.status === 'missing') add(row.page, `missing link: ${escapeCell(row.href)}`);
  }
  for (const row of seoRows) {
    if (row.titleStatus === 'missing') add(row.page, `missing seo title: ${escapeCell(row.title)}`);
    if (row.descriptionStatus === 'missing')
      add(row.page, `missing seo description: ${escapeCell(row.description)}`);
  }
  for (const row of redirectRows) {
    if (row.status === 'missing')
      add('redirects', `missing redirect: ${escapeCell(row.from)} → ${escapeCell(row.to)}`);
  }
  for (const row of menuRows) {
    if (row.status === 'missing')
      add(
        'menu',
        `missing menu: ${escapeCell(row.label)}${row.href ? ` → ${escapeCell(row.href)}` : ''}`,
      );
  }

  const missing =
    missingPages.length +
    textRows.filter((row) => row.status === 'missing').length +
    footerRows.filter((row) => row.status === 'missing').length +
    imageRows.filter((row) => row.missing).length +
    linkRows.filter((row) => row.status === 'missing').length +
    seoRows.filter((row) => row.titleStatus === 'missing' || row.descriptionStatus === 'missing')
      .length +
    redirectRows.filter((row) => row.status === 'missing').length +
    menuRows.filter((row) => row.status === 'missing').length;

  for (const [page, items] of grouped) {
    const visible = items.filter((line) => !line.startsWith('matched:'));
    if (!visible.length) continue;
    lines.push('', page);
    for (const item of visible) lines.push(`  ${item}`);
  }

  console.log(lines.join('\n'));
  if (values.json) {
    fs.mkdirSync(path.dirname(path.resolve(values.json)), { recursive: true });
    fs.writeFileSync(path.resolve(values.json), `${JSON.stringify(report, null, 2)}\n`);
  }
  return missing ? 1 : 0;
}
