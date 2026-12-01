/**
 * The built-in Video widget (video): a YouTube or Vimeo link. A preset on the
 * shared Embed frame (../embed): same renderer, its own parser and default aspect.
 * YouTube is always embedded from youtube-nocookie.com.
 */
import { parseVideo } from '../embed/parse.js';
import { renderEmbed, skipPublicEmbed } from '../embed/render.js';

const EMPTY = 'No preview until the link is a YouTube or Vimeo URL.';

export const video = {
  type: 'video',
  label: 'Video',
  icon: 'play',
  line: 'A YouTube or Vimeo link',
  sketch: 'video',
  drawing: ['img'],
  hint: 'A YouTube or Vimeo link. YouTube is embedded from youtube-nocookie.com.',
  settings: [
    {
      key: 'src',
      label: 'YouTube or Vimeo link',
      errorHint: (value) => parseVideo(value).error || '',
      check: (value) => {
        const r = parseVideo(value);
        return r.ok ? [] : ['"src" must be a YouTube or Vimeo link'];
      },
    },
  ],
  defaults: { src: '', size: 'aspect', aspect: '16:9' },
  added: { size: 'aspect', aspect: '16:9' },
  skipPublic: (data) => skipPublicEmbed('video', data),
  render: (data, ctx, widget) => renderEmbed('video', EMPTY, data, ctx, widget),
};

export default video;
