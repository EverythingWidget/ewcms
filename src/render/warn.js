/** Warn once per message (templates render every page, and again on every dev request). */
const warned = new Set();
export function warnOnce(msg, tag = 'images') {
  if (warned.has(msg)) return;
  warned.add(msg);
  console.warn(`[${tag}] ${msg}`);
}

/**
 * Where the render is in the content, for messages: "content/en/pages/pag-home.json: section 1,
 * widget 2 (Button)" ('' outside a widget). A section and a widget set it while they render.
 */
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

/** The findings of the render that `ewcms check` refuses (collectProblems); null when not collecting. */
let found = null;

/**
 * A mistake in the content that the render copes with (a link to nowhere becomes "#", a missing
 * image a plain <img>): a build warning, like warnOnce, and a problem for `ewcms check`, which
 * renders the site with collectProblems. The message names the place and says what to change.
 */
export function warnProblem(msg, tag = 'layout') {
  const text = place ? `${place}: ${msg}` : msg;
  found?.add(text);
  warnOnce(text, tag);
}

/** What `fn` (a render) found by warnProblem: the messages, each once. */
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
