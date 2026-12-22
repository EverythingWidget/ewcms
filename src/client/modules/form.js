import { CORE_STRINGS } from '../../render/content/strings.js';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHOLE_NUMBER = /^-?\d+$/;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const FILE_TOO_BIG = 'File is too big (max 20 MB).';
const TURNSTILE = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstileScript = null;

function loadTurnstile() {
  turnstileScript ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE;
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = reject;
    document.head.append(s);
  });
  return turnstileScript;
}

const isCheckboxGroup = (el) =>
  el.type === 'checkbox' && Boolean(el.closest('.cform__field--checkbox-group'));

const isGrouped = (el) => el.type === 'radio' || isCheckboxGroup(el);

const isRequired = (el) =>
  el.required ||
  (isCheckboxGroup(el) &&
    el.closest('.cform__field--checkbox-group').hasAttribute('data-required'));

const group = (form, el) =>
  [...form.querySelectorAll(`input[type="${el.type}"]`)].filter((item) => item.name === el.name);

function valueOf(form, el) {
  if (isCheckboxGroup(el))
    return group(form, el)
      .filter((c) => c.checked)
      .map((c) => c.value)
      .join(', ');
  if (el.type === 'checkbox') return el.checked ? el.value : '';
  if (el.type === 'radio') return group(form, el).find((r) => r.checked)?.value || '';
  return el.value;
}

const filesOf = (el) => (el.files ? [...el.files] : []);

function problem(form, el) {
  if (el.type === 'file') {
    const files = filesOf(el);
    if (isRequired(el) && !files.length) return form.dataset.required || CORE_STRINGS.form.required;
    if (files.some((f) => Number(f?.size || 0) > MAX_FILE_BYTES)) return FILE_TOO_BIG;
    return '';
  }
  const value = valueOf(form, el).trim();
  if (isRequired(el) && !value) return form.dataset.required || CORE_STRINGS.form.required;
  if (el.type === 'email' && value && !EMAIL.test(value))
    return form.dataset.invalid || CORE_STRINGS.form.invalid;
  if (el.type === 'number' && value && !WHOLE_NUMBER.test(value))
    return el.dataset.wholeNumber || CORE_STRINGS.form.wholeNumber;
  return '';
}

function mark(form, el) {
  const msg = problem(form, el);
  const out = document.getElementById(el.getAttribute('aria-describedby'));
  for (const one of isGrouped(el) ? group(form, el) : [el])
    one.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (out) {
    out.textContent = msg;
    out.hidden = !msg;
  }
  return !msg;
}

function mailto(form) {
  const named = new Map();
  for (const el of form.querySelectorAll('.cform__input'))
    if (!named.has(el.name)) named.set(el.name, el);
  const label = (el) =>
    el
      .closest('.cform__field')
      ?.querySelector('.cform__label')
      ?.textContent.replace(/\s*\*$/, '');
  const body = [...named.values()]
    .map((el) => `${label(el) || el.name}: ${valueOf(form, el)}`)
    .join('\n\n');
  const value = (name) => (named.has(name) ? valueOf(form, named.get(name)) : '');
  const subject = value('subject') || value('name');
  return `${form.action.split('?')[0]}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function enhance(form) {
  const inputs = [...form.querySelectorAll('.cform__input')];
  const status = form.querySelector('.cform__status');
  const button = form.querySelector('.cform__submit');
  const label = button.querySelector('.cform__text');
  const idle = label.textContent;
  const time = form.querySelector('input[name="_t"]');
  const widget = form.querySelector('.cf-turnstile');
  let widgetId = null;
  form.noValidate = true;
  if (time) time.value = String(Date.now());
  if (widget)
    loadTurnstile()
      .then((t) => (widgetId = t.render(widget)))
      .catch(() => {});

  const say = (text, error) => {
    status.textContent = text;
    status.classList.toggle('is-error', !!error);
    status.focus();
  };
  const busy = (on) => {
    button.disabled = on;
    form.classList.toggle('is-sending', on);
    form.setAttribute('aria-busy', String(on));
    label.textContent = on ? form.dataset.sending || idle : idle;
  };

  const onBlur = (e) => inputs.includes(e.target) && mark(form, e.target);
  const onInput = (e) =>
    inputs.includes(e.target) &&
    e.target.getAttribute('aria-invalid') === 'true' &&
    mark(form, e.target);
  const onChange = (e) =>
    inputs.includes(e.target) &&
    (e.target.type === 'file' || e.target.getAttribute('aria-invalid') === 'true') &&
    mark(form, e.target);

  async function onSubmit(e) {
    e.preventDefault();
    const bad = inputs.filter((el) => !mark(form, el));
    if (bad.length) return bad[0].focus();
    if (form.dataset.contact === 'email') {
      window.location.href = mailto(form);
      return;
    }
    busy(true);
    status.textContent = '';
    let ok;
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      ok = res.ok && (await res.json().catch(() => ({ ok: true }))).ok !== false;
    } catch {
      ok = false;
    }
    busy(false);
    if (widgetId !== null) window.turnstile?.reset(widgetId);
    if (ok && form.dataset.thankYouPage) window.location.href = form.dataset.thankYouPage;
    else if (ok) {
      form.reset();
      inputs.forEach((el) => el.removeAttribute('aria-invalid'));
      if (time) time.value = String(Date.now());
      say(form.dataset.success || CORE_STRINGS.form.sent, false);
    } else say(form.dataset.error || CORE_STRINGS.form.error, true);
  }

  form.addEventListener('submit', onSubmit);
  form.addEventListener('focusout', onBlur);
  form.addEventListener('input', onInput);
  form.addEventListener('change', onChange);
  return () => {
    form.removeEventListener('submit', onSubmit);
    form.removeEventListener('focusout', onBlur);
    form.removeEventListener('input', onInput);
    form.removeEventListener('change', onChange);
    if (widgetId !== null) window.turnstile?.remove(widgetId);
  };
}

export function contactForms(view) {
  const offs = [...view.querySelectorAll('form[data-contact]')].map(enhance);
  return offs.length ? () => offs.forEach((off) => off()) : null;
}
