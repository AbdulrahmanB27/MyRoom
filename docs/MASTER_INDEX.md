# MASTER_INDEX.md

This document is the **single starting point** for this project’s planning and implementation docs.

Use it to understand:

- what the project is
- how the architecture works
- what docs exist
- what order to read them in
- what order to build in
- which files are foundational
- which files are phase-specific

This index is written for both:

- you as the project owner
- AI agents working on the repository

---

# 1. Project Summary

This project is a **modular personal operating system hub**.

It combines:

- a hub experience with a room mode and simple mode
- standalone-capable modules
- shared architecture, design system, and data rules
- future room for connected cloud sync and user-added modules

The V1 core modules are:

- Ideas
- Habits and Day Tracker
- Tasks
- Goals
- Quotes

Each module must be able to:

- run on its own in standalone local mode
- run inside the hub
- use the shared storage interface
- follow the shared design system
- integrate through a manifest-driven module system

---

# 2. Core Product Direction

The system is built around these ideas:

- same modules, same data, same actions, different shells
- hub mode enhances modules but does not define them
- modules remain useful as standalone products
- shared platform first, then deep modules
- fast input, strong organization, and long-term maintainability

The three shells are:

- **Hub Room Shell**
- **Hub Simple Shell**
- **Standalone Module Shell**

---

# 3. Canonical Reading Order

If you are new to the project, read the docs in this order.

## For the project owner
1. `docs/MASTER_INDEX.md`
2. `docs/AGENT.md`
3. `docs/ARCHITECTURE.md`
4. `docs/ROADMAP.md`
5. `docs/DESIGN_SYSTEM.md`
6. module specs
7. phase build plans

## For an AI coding agent
1. `CLAUDE.md`
2. `docs/AGENT.md`
3. `docs/AGENT_RULES.md`
4. `docs/ARCHITECTURE.md`
5. `docs/MODULE_CONTRACT.md`
6. `docs/DATA_MODEL.md`
7. `docs/NAVIGATION_MODEL.md`
8. `docs/DESIGN_SYSTEM.md`
9. `docs/MODULE_TEMPLATE.md`
10. `docs/MODULE_TEMPLATE_EXAMPLE.md`
11. current phase build plan
12. target module spec

Do not begin implementation before reading the phase build plan that applies to the current work.

---

# 4. Documentation Map

## 4.1 Operating guides

### `CLAUDE.md` (repo root)
Top-level operating guide: north star, binding invariants, settled product decisions, and how binding the rest of the docs are ("principles fixed, details fluid"). Wins on conflicts.

### `docs/AGENT.md`
Detailed development guide for AI coding agents.
Defines:
- project overview
- development principles
- workflow expectations
- architecture awareness
- quality rules
- task tracking expectations

Use this as the top-level operational guide.

### Surfaces and integrations
The app runs in more places than a browser tab; each has its own guide:
- `docs/DEVELOPING.md` — building from source, what each command gives you, the companion script explained, publishing a release (the README is user-facing only).
- `docs/COMPANION.md` — the local companion server: one on-disk dataset for every surface, Wi-Fi sharing with a sync password, the Tauri desktop app and its wallpaper mode (the room behind the desktop icons).
- `docs/BROWSER_EXTENSION.md` — the new-tab extension build.
- `docs/CUSTOM_3D_ROOM.md` — a 3D room of your own: what a model (`.glb`) needs to be one, how the editor checks it, making one in Blender.
- `docs/WINDHAWK.md` — the taskbar and Start menu in the room's colours: the two Windhawk mods in `windhawk/` and the theme file the desktop app writes for them.
- `docs/AGENT_ACCESS.md` — the MCP server that exposes the modules to AI agents.

---

## 4.2 Architecture and system docs

### `docs/ARCHITECTURE.md`
Defines:
- platform structure
- shell model
- module model
- runtime modes
- shared platform responsibilities
- relationship between standalone and hub modes

### `docs/MODULE_CONTRACT.md`
Defines the rules every module must follow.
Includes:
- metadata requirements
- entry points
- storage contract
- widget contract
- settings contract
- export/import expectations
- optional hub capabilities

### `docs/DATA_MODEL.md`
Defines:
- shared entity patterns
- module data separation
- linking strategy
- storage abstractions
- settings and layout data
- core cross-module structure

### `docs/NAVIGATION_MODEL.md`
Defines:
- room mode navigation
- simple mode navigation
- standalone navigation
- global controls
- shell-specific behavior
- mobile and desktop behavior rules

### `docs/DESIGN_SYSTEM.md`
Defines:
- product visual identity
- foundations
- tokens
- component philosophy
- widget design language
- room UI language
- module identity system
- motion and responsive rules

### `docs/ROADMAP.md`
Defines the phased project direction at a high level.

### `docs/VISION_AUDIT.md`
The owner's pre-code product vision audited checkbox-by-checkbox against the
shipped V1 (2026-07-16): complete / partial / missing / deliberately changed,
plus the ranked list of remaining gaps.

---

## 4.3 Agent execution docs

### `docs/AGENT_RULES.md`
Short, execution-focused rules for AI agents while coding.
Use this during implementation work.

### `docs/MODULE_TEMPLATE.md`
Template definition for how modules should be described and structured.

### `docs/MODULE_TEMPLATE_EXAMPLE.md`
Concrete example showing how a real module should follow the template in practice.

---

## 4.4 Module specification docs

These define what each core module is supposed to do.

### `docs/modules/IDEAS_MODULE_SPEC.md`
Reference spec for the Ideas module.

### `docs/modules/HABITS_MODULE_SPEC.md`
Reference spec for the Habits and Day Tracker module.

### `docs/modules/TASKS_MODULE_SPEC.md`
Reference spec for the Tasks module.

### `docs/modules/GOALS_MODULE_SPEC.md`
Reference spec for the Goals module.

### `docs/modules/QUOTES_MODULE_SPEC.md`
Reference spec for the Quotes module.

### `docs/modules/SCHEDULE_MODULE_SPEC.md`
As-built spec for the Schedule module (time log + ideal day, sixth
module, shipped 2026-07-19; on by default since 2026-11-16). Sleep tracking
lives here now, not in Habits.

### `docs/modules/CALENDAR_MODULE_SPEC.md`
As-built spec for the Calendar module (dated events — one day or several,
all day or timed, repeating weekly / monthly / yearly — and countdowns,
the nearest or a pinned one on the Calendar card; seventh module,
shipped 2026-10-11 in 0.1.9, on by default).

These docs define:
- V1 scope
- internal views
- core data
- widget behavior
- shell expectations
- implementation standards

---

## 4.5 Task memory and tracking docs

### `tasks/todo.md`
Working task tracker for major development steps.

### `tasks/lessons.md`
Self-improving lessons file.
When an implementation mistake, bug, or recurring issue is identified, record:
- the problem
- root cause
- correct solution
- prevention rule

Agents should review this before starting work when the file becomes populated.

---

# 5. Phase Build Plan Docs

These are the execution docs that define exactly what to build and in what order.

## `docs/build-plans/FOUNDATION_BUILD_PLAN.md`
Phase 1 plan.
Defines the shared platform build:
- folder structure
- runtime modes
- module registry
- storage interface
- adapters
- design tokens
- shells
- module stubs

This is the first execution doc that should be used for real development.

## `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`
Phase 2 plan.
Defines how to fully implement the Ideas module as the reference module.

## `docs/build-plans/PHASE_3_HABITS_BUILD_PLAN.md`
Phase 3 plan.
Defines how to fully implement the Habits and Day Tracker module.

## `docs/build-plans/PHASE_4_TASKS_BUILD_PLAN.md`
Phase 4 plan.
Defines how to fully implement the Tasks module.

## `docs/build-plans/PHASE_5_GOALS_BUILD_PLAN.md`
Phase 5 plan.
Defines how to fully implement the Goals module.

## `docs/build-plans/PHASE_6_QUOTES_BUILD_PLAN.md`
Phase 6 plan.
Defines how to fully implement the Quotes module.

---

# 6. Build Order

Follow this order unless a real architectural blocker forces a change.

## Phase 1
Foundation

Build:
- project structure
- types
- runtime mode handling
- module registry
- storage interface
- adapters
- shared design tokens
- base components
- shell scaffolding
- stubbed V1 modules

## Phase 2
Ideas

Build the first full reference module.

## Phase 3
Habits and Day Tracker

Build the first structured recurring-tracking module.

## Phase 4
Tasks

Build the action and execution layer.

## Phase 5
Goals

Build the long-range roadmap and poster layer.

## Phase 6
Quotes

Build the reference library and surfacing layer.

## After core V1
Then deepen:
- hub dashboard refinement
- cross-module linking
- weekly review/report layer
- connected backend refinement
- room polish
- future modules like Gym or Schedule
- future module-builder tooling

---

# 7. Source of Truth Rules

When docs appear to overlap, use this priority order.

## Architecture and structure
`docs/ARCHITECTURE.md`

## Module behavior rules
`docs/MODULE_CONTRACT.md`

## Data structure rules
`docs/DATA_MODEL.md`

## Navigation rules
`docs/NAVIGATION_MODEL.md`

## Design and UI rules
`docs/DESIGN_SYSTEM.md`

## Current build work
Current phase build plan document

## Deep feature details
Target module spec

If code conflicts with these docs, the docs should be treated as the intended source of truth until they are deliberately updated.

---

# 8. Agent Startup Checklist

Before an AI agent begins work, it should confirm:

- [ ] I read `CLAUDE.md`
- [ ] I read `docs/AGENT.md`
- [ ] I read `docs/AGENT_RULES.md`
- [ ] I read the current phase build plan
- [ ] I read the target module spec if working inside a module
- [ ] I understand the runtime mode involved
- [ ] I know whether the task belongs in shared platform code or module code
- [ ] I will extend shared layers instead of bypassing them
- [ ] I will verify behavior before claiming completion

---

# 9. What to Work On First

If development starts now, the first real execution order should be:

1. Use `docs/build-plans/FOUNDATION_BUILD_PLAN.md`
2. Set up project structure
3. Create shared core types
4. create runtime modes
5. create module registry
6. create storage interface and adapters
7. create design tokens and base components
8. create shell scaffolding
9. stub all V1 modules
10. verify foundation
11. move to `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`

Do not begin full Habits, Tasks, Goals, or Quotes work before Ideas proves the pattern.

---

# 10. Expected Repo Shape

The project is expected to use one shared codebase with strict internal boundaries.

High-level structure:

- `docs/`
- `tasks/`
- `src/app/`
- `src/core/`
- `src/design/`
- `src/modules/`
- `src/features/`
- `src/adapters/`
- `src/state/`
- `src/styles/`

Modules should live in:

- `src/modules/ideas/`
- `src/modules/habits/`
- `src/modules/tasks/`
- `src/modules/goals/`
- `src/modules/quotes/`
- `src/modules/schedule/`

The hub should not own module business logic.

---

# 11. Runtime Modes

The expected runtime modes are:

- `standalone-local`
- `hub-local-dev`
- `hub-connected`

Every major implementation decision should respect these modes.

Modules should not directly care whether storage is local or cloud-backed.
They should use the shared storage interface.

---

# 12. Future Extensions Already Accounted For

These are not part of the V1 core build, but the architecture is meant to leave room for them:

- gym module
- schedule module
- review/report module
- cross-module linking
- richer cloud sync
- room customization
- user-added modules
- separate module-builder app

These should not distort V1 architecture decisions unless explicitly required.

---

# 13. Practical Next Step After This Index

If you are about to start implementation, do this next:

1. this index lives in `docs/` with the rest of the planning docs
2. make sure the current repo has all referenced docs available in known locations
3. point the AI agent to:
   - `CLAUDE.md`
   - `docs/AGENT.md`
   - `docs/AGENT_RULES.md`
   - `docs/build-plans/FOUNDATION_BUILD_PLAN.md`
4. begin Phase 1 only
5. do not jump ahead to deep module implementation until the foundation is stable

---

# 14. Final Standard

This project is successful only if:

- the hub feels unified
- the modules feel deep and self-contained
- standalone mode is real, not fake
- shared architecture prevents drift
- the design system keeps everything coherent
- future expansion stays possible without rebuilding the core
