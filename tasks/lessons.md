# Lessons Learned

Use this file to capture recurring mistakes, root causes, and prevention rules.

## Lesson Template

### Problem
What went wrong.

### Root Cause
Why it happened.

### Correct Solution
What fixed it.

### Rule
How to avoid repeating it.

---

Add new lessons below this line.

## Same-millisecond entity creation broke "newest first" ordering (2026-07-11)

### Problem
Two ideas captured in the same millisecond got identical `createdAt`
timestamps, making "newest first" sorting unstable — caught by an Ideas
service test that expected the second capture to be latest.

### Root Cause
`newEntity` used `new Date().toISOString()` directly; Date has
millisecond resolution, and batch creation (imports, quick captures,
tests) easily lands multiple entities in one millisecond.

### Correct Solution
A monotonic creation clock in `src/core/storage/entityOps.ts`: if the
current time is not strictly after the last issued creation timestamp,
bump by 1 ms. Every adapter inherits the fix because timestamping lives
in the shared entity ops, not in adapters.

### Rule
Never use raw wall-clock time as an ordering key for created records;
route all entity timestamping through the shared `newEntity` helper so
ordering guarantees hold platform-wide.

## Module scripts don't load from file:// (Wallpaper Engine builds)

### Problem
The stock Vite build failed to boot from file:// — blank page, CORS
errors — which is exactly how Wallpaper Engine loads web wallpapers.

### Root Cause
Vite emits `<script type="module" src=...>`; browsers fetch module
scripts with CORS, and file:// pages have origin "null", so the fetch is
blocked. Relative base and hash routing alone don't fix this.

### Correct Solution
The `wallpaper` build mode (vite-plugin-singlefile) inlines JS/CSS into
index.html — inline module scripts need no fetch, so file:// works.
Verified by loading dist/index.html directly in the browser.

### Rule
Any change to the build pipeline must keep `npm run build:wallpaper`
bootable straight from file:// — test by opening dist/index.html.

## `Page.setWebLifecycleState frozen` hides the page, and `active` never shows it again (2026-09-19)

### Problem
The live wallpaper went blank (the window's own dark background) and
stopped reacting after the first time a maximized window covered it —
"unresponsive at first, then a blank screen". The page was alive and
its DOM intact; it just never painted again.

### Root Cause
Chromium implements the DevTools `frozen` lifecycle state by first
marking the WebContents hidden (`WasHidden`), then freezing it. The
`active` state only unfreezes; nothing calls `WasShown`. A hidden page
has no compositor frame (blank, not "last frame kept"), throttles its
timers to once a second and stops `requestAnimationFrame`. WebView2
does no occlusion tracking of its own, so the only thing that ever
shows the page again is a `SetIsVisible(false→true)` round trip — which
is why the five-minute deep pause (which toggles visibility) happened
to recover while every short pause did not. The earlier fullscreen
check verified the deep path only, and the freeze path only by timers,
not by looking at the screen.

### Correct Solution
Freeze with `Debugger.enable` + `Debugger.pause` (script parked at a
breakpoint, 0 ms CPU, compositor keeps the last frame) plus
`Animation.setPlaybackRate 0`; thaw with `Debugger.disable`, which
resumes. The calls must be *chained* — each sent from the answer to the
one before — or `Debugger.pause` lands first and is refused with
"Debugger agent is not enabled", leaving the room running behind
whatever covers it. The deep pause lifts the breakpoint before hiding and
suspending, and is opt-in now (tray → Performance → *Free its memory
after 5 minutes covered*), since its wake repaints from scratch.

### Rule
A pause that claims to leave the picture in place is verified by
capturing the window (`PrintWindow` with `PW_RENDERFULLCONTENT` sees
WebView2's composited output), not by evaluating script in it — and
`document.visibilityState` after every state change is the first thing
to check. Lifecycle-state commands are not visibility-neutral.

## A paused wallpaper could lose its frame, and nothing looked at the screen (2026-10-01)

### Problem
The desktop wallpaper turned black "after locking the laptop or long
periods of not using it", and stayed black. Nothing in `desktop.log`
said so: every check the app had passed.

### Root Cause
A covered room is frozen at a debugger breakpoint, and its last frame
lives in WebView2's GPU process — which standby, a lock or a driver
hiccup can take away (a GPU-process crash 96 s after a wake, with the
room frozen, left no trace). Every check asked the *page* — the
heartbeat, `document.visibilityState` — and a page with no frame on
screen answers like a healthy one. Nothing looked at what people see.
The first fix (sample the screen, repair a flat one) then hit two traps
of its own in review:
- **A flat screen can be the content.** Simple mode, a module opened
  full screen (`bg-canvas`), the room's loading blank and dark video
  frames are flat on purpose — and the WebView2 background was
  `#18140f`, exactly the dark theme's canvas, so a module being read was
  logged as "no frame up", reloaded and re-attached.
- **Reloading by navigating to the URL the page already shows does
  nothing.** `navigate(".../#/room")` on a page at `.../#/room` is a
  same-document fragment change; on `#/room/ideas` it only closes the
  module. The ladder's "reload" and the heartbeat's had never reloaded.
Around them: a ladder that ran out never started again, the display
going off (no lock) went unnoticed so looks ran on a dark panel, an
attach that failed gave up for the session, and re-attach requests had
no pace.

### Correct Solution
`wallpaper.rs` samples the screen (GDI, plain `SRCCOPY`) after every
un-pause, standby, GPU-process loss, display-on and attach, and once a
minute. Only two flat colours climb the repair ladder — black and the
WebView2 background, now `#040614`, at least 16 per channel from every
theme token (a unit test holds the token list); any other flat colour,
or black over a playing video without a GPU loss, is logged once and
left alone. `reload` uses `WebviewWindow::reload()` when the page is on
`#/room…` and navigates only from elsewhere (asking the URL on the main
thread: from the power thread it would wait on a thread that may be
waiting on `HEARTBEATS`). A spent ladder restarts on news that can lose
a frame (standby, GPU loss, display on), on an uncover only if such news
or a pause of a minute or more came since it ran out, or after the
re-attach cooldown — and a layer the ladder's own re-attach put up that
shows the same failure colour goes straight to spent;
`GUID_CONSOLE_DISPLAY_STATE` pauses looks while the display is off;
re-attaches back off 10 s → 10 min, starting over only for a request ten
quiet minutes after the last re-attach (a look finding the room used to
reset it — and the look 10 s after every attach always did); a failed
attach is retried every 5 s with no WorkerW, backing off 10 s → 10 min
when the WorkerW is there but a webview won't build, with the static
picture restored meanwhile.

The lock screen picture is not a separate desktop — ask the session, not
`OpenInputDesktop`. Only the password prompt runs on Winlogon's desktop,
which `OpenInputDesktop` cannot open; the picture before it is an app on
the ordinary desktop. So `session_locked()` saw a locked laptop as
unlocked until a key opened the prompt, and logged "session unlocked"
when the prompt closed back to the picture (the laptop going back to
sleep) while Windows still said locked. It now asks `WTSQuerySessionInformationW(WTSSessionInfoEx)`
(`SessionFlags == WTS_SESSIONSTATE_LOCK`) first and keeps
`OpenInputDesktop` as the fallback (UAC's secure desktop, or the session
not answering).

### Rule
A self-check that acts on what it sees needs two lists, not one: what a
failure looks like, and what the product legitimately shows that looks
the same — and the app's own fallback colours must be chosen *outside*
the design tokens, with a test that says so. A "reload" is verified by
the page actually reloading (a fresh `load` event), never by the call
returning: navigating to the current URL is not a reload. A backoff is
reset only by the thing it paces going quiet, never by a check that
runs after every attempt. "Is the session locked?" is the session's
question (WTS), not the input desktop's.

## A desktop picture that failed once stayed failed until Windows changed it (2026-10-08)

### Problem
Review of clear mode: if the borrowed desktop picture didn't load (the
companion restarting, the file caught mid-rewrite), the backdrop kept
the old picture — or the plain gradient on a first load — until the
next wallpaper change, about a day with Spotlight. Settings also said
"Windows isn't showing a picture" when the real cause was an older
companion without the route.

### Root Cause
Three places each assumed the happy path. The page retried only when
the picture URL changed, and polling returned the same version, so the
URL never did. Both servers marked a read that raced Windows rewriting
the file `immutable`, so even a retry would have got the cached bad
bytes back. And the client folded "404 from an older companion" and "no
answer" into the same `{ available: false }` as "no picture".

### Correct Solution
`ClearBackdrop` retries a failed decode with backoff (2 s doubling to a
minute, a cache-busting query) and keeps the last good picture up. The
image route sends `immutable` and an `etag` only for a settled read (as
many bytes as the size said, the file still that version afterwards),
`no-cache` otherwise — Node and Rust alike, with a Rust race test.
`getDesktopPicture` maps 404 to `outdated`, the hook keeps
`unreachable` for no answer, and Settings → Room has copy for each.

### Rule
A response marked `immutable` must be proven to be the thing its URL
names — check what was read against what was promised. A loader that
retries only on a new input never retries a transient failure of the
same input. A status line has one reason per cause; "unavailable" is
not a bucket for every failure.

## Black after standby: only a new window brings it back, and the ladder climbed one step per glance (2026-10-09)

### Problem
After unlocking on Oct 8 the wallpaper was black twice. The self-check
saw it at once, but the repair ladder spent one step per look, and while
the owner kept covering the desktop each look came only when they glanced
at it: twenty minutes of black before the last step, the re-attach, fixed
it.

### Root Cause
Both blacks followed real standby (the tick gap). In-window steps — thaw,
re-show, re-home, even reload — never cured that black; only a new window
and controller did (most likely the window's composition target lost
with the graphics stack's sleep). The ladder did not tell "black after
standby" from a page hiccup, and the 30-minute re-attach cooldown would
also have blocked a second cure after a quick second standby.

### Correct Solution
`Layer::slept` (standby or display-off since the room was last seen) sends
the first black look straight to the re-attach (`ladder_jump`); other
blacks keep the thaw first and then skip to the step that last cured one
(`LADDER_CURED`). A look that finds the room lifts the cooldown. The first
black look logs the windows left inside the layer (`inside its window`),
evidence for the root cause next time.

### Rule
Read the log for what actually cured a failure, and repair with that
first; a cooldown must hold back only a cure that did not work.

## A string-less WebView2 message never reached our handler (2026-10-09)

### Problem
The page told the host what was under the pointer with
`chrome.webview.postMessage({...})`; the host's WebMessageReceived
handler never ran. Strings did arrive.

### Root Cause
Tauri (wry) registers its IPC handler first. For an object message its
`TryGetWebMessageAsString` fails and the handler returns an error — and
WebView2 then calls no further handler. A string reaches us, but Tauri
answers every string it can't parse with a `console.error` in the page.

### Correct Solution
A DevTools binding: `Runtime.addBinding({ name: 'myroomHost' })` on every
load and a `Runtime.bindingCalled` receiver. Nothing of Tauri's sees it;
the page checks the binding at each call (it may arrive just after the
page script).

### Rule
WebView2's `postMessage` channel belongs to Tauri. Talk to the host
through a DevTools binding.

## WebView2 hands over spelling items without their words (2026-10-09)

### Problem
The page drew the text field's menu from WebView2's ContextMenuRequested
items: the suggestion entries came out blank.

### Root Cause
WebView2 gives its `spellcheck` items an empty label (and the field's
own `type="search"` box is never spell-checked at all, which first hid
the problem).

### Correct Solution
The host asks Windows' spell checker (`ISpellChecker`, the engine
WebView2 itself uses on Windows) for suggestions on the word the
right-click selected (`ContextMenuTarget.SelectionText`), and the page
types the chosen one over the selection (`execCommand('insertText')`,
so Ctrl+Z undoes it). WebView2's menu contributes only its editing items
(an allowlist). *Add to dictionary* writes Windows' user dictionary.

### Rule
Treat WebView2's context-menu items as opaque except their ids; test
spelling on a plain text field, never a search box.

## Refreshing widgets by remounting them replayed every card's entrance (2026-10-09)

### Problem
In clear mode's widget cards, every return from a module overlay made all
the cards flash back to their loading state and animate in again — the
owner saw "a reset animation" each time they backed out of a module.

### Root Cause
Widgets loaded their numbers once on mount, so the card list refreshed by
changing a React `key` (data written elsewhere, a quick add, every return
from an overlay, midnight). A new key unmounts and remounts everything:
each widget showed "–" until its load finished and each progress bar grew
from zero.

### Correct Solution
`useWidgetValue` (src/core/hooks) loads with `keepPrevious` and adds the
host's refresh value to its dependencies; hosts provide that value through
`WidgetRefreshProvider` instead of a `key`. Widgets reload in place, the
old numbers stay up until the new ones arrive, and a changed bar slides.

### Rule
Refresh data, not components: never use a `key` to make something load
again. A `key` is for a different thing, not for newer numbers.

## The shared Input's `w-full` beat the width its caller asked for (2026-10-09)

### Problem
Editing a habit, the name field shrank to a sliver beside a full-width
category field; the new-habit, task quick-add, quote and category forms
stacked every field on its own line although their classes put them in
one row.

### Root Cause
`Input` and `Textarea` always added `w-full`, and `cn` only joins class
names — it does not merge Tailwind conflicts. A caller's `w-36` or
`flex-1` sat beside `w-full` and whichever Tailwind emitted later won
(`w-full`), while `flex-1` gave the name field a zero basis.

### Correct Solution
`setsWidth(className)` in `src/design/cn.ts`: the field stretches to full
width only when its caller gave it no width or flex share of its own.

### Rule
A design-layer component may default a layout property only if a caller's
class can override it — with no class merging, defaults must step aside
explicitly.

## Native `title` tooltips never appear on the desktop wallpaper (2026-10-09)

### Problem
The owner found many buttons ambiguous. Most of them had tooltips — as
`title` attributes.

### Root Cause
A `title` tooltip is a separate window the browser opens, and none ever
surfaces from a WebView2 layer parented into the desktop. The in-page
`data-tip` system existed for exactly this reason, but a dozen card
actions (restore, delete, pin, favorite, the task checkbox) predated it
or were written with `title` anyway.

### Correct Solution
Every `title` on a control became a `data-tip` (right-edge controls
anchored with `data-tip-align="end"`), ambiguous labelled buttons
(Archive, paint brushes, day colours, the schedule's fill buttons) got a
tip saying what they do, and tips now wrap at 18rem instead of running
off.

### Rule
Never `title` on a control — `data-tip` (or `IconButton`). The design
system says so; grep for `title=` on buttons before a release.

## Clearing a capture field after the save raced the next line typed (2026-10-09)

### Problem
Adding goal steps quickly ("Train", Enter, "Race day", Enter) produced a
second step called "TrainRace day".

### Root Cause
The form cleared its field only after `await onAdd(title)`; characters
typed while the save was in flight went into the old text, and the next
Enter submitted both.

### Correct Solution
Capture fields clear the moment Enter is pressed and put the text back
only if the save fails.

### Rule
In a capture field, clear before awaiting the save — the next entry is
usually typed straight away.

## A byte-order mark turned `companion.json` into "corrupt", and the next save dropped the password (2026-09-19)

### Problem
Editing `companion.json` from PowerShell 5 (`Set-Content -Encoding
utf8` writes a BOM) made the desktop app read it as empty; its first
save rewrote the file with only the key it was setting. LAN sharing
and the sync password were gone.

### Root Cause
Both companions treated any parse failure as "no config" and then wrote
the merged result of that empty config — a read failure silently became
a destructive write. A UTF-8 BOM is the one failure hand editing
produces routinely.

### Correct Solution
Both readers strip a leading U+FEFF before parsing, and a file that
still cannot be read (UTF-16, a stray comma) is moved to
`<name>.unreadable` — `data.json` too — so the fresh file the next
save creates never buries it (tests in `companionAuth.test.ts` and
`server.rs`).

### Rule
A config file the user may touch by hand must survive the encodings
their editors produce, and a merge-and-save must never be built on a
read that failed: set the unreadable file aside first.

## Sync failed three ways at once, and the UI invited the one that can never work (2026-09-24)

### Problem
The owner put the same sync password on both PCs and nothing synced;
"Follow another PC's room" failed too.

### Root Cause
- **The model contradicted the natural action.** A sync password is the
  key to *one* PC's room; typing it into both PCs' own Share boxes links
  nothing — and the Share row's own help text said "Type it once on each
  device", which reads exactly as that instruction.
- **The network was never going to let them talk.** The other PC's port
  13180 was silently filtered: on a Wi-Fi marked *Public*, Windows'
  first-run firewall prompt pre-ticks only Private networks, so MyRoom
  stays blocked unless someone ticks Public. And on the day, the laptop
  was on the university Wi-Fi while the PC was at home — no local
  network in common at all, only Tailscale.
- **Friction everywhere else:** following needed the other PC's IP typed
  by hand, and turning sharing on in the desktop app needed a restart
  (its server bound once) that a small grey line mentioned.

### Correct Solution
One share, one join, no typing: Settings → Sync shows *This PC* (name
and every address, labelled), **Share this room** (applies live in both
servers; a one-click, UAC-confirmed **Allow MyRoom through Windows
Firewall** in the desktop app), and **Join another PC's room**, which
lists sharing PCs found on the PC's private networks and among its
Tailscale devices, then asks for that PC's code. Every refusal comes
back with a reason and its own advice. Verified live with a stand-in
second PC joining the laptop's room over Tailscale through the real UI.

A review then tightened it: the sweep never follows redirects (a device
could bounce it into this PC's own API) and reads at most a ping's worth
against one deadline; virtual switches (WSL, Hyper-V) are neither shown
nor swept; Tailscale peers are only the owner's own devices; the
elevated firewall helper runs cmd/netsh by full System32 path and
refuses `Origin: null`. And the following view says *why* the other PC
isn't there — a changed code is re-entered in place instead of leaving
and joining again.

### Rule
Design for the first thing a person will try, and make it either work
or explain itself on the spot. And a discovery feature must know where
it is: sweep only private networks (never a campus or café's public
range — that's a port scan) and never send a secret while looking.

## Two rules made two overlapping lists, and nobody could say what Inbox was for (2026-09-25)

### Problem
The owner asked what the Tasks inbox was for: tasks they added "just go
to Today", so what did Inbox show?

### Root Cause
Inbox was a *status* (`inbox`); Today was a *rule* over status, priority
and date (active, or Critical/Important, or due). An Important task was
on both lists and Today labelled it "Inbox"; a normal task never reached
Today without a "Start now" click; `planned` had no view at all; and the
widget's "due today" was a third meaning of today.

### Correct Solution
One rule, one home per task: `whenOf` in the service — `active` is
Today, `planned` is Later until its date arrives, `completed` is Done.
Priority only sorts. Adding lands on Today (or Later from the Later tab),
one click moves a task between them, and the widget counts with the same
rule. Old `inbox` tasks read as Today; nothing is migrated.

### Rule
A list is either a place a thing lives or a filter over places — never
both in one tab bar. If two tabs can show the same item, the model is
wrong, not the copy.

## A tab pointing at the module root couldn't be reached once "Opens on" changed (2026-09-25)

### Problem
With a module's "Opens on" set to anything but its home view, that
module's home tab (Tasks' Inbox, Ideas' Inbox, …) jumped to the chosen
view instead — the home view was unreachable. Adding a task also
"jumped" there, since it navigated to the root.

### Root Cause
Every module's home tab navigated to the module root (segment `''`), and
the root is `DefaultViewRoute`, which redirects to the "Opens on" view.
Entering the module and clicking its home tab were the same URL.

### Correct Solution
`DefaultViewRoute` renders the home without redirecting when the
navigation carries `{ state: { home: true } }`, and each layout's home tab
passes it. Tasks gave every tab its own segment instead, so its root is
only ever the way in.

### Rule
"Where you land" and "a place you can go" need different addresses (or
at least different intent). A redirect on a URL that a tab also uses
turns the tab into the redirect.

## Ctrl+S saved and then threw you out of the field you were typing in (2026-09-30)

### Problem
With the new Ctrl+S in the detail views, a save from inside a field left
focus on the page body: typing on went nowhere, and the next letter
could fire a shortcut (N opened Quick add).

### Root Cause
Every detail view re-reads its record after saving, and `useAsyncValue`
reset the value to `undefined` on every reload — so the view rendered
"Loading…" for a frame, unmounting the whole form and the focused field
with it. The Save button hid this: clicking it had already moved focus
off the field.

### Correct Solution
`useAsyncValue(load, deps, { keepPrevious: true })` keeps the last value
while reloading. The detail views and the Habits day editor use it; lists
keep the old behaviour.

### Rule
A refresh after a user action must not unmount what the user is working
in. Check focus after the action, not just the data — and test the
keyboard path, because the mouse path moves focus first and hides the bug.

## "The listener stopped" arrived before its socket closed (2026-09-24)

### Problem
The test that stops sharing and binds the same port again failed now
and then with AddrInUse, only when the whole Rust suite ran in parallel.

### Root Cause
`Listening::retire` waited for tiny_http's `recv()` to fail and called
the socket closed. But tiny_http's accept thread pushes that error
*before* it exits and drops the listener — the signal means "stopping",
not "released". Production hid it behind rebind's retries.

### Correct Solution
After the signal, `retire` checks the port itself: it keeps connecting
on loopback (50 ms each, a live listener accepts at once) until nothing
answers.

### Rule
When a caller needs a resource *released*, confirm the resource, not
another thread's announcement about it.

## One PC, three MyRooms: the wallpaper ran whatever the leftovers served (2026-09-24)

### Problem
On the owner's laptop only, the wallpaper froze, ignored input and went
to a blank brown screen; the same release on another PC was fine.

### Root Cause
Three leftovers from development, none of them the current app. The
installed copy dated from Sep 19, before the input and freeze fixes.
Windows' login entry pointed at the development build in
`target
elease`, because first-run autostart registers whichever copy
runs first and the flag that says "done" lives in the shared
`companion.json`. And the Node companion script, installed during early
setup, started at login and held port 13180 — so the desktop app, by
design, rode on it, and every wallpaper page was served from the
repository's `dist/`, which is rebuilt (and sometimes replaced by the
Wallpaper Engine variant) during every working session.

### Correct Solution
Upgrade the install; the installed app re-points a live login entry at
itself on every start, and a build run from a cargo `target` directory
never touches it; retire the script with `npm run companion:uninstall`.
Verified on the laptop: the entry now names the installed app, and the
installed app serves its own bundled page.

### Rule
When a bug happens on one machine only, list every copy of the app on
that machine — installed, built, and scripted — and what starts at
login, before debugging the code. The owner's development machine is
the one most likely to be running something else.

## Typing was "verified" by a harness that changed the outcome — real keys never reached the hook (2026-10-01)

### Problem
0.1.3 shipped the fix below, verified live — and the owner still couldn't
type on the wallpaper. With diagnostics on, three of their attempts each
logged "keyboard to the room" from the click, then not a single key.

### Root Cause
After a click on the room Windows has no foreground window, and real
keystrokes with nowhere to go are never shown to a low-level keyboard
hook. Our live tests injected keys from a script that installs its own
`WH_KEYBOARD_LL` hook and pumps messages (needed, we had noted, "or
injected keys never reach our hook") — that very setup made the keys
visible to our hook too, so every test passed while real typing did not.
The note describing the harness's quirk was the symptom of the bug.

### Correct Solution
On the release of a click that gave the room the keyboard, if nothing is
in front, hand the foreground to Explorer's desktop (`SetForegroundWindow`
is allowed while nothing is in front). Keys then pass through the hook,
are forwarded to the page and kept off the icons. Verified with the
owner's own typing and the diagnostic log (now timestamped): every key
arrived with Progman in front.

### Rule
A test that needs an unexplained ritual to pass is testing the ritual.
For input, the final check is a real person's real keystrokes with
diagnostics on — and the log needs timestamps to say what came first.

## A click on the room left no foreground window; the keyboard gate wanted the desktop in front (2026-09-25)

### Problem
Typing on the live wallpaper stopped working again: a click on the room
opened Quick add and focused its field, but every key was dropped — the
diagnostic log read `key 0x41 not forwarded: in front is ` with a blank
class. Mouse forwarding worked throughout.

### Root Cause
After a click on the room `GetForegroundWindow()` is NULL: the press
lands in Explorer's desktop behind the scroll catcher (a `WS_POPUP`
parented into Progman), and Windows activates nothing. The keyboard hook
forwarded keys only while the foreground window's root was Progman or
WorkerW — a stand-in for "the user clicked the desktop" — and NULL failed
it. The 46c651c check passed because its harness uncovered the desktop
with Minimize All, which can leave the catcher itself active and so
satisfied the gate; after Show Desktop (Win+D), the way people actually
uncover it, the click leaves no foreground window. A second flaw rode
along: keys were withheld from Explorer only while a text field had
focus (learnt by asking the page after every click and key), so every
other key — soon the room's own shortcuts — went to the page *and* to
the icon view, where a letter selects an icon and Enter opens it.

### Correct Solution
Record the fact the gate was guessing at: `ROOM_HAS_KEYS`, set when a
left press is forwarded to a page, cleared by any press that isn't (an
icon, another window, the taskbar, a right or middle click, a paused
room) and by another window coming to the front. The desktop counts as
in front when the foreground root is Progman, WorkerW, a catcher — or
nothing. While the room has the keyboard its keys go to the page, and
are withheld only while Explorer's desktop itself is in front (with
nothing in front no window gets them; withholding them there broke other
apps' global hotkeys), except what belongs to Windows (modifier and lock
keys, Win and Alt chords, Ctrl+Esc, Print Screen, F13–F24, media keys) —
a policy in small pure functions with unit tests, decided at each key's
key-down and reused for its key-up so no key is left held in Windows.
The page query is gone.
Verified after Show Desktop: no foreground window after the click,
"abc" typed, Escape forwarded and withheld, a taskbar click and another
window coming to the front each took the keyboard back.

### Rule
Gate on the state you mean, not on a system observation that usually
coincides with it: "the room has the keyboard" is a fact the hook can
record at the click; "the desktop is the foreground window" is only
sometimes true of it. And uncover the desktop in tests the way a person
does — Show Desktop (Win+D), not Minimize All — because the two leave
different windows active.

## A no-activate window over the desktop swallows the click's activation (2026-09-23)

### Problem
With the scroll catcher in place, clicking the room still worked —
hotspots opened, fields focused — but typing into it did nothing.

### Root Cause
The catcher was created `WS_EX_NOACTIVATE` on the reasoning that it
should never take focus from anything. A click on the desktop carries
an activation as well as a button message; the no-activate window
absorbed it, so Explorer's desktop never became the foreground window.
The keyboard hook forwards keys only while it is, and that check is
what keeps typing in other apps out of the room — so every key was
held back. The click itself was never lost (the hook forwards clicks
regardless of which window Windows routes them to), which is exactly
why it looked like a keyboard problem.

### Correct Solution
Let the catcher be an ordinary activatable window. Its root *is*
Progman, so activating it satisfies the same check, and clicking the
room takes focus away from the previous app the way clicking the
desktop always has.

### Rule
A transparent window laid over someone else's UI inherits
responsibility for what a click there used to do — activation included,
not just the message.

## Verifying input needs a harness that mimics real input, not just any injection (2026-09-23)

### Problem
Hours went into a phantom: `keybd_event` from a plain script produced
no events in our low-level keyboard hook, which read as "the hook is
dead" and sent the hunt after hook eviction and thread affinity.

### Root Cause
Injected keys only travelled the full hook chain when the injecting
process itself had a low-level keyboard hook installed and a message
pump running. Without one, our hook was never called — an artefact of
the harness, not of the product. Mouse injection had no such
requirement, which made the two look inconsistent and the keyboard
look broken.

### Correct Solution
The input harness installs a pass-through `WH_KEYBOARD_LL` hook and
pumps messages while it injects (`realtype.ps1` / `finalall.ps1` in the
session's scratch scripts). With that, injected keys behave like real
ones end to end.

### Rule
When a test says a system-level mechanism is dead, verify the harness
against a known-good path before believing it. An input test is only
evidence if the input reaches the same place a person's would.

## WebView2 ignores real input once its window is parented into the desktop (2026-09-20)

### Problem
Nothing on the wallpaper could be clicked or typed into. The room was
drawn, its page was live (timers, rAF, protocol clicks all worked), and
the layer window was the one Windows reported under the cursor — yet a
real click produced no page event at all.

### Root Cause
The layer had been raised above Explorer's icon host and reparented to
Progman so that Windows would deliver input to it directly ("native
input"). Windows does deliver it — `WindowFromPoint` returns WebView2's
own `Chrome_RenderWidgetHostHWND` and the click goes there — but
Chromium drops it. Proved by elimination: with the desktop exposed, the
layer made the foreground window and `document.hasFocus()` true, a
`mouse_event` click and a cursor move over the page produced an empty
event log, while `Input.dispatchMouseEvent` at the same coordinates
opened the module. The low-level hook was innocent (it always calls
`CallNextHookEx`); the native path had simply never been verified with
real input, because every test ran with the desktop covered.

### Correct Solution
Drop native input. Every layer stays under Explorer's icon view and
every event — mouse and keyboard — is replayed through the DevTools
protocol, the path that was already proven. Verified with real
`mouse_event`/`keybd_event` input on the exposed desktop: the click
opened Ideas, the wheel scrolled, and "hi test" typed into the capture
field.

### Rule
Input needs an end-to-end test with *real* input (injected at the
system level, with the target actually visible), not a probe through
the forwarding code. "The window is under the cursor" is not evidence
that the page will see the click.

## Touchpad gestures never reach a low-level mouse hook (2026-09-19)

### Problem
Mouse-wheel scrolling on the live wallpaper worked; two-finger scrolling
on the precision touchpad did nothing, and the hook's own diagnostic
showed it never saw those events at all.

### Root Cause
Precision-touchpad scrolling is delivered by Windows straight to the
window under the pointer (pointer/DirectManipulation messages, with
legacy wheel messages synthesised per window) — it is not injected into
the input stream, so WH_MOUSE_LL never sees it.

### Attempted Solution (wrong — see the WebView2 lesson above)
Raise the layer itself above Explorer's icon host so the gestures land
on it. They do land on it, and WebView2 throws them away.

### Correct Solution
Be the window under the pointer with a window that is *ours*: a small
empty Win32 window per monitor, above the icon view, whose window
procedure we write. It gets the synthesised wheel and replays it into
the page through the same protocol call the hook uses. Two details
decide whether it works at all:

- **Alpha 0 is not a window.** Made invisible with
  `SetLayeredWindowAttributes(.., 0, LWA_ALPHA)`, it is hit-tested
  straight through — `WM_NCHITTEST` never even arrives. Alpha 1 over a
  black brush is hit-tested normally and changes no pixel on screen
  (verified by comparing a screen capture against the layer's own).
- **`GetAsyncKeyState` answers too late.** To stay out of the way of
  clicks the catcher reports "not here" while a button is down — but at
  hit-test time the system does not yet know the button went down, so
  it took the click, Explorer never got it, the desktop never became
  the foreground window, and typing on the wallpaper stopped working.
  The low-level hook sees the press first; it keeps the button mask the
  catcher reads.

### Rule
A low-level hook is not the whole input stream. To receive what it
cannot see, own the window the input lands on — and it has to be a
window you can answer for, not someone else's engine.

## A low-level hook that swallows modifier keys blanks the system's key state (2026-09-18)

### Problem
On the live wallpaper, Ctrl+A typed a plain "a", Shift did nothing and
Caps Lock never toggled — its LED didn't even change.

### Root Cause
While a wallpaper text field had focus the WH_KEYBOARD_LL hook returned
1 for *every* key so Explorer's desktop wouldn't act on them. A key
blocked in a low-level hook never reaches the input system, so
`GetAsyncKeyState(VK_CONTROL)` reported "up" while Ctrl was held, and
Windows never flipped Caps Lock.

### Correct Solution
Never swallow modifier or lock keys (Shift/Ctrl/Alt/Win, Caps/Num/
Scroll); they are harmless to Explorer. Track Caps Lock from the hook
itself, since a thread that receives no key messages has a stale view of
the toggle.

### Rule
A low-level hook that blocks keys must let modifiers through, and must
not rely on `GetKeyState` for toggles it never receives messages for.

## Posted window messages never reach a WebView2 page (2026-09-18)

### Problem
Forwarding desktop mouse input to the wallpaper with `PostMessage
(WM_LBUTTONDOWN…)` to any of WebView2's three Chromium windows produced
nothing — verified with page-side listeners over a DevTools port.

### Root Cause
Chromium only acts on input it reads from the real input queue;
synthesized window messages are ignored.

### Correct Solution
WebView2's in-process DevTools protocol (`CallDevToolsProtocolMethod`
→ `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent`) injects fully
trusted input — hover, focus and typed characters included.

### Rule
To drive a WebView2 page programmatically, use the DevTools protocol,
not window messages; and confirm delivery from inside the page before
building on a transport.

## `crypto.randomUUID` is missing on plain-HTTP origins (2026-09-17)

### Problem
A phone opening the companion over the Wi-Fi at `http://192.168.x.x`
could read everything but create nothing: "crypto.randomUUID is not a
function" at boot migration and on every create.

### Root Cause
`crypto.randomUUID` is only exposed in secure contexts (https:// and
localhost). Every earlier surface was one — localhost, file://, the
extension origin — so the gap never showed until LAN sharing put the
app on a bare http://IP origin.

### Correct Solution
`src/core/utils/uuid.ts` builds a v4 UUID from `crypto.getRandomValues`
(available everywhere) when `randomUUID` is absent; `entityOps` and the
room editor use it. Covered by a test that removes `randomUUID`.

### Rule
Any Web API gated on a secure context (`randomUUID`, `subtle`,
`navigator.share`, service workers…) must have a fallback or a guard —
the companion serves the app over plain HTTP to other devices.

## Native `<select>` hard-crashes Wallpaper Engine's browser (2026-07-16)

### Problem
Opening the Tasks/Habits/Quotes overlays in the Wallpaper Engine build
killed the renderer ("Aw, Snap! STATUS_ILLEGAL_INSTRUCTION") while
Ideas/Goals/Dashboard worked. Same build was fine in real Chrome.

### Root Cause
WE runs CEF (Chrome 146) in off-screen rendering mode, and *attaching a
native `<select>` element to the DOM* — even with `appearance: none` —
crashes its renderer process natively (no JS error to catch; error
boundaries can't help). Isolated by CDP-probing the live wallpaper over
WE's remote-debugging port: text/checkbox/textarea/datalist/date/time
inputs all survive; only `<select>` dies. The three crashing overlays
were exactly the ones whose first view renders a Select.

### Correct Solution
The design-system `Select` is now a custom button + listbox with the
same API (`value`, `onChange` → `event.target.value`, `<option>`
children) and no native select element — one component rewrite fixed
every surface at once.

### Rule
Never render a native `<select>` anywhere in the app — always the
design-system Select. When adopting a new native control (dialog,
popover, color input…), probe it inside Wallpaper Engine first: enable
WE's CEF devtools port and attach; a crash there is invisible in normal
browser testing.

### Problem
Module-internal links (e.g. to `idea/:id`) resolve differently depending
on which subview is active, because in react-router 7 relative paths
inside a `basePath/*` splat route resolve against the full matched URL.

### Root Cause
v7 changed splat-route relative resolution; a module mounted at
`/simple/ideas/*` cannot rely on `to="all"`-style relative links.

### Correct Solution
`useModuleBasePath(basePath)` in `src/core/hooks/` derives the mount
prefix from the location, and modules build absolute paths from it.

### Rule
Modules always build internal navigation from `useModuleBasePath`, never
from relative route paths.

## Service worker cached live /api data, freezing reads and duplicating records (2026-07-19)

### Problem
When the app is served by the companion (localhost:13180 or the desktop
app), every page load after the first read frozen data: settings toggles
"didn't stick" across reloads, and every upsert created a duplicate
record (the read-before-write never saw existing rows). Caught by the
Schedule module's CDP verification, which reloads mid-run.

### Root Cause
The PWA service worker did cache-first for every same-origin GET. Its
comment claimed "user data never passes through here — it lives in
IndexedDB" — true when written, falsified later when the companion
adapter arrived: served-by-companion pages fetch live data over
same-origin /api/ GETs, which the SW then served from a snapshot taken
in the first session.

### Correct Solution
sw.js skips /api/ requests entirely (and the cache name bump to v2
purges poisoned caches on the next SW update); both companion servers
(Node + Rust) send `cache-control: no-store` on API responses.

### Rule
An offline cache must allowlist what it caches (shell + hashed assets),
never blanket-cache same-origin GETs — and any comment of the form
"X can never happen here" is an invariant to re-verify whenever a new
adapter or transport is added.

## Boot-time writes ran once per surface: seeds and migration flags duplicated (2026-10-08)

### Problem
A fresh companion dataset ended up with Schedule's defaults seeded
twice (Sleep, Deep work, Leisure ×2), and the owner's `core.settings`
held two `migrations` records. Reproduced in tests: three Schedule
surfaces loading at once seeded nine categories, three boots wrote
three markers, two ideal reads made four templates, and the sleep
migration racing a first load made two Sleeps.

### Root Cause
Every boot-time write was read-then-create with random ids, guarded at
best by a per-instance flag. But "one boot" is many concurrent runs:
each Schedule surface (room preview, widget, view) builds its own
service, StrictMode runs the boot effect twice, and the window,
wallpaper and new tab are separate JS realms on one companion data
file. Each run read "nothing yet" before any other wrote, then each
created its own record. (The owner's two markers were a variant: made
two months apart — a fresh dataset wrote its own flag, then a merge
import of a backup kept both, since merge dedupes only by id.)
Found on the way: `applyPatch` stamped `updatedAt` from the wall clock
while creates used the monotonic clock, so within one millisecond an
update could sort *older* than a sibling's create — breaking every
"most recently updated record wins" lookup (settings, templates, days).

### Correct Solution
`create(input, { id })` (CreateOptions): records with a natural key get
a fixed id, so a concurrent second create rewrites the same record —
seeds `seed-sleep` / `seed-deep-work` / `seed-leisure`, templates by
day type, settings by scope, migrated days by date (the sleep
migration shares `seed-sleep`). `runBootMigrations` is single-flight per
storage (a WeakMap of in-flight promises), writes its flags once per
run, and every migration is safe to re-run. Two flagged migrations fold
existing copies: Schedule seed copies (repoint painted hours, then
delete — interrupted runs just finish) and inert settings copies (keep
the record reads already resolve to). `updatedAt` now uses the same
monotonic clock as `createdAt`. The companion adapter URL-encodes ids.

### Rule
A write that happens by itself at boot or first load must converge when
two surfaces do it at the same moment: give the record a natural-key
id instead of guarding with a flag, and make migrations idempotent, not
merely flagged. Test it by firing the path concurrently — `{ ...storage }`
is a second surface on the same memory dataset.

## "Not here" from WM_NCHITTEST never let a press through to Explorer (2026-10-10)

### Problem
With MyRoom on, right-clicking the desktop opened no Windows menu (with
it off it did), and with the icons shown, clicking an icon did nothing.
Our own test had seen the missing menu in 0.1.5 as well and written it
off as an artefact of injected input.

### Root Cause
The touchpad catcher sits above Explorer's icon view and answered the
hit-test with `HTTRANSPARENT` whenever a press was not its own, trusting
that to pass the press on. It only does among windows of the *same
thread*: Explorer's are in another process, so Windows handed the press
to the catcher anyway, as a non-client one (it became the foreground
window and nothing else happened). Making it click-through from inside
the low-level hook came too late as well — by then the press's window
is already chosen.

### Correct Solution
The catchers are click-through (`WS_EX_TRANSPARENT` on the layered
window) wherever the page says there is bare desktop, or the icon list
says there is an icon — decided on each move and whenever the page
reports what is under the pointer, never while a button is held. Over
the room's content they stay solid (touchpad scrolling), and a
right-click that lands on one opens the desktop menu through the
catcher's own `WM_CONTEXTMENU` (posting `WM_CONTEXTMENU` to
`SHELLDLL_DefView` does open Explorer's menu).

### Rule
`HTTRANSPARENT` is a same-thread courtesy, not a way through; only a
click-through layered window is passed over across processes — and that
must be settled before the press. A test result that "also fails on the
old version" is a long-standing bug to fix, not an excuse.

## A shell inside the Claude app sees its own copy of the registry, and its children die with the app (2026-10-10)

### Problem
Twice MyRoom "vanished overnight" with nothing in its log, and the next
start said `login entry before this start: run=none` — while every
registry check from the session's shell found the entry right there.

### Root Cause
Two artefacts of where the session's commands run. The Claude desktop
app is a packaged app: shells it starts see a private copy of
`HKCU\…\Run`, so entries written from them (and by any MyRoom they
started) never reached the real registry, and checks from them saw the
copy. And a MyRoom started from such a shell belongs to the Claude app's
process tree: it died when the app updated itself (00:13 and 20:33 on
Oct 9, each half a minute after MyRoom's last log line). The owner then
opened MyRoom from the Start menu, in the real context, which found no
entry — and since 0.1.5 read the entry itself as the "Start with
Windows" wish, a missing entry stayed missing. (The 0.1.5 theory, that
Windows skipped an unquoted entry, was wrong: the path has no spaces.)

### Correct Solution
"Start with Windows" is kept in `companion.json` (`startWithWindows`)
and the entry rewritten at every start of an installed copy while it is
on. To read the real registry, or to start the installed app so it
outlives the session, go through a process the Claude app did not start:
WMI `Win32_Process.Create`.

### Rule
Before trusting what the session's shell says about per-user state —
registry, startup entries, a process's lifetime — check it from outside
that shell. Keep a user's wish in the app's own data, never read back
from a system entry that something else can remove.

## Release builds stopped at `npm ci`: the lock file was missing packages bundled in a fallback (2026-10-10)

### Problem
GitHub's release build failed at its first step for the owner's recent
versions: `npm ci` — "package.json and package-lock.json … are in sync
… Missing: @emnapi/core@1.11.3, @emnapi/runtime, @emnapi/wasi-threads,
tslib from lock file". Nobody saw it: the build can't be watched from
the dev machine (private repo, no `gh`), and the local build uses
`npm install`, which doesn't care.

### Root Cause
`@tailwindcss/oxide-wasm32-wasi`, an optional platform fallback, bundles
its dependencies. An `npm install` on this Windows machine never
downloads it (wrong CPU), so it recorded only some of the bundled
packages; `@emnapi/core` and `@emnapi/runtime` were missing from the
lock since 0.1.2. `npm ci` (npm 10 on CI, npm 11 here alike) builds its
own idea of the tree and refuses the gap. Regenerating with
`npm install --package-lock-only` reproduced the same gap; only a lock
resolved from scratch recorded them.

### Correct Solution
The two entries, taken from a lock resolved from scratch in a scratch
folder, spliced into the real one (versions otherwise untouched);
verified with a real `npm@10 ci` in a clean folder. `npm run
check:lock` (`npx npm@10 ci --dry-run`) is now a release step.

### Rule
A release is not done when the tag is pushed: run CI's own install
check (`npm run check:lock`) before tagging, and ask the owner whether
the downloads appeared when the run can't be seen.

Again in 0.1.13: adding a dependency (`npm install
@fontsource-variable/plus-jakarta-sans`) quietly dropped the two
`@emnapi` entries from the lock. Any `npm install` here can: run
`check:lock` straight after one, and if it fails, splice the entries
back from the last good lock (`git show <tag>:package-lock.json`).

## Re-installing a hook can't fix keys that never come its way (2026-10-11)

### Problem
Typing on the wallpaper still stopped now and then on the laptop until
MyRoom's window was opened and closed. The 0.1.7 log showed the input
watch noticing — "keys typed for the room never reached the keyboard
hook" — and re-installing the hooks four times in 30 seconds, to no
effect.

### Root Cause
The hook thread was answering (the watch ran on time on that same
thread), so the hook hadn't been removed or starved. The keys were going
to a window whose input Windows keeps from a low-level hook — most
likely an app running as administrator — that had kept the keyboard
through the click on the room. `desktop_takes_keyboard` only acted when
*nothing* was in front, and "another window came to the front" was only
noticed through keys the hook saw.

### Correct Solution
After a click on the room, any window but the desktop is taken from
(the click just went to our catcher, which lets us). The watch takes the
keyboard back from a window that kept it through the click, and lets go
of the keys when the owner switched to that window since. Every such
case logs the window's class, program and whether it runs elevated.

### Rule
When a repair doesn't change the symptom, the diagnosis was wrong: check
which assumption the evidence contradicts (here, "the hook is gone"
against "the hook's own thread answered on time") before repeating it.

## Browser dialogs on the wallpaper are windows nobody can reach (2026-10-11)

### Problem
Deleting an idea from Archived on the wallpaper showed the browser's
"are you sure" box, and it couldn't be clicked: the room was stuck
behind it.

### Root Cause
`window.confirm` / `window.alert` open as separate WebView2 windows. The
wallpaper's input reaches only the page (DevTools protocol), never a
window of WebView2's own, and the page waits on the dialog.

### Correct Solution
`confirmAction` / `showNotice` (design/dialogs) draw in the page through
`DialogHost`; every `window.confirm` / `window.alert` is gone. The
wallpaper layers disable WebView2's default script dialogs, so a stray
one answers "no" instead of freezing the room.

### Rule
Nothing in the page may open a window of its own — dialogs, menus,
pickers (the native `<select>` lesson of 2026-07-16 is the same one).

## Black, then brown, after sleep: a crash in the re-attach, a room asked once (2026-10-14)

### Problem
After the laptop slept the wallpaper was black; sometimes it came back,
sometimes it turned brown and stayed brown.

### Root Cause
Two faults, one after the other (desktop.log, 2026-10-13 10:23):
- The black look after standby asked for a re-attach, as designed — and
  the app aborted 5 s later: `RefCell already mutably borrowed` in
  tauri-runtime-wry, in a callback that cannot unwind. Tauri runs a
  window or webview call made *on the main thread* at once, looking the
  window up in its `RefCell` list, and it holds that list mutably while
  it takes a window down — which closes the window's WebView2 controller
  and runs (or drops) WebView2 callbacks of ours: a protocol answer
  sending the next freeze step, a chain's `ChainEnd` starting another, a
  page load's evals. Any of them calling `with_webview`/`eval` there
  panicked.
- Windows restarted the app (RegisterApplicationRestart). Its fresh page
  asked for the room's settings while the PC the laptop follows wasn't
  reachable yet (502), and `RoomShell` asked only once: config `null`
  for good, the blank `bg-room-bg` (#1e1710) — the brown, logged as
  "flat #1c1711 — the room's own content, left alone".

### Correct Solution
- `relay(call)` in wallpaper.rs: one thread that makes those calls, so
  Tauri sees them off the main thread and queues them. `protocol`,
  `protocol_chain`, `reload`, the page-load handler and the context-menu
  eval all go through it.
- `useRoomConfigLoad` retries the room's config (2 s doubling to 30 s,
  at once on `online` / visible) and the blank says *Can't reach your
  room yet — trying again* after a miss; verified with a scratch
  companion following another that was stopped and restarted. The relay
  now gives up on a connection after 8 s — Windows' own 21 s made every
  miss slow.

### Rule
From a WebView2 callback — or anything a callback can drop — never call
Tauri's window or webview API directly: go through `relay`. And a page
that must have data to show anything at all retries; it never waits on
a single request.

## Offline following: a record is not the unit of a change (2026-10-15)

### Problem
The first cut of "carry on while the followed PC is away" (0.1.10, before
release) queued whole records and settled conflicts by the newer
`updatedAt`. A four-lens review found it would lose data in ordinary use.

### Root Cause
- Clients write whole records (GET, patch, PUT), so a record carries
  every field whether it changed or not: a drag on the laptop (a new
  `orderIndex` on each card it moves) would have put back the title and
  the done-ness the PC had changed meanwhile.
- "An edit beats a delete" brought deleted records back the same way.
- Views that create a default on reading under a fixed id (an empty
  ideal day, a starter category) would have overwritten the room's real
  record, being newer.
- Records kept one per day were created under random ids, so both PCs
  writing a day made two records, not one.
- The copy was tied to the room's address (lost on a new address or a
  restart while home), and edge paths (a lost answer, the in-flight
  entry, Node's unguarded body read, an 8 s deadline on records of many
  megabytes, a Rust process riding on a Node companion) dropped or
  resurrected changes.

### Correct Solution
Queue the record as the room last had it (`was`) and merge field by
field, objects key by key; a field both changed goes to the newer; a
delete wins; a record made here only fills in the room's own of the same
id; one-per-day records use their day as the id; the copy is known by
address and PC name and survives a restart; `sending` is let go under
the copy's lock; maybe-delivered creates are remembered (`tried`).

A second review of that fix found the next layer: a failed send of a
merge must never be remembered as "maybe delivered" (the retry took the
room's own version for this PC's and overwrote it), lists need merging
inside (hours, tags), and a clash on a plain field must keep that
record's fields together (status with its completion date) — so the
rule became: different fields merge, the same field clashes and the
newer record's fields win together, containers always merge inside.
Each fix got a test that fails without it (checked by putting the old
line back). A third review moved the line once more: a clash on one
field must not drag the whole record (it dropped a day's note when the
other PC only coloured the day), while fields that belong together must
move as one even when each side changed a different one (an event ended
before it began). The settled rule: field by field; known groups of
fields (companion/coupled-fields.json, read by both servers) as one;
lists of records by id; a lost answer remembered as the record sent
(`sent`), not a version string; and the server, which knows the PC's
name, decides when joining would drop kept changes.

### Rule
Sync the change, not the record: anything that reconciles two copies of
a room must know what each side started from, and must never let a
default, an order write or a stale whole record count as an edit of
fields it didn't touch. Records that are "one per X" get X as their id.
And prove a sync fix with a test that fails on the old code.

## A wallpaper only looked at once uncovered stayed black behind maximized windows (2026-10-15)

### Problem
After 0.1.10 the owner found a black desktop again after sleep.

### Root Cause
The picture was lost in standby, as before. The screen check only looks
2 s after the wallpaper is uncovered (the screen shows whatever lies on
top otherwise); with windows maximized for hours and glances at the
desktop shorter than 2 s, no look ever happened, so no re-attach either.
The layer's own window, captured while covered, was pure black (#000000
everywhere); a fresh one captured in its colours.

### Correct Solution
After a wake or the display coming back, a still-covered layer is looked
at through its own window (`PrintWindow`, `PW_RENDERFULLCONTENT`, on a
thread of its own with a 3 s limit): black there is the same lost frame,
and the re-attach happens before anyone uncovers the desktop. Verified in
the installed build with `MYROOM_COVERED_LOOK_SECS`.

### Rule
A repair that waits for the user to look at the problem is a repair that
never runs for someone who rarely looks. Detect it where it can be
detected — here, the window itself — not only where it shows.

## A kept record let a page write the previous day into the new one (2026-10-23)

### Problem
After "Previous day" in Schedule, the title said Oct 22 while the column
and the sleep panel still showed Oct 23 until the new read landed — and a
sleep edit in that moment wrote Oct 23's times into Oct 22. Habits' day
page had the same shape past midnight.

### Root Cause
The UI overhaul gave the day's load `keepPrevious` (so a refresh after a
paint doesn't blink), but its deps include the date: on a change of day
the hook kept the old day's record while the page wrote with the new
date. `useAsyncValue` only replaces a kept value on success, so a failed
read left the wrong day on screen indefinitely.

### Correct Solution
Show the kept value only while it is for the key on screen:
`const day = loaded?.date === date ? loaded : undefined` — Loading on a
change of day, no blink on a refresh of the same one. Detail views that
write by the shown record's own id (and key their drafts by it, as
`useDraftedForm` does) are safe; views that only read are too.

### Rule
`keepPrevious` with an id or date in the deps keeps a record that may no
longer be the one the page is about. If the page writes, decides from
it, or writes with the route's key, gate the kept value on its own
id/date matching the current one.

## Radio-style controls that write data chose on every arrow key (2026-10-23)

### Problem
Arrowing a task's Status from Today to Done passed through Later, which
dropped its due date; an idea arrowed off Completed and back lost its
completion date; arrowing off Sleep's Indigo saved another colour and
took Indigo out of the palette for good. Quick presses also raced their
writes.

### Root Cause
`SegmentedControl` and `ColorSwatches` used automatic activation (the
WAI-ARIA radiogroup default: moving is choosing). That suits a choice
that only changes what is shown; here every change was a write with
side effects, made for each option passed on the way.

### Correct Solution
Manual activation by default: arrows and Home/End move focus only;
Enter, Space or a click choose (`activation="auto"` stays for view-only
choices). The pages ignore a second move while one is writing, and
`ColorSwatches` keeps the colour it opened with on offer.

### Rule
A radio-style control whose change writes data uses manual activation,
and its handler takes one change at a time. Never let keyboard browsing
commit.

## Black, then brown, on the way back to the desktop: a ladder for a sure thing, windows shown unpainted (2026-11-10)

### Problem
The owner still saw a black or brown wallpaper now and then on going back
to the desktop or after sleep, and had to click the wallpaper before its
shortcut keys worked, even with every window minimized.

### Root Cause
- A fully black look (BLANK, 100% #000000: nothing of ours on screen) went
  up the repair ladder a rung per look. Covered, that is one rung per 10
  minutes: one stayed black 40 minutes; another, on screen after resuming,
  re-homed and reloaded in front of the owner for 80 s. Since the layers
  became see-through only a new window has cured such a frame. Only black
  after standby went straight to the re-attach.
- The re-attach then left the black window up for its ~10 s, and every
  new window (and every reload) was shown before its page had painted:
  the room's loading background, `bg-room-bg` #1e1710, is the brown —
  seen in headless Edge between the first render and the artwork decoding.
- The room took the keyboard only from a left click on it; the desktop
  coming to the front by minimizing or Win+D was never noticed.

### Correct Solution
- `straight_to_reattach`: a BLANK on any look goes straight to the
  re-attach; the ladder stays for partly black or uncertain looks. The
  whole decision is one pure function (`lost_frame_steps`), tested with
  both log cases.
- `Reveal`: windows are put up hidden and shown when the page reports
  `painted` through the `myroomHost` binding (src/core/desktop/firstPaint.ts:
  artwork decoded or clear mode's backdrop decided, then two frames), or
  after 15 s — a follower's first request after a wake waits 8 s for a PC
  still asleep, and until then the room is its brown blank; a reload
  hides until the new page paints; the window a
  re-attach replaces is hidden the moment it is decided and destroyed once
  the new one is on show. A waiting window is not paused, looked at or
  sent input. The wait starts once the window is placed: on a cold start
  making it took 10 s, and the first try timed out before its page had a
  chance. Verified on the built exe with `MYROOM_FAKE_BLANK_SECS`: the old
  window hidden 18 ms after the decision, the new one painted 232 ms after
  it was placed (WebView2 draws in a hidden window: "page visible, frames
  drawn"), shown, the old one destroyed — 1.2 s, the desktop picture
  showing throughout.
- `desktop_came_to_front`: `SetWinEventHook` on the foreground and on
  minimize; with Explorer's desktop (or nothing) in front and no click on
  the desktop just before, the room takes the keys and logs
  `desktop in front: keys go to the room`.

### Rule
When the evidence says one remedy is the only one that has worked, take
it first instead of letting the lighter ones run their course in front of
the user. And never show a window before its content has painted: a frame
of a loading state is a flash the user remembers.

## A shaped hotspot drew no glow, and a double-click on a point did nothing (2026-11-10)

### Problem
- Polygon hotspots in the room editor: the hover and focus glow, a CSS
  `filter: drop-shadow()` on the `<polygon>`, showed in no Chromium build.
- A double-click on a point was meant to remove it, but nothing happened.

### Root Cause
- Chrome ignores a CSS `filter` set on a shape inside an `<svg>`; only the
  `<svg>` element itself takes one.
- The drag called `setPointerCapture` on the stage (an ancestor), so the
  browser sent the click and the double-click to the stage, not the point.

### Correct Solution
- The filter sits on the `<svg>`, which holds only the one shape.
- The point captures the pointer itself; its moves still bubble to the
  stage's handlers, and its click and double-click stay on it.

### Rule
Put CSS filters on the `<svg>`, never on a shape inside it. Capture the
pointer on the element the user pressed, not on an ancestor that handles
the move — capture decides where the click lands.

## A hidden room let keys through to the icons; a reload never painted (2026-11-10)

### Problem
- With the room holding the keys and its window hidden (waiting for a
  reload's paint, retired until a re-attach, paused the second after
  Win+D), keystrokes reached Explorer's icon view: letters selected
  icons, Enter opened one, Delete could recycle it.
- A reload of a page away from the room (simple mode) left its window
  hidden for the whole 15 s reveal timeout.
- (Suspected, then refuted: that a covered look at a clear-mode layer
  reads BLANK. A fix skipped those looks; it was taken back before
  release — see below.)

### Root Cause
- `route_key` passed every key on when the key layer was unseen; hiding
  windows until they paint made "unseen" common while the desktop stayed
  in front.
- `#/simple` → `#/room` is a same-document navigation: no new page, so
  the first-paint watcher (stopped long ago) never said `painted`.
- The clear-mode suspicion came from reasoning about `PrintWindow`, not
  from the log: the owner's desktop.log has ~115 healthy covered looks of
  their clear room reading the desktop picture's colours, and the only
  100% black covered looks were real lost frames (the on-screen look
  agreed, and only a re-attach cured them).

### Correct Solution
- An unseen key layer still keeps the room's keys from Explorer, as the
  busy-state path did; a new attach on show and an unlock ask the input
  thread to look at the front, so the room gets the keys back.
- A reload from off the room navigates to `/?reload=<n>#/room`.
- Covered looks still look at clear-mode layers: skipping them would
  have left the owner's clear room black until they saw it.

### Rule
When a window is hidden on purpose, re-check every path that asked
"is it on show?" — input that used to go to it must not fall through to
what is now visible beneath. A navigation that differs only in the
fragment is not a reload. Before muting a detector, check its own log
for what a healthy case reads — a plausible theory about a capture API
is not evidence.

## The auto-hide dock never came out behind PowerToys' dock (2026-11-11)

### Problem
The owner's clear room has its dock on the top edge, auto-hiding. On the
0.1.15 wallpaper, pushing the pointer against the top of the screen did
not bring it back.

### Root Cause
PowerToys Command Palette's dock is an app bar holding the top 24 CSS px
(48 physical at 200%; desktop.log `insets 48/0/96/0`). The desktop app
pushes that band as the page's top inset, WallpaperFrame pads the room box
by it, and the dock's reveal strip — `top-0 h-2` inside the room box —
sat at y 24–32, below the bar. A pointer pushed against the top is over
the bar's own window, and the wallpaper never hears a pointer over another
app's window at all. In a tab (no insets) the strip was at 0–8 and worked,
which is why nothing caught it.

### Correct Solution
- The strip is fixed to the viewport and spans the band on its edge plus
  its 8px (`--frame-*`), rendered outside the dock's size container (its
  layout containment would make it the strip's containing block, inside
  the room box's clip). That covers a band that is reserved but bare.
- For a bar that is drawn there, the mouse hook notices the pointer
  arriving at an outer screen edge (never the edge between two monitors)
  and, where that is not bare desktop, fires `myroom-edge` at that
  monitor's page once per arrival — only to a layer on show and running,
  with no input injected and the foreground left alone.
  `src/core/desktop/screenEdge.ts` hears it; the dock reveals and hides
  again unless the pointer comes onto it.

### Rule
Anything in the page that reacts to "the pointer at the screen edge"
must be placed against the viewport, not the room box: the host's insets
move the room box in from the edges. And on the wallpaper the page only
ever sees the pointer over bare desktop — where another window can sit
(app bars, the taskbar) the desktop app has to say what happened. Test
edge behaviour with the host's insets pushed
(`window.myroomHostProperties({ insettop: { value: 24 } })`), not only
in a tab.

## A window behind the desktop kept the room frozen; a refused foreground left the keys nowhere (2026-11-12)

### Problem
On the 0.1.16 wallpaper the owner had to click the room after going back
to the desktop before its shortcuts worked or the auto-hide dock came out
at the top. Module overlays (the month calendar) and the way back from
simple mode showed their old frame — the brown — until a click.

### Root Cause
- `cover_of` counted every visible, non-minimized maximized window on the
  monitor with no regard for the Z-order. desktop.log: `frozen
  (Maximized)` at 13:53 and no resume through 16:30, with four `desktop in
  front` looks in between. Show desktop can raise Explorer's desktop over
  windows it leaves maximized; the room stayed paused at its breakpoint —
  no keys, no reveal, nothing drawn — behind windows nobody could see.
- With nothing in front, `SetForegroundWindow(Progman)` was refused 7
  times in a day (`given the foreground: false`): Windows' foreground lock
  lets only the process the last input went to change the foreground for
  a while after it, and the owner's last input (Win+D, a minimize click)
  went elsewhere. With nothing in front keys reach no hook, so nothing
  arrived until a click.
- Chromium's native window-occlusion tracking was still on for the
  layers, which sit inside Explorer's desktop under every app window — a
  window Chromium can judge hidden and stop drawing. Unproven: headless
  Edge on a hosted page clears the way back from simple mode without
  input (the room waits for nothing; the body's 600 ms background fade
  runs from the dark canvas to transparent), so a stall in frame
  production is what would leave the brown up.

### Correct Solution
- `cover_in`: the windows top first, the walk stops at Progman or a
  WorkerW — only windows in front of the desktop cover it; unit-tested as
  a pure function. The desktop coming to the front asks for cover checks
  at once and 500 ms later (`check_covers_soon`), not on the next tick.
- A refused hand-off is owed (`FOREGROUND_OWED`) and tried again on the
  next real input the mouse hook or the raw-input watch hears; refused
  even then, once more after an empty `SendInput` mouse event (no move,
  no button). Logged `… (on the next input)`.
- `--disable-features=…,CalculateNativeWinOcclusion` for every webview
  (one shared environment), and the heartbeat asks for one animation
  frame per beat: a running layer on show whose frame waits 4 s logs
  `not drawing for X s while on show`.

### Rule
A cover test that ignores the Z-order is a guess about what the user
sees: walk the windows top first and stop at the thing being covered.
When Windows can refuse a call (the foreground lock), log the refusal and
plan the retry — "allowed while nothing is in front" was half the rule.
And when a symptom ("shows on the next click") has no proof yet, ship the
measurement with the fix.

## Wallpaper margins "didn't work": one value for every screen of every PC (2026-11-12)

### Problem
The owner changed Settings → App → Wallpaper margins and reported that it
wasn't working. On one page the change applied at once (reproduced in
headless Edge with the host's properties pushed: room overlay and simple
mode both moved the frame), so the plumbing itself was fine.

### Root Cause
The margins were a single value in the synced app settings, but what they
describe — what covers a screen's edges — belongs to one screen. The
owner's laptop follows their PC's room, so the laptop's screen and every
PC monitor read and wrote the same `wallpaperMargins`: a margin set for
the laptop's dock moved every PC screen's frame too, and the next change
made for a PC screen took the laptop's away. And a change made on one PC
reaches the other's wallpaper only on its next load (the change feed is a
`storage` event, one browser profile only — reproduced: a change made
through the follower was stored on the PC, the PC's wallpaper frame
stayed as it was), so each side kept being reset by the other at odd
moments. The number fields also ran typed digits on after the 0 ("030"),
which made the row feel broken on top.

### Correct Solution
- Margins are kept per screen, under the monitor key the desktop app
  pushes (`AppSettings.screenMargins`); `wallpaperMargins` stays the
  shared fallback for screens without their own and is what the row edits
  off the wallpaper. The store derives this page's screen's margins, so
  WallpaperFrame applies a change on the wallpaper the moment it is made.
- Number fields select their content on focus (the shared Input).
- Auto-detect asks the desktop app for what covers the edges instead of
  the owner measuring pixels.

### Rule
A setting that describes the physical screen (its edges, its bars, its
size) is kept per monitor key, never as one plain synced value: the room
is shared by every screen of every PC that shows it. Test per-screen
settings with two companions (one following the other) and two monitor
keys.

## Since 0.1.15 the wallpaper didn't know it was the wallpaper: a cache-first boot.js (2026-11-12)

### Problem
- On the owner's wallpaper, margins moved nothing, Auto-detect said it
  only works on the wallpaper, and a clear room showed Windows' wallpaper
  picture (borrowed from the companion) instead of seeing through — so
  Wallpaper Engine running behind it never showed.

### Root Cause
- public/sw.js served every non-navigation request cache-first under one
  never-renamed cache. boot.js keeps its name across releases, so every
  page kept the boot.js it first cached — from before 0.1.15.
- 0.1.15 renamed the desktop host's bridge (`window.myroomHostProperties`,
  event `myroom-host-properties`). The desktop app falls back to the old
  name, which the stale boot.js still had — but that buffers into
  `__weProperties` and fires `we-properties`, which the new app no longer
  heard. No insets, no see-through, no monitor key: "not a wallpaper".
- The check after 0.1.15 ran in a fresh headless profile, with nothing
  cached — the one place the bug can't show.

### Correct Solution
- The service worker keeps cache-first only for the build's hashed assets
  (`assets/name-HASH.ext`); everything that keeps its name goes
  network-first with the cache as the offline fallback. A new cache name
  (`myroom-shell-v3`) clears the stale copies when it activates.
- The app also hears the old bridge's buffer and event, so the first load
  after the update — still on the old service worker's boot.js — works.
- Verified in headless Edge with the old boot.js swapped in (pushed before
  and after the app booted: see-through, insets applied) and with boot.js
  changed on disk under the new service worker (the next load had it).

### Rule
Never cache-first a file whose name doesn't change when its content does.
When renaming anything a cached or older counterpart calls, keep both
names until every cache and every installed peer has moved on — and test
the upgrade path with the old copy actually in place, not a fresh profile.

## Full screen as tabs side by side wasn't "using the area" (2026-11-12)

### Problem
0.1.17 answered "full screen should fill the screen" by standing two of a
module's tabs side by side (wideSections: Tasks' Today | Later). The owner
didn't like it: two copies of the module's page, each with its own header
and tab row, read as two windows, not one place. He asked for the
module's contents merged into one coherent page, as the dashboard does
for the hub.

### Root Cause
The ask was read as a layout problem (more columns) instead of a
composition one. A section is a page made to stand alone; two of them
next to each other repeat their chrome and leave each half-empty, and
nothing on screen speaks for the module as a whole (its numbers, its
week, its folders).

### Correct Solution
Modules declare a `fullView` (docs/MODULE_CONTRACT.md → E3): a page that
composes their own section components (a `column` prop, no copies) and
their insight's parts, shown at the module's home full screen with
Overview first on the tab row. The columns machinery (wideSections,
sectionColumn, the side copies) went; the change-feed announcing stayed,
to keep the full view's parts in step.

### Rule
When the owner asks for a bigger surface to "use the area", design one
page for it — a primary area, its secondaries, the numbers — never the
existing pages repeated. And test with a companion whose data file sits
in its own folder: a `companion.json` next to the data file (the
scratchpad has one) makes the companion follow another room.

## Two surfaces in the same plane baked black (2026-11-16)

### Problem
The first render of the 3D loft had pitch-black floor either side of the
rug, though light plainly reached it.

### Root Cause
The floor the page draws and the unseen "shell" floor that bounces light
were both at z = 0. A shadow ray leaving one surface hit the other at
distance zero, so every point counted as in shadow. The rug, a
centimetre higher, was fine — which is what gave it away.

### Correct Solution
The shell's floor only covers what the drawn floor doesn't.

### Rule
Geometry that exists only for the bake must never share a plane with
geometry that is baked: leave a gap or cut it away.

## An idle drift kept the 3D room at full frame rate (2026-11-16)

### Problem
At rest the loft was meant to draw 30 frames a second; measured, it drew
60.

### Root Cause
"The camera moved this frame" both redrew the hotspots and renewed the
window in which every frame is drawn. The camera's slow idle drift moves
it a little every frame, so the window never closed. The first frame-rate
number came from the browser's own counter, which says nothing about how
often the scene draws.

### Correct Solution
Two thresholds: any movement repositions what rides on the room; only a
real move (faster than the drift) asks for full rate. `stats` on the
scene counts the frames it actually draws.

### Rule
Measure the thing itself: a throttle is verified by counting what it
throttles, not the loop around it. And one flag must not carry two
meanings with different thresholds.

Again 2026-11-16: `npm install three` dropped the two `@emnapi` entries
from the lock (see 2026-10-10). Fixed by taking the last good lock and
adding only the new packages' entries; `check:lock` passed.

## The new tab was a bare picture: a dock that hid itself where nothing could bring it back (2026-11-16)

### Problem
The owner: "either remove or fix clear mode for the browser extension".
In the new tab their room showed the desktop picture and nothing else.

### Root Cause
One room config serves every surface, and theirs was set for the
desktop wallpaper: clear, the dock on the top edge, auto-hide on.
Auto-hide brings the dock back when the pointer is pushed against the
screen's edge — but a tab's top edge is under the browser's toolbar, an
8px strip nobody can find. Every part worked as written; the feature
had only ever been looked at on the wallpaper.

### Correct Solution
The dock asks whether this page is a wallpaper layer (`useHosted`: the
desktop app has pushed its properties; an extension page never is) and
only then hides. Found by loading `dist-extension` in a real Chromium
against the owner's own companion, read-only — the first screenshot
showed it.

### Rule
A setting about the screen — its edges, what is behind the page, which
monitor — belongs to the surface that has the screen: ask before acting
on it anywhere else. And when someone says a surface is broken, load
that surface with their data before reading code; the code was right.

## The camera arrived, and never knew it (2026-11-16)

### Problem
On the leaning pads (Tasks, Ideas) the module's panel kept its
perspective transform for good: almost the identity, never removed.

### Root Cause
"Arrived" was `quaternion.equals(goal)`. The goal came from a face's
corners, rounded to a tenth of a millimetre in loft.json, so its axes
were not quite square and its quaternion not quite unit; three's slerp
normalises, and the two never matched bit for bit. On the wall the axes
are whole numbers, so it had worked there.

### Correct Solution
Square the face's axes once (`up = normal × right`), and end a journey
by copying the goal when the last step would reach it.

### Rule
An interpolation never lands exactly: decide arrival with a tolerance,
then set the value. Test a pose that is not aligned with the axes.

## The cork board's cards lost their ink (2026-11-16)

### Problem
Opened on the cork board, Goals' paper cards showed light text on light
paper.

### Root Cause
The face panel swapped `room-overlay-panel` for a class of its own, to
drop the grow-in animation. The paper rule that gives cards on a dark
board their dark ink is keyed on `.room-overlay-panel[data-paper]`.

### Correct Solution
Keep the base class; add the modifier and override the animation there.

### Rule
A variant adds a class, it doesn't replace the one styles already hang
from. Before removing a class, search the stylesheet for it.

## Every word on the 3D room was cut up — in the one browser it wasn't tested in (2026-11-16)

### Problem
The owner opened the 3D room and the widgets on its objects were
unreadable: letters sliced, words missing. It had been checked in
Chromium at several zoom levels and after minutes of motion, and was
perfect there.

### Root Cause
The owner uses Firefox. Gecko (WebRender, on the GPU) draws text in
pieces under any transform that has perspective in it — `matrix3d` with
a w term — whatever `will-change` or blending says. And it could not be
seen from a test: headless Firefox and the browser's own screenshot
(BiDi) re-render the page and come out clean. Only the window on the
screen is wrong.

### Correct Solution
In Gecko, place each face by the nearest affine transform (`matrix()`,
opposite edges averaged, the centre exact: `quadTransform` in
faces.ts); anywhere, use it when the quad is within half a pixel of a
parallelogram. Verified by capturing a visible Firefox window
(`PrintWindow`), with a pointer moving over it.

### Rule
Ask, or find out, which browser the owner looks at the thing in, and
look at it there — the real window, not a re-rendered screenshot. A
first fix that "worked" on one face proved nothing: change one variable
at a time and capture every face.

## Dark ink on a sheet the night had made dark (2026-11-16)

### Problem
The starter 3D room read fine by day and was blank at night: the
widgets were written in paper's dark ink on sheets the night light had
turned dark blue.

### Root Cause
The ink was chosen by what the face *is* (paper: dark ink; a screen:
light) — true in the Study Loft, whose sheets are lit to stay pale at
every hour. An uploaded model's surfaces and light are its own; nothing
says a face is pale.

### Correct Solution
Measure it. The check already draws the model from its camera at each
hour for its pictures; it reads how light each face's surface is in
each and records the hours it is dark (`RoomFace.dark`), and the page
writes in light there (`data-ink`).

### Rule
What holds for the thing you built doesn't hold for what someone
brings. Where their content decides whether yours can be read, measure
their content — and look at every state it has (here: all three hours),
not the one it loads in.

## White sheets on a white wall; one lamp for a whole wall (2026-11-16)

### Problem
The Seaside Studio's first preview had whitewashed walls: the calendar
and the habit sheet all but disappeared into them. And its night had a
single hanging lamp over the window: the sheets at either end of the
wall were too dark to read.

### Root Cause
The loft never raised either question — brick is dark, and its string of
lights runs the wall's whole length — so neither was written down as
something a room has to do. A room's faces are paper: they need a wall
that is not, and light where they hang.

### Correct Solution
Sea-blue walls (the white went to the boards below the sill), and small
lights along the bunting. Both are now said in docs/DEVELOPING.md → "A
new room".

### Rule
When a second instance is built from a first, list what the first got
for free. Look at every hour's preview before baking — twenty minutes
of bake is the wrong place to find out.
\n
## The registry cannot be run outside a browser (2026-11-16)

### Problem
The build needed each module's name, colour and icon to write the web
manifest's shortcuts and the module apps. Loading `src/modules/index.ts`
in Node (Vite's SSR loader) failed at once: `window is not defined`, in
`src/core/desktop/host.ts`, and behind it `changeFeed.ts` and
`hostProperties.ts`.

### Root Cause
A manifest imports its views, so importing the registry imports the
whole interface, and several files reach for `window` as they load.
Guarding them one by one would have made every future top-level
`window` a broken build.

### Correct Solution
`tools/pwa/registry.ts` reads the manifests' source with the TypeScript
parser — which manifests `src/modules/index.ts` registers, in order, and
seven plain fields from each — and never runs them. A test reads the
real modules, so a field the build cannot read fails `npm test` first.

### Rule
A tool outside the browser never imports a manifest: it reads one. Keep
a manifest's identity fields (`id`, `name`, `description`, `basePath`,
`accentColor`, `icon`, `supportsStandalone`) plain values.

## A manifest `id` is counted from the site's root (2026-11-16)

### Problem
Each module app was to have "its own `id`". Every other address in the
build is relative, so that one `dist/` runs wherever it is served from.

### Root Cause
A web manifest's `id` is resolved against the *origin* of `start_url`,
not against the manifest's own address like every other member. Written
as `tasks/` it means `https://host/tasks/` even when the app lives at
`https://host/myroom/tasks/`.

### Correct Solution
No `id`. Without one the identity is `start_url`, which is relative and
so always the module's own folder. Chromium reports
`id: http://localhost:5184/tasks/` for the Tasks app.

### Rule
In a build with a relative base, only write manifest members that
resolve against the manifest. Changing a module's `basePath` changes its
app's identity.

## The Node companion read a folder as a file (2026-11-16)

### Problem
`GET /icons` (any folder of the web build) killed the companion script:
`EISDIR`, and the process was gone. Found while adding folders that are
meant to be opened — the module apps' `tasks/`.

### Root Cause
`handleStatic` asked `existsSync`, which is true for a folder, then
`readFileSync`. The throw came before the request's promise existed, so
nothing caught it. The Rust server asked `is_file()` and was never
affected: the two had drifted on a line no test covered.

### Correct Solution
Both ask whether it is a file. A folder with a page of its own answers
with that page (and is sent to its address with the slash); any other
folder boots the app shell, like any address that is no file.
`companionStatic.test.ts` and the Rust `static_answer` test say so.

### Rule
"Exists" is not "is a file". Where the Node and Rust servers mirror each
other, a behaviour without a test on both sides is a place they differ.

## A development build spoke to Windows as the installed app (2026-11-16)

### Problem
The first notification a development build raised had no icon in its
header, and neither did any after it — still not once the path was put
right, nor with the registry entry deleted again.

### Root Cause
The build registered the installed app's notification identity
(`com.myroom.companion`) with its own icon, by the path a debug build
has for the web build: `…\src-tauri\..\..\dist\icons\icon-192.png`.
Windows reads no icon from a path it has to work out, and keeps what it
found for an identity — name and icon — for the rest of the session once
a notification has been shown under it. The notification database holds
nothing of it; a fresh identity with the plain path showed the icon at
once.

### Correct Solution
The icon is written by its canonical path (without the `\\?\` prefix).
A development build raises under an identity of its own
(`com.myroom.companion.dev`, "MyRoom (development)"), and takes the
`myroom:` link only while no installed copy holds it.

### Rule
What a development build tells Windows about itself must not be said in
the installed app's name: an identity, a login entry, a link scheme
outlive the process and are cached where no file shows it. Give the
development build its own, or have it register nothing.

## Adding one plugin moved Tauri itself (2026-11-16)

### Problem
`cargo add tauri-plugin-notification` (for its click events, new in 2.6)
rewrote a thousand lines of `Cargo.lock`: Tauri 2.11 → 2.12, wry 0.55 →
0.57, and a second `webview2-com` beside the one `wallpaper.rs` casts
WebView2's own objects with.

### Root Cause
The plugin's current release needs a newer Tauri than the lockfile had,
and cargo satisfies that silently. Nothing failed: the diff was the only
sign.

### Correct Solution
Reverted. Notifications are raised through the `windows` crate already
in the tree (two more features), with the click arriving as a `myroom:`
link — which also works from the notification centre and after a
restart, where an in-process click handler does not.

### Rule
After adding a dependency, read `git diff --stat Cargo.lock` before
anything else. A feature must not upgrade the runtime the wallpaper is
built on as a side effect; that is a change of its own, with its own
testing.

## A page does not hear its own `storage` event (2026-11-16)

### Problem
Switching a kind of reminder off in Settings left the plan as it was for
25 seconds, until the desktop app noticed and planned unseen.

### Root Cause
Saving the choice wrote a `localStorage` key so the page's planner would
plan again — but a `storage` event fires in every window of the origin
*except* the one that wrote. The page that made the change was the only
one not told.

### Correct Solution
Saving also bumps a counter in the page's own store, which its planner
follows; the key stays for the other windows.

### Rule
`storage` events are for siblings. Whatever in the same page must follow
a change needs a signal of its own — the change feed already keeps the
two apart (`data` for other windows, `written` for this one).

## "The seaside wallpaper doesn't work": a preset in the list before its files existed (2026-11-16)

### Problem
The owner chose Seaside Studio 3D and got nothing: no picture in the
editor, no room.

### Root Cause
The preset was added to `presets.ts` as soon as the model was built —
to look at the cabin — while the seaside's light was still baking and
its three still pictures had not been taken. The owner's own dev server
serves the same working tree: the list offered a room whose files were
not there yet. A 3D room without its light cannot start its scene, and
without its still pictures it has nothing to show in the meantime.

Found beside it: that bake had stored two atlases at the scale's
ceiling (12), because the hanging lamp's shade — lit from inside — was
the brightest thing in them by a factor of a hundred; everything else
was left a few shades above black.

### Correct Solution
Still pictures taken, light rebaked. The bake's scale is now capped at
32 times the atlas's median (`build.py`), so one lamp can't set it.

### Rule
A preset goes into the list last: after its model, its light at every
hour and its still pictures are in its folder, and it has been opened
in a browser. While someone else may be running the same tree, an entry
in a list is a promise that the thing is whole. And read the numbers a
bake prints — a scale at its limit is a result, not a detail.

## The strip Windows keeps is not the bar (2026-12-11)

### Problem
With the wallpaper margins at 0 the room stopped 24 px short of the top
of the owner's screen. Auto-detect and calibration had both been worked
on before; neither was the cause.

### Root Cause
The room was inset by the work area — what Windows has *reserved* for
bars. *Show desktop* raises the desktop in front of PowerToys' dock, so
the bar is gone from view while its 48 px stay reserved. The band was
only ever there with the desktop showing, which is when anyone looks.

Fixing it live turned up two more: the measurement changes at the very
moment the page is thawed, and what is said to a page parked at a
breakpoint is lost; and one app's 1 px line along the top counted as a
bar.

### Correct Solution
A strip counts while a window lies on it in front of the desktop
(`edges.rs`), four px deep or more; and a page is told everything again
at each thaw (`Gate::tell_again`).

### Rule
Measure what is seen, not what is reserved for it. And look in the state
the owner looks in — the desktop showing — not in the one the tools
happen to be running under. Anything pushed to a wallpaper page has to
survive the page being frozen at the time: push it again at the thaw.

## The dock shortcut couldn't be changed on the wallpaper (2026-12-11)

### Problem
Settings → App → Dock shortcut: press the button, press the keys, and
nothing was taken — on the wallpaper. In a window it worked, which is
where it had been tried.

### Root Cause
The recorder read `event.code`. The wallpaper's keys come through CDP
with no `code` at all, which `src/design/keyboard/keymap.ts` says in so
many words; every key read as no key.

### Correct Solution
`hotkeyFrom` reads `keyCode`, Windows' own code for the key: the CDP
events carry it (`windowsVirtualKeyCode`) and it is what `dock.rs`
registers the shortcut by. Reproduced and checked by sending Chromium
the very `Input.dispatchKeyEvent` the wallpaper sends.

### Rule
A page's keys on the wallpaper have `key`, `keyCode` and the modifiers,
never `code`. Try anything that listens for keys on the wallpaper, or
with keys sent the way it sends them — not only in a window.

## A shortcut Windows wouldn't give left Settings stuck on an error (2026-12-12)

### Problem
With the recorder working, Win+X was taken and kept — and Settings
showed "Unknown modifier "win" in shortcut "win+x"" every time it was
opened; Try again and Reload changed nothing. Ctrl+F had been taken
before it without a word, which would have made the dock steal every
app's Find.

### Root Cause
Three places with three ideas of a shortcut. The recorder took any key
with Ctrl, Alt or Win; the desktop app kept whatever it was sent, even
keys another app held (it only reported `taken`); and the row drew the
kept keys through the in-page combo parser (`KbdCombo` → `parseCombo`),
which throws on a modifier it doesn't know — and it knew `meta`, not
`win`. A kept value the row couldn't draw took Settings down with it.

### Correct Solution
One rule, in both places that decide (`hearHotkey`, `dock.rs` `parse`):
two of Ctrl, Alt and Shift plus a key, or F13–F24; never the Windows key
or F12 (RegisterHotKey's documentation reserves both). The recorder
refuses anything else as it is pressed, says why and keeps listening;
the app refuses keys another app holds and keeps the ones before, and a
kept shortcut that breaks the rule reads as the default. `parseCombo`
knows `win`. Checked in Chromium with keys sent as the wallpaper sends
them and `/api/dock` faked: a kept Win+X drew, refusals named the keys,
a taken combination kept the old one.

### Rule
What a page draws from a store must not be able to throw on any value
the store can hold — and when two sides decide what is valid, they keep
the same rule, named in each other's comments.

## The clear dock cut its tooltips off once extensions were installed (2026-12-23)

### Problem
With more than seven modules in the dock, hovering a control showed only a
sliver of its tooltip, cut at the bar's edge. A top or bottom dock was
also held to half the room's width, so it scrolled with space to spare.

### Root Cause
Past seven modules the whole bar was made to scroll (`overflow-x-auto`).
Setting one overflow axis makes the other clip too, and a tooltip is a
pseudo-element that hangs off its button, so it was clipped with the
rest. The comment above said not to scroll for exactly this reason. The
half width came from `left-1/2`: a shrink-to-fit box is sized against
the space from its left edge onward, before the translate centres it.

### Correct Solution
Only the module buttons scroll; the dashboard and the controls stay put
outside the scroller. A scrolling button's tip is carried by an element
over it, outside the bar (`data-tip-open`). The bar is `w-max` up to the
room's width. Checked with 16 modules on the top and left edges, fitting
and scrolling.

### Rule
Never put `overflow` on a box whose controls have a `data-tip`; scroll
an inner box and draw its tips outside. A box centred with `left-1/2`
needs a width of its own.

## An update replaced the pages but not the program (2026-12-24)

### Problem
Installing 0.2.3 silently over a running copy left the new `dist` beside
the old `myroom-desktop.exe`, with no error and exit code 0.

### Root Cause
The setup closes MyRoom and copies half a second later. On a busy PC
Windows still held the program's file. A silent NSIS setup passes over a
file it cannot write and carries on.

### Correct Solution
The installer waits until the file can be written, before it touches
anything. If it never can, a silent setup stops with everything as it was.
Checked with a small setup using the same macro: held then freed, never
freed, free, and not there yet.

### Rule
After an install, compare the program's hash or date with the build's:
the version and the pages can both look right over an old program. A test
that waits for a second program needs a minute on this PC, not seconds.
