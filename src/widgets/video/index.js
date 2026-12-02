/**
 * The built-in Video widget (video): a YouTube or Vimeo link. A preset on the
 * shared Embed frame (../embed): same renderer, its own parser and default aspect.
 * YouTube is always embedded from youtube-nocookie.com.
 */
import { parseVideo } from '../embed/parse.js';
import { embedPreset } from '../embed/preset.js';

export const video = embedPreset({
  type: 'video',
  label: 'Video',
  icon: 'play',
  line: 'A YouTube or Vimeo link',
  sketch: 'video',
  drawing: ['img'],
  hint: 'A YouTube or Vimeo link. YouTube is embedded from youtube-nocookie.com.',
  parse: parseVideo,
  key: 'url',
  fieldLabel: 'YouTube or Vimeo link',
  empty: 'No preview until the link is a YouTube or Vimeo URL.',
  aspect: '16:9',
});

export default video;
