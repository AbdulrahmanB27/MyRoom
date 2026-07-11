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
- Inbox
- Today
- Projects
- All Tasks
- Completed
- Archived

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
