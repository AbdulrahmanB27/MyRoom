# Developing MyRoom

Everything about building, running and publishing MyRoom from source.
Using MyRoom needs none of it — the README's downloads are the whole
product.

## Prerequisites

- [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22 or
  newer — enough for the web app, the extension and the companion
  script.
- Only to build the **desktop app**: Rust via [rustup](https://rustup.rs)
  and Visual Studio Build Tools with the *Desktop development with C++*
  workload. Without Rust, `npm run desktop:build` stops with
  *"failed to run 'cargo metadata' … program not found"* — cargo is
  Rust's build tool.

```powershell
git clone https://github.com/AbdulrahmanB27/MyRoom.git
cd MyRoom
npm install
npm test
```

## What each command gives you

| Command | Result |
| --- | --- |
| `npm run dev` | The **dev server**: MyRoom at `http://localhost:5173`, reloading as the code changes, with its own throwaway data (browser IndexedDB). For working on the UI. |
| `npm run build` | The web app, typechecked and built into `dist/` — MyRoom's page, and a page for each module as an app of its own ([Module apps](#module-apps)). |
| `npm run desktop:build` | The Windows installer, into `desktop/src-tauri/target/release/bundle/nsis/`. |
| `npm run build:extension` | The new-tab extension: `dist-extension/` (load unpacked) and `dist-extension.zip`. See [BROWSER_EXTENSION.md](BROWSER_EXTENSION.md). |
| `npm run companion` / `companion:install` | The **companion script** (below). |
| `npm run build:mcp` | The MCP server that lets AI agents use your data. See [AGENT_ACCESS.md](AGENT_ACCESS.md). |
| `npm test` / `npm run lint` | Platform-core tests / ESLint. |

## The companion, and the companion script

MyRoom keeps its data in one file, `%APPDATA%\MyRoom\data.json`.
Something has to own that file and hand it to whichever MyRoom screen
asks for it — the wallpaper, a browser tab, the new-tab extension, a
phone. That something is the **companion**: a tiny
web server on `http://localhost:13180`.

The **desktop app has the companion built in** (in Rust,
`desktop/src-tauri/src/server.rs`). The **companion script**
(`companion/server.mjs`) is the same server in plain Node.js, with the
same routes and the same data file. It exists so the data layer can be
developed and tested without compiling the desktop app, and for a PC
where someone wants MyRoom in a browser or the extension but not the
desktop app. `npm run companion:install` makes it start at
login; `companion:uninstall` undoes that. The two are interchangeable —
never run both at login.

Nobody using the downloads needs the script: the desktop app already is
the companion. Details in [COMPANION.md](COMPANION.md).

## Module apps

The web build is more than one page. Besides MyRoom's own `index.html`,
`npm run build` writes, for every module that declares
`supportsStandalone`:

```text
dist/manifest.webmanifest         MyRoom's manifest, with a shortcut per module
dist/tasks/index.html             the Tasks app's page
dist/tasks/manifest.webmanifest   its manifest: "MyRoom Tasks", in the module's accent
dist/tasks/icon.svg  icon-192.png  icon-512.png
…and the same for ideas/, habits/, goals/, quotes/, schedule/, calendar/
```

The shortcuts put the modules on the installed MyRoom icon's menu
(right-click on a desktop, long-press on a phone); each opens the
module's standalone route in MyRoom's own page (`./#/tasks`). The pages
are what lets a module be **installed by itself**: a browser installs one
app per manifest and tells apps apart by path, and `/#/tasks` and
`/#/habits` are the same page to it — hash routes alone can only ever
install "MyRoom".

A module's page is MyRoom's `index.html` one folder down: the same
bundle (`../assets/…`), the same `../boot.js` (still external, for the
extension's CSP), its own manifest and icon, and
`<meta name="myroom-app" content="tasks">`. The bundle reads that mark
(`src/core/pwa/moduleApp.ts`) and builds a router with that module's
standalone route and nothing else (`src/app/router.tsx`) — every other
address leads back to the module. Hash routing and the relative base are
untouched: the address is `…/tasks/#/tasks/today`, and one `dist/` still
runs wherever it is served from.

All of it comes from the module registry, through `tools/pwa` (a Vite
plugin, see `vite.config.ts`). Nothing lists the modules by hand:

- **`registry.ts`** reads the registry *from its source*:
  `src/modules/index.ts` for which manifests are registered and in what
  order, each `manifest.tsx` for `id`, `name`, `description`,
  `basePath`, `accentColor`, `icon` and `supportsStandalone`. It parses
  the files and never runs them — a manifest imports its views, and the
  views need a browser (several touch `window` as they load). So those
  seven fields must be written as plain values: a string, `true` or
  `false`, an icon imported from `lucide-react`. `npm test` and the build
  name the field that is not.
- **`icons.ts`** draws each app's icon: the module's lucide icon in the
  surface colour on the module's accent (the light theme's values from
  `src/styles/index.css`), full-bleed like MyRoom's own, so one picture
  serves a launcher that masks it and one that does not. The PNGs are
  drawn in the build with no rasteriser to install: a lucide icon is
  round strokes only, and a round stroke is every point within half its
  width of the line. Markup it does not know stops the build rather than
  being drawn wrong.
- **`apps.ts`** writes the manifests and makes a module's page out of the
  built `index.html`. MyRoom's manifest starts from the hand-written
  `tools/pwa/hub.webmanifest` — name, colours, icons are edited there; it
  is no longer a file in `public/`.
- **`plugin.ts`** emits the files in a build and serves the same ones
  from `npm run dev`, so `http://localhost:5173/tasks/` is the Tasks app
  in dev too.

What follows from that:

- **Identity.** A module app's manifest has `start_url` and `scope` of
  `./` and no `id`. An `id` is resolved from the site's root, which a
  build with a relative base does not know; left out, the app's identity
  is its folder's address, right wherever the build is served. Changing
  a module's `basePath` therefore makes it a new app to the browser.
- **A module's folder is its `basePath`**, beside `assets/`, `icons/`,
  `wallpapers/` and the companion's `/api/`. The build refuses a module
  that would take one of those names.
- **Data is shared, on purpose.** The apps are pages of the same origin,
  so on a device they read and write what MyRoom does: the same
  IndexedDB, or the same companion. A task added in *MyRoom Tasks* is in
  the room. A module app is a window onto one module, not a second store.
- **Offline.** One service worker (`public/sw.js`, beside MyRoom's page,
  registered from whichever page is open) serves them all: each page is
  kept under its own address, never one page's copy for another's.
- **Where the install is offered.** On a module's own page the
  standalone shell shows one quiet action, *Install Tasks as an app*,
  while the browser is offering an install (`beforeinstallprompt`, in
  Chrome and Edge — `src/core/pwa/installPrompt.ts`). MyRoom's own page
  shows nothing and leaves it to the browser, as before. Firefox and
  Safari have no such event; there the install is in the browser's menu
  (Safari: Share → Add to Home Screen).
- **Servers.** A module's address is its folder *with its slash*
  (`/tasks/`). Both companions answer a folder that has a page with that
  page, and send `/tasks` on to `/tasks/` (`handleStatic` in
  `companion/server.mjs`, `static_answer` in `server.rs`); if another
  server answers `/tasks` with the page itself, the page moves the
  browser on. A real install needs a secure address: `localhost` is
  one, a phone on `http://192.168.…` is not (it can still add the page to
  its home screen as a shortcut).
- **Not the extension, not the wallpaper.** `npm run build:extension`
  builds with `--mode extension`: no module apps, and MyRoom's manifest
  exactly as it is written — an extension is not a web app. The desktop
  app's wallpaper layers and window load `index.html` as they always
  did; its bundled `dist/` carries the module folders only because its
  server also serves the web app at `http://localhost:13180`.

To see it: `npm run build`, `npm run preview`, then
`http://localhost:4173/tasks/` in Chrome or Edge — DevTools →
Application → Manifest shows *MyRoom Tasks* and anything that would keep
it from being installed.

## Reminders: seeing real notifications from a development build

`desktop/src-tauri/src/reminders.rs` and `src/features/reminders` are
covered by unit tests (`cargo test reminders`, `plan.test.ts`), but a
notification is only proven by looking at one. A development build can
be run beside nobody's data:

- **Quit the installed app first** — one port, one single-instance lock.
- **Point it at a scratch folder**: the app reads `APPDATA` for
  `data.json`, `companion.json`, `reminders.json` and `desktop.log`, and
  WebView2 reads `WEBVIEW2_USER_DATA_FOLDER` for its profile. Put
  `{"wallpaper":false}` in `<scratch>\MyRoom\companion.json` to keep the
  desktop out of it, and start with `--autostart` so no window opens.
  `MYROOM_DEVTOOLS_PORT=9224` lists its pages at
  `http://127.0.0.1:9224/json` — which shows where a click took the
  window.
- **Start it outside an agent's sandboxed shell** (WMI's
  `Win32_Process.Create` running `cmd /c "set APPDATA=…&& …exe"`): what
  it registers for Windows — the `myroom:` link, its identity — must
  reach the real registry.
- **Turn reminders on and seed something due**: `POST /api/reminders`
  `{ prefs: { on: true, … } }`, records through
  `PUT /api/collection/<name>/<id>`. With no page open the log says
  `planning unseen` after 20 s, then `reminders: raised <id>`.
  `PUT /api/reminders/plan` with the `rev` just read and an entry whose
  `at` has passed raises one at the next 5-s tick — the quick way to see
  a text or try a click. `Start-Process 'myroom:open?path=/simple/tasks'`
  is what a click does.
- A development build raises as **MyRoom (development)**
  (`com.myroom.companion.dev`) and takes the `myroom:` link only while no
  installed copy holds it. Afterwards remove
  `HKCU\Software\Classes\myroom` if it points at `target`, and start the
  installed app again.

Screen captures from a script need `SetProcessDPIAware()` first: without
it a 200 % screen is captured as its top-left quarter, and the toast (in
the lower right) is never in the picture.

The page raising its own (no desktop app) is tested against the Node
script on another port (`node companion/server.mjs --port 13193 --data
<scratch> --dir dist`) in a browser that grants notifications, or with
`window.Notification` replaced by a recorder.

## The 3D rooms

See the [room audit](ROOM_AUDIT.md) for screenshots, the close-up interaction and the measured asset changes.

*Study Loft 3D*, *Pine Cabin 3D* and *Seaside Studio 3D* are presets
like the drawn loft, plus a scene drawn over a still picture of itself.
One scene draws all three; a room is a folder of files and a module
that builds them. Each part is rebuilt on its own:

| What | Where | Made by |
| --- | --- | --- |
| The scene's code (three.js) | `src/features/room/scene3d/` — a lazy chunk, loaded only by a room that shows such a preset | hand |
| A room's model (`room.glb`), its lightmaps, `room.json` | `public/wallpapers/<room>-3d/` | `scripts/room3d/build.py`, in Blender, from `scripts/room3d/rooms/<room>.py` |
| Its three still pictures (`poster-*.webp`) | the same folder | screenshots of the scene itself |
| Its preset: name, hotspots, faces | `src/features/room/presets.ts` (`room3d(...)`) | pasted from what `build` prints |

**A room's model and its light** come from [Blender](https://www.blender.org)
(5.x), headless. `build.py` makes every object from code, packs two
lightmap atlases, and bakes the room's diffuse light — no colour — once
per hour with Cycles, and once more for each lamp that can be switched,
alone; the page adds the lamps that are on to the hour's light and
multiplies that with each
surface's own colour or a texture it draws on a canvas
(`drawnTextures.ts`), so nothing blurs at 4K and the calendar can show
today. Materials are matched by name (`RULES` in `bakedScene.ts`).

```powershell
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"   # wherever yours is
$room = 'cabin'                                                             # loft, cabin, seaside
& $blender -b -P scripts/room3d/build.py -- build --room $room      # room.glb, room.json, and <room>.blend in %TEMP%\room3d
& $blender -b $env:TEMP\room3d\$room.blend -P scripts/room3d/build.py -- preview --room $room --phase dusk   # a Cycles look before baking
foreach ($hour in 'day','dusk') {
  & $blender -b $env:TEMP\room3d\$room.blend -P scripts/room3d/build.py -- bake --room $room --phase $hour  # about 7 minutes each on a laptop GPU
}
& $blender -b $env:TEMP\room3d\$room.blend -P scripts/room3d/build.py -- bake --room $room --phase night --samples 240   # dim light is grainy: more samples
& $blender -b $env:TEMP\room3d\$room.blend -P scripts/room3d/build.py -- bake --room $room --lamp lantern   # each lamp with a light of its own
& $blender -b -P scripts/room3d/build.py -- spots --room $room      # the lines for presets.ts again, nothing written
```

The saved Blender file holds the light receivers. The export step rebuilds
the meshes with detail from `rooms/details.py` and `rooms/tabby.py`.
`kit.Patch` reuses a region of an existing lightmap chart. The exporter
checks the chart dimensions and order before writing the GLB. The close-up
geometry receives that baked light but casts no additional baked shadows.
The GLB includes normals for view-dependent reflections on metal and glaze.
Use the running scene to review the final models. A Cycles preview of
the saved file shows just the receivers.

A change to the receivers can move the charts whenever an object is added or
resized, so all three hours and every lamp are baked again after it — but not after a
change that leaves every surface where it was (a colour, an object
split into parts, how far a leaf sways): it prints a `layout`
fingerprint for each atlas, and while both are what they were, the
light already baked still fits. It also prints each hotspot's outline,
and each face's card, as the camera at rest sees them — paste those
lines into the room's `room3d(...)` in `src/features/room/presets.ts`
when an object moved — and says whether every face is seen whole from
the camera, naming what stands in front of one that isn't. `--device
cpu`, `--size` and `--samples` are there for a quick try.

`bake` writes each atlas as an 8-bit picture of the light divided by a
scale it notes in `room.json` (`light`): nearly the atlas's brightest
texel, but never more than 32 times its median. Without that cap a lamp
whose own shade is in the atlas — lit from inside at a hand's width —
sets the scale, and the sheets across the room are left a few shades of
black. If a bake prints a scale near 12 (the ceiling), look for what is
that bright.

**The scripts**: `kit.py` is what every room is built with — a material
is a name and the colour it bounces, a `Part` is one exported object,
and `box`, `lathe`, `tube`, `leaf`… add faces to one, each with a place
in a lightmap chart. `rooms/common.py` is the furniture the rooms after
the loft share: every module's object with its face (`quote_frame`,
`pinboard`, `wall_clock`, `wall_calendar`, `clipboard`, `monitor`,
`pad_on_stand`, `idea_box`), the cat, a mug, a cup of pens, lights on a
string, and the lights every bake needs (the window's sky and sun, the
room behind the camera). `rooms/loft.py` keeps its own lines, exactly as
they were when it was the only room: its baked light depends on them.

**A new room** is a module in `rooms/`: `FOLDER` (ending in `-3d`: the
installer's *3D rooms* box leaves out every `dist\wallpapers\*-3d`
folder, and the preset's id is the folder's name), the camera, its
materials, `build()` (the walls, the window, the desk, then the
modules' objects placed with `common`'s functions and whatever is its
own), `light(phase, fx)`, and optionally `SCENERY` (what the window
looks out on: `city`, `forest` or `sea` — `windowView.ts`; a new view is
three layered pictures in `drawnTextures.ts` and a sky for each hour)
and `LOOK` (exposure, haze and dust by the hour, where they should
differ from the loft's — `PhaseLook` in `bakedScene.ts`). A material
name the page should draw a texture for goes into `RULES` there, with
the texture in `drawnTextures.ts`; any other is drawn in its flat
colour. Keep the camera and the sizes of the faces the rooms share —
they are what makes a widget readable from across the room — and look
at `preview` at all three hours before baking. Two things a room owes
its faces are easy to miss there: a wall darker than paper (sheets
vanish into a white one), and something that lights the wall after dark
(lights on a string do it evenly; one lamp leaves the far sheets
unreadable — `PhaseLook.sheets` gives the paper that is read a least
light of its own after dark, for when someone turns the lights off). Then: bake, add the `room3d(...)` preset, take its still
pictures.

**Faces** are what makes an object a module's: the flat sheet or screen
it is shown on (`FACES`, written to `room.json`). `panel` is where the
module opens once the camera stands in front of it, `card` where its
widget shows from across the room — the same rectangle unless given (a
cork board is the Goals' panel, the card pinned on it their card; the
calendar's card is its page under the picture). A face must be flat, be
seen whole from the camera at rest with nothing in front of it (a lamp,
a plant — `build` checks), and be a sheet the page can write on:
`drawnTextures.ts` draws those as stationery only — paper, rulings, the
calendar's picture and date — never words. The camera's way to a face
is a straight line from wherever it is, so keep that line clear too.

**What answers the pointer** is decided by name: every `hs_<module>`
node is that module's object (it lights, says its name, opens the
module), every `do_<thing>` is something to play with, and the nodes
whose names start with `cat` are the cat — a body, a head hinged at the
neck and a tail hinged at its base, so `bakedScene.ts` can lift one and
swish the other when it is clicked.

**A thing** is made in the room module with `thing(name, does=…)`
(`kit.py`): parts named `do_<thing>`, or `do_<thing>_<n>` for pieces
that move apart (the pens; the cup they stand in is a part of its own),
each turning about its own origin, and the rule written to `room.json`
(`things`) — `swirl`, `spin`, `wobble`, `swing`, `flutter`, `hop`,
`slide`, `rustle` or `switch`, which `scene3d/things.ts` carries out.
Keep the moves small: the light on a thing and the shadow under it are
baked where it stands.

**A lamp** is a `switch` thing and a `lamp(name, light, nodes=…)`
(`kit.py`): the Blender lights it is, how bright it is at each hour and
the parts that glow with it. Its light is baked by itself (`bake --lamp <name>` → `lamp-<name>-A/B.webp`, grey, its scale and
colour in `room.json`), and the hours are baked without it; up to three
of a room's lamps can be (the shader adds them). One without a light — a
candle — is only its flame: no bake.
Nothing is outlined; a preset's hotspots (printed by `build`) are the
keyboard's buttons and what rides on the room is anchored to.

**What is alive in a room** is listed in its `room.json` (`fx`, from
the room module's `FX`): the window (the sky, the weather and the dust
in its light are placed by it), the monitor's screen, a string of
bulbs, a lamp, a candle, steam, and `glows` — any other lamp or flame
(`glow(...)` in `common.py`). Only the window is in every room.

**The still pictures** are what a room shows until its scene is ready,
in the editor, and for good where WebGL can't run — so they are the
scene's own frames. With the dev server up and the room on the preset,
open `http://localhost:5173/?poster=day#/room` (then `dusk`, `night`) in
a 2560×1440 window: the scene holds still at that hour with nothing
that dates it (no month on the calendar, the clock at ten past ten),
in the weather the room has when none is chosen (it snows on the
cabin). Save the canvas — the widgets on the objects and the room's
controls are page elements, not part of it — as `poster-<hour>.webp`.
Retake them whenever the model changes what the camera sees.

**Uploaded rooms** ([CUSTOM_3D_ROOM.md](CUSTOM_3D_ROOM.md)) share the
camera and the frame loop with the presets and nothing else. The
starter room people download is `public/wallpapers/room-template.glb`,
made by `scripts/room3d/template.py`:

```powershell
& $blender -b -P scripts/room3d/template.py
```

To try the check, upload it in the editor (*Wallpaper → Custom 3D
room…*), then break it: a `.glb` is a JSON chunk and a binary one, so a
renamed node (`face_tasks` → `sheet_tasks`), a deleted `cameras` entry
or an added `extensionsRequired` makes a file that should be refused
for exactly that. The check draws the model, so it needs WebGL: run it
in a browser, not in Vitest (the file and name reading are unit-tested:
`modelFile.test.ts`).

**Look at it in Firefox too.** Text on a face is the page's own, laid
on the picture by a CSS transform, and Gecko draws text in pieces under
any transform with perspective in it — so there the faces are placed by
the nearest affine transform (`quadTransform` in `faces.ts`). Firefox's
own screenshots (and headless Firefox) re-render the page and show
nothing wrong: only the window itself does, so capture that (Windows:
`PrintWindow` on a visible Firefox).

**Measuring**: in the dev build `window.__room.stats` counts frames drawn
and the milliseconds they took. At rest a room draws 30 frames a
second, a full 60 only while the camera is moving;
`window.__room.settledOn('<module>')` says when a journey has ended
(about a second, and the panel's transform is then gone). Measure with
nothing else on the GPU — not during a bake — and in a window that is
on screen: a browser whose display is asleep draws a frame a second.

## Extensions and online services

Start with [the extension guide](EXTENSIONS.md) for a JSON list or
an integrated module. The in-app catalog and [Pages store](https://abdulrahmanb27.github.io/MyRoom/)
share `src/features/extensions/catalog.json` and the same TypeScript validator.
Run `npm run build:store` with Node 24 to generate `dist-store/`. The Pages
workflow publishes just that folder when store inputs change on main.

[Online services](ONLINE.md) run through the Windows host. The server
checks the request origin, install flag, consent, account and supported
provider operations. Keep credentials out of planner storage. Add tests for
both the provider mapping and the native request rules when changing them.
Verify `cargo test --locked --manifest-path desktop/src-tauri/Cargo.toml`
on Windows and run `npm test` before publishing.

## Publishing a version

1. Raise `version` in `package.json`, `desktop/src-tauri/tauri.conf.json`
   and `desktop/src-tauri/Cargo.toml`. Match the package versions in
   `package-lock.json` and `desktop/src-tauri/Cargo.lock`. Run `npm test` and
   `npm run check:lock`; commit. The release build starts with `npm ci`
   (npm 10, Node 22), which refuses a lock file out of step with
   `package.json` — and an `npm install` on this Windows machine can
   leave one so: it never downloads Tailwind's WebAssembly fallback, so
   two of the packages bundled inside it went unrecorded (from 0.1.2
   on), and `npm ci` stopped the release builds. `check:lock` runs CI's
   exact check.
2. Tag and push the tag:

   ```powershell
   git tag v0.2.0
   git push origin v0.2.0
   ```

`.github/workflows/release.yml` then builds both downloads on
GitHub's Windows machines (about fifteen minutes; the **Actions** tab
shows progress) and publishes them as a release under fixed names, so
the README's `releases/latest/download/…` links always get the newest.
Private repositories spend about 30 of the monthly free Actions minutes
per release (Windows machines count double).

The automatic *Source code* archives GitHub adds to every release leave
out the development-only files — this folder, `tasks/`, `CLAUDE.md`,
`.github/` — via `export-ignore` in `.gitattributes`.

## Working from several machines

Commit and `git push` when you stop, `git pull` before you start, on
every machine. Run `npm install` again whenever `package.json` changed.

A development build (anything run from `desktop/src-tauri/target/`)
never registers itself to start with Windows, and only one copy of the
app runs at a time — so with the installed app running, a development
build just opens the installed one's window. Quit the installed app from
its tray icon first.
