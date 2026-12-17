const where = (u) => u.pathname + u.search + u.hash;

export const queueNav = (running, asked) =>
  running && where(running) === where(asked.url) ? null : asked;

export const nextNav = (queued, here) =>
  queued && where(queued.url) !== where(here) ? queued : null;
