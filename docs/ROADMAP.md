# Development Roadmap

> **Status (2026-07-15): V1 is complete.** Phases 1–8 shipped: all five
> modules are real in all three shells, plus appearance system (dark /
> auto / daylight + time-of-day wallpaper), PWA installability, and
> local-data durability (persistent storage + backup tracking). The
> "connected cloud backend / sync behavior" items in Phase 7 were
> **deliberately deferred past V1** (see CLAUDE.md: local-first only);
> everything under "Later Phase Direction" remains open.

This roadmap defines the recommended implementation sequence.

The goal is to keep the project coherent for AI-assisted development while preserving strong module boundaries.

Phase numbering here matches the build plan documents in `docs/build-plans/`.

## Guiding Principle

Build everything inside one shared codebase, but not all at once functionally.

Create the shared foundation first, scaffold all core modules early, then build modules deeply one by one.

## Phase 0: Planning and Contracts

Create and lock:

- agent operating guides
- architecture doc
- module contract
- module template
- data model doc
- navigation model doc
- design system doc
- roadmap

Outcome:

- agents have a stable ruleset
- architecture drift is reduced before coding begins

## Phase 1: Shared Foundation

Detailed plan: `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Build:

- design tokens
- shared UI component system
- routing skeleton
- runtime mode handling
- module registry
- shared types
- storage interface
- local storage adapter
- mock cloud adapter
- thin hub shells (room and simple)
- thin standalone shell

Then scaffold all core modules as stubs:

- Ideas
- Habits and Day Tracker
- Tasks
- Goals
- Quotes

Each stub should include:

- manifest
- schema placeholder
- routes
- basic empty state
- widget placeholder
- settings placeholder

Outcome:

- architecture is testable before deep features exist
- the full product shape exists early
- modules have a stable home to build into

## Phase 2: Build the Reference Module (Ideas)

Detailed plan: `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`

Build **Ideas** first as the reference implementation.

It should prove:

- standalone-local mode
- hub mounting
- shared storage usage
- widget integration
- shared design patterns
- export/import

Outcome:

- later modules can follow a proven structure

## Phases 3–6: Build Remaining Core Modules

Order:

1. Phase 3: Habits and Day Tracker — `docs/build-plans/PHASE_3_HABITS_BUILD_PLAN.md`
2. Phase 4: Tasks — `docs/build-plans/PHASE_4_TASKS_BUILD_PLAN.md`
3. Phase 5: Goals — `docs/build-plans/PHASE_5_GOALS_BUILD_PLAN.md`
4. Phase 6: Quotes — `docs/build-plans/PHASE_6_QUOTES_BUILD_PLAN.md`

Reasoning:

- habits is structurally complex and worth stabilizing early
- tasks is central to daily use
- goals connects well to tasks and ideas
- quotes is simpler and can polish the system later

## Phase 7: Hub Integration and Cross-Module Features

Deepen:

- room widget polish
- simple mode dashboard
- cross-module links
- shared search
- connected cloud backend
- sync behavior

Outcome:

- modules become meaningfully connected inside hub mode

## Phase 8: V1 Polish

Polish:

- room reactivity
- visual consistency
- mobile UX
- export/import flows
- error handling
- empty states
- performance

## Explicitly Not in Early V1

Do not prioritize these before the core platform and core modules are stable:

- public custom module support
- module-builder product
- gym module
- advanced reporting engine
- full weekly review module
- built-in AI generation
- advanced room layout editing
- collaboration features

## Later Phase Direction

Once V1 is stable, potential next modules or product layers include:

- dashboard and review module
- weekly progress reports
- gym planner module
- custom module support
- separate module-builder app

(The schedule module shipped post-V1 on 2026-07-19 — as a time log +
ideal-day comparison, not the calendar-shaped manager once listed here;
see docs/modules/SCHEDULE_MODULE_SPEC.md.)

## Definition of Done Per Phase

A phase is complete when:

- relevant docs are updated
- feature scope is implemented
- runtime expectations are met
- no major architectural shortcuts were introduced
- verification has been completed
