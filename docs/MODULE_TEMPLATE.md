# Module Template

Use this file as the starting pattern for every module.

The goal is consistency, independence, and compatibility across runtime modes.

## Standard Module Folder Shape

```text
src/modules/<module-name>/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    <module>.schema.ts
  services/
    <module>.service.ts
  storage/
    <module>.repository.ts
  hooks/
    use<Module>.ts
  components/
  views/
  widgets/
  settings/
    <module>.settings.ts
  utils/
  tests/
```

## Required Files and Responsibilities

### `manifest/index.ts`
Defines module metadata and capabilities.

### `types/index.ts`
Defines module types and exported interfaces.

### `schema/<module>.schema.ts`
Defines data validation and schema versioning.

### `services/<module>.service.ts`
Contains module business logic and orchestration.

### `storage/<module>.repository.ts`
Maps service actions to shared storage interface usage.

### `hooks/use<Module>.ts`
Provides UI-facing hooks that call services.

### `views/`
Contains module pages or screens.

### `widgets/`
Contains widget and room object integration if applicable.

### `settings/<module>.settings.ts`
Defines module-specific settings and defaults.

## Standard Public Surface

Each module should expose:

- `manifest`
- top-level view entry
- widget entry if supported
- settings entry
- service methods through module hooks

## Manifest Template

```ts
export type ModuleManifest = {
  id: string
  name: string
  version: string
  description: string
  icon: string
  accentColor: string
  category: string
  supportsStandalone: boolean
  supportsHub: boolean
  routes: {
    standaloneHome: string
    hubHome: string
  }
  widget?: {
    enabled: boolean
    defaultRoomSlot: string
    defaultSize: "sm" | "md" | "lg"
  }
  capabilities: {
    quickAdd: boolean
    search: boolean
    exportImport: boolean
    crossLinks: boolean
    reports: boolean
  }
}
```

## View Structure Expectations

A module view should generally follow this pattern:

- top bar
- quick actions
- search and filters if needed
- main navigation within the module
- primary content area
- detail panel or modal flows where appropriate

## UI Rules

Modules must:

- use shared design tokens
- prefer shared components
- preserve naming consistency across shells
- keep interactions fast
- preserve the same core actions in standalone and hub modes

Modules must not:

- invent a separate design language
- directly talk to storage from UI code
- depend on hub-only UI to be usable

## Storage Usage Pattern

Required flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

Use local or cloud adapters only through the storage interface.

## Runtime Expectations

If a module supports standalone mode:

- it must open directly into a meaningful home view
- it must work with local storage
- it must support its own settings
- it must support export/import

If a module supports hub mode:

- it must mount inside hub routing
- it must expose widget metadata if shown in the room
- it must handle cross-module features gracefully when available

## Suggested View Sets

These are examples, not hard requirements.

### Ideas
- Inbox
- All Ideas
- Collections
- Archived
- Completed

### Habits
- Today
- Calendar
- Habits
- Trends
- Notes

### Tasks
- Inbox
- Today
- Projects
- Completed
- Archived

### Goals
- Active Goals
- Roadmaps
- Completed
- Archived

### Quotes
- Library
- Themes
- Favorites
- Random
- Archived

## Definition Checklist

Before implementation starts, every module spec should define:

- purpose
- primary entities
- required fields
- main views
- widget behavior
- quick add flow
- search behavior
- settings
- export/import behavior
- standalone behavior
- hub behavior
