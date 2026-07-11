# PROMPT_04_DESIGN_SYSTEM_AND_SHELLS.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/ARCHITECTURE.md`
- `docs/NAVIGATION_MODEL.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Implement the **shared design foundation** and the three **shell skeletons** for Phase 1.

Scope for this step:
- create design tokens
- create the first shared base components
- scaffold the Hub Room shell
- scaffold the Hub Simple shell
- scaffold the Standalone shell
- keep the room placeholder-level for now
- do not deeply polish visuals yet
- do not add full module functionality yet

Base components to prioritize:
- Button
- IconButton
- Card
- Panel
- Input
- SearchInput
- Tabs
- EmptyState
- WidgetShell
- SectionHeader

Shell requirements:

Hub Room shell:
- placeholder room layout
- fixed positions for module objects
- switch to simple mode
- visible global controls

Hub Simple shell:
- standard navigation area
- content mount area
- placeholder dashboard

Standalone shell:
- module header
- content area
- settings entry placeholder
- export/import placeholder entry if relevant

Requirements:
- use shared design tokens
- keep the shells generic and reusable
- do not hardcode deep module UI into shells
- preserve the distinction between shell and module logic

Suggested implementation targets:
- `src/design/tokens/`
- `src/design/components/`
- `src/app/hub/`
- `src/app/standalone/`

Before coding:
Give a short plan listing:
- tokens to define
- base components to create
- shell files to scaffold

After coding:
Provide:
- a summary of the token system
- a summary of shared components added
- which shell scaffolds now render
- any missing pieces needed before module stubs are connected

Verification:
- confirm shells render
- confirm components use shared tokens
- confirm the room shell is still placeholder-level and not overbuilt
