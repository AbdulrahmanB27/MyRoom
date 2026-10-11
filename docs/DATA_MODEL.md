# Data Model and Linking Overview

## Goal

Keep modules independent while still allowing cross-module relationships.

The system uses:

- separate data entities per module
- shared system data
- a shared linking system

## Core Principle

Do not force all module data into one giant generic table.

Instead:

- each module owns its own entities
- shared services manage common concerns
- cross-module relationships are stored separately through links

## Base Entity Fields

Every primary entity should include:

- `id`
- `userId`
- `createdAt`
- `updatedAt`
- `archived`
- `archivedAt` if applicable
- `deleted` only if soft delete is used

## Module Entities

### Ideas Module
#### `Idea`
Fields:

- `id`
- `userId`
- `title`
- `quickNote`
- `details`
- `category`
- `tags`
- `status`
- `pinned`
- `collectionId`
- `createdAt`
- `updatedAt`
- `archived`

### Tasks Module
#### `Task`
Fields:

- `id`
- `userId`
- `title`
- `description`
- `status`
- `priority`
- `dueDate`
- `projectId`
- `tags`
- `createdAt`
- `updatedAt`
- `completedAt`
- `archived`
- `orderIndex` (optional — place in "My order")

A task added for Today gets today's `dueDate` unless one is given (the
service does it at creation, so every way in agrees); the editor can
change or clear it.

#### `Project`
Fields:

- `id`
- `userId`
- `title`
- `description`
- `status`
- `tags`
- `createdAt`
- `updatedAt`
- `archived`

### Habits and Day Tracker Module
#### `Habit`
Fields:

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
- `orderIndex` (optional — place in the person's own order)

#### `HabitEntry`
Fields:

- `id`
- `userId`
- `habitId`
- `date`
- `value`
- `createdAt`
- `updatedAt`

#### `DayLog`
Fields:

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

### Goals Module
#### `Goal`
Fields:

- `id`
- `userId`
- `title`
- `vision`
- `status`
- `targetDate`
- `priority`
- `createdAt`
- `updatedAt`
- `archived`
- `orderIndex` (optional — place in the person's own order)

#### Your own order (`orderIndex` on Habit, Goal and Task)

Habits, goals and tasks can be dragged into an order of the person's
own. It is stored as an optional `orderIndex` per record — absent on
everything from before and on new records until they are dragged; those
follow the placed ones in the list's old order (habits oldest first,
goals by priority then oldest, tasks in the order they were added), so a
new record lands last and no migration is needed. One order runs
through each collection: a list that shows part of it (Today's
checklist leaves paused habits out; Today and Later each hold part of
the open tasks) reorders only the places its records hold, and archived
or finished records keep theirs, so one brought back returns where it
was. A drop renumbers 0, 1, 2… and writes only the records whose place
changed; between two devices or windows the last writer wins, which
only ever moves records, never adds or drops one.

#### `Milestone`
A step on a goal's roadmap. Steps nest: `parentId` points at the step a
sub-step breaks down (absent for the goal's own steps), as deep as needed;
`orderIndex` counts among siblings. A step with sub-steps keeps
`completed` in line with them — done exactly when they all are.

Fields:

- `id`
- `userId`
- `goalId`
- `parentId` (optional)
- `title`
- `description`
- `orderIndex`
- `completed`
- `completedAt`
- `createdAt`
- `updatedAt`

### Quotes Module
#### `Quote`
Fields:

- `id`
- `userId`
- `text`
- `author`
- `source`
- `theme`
- `occasion`
- `tags`
- `favorite`
- `createdAt`
- `updatedAt`
- `archived`

### Calendar Module
#### `CalendarEvent`
Collection `calendar.events`. A day that matters, on local calendar days:
`date` (and `endDate` for a run of days) are local `'YYYY-MM-DD'` keys;
times are `'HH:MM'` and only on events that aren't all day. A repeating
event is stored once, at its first occurrence — occurrences are worked
out, never stored (docs/modules/CALENDAR_MODULE_SPEC.md).

Fields:

- `id`
- `userId`
- `title`
- `date`
- `endDate` (optional)
- `allDay`
- `startTime` (optional)
- `endTime` (optional)
- `notes`
- `color`
- `repeat` (`none` / `weekly` / `monthly` / `yearly`)
- `countdown`
- `createdAt`
- `updatedAt`
- `archived`
- `archivedAt`

## Shared System Data

These entities belong to the platform rather than a module.

### `UserSettings`
Fields:

- `id`
- `userId`
- `theme`
- `defaultView`
- `timeFormat`
- `createdAt`
- `updatedAt`

### `ModuleSettings`
Fields:

- `id`
- `userId`
- `moduleId`
- `settings`
- `createdAt`
- `updatedAt`

### `LayoutItem`
Fields:

- `id`
- `userId`
- `moduleId`
- `positionX`
- `positionY`
- `size`
- `visible`
- `createdAt`
- `updatedAt`

## Tag Strategy

V1 uses module-specific tags.

Reasons:

- simpler implementation
- fewer cross-module assumptions
- easier standalone support

Global tags can be added later if needed.

## Linking System

Cross-module relationships should be stored through a shared link entity.

### `Link`
Fields:

- `id`
- `userId`
- `fromModule`
- `fromType`
- `fromId`
- `toModule`
- `toType`
- `toId`
- `kind`
- `createdAt`

The `fromType`/`toType` fields name the entity type inside the module,
since one module can own several entity types (e.g. Tasks owns both
`Task` and `Project`).

## Example Relationships

Examples:

- idea -> goal
- idea -> task
- habit -> goal
- goal -> quote

## Linking Rules

### Rule 1
Modules must not directly depend on another module's storage shape.

### Rule 2
Modules discover cross-module relationships through links.

### Rule 3
A missing related module must not break the current module.

## Storage Usage Pattern

Required flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

## Adapter Expectations

### Local Adapter
- for standalone-local mode
- uses IndexedDB or local browser storage layers

### Cloud Adapter
- for hub-connected mode
- uses backend API through shared storage interface

### Hybrid Adapter
- later phase
- local cache plus sync behavior
