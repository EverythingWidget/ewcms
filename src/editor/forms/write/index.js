import {
  writeAspect,
  writeBox,
  writeGrid,
  writePlace,
  writeShowOn,
  writeThemeLayout,
  writeThemeTypography,
} from './layout.js';
import {
  writeBackground,
  writeDivider,
  writeSectionField,
  writeSectionHeight,
  writeSectionRows,
} from './sections.js';
import {
  writeCtaLink,
  writeHeaderLook,
  writeHeaderRows,
  writeMenuItems,
  writeMenuLabel,
  writeMenuLink,
  writePhoneToggle,
} from './header.js';
import { writeRedirectFrom, writeRedirectStatus, writeRedirectTo } from './redirects.js';
import {
  writeAnimAnimation,
  writeBackdrop,
  writeBackdropImage,
  writeCurtain,
  writeMotion,
  writeMotionDefault,
  writePageCurtainMode,
  writePageCurtainText,
  writeWidgetAnimation,
} from './motion.js';
import {
  writeListShowOnlyProperty,
  writeListShowOnlyValue,
  writeListTemplate,
  writeTemplateColumns,
  writeTemplateInnerSource,
  writeTemplateItemLink,
  writeTemplateJoin,
  writeTemplateMatch,
  writeTemplateMissing,
  writeTemplateSub,
  writeTemplateValue,
  writeWidgetMain,
  writeWidgetRole,
  writeWidgetSourceMode,
} from './templates.js';
import { writeCustomCode, writePageEnabled, writePageOwn, writeSiteSetting } from './site.js';
import { omit } from './shared.js';

export function writeFormField(live, f, value, ctx = {}) {
  const file = f.file;
  const ptr = f.ptr;
  const type = f.type;
  if (type === 'aspect') return writeAspect(live, f, value, ctx);
  if (type === 'grid-position') return writeGrid(live, f, value, ctx);
  if (ptr?.endsWith('/showOn') || f.pointer === '/showOn') return writeShowOn(live, f, value);
  if (ptr?.endsWith('/box') || f.pointer === '/box') return writeBox(live, f, value);
  if (ptr?.endsWith('/place') && type === 'placement') return writePlace(live, f, value);
  if (f.write === 'section') return writeSectionField(live, f, value);
  if (f.write === 'section-height') return writeSectionHeight(live, f, value, ctx);
  if (f.write === 'section-rows') return writeSectionRows(live, f, value, ctx);
  if (f.write === 'background') return writeBackground(live, f, value);
  if (f.write === 'divider') return writeDivider(live, f, value);
  if (f.write === 'header-look') return writeHeaderLook(live, f, value, ctx);
  if (f.write === 'header-rows') return writeHeaderRows(live, f, value);
  if (f.write === 'phone-toggle') return writePhoneToggle(live, f, value);
  if (f.write === 'page-enabled') return writePageEnabled(live, f, value);
  if (f.write === 'template-columns') return writeTemplateColumns(live, f, value);
  if (f.write === 'widget-role') return writeWidgetRole(live, f, value);
  if (f.write === 'cta-link') return writeCtaLink(live, f, value);
  if (f.write === 'theme-layout') return writeThemeLayout(live, f, value);
  if (f.write === 'redirect-from') return writeRedirectFrom(live, f, value);
  if (f.write === 'redirect-to') return writeRedirectTo(live, f, value);
  if (f.write === 'redirect-status') return writeRedirectStatus(live, f, value);
  if (f.write === 'custom-code') return writeCustomCode(live, f, value, ctx);
  if (f.write === 'widget-source-mode') return writeWidgetSourceMode(live, f, value, ctx);
  if (f.write === 'widget-main') return writeWidgetMain(live, f, value, ctx);
  if (f.write === 'list-template') return writeListTemplate(live, f, value);
  if (f.write === 'widget-animation') return writeWidgetAnimation(live, f, value);
  if (f.write === 'anim-animation') return writeAnimAnimation(live, f, value, ctx);
  if (f.write === 'curtain') return writeCurtain(live, f, value, ctx);
  if (f.write === 'page-own') return writePageOwn(live, f, value);
  if (f.write === 'template-join') return writeTemplateJoin(live, f, value);
  if (f.write === 'site-setting') return writeSiteSetting(live, f, value);
  if (f.write === 'menu-label') return writeMenuLabel(live, f, value, ctx);
  if (f.write === 'menu-link') return writeMenuLink(live, f, value, ctx);
  if (f.write === 'menu-items') return writeMenuItems(live, f, value, ctx);
  if (f.write === 'theme-typography') return writeThemeTypography(live, f, value);
  if (f.write === 'backdrop') return writeBackdrop(live, f, value);
  if (f.write === 'backdrop-image') return writeBackdropImage(live, f, value);
  if (f.write === 'motion') return writeMotion(live, f, value);
  if (f.write === 'motion-default') return writeMotionDefault(live, f, value);
  if (f.write === 'page-curtain-mode') return writePageCurtainMode(live, f, value);
  if (f.write === 'page-curtain-text') return writePageCurtainText(live, f, value);
  if (f.write === 'template-missing') return writeTemplateMissing(live, f, value);
  if (f.write === 'template-sub') return writeTemplateSub(live, f, value);
  if (f.write === 'template-value') return writeTemplateValue(live, f, value);
  if (f.write === 'template-item-link') return writeTemplateItemLink(live, f, value);
  if (f.write === 'template-inner-source') return writeTemplateInnerSource(live, f, value);
  if (f.write === 'template-match') return writeTemplateMatch(live, f, value);
  if (f.write === 'list-show-only-property') return writeListShowOnlyProperty(live, f, value);
  if (f.write === 'list-show-only-value') return writeListShowOnlyValue(live, f, value);
  const next = f.omitEmpty && (value === '' || value === false) ? undefined : omit(value, f.unset);
  live.store.set(file, ptr, next, {
    source: 'panel',
    structure: [
      'boolean',
      'select',
      'seg',
      'spot',
      'image',
      'placement',
      'role-colors',
      'link',
    ].includes(type),
    ...(typeof next !== 'object' && !['boolean', 'select', 'seg', 'spot', 'image'].includes(type)
      ? { key: `text:${f.edit}` }
      : {}),
  });
}
