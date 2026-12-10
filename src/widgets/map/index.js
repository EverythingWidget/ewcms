/**
 * The built-in Map widget (map): an address or a Google Maps link. A preset on
 * the shared Embed frame (../embed): same renderer, its own parser and default aspect.
 */
import { parseMap } from '../embed/parse.js';
import { embedPreset } from '../embed/preset.js';

export const map = embedPreset({
  type: 'map',
  label: 'Map',
  icon: 'location-dot',
  line: 'An address or a Google Maps link',
  sketch: 'map',
  drawing: ['image', 'width-50 height-4'],
  hint: 'An address or a Google Maps link. It loads on the published site and in the preview, no consent step.',
  parse: parseMap,
  key: 'address',
  fieldLabel: 'Address or Google Maps link',
  empty: 'No preview until there is an address or a Google Maps link.',
  aspect: '16:9',
});

export default map;
