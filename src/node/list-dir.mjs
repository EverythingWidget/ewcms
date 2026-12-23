import fs from 'node:fs';

const byCodeUnit = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export function listDir(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort(byCodeUnit);
}
