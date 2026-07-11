# Task Plan

Use this file to track major work.

## Current Priorities

- [x] Lock core planning documents
- [x] Build shared foundation (Phase 1 — completed 2026-07-11)
- [x] Stub all V1 modules (part of Phase 1)
- [ ] Build Ideas module as reference implementation (Phase 2 — next)
- [ ] Build Habits and Day Tracker module (Phase 3)
- [ ] Build Tasks module (Phase 4)
- [ ] Build Goals module (Phase 5)
- [ ] Build Quotes module (Phase 6)
- [ ] Integrate hub cross-module features (Phase 7)
- [ ] Polish room mode and simple mode (Phase 8)

## Completed: Phase 1 — Shared Foundation (2026-07-11)

Everything in `docs/build-plans/FOUNDATION_BUILD_PLAN.md` is in place:

- Stack: React 19 + Vite 7 + TypeScript strict, Tailwind 4, react-router-dom 7, zustand, idb (see CLAUDE.md)
- Core types, runtime mode system (`standalone-local` / `hub-local-dev` / `hub-connected`), feature flags
- Module registry with manifest validation; routes derive from the registry
- Storage interface + IndexedDB local adapter + in-memory mock-cloud adapter; both pass a shared conformance test suite
- Design tokens (`src/styles/index.css` @theme) + 12 base components
- Three shells render: room (2D cozy-study placeholder scene + mobile-compact fallback), simple (sidebar + widget dashboard), standalone (per-module routes `/ideas` etc. with working export/import)
- All five V1 modules stubbed: manifest, schema, repository, service, home view, live-count widget, settings defaults
- Settings service (app + module scopes) and links service placeholder
- Verification: `tsc -b` clean, 39/39 Vitest tests green, eslint clean, production build OK, all three shells checked in the browser with zero console errors

### Notes for Phase 2 (Ideas)

- Follow `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md` and `docs/modules/IDEAS_MODULE_SPEC.md`
- The stub already proves the view → hook → service → repository → storage chain; deepen it rather than replacing it
- Module subviews should become real routes under the module's `basePath` (navItems already declare them)

## Active Task Template

### Task
Describe the current task clearly.

### Goal
What the task is trying to achieve.

### Files
List the files expected to change.

### Plan
- [ ] Step 1
- [ ] Step 2
- [ ] Step 3

### Verification
- [ ] Build passes
- [ ] No console errors
- [ ] Runtime mode behavior checked
- [ ] UI behavior checked

### Notes
Any useful observations or constraints.
