# Navigation Model

## Goal

Provide one consistent navigation system across:

- room mode
- simple mode
- standalone module mode

without making the product feel like three unrelated apps.

## Core Principle

Same modules, same actions, different shells.

The shell changes how users enter and move around. It does not change the module's core structure.

## Shells

### 1. Hub Room Shell
Purpose:

- immersive dashboard
- live previews
- one-click entry into modules

### 2. Hub Simple Shell
Purpose:

- fastest working view
- standard productivity navigation
- best default for mobile

### 3. Standalone Module Shell
Purpose:

- focused single-module use
- no hub dependency
- direct access to module workflows

## Default Behavior

### Hub on Desktop
Default to room mode.

### Hub on Mobile
Default to simple mode.

### Standalone Modules
Open directly to the module's primary home view.

## Top-Level Navigation in Hub Mode

The hub should provide access to:

- Room
- Simple
- Search
- Settings
- Module switcher

## Room Mode Rules

### Rule 1
The room is a dashboard first and a scene second.

### Rule 2
Every major room object maps to one module.

### Rule 3
Primary click opens the module immediately.

### Rule 4
No camera travel is required for basic navigation.

### Rule 5
Global controls like search and settings remain clearly accessible.

### Setting up the room
A room no one has set up opens clear, on the glass dock (below). The
**Study Loft** preset — one room drawn at three hours (day, dusk,
night), its hotspots already mapped — is the room editor's first
dropdown away: *Illustrated room*.

- The **pencil** (top-right, among the room's controls) opens the
  editor: pick a preset, or **Upload** your own wallpaper image, then
  drag directly on the image to draw hotspot regions. Click one to
  choose what it opens (a module or the widget dashboard); drag to move,
  corner handle to resize. A hotspot can follow its object's own
  outline: point at an edge of the selected one and click the **+** that
  shows to add a point (or drag it), drag the points, and remove one
  with Delete or a double-click; *Free shape* and *Rectangle* in its
  chips switch between the two (the keys are under "Room editor",
  below). **Save room** persists everything.
- **Set time of day** (the editor's toolbar): *Follows the clock* — the
  default: day, dusk and night art in turn, by the hour — or one hour
  kept whatever the time: *Day*, *Dusk* or *Night*. While it follows the
  clock, *Preview* shows any hour in the editor and changes nothing.
- **Your own wallpaper at each hour**: with your own picture or video
  up, the toolbar's *Times of day* row has a slot for day, dusk and
  night, each with a thumbnail, **Upload** (or **Replace**) and a remove
  button; a slot can hold a picture or a video. An empty slot shows the
  main picture (tinted at dusk and night). Several files chosen at once
  with **Upload** are sorted by their names (day, morning, noon · dusk,
  sunset, evening · night; names that say none fill the empty hours in
  their names' order — "room 1", "room 2", "room 3"): the day one
  becomes the main picture, and the set replaces the slots. One file on
  its own (uploaded, pasted or picked as *Custom*) is a new room: it
  replaces the main picture and empties the slots. Each file is read as
  the room will show it — one the browser can't show (a HEIC phone
  photo) is refused, and an hour's version of another shape than the
  main picture is kept but said to be stretched (hotspots may miss their
  objects at that hour). A room's pictures and videos together can weigh
  about 100 MB: they live in its settings record (as data URLs), so they
  survive restarts without touching your files.
- The **eye** toggles the always-on outlines — one quiet line round each
  object, its module's colour only while it is pointed at; without them,
  hotspots only reveal themselves on hover.

### Clear mode
A new install starts clear, on the dock (`firstRoomConfig` in
src/features/room/presets.ts). An existing one keeps its room on upgrade:
a room saved before keeps whatever it had, and one never saved stays the
illustrated room (the `keepIllustratedRoom` boot migration in
src/core/storage/migrations.ts, which the room's first read waits for).
The room can step aside for the desktop's own wallpaper: Settings →
Room → Background → **Clear** (or the room editor's first dropdown). No artwork,
hotspots, day phases or weather — the user's picture (Windows
Spotlight, a slideshow, a photo) shows behind the modules, which float
on glass in one of three layouts:

- **Glass tiles** — a small tile per module, starting where its hotspot
  sits on the illustrated room at this screen size; drag them anywhere
  in the room editor (arrow keys nudge a focused tile, Shift for bigger
  steps; *Reset tiles* puts them back).
- **Dock** — one bar of modules along the chosen edge (left by default;
  right, top or bottom), the room's controls at its far end. Short of
  room along its edge (a laptop at 150%, a small window) it folds to its
  icons — each still named by its tooltip and accessible name — so seven
  modules and the controls stay on screen down to a window about 530px
  tall. **Auto-hide** (Settings → Room → Dock, or the editor's toolbar)
  slides it out past its edge like an auto-hiding taskbar: the pointer
  reaching that edge of the screen (an 8px strip — bare desktop to the
  desktop app, so a click there is still the desktop's) or Tab reaching
  its buttons brings it back, and it goes again 0.7s after the pointer
  and focus have left. On the desktop app's wallpaper the strip starts at
  the screen's real edge, not the room's: where a bar reserves a band on
  that edge (the room is inset by it) the strip spans the band too. And
  where another app's bar is actually drawn on that edge — PowerToys'
  dock, the taskbar — the pointer pushed against it is over that bar,
  where the page never sees it; the desktop app notices and tells the
  page (the `myroom-edge` event, `src/core/desktop/screenEdge.ts`;
  docs/COMPANION.md → "Wallpaper mode"), and the dock comes out all the
  same, going again 0.7s later unless the pointer comes onto it.
- **Widget cards** — each module's live widget on a glass card, stacked
  down the chosen side (left or right) and wrapping inward when the
  screen runs out, or **Free**: each card wherever it was dragged. In the
  room editor the cards never open; down a side the whole card is the
  handle and dragging it puts the cards in a new order (arrow keys move
  a focused card one place); in Free a card drags anywhere, kept whole
  on screen and clear of the taskbar and app bars (arrow keys nudge,
  Shift for bigger steps), and every card shows a dashed edge and a move
  grip. Free cards never cover each other: one that would land on a card
  before it (a calendar that gained events, a smaller screen) starts just
  below that card instead — on screen only, its dragged place is kept.
  Switching to Free moves nothing: a card never
  dragged stays where it was stacked, and the first drag pins every card
  where it sits so none slides into the gap. *Reset cards* puts them
  back in module order (in Free, back in the stack). A module shown
  later, or new, joins at the end of a stored order.
- **Cards per screen** — on the desktop app's wallpaper, where each
  monitor's page knows which monitor it is (docs/COMPANION.md), the room
  editor shows a *This screen — Monitor 2 · 2560×1440* row: **The same
  cards on every screen** (the default — every monitor a copy) or **Its
  own cards**, where this screen keeps its own side, order, free places
  and which cards show here (chips, one per card). A screen with nothing
  of its own yet starts as a copy of the shared cards; switching back to
  the same cards keeps each screen's own for next time. A browser tab,
  the new tab and the app's window don't know their monitor: they
  have only the shared cards, and the row isn't there. Tiles and the
  dock are the same on every screen.

Every shown module gets a tile, dock button or card — registry-driven,
so a module no hotspot maps (Schedule, Calendar) still appears. A
module lit for today (Habits, Calendar, Schedule — the hotspot glow of
the illustrated room) shows a dot on its tile or dock button and says
why in its tooltip and accessible name (*Calendar — something on today*).
Tooltips name what a tile, dock button or room control does, never its
key — the keys are listed under Settings → Keyboard shortcuts and the `?`
sheet, and assistive tech hears them through `aria-keyshortcuts`. Tiles
and the dock follow the order the digits open them (`1`–`9`; the clock, or
*Dashboard* with the clock off, is `0` and opens the dashboard like the
monitor does); reordered cards don't renumber the digits, which stay in
module order — the same in every layout, in simple mode and on every
screen: two screens' cards may be in different orders, but `3` opens the
same module on both. *Module order* is the user's: **Settings → Modules**
has a grip on every module (drag it, or focus it and use the arrow keys),
and the dock, the tiles' digits, the cards' default order, simple mode's
sidebar and rail, Home's widgets and insights and `1`–`9` all follow it
at once — through one hook, `useShownModules` (`AppSettings.moduleOrder`,
`inModuleOrder` in `src/core/settings/moduleVisibility.ts`). Until the
user moves one it is registry order; a module added later joins at the
end. Everything
else is the room's: the same overlays growing out of what was clicked
(on glass, the material of the dock and cards, where the illustrated
room opens each module onto its object's — cork, ruled paper, plaster),
the same keys, the same global controls. Switching back restores the
illustrated room exactly; its artwork and hotspots are kept. What is
behind the modules depends on the surface (docs/COMPANION.md → "The
desktop picture"): the desktop app's wallpaper layer lets Windows draw
the real desktop; other surfaces on the same PC borrow the picture from
the companion; anything else shows a quiet gradient.

### Wallpaper margins

On the desktop app's wallpaper every shell sits inside a frame
(`src/core/runtime/WallpaperFrame.tsx`): the bands the taskbar and app
bars reserve, which the desktop app reports, plus **Settings → App →
Wallpaper margins** — pixels per edge for whatever else covers it: a
floating dock, an info strip, PowerToys' dock when it reserves no space.

Margins belong to a screen, not to the room: the room is shared by every
screen of every PC that shows it (a laptop following a PC's room
included), and what covers one screen's edges says nothing about
another's. Opened from a screen's wallpaper, the row edits *this
screen's* margins (it names the screen) — kept under the monitor key the
desktop app tells the page (`AppSettings.screenMargins`) and applied the
moment a field changes. A screen without margins of its own uses the
shared ones (`AppSettings.wallpaperMargins`, all a screen had before
0.1.17), which are what the row edits anywhere else — the app's window,
a browser tab — where there is no screen to name. A number field
selects what it holds when it takes the focus, so typing replaces the 0.

**Auto-detect** (on the wallpaper only — elsewhere the button is off and
its tip says why) asks the desktop app what covers this screen's edges
beyond the bars it already reports: visible windows hugging an edge,
thinner than a third of the screen, neither maximized nor the app's own
(`desktop/src-tauri/src/edges.rs`). What it finds fills the margins;
when it finds nothing it says so — the taskbar is handled already.

### The dashboard
The monitor (or, on a clear room, the dock's *Open the dashboard*, the
clock's tile or card) and key `0` open the dashboard over the wallpaper:
the same dashboard as simple mode's Home (below, and
src/features/dashboard) — the greeting and the date, search with
**Quick add** beside it, the key numbers, the insights and the widgets
at a glance. Its panel is wider than a module's (1000px, half the screen
past 2000px), so the key numbers keep to one row and the insights stand
beside a rail of widgets; it lays itself out by its own width, as Home
does, and its full screen takes Home's wider column. It opens on the
monitor's screen on the illustrated room and on glass on a clear one. A
key number, an insight or a widget opens its module's overlay, growing
out of what was clicked; a module switched off is left out of all of
it.

### A module's overlay
A hotspot, tile, dock button or card opens its module in a panel at the
right (600px, a third of a screen past about 1760px), growing out of
what was clicked. **Full screen** (the panel's expand button) is for a
longer session: the module reads as in simple mode, one centered
column — or, where the module names sections that make sense together
(its manifest's `wideSections`, docs/MODULE_CONTRACT.md → E3) and the
screen is wide enough (about 420px a column, two at least), those
sections side by side: Tasks' Today | Later, Calendar's Month |
Upcoming, Ideas' Inbox | Starred, Habits' Today | Calendar, Goals'
Active | Completed, Schedule's Day | Week, Quotes' Library | Favorites.
The section the address names is the main column, first, with the
module's tabs; each column beside it is titled with its section, and
the main tabs mark the sections shown beside. Picking a tab moves the
main column there and the rest stand beside it (Later | Today). Links
in any column move the main one — a task opened from Later shows in the
main column while Later stays beside it — and the columns beside keep
their sections while the main one shows something else. Each column
scrolls on its own; Tab goes through them in order, and the view's keys
(`N`, `/`) answer for the main column. A narrower screen, or a module
without them, shows one section at a time as before. The columns keep
in step: a change made in one — a task moved from Today, an idea
starred in Inbox, one ticked done beside — shows in the others at once,
in place (each column's writes are announced on the change feed while
columns stand side by side; docs/MODULE_CONTRACT.md → E3).

## Suggested Room Objects

- file cabinet -> Ideas
- notebook or planner -> Tasks
- tracker wall or calendar -> Habits
- goals poster -> Goals
- quote board -> Quotes
- monitor -> the dashboard (simple mode's Home, over the wallpaper)

## Simple Mode Structure

### Desktop

- a left sidebar: the wordmark; **Search** (`Ctrl K` — goes Home and
  focuses its search) and **Quick add** (`N`), styled like the links;
  Home and the modules (their number keys aren't printed — Settings →
  Keyboard shortcuts lists every key); Room and Settings at its foot
- one page column for Home, a module or Settings
- a module's lists sit under its name (no tagline — the sidebar already
  says where you are), its sections as tabs; a detail or editor page (an
  idea, a new event) has no page title — its own toolbar (back to the
  list, its actions) is the header there
- a wrong address stays in the shell, with *Back to Home*

### Mobile

- a top rail that scrolls sideways: no wordmark, the current page
  scrolled into view on every route, a fade at the right edge while there
  is more; no room (it is desktop-only)
- full-width content
- a round **Quick add** button floating bottom right; search is on Home

### Home

A dashboard, in a wider column than the other pages (up to 80rem) —
the one the room opens over its wallpaper too (src/features/dashboard;
Room Mode Rules → "The dashboard"):

- a greeting for the time of day with the date beneath it, and search
  across every module beside them (under them on a narrow page); its
  results drop over the page instead of pushing it down, and go away
  when the search loses focus
- the key numbers: one row, in one panel, of each shown module's
  `insight.Stat` (docs/MODULE_CONTRACT.md → E2) — a tile opens its
  module; the row wraps into even columns and is left out when no
  module has one
- **Insights** — each shown module's `insight` panel (its own charts,
  under the module's icon and the insight's title, with a way into the
  module), one column and then two; a wide one (span 2) takes its row,
  the narrow ones pair up around it, and an odd one out takes its row
  whole, so the grid never ends on a hole
- **At a glance** — each shown module's widget, its live preview, one
  click into it

From a 56rem page the insights lead: the widgets stand in a 20rem rail
at their right when the insights run about as long as it (a row of
insights for every two widgets), and otherwise spread out under them.
Narrower — a tablet, a phone (one column there) — the widgets come
first and the insights after them. The order on screen is the order
read and tabbed through. A module switched off is left out of all three;
with every one off, the dashboard says so and points to Settings. The hub only
lays these out: every number and chart is the module's own.

## Standalone Module Structure

A standalone module has:

- its name and icon as the title (its tagline from `sm` up)
- Export / Import (icon-only on a phone, their names kept as label and
  tip) and the module's settings
- the module's own navigation, search and capture
- the family name *MyRoom* quietly at the end of the page, scrolling away
  with it — never a permanent bar

## Module-Level Navigation Patterns

### Ideas
- Inbox
- All Ideas
- Collections
- Favorites
- Archived
- Completed

### Habits
- Today
- Calendar
- Habits
- Trends
- Notes

### Tasks
- Today
- Later
- Projects
- All
- Done (Archived reached from it)

### Goals
- Active Goals
- Roadmaps
- Completed
- Archived

### Quotes
- Library
- Themes
- Favorites
- Random
- Archived

### Calendar
- Month (a day opens under the grid)
- Upcoming
- Countdowns
- Archived

## Global Search Model

### In Hub Mode
Home (simple) and the dashboard overlay (room) search every shown module
at once, results flat with module badges. The last results stay up while
the next load, so the list never blinks, and nothing found offers the
text to Quick add. On both the field and its results are one combobox:
↑/↓ highlight a result (the first is highlighted as you type), Enter
opens it, Escape clears the query; the results float over the dashboard
while the search has focus. Each module keeps its own search for its own
lists.

### In Standalone Mode
Search remains module-scoped.

## Quick Add Model

Support two levels:

### Global Quick Add
Only in hub mode: one line into any module that declares the capability.
It opens on the module of the page it opens over (N on Tasks adds a
task), elsewhere on the one picked last; the chosen module's chip is drawn
in its accent. `Alt+1`–`9` picks a module while typing (not on a Mac,
where Option with a digit types a symbol). After adding, a toast says
*Added to Tasks · Open*.

### Module Quick Add
Inside each module and optionally on room objects.

## Keyboard

The same keys in every shell; a shell only adds what belongs to it.
`?` shows every key that works where you are — read from what is
registered at that moment. Settings → *Keyboard shortcuts* opens the
same sheet by mouse.

### Global keys (room and simple mode)

| Key | Does |
| --- | --- |
| `Ctrl+K` or `/` | Search everything: the dashboard overlay's search (room) or Home's (simple), focused. `Ctrl+K` works from inside a field too. |
| `N` | Quick add |
| `1`–`9` | Open the first nine modules, in the order the shell shows them |
| `0` | The dashboard (room) or Home (simple) |
| `,` | Settings |
| `M` | Switch to simple mode / to the room (simple mode offers it where it offers the room) |
| `?` | Keyboard shortcuts |

Standalone mode has no hub to search, add to or go to: only `?`, `,`
(the module's own settings) and the module's keys.

### Module keys (every shell, standalone included)

| Key | Does |
| --- | --- |
| `N` | Focus the module's capture field: New idea, New task, New goal, New quote, New event — New habit on Habits → Habits. Where a view has no capture field, the hub's Quick add answers instead. |
| `/` | Focus the module's own search: Ideas → All Ideas, Tasks → All, Quotes → Library. Elsewhere `/` is the global search. |
| `Esc` | In a detail view (an idea, task, goal, quote, calendar event, or a past day in Habits), back to the list, the way its back link goes |
| `Ctrl+S`, `Ctrl+Enter` | Save a detail view (Habits: the day's note), from inside a field too |
| `←` `→` | Move between a module's tabs while one has focus (`Home`/`End` jump to the ends) |
| `↑` `↓` | On a focused drag grip — a list in your own order: habits, goals, a goal's steps in its editor, tasks in *My order* — move that item one place |

A module view's keys win over the global ones, so `N` in Tasks focuses
Tasks' own field, not Quick add. Modules never bind digits, `,`, `?`,
`M` or `Ctrl+K` — those belong to the hub.

### Escape

One step back per press — the first that applies:

1. an open dialog (Quick add, the shortcut sheet, standalone settings) closes
2. the room editor cancels
3. a focused field is left — one with text (or in a form that holds
   text) keeps it and stops there; an empty one lets the press go on
4. a detail view goes back to its list
5. the shell: a room overlay closes; simple mode goes Home
6. otherwise whatever has focus is let go.

Leaving never loses typing: detail views, a day's note and every
capture field keep what was typed as a draft and bring it back next time
(a detail view says *Draft restored* and offers Discard). So Escape just
leaves them. The room editor is the exception — its unsaved changes take
one more press: the first Escape only says *Unsaved changes — Esc again
to discard, Ctrl+S to save* for three seconds, and the global keys that
leave the view (Ctrl+K and /, the digits, `,`, `M`) wait the same way.

### Room editor

`Esc` cancels (with the unsaved guard), `Ctrl+S` or `Ctrl+Enter` saves
the room. The global keys are off while editing; `?` still works. On
the illustrated room a hotspot takes focus (Tab, or a click selects it
and shows its chips — what it opens, its shape, delete): the arrow keys
move it (Shift for bigger steps) and `Alt` with the arrows resizes it.
A hotspot can be any shape of three or more points: pointing at an edge
of the selected one shows a **+** in its middle — click it for a new
point there, or drag it to place one; points drag, and a point goes
with `Delete`, `Backspace` or a double-click (never below three); *Free
shape* in the chips turns a rectangle's corners into points,
*Rectangle* takes a shape back to its bounding box. From a focused
hotspot, Tab goes on round its points and the **+** on each edge: the
arrows nudge a point (Shift for bigger steps), `Delete` removes it, and
`Enter` on a **+** adds one and moves to it. In clear
mode the arrow keys move a focused tile or free card (Shift for bigger
steps); down a side they move a focused card one place.

### On the desktop wallpaper

The desktop app forwards keys to the room after a click on it; they stay
the room's until a click lands anywhere else (an icon, the taskbar,
another window). A right-click on one of the room's text fields opens
its menu — spelling suggestions for a misspelt word, *Add to
dictionary*, undo, cut, copy, paste — drawn in the page; arrows, Enter
and Escape work in it; a right-click anywhere else opens the desktop's
own menu. With the desktop icons shown, a click on an icon or where the
room has nothing is the desktop's (the keyboard goes to Explorer). The
shortcut sheet also opens by mouse: Settings → *Keyboard shortcuts* →
**Show**.

## Mobile Rule

Do not simply shrink the desktop room.

Mobile room mode should:

- use larger tap targets
- show fewer objects at once if needed
- preserve quick access to simple mode

## Transition Rules

Preferred:

- subtle fades
- panel slides
- small scale changes
- soft hover responses

Avoid:

- long zooms
- cinematic delays
- motion-heavy navigation for common actions
