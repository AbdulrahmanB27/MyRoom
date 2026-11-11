# Windhawk mods: the room's look on the taskbar and Start

Two [Windhawk](https://windhawk.net) mods that tint the Windows 11 taskbar and
Start menu with the look of your MyRoom room, following it through the day.
Windhawk does the injection; MyRoom only writes a small theme file the mods
read. Setup, the file format and the limits are in
[docs/WINDHAWK.md](../docs/WINDHAWK.md).

| File | What it is |
|---|---|
| `myroom-taskbar-theme.wh.cpp` | Taskbar mod (`explorer.exe`). Paste into Windhawk's *Create a new mod*. |
| `myroom-start-menu-theme.wh.cpp` | Start menu mod (`StartMenuExperienceHost.exe`). Same. |
| `taskbar-theme.example.json` | A valid day/dusk/night schedule in the Study Loft's colours. Copy it to `%APPDATA%\MyRoom\taskbar-theme.json` to try the mods by hand. |
| `COPYING` | The GNU General Public License v3.0. |

Both mods replace the stock **Windows 11 Taskbar Styler** and **Windows 11
Start Menu Styler**: disable those first, since only one XAML diagnostics
consumer works in a process at a time.

## Licence

The two `.wh.cpp` files are forks of m417z's Windows 11 Taskbar Styler 1.11.1
and Start Menu Styler 1.8, which include code from TranslucentTB. They are
licensed under the GNU General Public License v3.0 (`COPYING`), with the
upstream attribution kept in their headers. Nothing else in this repository is
covered by that licence: MyRoom only writes a data file the mods read.

## Editing

The theme-file code (the `myroom` namespace: JSON, validation, looks, the
watcher thread) is the same in both files; change it in both. Each file's own
part is `myroom::BuildLookRules` (which targets and styles a look becomes) and
its lifecycle at the end (`ReapplyStyles`, `Wh_Mod*`).
