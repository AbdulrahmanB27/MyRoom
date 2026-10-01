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
  IndexedDB exactly as before. No configuration. A page that booted
  without one keeps asking `127.0.0.1` every ten seconds and reloads
  onto the companion when it appears — at login Wallpaper Engine often
  loads the room before the desktop app is up, and would otherwise keep
  a separate room all session. The reload waits while someone is typing
  in the page.

## Running it

```powershell
npm run build        # the companion serves the regular web build (dist/)
npm run companion    # http://localhost:13180, data in %APPDATA%\MyRoom
```

Options: `node companion/server.mjs --port 13180 --data <file> --dir <dist> [--lan]`.

## Sharing on the local network (Wi-Fi sync)

Settings → **Sync**. At the top, always: **This PC** — its name and its
own addresses on every network it is on (e.g. `192.168.1.204 (Wi-Fi) ·
100.65.169.29 (Tailscale)`) — home ranges first, then anything else
(a campus network's public address), Tailscale's 100.64/10 last — so
nobody has to go looking for an IP. Switches inside the PC (Hyper-V,
WSL, Docker — "vEthernet (…)" — VirtualBox, VMware) rank after all of
them in the servers' lists and aren't shown: no other device can use
those addresses. Below it, one PC's two choices:

- **Share this room** — a toggle that flips the running server between
  localhost-only (default: invisible to the network) and LAN-wide, at
  once in both servers (each rebinds right after answering). It shows
  the **sync code** (the sync password, below) and the address a phone
  opens. In the desktop app it also offers **Allow MyRoom through
  Windows Firewall** (`POST /api/firewall`, below): Windows blocks
  inbound connections unless MyRoom is allowed, and the prompt it shows
  the first time pre-ticks only *Private* networks — on a Wi-Fi marked
  *Public*, other devices stay locked out. That was the owner's case.
- **Join another PC's room** — see "Two PCs, one room: following".

Devices that open the address and enter the password work against this
same dataset live; devices that don't share nothing.
Every surface can ride on it: a phone or laptop opens the address in a
browser (add it to the home screen as a shortcut — a real PWA install
with offline caching needs https, which the companion doesn't speak),
and a second PC's Wallpaper Engine can be pointed at it with **Open from
URL**. The new-tab extension only ever looks for a companion on its own
PC. Note this is live sharing, not replication — the data lives on the
PC running the companion, so the other devices need that PC awake and
on the network.
Both settings persist in `%APPDATA%\MyRoom\companion.json` (shared by
the Node server and the desktop app; both apply a change immediately).
The **same password on two PCs does not link them** — each PC's code is
the key to that PC's room — and the Sync card says so beside the code,
because typing it into both PCs is the first thing anyone tries. See
"Two PCs, one room: following" below.

Equivalents: `npm run companion -- --lan` (force for one run) and
`npm run companion:install -- -Lan` (write the preference during
install).

### The sync password

Not an account — one shared secret that says which devices belong to
this room. It is a pairing code, and it works like this:

- **Generated the moment sharing turns on** (a readable `xxxx-xxxx`,
  no look-alike characters); the host PC can edit it (8–64 plain
  characters — letters, digits, punctuation, spaces) or press **New**.
  It is kept when sharing is switched off, so paired devices stay
  paired across toggles — and switching sharing off shuts them out at
  once.
- **Same PC never needs it.** Callers on loopback — the wallpaper, the
  new-tab extension, a local browser tab, the MCP server — are trusted
  as-is. The Wallpaper Engine wallpaper cannot type, and same PC means
  same person. Everything else on the network must present it.
- **Other devices type it once.** Opening the address lands on an
  unlock screen; a correct password is remembered by that device (in
  its own browser storage for that origin) and never asked again. A
  wrong one stays on the screen. "Use this device on its own" boots
  with the device's local data instead, for that session.
- **Changing it signs everyone else out.** The next request from a
  device holding the old password gets 401; the app reboots into the
  unlock screen, which says the password changed (also on a later visit
  with a stale saved password). Enter the new one and it's paired
  again. **Forget password** in that device's Settings drops the saved
  one on purpose.
- **Guessing is slow.** After five wrong passwords from one address the
  companion answers that address a second late, and logs it. With the
  generated codes that's decades of guessing; with a chosen password,
  pick a long one.
- **Only the host PC sees or changes it.** `/api/lan` refuses remote
  callers (403) even with the right password; a remote device's
  Settings shows where it is connected and the Forget button, nothing
  more.

The wire contract, mirrored by both servers and covered by
`src/adapters/companion/companionAuth.test.ts`,
`companionFollow.test.ts` and `companionDiscover.test.ts`: remote
callers send `Authorization: Bearer <password>` on every `/api/*`
request; missing or wrong → 401, sharing switched off → 401 too (a
request with no password at all is not counted as a guess).
`GET /api/ping` is open and answers `auth: local | ok | required | off`
so a device knows whether it still owes the password, plus `name` (the
PC's host name, as `os.hostname()` gives it — the same in both servers)
and `following`. Static files are open too — the app shell
has to load before a device can show the prompt. `GET /api/lan` (host
only) answers `{ lan, urls, password?, name, addresses: [{ address,
network }], port, firewall }` — `addresses` always, sharing or not;
`firewall` is true in the desktop app. `POST /api/lan` (host only)
accepts `{ lan?: boolean, password?: string, regenerate?: true }`;
passwords are trimmed and must be 8–64 printable ASCII characters.
`GET /api/discover` (local only) answers `{ found: [{ url, name,
following, network }] }` — `network` is the adapter the sweep went out
on, or "Tailscale". `GET/POST /api/follow` (local only) read and set
`{ url, password }` (`{ url: null }` stops); GET pings the followed PC
with the stored code and adds `name`, `reachable` and — when it isn't —
`problem`: one of the connection reasons below, or `wrong-password`,
`sharing-off`, `is-follower`. POST answers `{ url, name }` or
`{ error, reason }` with the reasons listed below. A follower relays
`/api/data`, `/api/import`, `/api/clear` and `/api/collection/*`
verbatim with its stored bearer, turning the followed PC's 401/403 into
502. `POST /api/firewall` (local only, desktop app) runs one elevated
`netsh` — delete, then add, an inbound rule named "MyRoom" for this
executable on TCP 13180, Private and Public profiles — behind Windows'
own administrator confirmation: 200, 409 `reason: cancelled` when the
confirmation is declined, 500 `reason: failed`. `cmd.exe` and
`netsh.exe` are run by their full System32 path (a bare name is looked
up in folders the user can write to, and whatever answered would be
what gets elevated), and a request from `Origin: null` — a sandboxed
iframe as much as the `file://` wallpaper — gets 403: only MyRoom's own
window may raise that prompt. Unparseable JSON bodies
get 400.

### Two PCs, one room: following

The password alone doesn't link two PCs. Each PC running a companion
(desktop app or script) has its own `data.json`; typing the same
password into both changes nothing — a password is the key to *one*
room, the one on the PC that shows it. To make a second PC live in the
first PC's room, the second PC **joins** (follows) it:

1. On PC 1: Settings → Sync → **Share this room** on.
2. On PC 2: Settings → Sync → **Join another PC's room**. PC 2's
   companion looks for companions that are sharing (`GET /api/discover`)
   and lists them by name:
   - **its own private networks** — every host of each RFC 1918 subnet
     it is on (192.168/16, 10/8, 172.16/12), a larger one narrowed to the
     /24 around the PC, /31–/32 links and virtual switches skipped.
     Networks with public addresses (a campus or café Wi-Fi) are never
     swept: knocking on 253 strangers' machines would be a port scan —
     the card says so when that's why nothing was found;
   - **its owner's Tailscale devices** — the online peers in
     `tailscale status --json` with this PC's own `UserID`, when
     Tailscale is installed; a company tailnet's colleagues and nodes
     shared in by someone else (`ShareeNode`) are never asked. This is
     how a laptop on campus finds the PC at home.

   Each is asked `/api/ping` only — ~128 at a time, 700 ms each,
   **never with a password**, never following a redirect (anything on
   the network could otherwise bounce the sweep back into this PC's own
   API), and never reading more than a ping's worth of answer. Pick PC 1, enter its sync code, **Join**.
   Anything the search can't see can be typed as a name or address
   instead, with this PC's own address shown beside the field so it
   isn't typed by mistake. PC 2 checks PC 1 answers with that code,
   remembers both (`companion.json` → `follow`), and reloads.

A refused join says why, and each reason has its own advice in the Sync
card: *unreachable* (PC 1 not running, not sharing, behind the firewall,
or on another network), *wrong-password*, *sharing-off*, *is-follower*,
*self*, *host-name* (PC 1 won't answer to that name — use its IP or plain
name), *not-myroom*, *bad-address*, *bad-password*. While following, the
card shows whether PC 1 answered just now and, if not, why — and when
PC 1's code has changed it takes the new one right there.

From then on PC 2's companion is a relay: every data request from
anything on PC 2 — the wallpaper, the new-tab extension, a browser tab,
the MCP server — is forwarded to PC 1 with the password, and answered
from PC 1's file. Nothing is copied; PC 2's own data waits untouched
until **Go back to this PC's own room**. Only PC 2 itself is relayed: a phone that had
paired with PC 2 gets "this PC follows another room — pair with that PC
instead" (409), because PC 1's owner never handed that phone PC 1's
password. Sharing is hidden on PC 2 while it follows, and
ping/sharing/follow stay local so the app on PC 2 still sees a same-PC
companion. Chains and loops are refused: a PC that already follows
someone can't be followed (its ping says so), a PC can't follow itself
by any of its names, and a relayed request is stamped so it is never
relayed twice.

When PC 1 is asleep or off the network, PC 2 gets 502s ("couldn't reach
the room on …") rather than stale data, and if PC 1's password changes
the relay answers 502 with the reason instead of a 401 — a 401 would
make PC 2's own app think *its* password had gone stale. PC 2's Sync
card says the code changed and asks for the new one in place.

### Which pages may talk to it

Loopback trust would let *any website open in a browser on the host PC*
read and rewrite the dataset (CORS is `*` so it could see the answers).
So both servers also check where a browser request comes from: the
`Origin` must be the companion's own address (the app it serves), `null`
(the `file://` wallpaper) or a browser extension; anything else gets
403 before any handler runs. Non-browser callers (the MCP server, curl)
send no Origin and pass. The `Host` header must be `localhost`, an IP
literal, a `.local` name or a bare machine name — a public DNS name
could be pointed at 127.0.0.1 by an attacker (DNS rebinding), so those
are refused. Consequence: a copy of the app served from anywhere else
(`npm run preview`, a static host) cannot use the local companion; open
`http://localhost:13180` instead.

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

`desktop/` packages the companion as a real Windows app: a tray icon,
the room as a **live wallpaper**, a window for when you want it in
front, and the same record store — reimplemented in Rust
(`desktop/src-tauri/src/server.rs`) as a deliberate mirror of
`companion/server.mjs`: same routes, same status codes, same
`%APPDATA%\MyRoom\data.json`. The script and the app are
interchangeable; run either (the app detects a busy port and rides on
whatever companion is already serving).

**To install it**, download `MyRoom-setup.exe` from the repository's
latest release (the link is at the top of the README) — no toolchain
needed. Pushing a `v*` tag has `.github/workflows/release.yml` build the
installer on GitHub's Windows machines and publish it as that release.

To build it yourself (needs Rust and the VS C++ Build Tools as well as
Node — see the README):

```powershell
npm run desktop:build   # web build + cargo build → NSIS installer
npm run desktop:dev     # dev window against the repo's dist
```

The installer lands in `desktop/src-tauri/target/release/bundle/nsis/`.
Tray menu: Open MyRoom / Run as wallpaper / Wallpaper on / Performance /
Start with Windows / Quit.
Closing the window hides to the tray — the server keeps running.
**Run one autostart, not both**: if you install the desktop app, run
`npm run companion:uninstall` to retire the script launcher.

### Wallpaper mode

On by default (tray → **Run as wallpaper**, remembered in
`companion.json` as `wallpaper`): the room is drawn *behind the desktop
icons* on every monitor, the way Wallpaper Engine does it, with no
Wallpaper Engine involved — and, unlike Wallpaper Engine, you can type
into it. `desktop/src-tauri/src/wallpaper.rs`:

- **Behind the icons.** Explorer's desktop is `Progman` →
  `SHELLDLL_DefView` → the icon list. Asking Progman for a second
  `WorkerW` (message `0x052C`) makes it spawn one behind the icon view;
  each chosen monitor gets a borderless window parented into that layer
  and sized to the monitor, loading `http://127.0.0.1:13180/#/room`.
- **Which monitors.** Tray → **Wallpaper on** lists every monitor with a
  check; untick one to leave it to Wallpaper Engine or a plain picture
  (remembered in `companion.json` as `wallpaperMonitors`; absent = all).
  A monitor is remembered by identity, not by the slot name Windows
  happens to be using: `\.\DISPLAY2` is a slot: turn a monitor off and
  on and the slots are handed out again, so a remembered "DISPLAY2"
  could come back as the other screen — the room reappearing on the
  wrong monitor and staying there. What is stored is the panel's own
  device id, so the choice follows the monitor. (Lists saved by earlier
  versions are slot names and still work; ticking that monitor again
  writes its identity.)
- **Screen edges.** The strips Windows reports as taken — taskbar, app
  bars — on all four sides are passed to the app as insets, the same
  mechanism as the Wallpaper Engine top/bottom properties, and the app
  letterboxes *every* shell (room, simple, standalone) inside them via
  the frame in `src/core/runtime/WallpaperFrame.tsx`. Anything Windows
  doesn't know about — a floating dock, an info strip — gets **Settings
  → App → Wallpaper margins**, pixels per edge added on top. Saved with
  the app settings, so it applies in Wallpaper Engine too, and a change
  made in the desktop window reaches the wallpaper at once (windows of
  one origin nudge each other through a `storage` event when app
  settings are saved).
- **Mouse.** The room lives inside the desktop, under Explorer's icon
  view, so real input never reaches it — and raising it above the icon
  view doesn't help, because WebView2 drops real mouse input as soon as
  its window is parented into the desktop (nothing arrives, not even a
  `mousemove`, even with that window in the foreground and the page
  focused). Instead a low-level mouse hook watches the pointer; when it
  is over bare desktop — the icon view but not an icon (Explorer's list
  view is asked, cross-process, so clicking an icon still opens it) —
  moves, left clicks, drags and the mouse wheel are replayed into the
  page through WebView2's DevTools protocol
  (`Input.dispatchMouseEvent`), which is trusted input: hover, focus
  and clicks behave as if the pointer were really there. Right and
  middle clicks stay with Explorer, so the desktop menu is its usual
  self. This is the same whether the icons are shown or hidden.
- **Scrolling**, including two fingers on a precision touchpad. Windows
  hands those gestures to the window under the pointer instead of
  injecting them into the input stream, so no hook can see them — which
  is why each monitor also gets a *catcher*: an empty window of ours,
  one pixel of alpha short of invisible, sitting above the icon view
  purely to be that window. What it receives it replays into the page
  like any other scroll. It answers Windows' hit-test with "not here"
  whenever a mouse button is down or the pointer is over an icon, so
  clicks, drags, icons and the desktop menu never touch it; and a wheel
  the hook has just forwarded is ignored, so a mouse notch scrolls once,
  not twice. It is deliberately an ordinary, activatable window: one
  marked no-activate swallows the activation a click on the desktop
  carries, and the app you were in before would keep the keyboard.
- **Keyboard.** A left click on the room gives it the keyboard, the way
  clicking an app does, until you press anywhere else (an icon, another
  window, the taskbar, a right or middle click) or another window comes
  to the front. Meanwhile keystrokes are replayed the same way
  (`Input.dispatchKeyEvent`, characters from the current layout — Shift,
  Caps Lock, AltGr and dead keys included, a held key arriving as
  auto-repeat), so its fields and shortcuts work. When Explorer's
  desktop itself is in front they are also *withheld* from it, so typing
  "hello" or a shortcut doesn't select icons and Enter doesn't launch
  one — except what belongs to Windows: modifier and lock keys (a key
  withheld in a low-level hook never reaches Windows' own key state), Win
  and Alt chords, Ctrl+Esc and Ctrl+Shift+Esc, Print Screen, F13–F24, and
  the media, volume and browser keys (which the room isn't even sent). A
  click on the room usually leaves Windows with no foreground window at
  all — and keys with nowhere to go never reach a low-level hook, so
  typing would silently do nothing. On the click's release the app hands
  the foreground to Explorer's desktop (allowed while nothing is in
  front), and keys flow through the hook again. If nothing is in front
  anyway, a key is passed on rather than withheld — other apps' global
  hotkeys keep working. Each key's verdict is made when it goes down and
  reused for its repeats and its key-up, so no key is left held down in
  Windows. Browser shortcuts don't fire on the wallpaper
  (F5, Ctrl+R and Ctrl+F checked): keys sent through the protocol never
  reach WebView2's accelerator handling.
- **Explorer restarts** are noticed within a few seconds and the layers
  re-home themselves (hidden while they move, so nothing flashes at the
  wrong place); a monitor changing shape — a driver update, a new
  resolution or DPI — re-attaches everything. Bars that come and go (a
  dock that starts later, an auto-hide taskbar) are followed live: the
  insets track the work area every second. Quitting re-applies your
  static wallpaper.
- **Starts with Windows** from the first run (tray → Start with Windows
  turns it off), and comes back on its own after a crash or hang
  (Windows' restart manager, once it has been up a minute). The login
  entry names one executable, so an installed copy re-points it at
  itself on every start — an entry left on an older install or a
  development build would otherwise launch *that* copy at login, and the
  single-instance guard would then turn the current one away. A
  development build (run from a cargo `target` directory) never touches
  the entry. Windows starts it with `--autostart` (at login, and after a
  crash), which keeps the window closed even with the wallpaper off —
  someone keeping the app only to hold the data wants it in the tray,
  not in front of them at every sign-in. Opening MyRoom by hand still
  shows the window.
- **Power.** Tray → **Performance** holds the Wallpaper Engine knobs
  that matter for a web page, each remembered in `companion.json`
  (`wallpaperPower`):
  - *Pause behind fullscreen apps* (on) and *Pause behind maximized
    windows* (on): once a second the app checks what covers each
    monitor — the foreground window filling it, or any maximized window
    on it (overlays, tool windows and other virtual desktops don't
    count) — and the lock screen. A covered room is *frozen* in place:
    its script is parked at a debugger breakpoint and the animation
    timeline stopped, so timers, scripts and every animation halt (0 ms
    CPU) while the last frame stays on screen — it is there the instant
    you come back, and the clock catches up on the spot. (Not the page
    lifecycle's `frozen` state: that hides the page as a side effect and
    thawing never shows it again — the room stayed a blank window after
    its first cover.)
  - *Reduce motion on battery* (on): unplugged, the weather and hotspot
    glows stop (the same `data-motion="reduced"` the OS reduced-motion
    preference triggers); plugged back in, they return.
  - **If a room ever goes dark on its own** — a lost graphics surface, a
    renderer that stopped — it is noticed and put right. Every five
    seconds an uncovered room is asked whether it is still there; twelve
    seconds of silence and it is woken, thirty and the page is reloaded
    (the log says so each time). Verified by killing a layer's renderer
    outright: the room came back by itself.
  - *Free its memory after 5 minutes covered* (off): the deep pause —
    controller hidden, page suspended, renderer trimmed to ~1 MB — for
    machines short on memory. It repaints from scratch on waking (a
    blink of the window's dark background), which is why it is opt-in:
    the point of a pause is that the room is still there. (Should
    WebView2 decline the suspend — a navigation in flight — the page is
    shown again and stays at the plain pause.)
  - There is no audio in the room, so there is nothing to mute; a
    suspended page would be silent anyway.

  The room itself is built to be cheap while visible: weather animates
  `transform` only (compositor, no layout or paint), the clock ticks
  once a minute, and the window for typing is created only when opened
  from the tray and destroyed on close rather than kept warm — an idle
  hidden window is a whole extra browser process.

Limits worth knowing: hovering over an icon doesn't reach the room;
each monitor shows its own copy of the room. Troubleshooting:
`%APPDATA%\MyRoom\desktop.log` says what was attached where (and every
freeze, suspend and wake); `companion.json` is plain JSON you may edit
by hand — keep it UTF-8 (a UTF-8 byte-order mark is fine; PowerShell
5's `>` writes UTF-16, which is not), because a file that cannot be
read is moved to `companion.json.unreadable` and a fresh one started
(the same goes for `data.json`); starting the app with
`MYROOM_DEVTOOLS_PORT=9223` set opens Chrome DevTools for the wallpaper
pages at `http://127.0.0.1:9223` (and logs input decisions), and
`MYROOM_DEEP_AFTER_SECS=5` shortens the deep-pause delay (with that
option on) to watch the whole pause cycle.

If the API contract ever changes, change it in BOTH servers and in
`src/adapters/companion/` (`companionStorage.ts` for records,
`companionApi.ts` for ping and sharing) — the conformance and auth
suites cover the Node server; the Rust server must stay a faithful
mirror. Known divergence: the desktop app lists one Wi-Fi address (the
one that routes out), the Node script lists every interface.

## Using it from each surface

- **Browser / PWA**: open `http://localhost:13180` — served by the
  companion, same-origin data. From another device, open the Wi-Fi
  address shown in Settings and enter the sync password once.
- **Extension**: nothing to do — the new tab pings the companion and
  connects when it's running (falls back to its own local data when
  not). The manifest grants `host_permissions` for localhost.
- **Desktop app**: nothing to do — wallpaper mode is the room behind
  your icons, same-origin data, typing included.
- **Wallpaper Engine** (if you prefer it): use **Open from URL** →
  `http://localhost:13180` for the full experience including keyboard
  (with desktop icons hidden). The imported `dist` wallpaper also
  detects the companion for live data — it just still can't type (WE
  policy). A second PC's wallpaper can point at the first PC's Wi-Fi
  address instead; it types the sync password once (Open-from-URL
  wallpapers accept keyboard with icons hidden).
- **AI agents**: the MCP server turns the same dataset into typed agent
  tools through the real module services — see docs/AGENT_ACCESS.md.

## Moving existing data in

One-time: Settings → Your data → **Export everything** from the surface
that has your data, then open the companion-served app and **Import
backup**. From then on every surface shares the file.

## Boundaries

- By default the API binds to `127.0.0.1` only — nothing is exposed to
  the network. "Share this room" rebinds it to `0.0.0.0` so other
  devices on the same network can reach it, gated by the sync password.
- Discovery only ever asks "is a companion here?" (`/api/ping`, no
  password) and only when someone presses *Join another PC's room*. A
  request with no password at all is not counted as a wrong guess, so
  repeated searches never trip the guessing throttle. A sharing PC's
  ping answers with its host name — which is what the list shows, and
  which anyone on the network can therefore read while sharing is on
  (Windows already announces it there). The sweep stays on private
  networks and the owner's own Tailscale devices. Nothing ever goes
  through a cloud relay.
- The password travels as a bearer token over plain HTTP, and is stored
  readable in `companion.json` so the host can show it. It keeps
  strangers on the network out of your data; it is not encryption. On a
  network you don't trust, turn sharing off.
- Loopback trust assumes connections that arrive from 127.0.0.1 really
  started on this PC. Anything that terminates connections locally and
  forwards them — `netsh portproxy`, a tunnel (ngrok, Tailscale Serve,
  Cloudflare), a reverse proxy — makes remote users look local, with no
  password asked. Reach the companion directly (sharing toggle plus the
  firewall), never through a same-PC proxy.
- CORS is open (`*`) because callers are local pages (extension,
  `file://` wallpaper) with unguessable-origin needs.
- Multi-writer conflicts are last-write-wins; fine for one person's
  devices.
