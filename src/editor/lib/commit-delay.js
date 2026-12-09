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
  };
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    pending = undefined;
  };
  return { push, flush, cancel };
}
