/**
 * The built-in Map widget (map): an address or a Google Maps link. A preset on
 * the shared Embed frame (../embed): same renderer, its own parser and default aspect.
 */
import { parseMap } from '../embed/parse.js';
import { renderEmbed, skipPublicEmbed } from '../embed/render.js';

const EMPTY = 'No preview until there is an address or a Google Maps link.';

export const map = {
  type: 'map',
  label: 'Map',
  icon: 'location-dot',
  line: 'An address or a Google Maps link',
  sketch: 'map',
  drawing: ['img', 'w50 h4'],
  hint: 'An address or a Google Maps link. It loads on the published site and in the preview, no consent step.',
  settings: [
    {
      key: 'src',
      label: 'Address or Google Maps link',
      errorHint: (value) => parseMap(value).error || '',
      check: (value) => {
        const r = parseMap(value);
        return r.ok ? [] : ['"src" must be an address or a Google Maps link'];
      },
    },
  ],
  defaults: { src: '', size: 'aspect', aspect: '16:9' },
  added: { size: 'aspect', aspect: '16:9' },
  skipPublic: (data) => skipPublicEmbed('map', data),
  render: (data, ctx, widget) => renderEmbed('map', EMPTY, data, ctx, widget),
};

export default map;
