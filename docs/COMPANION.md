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

Options: `node companion/server.mjs --port 13180 --data <file> --dir <dist> [--lan]`.

## Sharing on the local network (Wi-Fi sync)

Settings → Your data → **"Share on this Wi-Fi"** — a toggle that flips
the running server between localhost-only (default: invisible to the
network) and LAN-wide, and shows the address other devices open (e.g.
`http://192.168.1.x:13180`). Devices that open that address work
against this same dataset live; devices that don't share nothing.
The preference persists in `%APPDATA%\MyRoom\companion.json` (shared by
the Node server and the desktop app — the app applies it on next
launch). The API has no auth, so trusted networks only; Windows asks
once to allow Node through the firewall.

Equivalents: `npm run companion -- --lan` (force for one run) and
`npm run companion:install -- -Lan` (write the preference during
install).

## Running it in the background (recommended)

```powershell
npm run companion:install    # starts hidden + runs at every Windows login
npm run companion:uninstall  # stops it and removes the login launcher
```

`companion/install.ps1` writes a `.vbs` launcher into the user's Startup
folder that runs `node companion/server.mjs` with no window, and starts
it immediately. Re-run it after any `npm run build` — it restarts the
server so the new build is served. Uninstall never touches the data
file.

## The desktop app (Tauri)

`desktop/` packages the companion as a real Windows app: a tray icon, a
window showing the room, and the same record store — reimplemented in
Rust (`desktop/src-tauri/src/server.rs`) as a deliberate mirror of
`companion/server.mjs`: same routes, same status codes, same
`%APPDATA%\MyRoom\data.json`. The script and the app are
interchangeable; run either (the app detects a busy port and rides on
whatever companion is already serving).

```powershell
npm run desktop:build   # web build + cargo build → NSIS installer
npm run desktop:dev     # dev window against the repo's dist
```

The installer lands in `desktop/src-tauri/target/release/bundle/nsis/`.
Tray menu: Open MyRoom / Start with Windows (autostart toggle) / Quit.
Closing the window hides to the tray — the server keeps running.
**Run one autostart, not both**: if you install the desktop app, run
`npm run companion:uninstall` to retire the script launcher.

If the API contract ever changes, change it in BOTH servers and in
`src/adapters/companion/` — the storage conformance suite covers the
Node server; the Rust server must stay a faithful mirror.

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
- **AI agents**: the MCP server turns the same dataset into typed agent
  tools through the real module services — see docs/AGENT_ACCESS.md.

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
