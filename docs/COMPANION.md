# The Companion — local files, one dataset, every surface

A tiny local process that turns MyRoom's biggest platform limits into
one solved problem, with **no accounts and no cloud**:

1. **Durability** — data lives in a real file on disk
   (`%APPDATA%\MyRoom\data.json`), not in browser storage that "clear
   browsing data" can wipe.
2. **One dataset everywhere** — the browser tab, the new-tab extension,
   and the Wallpaper Engine wallpaper all talk to the same companion, so
   they finally *sync* (they are reading and writing the same file).
3. **Typing on the wallpaper** — Wallpaper Engine's "Open from URL"
   wallpapers accept keyboard input (with desktop icons hidden); point
   it at `http://localhost:13180` and the wallpaper is fully usable.

## How it works

```text
browser tab ──┐
extension  ───┤   fetch /api/…   ┌──────────────────┐      data.json
wallpaper  ───┼─────────────────►│ companion server │ ───► on disk
PWA        ───┘                  └──────────────────┘
```

- `companion/server.mjs` — a zero-dependency Node HTTP server. It serves
  the built web app and a dumb record-store API under `/api/`. All
  entity logic (ids, timestamps, archiving, queries) stays in the shared
  client-side `entityOps`, exactly like every other adapter — the server
  only persists records.
- `src/adapters/companion/` — a `StorageInterface` adapter over
  `fetch`. It passes the same storage conformance suite as the
  IndexedDB and memory adapters (the test boots the real server).
- **Detection** (production builds only): at boot the app pings
  `/api/ping` — same origin first, then `http://127.0.0.1:13180` — with
  a short timeout. Found → every shell uses the companion; not found →
  IndexedDB exactly as before. No configuration.

## Running it

```powershell
npm run build        # the companion serves the regular web build (dist/)
npm run companion    # http://localhost:13180, data in %APPDATA%\MyRoom
```

Options: `node companion/server.mjs --port 13180 --data <file> --dir <dist>`.

Start it with Windows automatically: create a shortcut to
`node <repo>\companion\server.mjs` in `shell:startup`, or a Task
Scheduler logon task. (A proper installable tray app — Tauri — is the
planned packaging step; this Node service is the same server it will
wrap.)

## Using it from each surface

- **Browser / PWA**: open `http://localhost:13180` — served by the
  companion, same-origin data.
- **Extension**: nothing to do — the new tab pings the companion and
  connects when it's running (falls back to its own local data when
  not). The manifest grants `host_permissions` for localhost.
- **Wallpaper Engine**: use **Open from URL** → `http://localhost:13180`
  for the full experience including keyboard (with desktop icons
  hidden). The imported `dist` wallpaper also detects the companion for
  live data — it just still can't type (WE policy).

## Moving existing data in

One-time: Settings → Your data → **Export everything** from the surface
that has your data, then open the companion-served app and **Import
backup**. From then on every surface shares the file.

## Boundaries

- The API binds to `127.0.0.1` only — nothing is exposed to the network.
- CORS is open (`*`) because callers are local pages (extension,
  `file://` wallpaper) with unguessable-origin needs; the server is
  unreachable from other machines.
- Multi-writer conflicts are last-write-wins; fine for one person's
  desktop.
