# TASKS_MODULE_SPEC.md

## Purpose

The Tasks module is the action layer of the system.

Its role is to turn commitments, responsibilities, and project work into a clear, manageable workflow without becoming a full calendar or enterprise project management system.

In V1, this module should support:

- fast task capture
- inbox processing
- daily focus
- project-specific tasks
- priority scaling
- clear status management
- archive and completion flows
- search and filtering

This module must work in both:

- standalone local mode
- connected hub mode

It must also be strong enough to function as a useful app on its own.

---

## Product Role

Tasks answers:

- What do I need to do?
- What matters today?
- What belongs to which project?
- What is complete, active, waiting, or archived?

It is not meant to answer:

- What is my full calendar schedule?
- How should every hour of my day be blocked?
- How should teams collaborate?

Those belong to future modules or future expansions, not V1.

---

## V1 Scope

### In scope

- task creation
- task editing
- inbox capture
- today view
- all tasks view
- project grouping
- priority scale
- status changes
- completion flow
- archive flow
- search
- filters
- basic notes/description per task
- project entities inside the Tasks module

### Out of scope for V1

- full calendar scheduling
- time blocking
- dependencies between tasks
- team collaboration
- advanced recurring task engine
- kanban boards
- gantt or timeline views
- a reminder at a task's own time (a task has a due day, no hour; the
  morning's reminder names what is on Today — `src/modules/tasks/reminders.ts`,
  docs/MODULE_CONTRACT.md → "Reminders")
- automation rules

---

## Runtime Expectations

### Standalone local mode

The Tasks module must:

- store data locally
- work without auth
- support export/import
- provide its own settings
- provide a full usable task workflow without the hub

### Connected hub mode

The Tasks module may additionally:

- sync tasks across devices
- support links to Ideas and Goals
- appear in the room as a widget/object
- participate in shared search and future reports

The module's core behavior must remain the same in both modes.

---

## Module Manifest Draft

```ts
export const tasksManifest = {
  id: "tasks",
  name: "Tasks",
  version: "1.0.0",
  description: "Capture, organize, and complete daily and project-based tasks.",
  icon: "checklist",
  accentColor: "blue",
  category: "core",
  supportsStandalone: true,
  supportsHub: true,
  routes: {
    standaloneHome: "/tasks/today",
    hubHome: "/hub/tasks/today"
  },
  widget: {
    enabled: true,
    defaultRoomSlot: "planner-desk",
    defaultSize: "md"
  },
  capabilities: {
    quickAdd: true,
    search: true,
    exportImport: true,
    crossLinks: true,
    reports: false
  }
}
```

---

## Data Model

### Primary Entity: Task

Required fields:

- `id`
- `userId`
- `title`
- `status`
- `priority`
- `createdAt`
- `updatedAt`
- `archived`

Recommended V1 fields:

- `description`
- `projectId` (optional)
- `tags` (array)
- `dueDate` (optional)
- `completedAt` (optional)
- `archivedAt` (optional)
- `orderIndex` (optional — as built 2026-10-11: the task's place in
  *My order*, see Views)

Example shape:

```ts
export type TaskStatus =
  | "inbox"
  | "planned"
  | "active"
  | "waiting"
  | "completed"
  | "archived"

export type TaskPriority = 1 | 2 | 3 | 4 | 5

export interface Task {
  id: string
  userId: string
  title: string
  description?: string
  status: TaskStatus
  priority: TaskPriority
  projectId?: string | null
  tags: string[]
  dueDate?: string | null
  completedAt?: string | null
  archived: boolean
  archivedAt?: string | null
  createdAt: string
  updatedAt: string
}
```

### Secondary Entity: Project

Projects live inside the Tasks module in V1.

Projects are lightweight containers used to group related tasks.

Required fields:

- `id`
- `userId`
- `title`
- `createdAt`
- `updatedAt`
- `archived`

Recommended fields:

- `description`
- `status`
- `tags`

Example shape:

```ts
export type ProjectStatus =
  | "active"
  | "paused"
  | "completed"
  | "archived"

export interface TaskProject {
  id: string
  userId: string
  title: string
  description?: string
  status: ProjectStatus
  tags: string[]
  archived: boolean
  archivedAt?: string | null
  createdAt: string
  updatedAt: string
}
```

> **As built (2026-11-10) — Folders.** The owner wanted his tasks grouped
> "into categories that can be compacted into folders", so a Project is
> called a **Folder** everywhere the UI speaks; the record, its collection
> (`tasks.projects`), `Task.projectId` and the `projects` route keep their
> names, so links, settings and older clients carry on. A folder gained an
> optional `color` (a hex from `FOLDER_COLORS` in schema.ts, its dot
> beside the name — never text); a new one takes the first colour no
> folder wears yet (`nextFolderColor`), and one from before colours shows
> a quiet grey. Deleting a folder asks what becomes of its tasks
> (`deleteProject(id, { withTasks })`): kept without a folder, or deleted
> with it — done and archived ones included. See *Folders* under Views.

---

## Priority System

V1 should use a simple five-level scale.

Suggested labels:

- `1` = critical
- `2` = high
- `3` = normal
- `4` = low
- `5` = someday

This keeps the system structured without overcomplicating it.

The UI may optionally show both:

- numeric level
- human-friendly label

---

## Status System

V1 task statuses:

- `inbox`
- `planned`
- `active`
- `waiting`
- `completed`
- `archived`

> **As built (V1):** the implementation shipped `inbox / planned / active /
> completed` with `archived` as a separate flag, and dropped `waiting` — a
> deliberate simplification (planned covers "not now"). Project status
> likewise shipped `active / completed` without `paused`. Revisit if a
> real waiting-on-someone workflow emerges.
>
> **As built (0.3, 2026-09-25) — Today / Later.** The Inbox is gone. In use
> it had no point: Inbox was a status while Today was a rule over status,
> priority and date, so the lists overlapped (an Important task sat in
> both), `planned` had no view, and a normal task needed a "Start now"
> click before it ever reached Today. Now every open task is on exactly
> one of two lists, decided by one rule (`whenOf` in the service):
> `active` = **Today**, `planned` = **Later** — until its date arrives,
> when it comes back to Today — `completed` = **Done**. Priority only
> sorts and badges; it never moves a task. `inbox` is legacy: never
> written, read as Today (no migration — several clients share one data
> file). The sections below describe the original plan; the Views,
> Quick Add and Settings notes marked *As built (0.3)* say what is true.

### Meaning

#### Inbox
Task was captured but not yet processed.

#### Planned
Task is valid and kept, but not part of current active work.

#### Active
Task is currently relevant and should be visible in normal working flows.

#### Waiting
Task cannot move forward yet due to some outside dependency or delay.

#### Completed
Task is finished.

#### Archived
Task is kept for record but removed from normal workflow.

---

## Views

The Tasks module should have these V1 views.

> **As built (0.3):** tabs are **Today · Later · Projects · All · Done**,
> each with its own URL segment (`today`, `later`, `projects`, `all`,
> `completed`); Archived hangs off Done (`archived`). Today lists overdue
> first, then due today, then by priority, with a one-click **Later** on
> each card (a date that has arrived comes off). Later lists the
> soonest date first, undated last, with a one-click **Today**. The
> detail view's status control is Today | Later | Done.
>
> **Today's progress (2026-10-09):** under Today's heading a bar shows
> how far through the day you are — tasks finished today (from Today,
> Later or anywhere) against those plus what is still on Today, as
> "2 of 5 done today · 40%". The bar fills as the list empties; pulling a
> task in from Later grows the day instead of shrinking it. The widget
> shows the same bar. Since 2026-10-22 the count is the heading's own
> line — "2 of 5 done · 1 overdue" (or "All 5 done") — with the bar and
> its percentage under it, the one header Habits' Today has too; a day
> ticked off empties to "All done for today". Later has no heading of
> its own (the tab names it): just "4 waiting" and its order switch.
>
> **Cards (2026-10-22).** A task is the list row every module shares:
> flat (no shadow), the edge darkening under the pointer, the title
> (up to two lines) with its chips beside it from `sm` up and under it
> on a phone — there the chips (and the description) run the card's
> width under the row's actions, so a folder group's narrower rows never
> break a chip (2026-11-10). Overdue and Critical use the danger colour,
> never a module's accent. The **Later** / **Today** move button shows on hover
> or focus with a mouse and always on touch. Quick add is one row from
> `sm` up; on a phone the field and its button (the icon there) keep the
> first row and, once there are projects, the priority and project menus
> share a second — never a field squeezed to a few letters. It confirms
> with the button's done state. All's filters are a grid of full-width
> menus on a phone.
>
> **My order (2026-10-11).** Today and Later each have a small switch
> beside their heading: the list's own order ("Overdue first" on Today,
> "Soonest first" on Later — still the default) or **My order**, which
> the person drags (`useDragReorder`). Grips show only while My order is
> on. The choice is remembered per list in the module's settings
> (`todayOrder`, `laterOrder` — set by the switch, so the settings page
> has no field for them), and the window and the wallpaper share it.
> All's sort menu offers My order too, and drags there as well, even
> filtered. It is one order through every open task (`Task.orderIndex`,
> sort `'manual'`): Today, Later and All each show their part, and a drop
> trades only the places the dragged list holds — moving a task between
> Today and Later never reshuffles the other list. Tasks never dragged
> follow in the order they were added, so a new task lands last; done
> and archived tasks keep their place and return to it when reopened.
>
> **Today's date (2026-10-11).** A task added for Today is dated today
> unless a date is given — `captureTask` does it, so Today's quick add,
> the hub's quick add, `n` and the MCP `add_task` all agree. Later tasks
> stay undated unless given a date, and the default applies only at
> creation: a date cleared in the editor stays cleared, and a task
> brought over from Later with **Today** keeps what it had. Left undone,
> a task reads as overdue the next day ("Overdue · Yesterday") and
> comes first on Today in its natural order — what slipped is what you
> see first (in My order it stays where it was put, flagged). Cards name
> the days either side of today (Yesterday, Today, Tomorrow), and on
> Today itself a due-today date is left off the card, since every task
> added there would carry it; All and a project's list show it. Because
> the date has arrived, the card's **Later** button takes it off (its
> tooltip says so), so the task stays on Later until it is brought back
> — a shelf, not a snooze (the owner's call, 2026-10-14; until then it
> pushed the date to tomorrow). A future date stays, and brings the task
> back to Today that day.
>
> **Folders (2026-11-10).** The tabs are **Today · Later · Folders · All ·
> Done** (Folders is the old Projects tab, still at `projects`). Today,
> Later and All each have a **Group by folder** button beside their order
> switch (All: beside its search), remembered per list in the module's
> settings (`todayGroups`, `laterGroups`, `allGroups`; no settings field)
> so the window and the wallpaper agree. Grouped, the list shows each
> folder as the shared `FolderGroup` — its dot, name and count (and "1
> overdue" in the danger colour, so a folded folder never hides what
> slipped), folders by
> name and **No folder** last — and keeps its own order inside each (My
> order drags within a folder); each folder's folded state is remembered
> per list on this device. A search or filter on All opens every folder,
> so nothing found is folded away. Ungrouped, a task in a folder carries
> the folder's chip. Every open row has a **⋯** menu: **Move to folder**
> (each folder, No folder, and **New folder…**, which names one in place
> and moves the task into it — with an Undo toast), then **Delete…**. The
> Folders tab lists every folder as a group of its open tasks, with open,
> rename/recolour and delete in its header and **New folder** above them;
> a folder's own page (`projects/:id`) has its open tasks, its done ones a
> click away, and Edit and Delete in its toolbar. On a folder's page quick
> add files into that folder.

### 1. Inbox

Purpose:

- capture tasks quickly
- process unorganized tasks later

Contents:

- all tasks with status `inbox`
- quick edit controls
- promote to planned/active
- assign priority
- assign project

This is one of the most important views in the module.

### 2. Today

Purpose:

- show what matters now
- support daily execution

Contents:

- active tasks due today
- optionally high-priority active tasks with no due date
- grouped by priority or custom sort

This should be the most focused operational screen.

### 3. All Tasks

Purpose:

- provide the full searchable task list
- support filtering and sorting

Contents:

- all non-archived tasks by default
- filter controls
- search field
- sorting

### 4. Projects

Purpose:

- group tasks by project
- give project-specific visibility

Contents:

- project list
- project detail view
- tasks inside each project
- basic project metadata

### 5. Completed

Purpose:

- allow review of finished work
- keep historical record visible without polluting active views

### 6. Archived

Purpose:

- allow recovery and long-term storage of inactive tasks

---

## Task Detail View

> **As built (2026-10-22):** the detail page heads with the shared
> `DetailToolbar` (back to Tasks, Archive or Restore, the draft notice
> in flow, Save), the title is the shared `TitleField`, and Status is a
> `SegmentedControl` (Today | Later | Done) tinted in the Tasks accent.
>
> **As built (2026-11-10):** **Delete** sits beside Archive (or Restore)
> in the toolbar for any task, archived or not — it asks once, naming the
> task, then goes back to the lists. The date is the shared `DateField`
> in the Tasks accent (typed 'fri', '+3', 'Nov 12' or picked from its
> month grid; clearable), never the native date input, so it works in the
> wallpaper layer. The folder is a picker that opens the folder menu,
> where **New folder…** makes one and picks it. Priority, folder and date
> sit three across when the page is wide and, as narrow as a room
> overlay, priority and folder share a line with the date the full width
> under them — sized by the panel (a container query), not the screen.

Opening a task should show:

- title
- description
- status
- priority
- project
- tags
- due date
- created date
- updated date
- completion state
- archive actions
- future cross-links section in hub mode

This can be implemented as:

- side panel on desktop
- full-screen sheet/page on mobile

---

## Project Detail View

A project page should show:

- title
- description
- status
- task count
- active task count
- completed task count
- list of tasks in that project

V1 should keep projects intentionally lightweight.

Projects are for grouping, not for full project management complexity.

---

## Search Behavior

Module-level search must support:

- task title
- task description
- tags
- project title

In hub mode, tasks may also appear in global search.

Search result display should show:

- task title
- status
- priority
- project if present
- due date if present

---

## Filters

V1 filters should include:

- status
- priority
- project
- due date presence
- tags

Sorting should include:

- newest first
- oldest first
- priority
- due date
- recently updated

*As built (2026-10-11): plus **My order**, the order the person drags.*

---

## Quick Add Behavior

Tasks should support very fast capture.

### Minimum quick add fields

- title
- optional priority
- optional project

Default behavior:

- new task goes to `inbox` unless explicitly created elsewhere

> **As built (0.3):** a new task lands on **Today**. Quick add follows the
> tab — on Later it adds to Later — never navigates, and its button
> confirms where the task went ("Added to Today"). The hub's quick add
> and the MCP `add_task` tool add to Today too (`add_task` takes
> `later: true`). A task added for Today is dated today (see *Today's
> date* under Views); it lands last in My order.
>
> **Folders in quick add (2026-11-10):** once there are folders, quick add
> has a folder picker beside priority, preset on a folder's page. Typing
> `#Folder name` anywhere in the title files the task there and leaves the
> title without it (`splitFolderToken`): only an existing folder's name
> counts, in any case, the longest that fits, after a space and before a
> space, a closing mark (`#home.` keeps its full stop) or the end — so
> `#3` or `C#` stay as typed. `captureTask` reads
> it, so the hub's quick add and the MCP `add_task` do too.

Quick add should be available in:

- standalone header
- simple mode global quick add
- room object quick action if present

---

## Completion Behavior

When a task is marked complete:

- status becomes `completed`
- `completedAt` is set
- task moves out of active views
- task remains searchable and reviewable in Completed view

Completion should be reversible.

If reverted:

- `completedAt` becomes null
- status returns to previous logical state or `active`

> **As built (2026-10-22):** ticking a task off shows a toast —
> "“Call the plumber” done · Undo" — since the task leaves its list at
> once and a near miss on the circle shouldn't cost a trip to Done. Undo
> puts it back on the list it came from (a Later task stays on Later).
> The complete circle keeps its small look but has a 32px hit area (44px
> on touch). Archiving a project returns to the project list with the
> same kind of Undo toast.

---

## Archive Behavior

Archive is separate from complete.

A task may be archived because it is:

- no longer relevant
- postponed indefinitely
- kept only for record

When archived:

- `archived` becomes true
- `archivedAt` is set
- task no longer appears in default active lists
- task remains accessible in Archived view

Archiving should be reversible.

> **As built (2026-11-10):** delete is its own action, never archive
> first (the owner: "I don't want to have to archive to delete"). A row's
> ⋯ menu and the detail toolbar both offer **Delete…**, which asks once
> with the danger tone, naming the task. Archived rows keep their own
> Restore and Delete buttons.

---

## Export and Import

Standalone mode must support export/import.

### Export

Should export:

- tasks
- projects
- related module settings if needed

### Import

Must:

- validate schema
- reject malformed payloads safely
- avoid silent data corruption
- handle duplicates predictably

Recommended import options later:

- merge
- replace
- skip duplicates

V1 can start simpler if needed.

---

## Widget and Room Object Behavior

### Simple dashboard widget

The Tasks widget should show:

- tasks due today count
- active high-priority tasks count
- a short list of top tasks
- quick add action

> **As built (2026-10-22):** the widget shows the Today count, what
> waits on Later and what is overdue (in the danger colour), Today's
> progress bar, and under it the first three Today titles in the order
> the Today tab is set to (`getWidgetOverview({ order })` → `next`), an
> overdue one marked with a danger dot. No high-priority count and no
> quick add of its own — the hub's quick add covers that.

### Dashboard insight

> **As built (2026-11-10):** the manifest's `insight` ("Tasks, last two
> weeks") gives simple mode's dashboard four numbers — **Open** (Today and
> Later), **Due today** (Today's tasks dated today or undated — one
> brought over with a later deadline isn't due yet), **Overdue** (the danger colour) and the
> **Streak** (days in a row up to today, or yesterday while today has
> none yet, each with a task done) — over a bar chart of tasks done each
> day for the last 14 days, today picked out. Its `Stat` for the key-number
> row is **Due today**, with what is overdue beside it ("+1 overdue" — the
> widget's "to do today" counts Today's whole list, "1 of them overdue").
> With nothing open and nothing done in the two weeks, the panel says so
> in a line instead of drawing zeros. The service counts
> it all (`getInsight`, with `donePerDay` and `doneStreak` as pure, tested
> functions); a task done counts on the local day it was finished, wherever
> it now is.

### Full view

> **As built (2026-11-12):** full screen in the room (docs/MODULE_CONTRACT.md
> → E3), Tasks opens on its own dashboard (`TasksFullView`), under the
> capture bar and the tabs (Overview first). A band across the top: the
> insight's four numbers over Today, and **This week** over Later and the
> rail — the next seven days, today first, each with its load as dots
> (four, then "+n"), where the lists hold the tasks themselves. Under it
> **Today** is the big list (its own view, titled Today with the date, the
> progress and its toggles), **Later** beside it (its own view), and the
> rail holds **Done each day** (the insight's two-week chart) and
> **Folders** at a glance — what each holds open, what slipped in it, one
> click into its page. Each list scrolls on its own; everything works as on
> its tab.

### Room object

Suggested room object:

- planner notebook
- desk planner
- clipboard

Behavior:

- primary click opens Tasks Today or main Tasks view
- optional quick action adds a task
- visual preview shows a few current tasks or counts

This object should feel like a practical execution surface, not just a decorative icon.

### Reminders

One kind, **Tasks to do today and overdue, in the morning** (`due`,
`src/modules/tasks/reminders.ts` — docs/MODULE_CONTRACT.md →
"Reminders"): a line in the morning's one notification, by the Today
tab's own rule (`getDayLoad`) and in the room planner's words —
`3 tasks to do today, 1 overdue`; a single task is named
(`1 task to do today: Call the bank`). Nothing on Today, nothing said.
A task has a due day and no hour, so there is no reminder of a task's
own.

---

## Standalone Behavior

When Tasks runs alone, it must still feel complete.

### Standalone shell should include

- module title
- search
- quick add
- module nav
- settings
- export/import

### Standalone default route

Recommended:

- `/tasks/today`

Alternative:

- `/tasks/inbox`

Recommendation for V1:

Use `Today` as the default if the module is meant to feel action-oriented.

---

## Hub Behavior

When mounted inside the hub:

- module opens through room or simple mode
- uses shared runtime and storage adapter
- may link tasks to goals or ideas through the shared Link system
- participates in shared search later
- uses shared account and settings layers when applicable

Hub mode must enhance Tasks, not redefine it.

---

## Cross-Module Links

V1 should be designed to allow later links such as:

- task linked to goal
- task derived from idea
- task supports goal milestone

These are hub capabilities, not standalone requirements.

Tasks must still work correctly if cross-links are unavailable.

---

## Settings

Suggested module settings:

- default task sort — *as built (2026-10-11): Today's and Later's
  order (their own or My order) is chosen with the switch above each
  list and remembered there, not on the settings page*
- default home view (`today` or `inbox`) — *as built (0.3): "Opens on"
  Today (default), Later, Projects or All; a stored `inbox` opens Today*
- show completed tasks in project view yes/no
- show low-priority tasks in Today yes/no

Standalone mode may keep these local.
Hub mode may sync them later.

---

## UX Principles

The Tasks module should feel:

- fast
- clear
- low-friction
- practical
- not overloaded

It should avoid feeling like:

- a complicated PM tool
- a calendar clone
- a bloated dashboard

The module should help the user act, not manage a system for the sake of managing it.

---

## Suggested Folder Structure

```text
src/modules/tasks/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    task.schema.ts
    project.schema.ts
  services/
    task.service.ts
    project.service.ts
  storage/
    task.repository.ts
    project.repository.ts
  hooks/
    useTasks.ts
    useTaskSearch.ts
    useProjects.ts
  components/
    TaskCard.tsx
    TaskEditor.tsx
    TaskFilters.tsx
    ProjectCard.tsx
    TaskPriorityBadge.tsx
  views/
    TasksTodayView.tsx
    TasksInboxView.tsx
    TasksAllView.tsx
    TasksProjectsView.tsx
    TaskDetailView.tsx
    TasksCompletedView.tsx
    TasksArchivedView.tsx
  widgets/
    TasksWidget.tsx
    TasksRoomObject.tsx
  settings/
    tasks.settings.ts
  utils/
    taskSort.ts
  tests/
    task.service.test.ts
```

---

## Implementation Order

Recommended order:

1. define types and schema
2. build repository and service layer
3. scaffold module routes and views
4. implement Inbox and Today
5. implement task create/edit/detail
6. implement Projects
7. implement search and filters
8. implement completion and archive flows
9. implement widget and room object
10. verify standalone and hub mounting

---

## Verification Checklist

Before calling the module complete, verify:

- Tasks opens in standalone local mode
- Tasks mounts correctly inside hub simple mode
- Tasks launches correctly from room object
- quick add creates new inbox task
- Today view shows correct items
- priority display is consistent
- Projects group tasks correctly
- complete and archive actions behave correctly
- export/import works in standalone mode
- no shell-specific code breaks module behavior

---

## Reference Role

The Tasks module is one of the core reference modules.

It should establish good patterns for:

- structured list-based workflows
- project grouping inside a module
- status-driven organization
- action-first UI
- shared widget behavior

Later modules with operational flows can reuse patterns proven here.
