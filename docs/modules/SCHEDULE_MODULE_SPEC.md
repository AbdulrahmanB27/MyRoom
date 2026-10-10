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
- **Categories are few, colored buckets** (user-managed, archive keeps
  history). Sleep is a built-in category (`system: 'sleep'`) that can
  be recolored but never removed.
- **Sleep lives here now** (moved out of Habits 2026-07-19). Bed/wake
  times + optional quality are stored exactly, and auto-paint the sleep
  category into the day's empty cells by the majority-of-hour rule —
  on that date's literal clock, so an overnight range paints the
  morning head and the bedtime tail of the same column.
- **Ideal templates** exist per day type (weekday/weekend; which days
  are the weekend is a module setting — Sat–Sun or Fri–Sat).
- **Balance** is the payoff view: actual vs ideal hours per category
  over the last 7 days, plus coverage % and average sleep.

## Views

| View | Path | What it does |
| --- | --- | --- |
| Day | `''` + `day/:date` | Paint column, brush palette, fill helpers, sleep panel. Past days fully editable. |
| Week | `week` | 7×24 read-only grid; click a day to open it. Weeks start Monday. |
| Ideal | `ideal` | Paint the weekday and weekend templates side by side. |
| Balance | `balance` | Actual vs ideal bars per category, coverage, avg sleep. |
| Categories | `categories` | Rename, recolor, archive/restore, add. |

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

- **Off by default**: the manifest ships `defaultEnabled: false`; the
  hub hides the module until the user opts in from Settings (recorded
  in `AppSettings.shownModules`). Standalone `/schedule` and data are
  unaffected — visibility is presentation only.
- Hub capabilities: search over category names; `roomGlow` = today's
  dominant awake category color. No quick-add (nothing sensible to
  capture as one line).
- Widget: today's 24-cell strip, hours logged, sleep duration.
  Room slot: `wall-planner`.
