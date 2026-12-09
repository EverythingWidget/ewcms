export const frameOr = (win, ms = 100) =>
  new Promise((done) => {
    win.requestAnimationFrame(() => done());
    setTimeout(done, ms);
  });

export const within = (promise, ms) =>
  Promise.race([
    Promise.resolve(promise).catch(() => {}),
    new Promise((done) => setTimeout(done, ms)),
  ]);
