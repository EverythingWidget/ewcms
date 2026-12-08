/**
 * The name the editor shows for a file (Eeliya, Dec 8 2026): each thing by its name in the
 * editor, never the folder it is stored in (content/, content/en/, sources/, media/).
 *
 *   editorName('sources/people.json', files)     -> "People" (the source's schema label)
 *   editorName('people', files)                  -> "People" (a source id)
 *   editorName('pages/index.json', files)        -> "Home" (the page's title, page-tree.js titleOf)
 *   editorName('templates/tpl-acrl.json', files) -> the template's name
 *   editorName('site.json', files)               -> "Site settings"
 *   editorNames([...], files)                    -> the names, joined by ", "
 *   imageName(key, keys)                         -> an image's file name ("01.jpg"), with as many
 *                                                  folders in front as it takes to tell it from
 *                                                  another image with the same file name
 *                                                  ("daan-okafor/01.jpg")
 *
 * Publish is the one place a repo path stays (PubFiles.svelte): its list is what git commits.
 */
import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  REDIRECTS,
  SITE,
  STRINGS,
  THEME,
  pageIdOf,
  schemaFile,
  schemaIdOf,
  sourceIdOf,
  templateIdOf,
} from '../../render/files.js';
import { itemTitle, labelOf, schemaOf } from '../../render/schemas.js';
import { parse } from './pointer.js';
import { widgetType } from '../../widgets/index.js';
import { titleOf } from './page-tree.js';
import { plural } from './format.js';

let live = null;
/** main.js: the editor's live state, so a component without `live` can still name a file. */
export const connectEditorName = (l) => (live = l);
const filesNow = (files) => files || live?.files || {};

/** The shared files, by the editor area that edits them. */
const ROOT_NAMES = {
  [SITE]: 'Site settings',
  [THEME]: 'Theme',
  [HEADER]: 'Header',
  [FOOTER]: 'Footer',
  [ANIMATIONS]: 'Animations',
  [IMAGES]: 'Images',
  [REDIRECTS]: 'Redirects',
  [STRINGS]: 'Text',
};

/** A source's name: its schema "label", else its id as a label (schemas.js). */
export function sourceName(id, files) {
  if (!id) return '';
  files = filesNow(files);
  const schema = schemaOf(
    {
      sources: { [id]: files[`sources/${id}.json`]?.items },
      schemas: { [id]: files[schemaFile(id)] },
    },
    id,
  );
  return schema?.label || labelOf(id);
}

/** A template's name: its "name", else its id. */
const templateName = (id, files) => files[`templates/${id}.json`]?.name || id;

/**
 * The editor name of a content file key ("pages/index.json", "sources/people.json",
 * "templates/tpl-….json", a shared file) or a source id ("people"). files: the content files
 * ({ file: data }), e.g. live.store.current.
 */
export function editorName(file, files) {
  files = filesNow(files);
  const f = String(file || '');
  if (ROOT_NAMES[f]) return ROOT_NAMES[f];
  const source = sourceIdOf(f);
  if (source) return sourceName(source, files);
  const schema = schemaIdOf(f);
  if (schema) return `${sourceName(schema, files)} schema`;
  const template = templateIdOf(f);
  if (template) return templateName(template, files);
  const page = pageIdOf(f);
  if (page) return titleOf(files, page);
  if (!f.includes('/') && !f.includes('.')) return sourceName(f, files);
  // anything else: its file name, without folders
  return f.split('/').pop();
}

/** Several files' editor names, ", " between them. */
export const editorNames = (files_, files) =>
  (files_ || []).map((f) => editorName(f, files)).join(', ');

/** "4 items", "1 item". */
export const itemCount = (n) => plural(n, 'item');

const parts = (key) =>
  String(key || '')
    .split('/')
    .filter(Boolean);

/**
 * An image's name in the editor: its file name; when another image in `keys` has the same file
 * name, its folder in front, and more folders until the names differ.
 */
export function imageName(key, keys = []) {
  const { prefix, base } = imageNameParts(key, keys);
  return prefix + base;
}

/**
 * The same, split where a narrow label may cut it: { prefix, base }. `base` is the file name
 * (always shown); `prefix` is the folders in front of it ('' when the file name alone is enough),
 * which a label too narrow for both shortens with “…” (see .name-cut in MediaModal).
 */
export function imageNameParts(key, keys = []) {
  const mine = parts(key);
  if (!mine.length) return { prefix: '', base: '' };
  if (/^https?:/i.test(String(key))) return { prefix: '', base: String(key) };
  const base = mine.at(-1);
  const others = (keys || []).filter((k) => k !== key && parts(k).at(-1) === base);
  if (!others.length) return { prefix: '', base };
  for (let n = 2; n <= mine.length; n++) {
    const tail = mine.slice(-n).join('/');
    if (!others.some((k) => parts(k).slice(-n).join('/') === tail))
      return { prefix: `${mine.slice(-n, -1).join('/')}/`, base };
  }
  return { prefix: mine.length > 1 ? `${mine.slice(0, -1).join('/')}/` : '', base };
}

/** Every image key the editor knows (local media/ and R2), for imageName. */
export const imageKeys = (media) => [
  ...new Set([...Object.keys(media?.manifest || {}), ...Object.keys(media?.images || {})]),
];

/** Settings whose editor label is not just their key. */
const SETTING_LABELS = { 'site.json#ogImage': 'Share image' };

const isIndex = (p) => /^\d+$/.test(p ?? '');
const nth = (p) => Number(p) + 1;

/** A schema property's label ("cover" -> "Cover"), from the source's schema. */
function propertyLabel(id, key, files) {
  const schema = schemaOf(
    {
      sources: { [id]: files[`sources/${id}.json`]?.items },
      schemas: { [id]: files[schemaFile(id)] },
    },
    id,
  );
  return { schema, label: schema?.properties?.find((f) => f.key === key)?.label ?? labelOf(key) };
}

/**
 * Where a value is, in editor terms (Eeliya, Dec 8 2026): the place's editor name, then the
 * section, the widget's type, the item, joined by " › ", never a content JSON pointer like
 * "sections / #1 / widgets / #1 / src".
 *
 *   pages/about/index.json  #/sections/0/widgets/0/src           -> "About › Section 1 › Image"
 *   pages/index.json        #/sections/0/widgets/0/images/2/src  -> "Home › Section 1 › Hero › Image 3"
 *   sources/people.json     #/items/0/cover                      -> "People › Noor Vermeer › Cover"
 *   site.json               #/ogImage                            -> "Site settings › Share image"
 */
export function editorWhere(file, ptr, files) {
  files = filesNow(files);
  const parts = parse(ptr);
  const out = [editorName(file, files)];
  const data = files[file];
  const source = sourceIdOf(file);
  if (parts[0] === 'sections' && isIndex(parts[1])) {
    out.push(`Section ${nth(parts[1])}`);
    let rest = parts.slice(2);
    if (rest[0] === 'widgets' && isIndex(rest[1])) {
      const widget = data?.sections?.[parts[1]]?.widgets?.[rest[1]];
      out.push(widgetType(widget?.type)?.label ?? (widget?.type ? labelOf(widget.type) : 'Widget'));
      rest = rest.slice(2);
    }
    // an image in the widget's list of images: "Image 3"
    const at = rest.findIndex((p, i) => p === 'images' && isIndex(rest[i + 1]));
    if (at >= 0) out.push(`Image ${nth(rest[at + 1])}`);
    else if (rest[0] === 'config' && rest[1] === 'items' && isIndex(rest[2]))
      out.push(`${rest[3] === 'image' ? 'Image' : 'Item'} ${nth(rest[2])}`);
    return out.filter(Boolean).join(' › ');
  }
  if (source && parts[0] === 'items' && isIndex(parts[1])) {
    const item = data?.items?.[parts[1]];
    const { schema } = propertyLabel(source, parts[2], files);
    out.push(itemTitle(item, schema) || `Item ${nth(parts[1])}`);
    if (parts[2]) {
      if (parts[2] === 'images' && isIndex(parts[3])) out.push(`Image ${nth(parts[3])}`);
      else out.push(propertyLabel(source, parts[2], files).label);
    }
    return out.filter(Boolean).join(' › ');
  }
  // a header menu item (header.json "header"): the menu is one widget, "Header › Menu"
  if (file === HEADER && parts[0] === 'header' && isIndex(parts[1])) {
    out.push('Menu');
    return out.filter(Boolean).join(' › ');
  }
  // anything else (a setting): its key as a label
  const last = [...parts].reverse().find((p) => !isIndex(p));
  if (last) out.push(SETTING_LABELS[`${file}#${last}`] ?? labelOf(last));
  return out.filter(Boolean).join(' › ');
}
