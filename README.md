# MyRoom

A personal wallpaper daily manager/planner: a warm illustrated room that
is your desktop wallpaper, with your ideas, habits, tasks, goals, quotes
and schedule behind the objects in it. The same app also runs as a
browser tab, a new-tab extension, a Wallpaper Engine wallpaper, and a
phone page over your Wi-Fi — all on one local dataset, no account, no
cloud.

[CLAUDE.md](CLAUDE.md) frames the project; [docs/MASTER_INDEX.md](docs/MASTER_INDEX.md)
maps the rest.

## Setting up on a machine

Prerequisites: [Git](https://git-scm.com), [Node.js](https://nodejs.org) 20+,
and — only for the desktop app — Rust via [rustup](https://rustup.rs)
plus Visual Studio Build Tools with the "Desktop development with C++"
workload (what Tauri needs on Windows).

```powershell
git clone https://github.com/AbdulrahmanB27/MyRoom.git
cd MyRoom
npm install
npm run build              # the web app, into dist/
npm test                   # 181 tests: platform core, companion, follow, sync password
```

Then pick how you want it to run:

| Surface | Command | Notes |
| --- | --- | --- |
| Desktop app (live wallpaper, tray, companion) | `npm run desktop:build` | installer in `desktop/src-tauri/target/release/bundle/nsis/`; see [docs/COMPANION.md](docs/COMPANION.md) |
| Companion script (no Rust needed) | `npm run companion:install` | serves `http://localhost:13180`, starts at login |
| Wallpaper Engine | `npm run build:wallpaper` | see [docs/WALLPAPER_ENGINE.md](docs/WALLPAPER_ENGINE.md) |
| New-tab extension | `npm run build:extension` | see [docs/BROWSER_EXTENSION.md](docs/BROWSER_EXTENSION.md) |
| Dev server | `npm run dev` | `http://localhost:5173`, its own sandbox data |

Your data lives in `%APPDATA%\MyRoom\data.json`, never in this repo. A
second PC shows the first PC's room by *following* it (Settings → Your
data → Follow another PC's room), and a phone opens the first PC's
Wi-Fi address with its sync password — both in
[docs/COMPANION.md](docs/COMPANION.md).

## Working from several machines

Commit and `git push` when you stop, `git pull` before you start, on
every machine. `npm install` again whenever `package.json` changed; the
desktop app needs `npm run desktop:build` again after any change under
`desktop/`.
