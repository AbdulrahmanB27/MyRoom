# Developing MyRoom

Everything about building, running and publishing MyRoom from source.
Using MyRoom needs none of it — the README's downloads are the whole
product.

## Prerequisites

- [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22 or
  newer — enough for the web app, the extension, the Wallpaper Engine
  build and the companion script.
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
| `npm run build` | The web app, typechecked and built into `dist/`. |
| `npm run desktop:build` | The Windows installer, into `desktop/src-tauri/target/release/bundle/nsis/`. |
| `npm run build:extension` | The new-tab extension: `dist-extension/` (load unpacked) and `dist-extension.zip`. See [BROWSER_EXTENSION.md](BROWSER_EXTENSION.md). |
| `npm run build:wallpaper` | The Wallpaper Engine project in `dist/`. See [WALLPAPER_ENGINE.md](WALLPAPER_ENGINE.md). |
| `npm run companion` / `companion:install` | The **companion script** (below). |
| `npm run build:mcp` | The MCP server that lets AI agents use your data. See [AGENT_ACCESS.md](AGENT_ACCESS.md). |
| `npm test` / `npm run lint` | Platform-core tests / ESLint. |

## The companion, and the companion script

MyRoom keeps its data in one file, `%APPDATA%\MyRoom\data.json`.
Something has to own that file and hand it to whichever MyRoom screen
asks for it — the wallpaper, a browser tab, the new-tab extension,
Wallpaper Engine, a phone. That something is the **companion**: a tiny
web server on `http://localhost:13180`.

The **desktop app has the companion built in** (in Rust,
`desktop/src-tauri/src/server.rs`). The **companion script**
(`companion/server.mjs`) is the same server in plain Node.js, with the
same routes and the same data file. It exists so the data layer can be
developed and tested without compiling the desktop app, and for a PC
where someone wants MyRoom in a browser, extension or Wallpaper Engine
but not the desktop app. `npm run companion:install` makes it start at
login; `companion:uninstall` undoes that. The two are interchangeable —
never run both at login.

Nobody using the downloads needs the script: the desktop app already is
the companion. Details in [COMPANION.md](COMPANION.md).

## Publishing a version

1. Raise `version` in `package.json`, `desktop/src-tauri/tauri.conf.json`
   and `desktop/src-tauri/Cargo.toml`; run `npm test` and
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

`.github/workflows/release.yml` then builds all three downloads on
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
