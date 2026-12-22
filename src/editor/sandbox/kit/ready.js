const waits = [];
export function hold(promise) {
  waits.push(promise);
  return promise;
}
export async function settled() {
  let failed;
  while (waits.length) {
    for (const r of await Promise.allSettled(waits.splice(0)))
      if (r.status === 'rejected' && !failed) failed = { reason: r.reason };
  }
  if (failed) throw failed.reason;
}
export function loadState({ ready, error, text }) {
  if (!ready) return '';
  if (ready === 'failed') return error || 'failed';
  // drawn, but a part of the mock failed (e.g. its content fetch: "Failed to fetch")
  if ((text || '').includes('Failed to fetch')) return 'Failed to fetch (shown in the mock)';
  return 'ok';
}
