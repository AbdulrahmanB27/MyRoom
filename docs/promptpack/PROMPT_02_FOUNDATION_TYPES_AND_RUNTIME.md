# PROMPT_02_FOUNDATION_TYPES_AND_RUNTIME.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/ARCHITECTURE.md`
- `docs/MODULE_CONTRACT.md`
- `docs/DATA_MODEL.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Implement the **shared core contracts** for Phase 1 foundation.

Scope for this step:
- add shared type definitions for runtime modes
- add module manifest types
- add widget metadata types
- add storage interface types
- add shared entity base field types
- add shell context or shell type definitions if needed
- implement runtime mode resolution helpers

Required runtime modes:
- `standalone-local`
- `hub-local-dev`
- `hub-connected`

Requirements:
- keep the types centralized in shared core areas
- do not hardcode module-specific logic in the runtime layer
- keep naming clean and explicit
- do not connect to real backend logic yet

Suggested implementation targets:
- `src/core/types/`
- `src/core/runtime/`

Before coding:
Give a short plan listing:
- which shared types will be created
- which runtime helpers will be created
- any existing files that should be extended instead of replaced

After coding:
Provide:
- a summary of the shared contracts added
- the final runtime mode shape
- any unresolved architecture questions

Verification:
- confirm types compile
- confirm runtime mode helpers can be imported cleanly
- confirm no module-specific assumptions leaked into shared runtime code
