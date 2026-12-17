import { gsap, ScrollTrigger, reducedMotion } from '../lib/env.js';

const FADE = 0.8;
const SPAN = 0.5;

export function backdrop(el) {
  if (!el) return null;
  let opts = {};
  try {
    opts = JSON.parse(el.dataset.backdrop || '{}');
  } catch {
    // not JSON: no backdrop options
  }
  const track = el.querySelector('.backdrop__track');
  const images = [...el.querySelectorAll('.backdrop__image')];
  const imgs = images.map((p) => p.querySelector('img'));
  const n = images.length;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  const load = idle(() => imgs.forEach((im) => im && (im.loading = 'eager')));
  imgs.forEach((im) => {
    if (!im) return;
    const done = () => im.classList.add('is-loaded');
    if (im.complete && im.naturalWidth) done();
    else im.addEventListener('load', done, { once: true });
  });

  const whole = { trigger: document.documentElement, start: 0, end: 'max' };
  const ctx = gsap.context(() => {
    if (n < 2 && !(opts.effect === 'fade' && opts.parallax)) return;
    const still = reducedMotion();
    if (opts.effect === 'scroll' && !still) {
      const axis = opts.direction === 'horizontal' ? 'xPercent' : 'yPercent';
      gsap.fromTo(
        track,
        { [axis]: 0 },
        { [axis]: (-100 * (n - 1)) / n, ease: 'none', scrollTrigger: { ...whole, scrub: true } },
      );
      return;
    }
    const black = opts.effect === 'fade' && opts.through === 'black';
    gsap.set(images, { autoAlpha: (i) => (i === 0 ? 1 : 0) });
    if (opts.parallax && !still)
      gsap.fromTo(
        imgs.filter(Boolean),
        { scale: 1.12, yPercent: 3 },
        { scale: 1, yPercent: -3, ease: 'none', scrollTrigger: { ...whole, scrub: true } },
      );
    if (n < 2) return;
    if (opts.scrub && !still && opts.effect === 'fade') {
      const tl = gsap.timeline({ scrollTrigger: { ...whole, scrub: true } });
      tl.set({}, {}, n);
      for (let k = 1; k < n; k++) {
        const at = k - SPAN / 2;
        if (black) {
          tl.to(images[k - 1], { autoAlpha: 0, duration: SPAN / 2, ease: 'none' }, at);
          tl.to(images[k], { autoAlpha: 1, duration: SPAN / 2, ease: 'none' }, at + SPAN / 2);
        } else {
          tl.to(images[k], { autoAlpha: 1, duration: SPAN, ease: 'none' }, at);
          tl.set(images[k - 1], { autoAlpha: 0 }, at + SPAN);
        }
      }
      return;
    }
    let now = 0;
    let tl = null;
    const show = (k) => {
      if (k === now) return;
      const from = images[now];
      const to = images[k];
      now = k;
      tl?.progress(1);
      if (still) {
        gsap.set(images, { autoAlpha: (i) => (i === k ? 1 : 0) });
        return;
      }
      tl = gsap.timeline({
        onComplete: () =>
          gsap.set(
            images.filter((p) => p !== to),
            { autoAlpha: 0 },
          ),
      });
      if (black)
        tl.to(from, { autoAlpha: 0, duration: FADE / 2 }).to(to, {
          autoAlpha: 1,
          duration: FADE / 2,
        });
      else
        tl.set(to, { zIndex: 1 }).to(to, { autoAlpha: 1, duration: FADE }).set(to, { zIndex: '' });
    };
    ScrollTrigger.create({
      ...whole,
      onUpdate: (st) => show(Math.min(n - 1, Math.floor(st.progress * n))),
      onRefresh: (st) => show(Math.min(n - 1, Math.floor(st.progress * n))),
    });
  }, el);

  return () => {
    (window.cancelIdleCallback || clearTimeout)(load);
    ctx.revert();
  };
}
