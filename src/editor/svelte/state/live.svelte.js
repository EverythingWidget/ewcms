import { contentFromFiles, sourceIds } from '../../../render/content/files.js';
import { schemaFor } from '../sources/source-items.js';
import { getRoutes } from '../../../render/content/routes.js';
import { media } from './media.svelte.js';

const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

export function createLive(store) {
  let version = $state(0);
  store.on(() => version++);
  let routesAt = -1;
  let routes = [];
  let contentAt = -1;
  let content = {};
  const contentNow = () => {
    if (contentAt !== version) {
      content = contentFromFiles(store.current);
      contentAt = version;
    }
    return content;
  };
  const routesNow = () => {
    if (routesAt !== version) {
      routes = getRoutes(contentNow(), { unbuilt: true });
      routesAt = version;
    }
    return routes;
  };

  let ctxAt = -1;
  let ctx = {};
  const ctxNow = () => {
    const downloads = media.downloads;
    if (ctxAt !== version || ctx.files !== downloads) {
      ctx = {
        ...contentNow(),
        routes: routesNow(),
        media: media.manifest,
        images: media.images,
        files: downloads,
      };
      ctxAt = version;
    }
    return ctx;
  };

  let filesAt = -1;
  let files = {};
  let changesAt = -1;
  let changes = 0;
  let copiesAt = -1;
  let sharedCurrents = {};
  let sharedBases = {};
  const sharedCopy = (map, from, file) => {
    if (copiesAt !== version) {
      sharedCurrents = {};
      sharedBases = {};
      copiesAt = version;
    }
    const copies = map();
    if (!Object.hasOwn(copies, file)) copies[file] = copy(from[file]);
    return copies[file];
  };

  return {
    store,
    get files() {
      if (filesAt !== version) {
        files = { ...store.current };
        filesAt = version;
      }
      return files;
    },
    get content() {
      version;
      return contentNow();
    },
    get routes() {
      version;
      return routesNow();
    },
    get ctx() {
      version;
      return ctxNow();
    },
    routeOf(path) {
      return this.routes.find((r) => r.path === path);
    },
    current(file) {
      version;
      return sharedCopy(() => sharedCurrents, store.current, file);
    },
    base(file) {
      version;
      return sharedCopy(() => sharedBases, store.base, file);
    },
    get(file, ptr) {
      version;
      return store.get(file, ptr);
    },
    copy(file, ptr) {
      version;
      return copy(store.get(file, ptr));
    },
    changed(file, ptr) {
      version;
      return store.changedAt(file, ptr);
    },
    changedItem(file, ptr, id) {
      version;
      return store.changedItem(file, ptr, id);
    },
    get canUndo() {
      version;
      return store.canUndo();
    },
    get canRedo() {
      version;
      return store.canRedo();
    },
    get loaded() {
      version;
      return Object.keys(store.current).length > 0;
    },
    get sources() {
      version;
      return sourceIds(store.current);
    },
    schema(file) {
      version;
      return schemaFor(store, file);
    },
    read(fn) {
      version;
      return fn(store);
    },
    get changes() {
      if (changesAt !== version) {
        changes = store.changeCount();
        changesAt = version;
      }
      return changes;
    },
  };
}
