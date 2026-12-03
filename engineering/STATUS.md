# Project Status

Last updated: 2026-12-03 (TASK-001)

## Phase

Phase 0 — Engineering foundation. No application code exists.

## Verified setup

- Git repository initialized on `main`; no commits yet.
- `AGENTS.md`, `CLAUDE.md` (imports `AGENTS.md`) and
  `engineering/CONSTITUTION.md` populated.
- `.gitignore` populated for a future React/TypeScript/Vite/Node app on macOS.
- Task, handoff and architecture decision templates are in place.
- Empty scaffold directories exist: `engineering/{contracts,metrics}`,
  `scripts/{hooks,validation}`, `.github/workflows`,
  `.claude/{agents,skills}`, `.agents/skills`, `.codex`.

## Not yet implemented

- Specifications: `PRODUCT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md` are empty.
- No validation scripts, hooks, CI workflows, skills or subagents.
- No automated enforcement of any constitution rule.
- No application code, dependencies or test tooling.
- `README.md` is empty.

## Next task

[TASK-001 — Task Execution Protocol](tasks/TASK-001.md) awaits independent
review.

After review, the proposed next task is to draft
`engineering/specifications/PRODUCT.md` for human review and approval.
