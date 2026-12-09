/**
 * A Bun runtime plugin (bin/ewcms.mjs installs it): when a site's own files (its widgets,
 * functions/) import "ewcms" or "ewcms/…" and the site's node_modules holds another copy of
 * ewcms, every file of that copy loads as a re-export of the running engine's same file, so the
 * site and the engine share one module (one widget registry), never two.
 * (Bun runs a plugin's onResolve for relative imports only, not for a package name, so the swap is
 * made when the copy's file loads.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { plugin, Transpiler } from 'bun';

const real = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};
const COPY = /^(.*[\\/]node_modules[\\/]ewcms)[\\/](.+\.m?js)$/;

/**
 * The source that stands in for `file`, a file of another copy of ewcms ("…/node_modules/ewcms/
 * <rel>"): a re-export of `engine`'s <rel>. null when `file` is not in such a copy, is the
 * engine's own file, or the engine has no such file.
 */
export function engineStandIn(engine, file) {
  const m = COPY.exec(file);
  if (!m) return null;
  const mine = path.join(engine, m[2]);
  if (!fs.existsSync(mine)) return null;
  if (real(mine) === real(file)) return null;
  const url = JSON.stringify(mine);
  const hasDefault = new Transpiler()
    .scan(fs.readFileSync(mine, 'utf8'))
    .exports.includes('default');
  return `export * from ${url};${hasDefault ? ` export { default } from ${url};` : ''}`;
}

/** Make `engine`'s files the ones a copy of ewcms in node_modules loads as, from now on. */
export function useEngine(engine) {
  plugin({
    name: 'ewcms-engine',
    setup(build) {
      build.onLoad({ filter: COPY }, ({ path: file }) => {
        const contents = engineStandIn(engine, file);
        // Bun 1.4 rejects an undefined return from onLoad: no stand-in means the file's own source
        return { contents: contents ?? fs.readFileSync(file, 'utf8'), loader: 'js' };
      });
    },
  });
}
