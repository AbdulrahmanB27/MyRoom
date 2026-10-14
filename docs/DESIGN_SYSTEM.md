# Design System and UI Language

## Goal

Create one visual language that supports:

- room mode
- simple mode
- standalone modules

while keeping the whole product coherent.

## Design Philosophy

The product should feel like a personal workspace.

The tone should be:

- calm
- grounded
- tactile
- modern
- organized without feeling sterile

Core principle:

Physical inspiration, digital discipline.

## Shell Roles

### Room Mode
Most expressive shell.

Should feel:

- spatial
- ambient
- reactive
- dashboard-like

### Simple Mode
Most practical shell.

Should feel:

- fast
- readable
- structured
- efficient

### Standalone Modules
Most focused shell.

Should feel:

- self-contained
- slightly module-led
- clearly part of the same ecosystem

## Color System

Use:

- warm neutral base palette
- restrained module accent colors
- readable surfaces with strong contrast

Two themes share one token set (`@theme` variables in `src/styles/index.css`):
warm-light (paper by day) and warm-dark (the same study after sundown —
near-black warm browns, cream ink, accents lifted for contrast). The theme
controller (`src/core/theme/`) applies light / dark / auto (system) /
daylight (by the clock) via `<html data-theme>`. Components must style
through tokens only, so both themes come for free.

### Suggested Module Accents

- Ideas: amber or gold
- Tasks: blue
- Habits: green
- Goals: purple
- Quotes: rose or orange
- Schedule: teal
- Calendar: berry (`--color-calendar`)

Module accents should be used for:

- active tabs
- icons
- badges
- highlights
- widget accents

Not for full-screen color flooding.

## Typography

Use one primary sans-serif for core UI.

Possible second style only for light display use in room elements such as:

- wall labels
- posters
- decorative headings

Keep:

- body text consistent
- labels readable
- hierarchy clear

## Layout and Spacing

The interface should feel calm and deliberate.

Use:

- generous but disciplined spacing
- strong alignment
- clear grouping
- consistent panel padding

## Shape and Depth

Preferred:

- medium to large radius
- soft shadows
- subtle borders
- layered surfaces

Avoid:

- harsh enterprise cards
- toy-like over-rounding
- heavy glass effects everywhere — glass is clear mode's material only
  (see "Glass" below), never a general surface

### Glass

Clear mode (docs/NAVIGATION_MODEL.md) floats the modules over the
user's own desktop picture, which MyRoom neither chose nor can predict:
a bright beach, a black night sky, a busy forest. One material carries
that, defined in `src/styles/index.css`:

- **Tokens** (`@theme`, redefined for dark): `--color-glass` (a warm
  paper tint at 70% — `rgb(255 253 248 / .7)` light, `rgb(24 20 15 / .7)`
  dark), `--color-glass-hover` (82%), `--color-glass-edge` (the 1px
  rim), `--color-glass-ink` / `--color-glass-ink-soft`, `--color-glass-line`,
  `--color-glass-well`, `--shadow-glass`.
- **`glass` utility** — the tint, rim and shadow plus
  `backdrop-filter: blur(18px) saturate(1.35)`, and it re-points
  `--color-ink`, `--color-ink-soft`, `--color-line`, `--color-surface-2`
  and the seven module accents to glass values, so a module's widget
  dropped on glass re-skins without knowing (the overlay materials'
  technique). `WidgetShell` takes `variant="glass"`.
- **Readable without blur.** Blur isn't always there: over the desktop
  app's see-through layer the picture is drawn by Windows outside the
  page, so nothing exists for `backdrop-filter` to blur. There
  (`:root[data-backdrop='see-through']`) the tint rises to 82%. Measured
  at the 70% tint over the worst photo (pure black under light glass,
  pure white under dark), no blur: ink 6.7:1 light / 5.6:1 dark, and
  full-strength `ink-soft` 4.8:1 / 4.7:1. Faded secondary text
  (`text-ink-soft/70`, `/80`) would fall to 2.8–3.6:1, so inside glass
  it shows at full strength. Module accents are drawn toward the glass
  ink (`color-mix` in oklab: 55% accent light, 60% dark), which lifts an
  accent-coloured line such as Tasks' "2 overdue" from 1.9–3.0:1 to
  3.3–4.0:1 there and to 4.6:1 or better at the 82% tint — enough for a
  short label or an icon, not for body text; keep sentences in ink or
  `ink-soft`.
- **Focus that reads on any photo.** A focused glass element draws a
  two-tone ring: a 2px ink outline with a band of the glass tint on
  both sides (`box-shadow`), so it shows over a black sky and a white
  beach alike. Controls *inside* a glass bar (the dock) ring on the
  glass itself.
- **Reduced transparency** (`prefers-reduced-transparency`, Windows'
  *Transparency effects* off): glass becomes the plain opaque surface.
- **Neutral glass** (Settings → Room → Glass; `:root[data-glass='neutral']`,
  set by `useGlassScheme` while clear mode shows): clear, colourless
  smoke at 30% (44% over the see-through desktop) with white ink and a
  soft text shadow, the same in light and dark, so the picture's own
  colours come through. It trades some legibility over very bright
  pictures for that look — light or dark glass stays the readable
  choice there; reduced transparency makes it plain charcoal.
- **Follows the theme, not the hour.** Light/dark glass and the quiet
  backdrop (`--backdrop-quiet`, the gradient shown when no picture can
  be borrowed) follow the applied theme — *Daylight* gives day and night
  for free. The user's picture is never tinted.
- The accent hairline on top (2px tiles, 3px cards) carries each
  module's identity, live-tinted by `roomGlow` as on the room's
  hotspots.

## Motion Philosophy

Fast for interaction.
Slow for environment.
Never blocking.

### Good Motion

- hover lift
- subtle glow
- panel slide
- fade
- slight scale
- ambient lighting changes

### Avoid

- long transitions
- fake camera travel
- bouncy motion for common actions
- anything that delays simple tasks

## Shared Component Expectations

All modules should prefer shared components for:

- buttons
- icon buttons
- inputs
- search bars
- tags and chips
- tabs
- cards
- panels
- modals
- drawers
- widgets
- charts
- calendar cells
- empty states
- tooltips: any icon-only control says what it does on hover or focus
  through `data-tip="…"` (`IconButton` does this from its label). The
  tooltip is drawn in the page (`[data-tip]` in `src/styles/index.css`),
  never with the `title` attribute — native tooltips are separate windows
  that don't surface inside the desktop wallpaper layer.
- key caps: `Kbd` for one key, `KbdCombo` for a combo in the platform's
  words (`mod+k` reads Ctrl K, ⌘ K on a Mac); in a tooltip or placeholder,
  `comboText()` from `@/design/keyboard`
- reordering: every drag-to-reorder goes through `useDragReorder`
  (`src/design/useDragReorder.ts`) — rows, chips and wrapping cards
  alike. The dragged item follows the pointer and the others make room;
  a press that hasn't moved 4px is still a click; the arrow keys move a
  focused handle's item. A list that is sorted some other way (by date,
  by priority) shows no grips at all, rather than grips that do nothing.
  A grip is a `GripVertical` icon with `data-tip="Drag to reorder"` and
  an `aria-label` naming the item ("Move Reading") — `ReorderGrip` from
  `@/design/components` is exactly that; spread `handleProps(id)` on it,
  and a plain click on it never opens the card it sits on. While
  dragging, the item is lifted (`data-dragging` → the lift shadow).
  A list a person drags into their own order keeps it as an optional
  `orderIndex` on each record (`core/utils/manualOrder`: records never
  placed by hand follow in the list's old order, so a new one lands
  last), and the module's service writes a drop with one `reorder…(ids)`
  that renumbers 0, 1, 2… and touches only the records whose place
  changed. A list showing part of the order (Today of all open tasks,
  the active habits of all) trades just the places its records hold.

## Keyboard

Every key is registered through `@/design/keyboard` (docs/ARCHITECTURE.md);
nothing adds its own `keydown` listener to the window. The rules:

- **Single keys never fire while typing.** In a text field, textarea,
  select or combobox, `n`, `/`, digits and `?` are just typing. Ctrl/⌘/Alt
  combos fire there only when they ask to (`allowInInputs`), like Ctrl+K
  and Ctrl+S.
- **Nearest wins.** A module view's keys (scope `'view'`) beat the hub's
  global ones (`'shell'`); the help sheet shows what a key does *here*.
- **A dialog owns the keyboard.** While a `Modal` is open, nothing fires
  but what the dialog itself registered.
- **Escape is one step back per press**, the first that applies: the
  open dialog → the room editor → a focused field (one with text, or in
  a form that holds text, is only left, keeping it) → the view (a detail
  back to its list) → the shell (a room overlay closes; simple mode goes
  Home). A view or shell rung may decline (return `false`) and the
  ladder goes on. A control that uses Escape itself (an open `Select`
  list, a field's own draft: a half-typed tag, a rename) calls
  `preventDefault` in its `onKeyDown` and the ladder skips that press.
- **Unsaved work is never lost — to a key or anything else.** Editors
  keep what was typed as a draft (`core/drafts`): leave mid-edit by any
  route — Escape, a click outside, closing the overlay, a reload — and it
  is there when you come back. A detail view shows `DraftNotice` beside
  Save while it holds unsaved changes ("Unsaved — kept if you leave ·
  Discard", or "Draft restored · Discard"); Discard is the one way to
  throw them away. An editor whose work is not kept (the room editor)
  uses `useUnsavedEscape` without `kept`: the first Escape over unsaved
  changes only shows `UnsavedNotice` ("Unsaved changes — Esc again to
  discard, Ctrl+S to save") for three seconds, and the shortcuts that
  leave the view (registered with `leaves`: search, the digits,
  Settings, M) are held the same way. Ctrl/⌘+S and Ctrl/⌘+Enter save from
  anywhere, fields included, and keep focus where it was; a reload after
  a save — or any other reload — keeps whatever was typed since
  (`keepTyped` in `core/utils/drafts`). Capture fields clear the moment
  Enter is pressed, before the save finishes: the next line is often
  typed straight away.
- **Say the key where the control is.** Buttons and fields with a
  shortcut carry `aria-keyshortcuts` (`comboAria()`); icon buttons add the
  key to their `data-tip` (`Settings · ,`).
- **Every control says what it does.** Icon-only buttons always carry a
  `data-tip` (`IconButton` does it for you), and so does any control
  whose label alone leaves the effect unclear — Archive ("Off the lists,
  never deleted…"), a paint brush, a checkbox that ticks sub-steps too.
  Never the native `title` attribute: its tooltip is a separate window
  that never appears on the desktop wallpaper. Tips wrap at 18rem; put
  `data-tip-align="end"` on controls at a right edge and
  `data-tip-side="top"` on ones near the bottom.

`Modal` is the reference: Escape closes it (the top rung), focus moves in
on open (an `autoFocus` field keeps it, else the body's first control),
Tab and Shift+Tab stay inside, and focus returns where it was on close.
`Tabs` is one Tab stop; ←/→ move and select, Home/End jump to the ends.

## Widget Design Rules

Widgets should:

- show live or relevant preview content
- open instantly
- be readable at a glance
- carry module identity clearly

## Room UI Rules

The room is part of the UI, not just illustration.

Requirements:

- interactive objects must have clear affordance
- hit areas should be larger than visible objects
- only important objects should be clickable
- global controls should remain outside the fiction of the room
- in clear mode there is no fiction to stay outside of: the controls
  turn to glass, float top-right (tiles, cards) or end the dock, and
  there are no invisible regions to reveal, so no hints toggle

## Simple Mode Rules

Simple mode should use the same system but reduce decorative weight.

It should prioritize:

- scannability
- workflow speed
- accessibility
- cleaner structure

## Standalone Module Rules

Standalone modules may lean slightly more into module identity, but must still use:

- shared tokens
- shared spacing
- shared button and panel styles
- shared interaction patterns

## Accessibility Rules

Always support:

- readable contrast
- large enough tap targets
- keyboard access everywhere it matters (see Keyboard above)
- reduced motion option later
- a non-room path to every important feature
