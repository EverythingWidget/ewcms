import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import {
  HEADER,
  LANG_HEADER,
  LANG_ROUTES,
  ROUTES,
  PATH_PARAMS,
  cleanSlug,
  isPattern,
  hasParam,
  isTemplate,
  paramsOf,
  slugOfPage,
  slugProblem,
  VERSION,
  itemsOf,
  isSlug,
  pageFile,
  pageFileOf,
  schemaFile,
  sourceFile,
  contentFromFiles,
} from '../../render/content/files.js';
import { schemaOf } from '../../render/content/schemas.js';
import { tableOf, withRoutes } from '../../render/content/route-table.js';
import { NAMED_VIEWS, getRoutes, pathOfId, titleCase } from '../../render/content/routes.js';
import {
  readContentDir,
  contentFilePath,
  readContentFile,
  writeFileAtomic,
} from '../../node/content.mjs';
import { set as setAt } from '../lib/pointer.js';
import { linkPage, linksTo, menuIds, pageSlugProblem, titleOf, unlinkPage } from '../lib/pages.js';
import {
  moveLinks,
  moveRedirects,
  pageMoves,
  pathKey,
  pruneRedirects,
  redirectsOf,
  renameParam,
  sitePaths,
} from '../../render/content/redirects.js';
import { omitDefaults } from '../../render/theme/defaults.js';
import { newWidget, newSection } from '../../render/layout/index.js';
import { eachWidget, newId } from '../../render/layout/ids.js';
import { sourceOf } from '../../render/layout/source.js';
import { defaultWhere, rulesOf } from '../../render/content/query.js';
import { contentDirOf, otherLabelsGone } from './local-data-layer.mjs';
import { languageRoutes, otherLanguagePaths } from '../../node/content.mjs';
import { loadSiteConfig } from '../../node/site-config.mjs';

const HEAD_ROW = 17;

const PROTECTED = new Set(['home', '404']);

export function pagesOp(
  root,
  { op, id: pid, slug, title, source, key, redirect, before: beforePid, menuParent, lang, from } = {},
  onWrite = () => {},
) {
  const abs = (file) => contentFilePath(root, file, lang);
  const fail = (status, error) => ({ status, body: { error } });
  if (!['add', 'slug', 'order', 'delete', 'duplicate', 'home', 'translate'].includes(op))
    return fail(400, `Unknown pages op "${op ?? ''}"`);
  if (op === 'translate') return translateOp();
  function translateOp() {
    const to = lang;
    const srcLang = from || loadSiteConfig(root).languages[0];
    if (!pid) return fail(400, 'No page to translate');
    if (!to) return fail(400, 'Pick the language to create');
    const src = contentFilePath(root, pageFileOf(pid), srcLang);
    const dest = contentFilePath(root, pageFileOf(pid), to);
    if (!fs.existsSync(src)) return fail(404, `No page "${pid}"`);
    if (fs.existsSync(dest)) return fail(400, `The ${to} version already exists`);
    let data;
    try {
      data = JSON.parse(fs.readFileSync(src, 'utf8'));
    } catch (err) {
      return fail(400, `Fix the content first: ${err.message}`);
    }
    onWrite();
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    writeFileAtomic(dest, formatJSON(omitDefaults(pageFileOf(pid), data)));
    return { status: 200, body: { ok: true, id: pid, created: [pageFileOf(pid)], removed: [] } };
  }
  let before;
  try {
    before = readContentDir(root, lang);
  } catch (err) {
    return fail(400, `Fix the content first: ${err.message}`);
  }
  const table = tableOf(before);
  // the other languages' paths before the op: a rename moves them too (redirects follow)
  const multilingual = loadSiteConfig(root).languages.length > 1;
  const otherBefore = multilingual ? otherRoutePaths(root, lang) : new Map();
  const otherPathsBefore = multilingual ? otherLanguagePaths(root, lang) : [];
  const done = (body) => ({
    status: 200,
    body: { ok: true, created: [], removed: [], ...body, ...keepRedirects() },
  });
  const isPage = (p) =>
    typeof p === 'string' && table.keyOf.has(p) && fs.existsSync(abs(pageFileOf(p)));
  const slugNow = isPage(pid) ? table.keyOf.get(pid) : undefined;
  const own = (key) => table.pages.find((r) => r.key === key);
  // a [param] page under a [param] page lives in it (its pages are per outer item): they go together
  const withNested = (key) => [
    key,
    ...(hasParam(key)
      ? table.pages.filter((r) => r.key.startsWith(`${key}/`)).map((r) => r.key)
      : []),
  ];
  const movesOf = (pairs) =>
    new Map(pairs.flatMap(([from, to]) => [...pageMoves(before, { id: from, ...to })]));
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(abs(file)), { recursive: true });
    writeFileAtomic(abs(file), formatJSON(omitDefaults(file, data)));
  };

  let plan = null;
  const changed = new Set();
  const writeData = (file, data) => {
    write(file, data);
    changed.add(file);
  };
  const readJSON = (file) => {
    try {
      return JSON.parse(fs.readFileSync(abs(file), 'utf8'));
    } catch {
      return null;
    }
  };
  const routesNow = () => [...tableOf({ [ROUTES]: readJSON(ROUTES) }).pages];
  const writeRoutes = (pages) => writeData(ROUTES, withRoutes(readJSON(ROUTES), { pages }));
  // a new page goes last (before 404): the Pages list's order is routes.json's
  const addRoute = (route) => {
    const pages = routesNow();
    const at = pages.findIndex((r) => r.key === '404');
    pages.splice(at < 0 ? pages.length : at, 0, route);
    writeRoutes(pages);
  };
  function applyPlan() {
    const byFile = {};
    for (const e of plan.edits) (byFile[e.file] ||= []).push(e);
    for (const [file, edits] of Object.entries(byFile)) {
      const data = JSON.parse(fs.readFileSync(abs(file), 'utf8'));
      for (const e of edits) setAt(data, e.parts, e.value);
      writeData(file, data);
    }
  }
  function keepRedirects() {
    let after;
    try {
      after = readContentDir(root, lang);
    } catch {
      return {};
    }
    const old = redirectsOf(after);
    const otherMoves = new Map();
    if (multilingual && ['slug', 'home'].includes(op)) {
      const now = otherRoutePaths(root, lang);
      for (const [key, from] of otherBefore) {
        const to = now.get(key);
        if (to && to !== from) otherMoves.set(from, to);
      }
    }
    const moves = new Map([...(plan?.moves || []), ...otherMoves]);
    const moved = moves.size
      ? moveRedirects(old, moves, { add: !plan?.noRedirect })
      : { list: old, added: [] };
    const otherPaths = multilingual ? otherLanguagePaths(root, lang) : [];
    const { list, pruned } = pruneRedirects(moved.list, sitePaths(after, otherPaths));
    if (JSON.stringify(list) !== JSON.stringify(old))
      writeData(ROUTES, withRoutes(after[ROUTES], { redirects: list }));
    return {
      changed: [...changed],
      links: plan?.edits.length ?? 0,
      broken: plan?.broken ?? 0,
      added: moved.added,
      pruned,
    };
  }
  const keepView = (from, file) => {
    const data = readJSON(file);
    if (data && NAMED_VIEWS[from] && !data.view)
      writeData(file, { ...data, view: NAMED_VIEWS[from] });
  };
  const hasSource = (s) => isSlug(s) && fs.existsSync(abs(sourceFile(s)));
  const badKey = (k) => k !== undefined && (typeof k !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(k));

  const newPageId = () =>
    newId(
      'pag',
      new Set(
        Object.values(before)
          .map((d) => d?.id)
          .filter(Boolean),
      ),
    );

  if (op === 'add') return addOp();
  if (slugNow === undefined) return fail(404, `No page "${pid ?? ''}"`);
  if (op === 'order') return orderOp();
  if (op === 'duplicate') return duplicateOp();
  if (op === 'home') return homeOp();
  if (PROTECTED.has(slugNow)) return fail(400, `${slugNow}’s slug is fixed: it can’t change or go`);
  if (op === 'slug') return slugOp();
  return deleteOp();

  function addOp() {
    const to = cleanSlug(slug);
    const bad = pageSlugProblem(to, before);
    if (bad) return fail(400, bad);
    const pid = newPageId();
    const file = pageFileOf(pid);
    const ids = new Set();
    if (isTemplate(to)) {
      if (!hasSource(source)) return fail(400, `No source "${source ?? ''}"`);
      if (badKey(key)) return fail(400, `"${key}" is not a property name`);
      onWrite();
      const main = itemListWidget(root, source, ids, paramsOf(to), key, lang);
      writeData(file, {
        version: VERSION,
        kind: 'page',
        id: pid,
        main: main.id,
        sections: [{ ...newSection(ids, [main]), height: 'full', width: 'full' }],
      });
      addRoute({ path: pathOfId(to), key: to, pid, source });
      return done({ id: pid, slug: to, created: [file] });
    }
    const t = String(title || '').trim() || titleCase(to.split('/').at(-1));
    onWrite();
    const heading = {
      ...newWidget('text', ids, { row: HEAD_ROW, rows: 1 }),
      body: [{ style: 'title', text: [{ t }] }],
    };
    writeData(file, {
      version: VERSION,
      kind: 'page',
      id: pid,
      curtainText: t,
      sections: [newSection(ids, [heading])],
      meta: { title: t },
    });
    addRoute({ path: pathOfId(to), key: to, pid });
    if (menuParent !== undefined && menuParent !== null) {
      const nav = readJSON(HEADER) || { version: VERSION, header: [] };
      const id = newId('mn', menuIds(nav));
      const next = linkPage(nav, pid, id, menuParent);
      if (JSON.stringify(next) !== JSON.stringify(nav)) {
        writeData(HEADER, next);
        if (menuIds(next).has(id)) {
          const langNav = readJSON(LANG_HEADER) || { version: VERSION, labels: {} };
          writeData(LANG_HEADER, {
            ...langNav,
            labels: { ...(langNav.labels || {}), [id]: t },
          });
        }
      }
    }
    return done({ id: pid, slug: to, created: [file] });
  }

  function orderOp() {
    const pages = routesNow();
    const at = pages.findIndex((r) => r.key === slugNow);
    const [moved] = pages.splice(at, 1);
    const to = beforePid == null ? pages.length : pages.findIndex((r) => r.pid === beforePid);
    if (to < 0) return fail(400, `No page "${beforePid}" to put it before`);
    pages.splice(to, 0, moved);
    onWrite();
    writeRoutes(pages);
    return done({ id: pid });
  }

  /**
   * A duplicated page: its sections and widgets get fresh sec-/wdg- ids, not used in any
   * file of the language, and the page's references to them (its "main" widget, the widgets
   * others follow: layout base/phone link.to) point at the new ids. A synced section reference
   * keeps its "synced" id and gets a new placement id only.
   */
  function withFreshIds(data) {
    const copy = structuredClone(data);
    const taken = new Set();
    const collect = (v) => {
      if (Array.isArray(v)) v.forEach(collect);
      else if (v && typeof v === 'object') {
        if (typeof v.id === 'string') taken.add(v.id);
        for (const x of Object.values(v)) collect(x);
      }
    };
    for (const d of Object.values(before)) collect(d);
    const renamed = new Map();
    const mint = (kind, was) => {
      const id = newId(kind, taken);
      if (typeof was === 'string') renamed.set(was, id);
      return id;
    };
    for (const s of Array.isArray(copy.sections) ? copy.sections : []) {
      if (!s || typeof s !== 'object') continue;
      if (s.id) s.id = mint('sec', s.id);
      if (s.synced) continue;
      for (const w of Array.isArray(s.widgets) ? s.widgets : [])
        if (w?.id) w.id = mint('wdg', w.id);
    }
    const now = (id) => renamed.get(id) ?? id;
    if (typeof copy.main === 'string') copy.main = now(copy.main);
    for (const s of Array.isArray(copy.sections) ? copy.sections : [])
      for (const w of Array.isArray(s?.widgets) ? s.widgets : [])
        for (const k of ['base', 'phone']) {
          const link = w?.layout?.[k]?.link;
          if (typeof link?.to === 'string') link.to = now(link.to);
        }
    return copy;
  }

  function duplicateOp() {
    if (PROTECTED.has(slugNow) || isTemplate(slugNow))
      return fail(400, `${slugNow} can’t be duplicated: add a page instead`);
    const data = readJSON(pageFile(slugNow, before));
    if (!data) return fail(400, `Fix ${pageFile(slugNow, before)} first: it isn’t JSON`);
    let to = `${slugNow}-copy`;
    for (let n = 2; pageSlugProblem(to, before); n++) to = `${slugNow}-copy-${n}`;
    const was = String(data.meta?.title || titleOf(before, slugNow)).trim();
    const copy = newPageId();
    onWrite();
    writeData(pageFileOf(copy), {
      ...withFreshIds(data),
      id: copy,
      meta: { ...data.meta, title: `${was} copy` },
    });
    addRoute({ path: pathOfId(to), key: to, pid: copy });
    return done({ id: copy, slug: to, created: [pageFileOf(copy)] });
  }

  /**
   * A new slug and/or a [param] page's source. Only this page's URL changes: its old path
   * redirects to the new one and links follow. Its params are renamed by their place (From URL
   * rules and redirect patterns follow); a page that gets a [param] gets a list for its items.
   */
  function slugOp() {
    const route = own(slugNow);
    // the default language gives it its own slug (content/<lang>/routes.json): that is its URL
    const ownSlug = before[LANG_ROUTES]?.slugs?.[route.pid];
    if (typeof ownSlug === 'string' && !hasParam(slugNow)) return ownSlugOp(route, ownSlug);
    const to = cleanSlug(slug ?? slugNow);
    const nextSource = isTemplate(to) ? (source ?? route.source) : undefined;
    if (to === slugNow && nextSource === route.source) return fail(400, `Its slug is ${slugNow} already`);
    const group = withNested(slugNow);
    const keyOf = (k) => to + k.slice(slugNow.length);
    if (to !== slugNow) {
      const bad = pageSlugProblem(
        to,
        before,
        group.map((k) => own(k).pid),
      );
      if (bad) return fail(400, bad);
      if (group.length > 1 && !hasParam(to))
        return fail(400, `${pathOfId(group[1])} lives in it: keep a [param] in its slug`);
      const inner = group.slice(1).find((k) => slugProblem(keyOf(k)));
      if (inner) return fail(400, `${pathOfId(inner)} lives in it: ${slugProblem(keyOf(inner))}`);
    }
    if (isTemplate(to) && !hasSource(nextSource))
      return fail(400, 'Pick its source: the list its [param] is looked up in');
    const was = paramsOf(slugNow);
    const now = paramsOf(to);
    const renames = was.map((n, i) => [n, now[i]]).filter(([a, b]) => b && a !== b);
    const placeOf = (k) => pathOfId(k).replace(PATH_PARAMS, '[]');
    if (placeOf(to) !== placeOf(slugNow)) {
      const moves = movesOf(group.map((k) => [k, { slug: keyOf(k) }]));
      plan = { moves, ...moveLinks(before, moves, { hash: true }) };
    }
    onWrite();
    writeRoutes(
      routesNow().map((r) =>
        r.key === slugNow
          ? {
              path: pathOfId(to),
              key: to,
              pid: r.pid,
              ...(nextSource ? { source: nextSource } : {}),
            }
          : group.includes(r.key)
            ? { ...r, path: pathOfId(keyOf(r.key)), key: keyOf(r.key) }
            : r,
      ),
    );
    if (to !== slugNow) keepView(slugNow, pageFile(slugNow, before));
    if (plan) applyPlan();
    for (const k of group) {
      const file = pageFile(k, before);
      const data = readJSON(file);
      if (!data) continue;
      let edited = false;
      for (const [widget] of eachWidget(data.sections))
        for (const rule of sourceOf(widget)?.mode === 'url' ? rulesOf(widget.source.where) : [])
          for (const [a, b] of renames) if (rule?.param === a) ((rule.param = b), (edited = true));
      if (k === slugNow && isTemplate(to) && !data.main) {
        const ids = new Set();
        const main = itemListWidget(root, nextSource, ids, now, undefined, lang);
        data.main = main.id;
        data.sections = [...(data.sections || []), { ...newSection(ids, [main]), width: 'full' }];
        edited = true;
      }
      if (k === slugNow && !isTemplate(to) && data.main !== undefined) {
        delete data.main;
        edited = true;
      }
      if (edited) writeData(file, data);
    }
    if (!plan && renames.length) {
      const list = redirectsOf(readContentDir(root, lang));
      const at = placeOf(to).split('[]')[0];
      const renamed = renames.reduce((l, [a, b]) => renameParam(l, at, a, b), list);
      if (JSON.stringify(renamed) !== JSON.stringify(list))
        writeData(ROUTES, withRoutes(readJSON(ROUTES), { redirects: renamed }));
    }
    return done({ id: pid, slug: to });
  }

  function ownSlugOp(route, was) {
    const to = cleanSlug(slug ?? was);
    if (to === was) return fail(400, `Its slug is ${was} already`);
    if (hasParam(to)) return fail(400, 'A page with a slug of its own in this language has no [param]');
    const bad = pageSlugProblem(to, before, [route.pid]);
    if (bad) return fail(400, bad);
    const moves = new Map([[pathOfId(was), pathOfId(to)]]);
    plan = { moves, ...moveLinks(before, moves, { hash: true }) };
    onWrite();
    const data = readJSON(LANG_ROUTES) || { version: VERSION };
    writeData(LANG_ROUTES, { ...data, slugs: { ...data.slugs, [route.pid]: to } });
    applyPlan();
    return done({ id: pid, slug: to });
  }

  function homeOp() {
    if (slugNow === 'home') return fail(400, 'It is the home page already');
    if (slugNow === '404' || hasParam(slugNow)) return fail(400, `${slugNow} can’t be the home page`);
    let name = 'old-home';
    for (let n = 2; pageSlugProblem(name, before); n++) name = `old-home-${n}`;
    const from = pathOfId(slugOfPage(before, pid));
    const oldHomePid = own('home')?.pid;
    const moves = new Map([[from, '/']]);
    plan = { moves, ...moveLinks(before, moves, { hash: true }) };
    onWrite();
    const pages = routesNow().map((r) =>
      r.key === slugNow ? { ...r, path: '/' } : r.key === 'home' ? { ...r, path: pathOfId(name) } : r,
    );
    writeRoutes([...pages.filter((r) => r.path === '/'), ...pages.filter((r) => r.path !== '/')]);
    keepView(slugNow, pageFile(slugNow, before));
    keepView('home', pageFile('home', before));
    applyPlan();
    let oldHome = name;
    try {
      oldHome = slugOfPage(readContentDir(root, lang), oldHomePid) ?? name;
    } catch {
      // content that can't be read: the shared slug it got
    }
    return done({ id: pid, slug: 'home', from, oldHome });
  }

  function deleteOp() {
    // the default: no redirect, so its URL shows the 404 page
    const target = redirect === undefined ? null : redirect;
    const group = withNested(slugNow);
    const moves = movesOf(group.map((k) => [k, { to: target }]));
    if (target !== null) {
      const up = typeof target === 'string' && isPattern(target);
      if (
        typeof target !== 'string' ||
        !sitePaths(before, otherPathsBefore).has(pathKey(target)) ||
        (up && (!pathOfId(slugNow).startsWith(target) || target === pathOfId(slugNow)))
      )
        return fail(400, `No page "${target}" to redirect to`);
      if (moves.has(pathKey(target)))
        return fail(400, `${target} is deleted too: pick another page`);
    }
    const removed = group.map((k) => pageFileOf(own(k).pid));
    const targetPid =
      typeof target === 'string'
        ? getRoutes(contentFromFiles(before)).find((r) => r.path === pathKey(target) && !r.template)
            ?.pid
        : undefined;
    const pages = new Map(group.map((k) => [own(k).pid, targetPid ?? null]));
    const sources = new Set(
      group.filter((k) => isTemplate(k) && own(k).source).map((k) => own(k).source),
    );
    plan = { moves, ...moveLinks(before, moves, { hash: false, pages, sources }) };
    onWrite();
    writeRoutes(routesNow().filter((r) => !group.includes(r.key)));
    for (const f of removed) fs.rmSync(abs(f), { force: true });
    plan.edits = plan.edits.filter((e) => !removed.includes(e.file));
    applyPlan();
    const nav = readJSON(HEADER);
    if (nav && targetPid === undefined) {
      const gone = [...pages.keys()];
      const next = gone.reduce(unlinkPage, nav);
      if (JSON.stringify(next) !== JSON.stringify(nav)) {
        writeData(HEADER, next);
        for (const gonePid of gone) plan.broken -= linksTo({ [HEADER]: nav }, gonePid);
        const kept = menuIds(next);
        const texts = readJSON(LANG_HEADER);
        if (texts?.labels) {
          const labels = Object.fromEntries(
            Object.entries(texts.labels).filter(([k]) => kept.has(k.replace(/\.all$/, ''))),
          );
          if (Object.keys(labels).length !== Object.keys(texts.labels).length)
            writeData(LANG_HEADER, { ...texts, labels });
        }
        for (const [file, data] of otherLabelsGone(root, next))
          writeFileAtomic(file, formatJSON(data));
      }
    }
    return done({ id: pid, removed });
  }
}

function otherRoutePaths(root, lang) {
  const languages = loadSiteConfig(root).languages;
  const current = lang || languages[0];
  let all;
  try {
    all = languageRoutes(root);
  } catch {
    return new Map(); // content that can't be read: the check names why
  }
  return new Map(
    languages
      .filter((l) => l !== current)
      .flatMap((l) =>
        all[l].map((r) => [`${l}|${r.pid}|${JSON.stringify(r.params || {})}`, r.path]),
      ),
  );
}

function itemListWidget(root, source, ids, params, key, lang) {
  const list = itemsOf(readContentFile(root, sourceFile(source), { check: false, lang }));
  const own = fs.existsSync(path.join(contentDirOf(root, lang), schemaFile(source)))
    ? readContentFile(root, schemaFile(source), { check: false, lang })
    : undefined;
  const schema = schemaOf({ sources: { [source]: list }, schemas: { [source]: own } }, source);
  const where = defaultWhere(params, schema);
  if (key) where.rules.at(-1).property = key;
  return {
    ...newWidget('list', ids, { rows: 1 }),
    source: { mode: 'url', where },
    config: { template: 'preset:plain', columns: '1' },
  };
}
