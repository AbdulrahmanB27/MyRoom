# Goals Module Spec

## Status
Draft reference module spec for V1.

## Purpose

The Goals module exists to make long-term outcomes visible and actionable.

Its job is to let the user:

- define an end goal clearly
- describe why the goal matters
- break the goal into milestones or roadmap steps
- track progress without turning the module into a full project manager
- surface either the final goal or the next milestone in the UI
- keep important goals visible inside both the hub and standalone mode
- connect goals to other modules later, especially tasks, habits, quotes, and ideas

This module should feel motivational at a glance and structured when opened.

## Product Role

The Goals module serves these roles:

1. It is a real standalone product for long-term planning.
2. It gives the hub a strong motivational layer through the goals poster concept.
3. It acts as the bridge between intention and execution across the broader system.

The goals system should stay focused on outcomes and milestones. It should not absorb all task logic or become a calendar planner.

## V1 Goals

V1 must include:

- create and edit goals
- define a title and vision statement
- optional target date
- optional priority
- milestone or roadmap list
- manual milestone completion
- active, completed, and archived goal states
- choose whether widget shows final goal or next milestone
- export and import
- widget support in room and simple dashboard modes
- standalone-local compatibility
- hub compatibility

V1 does not need to include:

- dependency graphs between milestones
- automated progress scoring beyond the steps' own percentage (shipped 2026-10-09: progress is the share of steps done, sub-steps included)
- review history timeline
- collaboration
- AI-generated roadmaps
- deep calendar integration
- complex scoring systems

## User Problems This Module Solves

- I want to keep major goals visible instead of buried.
- I want a clear statement of what I am aiming toward.
- I want to break a goal into milestones without turning it into a full project plan.
- I want my next meaningful step visible.
- I want the room and dashboard to remind me what matters most.
- I want to connect habits and tasks to larger outcomes later.

## Design Principles

### 1. Vision first
The end goal should be easy to define and easy to revisit.

### 2. Milestones second
Roadmaps should support the goal, not overpower it.

### 3. Motivation plus structure
The module should feel inspiring without becoming vague.

### 4. Clarity over complexity
Progress should be understandable at a glance.

### 5. Same behavior across shells
Core goal actions must stay consistent in:

- standalone mode
- hub simple mode
- room mode entry

## Runtime Support

### Supported runtime modes
- `standalone-local`
- `hub-local-dev`
- `hub-connected`

### Runtime expectations
In all supported modes, the module must preserve the same core workflows:

- create goal
- edit goal
- add and reorder milestones
- complete milestones
- archive and complete goals
- delete goals (directly — never archive first)
- switch widget display mode
- browse active and archived goals

Hub mode may enhance the module with:

- room widget and wall poster object
- global quick add integration
- cross-module links later
- shared dashboard summaries
- inclusion in weekly review features later

Standalone mode must still feel complete without those additions.

## Manifest Definition

Suggested manifest values:

```ts
export const goalsManifest = {
  id: "goals",
  name: "Goals",
  version: "1.0.0",
  description: "Define long-term goals and track milestone roadmaps.",
  icon: "target",
  accentColor: "purple",
  category: "core",
  supportsStandalone: true,
  supportsHub: true,
  routes: {
    standaloneHome: "/goals/active",
    hubHome: "/hub/goals/active"
  },
  widget: {
    enabled: true,
    defaultRoomSlot: "goals-poster",
    defaultSize: "md"
  },
  capabilities: {
    quickAdd: true,
    search: true,
    exportImport: true,
    crossLinks: true,
    reports: true
  }
}
```

## Primary Entity

### `Goal`

Use the base entity rules from `docs/DATA_MODEL.md`.

Required fields:

- `id`
- `userId`
- `title`
- `vision`
- `status`
- `targetDate`
- `priority`
- `displayMode`
- `createdAt`
- `updatedAt`
- `archived`

Optional (as built, 2026-10-11): `orderIndex` — the goal's place in the
person's own order (see Active).

### Suggested V1 status values
- `active`
- `completed`
- `archived`

### Suggested V1 display modes
- `final-goal`
- `next-milestone`

### Field intent

#### `title`
Short name of the goal.

#### `vision`
Longer statement describing the outcome and why it matters.

#### `targetDate`
Optional target date for the goal.

#### `priority`
Optional importance indicator.
Suggested scale:
- `1`
- `2`
- `3`
- `4`
- `5`

> **As built (2026-10-22):** the picker says each step in words —
> 1 · Front of mind, 2 · High, 3 · Normal (a new goal's), 4 · Low,
> 5 · Someday.

#### `displayMode`
Controls whether the widget and room object emphasize:
- the final goal
- the next milestone

> **As built:** stored as `widgetMode` (`final-goal` | `next-milestone`).
> The goal page asks "Home card shows": *The next step* or *The goal
> itself* (the vision, or the title when there is none).

## Supporting Entity

### `Milestone`

Shipped as nested steps (2026-10-09): any step can be broken into
sub-steps, and those into theirs, until the goal is broken down
completely. Progress shows as a percentage: each step weighs the same as
its siblings, and a step with sub-steps is as far along as they are on
average — so breaking one step down never makes the others count for less.
Ticking a step with sub-steps ticks them all (or reopens them all when
they are all done); the last sub-step ticked finishes its parent. The
"next" step is the first unfinished one with nothing left to break down.

Required fields:

- `id`
- `goalId`
- `parentId` (optional — the step this one breaks down)
- `title`
- `description`
- `orderIndex`
- `completed`
- `completedAt`
- `createdAt`
- `updatedAt`

### Milestone behavior

Milestones should be:
- manually ordered
- easy to add
- easy to edit
- easy to mark complete
- easy to reorder

> **As built (2026-10-11):** in the goal's editor each step has a grip:
> drag it (or focus it and use the arrow keys) among its siblings — a
> step carries its sub-steps with it and never changes level. The
> up/down buttons are gone. A drop renumbers the siblings 0, 1, 2…,
> writing only the steps whose place changed, one roadmap change at a
> time. Roadmaps (check-off only) shows no grips.
>
> **As built (2026-10-22):** steps are plain list rows, not boxes — a
> soft well under the pointer, nesting shown by a guide line from under
> the step's chevron, its sub-steps' checkboxes lined up under the step's
> own (on a phone they had sat left of it). A title wraps in full (never clipped) and the controls centre on its
> first line. Where a pointer can hover, the row's actions (break down,
> rename, delete) appear as icons only when the row is pointed at or
> focused, so a long roadmap reads as a list; in a narrow window they drop
> under the title. On a touch screen, where nothing hovers, each row
> carries one full-strength "⋯" instead, which opens the three actions in
> words under its title (three icons on every row had put a line of
> chrome under each step on a phone); an open sub-step field there has
> its own close button. The checkbox, chevron and actions all have 40px
> touch targets, and on a phone the Add buttons are a plain "+" so the
> field keeps the width. A step's percentage keeps the row's right edge.
> Deleting a step confirms in the danger colour. The roadmap's one-line
> how-to shows only while it has no steps.

V1 should not require milestone dependencies or scheduling logic.

## Core Views

### 1. Active
Purpose:
Primary home view showing all active goals.

> **As built (2026-10-22):** the tab is just "Active", like the other
> one-word tabs. A goal is a flat list row like every module's (a hairline
> border that darkens under the pointer; no shadow until it is dragged):
> its title on up to two lines, the vision on two, the progress bar, and
> one quiet line (next step, "by <target date>") only when there is
> something to say; a goal with no steps says "No steps yet — open it to
> plan the first one". The round check on a row completes the goal: it
> leaves the list with a "Completed “…” · Undo" toast.
>
> **As built (2026-11-10):** beside the check, a trash icon deletes the
> goal outright (Completed rows have it too) — the owner didn't want to
> archive a goal to get rid of it. It asks once, in the danger colour,
> naming the goal and saying how many steps go with it ("Its 3 steps go
> with it. This can't be undone."); Archived asks the same question.

> **As built (2026-10-11):** the cards are dragged into the person's own
> order (`Goal.orderIndex`) by the grip at their left; Roadmaps,
> Completed, Archived and search follow the same order. Goals never
> dragged follow by priority, then oldest first — the order before
> there was one — so a new goal lands last. Completed and archived goals
> keep their places and return to them. Priority no longer sorts a
> dragged list; it still picks the featured goal (widget and wall
> poster): the highest priority, and among equals the first in your
> order.

Should support:
- list or card view of active goals
- goal title
- short vision preview
- milestone progress summary
- quick open to detail
- search and filter

### 2. Goal Detail
Purpose:
Full goal editing and roadmap management.

Should include:
- goal title
- vision statement
- target date
- priority
- display mode toggle
- milestones list
- milestone completion controls
- archive and complete actions

> **As built (2026-10-22):** one header row like every detail page
> (back to Goals; Mark completed or Reactivate; Archive or Restore; the
> draft notice; Save — the secondary actions are icons only on a phone).
> The poster at the top *is* the editor: the title in the display face,
> centred and growing with its text; the vision as a borderless centred
> italic field; progress and the next step; then a compact row of Target
> date, Priority and "Home card shows". Nothing is shown twice, and edits
> wait for Save (Ctrl+S, or Enter in the title) as a draft kept if you
> leave. Then the roadmap and linked items. Archiving goes back to the
> list with an "Archived “…” · Undo" toast.
>
> **As built (2026-11-10):** Delete is a trash icon at the end of the
> toolbar, after Archive or Restore: the same one question as the list
> rows, then back to the list with "Deleted “…”" (an unsaved edit of the
> goal goes with it). The target date is the shared `DateField` — typed
> ("next fri", "Nov 12", "+3w") or picked from its in-page month grid,
> and emptied (or Clear in the grid) for no date — it works over the
> desktop wallpaper too, where a native date popup can't.

### 3. Roadmaps
Purpose:
A module-level view focused on milestones across goals.

Should support:
- grouped milestones by goal
- completion state
- next milestone emphasis
- easier roadmap review

> **As built (2026-10-22):** each active goal's roadmap in a panel, its
> title (up to two lines) linking to the goal; a goal with no steps yet
> shows "Add the first step →", which opens it.

### 4. Completed Goals
Purpose:
View goals that have been completed.

Should support:
- review of completed goals
- milestone completion summary
- optional completion date display

> **As built (2026-10-22):** a completed goal's card shows a full bar and
> "Completed <date>". Reactivating it moves it back to Active with an
> Undo that restores the original completion date.

### 5. Archived Goals
Purpose:
Hide inactive goals without deleting them.

Should support:
- restore later
- browse history

> **As built (2026-10-22):** Restore shows an Undo toast; deleting for
> good asks first, in the danger colour, and takes the goal's steps
> with it.

### 6. Full view (the room, full screen)
Purpose:
The whole wall at once when the room's overlay goes full screen and wide
(manifest `fullView`, docs/MODULE_CONTRACT.md → "Full view"); it stands
in for Active there, under an Overview tab.

> **As built (2026-11-12):** the key numbers along the top (active goals,
> steps to go, steps this month, reached); the active goals as a board of
> tiles in your order — each with its progress, target date and next
> three steps to tick off in place (a tick leaves the tile with an Undo),
> dragged into order by its grip, completed or deleted as on its card;
> beside it the steps done each week (12 weeks), the dated goals by date
> ("in 9 weeks", overdue in the danger colour) and the goals reached
> lately. The board and the rail scroll on their own.

## Main Workflows

### Quick add goal
Fast path should capture:
- title
- optional short vision

Then save directly into active goals.

### Deep goal creation
Full form should allow:
- title
- vision
- target date
- priority
- initial milestones
- display mode

### Add milestone
User adds roadmap steps from within goal detail.

### Complete milestone
Mark milestone complete manually.

### Complete goal
Allowed when the user decides the goal is achieved.

### Archive goal
Used to remove goals from active view without deleting them.

### Delete goal
From a row, the goal's page or Archived, asked once: the goal and its
steps are gone for good. Archive stays the gentler, separate action.

## Search and Filters

V1 search should support:
- title
- vision
- milestone titles

V1 filters should support:
- status
- priority
- has target date
- display mode

## Widget Behavior

The Goals widget should be one of the strongest motivational elements in the product.

### In room mode
The module is represented by a goals poster, wall frame, or pinned roadmap board.

The widget should show either:
- final goal title and short vision
- next milestone and progress state

The room object should be readable at a glance and feel like a persistent reminder.

### In simple mode dashboard
The widget should show:
- active goal title
- current display text
- milestone progress summary
- quick open

> **Insight (2026-11-10):** the manifest's `insight` ("Goals in motion",
> one column) gives the dashboard each active goal's progress bar in
> your order (the first four, then "and N more") and the steps finished
> each of the last eight weeks as bars — a month's name under the week
> it begins in, this week picked out, every week's count in its tip.
> Its `Stat` is "Steps this month", with last month's count under it and
> twelve weeks as its trend. Both come from `service.getInsight()`
> (unit-tested): a step counts on the local day it was ticked, only
> steps with nothing under them count (a step that finished because its
> sub-steps did isn't counted twice), and steps on reached or archived
> goals still count — work done is done. A deleted goal's steps go with it.

### Widget actions
- open goals module
- quick add goal
- toggle displayed emphasis later if desired

## Room Object Behavior

Suggested room object: `goals-poster`

Behavior:
- hover shows subtle affordance
- click opens Goals module
- quick add action optional on hover or adjacent control
- text on the poster should reflect current display mode

The room object should feel like a real reminder, not just a decorative icon.

## Standalone Behavior

When opened standalone, the Goals module should feel like a focused long-term planning app.

### Standalone home
`/goals/active`

### Standalone requirements
- active goals view
- goal detail editing
- roadmap management
- module-level search
- settings
- export/import

Standalone mode must not depend on the room, shared dashboard, or cross-module links.

## Hub Behavior

When opened in the hub, the Goals module should integrate with:

- room object and poster widget
- simple mode dashboard
- global quick add later
- shared search later
- cross-module links later

Hub mode should not change the meaning of goal data. It should only enhance visibility and connectivity.

## Cross-Module Link Opportunities

Not required in V1, but should be planned for.

Likely future links:
- goal -> task
- goal -> habit
- goal -> quote
- goal -> idea

Examples:
- a goal linked to habits that support it
- a goal linked to tasks that advance it
- a goal linked to a quote that reinforces it

## Suggested Internal Navigation

- Active
- Roadmaps
- Completed
- Archived

## Suggested Folder Structure

```text
src/modules/goals/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    goal.schema.ts
    milestone.schema.ts
  services/
    goal.service.ts
  storage/
    goal.repository.ts
  hooks/
    useGoals.ts
    useGoalSearch.ts
  components/
    GoalCard.tsx
    GoalEditor.tsx
    MilestoneList.tsx
    GoalFilters.tsx
  views/
    GoalsActiveView.tsx
    GoalDetailView.tsx
    GoalsRoadmapsView.tsx
    GoalsCompletedView.tsx
    GoalsArchivedView.tsx
  widgets/
    GoalsWidget.tsx
    GoalsRoomObject.tsx
  settings/
    goals.settings.ts
  utils/
    goalProgress.ts
  tests/
    goal.service.test.ts
```

## V1 Implementation Order

1. Define `Goal` and `Milestone` types and schema.
2. Build local repository and service layer.
3. Build Active Goals view.
4. Build Goal Detail and milestone editing.
5. Build Completed and Archived views.
6. Add search and filters.
7. Add widget and room object.
8. Verify standalone mode.
9. Verify hub mode.
10. Add export/import.

## Verification Checklist

Before calling the module complete, verify:

- goals can be created, edited, archived, and completed
- milestones can be added, reordered, edited, and completed
- active and archived views behave correctly
- widget reflects chosen display mode correctly
- standalone-local mode works cleanly
- hub-local-dev mode works cleanly
- no direct dependency on other modules exists
- export/import behaves correctly
- no console errors appear
- visual language matches shared design system

## Future Enhancements

Possible later additions:

- progress notes
- review history
- goal templates
- linked habit summaries
- linked task summaries
- weekly review integration
- richer poster visual modes

## Final Guideline

This module should help the user remember what matters and what comes next.

It should stay motivating, structured, and calm.

It must not become a full project manager or calendar planner.
