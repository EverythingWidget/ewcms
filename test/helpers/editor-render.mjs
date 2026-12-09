import { createLocalDataLayer } from '../../src/editor/server/local-data-layer.mjs';
import { previewContent } from '../../src/editor/lib/preview-content.js';
import { previewSections } from '../../src/render/preview-sections.js';

/**
 * The sections the editor renders in its preview (src/editor/preview-render.js): from the site
 * at `root` as the editor loads it (GET /__editor/content), with `files` and `data` (the edited
 * file's) edited. { html } | { error }.
 */
export function editorRender(root, { files = {}, ...req }) {
  const loaded = createLocalDataLayer(root).load();
  const edited = { ...loaded.files, ...files };
  if (req.data !== undefined && typeof req.file === 'string') edited[req.file] = req.data;
  return previewSections(
    previewContent(edited, { manifest: loaded.media, images: loaded.images }),
    req,
  );
}
