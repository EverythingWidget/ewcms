export function createRenderJobs() {
  const waiting = new Map();
  return {
    add(root, ids, only = null) {
      const queued = waiting.get(root);
      if (queued) {
        for (const id of ids) queued.ids.add(id);
        if (queued.only !== only) queued.only = null;
        return null;
      }
      const job = { ids: new Set(ids), only };
      waiting.set(root, job);
      return job;
    },
    start(root, job) {
      if (waiting.get(root) === job) waiting.delete(root);
      return [...job.ids];
    },
  };
}
