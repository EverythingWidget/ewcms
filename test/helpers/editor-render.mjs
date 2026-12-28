import { createLocalDataLayer } from '../../src/editor/server/local-data-layer.mjs';
import { previewContent } from '../../src/editor/lib/preview-content.js';
import { previewSections } from '../../src/render/preview-sections.js';

export function editorRender(root, { files = {}, ...req }) {
  const loaded = createLocalDataLayer(root).load();
  const edited = { ...loaded.files, ...files };
  if (req.data !== undefined && typeof req.file === 'string') edited[req.file] = req.data;
  return previewSections(
    previewContent(edited, {
      manifest: loaded.media,
      images: loaded.images,
      downloads: loaded.downloads,
    }),
    req,
  );
}
