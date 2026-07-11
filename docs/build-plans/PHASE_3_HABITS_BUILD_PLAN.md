# PHASE_3_HABITS_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 3: Habits and Day Tracker Module**.

Phase 3 begins only after:

- Phase 1 foundation work is stable
- the Ideas module has validated the platform pattern in Phase 2

The goal of this phase is to fully build the **Habits and Day Tracker** module as the second reference implementation.

This module must prove that the platform can support:

- repeated daily logging
- binary-first interaction design
- calendar and trend views
- per-day notes and lightweight journaling
- sleep tracking
- filtering and summary metrics
- standalone usability
- hub integration

---

# Phase 3 Goal

Build the Habits and Day Tracker module into a fully usable V1 product that validates:

- fast daily entry
- clear monthly and daily history
- low-friction habit completion
- day color tracking
- sleep logging
- daily note capture
- useful filtered review
- room and dashboard preview behavior
- standalone and hub compatibility

At the end of this phase, the Habits module should be strong enough to act as the implementation pattern for other structured data modules.

---

# Phase 3 Scope

Included:

- habit entity model
- habit entry model
- day log model
- binary-first logging flow
- daily overview
- calendar/month view
- habits list management
- trends/summary view
- notes view or note access
- sleep input
- day color input
- filters
- summary metrics
- widget
- room object integration
- standalone shell integration
- hub shell integration
- export/import support
- empty states
- verification and cleanup

Not included:

- wearable integration
- automatic sleep imports
- advanced statistical analysis
- AI analysis
- reminders engine
- full journaling module
- advanced correlation engine
- social accountability features

---

# Required Outputs

At the end of Phase 3, the repo should contain:

- a fully implemented Habits module
- stable module manifest
- typed habit, entry, and day log schemas
- repository and service layer
- complete module views
- working widget
- working room entry object
- verified standalone-local behavior
- verified hub-local-dev behavior
- export/import support
- clear reusable pattern examples for future metric-based modules

---

# Primary Product Rules

These rules must remain true throughout the build.

## Rule 1
Daily logging must stay fast.

## Rule 2
Binary check-off is the default interaction for habits.

## Rule 3
Depth should exist in review and notes, not in heavy daily entry friction.

## Rule 4
The module must remain useful even with no hub features.

## Rule 5
The module should produce rich output from lightweight input.

## Rule 6
Calendar clarity matters more than decorative complexity.

---

# Core Data Model

The Habits module consists of three main entities.

## Habit

Core fields:
- `id`
- `userId`
- `name`
- `category`
- `frequency`
- `active`
- `color`
- `createdAt`
- `updatedAt`
- `archived`
- `archivedAt`

V1 interaction default:
- binary completion tracking

Optional later:
- target count
- target duration
- target amount

## HabitEntry

Represents one habit result for one date.

Core fields:
- `id`
- `userId`
- `habitId`
- `date`
- `value`
- `createdAt`
- `updatedAt`

For V1:
- `value` is primarily boolean

Optional later:
- numeric value
- note
- source
- confidence flag

## DayLog

Represents the overall state of a day.

Core fields:
- `id`
- `userId`
- `date`
- `dayColor`
- `sleepStart`
- `sleepEnd`
- `sleepQuality`
- `note`
- `createdAt`
- `updatedAt`

Optional later:
- mood score
- energy score
- productivity score

---

# V1 Behavior Decisions

These decisions should remain fixed during this phase.

## Habit interaction
Default is binary:
- done
- not done

## Day color
Support:
- green
- red
- neutral or unset

## Sleep
Support manual input:
- bedtime
- wake time
- optional quality

## Notes
Support one daily note field in V1.

This may later expand into a deeper journaling experience, but V1 should stay lightweight.

---

# Build Order

Follow this order unless a blocker forces a small adjustment.

## Step 1: Finalize module types and schema

Implement:

- habit entity type
- habit create and update input types
- habit entry entity type
- day log entity type
- filter types
- summary metric types
- validation schemas

Recommended files:
- `src/modules/habits/types/`
- `src/modules/habits/schema/`

This step is complete when the data model is stable and compiles cleanly.

---

## Step 2: Implement repository and service layer

Build the repository and business logic.

Repository responsibilities:
- list habits
- get habit by id
- create habit
- update habit
- archive habit
- restore habit if supported
- list entries by date or range
- upsert habit entry
- get day log
- update day log
- search habits if relevant
- export habits module data
- import habits module data

Service responsibilities:
- prepare daily view models
- compute completion summaries
- compute calendar data
- normalize logging actions
- derive sleep duration if applicable
- prepare trend summaries
- handle filters

The service must use the shared storage interface only.

This step is complete when the module can manage data without UI attached.

---

## Step 3: Build module manifest and settings

Finalize the Habits module manifest with:

- identity metadata
- standalone route
- hub route
- widget metadata
- capabilities
- accent color
- icon mapping
- room slot metadata

Also add settings definition such as:
- preferred default view
- whether to show archived habits
- date display preferences
- note visibility preferences if needed

This step is complete when the registry can load Habits from manifest data only.

---

## Step 4: Build core reusable module components

Create reusable UI pieces such as:

- HabitCard
- HabitRow
- HabitToggle
- HabitForm
- HabitFilters
- DayColorPicker
- SleepInput
- DayLogEditor
- HabitCalendarCell
- TrendsSummaryCard
- HabitsEmptyState

These should use shared design components wherever possible.

This step is complete when the main views can be assembled cleanly without ad hoc UI.

---

## Step 5: Build Today view

This is one of the core V1 views.

The Today view should show:

- today's habits
- quick binary logging controls
- today's day color
- sleep entry
- daily note
- summary of completion progress
- maybe yesterday or recent context if useful

This should be the fastest place for daily use.

This step is complete when daily interaction can be completed quickly and reliably.

---

## Step 6: Build Calendar view

Create the monthly or calendar overview.

The Calendar view should support:

- viewing a month at a glance
- visual day color history
- habit completion indications
- selecting a day to inspect details
- optionally toggling between overall view and focused views

This should reflect the reference style you liked:
- strong visual pattern recognition
- clear monthly overview
- informative but not overloaded

This step is complete when users can understand their month at a glance.

---

## Step 7: Build Habits management view

Create the view for managing the habit list itself.

Required:
- list active habits
- create new habit
- edit habit
- archive habit
- group by category if useful
- show active/inactive state

This view is about managing what gets tracked, not daily entry.

This step is complete when habit definitions are easy to maintain.

---

## Step 8: Build Trends and summary view

Create a trends or summary view focused on output.

Required V1 summaries:
- daily completion percentage
- weekly completion percentage
- monthly completion percentage
- streak or simple streak-like summaries
- green day rate
- red day rate
- average sleep duration if enough data exists

Keep this view useful but not overbuilt.

This step is complete when the module gives useful review value, not just raw tracking.

---

## Step 9: Build Notes access and day details

Support viewing and editing day-specific details.

Required:
- open a specific day
- read or edit its note
- read or edit day color
- read or edit sleep data
- inspect habit outcomes for that day

This can exist as:
- a dedicated Notes view
- a day detail panel
- or a hybrid pattern

This step is complete when daily context can be reviewed later.

---

## Step 10: Build filters and focused views

Implement filtering so users can focus on specific slices of data.

Required filters:
- one habit only
- one category only
- date range
- day color
- sleep-focused view
- notes-focused view if useful

You specifically want to be able to focus on things like:
- sleep only
- green/red day history
- habits only

That behavior must be preserved.

This step is complete when users can isolate the data they care about.

---

## Step 11: Build widget and room object behavior

Implement:

### HabitsWidget
Should preview:
- today completion rate
- current day color
- sleep summary or quick sleep status
- click to open the module

### HabitsRoomObject
Should represent the tracker object in the room, such as:
- wall calendar
- tracker board
- desk planner
- similar physical anchor

Should support:
- hover affordance
- open Habits module
- optional quick daily log entry action
- visible live state if practical

This step is complete when the module feels alive in both room and simple hub shells.

---

## Step 12: Integrate standalone shell behavior

Ensure the standalone Habits module behaves like a real product.

Required:
- standalone home route
- module header
- internal module navigation
- module settings entry
- export/import entry
- no dependency on hub UI

Recommended default standalone home:
- Today on mobile
- Today or Calendar on desktop depending on final UX
- Today is preferred for V1

This step is complete when Habits can be used fully without the hub present.

---

## Step 13: Integrate hub behavior

Ensure Habits mounts cleanly in hub mode.

Required:
- room entry
- simple mode navigation entry
- dashboard compatibility
- optional global search registration if appropriate
- capability declaration for future reports

This step is complete when the hub enhances Habits without owning its logic.

---

## Step 14: Add export and import support

The module should support portable user data.

Required:
- export Habits module data
- import Habits module data
- validate schemas
- reject invalid files gracefully
- avoid destructive imports by accident

Because this module has multiple entities, import/export must keep them structurally consistent.

This step is complete when user tracking history can move safely.

---

## Step 15: Add empty states and first-run UX

Create useful empty states for:

- no habits yet
- no data this month
- no notes yet
- no sleep data yet
- no filtered results

Tone should be clear and encouraging, not noisy.

Suggested core message:
"Track only what matters. Keep daily input light."

This step is complete when the module feels intentional before it has much data.

---

## Step 16: Verification and reference-quality cleanup

Before marking Phase 3 complete, verify:

- standalone-local works
- hub-local-dev works
- routes are stable
- no console errors on core flows
- daily logging works
- habit management works
- day color works
- sleep entry works
- note entry works
- filters work
- calendar view works
- trend view works
- widget works
- room object works
- export/import works

Also verify:
- module does not bypass shared storage interface
- module does not hardcode shell assumptions
- module uses shared design system patterns
- manifest drives shell registration correctly

This step is complete when Habits is strong enough to serve as the pattern for future structured tracker modules.

---

# Suggested File Targets

Use the agreed module structure.

Recommended Habits files:

- `src/modules/habits/manifest/index.ts`
- `src/modules/habits/types/index.ts`
- `src/modules/habits/schema/habit.schema.ts`
- `src/modules/habits/schema/habitEntry.schema.ts`
- `src/modules/habits/schema/dayLog.schema.ts`
- `src/modules/habits/services/habits.service.ts`
- `src/modules/habits/storage/habits.repository.ts`
- `src/modules/habits/hooks/useHabits.ts`
- `src/modules/habits/hooks/useHabitTrends.ts`
- `src/modules/habits/components/HabitCard.tsx`
- `src/modules/habits/components/HabitToggle.tsx`
- `src/modules/habits/components/HabitForm.tsx`
- `src/modules/habits/components/HabitFilters.tsx`
- `src/modules/habits/components/DayColorPicker.tsx`
- `src/modules/habits/components/SleepInput.tsx`
- `src/modules/habits/components/DayLogEditor.tsx`
- `src/modules/habits/components/HabitCalendarCell.tsx`
- `src/modules/habits/components/TrendsSummaryCard.tsx`
- `src/modules/habits/views/HabitsTodayView.tsx`
- `src/modules/habits/views/HabitsCalendarView.tsx`
- `src/modules/habits/views/HabitsManageView.tsx`
- `src/modules/habits/views/HabitsTrendsView.tsx`
- `src/modules/habits/views/HabitDayDetailView.tsx`
- `src/modules/habits/widgets/HabitsWidget.tsx`
- `src/modules/habits/widgets/HabitsRoomObject.tsx`
- `src/modules/habits/settings/habits.settings.ts`

---

# UX Standards for Habits

The module should feel:

- fast
- calm
- visually clear
- pattern-oriented
- low-friction
- useful over time
- consistent with the platform

The most important UX principle:
**Keep input light and output rich.**

---

# Verification Checklist

Use this before marking Phase 3 complete.

## Data and schema
- [ ] Habit type exists
- [ ] HabitEntry type exists
- [ ] DayLog type exists
- [ ] Validation schemas exist
- [ ] Repository works
- [ ] Service layer works
- [ ] Storage interface is used correctly

## Core functionality
- [ ] Can create habit
- [ ] Can edit habit
- [ ] Can archive habit
- [ ] Can log habit completion
- [ ] Can log day color
- [ ] Can log sleep
- [ ] Can add daily note
- [ ] Can view month history
- [ ] Can filter views
- [ ] Can view trend summaries

## Shell behavior
- [ ] Standalone shell works
- [ ] Hub simple mode works
- [ ] Hub room mode works
- [ ] Widget opens correct route
- [ ] Room object opens correct route

## UX quality
- [ ] Empty states exist
- [ ] No major console errors
- [ ] No shell-specific visual drift
- [ ] Shared components are used
- [ ] Daily entry stays quick

## Portability
- [ ] Export works
- [ ] Import works
- [ ] Invalid import handled safely

---

# Agent Execution Rules for Phase 3

## Rule 1
Do not let the module become a heavy data-entry tool.

## Rule 2
Do not replace binary defaults with complex numeric systems in V1.

## Rule 3
Do not overbuild analytics before the core tracking loop is strong.

## Rule 4
Do not make the calendar view visually dense at the expense of readability.

## Rule 5
If a trend view needs a shared chart or summary component, add it to the shared layer if it belongs there.

## Rule 6
If a needed structure is missing in the platform, fix the platform first and then continue module work.

---

# Recommended Milestones Within Phase 3

## Milestone A
Schema, repository, and service complete

## Milestone B
Today view and daily logging complete

## Milestone C
Calendar and habit management complete

## Milestone D
Trends, notes, and filters complete

## Milestone E
Widget, room object, and shell integration complete

## Milestone F
Export/import and verification complete

---

# What Comes Next After Phase 3

After Habits is complete, continue with:

- Tasks
- Goals
- Quotes

Each module should follow the same discipline:
- same runtime rules
- same storage abstraction
- same design system usage
- same manifest-driven integration
- same verification standards

---

# Final Standard

Phase 3 is successful only if the Habits module could reasonably be shipped as a standalone app and also mounted in the hub without architectural exceptions.

If the module still depends on hub-specific behavior to feel complete, Phase 3 is not complete.
