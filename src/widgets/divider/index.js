import { html } from '../../render/helpers.js';

const WEIGHTS = ['medium', 'thick'];
const COLORS = ['text', 'accent'];

export const divider = {
  type: 'divider',
  label: 'Divider',
  icon: 'minus',
  line: 'A dividing line',
  sketch: 'divider',
  drawing: ['width-90 height-4'],
  renderOnChange: ['config.direction', 'config.weight', 'config.color'],
  config: [
    {
      key: 'direction',
      label: 'Direction',
      type: 'seg',
      default: 'horizontal',
      options: [
        ['horizontal', 'Horizontal'],
        ['vertical', 'Vertical'],
      ],
    },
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
    {
      key: 'color',
      label: 'Color',
      type: 'seg',
      default: 'line',
      options: [
        ['line', 'Line', { role: 'line' }],
        ['text', 'Text', { role: 'text' }],
        ['accent', 'Accent', { role: 'accent' }],
      ],
    },
  ],
  render: (s) => {
    const vertical = s.config?.direction === 'vertical';
    const weight = WEIGHTS.includes(s.config?.weight) ? ` divider__line--${s.config.weight}` : '';
    const color = COLORS.includes(s.config?.color) ? ` divider__line--${s.config.color}` : '';
    const wrap = vertical ? ' divider--vertical' : '';
    const orient = vertical ? ' aria-orientation="vertical"' : '';
    return html`<div class="divider${wrap}"><hr class="divider__line${weight}${color}"${orient} /></div>`;
  },
};

export default divider;
