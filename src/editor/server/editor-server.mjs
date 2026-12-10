import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../cli/site-config.mjs';
import {
  HEADER,
  IMAGES,
  ROUTES,
  PATH_PARAMS,
  cleanSlug,
  isPattern,
  isTemplate,
  paramsOf,
  slugProblem,
  VERSION,
  itemsOf,
  isSlug,
  pageFile,
  pageFileOf,
  schemaFile,
  sourceFile,
  templateFile,
  isTemplateId,
  contentFromFiles,
  syncedFile,
  isSyncedId,
  sourceIds,
} from '../../render/files.js';
import { schemaOf } from '../../render/schemas.js';
import { tableOf, withRoutes } from '../../render/route-table.js';
import { NAMED_VIEWS, getRoutes, pathOfId, titleCase } from '../../render/routes.js';
import { MAX_UPLOAD, deleteImage, r2Config, uploadImage, writeImages } from '../../cli/r2.mjs';
import { uploadLocal } from './local-upload.mjs';
import { imageUses } from '../lib/image-uses.js';
import {
  readContentDir,
  contentFilePath,
  templateFiles,
  readContentFile,
  writeFileAtomic,
} from '../../cli/content.mjs';
import { set as setAt } from '../lib/pointer.js';
import { linksTo, titleOf, unlinkPage } from '../lib/pages.js';
import { newSource } from '../lib/source-edit.js';
import {
  moveLinks,
  moveRedirects,
  pageMoves,
  pathKey,
  pruneRedirects,
  redirectsOf,
  renameParam,
  sitePaths,
} from '../../render/redirects.js';
import { checkContent, syncedUsers } from '../../render/validate.js';
import { omitDefaults } from '../../render/defaults.js';
import { newWidget, newSection } from '../../render/layout/index.js';
import { eachWidget } from '../../render/layout/ids.js';
import { sourceOf } from '../../render/layout/source.js';
import { defaultWhere, rulesOf } from '../../render/query.js';
import { newId } from '../../render/layout/ids.js';
import { usesOf } from '../../widgets/list/template-uses.js';
import {
  contentDirOf,
  createLocalDataLayer,
  diskRel,
  mediaFile,
  readContentFiles,
  readMediaManifest,
  readImages,
} from './local-data-layer.mjs';

const HEAD_ROW = 17;

export function templatesOp(
  root,
  { op, data, id: gone } = {},
  onWrite = () => {},
  random = Math.random,
) {
  if (op === 'delete') return deleteTemplate(root, gone, onWrite);
  if (op !== 'add') return { status: 400, body: { error: `Unknown template op "${op}"` } };
  const have = new Set(templateFiles(root));
  return addFile(root, 'tpl', templateFile, (f) => have.has(f), data, onWrite, random, 'template');
}

function addFile(root, prefix, fileOf, taken, data, onWrite, random, what) {
  let id;
  for (let i = 0; i < 50 && (!id || taken(fileOf(id))); i++)
    id = `${prefix}-${Array.from({ length: 4 }, () => '0123456789abcdefghjkmnpqrstvwxyz'[Math.floor(random() * 32)]).join('')}`;
  if (taken(fileOf(id))) return { status: 500, body: { error: `No free ${what} id` } };
  const file = fileOf(id);
  const clean = { version: VERSION, ...(data && typeof data === 'object' ? data : {}) };
  const problems = checkContent(file, clean);
  if (problems.length)
    return { status: 400, body: { error: `Not added. ${problems.join('; ')}`, problems } };
  const abs = contentFilePath(root, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const text = formatJSON(clean);
  onWrite(new Map([[abs, text]]));
  writeFileAtomic(abs, text);
  return { status: 200, body: { ok: true, id, file, data: clean, created: [file], removed: [] } };
}

export function syncedOp(root, { op, data, id } = {}, onWrite = () => {}, random = Math.random) {
  const exists = (f) => fs.existsSync(contentFilePath(root, f));
  if (op === 'add')
    return addFile(root, 'sy', syncedFile, exists, data, onWrite, random, 'synced section');
  if (op !== 'delete') return { status: 400, body: { error: `Unknown synced section op "${op}"` } };
  const file = isSyncedId(id) && syncedFile(id);
  if (!file || !exists(file))
    return { status: 404, body: { error: `No synced section "${id ?? ''}"` } };
  const users = syncedUsers(readContentFiles(root), id);
  if (users.length)
    return {
      status: 409,
      body: { error: `Not deleted: it is on ${users.join(', ')}`, users },
    };
  onWrite();
  fs.rmSync(contentFilePath(root, file), { force: true });
  return { status: 200, body: { ok: true, id, created: [], removed: [file] } };
}

/** A new source: its items file and its schema (a Title and an Image), named after what it is called. */
export function sourcesOp(root, { op, name } = {}, onWrite = () => {}) {
  if (op !== 'add') return { status: 400, body: { error: `Unknown sources op "${op ?? ''}"` } };
  const made = newSource(name, sourceIds(readContentFiles(root)));
  if (!made) return { status: 400, body: { error: 'Type a name for the source' } };
  const problems = Object.entries(made.files).flatMap(([file, data]) => checkContent(file, data));
  if (problems.length)
    return { status: 400, body: { error: `Not added. ${problems.join('; ')}`, problems } };
  const texts = new Map(
    Object.entries(made.files).map(([file, data]) => [
      contentFilePath(root, file),
      formatJSON(data),
    ]),
  );
  onWrite(texts);
  for (const [abs, text] of texts) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    writeFileAtomic(abs, text);
  }
  const created = Object.keys(made.files);
  return { status: 200, body: { ok: true, id: made.id, files: made.files, created, removed: [] } };
}

function deleteTemplate(root, id, onWrite) {
  const file = isTemplateId(id) && templateFile(id);
  if (!file || !templateFiles(root).includes(file))
    return { status: 404, body: { error: `No template "${id ?? ''}"` } };
  const users = Object.entries(readContentFiles(root))
    .filter(([f, json]) => f !== file && usesOf(json).templates.has(id))
    .map(([f]) => f);
  if (users.length)
    return {
      status: 409,
      body: { error: `Not deleted: ${users.join(', ')} ${users.length === 1 ? 'uses' : 'use'} it` },
    };
  const abs = contentFilePath(root, file);
  onWrite();
  fs.rmSync(abs, { force: true });
  return { status: 200, body: { ok: true, id, created: [], removed: [file] } };
}

const PROTECTED = new Set(['home', '404']);

export function pagesOp(
  root,
  { op, id: pid, slug, title, source, key, redirect, before: beforePid } = {},
  onWrite = () => {},
) {
  const abs = (file) => contentFilePath(root, file);
  const fail = (status, error) => ({ status, body: { error } });
  if (!['add', 'slug', 'order', 'delete', 'duplicate', 'home'].includes(op))
    return fail(400, `Unknown pages op "${op ?? ''}"`);
  let before;
  try {
    before = readContentDir(root);
  } catch (err) {
    return fail(400, `Fix the content first: ${err.message}`);
  }
  const table = tableOf(before);
  const taken = () => table.pages.map((r) => r.key);
  const done = (body) => ({
    status: 200,
    body: { ok: true, created: [], removed: [], ...body, ...keepRedirects() },
  });
  // a page is named by its page id (pag-…) on the way in and out; `slugNow` is its slug (route key), for the rest here
  const isPage = (p) =>
    typeof p === 'string' && table.keyOf.has(p) && fs.existsSync(abs(pageFileOf(p)));
  const slugNow = isPage(pid) ? table.keyOf.get(pid) : undefined;
  const own = (key) => table.pages.find((r) => r.key === key);
  // a [param] page under a [param] page lives in it (its pages are per outer item): they go together
  const withNested = (key) => [
    key,
    ...(isTemplate(key)
      ? table.pages
          .filter((r) => isTemplate(r.key) && r.key.startsWith(`${key}/`))
          .map((r) => r.key)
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
      after = readContentDir(root);
    } catch {
      return {};
    }
    const old = redirectsOf(after);
    const moved = plan
      ? moveRedirects(old, plan.moves, { add: !plan.noRedirect })
      : { list: old, added: [] };
    const { list, pruned } = pruneRedirects(moved.list, sitePaths(after));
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
  if (PROTECTED.has(slugNow)) return fail(400, `${slugNow}'s slug is fixed: it can't change or go`);
  if (op === 'slug') return slugOp();
  return deleteOp();

  function addOp() {
    const to = cleanSlug(slug);
    const bad = slugProblem(to, taken());
    if (bad) return fail(400, bad);
    const pid = newPageId();
    const file = pageFileOf(pid);
    const ids = new Set();
    if (isTemplate(to)) {
      if (!hasSource(source)) return fail(400, `No source "${source ?? ''}"`);
      if (badKey(key)) return fail(400, `"${key}" is not a property name`);
      onWrite();
      const main = itemListWidget(root, source, ids, paramsOf(to), key);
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

  function duplicateOp() {
    if (PROTECTED.has(slugNow) || isTemplate(slugNow))
      return fail(400, `${slugNow} can't be duplicated: add a page instead`);
    const data = readJSON(pageFile(slugNow, before));
    if (!data) return fail(400, `Fix ${pageFile(slugNow, before)} first: it isn't JSON`);
    let to = `${slugNow}-copy`;
    for (let n = 2; slugProblem(to, taken()); n++) to = `${slugNow}-copy-${n}`;
    const was = String(data.meta?.title || titleOf(before, slugNow)).trim();
    const copy = newPageId();
    onWrite();
    writeData(pageFileOf(copy), { ...data, id: copy, meta: { ...data.meta, title: `${was} copy` } });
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
    const to = cleanSlug(slug ?? slugNow);
    const nextSource = isTemplate(to) ? (source ?? route.source) : undefined;
    if (to === slugNow && nextSource === route.source) return fail(400, `Its slug is ${slugNow} already`);
    const group = withNested(slugNow);
    const keyOf = (k) => to + k.slice(slugNow.length);
    if (to !== slugNow) {
      const bad = slugProblem(
        to,
        taken().filter((k) => !group.includes(k)),
      );
      if (bad) return fail(400, bad);
      if (group.length > 1 && !isTemplate(to))
        return fail(400, `${pathOfId(group[1])} lives in it: keep a [param] last`);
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
        const main = itemListWidget(root, nextSource, ids, now);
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
      const list = redirectsOf(readContentDir(root));
      const at = placeOf(to).split('[]')[0];
      const renamed = renames.reduce((l, [a, b]) => renameParam(l, at, a, b), list);
      if (JSON.stringify(renamed) !== JSON.stringify(list))
        writeData(ROUTES, withRoutes(readJSON(ROUTES), { redirects: renamed }));
    }
    return done({ id: pid, slug: to });
  }

  function homeOp() {
    if (slugNow === 'home') return fail(400, 'It is the home page already');
    if (slugNow === '404' || isTemplate(slugNow)) return fail(400, `${slugNow} can't be the home page`);
    let name = 'old-home';
    for (let n = 2; slugProblem(name, taken()); n++) name = `old-home-${n}`;
    const from = pathOfId(slugNow);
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
    return done({ id: pid, slug: 'home', from, oldHome: name });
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
        !sitePaths(before).has(pathKey(target)) ||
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
      }
    }
    return done({ id: pid, removed });
  }
}

function itemListWidget(root, source, ids, params, key) {
  const list = itemsOf(readContentFile(root, sourceFile(source), { check: false }));
  const own = fs.existsSync(path.join(contentDirOf(root), schemaFile(source)))
    ? readContentFile(root, schemaFile(source), { check: false })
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

let publishing = false;

const LOOPBACK = /^(?:127(?:\.\d{1,3}){3}|::1|::ffff:127(?:\.\d{1,3}){3})$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLocalRequest(req) {
  if (!LOOPBACK.test(req.socket?.remoteAddress || '')) return false;
  const host = String(req.headers.host || '').toLowerCase();
  const hostname = host.replace(/:\d+$/, '');
  if (!LOCAL_HOSTS.has(hostname) && !hostname.endsWith('.localhost')) return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function mediaOp(root, env, { op, key, alt, credit } = {}, onWrite = () => {}) {
  const imagesFile = contentFilePath(root, IMAGES);
  const images = readImages(root);
  const manifest = readMediaManifest(root);
  const isR2 = typeof key === 'string' && Array.isArray(images[key]?.srcset);
  const isLocal = typeof key === 'string' && Object.hasOwn(manifest, key);
  const fail = (status, error, extra) => ({ status, body: { error, ...extra } });
  const done = (extra) => ({
    status: 200,
    body: { ok: true, ...extra, images: readImages(root), media: readMediaManifest(root) },
  });

  if (!['alt', 'credit', 'delete'].includes(op)) return fail(400, `Unknown media op "${op ?? ''}"`);
  if (!isR2 && !isLocal) return fail(404, `No image "${key ?? ''}"`);

  if (op === 'alt' || op === 'credit') {
    const clean = (v) =>
      String(v ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    const entry = { ...images[key] };
    if (op === 'alt') entry.alt = clean(alt);
    else
      entry.credit = Object.fromEntries(
        ['name', 'url', 'source', 'license']
          .map((k) => [k, clean(credit?.[k])])
          .filter(([, v]) => v),
      );
    if (!entry.alt) delete entry.alt;
    if (entry.credit && !entry.credit.name) delete entry.credit;
    if (Object.keys(entry).length) images[key] = entry;
    else delete images[key];
    writeImages(imagesFile, images, onWrite);
    return done({ key });
  }

  const uses = imageUses(readContentFiles(root), key);
  if (uses.length)
    return fail(409, `${key} is used in ${uses.map((u) => `${u.file}#${u.ptr}`).join(', ')}`, {
      uses,
    });
  if (isR2) {
    const r = await deleteImage(env, key, { imagesFile, onWrite });
    return r.body.ok ? done(r.body) : r;
  }
  const m = manifest[key];
  const files = [
    path.join(loadSiteConfig(root).mediaDir, key),
    ...[m.src, ...(m.srcset || []).map((s) => s.url)].map((u) =>
      path.join(loadSiteConfig(root).publicDir, u),
    ),
  ];
  const inside = (f) =>
    [loadSiteConfig(root).mediaDir, loadSiteConfig(root).publicMediaDir].some((d) =>
      path.resolve(f).startsWith(d + path.sep),
    );
  if (!files.every(inside)) return fail(400, `Not one of the site's images: "${key}"`);
  onWrite();
  for (const f of new Set(files)) fs.rmSync(f, { force: true });
  delete manifest[key];
  writeFileAtomic(mediaFile(root), `${JSON.stringify(manifest, null, 2)}\n`);
  if (images[key]) {
    delete images[key];
    writeImages(imagesFile, images);
  }
  return done({
    key,
    deleted: [...new Set(files)].map((f) => path.relative(root, f).split(path.sep).join('/')),
  });
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const tooLarge = () =>
      Object.assign(new Error(`Too large (max ${limit / 1024 / 1024} MB)`), { status: 413 });
    if (Number(req.headers['content-length']) > limit) return reject(tooLarge());
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) reject(tooLarge());
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const readBody = async (req, limit = 5 * 1024 * 1024) =>
  (await readRaw(req, limit)).toString('utf8');

async function readJSON(req) {
  if (!(req.headers['content-type'] || '').includes('application/json')) {
    const err = new Error('JSON only');
    err.status = 415;
    throw err;
  }
  try {
    return JSON.parse((await readBody(req)) || '{}');
  } catch {
    throw Object.assign(new Error('The request is not valid JSON'), { status: 400 });
  }
}

export const DRAFT_PARAM = 'draft';
const isSession = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
const MAX_SESSIONS = 20;

export const draftsFor = (drafts, session) =>
  (isSession(session) && Object.hasOwn(drafts, session) && drafts[session]) || {};

export function draftOp(root, drafts, files, session) {
  if (!isSession(session)) return { status: 400, body: { error: 'No draft session' } };
  if (!files || typeof files !== 'object' || Array.isArray(files))
    return { status: 400, body: { error: 'No files' } };
  const known = new Set(Object.keys(readContentFiles(root)));
  const kept = Object.fromEntries(
    Object.entries(files).filter(([f, data]) => known.has(f) && checkContent(f, data).length === 0),
  );
  delete drafts[session];
  if (Object.keys(kept).length) drafts[session] = kept;
  const sessions = Object.keys(drafts);
  for (const s of sessions.slice(0, Math.max(0, sessions.length - MAX_SESSIONS))) delete drafts[s];
  const skipped = Object.keys(files).filter((f) => !(f in kept));
  return { status: 200, body: { ok: true, files: Object.keys(kept), skipped } };
}

const sendJSON = (res, status, data) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
};

export function editorMiddleware({
  root,
  logger,
  env = {},
  drafts = {},
  onWrite = () => {},
  updater = null,
}) {
  const log = (msg) => logger.info(`\x1b[32m✓\x1b[0m ${msg}`, { timestamp: true });
  const data = createLocalDataLayer(root, { env, onWrite });
  const sizing = new Map();

  return async (req, res) => {
    try {
      if (!isLocalRequest(req))
        return sendJSON(res, 403, { error: 'The editor only accepts requests from localhost.' });
      const route = `${req.method} ${(req.url || '').split('?')[0]}`;

      if (route === 'GET /content') return sendJSON(res, 200, data.load());

      if (route === 'POST /save') {
        const { status, body } = data.save((await readJSON(req)).files);
        if (body.ok) log(`editor saved ${body.written.map((n) => diskRel(root, n)).join(', ')}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /draft') {
        const { files, session } = await readJSON(req);
        const { status, body } = draftOp(root, drafts, files, session);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /upload') {
        const type = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim();
        const name = decodeURIComponent(String(req.headers['x-filename'] || ''));
        const body = await readRaw(req, MAX_UPLOAD);
        if (r2Config(env).missing) {
          const { status, body: out, sized } = uploadLocal(root, { name, type, body });
          if (out.ok) {
            const manifest = mediaFile(root);
            sizing.set(
              out.key,
              sized.then((r) => {
                if (r.body.ok) {
                  onWrite([[manifest, fs.readFileSync(manifest, 'utf8')]]);
                  log(`editor made the sizes of media/${out.key}`);
                }
                return r;
              }),
            );
            out.media = readMediaManifest(root);
            log(`editor saved ${name} to media/${out.key}`);
          }
          return sendJSON(res, status, out);
        }
        const { status, body: out } = await uploadImage(
          env,
          { name, type, body },
          { imagesFile: contentFilePath(root, IMAGES), onWrite },
        );
        if (out.ok)
          log(
            out.existing
              ? `editor upload: ${out.key} is already in R2`
              : `editor uploaded ${out.image.srcset.length} sizes of ${name} to R2 (${out.key})`,
          );
        return sendJSON(res, status, out);
      }

      if (route === 'POST /media/sizes') {
        const { key } = await readJSON(req);
        const r = (await sizing.get(key)) || { status: 200, body: { ok: true, key } };
        sizing.delete(key);
        return sendJSON(res, r.status, { ...r.body, media: readMediaManifest(root) });
      }

      if (route === 'POST /media') {
        const body = await readJSON(req);
        const { status, body: out } = await mediaOp(root, env, body, onWrite);
        if (out.ok) log(`editor media: ${body.op} ${body.key}`);
        return sendJSON(res, status, out);
      }

      if (route === 'GET /status') return sendJSON(res, 200, await data.status());

      if (updater && route === 'GET /update') {
        const force = /[?&]force=1/.test(req.url || '');
        return sendJSON(res, 200, await updater.check(force));
      }
      if (updater && route === 'GET /update/status') return sendJSON(res, 200, updater.status());
      if (updater && route === 'POST /update')
        return sendJSON(res, 200, await updater.start((await readJSON(req)).to));

      if (route === 'POST /pages') {
        const op = await readJSON(req);
        const { status, body } = pagesOp(root, op, onWrite);
        if (body.ok)
          log(
            `editor pages: ${op.op} ${[...body.created, ...body.removed.map((f) => `-${f}`)].join(', ')}`,
          );
        return sendJSON(res, status, body);
      }

      if (route === 'POST /templates') {
        const { status, body } = templatesOp(root, await readJSON(req), onWrite);
        if (body.ok)
          log(
            `editor templates: ${body.removed.length ? 'deleted' : 'added'} ${loadSiteConfig(root).templatesRel}/${body.id}.json`,
          );
        return sendJSON(res, status, body);
      }

      if (route === 'POST /sources') {
        const { status, body } = sourcesOp(root, await readJSON(req), onWrite);
        if (body.ok) log(`editor sources: added ${body.created.join(', ')}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /synced') {
        const { status, body } = syncedOp(root, await readJSON(req), onWrite);
        if (body.ok)
          log(`editor synced sections: ${body.removed.length ? 'deleted' : 'added'} ${body.id}`);
        return sendJSON(res, status, body);
      }

      if (route === 'POST /publish') {
        const { message } = await readJSON(req);
        if (publishing) return sendJSON(res, 409, { error: 'A publish is already running.' });
        publishing = true;
        try {
          const { status, body } = await data.publish(message);
          if (body.ok) log(`editor published ${body.short} to origin/${body.branch}`);
          else
            logger.warn(`editor publish: ${body.error}${body.output ? `\n${body.output}` : ''}`, {
              timestamp: true,
            });
          return sendJSON(res, status, body);
        } finally {
          publishing = false;
        }
      }

      sendJSON(res, 404, { error: 'Unknown editor endpoint' });
    } catch (err) {
      sendJSON(res, err.status || 500, { error: err.message });
    }
  };
}
