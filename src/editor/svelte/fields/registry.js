import AspectEntry from './AspectEntry.svelte';
import GridPositionEntry from './GridPositionEntry.svelte';
import RoleColorsEntry from './RoleColorsEntry.svelte';
import SlugEntry from './SlugEntry.svelte';
import LinkEntry from './LinkEntry.svelte';
import SourceEntry from './SourceEntry.svelte';
import SectionEntry from './SectionEntry.svelte';
import SocialLinks from '../site-settings/SocialLinks.svelte';
import GoogleFonts from '../theme/GoogleFonts.svelte';
import Languages from '../site-settings/Languages.svelte';
import PaletteField from './PaletteField.svelte';
import ColorElement from './ColorElement.svelte';
import TimelineField from '../animations/TimelineField.svelte';
import PageSlug from '../content/PageSlug.svelte';
import SourceItem from '../widgets/SourceItem.svelte';
import EmbeddedForm from './EmbeddedForm.svelte';
import DividerShapeField from '../sections/DividerShapeField.svelte';
import SeoPreviews from '../content/SeoPreviews.svelte';
import LayoutWidths from '../theme/LayoutWidths.svelte';
import HeaderSocialLinks from '../content/HeaderSocialLinks.svelte';
import WidgetLink from '../widgets/WidgetLink.svelte';
import TableSize from '../widgets/TableSize.svelte';
import SourcePropertyInfo from '../sources/SourcePropertyInfo.svelte';
import TypographyPreview from '../theme/TypographyPreview.svelte';
import OpenSocialLinks from '../content/OpenSocialLinks.svelte';
import DetachWidget from '../widgets/DetachWidget.svelte';
import BringForward from '../widgets/BringForward.svelte';
import SendBackward from '../widgets/SendBackward.svelte';
import AddTableRow from '../widgets/AddTableRow.svelte';
import AddTableColumn from '../widgets/AddTableColumn.svelte';
import RemoveSourceProperty from '../sources/RemoveSourceProperty.svelte';
import SetHome from '../content/SetHome.svelte';
import EntranceSettings from '../animations/EntranceSettings.svelte';
import ClearCurtainText from '../animations/ClearCurtainText.svelte';
import RestoreCurtainText from '../animations/RestoreCurtainText.svelte';
import DuplicateTemplate from '../templates/DuplicateTemplate.svelte';
import EditTemplate from '../templates/EditTemplate.svelte';
import CancelNewSource from '../sources/CancelNewSource.svelte';
import CreateSource from '../sources/CreateSource.svelte';
import CancelSourceProperty from '../sources/CancelSourceProperty.svelte';
import AddSourceProperty from '../sources/AddSourceProperty.svelte';
import AddMotionFrom from '../animations/AddMotionFrom.svelte';
import AddMotionTo from '../animations/AddMotionTo.svelte';
import { FORM_ACTIONS, FORM_INFO } from '../../forms/entries.js';
import { FORM_FIELD_TYPES } from '../../../render/content/property-types.js';

const FORM_TYPE_COMPONENTS = Object.freeze({
  aspect: AspectEntry,
  'grid-position': GridPositionEntry,
  'role-colors': RoleColorsEntry,
  slug: SlugEntry,
  section: SectionEntry,
  source: SourceEntry,
  link: LinkEntry,
  'social-links': SocialLinks,
  'google-fonts': GoogleFonts,
  languages: Languages,
  palette: PaletteField,
  'color-element': ColorElement,
  timeline: TimelineField,
  'page-slug': PageSlug,
  'source-item': SourceItem,
  form: EmbeddedForm,
  'divider-shape': DividerShapeField,
});

const FORM_INFO_COMPONENTS = Object.freeze({
  'seo-previews': SeoPreviews,
  'layout-widths': LayoutWidths,
  'header-social-links': HeaderSocialLinks,
  'widget-link': WidgetLink,
  'table-size': TableSize,
  'source-property': SourcePropertyInfo,
});

const FORM_ACTION_COMPONENTS = Object.freeze({
  'typography-preview': TypographyPreview,
  'open-social-links': OpenSocialLinks,
  'detach-widget': DetachWidget,
  'bring-forward': BringForward,
  'send-backward': SendBackward,
  'add-table-row': AddTableRow,
  'add-table-column': AddTableColumn,
  'remove-source-property': RemoveSourceProperty,
  'set-home': SetHome,
  'entrance-settings': EntranceSettings,
  'clear-curtain-text': ClearCurtainText,
  'restore-curtain-text': RestoreCurtainText,
  'duplicate-template': DuplicateTemplate,
  'edit-template': EditTemplate,
  'cancel-new-source': CancelNewSource,
  'create-source': CreateSource,
  'cancel-source-property': CancelSourceProperty,
  'add-source-property': AddSourceProperty,
  'add-motion-from': AddMotionFrom,
  'add-motion-to': AddMotionTo,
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
