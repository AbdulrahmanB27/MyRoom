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

## Relative links inside splat routes shift with the URL (react-router 7)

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
