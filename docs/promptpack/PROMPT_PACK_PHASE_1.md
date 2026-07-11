# PROMPT_PACK_PHASE_1.md

This pack contains ready-to-use prompts for starting **Phase 1: Foundation**.

Use these prompts in order.

The goal is to reduce ambiguity for AI coding agents and keep implementation aligned with the planning docs.

---

# Recommended usage order

1. `PROMPT_01_PHASE_1_KICKOFF.md`
2. `PROMPT_02_FOUNDATION_TYPES_AND_RUNTIME.md`
3. `PROMPT_03_REGISTRY_AND_STORAGE.md`
4. `PROMPT_04_DESIGN_SYSTEM_AND_SHELLS.md`
5. `PROMPT_05_V1_MODULE_STUBS.md`
6. `PROMPT_06_PHASE_1_VERIFICATION.md`

Do not skip ahead unless the current step is already complete.

---

# Agent prerequisites

Before using any prompt, the agent should read:

- `docs/AGENT.md`
- `docs/AGENT_RULES.md`
- `docs/ARCHITECTURE.md`
- `docs/MODULE_CONTRACT.md`
- `docs/DATA_MODEL.md`
- `docs/NAVIGATION_MODEL.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/build-plans/FOUNDATION_BUILD_PLAN.md`
- `docs/MASTER_INDEX.md`

If the agent has not read these, the prompt should explicitly tell it to do so first.

---

# Prompt philosophy

These prompts are designed to:

- keep work scoped
- prevent architecture drift
- preserve module independence
- preserve hub compatibility
- preserve standalone compatibility
- encourage checkpointed progress
- reduce giant speculative rewrites

Each prompt asks for:
- a short plan
- a limited implementation scope
- verification
- a concise summary of what changed

---

# Important operating rules

- Work in the shared codebase.
- Do not tightly couple modules to the hub.
- Do not hardcode module assumptions into the shells.
- Extend shared layers when patterns belong there.
- Do not bypass the storage abstraction.
- Do not deeply implement module features during Phase 1.
- Keep changes scoped to the current prompt.

---

# Deliverable standard

After each prompt, the agent should provide:

- what it changed
- what remains
- what it verified
- any architecture issues it discovered
- any docs that need updating

---

# Suggested checkpoint rhythm

Checkpoint after each prompt and commit only after the result is stable.

Suggested commit labels:
- `phase1-kickoff`
- `phase1-types-runtime`
- `phase1-registry-storage`
- `phase1-design-shells`
- `phase1-module-stubs`
- `phase1-verification`

---

# What comes after this pack

Once Phase 1 is stable, move to:

- `docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md`

Use a separate prompt pack for the Ideas module rather than trying to continue Phase 1 prompts into Phase 2 work.
