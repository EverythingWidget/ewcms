/**
 * A mock that loads something first (editorState's site content) holds the screenshot until it
 * is in: hold(promise). main.js waits for settled() before it sets the ready flag (data-ready).
 */
const waits = [];

/** Hold the screenshot until `promise` settles; returns it. */
export function hold(promise) {
  waits.push(promise);
  return promise;
}

/**
 * Every held promise settled (also ones held while waiting). A held promise that failed is
 * thrown on, so main.js sets data-ready="failed" and scripts/mock.mjs loads the mock again
 * instead of shooting the error the mock shows in its place.
 */
export async function settled() {
  let failed;
  while (waits.length) {
    for (const r of await Promise.allSettled(waits.splice(0)))
      if (r.status === 'rejected' && !failed) failed = { reason: r.reason };
  }
  if (failed) throw failed.reason;
}

/**
 * What a loaded mock page shows, from its ready flag (lib/page-ready.js): '' while it isn't
 * set; scripts/mock.mjs loads the mock again unless this is 'ok'.
 */
export function loadState({ ready, error, text }) {
  if (!ready) return '';
  if (ready === 'failed') return error || 'failed';
  // drawn, but a part of the mock failed (e.g. its content fetch: "Failed to fetch")
  if ((text || '').includes('Failed to fetch')) return 'Failed to fetch (shown in the mock)';
  return 'ok';
}
