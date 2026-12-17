import { html } from '../../render/helpers.js';

const WEIGHTS = ['medium', 'thick'];

export const divider = {
  type: 'divider',
  label: 'Divider',
  icon: 'minus',
  line: 'A horizontal dividing line',
  sketch: 'divider',
  drawing: ['width-90 height-4'],
  renderOnChange: ['config.weight'],
  config: [
    {
      key: 'weight',
      label: 'Weight',
      type: 'seg',
      default: 'thin',
      options: [
        ['thin', 'Thin'],
        ['medium', 'Medium'],
        ['thick', 'Thick'],
      ],
    },
  ],
  render: (s) => {
    const weight = WEIGHTS.includes(s.config?.weight) ? ` divider__line--${s.config.weight}` : '';
    return html`<div class="divider"><hr class="divider__line${weight}" /></div>`;
  },
};

export default divider;
