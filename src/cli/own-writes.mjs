const UNCOMPARED_WRITE_MS = 2000;

export function createOwnWrites(now = Date.now) {
  const recordedText = new Map();
  let uncomparedUntil = 0;
  return {
    wrote(written) {
      if (!written) uncomparedUntil = now() + UNCOMPARED_WRITE_MS;
      else for (const [file, text] of written) recordedText.set(file, text);
    },
    isOwn(file, text) {
      if (recordedText.has(file)) {
        if (recordedText.get(file) === text) return true;
        recordedText.delete(file);
      }
      return now() < uncomparedUntil;
    },
  };
}
