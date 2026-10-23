# Calendar Module Spec

Built 2026-10-11 (the seventh module, MyRoom 0.1.9). This spec describes
what shipped.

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

No reminders or notifications, no invitations or other people, no
external calendar sync or `.ics` import, no time zones (every date is
the reader's local calendar day), no daily or custom-interval repeats.
Each would pull it toward calendar-platform gravity; the owner's need is
a handful of days kept in view.

## Core design

- **An event sits on local calendar days.** `date` is a local
  `'YYYY-MM-DD'` key, `endDate` makes it run over several days. All day
  by default; a timed event has a start (and optionally an end — on the
  last day, for a multi-day one). Date keys compare in calendar order,
  so the date logic is pure string-and-integer arithmetic that never
  meets daylight saving.
- **Repeats are anchored, never chained.** weekly = every 7 days from
  the first; monthly = the anchor's day each month, the month's last day
  when it is shorter (Jan 31 → Feb 28 → Mar 31 — counted from the
  anchor, so a 31st comes back after February); yearly = the same day
  each year, Feb 29 falling on Feb 28 in other years. An occurrence
  search jumps straight to the right neighbourhood (no walking from a
  1990 birthday), so any range is cheap.
- **Any event can be counted down to** (`countdown: true`). Days left
  are counted on calendar days (`daysBetween` on UTC midnights in
  `src/core/utils/dates.ts`): a clock change never makes a day go
  missing. A repeating countdown counts to its next time round; one
  under way says "Happening now"; a one-off that has passed says so
  ("Passed 3 days ago") and offers to be archived.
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
  the rest is the title. With a day open on the month, a line without a
  date lands on that day. The field's placeholder stays short ("Add an
  event…", whole on a phone); the syntax is a hint under it while it has
  focus, and "✓ Added" confirms in the success colour. Everything else
  is in the full editor.
- **Archive, then delete.** Archiving takes an event off the month, the
  agenda, the countdowns and the card; Archived restores it or deletes
  it for good (asked in the page, in the danger tone — never the
  browser's own confirm box, which can't be clicked on the desktop
  wallpaper). Archiving or restoring from a list offers an undo.

## Views

| View | Path | What it does |
| --- | --- | --- |
| Month | `''`, `month/:month`, `day/:date` | Month grid (weeks start on the setting), today marked, events as chips in their colours — a timed one led by a compact time ("3p", "9:30a"), an event over several days as one band across the days it covers in each week row, titled where it starts in that row. All-day and multi-day events take lines first so a band keeps its line; 3 lines a day, else 2 and "+N more" (the whole row folds together); dots when narrow. Prev / next / Today. Picking a day lists its events beside the grid when the page is wide (sticky, scrolling itself), under it when narrow, with "Add on this day". The month and the open day live in the address, so an editor comes back to exactly that page. |
| Upcoming | `upcoming` | Agenda grouped by day — Today, Tomorrow, then dates — for 8 weeks, "Look 8 weeks further" for more. A trip under way is listed under Today; each occurrence once. |
| Countdowns | `countdowns` | Every countdown, nearest first, days left as a big figure; passed one-offs last with an Archive button; a pin per countdown for the card. |
| Archived | `archived` | Newest archived first: restore, or delete for good. |
| New event | `new` | The full editor (days, times, repeat, colour, countdown, notes). Opened with the day the month had open, or switched to a countdown from Countdowns. |
| Event | `event/:eventId` | The editor for one event, plus when it next happens and its countdown. Archive / Restore / Delete. |

Both editors open under the shared `DetailToolbar` (back, Archive /
Restore / Delete, the `DraftNotice` in flow) and end in their own
action row — Cancel, then Create or Save — so a long form on a phone
needs no trip back to the top. "All day" and "Count down to this" are
switches; the colour is the shared swatches. What was typed is kept as
a draft (`calendar.new`, `calendar.event.<id>`): Cancel, the back link
and Escape all go back to the view that opened the editor and keep it;
the notice's Discard drops it. Enter in the title or Ctrl/⌘+S saves.
`N` focuses the capture bar.

Lists (Upcoming, Countdowns, Archived) use every module's flat row: a
bordered surface, the title, faint metadata on one line, small icon
actions at the right. Inside a panel (the month's open day) the rows
are plain.

## Data

`calendar.events` — `CalendarEvent` (BaseEntity plus):

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Required, trimmed. |
| `date` | `'YYYY-MM-DD'` | The (first) day; for a repeating event its first occurrence. |
| `endDate` | `'YYYY-MM-DD'`? | Last day of a multi-day event; absent for one day. Not before `date`. |
| `allDay` | boolean | |
| `startTime` | `'HH:MM'`? | Exactly when not all day. |
| `endTime` | `'HH:MM'`? | Optional; on the last day. On a one-day event not before `startTime`. |
| `notes` | string | |
| `color` | hex | From `CALENDAR_COLORS` (berry, blue, teal, green, amber, brick, purple, walnut). |
| `repeat` | `'none' \| 'weekly' \| 'monthly' \| 'yearly'` | An unknown rule (a hand-edited import) reads as none. |
| `countdown` | boolean | Counted down to on Countdowns, offered to the card. |

The service validates every write as a whole (`eventProblem` says what
is wrong in words; the editors show it as you type) and tidies it: no
times on an all-day event, no `endDate` equal to `date`.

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
- Widget: the featured countdown and the next 3 events within two
  weeks; an empty state inviting a first one. Room slot: `desk-calendar`
  — no bundled preset maps it (their calendars are Habits'), so it shows
  as a tile, dock button or card in clear mode, in the hub, and on a
  hotspot the owner draws in the room editor.
- Accent `--color-calendar` (berry, `#a3476f` light / `#d888ab` dark,
  drawn toward the glass ink in clear mode); its room overlay opens onto
  a desk calendar's white card under a berry binding.
- The MCP server (docs/AGENT_ACCESS.md) has `add_event` and
  `upcoming_events`, and Calendar in `today_overview` and `search`.

## Possible later work

- Cross-module dates through the shared linking system: tasks' due
  dates and goals' target dates shown on the month (read-only, linked
  back), and "add to calendar" from them. Not built: a module never
  reads another's data directly.
- A week view with timed events laid out by hour.
- Reminders, once MyRoom has notifications at all.
- `.ics` import/export.
- More repeat rules (daily, every N weeks, the last Friday of a month).
