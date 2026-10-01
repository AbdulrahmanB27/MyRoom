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

## Suggested Room Objects

- file cabinet -> Ideas
- notebook or planner -> Tasks
- tracker wall or calendar -> Habits
- goals poster -> Goals
- quote board -> Quotes
- monitor -> Simple mode dashboard

## Simple Mode Structure

### Desktop
Recommended:

- left sidebar for module navigation
- main content area for active module
- optional right panel for filters or details

### Mobile
Recommended:

- bottom navigation or compact top tabs
- full-width content area
- slide-up panels for detail flows

## Standalone Module Structure

A standalone module should include:

- module title
- module navigation
- search if relevant
- quick add if relevant
- settings
- export/import if supported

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

## Global Search Model

### In Hub Mode
Search may later include:

- current module search
- cross-module search

### In Standalone Mode
Search remains module-scoped.

## Quick Add Model

Support two levels:

### Global Quick Add
Only in hub mode.

Examples:

- new idea
- new task
- new quote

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
| `N` | Focus the module's capture field: New idea, New task, New goal, New quote — New habit on Habits → Habits. Where a view has no capture field, the hub's Quick add answers instead. |
| `/` | Focus the module's own search: Ideas → All Ideas, Tasks → All, Quotes → Library. Elsewhere `/` is the global search. |
| `Esc` | In a detail view (an idea, task, goal, quote, or a past day in Habits), back to the list, the way its back link goes |
| `Ctrl+S`, `Ctrl+Enter` | Save a detail view (Habits: the day's note), from inside a field too |
| `←` `→` | Move between a module's tabs while one has focus (`Home`/`End` jump to the ends) |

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

Unsaved work takes one more press: the first Escape over unsaved changes
(a detail view, the room editor, a day's note, a quote being added) only
says *Unsaved changes — Esc again to discard, Ctrl+S to save* for three
seconds. The global keys that leave the view (Ctrl+K and /, the digits,
`,`, `M`) wait the same way.

### Room editor

`Esc` cancels (with the unsaved guard), `Ctrl+S` or `Ctrl+Enter` saves
the room. The global keys are off while editing; `?` still works.

### On the desktop wallpaper

The desktop app forwards keys to the room after a click on it; they stay
the room's until a click lands anywhere else (an icon, the taskbar,
another window). Wallpaper Engine blocks keyboard input to an imported
wallpaper (docs/WALLPAPER_ENGINE.md): there the room is mouse-only, and
the sheet opens from Settings.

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
