# Ideas Module Spec

## Status
Draft reference module spec for V1.

## Purpose

The Ideas module is one of the core pillars of the product.

Its job is to let the user:

- capture ideas quickly with minimal friction
- organize them later without losing speed at entry time
- group and classify ideas in useful ways
- search and revisit old ideas easily
- mark ideas as complete or archive them
- expand ideas into deeper thoughts when inspiration returns
- copy structured prompts that help branch or develop an idea outside the app

This module should feel fast at capture time and deep at review time.

## Product Role

The Ideas module serves three important roles:

1. It is a real standalone product on its own.
2. It is the reference implementation for the module system.
3. It is one of the most central modules in the connected hub.

Because of that, this module should be built first and used as the structural template for later modules.

## V1 Goals

V1 must include:

- quick add idea flow
- full idea detail editing later
- categories
- tags
- collections or groups
- search
- archive
- complete
- pin or favorite
- export and import
- prompt-copy helpers for idea branching
- widget support in room and simple dashboard modes
- standalone-local compatibility
- hub compatibility

V1 does not need to include:

- built-in AI generation
- idea graph visualization
- real-time collaboration
- advanced analytics
- deep branching tree UI
- multi-user sharing

## User Problems This Module Solves

- I need to capture an idea fast before I lose it.
- I do not want to fully organize every idea at the moment of capture.
- I want to revisit and expand my better ideas later.
- I want to sort ideas into meaningful buckets without making the app feel slow.
- I want to find old ideas again by keyword, tag, or category.
- I want to mark ideas as done or shelve them without deleting them.
- I want easy prompts I can copy into an AI tool to push an idea further.

## Design Principles

### 1. Capture first
Quick entry should always be faster than full organization.

### 2. Deepen later
Ideas can start rough and become structured later.

### 3. Low friction
The user should be able to save a thought in seconds.

### 4. Strong retrieval
Search, grouping, tags, and categories should make ideas easy to recover.

### 5. Same behavior across shells
The same core actions must exist in:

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

- add idea
- edit idea
- search ideas
- archive or complete idea
- browse by view
- copy prompt helper text

Hub mode may enhance the module with:

- room widget
- global quick add integration
- cross-module links later
- shared search participation

Standalone mode must still feel complete without those additions.

## Manifest Definition

Suggested manifest values:

```ts
export const ideasManifest = {
  id: "ideas",
  name: "Ideas",
  version: "1.0.0",
  description: "Capture, organize, and expand ideas.",
  icon: "lightbulb",
  accentColor: "amber",
  category: "core",
  supportsStandalone: true,
  supportsHub: true,
  routes: {
    standaloneHome: "/ideas/inbox",
    hubHome: "/hub/ideas/inbox"
  },
  widget: {
    enabled: true,
    defaultRoomSlot: "file-cabinet",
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

## Primary Entity

### `Idea`

Use the base entity rules from `docs/DATA_MODEL.md`.

Required fields:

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

### Suggested V1 status values
- `inbox`
- `active`
- `completed`
- `archived`

### Field intent

#### `title`
Primary label for the idea.

#### `quickNote`
Short capture text or summary.

#### `details`
Long-form expansion space for the idea.

#### `category`
Broad classification.
Examples:
- personal
- business
- engineering
- app ideas
- writing
- school

#### `tags`
Flexible descriptors for filtering and search.
Examples:
- urgent
- long-term
- research
- low effort
- experimental

#### `collectionId`
Optional grouping container.
Useful for project-like clusters such as:
- Sweet Moment
- self-management app
- portfolio

#### `pinned`
Allows high-priority or favorite ideas to remain surfaced.

## Supporting Entity

### `IdeaCollection`

This is recommended for V1 if collections are implemented as first-class objects instead of plain labels.

Suggested fields:

- `id`
- `userId`
- `name`
- `description`
- `createdAt`
- `updatedAt`
- `archived`

If collections are too heavy for first implementation, use a lightweight string-based grouping model and upgrade later.

## Search Definition

### Searchable fields
- `title`
- `quickNote`
- `details`
- `category`
- `tags`

### Result title format
- idea title

### Result subtitle format
- category or collection
- short quick note excerpt
- optional status badge

### Click destination
- idea detail view

### Search behavior rules
- search should be fast and forgiving
- search should work locally in standalone mode
- search should support partial text matches in V1
- search should respect archive and status filters when active

## Main Views

The Ideas module should keep the same core information architecture across shells.

### 1. Inbox
Default quick-capture review space.

Purpose:
- show rough or newly captured ideas
- encourage later organization

Content:
- newest ideas first by default
- quick filters for unorganized ideas
- fast access to edit and categorize

### 2. All Ideas
Master list of active ideas.

Purpose:
- broad browsing
- sorting and filtering
- search destination

### 3. Collections
Grouped browsing by collection or project container.

Purpose:
- cluster ideas by broader initiative
- help the user revisit grouped concepts

### 4. Favorites
Pinned or high-value ideas.

Purpose:
- surface best or most relevant ideas quickly

### 5. Completed
Ideas that were fully explored, executed, or resolved.

Purpose:
- preserve useful history without cluttering active work

### 6. Archived
Ideas the user wants to keep but remove from daily views.

Purpose:
- long-term storage without deletion

## Recommended Internal Navigation

Use the standard module navigation structure from `docs/NAVIGATION_MODEL.md`.

Suggested view order:

- Inbox
- All Ideas
- Collections
- Favorites
- Completed
- Archived

## View Behavior

### Inbox behavior
- optimized for quick triage
- supports bulk category or tag assignment later if implemented
- shows newest entries prominently

### All Ideas behavior
- supports sorting by newest, oldest, recently updated, pinned
- supports filters for category, tag, status, collection

### Collections behavior
- shows collections as cards or grouped sections
- clicking a collection opens its ideas

### Favorites behavior
- only pinned ideas shown

### Completed behavior
- read-focused historical list with optional restore

### Archived behavior
- hidden from normal search by default unless user includes archived items

## Core Flows

### Flow 1: Quick Add Idea
Purpose:
Capture an idea in seconds.

Minimum fields at creation:
- title or quick note

Optional fields at creation:
- category
- tag
- collection

Rules:
- user should be able to save with minimal input
- the module should not require full details at entry time
- quick add should be available in both standalone and hub mode

### Flow 2: Expand Idea Later
Purpose:
Turn a rough idea into a structured entry.

User actions:
- open idea detail
- add title if missing
- add summary or quick note
- add details
- add category and tags
- assign collection
- pin if important
- change status

### Flow 3: Organize and Filter
Purpose:
Help the user bring order to a growing idea library.

User actions:
- filter by category
- filter by tag
- filter by status
- group by collection
- search by keyword

### Flow 4: Archive or Complete
Purpose:
Preserve ideas without keeping them active.

Rules:
- completing and archiving are different actions
- completed means the idea was meaningfully resolved or realized
- archived means hidden from active use but preserved

### Flow 5: Copy Prompt Helper
Purpose:
Help the user branch or strengthen an idea in an external AI tool.

Rules:
- prompts are copied, not executed in-app in V1
- prompt helpers should pull in idea content automatically
- prompt helpers should be easy to access from idea detail

## Prompt Helper System

This is a signature feature for the Ideas module.

### Prompt helper goals
- reduce friction when exploring an idea further
- make the module useful even before built-in AI exists
- encourage deeper iteration on strong ideas

### Suggested V1 prompt actions
- Expand this idea
- Brainstorm variations
- Find risks
- Find use cases
- Turn into project
- Make a step-by-step plan
- Simplify this idea
- Challenge this idea

### Prompt template behavior
Each helper should generate structured text using the idea's:
- title
- quick note
- details
- category
- tags if helpful

### Example prompt structure
```text
Help me expand this idea.

Title: {{title}}
Summary: {{quickNote}}
Details: {{details}}
Category: {{category}}
Tags: {{tags}}

Please:
1. explain the idea clearly
2. identify missing details
3. suggest useful directions to explore
4. point out risks or weaknesses
```

## Quick Add Surface

The module should expose quick add in the following places:

### Standalone mode
- module header button
- optional floating action on mobile

### Hub simple mode
- inside Ideas header
- optional global quick add integration

### Room mode
- file cabinet quick add affordance
- optional plus action in widget preview

## Widget and Room Object Definition

### Widget title
Ideas

### Widget purpose
Show the current state of the user's idea system at a glance and provide instant entry.

### Suggested room object
File cabinet

### Suggested simple dashboard widget content
- active idea count
- latest captured idea title
- pinned idea count or inbox count
- quick add action

### Suggested room preview behavior
Could show:
- small stack or label count
- latest idea snippet
- subtle accent state when inbox has many unprocessed items

### Widget click behavior
Primary click:
- open Ideas module home

Optional quick action:
- open quick add idea panel

### Default room slot
`file-cabinet`

### Default size
`md`

## Settings

### Default module settings
Suggested V1 settings:
- default sort order
- default home view
- show archived in search toggle
- quick add behavior preference
- prompt helper visibility toggle

### Local-only settings candidates
- view density
- local draft behavior

### Syncable settings candidates in hub mode
- default home view
- default sort order
- prompt helper preferences

## Export and Import

This module supports standalone mode, so export and import are required.

### Export requirements
- export Ideas module data only
- include schema version
- include collections if implemented
- preserve timestamps when possible

### Import requirements
- validate schema version
- reject invalid payloads clearly
- define duplicate handling strategy

### Suggested V1 duplicate strategy
One of these is acceptable:
- create new copies with new ids
- merge by id if valid and safe

Pick one rule and document it clearly in implementation.

## Detail View Structure

A full idea detail screen or panel should include:

- title
- quick note
- long details
- category selector
- tags
- collection selector
- status control
- pin toggle
- timestamps
- prompt helper actions
- archive and complete actions

Optional later:
- related items panel through cross-links
- change history
- parent or child ideas

## Empty States

### Inbox empty state
Message direction:
Capture your first idea. Organize it later.

### All Ideas empty state
Message direction:
Your idea library will show up here as you start saving thoughts.

### Collections empty state
Message direction:
Group related ideas into collections when you need broader structure.

### Favorites empty state
Message direction:
Pin your most valuable ideas to keep them visible.

### Completed empty state
Message direction:
Ideas you finish or fully explore will appear here.

### Archived empty state
Message direction:
Archived ideas stay preserved without cluttering your active views.

## Sorting and Filtering

### Suggested V1 sorts
- newest first
- oldest first
- recently updated
- pinned first

### Suggested V1 filters
- category
- tag
- status
- collection
- pinned only

Do not overload V1 with too many advanced filter rules.

## Standalone Behavior

When the Ideas module runs alone:

- it opens directly to Inbox by default
- local storage must fully support core workflows
- export/import must be available
- search remains module-scoped
- no hub dependency should exist
- no cross-module assumptions should be required

## Hub Behavior

When the Ideas module runs inside hub mode:

- it mounts inside shared hub routing
- it appears as a file cabinet object in room mode
- it can appear in simple dashboard widgets
- it may participate in global quick add
- it may later participate in global search and cross-links

These hub features must not change the core information architecture of the module.

## Cross-Module Linking

This module should be ready for future link support, but not depend on it for V1.

Planned future link targets:
- idea -> task
- idea -> goal
- idea -> quote if useful later

Rules:
- links must use the shared link system
- missing linked modules must not break the Ideas module

## Technical Structure

Use the standard module structure from `docs/MODULE_TEMPLATE.md`.

Suggested file layout:

```text
src/modules/ideas/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    idea.schema.ts
    collection.schema.ts
  services/
    idea.service.ts
  storage/
    idea.repository.ts
  hooks/
    useIdeas.ts
    useIdeaSearch.ts
    useIdeaQuickAdd.ts
  components/
    IdeaCard.tsx
    IdeaEditor.tsx
    IdeaFilters.tsx
    IdeaStatusBadge.tsx
    IdeaCollectionList.tsx
    PromptHelperMenu.tsx
  views/
    IdeasInboxView.tsx
    IdeasAllView.tsx
    IdeasCollectionsView.tsx
    IdeasFavoritesView.tsx
    IdeasCompletedView.tsx
    IdeasArchivedView.tsx
    IdeaDetailView.tsx
  widgets/
    IdeasWidget.tsx
    IdeasRoomObject.tsx
  settings/
    ideas.settings.ts
  utils/
    promptTemplates.ts
  tests/
    ideas.service.test.ts
    ideas.repository.test.ts
```

## Service Responsibilities

### `idea.service.ts`
Should own:
- creation rules
- update rules
- status transitions
- pinning
- prompt generation
- filter orchestration if needed

### `idea.repository.ts`
Should own:
- mapping module needs to the shared storage interface
- local and cloud compatibility through the adapter layer

### Hooks
Should stay UI-facing and lightweight.
They should not contain core business rules.

## Verification Checklist

Before the Ideas module is considered implementation-ready, verify:

- manifest is defined
- schema is documented
- standalone routes exist
- hub routes exist
- quick add works
- search works locally
- archive and complete work distinctly
- prompt-copy helpers work
- widget renders useful preview content
- export/import behavior is defined
- UI uses shared design system components
- runtime behavior is graceful in standalone and hub modes

## Suggested Build Order for This Module

### Step 1
Scaffold module folders, manifest, types, and schema.

### Step 2
Build service and repository layers against the shared storage contract.

### Step 3
Build Inbox, All Ideas, and Detail views.

### Step 4
Add quick add, tags, category, and status actions.

### Step 5
Add search, Favorites, Completed, and Archived views.

### Step 6
Add collections support.

### Step 7
Add widget and room object integration.

### Step 8
Add export/import.

### Step 9
Add prompt helper copy flows.

## Future Expansion Notes

Likely later upgrades:
- idea relationship graph
- parent-child branching model
- richer project conversion flow
- AI-assisted analysis in app
- smarter resurfacing of dormant ideas
- review insights such as most active categories

These are future enhancements and should not complicate V1.
