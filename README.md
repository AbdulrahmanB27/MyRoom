# MyRoom

A personal wallpaper daily manager/planner: a warm illustrated room that
is your desktop wallpaper, with your ideas, habits, tasks, goals, quotes
and schedule behind the objects in it. The same app also runs as a
browser tab, a new-tab extension, a Wallpaper Engine wallpaper, and a
phone page over your Wi-Fi — all on one local dataset, no account, no
cloud.

## Install

**[Download MyRoom for Windows](https://github.com/AbdulrahmanB27/MyRoom/releases/latest/download/MyRoom-setup.exe)**,
run it, and that's it. Nothing else to install — the installer carries
everything the app needs.

- **"Windows protected your PC"** may appear the first time: the
  installer isn't code-signed. Choose **More info → Run anyway**.
- It installs for your user only (no admin prompt), starts with Windows,
  sits in the tray, and puts the room on your desktop as a live
  wallpaper. The tray icon's menu has everything else — which monitors,
  performance, start with Windows.
- **To update**, download and run the installer again. Your data stays:
  it lives in `%APPDATA%\MyRoom`, not in the app.
- While this repository is private, the download link works when you're
  signed in to GitHub.

### A second PC

Each PC starts with its own, empty room. To see your first PC's room on
the second one instead:

1. On the first PC: **Settings → Your data → Share on this Wi-Fi**. It
   shows that PC's address and its sync password.
2. On the second PC: **Settings → Your data → Follow another PC's room**,
   and enter that address and password.

Both PCs then read and write the same data. A phone can open the first
PC's address in its browser the same way. Details in
[docs/COMPANION.md](docs/COMPANION.md).

## The other ways to run it

Everything here is optional — the installer above is the whole app.

| | What it is | When you'd want it |
| --- | --- | --- |
| **Companion script** | The same little data server the desktop app has built in, as a Node.js script instead (`npm run companion:install`). It serves MyRoom at `http://localhost:13180` and starts at login. | A PC where you want MyRoom in a browser tab, the new-tab extension or Wallpaper Engine, but not the desktop app — so no live wallpaper and no tray. |
| **Wallpaper Engine** | The room as a Wallpaper Engine web wallpaper. [docs/WALLPAPER_ENGINE.md](docs/WALLPAPER_ENGINE.md) | You already use Wallpaper Engine and prefer it to the desktop app's own wallpaper. |
| **New-tab extension** | The room as your browser's new-tab page. [docs/BROWSER_EXTENSION.md](docs/BROWSER_EXTENSION.md) | You'd like it every time you open a tab. |
| **Dev server** | `npm run dev` — MyRoom at `http://localhost:5173`, reloading as the code changes, with its own throwaway data. | Only for working on MyRoom's code. |

## Working on the code

Prerequisites: [Git](https://git-scm.com) and [Node.js](https://nodejs.org)
22 or newer. Building the **desktop app** yourself also needs Rust via
[rustup](https://rustup.rs) plus Visual Studio Build Tools with the
"Desktop development with C++" workload — without them,
`npm run desktop:build` stops with *"failed to run 'cargo metadata' …
program not found"* (cargo is Rust's build tool). You don't need any of
this just to *use* MyRoom; that's what the installer is for.

```powershell
git clone https://github.com/AbdulrahmanB27/MyRoom.git
cd MyRoom
npm install
npm run build              # the web app, into dist/
npm test                   # platform core, companion, follow, sync password
npm run desktop:build      # the installer, into desktop/src-tauri/target/release/bundle/nsis/
```

[CLAUDE.md](CLAUDE.md) frames the project; [docs/MASTER_INDEX.md](docs/MASTER_INDEX.md)
maps the rest.

### Publishing a new version

1. Raise `version` in `package.json`, `desktop/src-tauri/tauri.conf.json`
   and `desktop/src-tauri/Cargo.toml`, run `npm test`, and commit.
2. Tag it and push the tag:

   ```powershell
   git tag v0.2.0
   git push origin v0.2.0
   ```

GitHub then builds the installer on its own machines (about fifteen
minutes; follow it in the **Actions** tab) and publishes it as a
release — the download link at the top always points at the newest one.

### Working from several machines

Commit and `git push` when you stop, `git pull` before you start, on
every machine. `npm install` again whenever `package.json` changed.
