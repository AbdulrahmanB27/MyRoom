# Lessons Learned

Use this file to capture recurring mistakes, root causes, and prevention rules.

## Lesson Template

### Problem
What went wrong.

### Root Cause
Why it happened.

### Correct Solution
What fixed it.

### Rule
How to avoid repeating it.

---

Add new lessons below this line.

## Same-millisecond entity creation broke "newest first" ordering (2026-07-11)

### Problem
Two ideas captured in the same millisecond got identical `createdAt`
timestamps, making "newest first" sorting unstable — caught by an Ideas
service test that expected the second capture to be latest.

### Root Cause
`newEntity` used `new Date().toISOString()` directly; Date has
millisecond resolution, and batch creation (imports, quick captures,
tests) easily lands multiple entities in one millisecond.

### Correct Solution
A monotonic creation clock in `src/core/storage/entityOps.ts`: if the
current time is not strictly after the last issued creation timestamp,
bump by 1 ms. Every adapter inherits the fix because timestamping lives
in the shared entity ops, not in adapters.

### Rule
Never use raw wall-clock time as an ordering key for created records;
route all entity timestamping through the shared `newEntity` helper so
ordering guarantees hold platform-wide.

## Module scripts don't load from file:// (Wallpaper Engine builds)

### Problem
The stock Vite build failed to boot from file:// — blank page, CORS
errors — which is exactly how Wallpaper Engine loads web wallpapers.

### Root Cause
Vite emits `<script type="module" src=...>`; browsers fetch module
scripts with CORS, and file:// pages have origin "null", so the fetch is
blocked. Relative base and hash routing alone don't fix this.

### Correct Solution
The `wallpaper` build mode (vite-plugin-singlefile) inlines JS/CSS into
index.html — inline module scripts need no fetch, so file:// works.
Verified by loading dist/index.html directly in the browser.

### Rule
Any change to the build pipeline must keep `npm run build:wallpaper`
bootable straight from file:// — test by opening dist/index.html.

## Native `<select>` hard-crashes Wallpaper Engine's browser (2026-07-16)

### Problem
Opening the Tasks/Habits/Quotes overlays in the Wallpaper Engine build
killed the renderer ("Aw, Snap! STATUS_ILLEGAL_INSTRUCTION") while
Ideas/Goals/Dashboard worked. Same build was fine in real Chrome.

### Root Cause
WE runs CEF (Chrome 146) in off-screen rendering mode, and *attaching a
native `<select>` element to the DOM* — even with `appearance: none` —
crashes its renderer process natively (no JS error to catch; error
boundaries can't help). Isolated by CDP-probing the live wallpaper over
WE's remote-debugging port: text/checkbox/textarea/datalist/date/time
inputs all survive; only `<select>` dies. The three crashing overlays
were exactly the ones whose first view renders a Select.

### Correct Solution
The design-system `Select` is now a custom button + listbox with the
same API (`value`, `onChange` → `event.target.value`, `<option>`
children) and no native select element — one component rewrite fixed
every surface at once.

### Rule
Never render a native `<select>` anywhere in the app — always the
design-system Select. When adopting a new native control (dialog,
popover, color input…), probe it inside Wallpaper Engine first: enable
WE's CEF devtools port and attach; a crash there is invisible in normal
browser testing.

### Problem
Module-internal links (e.g. to `idea/:id`) resolve differently depending
on which subview is active, because in react-router 7 relative paths
inside a `basePath/*` splat route resolve against the full matched URL.

### Root Cause
v7 changed splat-route relative resolution; a module mounted at
`/simple/ideas/*` cannot rely on `to="all"`-style relative links.

### Correct Solution
`useModuleBasePath(basePath)` in `src/core/hooks/` derives the mount
prefix from the location, and modules build absolute paths from it.

### Rule
Modules always build internal navigation from `useModuleBasePath`, never
from relative route paths.

## Service worker cached live /api data, freezing reads and duplicating records (2026-07-19)

### Problem
When the app is served by the companion (localhost:13180 or the desktop
app), every page load after the first read frozen data: settings toggles
"didn't stick" across reloads, and every upsert created a duplicate
record (the read-before-write never saw existing rows). Caught by the
Schedule module's CDP verification, which reloads mid-run.

### Root Cause
The PWA service worker did cache-first for every same-origin GET. Its
comment claimed "user data never passes through here — it lives in
IndexedDB" — true when written, falsified later when the companion
adapter arrived: served-by-companion pages fetch live data over
same-origin /api/ GETs, which the SW then served from a snapshot taken
in the first session.

### Correct Solution
sw.js skips /api/ requests entirely (and the cache name bump to v2
purges poisoned caches on the next SW update); both companion servers
(Node + Rust) send `cache-control: no-store` on API responses.

### Rule
An offline cache must allowlist what it caches (shell + hashed assets),
never blanket-cache same-origin GETs — and any comment of the form
"X can never happen here" is an invariant to re-verify whenever a new
adapter or transport is added.
