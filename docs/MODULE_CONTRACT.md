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

### E3. Wide Sections (optional)
A module may name the sections that make sense side by side — Tasks'
Today and Later, Calendar's Month and Upcoming — as `wideSections` on
the manifest: `navItems` paths, in the order they stand, at least two.

```ts
wideSections: ['today', 'later'], // Tasks
wideSections: ['', 'upcoming'],   // Calendar: '' is the home view (Month)
```

When the module is opened full screen in the room and the overlay is
wide enough (about 420px a column, two at least), the hub shows those
sections as columns instead of one tab at a time
(docs/NAVIGATION_MODEL.md → "A module's overlay"). The routed section is
the main column, first; the others stand beside it. Each side column is
the module's own `View` rendered at that section's path (react-router's
`<Routes location>`), so the module does nothing special: its links
still navigate the real router — an item opened from any column shows
in the main column, and the side columns keep their sections. A side
column renders the home path with `HOME_STATE`, so "Opens on" never
redirects it. Two shared pieces keep the copies quiet (`SectionColumn`,
`src/design/sectionColumn.ts`): the module's section `Tabs` read as the
column's title in a side column and mark the sections shown beside on
the main one (so a module's tab ids must be its `navItems` ids), and a
side column's `'view'` shortcuts stay unregistered — the main column
answers the keys. Registration rejects a list of fewer than two, a path
that is not a `navItems` path, or one listed twice.

Choose sections that read well about 450px wide, and lists rather than
pages that move the address from inside themselves: anything that
navigates in a side column — the next month, an item — moves the main
column. Each column is its own copy of the module's views and reads its
own data, so the hub keeps them in step: while a column stands beside
the main one, it hands every column one storage that wraps the
runtime's (`announcingStorage` in `src/core/storage/changeFeed.ts`,
through `StorageScope`), and any write that lands there is announced on
the change feed (`announceLocalDataChange`, once per 100 ms burst). So a
section's reads must follow the shared data revision
(`useRemoteChanges((state) => state.data)`, the module's own revision
hook folds it in) and re-read with `keepPrevious`, never blinking to
Loading — a task moved from Today shows up in Later beside it at once.
A read must never write on a re-read (a seed is written once, then
found), or the announcement would chase itself. The same revision makes
the lists follow another window's writes.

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
- room widget placement
- room reactivity (`roomGlow`: a live color for the module's hotspot, e.g. Habits' day color; `roomCard`: live text pinned onto the hotspot, e.g. Quotes' board quote)
- unified reports
- synced settings
- notifications later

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
