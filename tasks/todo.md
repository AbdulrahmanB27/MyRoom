# Task Plan

Use this file to track major work.

## Current Priorities

- [x] Lock core planning documents
- [x] Build shared foundation (Phase 1 — completed 2026-07-11)
- [x] Stub all V1 modules (part of Phase 1)
- [x] Build Ideas module as reference implementation (Phase 2 — completed 2026-07-11)
- [x] Build Habits and Day Tracker module (Phase 3 — completed 2026-07-11)
- [x] Build Tasks module (Phase 4 — completed 2026-07-12)
- [x] Build Goals module (Phase 5 — completed 2026-07-12)
- [x] Build Quotes module (Phase 6 — completed 2026-07-12)
- [x] Integrate hub cross-module features (Phase 7 — completed 2026-07-12; cloud sync deferred past V1 by design)
- [x] Polish room mode and simple mode (Phase 8 — completed 2026-07-12). **V1 is feature-complete.**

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

## Completed: Phase 3 — Habits & Day Tracker (2026-07-11)

Per `docs/build-plans/PHASE_3_HABITS_BUILD_PLAN.md`:

- Schema: Habit / HabitEntry (existence = logged, binary V1) / DayLog (color, sleep, note); local date keys via `src/core/utils/dates.ts` (never toISOString)
- Service: toggle logging, day overviews, month calendar data (with single-habit focus), trends (today/7d/30d %, perfect streak that survives an unfinished today, green/red day counts, avg sleep with overnight math, per-habit 30d bars)
- Views: Today (check-off + day color + sleep + note via shared DayEditor), Calendar (month grid, color tint, completion bar, note marker, day click → editable day detail), Habits (create/edit/pause/archive), Trends (stat cards + per-habit bars)
- Widget: today fraction + day color + sleep-logged marker
- 11 service tests (66 total green); verified in browser: full daily loop, calendar, trends, room graph-paper overlay; wallpaper build still packages

## Completed: Phase 4 — Tasks (2026-07-12)

Per `docs/build-plans/PHASE_4_TASKS_BUILD_PLAN.md`:

- Schema: Task (status inbox/planned/active/completed + archived flag, priority 1–5 with labels, dueDate as local date key, projectId, tags) and Project (active/completed + archived)
- Service: quick capture (title is enough), status transitions with completedAt, toggleComplete (reopen → active), Today focus rule (active OR priority ≤ 2 OR due/overdue — nothing else), priority sort (P1 → due date → newest), filters (status/priority/project/tag) + search, project summaries with open/done counts, widget overview (due today incl. overdue, open, critical)
- Views: Inbox (plan/start triage), Today, All (search + filters), Projects (create, cards with counts, detail with open list + completed section + complete/archive project), Completed (reopen), Archived (restore/delete), TaskDetail editor (description, status, priority, due date, project, tags)
- Shared-layer refactors: normalizeTags → `src/core/utils/tags.ts`, TagInput → design system (Ideas updated)
- 12 service tests (78 total green); verified in browser: capture with priority/project, triage, Today focus + overdue badge, complete → Completed, project rollup

## Completed: Phase 5 — Goals (2026-07-12)

Per `docs/build-plans/PHASE_5_GOALS_BUILD_PLAN.md`:

- Schema: Goal (title, vision, active/completed + archived flag, targetDate, priority 1–5, per-goal widgetMode final-goal/next-milestone) and Milestone (goalId, ordered, completed)
- Service: milestone append/reorder (swap, contiguous orderIndex, gap-closing delete), next-milestone derivation, goal summaries sorted by priority, widget featuring the top-priority active goal per its widgetMode, deleteGoal cascades milestones
- Views: Active (cards with progress + next), Roadmaps (all roadmaps inline, check off in place), Completed/Archived, Goal poster detail (display-font title + vision + progress + next, milestone manager, full editor)
- Shared-layer addition: ProgressBar in the design system
- 10 service tests (88 total green); verified in browser: create → roadmap → toggle → poster; cork-board room overlay with live goal card

## Completed: Phase 6 — Quotes (2026-07-12)

Per `docs/build-plans/PHASE_6_QUOTES_BUILD_PLAN.md`. **All five V1 modules are now real.**

- Schema: single Quote entity (text, author, source, theme, occasion, tags, favorite)
- Service: quick save (text + optional author), search across all fields, theme/occasion/tag filters, author sort, theme groups (unthemed last), random surfacing (empty-safe, excludes current so "Another" always changes, optional theme scope, never archived), widget overview with a surfaced quote
- Views: Library (search + filters), Themes (groups → theme detail incl. Unthemed), Favorites, Random (large serif display + Another + Favorite), Archived (restore/delete), detail editor (source, theme/occasion with suggestions, tags)
- Widget now shows a rotating surfaced quote with attribution
- 10 service tests (98 total green); verified in browser: save, theme grouping, Random draw + Another, gallery-wall room overlay

## Completed: Phase 7 — Hub Integration & Cross-Module (2026-07-12)

No prewritten build plan existed; designed from ROADMAP + invariants. Cloud
sync stays out of V1 per CLAUDE.md.

- Manifests gained optional `capabilities`: `search` (full-text over the
  module's items), `resolveItem` (display a link's far end), `quickAdd`
  (one-line capture). All five modules implement them with their own services
- `core/search/globalSearch.ts` fans queries out to searchable manifests
  (per-module cap, throwing modules skipped); registry-free and unit-tested
- Cross-module links: `LinksProvider` (mounted only by hub shells in the
  router, with a shell-aware path prefix) + `LinkedItemsPanel` (core UI
  over the provider). Modules import only core — no registry cycle, and
  the panel renders nothing in standalone (verified). Panel embedded in
  Ideas/Tasks/Goals/Quotes detail views: list, jump to far end, unlink,
  add via cross-module search
- Dashboard: the Phase-1 placeholders became real — live global search
  with grouped results, and a Quick Add dialog (module chips + capture
  line; widgets remount so counts update)
- 6 new tests (linkService, globalSearch) — 104 total green. Verified in
  browser: search hit → idea detail → link to task → open from task side
  (bidirectional), quick-added quote surfaced on its widget, standalone
  isolation, zero console errors

## Completed: Phase 8a — Settings surface (2026-07-12)

Scope decided with the owner: one hub settings page + scoped standalone;
app-level = default shell, full backup/restore, clear-data danger zone;
dark mode deferred past V1; four module prefs wired to real behavior.

- Manifest contract: `settings.fields` (select/toggle declarations) — the
  settings UI renders entirely from manifests; only honored settings are
  declared (per-module `settings.ts` files; dead default keys removed)
- Wired behavior: per-module "Opens on" default view (DefaultViewRoute at
  each module's index route), Habits week start (calendar grid + headers),
  Ideas prompt-helpers visibility, Quotes widget surfacing (random per
  visit vs deterministic quote-of-the-day, tested)
- App settings: default desktop shell honored by HubIndexRedirect; full
  backup (export/import ALL collections in one file — the browser ↔
  wallpaper data bridge); Clear all data behind type-"erase" confirm
- Surfaces: /simple/settings (sidebar entry), /room/settings (overlay via
  the gear control), standalone gear → modal with only that module's
  fields (verified: no app section leaks into standalone)
- 105 tests green; all three surfaces exercised in the browser with
  changes proven live (tasks landing view, Sunday calendar) and reverted

## Completed: Phase 8b — V1 Polish (2026-07-12)

The ROADMAP Phase-8 checklist, closed:

- Room reactivity: new optional manifest capability `roomGlow` — a module
  tints its hotspot with a live color. Habits returns today's day color;
  the outline stays softly visible with a slow pulse (reduced-motion
  safe) even when hints are hidden, and refreshes the moment an overlay
  closes
- Room quick add: a + control on the wallpaper opens the global Quick
  Add over the room; the dashboard overlay gained full parity with the
  simple-mode home (global search, quick add, widget refresh)
- Error handling: shared `ErrorBoundary` design component mounted around
  the simple-shell outlet (keyed per section so leaving a broken module
  clears the error), inside room overlays (the wallpaper always
  survives), and around the standalone module view — verified with a
  deliberate throw in all three shells
- Mobile UX: swept at 375px (home, module views, settings — no
  overflow); hid the chunky scrollbar on the mobile nav rail
  (`scrollbar-none` utility); fixed Modal inheriting the room's light
  ink (quick add over the wallpaper was unreadable)
- Empty states / export-import / console: spot-checked across shells;
  zero console errors through every exercised flow
- Performance: production bundle 139 kB gzip JS + 7 kB CSS; wallpaper
  single-file build 504 kB (146 kB gzip) verified booting from file://
- Docs: MODULE_CONTRACT optional capabilities now lists room reactivity

## Completed: Appearance system — dark mode, auto, daylight + time-of-day wallpaper (2026-07-15)

Owner reversed the earlier "defer dark mode" call and asked for it done
properly, plus auto (system) and daylight (clock) modes, plus a wallpaper
that changes through the day.

- Theme engine: `AppSettings.theme` (light/dark/auto/daylight);
  `src/core/theme/` owns resolution (daylight.ts clock, zustand store,
  `useThemeController` mounted by RuntimeProvider). Applies via
  `<html data-theme>` + `color-scheme`; auto re-resolves on system
  change, daylight on a minute timer; localStorage boot hint in
  index.html kills the flash of wrong theme
- Dark tokens: warm study-at-night palette in index.css (`:root
  [data-theme='dark']`) — near-black warm browns, cream ink, accents
  lifted for dark contrast; shadows deepened; body color transition
- Overlay themes: every room material now has a lamplit dark twin
  (cork, manila, graph paper, notepad, gallery; monitor shared) —
  OverlayFrame picks by applied theme
- Settings: Appearance row in hub settings; standalone gear now always
  opens (Appearance + module fields); Modal scrim fixed for dark
- Daylight wallpaper: `dayPhase` clock (day 7–17, dusk 17–20, night
  20–7); presets ship true day/dusk/night artwork (6 new SVG variants,
  same geometry so hotspots align); customs get optional per-phase
  uploads or an ambient dusk/night tint; `followDaylight` toggle +
  phase preview chips + per-phase upload slots in the room editor
- Verified: 107 tests green (daylight clock unit-tested); headless-
  Chrome CDP sweep — boots light, dark applies instantly + persists,
  standalone shares it, auto follows emulated system live, daylight
  matches the clock, room showed the dusk art at 17:xx, dark habits
  overlay; zero console errors on 11 routes; wallpaper build boots
  from file:// with all 9 artworks

## Completed: V1 close-out — spec gaps, quotes board, durability, PWA (2026-07-15)

Docs audit found one real gap; owner also asked for a daily quotes board
and an answer to "what if the browser clears my data".

- Habits Notes view: the last unimplemented spec promise — timeline of
  every noted day (newest first, color dot + sleep marker, click → day
  detail); new `listNotedDays` service method; Notes tab + route +
  "Opens on" option
- Quotes board: surfaced quote is now pinned-first (one board slot —
  `pinned` on Quote, `togglePinned` replaces the previous pin; pin
  actions on card, detail, Random view) then quote-of-the-day (new
  default; random-per-visit still a setting). Long quotes scale down
  instead of truncating (widget clamps 3→6 lines as size drops; Random
  view steps 2xl→base)
- Durability: boot requests `navigator.storage.persist()`;
  Settings → Your data shows persistence status + usage estimate +
  last-backup date (`AppSettings.lastBackupAt`, set on export)
- PWA: manifest + lit-window icon set (SVG + 192/512 PNG) + offline
  service worker (network-first shell, cache-first hashed assets),
  registered only on production web builds — file:// wallpaper builds
  never register it
- Docs made true: ROADMAP V1 status note, Tasks spec "as built" note
  (no waiting/paused statuses), CLAUDE.md PWA bullet

## Completed: New-tab extension target + habits month visuals (2026-07-15)

Owner: extension should honor "Hub opens in" (default room — already the
default); habits needs progress visuals like the classic spreadsheet
trackers.

- Extension: `npm run build:extension` → `dist-extension/` with an MV3
  manifest (`chrome_url_overrides.newtab`), 16/48/128 icons; docs in
  docs/BROWSER_EXTENSION.md. Extension CSP forbids inline scripts, so
  the theme boot hint moved to `public/boot-theme.js` (classic script —
  works on file:// too; verified); SW registration narrowed to http(s).
  Note: modern branded Chrome removed --load-extension, so headless
  smoke-testing isn't possible — output verified CSP-clean instead
- Habits Trends grew a month section (any month, ‹ › nav):
  `getMonthProgress` service method (habit × day matrix, daily %, goal/
  done/left) + ProgressRing design component (SVG donut) + MonthMatrix
  (the classic tracker wall — habit rows × day squares in habit colors,
  today highlighted, horizontal scroll) + daily bar chart + per-habit
  month analysis (count/total · %). Verified seeded in light + dark

## Completed: Live quote on the room's quote board (roomCard) (2026-07-15)

Owner noticed the room's quote board is static artwork and wanted the
actual quote visible without opening the overlay.

- New optional manifest capability `roomCard`: live text a module pins
  onto its hotspot (`{ text, attribution? }`). Quotes implements it with
  the same pinned-first/daily surfacing as the widget
- RoomShell: `useRoomCards` (same refresh pattern as glows — reloads
  when the wallpaper comes back to the front) + `HotspotCard` renders a
  paper chip centered in the hotspot; font sizes in container-query
  units so it scales with the hotspot, long quotes step down and clamp
- Verified live on the midnight-study board (pin → visible on
  wallpaper); WE crash on interaction diagnosed as the known WE
  "UI hardware acceleration off" Chromium bug (user-side setting)

## Completed: WE screen insets + the Companion (2026-07-16)

Owner's desktop bars covered the wallpaper's edges, and the WE data
problem ("nothing to glance at, no way to add stuff, no sync") got its
real answer.

- WE insets: Top/Bottom inset sliders in WE's properties panel letterbox
  the room into the visible band (RoomShell safe-area padding)
- **The Companion** (docs/COMPANION.md): `npm run companion` — a
  zero-dependency Node server (`companion/server.mjs`) that serves the
  built app at http://localhost:13180 and persists a dumb record store
  to `%APPDATA%\MyRoom\data.json` (debounced atomic writes). All entity
  logic stays in shared client-side entityOps
- New storage adapter `src/adapters/companion/` passes the same
  conformance suite as IndexedDB/memory (test boots the real server;
  +11 tests, 124 total) — invariant intact: view → hook → service →
  repository → storage interface → adapter
- Boot detection (prod only): ping same-origin then 127.0.0.1:13180
  (400ms bound) → companion adapter, else IndexedDB. Extension manifest
  gained localhost host_permissions; settings badge shows when connected
- Verified end-to-end: idea captured in one browser profile landed in
  data.json and appeared in a second profile AND on the file:// wallpaper
  build's quote board (seeded pinned quote via API). WE keyboard input:
  Open from URL → http://localhost:13180
- Remaining for later: Tauri/tray packaging + autostart (memory note)

## Completed: Room fully alive + tracker-wall month + module visibility (2026-07-16)

Owner picked gaps 2/3/4 from docs/VISION_AUDIT.md plus the good parts of
their spreadsheet tracker reference:

- Live clock (gap 3): RoomClock in the dashboard/monitor hotspot (minute
  updates aligned to the minute boundary, cqh-scaled, non-interactive);
  `RoomConfig.showClock` + editor toggle + WE `showclock` property
- Room live state (gap 2): roomCard on the remaining three modules —
  Goals (featured goal's next milestone/vision, title attribution),
  Tasks ("N due today · high priority", silent when clear), Ideas
  ("N ideas to sort", silent when inbox empty). HotspotCard attribution
  is now raw text (quotes carry their own em-dash)
- Habits month visuals (spreadsheet): daily bars tinted by day quality
  (green/red via DAY_COLOR_ACCENT), "Each week" bars (7-day chunks),
  per-habit analysis ranked strongest-first. `MonthProgress` gained
  `dayColors` + `weeks`. Mood/motivation input from the reference was
  deliberately skipped — green/red day + note already covers it without
  violating "keep input light"
- Module visibility (gap 4): `AppSettings.hiddenModules` + zustand
  mirror (`core/settings/moduleVisibility`, controller mounted by
  RuntimeProvider); filters simple nav, room hotspots, both widget
  grids, global search, quick add. Settings → Modules panel. Routes
  stay mounted (deep links work); standalone untouched; WE toggles
  remain separate transient overrides
- Verified: 124 tests, lint clean, seeded scratch companion (port
  13299) + CDP screenshots — room shows clock + all five live objects,
  trends shows tinted/weekly bars + ranking, hiding Tasks removed it
  from nav/hotspots/cards live

## Completed: Desktop app — the companion as a Tauri tray app (2026-07-16)

Owner asked for the Tauri packaging. Machine prep: rustup +
VS 2022 Build Tools installed (winget); cargo on this network needs
`[http] multiplexing = false` in ~/.cargo/config.toml (HTTP2 fetch
errors otherwise).

- `desktop/src-tauri/` — Tauri v2 app: tray icon (Open / Start with
  Windows via tauri-plugin-autostart / Quit), single-instance, window
  at http://127.0.0.1:13180, close-to-tray, NSIS installer (2.1 MB,
  per-user). `npm run desktop:build` / `desktop:dev`
- `desktop/src-tauri/src/server.rs` — the record store in Rust, a
  deliberate mirror of companion/server.mjs (same routes/status codes/
  data file, CORS, debounced atomic writes, SPA static fallback from
  bundled dist resources). Port busy → rides on the running companion.
  Contract changes must touch BOTH servers + src/adapters/companion/
- Smoke-tested against an isolated APPDATA: ping identity, static
  serving, PUT/GET round-trip, id-mismatch 400, debounced data.json on
  disk, DELETE → empty. Node companion restored afterwards
- Docs: COMPANION.md desktop section (run ONE autostart, not both);
  CLAUDE.md commands

## Completed: Honest live cards + fullscreen overlays (2026-07-16)

Owner realized hotspots are regions over arbitrary artwork, so cards
pretending to be part of the picture break on custom wallpapers. Chose
(from their options) the badged-chip direction over disabling:

- HotspotCard redesigned as an explicit MyRoom chip: module icon +
  accent top border on the paper — reads as app UI on ANY wallpaper
  instead of imitating artwork it may not match. Quotes keep their
  em-dash attribution; stat cards get plain attributions
- New `showLiveCards` room setting (default on): editor "Live cards"
  toggle + WE `showcards` panel property (transient), independent of
  the clock toggle
- Room overlays gained a fullscreen toggle (Maximize2/Minimize2 in the
  frame header) — panel for a glance, fullscreen for deep sessions;
  per-overlay, not persisted
- Verified via scratch companion + CDP: badged cards on all five
  objects at night phase, fullscreen = viewport width, cards toggle
  hides chips but keeps the clock. (Side effect caught: batch-2's test
  left `hiddenModules:["tasks"]` in scratch data — the visibility
  feature doing its job, cleared via API)

## Completed: Window weather, dark editor dropdowns, card defaults (2026-07-17)

Owner approved lean weather, wanted it in the preset windows (not
full-screen), zero cost when off, and flagged the editor's light
dropdowns clashing with dark rooms:

- WeatherLayer: rain/snow particles falling inside per-preset window
  rects (skylight / loft glass / library window — measured from the
  SVGs); custom wallpapers get a sparse full-scene fallback. CSS-only
  animation (top + sway keyframes), negative delays for instant
  mid-flight scatter, `prefers-reduced-motion` hides it, and OFF
  renders no DOM at all — literally zero cost
- Modes: off / rain / snow / auto. Auto polls Open-Meteo (keyless, no
  account) every 15 min at configured lat/lon; unreachable network
  degrades to no effect. Config on RoomConfig; editor Select + lat/lon
  inputs; WE panel combo + latitude/longitude text properties
  (per-axis merge so WE's single-property pushes don't clobber)
- Select gained tone="dark" (button + popup + active row); the room
  editor's preset picker, hotspot dropdowns, and weather select use it
  — no more white pills on dark rooms
- Live cards now default OFF on custom wallpapers (on for presets)
  until explicitly toggled — addresses "would look out of place on
  custom art" without losing the feature
- Verified via scratch companion + CDP: rain clipped to the skylight
  (45 drops, 1 region), snow variant, weather-off leaves zero DOM,
  Open-Meteo reachable, editor chrome fully dark

## Completed: One weather system, per-preset conditions, cards retired, mobile lock (2026-07-17)

Owner: double rain on midnight study; wants more conditions with
per-wallpaper fitness (never sun over the midnight study, rain as its
default); retire live cards; basic mobile; asked about no-database sync.

- Baked animated rain stripped from all three midnight-study SVGs; the
  preset now declares `weather: { regions, supported, default: 'rain' }`
  so the study still rains by default — through the ONE live system,
  replaced whenever another condition is active
- New kinds: thunderstorm (denser rain + double lightning flash),
  cloudy (blurred drifting clouds), sunny (soft warm glow). Per-preset
  `supported` lists (no sun on midnight study; customs = particle kinds
  only); unsupported picks clamp to the preset default. Editor dropdown
  only offers what fits + "Default (Rain)" label; WE combo carries all
  + clamps app-side. Auto maps WMO codes to all five kinds
- Live cards retired per owner: `LIVE_CARDS = false` in RoomShell keeps
  the whole roomCard pipeline dormant (not deleted); editor toggle, WE
  property, and config field removed. Still live: glow, clock, weather
- Mobile: room routes bounce to /simple below 768px; Room nav button
  hidden on mobile — the phone lives in simple mode
- Companion `--lan` flag (bind 0.0.0.0): phone on the same Wi-Fi uses
  http://<pc-ip>:13180 — multi-device sync without any database
- Verified via scratch companion + CDP: default rain (45 drops, no
  cards, clock), editor options minus Sunny, sunny→rain clamp, thunder
  flash, 3 clouds, mobile redirect + hidden Room button

## Completed: Wi-Fi sharing toggle in Settings + fullscreen rebuild (2026-07-18)

Owner wanted LAN sync without commands, and fullscreen still looked
stretched (the extension bundle carries its own UI copy — rebuilt).

- Companion API `/api/lan`: GET state+urls, POST toggles, persists to
  `%APPDATA%\MyRoom\companion.json`, and live-rebinds the Node server
  (close → closeAllConnections → listen on the new host). CLI `--lan`
  is now a per-run force; `companion:install -Lan` writes the config
  (launcher stays plain so the UI toggle survives restarts)
- Settings → Your data → "Share on this Wi-Fi": toggle + the exact
  addresses another device opens + trusted-network warning. Desktop app
  (Rust) reads the same config at startup and serves /api/lan with
  `restart: true` (tiny_http binds once); UI shows the restart note
- Verified: off→on rebind reachable at the real LAN IP, UI toggle off
  → LAN dark, localhost uninterrupted, settings row rendered
- Real companion restarted on the new server; extension + wallpaper
  packages rebuilt (fullscreen center fix included)

## Completed: Paste wallpapers, movable editor bar, no boot flash (2026-07-18)

- Room editor accepts Ctrl+V: a pasted image/video becomes the custom
  wallpaper through the same handleUpload path (aspect measured, video
  size cap); hint text mentions it
- Editor toolbar can flip top ↔ bottom (ArrowUpDown button) so it never
  blocks hotspots near an edge
- RoomShell paints a calm blank until the stored config arrives —
  killed the new-tab flash of the default preset artwork and of the
  clock when it's disabled
- Verified via CDP: synthetic ClipboardEvent paste applied a PNG as
  the wallpaper; bar measured near-bottom after flip; throttled fresh
  document load with stored custom+no-clock config → preset never
  painted, clock never painted, custom arrived

## Active: Schedule module (time log + ideal day), sleep moves in (2026-07-19)

### Task
Sixth module: Schedule — track where every hour actually went, define an
ideal day, see the gap. Sleep tracking moves out of Habits into it.
Owner decisions: off by default (less confident) but built with full
feature respect; sleep leaves Habits entirely.

### Goal
A time *log*, not a calendar: paint hours with category brushes, per
day-type ideal templates, actual-vs-ideal balance. Zero reminders,
events, or imports. Entry must stay under a minute per day (paint +
copy-yesterday + fill-from-ideal + incompleteness is fine).

### Design
- Data: `schedule.categories` (name, color, `system: 'sleep'` marker),
  `schedule.days` (date, `slots: (categoryId|null)[24]`, sleepStart/
  End/Quality — times preserved from Habits), `schedule.templates`
  (dayType weekday|weekend, slots). Seeded on first use: Sleep (system)
  + Deep work + Leisure.
- Sleep rule: times are stored + auto-painted into the day column
  (majority-of-hour cells, literal clock hours of that calendar date);
  explicit paint wins over sleep fill; re-setting sleep clears only its
  own previous cells. Fill helpers (copy yesterday / fill from ideal)
  fill empty cells only.
- Views: Day (paint column + sleep panel + fill helpers + coverage),
  Week (7×24 read-only, click day → Day), Ideal (paint the two
  templates), Balance (actual vs ideal hours per category, last 7
  days + avg sleep), Categories (manage).
- Off by default: `ModuleManifest.defaultEnabled?: boolean` +
  `AppSettings.shownModules` opt-in list; effective hidden = stored
  hidden ∪ (default-off not opted in). Store consumers unchanged;
  Settings toggle writes both lists. Standalone /schedule unaffected.
- Migration (core, one-time, flag in settings scope 'migrations'):
  copy sleep fields from `habits.day-logs` → `schedule.days` + paint;
  collection names pinned as strings (core never imports modules).
  Legacy sleep values stay dormant on old day-log records.
- Habits after: DayLog loses sleep fields; SleepInput deleted; trends
  avg-sleep stat, calendar hasSleep, widget sleepLogged, notes moon
  chip all removed; sleep tests move to schedule.

### Files
- New: `src/modules/schedule/**` (schema, repository, service, hooks,
  5 views + layout, PaintColumn/CategoryPalette/SleepPanel, widget,
  settings, manifest, service tests), `src/core/storage/migrations.ts`,
  `docs/modules/SCHEDULE_MODULE_SPEC.md`.
- Changed: core types (manifest, settings), moduleVisibility, registry
  test, SettingsView, RuntimeProvider, RoomEditor targets, modules
  index, habits (schema/service/views/widget/tests), index.css tokens,
  CLAUDE.md/MASTER_INDEX/ROADMAP/VISION_AUDIT/HABITS_MODULE_SPEC.

### Verification
- [x] npm test — 142/142 (18 new: schedule service, migration,
      visibility)
- [x] Lint (0 errors) + build clean
- [x] CDP, 18/18 checks: default-off nav, settings opt-in + reload
      persistence, standalone while hidden, category seeding, drag
      paint, sleep auto-paint (8 cells + tail rule), ideal templates,
      fill-from-ideal, week grid, balance math + avg sleep, dashboard
      widget, room editor target, Habits stripped of sleep, migration
      on seeded legacy data

### Outcome (2026-07-19)
Shipped as designed. Two extra finds during verification:
- **Service worker was caching /api data** (pre-existing, serious):
  cache-first on every same-origin GET froze companion reads after the
  first session and duplicated records on writes. Fixed (sw skips
  /api/, cache bumped to v2, `cache-control: no-store` on both
  servers). Recorded in lessons.md.
- Headless CDP input outside the ~800px viewport is silently dropped —
  scroll targets into view before dispatching drags (test-side only).

## Completed: Freeform hotspots, agent access, celebrations (2026-07-19)

Post-Schedule batch, all owner-requested:

- **Quad hotspots** — per-hotspot "free corners" toggle turns a region
  into a draggable quadrilateral so angled posters stop needing a tacky
  box. `RoomHotspot.quad?` is optional with x/y/w/h kept as its bounding
  box, so presets and saved rooms are untouched; the room clips hit
  testing to the quad and draws an SVG polygon glow.
- **MCP server** (`tools/mcp/server.ts`, `npm run build:mcp`) — MyRoom
  as 14 typed tools for an AI agent, running the real module services
  over the companion adapter. See docs/AGENT_ACCESS.md.
- **Firefox-valid extension zip** — the build writes
  `dist-extension.zip` itself (manifest at the archive root, forward
  slash entries); hand-made zips failed both ways.
- **Editor chrome stays on screen** — hotspot chip rows moved to a
  stage-level layer clamped to the VISIBLE room (the stage overflows
  when the wallpaper is cropped), flipping below when there's no room
  above.
- **Celebrations** — a confetti burst on completing a task or checking
  off a habit, from the control you clicked, in module accent colors.
  `src/design/motion/confetti.ts` (canvas, self-removing, no
  dependency); `AppSettings.celebrations` defaults on with one switch
  in Settings; silent on un-completing, when off, and under
  prefers-reduced-motion.

Verified live for each: 9 checks (quads), 18 (MCP), 6 (chip clamping,
three aspect ratios), 10 (confetti, incl. room overlays).

## Completed: Sync password for Wi-Fi sharing (2026-09-18)

Owner-requested: "not an account, just something so it knows which
devices to sync to." One shared secret gates the companion's LAN API;
same-PC callers (wallpaper, extension, local tab, MCP) stay exempt
because the WE wallpaper can't type. See docs/COMPANION.md → "The sync
password".

- **Servers** — `companion/server.mjs` and its Rust mirror gained the
  same contract: bearer password on every remote `/api/*` call (401),
  `/api/ping` reports `auth: local|ok|required|off`, `/api/lan` is
  host-only (403), generated `xxxx-xxxx` codes (8–64 printable ASCII if
  chosen), per-address throttle after five wrong guesses, sharing-off
  shuts paired devices out at once, malformed JSON → 400. Also an
  Origin/Host gate closing a pre-existing hole: any website open on the
  host could read and rewrite the dataset through CORS `*` + loopback
  trust; now only the companion's own pages, `file://`, and extensions
  may talk to it, and rebindable DNS names are refused.
- **Client** — `companionDetect` keeps the password in memory + local
  storage, boots into `features/companion/CompanionUnlock` when a
  companion answers `required`/`off`, distinguishes wrong / unreachable
  / sharing-off, and says "password changed" when a saved one goes
  stale; Settings shows password + New on the host and a "Forget
  password" row on remote devices. `/api/lan` and ping live in
  `adapters/companion/companionApi.ts` so the adapter dir holds the
  whole wire contract.
- **Fixed on the way** — `crypto.randomUUID` and `navigator.clipboard`
  don't exist on plain-http origins (a phone at `http://192.168…`):
  shared `core/utils/uuid.ts` and `clipboard.ts` fallbacks. `--lan`
  no longer persists itself; `install.ps1 -Lan` merges config and
  prints the password.

Verified live: 33 auth tests (Node, incl. real LAN-interface remote
suite), 6 Rust unit tests, 18 contract checks against the desktop
exe, and the phone flow in the browser (wrong → right → write an idea
→ rotate → "changed" prompt), wallpaper from `file://` through the
gate. Rejected reviewer asks: a test-only `isLocal` seam, a
"use local companion instead" fallback (the origin gate forbids it by
design).

## Completed: Desktop app runs the room as a live wallpaper (2026-09-18)

Owner-requested: "running in the background as a wallpaper, almost
exactly like Wallpaper Engine, desktop icons over it." The Tauri app
was a popup window; now `desktop/src-tauri/src/wallpaper.rs` puts one
borderless window per monitor into the `WorkerW` layer Explorer spawns
behind its icon view (message 0x052C; on 24H2+ the WorkerW is a child
of Progman and appears a beat after the message — the lookup retries),
passes the taskbar strip as the room's insets, and forwards input.

Two dead ends worth remembering: posted `WM_MOUSE*`/`WM_KEY*` messages
reach none of WebView2's three Chromium windows (verified with page
listeners over a DevTools port — nothing arrives), and a page served by
another PC's companion can't probe the local one (the origin gate). The
working route is WebView2's in-process DevTools protocol
(`CallDevToolsProtocolMethod` → `Input.dispatchMouseEvent` /
`Input.dispatchKeyEvent`), which is trusted input. Low-level hooks
decide what to forward: bare desktop only (Explorer's list view asked
via LVM_HITTEST cross-process), left button/moves/wheel, keys while the
desktop is foreground — withheld from Explorer while a room text field
has focus. Tray gets "Run as wallpaper" (default on, `companion.json`
`wallpaper`); the window waits in the tray.

Follow-ups the same day: icons hidden left everything dead (Explorer
hides only the icon list; its host `SHELLDLL_DefView` still covers the
desktop — now counts as bare desktop). A PowerDock strip covered the top
of simple mode: the inset band moved from RoomShell to a
`WallpaperFrame` around every shell, insets grew to four sides, and
Settings gained **Wallpaper margins** (per edge, on top of what the
host reports). App settings now nudge sibling windows of the same
origin (`storage` event) so a margin set in the desktop window lands on
the wallpaper live. Tray → **Wallpaper on** picks monitors, so others
can stay with Wallpaper Engine.

Second round (owner feedback): Caps Lock/Ctrl+A were broken by the
hook swallowing modifier keys (see lessons.md); monitor toggling fell
back to the window because re-attach reused labels of windows still
closing (labels now carry a generation, hot-plug refreshes the list);
two PCs "with the same password" did not sync because a password is
the key to one room — a companion can now *follow* another PC's room
(relay with the password; both servers, `companionFollow.test.ts`).
Power, Wallpaper-Engine style: pause behind fullscreen/maximized/lock
via WebView2 hide + TrySuspend (0 ms CPU, renderer ~1 MB), reduced
motion on battery, weather rewritten to transform-only animations, the
typing window created on demand instead of kept warm. Tray gained
"Performance". A review pass (three lenses) then fixed: relay loops
(A↔B / self-by-name — stamped requests, ping's `following`, chains
refused), the Rust relay holding its mutex across the exchange, IPv6-first
resolution, remote callers of a follower (409), helper-thread leaks on
re-attach (generation-scoped), the icon hit-test blocking the hook
(SendMessageTimeout), AltGr and dead keys, Caps Lock tracked before the
foreground check, maximized-on-a-taskbarless-monitor classed as
fullscreen, battery state lost on reload, phantom drags from a missed
release (buttons read from the system), margins padding non-wallpaper
windows (host-only), the margin fields disabling mid-save, the frame
remounting shells, dialogs ignoring the band (CSS vars), will-change on
every particle, and room config / data changes not reaching the
wallpaper (a cross-window change feed). The wheel mystery resolved as
touchpad gestures bypassing low-level hooks entirely: with icons hidden
the layer now sits above Explorer's icon host and takes input natively
(see lessons.md). Same round: no overscroll bounce, a room-toned band,
insets tracked live, monitor shape changes re-attach, freeze-first
pausing (deep suspend after 5 min), autostart on first run and
crash-restart via the Windows restart manager.

Verified live: layer parented under Progman's WorkerW behind
SHELLDLL_DefView at 2880×1800 with insets 38/48; PrintWindow capture
shows the room with icons over it; icon hit-test right for icons and
bare room; a probe through the real forwarding code clicked the Ideas
hotspot, focused its capture field (typing=true) and typed "hi⏎" — the
idea landed in the companion. Real-mouse/keyboard hook path left for
the owner to try (their window covered the desktop).

Then the owner's desktop went blank after the first cover: the DevTools
`frozen` lifecycle state hides the page and `active` never re-shows it
(lessons.md). The freeze is a debugger breakpoint now (last frame
stays, 0 ms CPU, verified by PrintWindow captures across covers, a
covered reload and a 90 s pause), the deep unload is opt-in (tray →
Performance → *Free its memory after 5 minutes covered*), and both
companions tolerate a BOM in `companion.json` — a hand edit had wiped
the sync password through the read-fails-then-save path.

Then nothing on the wallpaper could be clicked: native input never
worked at all — WebView2 discards real input once its window is
parented into the desktop (lessons.md), and the earlier "verification"
had only exercised the forwarding code, never a real click. Native mode
is gone; everything goes through the hooks again, verified with
injected mouse and keyboard input against the exposed desktop (hotspot
click opens Ideas, wheel scrolls, typing lands in the capture field).
Touchpad two-finger scrolling stays unavailable and is documented as
such.

Touchpad scrolling then came back the other way round: instead of
giving the room the window under the pointer, give that window to a
catcher of our own — an empty, all-but-invisible Win32 window per
monitor above the icon view, which replays what it catches into the
page. Verified: the exact message a gesture produces scrolls the room;
a mouse notch still scrolls once, not twice; hovering an icon or
pressing any button makes the catcher report "not here", so icons,
drags, the desktop menu, clicks and typing all behave as before
(injected click opened Ideas, injected keys typed into the capture
field). Two traps on the way, both in lessons.md: a layered window at
alpha 0 is not hit-tested at all, and `GetAsyncKeyState` does not know
about a press at hit-test time — the hook's own button mask does.

Then three follow-ups from the owner: typing had stopped (the catcher
was `WS_EX_NOACTIVATE` and swallowed the activation a desktop click
carries, so the desktop never came to the front and the keyboard hook
held its keys — lessons.md), the monitor choice did not survive a
monitor being switched off and on (it was stored as `\\.\DISPLAYn`, a
slot Windows re-hands-out; it is the panel's device id now), and rooms
that went black stayed black (an uncovered room is now asked every 5 s
whether it is there, woken after 12 s of silence and reloaded after 30
— verified by killing a layer's renderer and watching it come back).

Installing on a second PC meant Node, Rust and the VS Build Tools
(`npm run desktop:build` failed there with "cargo metadata … program not
found"). Now `.github/workflows/release.yml` builds the installer on
GitHub's Windows runners when a `v*` tag is pushed and publishes it as a
release under one fixed name, so the README's
`releases/latest/download/MyRoom-setup.exe` link is a permanent one-click
install. The README leads with that link and says in plain words what the
companion script and dev server are for. Verified the workflow's steps
from a fresh clone (`npm ci` → `npm run desktop:build`).

Round 0.1.1: the release publishes three downloads (MyRoom-setup.exe,
MyRoom-extension.zip, MyRoom-wallpaper-engine.zip) under fixed names;
the README is user-only (development material moved to
docs/DEVELOPING.md; .gitattributes keeps dev files out of release source
archives). The laptop's freezing/brown wallpaper was leftovers, not the
release (lessons.md): an old install, a login entry on the dev build and
the Node companion serving the repo's dist. Also: a page that booted
without a companion now keeps listening and reloads onto it when it
appears (Wallpaper Engine at login), and Windows starts the app with
`--autostart` so it stays in the tray when the wallpaper is off.

Sync redesign (0.1.2): Settings → Sync with This PC (name + labelled
addresses), Share this room (live in both servers; desktop app: one-click
firewall allowance via UAC), and Join another PC's room (finds sharing
PCs on private networks and Tailscale; reasons with advice on failure;
following view says whether the other PC answers, why not, and takes a
changed code in place). Diagnosis in lessons.md. New endpoints: GET
/api/discover, POST /api/firewall; /api/lan, /api/ping and /api/follow
extended (docs/COMPANION.md). Reviewed for security before release
(redirects, bounded reads, virtual adapters, Tailscale scope, elevated
helper paths).

Follow-up, not in 0.1.2: the origin gate lets `Origin: null` through to
every endpoint, for the `file://` wallpaper — but a sandboxed iframe on
any website sends `null` too, so a page open in a browser on the host PC
could read or change the data through the local companion. Needs a
wallpaper-only proof (e.g. a per-install token the wallpaper build
carries) before `null` can be refused elsewhere.

0.1.3: typing on the wallpaper again (a click on the room leaves no
foreground window; the key gate now follows "the room has the keyboard"
— from a left press on it until a press elsewhere or another window in
front — and keeps those keys from Explorer). Tasks is Today / Later
instead of Inbox / Today (lessons.md), and every module's home tab stays
reachable when "Opens on" changes. Keyboard shortcuts across the app.

Clear mode (in progress, 2026-10): the room can step aside for the
owner's own Windows wallpaper (Spotlight, cycling) — Settings → Room →
Background → Clear, the modules as glass tiles (where the hotspots are,
draggable in the editor), a dock on a chosen edge, or live widget cards.
Docs: NAVIGATION_MODEL.md → "Clear mode", DESIGN_SYSTEM.md → "Glass",
COMPANION.md → "The desktop picture".
- [x] Room config fields + `readClearSettings`/tile geometry (unit tests),
  `roomConfigStore` (Settings, editor and hints write through it)
- [x] `GET /api/desktop-picture[/image]` in both servers (local only,
  never relayed; Node tests + Rust tests), `useClearBackdrop` +
  `ClearBackdrop` (see-through / picture with crossfade / quiet;
  `<html data-backdrop>`; a "no picture" answer is believed only twice
  in a row — Windows rewrites the file in place)
- [x] Glass tokens + `glass` utility, `WidgetShell variant="glass"`,
  tiles / dock / cards, RoomShell's clear branch (no weather, phases or
  scrim polling), `RoomControls` shared by both looks
- [x] Settings → Room (`RoomStyleFields`, live through the store, a status
  line saying what's behind the modules), the editor's clear toolbar and
  `ClearEditorSurface` (drag + arrow-nudge tiles, Reset tiles), the
  illustrated room's editing moved verbatim into `RoomStageEditor`
- [x] Wallpaper Engine `roomstyle` property, the `seethrough` push it
  answers to, the `boot.js` hint (a clear room boots see-through)
- [x] `useRoomStage` follows its container (a callback ref): the room's
  loading blank has none, so the stage was never measured for presets of
  the default's aspect — the art fell back to stretching over the box
- [x] Review fixes: the dock folds to icons on short/narrow screens and
  is capped to the room box; failed pictures retry, only settled reads
  are `immutable` (both servers); glass re-points module accents and
  shows faded text at full strength; two-tone focus ring on glass; the
  editor honours Wallpaper Engine's Room style and normalizes its dirty
  check; Settings tells an older or silent companion from "no picture";
  `sniffImageType` reads any Uint8Array; widget cards are named
- [x] Desktop app: transparent WebView2 background on the wallpaper
  layers + `seethrough: { value: true }` pushed with the insets; the
  screen check's navy "no frame" colour can't show there any more;
  Spotlight must keep cycling (BackgroundType 3) across detach/restore
  (shipped in 0.1.5 with the self-repairing wallpaper and the quoted
  login entry)

0.1.6 — the owner's list after living with 0.1.5 (2026-10-08):
- [x] Drafts: anything typed and not saved survives leaving — record
  editors (`useDraftedForm`), capture fields (`useDraftState`), the day
  note, habit and step fields; `DraftNotice` with Discard; Escape just
  leaves kept work (`useUnsavedEscape({ kept })`)
- [x] Tooltips: every native `title` on a control became `data-tip`
  (they never showed on the wallpaper); ambiguous controls say what they
  do; tips wrap
- [x] Tasks: today's progress bar (view + widget), `todayProgress`
- [x] Goals: percent progress; steps nest into sub-steps without limit
  (`parentId`, services/steps.ts, `StepList`)
- [x] Habit editor: the shared field's `w-full` no longer beats a
  caller's width (`setsWidth`)
- [x] Widgets refresh in place (`useWidgetValue`) — no reset animation
  when backing out of a module
- [x] Wallpaper black after standby: straight to the re-attach on the
  first look (`ladder_jump`), learned cures, cooldown lifted by a cure,
  window-tree evidence in the log
- [x] Typing that stops until the app is reopened: hooks re-installed
  after standby and when raw input shows they missed keys or presses
  (input watch), focus emulation, the heartbeat's key check (counts only)
- [x] Right-click spelling in the wallpaper's text fields: the page says
  what is under the pointer (`myroomHost` binding), the right-click goes
  to the page, Windows' spell checker suggests, the page draws the menu
- [x] Desktop icons usable when shown: bare desktop is Explorer's, room
  content is kept from the icon view (`data-desktop`, `press_owner`) —
  but the owner found they still weren't (2026-10-10): the press logic
  was right, the catcher ate every press. Working in 0.1.7, below
- Known, not from this work: an injected right-click on bare desktop
  shows no Explorer menu, in 0.1.5 as well (seen 2026-10-09); and MyRoom
  vanished overnight Oct 8–9 with nothing logged while its login entry
  disappeared — both explained in 0.1.7

0.1.7 — the owner's answers to 0.1.6 (2026-10-10):
- [x] Right-click on the desktop with MyRoom on showed no Windows menu
  (with it off it did): the catcher took every press — "not here" from
  `WM_NCHITTEST` only passes a press to windows of its own thread. The
  catchers now step aside (click-through) over bare desktop and icons,
  decided from the hover before any press; a right-click on a card opens
  the desktop menu through the catcher's `WM_CONTEXTMENU`
- [x] The same fix makes desktop icons work with the wallpaper on —
  verified on the owner's desktop with the icon view shown for a moment:
  a click on an icon selected it (Explorer's selection count 0 → 1), a
  click on bare desktop cleared it, a card still opened its module. The
  owner may still want more here (hover, drag-and-drop onto the room):
  come back when they ask
- [x] "MyRoom vanished overnight" was not MyRoom: both times it had been
  started from a shell inside the Claude app (testing, installing) and
  died with that app's own update (Claude 2.31226.0.0 at 00:13 on Oct 9,
  2.31226.1.0 at 20:33; MyRoom's last lines 23:59 and 20:32:57). Install
  and restart the owner's copy outside that shell (WMI)
- [x] Its login entry was never in the real registry: a shell inside the
  Claude app sees a private copy of HKCU\…\Run that still had it, while
  Explorer (and MyRoom opened from the Start menu) saw none — the
  `run=none` lines. Windows' Oct 2 sign-in ran Edge, MathWorks,
  SmartConnect and Lenovo, never MyRoom. Start with Windows is now kept
  in companion.json (`startWithWindows`) and the entry rewritten at every
  start while it is on. (The 0.1.5 "quotes" theory was wrong: the path
  has no spaces.)
- [x] The duplicate-seeding fix (boot-time writes converge, below) merged
  from the other session's worktree
- [x] Review (two agents) fixes: the icon probe only where the desktop is
  under the pointer (`desk_spot`), a last look once the pointer rests
  (`look_again_soon`), Task Manager's "off" left alone but never stored
  as the wish
- Known limits of the merged fix, none worse than before it: a merge
  import replaces records with the same id, so a backup's settings
  scopes, Schedule starter categories and ideal days now take the place
  of the dataset's own (before: they sat side by side as copies); an
  older backup (UUID seeds) imported into a fresh dataset still leaves
  two sets of starter categories, since the folds ran at its first boot;
  the fold also merges a category the user made with exactly a starter's
  name and colour. Following another PC never merges, so it's untouched

0.1.8 (2026-10-10): release builds had stopped at `npm ci` since 0.1.2 —
the lock file lacked two packages bundled in Tailwind's wasm fallback.
Fixed; `npm run check:lock` before every tag.

0.1.9 — the owner's next list (2026-10-10/11):
- [x] Calendar module (asked for as a countdown that always shows on the
  wallpaper, then "a calendar module that encompasses that"): events on
  a day or several, all day or timed, repeating weekly/monthly/yearly;
  Month, Upcoming, Countdowns, Archived; a capture bar that reads dates;
  the card counts down to the nearest or a pinned event; on by default
- [x] Clear-mode cards: Free placement, drag to reorder on either side,
  cards per monitor ("same on every screen" or "each screen its own")
- [x] Drag to reorder habits, goals, goal steps and tasks (tasks while
  their list is in My order) — one shared `useDragReorder`
- [x] A task added to Today gets today's date (editable). Left undone it
  reads "Overdue · Yesterday" the next day. In 0.1.9 Later pushed an
  arrived date to tomorrow; from 0.1.10 it clears it (the owner,
  2026-10-14: a shelf, not a snooze)
- [x] Typing on the wallpaper stopping (still, mostly on the laptop): a
  window that kept the keyboard through the click — likely an app
  running as administrator, whose keys no hook of ours hears — is now
  taken from; the log names the program and its rights next time
- [x] Delete in Archived froze on the wallpaper: browser confirm/alert
  boxes replaced by in-page dialogs; WebView2's script dialogs disabled
- [x] Joining another PC can add this PC's own room to it (or set it aside
  as before); "Add this PC's own room to it" while following
- [x] The phone "not loading": a phone paired with a PC that follows
  another got 409 on everything — it now shows "This room moved" with a
  link to the room's own PC
- [x] Clock face: Segoe UI Variable Display, light (was Palatino)
- [x] Clear mode: the dock can auto-hide like the taskbar; *Neutral*
  glass (colourless smoke, white ink) beside light/dark
- [x] Black, then brown, after sleep (2026-10-14): the re-attach that
  cures a black layer crashed the app (Tauri webview calls from WebView2
  callbacks on the main thread — now through `relay`), and the restarted
  page asked a sleeping PC's room for its settings once and stayed a
  blank brown (now retried, with a note while it waits). See
  tasks/lessons.md
- [x] (0.1.10) A PC that follows another carries on when that PC is away:
  a copy of the room (followed.json), writes queued, sent as soon as it
  answers — field by field (a field both changed goes to the newer;
  fields that belong together move as one: companion/coupled-fields.json;
  lists of records by id), a delete wins over an edit, a record made on
  both sides fills in rather than overwrites — then refreshed whole;
  Settings → Sync says how many changes wait. Both servers, with tests
  (Node: companions stopped, restarted, re-joined by name; Rust: the same
  over HTTP, `catch_up` driven by hand), and verified live with the app.
  Reviewed in three rounds (a four-lens workflow, then two focused ones,
  every finding re-checked by a skeptic); every confirmed finding fixed
  or documented (see tasks/lessons.md). Habit check-ins, day notes and schedule days are now
  created under their natural key (one record per day)
- [x] (0.1.10) Later on a task whose date has arrived clears the date
- [x] (0.1.11) Black after sleep behind maximized windows: a covered layer
  is looked at through its own window after a wake (tasks/lessons.md)
- [x] (0.1.12) Started almost 5 min after sign-in (Explorer's startup
  queue): a Task Scheduler log-on task starts it within seconds. Covered
  layers also looked at every 10 min and after a GPU-process loss
- Verified live on two throwaway companions (scratch data): calendar
  countdown and card, Today dates, My order by keyboard and by pointer
  drag, the in-page delete dialog (Escape keeps, Delete deletes), merge
  on join and again while following, cards reorder / Free / saved, the
  clock font, habit order on the checklist. Not verifiable here: a real
  second monitor, a real phone
- [x] (0.1.13) One room, drawn well: the Study Loft (day, dusk, night on
  one geometry; scripts/study-loft.mjs generates the SVGs byte for byte)
  replaces the three presets; a room saved on a retired preset reads as
  the loft with its own hotspots; all eight modules have a hotspot
- [x] (0.1.13) A new room starts clear, on the glass dock
  (firstRoomConfig); rooms that were ever saved keep what they had
- [x] (0.1.13) UI overhaul from a four-lens audit (scratch findings, 135
  items): a shared foundation (focus ring, three AA ink tiers, danger and
  success apart from module accents, an 11px floor, real disabled/done
  buttons, tabs and tooltips that never widen a phone page, Switch,
  SettingRow, SegmentedControl, ColorSwatches, DetailToolbar, TitleField,
  LoadingState, undo toasts), then every module, shell, Settings and the
  room/clear mode on top of it; one sans face (Plus Jakarta Sans, bundled)
  and no serif anywhere; tooltips on glass are glass
- [x] (0.1.14) In-page date and time pickers (DateField, TimeField,
  Popover) replace every native input — the native popup is a separate
  window that fails in the wallpaper layer
- [x] (0.1.14) Calendar: long events with a progress bar (detail, Under
  way, day panel, widget); repeats on several weekdays, every N weeks or
  months, the Nth or last weekday, until a day or N times; Delete this
  one / the whole series
- [x] (0.1.14) Folders for tasks and ideas (projects and collections
  under one user-facing name): group by folder, fold, colour, move,
  '#Folder' in quick add; Delete is its own action in every module
- [x] (0.1.14) Home is a dashboard: each module's key number (insight
  Stat) and insight panel from the shared charts, widgets at a glance
- [x] (0.1.14) Room: Set time of day (follows the clock / day / dusk /
  night), a version of your own wallpaper for each hour, hotspots of any
  shape, no key text in tooltips or the sidebar
- [x] (0.1.14) Desktop: a wholly black wallpaper re-attaches at once, no
  window shows before its page has painted (the brown), and the room
  takes the keys when the desktop comes to the front

## Completed: Boot-time writes converge across surfaces (2026-10-08)

Fresh datasets got Schedule's defaults seeded once per surface and the
`migrations` marker written more than once. Every boot-time write now
converges: fixed natural-key ids through `create(input, { id })`
(seeds, ideal templates, settings scopes, migrated days), single-flight
boot migrations with one flag write per run, and two idempotent
migrations folding existing copies. See tasks/lessons.md (2026-10-08).

- [x] Reproduced in tests first (memory adapter; `{ ...storage }` as a
  second surface), then fixed; conformance covers `create` with an id
  on memory, IndexedDB and companion
- [x] `updatedAt` on the monotonic clock (same-ms updates sorted older)
- [x] Verified live: four app frames booting at once on a fresh
  companion dataset → 3 categories, 2 templates, 1 marker; a copy of
  the owner's data.json → only the inert July marker copy removed

## Completed: Wallpaper Engine support dropped (0.1.15, 2026-11-11)

The owner's call: Wallpaper Engine never gives a web wallpaper the
keyboard, and MyRoom's own desktop app is the wallpaper now.

- [x] Gone: `build:wallpaper`, scripts/make-wallpaper.mjs, vite's
  single-file mode (vite-plugin-singlefile), the release's WE zip,
  docs/WALLPAPER_ENGINE.md (its room-setup guide moved to
  docs/NAVIGATION_MODEL.md → "Setting up the room"), and the WE panel's
  overrides (theme, artwork, room style, module toggles, clock, weather,
  UI scale) — `src/core/we` is no more
- [x] The desktop app's push path renamed for what it is: the page's
  desktop-host bridge, `window.myroomHostProperties` (public/boot.js →
  src/core/desktop/hostProperties.ts; wallpaper.rs `host_push`)
- [x] Hash routing and the relative base kept (the extension needs them)
- [ ] 0.1.16: drop the bridge's old name, `wallpaperPropertyListener`,
  on both sides — boot.js's alias and `host_push`'s fallback (kept one
  release so a 0.1.14 app and a 0.1.15 page still reach each other)

## Completed: Study Loft 3D — a second preset, in three dimensions (2026-11-16)

The owner asked for another preset wallpaper: 3D, interactable, more
immersive than the drawn loft, never the default, and free when unused.

- [x] `scripts/loft3d/build.py` (Blender, headless): the loft from code,
  two lightmap atlases packed by our own shelf packer, diffuse light
  baked per hour on the GPU, `loft.glb` + `loft.json`, hotspot outlines
  printed for the preset
- [x] `src/features/room/scene3d`: unlit materials (drawn texture ×
  baked light, crossfading between hours), sky and three depths of
  skyline, weather outside the glass, dust, steam, the string of lights,
  the wall clock's hands, this month on the calendar
- [x] Pointer parallax, hover brightening, the camera turning to the
  open module's object; hotspots and the monitor's clock are the room's
  own elements, riding at their objects' depth (`data-room-anchor`)
- [x] Lazy: `RoomSceneLayer` is the only import in the main bundle; the
  chunk and the folder's files load only for a room on this preset.
  30 fps at rest, still on reduce-motion / battery, stopped when hidden
  or under a full-screen module
- [x] Still pictures of the scene as the preset's art (editor, loading,
  no-WebGL fallback); `?poster=<hour>` to make them
- [x] Tests (presets), docs (CLAUDE.md, NAVIGATION_MODEL, ARCHITECTURE,
  DEVELOPING, README)
- [ ] Not seen yet on the real desktop wallpaper (the installed app
  serves its own bundled page): check input forwarding moves the camera
  and the room survives a freeze/thaw there, at the next desktop build

## Completed: the 3D loft's objects are the modules; the new tab's dock (2026-11-16)

The owner, on first seeing Study Loft 3D: "make it so you zoom in and
look at the thing physically for each section. The dashboard would open
on the screen and I'd look at it from there, the calendar would zoom
into the calendar. You are allowed to redesign models to fit that. And
if possible I want them to show the stuff even when not zoomed in." And:
"either remove or fix clear mode for the browser extension".

- [x] The model redesigned round *faces* (`FACES` in build.py →
  `loft.json`, their outlines at rest → presets.ts): every module a flat
  sheet or screen big enough to read from across the room — the quote's
  frame, a card on the cork board, a planner under the clock (Schedule),
  the calendar's page, the habit clipboard, a bigger monitor, a taller
  to-do pad, a sketchbook leant on the wall (Ideas). The camera closer
  and tighter (4.3 m, 53°) so they are; the sheets' textures stationery
  only; plants moved out of every face and out of the camera's way
- [x] At rest each face carries its module's own manifest widget
  (`RoomFaces`, a lazy chunk; `faces.ts` lays a box on four points):
  the page's elements, in perspective, multiplied into the lit paper
  (added on the screen). The monitor: the time and the modules'
  `roomCard` lines — the dormant live-card pipeline, used where it fits
- [x] Opening a module: the camera travels to its face (~1.1 s, exact on
  arrival) and the module's panel lies on it (`roomScene.ts`: the scene
  says where; `RoomOverlay` opens there; `RoomScene` lays it in
  perspective on the way). Wide faces give the full view; a small
  window runs the sheet off the bottom; full screen, switching and
  closing as before
- [x] Reduce motion: a cut instead of a journey. No WebGL: the widgets
  on the still picture from the preset's own numbers, the usual panel
- [x] Clear mode in the new tab, found by loading the built extension
  against the owner's own room (clear, dock on the top edge, auto-hide
  on): a bare desktop picture and no way in. The dock now auto-hides
  only on the desktop wallpaper (`useHosted`, hostProperties.ts)
- [x] Tests (faces, presets), docs (CLAUDE.md, NAVIGATION_MODEL,
  ARCHITECTURE, DEVELOPING, BROWSER_EXTENSION, MODULE_CONTRACT, README)
- [ ] Still not seen on the real desktop wallpaper: besides input
  forwarding and freeze/thaw, check there that the widgets blend into
  the canvas (WebView2) and the camera's journey holds its frame rate

## Completed: the 3D room after the owner used it — text, objects, the cat, uploads (2026-11-16)

Asked for, after opening it in their own browser (Firefox): "All of the
text is cut off. The plant model is moving weirdly. The cat should do
something when clicked. There doesnt have to be boxes around the
objects anymore like in the 2d mode. Just clicking the object should be
enough to take you to it. Also make the uploading for this 3d mode
different, make it have to meet all the requirements of having
clickable objects and a readable form and whatever else is necessary.
Separate unrelated quick fix, margins shouldnt sync between devices."

- [x] The text: Gecko draws text in pieces under any transform with
  perspective in it. Faces are placed there by the nearest affine
  transform (`quadTransform`, faces.ts), each a layer of its own, no
  blend mode. Seen right in a real Firefox window (PrintWindow)
- [x] The plant: the sill cactus shared the swaying leaves' material;
  it has its own now, and the leaves sway less. Same lightmap layout
  (build.py prints a fingerprint), so nothing was baked again
- [x] The cat: a body, a head and a tail of its own; clicked, it lifts
  its head, swishes its tail and gets three hearts
- [x] No boxes: the objects are what is clicked (`objectAt`, a ray into
  the scene); the one under the pointer lights and says its name. The
  hotspots stay, bare, as the keyboard's buttons; the editor shows a 3D
  room's picture with its objects named and nothing to draw
- [x] Uploading a 3D room is a check (docs/CUSTOM_3D_ROOM.md): one
  .glb, a camera, an `hs_<module>` object per module, a flat
  `face_<module>` on each, every face readable from the camera, light
  enough to run all day — each answered for the file, with what to
  change; *Use this room* only when all are met. `modelCheck.ts` draws
  the model once from its own camera and measures it there, and keeps
  the pictures, outlines and faces as the room (`RoomConfig.customRoom`).
  `modelScene.ts` draws it (the loft's camera and frame loop, shared:
  `cameraRig.ts`, `frameLoop.ts`). A starter room is a download in the
  dialog (`scripts/room3d/template.py`)
- [x] What is written on an uploaded room's faces is dark on a light
  surface and light on a dark one, measured at each hour — found when
  the starter room's sheets went dark at night under dark ink
- [x] Margins: each device's own (`localStorage`), never in the shared
  settings; the old shared ones are taken over once
- [x] Posters retaken; tests (model file and names, presets, margins);
  docs (CLAUDE.md, NAVIGATION_MODEL, ARCHITECTURE, DEVELOPING, COMPANION,
  README, CUSTOM_3D_ROOM)
- [ ] Not tried with a model made by hand in Blender's UI (only the
  script-built starter and variants of it broken on purpose), nor with a
  heavy one: the limits (24 MB, 500k triangles) are judgement, not
  measurement
- [ ] Still not seen on the real desktop wallpaper (WebView2): object
  clicks through the catcher, the cat, an uploaded room

## Completed: two more rooms in 3D, built the loft's way (2026-11-16)

Asked for: "make a couple more preset options for 3d wallpapers because
those are harder to import and make" (concept images from Codex offered,
"if needed"; not needed — Cycles previews at each hour did that job).
And: "Schedule should be on by default".

- [x] One pipeline for any room: `scripts/loft3d/build.py` split into
  `scripts/room3d/` — `kit.py` (parts, shapes, charts), `build.py` (the
  commands, `--room`), `rooms/loft.py` (its own lines, untouched: the
  rebuilt loft has the same layout fingerprints, model size and
  manifest as before), `rooms/common.py` (the modules' objects and the
  usual props, for the rooms after it). `build` now also checks that
  every face is seen whole from the camera; `spots` prints the preset's
  lines without building
- [x] One scene for any room: `loftScene/Sky/Textures` became
  `bakedScene`, `windowView`, `drawnTextures` — what a room has (lamps,
  glows, a screen) and how it looks by the hour come from its
  `room.json`; textures are drawn the first time a room uses them; the
  window's view is a kind of scenery (`city`, `forest`, `sea`), each
  three layered pictures and a sky per hour
- [x] Pine Cabin 3D: pine boards, a beam with lights strung under it, a
  wooden window on firs and snow peaks (a lit cabin across the valley),
  a lantern, firewood under the desk, the cat on the sill; snow falls
  unless other weather is chosen
- [x] Seaside Studio 3D: sea-blue walls over white boards, an arched
  window with a fanlight on the sea (a headland and its lighthouse,
  sails, the harbour's roofs), a model boat, a rattan lamp, bunting
  with small lights, an oak desk on white trestles
- [x] Schedule on by default (manifest); an install that switched it
  off keeps it off
- [x] The owner found the seaside "doesn't work": it was in the list
  before its light and still pictures existed (tasks/lessons.md). Made
  whole; and the bake now caps its scale at 32 times an atlas's median
  and smooths the grain out of dim light (the seaside's plain wall
  showed both)
- [x] Presets through one helper (`room3d`), tests for all three,
  still pictures, docs (DEVELOPING → "The 3D rooms", ARCHITECTURE,
  NAVIGATION_MODEL, README, CLAUDE.md, CUSTOM_3D_ROOM, Schedule's spec)
- [ ] Not seen on the real desktop wallpaper (WebView2), like the rest
  of the 3D work

## Completed: every module an app of its own (2026-11-16)

Asked for: "I'm thinking of allowing every module to be downloadable
standalone as a PWA". Two steps: shortcuts on MyRoom's own install, then
each standalone module installable by itself.

- [x] `tools/pwa`: the registry read from its source (`registry.ts`),
  app icons drawn from each module's lucide icon on its accent, PNG
  written in the build (`icons.ts`), manifests and pages (`apps.ts`),
  the Vite plugin for build and dev (`plugin.ts`)
- [x] Step 1: MyRoom's manifest gets a shortcut per standalone module,
  in registry order (`./#/tasks`); the hand-written part moved to
  `tools/pwa/hub.webmanifest`
- [x] Step 2: `tasks/index.html` + `tasks/manifest.webmanifest` + icons
  per module; the bundle boots straight into the module
  (`src/core/pwa/moduleApp.ts`, the one-module router in
  `src/app/router.tsx`); one quiet install action in the standalone
  shell (`src/core/pwa/installPrompt.ts`)
- [x] `public/sw.js`: each page kept under its own address
- [x] Both companions answer a module's folder with its page and send
  `/tasks` on to `/tasks/` (Node `handleStatic`, Rust `static_answer`,
  a test each)
- [x] Extension build leaves all of it out (`--mode extension`)
- [x] Seen in Chromium against `npm run preview`, the dev server and the
  Node companion: both manifests parse with no errors and nothing keeps
  either from being installed, `/tasks/` opens Tasks, the install action
  shows and goes once asked, the page works offline, a task added there
  is in the hub
- [ ] Not done: an actual install on this PC (it adds an app to Windows),
  so the shortcut menu on a real icon and the installed window were not
  looked at. Not seen on a phone. The desktop app needs a release before
  `http://localhost:13180/tasks/` works on an installed copy.

## Completed: Reminders (2026-11-16)

Opt-in notifications for what is due. Decided with the owner: the app
plans in the page and rings from the desktop app, refreshing unseen when
no page is awake; one morning notification (09:00) with tasks and the
day's events; an event 15 minutes ahead of its start; a habits nudge at
20:00; per device, off by default.

- [x] `capabilities.reminders` on the manifest, validated by the registry (`registry.getReminders()`)
- [x] Tasks, Calendar and Habits declare theirs (`src/modules/*/reminders.ts`), each with tests
- [x] `src/features/reminders`: the pure plan (`plan.ts`, tested), the planner mounted by both hub shells, the `#/reminders` page the app opens unseen, Settings → Reminders
- [x] Desktop app: `reminders.rs` (plan kept in `reminders.json`, raised once by id, the unseen refresh, Windows toasts, the `myroom:` link a click arrives by) and the `/api/reminders` routes, this PC only; the store counts its writes (`rev`)
- [x] Browser without the app: the page raises its own while open (Web Notifications, one raising tab)
- [x] Docs: COMPANION.md → "Reminders", MODULE_CONTRACT.md → E4, the three module specs, README, DEVELOPING.md

Verified on Windows with a development build on scratch data: the
morning notification, the habits nudge and an event's (exactly 15
minutes ahead) appeared on screen; a real click on one opened the
window at the event; each id was raised once across two restarts and
with a wallpaper layer, the window and a browser page all live. In a
browser against the Node script: raised once on switching on, nothing
again after a reload or in a second tab.

Not done, on purpose: a reminder of an event's or a task's own (one lead
time serves all); snoozing; reminders in standalone module pages; a tray
item. Not verified: an installed (release) build — the dev build raises
under its own identity — and two monitors' wallpaper layers at once (one
monitor here).

## Completed: the installer asks whether to install the 3D rooms (2026-11-17)

Asked for: "is it possible to make you choose whether you want them or
not from the installer during the installation process? On by default"
— "them", when asked: the 3D rooms only.

- [x] The installer's first page, *Choose what to install*: **3D rooms**,
  ticked unless it was unticked last time (`desktop/src-tauri/windows/hooks.nsh`;
  the choice in `HKCU\Software\myroom\MyRoom`). Unticked, every
  `dist\wallpapers\*-3d` folder is removed after the copy; a setup with
  no pages does what was chosen before
- [x] The app offers and shows only the rooms that are there
  (`installedRooms.ts`): the editor's list, and a saved room on a
  missing one falls back to the first preset
- [x] Tried: the hooks compiled into a stand-in installer and driven
  through its own window (ticked, unticked, remembered, silent); the app
  against a production build with the folders taken out; the real
  installer built
- [ ] The real installer has not been run (it would install over the
  owner's own MyRoom): the page inside Tauri's template is compiled, not
  seen

## Completed: lamps and pens, a dock over your windows, updates, the gap at the top (2026-12-11)

Asked for, in one message: 3D rooms that answer ("clicking the pen cup
should swirl the pens… turn on and off the lamp"), fewer live displays
("the ideas can just be the pile and the number… the schedule module can
just be the clock"), the gap at the top of the screen with the margins
at 0, margins not syncing, "a shortcut to bring up the dock over other
screens so that I can quickly jot something down", "an auto updater?".

- [x] **Things and lamps** in the three baked rooms (`things.ts`,
  `lamps.ts`; `thing(...)`, `lamp(...)` in `scripts/room3d/kit.py`):
  pens, mug, plants, pine cones, shells, bunting, boat — and every lamp
  on a switch, its light baked by itself. All three rooms re-baked
- [x] **Ideas are a box and a number, the Schedule is the clock**
  (`roomCount` on the manifest; `count` faces)
- [x] **Sheets can be read after dark**: a reading light on them and
  blacker ink — in 0.1.20 their small print was lost at night
- [x] **The gap**: Show desktop puts PowerToys' dock behind the desktop
  and Windows keeps its 48 px reserved. A strip now counts only while its
  bar can be seen (`edges.rs`), with a switch for other apps' bars
- [x] **Margins** were this device's own since 0.1.20; the one way left
  they came from another PC — the one-time take-over — is closed
- [x] **The dock over your windows**: Ctrl+Alt+M (`dock.rs`, `DockShell`)
- [x] **Updates** (`updates.rs`, Settings → App → Updates)
- [x] **The repository stays private** (owner, 2026-12-11), so the app
  fetches updates through the GitHub sign-in `gh` has on that PC —
  found and fetched 0.1.20, as if it were 0.1.19
- [ ] Not seen: a real update installing itself (the next release
  will be the first), the dock on two monitors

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
