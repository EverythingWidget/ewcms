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
import { labelOf, schemaOf } from '../../render/schemas.js';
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
