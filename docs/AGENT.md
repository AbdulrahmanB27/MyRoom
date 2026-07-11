# AI Agent Development Guide

This file provides context and operating rules for AI coding agents working in this repository.

Agents should read this file before performing any work.

## Project Overview

This project is a modular personal productivity and self-management platform.

It has two main product forms:

1. A connected **hub** experience that combines multiple modules into a shared workspace.
2. **Standalone modules** that can run on their own with local storage.

The system is designed for the user's real daily needs first, with future potential to commercialize it for others.

The product prioritizes:

- clarity
- maintainability
- modular independence
- visual consistency
- fast interaction
- local-first UX with optional cloud sync

Success looks like this:

- each core module feels deep enough to stand on its own
- the hub feels like a unified workspace, not a pile of tabs
- modules can run in both standalone and hub modes without rewrites
- the UI feels like one coherent product across room mode, simple mode, and standalone mode

## Core Development Principles

Follow these rules for all work.

### 1. Simplicity First
Prefer the simplest solution that works.

Avoid unnecessary abstractions or complex architectures.

### 2. Minimal Change Principle
Modify only what is required to solve the problem.

Avoid wide refactors unless explicitly required.

### 3. Clear Naming
Prefer self-explanatory names for:

- variables
- functions
- components
- files
- routes
- modules

Good naming reduces the need for comments.

### 4. No Guessing
If information is missing:

- inspect files
- search the codebase
- inspect logs
- check type definitions
- inspect architecture docs
- run tests

Do not invent behavior.

### 5. Contract Before Convenience
Do not bypass shared contracts just because a local shortcut seems easier.

Respect:

- module runtime contract
- storage interface
- design system
- navigation model
- data and linking model

### 6. Modules Must Stay Independent
Do not let hub logic absorb module business logic.

A module must remain usable in standalone mode if it claims standalone support.

## Development Workflow

For any non-trivial task, follow this process.

### Step 1: Plan First
Before writing code:

- understand the problem
- inspect relevant files
- inspect related modules or shared components
- identify runtime mode impact
- create a short implementation plan

Plans should include:

- goal
- files affected
- implementation approach
- verification steps

### Step 2: Implement Incrementally
Implement changes in small steps.

Verify each step before continuing.

### Step 3: Reuse Shared Patterns
Before creating new:

- component
- hook
- service
- utility
- layout pattern
- storage logic

check whether a shared pattern already exists.

If one should exist but does not, add it to the shared layer instead of inventing a one-off local version.

### Step 4: Verify Before Completion
Never mark a task complete without verification.

Verification should include:

- build passes
- app loads successfully
- no console errors
- affected flows work in the relevant runtime modes
- expected visuals match design patterns

## Runtime Modes

The app supports multiple runtime modes.

Agents must always know which mode they are working in.

### 1. `standalone-local`
A single module running by itself with local storage only.

### 2. `hub-local-dev`
The hub running locally with local or mocked storage.

### 3. `hub-connected`
The hub running with real backend services and shared cloud data.

When building a module, assume it may need to run in both standalone and hub modes.

## Architecture Awareness

This repository follows a shared-platform-plus-modules structure.

### Shells
The product has three main shells:

- **Room mode**: themed spatial workspace and dashboard
- **Simple mode**: normal productivity UI and fastest working view
- **Standalone module mode**: focused single-module experience

### Core architecture rules

- Modules own their own business logic.
- The hub owns shell behavior, layout, and shared services.
- Cross-module relationships go through the shared linking system.
- Storage access goes through the storage interface, never directly from UI code.
- Shared UI patterns belong in the design system, not inside individual modules.

### Important directories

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

## Important Files

Agents should inspect these files before making architectural or cross-cutting changes:

```text
CLAUDE.md
docs/AGENT.md
docs/ARCHITECTURE.md
docs/MODULE_CONTRACT.md
docs/MODULE_TEMPLATE.md
docs/DATA_MODEL.md
docs/NAVIGATION_MODEL.md
docs/DESIGN_SYSTEM.md
docs/ROADMAP.md
tasks/todo.md
tasks/lessons.md
```

These files define the intended product structure and should guide implementation.

## Preferred Patterns

Agents should replicate existing patterns used in the codebase.

Prefer consistency in:

- folder structure
- view structure
- state management
- storage access
- settings handling
- widget design
- empty states
- runtime mode support

Consistency is more important than novelty.

## Storage Rule

This is a non-negotiable rule.

UI code must never directly talk to:

- IndexedDB
- fetch calls to backend endpoints
- direct database client calls

Use this pattern:

`view -> hook -> service -> repository -> storage interface -> adapter`

This preserves compatibility between standalone and hub modes.

## Cross-Module Rule

Modules must not directly import another module's internal business logic.

Allowed:

- using shared types
- using shared link APIs
- using shared design components
- using shared core services

Not allowed:

- module A importing module B's service logic directly
- module A depending on module B's internal state shape
- hub code duplicating module logic instead of calling the module's public layer

## UI and Theming Rules

The product must feel consistent across all shells.

### Required rules

- use shared design tokens
- use shared UI components whenever possible
- keep room mode expressive but functional
- keep simple mode efficient and readable
- keep standalone modules focused but visually related

### Avoid

- module-specific one-off button systems
- random layout patterns per module
- decorative motion that slows core actions
- creating a separate visual language inside one module

## Performance Philosophy

Prioritize:

- fast load time
- efficient rendering
- minimal dependencies
- low-friction interactions
- local responsiveness before sync

Avoid:

- unnecessary libraries
- heavy computations in render paths
- large global state without reason
- excessive animations
- full rewrites when extension would work

## Testing Strategy

Always confirm that changes behave correctly.

### Required verification checklist

- application loads successfully
- no console errors
- no obvious visual regressions
- runtime mode assumptions still hold
- relevant module works in standalone mode if applicable
- relevant module still mounts in hub mode if applicable
- edge cases are handled

If automated tests exist, run them.

If the task touches UI, prefer observed behavior over assumptions.

## Debugging Guidelines

When encountering issues:

1. inspect console logs
2. identify the failing view, service, or adapter layer
3. isolate runtime mode involved
4. locate root cause
5. implement the smallest clean fix
6. verify the fix in the affected mode or modes

Avoid speculative fixes.

Always verify root cause.

## Interacting With the Running App

When browser automation or UI inspection tools are available, use them.

This allows agents to:

- test UI behavior
- validate flows
- capture screenshots
- inspect console errors
- confirm layout behavior across shells

Prefer observed behavior over assumptions.

## Codebase Exploration Strategy

Before modifying code:

1. identify the shell or module involved
2. inspect surrounding files
3. inspect related shared services and patterns
4. inspect documentation contracts
5. follow existing architecture

Do not tunnel on one file without checking adjacent patterns.

## Task Tracking

All major work should be tracked in:

```text
tasks/todo.md
```

Workflow:

1. write plan
2. break into steps
3. implement incrementally
4. update progress
5. verify results
6. record lessons if needed

## Self-Improvement Loop

Agents must maintain a continuous improvement process.

Whenever:

- a bug is fixed
- code is corrected
- a mistake is identified
- an architectural mismatch is found

update:

```text
tasks/lessons.md
```

Each lesson should contain:

- the problem
- root cause
- correct solution
- rule to prevent repetition

Agents should review this file before starting work.

## Code Quality Rules

Prefer:

- small functions
- readable logic
- predictable behavior
- explicit contracts
- narrow responsibilities
- reusable shared patterns

Avoid:

- unnecessary comments
- overly clever code
- complex abstractions without payoff
- hidden coupling between hub and modules
- duplicate implementations of the same pattern

Code should be understandable by another developer quickly.

## When Unsure

When encountering uncertainty:

1. inspect relevant files
2. search the repository
3. analyze shared architecture patterns
4. inspect documentation contracts
5. ask for clarification if truly required

Do not guess implementation details.

## Final Guideline

Before completing any task, ask:

> Would a senior engineer consider this solution clean, stable, modular, and maintainable?

If not, refine the implementation before finishing.
