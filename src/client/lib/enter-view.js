export function enterView(gsap, view, { enter, reduced, onMount }) {
  if (reduced) {
    onMount(view);
    return gsap.fromTo(view, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 });
  }
  gsap.set(view, enter.from);
  return gsap.fromTo(view, enter.from, {
    autoAlpha: 1,
    y: 0,
    duration: enter.duration,
    ease: enter.ease,
    clearProps: 'transform,opacity,visibility',
    onComplete: () => onMount(view),
  });
}
