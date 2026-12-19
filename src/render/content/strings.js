import { isObject } from '../is.js';

export const CORE_STRINGS = Object.freeze({
  page: { skip: 'Skip to content' },
  header: {
    menu: 'Menu',
    close: 'Close',
    home: '{name}, home',
    main: 'Main',
    phone: 'Phone',
  },
  tag: { placeholder: 'Placeholder' },
  hero: { scroll: 'Scroll' },
  carousel: {
    carousel: 'Carousel',
    slide: 'Slide',
    of: '{n} of {total}',
    prev: 'Previous slide',
    next: 'Next slide',
    show: 'Show slide {n}',
    view: 'View mode',
    grid: 'Grid',
  },
  enlarge: {
    open: 'Enlarge photo {n}',
    viewer: 'Enlarged photos',
    close: 'Close',
  },
  projects: { visit: 'Visit' },
  list: { empty: 'Nothing here yet.', open: 'View', sep: ' · ' },
  widget: {
    noValue: 'No value for {names}',
    needs: 'Needs {names}',
    hidden: 'Hidden on the page',
    empty: 'Empty on the page',
  },
  form: {
    honeypot: 'Leave this empty',
    submit: 'Send',
    sent: 'Sent.',
    error: 'Not sent. Please try again.',
    required: 'Please fill this in.',
    invalid: 'Please enter a valid email address.',
    wholeNumber: 'Please enter a whole number.',
  },
  consent: {
    accept: 'Accept',
    decline: 'Decline',
    settings: 'Cookie settings',
    text: 'We use cookies to run optional tools, like analytics. You can accept or decline.',
  },
  embed: {
    youtube: 'YouTube',
    vimeo: 'Vimeo',
    map: 'Map',
    embed: 'Embed',
  },
});

export const CORE_STRINGS_BY_LANG = Object.freeze({
  nl: {
    consent: {
      accept: 'Accepteren',
      decline: 'Weigeren',
      settings: 'Cookie-instellingen',
      text: 'We gebruiken cookies voor optionele tools, zoals analytics. Je kunt accepteren of weigeren.',
    },
    embed: {
      youtube: 'YouTube',
      vimeo: 'Vimeo',
      map: 'Kaart',
      embed: 'Embed',
    },
  },
});

export function langOf(lang) {
  return String(lang || 'en')
    .toLowerCase()
    .split(/[-_]/)[0];
}

export function stringsOf(own = {}, lang = 'en') {
  const out = {};
  for (const [group, values] of Object.entries(CORE_STRINGS)) out[group] = { ...values };
  const pack = CORE_STRINGS_BY_LANG[langOf(lang)];
  if (pack) {
    for (const [group, values] of Object.entries(pack)) out[group] = { ...out[group], ...values };
  }
  for (const [group, values] of Object.entries(isObject(own) ? own : {}))
    if (isObject(values)) out[group] = { ...out[group], ...values };
  return out;
}

const fill = (s, vars) =>
  vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : String(s);

export function t(ctx, key, vars) {
  const [group, name] = key.split('.');
  const own = ctx?.strings?.[group]?.[name];
  const pack = CORE_STRINGS_BY_LANG[langOf(ctx?.site?.lang)]?.[group]?.[name];
  return fill(own ?? pack ?? CORE_STRINGS[group]?.[name] ?? key, vars);
}
