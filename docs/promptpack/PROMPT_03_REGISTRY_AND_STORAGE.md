# PROMPT_03_REGISTRY_AND_STORAGE.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/ARCHITECTURE.md`
- `docs/MODULE_CONTRACT.md`
- `docs/DATA_MODEL.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Implement the **module registry** and **shared storage abstraction** for Phase 1.

Scope for this step:
- create the module registry
- define how manifests are registered and read
- create the shared storage interface
- implement a local adapter
- implement a mock cloud adapter
- do not build real backend integration yet
- do not implement deep module features yet

Registry responsibilities:
- register module manifests
- return enabled modules
- resolve hub entry points
- resolve standalone entry points
- expose widget metadata

Storage interface responsibilities:
- `list`
- `getById`
- `create`
- `update`
- `delete`
- `archive`
- `search`
- `export`
- `import`

Requirements:
- modules must not access adapters directly from UI code
- storage must be swappable by runtime mode
- the registry must not hardcode feature logic for specific modules
- keep the design compatible with future standalone and hub use

Suggested implementation targets:
- `src/core/module-registry/`
- `src/core/storage/`
- `src/adapters/local/`
- `src/adapters/cloud/`

Before coding:
Give a short plan listing:
- registry files to create
- storage files to create
- how adapter swapping will work at a high level

After coding:
Provide:
- a summary of the registry behavior
- a summary of the storage abstraction
- what is mocked versus real
- what should be built next

Verification:
- confirm the registry can load manifests
- confirm the storage interface can be called without UI coupling
- confirm local and mock cloud adapters can both satisfy the interface
