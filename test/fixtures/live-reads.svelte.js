import { createLive } from '../../src/editor/svelte/state/live.svelte.js';

// flush is the client runtime's flushSync. Importing svelte from Node loads the server build, where flushSync does nothing.
export function watch(store, read, flush) {
  const live = createLive(store);
  let shown;
  const stop = $effect.root(() => {
    const widget = $derived(read(live) || {});
    $effect(() => {
      shown = widget.config?.columns;
    });
  });
  flush();
  return {
    columns: () => (flush(), shown),
    stop,
  };
}
