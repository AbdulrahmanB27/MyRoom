# Schedule Module Spec

Built 2026-07-19 (the sixth module). This spec describes what shipped.

## Purpose

Schedule answers:

- Where did my hours actually go?
- How do I want a day to look?
- How far apart are those two?

It is a **time log with an ideal to measure against — not a calendar.**
It never answers: What event is at 3 PM? What should remind me? What did
someone invite me to?

## Deliberate exclusions

No events, no reminders, no notifications, no drag-to-reschedule tasks,
no external calendar import. The module is a mirror, not a boss. Adding
any of these would pull it into calendar-platform gravity — the reason
the idea was deferred through V1.

## Core design

- **A day is 24 hour cells** painted with a category or left empty.
  Empty is a first-class state ("an honest gap beats a guessed fill") —
  no completeness nagging, ever.
- **Entry must cost under a minute.** Paint by dragging; "Copy
  yesterday" and "Fill from ideal" land on empty cells only, so a
  normal day is one fill plus a few corrections. Explicit paint always
  wins over any auto-fill.
- **Painting works for every hand** (`components/HourPaintColumn.tsx`).
  A mouse paints from the press, and a drag fills every hour it crosses
  however fast it moves (pointer events skip rows). A finger scrolls the
  page as usual: a tap paints one hour, a press held still for a moment
  (200 ms, under 8 px of drift) starts a stroke and the page holds still
  for it. The keyboard gets one Tab stop per column: ↑/↓ (Home/End)
  move, Shift extends a range, Enter or Space paints it with the current
  brush, Escape lets go. A whole stroke is one write.
- **The grid is quiet.** Empty hours are plain wells (a day still to
  come draws nothing), a run of one category is one block rounded at its
  ends — named in its first hour on the Day and Ideal columns — and the
  current hour is a small tick in the module's colour by its label.
- **Categories are few, colored buckets** (user-managed, archive keeps
  history; delete empties it). Sleep is a built-in category
  (`system: 'sleep'`) that can be recolored but never removed.
- **Sleep lives here now** (moved out of Habits 2026-07-19). Bed/wake
  times + optional quality are stored exactly, and auto-paint the sleep
  category into the day's empty cells by the majority-of-hour rule —
  on that date's literal clock, so an overnight range paints the
  morning head and the bedtime tail of the same column. Bed and Wake
  are the shared `TimeField` (2026-11-10): picked from its list or typed
  ("11pm", "2330", "7") and saved as each is chosen — native time inputs'
  spinners don't answer on the desktop wallpaper.
- **Ideal templates** exist per day type (weekday/weekend; which days
  are the weekend is a module setting — Sat–Sun or Fri–Sat).
- **Balance** is the payoff view: actual vs ideal hours per category
  over the last 7 days, plus coverage % and average sleep.

## Views

| View | Path | What it does |
| --- | --- | --- |
| Day | `''` + `day/:date` | Paint column, brush palette, then one panel with the fill helpers and sleep. On a phone the palette comes first and sticks to the top while the hours scroll under it. Past days fully editable. |
| Week | `week` | 7×24 read-only grid; click a day to open it. Weeks start Monday. All seven days fit a phone (narrow cells, a letter and a date per day). |
| Ideal | `ideal` | Paint the weekday and weekend templates side by side, full width. |
| Balance | `balance` | The last 7 days: actual vs ideal bars per category, coverage, avg sleep. With no ideal painted yet, just the hours and a line pointing to Ideal. |
| Categories | `categories` | Add, rename, recolor (the shared swatches; Sleep's own colour shows as chosen), archive with an undo, restore, delete. |
| Full view | `''` at full screen | The room's overlay full screen and wide (manifest `fullView`): it stands in for Day under an Overview tab. The day to paint (today unless picked) with its brush, its hours sharing the panel's height, and the fill helpers; the week it falls in beside it — a day's header shows that day, the arrows move it a week — with that week's awake hours by category under it; a rail with sleep (7-night average, the shown day's night to log, the last seven as a chart) and the last 7 days against the ideal (a bar per category, the ideal as a tick). |

**Deleting a category** (2026-11-10) is a trash icon on its row, beside
Archive or Restore — never archive first. It asks once, in the danger
colour, saying what it empties: "Delete “Gym”? Its 14 hours on 9 days
and 4 hours in your ideal days go back to empty — Archive keeps them in
its colour. This can't be undone." Every hour it holds, on logged days
and in both ideal templates, goes back to an honest gap; then the
category goes. Sleep has no Delete. Paint left by a category deleted on
another device draws as nothing rather than guessing.

## Data

- `schedule.categories` — { name, color, system?: 'sleep' }
- `schedule.days` — { date, slots: (categoryId | null)[24], sleepStart?,
  sleepEnd?, sleepQuality? }
- `schedule.templates` — { dayType: 'weekday' | 'weekend', slots }

Seeded on first use: Sleep (system), Deep work, Leisure — under fixed
ids (`seed-sleep`, `seed-deep-work`, `seed-leisure`), and each ideal
template uses its day type as its id. Every surface (room preview,
widget, open view; wallpaper and window) seeds on its own first load,
so fixed ids are what make concurrent seeding write one set instead of
one per surface.

A one-time core boot migration (`src/core/storage/migrations.ts`)
copied sleep fields from `habits.day-logs` into `schedule.days` and
painted the hours; old day-log records keep dormant sleep fields. A
second one (2026-10-08) folds the copies that racing seeds left before
the ids were fixed: one Sleep, and one Deep work / Leisure per set
still carrying the seed's name and color, with painted hours repointed
to the kept copy.

## Platform notes

- **On by default** (the owner's call, 2026-11-16; it shipped off, with
  `defaultEnabled: false`, while it was young). An existing install
  that never chose shows it after updating; one that switched it off in
  Settings stays off — hiding always lands in `AppSettings.hiddenModules`,
  whatever the default. Standalone `/schedule` and data are unaffected
  either way: visibility is presentation only.
- Hub capabilities: search over category names; `roomGlow` = today's
  dominant awake category color. No quick-add (nothing sensible to
  capture as one line).
- Widget: today's 24-cell strip, hours logged, sleep duration.
  Room slot: `wall-planner`.
- Dashboard insight (manifest `insight`, "Schedule this week", two
  columns wide): this week's awake hours (Monday to today, Sleep left
  out) as one bar split by category in each one's own colour, most
  first, with a legend; and the last seven nights' sleep as bars with
  their average, last night (today's log) picked out. A night counts
  once its bed and wake times are logged — painted Sleep cells alone
  don't make one. Its `Stat` is "Sleep, 7-day average" with the change
  against the seven nights before and how many of the seven were logged.
  Both come from `service.getInsight()`, unit-tested.
