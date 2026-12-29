import { FORM_CATALOG } from './catalog.js';

export const FORM_INFO = Object.freeze([
  'seo-previews',
  'layout-widths',
  'header-social-links',
  'widget-link',
  'table-size',
  'source-property',
]);

export const FORM_ACTIONS = Object.freeze([
  'typography-preview',
  'open-social-links',
  'detach-widget',
  'layer',
  'add-table-row',
  'add-table-column',
  'remove-source-property',
  'set-home',
  'entrance-settings',
  'clear-curtain-text',
  'restore-curtain-text',
  'duplicate-template',
  'edit-template',
  'cancel-new-source',
  'create-source',
  'cancel-source-property',
  'add-source-property',
  'add-motion-from',
  'add-motion-to',
]);

export const FORM_GENERATED = Object.freeze(['widget-layout-options']);

export const FORM_IDS = Object.freeze([...Object.keys(FORM_CATALOG), ...FORM_GENERATED]);
