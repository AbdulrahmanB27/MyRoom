# Matching the Taskbar to the Room (Windhawk)

The room can reach past its own window: the Windows 11 taskbar and Start menu
take on the room's look — a blur in the room's colour, a matching hairline,
light or dark icons and text to suit, rounded buttons, the room's accent on the
running-app indicator — and follow it through the day, dusk to night to day.

[Windhawk](https://windhawk.net) does the work inside Windows: two Windhawk mods
style the taskbar (in `explorer.exe`) and the Start menu (in
`StartMenuExperienceHost.exe`). MyRoom never injects anything into Windows
itself and never writes an injector. It only writes one small data file, the
**theme file**, which the mods read.

The mods live in [windhawk/](../windhawk/):

| File | What it is |
|---|---|
| `myroom-taskbar-theme.wh.cpp` | The taskbar mod, id `myroom-taskbar-theme`. |
| `myroom-start-menu-theme.wh.cpp` | The Start menu mod, id `myroom-start-menu-theme`. |
| `taskbar-theme.example.json` | A valid day/dusk/night schedule in the Study Loft's colours. |

## How it works

1. MyRoom's desktop app writes the room's looks to
   `%APPDATA%\MyRoom\taskbar-theme.json` while its tray switch **Match the
   taskbar to the room** is on, and `"enabled": false` when it's off. (That
   writer and switch are the desktop app's half of this feature and land
   there separately. Until they do, copy `windhawk/taskbar-theme.example.json`
   to that path to try the mods.)
2. The file holds a **schedule**: each look starts at a minute of the local
   day. The look in force is the one with the latest start at or before now;
   before the day's first start, the last look carries over from the night
   before. A schedule lets the taskbar change at dusk on its own, even when
   MyRoom's room is paused behind a full-screen window.
3. Each mod turns the look in force into a fixed set of styles and applies
   them with the styler engine it was forked from.
4. Each mod has a watcher thread that waits on a change notification for the
   file's folder and on a timer set to the next look's start time. A change is
   read once the folder has been quiet for 300 ms (a write is a temporary file
   and a rename), and the content's hash is compared with the last read, so a
   rewrite with the same content, or another file changing in the folder (a
   log), costs nothing. The mod restyles only when the look in force actually
   changes. It never polls; a once-an-hour safety check (for a time-zone
   change, say) also restyles only on a real change. The timer is set by wall
   clock, so a look still starts on time after the computer sleeps through
   its start.

With the stock look in force (no file, `"enabled": false`, or nothing valid in
it), the mods restore the stock taskbar and Start menu and stay out of XAML
diagnostics altogether.

## Install

1. Install **Windhawk 1.7.3 or later** from windhawk.net. (On Windhawk 2.0,
   also install its optional *Development tools*: local mods need them.)
2. In Windhawk, choose **Create a new mod**. Windhawk opens an editor with a
   template; replace all of it with the contents of
   `windhawk/myroom-taskbar-theme.wh.cpp`.
3. **Compile mod** (Ctrl+B), then **Enable mod**, then **Exit editing mode**.
4. Repeat steps 2–3 with `windhawk/myroom-start-menu-theme.wh.cpp`.
5. **Disable the stock Windows 11 Taskbar Styler and Windows 11 Start Menu
   Styler mods** if they're installed, and quit TranslucentTB, ExplorerBlurMica
   or anything else that uses XAML diagnostics in Explorer. Only one XAML
   diagnostics consumer can work in a process at a time.
6. Back in MyRoom, switch on **Match the taskbar to the room** in the tray
   menu.

Updating a mod is the same: open it in Windhawk's editor, paste the new file
over it, compile.

## Turning it off

- **For now:** switch off **Match the taskbar to the room** in MyRoom's tray.
  MyRoom writes `"enabled": false`; the taskbar returns to stock at once, and
  so does the Start menu (see *Known limits* for Start).
- **For good:** disable or remove the two mods in Windhawk. The taskbar returns
  to stock straight away. The Start menu can keep its styles until
  `StartMenuExperienceHost.exe` restarts: end it in Task Manager (Windows starts
  it again) or sign out.

## The theme file

`%APPDATA%\MyRoom\taskbar-theme.json` (the mods' **Theme file** setting can
point elsewhere). MyRoom writes it **atomically** — a temporary file in the same
folder, then a rename over the old one — as **UTF-8** (a byte-order mark is
tolerated), and keeps it small (the mods ignore anything over 64 KB).

```json
{
  "version": 1,
  "enabled": true,
  "looks": [
    {
      "from": 1020,
      "phase": "dusk",
      "dark": true,
      "tint": "#362A1E",
      "tintOpacity": 0.6,
      "fallback": "#221C15",
      "ink": "#F3E7D3",
      "accent": "#FFB95E",
      "edge": "#1FFFFFFF",
      "blur": 18,
      "radius": 8
    }
  ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | Anything else: the stock look. |
| `enabled` | `true`/`false` | `false`, or a missing or unreadable file: the stock taskbar and Start menu, restored. |
| `looks` | array | The schedule; one entry is a fixed look. At most 48 are used. |
| `from` | whole number, 0–1439 | Minutes after local midnight this look starts. The look in force is the one with the latest `from` ≤ now, wrapping to the last entry before the first `from`. Two looks may not share a `from` (the later one is skipped). |
| `phase` | `"day"`, `"dusk"`, `"night"` or `"clear"` | Informational: named in the mods' log. |
| `dark` | `true`/`false` | Forces dark (`true`) or light theme on the taskbar and Start, so the stock icons, glyphs and text stay readable on the tint. |
| `tint` | `"#RRGGBB"` | The blur's tint colour. |
| `tintOpacity` | number, 0–1 | How strongly the tint covers the blur. |
| `fallback` | `"#RRGGBB"` | Solid colour used instead of the blur when Windows has transparency effects off or battery saver on. |
| `ink` | `"#RRGGBB"` | Taskbar text and glyphs: task labels, clock and date, tray icons, language, battery level, search box text. |
| `accent` | `"#RRGGBB"` | The running-app indicator: the app in front at full strength, others at 60%. |
| `edge` | `"#AARRGGBB"` | The hairline along the taskbar's top edge, and the Start panel's border. |
| `blur` | number, 0–100 | Blur amount (30 is about Windows' own acrylic). |
| `radius` | number, 0–32 | Corner radius of the task buttons and of the Start panel. |

Colours are hex, either case. Every field is validated: a look with a field
that's missing, of the wrong type or out of range is **skipped** and the reason
logged; the rest of the schedule still applies. A file that isn't valid JSON,
has the wrong `version`, no `enabled`, no `looks` list or no valid look means
the stock look. Nothing in the file can crash Explorer: the worst it can do is
leave the stock look in place.

What each mod styles from a look (targets from the official styling guides, as
they stand on Windows 11 24H2 and later; nothing is collapsed, since hiding
taskbar elements can crash Explorer at startup):

| | Taskbar | Start menu |
|---|---|---|
| Background | the bar's `BackgroundFill`: `WindhawkBlur` with `blur`, `tint`, `tintOpacity`, `fallback` | `Border#AcrylicBorder`: the same blur; the `AcrylicOverlay` tint layer made transparent |
| `edge` | the bar's `BackgroundStroke` | the panel's border |
| `dark` | `RequestedTheme` on `TaskbarFrame` and `SystemTrayFrame` | `RequestedTheme` on every `Grid`, as the guide prescribes |
| `radius` | task, Start, search, Task view and widgets buttons | the panel, its tint layer and its shadow |
| `ink` | labels, clock, tray glyphs, battery, search text | not used: Start keeps its stock light/dark text, which keeps its secondary text distinct |
| `accent` | running-app indicator | not used |

### Mod settings

Both mods: **Theme file** (a path to read instead of the default; environment
variables are expanded; must be absolute) and **Log every reapply** (log the
full set of styles at each change, and every check of the file and the clock).
The taskbar mod also keeps the Taskbar Styler's **XAML diagnostics consumer
handling** (alert, block or allow other programs that try to use XAML
diagnostics in Explorer).

Logs appear in Windhawk once logging is enabled for the mod (in the editor:
**Enable logging**, then **Show log output**). The first lines say which file
was read and which look is in force.

## Licence

The mods are forks of the **Windows 11 Taskbar Styler** (1.11.1) and **Windows
11 Start Menu Styler** (1.8) by m417z, published under the GNU General Public
License v3.0, which carry code from **TranslucentTB** (GPL-3.0). The forks are
GPL-3.0 too (`@license GPL-3.0`, upstream attribution kept in each file's
header, the licence text in `windhawk/COPYING`).

MyRoom stays separate: it writes a data file the mods read, and never links,
loads or ships their code. Keep it that way — don't bundle the compiled mods
into MyRoom's installer. If the mods are published (say to the windhawk-mods
catalogue, which needs `@github` filled in with the submitting account), they
go as source under the GPL.

## Known limits

- **One XAML diagnostics consumer per process.** The stock stylers,
  TranslucentTB and ExplorerBlurMica all compete for it; run one at a time.
  The taskbar mod asks before blocking another consumer (see its setting).
- **Secondary-monitor taskbars on Windows 11 build 26300.9711** (this PC's):
  the upstream Taskbar Styler has an open bug where it doesn't style the
  taskbar on a second monitor on this build (windhawk-mods issue #6369,
  reported with DisplayFusion), and this fork shares its engine. Build
  26300.9974 broke several taskbar mods and slowed the styler's start (issue
  #7264).
- **Start can keep its styles** after the mod is disabled, until
  `StartMenuExperienceHost.exe` restarts.
- **Antivirus.** Windhawk injects into Explorer and the Start menu host; some
  antivirus products block or flag that. It's the first thing Windhawk's own
  troubleshooting guide suggests checking.
- **A sandboxed Start host.** On 26300.9711 `StartMenuExperienceHost.exe` is a
  normal (medium integrity, not AppContainer) process and reads `%APPDATA%`.
  If a later build sandboxes it, the mod logs that it's an AppContainer and was
  denied, with the fix: grant read access with
  `icacls "%APPDATA%\MyRoom" /grant *S-1-15-2-1:(OI)(CI)RX` (all app
  packages), or point its **Theme file** setting at a folder it can read.
- **A restyle shows the stock look for a moment**: the mods put everything back
  and style it again when the look changes, as the upstream stylers do on a
  settings change. That happens only at a look's start or when the file
  changes, a few times a day.
- **Battery saver and transparency effects off** turn the blur into the solid
  `fallback` colour, by design.
- **Windows 10 and the classic Start menu** aren't supported; the targets are
  the redesigned Start menu's and the Windows 11 XAML taskbar's.

## For developers

- The mods were forked from upstream by deleting whole features, not by
  rewriting the engine: the theme catalogues, the style/constant/resource
  settings, the daily theme statistics request to GitHub, remote image
  downloads, the taskbar's click-through option, and in Start the layout
  override (OS feature-flag hooks and process restarts), the side-by-side
  pinned list and the search host with its WebView styles. Each file's header
  says what changed. To take an upstream engine fix, re-apply it by hand.
- The `myroom` namespace (JSON, validation, looks, watcher) is identical in
  both files: change it in both. Each file's own part is
  `myroom::BuildLookRules` and the lifecycle at the end (`ReapplyStyles`,
  `Wh_Mod*`). A restyle is serialized by a mutex that's never taken on a UI
  thread; the watcher is joined before anything else in `Wh_ModUninit`.
- To try a change: copy `windhawk/taskbar-theme.example.json` to
  `%APPDATA%\MyRoom\taskbar-theme.json`, turn on **Log every reapply** and the
  mod's logging, then edit the file or set a look's `from` to the next minute
  and watch the log and the taskbar.
- Windhawk compiles a mod with its bundled clang (C++23, llvm-mingw). Compile in
  Windhawk's editor and fix every error and warning before enabling a mod.
