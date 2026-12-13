/**
 * Source schemas: content/en/sources/<id>.schema.json, next to the list it describes
 * (sources/people.json). A small format of its own, its properties shaped like the widget
 * registry's settings (./widgets/index.js):
 *
 *   {
 *     "label": "People",           the source's name in the editor
 *     "title": "name",             the property that names an item (lists, page titles)
 *     "properties": [{ key, label, type, width?, required?, help?, options?, list? }]
 *   }
 *
 *   type      text | multiline (lines) | number | image (a media/ path or R2 key) |
 *             images (a list of image paths; alt and credit live in images.json) | link (a link object, ./hrefs.js: { href } | { page } | { item }; '' none) |
 *             choice (one of options: ["a", "b"]) | boolean | date (YYYY-MM-DD)
 *             (the property types: ./property-types.js, SOURCE_PROPERTY_TYPES)
 *   width     'half': two half properties side by side in the editor
 *   required  must have a value (an images list: at least one image)
 *   help      a short hint under the label
 *   list      shown under the title in the editor's item lists (Sources)
 *
 * Every item has one key of its own, its `id`: not a property, always there. It is what pages
 * and links point at and the URL of its page ("noor-vermeer"). Keys of an item that its schema
 * doesn't name are kept as they are (not edited, not checked). A source without a schema gets one inferred from its items (inferSchema), so
 * the editor and the checks work the same; a schema file only makes it explicit.
 * Used by the build and Save (checkItems), the routes (title, id) and the editor.
 */
import { IMAGES, contentPath, isSlug, sourceFile } from './files.js';
import { newId } from './layout/ids.js';
import { slugify } from './helpers.js';
import { nearestKey } from './unknown-keys.js';
import { isObject, isExternal, unsafeImageValue } from './is.js';
import { SOURCE_PROPERTY_TYPES, blankOf } from './property-types.js';
import { asLink, linkProblem } from './hrefs.js';

const IMAGE = /^[\w-][\w./-]*\.(?:jpe?g|png|webp|avif|gif)$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "linkLabel" / "link-label" -> "Link label". */
export const labelOf = (key) => {
  const s = String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** An image's path or R2 key (a list of them is an images property). */
const IMAGE_PATH = /\.(jpe?g|png|webp|avif|gif)$/i;

/** A property's type from all of its values (the same for every item, so the editor is stable). */
function inferType(values) {
  if (!values.length) return null;
  if (values.every((v) => typeof v === 'boolean')) return { type: 'boolean' };
  if (values.every((v) => typeof v === 'number')) return { type: 'number', width: 'half' };
  if (values.every((v) => Array.isArray(v)))
    return values.flat().every((p) => typeof p === 'string' && IMAGE_PATH.test(p))
      ? { type: 'images' }
      : null;
  if (!values.every((v) => typeof v === 'string')) return null;
  const filled = values.filter(Boolean);
  if (filled.length && filled.every((v) => IMAGE.test(v))) return { type: 'image' };
  if (filled.some((v) => v.includes('\n') || v.length > 80)) return { type: 'multiline' };
  if (filled.every((v) => v.length <= 24)) return { type: 'text', width: 'half' };
  return { type: 'text' };
}

/**
 * The schema of a source without a schema file, from its items: every key in item order,
 * typed by all its values (numbers, booleans, image lists, media paths, long or short text);
 * keys with mixed or other values (objects) are left out. The title is "name", else "title",
 * else the first text property.
 */
export function inferSchema(id, list) {
  const items = Array.isArray(list) ? list.filter(isObject) : [];
  const keys = [...new Set(items.flatMap((it) => Object.keys(it)))];
  const properties = keys.flatMap((key) => {
    const t = inferType(items.map((it) => it[key]).filter((v) => v !== undefined && v !== null));
    return t ? [{ key, label: labelOf(key), ...t }] : [];
  });
  const text = (k) => properties.some((f) => f.key === k && f.type === 'text');
  return {
    label: labelOf(id),
    title: ['name', 'title'].find(text) ?? properties.find((f) => f.type === 'text')?.key ?? '',
    properties,
  };
}

const inferred = new WeakMap();

/**
 * The schema of source `id` in a render context or content ({ sources, schemas }): its
 * schema file, else inferred from its items (remembered per list).
 */
export function schemaOf(content, id) {
  const own = content?.schemas?.[id];
  if (isObject(own)) return own;
  const list = content?.sources?.[id];
  if (!Array.isArray(list)) return inferSchema(id, []);
  if (!inferred.has(list)) inferred.set(list, inferSchema(id, list));
  return inferred.get(list);
}

/** An item's name: its title property (string or number), else undefined. */
export const itemTitle = (item, schema) => {
  const v = schema?.title ? item?.[schema.title] : undefined;
  return v === undefined || v === null || v === '' ? undefined : String(v);
};

/** Problems with a schema file itself ([] when fine). */
export function checkSchema(s) {
  if (!isObject(s)) return ['must be an object'];
  const out = [];
  if (s.label !== undefined && typeof s.label !== 'string') out.push('"label" must be a string');
  if (s.fields !== undefined)
    return [
      ...out,
      '"fields" is "properties" now: write "properties": [{ "key", "label", "type" }]',
    ];
  if (!Array.isArray(s.properties)) return [...out, '"properties" must be a list'];
  const keys = new Set();
  s.properties.forEach((f, i) => {
    const name = `property ${i + 1}${typeof f?.key === 'string' ? ` ("${f.key}")` : ''}`;
    const bad = (msg) => out.push(`${name}: ${msg}`);
    if (!isObject(f)) return bad('must be an object');
    if (typeof f.key !== 'string' || !f.key) bad('needs a "key"');
    else if (f.key === 'id') bad('"id" is every item\'s own key: it is not a property');
    else if (keys.has(f.key)) bad('another property has this key');
    keys.add(f.key);
    if (!SOURCE_PROPERTY_TYPES.includes(f.type))
      bad(`"type" must be one of ${SOURCE_PROPERTY_TYPES.join(', ')}`);
    if (f.label !== undefined && typeof f.label !== 'string') bad('"label" must be a string');
    if (f.help !== undefined && typeof f.help !== 'string') bad('"help" must be a string');
    if (f.width !== undefined && f.width !== 'half') bad('"width" can only be "half"');
    for (const k of ['required', 'list'])
      if (f[k] !== undefined && typeof f[k] !== 'boolean') bad(`"${k}" must be true or false`);
    if (f.type === 'choice' && !(Array.isArray(f.options) && f.options.length))
      bad('a choice needs "options", a list of values');
    else if (f.options !== undefined && !f.options.every?.((o) => typeof o === 'string'))
      bad('"options" must be a list of strings');
  });
  if (s.title !== undefined && s.title !== '' && !keys.has(s.title))
    out.push('"title" must be the key of one of its properties');
  if (typeof s.title !== 'string' || !s.title) out.push('"title" must name a property');
  return out;
}

const empty = (v) => v === undefined || v === null || v === '';

/** Problems with one value of a property (its type), [] when fine. */
function checkValue(f, v, imageExists) {
  if (empty(v) && f.type !== 'images') return [];
  const want = (what) => [`must be ${what}`];
  // a link: a link object like every other link (page, item or href)
  if (f.type === 'link') {
    const bad = linkProblem(asLink(v));
    return bad ? [bad] : [];
  }
  switch (f.type) {
    case 'number':
      return Number.isFinite(v) ? [] : want('a number');
    case 'boolean':
      return typeof v === 'boolean' ? [] : want('true or false');
    case 'images': {
      if (v === undefined) return [];
      if (!Array.isArray(v) || !v.every((p) => typeof p === 'string' && p))
        return want('a list of image paths');
      return v.flatMap((p, j) =>
        checkValue({ type: 'image' }, p, imageExists).map((m) => `image ${j + 1} ${m}`),
      );
    }
    default:
      if (typeof v !== 'string') return want('text');
  }
  if (f.type === 'date' && !DATE.test(v)) return want('a date (YYYY-MM-DD)');
  if (f.type === 'choice' && !f.options?.includes(v))
    return want(`one of ${f.options?.join(', ')}`);
  // an album's accent is written into the page's <style>: a color only (#rrggbb, as theme colors)
  if (f.key === 'accent' && f.type === 'text' && !/^#[0-9a-f]{6}$/i.test(v))
    return want('a color "#rrggbb"');
  // an image value is written into <img src/srcset>: no quotes, spaces or <
  if (f.type === 'image' && unsafeImageValue(v))
    return want('an image path or URL without quotes, spaces or "<"');
  // the path is inside media/: "media/a.jpg" would be looked up as media/media/a.jpg (#153)
  if (f.type === 'image' && !isExternal(v) && v.startsWith('media/'))
    return [`"${v}": write the path inside media/ (${v.slice(6)})`];
  if (f.type === 'image' && imageExists && !isExternal(v) && !imageExists(v))
    return [`"${v}" is not an image in media/ or ${contentPath(IMAGES)}`];
  return [];
}

/**
 * An item's keys its schema doesn't name (only for a source with a schema file: an inferred
 * schema names whatever the items have). A key one or two letters off a named property: "did
 * you mean". `id` and the `cover` of an images property are the item's own.
 */
function itemKeyProblems(item, schema) {
  const props = (schema.properties || []).map((f) => f.key);
  const hasImages = (schema.properties || []).some((f) => f.type === 'images');
  const known = ['id', ...props, ...(hasImages ? ['cover'] : [])];
  return Object.keys(item)
    .filter((k) => !known.includes(k))
    .map((k) => {
      const near = nearestKey(k, props);
      const fix = near ? `did you mean "${near}"? Otherwise remove it` : 'remove it, or add it to its schema';
      return `"${k}" is not a property of this source (${known.join(', ')}): ${fix}`;
    });
}

/**
 * Problems of a source's items against its schema ([] when fine): required values, types,
 * choice options, images that exist (imageExists(key), when given), valid unique ids.
 * "item 2 (Noor Vermeer): "Year" must be a number".
 */
export function checkItems(list, schema, { imageExists, own = false } = {}) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const ids = new Set();
  list.forEach((item, i) => {
    if (!isObject(item)) return;
    const title = itemTitle(item, schema);
    const name = `item ${i + 1}${title ? ` (${title})` : ''}`;
    // its one key: what pages and links point at, and its URL
    if (!isSlug(item.id))
      out.push(`${name}: "id" must be lowercase words with dashes ("noor-vermeer")`);
    else if (ids.has(item.id)) out.push(`${name}: another item has the id "${item.id}"`);
    ids.add(item.id);
    if (own) out.push(...itemKeyProblems(item, schema).map((p) => `${name}: ${p}`));
    for (const f of schema.properties || []) {
      const v = item[f.key];
      const label = `"${f.label || labelOf(f.key)}"`;
      if (f.required && (f.type === 'images' ? !v?.length : empty(v)))
        out.push(`${name}: ${label} is required`);
      out.push(...checkValue(f, v, imageExists).map((m) => `${name}: ${label} ${m}`));
    }
    // the cover: one of its own images (its path)
    const images = (schema.properties || []).find((f) => f.type === 'images')?.key;
    if (images && typeof item.cover === 'string' && item.cover)
      if (!(Array.isArray(item[images]) && item[images].includes(item.cover)))
        out.push(`${name}: "cover" must be one of its images ("${item.cover}" isn't)`);
  });
  return out;
}

/** Is `key` a known image: in the media manifest or in images.json (R2)? */
export const imageChecker = (media, images) => (key) => !!(media?.[key] || images?.[key]);

/**
 * Every source's problems against its schema, for the build: ["content/en/sources/people.json:
 * item 2 (…): …"]. content: loadContent's (sources, schemas, media, images).
 */
export function checkSources(content) {
  const imageExists = imageChecker(content.media, content.images);
  return Object.keys(content.sources || {}).flatMap((id) =>
    checkItems(content.sources[id], schemaOf(content, id), {
      imageExists,
      own: isObject(content.schemas?.[id]),
    }).map(
      (p) => `${contentPath(sourceFile(id))}: ${p}`,
    ),
  );
}


/**
 * A new item's id, made once from its title ("Noor Vermeer" -> "noor-vermeer"; a number when it
 * is taken: "noor-vermeer-2"). No title: a random one ("itm-k3x9"). It never follows the title.
 */
export function newItemId(title, taken = new Set()) {
  const base = slugify(title);
  if (!base) return newId('itm', taken);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** What is wrong with `id` as the id of item `at` of `list` ('' when nothing). */
export function itemIdProblem(id, list, at) {
  if (!id) return 'Type an id';
  if (!isSlug(id)) return 'Lowercase words with dashes, like noor-vermeer';
  const taken = (Array.isArray(list) ? list : []).some((it, i) => i !== at && it?.id === id);
  return taken ? 'Another item has this id' : '';
}

/** A new item for a source: its id made from its title, every schema property empty (text '', number 0 (a year: this year), false, []), a title "New item N". */
export function newItemOf(schema, list = []) {
  const taken = new Set(list.map((it) => it?.id));
  let n = list.length + 1;
  while (taken.has(`new-item-${n}`)) n++;
  const blank = (f) =>
    f.type === 'number' && f.key === 'year'
      ? new Date().getFullYear()
      : f.type === 'choice' && f.required
        ? f.options[0]
        : blankOf(f.type);
  const title = schema.title ? `New item ${n}` : '';
  const item = {
    id: newItemId(title, taken),
    ...Object.fromEntries((schema.properties || []).map((f) => [f.key, blank(f)])),
  };
  if (schema.title) item[schema.title] = title;
  return item;
}
