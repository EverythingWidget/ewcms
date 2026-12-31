
export const HELP_TEXTS = {
  color:
    'The site’s 5 colors and the 5 role colors that give them jobs. A section, the header and the footer use one; the rest of the page uses the site’s. A reset arrow marks a color of its own (not the default).',
  roleColors:
    'The colours for text, headings and buttons on the page, the header and every section that picks none. {default} by default.',
  typography:
    'Each text style grows with the window, from Min on small windows to Max on wide ones. Fonts left empty use the theme’s, shown greyed.',
  fonts:
    'Display font: Title, Heading, Subheading and Statement. Body font: Paragraph, Label and Small. Navigation font: the menu in the header and on phones (empty: same as Label).',
  typeStyle:
    'Min and Max are the size in pixels on small and wide windows; equal means fixed. Line height is a multiple of the size. Font overrides the Display or Body font. Empty: the theme’s.',
  contained:
    'How wide a contained section is, in columns of the 120-column grid (60–120, 115 by default), centred inside the side margins. Its widgets scale with it. On phones it is the full width.',
  sectionSpace:
    'Grid rows of space above every section except the first visible one on a page (and above the first footer section). Empty or 0: none. Phone: below 760px. Empty: the same number of rows as desktop; 0: none on phones.',
  motion:
    'Used on every page. Defaults for every animation that doesn’t set its own: duration in seconds (0.5), delay in seconds (0) and ease, the speed curve (power1.out).',
  curtain:
    'The curtain every page uses, unless the page turns it off on its own Page motion tab. Total duration is the whole transition in seconds (up to 12); dragging the steps never changes it. Ease applies to every step, unless a step has its own ease in Advanced.',
  curtainSteps:
    'The curtain covers the screen (Curtain in), its text appears (Text in), stays (Text stays) and leaves (Text out), then the curtain uncovers the new page (Curtain out). ‘Starts’ fields are seconds from the start of the transition; the others are how long each step takes.',
  pageFade:
    'The old page fades out and the new one fades in, in seconds (up to 5): the whole page change when the curtain is off, behind the curtain otherwise.',
  sectionHeight:
    'Height: how tall the section is: a number of rows, as tall as its content, or a third, half or all of the screen. Content is always centred.',
  spaceBelow:
    'Rows of space under the section. Empty or 0: none. Phone: below 760px. Empty: the same number of rows as desktop; 0: none on phones.',
  sectionWidth:
    'Width: contained keeps the section inside the page margins, full width runs it from edge to edge.',
};

export const helpId = (group, part = '') => `help-${group}${part === '' ? '' : `-${part}`}`;

export function helpText(group, vars = {}) {
  return HELP_TEXTS[group].replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}
