# Task Plan

Use this file to track major work.

## Current Priorities

- [x] Lock core planning documents
- [x] Build shared foundation (Phase 1 — completed 2026-07-11)
- [x] Stub all V1 modules (part of Phase 1)
- [x] Build Ideas module as reference implementation (Phase 2 — completed 2026-07-11)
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

## Completed: Phase 2 — Ideas Reference Module (2026-07-11)

Full implementation per `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`:

- Schema: Idea (+completedAt) and first-class IdeaCollection; archived is the base flag, status stays inbox/active/completed
- Repository + service with real business rules (capture normalization, lifecycle transitions, view filters, search across title/notes/details/category/tags, collection counts, overview)
- Module-internal routing via `IdeasModule` (Routes inside the shell mount): Inbox / All / Collections(+detail) / Favorites / Completed / Archived / idea detail
- Quick capture bar on every list view (Enter to save; navigates to Inbox when captured elsewhere)
- Detail editor: title, quick note, details, category (datalist), tags, collection, status segmented control, pin, archive/restore, timestamps
- Prompt-copy helpers: 8 templates built from idea content, preview + one-click copy
- Widget upgraded: inbox count, active count, latest capture title
- 16 Ideas service tests; platform fix: monotonic creation timestamps (see lessons.md)
- Verified in browser (standalone + hub): capture, edit, pin, status, search, filters — zero console errors

## Completed: Room mode pivot — wallpaper-first (2026-07-11)

Owner clarified the real vision: the room is a **wallpaper** (Wallpaper
Engine capable), not a CSS-built scene. Implemented:

- Hash routing + relative base + single-file `wallpaper` build mode so the
  app boots from file:// (see lessons.md); `npm run build:wallpaper` emits
  a drop-in Wallpaper Engine web-wallpaper project (docs/WALLPAPER_ENGINE.md)
- Room = wallpaper stage (cover-fit, hotspots in percent of the artwork) +
  hotspot outlines (hover glow, optional always-on hints) + module overlays
  (right-side panels over the wallpaper; dashboard overlay with widgets)
- Room editor: preset picker, custom image upload (stored in IndexedDB),
  drag-to-draw / move / resize hotspots, per-hotspot target select, reset
- 3 bundled preset wallpapers (SVG: Midnight Study, Sunset Loft, Cozy
  Library), each with pre-mapped hotspots
- Verified: dev + packaged file:// builds, hotspot alignment under crop,
  editor persistence across reload, module overlays with live data

### Notes for Phase 3 (Habits)

- Copy the Ideas discipline: schema → repository → service (+tests) → module routes with a layout → views → widget → manifest
- Reuse `useModuleBasePath`, `useAsyncValue`, `IdeasLayout`-style tab pattern
- Habits needs date-keyed entries (habit ticks, day logs) — consider what belongs in shared layers (calendar cells are in the design-system component list)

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
