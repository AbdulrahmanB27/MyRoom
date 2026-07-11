# PHASE_6_QUOTES_BUILD_PLAN.md

This document defines the exact implementation plan for **Phase 6: Quotes Module**.

Phase 6 begins only after:

- Phase 1 foundation work is stable
- the Ideas, Habits, Tasks, and Goals modules have validated the platform pattern

The goal of this phase is to fully build the **Quotes** module as the library and surfacing layer for meaningful saved text.

This module must prove that the platform can support:

- searchable text libraries
- themed and occasion-based organization
- random surfacing
- lightweight but polished content management
- standalone usability
- hub integration

---

# Phase 6 Goal

Build the Quotes module into a fully usable V1 product that supports:

- saving quotes
- organizing by theme and occasion
- author attribution
- search
- favorites
- random quote surfacing
- widget preview
- room object entry
- standalone and hub compatibility

At the end of this phase, the Quotes module should be strong enough to act as the implementation pattern for curated reference-library modules.

---

# Phase 6 Scope

Included:

- quote entity model
- Library view
- Themes view
- Favorites view
- Random view
- Archived view
- create, edit, favorite, archive flows
- search and filters
- random quote logic
- widget
- room object integration
- standalone shell integration
- hub shell integration
- export/import support
- verification and cleanup

Not included:

- quote memorization system
- multiple translations or versions
- AI quote recommendations
- collaboration
- publishing feeds
- advanced curation workflows

---

# Required Outputs

At the end of Phase 6, the repo should contain:

- a fully implemented Quotes module
- stable module manifest
- typed quote schema
- repository and service layer
- complete module views
- working widget
- working room entry object
- verified standalone-local behavior
- verified hub-local-dev behavior
- export/import support
- clear reusable pattern examples for later library-style modules

---

# Primary Product Rules

## Rule 1
Saving and finding quotes must stay simple.

## Rule 2
Search quality matters more than ornamental complexity.

## Rule 3
Themes and occasions should make the library more useful, not more rigid.

## Rule 4
Random surfacing is a core feature, not a side gimmick.

## Rule 5
The module must remain complete in standalone mode.

## Rule 6
The widget and room presentation should feel alive through rotating content.

---

# Core Data Model

## Quote

Core fields:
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
- `archivedAt`

---

# V1 Behavior Decisions

## Organization
Support:
- themes
- occasions
- tags
- favorites

## Search
Search should cover:
- quote text
- author
- source
- theme
- occasion
- tags

## Random surfacing
Support:
- random quote overall
- optional random by theme later if easy
- widget-level display of a surfaced quote

## Archive
Archived quotes should leave normal working views.

---

# Build Order

## Step 1: Finalize module types and schema

Implement:
- quote entity type
- create and update input types
- filter types
- validation schema

Recommended files:
- `src/modules/quotes/types/`
- `src/modules/quotes/schema/`

This step is complete when the data model is stable and compiles cleanly.

---

## Step 2: Implement repository and service layer

Repository responsibilities:
- list quotes
- get quote by id
- create quote
- update quote
- archive quote
- restore quote if supported
- favorite quote
- unfavorite quote
- search quotes
- get random quote
- export module data
- import module data

Service responsibilities:
- apply search and filters
- normalize create and update payloads
- prepare library summaries
- prepare random quote selection
- prepare widget display models

This step is complete when the module can perform all CRUD, search, and random selection operations without UI attached.

---

## Step 3: Build module manifest and settings

Finalize the Quotes module manifest with:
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
- widget refresh behavior
- archived visibility preference

This step is complete when the registry can load Quotes from manifest data only.

---

## Step 4: Build core reusable module components

Create reusable UI pieces such as:
- QuoteCard
- QuoteEditor
- QuoteFilters
- QuoteAuthorBadge
- ThemeBadge
- OccasionBadge
- RandomQuoteDisplay
- QuotesEmptyState

These should use shared design components wherever possible.

This step is complete when the main views can be assembled cleanly.

---

## Step 5: Build Library view

The Library view should support:
- browsing quotes
- sorting and filtering
- opening quote details
- adding new quotes
- editing existing quotes

This is the main management view.

This step is complete when users can maintain a working quote library.

---

## Step 6: Build Themes and Favorites views

Create the organization views.

Required:
- browse by theme
- browse favorites
- optional browse by occasion if grouped view is practical in V1

These should help retrieval without feeling overdesigned.

This step is complete when users can organize and revisit quotes meaningfully.

---

## Step 7: Build Random view and random surfacing logic

Create the signature retrieval layer.

Required:
- show one random quote
- refresh to another random quote
- preserve attribution
- optionally support themed random later if easy

This should feel polished and intentional.

This step is complete when random surfacing is genuinely useful.

---

## Step 8: Build Archived view

Implement the cleanup/history layer.

Required:
- archived quotes view
- stable transition into archived
- optional restore flow if supported

This step is complete when quote lifecycle behavior is predictable.

---

## Step 9: Build create and edit flows

Quick add should support:
- quote text
- author
- immediate save

Full edit should support:
- source
- theme
- occasion
- tags
- favorite
- archive state

This step is complete when both fast saving and deeper organization work well.

---

## Step 10: Build search and filters

Implement the core retrieval tools.

Required:
- full text search across quote text and metadata
- filter by theme
- filter by occasion
- filter by favorite
- filter by archived state
- sort by created date and updated date

This step is complete when users can reliably find saved quotes later.

---

## Step 11: Build widget and room object behavior

Implement:

### QuotesWidget
Should preview:
- one random quote
- author
- optional refresh action
- click to open the module

### QuotesRoomObject
Should represent the quote board, corkboard, or similar room object.

Should support:
- hover affordance
- open Quotes module
- visible surfaced quote text
- optional refresh interaction if practical

This step is complete when the module behaves correctly in room and simple hub shells.

---

## Step 12: Integrate standalone shell behavior

Ensure the standalone Quotes module behaves like a real product.

Required:
- standalone home route
- module header
- internal module navigation
- module settings entry
- export/import entry
- no dependency on hub UI

Recommended default standalone home:
- Library or Random
- Library is safer as the default management entry
- Random is acceptable if you want emotional surfacing first

This step is complete when Quotes can be used fully without the hub present.

---

## Step 13: Integrate hub behavior

Ensure Quotes mounts cleanly in hub mode.

Required:
- room entry
- simple mode navigation entry
- dashboard compatibility
- optional future link capability declaration

This step is complete when the hub enhances Quotes without owning its logic.

---

## Step 14: Add export and import support

Required:
- export Quotes module data
- import Quotes module data
- validate schemas
- reject invalid files gracefully
- avoid destructive imports by accident

This step is complete when quote data can move safely.

---

## Step 15: Add empty states and first-run UX

Create useful empty states for:
- no quotes yet
- no favorites yet
- no theme groups yet
- no archived quotes
- no search results

Suggested core message:
"Save the words you want to keep close."

This step is complete when the module feels intentional before it has much data.

---

## Step 16: Verification and reference-quality cleanup

Before marking Phase 6 complete, verify:
- standalone-local works
- hub-local-dev works
- routes are stable
- no console errors on core flows
- create and edit work
- favorite works
- archive works
- search works
- random quote surfacing works
- widget works
- room object works
- export/import works

Also verify:
- module does not bypass shared storage interface
- module does not hardcode shell assumptions
- module uses shared design system patterns
- manifest drives shell registration correctly

This step is complete when Quotes is strong enough to serve as the pattern for future library modules.

---

# Suggested File Targets

Recommended Quotes files:

- `src/modules/quotes/manifest/index.ts`
- `src/modules/quotes/types/index.ts`
- `src/modules/quotes/schema/quote.schema.ts`
- `src/modules/quotes/services/quotes.service.ts`
- `src/modules/quotes/storage/quotes.repository.ts`
- `src/modules/quotes/hooks/useQuotes.ts`
- `src/modules/quotes/hooks/useRandomQuote.ts`
- `src/modules/quotes/components/QuoteCard.tsx`
- `src/modules/quotes/components/QuoteEditor.tsx`
- `src/modules/quotes/components/QuoteFilters.tsx`
- `src/modules/quotes/components/QuoteAuthorBadge.tsx`
- `src/modules/quotes/components/ThemeBadge.tsx`
- `src/modules/quotes/components/OccasionBadge.tsx`
- `src/modules/quotes/components/RandomQuoteDisplay.tsx`
- `src/modules/quotes/views/QuotesLibraryView.tsx`
- `src/modules/quotes/views/QuotesThemesView.tsx`
- `src/modules/quotes/views/QuotesFavoritesView.tsx`
- `src/modules/quotes/views/QuotesRandomView.tsx`
- `src/modules/quotes/views/QuotesArchivedView.tsx`
- `src/modules/quotes/views/QuoteDetailView.tsx`
- `src/modules/quotes/widgets/QuotesWidget.tsx`
- `src/modules/quotes/widgets/QuotesRoomObject.tsx`
- `src/modules/quotes/settings/quotes.settings.ts`

---

# UX Standards for Quotes

The module should feel:
- calm
- searchable
- curated
- warm
- readable
- consistent with the platform

The most important UX principle:
**Make saved quotes easy to revisit and easy to surface.**

---

# Verification Checklist

## Data and schema
- [ ] Quote type exists
- [ ] Validation schema exists
- [ ] Repository works
- [ ] Service layer works
- [ ] Storage interface is used correctly

## Core functionality
- [ ] Can create quote
- [ ] Can edit quote
- [ ] Can favorite quote
- [ ] Can archive quote
- [ ] Can search quotes
- [ ] Can filter quotes
- [ ] Can surface random quote reliably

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
- [ ] Random surfacing feels polished

## Portability
- [ ] Export works
- [ ] Import works
- [ ] Invalid import handled safely

---

# Agent Execution Rules for Phase 6

## Rule 1
Do not overcomplicate quote organization in V1.

## Rule 2
Do not treat random surfacing as an afterthought.

## Rule 3
Search quality matters more than fancy library visuals.

## Rule 4
If a shared content-card pattern is needed, add it to the shared layer if it belongs there.

## Rule 5
If a platform gap is discovered, fix the platform first and then continue module work.

---

# Recommended Milestones Within Phase 6

## Milestone A
Schema, repository, and service complete

## Milestone B
Library, create, and edit flows complete

## Milestone C
Search, filters, Favorites, and Themes complete

## Milestone D
Random view and Archived flows complete

## Milestone E
Widget, room object, and shell integration complete

## Milestone F
Export/import and verification complete

---

# What Comes Next After Phase 6

After Quotes is complete, the V1 core module set is fully implemented.

Next likely work:
- hub dashboard refinement
- cross-module linking
- weekly reports or review layer
- connected backend refinement
- room polish
- later modules like Gym or Schedule

---

# Final Standard

Phase 6 is successful only if the Quotes module could reasonably be shipped as a standalone app and also mounted in the hub without architectural exceptions.

If the module still depends on hub-specific behavior to feel complete, Phase 6 is not complete.
