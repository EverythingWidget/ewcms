import fs from 'node:fs';
import path from 'node:path';
import { tableOf } from '../../src/render/content/route-table.js';

export function pidAt(root, slug) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'content/routes.json'), 'utf8'));
  return tableOf({ 'routes.json': data }).pidOf.get(slug);
}

export const bySlug = (pagesOp) => (root, body = {}, ...rest) =>
  pagesOp(
    root,
    {
      ...body,
      ...(typeof body.id === 'string' ? { id: pidAt(root, body.id) ?? body.id } : {}),
      ...(typeof body.before === 'string' ? { before: pidAt(root, body.before) ?? body.before } : {}),
    },
    ...rest,
  );
