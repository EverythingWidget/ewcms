/**
 * Widget motion: a widget's `motion` picks an animation of the library
 * (content/animations.json, `animations`) and may set its own timing:
 *
 *   "motion": { "animation": "grid-reveal", "delay": 0.3, "trigger": "load" }
 *
 * The library alone says what an animation does (its type, from / to, split, children, ...);
 * a widget only picks one and may override TIMING (duration, ease, delay, stagger, trigger,
 * start, end, scrub). It is rendered as data-motion (the animation) and data-motion-options
 * (the overrides, JSON) on the widget's element, and played by src/client/anim/engine.js on the
 * widget's content (its children, or the animation's `children` inside it), never on the
 * widget's own element.
 *
 * Animation types a widget can use (WIDGET_ANIM_TYPES): entrances (`reveal`, `split`), and
 * scroll-linked ones (`scroll`, `scrub-words`, `parallax`). The others (scatter, hero-title,
 * hover-preview) need their own markup: they stay on data-anim elements inside a widget type.
 *
 * Elements: those data-anim elements inside a widget may get their own animation or timing for
 * this widget only, under `elements`, keyed by their data-anim name (every element with that name
 * in the widget):
 *
 *   "motion": { "elements": { "hero.title": { "animation": "stagger-up", "delay": 0.2 } } }
 *
 * An element's values go over the name's own (animations.json `targets`). Rendered as
 * data-anim-elements (JSON) on the widget's element. `animation` is left out when only elements are set.
 */
import { esc } from '../helpers.js';
import { contentPath, pageFile } from '../files.js';
import { isObject } from '../is.js';
import { eachWidget } from './ids.js';

/** The values a widget (or any element) may set for itself: when and how fast, not what. */
export const TIMING_KEYS = [
  'duration',
  'ease',
  'delay',
  'stagger',
  'trigger',
  'start',
  'end',
  'scrub',
];

/**
 * The site's default timing (animations.json `defaults`, Animations > Motion): what an animation
 * plays with when neither it nor its widget or element sets the value (src/client/anim/engine.js
 * merges it first). Left out: GSAP's own (0.5s, no delay, power1.out).
 */
export const DEFAULT_TIMING = { duration: 'seconds', delay: 'seconds', ease: 'ease' };

/** Shape problems of animations.json `defaults` (undefined: none). */
export function defaultsProblems(d) {
  if (d === undefined) return [];
  if (!isObject(d)) return ['"defaults" must be an object { duration, delay, ease }, or left out'];
  const out = [];
  for (const [k, v] of Object.entries(d)) {
    const want = DEFAULT_TIMING[k];
    if (!want) out.push(`"defaults.${k}" must be left out: only duration, delay and ease`);
    else if (want === 'seconds' && !num(v))
      out.push(`"defaults.${k}" must be a number (0 or more)`);
    else if (want === 'ease' && (typeof v !== 'string' || !v.trim()))
      out.push(`"defaults.${k}" must be an ease name, e.g. "power2.out"`);
  }
  return out;
}

/** Animation types that work on any widget. */
export const WIDGET_ANIM_TYPES = ['reveal', 'split', 'scroll', 'scrub-words', 'parallax'];

const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Shape problems of a widget's `motion` (not whether its animation exists: motionProblems). */
export function checkMotion(m) {
  if (!isObject(m)) return ['"motion" must be an object { animation, ...timing, elements }'];
  const out = [];
  const bad = (k, want) => out.push(`"motion.${k}" must be ${want}`);
  const { elements, ...rest } = m;
  if (elements !== undefined) {
    if (!isObject(elements) || !Object.keys(elements).length)
      bad('elements', 'an object { "<data-anim name>": { animation, ...timing } }, or left out');
    else
      for (const [name, p] of Object.entries(elements)) {
        if (!isObject(p) || !Object.keys(p).length) {
          bad(`elements.${name}`, 'an object { animation, ...timing }');
          continue;
        }
        const { animation, ...timing } = p;
        if (animation !== undefined && (typeof animation !== 'string' || !animation))
          bad(`elements.${name}.animation`, 'the id of an animation');
        out.push(...timingProblems(timing, `elements.${name}.`));
      }
  }
  if (m.animation === undefined && elements !== undefined) {
    if (Object.keys(rest).length) bad('animation', 'set when the widget sets its own timing');
    return out;
  }
  if (typeof m.animation !== 'string' || !m.animation) bad('animation', 'the id of an animation');
  const { animation: _a, ...timing } = rest; // eslint-disable-line no-unused-vars
  return [...out, ...timingProblems(timing, '')];
}

function timingProblems(t, pre) {
  const out = [];
  const bad = (k, want) => out.push(`"motion.${pre}${k}" must be ${want}`);
  for (const [k, v] of Object.entries(t)) {
    if (!TIMING_KEYS.includes(k)) bad(k, `left out: only ${TIMING_KEYS.join(', ')} can be set`);
    else if (['duration', 'delay', 'stagger'].includes(k) && !num(v))
      bad(k, 'a number (0 or more)');
    else if (['ease', 'start', 'end'].includes(k) && typeof v !== 'string') bad(k, 'a string');
    else if (k === 'trigger' && !['load', 'scroll'].includes(v)) bad(k, '"load" or "scroll"');
    else if (k === 'scrub' && typeof v !== 'boolean' && !num(v))
      bad(k, 'true, false or seconds of smoothing');
  }
  return out;
}

/**
 * Widgets whose animation isn't in the library, or can't play on a widget:
 * messages. content: loadContent()'s; files: only these page files (null: all).
 */
/** ": use one of ..." with the ids in animations.json ("" when there are none). */
const idsHint = (animations) => {
  const ids = Object.keys(animations);
  return ids.length ? `: use one of ${ids.join(', ')} (content/animations.json)` : '';
};

export function motionProblems(content, { files = null } = {}) {
  const animations = content.animations?.animations || {};
  const out = [];
  for (const [id, page] of Object.entries(content.pages || {})) {
    const file = pageFile(id, content);
    if (files && !files.has(file)) continue;
    for (const [widget, , at, j] of eachWidget(page?.sections)) {
      const where = `${contentPath(file)}: section ${at + 1}, widget ${j + 1} (${widget.type})`;
      const elements = widget?.motion?.elements;
      if (isObject(elements))
        for (const [name, p] of Object.entries(elements))
          if (typeof p?.animation === 'string' && !animations[p.animation])
            out.push(
              `${where}: element "${name}" uses unknown animation "${p.animation}"${idsHint(animations)}`,
            );
      const animation = widget?.motion?.animation;
      if (typeof animation !== 'string') continue;
      const p = animations[animation];
      if (!p) out.push(`${where}: unknown animation "${animation}"${idsHint(animations)}`);
      else if (!WIDGET_ANIM_TYPES.includes(p.type))
        out.push(
          `${where}: the animation "${animation}" (${p.type}) needs its own markup, not a widget`,
        );
    }
  }
  return out;
}

/** The motion attributes of a widget's element ('' without motion). */
export function motionAttrs(widget) {
  const m = widget?.motion;
  if (!isObject(m)) return '';
  const { animation, elements, ...timing } = m;
  const own = isObject(elements) ? ` data-anim-elements="${esc(JSON.stringify(elements))}"` : '';
  if (typeof animation !== 'string') return own;
  const opts = Object.keys(timing).length
    ? ` data-motion-options="${esc(JSON.stringify(timing))}"`
    : '';
  return ` data-motion="${esc(animation)}"${opts}${own}`;
}
