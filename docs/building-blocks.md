# Editor building blocks

For each UI job in the editor (`src/editor/svelte`) there is **one** component. Use it; do not write
the markup again.

## Visual rules

Token values live in `src/editor/styles/_tokens.scss`. Hex, rgb()/hsl() and px font sizes
appear only there (`local/no-raw-tokens`). Sizes and gaps are multiples of 4px
(`local/grid-4px`). Text colours are solid (`local/no-alpha-text-color`). Rules that code
and stylelint do not already hold:

- **Nothing jumps.** A hint, marker or dot that appears must not push anything. Reserve its
  room (hidden while off), or open it from height 0 (`ErrorMessage`).
- **Calm, dark, quiet chrome.** Parts are told apart by shade, not lines. Surfaces are solid,
  never translucent or blurred.
- **No storage paths in the chrome** (`content/…`, `media/…`). Use `editorName` /
  `imageName`.
- **Words.** Labels and headings are sentence case in the markup; CSS applies uppercase.
  `›` between steps (`Site settings › SEO`). `…` for progress and "opens more".
- **Icons.** Font Awesome 6, `fa-solid` only. An icon-only button needs `aria-label`.
- **Delete confirm.** Cancel, then the danger Delete, focus on Cancel. An undoable delete
  uses an undo toast; a confirm is only for a delete that cannot be undone or that affects
  other pages or URLs.
- **Unsaved.** The 6px amber dot after a label or title; its room is always kept.

**The rules**

1. **Before writing markup for a job, look here.** A label + control, a switch, a choice of 2–5
   options, a dropdown, a note, a dialog or popup: it is already a component.
2. **A second copy of a pattern means extracting it into the component first**, in the same
   change, then using it. Never add a "just this once" copy.
3. **Every cleanup ships a guard test** (`test/editor/single-source.test.mjs`): no other file makes that markup or styles that look.
4. **Nothing moves.** A migration keeps the look pixel for pixel; screenshot before and after
   (`bun run mock -- <name>`, `src/editor/sandbox/MOCKUP-PROTOCOL.md`) and say what changed if anything must.
5. This list can't go stale: `test/editor/building-blocks.test.mjs` fails when a component that three or
   more editor files import is not named here, or this file names one that is gone.
6. **Every entry has a tiny example: copy it, don't read the component's source.** Import paths
   are from `src/editor/svelte/` (`./fields/Field.svelte`); from a mock use
   `../../svelte/fields/Field.svelte`. The same test checks each example: its imports resolve
   and every prop it uses is one the component declares, so a renamed or removed prop turns it red
   until the example is fixed.
7. **Class names: the block is the component's file name** (`Field.svelte` → `.field`, `.field__label`;
   `MediaDialog.svelte` → `.media-dialog__detail`). A stylelint rule (`local/block-is-file-name`) fails a
   scoped selector that starts with another block; style another component's class only inside
   `:global(...)`, or give the element its own class. See "Class names" in the style guide.

## One system: use it

1. **Rule of Two (no duplicate components):** Before adding any new editor component or form control, check `## One system: use it` (`Card`, `ListItem`, `Dialog`, `Field`, `Input`, `Switch`, `Slider`, `SegmentedControl`, and JSON form schemas in `src/editor/forms/`). Never build a second bespoke copy; extend or extract the shared primitive on the second use.
2. **Fewest-elements HTML:** Style the semantic element directly (`<li>`, `<section>`, `<button>`, `<figure>`, `<a>`). Do not add a wrapper `<div>` unless CSS or semantics genuinely require it. Inspect rendered HTML—not only screenshots—on new UI and widget work.

- **A label + control (+ hint, tip)**: `Field.svelte`. **Every** labelled control; nothing else makes `.field` / `.field__label`. `type` is `text` (default), `multiline`, `number`, `slider`, `date`, `select`, `seg`, `boolean`, `image`, `spot`, `none`, `placement`, `role-colors`, `list`, `slug`, `aspect`, `grid-position`, `divider-shape`, `ease`, `code`. Form schemas in `src/editor/forms/` are the source of truth for JSON-editing panels; `Field` renders the registered types, and `GroupFields` renders `aspect`, `grid-position`, `role-colors`, `slug` and `list`. A schema can also declare `{ "type": "heading", "label": "…" }`, `{ "type": "hint", "text": "…" }` (renders `Hint`) and `{ "type": "collapsible", "label": "…", "fields": [ … ] }` (renders `Collapsible` around nested fields); each takes optional `when`, and a collapsible takes optional `open`. `view` is `edit` (the default), `read` (the control hidden, the value as text at the end of the label row), `inherit` (the control dimmed and inert; the label and actions stay bright) or `dim` (dimmed, still editable). A number takes `unit` (inside the control, before − / +) and its limits; a text field takes `suggestions`. `<Field edit="{HEADER}#/cta/label" label="Label" value={cta.label} unsaved={live.changed(HEADER, '/cta/label')} onvalue={setCtaLabel} />` A `type="image"` Field can show what it falls back to while empty: `fallbackImage` (a media path, drawn dimmed in the thumb with its name) and `fallbackNote` (the line under it, e.g. “Using the site’s image”).
  ```svelte
  <script>import Field from './fields/Field.svelte';</script>
  <Field label="Columns" type="seg" options={COLUMNS} value={cols} onvalue={setCols} />
  ```

- **A text input with the field look (#46)**: `Input.svelte`. The one `.field__input` element: Field's
  own text, multiline and number inputs, and every bare input (dialogs, search boxes, the colour
  picker's hex and channels, the slider's number box, the slug, the properties input). `as` is
  `input` (default), `textarea` or `div` (contenteditable). `invalid` marks it, `bind:value` and
  `bind:element` bind the value and the element, `attach={[…]}` takes the attachments a caller
  would put on the element. Guard: `test/editor/single-source.test.mjs`.

  ```svelte
  <script>import Input from './controls/Input.svelte';</script>
  <Input bind:value={title} aria-label="Title" />
  ```
- **…a control of its own, or something at the end of the label row**: `Field` slots. `children` (the control under the label row), `actions` (a switch or button at the row's end), `labelContent`, `wrap`, `labelId` / `labelFor`; also `hint` (a line under), `error` (a validation ErrorMessage under it), `help` (the (i) group key from `help-texts.js`, after the label) with `helpPart`, `helpButton={false}` (shares its group's (i), draws none) and `helpContent` (a snippet for the (i)), `reset` (when passed, its 24px, `--size-label`, is always reserved, hidden when off), `bare`. `<Field label="Language" labelFor="{uid}-lang"><Select id="{uid}-lang" … /></Field>` (`FirstRunDialog`)
  ```svelte
  <script>import Field from './fields/Field.svelte'; import Select from './controls/Select.svelte';</script>
  <Field label="Language" labelFor="lang" hint="The site language.">
    <Select id="lang" value={lang} options={languages} onchange={setLang} />
  </Field>
  ```
- **An on/off**: `Switch.svelte` (32×16px; a Field of `type="boolean"` renders it). In a Field row use the Field; in a bar or heading use it alone. Needs `label` or `labelledby`. A parent that owns the row sets `--switch-margin-start` (`auto` on a Field label or pane head). `<Switch label="Show the CTA button" checked={!!cta.show} onchange={setCtaShow} />`
  ```svelte
  <script>import Switch from './controls/Switch.svelte';</script>
  <Switch label="Show the CTA button" checked={!!cta.show} onchange={setCtaShow} />
  ```
- **A number on a range**: `Slider.svelte` (a Field of `type="slider"` renders it). A full row each (never `half`): the label and (i), then a track and a number box 4 characters wide (mono), the `unit` after the box, outside it; no − / +. A drag or the arrow keys set it (Shift, Page Up / Down: ten steps; Home / End), typing in the box too. The handle is the color picker's ring; hover, drag and focus turn it the accent. Disabled is quiet colors, not opacity; nothing moves as the value changes. No hand-written `<input type="range">` or `role="slider"` (guard test); the color picker's square and hue and the curtain timeline keep theirs. `<Field label="Shade" type="slider" min={0} max={100} unit="%" value={shade} onvalue={setShade} />` (`SectionPopup`)
  ```svelte
  <script>import Slider from './controls/Slider.svelte';</script>
  <Slider label="Shade" min={0} max={100} unit="%" value={shade} onvalue={setShade} />
  ```
- **A choice of 2–5 options**: `SegmentedControl.svelte` (a Field of `type="seg"` renders it). Default `mode="radio"`: one always picked, arrow keys. `mode="buttons"`: the same joined look, each button an action (no picked one). `variant` `icon` / `hset` / `compact` / `stacked` (a picture over its text, via `content`: the Aspect popup's ratio outlines). Looks callers used to force go through `--seg-color`, `--seg-active-bg`, `--seg-active-color`, and `--seg-cols` (thumbs columns, default 2). `<Field label="Columns" type="seg" options={COLUMNS} value={cols} onvalue={setCols} />`; actions: `<SegmentedControl mode="buttons" variant="hset" label="Layer" options={[{ value: 'forward', text: 'Bring forward', onclick: () => layer(1) }, …]} />`
  ```svelte
  <script>import SegmentedControl from './controls/SegmentedControl.svelte';</script>
  <SegmentedControl label="Columns" options={COLUMNS} value={cols} onchange={setCols} />
  <SegmentedControl mode="buttons" variant="hset" label="Layer" options={LAYER_ACTIONS} />
  ```
- **A choice of 2–5 options, each a thumbnail with its label under it**: `ThumbChoice.svelte`, a Field control (put it in Field's `children`) built on `SegmentedControl` (variant `thumbs`: separate tiles, a ring on the picked one; the same picking, keyboard and radio roles). The caller draws each thumbnail with the `thumb` snippet `(option) => …`. `disabled`: quiet colours, no clicks, no opacity. Used by the cookie banner's Style. `<ThumbChoice label="Style" options={STYLES} value={style} onchange={setStyle}>{#snippet thumb(o)}<svg …>{/snippet}</ThumbChoice>`
  ```svelte
  <script>import ThumbChoice from './controls/ThumbChoice.svelte';</script>
  <ThumbChoice label="Style" options={STYLES} value={style} onchange={setStyle}>
    {#snippet thumb(o)}<svg viewBox="0 0 64 48"><path d={o.path} /></svg>{/snippet}
  </ThumbChoice>
  ```
- **A long list of options**: `Select.svelte`. Never a native `<select>`. The button is a combobox (type-ahead, `search`, groups, `compact` for a label row); its list is a `Dropdown`. `<Select value={lang} options={languageOptions(lang)} onchange={(v) => set('lang', v)} />`; as a field, `<Field type="select" options={…} />` (`RoleColorsPicker`). `open` draws the list at once (a mock's open state; the editor can bind it)
  ```svelte
  <script>import Select from './controls/Select.svelte';</script>
  <Select value={lang} options={languages} onchange={(v) => set('lang', v)} />
  <Select open value={lang} options={languages} />
  ```
- **A dropdown list of options**: `Dropdown.svelte`. The one option list: a `Popover` with `tip={false}` (4px gap, no tip), `width="fit"` (at least the trigger, as wide as the content, at most the pane minus 16px), `align` `start` (the default) or `end` (a compact Select). Arrow keys, Home and End; a `#3CF` tick in a reserved 12px slot on the right edge of every list item; the selected tint `--c-dropdown-on` (`#14272d`). `header` and `option` snippets (Select's search and the Style list's typography). Select and the widget toolbar's Style list use it. Every list item is an `OptionListItem.svelte` (`item`, `on`, `active`, `option`, `center`, `onpick`): put list items in any `Popover` for a list with your own content, never hand-copy the list item styles. `<Dropdown open={open} anchor={btn} options={…} value={value} onpick={pick} />`
  ```svelte
  <script>import Dropdown from './controls/Dropdown.svelte'; import OptionListItem from './controls/OptionListItem.svelte';</script>
  <Dropdown open={open} anchor={btn} options={OPTIONS} value={value} onpick={pick} onclose={close} />
  <OptionListItem item={OPTIONS[0]} on={value === 'a'} onpick={pick} />
  ```
- **A floating panel from a button (a picker, a grid, a ratio list, a help note)**: `Popover.svelte`. Anchored, kept on screen, closes on outside click / Esc. `<Popover open={open} anchor={btn} label="Aspect ratio" onclose={() => (open = false)}>…</Popover>`. `wholeTrigger`: with a tip, start below the whole trigger, not just its one icon (a wide button). `tone="default"` (the usual surface) or `tone="info"` (InfoHelp: fill `--c-help-note`, ring `--c-help-note-ring`; the tip follows those tokens, no hard-coded hex). `align` is `start`, `center` (the default), or `end`, then clamped 8px inside the pane (the panel, the dialog it is in, or the window). `width` is a px value (190 by default), `"anchor"` (the trigger's width, at least `min`), or `"fit"` (at least the trigger, as wide as the content, at most the pane minus 16px). Pickers built on it: `PlacementPicker.svelte`, `EasePicker.svelte`, `ColorPickerPopover.svelte`. InfoHelp's note is one of these (`tone="info"`, `width={232}`). The section toolbar's ⋯ menu is one too (`role="menu"`, `align="end"`, `width={200}`, tip on).
  ```svelte
  <script>import Popover from './controls/Popover.svelte';</script>
  <Popover open={open} anchor={btn} label="Aspect ratio" onclose={() => (open = false)}>
    <p>The panel's content.</p>
  </Popover>
  ```
- **A section divider shape**: `DividerShapePicker.svelte`. The eight shapes as radio tiles. `Field` of `type="divider-shape"` renders it. `<DividerShapePicker labelledby="divider-shape" value={shape} onpick={setShape} />`
  ```svelte
  <script>import DividerShapePicker from './sections/DividerShapePicker.svelte';</script>
  <DividerShapePicker labelledby="divider-shape" value={shape} onpick={setShape} />
  ```
- **A tab bar**: `Tabs.svelte`. A row that switches a panel or a view (not a value: that is a SegmentedControl). `<Tabs tabs={TABS} value={tab} onpick={pickTab} label="Page" id={tabsId} panel="{tabsId}-panel" />`. `orientation="vertical"` stacks them (Up/Down arrows as well as Left/Right, Home/End).
  ```svelte
  <script>import Tabs from './controls/Tabs.svelte';</script>
  <Tabs tabs={TABS} value={tab} onpick={pickTab} label="Page" id={tabsId} panel="{tabsId}-panel" />
  ```
- **A short explanation of a setting**: `InfoHelp.svelte`, or `Field`'s `help` / `helpContent`. The (i) button; its floating note is a `Popover` with `tone="info"`. `<InfoHelp label="About Sources">…</InfoHelp>`; in a Field, `helpContent={snippet}`. Both take `helpPart` for a per-part id, `helpId(help, helpPart)`. A line of explanation under a field is `Field`'s `hint`.
  ```svelte
  <script>import InfoHelp from './controls/InfoHelp.svelte';</script>
  <InfoHelp label="About Sources">Sources are lists the site reads.</InfoHelp>
  ```
- **A line of explanation, an empty state, a warning or an error**: `Hint.svelte`. One size (11px on 16px lines), no `small`. `tone` default (muted text: no box, no icon), `warn` (amber) or `error` (red): a box with a triangle, `role` status / alert; no margin of its own (since #46): the container's gap spaces it. A button inside is a whole-line link. `<Hint>Edits apply to: {scope}.</Hint>`; `<Hint tone="warn">{w}</Hint>`. Next to a field use `Field`'s `hint` / `help` instead. Never `class="hint"`.
  ```svelte
  <script>import Hint from './controls/Hint.svelte';</script>
  <Hint>Edits apply to: {scope}.</Hint>
  <Hint tone="warn">{warning}</Hint>
  ```
- **A field validation error**: `ErrorMessage.svelte`. A `Hint` (`tone="error"`) that opens from height 0 when there is a message and closes when it goes (`grow`, `--dur-base`; nothing reserved, no extra field gap when empty). Reduced motion: no animation. On a Field, pass `error={message}` (GroupFields does this from `errorHint`). Elsewhere, `<ErrorMessage message={msg} />`. Never a reserved `.error-slot` or a hand-written error line under a field.
  ```svelte
  <script>import ErrorMessage from './controls/ErrorMessage.svelte';</script>
  <ErrorMessage message={msg} />
  ```
- **An action button**: `Button.svelte`. Five looks, `variant` default (filled, uppercase) / primary (the main action, light) / danger (red: Delete, Discard) / ghost (no fill at rest, normal text color `--c-text`; hover `--field-hover` and white text; 32px, `--size-control`, 8px radius, `--radius-md`; labelled or icon-only, sentence case) / link (an inline underlined text link, as written: a hint, a source’s name in the editor such as `People`). An icon and no visible text is automatically a 32×32 square, in any look; its accessible name is `aria-label` (or `title`). `wide` (a boolean, separate from the look) is full width: the empty section’s Add widget, SectionsList Add section, and popover menu items, which are left-aligned when they have `role="menuitem"`. There is no size prop and no separate icon-only or filled-square prop. Height comes from context: outside a field label a Button is `--size-control` (32px); a field's label row (`.field__label`) is exactly `--size-label` (24px) and sets `--btn-height` to that, and Button reads `--btn-height` for its height and its icon-only width. So every button in a label — Replay, Detach, the motion-field ghost icons, the source link (link look, 16px underlined text, in a 24px-tall box, centred) — is 24px, with no size prop. The label's reset arrow is the same 24×24 ghost hit area (no fill at rest, `--field-hover` on hover, small glyph; its slot is always reserved). The (i) stays 16px, the unsaved dot 6px, and a Switch in the label stays 16px. A card or list item delete confirm is a normal Cancel, then the shared danger Button with the text Delete, and it opens with the focus on Cancel; no hand-written button styles. `<Button variant="ghost" icon="copy" aria-label="Duplicate {r.title}" onclick={dup} />`. A raw `<button>` is only for the inside of another control (a tab, a segment, a grip, a picker cell); the allowlist and the reasons are in `test/editor/single-source.test.mjs`.
  ```svelte
  <script>import Button from './controls/Button.svelte';</script>
  <Button variant="primary" label="Publish" onclick={publish} />
  <Button variant="ghost" icon="trash" aria-label="Remove" onclick={remove} />
  ```
- **An ease**: `animations/EasePicker.svelte`. `Field` of `type="ease"` renders it. Form schemas declare `{ "type": "ease" }`; `GroupFields` passes `gsap` from the form context. `<Field label="Ease" type="ease" {gsap} value={ease} onvalue={setEase} />`
  ```svelte
  <script>import EasePicker from './animations/EasePicker.svelte';</script>
  <EasePicker {gsap} value={ease} compact onpick={setEase} />
  ```
- **An inline delete confirm**: `ConfirmRow.svelte`. Message, optional `body` snippet (used by `PagesList` for redirect fields), Cancel + danger action `Button`, and automatic focus on Cancel when mounted. Use it for every inline delete/remove confirmation instead of hand-written confirm markup.
  ```svelte
  <script>import ConfirmRow from './controls/ConfirmRow.svelte';</script>
  <ConfirmRow message="Delete About?" oncancel={cancel} onconfirm={remove} />
  ```
- **A reset arrow** (back to the default): `ResetArrow.svelte`. The quiet rotate-left at the end of a field's label, on a color fill's label, and on a theme card's bar. Its size is context, not a prop: 16px by default (the card bar); a field's label row (`.field__label`) sets `--reset-size` to `--size-label` (24px) and there it is a ghost hit area (no fill at rest, `--field-hover` on hover, 8px radius). `shown={false}` keeps it in place but hidden, so nothing shifts; a color fill's slot (`.color-element__role-end`) and the card bar's slot (`.color-element__colors-reset`) reserve that same size while empty. `<ResetArrow shown={reset.on} label="Use the default" onclick={reset.run} />` (`Field`)
  ```svelte
  <script>import ResetArrow from './controls/ResetArrow.svelte';</script>
  <ResetArrow shown={reset.on} label="Use the default" onclick={reset.run} />
  ```
- **A titled box that never closes**: `Card.svelte`. A title bar, optional `bar` snippet for controls, a body, and an optional `foot`. It owns the card-level states a section needs (selected, off, the unsaved marker, `data-card`, a click selects, a double click enters). `variant` `widget` / `page` / `section` / `collapsible` is the box look; `tone` `widget` / `page` is the fill (`widget` and `page` variants use the matching tone when `tone` is omitted). `<Card title="Intro" selected {onselect} onenter={onsection} />`
  ```svelte
  <script>import Card from './controls/Card.svelte';</script>
  <Card title="Intro" selected onselect={select} onenter={enter}>
    <p>The body.</p>
  </Card>
  ```
- **A Card that opens and closes**: `Collapsible.svelte`. A Card with a caret, `key` to remember open / closed in `ui.sections`, and a GSAP grow (`OPEN`). `<Collapsible key="header:cta" title="CTA button">{#snippet bar()}<Switch … />{/snippet}…</Collapsible>`. A page's section is `SectionCard.svelte`, built on Card (it never collapses).
  ```svelte
  <script>import Collapsible from './controls/Collapsible.svelte'; import Switch from './controls/Switch.svelte';</script>
  <Collapsible key="header:cta" title="CTA button">
    {#snippet bar()}<Switch label="Show" checked={on} onchange={setOn} />{/snippet}
    <p>The body.</p>
  </Collapsible>
  ```
- **A settings popup over the preview (a widget's, a section's, Custom code)**: `SettingsPopup.svelte`. It owns the place (12px left of the panel, `widget-popup.js`), the drag by the header, the header (icon, name, Locate, ×), Esc, the line to the card (`PopupConnector`), 380px and the tone (`widget`: the widgets' card color with the accent; `section`: the cards' grey). A new one is a new caller that supplies the content, not a new popup. `showLocate={false}` hides Locate when there is nothing to find in the preview (Custom code). `<SettingsPopup tone="section" {id} {title} icon="grip-lines" {bridge} {popup} {onclose} {card}><Form … /></SettingsPopup>` (`SectionPopup`, `WidgetPopup`, `CustomCodeSlots`)
  ```svelte
  <script>import SettingsPopup from './controls/SettingsPopup.svelte';</script>
  <SettingsPopup tone="section" {id} {title} icon="grip-lines" {bridge} {popup} {onclose} {card}>
    <p>The settings.</p>
  </SettingsPopup>
  ```
- **Editor-wide stacking**: the `--z-*` tokens in `styles/_tokens.scss`, low to high: `--z-toolbar` (WidgetToolbar), `--z-popup` (SettingsPopup), `--z-connector` (PopupConnector), `--z-popover` (Popover), `--z-overlay` and `--z-overlay-box` (the preview overlay in `overlay.js` and `preview-runtime.js`, read through `T`). Local 1–3 stacking inside a component stays as-is. A new editor-wide layer is a token, not a raw number.
  ```scss
  .pop { z-index: var(--z-popover); }
  ```
- **Editor chrome duration**: the `--dur-*` tokens in `styles/_tokens.scss`: `--dur-fast` (0.2s: hovers, focus, chevron/caret, timeline bars, Placement arrow), `--dur-base` (0.3s: card open/close, fades, the selected slide), `--dur-slow` (0.5s: App preview resize, AboutDialog bar). GSAP `grow` / Collapsible read `--dur-base` in seconds through `T` (`OPEN.duration`); the sideways slide (`lib/slide.js`) reads `--dur-base` and `OPEN.ease`, its end crossfade `--dur-fast`. A new editor transition uses a token, not a raw time.
  ```scss
  .row { transition: background-color var(--dur-fast); }
  ```
- **A dialog (it blocks the editor)**: the dialog stack, `dialogs.svelte.js`, and **one** `Dialog.svelte` for every dialog (#64): the `<dialog class="dialog__box">` on the stack, its head, body and footer. Add the name to `DIALOGS`, open with `openDialog('name', params)` or its `openX()` helper. Never your own `<dialog>` logic. `size` `s` (400px: Add page, Make synced, First run, Save failed, Unsaved edits, Preview), `m` (680px, the default: settings dialogs: Publish, About, Item, Page settings) or `l` (1040px: Sources, Media, Widgets, Site settings); all of them at most the window minus 32px, one formula. Head: `ExplorerHead.svelte` (the dialog's title, crumbs and ×: `<ExplorerHead title="Media" icon="fa-images" crumbs={crumbs} onclose={close} />`), which Dialog draws from `title`, `icon`, `crumbs`, `sep`, `back` / `onback`: an × in every dialog; a dialog that draws its own heads inside (Media, Sources) passes none. `head` replaces it. Body: `children` (`flush`: no padding, for a dialog with its own layout); only the body scrolls. `nav`: tabs pinned above the body, in one row that never wraps (each tab shrinks), with a static height across tabs; with `side` (a tabbed `Form` with `size="l"`, like Site settings) a pinned 200px left rail of `<Tabs orientation="vertical">` and a fixed 1040 × 720px box. Footer: `actions` (buttons at its end; only real actions: no lone Close) and `note` (a Hint at its start); one 56px bar. `onsubmit` makes body and footer one form. `forced`: Esc and a click outside do nothing (Unsaved edits). Esc, a click outside and the × close it; on open the focus is on the first control (or `onopen`'s). `PageSettingsDialog.svelte` is opened with `openPageSettings({ file, title })` from the gear on a Pages / Templates row and in the header (`.back-head`); it holds the settings of a page or a template, never a tab. Guard: `test/editor/dialog.test.mjs`.
  ```svelte
  <script>import Dialog from './dialogs/Dialog.svelte'; import { openDialog } from './dialogs/dialogs.svelte.js';</script>
  <Dialog name="addPage" size="s" title="Add page" onsubmit={add}><p>The form.</p></Dialog>
  <button onclick={() => openDialog('addPage')}>Add page</button>
  ```
- **A list + detail explorer dialog** (Sources, and the same pattern for Media): `ExplorerSplit.svelte` (`src/editor/svelte/dialogs/explorer-split.js`). Below 640px (the dialog's own width) one pane at a time: the list fills, the detail slides in from the right as an opaque card with a left-edge shadow (no fade, no opacity). At 640px and above the two panes sit side by side. The header is per pane on a narrow dialog, so it slides with the detail. `prefers-reduced-motion`: no slide. Do not hand-write a second copy of the overlay / `translateX` / left-edge shadow.
  ```svelte
  <script>import ExplorerSplit from './dialogs/ExplorerSplit.svelte';</script>
  <ExplorerSplit open={!!selected}>
    {#snippet listPane()}<p>The list.</p>{/snippet}
    {#snippet detailPane()}<p>The detail.</p>{/snippet}
  </ExplorerSplit>
  ```
- **A message after an action**: `toasts.svelte.js`. `toast('Can't move it there', { kind: 'error' })`; `undoToast(store, text)` for an undoable one.
  ```js
  import { toast, undoToast } from './state/toasts.svelte.js';
  toast("Can't move it there", { kind: 'error' });
  undoToast(store, 'Page deleted');
  ```
- **A list you add to, remove from and reorder**: `ListField.svelte` (values), `ImageList.svelte` (images), `listDrag` in `list-drag.svelte.js` (the drag). `<ListField label="Dropdown links" items={…} name={nameOf} onmove={…} onremove={…} onadd={…}>{#snippet item(it, i)}…{/snippet}</ListField>`. A new draggable list calls `listDrag({ lists, ondrop })`; it does not write a drag.
  ```svelte
  <script>import ListField from './fields/ListField.svelte';</script>
  <ListField label="Links" items={links} name={nameOf} onmove={move} onremove={remove} onadd={add}>
    {#snippet item(it, i)}<span>{nameOf(it)}</span>{/snippet}
  </ListField>
  ```
- **A list item**: `ListItem.svelte`. One list item: an icon or a number, the name, a meta line, and a chevron when it opens a panel or jumps to a place (`go`). `tone` `area` (the areas list, Theme, Header / Footer) or `dialog` (Sources, Media, the item picker, Preview). Options: a grip (`listDrag`), an edit button, a remove button. The › is last. Without a grip, the unsaved dot sits after the name in room that is always reserved (it used to sit in the left padding, on the icon). Heads stay `BackHead.svelte`, `AreaHead.svelte`. Custom code slots (`CustomCodeSlots.svelte`, Site settings) are ListItems; the editor itself is `CodeEditor.svelte` (`prism-code-editor`) inside a `SettingsPopup`. The rest fill on those list items is `--c-code-card`; the open one uses `--c-list-item-sel`. `PopupConnector` finds the open list item via `data-popup-source` (the menu tree) or `data-custom-code-slot`.
  ```svelte
  <script>import ListItem from './controls/ListItem.svelte';</script>
  <ListItem tone="area" icon="palette" name="Theme" meta="Colors and type" go />
  ```
- **A "New source" form**: `NewSourceForm.svelte`. A name and Create source / Cancel (Esc cancels); `oncreate(name)` and `oncancel`. The Sources dialog and the source picker (`ItemDialog`) both show it, so a source is made one way: `ui.createSource(name)` → `POST /__editor/sources` (`sourcesOp`, `src/editor/lib/source-edit.js`).
  ```svelte
  <script>import NewSourceForm from './sources/NewSourceForm.svelte';</script>
  <NewSourceForm oncreate={createSource} oncancel={() => (creating = false)} />
  ```
- **A page card (the flat Pages list, the header menu tree)**: `PageCard.svelte`. The 48px warm card (`--c-page-card`): a lead (`grip` or `pin`), the name over its path, `home` (a house), `unsaved` (the dot), then its buttons (`children`, faded by `item-actions`). `compact` is the 32px card of the menu tree (11/10px text, `--radius-md`). `before` / `after` snippets put an icon or a tag around the name. A list's drop line is the `drop-line` mixin (`drop`: `ld.dropAt(j)`). No other file makes `.page-card` markup or its look (`test/editor/single-source.test.mjs`).
  ```svelte
  <script>import PageCard from './content/PageCard.svelte';</script>
  <PageCard compact lead="grip" title="About" path="/about/" ondblopen={openIt} />
  ```
- **A page's slug (and a [param] page's source)**: `SlugField.svelte`. The Slug input, typed whole (`people/anna`, `people/[person]`), with its note or error under it; a slug with a `[param]` adds the Source picker next to it. `children` go at the end of the input row (page settings' Change button). Add page and page settings (`PageSlug.svelte`) use it; the check is `slugProblem` in `render/content/files.js`, never a second one (`test/editor/page-slug.test.mjs`).
  ```svelte
  <script>import SlugField from './fields/SlugField.svelte';</script>
  <SlugField {files} value={slug} onvalue={setSlug} {source} onsource={setSource} {error} />
  ```
- **A link, a source or an item picked**: `LinkField.svelte`, `SourceField.svelte`. Every link input is the one `LinkField` (a Button, List, header menu item, CTA, and the text toolbar's link box, and a source's `link` property in the Sources editor): a `Page | Phone | Email | URL` segmented control over one input. Page is the searchable list of pages and items (and the item’s properties, `properties`); Phone and Email take only the number or address (`tel:` / `mailto:` is added on save); URL takes a full address, a path or an #anchor. The tab is read off the stored link (`lib/link-mode.js`, never stored: a page or item is Page, `tel:` Phone, `mailto:` Email, any other `href` URL), so the content format is the same as ever (a source's link property stores the same link object; an old text there reads as `{ href }`, `asLink` in `render/hrefs.js`). Its Field hint wraps the tabs and the input row. `apply="Link"` makes it the toolbar's small form (the caller holds the draft, `onapply` saves it, Esc is `oncancel`). The pop around it needs `surface()` (the selected tab's fill). No second link input, no `External link` pick, no own `isSafeHref` check in a panel (`test/editor/link-field.test.mjs`). `<LinkField {live} edit="{HEADER}#/page" value={entry} onvalue={setLink} />`
  ```svelte
  <script>import LinkField from './fields/LinkField.svelte';</script>
  <LinkField {live} label="Link" value={link} onvalue={setLink} />
  ```
- **A color from the palette or one of the role colors**: `ColorSlot.svelte` (a palette card), `ColorWell.svelte` (a swatch trigger plus its picker popover: open state, anchor, value in and out; `trigger({ open, toggle })` renders the swatch, `head(close)` is optional; used by `ColorSlot` and `ColorElement`'s custom swatch), `ColorPickerPopover.svelte` (the only place that opens `ColorPicker` in a `Popover`; 288px, optional `head`), `ColorPicker.svelte` (the picker itself), `RoleColorsPicker.svelte` (the role colors' name: all 5 as radio list items, each with its `RoleBadge.svelte`; `follow` makes unset follow the site's; used by Header › Style, the Section popup and Theme › Colors). One undo step while the popover is open: `holdKey` (`live.store.hold` / `release` in that one component). `<ColorPickerPopover {open} anchor={thumb} ignore={[droplet]} label="{name}: color picker" value={hex} onchange={onpick} onclose={() => (open = false)} {live} holdKey={edit && `color:${edit}`} />`
  ```svelte
  <script>import ColorPickerPopover from './fields/ColorPickerPopover.svelte';</script>
  <ColorPickerPopover {open} anchor={thumb} label="Brand: color picker" value={hex} {live}
    onchange={pick} onclose={() => (open = false)} />
  ```
- **A font role in Theme › Typography**: the one `{#each TYPE_RESERVED.fonts}` row loop in `ThemePanel.svelte` (a `Field` `type="select"` with `reset`, so the arrow's 24px (`--size-label`) is always reserved). A new role is a key in `TYPE_RESERVED.fonts` (`src/render/layout/type.js`), plus `TYPE_ROLE_FOLLOWS` when it follows a text style (`nav` follows Label: the placeholder reads "Same as Label (<font>)"). Its CSS chain is written once, as one SCSS variable (`$nav-font` in `_tokens.scss`); never write `var(--f-nav, …)` in a rule. `test/render/nav-font.test.mjs`.
- **Something in the preview that is selected, moved and resized like a widget** (the Header's menu): the overlay's own handles, size tag, grid and drag (`overlay.js`), given a scope (`hdrOpen`, as `tplOpen` is the item template's), a stand-in widget and one module for it (`src/editor/overlay/header-menu.js`: the id, the element, `placeMenu`). Never a second set of handles, a second tag or a second drag; the area is written once (`placeMenu`, defaults left out) and put on the preview as typed (`theme-vars.js applyHeaderMenu`). `test/editor/header-menu.test.mjs` fails on a copy.
- **A rule for one widget type**: its definition (`src/widgets/<type>/index.js`; the format is at the top of `src/widgets/index.js`). The shared code asks the declaration and never names a type: `inTemplate.check` / `inTemplate.source` / `inTemplate.keys` and `templateOnly` (`ewcms check` on an item template), `check` and `warn` (on a page), `ownItems` and `checkBindings` (`layout/bindings.js`), `goneIfEmpty` (`layout/missing.js`), `templateOf` (`editor/lib/template-origin.js`), `pageTitle`, `itemDefaults`. A site's own widget gets the same checks by declaring them. Guard: `test/widgets/widget-checks-declared.test.mjs`, `test/widgets/widget-declarations.test.mjs`. `goneIfEmpty: ['label', 'config.link']` (`button`)

  ```js
  goneIfEmpty: ['label', 'config.link'], // src/widgets/button/index.js
  ```

- **The action buttons of cards and list items, faint at rest**: the `item-actions` mixin in `src/editor/styles/_mixins.scss`. Include it on the card or list item and name its action Buttons (not the drag grip, not the list's Add). Rest is `--c-text-faint`; while the card or list item is hovered, focused, selected or lifted they go to `--c-text`. Used by Pages (`.page-card`), WidgetCard (`.widget-card`, Replay), ListItem (edit, remove), ListField (the item bar's Remove) and ImageList (the image card's Media and ✕). The sand active fill is nearly `#4f4f4d`, so an `.is-active` card sets `--item-actions-bg` to that fill and rest becomes `--c-text` mixed 26% into it. Disabled buttons keep Button's `--o-disabled`. Guard: `test/editor/single-source.test.mjs`.

  ```scss
  @use '../styles/mixins' as *;
  .item { @include item-actions('.item__actions > :global(.button)'); }
  ```

- **A small uppercase heading (#63)**: the `heading-caps`, `label-caps` and `micro-caps` mixins in
  `src/editor/styles/_mixins.scss`. `heading-caps` for a group or bar heading (`--fs-sm`, 0.1em,
  500), `label-caps` for a small label next to a value (`--fs-xs`, 0.08em), `micro-caps` for a
  heading in a popover or dense toolbar (`--fs-2xs`, 0.08em). Tabs, segments and buttons keep
  0.06em. Guard: `test/editor/editor-controls-63.test.mjs`.

  ```scss
  @use '../styles/mixins' as *;
  .group__head { @include heading-caps; }
  ```

- **A panel's back arrow (#63)**: `BackHead.svelte`'s default icon-only `arrow-left` Button, the
  label only as `aria-label` / `title`. Dialog heads (`ExplorerHead`) and popovers keep the ghost
  arrow. Guard: `test/editor/editor-controls-63.test.mjs`.

  ```svelte
  <script>import Button from './controls/Button.svelte';</script>
  <Button icon="arrow-left" aria-label="Back to the sections" title="Back to the sections" onclick={onback} />
  ```

- **The name the editor shows for a file or an image**: `editorName(file)` and `editorNames(files)` in `src/editor/lib/editor-name.js`. Each thing by its name in the editor: a source’s schema label (People), a page’s title (Home), a template’s name, a shared file by its area (Site settings, Theme, Header…). Never the folder it is stored in (`content/`, `content/en/`, `sources/`). `imageName(key, keys)` is an image’s file name (`01.jpg`), with its folder in front only when another image has the same file name (`daan-okafor/01.jpg`); `imageKeys(media)` lists the keys. `editorWhere(file, ptr)` says where a value is in editor terms ("About › Section 1 › Image": the page's editor name, the section number, the widget's type label), never a content pointer ("sections / #1 / widgets / #1 / src"); `labelFor` (content-groups.js) is the same helper for the preview. A second line that would only repeat a source’s file name shows the item count instead: `itemCount(n)` (“4 items”, “1 item”). The root breadcrumb of Sources and Media is gone (the title says it): `ExplorerHead` draws no breadcrumb row when `crumbs` is empty. Publish (`PubFiles.svelte`) is the one place a repo path stays: its list is what git commits. Guard: `test/editor/editor-name.test.mjs`.
  ```js
  import { editorName, imageName } from '../lib/editor-name.js';
  editorName(file); // "Home", never "content/en/pages/pag-boha.json"
  imageName(key, imageKeys(media)); // "01.jpg"
  ```

- **Busy: a spinner for something that hasn't taken effect yet** (an upload's sizes being made, the preview still loading): `BusyIndicator.svelte`. Spinner only, no text beside it; a disabled action that depends on it gets its reason as a `title` tooltip. `overlay` puts it over its positioned parent (a Media tile, an image thumbnail), `size="lg"` is 24px (16px by default). Its look is `src/editor/styles/_busy.scss`, which the preview iframe gets too for the spinner over a busy image there. One word for the concept: "busy" (`media.busy`: image keys whose sizes are still being made, with the upload's local copy as the value). Guard: `test/editor/single-source.test.mjs`.
  ```svelte
  import BusyIndicator from './shell/BusyIndicator.svelte';
  <BusyIndicator overlay size="lg" />
  ```

## In progress: two systems still; do not add a new copy

Use the one named; a new third copy makes the cleanup bigger. (From the duplicate-systems audit; strike a line here in the commit that finishes it.)

- ~~**Motion fields.**~~ Done: motion, entrance, and scroll backdrop fields come from JSON form schemas via `Form`. Ease is `Field` `type="ease"`.
- ~~**Sliders and numbers.**~~ Done: a number on a range is `Field` `type="slider"`
  (`Slider.svelte`; first: a section's Shade and Tile). `type="number"` stays for a number that
  isn't a range (Rows, Scroll, the motion numbers until they move). The curtain timeline and the
  color picker keep their own sliders (the hue bar could take the shared track once it has a
  vertical, boxless form).
- ~~**List items.**~~ A list item is `ListItem` (`tone` area or dialog); `ExplorerRow`,
  `AreaCard` and Sources' `.srow` are gone. A new value list is still `ListField`. ListField
  can use the same chrome later (not this change).
- **Color wells.** `ColorSlot` (a 64px card) and `ColorElement`'s role swatches (compact) both open
  `ColorPicker` through `ColorWell`. Keep compact compact.
- ~~**Tokens.**~~ Z-indexes are the `--z-*` tokens; durations are `--dur-fast` (0.2s),
  `--dur-base` (0.3s) and `--dur-slow` (0.5s) in `_tokens.scss`. Hex only in `_tokens.scss`.

## Editor forms (#170)

A **form** is a set of fields that edits one thing and saves it to content. It says its fields
and whether it is `inline`, `popup` or `dialog`; it does not say where it is drawn. Use the one
component for each way it is drawn:

- **`inline`**: no window of its own; drawn in the screen already open (the right sidebar panel).
  Its fields are `Field` and the controls above.
- **`popup`**: a small floating window beside the preview that does not block: `SettingsPopup`
  (see above). It can have an optional corresponding element, with a line drawn between them
  (`PopupConnector`).
- **`dialog`**: a window that blocks the editor: the dialog stack and `Dialog` (see above).

`inline`, `popup` and `dialog` are not URL params; `form` in the URL is the open form. The
Screens and URLs table below names each screen's URL.

## Glossary

Canonical names for ewcms's core concepts. `test/naming-glossary.test.mjs` reads the `Retired (never use)` column and fails if any backticked retired name appears in `src/` or `docs/`.

| Concept | UI label | Code / CSS | Content JSON | Retired (never use) |
|---|---|---|---|---|
| Card | Card | `Card.svelte`, `PageCard.svelte`, `SectionCard.svelte`, `WidgetCard.svelte`, `.card` | — | `pageRow`, `pageRows`, `soon-row` |
| Footer | Footer | `FOOTER`, `docKindOf(…) === 'footer'` | `content/<lang>/footer.json` (`{ version, sections }`) | `"kind": "part"` |
| Image | Image | `src/widgets/image/`, `type: 'image'` | `"type": "image"` | `"type": "photo"` |
| Backdrop effect | Effect | `BACKDROP_DEFAULTS.effect`, `EFFECTS` | `backdrop.effect` (`"scroll"` \| `"fade"`) | `"transition":`, `backdrop.transition` |
| Section height: auto | Auto | `HEIGHTS`, `heightOf` | omit `height` (default `"auto"`) | `"height": "fit"` |
| Header menu | Menu | `HeaderPart.svelte`, `header.menu` | `content/header.json` `"menu"` | `"links":`, `header.links` |
| Theme | Theme | `ThemePanel.svelte`, `src/render/theme/` | `content/theme.json` | — |
| Palette | Palette | 5 site colors (`palette`) | `theme.json` `"palette"` | — |
| Roles | Roles | 11 color jobs (`COLORS.md`) | keys inside each role-colors mapping | — |
| Role colors | Role colors | `roleColors`, `roleColorsClass`, `.rc-*` | `theme.json` `"roleColors"`, `"roleColorsName"` | — |
| Embed frame | Map / Video / Embed | `src/widgets/embed/`, `.embed` (shared lazy iframe) | `"type": "map"` \| `"video"` \| `"embed"` | — |
| Synced section | Synced section | `SYNCED`, `isSyncedId`, `sy-*`, `WidgetsDialog.svelte` (`thumbs: false`) | `content/<lang>/synced/sy-*.json`, `{ id, synced }` | — |
| Template | Template | `TEMPLATES`, `isTemplateId`, `TemplatePanel.svelte` | `content/templates/tpl-*.json` | — |
| Source / Item / Property | Source / Item / Property | `sources`, `schemas.js`, `isPropertySegment` | `content/<lang>/sources/*.json`, `{ "property": "…" }` | — |
| ID prefixes | — | `isId`, `newId`, `isTemplateId` | `pag-`, `sec-`, `wdg-`, `itm-`, `tpl-` (4–12 `[a-z0-9]`) | — |

## Screens and URLs

One row per screen or dialog: its name as the editor labels it, the URL that opens it (after the
page path, e.g. `/about/?edit&at=page&form=pag-lyos/motion`), and its main component files. Open a screen by
its URL; `--click` in `editor:shot` is only for things with no URL (a popup, a button). The rows
were checked against the running editor on `test/fixtures/site-b`, except the item template and
synced section editors: that fixture has no templates or synced sections.

| Screen (UI label) | URL (after `/<page>/?edit`) | Main files |
|---|---|---|
| Areas list | (none) | `src/editor/areas.js`, `src/editor/svelte/shell/AreaList.svelte` |
| Pages list | `&at=pages` | `src/editor/svelte/content/ContentPanel.svelte`, `src/editor/svelte/content/PagesList.svelte`, `src/editor/svelte/content/PageCard.svelte` |
| Page › Sections | `&at=page` | `src/editor/svelte/content/PageHead.svelte`, `src/editor/svelte/sections/SectionToolbar.svelte`, `src/editor/svelte/sections/SectionsList.svelte`, `src/editor/svelte/sections/SectionCard.svelte`, `src/editor/svelte/widgets/WidgetCard.svelte` |
| Page › Page motion | `&at=page&form=pag-lyos/motion` | `src/editor/svelte/content/PageMotionPanel.svelte`, `src/editor/forms/scroll-backdrop.form.schema.json`, `src/editor/forms/entrance-page-curtain.form.schema.json` |
| Page › Style | `&at=page&form=pag-lyos/style` | `src/editor/svelte/content/PageStylePanel.svelte` |
| Header › Menu / Elements / Style | `&at=header&form=header/menu`, `&at=header&form=header/elements`, `&at=header&form=header/style` | `src/editor/svelte/content/HeaderPart.svelte`, `src/editor/svelte/content/ContentPanel.svelte` |
| Footer | `&at=footer` | `src/editor/svelte/content/ContentPanel.svelte`, `src/editor/svelte/sections/SectionsList.svelte` |
| Theme (a main menu heading, not a screen: `theme` alone opens the Areas list) | none | `src/editor/svelte/theme/ThemePanel.svelte` |
| Color | `&at=theme&form=color` | `src/editor/forms/color.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte`, `src/editor/svelte/fields/ColorElement.svelte` |
| Typography | `&at=theme&form=typography` | `src/editor/forms/typography.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte` |
| Layout | `&at=theme&form=layout` | `src/editor/forms/layout.form.schema.json`, `src/editor/svelte/theme/ThemePanel.svelte` |
| Typography › Preview | path `/__type/?edit&at=theme&form=typography` | `src/editor/svelte/theme/ThemePanel.svelte`, `src/render/layout/type-specimen.js` |
| Templates | `&at=templates` | `src/editor/svelte/templates/TemplatesPanel.svelte`, `src/editor/svelte/content/PagesList.svelte` |
| Item template editor | path `/__template/<tpl-id>/?edit&at=page` | `src/editor/svelte/templates/TemplatePanel.svelte`, `src/editor/svelte/templates/TemplateWidgetFields.svelte`, `src/widgets/list/template-preview.js` |
| Synced section editor | path `/__synced/<sy-id>/?edit&at=page` | `src/editor/svelte/content/ContentPanel.svelte`, `src/render/synced-preview.js` |
| Animations | `&at=animations` | `src/editor/svelte/animations/AnimationsPanel.svelte`, `src/editor/forms/motion-defaults.form.schema.json`, `src/editor/forms/entrance-fade.form.schema.json`, `src/editor/forms/entrance-curtain.form.schema.json`, `src/editor/svelte/animations/EntranceCard.svelte` |
| Animations › library animation | `&at=animations&form=animation/fade-up` (`animation/<name>`; old `&at=animations/<name>` links still open it) | `src/editor/svelte/animations/AnimLibrary.svelte`, `src/editor/forms/motion.form.schema.json` |
| Site settings dialog | `&form=site-settings/general`, `&form=site-settings/<tab>` (tabs `general`, `seo`, `forms`, `social`, `redirects`, `images`, `cookies`, `custom-code`; it opens over the place, so `at` stays the place under it; old `&at=site-settings` links still open it) | `src/editor/forms/site-settings.form.schema.json`, `src/editor/svelte/site-settings/SiteSettingsPanel.svelte`, `src/editor/svelte/site-settings/RedirectSettings.svelte`, `src/editor/svelte/site-settings/SocialLinks.svelte`, `src/editor/svelte/site-settings/CustomCodeSlots.svelte` |
| Media dialog | `&at=media`, `&at=media&form=media/<key>` (old `&dialog=media…` links still open it; the Media picker is not in the URL) | `src/editor/svelte/dialogs/MediaDialog.svelte`, `src/editor/svelte/state/media.svelte.js` |
| Sources dialog | `&at=sources`, `&at=sources/<source>` (a source with no item open; old `&dialog=sources…` links still open it) | `src/editor/svelte/dialogs/SourcesDialog.svelte`, `src/editor/svelte/dialogs/ExplorerSplit.svelte` |
| Sources › item, › property | `&at=sources&form=source/<source>/items/<item>`, `&at=sources&form=source/<source>/items/<item>/<property>` (old `source/<source>/<item>` and `sources/…` links still open the item) | `src/editor/svelte/dialogs/SourcesDialog.svelte` |
| Sources › Properties tab | `&at=sources&form=source/<source>/properties`; New source has no URL (transient, in Sources and in the source picker) | `src/editor/svelte/sources/SourceProperties.svelte`, `src/editor/svelte/sources/NewSourceForm.svelte` |
| About dialog | `&form=about` (old `&dialog=about` links still open it) | `src/editor/svelte/dialogs/AboutDialog.svelte` |
| Page settings | `&at=page&form=pag-lyos` (any page's id; old `&dialog=page-settings` links open the page in the path's) | `src/editor/svelte/dialogs/PageSettingsDialog.svelte` |
| Your new site (first run) | opens by itself on a site with no name (`default-site`) | `src/editor/svelte/dialogs/FirstRunDialog.svelte` |
| Publish to GitHub | `&form=publish` | `src/editor/svelte/dialogs/PublishDialog.svelte`, `src/editor/svelte/dialogs/PubFiles.svelte` |
| Widget types (Add widget), Preview item | `&dialog=widgets`, `&dialog=preview` stay in the URL while open, but a link does not reopen them; open them by their action | `src/editor/svelte/dialogs/WidgetsDialog.svelte`, `src/editor/svelte/dialogs/PreviewDialog.svelte` |
| Add page | `&form=add-page` | `src/editor/svelte/dialogs/AddPageDialog.svelte` |
| Make synced, Item, Not saved, Unsaved edits | no URL; opened by an action | `src/editor/svelte/dialogs/MakeSyncedDialog.svelte`, `src/editor/svelte/dialogs/ItemDialog.svelte`, `src/editor/svelte/dialogs/SaveFailedDialog.svelte`, `src/editor/svelte/dialogs/UnsavedEditsDialog.svelte` |
| Widget popup (Content / Layout) | no URL yet; `--preview-dblclick <widget id>` in Edit mode | `src/editor/svelte/widgets/WidgetPopup.svelte`, `src/editor/svelte/widgets/WidgetInspector.svelte`, `src/editor/svelte/widgets/WidgetLayout.svelte` |
| Section popup (Layout / Style) | no URL yet | `src/editor/svelte/sections/SectionPopup.svelte` |
| Phone preview | no URL yet (not in #89) | `src/editor/svelte/shell/App.svelte` |
| History | disabled (Coming soon) | none |
