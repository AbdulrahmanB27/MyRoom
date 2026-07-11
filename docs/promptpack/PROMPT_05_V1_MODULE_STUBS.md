# PROMPT_05_V1_MODULE_STUBS.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/MODULE_CONTRACT.md`
- `docs/MODULE_TEMPLATE.md`
- `docs/MODULE_TEMPLATE_EXAMPLE.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Create **stub implementations** for all V1 core modules and wire them into the shells.

V1 modules:
- Ideas
- Habits
- Tasks
- Goals
- Quotes

Scope for this step:
- create manifest files for each module
- create placeholder views
- create placeholder widget files
- create placeholder settings files
- create placeholder service and repository files
- connect the module manifests to the registry
- connect placeholder routes to:
  - hub simple shell
  - hub room shell
  - standalone shells

Do not:
- fully implement module business logic
- deeply implement CRUD behavior
- bypass the manifest-driven approach
- put module logic directly inside shell files

Requirements:
- every module should follow the same structural pattern
- every module should have a visible placeholder entry in the system
- the hub must open placeholder module views through registry-driven wiring
- standalone routes should exist for each module

Before coding:
Give a short plan listing:
- which files will be scaffolded per module
- how the registry hookup will work
- how shell routing will be connected

After coding:
Provide:
- a summary of what each module stub contains
- how the modules are mounted in each shell
- what still remains before Phase 1 can be verified complete

Verification:
- confirm all five module stubs exist
- confirm they can be opened from the hub
- confirm standalone entry points exist
- confirm the shell does not own module business logic
