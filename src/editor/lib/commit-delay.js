// Typing that commits after a pause. Each pending commit is listed until it lands, so a save or
// leaving the page can commit them all first (flushPendingCommits).
const waiting = new Set();
export function flushPendingCommits() {
  for (const d of [...waiting]) d.flush();
}

export function commitDelay(delay, commit) {
  let timer = 0;
  let pending;
  const ms = () => {
    const n = typeof delay === 'function' ? delay() : delay;
    return Number(n) || 0;
  };
  const has = () => pending !== undefined;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    waiting.delete(handle);
    if (!has()) return;
    const value = pending;
    pending = undefined;
    commit(value);
  };
  const push = (value) => {
    pending = value;
    const wait = ms();
    if (!(wait > 0)) return flush();
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, wait);
    waiting.add(handle);
  };
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    pending = undefined;
    waiting.delete(handle);
  };
  const handle = { push, flush, cancel };
  return handle;
}
