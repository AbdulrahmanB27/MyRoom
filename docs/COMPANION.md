# The Companion — local files, one dataset, every surface

A tiny local process that turns MyRoom's biggest platform limits into
one solved problem, with **no accounts and no cloud**:

1. **Durability** — data lives in a real file on disk
   (`%APPDATA%\MyRoom\data.json`), not in browser storage that "clear
   browsing data" can wipe.
2. **One dataset everywhere** — the browser tab, the new-tab extension
   and the desktop app's wallpaper all talk to the same companion, so
   they finally *sync* (they are reading and writing the same file).
3. **Typing on the wallpaper** — the desktop app draws the room behind
   the desktop icons and forwards mouse *and* keyboard to it
   ("Wallpaper mode", below), so the wallpaper is fully usable.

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
  onto the companion when it appears — at login a browser restoring its
  tabs (or opening the new tab) can load the room before the desktop app
  is up, and would otherwise keep a separate room all session. The reload waits while someone is typing
  in the page.

## Running it

```powershell
npm run build        # the companion serves the regular web build (dist/)
npm run companion    # http://localhost:13180, data in %APPDATA%\MyRoom
```

Options: `node companion/server.mjs --port 13180 --data <file> --dir <dist> [--lan] [--desktop-picture <file>]`
(the last serves another file as the desktop picture — for testing clear mode; the desktop app reads
`MYROOM_DESKTOP_PICTURE` for the same).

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
with offline caching needs https, which the companion doesn't speak).
The new-tab extension only ever looks for a companion on its own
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
  as-is: same PC means same person. Everything else on the network must present it.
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
`sharing-off`, `is-follower` — plus `merged`, `pending` (changes made
here while that PC was away, not yet sent) and `copy` (whether this PC
has a copy of that room to carry on with). POST answers `{ url, name }`
or `{ error, reason }` with the reasons listed below. A follower relays
`/api/data`, `/api/import`, `/api/clear` and `/api/collection/*`
verbatim with its stored bearer — and when the followed PC can't be
used (not reached, its 401/403, it following another PC) answers from
its copy of that room instead, never with a 401 (*When PC 1 is away*,
below). `POST /api/firewall` (local only, desktop app) runs one elevated
`netsh` — delete, then add, an inbound rule named "MyRoom" for this
executable on TCP 13180, Private and Public profiles — behind Windows'
own administrator confirmation: 200, 409 `reason: cancelled` when the
confirmation is declined, 500 `reason: failed`. `cmd.exe` and
`netsh.exe` are run by their full System32 path (a bare name is looked
up in folders the user can write to, and whatever answered would be
what gets elevated), and a request from `Origin: null` — a sandboxed
iframe as much as a page opened from a file — gets 403: only MyRoom's own
window may raise that prompt. Unparseable JSON bodies
get 400.

**The desktop picture** (clear mode — the modules over the desktop's
own wallpaper; docs/NAVIGATION_MODEL.md). Pages that can't see through
to the desktop — the new tab, a browser tab, the
desktop app's window — borrow the picture from here. The source is
Windows' own copy of whatever the desktop shows,
`%APPDATA%\Microsoft\Windows\Themes\TranscodedWallpaper`, which Windows
rewrites on every Spotlight rotation, slideshow step or new picture;
the companion only reads it — it never writes a file or touches the
registry. Both routes are **local only**: a remote caller gets 403
`{ error: 'the desktop picture stays on its own PC' }` even with the
right password, and a follower never relays them (each PC's surfaces
show their own PC's picture). They are answered before the
password-required routes, like `/api/discover`, behind the usual Host
and Origin gates (a foreign website's `fetch` carries its Origin and is
refused; the app draws the picture with a plain `<img>`, which sends
none, so another page could at most display it back to the same
person, never read it). `GET /api/desktop-picture` answers
`{ available: true, version: "<mtime ms>-<bytes>", type }` or
`{ available: false }` (no file, an empty one, a format browsers can't
draw, or not Windows), `cache-control: no-store`.
`GET|HEAD /api/desktop-picture/image[?v=<version>]` reads the whole
file and sends it, with the type sniffed from the first bytes (JPEG,
PNG, WebP, BMP — the file has no extension), `etag: "<version>"`, and
`cache-control: private, max-age=31536000, immutable` when `v` names
the current version (else `no-cache`); a matching `If-None-Match` gets
304, no picture 404. Only a *settled* read is named and kept: as many
bytes as the file's size said, and the file still that version once
read. One that raced Windows rewriting the file goes out `no-cache`
with no `etag`, so nothing caches it and the next request reads again.
The page asks for the info once a minute while visible and at once on
waking; a new version is decoded first, then crossfades in, and a
picture that fails to load (the companion restarting, a bad read) is
asked for again — after 2 s, then doubling up to a minute — while the
last good one stays up. A companion older than these routes answers the
info with its usual 404 for an unknown route, and Settings → Room says
to update it rather than blaming Windows; one that doesn't answer at
all is reported as not answering. Covered by
`src/adapters/companion/companionDesktopPicture.test.ts` and the Rust
tests beside `is_relayed`.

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
   API), and never reading more than a ping's worth of answer. Pick PC 1, enter its sync code, choose
   what happens to PC 2's own room — **Set it aside** (the default) or **Add it to PC 1's room** —
   and **Join**.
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

**Adding PC 2's room to PC 1's** (`merge: true` on `POST /api/follow`,
or `POST /api/follow/merge` while already following — the Sync card's
*Add this PC's own room to it*): PC 2 reads PC 1's data (`GET
/api/data` with the code) and sends, by a merging `POST /api/import`,
every record PC 1 lacks — collection by collection, by id. Settings
(`core.settings`) never go: PC 1's look, room layout and choices stay
its own. A record both hold (the same id — Schedule's fixed-id starter
categories, an ideal day) stays PC 1's copy. Only requests every
companion already answers are used, so PC 1 needs no update. When
starter categories go over, PC 1's `migrations` record gets its
`foldScheduleSeedCopies` flag cleared, so PC 1's next boot folds
copies seeded under random ids before 0.1.7. PC 2 keeps its own copy;
a merge that fails changes nothing and PC 2 stays where it was. The
answer counts what went over (`merged`). It happens **once per follow**
(`follow.merged` in `companion.json`, `merged` on `GET /api/follow`; a
second `POST /api/follow/merge` answers 409 `already-merged`): deletes
leave no trace, so merging again would bring back everything PC 1
deleted since. Going home and joining again starts a new follow.

From then on PC 2's companion is a relay: every data request from
anything on PC 2 — the wallpaper, the new-tab extension, a browser tab,
the MCP server — is forwarded to PC 1 with the password, and answered
from PC 1's file. PC 2 also keeps a **copy** of PC 1's room
(`followed.json`, see *When PC 1 is away* below) to carry on with while
PC 1 can't be reached; PC 2's own data waits untouched until **Go back
to this PC's own room**. Only PC 2 itself is relayed: a phone that had
paired with PC 2 gets "this PC follows another room — pair with that PC
instead" (409, `reason: 'follows'`, `follow`: PC 1's address), because
PC 1's owner never handed that phone PC 1's password. A relay never
passes that 409 on to its own PC (it answers 502, like a loop): the
screen below is for phones, and on PC 2's own pages it would shut them
out of their own Settings. The phone's app
answers that with *This room moved* and a button to PC 1's room, where it
enters PC 1's code once — before, every request was turned away and the
phone's room simply never filled in. Sharing is hidden on PC 2 while it follows, and
ping/sharing/follow stay local so the app on PC 2 still sees a same-PC
companion. Chains and loops are refused: a PC that already follows
someone can't be followed (its ping says so), a PC can't follow itself
by any of its names, and a relayed request is stamped so it is never
relayed twice.

#### When PC 1 is away

PC 1 asleep, off the network, its code changed, or following another PC
itself: PC 2 **carries on as normal** from its copy, and catches up as
soon as PC 1 answers again (since 0.1.10; until then it answered 502).

- **The copy** (`followed.json` next to PC 2's `data.json`, the same
  file in both servers): every answer PC 1 gives refreshes it — a
  collection read replaces that collection, `GET /api/data` the lot, a
  write lands in it as it goes through — and it is refreshed whole after
  every catch-up and every 10 minutes while PC 1 answers. A read that set
  out before a write PC 1 confirmed never puts the older picture back,
  and an answer from a room no longer followed is not kept. The copy
  belongs to one room, known by its address and by its PC's name: going
  home keeps it (a restart too), so joining the same room again — even
  at another address, say over Tailscale instead of the home Wi-Fi —
  carries on from it, queue and all; joining another room starts it
  afresh. Going home with changes still waiting asks first, and says
  they go over when that room is joined again. Only the companion
  answering on the port follows: the desktop app riding on a Node
  companion leaves the copy to it.
- **Away.** A relayed request that can't be answered — PC 1 not taking
  the connection within 8 s (Windows itself waits 21 s), its code
  turned away, or it following another PC — marks PC 1 *away*, and from
  then on the data routes answer from the copy straight away, without
  asking PC 1 each time. Reads read the copy; a write (`PUT`/`DELETE`
  of a record) changes the copy and is **queued** for PC 1, one entry per
  record: the entry keeps the record as PC 1 last had it (`was`), later
  changes replace the entry's content, and a record made and deleted
  while away is never sent — unless a try to send it may have landed
  (its answer never came: `tried`), when the delete goes too.
  `POST /api/import` and `/api/clear` wait for PC 1 (503). With no copy
  yet — PC 2 has never reached PC 1 since joining — reads answer 502
  ("couldn't reach the room on …", or the reason), and a room page says
  *Can't reach your room yet — trying again* over its blank, asking
  again (2 s, then ever less often up to every 30 s, and at once when
  shown again or back online) until the room appears by itself.
- **Catching up.** Every 5 s while PC 1 is away or changes are queued
  (and at once when `GET /api/follow` finds PC 1 back), PC 2 sends the
  queue in order, each exchange given the relay's full minute (a room's
  layout can carry a picture of many megabytes; the Node script relays
  with the same minute, its connection giving up after about 10 s).
  Each change is checked against PC 1's record now:
  - **Only what changed here goes over, field by field** (against
    `was`): a field only PC 2 changed takes PC 2's value, one only PC 1
    changed keeps PC 1's, and one both changed differently goes to the
    newer record (`updatedAt`). A drag on PC 2 (a new place in the
    order) and a task completed on PC 1 both stay; a task's due date
    changed on both ends up the later one.
  - **Fields that belong together move as one** — a task's (goal's,
    idea's) status and completion date, a step's done-ness and its date,
    archived and when, an event's days, times and repeat rule, the room's wallpaper
    picture, shape and kind with its versions for each time of day, the
    room's time of day (following the clock, or the hour it is set to),
    a hotspot's outline (its points) and box. If each side
    changed a field of such a group, even different ones, the whole
    group comes from the newer record, so an event never ends before it
    starts. The groups live in `companion/coupled-fields.json`, read by
    both servers.
  - **Inside a field it merges too**: an object (a settings scope's
    values, a room's layout) field by field, the same way; a list of
    records with ids (a room's hotspots) by id — added on either side
    stays, removed on either side goes, one changed on both merges; a
    list of distinct values (tags) as a set; a list of one length (a
    day's 24 hours) hour by hour.
  - **A delete wins over an edit**, whichever side made which: nothing
    deleted comes back. The one exception: a record made on PC 2 whose
    sending was cut off (it may have landed, its answer never came) and
    which PC 1 then deleted comes back — it can't be told from a record
    that never arrived, and losing a made record is the worse mistake.
  - **A record made on both PCs while apart** — the same id: a day's
    habit check-in, note or painted schedule (their day is their id,
    since 0.1.10), a default made just by opening a view — merges as if
    both had started from nothing: a value fills in where the other side
    has none (an empty default never blanks the room's real one, a day's
    note stays when the other PC only coloured the day), and a field both
    set goes to the newer record. The room's `createdAt` stays. (A
    starter made later on PC 2 than PC 1 renamed it would put the
    starter's name back — only when PC 2's copy predates the starters.)
  - **Lost answers.** A put whose answer never came may have landed:
    the queue entry becomes the record sent (`sent`), made against the
    room's as it was, and the copy shows it. The next try finds it there
    (nothing to send), or not (sent again), or there and edited since —
    wherever the room still holds what was sent, that counts as where the
    field stood, so PC 1's later edits stay and a later undo on PC 2 goes
    over. A record made on PC 2 counts as there when the room's copy has
    the same `createdAt`; a later delete then reaches it. A relayed write
    the room confirms, or one catching up sends, counts as news: an older
    read never puts the picture from before it back.
  - **Another room in between.** Going home keeps the changes for that
    room (`GET /api/follow` says `pending` and `kept` while home); joining
    a different one is answered 409 `drops-kept` until asked again with
    `dropKept: true` — the Sync card asks first. Which room is "the same"
    is the companion's call: the same address, or the same PC name at
    another; another PC answering at an address once followed is another
    room, with a fresh copy.

  Then the whole room comes back into the copy and requests are
  relayed again. Until the queue is empty, requests keep answering from
  the copy — PC 1 would answer without those changes. A change made
  while its record is on its way queues behind it. "Newer" is each PC's
  own clock, as everywhere in MyRoom; Windows keeps clocks within
  seconds, so this only matters for one field changed on both PCs in
  the same few seconds.
- **Settings → Sync** says PC 1 can't be reached and why, that this PC
  carries on with its copy meanwhile (when it has one: `copy`), and how
  many changes are waiting (`pending`); once PC 1 is back, that they are
  being sent.
- **Never a 401.** If PC 1's code changes, a 401 passed on would make
  PC 2's own app think *its* password had gone stale; PC 2 carries on
  from its copy instead, and its Sync card says the code changed and
  takes the new one in place — the queue then goes over.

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

**What the installer asks.** It is Tauri's NSIS installer with MyRoom's
hooks (`desktop/src-tauri/windows/hooks.nsh`), and its first page is
one of ours: *Choose what to install*, with **3D rooms** ticked. The 3D
rooms are files of their own — `dist\wallpapers\<room>-3d\`, a model,
its light and three pictures each, about 8 MB together — so they are
the one part of the app that can be left out: unticked, the hook removes
every `*-3d` folder once Tauri has copied the app's files. The app finds
out by asking for a room's `room.json` (`src/features/room/installedRooms.ts`):
a room that is not there is not in the editor's Wallpaper list, and a
room saved on one — on another PC, or before it was left out — shows the
first preset instead. The choice is kept in the registry beside the
app's own entry (`HKCU\Software\myroom\MyRoom`, `Rooms3D`), so the next
setup opens with it and one that shows no pages (`/S`, or `/P` for
progress only) does the same again; Tauri's uninstaller keeps that key
through an update and removes it with *Delete the application data*.
The page comes before the welcome page because the hooks file is read
before Tauri's template declares its own pages; moving it would mean
keeping a copy of the whole template.

To try the hooks without building or installing anything, compile a
small script that includes `hooks.nsh` between `MUI2.nsh` and a section
that makes a few `dist\wallpapers\*-3d` folders and inserts
`NSIS_HOOK_POSTINSTALL` — with `MYROOM_CHOICES_KEY` defined to a key of
its own first, so the real app's is never touched — using the
`makensis.exe` Tauri keeps in `%LOCALAPPDATA%\tauri\NSIS`.
Tray menu: Open MyRoom / Bring up the dock / Run as wallpaper / Wallpaper on / Performance /
Match the taskbar to the room / Start with Windows / Quit.
Closing the window hides to the tray — the server keeps running.
**Run one autostart, not both**: if you install the desktop app, run
`npm run companion:uninstall` to retire the script launcher.

### Wallpaper mode

On by default (tray → **Run as wallpaper**, remembered in
`companion.json` as `wallpaper`): the room is drawn *behind the desktop
icons* on every monitor, the way live-wallpaper apps do it — and,
unlike a web wallpaper in those, you can type into it. `desktop/src-tauri/src/wallpaper.rs`:

- **Behind the icons.** Explorer's desktop is `Progman` →
  `SHELLDLL_DefView` → the icon list. Asking Progman for a second
  `WorkerW` (message `0x052C`) makes it spawn one behind the icon view;
  each chosen monitor gets a borderless window parented into that layer
  and sized to the monitor, loading `http://127.0.0.1:13180/#/room`.
- **Chaos Tracker.** In the Windows desktop app, use **Settings → Room →
  Live wallpaper → Choose ZIP** to import the packaged live scene. Use
  **Return to Room** on the wallpaper or **Use Room** in settings to
  switch back. The tracker keeps its lists and countdowns in a local
  wallpaper profile. Use its **Edit world → Data** controls to move a
  backup between the browser and wallpaper views.
- **Which monitors.** Tray → **Wallpaper on** lists every monitor with a
  check; untick one to leave it to another wallpaper app or a plain picture
  (remembered in `companion.json` as `wallpaperMonitors`; absent = all).
  A monitor is remembered by identity, not by the slot name Windows
  happens to be using: `\.\DISPLAY2` is a slot: turn a monitor off and
  on and the slots are handed out again, so a remembered "DISPLAY2"
  could come back as the other screen — the room reappearing on the
  wrong monitor and staying there. What is stored is the panel's own
  device id, so the choice follows the monitor. (Lists saved by earlier
  versions are slot names and still work; ticking that monitor again
  writes its identity.)
- **Screen edges.** The strips Windows keeps for bars — the taskbar, app
  bars — on all four sides are passed to the page as insets, for as long
  as a bar can be seen there. Windows goes on keeping a bar's strip when
  the bar itself is out of sight: *Show desktop* puts PowerToys' Command
  Palette dock behind the desktop while its 48 pixels stay kept, which
  left the room a band short of the top with the margins at 0. So a strip
  counts only while a window lies on it in front of the desktop
  (`src/edges.rs`, `strips`), and one only a few pixels deep — an
  auto-hide taskbar's line — never does. Said to a frozen page (the room
  is covered) it would be lost, so a page is told again at every thaw. The page is also told which of
  the insets are bars other than the taskbar (`bars`), and **Settings →
  App → Stop at other apps' bars** — there when one of them holds an
  edge — lets the room run underneath those. Then the app
  letterboxes *every* shell (room, simple, standalone) inside them via
  the frame in `src/core/runtime/WallpaperFrame.tsx`. Anything Windows
  doesn't know about — a floating dock, an info strip — gets **Settings
  → App → Wallpaper margins**, pixels per edge added on top, kept per
  screen by its monitor key: opened on a screen's wallpaper the row sets
  that screen's own (applied at once there), anywhere else the shared
  ones every screen without its own uses (docs/NAVIGATION_MODEL.md →
  "Wallpaper margins"). Kept on this PC alone — the page's own
  `localStorage`, never the shared settings: another PC's screens have
  other edges — so a change made in the desktop window reaches this
  PC's wallpaper at once (windows of one origin hear each other's
  `storage` events) and no other PC's, ever. **Auto-detect** on that row asks the layer (`{ myroom: 'edges' }`
  through the binding, answered with an `edgecovers` push) what else
  hugs this monitor's edges beyond the work area: `src/edges.rs`.
- **The host bridge.** Everything a layer tells its page — the insets,
  see-through, which monitor, reduced motion on battery — is one call,
  `window.myroomHostProperties({ name: { value } })` (wallpaper.rs
  `host_push`), defined before the app in `public/boot.js`, which keeps
  every push for the app to catch up on, and heard by
  `src/core/desktop/hostProperties.ts`. Its name until 0.1.14 was
  `wallpaperPropertyListener.applyUserProperties`; through 0.1.15 the
  app falls back to that name and the page answers to it, so an app and
  a page one version apart (a page the service worker kept, an older
  companion serving it) still reach each other. 0.1.16 drops the old
  name on both sides.
- **Clear mode.** With the room set to clear (Settings → Room →
  Background), the layers are see-through: the WebView2 background is
  transparent (alpha 0) and the page paints nothing behind its glass, so
  Windows keeps drawing its own wallpaper there — Spotlight's picture of
  the day and its crossfades included — and nothing about your wallpaper
  settings changes. The app tells the page so with a `seethrough: true`
  property, pushed with the insets on every page load; the page answers
  with `<html data-backdrop="see-through">` (`picture`, `quiet` or
  `boot` otherwise — what the screen check can read). A layer that
  can't be see-through pushes nothing, and the page borrows the same
  picture from `/api/desktop-picture` instead, refreshed within a minute
  of a change. CSS blur can't reach the desktop behind a see-through
  page, so glass there is a stronger tint rather than frost.
- **Which monitor.** With the insets each page is also told which
  monitor it is on: `monitorkey`, the key the monitor is remembered by
  (its device id, as in *Which monitors* — it survives Windows handing
  out its slots again) and `monitorname`, what the tray's *Wallpaper on*
  calls it (`Monitor 2 · 2560×1440`, numbered among all the monitors).
  The page keeps them in `core/desktop/hostProperties` (no other host
  sends them), and the room keeps a screen's own widget cards under the key
  (docs/NAVIGATION_MODEL.md → "Clear mode").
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
  and clicks behave as if the pointer were really there. Middle clicks
  stay with Explorer, and so do right clicks — except on one of the
  room's text fields: there the right-click goes to the page (Explorer
  sees neither half of it) and the field's menu opens, drawn by the page
  itself (`src/core/desktop/HostContextMenu.tsx`) — the misspelt word's
  suggestions from Windows' spell checker (the one WebView2 uses) and
  *Add to dictionary*, then WebView2's undo, cut, copy and paste. The
  browser's own menu never shows over the desktop.
  The page tells the app what is under the pointer — bare desktop, room
  content or a text field — through a DevTools binding (`myroomHost`),
  never `postMessage`: that channel is Tauri's IPC, whose handler fails
  on anything but its own messages and WebView2 then calls no other.
  **Desktop icons shown:** a press where the room has nothing (the
  page's background, marked `data-desktop` — clear mode's empty glass,
  the illustrated room's artwork around its hotspots) or on an icon is
  the desktop's alone, keyboard and all, so icons select, drag, marquee
  and take their keys as on any desktop; a press on the room's content is
  taken by the catcher instead of Explorer's icon view (no marquee drawn
  over a card, no icon selection dropped). With the icons hidden every
  left press is the room's, as before. A right-click on the room's
  content (a card, not a field) opens the desktop menu too.
  **Screen edges.** Over another app's window the page hears nothing —
  and an app bar holding a screen edge (PowerToys' dock, the taskbar)
  holds the very pixels a pointer pushed against that edge sits on, so an
  auto-hiding dock there would never come out. So the hook watches for
  the pointer arriving at an outer edge of a monitor (within a pixel of
  it — never the edge between two monitors, which the pointer just
  crosses) and, where that is not bare desktop, tells that monitor's page
  once per arrival: a `myroom-edge` window event naming the edge
  (`tell_edges` in wallpaper.rs, heard by `src/core/desktop/screenEdge.ts`).
  Only a layer on show and running hears it — not one paused behind a
  maximized window, hidden waiting for its first paint, or behind the lock
  screen — and nothing else happens: no input for the other window, no
  change to what is in front. Over bare desktop the page sees the pointer
  itself, and its strip on that edge reaches out through any reserved band
  to the screen's real edge (docs/NAVIGATION_MODEL.md → "Clear mode").
- **Scrolling**, including two fingers on a precision touchpad. Windows
  hands those gestures to the window under the pointer instead of
  injecting them into the input stream, so no hook can see them — which
  is why each monitor also gets a *catcher*: an empty window of ours,
  one pixel of alpha short of invisible, sitting above the icon view
  purely to be that window. What it receives it replays into the page
  like any other scroll. Over bare desktop and over icons it steps aside
  — click-through (`WS_EX_TRANSPARENT`), decided from what the page says
  is under the pointer before any press — so the desktop menu, the icons
  and their marquee are Explorer's own. (Until 0.1.7 it answered Windows'
  hit-test with "not here" instead, which only passes a click on to
  windows of the catcher's own thread: Explorer saw no right-click and no
  click on an icon. And the hook hears of a press too late to step aside
  for it: its window is chosen by then.) A wheel the hook has just
  forwarded is ignored, so a mouse notch scrolls once, not twice. It is
  deliberately an ordinary, activatable window: one
  marked no-activate swallows the activation a click on the desktop
  carries, and the app you were in before would keep the keyboard.
- **Keyboard.** A left click on the room gives it the keyboard, the way
  clicking an app does, until you press anywhere else (an icon, another
  window, the taskbar, a right or middle click) or another window comes
  to the front. **The desktop coming to the front gives it the keyboard
  too, no click needed**: minimize your windows, use Show desktop
  (Win+D), close the last one, and your shortcuts reach the room at once
  — the log says `desktop in front: keys go to the room (<what was in
  front>)`. The app hears the foreground move and windows start to
  minimize (`SetWinEventHook`, `EVENT_SYSTEM_FOREGROUND` and
  `EVENT_SYSTEM_MINIMIZESTART`) and looks once it has settled: with
  Explorer's desktop in front the room takes the keys; with no window in
  front at all the desktop is first handed the foreground (keys with
  nowhere to go reach no hook). Windows often refuses that hand-off just
  after Win+D or a minimize — its foreground lock lets only the process
  the last input went to change the foreground for a while — so a refused
  hand-off is tried again on the next real input: a move or press the
  mouse hook hears, or a key-down the raw-input watch hears (that one key
  is lost; the next reaches the room). If Windows refuses even then, once
  more right after an empty input of the app's own (no movement, no
  button), which makes it the last process to give input. The log says
  `… given the foreground: false; tried again on the next input`, then
  `… given the foreground: true (on the next input)`. A click on
  the desktop in the second before (an icon, bare desktop with the icons
  shown, the desktop menu) decides instead — an icon's keys stay
  Explorer's — and anything else coming to the front (an app, Start, the
  taskbar) takes the keys as before. The keys go to the monitor the
  pointer was last over. The same look is taken once a new attach is on
  show (a re-attach — after standby, say — starts without the keys, and
  nothing moves in front) and when the session unlocks (the unlock's own
  foreground change can come before the app has noticed the unlock).
  Keys the room holds while its window is not on show — waiting for its
  page to paint after a reload or an attach, retired until its
  re-attach, still paused the moment after Win+D — reach no page, and
  are still withheld from Explorer (below). Otherwise the room's keystrokes are replayed the same way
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
  resolution or DPI — re-attaches everything, once the new shape has
  held for two checks in a row and never on the lock screen (displays
  passing through other sizes while waking used to re-attach the room
  twice over). Bars that come and go (a
  dock that starts later, an auto-hide taskbar) are followed live: the
  insets are worked out again every second. Quitting puts Windows'
  wallpaper back on show (`restore_by`): a plain picture or solid colour
  on the old desktop layout is re-applied, since its WorkerW would keep
  the room's last frame otherwise; Spotlight, a slideshow, an unreadable
  background type, and anything on the newer layout (Windows 11 24H2
  on) are only repainted — setting "the picture" again would freeze
  Spotlight's photo of the day or the current slide for good.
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
  shows the window. Every start logs `MyRoom <version> started` (with
  `by Windows` for an `--autostart` start) and, before anything rewrites
  it, the login entry exactly as Windows had it — `login entry before
  this start: run=<Run value or none> approved=<StartupApproved bytes in
  hex or none>` — so a login that never started the app leaves word of
  what Explorer saw. (StartupApproved's first byte odd, `03`/`07`, means
  switched off in Task Manager or Settings — the owner's word too: such
  an entry is left off, and only the tray's tick turns it back on.) The
  wish itself is the tray's tick, kept in
  `companion.json` (`startWithWindows`); while it is on, every start of
  an installed copy writes the entry again — `no login entry, and Start
  with Windows is on: writing it` when it had gone. Until 0.1.7 the entry
  was its own record of the wish, so a lost entry read as "off" and
  stayed lost: the owner's was missing from the real registry for weeks
  while every check run from a shell inside the Claude app — which sees
  its own private copy of that key — still found it. To see the entry as
  Windows does, read it from a process started outside that shell (for
  example through WMI, `Win32_Process.Create`).
  **Since 0.1.12 a Task Scheduler task starts it at sign-in** too: the
  Run entry alone started MyRoom almost five minutes after signing in
  (2026-10-17) — Explorer holds its startup list back a couple of
  minutes after boot, then starts each entry in turn, waiting up to 30 s
  for each to settle, and MyRoom came after the machine's audio, vendor
  and update helpers. The task (`MyRoom` in Task Scheduler's root, a
  log-on trigger for this user, interactive, normal priority, on battery
  too, no time limit) starts it within seconds, outside that queue; a
  standard user may make one for themselves. It is written afresh with
  the Run entry at every start while Start with Windows is on (re-pointed
  at this copy), removed when the tray's tick goes off or the entry is
  switched off in Task Manager or Settings (the task is not theirs to
  show), and by the uninstaller (`windows/hooks.nsh`). The Run entry
  stays: it is what those switches act on, and its later start is turned
  away by the single-instance guard.
- **The taskbar's look.** Tray → **Match the taskbar to the room** (per
  PC, `taskbarTheme` in `companion.json`, off by default). The room's
  layer works out its look in the page (src/features/room/taskbarLook.ts:
  the Study Loft's own palette for each hour, colours sampled from a
  custom wallpaper's versions, clear mode's glass) and tells the app
  through the `myroomHost` binding (`{ myroom: 'look' }`); the app
  (src/taskbar.rs) checks it, drops repeats, and writes
  `%APPDATA%\MyRoom\taskbar-theme.json` (temp file, then rename) — the
  whole day's schedule, so the taskbar changes at dusk even while the
  wallpaper sleeps behind a maximized window. Off writes
  `{"enabled":false}` and the mods put the stock look back. The file is
  read by the two Windhawk mods in `windhawk/` (docs/WINDHAWK.md has the
  contract field by field); without them it does nothing.
- **Power.** Tray → **Performance** holds the live-wallpaper knobs
  that matter for a web page, each remembered in `companion.json`
  (`wallpaperPower`):
  - *Pause behind fullscreen apps* (on) and *Pause behind maximized
    windows* (on): once a second the app checks what covers each
    monitor — the foreground window filling it, or any maximized window
    on it (overlays, tool windows and other virtual desktops don't
    count) — and the lock screen, as the session itself reports it (the
    lock screen picture counts, not only the password prompt after it).
    Only windows *in front of* the desktop count: the windows are walked
    top to bottom and the walk stops at Explorer's desktop (Progman, a
    WorkerW), since Show desktop can raise the desktop over windows it
    leaves maximized (0.1.16 kept the room frozen for hours behind such
    windows). When the desktop comes to the front the covers are checked
    at once and again half a second later (a minimize's animation is
    over), not on the next tick.
    A covered room is *frozen* in place: its script is parked at a
    debugger breakpoint and the animation timeline stopped, so timers,
    scripts and every animation halt (0 ms CPU) while the last frame
    stays on screen — it is there the instant you come back, and the
    clock catches up on the spot. (Not the page lifecycle's `frozen`
    state: that hides the page as a side effect and thawing never shows
    it again — the room stayed a blank window after its first cover.)
  - *Reduce motion on battery* (on): unplugged, the weather and hotspot
    glows stop (the same `data-motion="reduced"` the OS reduced-motion
    preference triggers); plugged back in, they return.
  - **If a room ever goes dark on its own** — a lost graphics surface, a
    renderer that stopped — it is noticed and put right. Every five
    seconds an uncovered room is asked whether it is still there; twelve
    seconds of silence and it is woken, thirty and the page is reloaded
    in place (the log says so each time). Verified by killing a layer's
    renderer outright: the room came back by itself. The same question
    asks for one animation frame and hears how long the last one has
    waited: a room on show and running whose frame waits 4 s or more is
    *not drawing* — its page changes, nothing new reaches the screen —
    and the log says `wallpaper-N: not drawing for X s while on show`
    (and `drawing again` once it does). One frame per beat, never a frame
    loop. Chromium's own window-occlusion tracking is off for every
    webview (`--disable-features=…,CalculateNativeWinOcclusion`, main.rs
    `browser_args`): a layer sits under every app window inside Explorer's
    desktop, where Chromium may judge it hidden and stop drawing until
    input arrives — pages that showed only after a click (0.1.16). The
    app pauses covered layers itself.
  - **The screen itself is looked at**, because a page that answers can
    still have no picture up: a frozen page cannot repaint, and its last
    frame lives in WebView2's GPU process, which standby, a lock or a
    driver hiccup can take away — the "black after locking or a long
    idle" the owner saw. Each monitor is sampled off the screen (a 48×30
    grid of averages, cells under other windows left out) 2 s after it is
    uncovered, after standby, after a GPU-process loss and after the
    display comes back on, 10 s after the room is put up, and once a
    minute. *Flat* means 85% of the cells one colour, and only one flat
    colour means failure: **black** — a lost frame is drawn black. The
    layers themselves are see-through (a page with no frame up shows
    Windows' own wallpaper, which only the heartbeat's hidden-page check
    can notice). Any other flat colour is the room's own — simple mode, a
    module opened full screen, the room still loading — and is logged
    once and left alone; so is a black video wallpaper, unless its GPU
    process just went. A failure walks a **repair ladder**, looking again
    after each step: make sure the page runs → hide and show it → re-home
    it in the WorkerW (every layer, if Explorer handed out a new one) →
    reload it → re-attach the wallpaper. **Black after standby** (or
    with the display having been off) goes straight to the re-attach,
    on the first look: on 2026-10-08 that black came back twice and only
    a new window cured it, while the ladder climbed one step per glance
    for twenty minutes. So does a **BLANK** on any look — every cell it
    could see black, on a page that plays no video, nothing of ours on
    screen: since the layers became see-through only a new window has
    cured one, and the ladder climbed a rung per covered look (black for
    40 minutes) or, on screen, two more rungs in front of the owner. The
    ladder is kept for what is only partly black (icons over it, a sliver
    of the room) or less sure (black over a video whose GPU process
    went). Past the first step it also skips ahead
    to the step that last cured a black screen in this run. A re-attach
    may come at most once per 30 minutes — unless the one before brought
    the room back, which lifts the limit (meanwhile the lighter steps get
    their turn). **No window is on show before its page has painted.**
    A layer's window is put up hidden and shown once its page says it has
    drawn its first real frame (`painted` through the `myroomHost`
    binding, from `src/core/desktop/firstPaint.ts`: the room's artwork
    decoded, or clear mode's backdrop decided — two animation frames
    later), or after 15 s whatever it holds (longer than a follower's
    first request after a wake, which waits 8 s for a PC still asleep
    before answering from its copy); a reload hides it again until
    the new page has painted (a page away from the room — simple mode,
    Settings — is sent to `/?reload=<n>#/room`: a change of the fragment
    alone loads no new page, so nothing painted and the window stayed
    hidden the whole 15 s); and the window a re-attach replaces is
    hidden the moment the re-attach is decided and destroyed once a new
    window is on show. Meanwhile the desktop's own picture shows. A
    window shown at once used to go from nothing to the room's loading
    background (`bg-room-bg`, #1e1710 — the *brown*) while its settings
    and artwork loaded, and a re-attach left the black on screen for its
    ~10 s. The log says `<window>: put up and painted (page …); on show
    after <n> ms` (or `reloaded and painted`, or `…, but no paint after
    <n> ms; shown anyway`), `hidden until the re-attach replaces it`, and
    `<n> old wallpaper window(s) taken down`. A window waiting for its
    first frame is not paused behind a cover until it is on show (`left
    running behind its cover until its page has painted`): parked at the
    breakpoint it would never paint. **Covered when it wakes**, a
    layer is looked at through its own window instead of the screen:
    3 s after the machine wakes or the display comes back (unlocked,
    display on), `PrintWindow` (`PW_RENDERFULLCONTENT`) renders the
    window's WebView2 composition however much lies over it — a picture
    lost to standby comes back pure black, a room in its colours — so the
    re-attach happens before anyone uncovers it. Until 0.1.11 only a
    screen look 2 s after being uncovered could tell, and the owner, with
    windows maximized for hours, glanced at the desktop for less than
    that: the black stayed. Since 0.1.12 a covered layer is also looked at
    that way every 10 minutes, and when its GPU process goes while
    covered — a frame can go without a standby to show for it. (The
    capture runs on a thread of its own and is waited for 3 s at most — it
    asks the main thread. `MYROOM_COVERED_LOOK_SECS` makes it look that
    often and log every look, a diagnostic.) A see-through page (clear
    mode) is looked at the same way: printed off screen it shows the
    desktop picture behind it — the owner's log has a hundred healthy
    covered looks of a clear room reading the picture's colours — so a
    flat black there is a real lost frame, not the capture.
    (Until 0.1.9 the re-attach
    itself could crash the app — see "One rule for WebView2's callbacks"
    below.)
    A ladder that runs out starts over when the machine wakes, the GPU
    process goes or the display comes on; on being uncovered only if one
    of those, or a pause of a minute or more, happened since it ran out;
    and otherwise on a routine look once the 30 minutes are up. A layer
    put up by the ladder's own re-attach that shows the very failure it
    was put up for is not climbed again: the ladder counts as run out.
  - **Display off.** The app hears the display go off and on
    (`GUID_CONSOLE_DISPLAY_STATE`; dimmed counts as on). While it is off
    nothing is looked at, shown again or repaired — a dark panel is no
    evidence — and when it comes back every uncovered monitor is looked
    at 2 s later.
  - **Re-attaching is paced.** The first re-attach goes at once; each
    further one waits 10 s after the last, doubling up to 10 minutes and
    staying there; the pace starts over only for a re-attach asked for
    ten minutes or more after the last one — a WebView2 that dies half a
    minute after every attach can't churn the room every few seconds.
    (A look finding the room no longer starts it over: the look 10 s
    after each attach always did.) A monitor changing shape is never
    held back. Should an attach fail, the wish stands: with no WorkerW
    yet (an early login, Explorer restarting) it is tried again every
    5 s; with the WorkerW there but the room's window unable to build (a
    broken or half-updated WebView2) after 10 s, doubling up to 10
    minutes, since every try makes and destroys windows. The static
    picture is put back meanwhile if the room had just been taken down,
    and the window opens only if you started the app yourself.
  - *Free its memory after 5 minutes covered* (off): the deep pause —
    controller hidden, page suspended, renderer trimmed to ~1 MB — for
    machines short on memory. It repaints from scratch on waking (a
    moment of Windows' own wallpaper showing through), which is why it is opt-in:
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

**One rule for WebView2's callbacks.** Whatever WebView2 calls back on
the main thread — a script's or a protocol call's answer, a page load,
an event, the end of a freeze chain — makes its window and webview
calls through one relay thread (`relay` in `wallpaper.rs`), never
directly. Tauri answers such a call made on the main thread there and
then, by looking the window up in its list; while it takes a window
down it holds that list mutably, and closing the window's WebView2
controller runs (or lets go of) those very callbacks. A direct call
then aborted the app ("RefCell already mutably borrowed", a panic in a
callback that cannot unwind): in 0.1.7 and 0.1.8 a re-attach after
standby did, and the black screen stayed until Windows restarted the
app. From any other thread Tauri queues the call instead.

Limits worth knowing: hovering over an icon doesn't reach the room;
each monitor shows its own copy of the room (only clear mode's widget
cards can differ from screen to screen); the screen check sees only
flat colours, so a layer gone missing in front of a detailed static
picture (a Spotlight photo) looks fine to it — in clear mode, a layer
whose page has no frame up looks fine too — and a wallpaper image (or,
in clear mode, a desktop picture) that is almost entirely pure black is
taken for a failure (the repairs run
once per half hour, and again after standby, a GPU-process loss, the
display coming back on, or uncovering it after a pause of a minute or
more). Troubleshooting:
`%APPDATA%\MyRoom\desktop.log` records every start (`MyRoom <version>
started`, and `login entry before this start: …` — what Windows' login
entry held — and `Start with Windows: on/off (tray)`), a quit from the
tray, every exit (`exiting`) and any panic
(`panic on thread …`), so an app that is simply gone says why. It says
what was attached where (`attaching
<n> monitor(s) to WorkerW …` and a line per monitor, written once the
attach has succeeded), every freeze, suspend and wake, and `session
locked` / `session unlocked`; the screen check writes `on screen <why>:
fine (…)`, `BLANK, <n>% #rrggbb = black: …`
followed by `inside its window: …` (the windows left in the layer's
window — evidence for what took the picture), `black after standby or a
dark display: straight to the re-attach` (or `wholly black, nothing of
ours on screen: …`) or `skipping ahead to repair
<step>/5, …`, `repair <step>/5: …` and `the room is back on screen` (or
`still blank after every repair` — or `after the re-attach that was
asked for it` — then `starting the repairs over`), or
`flat #rrggbb — the room's own content, left alone`; a routine look
that finds what the last one did stays quiet. Also `display off` /
`display on`, `hooks re-installed (<why>)` — after standby, or when
Windows saw keys or a press the input hooks did not (Windows removes a
hook that once answered too slowly, without a word; a hidden window
receives every key-down as raw input to notice) —, `keys typed for the
room went nowhere (nothing in front); …`, `<n> keys sent to the room
never reached the page …` (the heartbeat counts the page's key-downs;
the page is told again that it has focus, and reloaded if keys still
go missing; only counts are logged, never keys), `re-attach needed: <why>` (with `— in <n> s` when
paced), and for a failed attach `<error> - trying again every 5 s` (or
`trying again in <n> s, then ever less often` when the room's window
would not build), then `still trying (<n> s without the wallpaper)`
(with `; next try in <n> s` when backing off) once a minute at most,
and `wallpaper up after <n> s of trying`. `companion.json` is plain JSON you may edit
by hand — keep it UTF-8 (a UTF-8 byte-order mark is fine; PowerShell
5's `>` writes UTF-16, which is not), because a file that cannot be
read is moved to `companion.json.unreadable` and a fresh one started
(the same goes for `data.json`); starting the app with
`MYROOM_DEVTOOLS_PORT=9223` set opens Chrome DevTools for the wallpaper
pages at `http://127.0.0.1:9223` (and logs input decisions), and
`MYROOM_DEEP_AFTER_SECS=5` shortens the deep-pause delay (with that
option on) to watch the whole pause cycle, and `MYROOM_FAKE_BLANK_SECS=30`
makes the first look 30 s after the start read BLANK whatever is on
screen (`MYROOM_FAKE_BLANK_SECS: this look is made to read BLANK`) — to
watch a re-attach (hidden, a new window, shown once painted) without
waiting for a real lost frame.

### The dock over your windows

**Ctrl+Alt+M**, anywhere in Windows, brings MyRoom's dock up in front of
whatever is open (tray → **Bring up the dock** does too): the modules
along the edge clear mode keeps its dock on, and a line to jot something
down in, with the keyboard already in it. Enter adds the line and, a
moment later, puts the dock away; Esc, the shortcut again, a click beside
it or another window puts it away as it is — what was typed is still
there next time — and the window it was called from has the keyboard
back. A module opened from it lies over your windows as it does over the
room.

- **Settings → App → Dock shortcut** turns it off or changes the keys
  (press the button, then the keys). Only keys nothing else is using:
  two of Ctrl, Alt and Shift with one more key — one alone is some app's
  (Ctrl+F, Alt+F4) — or F13–F24; never the Windows key or F12, which
  Windows keeps for itself. Anything else is refused as it is pressed,
  with the reason, and the row goes on listening; the desktop app holds
  to the same rules (`parse` in dock.rs, `hearHotkey` in
  `src/features/settings/hotkey.ts`) and puts a kept shortcut that breaks
  them back to Ctrl+Alt+M. Keys another app has registered already —
  Windows gives a combination to whoever asked first — are not kept: the
  ones before stay, and the answer names the refused ones (`refused`).
  Kept on this PC (`dockShortcut` in `companion.json`, `{ on, keys }`);
  `GET` and `POST /api/dock` are for this PC's own pages, as the
  reminders routes are, and answer 404 in the Node script, where the row
  is not shown.
- **The window** (`desktop/src-tauri/src/dock.rs`) is see-through and
  always on top, covers the part of the pointer's monitor the taskbar
  leaves, and shows the same web build at `/?dock#/room`, where the room's
  place is taken by `src/app/shells/DockShell.tsx`. It is made when first
  wanted, kept hidden for ten minutes after it was last put away (the
  second time it is there at once), and then taken down: it costs nothing
  while it isn't used. The page says `{ myroom: 'away' }` through the
  host bridge when it is done; the app fires `myroom-dock` at the page
  each time it comes up.
- It is the hub's own data, through the same storage: a line added there
  is on every device the way any other is.

### Updates

The app keeps itself up to date (`desktop/src-tauri/src/updates.rs`):
three minutes after it starts and every six hours from then on it asks
GitHub for the latest release. A newer one's `MyRoom-setup.exe` is
fetched with Windows' own `curl`, held to the size and SHA-256 GitHub
gives for it, and run unseen (`/S /UPDATE`) at a quiet moment — nobody
has touched the PC for five minutes and no MyRoom window is open; the
wallpaper doesn't count. The room is gone for a few seconds and comes
back; what the installer asked last time (the 3D rooms) it does again.

**Settings → App → Updates** says which version this is and what is
waiting, checks or installs now, and **Install updates by itself** off
leaves the installing to that button. Both are this PC's own
(`updatesInstall` in `companion.json`; `GET` and `POST /api/updates`,
404 in the Node script). A version that was tried and didn't take
(`updatesTried`) is left to the button, rather than tried again all day.

- **The releases are private**, as the repository is, and stay so
  (owner's decision, 2026-12-11). The app asks GitHub as anyone would
  first, and sends nothing but the request; told "not found", it asks
  again through GitHub's own command-line tool — `gh api` for what is
  newest, `gh release download` for the installer, held to the same size
  and SHA-256. So each PC that is to update itself needs
  [GitHub CLI](https://cli.github.com) installed and `gh auth login` done
  once, as an account that can see the repository. The sign-in is `gh`'s,
  in Windows' credential store: the app never asks for it or reads it,
  and no token is in `companion.json`. Settings says which of the three
  is missing — no `gh`, nobody signed in to it, or an account that can't
  see the releases.
- **A release's files are never swapped** once it is out: an app that has
  that version already will not look at it again.
- Windows can hold the program's file for a while after MyRoom has closed.
  The installer waits for it, two minutes at most (`windows/hooks.nsh`,
  `WaitUntilWritable`). Still held then, a silent one stops before it has
  changed anything: MyRoom starts again as it was and Settings says the
  update failed.
- A copy run out of `target\` looks only when asked and installs nothing.

### Automatic online sync

In **Settings → Online services**, turn on Online for this Windows PC,
connect a calendar or task account and link the items to sync. Online is
off by default. A change on just one side of an approved pair can sync
automatically. If both copies changed, open the list in Settings and choose
the copy to keep. A missing, deleted or unsupported item pauses its pair.
Quitting MyRoom from the tray stops background work.

The desktop app can keep syncing with its window closed, including when
the wallpaper is off or suspended. The scheduler in
`desktop/src-tauri/src/sync_jobs.rs` checks after 15 seconds, then once a
minute while idle. It opens a short-lived hidden page only when this PC
serves its own room, Online is installed and enabled, a planner account
is connected and a complete link refers to a live local item. A PC
following another room leaves automatic sync to the host.

The hidden page and visible desktop sessions share the Web Lock
`myroom:auto-sync:v1` and a per-account check time. The normal interval
is five minutes. The tray waits progressively longer after failures, up
to 30 minutes, and returns to five minutes after success. The same
review and write logic in `src/features/syncProviders` runs in both
places. Normal companion writes notify sibling WebViews through the
existing change feed.

**Concurrent edits.** Sync sends a conditional POST to
`/api/collection/{collection}/{id}` with the reviewed `expected` record and
the replacement `entity`. The host compares the full record and saves in
one operation. A missing or changed record returns HTTP 412. A stale sync
cannot recreate a deleted task or replace an intervening edit. A host
without this method rejects the request. Normal writes still use PUT.

**Helper protocol.** The Windows host starts
`http://127.0.0.1:13180/?sync=<job>#/sync` with a fresh 32-character
lowercase hexadecimal identifier. Both requests below require a local,
same-origin JSON POST with the `X-MyRoom-Online: 1` header. The host
does not relay these requests to a followed room.

1. Within 45 seconds the page posts `{ "job": "<job>" }` to
   `/api/online/sync/claim`. Only one claim can receive
   `{ "claimed": true }`.
2. After a single pass it posts `{ "job": "<job>", "ok": true }` to
   `/api/online/sync/complete`, setting `ok` to false on failure. The
   host acknowledges with `{ "ok": true }` and destroys the helper.
   The running job expires after 180 seconds. Expired, duplicate and
   out-of-order requests receive HTTP 409.

**Portable data and approval.** The planner stores the pair IDs, scope
and last agreed content digest in `core.providerLinks`. Approval is
bound to that exact pair and baseline in this desktop origin's local
storage. Both the Rust and Node record servers clear the baseline on
imported links and on links whose local tasks or events were imported
or changed outside the desktop's own loopback pages. This includes
edits from paired devices, relays and browser extensions. The pair
stays visible for review. For matching copies, choose **Enable
automatic sync** to approve the pair on this PC again.

### Reminders

Settings → **Reminders** (off until turned on, per PC): Windows
notifications for what is due — in the morning one notification with
what is on Today and the day's events, each timed event again a while
before it starts, and in the evening the habits still open. The app
raises them because it is the one surface that is always running; what
they say is still worked out by the modules.

**Pages plan, the app rings.** A wallpaper page cannot be the one to
fire: behind a maximized window it is parked at a breakpoint for most of
a working day, and with the wallpaper off there may be no page at all.
So the two halves are split the way the taskbar's look is:

- **A page plans.** Each module that reminds about something says so in
  its manifest (`capabilities.reminders`, docs/MODULE_CONTRACT.md →
  "Reminders") and answers, from its own data, what there is to say on
  the days ahead. `src/features/reminders` asks every one (the registry
  is all it knows of them), gives each answer its moment — the morning's
  and the evening's hour and the lead time are the user's — and hands
  the app the plan: three days of `{ id, at, until, title, body, path }`.
  Every hub page of this PC does this (each wallpaper layer, the window,
  a browser tab, the new tab): at once, again a second and a half after
  the data or the settings change in front of it, on coming back into
  view, and when the day turns. They all make the same plan; the last
  one stands.
- **The app keeps it and raises it** (`desktop/src-tauri/src/reminders.rs`):
  the plan lives in `%APPDATA%\MyRoom\reminders.json` with the ids
  already raised, and every 5 s whatever has come due (`at` ≤ now ≤
  `until`, never raised) becomes a Windows notification. An id is raised
  once, ever — however many pages hand over the plan, across restarts —
  and it names the thing, not its wording: `morning:<day>`,
  `<module>.<kind>:<day>` (an evening one), `<module>.<kind>:<item>:<day>T<time>`
  (a timed one; changing the lead time raises nothing twice, moving the
  event does remind again). `until` is how late it is still worth
  showing: a PC asleep at nine shows the morning's on waking, until the
  day ends; an event's until five minutes after it began.

**Keeping the plan true.** A plan is only as good as the data it was
made from, and pages hear of each other's writes only within one origin
— not of a phone's, another PC's or an AI agent's. So the store counts:
`rev` moves on every write to the data, on every change the followed
room is found to have, on joining or leaving a room, and when the
reminders choice changes; a page reads `rev` *before* it reads the data
and sends it back with its plan. A plan is out of date when its `rev` is
not the store's, or it was made on a day now over, or it comes from
before this start. Then:

- an awake page usually brings a new one within seconds, by itself;
- if none has for 20 s (3 s when something is due), the app opens MyRoom
  **unseen** at `#/reminders` — a hidden window that plans once — and
  closes it when the plan arrives, or after 40 s. A plan that is out of
  date on arrival (a follower's reads can themselves bring news) is
  asked for again at once, then after 30 s, 2 min, 10 min and every
  half hour, so nothing can spin; the log says `reminders: no page of
  this PC planned after a change; planning unseen` the first time;
- something due is never raised from a plan known to be out of date —
  the habits may have been ticked on the phone since — unless no newer
  one comes for 45 s: late and possibly stale beats never.

Only the companion that answers the port keeps a plan: an app riding on
the Node script hears from no page.

**The notification** is a Windows toast raised through the toast API
itself (the `windows` crate already in the tree) — not
`tauri-plugin-notification`, whose click events arrived in 2.6 and need
a newer Tauri and a second WebView2 binding than the wallpaper is built
on. Title, then up to two lines (a morning with more has the rest share
the last). They are raised under the app's identity,
`com.myroom.companion` — the one the installer's Start menu shortcut
carries. At start the app also writes its name and icon for it
(`HKCU\Software\Classes\AppUserModelId\com.myroom.companion`:
MyRoom, and the web build's `icons/icon-192.png` by its plain path), so
a toast says MyRoom even where the shortcut is gone, and logs whether
Windows allows them (`reminders: on; Windows notifications: allowed` —
or `switched off for MyRoom in Windows' notification settings`; `not
asked about yet` before the first one under an identity). Do not disturb
and focus sessions are Windows' own, and hold them back as for any app.
A **development build** (run out of `target`) raises under an identity
of its own, `com.myroom.companion.dev` — *MyRoom (development)*: Windows
keeps an identity's name and icon for the session once it has shown a
notification under it, and a build whose icon lives in the repository's
`dist` must never speak as the installed app (the first test run did, by
a path Windows could not read, and the installed identity's icon stayed
blank until sign-out — tasks/lessons.md).

**A click** opens MyRoom's window where the reminder points — the
dashboard for the morning's, the event, Habits — in the shell the hub
opens in. It arrives as a link: the toast is activated by protocol
(`myroom:open?path=/simple/calendar/event/<id>`), Windows starts the
app with it, and the single-instance guard hands it to the copy already
running, so it works from the notification centre hours later and after
a restart. The scheme is registered in
`HKCU\Software\Classes\myroom`, pointed at this executable on every
start of an installed copy, like the login entry; a development build
registers itself only while nothing that still exists is registered.
Only a route this app wrote is opened (`/…` in the characters routes are
made of): anything else in a `myroom:` link is ignored. The uninstaller
removes both keys (`windows/hooks.nsh`).

**The routes** — desktop app only, and only for this PC: a remote caller
gets 403 even with the right password (each device reminds for itself),
a follower never relays them, and a page that says `Origin: null` gets
403 too (a sandboxed iframe on any website does, and could plant
notifications of its own wording).
`GET /api/reminders` answers `{ supported: true, prefs, rev }` — `prefs`
is this PC's choice exactly as a page stored it (`companion.json` →
`reminders`; the app reads only its `on`).
`POST /api/reminders` `{ prefs }` keeps it and answers the same.
`PUT /api/reminders/plan` `{ rev, entries: [{ id, at, until, title,
body, path }] }` replaces the plan: at most 200 entries, moments in ms
since 1970, no id twice, `path` a route — anything else is 400 and the
plan before stands.
`POST /api/reminders/test` raises one notification now (Settings →
Reminders → *Send a test*).
The Node script cannot raise a notification and says so: its
`GET /api/reminders` answers `{ supported: false }` (this PC only, 403
to a paired device) and it has none of the other routes. A page takes
that — or the 404 of a desktop app from before reminders — to mean it
must raise its own, and does not ask that companion again while the page
lives (`src/adapters/companion/companionReminders.test.ts`).

**Without the desktop app** — a browser tab, the installed PWA, the new
tab with no app running — the same plan is raised by the page itself
with the browser's notifications, and so only while MyRoom is open in a
tab: there is no push server (V1 is local-first), and Settings says so
in as many words. The choice then lives in that browser
(`localStorage`), one tab holds a lock and is the one that raises, and
what was raised is written down for the others. A device that opened
the room over the Wi-Fi gets none: browsers allow notifications on https
and localhost only. Nor does a module's own page (the standalone shell,
a module app): planning is the hub's, mounted by its two shells
(`RemindersHost`) — with the desktop app that makes no difference, since
the app plans unseen whenever no hub page does.

If the API contract ever changes, change it in BOTH servers and in
`src/adapters/companion/` (`companionStorage.ts` for records,
`companionApi.ts` for ping, sharing and the desktop picture) — the conformance and auth
suites cover the Node server; the Rust server must stay a faithful
mirror. Known divergence: the desktop app lists one Wi-Fi address (the
one that routes out), the Node script lists every interface.

## Using it from each surface

- **Browser / PWA**: open `http://localhost:13180` — served by the
  companion, same-origin data. From another device, open the Wi-Fi
  address shown in Settings and enter the sync password once. Each
  standalone module is also an app of its own at its folder
  (`http://localhost:13180/tasks/` — docs/DEVELOPING.md → "Module
  apps"), on the same data. Both servers answer a folder that has a page
  with that page, send `/tasks` on to `/tasks/`, and boot the app shell
  for any other address that is no file.
- **Extension**: nothing to do — the new tab pings the companion and
  connects when it's running (falls back to its own local data when
  not). The manifest grants `host_permissions` for localhost.
- **Desktop app**: nothing to do — wallpaper mode is the room behind
  your icons, same-origin data, typing included.
- **Clear mode** (Settings → Room → Background → Clear) shows the
  desktop's own wallpaper behind the modules on every surface of this
  PC: the desktop app's wallpaper layer lets Windows draw it, and the
  window, browser tabs and the new tab borrow the picture from
  `/api/desktop-picture`. A device on the Wi-Fi (or a page
  with no companion at all) gets a quiet gradient instead — the picture
  stays on its own PC — and Settings → Room says which it is.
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
- The desktop picture (`/api/desktop-picture`) is served to this PC
  only — never to a paired device, never relayed to or from a followed
  PC — and is only ever read, never written.
- Multi-writer conflicts are last-write-wins; fine for one person's
  devices.
