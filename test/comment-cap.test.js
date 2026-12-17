import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'espree';

const root = fileURLToPath(new URL('..', import.meta.url));

const EXPRESSION_KEYWORDS = new Set([
  'await',
  'case',
  'default',
  'delete',
  'do',
  'else',
  'extends',
  'in',
  'instanceof',
  'new',
  'of',
  'return',
  'throw',
  'typeof',
  'void',
  'yield',
]);

const EXTENSIONS = new Map([
  ['.js', 'js'],
  ['.mjs', 'js'],
  ['.cjs', 'js'],
  ['.svelte', 'svelte'],
  ['.css', 'css'],
  ['.scss', 'scss'],
  ['.sass', 'scss'],
]);

const FIXTURES = [
  ['template', 'const s = `\n// not a comment\n`;\n', 'js', 0],
  ['line', '// yes\nconst x = 1;\n', 'js', 1],
  ['block', '/*\nhello\n*/\ncode\n', 'js', 3],
  ['inline', 'const x = 1; // no\n', 'js', 0],
  ['regex', 'const re = /\\/\\//;\n', 'js', 0],
  ['regex block', 'const re = /\\/\\*/;\nconst x = 1;\n', 'js', 0],
  ['continued string', 'const s = "\\\n// not a comment\\\n";\n', 'js', 0],
  ['interp comment', 'const s = `${\n// yes\n1}\n`;\n', 'js', 1],
  ['css url', '.a {\n  background: url("http://x");\n}\n', 'css', 0],
  ['css string block', '.a {\n  content: "/*";\n  color: red;\n}\n', 'css', 0],
  ['scss line', '.a {\n  // yes\n  color: red;\n}\n', 'scss', 1],
  ['css not line', '.a {\n  // no\n}\n', 'css', 0],
  [
    'svelte',
    '<p>\n  // not\n</p>\n<!--\nyes\n-->\n<script>\nconst s = `\n// no\n`;\n// yes\n</script>\n<style lang="scss">\n.a { // no }\n// yes\n</style>\n',
    'svelte',
    5,
  ],
];

function isLineBreak(text, i) {
  const c = text[i];
  return c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029';
}

function skipLineBreak(text, i) {
  if (text[i] === '\r' && text[i + 1] === '\n') return i + 2;
  return i + 1;
}

function isIdentStart(c) {
  return (
    (c >= 'a' && c <= 'z') ||
    (c >= 'A' && c <= 'Z') ||
    c === '_' ||
    c === '$' ||
    c.charCodeAt(0) > 127
  );
}

function isIdentPart(c) {
  return isIdentStart(c) || (c >= '0' && c <= '9');
}

function scanRegexEnd(text, i, end) {
  let j = i + 1;
  let klass = false;
  while (j < end && !isLineBreak(text, j)) {
    const c = text[j];
    if (c === '\\') {
      j += 1;
      if (j < end && !isLineBreak(text, j)) j += 1;
      continue;
    }
    if (c === '[') klass = true;
    else if (c === ']' && klass) klass = false;
    else if (c === '/' && !klass) {
      j += 1;
      while (j < end && /[a-z]/i.test(text[j])) j += 1;
      return j;
    }
    j += 1;
  }
  return -1;
}

function scanJs(text, start, end, ranges, stopBrace) {
  let i = start;
  let mode = 'code';
  let quote = '';
  const quoteStack = [];
  const interp = [];
  let brace = 0;
  let regexOk = true;

  while (i < end) {
    const c = text[i];
    const n = text[i + 1];

    if (mode === 'string') {
      if (c === '\\') {
        i += 1;
        if (i < end) i = isLineBreak(text, i) ? skipLineBreak(text, i) : i + 1;
        continue;
      }
      if (quote !== '`' && isLineBreak(text, i)) {
        mode = 'code';
        continue;
      }
      if (c === quote) {
        mode = 'code';
        regexOk = false;
        i += 1;
        continue;
      }
      if (quote === '`' && c === '$' && n === '{') {
        quoteStack.push(quote);
        mode = 'code';
        brace += 1;
        interp.push(brace);
        regexOk = true;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (c === ' ' || c === '\t' || c === '\f' || c === '\v') {
      i += 1;
      continue;
    }
    if (isLineBreak(text, i)) {
      i = skipLineBreak(text, i);
      continue;
    }
    if (c === '/' && n === '/') {
      const from = i;
      i += 2;
      while (i < end && !isLineBreak(text, i)) i += 1;
      ranges.push({ start: from, end: i });
      continue;
    }
    if (c === '/' && n === '*') {
      const from = i;
      i += 2;
      while (i < end && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      if (i < end) i += 2;
      ranges.push({ start: from, end: i });
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c;
      mode = 'string';
      i += 1;
      continue;
    }
    if (c === '/' && regexOk) {
      const closed = scanRegexEnd(text, i, end);
      if (closed > i) {
        i = closed;
        regexOk = false;
        continue;
      }
    }
    if (c === '{') {
      brace += 1;
      regexOk = true;
      i += 1;
      continue;
    }
    if (c === '}') {
      if (interp.length && brace === interp[interp.length - 1]) {
        interp.pop();
        brace -= 1;
        quote = quoteStack.pop();
        mode = 'string';
        i += 1;
        continue;
      }
      if (stopBrace && brace === 0) return i;
      if (brace > 0) brace -= 1;
      regexOk = false;
      i += 1;
      continue;
    }
    if (c === '(' || c === '[') {
      regexOk = true;
      i += 1;
      continue;
    }
    if (c === ')' || c === ']') {
      regexOk = false;
      i += 1;
      continue;
    }
    if (isIdentStart(c)) {
      const from = i;
      i += 1;
      while (i < end && isIdentPart(text[i])) i += 1;
      regexOk = EXPRESSION_KEYWORDS.has(text.slice(from, i));
      continue;
    }
    if (c >= '0' && c <= '9') {
      i += 1;
      while (i < end && /[0-9A-Za-z_.]/.test(text[i])) i += 1;
      regexOk = false;
      continue;
    }
    if (c === '.' && n === '.' && text[i + 2] === '.') {
      regexOk = true;
      i += 3;
      continue;
    }
    if (c === '=' && n === '>') {
      regexOk = true;
      i += 2;
      continue;
    }
    if ('=?:;,!+-*%&|^~<>'.includes(c)) {
      regexOk = true;
      i += 1;
      if (i < end && text[i] === c && c !== '!') i += 1;
      if (i < end && text[i] === '=' && '=!<>'.includes(c)) i += 1;
      continue;
    }
    regexOk = false;
    i += 1;
  }
  return end;
}

function scanStyle(text, start, end, ranges, lineComments) {
  let i = start;
  let quote = '';
  while (i < end) {
    const c = text[i];
    const n = text[i + 1];
    if (quote) {
      if (c === '\\') {
        i += 1;
        if (i < end) i = isLineBreak(text, i) ? skipLineBreak(text, i) : i + 1;
        continue;
      }
      if (c === quote) quote = '';
      else if (isLineBreak(text, i)) {
        quote = '';
        continue;
      }
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      i += 1;
      continue;
    }
    if (c === '/' && n === '*') {
      const from = i;
      i += 2;
      while (i < end && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      if (i < end) i += 2;
      ranges.push({ start: from, end: i });
      continue;
    }
    if (lineComments && c === '/' && n === '/') {
      const from = i;
      i += 2;
      while (i < end && !isLineBreak(text, i)) i += 1;
      ranges.push({ start: from, end: i });
      continue;
    }
    i += 1;
  }
}

function attribute(tag, name) {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`,
    'i',
  ).exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : '';
}

function readTag(text, i) {
  if (text[i] !== '<') return null;
  let j = i + 1;
  const closing = text[j] === '/';
  if (closing) j += 1;
  const nameStart = j;
  while (j < text.length && /[A-Za-z0-9_:-]/.test(text[j])) j += 1;
  if (j === nameStart) return null;
  const name = text.slice(nameStart, j).toLowerCase();
  let quote = '';
  while (j < text.length) {
    const c = text[j];
    if (quote) {
      if (c === quote) quote = '';
      j += 1;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      j += 1;
      continue;
    }
    if (c === '>') {
      return { name, closing, contentStart: j + 1, lang: attribute(text.slice(i, j + 1), 'lang') };
    }
    j += 1;
  }
  return null;
}

function findClose(text, from, name) {
  const lower = text.toLowerCase();
  const needle = `</${name}`;
  let i = from;
  while (i < text.length) {
    const at = lower.indexOf(needle, i);
    if (at < 0) return { contentEnd: text.length, tagEnd: text.length };
    let k = at + needle.length;
    while (k < text.length && /\s/.test(text[k])) k += 1;
    if (text[k] === '>') return { contentEnd: at, tagEnd: k + 1 };
    i = at + 1;
  }
  return { contentEnd: text.length, tagEnd: text.length };
}

function scanSvelte(text, ranges) {
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('<!--', i)) {
      const from = i;
      const close = text.indexOf('-->', i + 4);
      i = close < 0 ? text.length : close + 3;
      ranges.push({ start: from, end: i });
      continue;
    }
    const tag = readTag(text, i);
    if (tag && !tag.closing && (tag.name === 'script' || tag.name === 'style')) {
      const close = findClose(text, tag.contentStart, tag.name);
      if (tag.name === 'script') scanJs(text, tag.contentStart, close.contentEnd, ranges, false);
      else {
        const lang = tag.lang.toLowerCase();
        scanStyle(
          text,
          tag.contentStart,
          close.contentEnd,
          ranges,
          lang === 'scss' || lang === 'sass',
        );
      }
      i = close.tagEnd;
      continue;
    }
    if (text[i] === '{') {
      const closeAt = scanJs(text, i + 1, text.length, ranges, true);
      i = closeAt < text.length && text[closeAt] === '}' ? closeAt + 1 : closeAt;
      continue;
    }
    i += 1;
  }
}

function jsRanges(text) {
  const options = {
    ecmaVersion: 'latest',
    comment: true,
    range: true,
    ecmaFeatures: { globalReturn: true },
  };
  const attempts = [
    { sourceType: 'module' },
    { sourceType: 'script' },
    { sourceType: 'commonjs' },
    { sourceType: 'module', ecmaFeatures: { globalReturn: true, jsx: true } },
  ];
  let last;
  for (const extra of attempts) {
    try {
      const ast = parse(text, { ...options, ...extra });
      return (ast.comments ?? []).map((comment) => ({ start: comment.start, end: comment.end }));
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

function rangesFor(text, kind) {
  const ranges = [];
  if (kind === 'js') return jsRanges(text);
  if (kind === 'svelte') {
    scanSvelte(text, ranges);
    return ranges;
  }
  scanStyle(text, 0, text.length, ranges, kind === 'scss');
  return ranges;
}

function scannedJsRanges(text) {
  const ranges = [];
  scanJs(text, 0, text.length, ranges, false);
  return ranges;
}

function isBlank(text, start, end) {
  for (let i = start; i < end; i += 1) {
    const c = text[i];
    if (c !== ' ' && c !== '\t' && c !== '\f' && c !== '\v') return false;
  }
  return true;
}

function lineIsComment(text, start, end, ranges) {
  let r = 0;
  while (r < ranges.length && ranges[r].end <= start) r += 1;
  for (let i = start; i < end; i += 1) {
    const c = text[i];
    if (c === ' ' || c === '\t' || c === '\f' || c === '\v') continue;
    while (r < ranges.length && ranges[r].end <= i) r += 1;
    const range = ranges[r];
    if (!range || i < range.start || i >= range.end) return false;
  }
  return true;
}

function countLines(text, ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  let nonBlank = 0;
  let full = 0;
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && !isLineBreak(text, j)) j += 1;
    if (!isBlank(text, i, j)) {
      nonBlank += 1;
      if (lineIsComment(text, i, j, sorted)) full += 1;
    }
    if (j >= text.length) break;
    i = skipLineBreak(text, j);
  }
  return { nonBlank, full };
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.generated' || name.includes('.generated')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else {
      const kind = EXTENSIONS.get(extname(name));
      if (kind) out.push({ path, kind, rel: relative(root, path) });
    }
  }
}

function readSource(path) {
  const text = readFileSync(path, 'utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function measure(tree) {
  const files = [];
  walk(join(root, tree), files);
  let nonBlank = 0;
  let full = 0;
  const ranked = [];
  for (const file of files) {
    const text = readSource(file.path);
    let ranges;
    try {
      ranges = rangesFor(text, file.kind);
    } catch (error) {
      throw new Error(`${file.rel}: ${error.message}`, { cause: error });
    }
    const counts = countLines(text, ranges);
    nonBlank += counts.nonBlank;
    full += counts.full;
    if (counts.full) ranked.push({ rel: file.rel, full: counts.full });
  }
  return { nonBlank, full, files: ranked, scanned: files.length };
}

function withinCap(counts) {
  return counts.full * 100 <= counts.nonBlank;
}

function describeCounts(label, counts) {
  const ratio = counts.nonBlank === 0 ? 0 : (counts.full / counts.nonBlank) * 100;
  const most = counts.files
    .filter((file) => file.full > 0)
    .sort((a, b) => b.full - a.full || a.rel.localeCompare(b.rel))
    .slice(0, 8)
    .map((file) => `${file.rel} ${file.full}`)
    .join(', ');
  return `${label} ${ratio.toFixed(4)}% (${counts.full}/${counts.nonBlank} non-blank lines)${most ? `; most: ${most}` : ''}`;
}

test('full-line comments stay within 1% of non-blank lines in src and test', () => {
  for (const [label, text, kind, full] of FIXTURES) {
    assert.equal(countLines(text, rangesFor(text, kind)).full, full, label);
    if (kind === 'js') {
      assert.equal(countLines(text, scannedJsRanges(text)).full, full, `${label} string scan`);
    }
  }

  const spaced = '// yes\n\nconst x = 1;\n';
  assert.deepEqual(countLines(spaced, rangesFor(spaced, 'js')), { nonBlank: 2, full: 1 });
  assert.equal(withinCap({ full: 1, nonBlank: 100 }), true);
  assert.equal(withinCap({ full: 1, nonBlank: 99 }), false);

  const self = readSource(fileURLToPath(import.meta.url));
  assert.equal(countLines(self, rangesFor(self, 'js')).full, 0);

  const src = measure('src');
  const tests = measure('test');
  assert.ok(src.scanned > 100, 'src/ was not scanned');
  assert.ok(tests.scanned > 100, 'test/ was not scanned');
  assert.ok(withinCap(src), describeCounts('src/', src));
  assert.ok(withinCap(tests), describeCounts('test/', tests));
});
