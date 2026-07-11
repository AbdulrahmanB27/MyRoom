# Running MyRoom as a Wallpaper

Room mode is designed to live on the desktop: the wallpaper is the
interface, and hotspot regions mapped onto it open the modules as
floating overlays. This document covers packaging it for
[Wallpaper Engine](https://www.wallpaperengine.io/).

## How it works

- The build uses a **relative base** (`base: './'` in vite.config.ts) and
  **hash routing** (`createHashRouter`), so the same output runs from a
  web server or straight off `file://` — which is how Wallpaper Engine's
  web wallpapers load.
- Data is stored in IndexedDB per origin. The wallpaper instance keeps
  its own local data; it does not share data with a copy of the app
  running in your browser.

## Packaging steps

1. `npm run build:wallpaper` — builds the app and writes
   `dist/project.json` (the Wallpaper Engine web-wallpaper manifest).
2. Copy the entire `dist` folder into your Wallpaper Engine projects
   directory, e.g.
   `C:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine\projects\myprojects\myroom`.
3. In Wallpaper Engine, the wallpaper appears under **Installed** (it may
   need a restart or *Displays → Open Wallpaper* → browse).
4. Enable mouse interaction: **Settings → Performance → Interaction /
   mouse input** must allow web wallpapers to receive clicks, or the
   hotspots won't respond.

## Setting up your room

- The room opens with the **Midnight Study** preset and its hotspots
  already mapped. Two more presets ship in the pencil menu: Sunset Loft
  and Cozy Library.
- Click the **pencil** (top-right, appears on hover) to edit: pick a
  preset, or **Upload** your own wallpaper image, then drag directly on
  the image to draw hotspot regions. Drag to move, corner handle to
  resize, dropdown to choose what each hotspot opens (a module or the
  widget dashboard). **Save room** persists everything locally.
- The **eye** toggles the always-on faint outlines; without them,
  hotspots only reveal themselves on hover.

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
