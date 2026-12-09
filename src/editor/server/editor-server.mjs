import fs from 'node:fs';
import path from 'node:path';
import { formatJSON } from '../lib/json-format.js';
import { loadSiteConfig } from '../../cli/site-config.mjs';
import { listDir } from '../../cli/list-dir.mjs';
import {
  HEADER,
  IMAGES,
  REDIRECTS,
  isContentFile,
  isParam,
  isParamName,
  isReserved,
  paramOf,
  isTemplate,
  pageIdOf,
  paramFolder,
  paramsOf,
  VERSION,
  itemsOf,
  isSlug,
  pageFile,
  docKindOf,
  schemaFile,
  sourceFile,
  templateFile,
  isTemplateId,
  contentFromFiles,
  syncedFile,
  isSyncedId,
} from '../../render/files.js';
import { templateOfPath, templatePreview } from '../../widgets/list/template-preview.js';
import { syncedOfPath, syncedPreview } from '../../render/synced-preview.js';
import { isTypeSpecimen, typeSpecimen } from '../../render/layout/type-specimen.js';
import { schemaOf } from '../../render/schemas.js';
import { NAMED_VIEWS, getRoutes, pathOfId, titleCase } from '../../render/routes.js';
import { MAX_UPLOAD, deleteImage, r2Config, uploadImage, writeImages } from '../../cli/r2.mjs';
import { uploadLocal } from './local-upload.mjs';
import { imageUses } from '../lib/image-uses.js';
import {
  loadContent,
  readContentDir,
  contentFilePath,
  templateFiles,
  readContentFile,
  walkJson,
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
import { pageSourceOf, sourceOf } from '../../render/layout/source.js';
import { defaultWhere, rulesOf } from '../../render/query.js';
import { newId } from '../../render/layout/ids.js';
import { usesOf } from '../../widgets/list/template-uses.js';
import {
  contentDirOf,
  createLocalDataLayer,
  diskRel,
  mediaFile,
  readContentFiles,
  readMedia,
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
  const content = contentDirOf(root);
  const abs = (file) => contentFilePath(root, file);
  const dirOf = (pid) => path.join(content, 'pages', ...pid.split('/'));
  const fail = (status, error) => ({ status, body: { error } });
  const done = (body) => ({
    status: 200,
    body: { ok: true, created: [], removed: [], ...body, ...keepRedirects() },
  });
  const isPage = (pid) =>
    typeof pid === 'string' && isContentFile(pageFile(pid)) && fs.existsSync(abs(pageFile(pid)));
  const filesIn = (pid) =>
    walkJson(dirOf(pid))
      .map((f) => `pages/${pid}/${f}`)
      .filter(isContentFile);
  const parentOf = (pid) => (pid.includes('/') ? pid.slice(0, pid.lastIndexOf('/')) : '');
  const join = (p, n) => (p ? `${p}/${n}` : n);
  const checkName = (p, n) => {
    if (!isSlug(n)) return `"${n ?? ''}" is not a valid name: use a-z, 0-9 and dashes`;
    if (isReserved(p, n)) return `"${n}" is reserved`;
    if (fs.existsSync(dirOf(join(p, n)))) return `/${join(p, n)}/ already exists`;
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
  function applyPlan(fileOf) {
    const byFile = {};
    for (const e of plan.edits) if (fileOf(e.file)) (byFile[fileOf(e.file)] ||= []).push(e);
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
      writeData(REDIRECTS, { version: VERSION, redirects: list });
    return {
      changed: [...changed],
      links: plan?.edits.length ?? 0,
      broken: plan?.broken ?? 0,
      added: moved.added,
      pruned,
    };
  }

  function duplicateOp() {
    if (PROTECTED.has(id) || isTemplate(id))
      return fail(400, `${id} can't be duplicated: add a page instead`);
    const data = readJSON(pageFile(id));
    if (!data) return fail(400, `Fix ${pageFile(id)} first: it isn't JSON`);
    const at = parentOf(id);
    const base = `${id.slice(at ? at.length + 1 : 0)}-copy`;
    let name = base;
    for (let n = 2; checkName(at, name); n++) name = `${base}-${n}`;
    const pid = join(at, name);
    const before = readContentDir(root);
    const was = String(data.meta?.title || titleOf(before, id)).trim();
    onWrite();
    write(pageFile(pid), {
      ...data,
      id: newPageId(),
      meta: { ...data.meta, title: `${was} copy` },
    });
    return done({ id: pid, created: [pageFile(pid)] });
  }

  const newPageId = () =>
    newId(
      'pag',
      new Set(
        Object.values(readContentDir(root))
          .map((d) => d?.id)
          .filter(Boolean),
      ),
    );

  if (!['add', 'template', 'rename', 'move', 'delete', 'duplicate'].includes(op))
    return fail(400, `Unknown pages op "${op ?? ''}"`);
  if (op === 'add' || op === 'template') {
    if (parent !== '' && (PROTECTED.has(parent) || !isPage(parent)))
      return fail(400, `No page "${parent}" to add to`);
    if (op === 'add') {
      if (isTemplate(parent))
        return fail(400, 'A [param] folder holds only another [param] folder: add a [param] page');
      const bad = checkName(parent, name);
      if (bad) return fail(400, bad);
      const t = String(title || '').trim() || titleCase(name);
      const file = pageFile(join(parent, name));
      onWrite();
      const ids = new Set();
      const heading = {
        ...newWidget('text', ids, { row: HEAD_ROW, rows: 1 }),
        body: [{ style: 'title', text: [{ t }] }],
      };
      const section = newSection(ids, [heading]);
      write(file, {
        version: VERSION,
        kind: 'page',
        id: newPageId(),
        curtainText: t,
        sections: [section],
        meta: { title: t },
      });
      return done({ id: join(parent, name), created: [file] });
    }
    if (!parent) return fail(400, 'No [param] page at the root: add it to a page');
    if (!isParamName(param))
      return fail(
        400,
        `"${param ?? ''}" is not a valid param: a-z first, then a-z, 0-9 and dashes`,
      );
    if (paramsOf(parent).includes(param))
      return fail(400, `[${param}] is in its URL already: pick another name`);
    const has = listDir(dirOf(parent)).find((e) => e.isDirectory() && isParam(e.name));
    if (has) return fail(400, `/${parent}/ already has a [param] page: ${has.name}`);
    const pid = join(parent, paramFolder(param));
    if (!isSlug(source) || !fs.existsSync(abs(sourceFile(source))))
      return fail(400, `No source "${source ?? ''}"`);
    if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(key)))
      return fail(400, `"${key}" is not a property name`);
    onWrite();
    const ids = new Set();
    const main = itemListWidget(root, source, ids, paramsOf(pid), key);
    write(pageFile(pid), {
      version: VERSION,
      kind: 'page',
      id: newPageId(),
      main: main.id,
      sections: [{ ...newSection(ids, [main]), height: 'full', width: 'full' }],
    });
    return done({ id: pid, created: [pageFile(pid)] });
  }

  if (!isPage(id)) return fail(404, `No page "${id ?? ''}"`);
  if (op === 'duplicate') return duplicateOp();
  if (PROTECTED.has(id)) return fail(400, `${id} can't be renamed, moved or deleted`);
  const template = isTemplate(id);

  if (op === 'rename' && !template) {
    const bad = checkName(parentOf(id), name);
    if (bad) return fail(400, bad);
  }
  let before;
  try {
    before = readContentDir(root);
  } catch (err) {
    return fail(400, `Fix the content first: ${err.message}`);
  }
  if (op === 'rename' && template) return renameParamOp(before);
  if (op === 'move') return moveOp(before);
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
    gone.filter((f) => isTemplate(pageIdOf(f))).map((f) => pageSourceOf(before[f])),
  );
  plan = { moves, ...moveLinks(before, moves, { hash: op === 'rename', pages, sources }) };

  if (op === 'rename') {
    const to = join(parentOf(id), name);
    const inside = filesIn(id);
    onWrite();
    fs.renameSync(dirOf(id), dirOf(to));
    const data = JSON.parse(fs.readFileSync(abs(pageFile(to)), 'utf8'));
    if (NAMED_VIEWS[id] && !data.view) write(pageFile(to), { ...data, view: NAMED_VIEWS[id] });
    const prefix = `pages/${id}/`;
    applyPlan((f) => (f.startsWith(prefix) ? `pages/${to}/${f.slice(prefix.length)}` : f));
    return done({
      id: to,
      created: inside.map((f) => `pages/${to}/${f.slice(`pages/${id}/`.length)}`),
      removed: inside,
    });
  }

  function renameParamOp(before) {
    const old = paramOf(id.split('/').at(-1));
    if (!isParamName(name))
      return fail(400, `"${name ?? ''}" is not a valid param: a-z first, then a-z, 0-9 and dashes`);
    if (name === old) return fail(400, `It is [${old}] already`);
    if (paramsOf(parentOf(id)).includes(name))
      return fail(400, `[${name}] is in its URL already: pick another name`);
    const inside = filesIn(id);
    if (inside.some((f) => paramsOf(pageIdOf(f)).includes(name)))
      return fail(400, `[${name}] is used in it already: pick another name`);
    const to = join(parentOf(id), paramFolder(name));
    const prefix = `pages/${id}/`;
    const moved = (f) => `pages/${to}/${f.slice(prefix.length)}`;
    onWrite();
    fs.renameSync(dirOf(id), dirOf(to));
    for (const f of inside) {
      const data = structuredClone(before[f]);
      let changed = false;
      for (const [widget] of eachWidget(data?.sections))
        for (const rule of sourceOf(widget)?.mode === 'url' ? rulesOf(widget.source.where) : [])
          if (rule?.param === old) ((rule.param = name), (changed = true));
      if (changed) writeData(moved(f), data);
    }
    const list = redirectsOf(before);
    const renamed = renameParam(list, pathOfId(id), old, name);
    if (JSON.stringify(renamed) !== JSON.stringify(list))
      writeData(REDIRECTS, { version: VERSION, redirects: renamed });
    return done({ id: to, created: inside.map(moved), removed: inside });
  }

  function moveOp(before) {
    if (template) return fail(400, 'A [param] page stays in its folder');
    if (typeof parent !== 'string') return fail(400, 'Move it where?');
    if (parent !== '' && (PROTECTED.has(parent) || !isPage(parent)))
      return fail(400, `No page "${parent}" to move it into`);
    if (isTemplate(parent)) return fail(400, 'A [param] folder holds only its [param] page');
    if (parent === parentOf(id)) return fail(400, `${id} is there already`);
    if (parent === id || parent.startsWith(`${id}/`))
      return fail(400, `${id} can't go into itself`);
    const name = id.split('/').at(-1);
    const bad = checkName(parent, name);
    if (bad) return fail(400, bad);
    const pid = before[pageFile(id)]?.id;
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
    const inside = filesIn(id);
    onWrite();
    fs.mkdirSync(path.dirname(dirOf(to)), { recursive: true });
    fs.renameSync(dirOf(id), dirOf(to));
    const data = JSON.parse(fs.readFileSync(abs(pageFile(to)), 'utf8'));
    if (NAMED_VIEWS[id] && !data.view) write(pageFile(to), { ...data, view: NAMED_VIEWS[id] });
    const prefix = `pages/${id}/`;
    const moved = (f) => (f.startsWith(prefix) ? `pages/${to}/${f.slice(prefix.length)}` : f);
    applyPlan(moved);
    if (link) writeData(HEADER, linkNav(readJSON(HEADER)));
    return done({ id: to, created: inside.map(moved), removed: inside });
  }

  const removed = filesIn(id);
  onWrite();
  fs.rmSync(dirOf(id), { recursive: true });
  applyPlan((f) => (removed.includes(f) ? null : f));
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
    source: { mode: 'url', from: source, where },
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
    body: { ok: true, ...extra, images: readImages(root), media: readMedia(root) },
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

export function renderOp(render, root, drafts, { path: at, file, data, ids, session } = {}) {
  if (typeof file !== 'string' || !Array.isArray(ids))
    return { status: 400, body: { error: 'No file or ids' } };
  if (typeof at !== 'string' || !at) return { status: 400, body: { error: 'No page path' } };
  const tpl = templateOfPath(at);
  if (tpl) {
    const preview = templatePreview(loadContent(root, draftsFor(drafts, session)), tpl);
    if (!preview || file !== pageFile(preview.route.id))
      return { status: 400, body: { error: `${at} is not a page of ${file}` } };
    const page = preview.content.pages[preview.route.id];
    const html = render.renderRouteSections(preview.route, preview.content, ids, file, page);
    return { status: 200, body: { ok: true, html } };
  }
  if (isTypeSpecimen(at)) {
    const { route, content } = typeSpecimen(loadContent(root, draftsFor(drafts, session)));
    if (file !== pageFile(route.id))
      return { status: 400, body: { error: `${at} is not a page of ${file}` } };
    const page = content.pages[route.id];
    const html = render.renderRouteSections(route, content, ids, file, page);
    return { status: 200, body: { ok: true, html } };
  }
  const problems = checkContent(file, data);
  if (problems.length) return { status: 400, body: { error: problems.join('; ') } };
  const content = loadContent(root, { ...draftsFor(drafts, session), [file]: data });
  const sy = syncedOfPath(at);
  if (sy) {
    const preview = syncedPreview(content, sy, data);
    if (!preview || file !== preview.route.file)
      return { status: 400, body: { error: `${at} is not a page of ${file}` } };
    const html = render.renderRouteSections(preview.route, preview.content, ids, file, data);
    return { status: 200, body: { ok: true, html } };
  }
  const route = render.getRoutes(content, { unbuilt: true }).find((r) => r.path === at);
  if (!route || (docKindOf(file) !== 'footer' && pageFile(route.id) !== file))
    return { status: 400, body: { error: `${at} is not a page of ${file}` } };
  const html = render.renderRouteSections(route, content, ids, file);
  return { status: 200, body: { ok: true, html } };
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
  render = () => import('../render/render.js'),
  updater = null,
}) {
  const log = (msg) => logger.info(`\x1b[32m✓\x1b[0m ${msg}`, { timestamp: true });
  const data = createLocalDataLayer(root, { env, onWrite });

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

      if (route === 'POST /render') {
        const { status, body } = renderOp(await render(), root, drafts, await readJSON(req));
        return sendJSON(res, status, body);
      }

      if (route === 'POST /upload') {
        const type = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim();
        const name = decodeURIComponent(String(req.headers['x-filename'] || ''));
        const body = await readRaw(req, MAX_UPLOAD);
        if (r2Config(env).missing) {
          const { status, body: out } = await uploadLocal(root, { name, type, body });
          if (out.ok) {
            out.media = readMedia(root);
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
