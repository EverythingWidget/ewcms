import fs from 'node:fs';
import path from 'node:path';
import { tableOf } from '../../src/render/route-table.js';

/** A page's id ("pag-…") in a temp site, from its slug ("people/[person]"): the pages op names pages by id. */
export function pidAt(root, slug) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'content/routes.json'), 'utf8'));
  return tableOf({ 'routes.json': data }).pidOf.get(slug);
}

/**
 * `pagesOp` for tests that think in slugs: the op's `id` and `before` are slugs here, handed to the
 * real op as the page ids they stand for. (Ids themselves are tested in pages-ids.test.mjs.)
 */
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
