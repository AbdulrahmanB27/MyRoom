# PROMPT_01_PHASE_1_KICKOFF.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/ARCHITECTURE.md`
- `docs/MODULE_CONTRACT.md`
- `docs/DATA_MODEL.md`
- `docs/NAVIGATION_MODEL.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Set up the **Phase 1 foundation skeleton** for the project.

Scope for this step:
- create the agreed high-level folder structure
- add placeholder files where needed so the structure is visible
- do not deeply implement any module logic yet
- do not invent architecture outside the documented plan

Expected directories include at minimum:
- `docs/`
- `tasks/`
- `src/app/`
- `src/core/`
- `src/design/`
- `src/modules/`
- `src/features/`
- `src/adapters/`
- `src/state/`
- `src/styles/`

Also create empty or placeholder module directories for:
- ideas
- habits
- tasks
- goals
- quotes

Requirements:
- keep structure consistent with the planning docs
- do not add unnecessary folders
- do not skip required major folders
- do not implement deep business logic yet

Workflow:
1. inspect the current repo
2. identify what already exists
3. create only what is missing
4. summarize the resulting structure clearly

Before coding:
Give a short plan listing:
- goal
- files or folders to create
- any conflicts with the docs

After coding:
Provide:
- a short summary of what was created
- any deviations from the planned structure
- what Phase 1 step should come next

Verification:
- confirm the folder structure exists
- confirm no unnecessary deep feature work was added
- confirm the repo still builds if a build already existed
