export function nextOption(options, i, dir) {
  const n = options.length;
  if (!n) return -1;
  let j = i;
  for (let k = 0; k < n; k++) {
    j = (j + dir + n) % n;
    if (!options[j]?.disabled) return j;
  }
  return i;
}

export function firstOption(options) {
  return options.findIndex((o) => !o?.disabled);
}

export function lastOption(options) {
  for (let i = options.length - 1; i >= 0; i--) if (!options[i]?.disabled) return i;
  return -1;
}
