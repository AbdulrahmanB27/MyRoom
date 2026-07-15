# Module Runtime Contract

This document defines the minimum contract every module must follow.

If a module does not follow this contract, it does not belong in the system.

## Goal

Modules must be able to function consistently across supported runtime modes while remaining internally independent.

## Supported Runtime Modes

### 1. Standalone Local
- module runs by itself
- local storage only
- no backend required

### 2. Connected Hub
- module runs inside the hub
- shared account and cloud storage available
- shared shell features available

A module may support one or both modes, but it must declare this explicitly.

## Core Rules

### Rule 1
A module must remain useful in standalone mode if it claims standalone support.

### Rule 2
A module must not depend on the hub for its core feature set.

### Rule 3
The hub may enhance a module, but must not redefine it.

### Rule 4
Storage must be accessed through the shared storage interface.

### Rule 5
Cross-module relationships must use the shared linking system.

### Rule 6
If a capability is unavailable in the current mode, the module must degrade gracefully.

## Required Module Surface

Every module must define the following.

### A. Metadata
Required fields:

- `id`
- `name`
- `version`
- `description`
- `icon`
- `accentColor`
- `category`
- `supportsStandalone`
- `supportsHub`

### B. Entry Points
Required fields:

- `standaloneHome`
- `hubHome`
- `widgetEntry`
- `quickAdd` if supported

### C. Schema
Each module must define:

- primary entity types
- required fields
- optional fields
- validation rules
- schema version

### D. Storage Usage
Each module must use shared storage methods such as:

- `list`
- `getById`
- `create`
- `update`
- `delete`
- `archive`
- `search`
- `export`
- `import`

The module may wrap these in its own service layer, but must not bypass the storage abstraction.

### E. Widget Definition
If the module appears in room mode or dashboard mode, it must define:

- widget title
- widget type
- default size
- default room slot or position
- preview content contract
- click behavior
- quick actions if supported

### F. Search Definition
If searchable, the module must declare:

- searchable fields
- result title format
- result subtitle format
- click destination

### G. Settings Definition
Each module must define:

- default settings
- module-specific settings schema
- local-only settings
- synced settings if hub mode supports them

### H. Export and Import
If the module supports standalone mode, it must support:

- module data export
- module data import
- schema validation on import
- duplicate handling or import strategy

## Optional Capabilities

A module may additionally support:

- cross-module links
- global search participation
- shared dashboard summaries
- room widget placement
- room reactivity (`roomGlow`: a live color for the module's hotspot, e.g. Habits' day color; `roomCard`: live text pinned onto the hotspot, e.g. Quotes' board quote)
- unified reports
- synced settings
- notifications later

These capabilities must be declared explicitly.

## Storage Rule

UI code must never directly call backend APIs or storage primitives.

Required flow:

`view -> hook -> service -> repository -> storage interface -> adapter`

## Cross-Module Rule

A module must not directly import another module's service layer or internal state logic.

Allowed:

- shared types
- shared link APIs
- shared design components
- shared core services

Not allowed:

- direct business-logic imports from another module
- UI coupling that assumes another module always exists
- hidden runtime dependencies

## Completion Checklist for a Module

Before a module is considered ready, confirm:

- metadata is defined
- manifest exists
- schema is documented
- storage usage follows the interface
- standalone entry works if supported
- hub entry works if supported
- widget works if supported
- settings exist
- export/import works if standalone is supported
- UI follows shared design system
- runtime degradation is graceful
