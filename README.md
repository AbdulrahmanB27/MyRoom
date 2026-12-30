# MyRoom

A personal daily planner that lives on your desktop: on glass over your
own wallpaper, or in a warm illustrated room whose objects open your
ideas, habits, tasks, goals, quotes, schedule and calendar — click the
monitor, the notebook, the calendar. MyRoom works locally without an
account. You can choose to link individual events and tasks to online
services on Windows.

The calendar keeps the days that matter — trips, birthdays (they repeat
every year), deadlines — and counts down to them: tick *Count down to
this* on one and its days left stay on your wallpaper's Calendar card.

Simple mode (the room's *Simple mode* button, or **M**; a phone starts
there) opens on **Home**, a dashboard: the day's key numbers across the
top, each module's own charts of how it's going, and a card for each
with what's next. A click on any of them opens that module.

Use **Arrange** next to **At a glance** to pin, move or widen widgets.
The [dashboard layout](docs/DASHBOARD.md) follows you between Home and
the room's monitor. In **Settings → Room**, turn on **3D Eco mode** to
reduce idle animation and texture resolution. See the [room changes](docs/ROOM_025.md)
and [guide to creator reports](docs/ANALYTICS.md) for more details.

## Downloads

| Download | What it is |
| --- | --- |
| **[MyRoom for Windows](https://github.com/AbdulrahmanB27/MyRoom/releases/latest/download/MyRoom-setup.exe)** | The app. Your room as a live desktop wallpaper, with a tray icon. It also keeps your data, and shares it with the one below. **Most people only need this.** |
| [New-tab extension](https://github.com/AbdulrahmanB27/MyRoom/releases/latest/download/MyRoom-extension.zip) | Your room on every new browser tab — Chrome, Edge or Firefox. |

## Extensions and online services

Open **Settings → Extension store** to install a reading list, plant
tracker or workout log, or build a list of your own. You can share
the design as JSON while keeping your entries private. The
[web store](https://abdulrahmanb27.github.io/MyRoom/) has the templates
and setup links. See the [extension guide](docs/EXTENSIONS.md) to create
or contribute one.

In **0.2.4**, sign in to available services in **Settings → Online services**
on Windows. Choose individual events or tasks to link. MyRoom checks approved
links automatically and leaves conflicts for review. Google Calendar, Google
Tasks, Microsoft To Do and Todoist have connectors. Samsung Reminder can use
the same Microsoft To Do list. Sign-in availability depends on the
[publisher registrations](docs/PUBLISHER.md) included in the build. In 0.2.4,
Microsoft To Do sign-in is not available yet, Google sign-in is limited to
invited testers, and Roblox sign-in to the first 10 people.

Install **Gym** to make training plans, schedule sessions, log sets and
chart your progress.
**Instagram Insights** reads a local CSV. With Online enabled, **Roblox Creator
Stats** looks up public games by URL or universe ID. The store also includes
Twitch Analytics, YouTube Stats and Play Console Vitals, with charts for a
period you choose. Follow a channel or game to keep its history.
See [setup and limitations](docs/ONLINE.md).

## Installing

### MyRoom for Windows

1. Run **MyRoom-setup.exe**. Windows may say *"Windows protected your
   PC"* — the installer isn't code-signed. Choose **More info → Run
   anyway**.
2. Its first page asks what to install. **3D rooms** is ticked: the three
   wallpapers with real depth (about 8 MB). Untick it if you won't use
   them — they then aren't in the room editor's list — and run the
   installer again whenever you want them back; it remembers your choice.
3. **Online connections** is also selected on first install. Leave it
   selected to make the connections available. Online access starts
   **off** in MyRoom until you turn it on in Settings.
4. A glass dock of your modules appears over your own desktop
   picture, a MyRoom icon appears in the tray (bottom-right, by the
   clock), and it starts with Windows from now on. For the illustrated
   room instead, see below.

The tray icon's menu has the rest: open MyRoom in a window, choose which
monitors get the wallpaper, turn the wallpaper off, performance options,
and **Match the taskbar to the room** — the taskbar and Start menu take
the room's colours, changing with its hour. That one needs
[Windhawk](https://windhawk.net) and the two MyRoom mods from the
`windhawk/` folder; [docs/WINDHAWK.md](docs/WINDHAWK.md) has the steps.
**Updates** install themselves while you're away from the PC (**Settings
→ App → Updates** says which version you have, and turns that off).
You can also install a newer version over the old one. Your data stays.

### Jot something down from anywhere

**Ctrl+Alt+M** brings your dock up over whatever you're doing, with a
line ready to type in. Enter adds it and the dock is gone again; Esc or
a click beside it just puts it away. **Settings → App → Dock shortcut**
changes the keys: hold two of Ctrl, Alt and Shift with one more key.

### New-tab extension

1. Unzip **MyRoom-extension.zip** into a folder you'll keep (the browser
   loads it from there).
2. **Chrome or Edge:** open `chrome://extensions` (or `edge://extensions`),
   switch on **Developer mode**, choose **Load unpacked**, and pick the
   folder. Open a new tab, and keep the new page when the browser asks.
3. **Firefox:** open `about:debugging#/runtime/this-firefox`, choose
   **Load Temporary Add-on…**, and pick the zip itself. Firefox forgets it
   when it restarts; keeping it for good needs Mozilla to sign it first.

## Your own wallpaper, or the illustrated room

A new room starts *clear*: your usual desktop picture — Windows
Spotlight, a slideshow, a photo — stays, with your modules on a glass
dock along the left edge. **Settings → Room → Background → Illustrated
room** swaps in the Study Loft instead: a drawn study at day, dusk and
night whose objects open your modules. The pencil's *Wallpaper* list
also has rooms with real depth — **Study Loft 3D**, the same study;
**Pine Cabin 3D**, a desk in the woods with snow at the window; and
**Seaside Studio 3D**, an arched window on the sea. Their objects
show your day — the calendar on the wall, your tasks on the pad, the
dashboard on the monitor. **Click an object to read it up close.**
Check a task on the pad, log a habit on the clipboard, or use
**Quick add** where available. Choose **Open** for the full planner.
**Esc**, **Back to room** or a click on the scenery zooms back out.
The number keys still open modules directly.

Try switching the lamps, stirring the pens or petting the cat.
You can also bring a 3D room of
your own: *Upload 3D room* takes a model (`.glb`) and checks it has what
a room needs — somewhere to stand, objects to click, something to read
on each — telling you what to change if it doesn't
([how to make one](docs/CUSTOM_3D_ROOM.md)). In clear mode the modules can
also sit on small glass tiles (drag them
where you like with the pencil), a tidy dock along one edge, or live
widget cards — down the left or right side in the order you drag them
into, or *Free*, anywhere you put them. The dock can auto-hide like the
taskbar (move the pointer to its edge to bring it back), and the glass
can follow your light or dark appearance or be *neutral*: clear and
colourless, letting your picture's colours through. With more than one
monitor, the pencil on each screen can give that screen its own cards,
or keep them the same everywhere. It changes whenever Windows changes
your wallpaper, and switching back brings the room back exactly as it
was. The extension
borrows the picture from MyRoom for Windows, so it shows it while the
app is running (a plain backdrop otherwise).

## One room everywhere

The Windows app holds your data. While it's running, the extension uses
that same data automatically — add a task in one and it's in the other.
Without the app, the extension keeps its own separate data.

You can keep the app for that alone, without its live wallpaper: tray
icon → untick **Run as wallpaper**.

### One module as an app of its own

While MyRoom for Windows is running, your room is also a page in your
browser, at `http://localhost:13180` — and each module has an address of
its own: `http://localhost:13180/tasks/`, and the same for `ideas`,
`habits`, `goals`, `quotes`, `schedule` and `calendar`.

Open one in Chrome or Edge and press **Install … as an app** at the top
of the page (or the install button in the browser's address bar). You
get *MyRoom Tasks* — its own window, its own icon in the Start menu and
on the taskbar — that opens straight into Tasks and nothing else. It is
the same data as your room: a task added there is on your wallpaper.

Install `http://localhost:13180` itself the same way and you have all of
MyRoom as an app; right-click its icon for a shortcut to each module.

### Another PC, or your phone

Each PC starts with its own, empty room. One PC shares its room and the
others join it:

1. On the PC that has your room: **Settings → Sync → Share this room**.
   It shows a sync code.
2. On your other PC: **Settings → Sync → Join another PC's room**. It
   finds the first PC on your Wi-Fi by name — pick it and enter its sync
   code.

Both PCs now show the same room. When you join, you choose what happens
to the joining PC's own room: set it aside (it comes back with *Go back to
this PC's own room* — nothing is deleted), or add it to the room you're
joining, so both PCs' ideas, tasks, habits and goals end up together.
Already joined? *Add this PC's own room to it* in the same place does the
same any time. (Typing the same code into both PCs' *Share* boxes doesn't
link them — one shares, the other joins.)

When the first PC is asleep or off the network, the joined PC carries on
as normal with its own copy of the room, and anything you change there
goes over as soon as the first PC is back. Only what you changed goes
over: a task renamed on one PC and completed on the other ends up both,
tags added on each are all kept, and hours painted on each are all
there; if both changed the same thing — the same task's due date, say —
the later change wins, and things that go together (an event's days and
times) come together from whichever PC changed them last. Something
deleted on either PC stays deleted. *Settings → Sync* shows how many changes are waiting. Only right after joining, before the joined PC
has ever reached the first one, does its room say *Can't reach your room
yet* — and it keeps trying until it can.

If the first PC doesn't show up in the list, press **Allow MyRoom
through Windows Firewall** on it — Windows blocks other devices unless
MyRoom is allowed, especially on a Wi-Fi marked *Public*.

Not on the same Wi-Fi — a laptop on campus, the PC at home? Install
[Tailscale](https://tailscale.com) on both and sign in with the same
account; *Join another PC's room* then lists your PCs from anywhere.
Campus and café networks are never searched.

If the PC you joined changes its code, the other PC's Sync card says so
and asks for the new one.

A phone on the same Wi-Fi opens the address shown under *Share this
room* in its browser, and enters the code once. Use the PC that holds the
room — a PC that joined another one sends the phone on to that room.

## Reminders

MyRoom can remind you of what is due with Windows notifications. They
are off until you turn them on: **Settings → Reminders → Remind me on
this device**.

- **In the morning**, one notification with the day: how many tasks are
  on Today (and how many are overdue), and the day's events, birthdays
  included. If your PC is asleep at that hour, it shows when it wakes.
- **Before an event starts** — 15 minutes ahead, or as long as you
  choose.
- **In the evening**, a nudge if some of today's habits are still open.

Each has its own switch there, with the morning's and the evening's
hour. Click a notification to open MyRoom at that event, at Habits, or
at your dashboard. *Send a test* shows you one now; if nothing appears,
check that Windows' Do not disturb is off.

MyRoom for Windows raises them, so they come while its window is closed
and your wallpaper is hidden behind other windows. Each PC has its own
switch — turn them on where you want to be reminded. In a browser
without the app (or the app installed from a browser), MyRoom can only
remind you while it is open in a tab.

## Keyboard

Press **?** to see every shortcut that works where you are. **Esc**
closes or goes back, one step per press. **N** adds something new — to
the module you're looking at; while you type, **Alt+1**–**9** sends it to
another. **/** or **Ctrl+K** searches (on Home, **↑**/**↓** and
**Enter** open a result), and **1**–**9** open your modules. On the
desktop wallpaper the room has the keys whenever the desktop is in front —
after minimizing your windows or Win+D, or a click on the room — until
another window comes to the front.

Habits, goals, goal steps and tasks drag into your own order by their
grip (or press ↑/↓ on it); tasks do so when their list is set to *My
order*. A task you add to Today gets today's date — change it any time.

Anything you type and don't save is kept as a draft: leave a task, an
idea or a note half-written and it's there when you come back. On the
desktop wallpaper, right-click a misspelt word for suggestions; a
right-click anywhere else opens the desktop's own menu. If you show your
desktop icons, they work as usual: clicks on them, and where the room has
nothing, belong to the desktop.
