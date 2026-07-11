# FOUNDATION_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 1: Foundation**.

The goal of this phase is to create the platform skeleton that all modules and shells will use.

This phase should **not** fully build any one module.  
It should build the shared structure that makes later module work consistent, testable, and compatible.

---

# Phase 1 Goal

Build the shared project foundation for:

- hub mode
- simple mode
- standalone mode
- module registration
- runtime mode switching
- shared design system
- shared storage interface
- local-first development workflow

Success at the end of this phase means:

- the app can boot
- shells can render
- modules can register
- placeholder modules can mount
- runtime mode can switch cleanly
- shared components and tokens exist
- storage can be mocked locally
- agents have a stable structure to build on

---

# Phase 1 Scope

Included:

- project folder structure
- shared type definitions
- design tokens
- base component system
- routing skeleton
- shell scaffolding
- runtime mode system
- module registry
- storage interface
- local adapter
- mock cloud adapter
- settings foundation
- placeholder V1 module manifests
- placeholder widgets
- placeholder views
- documentation wiring

Not included:

- full module feature implementation
- polished room art
- advanced animations
- real database integration
- full auth integration
- cross-module reporting
- advanced search
- drag-and-drop room customization

---

# Required Outputs

At the end of Phase 1, the repo should contain:

- a working app shell
- a working standalone shell
- a working hub shell
- a module registry with all V1 modules stubbed
- manifest definitions for each V1 module
- shared storage interface and adapters
- base design system and components
- runtime mode handling
- docs aligned with implementation

---

# Build Order

Use this order exactly unless a technical blocker requires minor adjustment.

## Step 1: Create the folder structure

Set up the agreed repo structure:

- `docs/`
- `src/app/`
- `src/core/`
- `src/design/`
- `src/modules/`
- `src/features/`
- `src/adapters/`
- `src/state/`
- `src/styles/`

Create empty folders for all V1 modules:

- ideas
- habits
- tasks
- goals
- quotes

This step is complete when the structure exists and is clean.

---

## Step 2: Define shared core types

Create shared type definitions for:

- runtime mode
- module manifest
- widget definition
- room slot or room object metadata
- storage interface types
- link types
- app shell types
- shared entity base fields

Recommended file area:

- `src/core/types/`

This step is complete when the shared contracts compile cleanly.

---

## Step 3: Define the runtime mode system

Implement runtime mode resolution.

Initial supported modes:

- `standalone-local`
- `hub-local-dev`
- `hub-connected`

Add a central runtime helper that exposes:

- current mode
- shell context
- storage mode
- feature flags for optional hub features

This step is complete when the app can switch behavior by runtime mode cleanly.

---

## Step 4: Implement the module registry

Create a central registry that can:

- register module manifests
- return enabled modules
- return widget metadata
- resolve routes for shells
- resolve standalone entry points
- resolve hub entry points

The hub must use the registry instead of hardcoding module assumptions.

This step is complete when modules can be registered and read from one source of truth.

---

## Step 5: Build the storage interface

Create the shared storage interface.

Required operations:

- `list`
- `getById`
- `create`
- `update`
- `delete`
- `archive`
- `search`
- `export`
- `import`

Do not bind this to real backend logic yet.

This step is complete when the interface exists and services can target it.

---

## Step 6: Implement the first adapters

Build:

### Local adapter
Uses local browser persistence.
Preferred direction:
- IndexedDB
- fallback only if truly necessary

### Mock cloud adapter
Does not need real backend integration yet.
It may:
- simulate remote persistence
- use in-memory data
- or use a mock interface layer

The goal is to preserve architecture without blocking module work.

This step is complete when runtime mode can swap adapters without changing module code.

---

## Step 7: Create the design tokens

Build the shared design foundation:

- colors
- typography scale
- spacing scale
- radius values
- elevation/shadow values
- motion timing values
- module accent definitions

Recommended file area:

- `src/design/tokens/`

This step is complete when shared tokens exist and are used in at least a few base components.

---

## Step 8: Create the base shared components

Build core reusable UI components:

- Button
- IconButton
- Card
- Panel
- Input
- SearchInput
- Tag/Chip
- Tabs
- Modal or Drawer shell
- SectionHeader
- EmptyState
- WidgetShell

Keep them generic and consistent.

This step is complete when shells and modules can build from the shared component set without inventing one-off UI.

---

## Step 9: Create the shell layouts

Build the three shells:

### Hub Room Shell
For now:
- placeholder room layout
- fixed module positions
- clickable placeholder objects
- switch to simple mode
- visible global controls

### Hub Simple Shell
For now:
- sidebar or top nav
- module switcher
- home/dashboard placeholder
- routing area for mounted module content

### Standalone Shell
For now:
- title/header
- module route area
- settings entry
- export/import placeholder entry if supported

This step is complete when all three shells can render with placeholder content.

---

## Step 10: Stub all V1 modules

For each V1 module:
- create manifest
- create placeholder route
- create placeholder widget
- create placeholder empty state
- create placeholder settings definition
- create placeholder service and repository files

V1 modules:
- ideas
- habits
- tasks
- goals
- quotes

Do not build full functionality yet.

This step is complete when every module is visible in the system and follows the same structure.

---

## Step 11: Connect modules to the shells

Wire the stubbed modules into:

- hub room
- hub simple
- standalone entry routes

At this stage, clicking a module should open its placeholder view.

This step is complete when shells and registry are proven together.

---

## Step 12: Add settings and feature-flag foundation

Implement:
- app-level settings model
- module-level settings model
- feature-flag helper for runtime capabilities

Examples:
- room available
- global search available
- cross-module links available
- sync available

This step is complete when the platform can safely hide or enable optional features by mode.

---

## Step 13: Add basic verification tooling

At minimum, verify:

- app loads without errors
- runtime modes switch
- shells render
- module routing works
- registry returns valid data
- adapters can be swapped
- placeholder widgets render
- no console errors on major flows

If tests exist, add basic tests for:
- registry
- runtime mode resolution
- storage interface behavior
- manifest validation

This step is complete when the foundation can be trusted before deeper module work starts.

---

# Phase 1 Deliverables Checklist

Use this checklist before marking Phase 1 complete.

## Architecture
- [ ] Folder structure matches architecture docs
- [ ] Shared contracts exist
- [ ] Runtime mode type exists
- [ ] Module manifest type exists
- [ ] Storage interface exists

## Registry and runtime
- [ ] Module registry implemented
- [ ] Runtime mode resolver implemented
- [ ] Shell context can be determined
- [ ] Feature flags can be read by mode

## Storage
- [ ] Local adapter implemented
- [ ] Mock cloud adapter implemented
- [ ] Adapter swap works without module changes

## Design system
- [ ] Design tokens created
- [ ] Base component set created
- [ ] Components use shared tokens

## Shells
- [ ] Hub room shell renders
- [ ] Hub simple shell renders
- [ ] Standalone shell renders

## Modules
- [ ] Ideas stub exists
- [ ] Habits stub exists
- [ ] Tasks stub exists
- [ ] Goals stub exists
- [ ] Quotes stub exists
- [ ] Each module has manifest, view, widget, settings, and service placeholder

## Verification
- [ ] App loads successfully
- [ ] No major console errors
- [ ] Routes resolve correctly
- [ ] Registry-driven module mounting works

---

# Agent Execution Rules for Phase 1

## Rule 1
Do not deeply implement any module feature before the shared platform layer is in place.

## Rule 2
Do not hardcode module assumptions into the hub shell.

## Rule 3
Do not let UI components bypass the shared component library unless explicitly necessary.

## Rule 4
Do not let module UI directly access storage adapters.

## Rule 5
If a shared pattern is missing, add it to the shared layer instead of patching around it locally.

## Rule 6
If a conflict appears between a shell and a module, preserve module independence.

---

# Recommended Milestones Within Phase 1

## Milestone A
Structure and contracts complete

## Milestone B
Runtime, registry, and storage interface complete

## Milestone C
Design tokens and base components complete

## Milestone D
Hub and standalone shells render

## Milestone E
All V1 modules stubbed and mounted

## Milestone F
Phase 1 verification complete

---

# What Comes Next After Phase 1

After this phase is complete, move to:

## Phase 2
Build the **Ideas** module fully as the reference implementation.

That phase should prove:

- standalone module usability
- hub integration
- widget integration
- search behavior
- archive and complete flows
- prompt-copy helper flows
- storage adapter compatibility

Do not begin full Habits, Tasks, Goals, or Quotes work until Ideas has validated the pattern.

---

# Final Standard

Phase 1 is successful only if the architecture is stable enough that new modules can be added without changing platform assumptions.

If adding a module still requires modifying core shell behavior in unpredictable ways, Phase 1 is not complete.
