// Which changes of a content file were made by the editor's own server writes (and so are no news
// to the editor) and which by someone else, such as an agent. A write that comes with its text is
// told by comparing the file with that text, with no time limit: the same text again (the watcher
// can report one write twice) is still the editor's, any other text is not. Only a write that
// brings no text (a page or media operation) can't be compared, so changes in the moments right
// after it count as the editor's.
const UNKNOWN_MS = 2000;

export function createOwnWrites(now = Date.now) {
  const texts = new Map();
  let unknownUntil = 0;
  return {
    // `written`: Map or pairs of [file, text]
    wrote(written) {
      if (!written) unknownUntil = now() + UNKNOWN_MS;
      else for (const [file, text] of written) texts.set(file, text);
    },
    // `text`: what the file holds now, null when it is gone
    isOwn(file, text) {
      if (texts.has(file)) {
        if (texts.get(file) === text) return true;
        texts.delete(file);
      }
      return now() < unknownUntil;
    },
  };
}
