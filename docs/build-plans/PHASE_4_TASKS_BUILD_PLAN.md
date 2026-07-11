# PHASE_4_TASKS_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 4: Tasks Module**.

Phase 4 begins only after:

- Phase 1 foundation work is stable
- the Ideas module has validated the platform pattern
- the Habits module has validated a structured tracker module pattern

The goal of this phase is to fully build the **Tasks** module as the action and execution layer of the system.

This module must prove that the platform can support:

- fast task capture
- daily focus workflows
- project-specific tasks
- priority handling
- predictable task status transitions
- filtering and organization
- standalone usability
- hub integration

---

# Phase 4 Goal

Build the Tasks module into a fully usable V1 product that supports:

- inbox capture
- daily task review
- project grouping
- priority scaling
- active and completed tracking
- archived tasks
- search and filtering
- widget preview
- room object entry
- standalone and hub compatibility

At the end of this phase, the Tasks module should be strong enough to act as the implementation pattern for structured action-oriented modules.

---

# Phase 4 Scope

Included:

- task entity model
- project entity model
- inbox flow
- Today view
- All Tasks view
- Projects view
- Completed and Archived views
- create, edit, complete, archive flows
- priority system
- status system
- filters
- search
- widget
- room object integration
- standalone shell integration
- hub shell integration
- export/import support
- verification and cleanup

Not included:

- full calendar scheduling
- time blocking
- dependency graphs
- automation rules
- reminders engine
- AI planning
- collaboration
- Kanban drag-and-drop in V1

---

# Required Outputs

At the end of Phase 4, the repo should contain:

- a fully implemented Tasks module
- stable module manifest
- typed task and project schemas
- repository and service layer
- complete module views
- working widget
- working room entry object
- verified standalone-local behavior
- verified hub-local-dev behavior
- export/import support
- clear reusable pattern examples for later planning modules

---

# Primary Product Rules

## Rule 1
Task capture must stay quick.

## Rule 2
The module must clearly separate intake, active work, and finished work.

## Rule 3
Priority must help focus, not create noise.

## Rule 4
Projects should organize tasks without turning V1 into a full project management app.

## Rule 5
The module must remain complete in standalone mode.

## Rule 6
The module must not drift into a calendar app in V1.

---

# Core Data Model

The Tasks module consists of two main entities.

## Task

Core fields:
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
- `archivedAt`

V1 status values:
- `inbox`
- `planned`
- `active`
- `completed`
- `archived`

Priority values:
- `1`
- `2`
- `3`
- `4`
- `5`

Recommended semantic mapping:
- 1 critical
- 2 important
- 3 normal
- 4 low
- 5 someday

## Project

Core fields:
- `id`
- `userId`
- `title`
- `description`
- `status`
- `tags`
- `createdAt`
- `updatedAt`
- `archived`
- `archivedAt`

Project status values:
- `active`
- `completed`
- `archived`

---

# V1 Behavior Decisions

## Inbox
New tasks should be able to enter the system with minimal structure.

## Today
The Today view should focus attention, not show everything.

## Projects
Projects organize tasks, but should stay lightweight in V1.

## Completion
Completed tasks remain visible in dedicated history views.

## Archive
Archived tasks should leave normal working views.

---

# Build Order

## Step 1: Finalize module types and schema

Implement:
- task entity type
- project entity type
- create and update input types
- filter types
- validation schemas

Recommended files:
- `src/modules/tasks/types/`
- `src/modules/tasks/schema/`

This step is complete when the data model is stable and compiles cleanly.

---

## Step 2: Implement repository and service layer

Repository responsibilities:
- list tasks
- get task by id
- create task
- update task
- complete task
- archive task
- restore task if supported
- search tasks
- list projects
- get project by id
- create project
- update project
- archive project
- export module data
- import module data

Service responsibilities:
- prepare Today view models
- apply priority sorting
- apply filters
- enforce status transitions
- prepare project summaries
- normalize create and update payloads

This step is complete when the module can perform all CRUD and search operations without UI attached.

---

## Step 3: Build module manifest and settings

Finalize the Tasks module manifest with:
- identity metadata
- standalone route
- hub route
- widget metadata
- capabilities
- accent color
- icon mapping
- room slot metadata

Also add module settings such as:
- default home view
- completed visibility preferences
- sort preferences
- whether to show archived tasks

This step is complete when the registry can load Tasks from manifest data only.

---

## Step 4: Build core reusable module components

Create reusable UI pieces such as:
- TaskCard
- TaskRow
- TaskEditor
- TaskFilters
- PriorityBadge
- StatusBadge
- ProjectCard
- ProjectForm
- TasksEmptyState

These should use shared design components wherever possible.

This step is complete when the main views can be assembled cleanly.

---

## Step 5: Build Inbox view

The Inbox view should support:
- fast task capture
- minimal required fields
- quick triage
- editing later

This is the intake layer of the module.

This step is complete when tasks can enter the system in seconds.

---

## Step 6: Build Today view

The Today view should show:
- today's most relevant tasks
- active tasks
- high-priority tasks
- optionally due items if due dates are used

The Today view should feel focused and not overloaded.

This step is complete when users can quickly understand what matters today.

---

## Step 7: Build All Tasks and search view

Create the master browsing experience.

Required:
- browse all non-archived tasks
- search tasks
- filter by status
- filter by priority
- filter by project
- filter by tag
- sort by created date, updated date, priority, due date if used

This step is complete when users can find and manage older tasks reliably.

---

## Step 8: Build Projects view

Create the project organization layer.

Required:
- create project
- edit project
- view project summary
- browse tasks within a project
- archive project if needed

This view should be useful but not overbuilt.

This step is complete when project-specific tasks are easy to organize.

---

## Step 9: Build Completed and Archived views

Implement the history and cleanup layers.

Required:
- completed tasks view
- archived tasks view
- stable transitions into these views
- optional restore flow if supported

This step is complete when task lifecycle behavior is predictable.

---

## Step 10: Build quick add and edit flows

Create the core task entry and editing experience.

Quick add should support:
- title
- optional priority
- optional project
- immediate save

Full edit should support:
- description
- status
- priority
- project
- due date if used
- tags

This step is complete when both fast entry and structured editing work well.

---

## Step 11: Build widget and room object behavior

Implement:

### TasksWidget
Should preview:
- tasks due today
- active task count
- top priority count
- click to open the module

### TasksRoomObject
Should represent the planner, notebook, or action object in the room.

Should support:
- hover affordance
- open Tasks module
- optional quick add action
- visible live preview state if practical

This step is complete when the module behaves correctly in room and simple hub shells.

---

## Step 12: Integrate standalone shell behavior

Ensure the standalone Tasks module behaves like a real product.

Required:
- standalone home route
- module header
- internal module navigation
- module settings entry
- export/import entry
- no dependency on hub UI

Recommended default standalone home:
- Today or Inbox
- Today is preferred if execution is the defining behavior
- Inbox is acceptable if capture is the defining behavior

This step is complete when Tasks can be used fully without the hub present.

---

## Step 13: Integrate hub behavior

Ensure Tasks mounts cleanly in hub mode.

Required:
- room entry
- simple mode navigation entry
- dashboard compatibility
- optional global search registration
- future link capability declaration

This step is complete when the hub enhances Tasks without owning its logic.

---

## Step 14: Add export and import support

Required:
- export Tasks module data
- import Tasks module data
- validate schemas
- reject invalid files gracefully
- avoid destructive imports by accident

This step is complete when task and project data can move safely.

---

## Step 15: Add empty states and first-run UX

Create useful empty states for:
- no tasks yet
- empty inbox
- empty Today view
- no projects yet
- no completed tasks
- no archived tasks
- no search results

Suggested core message:
"Capture first. Focus next."

This step is complete when the module feels intentional before it has much data.

---

## Step 16: Verification and reference-quality cleanup

Before marking Phase 4 complete, verify:
- standalone-local works
- hub-local-dev works
- routes are stable
- no console errors on core flows
- quick add works
- edit works
- complete works
- archive works
- search works
- filters work
- project grouping works
- widget works
- room object works
- export/import works

Also verify:
- module does not bypass shared storage interface
- module does not hardcode shell assumptions
- module uses shared design system patterns
- manifest drives shell registration correctly

This step is complete when Tasks is strong enough to serve as the pattern for future planning modules.

---

# Suggested File Targets

Recommended Tasks files:

- `src/modules/tasks/manifest/index.ts`
- `src/modules/tasks/types/index.ts`
- `src/modules/tasks/schema/task.schema.ts`
- `src/modules/tasks/schema/project.schema.ts`
- `src/modules/tasks/services/tasks.service.ts`
- `src/modules/tasks/storage/tasks.repository.ts`
- `src/modules/tasks/hooks/useTasks.ts`
- `src/modules/tasks/hooks/useTaskFilters.ts`
- `src/modules/tasks/components/TaskCard.tsx`
- `src/modules/tasks/components/TaskRow.tsx`
- `src/modules/tasks/components/TaskEditor.tsx`
- `src/modules/tasks/components/TaskFilters.tsx`
- `src/modules/tasks/components/PriorityBadge.tsx`
- `src/modules/tasks/components/StatusBadge.tsx`
- `src/modules/tasks/components/ProjectCard.tsx`
- `src/modules/tasks/components/ProjectForm.tsx`
- `src/modules/tasks/views/TasksInboxView.tsx`
- `src/modules/tasks/views/TasksTodayView.tsx`
- `src/modules/tasks/views/TasksAllView.tsx`
- `src/modules/tasks/views/TasksProjectsView.tsx`
- `src/modules/tasks/views/TasksCompletedView.tsx`
- `src/modules/tasks/views/TasksArchivedView.tsx`
- `src/modules/tasks/views/TaskDetailView.tsx`
- `src/modules/tasks/widgets/TasksWidget.tsx`
- `src/modules/tasks/widgets/TasksRoomObject.tsx`
- `src/modules/tasks/settings/tasks.settings.ts`

---

# UX Standards for Tasks

The module should feel:
- fast
- focused
- structured
- calm
- action-oriented
- consistent with the platform

The most important UX principle:
**Keep task entry quick and daily focus clear.**

---

# Verification Checklist

## Data and schema
- [ ] Task type exists
- [ ] Project type exists
- [ ] Validation schemas exist
- [ ] Repository works
- [ ] Service layer works
- [ ] Storage interface is used correctly

## Core functionality
- [ ] Can create task
- [ ] Can edit task
- [ ] Can complete task
- [ ] Can archive task
- [ ] Can search tasks
- [ ] Can filter tasks
- [ ] Can manage projects
- [ ] Can organize tasks by priority and project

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
- [ ] Entry and triage stay quick

## Portability
- [ ] Export works
- [ ] Import works
- [ ] Invalid import handled safely

---

# Agent Execution Rules for Phase 4

## Rule 1
Do not let the module turn into a calendar app in V1.

## Rule 2
Do not overbuild project management complexity.

## Rule 3
Do not let priority labels create clutter without helping focus.

## Rule 4
If a shared planning component is needed, add it to the shared layer if it belongs there.

## Rule 5
If a platform gap is discovered, fix the platform first and then continue module work.

---

# Recommended Milestones Within Phase 4

## Milestone A
Schema, repository, and service complete

## Milestone B
Inbox and Today views complete

## Milestone C
Search, filters, and task editing complete

## Milestone D
Projects, Completed, and Archived views complete

## Milestone E
Widget, room object, and shell integration complete

## Milestone F
Export/import and verification complete

---

# What Comes Next After Phase 4

After Tasks is complete, continue with:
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

Phase 4 is successful only if the Tasks module could reasonably be shipped as a standalone app and also mounted in the hub without architectural exceptions.

If the module still depends on hub-specific behavior to feel complete, Phase 4 is not complete.
