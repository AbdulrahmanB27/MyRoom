# Vision Audit — 2026-07-16

The owner's original planning synthesis (`PRODUCT_VISION_AND_FEATURE_AUDIT.md`,
drafted before any code existed) audited against the shipped codebase, checkbox
by checkbox, section by section. Verified against the actual code — schemas,
presets, views — not from memory.

Marks use the document's own vocabulary:

- `[x]` complete · `[-]` partial · `[ ]` missing · `[N/A]` deliberately not
  pursued · `[Changed]` replaced by a better design (noted why)

**Verdict up front:** the shipped product matches or exceeds the vision in
every core area. All five modules are deeper than specced in places (pinned
quotes, month matrix, day-phase artwork), and the platform grew surfaces the
plan never had (browser extension, the Companion and its desktop app).
The honest gaps are listed at the end — most are small, none are structural.

---

## §1 Product Vision

- [x] The app feels like one coherent personal workspace.
- [x] Each major feature is deep enough to feel like its own app.
- [x] Users can use only the modules they need. — *Standalone routes deliver
  this fully; and since 2026-07-16 Settings → Modules hides any module from
  the hub (§13).*
- [x] The product is useful for personal use even before commercialization.
- [x] The app avoids feeling like a shallow collection of mini-tools.

## §2 Core Principles

- [x] Common actions are fast. — *Quick capture everywhere, global quick add,
  one-click module entry.*
- [x] Optional detail is available without being required.
- [x] The themed interface does not slow down normal use.
- [x] Modules are internally complete.
- [x] The app can evolve without treating old documentation as law. —
  *CLAUDE.md codifies "principles fixed, details fluid"; docs updated with
  every deliberate departure.*

## §3.1 Hub Room Mode

- [x] No unnecessary movement is required to reach tools.
- [x] Each module is accessible with one primary click.
- [x] Interactive objects are visually understandable. — *Hover glow, optional
  always-on hints.*
- [x] Hit areas are usable, especially on touch. — *Hotspots are user-drawable
  regions (can exceed the visible object); mobile defaults to simple mode
  entirely, which is the stronger answer for touch.*
- [x] The room does not become a navigation maze.

## §3.2 Simple Mode

- [Changed] The monitor opens simple mode. — *The monitor opens the dashboard
  overlay (widgets + global search + quick add) over the wallpaper; simple
  mode is one click away via a persistent room control. Deliberate: leaving
  the room to check widgets defeated the room.*
- [x] Simple mode exposes every important feature available in room mode.
- [x] Simple mode is fast enough for daily use.
- [x] Mobile users are not forced to use a shrunken desktop room. — *Mobile
  always opens simple mode.*
- [x] Users can switch between room and simple modes easily.

## §3.3 Standalone Module Mode

- [x] Each supported standalone module can launch directly. — */ideas, /habits,
  /tasks, /goals, /quotes.*
- [x] Standalone modules do not require the hub.
- [x] Standalone modules include their own navigation and settings. — *Gear →
  modal with Appearance + that module's fields only (verified: no app section
  leaks in).*
- [x] Core functionality is equivalent between standalone and hub modes.
- [x] Standalone data can be exported and later imported into the hub.

## §3.4 Wallpaper Mode

- [Changed] A dedicated wallpaper entry point or build exists. — *First a
  single-file Wallpaper Engine build; since 0.1.15 the desktop app is the only
  wallpaper host — it loads the room route (`#/room`) behind the desktop icons
  (docs/COMPANION.md → "Wallpaper mode"). Wallpaper Engine support was dropped:
  it never gives a web wallpaper the keyboard.*
- [Changed] Wallpaper Engine can load the scene without broken asset paths. —
  *Superseded with the above: the desktop app serves the same `dist/`.*
- [x] Wallpaper mode limits expensive rendering. — *No canvas/render loops at
  all; static DOM + CSS. The desktop app freezes the room under fullscreen
  apps and maximized windows, and quiets it on battery.*
- [x] Personal information can be hidden from the wallpaper. — *Settings →
  Modules hides a module from the hub, wallpaper included.*
- [Changed] Clicking a wallpaper element can open or focus the main app. —
  *Clicking opens the module overlay in place: the wallpaper IS the full app,
  and with the Companion it shares live data with every other surface. The
  desktop app forwards the keyboard too, so typing works on the wallpaper.*
- [x] Wallpaper mode is treated as an ambient dashboard, not the only
  interface.

Compatibility goals not covered above: local assets [x], serverless routing
(hash router, relative base — the extension needs it) [x], lower-FPS tolerance
[x], screen insets [x] (the desktop app's taskbar strips plus Settings → App →
Wallpaper margins), works without cloud [x] (local-first; Companion optional).

## §4 Reactive Office Theme

- [x] Window lighting reacts to time. — *Presets ship true day/dusk/night
  artwork; customs get per-phase slots or ambient tint; `daylight` theme mode
  follows the clock.*
- [x] Monitor clock is live. — *Added 2026-07-16: minute clock centered in the
  dashboard hotspot; editor toggle.*
- [Changed] Module objects show useful live state. — *Built for all five
  (roomCard chips), then retired by the owner 2026-07-17: text chips never
  sat right over arbitrary artwork. What remains live on the wallpaper:
  the habits day-color glow, the monitor clock, and ambient weather. The
  roomCard pipeline stays dormant behind `LIVE_CARDS` in RoomShell.*
- [x] Hover animations make objects easier to understand.
- [x] Ambient motion does not interfere with productivity.
- [x] Reduced-motion behavior exists. — *`prefers-reduced-motion` honored in
  the shared styles (glow pulse, transitions).*

## §5 Core Module Set

- [x] Ideas, Habits & Day Tracking, Tasks, Goals, Quotes — all five real.

## §6 Ideas

- [x] Ideas can be captured in seconds. — *Quick capture bar on every list
  view, Enter to save.*
- [x] Full details can be added later.
- [x] Categories, tags, and collections exist. — *Collections are first-class
  entities with counts.*
- [x] Search covers idea content and metadata.
- [x] Ideas can be pinned, completed, and archived.
- [x] Completed and archived states are separate. — *Status lifecycle
  (inbox/active/completed) is independent of the archived flag.*
- [x] Prompt-copy helpers exist. — *8 templates built from stored idea context,
  preview + one-click copy; visibility is a module setting.*
- [x] Ideas work in standalone and hub modes.
- [x] The room object shows useful idea state. — *`roomCard` (2026-07-16):
  "N ideas to sort" when the inbox has items; silent when clear.*
- Related ideas: [x] possible — the link system permits same-module links, so
  idea ↔ idea works from the Linked Items panel.
- Optional next-steps/risks/use-cases fields: [Changed] — covered as prompt
  templates (risks, use cases, step-by-step plan) instead of stored fields.

## §7 Habits & Day Tracker

- [x] Habit input is binary by default. — *Binary only in V1, per the "keep
  input light" principle; frequency kept as data for future types.*
- [x] Today's habits can be logged quickly.
- [x] Green/red/neutral day tracking exists.
- [x] Sleep can be logged. — *Bedtime + wake time ('HH:MM', overnight math),
  quality 1–5, all optional.*
- [x] Daily notes exist. — *Plus a Notes timeline view of every noted day.*
- [x] Monthly calendar view exists. — *Color tint, completion bar, note
  marker, day click → editable detail, single-habit focus.*
- [x] Individual habit filtering exists. — *Calendar focus mode, per-habit
  trends bars, month matrix rows, per-habit month analysis.*
- [-] Sleep-only and day-color-only views exist. — *No dedicated views; the
  calendar shows colors and Trends shows sleep averages, but there's no
  sleep-history view and no sleep↔day-color / sleep↔completion correlation
  anywhere.*
- [x] Useful summaries and trends exist. — *Streaks, 7d/30d rates, green/red
  counts, month donut + daily bars + habit×day matrix. Not built: success by
  weekday.*
- [x] The module works in standalone and hub modes.
- [x] The room object previews today's state. — *Day-color glow, live. (Color
  only — completion % and streak are in the dashboard widget.)*

## §8 Tasks

- [x] Inbox capture exists. — *Replaced in 0.3 by Today / Later: a task is
  added straight onto Today (or Later); there is no triage step.*
- [x] Today view exists. — *Since 0.3 one rule decides: `active` is Today,
  `planned` is Later until its date arrives; priority never moves a task.*
- [x] Priority scaling exists. — *P1–P5 with labels, exactly as envisioned.*
- [x] Project-specific tasks exist. — *Projects with open/done rollups,
  complete/archive.*
- [x] Completed and archived are separate.
- [x] Search and filters exist. — *Status, priority, project, tag.*
- [x] Task entry is quick.
- [x] The module does not force unnecessary calendar complexity.
- [x] The module works in standalone and hub modes.
- [x] The room object previews today's work. — *`roomCard` (2026-07-16):
  due-today count + high-priority note; nothing due, nothing shown.*
- Waiting/Cancelled statuses: [N/A] — deliberately trimmed (recorded in the
  Tasks spec's as-built note).
- Subtasks, recurring, templates, batch edit, focus mode: [ ] — deliberately
  deferred, still on the table.

## §9 Goals

- [x] Goals can be created with a clear final vision. — *Vision statement
  shown large on the poster.*
- [x] Roadmaps and milestones exist.
- [x] Milestones can be reordered and completed. — *Contiguous ordering with
  gap-closing delete.*
- [x] The poster can show final goal or next milestone. — *Per-goal
  `widgetMode`. Custom display text: not built.*
- [x] Goal progress is understandable. — *Derived from milestone completion.*
- [x] Completed and archived goals are retained.
- [x] Goals can link to supporting modules. — *Tasks, ideas, quotes, habits
  via the shared link system.*
- [x] The module works in standalone and hub modes.
- [x] The room poster updates with real goal data. — *`roomCard`
  (2026-07-16): the featured goal's next milestone (or vision) with the
  goal title as attribution.*
- Extra envisioned fields (why-it-matters, definition of success, obstacles,
  area of life, linked-quote display): [-] — vision covers the "why"; the
  rest stayed out to keep V1 light.

## §10 Quotes

- [x] Quotes can be saved with author attribution.
- [x] Source, theme, occasion, and tags are supported.
- [x] Search covers quote text and metadata.
- [x] Favorites exist. — *Plus pinned (one board slot, pin wins over daily).*
- [x] Random quote surfacing exists. — *Random view with "Another"
  (never repeats current), plus quote-of-the-day as the widget default.*
- [x] The room displays a real saved quote. — *Live `roomCard` on the quote
  board: pinned-first, then daily.*
- [x] Quick quote add exists. — *Global quick add.*
- [x] The module works in standalone and hub modes.
- [-] Random by theme / by occasion. — *The service supports theme-scoped
  random, but the Random view exposes no theme/occasion picker.*
- Personal-notes and language fields: [ ] — not in the schema.

## §11 Optional / Future Modules

- [ ] Gym planner — future, unstarted (roadmap "later phase").
- [x] Schedule — **built 2026-07-19**, as a time log + ideal-day
  comparison rather than the calendar-shaped "schedule manager" once
  sketched (see docs/modules/SCHEDULE_MODULE_SPEC.md). Ships off by
  default; sleep tracking moved here from Habits.
- [ ] Review & reports — future; **the most valuable unbuilt thing** (weekly
  report combining tasks/habits/sleep/goals/ideas — all the data it needs is
  already stored locally).
- [-] Journal — daily notes + the Notes timeline cover the light case; a
  deeper journal module remains future.

## §12 Module Interconnections

- [x] Cross-module links go through a shared link system.
- [x] Modules do not import each other's internals.
- [x] Missing modules do not break linked modules. — *Registry-driven; the
  Linked Items panel renders nothing in standalone.*
- [x] Linked items can be opened from details. — *Panel embedded in
  Ideas/Tasks/Goals/Quotes detail views; bidirectional.*
- [x] The hub provides clear value beyond being a launcher. — *Global search,
  global quick add, links, dashboard, one shared dataset.*
- [-] Habit links — *goals can link to habits (habits are searchable), but
  Habits has no detail surface showing its incoming links.*

## §13 Module Installation / Optional Extensions

- [x] Modules can be enabled or disabled. — *Settings → Modules (2026-07-16):
  per-module hub visibility. Hidden modules leave nav, hotspots, widgets,
  search, and quick add; data and standalone pages stay.*
- [x] Standalone modules and hub modules use the same core implementation.
- [x] Module installation state is saved. — *`AppSettings.hiddenModules`.*

## §14 Custom Module System

- [x] First-party modules follow a standardized manifest. — *Validated at
  registration; capabilities are opt-in (search, quickAdd, resolveItem,
  roomGlow, roomCard).*
- [x] The system can discover modules without hardcoding each one. — *Hub,
  routes, settings, search, editor targets all derive from the registry.*
- [Changed] Room objects driven by module metadata. — *The wallpaper pivot
  made objects part of the artwork; hotspot targets come from the registry
  and users map regions in the editor. Better fit for real wallpapers.*
- [x] Storage namespaces prevent interference. — *`module.collection` naming.*
- [ ] Module-builder app — future direction, architecture leaves room.
- [-] User-created modules validated safely before loading. — *Manifest
  validation exists; sandboxing third-party code does not (not needed until
  user modules exist).*

## §15 Runtime & Storage Model

- [x] Standalone modules work without a backend.
- [Changed] Hub data can sync through the backend. — *V1 decision: no
  accounts, no cloud. The Companion (local Node service, files in
  `%APPDATA%\MyRoom`) now gives every surface one shared dataset — sync
  without a backend. The adapter seam (mock-cloud, StorageKind) keeps the
  Cloudflare path open.*
- [x] Modules use a shared storage abstraction. — *view → hook → service →
  repository → storage interface → adapter; three adapters pass one
  conformance suite.*
- [x] Data can be exported. — *Full-hub export and per-module standalone
  export.*
- [x] Data can be imported safely. — *Format validation, merge mode.*
- [x] Offline / temporary network loss handled. — *Local-first by
  construction; PWA service worker for offline boot.*
- [x] Sync state is understandable. — *Settings badge shows companion
  connection; persistence status + usage + last backup shown.*

## §16 Platform Targets

- [x] Web app is responsive.
- [x] PWA installation works. — *Manifest, icons, offline SW, persistent
  storage request.*
- [-] Android path / iPhone path. — *The path is PWA install from the same
  codebase (defined, consistent with "no separate implementations") but not
  yet exercised on real devices.*
- [x] Mobile uses the same module logic.
- [x] Wallpaper build derived from the same web codebase.
- Beyond the plan: browser extension new-tab (Chrome + Firefox-compatible
  manifest), the Companion desktop service, and a packaged Tauri desktop
  app (tray + autostart + installer) wrapping the same store.

## §17 Global Features

- [x] Global search exists. — *Fans out to searchable manifests, grouped
  results, throwing modules skipped.*
- [x] Global quick add exists. — *Module chips + capture line, in simple mode
  and on the wallpaper.*
- [x] Global and module settings are separated.
- [x] Notifications. — *Opt-in reminders (2026-11-16): the morning's
  tasks and events, an event ahead of its start, habits still open in
  the evening — declared by the modules, raised by the desktop app
  (docs/COMPANION.md → "Reminders").*
- [-] Installed-module state manageable — wallpaper only (see §13).
- Time/date format settings: [ ] — not built; nothing has needed them yet.

## §18 Design Language

- [x] Room, simple mode, and standalone modules feel related.
- [x] Modules remain visually distinct. — *Accents match the envisioned
  palette: Ideas amber, Tasks blue, Habits green, Goals purple, Quotes rose.*
- [x] Design is calm and personal rather than corporate.
- [x] Accessibility does not depend on using the room.
- [x] Reduced motion exists.
- [x] Mobile layouts are intentionally designed. — *375px sweep; mobile nav
  rail; mobile defaults to simple mode.*
- Dark mode: exceeded the plan — light/dark/auto/daylight, lamplit dark
  variants of every room material.

## §19 Performance

- [x] App loads quickly. — *139 kB gzip JS + 7 kB CSS.*
- [x] Room rendering does not block module workflows.
- [x] Hidden views do not keep render loops active. — *There are no render
  loops.*
- [x] Wallpaper mode respects performance limits. — *504 kB single file,
  146 kB gzip.*
- [Changed] Modules load independently. — *One small bundle beats per-module
  code-splitting at this size; revisit only if the bundle grows.*
- [x] Mobile performance is acceptable.

## §20 Commercialization

- [x] The app is valuable for the owner regardless of monetization.
- [Changed] Standalone modules distributed independently. — *Settled: one web
  app, standalone as routes, no per-module builds. Distribution slicing is a
  later commercial decision, not an architecture gap.*
- [-] Optional modules without clutter — depends on §13 enable/disable.
- [x] Data portability protects user ownership.
- [x] Commercial features do not weaken local-first use. — *There are none.*

## §21 Multi-Agent Development

- [x] Shared task tracking (`tasks/todo.md`) and lessons (`tasks/lessons.md`)
  exist and are genuinely used.
- [N/A] active-agents.md, handoffs/, decisions.md, file claims — development
  has been single-agent; the two live artifacts have been enough. Revisit
  only if parallel agents actually happen.

## §22 Documentation Philosophy

- [x] All five audit items — this is the project's strongest habit: docs are
  updated in the same commit as deliberate departures (monitor→dashboard,
  Tasks statuses, PWA decision, wallpaper pivot, Companion, this audit).

## §23 Non-Goals and Cautions

- [x] Every caution held. Hub owns no module logic; the room never became a
  game; daily tracking stayed light; there is no backend at all — the
  Companion is narrower than even the cautious backend scope (one shared
  sync password for Wi-Fi sharing, no accounts, no sync protocol, a dumb
  record store with all logic client-side).

---

## The Gap List (what's genuinely not done)

Ordered by how much daily value each would add. *(2026-07-16 update: the
original items 2, 3, and 4 — room live state, the clock, and module
enable/disable — are done, and the daily bars now carry day-quality colors.)*

1. **Review / weekly report layer** — the one big unbuilt vision item. All
   the data (tasks completed, habit rates, green/red days, sleep, milestones,
   ideas captured, quote of the week) is already local; it's a read-only
   module — no new storage, pure synthesis.
2. **Random view theme/occasion scope** — service already supports it; UI
   picker missing.
3. **Sleep correlation + success-by-weekday trends** — the analytical tail
   of the Habits vision (day-color-tinted daily bars now cover the basic
   quality↔completion read).
4. **Quotes personal-notes field** — small schema + editor addition.
5. Gym, journal depth, custom modules, module builder,
   cloud sync — deferred by explicit decision, in the docs. (Schedule
   left this list on 2026-07-19 — it shipped; notifications on
   2026-11-16, as reminders.)
