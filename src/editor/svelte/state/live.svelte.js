import { contentFromFiles, sourceIds } from '../../../render/content/files.js';
import { schemaFor } from '../sources/source-items.js';
import { getRoutes } from '../../../render/content/routes.js';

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
    if (ctxAt !== version) {
      ctx = { ...contentNow(), routes: routesNow() };
      ctxAt = version;
    }
    return ctx;
  };

  let filesAt = -1;
  let files = {};
  let changesAt = -1;
  let changes = 0;
  // one copy of each file per version, shared by every reader (live.current, live.base)
  let copiesAt = -1;
  let currents = {};
  let bases = {};
  const shared = (map, from, file) => {
    if (copiesAt !== version) {
      currents = {};
      bases = {};
      copiesAt = version;
    }
    const copies = map();
    if (!Object.hasOwn(copies, file)) copies[file] = copy(from[file]);
    return copies[file];
  };

  return {
    store,
    /** Shared by every reader. Don't change it. */
    get files() {
      if (filesAt !== version) {
        files = { ...store.current };
        filesAt = version;
      }
      return files;
    },
    /** Shared. Don't change it. */
    get content() {
      version;
      return contentNow();
    },
    get routes() {
      version;
      return routesNow();
    },
    /** Shared. Don't change it. */
    get ctx() {
      version;
      return ctxNow();
    },
    routeOf(path) {
      return this.routes.find((r) => r.path === path);
    },
    /** Shared by every reader of this version. Don't change it. */
    current(file) {
      version;
      return shared(() => currents, store.current, file);
    },
    /** Shared by every reader of this version. Don't change it. */
    base(file) {
      version;
      return shared(() => bases, store.base, file);
    },
    /** Don't change it in place. */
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
