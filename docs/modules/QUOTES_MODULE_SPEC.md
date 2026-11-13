# Quotes Module Spec

## Status
Draft reference module spec for V1.

## Purpose

The Quotes module exists to store, organize, retrieve, and surface meaningful quotes.

Its job is to let the user:

- save quotes worth keeping
- organize them by theme and occasion
- attribute authors and optional sources
- search quotes quickly later
- favorite important quotes
- surface a random quote in the UI
- keep inspiration available inside both standalone and hub experiences

This module should feel light to use, searchable when needed, and alive through random resurfacing.

## Product Role

The Quotes module serves these roles:

1. It is a standalone quote library and retrieval tool.
2. It gives the hub a living inspiration layer through the quote board concept.
3. It provides supportive context for goals, habits, and future review flows.

This module should stay intentionally focused. It should not become a full notes system or social quote-sharing platform.

## V1 Goals

V1 must include:

- add quote
- edit quote
- author field
- optional source field
- theme field
- occasion field
- tags
- favorites
- search
- archived state
- random quote display
- export and import
- widget support in room and simple dashboard modes
- standalone-local compatibility
- hub compatibility

V1 does not need to include:

- quote memorization tools
- multiple translations or versions
- collaboration
- social sharing
- AI quote suggestions
- advanced analytics

## User Problems This Module Solves

- I want to save quotes I do not want to lose.
- I want to find the right quote later by theme or occasion.
- I want quotes to stay organized instead of becoming a random text dump.
- I want a quote to resurface on the UI without manual browsing every time.
- I want something meaningful to appear on the wall or dashboard.

## Design Principles

### 1. Save simply
Quote capture should be fast.

### 2. Retrieve reliably
Search and organization matter more than decorative complexity.

### 3. Surface meaningfully
Random quote display should feel useful, not noisy.

### 4. Keep it focused
This is a quote library, not a full writing module.

### 5. Same behavior across shells
Core quote actions must stay consistent in:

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

- add quote
- edit quote
- search quotes
- favorite quote
- archive quote
- delete quote (directly — never archive first)
- browse by theme and occasion
- refresh random quote

Hub mode may enhance the module with:

- quote board room object
- simple dashboard random quote widget
- cross-module links later
- shared search participation

Standalone mode must still feel complete without those additions.

## Manifest Definition

Suggested manifest values:

```ts
export const quotesManifest = {
  id: "quotes",
  name: "Quotes",
  version: "1.0.0",
  description: "Save, organize, and surface meaningful quotes.",
  icon: "quote",
  accentColor: "rose",
  category: "core",
  supportsStandalone: true,
  supportsHub: true,
  routes: {
    standaloneHome: "/quotes/library",
    hubHome: "/hub/quotes/library"
  },
  widget: {
    enabled: true,
    defaultRoomSlot: "quote-board",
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

### `Quote`

Use the base entity rules from `docs/DATA_MODEL.md`.

Required fields:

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

### Field intent

#### `text`
The quote itself.

#### `author`
Who said or wrote the quote.

#### `source`
Optional source reference.
Examples:
- book title
- speech
- article
- movie

#### `theme`
Broad grouping category.
Examples:
- discipline
- patience
- leadership
- faith
- creativity
- courage

#### `occasion`
Context where the quote is especially useful.
Examples:
- morning
- before exams
- discouraged
- reflection
- public speaking
- long-term goals

#### `tags`
Flexible descriptors beyond theme and occasion.

#### `favorite`
Used to surface especially meaningful quotes.

## Core Views

### 1. Library
Purpose:
Main searchable list of quotes.

Should support:
- quote text preview
- author display
- theme and occasion labels
- favorite state
- search and filter

As built: search with the sort menu at the end of its row; theme, occasion and tag filters on a row
under it, drawn only when there are values to filter by. A search that finds nothing offers "Clear
search and filters"; an empty library is just its empty state, with no search row.

Every list draws a quote as the same flat row (hairline border, no shadow, a border that firms up on
hover). The opening quote mark hangs in the left gutter, so it never sits alone on a line — the Home
widget and Random hang it too. Pin and heart are small icon buttons at the right, lit in the Quotes
accent when on, then a trash icon (2026-11-10) that deletes the quote outright; an archived quote shows
none of them (it only gets restored or deleted). A list keeps its rows on screen while it reloads, so it
never blinks to "Loading".

### 2. Themes
Purpose:
Browse quotes by theme.

Should support:
- grouped views by theme, as rows with their quote count
- easy theme selection; a theme's page has a "Themes › name" breadcrumb back up

### 3. Favorites
Purpose:
Quick access to important quotes.

Should support:
- favorite-only filtered list; un-hearting one here offers Undo
- full detail opening

### 4. Random
Purpose:
A dedicated space to surface one or more random quotes.

Should support:
- refresh random quote ("Another")
- optional filter by theme or occasion
- favorite and pin ("Pin" / "Pinned") from random view; the button row wraps on a phone

### 5. Archived
Purpose:
Hide quotes without deleting them.

Should support:
- restore later (with Undo)
- delete for good, behind a danger-toned confirmation
- historical storage

### 6. Full view (the room, full screen)
Purpose:
The library given the room when the room's overlay goes full screen and
wide (manifest `fullView`, docs/MODULE_CONTRACT.md → "Full view"); it
stands in for Library there, under an Overview tab.

> **As built (2026-11-12):** the library as a reading wall — every quote
> whole at reading size, in staggered columns dealt in the sort's order —
> with Library's search and sort above it and its themes, occasions and
> tags as chips that narrow it in place; beside it the quote on the board
> (pinned, of the day or at random, with Pin/Unpin) and the favorites,
> each with its heart (un-hearting offers an Undo). Only real counts — no
> invented stats. The wall and the rail scroll on their own.

## Main Workflows

### Quick add quote
Fast path should capture:
- quote text
- author optional at capture time

Then allow editing later.

The capture bar ("Type or paste a quote", Author, Save quote) sits above the tabs. On a phone the words
take the full width and the author and button share the row under them. After a save the focus goes
back to the words for the next quote, and the button shows "Saved" for a moment.

### Full add quote
Full form should allow:
- text
- author
- source
- theme
- occasion
- tags
- favorite toggle

As built, the quote's page uses the shared detail toolbar (back to Quotes; Favorite, Pin and Archive,
icon-only on a phone so Save stays on screen; Save as the one primary action). The words stand as a
centred poster, edited in place, with "— Author" under them; Source, Theme, Occasion and Tags follow in
a second panel that closes with the dates. Archiving goes back to the library and shows a toast with
Undo. Delete (2026-11-10) is a trash icon at the end of the toolbar: it goes back to the library with
"Deleted “…”" once answered (an unsaved edit goes with it).

### Random surfacing
The module should support:
- random quote selection
- refresh action
- optional filtering later

### Favorite quote
Mark and unmark favorites quickly.

### Archive quote
Remove from normal views without deleting. Any action that takes a quote off the list on screen
(archive, restore, un-favorite in Favorites) shows a toast with Undo.

### Delete quote
From its row, its page or Archived, asked once in the danger colour, naming the quote by its opening
words, cut to one line ("Delete “Slow is smooth, and smooth is fast.”? This can't be undone."). The
owner didn't want to archive a quote to get rid of it; Archive stays the gentler, separate action.

## Search and Filters

V1 search should support:
- quote text
- author
- source
- theme
- occasion
- tags

V1 filters should support:
- theme
- occasion
- favorite
- archived state

## Widget Behavior

The Quotes widget should provide a living, low-friction source of inspiration.

### In room mode
The module is represented by a quote board, corkboard, or framed note area.

The widget should show:
- one random quote
- author
- optional small theme label

The room object should feel readable and grounded in the environment.

### In simple mode dashboard
The widget should show:
- quote text snippet
- author
- refresh action
- quick open

### Widget actions
- open Quotes module
- add quote
- refresh random quote

### Dashboard insight
None, deliberately (2026-11-10). The dashboard's insights are numbers worth watching, and Quotes has
no such number: a count of saved quotes isn't a trend anyone acts on, and the quote of the day is
already the widget's job. The manifest leaves `insight` out until a genuinely useful one exists.

## Room Object Behavior

Suggested room object: `quote-board`

Behavior:
- hover shows subtle affordance
- click opens Quotes module
- refresh action optional
- quick add quote action optional
- displayed quote should rotate on refresh, not distract constantly

This room object should feel like a real board with something meaningful pinned to it.

## Standalone Behavior

When opened standalone, the Quotes module should feel like a focused searchable library.

### Standalone home
`/quotes/library`

### Standalone requirements
- library view
- add and edit quote flows
- module-level search
- favorites
- random view
- settings
- export/import

Standalone mode must not depend on the room, shared dashboard, or cross-module links.

## Hub Behavior

When opened in the hub, the Quotes module should integrate with:

- room quote board
- simple dashboard quote widget
- global quick add later
- shared search later
- optional cross-module links later

Hub mode should enhance quote visibility, not change quote meaning.

## Cross-Module Link Opportunities

Not required in V1, but should be planned for.

Likely future links:
- quote -> goal
- quote -> habit
- quote -> idea

Examples:
- a motivational quote linked to a goal
- a discipline quote linked to a habit
- a quote attached to an idea for inspiration

## Suggested Internal Navigation

- Library
- Themes
- Favorites
- Random
- Archived

## Suggested Folder Structure

```text
src/modules/quotes/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    quote.schema.ts
  services/
    quote.service.ts
  storage/
    quote.repository.ts
  hooks/
    useQuotes.ts
    useQuoteSearch.ts
    useRandomQuote.ts
  components/
    QuoteCard.tsx
    QuoteEditor.tsx
    QuoteFilters.tsx
  views/
    QuotesLibraryView.tsx
    QuotesThemesView.tsx
    QuotesFavoritesView.tsx
    QuotesRandomView.tsx
    QuotesArchivedView.tsx
  widgets/
    QuotesWidget.tsx
    QuotesRoomObject.tsx
  settings/
    quotes.settings.ts
  utils/
    quoteRandomizer.ts
  tests/
    quote.service.test.ts
```

## V1 Implementation Order

1. Define `Quote` type and schema.
2. Build local repository and service layer.
3. Build Library view.
4. Build add and edit flows.
5. Build Favorites and Archived views.
6. Add Themes and Random views.
7. Add search and filters.
8. Add widget and room object.
9. Verify standalone mode.
10. Verify hub mode.
11. Add export/import.

## Verification Checklist

Before calling the module complete, verify:

- quotes can be added, edited, favorited, archived, and restored
- search works across text, author, theme, occasion, and tags
- random quote refresh works correctly
- library, favorites, and archived views behave correctly
- standalone-local mode works cleanly
- hub-local-dev mode works cleanly
- no direct dependency on other modules exists
- export/import behaves correctly
- no console errors appear
- visual language matches shared design system

## Future Enhancements

Possible later additions:

- memorization state
- collections
- multiple versions or translations
- quote pinning by context
- goal-linked quote summaries
- weekly quote resurfacing

## Final Guideline

This module should make good quotes easy to keep and easy to revisit.

It should stay calm, searchable, and useful.

It must not become a general notes module.
