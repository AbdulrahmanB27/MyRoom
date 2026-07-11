# PHASE_2_IDEAS_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 2: Ideas Module**.

Phase 2 begins only after Phase 1 foundation work is stable.

The goal of this phase is to fully build the **Ideas** module as the first reference implementation for the platform.

The Ideas module must prove that a module can:

- run in standalone local mode
- mount cleanly inside the hub
- use the shared storage interface
- use shared design components
- expose widget and room behavior
- support future module patterns without special-case architecture

---

# Phase 2 Goal

Build the Ideas module into a fully usable V1 product that validates the platform.

At the end of this phase, the Ideas module should support:

- quick idea capture
- later detail expansion
- categories
- tags
- collections or groups
- search
- pinned or favorite
- completed
- archived
- prompt-copy helpers
- standalone use
- hub use
- widget preview
- room object entry

Success means the Ideas module can serve as the **reference module** for all remaining V1 modules.

---

# Phase 2 Scope

Included:

- idea entity model
- idea service and repository layer
- local adapter compatibility
- hub adapter compatibility through shared interface
- internal module navigation
- idea views
- idea create and edit flows
- archive and complete flows
- search and filtering
- prompt-copy helper system
- widget
- room object integration
- standalone shell integration
- hub shell integration
- empty states
- validation and verification

Not included:

- AI built into the module
- visual graph of idea relationships
- advanced analytics
- collaboration
- deep cross-module linking workflows
- full cloud sync conflict handling
- advanced sharing
- public publishing flows

---

# Required Outputs

At the end of Phase 2, the repo should contain:

- a fully implemented Ideas module
- stable module manifest
- typed idea schema
- idea repository and service layer
- complete module views
- working widget
- working room entry object
- verified standalone-local behavior
- verified hub-local-dev behavior
- export/import support for the module
- clear pattern examples for future modules

---

# Primary Product Rules

These rules must remain true throughout the build.

## Rule 1
The module must be useful with very low friction.

## Rule 2
Quick capture is more important than perfect structure at entry time.

## Rule 3
Users must be able to organize and enrich ideas later.

## Rule 4
The module must not assume hub-only features.

## Rule 5
The hub may enhance the module, but the module must remain complete in standalone mode.

## Rule 6
The same core concepts must exist in standalone and hub mode.

---

# Core Idea Model

The Ideas module should support an idea lifecycle from rough capture to organized record.

## Core fields for V1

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
- `archivedAt`
- `completedAt`

## Status values for V1

- `inbox`
- `active`
- `completed`
- `archived`

Optional later:
- `parked`
- `needs-research`
- `building`

---

# Build Order

Follow this order unless a blocker forces a small adjustment.

## Step 1: Finalize module types and schema

Implement:

- idea entity type
- create and update input types
- filter types
- search result type
- module settings type if needed
- validation schema

Recommended files:
- `src/modules/ideas/types/`
- `src/modules/ideas/schema/`

This step is complete when types and schema are stable and compile cleanly.

---

## Step 2: Implement repository and service layer

Build the data access and business logic layers.

Repository responsibilities:
- list ideas
- get idea by id
- create idea
- update idea
- archive idea
- restore idea if supported
- complete idea
- search ideas
- export ideas
- import ideas

Service responsibilities:
- apply filters
- enforce status rules
- normalize create and update payloads
- handle prompt helper generation
- prepare display models if needed

The service must use the shared storage interface only.

This step is complete when the module can perform all CRUD and search operations without any UI attached.

---

## Step 3: Build module settings and manifest

Finalize the Ideas module manifest with:

- identity metadata
- standalone route
- hub route
- widget metadata
- capabilities
- accent color
- icon mapping
- room slot metadata

Also add module settings definition for future compatibility.

This step is complete when the registry can load Ideas from manifest data only.

---

## Step 4: Build core reusable module components

Create reusable module-specific UI pieces such as:

- IdeaCard
- IdeaList
- IdeaFilters
- IdeaEditor
- IdeaDetailPanel
- IdeaStatusBadge
- IdeaTagList
- IdeaEmptyState
- IdeaPromptHelperPanel

These should be built from shared design components where possible.

This step is complete when the main views can be assembled without ad hoc UI.

---

## Step 5: Build internal module views

Implement the V1 view set.

Required views:

### IdeasHomeView
May act as a landing summary view in hub simple mode.

### IdeasInboxView
Primary fast-capture and low-friction intake view.

### IdeasAllView
Master list of non-archived ideas.

### IdeasCollectionsView
Grouped or collection-based browsing.

### IdeasFavoritesView
Pinned or favorite ideas.

### IdeasCompletedView
Completed ideas.

### IdeasArchivedView
Archived ideas.

### IdeaDetailView
Full detail view for one idea.

This step is complete when all views render real data and use the shared module structure.

---

## Step 6: Build quick add flow

Create the fastest possible idea entry flow.

V1 quick add should support:
- title or raw text entry
- optional quick category
- optional quick tags
- immediate save

Quick add should be available from:
- Ideas module header
- hub simple mode if global quick add exists
- Ideas room object quick action if supported

This step is complete when a user can capture an idea in a few seconds.

---

## Step 7: Build full edit and detail expansion flow

After quick capture, users should be able to open an idea and add:

- title
- quick note
- full details
- category
- tags
- status
- collection
- pinned or favorite state

Editing should feel clean and structured, not overwhelming.

This step is complete when ideas can grow from rough capture to organized records.

---

## Step 8: Build search, filters, and organization

Implement the core retrieval tools.

Required:
- text search across title, quick note, details, tags, category
- filter by status
- filter by category
- filter by tag
- filter by collection
- sort by created date
- sort by updated date
- sort by pinned first if applicable

This step is complete when users can reliably find old ideas without browsing everything manually.

---

## Step 9: Build archive, complete, and favorite behavior

Implement stable state transitions.

Required flows:
- mark active idea as completed
- archive idea
- unarchive if supported
- pin or favorite idea
- edit archived state safely

Rules:
- archived ideas should leave normal active browsing views
- completed ideas should remain accessible
- pinned should affect prominence, not ownership or status

This step is complete when idea lifecycle behavior is predictable and consistent.

---

## Step 10: Build prompt-copy helper system

This is one of the signature Ideas features.

Create prompt helper templates such as:

- Expand this idea
- Brainstorm variations
- Find risks
- Find use cases
- Turn into a project
- Make a step-by-step plan
- Challenge this idea
- Simplify this idea

The system should:
- read the idea content
- generate a ready-to-copy prompt
- present it clearly
- allow one-click copy

This is not built-in AI.  
It is a structured export-to-prompt feature.

This step is complete when prompt helpers are useful and easy to access from an idea detail view.

---

## Step 11: Build widget and room object behavior

Implement:

### IdeasWidget
Should preview:
- active idea count
- maybe most recent idea
- quick add action
- click to open the module

### IdeasRoomObject
Should represent the file cabinet or idea object in the room.

Should support:
- hover affordance
- open Ideas module
- optional quick add secondary action
- live preview state if practical

This step is complete when Ideas behaves correctly in both room and simple hub shells.

---

## Step 12: Integrate standalone shell behavior

Ensure the standalone Ideas module behaves like a real product.

Required:
- standalone home route
- module header
- module search
- module settings entry
- export/import entry
- no dependency on hub UI

Recommended default home:
- Inbox or All Ideas depending on final UX preference
- Inbox is preferred if quick capture is the defining behavior

This step is complete when Ideas can be opened and used fully with no hub present.

---

## Step 13: Integrate hub behavior

Ensure the Ideas module mounts cleanly in hub mode.

Required:
- room entry
- simple mode navigation entry
- shared layout compatibility
- optional global search registration
- future link capability declared, even if not fully implemented

This step is complete when the hub enhances Ideas without owning its logic.

---

## Step 14: Add export and import support

The module should support portable user data.

Required:
- export Ideas module data
- import Ideas module data
- validate schema
- reject invalid files gracefully
- avoid destructive import behavior by accident

This matters especially for standalone mode.

This step is complete when user data can move safely.

---

## Step 15: Add empty states and first-run UX

Create good empty states for:

- no ideas yet
- no search results
- empty collection
- empty archived view
- empty completed view

Tone should be clear and useful.

Suggested core message:
"Capture first. Organize later."

This step is complete when the module feels intentional even before data exists.

---

## Step 16: Verification and reference-quality cleanup

Before marking Phase 2 complete, verify:

- standalone-local works
- hub-local-dev works
- routes are stable
- no console errors on core flows
- quick add works
- edit works
- archive works
- complete works
- search works
- prompt copy works
- widget works
- room object works
- export/import works

Also verify:
- module does not bypass shared storage interface
- module does not hardcode shell assumptions
- module uses shared design system patterns
- module manifest drives shell registration correctly

This step is complete when Ideas is strong enough to serve as the pattern for future modules.

---

# Suggested File Targets

Use the agreed module structure.

Recommended Ideas files:

- `src/modules/ideas/manifest/index.ts`
- `src/modules/ideas/types/index.ts`
- `src/modules/ideas/schema/idea.schema.ts`
- `src/modules/ideas/services/idea.service.ts`
- `src/modules/ideas/storage/idea.repository.ts`
- `src/modules/ideas/hooks/useIdeas.ts`
- `src/modules/ideas/hooks/useIdeaSearch.ts`
- `src/modules/ideas/components/IdeaCard.tsx`
- `src/modules/ideas/components/IdeaEditor.tsx`
- `src/modules/ideas/components/IdeaFilters.tsx`
- `src/modules/ideas/components/IdeaPromptHelperPanel.tsx`
- `src/modules/ideas/views/IdeasHomeView.tsx`
- `src/modules/ideas/views/IdeasInboxView.tsx`
- `src/modules/ideas/views/IdeasAllView.tsx`
- `src/modules/ideas/views/IdeasCollectionsView.tsx`
- `src/modules/ideas/views/IdeasFavoritesView.tsx`
- `src/modules/ideas/views/IdeasCompletedView.tsx`
- `src/modules/ideas/views/IdeasArchivedView.tsx`
- `src/modules/ideas/views/IdeaDetailView.tsx`
- `src/modules/ideas/widgets/IdeasWidget.tsx`
- `src/modules/ideas/widgets/IdeasRoomObject.tsx`
- `src/modules/ideas/settings/ideas.settings.ts`
- `src/modules/ideas/utils/promptTemplates.ts`

---

# UX Standards for Ideas

The module should feel:

- fast
- lightweight at entry
- deeper when opened
- organized but not rigid
- searchable
- calm
- consistent with the platform

The most important UX principle:
**Never make idea capture feel heavy.**

---

# Verification Checklist

Use this before marking Phase 2 complete.

## Data and schema
- [ ] Idea type exists
- [ ] Validation schema exists
- [ ] Repository works
- [ ] Service layer works
- [ ] Storage interface is used correctly

## Core functionality
- [ ] Can create idea
- [ ] Can edit idea
- [ ] Can archive idea
- [ ] Can complete idea
- [ ] Can pin or favorite idea
- [ ] Can search ideas
- [ ] Can filter ideas
- [ ] Can organize by category and collection

## Prompt helpers
- [ ] Prompt templates exist
- [ ] Prompt generation uses current idea data
- [ ] Copy interaction works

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
- [ ] Quick add is low-friction

## Portability
- [ ] Export works
- [ ] Import works
- [ ] Invalid import handled safely

---

# Agent Execution Rules for Phase 2

## Rule 1
Do not skip directly to polished visuals before core behavior is correct.

## Rule 2
Do not let prompt helpers turn into built-in AI logic.

## Rule 3
Do not make hub-only assumptions in module code.

## Rule 4
Do not solve missing shared patterns with module-specific hacks if the pattern belongs in the shared layer.

## Rule 5
If a view becomes too complex, extract reusable module components instead of inflating one file.

## Rule 6
If a needed platform gap is discovered, update the shared layer first and then continue module work.

---

# Recommended Milestones Within Phase 2

## Milestone A
Schema, repository, and service complete

## Milestone B
Core views and quick add complete

## Milestone C
Search, filters, archive, and complete flows complete

## Milestone D
Prompt helpers complete

## Milestone E
Widget, room object, and shell integration complete

## Milestone F
Export/import and verification complete

---

# What Comes Next After Phase 2

After Ideas is complete, use it as the implementation pattern for the remaining V1 modules.

Recommended next order:
- Habits
- Tasks
- Goals
- Quotes

The next module should copy the same discipline:
- same runtime rules
- same storage abstraction
- same design system usage
- same manifest-driven integration
- same verification standards

---

# Final Standard

Phase 2 is successful only if the Ideas module could reasonably be shipped as a standalone app and also mounted in the hub without architectural exceptions.

If the module still depends on hub-specific behavior to feel complete, Phase 2 is not complete.
