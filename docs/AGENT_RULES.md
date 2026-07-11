# Agent Rules

This file is a compact execution guide for AI coding agents.

Read this after `docs/AGENT.md` and before making changes.

## Purpose

These rules exist to keep the project:

- modular
- consistent
- maintainable
- runtime-safe across standalone and hub modes

If there is any conflict between convenience and the rules in this file, follow the rules.

## Mandatory Reading Order

Before starting non-trivial work, read these in order:

1. `CLAUDE.md`
2. `docs/AGENT.md`
3. `docs/ARCHITECTURE.md`
4. `docs/MODULE_CONTRACT.md`
5. `docs/DATA_MODEL.md`
6. `docs/NAVIGATION_MODEL.md`
7. `docs/DESIGN_SYSTEM.md`
8. relevant module spec in `docs/modules/`
9. `tasks/lessons.md`

## Non-Negotiable Rules

### 1. Do not bypass the storage abstraction

Never access:

- IndexedDB directly from UI code
- backend fetch calls directly from UI code
- database clients directly from module views

Required flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

### 2. Do not couple modules together

Modules must not import another module's internal logic.

Allowed:

- shared types
- shared links API
- shared UI components
- shared core services

Not allowed:

- importing another module's service layer
- depending on another module's internal state shape
- calling another module's repository directly

### 3. The hub is a shell, not the business layer

The hub may:

- mount modules
- route to modules
- show widgets
- provide shared services
- coordinate shell-level UI

The hub may not:

- absorb module business rules
- duplicate module logic
- become required for a module's core functionality

### 4. Reuse before creating

Before adding a new:

- component
- hook
- layout
- utility
- motion pattern
- service pattern

check the shared layers first.

If the project needs a reusable pattern and it does not exist yet, add it to the shared layer instead of creating a local one-off solution.

### 5. Respect runtime modes

Every change must be evaluated against runtime context.

Possible modes:

- `standalone-local`
- `hub-local-dev`
- `hub-connected`

If a module supports standalone mode, do not break it by assuming hub-only services exist.

### 6. Respect naming and view consistency

Do not rename concepts casually.

If a module uses `Archived`, `Completed`, `Inbox`, `Today`, or other agreed names, keep them consistent across:

- room mode
- simple mode
- standalone mode
- widgets
- docs

### 7. Keep the room functional

The room is a UI shell.

Do not turn it into:

- a navigation maze
- a required camera experience
- a decorative layer that slows common actions

Every object must map to a clear action.

### 8. Do not invent hidden architecture

If you introduce a new pattern that affects:

- routing
- storage
- module registration
- settings
- shared state
- cross-module links

update the relevant docs.

## Standard Work Process

## Step 1: Inspect

Before coding:

- identify the shell or module involved
- inspect surrounding files
- inspect the relevant spec
- inspect shared contracts
- inspect related runtime assumptions

## Step 2: Plan

For non-trivial work, write a short plan in `tasks/todo.md`.

Include:

- goal
- files to change
- runtime modes affected
- verification steps

## Step 3: Implement incrementally

Make small, reversible changes.

Prefer:

- scaffolding first
- logic second
- UI third
- polish last

## Step 4: Verify

Before calling work complete:

- app builds or type-checks
- no console errors
- affected view works
- shared patterns remain intact
- runtime mode assumptions still hold

## Step 5: Record lessons

If you fixed a bug or corrected a mistaken assumption, record it in `tasks/lessons.md`.

## Module Implementation Rules

When building or editing a module:

1. start from `docs/MODULE_TEMPLATE.md`
2. follow the relevant module spec in `docs/modules/`
3. keep the folder structure aligned with the template
4. expose manifest, views, widget, settings, and service surface clearly
5. make the module usable without hub-specific UI if it supports standalone mode

## Shared UI Rules

Use shared:

- tokens
- buttons
- cards
- tabs
- panels
- drawers
- tags/chips
- form patterns
- motion rules

Do not create module-specific replacements unless the module spec explicitly requires it.

## Verification Checklist

Use this checklist before finishing work.

### For any change

- app loads successfully
- no console errors
- no obvious visual regressions
- code follows the agreed folder pattern
- no direct storage access from UI

### For module changes

- module still works in its intended modes
- widget still mounts if applicable
- settings still load
- search still works if affected
- archive/complete flows still behave correctly if affected

### For shared changes

- no module contract breakage
- no shell contract breakage
- docs updated if architecture changed

## Escalation Rule

If implementation pressure conflicts with architecture, do not improvise a shortcut.

Instead:

1. stop
2. identify the contract conflict
3. update the shared layer or docs if needed
4. then continue cleanly

## Final Standard

Before finishing, ask:

> Did this change make the project more consistent, or did it only make this one task pass?

If it only made one task pass, it is probably the wrong solution.
