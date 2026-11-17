# Calendar Module Spec

Built 2026-10-11 (the seventh module, MyRoom 0.1.9); long events, richer
repeats, Delete and the dashboard insight added 2026-11-10. This spec
describes what shipped.

## Purpose

The owner asked for "a countdown to a specific day that always shows on
my wallpaper" — and then for a calendar that holds that countdown along
with the other things a calendar is for. Calendar answers:

- How many days until the day I'm waiting for?
- What's coming up this week, this month?
- When is that birthday, that trip, that deadline?

It is **the days that matter, and the count down to them** — a personal
paper calendar, not a scheduling platform. Where the hours of a day
actually went stays with Schedule; Calendar holds the days themselves.

## Deliberate exclusions

No per-event reminders (one lead time serves every event — see
"Reminders"), no invitations or other people, no
external calendar sync or `.ics` import, no time zones (every date is
the reader's local calendar day), no editing one occurrence of a series
on its own (one can be deleted; changing one means changing the series).
Each would pull it toward calendar-platform gravity; the owner's need is
a handful of days kept in view.

## Core design

- **An event sits on local calendar days.** `date` is a local
  `'YYYY-MM-DD'` key, `endDate` makes it run over several days. All day
  by default; a timed event has a start (and optionally an end — on the
  last day, for a multi-day one). Date keys compare in calendar order,
  so the date logic is pure string-and-integer arithmetic that never
  meets daylight saving.
- **Long events are first-class.** An event over several days (a trip,
  a course, a sabbatical) is a start and an end — the editor says
  *Starts* and *Ends*, each a shared `DateField` with an optional
  `TimeField`, and says how long it lasts ("Lasts 5 weeks, 5 days",
  "3 months"; a timed one-day event "1 h 30 min"). Long means a day or
  more: a timed event shorter than 24 hours is not long even when it ends
  the next day — a night flight from 23:00 to 06:00 "Lasts 7 h" and never
  shows "Day 1 of 2" (`isLong`). Moving the start keeps the length.
  While one is under way it shows a bar of the share of its
  span gone by, in its own colour, over "Day 12 of 40 · 28 days left"
  ("last day", or "ends 5:00 PM", on its last): by days for an all-day
  event, by the clock — real elapsed time — for a timed one
  (`utils/progress.ts`). The bar is in the event's editor, in an
  *Under way* group at the top of Upcoming, on the open day's list beside
  the month, on the Countdowns tab (where its big figure is the days it
  has left), on the Calendar card and on the dashboard. The month grid
  draws it as one band titled in the week row it starts in (the month's
  first row also names up to two already running, on lines of its own
  that make the row taller), then as a thin stripe in its colour under
  the day numbers — so a trip and a course running all month leave every
  day its own lines, and a third band that would leave a day no line of
  its own is a stripe too.
- **Repeats are anchored, never chained** (`utils/occurrences.ts`, pure
  functions on date keys, so no clock change ever shifts one).
  *Daily*, every N days. *Weekly* on one weekday or several ("every Tue
  and Thu"), every N weeks — the weeks counted from the one holding the
  first date, always Monday to Sunday (ISO weeks, the iCalendar default)
  whatever the week-start setting, which only orders the toggles and the
  words: a display preference never moves a saved series, and "every 2
  weeks on Sat and Sun" is a weekend for everyone. *Monthly* on the
  first date's day (the month's last day when it is shorter: Jan 31 →
  Feb 28 → Mar 31, counted
  from the anchor so a 31st comes back after February), on the Nth
  weekday ("the 2nd Tuesday") or the last one ("the last Friday" — a 5th
  weekday isn't in every month, so it is offered as the last), every N
  months. *Yearly* on the same day, Feb 29 falling on Feb 28 in other
  years. The first date is always the first occurrence: its weekday stays
  ticked (moving the start ticks the new one too), "the last Friday" is
  only offered from a last Friday (moving off one turns it into "the Nth"),
  and the service refuses a weekly rule without the start's weekday, a
  "last" rule from a day that isn't one, and a series with every time
  deleted. A series ends never, on a day (the last an occurrence may start
  on) or after N times (deleted ones counted). The editor sums the rule
  up in one line — "Every Tue and Thu until Dec 18", "Every month on the
  last Friday, 10 times", "Every month on the 31st — the last day in
  shorter months". A long event can repeat too; each occurrence keeps its
  length. An occurrence search jumps straight to the right period (no
  walking from a 1990 birthday), so any range is cheap. Countdowns, the
  card and the dashboard all use the next real occurrence — a deleted
  one or a series past its end is never counted to.
- **Any event can be counted down to** (`countdown: true`). Days left
  are counted on calendar days (`daysBetween` on UTC midnights in
  `src/core/utils/dates.ts`): a clock change never makes a day go
  missing. A repeating countdown counts to its next time round; one
  under way says "Happening now"; a one-off that has passed says so
  ("Passed 3 days ago", counted from the series' last day not deleted)
  and offers to be archived — "Over" for a series that never happened.
- **The Calendar card is the countdown on the wallpaper.** It features
  one countdown big — "23 days", "Tomorrow", "Today!" — with its title
  and date, then the next few events. Which one: the nearest still
  ahead, or the one pinned on the Countdowns tab (a pinned one that has
  passed or was archived gives the card back to the nearest).
- **One line is enough to add an event.** The capture bar (and the
  hub's Quick add) reads a date and a time out of the line —
  "Dentist fri 3pm", "Mum's birthday Nov 3", "Flight 2026-12-20 7am",
  "Call the bank tomorrow" (`utils/quickAdd.ts`): weekdays are the next
  one (today included), a month and day rolls to next year once passed,
  the rest is the title. A run of days makes a long event —
  "Conference Dec 3 to Dec 5", "Ski week Dec 12 - Dec 19", "Holiday Dec
  20-27", "Trip Dec 20–Jan 3", "Trip 3-5 Dec", "Weekend away fri to sun"
  (to, until, through or a dash; a first day alone takes the last one's
  month, two bare numbers are no run of days): the end is the first such
  day on or after the start, so it rolls into the next year, and a run
  still under way is this year's, not next. One that names a day there isn't ("Nov 28 -
  Nov 31") is refused with the reason — never filed on today. With a day
  open on the month, a line without a date lands on that day. The
  field's placeholder stays short ("Add an event…", whole on a phone);
  the syntax is a hint under it while it has focus — replaced, once the
  line names a run of days, by the run it read ("Dec 20 – Jan 3, 2027 ·
  15 days") — and "✓ Added" confirms in the success colour. Everything
  else is in the full editor.
- **Delete is its own action; Archive is the gentler one.** Every event
  offers Delete directly — in its editor's toolbar and on every row
  (Upcoming, the open day) — never "archive first". A one-off asks once,
  in the page in the danger tone ('Delete "Plan the trip"? This can't be
  undone.' — never the browser's confirm box, which can't be clicked on
  the desktop wallpaper). A repeating event opens a small menu: *Delete
  this one* takes just that occurrence off at once (its first day goes
  into `skipDates`) with an Undo toast that puts it back; *Delete the
  whole series* asks once. "This one" is only ever a day the series still
  has — the row's occurrence, else the next, else the last one held — and
  the service refuses any other, so an Undo never brings back an older
  deletion; an archived series offers only the whole of it. A series with
  no other occurrence left is simply deleted. Archiving takes an event off the month, the agenda,
  the countdowns and the card without deleting it; Archived restores it
  or deletes it for good. Archiving or restoring offers an undo.

## Views

| View | Path | What it does |
| --- | --- | --- |
| Month | `''`, `month/:month`, `day/:date` | Month grid (weeks start on the setting), today marked, events as chips in their colours — a timed one led by a compact time ("3p", "9:30a"), an event over several days as one band across the days it covers, titled in the row it starts in (at most 2 a row; the month's first row also names up to 2 already running, on extra lines of its own), a 3px stripe in its colour under the day numbers in the rows after. All-day and multi-day events take lines first so a band keeps its line; 3 lines a day, else 2 and "+N more" (the whole row folds together; stripes and the first row's extra lines don't count); dots when narrow. Prev / next / Today. Picking a day lists its events beside the grid when the page is wide (sticky, scrolling itself), under it when narrow, with "Add on this day" — a long one under way with its bar, Delete on each. The month and the open day live in the address, so an editor comes back to exactly that page. |
| Upcoming | `upcoming` | Long events under way first, in an *Under way* group, each with its bar (fewest days left first); then the agenda grouped by day — Today, Tomorrow, then dates — for 8 weeks, "Look 8 weeks further" for more. Each occurrence once; Delete on every row. |
| Countdowns | `countdowns` | Every countdown, nearest first, days left as a big figure — a long one under way counts the days it has left, its bar and "Day 15 of 29" under its title; passed one-offs last with an Archive button; a pin per countdown for the card. |
| Archived | `archived` | Newest archived first: restore, or delete for good. |
| New event | `new` | The full editor (starts and ends, times, repeat, colour, countdown, notes). Opened with the day the month had open, or switched to a countdown from Countdowns. |
| Event | `event/:eventId` | The editor for one event, plus when it next happens and its countdown, and its bar while under way. Archive / Restore / Delete (for a series: the occurrence the row it was opened from showed — else the next — or the whole series). |

Both editors open under the shared `DetailToolbar` (back, Archive /
Restore / Delete, the `DraftNotice` in flow) and end in their own
action row — Cancel, then Create or Save — so a long form on a phone
needs no trip back to the top. Dates and times are the shared
`DateField` / `TimeField` in the calendar's accent, the month grid
starting on the week-start setting — an in-page popover, never the
browser's native picker (whose popup closed without picking on the
desktop wallpaper); typed text works too ("fri", "+2w", "9:30pm").
The repeat rule is a select, then *Every N*, the weekday toggles
(weekly, in the reader's week order, the start's own day held on) or which day of the month
(monthly), and *Stops* — never, on a day, after N times — as a segmented
control. "All day" and "Count down to this" are switches; the colour is
the shared swatches. What was typed is kept as
a draft (`calendar.new`, `calendar.event.<id>`): Cancel, the back link
and Escape all go back to the view that opened the editor and keep it;
the notice's Discard drops it. Enter in the title or Ctrl/⌘+S saves.
`N` focuses the capture bar.

Lists (Upcoming, Countdowns, Archived) use every module's flat row: a
bordered surface, the title, faint metadata on one line, small icon
actions at the right. Inside a panel (the month's open day) the rows
are plain.

### Full view

Full screen in the room (manifest `fullView`, `views/CalendarFullView.tsx`)
the home is an overview instead of the Month tab — the module's own
dashboard, every part live:

- **The month, large** — the capture bar over it, the grid filling the
  height (`MonthGrid fill`): the weeks share the box and a day shows as
  many lines as its share holds (3 at least, up to 7), bands and stripes
  as on the Month tab. Picking a day opens it beside the grid; the month
  and the day are the view's own state, not the address.
- **The day and what is coming up** — the picked day (today at first) as
  on the Month tab, except that today's long events under way are left to
  their own panel; then the two weeks after today, by day (a day's name
  picks it), the picked day left out.
- **The numbers** — this week's events and the next 31 days', over the
  bars of the month ahead (the insight's `MonthAhead`); **Under way**, each
  with its bar; **Countdowns**, plain rows with pin and archive, and a new one.

Each column scrolls on its own; under 80rem the two side columns fold
into one. Writes go through an announcing storage, so every part follows
the others in place. Mounted under the module's own frame (its outlet
context present), it leaves the capture bar to the frame.

## Data

`calendar.events` — `CalendarEvent` (BaseEntity plus):

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Required, trimmed. |
| `date` | `'YYYY-MM-DD'` | The (first) day; for a repeating event its first occurrence — always one of the rule's days. |
| `endDate` | `'YYYY-MM-DD'`? | Last day of a multi-day event; absent for one day. Not before `date`. |
| `allDay` | boolean | |
| `startTime` | `'HH:MM'`? | Exactly when not all day. |
| `endTime` | `'HH:MM'`? | Optional; on the last day. On a one-day event not before `startTime`. |
| `notes` | string | |
| `color` | hex | From `CALENDAR_COLORS` (berry, blue, teal, green, amber, brick, purple, walnut). |
| `repeat` | `'none' \| 'daily' \| 'weekly' \| 'monthly' \| 'yearly'` | An unknown rule (a hand-edited import) reads as none. |
| `repeatEvery` | number? | Every how many days, weeks, months or years, 2–99; absent = every one. |
| `repeatDays` | number[]? | Weekly: weekdays 0 (Sunday)–6, ascending. Absent = the first date's weekday, so `'weekly'` alone reads as it always did. |
| `repeatMonthly` | `'nth' \| 'last'`? | Monthly: the Nth or the last of `date`'s weekday. Absent = on `date`'s day of the month. |
| `repeatUntil` | `'YYYY-MM-DD'`? | The last day an occurrence may start on. Not with `repeatCount`. |
| `repeatCount` | number? | Times in all, the first and deleted ones included (1–999). |
| `skipDates` | `'YYYY-MM-DD'[]`? | First days of occurrences deleted one at a time. Absent until the first; then a list, `[]` once every one is undone. |
| `countdown` | boolean | Counted down to on Countdowns, offered to the card. |

The service validates every write as a whole (`eventProblem` says what
is wrong in words; the editors show it as you type) and tidies it: no
times on an all-day event, no `endDate` equal to `date`, and only the
repeat fields the rule uses — each left out where it says what the rule
means anyway (every 1, the first date's weekday, the date's day), so a
plain weekly event is stored exactly as before. Every new field is
optional; nothing was migrated. An older version (0.1.13) still opens
every record, but not every one rightly: it reads `'daily'` as no repeat
and refuses to save an edit to it ("Unknown repeat rule"), runs every
series forever (no `repeatUntil` / `repeatCount`), shows deleted
occurrences again and ignores the extra weekdays, every-N and monthly
rules. Its saves keep the new fields (it never names them), so nothing is
lost — but PCs that follow each other should update together. The
repeat fields move as one with the days and times in the follow merge
(`companion/coupled-fields.json`): `repeatDays`, `nth`/`last` and
`repeatUntil` are read against `date`, so a series is never one PC's
date with the other's rule. `skipDates` merges on its own, as a set.

## Reminders

What Calendar has to say to the hub's reminders (`reminders.ts`, the
manifest's `capabilities.reminders` — docs/MODULE_CONTRACT.md →
"Reminders"; who raises them and when: docs/COMPANION.md → "Reminders").
Two kinds, each with its own switch under Settings → Reminders:

- **The day's events, in the morning** (`day`): a line in the morning's
  one notification naming the events that *start* that day, in calendar
  order — all-day ones by name, timed ones with their time — the first
  three, then `+2 more`: `Mum's birthday · Dentist 3:00 PM`. A trip is
  named on its first day, not on every day it runs.
- **Before an event starts** (`start`): each timed event again, the
  user's lead time ahead of its start (15 minutes unless changed; one
  lead for every event). Its text is the clock time (`3:00 PM – 4:00 PM`),
  and a click opens the event. Every occurrence of a repeating event
  reminds; one deleted from the series does not.

Archived events say nothing.

## Settings

| Key | Values | |
| --- | --- | --- |
| `defaultView` | month · upcoming · countdowns | "Opens on". |
| `weekStartsOn` | monday (default) · sunday | First column of the month grid. |
| `cardShows` | nearest (default) · pinned | What the card counts down to. |
| `pinnedCountdown` | event id or `''` | Set by the pin on Countdowns (which also sets `cardShows`), so no row of its own in Settings. |

## Platform notes

- **On by default** (no `defaultEnabled: false`): an existing install
  shows Calendar in the hub after updating — hidden modules are only
  the ones the owner hid or default-off ones not yet opted into.
- Hub capabilities: search over titles and notes (a hit is dated by its
  next occurrence), `resolveItem`, Quick add (the one-line parser),
  `roomGlow` = the colour of today's first event, `roomCard` = the
  featured countdown (dormant while the room's live cards are off).
- Widget: the featured countdown; the long event under way with the
  fewest days left, with its bar (under the countdown when it is the same
  event); then the next 3 events within two weeks; an empty state
  inviting a first one. Home and the clear-mode cards draw this widget.
- Insight (manifest `insight`, "Calendar ahead", on simple mode's
  dashboard): how many events start this week and the countdown (or
  what's next — one today whose time is over left out) as two `StatTile`s, up to two long events under way with
  their bars, and the month ahead (today and 30 more) as a `BarChart` of
  what starts on each day, today picked out — a long event counts once,
  on its first day, so a month away doesn't fill the strip. Its
  `Stat` for the key-numbers row: "This week · 5 events", the countdown
  or the next event under it ("Nothing ahead" with neither). Both read through the service's
  `getInsight`. Room slot: `desk-calendar`
  — no bundled preset maps it (their calendars are Habits'), so it shows
  as a tile, dock button or card in clear mode, in the hub, and on a
  hotspot the owner draws in the room editor.
- Accent `--color-calendar` (berry, `#a3476f` light / `#d888ab` dark,
  drawn toward the glass ink in clear mode); its room overlay opens onto
  a desk calendar's white card under a berry binding.
- The MCP server (docs/AGENT_ACCESS.md) has `add_event` (with
  `end_date` and the repeat rules: `repeat_every`, `repeat_days`,
  `repeat_monthly`, `repeat_until`, `repeat_count`) and
  `upcoming_events` (each line says its rule and, while under way, its
  day and days left), and Calendar in `today_overview` and `search`.

## Possible later work

- Cross-module dates through the shared linking system: tasks' due
  dates and goals' target dates shown on the month (read-only, linked
  back), and "add to calendar" from them. Not built: a module never
  reads another's data directly.
- A week view with timed events laid out by hour.
- A reminder of an event's own (the day before a birthday, an hour
  before a flight), beyond the one lead time for all.
- `.ics` import/export.
- Editing one occurrence of a series on its own (moving just this
  week's book club), beyond deleting it.
