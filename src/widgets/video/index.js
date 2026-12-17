import { parseVideo } from '../embed/parse.js';
import { embedPreset } from '../embed/preset.js';

export const video = embedPreset({
  type: 'video',
  label: 'Video',
  icon: 'play',
  line: 'A YouTube or Vimeo URL',
  sketch: 'video',
  drawing: ['image'],
  hint: 'A YouTube or Vimeo URL. YouTube is embedded from youtube-nocookie.com.',
  parse: parseVideo,
  key: 'url',
  fieldLabel: 'YouTube or Vimeo URL',
  empty: 'No preview until this is a YouTube or Vimeo URL.',
  aspect: '16:9',
});

export default video;
