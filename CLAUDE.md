# CLAUDE.md — MyRoom

Read this before making changes. It frames everything else in the repo.

MyRoom is a modular personal operating system: seven deep modules (Ideas, Habits & Day Tracker, Tasks, Goals, Quotes, Schedule, Calendar) wrapped by three shells — a warm illustrated **room** dashboard, a fast **simple** mode, and a real **standalone** mode where any module works entirely on its own. It is built for the owner's daily life first, with future potential to become a product.

## The North Star

Opening the hub should feel like **stepping into your own study** — warm, tactile, calm, unmistakably yours. A room you actually want to return to every day, where everything that matters is visible at a glance and one click away.

Every design decision is judged against that feeling:

- The room is a dashboard first, a scene second. Ambient warmth, familiar objects, live previews — never a navigation maze, never decoration that slows a common action.
- Simple mode is the fastest way to work. Scannable, efficient, no ceremony.
- Standalone mode is real, not fake: a single module must be genuinely useful alone, with local storage and no hub anywhere in sight.
- One coherent visual language everywhere. "Physical inspiration, digital discipline."

## The Invariants

These are the only binding rules. They are what keeps five modules and three shells from collapsing into a tangle:

1. **Storage goes through the abstraction.** `view → hook → service → repository → storage interface → adapter` (the repository is the module's thin translation layer over shared storage). UI code never touches IndexedDB, fetch, or any backend client directly. This is what keeps standalone-local and hub-connected the same codebase.
2. **Modules stay independent.** A module never imports another module's internals. Cross-module relationships go through the shared linking system; shared needs go into the shared layers.
3. **The hub is a shell, not a business layer.** It mounts, routes, and enhances modules — it never absorbs their logic or becomes required for their core function.
4. **Same modules, same data, same actions, different shells.** A shell changes presentation and navigation, never what a module is.
5. **Registration is manifest-driven.** The hub learns about modules from the registry, not from hardcoded assumptions — this keeps the door open for future user-added modules.

If implementation pressure conflicts with an invariant, stop and fix the shared layer instead of improvising a shortcut.

## The Docs: Principles Fixed, Details Fluid

The planning docs ([docs/MASTER_INDEX.md](docs/MASTER_INDEX.md) is the map; build plans live in [docs/build-plans/](docs/build-plans/)) are a serious, thoughtful starting point — written before any code existed. Treat them accordingly:

- The **invariants above are fixed**. The docs' architecture principles restate them; on that level, follow the docs.
- **Everything else is fluid**: module specs, build plans, navigation details, component lists, design suggestions. They are the best guess made in advance. When building reveals a better shape — a cleaner flow, a stronger interaction, a simpler structure — take it. Do not contort good code to match a stale plan.
- **Keep the docs true.** When you deliberately depart from a doc, update it in the same piece of work. Docs that lie are worse than no docs. Never drift silently.

`docs/AGENT.md` and `docs/AGENT_RULES.md` contain useful checklists and restate the invariants; where they read as rigid process mandates, treat them as advice. This file wins on conflicts.

## Decisions Already Made

Settled with the owner — don't relitigate, do build on them:

- **Local-first only for V1.** IndexedDB is the real store; the mock cloud adapter exists only to preserve the adapter seam. No backend, no auth, no sync in V1.
- **One web app.** Standalone modules ship as routes (e.g. `/ideas`) that serve the standalone shell — one deployment, no per-module builds. The app is an installable PWA (manifest + offline service worker; registered only on http(s) production builds), boot requests persistent storage so the browser won't evict local data, and a third build target ships it as a new-tab browser extension (`npm run build:extension`, see [docs/BROWSER_EXTENSION.md](docs/BROWSER_EXTENSION.md)) — which is why the pre-app boot script is external (`public/boot.js` — theme hint, clear-mode hint so a see-through room never flashes dark, the desktop-host bridge the desktop app's wallpaper layers push their insets through), never inline (extension CSP).
- **Room mode is a wallpaper.** The room is a full-bleed illustrated image (bundled preset or user-uploaded) with interactive hotspot regions mapped onto it; hotspots open modules as floating overlays on top of the wallpaper. MyRoom's own desktop app is the wallpaper host: it draws the room behind the desktop icons on each monitor and forwards mouse and keyboard to it (docs/COMPANION.md → "Wallpaper mode"). Wallpaper Engine support was dropped in 0.1.15 — it never gives a web wallpaper the keyboard. Hash routing and the relative base stay all the same: the new-tab extension has no server to fall back to `index.html` for a path, and one `dist/` runs wherever it is served from. Users map their own rooms in the built-in editor; the bundled preset (one Study Loft, three hours) ships with hotspots pre-mapped and day/dusk/night artwork (the room can follow the clock — custom wallpapers get per-phase slots or an ambient tint). No 3D engine, no camera travel. The room may also be *clear*: no artwork, the user's own desktop wallpaper behind the modules as glass tiles, a dock or widget cards (`src/features/room/clear`, docs/NAVIGATION_MODEL.md → "Clear mode").
- **Build order:** Foundation → Ideas (the reference module that proves every pattern) → Habits → Tasks → Goals → Quotes. Don't deep-build later modules before Ideas validates the pattern.
- **Testing scope:** automated unit tests for the platform core — registry, runtime modes, storage interface, adapters, manifest validation. Module UI is verified by running the app and observing behavior, not by test suites.

## Stack

Chosen at Phase 1 start (2026-07-11): **React 19 + Vite 7 + TypeScript (strict)** — the architecture is contract-heavy (manifests, storage interfaces, module contracts) and wants compile-time enforcement.

- Tailwind CSS 4 — design tokens live as `@theme` CSS variables in [src/styles/index.css](src/styles/index.css)
- react-router-dom 7 — routes are built from the module registry, never hardcoded
- zustand — app-level UI state (persistence still flows through the storage interface)
- idb — thin IndexedDB wrapper, used only inside the local adapter
- lucide-react — icons
- Vitest + fake-indexeddb — platform-core tests; ESLint 9 flat config

Minimal dependencies, fast loads, local-first responsiveness. A new dependency must earn its weight.

## Commands

Building, releasing and the companion script are explained in [docs/DEVELOPING.md](docs/DEVELOPING.md). The README is for people *using* MyRoom — keep it free of development material.

```powershell
npm run dev      # Vite dev server (http://localhost:5173)
npm run build    # typecheck (tsc -b) + production build
npm test         # Vitest core suite: registry, runtime, storage conformance, settings
npm run lint     # eslint
npm run preview  # serve the production build
npm run companion       # local data server (node companion/server.mjs, port 13180)
npm run desktop:build   # Tauri tray app + NSIS installer wrapping the companion
git tag vX.Y.Z && git push origin vX.Y.Z  # CI builds both downloads and publishes a release
npm run build:mcp       # MCP server for AI agents (docs/AGENT_ACCESS.md)
```

## Expected Shape

One codebase, strict internal boundaries (details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)):

```text
src/app/       shells and shell routing (room, simple, standalone)
src/core/      runtime modes, module registry, storage interface, links, settings, shared types
src/design/    tokens, shared components, layout patterns, motion
src/modules/   ideas/ habits/ tasks/ goals/ quotes/ schedule/ — each self-contained, same internal structure
src/features/  cross-module features that aren't modules (dashboard, search, quick add)
src/adapters/  local (IndexedDB), mock cloud, future real cloud
```

This describes intent, not a boundary — restructure when the code demands it, and update this section and ARCHITECTURE.md when you do.

## Working Files

- `tasks/todo.md` — plan and track major work here.
- `tasks/lessons.md` — when a bug, wrong assumption, or architectural mismatch gets fixed, record the problem, root cause, fix, and prevention rule. Skim it before starting work once it has content.

## How to Work

1. **Simplicity first.** The simplest implementation that achieves the feeling wins. No speculative abstractions — the invariants are the only pre-paid generality.
2. **Minimal change for fixes; bold change for design.** Bug fixes stay surgical. Creative and structural work may be sweeping — keep unrelated code intact.
3. **No guessing.** Read the actual files, specs, and console output. Don't invent APIs or behavior.
4. **Verify by observed behavior.** "It compiles" means nothing for a UI product. Run the app, exercise the affected flows in the runtime modes they touch (standalone and hub if the module supports both), and check the console. Use browser automation to look at it when available.
5. **Reuse before creating.** Check the shared layers before writing a new component, hook, or pattern. If something reusable is missing, add it to the shared layer, not as a local one-off.
6. **Clean as you go.** No stray debug artifacts, no half-migrated patterns left behind.

## Final Check

Before finishing, ask two questions:

- Would a senior engineer consider this clean, modular, and maintainable?
- Does the hub still feel like one calm room you'd want to return to — and is each module still real on its own?

If either answer is no, refine before finishing.
