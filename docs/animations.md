# Animations

Markup only says **what** an element is: `data-anim="hero.title"`. All the **how** lives in
`content/animations.json`:

```jsonc
{
  "animations": {
    "fade-up": {
      "type": "reveal",
      "from": { "autoAlpha": 0, "y": 40 },
      "to": { "autoAlpha": 1, "y": 0 },
      "duration": 1.1,
      "ease": "expo.out",
      "trigger": "scroll",
      "start": "top 85%"
    }
  },
  "targets": {
    "hero.title": { "animation": "hero-title" },
    "page.title": { "animation": "split-chars", "trigger": "load", "delay": 0.1 }
  },
  "interactions": { "...": "card cycle" },
  "transitions": { "...": "page curtain, accent tween, menu" }
}
```

Each animation carries every value it uses (no global layer below it). Eases are GSAP's names
(`power2.out`, `expo.out`, `none`, …).

**Units in key names.** A number that isn't a GSAP property says its unit in its key:
`speedPct`, `amplitudePx`, `rotationDeg`, `minDurationSec`, `distanceVh`, `xPct`. GSAP's own
keys (`duration`, `delay`, `stagger` in seconds, `x`/`y` in px, `yPercent`, `scale`,
`autoAlpha`) keep GSAP's names.

The page scrolls natively (`src/client/scroll.js`); every ScrollTrigger reads the window's
scroll position.

**The final spec for an element:** `animation ← target overrides ← its widget's element
overrides ← data-anim-options`. Element overrides are a widget's `motion.elements`
(`{ "<target>": { … } }`). With `"trigger": "scroll"`, reveals play once at `start`, or follow
the scrollbar between `start` and `end` when `"scrub"` is `true` or a number (seconds of
smoothing).

**Types** (`src/client/anim/types.js`): `reveal`, `split` (SplitText chars/words/lines,
masked), `scroll` (from → to tied to the scrollbar, always scrubbed), `scrub-words`,
`parallax`, `scatter` (hero image burst + drift + scroll depth), `hero-title`,
`hover-preview`. Entrance animations (played once on load or when scrolled to) and
scroll-linked ones are all just animations.

## Widget motion

A widget picks its animation in its own content:

```json
{ "id": "wdg-2fq0", "type": "image", "motion": { "animation": "parallax-y", "end": "bottom 20%" } }
```

`animation` is an animation id; every other key is a timing override (`TIMING_KEYS` in
`src/render/layout/motion.js`: duration, ease, delay, stagger, trigger, start, end, scrub).
What the animation does only comes from the library. The widget renders
`data-motion="parallax-y"` and `data-motion-options`, and the engine
(`src/client/anim/engine.js`) builds it as `animation ← motion`. It animates the widget's
**content** (its children, or the animation's `children` selector), never the widget element
itself. Only `WIDGET_ANIM_TYPES` (reveal, split, scroll, scrub-words, parallax) can go on a
widget; `scatter`, `hero-title` and `hover-preview` stay on their `data-anim` elements.

`data-anim` is used for what is not a widget (curtain, header, menu) and for the **elements**
of composite widgets (hero images/title/meta).

**Validation.** A widget's `motion` must have that shape (`checkMotion`); an animation id that
isn't in the library (or a markup-only type) is a Save error and fails the build
(`motionProblems`). Saving `animations.json` checks every page, so removing an animation that
widgets still use is refused.

`prefers-reduced-motion` is respected everywhere: no widget motion, drift, parallax, splits or
scroll scrubs (content is simply shown), a quick crossfade between pages.

## In the editor

A page's motion is in its **Sections** tab, in the same tree as its sections and widgets. Each
widget row shows its animation as a quiet tag and a ▶ **Replay** button; a widget with
`data-anim` elements inside has a chevron that lists them. Select a widget and its motion opens
under its row: its **Animation**, then its timing. Only the timing fields the widget sets for
itself show; **Customize timing** shows the rest. A widget's timing fields follow the reset
arrow rule: a value of its own is bright with a reset arrow; an inherited value is dimmed but
editable.

Click an **element** in a widget's list to edit it in place; choose where its edits go:

- **This widget**: the widget's `motion.elements["<target>"]` in the page file.
- **All "target"**: `targets["hero.title"]`, every element with that `data-anim`.

An element's timing fields each have a **Custom** switch: off, the control shows the inherited
value, dimmed and inert; on, it is copied to the chosen scope and can be edited.

A page's **Page motion** tab holds **Scroll backdrop** (its backdrop) and **Page entrance**
(the page's curtain: Site default or Off). The **Animations** area holds the library (the only
place that defines what an animation does), the default timing and the site's **Page
entrance**.
