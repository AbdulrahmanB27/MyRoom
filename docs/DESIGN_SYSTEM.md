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
through tokens only, so both themes come for free. The `dark:` variant
follows `data-theme` (not the OS), for the rare case a token can't carry
the difference.

### Tokens and their rules

Contrast below is measured (WCAG ratio, light / dark), not estimated.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--color-ink` | `#32291e` | `#ece3d3` | Body text, titles. |
| `--color-ink-soft` | `#70634f` | `#a49481` | Secondary text, icons at rest. 5.2 / 6.2:1 on canvas. |
| `--color-ink-faint` | `#786a55` | `#9a8a77` | The third tier: dates, hints, placeholders, "Loading…". 4.7 / 5.5:1 on canvas, 5.2 / 5.0:1 on surface. |
| `--color-focus` | `#9a6a10` | `#e0b257` | The keyboard ring (a warm lamp amber). 4.2 / 9.3:1 on canvas. |
| `--color-danger` | `#b3412f` | `#e8867a` | Overdue, errors, delete-for-good. 5.6 / 6.5:1 as text on surface. |
| `--color-success` | `#3b7a52` | `#63b283` | Done, saved, connected. 5.1 / 6.6:1 as text on surface. |
| `--color-scrim` | `rgb(36 27 17 / .38)` | `rgb(0 0 0 / .6)` | Behind a dialog: the page dimmed warm, never grey. |
| `--text-2xs` | 11px / 16px | | The smallest text there is. |

- **Three ink tiers, no faded text.** Text is `text-ink`, `text-ink-soft`
  or `text-ink-faint`, nothing else. Never fade text with an alpha step
  (`text-ink-soft/70` is 3.0:1, `/60` is 2.5:1, both under AA); take the
  next tier down instead. Alpha belongs to fills and lines, not to words.
  (Some module code still carries the old alpha steps while it is
  migrated; don't add new ones.)
- **Danger and success are status, accents are identity.** A module's
  accent says "this is Tasks", never "this is wrong" or "this is fine".
  Overdue, failed and destructive things use `danger`; done, connected
  and OK use `success`. As fills both carry `text-surface` (5.6 / 6.5:1
  and 5.1 / 6.6:1).
- **The 11px floor.** Nothing is set smaller than `text-2xs` — no
  `text-[9px]` or `text-[10px]`, not in a calendar cell, not in a ring.
- **One focus ring.** `:focus-visible` draws a 2px `--color-focus`
  outline 2px out, everywhere (`@layer base` in `index.css`); components
  don't add their own. Fields show focus as an amber border with a soft
  3px halo of it instead (`fieldFocus` in `design/components/field.ts`),
  and so do the borderless fields built on it (`TitleField`). Glass draws
  its own two-tone ring, and the room's chrome rings in the night amber
  whatever the theme (a dialog over the room is paper again and takes
  the theme's). Something that clips its children (a scrolling tab row)
  pulls the ring inside with `focus-visible:-outline-offset-2`.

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
- a selected segment or an on toggle inside that module

Not for full-screen color flooding, and never as a status colour (see
danger and success above).

## Typography

One typeface everywhere, and no serif anywhere (the owner's call,
2026-10-22): **Plus Jakarta Sans** (variable, bundled through
`@fontsource-variable/plus-jakarta-sans` and imported in `main.tsx` — the
app must work offline, as an extension and from `file://`, so never a font
CDN), falling back to the system sans while it loads. `--font-display` is
the same face; titles get their presence from size and a semibold weight
with tight tracking, not from a second family. The clocks keep
`--font-clock` (Segoe UI Variable Display, also a sans).

- **Page titles** — `SectionHeader level="page"`: an `<h1>`, `text-2xl`
  semibold, tight tracking, with the module's icon before it in its
  accent on a module page. One per page (a module's page in the hub,
  Home, Settings).
- **Section titles** — `SectionHeader` (default `level="section"`): an
  `<h2>`, `text-base` semibold sans, with a `text-xs` description. Panels
  and parts of a page use this; it never competes with the page title.
- **The standalone header** (the module's name, `text-xl`), **dialog
  titles** (`Modal`), **detail-page titles** (`TitleField`), posters
  (a goal, a quote) and the MyRoom wordmark.

Body text stays `text-sm`, metadata `text-xs`, and `text-2xs` (11px) is
the floor.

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
  `--color-ink`, `--color-ink-soft`, `--color-line`, `--color-surface-2`,
  `--color-danger`, `--color-success`, `--color-focus` and the seven
  module accents to glass values, so a module's widget dropped on glass
  re-skins without knowing (the overlay materials' technique).
  `--color-ink-faint` maps to the glass `ink-soft`: there is no faint
  tier on glass. `WidgetShell` takes `variant="glass"`.
- **Readable without blur.** Blur isn't always there: over the desktop
  app's see-through layer the picture is drawn by Windows outside the
  page, so nothing exists for `backdrop-filter` to blur. There
  (`:root[data-backdrop='see-through']`) the tint rises to 82%. Measured
  at the 70% tint over the worst photo (pure black under light glass,
  pure white under dark), no blur: ink 6.7:1 light / 5.6:1 dark, and
  full-strength `ink-soft` 4.8:1 / 4.7:1. Fainter text would fall to
  2.8–3.6:1, so inside glass `ink-faint` is `ink-soft` and any leftover
  alpha step (`text-ink-soft/70`) shows at full strength. Module accents
  and danger/success are drawn toward the glass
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

Everything below comes from `@/design/components` unless it says
otherwise. `cn()` only joins class names — it doesn't merge them — so a
`className` that sets the same property as a component's own class (a
second text colour, another padding) doesn't reliably win. Use the
component's props for its look; `className` is for layout (width,
margin, placement).

### Which component for what

- **`Button`** — `variant`: `primary` (the one main action), `subtle`
  (default), `ghost` (quiet secondary), `danger` (delete for good).
  `size`: `md` (38px, the height of the fields beside it) or `sm` (34px).
  A disabled primary or danger rests as a quiet warm well, never a faded
  slab. `done` is the success confirmation after an action ("✓ Captured",
  "✓ Added"): the success fill at full strength, never drawn as disabled
  — pass `disabled={!done && !text.trim()}` and `done={flash}`. Labels
  don't wrap.
- **`IconButton`** — every icon-only control. `label` (required) is its
  name and its tooltip. `size`: `md` (36px, headers and toolbars,
  default) or `sm` (32px, card and row actions); both grow to 44 / 40px
  on touch screens. `tone="danger"` for delete-for-good (danger on
  hover). `active` + `accent` for an on toggle — starred, favourited,
  pinned — drawn in the module's accent (say the state in `label` or
  `aria-pressed`). `tipAlign="end"` at a right edge.
- **`Input`, `Textarea`, `Select`, `SearchInput`** — the boxed fields;
  one focus look (amber border and halo), `ink-faint` placeholders, a
  quiet well when disabled. `SearchInput` draws its own clear button
  (the browser's blue one is hidden): clearing fires `onChange` with an
  empty value, so the caller's handler needs nothing new; `onClear` is
  for more (resetting filters with the search). `Select`'s `tone="dark"`
  is for the room's night chrome.
- **`DateField`** — every date, in place of `<input type="date">` (never
  a native date or time input: its popup is a separate window, and over
  the desktop wallpaper a click in it only closed it). The field shows
  the date in words ("Tue, Nov 10, 2026") and reads what is typed —
  'fri', 'next fri', 'tomorrow', '+3', '+2w', '11/12' (in the reader's
  order), 'Nov 12', '2026-11-12' — on Enter, Tab or leaving it; what it
  can't read, or what falls outside `min`/`max`, springs back. A click
  opens a month calendar drawn in the page (a `Popover`) with the text
  selected, ready to type over; ↓ or the calendar button moves into the
  grid: ←/→ a day, ↑/↓ a week, PageUp/PageDown a month (Shift: a year),
  Home/End the week's ends, Enter/Space choose, Escape closes with focus
  back in the field. Today is ringed in `accent`, the chosen day filled
  with it (`accentFill`), other months' days and days out of range
  faint (out of range struck through too). `value` and `onChange` are
  'YYYY-MM-DD' or ''; `clearable` adds Clear (and lets an emptied field
  clear), `weekStartsOn` is 1 (Monday, default) or 0. Give it room for
  "Wed, Sep 30, 2026" — about 11rem; it is full width by default.
- **`TimeField`** — every time, in place of `<input type="time">`: the
  reader's clock (12- or 24-hour from the locale — the app has no clock
  setting) and typing that reads '9' (09:00), '930', '2130', '9:30pm',
  '930p', 'noon'; without AM or PM an hour is on the 24-hour clock.
  Focus stays in the field: a click or ↓ opens a list of times every
  `step` minutes (15 by default) scrolled to the chosen time or the next
  one from now; ↑/↓ move through it (PageUp/PageDown by the hour), Enter
  takes what was typed or what the arrows reached, Escape closes it.
  `value` is 'HH:MM' or ''.
  Both fields read their typing on Ctrl/⌘+S before the save runs, so a
  date typed and saved at once is the date saved.
- **`Popover`** — what DateField and TimeField open, for any panel that
  opens from a control: portalled to `document.body`, fixed under its
  anchor (above when there's more room there), kept inside the
  wallpaper band, following its anchor as the page scrolls, over room
  overlays and dialogs (z-60; toasts stay above), closing on a press
  outside. It carries the anchor's surface, ink, line, focus and accent
  tokens with it, so a calendar opened on neutral glass or pinned paper
  comes up in that paper, not the theme's. Focus and keys are the
  caller's; `shape="list"` for a list of choices.
- **`FolderGroup`** — items grouped into a category that folds away (tasks,
  ideas): a header button (chevron, colour dot or `icon`, name, `count`)
  with `aria-expanded`, an `alert` after the count in the danger colour
  (Tasks: "1 overdue", so folding never hides what slipped), `actions` at
  the right outside the toggle, the
  contents indented under the name. It folds in 180ms (at once with
  reduced motion); folded contents are inert and hidden, open ones can
  overflow, so a menu in a row isn't clipped. `storageKey`
  ('tasks.folder.work') remembers open or folded on this device through
  `usePersistentToggle`; `open` + `onOpenChange` control it instead (a
  search that opens every folder). Its body is one column no wider than
  the group, so a long row truncates rather than pushing past it.
- **Folder controls** — one set for every module with folders, each
  bringing only its words, accent and service: `FolderMenu` (No folder,
  the folders, "New folder…" that turns into a name field in place, more
  actions under a line; `onPick(id, name)` — the name too, since a folder
  just made isn't in the caller's list yet), `FolderPicker` (that menu
  behind a field-shaped button; `onCreate` makes the folder),
  `FolderEditor` (name and colour in place, from the module's `colors`),
  `GroupToggle` (show a list in its folders or as one, lit in `accent`),
  `FolderMark` and `folderColor` (a folder's dot), and `menuItem` /
  `focusAnchor` for any menu's rows.
- **`TitleField`** — the title of a detail page: the display face, no
  box until hovered or focused, growing with its text so a long thought
  shows whole. `size`: `lg` (an item: an idea, a task) or `xl` (a
  poster: a goal, a quote). `align`: `left` or `center`. Enter never
  adds a line (pasted line breaks become spaces); it calls `onEnter`.
  `aria-label` is required — the title has no visible label.
- **`DetailToolbar`** — the one header row of every detail and editor
  page: `backTo` / `backLabel` (a real link with a 36px hit area),
  `actions`, `notice` (the `DraftNotice`, in flow — never absolutely
  placed over the panel below) and `primary` (Save). It lays itself out
  by its own width, so a phone and a 600px room overlay get the narrow
  arrangement, where the notice takes a line of its own. On a phone,
  secondary actions show icons only: put each label in
  `<span className="hidden sm:inline">` and give the button `aria-label`
  and `data-tip`; Save stays labelled.
- **`SectionHeader`** — a title, description and actions (see
  Typography for `level`). The actions keep the top-right corner at every
  width; the title block wraps instead.
- **`Tabs`** — a module's sections. One Tab stop, ←/→ select. A row too
  wide for its box (a phone) scrolls sideways, keeps the active tab in
  view and fades at the right while there is more — it never wraps and
  never widens the page. Where the room shows a module's full view
  (`core/runtime/fullView`, docs/MODULE_CONTRACT.md → E3), the row puts
  **Overview** first, lit while the full view is on screen, and the home
  section's tab gives way to it.
- **A full view's parts** (docs/MODULE_CONTRACT.md → E3) — a page whose
  parts scroll on their own. `useFillHeight` (`@/design/hooks`) takes the
  page down to the bottom of the view it scrolls in, never under a
  minimum. `ScrollColumn` is a list standing as a column: its header
  stays put, the list scrolls under it, open on the page (the rows are
  the list's own — never a box around them), its lower edge fading while
  there is more (`useMoreBelow`), and what it holds grows to its height,
  so two empty lists side by side end level. `TitledPanel` is a `Panel`
  with a small title row — the title, a quiet note, actions at the right
  (an `ArrowUpRight` into the section) — as the dashboard's insight panels
  are; `fill` makes its body scroll. `SummaryList` is a few things at a
  glance in a panel — folders, what is in progress — one flat row each: a
  dot (the folder's colour, an empty ring without), the name, a word of
  what it holds and an `alert` in the danger colour, the row opening it.
  The numbers and the week or chart share one band across the top: one
  `Panel` on the page's own columns (`grid-cols-subgrid`), ruled in two
  by a hairline in the gap.
- **`SegmentedControl`** — one choice of a few, all in view (a status, a
  scope). A radiogroup: one Tab stop, the arrow keys move and Enter,
  Space or a click choose — never every segment passed on the way, since
  a status change writes (`activation="auto"` for a choice that only
  changes what is shown).
  The selected segment is the `accent` mixed into the paper with an
  inset ring of it and ink text, legible in both themes. Use it instead
  of a row of hand-styled buttons. `fill` stretches it to the full width.
- **`Switch`** — an on/off setting that applies at once, in place of a
  raw checkbox. `accent` colours the on track (ink without one). Inside a
  `SettingRow as="label"` the row names it and the whole row toggles it;
  alone it needs `label`.
- **`SettingRow`** — one setting: `label` and `description` on the left,
  the control (children) on the right, right-aligned and vertically
  centred however long the description runs; the control drops under the
  text on a phone. `as="label"` (for a `Switch`) makes the whole row the
  hit area and keeps the switch beside the text on phones too; `htmlFor`
  names a field control otherwise. Put `divide-y divide-line` on the
  panel that stacks them.
- **`ColorSwatches`** — pick a colour from a palette: a radiogroup of
  round swatches, the selected one ringed in its own colour. A current
  colour outside the palette (a built-in, an old choice) is shown first,
  so the selection never disappears, and the one it opened with stays
  on offer while it is open. Arrows move, Enter, Space or a click
  choose, as in `SegmentedControl`. `nameOf` gives swatches names
  (their label and tip).
- **`LoadingState`** — the one "Loading…" line (`role="status"`,
  `ink-faint`). It appears only once loading has taken 250ms, so a local
  load never flashes it (reduced motion shows it at once). Pair it with
  `keepPrevious` on list loads so a refresh never blanks the list.
- **`EmptyState`**, **`Panel`**, **`Card`**, **`Tag`**, **`TagInput`**,
  **`ProgressBar`** / **`ProgressRing`** (their track is the line colour,
  so an empty bar still shows on a card; the ring's `center` replaces the
  percentage — '' for none — and its arc eases to a new value, at once
  with reduced motion), **`WidgetShell`** (the accent
  band is an inset shadow that follows the radius), **`ReorderGrip`**
  (a 32×24 hit area, 44px on touch, around a 16px icon).
- **`Modal`** — a dialog over everything: a warm scrim with a little
  blur, top-aligned on phones (the keyboard rises over the lower half)
  and centred from `sm`, scrolling when taller than the screen, a visible
  edge in dark, the title in the display face.
- **Confirms, notices, toasts** (`@/design/dialogs`, `@/design/toasts`):
  `confirmAction` asks before something that can't be undone —
  `tone: 'danger'` draws its button in the danger colour, for every
  delete-for-good. `showNotice` tells something that needs an OK (a
  failed import). `showToast({ message, action?: { label, run },
  duration? })` confirms something that already happened and can be
  undone — "Archived · Undo", "Completed · Undo", "Added to Tasks ·
  Open": a pill at the bottom centre, above everything (room overlays,
  clear mode, dialogs), at most three, gone after 5s and held while the
  pointer or focus is on it. Prefer a toast with Undo over a confirm for
  anything reversible.
- **Delete is its own action, never "archive first".** Every item that
  can be removed offers Delete directly — in its detail toolbar or row
  menu, an `IconButton tone="danger"` or `Button variant="danger"` — and
  it works on anything, archived or not. It asks once with
  `confirmAction({ tone: 'danger' })` naming what goes ("Delete 'Plan
  the trip'? This can't be undone."), or deletes at once and offers a
  toast whose Undo puts back the exact record (same id, fields, links
  and place in its order) — never both. Archive stays beside it as the
  gentler action ("Off the lists, never deleted"), not a step on the way.

### Also shared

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
- charts (`@/design/charts`, see "Charts" below)
- calendar cells
- dates and times (`DateField`, `TimeField` — never a native date or
  time input, as there is never a native `<select>`)
- folders of items (`FolderGroup`)
- view preferences kept per device — a folder folded, a panel
  collapsed: `usePersistentToggle(key, initial)` from `@/design/hooks`
  (localStorage, guarded; a device that can't store it starts from
  `initial`). Never data: nothing a module stores goes there.
- empty states
- tooltips: any icon-only control says what it does on hover or focus
  through `data-tip="…"` (`IconButton` does this from its label). The
  tooltip is drawn in the page (`[data-tip]` in `src/styles/index.css`),
  never with the `title` attribute — native tooltips are separate windows
  that don't surface inside the desktop wallpaper layer. A hidden tip
  takes no room (it would widen a phone page), and touch screens show
  none at all: there an icon must say enough on its own.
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
`SegmentedControl` and `ColorSwatches` are radiogroups that move the
same way (all four arrows, Home/End; `rovingNext` in `design/roving.ts`
for any new group) but choose only on Enter, Space or a click: their
choices write data, so passing over one must not pick it.

## Charts

`@/design/charts` holds the few charts the app draws — a module's
dashboard insight (docs/MODULE_CONTRACT.md, E2) is built from them, so
every panel on simple mode's dashboard reads as one system. No chart
library: small HTML and SVG pieces drawn from the tokens, readable in
light and dark, each with a text alternative and one keyboard stop.
They never animate (a dashboard that regrows on every refresh is noise);
only `ProgressRing`'s arc eases, and not with reduced motion.

### Pick the form first

- One number now → **`StatTile`**: `label` (sentence case, no colon),
  `value` (a number, shown 1,284 / 12.9K, or text already formatted:
  '7h 30m'), optional `delta` `{ value, period: 'vs last week',
  goodWhen: 'up' | 'down' | 'neither' }` — an arrow, a sign and the
  success or danger colour, never colour alone — optional `hint`, and an
  optional `trend` (a dozen values, drawn quiet with now in the accent).
  Unboxed: a few in a row inside one panel make a KPI row.
- One ratio against its whole → **`RingStat`** (`value` of `max`, with
  `label` and `hint`; a ring beside its figure), or `ProgressBar` in a
  list of them.
- A count over days or weeks → **`BarChart`**: `data` of `{ key, label,
  value, name? }`, the module's `accent`, `highlight` (today's key: a
  quiet band behind it, its value printed, its label in ink), `format`
  ('3 done'), `height`. Thin bars (24px at most), 4px rounded tops on a
  hairline baseline, a stub where a day had nothing, labels thinned to
  about seven past 14 bars, or past 7 when they are dates. `separate` for
  rates, averages and bests, whose total means nothing. `bucketDays` turns
  values by date into its bars (days, then weeks, then months) and
  `byWeekday` into Monday to Sunday.
- A report of several charts → **`Section`** (a titled panel with its
  options at the right and a note under it), **`Stats`** (a row of
  `StatTile`s), **`RangePicker`** (7d, 30d, 1y, All) and **`RankList`**
  (names in order, a bar each).
- A trend with no axes → **`Sparkline`** (`values`, `accent`, `area` for a
  10% wash; `tone="quiet"` inside a tile). Decoration unless it's given
  a `label`.
- Days of a year at a glance → **`Heatmap`**: `values` by date key, the
  accent's ramp in five steps from the empty well to the full accent (by
  night from dark to bright — its own steps, not a flip), month and
  weekday labels, a Less–More key. It shows as many weeks as fit, up to
  `weeks` (26), the latest kept: a phone never scrolls sideways.
- One whole split into parts (hours by category) → **`SegmentedBar`**:
  `segments` of `{ key, label, value, color? }` in their order. `tall`
  (28px, default) stands alone: each block prints its share where it
  fits, in white or near-black, whichever reads on that fill; the names
  are in a legend below. `thin` (8px, no text) sits beside figures that
  already give the numbers. To compare parts or rank them, use bars.

### Colour

- **One series is the module's accent.** Bars, line, ring and ramp take
  the module's `accent`; text never does — values, labels and legends
  stay in the three ink tiers, and a coloured mark beside them carries
  the identity.
- **Parts take their own colour** — a category's, an event's — and keep
  it whatever is shown beside them. Parts without one take the series
  colours `--color-chart-1…5` in that order (`SERIES`), never cycled: a
  sixth folds into "Other" (`--color-chart-other`, a warm grey). The five
  were validated with the dataviz checks for neighbours in a stack (light:
  CVD ΔE 17.1, normal vision 20.1; dark: 12.3 and 15.9; all 3:1 or more
  on the surface). They hold for bars and stacks only — where any two
  marks can sit side by side (a scatter), three at most. The module
  accents are too quiet for this (chroma under 0.10) and stay identity.
- **Status stays status.** A delta that went the wrong way is danger, one
  that went the right way success; a chart series is never drawn in them.
- **`accentFill(accent)`** (`@/design/color`) is an accent as a fill under
  surface-coloured text — the chosen day in a calendar: the accent 28%
  toward the ink, which carries the paper's text at 4.7:1 or better for
  every accent in light (better still in dark).

### Reading the values

Every mark's value is in its tip (`data-tip`, so it shows on the
wallpaper), on hover and on keyboard focus alike: a chart is one Tab
stop and the arrows walk its marks (a heatmap: ↑/↓ a day, ←/→ a week).
Screen readers get each mark as a list item named with its value, and a
summary after the chart's name ("Total 18; most 5, Thu"). Print a value
on the chart sparingly — today's, the tallest — never on every bar.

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
- paper pinned on a dark board — the cork (Goals) and plaster (Quotes)
  overlays, `data-paper` (`paper` in `overlayThemes.ts`): the panel's
  ink is light, for what sits on the board itself; a `bg-surface` card,
  field or listbox inside takes the paper's dark ink back, with its
  well, lines and canvas, and so does everything on it. Put a module's
  content on such a card, never straight on the board. By lamplight the
  accents on the paper are mixed toward its ink, so a tag on it still
  reads at 4.5:1 (the `data-paper` rules in `src/styles/index.css`)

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

- readable contrast: text 4.5:1 on its background (the three ink tiers
  are tuned for it), icons and focus rings 3:1; no alpha-faded text
- large enough tap targets: 32px or more for row actions, 44px on touch
  screens (`pointer-coarse:`) — enlarge the hit area, not the icon
- a visible keyboard focus on everything focusable (the amber ring)
- keyboard access everywhere it matters (see Keyboard above)
- reduced motion (the OS setting, or the host's `data-motion='reduced'`)
- a non-room path to every important feature
- nothing that widens a phone page: rows scroll or wrap inside
  themselves, and hidden tooltips take no room
