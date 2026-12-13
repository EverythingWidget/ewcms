/**
 * The grid's cell (the grid: src/render/layout/index.js): every section's content width is measured
 * and --cell (floored to 1/64px, cellOf) set on it, before its rows are worked out, on load and
 * whenever the section resizes (ResizeObserver, window resize; both rAF-throttled: at most one
 * flow per frame).
 *
 * Real rows (src/render/layout/flow.js): measures every widget of the view's sections and sets
 * where it sits and how many rows it spans now, as --fr / --frs on the widget and --frows on
 * the section (_layout.scss reads them over the stored --r / --rs / --rows, or on the phone
 * grid --mr / --mrs / --mrows). The stored area is what the page renders with before this
 * runs (and without JS).
 *
 * Measured: an auto widget's height as its content makes it (`.sec--measure` lets every widget
 * be as tall as its content for that read), or an aspect widget's width × ratio; a fixed-rows
 * widget keeps its rows. Then the links (src/render/layout/links.js, data-link / data-mlink on
 * the widget: "<leader id> <gap>"; the leader named by data-widget in the editor, data-tw in an
 * item template, data-lead on the public page) are resolved in their order: a follower's first row is its
 * leader's last row now + 1 + its gap; a free widget stays at its stored row. Run again when
 * the window resizes (on the next frame, at most once a frame while dragging), when a widget's
 * content changes size (images, fonts, the editor's edits; on the next frame) and on reflow()
 * (the editor after it changed a layout).
 *
 * A section with a minimum height (a third, half or all of the screen: sec--h-*) is at least so
 * tall: a widget that fits in it doesn't make it taller by rounding up to a whole row (it gets
 * the whole rows that fit; a screen-high widget's rows may be up to a cell
 * short of the screen, its content still is).
 *
 * The flow itself is ./flow-sections.js (the editor's hidden copy of the preview runs the same).
 */
import { PHONE_MQ } from '../../render/layout/grid.js';
import { flowSections } from './flow-sections.js';

const PHONE = PHONE_MQ;
const widgetsOf = (sec) => [...sec.children].filter((n) => n.matches('.wgt'));

/** Flow every section of `root` for the view on screen; true when something moved. */
function flowAll(root = document) {
  // an editor drag holds the rows still
  if (document.documentElement.hasAttribute('data-flow-hold')) return false;
  return flowSections(root, matchMedia(PHONE).matches);
}

/**
 * Keep the view's sections flowed while it is mounted. onchange: called after a change that
 * wasn't a window resize (ScrollTrigger.refresh: positions moved). measured: the view carries
 * the measured signal (data-measured, #133), for the editor preview's tests: the dev server only
 * (main.js), never a built page. Returns { reflow, stop }.
 */
export function watchRows(view, { onchange = () => {}, measured: signal = false } = {}) {
  let raf = 0;
  let stopped = false;
  // #133: the view says it is measured (data-measured, its width) once its rows are flowed
  // after the fonts loaded; a flow still to come takes that back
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
  };
  // throttled: at most one flow per frame while the window is resized; the last resize event's
  // frame flows the final size
  const onresize = later;
  flowAll(view);
  measured(true);
  observe();
  window.addEventListener('resize', onresize);
  const onready = () => {
    if (stopped) return; // #137: stopped views flow no more
    fontsDone = true;
    later();
  };
  fonts?.ready.then(onready);
  // a font that starts loading later (a style the editor switches to) is measured again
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
    /** The editor changed sections: flow them now (and watch their new widgets). */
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
