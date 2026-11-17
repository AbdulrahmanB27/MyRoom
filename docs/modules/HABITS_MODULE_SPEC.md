# HABITS_MODULE_SPEC.md

> **2026-07-19:** Sleep tracking moved out of Habits into the Schedule
> module (bed/wake/quality now live on schedule days and auto-paint the
> hour grid — see docs/modules/SCHEDULE_MODULE_SPEC.md). Every sleep
> mention below is the original planning spec, kept for history; the
> shipped Habits module tracks habits, day color, and notes only.

## Purpose

The Habits module is a **binary-first daily tracking system** designed to be fast enough for everyday use while still producing rich visual history and useful review data.

It combines four related needs into one coherent module:

- daily habit tracking
- overall day quality tracking
- sleep tracking
- short daily notes and optional deeper reflection

This module is intentionally optimized for **low-friction input** and **high-value output**.

The user should be able to record the essentials in under a minute on most days.

---

## Product Role

The Habits module is one of the core V1 modules and one of the reference implementations for the platform.

It should prove that a module can:

- run in standalone local mode
- run inside the connected hub
- expose a useful room object and dashboard widget
- use shared storage contracts
- remain fast on mobile
- provide richer insights without requiring heavy manual data entry

---

## Core Design Principles

### 1. Binary first
Default habit input should be simple yes or no.

Examples:
- prayed on time: yes or no
- read: yes or no
- studied: yes or no
- exercised: yes or no

This keeps the daily workflow sustainable.

### 2. Optional depth
The module should support additional context when wanted, but should never require it for ordinary daily use.

Examples:
- daily note
- short reflection
- sleep quality note
- what went well
- what went wrong

### 3. Strong visual history
The module should be especially good at showing patterns over time.

That includes:
- calendar views
- streaks
- completion history
- filtered timelines
- trend summaries

### 4. Practical over performative
This is not meant to be a gamified toy.
It should feel useful, clear, and calm.

---

## V1 Scope

### Included in V1

- create habits
- binary habit check-in by day
- daily habits view
- monthly calendar-style history
- day color tracking: green, red, neutral
- sleep logging
- short daily note
- filter by specific habit or tracking dimension
- summary stats
- habit archive support
- widget and room object preview
- standalone local mode
- connected hub mode
- export/import support

### Not required for V1

- advanced habit scoring
- count-based or duration-based habits
- correlation engine
- wearable integrations
- automated sleep import
- a reminder per habit, at its own hour (one evening nudge names what
  is still open — `src/modules/habits/reminders.ts`,
  docs/MODULE_CONTRACT.md → "Reminders")
- mood wheel or detailed emotional analytics
- social or accountability features

These can come later.

---

## Module Identity

### Suggested metadata

- id: `habits`
- name: `Habits`
- version: `1.0.0`
- category: `core`
- supportsStandalone: `true`
- supportsHub: `true`
- accentColor: `green`

### Module theme role

This module should feel:
- disciplined
- calm
- clear
- consistent
- slightly reflective

---

## Runtime Expectations

### Standalone Local Mode

The module must work fully without a backend.

Capabilities:
- local data storage
- local search and filters
- local calendar history
- local charts and summaries
- export/import
- local settings

### Connected Hub Mode

The same module should also work inside the hub.

Additional capabilities:
- cloud sync
- inclusion in weekly summaries later
- visibility in dashboard widgets
- room object integration
- optional cross-links to goals later

The core workflow should remain the same in both modes.

---

## Data Model

This spec follows the shared data model, but defines how the Habits module uses it.

### Entity: Habit

Required fields:
- id
- userId
- name
- category
- frequency
- active
- color
- createdAt
- updatedAt
- archived

Recommended V1 interpretation:
- `frequency` should default to daily
- `active` controls whether it appears in current tracking views
- `archived` hides it from active tracking but preserves history;
  deleting (2026-11-10) removes the habit and its check-ins for good
- `orderIndex` (optional, as built 2026-10-11) is its place in the
  person's own order (see Habits View)

Optional later:
- icon
- targetType
- notes
- scheduleRules

### Entity: HabitEntry

Required fields:
- id
- userId
- habitId
- date
- value
- createdAt
- updatedAt

V1 rules:
- `value` is boolean
- one entry per habit per date
- if no entry exists, habit is unlogged for that day

### Entity: DayLog

Required fields:
- id
- userId
- date
- dayColor
- sleepStart
- sleepEnd
- sleepQuality
- note
- createdAt
- updatedAt

V1 rules:
- `dayColor` values: `green`, `red`, `neutral`, `unset`
- `sleepQuality` should remain optional and lightweight
- `note` is short-form daily context, not full journaling

Optional later:
- moodScore
- energyScore
- tags
- long reflection

---

## Primary User Jobs

The module must solve these jobs well:

1. quickly mark today’s habits
2. quickly mark whether the day was good or bad
3. record sleep without a complicated flow
4. write a short note if needed
5. review patterns across days, weeks, and months
6. filter to see only one dimension, like sleep or one specific habit

---

## Information Architecture

### Primary views

The module should support these top-level views in V1:

- Today
- Calendar
- Habits
- Trends
- Notes

This should remain consistent in standalone mode and hub mode.

---

## View Specs

### 1. Today View

Purpose:
- fast daily logging
- first stop for most use

Contents:
- today’s date
- checklist of active habits
- day color selector
- sleep entry summary
- daily note input
- quick stats for today

Key actions:
- check or uncheck habit
- mark green/red/neutral day
- enter or edit sleep
- add short note
- navigate to past day detail

V1 requirements:
- all core daily logging should be possible from this screen
- should remain usable in under a minute

> **As built (2026-10-22):** one header heads the day — the date, "2 of
> 5 done" and a progress bar in the Habits accent, as Tasks' Today has —
> and a past day's page (from the calendar or Notes) is the same editor
> under a back link, with the Calendar tab lit. Each habit is the shared
> list row with its check at the left, like a task's: a ring in the
> habit's colour, filled when done; a done habit's name goes quiet
> rather than struck out. The checklist's drag grip sits at the right
> edge, so the checks line up with Tasks'. Green and red days are drawn in the success
> and danger colours everywhere (how a day went is a status, not a
> module's identity).

### 2. Calendar View

Purpose:
- overview and pattern recognition

Contents:
- monthly grid
- daily cells with visual markers
- selected dimension overlay

Display modes may include:
- overall habit completion
- a specific selected habit
- day color only
- sleep indicator
- note indicator

Key actions:
- change month
- filter displayed dimension
- tap a day to open day detail

V1 requirements:
- must be visually clear
- should work well on desktop and mobile
- must support filtering, not just raw display

> **As built (2026-10-22):** the month is drawn like the Calendar
> module's: the day's number at the top left, today in a filled circle
> in the Habits accent, the day colour as a tint, completion as a thin
> bar along the bottom and a note mark at the top right. Days still to
> come are quieter and can't be opened.

### 3. Habits View

Purpose:
- manage the list of habits
- organize and edit tracking setup

Contents:
- all active habits
- archived habits section
- habit categories
- create/edit forms

Key actions:
- add habit
- edit habit
- archive habit
- restore habit
- delete habit
- reorder habits if supported

> **As built (2026-10-11):** habits are dragged into the person's own
> order — by the grip on each row of the Habits list, and on the day
> checklist (Today and any past day), where the grip (at the row's right
> end) stays quiet until the row is pointed at. It is one order (`Habit.orderIndex`) that every
> list follows: the checklist, the Habits list, the calendar's month
> grid and Trends. Habits never dragged follow, oldest first, so a new
> one lands last. The checklist leaves paused habits out, and they keep
> their places; archived habits keep theirs too, so one restored comes
> back where it was.
>
> **As built (2026-10-22):** the add form is one row from `sm` up (name,
> category, the shared colour swatches, Add habit); on a phone the name
> and its button (the icon there) share the first row, the category and
> the colours each take one below. Each habit is the shared list row —
> grip, colour dot, name with its category beside it, then Edit, Pause
> and Archive at the right; archiving offers an Undo.
>
> **As built (2026-11-10):** a trash icon ends every row, archived ones
> too, so a habit is never archived just to be deleted. It asks once,
> in the danger colour, saying what goes: "Delete “Journal”? Its 64
> check-ins go with it — Archive keeps them. This can't be undone." The
> habit and every check-in of it are deleted (an unsaved rename too);
> the days themselves — their colour and note — belong to no habit and
> stay, and Trends and the calendar simply stop counting it.

V1 requirements:
- habit setup should be simple
- categories should stay lightweight

### 4. Trends View

Purpose:
- show summary analytics without heavy complexity

Contents:
- current streaks
- completion rate by habit
- weekly completion summary
- monthly completion summary
- green/red day counts
- average sleep duration

Key actions:
- filter by date range
- inspect one habit in more detail

V1 requirements:
- useful summaries
- no overbuilt analytics engine

> **As built (2026-10-22):** six numbers on top (today, 7 and 30 days,
> the perfect streak, green and red days), then one month panel headed
> by its month and the switcher, holding the month's ring and bars, the
> day-by-day grid (habit names pinned at the left; on a narrow screen it
> scrolls today into view and fades where more days wait) and the
> per-habit list.

> **Dashboard insight (2026-11-10):** the manifest's `insight`
> ("Habits, last twelve weeks", two columns wide) is a compact Trends for
> the simple-mode dashboard: a heatmap of habits done each day over the
> last twelve weeks (a cell is full when every habit was done; weeks
> follow the week-start setting), this week's ring ("8 of 12", "67%
> ticked" — every active habit on every day from the week's first day to
> today), and each habit's current streak beside its best. A current
> streak stays alive through yesterday until today is over, as on
> Trends. Its `Stat` is "Habits today: 4 of 6" ("2 to go", "All done")
> with the last twelve days as its trend. Only habits tracked now
> (active, not archived) count. All of it comes from
> `service.getInsight()`, unit-tested with `streaksOf` and
> `weekStartOf`.

### 5. Notes View

Purpose:
- review daily notes and reflections

Contents:
- timeline of notes by date
- note search or note filtering later
- markers for day color and sleep context

Key actions:
- open a day log
- edit note
- filter notes by date range

V1 requirements:
- note history should not disappear into calendar only
- notes remain lightweight and readable

---

### Full view

Full screen in the room (manifest `fullView`, `views/HabitsFullView.tsx`)
the home is an overview instead of the Today tab — the module's own
dashboard, every part live:

- **Today**, leading at the left as on its tab (the shared `DayEditor`):
  the checklist ticked in place, how the day went, its note.
- **The numbers** in one row: this week's ring, the last 7 and 30 days'
  rates, the perfect streak, the green (and red) days of the last 30.
- **Day by day** — the heatmap of habits done each day, as many weeks as
  its panel holds, up to a year.
- **Streaks** — each habit's streak beside its best, with a bar of how
  often it was done in the last 30 days.
- **Notes** — the noted days, newest first (plain `NotedDayRow`s); one opens its day.

Today and the panels scroll on their own. Writes go through an announcing
storage and the insight reads again on the data revision, so a habit
ticked in Today fills its square, its ring and its streak beside it at
once. With no habits yet the overview is Today alone.

---

## Day Detail View

When a user opens a specific date, the module should show a day detail page or drawer.

Contents:
- date
- all habit entries for that day
- day color
- sleep entry
- short note
- basic completion summary

This should be accessible from:
- Today view
- Calendar view
- Notes view

---

## Input Model

### Habit logging

Default input should be the fastest possible interaction:
- tap once to mark done
- tap again to unmark

Avoid complex forms for ordinary habit completion.

### Day color logging

Should be visually simple and immediate.

Allowed V1 states:
- green
- red
- neutral
- unset

### Sleep logging

Recommended V1 flow:
- bedtime
- wake time
- optional quality

Derived display:
- hours slept

### Daily note

Keep it short and low-friction.

Recommended V1 constraint:
- quick note area
- not a full journal editor

---

## Filters

Filtering is a major value of this module.

V1 should support filtering by:
- specific habit
- habit category
- date range
- day color
- sleep-focused view
- notes-only view where relevant

Examples:
- show only sleep pattern
- show only green/red day history
- show only one habit across the month
- show only archived habit history later

---

## Summary Metrics for V1

Keep these practical and understandable.

Recommended metrics:
- current streak per habit
- best streak per habit
- weekly completion percentage
- monthly completion percentage
- number of green days in selected range
- number of red days in selected range
- average sleep duration in selected range
- days with notes in selected range

Avoid pseudo-scientific metrics in V1.

---

## Widget Spec

### Habits widget

Purpose:
- quick glance into current daily state

Suggested content:
- today’s completion count or percentage
- current day color
- last sleep summary
- quick action to open Today view

Suggested quick action:
- `Log Today`

Widget click behavior:
- open Habits Today view

> **As built (2026-10-22):** the count, the day's colour ("Green day")
> and every habit as a small pill — tinted in its colour with a check
> when done, outlined when not — so what's left is named at a glance.
> Sleep lives in the Schedule module, so no sleep summary here.

This widget should work in:
- room mode
- simple dashboard mode

---

## Room Object Spec

### Suggested room object
- wall tracker board
- calendar board
- daily planning board

Behavior:
- shows a small live preview of today’s habit progress
- may visually reflect green/red day state
- clicking opens the Habits module

V1 room expectations:
- fixed room position
- hover affordance
- readable at a glance
- no movement required to access

---

## Standalone Module Shell

When used independently, the module should open to:

### Default standalone home
- Today view on mobile
- Today or Calendar view on desktop

Standalone shell should include:
- module title
- quick add/edit habits access
- search/filter entry where relevant
- export/import actions
- module settings

The standalone version must feel complete, not like a stripped down tab.

---

## Hub Integration Expectations

In hub mode, this module must:
- mount cleanly inside simple mode
- open from the room object
- use shared storage adapters
- follow shared global shell patterns
- support shared dashboard previews

The hub may add:
- synced data
- dashboard summaries
- future weekly review inclusion
- future goal links

But the hub must not redefine how daily logging works.

### Reminders

One kind, **Habits still open, in the evening** (`open`,
`src/modules/habits/reminders.ts` — docs/MODULE_CONTRACT.md →
"Reminders"): a notification of Habits' own at the evening's hour, only
while today's habits are not all ticked — `2 of 5 habits still open
today`, the last one by name (`One habit left today: Read`). About today
alone: tomorrow's habits are all open until tomorrow.

---

## Cross-Module Links

Not required for V1, but the module should be compatible with later cross-links.

Most likely future relationship:
- habit supports goal

Examples:
- habit: workout → goal: improve health
- habit: study daily → goal: pass course

This should use the shared Link model, not direct module dependency.

---

## Search Behavior

### Standalone
Search is module-scoped only.

### Hub
Later, module results may be included in global search.

Recommended searchable fields in V1:
- habit name
- habit category
- daily notes

Sleep values and day colors do not need heavy text search in V1.

---

## Export / Import Requirements

The module should support exporting:
- habits
- habit entries
- day logs
- module settings if relevant

Import should:
- validate schema
- handle missing optional fields gracefully
- avoid duplicate destructive behavior without confirmation

---

## Settings

Recommended V1 module settings:
- week start day
- default landing view
- whether archived habits appear in management list
- whether sleep is shown prominently in Today view
- whether notes are expanded or collapsed by default

These settings should be local in standalone mode and sync-capable in hub mode.

---

## UX Guardrails

### Must do
- keep daily logging fast
- keep views readable
- make pattern review easy
- support mobile well
- make filters useful and simple

### Must avoid
- making every habit entry a form
- overcomplicated statistics in V1
- making journaling mandatory
- hiding daily state behind too many clicks
- turning it into a generic wellness app

---

## Suggested Internal File Structure

```text
src/modules/habits/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    habit.schema.ts
    day-log.schema.ts
  services/
    habits.service.ts
  storage/
    habits.repository.ts
  hooks/
    useHabits.ts
    useHabitEntries.ts
    useDayLogs.ts
  components/
    HabitChecklist.tsx
    HabitCard.tsx
    DayColorSelector.tsx
    SleepEntryCard.tsx
    DailyNoteCard.tsx
    CalendarHeatmap.tsx
    HabitFilters.tsx
    TrendsSummary.tsx
  views/
    HabitsTodayView.tsx
    HabitsCalendarView.tsx
    HabitsManageView.tsx
    HabitsTrendsView.tsx
    HabitsNotesView.tsx
    HabitDayDetailView.tsx
  widgets/
    HabitsWidget.tsx
    HabitsRoomObject.tsx
  settings/
    habits.settings.ts
  tests/
    habits.service.test.ts
```

---

## Implementation Order

### Phase 1
Scaffold module structure:
- manifest
- types
- schema
- placeholder views
- widget placeholder

### Phase 2
Implement core data logic:
- create/edit/archive habits
- create and update habit entries
- create and update day logs

### Phase 3
Implement Today view:
- binary check-ins
- day color
- sleep entry
- daily note

### Phase 4
Implement Calendar and Habits management views

### Phase 5
Implement Trends and Notes views

### Phase 6
Integrate room object and simple dashboard widget

### Phase 7
Test in both runtime modes:
- standalone-local
- hub-local-dev

---

## Verification Checklist

A task touching this module is not complete until all relevant checks pass.

### Functional
- habits can be created and edited
- today’s habits can be checked quickly
- day color can be logged
- sleep can be entered and displayed
- daily note can be saved
- calendar view reflects stored data
- filters work correctly
- archive behavior preserves history

### Runtime
- module works in standalone-local mode
- module mounts correctly in hub-local-dev mode
- storage is accessed through shared interfaces only

### UX
- today flow is fast on mobile
- no unnecessary steps for binary habits
- calendar state is readable
- trends remain simple and clear

### Quality
- no direct dependency on other modules
- no direct storage access from views
- shared components used where possible
- naming stays consistent with project docs

---

## Future Enhancements

Possible later improvements:
- count and duration habit types
- recurring custom schedules
- weekly review summary integration
- goal linking
- mood and energy dimensions
- richer note history
- a reminder per habit, at its own hour
- sleep insights
- automatic reports

These should not compromise the speed-first V1 experience.

---

## Final Standard

The Habits module should feel like:
- a fast daily tracker
- a clear visual history tool
- a calm review surface
- a strong standalone utility
- a natural part of the hub

It should not feel like a bloated wellness suite or a chore to maintain.
