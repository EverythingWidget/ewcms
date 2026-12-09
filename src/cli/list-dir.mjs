import fs from 'node:fs';

/**
 * A folder's entries (Dirent), sorted by name. readdir's own order depends on the runtime and
 * the file system, so a walk that builds a list (the media manifest, the build's file list) goes
 * through this and comes out the same everywhere. Code-unit order, not locale order.
 */
export function listDir(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
