# PROMPT_06_PHASE_1_VERIFICATION.md

Read these files before making changes:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/MASTER_INDEX.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`

Task:
Perform a **Phase 1 verification pass** and make only minimal corrective changes needed to complete the foundation.

Scope for this step:
- verify the folder structure
- verify shared types and runtime modes
- verify the module registry
- verify storage abstraction and adapters
- verify shells render
- verify V1 module stubs exist and mount correctly
- fix only issues that block Phase 1 completion
- do not begin Phase 2 Ideas implementation in this step

Checklist to verify:
- folder structure matches the agreed architecture
- shared contracts exist
- runtime modes exist and are usable
- module manifests exist
- storage interface exists
- local adapter exists
- mock cloud adapter exists
- Hub Room shell renders
- Hub Simple shell renders
- Standalone shell renders
- all five module stubs exist
- registry-driven mounting works
- no major console errors on primary flows

Workflow:
1. inspect current implementation against `docs/build-plans/FOUNDATION_BUILD_PLAN.md`
2. list missing or broken pieces
3. apply minimal fixes
4. summarize readiness for Phase 2

Before coding:
Give a short plan listing:
- what will be checked
- what will be fixed if needed
- what will explicitly not be touched

After coding:
Provide:
- Phase 1 pass/fail summary
- what blockers were fixed
- any remaining risks
- whether the project is ready to move to `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`

Verification:
- confirm primary flows work
- confirm no major console errors remain
- confirm no Phase 2 feature work was added accidentally
