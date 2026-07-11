# PHASE_5_GOALS_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 5: Goals Module**.

Phase 5 begins only after:

- Phase 1 foundation work is stable
- the Ideas, Habits, and Tasks modules have validated the platform pattern

The goal of this phase is to fully build the **Goals** module as the long-range planning and motivation layer of the system.

This module must prove that the platform can support:

- long-term goal definition
- roadmap and milestone planning
- visible motivational presentation
- progress through milestones
- standalone usability
- hub integration

---

# Phase 5 Goal

Build the Goals module into a fully usable V1 product that supports:

- defining final goals
- adding roadmaps and milestones
- showing final goal or next milestone
- tracking milestone completion
- active, completed, and archived goal states
- widget preview
- room object entry
- standalone and hub compatibility

At the end of this phase, the Goals module should be strong enough to act as the implementation pattern for visual long-term planning modules.

---

# Phase 5 Scope

Included:

- goal entity model
- milestone entity model
- Active Goals view
- Roadmap view
- Completed and Archived views
- create, edit, complete, archive flows
- milestone progress behavior
- widget
- room object integration
- standalone shell integration
- hub shell integration
- export/import support
- verification and cleanup

Not included:

- complex dependency graphs
- automated progress scoring
- advanced review history
- full goal analytics engine
- collaboration
- AI coaching
- automation rules

---

# Required Outputs

At the end of Phase 5, the repo should contain:

- a fully implemented Goals module
- stable module manifest
- typed goal and milestone schemas
- repository and service layer
- complete module views
- working widget
- working room entry object
- verified standalone-local behavior
- verified hub-local-dev behavior
- export/import support
- clear reusable pattern examples for later roadmap modules

---

# Primary Product Rules

## Rule 1
The final goal should stay visible and motivating.

## Rule 2
Roadmaps should help break the goal down without turning V1 into a complex project system.

## Rule 3
Milestone progress should be easy to understand at a glance.

## Rule 4
The module must remain complete in standalone mode.

## Rule 5
The widget and room presentation are especially important for this module.

## Rule 6
Goals should feel inspirational but still operational.

---

# Core Data Model

## Goal

Core fields:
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
- `archivedAt`
- `completedAt`

V1 status values:
- `active`
- `completed`
- `archived`

## Milestone

Core fields:
- `id`
- `userId`
- `goalId`
- `title`
- `description`
- `orderIndex`
- `completed`
- `completedAt`
- `createdAt`
- `updatedAt`

---

# V1 Behavior Decisions

## Final goal vs next milestone
Each goal should support choosing what appears on its widget:
- final goal
- next milestone

## Milestone order
V1 milestones should use a clear ordered list.

## Progress
V1 progress should be milestone-based, not weighted analytics.

## Deadline use
Target dates may exist, but the module should not become schedule-heavy in V1.

---

# Build Order

## Step 1: Finalize module types and schema

Implement:
- goal entity type
- milestone entity type
- create and update input types
- validation schemas

Recommended files:
- `src/modules/goals/types/`
- `src/modules/goals/schema/`

This step is complete when the data model is stable and compiles cleanly.

---

## Step 2: Implement repository and service layer

Repository responsibilities:
- list goals
- get goal by id
- create goal
- update goal
- complete goal
- archive goal
- restore goal if supported
- list milestones for a goal
- create milestone
- update milestone
- reorder milestones
- complete milestone
- export module data
- import module data

Service responsibilities:
- prepare active goal summaries
- derive next milestone
- compute milestone completion summaries
- enforce goal and milestone status rules
- prepare widget display models

This step is complete when the module can perform all CRUD and milestone operations without UI attached.

---

## Step 3: Build module manifest and settings

Finalize the Goals module manifest with:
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
- widget display preference
- whether to show completed goals in overview

This step is complete when the registry can load Goals from manifest data only.

---

## Step 4: Build core reusable module components

Create reusable UI pieces such as:
- GoalCard
- GoalPoster
- GoalEditor
- MilestoneList
- MilestoneRow
- MilestoneEditor
- GoalProgressSummary
- GoalsEmptyState

These should use shared design components wherever possible.

This step is complete when the main views can be assembled cleanly.

---

## Step 5: Build Active Goals view

This view should show:
- active goals
- short summaries
- progress hints
- next milestone or final goal emphasis

This should be the main working overview for the module.

This step is complete when users can quickly understand what they are aiming at.

---

## Step 6: Build Goal detail and poster view

Create the primary goal detail experience.

Required:
- final goal title
- vision statement
- optional target date
- progress summary
- display mode selection for widget behavior
- editing access

This should feel like the motivational centerpiece of the module.

This step is complete when one goal can be opened and understood clearly.

---

## Step 7: Build Roadmap and milestones view

Create the milestone planning layer.

Required:
- create milestone
- edit milestone
- order milestones
- mark milestone complete
- review next milestone
- view milestone progress for a goal

This should stay clean and readable.

This step is complete when users can build and follow a roadmap.

---

## Step 8: Build Completed and Archived views

Implement the history and cleanup layers.

Required:
- completed goals view
- archived goals view
- stable transitions into these views
- optional restore flow if supported

This step is complete when goal lifecycle behavior is predictable.

---

## Step 9: Build create and edit flows

Quick add or create should support:
- title
- optional short vision
- immediate save

Full edit should support:
- full vision
- target date
- priority
- milestone editing access
- active/completed/archive transitions

This step is complete when both fast goal creation and deeper planning work well.

---

## Step 10: Build widget and room object behavior

Implement:

### GoalsWidget
Should preview:
- active goal count
- one featured goal
- next milestone or final goal text
- progress hint
- click to open the module

### GoalsRoomObject
Should represent the wall poster, framed plan, or similar goal object in the room.

Should support:
- hover affordance
- open Goals module
- visible featured text
- live preview state if practical

This step is complete when the module behaves correctly in room and simple hub shells.

---

## Step 11: Integrate standalone shell behavior

Ensure the standalone Goals module behaves like a real product.

Required:
- standalone home route
- module header
- internal module navigation
- module settings entry
- export/import entry
- no dependency on hub UI

Recommended default standalone home:
- Active Goals

This step is complete when Goals can be used fully without the hub present.

---

## Step 12: Integrate hub behavior

Ensure Goals mounts cleanly in hub mode.

Required:
- room entry
- simple mode navigation entry
- dashboard compatibility
- optional future link capability declaration

This step is complete when the hub enhances Goals without owning its logic.

---

## Step 13: Add export and import support

Required:
- export Goals module data
- import Goals module data
- validate schemas
- reject invalid files gracefully
- avoid destructive imports by accident

This step is complete when goal and milestone data can move safely.

---

## Step 14: Add empty states and first-run UX

Create useful empty states for:
- no goals yet
- no milestones yet
- no active goals
- no completed goals
- no archived goals

Suggested core message:
"Start with the result you want. Build the path after."

This step is complete when the module feels intentional before it has much data.

---

## Step 15: Verification and reference-quality cleanup

Before marking Phase 5 complete, verify:
- standalone-local works
- hub-local-dev works
- routes are stable
- no console errors on core flows
- create and edit work
- milestone planning works
- completion works
- archive works
- widget works
- room object works
- export/import works

Also verify:
- module does not bypass shared storage interface
- module does not hardcode shell assumptions
- module uses shared design system patterns
- manifest drives shell registration correctly

This step is complete when Goals is strong enough to serve as the pattern for future roadmap modules.

---

# Suggested File Targets

Recommended Goals files:

- `src/modules/goals/manifest/index.ts`
- `src/modules/goals/types/index.ts`
- `src/modules/goals/schema/goal.schema.ts`
- `src/modules/goals/schema/milestone.schema.ts`
- `src/modules/goals/services/goals.service.ts`
- `src/modules/goals/storage/goals.repository.ts`
- `src/modules/goals/hooks/useGoals.ts`
- `src/modules/goals/hooks/useGoalProgress.ts`
- `src/modules/goals/components/GoalCard.tsx`
- `src/modules/goals/components/GoalPoster.tsx`
- `src/modules/goals/components/GoalEditor.tsx`
- `src/modules/goals/components/MilestoneList.tsx`
- `src/modules/goals/components/MilestoneRow.tsx`
- `src/modules/goals/components/MilestoneEditor.tsx`
- `src/modules/goals/components/GoalProgressSummary.tsx`
- `src/modules/goals/views/GoalsActiveView.tsx`
- `src/modules/goals/views/GoalDetailView.tsx`
- `src/modules/goals/views/GoalRoadmapView.tsx`
- `src/modules/goals/views/GoalsCompletedView.tsx`
- `src/modules/goals/views/GoalsArchivedView.tsx`
- `src/modules/goals/widgets/GoalsWidget.tsx`
- `src/modules/goals/widgets/GoalsRoomObject.tsx`
- `src/modules/goals/settings/goals.settings.ts`

---

# UX Standards for Goals

The module should feel:
- clear
- motivating
- calm
- visually anchored
- structured
- consistent with the platform

The most important UX principle:
**Keep the destination visible and the path understandable.**

---

# Verification Checklist

## Data and schema
- [ ] Goal type exists
- [ ] Milestone type exists
- [ ] Validation schemas exist
- [ ] Repository works
- [ ] Service layer works
- [ ] Storage interface is used correctly

## Core functionality
- [ ] Can create goal
- [ ] Can edit goal
- [ ] Can add milestone
- [ ] Can reorder milestones
- [ ] Can complete milestone
- [ ] Can complete goal
- [ ] Can archive goal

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
- [ ] Goal and milestone views are readable

## Portability
- [ ] Export works
- [ ] Import works
- [ ] Invalid import handled safely

---

# Agent Execution Rules for Phase 5

## Rule 1
Do not let the module drift into a complex project manager.

## Rule 2
Do not overcomplicate milestone progress in V1.

## Rule 3
The widget and room presentation must show useful motivational information, not just an icon.

## Rule 4
If a shared roadmap component is needed, add it to the shared layer if it belongs there.

## Rule 5
If a platform gap is discovered, fix the platform first and then continue module work.

---

# Recommended Milestones Within Phase 5

## Milestone A
Schema, repository, and service complete

## Milestone B
Active Goals and detail view complete

## Milestone C
Roadmap and milestones complete

## Milestone D
Completed and Archived flows complete

## Milestone E
Widget, room object, and shell integration complete

## Milestone F
Export/import and verification complete

---

# What Comes Next After Phase 5

After Goals is complete, continue with:
- Quotes

Each module should follow the same discipline:
- same runtime rules
- same storage abstraction
- same design system usage
- same manifest-driven integration
- same verification standards

---

# Final Standard

Phase 5 is successful only if the Goals module could reasonably be shipped as a standalone app and also mounted in the hub without architectural exceptions.

If the module still depends on hub-specific behavior to feel complete, Phase 5 is not complete.
