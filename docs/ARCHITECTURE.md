# Architecture Overview

## Purpose

This project is a modular self-management platform built around a shared foundation and a set of deep, independently usable modules.

The architecture supports:

- standalone module use with local storage
- a connected hub with shared cloud data
- consistent UI across room mode, simple mode, and standalone mode
- future extensibility toward user-created modules

## Product Shape

The system has three shells:

### 1. Room Mode
A themed spatial dashboard that acts as a visual entry point into modules.

### 2. Simple Mode
A standard productivity UI focused on speed, clarity, and power use.

### 3. Standalone Module Mode
A focused shell for running one module independently.

These shells wrap the same underlying modules.

## Core Principle

Same modules, same data shape, same actions, different shells.

The shell changes presentation and navigation. It does not redefine the module.

## Runtime Modes

### `standalone-local`
- one module only
- local storage
- no backend required

### `hub-local-dev`
- hub shell
- local or mocked storage
- useful during development before backend is ready

### `hub-connected`
- hub shell
- real backend
- shared cloud data
- cross-module features enabled

## Architectural Layers

### Shell Layer
Responsible for:

- room mode
- simple mode
- standalone wrappers
- top-level navigation
- shell-specific layout

### Module Layer
Responsible for:

- module business logic
- module views
- module widgets
- module settings
- module-specific schemas and services

### Core Platform Layer
Responsible for:

- runtime detection
- storage interfaces
- auth
- module registry
- linking system
- search framework
- settings framework
- shared types and utilities

### Design System Layer
Responsible for:

- design tokens
- shared UI components
- layout patterns
- motion rules
- icons and visual consistency
- the keyboard: one keydown dispatcher and the hooks that register
  shortcuts and Escape steps (`src/design/keyboard`, below)

### Adapter Layer
Responsible for:

- local IndexedDB storage adapter
- companion adapter — the local file-backed HTTP record store
  (`src/adapters/companion/`, server in `companion/server.mjs`, mirrored
  in Rust by the desktop app; docs/COMPANION.md), which is also how
  other devices share one dataset over the Wi-Fi behind a sync password
- cloud API adapter (mock only in V1)
- future hybrid sync adapter

## Separation Rules

### Rule 1
Modules own business logic.

### Rule 2
The hub owns shell behavior, not module business logic.

### Rule 3
Modules must not directly depend on each other's internals.

### Rule 4
Cross-module relationships go through the shared linking system.

### Rule 5
Storage access always goes through the storage interface.

## Top-Level Directory Model

```text
/src/app
/src/core
/src/design
/src/modules
/src/features
/src/adapters
/src/state
/docs
/tasks
```

## Key Folders

### `/src/app`
Shells and shell routing.

Contains:

- hub
- standalone
- shell layouts
- shell routes

### `/src/core`
Shared platform logic.

Contains:

- auth
- storage interfaces
- module registry
- links
- search
- settings
- runtime handling
- shared types

### `/src/design`
Shared design system.

Contains:

- tokens
- components
- layout patterns
- icons
- motion
- keyboard

#### `/src/design/keyboard`
The keyboard layer, shared by every shell and module. Pure combo
parsing and matching (`keymap.ts`, on `event.key` only — the desktop
wallpaper forwards keys without `event.code`), platform wording
(`platform.ts`: Ctrl vs ⌘), and the registry (`shortcuts.ts`): each
shell mounts the one window listener through `RuntimeProvider`
(`useKeyboardDispatcher`); components register what they answer to while
mounted — `useShortcut` / `useShortcuts` (scope `'view'` for a module's
own keys beats `'shell'` for the hub's), `useEscapeLayer` (a rung on the
Escape ladder: dialog → editor → a focused field → view → shell), and
`useUnsavedEscape` (Escape leaves — warning once over unsaved work that
is not kept as a draft; Ctrl/⌘+S saves). The help sheet
(`src/features/keyboard`) lists whatever is registered right now, so it
can't go stale. The rules live at the top of `shortcuts.ts`; the keys
themselves in NAVIGATION_MODEL.md.

**Drafts** (`src/core/drafts`): whatever was typed into an editor and not
saved yet is kept per editor — `useDraftState` for forms that create
something (a quick add, a new goal), `useDraftedForm` for a record's
detail view (it restores the edits next time, laid over the record as it
is then: fields typed into keep what was typed, the rest follow the
record). Drafts are device-local UI state, like the theme hint: they live
in the origin's localStorage (memory where that is blocked), never in the
synced data, and are forgotten after a month. Leaving mid-edit therefore
loses nothing, which is why those editors pass `kept` to
`useUnsavedEscape` and show a `DraftNotice` (with Discard) instead of the
discard warning.

**The desktop app's text-field menu** (`src/core/desktop/HostContextMenu.tsx`,
mounted by `RuntimeProvider`): on the desktop wallpaper the app takes a
right-click on a text field and hands the page that field's menu —
Windows' spelling suggestions, then WebView2's editing items — to draw,
since the browser's own menu cannot work over the desktop. The page
answers through the `myroomHost` DevTools binding. Elsewhere nothing
calls it and the browser's menu shows. Elements that are the room's bare
background carry `data-desktop` (the app reads it to give such presses
to the desktop when its icons are shown).

**Widgets** load through `useWidgetValue` (`src/core/hooks`): a host that
wants fresh numbers changes the value of its `WidgetRefreshProvider` and
every widget under it reloads in place — never remounted, so nothing
flashes back to a loading state (clear mode's widget cards refresh on
every return from an overlay).

### `/src/modules`
All real product modules.

Each module should be self-contained but follow the same internal structure.

### `/src/features`
Cross-module product features that are not standalone modules.

Examples:

- dashboard
- global search
- quick add
- export/import
- keyboard (the hub's global keys and the shortcut sheet)
- room (everything room mode draws inside `RoomShell`)

#### `/src/features/room`
The room's presentation, shell-side only — it never reaches into a
module (tiles, dock buttons and cards come from the registry and each
manifest's `widget`). `roomConfig.ts` is the room's config (the
`core.settings` record with scope `room`, shared by every surface that
shares storage) and `roomConfigStore.ts` the store every writer in the
window goes through — Settings → Room, the editor, the hints toggle —
so the room behind an overlay follows at once; other windows reload it
on the change feed. The illustrated room: `useRoomStage` (the
cover-fit stage hotspots are placed on), `RoomStageEditor` (drawing
hotspots), weather, day phases, overlays. `RoomEditor` is the editor's
frame and toolbar for both looks, `RoomControls` the global controls,
`RoomStyleFields` the background/layout/side choices shared by Settings
and the editor. `clear/` is clear mode: `clearLayout.ts` (pure:
settings repair, tile geometry, the widget cards' order, free places and
per-screen resolution, unit-tested), `useClearBackdrop` (what
is behind the modules on this surface — see-through, the desktop
picture from the companion via `core/storage/desktopPicture.ts`, or a
quiet gradient — marked on `<html data-backdrop>`), `ClearBackdrop`,
and one component per layout (`ClearTiles`, `ClearDock`, `ClearCards`)
plus `ClearRoom` and `ClearEditorSurface` choosing between them.

### `/src/adapters`
Concrete storage implementations.

Examples:

- local
- cloud
- hybrid-later

## Module Independence

A module should be buildable, testable, and navigable as its own unit.

A module must define:

- metadata
- views
- widget
- settings
- schema
- service layer
- storage usage through the shared interface

## Shared Linking Model

Modules remain separate, but items can connect.

Examples:

- idea -> goal
- idea -> task
- habit -> goal
- goal -> quote

All such relationships are stored through the shared link system.

## Storage Model

UI code must never talk directly to IndexedDB or backend APIs.

Use this flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

This is what preserves compatibility between standalone and hub-connected modes.

Several surfaces share one dataset at once — the desktop window, the
wallpaper and the new tab are separate JS realms on one companion data
file, and each module surface makes its own service. So any write that
happens on its own at boot or first load (seeded defaults, lazily
created records, migration flags) must converge when it runs twice
concurrently: a record with a natural key is created under a fixed id
(`create(input, { id })` rewrites that one record instead of adding a
second — seeded categories, ideal templates, one settings record per
scope), and boot migrations run single-flight per storage and are each
safe to re-run (`src/core/storage/migrations.ts`). A per-instance "already
seeded" flag never protects against another surface.

A change that reads, decides and writes several records — renumbering a
list after a drag, settling a goal's roadmap — runs in turn with others
on the same key within a window (`inTurn` in
`src/core/storage/writeQueue.ts`, shared by every service instance on
that storage), so two quick ones never decide from each other's half
writes. Between realms the last writer wins, so such a change must only
ever move records, never add or drop one.

## Future Direction

The architecture should remain compatible with a later module-builder product.

That means:

- modules should register through manifests
- widgets should declare their capabilities
- shell integration should remain manifest-driven
- first-party modules should already follow the same structure a generated module would follow later
