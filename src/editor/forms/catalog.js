import animEditor from './anim-editor.form.schema.json';
import color from './color.form.schema.json';
import customCode from './custom-code.form.schema.json';
import entranceCurtain from './entrance-curtain.form.schema.json';
import entranceCurtainSteps from './entrance-curtain-steps.form.schema.json';
import entranceFade from './entrance-fade.form.schema.json';
import entrancePageCurtain from './entrance-page-curtain.form.schema.json';
import header from './header.form.schema.json';
import layout from './layout.form.schema.json';
import listLead from './list-lead.form.schema.json';
import menuItem from './menu-item.form.schema.json';
import motion from './motion.form.schema.json';
import motionDefaults from './motion-defaults.form.schema.json';
import newSource from './new-source.form.schema.json';
import pageSettings from './page-settings.form.schema.json';
import pageSlug from './page-slug.form.schema.json';
import pageStyle from './page-style.form.schema.json';
import redirects from './redirects.form.schema.json';
import scrollBackdrop from './scroll-backdrop.form.schema.json';
import section from './section.form.schema.json';
import siteSettings from './site-settings.form.schema.json';
import sourceProperties from './source-properties.form.schema.json';
import templateCols from './template-cols.form.schema.json';
import templateSettings from './template-settings.form.schema.json';
import templateWidget from './template-widget.form.schema.json';
import typography from './typography.form.schema.json';
import widgetLayout from './widget-layout.form.schema.json';
import widgetMotion from './widget-motion.form.schema.json';
import widgetSource from './widget-source.form.schema.json';

export const FORM_CATALOG = Object.freeze({
  'anim-editor': animEditor,
  color,
  'custom-code': customCode,
  'entrance-curtain': entranceCurtain,
  'entrance-curtain-steps': entranceCurtainSteps,
  'entrance-fade': entranceFade,
  'entrance-page-curtain': entrancePageCurtain,
  header,
  layout,
  'list-lead': listLead,
  'menu-item': menuItem,
  motion,
  'motion-defaults': motionDefaults,
  'new-source': newSource,
  'page-settings': pageSettings,
  'page-slug': pageSlug,
  'page-style': pageStyle,
  redirects,
  'scroll-backdrop': scrollBackdrop,
  section,
  'site-settings': siteSettings,
  'source-properties': sourceProperties,
  'template-cols': templateCols,
  'template-settings': templateSettings,
  'template-widget': templateWidget,
  typography,
  'widget-layout': widgetLayout,
  'widget-motion': widgetMotion,
  'widget-source': widgetSource,
});
