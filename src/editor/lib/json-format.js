const isObj = (v) => v !== null && typeof v === 'object';
const flat = (v) => Object.values(v).every((x) => !isObj(x));
const flatItem = (x) => !isObj(x) || (Array.isArray(x) ? x.every((y) => !isObj(y)) : flat(x));
const size = (x) => (Array.isArray(x) ? x.length : Object.keys(x).length);
const mustBreak = (v) =>
  v.length > 1 &&
  v.every((x) => isObj(x) && Array.isArray(x) === Array.isArray(v[0]) && size(x) > 1);
const flatItems = (v) => Array.isArray(v) && v.every(flatItem) && !mustBreak(v);
const oneLine = (v) => {
  if (Array.isArray(v))
    return `[${v.map((x) => (isObj(x) ? oneLine(x) : JSON.stringify(x))).join(', ')}]`;
  const entries = Object.entries(v).filter(([, x]) => x !== undefined);
  return entries.length
    ? `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(', ')} }`
    : '{}';
};

function fmt(value, indent, prefixLen, width, comma = false) {
  if (!isObj(value)) return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value) ? flatItems(value) : flat(value)) {
    const line = oneLine(value);
    if (indent.length + prefixLen + line.length + (comma ? 1 : 0) <= width) return line;
  }
  const inner = indent + '  ';
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    const last = value.length - 1;
    return `[\n${value.map((x, i) => inner + fmt(x, inner, 0, width, i < last)).join(',\n')}\n${indent}]`;
  }
  const entries = Object.entries(value).filter(([, x]) => x !== undefined);
  if (!entries.length) return '{}';
  return `{\n${entries
    .map(([k, x], i) => {
      const key = `${JSON.stringify(k)}: `;
      return inner + key + fmt(x, inner, key.length, width, i < entries.length - 1);
    })
    .join(',\n')}\n${indent}}`;
}

export function formatJSON(value, { width = 100 } = {}) {
  return fmt(value, '', 0, width) + '\n';
}
