import { formTypeFlags } from '../../../render/content/property-types.js';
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

export const WRITE_HOOKS = Object.freeze({
  aspect: writeAspect,
  'grid-position': writeGrid,
  'show-on': writeShowOn,
  box: writeBox,
  place: writePlace,
  section: writeSectionField,
  'section-height': writeSectionHeight,
  'section-rows': writeSectionRows,
  background: writeBackground,
  divider: writeDivider,
  'header-look': writeHeaderLook,
  'header-rows': writeHeaderRows,
  'phone-toggle': writePhoneToggle,
  'page-enabled': writePageEnabled,
  'template-columns': writeTemplateColumns,
  'widget-role': writeWidgetRole,
  'cta-link': writeCtaLink,
  'theme-layout': writeThemeLayout,
  'redirect-from': writeRedirectFrom,
  'redirect-to': writeRedirectTo,
  'redirect-status': writeRedirectStatus,
  'custom-code': writeCustomCode,
  'widget-source-mode': writeWidgetSourceMode,
  'widget-main': writeWidgetMain,
  'list-template': writeListTemplate,
  'widget-animation': writeWidgetAnimation,
  'anim-animation': writeAnimAnimation,
  curtain: writeCurtain,
  'page-own': writePageOwn,
  'template-join': writeTemplateJoin,
  'site-setting': writeSiteSetting,
  'menu-label': writeMenuLabel,
  'menu-link': writeMenuLink,
  'menu-items': writeMenuItems,
  'theme-typography': writeThemeTypography,
  backdrop: writeBackdrop,
  'backdrop-image': writeBackdropImage,
  motion: writeMotion,
  'motion-default': writeMotionDefault,
  'page-curtain-mode': writePageCurtainMode,
  'page-curtain-text': writePageCurtainText,
  'template-missing': writeTemplateMissing,
  'template-sub': writeTemplateSub,
  'template-value': writeTemplateValue,
  'template-item-link': writeTemplateItemLink,
  'template-inner-source': writeTemplateInnerSource,
  'template-match': writeTemplateMatch,
  'list-show-only-property': writeListShowOnlyProperty,
  'list-show-only-value': writeListShowOnlyValue,
});

export function writeFormField(live, f, value, ctx = {}) {
  if (f.write) {
    const hook = WRITE_HOOKS[f.write];
    if (hook) return hook(live, f, value, ctx);
    return;
  }
  const flags = formTypeFlags(f.type);
  const next = f.omitEmpty && (value === '' || value === false) ? undefined : omit(value, f.unset);
  live.store.set(f.file, f.ptr, next, {
    source: 'panel',
    structure: flags.structure,
    ...(typeof next !== 'object' && flags.textKey ? { key: `text:${f.edit}` } : {}),
  });
}
