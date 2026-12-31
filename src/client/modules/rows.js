import { PHONE_MQ } from '../../render/layout/grid.js';
import { flowSections } from './flow-sections.js';

const PHONE = PHONE_MQ;
const widgetsOf = (sec) => [...sec.children].filter((n) => n.matches('.wgt'));

function flowAll(root = document) {
  // data-flow-hold: an editor drag keeps the rows where they are
  if (document.documentElement.hasAttribute('data-flow-hold')) return false;
  return flowSections(root, matchMedia(PHONE).matches);
}

export function watchRows(view, { onchange = () => {}, measured: signal = false } = {}) {
  let raf = 0;
  let stopped = false;
  // data-measured is the view width once rows have flowed after fonts loaded
  const fonts = document.fonts;
  let fontsDone = !fonts;
  const width = () => String(Math.round(view.getBoundingClientRect().width));
  const measured = (on) => {
    if (!signal) return;
    if (on && fontsDone) view.setAttribute('data-measured', width());
    else view.removeAttribute('data-measured');
  };
  const later = () => {
    measured(false);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const changed = flowAll(view);
      measured(!document.documentElement.hasAttribute('data-flow-hold'));
      if (changed) onchange();
    });
  };
  const ro = new ResizeObserver(later);
  const observe = () => {
    ro.disconnect();
    for (const sec of view.querySelectorAll('.sec')) {
      ro.observe(sec);
      for (const el of widgetsOf(sec)) for (const k of el.children) ro.observe(k);
    }
    for (const slide of view.querySelectorAll('.car__slide')) ro.observe(slide);
  };
  const onresize = later;
  flowAll(view);
  measured(true);
  observe();
  window.addEventListener('resize', onresize);
  const onready = () => {
    if (stopped) return;
    fontsDone = true;
    later();
  };
  fonts?.ready.then(onready);
  const onloading = () => {
    fontsDone = false;
    measured(false);
  };
  const onloadingdone = () => {
    fontsDone = true;
    later();
  };
  fonts?.addEventListener('loading', onloading);
  fonts?.addEventListener('loadingdone', onloadingdone);
  return {
    reflow() {
      const changed = flowAll(view);
      measured(!document.documentElement.hasAttribute('data-flow-hold'));
      observe();
      return changed;
    },
    stop() {
      stopped = true;
      fonts?.removeEventListener('loading', onloading);
      fonts?.removeEventListener('loadingdone', onloadingdone);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', onresize);
    },
  };
}
