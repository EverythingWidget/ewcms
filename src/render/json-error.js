/**
 * Where and why a text is not JSON, the same on every runtime: JSON.parse's own message differs
 * (Node says "at position N", Bun gives no position at all), so the first mistake is found here.
 *   jsonError(text) → null when the text is JSON, else { index, message, line, column }
 * (line and column count from 1, the column in characters).
 */
const WS = ' \t\n\r';
const LITERALS = ['true', 'false', 'null'];

class Stop extends Error {
  constructor(index, message) {
    super(message);
    this.index = index;
  }
}

const show = (text, i) => (i >= text.length ? 'end of the text' : JSON.stringify(text[i]));

function scan(text) {
  let i = 0;
  const skip = () => {
    while (i < text.length && WS.includes(text[i])) i++;
  };
  const fail = (what) => {
    throw new Stop(
      i,
      i >= text.length
        ? `unexpected end of the text, ${what}`
        : `unexpected ${show(text, i)}, ${what}`,
    );
  };
  const string = () => {
    i++;
    for (;;) {
      const c = text[i];
      if (c === undefined) fail('the string is not closed');
      if (c === '"') return void i++;
      if (c < ' ') fail('a line break or control character in a string must be escaped');
      if (c === '\\') {
        i++;
        const e = text[i];
        if (e === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) {
            i++;
            fail('\\u needs four hex digits');
          }
          i += 5;
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) i++;
        else fail('not a valid escape');
      } else i++;
    }
  };
  const number = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) {
      if (text[i] === '-') i++;
      fail('expected a digit');
    }
    i += m[0].length;
  };
  const value = () => {
    skip();
    const c = text[i];
    if (c === '{') {
      i++;
      skip();
      if (text[i] === '}') return void i++;
      for (;;) {
        skip();
        if (text[i] !== '"') fail('expected a property name in double quotes');
        string();
        skip();
        if (text[i] !== ':') fail("expected ':' after the property name");
        i++;
        value();
        skip();
        if (text[i] === ',') i++;
        else if (text[i] === '}') return void i++;
        else fail("expected ',' or '}'");
      }
    }
    if (c === '[') {
      i++;
      skip();
      if (text[i] === ']') return void i++;
      for (;;) {
        value();
        skip();
        if (text[i] === ',') i++;
        else if (text[i] === ']') return void i++;
        else fail("expected ',' or ']'");
      }
    }
    if (c === '"') return string();
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    const word = LITERALS.find((w) => text.startsWith(w, i));
    if (word) return void (i += word.length);
    fail('expected a value');
  };
  value();
  skip();
  if (i < text.length) fail('nothing may follow the value');
}

export function jsonError(text) {
  try {
    scan(text);
    return null;
  } catch (err) {
    if (!(err instanceof Stop)) throw err;
    const before = text.slice(0, err.index).split('\n');
    return {
      index: err.index,
      message: err.message,
      line: before.length,
      column: [...before.at(-1)].length + 1,
    };
  }
}
