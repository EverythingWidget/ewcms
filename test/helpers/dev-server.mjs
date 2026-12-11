import { createServer } from 'vite';
import { siteConfig } from '../../vite.js';
import { SITE_B } from '../fixtures/index.mjs';
import { ownViteCache } from './vite-cache.mjs';

/** The dev server on the fixture site, with and without the kit photos (listening on a free port). */
export async function devServer(kitPhotos) {
  const before = process.env.EWCMS_KIT_PHOTOS;
  if (kitPhotos) process.env.EWCMS_KIT_PHOTOS = '1';
  else delete process.env.EWCMS_KIT_PHOTOS;
  try {
    const server = await createServer({
      ...(await siteConfig({ root: SITE_B })),
      configFile: false,
      cacheDir: ownViteCache(),
      logLevel: 'error',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    return server;
  } finally {
    if (before === undefined) delete process.env.EWCMS_KIT_PHOTOS;
    else process.env.EWCMS_KIT_PHOTOS = before;
  }
}

