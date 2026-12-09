import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../cli/site-config.mjs';
import {
  HEADER,
  IMAGES,
  ROUTES,
  isParamName,
  isReserved,
  paramOf,
  isTemplate,
  paramFolder,
  paramsOf,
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
import { linkAt, linksTo, titleOf, unlinkPage } from '../lib/page-tree.js';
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
  { op, id, parent = '', name, title, source, param = 'slug', key, redirect, link } = {},
  onWrite = () => {},
) {
  const abs = (file) => contentFilePath(root, file);
  const fail = (status, error) => ({ status, body: { error } });
  if (!['add', 'template', 'rename', 'move', 'delete', 'duplicate', 'home'].includes(op))
    return fail(400, `Unknown pages op "${op ?? ''}"`);
  let before;
  try {
    before = readContentDir(root);
  } catch (err) {
    return fail(400, `Fix the content first: ${err.message}`);
  }
  const table = tableOf(before);
  const done = (body) => ({
    status: 200,
    body: { ok: true, created: [], removed: [], ...body, ...keepRedirects() },
  });
  const isPage = (pid) =>
    typeof pid === 'string' && table.pidOf.has(pid) && fs.existsSync(abs(pageFile(pid, before)));
  const subtree = (pid) => table.pages.filter((r) => r.key === pid || r.key.startsWith(`${pid}/`));
  const filesIn = (pid) => subtree(pid).map((r) => pageFileOf(r.pid));
  const parentOf = (pid) => (pid.includes('/') ? pid.slice(0, pid.lastIndexOf('/')) : '');
  const join = (p, n) => (p ? `${p}/${n}` : n);
  const checkName = (p, n) => {
    if (!isSlug(n)) return `"${n ?? ''}" is not a valid name: use a-z, 0-9 and dashes`;
    if (isReserved(p, n)) return `"${n}" is reserved`;
    if (table.pidOf.has(join(p, n))) return `/${join(p, n)}/ already exists`;
    return null;
  };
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
  const addRoute = (route) => {
    const pages = routesNow();
    const up = parentOf(route.key);
    const under = (r) => r.key !== '404' && (!up || r.key === up || r.key.startsWith(`${up}/`));
    pages.splice(pages.findLastIndex(under) + 1, 0, route);
    writeRoutes(pages);
  };
  const rekey = (from, to) =>
    writeRoutes(
      routesNow().map((r) =>
        r.key === from || r.key.startsWith(`${from}/`)
          ? { ...r, path: pathOfId(to + r.key.slice(from.length)) }
          : r,
      ),
    );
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
    if (data && NAMED_VIEWS[from] && !data.view) writeData(file, { ...data, view: NAMED_VIEWS[from] });
  };

  const newPageId = () =>
    newId(
      'pag',
      new Set(
        Object.values(before)
          .map((d) => d?.id)
          .filter(Boolean),
      ),
    );

  function duplicateOp() {
    if (PROTECTED.has(id) || isTemplate(id))
      return fail(400, `${id} can't be duplicated: add a page instead`);
    const data = readJSON(pageFile(id, before));
    if (!data) return fail(400, `Fix ${pageFile(id, before)} first: it isn't JSON`);
    const at = parentOf(id);
    const base = `${id.slice(at ? at.length + 1 : 0)}-copy`;
    let name = base;
    for (let n = 2; checkName(at, name); n++) name = `${base}-${n}`;
    const to = join(at, name);
    const was = String(data.meta?.title || titleOf(before, id)).trim();
    const pid = newPageId();
    onWrite();
    writeData(pageFileOf(pid), { ...data, id: pid, meta: { ...data.meta, title: `${was} copy` } });
    addRoute({ path: pathOfId(to), key: to, pid });
    return done({ id: to, created: [pageFileOf(pid)] });
  }

  if (op === 'add' || op === 'template') {
    if (parent !== '' && (PROTECTED.has(parent) || !isPage(parent)))
      return fail(400, `No page "${parent}" to add to`);
    if (op === 'add') {
      if (isTemplate(parent))
        return fail(400, 'A [param] page holds only another [param] page: add a [param] page');
      const bad = checkName(parent, name);
      if (bad) return fail(400, bad);
      const t = String(title || '').trim() || titleCase(name);
      const pid = newPageId();
      const file = pageFileOf(pid);
      onWrite();
      const ids = new Set();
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
      const to = join(parent, name);
      addRoute({ path: pathOfId(to), key: to, pid });
      return done({ id: to, created: [file] });
    }
    if (!parent) return fail(400, 'No [param] page at the root: add it to a page');
    if (!isParamName(param))
      return fail(
        400,
        `"${param ?? ''}" is not a valid param: a-z first, then a-z, 0-9 and dashes`,
      );
    if (paramsOf(parent).includes(param))
      return fail(400, `[${param}] is in its URL already: pick another name`);
    const has = table.pages.find((r) => parentOf(r.key) === parent && isTemplate(r.key));
    if (has) return fail(400, `/${parent}/ already has a [param] page: ${has.key.split('/').at(-1)}`);
    const to = join(parent, paramFolder(param));
    if (!isSlug(source) || !fs.existsSync(abs(sourceFile(source))))
      return fail(400, `No source "${source ?? ''}"`);
    if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(key)))
      return fail(400, `"${key}" is not a property name`);
    onWrite();
    const ids = new Set();
    const main = itemListWidget(root, source, ids, paramsOf(to), key);
    const pid = newPageId();
    writeData(pageFileOf(pid), {
      version: VERSION,
      kind: 'page',
      id: pid,
      main: main.id,
      sections: [{ ...newSection(ids, [main]), height: 'full', width: 'full' }],
    });
    addRoute({ path: pathOfId(to), key: to, pid, source });
    return done({ id: to, created: [pageFileOf(pid)] });
  }

  if (!isPage(id)) return fail(404, `No page "${id ?? ''}"`);
  if (op === 'duplicate') return duplicateOp();
  if (op === 'home') return homeOp();
  if (PROTECTED.has(id)) return fail(400, `${id} can't be renamed, moved or deleted`);
  const template = isTemplate(id);

  if (op === 'rename' && !template) {
    const bad = checkName(parentOf(id), name);
    if (bad) return fail(400, bad);
  }
  if (op === 'rename' && template) return renameParamOp();
  if (op === 'move') return moveOp();
  const target = redirect === undefined ? pathOfId(parentOf(id) || 'home') : redirect;
  const moves = pageMoves(before, op === 'rename' ? { id, name } : { id, to: target });
  if (op === 'delete' && target !== null) {
    const up = typeof target === 'string' && target.includes(':');
    if (
      typeof target !== 'string' ||
      !sitePaths(before).has(pathKey(target)) ||
      (up && (!pathOfId(id).startsWith(target) || target === pathOfId(id)))
    )
      return fail(400, `No page "${target}" to redirect to`);
    if (moves.has(pathKey(target))) return fail(400, `${target} is deleted too: pick another page`);
  }
  const gone = op === 'delete' ? filesIn(id) : [];
  const targetPid =
    typeof target === 'string'
      ? getRoutes(contentFromFiles(before)).find((r) => r.path === pathKey(target) && !r.template)
          ?.pid
      : undefined;
  const pages = new Map(
    gone
      .map((f) => before[f]?.id)
      .filter(Boolean)
      .map((pid) => [pid, targetPid ?? null]),
  );
  const sources = new Set(
    subtree(id)
      .filter((r) => op === 'delete' && isTemplate(r.key) && r.source)
      .map((r) => r.source),
  );
  plan = { moves, ...moveLinks(before, moves, { hash: op === 'rename', pages, sources }) };

  if (op === 'rename') {
    const to = join(parentOf(id), name);
    onWrite();
    rekey(id, to);
    keepView(id, pageFile(id, before));
    applyPlan();
    return done({ id: to });
  }

  function renameParamOp() {
    const old = paramOf(id.split('/').at(-1));
    if (!isParamName(name))
      return fail(400, `"${name ?? ''}" is not a valid param: a-z first, then a-z, 0-9 and dashes`);
    if (name === old) return fail(400, `It is [${old}] already`);
    if (paramsOf(parentOf(id)).includes(name))
      return fail(400, `[${name}] is in its URL already: pick another name`);
    if (subtree(id).some((r) => paramsOf(r.key).includes(name)))
      return fail(400, `[${name}] is used in it already: pick another name`);
    const to = join(parentOf(id), paramFolder(name));
    onWrite();
    rekey(id, to);
    for (const f of filesIn(id)) {
      const data = structuredClone(before[f]);
      let edited = false;
      for (const [widget] of eachWidget(data?.sections))
        for (const rule of sourceOf(widget)?.mode === 'url' ? rulesOf(widget.source.where) : [])
          if (rule?.param === old) ((rule.param = name), (edited = true));
      if (edited) writeData(f, data);
    }
    const list = redirectsOf(before);
    const renamed = renameParam(list, pathOfId(id), old, name);
    if (JSON.stringify(renamed) !== JSON.stringify(list))
      writeData(ROUTES, withRoutes(readJSON(ROUTES), { redirects: renamed }));
    return done({ id: to });
  }

  function homeOp() {
    if (id === 'home') return fail(400, 'It is the home page already');
    if (id === '404' || isTemplate(id)) return fail(400, `${id} can't be the home page`);
    if (subtree(id).length > 1) return fail(400, 'Move its sub pages out first');
    let name = 'old-home';
    for (let n = 2; checkName('', name); n++) name = `old-home-${n}`;
    const from = pathOfId(id);
    const moves = new Map([[from, '/']]);
    plan = { moves, ...moveLinks(before, moves, { hash: true }) };
    onWrite();
    const pages = routesNow().map((r) =>
      r.key === id ? { ...r, path: '/' } : r.key === 'home' ? { ...r, path: pathOfId(name) } : r,
    );
    writeRoutes([...pages.filter((r) => r.path === '/'), ...pages.filter((r) => r.path !== '/')]);
    keepView(id, pageFile(id, before));
    keepView('home', pageFile('home', before));
    applyPlan();
    return done({ id: 'home', from, oldHome: name });
  }

  function moveOp() {
    if (template) return fail(400, 'A [param] page stays where it is');
    if (typeof parent !== 'string') return fail(400, 'Move it where?');
    if (parent !== '' && (PROTECTED.has(parent) || !isPage(parent)))
      return fail(400, `No page "${parent}" to move it into`);
    if (isTemplate(parent)) return fail(400, 'A [param] page holds only its [param] page');
    if (parent === parentOf(id)) return fail(400, `${id} is there already`);
    if (parent === id || parent.startsWith(`${id}/`))
      return fail(400, `${id} can't go into itself`);
    const name = id.split('/').at(-1);
    const bad = checkName(parent, name);
    if (bad) return fail(400, bad);
    const pid = before[pageFile(id, before)]?.id;
    const linkNav = (nav) =>
      linkAt(nav || {}, pid, titleOf(before, id), link.parentPid ?? null, link.place ?? null);
    if (link !== undefined) {
      if (!link || typeof link !== 'object') return fail(400, 'Link it where?');
      if (!linkNav(before[HEADER]))
        return fail(400, "Can't link it there: dropdowns go one level deep");
    }
    const to = join(parent, name);
    const moves = pageMoves(before, { id, into: to });
    plan = { moves, noRedirect: true, ...moveLinks(before, moves, { hash: true }) };
    onWrite();
    rekey(id, to);
    keepView(id, pageFile(id, before));
    applyPlan();
    if (link) writeData(HEADER, linkNav(readJSON(HEADER)));
    return done({ id: to });
  }

  const removed = filesIn(id);
  onWrite();
  writeRoutes(routesNow().filter((r) => !(r.key === id || r.key.startsWith(`${id}/`))));
  for (const f of removed) fs.rmSync(abs(f), { force: true });
  plan.edits = plan.edits.filter((e) => !removed.includes(e.file));
  applyPlan();
  const unlinked = [...pages].filter(([, to]) => to === null).map(([pid]) => pid);
  const nav = readJSON(HEADER);
  if (nav && unlinked.length) {
    const next = unlinked.reduce(unlinkPage, nav);
    if (JSON.stringify(next) !== JSON.stringify(nav)) {
      writeData(HEADER, next);
      for (const pid of unlinked) plan.broken -= linksTo({ [HEADER]: nav }, pid);
    }
  }
  return done({ id, removed });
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
