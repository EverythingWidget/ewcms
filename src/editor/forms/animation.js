import { readFormSchema } from './schema.js';
import widgetMotionSchema from './widget-motion.form.schema.json';
import animEditorSchema from './anim-editor.form.schema.json';
import curtainSchema from './entrance-curtain.form.schema.json';
import curtainStepsSchema from './entrance-curtain-steps.form.schema.json';
import entranceFadeSchema from './entrance-fade.form.schema.json';
import entrancePageCurtainSchema from './entrance-page-curtain.form.schema.json';
import motionDefaultsSchema from './motion-defaults.form.schema.json';
import motionSchema from './motion.form.schema.json';
import { curtainMode } from '../../render/content/transitions.js';
import { CURTAIN_ROWS } from '../lib/curtain-rows.js';
import { keepFor } from '../lib/keep-for.js';
import {
  GROUPS,
  PROPS,
  TIMING,
  dig,
  inherited,
  isTiming,
  missingProps,
  propFields,
} from '../lib/motion-model.js';
import { compile } from '../lib/pointer.js';

const WIDGET_MOTION = readFormSchema(widgetMotionSchema);
const ANIM_EDITOR = readFormSchema(animEditorSchema);
const CURTAIN = readFormSchema(curtainSchema);
const CURTAIN_STEPS = readFormSchema(curtainStepsSchema);
const ENTRANCE_FADE = readFormSchema(entranceFadeSchema);
const ENTRANCE_PAGE_CURTAIN = readFormSchema(entrancePageCurtainSchema);
const MOTION_DEFAULTS = readFormSchema(motionDefaultsSchema);
const MOTION = readFormSchema(motionSchema);
const MOTION_BY_PTR = Object.fromEntries(MOTION.fields.map((f) => [f.pointer, f]));

export function widgetMotionFormSchema(file, ptr, animation, options) {
  return {
    ...WIDGET_MOTION,
    save: file + '#' + ptr.replace(/\/motion$/, ''),
    fields: WIDGET_MOTION.fields.map((f) => ({
      ...f,
      file,
      ptr,
      value: animation ?? '',
      options,
    })),
  };
}

export function animEditorFormSchema(file, ptr, animation, options) {
  return {
    ...ANIM_EDITOR,
    save: file + '#' + ptr,
    fields: ANIM_EDITOR.fields.map((f) => ({
      ...f,
      file,
      ptr: ptr + '/animation',
      value: animation,
      options,
    })),
  };
}

export function curtainFormSchema(file, base, { total, ease }) {
  return {
    ...CURTAIN,
    save: file + '#' + base,
    fields: CURTAIN.fields.map((f) => {
      const next = {
        ...f,
        file,
        ptr: f.pointer ? base + (f.pointer === '/' ? '' : f.pointer) : base,
      };
      if (f.pointer === '/total') return { ...next, value: total };
      if (f.pointer === '/ease') return { ...next, value: ease };
      return next;
    }),
  };
}

export function curtainStepsFormSchema(file, base, edit, { individual, shared }) {
  return {
    ...CURTAIN_STEPS,
    save: file + '#' + base,
    fields: CURTAIN_STEPS.fields.map((f) => {
      const rel = f.pointer;
      const pair = CURTAIN_ROWS.find((r) => r.pair && rel === r.pair + '/ease');
      return {
        ...f,
        file,
        ptr: base + rel,
        value:
          f.type === 'ease'
            ? individual
              ? edit.get(base + rel) || shared
              : shared
            : edit.shown(rel),
        ...(pair && !individual
          ? { hint: 'Not in effect: shared ease is active. Pick an ease to switch to per-step.' }
          : {}),
      };
    }),
  };
}

export function entranceFadeFormSchema() {
  return ENTRANCE_FADE;
}

export function motionDefaultsFormSchema({ gsap } = {}) {
  if (gsap) return MOTION_DEFAULTS;
  return {
    ...MOTION_DEFAULTS,
    fields: MOTION_DEFAULTS.fields.map((f) =>
      f.pointer === '/defaults/ease' ? { ...f, type: 'text', placeholder: 'power1.out' } : f,
    ),
  };
}

export function entrancePageCurtainFormSchema(live, route, page, text) {
  const stored = text ? live.get(text.file, text.ptr) : undefined;
  const mode = page ? curtainMode(live.get(page.file, page.ptr)) : 'global';
  const title = String(route?.title || '')
    .split('|')[0]
    .trim();
  const fields = ENTRANCE_PAGE_CURTAIN.fields
    .filter((f) => {
      if (f.pointer === '/curtain') return stored !== '';
      if (f.action === 'clear-curtain-text') return stored !== '';
      if (f.action === 'restore-curtain-text') return stored === '';
      return true;
    })
    .map((f) => {
      if (f.type === 'hint')
        return {
          ...f,
          text:
            mode === 'off'
              ? 'No curtain when you navigate here: a page fade.'
              : 'The site’s curtain; its timing is one setting for every page.',
        };
      if (f.pointer === '/transition')
        return {
          ...f,
          file: page.file,
          ptr: page.ptr,
          label: route?.template ? 'On every item page' : 'On this page',
          value: mode,
        };
      if (f.pointer === '/curtain')
        return {
          ...f,
          file: text.file,
          ptr: text.ptr,
          edit: route.curtainEdit,
          label: route?.template ? 'Curtain text (this item)' : 'Curtain text',
          placeholder: title,
          value: stored,
        };
      return f;
    });
  return {
    ...ENTRANCE_PAGE_CURTAIN,
    save: page ? page.file + '#' + page.ptr : '',
    fields,
  };
}

const pathPtr = (path) => compile(path);

function motionTemplate(path) {
  const key = '/' + path.at(-1);
  if (path[0] === 'from' || path[0] === 'to') return null;
  return MOTION_BY_PTR[key] || MOTION_BY_PTR['/' + path.join('/')];
}

function motionFieldFromDef(def, ctx) {
  const { file, ptr, live, m, scope, library, widget } = ctx;
  const paths = def.paths || [def.path];
  const tmpl = motionTemplate(def.path || paths[0]) || {};
  const type =
    def.kind === 'ease'
      ? 'ease'
      : def.kind === 'segment'
        ? 'seg'
        : def.kind === 'text'
          ? 'text'
          : 'number';
  const own = paths.some((p) => dig(m.layers[scope], p) !== undefined);
  const value = library
    ? def.kind === 'pair'
      ? undefined
      : dig(m.spec, def.path)
    : widget
      ? (dig(m.layers.widget, def.path) ?? inherited(m, 'widget', def.path)[0])
      : own
        ? (dig(m.layers[scope], def.path) ?? inherited(m, scope, def.path)[0])
        : inherited(m, scope, def.path)[0];
  const field = {
    ...tmpl,
    pointer: pathPtr(def.path),
    label: def.label,
    type: def.kind === 'segment' ? 'seg' : type,
    file,
    ptr: ptr + pathPtr(def.path),
    write: 'motion',
    keep: keepFor(scope),
    value:
      value ?? (def.kind === 'ease' ? 'none' : def.kind === 'segment' ? def.options[0][0] : value),
    ...(def.min !== undefined ? { min: def.min } : {}),
    ...(def.max !== undefined ? { max: def.max } : {}),
    ...(def.step !== undefined ? { step: def.step } : {}),
    ...(def.unit ? { unit: def.unit } : {}),
    ...(def.suggestions ? { suggestions: def.suggestions } : {}),
    ...(def.options ? { options: def.options } : {}),
    ...(def.hint ? { hint: def.hint } : {}),
  };
  const resetPaths = (source = 'motion') =>
    live.store.batch(
      () =>
        paths.forEach((p) =>
          live.store.remove(file, ptr + pathPtr(p), { keep: keepFor(scope), source }),
        ),
      { source },
    );
  if (!library && !widget && isTiming(def)) {
    field.view = own ? 'edit' : 'inherit';
    field.inherit = {
      custom: own,
      set: (on) => {
        if (!on) return resetPaths();
        live.store.batch(
          () =>
            paths.forEach((p) => {
              if (dig(m.layers[scope], p) !== undefined) return;
              const blank =
                def.kind === 'segment' ? def.options[0][0] : def.kind === 'text' ? '' : 0;
              live.store.set(file, ptr + pathPtr(p), inherited(m, scope, p)[0] ?? blank, {
                keep: keepFor(scope),
              });
            }),
          { source: 'motion' },
        );
      },
    };
  } else if (!library && !widget && !isTiming(def)) {
    field.view = 'read';
  } else if (widget && isTiming(def)) {
    field.view = own ? 'edit' : 'dim';
    field.reset = {
      on: own,
      title: 'Use the animation’s value',
      label: `${def.label}: use the animation’s value`,
      run: () => resetPaths(),
    };
  }
  if (library && (def.path?.[0] === 'from' || def.path?.[0] === 'to'))
    field.drop = () =>
      live.store.batch(
        () =>
          ['from', 'to'].forEach((w) => {
            if (dig(m.layers[scope], [w, def.path[1]]) !== undefined)
              live.store.remove(file, ptr + pathPtr([w, def.path[1]]), {
                keep: keepFor(scope),
                source: 'motion',
              });
          }),
        { source: 'motion-structure' },
      );
  return field;
}

export function addMotionProp(live, { file, ptr, m, scope, which, prop }) {
  const other = which === 'from' ? 'to' : 'from';
  const { init, neutral } = PROPS[prop];
  live.store.batch(
    () => {
      live.store.set(file, ptr + pathPtr([which, prop]), which === 'from' ? init : neutral, {
        keep: keepFor(scope),
        source: 'motion',
      });
      if (dig(m.spec, [other, prop]) === undefined)
        live.store.set(file, ptr + pathPtr([other, prop]), which === 'from' ? neutral : init, {
          keep: keepFor(scope),
          source: 'motion',
        });
    },
    { source: 'motion-structure' },
  );
}

export function motionGroupsFormSchema(
  live,
  { file, ptr, m, scope, widget = false, several = true, timingOpen = true },
) {
  const library = scope === 'animation';
  const groups = (GROUPS[m.type] || [TIMING])
    .map((g) => {
      if (g === 'from' || g === 'to')
        return m.spec[g]
          ? [g === 'from' ? 'From (start state)' : 'To (end state)', propFields(g, m.spec[g]), g]
          : library
            ? [g === 'from' ? 'From (start state)' : 'To (end state)', [], g]
            : null;
      const [title, defs] = g;
      return [title, defs.filter((d) => !d.when || d.when(m.spec)), null];
    })
    .filter((g) => g && (g[1].length || (g[2] && library)));
  const fields = [];
  for (const [title, defs, props] of groups) {
    const nested = [];
    for (const def of defs) {
      if (def.kind === 'pair') {
        nested.push(
          motionFieldFromDef(
            { ...def, kind: 'number', path: def.paths[0], label: 'Duration (s)' },
            { file, ptr, live, m, scope, library, widget },
          ),
        );
        nested.push(
          motionFieldFromDef(
            { kind: 'ease', path: def.paths[1], label: 'Ease' },
            { file, ptr, live, m, scope, library, widget },
          ),
        );
        continue;
      }
      if (widget) {
        if (def.when && !def.when(m.spec)) continue;
        const own = (def.paths || [def.path]).some((p) => dig(m.layers.widget, p) !== undefined);
        if (def.path?.[0] === 'stagger' && !several && !own) continue;
        if (!timingOpen && !own) continue;
        if (!isTiming(def)) continue;
      }
      nested.push(motionFieldFromDef(def, { file, ptr, live, m, scope, library, widget }));
    }
    if (props && library)
      nested.push({ action: props === 'from' ? 'add-motion-from' : 'add-motion-to' });
    if (widget) fields.push(...nested);
    else
      fields.push({
        type: 'collapsible',
        label: title,
        key: scope + ':' + title,
        open: true,
        fields: nested,
      });
  }
  return {
    ...MOTION,
    id: widget ? 'widget-motion-timing' : 'motion-groups',
    title: widget ? 'Timing' : 'Motion',
    save: file + '#' + ptr,
    fields,
  };
}

export function motionAddOptions(m, which) {
  return missingProps(m.spec[which] || {}).map((k) => [k, PROPS[k].label]);
}
