import config from '@site-content/animations.json';
import { gsap, reducedMotion } from '../lib/env.js';
import { types } from './types.js';
import { isObject } from '../../render/is.js';

const merge = (...objs) => {
  const out = {};
  for (const o of objs) {
    if (!o) continue;
    for (const [k, v] of Object.entries(o)) {
      out[k] =
        v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object'
          ? merge(out[k], v)
          : v;
    }
  }
  return out;
};

export const pageKey = (pathname = location.pathname) =>
  pathname.endsWith('/') || pathname.endsWith('.html') ? pathname : pathname + '/';

const parse = (json) => {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
};

// scroll-tied types ignore the default ease and stay linear unless they set one
const SCROLLED = new Set(['scroll', 'scrub-words', 'parallax']);
const defaultsFor = (animation) => {
  const d = isObject(config.defaults) ? config.defaults : {};
  if (!SCROLLED.has(animation.type) || d.ease === undefined) return d;
  const { ease: _e, ...rest } = d; // eslint-disable-line no-unused-vars
  return rest;
};

const elementOf = (el, id) =>
  parse(el?.closest?.('[data-anim-elements]')?.dataset.animElements)?.[id] || {};

export function resolve(id, el) {
  const target = config.targets[id];
  if (!target) {
    console.warn(`[anim] no target "${id}" in ${__SITE_CONTENT_ROOT__}/animations.json`);
    return null;
  }
  const key = el?.dataset.animKey;
  const own = elementOf(el, id);
  const animationName = own.animation || target.animation;
  const animation = config.animations[animationName];
  if (!animation) {
    console.warn(`[anim] "${key || id}" uses unknown animation "${animationName}"`);
    return null;
  }
  const inline = parse(el?.dataset.animOptions);
  return merge(defaultsFor(animation), animation, target, own, inline, {
    id,
    key,
    animation: animationName,
  });
}

export function resolveWidget(el) {
  const name = el.dataset.motion;
  const animation = config.animations[name];
  if (!animation) {
    console.warn(`[anim] a widget uses unknown animation "${name}"`);
    return null;
  }
  return merge(defaultsFor(animation), animation, parse(el.dataset.motionOptions), {
    id: name,
    animation: name,
    widget: true,
  });
}

function widgetTargets(el, spec) {
  return { targets: spec.children ? [...el.querySelectorAll(spec.children)] : [...el.children] };
}

function assignKeys(els, page = pageKey()) {
  const seen = {};
  for (const el of els) {
    const id = el.dataset.anim;
    seen[id] = (seen[id] ?? -1) + 1;
    el.dataset.animKey = `${page}|${id}|${seen[id]}`;
  }
}

export function setConfig(next) {
  const assign = (target, src) => {
    for (const k of Object.keys(target)) if (!(k in src)) delete target[k];
    for (const [k, v] of Object.entries(src)) {
      if (isObject(v) && isObject(target[k])) assign(target[k], v);
      else target[k] = isObject(v) || Array.isArray(v) ? structuredClone(v) : v;
    }
  };
  assign(config, next);
}

function play(el, reduce) {
  const widget = el.dataset.motion !== undefined;
  if (!widget && el.dataset.anim === undefined) return { el, revert() {} };
  const spec = widget ? resolveWidget(el) : resolve(el.dataset.anim, el);
  const run = spec && types[spec.type];
  // show it before the from-state paints in this same frame, or the hidden state flashes
  const visibility = el.style.visibility;
  if (!widget) el.style.visibility = 'inherit';
  const cleanups = [];
  const onCleanup = (fn) => cleanups.push(fn);
  const ctx = gsap.context(() => {
    if (!run) return;
    try {
      run(el, spec, { reduce, onCleanup, ...(widget && widgetTargets(el, spec)) });
    } catch (err) {
      console.error(`[anim] ${spec.id} failed`, err);
    }
  }, el);
  return {
    el,
    revert() {
      cleanups.splice(0).forEach((fn) => fn());
      ctx.revert();
      if (!widget) el.style.visibility = visibility;
    },
  };
}

export function mount(root, { extraRoots = [] } = {}) {
  const reduce = reducedMotion();
  const roots = [root, ...extraRoots];
  const els = roots.flatMap((r) => [...r.querySelectorAll('[data-anim]')]);
  assignKeys(els);
  const widgets = roots.flatMap((r) => [...r.querySelectorAll('[data-motion]')]);
  // widgets before inner [data-anim] elements, so those measure the widget's from-state
  const running = [...widgets, ...els].map((el) => play(el, reduce));
  return {
    revert() {
      running.splice(0).forEach((r) => r.revert());
    },
    replay(el) {
      const at = running.findIndex((r) => r.el === el);
      if (at < 0) return false;
      running[at].revert();
      running[at] = play(el, reduce);
      return true;
    },
  };
}

export const transitions = config.transitions;
export const interactions = config.interactions || {};
export { config };
