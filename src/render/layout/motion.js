import { esc } from '../helpers.js';
import { contentPath, pageFile } from '../content/files.js';
import { isObject } from '../is.js';
import { eachWidget } from './ids.js';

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

export const DEFAULT_TIMING = { duration: 'seconds', delay: 'seconds', ease: 'ease' };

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

export const WIDGET_ANIM_TYPES = ['reveal', 'split', 'scroll', 'scrub-words', 'parallax'];

const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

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
