const warned = new Set();
export function warnOnce(msg, tag = 'images') {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`[${tag}] ${msg}`);
}

let place = '';
export function atPlace(here, fn) {
  const before = place;
  place = here;
  try {
    return fn();
  } finally {
    place = before;
  }
}

let found = null;

export function warnProblem(msg, tag = 'layout') {
  const text = place ? `${place}: ${msg}` : msg;
  found?.add(text);
  warnOnce(text, tag);
}

export function collectProblems(fn) {
  const before = found;
  found = new Set();
  try {
    fn();
    return [...found];
  } finally {
    found = before;
  }
}
