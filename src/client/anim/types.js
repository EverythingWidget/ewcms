import { gsap, ScrollTrigger, SplitText, finePointer } from '../lib/env.js';
import { flags } from './flags.js';

const tweenVars = (spec, extra = {}) => ({
  duration: spec.duration,
  ease: spec.ease,
  delay: spec.delay,
  stagger: spec.stagger,
  ...extra,
});

const clampScrollPos = (pos) =>
  typeof pos === 'string' && !pos.startsWith('clamp(') ? `clamp(${pos})` : pos;

const scrubOf = (spec) => (spec.scrub === true ? true : Number(spec.scrub) || true);

export const scrollVars = (spec, trigger) => {
  if (spec.trigger !== 'scroll') return {};
  if (spec.scrub) {
    const scrub = scrubOf(spec);
    return {
      scrollTrigger: {
        trigger,
        start: clampScrollPos(spec.start, trigger),
        end: clampScrollPos(spec.end || 'top 40%', trigger),
        scrub,
      },
    };
  }
  const start = clampScrollPos(spec.start, trigger);
  // clamp() parks an already-visible start at 0, which scroll never crosses, so play it at the top
  const onRefresh = (self) => {
    if (self.start <= 0 && self.scroll() <= 0 && !self.animation?.progress())
      self.animation?.play();
  };
  // a start clamped to 0 is never above the top, so the preview's reset would leave it blank; play again
  const onLeaveBack = (self) => {
    if (self.start <= 0) self.animation?.restart();
  };
  return {
    scrollTrigger: flags.preview
      ? { trigger, start, toggleActions: 'play none none reset', onRefresh, onLeaveBack }
      : { trigger, start, once: true, onRefresh },
  };
};

// opacity, not autoAlpha: visibility:hidden drops the text from find-in-page and screen readers
const readable = (spec, vars) => {
  if (spec.trigger !== 'scroll' || !vars || !('autoAlpha' in vars)) return vars;
  const { autoAlpha, ...rest } = vars;
  return { ...rest, opacity: autoAlpha };
};

const targetsOf = (el, spec, ctx) =>
  ctx.targets || (spec.children ? [...el.querySelectorAll(spec.children)] : [el]);

function reveal(el, spec, ctx) {
  const targets = targetsOf(el, spec, ctx);
  if (!targets.length) return;
  if (ctx.reduce) return gsap.set(targets, { ...spec.to, clearProps: 'clipPath,transform' });
  gsap.fromTo(
    targets,
    readable(spec, spec.from),
    tweenVars(spec, {
      ...readable(spec, spec.to),
      ...scrollVars(spec, ctx.trigger || (ctx.targets ? targets[0] : el)),
    }),
  );
}

function scroll(el, spec, ctx) {
  const targets = targetsOf(el, spec, ctx);
  if (ctx.reduce || !targets.length) return;
  const scrub = typeof spec.scrub === 'number' && spec.scrub > 0 ? spec.scrub : true;
  gsap.fromTo(targets, spec.from || {}, {
    ...spec.to,
    ease: spec.ease || 'none',
    stagger: spec.stagger || 0,
    scrollTrigger: {
      trigger: ctx.trigger || el,
      start: clampScrollPos(spec.start || 'top bottom', ctx.trigger || el),
      end: clampScrollPos(spec.end || 'bottom top', ctx.trigger || el),
      scrub,
      invalidateOnRefresh: true,
    },
  });
}

const splitClasses = {
  linesClass: 'split-line',
  wordsClass: 'split-word',
  charsClass: 'split-char',
};

// spans, because the text sits in p and headings; an aria-label only on headings, where it is allowed
const splitOpts = (el) => ({
  ...splitClasses,
  tag: 'span',
  aria: /^H[1-6]$/.test(el.tagName) ? 'auto' : 'none',
});

function split(el, spec, ctx) {
  if (ctx.reduce) return;
  const type = spec.split === 'chars' ? 'chars,words' : spec.split === 'lines' ? 'lines' : 'words';
  for (const t of targetsOf(el, spec, ctx)) {
    const s = SplitText.create(t, {
      type,
      mask: spec.mask,
      ...splitOpts(t),
      autoSplit: spec.split === 'lines',
      onSplit: (self) =>
        gsap.fromTo(
          self[spec.split],
          readable(spec, spec.from),
          tweenVars(spec, { ...readable(spec, spec.to), ...scrollVars(spec, ctx.trigger || t) }),
        ),
    });
    ctx.onCleanup(() => s.revert());
  }
}

function scrubWords(el, spec, ctx) {
  if (ctx.reduce) return;
  for (const t of targetsOf(el, spec, ctx)) {
    const s = SplitText.create(t, {
      type: 'words',
      ...splitOpts(t),
      autoSplit: true,
      onSplit: (self) =>
        gsap.fromTo(
          self.words,
          { opacity: spec.fromOpacity },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: {
              trigger: ctx.trigger || t,
              start: clampScrollPos(spec.start, ctx.trigger || t),
              end: clampScrollPos(spec.end, ctx.trigger || t),
              scrub: spec.scrub === undefined || spec.scrub === false ? true : spec.scrub,
            },
          },
        ),
    });
    ctx.onCleanup(() => s.revert());
  }
}

function parallax(el, spec, ctx) {
  if (ctx.reduce) return;
  const speed = Number(spec.speedPct) || 10;
  for (const t of targetsOf(el, spec, ctx)) {
    gsap.set(t, { scale: 1 + (speed * 2.2) / 100 });
    gsap.fromTo(
      t,
      { yPercent: -speed },
      {
        yPercent: speed,
        ease: 'none',
        scrollTrigger: {
          trigger: ctx.trigger || t.parentElement,
          start: clampScrollPos(spec.start || 'top bottom', ctx.trigger || t.parentElement),
          end: clampScrollPos(spec.end || 'bottom top', ctx.trigger || t.parentElement),
          scrub: scrubOf(spec),
        },
      },
    );
  }
}

function scatter(el, spec, { reduce }) {
  const items = [...el.querySelectorAll('[data-depth]')].filter((i) => i.offsetParent !== null);
  if (reduce || !items.length) return;
  const hero = el.closest('[data-hero]') || el;
  const hb = hero.getBoundingClientRect();
  const cx = hb.left + hb.width / 2;
  const cy = hb.top + hb.height / 2;
  const { intro, drift, scroll } = spec;
  const rnd = gsap.utils.random;

  items.forEach((item, i) => {
    const depth = parseFloat(item.dataset.depth) || 0.5;
    const b = item.getBoundingClientRect();
    const frame = item.querySelector('.scatter__frame');
    gsap.from(frame, {
      x: (cx - (b.left + b.width / 2)) * 0.75,
      y: (cy - (b.top + b.height / 2)) * 0.75,
      scale: intro.fromScale,
      rotation: rnd(-10, 10),
      autoAlpha: 0,
      duration: intro.duration,
      ease: intro.ease,
      delay: intro.delay + i * intro.stagger,
    });
    gsap.to(item.querySelector('.scatter__drift'), {
      x: rnd(-drift.amplitudePx, drift.amplitudePx),
      y: rnd(-drift.amplitudePx, drift.amplitudePx),
      rotation: rnd(-drift.rotationDeg, drift.rotationDeg),
      duration: rnd(drift.minDurationSec, drift.maxDurationSec),
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      delay: intro.delay + intro.duration * 0.6,
    });
    gsap.to(item, {
      y: () => -window.innerHeight * (scroll.distanceVh / 100) * depth,
      ease: 'none',
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        invalidateOnRefresh: true,
      },
    });
  });
}

function heroTitle(el, spec, { reduce, onCleanup }) {
  if (reduce) return;
  const s = SplitText.create(el, { type: 'chars,words', mask: 'words', ...splitOpts(el) });
  onCleanup(() => s.revert());
  gsap.fromTo(s.chars, spec.from, tweenVars(spec, spec.to));
  const hero = el.closest('[data-hero]') || el;
  const fromScroll = Object.fromEntries(
    Object.keys(spec.scroll).map((k) => [
      k,
      k === 'autoAlpha' || k === 'opacity' || k === 'scale' ? 1 : 0,
    ]),
  );
  gsap.fromTo(el, fromScroll, {
    ...spec.scroll,
    ease: 'none',
    immediateRender: false,
    scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
  });
}

function hoverPreview(el, spec, { reduce, onCleanup }) {
  const list = document.querySelector(`[data-project-list="${el.dataset.previewFor}"]`);
  if (!list || !finePointer()) {
    el.style.display = 'none';
    return;
  }
  const imgs = [...el.querySelectorAll('img')];
  gsap.set(el, { xPercent: -50, yPercent: -50, autoAlpha: 0, scale: 0.85 });
  gsap.set(imgs, { autoAlpha: 0 });
  const glide = reduce ? 0 : Number(spec.glideSec) || 0;
  const yTo = gsap.quickTo(el, 'y', { duration: glide, ease: 'power3' });
  const rows = [...list.querySelectorAll('[data-prow]')];
  let active = -1,
    visible = false;

  const anchor = (i) => {
    const lb = list.getBoundingClientRect();
    const hb = rows[i].querySelector('.prow__head').getBoundingClientRect();
    return { x: lb.left + lb.width * ((Number(spec.xPct) || 72) / 100), y: hb.top + hb.height / 2 };
  };
  const place = (i, instant) => {
    const { x, y } = anchor(i);
    gsap.set(el, { x });
    if (instant) gsap.set(el, { y });
    else yTo(y);
  };
  const show = (i) => {
    if (i !== active) {
      if (imgs[active]) gsap.to(imgs[active], { autoAlpha: 0, duration: 0.3 });
      gsap.to(imgs[i], { autoAlpha: 1, duration: 0.3 });
      active = i;
    }
    place(i, !visible);
    if (!visible)
      gsap.to(el, {
        autoAlpha: 1,
        scale: 1,
        duration: reduce ? 0 : 0.5,
        ease: 'expo.out',
        overwrite: 'auto',
      });
    visible = true;
  };
  const hide = () => {
    visible = false;
    gsap.to(el, {
      autoAlpha: 0,
      scale: 0.85,
      duration: reduce ? 0 : 0.35,
      ease: 'power2.in',
      overwrite: 'auto',
    });
  };
  const enters = rows.map((row) => {
    const head = row.querySelector('.prow__head');
    const fn = () => (row.classList.contains('is-open') ? hide() : show(+row.dataset.previewIndex));
    head.addEventListener('pointerenter', fn);
    head.addEventListener('pointerleave', hide);
    head.addEventListener('click', hide);
    return () => {
      head.removeEventListener('pointerenter', fn);
      head.removeEventListener('pointerleave', hide);
      head.removeEventListener('click', hide);
    };
  });
  // smooth scrolling moves rows under a still pointer without enter or leave events, so track the row under the pointer each frame
  let px = 0,
    py = 0;
  const track = (e) => ((px = e.clientX), (py = e.clientY));
  const verify = () => {
    if (!visible) return;
    const head = document.elementFromPoint(px, py)?.closest('.prow__head');
    const row = head && list.contains(head) ? head.closest('[data-prow]') : null;
    if (!row || row.classList.contains('is-open')) hide();
    else if (+row.dataset.previewIndex !== active) show(+row.dataset.previewIndex);
    else place(active, false);
  };
  gsap.ticker.add(verify);
  window.addEventListener('pointermove', track, { passive: true });
  onCleanup(() => {
    gsap.ticker.remove(verify);
    window.removeEventListener('pointermove', track);
    enters.forEach((f) => f());
  });
}

export const types = {
  reveal,
  scroll,
  split,
  'scrub-words': scrubWords,
  parallax,
  scatter,
  'hero-title': heroTitle,
  'hover-preview': hoverPreview,
};

export { ScrollTrigger };
