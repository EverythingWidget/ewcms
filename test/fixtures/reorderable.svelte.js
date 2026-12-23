export function reorderable(initial) {
  let items = $state(initial);
  return {
    get items() {
      return items;
    },
    move(from, to) {
      const next = [...items];
      next.splice(to, 0, ...next.splice(from, 1));
      items = next;
    },
  };
}
