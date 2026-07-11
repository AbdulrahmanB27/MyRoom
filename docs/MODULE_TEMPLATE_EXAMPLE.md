# Module Template Example

This file shows what a real module should look like when following the project contract.

It is not a full implementation.
It is a concrete example structure that agents can copy and adapt.

This example uses the **Ideas** module.

## Purpose

The goal of this example is to demonstrate:

- expected folder shape
- manifest structure
- type organization
- service and repository layering
- view and widget organization
- separation between UI, business logic, and storage

## Example Folder Structure

```text
src/modules/ideas/
  manifest/
    index.ts
  types/
    index.ts
  schema/
    idea.schema.ts
  services/
    idea.service.ts
  storage/
    idea.repository.ts
  hooks/
    useIdeas.ts
    useIdeaSearch.ts
  components/
    IdeaCard.tsx
    IdeaEditor.tsx
    IdeaFilters.tsx
    IdeaStatusBadge.tsx
  views/
    IdeasHomeView.tsx
    IdeasInboxView.tsx
    IdeasCollectionsView.tsx
    IdeasArchivedView.tsx
    IdeasCompletedView.tsx
    IdeaDetailView.tsx
  widgets/
    IdeasWidget.tsx
    IdeasRoomObject.tsx
  settings/
    ideas.settings.ts
  utils/
    promptTemplates.ts
  tests/
    idea.service.test.ts
```

## Example Manifest

```ts
import type { ModuleManifest } from "@/core/module-registry/types"

export const ideasManifest: ModuleManifest = {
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
    standaloneHome: "/ideas",
    hubHome: "/app/ideas",
  },
  widget: {
    enabled: true,
    defaultRoomSlot: "file-cabinet",
    defaultSize: "md",
  },
  capabilities: {
    quickAdd: true,
    search: true,
    exportImport: true,
    crossLinks: true,
    reports: false,
  },
}
```

## Example Types

```ts
export type IdeaStatus = "inbox" | "active" | "completed" | "archived"

export type Idea = {
  id: string
  userId: string
  title: string
  quickNote?: string
  details?: string
  category?: string
  tags: string[]
  status: IdeaStatus
  pinned: boolean
  collectionId?: string
  createdAt: string
  updatedAt: string
  archived: boolean
  archivedAt?: string
}

export type CreateIdeaInput = {
  title: string
  quickNote?: string
  category?: string
  tags?: string[]
}
```

## Example Repository

The repository translates module needs into shared storage calls.

```ts
import type { StorageInterface } from "@/core/storage/types"
import type { CreateIdeaInput, Idea } from "../types"

export function createIdeaRepository(storage: StorageInterface) {
  return {
    async listIdeas() {
      return storage.list<Idea>("ideas")
    },

    async getIdeaById(id: string) {
      return storage.getById<Idea>("ideas", id)
    },

    async createIdea(input: CreateIdeaInput) {
      return storage.create<Idea>("ideas", {
        title: input.title,
        quickNote: input.quickNote,
        category: input.category,
        tags: input.tags ?? [],
        status: "inbox",
        pinned: false,
        archived: false,
      })
    },

    async updateIdea(id: string, updates: Partial<Idea>) {
      return storage.update<Idea>("ideas", id, updates)
    },

    async archiveIdea(id: string) {
      return storage.archive("ideas", id)
    },

    async searchIdeas(query: string) {
      return storage.search<Idea>("ideas", query)
    },
  }
}
```

## Example Service

The service owns business logic.

```ts
import type { CreateIdeaInput } from "../types"
import { createIdeaRepository } from "../storage/idea.repository"

export function createIdeaService(storage: StorageInterface) {
  const repository = createIdeaRepository(storage)

  return {
    async createIdea(input: CreateIdeaInput) {
      const cleanTitle = input.title.trim()

      if (!cleanTitle) {
        throw new Error("Idea title is required")
      }

      return repository.createIdea({
        ...input,
        title: cleanTitle,
      })
    },

    async completeIdea(id: string) {
      return repository.updateIdea(id, {
        status: "completed",
      })
    },

    async pinIdea(id: string, pinned: boolean) {
      return repository.updateIdea(id, { pinned })
    },

    async archiveIdea(id: string) {
      return repository.archiveIdea(id)
    },
  }
}
```

## Example Hook

The hook is the UI-facing layer.

```ts
export function useIdeas() {
  const storage = useStorageInterface()
  const service = useMemo(() => createIdeaService(storage), [storage])

  const ideasQuery = useQuery({
    queryKey: ["ideas"],
    queryFn: () => service.listIdeas(),
  })

  const createIdeaMutation = useMutation({
    mutationFn: service.createIdea,
  })

  return {
    ideas: ideasQuery.data ?? [],
    isLoading: ideasQuery.isLoading,
    createIdea: createIdeaMutation.mutateAsync,
  }
}
```

## Example View Structure

A module view should use shared layout patterns.

```tsx
export function IdeasInboxView() {
  const { ideas, isLoading, createIdea } = useIdeas()

  return (
    <ModulePageLayout
      title="Ideas"
      subtitle="Capture first. Organize later."
      actions={<QuickAddIdeaButton onSubmit={createIdea} />}
    >
      <ModuleTabs
        items={[
          { label: "Inbox", href: "/app/ideas/inbox" },
          { label: "All Ideas", href: "/app/ideas" },
          { label: "Collections", href: "/app/ideas/collections" },
          { label: "Archived", href: "/app/ideas/archived" },
        ]}
      />

      <IdeasFilterBar />

      {isLoading ? (
        <IdeasLoadingState />
      ) : ideas.length === 0 ? (
        <ModuleEmptyState
          title="No ideas yet"
          description="Capture your first idea. Organize it later."
        />
      ) : (
        <IdeaList items={ideas} />
      )}
    </ModulePageLayout>
  )
}
```

## Example Widget

The widget should be a thin preview layer, not a second full app.

```tsx
export function IdeasWidget() {
  const { ideas } = useIdeas()

  return (
    <ModuleWidget
      title="Ideas"
      accent="amber"
      onOpen="/app/ideas"
      quickAction={<QuickAddIdeaButton compact />}
    >
      <WidgetStat label="Active" value={ideas.filter((idea) => idea.status === "active").length} />
      <WidgetPreviewText>
        {ideas[0]?.title ?? "No ideas yet"}
      </WidgetPreviewText>
    </ModuleWidget>
  )
}
```

## Example Settings File

```ts
export const ideasSettingsDefaults = {
  defaultView: "inbox",
  showCompletedIdeas: true,
  enablePromptHelpers: true,
}
```

## What this example demonstrates

The important part is not the exact syntax.
The important part is the separation of responsibilities.

### UI layer
- views
- components
- widgets

### module logic layer
- hooks
- services

### data layer
- repository
- storage interface
- adapter

## Rules this example follows

- no direct storage access from UI
- no hub business logic inside the module
- same module can run in standalone or hub mode
- widget is separate from full module view
- manifest makes the module discoverable by the hub

## How to use this example

When starting a new module:

1. copy the folder shape
2. adapt the manifest
3. define types and schema first
4. create repository and service before deep UI work
5. build views using shared design components
6. add widget and room object only after the main module flows are working
