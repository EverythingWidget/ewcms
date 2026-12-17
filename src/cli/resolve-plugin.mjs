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

export function useEngine(engine) {
  plugin({
    name: 'ewcms-engine',
    setup(build) {
      build.onLoad({ filter: COPY }, ({ path: file }) => {
        const contents = engineStandIn(engine, file);
        // Bun 1.4 rejects an undefined onLoad return; no stand-in means the file's own source
        return { contents: contents ?? fs.readFileSync(file, 'utf8'), loader: 'js' };
      });
    },
  });
}
