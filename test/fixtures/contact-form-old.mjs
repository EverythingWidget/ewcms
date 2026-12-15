// Forms made before #161 (only the field types text, email, tel, textarea, select) in each
// target. contact-form-old.json holds their HTML as rendered before #161.
import { form } from '../../src/widgets/form/index.js';
import { newWidget } from '../../src/render/layout/index.js';

const fields = [
  { name: 'name', type: 'text', label: 'Name', placeholder: 'Your name', required: true },
  { name: 'email', type: 'email', label: 'Email', placeholder: 'you@example.com', required: true },
  { name: 'phone', type: 'tel', label: 'Phone' },
  { name: 'topic', type: 'select', label: 'Topic', placeholder: 'Pick one', options: 'A, B ,C' },
  { name: 'message', type: 'textarea', label: 'Message', required: true },
];
const site = { email: 'hi@example.com' };
const sites = {
  function: site,
  turnstile: { ...site, forms: { turnstileSiteKey: 'site-key-placeholder' } },
  endpoint: { ...site, forms: { target: 'endpoint', endpoint: 'https://forms.example.com/x' } },
  email: { ...site, forms: { target: 'email' } },
};

/** { "<case>": html } for the default form and a form with every old type, in each target. */
export function renderOldForms() {
  const widget = { id: 'wdg-old1', ed: () => '' };
  const out = {};
  for (const [target, s] of Object.entries(sites)) {
    const ctx = { site: s, route: { path: '/contact/' } };
    out[`default, ${target}`] = form.render(newWidget('form', new Set()), ctx, widget);
    out[`every old type, ${target}`] = form.render(
      { ...newWidget('form', new Set()), fields, title: '', body: '' },
      ctx,
      widget,
    );
  }
  return out;
}
