import AspectField from './AspectField.svelte';
import GridPositionField from './GridPositionField.svelte';
import RoleColorsEntry from './RoleColorsEntry.svelte';
import SlugField from './SlugField.svelte';
import LinkEntry from './LinkEntry.svelte';
import SourceEntry from './SourceEntry.svelte';
import SectionProperty from '../sources/SectionProperty.svelte';
import SocialLinks from '../site-settings/SocialLinks.svelte';
import GoogleFonts from '../theme/GoogleFonts.svelte';
import Languages from '../site-settings/Languages.svelte';
import PaletteField from './PaletteField.svelte';
import ColorElement from './ColorElement.svelte';
import EntranceCurtainTimeline from '../animations/EntranceCurtainTimeline.svelte';
import PageSlug from '../content/PageSlug.svelte';
import SourceItem from '../widgets/SourceItem.svelte';
import EmbeddedForm from './EmbeddedForm.svelte';
import DividerShapeField from '../sections/DividerShapeField.svelte';
import CustomCode from '../site-settings/CustomCode.svelte';
import SeoSection from '../content/SeoSection.svelte';
import LayoutWidths from '../theme/LayoutWidths.svelte';
import HeaderSocialLinks from '../content/HeaderSocialLinks.svelte';
import WidgetLayout from '../widgets/WidgetLayout.svelte';
import TableSize from '../widgets/TableSize.svelte';
import SourcePropertyInfo from '../sources/SourcePropertyInfo.svelte';
import TypographyPreview from '../theme/TypographyPreview.svelte';
import OpenSocialLinks from '../content/OpenSocialLinks.svelte';
import DetachWidget from '../widgets/DetachWidget.svelte';
import Layer from '../widgets/Layer.svelte';
import AddTablePart from '../widgets/AddTablePart.svelte';
import RemoveSourceProperty from '../sources/RemoveSourceProperty.svelte';
import SetHome from '../content/SetHome.svelte';
import EntranceSettings from '../animations/EntranceSettings.svelte';
import ClearCurtainText from '../animations/ClearCurtainText.svelte';
import RestoreCurtainText from '../animations/RestoreCurtainText.svelte';
import DuplicateTemplate from '../templates/DuplicateTemplate.svelte';
import EditTemplate from '../templates/EditTemplate.svelte';
import CancelAction from '../sources/CancelAction.svelte';
import CreateSource from '../sources/CreateSource.svelte';
import AddSourceProperty from '../sources/AddSourceProperty.svelte';
import AddMotionProp from '../animations/AddMotionProp.svelte';
import { FORM_ACTIONS, FORM_INFO } from '../../forms/entries.js';
import { FORM_FIELD_TYPES } from '../../../render/content/property-types.js';

const FORM_TYPE_COMPONENTS = Object.freeze({
  aspect: AspectField,
  'grid-position': GridPositionField,
  'role-colors': RoleColorsEntry,
  slug: SlugField,
  section: SectionProperty,
  source: SourceEntry,
  link: LinkEntry,
  'social-links': SocialLinks,
  'google-fonts': GoogleFonts,
  languages: Languages,
  palette: PaletteField,
  'color-element': ColorElement,
  timeline: EntranceCurtainTimeline,
  'page-slug': PageSlug,
  'source-item': SourceItem,
  form: EmbeddedForm,
  'divider-shape': DividerShapeField,
  'custom-code': CustomCode,
});

const FORM_INFO_COMPONENTS = Object.freeze({
  'seo-previews': SeoSection,
  'layout-widths': LayoutWidths,
  'header-social-links': HeaderSocialLinks,
  'widget-link': WidgetLayout,
  'table-size': TableSize,
  'source-property': SourcePropertyInfo,
});

const FORM_ACTION_COMPONENTS = Object.freeze({
  'typography-preview': TypographyPreview,
  'open-social-links': OpenSocialLinks,
  'detach-widget': DetachWidget,
  layer: Layer,
  'add-table-row': AddTablePart,
  'add-table-column': AddTablePart,
  'remove-source-property': RemoveSourceProperty,
  'set-home': SetHome,
  'entrance-settings': EntranceSettings,
  'clear-curtain-text': ClearCurtainText,
  'restore-curtain-text': RestoreCurtainText,
  'duplicate-template': DuplicateTemplate,
  'edit-template': EditTemplate,
  'cancel-new-source': CancelAction,
  'create-source': CreateSource,
  'cancel-source-property': CancelAction,
  'add-source-property': AddSourceProperty,
  'add-motion-from': AddMotionProp,
  'add-motion-to': AddMotionProp,
});

export function formEntry(f) {
  if (f?.info) return FORM_INFO_COMPONENTS[f.info] || null;
  if (f?.action) return FORM_ACTION_COMPONENTS[f.action] || null;
  return FORM_TYPE_COMPONENTS[f?.type] || null;
}

export function registryProblems() {
  const out = [];
  for (const name of FORM_INFO) {
    if (!FORM_INFO_COMPONENTS[name]) out.push('info ' + name);
  }
  for (const name of FORM_ACTIONS) {
    if (!FORM_ACTION_COMPONENTS[name]) out.push('action ' + name);
  }
  for (const name of Object.keys(FORM_INFO_COMPONENTS)) {
    if (!FORM_INFO.includes(name)) out.push('unregistered info ' + name);
  }
  for (const name of Object.keys(FORM_ACTION_COMPONENTS)) {
    if (!FORM_ACTIONS.includes(name)) out.push('unregistered action ' + name);
  }
  for (const name of Object.keys(FORM_TYPE_COMPONENTS)) {
    if (!FORM_FIELD_TYPES.includes(name)) out.push('unregistered type ' + name);
  }
  return out;
}
