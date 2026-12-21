import { html, esc } from '../../render/helpers.js';
import { ICONS, ICON_OPTIONS } from './icons.js';

const SIZES = ['small', 'medium', 'large'];
const COLORS = ['text', 'muted', 'accent'];

const SIZE_OPTIONS = [
  ['small', 'Small'],
  ['medium', 'Medium'],
  ['large', 'Large'],
];

const COLOR_OPTIONS = [
  ['text', 'Text', { role: 'text' }],
  ['muted', 'Muted', { role: 'muted' }],
  ['accent', 'Accent', { role: 'accent' }],
];

export const icon = {
  type: 'icon',
  label: 'Icon',
  icon: 'icons',
  line: 'A crisp vector icon in a theme color',
  sketch: 'icon',
  drawing: ['pill'],
  inTemplate: true,
  placement: { axes: 'both', box: true, place: 'left top' },
  settings: [{ key: 'label', label: 'Accessible label (optional)', inTemplate: true }],
  renderOnChange: ['label', 'config.icon', 'config.size', 'config.color'],
  config: [
    {
      key: 'icon',
      label: 'Icon',
      type: 'select',
      default: 'check-circle',
      options: ICON_OPTIONS,
      inTemplate: {
        type: 'select',
        options: ICON_OPTIONS,
        value: (w) => w.config?.icon || 'check-circle',
      },
    },
    {
      key: 'size',
      label: 'Size',
      type: 'seg',
      default: 'medium',
      options: SIZE_OPTIONS,
      inTemplate: {
        type: 'seg',
        options: SIZE_OPTIONS,
        value: (w) => w.config?.size || 'medium',
      },
    },
    {
      key: 'color',
      label: 'Color',
      type: 'seg',
      default: 'accent',
      options: COLOR_OPTIONS,
      inTemplate: {
        type: 'seg',
        options: COLOR_OPTIONS,
        value: (w) => w.config?.color || 'accent',
      },
    },
  ],
  render: (s) => {
    const name = Object.hasOwn(ICONS, s?.config?.icon) ? s.config.icon : 'check-circle';
    const size = SIZES.includes(s?.config?.size) ? s.config.size : 'medium';
    const color = COLORS.includes(s?.config?.color) ? s.config.color : 'accent';
    const label = typeof s?.label === 'string' ? s.label.trim() : '';
    const a11y = label ? html`role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    return html`<div class="icon-widget icon-widget--${size} icon-widget--${color}" data-icon="${name}" data-size="${size}" data-color="${color}"><svg class="icon-widget__svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${ICONS[name].body}</svg></div>`;
  },
};

export default icon;
