# Module Runtime Contract

This document defines the minimum contract every module must follow.

If a module does not follow this contract, it does not belong in the system.

## Goal

Modules must be able to function consistently across supported runtime modes while remaining internally independent.

## Supported Runtime Modes

### 1. Standalone Local
- module runs by itself
- local storage only
- no backend required

### 2. Connected Hub
- module runs inside the hub
- shared account and cloud storage available
- shared shell features available

A module may support one or both modes, but it must declare this explicitly.

## Core Rules

### Rule 1
A module must remain useful in standalone mode if it claims standalone support.

### Rule 2
A module must not depend on the hub for its core feature set.

### Rule 3
The hub may enhance a module, but must not redefine it.

### Rule 4
Storage must be accessed through the shared storage interface.

### Rule 5
Cross-module relationships must use the shared linking system. Deleting an item for good also removes its links: the module's service calls `removeLinksFor(storage, moduleId, ids)` (`src/core/links/linkService.ts`) after the delete — for the item itself and for every item a folder or parent delete takes with it — so no link outlives what it points at, standalone or in the hub.

### Rule 6
If a capability is unavailable in the current mode, the module must degrade gracefully.

## Required Module Surface

Every module must define the following.

### A. Metadata
Required fields:

- `id`
- `name`
- `version`
- `description`
- `icon`
- `accentColor`
- `category`
- `supportsStandalone`
- `supportsHub`

`id`, `name`, `description`, `basePath`, `accentColor`, `icon` and
`supportsStandalone` are also read by the build, from the manifest's
source and without running it: it turns every standalone module into an
installable app of its own (docs/DEVELOPING.md → "Module apps"). Write
them as plain values — a string, `true` or `false`, an icon imported from
`lucide-react`; the build names the field that is not.

### B. Entry Points
Required fields:

- `standaloneHome`
- `hubHome`
- `widgetEntry`
- `quickAdd` if supported

### C. Schema
Each module must define:

- primary entity types
- required fields
- optional fields
- validation rules
- schema version

### D. Storage Usage
Each module must use shared storage methods such as:

- `list`
- `getById`
- `create`
- `update`
- `delete`
- `archive`
- `search`
- `export`
- `import`

The module may wrap these in its own service layer, but must not bypass the storage abstraction.

### E. Widget Definition
If the module appears in room mode or dashboard mode, it must define:

- widget title
- widget type
- default size
- default room slot or position
- preview content contract
- click behavior
- quick actions if supported

A 3D room writes the widget on the module's object — or, where its
object is a thing rather than a sheet (the Ideas' box), only how many
there are: `roomCount`, a function of the module's storage that answers
a number and what to call that many (`{ count: 1, label: 'Idea' }`).

### E2. Dashboard Insight (optional)
A module may give simple mode's dashboard a stats panel of its own — its
charts and numbers, from its own data — as `insight` on the manifest:

```ts
insight: {
  title: 'Habits this month', // the panel's heading
  Component: HabitsInsight,   // renders the content; reads its data through the module's own hooks
  span: 2,                    // optional: 1 (default) or 2 columns, for a wide chart
  Stat: HabitsStat,           // optional: its one key number for the dashboard's top row (a StatTile)
}
```

`Stat` is how the dashboard's row of the day's key numbers stays the
modules' own: each module that has a number worth seeing first ('3 due
today', 'Streak 12 days') renders it as a single `StatTile`, and the hub
lays the tiles out in a row. A module without one is simply not in it.

The hub places it and draws the panel and title around it; it never
reads the module's data itself. `registry.getInsights()` lists the
modules that declare one, in registration order, and the caller leaves
out hidden modules exactly as it does for widgets. Registration rejects
an insight without a title or `Component`, or with a span other than 1
or 2. Build the content from the shared charts (`@/design/charts`,
docs/DESIGN_SYSTEM.md → "Charts"), so every module's panel reads as one
dashboard.

### E3. Full View (optional)
A module may give the room's full screen a page of its own — its own
dashboard, the way the hub's dashboard composes the modules — as
`fullView` on the manifest:

```ts
fullView: {
  Component: TasksFullView, // renders the page; reads its data through the module's own hooks
  minWidth: 1100,           // optional (px, default 1100): narrower, the module's normal view shows
}
```

When the module's overlay in the room is full screen and its body is at
least `minWidth` wide, the hub shows the full view at the module's home
instead of the home section (docs/NAVIGATION_MODEL.md → "A module's
overlay"). Going full screen opens it from any section (an open item
stays open). The module does nothing special for this — the hub provides
a `FullViewSlot` (`src/core/runtime/fullView.ts`) around its `View`, and
two shared pieces read it:

- `DefaultViewRoute` renders `fullView.Component` at the module's index
  route, whatever "Opens on" says. It renders inside the module's own
  router and layout, so the capture bar and section tabs stay above it,
  its links and hooks work as in any view, and the layout's outlet
  context (a capture's `capturedAt`) reaches it.
- The module's section `Tabs` put **Overview** first, lit while the full
  view is on screen; the tab of the home section (the `navItems` entry
  whose path is `''`) gives way to it, since the full view stands in for
  it — so a module's tab ids must be its `navItems` ids. Every other
  section and every item shows as it does anywhere, and going back to the
  home returns to the full view.

Registration rejects a full view without a `Component`, or with a
`minWidth` that is not a positive number. Narrower than `minWidth`, in
the panel, in simple mode and standalone, nothing changes.

**What a full view is.** The module's existing sections and its insight,
composed into one page that fills the screen — not new screens, and no
copied logic: a section view takes a `column` prop that titles it and
lets its list scroll on its own (Tasks' Today and Later, Ideas' Inbox and
Starred), and the insight splits into its numbers and its chart, which it
composes itself. One primary list large, the secondary ones beside it,
the numbers where they help; nothing shown twice; everything as
interactive as on its own tab. The page lays itself out on a 12-column
grid: a band across the top (one `Panel` on the page's own columns —
`grid-cols-subgrid` — numbers over the primary list, a chart or the week
over the rest), then the primary list, the secondary list and a rail of
small panels. Shared pieces (`@/design`) for it: `useFillHeight` (the
page fills the overlay down to its bottom, and scrolls as a whole only
under a minimum), `ScrollColumn` (a list as a column: its header stays,
the list scrolls, its lower edge fading while there is more),
`TitledPanel` (a panel with a small title row; `fill` makes its body
scroll), `SummaryList` (a few things at a glance — folders, what is in
progress — one quiet row each) and `useMoreBelow`.

**Keeping the parts in step.** Each part reads its own data, so while the
full view is on screen the hub hands the module a storage that wraps the
runtime's (`announcingStorage` in `src/core/storage/changeFeed.ts`,
through `StorageScope`), and any write that lands there is announced on
the change feed (`announceLocalDataChange`, once per 100 ms burst). So a
part's reads must follow the shared data revision
(`useRemoteChanges((state) => state.data)`; the module's own revision hook
folds it in) and re-read with `keepPrevious`, never blinking to Loading —
a task ticked on Today leaves the numbers, the chart and the folders'
counts at once. A read must never write on a re-read (a seed is written
once, then found), or the announcement would chase itself. The same
revision makes the lists follow another window's writes.

### E4. Reminders (optional)
A module may have something to remind about — what is due today, an
event about to start, habits still open — and says so as
`capabilities.reminders` on the manifest:

```ts
reminders: {
  kinds: [{ id: 'due', label: 'Tasks to do today and overdue, in the morning' }],
  plan: (storage, days) => Promise<ModuleReminder[]>,
}
```

`kinds` is everything it can remind about: each gets a switch under
Settings → Reminders, drawn from the manifest and kept by
`<module id>.<kind id>`. `plan` answers, from the module's own data and
through its own service, what there is to say on each of `days` (local
`YYYY-MM-DD`, today first) — of every kind; the feature leaves out the
ones switched off. It is asked again whenever the data changes, so it
must only read. Each answer is one of three shapes, by when it is said:

```ts
{ kind, when: 'morning', day, text }                 // a line of that day's one morning notification
{ kind, when: 'evening', day, text, path? }          // a notification of the module's own that evening
{ kind, when: 'time', day, time, id, title, text, path? } // ahead of a time of that day ('HH:MM'): an event's start
```

That is all a module decides: what is worth saying, in its own words
(Tasks: `3 tasks to do today, 1 overdue`). **When** it is raised — the
morning's and the evening's hour, how long ahead of a time — whether at
all, and by whom is the hub's and the user's: `src/features/reminders`
asks every module the registry lists (`registry.getReminders()`; hidden
modules are left out, as for widgets), gives each answer its moment, and
has it raised by the desktop app, or by the page itself where there is
none (docs/COMPANION.md → "Reminders"). `path` is where a click goes,
relative to the module root (`event/<id>`); without one, the module's
home. A morning line has none: the notification is the whole day's and
opens the dashboard.

Say a time as a clock time (`3:00 PM – 4:00 PM`), never as a distance
(`in 15 minutes`): a notification may be shown late, and must still be
true. Say nothing rather than nothing useful — a day with no tasks has
no line. Only answer for a day what will still be true on it: Habits
answers for today alone, since tomorrow's habits are all open until
tomorrow. Registration rejects reminders without a `plan`, without
kinds, or with a kind whose id is not `[a-z][a-z0-9-]*`, is there twice,
or has no label.

### F. Search Definition
If searchable, the module must declare:

- searchable fields
- result title format
- result subtitle format
- click destination

### G. Settings Definition
Each module must define:

- default settings
- module-specific settings schema
- local-only settings
- synced settings if hub mode supports them

### H. Export and Import
If the module supports standalone mode, it must support:

- module data export
- module data import
- schema validation on import
- duplicate handling or import strategy

## Optional Capabilities

A module may additionally support:

- cross-module links
- global search participation
- shared dashboard summaries (`insight`, see E2)
- room widget placement (a 3D room writes the module's `widget` on its object's face — docs/NAVIGATION_MODEL.md → "Setting up the room" — so a widget must read on plain paper as well as on a card: ink and line tokens, no background of its own)
- room reactivity (`roomGlow`: a live color for the module's hotspot, e.g. Habits' day color; `roomCard`: a line of live text — pinned onto the hotspot once, now what the 3D room's monitor says for the module, e.g. Tasks' "5 to do today")
- unified reports
- synced settings
- reminders (`capabilities.reminders`, see E4)

These capabilities must be declared explicitly.

## Keyboard

A module registers its own keys, inside its own components, with the
shared hooks from `@/design/keyboard` — scope `'view'`, so they win over
the hub's while the view is mounted and vanish with it. The hub never
learns them; the help sheet (`?`) lists them because they are registered.
They work the same in every shell, standalone included.

The conventions:

- `n` focuses the view's capture field (`useShortcut('n', focus, { label:
  'New task', scope: 'view' })`). A view with no capture field registers
  nothing, and the hub's Quick add answers.
- `/` focuses the module's own search, on the view that has one.
- A detail view keeps its unsaved edits as a draft (`useDraftedForm` in
  `core/drafts`), goes back to its list on Escape and saves on Ctrl/⌘+S
  (and Ctrl/⌘+Enter) through `useUnsavedEscape({ kept: true, … })`;
  place its `DraftNotice` near the Save button. Capture fields keep their
  text with `useDraftState`.
- Modules never bind digits, `,`, `?`, `m` or any other modifier-free
  global key, nor `Ctrl+K` — those are the hub's (docs/NAVIGATION_MODEL.md).

## Storage Rule

UI code must never directly call backend APIs or storage primitives.

Required flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

## Cross-Module Rule

A module must not directly import another module's service layer or internal state logic.

Allowed:

- shared types
- shared link APIs
- shared design components
- shared core services

Not allowed:

- direct business-logic imports from another module
- UI coupling that assumes another module always exists
- hidden runtime dependencies

## Completion Checklist for a Module

Before a module is considered ready, confirm:

- metadata is defined
- manifest exists
- schema is documented
- storage usage follows the interface
- standalone entry works if supported
- hub entry works if supported
- widget works if supported
- settings exist
- export/import works if standalone is supported
- UI follows shared design system
- capture field, search and detail views answer the keyboard conventions
- runtime degradation is graceful
