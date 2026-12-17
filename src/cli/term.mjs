const ASCII = {
  '→': '->',
  '←': '<-',
  '➜': '>',
  '·': '-',
  '•': '*',
  '…': '...',
  '✓': 'ok',
  '✔': 'ok',
  '✗': 'x',
  '✖': 'x',
  '│': '|',
  '─': '-',
  '—': '-',
  '–': '-',
  '⚠': '!',
};
const NON_ASCII = /[^\p{ASCII}]/gu;

export const toAscii = (text) => String(text).replace(NON_ASCII, (c) => ASCII[c] ?? '?');

export function wantsAscii(
  env = process.env,
  platform = process.platform,
  stream = process.stdout,
) {
  if (env.EWCMS_ASCII === '1') return true;
  if (env.EWCMS_ASCII === '0') return false;
  return platform === 'win32' && !stream.isTTY;
}

export function asciiOutput() {
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    stream.write = (chunk, ...rest) =>
      write(typeof chunk === 'string' ? toAscii(chunk) : chunk, ...rest);
  }
}
