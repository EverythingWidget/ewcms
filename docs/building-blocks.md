# Editor building blocks

For each UI job in the editor (`src/editor/svelte`) there is **one** component. Use it; do not write
the markup again.

**The rules**

1. **Before writing markup for a job, look here.** A label + control, a switch, a choice of 2–5
   options, a dropdown, a note, a window: it is already a component.
2. **A second copy of a pattern means extracting it into the component first**, in the same
   change, then using it. Never add a "just this once" copy.
3. **Every cleanup ships a guard test** (`test/field-unify.test.mjs`, `segmented-unify.test.mjs`,
   `switch-unify.test.mjs`): no other file makes that markup or styles that look.
4. **Nothing moves.** A migration keeps the look pixel for pixel; screenshot before and after
   (`npm run mock -- <name>`, `sandbox/README.md`) and say what changed if anything must.
5. This list can't go stale: `test/building-blocks.test.mjs` fails when a component that three or
   more editor files import is not named here, or this file names one that is gone.

## One system: use it

- **A label + control (+ hint, tip)**: `Field.svelte`. **Every** labelled control; nothing else makes `.tf` / `.tf__label`. `type` is `text` (default), `multiline`, `number`, `date`, `select`, `seg`, `boolean`, `photo`, `spot`, `none`. `view` is `edit` (the default), `read` (the control hidden, the value as text at the end of the label row), `inherit` (the control dimmed and inert; the label and actions stay bright) or `dim` (dimmed, still editable). A number takes `unit` (inside the control, before − / +) and its limits; a text field takes `suggestions`. `<Field edit="{HEADER}#/cta/label" label="Label" value={cta.label} unsaved={live.changed(HEADER, '/cta/label')} onvalue={setCtaLabel} />`
- **…a control of its own, or something at the end of the label row**: `Field` slots. `children` (the control under the label row), `actions` (a switch or button at the row's end), `labelContent`, `wrap`, `labelId` / `labelFor`; also `help` (a line under), `tip` (an (i) after the label), `reset` (when passed, its 16px is always reserved, hidden when off), `bare`. `<Field label="Language" labelFor="{uid}-lang"><Select id="{uid}-lang" … /></Field>` (`SiteSettingsPanel`)
- **An on/off**: `Switch.svelte` (a Field of `type="boolean"` renders it). In a Field row use the Field; in a bar or heading use it alone. Needs `label` or `labelledby`. `<Switch label="Show the CTA button" checked={!!cta.show} onchange={setCtaShow} />`
- **A choice of 2–5 options**: `SegmentedControl.svelte` (a Field of `type="seg"` renders it). Default `mode="radio"`: one always picked, arrow keys. `mode="buttons"`: the same joined look, each button an action (no picked one). `variant` `icon` / `hset` / `compact`. `<Field label="Columns" type="seg" options={COLUMNS} value={cols} onvalue={setCols} />`; actions: `<SegmentedControl mode="buttons" variant="hset" label="Layer" options={[{ value: 'forward', text: 'Bring forward', onclick: () => layer(1) }, …]} />`
- **A long list of options**: `Select.svelte`. Never a native `<select>`. The button is a combobox (type-ahead, `search`, groups, `compact` for a label row); its list is a `Dropdown`. `<Select value={lang} options={languageOptions(lang)} onchange={(v) => set('lang', v)} />`; as a field, `<Field type="select" options={…} />` (`ColorThemePicker`)
- **A dropdown list of options**: `Dropdown.svelte`. The one option list: a `Popover` with `tip={false}` (4px gap, no tip), `width="fit"` (at least the trigger, as wide as the content, at most the pane minus 16px), `align` `start` (the default) or `end` (a compact Select). Arrow keys, Home and End; a `#3CF` tick in a reserved 12px slot on the right edge of every row; the selected tint `--c-dropdown-on` (`#14272d`). `header` and `option` snippets (Select's search and the Style list's typography). Select and the widget toolbar's Style list use it. `<Dropdown open={open} anchor={btn} options={…} value={value} onpick={pick} />`
- **A floating panel from a button (a picker, a grid, a ratio list, a help note)**: `Popover.svelte`. Anchored, kept on screen, closes on outside click / Esc. `<Popover open={open} anchor={btn} label="Aspect ratio" onclose={() => (open = false)}>…</Popover>`. `tone="default"` (the usual surface) or `tone="info"` (InfoHelp: fill `--c-help-note`, ring `--c-help-note-ring`; the tip follows those tokens, no hard-coded hex). `align` is `start`, `center` (the default), or `end`, then clamped 8px inside the pane (the panel, the dialog it is in, or the window). `width` is a px value (190 by default), `"anchor"` (the trigger's width, at least `min`), or `"fit"` (at least the trigger, as wide as the content, at most the pane minus 16px). Pickers built on it: `Position.svelte`, `EasePicker.svelte`, `ColorPickerPopover.svelte`. InfoHelp's note is one of these (`tone="info"`, `width={232}`). The section toolbar's ⋯ menu is one too (`role="menu"`, `align="end"`, `width={200}`, tip on).
- **A tab bar**: `Tabs.svelte`. A row that switches a panel or a view (not a value: that is a SegmentedControl). `<Tabs tabs={TABS} value={tab} onpick={pickTab} label="Page" id={tabsId} panel="{tabsId}-panel" />`
- **A short explanation of a setting**: `InfoHelp.svelte`, or `Field`'s `tip`. The (i) button; its floating note is a `Popover` with `tone="info"`. `<InfoHelp label="About source files">…</InfoHelp>`; in a Field, `tip={snippet}`. A line of help under a field is `Field`'s `help`.
- **A line of explanation, an empty state, a warning or an error**: `Hint.svelte`. One size (11px on 16px lines), no `small`. `tone` default (muted text: no box, no icon), `warn` (amber) or `error` (red): a box with a triangle, `role` status / alert; `flush` for margin 0. A button inside is a whole-line link. `<Hint>Edits apply to: {scope}.</Hint>`; `<Hint tone="warn">{w}</Hint>`. Next to a field use `Field`'s `help` / `tip` instead. Never `class="hint"`.
- **An action button**: `Button.svelte`. `variant` primary / danger / file, `size`, `icon`, `iconOnly`, `square`. `<Button size="small" icon="copy" iconOnly label="Duplicate {r.title}" onclick={dup} />`. A raw `<button>` is only for the inside of another control (a tab, a segment, a grip).
- **A collapsible section / a titled card**: `Collapsible.svelte`. A panel block with a title bar, `key` to remember open / closed, `bar` snippet for its controls. `<Collapsible key="header:cta" title="CTA button">{#snippet bar()}<Switch … />{/snippet}…</Collapsible>`. A page's section is `SectionCard.svelte` (not collapsible).
- **A settings window over the preview (a widget's, a section's)**: `SettingsPopup.svelte`. It owns the place (12px left of the panel, `widget-popup.js`), the drag by the header, the header (icon, name, Locate, ×), Esc, the line to the card (`PopupConnector`), 380px and the tone (`widget`: the widgets' card colour with the accent; `section`: the cards' grey). A new one is a new caller that supplies the content, not a new window. `<SettingsPopup tone="section" {id} {title} icon="grip-lines" {bridge} {popup} {onclose} {card}><SectionSettings … /></SettingsPopup>` (`SectionPopup`, `WidgetPopup`)
- **Editor-wide stacking**: the `--z-*` tokens in `styles/_tokens.scss`, low to high: `--z-toolbar` (WidgetToolbar), `--z-popup` (SettingsPopup), `--z-connector` (PopupConnector), `--z-popover` (Popover), `--z-overlay` and `--z-overlay-box` (the preview overlay in `overlay.js` and `preview-runtime.js`, read through `T`). Local 1–3 stacking inside a component stays as-is. A new editor-wide layer is a token, not a raw number.
- **Editor chrome duration**: the `--dur-*` tokens in `styles/_tokens.scss`: `--dur-fast` (0.2s: hovers, focus, chevron/caret, timeline bars, Position arrow), `--dur-base` (0.3s: card open/close, fades, the selected slide), `--dur-slow` (0.5s: App preview resize, AboutModal bar). GSAP `grow` / Collapsible read `--dur-base` in seconds through `T` (`OPEN.duration`). A new editor transition uses a token, not a raw time.
- **A window that blocks the editor**: the modal stack, `modals.svelte.js`. Add the name to `MODALS`, a `<dialog class="modal__box">` with `{@attach modal('name')}`, open with `openModal('name', params)` or its `openX()` helper. Header: `ExplorerHead.svelte`. Never your own `<dialog>` logic.
- **A message after an action**: `toasts.svelte.js`. `toast('Can't move it there', { kind: 'error' })`; `undoToast(store, text)` for an undoable one.
- **A list you add to, remove from and reorder**: `ListField.svelte` (values), `PhotoList.svelte` (photos), `listDrag` in `list-drag.svelte.js` (the drag). `<ListField label="Dropdown links" items={…} name={nameOf} onmove={…} onremove={…} onadd={…}>{#snippet item(it, i)}…{/snippet}</ListField>`. A new draggable row calls `listDrag({ lists, ondrop })`; it does not write a drag.
- **A click-to-open row**: `ListItemRow.svelte`. One row: an icon or a number, the name, a meta line, and a chevron when it opens a panel or jumps to a place (`go`). `tone` `area` (the areas list, Theme, Header / Footer) or `modal` (a window: Sources, Media, the item picker, Preview). Options: a grip (`listDrag`), an edit button, a remove button. The › is last. Heads stay `BackHead.svelte`, `AreaHead.svelte`.
- **A link, a source or an item picked**: `LinkField.svelte`, `SourceField.svelte`. `<LinkField {live} edit="{HEADER}#/page" value={entry} onvalue={setLink} />`
- **A colour from the palette or a theme**: `ColorSlot.svelte` (a palette card), `ColorPickerPopover.svelte` (the only place that opens `ColorPicker` in a `Popover`; 288px, optional `head`), `ColorPicker.svelte` (the picker itself), `ColorThemePicker.svelte` (the theme's name, a Field select). One undo step while the popover is open: `holdKey` (`live.store.hold` / `release` in that one component). `<ColorPickerPopover {open} anchor={thumb} ignore={[droplet]} label="{name}: color picker" value={hex} onchange={onpick} onclose={() => (open = false)} {live} holdKey={edit && `color:${edit}`} />`

## In progress: two systems still; do not add a new copy

Use the one named; a new third copy makes the cleanup bigger. (From the duplicate-systems audit; strike a line here in the commit that finishes it.)

- ~~**Motion fields.**~~ Done: `MotionField` is a Field (kinds map onto Field types, or Field's
  `children` for a segmented row, an ease, or a duration + ease pair). The `.f` chrome is gone.
  A new motion control is a Field.
- **Sliders and numbers.** `Field` `type="number"` is the number, including Shade, Scroll, and
  every motion number (no `type="range"`). The curtain timeline and the colour picker keep their
  own sliders. A new slider: wait for the shared one, or ask.
- ~~**List rows.**~~ A click-to-open row is `ListItemRow` (`tone` area or modal); `ExplorerRow`,
  `AreaCard` and Sources' `.srow` are gone. A new value list is still `ListField`. ListField
  can use the same chrome later (not this change).
- **Colour wells.** `ColorSlot` (a 64px card) and `ColorPart`'s role swatches (compact) both open
  `ColorPicker`; one well with two sizes is coming. Keep compact compact.
- ~~**Tokens.**~~ Z-indexes are the `--z-*` tokens; durations are `--dur-fast` (0.2s),
  `--dur-base` (0.3s) and `--dur-slow` (0.5s) in `_tokens.scss`. Hex only in `_tokens.scss`.
