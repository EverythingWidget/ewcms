export function fakeBridge({ doc = null, path = '/' } = {}) {
  const handlers = {};
  const calls = [];
  const record =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
    };
  const bridge = {
    doc,
    calls,
    richEditing: false,
    shownPath: path,
    api: {
      reflow: record('reflow'),
      refresh: record('refresh'),
      remountView: record('remountView'),
      setPageCurtains: record('setPageCurtains'),
      setBackdrop: record('setBackdrop'),
    },
    path: () => bridge.shownPath,
    on(event, fn) {
      (handlers[event] ||= []).push(fn);
    },
    emit(event, ...args) {
      for (const fn of handlers[event] || []) fn(...args);
    },
    called: (name) => calls.filter((c) => c[0] === name),
  };
  for (const name of [
    'navigate',
    'reload',
    'load',
    'clicksChanged',
    'applyCurtain',
    'applyTexts',
    'updateAnimations',
    'replayOne',
    'endRich',
    'patchText',
  ])
    bridge[name] = record(name);
  return bridge;
}

export const fakeOverlay = () => {
  const calls = [];
  return {
    calls,
    refresh: () => calls.push('refresh'),
    wake: () => calls.push('wake'),
    attach: () => calls.push('attach'),
  };
};

export const fakePointer = () => ({ attach() {} });
export const fakeReady = () => ({ reset() {}, drawn() {}, failed() {} });

export const fakeLive = ({ routes = [] } = {}) => ({
  routes,
  content: {},
  routeOf: (path) => routes.find((r) => r.path === path) || null,
});

export function fakeData({ files = {}, fail = null } = {}) {
  const saved = [];
  return {
    saved,
    fail,
    async load() {
      return { files, from: 'test', media: {}, images: {}, r2: false };
    },
    async status() {
      return { files: [], ahead: 0 };
    },
    async save(sent) {
      if (this.fail) throw new Error(this.fail);
      saved.push(sent);
    },
  };
}

export function memoryStorage() {
  const m = new Map();
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k),
  };
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
