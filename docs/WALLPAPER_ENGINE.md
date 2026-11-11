# Running MyRoom as a Wallpaper

Room mode is designed to live on the desktop: the wallpaper is the
interface, and hotspot regions mapped onto it open the modules as
floating overlays — or, in clear mode, your own desktop picture sits
behind the modules as glass tiles, a dock or widget cards. This
document covers packaging it for
[Wallpaper Engine](https://www.wallpaperengine.io/).

**No Wallpaper Engine?** The MyRoom desktop app does this itself: it
draws the room behind your desktop icons, forwards mouse *and keyboard*
(so text fields work — the one thing Wallpaper Engine refuses), and
shares the companion's data. See docs/COMPANION.md → "Wallpaper mode".
The rest of this page is for people who already run Wallpaper Engine.

## How it works

- The build uses a **relative base** (`base: './'` in vite.config.ts) and
  **hash routing** (`createHashRouter`), so the same output runs from a
  web server or straight off `file://` — which is how Wallpaper Engine's
  web wallpapers load.
- Data is stored in IndexedDB per origin. On its own the wallpaper
  instance keeps its own local data and does not share it with a copy
  of the app running in your browser. Run the companion
  (docs/COMPANION.md) and every surface — wallpaper, browser, extension,
  other devices on the Wi-Fi — shares one dataset.
- `npm run build:wallpaper` and `npm run build` both write to `dist/`.
  Import the wallpaper into Wallpaper Engine right after the wallpaper
  build (WE copies the folder); a later `npm run build` for the
  companion overwrites `dist/` with the multi-file build, which is
  expected.

## Packaging steps

1. `npm run build:wallpaper` — builds the app and writes
   `dist/project.json` (mirroring what Wallpaper Engine's editor writes)
   plus `dist/preview.jpg`.
2. **Recommended import path** (the officially supported flow): open the
   **Wallpaper Engine editor** and drag `dist/index.html` onto the
   **Create Wallpaper** button. WE copies the folder into
   `projects\myprojects\` itself and registers the project.
3. Alternative: copy the entire `dist` folder manually into
   `...\wallpaper_engine\projects\myprojects\myroom`, then restart WE or
   use *Displays → Open Wallpaper* → browse. If WE misbehaves on a
   manually copied folder, fall back to the editor import above.
4. Enable mouse interaction: **Settings → Performance → Interaction /
   mouse input** must allow web wallpapers to receive clicks, or the
   hotspots won't respond.

## Wallpaper properties (WE's right-hand panel)

Because WE blocks keyboard input to imported wallpapers, the common
knobs are exposed as WE wallpaper properties — select the wallpaper in
WE and adjust them in the right-hand panel. `public/boot.js` receives
the pushes (`wallpaperPropertyListener`) and forwards them to the app
(`src/core/we/`); all of it is transient presentation state — nothing
overwrites the app's own stored settings.

- **UI scale (%)** (default 125): WE renders at native monitor
  resolution with no OS display scaling, so high-DPI screens need zoom.
  Applied as CSS zoom; hotspot alignment is unaffected.
- **Theme**: App setting / Light / Dark / Auto / Daylight.
- **Room style**: App setting / Illustrated room / Clear — clear mode
  for this wallpaper only, whatever Settings → Room says. Wallpaper
  Engine can't lend a web wallpaper the Windows desktop picture, so
  clear mode borrows it from MyRoom for Windows (or the companion) when
  that runs on the same PC, and shows a quiet gradient otherwise.
- **Room artwork**: App setting, or force the Study Loft preset (with
  its own hotspots) over a custom image.
- **Show Ideas/Habits/Tasks/Goals/Quotes**: hide a module's hotspot (in
  clear mode its tile, dock button or card) and dashboard widget on the
  wallpaper.
- **Show clock**: the live clock rendered in the dashboard (monitor)
  hotspot — in clear mode on the dashboard's tile, dock button or card.
- **Weather** + **latitude/longitude**: rain, snow, thunderstorm,
  cloudy, or sunny behind the preset windows (particle kinds only,
  sparse and full-scene, on custom art). Each preset declares what fits
  — the midnight study never gets sun and rains by default — and an
  unsupported pick falls back to the artwork's default. 'Real weather'
  follows the actual conditions at the given coordinates (Open-Meteo,
  keyless); Off renders nothing at all.
- **Top/Bottom inset (px)**: letterbox the room into the visible band
  when desktop bars or the taskbar cover the screen edges. The app's own
  **Settings → App → Wallpaper margins** (four edges) adds to these and
  is remembered with your data.

## Typing (keyboard input)

Wallpaper Engine **blocks keyboard input to imported and workshop
wallpapers by design** (it refuses to forward keystrokes to wallpaper
processes for security). Mouse interaction — opening overlays, checking
habits, completing tasks, pinning quotes — all works; text fields do
not.

The supported exception: web wallpapers loaded through **Open from URL**
(bottom-left in the WE browser window; a `file:///` path to
`dist/index.html` works too) accept keyboard input **while desktop icons
are hidden** — that dialog offers to bind a hotkey that toggles icons,
so you can hide icons → type into the room → unhide. Alternatively, do
heavy capture in the browser/PWA/extension copy and treat the wallpaper
as the glanceable, clickable surface.

The same block covers MyRoom's keyboard shortcuts (`?`, Esc, `N`, the
number keys — docs/NAVIGATION_MODEL.md): an imported wallpaper is
mouse-only. The shortcut list is still one click away — Settings →
*Keyboard shortcuts* → **Show** — for the copies that do have a keyboard.

## Setting up your room

- A room no one has set up opens **clear**, on the glass dock (unless
  the *Room style* property says otherwise). The **Study Loft** preset —
  one room drawn at three hours (day, dusk, night), its hotspots already
  mapped — is the editor's first dropdown away: *Illustrated room*.
- Click the **pencil** (top-right, among the room's controls) to edit:
  pick a preset, or **Upload** your own wallpaper image, then drag
  directly on the image to draw hotspot regions. Click one to choose
  what it opens (a module or the widget dashboard); drag to move, corner
  handle to resize — or, once it has focus, the arrow keys move it
  (Shift for bigger steps) and Alt with the arrows resizes it. A hotspot
  can follow its object's own outline: point at an edge of the selected
  one and click the **+** that shows to add a point (or drag it), drag
  the points, and remove one with Delete or a double-click; *Free shape*
  and *Rectangle* in its chips switch between the two. **Save room**
  persists everything locally.
- **Set time of day** (the editor's toolbar): *Follows the clock* — the
  default: day, dusk and night art in turn, by the hour — or one hour
  kept whatever the time: *Day*, *Dusk* or *Night*. While it follows the
  clock, *Preview* shows any hour in the editor and changes nothing.
- **Your own wallpaper at each hour**: with your own picture or video
  up, the toolbar's *Times of day* row has a slot for day, dusk and
  night, each with a thumbnail, **Upload** (or **Replace**) and a remove
  button; a slot can hold a picture or a video. An empty slot shows the
  main picture (tinted at dusk and night). Choose several files at once with
  **Upload** and they are sorted by their names (day, morning, noon ·
  dusk, sunset, evening · night; names that say none fill the empty
  hours in their names' order — "room 1", "room 2", "room 3"): the day
  one becomes the main picture, and the set replaces the slots. One file
  on its own (uploaded, pasted or picked as *Custom*) is a new room: it
  replaces the main picture and empties the slots. Each file is read as
  the room will show it — one the browser can't show (a HEIC phone photo)
  is refused, and an hour's version of another shape than the main
  picture is kept but said to be stretched (hotspots may miss their
  objects at that hour). A room's pictures and videos together can weigh
  about 100 MB: they live in its settings record.
- The **eye** toggles the always-on outlines — one quiet line round each
  object, its module's colour only while it is pointed at; without them,
  hotspots only reveal themselves on hover.
- **Clear mode** (the editor's first dropdown, or Settings → Room →
  Background → Clear): no artwork — your desktop picture behind the
  modules, as glass tiles, a dock or widget cards, and every module
  opens on glass too. Tiles start where the room's hotspots are; drag
  them in the editor (arrow keys nudge a focused one) and **Save room**.
  The room's own artwork and hotspots are kept, so switching back
  restores it exactly.

Note: uploading a custom image stores it inside the wallpaper's local
database (as a data URL), so it survives restarts without touching your
files. If file pickers are restricted inside Wallpaper Engine's browser,
set up your room in a regular browser first to test, then recreate the
setup in the wallpaper — or keep using presets, which always work.

## Application-type wallpaper (alternative)

Wallpaper Engine's "Application" wallpaper type runs an executable. If
that route is ever preferred over the web type (e.g. for OS-level
features), the natural path is packaging the app with Tauri and pointing
Wallpaper Engine at the built exe. Not needed for V1 — the web type
covers interaction and visuals.
